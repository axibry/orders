// The page as a visitor uses it.
import { readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { withPage } from '../tools/page.ts';

it('keeps every change in its address, and explains one that cannot work', async () => {
  const seen = await withPage(async (page) => {
    const open = (address: string) => page.evaluate((address) => void (location.hash = address), address);

    await open('crocket&rings.9.turn=5');
    const refused = await page.locator('main pre').textContent();

    await open('crocket&rings.0.turn=120');
    await page.waitForFunction(() => document.querySelector('.findings')?.textContent);
    const [title, drawings] = [await page.title(), await page.locator('.drawing canvas').count()];
    const slider = page.locator('.controller', { hasText: /^flare/ }).first().locator('input');
    await slider.evaluate((input: HTMLInputElement) => ((input.value = '0.1'), input.dispatchEvent(new Event('input')), input.blur()));
    await page.waitForFunction(() => location.hash.includes('flare'));
    const address = await page.evaluate(() => location.hash);

    const drawing = page.locator('.drawing canvas');
    await drawing.click();
    const answer = await page.locator('.answer').textContent();
    await drawing.hover();
    await page.mouse.wheel(0, -500);
    await page.waitForFunction(() => location.hash.includes('view.crop'));
    const closer = await page.evaluate(() => location.hash);

    await page.getByText('All capitals').click();
    await page.locator('.sheet a').first().waitFor();
    return { refused, title, drawings, address, answer, closer, places: await page.locator('.sheet a').count() };
  });
  expect(seen).toEqual({
    refused: 'rings.9.turn: there is no rings.9 (the list has 2)',
    title: 'Crocket',
    drawings: 1,
    address: '#crocket&rings.0.turn=120&bell.flare=0.1',
    answer: expect.stringMatching(/^At \d+,\d+:\n/),
    closer: expect.stringMatching(/^#crocket&rings\.0\.turn=120&bell\.flare=0\.1&view\.crop=\[[-\d.,]+\]$/),
    places: readdirSync(new URL('../presets', import.meta.url)).length,
  });
});
