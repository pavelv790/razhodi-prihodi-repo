// Суми на транзакциите по тип, категория, година и месец — едно обхождане, после готови числа.
// Без това всяка клетка в Excel отчета и в „Месечна статистика“ обхожда всички транзакции (одит 2026-10, 5-20).
// Сумите се събират в реда на транзакциите, от 0 — същите числа като при филтриране и събиране за всяка клетка.
export const buildMonthSums = (transactions) => {
  const byCategory = new Map(); // тип → категория → "година-месец" → сума
  const byType = new Map(); // тип → "година-месец" → сума

  const add = (map, key, amount) => map.set(key, (map.get(key) ?? 0) + amount);

  transactions.forEach((t) => {
    const [, month, year] = t.date.split("/").map(Number);
    const key = `${year}-${month}`;
    const amount = Number(t.amount);

    if (!byCategory.has(t.type)) byCategory.set(t.type, new Map());
    const categories = byCategory.get(t.type);
    if (!categories.has(t.category)) categories.set(t.category, new Map());
    add(categories.get(t.category), key, amount);

    if (!byType.has(t.type)) byType.set(t.type, new Map());
    add(byType.get(t.type), key, amount);
  });

  return {
    // Сума на категория за месец (0, ако няма транзакции)
    category: (type, category, year, month) =>
      byCategory.get(type)?.get(category)?.get(`${year}-${month}`) ?? 0,
    // Сума на всички категории от типа за месец (0, ако няма транзакции)
    total: (type, year, month) => byType.get(type)?.get(`${year}-${month}`) ?? 0,
  };
};

// Средна месечна сума за `rollingMonths` месеца до (и включително) целевия — категория или (без category) целия тип
export const rollingAverage = (sums, type, category, targetYear, targetMonth, rollingMonths) => {
  let total = 0;
  for (let i = 0; i < rollingMonths; i++) {
    let mo = targetMonth - i, yr = targetYear;
    while (mo <= 0) { mo += 12; yr--; }
    total += category === null ? sums.total(type, yr, mo) : sums.category(type, category, yr, mo);
  }
  return total / rollingMonths;
};
