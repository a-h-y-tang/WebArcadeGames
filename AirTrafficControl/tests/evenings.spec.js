const { test, expect } = require('@playwright/test');
const { open, start, playEvening, SETTLE } = require('./helpers');

const EVENINGS = 12;

test.describe('the evenings', () => {
    test.beforeEach(({ page }) => open(page));

    test('there are twelve, each with its own name, verse and homes', async ({ page }) => {
        const all = await page.evaluate(() => EVENINGS);
        expect(all.length).toBe(EVENINGS);
        for (const key of ['name', 'verse', 'ref', 'homes']) {
            expect(new Set(all.map((e) => JSON.stringify(e[key]))).size, key).toBe(EVENINGS);
        }
        for (const e of all) expect(e.ref).toMatch(/^[A-Z][A-Za-z ]+ \d+:\d+$/);
    });

    test('every bird that comes has a home', async ({ page }) => {
        const all = await page.evaluate(() => EVENINGS.map((e) => ({ comes: Object.keys(e.birds).sort(), homes: [...new Set(e.homes.map((h) => h.kind))].sort(), known: Object.keys(KINDS) })));
        for (const e of all) {
            expect(e.comes).toEqual(e.homes);
            for (const k of e.comes) expect(e.known).toContain(k);
        }
    });

    test('homes keep clear of the edges, of each other and of the rain, whenever it drifts', async ({ page }) => {
        const bad = await page.evaluate(() => {
            const out = [];
            EVENINGS.forEach((e, i) => {
                loadEvening(i + 1);
                e.homes.forEach((h, j) => {
                    if (Math.min(h.x, h.y, W - h.x, H - h.y) < 60) out.push(`${e.name}: ${h.kind} is at the edge`);
                    e.homes.slice(j + 1).forEach((o) => { if (Math.hypot(o.x - h.x, o.y - h.y) < 100) out.push(`${e.name}: ${h.kind} and ${o.kind}`); });
                    for (let t = 0; t < 200; t += 0.5) {
                        for (const c of cloudsAt(t)) if (Math.hypot(c.x - h.x, c.y - h.y) < c.r + 30) { out.push(`${e.name}: rain on ${h.kind}`); return; }
                    }
                });
            });
            return out;
        });
        expect(bad).toEqual([]);
    });

    test('they grow harder', async ({ page }) => {
        const all = await page.evaluate(() => EVENINGS.map((e) => [e.goal, e.most, e.gap[1]]));
        expect(all.at(-1)[0]).toBeGreaterThan(all[0][0] * 2);
        expect(all.at(-1)[1]).toBeGreaterThan(all[0][1]);
        expect(all.at(-1)[2]).toBeLessThan(all[0][2]);
    });
});

test.describe('playing them', () => {
    test.describe.configure({ mode: 'parallel' });
    for (let n = 1; n <= EVENINGS; n++) {
        test(`evening ${n} can be won by a careful player, and not by doing nothing`, async ({ page }) => {
            test.setTimeout(60_000);
            await open(page);
            const runs = [];
            for (const seed of [11, 222, 3333]) runs.push(await page.evaluate(playEvening, { n, seed }));
            const told = JSON.stringify(runs);
            for (const r of runs) expect(['cleared', 'over'], told).toContain(r.state);
            for (const r of runs) expect(r.homed, told).toBeGreaterThan(0);
            expect(runs.every((r) => r.state !== 'playing'), told).toBe(true);
            expect(runs.filter((r) => r.bumps < 3).length, told).toBeGreaterThanOrEqual(2);
            const idle = await page.evaluate(playEvening, { n, seed: 5, idle: true });
            expect(idle.bumps, JSON.stringify(idle)).toBeGreaterThanOrEqual(3);
        });
    }
});

test('sending every bird straight home does for the first evenings, not for the last', async ({ page }) => {
    test.setTimeout(60_000);
    await open(page);
    const frights = async (ns) => {
        let sum = 0;
        for (const n of ns) for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) sum += (await page.evaluate(playEvening, { n, seed, careless: true })).bumps;
        return sum;
    };
    const [early, late] = [await frights([1, 2, 3]), await frights([9, 11, 12])];
    expect(early).toBeLessThan(24); // fewer than one an evening
    expect(late).toBeGreaterThan(24);
});

test.describe('from one evening to the next', () => {
    test.beforeEach(({ page }) => open(page));

    test('a card with the verse, then the next evening', async ({ page }) => {
        await start(page);
        await page.evaluate(() => { lives = 2; clearEvening(); });
        await expect(page.locator('#overlay-sub')).toContainText('Genesis 1:20');
        await expect(page.locator('#overlay-goal')).toContainText('500');
        await page.locator('#btn-start').click(); // too soon: left over from play
        expect(await page.evaluate(() => state)).toBe('cleared');
        await page.waitForTimeout(SETTLE);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, level, lives, homed, score])).toEqual(['playing', 2, 2, 0, 1000]);
    });

    test('a life after the fourth and the eighth, and up to five', async ({ page }) => {
        const r = await page.evaluate(() => [[4, 3], [8, 5], [5, 3]].map(([n, l]) => { startGame(n); lives = l; clearEvening(); return lives; }));
        expect(r).toEqual([4, 5, 3]);
    });

    test('evenings reached can be started from the menu, and stay open', async ({ page }) => {
        await expect(page.locator('#picker')).toBeHidden();
        await start(page, 2);
        await page.evaluate(() => clearEvening());
        await page.reload();
        await expect(page.locator('#pick-name')).toHaveText('3. The Courts of the Lord');
        await page.locator('#btn-next').click({ force: true });
        await expect(page.locator('#pick-name')).toHaveText(/^3/);
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#pick-name')).toHaveText(/^2/);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level])).toEqual(['playing', 2]);
    });

    test('after a game over the same evening is tried again', async ({ page }) => {
        await start(page, 5);
        await page.evaluate(() => endGame());
        await page.waitForTimeout(SETTLE);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, level, lives, score])).toEqual(['playing', 5, 3, 0]);
    });

    test('the twelfth wins the game', async ({ page }) => {
        await start(page, 12);
        await page.evaluate(() => clearEvening());
        await expect(page.locator('#overlay-title')).toHaveText('All home!');
        await expect(page.locator('#overlay-sub')).toContainText('Isaiah 60:8');
        await page.waitForTimeout(SETTLE);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, level])).toEqual(['playing', 1]);
    });
});
