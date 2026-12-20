import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPublicationDate } from '../src/lib/publication-date.js';

test('formatea fecha y hora en horario de invierno de Madrid', () => {
  assert.equal(formatPublicationDate('2026-12-20T07:00:00.000Z'), '20 de diciembre de 2026, 08:00');
});

test('formatea fecha y hora en horario de verano de Madrid', () => {
  assert.equal(formatPublicationDate('2026-07-01T06:00:00.000Z'), '1 de julio de 2026, 08:00');
});

test('respeta el desfase horario explícito del frontmatter', () => {
  assert.equal(formatPublicationDate('2026-10-27T14:45:00.000+01:00'), '27 de octubre de 2026, 14:45');
});

test('cambia de día al pasar a hora de Madrid', () => {
  assert.equal(formatPublicationDate('2026-12-20T23:30:00.000Z'), '21 de diciembre de 2026, 00:30');
});

test('acepta objetos Date y devuelve cadena vacía para fechas inválidas', () => {
  assert.equal(formatPublicationDate(new Date('2026-01-05T09:05:00.000Z')), '5 de enero de 2026, 10:05');
  assert.equal(formatPublicationDate('no-es-una-fecha'), '');
});
