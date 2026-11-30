import { categoryKey } from "./categoryMatch";

// Вероятни дубликати при „Импортирай от друг профил“ и „Копирай от друг профил“: входяща транзакция е
// дубликат, ако в съществуващите има такава със същата дата, тип и категория (без значение на главни/малки
// букви) и сума с разлика под 0.01. Съществуващите се групират по дата + тип + категория, така че всяка
// входяща се сравнява само с няколко записа, а не с всички — преди проверката беше квадратична и при
// ~5 000 входящи и ~10 000 съществуващи траеше секунди (одит 2026-10, 5-16). Редът на входящите се пази.
// Две еднакви входящи транзакции в един ден (2 кафета по 2.50) и двете са дубликат на една съществуваща —
// потребителят може да ги избере ръчно.
const groupKey = (t) => `${t.date}|${t.type}|${categoryKey(t.category)}`;

export const splitDuplicates = (existing, incoming) => {
  const groups = new Map();
  existing.forEach((e) => {
    const key = groupKey(e);
    const group = groups.get(key);
    if (group) group.push(Number(e.amount));
    else groups.set(key, [Number(e.amount)]);
  });
  const duplicates = [];
  const unique = [];
  incoming.forEach((t) => {
    const amounts = groups.get(groupKey(t));
    const amount = Number(t.amount);
    if (amounts && amounts.some((a) => Math.abs(a - amount) < 0.01)) duplicates.push(t);
    else unique.push(t);
  });
  return { duplicates, unique };
};
