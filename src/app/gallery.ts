// Rows of drawings that are links to the capitals they show. Each is drawn for the screen it is on, and again when the page is printed.
import { inkSettings, SMALL } from '../ink/settings.ts';
import type { Raw } from '../model/settings.ts';
import { canvas, draw, frameOf, PRINTER } from './api.ts';

/** A capital, and what is written below its drawing. */
export interface Shown {
  name: string;
  preset: Raw;
  caption: string;
}

interface Place extends Shown {
  picture: HTMLCanvasElement;
  text: HTMLElement;
  wide?: { full: number; margins: number };
  /** The resolution and the scale of the drawing that is there. */
  drawn?: string;
}

/** Drawings that share a line, and the element they are in. */
interface Row {
  places: Place[];
  line: HTMLElement;
}

/** `left` is aborted when the visitor moves on. */
export function galleryIn(main: HTMLElement, left: AbortSignal) {
  const rows: Row[] = [];

  /** Put links in an element. They have to fit on one line of it. */
  const add = (shown: Shown[], line: HTMLElement) => {
    const places = shown.map((each): Place => {
      const link = document.createElement('a');
      link.href = `#${each.name}`;
      link.title = String(each.preset.title ?? each.name);
      const picture = document.createElement('canvas');
      const text = document.createElement('span');
      text.textContent = each.caption;
      link.append(picture, text);
      line.append(link);
      return { ...each, picture, text };
    });
    rows.push({ places, line });
  };

  const told = (place: Place, work: () => void) => {
    try {
      work();
    } catch (error) {
      place.text.textContent = (error as Error).message;
    }
  };

  /** All drawings have the same scale, but in a row that is wider than the room, in mm, they are smaller. */
  const scaleOf = ({ places }: Row, room: number) => {
    for (const place of places) told(place, () => (place.wide ??= widthOf(place.preset)));
    const [full, margins] = (['full', 'margins'] as const).map((key) => places.reduce((sum, { wide }) => sum + (wide?.[key] ?? 0), 0));
    return full <= room ? SMALL : Math.max((SMALL * (room - margins)) / (full - margins), inkSettings.neck[1]); // a frame can have no width at first
  };

  /** Draw one capital, unless it is there already. */
  const paint = (place: Place, dpi: number, neck: number) => {
    if (place.drawn === `${dpi} ${neck}`) return;
    told(place, () => {
      const { width, height } = draw({ preset: place.preset, ink: { neck }, view: { dpi } });
      Object.assign(place.picture, { width, height });
      place.picture.getContext('2d')!.drawImage(canvas(), 0, 0);
      place.picture.style.setProperty('--mm', String((width / dpi) * 25.4));
      place.drawn = `${dpi} ${neck}`;
    });
  };

  let run = 0;
  const paintAll = async () => {
    const mine = ++run;
    // One pixel of the drawing for each pixel of the screen. The style sheet says how much larger than on paper it is shown.
    const perInch = 96 * Number(getComputedStyle(main).getPropertyValue('--zoom'));
    for (const row of rows) {
      const gaps = (row.places.length - 1) * (parseFloat(getComputedStyle(row.line).columnGap) || 0);
      const neck = scaleOf(row, ((row.line.clientWidth - gaps - 1) / perInch) * 25.4);
      for (const place of row.places) {
        await new Promise(requestAnimationFrame); // show each one as soon as it is done
        if (left.aborted || run !== mine) return;
        paint(place, perInch * devicePixelRatio, neck);
      }
    }
  };
  const print = () => {
    for (const row of rows) {
      const neck = scaleOf(row, PAPER);
      for (const place of row.places) paint(place, PRINTER, neck);
    }
  };
  addEventListener('resize', paintAll, { signal: left });
  addEventListener('beforeprint', print, { signal: left });
  addEventListener('afterprint', paintAll, { signal: left });
  return { add, paintAll };
}

const PAPER = 190; // how wide a sheet of A4 is between its margins, in mm

/** How wide a drawing is on paper, in mm, at the scale of a gallery, and how much of that is margin, which is the same at any scale. */
function widthOf(preset: Raw) {
  const [full, half] = [SMALL, SMALL / 2].map((neck) => {
    const { x0, x1 } = frameOf({ preset, ink: { neck } });
    return ((x1 - x0) * neck) / 2;
  });
  return { full, margins: 2 * half - full };
}
