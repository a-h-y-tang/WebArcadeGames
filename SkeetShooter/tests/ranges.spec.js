// The twelve ranges: what is in them, finishing them, and whether they are fair.
const { test, expect } = require('@playwright/test');
const { open, start, SETTLE, playRange } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

/** Ends the range in hand as if its last clay had just gone. */
const clear = (page, escaped = 0) => page.evaluate((n) => {
    misses += n;
    missedHere = n;
    launches = [];
    clays = [];
    step(1 / 60);
    return [state, score, misses];
}, escaped);

test('there are twelve, each with a name, a verse and its own mix', async ({ page }) => {
    const ranges = await page.evaluate(() => RANGES);
    expect(ranges).toHaveLength(12);
    expect(new Set(ranges.map((r) => r.name)).size).toBe(12);
    expect(new Set(ranges.map((r) => JSON.stringify([r.clays, r.pairs]))).size).toBe(12);
    for (const r of ranges) {
        expect(r.verse.length).toBeGreaterThan(10);
        expect(r.ref).toMatch(/^[12] (Samuel|Chronicles) \d+:\d+$/);
        expect(r.note.length).toBeLessThanOrEqual(60);
    }
});

test('everything promised is thrown up, in pairs where there are pairs', async ({ page }) => {
    const all = await page.evaluate(() => RANGES.map((range, i) => {
        startGame(i + 1);
        const total = clayCount();
        const pairs = launches.filter((l) => l.length === 2).length;
        const came = {};
        for (const kind of launches.flat()) came[kind] = (came[kind] || 0) + 1;
        const seen = new Set();
        for (let t = 0; t < 200 * 60 && launches.length; t++) {
            step(1 / 60);
            misses = 0;
            for (const c of clays) seen.add(c);
        }
        return { range, total, pairs, came, thrown: seen.size };
    }));
    for (const { range, total, pairs, came, thrown } of all) {
        const { sparrow = 0, ...clays } = came;
        expect(clays).toEqual(range.clays);
        expect(sparrow).toBe(range.sparrows);
        expect(pairs).toBe(range.pairs);
        expect(thrown).toBe(total);
    }
});

test('a seed plays the same range again', async ({ page }) => {
    const [a, b] = await page.evaluate(() => [1, 2].map(() => {
        seedRng(42);
        startGame(9);
        for (let i = 0; i < 300; i++) step(1 / 60);
        return JSON.stringify(clays);
    }));
    expect(a).toBe(b);
});

test('a range is over when its last clay is gone, not before', async ({ page }) => {
    await start(page);
    const states = await page.evaluate(() => {
        launches = [];
        clays = [{ kind: 'plate', x: 300, y: 100, vx: 0, vy: 0, hits: 1, turn: 0, spin: 0 }];
        step(1 / 60);
        const before = state;
        fireAt(300, 100);
        step(1 / 60);
        return [before, state];
    });
    expect(states).toEqual(['playing', 'cleared']);
});

test('a clean range pays a bonus; any escape does not', async ({ page }) => {
    await start(page);
    expect(await clear(page, 0)).toEqual(['cleared', 300, 0]);
    await expect(page.locator('#overlay-goal')).toContainText('300');
    await start(page);
    expect((await clear(page, 1))[1]).toBe(0);
});

test('each range cleared takes one miss away, never below none', async ({ page }) => {
    await start(page);
    expect((await clear(page, 3))[2]).toBe(2);
    await expect(page.locator('#overlay-goal')).toHaveText('3 missed. One is taken away, which leaves you 2 of 5.');
    await start(page);
    expect((await clear(page, 0))[2]).toBe(0);
    await expect(page.locator('#overlay-goal')).toHaveText('Nothing missed: 300 points.');
});

test('Space goes on to the next range with the points and misses kept, and it stays open', async ({ page }) => {
    await start(page);
    await page.evaluate(() => { score = 90; });
    await clear(page, 3);
    await expect(page.locator('#btn-start')).toContainText('Elah');
    await page.waitForTimeout(SETTLE);
    await page.keyboard.press('Space');
    expect(await page.evaluate(() => [state, level, score, misses])).toEqual(['playing', 2, 90, 2]);
    await expect(page.locator('#level')).toHaveText('2/12');
    await page.reload();
    await expect(page.locator('#pick-name')).toHaveText('2. Elah');
});

test('the twelfth finishes the game and pays for the misses unused', async ({ page }) => {
    await start(page, 12);
    expect((await clear(page, 1)).slice(0, 2)).toEqual(['over', 4 * 200]);
    expect(await page.evaluate(() => won)).toBe(true);
    await expect(page.locator('#overlay-sub')).toContainText('2 Samuel 2:4');
});

test('an ordinary player can clear every range, and the later ones are harder', async ({ page }) => {
    test.setTimeout(60_000);
    const runs = [];
    for (let n = 1; n <= 12; n++) {
        const tries = [];
        for (let seed = 11; seed <= 88; seed += 11) tries.push(await page.evaluate(playRange, { n, seed }));
        for (const r of tries) expect(r.seconds, `range ${n} is not a slog`).toBeLessThan(75);
        runs.push(tries);
    }
    const cleared = runs.map((tries) => tries.filter((r) => r.cleared).length);
    const missed = (part) => part.flat().reduce((sum, r) => sum + r.misses, 0);
    for (const [i, n] of cleared.entries()) expect(n, `range ${i + 1} of ${cleared}`).toBeGreaterThanOrEqual(3);
    expect(cleared.slice(0, 3)).toEqual([8, 8, 8]);
    expect(missed(runs.slice(8)), `${cleared}`).toBeGreaterThan(missed(runs.slice(0, 4)) * 2);
});

test('standing by without throwing loses every range', async ({ page }) => {
    const lost = await page.evaluate(() => RANGES.map((_, i) => {
        startGame(i + 1);
        for (let t = 0; t < 200 * 60 && state === 'playing'; t++) step(1 / 60);
        return state;
    }));
    expect(lost).toEqual(Array(12).fill('over'));
});
