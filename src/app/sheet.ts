// The contact sheet: every preset.
import { presets } from './api.ts';
import { galleryIn } from './gallery.ts';

/** `left` is aborted when the visitor moves on. */
export async function showSheet(main: HTMLElement, left: AbortSignal) {
  main.className = 'sheet';
  document.title = 'Capitals';
  main.innerHTML = `
    <nav><b>Capitals</b> <a href="#lost">Lost civilizations</a></nav>
    <div class="places"></div>
    <p>Choose a capital to see it large and to change it.</p>`;
  const gallery = galleryIn(main, left);
  for (const [name, preset] of Object.entries(presets)) gallery.add([{ name, preset, caption: String(preset.title ?? name) }], main.querySelector('.places')!);
  await gallery.paintAll();
}
