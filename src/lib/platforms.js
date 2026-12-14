export const PLATFORMS = Object.freeze([
  'PC',
  'PlayStation 5',
  'PlayStation 4',
  'Xbox Series X|S',
  'Xbox One',
  'Nintendo Switch',
  'Nintendo Switch 2',
  'Android',
  'iOS'
]);

export function slugify(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function platformSlug(value) {
  return slugify(value);
}

export function platformPath(value) {
  return `/plataformas/${platformSlug(value)}/`;
}

export function platformName(value) {
  const normalized = slugify(value);
  return PLATFORMS.find((platform) => slugify(platform) === normalized) ?? String(value ?? '').trim();
}
