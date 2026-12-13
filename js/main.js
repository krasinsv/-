/* Общие скрипты: тема, навигация, анимации появления */
(function () {
  var root = document.documentElement;
  var header = document.querySelector(".site-header");
  var nav = document.querySelector(".nav");
  var navToggle = document.querySelector(".nav-toggle");
  var themeButtons = document.querySelectorAll("[data-theme-toggle]");
  var themeMeta = document.querySelector('meta[name="theme-color"]');

  function syncThemeButtons() {
    var isDark = root.dataset.theme === "dark";
    themeButtons.forEach(function (btn) {
      btn.setAttribute("aria-pressed", String(isDark));
      btn.setAttribute("aria-label", isDark ? "Включить светлую тему" : "Включить тёмную тему");
    });
    if (themeMeta) {
      themeMeta.setAttribute("content", isDark ? "#070d19" : "#f5f8fd");
    }
  }

  themeButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var next = root.dataset.theme === "dark" ? "light" : "dark";
      root.dataset.theme = next;
      try {
        localStorage.setItem("es-theme", next);
      } catch (e) {
        /* localStorage может быть недоступен */
      }
      syncThemeButtons();
    });
  });

  syncThemeButtons();

  /* Мобильное меню */
  function closeNav() {
    if (!nav) return;
    nav.classList.remove("is-open");
    document.body.classList.remove("nav-open");
    if (navToggle) navToggle.setAttribute("aria-expanded", "false");
  }

  if (navToggle && nav) {
    navToggle.addEventListener("click", function () {
      var isOpen = nav.classList.toggle("is-open");
      document.body.classList.toggle("nav-open", isOpen);
      navToggle.setAttribute("aria-expanded", String(isOpen));
    });

    nav.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", closeNav);
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") closeNav();
    });

    document.addEventListener("click", function (event) {
      if (!nav.classList.contains("is-open")) return;
      if (nav.contains(event.target) || navToggle.contains(event.target)) return;
      closeNav();
    });
  }

  /* Тень шапки при прокрутке */
  function onScroll() {
    if (!header) return;
    header.classList.toggle("is-scrolled", window.scrollY > 6);
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* Подсветка активного пункта меню */
  var page = document.body.dataset.page;
  if (page) {
    document.querySelectorAll(".nav a[data-nav]").forEach(function (link) {
      if (link.dataset.nav === page) {
        link.classList.add("is-active");
        link.setAttribute("aria-current", "page");
      }
    });
  }

  /* Появление блоков при прокрутке */
  var revealObserver = null;

  if ("IntersectionObserver" in window) {
    revealObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("in");
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1, rootMargin: "0px 0px -30px 0px" }
    );
  }

  window.observeReveals = function () {
    var items = document.querySelectorAll(".reveal:not(.in):not([data-observed])");
    items.forEach(function (el, index) {
      el.setAttribute("data-observed", "1");
      if (!el.style.getPropertyValue("--d")) {
        el.style.setProperty("--d", Math.min(index % 6, 5) * 55 + "ms");
      }
      if (revealObserver) {
        revealObserver.observe(el);
      } else {
        el.classList.add("in");
      }
    });
  };

  window.observeReveals();

  /* Год в подвале */
  document.querySelectorAll("[data-year]").forEach(function (el) {
    el.textContent = String(new Date().getFullYear());
  });
})();
