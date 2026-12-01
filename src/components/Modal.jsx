import { useEffect, useRef, useId } from "react";

// Общ прозорец (одит 2026-10, В4-1: 6-04, 6-07, 6-08, 1Б-03в): тъмен фон + карта, която
//  • докато е отворена, не оставя страницата отзад да се върти (общ брояч при два прозореца един върху друг);
//  • е „диалог“ за екранните четци (role/aria-modal; името се взима от първия <h2> в картата);
//  • поема фокуса при отваряне (самата карта — без да изскача клавиатурата), държи Tab вътре и връща
//    фокуса при затваряне;
//  • при Escape вика onClose — само за най-горния прозорец. Без onClose (идва запис, четене, задължителен
//    избор) Escape не прави нищо.
// className е вътрешният вид на картата (ширина, цвят, max-h в dvh, скрол); z — слоят на прозореца.
// Фонът не затваря прозореца при натискане (както преди).

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

let lockCount = 0;
let overflowBefore = "";
const stack = []; // отворените прозорци; реагира само последният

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
    const entry = {};
    stack.push(entry);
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
