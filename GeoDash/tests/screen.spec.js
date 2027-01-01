const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;

/** Opens the game and fails the test on any uncaught page error. */
async function open(page) {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(GAME);
    // These are script-scoped, so they are global bindings but not properties of `window`.
    await page.waitForFunction(() => typeof menu !== 'undefined' && menu === 'level');
    await page.waitForTimeout(250);
    page.__errors = errors;
    return errors;
}

/** Leaves the level menu and starts level `n` (0-based). */
async function startLevel(page, n = 0) {
    await page.locator('.level-card').nth(n).click();
    await expect.poll(() => page.evaluate(() => menu !== null)).toBe(false);
}

/** The visible bounding boxes of the HUD elements that are on screen. */
async function hudBoxes(page) {
    return page.evaluate(() => {
        const ids = ['hamburger', 'stats', 'menu-bar', 'progress-bar', 'biome-name', 'coin-count'];
        const out = [];
        for (const id of ids) {
            const el = document.getElementById(id);
            if (!el) continue;
            const s = getComputedStyle(el);
            if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) continue;
            const r = el.getBoundingClientRect();
            if (r.width <= 0 || r.height <= 0) continue;
            out.push({ id, left: r.left, top: r.top, right: r.right, bottom: r.bottom });
        }
        return out;
    });
}

function overlaps(a, b) {
    return a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
}

function overlappingPairs(boxes) {
    const bad = [];
    for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
            if (overlaps(boxes[i], boxes[j])) bad.push(`${boxes[i].id} overlaps ${boxes[j].id}`);
        }
    }
    return bad;
}

test.describe('Leaped over a Wall on the screen', () => {
    test('boots into the level menu with no errors', async ({ page }) => {
        const errors = await open(page);
        await expect(page.locator('#level-select-overlay')).toBeVisible();
        expect(await page.evaluate(() => menu !== null)).toBe(true);
        expect(errors).toEqual([]);
    });

    test('offers all 110 levels', async ({ page }) => {
        await open(page);
        await expect(page.locator('.level-card')).toHaveCount(110);
        expect(await page.evaluate(() => LEVELS.filter((l) => l.secret).length)).toBe(10);
    });

    for (const size of [
        { width: 1280, height: 800 },
        { width: 800, height: 600 },
        { width: 1024, height: 600 },
    ]) {
        test(`level cards keep the name clear of the score at ${size.width}x${size.height}`, async ({ page }) => {
            await page.setViewportSize(size);
            await open(page);
            // A long level name must not run up against the percentage: there
            // has to be a visible gap between the two halves of the card.
            const bad = await page.evaluate(() => {
                const out = [];
                for (const card of [...document.querySelectorAll('.level-card')].slice(0, 12)) {
                    const l = card.querySelector('.card-left').getBoundingClientRect();
                    const r = card.querySelector('.card-right').getBoundingClientRect();
                    if (r.left - l.right < 8) {
                        out.push(`${card.querySelector('.card-title').innerText} (${Math.round(r.left - l.right)}px)`);
                    }
                }
                return out;
            });
            expect(bad, 'these level cards crowd the name against the score').toEqual([]);
        });
    }

    test('the level names are the same on every load', async ({ page }) => {
        await open(page);
        const first = await page.evaluate(() => LEVELS.slice(0, 5).map((l) => l.name));
        await page.reload();
        await page.waitForFunction(() => typeof menu !== 'undefined' && menu === 'level');
        expect(await page.evaluate(() => LEVELS.slice(0, 5).map((l) => l.name))).toEqual(first);
    });

    // --- the playfield is never stretched -------------------------------------

    for (const size of [
        { width: 1280, height: 800 },
        { width: 1024, height: 600 },
        { width: 1600, height: 900 },
        { width: 800, height: 900 },
    ]) {
        test(`keeps the playfield at 16:9 in a ${size.width}x${size.height} window`, async ({ page }) => {
            await page.setViewportSize(size);
            await open(page);
            const r = await page.locator('#gameCanvas').boundingBox();
            expect(r.width / r.height).toBeCloseTo(16 / 9, 1);
            // ...and it fits inside the window.
            expect(r.width).toBeLessThanOrEqual(size.width + 1);
            expect(r.height).toBeLessThanOrEqual(size.height + 1);
            // ...and it is as big as it can be in at least one direction.
            expect(Math.max(r.width / size.width, r.height / size.height)).toBeGreaterThan(0.97);
        });
    }

    test('re-fits the playfield when the window is resized', async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 800 });
        await open(page);
        await page.setViewportSize({ width: 700, height: 900 });
        await page.waitForTimeout(250);
        const r = await page.locator('#gameCanvas').boundingBox();
        expect(r.width / r.height).toBeCloseTo(16 / 9, 1);
        expect(r.width).toBeLessThanOrEqual(701);
    });

    // --- playing --------------------------------------------------------------

    test('clicking the play area starts the run and presses', async ({ page }) => {
        await open(page);
        await startLevel(page);
        expect(await page.evaluate(() => state.status === 'running')).toBe(false);
        const box = await page.locator('#gameCanvas').boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        await expect.poll(() => page.evaluate(() => state.status === 'running' && state.holding)).toBe(true);
        await page.mouse.up();
        await expect.poll(() => page.evaluate(() => state.holding)).toBe(false);
    });

    test('clicking the letterbox band outside the playfield also jumps', async ({ page }) => {
        await page.setViewportSize({ width: 900, height: 900 });
        await open(page);
        await startLevel(page);
        const box = await page.locator('#gameCanvas').boundingBox();
        // Somewhere below the playfield but still on the page.
        const y = Math.min(898, box.y + box.height + 20);
        await page.mouse.move(450, y);
        await page.mouse.down();
        await expect.poll(() => page.evaluate(() => state.status === 'running' && state.holding)).toBe(true);
        await page.mouse.up();
    });

    test('space jumps and the run makes progress', async ({ page }) => {
        await open(page);
        await startLevel(page);
        await page.keyboard.press('Space');
        await expect.poll(() => page.evaluate(() => state.status === 'running')).toBe(true);
        await expect.poll(() => page.evaluate(() => state.run.scroll), { timeout: 4000 }).toBeGreaterThan(200);
        await expect.poll(() => page.evaluate(() => Number(document.getElementById('perc').innerText.replace('%', ''))), {
            timeout: 6000,
        }).toBeGreaterThan(0);
    });

    test('escape pauses and resumes', async ({ page }) => {
        await open(page);
        await startLevel(page);
        await page.keyboard.press('Space');
        await expect.poll(() => page.evaluate(() => state.status === 'running')).toBe(true);
        await page.keyboard.press('Escape');
        await expect.poll(() => page.evaluate(() => state.paused)).toBe(true);
        await expect(page.locator('#pause-overlay')).toBeVisible();
        const frozen = await page.evaluate(() => state.run.scroll);
        await page.waitForTimeout(400);
        expect(await page.evaluate(() => state.run.scroll)).toBe(frozen);
        await page.locator('#pause-resume-btn').click();
        await expect.poll(() => page.evaluate(() => state.paused)).toBe(false);
        await expect.poll(() => page.evaluate(() => state.run.scroll)).toBeGreaterThan(frozen);
    });

    test('the pause button and the menu button work', async ({ page }) => {
        await open(page);
        await startLevel(page);
        await page.keyboard.press('Space');
        await expect.poll(() => page.evaluate(() => state.status === 'running')).toBe(true);
        await page.locator('#pause-btn').click();
        await expect(page.locator('#pause-overlay')).toBeVisible();
        await page.locator('#pause-exit-btn').click();
        await expect(page.locator('#level-select-overlay')).toBeVisible();
        expect(await page.evaluate(() => menu !== null)).toBe(true);
    });

    // --- HUD ------------------------------------------------------------------

    for (const size of [
        { width: 1600, height: 900 },
        { width: 1280, height: 800 },
        { width: 1024, height: 600 },
        { width: 820, height: 1100 },
        // Short and wide: the hardest case for a single-row HUD, and the shape
        // of a phone held sideways.
        { width: 900, height: 420 },
        { width: 760, height: 400 },
        { width: 620, height: 360 },
    ]) {
        test(`the HUD does not overlap itself at ${size.width}x${size.height}`, async ({ page }) => {
            await page.setViewportSize(size);
            await open(page);
            await startLevel(page);
            expect(overlappingPairs(await hudBoxes(page))).toEqual([]);
        });
    }

    for (const size of [
        { width: 1024, height: 600 },
        { width: 760, height: 400 },
    ]) {
        test(`the HUD stays inside a ${size.width}x${size.height} window`, async ({ page }) => {
            await page.setViewportSize(size);
            await open(page);
            await startLevel(page);
            for (const b of await hudBoxes(page)) {
                expect(b.left, `${b.id} is off the left edge`).toBeGreaterThanOrEqual(-1);
                expect(b.right, `${b.id} is off the right edge`).toBeLessThanOrEqual(size.width + 1);
                expect(b.top, `${b.id} is above the top edge`).toBeGreaterThanOrEqual(-1);
                expect(b.bottom, `${b.id} is below the bottom edge`).toBeLessThanOrEqual(size.height + 1);
            }
        });
    }

    test('the HUD stays readable when the window is small', async ({ page }) => {
        await page.setViewportSize({ width: 760, height: 400 });
        await open(page);
        await startLevel(page);
        const sizes = await page.evaluate(() =>
            ['perc', 'best-perc', 'attempts', 'mode-badge', 'biome-name', 'coin-count', 'pause-btn']
                .map((id) => document.getElementById(id))
                .filter((el) => el && el.getBoundingClientRect().width > 0)
                .map((el) => ({ id: el.id, px: parseFloat(getComputedStyle(el).fontSize) }))
        );
        expect(sizes.length).toBeGreaterThan(4);
        for (const s of sizes) expect(s.px, `${s.id} is too small to read`).toBeGreaterThanOrEqual(10);
    });

    test('the banner and the toast are parked out of sight until they fire', async ({ page }) => {
        // They slide in from above the HUD layer. On a letterboxed window that
        // parking spot is inside the window, so it has to be clipped away.
        await page.setViewportSize({ width: 800, height: 900 });
        await open(page);
        await startLevel(page);

        const shown = () => page.evaluate(() => {
            const ui = document.getElementById('ui-layer');
            const clipped = getComputedStyle(ui).overflow !== 'visible';
            const box = ui.getBoundingClientRect();
            return ['new-best-banner', 'toast'].map((id) => {
                const el = document.getElementById(id);
                const s = getComputedStyle(el);
                const r = el.getBoundingClientRect();
                if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) {
                    return { id, visible: false };
                }
                // Visible area once the HUD layer's own clipping is applied.
                const top = clipped ? Math.max(r.top, box.top) : r.top;
                const bottom = clipped ? Math.min(r.bottom, box.bottom) : r.bottom;
                return { id, visible: bottom - top > 1 && r.bottom > 0 && r.top < window.innerHeight };
            });
        });

        expect(await shown()).toEqual([
            { id: 'new-best-banner', visible: false },
            { id: 'toast', visible: false },
        ]);

        await page.evaluate(() => showBest(42));
        await expect.poll(async () => (await shown()).find((x) => x.id === 'new-best-banner').visible).toBe(true);
    });

    test('the page never scrolls', async ({ page }) => {
        await page.setViewportSize({ width: 1024, height: 600 });
        await open(page);
        const m = await page.evaluate(() => ({
            w: document.documentElement.scrollWidth,
            h: document.documentElement.scrollHeight,
            iw: window.innerWidth,
            ih: window.innerHeight,
        }));
        expect(m.w).toBeLessThanOrEqual(m.iw + 1);
        expect(m.h).toBeLessThanOrEqual(m.ih + 1);
    });

    for (const size of [
        { width: 1280, height: 720 },
        { width: 844, height: 390 },
        { width: 667, height: 375 },
        { width: 320, height: 568 },
    ]) {
        test(`every menu can be read and left at ${size.width}x${size.height}`, async ({ page }) => {
            await page.setViewportSize(size);
            await open(page);
            for (const name of ['level', 'pause', 'shop', 'achievements', 'settings', 'stats', 'scores', 'clear']) {
                await page.evaluate((n) => showMenu(n), name);
                const overlay = page.locator('.overlay:visible');
                await expect(overlay).toHaveCount(1);
                const m = await overlay.evaluate((el) => ({ wide: el.scrollWidth - el.clientWidth, size: el.clientWidth }));
                expect(m.wide, `${name} scrolls sideways`).toBeLessThanOrEqual(1);
                const buttons = overlay.locator('button:visible');
                const last = buttons.nth((await buttons.count()) - 1);
                await last.scrollIntoViewIfNeeded();
                await expect(last, `the way out of ${name}`).toBeInViewport({ ratio: 0.9 });
            }
            await page.evaluate(() => showMenu('level'));
            const list = await page.locator('#level-list-wrapper').boundingBox();
            expect(list.height, 'room for the levels').toBeGreaterThan(120);
        });
    }

    test('is drawn sharply, but never with more dots than it needs', async ({ browser }) => {
        for (const [scale, wide] of [[1, 1280], [2, 1920]]) {
            const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: scale });
            await open(page);
            expect(await page.evaluate(() => [canvas.width, canvas.width / canvas.height])).toEqual([wide, 16 / 9]);
            await page.close();
        }
    });

    test('has its own name', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('Leaped over a Wall');
        await expect(page.locator('#level-select-overlay')).toContainText('Psalm 18:29');
        const text = (await page.content()).replace(/GeoDash/g, '');
        expect(text).not.toMatch(/geo ?dash|geometry|matrix|ufo\b|alien/i);
    });

    // --- content policy -------------------------------------------------------

    test('no wording that breaks the family-friendly content policy', async ({ page }) => {
        await open(page);
        const text = await page.evaluate(() => {
            const bits = [document.body.innerText];
            bits.push(Object.values(SHOP).flat().map((i) => i.name).join(' '));
            bits.push(TROPHIES.map((a) => a.name + ' ' + a.desc).join(' '));
            bits.push(LEVELS.map((l) => l.name).join(' '));
            return bits.join(' ').toUpperCase();
        });
        // Whole words only, so "SWITCH" is not read as "WITCH".
        const banned = [
            'HELLFIRE', 'BLOOD', 'DEMON', 'DEVIL', 'WITCH', 'WIZARD', 'OCCULT', 'SEANCE',
            'CASINO', 'POKER', 'ROULETTE', 'GAMBLING', 'BETTING', 'WAGER',
            'BEER', 'TAVERN', 'SALOON', 'DRUNK',
        ];
        for (const word of banned) {
            expect(text, `found banned wording: ${word}`).not.toMatch(new RegExp(`\\b${word}\\b`));
        }
    });
});
