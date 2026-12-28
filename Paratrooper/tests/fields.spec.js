// The twelve fields: what is in them, finishing them, and whether they are fair.
const { test, expect } = require('@playwright/test');
const { open, start, SETTLE, playField } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

test('there are twelve, each with a name, a verse and its own flock', async ({ page }) => {
    const fields = await page.evaluate(() => FIELDS);
    expect(fields).toHaveLength(12);
    expect(new Set(fields.map((f) => f.name)).size).toBe(12);
    expect(new Set(fields.map((f) => JSON.stringify(f.flock))).size).toBe(12);
    for (const f of fields) {
        expect(f.verse.length).toBeGreaterThan(10);
        expect(f.ref).toMatch(/^[1-3]? ?[A-Z][a-z]+ \d+:\d+$/);
        expect(f.note.length).toBeLessThanOrEqual(60);
    }
});

test('birds come from the flock, one at a time, until none are left', async ({ page }) => {
    const r = await page.evaluate(() => {
        startGame(4);
        const { flock: want } = FIELDS[3];
        const total = flock.length;
        const came = {};
        const seen = new Set();
        for (let i = 0; i < 120 * 60 && flock.length; i++) {
            step(1 / 60);
            thistles = [];
            for (const b of birds) if (!seen.has(b)) { seen.add(b); came[b.kind] = (came[b.kind] || 0) + 1; }
        }
        return { want, came, total };
    });
    expect(r.came).toEqual(r.want);
    expect(r.total).toBe(Object.values(r.want).reduce((a, b) => a + b));
});

test.describe('the harvest', () => {
    // Empties the sky with this many thistles already rooted.
    const clear = (page, rooted) => page.evaluate((n) => {
        for (let i = 0; i < n; i++) addThistle(i % 2 ? 250 - i * 10 : 350 + i * 10, GROUND_Y - 1);
        for (let i = 0; i < 10 * 60; i++) step(1 / 60);
        score = 0;
        flock = [];
        step(1 / 60);
        return [state, score, reached];
    }, rooted);

    for (const [rooted, fold, points] of [[0, 'hundredfold', 500], [2, 'sixtyfold', 300], [5, 'thirtyfold', 150]]) {
        test(`${rooted} thistles bring ${fold}`, async ({ page }) => {
            await start(page);
            expect(await clear(page, rooted)).toEqual(['cleared', points, 2]);
            await expect(page.locator('#overlay-goal')).toContainText(fold);
            await expect(page.locator('#overlay-goal')).toContainText(String(points));
        });
    }

    test('waits for the last bird and the last thistle', async ({ page }) => {
        await start(page);
        const states = await page.evaluate(() => {
            flock = [];
            addThistle(100, 200);
            step(1 / 60);
            const a = state;
            for (let i = 0; i < 20 * 60 && state === 'playing'; i++) step(1 / 60);
            return [a, state, lastRooted];
        });
        expect(states).toEqual(['playing', 'cleared', 1]);
    });

    test('Space goes on to the next field with the points and sowings kept', async ({ page }) => {
        await start(page);
        await clear(page, 0);
        await page.waitForTimeout(SETTLE);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level, score, lives])).toEqual(['playing', 2, 500, 3]);
        await expect(page.locator('#level')).toHaveText('2/12');
    });

    test('the fourth and eighth fields bring one more sowing', async ({ page }) => {
        for (const [n, want] of [[3, 3], [4, 4], [8, 4]]) {
            await start(page, n);
            await clear(page, 0);
            expect(await page.evaluate(() => lives), `field ${n}`).toBe(want);
        }
    });

    test('the twelfth finishes the game and pays for the sowings left', async ({ page }) => {
        await start(page, 12);
        expect(await clear(page, 0)).toEqual(['over', 500 + 3 * 500, 12]);
        expect(await page.evaluate(() => won)).toBe(true);
        await expect(page.locator('#overlay-title')).toHaveText('Good ground!');
    });
});

test('an ordinary player can keep every field, and the later ones are harder', async ({ page }) => {
    test.setTimeout(60_000);
    const kept = [];
    for (let n = 1; n <= 12; n++) {
        const runs = [];
        for (const seed of [11, 22, 33, 44, 55]) runs.push(await page.evaluate(playField, { n, seed }));
        kept.push(runs.filter((r) => r.kept).length);
        for (const r of runs) expect(r.seconds, `field ${n} is not a slog`).toBeLessThan(110);
    }
    for (const [i, k] of kept.entries()) expect(k, `field ${i + 1} of ${kept}`).toBeGreaterThanOrEqual(2);
    expect(kept[0]).toBe(5);
    const sum = (a) => a.reduce((x, y) => x + y);
    expect(sum(kept.slice(0, 4))).toBeGreaterThanOrEqual(sum(kept.slice(8)));
});

test('standing by without throwing loses every field', async ({ page }) => {
    const lost = await page.evaluate(() => FIELDS.map((_, i) => {
        seedRng(5 + i);
        startGame(i + 1);
        for (let t = 0; t < 200 * 60 && state === 'playing'; t++) step(1 / 60);
        return state;
    }));
    expect(lost).toEqual(Array(12).fill('choked'));
});
