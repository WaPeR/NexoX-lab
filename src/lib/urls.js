const allowedProtocols = new Set(['http:', 'https:']);

/**
 * Devuelve la URL normalizada si es un enlace http(s) absoluto y seguro.
 * Rechaza esquemas como javascript:, credenciales incrustadas y valores vacíos.
 */
export function safeHttpUrl(value) {
  if (typeof value !== 'string') return null;
  const input = value.trim();
  if (!/^https?:\/\//i.test(input)) return null;
  try {
    const url = new URL(input);
    if (!allowedProtocols.has(url.protocol) || !url.hostname || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}
