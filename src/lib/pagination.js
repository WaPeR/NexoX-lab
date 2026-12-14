export const PAGE_SIZE = 12;

export function getPage(entries, requestedPage = 1, pageSize = PAGE_SIZE) {
  const size = Math.max(1, Math.floor(Number(pageSize)) || PAGE_SIZE);
  const total = entries.length;
  const totalPages = Math.max(1, Math.ceil(total / size));
  const number = Math.floor(Number(requestedPage));
  const page = Math.min(totalPages, Math.max(1, Number.isFinite(number) ? number : 1));
  return {
    items: entries.slice((page - 1) * size, page * size),
    page,
    total,
    totalPages,
    pageSize: size
  };
}

/**
 * Devuelve los números de página visibles y puntos suspensivos cuando hay muchas.
 * Con pocas páginas se muestran todas; con muchas, primera, última y entorno a la actual.
 */
export function paginationTokens(page, totalPages) {
  const total = Math.max(1, Math.floor(Number(totalPages)) || 1);
  const current = Math.min(total, Math.max(1, Math.floor(Number(page)) || 1));
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);

  const visible = new Set([1, total, current - 1, current, current + 1]);
  if (current <= 3) [2, 3, 4].forEach((number) => visible.add(number));
  if (current >= total - 2) [total - 3, total - 2, total - 1].forEach((number) => visible.add(number));

  const numbers = [...visible].filter((number) => number >= 1 && number <= total).sort((a, b) => a - b);
  const tokens = [];
  numbers.forEach((number, index) => {
    if (index > 0 && number - numbers[index - 1] > 1) tokens.push('…');
    tokens.push(number);
  });
  return tokens;
}
