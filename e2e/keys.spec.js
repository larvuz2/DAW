// GGS Keys (/keys.html) in a real browser, served by the studio with its own security headers: a USB keyboard (a
// pretend Web MIDI input) plays into it, the left hand names the chord, the paths and the keyboard's ghost keys follow.
import { test, expect } from '@playwright/test';

test('GGS Keys: a MIDI keyboard plays, the left hand names the chord, the paths follow', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(() => {
    const input = { id: 'kb1', name: 'Test Piano', manufacturer: 'Test', onmidimessage: null };
    window.__send = (...bytes) => input.onmidimessage && input.onmidimessage({ data: new Uint8Array(bytes) });
    navigator.requestMIDIAccess = async () => ({ inputs: new Map([['kb1', input]]), outputs: new Map(), onstatechange: null });
    // variety 0: the same chords give the same paths (every visit draws anew otherwise)
    localStorage.setItem('ggs.keys.v1', JSON.stringify({ variety: 0 }));
  });
  await page.goto('/keys.html');
  await expect(page).toHaveTitle('GGS Keys');
  await page.click('#midi-pill');
  await expect(page.locator('#midi-text')).toHaveText('Test Piano');
  await expect(page.locator('#midi-pill')).toHaveAttribute('data-state', 'ok');
  const state = () => page.evaluate(() => { const s = window.ggsKeys.engine.state; return { chord: s.current?.name, left: s.left, right: s.right, paths: s.suggestions.map((x) => x.name), focus: s.suggestions[0]?.voicing.notes }; });
  // C E G in the left hand, E5 on top
  for (const n of [48, 52, 55, 76]) await page.evaluate((n) => window.__send(0x90, n, 100), n);
  await expect.poll(async () => (await state()).chord).toBe('C');
  const s = await state();
  expect(s.left).toEqual([48, 52, 55]);
  expect(s.right).toEqual([76]);
  expect(s.paths).toEqual(expect.arrayContaining(['F', 'Am']));
  // the settings drawer opens and changes what is shown
  await page.click('#btn-settings');
  await expect(page.locator('#drawer')).toHaveAttribute('data-open', 'true');
  await page.selectOption('#set-split', 'note');
  await expect(page.locator('#row-split-note')).toBeVisible();
  await page.click('#btn-close');
  // zoom: fewer keys, then back
  const label = await page.textContent('#range-label');
  await page.click('#zoom-in');
  await expect(page.locator('#range-label')).not.toHaveText(label);
  // no horizontal scrolling at phone width
  await page.setViewportSize({ width: 400, height: 820 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('the studio serves GGS Keys with its own security headers', async ({ request }) => {
  const res = await request.get('/keys.html');
  expect(res.status()).toBe(200);
  expect(res.headers()['content-security-policy']).toContain("script-src 'self'");
  // Web MIDI is not switched off by the studio's permissions policy
  expect(res.headers()['permissions-policy'] || '').not.toMatch(/midi=\(\)/);
});

test('GGS Keys: the Rhythm tab teaches the values and checks an answer', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/keys.html');
  await page.click('.tabs [data-view=rhythm]');
  await expect(page.locator('#rhythm-view')).toBeVisible();
  await expect(page.locator('#map')).toBeHidden();
  await expect(page.locator('#rh-meter')).toHaveValue('4/4');
  // learn: a card plays its bar (the playhead's job exists while it sounds)
  await page.click('.rh-card >> nth=2');
  await expect(page.locator('#rh-title')).toContainText('Negra');
  await expect.poll(() => page.evaluate(() => window.ggsKeys.rhythm.state.playing)).toBe(true);
  // listen & choose: four options, one of them right
  await page.click('[data-mode=choose]');
  await expect(page.locator('.rh-option')).toHaveCount(4);
  await page.click('.rh-option >> nth=0');
  await expect(page.locator('.rh-option.right')).toHaveCount(1);
  await expect(page.locator('#rh-score')).toContainText('/ 1 right');
  // listen & write: write the answer itself, it checks as right
  await page.click('[data-mode=write]');
  await page.evaluate(() => { const r = window.ggsKeys.rhythm; for (const e of r.state.question.answer) r.addWritten({ ...e }); });
  await page.click('#rh-check');
  await expect(page.locator('#rh-title')).toHaveText('Right!');
  // another time signature, and back to the harmony map
  await page.selectOption('#rh-meter', '6/8');
  await expect(page.locator('#rh-beat-unit')).toContainText('dotted quarters');
  await page.click('.tabs [data-view=harmony]');
  await expect(page.locator('#map')).toBeVisible();
  expect(errors).toEqual([]);
});

test('GGS Keys: Chords & Scales — a scale note by note, a chord, a progression where one key moves', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/keys.html');
  await page.click('.tabs [data-view=learn]');
  await expect(page.locator('#learn-view')).toBeVisible();
  await expect(page.locator('#keys')).toBeVisible(); // the keyboard stays
  await expect(page.locator('#ln-title')).toHaveText('The C major scale');
  const play = (ns) => page.evaluate((ns) => { for (const n of ns) window.ggsKeys.noteOn(n, 0.8); }, ns);
  const lift = (ns) => page.evaluate((ns) => { for (const n of ns) window.ggsKeys.noteOff(n); }, ns);
  // the C major scale up and down
  for (const n of [60, 62, 64, 65, 67, 69, 71, 72, 71, 69, 67, 65, 64, 62, 60]) { await play([n]); await lift([n]); }
  await expect(page.locator('#ln-feedback')).toContainText('C Ionian');
  await expect(page.locator('.ln-lesson[data-id=s1]')).toHaveClass(/done/);
  // a wrong chord is explained, the right one moves on
  await page.click('.ln-lesson[data-id=c1]');
  const first = await page.evaluate(() => window.ggsKeys.learn.state.items[0].notes);
  await play([61, 66, 70]);
  await expect(page.locator('#ln-feedback')).toContainText('Not yet');
  await lift([61, 66, 70]);
  await play(first);
  await expect.poll(() => page.evaluate(() => window.ggsKeys.learn.state.index)).toBe(1);
  await lift(first);
  // move one key: hold the chord, move the key with the arrow
  await page.click('.ln-lesson[data-id=p2]');
  const chain = await page.evaluate(() => window.ggsKeys.learn.state.items.map((x) => x.notes));
  await play(chain[0]);
  for (let i = 1; i < chain.length; i++) { await lift(chain[i - 1].filter((n) => !chain[i].includes(n))); await play(chain[i].filter((n) => !chain[i - 1].includes(n))); }
  await expect.poll(() => page.evaluate(() => window.ggsKeys.learn.state.finished)).toBe(true);
  // another mode changes the scale and its chords
  await page.selectOption('#ln-root', 'D');
  await page.selectOption('#ln-mode', 'dorian');
  await expect(page.locator('#ln-mode-card h3')).toHaveText('D Dorian');
  await expect(page.locator('.ln-dia button').first()).toContainText('Dm');
  expect(errors).toEqual([]);
});
