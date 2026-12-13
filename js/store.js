/* Небольшое хранилище прогресса в localStorage */
(function () {
  var DONE_KEY = "es-done";
  var BEST_KEY = "es-quiz-best";
  var PROFILE_KEY = "es-quiz-profile";
  var ATTEMPTS_KEY = "es-quiz-attempts";
  var MAX_ATTEMPTS = 400;

  function readArray(key) {
    try {
      var raw = localStorage.getItem(key);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function writeArray(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      /* приватный режим или переполнение — не сохраняем */
      return false;
    }
  }

  function readObject(key) {
    try {
      var raw = localStorage.getItem(key);
      var parsed = raw ? JSON.parse(raw) : null;
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
    } catch (e) {
      return null;
    }
  }

  function writeObject(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  }

  function isAttempt(value) {
    return (
      value &&
      typeof value === "object" &&
      typeof value.group === "string" &&
      typeof value.student === "string" &&
      typeof value.score === "number" &&
      typeof value.total === "number"
    );
  }

  function attemptSection(attempt) {
    return attempt && typeof attempt.section === "string" && attempt.section
      ? attempt.section
      : "all";
  }

  function attemptPercent(attempt) {
    if (typeof attempt.percent === "number" && isFinite(attempt.percent)) {
      return Math.max(0, Math.min(100, Math.round(attempt.percent)));
    }
    var total = Number(attempt.total) || 0;
    if (!total) return 0;
    return Math.round(((Number(attempt.score) || 0) / total) * 100);
  }

  window.ES = {
    getDone: function () {
      return readArray(DONE_KEY);
    },
    isDone: function (id) {
      return readArray(DONE_KEY).indexOf(id) !== -1;
    },
    toggleDone: function (id) {
      var done = readArray(DONE_KEY);
      var index = done.indexOf(id);
      if (index === -1) {
        done.push(id);
      } else {
        done.splice(index, 1);
      }
      writeArray(DONE_KEY, done);
      return index === -1;
    },
    getBest: function () {
      try {
        var value = Number(localStorage.getItem(BEST_KEY));
        return isFinite(value) && value > 0 ? value : 0;
      } catch (e) {
        return 0;
      }
    },
    setBest: function (value) {
      try {
        if (value > this.getBest()) {
          localStorage.setItem(BEST_KEY, String(value));
        }
      } catch (e) {
        /* ignore */
      }
    },

    /* Профиль ученика */
    getProfile: function () {
      var profile = readObject(PROFILE_KEY);
      if (!profile || typeof profile.group !== "string" || typeof profile.name !== "string") return null;
      return { group: profile.group, name: profile.name };
    },
    setProfile: function (profile) {
      if (!profile || !profile.group || !profile.name) return false;
      return writeObject(PROFILE_KEY, {
        group: String(profile.group).trim(),
        name: String(profile.name).trim()
      });
    },

    /* Все попытки прохождения теста */
    getAttempts: function () {
      return readArray(ATTEMPTS_KEY).filter(isAttempt);
    },
    addAttempt: function (attempt) {
      if (!isAttempt(attempt)) return false;
      var attempts = readArray(ATTEMPTS_KEY).filter(isAttempt);

      if (attempt.id && attempts.some(function (item) { return item.id === attempt.id; })) {
        return true;
      }

      attempts.push(attempt);
      if (attempts.length > MAX_ATTEMPTS) attempts = attempts.slice(attempts.length - MAX_ATTEMPTS);
      return writeArray(ATTEMPTS_KEY, attempts);
    },
    deleteAttempt: function (id) {
      var attempts = readArray(ATTEMPTS_KEY).filter(isAttempt).filter(function (item) {
        return item.id !== id;
      });
      return writeArray(ATTEMPTS_KEY, attempts);
    },
    clearAttempts: function () {
      return writeArray(ATTEMPTS_KEY, []);
    },
    importAttempts: function (list) {
      if (!Array.isArray(list)) return 0;

      var attempts = readArray(ATTEMPTS_KEY).filter(isAttempt);
      var known = {};
      attempts.forEach(function (item) {
        if (item.id) known[item.id] = true;
      });

      var added = 0;
      list.forEach(function (item) {
        if (!isAttempt(item)) return;
        var id = item.id || "att-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);
        if (known[id]) return;
        known[id] = true;
        attempts.push(Object.assign({}, item, { id: id }));
        added += 1;
      });

      if (!added) return 0;
      if (attempts.length > MAX_ATTEMPTS) attempts = attempts.slice(attempts.length - MAX_ATTEMPTS);
      return writeArray(ATTEMPTS_KEY, attempts) ? added : -1;
    },

    /* Лучший результат конкретного ученика в общем тесте или в разделе */
    getBestFor: function (group, name) {
      return readArray(ATTEMPTS_KEY)
        .filter(isAttempt)
        .filter(function (item) {
          return item.group === group && item.student === name;
        })
        .reduce(function (best, item) {
          return Math.max(best, Number(item.score) || 0);
        }, 0);
    },
    getBestAttemptFor: function (group, name, sectionId) {
      var wanted = sectionId || "all";
      var best = null;
      var bestPercent = -1;
      var bestScore = -1;

      readArray(ATTEMPTS_KEY)
        .filter(isAttempt)
        .forEach(function (item) {
          if (item.group !== group || item.student !== name) return;
          if (attemptSection(item) !== wanted) return;

          var percent = attemptPercent(item);
          var score = Number(item.score) || 0;
          if (percent > bestPercent || (percent === bestPercent && score > bestScore)) {
            best = item;
            bestPercent = percent;
            bestScore = score;
          }
        });

      return best;
    }
  };
})();
