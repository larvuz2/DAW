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
