import test from 'node:test';
import assert from 'node:assert/strict';
import { PAGE_SIZE, getPage } from '../src/lib/pagination.js';

test('reparte las entradas en páginas de seis elementos', () => {
  const entries = Array.from({ length: 13 }, (_, id) => ({ id }));
  const first = getPage(entries);
  assert.equal(PAGE_SIZE, 6);
  assert.equal(first.items.length, 6);
  assert.equal(first.total, 13);
  assert.equal(first.totalPages, 3);
  assert.equal(getPage(entries, 2).items[0].id, 6);
  assert.equal(getPage(entries, 3).items.length, 1);
});

test('normaliza números de página inválidos o fuera de rango', () => {
  const entries = Array.from({ length: 7 }, (_, id) => ({ id }));
  assert.equal(getPage(entries, 99).page, 2);
  assert.equal(getPage(entries, 0).page, 1);
  assert.equal(getPage(entries, -5).page, 1);
  assert.equal(getPage(entries, NaN).page, 1);
  assert.equal(getPage(entries, 2.9).page, 2);
});

test('una lista vacía siempre es una página válida', () => {
  const state = getPage([], 4);
  assert.equal(state.total, 0);
  assert.equal(state.totalPages, 1);
  assert.equal(state.page, 1);
  assert.deepEqual(state.items, []);
});
