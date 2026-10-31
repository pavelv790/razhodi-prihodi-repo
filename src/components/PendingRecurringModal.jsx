import { useState, useRef } from "react";
import { X, RefreshCw } from "lucide-react";
import { MAX_AMOUNT, MAX_AMOUNT_MESSAGE } from "../utils/formatters";

const PendingRecurringModal = ({ pendingItems, onConfirm, onClose, onSkipAll }) => {
  const [selected, setSelected] = useState(
    pendingItems.map((_, i) => i)
  );

  const [amounts, setAmounts] = useState(
    Object.fromEntries(pendingItems.map((item, i) => [i, item.variableAmount ? "" : String(item.amount)]))
  );

  const toggle = (i) => {
    setSelected((prev) =>
      prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i]
    );
  };

  const selectAll = () => setSelected(pendingItems.map((_, i) => i));
  const deselectAll = () => setSelected([]);

  const hasInvalidAmount = selected.some((i) => {
    const item = pendingItems[i];
    if (!item.variableAmount) return false;
    const val = parseFloat(amounts[i]);
    // след закръгляне до цент сумата не бива да става 0 (напр. 0.004)
    return !amounts[i] || isNaN(val) || val <= 0 || val > MAX_AMOUNT || parseFloat(val.toFixed(2)) <= 0;
  });
  const hasTooBigAmount = selected.some((i) => {
    const item = pendingItems[i];
    return item.variableAmount && parseFloat(amounts[i]) > MAX_AMOUNT;
  });

  // Докато тече записът, бутоните са изключени — второ натискане не добавя пак (одит 2026-10, 1Б-02).
  // Ref-ът спира и клик преди следващия рендер, state-ът изключва бутоните.
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const runBusy = async (fn) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      console.error("Грешка при добавяне на чакащите транзакции", err);
    }
    busyRef.current = false;
    setBusy(false);
  };

  const handleConfirm = () => {
    if (hasInvalidAmount) return;
    const toAdd = selected.map((originalIndex) => {
      const item = pendingItems[originalIndex];
      return {
        ...item,
        amount: item.variableAmount ? parseFloat(parseFloat(amounts[originalIndex]).toFixed(2)) : item.amount,
      };
    });
    runBusy(() => onConfirm(toAdd));
  };
  // „Затвори“/„×“ само отлагат (одит 2026-10, 4-07); „Пропусни всички“ пита и тогава маркира всички като видяни
  const handleClose = () => runBusy(onClose);
  const handleSkipAll = () => {
    if (busyRef.current) return;
    onSkipAll(() => runBusy(() => onConfirm([])));
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-blue-50 rounded-2xl shadow-xl w-full max-w-sm max-h-[85vh] flex flex-col">

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 flex-shrink-0">
          <div className="flex items-center gap-2">
            <RefreshCw className="w-4 h-4 text-gray-500" />
            <h2 className="text-base font-semibold text-gray-700">Чакащи транзакции</h2>
          </div>
          <button onClick={handleClose} disabled={busy} className="p-1.5 rounded-lg hover:bg-gray-100 transition disabled:opacity-40">
            <X className="w-4 h-4 text-gray-500" />
          </button>
        </div>

        <div className="px-5 py-3 flex-shrink-0">
          <p className="text-xs text-gray-500 mb-3">
            Имате <strong>{pendingItems.length}</strong> чакащи повтарящи се транзакции. Изберете кои да добавите.
          </p>
          <p className="text-xs text-gray-400 mb-3">
            „Затвори“ само отлага — ще бъдат предложени пак при следващо отваряне на приложението или в нов ден. „Пропусни всички“ ги пропуска завинаги.
          </p>
          <div className="flex gap-2">
            <button onClick={selectAll} className="text-xs px-2 py-1 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 transition">
              Избери всички
            </button>
            <button onClick={deselectAll} className="text-xs px-2 py-1 rounded-lg bg-gray-100 text-gray-600 hover:bg-gray-200 transition">
              Откажи всички
            </button>
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto px-5 space-y-1.5 pb-3">
          {pendingItems.map((item, i) => (
            <label key={i}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl border cursor-pointer transition ${
                selected.includes(i) ? "border-blue-300 bg-blue-50" : "border-gray-200 bg-white"
              }`}
            >
              <input type="checkbox" checked={selected.includes(i)} onChange={() => toggle(i)}
                className="accent-blue-500 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-gray-700 truncate">{item.category}</p>
                {item.variableAmount && (
                  <p className="text-xs text-gray-400">{item.date}</p>
                )}
                {item.variableAmount ? (
                  <div className="mt-1 flex items-center gap-1.5">
                    <input
                      type="number"
                      placeholder="Въведи сума в EUR..."
                      value={amounts[i]}
                      onChange={(e) => setAmounts((prev) => ({ ...prev, [i]: e.target.value }))}
                      onClick={(e) => e.stopPropagation()}
                      min="0"
                      step="0.01"
                      className="flex-1 border border-blue-200 rounded-lg px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-blue-300"
                    />
                    <span className="text-xs text-gray-400 flex-shrink-0">EUR</span>
                  </div>
                ) : (
                  <p className="text-xs text-gray-400">{item.date} · {Number(item.amount).toFixed(2)} EUR</p>
                )}
                {item.description && <p className="text-xs text-gray-400 italic truncate">{item.description}</p>}
              </div>
              <span className={`text-xs px-2 py-0.5 rounded-full flex-shrink-0 ${
                item.type === "expense" ? "bg-red-100 text-red-600" : "bg-green-100 text-green-600"
              }`}>
                {item.type === "expense" ? "Разход" : "Приход"}
              </span>
            </label>
          ))}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-gray-100 flex-shrink-0 flex flex-col gap-2">
          {hasInvalidAmount && (
            <p className="text-xs text-red-500 px-1">
              ⚠️ {hasTooBigAmount ? MAX_AMOUNT_MESSAGE : "Въведете валидна сума за всички избрани транзакции с променлива сума."}
            </p>
          )}
          <button onClick={handleConfirm} disabled={busy || selected.length === 0 || hasInvalidAmount}
            className="w-full px-4 py-2.5 rounded-xl text-sm font-medium bg-emerald-500 text-white hover:bg-emerald-600 transition disabled:opacity-40">
            {busy ? "Добавяне…" : `Добави избраните (${selected.length})`}
          </button>
          <div className="flex gap-2">
            <button onClick={handleClose} disabled={busy}
              className="flex-1 px-4 py-2.5 rounded-xl text-sm font-medium bg-gray-100 text-gray-600 hover:bg-gray-200 transition disabled:opacity-40">
              Затвори
            </button>
            <button onClick={handleSkipAll} disabled={busy}
              className="flex-1 px-4 py-2.5 rounded-xl text-sm font-medium bg-white text-red-600 border border-red-200 hover:bg-red-50 transition disabled:opacity-40">
              Пропусни всички
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PendingRecurringModal;