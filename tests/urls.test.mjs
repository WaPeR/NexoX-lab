import test from 'node:test';
import assert from 'node:assert/strict';
import { safeHttpUrl } from '../src/lib/urls.js';

test('acepta enlaces http y https absolutos', () => {
  assert.equal(safeHttpUrl('https://store.steampowered.com/app/1/'), 'https://store.steampowered.com/app/1/');
  assert.equal(safeHttpUrl('  http://example.com/juego  '), 'http://example.com/juego');
  assert.equal(safeHttpUrl('HTTPS://EXAMPLE.COM'), 'https://example.com/');
});

test('rechaza esquemas peligrosos y valores no válidos', () => {
  for (const value of [
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'ftp://example.com/archivo',
    'file:///C:/secreto',
    '//example.com/ruta',
    '/ruta-interna/',
    'example.com/sin-esquema',
    'https://',
    ''
  ]) {
    assert.equal(safeHttpUrl(value), null, `debería rechazar ${JSON.stringify(value)}`);
  }
});

test('rechaza credenciales incrustadas en la URL', () => {
  assert.equal(safeHttpUrl('https://usuario:clave@example.com/'), null);
  assert.equal(safeHttpUrl('https://usuario@example.com/'), null);
});

test('solo acepta cadenas', () => {
  for (const value of [null, undefined, 42, {}, [], true]) {
    assert.equal(safeHttpUrl(value), null);
  }
});
