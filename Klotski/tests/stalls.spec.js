// The board, the solver and the twelve stalls. No play here.
const { test, expect } = require('@playwright/test');
const { open } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

test('there are twelve stalls, each harder than the one before', async ({ page }) => {
    const aims = await page.evaluate(() => STALLS.map((s) => s.aim));
    expect(aims).toHaveLength(12);
    expect(aims).toEqual([...aims].sort((a, b) => a - b));
    expect(new Set(aims).size).toBe(12);
    expect(aims[11]).toBe(81); // the classic board, whose shortest way is well known
});

test('every aim is the shortest way, and that way can be walked', async ({ page }) => {
    const wrong = await page.evaluate(() => STALLS.filter(({ plan, aim }) => {
        let at = plan.join('');
        const way = solve(at);
        if (!way || way.length !== aim) return true;
        for (const { id, board: to } of way) {
            if (!reach(at, id).some((place) => place.board === to)) return true;
            at = to;
        }
        return !isOut(at);
    }).map((s) => s.name));
    expect(wrong).toEqual([]);
});

test('every stall is well made', async ({ page }) => {
    const stalls = await page.evaluate(() => STALLS.map((s) => ({ ...s, pieces: piecesOf(s.plan.join('')) })));
    for (const { name, verse, ref, plan, pieces } of stalls) {
        expect(plan, name).toHaveLength(5);
        for (const row of plan) expect(row, name).toMatch(/^[A-Za-z.#]{4}$/);
        const cells = plan.join('');
        for (const { id, w, h } of pieces) {
            expect([...cells].filter((m) => m === id), `${name}, piece ${id}`).toHaveLength(w * h);
            expect(id === 'O' ? [w, h] : w * h, `${name}, piece ${id}`).toEqual(id === 'O' ? [2, 2] : expect.any(Number));
            if (id !== 'O') expect(w * h, `${name}, piece ${id}`).toBeLessThanOrEqual(2);
        }
        expect(pieces.some((p) => p.id === 'O'), name).toBe(true);
        expect(verse.length, name).toBeGreaterThan(10);
        expect(ref, name).toMatch(/^[1-3]? ?[A-Z][a-z]+ \d+:\d+$/);
    }
    expect(new Set(stalls.map((s) => s.name)).size).toBe(12);
});

test('a piece slides one cell into clear floor, and never through anything', async ({ page }) => {
    const results = await page.evaluate(() => {
        const at = ['aOOb', 'aOOb', 'c.dd', '#.e.', 'fg.h'].join('');
        return {
            ox: DIRS.filter((d) => slide(at, 'O', d)),
            manger: DIRS.filter((d) => slide(at, 'd', d)),
            overTheSide: slide(at, 'h', 'right'),
            wrapsRound: slide('....' + '...a' + '....' + '....' + '....', 'a', 'right'),
            intoPost: slide(at, 'c', 'down'),
            post: slide(at, '#', 'right'),
            floor: slide(at, '.', 'up'),
            nobody: slide(at, 'z', 'up'),
            lamb: slide(at, 'e', 'left'),
        };
    });
    expect(results).toEqual({
        ox: [], manger: ['left'], overTheSide: null, wrapsRound: null, intoPost: null, post: null, floor: null, nobody: null,
        lamb: 'aOObaOObc.dd#e..fg.h',
    });
});

test('the solver knows when there is nothing to do, and when there is no way', async ({ page }) => {
    expect(await page.evaluate(() => [
        solve(['....', '....', '....', '.OO.', '.OO.'].join('')),
        solve(['.OO.', '.OO.', '####', '....', '....'].join('')),
    ])).toEqual([[], null]);
});

test('one piece going round a corner is one move', async ({ page }) => {
    const way = await page.evaluate(() => solve(['OO..', 'OO..', '....', '....', '....'].join('')));
    expect(way).toHaveLength(1);
});
