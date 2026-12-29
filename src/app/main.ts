// The page. Its address says what it shows, so any state of it can be sent as a link:
//   (nothing)                      the contact sheet
//   #pergamene                     one preset, with sliders
//   #pergamene&rings.1.turn=180    the same with changes, written as `--set` takes them on the command line
//   #tools                         nothing: the command line opens this and calls `window.orders`
import { Mistake } from '../model/settings.ts';
import * as orders from './api.ts';
import { showEditor } from './editor.ts';
import { showSheet } from './sheet.ts';

declare global {
  interface Window {
    orders: typeof orders;
  }
}
window.orders = orders;

function show() {
  const address = decodeURIComponent(location.hash.slice(1));
  if (address === 'tools') return;
  const main = document.querySelector('main')!;
  main.replaceChildren();
  const [name, ...changes] = address.split('&');
  if (!orders.presets[name]) return void showSheet(main);
  try {
    showEditor(main, name, changes);
  } catch (error) {
    // A broken preset, or an address that changes something the preset does not have.
    if (!(error instanceof Mistake)) throw error;
    main.className = '';
    main.innerHTML = '<p><a href="#">All capitals</a></p><pre></pre>';
    main.querySelector('pre')!.textContent = error.message;
  }
}

addEventListener('hashchange', show);
show();
