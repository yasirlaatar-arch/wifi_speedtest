/* =====================================================================
   NetPulse Pro Suite — إضافة مستقلة. حمّلها بعد app.js.
   لا تعدّل ملفاتك الحالية؛ تضيف بطاقات داخل تبويبي Tools و History فقط.
   تعتمد على: #tools, #hist, #go, #rPing, #rJit، ومفتاح السجل np-history.
   ===================================================================== */
(() => {
'use strict';
if (window.__npPro) return; window.__npPro = true;

const $ = s => document.querySelector(s);
const KEY = 'np-history', CF = 'https://speed.cloudflare.com';
const PING_URL = 'https://cp.cloudflare.com/generate_204';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const f1 = n => (n == null || isNaN(n)) ? '–' : (n >= 100 ? n.toFixed(0) : n.toFixed(1));
const hist = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
const el = h => { const d = document.createElement('div'); d.innerHTML = h.trim(); return d.firstChild; };
let busy = false, gameRes = null, bloatRes = null;

/* ---------- أنماط الإضافة (تستعمل متغيرات الثيم الحالية) ---------- */
document.head.appendChild(Object.assign(document.createElement('style'), { textContent: `
.npc{direction:rtl;text-align:right}
.npc .btn{margin:8px 0 0 8px}
.npc input,.npc select{direction:ltr;text-align:left}
.npc .row{flex-wrap:wrap;align-items:center}
.npg{display:grid;grid-template-columns:repeat(auto-fit,minmax(88px,1fr));gap:8px;margin:10px 0}
.npg div{background:var(--card);border:1px solid var(--bd);border-radius:12px;padding:8px;text-align:center}
.npg b{display:block;font-size:18px;direction:ltr}.npg small{font-size:11px}
.npb{display:inline-block;padding:4px 14px;border-radius:20px;font-weight:700;border:1px solid currentColor}
.npb.g{color:var(--c)}.npb.y{color:#ffb703}.npb.r{color:#ff5c7a}
.npc ul{margin:6px 0;padding-inline-start:20px;line-height:1.7}
.npc canvas{width:100%;max-width:420px;border-radius:12px;display:block;margin-top:10px}
.npt{width:100%;border-collapse:collapse;font-size:13px}
.npt td,.npt th{padding:6px 4px;border-bottom:1px solid var(--bd);text-align:center}.npt th{color:var(--mu);font-weight:400}
.up{color:var(--c)}.dn{color:#ff5c7a}.eq{color:var(--mu)}
#npToast{position:fixed;top:calc(12px + env(safe-area-inset-top,0px));left:50%;transform:translate(-50%,-160%);transition:transform .25s;background:var(--bg);color:var(--tx);border:1px solid var(--c);padding:10px 16px;border-radius:12px;z-index:50;max-width:90vw;direction:rtl}
#npToast.show{transform:translate(-50%,0)}#npToast.bad{border-color:#ff5c7a}
@media(prefers-reduced-motion:reduce){#npToast{transition:none}}` }));

/* ---------- تنبيه بصري (Toast) ---------- */
function toast(msg, bad) {
  let t = $('#npToast');
  if (!t) { t = el('<div id="npToast" role="status" aria-live="polite"></div>'); document.body.appendChild(t); }
  t.textContent = msg; t.className = 'show' + (bad ? ' bad' : '');
  clearTimeout(t._t); t._t = setTimeout(() => t.className = '', 4500);
}
const addCard = (host, id, html) => { const h = $(host); if (h) h.appendChild(el(`<div class="card npc" id="${id}">${html}</div>`)); };
const canRun = () => !busy && !$('#go').classList.contains('run');

/* ---------- أدوات القياس ---------- */
async function pingOnce(url = PING_URL, to = 3000) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), to), s = performance.now();
  try { await fetch(url + '?r=' + Math.random(), { mode: 'no-cors', cache: 'no-store', signal: ac.signal }); return performance.now() - s; }
  catch { return null; } finally { clearTimeout(t); }
}
function stats(a) {
  const v = a.filter(x => x != null), n = a.length;
  if (!v.length) return { n, ok: 0, loss: 100 };
  const sorted = [...v].sort((x, y) => x - y);
  return {
    n, ok: v.length, min: sorted[0], max: sorted[sorted.length - 1],
    avg: v.reduce((x, y) => x + y, 0) / v.length,
    jit: v.length > 1 ? v.slice(1).reduce((s, x, i) => s + Math.abs(x - v[i]), 0) / (v.length - 1) : 0,
    loss: (n - v.length) / n * 100
  };
}

/* =====================================================================
   1) محلل وضع الألعاب
   ===================================================================== */
function judgeGame(s) {
  const why = [], tips = []; let lvl = 0;
  if (s.loss >= 2) { lvl = 2; why.push(`فقدان حزم ${s.loss.toFixed(0)}% — يسبب Rubber-banding وانقطاعات`); tips.push('استخدم كابل Ethernet أو اقترب من الراوتر، وتأكد أن لا أحد يحمّل ملفات الآن.'); }
  if (s.avg > 100) { lvl = 2; why.push(`متوسط Ping مرتفع (${s.avg.toFixed(0)} ms)`); tips.push('اختر سيرفر لعبة أقرب جغرافياً وجرّب نطاق 5GHz بدل 2.4GHz.'); }
  if (s.max > 200 || (s.max > s.avg * 3 && s.max > 100)) { lvl = Math.max(lvl, s.max > 300 ? 2 : 1); why.push(`ارتفاعات مفاجئة: Max ${s.max.toFixed(0)} ms مقابل متوسط ${s.avg.toFixed(0)} ms`); tips.push('أوقف التحديثات والمزامنة في الخلفية (Windows، Steam، صور السحابة) ثم أعد تشغيل الراوتر.'); }
  if (s.jit > 15) { lvl = Math.max(lvl, s.jit > 30 ? 2 : 1); why.push(`جيتر مرتفع (${s.jit.toFixed(1)} ms) — الكمون غير ثابت`); tips.push('الجيتر غالباً من تداخل Wi-Fi: غيّر القناة أو انتقل إلى 5GHz أو قلّل الأجهزة المتصلة.'); }
  if (!lvl) { why.push('القيم مستقرة: لا قفزات ولا فقدان حزم ملحوظ'); tips.push('الشبكة جاهزة. تجنّب بدء تحميلات كبيرة أثناء اللعب.'); }
  else tips.push('شغّل اختبار Bufferbloat لمعرفة هل التحميل المتزامن هو سبب اللاغ.');
  return { lvl, verdict: ['ممتاز', 'متذبذب', 'لاغ مرتفع'][lvl], en: ['Excellent', 'Unstable', 'High lag'][lvl], cls: ['g', 'y', 'r'][lvl], why, tips };
}
addCard('#tools', 'npGame', `<h2>🎮 محلل وضع الألعاب</h2>
  <small>20 قياس Ping متتالياً لتحليل الاستقرار (Ping / Jitter / Max / Packet loss).</small><br>
  <button class="btn" id="npGameBtn">ابدأ التحليل</button><div id="npGameOut" aria-live="polite"></div>`);
$('#npGameBtn').onclick = async () => {
  if (!canRun()) return toast('انتظر انتهاء الاختبار الجاري أولاً');
  busy = true; const b = $('#npGameBtn'), out = $('#npGameOut'); b.disabled = true;
  const arr = [];
  for (let i = 0; i < 20; i++) { arr.push(await pingOnce()); out.textContent = `جارٍ القياس… ${i + 1}/20`; await sleep(100); }
  const s = stats(arr);
  if (!s.ok) { out.innerHTML = '<p class="dn">تعذّر الوصول للشبكة. تحقق من الاتصال وأعد المحاولة.</p>'; }
  else {
    const j = judgeGame(s); gameRes = { ...j, max: s.max, loss: s.loss, avg: s.avg, jit: s.jit };
    out.innerHTML = `<p><span class="npb ${j.cls}">${j.verdict}</span></p>
      <div class="npg"><div><small>Ping</small><b>${f1(s.avg)}</b></div><div><small>Min</small><b>${f1(s.min)}</b></div>
      <div><small>Max</small><b class="${s.max > 200 ? 'dn' : ''}">${f1(s.max)}</b></div>
      <div><small>Jitter</small><b class="${s.jit > 15 ? 'dn' : ''}">${f1(s.jit)}</b></div>
      <div><small>Loss</small><b class="${s.loss >= 2 ? 'dn' : ''}">${s.loss.toFixed(0)}%</b></div></div>
      <b>التشخيص</b><ul>${j.why.map(x => `<li>${x}</li>`).join('')}</ul>
      <b>نصائح قبل اللعب</b><ul>${[...new Set(j.tips)].map(x => `<li>${x}</li>`).join('')}</ul>`;
    if (j.lvl) toast(`⚠ ${j.verdict}: Max ${s.max.toFixed(0)} ms، Jitter ${s.jit.toFixed(1)} ms`, true);
    renderShare();
  }
  b.disabled = false; busy = false;
};

/* =====================================================================
   2) اختبار Bufferbloat — Ping وقت الهدوء مقابل Ping أثناء التحميل
   ===================================================================== */
addCard('#tools', 'npBloat', `<h2>🌊 اختبار Bufferbloat</h2>
  <small>يضغط الشبكة بتحميل متوازٍ نحو 9 ثوانٍ ويقيس ارتفاع الـ Ping. سيستهلك بضع عشرات الميغابايت.</small><br>
  <button class="btn" id="npBloatBtn">ابدأ الاختبار</button><div id="npBloatOut" aria-live="polite"></div>`);
$('#npBloatBtn').onclick = async () => {
  if (!canRun()) return toast('انتظر انتهاء الاختبار الجاري أولاً');
  busy = true; const b = $('#npBloatBtn'), out = $('#npBloatOut'); b.disabled = true;
  let loadOn = true; const ac = new AbortController();
  try {
    out.textContent = 'قياس Ping في الوضع الهادئ…';
    const idle = []; for (let i = 0; i < 8; i++) { idle.push(await pingOnce()); await sleep(120); }
    const a = stats(idle); if (!a.ok) throw new Error('offline');
    const worker = async () => {
      while (loadOn) {
        try {
          const r = await fetch(`${CF}/__down?bytes=25000000&r=${Math.random()}`, { cache: 'no-store', signal: ac.signal });
          const rd = r.body.getReader();
          while (loadOn) { const { done } = await rd.read(); if (done) break; }
          rd.cancel().catch(() => {});
        } catch { return; }
      }
    };
    out.textContent = 'ضغط الشبكة بالتحميل وقياس Ping…';
    const w = [worker(), worker(), worker(), worker()]; await sleep(1200); // مهلة تسخين
    const busyP = [], end = performance.now() + 7000;
    while (performance.now() < end) { busyP.push(await pingOnce(PING_URL, 4000)); await sleep(150); }
    loadOn = false; ac.abort(); await Promise.allSettled(w);
    const l = stats(busyP), inc = l.ok ? l.avg - a.avg : null;
    const g = inc == null ? ['F', 'r', 'سيئ'] : inc < 30 ? ['A', 'g', 'ممتاز'] : inc < 60 ? ['B', 'g', 'جيد'] : inc < 150 ? ['C', 'y', 'متوسط'] : inc < 300 ? ['D', 'r', 'ضعيف'] : ['F', 'r', 'سيئ'];
    bloatRes = { grade: g[0], inc, loaded: l.avg };
    const bad = g[1] === 'r' || g[0] === 'C';
    out.innerHTML = `<p><span class="npb ${g[1]}">الدرجة ${g[0]} — ${g[2]}</span></p>
      <div class="npg"><div><small>Ping هادئ</small><b>${f1(a.avg)}</b></div><div><small>Ping تحت الضغط</small><b>${f1(l.avg)}</b></div>
      <div><small>الارتفاع</small><b class="${bad ? 'dn' : ''}">${inc == null ? '–' : '+' + f1(inc)}</b></div>
      <div><small>Max تحت الضغط</small><b>${f1(l.max)}</b></div><div><small>فقدان تحت الضغط</small><b>${(l.loss || 0).toFixed(0)}%</b></div></div>
      <p>${bad ? 'شبكتك تعاني من Bufferbloat: أي تحميل في الشبكة سيسبب لاغاً في الألعاب والمكالمات.' : 'الـ Ping يبقى ثابتاً تقريباً تحت الضغط — لن يؤثر التحميل المتزامن على اللعب كثيراً.'}</p>
      ${bad ? '<b>الحل</b><ul><li>فعّل Smart Queue / SQM / QoS في الراوتر (fq_codel أو CAKE).</li><li>حدّد سرعة التحميل والرفع عند نحو 90% من سرعتك الفعلية.</li><li>إن لم يدعمه الراوتر، حدّد سرعة تحميل التطبيقات الثقيلة يدوياً.</li></ul>' : ''}`;
    if (bad) toast(`⚠ Bufferbloat: ارتفع الـ Ping بمقدار ${f1(inc)} ms تحت الضغط`, true);
    renderShare();
  } catch { out.innerHTML = '<p class="dn">تعذّر إكمال الاختبار. تحقق من الاتصال وأعد المحاولة.</p>'; }
  loadOn = false; ac.abort(); b.disabled = false; busy = false;
};

/* =====================================================================
   3) المقارنة الذكية والاتجاه
   ===================================================================== */
addCard('#hist', 'npTrend', '<h2>📈 الاتجاه والمقارنة</h2><div id="npTrendOut"></div>');
function renderTrend() {
  const out = $('#npTrendOut'); if (!out) return;
  const h = hist();
  if (h.length < 2) { out.innerHTML = '<small>أجرِ اختبارين على الأقل لتظهر المقارنة.</small>'; return; }
  const cur = h[0], prev = h.slice(1, 6), prev1 = h[1];
  const avg = k => prev.reduce((s, r) => s + (r[k] || 0), 0) / prev.length;
  const M = [['Download', 'dl', true, 'Mbps'], ['Upload', 'ul', true, 'Mbps'], ['Ping', 'ping', false, 'ms'], ['Jitter', 'jitter', false, 'ms']];
  let better = 0, worse = 0;
  const rows = M.map(([n, k, hi, u]) => {
    const a = avg(k), pct = a ? (cur[k] - a) / a * 100 : 0;
    const good = hi ? pct > 5 : pct < -5, bad = hi ? pct < -5 : pct > 5;
    if (good) better++; if (bad) worse++;
    return `<tr><td>${n}</td><td><bdi>${f1(cur[k])}</bdi></td><td><bdi>${f1(prev1[k])}</bdi></td><td><bdi>${f1(a)}</bdi></td>
      <td class="${good ? 'up' : bad ? 'dn' : 'eq'}">${good ? '▲ تحسّن' : bad ? '▼ تراجع' : '■ مستقر'} <bdi>${pct > 0 ? '+' : ''}${pct.toFixed(0)}%</bdi></td></tr>`;
  }).join('');
  const msg = better > worse ? 'أداء شبكتك في تحسّن مقارنة بالاختبارات السابقة.' : worse > better ? 'أداء شبكتك في تراجع مقارنة بالاختبارات السابقة.' : 'أداء شبكتك مستقر بشكل عام.';
  const pts = h.slice(0, 10).reverse().map(r => r.dl), mx = Math.max(...pts, 1);
  const line = pts.map((v, i) => `${(i / Math.max(pts.length - 1, 1) * 290 + 5).toFixed(1)},${(45 - v / mx * 40).toFixed(1)}`).join(' ');
  out.innerHTML = `<p class="${better > worse ? 'up' : worse > better ? 'dn' : 'eq'}"><b>${msg}</b></p>
    <table class="npt"><tr><th></th><th>الآن</th><th>السابق</th><th>متوسط آخر 5</th><th>الاتجاه</th></tr>${rows}</table>
    <small>سرعة التحميل لآخر ${pts.length} اختبارات</small>
    <svg viewBox="0 0 300 50" style="width:100%;height:50px"><polyline points="${line}" fill="none" stroke="var(--c)" stroke-width="2" stroke-linejoin="round"/></svg>`;
}

/* =====================================================================
   4) حاسبة الوحدات ووقت التحميل
   ===================================================================== */
addCard('#tools', 'npCalc', `<h2>🧮 حاسبة السرعة والتحميل</h2>
  <div class="row"><input id="npV" type="number" min="0" step="any" placeholder="السرعة" style="flex:1">
  <select id="npU" style="flex:1"><option>Mbps</option><option>MB/s</option><option>Kbps</option></select></div>
  <p id="npConv" class="up"></p>
  <div class="row"><input id="npS" type="number" min="0" step="any" placeholder="حجم الملف" style="flex:1">
  <select id="npSU" style="flex:1"><option>MB</option><option selected>GB</option><option>TB</option></select></div>
  <select id="npSrc"><option value="last">استخدم سرعة آخر اختبار</option><option value="manual">استخدم السرعة المُدخلة أعلاه</option></select>
  <div class="row"><button class="btn" data-gb="5">5 GB</button><button class="btn" data-gb="20">20 GB</button><button class="btn" data-gb="50">50 GB</button><button class="btn" data-gb="100">100 GB</button></div>
  <p id="npTime"></p><small>التقدير يفترض كفاءة فعلية ≈ 92% بسبب الـ Overhead.</small>`);
const toMbps = (v, u) => u === 'MB/s' ? v * 8 : u === 'Kbps' ? v / 1000 : v;
const fmtT = s => { if (!isFinite(s)) return '–'; if (s < 60) return Math.ceil(s) + ' ثانية'; const m = s / 60; if (m < 60) return Math.round(m) + ' دقيقة'; return Math.floor(m / 60) + ' ساعة و ' + Math.round(m % 60) + ' دقيقة'; };
function calc() {
  const v = parseFloat($('#npV').value), m = toMbps(v, $('#npU').value);
  $('#npConv').innerHTML = (isFinite(m) && v >= 0) ? `<bdi>${f1(m)}</bdi> Mbps · <bdi>${f1(m / 8)}</bdi> MB/s · <bdi>${f1(m * 1000)}</bdi> Kbps` : 'أدخل سرعة لعرض التحويل.';
  const mb = parseFloat($('#npS').value) * ({ MB: 8, GB: 8000, TB: 8e6 })[$('#npSU').value];
  const sp = $('#npSrc').value === 'last' ? (hist()[0] || {}).dl : m;
  $('#npTime').innerHTML = (isFinite(mb) && sp > 0) ? `وقت التحميل التقريبي: <b>${fmtT(mb / (sp * 0.92))}</b> عند <bdi>${f1(sp)}</bdi> Mbps` : 'أدخل حجم الملف (وتأكد من وجود سرعة) لحساب الوقت.';
}
['#npV', '#npU', '#npS', '#npSU', '#npSrc'].forEach(s => $(s).addEventListener('input', calc));
document.querySelectorAll('#npCalc [data-gb]').forEach(b => b.onclick = () => { $('#npS').value = b.dataset.gb; $('#npSU').value = 'GB'; calc(); });
calc();

/* =====================================================================
   5) بطاقة التشخيص القابلة للمشاركة
   ===================================================================== */
addCard('#tools', 'npShare', `<h2>📤 بطاقة التشخيص</h2>
  <canvas id="npCv" width="640" height="360" aria-label="بطاقة ملخص الاختبار"></canvas>
  <div class="row"><button class="btn" id="npCopy">نسخ النص</button><button class="btn" id="npShr">مشاركة</button><button class="btn" id="npPng">حفظ صورة</button></div>`);
function shareData() {
  const r = hist()[0]; if (!r) return null;
  return { date: new Date(r.ts).toLocaleString(), dl: r.dl, ul: r.ul, ping: r.ping, jit: r.jitter, isp: r.isp || '', game: gameRes, bloat: bloatRes };
}
function shareText(d) {
  return ['📶 NetPulse — تقرير الشبكة', d.date + (d.isp ? ' · ' + d.isp : ''),
    `⬇ ${f1(d.dl)} Mbps   ⬆ ${f1(d.ul)} Mbps`, `🏓 Ping ${f1(d.ping)} ms   Jitter ${f1(d.jit)} ms`,
    d.game ? `🎮 الألعاب: ${d.game.verdict} (Max ${f1(d.game.max)} ms, Loss ${d.game.loss.toFixed(0)}%)` : '🎮 الألعاب: لم يُختبر',
    d.bloat ? `🌊 Bufferbloat: ${d.bloat.grade} (${d.bloat.inc == null ? '–' : '+' + f1(d.bloat.inc) + ' ms'})` : '🌊 Bufferbloat: لم يُختبر'].join('\n');
}
function renderShare() {
  const cv = $('#npCv'), x = cv.getContext('2d'), d = shareData();
  const g = x.createLinearGradient(0, 0, 640, 360); g.addColorStop(0, '#0B0F19'); g.addColorStop(1, '#2a1050');
  x.fillStyle = g; x.fillRect(0, 0, 640, 360); x.strokeStyle = '#00F5D4'; x.lineWidth = 2; x.strokeRect(10, 10, 620, 340);
  x.fillStyle = '#00F5D4'; x.font = '700 28px system-ui,sans-serif'; x.fillText('NetPulse', 30, 52);
  if (!d) { x.fillStyle = '#8a96b3'; x.font = '18px system-ui,sans-serif'; x.fillText('Run a speed test to build your card', 30, 180); return; }
  x.fillStyle = '#8a96b3'; x.font = '14px system-ui,sans-serif'; x.fillText(d.date + (d.isp ? '  ·  ' + d.isp : ''), 30, 78);
  [['DOWNLOAD', d.dl, 'Mbps'], ['UPLOAD', d.ul, 'Mbps'], ['PING', d.ping, 'ms'], ['JITTER', d.jit, 'ms']].forEach((it, i) => {
    const px = 30 + i * 150;
    x.fillStyle = '#8a96b3'; x.font = '12px system-ui,sans-serif'; x.fillText(it[0], px, 130);
    x.fillStyle = '#fff'; x.font = '700 34px system-ui,sans-serif'; x.fillText(f1(it[1]), px, 172);
    x.fillStyle = '#00F5D4'; x.font = '13px system-ui,sans-serif'; x.fillText(it[2], px, 194);
  });
  x.fillStyle = '#e8f0ff'; x.font = '17px system-ui,sans-serif';
  x.fillText('Gaming: ' + (d.game ? `${d.game.en}  (max ${f1(d.game.max)} ms, loss ${d.game.loss.toFixed(0)}%)` : 'not tested'), 30, 260);
  x.fillText('Bufferbloat: ' + (d.bloat ? `${d.bloat.grade}  (${d.bloat.inc == null ? '–' : '+' + f1(d.bloat.inc) + ' ms'})` : 'not tested'), 30, 295);
}
async function copy(t) {
  try { await navigator.clipboard.writeText(t); }
  catch { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove(); }
}
$('#npCopy').onclick = async () => { const d = shareData(); if (!d) return toast('شغّل اختبار السرعة أولاً'); await copy(shareText(d)); toast('تم نسخ الملخص ✔'); };
$('#npShr').onclick = async () => {
  const d = shareData(); if (!d) return toast('شغّل اختبار السرعة أولاً');
  if (navigator.share) { try { await navigator.share({ title: 'NetPulse', text: shareText(d) }); } catch {} }
  else { await copy(shareText(d)); toast('المشاركة غير مدعومة هنا — تم نسخ النص ✔'); }
};
$('#npPng').onclick = () => {
  if (!shareData()) return toast('شغّل اختبار السرعة أولاً');
  $('#npCv').toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'netpulse-report.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); });
};

/* =====================================================================
   6) تنبيهات بصرية + ربط مع التطبيق (دون تعديل app.js)
   ===================================================================== */
function afterTest() {
  const r = hist()[0]; if (!r) return;
  const hiPing = r.ping > 100, hiJit = r.jitter > 20;
  $('#rPing')?.classList.toggle('bad', hiPing); $('#rJit')?.classList.toggle('bad', hiJit);
  if (hiPing || hiJit) toast(`⚠ ${hiPing ? 'Ping مرتفع (' + r.ping.toFixed(0) + ' ms)' : ''} ${hiJit ? 'Jitter مرتفع (' + r.jitter.toFixed(1) + ' ms)' : ''}`.trim(), true);
  renderTrend(); renderShare(); calc();
}
// نكتشف انتهاء الاختبار عندما يزول الصنف "run" عن زر GO
let wasRun = false;
new MutationObserver(() => { const run = $('#go').classList.contains('run'); if (wasRun && !run) afterTest(); wasRun = run; })
  .observe($('#go'), { attributes: true, attributeFilter: ['class'] });
document.querySelectorAll('#nav button').forEach(b => b.addEventListener('click', () => { if (b.dataset.tab === 'hist') renderTrend(); }));
new MutationObserver(renderTrend).observe($('#histList'), { childList: true });
renderTrend(); renderShare();
})();
