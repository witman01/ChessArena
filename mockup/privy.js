// Privy sign-in for Chess Arena. Privy's SDK is a React library, so this module mounts it in a
// hidden React root and exposes a tiny bridge (window.CAPrivy) to the rest of the app, which has
// no build step. The App ID is public by design; the app secret lives only on the server.
import React from 'https://esm.sh/react@18.3.1';
import { createRoot } from 'https://esm.sh/react-dom@18.3.1/client?deps=react@18.3.1';
import { PrivyProvider, usePrivy, useWallets } from 'https://esm.sh/@privy-io/react-auth@3.51.3?deps=react@18.3.1,react-dom@18.3.1';

const APP_ID = 'cms8z2egz0c1z0cjuc2jzxpc1';

// X Layer mainnet, in the chain format Privy expects (viem style).
const xlayer = {
  id: 196,
  name: 'X Layer',
  network: 'xlayer',
  nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 },
  rpcUrls: { default: { http: ['https://rpc.xlayer.tech'] }, public: { http: ['https://rpc.xlayer.tech'] } },
  blockExplorers: { default: { name: 'OKX Explorer', url: 'https://www.okx.com/web3/explorer/xlayer' } },
};

function Bridge() {
  const { ready, authenticated, user, login, logout, getAccessToken } = usePrivy();
  const { wallets } = useWallets();
  React.useEffect(() => {
    const embedded = wallets.find((w) => w.walletClientType === 'privy');
    const wallet = (embedded || wallets[0] || user?.wallet || null);
    window.CAPrivy = {
      ready, authenticated, login, logout, getAccessToken,
      email: user?.email?.address || user?.google?.email || '',
      address: wallet ? wallet.address : '',
      walletKind: embedded ? 'Privy wallet' : wallet ? 'Your wallet' : '',
    };
    window.dispatchEvent(new CustomEvent('privy-state'));
  }, [ready, authenticated, user, wallets]);
  return null;
}

const mount = document.createElement('div');
mount.id = 'privy-root';
document.body.appendChild(mount);
createRoot(mount).render(
  React.createElement(PrivyProvider, {
    appId: APP_ID,
    config: {
      loginMethods: ['email', 'google', 'wallet'],
      appearance: {
        theme: document.documentElement.dataset.mode === 'dark' ? 'dark' : 'light',
        accentColor: '#2D3327',
        logo: new URL('img/logo-full.png', location.href).href,
        landingHeader: 'Sign in to Chess Arena',
        loginMessage: 'Stake, play and get paid on X Layer',
        walletChainType: 'ethereum-only',
      },
      embeddedWallets: { ethereum: { createOnLogin: 'users-without-wallets' } },
      defaultChain: xlayer,
      supportedChains: [xlayer],
    },
  }, React.createElement(Bridge)),
);
