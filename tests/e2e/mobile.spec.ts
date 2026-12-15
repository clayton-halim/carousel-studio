import { test, expect } from '@playwright/test';
import { image, start } from './helpers';
test.use({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
test('mobile tools support import, editing and export',async({page})=>{
  await start(page); await page.getByText('Tools',{exact:true}).click(); await image(page);
  await expect(page.getByTestId('layer')).toBeAttached(); await expect(page.locator('.layer img')).toBeVisible();
  await page.getByRole('button',{name:'Add slide'}).click(); await expect(page.getByTestId('slide-count')).toHaveText('2');
  const download=page.waitForEvent('download'); await page.getByRole('button',{name:'Export current slide'}).click(); await download;
  await page.getByText('Tools',{exact:true}).click(); await page.getByText('Inspect',{exact:true}).click(); await expect(page.locator('.inspect-panel .panel-title').filter({hasText:'LAYERS'})).toBeVisible();
});
