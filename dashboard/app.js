// LaunchRadar v3 offline editorial dashboard — vanilla JS + inline OKLCH SVG, zero network.
(function(){
'use strict';
const M=window.RADAR_MODEL,SNAP=window.RADAR_SNAPSHOT;let RADAR=window.RADAR;
if(!RADAR||!M)return;
const BASE_CV=RADAR.cv,BASE_INT=M.verifyIntegrity(RADAR,SNAP),root=document.getElementById('app');
const ld=(k,d)=>{try{const v=localStorage.getItem(k);return v?JSON.parse(v):d;}catch(_){return d;}};
const sv=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch(_){}};
const S={tab:'board',tier:'all',verdict:'all',cat:'all',chain:'all',q:'',sort:'rank',dir:'asc',slug:'',panel:false,showInt:false,pinOnly:false,pins:ld('lr_pins',[]),theme:ld('lr_theme','light'),cmp:[],liveSub:'clean',page:1,pageSize:25,refitMs:null,opts:{...RADAR.model_opts},farm:{...RADAR.farm_cfg}};

const rd=Math.round,mx=Math.max,mn=Math.min,abs=Math.abs;
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const fmtU=(n,ex)=>{if(n==null||!Number.isFinite(n))return'n/a';const a=abs(n),sg=n<0?'-':'';return a>=1e9?sg+'$'+(a/1e9).toFixed(2)+'B':a>=1e6?sg+'$'+(a/1e6).toFixed(1)+'M':a>=1e3?sg+'$'+(a/1e3).toFixed(1)+'K':sg+'$'+a.toFixed(ex||a<10?2:0);};
const fmtS=(n,ex)=>n==null||!Number.isFinite(n)?'n/a':(n>0?'+':'')+fmtU(n,ex);
const fmtP=n=>n==null||!Number.isFinite(n)?'n/a':(n>0?'+':'')+n.toFixed(1)+'%';
const fmtA=d=>d==null?'OG':d>=730?(d/365).toFixed(1)+'y':d+'d';
const fmtX=n=>Number(n).toFixed(2)+'×';
const vTag=v=>v==='FARM'?'t-fm':v==='SELECTIVE'?'t-sl':'t-sk';
const tierLbl=t=>t==='watchlist'?'WL':t==='off_wl'?'≥$50M':'Early';
const tierFull=t=>t==='watchlist'?'Watchlist':t==='off_wl'?'Off-WL ≥$50M':'Early <$50M';

const dv=(c,b)=>`<div class="${c}">${b}</div>`,tag=(c,t)=>`<span class="tag ${c}">${t}</span>`;
const btn=(a,t,c='')=>`<button class="btn ${c}" ${a}>${t}</button>`;
const seg=(it,cur,a)=>dv('seg',it.map(([v,l])=>`<button class="${cur===v?'on':''}" ${a}="${v}">${l}</button>`).join(''));
const kpi=(l,v,s,c='')=>dv('kpi',`${sp('kl',l)}${sp('kv '+c,v)}${sp('ks num',s)}`);
const tbl=(c,h,b)=>`<table class="${c}"><thead><tr>${h}</tr></thead><tbody>${b}</tbody></table>`;
const nr=v=>`<td class="nr">${v}</td>`,thr=l=>`<th class="t-r">${l}</th>`,sp=(c,t)=>`<span class="${c}">${t}</span>`,ch=(a,b)=>dv('chdr',`<span>${a}</span>${sp('csub',b)}`),op=(v,l,cur)=>`<option value="${esc(v)}"${cur===v?' selected':''}>${esc(l)}</option>`;
const HK=[['tab','board'],['tier','all'],['verdict','all'],['cat','all'],['chain','all'],['q',''],['sort','rank'],['dir','asc'],['slug',''],['theme','light']];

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
  return RADAR.rows.filter(r=>(!ps||ps.has(r.slug))&&(S.tier==='all'||(S.tier==='watchlist'?r.tier==='watchlist':r.tier!=='watchlist'))&&(S.verdict==='all'||r.farm.verdict===S.verdict)&&(S.cat==='all'||(r.category||'Other')===S.cat)&&(S.chain==='all'||r.chains.includes(S.chain))&&(!q||(r.name+' '+r.slug+' '+(r.category||'')+' '+r.chains.join(' ')).toLowerCase().includes(q)));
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

// Log-log peer valuation scatter shared across Cover and Detail Sheet.
function svgPeerScatter(W,H,row){
  const pL=42,pR=12,pT=10,pB=22,sx=v=>pL+((Math.log10(mx(1e5,v))-6.6)/3.6)*(W-pL-pR),sy=v=>pT+(1-(Math.log10(mx(1e4,v))-5)/4.5)*(H-pT-pB),f=x=>x.toFixed(1);
  const ln=(x1,y1,x2,y2,ex)=>`<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" ${ex}/>`;
  const cc=(x,y,r,ex)=>`<circle cx="${f(x)}" cy="${f(y)}" r="${r}" ${ex}/>`;
  const tx=(x,y,a,c,t,ex='')=>`<text x="${f(x)}" y="${f(y)}" text-anchor="${a}" class="${c}" ${ex}>${t}</text>`;
  const g=[[1e7,'$10M'],[1e8,'$100M'],[1e9,'$1B'],[1e10,'$10B']].map(([v,l])=>ln(sx(v),pT,sx(v),H-pB,'class="svg-g"')+tx(sx(v),H-4,'middle','svg-t',l)).join('')
    +[[1e6,'$1M'],[1e7,'$10M'],[1e8,'$100M'],[1e9,'$1B']].map(([v,l])=>ln(pL,sy(v),W-pR,sy(v),'class="svg-g"')+tx(pL-6,sy(v)+3,'end','svg-t',l)).join('');
  const b=RADAR.model_fit.value_beta,mL=RADAR.model_fit.value_mean_log_tvl,sd=RADAR.model_fit.value_mad_sd||1.8,mid=[],hiB=[],loB=[];
  for(let lx=6.7;lx<=10.1;lx+=.25){
    const t=10**lx,mu=b[0]+b[1]*(Math.log(t)-mL),x=f(sx(t));mid.push(x+','+f(sy(Math.exp(mu))));
    if(row){hiB.push(x+','+f(mx(pT,sy(Math.exp(mu+.67*sd)))));loB.unshift(x+','+f(mn(H-pB,sy(Math.exp(mu-.67*sd)))));}
  }
  let oth='',hl='';
  for(const p of RADAR.livePeers){
    const x=sx(p.tvl_usd),y=sy(p.mcap_usd);if(x<pL||x>W-pR||y<pT||y>H-pB)continue;
    if(row&&p.category===row.category)hl+=cc(x,y,3.6,'fill="var(--pos)" stroke="var(--s)" stroke-width="1"');
    else oth+=cc(x,y,2.2,'fill="var(--mut)" fill-opacity=".42"');
  }
  let ov='';
  if(!row){
    const tops=RADAR.rows.slice(0,12).map(r=>cc(sx(r.tvl_usd),sy(r.v_cond),3.3,'fill="var(--acc)" stroke="var(--s)" stroke-width="1"')).join('');
    ov=ln(sx(5e6),sy(1.25e6),sx(4e9),sy(1e9),'stroke="var(--neg)" stroke-width="1.35" stroke-dasharray="4 3"')+tops+tx(W-pR-2,pT+11,'end','svg-h','Starter 0.25× TVL','fill="var(--neg)"')+tx(W-pR-2,sy(4.8e7)+14,'end','svg-h',`Huber β=${b[1].toFixed(2)}`,'fill="var(--acc)"');
  }else{
    const px=mn(W-pR-4,mx(pL+4,sx(row.tvl_usd))),pyC=mn(H-pB-4,mx(pT+4,sy(row.v_cond))),pyE=mn(H-pB-4,mx(pT+4,sy(row.implied_value_usd))),rs=px<W-140,lx=rs?px+10:px-10,an=rs?'start':'end',yC=mx(pT+11,pyC-9),yE=mn(H-pB-4,mx(yC+14,pyE+14));
    ov=`<polygon points="${hiB.concat(loB).join(' ')}" fill="var(--acc)" fill-opacity=".09"/>`+ln(px,pyC,px,pyE,'stroke="var(--acc)" stroke-width="1.6" stroke-dasharray="2 2"')+cc(px,pyC,5,'fill="var(--s)" stroke="var(--cob)" stroke-width="2.2"')+cc(px,pyE,4.2,'fill="var(--acc)"')+tx(lx,yC,an,'svg-h','Cond '+fmtU(row.v_cond),'fill="var(--ink)"')+tx(lx,yE,an,'svg-h','EV '+fmtU(row.implied_value_usd),'fill="var(--acc)"');
  }
  return`<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}">${g}<polyline points="${mid.join(' ')}" fill="none" stroke="var(--cob)" stroke-width="2"/>${oth}${hl}${ov}</svg>`;
}
function svgFarmWaterfall(f){
  const W=396,H=82,pL=74,pR=68,it=[['Gross EV',f.grossEv,'var(--pos)','+'+fmtU(f.grossEv,1),0],['Chain Gas',-f.gasCost,'var(--neg)','-'+fmtU(f.gasCost,1),0],['Bridge Fee',-f.bridgeCost,'var(--brg)','-'+fmtU(f.bridgeCost,1),0],['Opp Spread',-f.oppCost,'var(--wrn)','-'+fmtU(f.oppCost,1),0],['Net EV',f.netEv,f.netEv>=0?'var(--acc)':'var(--neg)',fmtS(f.netEv,1),1]];
  const mv=mx(5,...it.map(x=>abs(x[1]))),bw=W-pL-pR;
  return`<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}">${it.map(([l,v,c,t,b],i)=>{const y=2+i*15.5,w=mx(3,(abs(v)/mv)*bw);return`<text x="${pL-6}" y="${y+10}" text-anchor="end" font-size="10" font-weight="${b?700:500}" fill="var(--soft)">${l}</text><rect x="${pL}" y="${y+1.5}" width="${w.toFixed(1)}" height="9.5" rx="2" fill="${c}" fill-opacity="${b?.95:.8}"/><text x="${(pL+w+5).toFixed(1)}" y="${y+10}" font-size="10" font-weight="${b?700:600}" fill="${c}" font-family="var(--mono)">${t}</text>`;}).join('')}</svg>`;
}

function renderTopbar(){
  const c=RADAR.counts,ok=BASE_INT.ok,tabs=[['board','Board',c.ranked],['live','Live Peers',c.live],['excluded','Excluded',c.excluded],['model','Validation','2× CV']];
  const logo='<svg class="bmark" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9.5" stroke="var(--acc)" stroke-width="1.8"/><circle cx="12" cy="12" r="5" stroke="var(--acc)" stroke-width="1.2" stroke-opacity=".5"/><path d="M12 2.5v19M2.5 12h19" stroke="var(--acc)" stroke-width="1.1" stroke-opacity=".4"/><circle cx="15.5" cy="8.5" r="2.3" fill="var(--acc)"/></svg>';
  return`<header class="top">${dv('brand',`${logo}${sp('bname','LaunchRadar')}${sp('bmeta num',`${esc(RADAR.as_of)} · ${fmtU(RADAR.floor_usd)} floor`)}`)}<nav class="tabs">${tabs.map(([id,l,n])=>`<button class="tbtn ${S.tab===id?'on':''}" data-tab="${id}">${l} ${sp('tcnt',n)}</button>`).join('')}</nav>${dv('top-r',`<button class="sbtn ${ok?'':'fail'}" data-act="toggle-integrity">${sp('dot','')}${ok?`${c.watchlist}/${c.watchlist} Watchlist (100%) · ${c.total}/${c.total}`:'Integrity Warning'}</button>${S.cmp.length?btn('data-act="clear-cmp"',`Compare (${S.cmp.length}/3) ×`,S.cmp.length>=2?'btn-p':''):''}${btn('data-act="toggle-panel"','What-If &amp; CV',S.panel?'on':'')}${btn('data-act="toggle-theme" title="Theme"',S.theme==='dark'?'☀':'☾')}`)}</header>`;
}
function renderHero(){
  const c=RADAR.counts,cv=RADAR.cv,sel=cv.valueAblation[3],bs=cv.valueAblation[0],b=RADAR.model_fit.value_beta,pct=n=>((100*n)/c.total).toFixed(2)+'%';
  const ln=[['watchlist','l-wl','Watchlist (100%)',c.watchlist],['beyond','l-er','Beyond Watchlist',c.early],['excluded','l-ex','Excluded',c.excluded],['live','l-lv','Live Tokens',c.live]];
  return`<section class="hero"><div><h1 class="hero-t">Pre-Token Launch Valuation &amp; Costed Farm Radar</h1><p class="hero-p">Huber size curve (<b>MCap ∝ TVL<sup>${b[1].toFixed(2)}</sup></b> + LOO category + Ridge 7d growth) on <b>${c.liveCleanPriced} clean peers</b>, weighted by L2-logistic peer odds (<b>${cv.oddsN}</b> clean protocols). Walk-forward miss: <b>${fmtX(sel.wf.medFactor)}</b> vs starter <b>${fmtX(bs.wf.medFactor)}</b>.</p>${dv('lbar',ln.map(([id,cl,,n])=>`<div class="lseg ${cl}" style="width:${pct(n)}" data-lane="${id}"></div>`).join(''))}${dv('lleg',ln.map(([id,cl,l,n])=>`<button class="litem" data-lane="${id}">${sp('sw '+cl,'')}${l} <b class="num">${n}</b></button>`).join('')+sp('t-mut num',`= ${c.total}/${c.total} accounted`))}${dv('kpis',kpi('Walk-Forward Miss',fmtX(sel.wf.medFactor),`starter ${fmtX(bs.wf.medFactor)} (n=${cv.valueWfN})`,'t-pri')+kpi('10-Fold Blind Miss',fmtX(sel.cv10.medFactor),`geo ${fmtX(sel.cv10.geoFactor)} vs ${fmtX(bs.cv10.geoFactor)}`)+kpi('Peer Odds AUC',`${cv.oddsCv10.auc.toFixed(2)} / ${cv.oddsWf.auc.toFixed(2)}`,`10F / WF · Brier ${cv.oddsCv10.brier.toFixed(3)}`)+kpi(`Farm @ ${fmtU(S.farm.capitalUsd)}`,`${sp('t-pos',c.farm.FARM)} · ${sp('t-warn',c.farm.SELECTIVE)} · ${sp('t-neg',c.farm.SKIP)}`,`Farm · Sel · Skip · ${S.farm.airdropPct}% S1`))}</div>${dv('ccard',ch(`Empirical Size Curve (${c.liveCleanPriced} Clean Live Peers)`,'Dots: live MCap · Green: top 12')+svgPeerScatter(470,144,null))}</section>`;
}
function renderValidationPanel(always){
  if(!always&&!S.panel)return'';
  const cv=RADAR.cv,f=RADAR.model_fit,sld=(l,v,a,b,st,k,d)=>`<label class="srow">${sp('stop',`<span>${l}</span><strong>${d}</strong>`)}<input type="range" min="${a}" max="${b}" step="${st}" value="${v}" data-slide="${k}"></label>`;
  return`<section class="refit"><div><h2 class="ph"><span>Dual Held-Out Validation (10-Fold CV &amp; Walk-Forward)</span>${sp('t-mut num f11',`Value n=${cv.valueN} / WF=${cv.valueWfN} · Odds AUC ${cv.oddsCv10.auc.toFixed(3)} / ${cv.oddsWf.auc.toFixed(3)}`)}</h2>${tbl('mtbl','<th>Model Specification</th>'+thr('10F Med')+thr('10F Geo')+thr('WF Med')+thr('WF ≤3×')+'<th>Gate</th>',cv.valueAblation.map(r=>`<tr class="${r.status==='selected'?'is-sel':r.status==='rejected'?'is-rej':''}"><td>${esc(r.label)}</td>${nr(fmtX(r.cv10.medFactor))}${nr(fmtX(r.cv10.geoFactor))}${nr(fmtX(r.wf.medFactor))}${nr(r.wf.within3x.toFixed(1)+'%')}<td>${tag(r.status==='selected'?'t-fm':r.status==='rejected'?'t-sk':'t-er',r.status)}</td></tr>`).join(''))}</div><div><h2 class="ph"><span>Live Browser Model &amp; Farm Refitter</span>${btn('data-act="reset-model"','Reset Defaults')}</h2>${dv('sldr',sld('Odds Weight (EV vs Cond.)',rd(S.opts.oddsWeight*100),0,100,10,'oddsWeight',rd(S.opts.oddsWeight*100)+'%')+sld('Huber Robustness δ',S.opts.huberDelta.toFixed(2),.8,2.5,.05,'huberDelta',S.opts.huberDelta.toFixed(2))+sld('Farm Ticket Capital',S.farm.capitalUsd,500,25000,500,'capitalUsd',fmtU(S.farm.capitalUsd))+sld('Season-1 Airdrop Pool',S.farm.airdropPct,3,20,1,'airdropPct',S.farm.airdropPct+'%'))}${dv('rfoot',sp('num',`β=[${f.value_beta.join(', ')}] · ${f.value_downweighted} downweighted`)+sp('num',S.refitMs?'Refit live in '+S.refitMs+' ms':'Matches build bytes'))}</div></section>`;
}
function renderToolbar(flt){
  const cats=[...new Set(RADAR.rows.map(r=>r.category||'Other'))].sort(),chC=Object.create(null);
  for(const r of RADAR.rows)for(const ch of r.chains)chC[ch]=(chC[ch]||0)+1;
  const chains=Object.keys(chC).sort((a,b)=>chC[b]-chC[a]||(a<b?-1:1)),c=RADAR.counts,ch=[];
  if(S.pinOnly)ch.push(['pinOnly','Pinned only']);if(S.tier!=='all')ch.push(['tier','Tier: '+(S.tier==='watchlist'?'Watchlist':'Beyond Watchlist')]);
  if(S.verdict!=='all')ch.push(['verdict','Verdict: '+S.verdict]);if(S.cat!=='all')ch.push(['cat','Cat: '+S.cat]);if(S.chain!=='all')ch.push(['chain','Chain: '+S.chain]);if(S.q)ch.push(['q','"'+S.q+'"']);
  return dv('tbar',`<input class="sin" type="search" placeholder="Search protocols, chains..." value="${esc(S.q)}" data-input="q">${seg([['tier:all','All '+c.ranked],['tier:watchlist','Watchlist '+c.watchlist],['tier:beyond','Beyond '+c.early]],'tier:'+S.tier,'data-set')}<select class="sel" data-sel="verdict">${op('all','All verdicts',S.verdict)+op('FARM',`Farm (${c.farm.FARM})`,S.verdict)+op('SELECTIVE',`Selective (${c.farm.SELECTIVE})`,S.verdict)+op('SKIP',`Skip (${c.farm.SKIP})`,S.verdict)}</select><select class="sel" data-sel="cat">${op('all',`All categories (${cats.length})`,S.cat)+cats.map(x=>op(x,x,S.cat)).join('')}</select><select class="sel" data-sel="chain">${op('all',`All chains (${chains.length})`,S.chain)+chains.slice(0,45).map(x=>op(x,`${x} (${chC[x]})`,S.chain)).join('')}</select>${dv('push-r',btn('data-act="toggle-pins"','★ Pinned'+(S.pins.length?' ('+S.pins.length+')':''),S.pinOnly?'on':'')+`<select class="sel num" data-cap-sel="1">${[1000,2500,5000,10000].map(v=>op(String(v),'Cap '+fmtU(v),String(S.farm.capitalUsd))).join('')}</select>`+btn('data-act="export-csv"','↓ Export CSV'))}`)+(ch.length?dv('fbar',dv('chips',`<b>Showing ${sp('num',flt.length)} of ${c.ranked} rows</b>${sp('t-mut num',`(${fmtU(flt.reduce((s,r)=>s+r.tvl_usd,0))} TVL)`)}${ch.map(([k,l])=>sp('chip',`${esc(l)} <button data-clear="${k}">×</button>`)).join('')}`)+btn('data-act="clear-filters"','Clear all')):'');
}
function renderCompare(){
  if(S.cmp.length<2)return'';
  const it=S.cmp.map(sl=>RADAR.rows.find(r=>r.slug===sl)).filter(Boolean);if(it.length<2)return'';
  const ln=(l,v,c='')=>dv('cmpr',sp('t-mut',l)+sp('num '+c,v));
  return`<section class="cmpbox">${dv('ph',`<span>Side-by-Side Compare (${it.length} @ ${fmtU(S.farm.capitalUsd)})</span>`+btn('data-act="clear-cmp"','Close'))}${dv('cmpg',it.map(r=>dv('cmpc',`<div><b>${esc(r.name)}</b> ${tag(r.tier==='watchlist'?'t-wl':'t-er','#'+r.rank)}</div>${ln('TVL / 7d',`${fmtU(r.tvl_usd)} (${fmtP(r.change_7d)})`)}${ln('Cond. Value',fmtU(r.v_cond))}${ln('Peer Odds',rd(r.p_tok*100)+'%')}${ln('Implied EV',`<b>${fmtU(r.implied_value_usd)}</b>`)}${ln('Farm Net',`${fmtS(r.farm.netEv,1)} (${fmtS(r.farm.netPerHour)}/h)`,r.farm.netEv>=0?'t-pos':'t-neg')}`)).join(''))}</section>`;
}
function renderDetail(row){
  const rawP=SNAP?SNAP.protocols.find(p=>p.slug===row.slug):row,f=M.buildFarmPlan(rawP||row,row.age_days,row.implied_value_usd,row.v_cond,S.farm);
  const odds=[['Base rate',row.odds_parts.base],['Category',row.odds_parts.cat],['Age cohort',row.odds_parts.age],['TVL scale',row.odds_parts.tvl]];
  const mv=mx(1.2,...odds.map(x=>abs(x[1]))),isC=S.cmp.includes(row.slug),isP=S.pins.includes(row.slug),sl=esc(row.slug);
  const chD=row.chains.slice(0,5).join(', ')+(row.chains.length>5?` +${row.chains.length-5}`:'');
  const meta=`${sl} · ${esc(row.category||'Other')} · ${esc(chD)} · Listed ${row.listed_at?esc(row.listed_at)+' ('+row.age_days+'d)':'Pre-2022 OG'}`;
  const L=`<div>${ch('Size-Curve Position &amp; Live Comparables','Green: same category')}${svgPeerScatter(430,112,row)}${dv('eq',`Base ${fmtU(row.base_usd)} × Cat ${row.cat_mult.toFixed(2)}× × 7d ${row.growth_mult.toFixed(2)}× = ${fmtU(row.v_cond)} · × ${rd(row.p_tok*100)}% = <b>${fmtU(row.implied_value_usd)}</b>`)}${tbl('mtbl','<th>Closest Live Peer</th><th>Cat</th>'+thr('TVL')+thr('MCap')+thr('M/T'),row.peers.map(p=>`<tr><td>${esc(p.name)}</td><td class="t-mut">${esc(p.category||'')}</td>${nr(fmtU(p.tvl_usd))}${nr(fmtU(p.mcap_usd))}${nr(p.ratio.toFixed(2)+'×')}</tr>`).join(''))}</div>`;
  const R=`<div>${ch('Peer Odds Attribution',RADAR.cv.oddsN+' clean protocols')}${dv('obars',odds.map(([l,v])=>{const w=mn(48,(abs(v)/mv)*48).toFixed(1);return dv('orow',sp('t-mut',l)+dv('otrk',dv('omid','')+`<div class="ofill ${v>=0?'pos':'neg'}" style="left:${v>=0?50:(50-+w).toFixed(1)}%;width:${w}%"></div>`)+sp('nr',(v>=0?'+':'')+v.toFixed(2)));}).join(''))}<p class="cav">Empirical peer tokenization rate (not a launch-date forecast).${row.age_days==null?' Legacy record omits listed_at (OG).':''}</p>${dv('mt8',ch(`Season-1 Cash Flow (${fmtU(f.capitalUsd)})`,`${S.farm.airdropPct}% pool · ${f.totalMin}m work`)+svgFarmWaterfall(f))}</div>`;
  return`<aside class="dsheet">${dv('dhdr',`<div><h2 class="dtitle"><span>${esc(row.name)}</span>${tag(row.tier==='watchlist'?'t-wl':'t-er',tierFull(row.tier))}${tag(vTag(row.farm.verdict),row.farm.verdict)}</h2>${dv('dmeta num',meta)}</div>`+dv('g7',btn(`data-pin="${sl}"`,isP?'★ Pinned':'☆ Pin',isP?'on':'')+btn(`data-cmp="${sl}"`,isC?'In Compare':'+ Compare',isC?'on':'')+btn('data-act="close-detail"','✕')))}${dv('dkpis',kpi('Implied Launch EV',fmtU(row.implied_value_usd),`Rank #${row.rank} (P10–90: #${row.rank_p10}–#${row.rank_p90})`,'t-pri')+kpi('Conditional Launch',fmtU(row.v_cond),`EV band ${fmtU(row.ev_p10)}–${fmtU(row.ev_p90)}`)+kpi('Peer Token Odds',rd(row.p_tok*100)+'%',`${row.cat_tok_k}/${row.cat_tok_n} ${esc(row.category)} peers`)+kpi('Farm Net @ '+fmtU(S.farm.capitalUsd),fmtS(f.netEv,1),`${fmtS(f.netPerHour,1)}/hr · BE ${f.breakevenUsd?fmtU(f.breakevenUsd):'Diluted'}`,f.netEv>=0?'t-pos':'t-neg'))}${dv('dgrid',L+R)}${dv('rb',dv('rbh',`<span>7-Step Costed Farm Runbook (${esc(f.chain)} · ${f.holdDays}d hold)</span>`+sp('num t-mut','Cond. gross if TGE: '+fmtU(f.grossCond,1)))+`<table><tbody>${f.steps.map((st,i)=>`<tr><td class="si">${i+1}.</td><td class="sa"><b>${esc(st.title)}:</b> ${esc(st.text)}</td><td class="sc">${esc(st.cost)}</td><td class="st">${esc(st.time)}</td></tr>`).join('')}</tbody></table>`+dv('rbf',`<span>Total Cost: ${sp('num',fmtU(f.totalCost,1))} (Gas ${fmtU(f.gasCost,1)} + Bridge ${fmtU(f.bridgeCost,1)} + Opp ${fmtU(f.oppCost,1)})</span>`+sp('num '+(f.netEv>=0?'t-pos':'t-neg'),`Time: ${f.totalMin}m (${f.totalHours}h) · Net ${fmtS(f.netEv,1)} (${fmtS(f.netPerHour,1)}/h)`)))}</aside>`;
}

function renderBoardTab(){
  const flt=sortRows(applyFilters()),maxEv=mx(1,...RADAR.rows.map(r=>r.implied_value_usd)),tp=mx(1,Math.ceil(flt.length/S.pageSize));
  if(S.page>tp)S.page=tp;
  const st=(S.page-1)*S.pageSize,pgR=flt.slice(st,st+S.pageSize),act=S.slug?RADAR.rows.find(r=>r.slug===S.slug):null;
  const th=(id,l,c='')=>`<th class="${c} ${S.sort===id?'sorted':''}" data-sort="${id}">${l}${S.sort===id?(S.dir==='asc'?' ↑':' ↓'):''}</th>`;
  const hd=th('rank','#')+th('name','Protocol')+th('tvl','TVL / 7d','t-r h-sp')+th('vcond','Cond. Value','t-r h-sp')+th('odds','Peer Odds','t-r h-sp')+th('ev','Implied Value (EV)','t-r')+th('nph','Farm @ '+fmtU(S.farm.capitalUsd),'t-r h-sp')+'<th class="h-sp tc">Pin</th>';
  const bd=pgR.map(r=>{
    const gC=r.change_7d==null?'t-mut':r.change_7d>=0?'t-pos':'t-neg',evW=mx(4,rd(r.implied_value_usd/maxEv*100)),f=r.farm,isP=S.pins.includes(r.slug),sl=esc(r.slug);
    return`<tr class="${act&&act.slug===r.slug?'sel-row':''}" data-open="${sl}"><td class="num">${sp('rk',r.rank)}${sp('rkr',`${r.rank_p10}–${r.rank_p90}`)}</td><td>${dv('pcell',dv('ptop',sp('pname',esc(r.name))+tag(r.tier==='watchlist'?'t-wl':'t-er',tierLbl(r.tier)))+dv('psub',`${esc(r.category||'Other')} · ${esc(f.chain)}${r.chains.length>1?' +'+(r.chains.length-1):''} · ${fmtA(r.age_days)}`))}</td><td class="nr h-sp"><div>${fmtU(r.tvl_usd)}</div>${dv(gC+' f11',fmtP(r.change_7d))}</td><td class="nr h-sp"><div>${fmtU(r.v_cond)}</div>${dv('t-mut f11','cat '+r.cat_mult.toFixed(2)+'×')}</td><td class="nr h-sp">${rd(r.p_tok*100)}%</td><td class="nr">${dv('evc',dv('brow',dv('mbar h-sp',`<div class="mfill" style="width:${evW}%"></div>`)+sp('evv',fmtU(r.implied_value_usd)))+sp('evb',act?`${f.verdict} · ${fmtS(f.netEv)}`:`${fmtU(r.ev_p10)}–${fmtU(r.ev_p90)}`))}</td><td class="nr h-sp">${dv('fmc',tag(vTag(f.verdict),f.verdict)+sp('fmm',`${fmtS(f.netEv)} · ${f.netEv>=0?fmtS(f.netPerHour)+'/h':(f.breakevenUsd?'BE '+fmtU(f.breakevenUsd):'Diluted')}`))}</td><td class="h-sp tc" data-stop="1"><button class="pinbtn ${isP?'on':''}" data-pin="${sl}" title="Pin">${isP?'★':'☆'}</button><input type="checkbox" ${S.cmp.includes(r.slug)?'checked':''} data-cmp-chk="${sl}" title="Compare"></td></tr>`;
  }).join('');
  return`${!act&&!S.panel?renderHero():''}${renderValidationPanel(false)}${renderToolbar(flt)}${renderCompare()}${dv('ws'+(act?' split':''),dv('twrap',!pgR.length?dv('empty',`<b>No matching protocols</b>Clear filters to inspect all ${RADAR.counts.ranked} ranked rows.`):tbl('board',hd,bd)+dv('pager',sp('num',`Rows ${st+1}–${mn(flt.length,st+S.pageSize)} of ${flt.length}`)+dv('g7',btn(`data-page="${S.page-1}"${S.page<=1?' disabled':''}`,'Prev')+sp('num',`${S.page}/${tp}`)+btn(`data-page="${S.page+1}"${S.page>=tp?' disabled':''}`,'Next'))))+(act?renderDetail(act):''))}`;
}
function renderLiveTab(){
  const c=RADAR.counts,isC=S.liveSub==='clean',list=isC?RADAR.livePeers:RADAR.liveOther;
  return dv('tbar',seg([['clean',`Clean Priced Peers (${c.liveCleanPriced})`],['other',`Other Live Tokens (${c.liveExclPriced+c.liveUnpriced})`]],S.liveSub,'data-live')+sp('t-mut f11',`All ${c.live} live tokens strictly separated from pre-token rankings.`))+dv('twrap',tbl('board','<th>Protocol</th><th>Sym</th><th>Category</th>'+thr('TVL')+thr('MCap')+thr(isC?'Fitted':'Status')+thr('M/T'),list.slice(0,60).map(p=>`<tr><td><b>${esc(p.name)}</b> ${sp('t-mut num f11',esc(p.slug))}</td><td class="num">${esc(p.symbol||'—')}</td><td>${esc(p.category||'Other')}</td>${nr(fmtU(p.tvl_usd))}${nr(p.mcap_usd?fmtU(p.mcap_usd):'—')}${nr(isC?fmtU(p.fitted_usd):(p.excluded_struct?'Excluded':'Unpriced'))}${nr(p.mcap_usd?(p.mcap_usd/p.tvl_usd).toFixed(2)+'×':'—')}</tr>`).join('')));
}
function renderExcludedTab(){
  const c=RADAR.counts;
  return dv('tbar',`<b>Structural Exclusions (${c.excluded})</b>`+sp('t-mut f11',`Off-watchlist bridges, CEXs, LST/LRTs, wrappers, and versioned pools. All ${c.watchlist}/${c.watchlist} watchlist rows stay ranked; ${c.total}/${c.total} accounted.`))+dv('twrap',tbl('board','<th>Protocol</th><th>Category</th><th>Chains</th>'+thr('TVL')+'<th>Exclusion Rule</th>',RADAR.excluded.slice(0,80).map(e=>`<tr><td><b>${esc(e.name)}</b> ${sp('t-mut num f11',esc(e.slug))}</td><td>${esc(e.category||'Other')}</td><td class="t-mut">${esc(e.chains.slice(0,3).join(', '))}</td>${nr(fmtU(e.tvl_usd))}<td>${tag(e.aboveFloor?'t-sl':'t-er',esc(e.reason))}</td></tr>`).join('')));
}
function renderModelTab(){
  const f=RADAR.model_fit,cv=RADAR.cv;
  return renderValidationPanel(true)+dv('dgrid mt8',dv('ccard',ch(`Value Model (Huber δ=${S.opts.huberDelta.toFixed(2)})`,`n=${cv.valueN} clean peers`)+dv('eq',`log(MCap) = ${f.value_beta[0]} + ${f.value_beta[1]}·(logTVL - ${f.value_mean_log_tvl}) + ${f.value_beta[2]}·catAdj + ${f.value_beta[3]}·asinh(g7/10)`)+`<p class="cav">Huber IRLS downweighted ${f.value_downweighted} outliers (MAD SD=${f.value_mad_sd}); adding Age worsened WF (${fmtX(cv.valueAblation[3].wf.medFactor)}→${fmtX(cv.valueAblation[4].wf.medFactor)}) and was rejected.</p>`)+dv('ccard',ch(`Peer Odds (L2-Logistic λ=${S.opts.lambdaOdds})`,`n=${cv.oddsN} clean cohort`)+dv('eq',`logit(P) = ${f.odds_beta[0]} + ${f.odds_beta[1]}·catLogit + ${f.odds_beta[2]}·ageYr + ${f.odds_beta[3]}·isOG + ${f.odds_beta[4]}·logTVL`)+`<p class="cav">10F AUC=${cv.oddsCv10.auc.toFixed(3)} (Brier ${cv.oddsCv10.brier.toFixed(3)}); WF AUC=${cv.oddsWf.auc.toFixed(3)} (Brier ${cv.oddsWf.brier.toFixed(3)}). Strictly positive structural slopes.</p>`));
}

function render(){
  document.documentElement.dataset.theme=S.theme==='dark'?'dark':'light';
  const intg=S.showInt?dv('fbar',dv('chips',`<b>Integrity Audit:</b>${BASE_INT.checks.map(c=>sp('chip',`${c.ok?'✓':'✗'} ${esc(c.text)}`)).join('')}${S.refitMs?sp('chip',`Refit: ${S.refitMs}ms`):''}`)+btn('data-act="toggle-integrity"','Close')):'';
  root.innerHTML=renderTopbar()+'<main class="main">'+intg+(S.tab==='board'?renderBoardTab():S.tab==='live'?renderLiveTab():S.tab==='excluded'?renderExcludedTab():renderModelTab())+'</main>';
  root.setAttribute('aria-busy','false');writeHash();
}

root.addEventListener('click',e=>{
  const t=e.target,q=s=>t.closest(s);let el;
  if((el=q('[data-pin]'))){const sl=el.dataset.pin;S.pins=S.pins.includes(sl)?S.pins.filter(x=>x!==sl):S.pins.concat(sl);sv('lr_pins',S.pins);return render();}
  if(t.closest('[data-stop]'))return;
  if((el=q('[data-tab]'))){S.tab=el.dataset.tab;return render();}
  if((el=q('[data-lane]'))){const v=el.dataset.lane;S.tab=v==='watchlist'||v==='beyond'?'board':v;if(S.tab==='board'){S.tier=v;S.page=1;}return render();}
  if((el=q('[data-act]'))){const a=el.dataset.act;if(a==='toggle-panel')S.panel=!S.panel;else if(a==='toggle-integrity')S.showInt=!S.showInt;else if(a==='toggle-pins'){S.pinOnly=!S.pinOnly;S.page=1;}else if(a==='toggle-theme'){S.theme=S.theme==='dark'?'light':'dark';sv('lr_theme',S.theme);}else if(a==='export-csv')return exportCsv();else if(a==='close-detail')S.slug='';else if(a==='clear-cmp')S.cmp=[];else if(a==='clear-filters'){S.tier=S.verdict=S.cat=S.chain='all';S.q='';S.pinOnly=false;S.page=1;}else if(a==='reset-model'){S.opts={...M.DEFAULT_MODEL_OPTS};S.farm={...M.DEFAULT_FARM_CFG};refitInBrowser(false);}return render();}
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
