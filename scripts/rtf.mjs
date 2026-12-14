// Parser for the original BoP Augment RTF layout, not arbitrary RTF documents.
const windows1252 = new TextDecoder('windows-1252');

export function blockToText(block) {
  let output = '', italic = false, underline = false, skip = 0, uc = 1;
  const format = (nextItalic, nextUnderline) => {
    const previous = italic || underline, next = nextItalic || nextUnderline;
    if (previous !== next) output += next ? '<i>' : '</i>';
    italic = nextItalic; underline = nextUnderline;
  };
  const newline = () => { format(false, false); output += '\n'; };
  const emit = text => { if (skip) skip--; else output += text; };
  const tokens = /\\'([0-9a-f]{2})|\\([a-z]+)(-?\d+)? ?|\\([^])|[^]/gi;
  for (const m of block.matchAll(tokens)) {
    if (m[1]) { emit(windows1252.decode(Uint8Array.of(parseInt(m[1], 16)))); continue; }
    if (m[2]) {
      const [word, param] = [m[2].toLowerCase(), m[3]];
      switch (word) {
        case 'uc': uc = Math.max(0, Number(param) || 0); break;
        case 'u':
          if (param !== undefined) { output += String.fromCharCode(Number(param)); skip = uc; }
          break;
        case 'ul': format(italic, param !== '0'); break;
        case 'ulnone': format(italic, false); break;
        case 'i': format(param !== '0', underline); break;
        case 'par': case 'line': case 'v': newline(); break;
        case 'tab': emit('\t'); break;
        case 'emdash': emit('—'); break;
        case 'endash': emit('–'); break;
        case 'lquote': emit('‘'); break;
        case 'rquote': emit('’'); break;
        case 'ldblquote': emit('“'); break;
        case 'rdblquote': emit('”'); break;
        default: break;
      }
      continue;
    }
    if (m[3]) {
      const symbol = {'~':' ','_':'-','\\':'\\','{':'{','}':'}'}[m[3]];
      if (symbol !== undefined) emit(symbol);
      continue;
    }
    const char = m[0];
    if (char === '}') format(false,false);
    else if (char === '\n' || char === '\x0b') newline();
    else if (char !== '{' && char !== '\r') emit(char);
  }
  format(false,false);
  return output.replace(/\n{3,}/g,'\n\n').replace(/<i><\/i>\s*/g,'').trim();
}

export function parseAugment(rtf) {
  const matches = [...rtf.matchAll(/\\f0\\b\\fs37\\fsmilli18667\s+(PSALM|HYMN)\s+([a-z]\d+|\d+[a-z]?)/gi)];
  const files = new Map(), warnings = [];
  let songs = 0;
  if (!matches.length) warnings.push('No BoP Augment song headings found.');
  for (const [i, match] of matches.entries()) {
    const book = match[1].toUpperCase(), id = match[2].toUpperCase(), key = book + '-' + id;
    const chunk = rtf.slice(match.index, matches[i+1]?.index ?? rtf.length);
    const blocks = [...chunk.matchAll(/\\fs29\\fsmilli14667(.*?)\\fs32(?:\s*\\ulnone\s*)?/gs)];
    if (!blocks.length) { warnings.push('No lyric blocks found for ' + key + '.'); continue; }
    const verses = new Map(), creed = [];
    let last = null, afterLast = false, expectingRefrain = false, refrain = '';
    const append = line => verses.set(last, verses.get(last) + '\n' + line);
    for (const block of blocks) {
      const line = blockToText(block[1]);
      if (!line) continue;
      const number = /^(\d+)\.\s/.exec(line);
      if (number) {
        last = Number(number[1]); verses.set(last,line); afterLast=false; expectingRefrain=false;
      } else if (key === 'HYMN-1') creed.push(line);
      else if (/^After last stanza:?\s*$/i.test(line)) { afterLast=true; expectingRefrain=false; }
      else if (afterLast && last !== null) { append(line); afterLast=false; }
      else if (expectingRefrain) { refrain=line; if (last !== null) append(refrain); expectingRefrain=false; }
      else if (/^Refrain:?\s*$/i.test(line)) expectingRefrain=true;
      else if (/^Refrain:?\s*(.+)$/is.test(line)) {
        refrain = /^Refrain:?\s*(.+)$/is.exec(line)[1].trim() || refrain;
        if (last !== null && refrain) append(refrain);
      } else if (book === 'HYMN' && !verses.size) { last=1; verses.set(last,line); }
      else if (last !== null) append(line);
      else warnings.push('Unnumbered lyric block in ' + key + ': ' + line.slice(0,40));
    }
    if (key === 'HYMN-1') { verses.clear(); if (creed.length) verses.set(1,creed.join('\n')); }
    if (!verses.size) { warnings.push('No verses found for ' + key + '.'); continue; }
    songs++;
    for (const [n,text] of [...verses].sort((a,b) => a[0]-b[0])) if (Number.isSafeInteger(n) && n>0) {
      files.set(key + '-' + n + '.txt',text.trimEnd() + '\n');
    }
  }
  return {files,warnings,songs};
}
