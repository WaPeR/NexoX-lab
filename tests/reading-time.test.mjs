import test from 'node:test';
import assert from 'node:assert/strict';
import { countWords, readingMinutes, readingTimeLabel } from '../src/lib/reading-time.js';

test('cuenta palabras ignorando marcas de Markdown y enlaces', () => {
  const body = '# Título\n\nUn **texto** con [un enlace](https://ejemplo.es) y `código`.\n\n- Uno\n- Dos';
  assert.equal(countWords(body), 10);
});

test('siempre indica al menos un minuto', () => {
  assert.equal(readingMinutes(''), 1);
  assert.equal(readingMinutes('Una frase corta.'), 1);
  assert.equal(readingTimeLabel(''), '1 min de lectura');
});

test('calcula minutos completos para textos largos', () => {
  const body = Array.from({ length: 450 }, () => 'palabra').join(' ');
  assert.equal(readingMinutes(body), 3);
  assert.equal(readingTimeLabel(body), '3 min de lectura');
});
