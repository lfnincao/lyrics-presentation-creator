import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm,copyFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright-core';
import JSZip from 'jszip';

test('the standalone HTML works offline and downloads both editable files', { timeout: 45_000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(),'lyrics-browser-'));
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || undefined,
    args:['--no-sandbox'], timeout:15_000});
  try {
    const html=join(directory,'index.html');
    await copyFile(new URL('../index.html',import.meta.url),html);
    const ctx = await browser.newContext({offline:true,viewport:{width:1320,height:900}});
    const page = await ctx.newPage();
    const errors=[], external=[];
    page.on('pageerror',e => errors.push(e.message));
    page.on('request',request => {if (/^https?:/.test(request.url())) external.push(request.url());});
    await page.goto(pathToFileURL(html).href);
    await page.getByRole('button',{name:'Add Hymn 1',exact:true}).waitFor();
    await page.getByLabel('Hymn, psalm, or first line').fill('P 4A');
    const picker = page.getByRole('group',{name:'Verses to add'});
    const checks = picker.getByRole('checkbox');
    const addPsalm = page.getByRole('button',{name:'Add Psalm 4A',exact:true});
    assert.ok(await checks.count() > 1);
    await picker.getByRole('button',{name:'Select none',exact:true}).click();
    assert.equal(await picker.locator('input:checked').count(),0);
    assert.ok(await addPsalm.isDisabled());
    await checks.first().check();
    assert.ok(await addPsalm.isEnabled());
    await picker.getByRole('button',{name:'Select all',exact:true}).click();
    assert.equal(await picker.locator('input:checked').count(),await checks.count());
    assert.ok(await addPsalm.isEnabled());
    await addPsalm.click();
    assert.match(await page.locator('#slide').innerText(),/Psalm 4A/);
    await page.getByRole('button',{name:'Add blank slide'}).click();
    assert.match(await page.locator('#slide').innerText(),/Blank slide/);
    await page.getByRole('button',{name:'Move up Blank slide'}).click();
    assert.match(await page.locator('#setlist li').first().innerText(),/Blank slide/);
    await page.getByRole('button',{name:'Remove Blank slide'}).click();
    await page.getByText('Paste a setlist',{exact:true}).click();
    await page.getByLabel('One entry per line').fill('H A12 1-2\nunrecognized');
    await page.getByRole('button',{name:'Add pasted lines'}).click();
    assert.match(await page.locator('#paste-notices').innerText(),/Line 2/);
    assert.equal(await page.locator('#setlist li').count(),1);
    await page.getByRole('button',{name:'Fill in example'}).click();
    await page.getByRole('button',{name:'Add pasted lines'}).click();
    assert.equal(await page.locator('#setlist li').count(),16);
    await page.getByLabel('Setlist name').fill('Sunday service');
    for (const [button,kind,token] of [['Download slides (.odp)','odp','<draw:page'],['Download handout (.odt)','odt','<text:h']]) {
      const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:button,exact:true}).click()]);
      assert.equal(download.suggestedFilename(),'Sunday service - Lyrics.'+kind);
      const filepath = join(directory,'sample.'+kind);
      await download.saveAs(filepath);
      const zip = await JSZip.loadAsync(await readFile(filepath),{checkCRC32:true});
      assert.ok((await zip.file('content.xml').async('string')).includes(token));
      if (process.env.KEEP_EXPORTS) await copyFile(filepath,join(process.env.KEEP_EXPORTS,'sample.'+kind));
    }
    await page.setViewportSize({width:375,height:800});
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),375);
    assert.deepEqual(external,[]);
    assert.deepEqual(errors,[]);
  } finally {
    await browser.close();
    await rm(directory,{recursive:true,force:true});
  }
});
