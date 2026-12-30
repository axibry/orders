// The page of lost civilizations as a visitor uses it. In a file of its own, so that it runs beside the other tests of the page.
import { expect, it } from 'vitest';
import { peopleOf } from '../src/model/invent.ts';
import { withPage } from '../tools/page.ts';

it('digs up lost civilizations, and everything they built can be changed', async () => {
  const seen = await withPage(async (page) => {
    await page.setViewportSize({ width: 400, height: 480 });
    const open = (address: string) => page.evaluate((address) => void (location.hash = address), address);
    const linksTo = (selector: string) => page.locator(selector).evaluateAll((links) => links.map((link) => link.getAttribute('href')));
    const names = async () => {
      await page.locator('.lost h2').first().waitFor();
      return page.locator('.lost h2').allTextContents();
    };
    await open('lost');
    const [start, ways] = [await names(), await linksTo('nav:last-child a')];
    const row = page.locator('.lost section').first();
    const captions = await row.locator('.places span').allTextContents();
    const feet = await row.locator('.places a').evaluateAll((links) => links.map((link) => Math.round(link.getBoundingClientRect().bottom)));

    await row.locator('.places a').first().dispatchEvent('click'); // a real click would wait until all is drawn, which takes long here
    await page.waitForFunction(() => document.querySelector('.findings')?.textContent);
    const editor = [await page.title(), await page.evaluate(() => location.hash), ...(await linksTo('.back'))];
    await open('lost:1');
    return { start, ways, captions, lines: new Set(feet).size, editor, first: await names(), fromThere: await linksTo('nav:last-child a') };
  });
  const from = (seed: number) => [0, 1, 2, 3].map((i) => `${peopleOf(seed + i).name}, no. ${seed + i}`);
  const start = Number(seen.start[0].split('no. ')[1]);
  const elsewhere = expect.stringMatching(/^#lost:\d+$/);
  expect(seen).toEqual({
    start: from(start),
    ways: [`#lost:${start - 4}`, `#lost:${start + 4}`, elsewhere],
    captions: ['early', 'high', 'late'],
    lines: 1,
    editor: [`${peopleOf(start).name}, early`, `#lost:${start}-early`, `#lost:${start}`],
    first: from(1),
    fromThere: ['#lost:5', elsewhere], // there is none before the first
  });
});
