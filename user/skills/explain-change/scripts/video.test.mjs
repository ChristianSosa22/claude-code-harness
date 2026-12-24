import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkScript, readWav, timeline, writeWav } from './video.mjs';

test('a line starts after the one before it and its gap', () => {
  const { timed, total } = timeline([{ id: 'a1', text: 'x', gap: 1 }, { id: 'a2', text: 'y' }], [2, 3]);
  assert.deepEqual(timed.map(({ start, end }) => [start, end]), [[0.5, 2.5], [3.5, 6.5]]);
  assert.equal(total.toFixed(2), '6.82');
});

test('a script with a bad id, a repeated id, no text, or no lines is refused with the reason', () => {
  const refuse = (lines, reason) => assert.throws(() => checkScript({ lines }), reason);
  refuse([{ id: 'intro', text: 'x' }], /"intro"/);
  refuse([{ id: 'a1', text: 'x' }, { id: 'a1', text: 'y' }], /twice/);
  refuse([{ id: 'a1', text: ' ' }], /no text/);
  refuse([], /no lines/);
});

test('the samples of a WAV file survive a write and a read', () => {
  const samples = Buffer.from([1, 0, 2, 0, 3, 0]);
  const read = readWav(writeWav(22050, samples));
  assert.deepEqual({ ...read, samples: [...read.samples] }, { channels: 1, rate: 22050, bits: 16, samples: [...samples] });
});
