import{d as R,f as U,k as W,m as E,n as H}from"./c-34HKVVIC.js";import{h as _}from"./c-XJ7TOFMQ.js";import{a as T}from"./c-XQJ5A6QA.js";import"./c-RSKCVH57.js";import{a as o}from"./c-6YSVZ3IH.js";import"./c-MDDLSGBK.js";import{d as I}from"./c-EHY6VJIK.js";import{ka as N}from"./c-PSR4Y7MX.js";import"./c-4OSPGH62.js";import"./c-3RWNX7T6.js";import"./c-CI4Y2PA4.js";import"./c-6HR3LZNH.js";import"./c-ADTESCGF.js";import"./c-GJWUXKDW.js";import"./c-LCVZ3Y4B.js";import"./c-O2ML4CTL.js";import{a as S,b as n}from"./c-W5LVFRZE.js";import"./c-KUBGXHYE.js";import"./c-OJHPYDRI.js";import"./c-D2XOT6QG.js";import"./c-AIEW5IYR.js";import{j as P}from"./c-4Y4CJC32.js";import"./c-PDHXX7TC.js";import{Bb as C,Db as k,Ea as x,Ma as A}from"./c-C4GZ5BSJ.js";import{a as Y,b as q}from"./c-3JWPDEOD.js";import"./c-FKNR4ZMH.js";import"./c-AE2PCOBC.js";import"./c-BJ6L7J6V.js";import"./c-5NU5VFEU.js";import"./c-SOX4RQ6A.js";import"./c-PFJYHLTR.js";import"./c-PPG56CLF.js";import"./c-A63QBCHQ.js";import"./c-W565UWMX.js";import"./c-B3OUMC3O.js";import"./c-45V3NP43.js";import"./c-ITGVY2LO.js";import{f as b}from"./c-74A34IGZ.js";var e=b(q(),1);var a=b(Y(),1);var ne={component:()=>{let[s,m]=(0,a.useState)(!0),{authenticated:p,user:O}=k(),{walletProxy:u,closePrivyModal:y,createAnalyticsEvent:v,client:V}=x(),{navigate:$,data:j,onUserCloseViaDialogOrKeybindRef:F}=C(),[l,z]=(0,a.useState)(void 0),[f,d]=(0,a.useState)(""),[c,w]=(0,a.useState)(!1),{entropyId:h,entropyIdVerifier:K,onCompleteNavigateTo:g,onSuccess:M,onFailure:B}=j.recoverWallet,i=(r="User exited before their wallet could be recovered")=>{y({shouldCallAuthOnSuccess:!1}),B(typeof r=="string"?new P(r):r)};return F.current=i,(0,a.useEffect)((()=>{if(!p)return i("User must be authenticated and have a Privy wallet before it can be recovered")}),[p]),(0,e.jsxs)(o,{children:[(0,e.jsx)(o.Header,{icon:T,title:"Enter your password",subtitle:"Please provision your account on this new device. To continue, enter your recovery password.",showClose:!0,onClose:i}),(0,e.jsx)(o.Body,{children:(0,e.jsx)(G,{children:(0,e.jsxs)("div",{children:[(0,e.jsxs)(U,{children:[(0,e.jsx)(R,{type:s?"password":"text",onChange:r=>(t=>{t&&z(t)})(r.target.value),disabled:c,style:{paddingRight:"2.3rem"}}),(0,e.jsx)(W,{style:{right:"0.75rem"},children:s?(0,e.jsx)(E,{onClick:()=>m(!1)}):(0,e.jsx)(H,{onClick:()=>m(!0)})})]}),!!f&&(0,e.jsx)(J,{children:f})]})})}),(0,e.jsxs)(o.Footer,{children:[(0,e.jsx)(o.HelpText,{children:(0,e.jsxs)(_,{children:[(0,e.jsx)("h4",{children:"Why is this necessary?"}),(0,e.jsx)("p",{children:"You previously set a password for this wallet. This helps ensure only you can access it"})]})}),(0,e.jsx)(o.Actions,{children:(0,e.jsx)(L,{loading:c||!u,disabled:!l,onClick:async()=>{w(!0);let r=await V.getAccessToken(),t=A(O,h);if(!r||!t||l===null)return i("User must be authenticated and have a Privy wallet before it can be recovered");try{v({eventName:"embedded_wallet_recovery_started",payload:{walletAddress:t.address}}),await u?.recover({accessToken:r,entropyId:h,entropyIdVerifier:K,recoveryPassword:l}),d(""),g?$(g):y({shouldCallAuthOnSuccess:!1}),M?.(t),v({eventName:"embedded_wallet_recovery_completed",payload:{walletAddress:t.address}})}catch(D){N(D)?d("Invalid recovery password, please try again."):d("An error has occurred, please try again.")}finally{w(!1)}},$hideAnimations:!h&&c,children:"Recover your account"})}),(0,e.jsx)(o.Watermark,{})]})]})}},G=n.div`
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
`,J=n.div`
  line-height: 20px;
  height: 20px;
  font-size: 13px;
  color: var(--privy-color-error);
  text-align: left;
  margin-top: 0.5rem;
`,L=n(I)`
  ${({$hideAnimations:s})=>s&&S`
      && {
        /* Remove animations because the recoverWallet task on the iframe partially
           blocks the renderer, so the animation stutters and doesn't look good */
        transition: none;
      }
    `}
`;export{ne as PasswordRecoveryScreen,ne as default};
