import { X, ClipboardCheck, Plus } from "lucide-react";
import MonthlyCheckResults from "./MonthlyCheckResults";

// Автоматичният прозорец на „Месечна проверка“ при отваряне (App.jsx решава кога): резултатите за
// предходния месец. results се смятат наново при всяка промяна, затова „Не очаквам“ се вижда веднага.
// „Добави транзакция“ и „Разбрах“ затварят до следващия ден; „Правила“ отваря „Месечна проверка“.
const MonthlyCheckPrompt = ({ results, monthLabel, onSetSkipped, onAddTransaction, onOpenRules, onClose }) => (
  <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
    <div className="bg-blue-50 rounded-2xl shadow-xl w-full max-w-md max-h-[85vh] flex flex-col">
      <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 flex-shrink-0">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="w-4 h-4 text-gray-500" />
          <h2 className="text-base font-semibold text-gray-700">Проверка за {monthLabel}</h2>
        </div>
        <button onClick={onClose} title="Затвори" className="p-1.5 rounded-lg hover:bg-gray-100 transition">
          <X className="w-4 h-4 text-gray-500" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-3 space-y-3">
        <p className="text-xs text-gray-500">
          Според правилата в „Месечна проверка“ за {monthLabel} липсват транзакции. Натиснете ред, за да видите
          намерените. Ако нещо законно липсва (напр. неплатен наем), изберете „Не очаквам“ — правилото няма да
          напомня повече за този месец.
        </p>
        <MonthlyCheckResults results={results} monthLabel={monthLabel} onSetSkipped={onSetSkipped} />
        <button onClick={onOpenRules} className="text-xs text-teal-600 hover:underline px-1">
          Промени правилата
        </button>
      </div>

      <div className="px-5 py-4 border-t border-gray-100 flex-shrink-0 flex gap-2">
        <button
          onClick={onAddTransaction}
          className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium bg-emerald-500 text-white hover:bg-emerald-600 transition"
        >
          <Plus className="w-4 h-4" /> Добави транзакция
        </button>
        <button
          onClick={onClose}
          className="flex-1 px-4 py-2.5 rounded-xl text-sm font-medium bg-gray-100 text-gray-600 hover:bg-gray-200 transition"
        >
          Разбрах
        </button>
      </div>
    </div>
  </div>
);

export default MonthlyCheckPrompt;
