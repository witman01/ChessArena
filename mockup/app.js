/* Chess Arena mockup: hash-routed frames, two styles, two modes. No build step.
   The live match uses chess.js (loaded from jsDelivr) for real rules; everything
   onchain here is simulated. */
(function () {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const root = document.documentElement;
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };

  const S = {
    get style() { return root.dataset.style; },
    get mode() { return root.dataset.mode; },
    picked: !!store.get('ca.style'),
    wallet: store.get('ca.wallet') === '1',
    stake: 10, token: 'USDT', tc: '5+0',
    result: { winner: 'you', reason: 'Checkmate' },
  };
  const jp = () => S.style === 'japan';
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** Page titles: in the Japanese style each letter fades in like a brush stroke (Yoru's brushIn). */
  const brush = (txt) => !jp() ? txt : txt.split('').map((ch, i) => ch === ' ' ? ' ' : `<span class="bi" style="animation-delay:${0.05 + i * 0.035}s">${ch}</span>`).join('');

  // ---------- koto music (Japanese style only), the same tracks as Yoru ----------
  const TRACKS = [{ src: 'audio/koto-performance.ogg', vol: 0.45 }, { src: 'audio/shika-no-tone-shakuhachi.ogg', vol: 0.6 }];
  let soundOn = false, track = 0, audio = null, fadeT = 0;
  function fadeTo(el, to, ms, done) {
    clearInterval(fadeT);
    const from = el.volume, t0 = performance.now();
    fadeT = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / ms); el.volume = from + (to - from) * k; if (k >= 1) { clearInterval(fadeT); done && done(); } }, 50);
  }
  function playTrack() {
    const tr = TRACKS[track % TRACKS.length];
    audio = new Audio(tr.src); audio.volume = 0;
    audio.addEventListener('ended', () => soundOn && setTimeout(() => { if (soundOn) { track++; playTrack(); } }, 2500));
    audio.play().then(() => fadeTo(audio, tr.vol, 2500)).catch(() => {});
  }
  function setSound(on) {
    soundOn = on;
    if (on) { if (audio && !audio.ended) { audio.play().catch(() => {}); fadeTo(audio, TRACKS[track % 2].vol, 1500); } else playTrack(); }
    else if (audio) { const a = audio; fadeTo(a, 0, 700, () => a.pause()); }
    document.querySelectorAll('[data-sound]').forEach((b) => b.classList.toggle('on', on));
  }

  // ---------- the night garden (three.js), loaded only for the Japanese style ----------
  let garden = null, gardenLoading = null;
  function ensureGarden() {
    if (garden) return Promise.resolve(garden);
    if (!gardenLoading) {
      gardenLoading = import('./scene.js').then((m) => {
        garden = m.createScene(document.getElementById('scene'));
        return garden;
      }).catch((e) => { console.warn('Garden scene unavailable', e); return null; });
    }
    return gardenLoading;
  }
  function syncGarden() {
    if (!jp()) { if (garden) garden.setActive(false); return Promise.resolve(); }
    return ensureGarden().then((g) => { if (g) { g.setMode(S.mode); g.setActive(jp()); } });
  }

  /** Yoru's loader: a seal stamps down, a brush line fills, "Lighting the lanterns". */
  function showLoader() {
    const el = document.getElementById('loader');
    el.hidden = false; el.classList.remove('done');
    let p = 0.1;
    el.style.setProperty('--p', p);
    const tick = () => { p += (1 - p) * 0.05; el.style.setProperty('--p', p.toFixed(3)); if (p < 0.985 && !el.hidden) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    return Promise.all([syncGarden(), new Promise((r) => setTimeout(r, REDUCED ? 200 : 1800))]).then(() => {
      el.classList.add('done');
      setTimeout(() => (el.hidden = true), 900);
    });
  }

  // ---------------- frames ----------------
  const FRAMES = [
    { id: 'choose', name: 'Choose your arena', sub: 'Pick a style to enter' },
    { id: 'landing', name: 'Landing', sub: 'Competitive PvP chess with onchain escrow' },
    { id: 'signin', name: 'Sign in', sub: 'Choose how you want to sign in' },
    { id: 'wallet', name: 'Wallet modal', sub: 'Select a wallet to connect' },
    { id: 'google', name: 'Google OAuth', sub: 'Continue with Google' },
    { id: 'register', name: 'Register', sub: 'Create your Chess Arena account' },
    { id: 'login', name: 'Login', sub: 'Log in to an existing account' },
    { id: 'onboarding', name: 'Onboarding', sub: 'Finish setup for new users' },
    { id: 'lobby', name: 'Lobby', sub: 'Create or join a match' },
    { id: 'create', name: 'Create match', sub: 'Set the stake and generate a match ID' },
    { id: 'join', name: 'Join match', sub: 'Enter a match ID or username' },
    { id: 'waiting', name: 'Waiting room', sub: 'Waiting for your opponent' },
    { id: 'opponent', name: 'Opponent connected', sub: 'Your opponent is here' },
    { id: 'escrow', name: 'Escrow deposit', sub: 'Lock your stake onchain' },
    { id: 'live', name: 'Live match', sub: 'Real time; every move is signed' },
    { id: 'result', name: 'Result', sub: 'Settled onchain' },
    { id: 'security', name: 'Security', sub: 'Wallet and session controls' },
    { id: 'settings', name: 'Settings', sub: 'Style, appearance, network and token' },
  ];
  const frameIndex = (id) => Math.max(0, FRAMES.findIndex((f) => f.id === id));
  const current = () => (location.hash.replace(/^#\/?/, '') || (S.picked ? 'landing' : 'choose'));
  const go = (id) => { if (current() === id) render(); else location.hash = '#/' + id; };

  // ---------------- icons ----------------
  const I = {
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
    google: '<svg viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>',
    wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 7H5a2 2 0 0 1 0-4h13v4"/><path d="M3 5v14a2 2 0 0 0 2 2h15V7"/><circle cx="16" cy="14" r="1.2" fill="currentColor"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
    ext: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3"/></svg>',
    flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M12 5l7 7-7 7"/></svg>',
  };
  // Token and network marks. USDT is Tether's mark; X Layer and OKB are simplified marks.
  I.usdt = '<svg class="tk" viewBox="0 0 32 32" aria-label="USDT"><circle cx="16" cy="16" r="16" fill="#26A17B"/><path fill="#fff" d="M17.9 17.2c-.1 0-.7.1-1.9.1-1 0-1.6 0-1.9-.1-3.6-.2-6.3-.8-6.3-1.6s2.7-1.4 6.3-1.6v2.5c.2 0 .9.1 1.9.1 1.2 0 1.8-.1 1.9-.1v-2.5c3.6.2 6.3.8 6.3 1.6s-2.7 1.4-6.3 1.6m0-3.4v-2.2h5V8.3H9.1v3.3h5v2.2c-4.1.2-7.1 1-7.1 2s3 1.8 7.1 2v7.1h3.8v-7.1c4-.2 7-1 7-2s-3-1.8-7-2"/></svg>';
  I.xlayer = '<svg class="tk" viewBox="0 0 32 32" aria-label="X Layer"><rect width="32" height="32" rx="8" fill="#0b0b0b"/><rect x="0.5" y="0.5" width="31" height="31" rx="7.5" fill="none" stroke="#fff" stroke-opacity=".18"/><path d="M9 9h4.2l2.8 4.2L18.8 9H23l-4.9 7 4.9 7h-4.2L16 18.8 13.2 23H9l4.9-7z" fill="#fff"/></svg>';
  I.okb = '<svg class="tk" viewBox="0 0 32 32" aria-label="OKB"><circle cx="16" cy="16" r="16" fill="#111"/><g fill="#fff"><rect x="9" y="9" width="4.6" height="4.6" rx="1"/><rect x="18.4" y="9" width="4.6" height="4.6" rx="1"/><rect x="13.7" y="13.7" width="4.6" height="4.6" rx="1"/><rect x="9" y="18.4" width="4.6" height="4.6" rx="1"/><rect x="18.4" y="18.4" width="4.6" height="4.6" rx="1"/></g></svg>';
  I.gear = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
  const ENSO = '<svg class="enso" viewBox="0 0 200 200" fill="none"><path d="M100 18c46 0 82 35 82 80 0 47-38 84-85 84-44 0-79-34-79-78 0-40 28-72 66-80" stroke="currentColor" stroke-width="14" stroke-linecap="round"/><path d="M84 24c-6 2-12 4-18 8" stroke="currentColor" stroke-width="5" stroke-linecap="round" opacity=".6"/></svg>';

  // ---------------- board ----------------
  const GLYPH = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟︎' };
  const MID_FEN = 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2PP1N2/PP3PPP/RNBQ1RK1 w - - 0 7';
  const OPENING = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3', 'Nf6', 'd3', 'd6', 'O-O', 'O-O'];

  function fenGrid(fen) {
    return fen.split(' ')[0].split('/').map((row) => {
      const out = [];
      for (const ch of row) {
        if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) out.push(null);
        else out.push({ type: ch.toLowerCase(), color: ch === ch.toUpperCase() ? 'w' : 'b' });
      }
      return out;
    });
  }
  function piece(p) {
    return `<span class="pc cl ${p.color}">${GLYPH[p.type]}</span>`;
  }
  /** grid: 8x8 from rank 8 down. marks: { sel, mv:[], cap:[], last:[], chk } */
  function board(grid, { style = S.style, coords = true, cls = '', marks = {} } = {}) {
    let h = `<div class="board ${cls}">`;
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const sq = 'abcdefgh'[c] + (8 - r);
      const k = ['sq', (r + c) % 2 ? 'd' : 'l'];
      if (marks.last && marks.last.includes(sq)) k.push('last');
      if (marks.sel === sq) k.push('sel');
      if (marks.mv && marks.mv.includes(sq)) k.push('mv');
      if (marks.cap && marks.cap.includes(sq)) k.push('cap');
      if (marks.chk === sq) k.push('chk');
      h += `<div class="${k.join(' ')}" data-sq="${sq}">` +
        (coords && c === 0 ? `<em class="rk">${8 - r}</em>` : '') +
        (coords && r === 7 ? `<em class="fl">${'abcdefgh'[c]}</em>` : '') +
        (grid[r][c] ? piece(grid[r][c]) : '') + '</div>';
    }
    return h + '</div>';
  }
  const framed = (inner) => `<div class="board-frame">${inner}</div>`;

  // ---------------- shared bits ----------------
  const logo = () => `<span class="logo">♞</span>`;
  const field = (label, ph, type = 'text', val = '', cls = '') =>
    `<label class="field"><span>${label}</span><input class="input ${cls}" type="${type}" placeholder="${ph}" value="${val}"></label>`;
  const cardH = (en, kanji, right = '') => `<div class="card-h">${en}${right ? `<span class="r">${right}</span>` : ''}</div>`;
  const av = (name, c) => `<span class="av" style="--c:${c}">${name[0].toUpperCase()}</span>`;
  const ME = { name: 'Alex', user: 'alexplays', country: 'Ghana', rating: 1580, c: '#6b4b32' };
  const OPP = { name: 'kingslayer', country: 'Nigeria', rating: 1640, c: '#3d6b8a' };
  const MATCHES = [
    { id: 'CA-7F3K9Q', stake: 10, tc: '5+0', host: 'kingslayer', rating: 1640, st: 'wait', c: '#3d6b8a' },
    { id: 'CA-2N8P4A', stake: 25, tc: '3+2', host: 'adaeze', rating: 1712, st: 'ready', c: '#8a4b6b' },
    { id: 'CA-9K1X7R', stake: 50, tc: '10+0', host: 'tobi_gm', rating: 1890, st: 'live', c: '#4b8a5c' },
    { id: 'CA-4H6M2T', stake: 5, tc: '1+0', host: 'sumi_ink', rating: 1502, st: 'wait', c: '#8a6a3d' },
    { id: 'CA-8Q3W5E', stake: 100, tc: '5+3', host: 'oyelowo', rating: 2011, st: 'done', c: '#5a4b8a' },
  ];
  const BADGE = { wait: 'Waiting', ready: 'Ready', live: 'In progress', done: 'Settled' };
  const fee = (s) => +(s * 2 * 0.025).toFixed(2);
  const money = (n) => (S.token === 'OKB' ? I.okb + n.toFixed(2) + ' OKB' : I.usdt + n.toFixed(2).replace(/\.00$/, '') + ' USDT');

  function matchesCard() {
    return `<section class="card">${cardH('Matches', '', `<div class="seg sm"><button class="on">All</button><button>Open</button><button>Live</button></div>`)}
      <div class="mlist">${MATCHES.map((m) => `
        <div class="mitem">${av(m.host, m.c)}
          <div><span class="id">${m.id}</span><small>${m.host} · ${m.rating} · <span class="amt">${I.usdt}$${m.stake}</span> · ${m.tc}</small></div>
          <span class="badge ${m.st}">${BADGE[m.st]}</span>
        </div>`).join('')}</div>
    </section>`;
  }
  function signedIn() {
    return `<div class="who">${av(ME.name, ME.c)}<div><b>Signed in as ${ME.name} · ${ME.country}</b><small>@${ME.user} · Rating ${ME.rating}</small></div></div>
      <div class="wallet-chip" style="margin-top:12px"><span class="dot btn" style="height:auto;padding:0;width:7px;border:0"></span>Wallet connected<span class="sp"></span><span class="mono">0x7a3…91c</span><span class="bal">${I.usdt}124.50 USDT</span></div>`;
  }

  // ---------------- screens ----------------
  const screens = {
    choose() {
      const prev = fenGrid(MID_FEN);
      const panel = (st, n, title, kanji, desc, cta) => `
        <button class="ch-panel" data-style="${st}" data-mode="${st === 'japan' ? 'dark' : S.mode}" data-pick="${st}">
          ${st === 'japan' ? '<span class="ch-night"><i class="moon"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i></span>' : ''}
          <div class="ch-art">${framed(board(prev, { style: st, coords: false }))}</div>
          <div class="ch-txt"><small>${n}</small><h2>${title}${kanji ? `<span>${kanji}</span>` : ''}</h2><p>${desc}</p><span class="btn pri lg">${cta} ${I.arrow}</span></div>
        </button>`;
      return `<div class="chooser enter">
        <div class="ch-head">${logo()}<h1>Choose your arena</h1><p>Same game, same stakes, same onchain payout. Pick the look you want to play in. You can switch any time in Settings.</p></div>
        <div class="ch-panels">
          ${panel('classic', 'Style 01', 'Classic', '', 'Walnut and cream, Staunton pieces and a clean tournament feel. Calm, sharp, made for serious games.', 'Enter Classic')}
          ${panel('japan', 'Style 02', 'Japanese', '', 'A living night garden with paper lanterns, rain and drifting embers. Ink washes between pages, seals stamp your wins, and koto music plays. Same pieces, same rules.', 'Enter Japanese')}
        </div>
        <div class="ch-mode">Mode<div class="seg sm"><button data-set-mode="light" class="${S.mode === 'light' ? 'on' : ''}">Light</button><button data-set-mode="dark" class="${S.mode === 'dark' ? 'on' : ''}">Dark</button></div></div>
      </div>`;
    },

    landing() {
      return `<section class="card hero">
        <div>
          <span class="eyebrow">Skill, not luck</span>
          <h2 class="display">Bet on yourself.<br>Win in Chess Arena.</h2>
          <p class="lead">Create or join a match, stake from $1, and play in real time. Stakes sit in an escrow contract on X Layer and pay the winner the moment the game ends.</p>
          <div class="row"><button class="btn pri lg" data-go="create">Create Match</button><button class="btn ghost lg" data-go="join">Join Match</button></div>
          <div class="chips"><span class="chip">${I.xlayer}Settles on X Layer</span><span class="chip">${I.usdt}Stake in USDT from $1</span><span class="chip">Real-time play</span><span class="chip">Escrow payout</span></div>
        </div>
        <div class="hero-r">
          <div class="hero-board">${framed(board(fenGrid(MID_FEN), { marks: { last: ['g1', 'g8'] } }))}</div>
          <div class="hero-stats"><div><b>1,284</b><small>Matches settled</small></div><div><b>${I.usdt}48.2k</b><small>Paid out in USDT</small></div><div><b>37</b><small>Live now</small></div></div>
        </div>
      </section>
      <section class="feat3">
        ${[['Stake', '', 'Both players lock the same stake in the Arena contract on X Layer.'],
          ['Play', '', 'Real-time chess. Every move is signed by the player who made it.'],
          ['Settle', '', 'The result and a hash of the game go onchain. The winner is paid at once.']]
          .map(([t, k, d], i) => `<div class="card feat"><span class="feat-ic">${i + 1}</span><div><h3>${t}</h3><p>${d}</p></div></div>`).join('')}
      </section>`;
    },

    signin() {
      return `<div class="center"><section class="card form-card">
        ${cardH('Account', '')}
        <button class="btn pri block" data-go="google">${I.google} Continue with Google</button>
        <button class="btn ghost block" style="margin-top:8px" data-go="wallet">${I.wallet} Connect Wallet</button>
        <div class="or">or email and password</div>
        ${field('Email', 'alex@gmail.com', 'email')}
        ${field('Password', '••••••••', 'password')}
        <button class="btn pri block" data-go="lobby">Login</button>
        <p class="note">No auto-connect. You approve every wallet connection. New here? <a data-go="register">Create an account</a></p>
      </section></div>`;
    },

    wallet() {
      const W = [
        ['OKX Wallet', 'Recommended on X Layer', '#000', 'OKX', 'Detected', true],
        ['MetaMask', 'Browser extension', '#e2761b', 'MM', 'Detected'],
        ['Trust Wallet', 'Mobile and extension', '#3375bb', 'TW', 'Connect'],
        ['Coinbase Wallet', 'Smart wallet', '#0052ff', 'CB', 'Connect'],
        ['WalletConnect', 'Scan with any wallet', '#3b99fc', 'WC', 'QR code'],
      ];
      return screens.signin() + `<div class="modal-bg" data-go="signin"><section class="card modal" data-stop>
        <div class="modal-h"><div><h3>Connect Wallet</h3><p class="row" style="gap:6px">${I.xlayer}Choose a wallet on X Layer</p></div><button class="x" data-go="signin" aria-label="Close">×</button></div>
        ${W.map(([n, s, c, i, tag, rec]) => `<button class="wl" data-wallet="${n}"><span class="wl-ic" style="background:${c}">${i}</span><span><b>${n}</b><small>${s}</small></span><em class="${rec ? 'rec' : ''}">${tag}</em></button>`).join('')}
        <p class="note">No auto-connect. You approve every connection, and you can disconnect any time in Security.</p>
      </section></div>`;
    },

    google() {
      return `<div class="center"><section class="card form-card">
        ${cardH('Account', '')}
        <div class="row" style="margin-bottom:14px"><span style="width:22px">${I.google}</span><b>Signed in with Google</b></div>
        <div class="box">
          <div class="kv"><small>Email</small><b>alex@gmail.com <span class="badge ok">verified</span></b></div>
          <div class="kv"><small>Status</small><b>New user → finish onboarding</b></div>
        </div>
        <button class="btn pri block" style="margin-top:16px" data-go="onboarding">Continue</button>
      </section></div>`;
    },

    register() {
      return `<div class="center"><section class="card form-card">
        ${cardH('Account', '')}
        ${field('Email', 'you@example.com', 'email')}
        ${field('Display name', 'Arenaknight')}
        <label class="field"><span>Country</span><select class="input"><option>Ghana</option><option>Nigeria</option><option>Kenya</option><option>Japan</option><option>United Kingdom</option><option>United States</option></select></label>
        ${field('Password', '••••••••', 'password')}
        <button class="btn pri block" data-go="onboarding">Create account</button>
        <p class="note">Email already exists? You'll see "Account already exists". <a data-go="login">Log in</a></p>
      </section></div>`;
    },

    login() {
      return `<div class="center"><section class="card form-card">
        ${cardH('Account', '')}
        ${field('Email', 'alex@gmail.com', 'email', 'alex@gmial.com')}
        <p class="note err" style="margin:-6px 0 10px">No account uses this email. Check the spelling or <a data-go="register">register</a>.</p>
        ${field('Password', '••••••••', 'password')}
        <button class="btn pri block" data-go="lobby">Login</button>
        <p class="note"><a>Forgot password?</a> · <a data-go="signin">Other sign-in options</a></p>
      </section></div>`;
    },

    onboarding() {
      const avs = ['#6b4b32', '#3d6b8a', '#8a4b6b', '#4b8a5c', '#b8322a', '#5a4b8a'];
      return `<div class="center"><section class="card form-card" style="max-width:520px">
        ${cardH('Account', '')}
        ${field('Display name', 'Arenaknight', 'text', 'Alex')}
        <label class="field"><span>Country</span><select class="input"><option>Ghana</option><option>Nigeria</option><option>Japan</option></select></label>
        <div class="field"><span>Avatar</span><div class="row">${avs.map((c, i) => `<button class="av" style="--c:${c};${i === 0 ? 'box-shadow:0 0 0 3px var(--card),0 0 0 5px var(--accent)' : ''}">${'AKQRBN'[i]}</button>`).join('')}</div></div>
        <div class="field"><span>Arena style</span><div class="seg full"><button data-set-style="classic" class="${jp() ? '' : 'on'}">Classic</button><button data-set-style="japan" class="${jp() ? 'on' : ''}">Japanese</button></div></div>
        <button class="btn pri block" data-go="lobby">Finish setup</button>
        <p class="note">Country is used for fair play and is shown on your profile.</p>
      </section></div>`;
    },

    lobby() {
      return `<div class="split">
        <section class="card">${cardH('Quick actions', '')}
          ${signedIn()}
          <div class="tabs"><button class="btn pri sm" data-go="create">Create Match</button><button class="btn ghost sm" data-go="join">Join Match</button><button class="btn quiet sm" data-go="security">Security</button></div>
          ${field('Join by match ID', 'CA-7F3K9Q', 'text', '', 'mono')}
          ${field('or opponent username', 'kingslayer')}
          <button class="btn pri block" data-go="join">Find match</button>
          <div class="hr"></div>
          <div class="row" style="justify-content:space-between"><div><small class="muted">Record</small><div><b>14W</b> · 6L · 2D</div></div><div><small class="muted">Net winnings</small><div style="color:var(--good);font-weight:700">+$86.40</div></div></div>
        </section>
        ${matchesCard()}
      </div>`;
    },

    create() {
      return `<div class="split">
        <section class="card">${cardH('New match', '')}
          ${signedIn()}
          <div class="field" style="margin-top:16px"><span>Stake</span><div class="seg full" data-group="stake">${[1, 5, 10, 25, 50].map((v) => `<button data-v="${v}" class="${v === S.stake ? 'on' : ''}">$${v}</button>`).join('')}</div></div>
          <div class="field"><span>Token</span><div class="seg" data-group="token"><button class="on" data-v="USDT">${I.usdt}USDT</button><button data-v="OKB">${I.okb}OKB</button></div></div>
          <div class="field"><span>Time control</span><div class="seg" data-group="tc">${['1+0', '3+2', '5+0', '10+0'].map((v) => `<button data-v="${v}" class="${v === S.tc ? 'on' : ''}">${v}</button>`).join('')}</div></div>
          <div class="field"><span>Your colour</span><div class="seg"><button class="on">White</button><button>Random</button><button>Black</button></div></div>
          <div class="sum" id="sum"></div>
          <button class="btn pri block" style="margin-top:14px" data-act="gen">Generate Match ID</button>
          <div id="gen-out"></div>
          <p class="note">A new unique ID is generated every time.</p>
        </section>
        ${matchesCard()}
      </div>`;
    },

    join() {
      return `<div class="split">
        <section class="card">${cardH('Join', '')}
          ${signedIn()}
          <div style="margin-top:16px">${field('Match ID', 'CA-7F3K9Q', 'text', 'CA-7F3K9Q', 'mono')}</div>
          ${field('or opponent username', 'kingslayer')}
          <div class="box" style="margin-bottom:14px">
            <div class="kv"><small>Host</small><b>kingslayer · 1640 · Nigeria</b></div>
            <div class="kv"><small>Stake</small><b>${I.usdt}10 USDT each</b></div>
            <div class="kv"><small>Time control</small><b>5+0 blitz</b></div>
            <div class="kv"><small>You play</small><b>White</b></div>
          </div>
          <button class="btn pri block" data-go="opponent">Join</button>
          <p class="note">Invalid IDs show a clear error. You can't join your own match.</p>
        </section>
        ${matchesCard()}
      </div>`;
    },

    waiting() {
      return `<section class="card stack">
        <a data-go="lobby" class="row" style="gap:6px;font-size:13px;width:max-content"><span style="width:14px">${I.back}</span>Back to lobby</a>
        <div class="idbox"><div><small>Match ID</small><b>CA-5J8T2B</b></div><span class="sp"></span><button class="btn ghost sm" data-copy="CA-5J8T2B">${I.copy} Copy</button></div>
        <div class="players">
          <div class="pcard">${av(ME.name, ME.c)}<b>${ME.name}</b><small>${ME.rating} · White</small><span class="badge ok">Connected</span></div>
          <div class="vs">VS</div>
          <div class="pcard ghosted"><span class="av">?</span><b>Opponent</b><small>Waiting to join…</small><span class="badge wait">Not connected</span></div>
        </div>
        <div class="row">
          <button class="btn ghost" data-copy="CA-5J8T2B">${I.copy} Copy Match ID</button>
          <button class="btn ghost" data-copy="https://chessarena.app/m/CA-5J8T2B">${I.link} Copy invite link</button>
          <span class="sp"></span>
          <button class="btn pri" disabled>Start Game</button>
        </div>
        <p class="note">Start Game unlocks when your opponent connects. <a data-go="opponent">Simulate the opponent joining →</a></p>
      </section>`;
    },

    opponent() {
      return `<section class="card stack">
        <a data-go="lobby" class="row" style="gap:6px;font-size:13px;width:max-content"><span style="width:14px">${I.back}</span>Back to lobby</a>
        <div class="row"><h2 style="font-family:var(--fh);font-size:22px">Opponent connected</h2><span class="badge ok">Live</span></div>
        <p class="muted">Proceed to deposit to lock the game. The match starts when both stakes are confirmed.</p>
        <div class="players">
          <div class="pcard">${av(ME.name, ME.c)}<b>${ME.name}</b><small>${ME.rating} · ${ME.country} · White</small><span class="badge ok">Connected</span></div>
          <div class="vs">VS</div>
          <div class="pcard">${av(OPP.name, OPP.c)}<b>${OPP.name}</b><small>${OPP.rating} · ${OPP.country} · Black</small><span class="badge ok">Connected</span></div>
        </div>
        <div class="box"><div class="kv"><small>Stake</small><b>${I.usdt}10 USDT each · pot 20</b></div><div class="kv"><small>Time control</small><b>5+0</b></div><div class="kv"><small>Match ID</small><b class="mono">CA-5J8T2B</b></div></div>
        <div class="row"><button class="btn pri" data-go="escrow">Go to deposit ${I.arrow}</button><button class="btn ghost" data-copy="https://chessarena.app/m/CA-5J8T2B">${I.link} Invite link</button></div>
      </section>`;
    },

    escrow() {
      return `<section class="card stack">
        <div class="row"><span class="pill">${I.usdt}Stake: 10 USDT each</span><span class="muted mono row" style="font-size:12px;gap:6px">${I.xlayer}Arena escrow 0xA7e3…C4f1 · X Layer</span></div>
        <div class="grid2">
          <div class="pcard" style="text-align:left">
            <b>Your deposit</b><small>Status: <span id="my-st" class="badge wait">Pending</span></small>
            <ol class="steps" id="my-steps"><li class="on"><i>1</i>Approve ${I.usdt}USDT spending</li><li><i>2</i>Deposit 10 USDT into escrow</li><li><i>3</i>Confirmed on X Layer</li></ol>
            <button class="btn pri block" id="dep-btn" data-act="deposit">Deposit 10 USDT (approve in wallet)</button>
            <p class="note mono" id="my-tx"></p>
          </div>
          <div class="pcard" style="text-align:left">
            <b>Opponent deposit</b><small>Status: <span id="op-st" class="badge wait">Not yet</span></small>
            <div class="who" style="margin:14px 0">${av(OPP.name, OPP.c)}<div><b>${OPP.name}</b><small>${OPP.rating} · Black</small></div></div>
            <p class="muted" id="op-note" style="font-size:13px">Waiting for their confirmation…</p>
          </div>
        </div>
        <div class="box startbox" style="display:flex;align-items:center;gap:12px;padding:12px 14px;flex-wrap:wrap">
          <div style="flex:1"><b>Game start</b><div class="muted" style="font-size:12.5px">The game starts after both deposits confirm. If your opponent never deposits, cancel for a full refund.</div></div>
          <button class="btn pri" id="start-btn" data-go="live" disabled>Start Game</button>
        </div>
      </section>`;
    },

    live() {
      return `<div class="livegrid">
        <section class="card">
          <div class="live-board">
            <div class="pbar">${av(OPP.name, OPP.c)}<div class="who"><div><b>${OPP.name}</b><small>${OPP.rating} · Black</small></div></div><span class="clock" id="clk-b">03:58</span></div>
            ${framed(`<div id="live-board">${board(fenGrid(MID_FEN), { cls: 'play', marks: { last: ['g1', 'g8'] } })}</div>`)}
            <div class="pbar">${av(ME.name, ME.c)}<div class="who"><div><b>${ME.name} (you)</b><small>${ME.rating} · White</small></div></div><span class="clock run" id="clk-w">04:12</span></div>
          </div>
        </section>
        <section class="card stack">
          ${cardH('Match', '', '<span class="badge live">Live</span>')}
          <div class="box"><div class="kv"><small>Pot</small><b>${I.usdt}20 USDT in escrow</b></div><div class="kv"><small>Match</small><b class="mono">CA-5J8T2B</b></div><div class="kv"><small>Time</small><b>5+0</b></div></div>
          <div class="status-line" id="live-status">Your move · White</div>
          <div class="moves" id="moves"></div>
          <div class="sig" id="sig">${I.check}<span>Every move is signed by the player who made it</span></div>
          <div class="row"><button class="btn ghost sm" data-act="draw">Offer draw</button><button class="btn danger sm" data-act="resign">${I.flag} Resign</button></div>
          <p class="note">Click a white piece, then a highlighted square. ${OPP.name} replies automatically.</p>
        </section>
      </div>`;
    },

    result() {
      const r = S.result;
      const win = r.winner === 'you', draw = r.winner === 'draw';
      const pot = S.stake * 2, f = fee(S.stake), net = pot - f;
      const mark = draw ? '½' : win ? '♔' : '♚';
      const title = draw ? 'Draw · stakes refunded' : win ? `Winner: ${ME.name} (White)` : `Winner: ${OPP.name} (Black)`;
      return `<section class="card">
        <a data-go="lobby" class="row" style="gap:6px;font-size:13px;width:max-content;margin-bottom:16px"><span style="width:14px">${I.back}</span>Back to lobby</a>
        <div class="res-hero">
          <div class="res-mark">${mark}<span class="seal">${draw ? '½' : win ? '✓' : '✕'}</span></div>
          <div><h2>${title}</h2><p>Reason: ${r.reason} · Match CA-5J8T2B · 5+0</p></div>
        </div>
        <div class="grid2">
          <div class="pcard" style="text-align:left">
            <b>Payout</b><small>${draw ? 'Refund to each player' : win ? 'Total payout to you' : 'Your result'}</small>
            <div class="payout ${!win && !draw ? 'neg' : ''}">${I.usdt}${draw ? S.stake + ' USDT' : win ? net.toFixed(2) + ' USDT' : '−' + S.stake + ' USDT'}</div>
            <p class="muted" style="font-size:12.5px">Pot $${pot} − ${'2.5%'} fee ($${f.toFixed(2)})</p>
            <div style="margin-top:12px" class="row"><span id="settle" class="badge wait"><span class="spin" style="width:10px;height:10px"></span>Transaction confirming…</span></div>
          </div>
          <div class="pcard proof" style="text-align:left">
            <b>Onchain proof</b><small>Anyone can check this result</small>
            <div class="kv"><small>Result signed by</small><b>${ME.name} ✓ · ${OPP.name} ✓</b></div>
            <div class="kv"><small>Game hash</small><b class="hash">0x9c1e…a7f2</b></div>
            <div class="kv"><small>Settlement tx</small><b class="hash">0x4b7d…e019</b></div>
            <div class="kv"><small>Moves</small><b>${(window.__liveMoves || 34)} · replay below</b></div>
          </div>
        </div>
        <div class="row" style="margin-top:18px"><button class="btn pri" data-go="lobby">Back to lobby</button><button class="btn ghost" data-act="explorer">${I.xlayer} View on X Layer explorer</button><button class="btn ghost" data-go="live">Replay game</button><button class="btn quiet" data-go="waiting">Rematch</button></div>
      </section>`;
    },

    settings() {
      const card = (st, title, desc) => `<button class="ss ${S.style === st ? 'on' : ''}" data-set-style="${st}" data-style="${st}" data-mode="${st === 'japan' ? 'dark' : S.mode}">
          <span class="ss-art">${st === 'japan' ? '<span class="ch-night"><i class="moon"></i><i class="l1"></i><i class="l2"></i></span>' : ''}${framed(board(fenGrid(MID_FEN), { style: st, coords: false }))}</span>
          <span class="ss-txt"><b>${title}</b><small>${desc}</small></span><span class="ss-check">${I.check}</span></button>`;
      return `<div class="grid2">
        <section class="card">${cardH('Arena style', '')}
          <div class="ss-grid">${card('classic', 'Classic', 'Walnut and cream. Calm and clean.')}${card('japan', 'Japanese', 'Night garden, lanterns, ink and koto.')}</div>
          <div class="setrow"><div><b>Appearance</b><small>Light or dark, in either style</small></div><div class="seg sm"><button data-set-mode="light" class="${S.mode === 'light' ? 'on' : ''}">Light</button><button data-set-mode="dark" class="${S.mode === 'dark' ? 'on' : ''}">Dark</button></div></div>
          <div class="setrow"><div><b>Koto music</b><small>Plays in the Japanese style</small></div><button class="toggle ${soundOn ? 'on' : ''}" data-sound aria-label="Koto music"></button></div>
          <div class="setrow"><div><b>Board coordinates</b><small>Show a–h and 1–8 on the board</small></div><button class="toggle on" data-toggle aria-label="Coordinates"></button></div>
          <div class="setrow"><div><b>Piece animation</b><small>Pieces slide; captures splash ink</small></div><button class="toggle on" data-toggle aria-label="Animation"></button></div>
        </section>
        <section class="card">${cardH('Network and token', '')}
          <div class="setrow"><div><b>Network</b><small>Where stakes are held and settled</small></div><div class="seg sm"><button class="on">${I.xlayer}Testnet</button><button>${I.xlayer}Mainnet</button></div></div>
          <div class="setrow"><div><b>Default stake token</b><small>Used when you create a match</small></div><div class="seg sm"><button class="on">${I.usdt}USDT</button><button>${I.okb}OKB</button></div></div>
          <div class="box" style="margin:6px 0 14px">
            <div class="kv"><small>Chain</small><b class="row" style="gap:6px;justify-content:flex-end">${I.xlayer}X Layer Testnet · 1952</b></div>
            <div class="kv"><small>Gas</small><b class="row" style="gap:6px;justify-content:flex-end">${I.okb}OKB</b></div>
            <div class="kv"><small>Stake token</small><b class="row" style="gap:6px;justify-content:flex-end">${I.usdt}USDT</b></div>
            <div class="kv"><small>Escrow contract</small><b class="mono">0xA7e3…C4f1</b></div>
          </div>
          <div class="row"><button class="btn ghost" data-go="security">Wallet and security</button><button class="btn quiet" data-act="explorer">${I.xlayer} Open explorer</button></div>
        </section>
      </div>`;
    },

    security() {
      return `<div class="grid2">
        <section class="card">${cardH('Wallet and session', '')}
          <div class="setrow"><div><b>Connected wallet</b><small>OKX Wallet · <span class="mono">0x7a3f…91c</span></small><small>Manual connection only; there is no cached auto-login.</small></div><span class="badge ok">Connected</span></div>
          <div class="setrow"><div><b>Disconnect wallet</b><small>Clears wallet state and signs you out of this device.</small></div></div>
          <div class="row"><button class="btn pri" data-act="disconnect">Disconnect</button><button class="btn ghost">Manage sessions</button></div>
          <div class="hr"></div>
          <div class="setrow"><div><b>Two-factor authentication</b><small>Ask for a code when you log in with email.</small></div><button class="toggle on" data-toggle aria-label="Two-factor"></button></div>
          <div class="setrow"><div><b>Max stake per match</b><small>A spending limit you set for yourself.</small></div><select class="input" style="width:110px"><option>$25</option><option selected>$50</option><option>$100</option></select></div>
        </section>
        <section class="card">${cardH('Sessions and keys', '')}
          <div class="setrow"><div><b>Chrome · Windows</b><small>Lagos · this device · active now</small></div><span class="badge ok">Current</span></div>
          <div class="setrow"><div><b>Safari · iPhone</b><small>Accra · 2 days ago</small></div><button class="btn ghost sm">Sign out</button></div>
          <div class="setrow"><div><b>Move-signing key</b><small>A short-lived key signs your moves, so your wallet doesn't pop up every turn. It expires when the match ends.</small></div><button class="btn ghost sm">Revoke</button></div>
          <div class="setrow"><div><b>Payout address</b><small class="mono">0x7a3f…91c (same as wallet)</small></div><button class="btn ghost sm">Change</button></div>
        </section>
      </div>`;
    },
  };

  // ---------------- render ----------------
  function header() {
    return `<header class="top card">
      <a class="brand" data-go="landing">${logo()}<span><b>Chess Arena</b><small>PvP · Stake · Win</small></span></a>
      <div class="top-r">
        <span class="net"><i></i>${I.xlayer}X Layer Testnet</span>
        <div class="seg sm style-seg"><button data-set-style="classic" class="${jp() ? '' : 'on'}">Classic</button><button data-set-style="japan" class="${jp() ? 'on' : ''}">Japanese</button></div>
        <button class="icon-btn snd ${soundOn ? 'on' : ''}" data-sound aria-label="Koto music" title="Koto music">♪</button>
        <button class="icon-btn mode-btn" data-toggle-mode aria-label="Toggle light and dark">${S.mode === 'dark' ? I.sun : I.moon}</button>
        <button class="icon-btn" data-go="settings" aria-label="Settings" title="Settings">${I.gear}</button>
        ${S.wallet ? `<button class="btn ghost sm" data-go="security"><span class="dot"></span><span class="mono">0x7a3…91c</span></button>` : `<button class="btn pri sm" data-go="wallet">Connect Wallet</button>`}
      </div>
    </header>`;
  }
  const footer = () => `<footer class="foot"><span>Chess Arena · ${FRAMES.length - 1} frames · Real-time · ${jp() ? 'Japanese' : 'Classic'} · ${S.mode === 'dark' ? 'Dark' : 'Light'}</span><span>${jp() ? 'Music: Koto performance by Torsodog (CC BY 3.0) · Shika no Tōne, Araki Kodō III (public domain) · ' : ''}<span class="row" style="display:inline-flex;gap:5px">${I.xlayer}Settles on <b>X Layer</b></span> · Built by <b>witman</b></span></footer>`;

  let cleanup = [];
  let navBusy = false;
  /** Japanese style: the UI fades out while ink floods the garden, then both come back. */
  function transition(fn) {
    if (!jp() || !garden || REDUCED || navBusy) { fn(); return; }
    navBusy = true;
    const app = $('#app');
    app.classList.add('leaving');
    garden.ink(1, 520).then(() => {
      fn();
      window.scrollTo(0, 0);
      app.classList.remove('leaving');
      navBusy = false;
      garden.ink(0, 900);
    });
  }
  function render() {
    cleanup.forEach((fn) => fn()); cleanup = [];
    const id = FRAMES.some((f) => f.id === current()) ? current() : 'landing';
    const f = FRAMES[frameIndex(id)];
    const app = $('#app');
    if (id === 'choose') app.innerHTML = screens.choose();
    else app.innerHTML = `<div class="page">${header()}<div class="ph"><div><h1>${brush(f.name)}</h1><p>${f.sub}</p></div></div><div class="enter">${screens[id]()}</div>${footer()}</div>`;
    $('#mb-num').textContent = String(frameIndex(id)).padStart(2, '0');
    $('#mb-name').textContent = f.name;
    document.title = (id === 'choose' ? '' : f.name + ' · ') + 'Chess Arena';
    if (id === 'create') updSum();
    if (id === 'live') initLive();
    if (id === 'result') { const t = setTimeout(() => { const el = $('#settle'); if (el) { el.className = 'badge ok'; el.innerHTML = 'Settled · block 4,812,337'; } }, 2200); cleanup.push(() => clearTimeout(t)); }
    buildMenu(id);
  }

  function buildMenu(id) {
    $('#mb-menu').innerHTML = FRAMES.map((f, i) => `<button data-frame="${f.id}" class="${f.id === id ? 'on' : ''}"><span>${String(i).padStart(2, '0')}</span>${f.name}</button>`).join('');
  }

  function toast(msg) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = (jp() ? '<span class="toast-seal">♞</span>' : '') + '<span></span>';
    t.lastChild.textContent = msg;
    $('#toasts').appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, 2400);
  }

  function setStyle(s) {
    const was = S.style;
    root.dataset.style = s; store.set('ca.style', s); S.picked = true;
    if (s === 'japan' && was !== 'japan') showLoader();
    if (s !== 'japan') { syncGarden(); if (soundOn) setSound(false); }
  }
  function setMode(m) { root.dataset.mode = m; store.set('ca.mode', m); if (garden) garden.setMode(m); }

  function updSum() {
    const el = $('#sum'); if (!el) return;
    const f = fee(S.stake), pot = S.stake * 2;
    el.innerHTML = `You stake <b>${money(S.stake)}</b> · opponent stakes <b>${money(S.stake)}</b><br>Winner gets <b>${money(pot - f)}</b> (2.5% fee) · draw refunds both · ${S.tc}`;
  }

  // ---------------- interactions ----------------
  document.addEventListener('click', (e) => {
    const menu = $('#mb-menu');
    if (!e.target.closest('#mb-menu,[data-menu]')) menu.hidden = true;
    const t = e.target.closest('[data-stop],[data-sound],[data-go],[data-set-style],[data-set-mode],[data-toggle-mode],[data-pick],[data-act],[data-prev],[data-next],[data-menu],[data-frame],[data-wallet],[data-copy],[data-toggle],.seg button,#live-board .sq');
    if (!t) return;
    if (t.matches('[data-stop]') && !e.target.closest('[data-go],[data-wallet],button')) return;
    const inside = e.target.closest('[data-stop]');
    if (t.matches('.modal-bg') && inside) return;

    if (t.matches('#live-board .sq')) return clickSquare(t.dataset.sq);
    if (t.dataset.pick) { setStyle(t.dataset.pick); return go('landing'); }
    if (t.dataset.setStyle) { setStyle(t.dataset.setStyle); return render(); }
    if (t.dataset.setMode) { setMode(t.dataset.setMode); return render(); }
    if (t.hasAttribute('data-toggle-mode')) { setMode(S.mode === 'dark' ? 'light' : 'dark'); return render(); }
    if (t.hasAttribute('data-sound') && !jp()) return toast('Switch to the Japanese style to hear the koto');
    if (t.hasAttribute('data-sound')) { setSound(!soundOn); return toast(soundOn ? 'Koto music on' : 'Music off'); }
    if (t.hasAttribute('data-menu')) { menu.hidden = !menu.hidden; return; }
    if (t.dataset.frame) { menu.hidden = true; return go(t.dataset.frame); }
    if (t.hasAttribute('data-prev') || t.hasAttribute('data-next')) {
      const i = frameIndex(current()) + (t.hasAttribute('data-next') ? 1 : -1);
      return go(FRAMES[(i + FRAMES.length) % FRAMES.length].id);
    }
    if (t.dataset.wallet) {
      S.wallet = true; store.set('ca.wallet', '1');
      toast(`${t.dataset.wallet} connected · 0x7a3…91c`);
      return go('onboarding');
    }
    if (t.dataset.copy) { try { navigator.clipboard.writeText(t.dataset.copy); } catch (err) {} return toast('Copied ' + t.dataset.copy); }
    if (t.hasAttribute('data-toggle')) { t.classList.toggle('on'); return; }
    if (t.dataset.go) { e.preventDefault(); return go(t.dataset.go); }
    if (t.dataset.act) return act(t.dataset.act, t);
    if (t.matches('.seg button')) {
      t.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === t));
      const g = t.parentElement.dataset.group;
      if (g === 'stake') S.stake = +t.dataset.v;
      if (g === 'token') S.token = t.dataset.v;
      if (g === 'tc') S.tc = t.dataset.v;
      if (g) updSum();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input,select,textarea')) return;
    if (e.key === 'ArrowRight') $('[data-next]').click();
    if (e.key === 'ArrowLeft') $('[data-prev]').click();
    if (e.key === 'Escape') $('#mb-menu').hidden = true;
  });

  const later = (ms, fn) => { const t = setTimeout(fn, ms); cleanup.push(() => clearTimeout(t)); };

  function act(a, el) {
    if (a === 'gen') {
      const id = 'CA-' + Math.random().toString(36).slice(2, 8).toUpperCase().replace(/[^A-Z0-9]/g, 'X');
      $('#gen-out').innerHTML = `<div class="idbox" style="margin-top:14px"><div><small>Your match ID</small><b>${id}</b></div><span class="sp"></span><button class="btn ghost sm" data-copy="${id}">${I.copy}</button><button class="btn pri sm" data-go="waiting">Open room</button></div>`;
      return;
    }
    if (a === 'deposit') {
      el.disabled = true;
      const steps = [...document.querySelectorAll('#my-steps li')];
      el.innerHTML = '<span class="spin"></span> Approve in your wallet…';
      later(1100, () => {
        steps[0].className = 'done'; steps[0].querySelector('i').textContent = '✓'; steps[1].className = 'on';
        el.innerHTML = '<span class="spin"></span> Depositing…';
      });
      later(2200, () => {
        steps[1].className = 'done'; steps[1].querySelector('i').textContent = '✓'; steps[2].className = 'on';
        el.innerHTML = '<span class="spin"></span> Confirming on X Layer…';
        $('#my-st').className = 'badge live'; $('#my-st').textContent = 'Confirming';
      });
      later(3300, () => {
        steps[2].className = 'done'; steps[2].querySelector('i').textContent = '✓';
        el.innerHTML = I.check + ' Deposited';
        $('#my-st').className = 'badge ok'; $('#my-st').textContent = 'Confirmed';
        $('#my-tx').textContent = 'tx 0x51c2…8ad0 · block 4,812,021';
        $('#op-st').className = 'badge live'; $('#op-st').textContent = 'Confirming';
        $('#op-note').textContent = 'Their deposit is confirming…';
      });
      later(4800, () => {
        $('#op-st').className = 'badge ok'; $('#op-st').textContent = 'Confirmed';
        $('#op-note').textContent = 'Both stakes are locked. The pot is $20.';
        $('#start-btn').disabled = false;
        toast('Both deposits confirmed. Ready to play.');
      });
      return;
    }
    if (a === 'resign') return finish('opp', 'Resignation');
    if (a === 'draw') {
      toast('Draw offer sent to ' + OPP.name);
      later(1800, () => toast(OPP.name + ' declined the draw'));
      return;
    }
    if (a === 'explorer') return toast('Opens the transaction on the X Layer explorer');
    if (a === 'disconnect') { S.wallet = false; store.set('ca.wallet', '0'); toast('Wallet disconnected'); return go('signin'); }
  }

  // ---------------- live match (chess.js) ----------------
  let chessMod = null;
  function loadChess() {
    if (chessMod !== null) return Promise.resolve(chessMod);
    return import('https://cdn.jsdelivr.net/npm/chess.js@1.0.0/+esm').then((m) => (chessMod = m)).catch(() => (chessMod = false));
  }
  let L = null;
  const fmt = (s) => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');

  function initLive() {
    L = { game: null, sel: null, moves: [], last: ['g1', 'g8'], clock: { w: 252, b: 238 }, over: false };
    renderMoves();
    loadChess().then((mod) => {
      if (current() !== 'live' || !L) return;
      if (!mod || !mod.Chess) { $('#live-status').textContent = 'Preview (rules engine offline)'; return; }
      L.game = new mod.Chess();
      OPENING.forEach((m) => L.game.move(m));
      drawLive();
    });
    const timer = setInterval(() => {
      if (!L || !L.game || L.over) return;
      const s = L.game.turn();
      L.clock[s] = Math.max(0, L.clock[s] - 1);
      drawClocks();
      if (L.clock[s] === 0) finish(s === 'w' ? 'opp' : 'you', 'Timeout');
    }, 1000);
    cleanup.push(() => { clearInterval(timer); L = null; });
  }

  function drawClocks() {
    const t = L.game ? L.game.turn() : 'w';
    for (const s of ['w', 'b']) {
      const el = $('#clk-' + s); if (!el) continue;
      el.textContent = fmt(L.clock[s]);
      el.className = 'clock' + (t === s && !L.over ? ' run' : '') + (L.clock[s] < 30 ? ' low' : '');
    }
  }

  function drawLive() {
    if (!L || !L.game) return;
    const g = L.game;
    const marks = { last: L.last, sel: L.sel ? L.sel : null, mv: [], cap: [] };
    L.moves.forEach((m) => (m.captured ? marks.cap : marks.mv).push(m.to));
    if (g.inCheck()) {
      const t = g.turn();
      g.board().forEach((row) => row.forEach((p) => { if (p && p.type === 'k' && p.color === t) marks.chk = p.square; }));
    }
    $('#live-board').innerHTML = board(g.board(), { cls: 'play', marks });
    if (L.anim) { slide(L.anim); L.anim = null; }
    $('#live-status').innerHTML = L.over ? 'Game over' : g.turn() === 'w'
      ? (g.inCheck() ? 'Check! Your move · White' : 'Your move · White')
      : `<span class="spin"></span>${OPP.name} is thinking…`;
    renderMoves(); drawClocks();
  }

  function renderMoves() {
    const el = $('#moves'); if (!el) return;
    const h = L && L.game ? L.game.history() : OPENING;
    let out = '';
    for (let i = 0; i < h.length; i += 2) {
      const lastRow = i + 2 >= h.length;
      out += `<div><span>${i / 2 + 1}.</span><span class="${lastRow && h.length - 1 === i ? 'cur' : ''}">${h[i]}</span><span class="${lastRow && h[i + 1] ? 'cur' : ''}">${h[i + 1] || ''}</span></div>`;
    }
    el.innerHTML = out; el.scrollTop = el.scrollHeight;
    window.__liveMoves = h.length;
  }

  function clickSquare(sq) {
    if (!L || !L.game || L.over || L.game.turn() !== 'w') return;
    const g = L.game, p = g.get(sq);
    const target = L.moves.find((m) => m.to === sq);
    if (L.sel && target) {
      L.anim = g.move({ from: L.sel, to: sq, promotion: 'q' });
      L.last = [L.sel, sq]; L.sel = null; L.moves = [];
      const n = Math.ceil(g.history().length / 2);
      $('#sig').innerHTML = `${I.check}<span>Move ${n} signed by you · sig 0x${Math.random().toString(16).slice(2, 6)}…${Math.random().toString(16).slice(2, 6)}</span>`;
      drawLive();
      if (!checkEnd()) later(700 + Math.random() * 900, oppMove);
      return;
    }
    if (p && p.color === 'w') { L.sel = sq; L.moves = g.moves({ square: sq, verbose: true }); }
    else { L.sel = null; L.moves = []; }
    drawLive();
  }

  /** Slide the moved piece from its old square; a capture leaves an ink splash. */
  function slide(m) {
    const bd = $('#live-board .board'); if (!bd || REDUCED) return;
    const size = bd.clientWidth / 8;
    const col = (q) => q.charCodeAt(0) - 97, row = (q) => 8 - +q[1];
    const pc = bd.querySelector(`[data-sq="${m.to}"] .pc`); if (!pc) return;
    pc.style.transition = 'none';
    pc.style.transform = `translate(${(col(m.from) - col(m.to)) * size}px, ${(row(m.from) - row(m.to)) * size}px)`;
    pc.getBoundingClientRect();
    pc.style.transition = 'transform .32s cubic-bezier(.2,.8,.25,1)';
    pc.style.transform = '';
    if (m.captured) {
      const sp = document.createElement('i'); sp.className = 'splash';
      bd.querySelector(`[data-sq="${m.to}"]`).appendChild(sp);
      setTimeout(() => sp.remove(), 900);
    }
  }

  const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  function oppMove() {
    if (!L || !L.game || L.over) return;
    const g = L.game, ms = g.moves({ verbose: true });
    if (!ms.length) return;
    const score = (m) => (m.san.includes('#') ? 100 : 0) + (m.captured ? VAL[m.captured] * 3 - VAL[m.piece] : 0) + (m.san.includes('+') ? 1.5 : 0) + Math.random() * 1.2;
    const best = ms.reduce((a, b) => (score(b) > score(a) ? b : a));
    g.move(best);
    L.anim = best;
    L.last = [best.from, best.to];
    drawLive();
    checkEnd();
  }

  function checkEnd() {
    const g = L.game;
    if (g.isCheckmate()) { finish(g.turn() === 'w' ? 'opp' : 'you', 'Checkmate'); return true; }
    if (g.isDraw() || g.isStalemate()) { finish('draw', g.isStalemate() ? 'Stalemate' : 'Draw'); return true; }
    return false;
  }

  function finish(winner, reason) {
    if (!L || L.over) return;
    L.over = true;
    S.result = { winner, reason };
    if (L.game) drawLive();
    toast(winner === 'draw' ? reason + ' · stakes refunded' : (winner === 'you' ? 'You win' : OPP.name + ' wins') + ' by ' + reason.toLowerCase());
    later(1500, () => go('result'));
  }

  // ---------------- boot ----------------
  window.addEventListener('hashchange', () => transition(() => { render(); window.scrollTo(0, 0); }));
  if (!location.hash) history.replaceState(null, '', '#/' + current());
  render();
  if (jp()) showLoader(); else document.getElementById('loader').hidden = true;
})();
