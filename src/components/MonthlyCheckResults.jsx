import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { formatAmount } from "../utils/formatters";
import { TYPE_LABELS, TYPE_BADGE, ruleTitle, capitalizeFirst } from "../utils/monthlyCheck";

// Резултатите на „Месечна проверка“ за един месец — общи за „Провери сега“ (MonthlyChecksModal) и за
// автоматичния прозорец при отваряне. results — от evaluateChecks (вече подредени).
// onSetSkipped(id, skipped) → Promise<boolean> — „Не очаквам за месеца“ / „Върни“.

const STATUS_STYLE = {
  missing: { icon: "✗", row: "border-red-200 bg-red-50", count: "text-red-600" },
  more: { icon: "⚠", row: "border-orange-200 bg-orange-50", count: "text-orange-600" },
  skipped: { icon: "⏸", row: "border-gray-200 bg-gray-50 opacity-70", count: "text-gray-500" },
  ok: { icon: "✓", row: "border-gray-200 bg-white", count: "text-green-600" },
};

const MonthlyCheckResults = ({ results, monthLabel, onSetSkipped }) => {
  const [expandedId, setExpandedId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");

  const toggleSkipped = async (id, skipped) => {
    if (busyId) return;
    setBusyId(id);
    setError("");
    let saved = false;
    try {
      saved = await onSetSkipped(id, skipped);
    } catch (err) {
      console.error("Грешка при запис на „Не очаквам“", err);
    }
    setBusyId(null);
    if (!saved) setError("Промяната не беше записана — опитайте отново.");
  };

  const missing = results.filter((r) => r.status === "missing").length;

  return (
    <div className="space-y-2">
      {results.length === 0 ? (
        <p className="text-xs text-gray-400 text-center py-4">Няма активни правила за проверка</p>
      ) : (
        <p className={`text-xs font-medium px-1 ${missing ? "text-red-600" : "text-green-600"}`}>
          {missing ? `Липсват ${missing} от ${results.length}` : `${capitalizeFirst(monthLabel)}: всичко е въведено ✓`}
        </p>
      )}
      {error && <p className="text-xs text-red-500 px-1">{error}</p>}

      {results.map((r) => {
        const style = STATUS_STYLE[r.status];
        const open = expandedId === r.rule.id;
        return (
          <div key={r.rule.id} className={`rounded-xl border ${style.row}`}>
            <button
              onClick={() => setExpandedId(open ? null : r.rule.id)}
              className="w-full flex items-center gap-2 px-3 py-2.5 text-left"
            >
              <span className={`w-4 text-sm font-bold ${style.count}`}>{style.icon}</span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${TYPE_BADGE[r.rule.type]}`}>
                    {TYPE_LABELS[r.rule.type]}
                  </span>
                  <span className="text-sm text-gray-700 break-words">{ruleTitle(r.rule)}</span>
                </div>
                {r.status === "more" && (
                  <p className="text-[11px] text-orange-600 mt-0.5">
                    Повече от очакваното{r.duplicateIds.size > 0 ? " — има еднакви дата и сума" : ""}
                  </p>
                )}
                {r.status === "skipped" && (
                  <p className="text-[11px] text-gray-500 mt-0.5">Не очаквам за {monthLabel}</p>
                )}
              </div>
              <span className={`text-xs font-semibold whitespace-nowrap ${style.count}`}>
                {r.count} от {r.rule.minCount}
              </span>
              {open ? <ChevronUp className="w-3.5 h-3.5 text-gray-400" /> : <ChevronDown className="w-3.5 h-3.5 text-gray-400" />}
            </button>

            {open && (
              <div className="px-3 pb-3 space-y-1.5">
                {r.matches.length === 0 ? (
                  <p className="text-xs text-gray-400">Няма транзакции за {monthLabel}</p>
                ) : (
                  <div className="bg-white rounded-lg border border-gray-100 divide-y divide-gray-100">
                    {r.matches.map((t) => (
                      <div key={t.id} className={`flex items-center gap-2 px-2 py-1.5 text-xs ${r.duplicateIds.has(t.id) ? "bg-orange-50" : ""}`}>
                        <span className="text-gray-500 whitespace-nowrap">{t.date.slice(0, 5)}</span>
                        <span className="flex-1 min-w-0 truncate text-gray-600">
                          {r.rule.type === "any" && (
                            <span className={t.type === "expense" ? "text-red-500" : "text-green-600"}>
                              {t.type === "expense" ? "Разход · " : "Приход · "}
                            </span>
                          )}
                          {t.description || <span className="text-gray-400 italic">без описание</span>}
                        </span>
                        <span className="whitespace-nowrap text-gray-700">{formatAmount(t.amount)}</span>
                        {r.duplicateIds.has(t.id) && <span className="text-orange-600 whitespace-nowrap">← еднакви</span>}
                      </div>
                    ))}
                  </div>
                )}
                {r.status === "missing" && (
                  <button
                    onClick={() => toggleSkipped(r.rule.id, true)}
                    disabled={!!busyId}
                    className="touch-btn px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-100 text-gray-600 hover:bg-gray-200 transition disabled:opacity-40"
                  >
                    Не очаквам за {monthLabel}
                  </button>
                )}
                {r.status === "skipped" && (
                  <button
                    onClick={() => toggleSkipped(r.rule.id, false)}
                    disabled={!!busyId}
                    className="touch-btn px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-100 text-gray-600 hover:bg-gray-200 transition disabled:opacity-40"
                  >
                    Върни — очаквам за {monthLabel}
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default MonthlyCheckResults;
