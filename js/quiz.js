/* Тест с разбором ответов */
(function () {
  if (typeof QUIZ === "undefined") return;

  var stage = document.getElementById("quizStage");
  var result = document.getElementById("quizResult");
  if (!stage || !result) return;

  var questionEl = document.getElementById("quizQuestion");
  var optionsEl = document.getElementById("quizOptions");
  var explainEl = document.getElementById("quizExplain");
  var nextBtn = document.getElementById("quizNext");
  var countEl = document.getElementById("qCount");
  var liveScoreEl = document.getElementById("quizLiveScore");
  var progressEl = document.getElementById("quizProgress");
  var resultScoreEl = document.getElementById("resultScore");
  var resultFractionEl = document.getElementById("resultFraction");
  var resultTitleEl = document.getElementById("resultTitle");
  var resultTextEl = document.getElementById("resultText");
  var scoreRing = document.getElementById("scoreRing");
  var reviewEl = document.getElementById("review");
  var bestEl = document.getElementById("bestScore");
  var retryBtn = document.getElementById("retryBtn");
  var heroTitleEl = document.getElementById("quizTitle");
  var introEl = document.getElementById("quizIntro");
  var pickerEl = document.getElementById("quizPicker");
  var gateIntroEl = document.getElementById("profileIntro");

  var profileGate = document.getElementById("profileGate");
  var profileForm = document.getElementById("profileForm");
  var profileGroup = document.getElementById("profileGroup");
  var profileName = document.getElementById("profileName");
  var profileError = document.getElementById("profileError");
  var resultStudentEl = document.getElementById("resultStudent");
  var saveStatusEl = document.getElementById("saveStatus");
  var downloadResultBtn = document.getElementById("downloadResultBtn");
  var changeProfileBtn = document.getElementById("changeProfileBtn");

  var LETTERS = ["А", "Б", "В", "Г", "Д", "Е"];
  var deck = [];
  var index = 0;
  var score = 0;
  var answered = false;
  var history = [];
  var profile = null;
  var startedAt = null;
  var lastAttempt = null;

  function requestedSectionId() {
    try {
      return new URLSearchParams(window.location.search).get("section") || "";
    } catch (error) {
      return "";
    }
  }

  var activeSection = null;
  var quizQuestions = QUIZ.slice();
  var requestedSection = requestedSectionId();

  if (requestedSection && typeof getSectionById === "function") {
    activeSection = getSectionById(requestedSection);
    if (activeSection && typeof getQuizForSection === "function") {
      quizQuestions = getQuizForSection(activeSection.id);
    }
  }

  /* Если раздел не найден или в нём нет вопросов — показываем общий тест */
  if (!quizQuestions.length) {
    activeSection = null;
    quizQuestions = QUIZ.slice();
  }

  var sectionKey = activeSection ? activeSection.id : "all";
  var quizLabel = activeSection
    ? "Раздел " + activeSection.num + ". " + activeSection.title
    : "Общий тест по курсу";

  function questionsWord(n) {
    var n10 = n % 10;
    var n100 = n % 100;
    var word = "вопросов";
    if (n10 === 1 && n100 !== 11) {
      word = "вопрос";
    } else if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) {
      word = "вопроса";
    }
    return n + " " + word;
  }

  function shuffle(list) {
    for (var i = list.length - 1; i > 0; i -= 1) {
      var j = Math.floor(Math.random() * (i + 1));
      var temp = list[i];
      list[i] = list[j];
      list[j] = temp;
    }
    return list;
  }

  function applyQuizMeta() {
    var title = activeSection
      ? "Тест по разделу «" + activeSection.short + "»"
      : "Тест по электротехнике";

    document.title = title + " — ЭлектроШкола";

    if (heroTitleEl) heroTitleEl.textContent = title;

    if (countEl) {
      countEl.textContent = "Вопрос 1 из " + quizQuestions.length;
    }

    if (resultFractionEl) {
      resultFractionEl.textContent = "0 из " + quizQuestions.length + " верных";
    }

    if (introEl) {
      var subject = activeSection
        ? "по урокам раздела «" + activeSection.title + "»"
        : "по всему курсу";
      introEl.innerHTML =
        questionsWord(quizQuestions.length) +
        " " +
        subject +
        ", без таймера. После каждого ответа — короткое объяснение. Результат сохраняется в браузере, а при запуске через «Запустить сайт.cmd» — ещё и в файл <code>quiz-results.json</code> в папке сайта.";
    }

    if (gateIntroEl) {
      gateIntroEl.textContent = activeSection
        ? "Тест по разделу «" + activeSection.title + "»: " + questionsWord(quizQuestions.length) + ". Укажите группу и фамилию с инициалами — результат попытки сохранится для преподавателя."
        : "Укажите группу и фамилию с инициалами — результат попытки сохранится для преподавателя.";
    }
  }

  function renderPicker() {
    if (!pickerEl) return;

    var modes = [
      {
        id: "",
        title: "Общий тест",
        subtitle: "Все разделы",
        count: getQuizForSection("all").length
      }
    ];

    SECTIONS.forEach(function (section) {
      modes.push({
        id: section.id,
        title: "Раздел " + section.num,
        subtitle: section.short,
        count: getQuizForSection(section.id).length
      });
    });

    pickerEl.innerHTML = modes
      .map(function (mode) {
        var isActive = mode.id === sectionKey ||
          (mode.id === "" && sectionKey === "all");
        var href = "quiz.html" + (mode.id ? "?section=" + encodeURIComponent(mode.id) : "");
        return (
          '<a class="quiz-mode' +
          (isActive ? " is-active" : "") +
          '" href="' +
          href +
          '"' +
          (isActive ? ' aria-current="page"' : "") +
          ">" +
          "<b>" +
          mode.title +
          "</b>" +
          "<span>" +
          mode.subtitle +
          " · " +
          questionsWord(mode.count) +
          "</span>" +
          "</a>"
        );
      })
      .join("");
  }

  function buildDeck() {
    return shuffle(quizQuestions.slice()).map(function (item) {
      var options = item.options.map(function (text, optionIndex) {
        return { text: text, correct: optionIndex === item.answer };
      });
      shuffle(options);
      return { q: item.q, explain: item.explain, options: options };
    });
  }

  function updateBest() {
    if (!window.ES || !bestEl) return;
    if (!profile) {
      bestEl.textContent = "пока нет";
      return;
    }
    var best = window.ES.getBestAttemptFor
      ? window.ES.getBestAttemptFor(profile.group, profile.name, sectionKey)
      : null;

    if (best) {
      var percent = typeof best.percent === "number"
        ? Math.round(best.percent)
        : Math.round((best.score / best.total) * 100);
      bestEl.textContent =
        best.score + " из " + best.total + " · " + percent + "%";
    } else {
      bestEl.textContent = "пока нет";
    }
  }

  function remoteUrl() {
    var config = window.ES_CONFIG;
    return config && typeof config.apiUrl === "string" ? config.apiUrl.trim() : "";
  }

  function setSaveStatus(text, isError) {
    if (!saveStatusEl) return;
    saveStatusEl.textContent = text;
    saveStatusEl.classList.toggle("is-error", Boolean(isError));
  }

  function baseSaveMessage(saved, online) {
    if (saved) {
      return online
        ? "Результат сохранён и отправлен преподавателю."
        : "Результат сохранён. Преподаватель увидит его в разделе «Преподавателю».";
    }
    if (online) {
      return "Результат отправлен преподавателю, но не сохранился в этом браузере.";
    }
    return "Не удалось сохранить результат в этом браузере. Скачайте файл результата и передайте преподавателю.";
  }

  /* Локальный сервер из «Запустить сайт.cmd» дописывает попытку в quiz-results.json */
  function localResultsUrl() {
    if (typeof window.location === "undefined") return "";
    if (window.location.protocol !== "http:" && window.location.protocol !== "https:") return "";

    var host = String(window.location.hostname || "").toLowerCase();
    if (host !== "localhost" && host !== "127.0.0.1" && host !== "::1" && host !== "[::1]") {
      return "";
    }
    return "api/results";
  }

  function submitToProject(attempt, saved, online) {
    var url = localResultsUrl();
    if (!url || typeof fetch !== "function") return false;

    try {
      fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json;charset=utf-8" },
        body: JSON.stringify(attempt)
      })
        .then(function (response) {
          if (!response.ok) throw new Error("HTTP " + response.status);
          return response.json();
        })
        .then(function (data) {
          var message = data && data.duplicate
            ? "Этот результат уже есть в файле quiz-results.json."
            : "Результат сохранён в файл quiz-results.json.";
          if (online) message += " Отправлен преподавателю.";
          setSaveStatus(message, false);
        })
        .catch(function () {
          setSaveStatus(baseSaveMessage(saved, online), !saved && !online);
        });
    } catch (error) {
      return false;
    }

    return true;
  }

  function submitRemote(attempt) {
    var url = remoteUrl();
    if (!url) return;

    try {
      fetch(url, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(attempt)
      }).catch(function () {
        /* общий журнал недоступен — локальная запись уже сохранена */
      });
    } catch (error) {
      /* старый браузер без fetch */
    }
  }

  function renderQuestion() {
    var item = deck[index];
    answered = false;

    countEl.textContent = "Вопрос " + (index + 1) + " из " + deck.length;
    liveScoreEl.textContent = "Правильно: " + score;
    progressEl.style.width = (index / deck.length) * 100 + "%";
    questionEl.textContent = item.q;

    explainEl.classList.remove("is-visible");
    explainEl.textContent = "";
    nextBtn.disabled = true;
    nextBtn.textContent = index === deck.length - 1 ? "Показать результат" : "Следующий вопрос";

    optionsEl.innerHTML = "";
    item.options.forEach(function (option, optionIndex) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "option";
      button.dataset.index = String(optionIndex);

      var letter = document.createElement("span");
      letter.className = "letter";
      letter.textContent = LETTERS[optionIndex];

      var text = document.createElement("span");
      text.textContent = option.text;

      button.appendChild(letter);
      button.appendChild(text);
      button.addEventListener("click", function () {
        choose(optionIndex);
      });
      optionsEl.appendChild(button);
    });
  }

  function choose(selectedIndex) {
    if (answered) return;
    answered = true;

    var item = deck[index];
    var correctIndex = item.options.findIndex(function (option) {
      return option.correct;
    });
    var isCorrect = selectedIndex === correctIndex;
    var buttons = optionsEl.querySelectorAll(".option");

    Array.prototype.forEach.call(buttons, function (button, optionIndex) {
      button.disabled = true;
      if (optionIndex === correctIndex) {
        button.classList.add("is-correct");
      } else if (optionIndex === selectedIndex) {
        button.classList.add("is-wrong");
      } else {
        button.classList.add("dimmed");
      }
    });

    if (isCorrect) score += 1;
    liveScoreEl.textContent = "Правильно: " + score;

    var correctText = item.options[correctIndex].text;
    var prefix = isCorrect ? "<b>Верно!</b> " : "<b>Не совсем.</b> Правильный ответ: «" + correctText + "». ";
    explainEl.innerHTML = prefix + item.explain;
    explainEl.classList.add("is-visible");

    history.push({
      question: item.q,
      selectedText: item.options[selectedIndex].text,
      correctText: correctText,
      isCorrect: isCorrect
    });

    nextBtn.disabled = false;
    nextBtn.focus({ preventScroll: true });
  }

  function showResult() {
    var total = deck.length;
    var percent = Math.round((score / total) * 100);

    stage.style.display = "none";
    result.classList.add("is-visible");
    progressEl.style.width = "100%";

    scoreRing.style.setProperty("--score", String(percent));
    resultScoreEl.textContent = percent + "%";
    if (resultFractionEl) {
      resultFractionEl.textContent = score + " из " + total + " верных";
    }

    var title;
    var text;
    if (percent >= 92) {
      title = "Отличный результат!";
      text = "Вы уверенно ориентируетесь в базовой электротехнике. Можно переходить к более сложным схемам и практике.";
    } else if (percent >= 75) {
      title = "Хороший результат";
      text = "Основа заложена. Посмотрите разбор ошибок ниже и перечитайте один-два урока, чтобы закрыть пробелы.";
    } else if (percent >= 50) {
      title = "Неплохое начало";
      text = "Половина пути пройдена. Разбор ниже покажет, какие темы стоит перечитать спокойно и с примерами.";
    } else {
      title = "Есть над чем поработать";
      text = "Это нормально для первого раза. Начните с уроков «Электрический ток» и «Закон Ома», затем возвращайтесь к тесту.";
    }

    resultTitleEl.textContent = title;
    resultTextEl.textContent = text;

    if (resultStudentEl) {
      var testLabel = activeSection
        ? "раздел " + activeSection.num + " · " + activeSection.short
        : "общий тест";
      resultStudentEl.textContent = profile
        ? profile.name + " · группа " + profile.group + " · " + testLabel
        : testLabel;
    }

    var finishedAt = new Date();
    var durationSec = startedAt
      ? Math.max(1, Math.round((finishedAt.getTime() - startedAt.getTime()) / 1000))
      : 0;

    lastAttempt = {
      id: "att-" + finishedAt.getTime() + "-" + Math.random().toString(36).slice(2, 8),
      group: profile ? profile.group : "",
      student: profile ? profile.name : "",
      section: sectionKey,
      sectionTitle: activeSection ? activeSection.title : "Все разделы",
      quizTitle: quizLabel,
      startedAt: startedAt ? startedAt.toISOString() : "",
      finishedAt: finishedAt.toISOString(),
      durationSec: durationSec,
      score: score,
      total: total,
      percent: percent,
      answers: history.map(function (entry) {
        return {
          question: entry.question,
          selected: entry.selectedText,
          correct: entry.correctText,
          isCorrect: entry.isCorrect
        };
      })
    };

    var online = Boolean(remoteUrl());
    var saved = window.ES ? window.ES.addAttempt(lastAttempt) : false;
    submitRemote(lastAttempt);

    setSaveStatus(baseSaveMessage(saved, online), !saved && !online);

    if (submitToProject(lastAttempt, saved, online)) {
      setSaveStatus("Сохраняем результат в quiz-results.json…", false);
    }

    if (downloadResultBtn) downloadResultBtn.disabled = false;
    if (window.ES) window.ES.setBest(score);
    updateBest();

    reviewEl.innerHTML =
      "<h3>Разбор ответов</h3>" +
      history
        .map(function (entry, i) {
          return (
            '<div class="review-item">' +
            '<span class="review-mark ' +
            (entry.isCorrect ? "ok" : "no") +
            '">' +
            (entry.isCorrect ? "✓" : "✕") +
            "</span>" +
            "<div>" +
            '<div class="review-q">' +
            (i + 1) +
            ". " +
            entry.question +
            "</div>" +
            '<div class="review-a">' +
            (entry.isCorrect
              ? "Ваш ответ: " + entry.selectedText
              : "Ваш ответ: " + entry.selectedText + " · Верно: <b>" + entry.correctText + "</b>") +
            "</div>" +
            "</div>" +
            "</div>"
          );
        })
        .join("");
  }

  function start() {
    deck = buildDeck();
    index = 0;
    score = 0;
    history = [];
    startedAt = new Date();
    lastAttempt = null;
    if (downloadResultBtn) downloadResultBtn.disabled = true;
    if (saveStatusEl) {
      saveStatusEl.textContent = "";
      saveStatusEl.classList.remove("is-error");
    }
    result.classList.remove("is-visible");
    stage.style.display = "";
    renderQuestion();
    updateBest();
  }

  nextBtn.addEventListener("click", function () {
    if (!answered) return;
    if (index >= deck.length - 1) {
      showResult();
      return;
    }
    index += 1;
    renderQuestion();
  });

  retryBtn.addEventListener("click", function () {
    if (!profile) {
      if (profileGate) profileGate.hidden = false;
      return;
    }
    start();
    stage.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  if (changeProfileBtn) {
    changeProfileBtn.addEventListener("click", function () {
      if (!profileGate) return;
      profileGate.hidden = false;
      window.setTimeout(function () {
        profileGroup.focus();
        profileGroup.select();
      }, 50);
    });
  }

  document.addEventListener("keydown", function (event) {
    if (result.classList.contains("is-visible")) return;
    if (profileGate && !profileGate.hidden) return;
    if (event.target && event.target.tagName === "BUTTON" && event.key === "Enter") return;

    if (event.key >= "1" && event.key <= "6") {
      var optionIndex = Number(event.key) - 1;
      var buttons = optionsEl.querySelectorAll(".option");
      if (optionIndex < buttons.length && !answered) {
        event.preventDefault();
        choose(optionIndex);
      }
      return;
    }

    if (event.key === "Enter" && answered) {
      event.preventDefault();
      nextBtn.click();
    }
  });

  function safeFileName(value) {
    return String(value)
      .replace(/[\\/:*?"<>|]+/g, "-")
      .replace(/\s+/g, "_")
      .replace(/\.+$/, "");
  }

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  if (profileForm) {
    profileForm.addEventListener("submit", function (event) {
      event.preventDefault();

      var group = profileGroup.value.replace(/\s+/g, " ").trim();
      var name = profileName.value.replace(/\s+/g, " ").trim();
      var error = "";

      if (group.length < 2) {
        error = "Укажите группу.";
      } else if (name.length < 3) {
        error = "Укажите фамилию и инициалы.";
      }

      if (error) {
        profileError.textContent = error;
        profileGroup.setAttribute("aria-invalid", String(!group || group.length < 2));
        profileName.setAttribute("aria-invalid", String(group.length >= 2 && name.length < 3));
        (group.length < 2 ? profileGroup : profileName).focus();
        return;
      }

      profileError.textContent = "";
      profileGroup.removeAttribute("aria-invalid");
      profileName.removeAttribute("aria-invalid");
      profileGroup.value = group;
      profileName.value = name;
      profile = { group: group, name: name };

      if (window.ES) window.ES.setProfile(profile);
      if (profileGate) profileGate.hidden = true;
      start();
    });

    [profileGroup, profileName].forEach(function (field) {
      field.addEventListener("input", function () {
        profileError.textContent = "";
        field.removeAttribute("aria-invalid");
      });
    });
  }

  if (downloadResultBtn) {
    downloadResultBtn.addEventListener("click", function () {
      if (!lastAttempt) return;
      var payload = {
        app: "ЭлектроШкола",
        type: "quiz-attempt",
        version: 1,
        exportedAt: new Date().toISOString(),
        attempts: [lastAttempt]
      };
      downloadBlob(
        new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" }),
        "result-" +
          (activeSection ? safeFileName(activeSection.short) + "-" : "") +
          safeFileName(lastAttempt.group) +
          "-" +
          safeFileName(lastAttempt.student) +
          ".json"
      );
    });
  }

  var savedProfile = window.ES && window.ES.getProfile ? window.ES.getProfile() : null;
  if (savedProfile) {
    profile = savedProfile;
    if (profileGroup) profileGroup.value = savedProfile.group;
    if (profileName) profileName.value = savedProfile.name;
  }

  applyQuizMeta();
  renderPicker();
  updateBest();

  if (profileGate) {
    window.setTimeout(function () {
      if (profileGroup) profileGroup.focus();
    }, 50);
  } else {
    start();
  }
})();
