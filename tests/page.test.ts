// The page as a visitor uses it.
import { readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { withPage } from '../tools/page.ts';

it('keeps every change in its address, and explains one that cannot work', async () => {
  const seen = await withPage(async (page) => {
    await page.setViewportSize({ width: 1024, height: 480 }); // small pictures are drawn sooner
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
    return { refused, title, drawings, address, answer, closer, back: await page.locator('.back').getAttribute('href') };
  });
  expect(seen).toEqual({
    refused: 'rings.9.turn: there is no rings.9 (the list has 2)',
    title: 'Crocket',
    drawings: 1,
    address: '#crocket&rings.0.turn=120&bell.flare=0.1',
    answer: expect.stringMatching(/^At \d+,\d+:\n/),
    closer: expect.stringMatching(/^#crocket&rings\.0\.turn=120&bell\.flare=0\.1&view\.crop=\[[-\d.,]+\]$/),
    back: '#',
  });
});

it('fits on a phone, and into any window', async () => {
  const width = 360;
  const seen = await withPage(async (page) => {
    const phone = await page.context().browser()!.newPage({ viewport: { width, height: 780 }, isMobile: true, hasTouch: true });
    await phone.goto(page.url().replace(/#.*/, '#pergamene'));
    await phone.waitForFunction(() => document.querySelector('.findings')?.textContent);
    const editor = await phone.evaluate(() => document.documentElement.scrollWidth);
    const hint = await phone.locator('.answer').textContent();

    // On the sheet, a capital that is wider than the window is drawn smaller, not shrunk once it is drawn. In this window, that is true of the first.
    await phone.setViewportSize({ width: 200, height: 780 });
    await phone.getByText('All capitals').tap();
    await phone.locator('.sheet p').waitFor();
    /** The first capital, once it has been drawn less wide than this. The page is busy drawing the others, so ask it only once. */
    const first = (most: number) =>
      phone.evaluate(async (most) => {
        const [link, picture] = [document.querySelector('.places a')!, document.querySelector<HTMLCanvasElement>('.places canvas')!];
        for (const end = performance.now() + 30_000; picture.width >= most && performance.now() < end; ) await new Promise(requestAnimationFrame);
        const links = [document.querySelectorAll('.places a').length, document.querySelector('nav a')!.getAttribute('href')];
        return { drawn: picture.width, shown: Math.round(picture.getBoundingClientRect().width), caption: link.textContent, links, across: document.documentElement.scrollWidth };
      }, most);
    const narrow = await first(200);
    await phone.setViewportSize({ width: 20, height: 780 });
    return { editor, hint, narrow, narrowest: await first(150) };
  });
  const caption = 'Aeolic volutes above Pergamene leaves';
  const presets = readdirSync(new URL('../presets', import.meta.url)).length;
  expect(seen).toEqual({
    editor: width,
    hint: expect.stringMatching(/^Pinch to look closer\. .*\nTap /),
    narrow: { drawn: 169, shown: 169, caption, links: [presets, '#lost'], across: 200 }, // it has a margin of 4 mm on either side
    narrowest: expect.objectContaining({ caption }),
  });
});
