import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { image, start } from './helpers';

test('stitched slides match panorama including the seam', async ({page}) => {
  await start(page); await page.getByRole('button',{name:'Add slide'}).click(); await image(page); await page.getByLabel('White frame').check(); await page.getByLabel('Shadow').check(); await page.getByLabel('Rotation').fill('17.3');
  const zipEvent=page.waitForEvent('download'); await page.getByRole('button',{name:'Export ZIP'}).click();
  const zip=await JSZip.loadAsync(await readFile((await (await zipEvent).path())!));
  const panoramaEvent=page.waitForEvent('download'); await page.getByRole('button',{name:'Export panorama'}).click();
  const panorama=await readFile((await (await panoramaEvent).path())!);
  const data=[await zip.file('01.png')!.async('base64'),await zip.file('02.png')!.async('base64'),panorama.toString('base64')];
  const result=await page.evaluate(async sources => {
    const images=await Promise.all(sources.map(src=>new Promise<HTMLImageElement>((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=`data:image/png;base64,${src}`;})));
    const c=document.createElement('canvas');c.width=2160;c.height=1350;const ctx=c.getContext('2d')!;
    ctx.drawImage(images[0],0,0);ctx.drawImage(images[1],1080,0);const stitched=ctx.getImageData(0,0,2160,1350).data;
    ctx.clearRect(0,0,2160,1350);ctx.drawImage(images[2],0,0);const full=ctx.getImageData(0,0,2160,1350).data;
    let differences=0;for(let i=0;i<full.length;i++)if(stitched[i]!==full[i])differences++;
    return {differences,width:images[2].width,height:images[2].height};
  },data);
  expect(result.width).toBe(2160);expect(result.differences).toBe(0);
});
