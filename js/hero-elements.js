(function () {
  var hero = document.getElementById("scroll-hero");
  var pin = document.getElementById("scroll-hero-pin");
  var hand = document.getElementById("hero-hand");
  var arm = document.getElementById("hero-arm");
  var status = document.getElementById("hero-status");
  var beats = document.querySelectorAll("[data-beat]");
  var dots = document.querySelectorAll("#scroll-hero-dots [data-dot]");
  var reduceMq = window.matchMedia("(prefers-reduced-motion: reduce)");
  var phoneMq = window.matchMedia("(max-width: 900px)");
  var narrowMq = window.matchMedia("(max-width: 600px)");
  var landMq = window.matchMedia("(max-height: 520px) and (orientation: landscape)");
  var targetP = 0;
  var currentP = 0;
  var handReady = false;
  var armReady = false;
  var layoutReady = false;
  var ticking = false;
  var lastMode = "";
  var ctaWindows = {
    intro: [0, 0.1],
    hand: [0.16, 0.38],
    arm: [0.48, 0.66],
    joint: [0.72, 0.86],
    close: [0.9, 1]
  };
  var desk = [];
  var phone = [];
  var narrow = [];
  var land = [];

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function ease(t) {
    t = clamp(t, 0, 1);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  var HAND_BEAT0 = 0.16;
  var HAND_BEAT1 = 0.38;
  var HAND_DUR = 5.0;
  var ARM_DUR = 16.0;
  var handClipReady = false;
  var armClipReady = false;

  function smooth01(t) {
    t = clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  }

  function handTime(p) {
    if (reduced() || p <= HAND_BEAT0 || p >= HAND_BEAT1) return 0;
    var s = smooth01((p - HAND_BEAT0) / (HAND_BEAT1 - HAND_BEAT0));
    return Math.min(HAND_DUR - 1e-4, s * HAND_DUR);
  }

  var ACT_HOLD_P = 0.79;
  var ACT_SECTION_END = 0.86;

  function armTime(p) {
    if (reduced()) return 0;
    var u = clamp(p, 0, 1);
    if (u <= 0.08) u = ACT_HOLD_P;
    else if (u < 0.48) {
      var s = (u - 0.08) / (0.48 - 0.08);
      u = ACT_HOLD_P + (0.48 - ACT_HOLD_P) * s;
    } else if (u >= ACT_SECTION_END) u = ACT_HOLD_P;
    else if (u > ACT_HOLD_P) u = ACT_HOLD_P;
    return Math.min(ARM_DUR - 1e-4, u * ARM_DUR);
  }


  function unclipViewer(el) {
    if (!el || !el.shadowRoot) return;
    var container = el.shadowRoot.querySelector(".container");
    if (container) container.style.overflow = "visible";
  }

  function forceClearTransparent(el) {
    if (!el) return;
    unclipViewer(el);
    el.style.background = "transparent";
    el.style.backgroundColor = "transparent";
    try {
      var scene = null;
      var syms = Object.getOwnPropertySymbols(el);
      for (var i = 0; i < syms.length; i++) {
        if (syms[i].description === "scene") scene = el[syms[i]];
      }
      if (scene && scene.renderer && scene.renderer.setClearColor) {
        scene.renderer.setClearColor(0x000000, 0);
      }
    } catch (e) {}
  }

  function armClip(el, clipName) {
    if (!el) return;
    try {
      if (clipName) {
        el.animationName = clipName;
        el.setAttribute("animation-name", clipName);
      }
      if (typeof el.pause === "function") el.pause();
      if (typeof el.currentTime === "number" || "currentTime" in el) el.currentTime = 0;
    } catch (e) {}
  }

  function scrubClips(p) {
    if (hand && handClipReady) {
      try {
        hand.currentTime = handTime(p);
      } catch (e) {}
    }
    if (arm && armClipReady) {
      try {
        arm.currentTime = armTime(p) + updateArmReach(p);
      } catch (e) {}
    }
  }

  function reduced() {
    return reduceMq.matches;
  }

  function mode() {
    if (landMq.matches) return "land";
    if (narrowMq.matches) return "narrow";
    if (phoneMq.matches) return "phone";
    return "desk";
  }

  function keysFor() {
    var m = mode();
    if (m === "narrow") return narrow;
    if (m === "phone") return phone;
    if (m === "land") return land;
    return desk;
  }

  function cloneKeys(src) {
    return src.map(function (k) {
      return {
        t: k.t,
        hand: {
          box: k.hand.box.slice(),
          op: k.hand.op,
          ori: k.hand.ori,
          orbit: k.hand.orbit.slice(),
          target: k.hand.target.slice(),
          fov: k.hand.fov,
          scale: typeof k.hand.scale === "number" ? k.hand.scale : 1,
          tx: typeof k.hand.tx === "number" ? k.hand.tx : 0,
          ty: typeof k.hand.ty === "number" ? k.hand.ty : 0,
          rot: typeof k.hand.rot === "number" ? k.hand.rot : 0
        },
        arm: {
          box: k.arm.box.slice(),
          op: k.arm.op,
          ori: k.arm.ori,
          orbit: k.arm.orbit.slice(),
          target: k.arm.target.slice(),
          fov: k.arm.fov,
          scale: typeof k.arm.scale === "number" ? k.arm.scale : 1,
          tx: typeof k.arm.tx === "number" ? k.arm.tx : 0,
          ty: typeof k.arm.ty === "number" ? k.arm.ty : 0,
          rot: typeof k.arm.rot === "number" ? k.arm.rot : 0
        }
      };
    });
  }

  function applyLayoutData(data) {
    if (!data) return;
    if (data.ctaWindows) ctaWindows = data.ctaWindows;
    if (data.desk) desk = data.desk;
    if (data.phone) phone = data.phone;
    narrow = data.narrow ? data.narrow : cloneKeys(phone);
    land = data.land ? data.land : cloneKeys(desk);
    if (!data.land) {
      land.forEach(function (k) {
        k.hand.box[0] = Math.max(k.hand.box[0], 46);
        k.arm.box[0] = Math.max(k.arm.box[0], 48);
      });
    }
    layoutReady = desk.length > 0 && phone.length > 0 && narrow.length > 0;
  }

  function layoutRunway() {
    if (!hero || !pin) return;
    var pinH = pin.offsetHeight || window.innerHeight;
    var travel =
      mode() === "phone" || mode() === "narrow"
        ? Math.max(window.innerHeight * 11.6, 9200)
        : Math.max(window.innerHeight * 10.6, 8600);
    hero.style.height = pinH + travel + "px";
    layoutStops();
  }

  var STOP_P = [0, 0.27, 0.6, 0.79, 1];
  var stopsWrap = null;

  function layoutStops() {
    if (!hero || !pin) return;
    if (!stopsWrap) {
      stopsWrap = document.createElement("div");
      stopsWrap.className = "scroll-hero-stops";
      stopsWrap.setAttribute("aria-hidden", "true");
      for (var i = 0; i < STOP_P.length; i++) {
        var m = document.createElement("div");
        m.className = "scroll-hero-stop";
        m.setAttribute("data-stop", String(STOP_P[i]));
        stopsWrap.appendChild(m);
      }
      hero.insertBefore(stopsWrap, hero.firstChild);
    }
    var travel = hero.offsetHeight - pin.offsetHeight;
    var marks = stopsWrap.children;
    for (var j = 0; j < marks.length; j++) {
      marks[j].style.top = (travel * STOP_P[j]).toFixed(1) + "px";
    }
  }

  function scrollProgress() {
    if (!hero || !pin) return 0;
    var header = document.querySelector(".site-header");
    var headerH = header ? header.getBoundingClientRect().height : 0;
    var travel = hero.offsetHeight - pin.offsetHeight;
    if (travel <= 1) return 0;
    return clamp((headerH - hero.getBoundingClientRect().top) / travel, 0, 1);
  }

  function num(v, d) {
    return typeof v === "number" ? v : d;
  }

  function sampleEl(a, b, s) {
    return {
      box: [
        lerp(a.box[0], b.box[0], s),
        lerp(a.box[1], b.box[1], s),
        lerp(a.box[2], b.box[2], s),
        lerp(a.box[3], b.box[3], s)
      ],
      op: lerp(a.op, b.op, s),
      ori: s < 0.5 ? a.ori : b.ori,
      orbit: [
        lerp(a.orbit[0], b.orbit[0], s),
        lerp(a.orbit[1], b.orbit[1], s),
        lerp(a.orbit[2], b.orbit[2], s)
      ],
      target: [
        lerp(a.target[0], b.target[0], s),
        lerp(a.target[1], b.target[1], s),
        lerp(a.target[2], b.target[2], s)
      ],
      fov: lerp(a.fov, b.fov, s),
      scale: lerp(num(a.scale, 1), num(b.scale, 1), s),
      tx: lerp(num(a.tx, 0), num(b.tx, 0), s),
      ty: lerp(num(a.ty, 0), num(b.ty, 0), s),
      rot: lerp(num(a.rot, 0), num(b.rot, 0), s)
    };
  }

  function sample(keys, u) {
    if (!keys || keys.length < 2) return null;
    u = clamp(u, 0, 1);
    var i = 0;
    while (i < keys.length - 2 && u > keys[i + 1].t) i += 1;
    var a = keys[i];
    var b = keys[i + 1];
    var s = ease((u - a.t) / Math.max(1e-6, b.t - a.t));
    return {
      hand: sampleEl(a.hand, b.hand, s),
      arm: sampleEl(a.arm, b.arm, s)
    };
  }

  function windowOpacity(p, range) {
    var a = range[0];
    var b = range[1];
    var fade = Math.min(0.045, (b - a) * 0.28);
    if (p < a || p > b) return 0;
    var inn = a <= 0 ? 1 : Math.min(1, (p - a) / fade);
    var out = b >= 1 ? 1 : Math.min(1, (b - p) / fade);
    return Math.max(0, Math.min(inn, out));
  }

  function applyViewer(el, state) {
    if (!el || !state) return;
    el.style.left = state.box[0].toFixed(2) + "%";
    el.style.top = state.box[1].toFixed(2) + "%";
    el.style.width = state.box[2].toFixed(2) + "%";
    el.style.height = state.box[3].toFixed(2) + "%";
    el.style.opacity = String(clamp(state.op, 0, 1));
    var sc = typeof state.scale === "number" ? state.scale : 1;
    var tx = typeof state.tx === "number" ? state.tx : 0;
    var ty = typeof state.ty === "number" ? state.ty : 0;
    var rot = typeof state.rot === "number" ? state.rot : 0;
    el.style.transformOrigin = "50% 50%";
    el.style.transform =
      "translate(" +
      tx.toFixed(2) +
      "%, " +
      ty.toFixed(2) +
      "%) rotate(" +
      rot.toFixed(2) +
      "deg) scale(" +
      sc.toFixed(3) +
      ")";
    if (state.op > 0.04 && sc > 0.05) el.classList.add("is-visible");
    else el.classList.remove("is-visible");
    if (state.ori) el.orientation = state.ori;
    el.cameraOrbit =
      state.orbit[0].toFixed(3) +
      "deg " +
      state.orbit[1].toFixed(3) +
      "deg " +
      state.orbit[2].toFixed(3) +
      "m";
    el.cameraTarget =
      state.target[0].toFixed(4) +
      "m " +
      state.target[1].toFixed(4) +
      "m " +
      state.target[2].toFixed(4) +
      "m";
    if (typeof state.fov === "number") {
      var f = state.fov.toFixed(2) + "deg";
      el.fieldOfView = f;
      el.minFieldOfView = f;
      el.maxFieldOfView = f;
    }
    if (typeof el.jumpCameraToGoal === "function") el.jumpCameraToGoal();
    if (typeof el.requestUpdate === "function") el.requestUpdate("camera-orbit");
  }

  function clipArmToStage(el, state, sw, sh) {
    if (!el || !state || !state.box || sw < 2 || sh < 2) return;
    var left = state.box[0] / 100 * sw;
    var top = state.box[1] / 100 * sh;
    var w = state.box[2] / 100 * sw;
    var h = state.box[3] / 100 * sh;
    if (w < 2 || h < 2) return;
    var tx = (typeof state.tx === "number" ? state.tx : 0) / 100 * w;
    var ty = (typeof state.ty === "number" ? state.ty : 0) / 100 * h;
    var rot = (typeof state.rot === "number" ? state.rot : 0) * Math.PI / 180;
    var sc = typeof state.scale === "number" ? state.scale : 1;
    if (sc < 0.05) sc = 0.05;
    var cos = Math.cos(-rot);
    var sin = Math.sin(-rot);
    var corners = [[-2, -2], [sw + 2, -2], [sw + 2, sh + 2], [-2, sh + 2]];
    var pts = [];
    for (var i = 0; i < corners.length; i++) {
      var x = corners[i][0] - left - tx;
      var y = corners[i][1] - top - ty;
      x -= w / 2;
      y -= h / 2;
      var xr = x * cos - y * sin;
      var yr = x * sin + y * cos;
      xr = xr / sc + w / 2;
      yr = yr / sc + h / 2;
      pts.push((xr / w * 100).toFixed(2) + "% " + (yr / h * 100).toFixed(2) + "%");
    }
    el.style.overflow = "visible";
    el.style.clipPath = "polygon(" + pts.join(", ") + ")";
    if (el.shadowRoot) {
      var box = el.shadowRoot.querySelector(".container");
      if (box) box.style.overflow = "visible";
    }
  }


  function activeBeatName(p) {
    var order = ["intro", "hand", "arm", "joint", "close"];
    var best = order[0];
    var bestOp = -1;
    for (var i = 0; i < order.length; i++) {
      var name = order[i];
      var win = ctaWindows[name];
      if (!win) continue;
      var op = windowOpacity(p, win);
      if (op > bestOp) {
        bestOp = op;
        best = name;
      }
    }
    if (bestOp <= 0) {
      if (p < 0.13) best = "intro";
      else if (p < 0.43) best = "hand";
      else if (p < 0.69) best = "arm";
      else if (p < 0.88) best = "joint";
      else best = "close";
    }
    return best;
  }

  function setDotIndex(idx) {
    if (!dots || !dots.length) return;
    var names = ["intro", "hand", "arm", "joint", "close"];
    if (idx < 0) idx = 0;
    if (idx > names.length - 1) idx = names.length - 1;
    var active = names[idx];
    for (var i = 0; i < dots.length; i++) {
      var el = dots[i];
      var name = el.getAttribute("data-dot");
      if (name === active) el.classList.add("is-active");
      else el.classList.remove("is-active");
    }
  }

  function applyDots(p) {
    if (!dots || !dots.length) return;
    var active;
    if (reduced()) active = "intro";
    else {
      var names = ["intro", "hand", "arm", "joint", "close"];
      var idx = 0;
      var bestD = Infinity;
      for (var di = 0; di < STOP_P.length; di++) {
        var dd = Math.abs(STOP_P[di] - p);
        if (dd < bestD) {
          bestD = dd;
          idx = di;
        }
      }
      active = names[idx] || activeBeatName(p);
    }
    for (var i = 0; i < dots.length; i++) {
      var el = dots[i];
      var name = el.getAttribute("data-dot");
      if (name === active) el.classList.add("is-active");
      else el.classList.remove("is-active");
    }
  }

  function applyBeats(p) {
    var show = reduced() ? { intro: 1 } : null;
    beats.forEach(function (el) {
      var name = el.getAttribute("data-beat");
      var win = ctaWindows[name];
      var op = 0;
      if (show) {
        op = show[name] || 0;
      } else if (win) {
        op = windowOpacity(p, win);
      }
      el.style.opacity = String(op);
      el.style.transform = op > 0.02 ? "none" : "translateY(0.6rem)";
      if (op > 0.12) el.classList.add("is-on");
      else el.classList.remove("is-on");
      el.setAttribute("aria-hidden", op > 0.2 ? "false" : "true");
    });
  }

  function applyQuality() {
    var isPhone = mode() === "phone" || mode() === "narrow";
    [hand, arm].forEach(function (v) {
      if (!v) return;
      v.shadowIntensity = isPhone ? 0.14 : 0.22;
      v.shadowSoftness = 1;
      v.exposure = isPhone ? 1.05 : 1.08;
    });
  }

  var ARM_REACH_S = 0.21;
  var ARM_REACH_MS = 2200;
  var armReach = 0;
  var armReachFrom = 0;
  var armReachTo = 0;
  var armReachT0 = 0;
  var armReachDur = 0;

  function armReachFade(p) {
    if (p >= 0.48 && p <= 0.66) return 1;
    if (p > 0.66 && p < 0.72) return (0.72 - p) / 0.06;
    if (p < 0.48 && p > 0.38) return (p - 0.38) / 0.1;
    return 0;
  }

  function updateArmReach(p) {
    if (reduced() || mode() !== "desk") {
      armReach = 0;
      armReachDur = 0;
      return 0;
    }
    var fade = armReachFade(p);
    var atStop = !traveling && Math.abs(p - STOP_P[2]) < 0.02;
    if (!atStop && armReachDur > 0) armReachDur = 0;
    if (atStop && armReachDur === 0 && armReach < ARM_REACH_S - 0.001) {
      armReachFrom = armReach;
      armReachTo = ARM_REACH_S;
      armReachT0 = performance.now();
      armReachDur = ARM_REACH_MS;
    }
    if (armReachDur > 0) {
      var u = clamp((performance.now() - armReachT0) / ARM_REACH_MS, 0, 1);
      var e = 1 - Math.pow(1 - u, 3);
      armReach = armReachFrom + (armReachTo - armReachFrom) * e;
      if (u >= 1) armReachDur = 0;
    }
    if (fade <= 0 && !atStop) {
      armReach = 0;
      armReachDur = 0;
    }
    return armReach * fade;
  }

  function uncropNarrowHand(state, p) {
    if (!state || mode() !== "narrow") return;
    if (p <= 0.12 || p >= 0.44) return;
    if (state.op < 0.5 || state.scale < 1.15) return;
    if (Math.abs(state.scale - 1.22) > 0.02) return;
    if (Math.abs(state.target[1] + 0.02) > 0.012) return;
    if (Math.abs(state.target[2] - 0.06) > 0.012) return;
    var origX = state.target[0];
    var frac = clamp((origX + 0.03) / 0.03, 0, 1);
    if (p < 0.16) frac *= smooth01((p - 0.12) / 0.04);
    if (frac <= 0) return;
    if (p >= 0.16) state.target[0] = -0.03;
    else state.target[0] = lerp(origX, -0.03, frac);
    if (p >= 0.16 && p <= 0.38) {
      state.target[1] = -0.02;
      state.target[2] = 0.06;
    }
    state.tx = num(state.tx, 0) + frac * (15.34 - 26);
    state.ty = num(state.ty, 0) + frac * (-9.46 - -8);
  }

  function apply(p) {
    if (arm) {
      arm.style.overflow = "";
      arm.style.clipPath = "";
    }
    unclipViewer(hand);
    unclipViewer(arm);
    applyBeats(p);
    applyDots(p);
    scrubClips(p);
    if (!layoutReady) return;
    var u = reduced() ? 0 : p;
    var st = sample(keysFor(), u);
    if (!st) return;
    uncropNarrowHand(st.hand, u);
    var stage = pin || hero;
    var sw = (stage && stage.clientWidth) || window.innerWidth;
    var sh = (stage && stage.clientHeight) || window.innerHeight;
    if ((mode() === "phone" || mode() === "narrow") && (u <= 0.12 || u >= 0.88)) {
      var phoneLayout = sample(narrow, u);
      if (phoneLayout) {
        st.hand = phoneLayout.hand;
        st.arm = phoneLayout.arm;
        if (sw >= 600 && sw <= 900) {
          var refW = 600;
          var mid = clamp((900 - sw) / 300, 0, 1);
          var handW = phoneLayout.hand.box[2] * refW / sw;
          var armW = phoneLayout.arm.box[2] * refW / sw;
          var handXPhone = phoneLayout.hand.box[0] * refW / sw;
          var armXPhone = phoneLayout.arm.box[0] * refW / sw;
          var handXStart = 23.4;
          var armXStart = 64.1;
          st.hand.box[0] = lerp(handXStart, handXPhone, mid);
          st.hand.box[1] = phoneLayout.hand.box[1];
          st.hand.box[2] = handW;
          st.hand.box[3] = phoneLayout.hand.box[3];
          st.hand.scale = phoneLayout.hand.scale * 0.74;
          st.hand.ty = phoneLayout.hand.ty + 0.6;
          st.arm.box[0] = lerp(armXStart, armXPhone, mid);
          st.arm.box[1] = phoneLayout.arm.box[1];
          st.arm.box[2] = armW;
          st.arm.box[3] = phoneLayout.arm.box[3];
          st.arm.scale = phoneLayout.arm.scale * 1.38;
          st.arm.ty = -16.4;
        }
      }
    }
    var armSection = st.arm.op >= 0.45 && u >= 0.42 && u <= 0.7;
    var outroPose = u >= 0.88;
    if ((armSection || outroPose) && sw >= 2 && sh >= 2) {
      var poseLayout = sample(desk, 0.57);
      if (poseLayout) {
        st.arm.orbit = [-12, 62, 1.02];
        st.arm.target = [-0.12, 0.08, 0.05];
        st.arm.fov = 28;
        st.arm.ori = poseLayout.arm.ori;
        st.arm.op = 1;
        st.arm.tx = 0;
        st.arm.ty = 0;
        st.arm.rot = -16;
        var aspect = (82 / 100 * 1440) / (120 / 100 * 900);
        var boxHpx = sh * 1.2;
        var boxWpx = boxHpx * aspect;
        var armLeftFrac = 0.255;
        var armRightFrac = 0.925;
        var margin = Math.max(22, sw * 0.038);
        var leftPx;
        var topPx;
        if (outroPose && sw <= 900) {
          boxHpx = sh * (sw <= 600 ? 0.46 : 0.58);
          boxWpx = boxHpx * aspect;
          leftPx = sw - margin - armRightFrac * boxWpx;
          topPx = sh * (sw <= 600 ? 0.52 : 0.40);
        } else {
          var armWpx = (armRightFrac - armLeftFrac) * boxWpx;
          if (armWpx > sw - 2 * margin) {
            var fit = (sw - 2 * margin) / armWpx;
            boxWpx *= fit;
            boxHpx *= fit;
          }
          if (sw >= 901) {
            if (armSection) {
              leftPx = sw * 0.59 - boxWpx / 2;
            } else {
              leftPx = sw - margin - armRightFrac * boxWpx;
              var visualLeft = leftPx + armLeftFrac * boxWpx;
              if (visualLeft < sw * 0.52) leftPx += sw * 0.52 - visualLeft;
            }
          } else {
            leftPx = (sw - margin) - armRightFrac * boxWpx;
            if (leftPx + armLeftFrac * boxWpx < margin) {
              leftPx = margin - armLeftFrac * boxWpx;
            }
          }
          topPx = -sh * 0.12;
          if (boxHpx < sh * 1.19) {
            topPx = Math.min(-sh * 0.04, sh * 0.94 - boxHpx * 0.887);
          }
        }
        if (!(armSection && sw <= 600) && !(outroPose && sw <= 900)) leftPx -= sw * 0.055;
        st.arm.box = [
          (leftPx / sw) * 100,
          (topPx / sh) * 100,
          (boxWpx / sw) * 100,
          (boxHpx / sh) * 100
        ];
        st.arm.scale = 1.04;
      }
      if (arm) {
        arm.style.overflow = "visible";
        arm.style.clipPath = "";
        if (typeof st.arm.fov === "number") {
          var poseFov = st.arm.fov.toFixed(2) + "deg";
          arm.fieldOfView = poseFov;
          arm.minFieldOfView = poseFov;
          arm.maxFieldOfView = poseFov;
        }
        if (armClipReady) {
          try {
            arm.currentTime = Math.min(ARM_DUR - 1e-4, 0.57 * ARM_DUR);
          } catch (e) {}
        }
        if (arm.shadowRoot) {
          var armBox = arm.shadowRoot.querySelector(".container");
          if (armBox) armBox.style.overflow = "visible";
        }
      }
    }
    applyViewer(hand, st.hand);
    applyViewer(arm, st.arm);
    if ((armSection || outroPose) && arm) clipArmToStage(arm, st.arm, sw, sh);
  }

  function bothReady() {
    return handReady && armReady;
  }

  function markReady() {
    if (bothReady() && status) status.classList.add("is-ready");
    applyQuality();
    apply(reduced() ? 0 : currentP);
  }

  function tick() {
    ticking = true;
    targetP = reduced() ? 0 : scrollProgress();
    currentP += (targetP - currentP) * 0.18;
    if (Math.abs(targetP - currentP) < 0.0005) currentP = targetP;
    apply(currentP);
    requestAnimationFrame(tick);
  }

  function onResize() {
    layoutRunway();
    applyQuality();
    apply(reduced() ? 0 : currentP);
    var nextMode = mode();
    if (layoutReady && bothReady() && lastMode && lastMode !== nextMode && arm && typeof arm.updateFraming === "function") {
      arm.updateFraming();
      apply(reduced() ? 0 : currentP);
    }
    lastMode = nextMode;
  }

  var wheelLocked = false;
  var wheelAccum = 0;
  var wheelQuiet = 0;
  var wheelDir = 0;
  var lastWheelStamp = -1e9;
  var lastWheelMag = 0;
  var lastWheelDir = 0;
  var lastStepAt = -1e9;
  var gestureStepped = false;
  var traveling = false;
  var travelRaf = 0;

  function scrollYForP(v) {
    var header = document.querySelector(".site-header");
    var headerH = header ? header.getBoundingClientRect().height : 0;
    var travel = hero.offsetHeight - pin.offsetHeight;
    return hero.getBoundingClientRect().top + window.scrollY - headerH + travel * v;
  }

  function releaseGesture() {
    clearTimeout(wheelQuiet);
    wheelQuiet = setTimeout(function () {
      gestureStepped = false;
      wheelAccum = 0;
      wheelDir = 0;
    }, 280);
  }

  function animateTravel(destP, destIndex) {
    if (travelRaf) cancelAnimationFrame(travelRaf);
    var startY = window.scrollY;
    var endY = Math.max(0, scrollYForP(destP));
    var start = performance.now();
    var fromArm = Math.abs(scrollProgress() - STOP_P[2]) < 0.05;
    var dur = destIndex === 2 || fromArm ? 2200 : 1100;
    traveling = true;
    gestureStepped = true;
    lastStepAt = start;
    function frame(now) {
      var u = Math.min(1, (now - start) / dur);
      var e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      window.scrollTo(0, startY + (endY - startY) * e);
      if (u < 1) {
        travelRaf = requestAnimationFrame(frame);
        return;
      }
      window.scrollTo(0, endY);
      traveling = false;
      gestureStepped = false;
      travelRaf = 0;
      setDotIndex(destIndex);
    }
    travelRaf = requestAnimationFrame(frame);
  }

  function onWheel(e) {
    if (reduced() || !hero || !pin) return;
    if (e.ctrlKey) return;
    if (traveling) {
      e.preventDefault();
      return;
    }
    var dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 16;
    else if (e.deltaMode === 2) dy *= window.innerHeight;
    if (!dy) return;
    var stamp = performance.now();
    var mag = Math.abs(dy);
    var dirNow = dy > 0 ? 1 : -1;
    var withinBurst = gestureStepped && stamp - lastStepAt < 700;
    var sameDir = dirNow === lastWheelDir;
    lastWheelStamp = stamp;
    lastWheelMag = mag;
    lastWheelDir = dirNow;
    var p = scrollProgress();
    var y = window.scrollY;
    var hdr = document.querySelector(".site-header");
    var headerH = hdr ? hdr.getBoundingClientRect().height : 0;
    var lastY = scrollYForP(1) + headerH;
    if (dy > 0 && y >= lastY - 2) {
      e.preventDefault();
      if (gestureStepped && withinBurst && sameDir) {
        releaseGesture();
        return;
      }
      gestureStepped = true;
      lastStepAt = performance.now();
      var after = document.querySelector(".ref-specs") || hero.nextElementSibling;
      var dest = after ? after.getBoundingClientRect().top + window.scrollY - headerH : lastY + window.innerHeight;
      window.scrollTo({ top: Math.max(0, dest), behavior: "auto" });
      apply(scrollProgress());
      releaseGesture();
      return;
    }
    if (dy < 0 && y > lastY + 2) {
      var reentry = document.querySelector(".ref-specs") || hero.nextElementSibling;
      var reentryY = reentry ? reentry.getBoundingClientRect().top + window.scrollY - headerH : lastY;
      if (y > reentryY + window.innerHeight * 0.6) return;
      e.preventDefault();
      if (gestureStepped && withinBurst && sameDir) {
        releaseGesture();
        return;
      }
      gestureStepped = true;
      window.scrollTo({ top: Math.max(0, scrollYForP(1)), behavior: "auto" });
      targetP = 1;
      currentP = 1;
      apply(currentP);
      setDotIndex(STOP_P.length - 1);
      lastStepAt = performance.now();
      releaseGesture();
      return;
    }
    if (dy < 0 && p <= 0.0005 && y <= scrollYForP(0) + 2) return;
    e.preventDefault();
    if (gestureStepped && withinBurst && sameDir) {
      releaseGesture();
      return;
    }
    if (wheelAccum !== 0 && (wheelAccum > 0) !== (dy > 0)) wheelAccum = 0;
    wheelAccum += dy;
    if (Math.abs(wheelAccum) < 24) return;
    var dir = wheelAccum > 0 ? 1 : -1;
    wheelAccum = 0;
    var cur = scrollProgress();
    var idx = 0;
    var bestD = Infinity;
    for (var i = 0; i < STOP_P.length; i++) {
      var dd = Math.abs(STOP_P[i] - cur);
      if (dd < bestD) {
        bestD = dd;
        idx = i;
      }
    }
    var next = idx + dir;
    if (bestD >= 0.03) {
      if (dir > 0) {
        next = STOP_P.length - 1;
        for (var a = 0; a < STOP_P.length; a++) {
          if (STOP_P[a] > cur + 0.004) {
            next = a;
            break;
          }
        }
      } else {
        next = 0;
        for (var b = STOP_P.length - 1; b >= 0; b--) {
          if (STOP_P[b] < cur - 0.004) {
            next = b;
            break;
          }
        }
      }
    }
    if (next < 0) next = 0;
    if (next > STOP_P.length - 1) {
      gestureStepped = true;
      var afterHero = document.querySelector(".ref-specs") || hero.nextElementSibling;
      var outY = afterHero ? afterHero.getBoundingClientRect().top + window.scrollY - headerH : lastY + window.innerHeight;
      window.scrollTo({ top: Math.max(0, outY), behavior: "auto" });
      setDotIndex(STOP_P.length - 1);
      lastStepAt = performance.now();
      releaseGesture();
      return;
    }
    wheelDir = dir;
    gestureStepped = true;
    animateTravel(STOP_P[next], next);
    releaseGesture();
  }

  window.addEventListener("wheel", onWheel, { passive: false });

  layoutRunway();
  lastMode = mode();
  window.addEventListener("resize", onResize, { passive: true });
  window.addEventListener("orientationchange", function () {
    setTimeout(onResize, 80);
  });

  var loaderGone = false;
  var handDrawn = false;
  var armDrawn = false;
  var revealWait = false;

  function hideIntroLoader() {
    if (loaderGone) return;
    loaderGone = true;
    var loader = document.getElementById("intro-loader");
    if (!loader) return;
    var logo = loader.querySelector(".intro-loader-logo");
    var brand = document.querySelector(".site-header .brand img");
    var header = document.querySelector(".site-header");
    var headerH = header ? header.getBoundingClientRect().height : 72;
    var finished = false;
    function finish() {
      if (finished) return;
      finished = true;
      loader.classList.add("is-done");
    }
    if (logo) {
      logo.style.animation = "none";
      logo.style.transform = "translate(-50%, -50%)";
    }
    var from = logo ? logo.getBoundingClientRect() : null;
    var to = brand ? brand.getBoundingClientRect() : null;
    if (logo && from) {
      logo.style.animation = "none";
      logo.style.transformOrigin = "0 0";
      logo.style.transform = "none";
      logo.style.left = from.left + "px";
      logo.style.top = from.top + "px";
      logo.style.width = from.width + "px";
      logo.style.height = from.height + "px";
    }
    var fullH = loader.getBoundingClientRect().height;
    loader.classList.add("is-leaving");
    var ms = 880;
    var easing = "cubic-bezier(0.45, 0, 0.2, 1)";
    var clip = loader.animate([
      { height: fullH + "px" },
      { height: headerH + "px" }
    ], { duration: ms, easing: easing, fill: "forwards" });
    if (logo && from && to && to.width > 0 && from.width > 0) {
      var scale = to.width / from.width;
      logo.animate([
        { transform: "translate(0px, 0px) scale(1)" },
        { transform: "translate(" + (to.left - from.left) + "px, " + (to.top - from.top) + "px) scale(" + scale + ")" }
      ], { duration: ms, easing: easing, fill: "forwards" });
    }
    clip.onfinish = finish;
    setTimeout(finish, ms + 700);
  }

  function viewerScene(el) {
    if (!el) return null;
    var syms = Object.getOwnPropertySymbols(el);
    for (var i = 0; i < syms.length; i++) {
      if (syms[i].description === "scene") return el[syms[i]];
    }
    return null;
  }

  function maybeRevealIntro() {
    if (loaderGone || revealWait) return;
    if (!handReady || !armReady || !layoutReady || !handDrawn || !armDrawn) return;
    revealWait = true;
    apply(reduced() ? 0 : currentP);
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        hideIntroLoader();
      });
    });
  }

  function watchDrawn(el, mark) {
    function begin() {
      var scene = viewerScene(el);
      var start = scene && typeof scene.renderCount === "number" ? scene.renderCount : 0;
      var frames = 0;
      function frame() {
        frames += 1;
        var now = scene && typeof scene.renderCount === "number" ? scene.renderCount : start;
        if (now > start || frames > 8) {
          mark();
          maybeRevealIntro();
          return;
        }
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    }
    if (el.loaded) begin();
    else el.addEventListener("load", begin);
  }

  function onHandLoaded() {
    forceClearTransparent(hand);
    armClip(hand, "hero_scroll");
    handClipReady = true;
    handReady = true;
    scrubClips(reduced() ? 0 : currentP);
    markReady();
    maybeRevealIntro();
  }

  function onArmLoaded() {
    forceClearTransparent(arm);
    armClip(arm, "hero_scroll");
    armClipReady = true;
    armReady = true;
    scrubClips(reduced() ? 0 : currentP);
    markReady();
    maybeRevealIntro();
  }

  if (hand) {
    hand.addEventListener("load", onHandLoaded);
    hand.addEventListener("error", function () {
      if (status) {
        status.classList.remove("is-ready");
        status.textContent = "Hand model did not load (" + (hand.getAttribute("src") || "models/hero_scroll/hand_landing_latest_rim.glb") + ")";
      }
      hideIntroLoader();
    });
    watchDrawn(hand, function () { handDrawn = true; });
    if (hand.loaded) onHandLoaded();
  }
  if (arm) {
    arm.addEventListener("load", onArmLoaded);
    arm.addEventListener("error", function () {
      if (status) {
        status.classList.remove("is-ready");
        status.textContent = "Arm model did not load (models/hero_scroll/arm_covered_hero_anim.glb)";
      }
      hideIntroLoader();
    });
    watchDrawn(arm, function () { armDrawn = true; });
    if (arm.loaded) onArmLoaded();
  }

  fetch("layout.json", { cache: "no-store" })
    .then(function (res) {
      if (!res.ok) throw new Error("layout missing");
      return res.json();
    })
    .then(function (data) {
      applyLayoutData(data);
      apply(reduced() ? 0 : currentP);
      maybeRevealIntro();
    })
    .catch(function () {
      if (status) {
        status.classList.remove("is-ready");
        status.textContent = "Layout JSON did not load";
      }
      hideIntroLoader();
    });

  if (!ticking) requestAnimationFrame(tick);
  if (reduceMq.addEventListener) {
    reduceMq.addEventListener("change", function () {
      currentP = reduced() ? 0 : scrollProgress();
      apply(currentP);
    });
  }

  window.__heroElementsSnap = function (p) {
    var v = clamp(Number(p) || 0, 0, 1);
    targetP = v;
    currentP = v;
    if (!reduced()) {
      var header = document.querySelector(".site-header");
      var headerH = header ? header.getBoundingClientRect().height : 0;
      var travel = hero.offsetHeight - pin.offsetHeight;
      var y = hero.getBoundingClientRect().top + window.scrollY - headerH + travel * v;
      window.scrollTo(0, Math.max(0, y));
    } else {
      v = 0;
      targetP = 0;
      currentP = 0;
    }
    apply(currentP);
    return {
      progress: currentP,
      mode: mode(),
      handTime: handTime(currentP),
      armTime: armTime(currentP),
      hand: {
        orbit: hand && hand.cameraOrbit,
        target: hand && hand.cameraTarget,
        ori: hand && hand.orientation,
        box: hand && [hand.style.left, hand.style.top, hand.style.width, hand.style.height],
        op: hand && hand.style.opacity,
        transform: hand && hand.style.transform,
        currentTime: hand && hand.currentTime,
        animationName: hand && hand.animationName
      },
      arm: {
        orbit: arm && arm.cameraOrbit,
        target: arm && arm.cameraTarget,
        ori: arm && arm.orientation,
        box: arm && [arm.style.left, arm.style.top, arm.style.width, arm.style.height],
        op: arm && arm.style.opacity,
        transform: arm && arm.style.transform,
        currentTime: arm && arm.currentTime,
        animationName: arm && arm.animationName
      }
    };
  };

  window.__heroElementsLayout = function () {
    return { desk: desk, phone: phone, narrow: narrow, land: land, ctaWindows: ctaWindows };
  };
})();
