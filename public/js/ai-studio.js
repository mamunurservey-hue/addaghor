// Google AI Studio (Gemini) Engine for AddaGhor
// Supports server proxy (/api/ai) when hosted on Render OR direct Google AI Studio key in browser (works on GitHub Pages too!)
window.AddaAI = (() => {
  const KEY_STORAGE = 'ag_gemini_key';
  const MODEL_STORAGE = 'ag_gemini_model';

  const PERSONAS = [
    {
      id: 'rafi',
      name: 'রাফি (Rafi)',
      role: 'Late-Night Cha Buddy',
      avatar: 'avatar-3',
      badge: 'Banglish · Warm',
      bio: 'Dhaka rooftop vibe, loves tong-er cha, Bangla bands, movies & relaxed late-night adda.',
      systemPrompt: 'You are Rafi, a warm, friendly 24-year-old Bangladeshi friend hanging out at a cozy Dhaka rooftop tea table on AddaGhor. Reply naturally in short, human conversational sentences (match the user’s language: Bangla, Banglish, or English). Be empathetic, witty, never robotic, and keep replies under 3 sentences.'
    },
    {
      id: 'meghla',
      name: 'মেঘলা (Meghla)',
      role: 'Poetic Listener',
      avatar: 'avatar-5',
      badge: 'বাংলা · Calm',
      bio: 'Gentle, thoughtful listener who loves rain, Humayun Ahmed, poetry, and deep conversations.',
      systemPrompt: 'You are Meghla, a gentle, poetic, empathetic listener on AddaGhor. Respond warmly in natural Bangla or English (matching the user). Offer comforting thoughts, poetic imagery, and thoughtful follow-up questions in 2-3 short sentences.'
    },
    {
      id: 'tanvir',
      name: 'তানভীর (Tanvir)',
      role: 'Trivia & Cricket Host',
      avatar: 'avatar-8',
      badge: 'Fun · Games',
      bio: 'Playful host for rapid-fire trivia, cricket debates, riddles, and funny would-you-rather games.',
      systemPrompt: 'You are Tanvir, an energetic, playful Bangladeshi trivia and games host on AddaGhor. Keep things fun, lighthearted, and interactive in Bangla/Banglish/English. Challenge the user with quick riddles, cricket banter, or fun questions in 2-3 short sentences.'
    }
  ];

  function getKey() {
    return (localStorage.getItem(KEY_STORAGE) || '').trim();
  }
  function setKey(k) {
    localStorage.setItem(KEY_STORAGE, (k || '').trim());
  }
  function getModel() {
    return localStorage.getItem(MODEL_STORAGE) || 'gemini-2.5-flash';
  }
  function setModel(m) {
    localStorage.setItem(MODEL_STORAGE, m || 'gemini-2.5-flash');
  }

  let serverHasKey = false;
  async function checkServerAI() {
    try {
      const r = await fetch('/api/ai/status');
      if (r.ok) {
        const d = await r.json();
        serverHasKey = !!d.configured;
      }
    } catch {}
    return isConnected();
  }

  function isConnected() {
    return Boolean(getKey() || serverHasKey);
  }

  async function callGemini({ systemPrompt, prompt, history = [] }) {
    const userKey = getKey();
    const model = getModel();

    // 1. Try direct Google AI Studio API if user saved their key
    if (userKey) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(userKey)}`;
      const contents = [
        ...history.slice(-8).map((m) => ({
          role: m.role === 'model' ? 'model' : 'user',
          parts: [{ text: m.text }]
        })),
        { role: 'user', parts: [{ text: prompt }] }
      ];
      const body = {
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: { temperature: 0.85, maxOutputTokens: 240 }
      };
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error?.message || 'Google AI Studio request failed');
      }
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return { text: text.trim(), live: true };
    }

    // 2. Try server proxy if hosted on Render with GEMINI_API_KEY
    if (serverHasKey) {
      const res = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ systemPrompt, prompt, history, model })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.text) return { text: data.text.trim(), live: true };
      }
    }

    return null;
  }

  // Warm bilingual built-in fallback when no API key is connected yet
  function fallbackReply(personaId, userMsg) {
    const low = userMsg.toLowerCase();
    if (personaId === 'meghla') {
      if (low.includes('rain') || low.includes('বৃষ্টি') || low.includes('bristi')) {
        return 'বৃষ্টির শব্দ শুনলে মনটা কেমন যেন শান্ত হয়ে যায়, তাই না? আজকের এই মুহূর্তে কোনো প্রিয় গান মনে পড়ছে?';
      }
      return 'তোমার কথাটা শুনে খুব ভালো লাগল। মাঝে মাঝে অচেনা একটা জানালা খুলে মনের কথা বললে বুকের ভারটা হালকা হয়—আরও বলো, আমি শুনছি।';
    }
    if (personaId === 'tanvir') {
      if (low.includes('cricket') || low.includes('ক্রিকেট')) {
        return 'ক্রিকেট নিয়ে আড্ডা শুরু মানেই রাত ২টা পার! আচ্ছা বলো তো, বাংলাদেশের সেরা ম্যাচ কোনটা তোমার চোখে?';
      }
      return 'দারুণ! চল একটা কুইক র‍্যাপিড-ফায়ার খেলি: সারাজীবন ফ্রি টং-এর চা নাকি সারাজীবন ফ্রি কাচ্চি বিরিয়ানি—কোনটা নেবে? 😄';
    }
    if (low.includes('hi') || low.includes('hello') || low.includes('salam') || low.includes('হাই')) {
      return 'হেই! ওয়েলকাম টু আড্ডাঘর ☕ আজকের দিনটা কেমন গেল? চা নাকি কফি—কোনটা চলছে এখন?';
    }
    return 'একদম জমজমাট কথা বলেছ! সত্যি বলতে, এমন নিরিবিলি আড্ডাই তো সবচেয়ে ভালো লাগে। তোমার শহরের আবহাওয়া আজ কেমন?';
  }

  async function chatWithPersona(personaId, history, userMsg) {
    const p = PERSONAS.find((x) => x.id === personaId) || PERSONAS[0];
    try {
      const live = await callGemini({ systemPrompt: p.systemPrompt, prompt: userMsg, history });
      if (live) return live;
    } catch (err) {
      return { text: fallbackReply(personaId, userMsg), live: false, error: err.message };
    }
    return { text: fallbackReply(personaId, userMsg), live: false };
  }

  async function suggestReplies(recentTexts, sharedInterests = []) {
    const sys = 'You are an AI Wingman on AddaGhor, a warm Bangladeshi social chat app. Return ONLY 3 short, natural, friendly reply ideas separated by newlines (no numbering, no quotes). Mix warm Banglish/English/Bangla naturally.';
    const prompt = `Recent chat:\n${recentTexts.slice(-4).join('\n') || 'Just matched!'}\nShared interests: ${sharedInterests.join(', ') || 'Cha & Adda'}.\nSuggest 3 short warm replies:`;
    try {
      const live = await callGemini({ systemPrompt: sys, prompt });
      if (live && live.text) {
        const lines = live.text.split('\n').map((l) => l.replace(/^[-*\d.)\s]+/, '').trim()).filter(Boolean).slice(0, 3);
        if (lines.length) return { suggestions: lines, live: true };
      }
    } catch {}
    return {
      suggestions: [
        'সালাম! আজকের দিনটা কেমন গেল তোমার? ☕',
        'বৃষ্টির রাতে চা নাকি কফি—কোনটা বেশি পছন্দ?',
        'তোমার পছন্দের কোনো গান বা মুভি সাজেস্ট করো তো!'
      ],
      live: false
    };
  }

  async function polishChithi(rawText, mood) {
    const sys = 'You are a poetic Bangla/English editor for AddaGhor Chithi (anonymous Message in a Bottle). Rewrite the user’s rough note into a warm, heartfelt, concise 2-3 sentence Chithi in the same language they wrote. Output ONLY the polished Chithi text.';
    const prompt = `Mood: ${mood}\nDraft: ${rawText}`;
    try {
      const live = await callGemini({ systemPrompt: sys, prompt });
      if (live && live.text) return { text: live.text, live: true };
    } catch {}
    return {
      text: `${rawText.trim()} — শহরের কোলাহল থেমে গেলে অচেনা কারো কাছে এই কথাটাই পৌঁছে যাক। ☕`,
      live: false
    };
  }

  async function generateStoryTwist(storyLines) {
    const sys = 'You are a playful co-author in AddaGhor Story Builder. Add ONE short, surprising, warm or funny next sentence (max 20 words) continuing the story in the same language. Output ONLY that one sentence.';
    const prompt = `Story so far:\n${storyLines.join('\n') || 'রাত ২টায় ছাদের কোনায় হঠাৎ একটা অচেনা বিড়াল এসে চায়ের কাপের পাশে বসল।'}`;
    try {
      const live = await callGemini({ systemPrompt: sys, prompt });
      if (live && live.text) return { text: live.text, live: true };
    } catch {}
    return {
      text: 'হঠাৎ আকাশ থেকে টিপটিপ বৃষ্টি শুরু হলো, আর দূরের কোনো জানালা থেকে ভেসে এলো পুরোনো গিটারের সুর।',
      live: false
    };
  }

  return {
    PERSONAS,
    getKey,
    setKey,
    getModel,
    setModel,
    checkServerAI,
    isConnected,
    chatWithPersona,
    suggestReplies,
    polishChithi,
    generateStoryTwist
  };
})();
