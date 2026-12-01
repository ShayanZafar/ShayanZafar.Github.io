// Site search in the header of every page with content. Loaded after main.js; without it the search button does
// nothing and the page reads as written.
(() => {
  'use strict';

  // Site search: a combobox in the header (the WAI-ARIA combobox pattern, with a listbox of suggestions) that
  // suggests matching sections from every page as the visitor types. There's no server, so the index is built in
  // the browser the first time search opens: this page from the document, the other pages fetched once. Every
  // element in <main> with an id and a heading of its own (h1 to h3) is one entry, so a suggestion links straight
  // to that section. Text in nav, print-only, hidden or aria-hidden elements, section numbers and [data-search-skip] is left out.
  const SEARCH_PAGES = [
    { path: '/', name: 'Home' },
    { path: '/how-i-work/', name: 'How I work' },
    { path: '/system-design/', name: 'System design' },
  ];
  const MAX_RESULTS = 8;
  const SNIPPET_LENGTH = 120;
  const SEARCH_SKIP = 'script, style, svg, nav, template, .print-only, [hidden], [aria-hidden="true"], [data-search-skip], .section__num, .new-tab';
  const BLOCK_TAGS = new Set(['ADDRESS', 'ARTICLE', 'ASIDE', 'BLOCKQUOTE', 'BR', 'DD', 'DIV', 'DL', 'DT', 'FIGCAPTION',
    'FIGURE', 'FOOTER', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'HEADER', 'LI', 'MAIN', 'OL', 'P', 'SECTION', 'TD', 'TH', 'UL']);
  const isHeading = (el) => /^H[1-3]$/.test(el.tagName);
  const collapse = (text) => text.replace(/\s+/g, ' ').trim();

  // Lower case, without accents, with straight quotes: one character for one, so a match found in the folded text
  // is at the same place in the original.
  const fold = (text) => text.split('').map((c) => {
    if (c === '’' || c === '‘') return "'";
    return (c.normalize('NFD')[0] || c).toLowerCase()[0] || c;
  }).join('');

  // Where `token` starts a word in `folded` ("sql" matches "T-SQL", "lead" matches "leading", "ink" not "link").
  const wordStarts = (folded, token) => {
    const found = [];
    for (let i = folded.indexOf(token); i >= 0; i = folded.indexOf(token, i + 1)) {
      if (i === 0 || !/[a-z0-9]/.test(folded[i - 1])) found.push(i);
    }
    return found;
  };

  const queryTokens = (query) => {
    const folded = collapse(fold(query));
    return folded.length < 2 ? [] : [...new Set(folded.split(' '))];
  };

  const herePath = location.pathname.replace(/index\.html$/, '');

  // After a jump from search, the words that matched are marked in the section for a few seconds, so the visitor sees
  // why it matched. Where the browser has the CSS Custom Highlight API the text is left alone and only painted
  // (::highlight(search-match)); elsewhere each match is wrapped in a <mark> for that time, then unwrapped. Nothing
  // is hidden or moved. Matches follow the search's own rule: a word that starts with what was typed.
  const MARK_KEY = 'site-search:mark';
  const MARK_MS = 4000;
  let unmark = null;

  /** Where each token starts a word in `text`, as [start, end] pairs in order, overlaps merged. */
  const matchRanges = (text, tokens) => {
    const folded = fold(text);
    const ranges = tokens.flatMap((token) => wordStarts(folded, token).map((at) => [at, at + token.length]))
      .sort((a, b) => a[0] - b[0]);
    return ranges.reduce((merged, [start, end]) => {
      const last = merged[merged.length - 1];
      if (last && start <= last[1]) last[1] = Math.max(last[1], end);
      else merged.push([start, end]);
      return merged;
    }, []);
  };

  const textNodesIn = (root) => {
    const found = [];
    const walk = (node) => {
      if (node.nodeType === 3) found.push(node);
      else if (node.nodeType === 1 && !node.matches(SEARCH_SKIP)) Array.from(node.childNodes).forEach(walk);
    };
    walk(root);
    return found;
  };

  const markMatches = (root, tokens) => {
    unmark?.();
    if (!tokens.length) return;
    const hits = textNodesIn(root).map((node) => [node, matchRanges(node.data, tokens)]).filter(([, r]) => r.length);
    if (!hits.length) return;

    if (window.CSS?.highlights && typeof window.Highlight === 'function' && document.createRange) {
      const highlight = new window.Highlight(...hits.flatMap(([node, ranges]) => ranges.map(([start, end]) => {
        const range = document.createRange();
        range.setStart(node, start);
        range.setEnd(node, end);
        return range;
      })));
      CSS.highlights.set('search-match', highlight);
      const timer = setTimeout(() => unmark?.(), MARK_MS);
      unmark = () => { clearTimeout(timer); CSS.highlights.delete('search-match'); unmark = null; };
      return;
    }

    const marks = [];
    for (const [node, ranges] of hits) {
      const pieces = [];
      let at = 0;
      for (const [start, end] of ranges) {
        if (start > at) pieces.push(document.createTextNode(node.data.slice(at, start)));
        const mark = document.createElement('mark');
        mark.className = 'search-mark';
        mark.append(document.createTextNode(node.data.slice(start, end)));
        pieces.push(mark);
        marks.push(mark);
        at = end;
      }
      if (at < node.data.length) pieces.push(document.createTextNode(node.data.slice(at)));
      node.replaceWith(...pieces);
    }
    const timer = setTimeout(() => unmark?.(), MARK_MS);
    unmark = () => {
      clearTimeout(timer);
      for (const mark of marks) {
        const parent = mark.parentNode;
        mark.replaceWith(document.createTextNode(mark.textContent));
        parent?.normalize?.();
      }
      unmark = null;
    };
  };

  // The entries of one page, in document order.
  const indexPage = (doc, page) => {
    const main = doc.querySelector('main');
    if (!main) return [];
    const entries = [];

    const textOf = (el) => {
      if (el.nodeType === 3) return el.data;
      if (el.nodeType !== 1 || el.matches(SEARCH_SKIP)) return '';
      const inner = Array.from(el.childNodes, textOf).join('');
      return BLOCK_TAGS.has(el.tagName) ? ` ${inner} ` : inner;
    };

    const visit = (node, entry) => {
      if (node.nodeType === 3) {
        entry.parts.push(node.data);
        return;
      }
      if (node.nodeType !== 1) return;
      if (node.matches(SEARCH_SKIP)) {
        entry.parts.push(' '); // a skipped "·" between two words still separates them
        return;
      }
      if (isHeading(node) && !entry.title) {
        entry.title = collapse(textOf(node));
        entry.heading = node;
        return;
      }
      let current = entry;
      if (node.id && !isHeading(node)) {
        current = { id: node.id, page, parent: entry, title: '', heading: null, parts: [] };
        entries.push(current);
      }
      const block = BLOCK_TAGS.has(node.tagName);
      if (block) current.parts.push(' ');
      node.childNodes.forEach((child) => visit(child, current));
      if (block) current.parts.push(' ');
      // A section without a heading of its own is part of the section around it.
      if (current !== entry && !current.title) entry.parts.push(...current.parts);
    };

    const root = { id: '', page, parent: null, title: '', parts: [] };
    visit(main, root);

    return entries.filter((entry) => entry.title).map((entry) => {
      const trail = [];
      for (let up = entry.parent; up; up = up.parent) if (up.title) trail.unshift(up.title);
      if (trail[0] !== page.name) trail.unshift(page.name);
      const text = collapse(entry.parts.join(''));
      return {
        id: entry.id,
        page,
        href: page.path === herePath ? `#${entry.id}` : `${page.path}#${entry.id}`,
        title: entry.title,
        where: trail.join(' › '),
        text,
        heading: doc === document ? entry.heading : null,
        foldedTitle: fold(entry.title),
        foldedText: fold(text),
      };
    });
  };

  // Every entry that has each word of the query at the start of a word in its title or text, best first: a word
  // in the title counts for more than one in the text. Ties keep the page's order, this page first.
  const searchEntries = (entries, tokens) => {
    const results = [];
    entries.forEach((entry, order) => {
      let score = 0;
      for (const token of tokens) {
        const inTitle = wordStarts(entry.foldedTitle, token).length;
        const inText = wordStarts(entry.foldedText, token).length;
        if (!inTitle && !inText) return;
        score += 10 * Math.min(inTitle, 1) + Math.min(inText, 5);
      }
      results.push({ entry, score, order });
    });
    return results.sort((a, b) => b.score - a.score || a.order - b.order).slice(0, MAX_RESULTS).map((r) => r.entry);
  };

  // `text` from `start` to `end` as text and <mark> nodes, marking where the query's words start words.
  const highlighted = (text, folded, tokens, start = 0, end = text.length) => {
    const ranges = tokens
      .flatMap((token) => wordStarts(folded, token).map((at) => [at, at + token.length]))
      .filter(([from, to]) => from >= start && to <= end)
      .sort((a, b) => a[0] - b[0]);
    const nodes = [];
    let at = start;
    for (const [from, to] of ranges) {
      if (to <= at) continue;
      if (from > at) nodes.push(text.slice(at, from));
      const mark = document.createElement('mark');
      mark.textContent = text.slice(Math.max(from, at), to);
      nodes.push(mark);
      at = to;
    }
    if (at < end) nodes.push(text.slice(at, end));
    return nodes;
  };

  // About SNIPPET_LENGTH characters of the entry's text around its first match, cut at spaces.
  const snippet = (entry, tokens) => {
    const { text, foldedText } = entry;
    const first = Math.min(...tokens.map((token) => wordStarts(foldedText, token)[0] ?? Infinity));
    let start = 0;
    if (Number.isFinite(first) && first > 40) {
      const space = text.indexOf(' ', first - 40);
      start = space >= 0 && space < first ? space + 1 : first;
    }
    let end = Math.min(text.length, start + SNIPPET_LENGTH);
    if (end < text.length) {
      const space = text.lastIndexOf(' ', end);
      if (space > start) end = space;
    }
    return [
      ...(start > 0 ? ['…'] : []),
      ...highlighted(text, foldedText, tokens, start, end),
      ...(end < text.length ? ['…'] : []),
    ];
  };

  const searchToggle = document.querySelector('[data-search-toggle]');
  const searchPanel = document.getElementById('site-search');
  const searchInput = document.getElementById('site-search-input');
  const searchList = document.getElementById('site-search-results');
  const searchEmpty = document.querySelector('[data-search-empty]');
  const searchStatus = document.querySelector('[data-search-status]');

  if (searchToggle && searchPanel && searchInput && searchList) {
    let searchIndex = null;
    let results = [];
    let tokens = [];
    let active = -1;

    // This page first, then the others. A page that can't be fetched is left out.
    const loadIndex = () => {
      searchIndex ||= Promise.all(
        [...SEARCH_PAGES].sort((a, b) => (b.path === herePath) - (a.path === herePath)).map(async (page) => {
          if (page.path === herePath) return indexPage(document, page);
          try {
            const response = await fetch(page.path);
            if (!response.ok) return [];
            return indexPage(new DOMParser().parseFromString(await response.text(), 'text/html'), page);
          } catch {
            return [];
          }
        }),
      ).then((lists) => lists.flat());
      return searchIndex;
    };

    const options = () => searchList.querySelectorAll('[role="option"]');

    const setActive = (index) => {
      active = index;
      options().forEach((option, i) => option.setAttribute('aria-selected', String(i === index)));
      const option = options()[index];
      if (option) {
        searchInput.setAttribute('aria-activedescendant', option.id);
        option.scrollIntoView?.({ block: 'nearest' });
      } else {
        searchInput.removeAttribute('aria-activedescendant');
      }
    };

    const setListOpen = (open) => {
      searchList.hidden = !open;
      searchInput.setAttribute('aria-expanded', String(open));
      if (!open) setActive(-1);
    };

    const say = (message) => {
      if (searchStatus && searchStatus.textContent !== message) searchStatus.textContent = message;
    };

    const render = () => {
      searchList.replaceChildren(...results.map((entry, i) => {
        const option = document.createElement('li');
        option.id = `site-search-option-${i}`;
        option.className = 'site-search__option';
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', 'false');

        const title = document.createElement('span');
        title.className = 'site-search__title';
        title.append(...highlighted(entry.title, entry.foldedTitle, tokens));
        option.append(title);

        if (entry.where !== entry.title) {
          const where = document.createElement('span');
          where.className = 'site-search__where';
          where.textContent = entry.where;
          option.append(where);
        }

        if (entry.text) {
          const text = document.createElement('span');
          text.className = 'site-search__snippet';
          text.append(...snippet(entry, tokens));
          option.append(text);
        }
        return option;
      }));
    };

    const update = async () => {
      const query = searchInput.value;
      const entries = await loadIndex();
      if (query !== searchInput.value) return; // the visitor has typed more since
      tokens = queryTokens(query);
      results = tokens.length ? searchEntries(entries, tokens) : [];
      render();
      setListOpen(results.length > 0);

      const none = tokens.length > 0 && !results.length;
      if (searchEmpty) {
        searchEmpty.textContent = none ? `Nothing matches “${collapse(query)}”.` : '';
        searchEmpty.hidden = !none;
      }
      if (!tokens.length) say('');
      else if (none) say('No matches');
      else say(`${results.length} ${results.length === 1 ? 'match' : 'matches'}. Use the up and down arrow keys to choose one.`);
    };

    const openPanel = () => {
      searchPanel.hidden = false;
      searchToggle.setAttribute('aria-expanded', 'true');
      searchInput.focus();
      loadIndex();
      // Reopened with an earlier query: select it, so typing starts a new search and Enter or the arrows reuse it.
      if (searchInput.value) {
        searchInput.select();
        update();
      }
    };

    const closePanel = (returnFocus) => {
      setListOpen(false);
      searchPanel.hidden = true;
      searchToggle.setAttribute('aria-expanded', 'false');
      if (returnFocus) searchToggle.focus();
    };

    // Goes to a suggestion. On this page: scroll to it, open a career role's highlights when the match is in them,
    // move focus to its heading so the keyboard carries on from there, and mark the words that matched for a moment.
    // On another page, the words go with it in sessionStorage (never in the address) and are marked when it opens.
    const go = (index) => {
      const entry = results[index];
      if (!entry) return;
      if (entry.page.path !== herePath) {
        try {
          sessionStorage.setItem(MARK_KEY, JSON.stringify({ path: entry.page.path, id: entry.id, tokens }));
        } catch { /* storage blocked: the page opens without the marks */ }
        location.assign(entry.href);
        return;
      }
      closePanel(false);
      const target = document.getElementById(entry.id);
      if (!target) return;
      const toggle = target.querySelector('.more-toggle[aria-expanded="false"]');
      const points = target.querySelector('.role__points');
      if (toggle && points && tokens.some((token) => wordStarts(fold(points.textContent), token).length)) toggle.click();
      if (location.hash === `#${entry.id}`) target.scrollIntoView?.();
      else location.hash = entry.id;
      const heading = entry.heading || target;
      if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
      markMatches(target, tokens);
    };

    searchToggle.addEventListener('click', () => {
      if (searchPanel.hidden) openPanel();
      else closePanel(true);
    });

    searchInput.addEventListener('input', update);

    searchInput.addEventListener('keydown', (event) => {
      const count = results.length;
      const listOpen = !searchList.hidden;
      switch (event.key) {
        case 'ArrowDown':
          event.preventDefault();
          if (!count) return;
          if (!listOpen) {
            setListOpen(true);
            if (!event.altKey) setActive(0);
          } else {
            setActive((active + 1) % count);
          }
          break;
        case 'ArrowUp':
          event.preventDefault();
          if (!count) return;
          if (!listOpen) setListOpen(true);
          setActive(active <= 0 ? count - 1 : active - 1);
          break;
        case 'Enter':
          if (listOpen && count) {
            event.preventDefault();
            go(active >= 0 ? active : 0);
          }
          break;
        case 'Escape':
          event.preventDefault();
          if (listOpen) setListOpen(false);
          else closePanel(true);
          break;
        default:
      }
    });

    // Keep focus in the field when a suggestion is pressed, so the click lands.
    searchList.addEventListener('mousedown', (event) => event.preventDefault());
    searchList.addEventListener('click', (event) => {
      const option = event.target.closest('[role="option"]');
      if (option) go([...options()].indexOf(option));
    });

    // "/" opens search from anywhere on the page except a text field.
    document.addEventListener('keydown', (event) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
      if (event.target?.closest?.('input, textarea, select, [contenteditable]')) return;
      event.preventDefault();
      openPanel();
    });

    // Arrived from a search on another page: mark the words in the section it went to.
    try {
      const arrived = JSON.parse(sessionStorage.getItem(MARK_KEY) || 'null');
      sessionStorage.removeItem(MARK_KEY);
      const target = arrived && arrived.path === herePath && document.getElementById(arrived.id);
      if (target && location.hash === `#${arrived.id}` && Array.isArray(arrived.tokens)) markMatches(target, arrived.tokens);
    } catch { /* storage blocked or the note unreadable: nothing to mark */ }

    // Close when focus or a click goes elsewhere on the page.
    const outside = (target) => !searchPanel.contains(target) && !searchToggle.contains(target);
    document.addEventListener('focusin', (event) => {
      if (!searchPanel.hidden && outside(event.target)) closePanel(false);
    });
    document.addEventListener('click', (event) => {
      if (!searchPanel.hidden && outside(event.target)) closePanel(false);
    });
  }
})();
