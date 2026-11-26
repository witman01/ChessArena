// End-to-end encrypted private messages over TapeRelay, TapeOut's relay network on X Layer.
// Built into relay.js with:  npm run build:relay
//
// Each browser gets its own TapeRelay identity (key:0x…@relay1.taperelay.com) and an X25519 key pair.
// Messages are sealed in the sender's browser (X25519 + XChaCha20-Poly1305) and signed with the identity key;
// the relay only ever holds ciphertext. Our game server never sees the text: it only tells players each
// other's public TapeRelay address, so they can approve each other (TapeRelay drops mail from unapproved senders).
import {
  newSelfIdentity, selfAuth, publishSelfKey, fetchSelfKey, updateSenders, makeSelfNotice, signSelfNotice,
  submitSelfNotice, subscribeNotices, generateKeyPair, publicKeyOf, newPrivateKey, hex, fromHex, isSelfAccount,
} from '@taperelay/client';

const HOST = 'relay1.taperelay.com';
const http = (u, o) => fetch(u, o);
const now = () => Math.floor(Date.now() / 1000);
const ls = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

const T = { account: null, auth: null, kp: null, status: 'off', allowed: new Set(), keys: new Map(), stop: null, listeners: new Set() };
const emit = (type, data) => { for (const f of T.listeners) { try { f(type, data); } catch (e) { console.warn(e); } } };
const setStatus = (s, why) => { T.status = s; emit('status', { status: s, why }); };

function loadIdentity() {
  let saved = ls.get('ca.tr', null);
  if (!saved || !saved.sk || !saved.ek) {
    saved = { sk: hex(newPrivateKey()), ek: hex(generateKeyPair().secretKey) };
    ls.set('ca.tr', saved);
  }
  const sk = fromHex(saved.sk), esk = fromHex(saved.ek);
  const id = newSelfIdentity({ host: HOST, privateKey: sk });
  T.account = id.account;
  T.auth = selfAuth(sk, HOST);
  T.kp = { secretKey: esk, publicKey: publicKeyOf(esk) };
  const mine = ls.get('ca.tr.allowed', {});
  T.allowed = new Set(mine[T.account] || []);
}

async function start() {
  if (T.status === 'ready' || T.status === 'connecting') return T.account;
  setStatus('connecting');
  try {
    loadIdentity();
    // Publish (or refresh) our encryption key, signed by the identity key, so others can seal to us.
    const pub = ls.get('ca.tr.pub', 0);
    if (Date.now() - pub > 6 * 3600 * 1000) { await publishSelfKey(http, T.auth, T.kp.publicKey, { now: now() }); ls.set('ca.tr.pub', Date.now()); }
    const seen = new Set(ls.get('ca.tr.seen', []));
    T.stop = subscribeNotices(http, T.auth, {
      keyPair: T.kp,
      now,
      lastSeq: ls.get('ca.tr.seq', null),
      onNotice: (n) => {
        if (n.seq != null) ls.set('ca.tr.seq', n.seq);
        if (seen.has(n.id)) return;
        seen.add(n.id); ls.set('ca.tr.seen', [...seen].slice(-400));
        let data = null;
        try { data = JSON.parse(n.text); } catch { data = { k: 'text', text: String(n.text || '') }; }
        if (T.status !== 'ready') setStatus('ready');
        emit('message', { id: n.id, from: n.from, at: n.createdAt * 1000, data });
      },
      onError: (e) => { if (e && (e.code === 'subscribe-failed' || e.name === 'TypeError')) setStatus('retrying', e.message); },
    });
    setStatus('ready');
    return T.account;
  } catch (e) {
    setStatus('error', e.message);
    throw e;
  }
}

/** Approve senders (other Chess Arena players), so the relay delivers their mail to us. Returns the newly approved ones. */
async function allow(accounts) {
  if (!T.auth) return [];
  const fresh = [...new Set(accounts)].filter((a) => isSelfAccount(a) && a !== T.account && !T.allowed.has(a));
  const done = [];
  for (let i = 0; i < fresh.length; i += 100) {
    const batch = fresh.slice(i, i + 100);
    await updateSenders(http, T.auth, { allow: batch, now: now() });
    batch.forEach((a) => { T.allowed.add(a); done.push(a); });
  }
  if (done.length) { const all = ls.get('ca.tr.allowed', {}); all[T.account] = [...T.allowed]; ls.set('ca.tr.allowed', all); }
  return done;
}

/** Seal, sign and send one message (an object, sent as JSON; at most about 2.8 KB of text). */
async function send(to, data) {
  if (!T.auth) throw new Error('TapeRelay is not ready');
  let key = T.keys.get(to);
  if (!key) { key = (await fetchSelfKey(http, to)).key; T.keys.set(to, key); }
  const notice = makeSelfNotice({ from: T.account, to, message: JSON.stringify(data), recipientKey: key, ownKey: T.kp, createdAt: now() });
  const signed = await signSelfNotice(T.auth, notice);
  await submitSelfNotice(http, T.auth, signed, { now: now() });
  return { id: signed.id, at: notice.createdAt * 1000, cipher: notice.body };
}

window.CATape = {
  host: HOST,
  get account() { return T.account; },
  get status() { return T.status; },
  get allowed() { return [...T.allowed]; },
  start, allow, send,
  on(f) { T.listeners.add(f); return () => T.listeners.delete(f); },
};
window.dispatchEvent(new Event('tape-ready'));
