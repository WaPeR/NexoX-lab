import test from 'node:test';
import assert from 'node:assert/strict';
import { getYouTubeId } from '../src/lib/youtube.js';

const id = 'dQw4w9WgXcQ';

test('extrae el identificador de los formatos habituales de YouTube', () => {
  for (const url of [
    `https://www.youtube.com/watch?v=${id}`,
    `https://youtube.com/watch/?v=${id}`,
    `https://youtu.be/${id}`,
    `https://www.youtube.com/shorts/${id}`,
    `https://www.youtube.com/embed/${id}`,
    `https://www.youtube.com/live/${id}`,
    `https://www.youtube-nocookie.com/embed/${id}`,
    `https://m.youtube.com/watch?v=${id}&t=30s`
  ]) {
    assert.equal(getYouTubeId(url), id, url);
  }
});

test('rechaza enlaces de otros dominios o sin identificador válido', () => {
  for (const url of [
    'https://vimeo.com/123456',
    `https://youtube.com.ejemplo.es/watch?v=${id}`,
    'https://www.youtube.com/watch?v=corto',
    'https://youtu.be/',
    'https://www.youtube.com/playlist?list=PL123',
    'https://www.youtube.com/watch'
  ]) {
    assert.equal(getYouTubeId(url), null, url);
  }
});

test('rechaza protocolos incompatibles y credenciales incrustadas', () => {
  assert.equal(getYouTubeId(`javascript:alert('${id}')`), null);
  assert.equal(getYouTubeId(`ftp://youtube.com/watch?v=${id}`), null);
  assert.equal(getYouTubeId(`https://usuario:clave@youtube.com/watch?v=${id}`), null);
});

test('admite valores vacíos o ausentes', () => {
  for (const value of ['', '   ', null, undefined]) {
    assert.equal(getYouTubeId(value), null);
  }
});
