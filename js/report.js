/* ============================================================
   刷题监控中心 · 上报脚本 v2（双模式：免费隧道 / LeanCloud 云数据库）
   用法：
   <script>window.QZ_CFG={
     // —— 模式一：云数据库（推荐，长期稳定）——
     CLOUD: { APP_ID:"...", APP_KEY:"...", SERVER:"https://xxx.api.lncldglobal.com" },
     // —— 模式二：自建服务（免费隧道，自动切换备用地址）——
     // REPORT_URL:"https://xxx", BACKUPS:["https://yyy"],
     SITE_ID:"mysite", SITE_NAME:"我的刷题网站"
   };</script>
   <script src="report.js"></script>
   页面里可调用：
   window.QZReport("view");  window.QZReport("answer",{q:"p1_3",ok:true});
   window.QZReport("session_end",{answered:55,correct:48});
   ============================================================ */
(function () {
  "use strict";
  if (window.__QZ_REPORT_INSTALLED__) return;
  window.__QZ_REPORT_INSTALLED__ = true;

  var C = window.QZ_CFG || {};
  var CLOUD = (C.CLOUD && C.CLOUD.URL && C.CLOUD.KEY && String(C.CLOUD.URL).indexOf("__") !== 0) ? {
    URL: String(C.CLOUD.URL).replace(/\/+$/, "").replace(/\/rest\/v1\/?$/, ""),
    KEY: C.CLOUD.KEY
  } : null;
  var URL = String(C.REPORT_URL || "").replace(/\/+$/, "");
  var BACKUPS = (Array.isArray(C.BACKUPS) ? C.BACKUPS : []).map(function (u) { return String(u).replace(/\/+$/, ""); }).filter(Boolean).slice(0, 3);
  var SITE = String(C.SITE_ID || "site").slice(0, 64);
  var SITE_NAME = String(C.SITE_NAME || SITE).slice(0, 48);
  var LS = "qz_report_v1";
  var state = {};
  try { state = JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { state = {}; }
  if (!state.vid) state.vid = "v" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  if (!state.agg) state.agg = { answered: 0, correct: 0, wrong: 0, views: 0, byPart: {} };
  var queue = Array.isArray(state.queue) ? state.queue : [];
  state.queue = queue;
  function save() { try { localStorage.setItem(LS, JSON.stringify(state)); } catch (e) {} }

  var UA_INFO = null;
  function uaInfo() {
    if (UA_INFO) return UA_INFO;
    var ua = navigator.userAgent || "";
    var os = "未知", br = "未知";
    if (/iPhone|iPad|iPod/.test(ua)) os = "iOS";
    else if (/Android/.test(ua)) os = "Android";
    else if (/Windows/.test(ua)) os = "Windows";
    else if (/Mac OS X|Macintosh/.test(ua)) os = "macOS";
    else if (/Linux/.test(ua)) os = "Linux";
    if (/MicroMessenger/.test(ua)) br = "微信内置";
    else if (/Edg\//.test(ua)) br = "Edge";
    else if (/Chrome\//.test(ua)) br = "Chrome";
    else if (/Safari\//.test(ua)) br = "Safari";
    else if (/Firefox\//.test(ua)) br = "Firefox";
    UA_INFO = { os: os, br: br, raw: ua.slice(0, 200) };
    return UA_INFO;
  }

  /* ---------- 事件文本 ---------- */
  function eventText(ev, d) {
    switch (ev) {
      case "view": return "打开网站";
      case "name": return "署名：" + (d.name || "");
      case "answer": return (d.ok ? "答对" : "答错") + " 第 " + (d.num || "") + " 题";
      case "session_end": return "完成一组练习：" + (d.answered || 0) + " 题，对 " + (d.correct || 0) + " 题";
      default: return "在线";
    }
  }

  /* ---------- 本地聚合（Student 快照） ---------- */
  function applyAgg(ev, d) {
    var a = state.agg;
    a.lastSeen = Date.now();
    if (ev === "view") a.views++;
    if (ev === "answer") {
      a.answered++; if (d.ok) a.correct++; else a.wrong++;
      var part = String(d.part || "").slice(0, 40);
      if (part) { var bp = a.byPart[part] || (a.byPart[part] = { a: 0, c: 0 }); bp.a++; if (d.ok) bp.c++; }
    }
    if (ev === "name" && d.name) a.name = String(d.name).slice(0, 16);
    save();
  }
  function studentRow() {
    return {
      site: SITE, site_name: SITE_NAME, vid: state.vid, name: state.name || "",
      first_seen: state.firstSeen || (state.firstSeen = Date.now()),
      answered: state.agg.answered, correct: state.agg.correct, wrong: state.agg.wrong,
      views: state.agg.views, by_part: state.agg.byPart,
      ua: uaInfo(), screen: (screen.width || "") + "x" + (screen.height || ""),
      last_seen: Date.now()
    };
  }

  /* ---------- Supabase REST ---------- */
  function sb(path, opts) {
    opts = opts || {};
    opts.headers = Object.assign({
      "apikey": CLOUD.KEY,
      "Authorization": "Bearer " + CLOUD.KEY,
      "Content-Type": "application/json",
      "Prefer": "return=representation"
    }, opts.headers || {});
    return fetch(CLOUD.URL + "/rest/v1/" + path, opts);
  }
  function cloudSendEvent(p) {
    var d = p.data || {};
    return sb("events", {
      method: "POST",
      body: JSON.stringify({
        site: SITE, site_name: SITE_NAME, vid: state.vid, name: state.name || "",
        ev: p.ev, text: eventText(p.ev, d), data: d,
        t: Date.now()
      })
    });
  }
  function cloudSyncStudent() {
    var row = studentRow();
    if (state.studentId) {
      return sb("students?id=eq." + state.studentId, { method: "PATCH", body: JSON.stringify(row) })
        .then(function (r) {
          if (!r.ok) { // 行可能被管理员删除 → 重新创建
            return sb("students", { method: "POST", body: JSON.stringify(row) })
              .then(function (r2) { return r2.json().then(function (j) { if (j && j[0]) { state.studentId = j[0].id; save(); } }); });
          }
        });
    }
    return sb("students", { method: "POST", body: JSON.stringify(row) })
      .then(function (r) { return r.json().then(function (j) { if (j && j[0]) { state.studentId = j[0].id; save(); } }); });
  }

  /* ---------- 发送 ---------- */
  var busy = false;
  function sendOne(p) {
    if (CLOUD) {
      applyAgg(p.ev, p.data || {});
      cloudSendEvent(p).then(function (r) {
        if (!r || !r.ok) throw new Error("bad");
      }).catch(function () {
        // 云端不通 → 走隧道备用通道（手机服务端会转发回云端）
        var urls = [URL].concat(BACKUPS).filter(Boolean);
        if (urls.length) {
          postTo(urls[0], p).then(function (ok) { if (!ok) tryRest(urls, 1, p); });
        } else if (queue.length < 60) { queue.push(p); save(); }
      });
      cloudSyncStudent().catch(function () {});
      return;
    }
    var urls = [URL].concat(BACKUPS).filter(Boolean);
    if (!urls.length) return;
    postTo(urls[0], p).then(function (ok) { if (!ok) tryRest(urls, 1, p); });
  }
  function postTo(url, p) {
    return fetch(url + "/api/report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(p),
      keepalive: true
    }).then(function (r) { return r.ok; }).catch(function () { return false; });
  }
  function tryRest(urls, i, p) {
    if (i >= urls.length) { if (queue.length < 60) { queue.push(p); save(); } return; }
    postTo(urls[i], p).then(function (ok) { if (!ok) tryRest(urls, i + 1, p); });
  }
  function flushOne() {
    if (busy || !queue.length) return;
    busy = true;
    var p = queue[0];
    var done = function () { queue.shift(); save(); busy = false; };
    if (CLOUD) {
      cloudSendEvent(p).then(function (r) { if (r && r.ok) done(); else busy = false; }).catch(function () { busy = false; });
      return;
    }
    var urls = [URL].concat(BACKUPS).filter(Boolean);
    if (!urls.length) { busy = false; return; }
    postTo(urls[0], p).then(function (ok) {
      if (ok) done();
      else { busy = false; }
    });
  }
  setInterval(function () { for (var i = 0; i < 3; i++) flushOne(); }, 4000);

  /* ---------- 对外上报接口 ---------- */
  window.QZReport = function (ev, data) {
    var p = { site: SITE, siteName: SITE_NAME, vid: state.vid, ev: ev || "heartbeat", data: data || {} };
    if (state.name) p.name = state.name;
    if (data && data.name) p.name = data.name;
    sendOne(p);
    return p;
  };

  /* ---------- 自动事件 ---------- */
  function autoView() {
    try {
      window.QZReport("view", { screen: (screen.width || "") + "x" + (screen.height || ""), ref: document.referrer.slice(0, 200) });
    } catch (e) {}
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", autoView);
  else autoView();

  /* ---------- 昵称弹窗（必填、只问一次；CLOUD.NAME_PROMPT=false 可关） ---------- */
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
.qzp-go{background:linear-gradient(135deg,#3478f6,#5a9cff);color:#fff;box-shadow:0 8px 22px rgba(52,120,246,.38)}";

  function askName() {
    if (!ASK_NAME) return;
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
      state.name = name; save();
      window.QZReport("name", { name: name });
      d.classList.remove("on");
      setTimeout(function () { d.remove(); }, 400);
    }
    d.querySelector(".qzp-go").addEventListener("click", done);
    input.addEventListener("keydown", function (e) { if (e.key === "Enter") done(); });
    setTimeout(function () { try { input.focus(); } catch (e) {} }, 450);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setTimeout(askName, 800); });
  else setTimeout(askName, 800);

  /* ---------- 离开时心跳 ---------- */
  window.addEventListener("beforeunload", function () {
    try {
      var p = { site: SITE, siteName: SITE_NAME, vid: state.vid, ev: "heartbeat", data: {} };
      if (state.name) p.name = state.name;
      if (CLOUD) {
        try {
          fetch(CLOUD.URL + "/rest/v1/events", {
            method: "POST", keepalive: true,
            headers: { "apikey": CLOUD.KEY, "Authorization": "Bearer " + CLOUD.KEY, "Content-Type": "application/json" },
            body: JSON.stringify({ site: SITE, site_name: SITE_NAME, vid: state.vid, name: state.name || "", ev: "heartbeat", text: "在线", data: {}, t: Date.now() })
          });
        } catch (e) {}
        return;
      }
      var body = JSON.stringify(p);
      if (URL && navigator.sendBeacon) navigator.sendBeacon(URL + "/api/report", new Blob([body], { type: "application/json" }));
    } catch (e) {}
  });
})();
