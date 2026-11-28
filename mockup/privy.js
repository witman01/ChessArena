// Privy sign-in for Chess Arena. Privy's SDK is a React library, so this module mounts it in a
// hidden React root and exposes a tiny bridge (window.CAPrivy) to the rest of the app, which has
// no build step. The App ID is public by design; the app secret lives only on the server.
import React from 'https://esm.sh/react@18.3.1';
import { createRoot } from 'https://esm.sh/react-dom@18.3.1/client?deps=react@18.3.1';
import { PrivyProvider, usePrivy, useWallets, useSignTypedData } from 'https://esm.sh/@privy-io/react-auth@3.51.3?deps=react@18.3.1,react-dom@18.3.1';

const APP_ID = 'cmwzpbn9v02na0gl3kfvmbxqv';

// X Layer mainnet, in the chain format Privy expects (viem style).
const xlayer = {
  id: 196,
  name: 'X Layer',
  network: 'xlayer',
  nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 },
  rpcUrls: { default: { http: ['https://rpc.xlayer.tech'] }, public: { http: ['https://rpc.xlayer.tech'] } },
  blockExplorers: { default: { name: 'OKX Explorer', url: 'https://www.okx.com/web3/explorer/xlayer' } },
};

// X Layer testnet, where the arena's real (test-money) stakes live for now.
const xlayerTestnet = {
  id: 1952,
  name: 'X Layer testnet',
  network: 'xlayer-testnet',
  nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 },
  rpcUrls: { default: { http: ['https://testrpc.xlayer.tech'] }, public: { http: ['https://testrpc.xlayer.tech'] } },
  blockExplorers: { default: { name: 'OKX Explorer', url: 'https://www.okx.com/web3/explorer/xlayer-test' } },
  testnet: true,
};

function Bridge() {
  const { ready, authenticated, user, login, logout, getAccessToken, exportWallet } = usePrivy();
  const { wallets } = useWallets();
  const { signTypedData } = useSignTypedData();
  React.useEffect(() => {
    const embedded = wallets.find((w) => w.walletClientType === 'privy');
    const wallet = (embedded || wallets[0] || user?.wallet || null);
    window.CAPrivy = {
      ready, authenticated, login, logout, getAccessToken,
      /** Opens Privy's secure window that shows the wallet's private key to its owner. */
      exportWallet: embedded ? () => exportWallet({ address: embedded.address }) : null,
      email: user?.email?.address || user?.google?.email || '',
      name: user?.google?.name || '',
      address: wallet ? wallet.address : '',
      walletKind: embedded ? 'Privy wallet' : wallet ? 'Your wallet' : '',
      /** Signs the arena's deposit message (EIP-712). Free: nothing is sent on chain by the player. */
      async signTypedData(td) {
        const types = { ...td.types }; delete types.EIP712Domain;
        const message = { ...td.message, stake: Number(td.message.stake), deadline: Number(td.message.deadline) };
        if (embedded) {
          const amount = (Number(td.message.stake) / 1e6).toLocaleString('en-US', { maximumFractionDigits: 2 });
          const { signature } = await signTypedData(
            { domain: { ...td.domain, chainId: Number(td.domain.chainId) }, types, primaryType: td.primaryType, message },
            // No popup: the player already chose to stake on the escrow screen, and the arena pays the gas.
            { address: embedded.address, uiOptions: { showWalletUIs: false, title: 'Lock your stake', description: `Puts ${amount} test USDT into the Chess Arena escrow for this match.`, buttonText: 'Sign (free)' } },
          );
          return signature;
        }
        const w = wallets[0];
        if (!w) throw new Error('No wallet connected');
        try { await w.switchChain(Number(td.domain.chainId)); } catch (e) {}
        const provider = await w.getEthereumProvider();
        return provider.request({ method: 'eth_signTypedData_v4', params: [w.address, JSON.stringify(td)] });
      },
    };
    window.dispatchEvent(new CustomEvent('privy-state'));
  }, [ready, authenticated, user, wallets, signTypedData]);
  return null;
}

const mount = document.createElement('div');
mount.id = 'privy-root';
document.body.appendChild(mount);
createRoot(mount).render(
  React.createElement(PrivyProvider, {
    appId: APP_ID,
    config: {
      // Google only for now (the only method switched on in the Privy dashboard). Each user gets a wallet made for them.
      loginMethods: ['google'],
      appearance: {
        theme: document.documentElement.dataset.mode === 'dark' ? 'dark' : 'light',
        accentColor: '#3A2418',
        logo: new URL('img/logo-full.png', location.href).href,
        landingHeader: 'Sign in to Chess Arena',
        loginMessage: 'Stake, play and get paid on X Layer',
        walletChainType: 'ethereum-only',
        showWalletLoginFirst: false,
      },
      embeddedWallets: { ethereum: { createOnLogin: 'users-without-wallets' }, showWalletUIs: false },
      defaultChain: xlayerTestnet,
      supportedChains: [xlayerTestnet, xlayer],
    },
  }, React.createElement(Bridge)),
);
