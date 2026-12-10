/* NetPulse – Wi-Fi speed test & analyzer. Vanilla JS, no build step. */
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const CF='https://speed.cloudflare.com';
let unit='Mbps',last=null,running=false,disp=0,target=0,peak=0,samples=[];

/* ---------- Tabs & theme ---------- */
$$('#nav button').forEach(b=>b.onclick=()=>{$$('#nav button,.tab').forEach(e=>e.classList.remove('on'));b.classList.add('on');$('#'+b.dataset.tab).classList.add('on');
  if(b.dataset.tab==='info')loadInfo();if(b.dataset.tab==='hist')renderHist();});
const root=document.documentElement;try{root.dataset.theme=localStorage.getItem('np-theme')||'dark'}catch{}
$('#theme').onclick=()=>{root.dataset.theme=root.dataset.theme==='dark'?'light':'dark';try{localStorage.setItem('np-theme',root.dataset.theme)}catch{}};
$$('#units button').forEach(b=>b.onclick=()=>{$$('#units button').forEach(x=>x.classList.remove('on'));b.classList.add('on');unit=b.dataset.u;$('#unit').textContent=unit;showResults();});
const conv=m=>unit==='MB/s'?m/8:unit==='Kbps'?m*1000:m;
const fmt=m=>m==null?'–':(v=>v>=100?v.toFixed(0):v.toFixed(1))(conv(m));

/* ---------- Gauge (SVG, driven by requestAnimationFrame easing) ---------- */
const scale=m=>Math.min(1,Math.log10(1+m)/Math.log10(1001)); // log scale: 0–1000 Mbps
function frame(){
  disp+=(target-disp)*0.12;
  const f=scale(disp);
  $('#needle').style.transform=`rotate(${-135+f*270}deg)`;
  $('#arc').style.strokeDasharray=`${f*100} 100`;
  $('#val').textContent=fmt(disp);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/* ---------- Sparkline ---------- */
function spark(){
  const c=$('#spark'),w=c.width=c.clientWidth*devicePixelRatio,h=c.height=70*devicePixelRatio,x=c.getContext('2d');
  x.clearRect(0,0,w,h);if(samples.length<2)return;
  const mx=Math.max(...samples,1),pts=samples.map((v,i)=>[i/(samples.length-1)*w,h-(v/mx)*h*.85-4]);
  const g=x.createLinearGradient(0,0,0,h);g.addColorStop(0,'rgba(0,245,212,.45)');g.addColorStop(1,'rgba(123,44,191,0)');
  x.beginPath();pts.forEach(([a,b],i)=>i?x.lineTo(a,b):x.moveTo(a,b));x.strokeStyle='#00F5D4';x.lineWidth=2*devicePixelRatio;x.stroke();
  x.lineTo(w,h);x.lineTo(0,h);x.fillStyle=g;x.fill();
}
const live=m=>{target=m;if(m>peak){peak=m;$('#peak').textContent=fmt(peak)}samples.push(m);if(samples.length>120)samples.shift();spark();};

/* ---------- Measurements ---------- */
const timeout=ms=>{const a=new AbortController();setTimeout(()=>a.abort(),ms);return a.signal;};
async function ping(url,n=10){
  const t=[];let lost=0;
  for(let i=0;i<n;i++){
    const s=performance.now();
    try{await fetch(url+(url.includes('?')?'&':'?')+'r='+Math.random(),{mode:'no-cors',cache:'no-store',signal:timeout(3000)});t.push(performance.now()-s);}
    catch{lost++}
    await new Promise(r=>setTimeout(r,80));
  }
  const avg=t.reduce((a,b)=>a+b,0)/(t.length||1);
  const jit=t.length>1?t.slice(1).reduce((a,v,i)=>a+Math.abs(v-t[i]),0)/(t.length-1):0;
  return{min:Math.min(...t),max:Math.max(...t),avg,jit,lost,loss:lost/n*100,n:t.length};
}
// Download: parallel streamed fetches of growing size; throughput sampled every 150ms.
async function download(ms=8000){
  let bytes=0,t0=performance.now(),end=t0+ms,lastT=t0,lastB=0;const ac=new AbortController();
  const worker=async()=>{
    while(performance.now()<end){
      try{const r=await fetch(`${CF}/__down?bytes=25000000&r=${Math.random()}`,{cache:'no-store',signal:ac.signal});
        const rd=r.body.getReader();
        while(true){const{done,value}=await rd.read();if(done)break;bytes+=value.length;const n=performance.now();
          if(n-lastT>150){live((bytes-lastB)*8/1e6/((n-lastT)/1000));lastT=n;lastB=bytes;}
          if(n>end){ac.abort();return;}}
      }catch{return}
    }
  };
  await Promise.all([worker(),worker(),worker(),worker()]);
  return bytes*8/1e6/((performance.now()-t0)/1000);
}
// Upload: sequential POSTs of a random blob; speed measured from XHR upload progress.
function upload(ms=6000){
  return new Promise(res=>{
    const blob=new Blob([crypto.getRandomValues(new Uint8Array(65536)).buffer.slice(0)].concat(Array(79).fill(new Uint8Array(65536))));
    const t0=performance.now();let total=0,done=false;
    const finish=()=>{if(done)return;done=true;res(total*8/1e6/((performance.now()-t0)/1000)||0)};
    const send=()=>{
      if(performance.now()-t0>ms)return finish();
      const x=new XMLHttpRequest(),s=performance.now();let prev=0;
      x.open('POST',`${CF}/__up?r=${Math.random()}`);
      x.upload.onprogress=e=>{total+=e.loaded-prev;prev=e.loaded;const dt=(performance.now()-t0)/1000;live(total*8/1e6/dt);};
      x.onload=send;x.onerror=()=>finish();x.send(blob);
    };send();send();setTimeout(finish,ms+2500);
  });
}

/* ---------- Test runner ---------- */
function setPhase(t){$('#phase').textContent=t}
function showResults(){if(!last)return;$('#rDl').textContent=fmt(last.dl);$('#rUl').textContent=fmt(last.ul);$('#rPing').textContent=last.ping?.toFixed(0)??'–';$('#rJit').textContent=last.jitter?.toFixed(1)??'–';}
$('#go').onclick=async()=>{
  if(running)return;running=true;$('#go').classList.add('run');$('#go').textContent='…';
  peak=0;samples=[];$('#peak').textContent='0';last={};
  try{
    if(!navigator.onLine)throw new Error('offline');
    setPhase('Ping');target=0;const p=await ping(`${CF}/__down?bytes=0`,10);last.ping=p.avg;last.jitter=p.jit;
    setPhase('Download');samples=[];last.dl=await download();target=last.dl;
    setPhase('Upload');samples=[];peak=0;last.ul=await upload();target=last.ul;
    setPhase('Done');last.isp=(await getIP()).isp||'Unknown';
    last.ts=Date.now();saveHist(last);scoreCard(last);
  }catch(e){setPhase(navigator.onLine?'Test failed – check connection':'Offline');}
  showResults();running=false;$('#go').classList.remove('run');$('#go').textContent='GO';
};

/* ---------- Network info ---------- */
let ipCache=null;
async function getIP(){
  if(ipCache)return ipCache;
  try{const r=await(await fetch('https://ipapi.co/json/',{signal:timeout(5000)})).json();if(r.error)throw 0;
    return ipCache={ip:r.ip,isp:r.org,asn:r.asn,city:`${r.city||''}, ${r.country_name||''}`};}catch{}
  try{const r=await(await fetch('https://api.ipify.org?format=json',{signal:timeout(5000)})).json();return ipCache={ip:r.ip};}catch{}
  return{};
}
function localIP(){
  return new Promise(res=>{
    try{const pc=new RTCPeerConnection({iceServers:[]});pc.createDataChannel('x');
      pc.onicecandidate=e=>{if(!e.candidate)return;const m=e.candidate.candidate.match(/([0-9]{1,3}(\.[0-9]{1,3}){3})/);
        if(m){res(m[1]);pc.close();}else if(/\.local/.test(e.candidate.candidate)){res('Hidden (mDNS)');pc.close();}};
      pc.createOffer().then(o=>pc.setLocalDescription(o));setTimeout(()=>res('Not available'),2500);
    }catch{res('Unsupported')}
  });
}
const row=(k,v)=>`<dt>${k}</dt><dd>${v??'n/a'}</dd>`;
async function loadInfo(){
  const c=navigator.connection||{};
  $('#infoList').innerHTML=row('Status','Loading…');
  const [ip,loc]=await Promise.all([getIP(),localIP()]);
  const t0=performance.now();let dns='n/a';
  try{await fetch('https://dns.google/resolve?name=example.com&r='+Math.random(),{cache:'no-store',signal:timeout(4000)});dns=Math.round(performance.now()-t0)+' ms';}catch{}
  $('#infoList').innerHTML=row('Connection type',c.type||'Not exposed by browser')+row('Effective type',c.effectiveType?.toUpperCase())
    +row('Downlink (est.)',c.downlink?c.downlink+' Mbps':null)+row('RTT (est.)',c.rtt!=null?c.rtt+' ms':null)+row('Data saver',c.saveData?'On':'Off')
    +row('Public IP',ip.ip)+row('ISP',ip.isp)+row('ASN',ip.asn)+row('Location',ip.city)+row('Local IP',loc)+row('DNS latency',dns);
  const leak=loc&&/^\d/.test(loc)&&!/^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(loc);
  $('#secList').innerHTML=row('HTTPS',location.protocol==='https:'?'<span class=good>Secure</span>':'<span class=bad>Not secure</span>')
    +row('Online',navigator.onLine?'<span class=good>Yes</span>':'<span class=bad>No</span>')
    +row('WebRTC leak',leak?'<span class=bad>Public IP exposed</span>':'<span class=good>No public IP leaked</span>');
}
$('#refresh').onclick=()=>{ipCache=null;loadInfo();};
addEventListener('online',loadInfo);addEventListener('offline',()=>{$('#secList').innerHTML=row('Online','<span class=bad>No</span>')});

/* ---------- Tools: ping monitor, scores, QR ---------- */
let pingTimer=null;
$('#target').onchange=e=>$('#custom').hidden=e.target.value!=='custom';
$('#pingBtn').onclick=()=>{
  if(pingTimer){clearInterval(pingTimer);pingTimer=null;$('#pingBtn').textContent='Start';return;}
  let url=$('#target').value;if(url==='custom')url=$('#custom').value.trim();if(!/^https?:\/\//.test(url))return alert('Enter a full URL starting with https://');
  const t=[];let sent=0,lost=0;$('#pingBtn').textContent='Stop';
  pingTimer=setInterval(async()=>{sent++;const s=performance.now();
    try{await fetch(url+(url.includes('?')?'&':'?')+'r='+Math.random(),{mode:'no-cors',cache:'no-store',signal:timeout(3000)});const d=performance.now()-s;t.push(d);$('#pLast').textContent=d.toFixed(0)+' ms';}
    catch{lost++;$('#pLast').textContent='timeout'}
    if(t.length)$('#pMma').textContent=`${Math.min(...t).toFixed(0)} / ${(t.reduce((a,b)=>a+b)/t.length).toFixed(0)} / ${Math.max(...t).toFixed(0)} ms`;
    $('#pLoss').textContent=(lost/sent*100).toFixed(0)+'%';},1000);
};
function rate(ok,good,fair){return ok?'Excellent':good?'Good':fair?'Fair':'Poor'}
function scoreCard(r){
  if(!r||r.dl==null)return;
  const s={'4K streaming':rate(r.dl>=50,r.dl>=25,r.dl>=15),'Online gaming':rate(r.ping<30&&r.jitter<8,r.ping<60&&r.jitter<15,r.ping<100),
    'Video calls':rate(r.dl>=10&&r.ul>=5&&r.ping<80,r.dl>=5&&r.ul>=2.5,r.dl>=2&&r.ul>=1)};
  $('#scores').innerHTML=Object.entries(s).map(([k,v])=>row(k,`<span class="${v==='Poor'?'bad':'good'}">${v}</span>`)).join('');
}
$('#qrBtn').onclick=()=>{
  const e=s=>s.replace(/([\\;,:"])/g,'\\$1'),ssid=$('#ssid').value;if(!ssid)return;
  const enc=$('#enc').value,txt=`WIFI:T:${enc};S:${e(ssid)};P:${e($('#pass').value)};;`;
  $('#qr').innerHTML='';
  if(window.QRCode)new QRCode($('#qr'),{text:txt,width:200,height:200});else $('#qr').textContent='QR library failed to load (offline?).';
};

/* ---------- History & export ---------- */
const KEY='np-history';
const load=()=>{try{return JSON.parse(localStorage.getItem(KEY))||[]}catch{return[]}};
const saveHist=r=>{try{localStorage.setItem(KEY,JSON.stringify([r,...load()].slice(0,200)))}catch{}};
function renderHist(){
  const h=load();$('#histList').innerHTML=h.length?h.map(r=>`<div class="hi"><span>${new Date(r.ts).toLocaleString()}<br><small>${r.isp||''}</small></span><span>↓${r.dl.toFixed(1)} ↑${r.ul.toFixed(1)}<br><small>${r.ping.toFixed(0)}ms · ${r.jitter.toFixed(1)}ms</small></span></div>`).join(''):'<small>No tests yet. Run one from the Speed tab.</small>';
  if(h.length>1){const avg=h.reduce((a,r)=>a+r.dl,0)/h.length,d=h[0].dl-avg;$('#cmp').innerHTML=`Latest download is <b class="${d>=0?'good':'bad'}">${Math.abs(d).toFixed(1)} Mbps ${d>=0?'above':'below'}</b> your average (${avg.toFixed(1)}).`;}else $('#cmp').textContent='';
}
function dl(name,type,data){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;a.click();}
$('#expJ').onclick=()=>dl('netpulse.json','application/json',JSON.stringify(load(),null,2));
$('#expC').onclick=()=>dl('netpulse.csv','text/csv',['date,isp,download_mbps,upload_mbps,ping_ms,jitter_ms',...load().map(r=>[new Date(r.ts).toISOString(),`"${r.isp||''}"`,r.dl.toFixed(2),r.ul.toFixed(2),r.ping.toFixed(1),r.jitter.toFixed(1)].join(','))].join('\n'));
$('#clr').onclick=()=>{if(confirm('Delete all saved results?')){try{localStorage.removeItem(KEY)}catch{}renderHist();}};

if('serviceWorker'in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
