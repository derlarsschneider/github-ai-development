import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  splitMarker, readSplitMarker, chainNext, parseSplit, nextSplitStep, partBody, splitComment,
} from '../lib/split.mjs';
import { AGENT_MARKER } from '../lib/route.mjs';

const p3 = [{ title: 'A', body: 'a' }, { title: 'B', body: 'b' }, { title: 'C', body: 'c' }];

test('split marker is written and read back', () => {
  assert.equal(splitMarker(53), '<!-- ai-split next=53 -->');
  assert.equal(readSplitMarker('x\n<!-- ai-split next=53 -->'), 53);
  assert.equal(readSplitMarker('no marker'), null);
  assert.equal(readSplitMarker(null), null);
});

test('chainNext prefers the state over the marker in the text', () => {
  assert.equal(chainNext({ next: 51 }, '<!-- ai-split next=60 -->'), 51);
  assert.equal(chainNext({}, '<!-- ai-split next=60 -->'), 60);
  assert.equal(chainNext(null, ''), null);
});

test('parseSplit rejects empty lists, blank titles and non-arrays', () => {
  for (const v of [[], [{ title: ' ', body: 'b' }], [{ title: 'T', body: '' }], 'x', {}, [null]]) {
    assert.ok(parseSplit(v).warning, JSON.stringify(v));
  }
});

test('parseSplit accepts parts with title and body, trimmed', () => {
  assert.deepEqual(parseSplit([{ title: ' T ', body: 'B\n' }]), { parts: [{ title: 'T', body: 'B' }] });
});

test('nextSplitStep creates the parts from the last one backwards', () => {
  assert.deepEqual(nextSplitStep(p3, {}), { index: 2, next: null });
  assert.deepEqual(nextSplitStep(p3, { next: 90 }), { index: 2, next: 90 });
  assert.deepEqual(nextSplitStep(p3, { splitCreated: [12] }), { index: 1, next: 12 });
  assert.deepEqual(nextSplitStep(p3, { splitCreated: [12, 11] }), { index: 0, next: 11 });
  assert.equal(nextSplitStep(p3, { splitCreated: [12, 11, 10] }), null);
});

test('partBody names the origin and links the successor', () => {
  const b = partBody({ title: 'T', body: 'B' }, { origin: 7, next: 12, position: 2, total: 3 });
  assert.ok(b.startsWith('B\n\n'));
  assert.match(b, /Part 2 of 3, split from #7\./);
  assert.ok(b.endsWith('<!-- ai-split next=12 -->'));
  assert.doesNotMatch(partBody({ title: 'T', body: 'B' }, { origin: 7, next: null, position: 3, total: 3 }), /ai-split/);
});

test('splitComment lists the parts in order', () => {
  const c = splitComment([11, 12]);
  assert.ok(c.startsWith(AGENT_MARKER));
  assert.ok(c.includes('#11, #12'));
  assert.ok(c.includes('#11 starts when this issue is merged'));
});
