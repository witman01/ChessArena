// Guest wallet: while Privy sign-in is switched off, each browser gets its own wallet so players can
// still stake for real on X Layer testnet. The key stays in this browser (localStorage) and is for
// test money only. It only ever signs the arena's Deposit message; it never sends transactions.
import { Wallet } from 'https://esm.sh/ethers@6.13.4';

const KEY = 'ca.guestKey';
let pk = null;
try { pk = localStorage.getItem(KEY); } catch (e) {}
let w;
try { w = pk ? new Wallet(pk) : null; } catch (e) { w = null; }
if (!w) { w = Wallet.createRandom(); try { localStorage.setItem(KEY, w.privateKey); } catch (e) {} }

window.CAGuest = {
  address: w.address,
  async signTypedData(td) {
    const types = { ...td.types }; delete types.EIP712Domain;
    return w.signTypedData(td.domain, types, td.message);
  },
};
window.dispatchEvent(new CustomEvent('guest-wallet'));
