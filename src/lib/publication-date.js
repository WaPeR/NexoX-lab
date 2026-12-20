export const PUBLICATION_TIME_ZONE = 'Europe/Madrid';

function toValidDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

export function formatPublicationDate(value) {
  const date = toValidDate(value);
  if (!date) return '';
  const dateLabel = date.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: PUBLICATION_TIME_ZONE
  });
  const timeLabel = date.toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: PUBLICATION_TIME_ZONE
  });
  return `${dateLabel}, ${timeLabel}`;
}
