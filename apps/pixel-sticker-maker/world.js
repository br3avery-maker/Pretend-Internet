/* Melody's Pretend Internet - shared world glue.
   One small file every room loads. It remembers which rooms have been opened,
   collects one star sticker for each new room, and gives every page a way home. */
(function () {
  "use strict";

  var KEY = "melody_world_v1";
  var mem = null;

  function blank() {
    var t = Date.now();
    return { v: 1, name: "", visited: {}, stars: 0, firstAt: t, lastAt: t, last: "" };
  }

  function read() {
    try {
      var raw = window.localStorage.getItem(KEY);
      if (!raw) return mem;
      var s = JSON.parse(raw);
      if (!s || typeof s !== "object" || !s.visited || typeof s.visited !== "object") return mem;
      return s;
    } catch (e) {
      return mem;
    }
  }

  function write(s) {
    mem = s;
    try {
      window.localStorage.setItem(KEY, JSON.stringify(s));
    } catch (e) {
      /* private mode / full quota: keep it in memory for this page */
    }
  }

  var state = read();
  if (!state) state = blank();

  var place = String(window.__MELODY_PLACE || "");
  var home = String(window.__MELODY_HOME || "index.html");

  if (place) {
    var seen = state.visited[place];
    if (!seen) {
      state.visited[place] = { t: Date.now(), n: 1 };
    } else {
      seen.t = Date.now();
      seen.n = (seen.n || 1) + 1;
    }
    state.stars = Object.keys(state.visited).length;
    state.last = place;
    state.lastAt = Date.now();
    write(state);
  }

  function addStyles() {
    if (document.getElementById("melody-home-style")) return;
    var css =
      "#melody-home-btn{position:fixed;left:8px;top:8px;z-index:2147483000;" +
      "display:inline-flex;align-items:center;gap:5px;min-height:36px;padding:5px 11px;" +
      "border-radius:999px;background:rgba(13,13,16,.88);border:1px solid #ff1493;" +
      "color:#ffc2e0;font:800 11px/1.1 system-ui,-apple-system,\"Segoe UI\",Roboto,sans-serif;" +
      "letter-spacing:.07em;text-decoration:none;opacity:.68;" +
      "box-shadow:0 2px 10px rgba(0,0,0,.55);touch-action:manipulation;" +
      "-webkit-tap-highlight-color:transparent;transition:opacity .15s ease}" +
      "#melody-home-btn:hover,#melody-home-btn:focus-visible,#melody-home-btn:active{opacity:1}" +
      "#melody-home-btn .melody-star{color:#ff1493;font-size:13px;line-height:1}" +
      "@media (prefers-reduced-motion:reduce){#melody-home-btn{transition:none}}";
    var el = document.createElement("style");
    el.id = "melody-home-style";
    el.textContent = css;
    (document.head || document.documentElement).appendChild(el);
  }

  function addButton() {
    if (document.getElementById("melody-home-btn")) return;
    addStyles();
    var a = document.createElement("a");
    a.id = "melody-home-btn";
    a.href = home;
    a.setAttribute("aria-label", "Back to the Pretend Internet home page");
    var star = document.createElement("span");
    star.className = "melody-star";
    star.setAttribute("aria-hidden", "true");
    star.textContent = "\u2605";
    var label = document.createElement("span");
    label.textContent = "HOME";
    a.appendChild(star);
    a.appendChild(label);
    (document.body || document.documentElement).appendChild(a);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", addButton);
  } else {
    addButton();
  }

  window.MelodyWorld = {
    key: KEY,
    get: function () {
      state = read() || state;
      return state;
    },
    save: function (s) {
      write(s);
      state = s;
    },
    home: home,
    place: place
  };
})();
