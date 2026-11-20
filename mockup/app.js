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
  I.privy = '<svg class="tk" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="16" fill="currentColor" opacity=".16"/><path d="M11 23V9h6a4.5 4.5 0 0 1 0 9h-3.2v5z" fill="currentColor"/></svg>';
  I.mail = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>';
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
  const av = (p, cls = '') => `<img class="av ${cls}" src="${p.avatar || dice(p.user)}" alt="" loading="lazy">`;

  // Countries: every ISO region, named by the browser, with flags from flagcdn.
  const CODES = 'AF AL DZ AD AO AG AR AM AU AT AZ BS BH BD BB BY BE BZ BJ BT BO BA BW BR BN BG BF BI CV KH CM CA CF TD CL CN CO KM CG CD CR CI HR CU CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FJ FI FR GA GM GE DE GH GR GD GT GN GW GY HT HN HK HU IS IN ID IR IQ IE IL IT JM JP JO KZ KE KI KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MR MU MX FM MD MC MN ME MA MZ MM NA NR NP NL NZ NI NE NG KP MK NO OM PK PW PS PA PG PY PE PH PL PT PR QA RO RU RW KN LC VC WS SM ST SA SN RS SC SL SG SK SI SB SO ZA KR SS ES LK SD SR SE CH SY TW TJ TZ TH TL TG TO TT TN TR TM TV UG UA AE GB US UY UZ VU VA VE VN YE ZM ZW'.split(' ');
  let regionName = (c) => c;
  try { const dn = new Intl.DisplayNames(['en'], { type: 'region' }); regionName = (c) => dn.of(c) || c; } catch (e) {}
  const COUNTRIES = CODES.map((c) => ({ c, n: regionName(c) })).sort((a, b) => a.n.localeCompare(b.n));
  const flag = (c) => `<img class="flag" src="https://flagcdn.com/w40/${c.toLowerCase()}.png" alt="" loading="lazy">`;

  let saved = {};
  try { saved = JSON.parse(store.get('ca.profile') || '{}') || {}; } catch (e) {}
  let guest = ''; try { guest = sessionStorage.getItem('ca.guest') || ''; if (!guest) { guest = 'guest_' + (1000 + Math.floor(Math.random() * 9000)); sessionStorage.setItem('ca.guest', guest); } } catch (e) { guest = 'guest'; }
  const ME = { user: saved.user || guest, country: saved.country || 'GH', avatar: saved.avatar || '', rating: 1580 };
  const OPP = { user: 'kingslayer', country: 'NG', rating: 1640 };
  const TAKEN = ['kingslayer', 'adaeze', 'tobi_gm', 'sumi_ink', 'oyelowo', 'magnus', 'admin', 'chessarena'];
  const MATCHES = [
    { id: 'CA-7F3K9Q', stake: 50, tc: '5+0', user: 'kingslayer', country: 'NG', rating: 1640, st: 'wait' },
    { id: 'CA-2N8P4A', stake: 100, tc: '3+2', user: 'adaeze', country: 'KE', rating: 1712, st: 'ready' },
    { id: 'CA-9K1X7R', stake: 250, tc: '10+0', user: 'tobi_gm', country: 'GH', rating: 1890, st: 'live' },
    { id: 'CA-4H6M2T', stake: 25, tc: '1+0', user: 'sumi_ink', country: 'JP', rating: 1502, st: 'wait' },
    { id: 'CA-8Q3W5E', stake: 500, tc: '5+3', user: 'oyelowo', country: 'ZA', rating: 2011, st: 'done' },
  ];
  const BADGE = { wait: 'Waiting', ready: 'Ready', live: 'In progress', done: 'Settled' };
  const STAKES = [10, 25, 50, 100, 250, 500];
  const fee = (s) => +(s * 2 * 0.025).toFixed(2);
  const fmt$ = (n) => n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const tk = (t = S.token) => (t === 'USDC' ? I.usdc : I.usdt);
  const money = (n, t = S.token) => tk(t) + fmt$(n) + ' ' + t;
  const back = () => `<a data-go="lobby" class="row backlink"><span style="width:14px">${I.back}</span>Back to lobby</a>`;

  function matchesCard() {
    if (NET.ok) {
      const list = NET.lobby.map((m) => {
        const h = m.host || { user: 'guest', country: 'GH' };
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
    return `<section class="card" id="mcard">${cardH('Open matches', '', `<div class="seg sm"><button class="on">All</button><button>Open</button><button>Live</button></div>`)}
      <div class="mlist">${MATCHES.map((m) => `
        <div class="mitem">${av(m)}
          <div class="mi-txt"><span class="id">${m.id}</span><small>${flag(m.country)}@${m.user} · ${m.rating} · ${m.tc}</small></div>
          <div class="mi-r"><b class="amt">${I.usdt}${fmt$(m.stake)}</b><span class="badge ${m.st}">${BADGE[m.st]}</span></div>
        </div>`).join('')}</div>
    </section>`;
  }
  function signedIn() {
    return `<div class="who">${av(ME)}<div><b>@${ME.user} ${flag(ME.country)}</b><small>${regionName(ME.country)} · Rating ${ME.rating}</small></div></div>
      <div class="wallet-chip"><span class="wc-dot"></span>Privy wallet<span class="mono">0x7a3…91c</span><span class="sp"></span><span class="bal">${I.usdt}2,480.50</span></div>`;
  }
  const pcard = (p, side, extra = '') => `<div class="pcard">${av(p, 'lg')}<b>@${p.user}</b><small>${flag(p.country)}${p.rating} · ${side}</small>${extra}</div>`;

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
    landing() {
      return `<section class="card hero">
        <div>
          <span class="eyebrow">Skill, not luck</span>
          <h2 class="display">Bet on yourself.<br>Win in Chess Arena.</h2>
          <p class="lead">Stake USDT or USDC and play in real time. TapeOut circuits on X Layer check every move and the final result on-chain, so nobody can cheat, and the prize goes to the winner only once the result is verified.</p>
          <div class="row"><button class="btn pri lg" data-go="${S.wallet ? 'create' : 'signin'}">Create Match</button><button class="btn ghost lg" data-go="${S.wallet ? 'join' : 'signin'}">Join Match</button></div>
          <div class="chips"><span class="chip">${I.xlayer}Settles on X Layer</span><span class="chip">${I.usdt}Stakes in USDT</span><span class="chip">${I.usdc}or USDC</span><span class="chip">${I.chip}Verified by TapeOut</span></div>
        </div>
        <div class="hero-r">
          <div class="hero-board"><img class="hero-sticker" src="img/logo-full.png" alt="">${framed(board(fenGrid(MID_FEN), { marks: { last: ['g1', 'g8'] } }))}</div>
          <div class="hero-stats"><div><b>12,840</b><small>Matches settled</small></div><div><b>${I.usdt}1.42M</b><small>Paid out</small></div><div><b>418k</b><small>Moves verified</small></div></div>
        </div>
      </section>
      <section class="feat3 feat4">
        ${[['Stake', 'Both players lock the same stake in USDT or USDC. OKB covers gas.'],
          ['Play', 'Real-time chess. Every move is signed by the player who made it.'],
          ['Verify', 'TapeOut NAND and LATCH circuits hold the board and check every move and the result on-chain.'],
          ['Get paid', 'Only a verified result releases the prize. No trusted referee, no cheating.']]
          .map(([t, d], i) => `<div class="card feat"><span class="feat-ic">${i + 1}</span><div><h3>${t}</h3><p>${d}</p></div></div>`).join('')}
      </section>`;
    },

    signin() {
      return `<div class="center"><section class="card form-card auth">
        <img class="auth-logo" src="img/logo-full.png" alt="Chess Arena">
        <h2>Welcome to the Arena</h2>
        <p class="muted">Sign in or create an account to stake and play.</p>
        <button class="btn pri lg block" data-act="privy">${I.privy} Continue with Privy</button>
        <p class="note">Privy signs you in and creates a secure wallet for you on X Layer. There's no seed phrase to manage.</p>
      </section></div>`;
    },

    onboarding() {
      return `<div class="center"><section class="card form-card ob">
        ${cardH('Create your profile', '')}
        <div class="ob-top"><img id="ob-av" class="av xl" src="${ME.avatar || dice(ME.user)}" alt=""><div><b>Your avatar</b><small>Pick one below or upload your own photo.</small></div></div>
        <div class="av-grid" id="av-grid">${avGrid()}</div>
        <div class="row ob-actions"><button type="button" class="btn ghost sm" data-act="shuffle">Shuffle avatars</button><label class="btn ghost sm">Upload photo<input type="file" accept="image/*" id="av-file" hidden></label></div>
        <label class="field"><span>Username</span><span class="at-wrap"><b>@</b><input id="ob-user" class="input" value="${ME.user}" maxlength="20" autocomplete="off" spellcheck="false"></span></label>
        <p class="note ok" id="ob-user-msg" style="margin:-4px 0 12px">@${ME.user} is available</p>
        <div class="field"><span>Country</span>${countryPicker()}</div>
        <button class="btn pri block" data-act="finish">Finish setup</button>
        <p class="note">Your country is shown on your profile and used for fair play.</p>
      </section></div>`;
    },

    lobby() {
      return `<div class="split">
        <section class="card">${cardH('Quick actions', '')}
          ${signedIn()}
          <div class="tabs"><button class="btn pri sm" data-go="create">Create Match</button><button class="btn ghost sm" data-go="join">Join Match</button><button class="btn ghost sm" data-go="tournaments">Tournaments</button></div>
          <label class="field"><span>Join by match ID</span><input class="input mono" id="lobby-id" placeholder="CA-7F3K9Q" autocomplete="off"></label>
          <button class="btn pri block" data-act="find">Find match</button>
          <button class="btn ghost block" style="margin-top:8px" data-act="practice">Practice against the bot</button>
          <div class="hr"></div>
          <div class="row" style="justify-content:space-between"><div><small class="muted">Record</small><div><b>14W</b> · 6L · 2D</div></div><div style="text-align:right"><small class="muted">Net winnings</small><div class="row" style="color:var(--good);font-weight:700;gap:4px;justify-content:flex-end">+${I.usdt}1,240.00</div></div></div>
        </section>
        ${matchesCard()}
      </div>`;
    },

    create() {
      return `<div class="split">
        <section class="card">${cardH('New match', '')}
          ${signedIn()}
          <div class="field" style="margin-top:16px"><span>Stake per player</span><div class="stake-grid" data-group="stake">${STAKES.map((v) => `<button type="button" data-v="${v}" class="${v === S.stake ? 'on' : ''}">${tk()}${fmt$(v)}</button>`).join('')}</div></div>
          <label class="field"><span>Or a custom amount</span><span class="at-wrap">${tk()}<input id="stake-custom" class="input" inputmode="decimal" placeholder="e.g. 1,000"></span></label>
          <div class="field"><span>Token</span><div class="seg" data-group="token"><button class="${S.token === 'USDT' ? 'on' : ''}" data-v="USDT">${I.usdt}USDT</button><button class="${S.token === 'USDC' ? 'on' : ''}" data-v="USDC">${I.usdc}USDC</button></div></div>
          <div class="field"><span>Time control</span><div class="seg" data-group="tc">${['1+0', '3+2', '5+0', '10+0'].map((v) => `<button data-v="${v}" class="${v === S.tc ? 'on' : ''}">${v}</button>`).join('')}</div></div>
          <div class="field"><span>Your colour</span><div class="seg" data-group="color">${[['w', 'White'], ['r', 'Random'], ['b', 'Black']].map(([v, n]) => `<button data-v="${v}" class="${(S.color || 'w') === v ? 'on' : ''}">${n}</button>`).join('')}</div></div>
          <div class="sum" id="sum"></div>
          <button class="btn pri block" style="margin-top:14px" data-act="gen">Generate Match ID</button>
          <div id="gen-out"></div>
          <p class="note">A new unique ID is generated every time.</p>
        </section>
        ${matchesCard()}
      </div>`;
    },

    join() {
      const id = (routeParam() || '').toUpperCase();
      const lm = NET.ok ? NET.lobby.find((x) => x.id === id) : null;
      const m = lm ? { user: (lm.host || {}).user || 'guest', country: (lm.host || {}).country || 'GH', avatar: (lm.host || {}).avatar, rating: 1500, stake: lm.stake, token: lm.token, tc: lm.tc, you: lm.hostColor === 'w' ? 'Black' : 'White' }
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
      const T = [
        { name: 'X Layer Rapid Cup', fee: 100, tok: 'USDC', pool: 12800, players: '96 / 128', st: 'wait', when: 'Starts in 2h 14m', fmt: 'Knockout · 10+0' },
        { name: 'Arena Weekly Blitz', fee: 25, tok: 'USDT', pool: 3200, players: '128 / 128', st: 'live', when: 'Round 3 of 7', fmt: 'Swiss · 3+2' },
        { name: 'Lagos Night Bullet', fee: 10, tok: 'USDT', pool: 640, players: '44 / 64', st: 'wait', when: 'Starts in 46m', fmt: 'Arena · 1+0' },
        { name: 'Grandmaster Invitational', fee: 500, tok: 'USDC', pool: 30000, players: '16 / 16', st: 'done', when: 'Finished', fmt: 'Round robin · 15+10' },
      ];
      const P = [
        { user: 'tobi_gm', country: 'GH', s: 1 }, { user: 'sumi_ink', country: 'JP', s: 0 }, { user: 'adaeze', country: 'KE', s: 1 }, { user: 'oyelowo', country: 'ZA', s: 0 },
        { user: 'kingslayer', country: 'NG', s: 0 }, { user: ME.user, country: ME.country, avatar: ME.avatar, s: 1 }, { user: 'magnus_fan', country: 'NO', s: 1 }, { user: 'rook_lift', country: 'IN', s: 0 },
      ];
      const pl = (p, sc) => `<div class="bk-p ${sc ? 'win' : ''}">${av(p, 'sm')}<span>@${p.user}</span>${flag(p.country)}<b>${sc}</b></div>`;
      const pair = (a, b, sa, sb) => `<div class="bk-m">${pl(a, sa)}${pl(b, sb)}</div>`;
      return `<div class="split tour">
        <section class="card">${cardH('Tournaments', '', `<div class="seg sm"><button class="on">All</button><button>Open</button><button>Live</button></div>`)}
          <div class="mlist">${T.map((t, k) => `
            <div class="mitem titem ${k === 0 ? 'sel' : ''}">
              <span class="t-ic">${I.trophy}</span>
              <div class="mi-txt"><b>${t.name}</b><small>${t.fmt} · ${t.when}</small><small>Entry ${tk(t.tok)}${fmt$(t.fee)} ${t.tok} · ${t.players} players</small></div>
              <div class="mi-r"><small class="muted">Prize pool</small><b class="amt">${tk(t.tok)}${fmt$(t.pool)}</b><span class="badge ${t.st}">${{ wait: 'Registering', live: 'Live', done: 'Finished' }[t.st]}</span></div>
            </div>`).join('')}</div>
        </section>
        <section class="card stack">
          ${cardH('X Layer Rapid Cup', '', '<span class="badge wait">Registering</span>')}
          <div class="box">
            <div class="kv"><small>Entry fee</small><b>${money(100, 'USDC')}</b></div>
            <div class="kv"><small>Prize pool</small><b>${money(12800, 'USDC')}</b></div>
            <div class="kv"><small>Payouts</small><b>1st 50% · 2nd 25% · 3rd–4th 12.5%</b></div>
            <div class="kv"><small>Format</small><b>128 players · knockout · 10+0</b></div>
            <div class="kv"><small>Anti-cheat</small><b class="row" style="gap:6px;justify-content:flex-end">${I.chip}Every move verified by TapeOut</b></div>
          </div>
          <div class="bk">
            <div class="bk-col"><small>Quarterfinals</small>${pair(P[0], P[1], 1, 0)}${pair(P[2], P[3], 1, 0)}${pair(P[4], P[5], 0, 1)}${pair(P[6], P[7], 1, 0)}</div>
            <div class="bk-col"><small>Semifinals</small>${pair(P[0], P[2], '–', '–')}${pair(P[5], P[6], '–', '–')}</div>
            <div class="bk-col"><small>Final</small><div class="bk-m bk-tbd"><div class="bk-p"><span>Winner SF1</span></div><div class="bk-p"><span>Winner SF2</span></div></div></div>
          </div>
          <button class="btn pri block" data-act="register">Register · pay 100 USDC</button>
          <p class="note">The platform keeps 5% of entry fees. Prizes are paid from the pool only after the TapeOut circuits confirm each result.</p>
        </section>
      </div>`;
    },

    waiting() {
      const g = G(), link = inviteLink(g.id);
      return `<section class="card stack">
        ${back()}
        <div class="idbox"><div><small>Match ID</small><b id="match-id">${g.id}</b></div><span class="sp"></span><button class="btn ghost sm" data-copy="${g.id}">${I.copy} Copy</button></div>
        <div class="players">
          ${pcard(g.me, colorName(g.me.color), connBadge(g.me))}
          <div class="vs">VS</div>
          ${g.opp ? pcard(g.opp, colorName(g.opp.color), connBadge(g.opp)) : `<div class="pcard ghosted"><span class="av lg ghost-av">?</span><b>Opponent</b><small>Waiting to join…</small><span class="badge wait">Not connected</span></div>`}
        </div>
        <div class="box"><div class="kv"><small>Stake</small><b>${money(g.stake, g.token)} each · pot ${money(g.stake * 2, g.token)}</b></div><div class="kv"><small>Time control</small><b>${g.tc}</b></div></div>
        <label class="field"><span>Invite link</span><span class="at-wrap"><input class="input mono" id="invite" readonly value="${link}"><button type="button" class="btn ghost sm" data-copy="${link}" style="margin-right:4px">${I.copy}</button></span></label>
        <div class="row">
          ${g.online ? '<button class="btn quiet" data-act="cancel">Cancel match</button>' : ''}
          <span class="sp"></span>
          <button class="btn pri" disabled>Start Game</button>
        </div>
        <p class="note">${g.online ? 'Send the link or the match ID to your opponent. This page moves on by itself when they join.' : 'The game server is offline, so this is a preview. <a data-go="opponent">Simulate the opponent joining →</a>'}</p>
      </section>`;
    },

    opponent() {
      const g = G(), opp = g.opp || { ...OPP, color: 'b' };
      return `<section class="card stack">
        ${back()}
        <div class="row"><h2 style="font-family:var(--fh);font-size:22px">Opponent connected</h2><span class="badge ok">Live</span></div>
        <p class="muted">Deposit your stake to lock the game. The match starts when both stakes are in.</p>
        <div class="players">
          ${pcard(g.me, colorName(g.me.color), connBadge(g.me))}
          <div class="vs">VS</div>
          ${pcard(opp, colorName(opp.color), connBadge(opp))}
        </div>
        <div class="box"><div class="kv"><small>Stake</small><b>${money(g.stake, g.token)} each</b></div><div class="kv"><small>Pot</small><b>${money(g.stake * 2, g.token)}</b></div><div class="kv"><small>Time control</small><b>${g.tc}</b></div><div class="kv"><small>Match ID</small><b class="mono">${g.id}</b></div></div>
        <div class="row"><button class="btn pri" data-go="escrow">Go to deposit ${I.arrow}</button>${g.online ? '<button class="btn quiet" data-act="cancel">Cancel match</button>' : ''}</div>
      </section>`;
    },

    escrow() {
      const g = G(), opp = g.opp || { ...OPP, color: 'b' };
      const mine = g.online && !!g.me.deposited, theirs = g.online && !!opp.deposited;
      const step = (n, txt) => `<li class="${mine ? 'done' : n === 1 ? 'on' : ''}"><i>${mine ? '✓' : n}</i>${txt}</li>`;
      return `<section class="card stack">
        <div class="row"><span class="pill">${tk(g.token)}Stake: ${fmt$(g.stake)} ${g.token} each</span><span class="muted mono row" style="font-size:12px;gap:6px">${I.xlayer}Arena escrow · X Layer</span></div>
        <div class="grid2">
          <div class="pcard left">
            <div class="who">${av(g.me)}<div><b>Your deposit</b><small>Status: <span id="my-st" class="badge ${mine ? 'ok' : 'wait'}">${mine ? 'Confirmed' : 'Pending'}</span></small></div></div>
            <ol class="steps" id="my-steps">${step(1, `Approve ${tk(g.token)}${g.token} spending`)}${step(2, `Deposit ${fmt$(g.stake)} ${g.token} into escrow`)}${step(3, 'Confirmed on X Layer')}</ol>
            <button class="btn pri block" id="dep-btn" data-act="deposit" ${mine ? 'disabled' : ''}>${mine ? I.check + ' Deposited' : `Deposit ${fmt$(g.stake)} ${g.token}`}</button>
            <p class="note" id="my-tx">${g.online ? 'Deposits are simulated for now. The real escrow on X Layer comes next.' : 'Your Privy wallet asks you to approve. Gas is paid in OKB.'}</p>
          </div>
          <div class="pcard left">
            <div class="who">${av(opp)}<div><b>@${opp.user}'s deposit</b><small>Status: <span id="op-st" class="badge ${theirs ? 'ok' : 'wait'}">${theirs ? 'Confirmed' : 'Not yet'}</span></small></div></div>
            <p class="muted" id="op-note" style="font-size:13px;margin-top:14px">${theirs ? 'Their stake is in.' : 'Waiting for their deposit…'}</p>
          </div>
        </div>
        <div class="box startbox" style="display:flex;align-items:center;gap:12px;padding:12px 14px;flex-wrap:wrap">
          <div style="flex:1"><b>Game start</b><div class="muted" style="font-size:12.5px">${g.online ? 'The game starts by itself the moment both deposits are in.' : 'The game starts after both deposits confirm. If your opponent never deposits, cancel for a full refund.'}</div></div>
          ${g.online ? '<button class="btn quiet" data-act="cancel">Cancel match</button>' : '<button class="btn pri" id="start-btn" data-go="live" disabled>Start Game</button>'}
        </div>
      </section>`;
    },

    live() {
      const g = G(), opp = g.opp || { ...OPP, color: 'b' }, me = g.me;
      const flip = me.color === 'b';
      const fen = g.online ? NET.match.fen : MID_FEN;
      const bar = (p, you) => `<div class="pbar">${av(p)}<div class="who"><div><b>@${p.user}${you ? ' (you)' : ''} ${flag(p.country)}</b><small>${p.rating || 1500} · ${colorName(p.color)}${g.online && p.connected === false ? ' · <span class="off-t">offline</span>' : ''}</small></div></div><span class="clock" data-clock="${p.color}">--:--</span></div>`;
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
          <div class="box"><div class="kv"><small>Pot</small><b>${money(g.stake * 2, g.token)} ${g.online ? 'at stake' : 'in escrow'}</b></div><div class="kv"><small>Match</small><b class="mono">${g.id}</b></div><div class="kv"><small>Time</small><b>${g.tc}</b></div></div>
          <div class="status-line" id="live-status">Loading the board…</div>
          <div class="moves" id="moves"></div>
          <div class="tape">
            <div class="tape-h">${I.chip}<b>${g.online ? 'MoveCheck circuit' : 'TapeOut verification'}</b><span class="badge ok">${g.online ? 'TapeOut' : 'On-chain'}</span></div>
            <div class="tape-st" id="tape-st">${I.check}<span>${g.online ? refereeLine() : 'Every move verified'}</span></div>
          </div>
          <div class="row"><button class="btn ghost sm" data-act="draw">Offer draw</button><button class="btn danger sm" data-act="resign">${I.flag} Resign</button></div>
          <p class="note">${g.online ? 'Click a piece, then a highlighted square. Each move must pass the TapeOut MoveCheck circuit.' : 'The game server is offline, so you are playing a bot. Start the server to play a real opponent.'}</p>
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
      const rem = !m ? '<button class="btn quiet" data-go="create">New match</button>'
        : m.next ? '<button class="btn quiet" disabled>Opening rematch…</button>'
        : m.rematch === g.you ? '<button class="btn quiet" disabled>Rematch requested…</button>'
        : m.rematch ? '<button class="btn pri" data-act="rematch">Accept rematch</button>'
        : '<button class="btn quiet" data-act="rematch">Rematch</button>';
      return `<section class="card">
        ${back()}
        <div class="res-hero">
          <div class="res-mark">${draw ? '½' : av(winnerP, 'xl')}<span class="seal">${draw ? '½' : win ? '✓' : '✕'}</span></div>
          <div><h2>${title}</h2><p>Reason: ${reason} · Match ${g.id} · ${g.tc}</p></div>
        </div>
        <div class="grid2">
          <div class="pcard left">
            <b>Payout</b><small>${draw ? 'Refund to each player' : win ? 'Total payout to you' : 'Your result'}</small>
            <div class="payout ${!win && !draw ? 'neg' : ''}">${tk(t)}${draw ? fmt$(g.stake) + ' ' + t : win ? fmt$(net) + ' ' + t : '−' + fmt$(g.stake) + ' ' + t}</div>
            <p class="muted" style="font-size:12.5px">Pot ${fmt$(pot)} ${t} − 2.5% fee (${fmt$(f)} ${t}).${g.online ? ' Payouts are simulated until the X Layer escrow is live.' : ''}</p>
          </div>
          <div class="pcard proof left">
            <b class="row" style="gap:6px">${I.chip}${g.online ? 'Checked and signed' : 'Verified on-chain by TapeOut'}</b><small>${g.online ? 'Every move passed the TapeOut MoveCheck circuit; the referee signed the result' : 'Anyone can check this result on X Layer'}</small>
            <div class="kv"><small>Moves checked</small><b class="good-t">${moves} of ${moves} ✓</b></div>
            <div class="kv"><small>Result</small><b class="good-t">${reason} ✓</b></div>
            ${g.online && NET.match.referee ? `<div class="kv"><small>MoveCheck circuit</small><b class="hash">${NET.match.referee.gates.toLocaleString()} gates · ${short(NET.match.referee.netlistHash)}</b></div>` : ''}
            ${g.online ? (NET.match.result && NET.match.result.proof
              ? `<div class="kv"><small>Game hash</small><b class="hash">${short(NET.match.result.proof.gameHash)}</b></div><div class="kv"><small>Referee signature</small><b class="hash">${short(NET.match.result.proof.signature)}</b></div><div class="kv"><small>Escrow</small><b class="good-t">Ready to settle on X Layer ✓</b></div>`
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
          <div class="ss-grid">${card('classic', 'Classic', 'Walnut and cream. The default.')}${card('japan', 'Japanese', 'Night garden, lanterns, ink and koto.')}</div>
          <div class="setrow"><div><b>Appearance</b><small>Light or dark, in either style</small></div><div class="seg sm"><button data-set-mode="light" class="${S.mode === 'light' ? 'on' : ''}">Light</button><button data-set-mode="dark" class="${S.mode === 'dark' ? 'on' : ''}">Dark</button></div></div>
          <div class="setrow"><div><b>Koto music</b><small>Plays in the Japanese style</small></div><button class="toggle ${soundOn ? 'on' : ''}" data-sound aria-label="Koto music"></button></div>
          <div class="setrow"><div><b>Board coordinates</b><small>Show a–h and 1–8 on the board</small></div><button class="toggle on" data-toggle aria-label="Coordinates"></button></div>
          <div class="setrow"><div><b>Piece animation</b><small>Pieces slide; captures splash</small></div><button class="toggle on" data-toggle aria-label="Animation"></button></div>
        </section>
        <section class="card">${cardH('Network and token', '')}
          <div class="setrow"><div><b>Network</b><small>Where stakes are held and settled</small></div><div class="seg sm"><button class="on">${I.xlayer}Mainnet</button><button>${I.xlayer}Testnet</button></div></div>
          <div class="setrow"><div><b>Default stake token</b><small>Used when you create a match</small></div><div class="seg sm" data-group="token"><button class="${S.token === 'USDT' ? 'on' : ''}" data-v="USDT">${I.usdt}USDT</button><button class="${S.token === 'USDC' ? 'on' : ''}" data-v="USDC">${I.usdc}USDC</button></div></div>
          <div class="box" style="margin:6px 0 14px">
            <div class="kv"><small>Chain</small><b class="row" style="gap:6px;justify-content:flex-end">${I.xlayer}X Layer Mainnet · 196</b></div>
            <div class="kv"><small>Gas</small><b class="row" style="gap:6px;justify-content:flex-end">${I.okb}OKB</b></div>
            <div class="kv"><small>Stake tokens</small><b class="row" style="gap:6px;justify-content:flex-end">${I.usdt}USDT ${I.usdc}USDC</b></div>
            <div class="kv"><small>TapeOut processor</small><b class="mono">0x3fA1…9C2e</b></div>
            <div class="kv"><small>Escrow contract</small><b class="mono">0xA7e3…C4f1</b></div>
          </div>
          <div class="row"><button class="btn ghost" data-go="security">Account and wallet</button><button class="btn quiet" data-act="explorer">${I.xlayer} Open explorer</button></div>
        </section>
      </div>`;
    },

    security() {
      return `<div class="grid2">
        <section class="card">${cardH('Account', '')}
          <div class="who">${av(ME, 'lg')}<div><b>@${ME.user} ${flag(ME.country)}</b><small>${regionName(ME.country)} · Rating ${ME.rating} · Signed in with Privy</small></div></div>
          <div class="row" style="margin:14px 0 4px"><button class="btn ghost sm" data-go="onboarding">Edit profile</button><button class="btn pri sm" data-act="signout">Sign out</button></div>
          <div class="hr"></div>
          <div class="setrow"><div><b>Privy wallet</b><small class="mono">0x7a3f…91c on X Layer</small><small>Created and secured by Privy. No seed phrase needed.</small></div><span class="badge ok">Secured</span></div>
          <div class="setrow"><div><b>Export wallet</b><small>Move your wallet to another app through Privy.</small></div><button class="btn ghost sm">Export</button></div>
          <div class="setrow"><div><b>Max stake per match</b><small>A spending limit you set for yourself.</small></div><select class="input" style="width:120px"><option>250 USDT</option><option selected>500 USDT</option><option>1,000 USDT</option><option>No limit</option></select></div>
        </section>
        <section class="card">${cardH('Sessions and keys', '')}
          <div class="setrow"><div><b>Chrome · Windows</b><small>Lagos · this device · active now</small></div><span class="badge ok">Current</span></div>
          <div class="setrow"><div><b>Safari · iPhone</b><small>Accra · 2 days ago</small></div><button class="btn ghost sm">Sign out</button></div>
          <div class="setrow"><div><b>Move-signing key</b><small>A short-lived key signs your moves, so your wallet doesn't pop up every turn. It expires when the match ends.</small></div><button class="btn ghost sm">Revoke</button></div>
          <div class="setrow"><div><b>Payout address</b><small class="mono">0x7a3f…91c (your Privy wallet)</small></div><button class="btn ghost sm">Change</button></div>
        </section>
      </div>`;
    },
  };

  // ---------------- render ----------------
  function header() {
    return `<header class="top card">
      <a class="brand" data-go="landing">${logo()}<span><b>Chess Arena</b><small>PvP · Stake · Win</small></span></a>
      <div class="top-r">
        <span class="net"><i></i>${I.xlayer}X Layer Mainnet</span>
        <button class="icon-btn snd ${soundOn ? 'on' : ''}" data-sound aria-label="Koto music" title="Koto music">♪</button>
        <button class="icon-btn mode-btn" data-toggle-mode aria-label="Toggle light and dark">${S.mode === 'dark' ? I.sun : I.moon}</button>
        <button class="icon-btn" data-go="settings" aria-label="Settings" title="Settings">${I.gear}</button>
        ${S.wallet ? `<button class="me-chip" data-go="security" aria-label="Your account">${av(ME, 'sm')}<span>@${ME.user}</span></button>` : `<button class="btn pri sm" data-go="signin">Sign in</button>`}
      </div>
    </header>`;
  }
  const footer = () => `<footer class="foot"><span>Chess Arena · ${FRAMES.length} screens · Real-time · ${jp() ? 'Japanese' : 'Classic'} · ${S.mode === 'dark' ? 'Dark' : 'Light'}</span><span>${jp() ? 'Music: Koto performance by Torsodog (CC BY 3.0) · Shika no Tōne, Araki Kodō III (public domain) · ' : ''}<span class="row" style="display:inline-flex;gap:5px">${I.xlayer}Settles on <b>X Layer</b></span> · Built by <b>witman</b></span></footer>`;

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
    app.innerHTML = `<div class="page">${header()}<div class="ph"><div><h1>${brush(f.name)}</h1><p>${f.sub}</p></div></div><div class="enter">${screens[id]()}</div>${footer()}</div>`;
    $('#mb-num').textContent = String(frameIndex(id) + 1).padStart(2, '0');
    $('#mb-name').textContent = f.name;
    document.title = (id === 'landing' ? '' : f.name + ' · ') + 'Chess Arena';
    if (id === 'create') updSum();
    if (id === 'live') initLive();
    if (id === 'result') { const t = setTimeout(() => { const el = $('#settle'); if (el) { el.className = 'badge ok'; el.innerHTML = 'Settled · block 4,812,337'; } }, 2200); cleanup.push(() => clearTimeout(t)); }
    buildMenu(id);
  }

  function buildMenu(id) {
    $('#mb-menu').innerHTML = FRAMES.map((f, i) => `<button data-frame="${f.id}" class="${f.id === id ? 'on' : ''}"><span>${String(i + 1).padStart(2, '0')}</span>${f.name}</button>`).join('');
  }

  function toast(msg, kind = 'info') { islandNote(msg, kind); }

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
      if (m.status === 'over' && m.result) {
        const r = m.result, t = m.token, net = m.stake * 2 - fee(m.stake);
        if (!r.winner) return { cls: 'over draw', go: 'result', html: `<span class="isl-ic">½</span><span>Draw</span><b class="isl-dim">Stakes back</b>` };
        return r.winner === m.you
          ? { cls: 'over won', go: 'result', html: `<span class="isl-ic">${I.trophy}</span><span>You won</span><b class="isl-up">+${fmt$(net)} ${t}</b>` }
          : { cls: 'over lost', go: 'result', html: `<span class="isl-ic">♚</span><span>You lost</span><b class="isl-down">−${fmt$(m.stake)} ${t}</b>` };
      }
    }
    return { cls: 'idle', go: S.wallet ? 'lobby' : 'landing', html: `${I.xlayer}<span>${NET.ok ? NET.online + ' online' : 'Chess Arena'}</span><i class="isl-dot ${NET.ok ? '' : 'off'}"></i>` };
  }
  function islandNote(msg, kind) {
    const icon = { win: I.trophy, lose: '♚', ok: I.check, warn: '!', info: I.check }[kind] || I.check;
    ISL.note = { cls: 'note ' + kind, go: null, html: `<span class="isl-ic">${icon}</span><span class="isl-msg">${esc(msg)}</span>` };
    clearTimeout(ISL.noteT);
    ISL.noteT = setTimeout(() => { ISL.note = null; islandTick(); }, kind === 'win' || kind === 'lose' ? 3600 : 2600);
    islandTick();
  }
  function islandClock(c) {
    const m = NET.match; if (!m) return '';
    let v = m.clock[c];
    if (m.status === 'live' && m.clock.turn === c) v -= Date.now() + NET.offset - m.clock.at;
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
  function celebrate(kind, sub) {
    const banner = document.createElement('div');
    banner.className = 'ribbon-banner ' + kind;
    banner.innerHTML = `<div class="rb"><b>${{ win: 'Victory', lose: 'Defeat', draw: 'Draw' }[kind]}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
    document.body.appendChild(banner);
    setTimeout(() => banner.classList.add('out'), 2900);
    setTimeout(() => banner.remove(), 3500);
    if (kind === 'lose') { document.body.classList.add('defeat'); setTimeout(() => document.body.classList.remove('defeat'), 3200); }
    if (!FX.cv) { FX.cv = document.createElement('canvas'); FX.cv.id = 'fx'; document.body.appendChild(FX.cv); FX.ctx = FX.cv.getContext('2d'); }
    const W = innerWidth, H = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2);
    FX.cv.width = W * dpr; FX.cv.height = H * dpr; FX.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const R = (a, b) => a + Math.random() * (b - a);
    const few = REDUCED ? 0.25 : W < 600 ? 0.6 : 1;
    FX.parts = [];
    if (kind === 'win' || kind === 'draw') {
      const pal = kind === 'win' ? ['#2D3327', '#c9a86a', '#f3e6cf', '#e8b84a', '#3c7a4b', '#ffffff', '#b23b2e', '#6b4b32'] : ['#c9a86a', '#d9d4c7', '#ffffff', '#8a7d6c'];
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
    const was = S.style;
    root.dataset.style = s; store.set('ca.style.v2', s);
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
    const t = e.target.closest('[data-promo],[data-join],[data-stop],[data-sound],[data-go],[data-set-style],[data-set-mode],[data-toggle-mode],[data-act],[data-prev],[data-next],[data-menu],[data-frame],[data-copy],[data-toggle],[data-av],[data-country],.seg button,.stake-grid button,#live-board .sq');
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
      if (!S.wallet) return go('signin');
      S.matchId = t.dataset.join; sstore.set('ca.match', t.dataset.join); S.practice = false;
      return netSend({ t: 'join', id: t.dataset.join });
    }
    if (t.matches('#live-board .sq')) return clickSquare(t.dataset.sq);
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
    if (t.dataset.av) {
      ME.avatar = t.dataset.av;
      document.querySelectorAll('.av-pick').forEach((b) => b.classList.toggle('on', b === t));
      $('#ob-av').src = ME.avatar;
      return;
    }
    if (t.dataset.country) {
      ME.country = t.dataset.country;
      $('#cp').outerHTML = countryPicker();
      return;
    }
    if (t.dataset.copy) { try { navigator.clipboard.writeText(t.dataset.copy); } catch (err) {} return toast('Copied ' + t.dataset.copy); }
    if (t.hasAttribute('data-toggle')) { t.classList.toggle('on'); return; }
    if (t.dataset.go) { e.preventDefault(); return go(t.dataset.go); }
    if (t.dataset.act) return act(t.dataset.act, t);
    if (t.matches('.stake-grid button')) {
      t.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === t));
      S.stake = +t.dataset.v;
      const c = $('#stake-custom'); if (c) c.value = '';
      return updSum();
    }
    if (t.matches('.seg button')) {
      t.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === t));
      const g = t.parentElement.dataset.group;
      if (g === 'stake') S.stake = +t.dataset.v;
      if (g === 'token') { S.token = t.dataset.v; return render(); }
      if (g === 'tc') S.tc = t.dataset.v;
      if (g === 'color') S.color = t.dataset.v;
      if (g) updSum();
    }
  });

  function checkUser() {
    const inp = $('#ob-user'), msg = $('#ob-user-msg');
    if (!inp || !msg) return true;
    const v = inp.value.trim().replace(/^@/, '').toLowerCase();
    let ok = false, txt;
    if (v.length < 3) txt = 'Use at least 3 characters';
    else if (!/^[a-z0-9_]+$/.test(v)) txt = 'Use letters, numbers and _ only';
    else if (TAKEN.includes(v)) txt = '@' + v + ' is taken. Try another.';
    else { ok = true; txt = '@' + v + ' is available'; }
    msg.textContent = txt;
    msg.className = 'note ' + (ok ? 'ok' : 'err');
    return ok ? v : false;
  }
  document.addEventListener('input', (e) => {
    if (e.target.id === 'ob-user') checkUser();
    if (e.target.id === 'cp-q') $('#cp-list').innerHTML = countryList(e.target.value);
    if (e.target.id === 'stake-custom') {
      const n = parseFloat(e.target.value.replace(/,/g, ''));
      if (n > 0) { S.stake = Math.round(n * 100) / 100; document.querySelectorAll('.stake-grid button').forEach((b) => b.classList.remove('on')); updSum(); }
    }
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
      $('#ob-av').src = ME.avatar;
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
    if (e.target.closest('input,select,textarea')) return;
    if (e.key === 'ArrowRight') $('[data-next]').click();
    if (e.key === 'ArrowLeft') $('[data-prev]').click();
    if (e.key === 'Escape') $('#mb-menu').hidden = true;
  });

  const later = (ms, fn) => { const t = setTimeout(fn, ms); cleanup.push(() => clearTimeout(t)); };

  function act(a, el) {
    if (a === 'gen' && NET.ok) {
      el.disabled = true; el.innerHTML = '<span class="spin"></span> Creating…';
      netSend({ t: 'create', stake: S.stake, token: S.token, tc: S.tc, color: S.color === 'r' ? 'random' : S.color || 'w' });
      return;
    }
    if (a === 'gen') {
      const id = 'CA-' + Math.random().toString(36).slice(2, 8).toUpperCase().replace(/[^A-Z0-9]/g, 'X');
      $('#gen-out').innerHTML = `<div class="idbox" style="margin-top:14px"><div><small>Your match ID</small><b>${id}</b></div><span class="sp"></span><button class="btn ghost sm" data-copy="${id}">${I.copy}</button><button class="btn pri sm" data-go="waiting">Open room</button></div>`;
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
    if (a === 'privy') return privyModal();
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
      ME.user = u;
      saved = { user: ME.user, country: ME.country, avatar: ME.avatar };
      store.set('ca.profile', JSON.stringify(saved));
      S.wallet = true; store.set('ca.wallet', '1');
      if (NET.ok) NET.ws.send(JSON.stringify({ t: 'profile', user: ME.user, country: ME.country, avatar: ME.avatar }));
      toast('Welcome to the Arena, @' + u);
      return go('lobby');
    }
    if (a === 'join') {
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
    if (a === 'cancel') return netSend({ t: 'cancel', id: NET.match && NET.match.id });
    if (a === 'rematch') return netSend({ t: 'rematch', id: NET.match && NET.match.id });
    if (a === 'draw-accept' || a === 'draw-decline') return netSend({ t: a, id: NET.match && NET.match.id });
    if (a === 'signout') { S.wallet = false; store.set('ca.wallet', '0'); toast('Signed out'); return go('signin'); }
    if (a === 'register') { toast('Registered for the X Layer Rapid Cup · 100 USDC paid'); el.disabled = true; el.innerHTML = I.check + ' Registered'; return; }
    if (a === 'resign') {
      if (el.dataset.sure !== '1') { el.dataset.sure = '1'; el.innerHTML = 'Tap again to resign'; later(3000, () => { el.dataset.sure = ''; el.innerHTML = I.flag + ' Resign'; }); return; }
      if (L && L.online) return netSend({ t: 'resign', id: NET.match.id });
      return finish('opp', 'Resignation');
    }
    if (a === 'draw' && L && L.online) { netSend({ t: 'draw-offer', id: NET.match.id }); return toast('Draw offered'); }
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
  const NET = { ws: null, ok: false, pid: sstore.get('ca.pid'), match: null, lobby: [], online: 0, offset: 0 };
  if (!NET.pid) { NET.pid = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, '0')).join(''); sstore.set('ca.pid', NET.pid); }
  S.matchId = sstore.get('ca.match') || '';
  const netSend = (msg) => { if (NET.ok) NET.ws.send(JSON.stringify(msg)); else toast('Not connected to the game server'); };

  function netConnect() {
    if (location.protocol === 'file:') return;
    let ws;
    try { ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws'); } catch (e) { return; }
    NET.ws = ws;
    ws.onopen = () => {
      NET.ok = true;
      ws.send(JSON.stringify({ t: 'hello', pid: NET.pid, user: ME.user, country: ME.country, avatar: ME.avatar }));
      if (S.matchId) ws.send(JSON.stringify({ t: 'watch', id: S.matchId }));
      netBadge();
      if (['live', 'lobby', 'create', 'join', 'waiting'].includes(current())) render();
    };
    ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch (err) { return; } onNet(m); };
    ws.onclose = () => { const was = NET.ok; NET.ok = false; netBadge(); if (was) toast('Lost the game server. Reconnecting…'); setTimeout(netConnect, 1500); };
  }
  function netBadge() {
    document.querySelectorAll('.net').forEach((el) => { el.classList.toggle('srv-off', !NET.ok); el.title = NET.ok ? 'Connected to the game server' : 'Game server offline'; });
  }
  function onNet(m) {
    if (m.t === 'state') { NET.offset = m.now - Date.now(); return applyState(m.match); }
    if (m.t === 'lobby') {
      NET.lobby = m.matches; NET.online = m.online;
      const card = $('#mcard'); if (card) card.outerHTML = matchesCard();
      return;
    }
    if (m.t === 'created') { S.matchId = m.id; sstore.set('ca.match', m.id); S.practice = false; return; }
    if (m.t === 'error') {
      if (m.for === 'watch') { S.matchId = ''; sstore.set('ca.match', ''); return; }
      const box = $('#join-err'); if (box && m.for === 'join') box.textContent = m.msg;
      if (m.for !== 'move' || m.msg !== 'Illegal move') toast(m.msg);
    }
  }
  const ACTIVE = ['waiting', 'ready', 'live'];
  function applyState(m) {
    const cur = NET.match;
    // Which match is "ours": the one we chose, or any active one over a finished one.
    if (cur && cur.id !== m.id) {
      const chosen = m.id === S.matchId;
      const better = !ACTIVE.includes(cur.status) && ACTIVE.includes(m.status);
      if (!chosen && !better) return;
    }
    const prevStatus = cur && cur.id === m.id ? cur.status : null;
    NET.match = m;
    S.matchId = m.id; sstore.set('ca.match', m.id);
    const id = current();
    if (m.status !== prevStatus) {
      S.practice = false;
      if (m.status === 'cancelled') { toast('The match was cancelled'); NET.match = null; S.matchId = ''; sstore.set('ca.match', ''); if (['waiting', 'opponent', 'escrow'].includes(id)) go('lobby'); return; }
      if (m.status === 'waiting') return go('waiting');
      if (m.status === 'ready') { if (prevStatus === 'waiting' || prevStatus === null) toast(`@${(G().opp || {}).user || 'opponent'} joined`); return id === 'escrow' ? render() : go('opponent'); }
      if (m.status === 'live') { if (prevStatus) toast('Both stakes are in. Game on!'); return id === 'live' ? render() : go('live'); }
      if (m.status === 'over') {
        if (prevStatus === 'live') {
          const r = m.result, net = m.stake * 2 - fee(m.stake);
          if (!r.winner) { celebrate('draw', 'Stakes refunded · ' + r.reason); toast('Draw · ' + r.reason, 'info'); }
          else if (r.winner === m.you) { celebrate('win', `+${fmt$(net)} ${m.token} · ${r.reason}`); toast('You won by ' + r.reason.toLowerCase(), 'win'); }
          else { celebrate('lose', `−${fmt$(m.stake)} ${m.token} · ${r.reason}`); toast('You lost by ' + r.reason.toLowerCase(), 'lose'); }
          if (id === 'live') { syncLive(m); later(1600, () => go('result')); return; }
        }
        if (id === 'result' || id === 'live') return id === 'live' ? syncLive(m) : render();
        return;
      }
    }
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
    return `${r.checks} move${r.checks === 1 ? '' : 's'} passed the MoveCheck circuit (${r.gates.toLocaleString()} gates)`;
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
      OPENING.forEach((m) => L.game.move(m));
      L.last = ['g1', 'g8']; L.verified = L.game.history().length; L.turnAt = Date.now();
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
      if (NET.match.status === 'live' && k.turn === c) v -= Date.now() + NET.offset - k.at;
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
    return `<span class="spin"></span>${oppName} is thinking…${off}${extra}`;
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
    S.result = { winner, reason };
    if (L.game) drawLive();
    const net = S.stake * 2 - fee(S.stake);
    if (winner === 'draw') { celebrate('draw', 'Stakes refunded'); toast(reason + ' · stakes refunded'); }
    else if (winner === 'you') { celebrate('win', `+${fmt$(net)} ${S.token} · ${reason}`); toast('You won by ' + reason.toLowerCase(), 'win'); }
    else { celebrate('lose', `−${fmt$(S.stake)} ${S.token} · ${reason}`); toast('You lost by ' + reason.toLowerCase(), 'lose'); }
    later(1600, () => go('result'));
  }

  // ---------------- boot ----------------
  window.addEventListener('hashchange', () => transition(() => { render(); window.scrollTo(0, 0); }));
  if (!location.hash) history.replaceState(null, '', '#/' + current());
  render();
  if (jp()) showLoader(); else document.getElementById('loader').hidden = true;
  islandInit();
  netConnect();
  netBadge();
  window.__celebrate = celebrate;
})();
