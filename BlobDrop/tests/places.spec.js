const { test, expect } = require('@playwright/test');
const { GAME_URL } = require('./helpers');

test.beforeEach(async ({ page }) => { await page.goto(GAME_URL); });

test.describe('the twelve places', () => {
    test('there are twelve, from Hermon to Zion, each with a verse of its own', async ({ page }) => {
        const places = await page.evaluate(() => PLACES);
        expect(places).toHaveLength(12);
        expect(places[0].name).toBe('Mount Hermon');
        expect(places[11].name).toBe('Mount Zion');
        for (const key of ['name', 'verse']) expect(new Set(places.map((p) => p[key])).size).toBe(12);
        for (const p of places) expect(p.ref).toMatch(/^([12] )?[A-Z][a-z]+ \d+:\d+$/);
    });

    test('they grow faster and longer, and never easier', async ({ page }) => {
        const places = await page.evaluate(() => PLACES.map(({ goal, fall }) => ({ goal, fall })));
        expect(places[0].fall).toBe(0.65); // the pace the game has always had
        for (let i = 1; i < 12; i++) {
            expect(places[i].fall).toBeLessThan(places[i - 1].fall);
            expect(places[i].goal).toBeGreaterThanOrEqual(places[i - 1].goal);
        }
        expect(places[11].fall).toBeGreaterThanOrEqual(0.2);
    });

    test('dry ground is as wide as the board, rests on something, and leaves room', async ({ page }) => {
        const maps = await page.evaluate(() => PLACES.map((p) => p.ground));
        expect(maps.slice(0, 3)).toEqual([[], [], []]);
        for (const map of maps) {
            expect(map.length).toBeLessThanOrEqual(4);
            map.forEach((row, r) => {
                expect(row).toMatch(/^[.#]{6}$/);
                [...row].forEach((ch, c) => {
                    if (ch === '#' && r + 1 < map.length) expect(map[r + 1][c]).toBe('#');
                });
            });
        }
    });

    for (let place = 1; place <= 12; place++) {
        test(`place ${place} can be cleared by a simple player`, async ({ page }) => {
            const wins = await page.evaluate((n) => {
                autoStep = false;
                const settled = (g) => {
                    const out = g.map((row) => row.map(() => 0));
                    for (let c = 0; c < COLS; c++) {
                        let at = ROWS - 1;
                        for (let r = ROWS - 1; r >= 0; r--) if (g[r][c]) out[at--][c] = g[r][c];
                    }
                    return out;
                };
                // Looks one pair ahead: gather if possible, else keep like by like and low.
                const worth = (cells) => {
                    let g = grid.map((row) => [...row]);
                    for (const { r, c, color } of cells) g[r][c] = color;
                    let points = 0;
                    for (let groups = findGroups(g); groups.length; groups = findGroups(g)) {
                        for (const { r, c } of groups.flat()) { g[r][c] = 0; points += 6; }
                        g = settled(g);
                    }
                    for (let c = 0; c < COLS; c++) {
                        const height = g.filter((row) => row[c]).length;
                        points -= height * height * (c === 2 ? 0.25 : 0.15);
                    }
                    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
                        if (!g[r][c] || g[r][c] === GROUND) continue;
                        if (g[r][c + 1] === g[r][c]) points += 1.5;
                        if (g[r + 1]?.[c] === g[r][c]) points += 1.5;
                    }
                    return points;
                };
                let won = 0;
                for (let seed = 1; seed <= 5; seed++) {
                    setSeed(seed);
                    startGame(n);
                    for (let i = 0; i < 400 && state === 'playing'; i++) {
                        let top = null;
                        for (let orient = 0; orient < 4; orient++) for (let c = 0; c < COLS; c++) {
                            const p = { ...pair, orient, c };
                            if (!fits(p)) continue;
                            const points = worth(landingCells(p));
                            if (!top || points > top.points) top = { points, p };
                        }
                        pair = top.p;
                        hardDrop();
                        for (let k = 0; k < 2000 && state === 'playing' && phase !== 'falling'; k++) step(0.05);
                    }
                    if (state === 'cleared' || state === 'won') won++;
                }
                return won;
            }, place);
            expect(wins).toBeGreaterThanOrEqual(4); // of five games
        });
    }
});
