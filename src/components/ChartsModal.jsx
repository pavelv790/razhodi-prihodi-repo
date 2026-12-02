import { useState, useEffect, useMemo, useRef } from "react";
import Modal from "./Modal";
import { X } from "lucide-react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ReferenceLine,
  PieChart, Pie, Cell, Tooltip as ReTooltip
} from "recharts";
import { formatAmount } from "../utils/formatters";
import { getFirstMonth, formatFirstMonth } from "../utils/historyNote";

const COLORS = [
  "#ef4444","#3b82f6","#f59e0b","#10b981","#8b5cf6",
  "#ec4899","#14b8a6","#f97316","#6366f1","#84cc16",
  "#06b6d4","#e11d48","#7c3aed","#059669","#d97706",
];

// Линиите на приходите по категории са в зелено-синя палитра (започва със зелено, като „Приходи“ в „Общо“) —
// червеното е цветът на разходите (одит 2026-10, 5-12в)
const INCOME_COLORS = [
  "#10b981","#3b82f6","#14b8a6","#84cc16","#06b6d4",
  "#6366f1","#059669","#8b5cf6","#0ea5e9","#65a30d",
  "#0d9488","#2563eb","#7c3aed","#22c55e","#0891b2",
];

// Цвят на линия: фиксиран за „Приходи/Разходи/Баланс“, иначе по номер от палитрата на избрания тип
// (categoryType е null извън режимите по категории)
const getLineColor = (key, index, categoryType) => {
  if (key === "Приходи" || key === "Приходи (avg)") return "#10b981";
  if (key === "Разходи" || key === "Разходи (avg)") return "#ef4444";
  if (key === "Баланс" || key === "Баланс (avg)") return "#3b82f6";
  const palette = categoryType === "income" ? INCOME_COLORS : COLORS;
  return palette[index % palette.length];
};

const getMonthKey = (dateStr) => {
  const [, m, y] = dateStr.split("/");
  return `${String(m).padStart(2, "0")}/${y}`;
};

const sortMonthKeys = (keys) =>
  [...keys].sort((a, b) => {
    const [ma, ya] = a.split("/").map(Number);
    const [mb, yb] = b.split("/").map(Number);
    return new Date(ya, ma - 1) - new Date(yb, mb - 1);
  });

// Подредени ключове „ММ/ГГГГ“ → същият списък без дупки между първия и последния месец
const fillMonthRange = (sortedKeys) => {
  if (sortedKeys.length < 2) return sortedKeys;
  const [firstM, firstY] = sortedKeys[0].split("/").map(Number);
  const [lastM, lastY] = sortedKeys[sortedKeys.length - 1].split("/").map(Number);
  const result = [];
  for (let y = firstY, m = firstM; y < lastY || (y === lastY && m <= lastM); ) {
    result.push(`${String(m).padStart(2, "0")}/${y}`);
    if (++m > 12) { m = 1; y++; }
  }
  return result;
};

// Режимите по категории: най-много толкова отделни линии, останалите се събират (одит 2026-10, 5-12)
const MAX_CATEGORY_LINES = 10;
// Над толкова точки (месеци × линии) линиите се рисуват без кръгчета
const MAX_LINE_DOTS = 300;

// Ключове „категория::тип“ → линии. До MAX_CATEGORY_LINES категории — по една линия за всяка; при повече —
// най-големите по обща сума поотделно, а останалите в една линия за тип „Останалите N категории (разход)“.
// Името на събраната линия няма „::“, затова не може да съвпадне с истинска категория (одит 2026-10, 5-12)
const buildCategorySeries = (transactions, catKeys) => {
  if (catKeys.length <= MAX_CATEGORY_LINES) {
    return { series: catKeys.map((ck) => ({ key: ck, cats: [ck] })), restCount: 0 };
  }
  const totals = {};
  transactions.forEach((t) => {
    const ck = `${t.category}::${t.type}`;
    totals[ck] = (totals[ck] || 0) + Number(t.amount);
  });
  const sorted = [...catKeys].sort((a, b) => (totals[b] || 0) - (totals[a] || 0) || a.localeCompare(b, "bg"));
  const series = sorted.slice(0, MAX_CATEGORY_LINES).map((ck) => ({ key: ck, cats: [ck] }));
  const rest = sorted.slice(MAX_CATEGORY_LINES);
  let restCount = 0;
  [["expense", "разход"], ["income", "приход"]].forEach(([type, label]) => {
    const restOfType = rest.filter((ck) => ck.endsWith(`::${type}`));
    // Една-единствена останала категория от този тип се показва със собственото си име
    if (restOfType.length === 1) series.push({ key: restOfType[0], cats: restOfType });
    if (restOfType.length > 1) {
      series.push({ key: `Останалите ${restOfType.length} категории (${label})`, cats: restOfType });
      restCount += restOfType.length;
    }
  });
  return { series, restCount };
};

const buildChartData = (transactions, mode, rollingMonths, series = []) => {
  if (transactions.length === 0) return [];

  // Предварително групиране — един обход на всички транзакции
  const grouped = {};
  transactions.forEach((t) => {
    const [, tm, ty] = t.date.split("/").map(Number);
    const key = `${t.type}::${t.category}::${tm}::${ty}`;
    grouped[key] = (grouped[key] || 0) + Number(t.amount);
  });

  const getSum = (type, category, month, year) =>
    grouped[`${type}::${category}::${month}::${year}`] || 0;

  const getSumAllCats = (type, month, year) => {
    let total = 0;
    const prefix = `${type}::`;
    for (const key in grouped) {
      if (!key.startsWith(prefix)) continue;
      const parts = key.split("::");
      if (Number(parts[2]) === month && Number(parts[3]) === year) {
        total += grouped[key];
      }
    }
    return total;
  };

  const now = new Date();
  const currentMonthKey = `${String(now.getMonth() + 1).padStart(2, "0")}/${now.getFullYear()}`;
  // Всички месеци от най-стария до най-новия; празните са със стойност 0 (одит 2026-10, 5-9)
  const allMonthKeys = fillMonthRange(sortMonthKeys([...new Set(transactions.map((t) => getMonthKey(t.date)))]));
  const months = (mode === "rolling" || mode === "rolling-categories")
    ? allMonthKeys.filter((mk) => mk !== currentMonthKey)
    : allMonthKeys;

  if (mode === "overall") {
    return months.map((mk) => {
      const [m, y] = mk.split("/").map(Number);
      const income = getSumAllCats("income", m, y);
      const expense = getSumAllCats("expense", m, y);
      return {
        month: mk,
        "Приходи": Math.round(income * 100) / 100,
        "Разходи": Math.round(expense * 100) / 100,
        "Баланс": Math.round((income - expense) * 100) / 100,
      };
    });
  }

  if (mode === "rolling") {
    return months.map((mk) => {
      const [m, y] = mk.split("/").map(Number);
      const getAvg = (type) => {
        let total = 0;
        for (let i = 0; i < rollingMonths; i++) {
          let mo = m - i, yr = y;
          while (mo <= 0) { mo += 12; yr--; }
          total += getSumAllCats(type, mo, yr);
        }
        return Math.round((total / rollingMonths) * 100) / 100;
      };
      const inc = getAvg("income");
      const exp = getAvg("expense");
      return {
        month: mk,
        "Приходи (avg)": inc,
        "Разходи (avg)": exp,
        "Баланс (avg)": Math.round((inc - exp) * 100) / 100,
      };
    });
  }

  // Сума на една линия (една категория или събраните „Останалите…“) за месец
  const getSeriesSum = (cats, month, year) =>
    cats.reduce((total, ck) => {
      const [cat, type] = ck.split("::");
      return total + getSum(type, cat, month, year);
    }, 0);

  if (mode === "rolling-categories") {
    return months.map((mk) => {
      const [m, y] = mk.split("/").map(Number);
      const point = { month: mk };
      series.forEach(({ key, cats }) => {
        let total = 0;
        for (let i = 0; i < rollingMonths; i++) {
          let mo = m - i, yr = y;
          while (mo <= 0) { mo += 12; yr--; }
          total += getSeriesSum(cats, mo, yr);
        }
        point[key] = Math.round((total / rollingMonths) * 100) / 100;
      });
      return point;
    });
  }

  // categories mode
  return months.map((mk) => {
    const [m, y] = mk.split("/").map(Number);
    const point = { month: mk };
    series.forEach(({ key, cats }) => {
      point[key] = Math.round(getSeriesSum(cats, m, y) * 100) / 100;
    });
    return point;
  });
};

const PIE_OTHERS = "Други";
const PIE_THRESHOLD_MAX = 50;

// Записаният праг се свежда до 0–50 (стара стойност над 50 от преди проверката — одит 2026-10, 5-11)
const readSavedPieThreshold = () => {
  const saved = parseFloat(localStorage.getItem("pie_threshold"));
  if (isNaN(saved) || saved < 0) return 3;
  return Math.min(saved, PIE_THRESHOLD_MAX);
};

const buildPieData = (transactions, type, threshold) => {
  const filtered = transactions.filter((t) => t.type === type);
  const total = filtered.reduce((s, t) => s + Number(t.amount), 0);
  if (total === 0) return [];

  const byCategory = {};
  filtered.forEach((t) => {
    byCategory[t.category] = (byCategory[t.category] || 0) + Number(t.amount);
  });

  const entries = Object.entries(byCategory).map(([name, value]) => ({
    name,
    value: Math.round(value * 100) / 100,
    percent: total > 0 ? (value / total) * 100 : 0,
  }));

  const thresholdPct = threshold || 0;
  // Истинска категория „Други“ влиза в общата питка „Други“ — иначе в диаграмата и легендата има два реда
  // с едно име (одит 2026-10, 5-11)
  const isOthers = (e) => e.percent < thresholdPct || e.name === PIE_OTHERS;
  const main = entries.filter((e) => !isOthers(e));
  const others = entries.filter(isOthers);

  if (others.length > 0) {
    const othersSum = others.reduce((s, e) => s + e.value, 0);
    main.push({
      name: PIE_OTHERS,
      value: Math.round(othersSum * 100) / 100,
      percent: (othersSum / total) * 100,
    });
  }

  return main.sort((a, b) => b.value - a.value);
};

const PIE_COLORS = [
  "#ef4444","#3b82f6","#f59e0b","#10b981","#8b5cf6",
  "#ec4899","#14b8a6","#f97316","#6366f1","#84cc16",
  "#06b6d4","#e11d48","#7c3aed","#059669","#d97706",
  "#64748b","#a855f7","#0ea5e9","#f43f5e","#22c55e",
];

const CustomPieTooltip = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const d = payload[0].payload;
  return (
    <div className="bg-white border border-gray-200 rounded-xl shadow-lg px-3 py-2 text-xs">
      <p className="font-semibold text-gray-700 mb-1">{d.name}</p>
      <p className="text-gray-600">{formatAmount(d.value)} EUR</p>
      <p className="text-gray-500">{d.percent.toFixed(1)}%</p>
    </div>
  );
};

const renderCustomLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent, value, payload }) => {
  if (percent < 0.04) return null;
  const RADIAN = Math.PI / 180;
  const r = innerRadius + (outerRadius - innerRadius) * 0.6;
  const x = cx + r * Math.cos(-midAngle * RADIAN);
  const y = cy + r * Math.sin(-midAngle * RADIAN);
  return (
    <text x={x} y={y} fill="white" textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight="600">
      {payload.percent.toFixed(1)}%
    </text>
  );
};


const ChartsModal = ({
  transactions,
  filteredTransactions,
  isFiltered,
  activeFilters,
  onClose,
  rollingMonths = 12,
}) => {
  const [viewMode, setViewMode] = useState("overall");
  const [rollingSubMode, setRollingSubMode] = useState("overall");
  const [isCalculating, setIsCalculating] = useState(false);
  const [activePieIndex, setActivePieIndex] = useState(null);
  const [pieType, setPieType] = useState("expense");
  // Режимите „По категории“ показват един тип наведнъж — приходите и разходите са на различни скали
  // (одит 2026-10, 5-12б)
  const [categoryType, setCategoryType] = useState("expense");
  const [pieThreshold, setPieThreshold] = useState(readSavedPieThreshold);
  const [tooltipData, setTooltipData] = useState(null);
  const tooltipTimeoutRef = useRef(null);
  const [pieThresholdInput, setPieThresholdInput] = useState(() => String(readSavedPieThreshold()));
  const pieThresholdValue = parseFloat(pieThresholdInput);
  const pieThresholdInvalid = pieThresholdInput !== "" &&
    (isNaN(pieThresholdValue) || pieThresholdValue < 0 || pieThresholdValue > PIE_THRESHOLD_MAX);

  const data = isFiltered ? filteredTransactions : transactions;
  
  const [chartData, setChartData] = useState(null);
  // Колко категории са събрани в линиите „Останалите…“ (0 — всички са с отделна линия)
  const [hiddenCategoryCount, setHiddenCategoryCount] = useState(0);

  // „Изчисляване…“ се вдига само при реална смяна на режима: ефектът по-долу сваля индикатора при промяна
  // на viewMode/rollingSubMode, а натискане на вече активния бутон не сменя нищо и индикаторът оставаше
  // завинаги (одит 2026-10, 5-1)
  const changeViewMode = (mode) => {
    if (mode === viewMode) return;
    setIsCalculating(true);
    setViewMode(mode);
  };
  const changeRollingSubMode = (mode) => {
    if (mode === rollingSubMode) return;
    setIsCalculating(true);
    setRollingSubMode(mode);
  };

useEffect(() => {
  setIsCalculating(true);
  const timer = setTimeout(() => {
    const effectiveMode = viewMode === "rolling" && rollingSubMode === "categories"
      ? "rolling-categories"
      : viewMode;
    const dataCats = [...new Set(data.map((t) => `${t.category}::${t.type}`))];
    const allCats = effectiveMode === "rolling-categories" && activeFilters?.categories?.length > 0
      ? activeFilters.categories
      : dataCats;
    const cats = allCats.filter((ck) => ck.endsWith(`::${categoryType}`));
    const { series, restCount } = (effectiveMode === "categories" || effectiveMode === "rolling-categories")
      ? buildCategorySeries(data, cats)
      : { series: [], restCount: 0 };
    const result = buildChartData(data, effectiveMode, rollingMonths, series);
    setChartData(result);
    setHiddenCategoryCount(restCount);
    setIsCalculating(false);
  }, 50);
  return () => clearTimeout(timer);
}, [data, viewMode, rollingMonths, rollingSubMode, activeFilters, categoryType]);

  const isCategoryMode = viewMode === "categories" || (viewMode === "rolling" && rollingSubMode === "categories");

  // Бележка за „Rolling avg“: първите точки са занижени — средната се дели на целия период, а той включва
  // месеци преди първата транзакция (одит 2026-10, 5-10б; същото като 5-10 в „Месечна статистика“)
  const historyGap = useMemo(() => {
    if (viewMode !== "rolling" || !chartData || chartData.length === 0 || rollingMonths < 2) return null;
    const first = getFirstMonth(data);
    if (!first) return null;
    const firstIdx = first.year * 12 + first.month;
    const affected = chartData.filter(({ month }) => {
      const [m, y] = month.split("/").map(Number);
      return y * 12 + m - (rollingMonths - 1) < firstIdx;
    }).length;
    return affected > 0 ? { affected, from: formatFirstMonth(first) } : null;
  }, [viewMode, chartData, data, rollingMonths]);

  const pieData = useMemo(
    () => buildPieData(data, pieType, pieThreshold),
    [data, pieType, pieThreshold]
  );
  const pieTotal = useMemo(
    () => data.filter((t) => t.type === pieType).reduce((s, t) => s + Number(t.amount), 0),
    [data, pieType]
  );

  
  const lineKeys = useMemo(() => {
    if (!chartData || chartData.length === 0) return [];
    return Object.keys(chartData[0]).filter((k) => k !== "month");
  }, [chartData]);

  return (
    <Modal onClose={onClose} className="bg-white rounded-2xl shadow-xl w-full max-w-4xl max-h-[90dvh] flex flex-col">

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 flex-shrink-0">
          <div>
            <h2 className="text-base font-semibold text-gray-700">Графики</h2>
            {isFiltered && (
              <p className="text-xs font-bold text-red-600 mt-0.5">⚠️ Показват се само филтрираните данни</p>
            )}
          </div>
          <button onClick={onClose} aria-label="Затвори" className="icon-btn p-1.5 rounded-lg hover:bg-gray-100 transition">
            <X className="w-4 h-4 text-gray-500" />
          </button>
        </div>

        {/* Режим */}
        <div className="px-5 pt-4 flex gap-2 flex-wrap flex-shrink-0 items-center">
          <button
            onClick={() => changeViewMode("overall")}
            className={`px-3 py-1.5 rounded-xl text-sm font-medium transition ${
              viewMode === "overall" ? "bg-blue-500 text-white" : "bg-blue-50 text-blue-500 hover:bg-blue-100"
            }`}
          >
            Общо
          </button>
          <button
            onClick={() => changeViewMode("rolling")}
            className={`px-3 py-1.5 rounded-xl text-sm font-medium transition ${
              viewMode === "rolling" ? "bg-emerald-500 text-white" : "bg-emerald-50 text-emerald-600 hover:bg-emerald-100"
            }`}
          >
            Rolling avg ({rollingMonths} мес.)
          </button>
          {viewMode === "rolling" && (
            <p className="text-xs text-red-500 self-center">
              Периодът се задава в Месечна статистика
            </p>
          )}
          <button
            onClick={() => changeViewMode("pie")}
            className={`px-3 py-1.5 rounded-xl text-sm font-medium transition ${
              viewMode === "pie" ? "bg-orange-500 text-white" : "bg-orange-50 text-orange-500 hover:bg-orange-100"
            }`}
          >
            Pie chart
          </button>
          <button
            onClick={() => changeViewMode("categories")}
            className={`px-3 py-1.5 rounded-xl text-sm font-medium transition ${
              viewMode === "categories" ? "bg-purple-500 text-white" : "bg-purple-50 text-purple-500 hover:bg-purple-100"
            }`}
          >
            По категории
          </button>
        </div>

        {viewMode === "rolling" && (
          <div className="px-5 pt-2 flex items-center gap-2 flex-shrink-0">
            <span className="text-xs text-gray-400 mr-1">↳ Покажи:</span>
            <button
              onClick={() => changeRollingSubMode("overall")}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                rollingSubMode === "overall"
                  ? "bg-emerald-600 text-white"
                  : "bg-white text-emerald-600 border border-emerald-200 hover:bg-emerald-50"
              }`}
            >
              Rolling avg Общо
            </button>
            <button
              onClick={() => changeRollingSubMode("categories")}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                rollingSubMode === "categories"
                  ? "bg-emerald-600 text-white"
                  : "bg-white text-emerald-600 border border-emerald-200 hover:bg-emerald-50"
              }`}
            >
              Rolling avg По категории
            </button>
          </div>
        )}

        {isCategoryMode && (
          <div className="px-5 pt-2 flex items-center gap-2 flex-shrink-0">
            <span className="text-xs text-gray-400 mr-1">↳ Тип:</span>
            <button
              onClick={() => setCategoryType("expense")}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition border ${
                categoryType === "expense"
                  ? "bg-red-500 text-white border-red-500"
                  : "bg-white text-red-400 border-red-200 hover:bg-red-50"
              }`}
            >
              Разходи
            </button>
            <button
              onClick={() => setCategoryType("income")}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition border ${
                categoryType === "income"
                  ? "bg-emerald-500 text-white border-emerald-500"
                  : "bg-white text-emerald-600 border-emerald-200 hover:bg-emerald-50"
              }`}
            >
              Приходи
            </button>
          </div>
        )}

        {/* Графика */}
        <div className="flex-1 overflow-auto px-5 py-4">
          {isCalculating ? (
            <p className="text-sm text-gray-400 text-center py-8 animate-pulse">⏳ Изчисляване...</p>
          ) : viewMode === "pie" ? (
            <div>
              {/* Контроли за pie */}
              <div className="flex flex-wrap items-center gap-3 mb-4">
                <div className="flex gap-2">
                  <button
                    onClick={() => { setPieType("expense"); setActivePieIndex(null); }}
                    className={`px-3 py-1.5 rounded-xl text-sm font-medium transition border ${
                      pieType === "expense"
                        ? "bg-red-500 text-white border-red-500"
                        : "bg-white text-red-400 border-red-200 hover:bg-red-50"
                    }`}
                  >
                    Разходи
                  </button>
                  <button
                    onClick={() => { setPieType("income"); setActivePieIndex(null); }}
                    className={`px-3 py-1.5 rounded-xl text-sm font-medium transition border ${
                      pieType === "income"
                        ? "bg-emerald-500 text-white border-emerald-500"
                        : "bg-white text-emerald-600 border-emerald-200 hover:bg-emerald-50"
                    }`}
                  >
                    Приходи
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-500">Групирай под</span>
                  <input
                    type="number"
                    min="0"
                    max={PIE_THRESHOLD_MAX}
                    value={pieThresholdInput}
                    onChange={(e) => {
                      setPieThresholdInput(e.target.value);
                      const v = parseFloat(e.target.value);
                      if (!isNaN(v) && v >= 0 && v <= PIE_THRESHOLD_MAX) {
                        setPieThreshold(v);
                        try { localStorage.setItem("pie_threshold", String(v)); } catch { /* няма място/недостъпно — прагът важи само сега */ }
                      }
                    }}
                    onBlur={() => setPieThresholdInput(String(pieThreshold))}
                    className={`w-14 text-center text-sm border rounded-lg px-2 py-1 focus:outline-none focus:ring-2 ${
                      pieThresholdInvalid
                        ? "border-red-400 bg-red-50 focus:ring-red-300"
                        : "border-gray-200 focus:ring-orange-300"
                    }`}
                  />
                  <span className="text-xs text-gray-500">% → "Други"</span>
                  {pieThresholdInvalid && (
                    <span className="text-xs text-red-500">Въведете число от 0 до {PIE_THRESHOLD_MAX}</span>
                  )}
                </div>
              </div>
              <p className="text-xs text-gray-400 mb-3">💡 Докосни категория от списъка за да я откроиш или плъзни върху сегмент от графиката за детайли</p>
              {pieData.length === 0 ? (
                <p className="text-sm text-gray-400 text-center py-8">Няма данни за показване</p>
              ) : (
                <div className="flex flex-col md:flex-row items-start gap-4">
                  <div className="w-full md:w-auto flex-shrink-0">
                    <PieChart width={280} height={280}>
                      <Pie
                        data={pieData}
                        cx={140}
                        cy={140}
                        dataKey="value"
                        labelLine={false}
                        label={renderCustomLabel}
                        isAnimationActive={false}
                        onMouseEnter={(_, index) => setActivePieIndex(index)}
                        onMouseLeave={() => setActivePieIndex(null)}
                        onClick={(_, index) => setActivePieIndex(index === activePieIndex ? null : index)}
                        onTouchEnd={(data, index) => {
                          if (index !== undefined) setActivePieIndex(index === activePieIndex ? null : index);
                        }}
                      >
                        {pieData.map((_, i) => {
                          const isActive = activePieIndex === i;
                          const hasActive = activePieIndex !== null;
                          return (
                            <Cell
                              key={i}
                              fill={PIE_COLORS[i % PIE_COLORS.length]}
                              opacity={hasActive && !isActive ? 0.4 : 1}
                              outerRadius={isActive ? 130 : 120}
                            />
                          );
                        })}
                      </Pie>
                      <ReTooltip content={<CustomPieTooltip />} />
                    </PieChart>
                  </div>
                  {/* Легенда */}
                  <div className="flex-1 overflow-auto max-h-64 md:max-h-72">
                    {pieData.map((entry, i) => (
                      <div
                        key={entry.name}
                        onClick={() => setActivePieIndex(i === activePieIndex ? null : i)}
                        className={`flex items-center gap-2 mb-1.5 px-2 py-1 rounded-lg cursor-pointer transition ${
                          activePieIndex === i ? "bg-gray-100" : "hover:bg-gray-50"
                        }`}
                      >
                        <div
                          className="w-3 h-3 rounded-full flex-shrink-0"
                          style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }}
                        />
                        <span className={`text-xs flex-1 ${activePieIndex === i ? "font-semibold text-gray-800" : "text-gray-700"}`}>{entry.name}</span>
                        <span className="text-xs text-gray-500 font-medium">{formatAmount(entry.value)} EUR</span>
                        <span className="text-xs text-gray-400 w-12 text-right">{entry.percent.toFixed(1)}%</span>
                      </div>
                    ))}
                    <div className="border-t border-gray-100 mt-2 pt-2 flex items-center gap-2">
                      <span className="text-xs font-semibold text-gray-600 flex-1">Общо</span>
                      <span className="text-xs font-semibold text-gray-700">{formatAmount(pieTotal)} EUR</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : chartData === null || isCalculating ? (
            <p className="text-sm text-gray-400 text-center py-8 animate-pulse">⏳ Изчисляване...</p>
          ) : chartData.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-8">Няма данни за показване</p>
          ) : isCategoryMode && lineKeys.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-8">
              {categoryType === "expense" ? "Няма разходи за показване" : "Няма приходи за показване"}
            </p>
          ) : (
            <>
            {tooltipData && (
              <div className="mb-3 bg-white border border-gray-200 rounded-xl shadow px-3 py-2 text-xs"
                style={{ maxHeight: "150px", overflowY: "auto" }}>
                <p className="font-semibold text-gray-600 mb-1">{tooltipData.label}</p>
                {tooltipData.items.length === 0 ? (
                  <p className="text-gray-400">Няма стойности</p>
                ) : (
                  tooltipData.items.map((p) => (
                    <p key={p.dataKey} style={{ color: p.color }}>
                      {p.name}: {formatAmount(p.value)} EUR
                    </p>
                  ))
                )}
              </div>
            )}
            <ResponsiveContainer width="100%" height={320}>
              <LineChart
                data={chartData}
                margin={{ top: 5, right: 20, left: 10, bottom: 60 }}
                
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                {(viewMode === "overall" || (viewMode === "rolling" && rollingSubMode === "overall")) && (
                  <ReferenceLine y={0} stroke="#94a3b8" strokeDasharray="4 4" strokeWidth={1.5} />
                )}
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 11 }}
                  angle={-45}
                  textAnchor="end"
                  interval="preserveStartEnd"
                />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => formatAmount(v)} width={80} label={{ value: "EUR", angle: -90, position: "insideLeft", offset: 10, style: { fontSize: 11, fill: "#9ca3af" } }} />
                <Tooltip
                  content={({ active, payload, label }) => {
                    if (tooltipTimeoutRef.current) clearTimeout(tooltipTimeoutRef.current);
                    if (active && payload && payload.length > 0) {
                      const visible = payload.filter((p) => p.value !== 0 && p.value !== null && p.value !== undefined);
                      tooltipTimeoutRef.current = setTimeout(() => {
                        setTooltipData((prev) => {
                          if (prev?.label === label && prev?.items?.length === visible.length) return prev;
                          return { label, items: visible };
                        });
                      }, 0);
                    } else {
                      tooltipTimeoutRef.current = setTimeout(() => setTooltipData(null), 0);
                    }
                    return null;
                  }}
                />
                {lineKeys.map((key, i) => {
                  const color = getLineColor(key, i, isCategoryMode ? categoryType : null);
                  const isExpense = key.endsWith("::expense");
                  const displayName = key.includes("::") ? key.split("::")[0] + (isExpense ? " (разход)" : " (приход)") : key;
                  return (
                    <Line
                      key={key}
                      type="monotone"
                      dataKey={key}
                      name={displayName}
                      stroke={color}
                      strokeWidth={2}
                      dot={chartData.length * lineKeys.length > MAX_LINE_DOTS ? false : { r: 3 }}
                      activeDot={{ r: 5 }}
                    />
                  );
                })}
              </LineChart>
            </ResponsiveContainer>
            </>
          )}
          {!isCalculating && viewMode !== "pie" && chartData && chartData.length > 0 && (
            <div className="mt-2">
              {historyGap && (
                <p className="text-xs text-amber-700 bg-amber-50 rounded-xl px-3 py-2 mb-2">
                  ℹ️ Данните започват от {historyGap.from} — първите {historyGap.affected} {historyGap.affected === 1 ? "точка е" : "точки са"} занижени:
                  средната се дели на {rollingMonths}, а периодът {historyGap.affected === 1 ? "ѝ" : "им"} включва месеци преди първата транзакция.
                </p>
              )}
              {hiddenCategoryCount > 0 && isCategoryMode && (
                <p className="text-xs text-gray-500 mb-2 px-2">
                  Показани са {MAX_CATEGORY_LINES}-те най-големи категории (по сума за периода); останалите {hiddenCategoryCount} са
                  събрани в линия „Останалите…“. За точно определени категории ги изберете във „Филтриране“.
                </p>
              )}
              <p className="text-xs text-gray-400 mb-1 px-2">💡 Категории — скролвай за да видиш всички</p>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5 px-2 py-2 max-h-32 overflow-y-auto">
                {lineKeys.map((key, i) => {
                  const color = getLineColor(key, i, isCategoryMode ? categoryType : null);
                  const isExpense = key.endsWith("::expense");
                  const displayName = key.includes("::") ? key.split("::")[0] + (isExpense ? " (разход)" : " (приход)") : key;
                  return (
                    <div key={key} className="flex items-center gap-1.5 flex-shrink-0">
                      <div className="flex-shrink-0 rounded-full" style={{ backgroundColor: color, width: "12px", height: "2px" }} />
                      <span className="text-xs text-gray-600">{displayName}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
    </Modal>
  );
};

export default ChartsModal;