// LaunchRadar econometric engine & costed pro-rata farm planner (Node 22 + browser, zero network).
(function(root){
'use strict';

const DAY_MS=864e5;
const EXCL_CATS=new Set(['Bridge','Canonical Bridge','Liquid Staking','Liquid Restaking','Restaked BTC','CEX']);
const EXCH_RE=/^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;
const VER_RE=/\s+(v\d+(?:\.\d+)*|\d+\.\d+)$/i;
const WRAP_RE=/\b(wrapped|staked|staking)\b/i;
const LOW_FEE=new Set('Solana,Base,Arbitrum,Optimism,Polygon,Sui,Avalanche,Binance,Tron,Sonic,Monad,Hyperliquid L1,Ink,Mantle,Scroll,Linea,Blast,Berachain,Plume Mainnet,Unichain,Flare,Stellar,Sei,Aptos,Near,TON,CORE,BSquared,Pharos,Bob,Mode,Starknet,zkSync Era,Gnosis,Celo,Fantom,Bittensor,Cronos,Metis,Kava,Plasma,Robinhood Chain,Katana,Abstract,Soneium,World Chain,Movement,MegaETH,Taiko,Arc,Hemi,Algorand,Proton,Ronin'.split(','));

const DEFAULT_MODEL_OPTS={huberDelta:1.35,catShrinkVal:10,lambdaCatVal:4,lambdaGrowthVal:40,catShrinkOdds:8,lambdaOdds:2,oddsWeight:1,bootstrapB:160};
const DEFAULT_FARM_CFG={capitalUsd:2500,airdropPct:10,seasonDays:90,hourlyThreshold:12};

const bySlug=(a,b)=>a.slug<b.slug?-1:a.slug>b.slug?1:0,map=()=>Object.create(null);
const rn=(x,d)=>{const m=10**d;return Math.round(x*m)/m;};
const clamp=(x,lo,hi)=>x<lo?lo:x>hi?hi:x;
const sigmoid=z=>1/(1+Math.exp(-clamp(z,-30,30)));
const fmtS=n=>{if(!Number.isFinite(n))return'n/a';const a=Math.abs(n),s=n<0?'-':'';return a>=1e9?s+'$'+(a/1e9).toFixed(2)+'B':a>=1e6?s+'$'+(a/1e6).toFixed(1)+'M':a>=1e3?s+'$'+(a/1e3).toFixed(1)+'K':s+'$'+a.toFixed(a<100?2:0);};

function mulberry32(seed){
  let a=seed>>>0;
  return()=>{a=(a+0x6D2B79F5)>>>0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};
}

function ageDays(asOf,listedAt){
  if(!listedAt)return null;
  const a=Date.parse(asOf+'T00:00:00Z'),b=Date.parse(listedAt+'T00:00:00Z');
  return Number.isFinite(a)&&Number.isFinite(b)?Math.max(0,Math.floor((a-b)/DAY_MS)):null;
}

const hasRecordedToken=p=>p.gecko_id!==null||p.symbol!==null||(p.mcap_usd!==null&&p.mcap_usd>0);
function exclusionReason(p){
  if(EXCL_CATS.has(p.category||''))return'Excluded category ('+p.category+')';
  if(EXCH_RE.test(p.name))return'Exchange-affiliated product';
  if(VER_RE.test(p.name))return'Versioned pool/release';
  if(WRAP_RE.test(p.name))return'Wrapped or staked derivative';
  return null;
}
const isStructuralExcluded=p=>exclusionReason(p)!==null;

function parseSnapshot(raw){
  const o=typeof raw==='string'?JSON.parse(raw):raw;
  if(!o||!Array.isArray(o.protocols)||!Array.isArray(o.watchlist))throw new Error('Invalid snapshot');
  return o;
}

// Partition snapshot: 100% of snap.watchlist ALWAYS ranked first (never excluded);
// structural exclusions apply ONLY to off-watchlist no-token rows; remaining pre-token rows ranked.
function classifyUniverse(snap){
  const wlSet=new Set(snap.watchlist),wl=[],er=[],ex=[],lv=[],lc=[],le=[],lu=[];
  for(const p of snap.protocols){
    if(wlSet.has(p.slug)){wl.push(p);continue;}
    if(hasRecordedToken(p)){lv.push(p);if(p.mcap_usd>0)(isStructuralExcluded(p)?le:lc).push(p);else lu.push(p);continue;}
    const r=exclusionReason(p);
    if(r)ex.push({protocol:p,reason:r,aboveFloor:p.tvl_usd>=snap.floor_usd});
    else er.push(p);
  }
  for(const a of[wl,er,lc,le,lu])a.sort(bySlug);
  ex.sort((a,b)=>b.protocol.tvl_usd-a.protocol.tvl_usd||bySlug(a.protocol,b.protocol));
  return{wlSet,watchlist:wl,early:er,rankedPool:wl.concat(er),excluded:ex,live:lv,liveCleanPriced:lc,liveExclPriced:le,liveUnpriced:lu,cleanOddsPool:lv.filter(p=>!isStructuralExcluded(p)).concat(wl,er).sort(bySlug)};
}

function solveLinear(A,b){
  const n=b.length,M=A.map((r,i)=>r.concat(b[i]));
  for(let c=0;c<n;c++){
    let pr=c;for(let r=c+1;r<n;r++)if(Math.abs(M[r][c])>Math.abs(M[pr][c]))pr=r;
    [M[c],M[pr]]=[M[pr],M[c]];
    const pv=Math.abs(M[c][c])<1e-12?1e-12:M[c][c];
    for(let j=c;j<=n;j++)M[c][j]/=pv;
    for(let r=0;r<n;r++)if(r!==c&&M[r][c]){const f=M[r][c];for(let j=c;j<=n;j++)M[r][j]-=f*M[c][j];}
  }
  return M.map(r=>r[n]);
}

function fitHuberRidge(X,y,lam,delta,iters=30){
  const n=X.length,p=X[0].length,w=new Array(n).fill(1);let beta=new Array(p).fill(0);
  for(let it=0;it<iters;it++){
    const A=Array.from({length:p},()=>new Array(p).fill(0)),b=new Array(p).fill(0);
    for(let i=0;i<n;i++)for(let j=0;j<p;j++){const wx=w[i]*X[i][j];b[j]+=wx*y[i];for(let k=0;k<p;k++)A[j][k]+=wx*X[i][k];}
    for(let j=0;j<p;j++)A[j][j]+=lam[j]||0;
    beta=solveLinear(A,b);
    for(let i=0;i<n;i++){let pr=0;for(let j=0;j<p;j++)pr+=X[i][j]*beta[j];const r=Math.abs(y[i]-pr);w[i]=r<=delta?1:delta/r;}
  }
  return{beta,weights:w};
}

function fitLogisticL2(X,y,lam,iters=30){
  const n=X.length,p=X[0].length,beta=new Array(p).fill(0),p0=clamp(y.reduce((a,b)=>a+b,0)/n,.01,.99);
  beta[0]=Math.log(p0/(1-p0));
  for(let it=0;it<iters;it++){
    const H=Array.from({length:p},()=>new Array(p).fill(0)),g=new Array(p).fill(0);
    for(let i=0;i<n;i++){
      let z=0;for(let j=0;j<p;j++)z+=X[i][j]*beta[j];
      const pi=sigmoid(z),wi=Math.max(1e-6,pi*(1-pi)),d=y[i]-pi;
      for(let j=0;j<p;j++){g[j]+=X[i][j]*d;const wx=wi*X[i][j];for(let k=0;k<p;k++)H[j][k]+=wx*X[i][k];}
    }
    for(let j=0;j<p;j++){const l=lam[j]||0;g[j]-=l*beta[j];H[j][j]+=l;}
    const st=solveLinear(H,g);let ms=0;for(let j=0;j<p;j++){beta[j]+=st[j];ms=Math.max(ms,Math.abs(st[j]));}
    if(ms<1e-6)break;
  }
  return beta;
}

// Huber-IRLS size curve + LOO-shrunk category residual + Ridge 7d growth on clean priced peers.
function fitValueModel(train,opts){
  const n=train.length,mT=train.reduce((s,p)=>s+Math.log(p.tvl_usd),0)/n;
  const mG=train.reduce((s,p)=>s+Math.asinh((p.change_7d||0)/10),0)/n;
  const X0=train.map(p=>[1,Math.log(p.tvl_usd)-mT]),y=train.map(p=>Math.log(p.mcap_usd));
  const base=fitHuberRidge(X0,y,[0,.1],opts.huberDelta);
  const res=new Array(n),cS=map(),cN=map();
  for(let i=0;i<n;i++){const r=y[i]-(base.beta[0]+base.beta[1]*X0[i][1]),c=train[i].category||'Other';res[i]=r;cS[c]=(cS[c]||0)+r;cN[c]=(cN[c]||0)+1;}
  const X=train.map((p,i)=>{const c=p.category||'Other';return[1,Math.log(p.tvl_usd)-mT,((cS[c]||0)-res[i])/((cN[c]||0)-1+opts.catShrinkVal),Math.asinh((p.change_7d||0)/10)-mG];});
  const fit=fitHuberRidge(X,y,[0,.1,opts.lambdaCatVal,opts.lambdaGrowthVal],opts.huberDelta);
  const absR=X.map((xi,i)=>Math.abs(y[i]-(fit.beta[0]+fit.beta[1]*xi[1]+fit.beta[2]*xi[2]+fit.beta[3]*xi[3]))).sort((a,b)=>a-b);
  const madSd=absR[Math.floor(n/2)]*1.4826,downweighted=fit.weights.filter(w=>w<.7).length;
  function predict(p){
    const c=p.category||'Other',cAdj=(cS[c]||0)/((cN[c]||0)+opts.catShrinkVal);
    const bL=fit.beta[0]+fit.beta[1]*(Math.log(p.tvl_usd)-mT),cL=fit.beta[2]*cAdj,gL=fit.beta[3]*(Math.asinh((p.change_7d||0)/10)-mG),lv=bL+cL+gL;
    return{logVal:lv,vCond:Math.max(1,Math.round(Math.exp(lv))),baseUsd:Math.max(1,Math.round(Math.exp(bL))),catMult:Math.exp(cL),growthMult:Math.exp(gL)};
  }
  return{beta:fit.beta,meanLogTvl:mT,madSd,downweighted,n,predict};
}

// Structural peer tokenization odds: L2-logistic on LOO category rate, age years, OG flag, log TVL.
function fitTokenOdds(train,asOf,opts){
  const n=train.length,y=train.map(p=>hasRecordedToken(p)?1:0);
  let sY=0,sT=0,sA=0,nA=0;const cN=map(),cK=map();
  for(let i=0;i<n;i++){
    const p=train[i],c=p.category||'Other',a=ageDays(asOf,p.listed_at);
    sY+=y[i];sT+=Math.log(p.tvl_usd);if(a!==null){sA+=a;nA++;}cN[c]=(cN[c]||0)+1;cK[c]=(cK[c]||0)+y[i];
  }
  const br=clamp(sY/n,.02,.98),bl=Math.log(br/(1-br)),mT=sT/n,mA=nA?sA/nA:540;
  function rowOf(p,tr,yi){
    const c=p.category||'Other',a=ageDays(asOf,p.listed_at);
    const r=clamp(((cK[c]||0)-(tr?yi:0)+opts.catShrinkOdds*br)/((cN[c]||0)-(tr?1:0)+opts.catShrinkOdds),.02,.98);
    return[1,Math.log(r/(1-r))-bl,a!==null?(a-mA)/365:0,a===null?1:0,Math.log(p.tvl_usd)-mT];
  }
  const l=opts.lambdaOdds,beta=fitLogisticL2(train.map((p,i)=>rowOf(p,true,y[i])),y,[0,l,l,l,l]);
  function predict(p){
    const x=rowOf(p,false,0),c=p.category||'Other',base=beta[0],cat=beta[1]*x[1],age=beta[2]*x[2]+beta[3]*x[3],tvl=beta[4]*x[4];
    return{prob:sigmoid(base+cat+age+tvl),parts:{base:rn(base,3),cat:rn(cat,3),age:rn(age,3),tvl:rn(tvl,3)},catTotal:cN[c]||0,catTokenized:cK[c]||0};
  }
  return{beta,baseRate:br,n,predict};
}

function starterPredictLog(p,asOf){
  const a=ageDays(asOf,p.listed_at),g=clamp(p.change_7d??0,-60,120);
  return Math.log(Math.max(1,p.tvl_usd*.25*(1+g/200)*(.6+(Math.min(a??365,1095)/1095)*.4)));
}
function evalReg(act,pred){
  const n=act.length,ae=act.map((a,i)=>Math.abs(a-pred[i])).sort((a,b)=>a-b);
  return{medFactor:rn(Math.exp(ae[Math.floor(n/2)]),2),geoFactor:rn(Math.exp(ae.reduce((s,v)=>s+v,0)/n),2),within3x:rn(100*ae.filter(v=>v<=Math.log(3)).length/n,1)};
}
function evalCls(y,p){
  let pos=0,neg=0,w=0,br=0;
  for(let i=0;i<y.length;i++){br+=(y[i]-p[i])**2;if(y[i])pos++;else neg++;}
  for(let i=0;i<y.length;i++)if(y[i])for(let j=0;j<y.length;j++)if(!y[j])w+=p[i]>p[j]?1:p[i]===p[j]?.5:0;
  return{auc:rn(w/(pos*neg),3),brier:rn(br/y.length,3)};
}
function kFoldPred(arr,fn){
  const pr=new Array(arr.length);
  for(let f=0;f<10;f++){
    const tr=[],te=[],id=[];arr.forEach((x,i)=>{if(i%10===f){te.push(x);id.push(i);}else tr.push(x);});
    const r=fn(tr,te);id.forEach((k,j)=>{pr[k]=r[j];});
  }
  return pr;
}

function runCrossValidation(cleanPriced,cleanOddsPool,asOf,opts){
  const pr=cleanPriced.slice().sort(bySlug),byDt=(a,b)=>a.listed_at<b.listed_at?-1:a.listed_at>b.listed_at?1:bySlug(a,b);
  const dV=pr.filter(p=>p.listed_at).sort(byDt),spV=Math.floor(dV.length*.45),a10=pr.map(p=>Math.log(p.mcap_usd)),aW=dV.slice(spV).map(p=>Math.log(p.mcap_usd));
  const evV=(label,status,fn)=>({label,status,cv10:evalReg(a10,kFoldPred(pr,fn)),wf:evalReg(aW,dV.slice(spV).map((p,k)=>fn(dV.slice(0,spV+k),[p])[0]))});
  const fitP=(o)=>(tr,te)=>{const m=fitValueModel(tr,o);return te.map(p=>m.predict(p).logVal);};
  const valueAblation=[
    {label:'Starter linear (0.25x TVL x g x age)',status:'baseline',cv10:evalReg(a10,pr.map(p=>starterPredictLog(p,asOf))),wf:evalReg(aW,dV.slice(spV).map(p=>starterPredictLog(p,asOf)))},
    evV('Huber TVL size curve only','kept',fitP({...opts,lambdaCatVal:1e6,lambdaGrowthVal:1e6})),
    evV('+ LOO-shrunk category residual','kept',fitP({...opts,lambdaGrowthVal:1e6})),
    evV('+ Ridge 7d growth (Selected Model)','selected',fitP(opts)),
    evV('Diagnostic: + Age in Value (worse WF)','rejected',(tr,te)=>{
      const mT=tr.reduce((s,p)=>s+Math.log(p.tvl_usd),0)/tr.length,ag=tr.map(p=>ageDays(asOf,p.listed_at)).filter(a=>a!==null),mA=ag.length?ag.reduce((s,v)=>s+v,0)/ag.length:540;
      const f=fitHuberRidge(tr.map(p=>{const a=ageDays(asOf,p.listed_at);return[1,Math.log(p.tvl_usd)-mT,a!==null?(a-mA)/365:0];}),tr.map(p=>Math.log(p.mcap_usd)),[0,.1,4],opts.huberDelta,25);
      return te.map(p=>{const a=ageDays(asOf,p.listed_at);return f.beta[0]+f.beta[1]*(Math.log(p.tvl_usd)-mT)+f.beta[2]*(a!==null?(a-mA)/365:0);});
    })
  ];
  const pl=cleanOddsPool.slice().sort(bySlug),y10=pl.map(p=>hasRecordedToken(p)?1:0);
  const p10=kFoldPred(pl,(tr,te)=>{const om=fitTokenOdds(tr,asOf,opts);return te.map(p=>om.predict(p).prob);});
  const dO=pl.filter(p=>p.listed_at).sort(byDt),ogO=pl.filter(p=>!p.listed_at),spO=Math.floor(dO.length*.55),wY=dO.slice(spO).map(p=>hasRecordedToken(p)?1:0);
  const wP=dO.slice(spO).map((p,k)=>fitTokenOdds(ogO.concat(dO.slice(0,spO+k)),asOf,opts).predict(p).prob);
  return{valueN:pr.length,valueWfN:aW.length,valueAblation,oddsN:pl.length,oddsWfN:wY.length,oddsCv10:evalCls(y10,p10),oddsWf:evalCls(wY,wP)};
}

// Deterministic Mulberry32 paired bootstrap for P10-P90 EV intervals and rank ranges.
function runBootstrap(cleanPriced,cleanOddsPool,rankedPool,asOf,opts){
  const B=opts.bootstrapB||160,rng=mulberry32(0x20261114),nR=rankedPool.length,nV=cleanPriced.length,nO=cleanOddsPool.length,ow=opts.oddsWeight;
  const evS=Array.from({length:nR},()=>new Array(B)),rkS=Array.from({length:nR},()=>new Array(B));
  for(let b=0;b<B;b++){
    const vm=fitValueModel(Array.from({length:nV},()=>cleanPriced[Math.floor(rng()*nV)]),opts);
    const om=fitTokenOdds(Array.from({length:nO},()=>cleanOddsPool[Math.floor(rng()*nO)]),asOf,opts);
    const ord=rankedPool.map((p,i)=>{const ev=Math.max(1,Math.round(vm.predict(p).vCond*(ow*om.predict(p).prob+(1-ow))));evS[i][b]=ev;return{i,ev,slug:p.slug};}).sort((a,c)=>c.ev-a.ev||(a.slug<c.slug?-1:1));
    for(let r=0;r<nR;r++)rkS[ord[r].i][b]=r+1;
  }
  const out=map(),lo=Math.floor(B*.1),hi=Math.min(B-1,Math.floor(B*.9));
  for(let i=0;i<nR;i++){evS[i].sort((a,b)=>a-b);rkS[i].sort((a,b)=>a-b);out[rankedPool[i].slug]={evLow:evS[i][lo],evHigh:evS[i][hi],rankLow:rkS[i][lo],rankHigh:rkS[i][hi]};}
  return out;
}

function closestLivePeers(p,cleanPriced,k=3){
  const lt=Math.log(p.tvl_usd);
  return cleanPriced.map(q=>({q,d:Math.abs(Math.log(q.tvl_usd)-lt)+(q.category===p.category?0:1.15)})).sort((a,b)=>a.d-b.d||bySlug(a.q,b.q)).slice(0,k)
    .map(({q})=>({slug:q.slug,name:q.name,category:q.category,tvl_usd:q.tvl_usd,mcap_usd:q.mcap_usd,ratio:rn(q.mcap_usd/q.tvl_usd,3)}));
}

function chainProfile(chains){
  const b=chains.find(c=>LOW_FEE.has(c))||chains[0]||'Ethereum';
  if(b==='Ethereum')return{chain:'Ethereum',txGas:6.5,bridge:0,gasBuf:35};
  if(b==='Bitcoin')return{chain:'Bitcoin',txGas:5,bridge:5,gasBuf:25};
  return LOW_FEE.has(b)?{chain:b,txGas:.35,bridge:1.5,gasBuf:5}:{chain:b,txGas:1.25,bridge:2.5,gasBuf:10};
}

const CAT_RULES=[
  [/curator/,'USDC/WETH',.01,'flagship curated vault and hold ERC-4626 shares'],
  [/allocator/,'USDC/ETH',.01,'primary liquid vault and keep unwrapped receipt shares'],
  [/rwa/,'USDC',.01,'yield-bearing RWA token (KYC if gated) in self-custody'],
  [/lend|cdp|collateral/,'USDC',.01,'lending collateral pool (borrow <=25% LTV correlated)'],
  [/dex|liquidity/,'USDC+pair',.025,'top stable/blue-chip LP pool plus 3 organic weekly swaps'],
  [/derivative|basis|interest rate/,'USDC',.015,'delta-neutral margin/basis vault or 4 maker orders'],
  [/restak|staking|btc/,'native/BTC',.015,'delegated staking contract and hold the receipt token'],
  [/yield|farm|index/,'USDC',.01,'lowest-IL autocompounding or fixed-yield strategy'],
  [/stable|payment|card|cedefi/,'USDC',.015,'mint/settlement account with 3 separate weekly transfers'],
  [/prediction/,'USDC',.03,'hedged maker positions across 3 liquid binary markets'],
  [/insurance/,'USDC',.02,'active cover underwriting or policy held to expiry']
];

// Costed pro-rata Season-1 farm economics & 7-step concrete runbook derived from snapshot figures.
function buildFarmPlan(p,age,evUsd,vCondUsd,cfg){
  const c={...DEFAULT_FARM_CFG,...(cfg||{})},cap=c.capitalUsd,capS='$'+Math.round(cap).toLocaleString('en-US');
  const holdDays=age===null?45:age<180?75:age<540?60:45,ch=chainProfile(p.chains),catL=(p.category||'').toLowerCase();
  const r=CAT_RULES.find(x=>x[0].test(catL)),asset=r?r[1]:'USDC',oppApr=r?r[2]:.02,act=r?r[3]:'core contract through the epoch';
  const reb=Math.max(2,Math.ceil(holdDays/21)),g0=rn(ch.txGas,2),g1=rn(ch.txGas*1.5,2),g2=rn(reb*ch.txGas,2),g3=rn(ch.txGas*2,2);
  const gasCost=rn(g0+g1+g2+g3,2),bridgeCost=rn(ch.bridge,2),oppCost=rn(cap*oppApr*(holdDays/365),2),totalCost=rn(gasCost+bridgeCost+oppCost,2);
  const sh=c.airdropPct/100,tf=Math.min(1,holdDays/c.seasonDays),ps=cap/(p.tvl_usd+cap);
  const grossEv=rn(evUsd*sh*ps*tf,2),grossCond=rn(vCondUsd*sh*ps*tf,2),netEv=rn(grossEv-totalCost,2);
  const chkMin=Math.max(15,Math.ceil(holdDays/14)*5),totalMin=70+chkMin,totalHours=rn(totalMin/60,2),netPerHour=rn(netEv/totalHours,2);
  const marg=(evUsd*sh*tf)/p.tvl_usd-oppApr*(holdDays/365),breakevenUsd=marg>1e-7?Math.ceil((gasCost+bridgeCost)/marg):null;
  const verdict=netEv>0&&netPerHour>=c.hourlyThreshold?'FARM':netEv>0?'SELECTIVE':'SKIP';
  const g7=p.change_7d,g7S=g7===null?'n/a':(g7>=0?'+':'')+g7.toFixed(1)+'%';
  const risk=g7!==null&&g7<-12?'Sharp 7d drop; exit if >25% drawdown.':g7!==null&&g7>40?'Fast 7d inflow raises dilution; re-check day 14.':'Steady TVL; verify bi-weekly.';
  const beTxt=breakevenUsd===null?'diluted beyond spread':'BE '+fmtS(breakevenUsd);
  const chSum=p.chains.length>1?`${ch.chain} (cheapest of ${p.chains.length})`:ch.chain;
  const steps=[
    {title:'Wallet & Pre-Token Gate',text:`Isolated wallet for ${p.name} on ${ch.chain}; verify no live token (${verdict} @ ${capS}; ${beTxt}).`,cost:`$${g0.toFixed(2)} gas`,time:'10 min'},
    {title:'Fund Cheapest Chain',text:`Route ${capS} ${asset} onto ${chSum} + $${ch.gasBuf} gas buffer.`,cost:`$${bridgeCost.toFixed(2)} bridge`,time:'10 min'},
    {title:'Core Protocol Deposit',text:`Deploy ${capS} into ${p.name}'s ${act} on ${ch.chain}.`,cost:`$${g1.toFixed(2)} gas`,time:'15 min'},
    {title:'Multi-Epoch Activity',text:`Hold ${holdDays}d with ${reb} actions (compound/rebalance) to pass active-wallet checks.`,cost:`$${g2.toFixed(2)} gas + $${oppCost.toFixed(2)} opp`,time:`${chkMin} min`},
    {title:'TVL & Dilution Guardrail',text:`Audit weekly TVL & caps (7d: ${g7S}). ${risk}`,cost:'$0.00',time:'10 min'},
    {title:'Snapshot Proof Export',text:`Log tx hashes, timestamps & epoch points on ${ch.chain} before TGE.`,cost:'$0.00',time:'10 min'},
    {title:'Claim & Capital Unwind',text:`Claim TGE (gross ${fmtS(grossEv)}, net ${fmtS(netEv)}, ${fmtS(netPerHour)}/h @ ${c.airdropPct}%), unwind ${capS}, revoke approvals.`,cost:`$${g3.toFixed(2)} exit`,time:'15 min'}
  ];
  const stepStrings=steps.map(st=>{const s=`${st.title}: ${st.text} Cost: ${st.cost}. Time: ${st.time}.`;return s.length>596?s.slice(0,593)+'...':s;});
  return{verdict,chain:ch.chain,capitalUsd:cap,holdDays,grossEv,grossCond,gasCost,bridgeCost,oppCost,totalCost,netEv,totalMin,totalHours,netPerHour,breakevenUsd,steps,stepStrings};
}

function buildRadar(snap,modelOpts,farmCfg,skipCvBoot){
  const mOpts={...DEFAULT_MODEL_OPTS,...(modelOpts||{})},fCfg={...DEFAULT_FARM_CFG,...(farmCfg||{})};
  const L=classifyUniverse(snap),vm=fitValueModel(L.liveCleanPriced,mOpts),om=fitTokenOdds(L.cleanOddsPool,snap.as_of,mOpts);
  const cv=skipCvBoot?null:runCrossValidation(L.liveCleanPriced,L.cleanOddsPool,snap.as_of,mOpts);
  const boot=skipCvBoot?null:runBootstrap(L.liveCleanPriced,L.cleanOddsPool,L.rankedPool,snap.as_of,mOpts);
  const scored=L.rankedPool.map(p=>{
    const age=ageDays(snap.as_of,p.listed_at),v=vm.predict(p),o=om.predict(p);
    const ev=Math.max(1,Math.round(v.vCond*(mOpts.oddsWeight*o.prob+(1-mOpts.oddsWeight))));
    const farm=buildFarmPlan(p,age,ev,v.vCond,fCfg),bi=boot?boot[p.slug]:{evLow:Math.round(ev*.65),evHigh:Math.round(ev*1.45),rankLow:1,rankHigh:L.rankedPool.length};
    return{p,wl:L.wlSet.has(p.slug),age,v,o,ev,farm,bi,peers:closestLivePeers(p,L.liveCleanPriced,3)};
  }).sort((a,b)=>b.ev-a.ev||bySlug(a.p,b.p));

  const fc={FARM:0,SELECTIVE:0,SKIP:0},stepsBySlug=map();
  const rows=scored.map((s,i)=>{
    fc[s.farm.verdict]++;const{steps:_s,stepStrings,...fSum}=s.farm;stepsBySlug[s.p.slug]=stepStrings;
    return{rank:i+1,slug:s.p.slug,name:s.p.name,category:s.p.category,chains:s.p.chains,tvl_usd:s.p.tvl_usd,change_7d:s.p.change_7d,listed_at:s.p.listed_at,age_days:s.age,tier:s.wl?'watchlist':(s.p.tvl_usd>=snap.floor_usd?'off_wl':'early'),v_cond:s.v.vCond,base_usd:s.v.baseUsd,cat_mult:rn(s.v.catMult,3),growth_mult:rn(s.v.growthMult,3),p_tok:rn(s.o.prob,4),odds_parts:s.o.parts,cat_tok_n:s.o.catTotal,cat_tok_k:s.o.catTokenized,implied_value_usd:s.ev,ev_p10:s.bi.evLow,ev_p90:s.bi.evHigh,rank_p10:s.bi.rankLow,rank_p90:s.bi.rankHigh,peers:s.peers,farm:fSum};
  });
  const livePeers=L.liveCleanPriced.map(x=>({slug:x.slug,name:x.name,category:x.category,tvl_usd:x.tvl_usd,mcap_usd:x.mcap_usd,symbol:x.symbol,fitted_usd:vm.predict(x).vCond})).sort((a,b)=>b.mcap_usd-a.mcap_usd||bySlug(a,b));
  const liveOther=L.liveExclPriced.concat(L.liveUnpriced).map(x=>({slug:x.slug,name:x.name,category:x.category,tvl_usd:x.tvl_usd,mcap_usd:x.mcap_usd,symbol:x.symbol,excluded_struct:isStructuralExcluded(x)})).sort((a,b)=>b.tvl_usd-a.tvl_usd||bySlug(a,b));
  const excluded=L.excluded.map(e=>({slug:e.protocol.slug,name:e.protocol.name,category:e.protocol.category,chains:e.protocol.chains,tvl_usd:e.protocol.tvl_usd,reason:e.reason,aboveFloor:e.aboveFloor}));
  const radar={as_of:snap.as_of,floor_usd:snap.floor_usd,model_opts:mOpts,farm_cfg:fCfg,counts:{total:snap.protocols.length,watchlist:L.watchlist.length,early:L.early.length,ranked:rows.length,excluded:excluded.length,live:L.live.length,liveCleanPriced:livePeers.length,liveExclPriced:L.liveExclPriced.length,liveUnpriced:L.liveUnpriced.length,farm:fc},model_fit:{value_beta:vm.beta.map(x=>rn(x,4)),value_mean_log_tvl:rn(vm.meanLogTvl,4),value_mad_sd:rn(vm.madSd,3),value_downweighted:vm.downweighted,odds_beta:om.beta.map(x=>rn(x,4))},cv,rows,livePeers,liveOther,excluded};
  return{radar,stepsBySlug};
}

function verifyIntegrity(radar,snap){
  const c=radar.counts,sum=c.watchlist+c.early+c.excluded+c.live,wlSet=new Set(snap.watchlist);
  let wlN=0,mono=true,refitOk=true;
  for(let i=0;i<radar.rows.length;i++){if(wlSet.has(radar.rows[i].slug))wlN++;if(i>0&&radar.rows[i].implied_value_usd>radar.rows[i-1].implied_value_usd)mono=false;}
  if(snap&&snap.protocols){
    const L=classifyUniverse(snap),vm=fitValueModel(L.liveCleanPriced,radar.model_opts),om=fitTokenOdds(L.cleanOddsPool,snap.as_of,radar.model_opts),w=radar.model_opts.oddsWeight,byS=map();
    for(const p of L.rankedPool)byS[p.slug]=p;
    for(const r of radar.rows){const p=byS[r.slug];if(!p||Math.max(1,Math.round(vm.predict(p).vCond*(w*om.predict(p).prob+(1-w))))!==r.implied_value_usd){refitOk=false;break;}}
  }
  const checks=[{id:'universe',ok:sum===c.total,text:`${sum}/${c.total} accounted`},{id:'watchlist',ok:wlN===snap.watchlist.length,text:`${wlN}/${snap.watchlist.length} watchlist`},{id:'order',ok:mono&&radar.rows.length>=100,text:`monotonic ${radar.rows.length}`},{id:'refit',ok:refitOk,text:refitOk?'browser refit exact':'refit mismatch'}];
  return{ok:checks.every(x=>x.ok),checks};
}

const api={DEFAULT_MODEL_OPTS,DEFAULT_FARM_CFG,parseSnapshot,ageDays,hasRecordedToken,isStructuralExcluded,classifyUniverse,fitHuberRidge,fitLogisticL2,fitValueModel,fitTokenOdds,runCrossValidation,runBootstrap,closestLivePeers,buildFarmPlan,buildRadar,verifyIntegrity};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RADAR_MODEL=api;
})(typeof globalThis!=='undefined'?globalThis:window);
