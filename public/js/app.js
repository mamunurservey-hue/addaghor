(() => {
  const socket = io();

  const INTERESTS = [
    'চা & আড্ডা', 'Cricket', 'Music', 'Movies', 'Coding', 'Anime',
    'Books', 'Poetry', 'Travel', 'Startups', 'Late Night', 'Gaming',
    'Photography', 'Foodie', 'Football', 'Art & Sketch', 'Psychology', 'Lo-Fi',
    'Bangla Bands', 'Philosophy', 'Memes', 'Fitness', 'Cooking', 'Tech'
  ];

  // ---------- App State ----------
  const state = {
    uiLang: localStorage.getItem('ag_ui_lang') || 'en',
    theme: localStorage.getItem('ag_theme') || 'light',
    textSize: localStorage.getItem('ag_text_size') || 'normal',
    sounds: localStorage.getItem('ag_sounds') !== 'false',
    view: 'chat',
    authTab: 'guest',
    me: {
      socketId: null,
      isGuest: true,
      username: null,
      name: localStorage.getItem('ag_name') || '',
      avatar: localStorage.getItem('ag_avatar') || 'avatar-1',
      age: localStorage.getItem('ag_age') || '',
      city: localStorage.getItem('ag_city') || '',
      gender: localStorage.getItem('ag_gender') || '',
      intent: 'Adda',
      prefer: 'Anyone',
      lang: 'Any',
      mood: 'Ready for Adda',
      interests: JSON.parse(localStorage.getItem('ag_interests') || '[]'),
      showOnline: true,
      karma: { listener: 0, warm: 0, funny: 0, thoughtful: 0 }
    },
    directory: [],
    chithis: [],
    tables: [],
    tableFilter: 'All',
    activeChat: null, // { roomId, peer, vibeScore, sharedInterests, mutualPerms, myPerms, vanish, replyTo }
    activeTable: null,
    activeFriend: null,
    friends: [],
    pendingInvite: null,
    doodleColor: '#1E5649',
    pc: null,
    localStream: null,
    mediaRecorder: null,
    recordingChunks: []
  };

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- Toast ----------
  function showToast(msg) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    $('toastStack').appendChild(el);
    setTimeout(() => el.remove(), 3400);
  }

  // ---------- Apply Theme, Size & Bilingual i18n ----------
  function applyPreferences() {
    document.documentElement.setAttribute('data-theme', state.theme);
    document.documentElement.setAttribute('data-text-size', state.textSize);
    document.querySelectorAll('#themeSeg .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.themeOpt === state.theme));
    document.querySelectorAll('#textSizeSeg .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.sizeOpt === state.textSize));
    $('toggleSounds').checked = state.sounds;

    const dict = window.AddaI18n[state.uiLang] || window.AddaI18n.en;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.dataset.i18n;
      if (dict[key]) el.textContent = dict[key];
    });
    $('btnLangToggle').textContent = state.uiLang === 'en' ? 'বাংলা' : 'EN';
  }

  // ---------- Render Hero & Avatars ----------
  function renderIdentityUI() {
    $('heroAvatarLeft').innerHTML = AddaAvatars.renderSvg('avatar-1', 48);
    $('heroAvatarRight').innerHTML = AddaAvatars.renderSvg('avatar-2', 48);
    $('setupAvatarPreview').innerHTML = AddaAvatars.renderSvg(state.me.avatar, 50);
    $('topAvatarWrap').innerHTML = AddaAvatars.renderSvg(state.me.avatar, 28);
    $('topUserName').textContent = state.me.name || 'Guest';

    // Populate avatar picker
    const grid = $('avatarPickerGrid');
    grid.innerHTML = AddaAvatars.PERSONAS.map((p) => `
      <button type="button" class="avatar-opt ${p.id === state.me.avatar ? 'selected' : ''}" data-pick-av="${p.id}">
        ${AddaAvatars.renderSvg(p.id, 42)}
        <span>${p.label}</span>
      </button>
    `).join('');

    grid.querySelectorAll('[data-pick-av]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.me.avatar = btn.dataset.pickAv;
        localStorage.setItem('ag_avatar', state.me.avatar);
        renderIdentityUI();
        syncProfile();
      });
    });

    // Logged in banner
    if (!state.me.isGuest && state.me.username) {
      $('loggedInBanner').classList.remove('hidden');
      $('loggedInLabel').textContent = `@${state.me.username} (${state.me.name})`;
      const k = state.me.karma || {};
      const totalK = (k.listener || 0) + (k.warm || 0) + (k.funny || 0) + (k.thoughtful || 0);
      $('karmaSummary').textContent = totalK > 0
        ? `💛 ${k.listener || 0} Listener · ☕ ${k.warm || 0} Warm · 😄 ${k.funny || 0} Funny · ✨ ${k.thoughtful || 0} Thoughtful`
        : 'Account active — mutual hearts save to Friends';
      $('friendsGuestPrompt').classList.add('hidden');
      $('friendsAuthedPanel').classList.remove('hidden');
    } else {
      $('loggedInBanner').classList.add('hidden');
      $('friendsGuestPrompt').classList.remove('hidden');
      $('friendsAuthedPanel').classList.add('hidden');
    }
  }

  function renderInterestChips() {
    const wrap = $('interestChips');
    wrap.innerHTML = INTERESTS.map((item) => {
      const sel = state.me.interests.includes(item);
      return `<button type="button" class="chip ${sel ? 'selected' : ''}" data-int="${esc(item)}">${esc(item)}</button>`;
    }).join('');
    $('interestCounter').textContent = `(${state.me.interests.length}/5)`;

    wrap.querySelectorAll('[data-int]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.int;
        const idx = state.me.interests.indexOf(val);
        if (idx >= 0) {
          state.me.interests.splice(idx, 1);
        } else if (state.me.interests.length < 5) {
          state.me.interests.push(val);
        } else {
          showToast('You can pick up to 5 interests.');
          return;
        }
        localStorage.setItem('ag_interests', JSON.stringify(state.me.interests));
        renderInterestChips();
        syncProfile();
      });
    });
  }

  function syncProfile() {
    const nameVal = $('inputName').value.trim();
    if (nameVal) {
      state.me.name = nameVal;
      localStorage.setItem('ag_name', nameVal);
    }
    state.me.age = $('inputAge').value.trim();
    state.me.city = $('inputCity').value;
    state.me.lang = $('inputLang').value;
    state.me.mood = $('inputMood').value;
    state.me.showOnline = $('toggleShowOnline').checked;
    localStorage.setItem('ag_age', state.me.age);
    localStorage.setItem('ag_city', state.me.city);
    localStorage.setItem('ag_gender', state.me.gender);
    $('topUserName').textContent = state.me.name || 'Guest';

    socket.emit('profile:update', {
      isGuest: state.me.isGuest,
      username: state.me.username,
      name: state.me.name,
      avatar: state.me.avatar,
      age: state.me.age,
      city: state.me.city,
      gender: state.me.gender,
      intent: state.me.intent,
      prefer: state.me.prefer,
      lang: state.me.lang,
      mood: state.me.mood,
      interests: state.me.interests,
      showOnline: state.me.showOnline
    });
  }

  // ---------- View Switching ----------
  function switchView(view) {
    state.view = view;
    document.querySelectorAll('.view-section').forEach((s) => s.classList.add('hidden'));
    const map = { chat: 'viewChat', chithi: 'viewChithi', tables: 'viewTables', friends: 'viewFriends' };
    $(map[view] || 'viewChat').classList.remove('hidden');

    document.querySelectorAll('.nav-pill, .mobile-nav-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.view === view);
    });

    if (view === 'friends' && !state.me.isGuest) {
      socket.emit('friends:list');
    }
  }

  // ---------- Render Online Directory ----------
  function renderDirectory(stats, list) {
    $('topOnlineCount').textContent = stats.online;
    $('statOnline').textContent = stats.online;
    $('statPeople').textContent = Number(stats.peopleSoFar).toLocaleString();
    $('statMet').textContent = Number(stats.strangersMet).toLocaleString();

    const c = stats.counts || {};
    $('dirStatsPills').innerHTML = `
      <span class="dir-stat">🟢 Free: ${c.free || 0}</span>
      <span class="dir-stat">🔎 Searching: ${c.searching || 0}</span>
      <span class="dir-stat">💬 Chatting: ${c.chatting || 0}</span>
      <span class="dir-stat">☕ In Tables: ${c.inTables || 0}</span>
    `;

    const grid = $('directoryGrid');
    const others = (list || []).filter((p) => p.socketId !== state.me.socketId);
    if (!others.length) {
      grid.innerHTML = `<div style="grid-column: 1 / -1; color: var(--ink-3); font-size: 0.88rem; padding: 10px 0;">
        You're the first one visible right now—share AddaGhor with a friend or open a second tab to test live matching!
      </div>`;
      return;
    }

    grid.innerHTML = others.map((p) => `
      <button type="button" class="person-card" data-invite="${esc(p.socketId)}">
        <div style="flex-shrink:0;">${AddaAvatars.renderSvg(p.avatar, 42)}</div>
        <div class="person-meta">
          <div class="person-name">${esc(p.name)} ${p.age ? `<span style="font-weight:400; color:var(--ink-3);">${esc(p.age)}</span>` : ''}</div>
          <div class="person-sub">${esc(p.city || 'Bangladesh')} · ${esc(p.mood || p.intent)}</div>
        </div>
        <span class="status-tag">${esc(p.status)}</span>
      </button>
    `).join('');

    grid.querySelectorAll('[data-invite]').forEach((btn) => {
      btn.addEventListener('click', () => {
        syncProfile();
        socket.emit('invite:send', { targetSocketId: btn.dataset.invite });
      });
    });
  }

  // ---------- 1-on-1 Chat UI ----------
  function showChatSubPanel(panel) {
    $('chatHomePanel').classList.toggle('hidden', panel !== 'home');
    $('chatSearchingPanel').classList.toggle('hidden', panel !== 'searching');
    $('chatActivePanel').classList.toggle('hidden', panel !== 'active');
  }

  function openActiveChat(data) {
    state.activeChat = {
      roomId: data.roomId,
      peer: data.peer,
      vibeScore: data.vibeScore,
      sharedInterests: data.sharedInterests || [],
      mutualPerms: { voice: false, video: false, media: false, links: false },
      myPerms: { voice: false, video: false, media: false, links: false },
      vanish: false,
      replyTo: null,
      hearted: false
    };

    switchView('chat');
    showChatSubPanel('active');
    if (state.sounds) AddaAmbient.playChime('match');

    $('peerAvatarWrap').innerHTML = AddaAvatars.renderSvg(data.peer.avatar, 44);
    $('peerName').textContent = data.peer.name;
    $('vibeBadge').textContent = `${data.vibeScore}% Vibe Match`;
    const metaParts = [data.peer.city || 'Bangladesh', data.peer.age ? `${data.peer.age}y` : null, data.peer.mood].filter(Boolean);
    $('peerMeta').textContent = metaParts.join(' · ');

    // Mood-adaptive subtle chat card tint
    const card = $('chatCard');
    card.classList.remove('mood-deep', 'mood-adda');
    if ((data.peer.intent || '').includes('Deep') || (state.me.intent || '').includes('Deep')) {
      card.classList.add('mood-deep');
    } else {
      card.classList.add('mood-adda');
    }

    // Reset controls
    $('btnHeartPeer').textContent = '♡ Heart';
    $('btnHeartPeer').classList.remove('btn-terracotta');
    $('btnVanishToggle').classList.remove('on');
    $('videoStrip').classList.add('hidden');
    $('btnStartCall').classList.add('hidden');
    $('btnHangupCall').classList.add('hidden');
    document.querySelectorAll('[data-perm]').forEach((b) => b.classList.remove('on', 'mutual'));
    document.querySelectorAll('[data-ambient]').forEach((b) => b.classList.toggle('on', b.dataset.ambient === 'off'));
    AddaAmbient.setMode('off');
    clearDoodleCanvas(false);

    // Render Vibe Match Card + Suggested Opener
    const sharedText = data.sharedInterests?.length
      ? `You both enjoy <strong>${data.sharedInterests.map(esc).join(', ')}</strong>.`
      : `Fresh perspective! Say hi and see where the adda goes.`;
    const ctxHtml = data.contextNote ? `<div style="font-size:0.8rem; color:var(--terracotta); margin-bottom:6px;">✉ From Chithi: "${esc(data.contextNote)}"</div>` : '';

    $('messagesList').innerHTML = `
      <div class="vibe-card">
        <div style="font-weight:700; color:var(--primary); font-size:0.9rem;">✨ Connected with ${esc(data.peer.name)} · ${data.vibeScore}% Vibe Match</div>
        ${ctxHtml}
        <p>${sharedText}</p>
        <button type="button" class="opener-btn" id="btnUseOpener">💬 Try opener: "${esc(data.opener)}"</button>
      </div>
    `;

    const openerBtn = $('btnUseOpener');
    if (openerBtn) {
      openerBtn.addEventListener('click', () => {
        socket.emit('chat:message', { text: data.opener, vanish: state.activeChat?.vanish });
        openerBtn.remove();
      });
    }
    $('chatInput').focus();
  }

  function appendSystemMessage(text) {
    const el = document.createElement('div');
    el.className = 'sys-msg';
    el.textContent = text;
    $('messagesList').appendChild(el);
    scrollMessages();
  }

  function appendChatMessage(msg) {
    const isMine = msg.senderId === state.me.socketId;
    const row = document.createElement('div');
    row.className = `msg-row ${isMine ? 'mine' : 'theirs'}`;
    row.dataset.msgId = msg.id;

    let bodyHtml = '';
    if (msg.replyTo) {
      bodyHtml += `<div class="msg-reply-ref">↩ <strong>${esc(msg.replyTo.senderName)}:</strong> ${esc(msg.replyTo.text)}</div>`;
    }
    if (msg.text) {
      bodyHtml += `<div>${esc(msg.text)}</div>`;
    }
    if (msg.voiceNote) {
      bodyHtml += `<audio controls src="${msg.voiceNote}" style="max-width:220px; height:32px; margin-top:4px;"></audio>`;
    }
    if (msg.imageData) {
      bodyHtml += `<img src="${msg.imageData}" alt="Shared photo" style="max-width:220px; border-radius:10px; margin-top:4px; display:block;" />`;
    }

    const timeStr = new Date(msg.createdAt || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    row.innerHTML = `
      <div class="msg-bubble ${msg.vanish ? 'vanish' : ''}">${bodyHtml}</div>
      <div class="msg-reactions" data-reacts="${msg.id}"></div>
      <div class="msg-meta">
        <span>${msg.vanish ? '⏳ 30s · ' : ''}${timeStr}</span>
        <span class="msg-tools">
          <button type="button" class="msg-tool-btn" data-act="reply">↩</button>
          <button type="button" class="msg-tool-btn" data-act="react" data-e="❤️">❤️</button>
          <button type="button" class="msg-tool-btn" data-act="react" data-e="😄">😄</button>
          <button type="button" class="msg-tool-btn" data-act="react" data-e="☕">☕</button>
          ${isMine ? '<button type="button" class="msg-tool-btn" data-act="unsend">🗑</button>' : ''}
        </span>
      </div>
    `;

    row.querySelector('[data-act="reply"]').addEventListener('click', () => {
      if (!state.activeChat) return;
      state.activeChat.replyTo = { id: msg.id, senderName: msg.senderName, text: msg.text || 'Voice/Media' };
      $('replyBarText').textContent = `Replying to ${msg.senderName}: ${(msg.text || 'Media').slice(0, 60)}`;
      $('replyBar').classList.remove('hidden');
      $('chatInput').focus();
    });

    row.querySelectorAll('[data-act="react"]').forEach((rb) => {
      rb.addEventListener('click', () => {
        socket.emit('chat:react', { msgId: msg.id, emoji: rb.dataset.e });
      });
    });

    const unsendBtn = row.querySelector('[data-act="unsend"]');
    if (unsendBtn) {
      unsendBtn.addEventListener('click', () => socket.emit('chat:unsend', { msgId: msg.id }));
    }

    $('messagesList').appendChild(row);
    scrollMessages();

    if (msg.vanish) {
      setTimeout(() => {
        row.style.opacity = '0.25';
        setTimeout(() => row.remove(), 450);
      }, 30000);
    }

    if (!isMine && state.sounds) AddaAmbient.playChime('msg');
  }

  function scrollMessages() {
    const list = $('messagesList');
    list.scrollTop = list.scrollHeight;
  }

  // ---------- Live Shared Doodle Canvas ----------
  const canvas = $('doodleCanvas');
  const ctx = canvas.getContext('2d');
  let drawing = false;
  let lastPt = null;

  function getCanvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height
    };
  }

  function drawStroke(from, to, color, size = 3) {
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
  }

  function clearDoodleCanvas(emit = true) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (emit && state.activeChat) socket.emit('chat:doodle', { clear: true });
  }

  canvas.addEventListener('pointerdown', (e) => {
    drawing = true;
    lastPt = getCanvasPos(e);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drawing || !lastPt) return;
    const pt = getCanvasPos(e);
    drawStroke(lastPt, pt, state.doodleColor, 3);
    if (state.activeChat) {
      socket.emit('chat:doodle', { from: lastPt, to: pt, color: state.doodleColor, size: 3 });
    }
    lastPt = pt;
  });
  window.addEventListener('pointerup', () => { drawing = false; lastPt = null; });

  // ---------- WebRTC 1-on-1 Voice/Video Call ----------
  async function startWebRTCCall(isInitiator = true) {
    if (!state.activeChat) return;
    const useVideo = state.activeChat.mutualPerms.video;
    const useAudio = state.activeChat.mutualPerms.voice || useVideo;
    if (!useAudio) {
      showToast('Both people must allow Voice or Video first.');
      return;
    }

    try {
      state.localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: useVideo });
      $('localVideo').srcObject = state.localStream;
      if (useVideo) $('videoStrip').classList.remove('hidden');

      state.pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
      state.localStream.getTracks().forEach((t) => state.pc.addTrack(t, state.localStream));

      state.pc.ontrack = (ev) => {
        $('remoteVideo').srcObject = ev.streams[0];
        $('videoStrip').classList.remove('hidden');
      };
      state.pc.onicecandidate = (ev) => {
        if (ev.candidate) socket.emit('webrtc:signal', { type: 'ice', candidate: ev.candidate });
      };

      $('btnStartCall').classList.add('hidden');
      $('btnHangupCall').classList.remove('hidden');

      if (isInitiator) {
        const offer = await state.pc.createOffer();
        await state.pc.setLocalDescription(offer);
        socket.emit('webrtc:signal', { type: 'offer', sdp: offer });
        appendSystemMessage(useVideo ? '📹 Calling with video...' : '📞 Calling with voice...');
      }
    } catch (err) {
      showToast('Could not access microphone/camera: ' + err.message);
      endWebRTCCall(false);
    }
  }

  function endWebRTCCall(notify = true) {
    if (state.pc) { state.pc.close(); state.pc = null; }
    if (state.localStream) {
      state.localStream.getTracks().forEach((t) => t.stop());
      state.localStream = null;
    }
    $('videoStrip').classList.add('hidden');
    $('btnHangupCall').classList.add('hidden');
    if (state.activeChat && (state.activeChat.mutualPerms.voice || state.activeChat.mutualPerms.video)) {
      $('btnStartCall').classList.remove('hidden');
    }
    if (notify && state.activeChat) socket.emit('webrtc:signal', { type: 'hangup' });
  }

  // ---------- Chithi (Message in a Bottle) ----------
  function renderChithis() {
    const grid = $('chithiGrid');
    grid.innerHTML = state.chithis.map((c) => {
      const repliesHtml = (c.replies || []).slice(-3).map((r) => `
        <div class="chithi-reply-item">
          <strong>${esc(r.authorName)}:</strong> ${esc(r.text)}
        </div>
      `).join('');

      return `
        <article class="chithi-card" data-cid="${esc(c.id)}">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
            <div style="display:flex; align-items:center; gap:9px;">
              ${AddaAvatars.renderSvg(c.authorAvatar, 34)}
              <div>
                <div style="font-weight:600; font-size:0.88rem;">${esc(c.authorName)}</div>
                <div style="font-size:0.74rem; color:var(--ink-3);">${esc(c.authorCity || 'Bangladesh')}</div>
              </div>
            </div>
            <span class="chithi-stamp">${esc(c.mood || 'Chithi')}</span>
          </div>

          <p class="chithi-body">“${esc(c.text)}”</p>

          <div class="chithi-footer">
            <div style="display:flex; gap:6px;">
              <button type="button" class="mini-toggle" data-creact="${esc(c.id)}" data-kind="heart">❤️ ${c.reactions?.heart || 0}</button>
              <button type="button" class="mini-toggle" data-creact="${esc(c.id)}" data-kind="tea">☕ ${c.reactions?.tea || 0}</button>
              <button type="button" class="mini-toggle" data-creact="${esc(c.id)}" data-kind="spark">✨ ${c.reactions?.spark || 0}</button>
            </div>
            ${c.authorSocketId && c.authorSocketId !== state.me.socketId
              ? `<button type="button" class="btn btn-outline btn-sm" data-cchat="${esc(c.authorSocketId)}" data-cnote="${esc(c.text.slice(0, 70))}">💬 Chat</button>`
              : ''}
          </div>

          ${repliesHtml ? `<div class="chithi-replies">${repliesHtml}</div>` : ''}

          <form class="chithi-reply-form" data-creply="${esc(c.id)}" style="display:flex; gap:6px; margin-top:4px;">
            <input class="input" type="text" placeholder="Leave a warm reply..." style="padding:7px 10px; font-size:0.82rem;" />
            <button class="btn btn-outline btn-sm" type="submit">Reply</button>
          </form>
        </article>
      `;
    }).join('');

    grid.querySelectorAll('[data-creact]').forEach((b) => {
      b.addEventListener('click', () => {
        socket.emit('chithi:react', { chithiId: b.dataset.creact, kind: b.dataset.kind });
      });
    });

    grid.querySelectorAll('[data-cchat]').forEach((b) => {
      b.addEventListener('click', () => {
        syncProfile();
        socket.emit('invite:send', { targetSocketId: b.dataset.cchat, contextNote: b.dataset.cnote });
      });
    });

    grid.querySelectorAll('.chithi-reply-form').forEach((f) => {
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        const inp = f.querySelector('input');
        const text = inp.value.trim();
        if (!text) return;
        syncProfile();
        socket.emit('chithi:reply', { chithiId: f.dataset.creply, text });
        inp.value = '';
      });
    });
  }

  // ---------- Adda Tables (Visual Circular Rooms) ----------
  function renderTablesDirectory() {
    const grid = $('tablesGrid');
    const filtered = state.tables.filter((t) => state.tableFilter === 'All' || t.category === state.tableFilter);
    grid.innerHTML = filtered.map((t) => {
      const seats = [];
      for (let i = 0; i < t.maxSeats; i++) {
        const m = t.members[i];
        seats.push(m
          ? `<div class="seat-dot filled" title="${esc(m.name)}">${AddaAvatars.renderSvg(m.avatar, 32)}</div>`
          : `<div class="seat-dot" title="Empty seat"></div>`
        );
      }
      return `
        <div class="table-card">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
            <div>
              <h3 class="card-title" style="font-size:1.1rem;">${esc(t.title)}</h3>
              <div style="font-size:0.83rem; color:var(--ink-2); margin-top:2px;">${esc(t.subtitle)}</div>
            </div>
            <span class="chithi-stamp">${esc(t.category)}</span>
          </div>
          <div class="mini-ring">${seats.join('')}</div>
          <div style="display:flex; align-items:center; justify-content:space-between; margin-top:auto;">
            <span style="font-size:0.8rem; color:var(--ink-3);">☕ ${t.memberCount}/${t.maxSeats} seated · ${t.ambient !== 'off' ? t.ambient : 'quiet'}</span>
            <button type="button" class="btn btn-primary btn-sm" data-join-table="${esc(t.id)}">Pull up a chair</button>
          </div>
        </div>
      `;
    }).join('');

    grid.querySelectorAll('[data-join-table]').forEach((b) => {
      b.addEventListener('click', () => {
        syncProfile();
        socket.emit('table:join', { tableId: b.dataset.joinTable });
      });
    });
  }

  function renderActiveTable(table) {
    state.activeTable = table;
    $('tablesDirectoryPanel').classList.add('hidden');
    $('activeTablePanel').classList.remove('hidden');
    $('activeTableTitle').textContent = table.title;
    $('activeTableSub').textContent = table.subtitle;
    $('tableSeatCount').textContent = `${table.memberCount} / ${table.maxSeats} seated`;

    // Render circular table with seats positioned around a 112px radius
    const ring = $('circularTableRing');
    let html = `
      <div class="table-center-disc">
        <div style="font-size:1.45rem;">☕</div>
        <div style="font-family:var(--font-serif); font-size:0.86rem; font-weight:600; line-height:1.2; margin-top:3px;">${esc(table.category)}</div>
        <div style="font-size:0.7rem; color:var(--ink-3); margin-top:2px;">${table.ambient !== 'off' ? `vibe: ${table.ambient}` : 'AddaGhor'}</div>
      </div>
    `;

    const total = table.maxSeats;
    const radius = 112;
    const cx = 140;
    const cy = 140;
    for (let i = 0; i < total; i++) {
      const angle = (i / total) * Math.PI * 2 - Math.PI / 2;
      const x = cx + Math.cos(angle) * radius;
      const y = cy + Math.sin(angle) * radius;
      const m = table.members[i];
      if (m) {
        html += `
          <div class="ring-seat" style="left:${x}px; top:${y}px;">
            <div class="ring-seat-av ${m.micOn ? 'speaking' : ''}">${AddaAvatars.renderSvg(m.avatar, 44)}</div>
            <div class="ring-seat-name">${m.micOn ? '🎙 ' : ''}${esc(m.name)}</div>
          </div>
        `;
      } else {
        html += `
          <div class="ring-seat" style="left:${x}px; top:${y}px; opacity:0.45;">
            <div class="ring-seat-av" style="border-style:dashed; font-size:0.72rem; color:var(--ink-3);">Open</div>
          </div>
        `;
      }
    }
    ring.innerHTML = html;

    const myMember = table.members.find((m) => m.socketId === state.me.socketId);
    $('btnTableMic').textContent = myMember?.micOn ? '🎙 Mic On' : '🎙 Mic Off';
    $('btnTableAmbient').textContent = `🎵 Vibe: ${table.ambient}`;
  }

  function appendTableMessage(msg) {
    const list = $('tableMessagesList');
    if (msg.system) {
      const el = document.createElement('div');
      el.className = 'sys-msg';
      el.textContent = msg.text;
      list.appendChild(el);
    } else {
      const isMine = msg.senderId === state.me.socketId;
      const row = document.createElement('div');
      row.className = `msg-row ${isMine ? 'mine' : 'theirs'}`;
      row.innerHTML = `
        ${!isMine ? `<div style="font-size:0.74rem; color:var(--ink-3); margin-bottom:2px;">${esc(msg.senderName)}</div>` : ''}
        <div class="msg-bubble">${esc(msg.text)}</div>
      `;
      list.appendChild(row);
    }
    list.scrollTop = list.scrollHeight;
  }

  // ---------- Friends UI ----------
  function renderFriendsList() {
    const wrap = $('friendsList');
    if (!state.friends.length) {
      wrap.innerHTML = `<div style="color:var(--ink-3); font-size:0.88rem; padding:12px;">No friends yet. Tap ♡ Heart during a great 1-on-1 Adda—if they heart you back, you'll appear here!</div>`;
      return;
    }
    wrap.innerHTML = state.friends.map((f) => `
      <button type="button" class="person-card" data-open-friend="${esc(f.username)}">
        ${AddaAvatars.renderSvg(f.avatar, 40)}
        <div class="person-meta">
          <div class="person-name">${esc(f.displayName)}</div>
          <div class="person-sub">${f.online ? '🟢 Online' : 'Offline'} · ${esc(f.tag)}</div>
        </div>
      </button>
    `).join('');

    wrap.querySelectorAll('[data-open-friend]').forEach((b) => {
      b.addEventListener('click', () => {
        state.activeFriend = b.dataset.openFriend;
        const f = state.friends.find((x) => x.username === state.activeFriend);
        $('activeFriendName').textContent = f ? `${f.displayName} (@${f.username})` : state.activeFriend;
        socket.emit('friends:history', { friendUsername: state.activeFriend });
      });
    });
  }

  // ---------- Socket Listeners ----------
  socket.on('init:state', (data) => {
    state.me.socketId = data.me.socketId;
    if (!state.me.name) {
      state.me.name = data.me.name;
      $('inputName').value = state.me.name;
    }
    state.directory = data.directory || [];
    state.tables = data.tables || [];
    state.chithis = data.chithis || [];

    renderIdentityUI();
    renderDirectory(data.stats, state.directory);
    renderChithis();
    renderTablesDirectory();
    syncProfile();

    // Auto-join table if URL has ?table=<id>
    const params = new URLSearchParams(window.location.search);
    if (params.get('table')) {
      switchView('tables');
      socket.emit('table:join', { tableId: params.get('table') });
    }
  });

  socket.on('presence:update', (data) => {
    state.directory = data.directory || [];
    state.tables = data.tables || [];
    renderDirectory(data.stats, state.directory);
    renderTablesDirectory();
  });

  socket.on('toast', ({ message }) => showToast(message));

  socket.on('match:searching', () => {
    $('searchingAvatar').innerHTML = AddaAvatars.renderSvg(state.me.avatar, 64);
    showChatSubPanel('searching');
  });

  socket.on('match:cancelled', () => showChatSubPanel('home'));

  socket.on('match:found', (data) => openActiveChat(data));

  socket.on('invite:incoming', (inv) => {
    state.pendingInvite = inv;
    $('inviteAvatar').innerHTML = AddaAvatars.renderSvg(inv.avatar, 60);
    $('inviteTitle').textContent = `${inv.name} wants to start an Adda!`;
    $('inviteDesc').textContent = inv.contextNote
      ? `Replied to your Chithi: "${inv.contextNote}"`
      : `${inv.city || 'Bangladesh'} · ${inv.mood || 'Ready for Adda'}`;
    $('modalInvite').classList.remove('hidden');
    if (state.sounds) AddaAmbient.playChime('match');
  });

  socket.on('chat:message', (msg) => appendChatMessage(msg));

  socket.on('chat:typing', ({ isTyping }) => {
    $('typingBar').textContent = isTyping && state.activeChat ? `${state.activeChat.peer.name} is typing...` : '';
  });

  socket.on('chat:react', ({ msgId, emoji }) => {
    const box = document.querySelector(`[data-reacts="${msgId}"]`);
    if (box) {
      const span = document.createElement('span');
      span.className = 'react-pill';
      span.textContent = emoji;
      box.appendChild(span);
    }
  });

  socket.on('chat:unsend', ({ msgId }) => {
    const row = document.querySelector(`[data-msg-id="${msgId}"]`);
    if (row) {
      const bubble = row.querySelector('.msg-bubble');
      if (bubble) {
        bubble.textContent = 'Message unsent';
        bubble.style.opacity = '0.55';
        bubble.style.fontStyle = 'italic';
      }
    }
  });

  socket.on('chat:nudge', ({ fromName }) => {
    const card = $('chatCard');
    card.classList.remove('nudge-shake');
    void card.offsetWidth;
    card.classList.add('nudge-shake');
    if (state.sounds) AddaAmbient.playChime('nudge');
    appendSystemMessage(`👋 ${fromName} sent you a gentle nudge!`);
  });

  socket.on('chat:permissions', ({ byName, changedKey, changedVal, mutual }) => {
    if (!state.activeChat) return;
    state.activeChat.mutualPerms = mutual;
    document.querySelectorAll('[data-perm]').forEach((b) => {
      const k = b.dataset.perm;
      b.classList.toggle('mutual', !!mutual[k]);
    });
    const canCall = mutual.voice || mutual.video;
    $('btnStartCall').classList.toggle('hidden', !canCall || !!state.pc);
    appendSystemMessage(`${byName} ${changedVal ? 'enabled' : 'disabled'} ${changedKey}. ${mutual[changedKey] ? 'Now unlocked for both!' : ''}`);
  });

  socket.on('chat:ambient', ({ mode, byName }) => {
    document.querySelectorAll('[data-ambient]').forEach((b) => b.classList.toggle('on', b.dataset.ambient === mode));
    AddaAmbient.setMode(mode);
    appendSystemMessage(`🎵 ${byName} set the room ambience to: ${mode}`);
  });

  socket.on('chat:game', (g) => {
    const card = document.createElement('div');
    card.className = 'game-card';
    if (g.type === 'story') {
      const lines = (g.story || []).map((s) => `<div><strong>${esc(s.author)}:</strong> ${esc(s.text)}</div>`).join('');
      card.innerHTML = `<div class="game-card-tag">📖 Story Builder</div>${lines}`;
    } else {
      card.innerHTML = `<div class="game-card-tag">🎲 ${esc(g.type)} · started by ${esc(g.author)}</div><div>${esc(g.prompt)}</div>`;
    }
    $('messagesList').appendChild(card);
    scrollMessages();
  });

  socket.on('chat:doodle', (stroke) => {
    if (stroke.clear) clearDoodleCanvas(false);
    else if (stroke.from && stroke.to) drawStroke(stroke.from, stroke.to, stroke.color, stroke.size || 3);
  });

  socket.on('chat:heart:peer', ({ fromName }) => {
    appendSystemMessage(`💛 ${fromName} hearted this conversation! Tap Heart back if you'd like to stay Friends.`);
  });

  socket.on('chat:heart:mutual', ({ savedFriends }) => {
    appendSystemMessage(savedFriends
      ? '✨ Mutual Heart! You are now saved in each other’s Friends list.'
      : '✨ Mutual Heart! Create an account anytime to keep Friends across sessions.');
    if (state.sounds) AddaAmbient.playChime('match');
  });

  socket.on('karma:received', ({ badge, fromName, karma }) => {
    state.me.karma = karma;
    renderIdentityUI();
    showToast(`✦ ${fromName} gave you a "${badge}" Kindness Badge!`);
  });

  socket.on('webrtc:signal', async (sig) => {
    if (!state.activeChat) return;
    if (sig.type === 'hangup') {
      endWebRTCCall(false);
      appendSystemMessage('Call ended.');
      return;
    }
    if (sig.type === 'offer') {
      await startWebRTCCall(false);
      if (!state.pc) return;
      await state.pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
      const ans = await state.pc.createAnswer();
      await state.pc.setLocalDescription(ans);
      socket.emit('webrtc:signal', { type: 'answer', sdp: ans });
    } else if (sig.type === 'answer' && state.pc) {
      await state.pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
    } else if (sig.type === 'ice' && state.pc && sig.candidate) {
      try { await state.pc.addIceCandidate(new RTCIceCandidate(sig.candidate)); } catch {}
    }
  });

  socket.on('chat:ended', ({ byName }) => {
    endWebRTCCall(false);
    AddaAmbient.setMode('off');
    appendSystemMessage(`${byName} left the Adda. Tap "Next" to meet someone new!`);
    state.activeChat = null;
  });

  // Chithi real-time updates
  socket.on('chithi:new', (c) => {
    state.chithis.unshift(c);
    renderChithis();
  });
  socket.on('chithi:updated', (updated) => {
    const idx = state.chithis.findIndex((x) => x.id === updated.id);
    if (idx >= 0) state.chithis[idx] = updated;
    renderChithis();
  });

  // Adda Table events
  socket.on('table:joined', ({ table, messages }) => {
    switchView('tables');
    $('tableMessagesList').innerHTML = '';
    renderActiveTable(table);
    (messages || []).forEach(appendTableMessage);
    if (table.ambient && table.ambient !== 'off') AddaAmbient.setMode(table.ambient);
  });

  socket.on('table:state', (table) => {
    if (state.activeTable && state.activeTable.id === table.id) {
      renderActiveTable(table);
    }
  });

  socket.on('table:message', (msg) => appendTableMessage(msg));

  socket.on('table:ambient', ({ mode }) => {
    if (state.activeTable) {
      state.activeTable.ambient = mode;
      renderActiveTable(state.activeTable);
      AddaAmbient.setMode(mode);
    }
  });

  // Friends events
  socket.on('friends:list', ({ friends }) => {
    state.friends = friends || [];
    renderFriendsList();
  });

  socket.on('friends:history', ({ friendUsername, messages }) => {
    if (state.activeFriend !== friendUsername) return;
    const list = $('friendMessagesList');
    list.innerHTML = '';
    (messages || []).forEach((m) => {
      const row = document.createElement('div');
      row.className = `msg-row ${m.from === state.me.username ? 'mine' : 'theirs'}`;
      row.innerHTML = `<div class="msg-bubble">${esc(m.text)}</div>`;
      list.appendChild(row);
    });
    list.scrollTop = list.scrollHeight;
  });

  socket.on('friends:message', ({ friendUsername, msg }) => {
    if (state.activeFriend === friendUsername) {
      const list = $('friendMessagesList');
      const row = document.createElement('div');
      row.className = `msg-row ${msg.from === state.me.username ? 'mine' : 'theirs'}`;
      row.innerHTML = `<div class="msg-bubble">${esc(msg.text)}</div>`;
      list.appendChild(row);
      list.scrollTop = list.scrollHeight;
    } else {
      showToast(`New message from ${msg.fromName}`);
    }
  });

  // ---------- DOM Event Bindings ----------
  function bindEvents() {
    // Nav
    document.querySelectorAll('.nav-pill, .mobile-nav-btn').forEach((b) => {
      b.addEventListener('click', () => switchView(b.dataset.view));
    });
    $('btnBrandHome').addEventListener('click', () => switchView('chat'));
    $('btnProfileChip').addEventListener('click', () => {
      switchView('chat');
      $('inputName').focus();
    });

    // Bilingual toggle
    $('btnLangToggle').addEventListener('click', () => {
      state.uiLang = state.uiLang === 'en' ? 'bn' : 'en';
      localStorage.setItem('ag_ui_lang', state.uiLang);
      applyPreferences();
    });

    // Modals
    $('btnSettings').addEventListener('click', () => $('modalSettings').classList.remove('hidden'));
    $('btnGuide').addEventListener('click', () => $('modalGuide').classList.remove('hidden'));
    $('btnOpenCreateTable').addEventListener('click', () => $('modalCreateTable').classList.remove('hidden'));
    $('btnKarmaModal').addEventListener('click', () => $('modalKarma').classList.remove('hidden'));

    document.querySelectorAll('[data-close-modal]').forEach((b) => {
      b.addEventListener('click', () => $(b.dataset.closeModal).classList.add('hidden'));
    });

    // Settings controls
    document.querySelectorAll('#themeSeg .seg-btn').forEach((b) => {
      b.addEventListener('click', () => {
        state.theme = b.dataset.themeOpt;
        localStorage.setItem('ag_theme', state.theme);
        applyPreferences();
      });
    });
    document.querySelectorAll('#textSizeSeg .seg-btn').forEach((b) => {
      b.addEventListener('click', () => {
        state.textSize = b.dataset.sizeOpt;
        localStorage.setItem('ag_text_size', state.textSize);
        applyPreferences();
      });
    });
    $('toggleSounds').addEventListener('change', (e) => {
      state.sounds = e.target.checked;
      localStorage.setItem('ag_sounds', String(state.sounds));
    });
    $('ambientVol').addEventListener('input', (e) => AddaAmbient.setVolume(e.target.value));
    $('btnCopyInviteSite').addEventListener('click', () => {
      navigator.clipboard?.writeText(window.location.origin).then(() => showToast('AddaGhor link copied!'));
    });

    // Auth Tabs
    document.querySelectorAll('[data-auth-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        state.authTab = b.dataset.authTab;
        document.querySelectorAll('[data-auth-tab]').forEach((x) => x.classList.toggle('active', x === b));
        $('authCredsBox').classList.toggle('hidden', state.authTab === 'guest');
        $('btnAuthSubmit').textContent = state.authTab === 'login' ? 'Log in' : 'Create account';
        $('authError').textContent = '';
      });
    });

    $('btnGoCreateAccount').addEventListener('click', () => {
      switchView('chat');
      document.querySelector('[data-auth-tab="register"]').click();
      $('inputUsername').focus();
    });

    $('btnAuthSubmit').addEventListener('click', async () => {
      const username = $('inputUsername').value.trim();
      const password = $('inputPassword').value;
      const endpoint = state.authTab === 'login' ? '/api/auth/login' : '/api/auth/register';
      $('authError').textContent = '';

      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username,
            password,
            displayName: $('inputName').value.trim() || username,
            avatar: state.me.avatar,
            age: $('inputAge').value,
            city: $('inputCity').value,
            gender: state.me.gender
          })
        });
        const data = await res.json();
        if (!res.ok) {
          $('authError').textContent = data.error || 'Could not sign in.';
          return;
        }
        state.me.isGuest = false;
        state.me.username = data.user.username;
        state.me.name = data.user.displayName;
        state.me.avatar = data.user.avatar || state.me.avatar;
        state.me.karma = data.user.karma || state.me.karma;
        $('inputName').value = state.me.name;
        $('authCredsBox').classList.add('hidden');
        renderIdentityUI();
        syncProfile();
        showToast(`Welcome to AddaGhor, ${state.me.name}!`);
      } catch {
        $('authError').textContent = 'Network error. Please try again.';
      }
    });

    $('btnLogout').addEventListener('click', () => {
      state.me.isGuest = true;
      state.me.username = null;
      renderIdentityUI();
      syncProfile();
      showToast('Logged out (continuing as Guest).');
    });

    // Avatar Picker Toggle
    $('btnToggleAvatarPicker').addEventListener('click', () => {
      $('avatarPickerGrid').classList.toggle('hidden');
    });

    // Profile inputs
    ['inputName', 'inputAge', 'inputCity', 'inputLang', 'inputMood', 'toggleShowOnline'].forEach((id) => {
      $(id).addEventListener('change', syncProfile);
    });

    // Segmented controls
    document.querySelectorAll('[data-seg]').forEach((group) => {
      const key = group.dataset.seg;
      group.querySelectorAll('.seg-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          group.querySelectorAll('.seg-btn').forEach((x) => x.classList.remove('active'));
          btn.classList.add('active');
          state.me[key] = btn.dataset.val;
          syncProfile();
        });
      });
    });

    // Matchmaking
    $('btnStartMatch').addEventListener('click', () => {
      syncProfile();
      socket.emit('match:start');
    });
    $('btnCancelSearch').addEventListener('click', () => socket.emit('match:cancel'));

    // Invite Modal
    $('btnAcceptInvite').addEventListener('click', () => {
      if (state.pendingInvite) {
        socket.emit('invite:respond', {
          fromSocketId: state.pendingInvite.fromSocketId,
          accept: true,
          contextNote: state.pendingInvite.contextNote || ''
        });
      }
      $('modalInvite').classList.add('hidden');
      state.pendingInvite = null;
    });
    $('btnDeclineInvite').addEventListener('click', () => {
      if (state.pendingInvite) {
        socket.emit('invite:respond', { fromSocketId: state.pendingInvite.fromSocketId, accept: false });
      }
      $('modalInvite').classList.add('hidden');
      state.pendingInvite = null;
    });

    // Active Chat Controls
    let typingTimer = null;
    $('chatInput').addEventListener('input', () => {
      if (!state.activeChat) return;
      socket.emit('chat:typing', { isTyping: true });
      clearTimeout(typingTimer);
      typingTimer = setTimeout(() => socket.emit('chat:typing', { isTyping: false }), 1400);
    });

    $('chatForm').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!state.activeChat) return;
      const text = $('chatInput').value.trim();
      if (!text) return;
      socket.emit('chat:message', {
        text,
        vanish: state.activeChat.vanish,
        replyTo: state.activeChat.replyTo
      });
      $('chatInput').value = '';
      state.activeChat.replyTo = null;
      $('replyBar').classList.add('hidden');
      socket.emit('chat:typing', { isTyping: false });
    });

    $('btnCancelReply').addEventListener('click', () => {
      if (state.activeChat) state.activeChat.replyTo = null;
      $('replyBar').classList.add('hidden');
    });

    $('btnVanishToggle').addEventListener('click', () => {
      if (!state.activeChat) return;
      state.activeChat.vanish = !state.activeChat.vanish;
      $('btnVanishToggle').classList.toggle('on', state.activeChat.vanish);
      showToast(state.activeChat.vanish ? '⏳ 30s Vanish Mode ON' : 'Vanish Mode OFF');
    });

    $('btnNudge').addEventListener('click', () => {
      if (!state.activeChat) return;
      socket.emit('chat:nudge');
      showToast('Sent a gentle nudge 👋');
    });

    // Voice Note Recorder
    $('btnVoiceNote').addEventListener('click', async () => {
      if (!state.activeChat) return;
      if (!state.activeChat.mutualPerms.media) {
        showToast('Both people must allow "Photos & Audio" first.');
        return;
      }
      if (state.mediaRecorder && state.mediaRecorder.state === 'recording') {
        state.mediaRecorder.stop();
        $('btnVoiceNote').textContent = '🎤';
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        state.recordingChunks = [];
        state.mediaRecorder = new MediaRecorder(stream);
        state.mediaRecorder.ondataavailable = (ev) => state.recordingChunks.push(ev.data);
        state.mediaRecorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(state.recordingChunks, { type: 'audio/webm' });
          const reader = new FileReader();
          reader.onloadend = () => {
            socket.emit('chat:message', { voiceNote: reader.result, vanish: state.activeChat?.vanish });
          };
          reader.readAsDataURL(blob);
        };
        state.mediaRecorder.start();
        $('btnVoiceNote').textContent = '⏹';
        showToast('Recording voice note... click again to send.');
      } catch {
        showToast('Microphone permission denied.');
      }
    });

    // Consent toggles
    document.querySelectorAll('[data-perm]').forEach((b) => {
      b.addEventListener('click', () => {
        if (!state.activeChat) return;
        const k = b.dataset.perm;
        state.activeChat.myPerms[k] = !state.activeChat.myPerms[k];
        b.classList.toggle('on', state.activeChat.myPerms[k]);
        socket.emit('chat:permission', { key: k, value: state.activeChat.myPerms[k] });
      });
    });

    $('btnStartCall').addEventListener('click', () => startWebRTCCall(true));
    $('btnHangupCall').addEventListener('click', () => endWebRTCCall(true));

    // Ambient soundscape
    document.querySelectorAll('[data-ambient]').forEach((b) => {
      b.addEventListener('click', () => {
        if (!state.activeChat) return;
        socket.emit('chat:ambient', { mode: b.dataset.ambient });
      });
    });

    // Games & Doodle Drawer
    $('btnToggleDrawer').addEventListener('click', () => {
      $('gamesDrawer').classList.toggle('hidden');
      $('chatActivePanel').classList.toggle('with-drawer', !$('gamesDrawer').classList.contains('hidden'));
    });
    $('btnCloseDrawer').addEventListener('click', () => {
      $('gamesDrawer').classList.add('hidden');
      $('chatActivePanel').classList.remove('with-drawer');
    });
    document.querySelectorAll('.swatch').forEach((s) => {
      s.addEventListener('click', () => {
        document.querySelectorAll('.swatch').forEach((x) => x.classList.remove('active'));
        s.classList.add('active');
        state.doodleColor = s.dataset.color;
      });
    });
    $('btnClearDoodle').addEventListener('click', () => clearDoodleCanvas(true));

    document.querySelectorAll('[data-game]').forEach((b) => {
      b.addEventListener('click', () => {
        if (!state.activeChat) return;
        socket.emit('chat:game', { type: b.dataset.game });
      });
    });

    $('storyForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const line = $('storyInput').value.trim();
      if (!line || !state.activeChat) return;
      socket.emit('chat:game', { type: 'story', customLine: line });
      $('storyInput').value = '';
    });

    // Heart, Karma, Next, Leave, Report
    $('btnHeartPeer').addEventListener('click', () => {
      if (!state.activeChat || state.activeChat.hearted) return;
      state.activeChat.hearted = true;
      $('btnHeartPeer').textContent = '♥ Hearted';
      socket.emit('chat:heart');
    });

    document.querySelectorAll('[data-karma]').forEach((b) => {
      b.addEventListener('click', () => {
        socket.emit('chat:karma', { badge: b.dataset.karma });
        $('modalKarma').classList.add('hidden');
      });
    });

    $('btnNextStranger').addEventListener('click', () => {
      endWebRTCCall(true);
      AddaAmbient.setMode('off');
      socket.emit('chat:leave', { skip: true });
      state.activeChat = null;
      socket.emit('match:start');
    });

    $('btnLeaveChat').addEventListener('click', () => {
      endWebRTCCall(true);
      AddaAmbient.setMode('off');
      socket.emit('chat:leave', { skip: false });
      state.activeChat = null;
      showChatSubPanel('home');
    });

    $('btnReportPeer').addEventListener('click', () => {
      endWebRTCCall(false);
      AddaAmbient.setMode('off');
      socket.emit('chat:report');
      state.activeChat = null;
      showChatSubPanel('home');
    });

    // Chithi controls
    $('btnOpenWriteChithi').addEventListener('click', () => $('writeChithiCard').classList.toggle('hidden'));
    $('btnCancelChithi').addEventListener('click', () => $('writeChithiCard').classList.add('hidden'));
    $('btnCatchChithi').addEventListener('click', () => {
      if (!state.chithis.length) return;
      const pick = state.chithis[Math.floor(Math.random() * state.chithis.length)];
      const card = document.querySelector(`[data-cid="${pick.id}"]`);
      if (card) {
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        card.style.borderColor = 'var(--terracotta)';
        setTimeout(() => (card.style.borderColor = ''), 2200);
        showToast(`🌊 Caught a Chithi from ${pick.authorName}!`);
      }
    });

    $('chithiForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const text = $('chithiText').value.trim();
      if (text.length < 6) return showToast('Write at least a short sentence.');
      syncProfile();
      socket.emit('chithi:create', { text, mood: $('chithiMood').value });
      $('chithiText').value = '';
      $('writeChithiCard').classList.add('hidden');
      showToast('✉ Your Chithi is floating in the ocean!');
    });

    // Adda Tables controls
    $('tableFilterChips').querySelectorAll('[data-tcat]').forEach((b) => {
      b.addEventListener('click', () => {
        $('tableFilterChips').querySelectorAll('[data-tcat]').forEach((x) => x.classList.remove('selected'));
        b.classList.add('selected');
        state.tableFilter = b.dataset.tcat;
        renderTablesDirectory();
      });
    });

    $('createTableForm').addEventListener('submit', (e) => {
      e.preventDefault();
      syncProfile();
      socket.emit('table:create', {
        title: $('newTableTitle').value.trim(),
        subtitle: $('newTableSub').value.trim(),
        category: $('newTableCat').value,
        maxSeats: $('newTableSeats').value,
        isPrivate: $('newTablePrivate').checked
      });
      $('modalCreateTable').classList.add('hidden');
      $('createTableForm').reset();
    });

    $('tableChatForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const text = $('tableChatInput').value.trim();
      if (!text) return;
      socket.emit('table:message', { text });
      $('tableChatInput').value = '';
    });

    $('btnTableMic').addEventListener('click', () => {
      if (!state.activeTable) return;
      const meM = state.activeTable.members.find((m) => m.socketId === state.me.socketId);
      const next = !meM?.micOn;
      socket.emit('table:mediaState', { micOn: next, speaking: next });
    });

    const ambientCycle = ['off', 'rain', 'cafe', 'lofi'];
    $('btnTableAmbient').addEventListener('click', () => {
      if (!state.activeTable) return;
      const idx = ambientCycle.indexOf(state.activeTable.ambient || 'off');
      const next = ambientCycle[(idx + 1) % ambientCycle.length];
      socket.emit('table:ambient', { mode: next });
    });

    $('btnCopyTableLink').addEventListener('click', () => {
      if (!state.activeTable) return;
      const url = `${window.location.origin}/?table=${encodeURIComponent(state.activeTable.id)}`;
      navigator.clipboard?.writeText(url).then(() => showToast('Table invite link copied!'));
    });

    $('btnLeaveTable').addEventListener('click', () => {
      socket.emit('table:leave');
      AddaAmbient.setMode('off');
      state.activeTable = null;
      $('activeTablePanel').classList.add('hidden');
      $('tablesDirectoryPanel').classList.remove('hidden');
    });

    // Friends DM
    $('friendChatForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const text = $('friendChatInput').value.trim();
      if (!text || !state.activeFriend) return;
      socket.emit('friends:message', { friendUsername: state.activeFriend, text });
      $('friendChatInput').value = '';
    });
  }

  // ---------- Hydrate & Boot ----------
  if (state.me.name) $('inputName').value = state.me.name;
  if (state.me.age) $('inputAge').value = state.me.age;
  if (state.me.city) $('inputCity').value = state.me.city;

  applyPreferences();
  renderIdentityUI();
  renderInterestChips();
  bindEvents();
})();
