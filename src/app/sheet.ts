// The contact sheet: every preset, drawn at print size. Printing the page puts it on one A4 sheet at that size.
import { pictureOf, presets } from './api.ts';

const DPI = 600; // for the printer; a screen needs less

export async function showSheet(main: HTMLElement) {
  main.className = 'sheet';
  document.title = 'Capitals';
  const places = Object.entries(presets).map(([name, preset]) => {
    const link = document.createElement('a');
    link.href = `#${name}`;
    const caption = document.createElement('span');
    caption.textContent = String(preset.title ?? name);
    const picture = document.createElement('img');
    picture.alt = '';
    link.append(picture, caption);
    main.append(link);
    return { preset, picture, caption };
  });
  const hint = document.createElement('p');
  hint.textContent = 'Choose a capital to change it. Print this page to get the sheet at true size.';
  main.append(hint);

  for (const { preset, picture, caption } of places) {
    await new Promise(requestAnimationFrame); // show each one as soon as it is done
    if (!picture.isConnected) return; // the visitor has moved on
    try {
      picture.src = URL.createObjectURL(await pictureOf({ preset, view: { dpi: DPI } }));
      await picture.decode();
      picture.style.setProperty('--mm', String((picture.naturalWidth / DPI) * 25.4));
    } catch (error) {
      caption.textContent += `: ${(error as Error).message}`;
    }
  }
}
