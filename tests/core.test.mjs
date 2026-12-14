import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {loadAssets} from '../scripts/assets.mjs';
import {parseSetlist,makeDeck,available,defaults,filename} from '../web/core.mjs';
import {exportDocument} from '../web/export.mjs';

const assets = await loadAssets(), {catalog} = assets;
test('legacy sample keeps alphanumeric IDs, ranges, repeated songs and blank divider', () => {
  const {entries,warnings} = parseSetlist(assets.example,catalog);
  assert.deepEqual(warnings,[]);
  assert.equal(entries.length,15);
  assert.deepEqual(entries[1],{key:'PSALM-4A',verses:[1,2,3]});
  assert.deepEqual(entries[2],{key:'HYMN-A12',verses:[1,2]});
  assert.equal(entries[3].key,'HYMN-A31');
  assert.equal(entries[9].blank,true);
  assert.equal(entries.filter(e => e.key==='PSALM-110').length,2);
  const deck = makeDeck(entries,catalog);
  assert.equal(deck.slides.filter(s => s.blank).length,1);
  assert.equal(deck.slides.filter(s => s.title.includes('Creed')).length,2);
  assert.equal(deck.songs.filter(s => s.title.includes('Creed')).length,1);
});
test('catalog keeps base priority, explicit augment selection and numeric verse order', () => {
  const example = {main:{10:'ten',2:'two'},augment:{2:'alternate',3:'three'}};
  assert.deepEqual(available(example),[2,3,10]);
  assert.deepEqual(defaults(example),[2,10]);
  const records = { 'HYMN-12':example };
  const {entries} = parseSetlist('h12: 2-3,10',records);
  assert.deepEqual(makeDeck(entries,records).songs[0].texts,['two','three','ten']);
});
test('invalid lines and ranges are flagged; a missing verse is visible and not exported', () => {
  const {entries,warnings} = parseSetlist('not a song\nP 24:9-2\nP 24:1,999',catalog);
  assert.equal(warnings.length,2);
  assert.equal(entries.length,1);
  const deck = makeDeck(entries,catalog);
  assert.equal(deck.songs[0].texts.length,1);
  assert.match(deck.issues[0].message,/999/);
});
test('ZIP exports are editable OpenDocument packages with first, uncompressed mimetype', async () => {
  const {entries} = parseSetlist(assets.example,catalog);
  const deck = makeDeck(entries,catalog);
  for (const kind of ['odp','odt']) {
    const data = await exportDocument(kind,deck,assets,'nodebuffer');
    assert.equal(data.readUInt16LE(8),0);
    assert.equal(data.subarray(30,38).toString(),'mimetype');
    const zip = await JSZip.loadAsync(data,{checkCRC32:true});
    const xml = await zip.file('content.xml').async('string');
    assert.ok(zip.file('styles.xml'));
    assert.ok(zip.file('META-INF/manifest.xml'));
    assert.match(xml,/The Apostles/);
    assert.doesNotMatch(xml,/\{\{[A-Z]+\}\}/);
    if (kind==='odp') assert.equal((xml.match(/<draw:page draw:name=/g)||[]).length,deck.slides.length);
    else assert.equal((xml.match(/<text:h text:style-name=/g)||[]).length,deck.songs.length);
  }
});
test('lyrics escape markup and preserve italics in both documents', async () => {
  const deck = makeDeck([{key:'HYMN-9',verses:[1]}],{'HYMN-9':{main:{1:'R & D <test>\n<i>Italic</i>'},augment:{}}});
  for (const kind of ['odp','odt']) {
    const zip = await JSZip.loadAsync(await exportDocument(kind,deck,assets,'nodebuffer'));
    const xml = await zip.file('content.xml').async('string');
    assert.match(xml,/R &amp; D &lt;test&gt;/);
    assert.match(xml,/text:style-name="(?:T3|Italic)">Italic<\/text:span>/);
  }
  assert.equal(filename('Sunday: 8/9','odp'),'Sunday- 8-9 - Lyrics.odp');
});
