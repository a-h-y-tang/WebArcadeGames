const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');
const H = require('./helpers');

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

async function startLevel(page, n = 0) {
    await page.locator('.level-card').nth(n).tap();
    await expect.poll(() => page.evaluate(() => menu !== null)).toBe(false);
}

test.describe('Leaped over a Wall on a phone', () => {
    test.beforeEach(async ({ page }) => {
        page.on('dialog', (d) => d.dismiss());
        await T.openGame(page, 'GeoDash');
    });

    test('fits the screen', async ({ page }) => {
        await T.expectPhoneReady(page);
    });

    test('pick a level, then tap to jump', async ({ page }) => {
        await startLevel(page);
        await T.touchDown(page, page.locator('#gameCanvas'));
        await expect.poll(() => page.evaluate(() => state.status === 'running' && state.holding)).toBe(true);
        await T.touchUp(page);
        await expect.poll(() => page.evaluate(() => state.holding)).toBe(false);
    });

    test('the playfield is not stretched', async ({ page }) => {
        const r = await page.locator('#gameCanvas').boundingBox();
        expect(r.width / r.height).toBeCloseTo(16 / 9, 1);
        const vp = page.viewportSize();
        expect(r.width).toBeLessThanOrEqual(vp.width + 1);
        expect(r.height).toBeLessThanOrEqual(vp.height + 1);
    });

    test('tapping below the playfield jumps too', async ({ page }) => {
        await startLevel(page);
        // The first point in the band below the playfield that is not a control.
        const spot = await page.evaluate(() => {
            const c = document.getElementById('gameCanvas').getBoundingClientRect();
            const x = window.innerWidth / 2;
            for (let y = Math.ceil(c.bottom) + 4; y < window.innerHeight - 2; y += 4) {
                const el = document.elementFromPoint(x, y);
                if (el && !el.closest('.interactive-btn, .overlay')) return { x, y, bottom: c.bottom };
            }
            return null;
        });
        expect(spot, 'there is tappable space below the playfield').not.toBeNull();
        expect(spot.y).toBeGreaterThan(spot.bottom);
        await page.touchscreen.tap(spot.x, spot.y);
        await expect.poll(() => page.evaluate(() => state.status === 'running')).toBe(true);
    });

    test('the HUD does not overlap itself', async ({ page }) => {
        await startLevel(page);
        expect(overlappingPairs(await hudBoxes(page))).toEqual([]);
    });

    test('the HUD does not cover the playfield', async ({ page }) => {
        await startLevel(page);
        const play = await page.locator('#gameCanvas').boundingBox();
        for (const b of await hudBoxes(page)) {
            const covers = b.left < play.x + play.width - 1 && play.x < b.right - 1 &&
                b.top < play.y + play.height - 1 && play.y < b.bottom - 1;
            expect(covers, `${b.id} sits on top of the playfield`).toBe(false);
        }
    });

    test('the HUD stays on screen and stays readable', async ({ page }) => {
        await startLevel(page);
        const vp = page.viewportSize();
        for (const b of await hudBoxes(page)) {
            expect(b.left, `${b.id} is off the left edge`).toBeGreaterThanOrEqual(-1);
            expect(b.right, `${b.id} is off the right edge`).toBeLessThanOrEqual(vp.width + 1);
            expect(b.top, `${b.id} is above the top edge`).toBeGreaterThanOrEqual(-1);
            expect(b.bottom, `${b.id} is below the bottom edge`).toBeLessThanOrEqual(vp.height + 1);
        }
        const sizes = await page.evaluate(() =>
            ['perc', 'best-perc', 'attempts', 'mode-badge', 'biome-name', 'coin-count']
                .map((id) => document.getElementById(id))
                .filter((el) => el && el.getBoundingClientRect().width > 0)
                .map((el) => ({ id: el.id, px: parseFloat(getComputedStyle(el).fontSize) }))
        );
        expect(sizes.length).toBeGreaterThan(3);
        for (const s of sizes) expect(s.px, `${s.id} is too small to read`).toBeGreaterThanOrEqual(10);
    });

    test('the level cards are big enough to tap', async ({ page }) => {
        const vp = page.viewportSize();
        const cards = page.locator('.level-card');
        for (const i of [0, 1, 2]) {
            const r = await cards.nth(i).boundingBox();
            expect(r.height, 'a level card is too short to tap').toBeGreaterThanOrEqual(44);
            expect(r.width).toBeLessThanOrEqual(vp.width + 1);
            expect(r.x).toBeGreaterThanOrEqual(-1);
        }
    });

    test('the level list scrolls by touch', async ({ page }) => {
        // 110 levels: reaching the later ones depends on this.
        const wrapper = page.locator('#level-list-wrapper');
        const m = await wrapper.evaluate((e) => ({ scroll: e.scrollHeight, client: e.clientHeight }));
        expect(m.scroll).toBeGreaterThan(m.client);
        await T.drag(page, wrapper, [0.5, 0.8], [0.5, 0.2]);
        await page.waitForTimeout(300);
        expect(await wrapper.evaluate((e) => e.scrollTop)).toBeGreaterThan(0);
    });

    test('the level menu buttons all fit the screen', async ({ page }) => {
        const vp = page.viewportSize();
        const ids = [
            'level-select-shop-btn', 'level-select-achievements-btn',
            'level-select-stats-btn', 'level-select-settings-btn', 'level-select-scores-btn',
        ];
        for (const id of ids) {
            const r = await page.locator('#' + id).boundingBox();
            expect(r.x, `${id} is off the left edge`).toBeGreaterThanOrEqual(-1);
            expect(r.x + r.width, `${id} is off the right edge`).toBeLessThanOrEqual(vp.width + 1);
            expect(r.height, `${id} is too short to tap`).toBeGreaterThanOrEqual(36);
        }
    });

    test('a portrait phone is offered landscape, and can dismiss it', async ({ page }) => {
        await startLevel(page);
        const hint = page.locator('#rotate-hint');
        await expect(hint).toBeVisible();
        await hint.tap();
        await expect(hint).toBeHidden();
        // Dismissing the hint must not start the run by accident.
        expect(await page.evaluate(() => state.status === 'running')).toBe(false);
    });

    test('the hint is gone in landscape', async ({ page }) => {
        const vp = page.viewportSize();
        await page.setViewportSize({ width: vp.height, height: vp.width });
        await page.waitForTimeout(400);
        await expect(page.locator('#rotate-hint')).toBeHidden();
        const r = await page.locator('#gameCanvas').boundingBox();
        expect(r.width / r.height).toBeCloseTo(16 / 9, 1);
    });

    test('the HUD still works with the phone held sideways', async ({ page }) => {
        const vp = page.viewportSize();
        await page.setViewportSize({ width: vp.height, height: vp.width });
        await page.waitForTimeout(400);
        await startLevel(page);
        expect(overlappingPairs(await hudBoxes(page))).toEqual([]);
        for (const b of await hudBoxes(page)) {
            expect(b.left, `${b.id} is off the left edge`).toBeGreaterThanOrEqual(-1);
            expect(b.right, `${b.id} is off the right edge`).toBeLessThanOrEqual(vp.height + 1);
            expect(b.top, `${b.id} is above the top edge`).toBeGreaterThanOrEqual(-1);
            expect(b.bottom, `${b.id} is below the bottom edge`).toBeLessThanOrEqual(vp.width + 1);
        }
    });

    test('pause is reachable by touch', async ({ page }) => {
        await startLevel(page);
        await T.touchDown(page, page.locator('#gameCanvas'));
        await T.touchUp(page);
        await expect.poll(() => page.evaluate(() => state.status === 'running')).toBe(true);
        await page.locator('#pause-btn').tap();
        await expect(page.locator('#pause-overlay')).toBeVisible();
        await page.locator('#pause-resume-btn').tap();
        await expect.poll(() => page.evaluate(() => state.paused)).toBe(false);
    });

    test('the pause overlay fits the screen', async ({ page }) => {
        await startLevel(page);
        await T.touchDown(page, page.locator('#gameCanvas'));
        await T.touchUp(page);
        await expect.poll(() => page.evaluate(() => state.status === 'running')).toBe(true);
        await page.locator('#pause-btn').tap();
        const vp = page.viewportSize();
        for (const id of ['pause-resume-btn', 'pause-exit-btn']) {
            const r = await page.locator('#' + id).boundingBox();
            expect(r.x, `${id} is off the left edge`).toBeGreaterThanOrEqual(-1);
            expect(r.x + r.width, `${id} is off the right edge`).toBeLessThanOrEqual(vp.width + 1);
            expect(r.y + r.height, `${id} is off the bottom`).toBeLessThanOrEqual(vp.height + 1);
        }
    });

    test('practice marks can be set and taken away by touch', async ({ page }) => {
        await startLevel(page);
        await expect(page.locator('#mark-btn')).toBeHidden();
        await page.locator('#gameCanvas').tap();
        await page.locator('#pause-btn').tap();
        await page.locator('#pause-practice-btn').tap();
        await page.locator('#pause-resume-btn').tap();
        await page.locator('#gameCanvas').tap();
        await expect.poll(() => page.evaluate(() => state.run.grounded)).toBe(true);
        await page.locator('#mark-btn').tap();
        expect(await page.evaluate(() => state.marks.length)).toBe(1);
        await page.locator('#unmark-btn').tap();
        expect(await page.evaluate(() => state.marks.length)).toBe(0);
    });

    test('a second thumb can press while the first rests', async ({ page }) => {
        await startLevel(page);
        await T.touchDown(page, page.locator('#gameCanvas'), 1);
        await T.touchDown(page, page.locator('#stats'), 2);
        await T.touchUp(page, 2);
        expect(await page.evaluate(() => state.holding)).toBe(true);
        await T.touchUp(page, 1);
        expect(await page.evaluate(() => state.holding)).toBe(false);
    });

    test('clear a level, sign the score and find it on the home screen', async ({ page }) => {
        await H.clearLevel(page);
        await page.locator('#name-input').tap();
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').tap();
        await page.locator('#clear-levels-btn').tap();
        await page.locator('#level-select-scores-btn').tap();
        await expect(page.locator('#scores-overlay .score-table')).toContainText('Ruth');
        await T.expectPhoneReady(page);
    });
});
