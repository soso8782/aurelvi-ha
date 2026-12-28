/* OpenPanel feature suite. Independently implemented against public APIs. MIT. */
(function (root) {
  "use strict";
  function node(tag, className, text) {
    var n = document.createElement(tag);
    if (className) n.className = className;
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function tr(key, vars) {
    return root.AurelviI18n ? root.AurelviI18n.t(key, vars) : key;
  }
  function uiLocale() {
    return (root.AurelviI18n && root.AurelviI18n.getLanguage()) || "sk-SK";
  }
  /* Static text: kept in sync by AurelviI18n.apply() through data-i18n. */
  function tnode(tag, className, key) {
    var n = node(tag, className, tr(key));
    n.setAttribute("data-i18n", key);
    return n;
  }
  function button(text, fn, className) {
    var n = node("button", className || "feature-button", text);
    n.type = "button";
    n.addEventListener("click", fn);
    return n;
  }
  function tbutton(key, fn, className) {
    var n = button(tr(key), fn, className);
    n.setAttribute("data-i18n", key);
    return n;
  }
  function httpUrl(value) {
    try {
      var u = new URL(value);
      return /^(http:|https:)$/.test(u.protocol) && !u.username && !u.password
        ? u.href
        : null;
    } catch (e) {
      return null;
    }
  }
  function topic(value) {
    return typeof value === "string" &&
      value.length > 0 &&
      value.length <= 256 &&
      !/[+#\x00]/.test(value)
      ? value
      : null;
  }
  function color(value, fallback) {
    return /^#[0-9a-f]{3,8}$/i.test(value || "") ? value : fallback;
  }
  function shade(hex, amount) {
    var n = parseInt(hex.slice(1), 16),
      a = [];
    for (var s = 16; s >= 0; s -= 8) {
      var c = (n >> s) & 255;
      a.push(
        Math.round(c + (amount > 0 ? (255 - c) * amount : c * amount))
          .toString(16)
          .padStart(2, "0"),
      );
    }
    return "#" + a.join("");
  }
  var palettes = {
    cream: ["#eee8db", "#565144"],
    creamLed: ["#eee8db", "#565144"],
    "warm-minimal": ["#eae2d3", "#514735"],
    "nordic-oak": ["#e8d8bf", "#55452e"],
    "classic-study": ["#d1bb97", "#493b28"],
    "vintage-amber": ["#dbc49a", "#5d421d"],
    japandi: ["#e2ddcc", "#555345"],
    "tech-loft": ["#dbe3e7", "#3b4e59"],
    "pop-studio": ["#efd8df", "#6c4353"],
    industrial: ["#b7bfbc", "#303c38"],
    "art-deco": ["#303936", "#e5c67a"],
    coastal: ["#d9e5e3", "#3a6469"],
    cyberpunk: ["#242337", "#cdbae8"],
    "gallery-white": ["#f0f0eb", "#494d44"],
    "scandi-night": ["#293330", "#dce6dc"],
    "moody-lounge": ["#39302e", "#eaded5"],
    terracotta: ["#e2c5b6", "#6a4636"],
    "emerald-study": ["#263b33", "#d4e4d8"],
    "deep-ocean": ["#243844", "#c4dce8"],
    "blush-boudoir": ["#ead1d3", "#715155"],
    "wood-carve": ["#d7ba92", "#60482c"],
    "hifi-90": ["#cbd0cd", "#343c37"],
    "hifi-steel": ["#d6dce0", "#424e56"],
    "rocker-white": ["#eeeae0", "#555248"],
    "paddle-decora": ["#e1e2dd", "#4f5650"],
    "walnut-brass": ["#654c3b", "#eeddb4"],
    "toggle-white": ["#f0ecdf", "#595448"],
    "neon-pill": ["#30313c", "#d7d9ef"],
    "neon-white": ["#e2e6f1", "#4a5279"],
    tech: ["#d4dce2", "#3d4e5b"],
    white: ["#f0f0eb", "#444a42"],
    techLed: ["#cad8df", "#354c5b"],
    "carbon-weave": ["#282d2b", "#e0e5dc"],
  };
  function create(ctx) {
    var N = ctx.Native,
      P = ctx.P,
      extraTopics = [],
      alarmStates = Object.create(null),
      notification = null,
      notificationQueue = [],
      notificationTimer,
      weather = null,
      weatherByEntity = Object.create(null),
      weatherPending = false,
      weatherAt = 0,
      requests = Object.create(null),
      requestId = 0;
    var cameraIndex = Object.create(null),
      cameraImage = null,
      cameraEntity = null,
      cameraSrc = "",
      cameraRepeat,
      media = { state: "idle", volume: 1, muted: false },
      clockAlarm = { enabled: false, hour: 7, minute: 0 },
      ringing = false,
      alarmPin = "";
    var maAuth = null,
      maSocket = null,
      maReady = false,
      maPending = Object.create(null),
      maSerial = 0,
      maTimer,
      maItems = [],
      maPlayers = [],
      maPlayer = "",
      maQuery = "",
      maCategory = "tracks",
      maError = "",
      maConnecting = false,
      maPath = null;
    var sensorData = {},
      motion = false,
      motionTimer,
      infoTimer,
      lastReadouts = 0,
      pendingVisual = Object.create(null),
      sendspin = null,
      deferredNotification = null,
      renderedAlarmPage = null;
    function publish(suffix, doc, retained) {
      var c = ctx.client();
      if (c && ctx.online())
        return c.publish(ctx.prefix() + "/" + suffix, doc, !!retained);
      return false;
    }
    function safeRender() {
      if (
        ctx.page() &&
        ["clock", "weather", "camera", "music", "alarm"].indexOf(
          ctx.page().type,
        ) >= 0
      )
        ctx.render();
    }
    function applyTheme(name) {
      var p = palettes[name] || palettes.cream,
        bg = p[0],
        dark = parseInt(bg.slice(1, 3), 16) < 100;
      document.body.classList.toggle("dark", dark);
      var style = document.documentElement.style;
      style.setProperty("--bg", bg);
      style.setProperty("--ink", p[1]);
      style.setProperty("--muted", dark ? "#aab5b0" : "#787363");
      style.setProperty("--led", dark ? "#90d79d" : "#318743");
      style.setProperty("--surface-hi", shade(bg, 0.12));
      style.setProperty("--surface-lo", shade(bg, -0.06));
      style.setProperty("--shadow", shade(bg, -0.15));
      style.setProperty("--highlight", shade(bg, 0.22));
      style.setProperty("--surface-border", shade(bg, -0.05));
    }
    function backendRequest(path, method, body, callback) {
      if (!N || !N.haRequest) {
        callback(null, tr("panel.weather.ha_not_connected"));
        return;
      }
      var id = "ha-" + ++requestId;
      var timer = setTimeout(function () {
        var item = requests[id];
        if (item) {
          delete requests[id];
          item.callback(null, tr("panel.weather.ha_no_response"));
        }
      }, 15000);
      requests[id] = { callback: callback, timer: timer };
      N.haRequest(id, path, method || "GET", JSON.stringify(body || {}));
    }
    function weatherEntity() {
      var p = ctx.page() || {},
        d = ctx.device(),
        s = ctx.settings();
      return (
        (p.weather || {}).entity ||
        d.weatherEntity ||
        (d.weather || {}).entity ||
        s.weatherEntity
      );
    }
    function refreshWeather(force) {
      var entity = weatherEntity(),
        s = ctx.settings();
      if (weatherPending || !/^weather\.[a-z0-9_]+$/i.test(entity || ""))
        return;
      if (!s.haUrl || !s.haToken) return;
      if (
        !force &&
        Date.now() - weatherAt <
          Math.max(
            30000,
            Number((ctx.device().weather || {}).refreshS || 600) * 1000,
          )
      )
        return;
      weatherPending = true;
      weatherAt = Date.now();
      backendRequest(
        "/api/states/" + encodeURIComponent(entity),
        "GET",
        {},
        function (data, error) {
          weatherPending = false;
          if (error) {
            if (!weather) weather = { error: error };
            safeRender();
            return;
          }
          weather = {
            entity: entity,
            condition: data.state,
            attributes: data.attributes || {},
            ts: Date.now(),
            forecast: [],
          };
          safeRender();
          backendRequest(
            "/api/services/weather/get_forecasts?return_response",
            "POST",
            { entity_id: entity, type: "daily" },
            function (result) {
              if (result && weather && weather.entity === entity) {
                var response = result.service_response || result;
                weather.forecast = (
                  (response[entity] || {}).forecast || []
                ).slice(0, 5);
                safeRender();
              }
            },
          );
        },
      );
    }
    function conditionLabel(condition) {
      var key = "panel.weather.condition_" + String(condition).replace(/-/g, "_");
      return root.AurelviI18n && root.AurelviI18n.has(key) ? tr(key) : undefined;
    }
    function renderWeather(surface) {
      var entity = weatherEntity();
      if (weatherByEntity[entity]) weather = weatherByEntity[entity];
      else if (weather && weather.entity && weather.entity !== entity)
        weather = null;
      var box = node("div", "weather-page");
      surface.appendChild(box);
      if (!weather || weather.error) {
        box.appendChild(ctx.glyph("weather"));
        box.appendChild(
          node(
            "h2",
            "",
            (weather && weather.error) || tr("panel.weather.not_configured"),
          ),
        );
        box.appendChild(
          node(
            "p",
            "hint",
            tr("panel.weather.not_configured_hint"),
          ),
        );
        box.appendChild(button(tr("common.settings"), ctx.openSettings));
        refreshWeather(false);
        return;
      }
      var a = weather.attributes || weather,
        temperature =
          a.temperature !== undefined ? a.temperature : weather.temperature;
      box.appendChild(ctx.glyph("weather"));
      box.appendChild(
        node(
          "div",
          "weather-temp",
          temperature === undefined
            ? "—"
            : Math.round(Number(temperature)) + (a.temperature_unit || "°C"),
        ),
      );
      box.appendChild(
        node(
          "h2",
          "weather-condition",
          conditionLabel(weather.condition) || weather.condition || tr("panel.weather.title"),
        ),
      );
      var details = [];
      if (a.humidity !== undefined)
        details.push(tr("panel.weather.humidity", { value: a.humidity }));
      if (a.wind_speed !== undefined)
        details.push(
          tr("panel.weather.wind", { speed: a.wind_speed, unit: a.wind_speed_unit || "" }),
        );
      box.appendChild(node("p", "hint", details.join(" · ")));
      var forecast = node("div", "forecast-row");
      (weather.forecast || []).slice(0, 5).forEach(function (f) {
        var card = node("div", "forecast-day"),
          date = new Date(f.datetime);
        card.appendChild(
          node(
            "span",
            "",
            isNaN(date.getTime())
              ? ""
              : date.toLocaleDateString(uiLocale(), { weekday: "short" }),
          ),
        );
        card.appendChild(ctx.glyph("weather"));
        card.appendChild(
          node(
            "strong",
            "",
            String(
              f.temperature === undefined ? "—" : Math.round(f.temperature),
            ) + "°",
          ),
        );
        if (f.templow !== undefined)
          card.appendChild(node("small", "hint", Math.round(f.templow) + "°"));
        forecast.appendChild(card);
      });
      box.appendChild(forecast);
      var refresh = button(tr("panel.weather.refresh"), function () {
        refreshWeather(true);
      });
      box.appendChild(refresh);
      box.appendChild(
        node(
          "small",
          "hint",
          tr("panel.weather.updated", {
            time: new Date(weather.ts || Date.now()).toLocaleTimeString(uiLocale(), {
              hour: "2-digit",
              minute: "2-digit",
            }),
          }),
        ),
      );
      refreshWeather(false);
    }
    function svgElement(tag, attrs) {
      var e = document.createElementNS("http://www.w3.org/2000/svg", tag);
      Object.keys(attrs).forEach(function (k) {
        e.setAttribute(k, String(attrs[k]));
      });
      return e;
    }
    // Original "atelier" dress-watch dials: sunburst dial, applied batons, faceted hands, date window.
    var LUXURY_DIALS = {
      "luxury-midnight": {dial: ["#2b4170", "#0a1324"], ray: "#ffffff", metal: ["#fbf0c6", "#d8b45c", "#8f6a1f", "#f0d98f"], facet: "#7a5a19", ink: "#e9d79f", second: "#b3202a", lume: "#f3efe1"},
      "luxury-graphite": {dial: ["#44484e", "#121315"], ray: "#ffffff", metal: ["#ffffff", "#c3c9d0", "#6b737c", "#e4e8ec"], facet: "#5d646c", ink: "#dfe3e7", second: "#c7372f", lume: "#eef2ee"},
      "luxury-ivory": {dial: ["#fbf6ea", "#e2d5b8"], ray: "#5b4520", metal: ["#fbf0c6", "#d1a94f", "#8a641c", "#eed58a"], facet: "#7a5714", ink: "#4a3a1c", second: "#1f3f78", lume: "#fffdf6"},
    };
    var luxurySerial = 0;
    function luxuryClock(now, v, locale) {
      // Gradient ids must be unique: Studio can show several dials in one document.
      var uid = "lx" + ++luxurySerial + "-", C = 120, svg = svgElement("svg", {
        viewBox: "0 0 240 240",
        class: "analog-clock luxury-clock",
        role: "img",
        "aria-label": now.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }),
      });
      function add(parent, tag, attrs) { var e = svgElement(tag, attrs); parent.appendChild(e); return e; }
      function polar(r, deg) { var a = (deg * Math.PI) / 180; return [C + r * Math.sin(a), C - r * Math.cos(a)]; }
      var defs = add(svg, "defs", {});
      var dial = add(defs, "radialGradient", { id: uid + "dial", cx: "50%", cy: "45%", r: "60%" });
      add(dial, "stop", { offset: "0%", "stop-color": v.dial[0] });
      add(dial, "stop", { offset: "100%", "stop-color": v.dial[1] });
      var metal = add(defs, "linearGradient", { id: uid + "metal", x1: "0", y1: "0", x2: "1", y2: "1" });
      v.metal.forEach(function (c, i) { add(metal, "stop", { offset: Math.round((i * 100) / (v.metal.length - 1)) + "%", "stop-color": c }); });
      var glass = add(defs, "linearGradient", { id: uid + "glass", x1: "0", y1: "0", x2: "0", y2: "1" });
      add(glass, "stop", { offset: "0%", "stop-color": "#ffffff", "stop-opacity": 0.11 });
      add(glass, "stop", { offset: "100%", "stop-color": "#ffffff", "stop-opacity": 0 });
      var shadow = add(defs, "filter", { id: uid + "shadow", x: "-20%", y: "-20%", width: "140%", height: "140%" });
      add(shadow, "feDropShadow", { dx: 1.4, dy: 2.2, stdDeviation: 1.3, "flood-color": "#000000", "flood-opacity": 0.45 });
      // Case, polished bezel, inner flange and dial.
      add(svg, "circle", { cx: C, cy: C, r: 119, fill: "url(#" + uid + "metal)" });
      add(svg, "circle", { cx: C, cy: C, r: 113.5, fill: "none", stroke: v.facet, "stroke-width": 0.8, opacity: 0.7 });
      add(svg, "circle", { cx: C, cy: C, r: 112, fill: v.dial[1] });
      add(svg, "circle", { cx: C, cy: C, r: 108, fill: "url(#" + uid + "dial)" });
      var rays = add(svg, "g", { stroke: v.ray, "stroke-width": 0.5, opacity: 0.07 });
      for (var r = 0; r < 120; r++) {
        var a = polar(10, r * 3), b = polar(106, r * 3);
        add(rays, "line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], opacity: r % 2 ? 0.45 : 1 });
      }
      // Railway minute track.
      var track = add(svg, "g", { stroke: v.ink, "stroke-linecap": "round" });
      add(svg, "circle", { cx: C, cy: C, r: 104.5, fill: "none", stroke: v.ink, "stroke-width": 0.4, opacity: 0.55 });
      add(svg, "circle", { cx: C, cy: C, r: 99.5, fill: "none", stroke: v.ink, "stroke-width": 0.4, opacity: 0.55 });
      for (var m = 0; m < 60; m++) {
        if (m % 5 === 0) continue;
        var p1 = polar(100, m * 6), p2 = polar(104, m * 6);
        add(track, "line", { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], "stroke-width": 0.7, opacity: 0.8 });
      }
      // Applied faceted batons with a lume insert; doubled at 12, date window at 3.
      var indices = add(svg, "g", { filter: "url(#" + uid + "shadow)" });
      for (var h = 0; h < 12; h++) {
        if (h === 3) continue;
        var g = add(indices, "g", { transform: "rotate(" + h * 30 + " " + C + " " + C + ")" });
        (h === 0 ? [-4.2, 4.2] : [0]).forEach(function (dx) {
          var w = h % 3 === 0 ? 5.2 : 4.2, len = h % 3 === 0 ? 19 : 15;
          add(g, "rect", { x: C + dx - w / 2, y: C - 97, width: w, height: len, rx: 0.8, fill: "url(#" + uid + "metal)" });
          add(g, "rect", { x: C + dx, y: C - 97, width: w / 2, height: len, fill: v.facet, opacity: 0.35 });
          add(g, "rect", { x: C + dx - w / 6, y: C - 95, width: w / 3, height: len - 5, rx: 0.4, fill: v.lume, opacity: 0.85 });
        });
      }
      // Signature and weekday.
      add(svg, "text", { x: C, y: 70, "text-anchor": "middle", fill: v.ink, "font-family": "serif", "font-size": 10, "letter-spacing": 3 }).textContent = "AURELVI";
      add(svg, "text", { x: C, y: 79, "text-anchor": "middle", fill: v.ink, "font-family": "serif", "font-size": 4.6, "letter-spacing": 2.4, opacity: 0.8 }).textContent = "ATELIER";
      add(svg, "text", { x: C, y: 168, "text-anchor": "middle", fill: v.ink, "font-family": "serif", "font-size": 6, "letter-spacing": 2, opacity: 0.85 }).textContent = now.toLocaleDateString(locale, { weekday: "long" }).toUpperCase();
      // Date window with a polished frame.
      add(svg, "rect", { x: 152, y: 111, width: 21, height: 18, rx: 1.6, fill: "url(#" + uid + "metal)" });
      add(svg, "rect", { x: 154, y: 113, width: 17, height: 14, rx: 0.8, fill: "#f9f6ee" });
      add(svg, "text", { x: 162.5, y: 123.6, "text-anchor": "middle", fill: "#1c1a16", "font-family": "serif", "font-size": 10.5, "font-weight": 600 }).textContent = String(now.getDate());
      // Dauphine hands: two facets each, so light seems to fall from the upper left.
      var hands = add(svg, "g", { filter: "url(#" + uid + "shadow)" });
      function dauphine(deg, length, width, tail) {
        var g = add(hands, "g", { transform: "rotate(" + deg + " " + C + " " + C + ")" });
        add(g, "polygon", { points: [C, C - length, C - width, C - length * 0.22, C, C + tail].join(" "), fill: "url(#" + uid + "metal)" });
        add(g, "polygon", { points: [C, C - length, C + width, C - length * 0.22, C, C + tail].join(" "), fill: v.facet });
        add(g, "polygon", { points: [C, C - length + 7, C - width * 0.38, C - length * 0.42, C + width * 0.38, C - length * 0.42].join(" "), fill: v.lume, opacity: 0.9 });
      }
      var seconds = now.getSeconds(), minutes = now.getMinutes() + seconds / 60;
      dauphine(((now.getHours() % 12) + minutes / 60) * 30, 58, 6.2, 11);
      dauphine(minutes * 6, 90, 4.8, 13);
      var sec = add(hands, "g", { transform: "rotate(" + seconds * 6 + " " + C + " " + C + ")" });
      add(sec, "line", { x1: C, y1: C + 24, x2: C, y2: C - 99, stroke: v.second, "stroke-width": 1.1, "stroke-linecap": "round" });
      add(sec, "circle", { cx: C, cy: C + 19, r: 3.2, fill: v.second });
      add(svg, "circle", { cx: C, cy: C, r: 5.2, fill: "url(#" + uid + "metal)" });
      add(svg, "circle", { cx: C, cy: C, r: 2, fill: v.second });
      // Sapphire glass reflection.
      var clip = add(defs, "clipPath", { id: uid + "clip" });
      add(clip, "circle", { cx: C, cy: C, r: 108 });
      add(svg, "ellipse", { cx: 96, cy: 64, rx: 96, ry: 50, transform: "rotate(-24 96 64)", fill: "url(#" + uid + "glass)", "clip-path": "url(#" + uid + "clip)", "pointer-events": "none" });
      return svg;
    }
    function renderClock(surface) {
      var d = ctx.device(),
        box = node("div", "clock-page"),
        now = new Date();
      surface.appendChild(box);
      var clockTheme = ctx.sleeping() ? (d.screensaverTheme || d.clockTheme) : d.clockTheme;
      var locale = d.clockLanguage || "en-GB";
      if (!/^[a-z]{2}(?:-[A-Z]{2})?$/.test(locale)) locale="en-GB";
      var clockSkin=(window.AurelviSkins || []).find(function(item){return item.id===clockTheme;});
      if(clockSkin){box.style.background=clockSkin.bg;box.style.color=clockSkin.ink;box.style.setProperty("--ink",clockSkin.ink);box.style.setProperty("--bg",clockSkin.bg);}
      box.style.setProperty("--clock-date-size",Math.max(8,Math.min(32,Number(d.clockDateSize)||13))+"px");
      if (clockTheme && clockTheme !== "match-app" && clockTheme !== "custom")
        box.dataset.clockTheme=clockTheme;
      if (d.clockAppearance === "dark") box.classList.add("clock-dark");
      box.style.setProperty("--clock-accent", color(d.clockAccent, "#318743"));
      var luxury = LUXURY_DIALS[d.clockFace];
      if (luxury) {
        box.classList.add("clock-luxury");
        box.appendChild(luxuryClock(now, luxury, locale));
      } else if (d.clockFace === "analog") {
        var svg = svgElement("svg", {
          viewBox: "0 0 240 240",
          class: "analog-clock",
          "aria-label": now.toLocaleTimeString(locale, {
            hour: "2-digit",
            minute: "2-digit",
          }),
        });
        svg.appendChild(
          svgElement("circle", {
            cx: 120,
            cy: 120,
            r: 110,
            class: "clock-face",
          }),
        );
        for (var i = 0; i < 12; i++) {
          var angle = (i * Math.PI) / 6;
          svg.appendChild(
            svgElement("line", {
              x1: 120 + 91 * Math.sin(angle),
              y1: 120 - 91 * Math.cos(angle),
              x2: 120 + 99 * Math.sin(angle),
              y2: 120 - 99 * Math.cos(angle),
              class: "clock-mark",
            }),
          );
        }
        function hand(degrees, length, width, className) {
          var angle = (degrees * Math.PI) / 180;
          svg.appendChild(
            svgElement("line", {
              x1: 120,
              y1: 120,
              x2: 120 + length * Math.sin(angle),
              y2: 120 - length * Math.cos(angle),
              "stroke-width": width,
              class: className,
              "stroke-linecap": "round",
            }),
          );
        }
        hand(
          (now.getHours() % 12) * 30 + now.getMinutes() / 2,
          56,
          6,
          "clock-hand",
        );
        hand(now.getMinutes() * 6 + now.getSeconds() / 10, 82, 4, "clock-hand");
        hand(now.getSeconds() * 6, 89, 2, "clock-second");
        svg.appendChild(
          svgElement("circle", {
            cx: 120,
            cy: 120,
            r: 5,
            class: "clock-center",
          }),
        );
        box.appendChild(svg);
      } else
        box.appendChild(
          node(
            "div",
            "clock-time",
            now.toLocaleTimeString(locale, {
              hour: "2-digit",
              minute: "2-digit",
              hour12: d.clockFormat24h === false,
            }),
          ),
        );
      // The luxury dial carries its own weekday and date window.
      if (!luxury) box.appendChild(
        node(
          "div",
          "clock-date",
          now.toLocaleDateString(locale, {
            weekday: "long",
            day: "numeric",
            month: "long",
          }),
        ),
      );
      box.appendChild(
        button(
          clockAlarm.enabled
            ? tr("panel.clock.alarm_at", {
                time:
                  String(clockAlarm.hour).padStart(2, "0") +
                  ":" +
                  String(clockAlarm.minute).padStart(2, "0"),
              })
            : tr("panel.clock.set_alarm"),
          openAlarmEditor,
          "feature-button clock-alarm-button",
        ),
      );
    }
    var alarmPreviewAudio=null;
    function stopAlarmPreview(){
      if(N && N.stopAlarmPreview)N.stopAlarmPreview();
      if(alarmPreviewAudio){alarmPreviewAudio.pause();alarmPreviewAudio=null;}
    }
    function openAlarmEditor() {
      stopAlarmPreview();
      var old = document.getElementById("clock-alarm-editor");
      if (old) old.remove();
      var box = node("section", "feature-overlay");
      box.id = "clock-alarm-editor";
      box.setAttribute("role", "dialog");
      box.setAttribute("aria-modal", "true");
      box.setAttribute("aria-label", tr("common.alarm"));
      box.appendChild(node("h1", "", tr("common.alarm")));
      var time = node("input");time.type = "time";time.id = "alarm-editor-time";
      time.value = String(clockAlarm.hour === undefined ? 7 : clockAlarm.hour).padStart(2,"0")+":"+String(clockAlarm.minute || 0).padStart(2,"0");
      time.setAttribute("aria-label", tr("panel.clock.alarm_time"));box.appendChild(time);
      var label = node("label", "alarm-enabled"), enabled = node("input");
      enabled.type = "checkbox";enabled.checked = !!clockAlarm.enabled;enabled.id="alarm-editor-enabled";
      label.appendChild(enabled);label.appendChild(node("span", "", tr("panel.clock.alarm_enabled")));box.appendChild(label);
      var toneLabel=node("label","", tr("panel.clock.tone")),tone=node("select","feature-input");tone.id="alarm-editor-tone";
      ["birds","dawn","chimes","classic"].forEach(function(id){var item=[id,tr("panel.clock.tone_"+id)];var option=node("option","",item[1]);option.value=item[0];tone.appendChild(option);});
      tone.value=clockAlarm.tone || "classic";toneLabel.appendChild(tone);box.appendChild(toneLabel);
      var volumeLabel=node("label","", tr("panel.clock.volume")),volume=node("input");volume.type="range";volume.min="0";volume.max="100";volume.id="alarm-editor-volume";volume.value=clockAlarm.volume===undefined?80:clockAlarm.volume;
      var volumeValue=node("span","",volume.value+" %");volumeLabel.appendChild(volumeValue);volumeLabel.appendChild(volume);volume.addEventListener("input",function(){volumeValue.textContent=volume.value+" %";});box.appendChild(volumeLabel);
      var fadeLabel=node("label","alarm-enabled"),fade=node("input");fade.type="checkbox";fade.id="alarm-editor-fade";fade.checked=!!clockAlarm.fadeIn;fadeLabel.appendChild(fade);fadeLabel.appendChild(node("span","",tr("panel.clock.fade_in")));box.appendChild(fadeLabel);
      var previewRow=node("div","row");
      previewRow.appendChild(button(tr("panel.clock.preview"),function(){stopAlarmPreview();if(N && N.previewAlarm)N.previewAlarm(tone.value,Number(volume.value));else{var file={birds:"alarm-birds.wav",dawn:"alarm-dawn.wav",chimes:"alarm-chimes.wav",classic:"alarm_beep.wav"}[tone.value];alarmPreviewAudio=new Audio("sounds/"+file);alarmPreviewAudio.volume=Number(volume.value)/100;var result=alarmPreviewAudio.play();if(result && result.catch)result.catch(function(){ctx.toast(tr("panel.clock.preview_failed"));});}}));
      previewRow.appendChild(button(tr("panel.clock.preview_stop"),stopAlarmPreview));box.appendChild(previewRow);
      tone.addEventListener("change",stopAlarmPreview);
      var row = node("div", "row");
      row.appendChild(button(tr("common.back"), function(){stopAlarmPreview();box.remove();}));
      row.appendChild(button(tr("panel.clock.save"), function(){
        if (!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(time.value)) {ctx.toast(tr("panel.clock.invalid_time"));return;}
        var parts=time.value.split(":"), cfg={enabled:enabled.checked,hour:Number(parts[0]),minute:Number(parts[1]),tone:tone.value,volume:Number(volume.value),fadeIn:fade.checked};
        if (N && N.setAlarmClock) {
          var result=N.setAlarmClock(JSON.stringify(cfg));
          if(result!=="OK"){ctx.toast(result);return;}
        }
        stopAlarmPreview();clockAlarm=cfg;publish("sys/alarm",cfg,true);box.remove();ctx.render();ctx.toast(tr("panel.clock.saved"));
      }));
      box.appendChild(row);document.body.appendChild(box);
    }
    function renderThermostat(page, surface) {
      var state = ctx.states()[P.entityKey(page.thermostat.entity)] || {};
      var card = node("div", "thermostat-page");
      var controlId = page.id + ".thermostat";
      var unit = state.unit_of_measurement || state.temperature_unit || "";
      var disabled = !ctx.online() || state.available !== true;
      var format = new Intl.NumberFormat(uiLocale(), { maximumFractionDigits: 2 });
      function reading(value) {
        return Number.isFinite(value) ? format.format(value) + (unit ? " " + unit : "") : "—";
      }
      function label(group, value) {
        var key = "panel.thermostat." + group + "_" + value;
        return root.AurelviI18n && root.AurelviI18n.has(key) ? tr(key) : value;
      }
      function stepper(caption, value, action, minimum, maximum) {
        var group = node("div", "thermostat-target");
        group.appendChild(node("span", "thermostat-caption", caption));
        var row = node("div", "thermostat-stepper");
        [-1, 1].forEach(function (delta) {
          if (delta > 0) row.appendChild(node("strong", "", reading(value)));
          var change = button(delta < 0 ? "−" : "+", function () {
            ctx.send(controlId, action, delta);
          });
          change.setAttribute("aria-label", tr(delta < 0 ? "panel.thermostat.decrease" : "panel.thermostat.increase", { target: caption }));
          change.disabled = disabled || !Number.isFinite(value) || !Number.isFinite(minimum) ||
            !Number.isFinite(maximum) || (delta < 0 ? value <= minimum : value >= maximum);
          change.dataset.control = controlId;
          row.appendChild(change);
        });
        group.appendChild(row);
        card.appendChild(group);
      }
      card.appendChild(node("span", "thermostat-caption", tr("panel.thermostat.current")));
      card.appendChild(node("strong", "thermostat-current", reading(state.current_temperature)));
      if (disabled) card.appendChild(node("p", "thermostat-caption", tr("panel.thermostat.unavailable")));
      else if (state.hvac_action) card.appendChild(node("p", "thermostat-caption", label("action", state.hvac_action)));

      if (Number.isFinite(state.target_temp_low) && Number.isFinite(state.target_temp_high)) {
        stepper(tr("panel.thermostat.minimum"), state.target_temp_low, "low", state.min_temp, state.target_temp_high);
        stepper(tr("panel.thermostat.maximum"), state.target_temp_high, "high", state.target_temp_low, state.max_temp);
      } else {
        stepper(tr("panel.thermostat.target"), state.temperature, "temperature", state.min_temp, state.max_temp);
      }
      if (Array.isArray(state.hvac_modes) && state.hvac_modes.length) {
        var mode = node("select", "feature-input thermostat-mode");
        mode.setAttribute("aria-label", tr("panel.thermostat.mode"));
        var choose = node("option", "", tr("panel.thermostat.mode"));
        choose.value = "";
        choose.disabled = true;
        mode.appendChild(choose);
        state.hvac_modes.forEach(function (value) {
          var option = node("option", "", label("mode", value));
          option.value = value;
          mode.appendChild(option);
        });
        var confirmed = state.hvac_modes.indexOf(state.value) < 0 ? "" : state.value;
        mode.value = confirmed;
        mode.disabled = disabled;
        mode.onchange = function () {
          ctx.send(controlId, "mode", mode.value);
          mode.value = confirmed;
        };
        card.appendChild(mode);
      }
      surface.appendChild(card);
    }
    function currentCamera(page) {
      var cameras = (page.camera || {}).cameras || [],
        index = cameraIndex[page.id] || 0;
      return cameras[Math.min(index, cameras.length - 1)];
    }
    function stopCamera() {
      clearInterval(cameraRepeat);
      if (cameraImage) {
        cameraImage.removeAttribute("src");
        cameraImage = null;
      }
      cameraEntity = null;
      cameraSrc = "";
    }
    function updateCamera() {
      var p = ctx.page(),
        cam = p && p.type === "camera" && currentCamera(p);
      if (!cam || !cameraImage) return;
      var mirrored = ctx.states()[P.entityKey(cam.entity)] || {},
        url = httpUrl(mirrored.stream || "");
      if (url && url !== cameraSrc) {
        cameraSrc = url;
        cameraImage.src = url;
      } else if (!url) {
        cameraImage.removeAttribute("src");
        cameraSrc = "";
      }
    }
    function renderCamera(page, surface) {
      var cfg = page.camera || {},
        cameras = cfg.cameras || [],
        cam = currentCamera(page),
        box = node("div", "camera-page");
      surface.appendChild(box);
      if (!cam) {
        box.appendChild(node("p", "", tr("panel.camera.add_camera")));
        return;
      }
      var select = node("select", "feature-input");
      cameras.forEach(function (c, i) {
        var option = node("option", "", c.name || c.entity);
        option.value = String(i);
        select.appendChild(option);
      });
      select.value = String(cameraIndex[page.id] || 0);
      select.addEventListener("change", function () {
        cameraIndex[page.id] = Number(select.value);
        ctx.render();
      });
      if (!cfg.doorbell) box.appendChild(select);
      var stage = node("div", "camera-stage");
      var image = node("img", "camera-stream");
      image.alt = cam.name || cam.entity;
      image.referrerPolicy = "no-referrer";
      image.addEventListener("error", function () {
        stage.classList.add("camera-failed");
      });
      var fallback = node("div", "camera-fallback", tr("panel.camera.waiting"));
      stage.appendChild(image);
      stage.appendChild(fallback);
      image.addEventListener("load", function () {
        stage.classList.remove("camera-failed");
        fallback.hidden = true;
      });
      box.appendChild(stage);
      cameraImage = image;
      cameraEntity = cam.entity;
      updateCamera();
      if (cfg.doorbell) return;
      var pad = node("div", "ptz-pad"),
        directions = [
          ["up", "↑"],
          ["left", "←"],
          ["right", "→"],
          ["down", "↓"],
        ];
      directions.forEach(function (entry) {
        var dir = entry[0],
          id = page.id + ".ptz." + P.entityKey(cam.entity) + "." + dir;
        var b = button(
          entry[1],
          function () {
            ctx.send(id, "press");
          },
          "feature-button ptz-" + dir,
        );
        b.setAttribute("aria-label", tr("panel.camera." + dir));
        b.disabled = !ctx.online() || !(cam.ptz || {})[dir];
        var repeat = Number(
          cfg.holdRepeatMs === undefined ? 400 : cfg.holdRepeatMs,
        );
        b.addEventListener("pointerdown", function () {
          if (b.disabled || repeat <= 0) return;
          clearInterval(cameraRepeat);
          cameraRepeat = setInterval(
            function () {
              ctx.send(id, "press");
            },
            Math.max(150, repeat),
          );
        });
        ["pointerup", "pointercancel", "pointerleave"].forEach(function (e) {
          b.addEventListener(e, function () {
            clearInterval(cameraRepeat);
          });
        });
        pad.appendChild(b);
      });
      box.appendChild(pad);
    }
    function alarmConfig(page) {
      return page.alarm || {};
    }
    function alarmState(page) {
      return (
        alarmStates[alarmConfig(page).stateTopic || "alarmo/state"] || "unknown"
      );
    }
    function alarmLabel(state) {
      var key = "panel.alarm." + state;
      return root.AurelviI18n && root.AurelviI18n.has(key) ? tr(key) : undefined;
    }
    function syncAlarmDisplay() {
      var page = renderedAlarmPage || ctx.page(),
        state = page && page.type === "alarm" ? alarmState(page) : "unknown";
      var label = document.getElementById("alarm-state");
      if (label) {
        label.textContent = alarmLabel(state) || state;
        label.classList.toggle("alarm-triggered", state === "triggered");
      }
      var pin = document.getElementById("alarm-pin");
      if (pin) pin.value = alarmPin;
    }
    function alarmAction(page, action) {
      if (!ctx.online()) {
        ctx.toast(tr("panel.status.mqtt_offline_toast"));
        return;
      }
      var cfg = alarmConfig(page),
        cmdTopic = topic(cfg.commandTopic || "alarmo/command");
      if (!cmdTopic) return;
      var requires = action === "disarm" || cfg.codeArmRequired !== false;
      if (requires && !alarmPin) {
        ctx.toast(tr("panel.alarm.pin_required"));
        return;
      }
      var body = { command: action };
      if (alarmPin) body.code = alarmPin;
      if (cfg.area) body.area = cfg.area;
      ctx.client().publish(cmdTopic, body, false);
      alarmPin = "";
      syncAlarmDisplay();
    }
    function renderAlarm(page, surface) {
      renderedAlarmPage = page;
      var box = node("div", "alarm-page"),
        state = node("strong", "alarm-state");
      state.id = "alarm-state";
      box.appendChild(state);
      var pin = node("input", "feature-input alarm-pin");
      pin.id = "alarm-pin";
      pin.type = "password";
      pin.readOnly = true;
      pin.setAttribute("aria-label", tr("panel.alarm.pin_label"));
      pin.autocomplete = "off";
      box.appendChild(pin);
      var keypad = node("div", "alarm-keypad");
      ["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "C"].forEach(
        function (value) {
          keypad.appendChild(
            button(
              value,
              function () {
                if (value === "C") alarmPin = "";
                else if (value === "⌫") alarmPin = alarmPin.slice(0, -1);
                else if (alarmPin.length < 12) alarmPin += value;
                syncAlarmDisplay();
              },
              "feature-button",
            ),
          );
        },
      );
      box.appendChild(keypad);
      var actions = node("div", "feature-row");
      (
        (page.alarm && page.alarm.actions) || ["arm_home", "arm_away", "disarm"]
      ).forEach(function (action) {
        var b = button(
          ({ arm_home: 1, arm_away: 1, disarm: 1 }[action]
            ? tr("panel.alarm.action_" + action)
            : action),
          function () {
            alarmAction(page, action);
          },
        );
        b.disabled = !ctx.online();
        actions.appendChild(b);
      });
      box.appendChild(actions);
      surface.appendChild(box);
      syncAlarmDisplay();
    }
    function alarmTopics() {
      var list = [];
      ((ctx.config() && ctx.config().pages) || []).forEach(function (page) {
        if (page.type !== "alarm") return;
        var cfg = page.alarm || {};
        [
          cfg.stateTopic || "alarmo/state",
          cfg.eventTopic || "alarmo/event",
        ].forEach(function (t) {
          if (topic(t) && list.indexOf(t) < 0) list.push(t);
        });
      });
      return list;
    }
    function subscribeAlarms() {
      var c = ctx.client();
      if (!c || !ctx.online()) return;
      var next = alarmTopics(),
        removed = extraTopics.filter(function (t) {
          return next.indexOf(t) < 0;
        });
      if (removed.length && c.unsubscribe) c.unsubscribe(removed);
      var added = next.filter(function (t) {
        return extraTopics.indexOf(t) < 0;
      });
      if (added.length) c.subscribe(added);
      extraTopics = next;
    }
    function notificationState(doc) {
      publish("sys/notification", doc, true);
    }
    function closeNotification(status, actionId) {
      if (!notification) return;
      clearTimeout(notificationTimer);
      var old = notification;
      notification = null;
      var overlay = document.getElementById("notification-overlay");
      if (overlay) overlay.remove();
      var result = { id: old.id, status: status, ts: Date.now() };
      if (actionId) result.actionId = actionId;
      publish("sys/notification", result, false);
      notificationState({});
      if (notificationQueue.length) showNotification(notificationQueue.shift());
    }
    function priority(doc) {
      return doc.priority === "high" ||
        (doc.priority === undefined && doc.level === "error")
        ? 1
        : 0;
    }
    function showNotification(doc) {
      doc = Object.assign({}, doc);
      doc.id = doc.id || "local-" + Date.now();
      if (!priority(doc) && ctx.sleeping()) {
        deferredNotification = doc;
        return;
      }
      if (notification) {
        if (priority(doc) < priority(notification)) {
          if (notificationQueue.length < 10) notificationQueue.push(doc);
          return;
        }
        notificationQueue = [];
        closeNotification("dismissed");
      }
      notification = doc;
      if (priority(doc)) ctx.wake();
      var overlay = node(
        "section",
        "feature-overlay notification-overlay" +
          (priority(doc) ? "" : " notification-banner"),
      );
      overlay.id = "notification-overlay";
      overlay.dataset.level = ["info","success","warning","error"].indexOf(doc.level)>=0 ? doc.level : "info";
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-label", doc.title || tr("common.notification"));
      var close = button(
        "×",
        function () {
          closeNotification("dismissed");
        },
        "overlay-close",
      );
      overlay.appendChild(close);
      overlay.appendChild(ctx.glyph(doc.icon || "bell"));
      overlay.appendChild(node("h2", "", doc.title || tr("common.notification")));
      var imageUrl = httpUrl(doc.image || "");
      if (imageUrl) {
        var image = node("img", "notification-image");
        image.src = imageUrl;
        image.alt = "";
        image.referrerPolicy = "no-referrer";
        overlay.appendChild(image);
      }
      overlay.appendChild(node("p", "notification-message", doc.message || ""));
      var actions = node("div", "feature-row");
      (doc.actions || []).slice(0, 3).forEach(function (action) {
        if (typeof action === "string") action = { id: action, label: action };
        actions.appendChild(
          button(action.label || action.id, function () {
            closeNotification("action", action.id);
          }),
        );
      });
      if (!actions.children.length)
        actions.appendChild(
          button(tr("panel.notification.close"), function () {
            closeNotification("dismissed");
          }),
        );
      overlay.appendChild(actions);
      document.body.appendChild(overlay);
      notificationState(
        Object.assign({}, doc, { status: "shown", ts: Date.now() }),
      );
      if (doc.speak && N && N.speak) N.speak(String(doc.speak).slice(0,2000));
      else if (doc.sound)
        playMedia({
          action: "play",
          url: httpUrl(doc.sound) || undefined,
          asset: httpUrl(doc.sound) ? undefined : doc.sound,
          title: doc.title || tr("common.notification"),
        });
      var timeout = doc.timeoutS === undefined ? 30 : Number(doc.timeoutS);
      if (timeout > 0)
        notificationTimer = setTimeout(
          function () {
            closeNotification("expired");
          },
          Math.min(86400, timeout) * 1000,
        );
    }
    function playMedia(cmd) {
      if (N && N.mediaCommand) N.mediaCommand(JSON.stringify(cmd));
      else ctx.toast(tr("panel.media.native_only"));
    }
    function clockAlarmFired() {
      ringing = true;
      ctx.wake();
      ctx.send("alarm", "alarm_fired");
      var old = document.getElementById("clock-alarm-overlay");
      if (old) old.remove();
      var box = node("section", "feature-overlay clock-alarm-overlay");
      box.id = "clock-alarm-overlay";
      box.setAttribute("role", "dialog");
      box.appendChild(ctx.glyph("clock"));
      box.appendChild(node("h1", "", tr("common.alarm")));
      box.appendChild(
        button(tr("panel.clock.snooze"), function () {
          ringing = false;
          if (N && N.snoozeAlarm) N.snoozeAlarm();
          box.remove();
        }),
      );
      box.appendChild(
        button(tr("panel.clock.dismiss"), function () {
          ringing = false;
          if (N && N.dismissAlarm) N.dismissAlarm();
          box.remove();
        }),
      );
      document.body.appendChild(box);
    }
    function requestMA(command, args, callback) {
      if (!maSocket || maSocket.readyState !== 1) {
        if (callback) callback(null, tr("panel.music.not_connected"));
        return;
      }
      var id = "ma-" + ++maSerial,
        timer = setTimeout(function () {
          var item = maPending[id];
          if (item) {
            delete maPending[id];
            item.callback(null, tr("panel.music.no_response"));
          }
        }, 12000);
      maPending[id] = { callback: callback || function () {}, timer: timer };
      maSocket.send(
        JSON.stringify({ message_id: id, command: command, args: args || {} }),
      );
    }
    function maConfig() {
      var s = ctx.settings(),
        d = ctx.device().musicAssistant || {};
      return {
        url: s.maUrl || (maAuth && maAuth.url) || d.url,
        token: s.maToken || (maAuth && maAuth.token),
        username: maAuth && maAuth.username,
        password: maAuth && maAuth.password,
        enabled: d.enabled !== false,
      };
    }
    function closeMA() {
      if (sendspin) {
        sendspin.disconnect();
        sendspin = null;
      }
      if (sendspinSocket) {
        sendspinSocket.close();
        sendspinSocket = null;
      }
      clearTimeout(maTimer);
      if (maSocket) {
        var socket = maSocket;
        maSocket = null;
        socket.onclose = null;
        socket.close();
      }
      maReady = false;
      maConnecting = false;
      Object.keys(maPending).forEach(function (id) {
        clearTimeout(maPending[id].timer);
      });
      maPending = Object.create(null);
    }
    function loadMA() {
      if (!maReady) return;
      requestMA(
        "players/all",
        { return_unavailable: false },
        function (data, error) {
          if (data) {
            maPlayers = Array.isArray(data) ? data : data.items || [];
            if (!maPlayer) {
              maPlayer =
                ctx.settings().maPlayerId ||
                (
                  maPlayers.filter(function (p) {
                    return (
                      String(p.player_id || "").indexOf(
                        ctx.settings().deviceId,
                      ) >= 0
                    );
                  })[0] ||
                  maPlayers[0] ||
                  {}
                ).player_id ||
                "";
            }
            loadMusic();
          } else {
            maError = error;
            safeRender();
          }
        },
      );
    }
    function connectMA() {
      var cfg = maConfig();
      if (!cfg.enabled || !httpUrl(cfg.url || "")) return;
      if (maSocket && (maSocket.readyState === 0 || maSocket.readyState === 1))
        return;
      maConnecting = true;
      maError = "";
      var url = new URL(cfg.url);
      url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
      url.pathname = url.pathname.replace(/\/$/, "") + "/ws";
      url.search = "";
      maSocket = new WebSocket(url.href);
      maSocket.onopen = function () {
        function done(data, error) {
          maConnecting = false;
          if (error) {
            maError = error;
            safeRender();
            return;
          }
          maReady = true;
          loadMA();
          maAuth = Object.assign({}, maAuth || {}, cfg);
        }
        if (cfg.token) requestMA("auth", { token: cfg.token }, done);
        else if (cfg.username)
          requestMA(
            "auth/login",
            {
              username: cfg.username,
              password: cfg.password || "",
              device_name: "OpenPanel",
            },
            function (data, error) {
              if (error) {
                done(null, error);
                return;
              }
              var token = data && (data.access_token || data.token);
              if (token) {
                cfg.token = token;
                requestMA("auth", { token: token }, done);
              } else done(data);
            },
          );
        else done({});
      };
      maSocket.onmessage = function (e) {
        var data;
        try {
          data = JSON.parse(e.data);
        } catch (error) {
          return;
        }
        var id = data.message_id,
          item = id && maPending[id];
        if (item) {
          if (data.partial) return;
          clearTimeout(item.timer);
          delete maPending[id];
          if (data.error_code !== undefined || data.error)
            item.callback(
              null,
              data.details || data.error || tr("panel.music.error"),
            );
          else item.callback(data.result === undefined ? data : data.result);
        } else if (data.event && ctx.page() && ctx.page().type === "music") {
          var current = maPlayers.filter(function (p) {
            return p.player_id === maPlayer;
          })[0];
          if (data.data && current && data.data.player_id === maPlayer) {
            Object.assign(current, data.data);
            updateMediaLabels();
          }
        }
      };
      maSocket.onerror = function () {
        maError = tr("panel.music.connection_failed");
        maConnecting = false;
      };
      maSocket.onclose = function () {
        maSocket = null;
        maReady = false;
        maConnecting = false;
        safeRender();
        maTimer = setTimeout(function () {
          if ((ctx.device().musicAssistant || {}).enabled) connectMA();
        }, 10000);
      };
    }
    function loadMusic() {
      if (!maReady) return;
      var command, args;
      if (maQuery) {
        command = "music/search";
        args = {
          search_query: maQuery,
          limit: 20,
          media_types: ["track", "album", "playlist", "radio"],
        };
      } else if (maCategory === "browse") {
        command = "music/browse";
        args = { path: maPath || "root", player_id: maPlayer || undefined };
      } else {
        command = "music/library/" + maCategory;
        args = { limit: 30, offset: 0, order_by: "name" };
      }
      var query = maQuery;
      requestMA(command, args, function (data, error) {
        if (query !== maQuery) return;
        if (error) {
          maError = error;
          maItems = [];
        } else {
          maError = "";
          if (Array.isArray(data)) maItems = data;
          else if (data && Array.isArray(data.items)) maItems = data.items;
          else {
            maItems = [];
            ["tracks", "albums", "playlists", "radio"].forEach(function (key) {
              if (data && Array.isArray(data[key]))
                maItems = maItems.concat(data[key]);
            });
          }
        }
        if (ctx.page() && ctx.page().type === "music") ctx.render();
      });
    }
    function queueCommand(command, args) {
      if (!maPlayer) {
        ctx.toast(tr("panel.music.select_player"));
        return;
      }
      requestMA(
        command,
        Object.assign({ queue_id: maPlayer }, args || {}),
        function (data, error) {
          if (error) ctx.toast(error);
        },
      );
    }
    function updateMediaLabels() {
      var title = document.getElementById("media-title"),
        current = maPlayers.filter(function (p) {
          return p.player_id === maPlayer;
        })[0],
        name = media.title || media.asset || tr("panel.music.no_track");
      if (current && current.current_media)
        name =
          current.current_media.title || current.current_media.name || name;
      if (title) title.textContent = name;
      var state = document.getElementById("media-state");
      if (state)
        state.textContent =
          ({ playing: 1, paused: 1, buffering: 1, idle: 1 }[media.state]
            ? tr("panel.music.state_" + media.state)
            : media.state);
    }
    function renderMusic(surface) {
      var box = node("div", "music-page");
      surface.appendChild(box);
      var title = node("strong", "media-title");
      title.id = "media-title";
      box.appendChild(title);
      var status = node("small", "hint");
      status.id = "media-state";
      box.appendChild(status);
      var controls = node("div", "feature-row");
      [
        [
          "‹",
          function () {
            queueCommand("player_queues/previous");
          },
        ],
        [
          "▶ / Ⅱ",
          function () {
            if (maReady && maPlayer) queueCommand("player_queues/play_pause");
            else
              playMedia({
                action: media.state === "playing" ? "pause" : "resume",
              });
          },
        ],
        [
          "■",
          function () {
            if (maReady && maPlayer) queueCommand("player_queues/stop");
            else playMedia({ action: "stop" });
          },
        ],
        [
          "›",
          function () {
            queueCommand("player_queues/next");
          },
        ],
      ].forEach(function (item) {
        controls.appendChild(button(item[0], item[1]));
      });
      box.appendChild(controls);
      var volume = node("input", "feature-range");
      volume.type = "range";
      volume.min = "0";
      volume.max = "100";
      volume.value = String(
        Math.round((media.volume === undefined ? 1 : media.volume) * 100),
      );
      volume.setAttribute("aria-label", tr("panel.music.volume"));
      volume.addEventListener("change", function () {
        if (maReady && maPlayer)
          requestMA(
            "players/cmd/volume_set",
            { player_id: maPlayer, volume_level: Number(volume.value) },
            function (data, error) {
              if (error) ctx.toast(error);
            },
          );
        else
          playMedia({ action: "volume", volume: Number(volume.value) / 100 });
      });
      box.appendChild(volume);
      if (maPlayers.length) {
        var select = node("select", "feature-input");
        maPlayers.forEach(function (p) {
          var option = node(
            "option",
            "",
            p.display_name || p.name || p.player_id,
          );
          option.value = p.player_id;
          select.appendChild(option);
        });
        select.value = maPlayer;
        select.addEventListener("change", function () {
          maPlayer = select.value;
          ctx.settings().maPlayerId = maPlayer;
          updateMediaLabels();
        });
        box.appendChild(select);
      }
      if (!httpUrl(maConfig().url || "")) {
        box.appendChild(
          node(
            "p",
            "hint",
            tr("panel.music.setup_hint"),
          ),
        );
        box.appendChild(button(tr("common.settings"), ctx.openSettings));
        updateMediaLabels();
        return;
      }
      box.appendChild(
        button(tr("panel.music.enable_speaker"), function () {
          if (sendspin && sendspin.unlock)
            Promise.resolve(sendspin.unlock()).catch(function () {
              ctx.toast(tr("panel.music.unlock_failed"));
            });
          else {
            startSendspin(maConfig());
            ctx.toast(tr("panel.music.speaker_connecting"));
          }
        }),
      );
      var search = node("input", "feature-input");
      search.placeholder = tr("panel.music.search_placeholder");
      search.value = maQuery;
      var debounce;
      search.addEventListener("input", function () {
        maQuery = search.value;
        clearTimeout(debounce);
        debounce = setTimeout(loadMusic, 400);
      });
      box.appendChild(search);
      var tabs = node("div", "music-tabs");
      [
        ["tracks", tr("panel.music.tab_tracks")],
        ["albums", tr("panel.music.tab_albums")],
        ["playlists", tr("panel.music.tab_playlists")],
        ["radio", tr("panel.music.tab_radio")],
        ["browse", tr("panel.music.tab_browse")],
      ].forEach(function (item) {
        tabs.appendChild(
          button(
            item[1],
            function () {
              maCategory = item[0];
              maQuery = "";
              maPath = null;
              loadMusic();
            },
            "feature-button" + (maCategory === item[0] ? " selected" : ""),
          ),
        );
      });
      box.appendChild(tabs);
      var list = node("div", "music-list");
      maItems.slice(0, 40).forEach(function (item) {
        var b = button(
          item.name || item.title || item.uri || tr("panel.music.item"),
          function () {
            if (item.media_type === "folder" || item.path) {
              maCategory = "browse";
              maPath = item.path || item.uri;
              maQuery = "";
              loadMusic();
            } else if (maPlayer)
              queueCommand("player_queues/play_media", {
                media: item.uri || item,
              });
            else ctx.toast(tr("panel.music.select_player"));
          },
          "music-item",
        );
        list.appendChild(b);
      });
      box.appendChild(list);
      if (maError) box.appendChild(node("small", "hint", maError));
      else if (!maReady)
        box.appendChild(
          node(
            "small",
            "hint",
            maConnecting
              ? tr("panel.music.connecting")
              : tr("panel.music.waiting"),
          ),
        );
      updateMediaLabels();
      connectMA();
    }
    var sendspinLoading = false,
      sendspinSocket = null;
    function startSendspin(cfg) {
      if (sendspin || sendspinSocket || !cfg.token) return;
      if (!root.SendspinSdk) {
        if (sendspinLoading) return;
        if (!root.AudioContext || !root.BigInt) {
          ctx.toast(tr("panel.sendspin.requires_webview"));
          return;
        }
        sendspinLoading = true;
        var script = document.createElement("script");
        script.src = "sendspin.js";
        script.onload = function () {
          sendspinLoading = false;
          startSendspin(cfg);
        };
        script.onerror = function () {
          sendspinLoading = false;
          ctx.toast(tr("panel.sendspin.load_failed"));
        };
        document.head.appendChild(script);
        return;
      }
      try {
        var storage =
          N && N.readSecret
            ? {
                getItem: function (k) {
                  return N.readSecret("sendspin-" + k) || null;
                },
                setItem: function (k, v) {
                  N.writeSecret("sendspin-" + k, v);
                },
                removeItem: function (k) {
                  N.writeSecret("sendspin-" + k, "");
                },
              }
            : null;
        var identity = root.SendspinSdk.loadSendspinClientIdentity(storage),
          u = new URL(cfg.url);
        u.protocol = u.protocol === "https:" ? "wss:" : "ws:";
        u.pathname = u.pathname.replace(/\/$/, "") + "/sendspin";
        u.search = "";
        var ws = new WebSocket(u.href);
        sendspinSocket = ws;
        var timeout = setTimeout(function () {
          ws.close();
          sendspinSocket = null;
        }, 12000);
        ws.onopen = function () {
          ws.send(
            JSON.stringify({
              type: "auth",
              token: cfg.token,
              client_id: identity.clientId,
            }),
          );
        };
        ws.onmessage = function (event) {
          clearTimeout(timeout);
          var reply;
          try {
            reply = JSON.parse(event.data);
          } catch (e) {
            ws.close();
            sendspinSocket = null;
            return;
          }
          if (
            reply.error ||
            reply.type === "auth_failed" ||
            reply.type === "auth_error"
          ) {
            ws.close();
            sendspinSocket = null;
            ctx.toast(tr("panel.sendspin.auth_failed"));
            return;
          }
          ws.onmessage = null;
          sendspin = new root.SendspinSdk.SendspinPlayer({
            webSocket: ws,
            clientName: "Aurelvi " + ctx.settings().deviceId,
            productName: "Aurelvi",
            storage: storage,
            codecs: ["pcm"],
            requiredLeadTimeMs: 300,
          });
          Promise.resolve(sendspin.connect()).catch(function () {
            ctx.toast(tr("panel.sendspin.connect_failed"));
            sendspin = null;
            ws.close();
            sendspinSocket = null;
          });
        };
        ws.onerror = function () {
          clearTimeout(timeout);
          ctx.toast(tr("panel.sendspin.unavailable"));
        };
        ws.onclose = function () {
          clearTimeout(timeout);
          sendspinSocket = null;
          sendspin = null;
        };
      } catch (e) {
        sendspin = null;
        sendspinSocket = null;
        ctx.toast(tr("panel.sendspin.unsupported"));
      }
    }
    var githubRelease = null,
      githubTimer;
    function githubRepo(raw) {
      var value = (raw || "")
        .trim()
        .replace(/^https:\/\/github\.com\//, "")
        .replace(/\/+$/, "");
      if (
        !/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_.-]{1,100}$/.test(value) ||
        /\/\.\.?$/.test(value)
      )
        throw Error(tr("panel.advanced.github_repo_format"));
      return value;
    }
    function checkGitHub(force) {
      var s = ctx.settings();
      if (
        !s.githubRepo ||
        (s.githubAutoCheck === false && !force) ||
        !N ||
        !N.checkGitHub
      )
        return;
      N.checkGitHub(s.githubRepo, s.githubAsset || "", !!force);
    }
    function updateGitHubStatus() {
      var label = ctx.$("github-status"),
        download = ctx.$("github-download");
      if (!label || !download) return;
      label.textContent = githubRelease
        ? githubRelease.available
          ? tr("panel.advanced.github_release", {
              tag: githubRelease.tag,
              asset: githubRelease.asset,
              current: githubRelease.current,
            })
          : tr("panel.advanced.github_up_to_date")
        : tr("panel.advanced.github_enter_repo");
      download.disabled = !githubRelease || !githubRelease.available;
    }
    function settingsFields() {
      var parent = ctx.$("settings"),
        before = parent.querySelector(".row"),
        group = node("div", "advanced-settings");
      group.id = "advanced-settings";
      function input(id, label, type, placeholder, placeholderKey) {
        group.appendChild(tnode("label", "", label));
        var n = node("input");
        n.id = id;
        n.type = type || "text";
        n.placeholder = placeholderKey ? tr(placeholderKey) : placeholder || "";
        if (placeholderKey) n.setAttribute("data-i18n-attr", "placeholder=" + placeholderKey);
        n.autocomplete = "off";
        group.appendChild(n);
        return n;
      }
      group.appendChild(node("h2", "", "Home Assistant"));
      input(
        "ha-url",
        "panel.advanced.ha_url",
        "url",
        "",
        "panel.advanced.ha_url_placeholder",
      );
      input("ha-token", "panel.advanced.ha_token", "password");
      input(
        "weather-entity",
        "panel.advanced.weather_entity",
        "text",
        "weather.forecast_home",
      );
      group.appendChild(node("h2", "", "Music Assistant"));
      input(
        "ma-url",
        "panel.advanced.ma_server",
        "url",
        "",
        "panel.advanced.ma_url_placeholder",
      );
      input("ma-token", "panel.advanced.ma_token", "password");
      group.appendChild(tnode("h2", "", "common.alarm"));
      var enabled = input("clock-alarm-enabled", "panel.clock.alarm_enabled", "checkbox");
      enabled.className = "native-checkbox";
      input("clock-alarm-time", "panel.clock.alarm_time", "time");
      group.appendChild(
        tbutton("panel.clock.save", function () {
          var time = ctx.$("clock-alarm-time").value.split(":"),
            cfg = Object.assign({},clockAlarm,{
              enabled: ctx.$("clock-alarm-enabled").checked,
              hour: Number(time[0] || 7),
              minute: Number(time[1] || 0),
            });
          clockAlarm = cfg;
          if (N && N.setAlarmClock) {
            var result = N.setAlarmClock(JSON.stringify(cfg));
            if (result !== "OK") ctx.toast(result);
          }
          publish("sys/alarm", cfg, true);
          ctx.toast(tr("panel.clock.saved"));
        }),
      );
      group.appendChild(tbutton("panel.clock.tone_settings",openAlarmEditor));
      if (N && N.openDateSettings)
        group.appendChild(
          tbutton("panel.clock.system_date_time", function () {
            N.openDateSettings();
          }),
        );
      group.appendChild(tnode("h2", "", "panel.advanced.github_title"));
      input(
        "github-repo",
        "panel.advanced.github_repo",
        "text",
        "",
        "panel.advanced.github_repo_placeholder",
      );
      input("github-asset", "panel.advanced.github_asset", "text", "OpenPanel.apk");
      input(
        "github-auto-check",
        "panel.advanced.github_auto_check",
        "checkbox",
      ).className = "native-checkbox";
      var ghStatus = node("p", "hint");
      ghStatus.id = "github-status";
      group.appendChild(ghStatus);
      group.appendChild(
        tbutton("panel.advanced.github_check", function () {
          try {
            if (!N || !N.checkGitHub) {
              ctx.toast(tr("panel.advanced.github_check_unavailable"));
              return;
            }
            githubRelease = null;
            updateGitHubStatus();
            N.checkGitHub(
              githubRepo(ctx.$("github-repo").value),
              ctx.$("github-asset").value.trim(),
              true,
            );
          } catch (e) {
            ctx.toast(e.message);
          }
        }),
      );
      var ghDownload = tbutton("panel.advanced.github_download", function () {
        if (githubRelease && githubRelease.available && N && N.installUpdate)
          N.installUpdate(githubRelease.url);
      });
      ghDownload.id = "github-download";
      ghDownload.disabled = true;
      group.appendChild(ghDownload);
      group.appendChild(
        tnode("p", "hint", "panel.advanced.github_hint"),
      );
      group.appendChild(tnode("h2", "", "panel.advanced.custom_apk_title"));
      input(
        "update-url",
        "panel.advanced.custom_apk_url",
        "url",
        "https://…/OpenPanel.apk",
      );
      group.appendChild(
        tbutton("panel.advanced.download_update", function () {
          var url = ctx.$("update-url").value;
          if (N && N.installUpdate) N.installUpdate(url);
          else ctx.toast(tr("panel.advanced.install_via_adb"));
        }),
      );
      var capabilities = node("p", "hint");
      capabilities.id = "sensor-capabilities";
      group.appendChild(capabilities);
      parent.insertBefore(group, before);
    }
    function openSettings() {
      var s = ctx.settings();
      [
        "haUrl",
        "haToken",
        "weatherEntity",
        "maUrl",
        "maToken",
        "updateUrl",
      ].forEach(function (key) {
        var id = {
          haUrl: "ha-url",
          haToken: "ha-token",
          weatherEntity: "weather-entity",
          maUrl: "ma-url",
          maToken: "ma-token",
          updateUrl: "update-url",
        }[key];
        ctx.$(id).value = s[key] || "";
      });
      ctx.$("github-repo").value = s.githubRepo || "";
      ctx.$("github-asset").value = s.githubAsset || "";
      ctx.$("github-auto-check").checked = s.githubAutoCheck !== false;
      updateGitHubStatus();
      ctx.$("clock-alarm-enabled").checked = !!clockAlarm.enabled;
      ctx.$("clock-alarm-time").value =
        String(clockAlarm.hour || 0).padStart(2, "0") +
        ":" +
        String(clockAlarm.minute || 0).padStart(2, "0");
      paintSensorCapabilities();
    }
    function paintSensorCapabilities() {
      var label = ctx.$("sensor-capabilities");
      if (!label || !label.textContent) return;
      label.textContent = tr("panel.advanced.sensors", {
        light: tr(sensorData.hasLight ? "panel.advanced.sensor_available" : "panel.advanced.sensor_missing"),
        proximity: tr(sensorData.hasProximity ? "panel.advanced.sensor_available" : "panel.advanced.sensor_missing"),
      });
    }
    function addSettings(doc) {
      [
        ["haUrl", "ha-url"],
        ["haToken", "ha-token"],
        ["weatherEntity", "weather-entity"],
        ["maUrl", "ma-url"],
        ["maToken", "ma-token"],
        ["updateUrl", "update-url"],
      ].forEach(function (item) {
        doc[item[0]] = ctx.$(item[1]).value.trim();
      });
      if (doc.haUrl && !httpUrl(doc.haUrl))
        throw Error(tr("panel.advanced.invalid_ha_url"));
      if (doc.maUrl && !httpUrl(doc.maUrl))
        throw Error(tr("panel.advanced.invalid_ma_url"));
      doc.githubRepo = ctx.$("github-repo").value.trim()
        ? githubRepo(ctx.$("github-repo").value)
        : "";
      doc.githubAsset = ctx.$("github-asset").value.trim();
      if (doc.githubAsset && !/^[^\/\\]+\.apk$/i.test(doc.githubAsset))
        throw Error(tr("panel.advanced.apk_extension"));
      doc.githubAutoCheck = ctx.$("github-auto-check").checked;
      return doc;
    }
    function sensorUpdate(data) {
      sensorData = data;
      var d = ctx.device(),
        auto = d.autoBrightness || {};
      if (data.lux !== undefined) {
        publish(
          "sys/light",
          {
            raw: Math.round(data.lux),
            unit: "lx",
            available: true,
            ts: Date.now(),
          },
          true,
        );
        if (auto.enabled) {
          var level =
            (data.lux < Number(auto.nightThresholdLux || 130)
              ? Number(auto.nightBrightness || 30)
              : Number(auto.dayBrightness || 100)) / 100;
          if (ctx.sleeping())
            level = Math.max(
              0.05,
              level - Number(auto.screensaverDropPoints || 10) / 100,
            );
          ctx.brightness(level);
        }
      }
      if (data.hasProximity && data.proximity !== undefined) {
        var near = data.near === true;
        var max=Number(data.proximityMax), value=Number(data.proximity);
        var wakeNear = near, motionNear = near;
        var rawNearAt = Number((d.proximity || {}).rawNearAt);
        if (isFinite(value) && isFinite(rawNearAt) && rawNearAt > 0) {
          wakeNear = motionNear = value >= rawNearAt;
        } else if (max > 0 && isFinite(value)) {
          if ((d.proximity || {}).on !== undefined) wakeNear = value <= max * Number(d.proximity.on) / 100;
          if ((d.motion || {}).on !== undefined) motionNear = value <= max * Number(d.motion.on) / 100;
        }
        if (ctx.proximity) ctx.proximity(wakeNear);
        else if (wakeNear && (d.screensaver || {}).wakeOnProximity !== false) ctx.wake();
        if (motionNear) {
          if ((d.motion || {}).enabled === true) {
            motion = true;
            publish(
              "sys/motion",
              { motion: true, available: true, ts: Date.now() },
              true,
            );
            clearTimeout(motionTimer);
            motionTimer = setTimeout(
              function () {
                motion = false;
                publish(
                  "sys/motion",
                  { motion: false, available: true, ts: Date.now() },
                  true,
                );
              },
              Math.max(1, Number((d.motion || {}).clearS || 15)) * 1000,
            );
          }
        }
      }
    }
    function refreshReadouts() {
      if (
        !ctx.settings().haUrl ||
        !ctx.settings().haToken ||
        Date.now() - lastReadouts < 30000
      )
        return;
      var ids = [];
      ((ctx.config() && ctx.config().pages) || []).forEach(function (page) {
        (page.tiles || []).forEach(function (t) {
          if (t.readout && t.entity && ids.indexOf(t.entity) < 0)
            ids.push(t.entity);
        });
      });
      if (!ids.length) return;
      lastReadouts = Date.now();
      backendRequest("/api/states", "GET", {}, function (data) {
        if (!Array.isArray(data)) return;
        data.forEach(function (state) {
          if (ids.indexOf(state.entity_id) >= 0)
            ctx.states()[P.entityKey(state.entity_id)] = {
              value: state.state,
              attributes: state.attributes || {},
              on: state.state === "on",
            };
        });
        ctx.render();
      });
    }
    function nativeEvent(type, data) {
      if (type === "ha") {
        var item = requests[data.id];
        if (item) {
          clearTimeout(item.timer);
          delete requests[data.id];
          item.callback(
            data.ok ? data.data : null,
            data.ok
              ? null
              : tr("panel.ha.error", { status: data.status || tr("panel.ha.connection_failed") }),
          );
        }
      } else if (type === "speech" && data.error) ctx.toast(data.error);
      else if (type === "sensors") sensorUpdate(data);
      else if (type === "media") {
        media = data;
        publish("sys/media", data, true);
        updateMediaLabels();
        if (data.error) ctx.toast(tr("panel.media.playback_failed"));
      } else if (type === "screenshot") publish("sys/screenshot", data, false);
      else if (type === "clockAlarm") {
        clockAlarm = data;
        publish("sys/alarm", data, true);
      } else if (type === "alarmFired") clockAlarmFired();
      else if (type === "githubRelease") {
        githubRelease = data;
        updateGitHubStatus();
        if (data.available)
          ctx.toast(tr("panel.advanced.release_available", { tag: data.tag }));
      } else if (type === "update") {
        ctx.toast(data.message || tr("panel.advanced.update_default"));
        if (ctx.$("github-status") && data.message)
          ctx.$("github-status").textContent = data.message;
      }
    }
    settingsFields();
    document.addEventListener("aurelvi-language-changed", function () {
      updateGitHubStatus();
      paintSensorCapabilities();
    });
    githubTimer = setInterval(function () {
      checkGitHub(false);
    }, 21600000);
    setTimeout(function () {
      checkGitHub(false);
    }, 3000);
    root.OpenPanelNativeEvent = nativeEvent;
    try {
      if (N && N.alarmInfo) clockAlarm = JSON.parse(N.alarmInfo());
      if (N && N.getSensors) sensorData = JSON.parse(N.getSensors());
      if (N && N.mediaInfo) media = JSON.parse(N.mediaInfo());
    } catch (e) {}
    return {
      renderThermostat: renderThermostat,
      beforeRender: function () {
        renderedAlarmPage = null;
        stopCamera();
        applyTheme(
          ctx.device().theme || (ctx.config() && ctx.config().theme) || "cream",
        );
      },
      renderPage: function (page, surface) {
        if (page.type === "clock") renderClock(surface);
        else if (page.type === "weather") renderWeather(surface);
        else if (page.type === "camera") renderCamera(page, surface);
        else if (page.type === "alarm") renderAlarm(page, surface);
        else if (page.type === "music") renderMusic(surface);
        else return false;
        return true;
      },
      renderClock: function (surface) {
        var armed = ((ctx.config() && ctx.config().pages) || []).filter(
          function (p) {
            return (
              p.type === "alarm" &&
              (p.alarm || {}).screensaverWhenArmed !== false &&
              /^armed_/.test(alarmState(p))
            );
          },
        )[0];
        if (ctx.sleeping() && armed) renderAlarm(armed, surface);
        else renderClock(surface);
      },
      stopCamera: stopCamera,
      keepAwake: function () {
        var p = ctx.page();
        return !!(
          notification ||
          ringing ||
          (p && p.type === "camera" && (p.camera || {}).keepAwake)
        );
      },
      keepOnPage: function () {
        var p = ctx.page();
        return !!(
          p &&
          p.type === "camera" &&
          (p.camera || {}).keepOnPage !== false
        );
      },
      renderTile: function (tile) {
        if (!tile.readout && tile.type !== "readout") return null;
        var value =
            ctx.states()[tile.stateKey || P.entityKey(tile.entity)] || {},
          box = node("div", "tile readout-tile");
        box.appendChild(ctx.glyph(tile.icon || "generic"));
        box.appendChild(
          node(
            "strong",
            "readout-value",
            (value.value === undefined ? "—" : value.value) +
              " " +
              (tile.unit ||
                value.unit_of_measurement ||
                (value.attributes || {}).unit_of_measurement ||
                ""),
          ),
        );
        box.appendChild(
          node("span", "label", tile.label || tile.entity || tile.id),
        );
        refreshReadouts();
        return box;
      },
      onRaw: function (t, payload) {
        var handled = false;
        ((ctx.config() && ctx.config().pages) || []).forEach(function (p) {
          if (p.type !== "alarm") return;
          var cfg = p.alarm || {};
          if (t === (cfg.stateTopic || "alarmo/state")) {
            var state = payload;
            try {
              var data = JSON.parse(payload);
              state = typeof data === "string" ? data : data.state || payload;
            } catch (e) {}
            alarmStates[t] = state;
            syncAlarmDisplay();
            handled = true;
          } else if (t === (cfg.eventTopic || "alarmo/event")) {
            var event;
            try {
              event = JSON.parse(payload);
            } catch (e) {
              event = { event: payload };
            }
            if (
              event.event === "INVALID_CODE_PROVIDED" ||
              event.event === "NO_CODE_PROVIDED"
            )
              ctx.toast(tr("panel.alarm.wrong_pin"));
            handled = true;
          }
        });
        return handled;
      },
      onState: function (key, data) {
        var p = ctx.page();
        if (key === "weather") {
          if (data.entity) weatherByEntity[data.entity] = data;
          weather = data;
          weather.ts = weather.ts || Date.now();
          if (
            p &&
            p.type === "weather" &&
            (!data.entity || weatherEntity() === data.entity)
          )
            ctx.render();
          return true;
        }
        if (p && p.type === "camera") {
          if (key === P.entityKey(cameraEntity)) updateCamera();
          return true;
        }
        if (p && p.type === "alarm") return true;
        return false;
      },
      onConfig: function () {
        subscribeAlarms();
      },
      onDevice: function () {
        var d = ctx.device();
        clearInterval(infoTimer);
        infoTimer = setInterval(
          ctx.publishInfo,
          Math.max(10, Number(d.sysInfoIntervalS || 60)) * 1000,
        );
        if ((d.musicAssistant || {}).enabled) connectMA();
        else closeMA();
      },
      onConnect: function () {
        extraTopics = [];
        subscribeAlarms();
        notificationState(
          notification
            ? Object.assign({}, notification, { status: "shown" })
            : {},
        );
        publish("sys/media", media, true);
        publish("sys/alarm", clockAlarm, true);
        sensorUpdate(sensorData);
      },
      onCommand: function (name, doc) {
        if (name === "notify") showNotification(doc);
        else if (name === "notify_clear") {
          if (
            deferredNotification &&
            (!doc.id || doc.id === deferredNotification.id)
          )
            deferredNotification = null;
          notificationQueue = notificationQueue.filter(function (n) {
            return doc.id && n.id !== doc.id;
          });
          if (!doc.id || (notification && doc.id === notification.id))
            closeNotification("dismissed");
        } else if (name === "media") playMedia(doc);
        else if (name === "play_media")
          playMedia(Object.assign({ action: "play" }, doc));
        else if (name === "stop_media") playMedia({ action: "stop" });
        else if (name === "set_alarm") {
          clockAlarm = {
            enabled: !!doc.enabled,
            hour: doc.hour,
            minute: doc.minute,
          };
          if (N && N.setAlarmClock) N.setAlarmClock(JSON.stringify(clockAlarm));
          publish("sys/alarm", clockAlarm, true);
        } else if (name === "screenshot") {
          if (N && N.screenshot) N.screenshot(String(doc.id || ""));
        } else if (name === "ma_auth") {
          maAuth = doc;
          closeMA();
          connectMA();
        } else return false;
        return true;
      },
      openSettings: openSettings,
      addSettings: addSettings,
      onSettingsSaved: function () {
        githubRelease = null;
        updateGitHubStatus();
        checkGitHub(false);
        weather = null;
        weatherAt = 0;
        closeMA();
        connectMA();
      },
      tick: function () {
        if (deferredNotification && !ctx.sleeping()) {
          var pending = deferredNotification;
          deferredNotification = null;
          showNotification(pending);
        }
        if (ctx.page() && ctx.page().type === "weather") refreshWeather(false);
        refreshReadouts();
      },
      nativeEvent: nativeEvent,
      close: function () {
        stopAlarmPreview();
        clearInterval(githubTimer);
        stopCamera();
        closeMA();
        clearInterval(infoTimer);
        clearTimeout(notificationTimer);
        clearTimeout(motionTimer);
        if (sendspin && sendspin.disconnect) sendspin.disconnect();
      },
      debug: {
        alarmAction: alarmAction,
        showNotification: showNotification,
        closeNotification: closeNotification,
        requestMA: requestMA,
        refreshWeather: refreshWeather,
        media: function () {
          return media;
        },
        palettes: palettes,
      },
    };
  }
  root.OpenPanelFeatureFactory = {
    create: create,
    httpUrl: httpUrl,
    topic: topic,
    palettes: palettes,
  };
})(window);
