import { useEffect, useRef, useId } from "react";
import { modalStack } from "../utils/modalStack";

// Общ прозорец (одит 2026-10, В4-1: 6-04, 6-07, 6-08, 1Б-03в): тъмен фон + карта, която
//  • докато е отворена, не оставя страницата отзад да се върти (общ брояч при два прозореца един върху друг);
//  • е „диалог“ за екранните четци (role/aria-modal; името се взима от първия <h2> в картата);
//  • поема фокуса при отваряне (самата карта — без да изскача клавиатурата), държи Tab вътре и връща
//    фокуса при затваряне;
//  • при Escape вика onClose — само за най-горния прозорец. Без onClose (идва запис, четене, задължителен
//    избор) Escape не прави нищо.
//  • „Назад“ (Android, жест на iPhone, бутон на браузъра) затваря най-горния прозорец (6-14, В4-3) —
//    виж коментара при ignorePops по-долу; без onClose „Назад“ не прави нищо (както Escape).
// className е вътрешният вид на картата (ширина, цвят, max-h в dvh, скрол); z — слоят на прозореца.
// Фонът не затваря прозореца при натискане (както преди).

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

let lockCount = 0;
let overflowBefore = "";
const stack = modalStack; // отворените прозорци; реагира само последният

// „Назад“ (Android, жест на iPhone, бутонът на браузъра) затваря най-горния прозорец (одит 2026-10, 6-14).
// Всеки отворен прозорец добавя един запис в историята (`history.pushState({ modalDepth })`, адресът не се
// променя); „Назад“ го маха и вика onClose на прозореца. Когато прозорецът се затвори по друг начин
// (бутон, Escape), записът се маха тихо с history.go(-N) — едно обръщане за всички затворени в същия момент;
// popstate от него се прескача (ignorePops). Прозорец без onClose (идва запис) пази записа — „Назад“ не
// прави нищо, записът се връща на мястото си (reconcile). Същото се прави и след прескочено popstate:
// ако друг прозорец се е отворил, докато записът на затворения още е бил в историята, връщането е
// изтрило и неговия запис (Р-01).
let ignorePops = 0;
let pendingBack = 0;
let pendingBackTimer = null;

const scheduleBack = () => {
  pendingBack++;
  if (pendingBackTimer) return;
  pendingBackTimer = setTimeout(() => {
    const n = pendingBack;
    pendingBack = 0;
    pendingBackTimer = null;
    ignorePops++;
    history.go(-n);
  }, 0);
};

// Записите в историята са колкото отворените прозорци
const reconcile = () => {
  stack.forEach((entry) => { entry.popped = false; });
  let depth = history.state?.modalDepth ?? 0;
  while (depth < stack.length) {
    depth++;
    history.pushState({ modalDepth: depth }, "");
  }
};

const onPopState = (e) => {
  if (ignorePops > 0) {
    ignorePops--;
    // Тихото връщане може да е изтрило записа на прозорец, отворен точно тогава (Р-01) — историята се
    // привежда в ред и тук, не само при „Назад“
    setTimeout(reconcile, 100);
    return;
  }
  if (stack.length === 0) return;
  const depth = typeof e.state?.modalDepth === "number" ? e.state.modalDepth : 0;
  if (depth >= stack.length) return; // „Напред“ — не се пипа
  for (let i = stack.length - 1; i >= depth; i--) {
    const entry = stack[i];
    if (!entry.onCloseRef.current) break; // не се затваря сега — записът се връща
    entry.popped = true;
    entry.onCloseRef.current();
  }
  // след затварянето (или отказа на прозореца) историята се привежда в ред
  setTimeout(reconcile, 100);
};

if (typeof window !== "undefined") {
  // След презареждане с отворен прозорец текущият запис още носи белега му — маха се
  if (typeof window.history.state?.modalDepth === "number") window.history.replaceState(null, "");
  if (window.__modalPopHandler) window.removeEventListener("popstate", window.__modalPopHandler); // горещо презареждане (dev)
  window.__modalPopHandler = onPopState;
  window.addEventListener("popstate", onPopState);
}

const Modal = ({ onClose, z = "z-50", className = "", role = "dialog", label, busy, children }) => {
  const cardRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const id = useId();

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // Страницата отзад не се върти
  useEffect(() => {
    if (lockCount === 0) {
      overflowBefore = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    lockCount++;
    return () => {
      lockCount--;
      if (lockCount === 0) document.body.style.overflow = overflowBefore;
    };
  }, []);

  // Име на диалога от заглавието
  useEffect(() => {
    const card = cardRef.current;
    if (!card || label) return;
    const heading = card.querySelector("h2");
    if (!heading) return;
    if (!heading.id) heading.id = `${id}-title`;
    card.setAttribute("aria-labelledby", heading.id);
  }, [id, label]);

  // Фокус, Tab и Escape
  useEffect(() => {
    const card = cardRef.current;
    if (!card) return undefined;
    const previous = document.activeElement;
    const entry = { onCloseRef, popped: false };
    stack.push(entry);
    history.pushState({ modalDepth: stack.length }, "");
    if (!card.contains(document.activeElement)) card.focus({ preventScroll: true });

    const onKeyDown = (e) => {
      if (stack[stack.length - 1] !== entry) return;
      if (e.key === "Escape") {
        if (e.defaultPrevented || !onCloseRef.current) return;
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab") return;
      const items = [...card.querySelectorAll(FOCUSABLE)].filter((el) => el.getClientRects().length > 0);
      const active = document.activeElement;
      if (items.length === 0) {
        e.preventDefault();
        card.focus({ preventScroll: true });
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (!card.contains(active) || active === card) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      const index = stack.indexOf(entry);
      if (index !== -1) stack.splice(index, 1);
      if (!entry.popped) scheduleBack(); // затворен с бутон/Escape — записът в историята се маха тихо
      // Фокусът се връща там, откъдето е отворен прозорецът — освен ако междувременно е отишъл другаде
      const active = document.activeElement;
      if ((active === document.body || card.contains(active)) && previous && document.contains(previous) && previous.focus) {
        previous.focus({ preventScroll: true });
      }
    };
  }, []);

  return (
    <div className={`fixed inset-0 bg-black/40 flex items-center justify-center p-4 ${z}`}>
      <div
        ref={cardRef}
        role={role}
        aria-modal="true"
        aria-label={label}
        aria-busy={busy || undefined}
        tabIndex={-1}
        className={`${className} outline-none overscroll-contain`}
      >
        {children}
      </div>
    </div>
  );
};

export default Modal;
