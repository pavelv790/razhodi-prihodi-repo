import ExcelJS from "exceljs";
import * as XLSX from "xlsx";
import { assignOrderedIds } from "../hooks/useTransactions";
import { isValidDate } from "./formatters";
import { getFirstMonth, formatFirstMonth } from "./historyNote";
import { buildMonthSums, rollingAverage } from "./monthSums";

const COLOR = {
  titleBg:  "FFFF00",
  monthBg:  "D7E4BD",
  sumColBg: "8EACDC",
  expRowBg: "FCD5B5",
  incRowBg: "F8CDAC",
  sumNBg:   "DEEBF6",
  totalBg:  "DEE7E5",
  white:    "FFFFFF",
};

const border = {
  top:    { style: "thin" },
  bottom: { style: "thin" },
  left:   { style: "thin" },
  right:  { style: "thin" },
};

const applyCell = (cell, value, bgColor, opts = {}) => {
  cell.value = value ?? "";
  cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF" + bgColor } };
  cell.font = { name: "Calibri", size: opts.sz ?? 11, bold: opts.bold ?? false };
  cell.alignment = { horizontal: opts.align ?? "left", vertical: "middle" };
  cell.border = border;
  if (typeof value === "number") {
    cell.numFmt = "0.00";
  }
};

// result е кешираният резултат — без него мобилни прегледачи и прегледът в имейл/облак показват празна клетка;
// Excel и LibreOffice пак преизчисляват формулата при отваряне (одит 2026-10, 5-21)
const applyFormulaCell = (cell, formula, bgColor, result) => {
  cell.value = { formula, result };
  cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF" + bgColor } };
  cell.font = { name: "Calibri", size: 11, bold: false };
  cell.alignment = { horizontal: "right", vertical: "middle" };
  cell.border = border;
  cell.numFmt = "0.00";
};

const colLetter = (i) => {
  let s = "";
  i++;
  while (i > 0) {
    s = String.fromCharCode(((i - 1) % 26) + 65) + s;
    i = Math.floor((i - 1) / 26);
  }
  return s;
};

const sanitizeFileName = (name) => (name || "").replace(/[\/\\:*?"<>|]/g, "-");

const saveWorkbook = async (workbook, filename) => {
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  // Връзката е в страницата по време на клика (по-старите браузъри иначе не я свалят), а файлът се
  // освобождава след минута — Safari на iPhone започва свалянето по-късно (одит 2026-10, 5-19)
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};

// Изпълнява task след 50 мс (да се покаже „Генериране…“); грешката му отхвърля промиса — иначе
// извикващият чака вечно (одит 2026-10, 5-5, 6-11)
const runAsync = (task) => new Promise((resolve, reject) => setTimeout(() => task().then(resolve, reject), 50));

export const exportToExcel = (
  transactions,
  expenseCategories,
  incomeCategories,
  isFiltered = false,
  filterCategories = [],
  profileName = ""
) => runAsync(async () => {
  const MONTH_NAMES = [
    "януари","февруари","март","април","май","юни",
    "юли","август","септември","октомври","ноември","декември",
  ];

  // Едно обхождане на транзакциите, после готови суми за всяка клетка (одит 2026-10, 5-20)
  const sums = buildMonthSums(transactions);
  const getAmount = (year, month, type, category) => sums.category(type, category, year, month);

  // Категории, които има в подадените транзакции, но ги няма в списъка на профила (копирани от друг
  // профил, остатък от старо преименуване) — иначе отпадат от годишните листове, ОБЩО и БАЛАНС (одит 2026-10, 5-6)
  const withTransactionCategories = (listed, type) => [
    ...listed,
    ...[...new Set(transactions.filter((t) => t.type === type).map((t) => t.category))]
      .filter((c) => !listed.includes(c))
      .sort((a, b) => a.localeCompare(b, "bg")),
  ];

  const activeExpCats = withTransactionCategories(
    isFiltered && filterCategories.length > 0
      ? expenseCategories.filter((c) => filterCategories.includes(c + "::expense"))
      : expenseCategories,
    "expense",
  );
  const activeIncCats = withTransactionCategories(
    isFiltered && filterCategories.length > 0
      ? incomeCategories.filter((c) => filterCategories.includes(c + "::income"))
      : incomeCategories,
    "income",
  );

  const workbook = new ExcelJS.Workbook();

  const years = [...new Set(
    transactions.map((t) => Number(t.date.split("/")[2]))
  )].sort((a, b) => b - a);

  years.forEach((year) => {
    const ws = workbook.addWorksheet(String(year));
    let r = 1;

    const titleRow = (label) => {
      applyCell(ws.getCell("A" + r), label, COLOR.titleBg, { bold: true, sz: 16 });
      MONTH_NAMES.forEach((m, i) => {
        applyCell(ws.getCell(colLetter(i + 1) + r), m, COLOR.monthBg, { bold: true, align: "center" });
      });
      applyCell(ws.getCell(colLetter(13) + r), "СУМА", COLOR.sumColBg, { bold: true, align: "center" });
      r++;
    };

    // Сумите на формулите се смятат тук, в реда на клетките (като SUM в Excel), и отиват като кеширан резултат (5-21)
    const expMonthTotals = new Array(12).fill(0);
    const incMonthTotals = new Array(12).fill(0);

    const catRow = (cat, type, monthTotals) => {
      const bg = type === "expense" ? COLOR.expRowBg : COLOR.incRowBg;
      applyCell(ws.getCell("A" + r), cat, bg);
      let rowSum = 0;
      for (let m = 1; m <= 12; m++) {
        const amt = getAmount(year, m, type, cat) || 0;
        applyCell(ws.getCell(colLetter(m) + r), amt, COLOR.white, { align: "right" });
        rowSum += amt;
        monthTotals[m - 1] += amt;
      }
      applyFormulaCell(ws.getCell(colLetter(13) + r), "SUM(B" + r + ":M" + r + ")", COLOR.sumNBg, rowSum);
      r++;
    };

    const totalRow = (startR, endR, monthTotals) => {
      applyCell(ws.getCell("A" + r), "ОБЩО ЗА МЕСЕЦА", COLOR.totalBg);
      let grand = 0;
      for (let m = 1; m <= 12; m++) {
        const cl = colLetter(m);
        const formula = startR <= endR ? "SUM(" + cl + startR + ":" + cl + endR + ")" : "0";
        applyFormulaCell(ws.getCell(cl + r), formula, COLOR.totalBg, monthTotals[m - 1]);
        grand += monthTotals[m - 1];
      }
      applyFormulaCell(ws.getCell(colLetter(13) + r), "SUM(B" + r + ":M" + r + ")", COLOR.totalBg, grand);
      r++;
    };

    titleRow("РАЗХОДИ");
    const expStart = r;
    activeExpCats.forEach((cat) => catRow(cat, "expense", expMonthTotals));
    const expEnd = r - 1;
    totalRow(expStart, expEnd, expMonthTotals);

    r++;

    titleRow("ПРИХОДИ");
    const incStart = r;
    activeIncCats.forEach((cat) => catRow(cat, "income", incMonthTotals));
    const incEnd = r - 1;
    totalRow(incStart, incEnd, incMonthTotals);

    r++;

    const balanceHeaderRow = r;
    applyCell(ws.getCell("A" + r), "БАЛАНС", COLOR.titleBg, { bold: true, sz: 16 });
    MONTH_NAMES.forEach((m, i) => {
      applyCell(ws.getCell(colLetter(i + 1) + r), m, COLOR.monthBg, { bold: true, align: "center" });
    });
    applyCell(ws.getCell(colLetter(13) + r), "СУМА", COLOR.sumColBg, { bold: true, align: "center" });
    r++;

    applyCell(ws.getCell("A" + r), "", COLOR.titleBg);
    let balanceSum = 0;
    for (let m = 1; m <= 12; m++) {
      // Същите суми като в редовете „ОБЩО ЗА МЕСЕЦА“ — същото число, без ново обхождане на категориите
      const bal = incMonthTotals[m - 1] - expMonthTotals[m - 1];
      balanceSum += bal;
      const cl = colLetter(m);
      const balCell = ws.getCell(cl + r);
      balCell.value = { formula: cl + (incEnd + 1) + "-" + cl + (expEnd + 1), result: bal };
      balCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF" + (bal >= 0 ? "C6EFCE" : "FFC7CE") } };
      balCell.font = { name: "Calibri", size: 11, bold: false };
      balCell.alignment = { horizontal: "right", vertical: "middle" };
      balCell.border = border;
      balCell.numFmt = "0.00";
    }
    applyFormulaCell(ws.getCell(colLetter(13) + r), "SUM(B" + r + ":M" + r + ")", COLOR.sumNBg, balanceSum);
    r++;

    ws.mergeCells("A" + balanceHeaderRow + ":A" + (balanceHeaderRow + 1));

    const allCats = [...activeExpCats, ...activeIncCats, "ОБЩО ЗА МЕСЕЦА"];
    const maxLen = allCats.reduce((m, c) => Math.max(m, c.length), 0);
    ws.getColumn(1).width = Math.max(maxLen + 2, 20);
    MONTH_NAMES.forEach((m, i) => {
      ws.getColumn(i + 2).width = Math.max(m.length + 3, 10);
    });
    ws.getColumn(14).width = 14;
  });

  const wsH = workbook.addWorksheet("История на транзакциите");
  ["Категория", "Сума", "Дата", "Описание"].forEach((h, i) => {
    applyCell(wsH.getCell(colLetter(i) + "1"), h, COLOR.monthBg, { bold: true, align: "center" });
  });

  const sorted = [...transactions].sort((a, b) => {
    const [da, ma, ya] = a.date.split("/").map(Number);
    const [db, mb, yb] = b.date.split("/").map(Number);
    return new Date(yb, mb - 1, db) - new Date(ya, ma - 1, da);
  });

  let maxCatLen = 10, maxDescLen = 10;
  sorted.forEach((t, idx) => {
    const rr = idx + 2;
    const amt = t.type === "expense" ? -Number(t.amount) : Number(t.amount);
    applyCell(wsH.getCell("A" + rr), t.category, COLOR.white);
    applyCell(wsH.getCell("B" + rr), amt, COLOR.white, { align: "right" });
    applyCell(wsH.getCell("C" + rr), t.date, COLOR.white, { align: "center" });
    applyCell(wsH.getCell("D" + rr), t.description || "", COLOR.white);
    if (t.category.length > maxCatLen) maxCatLen = t.category.length;
    if ((t.description || "").length > maxDescLen) maxDescLen = (t.description || "").length;
  });

  wsH.getColumn(1).width = maxCatLen + 2;
  wsH.getColumn(2).width = 12;
  wsH.getColumn(3).width = 12;
  wsH.getColumn(4).width = maxDescLen + 2;

  const today = new Date();
  const d = String(today.getDate()).padStart(2, "0");
  const m = String(today.getMonth() + 1).padStart(2, "0");
  const y = today.getFullYear();
  const profileSuffix = profileName ? `_${sanitizeFileName(profileName)}` : "";
  await saveWorkbook(workbook, "Разходи-Приходи" + profileSuffix + "_" + d + "." + m + "." + y + ".xlsx");
});

// Дата от клетка → "ДД/ММ/ГГГГ" или null. Приема Excel дата (число), ДД/ММ/ГГГГ, ДД.ММ.ГГГГ, ДД-ММ-ГГГГ
// (денят и месецът — с 1 или 2 цифри; денят винаги е първи) и ГГГГ-ММ-ДД; датата трябва да съществува
// (одит 2026-10, 5-2). Excel датата се смята в UTC — без местните отмествания от 1899 г. (5-18)
const parseImportDate = (value) => {
  let day, month, year;
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 1) return null;
    const jsDate = new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86400000);
    [day, month, year] = [jsDate.getUTCDate(), jsDate.getUTCMonth() + 1, jsDate.getUTCFullYear()];
  } else {
    const text = String(value ?? "").trim();
    const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    const dayFirst = text.match(/^(\d{1,2})([./-])(\d{1,2})\2(\d{4})$/);
    if (iso) [, year, month, day] = iso;
    else if (dayFirst) [, day, , month, year] = dayFirst;
    else return null;
  }
  const date = `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}/${year}`;
  return isValidDate(date) ? date : null;
};

// Сума от клетка: число или текст с точка/запетая за десетичен знак и интервали между хилядите
// („-1 234,56“). Всичко друго („12 лв“) → NaN (одит 2026-10, 5-3)
const parseImportAmount = (value) => {
  if (typeof value === "number") return Number.isFinite(value) ? value : NaN;
  const text = String(value ?? "").replace(/[\s\u00A0\u202F]/g, "");
  if (!/^[-+]?\d+([.,]\d+)?$/.test(text)) return NaN;
  return Number(text.replace(",", "."));
};

const shortCellText = (value) => {
  const text = String(value).trim();
  return text.length > 30 ? text.slice(0, 30) + "…" : text;
};

// Връща { transactions, invalidRows: [{ row, reasons }] } — при невалидни редове нищо не се зарежда
export const importFromExcel = (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: "array" });
        const historySheetName = workbook.SheetNames.find((name) => name.includes("История"));
        if (!historySheetName) {
          reject(new Error("Файлът не съдържа лист 'История на транзакциите'."));
          return;
        }
        const worksheet = workbook.Sheets[historySheetName];
        const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, blankrows: true });
        // Първият ред трябва да е заглавният — иначе първата транзакция би отпаднала мълчаливо (одит 2026-10, 5-3)
        const header = (rows[0] || []).slice(0, 3).map((c) => String(c ?? "").trim().toLowerCase());
        if (header.join("|") !== "категория|сума|дата") {
          reject(new Error("Първият ред на листа „История на транзакциите“ трябва да е заглавният: Категория | Сума | Дата | Описание. Изберете файл, експортиран от приложението."));
          return;
        }
        // Номерът на реда, както се вижда в Excel (листът може да не започва от ред 1)
        const firstRow = worksheet["!ref"] ? XLSX.utils.decode_range(worksheet["!ref"]).s.r + 1 : 1;
        const transactions = [];
        // Всеки ред се проверява; при невалиден ред импортът не се допуска (одит 2026-10, 5-2, 5-3)
        const invalidRows = [];
        rows.forEach((row, index) => {
          if (index === 0) return;
          const isEmpty = (v) => v === undefined || v === null || String(v).trim() === "";
          if (!row || row.slice(0, 4).every(isEmpty)) return;
          const category = String(row[0] ?? "").trim();
          const amount = parseImportAmount(row[1]);
          const date = parseImportDate(row[2]);
          const description = String(row[3] ?? "").trim();
          const reasons = [];
          if (!category) reasons.push("липсва категория");
          if (isEmpty(row[1])) reasons.push("липсва сума");
          else if (isNaN(amount)) reasons.push(`сумата „${shortCellText(row[1])}“ не е число`);
          else if (amount === 0) reasons.push("сумата е 0");
          if (isEmpty(row[2])) reasons.push("липсва дата");
          else if (!date) reasons.push(`невалидна дата „${shortCellText(row[2])}“`);
          if (reasons.length > 0) {
            invalidRows.push({ row: firstRow + index, reasons });
            return;
          }
          transactions.push({
            type: amount < 0 ? "expense" : "income",
            category, date, description,
            amount: Math.abs(amount),
          });
        });
        // Редът на листа (както е изнесен — най-новото отгоре) се пази и при равна дата (одит 2026-10, 2А-16)
        resolve({ transactions: assignOrderedIds(transactions), invalidRows });
      } catch (err) {
        reject(new Error("Грешка при четене на файла: " + err.message));
      }
    };
    reader.onerror = () => reject(new Error("Грешка при отваряне на файла"));
    reader.readAsArrayBuffer(file);
  });
};

export const findDuplicates = (existing, incoming) => {
  const duplicates = [];
  const unique = [];
  incoming.forEach((newT) => {
    const isDuplicate = existing.some(
      (existT) =>
        existT.type === newT.type &&
        existT.category === newT.category &&
        existT.date === newT.date &&
        existT.description === newT.description &&
        Number(existT.amount) === Number(newT.amount)
    );
    if (isDuplicate) duplicates.push(newT);
    else unique.push(newT);
  });
  return { duplicates, unique };
};

export const exportMonthlyStatsToExcel = (transactions, rollingMonths = 12, profileName = "") => runAsync(async () => {
  const monthNames = [
    "Януари","Февруари","Март","Април","Май","Юни",
    "Юли","Август","Септември","Октомври","Ноември","Декември",
  ];
  const now = new Date();
  const lastCompletedYear  = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
  const lastCompletedMonth = now.getMonth() === 0 ? 12 : now.getMonth();

  // Едно обхождане на транзакциите, после готови суми за всяка клетка (одит 2026-10, 5-20)
  const sums = buildMonthSums(transactions);
  const getRollingAverage = (category, type, targetYear, targetMonth) =>
    rollingAverage(sums, type, category, targetYear, targetMonth, rollingMonths);
  const getTotalRollingAverage = (type, targetYear, targetMonth) =>
    rollingAverage(sums, type, null, targetYear, targetMonth, rollingMonths);

  const years = [...new Set(transactions.map((t) => Number(t.date.split("/")[2])))].sort((a, b) => b - a);
  const firstMonth = getFirstMonth(transactions);

  const workbook = new ExcelJS.Workbook();

  years.forEach((year) => {
    const months = [];
    for (let m = 1; m <= 12; m++) {
      if (year < lastCompletedYear || (year === lastCompletedYear && m <= lastCompletedMonth))
        months.push(m);
    }
    if (months.length === 0) return;

    const ws = workbook.addWorksheet(String(year));
    let r = 1;

    // Редовете са категориите с транзакция в прозореца на някой от показаните месеци, не само през годината —
    // иначе категория от предходна година влиза в средната и в „БАЛАНС“, но няма ред и „ОБЩО“ не я включва (одит 2026-10, 5-7)
    const windowKeys = new Set();
    months.forEach((m) => {
      for (let i = 0; i < rollingMonths; i++) {
        let mo = m - i, yr = year;
        while (mo <= 0) { mo += 12; yr--; }
        windowKeys.add(`${yr}-${mo}`);
      }
    });

    ["expense", "income"].forEach((type) => {
      const label = type === "expense" ? "РАЗХОДИ" : "ПРИХОДИ";
      const rowBg = type === "expense" ? COLOR.expRowBg : COLOR.incRowBg;

      const cats = [...new Set(
        transactions
          .filter((t) => {
            if (t.type !== type) return false;
            const [, tm, ty] = t.date.split("/").map(Number);
            return windowKeys.has(`${ty}-${tm}`);
          })
          .map((t) => t.category)
      )].sort((a, b) => a.localeCompare(b, "bg", { sensitivity: "base" }));

      applyCell(ws.getCell("A" + r), label, COLOR.titleBg, { bold: true, sz: 16 });
      months.forEach((m, i) => {
        applyCell(ws.getCell(colLetter(i + 1) + r), monthNames[m - 1], COLOR.monthBg, { bold: true, align: "center" });
      });
      applyCell(ws.getCell(colLetter(months.length + 1) + r), "СУМА", COLOR.sumColBg, { bold: true, align: "center" });
      r++;
      const catsStartR = r;
      // Сумите на формулите се смятат тук, в реда на клетките, и отиват като кеширан резултат (одит 2026-10, 5-21)
      const monthTotals = new Array(months.length).fill(0);

      cats.forEach((cat) => {
        applyCell(ws.getCell("A" + r), cat, rowBg);
        let rowSum = 0;
        months.forEach((m, i) => {
          const avg = getRollingAverage(cat, type, year, m);
          const shown = avg > 0 ? Math.round(avg * 100) / 100 : 0;
          applyCell(ws.getCell(colLetter(i + 1) + r), shown, COLOR.white, { align: "right" });
          rowSum += shown;
          monthTotals[i] += shown;
        });
        applyFormulaCell(ws.getCell(colLetter(months.length + 1) + r), "SUM(B" + r + ":" + colLetter(months.length) + r + ")", COLOR.sumNBg, rowSum);
        r++;
      });

      applyCell(ws.getCell("A" + r), "ОБЩО", COLOR.totalBg, { bold: true });
      let grand = 0;
      months.forEach((m, i) => {
        const cl = colLetter(i + 1);
        applyFormulaCell(ws.getCell(cl + r), "SUM(" + cl + catsStartR + ":" + cl + (r - 1) + ")", COLOR.totalBg, monthTotals[i]);
        grand += monthTotals[i];
      });
      applyFormulaCell(ws.getCell(colLetter(months.length + 1) + r), "SUM(B" + r + ":" + colLetter(months.length) + r + ")", COLOR.totalBg, grand);
      r++;
      r++;
    });

    r++;
    const balanceHeaderRow = r;
    applyCell(ws.getCell("A" + r), "БАЛАНС", COLOR.titleBg, { bold: true, sz: 16 });
    months.forEach((m, i) => {
      applyCell(ws.getCell(colLetter(i + 1) + r), monthNames[m - 1], COLOR.monthBg, { bold: true, align: "center" });
    });
    applyCell(ws.getCell(colLetter(months.length + 1) + r), "СУМА", COLOR.sumColBg, { bold: true, align: "center" });
    r++;

    applyCell(ws.getCell("A" + r), "", COLOR.titleBg);
    let balanceSum = 0;
    months.forEach((m, i) => {
      const incAvg = getTotalRollingAverage("income", year, m);
      const expAvg = getTotalRollingAverage("expense", year, m);
      const balance = Math.round((incAvg - expAvg) * 100) / 100;
      applyCell(ws.getCell(colLetter(i + 1) + r), balance, balance >= 0 ? "C6EFCE" : "FFC7CE", { align: "right" });
      balanceSum += balance;
    });
    applyFormulaCell(ws.getCell(colLetter(months.length + 1) + r), "SUM(B" + r + ":" + colLetter(months.length) + r + ")", COLOR.sumNBg, balanceSum);
    r++;

    ws.mergeCells("A" + balanceHeaderRow + ":A" + (balanceHeaderRow + 1));

    // Бележка, когато периодът на някой показан месец започва преди първата транзакция — средната се дели на целия период
    // и е по-ниска от реалната месечна сума (одит 2026-10, 5-10)
    if (firstMonth) {
      const firstIdx = firstMonth.year * 12 + firstMonth.month;
      const hasGap = months.some((m) => {
        const endIdx = year * 12 + m;
        return endIdx >= firstIdx && endIdx - rollingMonths + 1 < firstIdx;
      });
      if (hasGap) {
        r++;
        const noteCell = ws.getCell("A" + r);
        noteCell.value = `Бележка: данните започват от ${formatFirstMonth(firstMonth)}. За месеците, чийто период за осредняване (${rollingMonths} мес.) започва преди тази дата, сумата се дели на ${rollingMonths} и средната е по-ниска от реалната месечна сума.`;
        noteCell.font = { name: "Calibri", size: 10, italic: true };
        noteCell.alignment = { horizontal: "left", vertical: "middle" };
      }
    }

    const allCats = [...new Set(transactions.map((t) => t.category)), "ОБЩО"];
    const maxLen = allCats.reduce((m, c) => Math.max(m, c.length), 0);
    ws.getColumn(1).width = Math.max(maxLen + 2, 20);
    months.forEach((m, i) => {
      ws.getColumn(i + 2).width = Math.max(monthNames[m - 1].length + 3, 10);
    });
    ws.getColumn(months.length + 2).width = 14;
  });

  // Без нито един лист (напр. през януари, когато данните са само от текущата година) работната книга е
  // повредена за Excel — не се сваля, а потребителят получава обяснение (одит 2026-10, 5-22)
  if (workbook.worksheets.length === 0) {
    throw Object.assign(
      new Error("Няма завършени месеци за експорт — статистиката се смята само за вече завършени месеци (текущият не се включва)."),
      { noCompletedMonths: true },
    );
  }

  const today = new Date();
  const d = String(today.getDate()).padStart(2, "0");
  const m = String(today.getMonth() + 1).padStart(2, "0");
  const y = today.getFullYear();
  const profileSuffix = profileName ? `_${sanitizeFileName(profileName)}` : "";
  await saveWorkbook(workbook, "Месечна_Статистика" + profileSuffix + "_" + d + "." + m + "." + y + ".xlsx");
});