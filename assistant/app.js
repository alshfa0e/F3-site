// f3.sa assistant page. Talks only to the f3-assistant server; no key lives here.
(function () {
  "use strict";
  var API = "https://f3-assistant.shataya.workers.dev/api/chat";
  var SITEKEY = "0x4AAAAAAG6PInycHT1j_Dxq";
  var WA = "https://wa.me/966540694040";
  var EN = document.documentElement.lang === "en";
  var T = EN ? {
    busy: "No reply is available right now. You can contact Faisal directly.",
    verify: "The browser check did not complete. You can contact Faisal directly.",
    limit: "This conversation has reached its message limit. You can contact Faisal directly to continue.",
    waIntro: "Hello, this is a summary of my need from the f3.sa assistant:\n",
    waRoute: "\nDirection: ",
    need: "Your need",
    route: "Direction",
    mine: "Faisal's service: ",
    market: "Outside Faisal's services",
    best: ", best fit: ",
    unclear: "Needs a conversation with Faisal",
    waBtn: "Send the summary to Faisal on WhatsApp",
  } : {
    busy: "تعذّر الرد الآن. تواصل مع فيصل مباشرة.",
    verify: "تعذّر التحقق من المتصفح. تواصل مع فيصل مباشرة.",
    limit: "وصلنا حد الرسائل في هذه المحادثة. تواصل مع فيصل مباشرة ونكمل معك.",
    waIntro: "السلام عليكم، هذا ملخص حاجتي من مساعد f3.sa:\n",
    waRoute: "\nالتوجيه: ",
    need: "ملخص حاجتك",
    route: "التوجيه",
    mine: "من خدمات فيصل: ",
    market: "خارج خدماتي",
    best: "، الأنسب: ",
    unclear: "تحتاج توضيحاً مع فيصل",
    waBtn: "أرسل الملخص لفيصل على واتساب",
  };
  // The server always names a service in Arabic; the English page shows its English name.
  var SERVICE_EN = {
    "الفحص المبدئي للموقع أو المتجر": "Initial website or store check",
    "إصلاح الموقع أو المتجر": "Website or store repair",
    "تصميم المواقع والمتاجر الإلكترونية": "Website and online store design",
    "الصيانة والدعم الفني": "Maintenance and technical support",
    "تحسين الظهور في خرائط Google": "Google Maps visibility",
    "بلاغات التعليقات المسيئة في Google": "Reporting abusive Google reviews",
    "تحليل بيانات المبيعات": "Sales data analysis",
    "أتمتة الأعمال والمساعد الذكي": "Business automation and AI assistants",
    "تأسيس شركة يشغّلها وكلاء الذكاء الاصطناعي": "Setting up a company run by AI agents",
    "منظومة تشغيل وكلاء الذكاء الاصطناعي وحوكمتهم": "Operations and governance setup for AI agents",
    "فحص جاهزية تشغيل الذكاء الاصطناعي": "AI operations readiness check",
    "دراسة الجدوى": "Feasibility study",
    "دراسة السوق والمنافسين": "Market and competitor study",
    "خطة تطوير الأعمال": "Business development plan",
    "تصميم البرامج التدريبية": "Training programme design",
  };
  var BUSY = T.busy;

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
  var tsAsked = false;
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
    var body = T.waIntro + summary + (route ? T.waRoute + route : "");
    return WA + "?text=" + encodeURIComponent(body.slice(0, 900));
  }
  function resultCard(d) {
    var card = el("div", "card");
    card.setAttribute("dir", "auto");
    card.appendChild(el("h2", "", T.need));
    card.appendChild(el("p", "", d.summary));
    card.appendChild(el("h2", "", T.route));
    var route = "";
    if (d.fit === "mine" && d.service) { route = EN ? (SERVICE_EN[d.service] || d.service) : d.service; card.appendChild(el("span", "tag", T.mine + route)); }
    else if (d.fit === "market") { route = T.market + (d.market_type ? T.best + d.market_type : ""); card.appendChild(el("span", "tag", route)); }
    else { route = T.unclear; card.appendChild(el("span", "tag", route)); }
    var a = el("a", "btn wa", T.waBtn);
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
    if (tsWidget !== null) return;
    try {
      tsWidget = window.turnstile.render("#ts", {
        sitekey: SITEKEY,
        action: "assistant",
        appearance: "interaction-only",
        language: EN ? "en" : "ar",
        // The check sometimes asks the visitor to tick a box: give them time to do it.
        "before-interactive-callback": function () { tsAsked = true; },
        callback: function (t) { tsToken = t; tsWaiters.splice(0).forEach(function (f) { f(t); }); },
        "expired-callback": function () { tsToken = null; try { window.turnstile.reset(tsWidget); } catch (e) {} },
        "error-callback": function () { tsToken = null; tsWaiters.splice(0).forEach(function (f) { f(null); }); return true; },
      });
    } catch (e) { tsWidget = null; }
  };
  // If the check's file finished loading before this one, its own call was missed.
  if (window.turnstile) window.f3TurnstileReady();
  function getToken() {
    return new Promise(function (resolve) {
      if (tsToken) { var t = tsToken; tsToken = null; return resolve(t); }
      var done = false;
      function fin(t) { if (!done) { done = true; if (t) tsToken = null; resolve(t); } }
      tsWaiters.push(fin);
      setTimeout(function () {
        if (!tsAsked) return fin(null);
        setTimeout(function () { fin(null); }, 100000);
      }, 20000);
    });
  }

  async function ask(content) {
    messages.push({ role: "user", content: content });
    bubble("me", content);
    var wait = bubble("bot wait", "…");
    send.disabled = true;
    text.disabled = true;
    try {
      var body = { messages: messages, lang: EN ? "en" : "ar" };
      if (session) body.session = session;
      else {
        var token = await getToken();
        if (!token) { wait.remove(); return stop(T.verify); }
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
      if (d.left === 0) return stop(T.limit);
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

  // Arriving from the home page: the visitor already pressed a choice or the send button there.
  var first = null;
  try { first = sessionStorage.getItem("f3-ask"); sessionStorage.removeItem("f3-ask"); } catch (e) { first = null; }
  if (first && first.trim()) ask(first.trim().slice(0, 600));
})();
