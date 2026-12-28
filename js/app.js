"use strict";
/* ================= 管理学刷题 · 应用逻辑 ================= */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const LETTERS = ["A","B","C","D","E","F"];
const LS_KEY = "mgmt_quiz_v1";

/* ---------- 存储 ---------- */
let store = load();
function load(){
  try{ const v = JSON.parse(localStorage.getItem(LS_KEY)); if(v && v.ans) return v; }catch(e){}
  return { ans:{}, fav:{}, set:{} };
}
function save(){ try{ localStorage.setItem(LS_KEY, JSON.stringify(store)); }catch(e){} }

/* ---------- 数据展平 ---------- */
const ALL = [];
QZ_PARTS.forEach((p,pi)=>{
  p.qs.forEach((q,qi)=>{
    ALL.push({ id:`${p.id}_${qi}`, part:pi, partId:p.id, ptitle:p.title, psub:p.sub, num:qi+1, t:q.t, o:q.o, a:q.a, x:q.x, n:q.n||null });
  });
});
const qOf = id => ALL.find(x=>x.id===id);
const partTotal = i => QZ_PARTS[i].qs.length;

/* ---------- 统计 ---------- */
const answeredCount = () => Object.keys(store.ans).length;
const correctCount = () => Object.values(store.ans).filter(r=>r.ok).length;
const wrongIds    = () => ALL.filter(q=>store.ans[q.id]&&!store.ans[q.id].ok).map(q=>q.id);
const favIds      = () => ALL.filter(q=>store.fav[q.id]).map(q=>q.id);
const partStats = pi => {
  const qs = QZ_PARTS[pi].qs;
  let done=0, ok=0;
  qs.forEach((q,qi)=>{ const r=store.ans[`${QZ_PARTS[pi].id}_${qi}`]; if(r){ done++; if(r.ok) ok++; } });
  return { done, total:qs.length, ok };
};

/* ---------- 设置 ---------- */
const getSet = (k,d)=> (k in store.set ? store.set[k] : d);
function applyTheme(){
  const t = getSet("theme","auto");
  const dark = t==="dark" || (t==="auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark?"dark":"light";
}
function vibrate(p){ if(navigator.vibrate) try{ navigator.vibrate(p); }catch(e){} }

/* ---------- 视图切换 ---------- */
function show(id){
  $$(".screen").forEach(s=>s.classList.remove("on"));
  const sc = $("#screen-"+id);
  sc.classList.add("on");
  document.body.dataset.view = id;
  sc.scrollTop = 0;
}
function openSheet(id){ $("#"+id).classList.add("on"); }
function closeSheet(id){ $("#"+id).classList.remove("on"); }

/* ---------- 首页渲染 ---------- */
function renderHome(){
  const total = ALL.length, done = answeredCount(), ok = correctCount();
  const pct = total? Math.round(done/total*100):0;
  const acc = done? Math.round(ok/done*100):null;
  setRing($("#ring-home"), pct);
  $("#home-num").textContent = pct+"%";
  $("#stat-answered").textContent = done;
  $("#stat-acc").textContent = acc===null?"—":acc+"%";
  $("#stat-acc-chip").className = "chip good";
  $("#wrong-count").textContent = wrongIds().length;
  $("#fav-count").textContent = favIds().length;
  $("#mode-row").querySelectorAll(".pill").forEach(p=>p.classList.remove("active"));
  const mode = getSet("mode","order");
  $("#mode-row").querySelector(`[data-mode="${mode}"]`)?.classList.add("active");
  // 部分卡片
  const list = $("#part-list"); list.innerHTML = "";
  QZ_PARTS.forEach((p,i)=>{
    const st = partStats(i);
    const pct2 = Math.round(st.done/st.total*100);
    const acc2 = st.done? Math.round(st.ok/st.done*100):null;
    const el = document.createElement("button");
    el.className = "part-card";
    el.innerHTML = `
      <div class="part-head">
        <div>
          <div class="part-name">${p.title}</div>
          <div class="part-sub">${p.sub}</div>
        </div>
        <span class="part-arrow">›</span>
      </div>
      <div class="part-progress"><i style="width:${pct2}%"></i></div>
      <div class="part-foot">
        <span>已答 ${st.done}/${st.total}</span>
        <span class="acc ${acc2!==null&&acc2<60?"bad":""}">${acc2===null?"—":acc2+"% 正确"}</span>
      </div>`;
    el.addEventListener("click",()=>startPractice(i,getSet("mode","order")));
    list.appendChild(el);
  });
}
function setRing(svg, pct){
  const c = 2*Math.PI*54;
  svg.querySelector(".ring-val").style.strokeDashoffset = c*(1-pct/100);
}

/* ---------- 刷题会话 ---------- */
let sess = null;
const RING_C = 2*Math.PI*54;

function startPractice(partIdx, mode){
  let ids;
  if(mode==="wrong") ids = wrongIds();
  else if(mode==="fav") ids = favIds();
  else ids = QZ_PARTS[partIdx].qs.map((q,qi)=>`${QZ_PARTS[partIdx].id}_${qi}`);
  if(mode==="random") ids = shuffle(ids.slice());
  if(!ids.length){ renderEmptyQuiz(mode); return; }
  sess = { seq:ids, idx:0, mode, partIdx, picks:{}, title: titleOf(partIdx, mode) };
  show("quiz");
  renderQ(1);
}
function titleOf(partIdx, mode){
  if(mode==="wrong") return "错题重刷";
  if(mode==="fav") return "收藏题";
  if(mode==="random") return "随机 · " + QZ_PARTS[partIdx].title;
  return QZ_PARTS[partIdx].title;
}
function shuffle(a){ for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; }

function cur(){ return qOf(sess.seq[sess.idx]); }

function renderEmptyQuiz(mode){
  show("quiz");
  $("#quiz-part-title").textContent = titleOf(0,mode);
  $("#quiz-bar").style.width = "0%";
  const body = $("#quiz-body");
  body.innerHTML = `
    <div class="qwrap">
      <div class="empty-card">
        <div class="big">${mode==="wrong"?"🎉":"⭐"}</div>
        <h3>${mode==="wrong"?"暂无错题":"暂无收藏"}</h3>
        <p>${mode==="wrong"?"太棒了，错题本空空如也，继续保持！":"做题时点右上角 ☆ 收藏题目，这里就能快速重刷。"}</p>
        <button class="btn primary" style="max-width:220px;margin:0 auto" id="empty-back">返回题库</button>
      </div>
    </div>`;
  $("#empty-back").addEventListener("click",()=>{ sess=null; show("home"); renderHome(); });
  $("#btn-fav").style.visibility="hidden";
  $("#quiz-score").style.visibility="hidden";
  $("#btn-prev").disabled = true; $("#btn-next").disabled = true;
}
function renderFeedback(q, dispIdx, ok, isNull){
  const opts = $$("#quiz-body .opt");
  const correctDisp = q.a===null ? -1 : sess.order.indexOf(q.a);
  opts.forEach((el,i)=>{
    el.classList.add("locked");
    if(isNull){ el.classList.add(i===dispIdx?"correct":"dim"); return; }
    if(i===dispIdx) el.classList.add(ok?"correct":"wrong");
    else if(i===correctDisp) el.classList.add("show-correct");
    else el.classList.add("dim");
  });
  // 解析面板
  const wrap = $("#expl-box");
  wrap.style.display = "block";
  wrap.className = "expl " + (isNull?"note":ok?"ok":"bad");
  wrap.innerHTML = `
    <div class="expl-head">
      <svg width="16" height="16" viewBox="0 0 24 24" style="stroke:currentColor;fill:none;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round">
        ${isNull?'<circle cx="12" cy="12" r="9"/><path d="M12 8v4.5"/><circle cx="12" cy="16.4" r=".4" fill="currentColor"/>':ok?'<path d="M4.5 12.5l5 5L19.5 7"/>':'<path d="M6 6l12 12M18 6L6 18"/>'}
      </svg>
      ${isNull?"原卷缺项提示":ok?"回答正确":"回答错误"}
    </div>
    <p>${esc(q.x)}</p>
    ${isNull?"":`<div class="answer-line">正确答案：<span class="green">${LETTERS[q.a]}</span>${ok?"":"　你的选择：<span class=\"red\">"+LETTERS[sess.order[dispIdx]]+"</span>"}</div>`}
  `;
  updateQuizChrome();
}
function updateQuizChrome(){
  const done = sess.seq.filter(id=>store.ans[id]).length;
  const ok = sess.seq.filter(id=>store.ans[id]&&store.ans[id].ok).length;
  const bad = done - ok;
  const pct = Math.round(done/sess.seq.length*100);
  $("#quiz-bar").style.width = pct+"%";
  $("#quiz-score").innerHTML = `<span class="ok">✓ ${ok}</span> · <span class="no">✗ ${bad}</span>`;
  const q = cur();
  const isLast = sess.idx >= sess.seq.length-1;
  const nxt = $("#btn-next");
  nxt.textContent = isLast? "完成 ✓":"下一题";
  nxt.classList.toggle("finish", isLast);
  updateFavBtn(q);
}
function renderQ(dir){
  const q = cur();
  const part = QZ_PARTS[q.part];
  $("#quiz-part-title").textContent = sess.title;
  $("#btn-fav").style.visibility = "visible";
  $("#quiz-score").style.visibility = "visible";
  const rec = store.ans[q.id];
  // 选项顺序：乱序设置开启时按题目 id 固定乱序，保证重进一致
  let order = rec && rec.order ? rec.order : null;
  if(!order && getSet("shuffleOpts",false)) order = shuffle(q.o.map((_,i)=>i));
  else if(!order) order = q.o.map((_,i)=>i);
  sess.order = order;
  const optsHtml = order.map((real,i)=>`
    <button class="opt ${rec?"locked":""}" data-real="${real}">
      <span class="letter">${LETTERS[i]}</span>
      <span class="txt">${esc(q.o[real])}</span>
      <span class="mark"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>
    </button>`).join("");
  const body = $("#quiz-body");
  body.innerHTML = `
    <div class="qwrap">
      <div class="qcard glass ${dir>0?"anim-next":dir<0?"anim-prev":""}">
        <div class="qmeta">
          <span class="badge">${esc(part.title)}</span>
          ${q.n?`<span class="badge deficient">${esc(q.n)}</span>`:""}
          <span class="qnum">第 ${q.num} 题</span>
          <span class="qidx">${sess.idx+1} / ${sess.seq.length}</span>
        </div>
        <div class="qstem">${esc(q.t)}</div>
        <div class="opts">${optsHtml}</div>
        <div id="expl-box" style="display:none"></div>
      </div>
    </div>`;
  body.scrollTop = 0;
  $$("#quiz-body .opt").forEach((el,i)=>{
    el.addEventListener("click",()=>{
      if(store.ans[q.id]) return;
      const real = +el.dataset.real;
      const isNull = q.a===null;
      const ok = isNull ? true : real===q.a;
      store.ans[q.id] = { pick:real, ok, order:order };
      sess.picks[q.id] = 1;
      save();
      renderFeedback(q, i, ok, isNull);
      vibrate(ok? [8] : [14,40,14]);
      // 上报答题事件（管理员监控）
      try{ window.QZReport && window.QZReport("answer", { q:q.id, num:q.num, ok, part:part.id }); }catch(e){}
    });
  });
  // 若已作答过，直接显示状态
  if(rec){
    const isNull = q.a===null;
    const ok = rec.ok;
    const shownIdx = order.indexOf(rec.pick);
    $$("#quiz-body .opt").forEach((el,i)=>{
      el.classList.add("locked");
      if(isNull){
        if(i===shownIdx) el.classList.add("correct"); else el.classList.add("dim");
      } else {
        if(i===shownIdx) el.classList.add(ok?"correct":"wrong");
        else if(q.a!==null && order[i]===q.a) el.classList.add("show-correct");
        else el.classList.add("dim");
      }
    });
    const wrap = $("#expl-box");
    wrap.style.display = "block";
    wrap.className = "expl " + (isNull?"note":ok?"ok":"bad");
    wrap.innerHTML = `
      <div class="expl-head">${isNull?"⚠ 原卷缺项提示":ok?"回答正确":"回答错误"}</div>
      <p>${esc(q.x)}</p>
      ${isNull?"":`<div class="answer-line">正确答案：<span class="green">${LETTERS[q.a]}</span>${ok?"":"　你的选择：<span class=\"red\">"+LETTERS[rec.pick]+"</span>"}</div>`}
    `;
  }
  updateQuizChrome();
}
function updateFavBtn(q){
  const on = !!store.fav[q.id];
  $("#btn-fav").innerHTML = on
    ? `<svg viewBox="0 0 24 24" style="stroke:var(--orange);fill:var(--orange)"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.7l-5.2 2.9 1-5.8L3.5 9.7l5.9-.8z"/></svg>`
    : `<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.7l-5.2 2.9 1-5.8L3.5 9.7l5.9-.8z"/></svg>`;
}
function goStep(d){
  if(!sess) return;
  const ni = sess.idx + d;
  if(ni < 0 || ni >= sess.seq.length){ if(ni>=sess.seq.length) showResult(); return; }
  sess.idx = ni;
  renderQ(d);
}
function showResult(){
  if(!sess) return;
  const ids = sess.seq;
  const answered = ids.filter(id=>sess.picks[id]);
  const ok = answered.filter(id=>store.ans[id]&&store.ans[id].ok).length;
  const bad = answered.length - ok;
  const skipped = ids.length - answered.length;
  const pct = answered.length? Math.round(ok/answered.length*100):0;
  $("#res-num").textContent = pct+"%";
  $("#res-sub").textContent = `${answered.length} 题已作答`;
  setRing($("#ring-res"), pct);
  $("#res-ok").textContent = ok;
  $("#res-bad").textContent = bad;
  $("#res-skip").textContent = skipped;
  $("#res-again-bad").style.display = bad? "":"none";
  openSheet("sheet-result");
  // 上报一组练习完成
  try{ window.QZReport && window.QZReport("session_end", { answered:answered.length, correct:ok, wrong:bad, part:sess.title }); }catch(e){}
  // 刷新首页数据
  renderHome();
}
function esc(s){
  return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}

/* ---------- 错题本 / 收藏列表 ---------- */
function renderWrong(){
  const ids = wrongIds();
  const list = $("#wrong-list");
  list.innerHTML = "";
  if(!ids.length){
    list.innerHTML = `<div class="empty-card"><div class="big">🎉</div><h3>暂无错题</h3><p>错过的题会自动收进这里，方便反复巩固。</p></div>`;
    return;
  }
  ids.forEach(id=>{
    const q = qOf(id), r = store.ans[id];
    const el = document.createElement("button");
    el.className = "list-card";
    el.innerHTML = `
      <div class="list-top">
        <span class="badge">${esc(q.ptitle)}</span>
        <span class="qnum">第 ${q.num} 题</span>
      </div>
      <div class="list-stem">${esc(q.t)}</div>
      <div class="list-ans">你的选择：<b class="my">${LETTERS[r.pick]||"—"}</b>　正确答案：<b class="ans">${q.a===null?"原卷缺项":LETTERS[q.a]}</b></div>`;
    el.addEventListener("click",()=>{ sess={ seq:ids, idx:ids.indexOf(id), mode:"wrong", partIdx:0, picks:{}, title:"错题重刷" }; show("quiz"); renderQ(1); });
    list.appendChild(el);
  });
}
function renderStats(){
  const total = ALL.length, done = answeredCount(), ok = correctCount();
  const pct = total? Math.round(done/total*100):0;
  const acc = done? Math.round(ok/done*100):0;
  setRing($("#ring-stats"), pct);
  $("#stats-num").textContent = pct+"%";
  $("#stats-done").textContent = `${done} / ${total} 题`;
  $("#stats-ok").textContent = ok;
  $("#stats-bad").textContent = done-ok;
  $("#stats-acc").textContent = done? acc+"%":"—";
  const list = $("#stats-list"); list.innerHTML = "";
  QZ_PARTS.forEach((p,i)=>{
    const st = partStats(i);
    const p2 = Math.round(st.done/st.total*100);
    const acc2 = st.done? Math.round(st.ok/st.done*100):null;
    const el = document.createElement("div");
    el.className = "stat-row";
    el.innerHTML = `
      <div class="stat-head"><span>${esc(p.title)}</span><span style="color:var(--faint)">${st.done}/${st.total}</span></div>
      <div class="part-progress"><i style="width:${p2}%"></i></div>
      <div class="part-foot" style="margin-top:7px">
        <span>正确率</span>
        <span class="acc ${acc2!==null&&acc2<60?"bad":""}">${acc2===null?"未作答":acc2+"%"}</span>
      </div>`;
    list.appendChild(el);
  });
}
function renderSettings(){
  const theme = getSet("theme","auto");
  $$("#seg-theme button").forEach(b=>b.classList.toggle("active", b.dataset.v===theme));
  const sh = getSet("shuffleOpts",false);
  $("#sw-shuffle").classList.toggle("on", sh);
}

/* ---------- 事件绑定 ---------- */
function bind(){
  // 标签栏
  $$(".tab").forEach(t=>t.addEventListener("click",()=>{
    const v = t.dataset.view;
    if(v==="home"){ renderHome(); show("home"); }
    if(v==="wrong"){ renderWrong(); show("wrong"); }
    if(v==="stats"){ renderStats(); show("stats"); }
    $$(".tab").forEach(x=>x.classList.toggle("active", x===t));
  }));
  // 模式选择
  $$("#mode-row .pill").forEach(p=>p.addEventListener("click",()=>{
    store.set.mode = p.dataset.mode; save();
    $$("#mode-row .pill").forEach(x=>x.classList.toggle("active", x===p));
  }));
  // 快捷入口
  $("#quick-wrong").addEventListener("click",()=>{ renderWrong(); show("wrong"); syncTabs("wrong"); });
  $("#quick-stats").addEventListener("click",()=>{ renderStats(); show("stats"); syncTabs("stats"); });
  $("#quick-fav").addEventListener("click",()=>{
    if(!favIds().length){ renderEmptyQuiz("fav"); return; }
    sess={ seq:favIds(), idx:0, mode:"fav", partIdx:0, picks:{}, title:"收藏题" };
    show("quiz"); renderQ(1);
  });
  // 设置
  $("#btn-settings").addEventListener("click",()=>{ renderSettings(); openSheet("sheet-settings"); });
  $("#sheet-settings").addEventListener("click",e=>{ if(e.target.id==="sheet-settings") closeSheet("sheet-settings"); });
  $$("#seg-theme button").forEach(b=>b.addEventListener("click",()=>{
    store.set.theme = b.dataset.v; save(); applyTheme(); renderSettings();
  }));
  $("#sw-shuffle").addEventListener("click",function(){
    store.set.shuffleOpts = !getSet("shuffleOpts",false); save(); renderSettings();
  });
  $("#btn-reset").addEventListener("click",function(){
    if(this.dataset.arm){
      store.ans={}; store.fav={}; save();
      renderHome(); renderSettings();
      this.textContent="清空学习记录"; delete this.dataset.arm; this.classList.remove("btn-danger");
      closeSheet("sheet-settings"); show("home"); syncTabs("home");
    }else{
      this.dataset.arm=1; this.textContent="再次点击确认清空"; this.classList.add("btn-danger");
      setTimeout(()=>{ if(this.dataset.arm){ delete this.dataset.arm; this.textContent="清空学习记录"; this.classList.remove("btn-danger"); } },3000);
    }
  });
  // 刷题页
  $("#btn-back").addEventListener("click",()=>{ sess=null; show("home"); renderHome(); syncTabs("home"); });
  $("#btn-prev").addEventListener("click",()=>goStep(-1));
  $("#btn-next").addEventListener("click",()=>goStep(1));
  $("#btn-fav").addEventListener("click",()=>{
    const q = cur(); if(!q) return;
    store.fav[q.id] = !store.fav[q.id]; save();
    updateFavBtn(q); renderHome(); vibrate(6);
  });
  // 结果面板
  $("#res-home").addEventListener("click",()=>{ closeSheet("sheet-result"); sess=null; show("home"); renderHome(); syncTabs("home"); });
  $("#res-again").addEventListener("click",()=>{
    closeSheet("sheet-result");
    const { seq:ids, partIdx, mode } = sess;
    let seq = mode==="random"? shuffle(ids.slice()):ids.slice();
    sess = { seq, idx:0, partIdx, mode, picks:{}, title: titleOf(partIdx, mode) };
    renderQ(1);
  });
  $("#res-bad-btn").addEventListener("click",()=>{
    closeSheet("sheet-result");
    const bad = sess.seq.filter(id=>store.ans[id]&&!store.ans[id].ok);
    if(!bad.length){ renderEmptyQuiz("wrong"); return; }
    sess = { seq:bad, idx:0, mode:"wrong", partIdx:0, picks:{}, title:"错题重刷" };
    renderQ(1);
  });
  // 键盘（桌面）
  document.addEventListener("keydown",e=>{
    if(document.body.dataset.view!=="quiz"||!sess) return;
    const k = e.key.toLowerCase();
    if(["a","b","c","d","e","f"].includes(k)){
      const li = LETTERS.map(x=>x.toLowerCase()).indexOf(k);
      const el = $$("#quiz-body .opt")[li];
      if(el && !store.ans[cur().id]) el.click();
    } else if(k==="arrowleft") goStep(-1);
    else if(k==="arrowright"||k==="enter") goStep(1);
  });
  // 系统深浅色跟随
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change",applyTheme);
}
function syncTabs(v){ $$(".tab").forEach(t=>t.classList.toggle("active", t.dataset.view===v)); }

/* ---------- 启动 ---------- */
applyTheme();
bind();
renderHome();
show("home");
if("serviceWorker" in navigator && location.protocol.startsWith("http")){
  addEventListener("load",()=>navigator.serviceWorker.register("sw.js").catch(()=>{}));
}
