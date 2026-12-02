import { useState, useRef, useEffect } from "react";
import Modal from "./Modal";
import { Pencil, Trash2, Plus, X, Check } from "lucide-react";

const CategoryManager = ({
  expenseCategories,
  incomeCategories,
  onAdd,
  onEdit,
  onDelete,
  getUsage,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState("expense");
  const [editingCategory, setEditingCategory] = useState(null);
  const [editValue, setEditValue] = useState("");
  const [addingNew, setAddingNew] = useState(false);
  const [newValue, setNewValue] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [error, setError] = useState("");
  // Грешката е под реда, който се редактира/добавя; ако е в края на списъка — превърта се до нея
  const errorRef = useRef(null);
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: "nearest" });
  }, [error]);

  const categories =
    activeTab === "expense" ? expenseCategories : incomeCategories;

  // Какво друго засяга изтриването — изброява се преди потвърждение (одит 2026-10, 4-06)
  const usage = confirmDelete ? getUsage(activeTab, confirmDelete) : null;
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const capitalize = (s) => s.replace(/^./, (c) => c.toUpperCase());
  const related = usage
    ? [
      usage.transactions > 0 && plural(usage.transactions, "транзакция", "транзакции"),
      usage.recurring.length > 0 &&
        `${plural(usage.recurring.length, "повтаряща се", "повтарящи се")} (${usage.recurring.join(", ")})`,
      usage.hasLimit && "лимит в „Бюджетни лимити“",
      usage.filters > 0 && plural(usage.filters, "запазен филтър", "запазени филтъра"),
      usage.checks.length > 0 &&
        `${plural(usage.checks.length, "правило", "правила")} в „Месечна проверка“ (${usage.checks.join(", ")})`,
    ].filter(Boolean)
    : [];
  // „Без значение“ правило остава към едноименната категория от другия тип — брои само нея
  const otherTypeWord = activeTab === "expense" ? "приходите" : "разходите";
  const anyKeptNote = (list) =>
    list.length > 0
      ? `${list.length === 1 ? "Правилото" : "Правилата"} ${list.map((r) => `„${r}“`).join(", ")} в „Месечна проверка“ ${list.length === 1 ? "остава" : "остават"} към категорията със същото име в ${otherTypeWord} и ще брои само ${otherTypeWord}.`
      : "";
  // При преименуване — какво става с правилата на „Месечна проверка“ (показва се, докато се пише)
  const editUsage = editingCategory ? getUsage(activeTab, editingCategory) : null;
  const reassignNote = usage
    ? [
      usage.recurring.length > 0 && "повтарящите се",
      usage.filters > 0 && "запазените филтри",
    ].filter(Boolean)
    : [];
  const deleteNote = usage
    ? [
      usage.hasLimit && "лимитът се премахва",
      usage.emptiedFilters.length > 0 &&
        `${usage.emptiedFilters.length === 1 ? "филтърът" : "филтрите"} ${usage.emptiedFilters.map((n) => `„${n}“`).join(", ")} ${usage.emptiedFilters.length === 1 ? "се изтрива" : "се изтриват"} (няма да остане нищо в ${usage.emptiedFilters.length === 1 ? "него" : "тях"})`,
      usage.filters > usage.emptiedFilters.length &&
        `от ${usage.emptiedFilters.length > 0 ? "другите" : "запазените"} филтри категорията се маха`,
    ].filter(Boolean)
    : [];

  const handleEdit = (cat) => {
    setEditingCategory(cat);
    setEditValue(cat);
    setAddingNew(false);
    setError("");
  };

  const handleEditSave = () => {
    if (!editValue.trim()) {
      setError("Името не може да е празно");
      return;
    }
    const success = onEdit(activeTab, editingCategory, editValue.trim());
    if (!success) {
      setError("Категория с това име вече съществува");
      return;
    }
    setEditingCategory(null);
    setEditValue("");
    setError("");
  };

  const handleAddSave = () => {
    if (!newValue.trim()) {
      setError("Името не може да е празно");
      return;
    }
    const success = onAdd(activeTab, newValue.trim());
    if (!success) {
      setError("Категория с това име вече съществува");
      return;
    }
    setAddingNew(false);
    setNewValue("");
    setError("");
  };

  const handleDeleteConfirm = (choice) => {
    if (choice === "delete") {
      onDelete(activeTab, confirmDelete, "delete");
    } else {
      onDelete(activeTab, confirmDelete, "reassign");
    }
    setConfirmDelete(null);
  };

  return (
    <Modal onClose={onClose} className="bg-blue-50 rounded-2xl shadow-xl w-full max-w-md max-h-[80dvh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <h2 className="text-base font-semibold text-gray-700">
            Управление на категории
          </h2>
          <button
            onClick={onClose}
            aria-label="Затвори" className="icon-btn p-1.5 rounded-lg hover:bg-gray-100 transition"
          >
            <X className="w-4 h-4 text-gray-500" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 px-5 pt-4">
          <button
            onClick={() => {
              setActiveTab("expense");
              setEditingCategory(null);
              setAddingNew(false);
              setConfirmDelete(null);
              setError("");
            }}
            className={`flex-1 py-2 rounded-xl text-sm font-medium transition ${
              activeTab === "expense"
                ? "bg-red-500 text-white"
                : "bg-red-50 text-red-400 hover:bg-red-100"
            }`}
          >
            Разходи
          </button>
          <button
            onClick={() => {
              setActiveTab("income");
              setEditingCategory(null);
              setAddingNew(false);
              setConfirmDelete(null);
              setError("");
            }}
            className={`flex-1 py-2 rounded-xl text-sm font-medium transition ${
              activeTab === "income"
                ? "bg-green-500 text-white"
                : "bg-green-50 text-green-400 hover:bg-green-100"
            }`}
          >
            Приходи
          </button>
        </div>

        <p className="text-xs text-gray-400 px-5 pt-2">
          Категориите са сортирани по азбучен ред
        </p>

        {/* List */}
        <div className="flex-1 overflow-y-auto px-5 py-3 space-y-1">
          {categories.map((cat) => (
            <div key={cat}>
              {editingCategory === cat ? (
                <div className="py-1">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={editValue}
                    onChange={(e) => {
                      setEditValue(e.target.value);
                      setError("");
                    }}
                    className="flex-1 min-w-0 border border-gray-200 rounded-xl px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-300"
                    autoFocus
                  />
                  <button
                    onClick={handleEditSave}
                    aria-label="Запази" className="icon-btn p-1.5 rounded-lg bg-blue-50 text-blue-500 hover:bg-blue-100 transition"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => {
                      setEditingCategory(null);
                      setError("");
                    }}
                    aria-label="Откажи" className="icon-btn p-1.5 rounded-lg bg-gray-100 text-gray-500 hover:bg-gray-200 transition"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {/* Грешката е под реда, който се редактира — не в края на дългия списък (одит 2026-10, 6-16) */}
                {error && <p ref={errorRef} role="alert" className="text-xs text-red-500 px-1 pt-1">{error}</p>}
                {editUsage && editUsage.checks.length > 0 && (
                  <p className="text-[11px] text-gray-500 px-1 pt-1">
                    {editUsage.checks.length === 1 ? "Правилото" : "Правилата"} в „Месечна проверка“ ({editUsage.checks.join(", ")}) {editUsage.checks.length === 1 ? "също се преименува" : "също се преименуват"}.
                  </p>
                )}
                {editUsage && editUsage.checksAnyKept.length > 0 && (
                  <p className="text-[11px] text-orange-600 px-1 pt-1">
                    {anyKeptNote(editUsage.checksAnyKept)} Ако искате друго, редактирайте {editUsage.checksAnyKept.length === 1 ? "го" : "ги"} оттам.
                  </p>
                )}
                </div>
              ) : confirmDelete === cat ? (
                <div className="bg-red-50 rounded-xl p-3 space-y-2">
                  <p className="text-xs text-red-600">
                    Какво да стане с транзакциите в категория &quot;{cat}&quot;?
                  </p>
                  {related.length > 0 && (
                    <p className="text-xs text-gray-600">
                      Свързани с категорията: {related.join(", ")}.
                    </p>
                  )}
                  {usage.checks.length > 0 && (
                    <p className="text-[11px] text-gray-500">
                      И при двата избора {usage.checks.length === 1 ? "правилото" : "правилата"} в „Месечна проверка“ {usage.checks.length === 1 ? "остава" : "остават"} с „{cat}“ и ще {usage.checks.length === 1 ? "е отбелязано" : "са отбелязани"} „Категорията вече не съществува“ — можете да {usage.checks.length === 1 ? "го" : "ги"} редактирате или изтриете оттам.
                    </p>
                  )}
                  {usage.checksAnyKept.length > 0 && (
                    <p className="text-[11px] text-orange-600">{anyKeptNote(usage.checksAnyKept)}</p>
                  )}
                  <div className="flex flex-col gap-1.5">
                    {cat !== "Без категория" && (
                      <>
                        <button
                          onClick={() => handleDeleteConfirm("reassign")}
                          className="touch-btn w-full px-3 py-1.5 rounded-lg text-xs font-medium bg-orange-100 text-orange-600 hover:bg-orange-200 transition"
                        >
                          Запази транзакциите като &quot;Без категория&quot;
                        </button>
                        {(reassignNote.length > 0 || usage.hasLimit) && (
                          <p className="text-[11px] text-gray-500 px-1">
                            {reassignNote.length > 0 && `${capitalize(reassignNote.join(" и "))} също минават в „Без категория“. `}
                            {usage.hasLimit && "Лимитът се премахва."}
                          </p>
                        )}
                      </>
                    )}
                    {usage.recurring.length > 0 ? (
                      <p className="text-xs text-gray-600 bg-gray-100 rounded-lg px-3 py-2">
                        „Изтрий всички транзакции“ не е възможно, докато в категорията има повтарящи се транзакции ({usage.recurring.join(", ")}). Първо ги изтрийте или им сменете категорията от „Повтарящи се транзакции“.
                      </p>
                    ) : (
                      <>
                        <button
                          onClick={() => handleDeleteConfirm("delete")}
                          className="touch-btn w-full px-3 py-1.5 rounded-lg text-xs font-medium bg-red-500 text-white hover:bg-red-600 transition"
                        >
                          Изтрий всички транзакции
                        </button>
                        {deleteNote.length > 0 && (
                          <p className="text-[11px] text-gray-500 px-1">
                            {capitalize(deleteNote.join("; "))}.
                          </p>
                        )}
                      </>
                    )}
                    <button
                      onClick={() => setConfirmDelete(null)}
                      className="touch-btn w-full px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-100 text-gray-600 hover:bg-gray-200 transition"
                    >
                      Откажи
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between py-1.5 px-2 rounded-xl hover:bg-gray-50 transition">
                  <span className="text-sm text-gray-700">{cat}</span>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => handleEdit(cat)}
                      aria-label="Редактирай" className="icon-btn p-1.5 rounded-lg bg-blue-50 text-blue-500 hover:bg-blue-100 transition"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => {
                        setConfirmDelete(cat);
                        setEditingCategory(null);
                        setError("");
                      }}
                      aria-label="Изтрий" className="icon-btn p-1.5 rounded-lg bg-red-50 text-red-500 hover:bg-red-100 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}

          {addingNew && (
            <div className="py-1">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newValue}
                onChange={(e) => {
                  setNewValue(e.target.value);
                  setError("");
                }}
                placeholder="Нова категория..."
                className="flex-1 min-w-0 border border-gray-200 rounded-xl px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-300"
                autoFocus
              />
              <button
                onClick={handleAddSave}
                aria-label="Запази" className="icon-btn p-1.5 rounded-lg bg-green-50 text-green-500 hover:bg-green-100 transition"
              >
                <Check className="w-4 h-4" />
              </button>
              <button
                onClick={() => {
                  setAddingNew(false);
                  setNewValue("");
                  setError("");
                }}
                aria-label="Откажи" className="icon-btn p-1.5 rounded-lg bg-gray-100 text-gray-500 hover:bg-gray-200 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {error && <p ref={errorRef} role="alert" className="text-xs text-red-500 px-1 pt-1">{error}</p>}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-gray-100">
          <button
            onClick={() => {
              setAddingNew(true);
              setEditingCategory(null);
              setError("");
            }}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-green-50 text-green-600 hover:bg-green-100 transition"
          >
            <Plus className="w-4 h-4" />
            Добави нова категория
          </button>
        </div>
    </Modal>
  );
};

export default CategoryManager;