import { readdir, readFile } from 'node:fs/promises';
import { songKey } from '../web/core.mjs';

const root = new URL('../', import.meta.url);
const read = (path, encoding) => readFile(new URL(path, root), encoding);
export async function loadAssets() {
  const catalog = {};
  for (const [source, directory] of Object.entries({main: 'txt/', augment: 'txt/augment/'})) {
    const files = (await readdir(new URL(directory, root))).sort();
    for (const file of files) {
      const m = /^(HYMN|PSALM)-([a-z]\d+|\d+[a-z]?)-(\d+)\.txt$/i.exec(file);
      if (!m) continue;
      const key = songKey(m[1], m[2]);
      const song = catalog[key] ??= { main: {}, augment: {} };
      song[source][Number(m[3])] = (await read(directory + file, 'utf8')).replace(/\r\n/g, '\n');
    }
  }
  const assets = {catalog, example: await read('legacy/input.txt', 'utf8')};
  for (const name of ['presentation', 'slide', 'handout', 'handout-styles', 'handout-manifest']) {
    assets[name] = await read('web/templates/' + name + '.xml', 'utf8');
  }
  assets.template = await read('legacy/settings/template');
  return assets;
}
