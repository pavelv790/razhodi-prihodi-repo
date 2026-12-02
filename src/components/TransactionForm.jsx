import { useState, useEffect, useRef, useMemo } from "react";
import { PlusCircle, Save, CheckCircle, ChevronDown, Calendar, Globe, User } from "lucide-react";
import { getTodayString, isValidDate, formatDate, MAX_AMOUNT, MAX_AMOUNT_MESSAGE } from "../utils/formatters";
import DateInput from "./DateInput";

const TransactionForm = ({
  onAdd,
  onEdit,
  editingTransaction,
  onCancelEdit,
  expenseCategories,
  incomeCategories,
  transactions,
  currency,
  rate,
  onUpdateCurrency,
  onResetToEur,
  convert,
  isLoaded,
  activeProfile,
  onOpenProfileModal,
  onDirtyChange,
}) => {
  const [type, setType] = useState("expense");
  const [category, setCategory] = useState("");
  const [stickyDate, setStickyDate] = useState(false);
  const [categorySearch, setCategorySearch] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(getTodayString());
  const [description, setDescription] = useState("");
  const [errors, setErrors] = useState({});
  const [showCategoryDropdown, setShowCategoryDropdown] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [successCategory, setSuccessCategory] = useState("");
  const [showSaveSuccess, setShowSaveSuccess] = useState(false);
  const [saveSuccessCategory, setSaveSuccessCategory] = useState("");
  const [showExtra, setShowExtra] = useState(false);
  const [showCurrencyPanel, setShowCurrencyPanel] = useState(false);
  const [newCurrency, setNewCurrency] = useState("");
  const [newRate, setNewRate] = useState("");
  const [showCurrencyNotice, setShowCurrencyNotice] = useState(false);
  const [showEditGoneNotice, setShowEditGoneNotice] = useState(false);
  const amountRef = useRef(null);
  const descriptionRef = useRef(null);
  const successTimerRef = useRef(null);
  const editGoneTimerRef = useRef(null);
  const savedStickyDateRef = useRef(null);
  const isSubmittingRef = useRef(false);
  const amountTouchedRef = useRef(false);

  const categories = type === "expense" ? expenseCategories : incomeCategories;

  // Въведено, но още не добавено (или отворена редакция) — App пита преди „Обнови“, което презарежда
  // страницата (одит 2026-10, В4-4, 6-12)
  const isDirty = !!editingTransaction || !!category || categorySearch !== "" || amount !== "" || description.trim() !== "";
  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty]); // eslint-disable-line react-hooks/exhaustive-deps

  const categoriesWithCount = useMemo(() => {
    const oneYearAgo = new Date();
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);

    const recentTransactions = (transactions || []).filter((t) => {
      const [d, m, y] = t.date.split("/");
      return new Date(`${y}-${m}-${d}`) >= oneYearAgo;
    });

    return categories.map((cat) => ({
      name: cat,
      count: recentTransactions.filter((t) => t.category === cat && t.type === type).length,
    }));
  }, [transactions, categories, type]);

  const filteredCategories = useMemo(() => {
    return categoriesWithCount
      .filter((cat) => cat.name.toLowerCase().startsWith(categorySearch.toLowerCase()))
      .sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        return a.name.localeCompare(b.name, "bg", { sensitivity: "base" });
      })
      .map((cat) => cat.name);
  }, [categoriesWithCount, categorySearch]);

  // Показва известие при зареждане ако валутата не е EUR
  useEffect(() => {
    if (isLoaded && currency !== "EUR") {
      setShowCurrencyNotice(true);
      setTimeout(() => setShowCurrencyNotice(false), 1500);
    }
  }, [isLoaded]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (editingTransaction) {
      // Избрана е друга редакция по време на 1-секундното „Запазено“ — таймерът от предишното запазване
      // иначе нулира формата и новата редакция (одит 2026-10, 4-09)
      if (successTimerRef.current) clearTimeout(successTimerRef.current);
      setShowSaveSuccess(false);
      if (stickyDate && savedStickyDateRef.current === null) savedStickyDateRef.current = date;
      setType(editingTransaction.type);
      setCategory(editingTransaction.category);
      setCategorySearch(editingTransaction.category);
      setAmount(String(editingTransaction.amount));
      setDate(editingTransaction.date);
      setDescription(editingTransaction.description || "");
      setErrors({});
      setShowExtra(true);
      amountTouchedRef.current = false;
    }
  }, [editingTransaction]); // eslint-disable-line react-hooks/exhaustive-deps

  // Редактираната транзакция я няма вече в списъка (изтрита, друг профил, „Замести“/импорт сменят id-тата) —
  // иначе „Запази“ е празна операция със зелено потвърждение (одит 2026-10, 4-04, 7-06)
  useEffect(() => {
    if (!editingTransaction) return;
    if ((transactions || []).some((t) => t.id === editingTransaction.id)) return;
    handleReset();
    setShowEditGoneNotice(true);
    if (editGoneTimerRef.current) clearTimeout(editGoneTimerRef.current);
    editGoneTimerRef.current = setTimeout(() => setShowEditGoneNotice(false), 4000);
  }, [transactions, editingTransaction]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    return () => {
      if (editGoneTimerRef.current) clearTimeout(editGoneTimerRef.current);
      if (successTimerRef.current) clearTimeout(successTimerRef.current);
    };
  }, []);

  const validate = () => {
    const newErrors = {};
    // Избраната категория е запомнена във формата — междувременно може да е преименувана или изтрита, или
    // профилът да е сменен (одит 2026-10, Б6-1б). При редакция минава категорията, която транзакцията има
    // и сега (стари транзакции с липсваща категория); спира се само връщането към старо име.
    const stored = editingTransaction && (transactions || []).find((t) => t.id === editingTransaction.id);
    const keepsOwnCategory = stored && stored.type === type && stored.category === category;
    if (!category) newErrors.category = "Изберете категория";
    else if (!categories.includes(category) && !keepsOwnCategory) {
      newErrors.category = `Категорията „${category}“ вече я няма — изберете отново`;
      setCategory("");
      setCategorySearch("");
    }
    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0)
      newErrors.amount = "Въведете валидна сума";
    else if (Number(amount) > MAX_AMOUNT)
      newErrors.amount = MAX_AMOUNT_MESSAGE;
    // Допълването на нулите (5/3/2024 → 05/03/2024) става чак след blur — тук се допълва и при валидиране (одит 2026-10, 4-15)
    if (!isValidDate(formatDate(date)))
      newErrors.date = "Въведете валидна дата (ДД/ММ/ГГГГ)";
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = () => {
    if (isSubmittingRef.current) return;
    if (!validate()) return;
    isSubmittingRef.current = true;
    setTimeout(() => { isSubmittingRef.current = false; }, 800);
    const shouldConvert = !editingTransaction || amountTouchedRef.current;
    const transaction = {
      type,
      category,
      amount: shouldConvert ? convert(amount) : Number(amount),
      date: formatDate(date),
      description: description.trim(),
    };
    if (editingTransaction) {
      onEdit(editingTransaction.id, transaction);
      if (successTimerRef.current) clearTimeout(successTimerRef.current);
      setShowSaveSuccess(true);
      setSaveSuccessCategory(`${category} · ${amount} ${shouldConvert ? currency : "EUR"}`);
      successTimerRef.current = setTimeout(() => {
        setShowSaveSuccess(false);
        handleReset();
      }, 1000);
      return;
    } else {
      onAdd(transaction);
      if (successTimerRef.current) clearTimeout(successTimerRef.current);
      setShowSuccess(true);
      setSuccessCategory(`${category} · ${amount} ${currency}`);
      successTimerRef.current = setTimeout(() => setShowSuccess(false), 1000);
    }
    if (!editingTransaction) handleReset();
  };

  const handleReset = () => {
    setType("expense");
    setCategory("");
    setCategorySearch("");
    setAmount("");
    if (stickyDate) {
      setDate(savedStickyDateRef.current || date);
    } else {
      setDate(getTodayString());
    }
    savedStickyDateRef.current = null;
    setDescription("");
    setErrors({});
    amountTouchedRef.current = false;
    setShowCategoryDropdown(false);
    setShowExtra(false);
    if (onCancelEdit) onCancelEdit();
  };

  const handleCategorySelect = (cat) => {
    setCategory(cat);
    setCategorySearch(cat);
    setShowCategoryDropdown(false);
    setErrors((prev) => ({ ...prev, category: undefined }));
    setTimeout(() => amountRef.current?.focus(), 50);
  };

  const handleCurrencySave = () => {
    const trimmed = newCurrency.trim().toUpperCase();
    const parsedRate = parseFloat(newRate);
    if (!trimmed || isNaN(parsedRate) || parsedRate <= 0) return;
    onUpdateCurrency(trimmed, parsedRate);
    setShowCurrencyPanel(false);
    setNewCurrency("");
    setNewRate("");
  };

  const handleResetToEur = () => {
    onResetToEur();
    setShowCurrencyPanel(false);
    setNewCurrency("");
    setNewRate("");
  };

  return (
    <div className="bg-blue-50 rounded-2xl p-5 shadow-md mb-6">

      {/* Известие за валута */}
      {showCurrencyNotice && (
        <div className="mb-4 bg-orange-50 border border-orange-200 rounded-xl px-4 py-2 text-sm text-orange-600 font-medium text-center">
          Избраната валута е {currency}
        </div>
      )}
      {showEditGoneNotice && (
        <div className="mb-4 bg-orange-50 border border-orange-200 rounded-xl px-4 py-2 text-sm text-orange-600 font-medium text-center">
          Редактираната транзакция вече я няма — формата е изчистена
        </div>
      )}
      {stickyDate && !editingTransaction && (
        <div className="mb-4 bg-orange-50 border border-orange-200 rounded-xl px-4 py-2 text-sm text-orange-600 font-medium text-center animate-pulse">
          📅 Всички транзакции се въвеждат за дата {savedStickyDateRef.current || date}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 mb-4">
        <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide flex-shrink-0">
          {editingTransaction ? "Редактиране на транзакция" : "Нова транзакция"}
        </h2>
        {/* Дългото име на профила се подрязва (min-w-0 + truncate), иначе бутонът и цялата страница се разширяват (одит 2026-10, 4-21б) */}
        <button
          onClick={onOpenProfileModal}
          title={activeProfile?.name}
          className="flex items-center gap-1.5 min-w-0 px-3 py-1 rounded-xl text-xs font-medium text-gray-500 hover:bg-blue-100 hover:text-blue-600 transition"
        >
          <User className="w-3.5 h-3.5 flex-shrink-0" />
          <span className="truncate">{activeProfile?.name ?? "—"}</span>
          <ChevronDown className="w-3 h-3 flex-shrink-0" />
        </button>
      </div>

      {/* Тип */}
      <div className="flex gap-3 mb-4">
        <button
          onClick={() => { setCategory(""); setCategorySearch(""); setType("expense"); }}
          className={`flex-1 py-2 rounded-xl font-medium text-sm transition ${
            type === "expense" ? "bg-red-500 text-white shadow" : "bg-red-50 text-red-400 hover:bg-red-100"
          }`}
        >
          Разход
        </button>
        <button
          onClick={() => { setCategory(""); setCategorySearch(""); setType("income"); }}
          className={`flex-1 py-2 rounded-xl font-medium text-sm transition ${
            type === "income" ? "bg-green-500 text-white shadow" : "bg-green-50 text-green-400 hover:bg-green-100"
          }`}
        >
          Приход
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Категория */}
        <div className="relative">
          <label className="block text-xs text-gray-500 mb-1">Категория</label>
          <input
            type="text"
            placeholder="Търси категория..."
            value={categorySearch}
            onChange={(e) => { setCategorySearch(e.target.value); setCategory(""); setShowCategoryDropdown(true); }}
            onFocus={() => { setCategorySearch(""); setCategory(""); setShowCategoryDropdown(true); }}
            onBlur={() => setTimeout(() => setShowCategoryDropdown(false), 150)}
            className={`w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-300 ${
              errors.category ? "border-red-400" : "border-gray-200"
            }`}
          />
          {errors.category && <p className="text-xs text-red-500 mt-1">{errors.category}</p>}
          {showCategoryDropdown && filteredCategories.length > 0 && (
            <div className="absolute z-10 w-full bg-blue-50 border border-gray-200 rounded-xl shadow-lg mt-1 max-h-48 overflow-y-auto">
              {filteredCategories.map((cat) => (
                <div key={cat} onMouseDown={() => handleCategorySelect(cat)} className="px-3 py-2 text-sm hover:bg-emerald-50 cursor-pointer">
                  {cat}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Сума */}
        <div>
          <label className={`block text-xs font-medium mb-1 ${currency !== "EUR" ? "text-red-500" : "text-gray-500"}`}>
            {currency !== "EUR" ? `ВЪВЕДИ СУМАТА В ${currency}` : "Сума (EUR)"}
          </label>
          <input
            ref={amountRef}
            type="number"
            placeholder="0.00"
            value={amount}
            onChange={(e) => { setAmount(e.target.value); amountTouchedRef.current = true; }}
            onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
            min="0"
            step="0.01"
            className={`w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-300 ${
              errors.amount ? "border-red-400" : "border-gray-200"
            }`}
          />
          {errors.amount && <p className="text-xs text-red-500 mt-1">{errors.amount}</p>}
          {currency !== "EUR" && amount && !isNaN(Number(amount)) && Number(amount) > 0 && (
            <p className="text-xs text-gray-400 mt-1">
              = {convert(amount)} EUR (курс {rate})
            </p>
          )}
          {currency !== "EUR" && editingTransaction && (
            <p className="text-xs text-orange-500 mt-1">
              ⚠️ Сумата в полето е в EUR. Въведи еквивалента в {currency}.
            </p>
          )}
        </div>
      </div>

      {/* Бутони */}
      <div className="flex gap-3 mt-4">
        <button
          onClick={handleSubmit}
          className={`flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-medium text-white transition shadow ${
            editingTransaction ? "bg-blue-500 hover:bg-blue-600"
            : showSuccess ? "bg-blue-600 hover:bg-blue-700"
            : type === "expense" ? "bg-red-500 hover:bg-red-600"
            : "bg-green-500 hover:bg-green-600"
          }`}
        >
          {editingTransaction && showSaveSuccess ? <><CheckCircle className="w-4 h-4" /> Запазено в {saveSuccessCategory}!</>
          : editingTransaction ? <><Save className="w-4 h-4" /> Запази</>
          : showSuccess ? <><CheckCircle className="w-4 h-4" /> Добавено в {successCategory}!</>
          : <><PlusCircle className="w-4 h-4" /> Добави</>}
        </button>
        {editingTransaction && (
          <button onClick={handleReset} className="px-5 py-2 rounded-xl text-sm font-medium bg-gray-100 text-gray-600 hover:bg-gray-200 transition">
            Отказ
          </button>
        )}
      </div>

      
      {/* Бутон за дата и описание */}
      <div className="mt-4 bg-blue-50 rounded-2xl shadow-sm overflow-hidden border border-gray-200">
        <button
          onClick={() => setShowExtra((prev) => !prev)}
          className="w-full flex items-center justify-between px-4 py-3 hover:bg-blue-100 transition"
        >
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-gray-400" />
            <span className="text-sm font-semibold text-gray-600">Дата, описание и валута</span>
          </div>
          <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${showExtra ? "rotate-180" : ""}`} />
        </button>
      </div>

      {showExtra && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 px-4 pb-4 border border-t-0 border-gray-200 rounded-b-2xl bg-blue-50">
          <div className="mt-3 md:col-span-2 border-t border-gray-200" />
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs text-gray-500">Дата</label>
              {!editingTransaction && (
                <label className="flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={stickyDate}
                    onChange={(e) => setStickyDate(e.target.checked)}
                    className="accent-orange-500 w-3.5 h-3.5"
                  />
                  <span className="text-xs text-gray-500">Запази датата</span>
                </label>
              )}
            </div>
            <DateInput
              value={date}
              onChange={setDate}
              onComplete={() => descriptionRef.current?.focus()}
              hasError={!!errors.date}
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">
              Описание <span className="text-gray-400">(по желание)</span>
            </label>
            <input
              ref={descriptionRef}
              type="text"
              placeholder="Добави описание..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-300"
            />
          </div>
          <div className="md:col-span-2">
            <button
              onClick={() => { setShowCurrencyPanel((prev) => !prev); setNewCurrency(currency !== "EUR" ? currency : ""); setNewRate(currency !== "EUR" ? String(rate) : ""); }}
              className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium bg-blue-100 text-blue-600 hover:bg-blue-200 transition"
            >
              <Globe className="w-4 h-4" />
              Промени валутата
              {currency !== "EUR" && <span className="ml-1 text-xs bg-blue-200 px-2 py-0.5 rounded-lg">{currency}</span>}
            </button>
            {showCurrencyPanel && (
              <div className="mt-2 border border-gray-200 rounded-xl bg-white p-4 flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Валута (напр. BGN)</label>
                    <input
                      type="text"
                      placeholder="BGN"
                      value={newCurrency}
                      onChange={(e) => setNewCurrency(e.target.value.toUpperCase())}
                      maxLength={10}
                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Курс EUR/{newCurrency || "?"}</label>
                    <input
                      type="number"
                      placeholder="1.95583"
                      value={newRate}
                      onChange={(e) => setNewRate(e.target.value)}
                      min="0"
                      step="0.00001"
                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-300"
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={handleCurrencySave}
                    disabled={!newCurrency.trim() || !newRate || isNaN(parseFloat(newRate)) || parseFloat(newRate) <= 0}
                    className="flex-1 px-3 py-2 rounded-xl text-sm font-medium bg-emerald-500 text-white hover:bg-emerald-600 transition disabled:opacity-40"
                  >
                    Запази
                  </button>
                  <button
                    onClick={handleResetToEur}
                    className="flex-1 px-3 py-2 rounded-xl text-sm font-medium bg-gray-100 text-gray-600 hover:bg-gray-200 transition"
                  >
                    Върни към EUR
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      
    </div>
  );
};

export default TransactionForm;