/* Chess Arena mockup: hash-routed frames, two styles, two modes. No build step.
   The live match uses chess.js (loaded from jsDelivr) for real rules; everything
   onchain here is simulated. */
(function () {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const root = document.documentElement;
  root.dataset.pieces = (() => { try { return localStorage.getItem('ca.pieces') || 'gold'; } catch (e) { return 'gold'; } })();
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };

  const S = {
    get style() { return root.dataset.style; },
    get mode() { return root.dataset.mode; },
    wallet: store.get('ca.wallet') === '1',
    stake: 50, token: 'USDT', tc: '5+0',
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
    { id: 'landing', name: 'Landing', sub: 'Competitive PvP chess with onchain escrow' },
    { id: 'signin', name: 'Sign in', sub: 'One step with Privy' },
    { id: 'onboarding', name: 'Your profile', sub: 'Pick an avatar, a username and your country' },
    { id: 'lobby', name: 'Lobby', sub: 'Create or join a match' },
    { id: 'chat', name: 'Chat', sub: 'Group chat and end-to-end encrypted messages' },
    { id: 'tournaments', name: 'Tournaments', sub: 'Anti-cheat tournaments, every move verified on-chain' },
    { id: 'create', name: 'Create match', sub: 'Set the stake and generate a match ID' },
    { id: 'join', name: 'Join match', sub: 'Enter a match ID or username' },
    { id: 'waiting', name: 'Waiting room', sub: 'Waiting for your opponent' },
    { id: 'opponent', name: 'Opponent connected', sub: 'Your opponent is here' },
    { id: 'escrow', name: 'Escrow deposit', sub: 'Lock your stake onchain' },
    { id: 'live', name: 'Live match', sub: 'Real time; every move is signed' },
    { id: 'result', name: 'Result', sub: 'Settled onchain' },
    { id: 'security', name: 'Account', sub: 'Profile, wallet and sessions' },
    { id: 'settings', name: 'Settings', sub: 'Style, appearance, network and token' },
  ];

  const frameIndex = (id) => Math.max(0, FRAMES.findIndex((f) => f.id === id));
  const current = () => (location.hash.replace(/^#\/?/, '').split('/')[0] || 'landing');
  const routeParam = () => decodeURIComponent(location.hash.replace(/^#\/?/, '').split('/')[1] || '');
  const go = (id) => { if (current() === id) render(); else location.hash = '#/' + id; };

  // ---------------- icons ----------------
  const I = {
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
    google: '<svg viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>',
    wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 7H5a2 2 0 0 1 0-4h13v4"/><path d="M3 5v14a2 2 0 0 0 2 2h15V7"/><circle cx="16" cy="14" r="1.2" fill="currentColor"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>',
    camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
    ext: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3"/></svg>',
    flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M12 5l7 7-7 7"/></svg>',
  };
  // Token and network marks. USDT is Tether's mark; X Layer and OKB are simplified marks.
  I.usdt = '<svg class="tk" viewBox="0 0 32 32" aria-label="USDT"><circle cx="16" cy="16" r="16" fill="#26A17B"/><path fill="#fff" d="M17.9 17.2c-.1 0-.7.1-1.9.1-1 0-1.6 0-1.9-.1-3.6-.2-6.3-.8-6.3-1.6s2.7-1.4 6.3-1.6v2.5c.2 0 .9.1 1.9.1 1.2 0 1.8-.1 1.9-.1v-2.5c3.6.2 6.3.8 6.3 1.6s-2.7 1.4-6.3 1.6m0-3.4v-2.2h5V8.3H9.1v3.3h5v2.2c-4.1.2-7.1 1-7.1 2s3 1.8 7.1 2v7.1h3.8v-7.1c4-.2 7-1 7-2s-3-1.8-7-2"/></svg>';
  // The official marks of X Layer and TapeOut.
  I.xlayer = '<svg class="tk" viewBox="0 0 24 24" aria-label="X Layer"><rect width="24" height="24" rx="6" fill="#fff"/><path fill="#000" fill-opacity=".5" d="M17.82 14.342v4.672h1.275c.172 0 .312-.14.312-.311v-4.05a.31.31 0 0 0-.312-.312zm0-9.356v4.673h1.275c.172 0 .312-.14.312-.312v-4.05a.31.31 0 0 0-.312-.311z"/><path fill="#000" fill-opacity=".3" d="M20.209 4.986v4.673h.477c.172 0 .311-.14.311-.312v-4.05a.31.31 0 0 0-.311-.311zm.002 9.356v4.672h.477c.172 0 .312-.14.312-.311v-4.05a.31.31 0 0 0-.312-.312z"/><path fill="#000" d="M12.026 9.67h-4.03a.31.31 0 0 0-.31.307v4.002c0 .17.138.308.31.308h4.03a.31.31 0 0 0 .31-.308V9.977a.31.31 0 0 0-.31-.308M7.361 4.986h-4.05A.31.31 0 0 0 3 5.297v4.05c0 .172.14.312.312.312h4.05c.171 0 .31-.14.31-.312v-4.05a.31.31 0 0 0-.31-.311m9.343 0h-4.05a.31.31 0 0 0-.311.311v4.05c0 .172.14.312.311.312h4.05c.172 0 .312-.14.312-.312v-4.05a.31.31 0 0 0-.312-.311M7.361 14.33h-4.05a.31.31 0 0 0-.311.313v4.05c0 .171.14.31.312.31h4.05a.31.31 0 0 0 .31-.31v-4.05a.31.31 0 0 0-.31-.312m9.343-.001h-4.05a.31.31 0 0 0-.311.313v4.05c0 .171.14.31.311.31h4.05a.31.31 0 0 0 .312-.31v-4.05a.31.31 0 0 0-.312-.312"/></svg>';
  I.tapeout = '<svg class="tk" viewBox="0 0 1240 1240" aria-label="TapeOut"><rect width="1240" height="1240" rx="300" fill="#fff"/><g transform="translate(124 124) scale(.8)" fill="none" stroke="#1b2f5e" stroke-width="100" stroke-linejoin="round"><polygon points="138,223 530,437 530,780 138,994"/><polygon points="1102,223 710,437 710,780 1102,994"/></g></svg>';
  I.okb = '<svg class="tk" viewBox="0 0 32 32" aria-label="OKB"><circle cx="16" cy="16" r="16" fill="#111"/><g fill="#fff"><rect x="9" y="9" width="4.6" height="4.6" rx="1"/><rect x="18.4" y="9" width="4.6" height="4.6" rx="1"/><rect x="13.7" y="13.7" width="4.6" height="4.6" rx="1"/><rect x="9" y="18.4" width="4.6" height="4.6" rx="1"/><rect x="18.4" y="18.4" width="4.6" height="4.6" rx="1"/></g></svg>';
  I.gear = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
  I.privy = '<svg class="tk" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="16" fill="currentColor" opacity=".16"/><path d="M11 23V9h6a4.5 4.5 0 0 1 0 9h-3.2v5z" fill="currentColor"/></svg>';
  I.mail = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>';
  I.home = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/></svg>';
  I.bell = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/></svg>';
  I.user = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/></svg>';
  I.plus = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
  I.usdc = '<svg class="tk" viewBox="0 0 32 32" aria-label="USDC"><circle cx="16" cy="16" r="16" fill="#2775CA"/><path fill="#fff" d="M20.4 18.1c0-2.3-1.4-3.1-4.2-3.4-2-.3-2.4-.8-2.4-1.7s.7-1.5 2-1.5c1.2 0 1.8.4 2.2 1.4.1.2.2.3.4.3h1.1c.3 0 .4-.2.4-.4-.3-1.4-1.4-2.5-2.9-2.7V8.6c0-.3-.2-.4-.5-.5h-1c-.3 0-.4.2-.5.5v1.5c-1.9.3-3.1 1.5-3.1 3.1 0 2.2 1.3 3 4.1 3.4 1.9.3 2.5.7 2.5 1.8s-.9 1.8-2.2 1.8c-1.7 0-2.3-.7-2.5-1.7 0-.2-.2-.4-.4-.4h-1.2c-.3 0-.4.2-.4.4.3 1.5 1.2 2.6 3.2 2.9v1.5c0 .3.2.4.5.5h1c.3 0 .4-.2.5-.5v-1.5c1.9-.3 3.2-1.6 3.2-3.3z"/><path fill="#fff" d="M12.9 24.9c-5-1.8-7.5-7.3-5.7-12.2 1-2.7 3.1-4.7 5.7-5.7.3-.1.4-.3.4-.6v-.9c0-.3-.1-.4-.4-.5h-.2c-6 1.9-9.3 8.3-7.4 14.3 1.1 3.6 3.9 6.3 7.4 7.4.3.1.5 0 .6-.3v-1c0-.2-.2-.4-.4-.5zm6.3-19.6c-.3-.1-.5 0-.6.3v.9c0 .3.2.5.4.6 5 1.8 7.5 7.3 5.7 12.2-1 2.7-3.1 4.7-5.7 5.7-.3.1-.4.3-.4.6v.9c0 .3.1.4.4.5h.2c6-1.9 9.3-8.3 7.4-14.3-1.1-3.6-3.9-6.4-7.4-7.4z"/></svg>';
  I.chip = '<svg class="tk" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5" rx=".8" fill="currentColor" stroke="none"/><path d="M9 2.5V6M15 2.5V6M9 18v3.5M15 18v3.5M2.5 9H6M2.5 15H6M18 9h3.5M18 15h3.5"/></svg>';
  I.trophy = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg>';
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
  function board(grid, { style = S.style, coords = true, cls = '', marks = {}, flip = false } = {}) {
    let h = `<div class="board ${cls}">`;
    for (let vr = 0; vr < 8; vr++) for (let vc = 0; vc < 8; vc++) {
      const r = flip ? 7 - vr : vr, c = flip ? 7 - vc : vc;
      const sq = 'abcdefgh'[c] + (8 - r);
      const k = ['sq', (r + c) % 2 ? 'd' : 'l'];
      if (marks.last && marks.last.includes(sq)) k.push('last');
      if (marks.sel === sq) k.push('sel');
      if (marks.mv && marks.mv.includes(sq)) k.push('mv');
      if (marks.cap && marks.cap.includes(sq)) k.push('cap');
      if (marks.chk === sq) k.push('chk');
      h += `<div class="${k.join(' ')}" data-sq="${sq}">` +
        (coords && vc === 0 ? `<em class="rk">${8 - r}</em>` : '') +
        (coords && vr === 7 ? `<em class="fl">${'abcdefgh'[c]}</em>` : '') +
        (grid[r][c] ? piece(grid[r][c]) : '') + '</div>';
    }
    return h + '</div>';
  }
  const framed = (inner) => `<div class="board-frame">${inner}</div>`;

  // ---------------- shared bits ----------------
  const logo = () => `<img class="logo-img" src="img/logo-mark.png" alt="Chess Arena">`;
  const field = (label, ph, type = 'text', val = '', cls = '') =>
    `<label class="field"><span>${label}</span><input class="input ${cls}" type="${type}" placeholder="${ph}" value="${val}"></label>`;
  const cardH = (en, kanji, right = '') => `<div class="card-h">${en}${right ? `<span class="r">${right}</span>` : ''}</div>`;

  // Real avatars: DiceBear "Avataaars" (free for personal and commercial use), seeded per player, or the player's own photo.
  const dice = (seed) => `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(seed)}&radius=50&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf,e4d4c4`
    + '&skinColor=614335,ae5d29,d08b5b,edb98a,ffdbb4&hairColor=2c1b18,4a312c,724133,a55728,b58143,d6b370,e8e1e1'
    + '&mouth=smile,default,twinkle&eyes=default,happy,wink,squint&eyebrows=default,defaultNatural,raisedExcited,raisedExcitedNatural,upDown,upDownNatural'
    + '&facialHairColor=2c1b18,4a312c,724133&accessoriesProbability=20';
  const av = (p, cls = '') => `<img class="av ${cls}" src="${p.avatar || dice(p.user)}" alt="" loading="lazy" onerror="this.onerror=null;this.src='${dice(p.user || 'arena')}'">`;

  // Countries: every ISO region, named by the browser, with flags from flagcdn.
  const CODES = 'AF AL DZ AD AO AG AR AM AU AT AZ BS BH BD BB BY BE BZ BJ BT BO BA BW BR BN BG BF BI CV KH CM CA CF TD CL CN CO KM CG CD CR CI HR CU CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FJ FI FR GA GM GE DE GH GR GD GT GN GW GY HT HN HK HU IS IN ID IR IQ IE IL IT JM JP JO KZ KE KI KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MR MU MX FM MD MC MN ME MA MZ MM NA NR NP NL NZ NI NE NG KP MK NO OM PK PW PS PA PG PY PE PH PL PT PR QA RO RU RW KN LC VC WS SM ST SA SN RS SC SL SG SK SI SB SO ZA KR SS ES LK SD SR SE CH SY TW TJ TZ TH TL TG TO TT TN TR TM TV UG UA AE GB US UY UZ VU VA VE VN YE ZM ZW'.split(' ');
  let regionName = (c) => c;
  try { const dn = new Intl.DisplayNames(['en'], { type: 'region' }); regionName = (c) => dn.of(c) || c; } catch (e) {}
  const COUNTRIES = CODES.map((c) => ({ c, n: regionName(c) })).sort((a, b) => a.n.localeCompare(b.n));
  const flag = (c) => `<img class="flag" src="https://flagcdn.com/w40/${c.toLowerCase()}.png" alt="" loading="lazy">`;

  let saved = {};
  try { saved = JSON.parse(store.get('ca.profile') || '{}') || {}; } catch (e) {}
  if (/^guest/.test(saved.user || '')) saved.user = ''; // an automatic name from before sign-in: the player still has to choose one
  let guest = ''; try { guest = sessionStorage.getItem('ca.guest') || ''; if (!guest) { guest = 'guest_' + (1000 + Math.floor(Math.random() * 9000)); sessionStorage.setItem('ca.guest', guest); } } catch (e) { guest = 'guest'; }
  const ME = { user: saved.user || guest, country: saved.country || 'US', avatar: saved.avatar || '', rec: { w: 0, l: 0, d: 0 }, hist: [] };
  // Only used for practice games, so it is clearly a bot, never a stranger.
  const OPP = { user: 'practice_bot', country: 'US', rating: 1200, avatar: 'https://api.dicebear.com/9.x/bottts-neutral/svg?seed=arena&radius=50' };
  const PV_IC = '<span class="pv-ic">' + I.google + '</span>';
  const NAMECHK = { user: '', ok: null, t: 0 }; // the server's answer to "is this username free?"
  const MATCHES = [
    { id: 'CA-7F3K9Q', stake: 50, tc: '5+0', user: 'kingslayer', country: 'US', rating: 1640, st: 'wait' },
    { id: 'CA-2N8P4A', stake: 100, tc: '3+2', user: 'mei_chen', country: 'CN', rating: 1712, st: 'ready' },
    { id: 'CA-9K1X7R', stake: 250, tc: '10+0', user: 'tobi_gm', country: 'GH', rating: 1890, st: 'live' },
    { id: 'CA-4H6M2T', stake: 25, tc: '1+0', user: 'sumi_ink', country: 'JP', rating: 1502, st: 'wait' },
    { id: 'CA-8Q3W5E', stake: 500, tc: '5+3', user: 'oyelowo', country: 'ZA', rating: 2011, st: 'done' },
  ];
  const BADGE = { wait: 'Waiting', ready: 'Ready', live: 'In progress', done: 'Settled' };
  const STAKES = [10, 25, 50, 100, 250, 500];
  // No fee at launch: the winner takes the whole pot. The escrow contract caps any future fee at 3%.
  const FEE_BPS = 0;
  const fee = (s) => +(s * 2 * FEE_BPS / 10000).toFixed(2);
  const feeNote = () => (FEE_BPS ? `${FEE_BPS / 100}% fee` : 'no fee at launch');
  /** A player's real record from the server: wins, losses, draws. */
  const recTxt = (r) => (r && r.w + r.l + r.d ? `${r.w}W · ${r.l}L · ${r.d}D` : 'New player');
  const pRec = (p) => (p && p.user === 'practice_bot' ? 'Practice bot' : recTxt(p && p.rec));
  const fmt$ = (n) => n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const tk = (t = S.token) => (t === 'USDC' ? I.usdc : I.usdt);
  const money = (n, t = S.token) => tk(t) + fmt$(n) + ' ' + t;
  const roundName = (t, r) => { const left = t.size / Math.pow(2, r); return left === 2 ? 'Final' : left === 4 ? 'Semifinals' : left === 8 ? 'Quarterfinals' : 'Round ' + (r + 1); };
  const back = () => `<a data-go="lobby" class="row backlink"><span style="width:14px">${I.back}</span>Back to lobby</a>`;

  function matchesCard() {
    if (NET.ok) {
      const list = NET.lobby.map((m) => {
        const h = m.host || { user: 'guest', country: 'US' };
        const mine = NET.match && NET.match.id === m.id;
        return `<div class="mitem ${mine ? '' : 'joinable'}" ${mine ? '' : `data-join="${m.id}"`}>${av(h)}
          <div class="mi-txt"><span class="id">${m.id}</span><small>${flag(h.country)}@${h.user} · ${m.tc} · plays ${colorName(m.hostColor)}</small></div>
          <div class="mi-r"><b class="amt">${tk(m.token)}${fmt$(m.stake)}</b>${mine ? '<span class="badge done">Yours</span>' : '<span class="badge ready">Join</span>'}</div>
        </div>`;
      }).join('');
      return `<section class="card" id="mcard">${cardH('Open matches', '', `<span class="badge ok">${NET.online} online</span>`)}
        <div class="mlist">${list || '<p class="note" style="margin:6px 0">No open matches right now. Create one and send the link to a friend.</p>'}</div>
      </section>`;
    }
    if (LIVE_SITE) return `<section class="card" id="mcard">${cardH('Open matches', '')}<div class="mlist"><p class="note" style="margin:6px 0;display:flex;gap:8px;align-items:center"><span class="spin"></span>Connecting to the game server…</p></div></section>`;
    return `<section class="card" id="mcard">${cardH('Open matches', '', `<div class="seg sm"><button class="on">All</button><button>Open</button><button>Live</button></div>`)}
      <div class="mlist">${MATCHES.map((m) => `
        <div class="mitem">${av(m)}
          <div class="mi-txt"><span class="id">${m.id}</span><small>${flag(m.country)}@${m.user} · ${m.rating} · ${m.tc}</small></div>
          <div class="mi-r"><b class="amt">${I.usdt}${fmt$(m.stake)}</b><span class="badge ${m.st}">${BADGE[m.st]}</span></div>
        </div>`).join('')}</div>
    </section>`;
  }
  function signedIn() {
    return `<div class="who">${av(ME)}<div><b>@${ME.user} ${flag(ME.country)}</b><small>${regionName(ME.country)} · ${recTxt(ME.rec)}</small></div></div>
      <div class="wallet-chip" title="${esc(ME.address || '')}"><span class="wc-dot"></span>${ME.walletKind || 'Privy wallet'}<span class="mono">${ME.address ? shortAddr(ME.address) : 'creating…'}</span><span class="sp"></span><span class="bal">${I.usdt}${ME.usdt == null ? '—' : fmt$(ME.usdt)}</span></div>
      ${CH() ? `<div class="faucet-row"><small>${CH().symbol} · ${esc(CH().name)}</small><button class="btn ghost sm" data-act="faucet">Get ${CH().faucet} ${CH().symbol}</button></div>` : ''}`;
  }
  /** Players online now, as a row of faces on the home screen. Tap one to message them. */
  function homeOnline() {
    const ppl = (NET.ok ? CHAT.people : []).filter((p) => p.uid && p.uid !== NET.uid);
    return ppl.length ? `<div class="hm-online"><div class="hm-sec"><b>Online now</b><span>${ppl.length}</span></div>
          <div class="hm-ppl">${ppl.slice(0, 16).map((p) => `<button class="hm-p" data-act="dm-go" data-uid="${p.uid}" aria-label="Message @${esc(p.user)}"><span class="hm-pa">${av(p)}<i class="isl-dot"></i></span><small>@${esc(p.user)}</small></button>`).join('')}</div></div>` : '';
  }
  /** The wallet card: balance, address and free test money. */
  function moneyCard(full) {
    const c = CH(), sym = c ? esc(c.symbol) : 'USDT';
    return `<div class="money-card">
      <div class="mc-top">${full ? `<small class="mc-l">${esc(ME.walletKind || 'Wallet')}</small>` : `<span class="mc-who">${av(ME, 'sm')}<b>@${esc(ME.user)}</b></span>`}<span class="mc-net"><i></i>${c ? esc(c.name) : 'X Layer'}</span></div>
      <small class="mc-l">Balance</small>
      <div class="mc-bal">${I.usdt}<b data-bal>${ME.usdt == null ? '—' : fmt$(ME.usdt)}</b><em>${sym}</em></div>
      <div class="mc-row faucet-row">
        <button class="mc-addr" data-act="copy-addr" ${ME.address ? '' : 'disabled'}><span class="mono">${ME.address ? shortAddr(ME.address) : 'creating wallet…'}</span>${I.copy}</button>
        ${c ? `<button class="btn mc-btn" data-act="faucet">+ ${c.faucet} ${sym}</button>` : ''}
      </div>
      ${full && ME.address ? `<div class="mc-acts"><button class="mc-act" data-act="copy-addr">${I.copy}<span>Copy address</span></button>${ME.walletKind === 'Privy wallet' ? `<button class="mc-act" data-act="export-key">${I.lock}<span>Export private key</span></button>` : ''}</div>` : ''}
      ${full && ME.address && c && c.explorer ? `<a class="mc-ex" href="${c.explorer}/address/${ME.address}" target="_blank" rel="noopener">View on the explorer ${I.ext}</a>` : ''}
    </div>`;
  }
  const pcard = (p, side, extra = '') => `<div class="pcard">${av(p, 'lg')}<b>@${p.user}</b><small>${flag(p.country)}${pRec(p)} · ${side}</small>${extra}</div>`;

  function countryPicker() {
    return `<div class="cp" id="cp">
      <button type="button" class="input cp-btn" data-act="cp">${flag(ME.country)}<span>${regionName(ME.country)}</span><i>▾</i></button>
      <div class="cp-pop" hidden>
        <input class="input" id="cp-q" placeholder="Search countries" autocomplete="off">
        <div class="cp-list" id="cp-list">${countryList('')}</div>
      </div>
    </div>`;
  }
  function countryList(q) {
    q = q.trim().toLowerCase();
    const rows = COUNTRIES.filter((x) => !q || x.n.toLowerCase().includes(q) || x.c.toLowerCase() === q);
    return rows.length ? rows.map((x) => `<button type="button" data-country="${x.c}" class="${x.c === ME.country ? 'on' : ''}">${flag(x.c)}${x.n}</button>`).join('') : '<p class="note">No country matches.</p>';
  }
  let avSeeds = Array.from({ length: 12 }, (_, i) => 'arena-' + (i + 1));
  const avGrid = () => avSeeds.map((s) => { const u = dice(s); return `<button type="button" class="av-pick ${ME.avatar === u ? 'on' : ''}" data-av="${u}"><img src="${u}" alt="" loading="lazy"></button>`; }).join('');

  // ---------------- screens ----------------
  const screens = {
    chat() { return chatPage(); },
    landing() {
      const on = (i) => (i === 0 ? 'on' : '');
      return `<section class="card hero hero2">
        <div class="hero-l">
          ${powered()}
          <div class="rot" id="rot">${HERO_SLIDES.map((sl, i) => `<div class="rot-s ${on(i)}" aria-hidden="${i ? 'true' : 'false'}">
            <span class="eyebrow">${sl.eb}</span>
            <h2 class="display">${words(sl.h)}</h2>
            <p class="lead">${sl.p}</p></div>`).join('')}</div>
          <div class="rot-dots">${HERO_SLIDES.map((_, i) => `<button type="button" data-rot="${i}" class="${on(i)}" aria-label="Message ${i + 1}"><i></i></button>`).join('')}</div>
          <div class="row"><button class="btn pri lg" data-act="quick">Play now ${I.arrow}</button><button class="btn ghost lg" data-go="${S.wallet ? 'create' : 'signin'}">Create a match</button></div>
          <div class="chips"><span class="chip">${I.xlayer}Settles on X Layer</span><span class="chip">${I.usdt}USDT</span><span class="chip">${I.chip}MoveCheck circuit</span><span class="chip">${I.lock}TapeRelay chat</span></div>
        </div>
        <div class="hero-r">
          <div class="hero-board"><img class="hero-sticker" src="img/logo-full.png" alt="">${framed(board(fenGrid(MID_FEN), { marks: { last: ['g1', 'g8'] } }))}
            <div class="hb-float f2"><span class="hb-ok">${I.check}</span><span><b>Legal move</b><small>MoveCheck · 4,130 gates</small></span></div>
          </div>
          <div class="hero-stats"><div><b>1</b><small>Signature to stake</small></div><div><b>4,130</b><small>Gates check every move</small></div><div><b>0%</b><small>Fee at launch</small></div></div>
        </div>
      </section>
      <section class="hw">
        <div class="hw-head">
          <div><span class="hw-k">How it works</span><h3>From stake to payout</h3></div>
          <p>Both stakes sit in an escrow contract on X Layer until the game ends. The contract pays the winner directly. Nobody holds your money in between.</p>
        </div>
        ${archDiagram()}
      </section>
      </section>`;
    },

    signin() {
      return `<div class="center auth-center"><section class="card form-card auth">
        <img class="auth-logo" src="img/logo-full.png" alt="Chess Arena">
        <h2>Welcome to the Arena</h2>
        <p class="muted">Sign in or create an account to stake and play.</p>
        <button class="btn pri lg block pv-btn" data-act="privy">${PRIVY_ON ? PV_IC + 'Continue with Google' : 'Continue ' + I.arrow}</button>
        <p class="note">${PRIVY_ON ? 'Sign in with Google. Privy creates a secure wallet for you on X Layer automatically: no seed phrase, no existing wallet needed.' : 'We create a wallet for you in this browser, with free test USDT to stake. No seed phrase, no existing wallet needed. Google sign-in is coming back soon.'}</p>
      </section></div>`;
    },

    onboarding() {
      const editing = !!saved.user, first = esc(((window.CAPrivy || {}).name || '').split(' ')[0]);
      const start = saved.user || '';
      return `<div class="center"><section class="card form-card ob ob2">
        <div class="ob-head">
          <p class="ob-kick">${editing ? 'Your profile' : 'Last step'}</p>
          <h2>${editing ? 'Edit your profile' : first ? 'Welcome, ' + first : 'Welcome to the Arena'}</h2>
          <p class="muted">${editing ? 'Changes show up for everyone right away.' : 'Choose your username. Players use it to find you, challenge you and send you messages.'}</p>
        </div>
        <div class="ob-pfp">
          <label class="ob-ph" title="Upload a photo"><img id="ob-av" class="av" src="${ME.avatar || dice(start || 'arena')}" alt=""><span class="ob-cam">${I.camera}</span><input type="file" accept="image/*" id="av-file" hidden></label>
          <div class="ob-pfp-t"><b>Profile photo</b><small>Upload your own photo, or pick an avatar.</small>
            <div class="row"><label class="btn ghost sm" for="av-file">${I.camera} Upload</label><button type="button" class="btn ghost sm" data-act="shuffle">New avatars</button></div></div>
        </div>
        <div class="av-grid" id="av-grid">${avGrid()}</div>
        <label class="field"><span>Username</span><span class="at-wrap ob-at"><b>@</b><input id="ob-user" class="input" value="${esc(start)}" maxlength="20" placeholder="yourname" autocomplete="off" autocapitalize="off" spellcheck="false"><i class="ob-st" id="ob-st"></i></span></label>
        <p class="note" id="ob-user-msg" style="margin:-4px 0 12px">3 to 20 letters, numbers or _</p>
        <div class="field"><span>Country</span>${countryPicker()}</div>
        <div class="ob-prev"><small>How other players see you</small><div class="ob-prev-row" id="ob-prev"></div></div>
        <button class="btn pri lg block" id="ob-go" data-act="finish" disabled>${editing ? 'Save profile' : 'Create my profile'}</button>
      </section></div>`;
    },

    lobby() {
      const tile = (attr, ic, t, d) => `<button class="hm-tile" ${attr}><span class="hm-ic">${ic}</span><span><b>${t}</b><small>${d}</small></span></button>`;
      const hr = new Date().getHours(), greet = hr < 5 ? 'Late night chess' : hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
      return `<div class="split home">
        <section class="home-main">
          <div class="hm-hi"><small>${greet}</small><h2>${S.wallet && saved.user ? '@' + esc(ME.user) : 'Welcome to the Arena'}</h2></div>
          <button class="hm-hero" data-act="quick">
            <span class="hh-k">Quick match</span>
            <b class="hh-t">Play now</b>
            <small class="hh-s">${fmt$(S.quickStake || 10)} USDT each · 3+2 · we find your opponent</small>
            <span class="hh-go">${I.arrow}</span>
          </button>
          <div class="hm-grid">
            ${tile('data-go="create"', I.plus, 'Create', 'Set the stake')}
            ${tile('data-go="join"', I.link, 'Join', 'Use a match ID')}
            ${tile('data-go="tournaments"', I.trophy, 'Tournaments', 'Coming soon')}
            ${tile('data-act="practice"', I.chip, 'Practice', 'Play the bot')}
          </div>
          <div id="hm-on">${homeOnline()}</div>
        </section>
        ${matchesCard()}
      </div>`;
    },

    create() {
      return `<div class="split cr">
        <section class="card">
          <div class="cr-head"><div><h2>New match</h2><small>Pick a stake and a clock, then send the link.</small></div><span class="cr-bal">${I.usdt}<b data-bal>${ME.usdt == null ? '—' : fmt$(ME.usdt)}</b></span></div>
          <div class="stk" id="stk">
            <div class="stk-top"><span>Stake per player</span><span class="stk-tok">${I.usdt}${CH() ? esc(CH().symbol) : 'USDT'}</span></div>
            <div class="stk-main">
              <button type="button" class="stk-step" data-step="-1" aria-label="Lower the stake">${I.chevL}</button>
              <label class="stk-val"><span class="stk-tk">${tk()}</span><input id="stake-in" inputmode="decimal" value="${S.stake}" aria-label="Stake amount" autocomplete="off"><em>${S.token}</em></label>
              <button type="button" class="stk-step" data-step="1" aria-label="Raise the stake">${I.chevR}</button>
            </div>
            <input type="range" class="stk-range" id="stake-range" min="5" max="1000" step="5" value="${Math.min(1000, S.stake)}" aria-label="Stake slider" style="--v:${stakePct()}%">
            <div class="stake-grid stk-quick" data-group="stake">${STAKES.map((v) => `<button type="button" data-v="${v}" class="${v === S.stake ? 'on' : ''}">${fmt$(v)}</button>`).join('')}</div>
          </div>
          <div class="chev" id="sum"></div>
          <div class="field"><span>Time control</span><div class="seg full" data-group="tc">${['1+0', '3+2', '5+0', '10+0'].map((v) => `<button data-v="${v}" class="${v === S.tc ? 'on' : ''}">${v}</button>`).join('')}</div></div>
          <div class="field"><span>Your colour</span><div class="seg full" data-group="color">${[['w', 'White'], ['r', 'Random'], ['b', 'Black']].map(([v, n]) => `<button data-v="${v}" class="${(S.color || 'w') === v ? 'on' : ''}">${n}</button>`).join('')}</div></div>
          <label class="post-chk"><input type="checkbox" id="post-chat" ${S.postChat !== false ? 'checked' : ''}><span>Also post it to the group chat, so anyone can take it</span></label>
          <div class="cr-go"><button class="btn pri block lg" data-act="gen">Create match ${I.arrow}</button></div>
          <div id="gen-out"></div>
        </section>
        ${matchesCard()}
      </div>`;
    },

    join() {
      const id = (routeParam() || '').toUpperCase();
      const lm = NET.ok ? NET.lobby.find((x) => x.id === id) : null;
      const m = lm ? { user: (lm.host || {}).user || 'guest', country: (lm.host || {}).country || 'US', avatar: (lm.host || {}).avatar, rating: 1500, stake: lm.stake, token: lm.token, tc: lm.tc, you: lm.hostColor === 'w' ? 'Black' : 'White' }
        : NET.ok ? null : { ...MATCHES[0], token: S.token, you: 'White' };
      return `<div class="split">
        <section class="card">${cardH('Join', '')}
          ${signedIn()}
          <label class="field" style="margin-top:16px"><span>Match ID</span><input class="input mono" id="join-id" placeholder="CA-7F3K9Q" value="${id || (NET.ok ? '' : MATCHES[0].id)}" autocomplete="off"></label>
          <p class="note err" id="join-err" style="margin:-6px 0 10px"></p>
          ${m ? `<div class="box" style="margin-bottom:14px">
            <div class="kv"><small>Host</small><b class="row" style="gap:6px;justify-content:flex-end">${av(m, 'sm')}@${m.user} ${flag(m.country)}</b></div>
            <div class="kv"><small>Stake</small><b>${money(m.stake, m.token)} each</b></div>
            <div class="kv"><small>Pot</small><b>${money(m.stake * 2, m.token)}</b></div>
            <div class="kv"><small>Time control</small><b>${m.tc}</b></div>
            <div class="kv"><small>You play</small><b>${m.you}</b></div>
          </div>` : '<p class="note" style="margin-bottom:14px">Paste the match ID your friend sent you, or pick an open match on the right.</p>'}
          <button class="btn pri block" data-act="join">${m ? `Join and stake ${fmt$(m.stake)} ${m.token}` : 'Join match'}</button>
          <p class="note">You can't join your own match, or one that already has two players.</p>
        </section>
        ${matchesCard()}
      </div>`;
    },

    tournaments() {
      return `<div class="center"><section class="card soon">
        <span class="soon-ic">${I.trophy}</span>
        <span class="soon-k">Coming soon</span>
        <h2>Tournaments</h2>
        <p>Knockout cups with a bracket, prize pools held in the escrow, and every game checked move by move. They open after launch.</p>
        <div class="soon-pts"><span>${I.trophy}Brackets of 4 to 16</span><span>${I.lock}Prizes in escrow</span><span>${I.chip}Move checks</span></div>
        <button class="btn pri" data-go="${S.wallet ? 'create' : 'signin'}">Play a match now ${I.arrow}</button>
      </section></div>`;
    },
    tournamentsLive() {
      if (!NET.ok) return `<section class="card"><p class="note" style="display:flex;gap:8px;align-items:center"><span class="spin"></span>Connecting to the game server…</p></section>`;
      const list = NET.tours;
      const sel = list.find((t) => t.id === routeParam()) || list.find((t) => t.joined && t.status !== 'done') || list.find((t) => t.status === 'open') || list[0];
      const stBadge = (t) => t.status === 'open' ? `<span class="badge wait">${t.players.length}/${t.size} registered</span>`
        : t.status === 'live' ? `<span class="badge live">${roundName(t, t.rounds.length - 1)}</span>` : '<span class="badge done">Finished</span>';
      const pl = (p, g) => !p ? '<div class="bk-p tbd"><span>Waiting…</span></div>'
        : `<div class="bk-p ${g && g.winner === p.uid ? 'win' : g && g.winner ? 'lost' : ''} ${p.you ? 'you' : ''}">${av(p, 'sm')}<span>@${esc(p.user)}${p.you ? ' (you)' : ''}</span>${flag(p.country)}<b>${g && g.winner ? (g.winner === p.uid ? '1' : '0') : ''}</b></div>`;
      const game = (g) => `<div class="bk-m ${g.status === 'live' ? 'is-live' : ''}">${pl(g.a, g)}${pl(g.b, g)}${g.status === 'live' ? '<span class="bk-live">LIVE</span>' : ''}</div>`;
      const bracket = (t) => {
        const total = Math.log2(t.size), cols = [];
        for (let r = 0; r < total; r++) {
          const games = t.rounds[r] || Array.from({ length: t.size / Math.pow(2, r + 1) }, () => ({ a: null, b: null }));
          cols.push(`<div class="bk-col"><small>${roundName(t, r)}</small>${games.map(game).join('')}</div>`);
        }
        return `<div class="bk t${t.size}">${cols.join('')}</div>`;
      };
      const seats = (t) => `<div class="t-seats">${Array.from({ length: t.size }, (_, i) => t.players[i]
        ? `<span class="t-seat" title="@${esc(t.players[i].user)}">${av(t.players[i], 'sm')}${flag(t.players[i].country)}</span>`
        : '<span class="t-seat empty">?</span>').join('')}</div>`;
      let action = '';
      if (sel) {
        if (sel.status === 'open' && !sel.joined) action = `<button class="btn pri block lg" data-act="t-join" data-id="${sel.id}">${sel.fee ? `Register · pay ${fmt$(sel.fee)} ${sel.token}` : 'Register · free'}</button>`;
        else if (sel.status === 'open') action = `<div class="t-in">${I.check}<span>You're registered. The bracket is drawn when ${sel.size - sel.players.length} more ${sel.size - sel.players.length === 1 ? 'player joins' : 'players join'}.</span><button class="btn quiet sm" data-act="t-leave" data-id="${sel.id}">Leave</button></div>`;
        else if (sel.status === 'live' && sel.myMatch) action = `<button class="btn pri block lg" data-act="t-play" data-id="${sel.myMatch}">${I.play} Go to your game</button>`;
        else if (sel.status === 'live' && sel.joined && sel.out) action = `<p class="note">You're out of this one. The bracket updates live.</p>`;
        else if (sel.status === 'live' && sel.joined) action = `<p class="note">Your next game starts as soon as the other game in this round ends.</p>`;
      }
      const form = `<div class="t-form" id="tform" ${S.tform ? '' : 'hidden'}>
          <label class="field"><span>Name</span><input class="input" id="t-name" maxlength="40" placeholder="Friday Night Cup" value="${esc(S.tname || '')}" autocomplete="off"></label>
          <div class="field"><span>Players</span><div class="seg full" data-group="tsize">${[4, 8].map((v) => `<button data-v="${v}" class="${(S.tsize || 4) === v ? 'on' : ''}">${v} players</button>`).join('')}</div></div>
          <div class="field"><span>Time control</span><div class="seg full" data-group="ttc">${['1+0', '3+2', '5+0', '10+0'].map((v) => `<button data-v="${v}" class="${(S.ttc || '3+2') === v ? 'on' : ''}">${v}</button>`).join('')}</div></div>
          <button class="btn pri block" data-act="t-create">Create and register</button>
        </div>`;
      return `<div class="split tour">
        <section class="card">${cardH('Tournaments', '', `<button class="btn ghost sm" data-act="t-form">${S.tform ? 'Close' : '+ New tournament'}</button>`)}
          ${form}
          <div class="mlist">${list.length ? list.map((t) => `
            <a class="mitem titem ${sel && t.id === sel.id ? 'sel' : ''}" data-go="tournaments/${t.id}">
              <span class="t-ic">${I.trophy}</span>
              <div class="mi-txt"><b>${esc(t.name)}</b><small>Knockout · ${t.size} players · ${t.tc}</small><small>Entry ${t.fee ? tk(t.token) + fmt$(t.fee) + ' ' + t.token : 'free'}${t.joined ? ' · <b class="good-t">you\'re in</b>' : ''}</small></div>
              <div class="mi-r">${t.fee ? `<small class="muted">Prize pool</small><b class="amt">${tk(t.token)}${fmt$(t.pool)}</b>` : '<b class="amt">Free</b>'}${stBadge(t)}</div>
            </a>`).join('') : '<p class="note">No tournaments yet. Create the first one.</p>'}</div>
        </section>
        ${sel ? `<section class="card stack">
          ${cardH(esc(sel.name), '', stBadge(sel))}
          ${sel.champion ? `<div class="t-champ">${I.trophy}<div><small>Champion</small><b>@${esc(sel.champion.user)} ${flag(sel.champion.country)}</b><span>${sel.fee ? `won ${tk(sel.token)}${fmt$(sel.prizes[0])} ${sel.token}` : 'won the tournament'}</span></div>${av(sel.champion, 'lg')}</div>` : ''}
          <div class="box">
            <div class="kv"><small>Entry</small><b>${sel.fee ? money(sel.fee, sel.token) : 'Free'}</b></div>
            ${sel.fee ? `<div class="kv"><small>Prize pool</small><b>${money(sel.pool, sel.token)}</b></div>
            <div class="kv"><small>Prizes</small><b>${sel.prizes.map((p, i) => `${['1st', '2nd', '3rd', '4th'][i]} ${fmt$(p)}`).join(' · ')}</b></div>` : ''}
            <div class="kv"><small>Format</small><b>Knockout · ${sel.size} players · ${sel.tc}</b></div>
            <div class="kv"><small>Draws</small><b>Black goes through</b></div>
            <div class="kv"><small>Anti-cheat</small><b class="row" style="gap:6px;justify-content:flex-end">${I.chip}Every move checked by MoveCheck</b></div>
          </div>
          ${sel.status === 'open' ? `<div><small class="muted">Players</small>${seats(sel)}</div>` : ''}
          ${bracket(sel)}
          ${action}
          <p class="note">Tournaments are free to enter for now. Staked one-on-one matches go through the escrow${CH() ? ' on ' + esc(CH().name) : ''}.</p>
        </section>` : ''}
      </div>`;
    },

    waiting() {
      const g = G(), link = inviteLink(g.id);
      return `<section class="card room">
        <div class="room-h">${back()}<span class="sp"></span><span class="badge wait">Waiting for an opponent</span></div>
        ${versus(g, g.opp)}
        <div class="idbox"><div><small>Match ID</small><b id="match-id">${g.id}</b></div><span class="sp"></span><button class="btn ghost sm" data-copy="${g.id}">${I.copy} Copy</button></div>
        <label class="field"><span>Invite link</span><span class="at-wrap"><input class="input mono" id="invite" readonly value="${link}"><button type="button" class="btn ghost sm" data-copy="${link}" style="margin-right:4px">${I.copy}</button></span></label>
        <div class="row">
          <button class="btn pri" data-act="post-invite">${I.chat} Post to group chat</button>
          ${navigator.share ? `<button class="btn ghost" data-act="share" data-link="${link}">${I.link} Share</button>` : ''}
          <span class="sp"></span>
          ${g.online ? '<button class="btn quiet" data-act="cancel">Cancel match</button>' : ''}
        </div>
        ${g.online ? `<div class="box wait-bot" id="wait-bot" hidden><b>No one yet?</b><span>Play the practice bot while you wait. Nothing is staked, and we bring you straight back here the moment someone joins.</span><button class="btn ghost sm" data-act="practice">Practice while I wait</button></div>` : ''}
        <p class="note">${g.online ? 'Send the link, or post the challenge to the group chat. This page moves on by itself when someone joins.' : (LIVE_SITE ? 'Connecting to the game server…' : 'The game server is offline, so this is a preview. <a data-go="opponent">Simulate the opponent joining →</a>')}</p>
      </section>`;
    },

    opponent() {
      const g = G(), opp = g.opp || { ...OPP, color: 'b' };
      return `<section class="card room">
        <div class="room-h">${back()}<span class="sp"></span><span class="badge ok">Opponent connected</span></div>
        ${versus(g, opp)}
        <p class="muted center-t">Deposit your stake to lock the game. The match starts when both stakes are in.</p>
        <div class="row" style="justify-content:center"><button class="btn pri lg" data-go="escrow">Go to deposit ${I.arrow}</button>${g.online ? '<button class="btn quiet" data-act="cancel">Cancel match</button>' : ''}<button class="btn ghost" data-chat-toggle="match">${I.chat} Say hi</button></div>
      </section>`;
    },

    escrow() {
      const g = G(), opp = g.opp || { ...OPP, color: 'b' };
      const mine = g.online && !!g.me.deposited, theirs = g.online && !!opp.deposited;
      const real = g.online && g.m.onchain && CH();
      if (real && (g.me.pending || mine)) S.signing = false;
      const stage = mine ? 3 : real && g.me.pending ? 2 : real && S.signing ? 1 : 0;
      const step = real ? (n, txt) => `<li class="${n <= stage ? 'done' : n === stage + 1 ? 'on' : ''}"><i>${n <= stage ? '✓' : n}</i>${txt}</li>`
        : (n, txt) => `<li class="${mine ? 'done' : n === 1 ? 'on' : ''}"><i>${mine ? '✓' : n}</i>${txt}</li>`;
      const low = real && !mine && ME.usdt != null && ME.usdt < g.stake;
      const bar = (txt, ok) => `<div class="s2 done ${ok ? 'ok' : ''}"><div class="s2-fill"></div><span class="s2-txt">${txt}</span><span class="s2-knob">${ok ? I.check : '<span class="spin"></span>'}</span></div>`;
      const action = mine ? bar(I.check + ' Deposited', true)
        : real && g.me.pending ? bar('Locking your stake on X Layer…')
        : real && S.signing ? bar('Confirm in your wallet (free, no gas)…')
        : low ? `<button class="btn pri lg block" data-act="faucet">${I.usdt} Get ${CH().faucet} test USDT to stake</button>`
        : slider('deposit', `Slide to deposit ${fmt$(g.stake)} ${g.token}`);
      const myNote = !real ? (g.online ? 'Deposits are simulated on this server.' : 'Your Privy wallet asks you to approve. Gas is paid in OKB.')
        : mine ? `Locked in the escrow contract · ${txA(g.me.tx, 'view transaction')}`
        : low ? `You have ${fmt$(ME.usdt)} ${CH().symbol}. Get free test USDT, then slide to stake.`
        : `You sign once. The arena pays the gas, and the money can only go into this match.${ME.usdt != null ? ` Balance: ${fmt$(ME.usdt)} ${CH().symbol}.` : ''}`;
      return `<section class="card room">
        <div class="room-h"><span class="pill">${tk(g.token)}Stake: ${fmt$(g.stake)} ${g.token} each</span><span class="sp"></span><span class="muted mono row" style="font-size:12px;gap:6px">${I.xlayer}${real ? `<a href="${CH().explorer ? CH().explorer + '/address/' + CH().escrow : '#'}" target="_blank" rel="noopener">Arena escrow · ${esc(CH().name)} ↗</a>` : 'Arena escrow · X Layer'}</span></div>
        ${versus(g, opp, { me: mine ? 'ok' : 'wait', opp: theirs ? 'ok' : 'wait' })}
        <div class="chev big">${chevron([['You deposit', fmt$(g.stake)], ['Escrow holds', fmt$(g.stake * 2)], ['Winner gets', fmt$(g.stake * 2 - fee(g.stake))]], g.token)}</div>
        <div class="grid2">
          <div class="pcard left">
            <div class="who">${av(g.me)}<div><b>Your deposit</b><small>Status: <span id="my-st" class="badge ${mine ? 'ok' : g.me.pending ? 'live' : 'wait'}">${mine ? 'Confirmed' : g.me.pending ? 'Confirming' : 'Pending'}</span></small></div></div>
            <ol class="steps" id="my-steps">${real ? `${step(1, 'Sign the deposit (free, no gas)')}${step(2, `Lock ${fmt$(g.stake)} ${CH().symbol} in the escrow contract`)}${step(3, `Confirmed on ${esc(CH().name)}`)}` : `${step(1, `Approve ${tk(g.token)}${g.token} spending`)}${step(2, `Deposit ${fmt$(g.stake)} ${g.token} into escrow`)}${step(3, 'Confirmed on X Layer')}`}</ol>
            ${action}
            <p class="note" id="my-tx">${myNote}</p>
          </div>
          <div class="pcard left">
            <div class="who">${av(opp)}<div><b>@${opp.user}'s deposit</b><small>Status: <span id="op-st" class="badge ${theirs ? 'ok' : opp.pending ? 'live' : 'wait'}">${theirs ? 'Confirmed' : opp.pending ? 'Confirming' : 'Not yet'}</span></small></div></div>
            <p class="muted" id="op-note" style="font-size:13px;margin-top:14px">${theirs ? `Their stake is in.${real && opp.tx ? ' ' + txA(opp.tx, 'view transaction') : ''}` : real && opp.pending ? 'Their stake is confirming on X Layer…' : 'Waiting for their deposit…'}</p>
          </div>
        </div>
        <div class="box startbox" style="display:flex;align-items:center;gap:12px;padding:12px 14px;flex-wrap:wrap">
          <div style="flex:1"><b>Game start</b><div class="muted" style="font-size:12.5px">${real ? 'The game starts by itself the moment both stakes are locked. If they never stake, cancel and your stake comes straight back.' : g.online ? 'The game starts by itself the moment both deposits are in.' : 'The game starts after both deposits confirm. If your opponent never deposits, cancel for a full refund.'}</div></div>
          ${g.online ? '<button class="btn quiet" data-act="cancel">Cancel match</button>' : '<button class="btn pri" id="start-btn" data-go="live" disabled>Start Game</button>'}
        </div>
      </section>`;
    },

    live() {
      const g = G(), opp = g.opp || { ...OPP, color: 'b' }, me = g.me;
      const flip = me.color === 'b';
      const fen = g.online ? NET.match.fen : 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
      const bar = (p, you) => `<div class="pbar">${av(p)}<div class="who"><div><b>@${p.user}${you ? ' (you)' : ''} ${flag(p.country)}</b><small>${pRec(p)} · ${colorName(p.color)}${g.online && p.connected === false ? ' · <span class="off-t">offline</span>' : ''}</small></div></div><span class="clock" data-clock="${p.color}">--:--</span></div>`;
      return `<div class="livegrid">
        <section class="card">
          <div class="live-board">
            ${bar(opp, false)}
            ${framed(`<div id="live-board">${board(fenGrid(fen), { cls: 'play', flip, marks: {} })}</div>`)}
            ${bar(me, true)}
          </div>
        </section>
        <section class="card stack">
          ${cardH(g.online ? 'Match' : 'Practice vs bot', '', `<span class="badge live">${g.online ? 'Live' : 'Offline'}</span>`)}
          <div class="box">${g.online && g.m.tid ? `<div class="kv"><small>Tournament</small><b><a data-go="tournaments/${g.m.tid}">${esc(g.m.tname || 'Tournament')}</a></b></div><div class="kv"><small>Draws</small><b>Black goes through</b></div>` : g.online ? `<div class="kv"><small>Pot</small><b>${money(g.stake * 2, g.token)} at stake</b></div>` : '<div class="kv"><small>Stake</small><b>Nothing staked</b></div>'}${g.online ? `<div class="kv"><small>Match</small><b class="mono">${g.id}</b></div>` : '<div class="kv"><small>Opponent</small><b>Practice bot</b></div>'}<div class="kv"><small>Time</small><b>${g.tc}</b></div></div>
          <div class="status-line" id="live-status">Loading the board…</div>
          <div class="moves" id="moves"></div>
          <div class="tape">
            <div class="tape-h">${I.chip}<b>${g.online ? 'MoveCheck circuit' : 'Move rules'}</b><span class="badge ok">${g.online ? 'TapeOut' : 'Practice'}</span></div>
            <div class="tape-st" id="tape-st">${I.check}<span>${g.online ? refereeLine() : 'Every move verified'}</span></div>
          </div>
          <div class="row"><button class="btn ghost sm" data-act="draw">Offer draw</button><button class="btn danger sm" data-act="resign">${I.flag} Resign</button></div>
          ${g.online ? `<div class="mchat"><div class="mchat-h">${I.chat}<b>Chat with @${esc(opp.user)}</b><small>${opp.uid && e2eReady(opp.uid) ? I.lock + ' encrypted' : 'Only you two can see this'}</small></div>${chatBox(opp.uid ? 'dm:' + opp.uid : g.id, 'Message @' + esc(opp.user))}</div>` : ''}
          <p class="note">${g.online ? 'Click a piece, then a highlighted square. Each move must pass the TapeOut MoveCheck circuit.' : S.practice ? 'Practice game against the bot. Nothing is staked.' + (NET.match && NET.match.you && NET.match.status === 'waiting' ? ' Your match is still open: we bring you back the moment someone joins.' : '') : 'The game server is offline, so you are playing a bot. Start the server to play a real opponent.'}</p>
        </section>
      </div>`;
    },

    result() {
      const g = G();
      let win, draw, reason, winnerP, winColor, moves;
      if (g.online && NET.match.status === 'over') {
        const r = NET.match.result || {};
        draw = !r.winner; win = r.winner === g.you; reason = r.reason || '';
        winColor = r.winner; winnerP = win ? g.me : g.opp; moves = NET.match.history.length;
      } else {
        const r = S.result;
        draw = r.winner === 'draw'; win = r.winner === 'you'; reason = r.reason;
        winColor = win ? 'w' : 'b'; winnerP = win ? g.me : (g.opp || OPP); moves = window.__liveMoves || 34;
      }
      const pot = g.stake * 2, f = fee(g.stake), net = pot - f, t = g.token;
      const title = draw ? 'Draw · stakes refunded' : `Winner: @${winnerP.user} (${colorName(winColor)})`;
      const m = g.online ? NET.match : null;
      const rem = m && m.tid ? `<button class="btn pri" data-go="tournaments/${m.tid}">Back to the tournament</button>`
        : !m ? '<button class="btn quiet" data-go="create">New match</button>'
        : m.next ? '<button class="btn quiet" disabled>Opening rematch…</button>'
        : m.rematch === g.you ? '<button class="btn quiet" disabled>Waiting for them to accept…</button>'
        : m.rematch ? `<button class="btn pri" data-act="rematch">Accept rematch · ${fmt$(m.stake)} ${m.token}</button><button class="btn ghost" data-act="rematch-no">Decline</button>`
        : m.rematchNo && m.rematchNo !== g.you ? '<button class="btn quiet" data-act="rematch">Rematch declined · ask again</button>'
        : `<button class="btn quiet" data-act="rematch">Ask for a rematch · ${fmt$(m.stake)} ${m.token}</button>`;
      return `<section class="card">
        ${back()}
        <div class="res-hero">
          <div class="res-mark">${draw ? '½' : av(winnerP, 'xl')}<span class="seal">${draw ? '½' : win ? '✓' : '✕'}</span></div>
          <div><h2>${title}</h2><p>Reason: ${reason} · Match ${g.id} · ${g.tc}</p></div>
        </div>
        <div class="grid2">
          <div class="pcard left">
            ${m && m.tid ? `<b>Tournament</b><small>${esc(m.tname || '')}</small><div class="payout ${win || (draw && g.you === 'b') ? '' : 'neg'}">${win || (draw && g.you === 'b') ? 'You go through' : 'Knocked out'}</div><p class="muted" style="font-size:12.5px">${draw ? 'A drawn tournament game goes to Black. ' : ''}The bracket updates by itself.</p>` : `
            <b>Payout</b><small>${draw ? 'Refund to each player' : win ? 'Total payout to you' : 'Your result'}</small>
            <div class="payout ${!win && !draw ? 'neg' : ''}">${tk(t)}${draw ? fmt$(g.stake) + ' ' + t : win ? fmt$(net) + ' ' + t : '−' + fmt$(g.stake) + ' ' + t}</div>
            <p class="muted" style="font-size:12.5px">Pot ${fmt$(pot)} ${t}${f ? ` − fee ${fmt$(f)} ${t}` : ' · no fee at launch, the winner takes it all'}.${!g.online ? '' : settleLine(m)}</p>`}
          </div>
          <div class="pcard proof left">
            <b class="row" style="gap:6px">${I.chip}${g.online ? 'Checked and signed' : 'Verified on-chain by TapeOut'}</b><small>${g.online ? 'Every move passed the TapeOut MoveCheck circuit; the referee signed the result' : 'Anyone can check this result on X Layer'}</small>
            <div class="kv"><small>Moves checked</small><b class="good-t">${moves} of ${moves} ✓</b></div>
            <div class="kv"><small>Result</small><b class="good-t">${reason} ✓</b></div>
            ${g.online && NET.match.referee ? `<div class="kv"><small>MoveCheck circuit</small><b class="hash">${NET.match.referee.gates.toLocaleString()} gates · ${short(NET.match.referee.netlistHash)}</b></div>` : ''}
            ${g.online && NET.match.referee && NET.match.referee.onchain ? `<div class="kv"><small>On TapeOut</small><b><a href="https://www.okx.com/web3/explorer/xlayer/address/${NET.match.referee.cpu}" target="_blank" rel="noopener">circuit #${NET.match.referee.id} · X Layer ↗</a></b></div><div class="kv"><small>Confirmed on-chain</small><b class="good-t">${NET.match.referee.chainOk || 0} of ${NET.match.referee.checks} moves</b></div>` : ''}
            ${g.online ? (NET.match.result && NET.match.result.proof
              ? `<div class="kv"><small>Game hash</small><b class="hash">${short(NET.match.result.proof.gameHash)}</b></div><div class="kv"><small>Referee signature</small><b class="hash">${short(NET.match.result.proof.signature)}</b></div><div class="kv"><small>Escrow</small>${settleKv(NET.match)}</div>`
              : '<div class="kv"><small>Referee signature</small><b class="hash">signing…</b></div>') : `<div class="kv"><small>Players</small><b>@${g.me.user} · @${(g.opp || OPP).user}</b></div>`}
          </div>
        </div>
        <div class="row" style="margin-top:18px"><button class="btn pri" data-go="lobby">Back to lobby</button><button class="btn ghost" data-go="live">See final position</button>${rem}</div>
      </section>`;
    },

    settings() {
      const card = (st, title, desc) => `<button class="ss ${S.style === st ? 'on' : ''}" data-set-style="${st}" data-style="${st}" data-mode="${st === 'japan' ? 'dark' : S.mode}">
          <span class="ss-art">${st === 'japan' ? '<span class="ch-night"><i class="moon"></i><i class="l1"></i><i class="l2"></i></span>' : ''}${framed(board(fenGrid(MID_FEN), { style: st, coords: false }))}</span>
          <span class="ss-txt"><b>${title}</b><small>${desc}</small></span><span class="ss-check">${I.check}</span></button>`;
      return `<div class="grid2">
        <section class="card">${cardH('Arena style', '')}

          <div class="setrow"><div><b>Appearance</b><small>Light or dark, in either style</small></div><div class="seg sm"><button data-set-mode="light" class="${S.mode === 'light' ? 'on' : ''}">Light</button><button data-set-mode="dark" class="${S.mode === 'dark' ? 'on' : ''}">Dark</button></div></div>
          <div class="setrow"><div><b>Pieces</b><small>Gold and black, or the classic ivory set</small></div><div class="seg sm"><button data-set-pieces="gold" class="${root.dataset.pieces === 'gold' ? 'on' : ''}">Gold</button><button data-set-pieces="classic" class="${root.dataset.pieces !== 'gold' ? 'on' : ''}">Classic</button></div></div>
        </section>
        <section class="card">${cardH('Network', '')}
          ${CH() ? `<div class="box" style="margin:6px 0 14px">
            <div class="kv"><small>Chain</small><b class="row" style="gap:6px;justify-content:flex-end">${I.xlayer}${esc(CH().name)} · ${CH().chainId}</b></div>
            <div class="kv"><small>Stake token</small><b>${addrA(CH().token)} · ${esc(CH().symbol)}</b></div>
            <div class="kv"><small>Escrow contract</small><b>${addrA(CH().escrow)}</b></div>
            <div class="kv"><small>Gas</small><b class="row" style="gap:6px;justify-content:flex-end">${I.okb}Paid by the arena</b></div>
            <div class="kv"><small>Fee</small><b>0%</b></div>
          </div>
          <p class="note">This is X Layer testnet: ${esc(CH().symbol)} has no cash value.</p>` : `<p class="note">${NET.ok ? 'Stakes are simulated on this server.' : 'Connecting to the game server…'}</p>`}
          <div class="row"><button class="btn ghost" data-go="security">Account and wallet</button></div>
        </section>
      </div>`;
    },

    security() {
      const c = CH(), h = ME.hist || [];
      const won = h.filter((x) => x.net > 0).reduce((a, x) => a + x.net, 0), lost = h.filter((x) => x.net < 0).reduce((a, x) => a - x.net, 0), net = won - lost;
      const ago = (t) => { const s = (Date.now() - t) / 1000; return s < 60 ? 'just now' : s < 3600 ? Math.floor(s / 60) + ' min ago' : s < 86400 ? Math.floor(s / 3600) + ' h ago' : Math.floor(s / 86400) + ' d ago'; };
      const row = (x) => `<div class="hx"><span class="hx-av">${av(x.opp, 'sm')}</span><span class="hx-t"><b>vs @${esc(x.opp.user)} ${flag(x.opp.country)}</b><small>${x.out === 'w' ? 'Won' : x.out === 'l' ? 'Lost' : 'Draw'} · ${esc(x.tc)} · ${ago(x.at)}${x.staked ? '' : ' · not staked'}</small></span><span class="hx-r"><b class="${x.net > 0 ? 'pos' : x.net < 0 ? 'neg' : ''}">${x.net > 0 ? '+' : x.net < 0 ? '−' : ''}${fmt$(Math.abs(x.net))} <em>${esc(x.token || 'USDT')}</em></b>${x.tx ? txA(x.tx, 'payout') : `<small>${esc(x.token || 'USDT')}</small>`}</span></div>`;
      return `<div class="prof">
        <section class="card pf-head">
          <span class="pf-av">${av(ME, 'xl')}</span>
          <div class="pf-t"><h2>@${esc(ME.user)} ${flag(ME.country)}</h2><small>${esc(regionName(ME.country))} · ${recTxt(ME.rec)}</small></div>
          <button class="btn ghost sm" data-go="onboarding">Edit</button>
        </section>
        ${moneyCard(true)}
        <div class="pf-stats">
          <div><small>USDT won</small><b class="pos">+${fmt$(won)}</b></div>
          <div><small>USDT lost</small><b class="neg">−${fmt$(lost)}</b></div>
          <div><small>Net USDT</small><b class="${net > 0 ? 'pos' : net < 0 ? 'neg' : ''}">${net > 0 ? '+' : net < 0 ? '−' : ''}${fmt$(Math.abs(net))}</b></div>
          <div><small>Games</small><b>${ME.rec.w + ME.rec.l + ME.rec.d}</b><em class="pf-wld">${ME.rec.w}W · ${ME.rec.l}L · ${ME.rec.d}D</em></div>
        </div>
        <section class="card pf-hist">${cardH('Recent games', '')}
          ${h.length ? h.map(row).join('') : '<p class="note" style="margin:4px 0 0">No games yet. What you win and lose shows up here.</p>'}
        </section>
        <section class="card pf-more">
          <button class="pf-link" data-go="settings">${I.gear}<span>Settings</span>${I.chevR}</button>
          <button class="pf-link danger" data-act="signout">${I.arrow}<span>Sign out</span></button>
        </section>
      </div>`;
    },
    securityOld() {
      const c = CH();
      return `<div class="grid2">
        <section class="card">${cardH('Account', '')}
          <div class="who">${av(ME, 'lg')}<div><b>@${ME.user} ${flag(ME.country)}</b><small>${regionName(ME.country)} · ${recTxt(ME.rec)}</small></div></div>
          <div class="row" style="margin:14px 0 4px"><button class="btn ghost sm" data-go="onboarding">Edit profile</button><button class="btn ghost sm" data-go="settings">Settings</button><button class="btn pri sm" data-act="signout">Sign out</button></div>
          <div class="hr"></div>
          <div class="setrow"><div><b>${esc(ME.walletKind || 'Wallet')}</b><small class="mono">${ME.address ? addrA(ME.address) : 'creating…'}</small><small>${ME.usdt == null ? '—' : fmt$(ME.usdt)} ${c ? esc(c.symbol) : 'USDT'}${ME.walletKind === 'Guest wallet' ? ' · the key is kept in this browser' : ''}</small></div>${ME.address ? '<button class="btn ghost sm" data-act="copy-addr">Copy</button>' : ''}</div>
          <div class="setrow"><div><b>Record</b><small>${ME.rec.w} wins · ${ME.rec.l} losses · ${ME.rec.d} draws</small></div></div>
        </section>
        <section class="card">${cardH('Private messages', '')}
          <div class="setrow"><div><b>TapeRelay</b><small>${TAPE.status === 'ready' ? 'Connected. Your private messages are end-to-end encrypted.' : 'Connecting…'}</small></div>${tapePill()}</div>
          <div class="setrow"><div><b>Your TapeRelay address</b><small class="mono">${TAPE.account ? shortTr(TAPE.account) : '—'}</small></div>${TAPE.account ? '<button class="btn ghost sm" data-act="ch-tr-copy">Copy</button>' : ''}</div>
          <div class="setrow"><div><b>Where your keys live</b><small>Your message keys and history are stored only in this browser. Clearing the site data deletes them.</small></div></div>
        </section>
      </div>`;
    },
  };

  // ---------------- render ----------------
  function header() {
    return `<header class="top card">
      <a class="brand" data-go="landing">${logo()}<span><b>Chess Arena</b><small>Staked chess on X Layer</small></span></a>
      <div class="top-r">
        <nav class="navl" aria-label="Main">
          <a data-go="chat" title="Group chat and encrypted messages" class="${current() === 'chat' ? 'on' : ''}">${I.chat}<span>Chat</span></a>
          <a data-go="tournaments" title="Tournaments are coming soon" class="${current() === 'tournaments' ? 'on' : ''}">${I.trophy}<span>Tournaments</span><em class="soon-tag">Soon</em></a>
          ${S.wallet ? `<a data-go="security" title="Your profile and money" class="${current() === 'security' ? 'on' : ''}">${I.user}<span>Profile</span></a>` : ''}
          <a class="nav-play" data-go="${S.wallet ? 'create' : 'signin'}" title="Create a match">${I.knight}<span>Play</span></a>
        </nav>
        ${S.wallet ? `<span class="top-on ${NET.ok ? '' : 'off'}" title="Players online"><i class="isl-dot ${NET.ok ? '' : 'off'}"></i><b>${NET.ok ? NET.online : '–'}</b></span>` : ''}
        <button class="icon-btn snd ${soundOn ? 'on' : ''}" data-sound aria-label="Koto music" title="Koto music">♪</button>
        <button class="icon-btn mode-btn" data-toggle-mode aria-label="Toggle light and dark">${S.mode === 'dark' ? I.sun : I.moon}</button>
        <button class="icon-btn" data-go="settings" aria-label="Settings" title="Settings">${I.gear}</button>
        ${S.wallet ? (saved.user ? `<button class="me-chip" data-go="security" aria-label="Your account">${av(ME, 'sm')}<span>@${esc(ME.user)}</span></button>` : `<button class="me-chip setup" data-go="onboarding" aria-label="Finish your profile">${I.user}<span>Finish setup</span></button>`) : `<button class="btn pri sm" data-go="signin">Sign in</button>`}
      </div>
    </header>`;
  }
  const footer = () => `<footer class="foot">${powered()}<span><a class="x-link" href="https://x.com/ChessArenaHQ" target="_blank" rel="noopener">${I.xbird}@ChessArenaHQ</a> · <a href="whitepaper.html">Whitepaper</a> · <a data-act="intro">Replay the intro</a> · ${jp() ? 'Music: Koto performance by Torsodog (CC BY 3.0) · Shika no Tōne, Araki Kodō III (public domain) · ' : ''}Built by <b>witman</b></span></footer>`;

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
    S.token = 'USDT'; // the only stake token with a real contract
    let id = FRAMES.some((f) => f.id === current()) ? current() : 'landing';
    if (LIVE_SITE && !G().online && ((['waiting', 'opponent', 'escrow'].includes(id)) || (id === 'live' && !S.practice) || (id === 'result' && !S.practice && !S.result.fromPractice))) {
      id = 'lobby'; history.replaceState(null, '', '#/lobby');
    }
    // A signed-in player must pick a username before anything else.
    if (LIVE_SITE && PRIVY_ON && S.wallet && !saved.user && !['landing', 'signin', 'onboarding'].includes(id)) { id = 'onboarding'; history.replaceState(null, '', '#/onboarding'); }
    const f = FRAMES[frameIndex(id)];
    const app = $('#app');
    app.innerHTML = `<div class="page">${header()}<div class="enter">${screens[id]()}</div>${footer()}</div>`;
    document.title = (id === 'landing' ? '' : f.name + ' · ') + 'Chess Arena';
    if (id === 'create') updSum();
    if (id === 'onboarding') { checkUser(); obPrev(); }
    if (id === 'landing') { startRotator(); heroGame(); }
    renderChatLists();
    document.body.classList.toggle('on-chat', id === 'chat');
    document.body.classList.toggle('on-ob', id === 'onboarding');
    document.body.classList.toggle('on-match', ['waiting', 'opponent', 'escrow', 'live', 'result'].includes(id));
    if (id !== 'chat') { CHAT.find = false; document.body.classList.remove('ch-in'); }
    bnavUpdate();
    if (id === 'chat') { if (CHAT.open) chatOpen(false); chatPageMount(true); }
    if (id === 'live') initLive();
    if (id === 'waiting' && NET.match && NET.match.status === 'waiting') {
      // After 15 seconds alone, offer a practice game while the match stays open.
      const wid = NET.match.id; S.waitSince = S.waitSince || {}; S.waitSince[wid] = S.waitSince[wid] || Date.now();
      const show = () => { const b = $('#wait-bot'); if (b) b.hidden = false; };
      const t = setTimeout(show, Math.max(0, 15000 - (Date.now() - S.waitSince[wid]))); cleanup.push(() => clearTimeout(t));
    }
  }

  /** Notifications: a clear card at the top right (top of the screen on phones). The island keeps showing live status. */
  function toast(msg, kind = 'info', sub = '', opt = {}) {
    const box = $('#toasts'); if (!box) return islandNote(msg, kind);
    const icon = { win: I.medal, lose: '♚', ok: I.check, warn: '!', info: 'i', draw: '½' }[kind] || 'i';
    const el = document.createElement('div');
    el.className = 'nt nt-' + kind; el.setAttribute('role', 'status');
    if (opt.id) { const old = document.getElementById(opt.id); if (old) old.remove(); el.id = opt.id; }
    el.innerHTML = `<span class="nt-ic">${icon}</span><div class="nt-t"><b>${esc(msg)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}${opt.actions ? `<div class="nt-act">${opt.actions}</div>` : ''}</div><button class="nt-x" aria-label="Dismiss">×</button><i class="nt-bar"></i>`;
    const life = opt.life || (kind === 'win' || kind === 'lose' || sub ? 5200 : 3800);
    if (opt.actions) el.addEventListener('click', (e) => { if (e.target.closest('[data-act]')) setTimeout(bye, 50); });
    el.style.setProperty('--life', life + 'ms');
    const bye = () => { if (el.classList.contains('out')) return; el.classList.add('out'); setTimeout(() => el.remove(), 320); };
    el.querySelector('.nt-x').onclick = bye;
    box.prepend(el);
    [...box.querySelectorAll('.nt')].slice(2).forEach((x) => x.remove());
    while (box.children.length > 3) box.lastElementChild.remove();
    setTimeout(bye, life);
    try { play(kind === 'warn' || kind === 'lose' ? 'tock' : 'pop'); } catch (e) {}
  }

  // ---------------- dynamic island ----------------
  // A glass pill at the top centre. It shows what is happening right now and
  // morphs (width, height, content) when the state changes or a notification arrives.
  const ISL = { el: null, note: null, noteT: 0, key: '', go: null };
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function islandBase() {
    const m = NET.match;
    if (m && m.you && !S.practice && m.status !== 'cancelled') {
      const g = G(), opp = g.opp;
      if (m.status === 'waiting') return { cls: 'wait', go: 'waiting', html: `<i class="isl-dot pulse"></i><span>Waiting for an opponent</span><b class="mono isl-dim">${m.id}</b>` };
      if (m.status === 'ready') return { cls: 'ready', go: 'escrow', html: `${opp ? av(opp, 'sm') : ''}<span>@${esc(opp ? opp.user : 'opponent')} is in</span><b class="isl-dim">${g.me.deposited ? 'Waiting for their deposit' : 'Deposit to start'}</b>` };
      if (m.status === 'live' && opp) {
        const mine = m.clock.turn === m.you;
        return { cls: 'live' + (mine ? ' mine' : ''), go: 'live', html: `${av(g.me, 'sm')}<b class="mono isl-clk" data-c="${m.you}">--:--</b><span class="isl-turn">${mine ? 'Your move' : 'Their move'}</span><b class="mono isl-clk" data-c="${opp.color}">--:--</b>${av(opp, 'sm')}` };
      }
      if (m.status === 'over' && m.result && false) {
        const r = m.result, t = m.token, net = m.stake * 2 - fee(m.stake);
        if (m.tid) {
          const thru = r.winner ? r.winner === m.you : m.you === 'b';
          return thru ? { cls: 'over won', go: 'tournaments/' + m.tid, html: `<span class="isl-ic">${I.trophy}</span><span>You go through</span>` }
            : { cls: 'over lost', go: 'tournaments/' + m.tid, html: `<span class="isl-ic">♚</span><span>Knocked out</span>` };
        }
        if (!r.winner) return { cls: 'over draw', go: 'result', html: `<span class="isl-ic">½</span><span>Draw</span><b class="isl-dim">Stakes back</b>` };
        return r.winner === m.you
          ? { cls: 'over won', go: 'result', html: `<span class="isl-ic">${I.medal}</span><span>You won</span><b class="isl-up">+${fmt$(net)} ${t}</b>` }
          : { cls: 'over lost', go: 'result', html: `<span class="isl-ic">♚</span><span>You lost</span><b class="isl-down">−${fmt$(m.stake)} ${t}</b>` };
      }
    }
    return { cls: 'idle', go: S.wallet ? 'lobby' : 'landing', html: `${I.xlayer}<span>${NET.ok ? NET.online + ' online' : 'Chess Arena'}</span><i class="isl-dot ${NET.ok ? '' : 'off'}"></i>` };
  }
  function islandNote(msg, kind) {
    // The island now only shows a match in progress. Other news goes to a small notification.
    if (kind !== 'win' && kind !== 'lose') toast(String(msg).replace(/^🔒\s*/, ''), kind === 'ok' ? 'ok' : 'info', '', { life: 3200 });
    return;
    const icon = { win: I.trophy, lose: '♚', ok: I.check, warn: '!', info: I.check }[kind] || I.check;
    ISL.note = { cls: 'note ' + kind, go: null, html: `<span class="isl-ic">${icon}</span><span class="isl-msg">${esc(msg)}</span>` };
    clearTimeout(ISL.noteT);
    ISL.noteT = setTimeout(() => { ISL.note = null; islandTick(); }, kind === 'win' || kind === 'lose' ? 3600 : 2600);
    islandTick();
  }
  function islandClock(c) {
    const m = NET.match; if (!m) return '';
    let v = m.clock[c];
    if (m.status === 'live' && m.clock.turn === c) v -= Math.max(0, Date.now() + NET.offset - m.clock.at);
    return clockTxt(v);
  }
  function islandTick() {
    if (!ISL.el) return;
    const st = ISL.note || islandBase();
    const key = st.cls + '|' + st.html;
    if (key !== ISL.key) {
      ISL.key = key; ISL.go = st.go;
      const c = ISL.el.firstElementChild;
      c.innerHTML = st.html;
      c.style.animation = 'none'; c.offsetWidth; c.style.animation = '';
      ISL.el.className = 'island ' + st.cls;
      document.body.classList.toggle('isl-wide', st.cls !== 'idle');
      // Width animates only between fixed values, so measure the content first.
      const w = Math.min(c.scrollWidth + 30, innerWidth - 24);
      ISL.el.style.width = Math.max(44, w) + 'px';
    }
    ISL.el.querySelectorAll('.isl-clk').forEach((el) => { el.textContent = islandClock(el.dataset.c); });
  }
  function islandInit() {
    const el = document.createElement('div');
    el.id = 'island'; el.className = 'island idle'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
    el.innerHTML = '<div class="isl-c"></div>';
    el.addEventListener('click', () => { if (ISL.go) go(ISL.go); });
    document.body.appendChild(el);
    ISL.el = el;
    islandTick();
    setInterval(islandTick, 250);
    addEventListener('resize', () => { ISL.key = ''; islandTick(); });
  }

  // ---------------- win and lose effects ----------------
  // Winner: ribbons, streamers and confetti all over the screen, plus a Victory ribbon.
  // Loser: the screen drains to grey, chess pieces tumble down, and a Defeat ribbon.
  const FX = { cv: null, ctx: null, parts: [], raf: 0, t0: 0 };
  function celebrate(kind, sub, opts = {}) {
    if (opts.banner !== false) {
    const banner = document.createElement('div');
    banner.className = 'ribbon-banner ' + kind;
    banner.innerHTML = `<div class="rb"><b>${{ win: 'Victory', lose: 'Defeat', draw: 'Draw' }[kind]}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
    document.body.appendChild(banner);
    setTimeout(() => banner.classList.add('out'), 2900);
    setTimeout(() => banner.remove(), 3500);
    }
    if (kind === 'lose') { document.body.classList.add('defeat'); setTimeout(() => document.body.classList.remove('defeat'), 3200); }
    if (!FX.cv) { FX.cv = document.createElement('canvas'); FX.cv.id = 'fx'; document.body.appendChild(FX.cv); FX.ctx = FX.cv.getContext('2d'); }
    const W = innerWidth, H = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2);
    FX.cv.width = W * dpr; FX.cv.height = H * dpr; FX.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const R = (a, b) => a + Math.random() * (b - a);
    const few = REDUCED ? 0.25 : W < 600 ? 0.6 : 1;
    FX.parts = [];
    if (kind === 'win' || kind === 'draw') {
      const pal = opts.palette || (kind === 'win' ? ['#2D3327', '#c9a86a', '#f3e6cf', '#e8b84a', '#3c7a4b', '#ffffff', '#b23b2e', '#6b4b32'] : ['#c9a86a', '#d9d4c7', '#ffffff', '#8a7d6c']);
      const conf = Math.round((kind === 'win' ? 220 : 70) * few);
      for (let i = 0; i < conf; i++) {
        const left = i % 2 === 0, cannon = i < conf * 0.6;
        FX.parts.push(cannon
          ? { t: 'c', x: left ? -10 : W + 10, y: H * R(0.55, 0.95), vx: (left ? 1 : -1) * R(380, 900), vy: -R(500, 1050), rot: R(0, 6), vr: R(-12, 12), w: R(7, 13), h: R(4, 8), col: pal[i % pal.length], tilt: R(0, 6), vt: R(6, 14), d: R(0, 0.6) }
          : { t: 'c', x: R(0, W), y: -R(10, H * 0.6), vx: R(-60, 60), vy: R(60, 180), rot: R(0, 6), vr: R(-8, 8), w: R(7, 12), h: R(4, 7), col: pal[i % pal.length], tilt: R(0, 6), vt: R(5, 12), d: R(0, 1.2) });
      }
      const streams = Math.round((kind === 'win' ? 26 : 8) * few);
      for (let i = 0; i < streams; i++) FX.parts.push({ t: 's', x: R(0, W), y: -R(20, H * 0.5), vy: R(110, 220), sway: R(30, 70), ph: R(0, 6), f: R(1.5, 3), col: pal[i % pal.length], w: R(4, 7), trail: [], d: R(0, 0.8) });
    } else {
      const glyphs = ['♟', '♞', '♝', '♜', '♛', '♚'];
      const n = Math.round(26 * few);
      for (let i = 0; i < n; i++) FX.parts.push({ t: 'g', x: R(0, W), y: -R(30, H * 0.7), vy: R(90, 200), vx: R(-30, 30), rot: R(0, 6), vr: R(-2, 2), sz: R(26, 54), g: glyphs[i % glyphs.length], d: R(0, 0.9), a: R(0.35, 0.7) });
    }
    FX.t0 = performance.now();
    cancelAnimationFrame(FX.raf);
    let last = FX.t0;
    const step = (now) => {
      const dt = Math.min(0.033, (now - last) / 1000), age = (now - FX.t0) / 1000;
      last = now;
      const c = FX.ctx;
      c.clearRect(0, 0, W, H);
      let alive = 0;
      for (const p of FX.parts) {
        if (age < p.d) { alive++; continue; }
        if (p.t === 'c') {
          p.vy += 900 * dt; p.vx *= 1 - 1.6 * dt; p.vy *= 1 - 0.9 * dt;
          p.x += p.vx * dt + Math.sin(age * 4 + p.tilt) * 0.6; p.y += p.vy * dt;
          p.rot += p.vr * dt; p.tilt += p.vt * dt;
          if (p.y < H + 30) {
            alive++;
            c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.scale(1, Math.cos(p.tilt));
            c.fillStyle = p.col; c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); c.restore();
          }
        } else if (p.t === 's') {
          p.y += p.vy * dt;
          const x = p.x + Math.sin(age * p.f + p.ph) * p.sway;
          p.trail.push([x, p.y]); if (p.trail.length > 18) p.trail.shift();
          if (p.trail.length > 1 && p.trail[0][1] < H + 20) {
            alive++;
            c.beginPath(); c.moveTo(p.trail[0][0], p.trail[0][1]);
            for (let k = 1; k < p.trail.length; k++) c.lineTo(p.trail[k][0], p.trail[k][1]);
            c.strokeStyle = p.col; c.lineWidth = p.w; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke();
          }
        } else {
          p.vy += 160 * dt; p.y += p.vy * dt; p.x += p.vx * dt; p.rot += p.vr * dt;
          if (p.y < H + 60) {
            alive++;
            c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.globalAlpha = p.a;
            c.font = `${p.sz}px 'Segoe UI Symbol','DejaVu Sans',serif`; c.fillStyle = '#3a3733'; c.textAlign = 'center'; c.textBaseline = 'middle';
            c.fillText(p.g, 0, 0); c.restore();
          }
        }
      }
      if (alive && age < 7) FX.raf = requestAnimationFrame(step); else c.clearRect(0, 0, W, H);
    };
    FX.raf = requestAnimationFrame(step);
  }

  function setStyle(s) {
    s = 'classic'; // the Japanese style was retired
    const was = S.style;
    root.dataset.style = s; store.set('ca.style.v2', s);
    if (s === 'japan' && was !== 'japan') showLoader();
    if (s !== 'japan') { syncGarden(); if (soundOn) setSound(false); }
  }
  function setMode(m) { root.dataset.mode = m; store.set('ca.mode', m); if (garden) garden.setMode(m); }

  function updSum() {
    const el = $('#sum'); if (!el) return;
    const f = fee(S.stake), pot = S.stake * 2;
    el.innerHTML = chevron([['You stake', fmt$(S.stake)], ['Pot', fmt$(pot)], ['Winner gets', fmt$(pot - f)]], S.token)
      + `<p class="chev-note">${feeNote()[0].toUpperCase() + feeNote().slice(1)} · a draw refunds both · ${S.tc}</p>`;
    const r = $('#stake-range'); if (r) r.style.setProperty('--v', stakePct() + '%');
    if (!el.dataset.shown) { el.dataset.shown = '1'; setTimeout(() => el.classList.add('ready'), 700); }
  }

  // ---------------- interactions ----------------
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-promo],[data-join],[data-stop],[data-sound],[data-go],[data-set-style],[data-set-pieces],[data-set-mode],[data-toggle-mode],[data-act],[data-copy],[data-toggle],[data-av],[data-country],[data-rot],[data-step],[data-chat-toggle],[data-chat-tab],[data-chat-close],[data-chat-challenge],[data-intro-skip],[data-intro-done],[data-dm],[data-intro-start],[data-intro-snd],.seg button,.stake-grid button,#live-board .sq');
    if (!e.target.closest('#cp')) { const pop = $('.cp-pop'); if (pop) pop.hidden = true; }
    if (!t) return;
    if (t.matches('[data-stop]') && !e.target.closest('[data-go],[data-act],button')) return;
    const inside = e.target.closest('[data-stop]');
    if (t.matches('.modal-bg') && inside) return;

    if (t.hasAttribute('data-promo')) {
      const box = t.closest('.promo'); if (box) box.remove();
      if (t.dataset.promo) playMove(t.dataset.from, t.dataset.to, t.dataset.promo);
      return;
    }
    if (t.dataset.join) {
      { const old = document.getElementById('inv-' + t.dataset.join); if (old) old.remove(); }
      if (!S.wallet) return go('signin');
      if (busyBlock(t.dataset.join)) return;
      if (!NET.ok) return waitServer(t);
      S.matchId = t.dataset.join; sstore.set('ca.match', t.dataset.join); S.practice = false;
      if (CHAT.open) chatOpen(false);
      return netSend({ t: 'join', id: t.dataset.join });
    }
    if (t.matches('#live-board .sq')) return clickSquare(t.dataset.sq);
    if (t.dataset.setStyle) { setStyle(t.dataset.setStyle); return render(); }
    if (t.dataset.setPieces) { root.dataset.pieces = t.dataset.setPieces; store.set('ca.pieces', t.dataset.setPieces); return render(); }
    if (t.dataset.setMode) { setMode(t.dataset.setMode); return render(); }
    if (t.hasAttribute('data-toggle-mode')) { setMode(S.mode === 'dark' ? 'light' : 'dark'); return render(); }
    if (t.hasAttribute('data-sound') && !jp()) return toast('Switch to the Japanese style to hear the koto');
    if (t.hasAttribute('data-sound')) { setSound(!soundOn); return toast(soundOn ? 'Koto music on' : 'Music off'); }
    if (t.hasAttribute('data-intro-skip') || t.hasAttribute('data-intro-done')) return closeIntro();
    if (t.dataset.rot) return rotTo(+t.dataset.rot, true);
    if (t.dataset.step) return stepStake(+t.dataset.step);
    if (t.hasAttribute('data-chat-toggle')) { e.preventDefault(); return chatOpen(CHAT.open && !t.dataset.chatToggle ? false : true, t.dataset.chatToggle || null); }
    if (t.hasAttribute('data-chat-close')) return chatOpen(false);
    if (t.hasAttribute('data-dm') && current() === 'chat') { e.preventDefault(); CHAT.page = t.dataset.dm ? 'dm:' + t.dataset.dm : null; return chatPageMount(true); }
    if (t.hasAttribute('data-dm')) { e.preventDefault(); if (!S.wallet && t.dataset.dm) { toast('Sign in to send messages'); chatOpen(false); return go('signin'); } CHAT.dm = t.dataset.dm || null; CHAT.tab = 'dm'; if (CHAT.dm) { const p = CHAT.people.find((x) => x.uid === CHAT.dm); if (p) CHAT.peers[CHAT.dm] = { ...(CHAT.peers[CHAT.dm] || {}), ...p, online: true }; CHAT.el.querySelector('.cx-body').dataset.room = ''; } return chatOpen(true); }
    if (t.dataset.chatTab) { CHAT.tab = t.dataset.chatTab; return renderChat(); }
    if (t.hasAttribute('data-chat-challenge')) return postChallenge();
    if (t.dataset.av) {
      ME.avatar = t.dataset.av;
      document.querySelectorAll('.av-pick').forEach((b) => b.classList.toggle('on', b === t));
      $('#ob-av').src = ME.avatar; obPrev();
      return;
    }
    if (t.dataset.country) {
      ME.country = t.dataset.country;
      $('#cp').outerHTML = countryPicker(); obPrev();
      return;
    }
    if (t.dataset.copy) { try { navigator.clipboard.writeText(t.dataset.copy); } catch (err) {} return toast('Copied ' + t.dataset.copy); }
    if (t.hasAttribute('data-toggle')) { t.classList.toggle('on'); return; }
    if (t.dataset.go) { e.preventDefault(); return go(t.dataset.go); }
    if (t.dataset.act) return act(t.dataset.act, t);
    if (t.matches('.stake-grid button')) {
      t.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === t));
      return setStake(+t.dataset.v);
    }
    if (t.matches('.seg button')) {
      t.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === t));
      const g = t.parentElement.dataset.group;
      if (g === 'stake') S.stake = +t.dataset.v;
      if (g === 'token') { S.token = t.dataset.v; return render(); }
      if (g === 'tc') S.tc = t.dataset.v;
      if (g === 'color') S.color = t.dataset.v;
      if (g === 'tsize') S.tsize = +t.dataset.v;
      if (g === 'tfee') S.tfee = +t.dataset.v;
      if (g === 'ttc') S.ttc = t.dataset.v;
      if (g) updSum();
    }
  });

  function checkUser() {
    const inp = $('#ob-user'), msg = $('#ob-user-msg');
    if (!inp || !msg) return true;
    const v = inp.value.trim().replace(/^@/, '').toLowerCase();
    let ok = false, txt, st = '';
    if (!v) txt = '3 to 20 letters, numbers or _';
    else if (v.length < 3) txt = 'Use at least 3 characters';
    else if (!/^[a-z0-9_]+$/.test(v)) txt = 'Use letters, numbers and _ only';
    else if (/^guest/.test(v)) txt = 'Pick a name that is yours';
    else if (!LIVE_SITE || v === saved.user) { ok = true; txt = v === saved.user ? 'This is your username' : '@' + v + ' is available'; }
    else if (NAMECHK.user === v && NAMECHK.ok !== null) { ok = NAMECHK.ok; txt = ok ? '@' + v + ' is available' : '@' + v + ' is taken. Try another.'; }
    else {
      txt = 'Checking @' + v + '…'; st = 'wait'; ok = 'maybe';
      if (NAMECHK.user !== v) { NAMECHK.user = v; NAMECHK.ok = null; NAMECHK.sent = 0; clearTimeout(NAMECHK.t); NAMECHK.t = setTimeout(nameAsk, 250); }
    }
    msg.textContent = txt;
    msg.className = 'note ' + (ok === true ? 'ok' : v && !st ? 'err' : '');
    const s = $('#ob-st'); if (s) { s.className = 'ob-st ' + (st || (ok ? 'ok' : v ? 'bad' : '')); s.innerHTML = st ? '<span class="spin"></span>' : ok ? I.check : ''; }
    const go1 = $('#ob-go'); if (go1 && !S.pendingName) go1.disabled = !ok;
    obPrev();
    return ok ? v : false;
  }
  /** Ask the server whether the typed name is free; asked again if no answer comes. */
  function nameAsk() {
    if (!NAMECHK.user || NAMECHK.ok !== null) return;
    if (NET.ok) { NAMECHK.sent = Date.now(); try { NET.ws.send(JSON.stringify({ t: 'name-check', user: NAMECHK.user })); } catch (e) {} }
    clearTimeout(NAMECHK.t); NAMECHK.t = setTimeout(nameAsk, 2000);
  }
  function sendProfile() {
    if (!S.pendingName) return;
    if (NET.ok) { try { NET.ws.send(JSON.stringify({ t: 'profile', user: S.pendingName, country: ME.country, avatar: ME.avatar })); } catch (e) {} }
    setTimeout(() => { if (S.pendingName) sendProfile(); }, 3000);
  }
  /** The live "how other players see you" card on the profile screen. */
  function obPrev() {
    const el = $('#ob-prev'); if (!el) return;
    const v = (($('#ob-user') || {}).value || '').trim().replace(/^@/, '').toLowerCase() || 'yourname';
    el.innerHTML = `<span class="ch-av">${av({ ...ME, user: v }, 'sm')}<i class="isl-dot"></i></span><span class="ob-prev-t"><b>@${esc(v)} ${flag(ME.country)}</b><small>${esc(regionName(ME.country))} · ${recTxt(ME.rec)}</small></span><span class="ob-prev-dm">${I.chat}</span>`;
  }
  /** A Google account's profile: what the server has, else what this device saved for that account. */
  function acctProfile(acct, server, fallback) {
    if (server && server.user && !/^guest/.test(server.user)) return server;
    try { const p = JSON.parse(store.get('ca.prof.' + acct) || 'null'); if (p && p.user && !/^guest/.test(p.user)) return p; } catch (e) {}
    return fallback && fallback.user && !/^guest/.test(fallback.user) ? fallback : null;
  }
  function finishProfile(u) {
    S.pendingName = null; clearTimeout(S.pendingT);
    ME.user = u;
    const first = !saved.user;
    saved = { user: ME.user, country: ME.country, avatar: ME.avatar };
    store.set('ca.profile', JSON.stringify(saved)); store.set('ca.prof.' + NET.pid, JSON.stringify(saved));
    S.wallet = true; store.set('ca.wallet', '1');
    toast(first ? 'Welcome to the Arena, @' + u : 'Profile saved', 'ok');
    return afterSignIn() || go('lobby');
  }
  document.addEventListener('input', (e) => {
    if (e.target.id === 'ob-user') checkUser();
    if (e.target.id === 'cp-q') $('#cp-list').innerHTML = countryList(e.target.value);
    if (e.target.id === 'stake-in') {
      const n = parseFloat(e.target.value.replace(/,/g, ''));
      if (n > 0) setStake(Math.min(100000, Math.round(n * 100) / 100), 'input');
    }
    if (e.target.id === 'stake-range') setStake(+e.target.value, 'range');
    if (e.target.id === 'post-chat') S.postChat = e.target.checked;
    if (e.target.id === 't-name') S.tname = e.target.value;
  });
  document.addEventListener('change', (e) => {
    if (e.target.id !== 'av-file' || !e.target.files[0]) return;
    // Crop to a 256px square so the photo stays small enough to save.
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = 256;
      const k = Math.min(img.width, img.height);
      c.getContext('2d').drawImage(img, (img.width - k) / 2, (img.height - k) / 2, k, k, 0, 0, 256, 256);
      ME.avatar = c.toDataURL('image/jpeg', 0.86);
      $('#ob-av').src = ME.avatar; obPrev();
      document.querySelectorAll('.av-pick').forEach((b) => b.classList.remove('on'));
      URL.revokeObjectURL(img.src);
      toast('Photo added as your avatar');
    };
    img.src = URL.createObjectURL(e.target.files[0]);
  });

  /** A stand-in for Privy's own sign-in window. The real app uses the Privy SDK here. */
  function privyModal() {
    const ov = document.createElement('div');
    ov.className = 'modal-bg privy-bg';
    ov.dataset.act = 'privy-close';
    ov.innerHTML = `<section class="modal privy" data-stop>
      <button class="x" data-act="privy-close" aria-label="Close">×</button>
      <div class="privy-body">
        <img class="privy-logo" src="img/logo-mark.png" alt="">
        <h3>Log in or sign up</h3>
        <label class="privy-in"><span class="pi-ic">${I.mail}</span><input type="email" placeholder="your@email.com" value="alex@gmail.com"><button type="button" data-act="privy-go">Submit</button></label>
      </div>
      <p class="privy-foot">Protected by <b>privy</b></p>
    </section>`;
    document.body.appendChild(ov);
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && CHAT.open) chatOpen(false);
    if (e.key === 'Escape' && $('#intro')) closeIntro();
  });

  const later = (ms, fn) => { const t = setTimeout(fn, ms); cleanup.push(() => clearTimeout(t)); };

  function act(a, el) {
    if (chatAct(a, el)) return;
    if (a === 'intro') return openIntro();
    if (a === 't-form') { S.tform = !S.tform; return render(); }
    if (a === 't-create') {
      if (!S.wallet) return go('signin');
      el.disabled = true; el.innerHTML = '<span class="spin"></span> Creating…';
      return netSend({ t: 't-create', name: S.tname || '', size: S.tsize || 4, fee: S.tfee ?? 10, token: S.token, tc: S.ttc || '3+2' });
    }
    if (a === 't-join') {
      if (!S.wallet) return go('signin');
      el.disabled = true; el.innerHTML = '<span class="spin"></span> Registering…';
      return netSend({ t: 't-join', id: el.dataset.id });
    }
    if (a === 't-leave') return netSend({ t: 't-leave', id: el.dataset.id });
    if (a === 't-play') { S.matchId = el.dataset.id; sstore.set('ca.match', el.dataset.id); S.practice = false; if (NET.match && NET.match.id === el.dataset.id) return go('live'); return netSend({ t: 'watch', id: el.dataset.id }); }
    if (a === 'post-invite') return postChallenge();
    if (a === 'share') { navigator.share({ title: 'Chess Arena', text: `Play me for ${fmt$(G().stake)} ${G().token} on Chess Arena`, url: el.dataset.link }).catch(() => {}); return; }
    if (a === 'go-active') { const m = myActiveMatch(); if (!m) return; S.matchId = m.id; S.practice = false; return go(m.status === 'live' ? 'live' : m.status === 'ready' ? 'escrow' : 'waiting'); }
    if (a === 'rematch-no') return netSend({ t: 'rematch-no', id: NET.match && NET.match.id });
    if ((a === 'gen' || a === 'join') && busyBlock()) return;
    if (a === 'gen' && NET.ok) {
      el.disabled = true; el.innerHTML = '<span class="spin"></span> Creating…';
      S.postNext = S.postChat !== false;
      netSend({ t: 'create', stake: S.stake, token: S.token, tc: S.tc, color: S.color === 'r' ? 'random' : S.color || 'w' });
      return;
    }
    if (a === 'gen' && LIVE_SITE) return waitServer(el);
    if (a === 'gen') {
      const id = 'CA-' + Math.random().toString(36).slice(2, 8).toUpperCase().replace(/[^A-Z0-9]/g, 'X');
      $('#gen-out').innerHTML = `<div class="idbox" style="margin-top:14px"><div><small>Your match ID</small><b>${id}</b></div><span class="sp"></span><button class="btn ghost sm" data-copy="${id}">${I.copy}</button><button class="btn pri sm" data-go="waiting">Open room</button></div>`;
      return;
    }
    if (a === 'deposit' && G().online && G().m.onchain && CH()) {
      const sg = signer();
      if (!sg) { toast('Sign in first: your wallet signs the deposit'); sstore.set('ca.after', location.hash); return go('signin'); }
      S.signing = true;
      el.innerHTML = '<span class="spin"></span> Preparing…';
      netSend({ t: 'deposit', id: NET.match.id, address: sg.address });
      return;
    }
    if (a === 'faucet') {
      if (!CH()) return toast('Test USDT is only on the testnet arena');
      const addr = (signer() || {}).address || ME.address;
      if (!addr) { if (!S.wallet) { sstore.set('ca.after', location.hash); return go('signin'); } return toast('Your wallet is still being created. Try again in a moment.'); }
      el.disabled = true; el.innerHTML = '<span class="spin"></span> Minting test USDT…';
      S.fauceting = true;
      netSend({ t: 'faucet', address: addr });
      return;
    }
    if (a === 'quick') {
      if (LIVE_SITE && !S.wallet) { sstore.set('ca.after', 'quick'); return go('signin'); }
      if (!NET.ok) { if (LIVE_SITE) return waitServer(el); S.practice = true; return go('live'); }
      S.practice = false;
      el.disabled = true; el.innerHTML = '<span class="spin"></span> Finding an opponent…';
      netSend({ t: 'quick', stake: S.quickStake || 10, tc: '3+2' });
      return;
    }
    if (a === 'deposit' && G().online) {
      // Send straight away: a state update from the other player re-renders this
      // screen, which would cancel any delayed send.
      el.disabled = true;
      el.innerHTML = '<span class="spin"></span> Confirming…';
      netSend({ t: 'deposit', id: NET.match.id });
      return;
    }
    if (a === 'deposit') {
      el.disabled = true;
      const steps = [...document.querySelectorAll('#my-steps li')];
      el.innerHTML = '<span class="spin"></span> Approve in your Privy wallet…';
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
        const tr = el.closest('.s2'); if (tr) { tr.classList.add('ok'); tr.querySelector('.s2-knob').innerHTML = I.check; }
        $('#my-st').className = 'badge ok'; $('#my-st').textContent = 'Confirmed';
        $('#my-tx').textContent = 'tx 0x51c2…8ad0 · block 4,812,021';
        $('#op-st').className = 'badge live'; $('#op-st').textContent = 'Confirming';
        $('#op-note').textContent = 'Their deposit is confirming…';
      });
      later(4800, () => {
        $('#op-st').className = 'badge ok'; $('#op-st').textContent = 'Confirmed';
        $('#op-note').textContent = 'Both stakes are locked. The pot is ' + fmt$(S.stake * 2) + ' USDT.';
        $('#start-btn').disabled = false;
        toast('Both deposits confirmed. Ready to play.');
      });
      return;
    }
    if (a === 'privy') {
      if (!PRIVY_ON) return guestSignIn(el);
      if (!LIVE_SITE) return privyModal();
      S.loggingIn = true; S.loginOpened = false;
      const P = window.CAPrivy;
      if (P && P.ready) { S.loginOpened = true; return P.authenticated ? onPrivy() : P.login(); }
      if (S.loginFailed) return location.reload(); // it did not load last time: start fresh
      el.disabled = true; el.innerHTML = '<span class="spin"></span> Loading sign-in…';
      clearTimeout(S.loginTimer); S.loginTimer = setTimeout(loginTimedOut, 20000);
      return;
    }
    if (a === 'privy-close') { const m = $('.privy-bg'); if (m) m.remove(); return; }
    if (a === 'privy-go') {
      const body = $('.privy-body');
      body.innerHTML = `<img class="privy-logo" src="img/logo-mark.png" alt=""><h3>Enter confirmation code</h3><p class="privy-sub">We sent a code to alex@gmail.com</p><div class="otp">${'482913'.split('').map((d) => `<span>${d}</span>`).join('')}</div>`;
      setTimeout(() => { if (!$('.privy-body')) return; $('.privy-body').innerHTML = '<div class="privy-wait"><span class="spin"></span><h3>Creating your wallet…</h3><p class="privy-sub">A secure wallet on X Layer, made for you by Privy</p></div>'; }, 1300);
      setTimeout(() => {
        const m = $('.privy-bg'); if (m) m.remove();
        S.wallet = true; store.set('ca.wallet', '1');
        toast('Signed in with Privy');
        go(saved.user ? 'lobby' : 'onboarding');
      }, 2700);
      return;
    }
    if (a === 'cp') { const pop = $('.cp-pop'); pop.hidden = !pop.hidden; if (!pop.hidden) $('#cp-q').focus(); return; }
    if (a === 'shuffle') {
      avSeeds = avSeeds.map(() => Math.random().toString(36).slice(2, 9));
      $('#av-grid').innerHTML = avGrid();
      return;
    }
    if (a === 'finish') {
      const u = checkUser();
      if (!u) return toast('Pick a username that works first');
      if (!LIVE_SITE) return finishProfile(u);
      S.pendingName = u; el.disabled = true; el.innerHTML = '<span class="spin"></span> Saving…';
      sendProfile();
      clearTimeout(S.pendingT); S.pendingT = setTimeout(() => { if (S.pendingName === u) { S.pendingName = null; render(); toast('Could not reach the arena. Check your connection and try again.'); } }, 20000);
      return;
    }
    if (a === 'join') {
      if (LIVE_SITE && !S.wallet) { sstore.set('ca.after', location.hash); return go('signin'); }
      if (!NET.ok && LIVE_SITE) return waitServer(el);
      if (!NET.ok) { S.stake = MATCHES[0].stake; return go('opponent'); }
      const id = (($('#join-id') || {}).value || '').toUpperCase().trim();
      if (!/^CA-[A-Z0-9]{6}$/.test(id)) { const e = $('#join-err'); if (e) e.textContent = 'Match IDs look like CA-7F3K9Q'; return; }
      S.matchId = id; sstore.set('ca.match', id); S.practice = false;
      return netSend({ t: 'join', id });
    }
    if (a === 'find') {
      const id = (($('#lobby-id') || {}).value || '').toUpperCase().trim();
      return go(id ? 'join/' + id : 'join');
    }
    if (a === 'practice') { S.practice = true; return go('live'); }
    if (a === 'export-key') {
      const P = window.CAPrivy;
      if (!P || !P.exportWallet) return toast('Export works for wallets made by Privy');
      // Privy shows the key in its own secure window; Chess Arena never sees it.
      Promise.resolve(P.exportWallet()).catch((e) => toast('Export was cancelled', 'info', String((e && e.message) || '').slice(0, 80)));
      return;
    }
    if (a === 'cancel') return netSend({ t: 'cancel', id: NET.match && NET.match.id });
    if (a === 'rematch' || a === 'rematch-no') { const n = NET.match && document.getElementById('rm-' + NET.match.id); if (n) n.remove(); }
    if (a === 'rematch') return netSend({ t: 'rematch', id: NET.match && NET.match.id });
    if (a === 'draw-accept' || a === 'draw-decline') return netSend({ t: a, id: NET.match && NET.match.id });
    if (a === 'signout') {
      if (window.CAPrivy && window.CAPrivy.authenticated) window.CAPrivy.logout();
      S.wallet = false; store.set('ca.wallet', '0');
      saved = { ...saved, user: '' }; store.set('ca.profile', JSON.stringify(saved)); ME.user = guest; ME.avatar = ''; ME.hist = []; ME.rec = { w: 0, l: 0, d: 0 };
      toast('Signed out'); return go('signin');
    }
    if (a === 'resign') {
      if (el.dataset.sure !== '1') { el.dataset.sure = '1'; el.innerHTML = 'Tap again to resign'; later(3000, () => { el.dataset.sure = ''; el.innerHTML = I.flag + ' Resign'; }); return; }
      if (L && L.online) return netSend({ t: 'resign', id: NET.match.id });
      return finish('opp', 'Resignation');
    }
    if (a === 'draw' && L && L.online) { netSend({ t: 'draw-offer', id: NET.match.id }); return toast('Draw offer sent', 'info', 'Waiting for your opponent to answer'); }
    if (a === 'draw') {
      toast('Draw offer sent to ' + '@' + OPP.user);
      later(1800, () => toast('@' + OPP.user + ' declined the draw'));
      return;
    }
    if (a === 'explorer') return toast('Opens the transaction on the X Layer explorer');

  }

  // ---------------- game server connection ----------------
  // The server is the referee: it holds the game, checks moves and runs the clocks.
  // Each browser tab is one player (its id lives in sessionStorage, so a refresh keeps your seat).
  const sstore = {
    get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} },
  };
  const NET = { tours: [], uid: '', ws: null, ok: false, pid: store.get('ca.pid') || sstore.get('ca.pid'), match: null, lobby: [], online: 0, offset: 0 };
  if (!NET.pid) NET.pid = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, '0')).join('');
  store.set('ca.pid', NET.pid); sstore.set('ca.pid', NET.pid);
  S.matchId = sstore.get('ca.match') || '';
  /** True on the hosted site (with a game server). Simulated matches exist only when the files are opened directly. */
  const LIVE_SITE = location.protocol !== 'file:';
  // The free server sleeps when idle and takes up to a minute to wake. Keep the tap and replay it once connected.
  function waitServer(el) {
    const b = el && el.closest && el.closest('[data-act],[data-join]');
    S.pendingTap = b ? { act: b.dataset.act, join: b.dataset.join, id: (($('#join-id') || {}).value || ''), lid: (($('#lobby-id') || {}).value || '') } : null;
    toast('Waking up the game server…', 'warn', S.pendingTap ? 'This can take up to a minute after a quiet spell. Your tap goes through automatically.' : 'This can take up to a minute after a quiet spell.', { id: 'nt-wake', life: 90000 });
    if (b && b.tagName === 'BUTTON') { b.disabled = true; b.innerHTML = '<span class="spin"></span> Waking the server…'; }
    if (!NET.ws || NET.ws.readyState > 1) netConnect();
  }
  function replayTap() {
    const w = document.getElementById('nt-wake'); if (w) w.remove();
    const p = S.pendingTap; S.pendingTap = null; if (!p) return;
    toast('Connected', 'ok');
    setTimeout(() => {
      if ($('#join-id') && p.id) $('#join-id').value = p.id;
      if ($('#lobby-id') && p.lid) $('#lobby-id').value = p.lid;
      const sel = p.join ? `[data-join="${p.join}"]` : `[data-act="${p.act}"]`;
      const el = $(sel); if (el) { el.disabled = false; el.click(); }
    }, 60);
  }
  /** Send to the game server. During a short drop, the action waits and goes out as soon as the connection is back. */
  const netSend = (msg) => {
    if (NET.ok) return NET.ws.send(JSON.stringify(msg));
    NET.queue = (NET.queue || []).filter((x) => x.t !== msg.t || x.id !== msg.id).concat(msg).slice(-10);
    toast('Reconnecting…', 'info', 'Your action goes through as soon as the connection is back.', { id: 'net-q', life: 2600 });
    netConnect();
  };

  function netConnect() {
    if (location.protocol === 'file:') return;
    if (NET.ws && NET.ws.readyState <= 1) return; // already connecting or connected
    let ws;
    try { ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws'); } catch (e) { return; }
    NET.ws = ws;
    ws.onopen = () => {
      NET.ok = true;
      ws.send(JSON.stringify({ t: 'hello', pid: NET.pid, user: saved.user ? ME.user : 'guest', country: ME.country, avatar: ME.avatar }));
      if (S.matchId) ws.send(JSON.stringify({ t: 'watch', id: S.matchId }));
      privyServerAuth();
      tapeHello();
      netBadge();
      if (['live', 'lobby', 'create', 'join', 'waiting'].includes(current())) render();
      replayTap();
      const q = NET.queue || []; NET.queue = [];
      q.forEach((x) => { try { ws.send(JSON.stringify(x)); } catch (e) {} });
    };
    ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch (err) { return; } onNet(m); };
    ws.onclose = () => { NET.ok = false; netBadge(); const fast = NET.switching; NET.switching = false; setTimeout(netConnect, fast ? 50 : 1200); };
  }
  // Phones pause pages in the background: reconnect the moment the page is back, or the network returns.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !NET.ok) netConnect(); });
  addEventListener('online', () => { if (!NET.ok) netConnect(); });
  function netBadge() {
    document.querySelectorAll('.net').forEach((el) => { el.classList.toggle('srv-off', !NET.ok); el.title = NET.ok ? 'Connected to the game server' : 'Game server offline'; });
  }
  /** The server was updated while this tab was open: load the new app (but never in the middle of a game). */
  function newVersion() {
    const inGame = NET.match && NET.match.status === 'live' && NET.match.you;
    if (!inGame) return location.reload();
    toast('Chess Arena was updated', 'info', 'Reload after your game to get the new version.', { life: 30000, actions: '<button class="btn pri sm" onclick="location.reload()">Reload</button>' });
  }
  function onNet(m) {
    if (m.t === 'state') { NET.offset = m.now - Date.now(); return applyState(m.match); }
    if (m.t === 'rec') { ME.rec = m.rec || ME.rec; if (m.hist) { ME.hist = m.hist; if (current() === 'security') render(); } return; }
    if (m.t === 'found') { foundIn(m); return; }
    if (m.t === 'blob-ok') { const w = IMG.wait[m.rid]; if (w) { delete IMG.wait[m.rid]; w.ok(m.id); } return; }
    if (m.t === 'peer' && m.peer && m.peer.uid) { CHAT.peers[m.peer.uid] = { ...(CHAT.peers[m.peer.uid] || {}), ...m.peer }; if (m.peer.tr) tapePeer(m.peer); CHAT.rev++; renderChat(); if (current() === 'lobby') render(); return; }
    if (m.t === 'name') { if (m.user === NAMECHK.user) { NAMECHK.ok = !!m.ok; checkUser(); } return; }
    if (m.t === 'profile-ok') { if (S.pendingName && m.user === S.pendingName) finishProfile(m.user); return; }
    if (m.t === 'hello-ok') {
      if (m.rec) ME.rec = m.rec;
      if (m.hist) { ME.hist = m.hist; if (current() === 'security') setTimeout(render, 0); }
      if (m.user === 'guest' && saved.user && LIVE_SITE) {
        // Another player owns this name on the server now: pick a new one.
        toast('@' + saved.user + ' belongs to another player. Pick a new username.');
        saved = { ...saved, user: '' }; store.set('ca.profile', JSON.stringify(saved));
        if (S.wallet) setTimeout(() => go('onboarding'), 50);
      }
      if (current() === 'onboarding') { if (NAMECHK.ok === null) { NAMECHK.user = ''; setTimeout(checkUser, 50); } }
      if (m.ver) { if (NET.ver && NET.ver !== m.ver) return newVersion(); NET.ver = m.ver; }
      if (normQ(CHAT.q)) { CHAT.foundQ = null; setTimeout(() => findPlayers(CHAT.q), 300); } // a search typed while connecting
      NET.uid = m.uid; const had = !!CH(); NET.chain = m.chain || null;
      fetchBalance();
      if (CH() && !had && ['lobby', 'create', 'join', 'escrow', 'security', 'settings'].includes(current())) render();
      return;
    }
    if (m.t === 'balance') { if (ME.address && m.address.toLowerCase() === ME.address.toLowerCase()) setBal(m.amount); return; }
    if (m.t === 'faucet-ok') { S.fauceting = false; toast(S.autoFaucet ? `Welcome! ${m.amount} test USDT added to your wallet` : `+${m.amount} test USDT in your wallet`, 'ok'); S.autoFaucet = false; return; }
    if (m.t === 'deposit-ok') { toast('Your stake is locked in the escrow', 'ok'); fetchBalance(); return; }
    if (m.t === 'deposit-sign') {
      const sg = signer();
      if (!sg) { S.signing = false; return render(); }
      S.signing = true;
      const t1 = $('.s2-txt'); if (t1 && current() === 'escrow') t1.innerHTML = '<span class="spin"></span> Confirm in your wallet (free, no gas)…';
      Promise.race([Promise.resolve().then(() => sg.sign(m.typedData)), new Promise((_, no) => setTimeout(() => no(new Error('Signing took too long. Tap Deposit to try again.')), 45000))]).then((sig) => {
        netSend({ t: 'deposit', id: m.id, address: sg.address, sig });
      }).catch((e) => {
        S.signing = false;
        const msg = String((e && (e.message || e.shortMessage)) || e);
        toast(/reject|denied|cancel|closed/i.test(msg) ? 'You cancelled the signature' : 'Could not sign: ' + msg.slice(0, 90));
        if (current() === 'escrow') render();
      });
      return;
    }
    if (m.t === 'auth-ok') {
      // Each Google account has its own profile: from the server, else saved on this device, else set one up.
      const acct = m.switchTo || NET.pid;
      let p = acctProfile(acct, m.profile, m.switchTo ? null : saved);
      if (p) {
        let loc = null; try { loc = JSON.parse(store.get('ca.prof.' + acct) || 'null'); } catch (e) {}
        const keep = [loc && loc.avatar, saved.avatar].find((a) => a && a.startsWith('data:'));
        if ((!p.avatar || p.avatar.startsWith('/av/')) && keep) p = { ...p, avatar: keep };
        ME.user = p.user; ME.country = p.country || ME.country; ME.avatar = p.avatar || '';
        saved = { user: ME.user, country: ME.country, avatar: ME.avatar }; store.set('ca.profile', JSON.stringify(saved)); store.set('ca.prof.' + acct, JSON.stringify(saved));
        if (['onboarding', 'signin'].includes(current()) && !S.pendingName) { if (!afterSignIn()) go('lobby'); }
      } else {
        saved = { ...saved, user: '' }; store.set('ca.profile', JSON.stringify(saved)); ME.avatar = ''; ME.user = guest;
        if (S.wallet && current() !== 'onboarding') go('onboarding');
      }
      if (m.switchTo) {
        NET.pid = m.switchTo; store.set('ca.pid', m.switchTo); sstore.set('ca.pid', m.switchTo);
        S.matchId = ''; sstore.set('ca.match', ''); NET.match = null; CHAT.rooms = { arena: [] }; CHAT.unread = {};
        NET.switching = true; NET.ws.close();
        return;
      }
      NET.authed = true; return;
    }
    if (m.t === 'dm-history') { (m.threads || []).forEach((th) => { CHAT.peers[th.peer.uid] = { ...(CHAT.peers[th.peer.uid] || {}), ...th.peer }; if (th.peer.tr) tapePeer(th.peer); CHAT.rooms['dm:' + th.peer.uid] = mergeMsgs(CHAT.rooms['dm:' + th.peer.uid] || [], th.msgs); }); return renderChat(); }
    if (m.t === 'dm') { CHAT.peers[m.with] = { ...(CHAT.peers[m.with] || {}), ...m.peer }; if (m.peer && m.peer.tr) tapePeer(m.peer); return chatIncoming('dm:' + m.with, m.msg); }
    if (m.t === 'tr-dir') { (m.list || []).forEach(tapePeer); (m.readyBy || []).forEach((a) => TAPE.readyBy.add(a)); tapeAllow((m.list || []).map((p) => p.tr)); CHAT.rev++; return renderChat(); }
    if (m.t === 'tr-new') { tapePeer(m.peer); tapeAllow([m.peer && m.peer.tr]); return renderChat(); }
    if (m.t === 'tr-ready') { TAPE.readyBy.add(m.tr); CHAT.rev++; return renderChat(); }
    if (m.t === 'tournaments') { NET.tours = m.list || []; if (current() === 'tournaments' && !document.activeElement.closest('#tform')) render(); return; }
    if (m.t === 't-created') { S.tform = false; S.tname = ''; return go('tournaments/' + m.id); }
    if (m.t === 'chat-history') { CHAT.rooms[m.room] = m.msgs || []; return renderChat(); }
    if (m.t === 'chat') return chatIncoming(m.room, m.msg);
    if (m.t === 'lobby') {
      NET.lobby = m.matches; NET.online = m.online; CHAT.people = m.people || [];
      document.querySelectorAll('.top-on').forEach((x) => { x.querySelector('b').textContent = m.online; x.querySelector('.isl-dot').classList.remove('off'); });
      { const fresh = CHAT.people.filter((p) => p.tr && p.uid !== NET.uid && !TAPE.byTr.has(p.tr)); fresh.forEach(tapePeer); if (fresh.length) tapeAllow(fresh.map((p) => p.tr)); }
      Object.values(CHAT.peers).forEach((p) => { p.online = CHAT.people.some((x) => x.uid === p.uid); });
      chatRefresh();
      { const st = CHAT.el && CHAT.el.querySelector('.cx-dmh .cx-st'); const pr = CHAT.dm && CHAT.peers[CHAT.dm]; if (st && pr) { st.classList.toggle('on', !!pr.online); st.textContent = pr.online ? 'online' : 'offline'; } }
      renderPeople();
      const card = $('#mcard'); if (card) card.outerHTML = matchesCard();
      const ho = $('#hm-on'); if (ho) ho.innerHTML = homeOnline();
      return;
    }
    if (m.t === 'created') {
      S.matchId = m.id; sstore.set('ca.match', m.id); S.practice = false;
      if (S.postNext) { S.postNext = false; NET.ws.send(JSON.stringify({ t: 'chat-invite', id: m.id })); toast('Challenge posted to the group chat'); }
      if (S.dmInvite) { const d = S.dmInvite; S.dmInvite = null; dmSend(d.uid, { k: 'invite', oid: d.oid, mid: m.id, stake: d.stake, tc: d.tc }); toast('Match opened', 'ok', 'Your opponent got a Join button in your private chat.'); }
      return;
    }
    if (m.t === 'error') {
      if (m.for === 'watch') { S.matchId = ''; sstore.set('ca.match', ''); return; }
      if (m.for === 'blob') { const w = IMG.wait[m.rid]; if (w) { delete IMG.wait[m.rid]; w.no(new Error(m.msg)); } return; }
      if (m.busy) { const b = $('[data-act="gen"]'); if (b) { b.disabled = false; render(); } toast(m.msg, 'info', 'One match at a time.', { actions: '<button class="btn pri sm" data-act="go-active">Go to it</button>' }); return; }
      if (m.for === 'name') { S.pendingName = null; NAMECHK.user = m.user; NAMECHK.ok = false; const b = $('#ob-go'); if (b) b.innerHTML = saved.user ? 'Save profile' : 'Create my profile'; checkUser(); }
      if (m.for === 'deposit') { S.signing = false; if (current() === 'escrow') render(); }
      if (m.for === 'faucet') { S.fauceting = false; if (S.autoFaucet) { S.autoFaucet = false; if ((S.afTries = (S.afTries || 0) + 1) <= 3) { store.set('ca.af.' + (ME.address || '').toLowerCase(), ''); setTimeout(fetchBalance, 8000); } return; } if (['escrow', 'lobby', 'create', 'join', 'security'].includes(current())) render(); }
      if (m.for === 'create') { const q = $('[data-act="quick"]'); if (q) { q.disabled = false; render(); } }
      const box = $('#join-err'); if (box && m.for === 'join') box.textContent = m.msg;
      if (m.for !== 'move' || m.msg !== 'Illegal move') toast(m.msg);
    }
  }
  /** Put the result of a finished match into the private chat with that opponent. */
  function resultToChat(m) {
    const opp = G().opp; if (!opp || !opp.uid || m.tid) return;
    const r = m.result || {}, out = !r.winner ? 'd' : r.winner === m.you ? 'w' : 'l';
    const room = 'dm:' + opp.uid;
    CHAT.peers[opp.uid] = { ...(CHAT.peers[opp.uid] || {}), uid: opp.uid, user: opp.user, country: opp.country, avatar: opp.avatar || '' };
    chatIncoming(room, { id: 'res-' + m.id, from: NET.uid, user: ME.user, at: Date.now(), kind: 'result', text: '', data: { out, amt: m.stake * 2 - fee(m.stake), stake: m.stake, token: m.token, reason: r.reason || '', mid: m.id, opp: opp.user } });
    e2eSave();
  }
  const ACTIVE = ['waiting', 'ready', 'live'];
  /** The match you are in right now, if any. */
  function myActiveMatch() { const m = NET.match; return m && m.you && !m.tid && ['waiting', 'ready', 'live'].includes(m.status) ? m : null; }
  /** One match at a time: say so and offer a way back to the current one. */
  function busyBlock(target) {
    const m = myActiveMatch(); if (!m || (target && target === m.id)) return false;
    toast(`You're already in match ${m.id}`, 'info', m.status === 'live' ? 'Finish that game first.' : 'Finish or cancel it first.', { actions: '<button class="btn pri sm" data-act="go-active">Go to it</button>' });
    return true;
  }
  function applyState(m) {
    const cur = NET.match;
    // Rematch: tell the other player wherever they are, with Accept and Decline.
    if (cur && cur.id === m.id && m.you && m.status === 'over') {
      if (m.rematch && m.rematch !== m.you && cur.rematch !== m.rematch) {
        const o = m.players[m.rematch] || {};
        toast(`@${o.user || 'Your opponent'} wants a rematch`, 'info', `${fmt$(m.stake)} ${m.token} each · ${m.tc} · colours swap`, { id: 'rm-' + m.id, life: 30000, actions: '<button class="btn pri sm" data-act="rematch">Accept</button><button class="btn ghost sm" data-act="rematch-no">Decline</button>' });
      }
      if (m.rematchNo && m.rematchNo !== m.you && cur.rematchNo !== m.rematchNo) toast('Rematch declined', 'info', 'They said no this time.');
    }
    // Which match is "ours": the one we chose, or any active one over a finished one.
    if (cur && cur.id !== m.id) {
      const chosen = m.id === S.matchId;
      const better = !ACTIVE.includes(cur.status) && ACTIVE.includes(m.status);
      if (!chosen && !better) return;
    }
    const prevStatus = cur && cur.id === m.id ? cur.status : null;
    const prevSettle = cur && cur.id === m.id && cur.result && cur.result.settle ? cur.result.settle.status : null;
    // Draw offers: tell each side what happened.
    if (cur && cur.id === m.id && m.you && cur.drawOffer !== m.drawOffer) {
      const oppU = '@' + (((m.players[m.you === 'w' ? 'b' : 'w']) || {}).user || 'opponent');
      if (!m.drawOffer || m.drawOffer === m.you) { const o = document.getElementById('nt-draw'); if (o) o.remove(); }
      if (m.drawOffer && m.drawOffer !== m.you) toast(oppU + ' offers a draw', 'draw', (m.tid ? 'In a tournament a draw sends Black through.' : 'A draw refunds both stakes.') + ' Or decline and play on.', { id: 'nt-draw', life: 20000, actions: '<button class="btn pri sm" data-act="draw-accept">Accept draw</button><button class="btn ghost sm" data-act="draw-decline">Decline</button>' });
      else if (!m.drawOffer && cur.drawOffer === m.you && m.status === 'live') {
        const moved = (m.history || []).length > (cur.history || []).length;
        toast(oppU + (moved ? ' played on' : ' declined your draw offer'), 'warn', moved ? 'Your draw offer lapsed. The game continues.' : 'The game continues.');
      }
    }
    NET.match = m;
    const ns = m.result && m.result.settle ? m.result.settle.status : null;
    if (ns && ns !== prevSettle && prevSettle === 'pending') {
      if (ns === 'done') { toast(!m.result.winner ? 'Stakes refunded on X Layer' : m.result.winner === m.you ? 'Paid out on X Layer!' : 'Settled on X Layer', m.result.winner === m.you ? 'win' : 'ok'); fetchBalance(); }
      else if (ns === 'failed') toast('The payout did not go through yet. The referee signature is kept, so it can be settled again.', 'warn');
    }
    if (m.you && !CHAT.rooms[m.id] && NET.ok) { CHAT.rooms[m.id] = []; NET.ws.send(JSON.stringify({ t: 'chat-sync', room: m.id })); }
    S.matchId = m.id; sstore.set('ca.match', m.id);
    const id = current();
    if (m.status !== prevStatus) {
      S.practice = false;
      if (m.status === 'cancelled') {
        const rf = m.refund, mineRf = rf && rf.to === m.you, key = m.id + ':' + (rf ? rf.status : '');
        S.seenCancel = S.seenCancel || {};
        if (!S.seenCancel[key]) {
          S.seenCancel[key] = 1;
          if (!rf) toast(m.why ? 'Match called off' : 'The match was cancelled', 'info', m.why || '');
          else if (mineRf && rf.status === 'pending') toast('Match cancelled · sending your stake back…');
          else if (mineRf && rf.status === 'done') { toast('Your stake is back in your wallet', 'ok'); fetchBalance(); }
          else if (mineRf && rf.status === 'failed') toast('Refund failed. You can reclaim it from the escrow after a day.', 'warn');
          else if (rf.status === 'pending') toast('The match was cancelled');
        }
        NET.match = null; S.matchId = ''; sstore.set('ca.match', ''); if (['waiting', 'opponent', 'escrow'].includes(id)) go('lobby'); return;
      }
      if (m.status === 'waiting') return go('waiting');
      if (m.status === 'ready') { if (prevStatus === 'waiting' || prevStatus === null) toast(`@${(G().opp || {}).user || 'opponent'} joined`); return id === 'escrow' ? render() : go('opponent'); }
      if (m.status === 'live') { if (m.tid && !prevStatus) toast('Your tournament game is starting!', 'win'); else if (prevStatus) toast('Both stakes are in. Game on!'); return id === 'live' ? render() : go('live'); }
      if (m.status === 'over') {
        if (prevStatus === 'live') {
          const r = m.result, net = m.stake * 2 - fee(m.stake);
          if (m.tid) {
            const thru = r.winner ? r.winner === m.you : m.you === 'b';
            celebrate(thru ? 'win' : 'lose', (thru ? 'Through to the next round' : 'Knocked out') + ' · ' + r.reason);
            toast(thru ? 'You go through!' : 'Knocked out of ' + (m.tname || 'the tournament'), thru ? 'win' : 'lose');
          } else if (!r.winner) { celebrate('draw', 'Stakes refunded · ' + r.reason); toast('Draw · ' + r.reason, 'info'); }
          else if (r.winner === m.you) { celebrate('win', `+${fmt$(net)} ${m.token} · ${r.reason}`); toast('You won by ' + r.reason.toLowerCase(), 'win'); }
          else { celebrate('lose', `−${fmt$(m.stake)} ${m.token} · ${r.reason}`); toast('You lost by ' + r.reason.toLowerCase(), 'lose'); }
          resultToChat(m);
          if (id === 'live') { syncLive(m); later(1600, () => go('result')); return; }
        }
        if (id === 'result' || id === 'live') return id === 'live' ? syncLive(m) : render();
        return;
      }
    }
    if (S.practice) return; // playing the bot while the match waits: leave the board alone
    if (id === 'live') return syncLive(m);
    if (['waiting', 'opponent', 'escrow', 'result'].includes(id)) render();
  }

  /** The current match as the screens need it; demo data when there is no live match. */
  function G() {
    const m = NET.match;
    if (!m || S.practice || !m.you) {
      return { online: false, id: 'CA-5J8T2B', you: 'w', me: { ...ME, color: 'w' }, opp: { ...OPP, color: 'b' }, tc: S.tc, stake: S.stake, token: S.token };
    }
    const o = m.you === 'w' ? 'b' : 'w';
    const me = { ...(m.players[m.you] || ME), color: m.you };
    if (!m.players[m.you] || !m.players[m.you].avatar) me.avatar = ME.avatar;
    return { online: true, m, id: m.id, you: m.you, me, opp: m.players[o] ? { ...m.players[o], color: o } : null, tc: m.tc, stake: m.stake, token: m.token };
  }
  const short = (h) => (h ? h.slice(0, 8) + '…' + h.slice(-6) : '');
  function refereeLine() {
    const r = NET.match && NET.match.referee;
    if (!r) return 'Every move is checked by the MoveCheck circuit';
    const base = `${r.checks} move${r.checks === 1 ? '' : 's'} passed MoveCheck (${r.gates.toLocaleString()} gates)`;
    return r.onchain && r.cpu ? `${base} · ${r.chainOk || 0} confirmed by <a href="https://www.okx.com/web3/explorer/xlayer/address/${r.cpu}" target="_blank" rel="noopener">circuit #${r.id} on X Layer</a>` : base;
  }
  const colorName = (c) => (c === 'w' ? 'White' : 'Black');
  const connBadge = (p) => (p && p.connected === false ? '<span class="badge bad">Offline</span>' : '<span class="badge ok">Connected</span>');
  const inviteLink = (id) => location.origin + location.pathname + '#/join/' + id;

  // ---------------- live match ----------------
  let chessMod = null;
  function loadChess() {
    if (chessMod !== null) return Promise.resolve(chessMod);
    return import('https://cdn.jsdelivr.net/npm/chess.js@1.4.0/+esm').then((m) => (chessMod = m)).catch(() => (chessMod = false));
  }
  let L = null;
  const clockTxt = (ms) => {
    ms = Math.max(0, ms);
    if (ms < 10000) return '0:' + (ms / 1000).toFixed(1).padStart(4, '0');
    const s = Math.ceil(ms / 1000);
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  };

  function initLive() {
    const g = G();
    L = { online: g.online && ['live', 'over'].includes(NET.match.status), game: null, sel: null, moves: [], last: [], over: false, you: g.me.color, hist: [], verified: 0, clock: { w: 252000, b: 238000 }, turnAt: Date.now() };
    loadChess().then((mod) => {
      if (current() !== 'live' || !L) return;
      if (!mod || !mod.Chess) { $('#live-status').textContent = 'The chess rules failed to load. Check your connection.'; return; }
      L.game = new mod.Chess();
      if (L.online) return syncLive(NET.match, true);
      // Practice starts from the opening position, on the clock the player picked.
      const mins = parseInt(String(S.tc || '5+0'), 10) || 5;
      L.clock = { w: mins * 60000, b: mins * 60000 };
      L.last = []; L.verified = 0; L.turnAt = Date.now();
      drawLive();
    });
    const timer = setInterval(drawClocks, 200);
    cleanup.push(() => { clearInterval(timer); L = null; });
  }

  /** Bring the board in line with the server's view of the game. */
  function syncLive(m, first) {
    if (!L || !L.game) return;
    if (!L.online) { L.online = ['live', 'over'].includes(m.status); if (!L.online) return; first = true; }
    const prevLen = L.hist.length;
    L.game.load(m.fen);
    L.hist = m.history.slice();
    L.you = m.you || 'w';
    L.last = m.lastMove ? [m.lastMove.from, m.lastMove.to] : [];
    const mine = L.pending && m.lastMove && L.pending === m.lastMove.from + m.lastMove.to;
    if (!first && m.history.length > prevLen && m.lastMove && !mine) L.anim = m.lastMove;
    L.pending = null;
    L.verified = L.hist.length;
    const st = $('#tape-st'); if (st) st.innerHTML = `${I.check}<span>${refereeLine()}</span>`;
    L.over = m.status !== 'live';
    if (L.sel) {
      const p = L.game.get(L.sel);
      if (!p || p.color !== L.you || L.game.turn() !== L.you || L.over) { L.sel = null; L.moves = []; }
      else L.moves = L.game.moves({ square: L.sel, verbose: true });
    }
    drawLive();
  }

  function clockMs(c) {
    if (L.online && NET.match) {
      const k = NET.match.clock;
      let v = k[c];
      if (NET.match.status === 'live' && k.turn === c) v -= Math.max(0, Date.now() + NET.offset - k.at);
      return v;
    }
    let v = L.clock[c];
    if (!L.over && L.game && L.game.turn() === c) v -= Date.now() - L.turnAt;
    return v;
  }
  function drawClocks() {
    if (!L) return;
    const turn = L.game ? L.game.turn() : 'w';
    document.querySelectorAll('[data-clock]').forEach((el) => {
      const c = el.dataset.clock, ms = clockMs(c);
      el.textContent = clockTxt(ms);
      el.className = 'clock' + (turn === c && !L.over ? ' run' : '') + (ms < 20000 ? ' low' : '');
    });
    if (!L.online && !L.over && L.game && clockMs(turn) <= 0) finish(turn === 'w' ? 'opp' : 'you', 'Timeout');
  }

  function drawLive() {
    if (!L || !L.game) return;
    const g = L.game;
    const marks = { last: L.last, sel: L.sel, mv: [], cap: [] };
    L.moves.forEach((m) => (m.captured || m.flags.includes('e') ? marks.cap : marks.mv).push(m.to));
    if (g.inCheck()) g.board().forEach((row) => row.forEach((p) => { if (p && p.type === 'k' && p.color === g.turn()) marks.chk = p.square; }));
    $('#live-board').innerHTML = board(g.board(), { cls: 'play', flip: L.you === 'b', marks });
    if (L.anim) { slide(L.anim); L.anim = null; }
    $('#live-status').innerHTML = statusText();
    renderMoves(); drawClocks();
  }
  function statusText() {
    const g = L.game, m = L.online ? NET.match : null;
    const oppName = '@' + ((G().opp || OPP).user);
    if (m && m.status === 'over') {
      const r = m.result || {};
      return !r.winner ? `Game over · draw (${r.reason})` : `Game over · ${r.winner === L.you ? 'you win' : oppName + ' wins'} (${r.reason})`;
    }
    if (L.over) return 'Game over';
    if (m && m.drawOffer && m.drawOffer !== L.you) return `<span>${oppName} offers a draw</span><button class="btn pri sm" data-act="draw-accept">Accept</button><button class="btn ghost sm" data-act="draw-decline">Decline</button>`;
    const extra = m && m.drawOffer === L.you ? ' · draw offered' : '';
    if (g.turn() === L.you) return (g.inCheck() ? 'Check! ' : '') + 'Your move · ' + colorName(L.you) + extra;
    const off = m && G().opp && G().opp.connected === false ? ' <span class="off-t">(offline, their clock is running)</span>' : '';
    return `<span class="think" aria-hidden="true"><i></i><i></i><i></i></span>${oppName} is thinking${off}${extra}`;
  }

  function renderMoves() {
    const el = $('#moves'); if (!el) return;
    const h = !L ? OPENING : L.online ? L.hist : L.game ? L.game.history() : OPENING;
    let out = '';
    for (let i = 0; i < h.length; i += 2) {
      const lastRow = i + 2 >= h.length;
      const v = (k) => (h[k] && k < (L && L.verified != null ? L.verified : h.length) ? '<i class="vf">✓</i>' : '');
      out += `<div><span>${i / 2 + 1}.</span><span class="${lastRow && h.length - 1 === i ? 'cur' : ''}">${h[i]}${v(i)}</span><span class="${lastRow && h[i + 1] ? 'cur' : ''}">${h[i + 1] || ''}${v(i + 1)}</span></div>`;
    }
    el.innerHTML = out || '<div><span></span><span class="muted">No moves yet</span><span></span></div>';
    el.scrollTop = el.scrollHeight;
    window.__liveMoves = h.length;
  }

  function clickSquare(sq) {
    if (!L || !L.game || L.over || $('.promo')) return;
    const g = L.game;
    if (g.turn() !== L.you || L.pending) return;
    const cands = L.moves.filter((m) => m.to === sq);
    if (L.sel && cands.length) {
      if (cands.some((m) => m.promotion)) return promoPick(L.sel, sq);
      return playMove(L.sel, sq, 'q');
    }
    const p = g.get(sq);
    if (p && p.color === L.you) { L.sel = L.sel === sq ? null : sq; L.moves = L.sel ? g.moves({ square: sq, verbose: true }) : []; }
    else { L.sel = null; L.moves = []; }
    drawLive();
  }
  function promoPick(from, to) {
    const host = $('#live-board');
    const box = document.createElement('div');
    box.className = 'promo';
    box.innerHTML = '<p>Promote to</p>' + ['q', 'r', 'b', 'n'].map((t) => `<button type="button" data-promo="${t}" data-from="${from}" data-to="${to}"><span class="pc cl ${L.you}">${GLYPH[t]}</span></button>`).join('') + '<button type="button" class="promo-x" data-promo="">Cancel</button>';
    host.appendChild(box);
  }
  function playMove(from, to, promotion) {
    const g = L.game;
    let mv = null;
    try { mv = g.move({ from, to, promotion }); } catch (e) { mv = null; }
    if (!mv) return;
    L.sel = null; L.moves = []; L.last = [from, to]; L.anim = mv;
    if (L.online) {
      L.hist.push(mv.san);
      L.pending = from + to;
      netSend({ t: 'move', id: NET.match.id, from, to, promotion });
      drawLive();
      return;
    }
    const now = Date.now(); L.clock[L.you] -= now - L.turnAt; L.turnAt = now;
    drawLive();
    verifyMove();
    if (!checkEnd()) later(1100 + Math.random() * 900, oppMove);
  }

  /** Slide the moved piece from its old square; a capture leaves a splash. */
  function slide(m) {
    const bd = $('#live-board .board'); if (!bd || REDUCED) return;
    const size = bd.clientWidth / 8, f = L && L.you === 'b' ? -1 : 1;
    const col = (q) => q.charCodeAt(0) - 97, row = (q) => 8 - +q[1];
    const pc = bd.querySelector(`[data-sq="${m.to}"] .pc`); if (!pc) return;
    pc.style.transition = 'none';
    pc.style.transform = `translate(${(col(m.from) - col(m.to)) * size * f}px, ${(row(m.from) - row(m.to)) * size * f}px)`;
    pc.getBoundingClientRect();
    pc.style.transition = 'transform .32s cubic-bezier(.2,.8,.25,1)';
    pc.style.transform = '';
    if (m.captured) {
      const sp = document.createElement('i'); sp.className = 'splash';
      bd.querySelector(`[data-sq="${m.to}"]`).appendChild(sp);
      setTimeout(() => sp.remove(), 900);
    }
  }

  /** Practice mode only: a stand-in for the TapeOut check after each move. */
  function verifyMove() {
    if (!L || !L.game || L.online) return;
    const n = L.game.history().length;
    const st = $('#tape-st');
    if (st) { st.className = 'tape-st busy'; st.innerHTML = `<span class="spin"></span><span>Verifying move ${Math.ceil(n / 2)}…</span>`; }
    later(650, () => {
      if (!L) return;
      L.verified = n;
      const el = $('#tape-st');
      if (el) { el.className = 'tape-st'; el.innerHTML = `${I.check}<span>${n} of ${n} moves verified</span>`; }
      renderMoves();
    });
  }

  const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  function oppMove() {
    if (!L || !L.game || L.over || L.online) return;
    const g = L.game, ms = g.moves({ verbose: true });
    if (!ms.length) return;
    const score = (m) => (m.san.includes('#') ? 100 : 0) + (m.captured ? VAL[m.captured] * 3 - VAL[m.piece] : 0) + (m.san.includes('+') ? 1.5 : 0) + Math.random() * 1.2;
    const best = ms.reduce((a, b) => (score(b) > score(a) ? b : a));
    const now = Date.now(); L.clock.b -= now - L.turnAt; L.turnAt = now;
    g.move(best);
    L.anim = best;
    L.last = [best.from, best.to];
    drawLive();
    verifyMove();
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
    S.result = { winner, reason, fromPractice: true };
    if (L.game) drawLive();
    const net = S.stake * 2 - fee(S.stake);
    if (winner === 'draw') { celebrate('draw', 'Stakes refunded'); toast(reason + ' · stakes refunded'); }
    else if (winner === 'you') { celebrate('win', `+${fmt$(net)} ${S.token} · ${reason}`); toast('You won by ' + reason.toLowerCase(), 'win'); }
    else { celebrate('lose', `−${fmt$(S.stake)} ${S.token} · ${reason}`); toast('You lost by ' + reason.toLowerCase(), 'lose'); }
    later(1600, () => go('result'));
  }

  // =====================================================================
  // v8: landing slides, stake entry, match room, chat, the intro film
  // =====================================================================
  Object.assign(I, {
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>',
    chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 9a2 2 0 0 1-2 2H6l-3 3V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2z"/><path d="M18 9h1a2 2 0 0 1 2 2v10l-3-3h-6a2 2 0 0 1-2-2v-1"/></svg>',
    xbird: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.8 3h3.1l-6.8 7.8L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.3-8.3L1.8 3h6.4l4.4 5.8zm-1.1 16.2h1.7L7.4 4.7H5.6z"/></svg>',
    image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/></svg>',
    medal: '<svg class="medal" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="mdG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2c2"/><stop offset=".45" stop-color="#e5b850"/><stop offset=".75" stop-color="#a8742a"/><stop offset="1" stop-color="#f3d27c"/></linearGradient></defs><path d="M7 2h4l1.6 5.2L11 9zM17 2h-4l-1.6 5.2L13 9z" fill="#8a2f2a"/><path d="M8.2 2h1.6l1.4 4.6-.9 1.4zM15.8 2h-1.6l-1.4 4.6.9 1.4z" fill="#c9473f"/><circle cx="12" cy="15" r="6.6" fill="url(#mdG)" stroke="#7a5320" stroke-width=".8"/><circle cx="12" cy="15" r="4.6" fill="none" stroke="#a8742a" stroke-width=".7" opacity=".8"/><path d="m12 11.9 1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3z" fill="#fff6d6" stroke="#9b6b25" stroke-width=".35"/></svg>',
    reply: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
    doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
    chevL: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg>',
    chevR: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m9 5 7 7-7 7"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h13M12 5l7 7-7 7"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    swords: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M9.5 6.5 14 2h3v3l-4.5 4.5M5 14l-2 2 2 2M8 17l-3 3"/></svg>',
    coins: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="9" cy="7" rx="6" ry="3"/><path d="M3 7v5c0 1.7 2.7 3 6 3s6-1.3 6-3V7"/><path d="M9 15v2c0 1.7 2.7 3 6 3s6-1.3 6-3v-5c0-1.7-2.7-3-6-3"/></svg>',
    knight: '<span class="glyph-ic" aria-hidden="true">♞</span>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    bolt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>',
  });

  const powered = () => `<a class="powered" href="whitepaper.html" title="Read the whitepaper"><span>${I.tapeout}Powered by <b>TapeOut</b></span><i></i><span>${I.xlayer}Built on <b>X Layer</b></span></a>`;

  // ---------- landing: sliding headlines ----------
  const HERO_SLIDES = [
    { eb: 'Staked chess', h: 'Play chess|for real stakes.', p: 'Both players put up the same amount of USDT. The winner gets both stakes. No fee.' },
    { eb: 'Move checking', h: 'Every move goes|through MoveCheck.', p: 'MoveCheck is a 4,130-gate circuit built for TapeOut. A move that fails it never reaches the board.' },
    { eb: 'Private chat', h: 'Find a player.|Agree a match.', p: 'Search by username, then set the stake and start time in a chat that is end-to-end encrypted over TapeRelay.' },
    { eb: 'Escrow on X Layer', h: 'Stake 50.|Win 100.', p: 'The escrow contract holds both stakes until the result is signed. A draw refunds both players.' },
  ];
  const words = (h) => { let n = 0; return h.split('|').map((line) => line.split(' ').map((w) => `<span class="w" style="--w:${n++}"><span>${w}</span></span>`).join(' ')).join('<br>'); };
  const letters = (t) => t.split('').map((c, i) => `<span style="--i:${i}">${c === ' ' ? '&nbsp;' : c}</span>`).join('');
  const ROT = { i: 0, t: 0 };
  function rotTo(i, byUser) {
    const sl = document.querySelectorAll('#rot .rot-s'); if (!sl.length) return;
    ROT.i = (i + sl.length) % sl.length;
    sl.forEach((el, k) => {
      if (k === ROT.i) { el.classList.remove('out'); el.classList.add('on'); el.setAttribute('aria-hidden', 'false'); }
      else { if (el.classList.contains('on')) el.classList.add('out'); el.classList.remove('on'); el.setAttribute('aria-hidden', 'true'); }
    });
    document.querySelectorAll('.rot-dots button').forEach((b, k) => b.classList.toggle('on', k === ROT.i));
    if (byUser) startRotator(true);
  }
  /** The board on the landing page plays a famous game (Morphy, Paris 1858) on a loop. */
  const HERO_GAME = ['e4', 'e5', 'Nf3', 'd6', 'd4', 'Bg4', 'dxe5', 'Bxf3', 'Qxf3', 'dxe5', 'Bc4', 'Nf6', 'Qb3', 'Qe7', 'Nc3', 'c6', 'Bg5', 'b5', 'Nxb5', 'cxb5', 'Bxb5+', 'Nbd7', 'O-O-O', 'Rd8', 'Rxd7', 'Rxd7', 'Rd1', 'Qe6', 'Bxd7+', 'Nxd7', 'Qb8+', 'Nxb8', 'Rd8#'];
  function heroGame() {
    const host = $('.hero-board'); if (!host || REDUCED) return;
    let alive = true, t = 0; cleanup.push(() => { alive = false; clearTimeout(t); });
    loadChess().then((mod) => {
      if (!alive || !mod || !mod.Chess) return;
      const g = new mod.Chess(); let i = 0;
      const taken = { w: 0, b: 0 };
      /** A captured piece jumps off its square and lands beside the board: black pieces on the right, white on the left. */
      const dropPiece = (mv) => {
        const sq = host.querySelector(`.sq[data-sq="${mv.to}"] .pc`); if (!sq || !host.animate) return;
        const hb = host.getBoundingClientRect(), r = sq.getBoundingClientRect();
        const side = mv.color === 'w' ? 'b' : 'w'; const n = taken[side]++;
        const el = sq.cloneNode(true); el.classList.add('hb-drop');
        el.style.cssText = `left:${r.left - hb.left}px;top:${r.top - hb.top}px;width:${r.width}px;height:${r.height}px;font-size:${getComputedStyle(sq).fontSize}`;
        host.appendChild(el);
        const col = n % 3, row = Math.floor(n / 3), gap = r.width * .78;
        const tx = (side === 'b' ? hb.width + 10 + col * gap : -r.width - 10 - col * gap) - (r.left - hb.left);
        const ty = hb.height - r.height - 64 - row * (r.height * .9) - (r.top - hb.top);
        const spin = (side === 'b' ? 1 : -1) * 360 + (Math.random() * 30 - 15);
        el.animate([
          { transform: 'translate(0,0) rotate(0) scale(1)', offset: 0 },
          { transform: `translate(${tx * .45}px, ${Math.min(ty, 0) - 60}px) rotate(${spin * .5}deg) scale(1.15)`, offset: .35 },
          { transform: `translate(${tx}px, ${ty}px) rotate(${spin}deg) scale(.82)`, offset: .78 },
          { transform: `translate(${tx}px, ${ty - 14}px) rotate(${spin + 12}deg) scale(.82)`, offset: .88 },
          { transform: `translate(${tx}px, ${ty}px) rotate(${spin + 8}deg) scale(.82)`, offset: 1 },
        ], { duration: 950, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'forwards' });
      };
      const step = () => {
        if (!alive || !document.body.contains(host)) return;
        if (document.hidden || $('#intro')) { t = setTimeout(step, 1000); return; }
        if (i >= HERO_GAME.length) { t = setTimeout(() => { g.reset(); i = 0; host.querySelectorAll('.hb-drop').forEach((d) => { d.classList.add('gone'); setTimeout(() => d.remove(), 500); }); taken.w = 0; taken.b = 0; paint(null); t = setTimeout(step, 1100); }, 2600); return; }
        const mv = g.move(HERO_GAME[i++]); if (mv && mv.captured) dropPiece(mv); paint(mv);
        t = setTimeout(step, mv && /[+#]/.test(mv.san) ? 1700 : 1150);
      };
      const paint = (mv) => {
        const fr = host.querySelector('.board-frame'); if (!fr) return;
        fr.innerHTML = board(fenGrid(g.fen()), { marks: { last: mv ? [mv.from, mv.to] : [], chk: g.inCheck() ? (() => { const b = g.board(); for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const p = b[r][c]; if (p && p.type === 'k' && p.color === g.turn()) return 'abcdefgh'[c] + (8 - r); } return ''; })() : '' } });
        const f = host.querySelector('.hb-float b'), s = host.querySelector('.hb-float small');
        if (mv && f) { f.textContent = (Math.ceil(i / 2)) + (mv.color === 'w' ? '. ' : '… ') + mv.san; if (s) s.textContent = /#/.test(mv.san) ? 'Checkmate · checked by MoveCheck' : 'Legal move · MoveCheck'; const fl = host.querySelector('.hb-float'); fl.classList.remove('pop'); void fl.offsetWidth; fl.classList.add('pop'); }
      };
      paint(null); t = setTimeout(step, 900);
    });
  }
  function startRotator(keep) {
    clearInterval(ROT.t);
    if (!keep) ROT.i = 0;
    ROT.t = setInterval(() => { if (!document.hidden && !$('#intro')) rotTo(ROT.i + 1); }, 4400);
    cleanup.push(() => clearInterval(ROT.t));
  }
  /** How the pieces fit together: players, the escrow on X Layer, the referee server, MoveCheck and TapeRelay. */
  function archDiagram() {
    const node = (x, y, w, t, s, cls = '') => `<g class="ad-n ${cls}" transform="translate(${x} ${y})"><rect width="${w}" height="92" rx="18"/><text x="${w / 2}" y="40" class="ad-t">${t}</text><text x="${w / 2}" y="66" class="ad-s">${s}</text></g>`;
    const lbl = (x, y, t) => `<g class="ad-l" transform="translate(${x} ${y})"><rect x="${-(t.length * 3.6 + 12)}" y="-13" width="${t.length * 7.2 + 24}" height="26" rx="13"/><text y="5">${t}</text></g>`;
    const svg = `<svg class="ad-svg" viewBox="0 0 1200 400" role="img" aria-label="Chess Arena architecture">
      <defs><linearGradient id="adGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f5e2a8"/><stop offset=".34" stop-color="#c79a4a"/><stop offset=".58" stop-color="#6e4a1c"/><stop offset="1" stop-color="#e8c574"/></linearGradient><marker id="adA" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" class="ad-head"/></marker></defs>
      <path class="ad-e" d="M262 88H488" marker-end="url(#adA)"/>
      <path class="ad-e" d="M938 88H712" marker-end="url(#adA)"/>
      <path class="ad-e" d="M200 136V212H520V262" marker-end="url(#adA)"/>
      <path class="ad-e" d="M1000 136V212H680V262" marker-end="url(#adA)"/>
      <path class="ad-e gold" d="M600 262V138" marker-end="url(#adA)"/>
      <path class="ad-e" d="M712 312H938" marker-end="url(#adA)"/>
      <path class="ad-e dash" d="M110 138V262" marker-end="url(#adA)" marker-start="url(#adA)"/>
      ${node(40, 44, 222, 'Player', 'Google sign-in · Privy wallet')}
      ${node(490, 44, 220, 'Escrow contract', 'X Layer · holds both stakes', 'dark')}
      ${node(938, 44, 222, 'Opponent', 'Google sign-in · Privy wallet')}
      ${node(40, 264, 222, 'TapeRelay chat', 'End-to-end encrypted')}
      ${node(490, 264, 220, 'Game server', 'Referee · clocks · result')}
      ${node(938, 264, 222, 'MoveCheck circuit', 'TapeOut · 4,130 gates')}
      ${lbl(375, 88, 'stake · one signature')}${lbl(825, 88, 'stake')}
      ${lbl(360, 212, 'moves')}${lbl(840, 212, 'moves')}
      ${lbl(600, 172, 'signed result pays the winner')}
      ${lbl(825, 312, 'checks every move')}${lbl(110, 200, 'private chat')}
    </svg>`;
    // Phones: the same boxes, arrows and labels, arranged for a narrow screen.
    const pn = (x, y, w, t, s2, cls = '') => `<g class="ad-n ${cls}" transform="translate(${x} ${y})"><rect width="${w}" height="64" rx="14"/><text x="${w / 2}" y="28" class="ad-t">${t}</text><text x="${w / 2}" y="47" class="ad-s">${s2}</text></g>`;
    const pl = (x, y, t) => `<g class="ad-l" transform="translate(${x} ${y})"><rect x="${-(t.length * 2.9 + 9)}" y="-10" width="${t.length * 5.8 + 18}" height="20" rx="10"/><text y="4">${t}</text></g>`;
    const svgPhone = `<svg class="ad-svg ad-phone" viewBox="0 0 360 520" role="img" aria-label="Chess Arena architecture">
      <defs><linearGradient id="adGold2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f5e2a8"/><stop offset=".34" stop-color="#c79a4a"/><stop offset=".58" stop-color="#6e4a1c"/><stop offset="1" stop-color="#e8c574"/></linearGradient><marker id="adA2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" class="ad-head"/></marker></defs>
      <path class="ad-e" d="M88 74V100H150V132" marker-end="url(#adA2)"/>
      <path class="ad-e" d="M272 74V100H210V132" marker-end="url(#adA2)"/>
      <path class="ad-e" d="M22 74V318H78" marker-end="url(#adA2)"/>
      <path class="ad-e" d="M338 74V318H282" marker-end="url(#adA2)"/>
      <path class="ad-e gold" d="M180 286V198" marker-end="url(#adA2)"/>
      <path class="ad-e" d="M240 350V420" marker-end="url(#adA2)"/>
      <path class="ad-e dash" d="M52 76V418" marker-end="url(#adA2)" marker-start="url(#adA2)"/>
      ${pn(10, 10, 156, 'Player', 'Google · Privy wallet')}
      ${pn(194, 10, 156, 'Opponent', 'Google · Privy wallet')}
      ${pn(80, 134, 200, 'Escrow contract', 'X Layer · holds both stakes', 'dark')}
      ${pn(80, 288, 200, 'Game server', 'Referee · clocks · result')}
      ${pn(10, 422, 156, 'TapeRelay chat', 'End-to-end encrypted')}
      ${pn(176, 422, 174, 'MoveCheck circuit', 'TapeOut · 4,130 gates')}
      ${pl(119, 100, 'stake')}${pl(241, 100, 'stake')}
      ${pl(180, 242, 'signed result pays the winner')}
      ${pl(22, 200, 'moves')}${pl(338, 200, 'moves')}
      ${pl(240, 386, 'checks every move')}${pl(52, 386, 'chat')}
    </svg>`;
    const step = (ic, t, s, cls = '') => `<div class="ad-m ${cls}"><span class="ad-mi">${ic}</span><span><b>${t}</b><small>${s}</small></span></div>`;
    const arrow = (t, up) => `<div class="ad-ma ${up ? 'up' : ''}"><i></i><span>${t}</span></div>`;
    const phone = `<div class="ad-mob">
      ${step(I.user, 'Player and opponent', 'Google sign-in · Privy wallet')}
      ${arrow('stake with one signature')}
      ${step(I.lock, 'Escrow contract', 'X Layer · holds both stakes', 'dark')}
      ${arrow('signed result pays the winner', true)}
      ${step(I.knight, 'Game server', 'Referee · clocks · result')}
      ${arrow('checks every move')}
      ${step(I.chip, 'MoveCheck circuit', 'TapeOut · 4,130 gates')}
      <div class="ad-side">${I.chat}<span><b>TapeRelay chat</b><small>Players message each other end-to-end encrypted. The server never sees it.</small></span></div>
    </div>`;
    return `<div class="ad">${svg}${svgPhone}</div>`;
  }
  const HOW = [
    { ic: I.coins, t: 'Stake', d: 'Both players lock the same USDT stake in an escrow contract on X Layer. You sign once; the arena pays the gas.', vis: `<span class="hv-chip">${I.usdt}50</span><span class="hv-plus">+</span><span class="hv-chip">${I.usdt}50</span><span class="hv-eq">${I.lock}100 locked</span>` },
    { ic: I.knight, t: 'Play', d: 'Real-time chess on clocks the server keeps, with a private chat to your opponent.', vis: `<span class="hv-clk">04:57</span><span class="hv-mv">Nf3</span><span class="hv-mv">e5</span><span class="hv-mv on">Bc4</span>` },
    { ic: I.chip, t: 'Verify', d: 'Every move has to pass MoveCheck, a 4,130-gate NAND circuit built for TapeOut.', vis: `<span class="hv-gates">${'<i></i>'.repeat(18)}</span><span class="hv-ok">${I.check}legal</span>` },
    { ic: I.trophy, t: 'Get paid', d: 'The referee signs the result and the escrow pays the winner the whole pot. A draw refunds both.', vis: `<span class="hv-win">+${I.usdt}100</span><span class="hv-fee">0% fee</span>` },
  ];

  // ---------- stake entry ----------
  const stakePct = () => Math.max(0, Math.min(100, Math.round((Math.min(1000, S.stake) - 5) / 995 * 100)));
  function setStake(v, from) {
    if (!(v > 0)) return;
    S.stake = v;
    const inp = $('#stake-in'); if (inp && from !== 'input') inp.value = String(v);
    const r = $('#stake-range'); if (r && from !== 'range') r.value = Math.min(1000, v);
    document.querySelectorAll('.stk-quick button').forEach((b) => b.classList.toggle('on', +b.dataset.v === v));
    const val = $('.stk-val'); if (val) { val.classList.remove('bump'); void val.offsetWidth; val.classList.add('bump'); }
    updSum();
  }
  function stepStake(d) {
    const v = S.stake, step = v < 50 ? 5 : v < 200 ? 10 : v < 1000 ? 50 : 100;
    setStake(Math.max(5, Math.round((v + d * step) / step) * step));
  }
  /** Money flowing left to right through arrow-shaped segments. */
  const chevron = (items, t) => `<div class="chev-row">${items.map(([k, v], i) => `<div class="chev-i ${i === items.length - 1 ? 'win' : ''}" style="--i:${i}"><small>${k}</small><b>${tk(t)}${v}</b></div>`).join('')}</div>`;
  /** Slide-to-confirm: drag the arrow to the end (or press it with the keyboard). */
  const slider = (action, label) => `<div class="s2" data-slide="${action}"><div class="s2-fill"></div><span class="s2-txt">${label}</span><button type="button" class="s2-knob" aria-label="${label}">${I.arrow}</button></div>`;
  let drag = null;
  function slideDone(tr) {
    if (tr.classList.contains('done')) return;
    tr.classList.add('done');
    const k = tr.querySelector('.s2-knob');
    k.style.transform = `translateX(${tr.clientWidth - k.offsetWidth - 8}px)`;
    tr.style.setProperty('--p', 1);
    k.innerHTML = '<span class="spin"></span>';
    act(tr.dataset.slide, tr.querySelector('.s2-txt'));
  }
  document.addEventListener('pointerdown', (e) => {
    const k = e.target.closest('.s2-knob'); if (!k) return;
    const tr = k.parentElement; if (tr.classList.contains('done')) return;
    e.preventDefault();
    drag = { k, tr, x0: e.clientX, max: tr.clientWidth - k.offsetWidth - 8, dx: 0 };
    try { k.setPointerCapture(e.pointerId); } catch (err) {}
    tr.classList.add('drag');
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag) return;
    drag.dx = Math.max(0, Math.min(drag.max, e.clientX - drag.x0));
    drag.k.style.transform = `translateX(${drag.dx}px)`;
    drag.tr.style.setProperty('--p', (drag.dx / drag.max).toFixed(3));
  });
  const slideEnd = () => {
    if (!drag) return;
    const d = drag; drag = null;
    d.tr.classList.remove('drag');
    if (d.dx / d.max > 0.82) return slideDone(d.tr);
    d.k.style.transform = ''; d.tr.style.setProperty('--p', 0);
    if (d.dx < 6) { d.tr.classList.remove('nudge'); void d.tr.offsetWidth; d.tr.classList.add('nudge'); }
  };
  document.addEventListener('pointerup', slideEnd);
  document.addEventListener('pointercancel', slideEnd);
  document.addEventListener('keydown', (e) => {
    const k = e.target.closest && e.target.closest('.s2-knob');
    if (k && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); slideDone(k.parentElement); }
  });

  // ---------- match room ----------
  function versus(g, opp, dep) {
    const side = (p, who) => (p ? `<div class="vs-side ${who}">
        <div class="vs-av">${av(p, 'xl')}${dep ? `<span class="vs-dep ${dep[who]}" title="${dep[who] === 'ok' ? 'Stake locked' : 'No deposit yet'}">${dep[who] === 'ok' ? I.check : I.lock}</span>` : ''}</div>
        <b>@${esc(p.user)}</b><small>${flag(p.country)}${regionName(p.country)}</small>
        <span class="vs-meta">${colorName(p.color)} · ${pRec(p)}</span>${connBadge(p)}</div>`
      : `<div class="vs-side opp ghost"><div class="vs-av radar"><span class="av xl ghost-av">?</span><i></i><i></i><i></i></div><b>Opponent</b><small>Waiting to join…</small><span class="badge wait">Not connected</span></div>`);
    return `<div class="versus">${side(g.me, 'me')}
      <div class="vs-mid"><span class="vs-x">VS</span><div class="vs-pot"><small>Pot</small><b>${tk(g.token)}${fmt$(g.stake * 2)}</b><em>${g.token}</em></div><span class="vs-tc">${g.tc}</span></div>
      ${side(opp, 'opp')}</div>`;
  }

  // ---------- chat ----------
  // "arena" is the group room everyone shares; each match also has a private room for its two players.
  const CHAT = { open: false, tab: 'arena', rooms: { arena: [] }, unread: {}, people: [], peers: {}, dm: null, el: null, page: undefined, q: '', rev: 0, find: false, found: [], foundQ: null, findT: 0 };
  const hhmm = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  function dayLabel(t) {
    const d = new Date(t), now = new Date(), y = new Date(now); y.setDate(now.getDate() - 1);
    if (d.toDateString() === now.toDateString()) return 'Today';
    if (d.toDateString() === y.toDateString()) return 'Yesterday';
    return d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
  }
  function demoChat() {
    const now = Date.now(), M = 60000;
    return [
      { id: -6, user: 'jake_nyc', country: 'US', at: now - 42 * M, kind: 'text', text: 'Morning from New York. Anyone up for a 3+2?' },
      { id: -5, user: 'mei_chen', country: 'CN', at: now - 40 * M, kind: 'text', text: 'Evening from Shanghai! I am in. 100 USDT?' },
      { id: -4, user: 'mei_chen', country: 'CN', at: now - 39 * M, kind: 'invite', match: { id: 'CA-2N8P4A', stake: 100, token: 'USDT', tc: '3+2', hostColor: 'w' } },
      { id: -3, user: 'tobi_gm', country: 'GH', at: now - 12 * M, kind: 'text', text: 'Every move goes through the circuit, so no funny business 😄' },
      { id: -2, user: 'sumi_ink', country: 'JP', at: now - 4 * M, kind: 'text', text: 'gg @kingslayer, rematch tonight' },
    ];
  }
  const DEMO_PEOPLE = [['jake_nyc', 'US'], ['mei_chen', 'CN'], ['tobi_gm', 'GH'], ['sumi_ink', 'JP'], ['kingslayer', 'US'], ['li_hua', 'CN'], ['adaeze', 'KE']].map(([user, country]) => ({ user, country }));
  const myMatchId = () => (NET.match && NET.match.you && NET.match.status !== 'cancelled' && !S.practice ? NET.match.id : '');
  const chatRoom = () => (CHAT.tab === 'match' && myMatchId() ? myMatchId() : CHAT.tab === 'dm' ? (CHAT.dm ? 'dm:' + CHAT.dm : 'dm-list') : 'arena');
  /** The sender's name as it is now (a player may have picked a name after sending). */
  const nameOf = (m) => { const p = m.from && (CHAT.peers[m.from] || CHAT.people.find((x) => x.uid === m.from)); return (p && p.user && p.user !== 'guest' ? p.user : m.user) || 'player'; };
  const isMine = (m) => (m.from && NET.uid ? m.from === NET.uid : m.user === ME.user);
  function chatItems(room, seen = Infinity) {
    const msgs = CHAT.rooms[room] || [];
    if (!msgs.length && room.startsWith('dm:')) { const p = CHAT.peers[room.slice(3)] || {}; return `<div class="cx-empty">${I.chat}<b>Say hi to @${esc(p.user || 'player')}</b><small>Only the two of you can read these messages.</small></div>`; }
    if (!msgs.length) return `<div class="cx-empty">${I.chat}<b>${room === 'arena' ? 'No messages yet' : 'Say hi to your opponent'}</b><small>${room === 'arena' ? 'Start the conversation, or post a challenge with the swords button.' : 'Only the two of you can read this chat.'}</small></div>`;
    let out = '', day = '', prev = null;
    for (let n = 0; n < msgs.length; n++) {
      const m = msgs[n];
      const dl = dayLabel(m.at);
      if (dl !== day) { out += `<div class="cx-day"><span>${dl}</span></div>`; day = dl; prev = null; }
      const mine = isMine(m);
      const grp = prev && prev.user === m.user && m.at - prev.at < 3 * 60000 && (m.kind || 'text') === 'text' && (prev.kind || 'text') === 'text';
      const who = mine ? { ...m, avatar: ME.avatar || m.avatar } : m;
      let body;
      if (m.kind === 'offer' && m.data) body = offerCard(m, room);
      else if (m.kind === 'img' && m.data) body = `<button type="button" class="cm-img" data-bid="${esc(m.data.bid)}" data-key="${esc(m.data.key)}" data-iv="${esc(m.data.iv)}" style="aspect-ratio:${m.data.w}/${m.data.h}" aria-label="Open the photo">${IMG.url[m.data.bid] ? `<img src="${IMG.url[m.data.bid]}" alt="">` : IMG.bad[m.data.bid] ? '<span class="cm-img-x">Photo expired</span>' : '<span class="spin"></span>'}</button>`;
      else if (m.kind === 'offer-reply' && m.data) {
        out += `<div class="cm-sys ${m.data.ok ? 'ok' : ''} ${n >= seen ? 'new' : ''}">${m.data.ok ? I.check : '×'}<span>${mine ? 'You' : '@' + esc(nameOf(m))} ${m.data.ok ? 'accepted the match' : 'declined the match'}</span>${m.e2e ? `<i>${I.lock}</i>` : ''}<time>${hhmm(m.at)}</time></div>`;
        prev = null; continue;
      } else if (m.kind === 'result' && m.data) {
        const d = m.data;
        out += `<div class="cm-res ${d.out}">${d.out === 'w' ? I.trophy : d.out === 'l' ? '♚' : '½'}<span>${d.out === 'd' ? 'Draw · stakes refunded' : d.out === 'w' ? `You won · <b>+${fmt$(d.amt)} ${esc(d.token)}</b>` : `@${esc(d.opp)} won · <b>−${fmt$(d.stake)} ${esc(d.token)}</b>`}<small>${esc(d.reason)} · ${esc(d.mid)}</small></span><time>${hhmm(m.at)}</time></div>`;
        prev = null; continue;
      } else if (m.kind === 'invite' && m.data) {
        const is = inviteState(room, m.data.mid), open = is === 'open';
        body = `<div class="cx-inv"><div class="cx-inv-h">${I.swords}<b>${is === 'done' ? 'Match finished' : is === 'started' ? 'Match started' : 'Match open'}</b><span class="mono">${esc(m.data.mid)}</span></div>
          <div class="cx-inv-b"><span>${I.usdt}<b>${fmt$(m.data.stake)}</b> USDT</span><span>${esc(m.data.tc)}</span></div>
          ${is === 'done' ? '<span class="cx-inv-st">Finished</span>' : mine && open ? '<span class="cx-inv-st">Waiting for them to join</span>' : open ? `<button class="btn pri sm block" data-join="${esc(m.data.mid)}">Join · stake ${fmt$(m.data.stake)} USDT</button>` : '<span class="cx-inv-st">Started</span>'}</div>`;
      } else if (m.kind === 'invite' && m.match) {
        const x = m.match, open = NET.ok ? NET.lobby.some((l) => l.id === x.id) : true;
        body = `<div class="cx-inv"><div class="cx-inv-h">${I.swords}<b>Challenge</b><span class="mono">${esc(x.id)}</span></div>
          <div class="cx-inv-b"><span>${tk(x.token)}<b>${fmt$(x.stake)}</b> ${esc(x.token)}</span><span>${esc(x.tc)}</span><span>plays ${colorName(x.hostColor)}</span></div>
          ${mine ? '<span class="cx-inv-st">Your challenge</span>' : open ? `<button class="btn pri sm block" data-join="${esc(x.id)}">Accept · stake ${fmt$(x.stake)} ${esc(x.token)}</button>` : '<span class="cx-inv-st">Taken</span>'}</div>`;
      } else body = `${m.re ? `<button type="button" class="cm-re" data-goto="${esc(m.re.id)}"><b>@${esc(m.re.user)}</b><span>${esc(m.re.text)}</span></button>` : ''}<p>${esc(m.text)}</p>`;
      out += `<div class="cm ${mine ? 'me' : ''} ${grp ? 'grp' : ''} ${m.kind === 'invite' ? 'inv' : ''} ${m.kind === 'offer' ? 'inv offer' : ''} ${m.sending ? 'sending' : ''} ${n >= seen ? 'new' : ''}" data-mid="${esc(String(m.id))}" data-room="${room}">${(m.kind || 'text') === 'text' ? `<button type="button" class="cm-rp" data-reply="${esc(String(m.id))}" aria-label="Reply">${I.reply}</button>` : ''}
        ${grp ? '<span class="cm-av"></span>' : `<span class="cm-av" ${!mine && m.from && room === 'arena' ? `data-dm="${m.from}" title="Message @${esc(m.user)}"` : ''}>${av(who, 'sm')}</span>`}
        <div class="cm-b">${grp || room.startsWith('dm:') ? '' : `<div class="cm-h"><b ${!mine && m.from && room === 'arena' ? `data-dm="${m.from}" title="Message @${esc(m.user)}"` : ''}>${mine ? 'You' : '@' + esc(nameOf(m))}</b>${flag(m.country)}</div>`}${body}<time datetime="${new Date(m.at).toISOString()}">${m.e2e ? `<i class="cm-lk" title="End-to-end encrypted over TapeRelay">${I.lock}</i>` : ''}${hhmm(m.at)}${m.sending ? ' · sealing…' : ''}</time></div></div>`;
      prev = m;
    }
    return out;
  }
  const chatForm = (room, ph) => `<form class="cx-form" data-room="${room}">${room === 'arena' ? `<button type="button" class="cx-chal" data-chat-challenge title="Post a challenge" aria-label="Post a challenge">${I.swords}</button>` : ''}<input class="cx-in" maxlength="280" data-ph="${ph}" placeholder="${S.wallet ? ph : 'Sign in to chat'}" autocomplete="off" aria-label="Message"><button class="cx-send" type="submit" aria-label="Send">${I.send}</button></form>`;
  const chatBox = (room, ph) => `<div class="cx-list" data-room="${room}">${chatItems(room)}</div>${chatForm(room, ph)}`;
  // ---------- photos: encrypted in the browser, the key goes over TapeRelay ----------
  const IMG = { url: {}, bad: {}, busy: {}, wait: {} };
  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  function hydrateImages() {
    document.querySelectorAll('.cm-img[data-bid]').forEach((el) => {
      const bid = el.dataset.bid;
      if (IMG.url[bid]) { if (!el.querySelector('img')) el.innerHTML = `<img src="${IMG.url[bid]}" alt="">`; return; }
      if (IMG.bad[bid] || IMG.busy[bid]) return;
      IMG.busy[bid] = true;
      (async () => {
        const r = await fetch('/blob/' + bid); if (!r.ok) throw new Error('gone');
        const key = await crypto.subtle.importKey('raw', unb64(el.dataset.key), 'AES-GCM', false, ['decrypt']);
        const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(el.dataset.iv) }, key, new Uint8Array(await r.arrayBuffer()));
        IMG.url[bid] = URL.createObjectURL(new Blob([plain], { type: 'image/jpeg' }));
      })().catch(() => { IMG.bad[bid] = true; }).finally(() => {
        IMG.busy[bid] = false;
        document.querySelectorAll(`.cm-img[data-bid="${bid}"]`).forEach((x) => { x.innerHTML = IMG.url[bid] ? `<img src="${IMG.url[bid]}" alt="">` : '<span class="cm-img-x">Photo expired</span>'; });
      });
    });
  }
  /** Shrink a photo, encrypt it, upload the encrypted bytes, then send the key in the private message. */
  async function sendImage(uid, file) {
    if (!S.wallet) return go('signin');
    if (!NET.ok) return toast('Not connected to the game server');
    if (!/^image\//.test(file.type)) return toast('Pick a photo');
    const img = new Image(); const src = URL.createObjectURL(file);
    await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = src; }).catch(() => null);
    if (!img.width) return toast('That photo could not be read');
    const k = Math.min(1, 1280 / Math.max(img.width, img.height)), w = Math.round(img.width * k), h = Math.round(img.height * k);
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h); URL.revokeObjectURL(src);
    const jpg = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82));
    const plain = new Uint8Array(await jpg.arrayBuffer());
    const raw = crypto.getRandomValues(new Uint8Array(32)), iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
    const enc = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain));
    const rid = 'r' + Date.now().toString(36);
    toast('Sending the photo…');
    const bid = await new Promise((ok, no) => { IMG.wait[rid] = { ok, no }; NET.ws.send(JSON.stringify({ t: 'blob-put', rid, data: b64(enc) })); setTimeout(() => { if (IMG.wait[rid]) { delete IMG.wait[rid]; no(new Error('The upload timed out')); } }, 30000); }).catch((e) => { toast(e.message || 'The photo did not send'); return null; });
    if (!bid) return;
    IMG.url[bid] = URL.createObjectURL(jpg);
    dmSend(uid, { k: 'img', oid: rid, bid, key: b64(raw), iv: b64(iv), w, h });
  }
  document.addEventListener('change', (e) => {
    const room = e.target.dataset && e.target.dataset.imgRoom; if (!room || !e.target.files[0]) return;
    sendImage(room.slice(3), e.target.files[0]); e.target.value = '';
  });
  document.addEventListener('click', (e) => {
    const im = e.target.closest('.cm-img img'); if (!im) return;
    const v = document.createElement('div'); v.className = 'img-view'; v.innerHTML = `<img src="${im.src}" alt=""><button aria-label="Close">×</button>`;
    v.onclick = () => v.remove(); document.body.appendChild(v);
  });
  function renderChatLists() {
    setTimeout(hydrateImages, 0);
    document.querySelectorAll('.cx-list[data-room]').forEach((el) => {
      // Rebuild only when something changed, and animate only the messages that are new here.
      const msgs = CHAT.rooms[el.dataset.room] || [];
      const key = CHAT.rev + ':' + msgs.length + ':' + (msgs.length ? msgs[msgs.length - 1].id : '') + ':' + S.wallet + ':' + (NET.ok ? NET.lobby.map((l) => l.id).join(',') : '');
      if (el.dataset.key === key) return;
      const seen = el.dataset.init ? +el.dataset.count : msgs.length;
      const near = !el.dataset.init || el.scrollHeight - el.scrollTop - el.clientHeight < 90;
      el.innerHTML = chatItems(el.dataset.room, seen);
      if (near) el.scrollTop = el.scrollHeight;
      el.dataset.init = '1'; el.dataset.key = key; el.dataset.count = msgs.length;
    });
    document.querySelectorAll('.cx-in').forEach((i) => { i.placeholder = S.wallet ? i.dataset.ph : 'Sign in to chat'; });
  }
  const unr = (room) => (CHAT.unread[room] ? `<i class="cx-n">${CHAT.unread[room]}</i>` : '');
  function renderPeople() {
    const el = $('#cx-people'); if (!el) return;
    const list = NET.ok || LIVE_SITE ? CHAT.people : DEMO_PEOPLE;
    el.innerHTML = list.slice(0, 9).map((p) => p.uid && p.uid !== NET.uid ? `<button class="cx-p" data-dm="${p.uid}" title="Message @${esc(p.user)}">${av(p, 'sm')}${flag(p.country)}</button>` : `<span class="cx-p" title="@${esc(p.user)}">${av(p, 'sm')}${flag(p.country)}</span>`).join('') + (list.length > 9 ? `<span class="cx-more">+${list.length - 9}</span>` : '') + `<span class="cx-on">${NET.ok ? NET.online : list.length} online</span>`;
  }
  /** The Messages tab: your conversations, then everyone online you can start one with. */
  function dmList() {
    if (!S.wallet) return `<div class="cx-empty">${I.mail}<b>Private messages</b><small>Sign in to message other players.</small><button class="btn pri sm" data-go="signin" style="margin-top:10px">Sign in</button></div>`;
    const threads = Object.keys(CHAT.rooms).filter((k) => k.startsWith('dm:') && CHAT.rooms[k].length)
      .map((k) => ({ uid: k.slice(3), last: CHAT.rooms[k][CHAT.rooms[k].length - 1] }))
      .sort((a, b) => b.last.at - a.last.at);
    const row = (p, sub, at, n) => `<button class="cx-thread" data-dm="${p.uid}">${av(p, 'sm')}<span class="cx-tt"><b>@${esc(p.user)} ${flag(p.country)}</b><small>${sub}</small></span>${at ? `<time>${hhmm(at)}</time>` : ''}${n ? `<i class="cx-n">${n}</i>` : ''}</button>`;
    const online = (NET.ok ? CHAT.people : []).filter((p) => p.uid && p.uid !== NET.uid && !threads.some((t) => t.uid === p.uid));
    return `<div class="cx-list cx-dms">
      ${threads.length ? '<div class="cx-sec">Conversations</div>' + threads.map((t) => row(CHAT.peers[t.uid] || { uid: t.uid, user: t.last.user, country: t.last.country }, (isMine(t.last) ? 'You: ' : '') + esc(t.last.text), t.last.at, CHAT.unread['dm:' + t.uid])).join('') : ''}
      <div class="cx-sec">Online now · tap to message</div>
      ${online.length ? online.map((p) => row(p, 'Start a private chat', 0, 0)).join('') : '<p class="cx-none">Nobody else is online right now.</p>'}
    </div>`;
  }
  function renderChat() {
    if (!CHAT.el) return;
    const mid = myMatchId();
    if (CHAT.tab === 'match' && !mid) CHAT.tab = 'arena';
    const room = chatRoom();
    if (CHAT.open) CHAT.unread[room] = 0;
    const opp = mid ? G().opp : null;
    const dmUnread = Object.keys(CHAT.unread).filter((k) => k.startsWith('dm:')).reduce((a, k) => a + CHAT.unread[k], 0);
    CHAT.el.querySelector('.cx-tabs').innerHTML = `<button data-chat-tab="arena" class="${room === 'arena' ? 'on' : ''}">${I.chat}Arena${unr('arena')}</button>`
      + `<button data-chat-tab="dm" class="${CHAT.tab === 'dm' ? 'on' : ''}">${I.mail}Messages${dmUnread ? `<i class="cx-n">${dmUnread}</i>` : ''}</button>`
      + (mid ? `<button data-chat-tab="match" class="${room !== 'arena' ? 'on' : ''}">${opp ? av(opp, 'sm') + '@' + esc(opp.user) : 'Match'}${unr(mid)}</button>` : '');
    CHAT.el.querySelector('.cx-sub').innerHTML = room === 'arena'
      ? `<i class="isl-dot ${NET.ok ? '' : 'off'}"></i>Group chat · ${NET.ok ? 'live' : 'connecting…'}`
      : room === 'dm-list' ? `${I.lock}Private messages` : room.startsWith('dm:') ? `${I.lock}Private · only you two` : `${I.lock}Private · match ${mid}`;
    const body = CHAT.el.querySelector('.cx-body');
    if (room === 'dm-list') { body.dataset.room = room; body.innerHTML = dmList(); }
    else if (body.dataset.room !== room) {
      body.dataset.room = room;
      const peer = room.startsWith('dm:') ? CHAT.peers[room.slice(3)] || { user: 'player', country: 'US' } : null;
      body.innerHTML = (room === 'arena' ? '<div class="cx-people" id="cx-people"></div>' : '')
        + (peer ? `<div class="cx-dmh"><button class="cx-back" data-dm="" aria-label="All messages">${I.chevL}</button>${av(peer, 'sm')}<b>@${esc(peer.user)}</b>${flag(peer.country)}<span class="cx-st ${peer.online ? 'on' : ''}">${peer.online ? 'online' : 'offline'}</span></div>` : '')
        + chatBox(room, room === 'arena' ? 'Message the arena' : peer ? 'Message @' + esc(peer.user) : 'Message your opponent');
      renderPeople();
    }
    renderChatLists();
    chatRefresh();
    const total = Object.values(CHAT.unread).reduce((a, b) => a + b, 0);
    const b = $('#cx-fab .cx-badge'); if (b) { b.hidden = !total; b.textContent = total > 9 ? '9+' : total; }
    bnavUpdate();
  }
  // Phones: keep the chat sheet sized to what is visible above the keyboard.
  (function keyboardFit() {
    const vv = window.visualViewport; if (!vv) return;
    const fit = () => {
      const r = document.documentElement.style;
      r.setProperty('--vv-h', vv.height + 'px'); r.setProperty('--vv-top', vv.offsetTop + 'px');
      document.body.classList.toggle('kb-up', window.innerHeight - vv.height > 140);
      const ae = document.activeElement;
      if (ae && ae.classList && ae.classList.contains('cx-in') && document.body.classList.contains('kb-up')) {
        const list = ae.closest('.cx-body, .mchat, .cx') && (ae.closest('.mchat') || CHAT.el).querySelector('.cx-list');
        if (list) list.scrollTop = list.scrollHeight;
        if (ae.closest('.mchat')) ae.scrollIntoView({ block: 'nearest' });
      }
    };
    vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit();
  })();
  function chatOpen(open, tab) {
    CHAT.open = open;
    if (tab) CHAT.tab = tab;
    CHAT.el.classList.toggle('open', open);
    CHAT.el.setAttribute('aria-hidden', open ? 'false' : 'true');
    document.body.classList.toggle('chat-open', open);
    renderChat();
    if (open && innerWidth > 700) setTimeout(() => { const i = CHAT.el.querySelector('.cx-in'); if (i) i.focus(); }, 260);
  }
  function chatIncoming(room, msg) {
    if (!msg) return;
    const list = (CHAT.rooms[room] ||= []);
    if (list.some((x) => x.id === msg.id)) return;
    list.push(msg); if (list.length > 150) list.shift();
    const mine = isMine(msg);
    const oppUid = NET.match && G().opp ? G().opp.uid : '';
    const seen = (CHAT.open && chatRoom() === room) || (current() === 'chat' && CHAT.page === room && !document.hidden) || (current() === 'live' && (room === 'dm:' + oppUid || (room !== 'arena' && !room.startsWith('dm:'))));
    if (!seen && !mine) {
      CHAT.unread[room] = (CHAT.unread[room] || 0) + 1;
      if (room !== 'arena' && innerWidth > 760) islandNote(`@${msg.user}: ${room.startsWith('dm:') ? preview(msg).replace(/<[^>]+>/g, '') : msg.text}`, 'info');
      else if (msg.kind === 'invite' && msg.match) islandNote(`@${msg.user} posted a ${fmt$(msg.match.stake)} ${msg.match.token} challenge`, 'info');
    }
    renderChat();
  }
  function postChallenge() {
    if (!S.wallet) { toast('Sign in to post a challenge'); chatOpen(false); return go('signin'); }
    const m = NET.match;
    if (NET.ok && m && m.you && m.status === 'waiting') {
      NET.ws.send(JSON.stringify({ t: 'chat-invite', id: m.id }));
      chatOpen(true, 'arena');
      return toast('Challenge posted to the group chat');
    }
    if (!NET.ok) return toast('The game server is offline');
    S.postChat = true; chatOpen(false);
    toast('Pick a stake. The challenge goes to the chat when you create it');
    return go('create');
  }
  document.addEventListener('submit', (e) => {
    const f = e.target.closest('.cx-form'); if (!f) return;
    e.preventDefault();
    const inp = f.querySelector('.cx-in'), text = inp.value.trim();
    if (!text) return;
    if (!S.wallet) { toast('Sign in to chat'); chatOpen(false); return go('signin'); }
    const room = f.dataset.room;
    const re = CHAT.reply && CHAT.reply.room === room ? { id: CHAT.reply.id, user: CHAT.reply.user, text: CHAT.reply.text } : undefined;
    if (room.startsWith('dm:')) dmSend(room.slice(3), { k: 'text', text, re });
    else if (NET.ok) NET.ws.send(JSON.stringify({ t: 'chat', room, text, re }));
    else chatIncoming(room, { id: 'l' + Date.now(), user: ME.user, country: ME.country, avatar: '', at: Date.now(), kind: 'text', text, re });
    inp.value = ''; replyClear();
  });
  // ---------- replies: quote one message ----------
  function replyTo(room, id) {
    const m = (CHAT.rooms[room] || []).find((x) => String(x.id) === String(id)); if (!m) return;
    CHAT.reply = { room, id: String(m.id), user: isMine(m) ? ME.user : nameOf(m), text: String(m.text || '').slice(0, 90) };
    const f = document.querySelector(`.cx-form[data-room="${CSS.escape(room)}"]`); if (!f) return;
    let bar = f.querySelector('.cx-reply');
    if (!bar) { bar = document.createElement('div'); bar.className = 'cx-reply'; f.prepend(bar); }
    bar.innerHTML = `${I.reply}<span><b>Replying to @${esc(CHAT.reply.user)}</b><small>${esc(CHAT.reply.text)}</small></span><button type="button" data-act="reply-x" aria-label="Cancel the reply">×</button>`;
    f.classList.add('replying');
    const i = f.querySelector('.cx-in'); if (i) i.focus();
  }
  function replyClear() {
    CHAT.reply = null;
    document.querySelectorAll('.cx-reply').forEach((b) => b.remove());
    document.querySelectorAll('.cx-form.replying').forEach((f) => f.classList.remove('replying'));
  }
  document.addEventListener('click', (e) => {
    const r = e.target.closest('[data-reply]');
    if (r) { e.preventDefault(); e.stopPropagation(); const c = r.closest('.cm'); return replyTo(c.dataset.room, r.dataset.reply); }
    const g = e.target.closest('[data-goto]');
    if (g) { const list = g.closest('.cx-list'); const t = list && list.querySelector(`.cm[data-mid="${CSS.escape(g.dataset.goto)}"]`); if (t) { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); t.classList.remove('flash'); void t.offsetWidth; t.classList.add('flash'); } }
    if (e.target.closest('[data-act="reply-x"]')) { e.preventDefault(); replyClear(); }
  }, true);
  // On phones: swipe a message to the right to reply.
  let swp = null;
  document.addEventListener('touchstart', (e) => { const c = e.target.closest('.cm'); if (!c || !c.querySelector('[data-reply]')) return; const t = e.touches[0]; swp = { c, x: t.clientX, y: t.clientY, dx: 0 }; }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!swp) return; const t = e.touches[0]; const dx = t.clientX - swp.x, dy = t.clientY - swp.y;
    if (Math.abs(dy) > 24 && Math.abs(dy) > Math.abs(dx)) { swp.c.style.transform = ''; swp = null; return; }
    swp.dx = Math.max(0, Math.min(80, dx)); swp.c.style.transform = `translateX(${swp.dx}px)`; swp.c.classList.toggle('swipe-ok', swp.dx > 56);
  }, { passive: true });
  document.addEventListener('touchend', () => {
    if (!swp) return; const { c, dx } = swp; swp = null;
    c.style.transition = 'transform .2s'; c.style.transform = ''; setTimeout(() => { c.style.transition = ''; }, 220); c.classList.remove('swipe-ok');
    if (dx > 56) { const b = c.querySelector('[data-reply]'); replyTo(c.dataset.room, b.dataset.reply); if (navigator.vibrate) navigator.vibrate(10); }
  });
  function chatInit() {
    const el = document.createElement('aside');
    el.className = 'cx'; el.id = 'cx'; el.setAttribute('aria-label', 'Chat'); el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<div class="cx-head"><div class="cx-hl"><div class="cx-tabs"></div><div class="cx-sub"></div></div><button class="cx-x" data-chat-close aria-label="Close the chat">×</button></div><div class="cx-body"></div>';
    document.body.appendChild(el);
    CHAT.el = el;
    const fab = document.createElement('button');
    fab.className = 'cx-fab'; fab.id = 'cx-fab'; fab.setAttribute('data-chat-toggle', ''); fab.setAttribute('aria-label', 'Chat');
    fab.innerHTML = `${I.chat}<span>Chat</span><i class="cx-badge" hidden></i>`;
    document.body.appendChild(fab);
    CHAT.rooms.arena = LIVE_SITE ? [] : demoChat(); // the server's history arrives once connected
    e2eLoad();
    renderChat();
    tapeBoot();
    bnavInit();
  }

  // ---------- TapeRelay: end-to-end encrypted private messages ----------
  // relay.js gives each browser a TapeRelay identity. Private messages are sealed in the browser and travel over
  // TapeOut's relay network; our server only shares public TapeRelay addresses so players can approve each other.
  const TAPE = { status: 'off', account: null, dir: new Map(), byTr: new Map(), readyBy: new Set(), tries: 0, bound: false, queue: new Set(), flushT: 0, wsSent: null };
  function tapeBoot() {
    if (!LIVE_SITE || !window.CATape || TAPE.bound) return;
    TAPE.bound = true;
    const T = window.CATape;
    T.on((type, d) => {
      if (type === 'status') { TAPE.status = d.status; TAPE.account = T.account; if (d.status === 'ready') tapeHello(); tapeChanged(); }
      if (type === 'message') tapeIncoming(d);
    });
    const start = () => T.start().then(() => { TAPE.account = T.account; TAPE.status = 'ready'; tapeHello(); tapeChanged(); })
      .catch(() => { TAPE.status = 'retrying'; chatRefresh(); setTimeout(start, Math.min(30000, 2000 * 2 ** TAPE.tries++)); });
    start();
  }
  addEventListener('tape-ready', tapeBoot);
  function tapeHello() {
    if (!NET.ok || !TAPE.account || TAPE.wsSent === NET.ws) return;
    TAPE.wsSent = NET.ws;
    NET.ws.send(JSON.stringify({ t: 'tr-hello', account: TAPE.account, allowed: window.CATape.allowed }));
  }
  function tapePeer(p) {
    if (!p || !p.uid || !p.tr) return;
    TAPE.dir.set(p.uid, p); TAPE.byTr.set(p.tr, p.uid);
    const had = CHAT.peers[p.uid];
    CHAT.peers[p.uid] = { ...(had || {}), uid: p.uid, user: p.user || (had && had.user) || 'player', country: p.country || (had && had.country) || 'US', avatar: p.avatar || (had && had.avatar) || '', tr: p.tr, online: had ? had.online : !!p.online };
  }
  /** Approve other players on TapeRelay (it drops mail from senders you have not approved), then tell the server. */
  function tapeAllow(list) {
    (list || []).forEach((a) => a && a !== TAPE.account && TAPE.queue.add(a));
    clearTimeout(TAPE.flushT);
    TAPE.flushT = setTimeout(() => {
      if (!window.CATape || TAPE.status !== 'ready' || !TAPE.queue.size) return;
      const batch = [...TAPE.queue]; TAPE.queue.clear();
      window.CATape.allow(batch).then((done) => { if (done.length && NET.ok) NET.ws.send(JSON.stringify({ t: 'tr-allowed', accounts: done })); })
        .catch(() => batch.forEach((a) => TAPE.queue.add(a)));
    }, 300);
  }
  function peerOf(uid) {
    const p = CHAT.peers[uid] || TAPE.dir.get(uid) || null;
    if (p && NET.ok) p.online = CHAT.people.some((x) => x.uid === uid); // the live list is the truth
    return p;
  }
  /** Encrypted delivery works once both sides run TapeRelay and the other player has approved us. */
  function e2eReady(uid) { const p = peerOf(uid); return TAPE.status === 'ready' && !!p && !!p.tr && TAPE.readyBy.has(p.tr); }
  const e2eState = (uid) => (e2eReady(uid) ? 'on' : TAPE.status === 'ready' && peerOf(uid) && !peerOf(uid).tr ? 'peer' : TAPE.status === 'ready' ? 'wait' : 'off');
  const shortTr = (a) => (a ? a.slice(4, 10) + '…' + a.slice(40, 46) : '');

  // Encrypted messages exist only in the two browsers, so keep them locally.
  function e2eSave() {
    const out = {}, peers = {};
    for (const k of Object.keys(CHAT.rooms)) {
      if (!k.startsWith('dm:')) continue;
      const l = CHAT.rooms[k].filter((x) => x.e2e && !x.sending).slice(-150);
      if (l.length) { out[k] = l; const p = CHAT.peers[k.slice(3)]; if (p) peers[k.slice(3)] = { uid: p.uid, user: p.user, country: p.country, avatar: p.avatar, tr: p.tr }; }
    }
    store.set('ca.e2e', JSON.stringify({ rooms: out, peers }));
  }
  function e2eLoad() {
    let d = null; try { d = JSON.parse(store.get('ca.e2e', '') || 'null'); } catch (e) {}
    if (!d) return;
    Object.entries(d.peers || {}).forEach(([uid, p]) => { CHAT.peers[uid] = { ...p, online: false }; });
    Object.entries(d.rooms || {}).forEach(([k, l]) => { CHAT.rooms[k] = mergeMsgs(CHAT.rooms[k] || [], l); });
  }
  function mergeMsgs(a, b) {
    const seen = new Set(), out = [];
    for (const m of [...a, ...b]) { const k = String(m.id); if (seen.has(k)) continue; seen.add(k); out.push(m); }
    return out.sort((x, y) => x.at - y.at).slice(-200);
  }
  const OFFER_KINDS = ['offer', 'offer-reply', 'invite', 'img'];
  function cleanData(d) {
    if (!d || typeof d !== 'object') return null;
    const oid = String(d.oid || '').replace(/[^a-z0-9]/gi, '').slice(0, 16);
    if (!oid) return null;
    if (d.k === 'offer') { const stake = +d.stake; if (!(stake > 0 && stake <= 100000) || !/^\d{1,2}\+\d{1,2}$/.test(String(d.tc))) return null; return { k: 'offer', oid, stake, tc: String(d.tc), at: +d.at > 0 ? +d.at : 0 }; }
    if (d.k === 'offer-reply') return { k: 'offer-reply', oid, ok: !!d.ok };
    if (d.k === 'img') { const bid = String(d.bid || ''), key = String(d.key || ''), iv = String(d.iv || ''); return /^[0-9a-f]{24}$/.test(bid) && /^[A-Za-z0-9+/=_-]{40,48}$/.test(key) && /^[A-Za-z0-9+/=_-]{14,20}$/.test(iv) ? { k: 'img', oid, bid, key, iv, w: +d.w || 1, h: +d.h || 1 } : null; }
    if (d.k === 'invite') { const mid = String(d.mid || '').toUpperCase(); return /^CA-[A-Z0-9]{6}$/.test(mid) ? { k: 'invite', oid, mid, stake: +d.stake || 0, tc: String(d.tc || '').slice(0, 5) } : null; }
    return null;
  }
  function tapeIncoming(d) {
    const u = (d.data && d.data.u) || {};
    let uid = TAPE.byTr.get(d.from);
    if (!uid) {
      // Unknown sender: accept the uid it claims only if no one else holds it.
      const claimed = String(u.uid || ''); const holder = TAPE.dir.get(claimed);
      if (!claimed || (holder && holder.tr !== d.from)) return;
      uid = claimed; tapePeer({ uid, tr: d.from, user: String(u.user || 'player').slice(0, 20), country: /^[A-Z]{2}$/.test(u.country) ? u.country : 'US' });
    }
    const p = CHAT.peers[uid] || {};
    const k = OFFER_KINDS.includes(d.data && d.data.k) ? d.data.k : 'text';
    const data = k === 'text' ? null : cleanData(d.data);
    if (k !== 'text' && !data) return;
    chatIncoming('dm:' + uid, { id: 'r' + d.id.slice(0, 20), from: uid, user: p.user || 'player', country: p.country || 'US', avatar: p.avatar || '', at: d.at || Date.now(), kind: k, text: k === 'text' ? String((d.data && d.data.text) || '').slice(0, 1000) : '', re: k === 'text' && d.data && d.data.re && d.data.re.id ? { id: String(d.data.re.id).slice(0, 40), user: String(d.data.re.user || '').slice(0, 20), text: String(d.data.re.text || '').slice(0, 90) } : undefined, data, e2e: true });
    e2eSave();
    if (k === 'offer') islandNote(`🔒 @${p.user} proposed a ${fmt$(data.stake)} USDT match`, 'info');
    if (k === 'offer-reply') islandNote(`@${p.user} ${data.ok ? 'accepted' : 'declined'} your match`, data.ok ? 'ok' : 'info');
    if (k === 'invite' && !(NET.match && NET.match.id === data.mid)) toast(`@${p.user} opened your match`, 'ok', `${data.mid} · ${fmt$(data.stake)} USDT · ${data.tc}`, { id: 'inv-' + data.mid, actions: `<button class="btn pri sm" data-join="${data.mid}">Join now</button>`, life: 15000 });
  }
  /** Send a private message: encrypted over TapeRelay when possible, otherwise through the game server (labelled). */
  function dmSend(uid, data) {
    if (!S.wallet) { toast('Sign in to send messages'); return go('signin'); }
    const peer = peerOf(uid);
    if (e2eReady(uid) && peer) {
      const msg = { id: 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), from: NET.uid, user: ME.user, country: ME.country, avatar: ME.avatar, at: Date.now(), kind: data.k, text: data.k === 'text' ? data.text : '', re: data.re, data: data.k === 'text' ? null : data, e2e: true, sending: true };
      chatIncoming('dm:' + uid, msg);
      window.CATape.send(peer.tr, { ...data, u: { uid: NET.uid, user: ME.user, country: ME.country } })
        .then((r) => { msg.sending = false; msg.cipher = (r.cipher || '').slice(0, 44); CHAT.rev++; e2eSave(); renderChat(); })
        .catch(() => {
          const l = CHAT.rooms['dm:' + uid] || []; const i = l.indexOf(msg); if (i >= 0) l.splice(i, 1);
          CHAT.rev++; renderChat(); toast('TapeRelay did not answer', 'warn', 'Sent through the game server instead (not end-to-end encrypted).');
          serverDm(uid, data);
        });
      return;
    }
    serverDm(uid, data);
  }
  function serverDm(uid, data) {
    if (!NET.ok) return toast('Not connected to the game server');
    NET.ws.send(JSON.stringify(data.k === 'text' ? { t: 'dm', to: uid, text: data.text, re: data.re } : { t: 'dm', to: uid, data }));
  }

  // ---------- match proposals ("play at 21:00, 25 USDT each") ----------
  const OFFER = { open: false, stake: 25, tc: '3+2', when: 'now', time: '' };
  function offerThread(room, oid) {
    const l = CHAT.rooms[room] || [];
    const offer = l.find((m) => m.kind === 'offer' && m.data && m.data.oid === oid);
    const reply = l.filter((m) => m.kind === 'offer-reply' && m.data && m.data.oid === oid).pop();
    const invite = l.filter((m) => m.kind === 'invite' && m.data && m.data.oid === oid).pop();
    return { offer, reply, invite };
  }
  function whenLabel(at) {
    if (!at) return 'Right away';
    const d = new Date(at), today = new Date(), tm = new Date(); tm.setDate(today.getDate() + 1);
    const day = d.toDateString() === today.toDateString() ? 'Today' : d.toDateString() === tm.toDateString() ? 'Tomorrow' : d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
    return `${day} ${hhmm(at)}`;
  }
  function countdown(at) {
    const s = Math.round((at - Date.now()) / 1000);
    if (s <= 0) return 'Due now';
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return 'Starts in ' + (h ? `${h}h ${m}m` : m ? `${m}m ${String(x).padStart(2, '0')}s` : `${x}s`);
  }
  /** Where a match opened from this chat stands now: open to join, being played, or finished. */
  function inviteState(room, mid) {
    if ((CHAT.rooms[room] || []).some((x) => x.kind === 'result' && x.data && x.data.mid === mid)) return 'done';
    return !NET.ok || NET.lobby.some((l) => l.id === mid) ? 'open' : 'started';
  }
  function offerCard(m, room) {
    const d = m.data, mine = isMine(m), uid = room.slice(3), peer = peerOf(uid) || { user: 'player' };
    const { reply, invite } = offerThread(room, d.oid);
    const due = !d.at || d.at - Date.now() < 60000;
    let st = 'Proposed', foot;
    if (invite) {
      const is = inviteState(room, invite.data.mid), open = is === 'open';
      st = is === 'done' ? 'Finished' : is === 'started' ? 'Started' : 'Match open';
      foot = is === 'done' ? `<span class="of-st">${esc(invite.data.mid)} is finished</span>` : isMine(invite) && open ? `<span class="of-st">You opened ${esc(invite.data.mid)} · waiting for @${esc(peer.user)}</span>`
        : open ? `<button class="btn pri sm block" data-join="${esc(invite.data.mid)}">Join ${esc(invite.data.mid)} · stake ${fmt$(d.stake)} USDT</button>` : `<span class="of-st">${esc(invite.data.mid)} has started</span>`;
    } else if (reply && !reply.data.ok) { st = 'Declined'; foot = `<span class="of-st">${isMine(reply) ? 'You declined' : '@' + esc(peer.user) + ' declined'}</span>`; }
    else if (reply) {
      st = 'Agreed';
      foot = mine ? `<button class="btn pri sm block" data-act="offer-start" data-oid="${d.oid}" data-uid="${uid}">${due ? 'Open the match now' : 'Open the match early'}</button>`
        : `<span class="of-st">${due ? '@' + esc(peer.user) + ' is opening the match…' : '@' + esc(peer.user) + ' opens the match at ' + hhmm(d.at)}</span>`;
    } else foot = mine ? `<span class="of-st">Waiting for @${esc(peer.user)} to accept…</span>`
      : `<div class="of-btns"><button class="btn ghost sm" data-act="offer-reply" data-ok="0" data-oid="${d.oid}" data-uid="${uid}">Decline</button><button class="btn pri sm" data-act="offer-reply" data-ok="1" data-oid="${d.oid}" data-uid="${uid}">${I.check} Accept</button></div>`;
    return `<div class="of ${st === 'Agreed' ? 'agreed' : ''} ${st === 'Declined' ? 'declined' : ''}">
      <div class="of-h">${I.swords}<b>Match proposal</b><span class="of-tag">${st}</span></div>
      <div class="of-main"><div class="of-amt">${I.usdt}<b>${fmt$(d.stake)}</b><small>USDT each</small></div>
        <div class="of-meta"><span>${I.clock}${whenLabel(d.at)}</span><span>${I.bolt}${esc(d.tc)}</span><span>${I.coins}Pot ${fmt$(d.stake * 2)}</span></div></div>
      ${d.at && !invite && !(reply && !reply.data.ok) ? `<div class="of-cd" data-at="${d.at}">${countdown(d.at)}</div>` : ''}
      ${foot}</div>`;
  }
  function offerSheet(uid) {
    const ch = (g, v, label) => `<button type="button" class="of-chip ${OFFER[g] === v ? 'on' : ''}" data-act="offer-set" data-g="${g}" data-v="${v}">${label}</button>`;
    return `<div class="of-sheet" ${OFFER.open ? '' : 'hidden'}>
      <div class="of-sh-h"><b>${I.swords} Propose a match</b><button type="button" class="cx-x" data-act="offer-close" aria-label="Close">×</button></div>
      <small>Stake each</small><div class="of-row">${[5, 10, 25, 50, 100].map((v) => ch('stake', v, I.usdt + v)).join('')}</div>
      <small>Time control</small><div class="of-row">${['1+0', '3+2', '5+0', '10+0'].map((v) => ch('tc', v, v)).join('')}</div>
      <small>When</small><div class="of-row">${ch('when', 'now', 'Now')}${ch('when', '15', 'In 15 min')}${ch('when', '60', 'In 1 hour')}${ch('when', 'eve', 'Tonight 21:00')}<label class="of-chip of-time ${OFFER.when === 'time' ? 'on' : ''}">${I.clock}<input type="time" id="of-time" value="${OFFER.time}"></label></div>
      <button type="button" class="btn pri block" data-act="offer-send" data-uid="${uid}">${I.lock} Send proposal · ${fmt$(OFFER.stake)} USDT · ${OFFER.tc}</button>
    </div>`;
  }
  function offerAt() {
    const n = new Date();
    if (OFFER.when === '15') return Date.now() + 15 * 60000;
    if (OFFER.when === '60') return Date.now() + 60 * 60000;
    if (OFFER.when === 'eve' || OFFER.when === 'time') {
      const [h, m] = OFFER.when === 'eve' ? [21, 0] : (OFFER.time || '21:00').split(':').map(Number);
      const d = new Date(n); d.setHours(h, m, 0, 0); if (d.getTime() < Date.now() + 60000) d.setDate(d.getDate() + 1);
      return d.getTime();
    }
    return 0;
  }
  const newOid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  /** Chat-page buttons. Returns true when it handled the action. */
  function chatAct(a, el) {
    if (a === 'offer-open') { OFFER.open = !OFFER.open; const s = $('.of-sheet'); if (s) s.hidden = !OFFER.open; return true; }
    if (a === 'offer-close') { OFFER.open = false; const s = $('.of-sheet'); if (s) s.hidden = true; return true; }
    if (a === 'offer-set') {
      OFFER[el.dataset.g] = el.dataset.g === 'stake' ? +el.dataset.v : el.dataset.v;
      const s = $('.of-sheet'); if (s) s.outerHTML = offerSheet(el.closest('.of-sheet') ? (CHAT.page || '').slice(3) : '');
      return true;
    }
    if (a === 'offer-send') {
      const uid = el.dataset.uid; if (!uid) return true;
      dmSend(uid, { k: 'offer', oid: newOid(), stake: OFFER.stake, tc: OFFER.tc, at: offerAt() });
      OFFER.open = false; const s = $('.of-sheet'); if (s) s.hidden = true;
      return true;
    }
    if (a === 'offer-reply') { dmSend(el.dataset.uid, { k: 'offer-reply', oid: el.dataset.oid, ok: el.dataset.ok === '1' }); return true; }
    if (a === 'offer-start') {
      const uid = el.dataset.uid, { offer } = offerThread('dm:' + uid, el.dataset.oid);
      if (!offer) return true;
      if (!NET.ok) { waitServer(el); return true; }
      el.disabled = true; el.innerHTML = '<span class="spin"></span> Opening the match…';
      S.dmInvite = { uid, oid: offer.data.oid, stake: offer.data.stake, tc: offer.data.tc };
      S.stake = offer.data.stake; S.token = 'USDT'; S.tc = offer.data.tc;
      netSend({ t: 'create', stake: offer.data.stake, token: 'USDT', tc: offer.data.tc, color: 'random' });
      return true;
    }
    if (a === 'ch-list') { CHAT.list = el.dataset.chlist; chatPageMount(false); return true; }
    if (a === 'ch-back') { CHAT.page = null; chatPageMount(true); return true; }
    if (a === 'dm-go') {
      if (!S.wallet) return go('signin');
      const uid = el.dataset.uid, p = CHAT.people.find((x) => x.uid === uid);
      if (p) CHAT.peers[uid] = { ...(CHAT.peers[uid] || {}), ...p, online: true };
      CHAT.find = false; CHAT.page = 'dm:' + uid; go('chat'); setTimeout(() => chatPageMount(true), 60); return true;
    }
    if (a === 'ch-room') { CHAT.page = el.dataset.room; OFFER.open = false; chatPageMount(true); return true; }
    if (a === 'copy-addr') { try { navigator.clipboard.writeText(ME.address || ''); } catch (e) {} toast('Wallet address copied'); return true; }
    if (a === 'ch-tr-copy') { try { navigator.clipboard.writeText(TAPE.account || ''); } catch (e) {} toast('Your TapeRelay address is copied'); return true; }
    return false;
  }
  // Countdowns on proposals, and a nudge when an agreed match is due.
  const OFFER_NUDGED = new Set();
  setInterval(() => {
    document.querySelectorAll('.of-cd[data-at]').forEach((x) => { x.textContent = countdown(+x.dataset.at); x.classList.toggle('due', +x.dataset.at <= Date.now()); });
    for (const room of Object.keys(CHAT.rooms)) {
      if (!room.startsWith('dm:')) continue;
      for (const m of CHAT.rooms[room]) {
        if (m.kind !== 'offer' || !m.data.at || OFFER_NUDGED.has(m.data.oid)) continue;
        if (m.data.at - Date.now() > 60000 || Date.now() - m.data.at > 30 * 60000) continue;
        const { reply, invite } = offerThread(room, m.data.oid);
        if (!reply || !reply.data.ok || invite) continue;
        OFFER_NUDGED.add(m.data.oid);
        const p = peerOf(room.slice(3)) || { user: 'player' };
        toast(`Your match with @${p.user} is due`, 'info', `${fmt$(m.data.stake)} USDT each · ${m.data.tc}`, { life: 20000, actions: `<button class="btn pri sm" data-act="ch-room" data-room="${room}">Open the chat</button>` });
        if (current() !== 'chat') { CHAT.page = room; }
      }
    }
  }, 1000);

  // ---------- bottom navigation on phones ----------
  function bnavInit() {
    if ($('#bnav')) return;
    const n = document.createElement('nav'); n.className = 'bnav'; n.id = 'bnav'; n.setAttribute('aria-label', 'Main');
    document.body.appendChild(n); bnavUpdate();
  }
  function bnavUpdate() {
    const n = $('#bnav'); if (!n) return;
    const id = current(), find = id === 'chat' && CHAT.find;
    const total = Object.values(CHAT.unread).reduce((a, b) => a + b, 0);
    const tab = (k, ic, label, on, extra = '') => `<button class="bn ${on ? 'on' : ''}" data-bn="${k}" aria-label="${label}"${on ? ' aria-current="page"' : ''}><span class="bn-ic">${ic}${extra}</span><span>${label}</span></button>`;
    n.innerHTML = `<div class="bn-bar">${tab('home', I.home, 'Home', id === 'landing' || id === 'lobby')}${tab('search', I.search, 'Search', find)}<span class="bn-gap" aria-hidden="true"></span>${tab('inbox', I.chat, 'Chat', id === 'chat' && !find, total ? `<i class="bn-n">${total > 9 ? '9+' : total}</i>` : '')}${tab('me', I.user, 'Profile', ['security', 'settings', 'onboarding', 'signin', 'wallet'].includes(id))}</div>`
      + `<button class="bn-plus" data-bn="new" aria-label="Create a match">${I.plus}</button>`;
    // A soft blob slides to the active tab and stretches on the way, like liquid.
    const bar = n.querySelector('.bn-bar'), on = bar && bar.querySelector('.bn.on');
    if (!bar || !on) return;
    const blob = document.createElement('i'); blob.className = 'bn-blob'; bar.prepend(blob);
    const to = on.offsetLeft + on.offsetWidth / 2, from = BNAV.x == null ? to : BNAV.x;
    blob.style.transform = `translateX(${from}px)`;
    if (from !== to) requestAnimationFrame(() => requestAnimationFrame(() => { blob.classList.add('go'); blob.style.transform = `translateX(${to}px)`; }));
    BNAV.x = to;
  }
  const BNAV = { x: null };
  document.addEventListener('click', (e) => {
    const cl = e.target.closest('[data-chlist]');
    if (cl) { CHAT.list = cl.dataset.chlist; const side = $('#ch-side'); if (side) side.innerHTML = chSide(); return; }
    const b = e.target.closest('[data-bn]'); if (!b) return;
    const k = b.dataset.bn;
    if (k === 'home') return go(S.wallet ? 'lobby' : 'landing');
    if (k === 'new') return go(S.wallet ? 'create' : 'signin');
    if (k === 'me') return go(S.wallet ? 'security' : 'signin');
    CHAT.find = k === 'search';
    if (CHAT.find) CHAT.page = null;
    else { CHAT.q = ''; if (innerWidth <= 760) CHAT.page = null; }
    go('chat');
    if (CHAT.find) setTimeout(() => { const q = $('#ch-q'); if (q) q.focus(); }, 80);
  });

  // ---------- the Chat page: group rooms and encrypted messages ----------
  function tapePill() {
    const s = TAPE.status;
    const on = s === 'ready';
    return `<span class="tr-pill ${on ? 'on' : s === 'off' ? 'off' : 'wait'}" title="${on ? 'Private messages are end-to-end encrypted over TapeRelay' : 'Connecting to TapeRelay'}">${I.lock}<b>TapeRelay</b><i>${on ? 'encrypted' : s === 'off' ? 'off' : 'connecting'}</i></span>`;
  }
  const lastOf = (room) => { const l = CHAT.rooms[room] || []; return l[l.length - 1] || null; };
  function preview(m) {
    if (!m) return '';
    const who = isMine(m) ? 'You: ' : '';
    if (m.kind === 'offer') return who + `⚔ ${fmt$(m.data.stake)} USDT · ${esc(m.data.tc)} · ${whenLabel(m.data.at)}`;
    if (m.kind === 'offer-reply') return who + (m.data.ok ? 'Accepted the match ✓' : 'Declined the match');
    if (m.kind === 'img') return who + 'Photo';
    if (m.kind === 'result' && m.data) return m.data.out === 'd' ? 'Draw, stakes refunded' : m.data.out === 'w' ? `You won +${fmt$(m.data.amt)} ${esc(m.data.token)}` : `@${esc(m.data.opp)} won`;
    if (m.kind === 'invite') return who + 'Opened match ' + esc(m.data.mid);
    if (m.kind === 'invite' || (m.kind === 'invite' && m.match)) return 'Challenge';
    return who + esc(m.text || (m.match ? 'Posted a challenge' : ''));
  }
  const normQ = (q) => String(q || '').toLowerCase().replace(/^@/, '').replace(/[^a-z0-9_]/g, '').slice(0, 20);
  function seenTxt(t) {
    if (!t) return 'offline';
    const m = Math.round((Date.now() - t) / 60000);
    return m < 2 ? 'seen just now' : m < 60 ? `seen ${m}m ago` : m < 1440 ? `seen ${Math.round(m / 60)}h ago` : `seen ${Math.round(m / 1440)}d ago`;
  }
  /** Search results from the server: every player who has ever joined, not only the ones online. */
  function foundIn(m) {
    const q = normQ(m.q);
    (m.list || []).forEach((p) => { CHAT.peers[p.uid] = { ...(CHAT.peers[p.uid] || {}), ...p }; if (p.tr) tapePeer(p); });
    if (m.list && m.list.length) tapeAllow(m.list.map((p) => p.tr).filter(Boolean));
    if (q !== normQ(CHAT.q)) return;
    CHAT.found = m.list || []; CHAT.foundQ = q;
    const side = $('#ch-side'); if (side) side.innerHTML = chSide();
  }
  function findPlayers(q) {
    clearTimeout(CHAT.findT);
    if (!normQ(q)) return;
    CHAT.findT = setTimeout(() => { if (NET.ok) NET.ws.send(JSON.stringify({ t: 'find', q: normQ(q) })); }, 180);
  }
  function chSide() {
    const q = normQ(CHAT.q);
    const room = CHAT.page;
    const row = (p, sub, at, n, lock) => `<button class="ch-row ${room === 'dm:' + p.uid ? 'on' : ''}" data-act="ch-room" data-room="dm:${p.uid}"><span class="ch-av">${av(p, 'sm')}<i class="${p.online ? 'on' : ''}"></i></span><span class="ch-tt"><b>@${esc(p.user)} ${flag(p.country || 'US')}</b><small>${lock ? `<span class="ch-lk">${I.lock}</span>` : ''}${sub}</small></span><span class="ch-r">${at ? `<time>${hhmm(at)}</time>` : ''}${n ? `<i class="cx-n">${n}</i>` : ''}</span></button>`;
    if (q) {
      const seen = new Map();
      const add = (p) => { if (p && p.uid && p.uid !== NET.uid && (p.user || '').includes(q)) seen.set(p.uid, { ...(seen.get(p.uid) || {}), ...p }); };
      CHAT.people.forEach((p) => add({ ...p, online: true }));
      Object.values(CHAT.peers).forEach(add);
      if (CHAT.foundQ === q) CHAT.found.forEach(add);
      const list = [...seen.values()].sort((a, b) => (a.user === q ? -1 : 0) - (b.user === q ? -1 : 0) || (a.user.startsWith(q) ? -1 : 0) - (b.user.startsWith(q) ? -1 : 0) || (b.online ? 1 : 0) - (a.online ? 1 : 0) || (b.seen || 0) - (a.seen || 0));
      const wait = NET.ok && CHAT.foundQ !== q;
      return `<div class="ch-sec">Players matching “${esc(q)}”${wait ? '<span class="spin ch-spin"></span>' : ''}</div>`
        + (list.length ? list.map((p) => row(p, `${p.online ? '<span class="g">online</span>' : seenTxt(p.seen)} · ${recTxt(p.rec)}`, 0, CHAT.unread['dm:' + p.uid], !!p.tr)).join('')
          : `<p class="ch-none">${wait ? 'Searching…' : NET.ok ? `No player called @${esc(q)}. Check the spelling.` : 'Connect to the game server to search all players.'}</p>`);
    }
    const mid = myMatchId(), opp = mid ? G().opp : null;
    const la = lastOf('arena');
    const groups = CHAT.find ? '' : `<div class="ch-sec">Group chats</div>
      <button class="ch-row ${room === 'arena' ? 'on' : ''}" data-act="ch-room" data-room="arena"><span class="ch-ico arena">${I.chat}</span><span class="ch-tt"><b>Arena <em>everyone</em></b><small>${la ? (la.kind === 'invite' && la.match ? '@' + esc(la.user) + ' posted a challenge' : '@' + esc(la.user) + ': ' + esc(la.text || '')) : 'No messages yet'}</small></span><span class="ch-r">${la ? `<time>${hhmm(la.at)}</time>` : ''}${unr('arena')}<span class="ch-on">${NET.ok ? NET.online : 0} online</span></span></button>
      ${mid ? `<button class="ch-row ${room === mid ? 'on' : ''}" data-act="ch-room" data-room="${mid}"><span class="ch-ico match">${I.swords}</span><span class="ch-tt"><b>Match room <em>${esc(mid)}</em></b><small>${opp ? 'You and @' + esc(opp.user) : 'Your current match'}</small></span><span class="ch-r">${unr(mid)}</span></button>` : ''}`;
    const threads = Object.keys(CHAT.rooms).filter((k) => k.startsWith('dm:') && CHAT.rooms[k].length)
      .map((k) => ({ uid: k.slice(3), last: lastOf(k) })).sort((a, b) => b.last.at - a.last.at);
    const dms = CHAT.find ? '' : `<div class="ch-sec">Private messages <span class="ch-e2e">${I.lock}encrypted</span></div>`
      + (threads.length ? threads.map((t) => row(peerOf(t.uid) || { uid: t.uid, user: t.last.user, country: t.last.country }, preview(t.last), t.last.at, CHAT.unread['dm:' + t.uid], t.last.e2e)).join('') : (S.wallet ? '<p class="ch-none">No conversations yet. Search for a player by username, or pick someone online.</p>' : `<p class="ch-none">Sign in to message other players.</p><button class="btn pri sm" style="margin:0 12px 8px" data-go="signin">Sign in</button>`));
    const online = (NET.ok ? CHAT.people : []).filter((p) => p.uid && p.uid !== NET.uid && (CHAT.find || !threads.some((t) => t.uid === p.uid)));
    const on = `<div class="ch-sec">Online now</div>` + (online.length ? online.map((p) => row({ ...p, online: true }, recTxt(p.rec), 0, 0, !!p.tr)).join('') : '<p class="ch-none">Nobody else is online right now.</p>');
    const hint = CHAT.find ? `<p class="ch-hint">Type a username to find any player, online or not.</p>` : '';
    const foot = CHAT.find ? '' : `<div class="ch-foot"><p>${I.lock}<span>Private messages are end-to-end encrypted with TapeRelay. Only you and the other player can read them.</span></p>${powered()}<small><a class="x-link" href="https://x.com/ChessArenaHQ" target="_blank" rel="noopener">${I.xbird}@ChessArenaHQ</a> · <a href="whitepaper.html">Whitepaper</a> · <a data-act="intro">Replay the intro</a> · Built by <b>witman</b></small></div>`;
    const sel = CHAT.find ? 'all' : CHAT.list || 'all';
    const tabs = CHAT.find ? '' : `<div class="ch-tabs" role="tablist">${[['all', 'All'], ['groups', 'Groups'], ['private', 'Private']].map(([k, l]) => `<button role="tab" data-chlist="${k}" class="${sel === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    return hint + tabs + (sel !== 'private' ? groups : '') + (sel !== 'groups' ? dms + on : '') + foot;
  }
  function chHead(room) {
    if (room === 'arena') {
      const list = NET.ok ? CHAT.people : [];
      return `<div class="ch-h"><button class="ch-back" data-act="ch-back" aria-label="All chats">${I.chevL}</button><span class="ch-ico arena lg">${I.chat}</span><div class="ch-ht"><b>Arena</b><small><i class="isl-dot ${NET.ok ? '' : 'off'}"></i>Group chat · ${NET.ok ? NET.online + ' online' : 'connecting…'}</small></div>
        <div class="ch-stack">${list.slice(0, 5).map((p) => av(p, 'sm')).join('')}${list.length > 5 ? `<span>+${list.length - 5}</span>` : ''}</div></div>`;
    }
    if (room.startsWith('dm:')) {
      const uid = room.slice(3), p = peerOf(uid) || { user: 'player', country: 'US' }, st = e2eState(uid);
      const badge = st === 'on' ? `<span class="ch-badge on" title="Sealed in your browser with X25519 + XChaCha20-Poly1305, carried by TapeRelay">${I.lock}End-to-end encrypted · TapeRelay</span>`
        : st === 'wait' ? `<span class="ch-badge wait" title="Waiting for @${esc(p.user)}'s browser to approve you on TapeRelay. Until then messages go through the game server.">${I.lock}Securing the chat…</span>`
          : `<span class="ch-badge off" title="${esc(p.user)} is not on TapeRelay yet, so messages go through the game server.">Not encrypted yet</span>`;
      return `<div class="ch-h"><button class="ch-back" data-act="ch-back" aria-label="All chats">${I.chevL}</button><span class="ch-av lg">${av(p, 'sm')}<i class="${p.online ? 'on' : ''}"></i></span><div class="ch-ht"><b>@${esc(p.user)} ${flag(p.country || 'US')}</b><small>${p.online ? '<span class="g">online</span>' : seenTxt(p.seen)} · ${recTxt(p.rec)}</small></div>${badge}</div>`;
    }
    const opp = G().opp;
    return `<div class="ch-h"><button class="ch-back" data-act="ch-back" aria-label="All chats">${I.chevL}</button><span class="ch-ico match lg">${I.swords}</span><div class="ch-ht"><b>Match room · ${esc(room)}</b><small>${opp ? 'You and @' + esc(opp.user) : 'Only the two players'}</small></div></div>`;
  }
  /** Says plainly whether this chat is encrypted right now. */
  function e2eNote(uid) {
    const u = esc((peerOf(uid) || {}).user || 'player'), st = e2eState(uid);
    if (st === 'on') return `<div class="ch-e2e-note">${I.lock}<span>End-to-end encrypted over <b>TapeRelay</b>. Only you and @${u} can read these messages.</span></div>`;
    return `<div class="ch-e2e-note off">${I.lock}<span>${st === 'wait' ? `Setting up encryption with @${u}.` : `@${u} hasn't connected to TapeRelay yet.`} Until then, messages go through the game server.</span></div>`;
  }
  function chMain() {
    const room = CHAT.page;
    if (!room) return `<div class="ch-blank"><div class="ch-orb">${I.lock}</div><b>Pick a chat</b><small>Talk to everyone in the Arena, or open a private chat. Private messages are end-to-end encrypted over <b>TapeRelay</b>, TapeOut's relay network on X Layer. Not even Chess Arena can read them.</small></div>`;
    const dm = room.startsWith('dm:');
    const banner = dm ? e2eNote(room.slice(3)) : '';
    const form = dm
      ? `<form class="cx-form ch-form" data-room="${room}"><button type="button" class="cx-chal" data-act="offer-open" title="Propose a match" aria-label="Propose a match">${I.swords}</button><label class="cx-chal cx-pic" title="Send a photo" aria-label="Send a photo">${I.image}<input type="file" accept="image/*" hidden data-img-room="${room}"></label><input class="cx-in" maxlength="1000" data-ph="Encrypted message" placeholder="${S.wallet ? 'Encrypted message' : 'Sign in to chat'}" autocomplete="off" aria-label="Message"><button class="cx-send" type="submit" aria-label="Send">${I.send}</button></form>`
      : chatForm(room, room === 'arena' ? 'Message the arena' : 'Message your opponent');
    return `${chHead(room)}<div class="ch-body">${banner}<div class="cx-list" data-room="${room}">${chatItems(room)}</div>${dm ? offerSheet(room.slice(3)) : ''}</div>${form}`;
  }
  function chInfo() {
    const room = CHAT.page;
    const enc = `<div class="ch-card ch-enc"><h4>${I.lock} How private messages work</h4>
      <div class="ch-flow"><span>${av(ME, 'sm')}<small>You</small></span><i class="ch-wire"><em></em></i><span class="ch-node">${I.chip}<small>TapeRelay</small></span><i class="ch-wire r"><em></em></i><span>${room && room.startsWith('dm:') ? av(peerOf(room.slice(3)) || { user: 'x' }, 'sm') : `<span class="ch-q">?</span>`}<small>${room && room.startsWith('dm:') ? '@' + esc((peerOf(room.slice(3)) || {}).user || '') : 'Them'}</small></span></div>
      <dl><dt>Network</dt><dd>TapeRelay · TapeOut</dd><dt>Relay</dt><dd>relay1.taperelay.com</dd><dt>Sealed with</dt><dd>X25519 · XChaCha20-Poly1305</dd><dt>Signed by</dt><dd>your TapeRelay key</dd>
      <dt>Your address</dt><dd>${TAPE.account ? `<button class="ch-addr" data-act="ch-tr-copy" title="${esc(TAPE.account)}">${shortTr(TAPE.account)} ${I.copy}</button>` : '<em>connecting…</em>'}</dd>
      ${room && room.startsWith('dm:') && (peerOf(room.slice(3)) || {}).tr ? `<dt>Their address</dt><dd class="mono">${shortTr(peerOf(room.slice(3)).tr)}</dd>` : ''}</dl>
      <p>Chess Arena's server only passes on public addresses. It never sees your messages or your keys.</p></div>`;
    if (room && room.startsWith('dm:')) {
      const uid = room.slice(3), p = peerOf(uid) || { user: 'player', country: 'US' };
      const agreed = (CHAT.rooms[room] || []).filter((m) => m.kind === 'offer').map((m) => ({ m, ...offerThread(room, m.data.oid) })).filter((x) => x.reply && x.reply.data.ok && !x.invite);
      return `<div class="ch-card ch-prof">${av(p, 'lg')}<b>@${esc(p.user)}</b><small>${flag(p.country || 'US')}${esc(regionName(p.country || 'US'))} · ${p.online ? '<span class="g">online</span>' : seenTxt(p.seen)}</small><span class="ch-rec">${recTxt(p.rec)}</span>
        <button class="btn pri sm block" data-act="offer-open">${I.swords} Propose a match</button></div>
        ${agreed.length ? `<div class="ch-card"><h4>${I.clock} Agreed matches</h4>${agreed.map((x) => `<div class="ch-ag"><b>${fmt$(x.m.data.stake)} USDT · ${esc(x.m.data.tc)}</b><small>${whenLabel(x.m.data.at)}</small><span class="of-cd" data-at="${x.m.data.at || Date.now()}">${x.m.data.at ? countdown(x.m.data.at) : 'Due now'}</span></div>`).join('')}</div>` : ''}
        ${enc}`;
    }
    const list = NET.ok ? CHAT.people.filter((p) => p.uid !== NET.uid) : [];
    return `<div class="ch-card"><h4>${I.chat} In the Arena now</h4>${list.length ? list.slice(0, 12).map((p) => `<button class="ch-mini" data-act="ch-room" data-room="dm:${p.uid}">${av(p, 'sm')}<b>@${esc(p.user)}</b>${flag(p.country)}<span>${I.mail}</span></button>`).join('') : '<p class="ch-none">Nobody else is online right now.</p>'}</div>
      <div class="ch-card"><h4>${I.swords} Challenges</h4><p class="ch-p">Post a challenge to the Arena with the swords button. Anyone can accept and the stakes go straight to escrow.</p></div>${enc}`;
  }
  function chatPage() {
    if (CHAT.page === undefined) CHAT.page = innerWidth > 760 ? 'arena' : null;
    return `<div class="ch ${CHAT.page ? 'sel' : ''}" id="ch">
      <aside class="ch-side card"><div class="ch-side-h"><h2>${CHAT.find ? 'Find players' : 'Chat'}</h2>${tapePill()}</div>
        <label class="ch-search">${I.search}<input id="ch-q" type="search" placeholder="Search by username" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" value="${esc(CHAT.q || '')}"></label>
        <div class="ch-scroll" id="ch-side">${chSide()}</div></aside>
      <section class="ch-main card" id="ch-main" data-room="${CHAT.page || ''}">${chMain()}</section>
      <aside class="ch-info" id="ch-info">${chInfo()}</aside>
    </div>`;
  }
  /** Refresh the page in place; rebuild the conversation only when the room changes, so typing is never lost. */
  function chatPageMount(roomChanged) {
    const root = $('#ch'); if (!root) return;
    root.classList.toggle('sel', !!CHAT.page);
    document.body.classList.toggle('ch-in', !!CHAT.page);
    const side = $('#ch-side'); if (side) { const y = side.scrollTop; side.innerHTML = chSide(); side.scrollTop = y; }
    const pill = root.querySelector('.tr-pill'); if (pill) pill.outerHTML = tapePill();
    const main = $('#ch-main');
    if (main && (roomChanged || main.dataset.room !== (CHAT.page || ''))) {
      main.dataset.room = CHAT.page || ''; main.innerHTML = chMain();
      if (CHAT.page) { CHAT.unread[CHAT.page] = 0; const l = main.querySelector('.cx-list'); if (l) l.scrollTop = l.scrollHeight; if (innerWidth > 760) { const i = main.querySelector('.cx-in'); if (i) i.focus(); } }
    } else if (main && CHAT.page) {
      const h = main.querySelector('.ch-h'); if (h) h.outerHTML = chHead(CHAT.page);
      const n = main.querySelector('.ch-e2e-note'); if (n && CHAT.page.startsWith('dm:')) n.outerHTML = e2eNote(CHAT.page.slice(3));
    }
    const info = $('#ch-info'); if (info) info.innerHTML = chInfo();
    renderChatLists();
  }
  function chatRefresh() { if (current() === 'chat') chatPageMount(false); }
  function tapeChanged() { chatRefresh(); if (current() === 'security') render(); }
  document.addEventListener('keydown', (e) => {
    if (e.target.id === 'ch-q' && e.key === 'Enter') { e.preventDefault(); clearTimeout(CHAT.findT); const q = normQ(e.target.value); if (q && NET.ok) NET.ws.send(JSON.stringify({ t: 'find', q })); e.target.blur(); }
  });
  document.addEventListener('input', (e) => {
    if (e.target.id === 'ch-q') { CHAT.q = e.target.value; findPlayers(CHAT.q); const side = $('#ch-side'); if (side) side.innerHTML = chSide(); }
    if (e.target.id === 'of-time') { OFFER.time = e.target.value; OFFER.when = 'time'; document.querySelectorAll('.of-chip[data-g="when"]').forEach((b) => b.classList.remove('on')); e.target.closest('.of-time').classList.add('on'); }
  });


  // ---------- the intro film ----------
  // A short motion piece shown when someone opens the site: two players from China and the USA stake,
  // play a quick checkmate that the circuit checks move by move, the winner's ribbon pops, then a feature reel.
  // Colours: #1A120E #3A2418 #6B4A2E #A88462 #D5C4AE #4A4A46. Sounds are synthesised with Web Audio (no files).
  const INTRO = { el: null, run: 0, raf: 0 };
  const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const INTRO_PAL = ['#D5C4AE', '#A88462', '#6B4A2E', '#F3E6D0', '#3A2418', '#ffffff', '#C9A27A'];

  // ---- sound ----
  const SFX = { ctx: null, master: null, on: true, pad: null, noise: null };
  function sfxInit() {
    if (SFX.ctx) { if (SFX.ctx.state === 'suspended') SFX.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = SFX.ctx = new C();
    SFX.master = c.createGain(); SFX.master.gain.value = 0.6;
    const comp = c.createDynamicsCompressor(); SFX.master.connect(comp); comp.connect(c.destination);
    const buf = c.createBuffer(1, c.sampleRate, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    SFX.noise = buf;
  }
  function tone(f0, f1, dur, type = 'sine', vol = 0.3, delay = 0) {
    const c = SFX.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(SFX.master); o.start(t); o.stop(t + dur + 0.05);
  }
  function hiss(dur, f0, f1, q, vol, delay = 0) {
    const c = SFX.ctx, t = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = SFX.noise; f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(SFX.master); s.start(t); s.stop(t + dur + 0.05);
  }
  const SOUNDS = {
    pop: () => { tone(620, 1240, 0.06, 'sine', 0.22); tone(1240, 520, 0.14, 'sine', 0.12, 0.05); },
    tick: () => tone(2100, 1500, 0.035, 'triangle', 0.05),
    whoosh: () => hiss(0.55, 300, 3200, 0.9, 0.22),
    whooshDown: () => hiss(0.5, 2600, 280, 0.9, 0.18),
    thud: () => { tone(140, 42, 0.45, 'sine', 0.65); hiss(0.16, 260, 120, 1, 0.25); },
    tock: () => { hiss(0.05, 2600, 1800, 5, 0.4); tone(360, 190, 0.09, 'triangle', 0.22); },
    coin: () => { tone(1568, 0, 0.3, 'sine', 0.14); tone(2349, 0, 0.42, 'sine', 0.1, 0.07); },
    boom: () => { tone(95, 28, 1.3, 'sine', 0.8); hiss(0.7, 400, 90, 0.7, 0.35); tone(190, 60, 0.5, 'triangle', 0.15); },
    chime: () => [659.25, 987.77, 1318.5].forEach((f, i) => tone(f, 0, 0.9, 'sine', 0.09, i * 0.07)),
    win: () => {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => { tone(f, 0, 1.1 - i * 0.1, 'triangle', 0.15, i * 0.085); tone(f * 2, 0, 0.6, 'sine', 0.04, i * 0.085); });
      [261.63, 392, 523.25].forEach((f) => tone(f, 0, 1.8, 'sawtooth', 0.03, 0.45));
      hiss(1.2, 5000, 9000, 0.5, 0.05, 0.4);
    },
  };
  const play = (k, delay = 0) => {
    if (!SFX.on || !SFX.ctx) return;
    const f = () => { if (SFX.ctx.state !== 'running') return; try { SOUNDS[k](); } catch (e) {} };
    delay ? setTimeout(f, delay) : f();
  };
  function padStart() {
    if (!SFX.ctx || SFX.pad) return;
    const c = SFX.ctx, g = c.createGain(), lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 520; g.gain.value = 0.0001;
    const osc = [110, 164.81, 220.6].map((f, i) => { const o = c.createOscillator(); o.type = i === 2 ? 'sine' : 'sawtooth'; o.frequency.value = f; o.detune.value = (i - 1) * 7; o.connect(lp); o.start(); return o; });
    lp.connect(g); g.connect(SFX.master);
    g.gain.exponentialRampToValueAtTime(SFX.on ? 0.05 : 0.0001, c.currentTime + 2.5);
    SFX.pad = { g, osc };
  }
  function padStop() {
    const p = SFX.pad; if (!p) return; SFX.pad = null;
    const t = SFX.ctx.currentTime;
    p.g.gain.cancelScheduledValues(t); p.g.gain.setValueAtTime(Math.max(0.0001, p.g.gain.value), t); p.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    p.osc.forEach((o) => o.stop(t + 0.9));
  }
  function introSound(on) {
    SFX.on = on;
    if (on) sfxInit();
    if (SFX.pad) SFX.pad.g.gain.setTargetAtTime(on ? 0.05 : 0.0001, SFX.ctx.currentTime, 0.2);
    else if (on && INTRO.el && INTRO.el.classList.contains('run')) padStart();
    const b = INTRO.el && INTRO.el.querySelector('.in-snd');
    if (b) { b.classList.toggle('off', !on); b.setAttribute('aria-label', on ? 'Mute' : 'Sound on'); }
  }

  // ---- motion helpers ----
  function countUp(el, to, ms, tick) {
    if (!el) return;
    const t0 = performance.now(); let last = -1;
    const f = (t) => {
      const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3), v = Math.round(to * e);
      el.textContent = v.toLocaleString('en-US');
      if (tick && Math.floor(k * 12) !== last) { last = Math.floor(k * 12); play('tick'); }
      if (k < 1) requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  }
  /** Impact: a burst of short golden sparks flying out from the element (no ring). */
  function shock(el, at) {
    const w = document.createElement('div'); w.className = 'in-burst';
    if (at) { const b = at.getBoundingClientRect(); w.style.left = b.left + b.width / 2 + 'px'; w.style.top = b.top + b.height / 2 + 'px'; }
    const n = 16;
    for (let i = 0; i < n; i++) {
      const sp = document.createElement('i');
      sp.style.setProperty('--a', (i * 360 / n + Math.random() * 14 - 7).toFixed(1) + 'deg');
      sp.style.setProperty('--d', Math.round(160 + Math.random() * 170) + 'px');
      sp.style.animationDelay = Math.round(Math.random() * 60) + 'ms';
      w.appendChild(sp);
    }
    el.appendChild(w); setTimeout(() => w.remove(), 1100);
  }
  function shake(el, big) { el.classList.remove('shake', 'shake2'); void el.offsetWidth; el.classList.add(big ? 'shake2' : 'shake'); }
  function ibMove(bd, from, to) {
    const a = bd.querySelector(`[data-sq="${from}"]`), b = bd.querySelector(`[data-sq="${to}"]`);
    const pc = a && a.querySelector('.pc'); if (!pc) return;
    pc.style.transition = 'transform .5s cubic-bezier(.3,.9,.25,1)';
    pc.style.zIndex = 5;
    pc.style.transform = `translate(${b.offsetLeft - a.offsetLeft}px, ${b.offsetTop - a.offsetTop}px) scale(1.18)`;
    setTimeout(() => {
      const old = b.querySelector('.pc');
      if (old) { old.remove(); const sp = document.createElement('i'); sp.className = 'splash'; b.appendChild(sp); setTimeout(() => sp.remove(), 900); }
      pc.style.transition = 'transform .18s'; pc.style.transform = ''; pc.style.zIndex = '';
      b.appendChild(pc);
      bd.querySelectorAll('.last').forEach((x) => x.classList.remove('last'));
      a.classList.add('last'); b.classList.add('last');
      play('tock');
    }, 480);
  }
  /** Warm embers drifting up behind every scene. */
  function embers(el) {
    const cv = el.querySelector('.in-embers'), c = cv.getContext('2d');
    const dpr = Math.min(devicePixelRatio || 1, 2);
    let W = 0, H = 0;
    const size = () => { W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0); };
    size(); addEventListener('resize', size);
    const N = innerWidth < 600 ? 40 : 80, R = (a, b) => a + Math.random() * (b - a);
    const ps = Array.from({ length: N }, () => ({ x: R(0, W), y: R(0, H), r: R(0.6, 2.4), vy: R(0.15, 0.7), vx: R(-0.2, 0.2), a: R(0.15, 0.7), f: R(0.5, 2), col: INTRO_PAL[Math.floor(R(0, 3))] }));
    const step = (t) => {
      if (!el.isConnected) { removeEventListener('resize', size); return; }
      c.clearRect(0, 0, W, H);
      for (const p of ps) {
        p.y -= p.vy; p.x += p.vx + Math.sin(t / 1000 * p.f + p.r) * 0.2;
        if (p.y < -10) { p.y = H + 10; p.x = R(0, W); }
        c.globalAlpha = p.a * (0.6 + 0.4 * Math.sin(t / 400 * p.f));
        c.fillStyle = p.col; c.shadowColor = p.col; c.shadowBlur = 8;
        c.beginPath(); c.arc(p.x, p.y, p.r, 0, Math.PI * 2); c.fill();
      }
      INTRO.raf = requestAnimationFrame(step);
    };
    INTRO.raf = requestAnimationFrame(step);
  }

  function openIntro() {
    closeIntro(true);
    INTRO.run++;
    const you = { user: 'lin_wei', country: 'CN', rating: 1724 }, them = { user: 'jake_nyc', country: 'US', rating: 1698 };
    const el = document.createElement('div');
    el.id = 'intro'; el.className = 'intro'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Chess Arena intro');
    el.innerHTML = `
      <div class="in-bg" aria-hidden="true"><i class="glow g1"></i><i class="glow g2"></i><i class="glow g3"></i><div class="in-floor"></div><canvas class="in-embers"></canvas><div class="in-vignette"></div></div>
      <div class="in-prog" aria-hidden="true"><i></i></div>
      <div class="in-top"><button class="in-skip in-launch" data-intro-done>Launch App ${I.arrow}</button></div>
      <section class="sc sc1" data-n="1">
        <img class="in-logo" src="img/logo-full.png" alt="">
        <h1 class="in-title">${letters('Chess Arena')}</h1>
        <p class="in-tag"><span>Staked chess</span> <span>on X Layer.</span></p>
      </section>
      <section class="sc sc2" data-n="2">
        <p class="in-kicker">Two players · one stake</p>
        <div class="in-duel">
          <div class="in-p l">${av(you, 'xl')}<b>@${you.user}</b><small>${flag(you.country)}China</small><span class="in-chip">${I.usdt}50 USDT</span></div>
          <div class="in-vs">VS</div>
          <div class="in-p r">${av(them, 'xl')}<b>@${them.user}</b><small>${flag(them.country)}United States</small><span class="in-chip">${I.usdt}50 USDT</span></div>
        </div>
        <div class="in-pot">${I.lock}<span>Locked in escrow on X Layer</span><b>${I.usdt}<em class="in-c1">0</em> USDT</b></div>
      </section>
      <section class="sc sc3" data-n="3">
        <div class="in-match">
          <div class="in-bar">${av(them, 'sm')}<b>@${them.user}</b>${flag(them.country)}<span class="in-clk">2:57</span></div>
          <div class="in-board">${framed(board(fenGrid(START_FEN), { coords: false, cls: 'ib' }))}<div class="in-stamp">Checkmate</div></div>
          <div class="in-bar me">${av(you, 'sm')}<b>@${you.user}</b>${flag(you.country)}<span class="in-clk">2:51</span></div>
        </div>
        <div class="in-log"><div class="in-log-h">${I.chip}<b>MoveCheck</b><small>TapeOut circuit</small></div><ol id="in-log"></ol></div>
        <div class="in-win"><div class="in-rays"></div><div class="in-rb"><small>Checkmate · @${you.user} ${flag(you.country)}</small><b>You win</b><span class="in-amt">+${I.usdt}<em class="in-c2">0</em> USDT</span></div></div>
      </section>
      <section class="sc scdm" data-n="4">
        <p class="in-kicker">Private messages · end-to-end encrypted</p>
        <div class="dm-stage">
          <div class="dm-ph l"><div class="dm-sb"><b>21:04</b><span><i></i><i></i><i></i><em></em></span></div><div class="dm-ph-h">${av(them, 'sm')}<span><b>@${them.user} ${flag(them.country)}</b><small>${I.lock}end-to-end encrypted</small></span></div><div class="dm-feed" id="dm-l"><span class="dm-day">Yesterday</span><div class="dm-b old"><p>gg. That endgame was close</p></div><div class="dm-b me old"><p>Too close. Rematch soon</p></div><span class="dm-day">Today</span></div><div class="dm-in"><span>Message</span><i>${I.send}</i></div><em class="dm-who">${flag(you.country)}@${you.user}</em></div>
          <div class="dm-relay"><div class="dm-wire"></div><div class="dm-node">${I.chip}<b>TapeRelay</b><small>by TapeOut</small></div><div class="dm-pk" id="dm-pk"></div></div>
          <div class="dm-ph r"><div class="dm-sb"><b>21:04</b><span><i></i><i></i><i></i><em></em></span></div><div class="dm-ph-h">${av(you, 'sm')}<span><b>@${you.user} ${flag(you.country)}</b><small>${I.lock}end-to-end encrypted</small></span></div><div class="dm-feed" id="dm-r"><span class="dm-day">Yesterday</span><div class="dm-b me old"><p>gg. That endgame was close</p></div><div class="dm-b old"><p>Too close. Rematch soon</p></div><span class="dm-day">Today</span></div><div class="dm-in"><span>Message</span><i>${I.send}</i></div><em class="dm-who">${flag(them.country)}@${them.user}</em></div>
        </div>
        <div class="dm-seal"><span>${I.lock}<b>Sealed in the browser</b></span><span>X25519 · XChaCha20-Poly1305</span><span>The relay only sees ciphertext</span></div>
      </section>
      <section class="sc scgr" data-n="5">
        <p class="in-kicker">The Arena · group chat</p>
        <div class="gr-room">
          <div class="gr-h"><span class="gr-ic">${I.chat}</span><span><b>Arena</b><small>Group chat</small></span><span class="gr-on"><i></i><em class="in-c4">0</em> online</span></div>
          <div class="gr-ppl">${[['adaeze', 'KE'], ['sumi_ink', 'JP'], ['tobi_gm', 'GH'], ['mei_chen', 'CN'], ['kingslayer', 'US'], ['lucas_br', 'BR'], ['priya_k', 'IN']].map(([u, c], i) => `<span style="--p:${i}">${av({ user: u }, 'sm')}${flag(c)}</span>`).join('')}</div>
          <div class="gr-feed">
            <div class="gm" style="--m:0">${av({ user: 'adaeze' }, 'sm')}<p><b>@adaeze ${flag('KE')}</b>gm from Nairobi</p></div>
            <div class="gm" style="--m:1">${av({ user: 'sumi_ink' }, 'sm')}<p><b>@sumi_ink ${flag('JP')}</b>Anyone for blitz? 10 USDT</p></div>
            <div class="gm inv" style="--m:2"><span>${I.swords}<b>@tobi_gm ${flag('GH')}</b> CA-4K2M8P · ${I.usdt}10 · 1+0</span><i>Accept</i></div>
            <div class="gm" style="--m:3">${av({ user: 'mei_chen' }, 'sm')}<p><b>@mei_chen ${flag('CN')}</b>Accepted. gl hf</p></div>
          </div>
        </div>
      </section>
      <section class="sc sc4" data-n="6">
        <p class="in-kicker">What's inside</p>
        <div class="in-feats">
          <div class="in-f" style="--d:0"><h5>${I.lock}Chat · TapeRelay</h5>
            <div class="in-msgs">
              <div class="im" style="--m:0">${av(them, 'sm')}<p><b>@jake_nyc ${flag('US')}</b>Rematch at 21:00? 50 each<time>18:42</time></p></div>
              <div class="im me" style="--m:1"><p><b>@lin_wei ${flag('CN')}</b>Deal<time>18:42</time></p>${av(you, 'sm')}</div>
              <div class="im inv" style="--m:2"><span>${I.lock}Group chat + encrypted DMs</span><i>Open</i></div>
            </div></div>
          <div class="in-f" style="--d:1"><h5>${I.arrow}Slide to stake</h5>
            <div class="in-s2"><div class="s2-fill"></div><span>Slide to deposit 50 USDT</span><i>${I.arrow}</i></div>
            ${chevron([['You stake', '50'], ['Pot', '100'], ['Winner', '100']], 'USDT')}</div>
          <div class="in-f" style="--d:2"><h5>${I.chip}MoveCheck circuit</h5>
            <div class="in-gates">${'<i></i>'.repeat(60)}</div>
            <b class="in-g"><em class="in-c3">0</em> NAND gates</b><small>check every move</small></div>
          <div class="in-f" style="--d:3"><h5>${I.xlayer}Settles on X Layer</h5>
            <div class="in-pay"><span class="ip-pot">${I.lock}Pot ${I.usdt}100</span><span class="ip-arrow">${I.arrow}</span><span class="ip-to">${av(you, 'sm')}@lin_wei ${flag('CN')}</span></div>
            <div class="in-fee"><b>0%</b><small>fee at launch</small></div></div>
        </div>
      </section>
      <section class="sc sc5" data-n="7">
        <img class="in-logo sm" src="img/logo-full.png" alt="">
        <h2 class="in-big">${words('Play. Verify. Get paid.')}</h2>
        <p class="in-sub">Real-time staked chess on X Layer. Every move checked by a TapeOut circuit. Every private chat sealed by TapeRelay.</p>
        <button class="btn pri lg in-cta" data-intro-done>Launch App ${I.arrow}</button>
        ${powered()}
      </section>`;
    document.body.appendChild(el);
    document.body.classList.add('intro-on');
    INTRO.el = el;
    if (REDUCED) { el.querySelectorAll('.sc').forEach((x) => x.classList.toggle('on', x.dataset.n === '7')); el.classList.add('still'); return; }
    embers(el);
    // Play straight away. Browsers only allow sound once the visitor has interacted with the page,
    // so sound starts at the first tap, click or key press (and right away if the browser already allows it).
    SFX.on = true; sfxInit(); padStart();
    const unlock = () => { sfxInit(); padStart(); };
    ['pointerdown', 'keydown', 'touchstart'].forEach((ev) => addEventListener(ev, unlock, { once: true, capture: true }));
    // Wait for fonts and images so the first scene is seen from its first frame.
    const run = INTRO.run;
    let started = false;
    const begin = () => { if (started || INTRO.run !== run) return; started = true; playIntro(el, run); };
    if (document.readyState === 'complete') setTimeout(begin, 150);
    else { addEventListener('load', () => setTimeout(begin, 150), { once: true }); setTimeout(begin, 3500); }
  }
  /** Intro: text that starts as ciphertext and resolves into the message, as the receiver decrypts it. */
  function scrambleIn(node, text, ms) {
    const chars = Array.from(text), hexs = '0123456789abcdef', t0 = performance.now();
    const step = (t) => {
      const p = Math.min(1, (t - t0) / ms), n = Math.floor(p * chars.length);
      node.textContent = chars.slice(0, n).join('') + chars.slice(n).map((c) => (c === ' ' ? ' ' : hexs[(Math.random() * 16) | 0])).join('');
      if (p < 1 && node.isConnected) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  /** Intro: one private message leaves a phone, crosses TapeRelay as ciphertext, and is decrypted on the other phone. */
  function introDm(el, side, text, offer, ms = 700) {
    return new Promise((res) => {
      const from = el.querySelector(side === 'l' ? '#dm-l' : '#dm-r'), to = el.querySelector(side === 'l' ? '#dm-r' : '#dm-l');
      const card = (mine) => `<div class="dm-of"><div class="dm-of-h">${I.swords}<b>Match proposal</b></div><div class="dm-of-m">${I.usdt}<b>50</b><small>USDT each</small><span>${I.clock}21:00 · 3+2</span></div><div class="dm-of-f">${mine ? '<i class="dm-wait">Waiting for a reply…</i>' : '<i class="dm-acc">Accept</i>'}<em>${I.check}Agreed · starts in 2h 14m</em></div></div>`;
      const bubble = (mine) => { const b = document.createElement('div'); b.className = 'dm-b' + (mine ? ' me' : '') + (offer ? ' dm-card' : ''); b.innerHTML = offer ? card(mine) : '<p></p>'; return b; };
      const a = bubble(true); if (!offer) a.querySelector('p').textContent = text; from.appendChild(a); play('tick');
      const pk = el.querySelector('#dm-pk');
      pk.className = 'dm-pk'; void pk.offsetWidth; pk.style.animationDuration = ms + 'ms'; pk.className = 'dm-pk go-' + side;
      const hexs = '0123456789abcdef'; let k = 0;
      const iv = setInterval(() => { pk.textContent = '0x' + Array.from({ length: 10 }, () => hexs[(Math.random() * 16) | 0]).join(''); if (++k === 4) el.querySelector('.dm-node').classList.add('ping'); }, 60);
      setTimeout(() => {
        clearInterval(iv); el.querySelector('.dm-node').classList.remove('ping');
        const b = bubble(false); to.appendChild(b);
        if (!offer) scrambleIn(b.querySelector('p'), text, 420);
        play('pop'); res();
      }, ms);
    });
  }
  async function playIntro(el, run) {
    const alive = () => INTRO.run === run && el.isConnected;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const q = (s) => el.querySelector(s);
    const scene = (n) => {
      play('whoosh');
      el.querySelectorAll('.sc').forEach((s) => {
        const on = +s.dataset.n === n;
        if (!on && s.classList.contains('on')) { s.classList.add('out'); setTimeout(() => s.classList.remove('out'), 900); }
        s.classList.toggle('on', on);
      });
    };
    el.classList.add('run');
    // 1. the name
    scene(1);
    await wait(250); play('thud'); shock(el, q('.sc1 .in-logo')); shake(el);
    for (let i = 0; i < 11; i++) play('tick', 250 + i * 45);
    play('chime', 900);
    await wait(1700); if (!alive()) return;
    // 2. the stakes
    scene(2);
    play('pop', 380); play('pop', 460);
    await wait(750); play('thud'); shake(el, true); shock(el, q('.in-vs'));
    await wait(450); if (!alive()) return;
    q('.sc2').classList.add('lock'); play('whooshDown'); play('coin', 500); play('coin', 600);
    await wait(450); countUp(q('.in-c1'), 100, 700, true);
    await wait(1000); if (!alive()) return;
    // 3. the game
    scene(3); await wait(650);
    const bd = q('.ib'), log = q('#in-log');
    const MV = [['e2', 'e4', 'e4'], ['e7', 'e5', 'e5'], ['f1', 'c4', 'Bc4'], ['b8', 'c6', 'Nc6'], ['d1', 'h5', 'Qh5'], ['g8', 'f6', 'Nf6??'], ['h5', 'f7', 'Qxf7#']];
    for (let i = 0; i < MV.length; i++) {
      if (!alive()) return;
      const [a, b, san] = MV[i];
      ibMove(bd, a, b);
      setTimeout(() => {
        const li = document.createElement('li');
        li.innerHTML = `<span>${Math.floor(i / 2) + 1}${i % 2 ? '…' : '.'}</span><b>${san}</b><em>${I.check}ok</em>`;
        log.appendChild(li);
      }, 520);
      await wait(i === MV.length - 2 ? 700 : 470);
    }
    await wait(250); if (!alive()) return;
    bd.querySelector('[data-sq="e8"]').classList.add('chk');
    q('.sc3').classList.add('mate'); play('boom'); shake(el, true); shock(el, q('.in-board'));
    await wait(800); if (!alive()) return;
    q('.sc3').classList.add('won');
    play('win');
    celebrate('win', '', { banner: false, palette: INTRO_PAL });
    countUp(q('.in-c2'), 100, 1000, true);
    await wait(2000); if (!alive()) return;
    // 4. private messages: two players agree a time and a stake, sealed end to end over TapeRelay
    FX.parts = []; if (FX.ctx) FX.ctx.clearRect(0, 0, FX.cv.width, FX.cv.height); // the win confetti ends with its scene
    scene(4);
    await wait(550); if (!alive()) return;
    for (const [side, text] of [['l', 'Rematch tonight? 50 each'], ['r', 'Deal. 21:00, 3+2']]) {
      await introDm(el, side, text); if (!alive()) return; await wait(150);
    }
    await introDm(el, 'l', null, true); if (!alive()) return;
    await wait(350); if (!alive()) return;
    q('#dm-r .dm-acc').classList.add('press'); play('pop');
    await wait(250); if (!alive()) return;
    el.querySelectorAll('.dm-of').forEach((x) => x.classList.add('ok')); q('.scdm').classList.add('agreed'); play('chime'); shock(el, q('.dm-node'));
    await wait(1200); if (!alive()) return;
    // 5. the group chat
    scene(5);
    countUp(q('.in-c4'), 24, 900);
    [0, 1, 2, 3, 4, 5, 6].forEach((i) => play('tick', 250 + i * 70));
    [0, 1, 2, 3].forEach((m) => play('pop', 550 + m * 330));
    await wait(2700); if (!alive()) return;
    // 6. the feature reel
    scene(6);
    [0, 1, 2, 3].forEach((d) => play('pop', 350 + d * 180));
    [0, 1, 2].forEach((m) => play('tick', 1000 + m * 550));
    countUp(q('.in-c3'), 4130, 1300);
    await wait(3300); if (!alive()) return;
    // 7. launch
    scene(7); play('chime', 300); play('pop', 1050);
  }
  function closeIntro(instant) {
    const el = INTRO.el; if (!el) return;
    INTRO.run++; INTRO.el = null;
    cancelAnimationFrame(INTRO.raf);
    document.body.classList.remove('intro-on');
    store.set('ca.introSeen', '1');
    if (SFX.ctx) padStop();
    if (instant === true) { el.remove(); return; }
    play('whoosh');
    el.classList.add('bye');
    setTimeout(() => el.remove(), 750);
    window.scrollTo(0, 0);
  }

  // ---------------- Privy ----------------
  // privy.js mounts Privy's SDK and fires "privy-state" whenever sign-in or the wallet changes.
  const shortAddr = (a) => a.slice(0, 6) + '…' + a.slice(-4);
  /** An address that links to the X Layer explorer. */
  function addrA(a) { if (!a) return '—'; const c = CH(); return c && c.explorer ? `<a href="${c.explorer}/address/${a}" target="_blank" rel="noopener">${shortAddr(a)} ↗</a>` : shortAddr(a); }
  // ---------------- real stakes on X Layer ----------------
  // The server says whether stakes are real (hello-ok.chain). The player's wallet only signs; the arena pays gas.
  function CH() { return NET.chain && NET.chain.enabled ? NET.chain : null; }
  const txUrl = (h) => (CH() && CH().explorer ? CH().explorer + '/tx/' + h : '');
  function txA(h, label) {
    if (!h) return '';
    const u = txUrl(h), l = label || h.slice(0, 8) + '…' + h.slice(-6);
    return u ? `<a href="${u}" target="_blank" rel="noopener" class="tx-a">${l} ↗</a>` : `<span class="mono" title="${h}">${l}</span>`;
  }
  function settleKv(m) {
    const st = m && m.result && m.result.settle;
    if (!st) return m && m.onchain ? '<b class="hash">waiting for the stakes…</b>' : '<b class="good-t">Signed for the escrow ✓</b>';
    if (st.status === 'pending') return '<b class="row" style="gap:6px"><span class="spin"></span>Paying out on X Layer…</b>';
    if (st.status === 'done') return `<b class="good-t">Settled ✓ ${txA(st.tx)}</b>`;
    return '<b class="bad-t">Payout pending a retry</b>';
  }
  function settleLine(m) {
    const st = m && m.result && m.result.settle;
    if (!m || !m.onchain) return ' Payouts are simulated on this server.';
    if (!st || st.status === 'pending') return ' The escrow on X Layer is paying out now.';
    if (st.status === 'done') return ` Paid by the escrow contract on ${esc(CH() ? CH().name : 'X Layer')}: ${txA(st.tx, 'view the payout')}.`;
    return ' The payout did not go through yet; the signed result is kept so it can be settled again.';
  }
  function signer() {
    const P = window.CAPrivy;
    if (P && P.authenticated && P.address && P.signTypedData) return { address: P.address, sign: (td) => P.signTypedData(td) };
    const T = window.CAPrivyTest;
    if (TEST_AUTH && T && T.address) return { address: T.address, sign: (td) => T.signTypedData(td) };
    const Gw = window.CAGuest;
    if (!PRIVY_ON && S.wallet && Gw && Gw.address) return { address: Gw.address, sign: (td) => Gw.signTypedData(td) };
    return null;
  }
  function setBal(n) {
    ME.usdt = n;
    // First time we see this wallet empty: credit the free test USDT ourselves, no button needed.
    const afKey = 'ca.af.' + (ME.address || '').toLowerCase();
    if (n === 0 && CH() && S.wallet && ME.address && NET.ok && store.get(afKey) !== '1') {
      store.set(afKey, '1'); S.fauceting = true; S.autoFaucet = true;
      NET.ws.send(JSON.stringify({ t: 'faucet', address: ME.address }));
    }
    document.querySelectorAll('.wallet-chip .bal').forEach((b) => { b.innerHTML = I.usdt + fmt$(n); });
    document.querySelectorAll('[data-bal]').forEach((b) => { b.textContent = fmt$(n); });
    if (current() === 'escrow' && !S.signing) render();
    else if (!S.fauceting && document.querySelector('.faucet-row [data-act="faucet"][disabled]')) render();
  }
  /** After sign-in or setup, go back to what the player was doing (an invite link, Play now). */
  function afterSignIn() {
    const back = sstore.get('ca.after');
    if (!back) return false;
    sstore.set('ca.after', '');
    if (back === 'quick') { go('lobby'); setTimeout(() => { const q = $('[data-act="quick"]'); if (q) q.click(); }, 400); return true; }
    location.hash = back;
    return true;
  }
  /** A starting username from the Privy account, so setup is one tap. */
  function suggestUser() {
    const P = window.CAPrivy || {};
    const raw = (P.name || (P.email || '').split('@')[0] || '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 16);
    return raw.length >= 3 ? raw : '';
  }
  const TEST_AUTH = store.get('ca.testauth') === '1'; // automated browser tests sign in without Privy
  // Privy sign-in (Google). guest-wallet.js is only a fallback when Privy is switched off.
  const PRIVY_ON = true;
  function useGuest() {
    const Gw = window.CAGuest;
    if (PRIVY_ON || !Gw || (TEST_AUTH && window.CAPrivyTest)) return false;
    const changed = ME.address !== Gw.address;
    ME.address = Gw.address; ME.walletKind = 'Guest wallet';
    if (changed && S.wallet) { fetchBalance(); if (['lobby', 'create', 'join', 'security', 'escrow'].includes(current())) render(); }
    return true;
  }
  function guestSignIn(el) {
    if (!window.CAGuest) { el.disabled = true; el.innerHTML = '<span class="spin"></span> Creating your wallet…'; S.guestWaiting = true; return; }
    S.wallet = true; store.set('ca.wallet', '1');
    useGuest();
    fetchBalance(); // a new wallet is empty, so this also credits the free test USDT
    toast('Wallet ready');
    if (!saved.user) return go('onboarding');
    if (!afterSignIn()) go('lobby');
  }
  addEventListener('guest-wallet', () => {
    if (S.guestWaiting) { S.guestWaiting = false; const b = $('[data-act="privy"]'); if (b) return guestSignIn(b); }
    useGuest();
  });
  /** Sign-in never became ready (blocked, offline or a bad deploy): say so instead of spinning forever. */
  function loginTimedOut() {
    const P = window.CAPrivy;
    if (!S.loggingIn || S.loginOpened || (P && P.ready)) return;
    S.loggingIn = false; S.loginFailed = true;
    const btn = $('[data-act="privy"]'); if (btn) { btn.disabled = false; btn.textContent = 'Try again'; }
    toast('Sign-in did not load', 'warn', 'Check your connection, turn off any ad blocker for this site, then try again.', { life: 12000 });
  }
  let privyWas = null;
  async function privyServerAuth() {
    const P = window.CAPrivy;
    if (!P || !P.authenticated || !NET.ok) return;
    try { const token = await P.getAccessToken(); if (token && NET.ok) NET.ws.send(JSON.stringify({ t: 'auth', token })); } catch (e) {}
  }
  function onPrivy() {
    S.loggingIn = false;
    const btn = $('[data-act="privy"]'); if (btn) { btn.disabled = false; btn.innerHTML = PV_IC + 'Continue with Google'; }
    toast('Signed in with Privy');
    if (!saved.user) return go('onboarding');
    if (!afterSignIn()) go('lobby');
  }
  async function fetchBalance() {
    if (!ME.address) return;
    if (CH()) { if (NET.ok) NET.ws.send(JSON.stringify({ t: 'balance', address: ME.address })); return; }
    if (NET.chain === undefined && LIVE_SITE) return; // wait for the server to say which chain
    try {
      const data = '0x70a08231' + ME.address.slice(2).toLowerCase().padStart(64, '0');
      const r = await fetch('https://xlayer.drpc.org', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: '0x1E4a5963aBFD975d8c9021ce480b42188849D41d', data }, 'latest'] }) });
      const j = await r.json();
      if (j.result) { ME.usdt = Number(BigInt(j.result)) / 1e6; document.querySelectorAll('.wallet-chip .bal').forEach((b) => { b.innerHTML = I.usdt + fmt$(ME.usdt); }); }
    } catch (e) {}
  }
  addEventListener('privy-state', () => {
    const P = window.CAPrivy;
    if (!P || !P.ready) return;
    if (!P.authenticated && TEST_AUTH && window.CAPrivyTest) return; // automated tests sign with a test wallet
    const addrChanged = P.address !== ME.address;
    ME.address = P.address; ME.email = P.email; ME.walletKind = P.walletKind;
    if (P.authenticated) {
      S.wallet = true; store.set('ca.wallet', '1');
      if (privyWas !== true) privyServerAuth();
      if (S.loggingIn || current() === 'signin') onPrivy();
      else if (addrChanged && ['lobby', 'create', 'join', 'security'].includes(current())) render();
      if (addrChanged) fetchBalance();
    } else {
      if (S.wallet && !TEST_AUTH) { S.wallet = false; store.set('ca.wallet', '0'); if (privyWas === true || ['lobby', 'create', 'join', 'security', 'onboarding'].includes(current())) render(); }
      if (S.loggingIn && !S.loginOpened) { S.loginOpened = true; P.login(); }
    }
    privyWas = P.authenticated;
  });

  // ---------------- boot ----------------
  window.addEventListener('hashchange', () => transition(() => { render(); window.scrollTo(0, 0); }));
  if (!location.hash) history.replaceState(null, '', '#/' + current());
  // The intro plays on the first visit only (it can be replayed from the landing page and the footer).
  const introFirst = current() === 'landing' && !/[?&]nointro/.test(location.search) && store.get('ca.introSeen') !== '1';
  if (TEST_AUTH && window.CAPrivyTest) { ME.address = window.CAPrivyTest.address; ME.walletKind = 'Test wallet'; }
  else useGuest();
  render();
  if (jp() && !introFirst) showLoader(); else document.getElementById('loader').hidden = true;
  islandInit();

  chatInit();
  if (introFirst) openIntro();
  netConnect();
  netBadge();
  window.__celebrate = celebrate;
})();
