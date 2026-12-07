import test from 'node:test';
import assert from 'node:assert/strict';
import { withBase } from '../src/lib/paths.js';

test('conserva las rutas nuevas del dominio', () => {
  assert.equal(withBase('/reviews/'), '/reviews/');
  assert.equal(withBase('/noticias/un-juego/'), '/noticias/un-juego/');
});

test('adapta las rutas antiguas de GitHub Pages', () => {
  assert.equal(withBase('/NexoX-lab'), '/');
  assert.equal(withBase('/NexoX-lab/images/uploads/a.webp'), '/images/uploads/a.webp');
});

test('normaliza rutas relativas a la raíz', () => {
  assert.equal(withBase('images/uploads/a.webp'), '/images/uploads/a.webp');
  assert.equal(withBase('/images/uploads/a.webp'), '/images/uploads/a.webp');
});

test('no toca enlaces externos, anclas ni consultas', () => {
  for (const value of ['https://nexox.eu', 'http://ejemplo.es', '//cdn.ejemplo.es/a.js', '#latest', '?q=algo']) {
    assert.equal(withBase(value), value);
  }
});

test('respeta las cadenas vacías', () => {
  assert.equal(withBase(''), '');
});
