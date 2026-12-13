/**
 * ЭлектроШкола — общий журнал результатов в Google Таблицах.
 *
 * Как подключить:
 * 1. Создайте Google Таблицу.
 * 2. Откройте «Расширения → Apps Script».
 * 3. Вставьте этот файл целиком в редактор, сохраните.
 * 4. «Развернуть → Новое развёртывание → Веб-приложение»:
 *    выполнять от своего имени, доступ — «Все» (Anyone).
 * 5. Скопируйте URL вида https://script.google.com/macros/s/…/exec
 *    и укажите его в js/config.js → apiUrl.
 * 6. После любых правок кода создавайте новую версию развёртывания:
 *    «Развернуть → Управление развёртываниями → карандаш → Версия: новая».
 */

const SHEET = "Попытки";
const HEADERS = [
  "id", "finishedAt", "group", "student",
  "score", "total", "percent", "durationSec", "answers",
  "section", "sectionTitle"
];

function ensureHeaders_(sh) {
  const current = sh.getRange(1, 1, 1, HEADERS.length).getValues()[0];
  const needsUpdate = HEADERS.some(function (header, index) {
    return current[index] !== header;
  });
  if (needsUpdate) {
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
  }
}

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET);

  if (!sh) {
    sh = ss.insertSheet(SHEET);
    sh.appendRow(HEADERS);
  } else {
    ensureHeaders_(sh);
  }

  return sh;
}

function json_(value) {
  return ContentService
    .createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}

function iso_(value) {
  return value instanceof Date ? value.toISOString() : String(value || "");
}

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    const sh = getSheet_();
    const last = sh.getLastRow();
    const ids = last > 1
      ? sh.getRange(2, 1, last - 1, 1).getValues().flat()
      : [];

    if (ids.indexOf(data.id) === -1) {
      sh.appendRow([
        data.id,
        data.finishedAt,
        data.group,
        data.student,
        data.score,
        data.total,
        data.percent,
        data.durationSec,
        JSON.stringify(data.answers || []),
        data.section || "all",
        data.sectionTitle || "Все разделы"
      ]);
    }

    return json_({ ok: true });
  } catch (error) {
    return json_({ ok: false, error: String(error) });
  }
}

function doGet(e) {
  const sh = getSheet_();
  const action = e.parameter.action || "list";

  if (action === "delete") {
    const id = e.parameter.id;
    for (let row = sh.getLastRow(); row >= 2; row -= 1) {
      if (String(sh.getRange(row, 1).getValue()) === String(id)) {
        sh.deleteRow(row);
        break;
      }
    }
    return json_({ ok: true });
  }

  if (action === "clear") {
    const last = sh.getLastRow();
    if (last > 1) sh.deleteRows(2, last - 1);
    return json_({ ok: true });
  }

  const rows = sh.getDataRange().getValues().slice(1)
    .filter(function (row) { return row[0]; })
    .map(function (row) {
      return {
        id: String(row[0]),
        finishedAt: iso_(row[1]),
        group: String(row[2]),
        student: String(row[3]),
        score: Number(row[4]),
        total: Number(row[5]),
        percent: Number(row[6]),
        durationSec: Number(row[7]),
        answers: JSON.parse(row[8] || "[]"),
        section: String(row[9] || "all"),
        sectionTitle: String(row[10] || "Все разделы")
      };
    });

  return json_(rows);
}
