// Месецът на най-старата транзакция ({ year, month }) или null — за бележката, че осредняването
// обхваща месеци преди първата транзакция (одит 2026-10, 5-10)
export const getFirstMonth = (transactions) => {
  let best = null;
  transactions.forEach((t) => {
    const [, m, y] = t.date.split("/").map(Number);
    const idx = y * 12 + m;
    if (best === null || idx < best) best = idx;
  });
  if (best === null) return null;
  const month = ((best - 1) % 12) + 1;
  return { year: (best - month) / 12, month };
};

export const formatFirstMonth = ({ year, month }) => `${String(month).padStart(2, "0")}/${year}`;
