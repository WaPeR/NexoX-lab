import test from 'node:test';
import assert from 'node:assert/strict';
import { PAGE_SIZE, getPage, paginationTokens } from '../src/lib/pagination.js';

test('reparte las entradas en páginas de doce elementos', () => {
  const entries = Array.from({ length: 25 }, (_, id) => ({ id }));
  const first = getPage(entries);
  assert.equal(PAGE_SIZE, 12);
  assert.equal(first.items.length, 12);
  assert.equal(first.total, 25);
  assert.equal(first.totalPages, 3);
  assert.equal(getPage(entries, 2).items[0].id, 12);
  assert.equal(getPage(entries, 3).items.length, 1);
});

test('normaliza números de página inválidos o fuera de rango', () => {
  const entries = Array.from({ length: 13 }, (_, id) => ({ id }));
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

test('permite un tamaño de página distinto para el buscador', () => {
  const entries = Array.from({ length: 15 }, (_, id) => ({ id }));
  const state = getPage(entries, 2, 6);
  assert.equal(state.pageSize, 6);
  assert.equal(state.totalPages, 3);
  assert.equal(state.items[0].id, 6);
});

test('la paginación compacta muestra todas las páginas cuando hay pocas', () => {
  assert.deepEqual(paginationTokens(3, 7), [1, 2, 3, 4, 5, 6, 7]);
});

test('la paginación compacta usa puntos suspensivos con muchas páginas', () => {
  assert.deepEqual(paginationTokens(1, 20), [1, 2, 3, 4, '…', 20]);
  assert.deepEqual(paginationTokens(10, 20), [1, '…', 9, 10, 11, '…', 20]);
  assert.deepEqual(paginationTokens(20, 20), [1, '…', 17, 18, 19, 20]);
});
