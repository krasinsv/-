/* Кабинет преподавателя: журнал попыток и выгрузка в Excel */
(function () {
  var ADMIN_PASSWORD = "teacher";
  var SESSION_KEY = "es-admin-ok";

  var loginCard = document.getElementById("loginCard");
  var loginForm = document.getElementById("loginForm");
  var passwordInput = document.getElementById("adminPassword");
  var loginError = document.getElementById("loginError");

  var panel = document.getElementById("adminPanel");
  var logoutBtn = document.getElementById("logoutBtn");
  var subtitleEl = document.getElementById("adminSubtitle");
  var statusEl = document.getElementById("adminStatus");

  var statAttempts = document.getElementById("statAttempts");
  var statStudents = document.getElementById("statStudents");
  var statGroups = document.getElementById("statGroups");
  var statAverage = document.getElementById("statAverage");

  var groupFilter = document.getElementById("groupFilter");
  var testFilter = document.getElementById("testFilter");
  var searchInput = document.getElementById("searchInput");
  var sortSelect = document.getElementById("sortSelect");
  var refreshBtn = document.getElementById("refreshBtn");
  var exportBtn = document.getElementById("exportBtn");
  var backupBtn = document.getElementById("backupBtn");
  var importInput = document.getElementById("importInput");
  var clearBtn = document.getElementById("clearBtn");

  var tableWrap = document.querySelector(".admin-table-wrap");
  var tableEl = tableWrap ? tableWrap.querySelector("table") : null;
  var rowsEl = document.getElementById("attemptRows");
  var emptyEl = document.getElementById("adminEmpty");

  var detailsModal = document.getElementById("detailsModal");
  var detailsTitle = document.getElementById("detailsTitle");
  var detailsSubtitle = document.getElementById("detailsSubtitle");
  var detailsList = document.getElementById("detailsList");
  var detailsClose = document.getElementById("detailsClose");

  var state = {
    group: "all",
    test: "all",
    query: "",
    sort: "new",
    remote: [],
    remoteBusy: false
  };

  var statusTimer = null;

  function remoteUrl() {
    var config = window.ES_CONFIG;
    return config && typeof config.apiUrl === "string" ? config.apiUrl.trim() : "";
  }

  function localAttempts() {
    return window.ES && window.ES.getAttempts ? window.ES.getAttempts() : [];
  }

  function allAttempts() {
    var merged = localAttempts().slice();
    var known = {};

    merged.forEach(function (attempt) {
      if (attempt.id) known[attempt.id] = true;
    });

    state.remote.forEach(function (attempt) {
      if (attempt.id && known[attempt.id]) return;
      if (attempt.id) known[attempt.id] = true;
      merged.push(attempt);
    });

    return merged;
  }

  function remoteEndpoint(action, id) {
    var url = remoteUrl();
    if (!url) return "";
    var separator = url.indexOf("?") === -1 ? "?" : "&";
    var result = url + separator + "action=" + encodeURIComponent(action);
    if (id) result += "&id=" + encodeURIComponent(id);
    return result;
  }

  function loadRemote() {
    var url = remoteEndpoint("list");
    if (!url || state.remoteBusy) return;

    state.remoteBusy = true;
    if (refreshBtn) {
      refreshBtn.disabled = true;
      refreshBtn.textContent = "Обновляю…";
    }

    fetch(url)
      .then(function (response) {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.json();
      })
      .then(function (payload) {
        var list = Array.isArray(payload) ? payload : payload && payload.attempts;
        if (!Array.isArray(list)) throw new Error("bad payload");

        state.remote = list
          .filter(function (item) {
            return (
              item &&
              typeof item === "object" &&
              typeof item.group === "string" &&
              typeof item.student === "string" &&
              typeof item.score === "number" &&
              typeof item.total === "number"
            );
          })
          .map(function (item, index) {
            if (!item.id) {
              item.id = "remote-" + (item.finishedAt || index) + "-" + index;
            }
            item._remote = true;
            return item;
          });

        render();
        setStatus(
          state.remote.length
            ? "С общего сервера получено попыток: " + state.remote.length + "."
            : "Общий сервер доступен, но попыток на нём пока нет."
        );
      })
      .catch(function () {
        setStatus(
          "Не удалось связаться с общим сервером. Показан локальный журнал этого браузера.",
          true
        );
      })
      .then(function () {
        state.remoteBusy = false;
        if (refreshBtn) {
          refreshBtn.disabled = false;
          refreshBtn.textContent = "Обновить";
        }
      });
  }

  function remoteAction(action, id) {
    var url = remoteEndpoint(action, id);
    if (!url) return;
    try {
      fetch(url, { mode: "no-cors" }).catch(function () {});
    } catch (error) {
      /* ignore */
    }
  }

  function formatDate(iso) {
    var date = new Date(iso);
    if (!iso || isNaN(date.getTime())) return "—";
    return date.toLocaleString("ru-RU", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function formatDuration(seconds) {
    var value = Number(seconds) || 0;
    if (value <= 0) return "—";
    var minutes = Math.floor(value / 60);
    var rest = value % 60;
    if (!minutes) return rest + " с";
    return minutes + " мин" + (rest ? " " + rest + " с" : "");
  }

  function percentOf(attempt) {
    if (typeof attempt.percent === "number") {
      return Math.max(0, Math.min(100, Math.round(attempt.percent)));
    }
    var total = Number(attempt.total) || 0;
    if (!total) return 0;
    return Math.round((Number(attempt.score) / total) * 100);
  }

  function testKey(attempt) {
    return attempt && typeof attempt.section === "string" && attempt.section
      ? attempt.section
      : "all";
  }

  function testLabel(attempt) {
    if (testKey(attempt) === "all") return "Общий тест";
    if (attempt && typeof attempt.sectionTitle === "string" && attempt.sectionTitle) {
      return attempt.sectionTitle;
    }
    return "Тест по разделу";
  }

  /* Раздел для Excel: общий тест — «Все разделы», иначе название раздела */
  function sectionLabel(attempt) {
    if (testKey(attempt) === "all") return "Все разделы";
    if (attempt && typeof attempt.sectionTitle === "string" && attempt.sectionTitle) {
      return attempt.sectionTitle;
    }
    return attempt && attempt.section ? "Раздел " + attempt.section : "Раздел не указан";
  }

  function setStatus(message, isError) {
    if (!statusEl) return;
    window.clearTimeout(statusTimer);
    statusEl.textContent = message || "";
    statusEl.classList.toggle("is-error", Boolean(isError));
    if (message) {
      statusTimer = window.setTimeout(function () {
        statusEl.textContent = "";
        statusEl.classList.remove("is-error");
      }, 6000);
    }
  }

  function filteredAttempts() {
    var query = state.query.trim().toLowerCase();

    var list = allAttempts().filter(function (attempt) {
      if (state.group !== "all" && attempt.group !== state.group) return false;
      if (state.test !== "all" && testKey(attempt) !== state.test) return false;
      if (query && String(attempt.student).toLowerCase().indexOf(query) === -1) return false;
      return true;
    });

    list.sort(function (a, b) {
      if (state.sort === "name") {
        return String(a.student).localeCompare(String(b.student), "ru") ||
          String(a.group).localeCompare(String(b.group), "ru");
      }
      if (state.sort === "score-desc") return percentOf(b) - percentOf(a);
      if (state.sort === "score-asc") return percentOf(a) - percentOf(b);
      var aTime = new Date(a.finishedAt || a.startedAt || 0).getTime() || 0;
      var bTime = new Date(b.finishedAt || b.startedAt || 0).getTime() || 0;
      return state.sort === "old" ? aTime - bTime : bTime - aTime;
    });

    return list;
  }

  function renderStats(attempts) {
    var students = {};
    var groups = {};
    var percentSum = 0;

    attempts.forEach(function (attempt) {
      students[attempt.group + "\u0000" + attempt.student] = true;
      groups[attempt.group] = true;
      percentSum += percentOf(attempt);
    });

    statAttempts.textContent = String(attempts.length);
    statStudents.textContent = String(Object.keys(students).length);
    statGroups.textContent = String(Object.keys(groups).length);
    statAverage.textContent = attempts.length
      ? Math.round(percentSum / attempts.length) + "%"
      : "—";
  }

  function fillGroupFilter(attempts) {
    var groups = {};
    attempts.forEach(function (attempt) {
      groups[attempt.group] = true;
    });

    var names = Object.keys(groups).sort(function (a, b) {
      return a.localeCompare(b, "ru");
    });

    if (state.group !== "all" && names.indexOf(state.group) === -1) {
      state.group = "all";
    }

    groupFilter.innerHTML = "";

    var all = document.createElement("option");
    all.value = "all";
    all.textContent = "Все группы";
    groupFilter.appendChild(all);

    names.forEach(function (name) {
      var option = document.createElement("option");
      option.value = name;
      option.textContent = name;
      groupFilter.appendChild(option);
    });

    groupFilter.value = state.group;
  }

  function fillTestFilter(attempts) {
    if (!testFilter) return;

    var labels = { all: "Общий тест" };
    attempts.forEach(function (attempt) {
      var key = testKey(attempt);
      if (!labels[key]) labels[key] = testLabel(attempt);
    });

    if (!labels[state.test]) state.test = "all";

    var keys = Object.keys(labels).sort(function (a, b) {
      if (a === "all") return -1;
      if (b === "all") return 1;
      return labels[a].localeCompare(labels[b], "ru");
    });

    testFilter.innerHTML = "";

    keys.forEach(function (key) {
      var option = document.createElement("option");
      option.value = key;
      option.textContent = labels[key];
      testFilter.appendChild(option);
    });

    testFilter.value = state.test;
  }

  function makeIconButton(label, className, svgPath, onClick) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "icon-btn " + className;
    button.setAttribute("aria-label", label);
    button.title = label;
    button.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      svgPath +
      "</svg>";
    button.addEventListener("click", onClick);
    return button;
  }

  function renderTable(attempts) {
    rowsEl.innerHTML = "";

    if (tableEl) tableEl.hidden = !attempts.length;
    emptyEl.hidden = Boolean(attempts.length);

    if (!attempts.length) {
      if (allAttempts().length) {
        emptyEl.textContent = "По выбранным условиям попыток нет. Сбросьте фильтры или измените запрос.";
      } else {
        emptyEl.textContent =
          "Пока нет сохранённых попыток. Ученики проходят тест на этой странице сайта, а результаты появляются здесь автоматически.";
      }
      return;
    }

    attempts.forEach(function (attempt, index) {
      var percent = percentOf(attempt);
      var row = document.createElement("tr");

      var number = document.createElement("td");
      number.textContent = String(index + 1);
      row.appendChild(number);

      var date = document.createElement("td");
      date.textContent = formatDate(attempt.finishedAt || attempt.startedAt);
      row.appendChild(date);

      var group = document.createElement("td");
      group.textContent = attempt.group || "—";
      row.appendChild(group);

      var student = document.createElement("td");
      var name = document.createElement("b");
      name.textContent = attempt.student || "—";
      student.appendChild(name);
      row.appendChild(student);

      var test = document.createElement("td");
      test.className = "admin-test";
      test.textContent = testLabel(attempt);
      test.title = testLabel(attempt);
      row.appendChild(test);

      var score = document.createElement("td");
      score.textContent = (Number(attempt.score) || 0) + " из " + (Number(attempt.total) || 0);
      row.appendChild(score);

      var percentCell = document.createElement("td");
      percentCell.className =
        "admin-score" + (percent >= 75 ? " is-high" : percent < 50 ? " is-low" : "");
      percentCell.textContent = percent + "%";
      row.appendChild(percentCell);

      var duration = document.createElement("td");
      duration.textContent = formatDuration(attempt.durationSec);
      row.appendChild(duration);

      var actions = document.createElement("td");
      var actionsBox = document.createElement("div");
      actionsBox.className = "admin-row-actions";

      actionsBox.appendChild(
        makeIconButton("Подробности попытки", "", '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', function () {
          openDetails(attempt);
        })
      );

      actionsBox.appendChild(
        makeIconButton("Удалить попытку", "is-danger", '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>', function () {
          var label = (attempt.student || "ученика") + " (" + (attempt.group || "без группы") + ")";
          if (!window.confirm("Удалить результат " + label + " от " + formatDate(attempt.finishedAt) + "?")) {
            return;
          }

          var removed;
          if (attempt._remote) {
            remoteAction("delete", attempt.id);
            state.remote = state.remote.filter(function (item) {
              return item.id !== attempt.id;
            });
            removed = true;
          } else {
            removed = window.ES && window.ES.deleteAttempt(attempt.id);
          }

          if (removed) {
            setStatus("Попытка удалена.");
            render();
          } else {
            setStatus("Не удалось удалить попытку.", true);
          }
        })
      );

      actions.appendChild(actionsBox);
      row.appendChild(actions);

      rowsEl.appendChild(row);
    });
  }

  function render() {
    var attempts = allAttempts();
    renderStats(attempts);
    fillGroupFilter(attempts);
    fillTestFilter(attempts);

    var visible = filteredAttempts();
    renderTable(visible);

    if (subtitleEl) {
      subtitleEl.textContent = attempts.length
        ? "Показано " + visible.length + " из " + attempts.length + " попыток"
        : "Все сохранённые результаты";
    }
  }

  function openDetails(attempt) {
    var percent = percentOf(attempt);

    detailsTitle.textContent = attempt.student || "Ученик";
    detailsSubtitle.textContent =
      "Группа " + (attempt.group || "—") +
      " · " + testLabel(attempt) +
      " · " + formatDate(attempt.finishedAt || attempt.startedAt) +
      " · " + (Number(attempt.score) || 0) + " из " + (Number(attempt.total) || 0) +
      " (" + percent + "%)" +
      " · " + formatDuration(attempt.durationSec);

    detailsList.innerHTML = "";

    var answers = Array.isArray(attempt.answers) ? attempt.answers : [];
    if (!answers.length) {
      var empty = document.createElement("p");
      empty.className = "admin-empty";
      empty.textContent = "Детали ответов для этой попытки не сохранены.";
      detailsList.appendChild(empty);
    } else {
      answers.forEach(function (entry, index) {
        var block = document.createElement("div");
        block.className = "details-answer " + (entry.isCorrect ? "is-ok" : "is-no");

        var question = document.createElement("b");
        question.textContent = (index + 1) + ". " + entry.question;
        block.appendChild(question);

        var answer = document.createElement("span");
        answer.textContent = entry.isCorrect
          ? "Ответ: " + entry.selected + " — верно"
          : "Ответ: " + entry.selected + " · Верно: " + entry.correct;
        block.appendChild(answer);

        detailsList.appendChild(block);
      });
    }

    detailsModal.hidden = false;
    detailsClose.focus({ preventScroll: true });
  }

  function closeDetails() {
    detailsModal.hidden = true;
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

  function dateStamp() {
    var now = new Date();
    function pad(value) {
      return String(value).padStart(2, "0");
    }
    return now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate());
  }

  function buildSummary(attempts) {
    var map = {};
    var order = [];

    attempts.forEach(function (attempt) {
      var section = testKey(attempt);
      var key = attempt.group + "\u0000" + attempt.student + "\u0000" + section;
      if (!map[key]) {
        map[key] = {
          group: attempt.group,
          student: attempt.student,
          section: section,
          sectionTitle: sectionLabel(attempt),
          count: 0,
          best: 0,
          bestTotal: 0,
          bestPercent: 0,
          percentSum: 0,
          last: null,
          lastTime: 0
        };
        order.push(key);
      }
      var item = map[key];
      var percent = percentOf(attempt);
      item.count += 1;
      item.percentSum += percent;
      if (percent > item.bestPercent || (percent === item.bestPercent && (Number(attempt.score) || 0) > item.best)) {
        item.bestPercent = percent;
        item.best = Number(attempt.score) || 0;
        item.bestTotal = Number(attempt.total) || 0;
      }
      var time = new Date(attempt.finishedAt || attempt.startedAt || 0).getTime() || 0;
      if (time > item.lastTime) {
        item.lastTime = time;
        item.last = attempt;
      }
    });

    return order
      .map(function (key) {
        var item = map[key];
        return {
          group: item.group,
          student: item.student,
          section: item.section,
          sectionTitle: item.sectionTitle,
          count: item.count,
          best: item.best,
          bestTotal: item.bestTotal,
          bestPercent: item.bestPercent,
          average: Math.round(item.percentSum / item.count),
          last: item.last
        };
      })
      .sort(function (a, b) {
        return String(a.group).localeCompare(String(b.group), "ru") ||
          String(a.student).localeCompare(String(b.student), "ru") ||
          String(a.sectionTitle).localeCompare(String(b.sectionTitle), "ru");
      });
  }

  function exportExcel() {
    if (typeof window.buildXlsxBlob !== "function") {
      setStatus("Не удалось загрузить модуль Excel. Обновите страницу.", true);
      return;
    }

    var attempts = filteredAttempts();
    if (!attempts.length) {
      setStatus("Нет данных для выгрузки: выборка пуста.", true);
      return;
    }

    var summary = buildSummary(attempts);
    var ordered = attempts.slice().sort(function (a, b) {
      return (new Date(a.finishedAt || 0).getTime() || 0) - (new Date(b.finishedAt || 0).getTime() || 0);
    });

    var summaryRows = summary.map(function (item) {
      return [
        item.group,
        item.student,
        item.sectionTitle,
        item.count,
        item.best,
        item.bestTotal,
        item.bestPercent + "%",
        item.average + "%",
        item.last ? formatDate(item.last.finishedAt || item.last.startedAt) : "—"
      ];
    });

    var attemptRows = ordered.map(function (attempt, index) {
      return [
        index + 1,
        formatDate(attempt.finishedAt || attempt.startedAt),
        attempt.group,
        attempt.student,
        sectionLabel(attempt),
        Number(attempt.score) || 0,
        Number(attempt.total) || 0,
        percentOf(attempt) + "%",
        Number(attempt.durationSec) || 0,
        formatDuration(attempt.durationSec)
      ];
    });

    var answerRows = [];
    ordered.forEach(function (attempt) {
      var answers = Array.isArray(attempt.answers) ? attempt.answers : [];
      answers.forEach(function (entry, index) {
        answerRows.push([
          formatDate(attempt.finishedAt || attempt.startedAt),
          attempt.group,
          attempt.student,
          sectionLabel(attempt),
          index + 1,
          entry.question,
          entry.selected,
          entry.correct,
          entry.isCorrect ? "да" : "нет"
        ]);
      });
    });

    var sheets = [
      {
        name: "Сводка",
        columns: [
          { header: "Группа", width: 14 },
          { header: "Ученик", width: 24 },
          { header: "Раздел", width: 34 },
          { header: "Попыток", width: 10 },
          { header: "Лучший балл", width: 13 },
          { header: "Всего", width: 9 },
          { header: "Лучший %", width: 11 },
          { header: "Средний %", width: 11 },
          { header: "Последняя попытка", width: 20 }
        ],
        rows: summaryRows
      },
      {
        name: "Попытки",
        columns: [
          { header: "№", width: 6 },
          { header: "Дата и время", width: 20 },
          { header: "Группа", width: 14 },
          { header: "Ученик", width: 24 },
          { header: "Раздел", width: 34 },
          { header: "Баллы", width: 9 },
          { header: "Всего", width: 9 },
          { header: "Процент", width: 10 },
          { header: "Секунд", width: 10 },
          { header: "Длительность", width: 15 }
        ],
        rows: attemptRows
      },
      {
        name: "Ответы",
        columns: [
          { header: "Дата и время", width: 20 },
          { header: "Группа", width: 14 },
          { header: "Ученик", width: 24 },
          { header: "Раздел", width: 34 },
          { header: "№", width: 6 },
          { header: "Вопрос", width: 60 },
          { header: "Ответ ученика", width: 40 },
          { header: "Верный ответ", width: 40 },
          { header: "Верно", width: 9 }
        ],
        rows: answerRows
      }
    ];

    try {
      downloadBlob(
        window.buildXlsxBlob(sheets),
        "ЭлектроШкола-результаты-" + dateStamp() + ".xlsx"
      );
      setStatus("Файл Excel сформирован: " + attempts.length + " попыток.");
    } catch (error) {
      setStatus("Не удалось сформировать файл Excel.", true);
    }
  }

  function backupJson() {
    var payload = {
      app: "ЭлектроШкола",
      type: "quiz-backup",
      version: 1,
      exportedAt: new Date().toISOString(),
      attempts: allAttempts().map(function (attempt) {
        var copy = Object.assign({}, attempt);
        delete copy._remote;
        return copy;
      })
    };
    downloadBlob(
      new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" }),
      "ЭлектроШкола-журнал-" + dateStamp() + ".json"
    );
    setStatus("Резервная копия журнала сохранена.");
  }

  function importFiles(files) {
    if (!files || !files.length) return;

    var list = Array.prototype.slice.call(files);
    var results = [];

    Promise.all(
      list.map(function (file) {
        return file.text().then(
          function (text) {
            var payload = JSON.parse(text);
            var attempts = Array.isArray(payload) ? payload : payload && payload.attempts;
            if (!Array.isArray(attempts)) {
              return { added: 0, error: file.name };
            }
            var added = window.ES ? window.ES.importAttempts(attempts) : 0;
            return { added: added, error: added < 0 ? file.name : "" };
          },
          function () {
            return { added: 0, error: file.name };
          }
        );
      })
    ).then(function (results) {
      var added = results.reduce(function (sum, item) {
        return sum + Math.max(0, item.added);
      }, 0);
      var failed = results.filter(function (item) {
        return item.error;
      }).length;

      if (added > 0) {
        setStatus(
          "Загружено попыток: " + added + (failed ? " · не удалось прочитать файлов: " + failed : "") + "."
        );
      } else if (failed) {
        setStatus("Не удалось прочитать выбранные файлы. Нужны .json, скачанные из теста.", true);
      } else {
        setStatus("Новых попыток нет: такие записи уже есть в журнале.");
      }

      render();
    });

    importInput.value = "";
  }

  function showPanel() {
    if (loginCard) loginCard.hidden = true;
    if (panel) panel.hidden = false;
    render();
    if (remoteUrl()) loadRemote();
  }

  function showLogin() {
    if (panel) panel.hidden = true;
    if (loginCard) loginCard.hidden = false;
    if (passwordInput) {
      passwordInput.value = "";
      passwordInput.focus();
    }
  }

  if (loginForm) {
    loginForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var value = passwordInput.value.trim();

      if (value !== ADMIN_PASSWORD) {
        loginError.textContent = "Неверный пароль.";
        passwordInput.setAttribute("aria-invalid", "true");
        passwordInput.focus();
        passwordInput.select();
        return;
      }

      loginError.textContent = "";
      passwordInput.removeAttribute("aria-invalid");
      try {
        sessionStorage.setItem(SESSION_KEY, "1");
      } catch (error) {
        /* ignore */
      }
      showPanel();
      setStatus("Журнал открыт.");
    });

    passwordInput.addEventListener("input", function () {
      loginError.textContent = "";
      passwordInput.removeAttribute("aria-invalid");
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener("click", function () {
      try {
        sessionStorage.removeItem(SESSION_KEY);
      } catch (error) {
        /* ignore */
      }
      showLogin();
    });
  }

  groupFilter.addEventListener("change", function () {
    state.group = groupFilter.value;
    render();
  });

  if (testFilter) {
    testFilter.addEventListener("change", function () {
      state.test = testFilter.value;
      render();
    });
  }

  searchInput.addEventListener("input", function () {
    state.query = searchInput.value;
    render();
  });

  sortSelect.addEventListener("change", function () {
    state.sort = sortSelect.value;
    render();
  });

  if (refreshBtn) {
    refreshBtn.addEventListener("click", function () {
      if (!remoteUrl()) {
        setStatus("Общий сервер не настроен: укажите apiUrl в js/config.js.", true);
        return;
      }
      loadRemote();
    });
  }

  exportBtn.addEventListener("click", exportExcel);
  backupBtn.addEventListener("click", backupJson);
  importInput.addEventListener("change", function () {
    importFiles(importInput.files);
  });

  clearBtn.addEventListener("click", function () {
    var attempts = allAttempts();
    if (!attempts.length) {
      setStatus("Журнал уже пуст.");
      return;
    }
    if (!window.confirm("Удалить все попытки (" + attempts.length + ")? Действие необратимо. Сначала можно сохранить резервную копию.")) {
      return;
    }
    if (!window.confirm("Точно очистить журнал? Восстановить данные можно будет только из резервной копии.")) {
      return;
    }
    if (window.ES && window.ES.clearAttempts()) {
      state.group = "all";
      state.test = "all";
      state.query = "";
      searchInput.value = "";
      state.remote = [];
      remoteAction("clear");
      render();
      setStatus(
        remoteUrl()
          ? "Журнал очищен в этом браузере и отправлена команда очистки общего сервера."
          : "Журнал очищен."
      );
    } else {
      setStatus("Не удалось очистить журнал.", true);
    }
  });

  detailsClose.addEventListener("click", closeDetails);

  detailsModal.addEventListener("click", function (event) {
    if (event.target === detailsModal) closeDetails();
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && !detailsModal.hidden) closeDetails();
  });

  var loggedIn = false;
  try {
    loggedIn = sessionStorage.getItem(SESSION_KEY) === "1";
  } catch (error) {
    loggedIn = false;
  }

  if (loggedIn) {
    showPanel();
  } else {
    showLogin();
  }
})();
