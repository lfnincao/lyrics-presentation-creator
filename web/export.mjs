import JSZip from 'jszip';
import { runs } from './core.mjs';

const types = {odp: 'application/vnd.oasis.opendocument.presentation', odt: 'application/vnd.oasis.opendocument.text'};
const entities = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'};
export const escapeXml = text => text.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '')
  .replace(/[&<>"']/g, char => entities[char]);
const fill = (template, fields) => template.replace(/\{\{([A-Z]+)\}\}/g, (_, key) => fields[key]);
const span = (text, style) => '<text:span text:style-name="' + style + '">' + escapeXml(text) + '</text:span>';
const paragraph = (content, style) => '<text:p text:style-name="' + style + '">' + content + '</text:p>';

export async function exportDocument(kind, deck, assets, type = 'blob') {
  const zip = new JSZip();
  zip.file('mimetype', types[kind], {compression: 'STORE'});
  if (kind === 'odp') {
    const template = await JSZip.loadAsync(assets.template);
    for (const entry of Object.values(template.files)) {
      if (!entry.dir && !['mimetype', 'content.xml'].includes(entry.name)) {
        zip.file(entry.name, await entry.async('uint8array'), {createFolders: false});
      }
    }
    const slides = deck.slides.map((slide, i) => fill(assets.slide, {
      NUMBER: i + 1,
      TITLE: escapeXml(slide.title),
      LINES: slide.lines.map(line => paragraph(
        line ? runs(line).map(run => span(run.text, run.italic ? 'T3' : 'T2')).join('') : span('', 'T2'), 'P3'
      )).join('')
    })).join('');
    zip.file('content.xml', fill(assets.presentation, {SLIDES: slides}));
  } else if (kind === 'odt') {
    const songs = deck.songs.map((song, i) => {
      const heading = '<text:h text:style-name="' + (i ? 'SongTitle' : 'FirstSongTitle') +
        '" text:outline-level="1">' + escapeXml(song.title) + '</text:h>';
      return heading + song.texts.map(text => {
        const lines = text.trim().split(/\r?\n/);
        return lines.map((line, j) => paragraph(runs(line.trim()).map(run =>
          run.italic ? span(run.text, 'Italic') : escapeXml(run.text)
        ).join(''), j === lines.length - 1 ? 'Stanza' : 'Lyric')).join('');
      }).join('');
    }).join('');
    zip.file('content.xml', fill(assets.handout, {SONGS: songs}));
    zip.file('styles.xml', assets['handout-styles']);
    zip.file('META-INF/manifest.xml', assets['handout-manifest'], {createFolders: false});
  } else {
    throw new Error('Unsupported export: ' + kind);
  }
  return zip.generateAsync({type, compression: 'DEFLATE', mimeType: types[kind]});
}
