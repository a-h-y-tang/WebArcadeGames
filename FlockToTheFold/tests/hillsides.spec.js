// The twelve hillsides: what they are, that each can be won, that none but the
// first wins itself, and how progress between them is kept.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');
const SOLUTIONS = require('./solutions');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

// Play hillside `n` to its end with the scripted jobs, each `shift` cells
// earlier or later than written.
async function play(page, n, rules, shift = 0) {
    return page.evaluate(({ n, rules, shift }) => {
        startLevel(n);
        autoRun = false;
        const todo = rules.slice();
        for (let i = 0; i < 6000 && state === 'running'; i++) {
            const r = todo[0];
            const c = r && critters.find((k) => k.alive && !k.saved && k.ability === 'walker' &&
                k.dir === (r.dir || 1) && k.x === r.x + shift && k.y === r.y);
            if (c && assignAbility(c, r.job)) todo.shift();
            simStep();
        }
        return { state, saved, required: requiredCritters, unused: todo.length, ticksLeft };
    }, { n, rules, shift });
}

// Finish the current hillside with `n` sheep home.
async function finish(page, n) {
    await page.evaluate((count) => {
        autoRun = false;
        critters.length = 0;
        spawned = totalCritters;
        saved = count === undefined ? requiredCritters : count;
        simStep();
    }, n);
}

test.beforeEach(async ({ page }) => { await page.goto(GAME_URL); });

test.describe('the twelve hillsides', () => {
    test('every hillside has its own name, scripture reference and tip', async ({ page }) => {
        const levels = await page.evaluate(() => LEVELS.map(({ name, ref, tip }) => ({ name, ref, tip })));
        expect(levels).toHaveLength(12);
        expect(new Set(levels.map((l) => l.name)).size).toBe(12);
        for (const l of levels) {
            expect(l.ref).toMatch(/^(\d )?[A-Z][a-z]+ \d+:\d+$/);
            expect(l.tip.length).toBeGreaterThan(20);
        }
    });

    test('the page shows the name, reference and tip of the hillside being played', async ({ page }) => {
        for (const n of [2, 9]) {
            const spec = await page.evaluate((k) => { startLevel(k); return LEVELS[k - 1]; }, n);
            await expect(page.locator('#hill')).toContainText(spec.name);
            await expect(page.locator('#hill')).toContainText(spec.ref);
            await expect(page.locator('#tip')).toHaveText(spec.tip);
        }
    });

    test('each hillside starts with its main job selected', async ({ page }) => {
        const jobs = await page.evaluate(() => [1, 2, 3, 4, 5, 6].map((n) => { loadLevel(n); return selectedAbility; }));
        expect(jobs).toEqual(['blocker', 'blocker', 'digger', 'basher', 'builder', 'floater']);
    });

    test('gate and fold stand in open air, with ground under the fold', async ({ page }) => {
        const out = await page.evaluate(() => LEVELS.map((_, i) => {
            loadLevel(i + 1);
            let clear = !isSolid(hatch.x, hatch.y) && !isSolid(hatch.x, hatch.y - 1);
            let floor = true;
            for (let x = exitRect.x; x < exitRect.x + exitRect.w; x++) {
                for (let y = exitRect.y; y < exitRect.y + exitRect.h; y++) if (isSolid(x, y)) clear = false;
                if (!isSolid(x, exitRect.y + exitRect.h)) floor = false;
            }
            return { clear, floor };
        }));
        for (const o of out) expect(o).toEqual({ clear: true, floor: true });
    });

    for (let n = 1; n <= 12; n++) {
        test(`hillside ${n} can be won`, async ({ page }) => {
            const out = await play(page, n, SOLUTIONS[n - 1]);
            expect(out.unused).toBe(0);
            expect(out.saved).toBeGreaterThanOrEqual(out.required);
            expect(out.state).toBe(n === 12 ? 'won' : 'levelcomplete');
            expect(out.ticksLeft, 'with time to spare').toBeGreaterThan(200);
        });

        if (n > 1) {
            test(`hillside ${n} forgives a job given a step early or late`, async ({ page }) => {
                for (const shift of [-1, 1]) {
                    const out = await play(page, n, SOLUTIONS[n - 1], shift);
                    expect(out.saved, `shift ${shift}`).toBeGreaterThanOrEqual(out.required);
                }
            });

            test(`hillside ${n} needs a shepherd`, async ({ page }) => {
                expect((await play(page, n, [])).state).toBe('lost');
            });
        }
    }
});

test.describe('progress', () => {
    test('only the first hillside is open to a new shepherd', async ({ page }) => {
        await expect(page.locator('#picker button')).toHaveCount(12);
        await expect(page.locator('#picker button:not([disabled])')).toHaveCount(1);
    });

    test('winning opens the next hillside and survives a reload', async ({ page }) => {
        await page.evaluate(() => startLevel(1));
        await finish(page, 9);
        await page.reload();
        await expect(page.locator('#picker button:not([disabled])')).toHaveCount(2);
        await expect(page.locator('#picker button').first()).toContainText('9/10');
        await page.locator('#picker button').nth(1).click();
        expect(await page.evaluate(() => [state, level])).toEqual(['running', 2]);
    });

    test('losing opens nothing, and a worse win never lowers the tally', async ({ page }) => {
        await page.evaluate(() => startLevel(1));
        await finish(page, 0);
        expect(await page.evaluate(() => isUnlocked(2))).toBe(false);
        for (const n of [10, 8]) {
            await page.evaluate(() => startLevel(1));
            await finish(page, n);
        }
        expect(await page.evaluate(() => home[0])).toBe(10);
    });

    test('damaged saved progress is ignored', async ({ page }) => {
        for (const bad of ['{oops', '7', '{"home":[999,"x",null]}']) {
            await page.evaluate((v) => localStorage.setItem('flocktothefold-progress', v), bad);
            await page.reload();
            await expect(page.locator('#picker button')).toHaveCount(12);
            expect(await page.evaluate(() => home.every((h, i) => h >= 0 && h <= LEVELS[i].total))).toBe(true);
        }
    });

    test('Start carries on from the first hillside not yet won', async ({ page }) => {
        await page.evaluate(() => localStorage.setItem('flocktothefold-progress', '{"home":[9,9]}'));
        await page.reload();
        await expect(page.locator('#btn-start')).toContainText('3');
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => level)).toBe(3);
    });
});

test.describe('after a loss', () => {
    test.beforeEach(async ({ page }) => {
        await page.evaluate(() => { startLevel(3); score = 17; scoreAtStart = 17; });
        await finish(page, 4);
        expect(await page.evaluate(() => state)).toBe('lost');
    });

    for (const [how, act] of [
        ['R', (p) => p.keyboard.press('KeyR')],
        ['Space', (p) => p.keyboard.press('Space')],
        ['the button', (p) => p.locator('#btn-start').click()],
    ]) {
        test(`${how} retries the same hillside without banking the failed try`, async ({ page }) => {
            await act(page);
            expect(await page.evaluate(() => [state, level, saved, score])).toEqual(['running', 3, 0, 17]);
        });
    }
});
