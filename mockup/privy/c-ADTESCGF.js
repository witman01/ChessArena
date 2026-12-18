import{a as v,b as l}from"./c-W5LVFRZE.js";import{A as i,K as s,s as y,y as x}from"./c-D2XOT6QG.js";import{a as d}from"./c-AIEW5IYR.js";import{Cb as m,Ea as g,xb as h}from"./c-C4GZ5BSJ.js";import{a as T,b as z}from"./c-3JWPDEOD.js";import{T as f}from"./c-W565UWMX.js";import{f as u}from"./c-74A34IGZ.js";var n=u(T(),1);var b=u(z(),1);var N=e=>{let[t,o]=(0,n.useState)("auto");return(0,n.useEffect)((()=>{let r=new ResizeObserver((a=>{o(a[0]?.contentRect.height??"auto")}));return e.current&&r.observe(e.current),()=>{e.current&&r.unobserve(e.current)}}),[e.current]),t},R=l.div`
  text-align: left;
  flex-grow: 1;
`,U=l.div`
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  flex-grow: 1;
`,I=l.div`
  display: flex;
  flex-direction: column;
  gap: 8px;

  /* for Internet Explorer, Edge */
  -ms-overflow-style: none;

  /* for Firefox */
  scrollbar-width: none;

  /* for Chrome, Safari, and Opera */
  &::-webkit-scrollbar {
    display: none;
  }
`,D=l(I)`
  ${e=>e.$colorScheme==="light"?"background: linear-gradient(var(--privy-color-background), var(--privy-color-background) 70%) bottom, linear-gradient(rgba(0, 0, 0, 0) 20%, rgba(0, 0, 0, 0.06)) bottom;":e.$colorScheme==="dark"?"background: linear-gradient(var(--privy-color-background), var(--privy-color-background) 70%) bottom, linear-gradient(rgba(255, 255, 255, 0) 20%, rgba(255, 255, 255, 0.06)) bottom;":void 0}

  background-repeat: no-repeat;
  background-size:
    100% 32px,
    100% 16px;
  background-attachment: local, scroll;
  max-height: 400px;
  overflow-y: auto;
  scrollbar-width: none;
  padding: 3px;
`,k=v`
  && {
    width: 100%;
    font-size: 16px;
    line-height: 24px;
    min-height: 56px;

    /* Tablet and Up */
    @media (min-width: 440px) {
      font-size: 14px;
    }

    display: flex;
    gap: 12px;
    align-items: center;
    color: var(--privy-color-foreground);

    padding: 10px 12px;
    border: 1px solid var(--privy-color-foreground-4) !important;
    border-radius: var(--privy-border-radius-md);
    transition: background-color 200ms ease;

    cursor: pointer;

    &:hover {
      background-color: var(--privy-color-background-2);
    }

    &:disabled {
      cursor: pointer;
      background-color: var(--privy-color-background-2);
    }
  }
`,F=l.div`
  text-align: center;
  font-size: 14px;
  margin-bottom: 24px;
`,G=l.button.attrs({className:"login-method-button"})`
  ${k}
`;l.a`
  ${k}
`;var L=l.div`
  width: 32px;
  height: 32px;
  border-radius: ${e=>e.$fullSize?"0":"4px"};
  background: ${e=>e.$fullSize?"transparent":"var(--privy-color-background-2)"};
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;

  svg {
    width: ${e=>e.$fullSize?"32px":"18px"};
    height: ${e=>e.$fullSize?"32px":"18px"};
    color: ${e=>e.$fullSize?"inherit":"var(--privy-color-icon-muted)"};
  }
`,q=l.div`
  width: 100%;
  height: 100%;
  min-height: inherit;
  display: flex;
  flex-direction: column;
  ${e=>e.$if?"display: none;":""}
`,B=l.div`
  width: 100%;
  height: 100%;
  padding: ${e=>e.$withPadding?"64px 0px":"0px"};
`,J=l.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  margin-bottom: 32px;
  gap: 12px;
  & h3 {
    font-size: 18px;
    font-style: normal;
    font-weight: 600;
    line-height: 24px;
  }
  & p {
    max-width: 300px;
    font-size: 14px;
    font-style: normal;
    font-weight: 400;
    line-height: 20px;
  }
`;async function K(e,t,o){if(!t.shouldEnforceDefaultChainOnConnect)return;let r=Number(e.chainId.replace("eip155:",""));if(!t.chains.find((a=>a.id===r))&&(e.connectorType!=="wallet_connect_v2"||e.walletClientType!=="metamask")){o?.();try{await e.switchChain(t.defaultChain.id),e.chainId=y(f(t.defaultChain.id))}catch{x.warn("Unable to switch to default chain after connect",{chainId:t.defaultChain.id})}}}var $=(0,n.createContext)({}),Q=({children:e})=>{let t=h(),[o,r]=(0,n.useState)({});return s("login",{onComplete:({loginAccount:a})=>{a&&a.type!=="passkey"&&a.type!=="cross_app"&&(a.type!=="wallet"||a.walletClientType!=="privy")&&(i.put(w(t.id),a.type),a.type==="wallet"?(i.put(c(t.id),a.walletClientType),i.put(p(t.id),a.chainType),r({accountType:a.type,walletClientType:a.walletClientType,chainType:a.chainType})):(i.del(c(t.id)),i.del(p(t.id)),r({accountType:a.type})))}}),(0,n.useEffect)((()=>{if(!t.id)return;let a=i.get(w(t.id)),S=i.get(c(t.id)),C=i.get(p(t.id));a&&r(a==="wallet"?{accountType:a,walletClientType:S,chainType:C}:{accountType:a})}),[t.id]),(0,b.jsx)($.Provider,{value:o,children:e})},w=e=>`privy:${e}:recent-login-method`,c=e=>`privy:${e}:recent-login-wallet-client`,p=e=>`privy:${e}:recent-login-chain-type`,V=()=>(0,n.useContext)($),X=e=>{s("fundWallet",e);let{fundWallet:t}=g();return{fundWallet:({address:o,options:r})=>t(o,r)}};function Y(e){let{logout:t}=(0,n.useContext)(m);return s("logout",e),{logout:t}}var W=d((()=>({isModalOpen:!1,resolvers:null}))),Z=d((()=>({})));var ee=({address:e,client:t,appId:o})=>{let r=`${t}:${e}`;o&&i.put(O(o),r),W.setState({wallet:r})};var O=e=>`privy:${e}:active-wallet-connection`;export{N as a,R as b,U as c,I as d,D as e,F as f,G as g,L as h,q as i,B as j,J as k,K as l,Q as m,V as n,X as o,Y as p,ee as q};
