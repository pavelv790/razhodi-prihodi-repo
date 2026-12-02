import { useState, useRef, useMemo } from "react";
import Modal from "./Modal";
import { X, Plus, Trash2, Edit2, Check, ClipboardCheck, ToggleLeft, ToggleRight, ChevronLeft, ChevronRight } from "lucide-react";
import MonthlyCheckResults from "./MonthlyCheckResults";
import {
  evaluateChecks, checkKey, monthKey, formatMonthLabel, getPreviousMonth, MAX_MIN_COUNT,
  TYPE_LABELS, TYPE_BADGE, ruleTitle,
} from "../utils/monthlyCheck";
import { sameCategory } from "../utils/categoryMatch";

// „Месечна проверка“: правилата (добавяне, редакция, изключване, изтриване) и „Провери сега“ за избран месец.
// onAdd / onEdit / onDelete / onSetMonthSkipped връщат true/false (Promise) — както в RecurringModal.

const emptyForm = () => ({
  type: "expense",
  category: "",
  description: "",
  minCount: "1",
  warnIfMore: true,
});

// Списъкът за избор на категория: за „Без значение“ — категориите и от двата типа, без повторения
const categoriesForType = (type, expenseCategories, incomeCategories) => {
  if (type === "expense") return expenseCategories;
  if (type === "income") return incomeCategories;
  const all = [];
  [...expenseCategories, ...incomeCategories].forEach((c) => {
    if (!all.some((x) => sameCategory(x, c))) all.push(c);
  });
  return all.sort((a, b) => a.localeCompare(b, "bg"));
};

// Дали категорията на правилото още съществува (при „Без значение“ — в поне един от двата списъка)
const categoryExists = (rule, expenseCategories, incomeCategories) =>
  categoriesForType(rule.type, expenseCategories, incomeCategories).some((c) => sameCategory(c, rule.category));

const MonthlyChecksModal = ({
  checks,
  transactions,
  expenseCategories,
  incomeCategories,
  onAdd,
  onEdit,
  onDelete,
  onSetMonthSkipped,
  onClose,
}) => {
  const [view, setView] = useState("rules"); // "rules" | "check"
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm());
  const [error, setError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [rowError, setRowError] = useState({ id: null, text: "" });
  const [categorySearch, setCategorySearch] = useState("");
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);
  // Второ натискане, докато тече записът, не създава втори запис (както в RecurringModal, 1Б-02)
  const submittingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  // „Провери сега“ — по подразбиране предходният месец
  const [checkMonth, setCheckMonth] = useState(getPreviousMonth);

  const categories = categoriesForType(form.type, expenseCategories, incomeCategories);
  const filteredCategories = categories.filter((c) =>
    c.toLowerCase().startsWith(categorySearch.toLowerCase())
  );

  const sortedChecks = useMemo(
    () => [...checks].sort((a, b) =>
      a.category.localeCompare(b.category, "bg") ||
      a.type.localeCompare(b.type) ||
      a.description.localeCompare(b.description, "bg")),
    [checks]
  );

  const results = useMemo(
    () => (view === "check" ? evaluateChecks(checks, transactions, checkMonth.year, checkMonth.month) : []),
    [view, checks, transactions, checkMonth]
  );
  const inactiveCount = checks.filter((r) => !r.active).length;
  const checkMonthLabel = formatMonthLabel(checkMonth.year, checkMonth.month);
  const now = new Date();
  const isCurrentMonth = checkMonth.year === now.getFullYear() && checkMonth.month === now.getMonth();
  const shiftMonth = (delta) => {
    setCheckMonth(({ year, month }) => {
      const d = new Date(year, month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  // Записва, като пази срещу двойно натискане; връща резултата на fn (true/false)
  const runSave = async (fn, label) => {
    if (submittingRef.current) return false;
    submittingRef.current = true;
    setSaving(true);
    let ok = false;
    try {
      ok = await fn();
    } catch (err) {
      console.error(label, err);
    }
    submittingRef.current = false;
    setSaving(false);
    return ok;
  };

  const handleSubmit = async () => {
    if (!form.category.trim()) { setError("Изберете категория от списъка."); return; }
    const count = Number(form.minCount);
    if (!Number.isInteger(count) || count < 1 || count > MAX_MIN_COUNT) {
      setError(`Броят трябва да е цяло число от 1 до ${MAX_MIN_COUNT}.`);
      return;
    }
    const item = {
      type: form.type,
      category: form.category.trim(),
      description: form.description.trim(),
      minCount: count,
      warnIfMore: form.warnIfMore,
    };
    if (checks.some((r) => r.id !== editingId && checkKey(r) === checkKey(item))) {
      setError("Вече има правило със същите тип, категория и описание.");
      return;
    }
    const saved = await runSave(
      () => (editingId ? onEdit(editingId, item) : onAdd(item)),
      "Грешка при запис на правило за месечна проверка"
    );
    if (!saved) { setError("Записът не мина — опитайте отново."); return; }
    handleCancel();
  };

  const handleDelete = async (id) => {
    const deleted = await runSave(() => onDelete(id), "Грешка при изтриване на правило за месечна проверка");
    if (!deleted) { setRowError({ id, text: "Правилото не беше изтрито — опитайте отново." }); return; }
    setConfirmDeleteId(null);
    setRowError({ id: null, text: "" });
  };

  const handleToggleActive = async (rule) => {
    const saved = await runSave(() => onEdit(rule.id, { active: !rule.active }), "Грешка при запис на правило за месечна проверка");
    setRowError(saved ? { id: null, text: "" } : { id: rule.id, text: "Промяната не беше записана — опитайте отново." });
  };

  const handleStartEdit = (rule) => {
    setEditingId(rule.id);
    setForm({
      type: rule.type,
      category: rule.category,
      description: rule.description,
      minCount: String(rule.minCount),
      warnIfMore: rule.warnIfMore,
    });
    setCategorySearch(rule.category);
    setConfirmDeleteId(null);
    setShowForm(true);
    setError("");
  };

  const handleCancel = () => {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm());
    setCategorySearch("");
    setError("");
  };

  const setType = (type) => {
    setForm((p) => ({ ...p, type, category: "" }));
    setCategorySearch("");
  };

  const typeButton = (type, active, idle) => (
    <button
      key={type}
      onClick={() => setType(type)}
      className={`flex-1 py-1.5 rounded-xl text-xs font-medium transition ${form.type === type ? active : idle}`}
    >
      {TYPE_LABELS[type]}
    </button>
  );

  const startMonthLabel = formatMonthLabel(now.getFullYear(), now.getMonth());

  return (
    <Modal onClose={onClose} className="bg-blue-50 rounded-2xl shadow-xl w-full max-w-md max-h-[85dvh] flex flex-col">

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 flex-shrink-0">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-gray-500" />
            <h2 className="text-base font-semibold text-gray-700">Месечна проверка</h2>
          </div>
          <button onClick={onClose} aria-label="Затвори" className="icon-btn p-1.5 rounded-lg hover:bg-gray-100 transition">
            <X className="w-4 h-4 text-gray-500" />
          </button>
        </div>

        {/* Табове */}
        <div className="flex gap-2 px-5 pt-3 flex-shrink-0">
          <button
            onClick={() => setView("rules")}
            className={`flex-1 py-1.5 rounded-xl text-xs font-medium transition ${view === "rules" ? "bg-teal-500 text-white" : "bg-white text-teal-600 hover:bg-teal-50"}`}
          >
            Правила ({checks.length})
          </button>
          <button
            onClick={() => { setView("check"); handleCancel(); }}
            disabled={checks.length === 0}
            className={`flex-1 py-1.5 rounded-xl text-xs font-medium transition disabled:opacity-40 ${view === "check" ? "bg-teal-500 text-white" : "bg-white text-teal-600 hover:bg-teal-50"}`}
          >
            Провери сега
          </button>
        </div>

        {view === "rules" ? (
          <>
            <div className="flex-1 overflow-y-auto px-5 py-3 space-y-2">
              {checks.length === 0 && !showForm && (
                <div className="text-xs text-gray-500 py-3 space-y-1.5">
                  <p className="text-center text-gray-400">Няма зададени правила</p>
                  <p>
                    Правилото казва какво очаквате да има всеки месец — например „Разход · Наем · поне 1“ или
                    „Приход · Наем · поне 3“. В началото на всеки месец приложението проверява предходния и
                    показва какво липсва.
                  </p>
                </div>
              )}

              {sortedChecks.map((rule) => {
                const missingCategory = !categoryExists(rule, expenseCategories, incomeCategories);
                return (
                  <div key={rule.id} className={`rounded-xl border bg-white ${confirmDeleteId === rule.id ? "border-red-200" : "border-gray-200"} ${rule.active ? "" : "opacity-60"}`}>
                    {confirmDeleteId === rule.id ? (
                      <div className="px-3 py-3 space-y-2">
                        <p className="text-xs text-red-600 font-medium">⚠️ Изтриване на правилото „{ruleTitle(rule)}“?</p>
                        <p className="text-xs text-gray-500">Транзакциите не се пипат — изтрива се само правилото.</p>
                        {rowError.id === rule.id && <p className="text-xs text-red-500">{rowError.text}</p>}
                        <div className="flex gap-2">
                          <button onClick={() => handleDelete(rule.id)} disabled={saving} className="touch-btn flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-red-500 text-white hover:bg-red-600 transition disabled:opacity-40">
                            <Trash2 className="w-3 h-3" /> Да, изтрий
                          </button>
                          <button onClick={() => { setConfirmDeleteId(null); setRowError({ id: null, text: "" }); }} className="touch-btn flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-100 text-gray-600 hover:bg-gray-200 transition">
                            <X className="w-3 h-3" /> Откажи
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between px-3 py-2.5">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`text-xs px-2 py-0.5 rounded-full ${TYPE_BADGE[rule.type]}`}>
                              {TYPE_LABELS[rule.type]}
                            </span>
                            <span className="text-sm font-medium text-gray-700 break-words">{rule.category}</span>
                          </div>
                          {rule.description && (
                            <p className="text-xs text-gray-500 italic mt-0.5">Описанието съдържа „{rule.description}“</p>
                          )}
                          <p className="text-xs text-gray-500 mt-0.5">
                            Поне {rule.minCount} {rule.minCount === 1 ? "транзакция" : "транзакции"} на месец
                            {rule.warnIfMore ? " · предупреди, ако са повече" : ""}
                          </p>
                          {!rule.active && <p className="text-xs text-gray-400">Изключено — не се проверява</p>}
                          {missingCategory && (
                            <p className="text-xs text-orange-600">⚠ Категорията вече не съществува</p>
                          )}
                          {rowError.id === rule.id && <p className="text-xs text-red-500">{rowError.text}</p>}
                        </div>
                        <div className="flex gap-1 ml-2">
                          <button
                            onClick={() => handleToggleActive(rule)}
                            disabled={saving}
                            title={rule.active ? "Изключи" : "Включи"}
                            className={`icon-btn p-1.5 rounded-lg transition disabled:opacity-40 ${rule.active ? "text-teal-500 hover:bg-teal-50" : "text-gray-400 hover:bg-gray-100"}`}
                          >
                            {rule.active ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
                          </button>
                          <button onClick={() => handleStartEdit(rule)} title="Редактирай" className="icon-btn p-1.5 rounded-lg text-gray-400 hover:text-blue-500 hover:bg-blue-50 transition">
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button onClick={() => { setRowError({ id: null, text: "" }); setConfirmDeleteId(rule.id); }} title="Изтрий" className="icon-btn p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Форма */}
              {showForm && (
                <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
                  <p className="text-xs font-semibold text-gray-600">{editingId ? "Редактиране на правило" : "Ново правило"}</p>

                  {/* Тип */}
                  <div className="flex gap-2">
                    {typeButton("expense", "bg-red-500 text-white", "bg-red-50 text-red-400 hover:bg-red-100")}
                    {typeButton("income", "bg-green-500 text-white", "bg-green-50 text-green-400 hover:bg-green-100")}
                    {typeButton("any", "bg-sky-500 text-white", "bg-sky-50 text-sky-500 hover:bg-sky-100")}
                  </div>
                  {form.type === "any" && (
                    <p className="text-xs text-gray-500">Брои и приходите, и разходите с тази категория.</p>
                  )}

                  {/* Категория */}
                  <div className="relative">
                    <label className="block text-xs text-gray-500 mb-1">Категория</label>
                    <input
                      type="text"
                      placeholder="Търси категория..."
                      value={categorySearch}
                      onChange={(e) => { setCategorySearch(e.target.value); setForm((p) => ({ ...p, category: "" })); setShowCategoryDropdown(true); }}
                      onFocus={() => { setCategorySearch(""); setForm((p) => ({ ...p, category: "" })); setShowCategoryDropdown(true); }}
                      onBlur={() => setTimeout(() => setShowCategoryDropdown(false), 150)}
                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-300"
                    />
                    {showCategoryDropdown && filteredCategories.length > 0 && (
                      <div className="absolute z-10 w-full bg-white border border-gray-200 rounded-xl shadow-lg mt-1 max-h-36 overflow-y-auto">
                        {filteredCategories.map((cat) => (
                          <div key={cat} onMouseDown={() => { setForm((p) => ({ ...p, category: cat })); setCategorySearch(cat); setShowCategoryDropdown(false); }}
                            className="px-3 py-2 text-xs hover:bg-emerald-50 cursor-pointer">{cat}</div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Описание */}
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Описанието съдържа <span className="text-gray-400">(по желание)</span></label>
                    <input type="text" placeholder="напр. Дианабад" value={form.description}
                      onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-300"
                    />
                    <p className="text-[11px] text-gray-400 mt-1">
                      Част от описанието, без значение на главни/малки букви: „дианабад“ намира „Наем Дианабад ап. 5“.
                      Празно — всяко описание.
                    </p>
                  </div>

                  {/* Брой */}
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Поне колко транзакции на месец</label>
                    <input type="number" min="1" max={MAX_MIN_COUNT} step="1" value={form.minCount}
                      onChange={(e) => setForm((p) => ({ ...p, minCount: e.target.value }))}
                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-300"
                    />
                  </div>

                  {/* Повече от очакваното */}
                  <label className="flex items-start gap-2 text-xs text-gray-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.warnIfMore}
                      onChange={(e) => setForm((p) => ({ ...p, warnIfMore: e.target.checked }))}
                      className="accent-teal-500 mt-0.5"
                    />
                    <span>
                      Предупреди, ако са повече
                      <span className="block text-[11px] text-gray-400">
                        Помага да се хване двойно въведена транзакция. Махнете отметката, ако повече е нормално (напр. акции).
                      </span>
                    </span>
                  </label>

                  {!editingId && (
                    <p className="text-[11px] text-gray-400">
                      Автоматичната проверка ще важи от {startMonthLabel}. По-стар месец може да се провери с „Провери сега“.
                    </p>
                  )}

                  {error && <p className="text-xs text-red-500">{error}</p>}

                  <div className="flex gap-2">
                    <button onClick={handleSubmit} disabled={saving} className="flex items-center gap-1 px-4 py-2 rounded-xl text-xs font-medium bg-emerald-500 text-white hover:bg-emerald-600 transition disabled:opacity-40">
                      <Check className="w-3.5 h-3.5" /> {editingId ? "Запази" : "Добави"}
                    </button>
                    <button onClick={handleCancel} className="flex items-center gap-1 px-4 py-2 rounded-xl text-xs font-medium bg-gray-100 text-gray-600 hover:bg-gray-200 transition">
                      <X className="w-3.5 h-3.5" /> Откажи
                    </button>
                  </div>
                </div>
              )}
            </div>

            {!showForm && (
              <div className="px-5 py-4 border-t border-gray-100 flex-shrink-0">
                <button onClick={() => { setShowForm(true); setEditingId(null); setForm(emptyForm()); setCategorySearch(""); setError(""); setConfirmDeleteId(null); }}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-green-50 text-green-600 hover:bg-green-100 transition">
                  <Plus className="w-4 h-4" /> Добави правило
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="flex-1 overflow-y-auto px-5 py-3 space-y-3">
            {/* Избор на месец */}
            <div className="flex items-center justify-between bg-white rounded-xl border border-gray-200 px-2 py-1.5">
              <button onClick={() => shiftMonth(-1)} title="Предходен месец" className="icon-btn p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 transition">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-sm font-medium text-gray-700">
                {checkMonthLabel}{isCurrentMonth ? " (текущ, незавършен)" : ""}
              </span>
              <button onClick={() => shiftMonth(1)} disabled={isCurrentMonth} title="Следващ месец" className="icon-btn p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 transition disabled:opacity-30">
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <MonthlyCheckResults
              key={monthKey(checkMonth.year, checkMonth.month)}
              results={results}
              monthLabel={checkMonthLabel}
              onSetSkipped={(id, skipped) => onSetMonthSkipped(id, monthKey(checkMonth.year, checkMonth.month), skipped)}
            />

            {inactiveCount > 0 && (
              <p className="text-[11px] text-gray-400 px-1">
                {inactiveCount === 1 ? "1 изключено правило не се проверява." : `${inactiveCount} изключени правила не се проверяват.`}
              </p>
            )}
          </div>
        )}
    </Modal>
  );
};

export default MonthlyChecksModal;
