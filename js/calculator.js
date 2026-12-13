/* Все калькуляторы страницы */
(function () {
  "use strict";

  function byId(id) {
    return document.getElementById(id);
  }

  function setText(id, text) {
    var el = byId(id);
    if (el) el.textContent = text;
  }

  function parseNum(value) {
    if (value === null || value === undefined) return NaN;
    var raw = String(value).trim().replace(/\s+/g, "").replace(",", ".");
    if (!raw) return NaN;
    var num = Number(raw);
    return isFinite(num) ? num : NaN;
  }

  function readInput(id) {
    var el = byId(id);
    return el ? parseNum(el.value) : NaN;
  }

  function fmt(value, digits) {
    if (!isFinite(value)) return "—";
    return new Intl.NumberFormat("ru-RU", {
      maximumFractionDigits: digits === undefined ? 2 : digits
    }).format(value);
  }

  function withUnit(value, digits, unit) {
    if (!isFinite(value)) return "—";
    return fmt(value, digits) + " " + unit;
  }

  /* ================= Вкладки ================= */
  var tabs = Array.prototype.slice.call(document.querySelectorAll(".calc-tab"));
  var panels = Array.prototype.slice.call(document.querySelectorAll(".calc-panel"));
  var tabNames = tabs.map(function (tab) {
    return tab.dataset.tab;
  });

  function activateTab(name, focus, updateUrl) {
    if (tabNames.indexOf(name) === -1) name = tabNames[0];

    tabs.forEach(function (tab) {
      var active = tab.dataset.tab === name;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      if (active && focus) tab.focus();
    });

    panels.forEach(function (panel) {
      var active = panel.dataset.panel === name;
      panel.classList.toggle("is-active", active);
      panel.setAttribute("aria-hidden", String(!active));
    });

    if (updateUrl === false) return;

    try {
      var url = new URL(window.location.href);
      url.searchParams.set("tab", name);
      history.replaceState(null, "", url);
    } catch (e) {
      /* file:// может не поддерживать replaceState */
    }
  }

  tabs.forEach(function (tab, index) {
    tab.tabIndex = index === 0 ? 0 : -1;

    tab.addEventListener("click", function () {
      activateTab(tab.dataset.tab, false);
    });

    tab.addEventListener("keydown", function (event) {
      var nextIndex = null;
      if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
      if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
      if (event.key === "Home") nextIndex = 0;
      if (event.key === "End") nextIndex = tabs.length - 1;
      if (nextIndex === null) return;
      event.preventDefault();
      activateTab(tabs[nextIndex].dataset.tab, true);
    });
  });

  var initialTab = new URLSearchParams(window.location.search).get("tab");
  if (!initialTab && window.location.hash) initialTab = window.location.hash.replace("#", "");
  activateTab(initialTab || "ohm", false, false);

  /* ================= Закон Ома ================= */
  function calcOhm() {
    var error = byId("ohmError");
    error.textContent = "";

    var u = readInput("ohmU");
    var i = readInput("ohmI");
    var r = readInput("ohmR");
    var p = readInput("ohmP");

    var known = [u, i, r, p].filter(function (value) {
      return isFinite(value);
    });

    if (known.length < 2) {
      error.textContent = "Введите минимум два значения из четырёх.";
      return;
    }

    if (
      known.some(function (value) {
        return value <= 0;
      })
    ) {
      error.textContent = "Все значения должны быть больше нуля.";
      return;
    }

    if (isFinite(u) && isFinite(i)) {
      r = u / i;
      p = u * i;
    } else if (isFinite(u) && isFinite(r)) {
      i = u / r;
      p = u * i;
    } else if (isFinite(u) && isFinite(p)) {
      i = p / u;
      r = u / i;
    } else if (isFinite(i) && isFinite(r)) {
      u = i * r;
      p = u * i;
    } else if (isFinite(i) && isFinite(p)) {
      u = p / i;
      r = u / i;
    } else if (isFinite(r) && isFinite(p)) {
      u = Math.sqrt(p * r);
      i = u / r;
    }

    setText("ohmBig", "I = " + withUnit(i, 3, "А"));
    setText(
      "ohmSub",
      "U = " + withUnit(u, 2, "В") + " · R = " + withUnit(r, 2, "Ом") + " · P = " + withUnit(p, 2, "Вт")
    );
    setText("ohmResU", withUnit(u, 2, "В"));
    setText("ohmResI", withUnit(i, 3, "А"));
    setText("ohmResR", withUnit(r, 2, "Ом"));
    setText("ohmResP", withUnit(p, 2, "Вт"));
  }

  function clearOhm() {
    ["ohmU", "ohmI", "ohmR", "ohmP"].forEach(function (id) {
      var el = byId(id);
      if (el) el.value = "";
    });
    setText("ohmBig", "—");
    setText("ohmSub", "Заполните два поля и нажмите «Рассчитать»");
    ["ohmResU", "ohmResI", "ohmResR", "ohmResP"].forEach(function (id) {
      setText(id, "—");
    });
    byId("ohmError").textContent = "";
  }

  if (byId("ohmCalc")) {
    byId("ohmCalc").addEventListener("click", calcOhm);

    byId("ohmClear").addEventListener("click", clearOhm);

    byId("ohmExample").addEventListener("click", function () {
      byId("ohmU").value = "12";
      byId("ohmR").value = "24";
      byId("ohmI").value = "";
      byId("ohmP").value = "";
      calcOhm();
    });

    ["ohmU", "ohmI", "ohmR", "ohmP"].forEach(function (id) {
      byId(id).addEventListener("keydown", function (event) {
        if (event.key === "Enter") {
          event.preventDefault();
          calcOhm();
        }
      });
    });
  }

  /* ================= Соединения ================= */
  var resistorState = ["10", "22", "47"];
  var connMode = "series";
  var resistorList = byId("resistorList");

  function renderResistors() {
    if (!resistorList) return;
    var removeIcon =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

    resistorList.innerHTML = resistorState
      .map(function (value, index) {
        return (
          '<div class="resistor-row">' +
          '<span class="id">R' +
          (index + 1) +
          "</span>" +
          '<div class="input-wrap">' +
          '<input type="text" inputmode="decimal" data-res="' +
          index +
          '" value="' +
          value +
          '" aria-label="Сопротивление R' +
          (index + 1) +
          ', омы" autocomplete="off">' +
          '<span class="unit">Ом</span>' +
          "</div>" +
          (resistorState.length > 1
            ? '<button class="remove-btn" type="button" data-remove="' +
              index +
              '" aria-label="Удалить R' +
              (index + 1) +
              '">' +
              removeIcon +
              "</button>"
            : "") +
          "</div>"
        );
      })
      .join("");
  }

  function calcConnection() {
    var inputs = resistorList ? resistorList.querySelectorAll("[data-res]") : [];
    var values = [];
    Array.prototype.forEach.call(inputs, function (input) {
      var value = parseNum(input.value);
      if (isFinite(value) && value > 0) values.push(value);
    });

    var total = 0;
    var zero = false;

    if (!values.length) {
      setText("connBig", "—");
      setText("connSub", "Добавьте сопротивления");
      setText("connCount", "0");
      setText("connMin", "—");
      setText("connCurrent", "—");
      return;
    }

    if (connMode === "series") {
      total = values.reduce(function (sum, value) {
        return sum + value;
      }, 0);
    } else {
      var reciprocal = 0;
      values.forEach(function (value) {
        reciprocal += 1 / value;
      });
      total = 1 / reciprocal;
    }

    var min = Math.min.apply(null, values);
    var current = total > 0 ? 12 / total : 0;

    setText("connBig", "R = " + withUnit(total, 2, "Ом"));
    setText(
      "connSub",
      (connMode === "series" ? "Последовательное" : "Параллельное") +
        " соединение · " +
        values.length +
        " эл."
    );
    setText("connCount", String(values.length));
    setText("connMin", withUnit(min, 2, "Ом"));
    setText("connCurrent", withUnit(current, 3, "А"));

    var note = byId("connNote");
    if (connMode === "series") {
      note.textContent =
        "При последовательном соединении ток одинаков во всех элементах, а напряжения складываются.";
    } else {
      note.textContent =
        "При параллельном соединении напряжение одинаково, а токи складываются. Общее сопротивление меньше наименьшего.";
    }

    setText(
      "connFormula",
      connMode === "series" ? "R = R₁ + R₂ + …" : "1/R = 1/R₁ + 1/R₂ + …"
    );
  }

  if (resistorList) {
    renderResistors();
    calcConnection();

    resistorList.addEventListener("input", function (event) {
      var input = event.target.closest("[data-res]");
      if (!input) return;
      resistorState[Number(input.dataset.res)] = input.value;
      calcConnection();
    });

    resistorList.addEventListener("click", function (event) {
      var button = event.target.closest("[data-remove]");
      if (!button) return;
      resistorState.splice(Number(button.dataset.remove), 1);
      renderResistors();
      calcConnection();
    });

    byId("addResistor").addEventListener("click", function () {
      if (resistorState.length >= 12) return;
      resistorState.push("10");
      renderResistors();
      calcConnection();
    });

    var modeButtons = byId("connMode").querySelectorAll("[data-mode]");
    Array.prototype.forEach.call(modeButtons, function (button) {
      button.addEventListener("click", function () {
        connMode = button.dataset.mode;
        Array.prototype.forEach.call(modeButtons, function (other) {
          var active = other === button;
          other.classList.toggle("is-active", active);
          other.setAttribute("aria-pressed", String(active));
        });
        calcConnection();
      });
    });
  }

  /* ================= Делитель напряжения ================= */
  function calcDivider() {
    var uin = readInput("divUin");
    var r1 = readInput("divR1");
    var r2 = readInput("divR2");

    if (!isFinite(uin) || !isFinite(r1) || !isFinite(r2) || uin <= 0 || r1 < 0 || r2 < 0 || r1 + r2 <= 0) {
      setText("divBig", "—");
      setText("divSub", "Введите корректные значения");
      ["divUout", "divCurrent", "divRatio", "divPower"].forEach(function (id) {
        setText(id, "—");
      });
      return;
    }

    var sum = r1 + r2;
    var uout = (uin * r2) / sum;
    var current = uin / sum;
    var power = current * current * sum;
    var ratio = (r2 / sum) * 100;

    setText("divBig", "Uвых = " + withUnit(uout, 2, "В"));
    setText(
      "divSub",
      "R1 = " + withUnit(r1, 0, "Ом") + " · R2 = " + withUnit(r2, 0, "Ом")
    );
    setText("divUout", withUnit(uout, 2, "В"));
    setText("divCurrent", withUnit(current * 1000, 2, "мА"));
    setText("divRatio", fmt(ratio, 1) + " %");
    setText("divPower", withUnit(power * 1000, 2, "мВт"));
  }

  if (byId("divUin")) {
    ["divUin", "divR1", "divR2"].forEach(function (id) {
      byId(id).addEventListener("input", calcDivider);
    });
    calcDivider();
  }

  /* ================= Сечение провода ================= */
  function calcWire() {
    var current = readInput("wireI");
    var length = readInput("wireL");
    var dropPercent = readInput("wireDrop");
    var phases = byId("wirePhases").value;
    var material = byId("wireMaterial").value;

    if (
      !isFinite(current) ||
      !isFinite(length) ||
      !isFinite(dropPercent) ||
      current <= 0 ||
      length <= 0 ||
      dropPercent <= 0
    ) {
      setText("wireBig", "—");
      setText("wireSub", "Введите положительные значения");
      ["wireCalcS", "wireCalcThermal", "wireDropVal", "wireDropPct"].forEach(function (id) {
        setText(id, "—");
      });
      byId("wireNote").textContent = "Расчёт невозможен: проверьте исходные данные.";
      return;
    }

    var voltage = phases === "three" ? 400 : 230;
    var factor = phases === "three" ? Math.sqrt(3) : 2;
    var rho = material === "cu" ? 0.0175 : 0.028;
    var densityLimit = material === "cu" ? 8 : 5;
    var standardSections = [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240];
    var allowedDrop = (voltage * dropPercent) / 100;
    var requiredDrop = (factor * rho * length * current) / allowedDrop;
    var requiredHeat = current / densityLimit;
    var required = Math.max(requiredDrop, requiredHeat, 1.5);

    setText(
      "wireSub",
      (material === "cu" ? "Медь" : "Алюминий") + " · " + voltage + " В · " + withUnit(current, 2, "А")
    );
    setText("wireCalcS", withUnit(requiredDrop, 2, "мм²"));
    setText("wireCalcThermal", withUnit(requiredHeat, 2, "мм²"));

    var selected = null;
    for (var i = 0; i < standardSections.length; i += 1) {
      if (standardSections[i] >= required) {
        selected = standardSections[i];
        break;
      }
    }

    if (!selected) {
      setText("wireBig", "> 240 мм²");
      ["wireDropVal", "wireDropPct"].forEach(function (id) {
        setText(id, "—");
      });
      byId("wireNote").textContent =
        "Расчётное сечение превышает 240 мм². Разделите нагрузку на несколько линий или сократите длину.";
      return;
    }

    var actualDrop = (factor * rho * length * current) / selected;
    var actualPercent = (actualDrop / voltage) * 100;
    var density = current / selected;

    setText("wireBig", fmt(selected, 2) + " мм²");
    setText("wireDropVal", withUnit(actualDrop, 2, "В"));
    setText("wireDropPct", fmt(actualPercent, 2) + " %");

    byId("wireNote").textContent =
      "Выбрано ближайшее большее стандартное сечение. Падение " +
      fmt(actualPercent, 2) +
      "%, плотность тока " +
      fmt(density, 2) +
      " А/мм². Это упрощённая оценка: для монтажа сверяйтесь с ПУЭ и способом прокладки.";
  }

  if (byId("wireI")) {
    ["wireI", "wireL", "wireDrop"].forEach(function (id) {
      byId(id).addEventListener("input", calcWire);
    });
    ["wirePhases", "wireMaterial"].forEach(function (id) {
      byId(id).addEventListener("change", calcWire);
    });
    calcWire();
  }

  /* ================= Импеданс ================= */
  function calcImpedance() {
    var u = readInput("impU");
    var f = readInput("impF");
    var r = readInput("impR");
    var l = readInput("impL");
    var c = readInput("impC");

    if (!isFinite(l)) l = 0;
    if (!isFinite(c)) c = 0;

    if (!isFinite(u) || !isFinite(f) || !isFinite(r) || u <= 0 || f <= 0 || r < 0 || l < 0 || c < 0) {
      setText("impBig", "—");
      setText("impSub", "Введите корректные значения");
      return;
    }

    var omega = 2 * Math.PI * f;
    var xl = omega * (l / 1000);
    var xc = c > 0 ? 1 / (omega * (c / 1000000)) : 0;
    var x = xl - xc;
    var z = Math.sqrt(r * r + x * x);
    var phi = Math.atan2(x, r) * (180 / Math.PI);

    if (z <= 0) {
      setText("impBig", "Z = 0");
      setText("impSub", "Идеальное короткое замыкание — проверьте данные");
      return;
    }

    var current = u / z;
    var activePower = current * current * r;
    var reactivePower = current * current * x;
    var fullPower = u * current;
    var nature = Math.abs(x) < 0.01 ? "активный" : x > 0 ? "индуктивный" : "ёмкостный";

    setText("impBig", "Z = " + withUnit(z, 2, "Ом"));
    setText(
      "impSub",
      "φ = " + (phi >= 0 ? "+" : "") + fmt(phi, 1) + "° · " + nature + " характер"
    );
    setText("impXL", withUnit(xl, 2, "Ом"));
    setText("impXC", withUnit(xc, 2, "Ом"));
    setText("impX", withUnit(x, 2, "Ом"));
    setText("impPhi", (phi >= 0 ? "+" : "") + fmt(phi, 1) + "°");
    setText("impI", withUnit(current, 3, "А"));
    setText("impP", withUnit(activePower, 2, "Вт"));
    setText("impQ", withUnit(reactivePower, 2, "вар"));
    setText("impS", withUnit(fullPower, 2, "В·А"));

    if (l > 0 && c > 0) {
      var f0 = 1 / (2 * Math.PI * Math.sqrt((l / 1000) * (c / 1000000)));
      setText("impF0", fmt(f0, 1) + " Гц");
    } else {
      setText("impF0", "—");
    }
  }

  if (byId("impU")) {
    ["impU", "impF", "impR", "impL", "impC"].forEach(function (id) {
      byId(id).addEventListener("input", calcImpedance);
    });
    calcImpedance();
  }

  /* ================= Энергия ================= */
  function calcEnergy() {
    var power = readInput("enP");
    var hours = readInput("enH");
    var days = readInput("enDays");
    var tariff = readInput("enTariff");

    if (
      !isFinite(power) ||
      !isFinite(hours) ||
      !isFinite(days) ||
      !isFinite(tariff) ||
      power < 0 ||
      hours < 0 ||
      days <= 0 ||
      tariff < 0
    ) {
      setText("enBig", "—");
      setText("enSub", "Введите корректные значения");
      return;
    }

    var daily = (power / 1000) * hours;
    var period = daily * days;
    var year = daily * 365;
    var periodCost = period * tariff;
    var yearCost = year * tariff;

    setText("enBig", "≈ " + fmt(periodCost, periodCost < 100 ? 2 : 0) + " ₽");
    setText(
      "enSub",
      "за " + fmt(days, 0) + " дн. · " + fmt(period, 2) + " кВт·ч"
    );
    setText("enDay", withUnit(daily, 3, "кВт·ч"));
    setText("enMonth", withUnit(period, 2, "кВт·ч"));
    setText("enYear", withUnit(year, 1, "кВт·ч"));
    setText("enCostYear", "≈ " + fmt(yearCost, yearCost < 100 ? 2 : 0) + " ₽");
  }

  if (byId("enP")) {
    ["enP", "enH", "enDays", "enTariff"].forEach(function (id) {
      byId(id).addEventListener("input", calcEnergy);
    });
    calcEnergy();
  }
})();
