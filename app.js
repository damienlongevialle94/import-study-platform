function startApp(D,sb){
document.getElementById('nav').hidden=false;document.getElementById('app').hidden=false;
const CN=['EH','France','UK','IR','Spain','EE'];
const TG=['NC','M80','M50','IMP'],T3=['M80','M50','IMP'];
const TL={NC:'No change',M80:'Mixed 80/20',M50:'Mixed 50/50',IMP:'Import'};
const CUR=['D','P','M','N'];
const CL={D:'Distributor',P:'Producer',M:'Mixed',N:'N/A'};
const SS=['S1','S2','S3'],YR={S1:2027,S2:2028,S3:2029};
const VW={m:'Management vision',c:'Country vision'};
const DEF={D:{M80:-2,M50:-5,IMP:-10},P:{M80:-2,M50:-5,IMP:-10},M:{M80:3,M50:0,IMP:-5},N:{M80:-1,M50:-2.5,IMP:-5}};
const ASRE=/asia|china|japan|korea|vietnam|thailand|taiwan/i;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone=o=>JSON.parse(JSON.stringify(o));
D.forEach(r=>{r.fam=r.fam||'Other';r.a=r.o.map(o=>ASRE.test(o));r.t=r.sp.reduce((a,b)=>a+b,0)});
const FAMS=[...new Set(D.map(r=>r.fam))].sort();
const TOT=D.reduce((a,r)=>a+r.t,0);
const key=(ri,ci)=>ri+'_'+ci;

let ov={m:{},c:{}};
let rates={def:clone(DEF),fam:{},asia:true};
let mode='init',readOnly=false,db=null;

const tgt=(v,s,ri,ci)=>(ov[v][key(ri,ci)]||{})[s]||D[ri].pc[s][ci];
const cur=(v,ri,ci)=>(v==='c'&&(ov.c[key(ri,ci)]||{}).cur)||D[ri].c[ci];
const org=(v,ri,ci)=>{const o=v==='c'?(ov.c[key(ri,ci)]||{}).o:undefined;return typeof o==='string'?o:D[ri].o[ci]};
const isAsia=(v,ri,ci)=>ASRE.test(org(v,ri,ci));
const grid=f=>rates.fam[f]||rates.def;
function rate(v,ri,ci,t){if(t==='NC')return 0;const r=D[ri],c=cur(v,ri,ci);if(rates.asia&&(c==='P'||c==='M')&&isAsia(v,ri,ci))return 0;const g=grid(r.fam);return +((g[c]||rates.def[c])[t])||0}
const sav=(v,s,ri,ci)=>-D[ri].sp[ci]*rate(v,ri,ci,tgt(v,s,ri,ci))/100;
const rowSav=(v,s,ri)=>{let x=0;for(let i=0;i<6;i++)x+=sav(v,s,ri,i);return x};
const M=x=>(x<0?'−':'')+'€'+(Math.abs(x)/1e6).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2})+'M';
const K=x=>Math.abs(x)<1e6?(x<-0.5?'−':'')+'€'+Math.round(Math.abs(x)/1e3).toLocaleString('en-GB')+'k':M(x);
const P=x=>(x*100).toLocaleString('en-GB',{minimumFractionDigits:1,maximumFractionDigits:1})+' %';
const pc=x=>(x>0?'+':'')+x.toLocaleString('en-GB')+' %';

/* ---------- persistence (Supabase) ---------- */
const syncEl=document.getElementById('sync');
function setSync(cls,txt){syncEl.className='sync '+cls;syncEl.textContent=txt}
const PID={};D.forEach((r,ri)=>PID[r.id]=ri);
const q={};
const ok=()=>{if(!readOnly)setSync('ok','Shared · all changes saved')};
const fail=e=>{console.error(e);setSync('err','Could not save the last change'+(e&&e.message?': '+e.message:''))};
function persistCell(v,ri,ci,b){const k=v+'/'+key(ri,ci);setSync('','Saving…');
 q[k]=(q[k]||Promise.resolve()).then(async()=>{const t=sb.from('overrides');
  const res=b?await t.upsert({vision:v,product_id:D[ri].id,entity:ci,s1:b.S1,s2:b.S2,s3:b.S3,cur:v==='c'?b.cur:null,origin:v==='c'?b.o:null})
             :await t.delete().match({vision:v,product_id:D[ri].id,entity:ci});
  if(res.error)throw res.error}).then(ok,fail)}
function setCell(v,ri,ci,patch){const b={S1:tgt(v,'S1',ri,ci),S2:tgt(v,'S2',ri,ci),S3:tgt(v,'S3',ri,ci)};if(v==='c'){b.cur=cur(v,ri,ci);b.o=org(v,ri,ci)}Object.assign(b,patch);
 const k=key(ri,ci);const def=SS.every(s=>b[s]===D[ri].pc[s][ci])&&(v==='m'||(b.cur===D[ri].c[ci]&&b.o===D[ri].o[ci]));
 if(def)delete ov[v][k];else ov[v][k]=b;persistCell(v,ri,ci,def?null:b)}
function saveRates(){setSync('','Saving…');q.rates=(q.rates||Promise.resolve()).then(async()=>{const res=await sb.from('settings').upsert({id:1,rates:{def:rates.def,fam:rates.fam,asia:rates.asia}});if(res.error)throw res.error}).then(ok,fail)}
function applyRow(r,del){if(!r)return;const ri=PID[r.product_id];if(ri==null||!ov[r.vision])return;const k=key(ri,r.entity);
 if(del){delete ov[r.vision][k];return}const b={S1:r.s1||D[ri].pc.S1[r.entity],S2:r.s2||D[ri].pc.S2[r.entity],S3:r.s3||D[ri].pc.S3[r.entity]};
 if(r.vision==='c'){b.cur=r.cur||D[ri].c[r.entity];b.o=typeof r.origin==='string'?r.origin:D[ri].o[r.entity]}ov[r.vision][k]=b}
function applyRates(x){if(x&&x.def)rates={def:clone(x.def),fam:clone(x.fam||{}),asia:x.asia!==false}}

let sig='';
function refresh(force){const s=JSON.stringify([ov,rates,readOnly]);if(!force&&s===sig)return;sig=s;render(cur_view,true)}

(async()=>{
 mode='db';setSync('','Loading shared data…');
 try{
  const o=await sb.from('overrides').select('*').range(0,9999);if(o.error)throw o.error;
  ov={m:{},c:{}};o.data.forEach(r=>applyRow(r));
  const st=await sb.from('settings').select('rates').eq('id',1).maybeSingle();if(st.error)throw st.error;
  if(st.data)applyRates(st.data.rates);
  setSync('ok','Shared · all changes saved');
 }catch(e){console.error(e);setSync('err','Shared data unavailable · reload the page')}
 refresh(true);
 sb.channel('import-study-live')
  .on('postgres_changes',{event:'*',schema:'public',table:'overrides'},p=>{if(p.eventType==='DELETE')applyRow(p.old,true);else applyRow(p.new);refresh()})
  .on('postgres_changes',{event:'*',schema:'public',table:'settings'},p=>{if(p.new)applyRates(p.new.rates);refresh()})
  .subscribe();
})();

/* ---------- routing ---------- */
const VIEWS=['dashboard','management','country','assumptions'];
let cur_view='dashboard';
function route(){let h=location.hash.slice(1);if(!VIEWS.includes(h))h='dashboard';cur_view=h;
 VIEWS.forEach(v=>document.getElementById('v-'+v).hidden=v!==h);
 document.querySelectorAll('#nav a').forEach(a=>a.toggleAttribute('aria-current',a.getAttribute('href')==='#'+h));render(h)}
addEventListener('hashchange',route);
function render(h,soft){if(h==='dashboard')dash();if(h==='management')tab('m',soft);if(h==='country')tab('c',soft);if(h==='assumptions')hyp(soft)}

/* ---------- dashboard ---------- */
const ui={dv:'m',top:'S3',m:{s:'S1',mk:'',q:'',e:-1},c:{s:'S1',mk:'',q:'',e:-1}};
function agg(v,s){const ent=[0,0,0,0,0,0],mk={},mix={NC:0,M80:0,M50:0,IMP:0};let tot=0,neg=[];
 D.forEach((r,ri)=>{let rs=0;for(let i=0;i<6;i++){const t=tgt(v,s,ri,i),x=sav(v,s,ri,i);ent[i]+=x;rs+=x;mix[t]+=r.sp[i]}tot+=rs;mk[r.m||'Other']=(mk[r.m||'Other']||0)+rs;if(rs<-0.5)neg.push(r.p)});
 return {ent,mk,mix,tot,neg}}
function bars(el,labels,series,max){el.innerHTML=labels.map((l,k)=>`<div class="row"><div class="lab" title="${esc(l)}">${esc(l)}</div><div class="tr">${series.map((s,j)=>{const x=s[k];return `<div class="bar"><i style="width:${Math.abs(x)/max*82}%;background:var(--s${j+1})"></i><span class="${x<-0.5?'neg':''}">${K(x)}</span></div>`}).join('')}</div></div>`).join('')}
function dash(){
 const A={m:SS.map(s=>agg('m',s)),c:SS.map(s=>agg('c',s))};
 const b=A.m[2];
 document.getElementById('dh').textContent=`Management vision: ${M(A.m[0].tot)} by 2027, rising to ${M(b.tot)} by 2029`;
 let h='<div class="hd"></div>'+SS.map(s=>`<div class="hd">${s} · ${YR[s]}</div>`).join('');
 ['m','c'].forEach(v=>{h+=`<div class="rl">${VW[v]}</div>`+A[v].map((a,j)=>{const g=v==='c'?a.tot-A.m[j].tot:0;
  return `<div class="kpi" style="--c:var(--s${j+1})"><div class="kv${a.tot<0?' neg':''}">${M(a.tot)}</div><small>${P(a.tot/TOT)} of spend · ${K(a.mix.IMP)} imported</small>${v==='c'?`<small class="${g<-0.5?'neg':''}">${Math.abs(g)<500?'Same as management':(g>0?'+':'')+K(g)+' vs management'}</small>`:''}${a.neg.length?`<small class="neg">${a.neg.length} product${a.neg.length>1?'s':''} with a loss</small>`:''}</div>`}).join('')});
 document.getElementById('kpis').innerHTML=h;
 const S=A[ui.dv];
 const mx=Math.max(1,...S.flatMap(a=>a.ent.map(Math.abs)));bars(document.getElementById('bEnt'),CN,S.map(a=>a.ent),mx);
 const mks=Object.keys(S[2].mk).sort((x,y)=>Math.max(...S.map(s=>s.mk[y]))-Math.max(...S.map(s=>s.mk[x])));
 const mm=Math.max(1,...S.flatMap(a=>mks.map(k=>Math.abs(a.mk[k]))));bars(document.getElementById('bMkt'),mks,S.map(a=>mks.map(k=>a.mk[k])),mm);
 document.getElementById('mix').innerHTML=S.map((a,j)=>`<div style="font-size:13px;font-weight:600">${SS[j]} · ${YR[SS[j]]} <span class="note" style="font-weight:400">· import ${P(a.mix.IMP/TOT)}, mixed ${P((a.mix.M80+a.mix.M50)/TOT)}</span></div><div class="stk">${TG.map(t=>`<i title="${TL[t]}: ${K(a.mix[t])}" style="width:${a.mix[t]/TOT*100}%;background:var(--${t.toLowerCase()})"></i>`).join('')}</div>`).join('');
 const lst=D.map((r,ri)=>({p:r.p,m:r.m,x:rowSav(ui.dv,ui.top,ri)})).filter(o=>Math.abs(o.x)>0.5).sort((x,y)=>y.x-x.x).slice(0,10);
 document.getElementById('topl').innerHTML=lst.length?lst.map(o=>`<li><span>${esc(o.p)} <span class="note">· ${esc(o.m)}</span></span><b class="${o.x<0?'neg':''}">${K(o.x)}</b></li>`).join(''):'<li>No savings in this scenario.</li>';
 const a=S[SS.indexOf(ui.top)];document.getElementById('negn').textContent=a.neg.length?`Products with a loss in ${ui.top}: ${a.neg.join(', ')}.`:`No product with a loss in ${ui.top}.`;
 document.querySelectorAll('#dview button').forEach(x=>x.setAttribute('aria-pressed',x.dataset.v===ui.dv));
 document.querySelectorAll('#tops button').forEach(x=>x.setAttribute('aria-pressed',x.dataset.s===ui.top));
}
document.getElementById('dview').onclick=e=>{const x=e.target.closest('button');if(x){ui.dv=x.dataset.v;dash()}};
document.getElementById('tops').onclick=e=>{const x=e.target.closest('button');if(x){ui.top=x.dataset.s;dash()}};

/* ---------- scenario tabs ---------- */
const mkts=[...new Set(D.map(r=>r.m).filter(Boolean))].sort();
const opt=(list,lab,sel,blank)=>(blank?'<option value="">—</option>':'')+list.map(t=>`<option value="${t}"${t===sel?' selected':''}>${lab[t]}</option>`).join('');
['m','c'].forEach(v=>{
 const el=document.getElementById(v+'-ctl');
 el.innerHTML=`<div class="ctl"><div class="chips" id="${v}-S">${SS.map(s=>`<button data-s="${s}">${s} · ${YR[s]}</button>`).join('')}</div>
 <select id="${v}-E" aria-label="Entity"><option value="-1">All entities</option>${CN.map((c,i)=>`<option value="${i}">${c}</option>`).join('')}</select>
 <select id="${v}-M" aria-label="Market"><option value="">All markets</option>${mkts.map(m=>`<option>${esc(m)}</option>`).join('')}</select>
 <input type="search" id="${v}-Q" placeholder="Search a product" aria-label="Search"></div>
 <div class="ctl"><button class="btn" id="${v}-copy">Copy table</button><button class="btn" id="${v}-reset">Reset this scenario to the file</button>${v==='c'?`<button class="btn" id="c-resetb">Reset base data to the file</button>`:''}<span id="${v}-conf"></span></div>`;
 document.getElementById(v+'-S').onclick=e=>{const x=e.target.closest('button');if(x){ui[v].s=x.dataset.s;tab(v)}};
 document.getElementById(v+'-E').onchange=e=>{ui[v].e=+e.target.value;tab(v)};
 document.getElementById(v+'-M').onchange=e=>{ui[v].mk=e.target.value;tab(v)};
 document.getElementById(v+'-Q').oninput=e=>{ui[v].q=e.target.value.trim().toLowerCase();tab(v)};
 document.getElementById(v+'-copy').onclick=e=>copyTab(v,e.target);
 document.getElementById(v+'-reset').onclick=()=>confirmBtn(v+'-conf',`Reset ${ui[v].s} of the ${VW[v].toLowerCase()} to the file values?`,()=>{const s=ui[v].s;Object.keys(ov[v]).forEach(k=>{const [ri,ci]=k.split('_').map(Number);setCell(v,ri,ci,{[s]:D[ri].pc[s][ci]})});tab(v)});
 document.getElementById(v+'-b').onchange=e=>{const t=e.target;if(readOnly)return;const tr=t.closest('tr'),ri=+tr.dataset.r,s=ui[v].s;
  if(t.dataset.f==='all'){if(!t.value)return;for(let i=0;i<6;i++)setCell(v,ri,i,{[s]:t.value})}
  else if(t.dataset.f==='b')setCell(v,ri,+t.dataset.i,{cur:t.value});
  else if(t.dataset.f==='o')setCell(v,ri,+t.dataset.i,{o:t.value.trim()});
  else setCell(v,ri,+t.dataset.i,{[s]:t.value});
  const id=t.id;const tmp=document.createElement('tbody');tmp.innerHTML=row(v,ri);tr.replaceWith(tmp.firstElementChild);const f=document.getElementById(id);f&&f.focus();totals(v);sig=JSON.stringify([ov,rates,readOnly])};
});
document.getElementById('c-resetb').onclick=()=>confirmBtn('c-conf','Reset all base data (sourcing mode and origin) of the country vision to the file?',()=>{Object.keys(ov.c).forEach(k=>{const [ri,ci]=k.split('_').map(Number);setCell('c',ri,ci,{cur:D[ri].c[ci],o:D[ri].o[ci]})});tab('c')});
const cols=v=>ui[v].e<0?[0,1,2,3,4,5]:[ui[v].e];
function row(v,ri){const r=D[ri],s=ui[v].s,cs=cols(v);
 let sv=0;cs.forEach(i=>sv+=sav(v,s,ri,i));const st=cs.reduce((a,i)=>a+r.sp[i],0);
 const all=SS&&cs.length>1?(()=>{const ts=cs.map(i=>tgt(v,s,ri,i));return ts.every(t=>t===ts[0])?ts[0]:''})():null;
 return `<tr data-r="${ri}"><td><div class="pn">${esc(r.p)}</div><div class="pm">${esc(r.m)} › ${esc(r.l1)}<br>${esc(r.fam)}</div></td><td class="n">${K(st)}</td>`+
 (all!==null?`<td><div class="fut"><span class="tag">Target ${s}</span><select id="${v}-a-${ri}" data-f="all" aria-label="All entities ${esc(r.p)}"${readOnly?' disabled':''}>${opt(TG,TL,all,true)}</select></div></td>`:'')+
 cs.map(i=>{const t=tgt(v,s,ri,i),c=cur(v,ri,i),o=org(v,ri,i),as=isAsia(v,ri,i),rr=rate(v,ri,i,t),x=r.sp[i];const tc=t!==r.pc[s][i],bc=v==='c'&&c!==r.c[i],oc=v==='c'&&o!==r.o[i];
  const asb=as?'<span class="as">Asia</span>':'';
  return `<td class="cc${x<=0?' zero':''}"><div class="now"><span class="tag"><b>${CN[i]}</b> · Current</span>${v==='c'?`<select class="base${bc?' chg':''}" id="c-b-${ri}-${i}" data-f="b" data-i="${i}" aria-label="Current sourcing ${esc(r.p)} ${CN[i]}" title="Base data: current sourcing mode"${readOnly?' disabled':''}>${opt(CUR,CL,c)}</select><input class="org${oc?' chg':''}" id="c-o-${ri}-${i}" data-f="o" data-i="${i}" value="${esc(o)}" placeholder="Origin" aria-label="Origin ${esc(r.p)} ${CN[i]}" title="Base data: origin of the product"${readOnly?' disabled':''}>${asb}`:`<div class="nowt"><b>${CL[c]}</b> · ${esc(o||'N/A')}${asb}</div>`}</div><div class="fut"><span class="tag"><b>${CN[i]}</b> · Target ${s}</span><select class="${tc?'chg':''}" id="${v}-t-${ri}-${i}" data-f="t" data-i="${i}" aria-label="Target ${esc(r.p)} ${CN[i]}"${readOnly?' disabled':''}>${opt(TG,TL,t)}</select><div class="meta">${K(x)}${t!=='NC'?` · <b class="${rr>0?'neg':''}">${pc(rr)}</b>`:''}</div></div></td>`}).join('')+
 `<td class="n"><b class="${sv<-0.5?'neg':''}">${K(sv)}</b></td></tr>`}
function totals(v){const s=ui[v].s,a=agg(v,s),cs=cols(v);
 document.getElementById(v+'-tot').innerHTML=`<div class="kv${a.tot<0?' neg':''}">${M(a.tot)}</div><span>${s} · ${YR[s]} · ${P(a.tot/TOT)} of spend, all entities</span>`+CN.map((c,i)=>`<span>${c} <b class="${a.ent[i]<-0.5?'neg':''}">${K(a.ent[i])}</b></span>`).join('');
 const rows=[...document.querySelectorAll('#'+v+'-b tr')].map(tr=>+tr.dataset.r);const sp=cs.map(()=>0);let tot=0,t=0;
 rows.forEach(ri=>{const r=D[ri];cs.forEach((i,j)=>{t+=r.sp[i];const x=sav(v,s,ri,i);sp[j]+=x;tot+=x})});
 document.getElementById(v+'-f').innerHTML=`<tr><td>Total shown (${rows.length})</td><td class="n">${K(t)}</td>${cs.length>1?'<td></td>':''}${sp.map(x=>`<td class="n${x<-0.5?' neg':''}">${K(x)}</td>`).join('')}<td class="n">${K(tot)}</td></tr>`}
function tab(v,soft){const u=ui[v];const fid=soft&&document.activeElement&&document.activeElement.id;
 document.querySelectorAll('#'+v+'-S button').forEach(x=>x.setAttribute('aria-pressed',x.dataset.s===u.s));
 const cs=cols(v);document.getElementById(v+'-h').innerHTML=`<tr><th>Product (Category LV2)</th><th class="n">Spend</th>${cs.length>1?'<th>All entities</th>':''}${cs.map(i=>`<th>${CN[i]}</th>`).join('')}<th class="n">Savings</th></tr>`;
 document.getElementById(v+'-b').innerHTML=D.map((r,ri)=>(!u.mk||r.m===u.mk)&&(!u.q||(r.p+' '+r.l1+' '+r.m+' '+r.fam).toLowerCase().includes(u.q))&&cs.some(i=>r.sp[i]>0||u.e<0)?row(v,ri):'').join('');
 totals(v);if(fid){const f=document.getElementById(fid);f&&f.focus()}}
function confirmBtn(slot,label,fn){const el=document.getElementById(slot);if(readOnly)return;el.innerHTML=`<span class="conf">${esc(label)} <button class="btn pri" style="min-height:34px;padding:4px 10px">Confirm</button><button class="btn" style="min-height:34px;padding:4px 10px">Cancel</button></span>`;const [ok,no]=el.querySelectorAll('button');ok.onclick=()=>{el.innerHTML='';fn()};no.onclick=()=>el.innerHTML=''}
async function copyTab(v,btn){const s=ui[v].s;const L=[['Vision','Scenario','Market','Category LV1','Product (Category LV2)','Product family',...CN.flatMap(c=>[c+' current',c+' origin',c+' target',c+' spend',c+' saving']),'Total saving'].join('\t')];
 D.forEach((r,ri)=>L.push([VW[v],s+' '+YR[s],r.m,r.l1,r.p,r.fam,...r.sp.flatMap((x,i)=>[CL[cur(v,ri,i)],org(v,ri,i),TL[tgt(v,s,ri,i)],Math.round(x),Math.round(sav(v,s,ri,i))]),Math.round(rowSav(v,s,ri))].join('\t')));
 try{await navigator.clipboard.writeText(L.join('\n'));const o=btn.textContent;btn.textContent='Copied, paste into Excel';setTimeout(()=>btn.textContent=o,1800)}catch(e){btn.textContent='Copy not available'}}

/* ---------- assumptions ---------- */
const famSel=document.getElementById('famSel');
let famCur='';
function hyp(soft){if(soft&&document.activeElement&&document.getElementById('v-assumptions').contains(document.activeElement)&&document.activeElement.tagName==='INPUT')return;
 famSel.innerHTML=`<option value="">All product types (default)</option>`+FAMS.map(f=>`<option value="${esc(f)}"${f===famCur?' selected':''}>${esc(f)}${rates.fam[f]?' · own rates':''}</option>`).join('');
 const g=famCur?grid(famCur):rates.def;
 document.getElementById('famNote').textContent=famCur?(rates.fam[famCur]?`${famCur} uses its own rates.`:`${famCur} currently uses the default rates. Change a value to give it its own rates.`):'Default rates, used by every product type without its own rates.';
 document.getElementById('rt').innerHTML=CUR.map(c=>`<tr><th style="position:static">${CL[c]}${c==='M'?' (50/50)':''}${c==='N'?' / blank':''}</th><td class="n">0 %</td>${T3.map(t=>`<td class="n"><input type="number" step="0.5" id="r-${c}-${t}" data-c="${c}" data-t="${t}" value="${g[c][t]}" aria-label="${CL[c]} to ${TL[t]}"${readOnly?' disabled':''}> %</td>`).join('')}</tr>`).join('');
 document.getElementById('famList').innerHTML=Object.keys(rates.fam).length?'<span style="background:none;padding:0" class="note">Product types with own rates:</span>'+Object.keys(rates.fam).map(f=>`<span>${esc(f)}</span>`).join(''):'';
 document.getElementById('famReset').hidden=!famCur||!rates.fam[famCur];
 document.getElementById('asia').checked=rates.asia;document.getElementById('asia').disabled=readOnly;
 let n=0,sp=0;D.forEach(r=>r.c.split('').forEach((c,i)=>{if('PM'.includes(c)&&r.a[i]&&r.sp[i]>0){n++;sp+=r.sp[i]}}));
 document.getElementById('asiaN').textContent=`Asia exception (file base data): ${n} category × entity pairs, ${K(sp)} of spend.`}
famSel.onchange=()=>{famCur=famSel.value;hyp()};
document.getElementById('rt').onchange=e=>{const i=e.target;if(!i.dataset.c||readOnly)return;const v=parseFloat(String(i.value).replace(',','.'));const val=isNaN(v)?0:v;
 if(famCur){if(!rates.fam[famCur])rates.fam[famCur]=clone(rates.def);rates.fam[famCur][i.dataset.c][i.dataset.t]=val}else rates.def[i.dataset.c][i.dataset.t]=val;
 saveRates();sig=JSON.stringify([ov,rates,readOnly]);hyp()};
document.getElementById('asia').onchange=e=>{rates.asia=e.target.checked;saveRates()};
document.getElementById('famReset').onclick=()=>{delete rates.fam[famCur];saveRates();hyp()};
document.getElementById('rReset').onclick=()=>confirmBtn('rConf','Reset all rates, for every product type, to the defaults?',()=>{rates={def:clone(DEF),fam:{},asia:true};saveRates();hyp()});

document.getElementById('hsub').textContent=`2025 spend: ${M(TOT)} · ${D.length} products (Category LV2) · 6 entities (EH, France, UK, IR, Spain, EE)`;
route();
}

/* ---------- sign-in and loading (name + shared access code, like Europe Snacks BFP) ---------- */
(function(){
 const $=id=>document.getElementById(id);
 const cfg=window.APP_CONFIG||{};
 const show=id=>['login','noaccess'].forEach(x=>$(x).hidden=x!==id);
 if(!window.supabase||!cfg.SUPABASE_URL||/YOUR-/.test(cfg.SUPABASE_URL+cfg.SUPABASE_ANON_KEY)){
  show('noaccess');$('noaccessTxt').textContent='The platform is not configured yet: fill in config.js with the Supabase project URL and anon key (see README).';return}
 const sb=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY,{auth:{persistSession:true}});
 let started=false;
 const who=u=>(u.user_metadata&&u.user_metadata.name)||u.email||'participant';
 async function allowed(){try{const {data}=await sb.rpc('is_allowed');return !!data}catch(e){return false}}
 async function open(session){
  if(started)return;started=true;show(null);
  $('me').textContent=who(session.user);$('logout').hidden=false;$('sync').textContent='Loading…';
  const res=await sb.from('products').select('*').order('id');
  if(res.error||!res.data||!res.data.length){started=false;show('noaccess');$('sync').textContent='Signed in';
   $('noaccessTxt').textContent=res.error?('The data could not be loaded: '+res.error.message):'This account has no access to the platform.';return}
  const D=res.data.map(r=>({id:r.id,m:r.market||'',l1:r.category_lv1||'',p:r.product,fam:r.family||'Other',be:r.buyer_eh||'',bh:r.buyer_hg||'',
   sk:[r.sku_eh||0,r.sku_hg||0],sp:(r.spend||[]).map(Number),o:(r.origin||[]).map(x=>x||''),rs:r.sourcing_raw||[],c:r.cur,pc:r.scenarios}));
  startApp(D,sb);
 }
 async function check(){const {data}=await sb.auth.getSession();const s=data.session;
  if(!s){show('login');return}
  if(await allowed()){open(s);return}
  // signed in but code not (or no longer) valid: ask for the code again, keep the name
  show('login');$('name').value=who(s.user);$('loginMsg').textContent='Please enter the access code.';}
 $('logout').onclick=async()=>{try{await sb.auth.signOut()}catch(e){}location.replace(location.pathname)};
 $('loginForm').onsubmit=async e=>{e.preventDefault();const name=$('name').value.trim(),code=$('code').value.trim();if(!name||!code)return;
  $('signin').disabled=true;$('loginMsg').textContent='Checking…';
  try{
   let {data}=await sb.auth.getSession();
   if(!data.session){const r=await sb.auth.signInAnonymously({options:{data:{name}}});if(r.error)throw r.error}
   else if(data.session.user.is_anonymous){await sb.auth.updateUser({data:{name}})}
   const {data:ok,error}=await sb.rpc('join_platform',{code});if(error)throw error;
   $('code').value='';
   if(ok){$('loginMsg').textContent='';const s=(await sb.auth.getSession()).data.session;open(s)}
   else $('loginMsg').textContent='Wrong access code. Please check it and try again.';
  }catch(err){$('loginMsg').textContent='Sign-in failed: '+(err.message||err)}
  $('signin').disabled=false};
 $('admForm').onsubmit=async e=>{e.preventDefault();$('loginMsg').textContent='Signing in…';
  const {error}=await sb.auth.signInWithPassword({email:$('aemail').value.trim(),password:$('apass').value});$('apass').value='';
  if(error){$('loginMsg').textContent='Sign-in failed: '+error.message;return}
  if(await allowed())open((await sb.auth.getSession()).data.session);else{$('loginMsg').textContent='This e-mail is not an administrator of the platform.';await sb.auth.signOut()}};
 check();
})();

/* ---------- top horizontal scrollbar for the scenario tables ---------- */
(function(){
 document.querySelectorAll('#v-management .tw, #v-country .tw').forEach(tw=>{
  const bar=document.createElement('div');bar.className='topscroll';bar.setAttribute('aria-hidden','true');bar.innerHTML='<div></div>';tw.before(bar);
  bar.addEventListener('scroll',()=>{if(tw.scrollLeft!==bar.scrollLeft)tw.scrollLeft=bar.scrollLeft});
  tw.addEventListener('scroll',()=>{if(bar.scrollLeft!==tw.scrollLeft)bar.scrollLeft=tw.scrollLeft});
  const fit=()=>{const t=tw.querySelector('table'),w=t?t.scrollWidth:0;bar.firstChild.style.width=w+'px';bar.classList.toggle('off',!w||w<=tw.clientWidth+1)};
  new ResizeObserver(fit).observe(tw);new MutationObserver(fit).observe(tw,{childList:true,subtree:true});fit();
 });
})();
