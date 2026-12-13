/* Страница урока: рендер контента, оглавление, прогресс чтения */
(function () {
  if (typeof LESSONS === "undefined") return;

  var article = document.getElementById("lessonArticle");
  if (!article) return;

  var params = new URLSearchParams(window.location.search);
  var id = params.get("id");
  var index = LESSONS.findIndex(function (lesson) {
    return lesson.id === id;
  });
  if (index === -1) index = 0;

  var lesson = LESSONS[index];
  var prev = index > 0 ? LESSONS[index - 1] : null;
  var next = index < LESSONS.length - 1 ? LESSONS[index + 1] : null;

  function categoryClass(category) {
    if (category === "Машины") return "green";
    if (category === "Переменный ток" || category === "Практика") return "amber";
    return "";
  }

  function pad(num) {
    return num < 10 ? "0" + num : String(num);
  }

  var ARROW_LEFT =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6"/></svg>';
  var ARROW_RIGHT =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

  /* Заголовок и метаданные */
  document.title = lesson.title + " — ЭлектроШкола";
  var metaDescription = document.querySelector('meta[name="description"]');
  if (metaDescription) metaDescription.setAttribute("content", lesson.summary);

  var tag = document.getElementById("lessonTag");
  tag.textContent = lesson.category;
  tag.className = "tag " + categoryClass(lesson.category);
  document.getElementById("lessonTitle").textContent = lesson.title;
  document.getElementById("lessonLead").textContent = lesson.summary;
  document.getElementById("lessonNum").textContent = "Урок " + pad(lesson.num) + " из " + LESSONS.length;
  document.getElementById("lessonMinutes").textContent = lesson.minutes + " мин чтения";
  document.getElementById("lessonLevel").textContent = lesson.level;

  var placement = getLessonPlacement(lesson.id);
  var crumbSection = document.getElementById("crumbSection");
  var crumbTheme = document.getElementById("crumbTheme");
  var lessonTopic = document.getElementById("lessonTopic");

  if (placement) {
    var sectionUrl = "lessons.html?filter=" + encodeURIComponent(placement.section.id);
    var themeAnchor = "theme-" + placement.theme.num.replace(".", "-");

    crumbSection.textContent = "Раздел " + placement.section.num;
    crumbSection.href = sectionUrl;
    crumbTheme.textContent = "Тема " + placement.theme.num;
    crumbTheme.href = sectionUrl + "#" + themeAnchor;
    lessonTopic.textContent = "Раздел " + placement.section.num + " · Тема " + placement.theme.num;

    var planAside = document.getElementById("planAside");
    if (planAside) {
      planAside.innerHTML =
        '<a class="plan-aside-link" href="' + sectionUrl + '">' +
        "<span>Раздел " + placement.section.num + "</span>" +
        placement.section.title +
        "</a>" +
        '<a class="plan-aside-link" href="' + sectionUrl + "#" + themeAnchor + '">' +
        "<span>Тема " + placement.theme.num + "</span>" +
        placement.theme.title +
        "</a>";
    }

    var quizLink = document.getElementById("asideQuizLink");
    var quizText = document.getElementById("asideQuizText");
    if (quizLink && quizText && typeof getQuizForSection === "function") {
      var quizCount = getQuizForSection(placement.section.id).length;
      quizLink.href = "quiz.html?section=" + encodeURIComponent(placement.section.id);
      quizText.textContent =
        "Закрепите материал тестом по разделу «" +
        placement.section.title +
        "»: " +
        quizCount +
        " " +
        (quizCount === 1 ? "вопрос" : quizCount >= 2 && quizCount <= 4 ? "вопроса" : "вопросов") +
        ".";
    }
  } else {
    crumbSection.textContent = "Все уроки";
    crumbSection.href = "lessons.html";
    crumbTheme.textContent = lesson.category;
    crumbTheme.href = "lessons.html?filter=" + encodeURIComponent(lesson.category);
    lessonTopic.textContent = lesson.category;
  }

  /* Контент */
  article.innerHTML = lesson.content;

  /* Оглавление */
  var headings = Array.prototype.slice.call(article.querySelectorAll("h2"));
  var tocLinks = document.getElementById("tocLinks");
  headings.forEach(function (heading, i) {
    heading.id = "section-" + (i + 1);
  });

  if (headings.length) {
    tocLinks.innerHTML = headings
      .map(function (heading) {
        return '<a href="#' + heading.id + '">' + heading.textContent + "</a>";
      })
      .join("");
  } else {
    var tocNav = tocLinks.closest(".toc");
    if (tocNav) tocNav.style.display = "none";
  }

  /* Навигация между уроками */
  var lessonNav = document.getElementById("lessonNav");
  var prevHtml = prev
    ? '<a href="lesson.html?id=' +
      encodeURIComponent(prev.id) +
      '"><span class="dir">' +
      ARROW_LEFT +
      " Предыдущий урок</span><b>" +
      prev.title +
      "</b></a>"
    : '<a href="lessons.html"><span class="dir">' +
      ARROW_LEFT +
      " Каталог</span><b>Все уроки курса</b></a>";
  var nextHtml = next
    ? '<a class="next" href="lesson.html?id=' +
      encodeURIComponent(next.id) +
      '"><span class="dir">Следующий урок ' +
      ARROW_RIGHT +
      "</span><b>" +
      next.title +
      "</b></a>"
    : '<a class="next" href="quiz.html"><span class="dir">Финал курса ' +
      ARROW_RIGHT +
      "</span><b>Пройти тест по курсу</b></a>";
  lessonNav.innerHTML = prevHtml + nextHtml;

  /* Отметка «пройден» */
  var doneBtn = document.getElementById("doneBtn");
  var doneText = document.getElementById("doneText");

  function paintDone() {
    var done = window.ES && window.ES.isDone(lesson.id);
    doneBtn.classList.toggle("is-done", !!done);
    doneBtn.setAttribute("aria-pressed", String(!!done));
    doneText.textContent = done ? "Урок пройден" : "Отметить как пройденный";
  }

  doneBtn.addEventListener("click", function () {
    if (!window.ES) return;
    window.ES.toggleDone(lesson.id);
    paintDone();
  });

  paintDone();

  /* Прогресс чтения и подсветка оглавления */
  var readBar = document.getElementById("readBar");
  var tocAnchors = Array.prototype.slice.call(tocLinks.querySelectorAll("a"));
  var ticking = false;

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function updateReading() {
    ticking = false;

    var rect = article.getBoundingClientRect();
    var articleTop = rect.top + window.scrollY;
    var start = articleTop - 140;
    var end = articleTop + article.offsetHeight - window.innerHeight + 240;
    var progress = end > start ? clamp((window.scrollY - start) / (end - start), 0, 1) : 1;

    if (readBar) readBar.style.width = (progress * 100).toFixed(1) + "%";

    var currentId = null;
    headings.forEach(function (heading) {
      if (heading.getBoundingClientRect().top <= 160) currentId = heading.id;
    });

    tocAnchors.forEach(function (anchor) {
      anchor.classList.toggle("is-current", anchor.getAttribute("href") === "#" + currentId);
    });
  }

  function requestReadingUpdate() {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(updateReading);
  }

  window.addEventListener("scroll", requestReadingUpdate, { passive: true });
  window.addEventListener("resize", requestReadingUpdate);
  updateReading();
})();
