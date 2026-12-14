import test from 'node:test';
import assert from 'node:assert/strict';
import { gameName, gameSlug, isGameArticle, getGameGroups, getPlatformGroups } from '../src/lib/taxonomy.js';

const entry = (id, title, date, platforms = ['PC'], extra = {}) => ({
  id,
  data: { title, date: new Date(date), platforms, ...extra }
});

test('deduce el nombre del juego a partir del título', () => {
  assert.equal(gameName(entry('a', 'Duskfade: una aventura entre engranajes', '2026-01-01')), 'Duskfade');
  assert.equal(gameName(entry('b', 'Análisis de Moonlighter 2: The Endless Vault', '2026-01-01')), 'Moonlighter 2');
});

test('respeta el nombre de juego indicado a mano', () => {
  assert.equal(gameName(entry('a', 'Bulk: cartas y máquinas', '2026-01-01', ['PC'], { game: 'BULK' })), 'BULK');
  assert.equal(gameSlug(entry('a', 'Bulk: cartas y máquinas', '2026-01-01', ['PC'], { game: 'BULK' })), 'bulk');
});

test('descarta artículos que no son de un juego concreto', () => {
  assert.equal(isGameArticle(entry('a', 'Bienvenidos a NexoX', '2026-01-01', [])), false);
  assert.equal(isGameArticle(entry('b', 'Tombwater: el Lejano Oeste', '2026-01-01', ['PC'])), true);
});

test('agrupa reviews y previews del mismo juego', () => {
  const games = getGameGroups([
    { entry: entry('review', 'Duskfade: una aventura', '2026-01-01'), type: 'reviews' },
    { entry: entry('preview', 'Duskfade: primeras impresiones', '2026-01-02'), type: 'previews' },
    { entry: entry('other', 'Tombwater: el Lejano Oeste', '2026-01-03'), type: 'reviews' }
  ]);
  assert.equal(games.length, 2);
  assert.equal(games[0].name, 'Tombwater');
  assert.equal(games[1].name, 'Duskfade');
  assert.equal(games[1].items.length, 2);
  assert.deepEqual(games[1].types.sort(), ['previews', 'reviews']);
});

test('agrupa por plataforma sin duplicar publicaciones', () => {
  const platforms = getPlatformGroups([
    { entry: entry('a', 'Juego A: review', '2026-01-01', ['PC', 'PlayStation 5']), type: 'reviews' },
    { entry: entry('b', 'Juego B: noticia', '2026-01-02', ['PC']), type: 'noticias' }
  ]);
  const pc = platforms.find((platform) => platform.slug === 'pc');
  assert.equal(pc.items.length, 2);
  assert.equal(platforms.find((platform) => platform.slug === 'playstation-5').items.length, 1);
});
