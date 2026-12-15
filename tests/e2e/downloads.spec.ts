import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { start } from './helpers';

test('exports ZIP, current slide and panorama in the chosen format', async ({page}) => {
  await start(page);
  await page.getByRole('button',{name:'Add slide'}).click();
  await page.getByLabel('Format').selectOption('jpeg');
  const zipDownload = page.waitForEvent('download'); await page.getByRole('button',{name:'Export ZIP'}).click();
  const zip = await JSZip.loadAsync(await readFile((await (await zipDownload).path())!));
  expect(Object.keys(zip.files)).toEqual(['01.jpg','02.jpg']);
  const jpeg = await zip.file('01.jpg')!.async('nodebuffer'); expect(jpeg.subarray(0,2).toString('hex')).toBe('ffd8');
  const single = page.waitForEvent('download'); await page.getByRole('button',{name:'Export current slide'}).click(); expect((await single).suggestedFilename()).toMatch(/-01\.jpg$/);
  await page.getByLabel('Format').selectOption('png');
  const panorama = page.waitForEvent('download'); await page.getByRole('button',{name:'Export panorama'}).click(); expect((await panorama).suggestedFilename()).toMatch(/-panorama\.png$/);
});

test('allocation failure is visible and export can be retried', async ({page}) => {
  await start(page);
  await page.evaluate(() => { const original = HTMLCanvasElement.prototype.getContext; Object.defineProperty(window, '__canvasContext', {value:original}); HTMLCanvasElement.prototype.getContext = (() => null) as typeof original; });
  await page.getByRole('button',{name:'Export panorama'}).click(); await expect(page.getByRole('status')).toContainText('Export failed');
  await page.evaluate(() => { HTMLCanvasElement.prototype.getContext = (window as unknown as {__canvasContext: typeof HTMLCanvasElement.prototype.getContext}).__canvasContext; });
  const download = page.waitForEvent('download'); await page.getByRole('button',{name:'Export current slide'}).click(); await download;
});
