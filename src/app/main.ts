// The page. Its address says what it shows, so any state of it can be sent as a link:
//   (nothing)                      the contact sheet
//   #pergamene                     one preset, with sliders
//   #pergamene&rings.1.turn=180    the same with changes, written as `--set` takes them on the command line
//   #tools                         nothing: the command line opens this and calls `window.orders`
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
  if (orders.presets[name]) showEditor(main, name, changes);
  else showSheet(main);
}

addEventListener('hashchange', show);
show();
