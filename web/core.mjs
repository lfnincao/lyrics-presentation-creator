export const songKey = (book, id) => book.toUpperCase() + '-' + id.toUpperCase();
export const label = key => (key.startsWith('HYMN') ? 'Hymn ' : 'Psalm ') + key.split('-')[1];
const numeric = (a, b) => a - b;
export function available(song) {
  return [...new Set([...Object.keys(song.main), ...Object.keys(song.augment)].map(Number))].sort(numeric);
}
export function defaults(song) {
  const primary = Object.keys(song.main);
  return (primary.length ? primary : Object.keys(song.augment)).map(Number).sort(numeric);
}
export function verseText(song, verse) {
  return song.main[verse] ?? song.augment[verse];
}
export function plain(text) {
  return text.replace(/<\/?i>/g, '');
}
export function runs(text) {
  let italic = false;
  return text.split(/(<\/?i>)/g).flatMap(part => {
    if (part === '<i>' || part === '</i>') {
      italic = part === '<i>';
      return [];
    }
    return part ? [{text: part, italic}] : [];
  });
}
export function parseSetlist(text, catalog) {
  const entries = [], warnings = [];
  for (const [i, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line) continue;
    if (/^-+$/.test(line)) {
      entries.push({ blank: true });
      continue;
    }
    const match = /^(hymn|hym|hy|h|psalm|ps|p)\s*[:.]?\s*([a-z]\d+|\d+[a-z]?)(.*)$/i.exec(line);
    const warn = message => warnings.push('Line ' + (i + 1) + ': ' + message);
    if (!match) {
      warn('Could not read “' + line + '”. Try P 24:1-3,5.');
      continue;
    }
    const key = songKey(/^h/i.test(match[1]) ? 'HYMN' : 'PSALM', match[2]);
    const song = catalog[key];
    if (!song) {
      warn(label(key) + ' is not in the catalog.');
      continue;
    }
    const tail = match[3].trim().replace(/^[:.,]\s*/, '');
    const verses = [];
    if (tail) {
      if (!/^\d+(?:\s*[-–]\s*\d+)?(?:[\s,;]+\d+(?:\s*[-–]\s*\d+)?)*$/.test(tail)) {
        warn('Could not read verses for ' + label(key) + ': ' + tail);
        continue;
      }
      let badRange = false;
      for (const bit of tail.matchAll(/(\d+)(?:\s*[-–]\s*(\d+))?/g)) {
        const start = Number(bit[1]), end = bit[2] === undefined ? start : Number(bit[2]);
        if (!Number.isSafeInteger(end) || start < 1 || end < start || end - start > 500) {
          warn('Invalid verse or range: ' + bit[0] + '.');
          badRange = true;
          break;
        }
        for (let n = start; n <= end; n++) verses.push(n);
      }
      if (badRange) continue;
    }
    entries.push({ key, verses: tail ? verses : defaults(song) });
  }
  return { entries, warnings };
}
export function makeDeck(entries, catalog) {
  const slides = [], songs = [], issues = [];
  for (const [index, entry] of entries.entries()) {
    if (entry.blank) { slides.push({ title: '', lines: [], item: index, blank: true }); continue; }
    const song = catalog[entry.key];
    if (!song) continue;
    const name = label(entry.key);
    const warn = message => issues.push({ item: index, message });
    const titleFor = verses => entry.key === 'HYMN-1'
      ? "Hymn 1: The Apostles' Creed" : name + ': ' + verses.join(', ');
    const included = [], texts = [];
    let lines = [];
    const title = titleFor(entry.verses);
    const push = (group, heading = title) => {
      const linesWithSpacing = [];
      for (const line of group) {
        if (linesWithSpacing.length && /^\d/.test(line)) linesWithSpacing.push('');
        linesWithSpacing.push(line);
      }
      const crowded = group.length > 10;
      if (crowded) warn('Slide ' + (slides.length + 1) + ' has ' + group.length + ' lyric lines.');
      slides.push({ title: heading, lines: linesWithSpacing, item: index, crowded });
    };
    if (!entry.verses.length) warn('Select at least one verse.');
    for (const number of entry.verses) {
      const text = verseText(song, number);
      if (text === undefined) { warn('Verse ' + number + ' is not available.'); continue; }
      included.push(number);
      texts.push(text);
      const raw = text.split(/\r?\n/);
      const nonempty = list => list.filter(line => line.trim());
      if (entry.key === 'HYMN-1') {
        push(nonempty(raw.slice(0, 9)), titleFor([1]));
        push(nonempty(raw.slice(9)), titleFor([1]));
        break;
      }
      const verse = nonempty(raw);
      if (lines.length && lines.length + verse.length > 10) { push(lines); lines = []; }
      lines.push(...verse);
    }
    if (lines.length) push(lines);
    if (texts.length) songs.push({ title: titleFor(included), texts });
  }
  return { slides, songs, issues };
}
export function filename(title, extension) {
  const safe = title.trim().replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').replace(/[. ]+$/, '').slice(0, 100)
    .replace(/[. ]+$/, '');
  return (safe ? safe + ' - Lyrics' : 'Lyrics') + '.' + extension;
}
