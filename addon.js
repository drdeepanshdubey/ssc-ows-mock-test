/* Add-on for OWS and Synonyms CBT pages: backend save (Supabase), attempt history,
   detailed review, wrong-answer mocks, practice mode. Loaded after the page script. */
(function(){'use strict';
const KIND=typeof SY!=='undefined'?'syn':'ows';
const API='https://ibqupiuxjmidqzexbmjr.supabase.co/rest/v1',KEY='sb_publishable_LpuOeSy5v4EzB5KAAoMtmA__6ZFPGa3';
const ls={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}}};
const rid=()=>Array.from(crypto.getRandomValues(new Uint8Array(20)),b=>b.toString(16).padStart(2,'0')).join('');
let OWNER=ls.get('ssc_owner');const FRESH=!OWNER&&!(document.cookie.match(/ssc_owner=/));
const ck=()=>{const m=document.cookie.match(/(?:^|; )ssc_owner=([0-9a-f]{40})/);return m&&m[1]};
if(!OWNER||OWNER.length<16)OWNER=ck();
if(!OWNER||OWNER.length<16)OWNER=rid();
ls.set('ssc_owner',OWNER);
const mirror=()=>{try{document.cookie='ssc_owner='+OWNER+'; max-age=31536000; path=/; SameSite=Lax'}catch(e){}
 try{const q=indexedDB.open('ssc',1);q.onupgradeneeded=()=>q.result.createObjectStore('k');q.onsuccess=()=>{try{q.result.transaction('k','readwrite').objectStore('k').put(OWNER,'owner')}catch(e){}}}catch(e){}};
if(!FRESH)mirror();
try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}
if(FRESH){let done=0;const fin=v=>{if(done)return;done=1;if(/^[0-9a-f]{40}$/.test(v||'')&&v!==OWNER){OWNER=v;ls.set('ssc_owner',v);mirror();try{home()}catch(e){}}else mirror()};
 try{const q=indexedDB.open('ssc',1);q.onupgradeneeded=()=>q.result.createObjectStore('k');q.onerror=()=>fin();q.onsuccess=()=>{try{const g=q.result.transaction('k').objectStore('k').get('owner');g.onsuccess=()=>fin(g.result);g.onerror=()=>fin()}catch(e){fin()}}}catch(e){fin()}}
if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
let SYNC='';
try{if(localStorage.getItem('ssc_scheme')!=='3-1'){['owsf_best','synf_best'].forEach(k=>localStorage.removeItem(k));localStorage.setItem('ssc_scheme','3-1')}}catch(e){}
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const nm=()=>ls.get('ssc_name')||'Candidate';
async function api(path,o={}){
 const r=await fetch(API+path,{method:o.method||'GET',headers:Object.assign({apikey:KEY,'x-owner-key':OWNER,'Content-Type':'application/json'},o.prefer?{Prefer:o.prefer}:{}),body:o.body?JSON.stringify(o.body):undefined});
 if(!r.ok)throw new Error('HTTP '+r.status);const t=await r.text();return t?JSON.parse(t):null}

/* ---------- save queue ---------- */
const pend=()=>{try{return JSON.parse(ls.get('ssc_pending')||'[]')}catch(e){return[]}};
const setPend=a=>ls.set('ssc_pending',JSON.stringify(a));
async function sendOne(p){
 await api('/attempts',{method:'POST',prefer:'resolution=ignore-duplicates,return=minimal',body:p.att});
 await api('/attempt_answers?attempt_id=eq.'+p.att.id,{method:'DELETE'});
 for(let i=0;i<p.ans.length;i+=100)await api('/attempt_answers',{method:'POST',prefer:'return=minimal',body:p.ans.slice(i,i+100)})}
async function flush(){let q=pend();if(!q.length)return;
 for(const p of q.slice()){try{await sendOne(p);setPend(pend().filter(x=>x.att.id!==p.att.id));SYNC='Saved to backend'}catch(e){SYNC='Backend save failed, retry hoga ('+e.message+')';break}}}
const modeOf=n=>/^Wrong/.test(n)?'wrong':/^Practice/.test(n)?'practice':'mock';
const snap=x=>({w:Q[x.w].w,f:x.f,s:x.s,o:x.o,a:x.a,n:x.n.map(j=>Q[j].w)});
function persist(){
 if(T.saved)return;T.saved=true;T.id=T.id||crypto.randomUUID();
 const r=score();
 const att={id:T.id,owner_key:OWNER,kind:KIND,mode:modeOf(T.name),title:T.name,started_at:new Date(T.t0).toISOString(),submitted_at:new Date().toISOString(),duration_sec:T.used||0,total:T.items.length,right_n:r.c,wrong_n:r.x,skipped_n:r.u,score:r.s};
 const ans=T.items.map((x,k)=>{const a=T.ans[k];return{attempt_id:T.id,owner_key:OWNER,qid:x.s+'|'+x.o[x.a],q:snap(x),chosen:a,status:a===null?'skipped':a===x.a?'right':'wrong',time_sec:(T.tq||[])[k]||null}});
 setPend(pend().concat([{att,ans}]));SYNC='Saving…';flush().then(()=>{try{put(KIND=='syn'?'synf_live2':'owsf_live2',T)}catch(e){}})}

/* ---------- time per question ---------- */
function track(){if(!T||T.done)return;const n=Date.now();T.tq=T.tq||[];if(T.lastQ!=null&&T.lastT)T.tq[T.lastQ]=(T.tq[T.lastQ]||0)+Math.round((n-T.lastT)/1000);T.lastQ=T.cur;T.lastT=n}
const s0=submit;
submit=function(){if(T&&!T.done)track();const first=T&&!T.done;s0();if(first)persist()};

/* ---------- detailed answer points ---------- */
const mean=q=>q.d.split(/\.?\s*Synonyms:/)[0];
const srcOf=q=>{const p=q.y.split(' · Note:');return{s:p[0],n:p[1]}};
function pts(s){
 const wi=BY[s.w],q=Q[wi];if(wi==null||!q)return'';
 const P=[],ans=s.o[s.a],oth=s.n.map(w=>BY[w]).filter(j=>j!=null&&j!=wi);
 P.push(`<b>Answer:</b> <span class="ok">${esc(ans)}</span>`);
 if(KIND=='ows'){
  if(s.f==0){P.push(`Diya gaya meaning <i>${esc(s.s)}</i> ka ek hi word hai: <b>${esc(q.w)}</b>.`);
   oth.forEach(j=>P.push(`<b>${esc(Q[j].w)}</b> ka meaning hai "${esc(Q[j].d)}". Ye diye gaye meaning se match nahi karta.`))}
  else if(s.f==1){P.push(`<b>${esc(q.w)}</b> ka meaning: ${esc(q.d)}.`);
   s.o.forEach((o,k)=>{if(k==s.a)return;const j=oth.find(j=>Q[j].d===o);P.push(j!=null?`"${esc(o)}" asal mein <b>${esc(Q[j].w)}</b> ka meaning hai, <b>${esc(q.w)}</b> ka nahi.`:`"${esc(o)}" <b>${esc(q.w)}</b> ka meaning nahi hai.`)})}
  else{P.push(s.f==2?'Sirf wahi jodi sahi hai jisme word aur meaning asli match karte hain.':'Yahan galat jodi dhoondhni thi: jisme word ka meaning asli meaning se alag hai.');
   s.o.forEach((o,k)=>{const m=o.split(' — '),d=m.slice(1).join(' — '),b=BY[m[0]],real=b==null?null:Q[b].d,ok=real===d;
    P.push(`${k==s.a?'<b>(Answer)</b> ':''}<b>${esc(m[0])}</b> — ${esc(d)}: ${ok?'sahi jodi':'galat jodi, asli meaning "'+esc(real||'?')+'"'}.`)})}
 }else{
  const syn=SY[q.w]||[],rev=s.s!==q.w;
  P.push(`<b>${esc(q.w)}</b> ka meaning: ${esc(mean(q))}.`);
  P.push(`<b>${esc(q.w)}</b> ke saare synonyms: ${syn.map(esc).join(', ')}.`);
  P.push(rev?`<b>${esc(s.s)}</b> ka synonym <b>${esc(q.w)}</b> hai, isliye answer wahi hai.`:`<b>${esc(q.w)}</b> aur <b>${esc(ans)}</b> same meaning ke words hain.`);
  s.o.forEach((o,k)=>{if(k==s.a)return;const j=oth.find(j=>Q[j].w==o||(SY[Q[j].w]||[]).includes(o));
   P.push(j!=null?`<b>${esc(o)}</b> ${Q[j].w==o?'khud word hai':'<b>'+esc(Q[j].w)+'</b> ka synonym hai'} ${mean(Q[j])?' (meaning: '+esc(mean(Q[j]))+')':''}. <b>${esc(s.s)}</b> se match nahi.`:`<b>${esc(o)}</b> <b>${esc(s.s)}</b> ka synonym nahi hai.`)})}
 const sr=srcOf(q);P.push(`<span class="m">Category: ${esc(q.c)} · Source: ${esc(sr.s)}${sr.n?' · Note: '+esc(sr.n):''}</span>`);
 return'<ul class="pts">'+P.map(x=>'<li>'+x+'</li>').join('')+'</ul>'}

/* ---------- styles ---------- */
const st=document.createElement('style');st.textContent=`
.rv{margin:10px}.rv .bar2{display:flex;height:14px;border-radius:7px;overflow:hidden;background:#ddd;margin:8px 0}
.rv .bar2 i{display:block;height:100%}.rv .g{background:#2e9e45}.rv .rd{background:#d9452f}.rv .sk{background:#9aa5b1}
.stat{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:8px 0}.stat div{border:1px solid var(--line);border-radius:8px;padding:8px;text-align:center}.stat b{display:block;font-size:1.3rem}
.qc{border:1px solid var(--line);border-radius:10px;padding:12px;margin:10px 0;background:var(--card)}
.qc.right{border-left:6px solid #2e9e45}.qc.wrong{border-left:6px solid #d9452f}.qc.skipped{border-left:6px solid #9aa5b1}
.op{padding:7px 9px;border:1px solid var(--line);border-radius:6px;margin:5px 0}.op.c{background:rgba(46,158,69,.18);border-color:#2e9e45}.op.x{background:rgba(217,69,47,.18);border-color:#d9452f}
.pts{margin:8px 0 0;padding-left:20px}.pts li{margin:5px 0}
table.tb{border-collapse:collapse;width:100%;font-size:.85rem}table.tb td,table.tb th{border:1px solid var(--line);padding:5px;text-align:center}table.tb td:first-child{text-align:left}
.cand{display:flex;align-items:center;gap:10px;padding:6px 12px;background:#eef3f8;border-bottom:1px solid #ccd6e0;color:#111;font-size:.85rem}
.cand .av{width:34px;height:34px;border-radius:50%;background:#2f4f6f;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700}
.cand .sp{flex:1}.cand .m2{color:#52606d;font-size:.78rem}
.pr{margin:10px;padding:10px 12px;border:1px solid #cde3d2;background:#f1faf3;border-radius:6px;color:#111}
.pr .pts{color:#111}
.hs{display:flex;justify-content:space-between;gap:8px;align-items:center;border-bottom:1px solid var(--line);padding:8px 0}
.mtip{font-size:.78rem}
`;document.head.append(st);

/* ---------- review (live result and history) ---------- */
const fmtT=s=>String(s/60|0).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
function review(meta,rows,v,fromHist){
 cbt(false);app.innerHTML='';const r=meta.r,n=meta.total,att=r.c+r.x,acc=att?Math.round(100*r.c/att):0;
 const pc=x=>n?(100*x/n).toFixed(1):0;
 const h=el(`<h1>${esc(meta.title)}: ${r.s} / ${n*3}</h1><div class="m">${meta.at?new Date(meta.at).toLocaleString('en-IN'):''}</div>
 <div class="bar2"><i class="g" style="width:${pc(r.c)}%"></i><i class="rd" style="width:${pc(r.x)}%"></i><i class="sk" style="width:${pc(r.u)}%"></i></div>
 <div class="stat"><div><b class="ok">${r.c}</b>Right</div><div><b class="bad">${r.x}</b>Wrong</div><div><b>${r.u}</b>Skipped</div></div>
 <div class="m">Accuracy ${acc}% (attempted mein) · Attempted ${att}/${n} · Time ${fmtT(meta.dur||0)}${n?' · Avg '+Math.round((meta.dur||0)/n)+' sec/Q':''} · Negative marks: −${(r.x).toFixed(1)}</div>`,'card rv');
 app.append(h);
 /* category analysis */
 const cats={};rows.forEach(w=>{const c=(Q[BY[w.snap.w]]||{}).c||'-';(cats[c]=cats[c]||{r:0,x:0,s:0});cats[c][w.status=='right'?'r':w.status=='wrong'?'x':'s']++});
 const ck=Object.keys(cats);if(ck.length>1){app.append(el(`<h2>Category-wise</h2><div style="overflow-x:auto"><table class="tb"><tr><th>Category</th><th>Right</th><th>Wrong</th><th>Skipped</th></tr>${ck.map(k=>`<tr><td>${esc(k)}</td><td>${cats[k].r}</td><td>${cats[k].x}</td><td>${cats[k].s}</td></tr>`).join('')}</table></div>`,'card rv'))}
 const slow=rows.map((w,i)=>[i+1,w.t||0]).filter(a=>a[1]>0).sort((a,b)=>b[1]-a[1]).slice(0,3);
 if(slow.length)app.append(el(`<div class="m">Sabse zyada time: ${slow.map(a=>'Q'+a[0]+' ('+a[1]+'s)').join(', ')}</div>`,'rv'));
 /* actions */
 const bad=rows.filter(w=>w.status!='right'),wr=rows.filter(w=>w.status=='wrong');
 const f=el('','row rv');
 [['all','All'],['right','Right'],['wrong','Wrong'],['skipped','Skipped']].forEach(([k,t])=>f.append(btn(t+(k=='all'?'':' ('+rows.filter(w=>w.status==k).length+')'),()=>review(meta,rows,k,fromHist),v==k?'sv':'')));app.append(f);
 const a=el('','row rv');
 if(wr.length||bad.length)a.append(btn('Is attempt ke wrong + skipped se mock ('+bad.length+')',()=>startSnaps('Wrong Mock (is attempt)',bad.map(w=>w.snap)),'sv'));
 a.append(btn('Mere saare wrong se mock',wrongMock),btn(fromHist?'History':'Home',fromHist?history:home));app.append(a);
 rows.forEach((w,k)=>{if(v!='all'&&w.status!=v)return;const s=w.snap,q=Q[BY[s.w]]||{c:''};
  const opts=s.o.map((o,i)=>`<div class="op${i==s.a?' c':i==w.chosen?' x':''}">(${'ABCD'[i]}) ${esc(o)}${i==s.a?' ✓':''}${i==w.chosen&&i!=s.a?' ✗ aapka answer':''}${i==w.chosen&&i==s.a?' (aapka answer)':''}</div>`).join('');
  app.append(el(`<div class="m">Q${k+1} · ${esc(q.c)} · <b class="${w.status=='right'?'ok':w.status=='wrong'?'bad':''}">${w.status.toUpperCase()}</b>${w.t?' · '+w.t+'s':''}</div><p style="margin:6px 0"><b>${esc(s.f==0&&KIND=='ows'?'Select the one word for: ':'')}${esc(s.s)}</b></p>${opts}<details open><summary class="m">Answer in points</summary>${pts(s)}</details>`,'qc '+w.status+' rv'))});
 scrollTo(0,0)}
result=function(v){const r=score();
 const rows=T.items.map((x,k)=>{const a=T.ans[k];return{snap:snap(x),chosen:a,status:a===null?'skipped':a===x.a?'right':'wrong',t:(T.tq||[])[k]||0}});
 review({title:T.name,r,total:T.items.length,dur:T.used||0,at:T.t0},rows,typeof v=='string'&&v!='skip'?v:'all',false)};

/* ---------- history ---------- */
async function history(){cbt(false);app.innerHTML='';const c=el('<h2>My attempts</h2><div class="m">Loading…</div>','card rv');app.append(c);
 try{const a=await api(`/attempts?select=*&kind=eq.${KIND}&order=started_at.desc&limit=100`);c.innerHTML='<h2>My attempts</h2>';
  if(!a.length)c.append(el('<div class="m">Abhi koi attempt nahi. Test submit karoge to yahan dikhega.</div>'));
  a.forEach(t=>{const d=el(`<div><b>${esc(t.title)}</b><div class="m">${new Date(t.started_at).toLocaleString('en-IN')} · ${esc(t.mode)}<br><span class="ok">${t.right_n} R</span> · <span class="bad">${t.wrong_n} W</span> · ${t.skipped_n} S · Score ${t.score}/${t.total*3}</div></div>`,'hs'),b=el('','row');
   b.append(btn('Review',()=>openAttempt(t),'sv'),btn('Delete',async()=>{if(!confirm('Ye attempt delete karein?'))return;try{await api('/attempts?id=eq.'+t.id,{method:'DELETE'});history()}catch(e){alert('Delete fail: '+e.message)}}));d.append(b);c.append(d)});
 }catch(e){c.innerHTML='<h2>My attempts</h2><div class="bad">Backend se load nahi hua ('+esc(e.message)+')</div>'}
 c.append(btn('Home',home));scrollTo(0,0)}
async function openAttempt(t){app.innerHTML='<div class="card rv">Loading…</div>';
 try{const a=await api(`/attempt_answers?attempt_id=eq.${t.id}&select=q,chosen,status,time_sec&order=id.asc&limit=500`);
  review({title:t.title,r:{c:t.right_n,x:t.wrong_n,u:t.skipped_n,s:t.score},total:t.total,dur:t.duration_sec,at:t.started_at},a.map(x=>({snap:x.q,chosen:x.chosen,status:x.status,t:x.time_sec||0})),'all',true)}
 catch(e){app.innerHTML='<div class="card rv bad">Load fail: '+esc(e.message)+'</div>'}}

/* ---------- mocks from wrong answers ---------- */
function toItem(s){const wi=BY[s.w];if(wi==null)return null;const n=s.n.map(w=>BY[w]);if(n.some(x=>x==null))return null;
 const order=shuf(s.o.map((_,i)=>i));return{w:wi,f:s.f,s:s.s,o:order.map(i=>s.o[i]),a:order.indexOf(s.a),n}}
function startSnaps(title,snaps,practice){const it=shuf(snaps).map(toItem).filter(Boolean).slice(0,25);
 if(!it.length){alert('Is mock ke liye question nahi mile.');return}
 begin(title,it,null,null,it.length*(practice?90:36))}
async function wrongBank(skip){let all=[],off=0;
 for(;;){const p=await api(`/attempt_answers?select=id,qid,q,status,attempts!inner(kind)&attempts.kind=eq.${KIND}&order=id.asc&limit=1000&offset=${off}`);all=all.concat(p);if(p.length<1000||off>=19000)break;off+=1000}
 const m=new Map();all.forEach(r=>{const c=m.get(r.qid)||{n:0,last:null,q:r.q};if(r.status=='wrong')c.n++;c.last=r.status;c.q=r.q;m.set(r.qid,c)});
 return[...m.values()].filter(c=>c.last=='wrong'||(skip&&c.last=='skipped')).sort((a,b)=>b.n-a.n)}
async function wrongMock(skip,practice){app.innerHTML='<div class="card rv">Aapke wrong questions la raha hoon…</div>';
 try{await flush();const b=await wrongBank(skip);
  if(!b.length){app.innerHTML='';const c=el('<h2>Koi wrong question nahi</h2><div class="m">Pehle koi test do. Jo question abhi sahi kar chuke ho wo list se hat jate hain.</div>','card rv');c.append(btn('Home',home));app.append(c);return}
  const chunks=[];for(let i=0;i<b.length;i+=25)chunks.push(b.slice(i,i+25));
  if(chunks.length==1){startSnaps(practice?'Practice (wrongs)':'Wrong Mock 1',chunks[0].map(x=>x.q),practice);return}
  app.innerHTML='';const c=el(`<h2>${b.length} wrong questions</h2><div class="m">25-25 ke mock. Pehle mock mein sabse zyada baar galat hue questions hain.</div>`,'card rv'),g=el('','grid');
  chunks.slice(0,40).forEach((ch,i)=>g.append(btn((practice?'Practice ':'Wrong Mock ')+(i+1),()=>startSnaps((practice?'Practice (wrongs) ':'Wrong Mock ')+(i+1),ch.map(x=>x.q),practice),'sv')));
  c.append(g,btn('Home',home));app.append(c)}
 catch(e){app.innerHTML='';const c=el('<h2>Backend se load nahi hua</h2><div class="bad">'+esc(e.message)+'</div>','card rv');c.append(btn('Home',home));app.append(c)}}

/* ---------- practice mode: instant answer in points ---------- */
const d0=draw;
draw=function(){track();d0();enhance()};
function enhance(){
 if(!T)return;const hd=app.querySelector('.hd');
 if(hd&&!app.querySelector('.cand')){hd.insertAdjacentHTML('afterend',`<div class="cand"><span class="av">${esc(nm()[0]||'C').toUpperCase()}</span><span><b>${esc(nm())}</b><br><span class="m2">Candidate</span></span><span class="sp"></span><span class="m2">English Language · MCQ</span></div>`)}
 if(!T.practice)return;const i=T.cur,x=T.items[i],bar=app.querySelector('.bar');if(!bar)return;
 bar.insertBefore(btn('Check Answer',()=>{if(T.tmp!=null){T.ans[i]=T.tmp}T.rv=T.rv||[];T.rv[i]=true;draw()},'sv'),bar.firstChild);
 if(T.rv&&T.rv[i]){const a=T.ans[i],ok=a===x.a;app.insertBefore(el(`<b class="${a==null?'':ok?'ok':'bad'}">${a==null?'Aapne option select nahi kiya':ok?'Sahi jawab':'Galat jawab'}</b>${pts(snap(x))}`,'pr'),bar);const pe=app.querySelector('.pr');if(pe)setTimeout(()=>pe.scrollIntoView({block:'center'}),50)}}
const rb=run;
run=function(){if(T&&!T.done&&T.practice==null)T.practice=/^Practice/.test(T.name);rb()};

/* ---------- home extras ---------- */
const h0=home;
home=function(){h0();
 const c=el('<h2>Practice aur analysis</h2><div class="m">Har attempt backend mein save hota hai: right, wrong, skipped.</div>','card'),r=el('','row');
 r.append(btn('My attempts',history,'sv'),btn('Mere wrong se mock',()=>wrongMock(false,false),'sv'),btn('Wrong + skipped se mock',()=>wrongMock(true,false)));c.append(r);
 const p=el('<h2>Question Practice</h2><div class="m">Har question ke baad Check Answer: jawab + detailed points turant.</div>','card'),pr=el('','row');
 pr.append(btn('Practice 25 random',()=>{const it=KIND=='syn'?shuf(PAIRS).slice(0,25).map(mk):shuf(ALL).slice(0,25).map(hardq);begin('Practice 25 random',it,null,null,25*90)},'sv'),btn('Practice mere wrong par',()=>wrongMock(true,true)));p.append(pr);
 const s=el(`<h2>Sync aur naam</h2><div class="m">${esc(SYNC||'Backend ready')}. Kisi aur device par yahi data dekhne ke liye sync code wahan daalo. Code kisi ko mat dena.</div>`,'card'),sr=el('','row');
 const ni=document.createElement('input');ni.value=ls.get('ssc_name')||'';ni.placeholder='Candidate name';ni.style.cssText='font:inherit;padding:8px;border:1px solid #b8c4d0;border-radius:3px;width:150px';ni.onchange=()=>ls.set('ssc_name',ni.value.trim().slice(0,30));
 sr.append(ni,btn('Copy sync code',()=>{try{navigator.clipboard.writeText(OWNER);alert('Code copy ho gaya.')}catch(e){prompt('Sync code:',OWNER)}}),btn('Code daalo',()=>{const v=(prompt('Doosre device ka sync code:')||'').trim();if(/^[0-9a-f]{40}$/.test(v)){OWNER=v;ls.set('ssc_owner',v);alert('Sync code set ho gaya.');home()}else if(v)alert('Code galat hai.')}));s.append(sr);
 app.append(c,p,s)};
flush().then(()=>{});
home();
})();
