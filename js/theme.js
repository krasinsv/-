/* Устанавливаем тему до отрисовки, чтобы избежать мигания */
(function () {
  try {
    var saved = localStorage.getItem("es-theme");
    var prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.dataset.theme = saved || (prefersDark ? "dark" : "light");
  } catch (e) {
    document.documentElement.dataset.theme = "light";
  }
})();
