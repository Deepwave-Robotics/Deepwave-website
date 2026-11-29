(function () {
  var header = document.querySelector(".site-header");
  var toggle = document.querySelector(".nav-toggle");
  var nav = document.querySelector(".site-nav");
  var year = document.querySelector("[data-year]");
  if (year) year.textContent = String(new Date().getFullYear());

  function onScroll() {
    if (!header) return;
    header.classList.toggle("is-stuck", window.scrollY > 2);
  }
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    nav.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", function () {
        nav.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  var viewer = document.getElementById("hero-viewer");
  var tabs = document.querySelectorAll(".viewer-tabs button");
  tabs.forEach(function (btn) {
    btn.addEventListener("click", function () {
      if (!viewer) return;
      tabs.forEach(function (other) {
        other.setAttribute("aria-selected", other === btn ? "true" : "false");
      });
      var src = btn.getAttribute("data-src");
      var orbit = btn.getAttribute("data-orbit");
      var alt = btn.getAttribute("data-alt");
      if (src) viewer.setAttribute("src", src);
      if (orbit) viewer.setAttribute("camera-orbit", orbit);
      if (alt) viewer.setAttribute("alt", alt);
    });
  });

  document.querySelectorAll("model-viewer").forEach(function (el) {
    var fallback = el.parentElement && el.parentElement.querySelector(".viewer-fallback");
    function hideFallback() {
      if (!fallback) return;
      fallback.hidden = true;
      fallback.classList.remove("is-visible");
    }
    function showFallback() {
      if (!fallback) return;
      fallback.hidden = false;
      fallback.classList.add("is-visible");
    }
    hideFallback();
    el.addEventListener("load", hideFallback);
    el.addEventListener("error", showFallback);
  });

  var form = document.getElementById("contact-form");
  if (form) {
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var status = document.getElementById("form-status");
      if (status) {
        status.dataset.state = "blocked";
        status.textContent =
          "This preview form is not connected. A public email address has not been published on the current site, so nothing was sent. Contact details will be added before launch.";
      }
    });
  }
})();
