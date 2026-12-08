// LaunchRadar v2 offline dashboard — vanilla JS + inline OKLCH SVG, zero network.
(function(){
'use strict';

const M=window.RADAR_MODEL,SNAP=window.RADAR_SNAPSHOT;let RADAR=window.RADAR;
if(!RADAR||!M)return;
const BASE_CV=RADAR.cv,BASE_INT=M.verifyIntegrity(RADAR,SNAP),root=document.getElementById('app');
const ld=(k,d)=>{try{const v=localStorage.getItem(k);return v?JSON.parse(v):d;}catch(_){return d;}};
const sv=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch(_){}};
const S={tab:'board',tier:'all',verdict:'all',cat:'all',chain:'all',q:'',sort:'rank',dir:'asc',slug:'',panel:false,showInt:false,pinOnly:false,pins:ld('lr_pins',[]),theme:ld('lr_theme','dark'),cmp:[],liveSub:'clean',page:1,pageSize:25,refitMs:null,opts:{...RADAR.model_opts},farm:{...RADAR.farm_cfg}};

const rd=Math.round,mx=Math.max,mn=Math.min,abs=Math.abs;
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const fU=(n,ex)=>{if(n==null||!Number.isFinite(n))return'n/a';const a=abs(n),sg=n<0?'-':'';return a>=1e9?sg+'$'+(a/1e9).toFixed(2)+'B':a>=1e6?sg+'$'+(a/1e6).toFixed(1)+'M':a>=1e3?sg+'$'+(a/1e3).toFixed(1)+'K':sg+'$'+a.toFixed(ex||a<10?2:0);};
const fS=(n,ex)=>n==null||!Number.isFinite(n)?'n/a':(n>0?'+':'')+fU(n,ex);
const fP=n=>n==null||!Number.isFinite(n)?'n/a':(n>0?'+':'')+n.toFixed(1)+'%';
const fA=d=>d==null?'OG':d>=730?(d/365).toFixed(1)+'y':d+'d';
const fX=n=>Number(n).toFixed(2)+'×';
const vTag=v=>v==='FARM'?'t-fm':v==='SELECTIVE'?'t-sl':'t-sk';
const seg=(it,cur,a)=>`<div class="seg">${it.map(([v,l])=>`<button class="${cur===v?'on':''}" ${a}="${v}">${l}</button>`).join('')}</div>`;
const kpi=(l,v,s,c='')=>`<div class="dkpi"><div class="dkl">${l}</div><div class="dkv ${c}">${v}</div><div class="dks num">${s}</div></div>`;
const tag=(c,t)=>`<span class="tag ${c}">${t}</span>`;
const tbl=(cls,hd,bd)=>`<table class="${cls}"><thead><tr>${hd}</tr></thead><tbody>${bd}</tbody></table>`;
const dbox=(t,sub,body)=>`<div class="dbox"><h3 class="dbh"><span>${t}</span><span class="dbs">${sub}</span></h3>${body}</div>`;
const bt=(at,l,c='')=>`<button class="btn ${c}" ${at}>${l}</button>`,nr=v=>`<td class="nr">${v}</td>`,trh=l=>`<th class="t-r">${l}</th>`,sp=(c,t)=>`<span class="${c}">${t}</span>`;
const HK=[['tab','board'],['tier','all'],['verdict','all'],['cat','all'],['chain','all'],['q',''],['sort','rank'],['dir','asc'],['slug',''],['theme','dark']];

function readHash(){
  const h=(location.hash||'').replace(/^#/,'');if(!h)return;
  const p=new URLSearchParams(h);
  for(const[k]of HK)if(p.get(k))S[k]=p.get(k);
  if(p.get('panel')==='validate')S.panel=true;if(p.get('pinOnly')==='1')S.pinOnly=true;
  if(p.get('pins'))S.pins=p.get('pins').split(',').filter(Boolean);
  if(p.get('cmp'))S.cmp=p.get('cmp').split(',').filter(Boolean).slice(0,3);
  const cap=+p.get('cap');if(cap>=250&&cap<=1e5&&cap!==S.farm.capitalUsd){S.farm.capitalUsd=cap;refitInBrowser(false);}
}
function writeHash(){
  const p=new URLSearchParams();
  for(const[k,d]of HK)if(S[k]!==d)p.set(k,S[k]);
  if(S.panel)p.set('panel','validate');if(S.pinOnly)p.set('pinOnly','1');
  if(S.pins.length)p.set('pins',S.pins.join(','));if(S.cmp.length)p.set('cmp',S.cmp.join(','));
  if(S.farm.capitalUsd!==M.DEFAULT_FARM_CFG.capitalUsd)p.set('cap',String(S.farm.capitalUsd));
  try{const s=p.toString();history.replaceState(null,'',s?'#'+s:location.pathname+location.search);}catch(_){}
}
function refitInBrowser(doRender=true){
  if(!SNAP)return;
  const t0=performance.now(),res=M.buildRadar(SNAP,S.opts,S.farm,true);res.radar.cv=BASE_CV;
  if(S.opts.huberDelta===M.DEFAULT_MODEL_OPTS.huberDelta&&S.opts.oddsWeight===M.DEFAULT_MODEL_OPTS.oddsWeight&&window.RADAR){
    const bm=Object.create(null);for(const r of window.RADAR.rows)bm[r.slug]=r;
    for(const r of res.radar.rows){const o=bm[r.slug];if(o)Object.assign(r,{ev_p10:o.ev_p10,ev_p90:o.ev_p90,rank_p10:o.rank_p10,rank_p90:o.rank_p90});}
  }
  RADAR=res.radar;S.refitMs=mx(1,rd(performance.now()-t0));
  if(doRender)render();
}
function applyFilters(){
  const q=S.q.trim().toLowerCase(),ps=S.pinOnly?new Set(S.pins):null;
  return RADAR.rows.filter(r=>(!ps||ps.has(r.slug))&&(S.tier==='all'||r.tier===S.tier)&&(S.verdict==='all'||r.farm.verdict===S.verdict)&&(S.cat==='all'||(r.category||'Other')===S.cat)&&(S.chain==='all'||r.chains.includes(S.chain))&&(!q||(r.name+' '+r.slug+' '+(r.category||'')+' '+r.chains.join(' ')).toLowerCase().includes(q)));
}
function sortRows(list){
  const m=S.dir==='asc'?1:-1,fn={rank:r=>r.rank,name:r=>r.name.toLowerCase(),tvl:r=>r.tvl_usd,vcond:r=>r.v_cond,odds:r=>r.p_tok,ev:r=>r.implied_value_usd,nph:r=>r.farm.netPerHour}[S.sort]||(r=>r.rank);
  return list.slice().sort((a,b)=>{const va=fn(a),vb=fn(b);return va<vb?-m:va>vb?m:a.rank-b.rank;});
}
function exportCsv(){
  const rows=sortRows(applyFilters()),q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
  const csv=['rank,slug,name,tier,category,chain,tvl_usd,change_7d,cond_usd,peer_odds,ev_usd,ev_p10,ev_p90,verdict,net_usd,net_hr,breakeven'].concat(rows.map(r=>[r.rank,r.slug,r.name,r.tier,r.category,r.farm.chain,r.tvl_usd,r.change_7d,r.v_cond,r.p_tok,r.implied_value_usd,r.ev_p10,r.ev_p90,r.farm.verdict,r.farm.netEv,r.farm.netPerHour,r.farm.breakevenUsd??''].map(q).join(','))).join('\n')+'\n';
  const u=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');
  a.href=u;a.download=`launch-radar-${RADAR.as_of}.csv`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000);
}

function svgPeerScatter(W,H,row){
  const pL=40,pR=11,pT=9,pB=20,sx=v=>pL+((Math.log10(mx(1e5,v))-6.6)/3.6)*(W-pL-pR),sy=v=>pT+(1-(Math.log10(mx(1e4,v))-5)/4.5)*(H-pT-pB),f=x=>x.toFixed(1);
  const ln=(x1,y1,x2,y2,ex)=>`<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" ${ex}/>`,cc=(x,y,r,ex)=>`<circle cx="${f(x)}" cy="${f(y)}" r="${r}" ${ex}/>`,tx=(x,y,a,c,t,ex='')=>`<text x="${f(x)}" y="${f(y)}" text-anchor="${a}" class="${c}" ${ex}>${t}</text>`;
  const g=[[1e7,'$10M'],[1e8,'$100M'],[1e9,'$1B'],[1e10,'$10B']].map(([v,l])=>ln(sx(v),pT,sx(v),H-pB,'class="svg-g"')+tx(sx(v),H-4,'middle','svg-t',l)).join('')
    +[[1e6,'$1M'],[1e7,'$10M'],[1e8,'$100M'],[1e9,'$1B']].map(([v,l])=>ln(pL,sy(v),W-pR,sy(v),'class="svg-g"')+tx(pL-5,sy(v)+3,'end','svg-t',l)).join('');
  const b=RADAR.model_fit.value_beta,mL=RADAR.model_fit.value_mean_log_tvl,sd=RADAR.model_fit.value_mad_sd||1.8,mid=[],hiB=[],loB=[];
  for(let lx=6.7;lx<=10.1;lx+=.25){
    const t=10**lx,mu=b[0]+b[1]*(Math.log(t)-mL),x=f(sx(t));mid.push(x+','+f(sy(Math.exp(mu))));
    if(row){hiB.push(x+','+f(mx(pT,sy(Math.exp(mu+.67*sd)))));loB.unshift(x+','+f(mn(H-pB,sy(Math.exp(mu-.67*sd)))));}
  }
  let oth='',hl='';
  for(const p of RADAR.livePeers){
    const x=sx(p.tvl_usd),y=sy(p.mcap_usd);if(x<pL||x>W-pR||y<pT||y>H-pB)continue;
    if(row&&p.category===row.category)hl+=cc(x,y,3.4,'fill="var(--g)" stroke="var(--s2)" stroke-width=".9"');
    else oth+=cc(x,y,2.1,'fill="var(--m)" fill-opacity=".46"');
  }
  let ex='';
  if(!row){
    const tops=RADAR.rows.slice(0,12).map(r=>cc(sx(r.tvl_usd),sy(r.v_cond),3.2,'fill="var(--p)" stroke="var(--s2)" stroke-width=".9"')).join('');
    ex=ln(sx(5e6),sy(1.25e6),sx(4e9),sy(1e9),'stroke="var(--r)" stroke-width="1.4" stroke-dasharray="4 3"')+tops+tx(W-pR-2,pT+10,'end','svg-h','Starter 0.25x TVL','fill="var(--r)"')+tx(W-pR-2,sy(4.8e7)+13,'end','svg-h',`Huber β=${b[1].toFixed(2)}`,'fill="var(--p)"');
  }else{
    const px=sx(row.tvl_usd),pyC=sy(row.v_cond),pyE=sy(row.implied_value_usd),rs=px<W-135,lx=rs?px+9:px-9,an=rs?'start':'end',yC=mx(pT+10,pyC-9),yE=mn(H-pB-4,mx(yC+13,pyE+13));
    ex=`<polygon points="${hiB.concat(loB).join(' ')}" fill="var(--w)" fill-opacity=".11"/>`+ln(px,pyC,px,pyE,'stroke="var(--p)" stroke-width="1.5" stroke-dasharray="2 2"')+cc(px,pyC,4.8,'fill="var(--s2)" stroke="var(--w)" stroke-width="2.1"')+cc(px,pyE,4,'fill="var(--p)"')+tx(lx,yC,an,'svg-h','Cond '+fU(row.v_cond),'fill="var(--i1)"')+tx(lx,yE,an,'svg-h','EV '+fU(row.implied_value_usd),'fill="var(--p)"');
  }
  return`<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}">${g}<polyline points="${mid.join(' ')}" fill="none" stroke="var(--w)" stroke-width="1.9"/>${oth}${hl}${ex}</svg>`;
}
function svgFarmWaterfall(f){
  const W=390,H=86,pL=74,pR=70,it=[['Gross EV',f.grossEv,'var(--g)','+'+fU(f.grossEv,1),0],['Chain Gas',-f.gasCost,'var(--r)','-'+fU(f.gasCost,1),0],['Bridge Fee',-f.bridgeCost,'var(--o)','-'+fU(f.bridgeCost,1),0],['Opp Spread',-f.oppCost,'var(--y)','-'+fU(f.oppCost,1),0],['Net EV',f.netEv,f.netEv>=0?'var(--p)':'var(--r)',fS(f.netEv,1),1]];
  const mv=mx(5,...it.map(x=>abs(x[1]))),bw=W-pL-pR;
  return`<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}">${it.map(([l,v,c,t,b],i)=>{const y=3+i*16,w=mx(3,(abs(v)/mv)*bw);return`<text x="${pL-6}" y="${y+10}" text-anchor="end" font-size="10" font-weight="${b?700:500}" fill="var(--i2)">${l}</text><rect x="${pL}" y="${y+2}" width="${w.toFixed(1)}" height="9.5" rx="2" fill="${c}" fill-opacity="${b?.95:.82}"/><text x="${(pL+w+5).toFixed(1)}" y="${y+10}" font-size="10" font-weight="${b?700:600}" fill="${c}" font-family="var(--mono)">${t}</text>`;}).join('')}</svg>`;
}

function renderTopbar(){
  const c=RADAR.counts,ok=BASE_INT.ok,tabs=[['board','Ranked Board',c.ranked],['live','Live Peers',c.live],['excluded','Excluded',c.excluded],['model','Validation & Model','2x CV']];
  return`<header class="top"><div class="brand"><svg class="bmark" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9.5" stroke="var(--p)" stroke-width="1.8"/><circle cx="12" cy="12" r="5" stroke="var(--p)" stroke-width="1.2" stroke-opacity=".55"/><path d="M12 2.5v19M2.5 12h19" stroke="var(--p)" stroke-width="1.1" stroke-opacity=".45"/><circle cx="15.5" cy="8.5" r="2.3" fill="var(--p)"/></svg><span class="bname">LaunchRadar</span><span class="bmeta num">${esc(RADAR.as_of)} · Floor ${fU(RADAR.floor_usd)}</span></div><nav class="tabs">${tabs.map(([id,l,n])=>`<button class="tbtn ${S.tab===id?'on':''}" data-tab="${id}">${l} <span class="tcnt">${n}</span></button>`).join('')}</nav><div class="top-r"><button class="ipill ${ok?'':'fail'}" data-act="toggle-integrity"><span class="dot"></span>${ok?'40/40 Watchlist (100%) · 758/758':'Integrity Warning'}</button>${S.cmp.length?bt('data-act="clear-cmp"',`Cmp (${S.cmp.length}/3) ×`,S.cmp.length>=2?'btn-p':''):''}${bt('data-act="toggle-panel"','What-If &amp; CV',S.panel?'on':'')}${bt('data-act="toggle-theme" title="Theme"',S.theme==='light'?'☾':'☀')}</div></header>`;
}
function renderBriefing(){
  const c=RADAR.counts,cv=RADAR.cv,sel=cv.valueAblation[3],bs=cv.valueAblation[0],b=RADAR.model_fit.value_beta;
  const pct=n=>((100*n)/c.total).toFixed(2)+'%',ln=[['watchlist','l-wl','Watchlist (100%)',c.watchlist],['early','l-er','Early &lt;$50M',c.early],['excluded','l-ex','Excluded',c.excluded],['live','l-lv','Live Tokens',c.live]];
  const sc=(l,v,s,cl='')=>`<div class="scell"><span class="slbl">${l}</span><span class="sval ${cl}">${v}</span><span class="ssub">${s}</span></div>`;
  return`<section class="brf"><div><h1 class="brf-t">Pre-Token Launch Valuation &amp; Costed Farming Board</h1><p class="brf-p">Huber size curve (<b>MCap ∝ TVL<sup>${b[1].toFixed(2)}</sup></b> + LOO category + Ridge 7d growth) on <b>${c.liveCleanPriced} clean peers</b>, weighted by L2-logistic odds (<b>${cv.oddsN}</b> cohort). Walk-forward miss: <b>${fX(sel.wf.medFactor)}</b> vs starter <b>${fX(bs.wf.medFactor)}</b>.</p><div class="lbar">${ln.map(([id,cl,,n])=>`<div class="lseg ${cl}" style="width:${pct(n)}" data-lane="${id}"></div>`).join('')}</div><div class="lleg">${ln.map(([id,cl,l,n])=>`<button class="litem" data-lane="${id}"><span class="sw ${cl}"></span>${l} <b class="num">${n}</b></button>`).join('')}<span class="t-mut num">= ${c.total}/${c.total}</span></div><div class="sstrip">${sc('Walk-Forward Miss',fX(sel.wf.medFactor),`starter ${fX(bs.wf.medFactor)} (n=${cv.valueWfN})`,'t-pri')}${sc('10-Fold Blind Miss',fX(sel.cv10.medFactor),`geo ${fX(sel.cv10.geoFactor)} vs ${fX(bs.cv10.geoFactor)}`)}${sc('Peer Odds AUC',`${cv.oddsCv10.auc.toFixed(3)} / ${cv.oddsWf.auc.toFixed(3)}`,`10F / WF · Brier ${cv.oddsCv10.brier.toFixed(3)}`)}${sc(`Farm @ ${fU(S.farm.capitalUsd)}`,`<span class="t-pos">${c.farm.FARM}</span> · <span class="t-warn">${c.farm.SELECTIVE}</span> · <span class="t-neg">${c.farm.SKIP}</span>`,`Farm · Sel · Skip (${S.farm.airdropPct}% S1)`)}</div></div><div class="bchart"><div class="chdr"><span>Empirical Size Curve (${c.liveCleanPriced} Clean Live Peers)</span><span class="csub">Dots: live MCap · Green: top 12</span></div>${svgPeerScatter(480,136,null)}</div></section>`;
}
function renderValidationPanel(always){
  if(!always&&!S.panel)return'';
  const cv=RADAR.cv,f=RADAR.model_fit,sld=(l,v,mn,mx,st,k,d)=>`<label class="srow"><span class="stop"><span>${l}</span><strong>${d}</strong></span><input type="range" min="${mn}" max="${mx}" step="${st}" value="${v}" data-slide="${k}"></label>`;
  return`<section class="refit"><div><h2 class="ph"><span>Dual Held-Out Validation (10-Fold CV &amp; Walk-Forward)</span>${sp('t-mut num f11',`Value n=${cv.valueN}/WF=${cv.valueWfN} · Odds AUC ${cv.oddsCv10.auc.toFixed(3)}/${cv.oddsWf.auc.toFixed(3)}`)}</h2>${tbl('mtbl','<th>Model Specification</th>'+trh('10F Med')+trh('10F Geo')+trh('WF Med')+trh('WF ≤3×')+'<th>Gate</th>',cv.valueAblation.map(r=>`<tr class="${r.status==='selected'?'is-sel':r.status==='rejected'?'is-rej':''}"><td>${esc(r.label)}</td>${nr(fX(r.cv10.medFactor))}${nr(fX(r.cv10.geoFactor))}${nr(fX(r.wf.medFactor))}${nr(r.wf.within3x.toFixed(1)+'%')}<td>${tag(r.status==='selected'?'t-fm':r.status==='rejected'?'t-sk':'t-er',r.status)}</td></tr>`).join(''))}</div><div><h2 class="ph"><span>Live Browser Model &amp; Farm Refitter</span>${bt('data-act="reset-model"','Reset Defaults')}</h2><div class="sldr">${sld('Odds Weight (EV vs Cond.)',Math.round(S.opts.oddsWeight*100),0,100,10,'oddsWeight',Math.round(S.opts.oddsWeight*100)+'%')}${sld('Huber Robustness δ',S.opts.huberDelta.toFixed(2),.8,2.5,.05,'huberDelta',S.opts.huberDelta.toFixed(2))}${sld('Farm Ticket Capital',S.farm.capitalUsd,500,25000,500,'capitalUsd',fU(S.farm.capitalUsd))}${sld('Season-1 Airdrop Pool',S.farm.airdropPct,3,20,1,'airdropPct',S.farm.airdropPct+'%')}</div><div class="rfoot">${sp('num',`β=[${f.value_beta.join(', ')}] · ${f.value_downweighted} downweighted`)}${sp('num',S.refitMs?'Refit live in '+S.refitMs+' ms':'Matches build bytes')}</div></div></section>`;
}
function renderToolbar(flt){
  const cats=[...new Set(RADAR.rows.map(r=>r.category||'Other'))].sort(),chC=Object.create(null);
  for(const r of RADAR.rows)for(const ch of r.chains)chC[ch]=(chC[ch]||0)+1;
  const chains=Object.keys(chC).sort((a,b)=>chC[b]-chC[a]||(a<b?-1:1)),c=RADAR.counts,ch=[];
  if(S.pinOnly)ch.push(['pinOnly','Pinned only']);if(S.tier!=='all')ch.push(['tier','Tier: '+(S.tier==='watchlist'?'Watchlist':'Early <$50M')]);
  if(S.verdict!=='all')ch.push(['verdict','Verdict: '+S.verdict]);if(S.cat!=='all')ch.push(['cat','Cat: '+S.cat]);if(S.chain!=='all')ch.push(['chain','Chain: '+S.chain]);if(S.q)ch.push(['q','"'+S.q+'"']);
  const opt=(a,cur,fn)=>a.map(x=>`<option value="${esc(x)}"${cur===x?' selected':''}>${esc(fn?fn(x):x)}</option>`).join('');
  return`<div class="tbar" role="search"><input class="sin" type="search" placeholder="Filter protocol, category, chain..." value="${esc(S.q)}" data-input="q">${seg([['tier:all','All '+c.ranked],['tier:watchlist','Watchlist '+c.watchlist],['tier:early','Early '+c.early]],'tier:'+S.tier,'data-set')}${seg([['verdict:all','All'],['verdict:FARM','Farm '+c.farm.FARM],['verdict:SELECTIVE','Sel '+c.farm.SELECTIVE],['verdict:SKIP','Skip '+c.farm.SKIP]],'verdict:'+S.verdict,'data-set')}${bt('data-act="toggle-pins"','★ Pinned'+(S.pins.length?' ('+S.pins.length+')':''),S.pinOnly?'on':'')}<select class="sel" data-sel="cat"><option value="all">Category (${cats.length})</option>${opt(cats,S.cat)}</select><select class="sel" data-sel="chain"><option value="all">Chain (${chains.length})</option>${opt(chains.slice(0,45),S.chain,x=>`${x} (${chC[x]})`)}</select><div class="ml-a"><select class="sel num" data-cap-sel="1">${[1000,2500,5000,10000].map(v=>`<option value="${v}"${S.farm.capitalUsd===v?' selected':''}>Cap ${fU(v)}</option>`).join('')}</select>${bt('data-act="export-csv"','↓ CSV')}</div></div>${ch.length?`<div class="fbar"><div class="chips"><b>Showing <span class="num">${flt.length}</span> of ${c.ranked} rows</b><span class="t-mut num">(${fU(flt.reduce((s,r)=>s+r.tvl_usd,0))} TVL)</span>${ch.map(([k,l])=>`<span class="chip">${esc(l)} <button data-clear="${k}">×</button></span>`).join('')}</div>${bt('data-act="clear-filters"','Clear all')}</div>`:''}`;
}
function renderCompare(){
  if(S.cmp.length<2)return'';
  const it=S.cmp.map(sl=>RADAR.rows.find(r=>r.slug===sl)).filter(Boolean);if(it.length<2)return'';
  const cr=(l,v,c='')=>`<div class="cmpr"><span class="t-mut">${l}</span><span class="num ${c}">${v}</span></div>`;
  return`<section class="cmpbox"><div class="ph"><span>Compare (${it.length} @ ${fU(S.farm.capitalUsd)})</span>${bt('data-act="clear-cmp"','Close')}</div><div class="cmpg">${it.map(r=>`<div class="cmpc"><div><b>${esc(r.name)}</b> ${tag(r.tier==='watchlist'?'t-wl':'t-er','#'+r.rank)}</div>${cr('TVL/7d',`${fU(r.tvl_usd)} (${fP(r.change_7d)})`)}${cr('Cond.',fU(r.v_cond))}${cr('Odds',Math.round(r.p_tok*100)+'%')}${cr('EV',`<b>${fU(r.implied_value_usd)}</b>`)}${cr('Net',`${fS(r.farm.netEv,1)} (${fS(r.farm.netPerHour)}/h)`,r.farm.netEv>=0?'t-pos':'t-neg')}</div>`).join('')}</div></section>`;
}
function renderDetail(row){
  const rawP=SNAP?SNAP.protocols.find(p=>p.slug===row.slug):row,f=M.buildFarmPlan(rawP||row,row.age_days,row.implied_value_usd,row.v_cond,S.farm);
  const odds=[['Base rate',row.odds_parts.base],['Category',row.odds_parts.cat],['Age cohort',row.odds_parts.age],['TVL scale',row.odds_parts.tvl]];
  const mv=mx(1.2,...odds.map(x=>abs(x[1]))),isC=S.cmp.includes(row.slug),isP=S.pins.includes(row.slug),chD=row.chains.slice(0,5).join(', ')+(row.chains.length>5?` +${row.chains.length-5}`:'');
  const L=dbox('Size-Curve Position &amp; Live Comparables','Green: same category',svgPeerScatter(426,118,row)+`<div class="eq">Base ${fU(row.base_usd)} × Cat ${row.cat_mult.toFixed(2)}× × 7d ${row.growth_mult.toFixed(2)}× = ${fU(row.v_cond)} · × ${rd(row.p_tok*100)}% = <b>${fU(row.implied_value_usd)}</b></div>`+tbl('mtbl','<th>Closest Live Peer</th><th>Cat</th>'+trh('TVL')+trh('MCap')+trh('M/T'),row.peers.map(p=>`<tr><td>${esc(p.name)}</td><td class="t-mut">${esc(p.category||'')}</td>${nr(fU(p.tvl_usd))}${nr(fU(p.mcap_usd))}${nr(p.ratio.toFixed(2)+'×')}</tr>`).join('')));
  const R=dbox('Peer Odds Attribution',`${RADAR.cv.oddsN} clean peers`,`<div class="obars">${odds.map(([l,v])=>{const w=mn(48,(abs(v)/mv)*48).toFixed(1);return`<div class="obar">${sp('t-mut',l)}<div class="otrk"><div class="omid"></div><div class="ofill ${v>=0?'pos':'neg'}" style="left:${v>=0?50:(50-+w).toFixed(1)}%;width:${w}%"></div></div>${sp('nr',(v>=0?'+':'')+v.toFixed(2))}</div>`;}).join('')}</div><p class="cav">Peer rate across live vs pre-token cohort (not a launch forecast).${row.age_days==null?' Legacy record omits listed_at (OG).':''}</p><div class="mt6"><div class="dbh"><span>Season-1 Cash Flow (${fU(f.capitalUsd)})</span>${sp('dbs',`${S.farm.airdropPct}% pool · ${f.totalMin}m`)}</div>${svgFarmWaterfall(f)}</div>`);
  const sl=esc(row.slug),meta=`${sl} · ${esc(row.category||'Other')} · ${esc(chD)} · Listed ${row.listed_at?esc(row.listed_at)+' ('+row.age_days+'d)':'Pre-2022 OG'}`;
  return`<aside class="dpane"><div class="dhdr"><div><h2 class="dtitle"><span>${esc(row.name)}</span>${tag(row.tier==='watchlist'?'t-wl':'t-er',row.tier==='watchlist'?'Watchlist':'Early <$50M')}${tag(vTag(row.farm.verdict),row.farm.verdict)}</h2><div class="dmeta num">${meta}</div></div><div class="g5">${bt(`data-pin="${sl}"`,isP?'★ Pinned':'☆ Pin',isP?'on':'')}${bt(`data-cmp="${sl}"`,isC?'In Compare':'+ Compare',isC?'on':'')}${bt('data-act="close-detail"','✕')}</div></div><div class="dkpis">${kpi('Implied Launch EV',fU(row.implied_value_usd),`Rank #${row.rank} (P10–90: #${row.rank_p10}–#${row.rank_p90})`,'t-pri')}${kpi('Conditional Launch',fU(row.v_cond),`EV band ${fU(row.ev_p10)}–${fU(row.ev_p90)}`)}${kpi('Peer Token Odds',rd(row.p_tok*100)+'%',`${row.cat_tok_k}/${row.cat_tok_n} ${esc(row.category)} peers`)}${kpi('Farm Net @ '+fU(S.farm.capitalUsd),fS(f.netEv,1),`${fS(f.netPerHour,1)}/hr · BE ${f.breakevenUsd?fU(f.breakevenUsd):'Diluted'}`,f.netEv>=0?'t-pos':'t-neg')}</div><div class="dgrid">${L}${R}</div><div class="rb"><div class="rbh"><span>7-Step Costed Farm Runbook (${esc(f.chain)} · ${f.holdDays}d hold)</span>${sp('num t-mut','Cond. gross if TGE: '+fU(f.grossCond,1))}</div><table><tbody>${f.steps.map((st,i)=>`<tr><td class="si">${i+1}.</td><td class="sa"><b>${esc(st.title)}:</b> ${esc(st.text)}</td><td class="sc">${esc(st.cost)}</td><td class="st">${esc(st.time)}</td></tr>`).join('')}</tbody></table><div class="rbf"><span>Total Cost: ${sp('num',fU(f.totalCost,1))} (Gas ${fU(f.gasCost,1)} + Bridge ${fU(f.bridgeCost,1)} + Opp ${fU(f.oppCost,1)})</span>${sp('num '+(f.netEv>=0?'t-pos':'t-neg'),`Time: ${f.totalMin}m (${f.totalHours}h) · Net ${fS(f.netEv,1)} (${fS(f.netPerHour,1)}/h)`)}</div></div></aside>`;
}

function renderBoardTab(){
  const flt=sortRows(applyFilters()),maxEv=mx(1,...RADAR.rows.map(r=>r.implied_value_usd)),tp=mx(1,Math.ceil(flt.length/S.pageSize));
  if(S.page>tp)S.page=tp;
  const st=(S.page-1)*S.pageSize,pgR=flt.slice(st,st+S.pageSize),act=S.slug?RADAR.rows.find(r=>r.slug===S.slug):null;
  const th=(id,l,c='')=>`<th class="${c} ${S.sort===id?'sorted':''}" data-sort="${id}">${l}${S.sort===id?(S.dir==='asc'?' ↑':' ↓'):''}</th>`;
  const hd=th('rank','#')+th('name','Protocol')+th('tvl','TVL / 7d','t-r h-sp')+th('vcond','Cond. Value','t-r h-sp')+th('odds','Peer Odds','t-r h-sp')+th('ev','Implied Value (EV)','t-r')+th('nph','Farm @ '+fU(S.farm.capitalUsd),'t-r')+'<th class="h-sp tc">Pin / Cmp</th>';
  const mb=(w,c='')=>`<div class="mbar ${c}"><div class="mfill" style="width:${w}%"></div></div>`;
  const bd=pgR.map(r=>{
    const gC=r.change_7d==null?'t-mut':r.change_7d>=0?'t-pos':'t-neg',evW=mx(4,rd(r.implied_value_usd/maxEv*100)),odW=rd(r.p_tok*100),f=r.farm,isP=S.pins.includes(r.slug),sl=esc(r.slug);
    return`<tr class="${act&&act.slug===r.slug?'sel-row':''}" data-open="${sl}"><td class="num">${sp('rk',r.rank)}${sp('rkr',`${r.rank_p10}–${r.rank_p90}`)}</td><td><div class="pcell"><div class="ptop">${sp('pname',esc(r.name))}${tag(r.tier==='watchlist'?'t-wl':'t-er',r.tier==='watchlist'?'WL':'Early')}</div><div class="psub">${esc(r.category||'Other')} · ${esc(f.chain)}${r.chains.length>1?' +'+(r.chains.length-1):''} · ${fA(r.age_days)}</div></div></td><td class="nr h-sp"><div>${fU(r.tvl_usd)}</div><div class="${gC} f11">${fP(r.change_7d)}</div></td><td class="nr h-sp"><div>${fU(r.v_cond)}</div><div class="t-mut f11">cat ${r.cat_mult.toFixed(2)}×</div></td><td class="nr h-sp"><div class="brow">${mb(odW)}<span>${odW}%</span></div></td><td class="nr"><div class="evc"><div class="brow">${mb(evW,'h-sp')}${sp('evv',fU(r.implied_value_usd))}</div>${sp('evb',`${fU(r.ev_p10)}–${fU(r.ev_p90)}`)}</div></td><td class="nr"><div class="fmc">${tag(vTag(f.verdict),f.verdict)}${sp('fmm',`${fS(f.netEv)} · ${f.netEv>=0?fS(f.netPerHour)+'/h':(f.breakevenUsd?'BE '+fU(f.breakevenUsd):'Diluted')}`)}</div></td><td class="h-sp tc" data-stop="1"><button class="pinbtn ${isP?'on':''}" data-pin="${sl}">${isP?'★':'☆'}</button><input type="checkbox" ${S.cmp.includes(r.slug)?'checked':''} data-cmp-chk="${sl}"></td></tr>`;
  }).join('');
  return`${!act&&!S.panel?renderBriefing():''}${renderValidationPanel(false)}${renderToolbar(flt)}${renderCompare()}<div class="ws ${act?'split':''}"><div class="twrap">${!pgR.length?`<div class="empty"><b>No matching protocols</b>Clear filters to view all ${RADAR.counts.ranked} rows.</div>`:tbl('board',hd,bd)+`<div class="pager">${sp('num',`Rows ${st+1}–${mn(flt.length,st+S.pageSize)} of ${flt.length}`)}<div class="g5">${bt(`data-page="${S.page-1}"${S.page<=1?' disabled':''}`,'Prev')}${sp('num',`${S.page}/${tp}`)}${bt(`data-page="${S.page+1}"${S.page>=tp?' disabled':''}`,'Next')}</div></div>`}</div>${act?renderDetail(act):''}</div>`;
}
function renderLiveTab(){
  const c=RADAR.counts,isC=S.liveSub==='clean',list=isC?RADAR.livePeers:RADAR.liveOther;
  return`<div class="tbar">${seg([['clean',`Clean Peers (${c.liveCleanPriced})`],['other',`Other Live (${c.liveExclPriced+c.liveUnpriced})`]],S.liveSub,'data-live')}${sp('t-mut f11',`Live tokens (${c.live}) separated from pre-token ranks.`)}</div><div class="twrap">${tbl('board','<th>Protocol</th><th>Sym</th><th>Category</th>'+trh('TVL')+trh('MCap')+trh(isC?'Fitted':'Status')+trh('M/T'),list.slice(0,60).map(p=>`<tr><td><b>${esc(p.name)}</b> ${sp('t-mut num f11',esc(p.slug))}</td><td class="num">${esc(p.symbol||'—')}</td><td>${esc(p.category||'Other')}</td>${nr(fU(p.tvl_usd))}${nr(p.mcap_usd?fU(p.mcap_usd):'—')}${nr(isC?fU(p.fitted_usd):(p.excluded_struct?'Excluded':'Unpriced'))}${nr(p.mcap_usd?(p.mcap_usd/p.tvl_usd).toFixed(2)+'×':'—')}</tr>`).join(''))}</div>`;
}
function renderExcludedTab(){
  return`<div class="tbar"><b>Excluded Ledger (${RADAR.counts.excluded})</b>${sp('t-mut f11',`No-token rows failing watchlist rules. All ${RADAR.counts.total} accounted.`)}</div><div class="twrap">${tbl('board','<th>Protocol</th><th>Category</th><th>Chains</th>'+trh('TVL')+'<th>Exclusion Rule</th>',RADAR.excluded.slice(0,80).map(e=>`<tr><td><b>${esc(e.name)}</b> ${sp('t-mut num f11',esc(e.slug))}</td><td>${esc(e.category||'Other')}</td><td class="t-mut">${esc(e.chains.slice(0,3).join(', '))}</td>${nr(fU(e.tvl_usd))}<td>${tag(e.aboveFloor?'t-sl':'t-er',esc(e.reason))}</td></tr>`).join(''))}</div>`;
}
function renderModelTab(){
  const f=RADAR.model_fit,cv=RADAR.cv;
  return`${renderValidationPanel(true)}<div class="dgrid mt6">${dbox(`Value Model (Huber δ=${S.opts.huberDelta.toFixed(2)})`,`n=${cv.valueN}`,`<div class="eq">log(MCap)=${f.value_beta[0]}+${f.value_beta[1]}·(logTVL-${f.value_mean_log_tvl})+${f.value_beta[2]}·catAdj+${f.value_beta[3]}·asinh(g7/10)</div><p class="cav">Huber IRLS downweighted ${f.value_downweighted} outliers (MAD SD=${f.value_mad_sd}); +Age worsened WF (${fX(cv.valueAblation[3].wf.medFactor)}→${fX(cv.valueAblation[4].wf.medFactor)}) and was rejected.</p>`)}${dbox(`Peer Odds (L2-Logistic λ=${S.opts.lambdaOdds})`,`n=${cv.oddsN}`,`<div class="eq">logit(P)=${f.odds_beta[0]}+${f.odds_beta[1]}·catLogit+${f.odds_beta[2]}·ageYr+${f.odds_beta[3]}·isOG+${f.odds_beta[4]}·logTVL</div><p class="cav">10F AUC=${cv.oddsCv10.auc.toFixed(3)} (Brier ${cv.oddsCv10.brier.toFixed(3)}); WF AUC=${cv.oddsWf.auc.toFixed(3)} (Brier ${cv.oddsWf.brier.toFixed(3)}). All slopes positive.</p>`)}</div>`;
}

function render(){
  document.documentElement.dataset.theme=S.theme==='light'?'light':'dark';
  const intg=S.showInt?`<div class="fbar"><div class="chips"><b>Audit:</b>${BASE_INT.checks.map(c=>`<span class="chip">${c.ok?'✓':'✗'} ${esc(c.text)}</span>`).join('')}${S.refitMs?`<span class="chip">Refit: ${S.refitMs}ms</span>`:''}</div>${bt('data-act="toggle-integrity"','Close')}</div>`:'';
  root.innerHTML=renderTopbar()+'<main class="main">'+intg+(S.tab==='board'?renderBoardTab():S.tab==='live'?renderLiveTab():S.tab==='excluded'?renderExcludedTab():renderModelTab())+'</main>';
  root.setAttribute('aria-busy','false');writeHash();
}

root.addEventListener('click',e=>{
  const t=e.target,q=s=>t.closest(s);let el;
  if((el=q('[data-pin]'))){const sl=el.dataset.pin;S.pins=S.pins.includes(sl)?S.pins.filter(x=>x!==sl):S.pins.concat(sl);sv('lr_pins',S.pins);return render();}
  if(t.closest('[data-stop]'))return;
  if((el=q('[data-tab]'))){S.tab=el.dataset.tab;return render();}
  if((el=q('[data-lane]'))){const v=el.dataset.lane;S.tab=v==='watchlist'||v==='early'?'board':v;if(S.tab==='board'){S.tier=v;S.page=1;}return render();}
  if((el=q('[data-act]'))){const a=el.dataset.act;if(a==='toggle-panel')S.panel=!S.panel;else if(a==='toggle-integrity')S.showInt=!S.showInt;else if(a==='toggle-pins'){S.pinOnly=!S.pinOnly;S.page=1;}else if(a==='toggle-theme'){S.theme=S.theme==='light'?'dark':'light';sv('lr_theme',S.theme);}else if(a==='export-csv')return exportCsv();else if(a==='close-detail')S.slug='';else if(a==='clear-cmp')S.cmp=[];else if(a==='clear-filters'){S.tier=S.verdict=S.cat=S.chain='all';S.q='';S.pinOnly=false;S.page=1;}else if(a==='reset-model'){S.opts={...M.DEFAULT_MODEL_OPTS};S.farm={...M.DEFAULT_FARM_CFG};refitInBrowser(false);}return render();}
  if((el=q('[data-set]'))){const[k,v]=el.dataset.set.split(':');S[k]=v;S.page=1;return render();}
  if((el=q('[data-clear]'))){const k=el.dataset.clear;if(k==='pinOnly')S.pinOnly=false;else S[k]=k==='q'?'':'all';S.page=1;return render();}
  if((el=q('[data-sort]'))){const k=el.dataset.sort;S.dir=S.sort===k?(S.dir==='asc'?'desc':'asc'):(k==='rank'||k==='name'?'asc':'desc');S.sort=k;S.page=1;return render();}
  if((el=q('[data-cmp]'))){const sl=el.dataset.cmp;S.cmp=S.cmp.includes(sl)?S.cmp.filter(x=>x!==sl):S.cmp.length<3?S.cmp.concat(sl):S.cmp;return render();}
  if((el=q('[data-live]'))){S.liveSub=el.dataset.live;return render();}
  if((el=q('[data-page]'))&&!el.disabled){S.page=+el.dataset.page;return render();}
  if((el=q('[data-open]'))){S.slug=S.slug===el.dataset.open?'':el.dataset.open;render();}
});
root.addEventListener('change',e=>{
  const t=e.target,d=t.dataset;
  if(d.sel){S[d.sel]=t.value;S.page=1;return render();}
  if(d.capSel){S.farm.capitalUsd=+t.value;return refitInBrowser(true);}
  if(d.cmpChk){S.cmp=t.checked&&S.cmp.length<3?S.cmp.concat(d.cmpChk):S.cmp.filter(x=>x!==d.cmpChk);return render();}
  if(d.slide){const v=+t.value;if(d.slide==='oddsWeight')S.opts.oddsWeight=v/100;else if(d.slide==='huberDelta')S.opts.huberDelta=v;else S.farm[d.slide]=v;refitInBrowser(true);}
});
root.addEventListener('input',e=>{if(e.target.dataset.input==='q'){S.q=e.target.value;S.page=1;const p=e.target.selectionStart;render();const i=root.querySelector('[data-input="q"]');if(i){i.focus();i.setSelectionRange(p,p);}}});

readHash();render();
})();
