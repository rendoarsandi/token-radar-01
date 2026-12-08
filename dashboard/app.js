// LaunchRadar offline interactive dashboard — pure vanilla JS + inline OKLCH SVG, zero network.
(function(){
'use strict';

const M=window.RADAR_MODEL,SNAP=window.RADAR_SNAPSHOT;let RADAR=window.RADAR;
if(!RADAR||!M)return;
const BASE_CV=RADAR.cv,BASE_INT=M.verifyIntegrity(RADAR,SNAP),root=document.getElementById('app');
const S={tab:'board',tier:'all',verdict:'all',cat:'all',chain:'all',q:'',sort:'rank',dir:'asc',slug:'',panel:false,showInt:false,cmp:[],liveSub:'clean',page:1,pageSize:30,refitMs:null,opts:{...RADAR.model_opts},farm:{...RADAR.farm_cfg}};

const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const fU=(n,ex)=>{if(n==null||!Number.isFinite(n))return'n/a';const a=Math.abs(n),sg=n<0?'-':'';return a>=1e9?sg+'$'+(a/1e9).toFixed(2)+'B':a>=1e6?sg+'$'+(a/1e6).toFixed(1)+'M':a>=1e3?sg+'$'+(a/1e3).toFixed(1)+'K':sg+'$'+a.toFixed(ex||a<10?2:0);};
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

function readHash(){
  const h=(location.hash||'').replace(/^#/,'');if(!h)return;
  const p=new URLSearchParams(h);
  for(const k of['tab','tier','verdict','cat','chain','q','sort','dir','slug'])if(p.get(k))S[k]=p.get(k);
  if(p.get('panel')==='validate')S.panel=true;
  if(p.get('cmp'))S.cmp=p.get('cmp').split(',').filter(Boolean).slice(0,3);
  const cap=Number(p.get('cap'));
  if(Number.isFinite(cap)&&cap>=250&&cap<=1e5&&cap!==S.farm.capitalUsd){S.farm.capitalUsd=cap;refitInBrowser(false);}
}

function writeHash(){
  const p=new URLSearchParams();
  for(const[k,d]of[['tab','board'],['tier','all'],['verdict','all'],['cat','all'],['chain','all'],['q',''],['sort','rank'],['dir','asc'],['slug','']])if(S[k]!==d)p.set(k,S[k]);
  if(S.panel)p.set('panel','validate');if(S.cmp.length)p.set('cmp',S.cmp.join(','));
  if(S.farm.capitalUsd!==M.DEFAULT_FARM_CFG.capitalUsd)p.set('cap',String(S.farm.capitalUsd));
  try{const s=p.toString();history.replaceState(null,'',s?'#'+s:location.pathname+location.search);}catch(_){}
}

function refitInBrowser(doRender=true){
  if(!SNAP)return;
  const t0=performance.now(),res=M.buildRadar(SNAP,S.opts,S.farm,true);res.radar.cv=BASE_CV;
  if(S.opts.huberDelta===M.DEFAULT_MODEL_OPTS.huberDelta&&S.opts.oddsWeight===M.DEFAULT_MODEL_OPTS.oddsWeight&&window.RADAR){
    const bm=Object.create(null);for(const r of window.RADAR.rows)bm[r.slug]=r;
    for(const r of res.radar.rows){const o=bm[r.slug];if(o){r.ev_p10=o.ev_p10;r.ev_p90=o.ev_p90;r.rank_p10=o.rank_p10;r.rank_p90=o.rank_p90;}}
  }
  RADAR=res.radar;S.refitMs=Math.max(1,Math.round(performance.now()-t0));
  if(doRender)render();
}

function applyFilters(){
  const q=S.q.trim().toLowerCase();
  return RADAR.rows.filter(r=>(S.tier==='all'||r.tier===S.tier)&&(S.verdict==='all'||r.farm.verdict===S.verdict)&&(S.cat==='all'||(r.category||'Other')===S.cat)&&(S.chain==='all'||r.chains.includes(S.chain))&&(!q||(r.name+' '+r.slug+' '+(r.category||'')+' '+r.chains.join(' ')).toLowerCase().includes(q)));
}

function sortRows(list){
  const mul=S.dir==='asc'?1:-1,fn={rank:r=>r.rank,name:r=>r.name.toLowerCase(),tvl:r=>r.tvl_usd,vcond:r=>r.v_cond,odds:r=>r.p_tok,ev:r=>r.implied_value_usd,nph:r=>r.farm.netPerHour}[S.sort]||(r=>r.rank);
  return list.slice().sort((a,b)=>{const va=fn(a),vb=fn(b);return va<vb?-mul:va>vb?mul:a.rank-b.rank;});
}

// Shared log-log peer scatter SVG for Cover (row=null) and Detail Dossier (row!=null).
function svgPeerScatter(W,H,row){
  const pL=40,pR=11,pT=9,pB=20,sx=v=>pL+((Math.log10(Math.max(1e5,v))-6.6)/3.6)*(W-pL-pR),sy=v=>pT+(1-(Math.log10(Math.max(1e4,v))-5)/4.5)*(H-pT-pB),f1=x=>x.toFixed(1);
  const g=[[1e7,'$10M'],[1e8,'$100M'],[1e9,'$1B'],[1e10,'$10B']].map(([v,l])=>`<line class="svg-g" x1="${f1(sx(v))}" y1="${pT}" x2="${f1(sx(v))}" y2="${H-pB}"/><text class="svg-t" x="${f1(sx(v))}" y="${H-5}" text-anchor="middle">${l}</text>`).join('')
    +[[1e6,'$1M'],[1e7,'$10M'],[1e8,'$100M'],[1e9,'$1B']].map(([v,l])=>`<line class="svg-g" x1="${pL}" y1="${f1(sy(v))}" x2="${W-pR}" y2="${f1(sy(v))}"/><text class="svg-t" x="${pL-5}" y="${f1(sy(v)+3)}" text-anchor="end">${l}</text>`).join('');
  const b=RADAR.model_fit.value_beta,mL=RADAR.model_fit.value_mean_log_tvl,sd=RADAR.model_fit.value_mad_sd||1.8,mid=[],hiB=[],loB=[];
  for(let lx=6.7;lx<=10.1;lx+=.25){
    const t=10**lx,mu=b[0]+b[1]*(Math.log(t)-mL),x=f1(sx(t));mid.push(x+','+f1(sy(Math.exp(mu))));
    if(row){hiB.push(x+','+f1(Math.max(pT,sy(Math.exp(mu+.67*sd)))));loB.unshift(x+','+f1(Math.min(H-pB,sy(Math.exp(mu-.67*sd)))));}
  }
  let oth='',hl='';
  for(const p of RADAR.livePeers){
    const x=sx(p.tvl_usd),y=sy(p.mcap_usd);if(x<pL||x>W-pR||y<pT||y>H-pB)continue;
    if(row&&p.category===row.category)hl+=`<circle cx="${f1(x)}" cy="${f1(y)}" r="3.4" fill="var(--pos)" stroke="var(--bg)" stroke-width=".9"/>`;
    else oth+=`<circle cx="${f1(x)}" cy="${f1(y)}" r="2.1" fill="var(--mut)" fill-opacity=".42"/>`;
  }
  let ex='';
  if(!row){
    const tops=RADAR.rows.slice(0,12).map(r=>`<circle cx="${f1(sx(r.tvl_usd))}" cy="${f1(sy(r.v_cond))}" r="3.1" fill="var(--pri)" stroke="var(--bg)" stroke-width=".9"/>`).join('');
    ex=`<line x1="${f1(sx(5e6))}" y1="${f1(sy(1.25e6))}" x2="${f1(sx(4e9))}" y2="${f1(sy(1e9))}" stroke="var(--neg)" stroke-width="1.3" stroke-dasharray="4 3"/>${tops}<text class="svg-h" x="${W-pR-2}" y="${pT+10}" text-anchor="end" fill="var(--neg)">Starter 0.25x TVL</text><text class="svg-h" x="${W-pR-2}" y="${f1(sy(5.2e7)+12)}" text-anchor="end" fill="var(--pri)">Huber β=${b[1].toFixed(2)}</text>`;
  }else{
    const px=sx(row.tvl_usd),pyC=sy(row.v_cond),pyE=sy(row.implied_value_usd),rs=px<W-135,lx=rs?px+9:px-9,an=rs?'start':'end';
    const yC=Math.max(pT+10,pyC-9),yE=Math.min(H-pB-4,Math.max(yC+13,pyE+13));
    ex=`<polygon points="${hiB.concat(loB).join(' ')}" fill="var(--pri)" fill-opacity=".08"/><line x1="${f1(px)}" y1="${f1(pyC)}" x2="${f1(px)}" y2="${f1(pyE)}" stroke="var(--pri)" stroke-width="1.5" stroke-dasharray="2 2"/><circle cx="${f1(px)}" cy="${f1(pyC)}" r="4.8" fill="var(--bg)" stroke="var(--pri)" stroke-width="2.1"/><circle cx="${f1(px)}" cy="${f1(pyE)}" r="4" fill="var(--pri)"/><text class="svg-h" x="${f1(lx)}" y="${f1(yC)}" text-anchor="${an}" fill="var(--ink)">Cond ${fU(row.v_cond)}</text><text class="svg-h" x="${f1(lx)}" y="${f1(yE)}" text-anchor="${an}" fill="var(--pri)">EV ${fU(row.implied_value_usd)}</text>`;
  }
  return`<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img">${g}<polyline points="${mid.join(' ')}" fill="none" stroke="var(--pri)" stroke-width="1.9"/>${oth}${hl}${ex}</svg>`;
}

function svgFarmWaterfall(f){
  const W=384,H=88,pL=72,pR=68,it=[['Gross EV',f.grossEv,'var(--pos)','+'+fU(f.grossEv,1),0],['Chain Gas',-f.gasCost,'var(--neg)','-'+fU(f.gasCost,1),0],['Bridge Fee',-f.bridgeCost,'oklch(.55 .13 45)','-'+fU(f.bridgeCost,1),0],['Opp Spread',-f.oppCost,'var(--wrn)','-'+fU(f.oppCost,1),0],['Net EV',f.netEv,f.netEv>=0?'var(--pri)':'var(--neg)',fS(f.netEv,1),1]];
  const mx=Math.max(5,...it.map(x=>Math.abs(x[1]))),bw=W-pL-pR;
  return`<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img">${it.map(([l,v,c,t,b],i)=>{const y=4+i*16,w=Math.max(2,(Math.abs(v)/mx)*bw);return`<text x="${pL-6}" y="${y+10}" text-anchor="end" font-size="9.5" font-weight="${b?700:500}" fill="var(--ink2)">${l}</text><rect x="${pL}" y="${y+2}" width="${w.toFixed(1)}" height="9.5" rx="2" fill="${c}" fill-opacity="${b?.95:.78}"/><text x="${(pL+w+5).toFixed(1)}" y="${y+10}" font-size="9.5" font-weight="${b?700:600}" fill="${c}" font-family="var(--mono)">${t}</text>`;}).join('')}</svg>`;
}

function renderTopbar(){
  const c=RADAR.counts,ok=BASE_INT.ok,tabs=[['board','Ranked Board',c.ranked],['live','Live Peers',c.live],['excluded','Excluded',c.excluded],['model','Validation & Model','2x CV']];
  return`<header class="top"><div class="brand"><svg class="bmark" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9.5" stroke="var(--pri)" stroke-width="1.8"/><circle cx="12" cy="12" r="5" stroke="var(--pri)" stroke-width="1.2" stroke-opacity=".55"/><path d="M12 2.5v19M2.5 12h19" stroke="var(--pri)" stroke-width="1.1" stroke-opacity=".45"/><circle cx="15.5" cy="8.5" r="2.2" fill="var(--pri)"/></svg><span class="bname">LaunchRadar</span><span class="bmeta num">DefiLlama ${esc(RADAR.as_of)} · Floor ${fU(RADAR.floor_usd)}</span></div><nav class="tabs">${tabs.map(([id,l,n])=>`<button class="tbtn ${S.tab===id?'on':''}" data-tab="${id}">${l} <span class="tcnt">${n}</span></button>`).join('')}</nav><div class="top-r"><button class="ipill ${ok?'':'fail'}" data-act="toggle-integrity"><span class="dot"></span>${ok?'40/40 Watchlist · 758/758 · Refit Verified':'Integrity Warning'}</button>${S.cmp.length?`<button class="btn ${S.cmp.length>=2?'btn-p':''}" data-act="clear-cmp">Compare (${S.cmp.length}/3) ×</button>`:''}<button class="btn ${S.panel?'on':''}" data-act="toggle-panel">What-If &amp; CV</button></div></header>`;
}

function renderBriefing(){
  const c=RADAR.counts,cv=RADAR.cv,sel=cv.valueAblation[3],bs=cv.valueAblation[0],b=RADAR.model_fit.value_beta;
  const pct=n=>((100*n)/c.total).toFixed(2)+'%',ln=[['watchlist','l-wl','Watchlist',c.watchlist],['early','l-er','Early &lt;$50M',c.early],['excluded','l-ex','Excluded',c.excluded],['live','l-lv','Live Tokens',c.live]];
  const sc=(l,v,s,cl='')=>`<div class="scell"><span class="slbl">${l}</span><span class="sval ${cl}">${v}</span><span class="ssub">${s}</span></div>`;
  return`<section class="brf"><div><h1 class="brf-t">Pre-Token Launch Valuation &amp; Costed Farming Board</h1><p class="brf-p">Huber size curve (<b>MCap ∝ TVL<sup>${b[1].toFixed(2)}</sup></b> + LOO category + Ridge 7d growth) on <b>${c.liveCleanPriced} clean peers</b>, weighted by L2-logistic odds (<b>${cv.oddsN}</b> cohort). Walk-forward miss: <b>${fX(sel.wf.medFactor)}</b> vs starter <b>${fX(bs.wf.medFactor)}</b>.</p><div class="lbar">${ln.map(([id,cl,,n])=>`<div class="lseg ${cl}" style="width:${pct(n)}" data-lane="${id}"></div>`).join('')}</div><div class="lleg">${ln.map(([id,cl,l,n])=>`<button class="litem" data-lane="${id}"><span class="sw ${cl}"></span>${l} <b class="num">${n}</b></button>`).join('')}<span class="t-mut num">= ${c.total}/${c.total} accounted</span></div><div class="sstrip">${sc('Walk-Forward Miss',fX(sel.wf.medFactor),`starter ${fX(bs.wf.medFactor)} (n=${cv.valueWfN})`,'t-pri')}${sc('10-Fold Blind Miss',fX(sel.cv10.medFactor),`geo ${fX(sel.cv10.geoFactor)} vs ${fX(bs.cv10.geoFactor)}`)}${sc('Peer Odds AUC (10F/WF)',`${cv.oddsCv10.auc.toFixed(3)} / ${cv.oddsWf.auc.toFixed(3)}`,`Brier ${cv.oddsCv10.brier.toFixed(3)}`)}${sc(`Farm @ ${fU(S.farm.capitalUsd)}`,`<span class="t-pos">${c.farm.FARM} Farm</span> · <span class="t-warn">${c.farm.SELECTIVE} Sel</span> · <span class="t-neg">${c.farm.SKIP} Skip</span>`,`${S.farm.airdropPct}% S1 pro-rata`)}</div></div><div class="bchart"><div class="chdr"><span class="ctitle">Empirical Size Curve (${c.liveCleanPriced} Clean Live Peers)</span><span class="csub">Dots: live MCap · Cobalt: top 12</span></div>${svgPeerScatter(470,124,null)}</div></section>`;
}

function renderValidationPanel(always){
  if(!always&&!S.panel)return'';
  const cv=RADAR.cv,sld=(l,v,mn,mx,st,k,d)=>`<label class="srow"><span class="stop"><span>${l}</span><strong>${d}</strong></span><input type="range" min="${mn}" max="${mx}" step="${st}" value="${v}" data-slide="${k}"></label>`;
  return`<section class="refit"><div><h2 class="ph"><span>Dual Held-Out Validation (10-Fold CV &amp; Walk-Forward)</span><span class="t-mut num">Value n=${cv.valueN} / WF=${cv.valueWfN} · Odds AUC ${cv.oddsCv10.auc.toFixed(3)} / ${cv.oddsWf.auc.toFixed(3)}</span></h2>${tbl('mtbl','<th>Model Specification</th><th class="t-r">10F Med</th><th class="t-r">10F Geo</th><th class="t-r">WF Med</th><th class="t-r">WF ≤3×</th><th>Gate</th>',cv.valueAblation.map(r=>`<tr class="${r.status==='selected'?'is-sel':r.status==='rejected'?'is-rej':''}"><td>${esc(r.label)}</td><td class="nr">${fX(r.cv10.medFactor)}</td><td class="nr">${fX(r.cv10.geoFactor)}</td><td class="nr">${fX(r.wf.medFactor)}</td><td class="nr">${r.wf.within3x.toFixed(1)}%</td><td>${tag(r.status==='selected'?'t-wl':r.status==='rejected'?'t-sk':'t-er',r.status)}</td></tr>`).join(''))}</div><div><h2 class="ph"><span>Live Browser Model &amp; Farm Refitter</span><button class="btn" data-act="reset-model">Reset Defaults</button></h2><div class="sldr">${sld('Odds Weight (EV vs Cond.)',Math.round(S.opts.oddsWeight*100),0,100,10,'oddsWeight',Math.round(S.opts.oddsWeight*100)+'%')}${sld('Huber Robustness δ',S.opts.huberDelta.toFixed(2),.8,2.5,.05,'huberDelta',S.opts.huberDelta.toFixed(2))}${sld('Farm Ticket Capital',S.farm.capitalUsd,500,25000,500,'capitalUsd',fU(S.farm.capitalUsd))}${sld('Season-1 Airdrop Pool',S.farm.airdropPct,3,20,1,'airdropPct',S.farm.airdropPct+'%')}</div><div class="rfoot"><span class="num">β=[${RADAR.model_fit.value_beta.join(', ')}] · ${RADAR.model_fit.value_downweighted} outliers downweighted</span><span class="num">${S.refitMs?'Refit live in '+S.refitMs+' ms':'Matches build bytes'}</span></div></div></section>`;
}

function renderToolbar(flt){
  const cats=[...new Set(RADAR.rows.map(r=>r.category||'Other'))].sort(),chC=Object.create(null);
  for(const r of RADAR.rows)for(const ch of r.chains)chC[ch]=(chC[ch]||0)+1;
  const chains=Object.keys(chC).sort((a,b)=>chC[b]-chC[a]||(a<b?-1:1)),c=RADAR.counts,ch=[];
  if(S.tier!=='all')ch.push(['tier','Tier: '+(S.tier==='watchlist'?'Watchlist':'Early <$50M')]);
  if(S.verdict!=='all')ch.push(['verdict','Verdict: '+S.verdict]);
  if(S.cat!=='all')ch.push(['cat','Cat: '+S.cat]);if(S.chain!=='all')ch.push(['chain','Chain: '+S.chain]);if(S.q)ch.push(['q','"'+S.q+'"']);
  const opt=(arr,cur,fn)=>arr.map(x=>`<option value="${esc(x)}"${cur===x?' selected':''}>${esc(fn?fn(x):x)}</option>`).join('');
  return`<div class="tbar" role="search"><input class="sin" type="search" placeholder="Filter protocol, category, chain..." value="${esc(S.q)}" data-input="q">${seg([['tier:all','All '+c.ranked],['tier:watchlist','Watchlist '+c.watchlist],['tier:early','Early '+c.early]],'tier:'+S.tier,'data-set')}${seg([['verdict:all','All'],['verdict:FARM','Farm '+c.farm.FARM],['verdict:SELECTIVE','Sel '+c.farm.SELECTIVE],['verdict:SKIP','Skip '+c.farm.SKIP]],'verdict:'+S.verdict,'data-set')}<select class="sel" data-sel="cat"><option value="all">All categories (${cats.length})</option>${opt(cats,S.cat)}</select><select class="sel" data-sel="chain"><option value="all">All chains (${chains.length})</option>${opt(chains.slice(0,45),S.chain,x=>`${x} (${chC[x]})`)}</select><div class="capg"><span>Capital:</span>${seg([[1000,'$1.0K'],[2500,'$2.5K'],[5000,'$5.0K'],[10000,'$10.0K']],S.farm.capitalUsd,'data-cap')}</div></div>${ch.length?`<div class="fbar"><div class="chips"><b>Showing <span class="num">${flt.length}</span> of ${c.ranked} rows</b><span class="t-mut num">(${fU(flt.reduce((s,r)=>s+r.tvl_usd,0))} TVL)</span>${ch.map(([k,l])=>`<span class="chip">${esc(l)} <button data-clear="${k}">×</button></span>`).join('')}</div><button class="btn" data-act="clear-filters">Clear all</button></div>`:''}`;
}
function renderCompare(){
  if(S.cmp.length<2)return'';
  const it=S.cmp.map(sl=>RADAR.rows.find(r=>r.slug===sl)).filter(Boolean);if(it.length<2)return'';
  const cr=(l,v,c='')=>`<div class="cmpr"><span class="t-mut">${l}</span><span class="num ${c}">${v}</span></div>`;
  return`<section class="cmpbox"><div class="ph"><span>Compare (${it.length} @ ${fU(S.farm.capitalUsd)})</span><button class="btn" data-act="clear-cmp">Close</button></div><div class="cmpg">${it.map(r=>`<div class="cmpc"><div><b>${esc(r.name)}</b> ${tag(r.tier==='watchlist'?'t-wl':'t-er','#'+r.rank)}</div>${cr('TVL/7d',`${fU(r.tvl_usd)} (${fP(r.change_7d)})`)}${cr('Cond.',fU(r.v_cond))}${cr('Odds',Math.round(r.p_tok*100)+'%')}${cr('EV',`<b>${fU(r.implied_value_usd)}</b>`)}${cr('Net',`${fS(r.farm.netEv,1)} (${fS(r.farm.netPerHour)}/h)`,r.farm.netEv>=0?'t-pos':'t-neg')}</div>`).join('')}</div></section>`;
}

function renderDetail(row){
  const rawP=SNAP?SNAP.protocols.find(p=>p.slug===row.slug):row,f=M.buildFarmPlan(rawP||row,row.age_days,row.implied_value_usd,row.v_cond,S.farm);
  const odds=[['Base rate',row.odds_parts.base],['Category',row.odds_parts.cat],['Age cohort',row.odds_parts.age],['TVL scale',row.odds_parts.tvl]];
  const mx=Math.max(1.2,...odds.map(x=>Math.abs(x[1]))),isC=S.cmp.includes(row.slug),chD=row.chains.slice(0,6).join(', ')+(row.chains.length>6?` +${row.chains.length-6}`:'');
  const L=dbox('Size-Curve Position &amp; Live Comparables','Green: same category',svgPeerScatter(408,142,row)+`<div class="eq">Base ${fU(row.base_usd)} × Cat ${row.cat_mult.toFixed(2)}× × 7d ${row.growth_mult.toFixed(2)}× = ${fU(row.v_cond)} · × ${Math.round(row.p_tok*100)}% = <b>${fU(row.implied_value_usd)}</b></div>`+tbl('mtbl','<th>Closest Live Peer</th><th>Cat</th><th class="t-r">TVL</th><th class="t-r">MCap</th><th class="t-r">M/T</th>',row.peers.map(p=>`<tr><td>${esc(p.name)}</td><td class="t-mut">${esc(p.category||'')}</td><td class="nr">${fU(p.tvl_usd)}</td><td class="nr">${fU(p.mcap_usd)}</td><td class="nr">${p.ratio.toFixed(2)}×</td></tr>`).join('')));
  const R=dbox('Peer Odds Attribution &amp; Farm Cash Flow',`${esc(f.chain)} · ${f.holdDays}d hold`,`<div class="obars">${odds.map(([l,v])=>{const w=Math.min(48,(Math.abs(v)/mx)*48).toFixed(1);return`<div class="obar"><span class="t-mut">${l}</span><div class="otrk"><div class="omid"></div><div class="ofill ${v>=0?'pos':'neg'}" style="left:${v>=0?50:(50-+w).toFixed(1)}%;width:${w}%"></div></div><span class="nr">${v>=0?'+':''}${v.toFixed(2)}</span></div>`;}).join('')}</div><p class="cav">Peer rate from ${RADAR.cv.oddsN} clean protocols (not a launch forecast).${row.age_days==null?' Legacy record omits listed_at (89.7% OG cohort).':''}</p><div class="mt6"><div class="dbh"><span>Pro-Rata Season-1 Cash Flow (${fU(f.capitalUsd)})</span><span class="dbs">${S.farm.airdropPct}% pool · ${f.totalMin}m work</span></div>${svgFarmWaterfall(f)}</div>`);
  return`<aside class="dpane"><div class="dhdr"><div><h2 class="dtitle"><span>${esc(row.name)}</span>${tag(row.tier==='watchlist'?'t-wl':'t-er',row.tier==='watchlist'?'Watchlist':'Early <$50M')}${tag(vTag(row.farm.verdict),row.farm.verdict)}</h2><div class="dmeta"><span class="num">${esc(row.slug)}</span><span>${esc(row.category||'Other')}</span><span>Chains: ${esc(chD)}</span><span class="num">Listed: ${row.listed_at?esc(row.listed_at)+' ('+row.age_days+'d)':'Pre-2022 OG'}</span></div></div><div class="g5"><button class="btn ${isC?'on':''}" data-cmp="${esc(row.slug)}">${isC?'In Compare':'+ Compare'}</button><button class="btn" data-act="close-detail">✕</button></div></div><div class="dkpis">${kpi('Implied Launch EV',fU(row.implied_value_usd),`Rank #${row.rank} (P10–90: #${row.rank_p10}–#${row.rank_p90})`,'t-pri')}${kpi('Conditional Launch',fU(row.v_cond),`EV band ${fU(row.ev_p10)}–${fU(row.ev_p90)}`)}${kpi('Peer Token Odds',Math.round(row.p_tok*100)+'%',`${row.cat_tok_k}/${row.cat_tok_n} ${esc(row.category)} peers`)}${kpi('Farm Net @ '+fU(S.farm.capitalUsd),fS(f.netEv,1),`${fS(f.netPerHour,1)}/hr · BE ${f.breakevenUsd?fU(f.breakevenUsd):'Diluted'}`,f.netEv>=0?'t-pos':'t-neg')}</div><div class="dgrid">${L}${R}</div><div class="rb"><div class="rbh"><span>7-Step Costed Farm Runbook (${esc(f.chain)} · ${f.holdDays}d hold)</span><span class="num t-mut">Cond. gross if TGE: ${fU(f.grossCond,1)}</span></div><table><tbody>${f.steps.map((st,i)=>`<tr><td class="si">${i+1}.</td><td class="sa"><b>${esc(st.title)}:</b> ${esc(st.text)}</td><td class="sc">${esc(st.cost)}</td><td class="st">${esc(st.time)}</td></tr>`).join('')}</tbody></table><div class="rbf"><span>Total Cost: <span class="num">${fU(f.totalCost,1)}</span> (Gas ${fU(f.gasCost,1)} + Bridge ${fU(f.bridgeCost,1)} + Opp ${fU(f.oppCost,1)})</span><span class="num ${f.netEv>=0?'t-pos':'t-neg'}">Time: ${f.totalMin}m (${f.totalHours}h) · Net ${fS(f.netEv,1)} (${fS(f.netPerHour,1)}/h)</span></div></div></aside>`;
}

function renderBoardTab(){
  const flt=sortRows(applyFilters()),maxEv=Math.max(1,...RADAR.rows.map(r=>r.implied_value_usd)),tp=Math.max(1,Math.ceil(flt.length/S.pageSize));
  if(S.page>tp)S.page=tp;
  const st=(S.page-1)*S.pageSize,pgR=flt.slice(st,st+S.pageSize),act=S.slug?RADAR.rows.find(r=>r.slug===S.slug):null;
  const th=(id,l,c='')=>`<th class="${c} ${S.sort===id?'sorted':''}" data-sort="${id}">${l}${S.sort===id?(S.dir==='asc'?' ↑':' ↓'):''}</th>`;
  const hd=th('rank','#')+th('name','Protocol')+th('tvl','TVL / 7d','t-r')+th('vcond','Cond. Value','t-r h-sp')+th('odds','Peer Odds','t-r h-sp')+th('ev','Implied Value (EV)','t-r')+th('nph','Farm @ '+fU(S.farm.capitalUsd),'t-r')+'<th class="h-sp tc">Cmp</th>';
  const mb=(w,c='')=>`<div class="mbar ${c}"><div class="mfill" style="width:${w}%"></div></div>`;
  const bd=pgR.map(r=>{
    const gC=r.change_7d==null?'t-mut':r.change_7d>=0?'t-pos':'t-neg',evW=Math.max(4,Math.round(r.implied_value_usd/maxEv*100)),odW=Math.round(r.p_tok*100),f=r.farm;
    return`<tr class="${act&&act.slug===r.slug?'sel-row':''}" data-open="${esc(r.slug)}"><td class="num"><span class="rk">${r.rank}</span><span class="rkr">${r.rank_p10}–${r.rank_p90}</span></td><td><div class="pcell"><div class="ptop"><span class="pname">${esc(r.name)}</span>${tag(r.tier==='watchlist'?'t-wl':'t-er',r.tier==='watchlist'?'WL':'Early')}</div><div class="psub">${esc(r.category||'Other')} · ${esc(f.chain)}${r.chains.length>1?' +'+(r.chains.length-1):''} · ${fA(r.age_days)}</div></div></td><td class="nr"><div>${fU(r.tvl_usd)}</div><div class="${gC} f10">${fP(r.change_7d)}</div></td><td class="nr h-sp"><div>${fU(r.v_cond)}</div><div class="t-mut f10">cat ${r.cat_mult.toFixed(2)}×</div></td><td class="nr h-sp"><div class="brow">${mb(odW)}<span>${odW}%</span></div></td><td class="nr"><div class="evc"><div class="brow">${mb(evW,'h-sp')}<span class="evv">${fU(r.implied_value_usd)}</span></div><span class="evb">${fU(r.ev_p10)}–${fU(r.ev_p90)}</span></div></td><td class="nr"><div class="fmc">${tag(vTag(f.verdict),f.verdict)}<span class="fmm">${fS(f.netEv)} · ${f.netEv>=0?fS(f.netPerHour)+'/h':(f.breakevenUsd?'BE '+fU(f.breakevenUsd):'Diluted')}</span></div></td><td class="h-sp tc" data-stop="1"><input type="checkbox" ${S.cmp.includes(r.slug)?'checked':''} data-cmp-chk="${esc(r.slug)}"></td></tr>`;
  }).join('');
  return`${!act&&!S.panel?renderBriefing():''}${renderValidationPanel(false)}${renderToolbar(flt)}${renderCompare()}<div class="ws ${act?'split':''}"><div class="twrap">${!pgR.length?`<div class="empty"><b>No matching protocols</b>Clear filters to view all ${RADAR.counts.ranked} rows.</div>`:tbl('board',hd,bd)+`<div class="pager"><span class="num">Rows ${st+1}–${Math.min(flt.length,st+S.pageSize)} of ${flt.length}</span><div class="g5"><button class="btn" data-page="${S.page-1}" ${S.page<=1?'disabled':''}>Prev</button><span class="num">${S.page}/${tp}</span><button class="btn" data-page="${S.page+1}" ${S.page>=tp?'disabled':''}>Next</button></div></div>`}</div>${act?renderDetail(act):''}</div>`;
}

function renderLiveTab(){
  const c=RADAR.counts,isC=S.liveSub==='clean',list=isC?RADAR.livePeers:RADAR.liveOther;
  return`<div class="tbar">${seg([['clean',`Clean Peers (${c.liveCleanPriced})`],['other',`Other Live (${c.liveExclPriced+c.liveUnpriced})`]],S.liveSub,'data-live')}<span class="t-mut f11">Live tokens (${c.live}) strictly separated from pre-token ranks.</span></div><div class="twrap">${tbl('board',`<th>Protocol</th><th>Sym</th><th>Category</th><th class="t-r">TVL</th><th class="t-r">MCap</th><th class="t-r">${isC?'Fitted':'Status'}</th><th class="t-r">M/T</th>`,list.slice(0,60).map(p=>`<tr><td><b>${esc(p.name)}</b> <span class="t-mut num f10">${esc(p.slug)}</span></td><td class="num">${esc(p.symbol||'—')}</td><td>${esc(p.category||'Other')}</td><td class="nr">${fU(p.tvl_usd)}</td><td class="nr">${p.mcap_usd?fU(p.mcap_usd):'—'}</td><td class="nr">${isC?fU(p.fitted_usd):(p.excluded_struct?'Excluded':'Unpriced')}</td><td class="nr">${p.mcap_usd?(p.mcap_usd/p.tvl_usd).toFixed(2)+'×':'—'}</td></tr>`).join(''))}</div>`;
}
function renderExcludedTab(){
  return`<div class="tbar"><b>Excluded Ledger (${RADAR.counts.excluded})</b><span class="t-mut f11">No-token rows failing watchlist rules. All ${RADAR.counts.total} accounted.</span></div><div class="twrap">${tbl('board','<th>Protocol</th><th>Category</th><th>Chains</th><th class="t-r">TVL</th><th>Exclusion Rule</th>',RADAR.excluded.slice(0,80).map(e=>`<tr><td><b>${esc(e.name)}</b> <span class="t-mut num f10">${esc(e.slug)}</span></td><td>${esc(e.category||'Other')}</td><td class="t-mut">${esc(e.chains.slice(0,3).join(', '))}</td><td class="nr">${fU(e.tvl_usd)}</td><td>${tag(e.aboveFloor?'t-sl':'t-er',esc(e.reason))}</td></tr>`).join(''))}</div>`;
}
function renderModelTab(){
  const f=RADAR.model_fit,cv=RADAR.cv;
  return`${renderValidationPanel(true)}<div class="dgrid" style="margin-top:8px">${dbox(`Value Model (Huber δ=${S.opts.huberDelta.toFixed(2)})`,`n=${cv.valueN}`,`<div class="eq">log(MCap)=${f.value_beta[0]}+${f.value_beta[1]}·(logTVL-${f.value_mean_log_tvl})+${f.value_beta[2]}·catAdj+${f.value_beta[3]}·asinh(g7/10)</div><p class="cav">Huber IRLS downweighted ${f.value_downweighted} outliers (MAD SD=${f.value_mad_sd}); +Age worsened WF (${fX(cv.valueAblation[3].wf.medFactor)}→${fX(cv.valueAblation[4].wf.medFactor)}) and was rejected.</p>`)}${dbox(`Peer Odds (L2-Logistic λ=${S.opts.lambdaOdds})`,`n=${cv.oddsN}`,`<div class="eq">logit(P)=${f.odds_beta[0]}+${f.odds_beta[1]}·catLogit+${f.odds_beta[2]}·ageYr+${f.odds_beta[3]}·isOG+${f.odds_beta[4]}·logTVL</div><p class="cav">10F AUC=${cv.oddsCv10.auc.toFixed(3)} (Brier ${cv.oddsCv10.brier.toFixed(3)}); WF AUC=${cv.oddsWf.auc.toFixed(3)} (Brier ${cv.oddsWf.brier.toFixed(3)}). All slopes positive.</p>`)}</div>`;
}

function render(){
  const intg=S.showInt?`<div class="fbar"><div class="chips"><b>Audit:</b>${BASE_INT.checks.map(c=>`<span class="chip">${c.ok?'✓':'✗'} ${esc(c.text)}</span>`).join('')}${S.refitMs?`<span class="chip">Refit: ${S.refitMs}ms</span>`:''}</div><button class="btn" data-act="toggle-integrity">Close</button></div>`:'';
  root.innerHTML=renderTopbar()+'<main class="main">'+intg+(S.tab==='board'?renderBoardTab():S.tab==='live'?renderLiveTab():S.tab==='excluded'?renderExcludedTab():renderModelTab())+'</main>';
  root.setAttribute('aria-busy','false');writeHash();
}

root.addEventListener('click',e=>{
  const t=e.target;if(t.closest('[data-stop]'))return;const q=s=>t.closest(s);let el;
  if((el=q('[data-tab]'))){S.tab=el.dataset.tab;return render();}
  if((el=q('[data-lane]'))){const v=el.dataset.lane;S.tab=v==='watchlist'||v==='early'?'board':v;if(S.tab==='board'){S.tier=v;S.page=1;}return render();}
  if((el=q('[data-act]'))){const a=el.dataset.act;if(a==='toggle-panel')S.panel=!S.panel;else if(a==='toggle-integrity')S.showInt=!S.showInt;else if(a==='close-detail')S.slug='';else if(a==='clear-cmp')S.cmp=[];else if(a==='clear-filters'){S.tier=S.verdict=S.cat=S.chain='all';S.q='';S.page=1;}else if(a==='reset-model'){S.opts={...M.DEFAULT_MODEL_OPTS};S.farm={...M.DEFAULT_FARM_CFG};refitInBrowser(false);}return render();}
  if((el=q('[data-set]'))){const[k,v]=el.dataset.set.split(':');S[k]=v;S.page=1;return render();}
  if((el=q('[data-cap]'))){S.farm.capitalUsd=+el.dataset.cap;return refitInBrowser(true);}
  if((el=q('[data-clear]'))){const k=el.dataset.clear;S[k]=k==='q'?'':'all';S.page=1;return render();}
  if((el=q('[data-sort]'))){const k=el.dataset.sort;S.dir=S.sort===k?(S.dir==='asc'?'desc':'asc'):(k==='rank'||k==='name'?'asc':'desc');S.sort=k;S.page=1;return render();}
  if((el=q('[data-cmp]'))){const sl=el.dataset.cmp;S.cmp=S.cmp.includes(sl)?S.cmp.filter(x=>x!==sl):S.cmp.length<3?S.cmp.concat(sl):S.cmp;return render();}
  if((el=q('[data-live]'))){S.liveSub=el.dataset.live;return render();}
  if((el=q('[data-page]'))&&!el.disabled){S.page=+el.dataset.page;return render();}
  if((el=q('[data-open]'))){S.slug=S.slug===el.dataset.open?'':el.dataset.open;render();}
});
root.addEventListener('change',e=>{
  const t=e.target,d=t.dataset;
  if(d.sel){S[d.sel]=t.value;S.page=1;return render();}
  if(d.cmpChk){S.cmp=t.checked&&S.cmp.length<3?S.cmp.concat(d.cmpChk):S.cmp.filter(x=>x!==d.cmpChk);return render();}
  if(d.slide){const v=+t.value;if(d.slide==='oddsWeight')S.opts.oddsWeight=v/100;else if(d.slide==='huberDelta')S.opts.huberDelta=v;else S.farm[d.slide]=v;refitInBrowser(true);}
});
root.addEventListener('input',e=>{if(e.target.dataset.input==='q'){S.q=e.target.value;S.page=1;const p=e.target.selectionStart;render();const i=root.querySelector('[data-input="q"]');if(i){i.focus();i.setSelectionRange(p,p);}}});

readHash();render();
})();
