import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { image, project, start } from './helpers';

test('dragging layer rows reorders them in display order and is undoable', async ({page}) => {
  await start(page); await image(page, 'Add overlay', 300, 400);
  await page.getByRole('button', {name:'Duplicate', exact:true}).click();
  await expect(page.getByTestId('layer-row')).toHaveCount(2);
  await expect.poll(async () => (await project(page)).layers.length).toBe(2);
  const before = (await project(page)).layers.map((l: {id:string}) => l.id);
  await page.evaluate(() => {
    const rows = document.querySelectorAll<HTMLElement>('[data-testid="layer-row"]');
    const transfer = new DataTransfer();
    rows[0].dispatchEvent(new DragEvent('dragstart', {bubbles:true, dataTransfer:transfer}));
  });
  await page.evaluate(() => {
    const rows = document.querySelectorAll<HTMLElement>('[data-testid="layer-row"]'), transfer = new DataTransfer(), rect = rows[1].getBoundingClientRect();
    rows[1].dispatchEvent(new DragEvent('dragover', {bubbles:true, cancelable:true, dataTransfer:transfer, clientY:rect.bottom-1}));
  });
  await page.waitForTimeout(100);
  await page.evaluate(() => {
    const row = document.querySelectorAll<HTMLElement>('[data-testid="layer-row"]')[1];
    row.dispatchEvent(new DragEvent('drop', {bubbles:true, cancelable:true, dataTransfer:new DataTransfer()}));
  });
  await expect.poll(async () => (await project(page)).layers.map((l: {id:string}) => l.id)).toEqual([...before].reverse());
  await page.getByRole('button',{name:'Undo'}).click();
  await expect.poll(async () => (await project(page)).layers.map((l: {id:string}) => l.id)).toEqual(before);
});

test('crop persists, exports visible pixels and resets', async ({page}) => {
  await start(page); await image(page, 'Add overlay', 300, 400);
  await page.getByRole('button',{name:'Crop',exact:true}).click();
  const handle = page.getByRole('button',{name:'Crop right middle'}), box = await handle.boundingBox();
  expect(box).toBeTruthy();
  await page.mouse.move(box!.x+box!.width/2,box!.y+box!.height/2); await page.mouse.down();
  await page.mouse.move(box!.x-40,box!.y+box!.height/2,{steps:5}); await page.mouse.up();
  await page.getByRole('button',{name:'Done'}).click();
  await expect.poll(async () => (await project(page))?.layers[0]?.crop?.width ?? 1).toBeLessThan(.99);
  const pending = page.waitForEvent('download'); await page.getByRole('button',{name:'Export current slide'}).click();
  const bytes = await readFile((await (await pending).path())!);
  const pixel = await page.evaluate(async base64 => {
    const img = new Image(); img.src = `data:image/png;base64,${base64}`; await img.decode();
    const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const ctx=c.getContext('2d')!;ctx.drawImage(img,0,0);return Array.from(ctx.getImageData(540,675,1,1).data);
  }, bytes.toString('base64'));
  expect(pixel[0]).toBeGreaterThan(180); expect(pixel[1]).toBeLessThan(180);
  await page.getByRole('button',{name:'Crop',exact:true}).click(); await page.getByRole('button',{name:'Reset crop'}).click(); await page.getByRole('button',{name:'Done'}).click();
  await expect.poll(async () => (await project(page))?.layers[0]?.crop).toEqual({x:0,y:0,width:1,height:1});
});

test('align right uses matte bounds and background click deselects', async ({page}) => {
  await start(page); await image(page,'Add overlay',300,400);
  await page.getByLabel('White frame').check(); await page.getByRole('button',{name:'Right',exact:true}).click();
  await expect.poll(async () => { const l = (await project(page))?.layers[0]; return l ? l.cx + l.width/2 + l.frameWidth : 0; }).toBeCloseTo(1080, 3);
  await page.getByTestId('workspace').click({position:{x:10,y:10}});
  await expect(page.getByText('Select a photo to edit its appearance and position.')).toBeVisible();
});
