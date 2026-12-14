import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAugment } from './rtf.mjs';

const args = process.argv.slice(2);
const overwrite = args.includes('--overwrite');
const paths = args.filter(arg => arg !== '--overwrite');
try {
  if (!paths.length || paths.length > 2 || paths.some(arg => arg.startsWith('--'))) {
    throw new Error('Usage: npm run import:rtf -- <BoP Augment.rtf> [output directory] [--overwrite]');
  }
  const bytes = await readFile(paths[0]);
  let input;
  try { input = new TextDecoder('utf-8',{fatal:true}).decode(bytes); }
  catch { input = new TextDecoder('windows-1252').decode(bytes); }
  const {files,warnings,songs} = parseAugment(input);
  for (const message of warnings) console.warn(message);
  if (!files.size) throw new Error('Nothing was written.');
  const dir = paths[1] || fileURLToPath(new URL('../txt/augment/',import.meta.url));
  await mkdir(dir,{recursive:true});
  let written=0, skipped=0;
  for (const [name,text] of files) {
    try { await writeFile(resolve(dir,name),text,{flag:overwrite?'w':'wx'}); written++; }
    catch (error) { if (error.code !== 'EEXIST') throw error; skipped++; }
  }
  console.log('Parsed ' + songs + ' songs; wrote ' + written + ' verses; skipped ' + skipped + ' existing files.');
  if (written) console.log('Run npm run build to include these verses in the browser app.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
