// Capitals of peoples who never were, four peoples to a page. Each is a number, so there are always more.
import { findsOf, peopleOf } from '../model/invent.ts';
import { presetOf } from './api.ts';
import { galleryIn } from './gallery.ts';

export const GOOD_START = 26; // the four from here on have little in common. One of them grew plain again, and one built towers
const MANY = 4;
const LAST = 999_999;

/** The peoples from this number on. `left` is aborted when the visitor moves on. */
export async function showLost(main: HTMLElement, first: number, left: AbortSignal) {
  main.className = 'sheet lost';
  document.title = 'Lost civilizations';
  main.innerHTML = `
    <nav><a href="#">Capitals</a> <b>Lost civilizations</b></nav>
    <p>None of these peoples ever lived. A number makes one up: what a capital was to them, what they counted in, which leaves they carved. Everything they built follows from that. They all began with something simple. One in ten ended with towers, and one in ten grew plain again.</p>
    <div class="peoples"></div>
    <nav></nav>`;
  const gallery = galleryIn(main, left);
  for (let seed = first; seed < first + MANY; seed++) {
    const { name, habits } = peopleOf(seed);
    const people = document.createElement('section');
    people.innerHTML = '<h2></h2><p></p><div class="places"></div>';
    people.querySelector('h2')!.textContent = `${name}, no. ${seed}`;
    people.querySelector('p')!.textContent = habits;
    main.querySelector('.peoples')!.append(people);
    gallery.add(findsOf(seed).map(({ name, period }) => ({ name, preset: presetOf(name)!, caption: period })), people.querySelector<HTMLElement>('.places')!);
  }
  const ways = [
    { words: 'The four before', seed: Math.max(1, first - MANY) },
    { words: 'The next four', seed: first + MANY },
    { words: 'Dig somewhere else', seed: 1 + Math.floor(Math.random() * LAST) },
  ].slice(first > 1 ? 0 : 1);
  main.querySelector('nav:last-child')!.append(...ways.flatMap(({ words, seed }) => {
    const link = document.createElement('a');
    link.href = `#lost:${seed}`;
    link.textContent = words;
    return [link, ' '];
  }));
  scrollTo(0, 0);
  await gallery.paintAll();
}
