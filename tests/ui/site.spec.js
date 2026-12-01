// UI tests: Playwright drives the running site in Chromium, as a visitor or the owner would, with everything outside
// the site played by the stand-ins in stand-ins.js. Run with tests/ui/run.sh; CI runs them on every push and pull
// request.

import { COMMITS_API, DAY, HOUR, LIVE_SITE, REPOS_API, ago, commit, expect, repo, test } from './stand-ins.js';

const freshSnapshot = (takenAgo = 2 * HOUR) => ({
  generatedAt: ago(takenAgo),
  commits: { 'ShayanZafar/ShayanZafar.Github.io': [commit('s1', ago(DAY), 'From the snapshot'), commit('s2', ago(2 * DAY), 'Also from the snapshot')] },
  repos: [repo('Newer', ago(5 * DAY), { homepage: 'https://newer.example.com/' })],
});

test('the home page shows about and Now, how I lead, career and projects', async ({ page }) => {
  // A year on, the figures written into the page (14 and 7 years) update themselves: 15 years since April 2012,
  // 8 since June 2019.
  await page.clock.setFixedTime(new Date('2027-07-01T12:00:00Z'));
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Shayan Zafar Ahmad');
  await expect(page.locator('[data-years-since="2012-04"]')).toHaveText(['15', '15', '15']);
  await expect(page.locator('[data-years-since="2019-06"]')).toHaveText(['8', '8', '8']);

  const nav = page.getByRole('navigation', { name: 'Sections' });
  for (const [name, id] of [['About', 'about'], ['How I lead', 'how-i-lead'], ['Career', 'career'], ['Projects', 'projects']]) {
    await nav.getByRole('link', { name, exact: true }).click();
    await expect(page.locator(`#${id}`)).toBeInViewport();
    await expect(nav.getByRole('link', { name, exact: true })).toHaveAttribute('aria-current', 'true');
  }
  // Systems jumps to the systems block inside Career.
  await nav.getByRole('link', { name: 'Systems', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Systems I’ve worked on' })).toBeInViewport();
  await expect(page.locator('#about').getByRole('heading', { name: 'Now' })).toBeVisible();

  // Each role's highlights open under its summary and close again.
  const toggle = page.locator('.more-toggle').first();
  const highlights = page.locator(`#${await toggle.getAttribute('aria-controls')}`);
  await expect(highlights).toBeHidden();
  await toggle.click();
  await expect(highlights).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(toggle).toHaveText('Hide highlights');
  await toggle.click();
  await expect(highlights).toBeHidden();

  // Readable in light and dark, and at phone width without sideways scrolling.
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.emulateMedia({ colorScheme: 'light' });
  const light = await background();
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await background()).not.toBe(light);
  await page.setViewportSize({ width: 375, height: 800 });
  await expect(page.locator('#career')).toBeAttached();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

  // On a phone the section links sit in a second row of the header, and a section's heading lands below the header.
  await nav.getByRole('link', { name: 'Career', exact: true }).click();
  await expect(page).toHaveURL(/#career$/);
  await expect.poll(async () => {
    const header = await page.locator('#site-header').boundingBox();
    const heading = await page.locator('#career h2').boundingBox();
    return heading.y >= header.y + header.height && heading.y < 400;
  }).toBe(true);
});

test("the project cards show the snapshot, then GitHub's API when the snapshot is stale", async ({ page, site }) => {
  const commits = page.locator('[data-gh-commits] li');
  const badge = page.locator('.project [data-gh-source]');
  const repos = page.locator('[data-gh-repos] .repo__name');
  site.github = { [COMMITS_API]: [commit('l1', ago(HOUR), 'Live from GitHub')], [REPOS_API]: [repo('LiveRepo', ago(HOUR))] };
  const tab = ' (opens in new tab)'; // each link to GitHub ends with this note for screen readers

  // A fresh snapshot: shown, with no call to GitHub.
  site.snapshot = freshSnapshot();
  await page.goto('/');
  await expect(commits).toHaveText([`Oct 17From the snapshot${tab}`, `Oct 16Also from the snapshot${tab}`]);
  await expect(badge).toHaveText('Synced 2 hours ago');
  await expect(repos).toHaveText([`Newer${tab}`]);
  await expect(page.locator('.more-repos').getByRole('link', { name: 'Live site' })).toHaveAttribute('href', 'https://newer.example.com/');
  expect(site.external.filter((url) => url.startsWith('https://api.github.com/'))).toEqual([]);

  // Over 12 hours old: replaced by what GitHub's API answers, marked Live.
  site.snapshot = freshSnapshot(13 * HOUR);
  await page.reload();
  await expect(commits).toHaveText([`Oct 18Live from GitHub${tab}`]);
  await expect(badge).toHaveText('Live');
  await expect(repos).toHaveText([`LiveRepo${tab}`]);
  expect(site.external).toEqual(expect.arrayContaining([COMMITS_API, REPOS_API]));

  // No snapshot and GitHub refusing: the commits written into the page stay, and "More on GitHub" stays hidden.
  site.snapshot = null;
  site.github = { [COMMITS_API]: { status: 403, body: { message: 'API rate limit exceeded' } }, [REPOS_API]: { status: 403, body: {} } };
  await page.reload();
  await expect(commits.first()).toContainText('Instructions point at the README section');
  await expect(badge).toBeHidden();
  await expect(page.locator('.more-repos')).toBeHidden();
  await expect(page.getByRole('link', { name: 'All repositories on GitHub' })).toBeVisible();
});

test('the résumé button opens the viewer, which downloads the PDF, and the print layout renders to at most 2 pages', async ({ page }) => {
  await page.goto('/');
  await page.locator('.site-header').getByRole('link', { name: 'Résumé' }).click();
  await expect(page).toHaveURL(/\/resume\/$/);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download PDF' }).click()]);
  expect(download.suggestedFilename()).toBe('Shayan_Zafar_Ahmad_Resume.pdf');

  // The hero's Résumé button sits beside "Request an intro call" on desktop and right under it on a phone, where
  // the call takes the full width and the other buttons go two to a row. It opens the viewer.
  await page.goto('/');
  const hero = page.locator('.hero__actions');
  const call = hero.getByRole('link', { name: /Request an intro call/ });
  const resume = hero.getByRole('link', { name: 'Résumé' });
  let [c, r] = [await call.boundingBox(), await resume.boundingBox()];
  expect(Math.abs(c.y - r.y)).toBeLessThan(4);
  expect(r.x).toBeGreaterThan(c.x + c.width);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    [c, r] = [await call.boundingBox(), await resume.boundingBox()];
    expect(Math.abs(r.x - c.x)).toBeLessThan(2);
    expect(r.y).toBeGreaterThan(c.y + c.height);
    expect(r.y - (c.y + c.height)).toBeLessThan(20);
    const email = await hero.getByRole('link', { name: 'Email me' }).boundingBox();
    expect(Math.abs(email.y - r.y)).toBeLessThan(4);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await resume.click();
  await expect(page).toHaveURL(/\/resume\/$/);
  await page.setViewportSize({ width: 1280, height: 800 });

  await page.goto('/');

  await page.emulateMedia({ media: 'print' });
  const printed = await page.locator('body').innerText();
  for (const text of ['Shayan Zafar Ahmad', 'SUMMARY', 'EXPERIENCE', 'EDUCATION', 'Sep 2024', 'T-SQL']) expect(printed).toContain(text);
  expect(printed).not.toMatch(/\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/);
  await expect(page.locator('.site-header')).toBeHidden();
  await expect(page.locator('#contact')).toBeHidden();

  const pdf = await page.pdf({ preferCSSPageSize: true });
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page(?![a-z])/g) || []).length;
  expect(pages).toBeGreaterThanOrEqual(1);
  expect(pages).toBeLessThanOrEqual(2);
});

test('the résumé viewer shows both pages, fits a phone in light and dark, and downloads the PDF', async ({ page }) => {
  await page.goto('/');
  await page.locator('.site-header').getByRole('link', { name: 'Résumé' }).click();
  await expect(page).toHaveURL(/\/resume\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Résumé');

  const pages = page.locator('.resume-page img');
  await expect(pages).toHaveCount(2);
  for (const img of await pages.all()) {
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((el) => el.complete && el.naturalWidth)).toBeGreaterThan(0);
  }

  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Download PDF' }).click()]);
  expect(pdf.suggestedFilename()).toBe('Shayan_Zafar_Ahmad_Resume.pdf');
  await expect(page.locator('a[download]')).toHaveCount(1);

  // The page stays white paper in dark mode, and at phone width it fills the width without sideways scrolling.
  const sheet = () => pages.first().evaluate((el) => getComputedStyle(el).backgroundColor);
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await sheet()).toBe('rgb(255, 255, 255)');
  // On a 390px phone the header stays on one line: the Résumé button shows its icon and the name beside the logo
  // steps aside, as it does on pages with search.
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(page.locator('.brand__name')).toBeHidden();
  const top = async (selector) => (await page.locator(`.site-header ${selector}`).boundingBox()).y;
  expect(Math.abs((await top('.site-header__resume')) - (await top('a[href="/#contact"]')))).toBeLessThan(4);
  await page.setViewportSize({ width: 375, height: 800 });
  const box = await pages.first().boundingBox();
  expect(box.width).toBeGreaterThan(300);
  expect(box.height / box.width).toBeCloseTo(792 / 612, 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test('How I work shows its three parts and links back to the home page', async ({ page, site }) => {
  await page.goto('/how-i-work/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('How I work');
  const toc = page.getByRole('navigation', { name: 'On this page' });
  for (const name of ['As an engineer', 'As a manager', 'Where AI fits']) {
    await toc.getByRole('link', { name }).click();
    await expect(page.getByRole('heading', { level: 2, name })).toBeInViewport();
  }
  expect(site.external.filter((url) => new URL(url).hostname === 'api.github.com')).toEqual([]);
  await page.locator('.article__back').click();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Shayan Zafar Ahmad');
});

test('System design shows each project with a diagram that fits a phone in light and dark, and opens it in draw.io', async ({ page, site }) => {
  await page.goto('/');
  await page.getByRole('link', { name: /How the four products are built/ }).click();
  await expect(page).toHaveURL('/system-design/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('System design');

  const toc = page.getByRole('navigation', { name: 'On this page' });
  for (const name of ['Proximity', 'Cookery', 'Corpus', 'ThirteenF']) {
    await toc.getByRole('link', { name }).click();
    await expect(page.getByRole('heading', { level: 2, name })).toBeInViewport();
    await expect(page.getByRole('list', { name: `How ${name} fits together` })).toBeVisible();
  }

  // On a laptop the boxes run left to right; on a phone they stack, in both themes, without sideways scrolling.
  // Both boxes are measured in one go: the page may still be scrolling after the jump above, and two separate reads
  // would see it at different scroll positions.
  const boxes = page.getByRole('list', { name: 'How Proximity fits together' }).getByRole('listitem');
  const firstTwo = () => boxes.evaluateAll((els) => els.slice(0, 2).map((el) => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return { x, y, width, height };
  }));
  const [first, second] = await firstTwo();
  expect(second.x).toBeGreaterThan(first.x + first.width);
  await page.setViewportSize({ width: 390, height: 800 });
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    const [top, next] = await firstTwo();
    expect(next.y).toBeGreaterThan(top.y + top.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  }
  const box = (prop) => boxes.first().evaluate((el, p) => getComputedStyle(el)[p], prop);
  expect(await box('backgroundColor')).toBe('rgb(19, 22, 28)');

  // "Open in draw.io" opens an editable copy in a new tab; the page itself loads nothing from diagrams.net.
  expect(site.external.filter((url) => new URL(url).hostname === 'app.diagrams.net')).toEqual([]);
  const [tab] = await Promise.all([
    page.waitForEvent('popup'),
    page.locator('#proximity').getByRole('link', { name: 'Open in draw.io' }).click(),
  ]);
  await tab.waitForLoadState();
  expect(tab.url()).toMatch(/^https:\/\/app\.diagrams\.net\/#R[A-Za-z0-9%]+/);
});

test('the intro-call, email and LinkedIn links go where they say, outside ones in a new tab that screen readers announce, with GoatCounter loaded to count them', async ({ page, site }) => {
  await page.goto('/');
  const contact = page.locator('#contact');
  await contact.scrollIntoViewIfNeeded();

  // Outside links open in a new tab; screen readers hear that in the link's name, and the note isn't shown.
  const callLink = contact.getByRole('link', { name: /Request an intro call/ });
  await expect(callLink).toHaveAccessibleName(/\(opens in new tab\)$/);
  await expect(callLink.locator('.new-tab')).toHaveCSS('position', 'absolute');
  expect(await callLink.locator('.new-tab').evaluate((el) => el.getBoundingClientRect().width)).toBeLessThanOrEqual(1);
  const [call] = await Promise.all([page.waitForEvent('popup'), callLink.click()]);
  await expect(call).toHaveURL('https://cal.com/shayan-zafar-ahmad/intro-call');
  await call.close();
  const [linkedin] = await Promise.all([page.waitForEvent('popup'), contact.getByRole('link', { name: /LinkedIn/ }).click()]);
  await expect(linkedin).toHaveURL('https://www.linkedin.com/in/shayan-zafar-ahmad-85351023/');
  await linkedin.close();
  await expect(contact.getByRole('link', { name: /shayan\.zafar\.ahmad@gmail\.com|Email me/ })).toHaveAttribute('href', 'mailto:shayan.zafar.ahmad@gmail.com');

  for (const link of await contact.locator('a[data-goatcounter-click]').all()) {
    await expect(link).toHaveAttribute('data-goatcounter-title', /\S/);
  }
  // GoatCounter's script loads once, and counts this page view.
  expect(site.external.filter((url) => url === 'https://gc.zgo.at/count.js')).toHaveLength(1);
  await expect.poll(() => site.counts).toEqual(['/']);
});

test('a missing address shows the 404 page, counts it as "404: /path" and leads home', async ({ page, site }) => {
  // GitHub Pages answers any missing address with 404.html; the local server does not, so stand in for it.
  await page.route('**/no/such/page', async (route) => {
    const notFound = await route.fetch({ url: new URL('/404.html', route.request().url()).href });
    await route.fulfill({ status: 404, contentType: 'text/html', body: await notFound.text() });
  });
  const response = await page.goto('/no/such/page');
  expect(response.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found');
  // Styled from the root, so it works at any depth.
  expect(await page.locator('.btn--primary').evaluate((el) => getComputedStyle(el).display)).not.toBe('inline');
  await expect.poll(() => site.counts).toEqual(['404: /no/such/page']);

  await page.getByRole('link', { name: 'Go to shayanzafar.github.io' }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Shayan Zafar Ahmad');
});

test('/admin/ links to the dashboard and shows whether this browser is counted', async ({ page, site }) => {
  await page.goto('/admin/');
  await expect(page.locator('[data-gc-status]')).toHaveText('Open this page on shayanzafar.github.io to see whether this browser is counted.');
  await expect(page.getByRole('link', { name: 'Open the GoatCounter dashboard' })).toHaveAttribute('href', 'https://shayanzafar.goatcounter.com/');

  // On the live site (played by the local copy), the page reads GoatCounter's switch from this browser's storage.
  site.liveOrigin();
  await page.goto(`${LIVE_SITE}/admin/`);
  const status = page.locator('[data-gc-status]');
  const toggle = page.locator('[data-gc-toggle]');
  await expect(status).toHaveText('This browser is counted.');
  await expect(toggle).toHaveText('Stop counting this browser');
  await expect(toggle).toHaveAttribute('href', `${LIVE_SITE}/#toggle-goatcounter`);

  await page.evaluate(() => localStorage.setItem('skipgc', 't'));
  await page.reload();
  await expect(status).toHaveText('This browser is not counted.');
  await expect(toggle).toHaveText('Count this browser again');

  // The owner's page is never counted.
  expect(site.external.filter((url) => ['gc.zgo.at', 'shayanzafar.goatcounter.com'].includes(new URL(url).hostname))).toEqual([]);
  expect(site.counts).toEqual([]);
});

test('site search suggests sections from every page as you type, goes to the one picked by keyboard or mouse, and briefly highlights the words that matched', async ({ page }) => {
  await page.goto('/');
  const button = page.getByRole('button', { name: 'Search' });
  const box = page.getByRole('combobox', { name: 'Search this site' });
  const list = page.getByRole('listbox', { name: 'Matching sections' });
  await expect(box).toBeHidden();

  // "/" opens it with focus in the field; suggestions follow what's typed.
  await page.keyboard.press('/');
  await expect(box).toBeFocused();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await box.pressSequentially('kafka');
  await expect(list).toBeVisible();
  await expect(box).toHaveAttribute('aria-expanded', 'true');
  await expect(list.getByRole('option').first()).toContainText('Sportsbook APIs');
  await expect(page.getByRole('status')).toHaveText(/^\d+ match(es)?\. Use the up and down arrow keys/);

  // Down arrow and Enter go to the section on this page; focus moves to its heading.
  await page.keyboard.press('ArrowDown');
  await expect(box).toHaveAttribute('aria-activedescendant', 'site-search-option-0');
  await expect(list.getByRole('option', { selected: true })).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#role-draftkings$/);
  await expect(page.locator('#role-draftkings')).toBeInViewport();
  await expect(page.locator('#role-draftkings h3')).toBeFocused();
  await expect(box).toBeHidden();

  // The words that matched are highlighted in that section for a few seconds, without changing its text.
  const marked = () => page.evaluate(() => {
    const ranges = [...(CSS.highlights.get('search-match') ?? [])];
    return ranges.map((range) => range.toString().toLowerCase());
  });
  await expect.poll(marked).toContain('kafka');
  await expect.poll(marked, { timeout: 8000 }).toEqual([]);

  // Escape closes the list, then search, with focus back on the button.
  await button.click();
  await box.fill('hiring');
  await expect(list).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(list).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(box).toBeHidden();
  await expect(button).toBeFocused();

  // A suggestion from How I work, picked with the mouse, opens that page at the section.
  await button.click();
  await box.fill('interviews');
  await list.getByRole('option', { name: /Interviews should look like the job/ }).click();
  await expect(page).toHaveURL(/\/how-i-work\/#interviews-like-the-job$/);
  await expect(page.locator('#interviews-like-the-job')).toBeInViewport();
  await expect.poll(marked).toContain('interviews'); // carried over to the other page

  // It fits a phone in light and dark, with no sideways scrolling.
  await page.setViewportSize({ width: 375, height: 800 });
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    if (await box.isHidden()) await button.click();
    await box.fill('lead');
    await expect(page.locator('.brand__name')).toBeHidden(); // hidden below 31rem, where the header needs the room
    await expect(list).toBeVisible();
    await expect(list.getByRole('option').first()).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  }
});
