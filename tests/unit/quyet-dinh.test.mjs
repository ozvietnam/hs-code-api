import test from 'node:test';
import assert from 'node:assert';
import { hoi, nextPacificMidnight } from '../../lib/quyet-dinh.js';

test('nextPacificMidnight returns future timestamp', () => {
  const now = Date.now();
  const next = nextPacificMidnight(now);
  assert.ok(next > now);
});

test('hoi returns null when no GEMINI_FREE_KEYS configured', async () => {
  const oldKeys = process.env.GEMINI_FREE_KEYS;
  delete process.env.GEMINI_FREE_KEYS;
  try {
    const res = await hoi('test input', [{ id: '1', text: 'test?', type: 'noul' }]);
    assert.strictEqual(res, null);
  } finally {
    if (oldKeys !== undefined) process.env.GEMINI_FREE_KEYS = oldKeys;
  }
});
