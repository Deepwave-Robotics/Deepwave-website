(function () {
  var hero = document.getElementById("scroll-hero");
  var pin = document.getElementById("scroll-hero-pin");
  var viewer = document.getElementById("hero-scroll-viewer");
  var status = document.querySelector(".scroll-hero-status");
  var beats = document.querySelectorAll("[data-beat]");
  var reduceMq = window.matchMedia("(prefers-reduced-motion: reduce)");
  var phoneMq = window.matchMedia("(max-width: 900px)");
  var targetP = 0;
  var currentP = 0;
  var loaded = false;
  var duration = 16;
  var ticking = false;
  var layout = null;

  var camDesk = [
    { t: 0, orbit: [18, 66, 1.08], target: [-0.14, 0.1, 0] },
    { t: 0.08, orbit: [18, 66, 1.04], target: [-0.14, 0.1, 0] },
    { t: 0.16, orbit: [16, 70, 0.86], target: [0.05, 0.1, 0] },
    { t: 0.38, orbit: [16, 70, 0.8], target: [0.05, 0.1, 0] },
    { t: 0.48, orbit: [8, 68, 0.88], target: [-0.08, 0, 0] },
    { t: 0.66, orbit: [8, 68, 0.84], target: [-0.08, 0, 0] },
    { t: 0.72, orbit: [6, 104, 0.58], target: [0.12, 0.04, 0.22] },
    { t: 0.86, orbit: [6, 104, 0.56], target: [0.12, 0.04, 0.22] },
    { t: 0.92, orbit: [18, 64, 1.08], target: [-0.12, 0.04, 0] },
    { t: 1, orbit: [18, 64, 1.08], target: [-0.12, 0.04, 0] }
  ];
  var camPhone = [
    { t: 0, orbit: [18, 66, 1.7], target: [-0.28, 0.08, 0] },
    { t: 0.08, orbit: [18, 66, 1.66], target: [-0.28, 0.08, 0] },
    { t: 0.16, orbit: [14, 70, 1.26], target: [-0.08, 0.08, 0] },
    { t: 0.38, orbit: [14, 70, 1.16], target: [-0.08, 0.08, 0] },
    { t: 0.48, orbit: [8, 68, 1.08], target: [-0.02, 0.02, 0] },
    { t: 0.66, orbit: [8, 68, 1.02], target: [-0.02, 0.02, 0] },
    { t: 0.72, orbit: [6, 104, 0.98], target: [-0.02, 0.04, 0.18] },
    { t: 0.86, orbit: [6, 104, 0.92], target: [-0.02, 0.04, 0.18] },
    { t: 0.92, orbit: [18, 64, 1.5], target: [-0.18, 0.06, 0] },
    { t: 1, orbit: [18, 64, 1.5], target: [-0.18, 0.06, 0] }
  ];
  var camLand = [
    { t: 0, orbit: [18, 66, 1.08], target: [-0.14, 0.1, 0] },
    { t: 0.08, orbit: [18, 66, 1.04], target: [-0.14, 0.1, 0] },
    { t: 0.16, orbit: [16, 70, 0.86], target: [0.05, 0.1, 0] },
    { t: 0.38, orbit: [16, 70, 0.8], target: [0.05, 0.1, 0] },
    { t: 0.48, orbit: [8, 68, 0.88], target: [-0.08, 0, 0] },
    { t: 0.66, orbit: [8, 68, 0.84], target: [-0.08, 0, 0] },
    { t: 0.72, orbit: [6, 104, 0.58], target: [0.12, 0.04, 0.22] },
    { t: 0.86, orbit: [6, 104, 0.56], target: [0.12, 0.04, 0.22] },
    { t: 0.92, orbit: [18, 64, 1.08], target: [-0.12, 0.04, 0] },
    { t: 1, orbit: [18, 64, 1.08], target: [-0.12, 0.04, 0] }
  ];

  var ctaWindows = {
    intro: [0, 0.10],
    hand: [0.16, 0.38],
    arm: [0.48, 0.66],
    joint: [0.72, 0.86],
    close: [0.90, 1]
  };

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

  function reduced() {
    return reduceMq.matches;
  }

  function isPhone() {
    return phoneMq.matches;
  }

  function layoutRunway() {
    if (!hero || !pin) return;
    var pinH = pin.offsetHeight || window.innerHeight;
    var travel;
    if (isPhone()) {
      travel = Math.max(window.innerHeight * 11.6, 9200);
    } else {
      travel = Math.max(window.innerHeight * 10.6, 8600);
    }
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

  function sampleCam(keys, u) {
    u = clamp(u, 0, 1);
    var i = 0;
    while (i < keys.length - 2 && u > keys[i + 1].t) i += 1;
    var a = keys[i];
    var b = keys[i + 1];
    var s = ease((u - a.t) / Math.max(1e-6, b.t - a.t));
    return {
      orbit: [
        lerp(a.orbit[0], b.orbit[0], s),
        lerp(a.orbit[1], b.orbit[1], s),
        lerp(a.orbit[2], b.orbit[2], s)
      ],
      target: [
        lerp(a.target[0], b.target[0], s),
        lerp(a.target[1], b.target[1], s),
        lerp(a.target[2], b.target[2], s)
      ]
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

  function applyLayoutCameras(data) {
    if (!data || !data.cameras) return;
    if (data.cameras.desktop) camDesk = data.cameras.desktop;
    if (data.cameras.phone) camPhone = data.cameras.phone;
    if (data.cameras.landscape) camLand = data.cameras.landscape;
    if (data.ctaWindows) ctaWindows = data.ctaWindows;
    if (typeof data.duration_s === "number" && data.duration_s > 0) duration = data.duration_s;
  }

  function capPixelRatio() {
    if (!viewer || !viewer.shadowRoot) return;
    var cap = isPhone() ? 1.15 : 1.75;
    var pr = Math.min(window.devicePixelRatio || 1, cap);
    var canvas = viewer.shadowRoot.querySelector("canvas");
    if (!canvas) return;
    var seen = [];
    function hunt(obj, depth) {
      if (!obj || depth > 4) return false;
      if (seen.indexOf(obj) !== -1) return false;
      if (typeof obj === "object") seen.push(obj);
      if (obj && typeof obj.setPixelRatio === "function" && obj.domElement === canvas) {
        try {
          obj.setPixelRatio(pr);
          return true;
        } catch (err) {}
      }
      var keys;
      try {
        keys = Object.getOwnPropertyNames(obj).concat(Object.getOwnPropertySymbols(obj));
      } catch (err) {
        return false;
      }
      for (var i = 0; i < keys.length; i += 1) {
        var val;
        try {
          val = obj[keys[i]];
        } catch (err) {
          continue;
        }
        if (val && typeof val === "object") {
          if (hunt(val, depth + 1)) return true;
        }
      }
      return false;
    }
    hunt(viewer, 0);
  }

  function applyQuality() {
    if (!viewer) return;
    if (isPhone()) {
      viewer.shadowIntensity = 0.22;
      viewer.shadowSoftness = 1;
      viewer.exposure = 1.05;
    } else {
      viewer.shadowIntensity = 0.45;
      viewer.shadowSoftness = 0.85;
      viewer.exposure = 1.08;
    }
    capPixelRatio();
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

  function apply(p) {
    applyBeats(p);
    if (!viewer || !loaded) return;
    var u = reduced() ? 0 : p;
    if (typeof viewer.duration === "number" && !isNaN(viewer.duration) && viewer.duration > 0) {
      duration = viewer.duration;
    }
    try {
      viewer.pause();
      var t = u * duration;
      if (duration > 0 && t >= duration) t = Math.max(0, duration - 1e-4);
      viewer.currentTime = t;
    } catch (err) {}
    var keys = camDesk;
    if (window.matchMedia("(max-height: 520px) and (orientation: landscape)").matches) {
      keys = camLand;
    } else if (isPhone()) {
      keys = camPhone;
    }
    var cam = sampleCam(keys, u);
    viewer.cameraOrbit =
      cam.orbit[0].toFixed(3) + "deg " + cam.orbit[1].toFixed(3) + "deg " + cam.orbit[2].toFixed(3) + "m";
    viewer.cameraTarget =
      cam.target[0].toFixed(4) + "m " + cam.target[1].toFixed(4) + "m " + cam.target[2].toFixed(4) + "m";
    if (typeof viewer.jumpCameraToGoal === "function") viewer.jumpCameraToGoal();
    if (typeof viewer.requestUpdate === "function") viewer.requestUpdate("camera-orbit");
  }

  function tick() {
    ticking = true;
    targetP = reduced() ? 0 : scrollProgress();
    currentP += (targetP - currentP) * 0.16;
    if (Math.abs(targetP - currentP) < 0.0005) currentP = targetP;
    apply(currentP);
    requestAnimationFrame(tick);
  }

  function onLoad() {
    loaded = true;
    if (status) status.classList.add("is-ready");
    if (viewer.availableAnimations && viewer.availableAnimations.indexOf("hero_scroll") !== -1) {
      viewer.animationName = "hero_scroll";
    }
    try {
      viewer.pause();
    } catch (err) {}
    applyQuality();
    currentP = reduced() ? 0 : scrollProgress();
    apply(currentP);
  }

  function onResize() {
    layoutRunway();
    applyQuality();
    apply(reduced() ? 0 : currentP);
  }

  function loadLayout() {
    return fetch("models/hero_scroll/hero_scroll_layout.json", { cache: "no-store" })
      .then(function (res) {
        if (!res.ok) return null;
        return res.json();
      })
      .then(function (data) {
        if (data) {
          layout = data;
          applyLayoutCameras(data);
        }
      })
      .catch(function () {});
  }

  layoutRunway();
  window.addEventListener("resize", onResize, { passive: true });
  window.addEventListener("orientationchange", function () {
    setTimeout(onResize, 80);
  });
  if (viewer) {
    viewer.addEventListener("load", onLoad);
    viewer.addEventListener("error", function () {
      if (status) {
        status.classList.remove("is-ready");
        status.textContent = "The 3D model did not load. Expected path: models/hero_scroll/hero_scene.glb";
      }
    });
    if (viewer.loaded) onLoad();
  }
  loadLayout().then(function () {
    if (loaded) apply(reduced() ? 0 : currentP);
  });
  if (!ticking) requestAnimationFrame(tick);
  if (reduceMq.addEventListener) {
    reduceMq.addEventListener("change", function () {
      currentP = reduced() ? 0 : scrollProgress();
      apply(currentP);
    });
  }

  window.__heroScrollSnap = function (p) {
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
    return { progress: currentP, time: viewer && viewer.currentTime, orbit: viewer && viewer.cameraOrbit };
  };
})();
