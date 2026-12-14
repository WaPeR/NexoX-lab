const WORDS_PER_MINUTE = 200;

export function countWords(body) {
  const text = String(body ?? '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/^#{1,6}\s+/gm, ' ')
    .replace(/[*_~>#|-]+/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text ? text.split(' ').filter(Boolean).length : 0;
}

export function readingMinutes(body) {
  return Math.max(1, Math.ceil(countWords(body) / WORDS_PER_MINUTE));
}

export function readingTimeLabel(body) {
  return `${readingMinutes(body)} min de lectura`;
}
