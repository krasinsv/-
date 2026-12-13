/* Отрисовка каталога по разделам и темам, фильтры и прогресс */
(function () {
  if (typeof LESSONS === "undefined") return;

  var ICONS = {
    clock:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    level:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
    arrow:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    check:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>'
  };

  /* Старые ссылки с фильтром по категориям продолжают работать */
  var LEGACY_SECTIONS = {
    "Основы": "postoyanny",
    "Цепи": "postoyanny",
    "Переменный ток": "peremenny",
    "Машины": "mashiny",
    "Практика": "izmereniya"
  };

  function categoryClass(category) {
    if (category === "Машины") return "green";
    if (category === "Переменный ток" || category === "Практика") return "amber";
    return "";
  }

  function pad(num) {
    return num < 10 ? "0" + num : String(num);
  }

  function plural(n, one, few, many) {
    var n10 = n % 10;
    var n100 = n % 100;
    if (n10 === 1 && n100 !== 11) return one;
    if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) return few;
    return many;
  }

  function lessonsWord(n) {
    return n + " " + plural(n, "урок", "урока", "уроков");
  }

  function themesWord(n) {
    return n + " " + plural(n, "тема", "темы", "тем");
  }

  function questionsWord(n) {
    return n + " " + plural(n, "вопрос", "вопроса", "вопросов");
  }

  function lessonCard(lesson) {
    var done = window.ES && window.ES.isDone(lesson.id);
    return (
      '<a class="lesson-card reveal" href="lesson.html?id=' +
      encodeURIComponent(lesson.id) +
      '">' +
      '<div class="lesson-card-top">' +
      '<span class="tag ' +
      categoryClass(lesson.category) +
      '">' +
      lesson.category +
      "</span>" +
      (done
        ? '<span class="lesson-done">' + ICONS.check + " Пройден</span>"
        : '<span class="lesson-index">' + pad(lesson.num) + "</span>") +
      "</div>" +
      "<h3>" +
      lesson.title +
      "</h3>" +
      "<p>" +
      lesson.summary +
      "</p>" +
      '<div class="lesson-meta">' +
      "<span>" + ICONS.clock + lesson.minutes + " мин</span>" +
      "<span>" + ICONS.level + lesson.level + "</span>" +
      '<span class="lesson-arrow">' + ICONS.arrow + "</span>" +
      "</div>" +
      "</a>"
    );
  }

  /* Блок темы: заголовок и карточки входящих уроков */
  function themeBlock(theme) {
    var lessons = theme.lessonIds
      .map(function (id) {
        return getLessonById(id);
      })
      .filter(Boolean);

    if (!lessons.length) return "";

    return (
      '<div class="plan-theme" id="theme-' +
      theme.num.replace(".", "-") +
      '">' +
      '<div class="plan-theme-head">' +
      '<span class="plan-theme-num">Тема ' +
      theme.num +
      "</span>" +
      '<h3 class="plan-theme-title">' +
      theme.title +
      (theme.extra ? ' <span class="plan-extra">дополнительно</span>' : "") +
      "</h3>" +
      '<span class="plan-theme-count">' +
      lessonsWord(lessons.length) +
      "</span>" +
      "</div>" +
      '<div class="lesson-grid">' +
      lessons.map(lessonCard).join("") +
      "</div>" +
      "</div>"
    );
  }

  /* Блок раздела: номер, описание и темы */
  function sectionBlock(section) {
    var themes = section.themes.map(themeBlock).filter(Boolean).join("");
    if (!themes) return "";

    var quizCount = typeof getQuizForSection === "function"
      ? getQuizForSection(section.id).length
      : getSectionLessonCount(section) * 2;

    return (
      '<article class="plan-section" id="section-' +
      section.id +
      '">' +
      '<header class="plan-section-head">' +
      '<div class="plan-section-label">' +
      '<span class="plan-section-num">Раздел ' +
      section.num +
      "</span>" +
      '<div class="plan-section-meta">' +
      '<span class="plan-section-count">' +
      lessonsWord(getSectionLessonCount(section)) +
      "</span>" +
      '<a class="plan-section-test" href="quiz.html?section=' +
      encodeURIComponent(section.id) +
      '" title="Пройти тест по этому разделу">Тест: ' +
      questionsWord(quizCount) +
      "</a>" +
      "</div>" +
      "</div>" +
      '<h2 class="plan-section-title">' +
      section.title +
      "</h2>" +
      '<p class="plan-section-desc">' +
      section.summary +
      "</p>" +
      "</header>" +
      themes +
      "</article>"
    );
  }

  /* Избранные уроки на главной */
  var featured = document.getElementById("featuredGrid");
  if (featured) {
    var ids = (featured.dataset.ids || "").split(",").filter(Boolean);
    var chosen = ids
      .map(function (id) {
        return getLessonById(id);
      })
      .filter(Boolean);
    if (!chosen.length) chosen = LESSONS.slice(0, 6);
    featured.innerHTML = chosen.map(lessonCard).join("");
    if (window.observeReveals) window.observeReveals();
  }

  /* Каталог уроков */
  var grid = document.getElementById("lessonGrid");
  if (grid) {
    var filterBar = document.getElementById("filterBar");
    var overview = document.getElementById("planOverview");
    var progressText = document.getElementById("progressText");
    var progressFill = document.getElementById("progressFill");
    var progressCount = document.getElementById("progressCount");
    var activeFilter = "all";

    var query = new URLSearchParams(window.location.search).get("filter");
    if (query) {
      if (SECTIONS.some(function (section) { return section.id === query; })) {
        activeFilter = query;
      } else if (LEGACY_SECTIONS[query]) {
        activeFilter = LEGACY_SECTIONS[query];
      }
    }

    function renderProgress() {
      var done = LESSONS.filter(function (l) {
        return window.ES && window.ES.isDone(l.id);
      }).length;
      var percent = Math.round((done / LESSONS.length) * 100);
      if (progressText) progressText.textContent = "Освоено " + done + " из " + LESSONS.length + " уроков";
      if (progressFill) progressFill.style.width = percent + "%";
      if (progressCount) progressCount.textContent = percent + "%";
    }

    function renderOverview() {
      if (!overview) return;
      var themes = SECTIONS.reduce(function (sum, section) {
        return sum + section.themes.length;
      }, 0);
      overview.innerHTML =
        "<span><b>" + SECTIONS.length + "</b> разделов</span>" +
        "<span><b>" + themes + "</b> тем</span>" +
        "<span><b>" + LESSONS.length + "</b> уроков</span>";
    }

    function renderFilters() {
      if (!filterBar) return;

      var filters = [{ id: "all", label: "Все разделы" }].concat(
        SECTIONS.map(function (section) {
          return { id: section.id, label: section.num + ". " + section.short };
        })
      );

      filterBar.innerHTML = filters
        .map(function (filter) {
          return (
            '<button class="chip ' +
            (filter.id === activeFilter ? "is-active" : "") +
            '" type="button" data-filter="' +
            filter.id +
            '" aria-pressed="' +
            (filter.id === activeFilter) +
            '">' +
            filter.label +
            "</button>"
          );
        })
        .join("");

      filterBar.querySelectorAll("[data-filter]").forEach(function (button) {
        button.addEventListener("click", function () {
          activeFilter = button.dataset.filter;
          try {
            var url = new URL(window.location.href);
            if (activeFilter === "all") {
              url.searchParams.delete("filter");
            } else {
              url.searchParams.set("filter", activeFilter);
            }
            url.hash = "";
            history.replaceState(null, "", url);
          } catch (e) {
            /* file:// может не разрешать replaceState */
          }
          renderFilters();
          renderGrid();
        });
      });
    }

    function renderGrid() {
      var list = SECTIONS.filter(function (section) {
        return activeFilter === "all" || section.id === activeFilter;
      });

      var html = list.map(sectionBlock).filter(Boolean).join("");
      if (!html) {
        grid.innerHTML = '<div class="empty-state">В этом разделе пока нет уроков.</div>';
        return;
      }

      grid.innerHTML = html;
      if (window.observeReveals) window.observeReveals();
    }

    function scrollToHash() {
      if (!window.location.hash) return;
      var target = document.getElementById(window.location.hash.slice(1));
      if (target) target.scrollIntoView({ block: "start" });
    }

    renderOverview();
    renderFilters();
    renderGrid();
    renderProgress();
    window.requestAnimationFrame(scrollToHash);
  }

  /* Счётчик уроков в статичных местах */
  document.querySelectorAll("[data-lesson-count]").forEach(function (el) {
    el.textContent = String(LESSONS.length);
  });

  document.querySelectorAll("[data-section-count]").forEach(function (el) {
    el.textContent = String(SECTIONS.length);
  });
})();
