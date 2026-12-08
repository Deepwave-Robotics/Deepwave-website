(function () {
  var hero = document.getElementById("scroll-hero");
  var pin = document.getElementById("scroll-hero-pin");
  var hand = document.getElementById("hero-hand");
  var arm = document.getElementById("hero-arm");
  var status = document.getElementById("hero-status");
  var beats = document.querySelectorAll("[data-beat]");
  var reduceMq = window.matchMedia("(prefers-reduced-motion: reduce)");
  var phoneMq = window.matchMedia("(max-width: 900px)");
  var landMq = window.matchMedia("(max-height: 520px) and (orientation: landscape)");
  var targetP = 0;
  var currentP = 0;
  var handReady = false;
  var armReady = false;
  var layoutReady = false;
  var ticking = false;
  var ctaWindows = {
    intro: [0, 0.1],
    hand: [0.16, 0.38],
    arm: [0.48, 0.66],
    joint: [0.72, 0.86],
    close: [0.9, 1]
  };
  var desk = [];
  var phone = [];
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

  function armTime(p) {
    if (reduced()) return 0;
    var u = clamp(p, 0, 1);
    return Math.min(ARM_DUR - 1e-4, u * ARM_DUR);
  }


  function forceClearTransparent(el) {
    if (!el) return;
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
        arm.currentTime = armTime(p);
      } catch (e) {}
    }
  }

  function reduced() {
    return reduceMq.matches;
  }

  function mode() {
    if (landMq.matches) return "land";
    if (phoneMq.matches) return "phone";
    return "desk";
  }

  function keysFor() {
    var m = mode();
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
    land = data.land ? data.land : cloneKeys(desk);
    if (!data.land) {
      land.forEach(function (k) {
        k.hand.box[0] = Math.max(k.hand.box[0], 46);
        k.arm.box[0] = Math.max(k.arm.box[0], 48);
      });
    }
    layoutReady = desk.length > 0 && phone.length > 0;
  }

  function layoutRunway() {
    if (!hero || !pin) return;
    var pinH = pin.offsetHeight || window.innerHeight;
    var travel =
      mode() === "phone"
        ? Math.max(window.innerHeight * 11.6, 9200)
        : Math.max(window.innerHeight * 10.6, 8600);
    hero.style.height = pinH + travel + "px";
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
    var isPhone = mode() === "phone";
    [hand, arm].forEach(function (v) {
      if (!v) return;
      v.shadowIntensity = isPhone ? 0.14 : 0.22;
      v.shadowSoftness = 1;
      v.exposure = isPhone ? 1.05 : 1.08;
    });
  }

  function apply(p) {
    applyBeats(p);
    scrubClips(p);
    if (!layoutReady) return;
    var u = reduced() ? 0 : p;
    var st = sample(keysFor(), u);
    if (!st) return;
    applyViewer(hand, st.hand);
    applyViewer(arm, st.arm);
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
  }

  layoutRunway();
  window.addEventListener("resize", onResize, { passive: true });
  window.addEventListener("orientationchange", function () {
    setTimeout(onResize, 80);
  });

  function onHandLoaded() {
    forceClearTransparent(hand);
    armClip(hand, "hero_scroll");
    handClipReady = true;
    handReady = true;
    scrubClips(reduced() ? 0 : currentP);
    markReady();
  }

  function onArmLoaded() {
    forceClearTransparent(arm);
    armClip(arm, "hero_scroll");
    armClipReady = true;
    armReady = true;
    scrubClips(reduced() ? 0 : currentP);
    markReady();
  }

  if (hand) {
    hand.addEventListener("load", onHandLoaded);
    hand.addEventListener("error", function () {
      if (status) {
        status.classList.remove("is-ready");
        status.textContent = "Hand model did not load (models/hero_scroll/hand_anim.glb)";
      }
    });
    if (hand.loaded) onHandLoaded();
  }
  if (arm) {
    arm.addEventListener("load", onArmLoaded);
    arm.addEventListener("error", function () {
      if (status) {
        status.classList.remove("is-ready");
        status.textContent = "Arm model did not load (models/hero_scroll/arm_covered_hero_anim.glb)";
      }
    });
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
    })
    .catch(function () {
      if (status) {
        status.classList.remove("is-ready");
        status.textContent = "Layout JSON did not load";
      }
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
    return { desk: desk, phone: phone, land: land, ctaWindows: ctaWindows };
  };
})();
