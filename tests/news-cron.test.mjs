import test from 'node:test';
import assert from 'node:assert/strict';
import { slotFor } from '../cloudflare/news-cron/worker.js';

test('slotFor asigna cada franja a generar o publicar', () => {
  assert.equal(slotFor(450)?.action, 'generate'); // 07:30
  assert.equal(slotFor(480)?.action, 'publish'); // 08:00
  assert.equal(slotFor(600)?.action, 'publish'); // 10:00
  assert.equal(slotFor(720)?.action, 'publish'); // 12:00
  assert.equal(slotFor(840)?.action, 'publish'); // 14:00
  assert.equal(slotFor(930)?.action, 'generate'); // 15:30
  assert.equal(slotFor(960)?.action, 'publish'); // 16:00
  assert.equal(slotFor(1080)?.action, 'publish'); // 18:00
  assert.equal(slotFor(1200)?.action, 'publish'); // 20:00
  assert.equal(slotFor(1320)?.action, 'publish'); // 22:00
});

test('slotFor admite hasta 6 minutos de retraso y nunca dispara antes de la franja', () => {
  assert.equal(slotFor(444), null);
  assert.equal(slotFor(449), null);
  assert.equal(slotFor(450)?.action, 'generate');
  assert.equal(slotFor(456)?.action, 'generate');
  assert.equal(slotFor(457), null);
  assert.equal(slotFor(599), null);
  assert.equal(slotFor(600)?.action, 'publish');
  assert.equal(slotFor(606)?.action, 'publish');
  assert.equal(slotFor(607), null);
  assert.equal(slotFor(0), null);
  assert.equal(slotFor(540), null);
  assert.equal(slotFor(1380), null);
});
