/* Интерактивная схема на главной */
(function () {
  var card = document.getElementById("simulator");
  if (!card) return;

  var uInput = card.querySelector("[data-u]");
  var rInput = card.querySelector("[data-r]");
  var uOut = card.querySelector("[data-u-out]");
  var rOut = card.querySelector("[data-r-out]");
  var iOut = card.querySelector("[data-i-out]");
  var pOut = card.querySelector("[data-p-out]");
  var note = card.querySelector("[data-sim-note]");
  var svg = card.querySelector("#simSvg");
  var halo = card.querySelector("#simHalo");
  var filament = card.querySelector(".lamp-filament");
  var uLabel = card.querySelector("#simULabel");
  var rLabel = card.querySelector("#simRLabel");

  var nf1 = new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  var nf2 = new Intl.NumberFormat("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function update() {
    var u = Number(uInput.value);
    var r = Number(rInput.value);
    var current = u / r;
    var power = u * current;

    uOut.textContent = u + " В";
    rOut.textContent = r + " Ом";
    iOut.textContent = nf2.format(current) + " А";
    pOut.textContent = nf1.format(power) + " Вт";
    uLabel.textContent = "U = " + u + " В";
    rLabel.textContent = "R = " + r + " Ом";

    /* Скорость «бегущих» точек обратно пропорциональна току */
    var duration = clamp(3 / (0.5 + current), 0.45, 6);
    svg.style.setProperty("--flow-duration", duration.toFixed(2) + "s");

    /* Яркость лампы: нормируем мощность */
    var brightness = clamp(power / 20, 0.05, 1);
    halo.style.opacity = (0.12 + 0.85 * brightness).toFixed(2);
    filament.style.opacity = (0.55 + 0.45 * brightness).toFixed(2);
    filament.style.strokeWidth = (1.6 + 1.6 * brightness).toFixed(2);

    var text;
    if (power < 1) {
      text = "Лампа почти не светится: мощность " + nf1.format(power) + " Вт слишком мала.";
    } else if (power < 6) {
      text = "Тусклое свечение: при " + nf1.format(power) + " Вт нить едва разогревается.";
    } else if (power < 14) {
      text = "Умеренная яркость: ток " + nf2.format(current) + " А при напряжении " + u + " В.";
    } else {
      text = "Лампа светит ярко: мощность " + nf1.format(power) + " Вт — не перегружайте проводку.";
    }
    note.textContent = text;

    uInput.setAttribute("aria-valuetext", u + " вольт");
    rInput.setAttribute("aria-valuetext", r + " ом");
  }

  uInput.addEventListener("input", update);
  rInput.addEventListener("input", update);
  update();
})();
