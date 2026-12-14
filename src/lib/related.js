const normalize = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

function platformSet(value) {
  return new Set((Array.isArray(value) ? value : []).map(normalize).filter(Boolean));
}

function genreSet(value) {
  return new Set(String(value ?? '').split(/[,;/|]+/).map(normalize).filter(Boolean));
}

function overlap(values, reference) {
  return [...values].filter((value) => reference.has(value)).length;
}

/**
 * Busca contenido relacionado por plataformas y género, con relleno cronológico.
 * `pools` es un objeto { reviews, noticias, previews } con arrays de entradas.
 */
export function getRelated(current, currentType, pools, limit = 3) {
  const currentPlatforms = platformSet(current.data.platforms);
  const currentGenres = genreSet(current.data.genre);
  const candidates = [];

  for (const [type, entries] of Object.entries(pools)) {
    for (const entry of entries) {
      if (entry.data.draft) continue;
      if (type === currentType && entry.id === current.id) continue;
      const platforms = overlap(platformSet(entry.data.platforms), currentPlatforms);
      const genres = overlap(genreSet(entry.data.genre), currentGenres);
      const score = platforms * 2 + genres * 3 + (type === currentType ? 1 : 0);
      candidates.push({
        entry,
        type,
        score,
        date: entry.data.date.valueOf()
      });
    }
  }

  candidates.sort(
    (a, b) =>
      b.score - a.score ||
      b.date - a.date ||
      `${a.type}/${a.entry.id}`.localeCompare(`${b.type}/${b.entry.id}`)
  );

  const selected = [];
  const seen = new Set();
  const add = (candidate) => {
    const key = `${candidate.type}/${candidate.entry.id}`;
    if (seen.has(key) || selected.length >= limit) return;
    seen.add(key);
    selected.push(candidate);
  };

  candidates.filter((candidate) => candidate.score > 0).forEach(add);
  if (selected.length < limit) {
    candidates
      .slice()
      .sort((a, b) => b.date - a.date || `${a.type}/${a.entry.id}`.localeCompare(`${b.type}/${b.entry.id}`))
      .forEach(add);
  }

  return selected;
}
