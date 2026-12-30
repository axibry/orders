// The contact sheet: every preset, drawn for the screen it is shown on, and drawn again when the page is printed.
import { SMALL } from '../ink/settings.ts';
import { canvas, draw, presets, PRINTER } from './api.ts';

/** `left` is aborted when the visitor moves on. */
export async function showSheet(main: HTMLElement, left: AbortSignal) {
  main.className = 'sheet';
  document.title = 'Capitals';
  const places = Object.entries(presets).map(([name, preset]) => {
    const link = document.createElement('a');
    link.href = `#${name}`;
    const picture = document.createElement('canvas');
    const caption = document.createElement('span');
    caption.textContent = String(preset.title ?? name);
    link.append(picture, caption);
    main.append(link);
    return { preset, picture, caption };
  });
  const hint = document.createElement('p');
  hint.textContent = 'Choose a capital to see it large and to change it.';
  main.append(hint);

  const paint = ({ preset, picture, caption }: (typeof places)[number], dpi: number) => {
    try {
      const { width, height } = draw({ preset, ink: { neck: SMALL }, view: { dpi } });
      Object.assign(picture, { width, height });
      picture.getContext('2d')!.drawImage(canvas(), 0, 0);
      picture.style.setProperty('--mm', String((width / dpi) * 25.4));
    } catch (error) {
      caption.textContent = (error as Error).message;
    }
  };

  // One pixel of the drawing for each pixel of the screen. The style sheet says how much larger than on paper it is shown.
  const forScreen = () => 96 * Number(getComputedStyle(main).getPropertyValue('--zoom')) * devicePixelRatio;
  let dpi = 0;
  const paintAll = async () => {
    const mine = (dpi = forScreen());
    for (const place of places) {
      await new Promise(requestAnimationFrame); // show each one as soon as it is done
      if (left.aborted || dpi !== mine) return;
      paint(place, mine);
    }
  };
  addEventListener('resize', () => dpi !== forScreen() && paintAll(), { signal: left });
  addEventListener('beforeprint', () => places.forEach((place) => paint(place, PRINTER)), { signal: left });
  addEventListener('afterprint', paintAll, { signal: left });
  await paintAll();
}
