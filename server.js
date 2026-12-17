const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const compression = require('compression');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  maxHttpBufferSize: 4 * 1024 * 1024, // 4MB for voice notes / small images
  cors: { origin: '*' }
});

const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

app.use(compression());
app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, 'public'), {
  maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0
}));

// ---------- Persistent Store ----------
const SEED_CHITHIS = [
  {
    id: 'chithi-seed-1',
    authorName: 'রাতজাগা পথিক',
    authorAvatar: 'avatar-3',
    authorCity: 'Dhaka',
    mood: 'Deep Talk',
    lang: 'Bangla',
    text: 'বৃষ্টির রাতে জানালার পাশে বসে এক কাপ চা—তোমার প্রিয় বৃষ্টির গান কোনটা? অচেনা কারো কাছে জানতে ইচ্ছে করছে।',
    reactions: { heart: 14, tea: 9, spark: 6 },
    replies: [
      { id: 'r1', authorName: 'নীল আকাশ', authorAvatar: 'avatar-7', text: 'আর্টসেলের "অনিকেত প্রান্তর" অথবা অনুপমের "আমাকে আমার মতো থাকতে দাও"!', createdAt: Date.now() - 3600000 * 3 }
    ],
    createdAt: Date.now() - 3600000 * 6
  },
  {
    id: 'chithi-seed-2',
    authorName: 'Chai & Code',
    authorAvatar: 'avatar-1',
    authorCity: 'Chattogram',
    mood: 'Late-Night Adda',
    lang: 'Banglish',
    text: 'Anyone else debugging life at 2 AM with a cold cup of cha? Drop your weirdest late-night thought!',
    reactions: { heart: 11, tea: 15, spark: 4 },
    replies: [],
    createdAt: Date.now() - 3600000 * 4
  },
  {
    id: 'chithi-seed-3',
    authorName: 'মেঘবালিকা',
    authorAvatar: 'avatar-5',
    authorCity: 'Sylhet',
    mood: 'Need a Listener',
    lang: 'Bangla',
    text: 'মাঝে মাঝে খুব কাছের মানুষদের চেয়ে একদম অচেনা একজনকে মনের কথা বলা সহজ হয়। আজ দিনটা কেমন গেল তোমার?',
    reactions: { heart: 23, tea: 7, spark: 12 },
    replies: [
      { id: 'r2', authorName: 'শান্ত সকাল', authorAvatar: 'avatar-10', text: 'দিনটা একটু ক্লান্তিকর ছিল, তবে এই চিঠিটা পড়ে মনটা ভালো হয়ে গেল। আশা করি তুমি ভালো আছো!', createdAt: Date.now() - 3600000 }
    ],
    createdAt: Date.now() - 3600000 * 2.5
  },
  {
    id: 'chithi-seed-4',
    authorName: 'Bookworm BD',
    authorAvatar: 'avatar-8',
    authorCity: 'Rajshahi',
    mood: 'Chill & Fun',
    lang: 'English',
    text: 'If you could live inside any Humayun Ahmed character’s world for one weekend, would you pick Himu or Misir Ali?',
    reactions: { heart: 19, tea: 8, spark: 11 },
    replies: [],
    createdAt: Date.now() - 3600000 * 1.4
  }
];

function defaultStore() {
  return {
    stats: {
      peopleSoFar: 1284,
      strangersMet: 2640
    },
    accounts: {},
    friendChats: {},
    chithis: SEED_CHITHIS
  };
}

function loadStore() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
      return {
        stats: parsed.stats || defaultStore().stats,
        accounts: parsed.accounts || {},
        friendChats: parsed.friendChats || {},
        chithis: Array.isArray(parsed.chithis) && parsed.chithis.length ? parsed.chithis : SEED_CHITHIS
      };
    }
  } catch (err) {
    console.error('Store load fallback:', err.message);
  }
  return defaultStore();
}

const store = loadStore();
let saveTimer = null;
function persistStore() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = STORE_PATH + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
      fs.renameSync(tmp, STORE_PATH);
    } catch (err) {
      console.error('Store save error:', err.message);
    }
  }, 500);
}

// ---------- Password Hashing ----------
function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyPassword(password, salt, expectedHash) {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function sanitizeText(str, maxLen = 600) {
  if (typeof str !== 'string') return '';
  return str.replace(/\r\n/g, '\n').trim().slice(0, maxLen);
}

function makeId(prefix = 'id') {
  return `${prefix}-${crypto.randomBytes(6).toString('hex')}`;
}

function friendRoomKey(u1, u2) {
  return [u1.toLowerCase(), u2.toLowerCase()].sort().join('::');
}

// ---------- Auth REST API ----------
app.post('/api/auth/register', (req, res) => {
  const usernameRaw = sanitizeText(req.body?.username || '', 24);
  const username = usernameRaw.toLowerCase().replace(/[^a-z0-9_.-]/g, '');
  const password = String(req.body?.password || '');
  const displayName = sanitizeText(req.body?.displayName || usernameRaw, 30);
  const avatar = sanitizeText(req.body?.avatar || 'avatar-1', 24);

  if (username.length < 3) {
    return res.status(400).json({ error: 'Username must be at least 3 letters/numbers.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }
  if (store.accounts[username]) {
    return res.status(409).json({ error: 'That username is already taken.' });
  }

  const { salt, hash } = hashPassword(password);
  const account = {
    username,
    displayName: displayName || username,
    avatar,
    age: req.body?.age ? Math.min(99, Math.max(18, parseInt(req.body.age, 10) || 18)) : '',
    city: sanitizeText(req.body?.city || '', 40),
    gender: sanitizeText(req.body?.gender || '', 16),
    salt,
    hash,
    karma: { listener: 0, warm: 0, funny: 0, thoughtful: 0 },
    friends: [],
    createdAt: Date.now()
  };

  store.accounts[username] = account;
  store.stats.peopleSoFar += 1;
  persistStore();

  res.json({
    ok: true,
    user: publicAccount(account)
  });
});

app.post('/api/auth/login', (req, res) => {
  const username = sanitizeText(req.body?.username || '', 24).toLowerCase();
  const password = String(req.body?.password || '');
  const account = store.accounts[username];

  if (!account || !verifyPassword(password, account.salt, account.hash)) {
    return res.status(401).json({ error: 'Invalid username or password.' });
  }

  res.json({
    ok: true,
    user: publicAccount(account)
  });
});

function publicAccount(acc) {
  return {
    username: acc.username,
    displayName: acc.displayName,
    avatar: acc.avatar,
    age: acc.age,
    city: acc.city,
    gender: acc.gender,
    karma: acc.karma || { listener: 0, warm: 0, funny: 0, thoughtful: 0 },
    friends: acc.friends || []
  };
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, name: 'AddaGhor', online: users.size });
});

// ---------- Google AI Studio (Gemini) Server Proxy ----------
app.get('/api/ai/status', (_req, res) => {
  res.json({ configured: Boolean(process.env.GEMINI_API_KEY) });
});

app.post('/api/ai/generate', async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: 'Server GEMINI_API_KEY not configured.' });
  }
  const model = sanitizeText(req.body?.model || 'gemini-2.5-flash', 40).replace(/[^a-zA-Z0-9._-]/g, '');
  const systemPrompt = sanitizeText(req.body?.systemPrompt || 'You are a warm friend on AddaGhor.', 600);
  const prompt = sanitizeText(req.body?.prompt || '', 1200);
  const history = Array.isArray(req.body?.history) ? req.body.history.slice(-8) : [];
  if (!prompt) return res.status(400).json({ error: 'Prompt required.' });

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const contents = [
      ...history.map((m) => ({
        role: m.role === 'model' ? 'model' : 'user',
        parts: [{ text: sanitizeText(m.text || '', 600) }]
      })),
      { role: 'user', parts: [{ text: prompt }] }
    ];
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: { temperature: 0.85, maxOutputTokens: 240 }
      })
    });
    const data = await resp.json();
    if (!resp.ok) return res.status(resp.status).json({ error: data?.error?.message || 'Gemini API error' });
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    res.json({ ok: true, text: text.trim() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ---------- Real-Time State ----------
const users = new Map(); // socketId -> userObj
const matchQueue = new Map(); // socketId -> { joinedAt }
const rooms = new Map(); // roomId -> { id, members: [sid1, sid2], permissions, hearts, ambient, story, createdAt }
const reports = new Map(); // ip -> { count, blockedUntil }

// Permanent + User-created Adda Tables (চায়ের দোকান)
const tables = new Map();
function initDefaultTables() {
  const defaults = [
    {
      id: 'table-raat-adda',
      title: 'রাত ২টার চায়ের আড্ডা',
      subtitle: 'Late-night stories, rain & warm tea vibes',
      category: 'Adda',
      mode: 'voice',
      maxSeats: 8,
      ambient: 'rain',
      isPrivate: false,
      permanent: true,
      hostName: 'AddaGhor',
      members: new Map(),
      messages: [
        { id: makeId('tm'), senderName: 'AddaGhor', senderAvatar: 'avatar-1', text: 'চা-এর টেবিলে স্বাগতম! গল্প শুরু করো, চাইলে মাইক অন করেও কথা বলতে পারো।', system: true, createdAt: Date.now() }
      ]
    },
    {
      id: 'table-music-lyrics',
      title: 'গান, গিটার ও লিরিক্স',
      subtitle: 'Share your favorite Bangla bands, Coke Studio & acoustic tunes',
      category: 'Music',
      mode: 'voice',
      maxSeats: 8,
      ambient: 'lofi',
      isPrivate: false,
      permanent: true,
      hostName: 'AddaGhor',
      members: new Map(),
      messages: [
        { id: makeId('tm'), senderName: 'AddaGhor', senderAvatar: 'avatar-2', text: 'আজকের প্লেলিস্টে কোন গান চলছে?', system: true, createdAt: Date.now() }
      ]
    },
    {
      id: 'table-cricket-chill',
      title: 'Cricket & Chill Corner',
      subtitle: 'Match talk, hot takes & friendly banter',
      category: 'Cricket',
      mode: 'voice',
      maxSeats: 6,
      ambient: 'cafe',
      isPrivate: false,
      permanent: true,
      hostName: 'AddaGhor',
      members: new Map(),
      messages: [
        { id: makeId('tm'), senderName: 'AddaGhor', senderAvatar: 'avatar-4', text: 'Who is your all-time favorite cricketer? Drop it below!', system: true, createdAt: Date.now() }
      ]
    },
    {
      id: 'table-study-lofi',
      title: 'Study & Lo-Fi Focus Table',
      subtitle: 'Quiet company while studying, coding, or reading',
      category: 'Study',
      mode: 'video',
      maxSeats: 4,
      ambient: 'lofi',
      isPrivate: false,
      permanent: true,
      hostName: 'AddaGhor',
      members: new Map(),
      messages: [
        { id: makeId('tm'), senderName: 'AddaGhor', senderAvatar: 'avatar-6', text: 'Silent or soft check-in study table. What are you working on today?', system: true, createdAt: Date.now() }
      ]
    }
  ];
  for (const t of defaults) tables.set(t.id, t);
}
initDefaultTables();

function serializeTable(t) {
  return {
    id: t.id,
    title: t.title,
    subtitle: t.subtitle,
    category: t.category,
    mode: t.mode,
    maxSeats: t.maxSeats,
    ambient: t.ambient,
    isPrivate: t.isPrivate,
    permanent: !!t.permanent,
    hostName: t.hostName,
    memberCount: t.members.size,
    members: Array.from(t.members.values()).map((m) => ({
      socketId: m.socketId,
      name: m.name,
      avatar: m.avatar,
      city: m.city,
      micOn: !!m.micOn,
      camOn: !!m.camOn,
      speaking: !!m.speaking
    }))
  };
}

function getStatsPayload() {
  let free = 0;
  let searching = 0;
  let chatting = 0;
  let inTables = 0;
  for (const u of users.values()) {
    if (u.status === 'searching') searching++;
    else if (u.status === 'chatting') chatting++;
    else if (u.status === 'table') inTables++;
    else free++;
  }
  return {
    online: users.size,
    peopleSoFar: store.stats.peopleSoFar,
    strangersMet: store.stats.strangersMet,
    chithisCount: store.chithis.length,
    counts: { free, searching, chatting, inTables }
  };
}

function getDirectoryPayload() {
  const list = [];
  for (const u of users.values()) {
    if (!u.showOnline) continue;
    list.push({
      socketId: u.socketId,
      name: u.name,
      avatar: u.avatar,
      age: u.age,
      city: u.city,
      mood: u.mood,
      intent: u.intent,
      lang: u.lang,
      interests: u.interests.slice(0, 3),
      status: u.status,
      karma: u.karma
    });
  }
  return list.slice(0, 48);
}

let broadcastTimer = null;
function broadcastPresence() {
  if (broadcastTimer) return;
  broadcastTimer = setTimeout(() => {
    broadcastTimer = null;
    io.emit('presence:update', {
      stats: getStatsPayload(),
      directory: getDirectoryPayload(),
      tables: Array.from(tables.values()).filter((t) => !t.isPrivate).map(serializeTable)
    });
  }, 250);
}

// ---------- Matching Logic ----------
const ICEBREAKERS = {
  Bangla: [
    'আজকের দিনটাকে একটা গানের নামে ডাকলে কী নাম দিতে?',
    'রাত ২টায় ক্ষুধা লাগলে তোমার প্রথম পছন্দ কী—চা-বিস্কুট নাকি নুডলস?',
    'শেষ কবে কোনো অচেনা মানুষের সাথে দারুণ আড্ডা হয়েছিল?',
    'যদি এখনই বাংলাদেশের যেকোনো জায়গায় ঘুরতে যেতে পারতে, কোথায় যেতে?'
  ],
  Banglish: [
    'Cha naki coffee—ar kon dokaner cha tomar best lage?',
    'Ajker din ta 1 theke 10 er moddhe koto diba?',
    'Last kon movie ba series dekhe bhalo lagse?',
    'Raat jaga manush naki shokal bela utha person?'
  ],
  English: [
    'What is a small thing that unexpectedly made you smile recently?',
    'If we were sitting at a cozy tea stall right now, what story would you tell first?',
    'What song has been stuck in your head this week?',
    'Night owl or early bird—and what keeps you up at night?'
  ]
};

function computeMatchScore(a, b, strictGender) {
  if (a.socketId === b.socketId) return -1;
  if (a.skipList && a.skipList.has(b.socketId)) return -1;
  if (b.skipList && b.skipList.has(a.socketId)) return -1;

  if (strictGender) {
    if (a.prefer && a.prefer !== 'Anyone' && b.gender && a.prefer !== b.gender) return -1;
    if (b.prefer && b.prefer !== 'Anyone' && a.gender && b.prefer !== a.gender) return -1;
  }

  let score = 60;
  if (a.lang === 'Any' || b.lang === 'Any' || a.lang === b.lang) score += 12;
  if (a.intent && a.intent === b.intent) score += 8;
  if (a.mood && b.mood && a.mood === b.mood) score += 6;
  if (a.city && b.city && a.city === b.city) score += 4;

  const setA = new Set(a.interests || []);
  const shared = (b.interests || []).filter((i) => setA.has(i));
  score += Math.min(20, shared.length * 7);

  return Math.min(99, score);
}

function createChatRoom(userA, userB, contextNote = '') {
  matchQueue.delete(userA.socketId);
  matchQueue.delete(userB.socketId);

  const roomId = makeId('room');
  const setA = new Set(userA.interests || []);
  const sharedInterests = (userB.interests || []).filter((i) => setA.has(i));
  const vibeScore = Math.max(68, computeMatchScore(userA, userB, false));

  const chosenLang =
    userA.lang === 'Bangla' || userB.lang === 'Bangla'
      ? 'Bangla'
      : userA.lang === 'Banglish' || userB.lang === 'Banglish'
      ? 'Banglish'
      : 'English';
  const pool = ICEBREAKERS[chosenLang] || ICEBREAKERS.Banglish;
  const opener = pool[Math.floor(Math.random() * pool.length)];

  const room = {
    id: roomId,
    members: [userA.socketId, userB.socketId],
    permissions: {
      [userA.socketId]: { voice: false, video: false, media: false, links: false },
      [userB.socketId]: { voice: false, video: false, media: false, links: false }
    },
    hearts: new Set(),
    ambient: 'off',
    story: [],
    createdAt: Date.now()
  };

  rooms.set(roomId, room);
  userA.status = 'chatting';
  userA.roomId = roomId;
  userB.status = 'chatting';
  userB.roomId = roomId;

  const sA = io.sockets.sockets.get(userA.socketId);
  const sB = io.sockets.sockets.get(userB.socketId);
  if (sA) sA.join(roomId);
  if (sB) sB.join(roomId);

  store.stats.strangersMet += 1;
  persistStore();

  const publicPeer = (u) => ({
    socketId: u.socketId,
    name: u.name,
    username: u.username || null,
    isGuest: u.isGuest,
    avatar: u.avatar,
    age: u.age,
    city: u.city,
    mood: u.mood,
    intent: u.intent,
    lang: u.lang,
    interests: u.interests,
    karma: u.karma
  });

  if (sA) {
    sA.emit('match:found', {
      roomId,
      peer: publicPeer(userB),
      vibeScore,
      sharedInterests,
      opener,
      contextNote
    });
  }
  if (sB) {
    sB.emit('match:found', {
      roomId,
      peer: publicPeer(userA),
      vibeScore,
      sharedInterests,
      opener,
      contextNote
    });
  }

  broadcastPresence();
}

function tryMatch(socketId) {
  const me = users.get(socketId);
  if (!me || me.status !== 'searching') return;

  const entry = matchQueue.get(socketId);
  const waitedMs = entry ? Date.now() - entry.joinedAt : 0;
  const strictGender = waitedMs < 4000;

  let bestPeer = null;
  let bestScore = -1;

  for (const [otherId] of matchQueue.entries()) {
    if (otherId === socketId) continue;
    const other = users.get(otherId);
    if (!other || other.status !== 'searching') {
      matchQueue.delete(otherId);
      continue;
    }
    const score = computeMatchScore(me, other, strictGender);
    if (score > bestScore) {
      bestScore = score;
      bestPeer = other;
    }
  }

  if (bestPeer) {
    createChatRoom(me, bestPeer);
  }
}

// Periodic fallback matcher so strict gender relaxes after 4s
setInterval(() => {
  for (const [sid] of matchQueue.entries()) {
    if (matchQueue.has(sid)) tryMatch(sid);
  }
}, 2000);

// ---------- Game Prompts ----------
const GAMES = {
  truth: [
    'সত্যি বলো—শেষ কবে কাউকে না বলে নিজের মনে অনেকক্ষণ হেসেছিলে, কেন?',
    'What is one habit you secretly love even though people find it weird?',
    'তোমার জীবনের সবচেয়ে মজার বা অদ্ভুত "চা-এর আড্ডা" স্মৃতি কোনটা?',
    'If you could send a 1-sentence text to your 15-year-old self, what would it say?',
    'কোন গানটা শুনলে তোমার মন খারাপ থাকলেও একটু ভালো হয়ে যায়?'
  ],
  dare: [
    'Dare: এখনই আমাদের দুজনের মুড নিয়ে ২ লাইনের একটা মজার ছড়া লিখে দাও!',
    'Dare: Describe your city using ONLY 3 emojis and let me guess or react!',
    'Dare: Share the last photo caption or note you wrote on your phone (nothing private!).',
    'Dare: আমাকে একটা চমৎকার বাংলা বা ইংরেজি ডাকনাম দাও শুধু এই আড্ডার জন্য!'
  ],
  wyr: [
    'Would you rather: সারাজীবন ফ্রি টং-এর চা নাকি সারাজীবন ফ্রি বিরিয়ানি?',
    'Would you rather: পাহাড়ে বৃষ্টির রাত নাকি সমুদ্রপাড়ে চাঁদনী রাত?',
    'Would you rather: Know how to speak every language fluently OR play every musical instrument?',
    'Would you rather: Time travel 50 years into the past (Dhaka 1976) OR 50 years into the future?'
  ],
  icebreaker: [
    'তোমার মতে একটা ভালো বন্ধুত্বের সবচেয়ে জরুরি জিনিস কী?',
    'What is a movie, book, or song you wish you could experience for the first time again?',
    'বৃষ্টির দিনে তোমার আইডিয়াল প্ল্যান কী থাকে?',
    'If you had an extra 2 hours every day that nobody else had, how would you spend them?'
  ]
};

// ---------- Socket.IO Connection ----------
io.on('connection', (socket) => {
  const clientIp = socket.handshake.headers['x-forwarded-for']?.split(',')[0]?.trim() || socket.handshake.address;
  const guestNum = Math.floor(1000 + Math.random() * 8999);

  const user = {
    socketId: socket.id,
    ip: clientIp,
    isGuest: true,
    username: null,
    name: `Guest ${guestNum}`,
    avatar: `avatar-${(guestNum % 12) + 1}`,
    age: '',
    city: '',
    gender: '',
    intent: 'Adda',
    prefer: 'Anyone',
    lang: 'Any',
    mood: 'Ready for Adda',
    interests: [],
    karma: { listener: 0, warm: 0, funny: 0, thoughtful: 0 },
    showOnline: true,
    status: 'free',
    roomId: null,
    tableId: null,
    skipList: new Set()
  };

  users.set(socket.id, user);
  store.stats.peopleSoFar += 1;
  persistStore();

  socket.emit('init:state', {
    me: {
      socketId: user.socketId,
      name: user.name,
      avatar: user.avatar
    },
    stats: getStatsPayload(),
    directory: getDirectoryPayload(),
    tables: Array.from(tables.values()).filter((t) => !t.isPrivate).map(serializeTable),
    chithis: store.chithis.slice(0, 30)
  });

  broadcastPresence();

  // Profile / Account Sync
  socket.on('profile:update', (payload = {}) => {
    const u = users.get(socket.id);
    if (!u) return;

    if (payload.username && store.accounts[payload.username.toLowerCase()]) {
      const acc = store.accounts[payload.username.toLowerCase()];
      u.isGuest = false;
      u.username = acc.username;
      u.karma = acc.karma || u.karma;
      if (payload.name) acc.displayName = sanitizeText(payload.name, 30);
      if (payload.avatar) acc.avatar = sanitizeText(payload.avatar, 24);
      if (payload.city !== undefined) acc.city = sanitizeText(payload.city, 40);
      if (payload.age !== undefined) acc.age = payload.age ? Math.min(99, Math.max(18, parseInt(payload.age, 10) || 18)) : '';
      if (payload.gender !== undefined) acc.gender = sanitizeText(payload.gender, 16);
      persistStore();
    } else if (payload.isGuest) {
      u.isGuest = true;
      u.username = null;
    }

    if (payload.name) u.name = sanitizeText(payload.name, 30) || u.name;
    if (payload.avatar) u.avatar = sanitizeText(payload.avatar, 24);
    if (payload.age !== undefined) u.age = payload.age ? Math.min(99, Math.max(18, parseInt(payload.age, 10) || 18)) : '';
    if (payload.city !== undefined) u.city = sanitizeText(payload.city, 40);
    if (payload.gender !== undefined) u.gender = sanitizeText(payload.gender, 16);
    if (payload.intent) u.intent = sanitizeText(payload.intent, 30);
    if (payload.prefer) u.prefer = sanitizeText(payload.prefer, 16);
    if (payload.lang) u.lang = sanitizeText(payload.lang, 16);
    if (payload.mood !== undefined) u.mood = sanitizeText(payload.mood, 40);
    if (Array.isArray(payload.interests)) {
      u.interests = payload.interests.map((x) => sanitizeText(String(x), 24)).filter(Boolean).slice(0, 5);
    }
    if (typeof payload.showOnline === 'boolean') u.showOnline = payload.showOnline;

    broadcastPresence();
  });

  // Matchmaking
  socket.on('match:start', () => {
    const u = users.get(socket.id);
    if (!u) return;

    const rep = reports.get(u.ip);
    if (rep && rep.blockedUntil > Date.now()) {
      socket.emit('toast', { type: 'error', message: 'Temporarily paused due to community reports. Please try again later.' });
      return;
    }

    leaveCurrentRoom(socket.id, true);
    leaveCurrentTable(socket.id);

    u.status = 'searching';
    matchQueue.set(socket.id, { joinedAt: Date.now() });
    socket.emit('match:searching');
    broadcastPresence();
    tryMatch(socket.id);
  });

  socket.on('match:cancel', () => {
    const u = users.get(socket.id);
    if (!u) return;
    matchQueue.delete(socket.id);
    if (u.status === 'searching') u.status = 'free';
    socket.emit('match:cancelled');
    broadcastPresence();
  });

  // Direct Invite from Online Directory or Chithi
  socket.on('invite:send', ({ targetSocketId, contextNote = '' } = {}) => {
    const from = users.get(socket.id);
    const target = users.get(targetSocketId);
    if (!from || !target || from.socketId === target.socketId) return;

    const targetSock = io.sockets.sockets.get(targetSocketId);
    if (!targetSock) return;

    targetSock.emit('invite:incoming', {
      fromSocketId: from.socketId,
      name: from.name,
      avatar: from.avatar,
      city: from.city,
      mood: from.mood,
      interests: from.interests.slice(0, 3),
      contextNote: sanitizeText(contextNote, 120)
    });
    socket.emit('toast', { type: 'info', message: `Invite sent to ${target.name}` });
  });

  socket.on('invite:respond', ({ fromSocketId, accept, contextNote = '' } = {}) => {
    const me = users.get(socket.id);
    const from = users.get(fromSocketId);
    if (!me || !from) return;

    const fromSock = io.sockets.sockets.get(fromSocketId);
    if (!accept) {
      if (fromSock) fromSock.emit('toast', { type: 'info', message: `${me.name} is not free right now.` });
      return;
    }

    leaveCurrentRoom(socket.id, true);
    leaveCurrentRoom(fromSocketId, true);
    leaveCurrentTable(socket.id);
    leaveCurrentTable(fromSocketId);
    createChatRoom(from, me, contextNote);
  });

  // 1-on-1 Live Chat
  socket.on('chat:message', (payload = {}) => {
    const u = users.get(socket.id);
    if (!u || !u.roomId) return;
    const room = rooms.get(u.roomId);
    if (!room) return;

    const text = sanitizeText(payload.text || '', 1200);
    const voiceNote = typeof payload.voiceNote === 'string' && payload.voiceNote.startsWith('data:audio/') && payload.voiceNote.length < 1500000 ? payload.voiceNote : null;
    const imageData = typeof payload.imageData === 'string' && payload.imageData.startsWith('data:image/') && payload.imageData.length < 1800000 ? payload.imageData : null;

    if (!text && !voiceNote && !imageData) return;

    // Enforce media permission
    const [m1, m2] = room.members;
    const mediaAllowed = room.permissions[m1]?.media && room.permissions[m2]?.media;
    if ((voiceNote || imageData) && !mediaAllowed) {
      socket.emit('toast', { type: 'info', message: 'Both people need to enable "Photos & Voice" first.' });
      return;
    }

    const msg = {
      id: makeId('msg'),
      senderId: socket.id,
      senderName: u.name,
      senderAvatar: u.avatar,
      text,
      voiceNote,
      imageData,
      replyTo: payload.replyTo ? { id: String(payload.replyTo.id), text: sanitizeText(payload.replyTo.text || '', 80), senderName: sanitizeText(payload.replyTo.senderName || '', 30) } : null,
      vanish: !!payload.vanish,
      reactions: {},
      createdAt: Date.now()
    };

    io.to(room.id).emit('chat:message', msg);
  });

  socket.on('chat:typing', ({ isTyping, flavor = '' } = {}) => {
    const u = users.get(socket.id);
    if (!u || !u.roomId) return;
    socket.to(u.roomId).emit('chat:typing', { isTyping: !!isTyping, flavor: sanitizeText(flavor, 24) });
  });

  socket.on('chat:react', ({ msgId, emoji } = {}) => {
    const u = users.get(socket.id);
    if (!u || !u.roomId || !msgId || !emoji) return;
    io.to(u.roomId).emit('chat:react', { msgId, emoji: sanitizeText(emoji, 8), by: socket.id });
  });

  socket.on('chat:unsend', ({ msgId } = {}) => {
    const u = users.get(socket.id);
    if (!u || !u.roomId || !msgId) return;
    io.to(u.roomId).emit('chat:unsend', { msgId, by: socket.id });
  });

  socket.on('chat:nudge', () => {
    const u = users.get(socket.id);
    if (!u || !u.roomId) return;
    socket.to(u.roomId).emit('chat:nudge', { fromName: u.name });
  });

  socket.on('chat:permission', ({ key, value } = {}) => {
    const u = users.get(socket.id);
    if (!u || !u.roomId) return;
    const room = rooms.get(u.roomId);
    if (!room || !['voice', 'video', 'media', 'links'].includes(key)) return;

    room.permissions[socket.id][key] = !!value;
    const [m1, m2] = room.members;
    const mutual = {
      voice: !!(room.permissions[m1]?.voice && room.permissions[m2]?.voice),
      video: !!(room.permissions[m1]?.video && room.permissions[m2]?.video),
      media: !!(room.permissions[m1]?.media && room.permissions[m2]?.media),
      links: !!(room.permissions[m1]?.links && room.permissions[m2]?.links)
    };

    io.to(room.id).emit('chat:permissions', {
      by: socket.id,
      byName: u.name,
      changedKey: key,
      changedVal: !!value,
      mutual,
      perUser: room.permissions
    });
  });

  socket.on('chat:ambient', ({ mode } = {}) => {
    const u = users.get(socket.id);
    if (!u || !u.roomId) return;
    const room = rooms.get(u.roomId);
    if (!room) return;
    const valid = ['off', 'rain', 'cafe', 'lofi'].includes(mode) ? mode : 'off';
    room.ambient = valid;
    io.to(room.id).emit('chat:ambient', { mode: valid, byName: u.name });
  });

  // Mini-Games in 1-on-1 Chat
  socket.on('chat:game', ({ type, customLine = '' } = {}) => {
    const u = users.get(socket.id);
    if (!u || !u.roomId) return;
    const room = rooms.get(u.roomId);
    if (!room) return;

    if (type === 'story' && customLine) {
      const line = sanitizeText(customLine, 180);
      room.story.push({ author: u.name, text: line });
      io.to(room.id).emit('chat:game', {
        type: 'story',
        author: u.name,
        line,
        story: room.story.slice(-12)
      });
      return;
    }

    if (type === 'twotruths' && customLine) {
      io.to(room.id).emit('chat:game', {
        type: 'twotruths',
        author: u.name,
        prompt: sanitizeText(customLine, 320)
      });
      return;
    }

    const pool = GAMES[type] || GAMES.icebreaker;
    const prompt = pool[Math.floor(Math.random() * pool.length)];
    io.to(room.id).emit('chat:game', {
      type,
      author: u.name,
      prompt
    });
  });

  // Live Shared Doodle Canvas
  socket.on('chat:doodle', (stroke) => {
    const u = users.get(socket.id);
    if (!u || !u.roomId) return;
    socket.to(u.roomId).emit('chat:doodle', stroke);
  });

  // Mutual Heart -> Friends
  socket.on('chat:heart', () => {
    const u = users.get(socket.id);
    if (!u || !u.roomId) return;
    const room = rooms.get(u.roomId);
    if (!room) return;

    room.hearts.add(socket.id);
    socket.to(room.id).emit('chat:heart:peer', { fromName: u.name });

    if (room.hearts.size >= 2) {
      const [s1, s2] = room.members;
      const u1 = users.get(s1);
      const u2 = users.get(s2);
      let savedFriends = false;

      if (u1?.username && u2?.username && store.accounts[u1.username] && store.accounts[u2.username]) {
        const a1 = store.accounts[u1.username];
        const a2 = store.accounts[u2.username];
        if (!a1.friends.some((f) => f.username === a2.username)) {
          a1.friends.push({ username: a2.username, tag: 'Friend', since: Date.now() });
        }
        if (!a2.friends.some((f) => f.username === a1.username)) {
          a2.friends.push({ username: a1.username, tag: 'Friend', since: Date.now() });
        }
        persistStore();
        savedFriends = true;
      }

      io.to(room.id).emit('chat:heart:mutual', { savedFriends });
    }
  });

  // Kindness / Karma Badge
  socket.on('chat:karma', ({ badge } = {}) => {
    const u = users.get(socket.id);
    if (!u || !u.roomId) return;
    const room = rooms.get(u.roomId);
    if (!room || !['listener', 'warm', 'funny', 'thoughtful'].includes(badge)) return;

    const peerId = room.members.find((id) => id !== socket.id);
    const peer = users.get(peerId);
    if (!peer) return;

    peer.karma[badge] = (peer.karma[badge] || 0) + 1;
    if (peer.username && store.accounts[peer.username]) {
      store.accounts[peer.username].karma = peer.karma;
      persistStore();
    }

    const peerSock = io.sockets.sockets.get(peerId);
    if (peerSock) {
      peerSock.emit('karma:received', { badge, fromName: u.name, karma: peer.karma });
    }
    socket.emit('toast', { type: 'success', message: `Kindness badge sent to ${peer.name}!` });
  });

  // WebRTC Signaling (1-on-1 Voice/Video)
  socket.on('webrtc:signal', (data) => {
    const u = users.get(socket.id);
    if (!u || !u.roomId) return;
    socket.to(u.roomId).emit('webrtc:signal', { ...data, from: socket.id });
  });

  socket.on('chat:leave', ({ skip = false } = {}) => {
    const u = users.get(socket.id);
    if (u && u.roomId && skip) {
      const room = rooms.get(u.roomId);
      const peerId = room?.members.find((id) => id !== socket.id);
      if (peerId) u.skipList.add(peerId);
    }
    leaveCurrentRoom(socket.id, true);
  });

  socket.on('chat:report', () => {
    const u = users.get(socket.id);
    if (!u || !u.roomId) return;
    const room = rooms.get(u.roomId);
    const peerId = room?.members.find((id) => id !== socket.id);
    const peer = users.get(peerId);
    if (peer) {
      const rec = reports.get(peer.ip) || { count: 0, blockedUntil: 0 };
      rec.count += 1;
      if (rec.count >= 3) rec.blockedUntil = Date.now() + 60 * 60 * 1000;
      reports.set(peer.ip, rec);
      u.skipList.add(peerId);
    }
    leaveCurrentRoom(socket.id, true);
    socket.emit('toast', { type: 'info', message: 'Reported and disconnected safely.' });
  });

  // ---------- Chithi (Message in a Bottle) ----------
  socket.on('chithi:create', ({ text, mood = 'Deep Talk', lang = 'Bangla' } = {}) => {
    const u = users.get(socket.id);
    if (!u) return;
    const clean = sanitizeText(text || '', 360);
    if (clean.length < 6) {
      socket.emit('toast', { type: 'error', message: 'Write at least a short sentence for your Chithi.' });
      return;
    }

    const chithi = {
      id: makeId('chithi'),
      authorSocketId: socket.id,
      authorName: u.name,
      authorAvatar: u.avatar,
      authorCity: u.city || 'Bangladesh',
      mood: sanitizeText(mood, 30),
      lang: sanitizeText(lang, 16),
      text: clean,
      reactions: { heart: 0, tea: 0, spark: 0 },
      replies: [],
      createdAt: Date.now()
    };

    store.chithis.unshift(chithi);
    if (store.chithis.length > 80) store.chithis.length = 80;
    persistStore();

    io.emit('chithi:new', chithi);
    broadcastPresence();
  });

  socket.on('chithi:react', ({ chithiId, kind } = {}) => {
    const c = store.chithis.find((x) => x.id === chithiId);
    if (!c || !['heart', 'tea', 'spark'].includes(kind)) return;
    c.reactions[kind] = (c.reactions[kind] || 0) + 1;
    persistStore();
    io.emit('chithi:updated', c);
  });

  socket.on('chithi:reply', ({ chithiId, text } = {}) => {
    const u = users.get(socket.id);
    const c = store.chithis.find((x) => x.id === chithiId);
    const clean = sanitizeText(text || '', 260);
    if (!u || !c || !clean) return;

    c.replies.push({
      id: makeId('rep'),
      authorName: u.name,
      authorAvatar: u.avatar,
      text: clean,
      createdAt: Date.now()
    });
    persistStore();
    io.emit('chithi:updated', c);
  });

  // ---------- Adda Tables (চায়ের দোকান — Visual Group Rooms) ----------
  socket.on('table:create', (payload = {}) => {
    const u = users.get(socket.id);
    if (!u) return;
    const title = sanitizeText(payload.title || '', 50);
    if (title.length < 3) {
      socket.emit('toast', { type: 'error', message: 'Give your Adda Table a name (at least 3 chars).' });
      return;
    }
    const mode = payload.mode === 'video' ? 'video' : 'voice';
    const maxSeats = mode === 'video' ? 4 : Math.min(8, Math.max(2, parseInt(payload.maxSeats, 10) || 6));

    const table = {
      id: makeId('table'),
      title,
      subtitle: sanitizeText(payload.subtitle || 'Open conversation table', 90),
      category: sanitizeText(payload.category || 'Adda', 24),
      mode,
      maxSeats,
      ambient: sanitizeText(payload.ambient || 'off', 16),
      isPrivate: !!payload.isPrivate,
      permanent: false,
      hostName: u.name,
      members: new Map(),
      messages: [
        { id: makeId('tm'), senderName: 'AddaGhor', senderAvatar: u.avatar, text: `${u.name} opened "${title}". Pull up a chair!`, system: true, createdAt: Date.now() }
      ]
    };

    tables.set(table.id, table);
    joinTable(socket, table.id);
    broadcastPresence();
  });

  socket.on('table:join', ({ tableId } = {}) => {
    joinTable(socket, tableId);
  });

  socket.on('table:leave', () => {
    leaveCurrentTable(socket.id);
  });

  socket.on('table:message', ({ text } = {}) => {
    const u = users.get(socket.id);
    if (!u || !u.tableId) return;
    const t = tables.get(u.tableId);
    const clean = sanitizeText(text || '', 800);
    if (!t || !clean) return;

    const msg = {
      id: makeId('tm'),
      senderId: socket.id,
      senderName: u.name,
      senderAvatar: u.avatar,
      text: clean,
      createdAt: Date.now()
    };
    t.messages.push(msg);
    if (t.messages.length > 80) t.messages.shift();
    io.to(`table:${t.id}`).emit('table:message', msg);
  });

  socket.on('table:ambient', ({ mode } = {}) => {
    const u = users.get(socket.id);
    if (!u || !u.tableId) return;
    const t = tables.get(u.tableId);
    if (!t) return;
    t.ambient = ['off', 'rain', 'cafe', 'lofi'].includes(mode) ? mode : 'off';
    io.to(`table:${t.id}`).emit('table:ambient', { mode: t.ambient, byName: u.name });
  });

  socket.on('table:mediaState', ({ micOn, camOn, speaking } = {}) => {
    const u = users.get(socket.id);
    if (!u || !u.tableId) return;
    const t = tables.get(u.tableId);
    if (!t || !t.members.has(socket.id)) return;
    const m = t.members.get(socket.id);
    if (typeof micOn === 'boolean') m.micOn = micOn;
    if (typeof camOn === 'boolean') m.camOn = camOn;
    if (typeof speaking === 'boolean') m.speaking = speaking;
    io.to(`table:${t.id}`).emit('table:state', serializeTable(t));
  });

  socket.on('table:webrtc', ({ targetSocketId, signal } = {}) => {
    const targetSock = io.sockets.sockets.get(targetSocketId);
    if (targetSock) {
      targetSock.emit('table:webrtc', { fromSocketId: socket.id, signal });
    }
  });

  // ---------- Friends & Saved Chats ----------
  socket.on('friends:list', () => {
    const u = users.get(socket.id);
    if (!u || !u.username || !store.accounts[u.username]) {
      socket.emit('friends:list', { friends: [] });
      return;
    }
    const acc = store.accounts[u.username];
    const onlineUsernames = new Set(Array.from(users.values()).map((x) => x.username).filter(Boolean));
    const list = (acc.friends || []).map((f) => {
      const fAcc = store.accounts[f.username];
      return {
        username: f.username,
        displayName: fAcc?.displayName || f.username,
        avatar: fAcc?.avatar || 'avatar-1',
        city: fAcc?.city || '',
        karma: fAcc?.karma || { listener: 0, warm: 0, funny: 0, thoughtful: 0 },
        tag: f.tag || 'Friend',
        online: onlineUsernames.has(f.username),
        since: f.since
      };
    });
    socket.emit('friends:list', { friends: list });
  });

  socket.on('friends:tag', ({ friendUsername, tag } = {}) => {
    const u = users.get(socket.id);
    if (!u || !u.username || !store.accounts[u.username]) return;
    const acc = store.accounts[u.username];
    const f = (acc.friends || []).find((x) => x.username === friendUsername);
    if (f && ['Bestie', 'Liked', 'Friend'].includes(tag)) {
      f.tag = tag;
      persistStore();
    }
  });

  socket.on('friends:history', ({ friendUsername } = {}) => {
    const u = users.get(socket.id);
    if (!u || !u.username || !friendUsername) return;
    const key = friendRoomKey(u.username, friendUsername);
    socket.emit('friends:history', {
      friendUsername,
      messages: (store.friendChats[key] || []).slice(-60)
    });
  });

  socket.on('friends:message', ({ friendUsername, text } = {}) => {
    const u = users.get(socket.id);
    const clean = sanitizeText(text || '', 1000);
    if (!u || !u.username || !friendUsername || !clean) return;

    const key = friendRoomKey(u.username, friendUsername);
    if (!store.friendChats[key]) store.friendChats[key] = [];
    const msg = {
      id: makeId('fm'),
      from: u.username,
      fromName: u.name,
      fromAvatar: u.avatar,
      text: clean,
      createdAt: Date.now()
    };
    store.friendChats[key].push(msg);
    if (store.friendChats[key].length > 150) store.friendChats[key].shift();
    persistStore();

    socket.emit('friends:message', { friendUsername, msg });
    for (const [sid, peer] of users.entries()) {
      if (peer.username === friendUsername) {
        const ps = io.sockets.sockets.get(sid);
        if (ps) ps.emit('friends:message', { friendUsername: u.username, msg });
      }
    }
  });

  // Disconnect cleanup
  socket.on('disconnect', () => {
    matchQueue.delete(socket.id);
    leaveCurrentRoom(socket.id, true);
    leaveCurrentTable(socket.id);
    users.delete(socket.id);
    broadcastPresence();
  });
});

function joinTable(socket, tableId) {
  const u = users.get(socket.id);
  const t = tables.get(tableId);
  if (!u || !t) {
    socket.emit('toast', { type: 'error', message: 'That Adda Table no longer exists.' });
    return;
  }
  if (t.members.size >= t.maxSeats && !t.members.has(socket.id)) {
    socket.emit('toast', { type: 'info', message: 'This table is full right now.' });
    return;
  }

  leaveCurrentRoom(socket.id, true);
  leaveCurrentTable(socket.id);

  u.status = 'table';
  u.tableId = t.id;
  t.members.set(socket.id, {
    socketId: socket.id,
    name: u.name,
    avatar: u.avatar,
    city: u.city,
    micOn: false,
    camOn: false,
    speaking: false
  });

  socket.join(`table:${t.id}`);
  socket.emit('table:joined', {
    table: serializeTable(t),
    messages: t.messages.slice(-50)
  });
  io.to(`table:${t.id}`).emit('table:state', serializeTable(t));
  broadcastPresence();
}

function leaveCurrentTable(socketId) {
  const u = users.get(socketId);
  if (!u || !u.tableId) return;
  const t = tables.get(u.tableId);
  const sock = io.sockets.sockets.get(socketId);
  if (sock) sock.leave(`table:${u.tableId}`);

  if (t) {
    t.members.delete(socketId);
    io.to(`table:${t.id}`).emit('table:state', serializeTable(t));
    if (!t.permanent && t.members.size === 0) {
      tables.delete(t.id);
    }
  }

  u.tableId = null;
  if (u.status === 'table') u.status = 'free';
  broadcastPresence();
}

function leaveCurrentRoom(socketId, notifyPeer = false) {
  const u = users.get(socketId);
  if (!u || !u.roomId) return;
  const roomId = u.roomId;
  const room = rooms.get(roomId);

  const sock = io.sockets.sockets.get(socketId);
  if (sock) sock.leave(roomId);

  u.roomId = null;
  if (u.status === 'chatting') u.status = 'free';

  if (room) {
    for (const memberId of room.members) {
      if (memberId !== socketId) {
        const peer = users.get(memberId);
        const peerSock = io.sockets.sockets.get(memberId);
        if (peer) {
          peer.roomId = null;
          if (peer.status === 'chatting') peer.status = 'free';
        }
        if (peerSock) {
          peerSock.leave(roomId);
          if (notifyPeer) peerSock.emit('chat:ended', { byName: u.name });
        }
      }
    }
    rooms.delete(roomId);
  }
  broadcastPresence();
}

server.listen(PORT, () => {
  console.log(`AddaGhor (আড্ডাঘর) running on http://localhost:${PORT}`);
});
