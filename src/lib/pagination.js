export const PAGE_SIZE = 6;

export function getPage(entries, requestedPage = 1) {
  const total = entries.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const number = Math.floor(Number(requestedPage));
  const page = Math.min(totalPages, Math.max(1, Number.isFinite(number) ? number : 1));
  return { items: entries.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), page, total, totalPages };
}
