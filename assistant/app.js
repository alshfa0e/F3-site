// f3.sa assistant page. Talks only to the f3-assistant server; no key lives here.
(function () {
  "use strict";
  var API = "https://f3-assistant.shataya.workers.dev/api/chat";
  var SITEKEY = "0x4AAAAAAG6PInycHT1j_Dxq";
  var WA = "https://wa.me/966540694040";
  var BUSY = "تعذّر الرد الآن. تواصل مع فيصل مباشرة.";

  var log = document.getElementById("log");
  var form = document.getElementById("form");
  var text = document.getElementById("text");
  var send = document.getElementById("send");
  var count = document.getElementById("count");
  var fallback = document.getElementById("fallback");

  var messages = [];
  var session = null;
  var tsToken = null;
  var tsWidget = null;
  var tsWaiters = [];
  var closed = false;

  function el(tag, cls, content) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (content !== undefined) n.textContent = content; // text only, never HTML
    return n;
  }
  function bubble(kind, content) {
    var n = el("div", "msg " + kind, content);
    n.setAttribute("dir", "auto");
    log.appendChild(n);
    n.scrollIntoView({ block: "nearest" });
    return n;
  }
  function stop(message) {
    closed = true;
    if (message) bubble("bot", message);
    form.classList.add("hide");
    fallback.classList.remove("hide");
  }
  function waLink(summary, route) {
    var body = "السلام عليكم، هذا ملخص حاجتي من مساعد f3.sa:\n" + summary + (route ? "\nالتوجيه: " + route : "");
    return WA + "?text=" + encodeURIComponent(body.slice(0, 900));
  }
  function resultCard(d) {
    var card = el("div", "card");
    card.setAttribute("dir", "auto");
    card.appendChild(el("h2", "", "ملخص حاجتك"));
    card.appendChild(el("p", "", d.summary));
    card.appendChild(el("h2", "", "التوجيه"));
    var route = "";
    if (d.fit === "mine" && d.service) { route = d.service; card.appendChild(el("span", "tag", "من خدمات فيصل: " + d.service)); }
    else if (d.fit === "market") { route = "خارج خدماتي" + (d.market_type ? "، الأنسب: " + d.market_type : ""); card.appendChild(el("span", "tag", route)); }
    else { route = "تحتاج توضيحاً مع فيصل"; card.appendChild(el("span", "tag", route)); }
    var a = el("a", "btn wa", "أرسل الملخص لفيصل على واتساب");
    a.href = waLink(d.summary, route);
    a.rel = "noopener";
    var p = el("p", "");
    p.style.marginTop = "0.8rem";
    p.style.marginBottom = "0";
    p.appendChild(a);
    card.appendChild(p);
    log.appendChild(card);
    card.scrollIntoView({ block: "nearest" });
  }

  // Turnstile: one hidden check before the first message.
  window.f3TurnstileReady = function () {
    try {
      tsWidget = window.turnstile.render("#ts", {
        sitekey: SITEKEY,
        action: "assistant",
        appearance: "interaction-only",
        callback: function (t) { tsToken = t; tsWaiters.splice(0).forEach(function (f) { f(t); }); },
        "expired-callback": function () { tsToken = null; try { window.turnstile.reset(tsWidget); } catch (e) {} },
        "error-callback": function () { tsToken = null; tsWaiters.splice(0).forEach(function (f) { f(null); }); return true; },
      });
    } catch (e) { tsWidget = null; }
  };
  function getToken() {
    return new Promise(function (resolve) {
      if (tsToken) { var t = tsToken; tsToken = null; return resolve(t); }
      var done = false;
      function fin(t) { if (!done) { done = true; if (t) tsToken = null; resolve(t); } }
      tsWaiters.push(fin);
      setTimeout(function () { fin(null); }, 12000);
    });
  }

  async function ask(content) {
    messages.push({ role: "user", content: content });
    bubble("me", content);
    var wait = bubble("bot wait", "…");
    send.disabled = true;
    text.disabled = true;
    try {
      var body = { messages: messages };
      if (session) body.session = session;
      else {
        var token = await getToken();
        if (!token) { wait.remove(); return stop("تعذّر التحقق من المتصفح. تواصل مع فيصل مباشرة."); }
        body.turnstile = token;
      }
      var ctl = new AbortController();
      var timer = setTimeout(function () { ctl.abort(); }, 60000);
      var r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: ctl.signal });
      clearTimeout(timer);
      var d = await r.json();
      wait.remove();
      if (d.session) session = d.session;
      if (!d.ok) return stop(d.message || BUSY);
      messages.push({ role: "assistant", content: d.reply });
      bubble("bot", d.reply);
      if (d.stage === "result") { resultCard(d); form.classList.add("hide"); closed = true; return; }
      if (d.left === 0) return stop("وصلنا حد الرسائل في هذه المحادثة. تواصل مع فيصل مباشرة ونكمل معك.");
    } catch (e) {
      wait.remove();
      return stop(BUSY);
    } finally {
      if (!closed) { send.disabled = false; text.disabled = false; text.focus(); }
    }
  }

  text.addEventListener("input", function () { count.textContent = text.value.length + " / 600"; });
  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var v = text.value.trim();
    if (!v || closed || send.disabled) return;
    text.value = "";
    count.textContent = "0 / 600";
    ask(v.slice(0, 600));
  });
})();
