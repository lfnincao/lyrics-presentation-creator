import JSZip from 'jszip';
import { available, defaults, verseText, plain, runs, label, parseSetlist, makeDeck, filename } from './core.mjs';
import { exportDocument } from './export.mjs';

const $ = id => document.getElementById(id);
function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
const BUTTONS = ['odp', 'odt'];
const STORAGE = 'lyrics-creator-setlist-v1';

async function start() {
  const zip = await JSZip.loadAsync(__BUNDLE__, {base64: true});
  const assets = JSON.parse(await zip.file('assets.json').async('string'));
  assets.template = await zip.file('presentation.odp').async('uint8array');
  const {catalog} = assets;
  let entries = [], current = 0, deck, busy = false;
  let picked = new Set();
  let selected = '';
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE));
    if (saved && Array.isArray(saved.entries)) {
      entries = saved.entries.filter(row => row && (row.blank === true ||
        (Object.hasOwn(catalog, row.key) && Array.isArray(row.verses) && row.verses.every(Number.isSafeInteger))));
      $('setlist-name').value = typeof saved.title === 'string' ? saved.title : '';
    }
  } catch { /* Private or file-mode storage can be unavailable. */ }

  const status = message => { $('status').textContent = message; };
  const save = () => {
    try { localStorage.setItem(STORAGE, JSON.stringify({ title: $('setlist-name').value, entries })); }
    catch { /* Export still works without storage. */ }
  };
  const songIndex = Object.keys(catalog).sort((a,b) =>
    label(a).localeCompare(label(b), undefined, {numeric:true})).map(key => {
    const first = available(catalog[key])[0];
    const line = plain(verseText(catalog[key], first) || '').split(/\r?\n/).find(s => s.trim()) || '';
    return { key, title: label(key), line: line.replace(/^\s*\d+[.)]\s*/, '').trim() };
  });
  const normalize = value => value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().trim();
  function refreshResults() {
    const q = normalize($('search').value);
    const shorthand = /^(hymn|hym|hy|h|psalm|ps|p)\s*[:.]?\s*([a-z]?\d+[a-z]?)$/i.exec(q);
    const query = shorthand ? (/^h/.test(shorthand[1]) ? 'hymn ' : 'psalm ') + shorthand[2] : q;
    const results = songIndex.filter(song => normalize(song.title).includes(query) || normalize(song.line).includes(query));
    if (query) results.sort((a,b) => Number(normalize(b.title) === query) - Number(normalize(a.title) === query));
    $('results').replaceChildren(...results.map(song => {
      const option = el('option', song.title + (song.line ? ' · ' + song.line : ''));
      option.value = song.key;
      return option;
    }));
    if (!results.length) {
      const option = el('option','No matching songs'); option.disabled = true; $('results').append(option);
      selected = '';
    } else if (!results.some(song => song.key === selected) || query) {
      selected = results[0].key;
    }
    $('results').value = selected;
    renderPicker(true);
  }
  function verseBoxes(song, isChecked, change, title) {
    const field = el('fieldset'), grid = el('div', undefined, 'verse-grid');
    field.append(el('legend', title), grid);
    for (const verse of available(song)) {
      const check = el('input');
      check.type = 'checkbox'; check.checked = isChecked(verse);
      check.addEventListener('change', () => change(verse, check.checked, check));
      const label = el('label'); label.append(check, document.createTextNode(String(verse))); grid.append(label);
    }
    return field;
  }
  function renderPicker(reset = false) {
    $('picker').replaceChildren();
    if (!selected) return;
    const song = catalog[selected];
    if (reset) picked = new Set(defaults(song));
    const add = el('button','Add ' + label(selected),'primary'); add.type = 'button'; add.disabled = !picked.size;
    const boxes = verseBoxes(song, v => picked.has(v), (v, checked) => {
      checked ? picked.add(v) : picked.delete(v);
      add.disabled = !picked.size;
    }, 'Verses to add');
    const bulk = el('div', undefined, 'actions verse-actions');
    const numbers = available(song);
    const checks = boxes.querySelectorAll('input[type=checkbox]');
    for (const [title, checked] of [['Select all', true], ['Select none', false]]) {
      const button = el('button', title);
      button.type = 'button';
      button.addEventListener('click', () => {
        picked = new Set(checked ? numbers : []);
        for (const check of checks) check.checked = checked;
        add.disabled = !picked.size;
      });
      bulk.append(button);
    }
    boxes.querySelector('.verse-grid').before(bulk);
    add.addEventListener('click', () => append([{key:selected, verses:[...picked].sort((a,b) => a-b)}]));
    $('picker').append(boxes, add);
  }
  function append(rows) {
    if (!rows.length) return;
    const first = entries.length;
    entries.push(...rows);
    refresh(first);
  }
  function refresh(firstItem) {
    deck = makeDeck(entries, catalog);
    if (firstItem !== undefined) {
      const slide = deck.slides.findIndex(slide => slide.item === firstItem);
      if (slide >= 0) current = slide;
    }
    current = Math.min(current, Math.max(0, deck.slides.length - 1));
    renderSetlist();
    renderSlide();
    setButtons();
    save();
    status(entries.length ? entries.length + (entries.length === 1 ? ' entry' : ' entries') +
      ' · ' + deck.slides.length + (deck.slides.length === 1 ? ' slide' : ' slides') +
      (deck.issues.length ? ' · ' + deck.issues.length + (deck.issues.length === 1 ? ' note' : ' notes') + ' below' : '')
      : 'Add a song or paste an existing setlist to get started.');
  }
  function setButtons() {
    $('odp').disabled = busy || !deck.slides.length;
    $('odt').disabled = busy || !deck.songs.length;
  }
  function renderSetlist() {
    const list = $('setlist');
    const focus = document.activeElement?.dataset?.focus;
    const open = new Set([...list.querySelectorAll('details[open]')].map(d => d.dataset.row));
    list.replaceChildren();
    for (const [i,row] of entries.entries()) {
      const name = row.blank ? 'Blank slide' : label(row.key);
      const item = el('li',undefined,'setlist-row'), head = el('div',undefined,'row-head');
      const actions = el('div',undefined,'actions');
      const action = (text, verb, disabled, callback) => {
        const b = el('button',text);
        b.type = 'button'; b.disabled = disabled;
        b.dataset.focus = String(i) + '-' + verb;
        b.setAttribute('aria-label',verb + ' ' + name); b.addEventListener('click',callback);
        actions.append(b); return b;
      };
      const move = to => {
        [entries[i],entries[to]] = [entries[to],entries[i]];
        refresh(to);
        const dest = list.children[to];
        (dest.querySelector('button:not([disabled])') || dest).focus();
      };
      action('↑','Move up',i === 0,() => move(i-1));
      action('↓','Move down',i === entries.length-1,() => move(i+1));
      action('×','Remove',false,() => {
        entries.splice(i,1); refresh(Math.min(i,entries.length-1));
        (list.children[Math.min(i,list.children.length-1)]?.querySelector('button:not([disabled])') || $('blank')).focus();
      });
      head.append(el('b',String(i+1) + '. ' + name),actions); item.append(head);
      if (!row.blank) {
        const detail = el('details'); detail.dataset.row = String(i); detail.open = open.has(String(i));
        detail.append(el('summary','Verses: ' + (row.verses.join(', ') || 'none')));
        detail.append(verseBoxes(catalog[row.key], v => row.verses.includes(v), (v, checked) => {
          row.verses = checked ? [...row.verses,v].sort((a,b) => a-b) : row.verses.filter(n => n !== v);
          refresh(i);
          const boxes = list.children[i].querySelectorAll('input[type=checkbox]');
          boxes[available(catalog[row.key]).indexOf(v)]?.focus();
        },'Edit ' + name));
        item.append(detail);
      }
      for (const issue of deck.issues.filter(issue => issue.item === i)) item.append(el('p',issue.message,'warning row-notice'));
      list.append(item);
    }
    if (focus) [...list.querySelectorAll('button')].find(b => b.dataset.focus === focus)?.focus();
  }
  function renderSlide() {
    const slide = deck.slides[current], pane = $('slide');
    $('prev').disabled = current <= 0;
    $('next').disabled = current + 1 >= deck.slides.length;
    $('position').textContent = slide ? 'Slide ' + (current+1) + ' of ' + deck.slides.length : 'No slides';
    $('slide-note').textContent = slide?.crowded ? 'This slide may be crowded. Check the exported file before presenting.' : '';
    pane.replaceChildren();
    if (!slide || slide.blank) {
      pane.append(el('p', slide ? 'Blank slide' : 'Your slides will appear here.', 'slide-empty'));
      return;
    }
    pane.append(el('p',slide.title,'slide-title'));
    for (const line of slide.lines) {
      const p = el('div',undefined,'slide-line');
      for (const run of runs(line)) p.append(run.italic ? el('em',run.text) : document.createTextNode(run.text));
      pane.append(p);
    }
  }
  async function download(kind) {
    busy = true; setButtons();
    try {
      const blob = await exportDocument(kind, deck, assets);
      const url = URL.createObjectURL(blob);
      const link = el('a'); link.href=url; link.download=filename($('setlist-name').value,kind);
      document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      status('Downloaded ' + link.download + '.');
    } catch (error) {
      status('Could not create the file. ' + error.message);
    } finally { busy = false; setButtons(); }
  }
  $('search').addEventListener('input',refreshResults);
  $('results').addEventListener('change',() => { selected=$('results').value; renderPicker(true); });
  $('blank').addEventListener('click',() => append([{blank:true}]));
  $('setlist-name').addEventListener('input',save);
  $('prev').addEventListener('click',() => { if (current) current--; renderSlide(); });
  $('next').addEventListener('click',() => { if (current < deck.slides.length-1) current++; renderSlide(); });
  $('example').addEventListener('click',() => { $('paste').value=assets.example.trim(); $('paste').focus(); });
  $('paste-add').addEventListener('click',() => {
    const result = parseSetlist($('paste').value,catalog);
    $('paste-notices').replaceChildren(...result.warnings.map(note => el('p',note,'warning')));
    if (result.warnings.length) return;
    if (result.entries.length) {
      append(result.entries);
      $('paste').value = '';
    } else {
      $('paste-notices').append(el('p','Paste at least one setlist line.','hint'));
    }
  });
  for (const kind of BUTTONS) $(kind).addEventListener('click',() => download(kind));
  refreshResults();
  refresh();
}
start().catch(error => { $('status').textContent = 'Unable to load the offline catalog: ' + error.message; });
