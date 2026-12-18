import{a as z,b as q}from"./c-VQG3V2L7.js";import{a as k}from"./c-SSKB3AXQ.js";import{g as j}from"./c-XJ7TOFMQ.js";import{a as F}from"./c-G5BK35FB.js";import{F as P}from"./c-OI6BIDZT.js";import"./c-6YSVZ3IH.js";import"./c-MDDLSGBK.js";import"./c-EHY6VJIK.js";import{b as d}from"./c-W5LVFRZE.js";import{A as E,z as x}from"./c-OJHPYDRI.js";import"./c-D2XOT6QG.js";import"./c-AIEW5IYR.js";import"./c-4Y4CJC32.js";import"./c-PDHXX7TC.js";import{Bb as O,Db as I,Ea as N,P as L,S as A,Ta as U,U as f,pb as M}from"./c-C4GZ5BSJ.js";import{a as B,b as X}from"./c-3JWPDEOD.js";import"./c-FKNR4ZMH.js";import{b as v}from"./c-AE2PCOBC.js";import"./c-BJ6L7J6V.js";import"./c-5NU5VFEU.js";import"./c-SOX4RQ6A.js";import"./c-PFJYHLTR.js";import"./c-PPG56CLF.js";import"./c-A63QBCHQ.js";import{S as D,y as R}from"./c-W565UWMX.js";import"./c-B3OUMC3O.js";import"./c-45V3NP43.js";import"./c-ITGVY2LO.js";import{f as _}from"./c-74A34IGZ.js";var t=_(X(),1);var a=_(B(),1);var Y=d.img`
  && {
    height: ${e=>e.size==="sm"?"65px":"140px"};
    width: ${e=>e.size==="sm"?"65px":"140px"};
    border-radius: 16px;
    margin-bottom: 12px;
  }
`,Z=e=>{if(!R(e))return e;try{let i=D(e);return i.includes("\uFFFD")?e:i}catch{return e}},ee=e=>{try{let i=v.decode(e),o=new TextDecoder().decode(i);return o.includes("\uFFFD")?e:o}catch{return e}},te=e=>{let{types:i,primaryType:o,...l}=e.typedData;return(0,t.jsxs)(t.Fragment,{children:[(0,t.jsx)(ae,{data:l}),(0,t.jsx)(k,{text:(s=e.typedData,JSON.stringify(s,null,2)),itemName:"full payload to clipboard"})," "]});var s},re=({method:e,messageData:i,copy:o,iconUrl:l,isLoading:s,success:p,walletProxyIsLoading:g,errorMessage:u,isCancellable:h,onSign:c,onCancel:C,onClose:m})=>(0,t.jsx)(F,{title:o.title,subtitle:o.description,showClose:!0,onClose:m,icon:P,iconVariant:"subtle",helpText:u?(0,t.jsx)(oe,{children:u}):void 0,primaryCta:{label:o.buttonText,onClick:c,disabled:s||p||g,loading:s},secondaryCta:h?{label:"Not now",onClick:C,disabled:s||p||g}:void 0,watermark:!0,children:(0,t.jsxs)(j,{children:[l?(0,t.jsx)(Y,{style:{alignSelf:"center"},size:"sm",src:l,alt:"app image"}):null,(0,t.jsxs)(ie,{children:[e==="personal_sign"&&(0,t.jsx)(V,{children:Z(i)}),e==="eth_signTypedData_v4"&&(0,t.jsx)(te,{typedData:i}),e==="solana_signMessage"&&(0,t.jsx)(V,{children:ee(i)})]})]})}),Ee={component:()=>{let{authenticated:e}=I(),{initializeWalletProxy:i,closePrivyModal:o}=N(),{navigate:l,data:s,onUserCloseViaDialogOrKeybindRef:p}=O(),[g,u]=(0,a.useState)(!0),[h,c]=(0,a.useState)(""),[C,m]=(0,a.useState)(),[S,T]=(0,a.useState)(null),[J,w]=(0,a.useState)(!1);(0,a.useEffect)((()=>{e||l("LandingScreen")}),[e]),(0,a.useEffect)((()=>{i(M).then((r=>{u(!1),r||(c("An error has occurred, please try again."),m(new E(new x(h,f.E32603_DEFAULT_INTERNAL_ERROR.eipCode))))}))}),[]);let{method:W,data:$,confirmAndSign:G,onSuccess:H,onFailure:K,uiOptions:n}=s.signMessage,Q={title:n?.title||"Sign message",description:n?.description||"Signing this message will not cost you any fees.",buttonText:n?.buttonText||"Sign and continue"},y=r=>{r?H(r):K(C||new E(new x("The user rejected the request.",f.E4001_USER_REJECTED_REQUEST.eipCode))),o({shouldCallAuthOnSuccess:!1}),setTimeout((()=>{T(null),c(""),m(void 0)}),200)};return p.current=()=>{y(S)},(0,t.jsx)(re,{method:W,messageData:$,copy:Q,iconUrl:n?.iconUrl&&typeof n.iconUrl=="string"?n.iconUrl:void 0,isLoading:J,success:S!==null,walletProxyIsLoading:g,errorMessage:h,isCancellable:n?.isCancellable,onSign:async()=>{w(!0),c("");try{let r=await G();T(r),w(!1),setTimeout((()=>{y(r)}),U)}catch(r){console.error(r);let b=r instanceof A&&r.code===L.MISSING_MFA_ENROLLMENT?r.message:"An error has occurred, please try again.";c(b),m(new E(new x(b,f.E32603_DEFAULT_INTERNAL_ERROR.eipCode))),w(!1)}},onCancel:()=>y(null),onClose:()=>y(S)})}},ie=d.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 16px;
`,oe=d.p`
  && {
    margin: 0;
    width: 100%;
    text-align: center;
    color: var(--privy-color-error-dark);
    font-size: 14px;
    line-height: 22px;
  }
`,ae=d(q)`
  margin-top: 0;
`,V=d(z)`
  margin-top: 0;
`;export{Ee as SignRequestScreen,re as SignRequestView,Ee as default};
