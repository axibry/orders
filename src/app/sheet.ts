// The contact sheet: every preset, drawn for the screen it is shown on, and drawn again when the page is printed.
import { inkSettings, SMALL } from '../ink/settings.ts';
import type { Raw } from '../model/settings.ts';
import { canvas, draw, frameOf, presets, PRINTER } from './api.ts';

interface Place {
  preset: Raw;
  picture: HTMLCanvasElement;
  caption: HTMLElement;
  wide?: { full: number; margins: number };
  /** The resolution and the scale of the drawing that is there. */
  drawn?: string;
}

/** `left` is aborted when the visitor moves on. */
export async function showSheet(main: HTMLElement, left: AbortSignal) {
  main.className = 'sheet';
  document.title = 'Capitals';
  const places = Object.entries(presets).map(([name, preset]): Place => {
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

  /** Draw one capital, unless it is there already. All have the same scale, but one that is wider than the room, in mm, is smaller. */
  const paint = (place: Place, dpi: number, room = Infinity) => {
    const { preset, picture, caption } = place;
    try {
      const { full, margins } = (place.wide ??= widthOf(preset));
      const neck = full <= room ? SMALL : Math.max((SMALL * (room - margins)) / (full - margins), inkSettings.neck[1]); // a frame can have no width at first
      if (place.drawn === `${dpi} ${neck}`) return;
      const { width, height } = draw({ preset, ink: { neck }, view: { dpi } });
      Object.assign(picture, { width, height });
      picture.getContext('2d')!.drawImage(canvas(), 0, 0);
      picture.style.setProperty('--mm', String((width / dpi) * 25.4));
      place.drawn = `${dpi} ${neck}`;
    } catch (error) {
      caption.textContent = (error as Error).message;
    }
  };

  let run = 0;
  const paintAll = async () => {
    const mine = ++run;
    // One pixel of the drawing for each pixel of the screen. The style sheet says how much larger than on paper it is shown.
    const perInch = 96 * Number(getComputedStyle(main).getPropertyValue('--zoom'));
    for (const place of places) {
      await new Promise(requestAnimationFrame); // show each one as soon as it is done
      if (left.aborted || run !== mine) return;
      paint(place, perInch * devicePixelRatio, ((hint.clientWidth - 1) / perInch) * 25.4); // the hint is as wide as the sheet
    }
  };
  addEventListener('resize', paintAll, { signal: left });
  addEventListener('beforeprint', () => places.forEach((place) => paint(place, PRINTER)), { signal: left });
  addEventListener('afterprint', paintAll, { signal: left });
  await paintAll();
}

/** How wide a drawing is on paper, in mm, at the scale of the sheet, and how much of that is margin, which is the same at any scale. */
function widthOf(preset: Raw) {
  const [full, half] = [SMALL, SMALL / 2].map((neck) => {
    const { x0, x1 } = frameOf({ preset, ink: { neck } });
    return ((x1 - x0) * neck) / 2;
  });
  return { full, margins: 2 * half - full };
}
