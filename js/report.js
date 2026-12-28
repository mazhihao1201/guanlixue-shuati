/* ============================================================
   刷题监控中心 · 上报脚本（任何刷题网站引入即可接入）
   用法：
   <script>window.QZ_CFG={REPORT_URL:"https://xxx.trycloudflare.com",
                        SITE_ID:"mysite", SITE_NAME:"我的刷题网站"};</script>
   <script src="report.js"></script>
   之后调用：
   window.QZReport("view");                        // 打开网站（自动已上报）
   window.QZReport("answer",{q:"p1_3",ok:true});   // 答题
   window.QZReport("session_end",{answered:55,correct:48}); // 完成一组练习
   ============================================================ */
(function () {
  "use strict";
  if (window.__QZ_REPORT_INSTALLED__) return;
  window.__QZ_REPORT_INSTALLED__ = true;

  var C = window.QZ_CFG || {};
  var URL = String(C.REPORT_URL || "").replace(/\/+$/, "");
  var BACKUPS = (Array.isArray(C.BACKUPS) ? C.BACKUPS : []).map(function (u) { return String(u).replace(/\/+$/, ""); }).filter(Boolean).slice(0, 3);
  var SITE = String(C.SITE_ID || "site").slice(0, 64);
  var SITE_NAME = String(C.SITE_NAME || SITE).slice(0, 48);
  var LS = "qz_report_v1";
  var state = {};
  try { state = JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { state = {}; }
  if (!state.vid) state.vid = "v" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  var queue = Array.isArray(state.queue) ? state.queue : [];
  state.queue = queue;
  function save() { try { localStorage.setItem(LS, JSON.stringify(state)); } catch (e) {} }

  var busy = false;
  function postTo(url, p) {
    return fetch(url + "/api/report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(p),
      keepalive: true
    }).then(function (r) { return r.ok; }).catch(function () { return false; });
  }
  function tryAll(urls, p, i) {
    if (i >= urls.length) { if (queue.length < 60) { queue.push(p); save(); } return; }
    postTo(urls[i], p).then(function (ok) { if (!ok) tryAll(urls, p, i + 1); });
  }
  function sendOne(p) {
    var urls = [URL].concat(BACKUPS).filter(Boolean);
    if (!urls.length) return;
    tryAll(urls, p, 0);
  }
  function flushOne() {
    if (busy || !queue.length) return;
    busy = true;
    var p = queue[0];
    var urls = [URL].concat(BACKUPS).filter(Boolean);
    if (!urls.length) { busy = false; return; }
    postTo(urls[0], p).then(function (ok) {
      if (ok) { queue.shift(); save(); }
      else {
        // 依次尝试备用地址
        var tryRest = function (i) {
          if (i >= urls.length) return;
          postTo(urls[i], p).then(function (ok2) {
            if (ok2) { queue.shift(); save(); } else tryRest(i + 1);
          });
        };
        tryRest(1);
      }
    }).finally(function () { busy = false; });
  }
  setInterval(function () { for (var i = 0; i < 3; i++) flushOne(); }, 4000);
  setInterval(function () { if (document.visibilityState === "visible") { flushOne(); } }, 30000);

  /* ---------- 对外上报接口 ---------- */
  window.QZReport = function (ev, data) {
    var p = { site: SITE, siteName: SITE_NAME, vid: state.vid, ev: ev || "heartbeat", data: data || {} };
    if (state.name) p.name = state.name;
    sendOne(p);
    return p;
  };

  /* ---------- 自动事件 ---------- */
  function autoView() {
    try {
      QZReportSafe("view", { screen: (screen.width || "") + "x" + (screen.height || ""), ref: document.referrer.slice(0, 200) });
    } catch (e) {}
  }
  function QZReportSafe(ev, data) { try { window.QZReport(ev, data); } catch (e) {} }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", autoView);
  } else autoView();

  /* ---------- 昵称弹窗（可跳过；可在 QZ_CFG.NAME_PROMPT=false 关闭） ---------- */
  var ASK_NAME = C.NAME_PROMPT !== false && !state.name;
  var STYLE = "\
.qzp-ov{position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;padding:22px;\
background:rgba(10,14,30,.38);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);\
font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','HarmonyOS Sans SC','Segoe UI',Roboto,sans-serif;\
opacity:0;visibility:hidden;transition:opacity .35s;}\
.qzp-ov.on{opacity:1;visibility:visible}\
.qzp-card{width:100%;max-width:340px;border-radius:24px;padding:26px 22px;text-align:center;color:#10131f;\
background:rgba(255,255,255,.78);-webkit-backdrop-filter:blur(30px) saturate(180%);backdrop-filter:blur(30px) saturate(180%);\
border:1px solid rgba(255,255,255,.8);box-shadow:0 16px 60px rgba(10,20,60,.3);\
transform:translateY(24px) scale(.96);transition:transform .5s cubic-bezier(.34,1.45,.55,1);}\
.qzp-ov.on .qzp-card{transform:none}\
.qzp-card .qzp-emoji{font-size:40px;margin-bottom:8px}\
.qzp-card h3{margin:0 0 4px;font-size:19px;font-weight:800;letter-spacing:-.3px}\
.qzp-card p{margin:0 0 16px;font-size:13px;color:rgba(16,19,31,.55)}\
.qzp-card input{width:100%;box-sizing:border-box;padding:12px 14px;border-radius:14px;font-size:15px;outline:none;\
border:1.5px solid rgba(18,28,60,.12);background:rgba(255,255,255,.7);color:#10131f;text-align:center}\
.qzp-card input:focus{border-color:#3478f6}\
.qzp-row{display:flex;gap:10px;margin-top:12px}\
.qzp-row button{flex:1;height:46px;border:none;border-radius:14px;font-size:15px;font-weight:700;cursor:pointer;\
font-family:inherit;transition:transform .2s cubic-bezier(.34,1.45,.55,1)}\
.qzp-row button:active{transform:scale(.96)}\
.qzp-go{background:linear-gradient(135deg,#3478f6,#5a9cff);color:#fff;box-shadow:0 8px 22px rgba(52,120,246,.38)}\
.qzp-skip{background:rgba(18,28,60,.07);color:rgba(16,19,31,.6)}";

  function askName() {
    if (!ASK_NAME || !URL) return;
    var d = document.createElement("div");
    d.className = "qzp-ov";
    d.innerHTML = '<style>' + STYLE + '</style><div class="qzp-card">'
      + '<div class="qzp-emoji">👋</div><h3>先介绍一下自己</h3>'
      + '<p>填写学号或昵称后才能开始刷题，老师会看到你的学习进度（只需填写一次）</p>'
      + '<input maxlength="16" placeholder="例如：张三 / 20230101" enterkeyhint="done">'
      + '<div class="qzp-hint" style="display:none;color:#ff453a;font-size:12.5px;font-weight:650;margin-top:8px">请先填写学号或昵称</div>'
      + '<div class="qzp-row"><button class="qzp-go">开始学习</button></div>'
      + '</div>';
    document.body.appendChild(d);
    requestAnimationFrame(function () { d.classList.add("on"); });
    var input = d.querySelector("input");
    var hint = d.querySelector(".qzp-hint");
    function done() {
      var name = (input.value || "").trim().slice(0, 16);
      if (!name) {
        hint.style.display = "block";
        input.style.borderColor = "#ff453a";
        input.focus();
        try { navigator.vibrate && navigator.vibrate(30); } catch (e) {}
        return;
      }
      state.name = name; save(); QZReportSafe("name", { name: name });
      d.classList.remove("on");
      setTimeout(function () { d.remove(); }, 400);
    }
    d.querySelector(".qzp-go").addEventListener("click", done);
    input.addEventListener("keydown", function (e) { if (e.key === "Enter") done(); });
    setTimeout(function () { try { input.focus(); } catch (e) {} }, 450);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { setTimeout(askName, 800); });
  } else setTimeout(askName, 800);

  /* ---------- 离开时补发在线心跳 ---------- */
  window.addEventListener("beforeunload", function () {
    try {
      var p = { site: SITE, siteName: SITE_NAME, vid: state.vid, ev: "heartbeat", data: {} };
      if (state.name) p.name = state.name;
      var body = JSON.stringify(p);
      if (URL && navigator.sendBeacon) navigator.sendBeacon(URL + "/api/report", new Blob([body], { type: "application/json" }));
    } catch (e) {}
  });
})();
