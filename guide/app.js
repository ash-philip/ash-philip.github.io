/* Renders the guide from steps.js. Progress and choices are saved in this browser only. */
(function () {
  var STEPS = window.STEPS, INTRO = window.INTRO;
  var KEY = "cleaning-guide-v3";
  var S = { step: 1, tool: "py", dialect: "pg", done: {}, checks: {} };

  try {
    var saved = JSON.parse(localStorage.getItem(KEY) || "null");
    if (saved) for (var k in saved) S[k] = saved[k];
  } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  function fromHash() {
    var m = /^#step-(\d+)$/.exec(location.hash);
    if (m) { var n = +m[1]; if (n >= 1 && n <= STEPS.length) S.step = n; }
  }
  fromHash();

  function el(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  }
  // Escape HTML, then turn `code` and **bold** into tags.
  function md(s) {
    var t = String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    return t.replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
  }
  function rich(tag, cls, s) { var e = el(tag, cls); e.innerHTML = md(s); return e; }

  function go(n) {
    S.step = n; save();
    if (location.hash !== "#step-" + n) history.replaceState(null, "", "#step-" + n);
    render();
    window.scrollTo({ top: 0 });
  }

  function seg(options, value, onPick) {
    var w = el("div", "seg");
    options.forEach(function (o) {
      var b = el("button", null, o[1]); b.type = "button";
      b.setAttribute("aria-pressed", o[0] === value ? "true" : "false");
      b.addEventListener("click", function () { onPick(o[0]); });
      w.appendChild(b);
    });
    return w;
  }

  function copyText(text, btn) {
    function ok() { btn.textContent = "Copied"; setTimeout(function () { btn.textContent = "Copy"; }, 1400); }
    function fallback() {
      var t = document.createElement("textarea");
      t.value = text; t.style.position = "fixed"; t.style.opacity = "0";
      document.body.appendChild(t); t.select();
      try { document.execCommand("copy"); ok(); } catch (e) { btn.textContent = "Select and copy"; }
      document.body.removeChild(t);
    }
    try { navigator.clipboard.writeText(text).then(ok, fallback); } catch (e) { fallback(); }
  }

  function renderRail() {
    var ol = document.getElementById("steps"); ol.textContent = "";
    var count = 0;
    STEPS.forEach(function (s, i) {
      var n = i + 1; if (S.done[n]) count++;
      var li = el("li", "step" + (S.step === n ? " on" : "") + (S.done[n] ? " done" : ""));
      var b = el("button", "go"); b.type = "button";
      b.appendChild(el("span", "num", String(n)));
      b.appendChild(el("span", "ttl", s.title));
      if (S.step === n) b.setAttribute("aria-current", "step");
      b.addEventListener("click", function () { go(n); });
      var cb = document.createElement("input");
      cb.type = "checkbox"; cb.checked = !!S.done[n];
      cb.setAttribute("aria-label", "Mark step " + n + " done");
      cb.addEventListener("change", function () { S.done[n] = cb.checked; save(); renderRail(); });
      li.appendChild(b); li.appendChild(cb); ol.appendChild(li);
    });
    document.getElementById("pf").style.width = (count * 100 / STEPS.length) + "%";
    document.getElementById("pt").textContent = count + " of " + STEPS.length + " steps done";
  }

  function codeFor(p) {
    // returns {text, label, remark} for the current tool, or null for Excel
    if (S.tool === "py") return { text: p.py, label: "Python (pandas)", remark: p.pynote };
    if (p.sql) return { text: p.sql, label: "SQL (PostgreSQL and MySQL)", remark: p.note };
    var d = S.dialect;
    return {
      text: p[d],
      label: d === "pg" ? "SQL (PostgreSQL)" : "SQL (MySQL 8+)",
      remark: (d === "pg" ? p.pgnote : p.mynote) || p.note
    };
  }

  function renderMain() {
    var m = document.getElementById("main"); m.textContent = "";
    var n = S.step, s = STEPS[n - 1];

    var head = el("header");
    head.appendChild(el("div", "eyebrow", "Step " + String(n).padStart(2, "0") + " of " + STEPS.length));
    var h = el("h1");
    var words = s.title.split(" ");
    var last = words.pop();
    h.appendChild(document.createTextNode(words.length ? words.join(" ") + " " : ""));
    h.appendChild(el("span", "grad", last));
    head.appendChild(h);
    var when = el("div", "notice");
    when.appendChild(el("b", null, "You will notice this when"));
    when.appendChild(document.createTextNode(s.notice));
    head.appendChild(when);
    m.appendChild(head);

    if (n === 1) m.appendChild(el("p", "intro", INTRO));

    var ctrl = el("section", "ctrl");
    var g1 = el("div", "cg"); g1.appendChild(el("label", null, "Tool"));
    g1.appendChild(seg([["py", "Python"], ["sql", "SQL"], ["xl", "Excel"]], S.tool, function (v) { S.tool = v; save(); render(); }));
    var g2 = el("div", "cg" + (S.tool === "sql" ? "" : " hidden")); g2.appendChild(el("label", null, "Database"));
    g2.appendChild(seg([["pg", "PostgreSQL"], ["my", "MySQL"]], S.dialect, function (v) { S.dialect = v; save(); render(); }));
    ctrl.appendChild(g1); ctrl.appendChild(g2); m.appendChild(ctrl);

    s.problems.forEach(function (p) {
      var card = el("section", "block"); card.id = "p-" + p.id.replace(".", "-");
      var top = el("div", "block-top");
      top.appendChild(el("span", "lab", p.id));
      if (p.req) top.appendChild(el("span", "req", "Required"));
      card.appendChild(top);
      card.appendChild(el("h3", null, p.title));
      card.appendChild(rich("p", "prob", p.prob));
      var fx = el("p", "fix"); fx.appendChild(el("b", null, "The fix: "));
      var fxs = el("span"); fxs.innerHTML = md(p.fix); fx.appendChild(fxs); card.appendChild(fx);

      if (S.tool === "xl") {
        var ol = el("ol", "ol");
        p.xl.forEach(function (t) { ol.appendChild(rich("li", null, t)); });
        card.appendChild(ol);
      } else {
        var c = codeFor(p);
        var wrap = el("div", "codewrap");
        var bar = el("div", "codebar"); bar.appendChild(el("span", null, c.label));
        var cp = el("button", "copy", "Copy"); cp.type = "button";
        cp.addEventListener("click", function () { copyText(c.text, cp); });
        bar.appendChild(cp);
        var pre = el("pre"); pre.appendChild(el("code", null, c.text));
        wrap.appendChild(bar); wrap.appendChild(pre); card.appendChild(wrap);
        if (c.remark) card.appendChild(el("p", "remark", c.remark));
      }

      var sr = el("div", "srch"); sr.appendChild(el("span", "k", "Search for"));
      p.srch.forEach(function (q) { sr.appendChild(el("span", "q", q)); });
      card.appendChild(sr);
      m.appendChild(card);
    });

    var two = el("div", "two");
    var w = el("section", "card warn watch"); w.appendChild(el("h3", null, "Watch out for"));
    var wl = el("ul");
    s.watch.forEach(function (x) {
      var li = el("li"); li.appendChild(rich("b", null, x.what)); li.appendChild(rich("span", null, x.why)); wl.appendChild(li);
    });
    w.appendChild(wl);
    var d = el("section", "card"); d.appendChild(el("h3", null, "You are done when"));
    var dl = el("ul");
    s.done.forEach(function (t, i) {
      var li = el("li"), lab = el("label"), cb = document.createElement("input");
      cb.type = "checkbox";
      var k = n + "-" + i; cb.checked = !!S.checks[k];
      cb.addEventListener("change", function () { S.checks[k] = cb.checked; save(); });
      lab.appendChild(cb); lab.appendChild(el("span", null, t)); li.appendChild(lab); dl.appendChild(li);
    });
    d.appendChild(dl);
    two.appendChild(w); two.appendChild(d); m.appendChild(two);

    var pn = el("div", "pn");
    var prev = el("button", null, n > 1 ? "\u2039 " + STEPS[n - 2].title : ""); prev.type = "button";
    var next = el("button", null, n < STEPS.length ? STEPS[n].title + " \u203A" : "Start over \u21BA"); next.type = "button";
    if (n > 1) prev.addEventListener("click", function () { go(n - 1); }); else prev.classList.add("hidden");
    if (n < STEPS.length) next.addEventListener("click", function () { go(n + 1); });
    else next.addEventListener("click", function () { go(1); });
    pn.appendChild(prev); pn.appendChild(next); m.appendChild(pn);
  }

  function render() { renderRail(); renderMain(); }

  document.getElementById("reset").addEventListener("click", function () {
    S.done = {}; S.checks = {}; save(); render();
  });
  window.addEventListener("hashchange", function () { fromHash(); save(); render(); });
  render();
})();
