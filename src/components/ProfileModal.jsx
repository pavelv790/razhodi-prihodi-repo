import { useState } from "react";
import Modal from "./Modal";
import { User, Plus, Check, X, Trash2, Edit2, Download, Copy } from "lucide-react";

const ProfileModal = ({ profiles, activeProfileId, onSwitch, onCreate, onDelete, onRename, onClose, onOpenMerge, onOpenCopy, canClose = true }) => {
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [createError, setCreateError] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");
  const [editError, setEditError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  // Докато тече записът на профил (създаване/преименуване), бутоните са заключени (одит 2026-10, 1А-13)
  const [saving, setSaving] = useState(false);

  const SAVE_FAILED = "Не е записано — проверете свободното място на устройството и опитайте пак.";

  const handleCreate = async () => {
    if (saving) return;
    const trimmed = newName.trim();
    if (!trimmed) { setCreateError("Въведи име на профила."); return; }
    setSaving(true);
    const result = await onCreate(trimmed);
    if (result.reason === "busy") return; // първото извикване още записва — то ще освободи бутона
    setSaving(false);
    if (!result.ok) {
      if (result.reason === "exists") setCreateError("Профил с това име вече съществува.");
      else if (result.reason === "save") setCreateError(`Профилът „${trimmed}“ не е създаден. ${SAVE_FAILED}`);
      return;
    }
    setNewName("");
    setShowCreate(false);
    setCreateError("");
    handleSwitch(result.profile.id);
  };

  const handleRename = async (id) => {
    if (saving) return;
    const trimmed = editName.trim();
    if (!trimmed) { setEditError("Въведи име."); return; }
    setSaving(true);
    const result = await onRename(id, trimmed);
    if (result.reason === "busy") return;
    setSaving(false);
    if (!result.ok) {
      if (result.reason === "exists") setEditError("Профил с това име вече съществува.");
      else if (result.reason === "save") setEditError(`Името не е сменено. ${SAVE_FAILED}`);
      return;
    }
    setEditingId(null);
    setEditName("");
    setEditError("");
  };

  // Изтриването чака записа: при успех потвърждението се затваря, при провал остава със съобщение —
  // нищо не е изтрито (всичко е в една транзакция), одит 2026-10, 1А-12 / 7-09
  const handleDelete = async (p) => {
    if (deleting) return;
    setDeleting(true);
    setDeleteError("");
    let ok = false;
    try {
      ok = await onDelete(p.id);
    } catch { ok = false; }
    setDeleting(false);
    if (!ok) {
      setDeleteError(`Не е изтрит — опитай пак. Профилът „${p.name}“ и данните му са запазени. Проверете свободното място на устройството.`);
      return;
    }
    setConfirmDeleteId(null);
  };

  const handleSwitch = (id) => {
    onSwitch(id);
    onClose();
  };

  return (
    <Modal onClose={canClose ? onClose : undefined} className="bg-blue-50 rounded-2xl shadow-xl w-full max-w-sm max-h-[90dvh] overflow-y-auto">

        {/* Header */}
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-gray-500" />
            <h2 className="text-base font-semibold text-gray-700">Профили</h2>
          </div>
          {canClose && (
            <button onClick={onClose} aria-label="Затвори" className="icon-btn text-gray-400 hover:text-gray-600 transition">
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
        {!canClose && (
          <div className="px-5 pt-3">
            <p className="text-xs text-blue-600 bg-blue-50 rounded-xl px-3 py-2">
              👋 Създайте първи профил, за да продължите.
            </p>
          </div>
        )}

        {/* Profile list */}
        <div className="px-5 py-4 space-y-2 max-h-72 overflow-y-auto">
          {profiles.map((p) => (
            <div key={p.id} className={`rounded-xl border transition ${p.id === activeProfileId ? "border-blue-300 bg-blue-100" : "border-gray-200 bg-white"}`}>
              {editingId === p.id ? (
                <div className="px-3 py-2 space-y-2">
                  <input
                    autoFocus
                    value={editName}
                    onChange={(e) => { setEditName(e.target.value); setEditError(""); }}
                    onKeyDown={(e) => { if (e.key === "Enter") handleRename(p.id); if (e.key === "Escape") { e.preventDefault(); setEditingId(null); setEditError(""); } }}
                    className="w-full px-3 py-1.5 rounded-lg border border-gray-200 text-sm focus:outline-none focus:border-blue-400"
                    placeholder="Ново име..."
                  />
                  {editError && <p className="text-xs text-red-500 break-words">{editError}</p>}
                  <p className="text-xs text-orange-500 bg-orange-50 rounded-lg px-2 py-1.5">
                    ⚠️ Преименуването няма да засегне съществуващите облачни копия. Старите файлове ще останат в Google Drive / Supabase под предишното име. Препоръчваме: направете ново качване след преименуването, за да се създадат копия с новото име, и изтрийте ръчно старите файлове от Google Drive/Supabase, за да не се трупат ненужни копия.
                  </p>
                  <div className="flex gap-2">
                    <button onClick={() => handleRename(p.id)} disabled={saving} className="flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-medium bg-blue-500 text-white hover:bg-blue-600 transition disabled:opacity-50">
                      <Check className="w-3 h-3" /> {saving ? "Запазване…" : "Запази"}
                    </button>
                    <button onClick={() => { setEditingId(null); setEditError(""); }} className="flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-medium bg-gray-100 text-gray-600 hover:bg-gray-200 transition">
                      <X className="w-3 h-3" /> Откажи
                    </button>
                  </div>
                </div>
              ) : confirmDeleteId === p.id ? (
                <div className="px-3 py-2 space-y-2">
                  <p className="text-xs text-red-600 font-medium break-words">⚠️ Изтриване на „{p.name}"? Всички транзакции на този профил ще бъдат изтрити!</p>
                  {deleteError && <p className="text-xs text-red-500 break-words">{deleteError}</p>}
                  <div className="flex gap-2">
                    <button onClick={() => handleDelete(p)} disabled={deleting} className="touch-btn flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-medium bg-red-500 text-white hover:bg-red-600 transition disabled:opacity-50">
                      <Trash2 className="w-3 h-3" /> {deleting ? "Изтриване…" : deleteError ? "Опитай пак" : "Да, изтрий"}
                    </button>
                    <button onClick={() => { setConfirmDeleteId(null); setDeleteError(""); }} disabled={deleting} className="touch-btn flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-medium bg-gray-100 text-gray-600 hover:bg-gray-200 transition disabled:opacity-50">
                      <X className="w-3 h-3" /> Откажи
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-1 px-3 py-2.5">
                  <button onClick={() => handleSwitch(p.id)} title={p.name} className="flex items-center gap-2 flex-1 min-w-0 text-left">
                    <User className={`w-4 h-4 shrink-0 ${p.id === activeProfileId ? "text-blue-500" : "text-gray-400"}`} />
                    <span className={`text-sm font-medium truncate ${p.id === activeProfileId ? "text-blue-700" : "text-gray-700"}`}>{p.name}</span>
                    {p.id === activeProfileId && <span className="text-xs text-blue-500 bg-blue-100 px-2 py-0.5 rounded-full shrink-0">активен</span>}
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button onClick={() => { setEditingId(p.id); setEditName(p.name); setEditError(""); }} aria-label="Редактирай" className="icon-btn p-1.5 rounded-lg text-gray-400 hover:text-blue-500 hover:bg-blue-50 transition">
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    {profiles.length > 1 && (
                      <button onClick={() => { setConfirmDeleteId(p.id); setDeleteError(""); }} aria-label="Изтрий" className="icon-btn p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Създай нов профил */}
        <div className="px-5 pb-5 border-t border-gray-100 pt-3">
          {showCreate ? (
            <div className="space-y-2">
              <input
                autoFocus
                value={newName}
                onChange={(e) => { setNewName(e.target.value); setCreateError(""); }}
                onKeyDown={(e) => { if (e.key === "Enter") handleCreate(); if (e.key === "Escape") { e.preventDefault(); setShowCreate(false); setNewName(""); setCreateError(""); } }}
                className="w-full px-3 py-2 rounded-xl border border-gray-200 text-sm focus:outline-none focus:border-blue-400"
                placeholder="Име на новия профил..."
              />
              {createError && <p className="text-xs text-red-500 break-words">{createError}</p>}
              <div className="flex gap-2">
                <button onClick={handleCreate} disabled={saving} className="flex items-center gap-1 px-4 py-2 rounded-xl text-sm font-medium bg-blue-500 text-white hover:bg-blue-600 transition disabled:opacity-50">
                  <Check className="w-4 h-4" /> {saving ? "Създаване…" : "Създай"}
                </button>
                <button onClick={() => { setShowCreate(false); setNewName(""); setCreateError(""); }} className="flex items-center gap-1 px-4 py-2 rounded-xl text-sm font-medium bg-gray-100 text-gray-600 hover:bg-gray-200 transition">
                  <X className="w-4 h-4" /> Откажи
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <button onClick={() => setShowCreate(true)} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-green-50 text-green-600 hover:bg-green-100 transition">
                <Plus className="w-4 h-4" /> Създай нов профил
              </button>
              {/* Без профил няма къде да се внесат данни — импорт и копиране са след първия профил (одит 2026-10, 7-05, 6-15);
                  копиране има смисъл само при поне два профила — иначе списъкът „От кой профил“ е празен (7-05б) */}
              {profiles.length === 0 ? (
                <p className="text-xs text-gray-500 text-center px-2">
                  След като създадете профил, можете да импортирате данни от резервно копие или да копирате транзакции от друг профил.
                </p>
              ) : (
                <>
                  <button onClick={() => { onClose(); onOpenMerge(); }} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-blue-50 text-blue-600 hover:bg-blue-100 transition">
                    <Download className="w-4 h-4" /> Импортирай данни от резервно копие от друг профил
                  </button>
                  {profiles.length > 1 ? (
                    <button onClick={() => { onClose(); onOpenCopy(); }} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-purple-50 text-purple-600 hover:bg-purple-100 transition">
                      <Copy className="w-4 h-4" /> Копирай транзакции от друг профил
                    </button>
                  ) : (
                    <p className="text-xs text-gray-500 text-center px-2">
                      Копирането на транзакции от друг профил е възможно, когато имате поне два профила.
                    </p>
                  )}
                </>
              )}
            </div>
          )}
        </div>

    </Modal>
  );
};

export default ProfileModal;