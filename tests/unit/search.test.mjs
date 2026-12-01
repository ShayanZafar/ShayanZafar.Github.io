// Unit tests for the site search in assets/js/search.js: small pages made here, the other pages played by fetch
// stand-ins (no network). They check what README.md says the search does.
// Run with `node --test` from the repo root.

import assert from 'node:assert/strict';
import test from 'node:test';
import { textOf } from '../support/mini-dom.mjs';
import { runMain, settle } from '../support/browser.mjs';

// The header's search, as the pages have it.
const SEARCH = `
  <header id="site-header">
    <button type="button" aria-expanded="false" aria-controls="site-search" data-search-toggle>Search</button>
    <div id="site-search" hidden>
      <input id="site-search-input" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="site-search-results">
      <ul id="site-search-results" role="listbox" hidden></ul>
      <p data-search-empty hidden></p>
      <p role="status" data-search-status></p>
    </div>
  </header>`;

const page = (main) => `<!doctype html><html><body>${SEARCH}<main id="main">${main}</main></body></html>`;

const HOME = page(`
  <section id="about"><h2>About</h2><p>I lead engineering teams and still write code.</p></section>
  <section id="career">
    <h2>Career</h2>
    <p>The short version.</p>
    <ol>
      <li class="role" id="role-draftkings">
        <h3>Engineering Manager</h3>
        <p>DraftKings<span aria-hidden="true">·</span>Remote</p>
        <p>Moved a betting monolith to event-driven Kafka microservices.</p>
        <button class="more-toggle" aria-expanded="false" data-count="1"><span class="more-toggle__label">Show 1 highlights</span></button>
        <ul class="role__points"><li>Hiring and performance reviews for seven engineers.</li></ul>
      </li>
      <li class="role" id="role-ceridian">
        <h3>Software Developer</h3>
        <p>Ceridian. Built a résumé converter for recruiting.</p>
      </li>
    </ol>
  </section>
  <section id="kafka-notes"><h2>Kafka in practice</h2><p>Streams and topics.</p></section>`);

const HOW_I_WORK = `<!doctype html><html><body><main id="main" class="article">
  <header><h1>How I work</h1><p>The way I build software and lead people.</p></header>
  <section id="manager"><h2>As a manager</h2>
    <div class="trait" id="interviews-like-the-job"><h3>Interviews should look like the job</h3><p>I built a hiring process around real work.</p></div>
  </section>
</main></body></html>`;

const open = (window) => window.document.querySelector('[data-search-toggle]').click();

/** Types `query` into the search field and waits for the suggestions. */
const type = async (document, query) => {
  const input = document.getElementById('site-search-input');
  input.value = query;
  input.dispatchEvent({ type: 'input' });
  await settle();
};

const press = (document, key, extra = {}) => document.getElementById('site-search-input').dispatchEvent({ type: 'keydown', key, ...extra });

const suggestions = (document) => document.querySelectorAll('[role="option"]').map((option) => ({
  title: textOf(option.querySelector('.site-search__title')),
  where: textOf(option.querySelector('.site-search__where')),
}));

test('search suggests the sections that have every word typed, with matches in the title first', async () => {
  const { document, window } = runMain(HOME, { routes: { '/how-i-work/': HOW_I_WORK } });
  const input = document.getElementById('site-search-input');
  const list = document.getElementById('site-search-results');
  open(window);
  assert.equal(document.getElementById('site-search').hidden, false);
  assert.equal(document.activeElement, input);

  await type(document, 'kafka');
  assert.deepEqual(suggestions(document), [
    { title: 'Kafka in practice', where: 'Home' },
    { title: 'Engineering Manager', where: 'Home › Career' },
  ]);
  assert.equal(list.hidden, false);
  assert.equal(input.getAttribute('aria-expanded'), 'true');
  assert.equal(textOf(document.querySelector('[data-search-status]')), '2 matches. Use the up and down arrow keys to choose one.');
  // The words typed are marked where they start a word, in the title and in a short snippet of the text.
  assert.deepEqual(document.querySelectorAll('#site-search-option-1 mark').map(textOf), ['Kafka']);
  assert.match(textOf(document.querySelector('#site-search-option-1 .site-search__snippet')), /event-driven Kafka microservices/);

  // Every word has to match, and each one only at the start of a word.
  await type(document, 'kafka monolith');
  assert.deepEqual(suggestions(document).map((s) => s.title), ['Engineering Manager']);
  await type(document, 'afka');
  assert.equal(list.hidden, true);
  assert.equal(input.getAttribute('aria-expanded'), 'false');
  assert.equal(textOf(document.querySelector('[data-search-empty]')), 'Nothing matches “afka”.');
  assert.equal(textOf(document.querySelector('[data-search-status]')), 'No matches');

  // One letter is too little to search on.
  await type(document, 'k');
  assert.equal(list.hidden, true);
  assert.equal(document.querySelector('[data-search-empty]').hidden, true);
});

test('search matches without accents or case, and leaves out hidden, aria-hidden and skipped text', async () => {
  const { document, window } = runMain(page(`
    <section id="cv"><h2>Résumé</h2><p>The PDF.</p><p class="print-only">Printed only</p><p hidden>Hidden text</p>
      <span aria-hidden="true">Decoration</span><ol data-search-skip><li>Commit message</li></ol></section>
    <nav><a href="#cv">Navigation link</a></nav>`), { routes: { '/how-i-work/': HOW_I_WORK } });
  open(window);
  await type(document, 'RESUME');
  assert.deepEqual(suggestions(document).map((s) => s.title), ['Résumé']);
  for (const query of ['printed', 'hidden text', 'decoration', 'commit', 'navigation']) {
    await type(document, query);
    assert.equal(document.querySelectorAll('[role="option"]').length, 0, query);
  }
});

test('the arrow keys move through the suggestions, Enter goes to the chosen one and Escape closes the list, then search', async () => {
  const { document, window } = runMain(HOME, { routes: { '/how-i-work/': HOW_I_WORK } });
  const input = document.getElementById('site-search-input');
  const toggle = document.querySelector('[data-search-toggle]');
  const active = () => input.getAttribute('aria-activedescendant');
  const selected = () => document.querySelectorAll('[aria-selected="true"]').map((o) => o.id);
  open(window);
  await type(document, 'kafka');

  press(document, 'ArrowDown');
  assert.equal(active(), 'site-search-option-0');
  assert.deepEqual(selected(), ['site-search-option-0']);
  press(document, 'ArrowDown');
  assert.equal(active(), 'site-search-option-1');
  press(document, 'ArrowDown'); // wraps round to the first
  assert.equal(active(), 'site-search-option-0');
  press(document, 'ArrowUp'); // and back to the last
  assert.equal(active(), 'site-search-option-1');

  // Escape closes the list first, then the search, and focus goes back to the button.
  press(document, 'Escape');
  assert.equal(document.getElementById('site-search-results').hidden, true);
  assert.equal(input.getAttribute('aria-expanded'), 'false');
  assert.equal(active(), null);
  assert.equal(document.getElementById('site-search').hidden, false);
  press(document, 'Escape');
  assert.equal(document.getElementById('site-search').hidden, true);
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(document.activeElement, toggle);

  // "/" opens it again with what was typed, selected so that typing replaces it; ArrowDown reopens the list. Enter goes to a section on this page: the
  // hash changes, the role's highlights open because the match is in them, and focus moves to its heading.
  document.body.dispatchEvent({ type: 'keydown', key: '/' });
  assert.equal(document.getElementById('site-search').hidden, false);
  await settle();
  assert.deepEqual([input.selectionStart, input.selectionEnd], [0, 'kafka'.length]);
  await type(document, 'hiring');
  assert.equal(suggestions(document)[0].title, 'Engineering Manager');
  press(document, 'ArrowDown');
  press(document, 'Enter');
  assert.equal(window.location.hash, 'role-draftkings');
  assert.equal(document.getElementById('site-search').hidden, true);
  assert.equal(document.querySelector('#role-draftkings .more-toggle').getAttribute('aria-expanded'), 'true');
  assert.equal(document.activeElement, document.querySelector('#role-draftkings h3'));
  assert.equal(document.activeElement.getAttribute('tabindex'), '-1');

  // A section on another page: the browser goes there.
  open(window);
  await type(document, 'interviews');
  assert.deepEqual(suggestions(document), [{ title: 'Interviews should look like the job', where: 'How I work › As a manager' }]);
  press(document, 'Enter'); // with none chosen, Enter takes the first
  assert.equal(window.location.assigned, '/how-i-work/#interviews-like-the-job');
});

test('a suggestion can be picked with the mouse, and a click elsewhere closes search', async () => {
  const { document, window } = runMain(HOME, { routes: { '/how-i-work/': HOW_I_WORK } });
  open(window);
  await type(document, 'résumé');
  document.querySelector('#site-search-option-0 .site-search__snippet').click();
  assert.equal(window.location.hash, 'role-ceridian');

  open(window);
  assert.equal(document.getElementById('site-search').hidden, false);
  document.querySelector('#about p').click();
  assert.equal(document.getElementById('site-search').hidden, true);
});

test('the other pages are fetched once, when search first opens, and a page that fails to load is left out', async () => {
  const { document, window, calls } = runMain(HOME, { routes: { '/how-i-work/': new TypeError('offline') } });
  assert.deepEqual(calls, []);
  open(window);
  await type(document, 'kafka');
  assert.equal(suggestions(document).length, 2);
  await type(document, 'interviews');
  assert.equal(suggestions(document).length, 0);
  assert.deepEqual(calls, ['/how-i-work/', '/system-design/']);

  // On How I work, its own sections come first and the home page is fetched.
  const other = runMain(HOW_I_WORK.replace('<main', `${SEARCH}<main`), {
    location: { pathname: '/how-i-work/' }, routes: { '/': HOME },
  });
  open(other.window);
  await type(other.document, 'hiring');
  assert.deepEqual(suggestions(other.document), [
    { title: 'Interviews should look like the job', where: 'How I work › As a manager' },
    { title: 'Engineering Manager', where: 'Home › Career' },
  ]);
  assert.deepEqual(other.calls, ['/', '/system-design/']);
});

test('after a jump, the words that matched are marked in that section for a few seconds, and the text stays the same', async () => {
  const { document, window, timers } = runMain(HOME, { routes: { '/how-i-work/': HOW_I_WORK } });
  const role = document.getElementById('role-draftkings');
  const before = textOf(role);
  open(window);
  await type(document, 'kafka micro');
  press(document, 'Enter');
  assert.equal(window.location.hash, 'role-draftkings');

  // Without the CSS Custom Highlight API (as here), each match is wrapped in a <mark>, only inside the section.
  const marks = () => document.querySelectorAll('mark.search-mark').map(textOf);
  assert.deepEqual(marks(), ['Kafka', 'micro']);
  assert.ok(document.querySelectorAll('mark.search-mark').every((m) => role.contains(m)), 'only the section it went to');
  assert.equal(textOf(role), before, 'the words are only marked, not changed');

  const timer = timers.at(-1);
  assert.equal(timer.ms, 4000);
  timer.run();
  assert.deepEqual(marks(), [], 'the marks go after four seconds');
  assert.equal(textOf(role), before);

  // A new jump clears the last marks first.
  open(window);
  await type(document, 'streams');
  press(document, 'Enter');
  assert.deepEqual(marks(), ['Streams']);
  open(window);
  await type(document, 'résumé');
  press(document, 'Enter');
  assert.deepEqual(marks(), ['résumé']);
});
