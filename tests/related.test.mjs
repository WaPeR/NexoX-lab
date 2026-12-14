import test from 'node:test';
import assert from 'node:assert/strict';
import { getRelated } from '../src/lib/related.js';

const make = (id, date, platforms = [], genre = '') => ({
  id,
  data: { date: new Date(date), platforms, genre, draft: false }
});

test('prioriza coincidencias de género y plataforma', () => {
  const current = make('actual', '2026-01-10', ['PC'], 'RPG');
  const pools = {
    reviews: [
      current,
      make('genero', '2026-01-01', ['PC'], 'RPG'),
      make('plataforma', '2026-01-02', ['PC'], 'Acción'),
      make('otro', '2026-01-03', ['Switch'], 'Puzzle')
    ],
    noticias: [make('noticia', '2026-01-04', ['PC'], 'RPG')],
    previews: []
  };
  const related = getRelated(current, 'reviews', pools, 3);
  assert.deepEqual(related.map(({ entry }) => entry.id), ['genero', 'noticia', 'plataforma']);
});

test('nunca incluye el propio artículo ni borradores', () => {
  const current = make('actual', '2026-01-10', ['PC'], 'RPG');
  const pools = {
    reviews: [current, { ...make('borrador', '2026-01-02', ['PC'], 'RPG'), data: { ...make('borrador', '2026-01-02', ['PC'], 'RPG').data, draft: true } }],
    noticias: [],
    previews: []
  };
  assert.deepEqual(getRelated(current, 'reviews', pools, 3), []);
});

test('rellena con lo más reciente cuando faltan coincidencias', () => {
  const current = make('actual', '2026-01-10', ['PC'], 'RPG');
  const pools = {
    reviews: [current],
    noticias: [make('antiguo', '2026-01-01', ['Switch'], 'Puzzle')],
    previews: [make('reciente', '2026-01-09', ['Xbox'], 'Acción')]
  };
  const related = getRelated(current, 'reviews', pools, 3);
  assert.deepEqual(related.map(({ entry }) => entry.id), ['reciente', 'antiguo']);
});
