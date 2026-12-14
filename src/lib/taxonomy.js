import { slugify, platformName, platformSlug } from './platforms.js';

const titlePrefix = /^(?:an[aá]lisis|review|impresiones|preview|avance)\s+(?:de\s+)?/i;
const titleSeparator = /\s*[:—–|]\s*/;

export function gameName(entry) {
  const override = entry?.data?.game?.trim?.();
  if (override) return override;
  const title = String(entry?.data?.title ?? '').trim();
  const cleaned = title.replace(titlePrefix, '');
  const [head] = cleaned.split(titleSeparator);
  return (head || cleaned).trim();
}

export function gameSlug(entry) {
  return slugify(gameName(entry));
}

export function gamePath(entry) {
  return `/juegos/${gameSlug(entry)}/`;
}

export function isGameArticle(entry) {
  const data = entry?.data ?? {};
  return Boolean(
    String(data.game ?? '').trim() ||
      (Array.isArray(data.platforms) && data.platforms.length > 0) ||
      String(data.developer ?? '').trim() ||
      String(data.publisher ?? '').trim()
  );
}

export function getGameGroups(entries) {
  const groups = new Map();
  for (const item of entries) {
    if (!isGameArticle(item.entry)) continue;
    const slug = gameSlug(item.entry);
    if (!slug) continue;
    const name = gameName(item.entry) || item.entry.data.title;
    const group = groups.get(slug) ?? { slug, name, items: [], latest: 0, types: new Set() };
    group.items.push(item);
    group.types.add(item.type);
    group.latest = Math.max(group.latest, item.entry.data.date.valueOf());
    groups.set(slug, group);
  }
  return [...groups.values()]
    .map((group) => ({ ...group, types: [...group.types] }))
    .map((group) => ({
      ...group,
      items: group.items
        .slice()
        .sort(
          (a, b) =>
            b.entry.data.date.valueOf() - a.entry.data.date.valueOf() ||
            a.entry.id.localeCompare(b.entry.id)
        )
    }))
    .sort((a, b) => b.latest - a.latest || a.name.localeCompare(b.name, 'es'));
}

export function getPlatformGroups(entries) {
  const groups = new Map();
  for (const item of entries) {
    for (const platform of item.entry.data.platforms ?? []) {
      const slug = platformSlug(platform);
      if (!slug) continue;
      const name = platformName(platform);
      const group = groups.get(slug) ?? { slug, name, items: [], latest: 0, types: new Set() };
      if (!group.items.some((candidate) => candidate.entry.id === item.entry.id && candidate.type === item.type)) {
        group.items.push(item);
        group.types.add(item.type);
        group.latest = Math.max(group.latest, item.entry.data.date.valueOf());
      }
      groups.set(slug, group);
    }
  }
  return [...groups.values()]
    .map((group) => ({ ...group, types: [...group.types] }))
    .map((group) => ({
      ...group,
      items: group.items
        .slice()
        .sort(
          (a, b) =>
            b.entry.data.date.valueOf() - a.entry.data.date.valueOf() ||
            a.entry.id.localeCompare(b.entry.id)
        )
    }))
    .sort((a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name, 'es'));
}
