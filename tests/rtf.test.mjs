import test from 'node:test';
import assert from 'node:assert/strict';
import {blockToText,parseAugment} from '../scripts/rtf.mjs';

test('Augment importer decodes Unicode, CP1252 and emphasis', () => {
  assert.equal(blockToText(String.raw`1. Caf\'e9 \u8217? \i italic\i0\line next`),'1. Café ’ <i>italic</i>\nnext');
});
test('Augment importer preserves alphanumeric songs, refrains and Creed', () => {
  const input = String.raw`{\rtf1\ansi
\f0\b\fs37\fsmilli18667 HYMN A12
\fs29\fsmilli14667 1. Start\fs32
\fs29\fsmilli14667 Refrain:\fs32
\fs29\fsmilli14667 Echo\fs32
\fs29\fsmilli14667 2. Last\fs32
\fs29\fsmilli14667 After last stanza:\fs32
\fs29\fsmilli14667 End\fs32
\f0\b\fs37\fsmilli18667 HYMN 1
\fs29\fsmilli14667 Creed line\fs32}`;
  const {files,warnings,songs}=parseAugment(input);
  assert.equal(songs,2);
  assert.deepEqual(warnings,[]);
  assert.equal(files.get('HYMN-A12-1.txt'),'1. Start\nEcho\n');
  assert.equal(files.get('HYMN-A12-2.txt'),'2. Last\nEnd\n');
  assert.equal(files.get('HYMN-1-1.txt'),'Creed line\n');
  assert.equal(parseAugment('plain text').files.size,0);
});
