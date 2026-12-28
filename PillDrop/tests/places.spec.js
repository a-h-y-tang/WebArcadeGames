const { test, expect } = require('@playwright/test');
const { GAME_URL } = require('./helpers');

const COUNT = 12;
const SEEDS = 24;

test.beforeEach(async ({ page }) => { await page.goto(GAME_URL); });

test('there are twelve places, each with its own name, verse and layout', async ({ page }) => {
    const places = await page.evaluate(() => PLACES);
    expect(places).toHaveLength(COUNT);
    for (const key of ['name', 'ref', 'note']) {
        expect(new Set(places.map((p) => p[key])).size, key).toBe(COUNT);
    }
    expect(new Set(places.map((p) => p.map.join())).size).toBe(COUNT);
    for (const p of places) {
        expect(p.ref).toMatch(/^[1-3]?\s?[A-Z][a-z]+ \d+:\d+/);
        expect(p.map.length).toBeLessThanOrEqual(10); // leaves room to steer
        for (const row of p.map) expect(row).toMatch(/^[.oO#]{8}$/);
    }
});

test('the places grow harder: more to soothe, and faster', async ({ page }) => {
    const places = await page.evaluate(() => PLACES.map((p) => ({
        work: [...p.map.join('')].reduce((n, ch) => n + ({ o: 1, O: 2 }[ch] || 0), 0), fall: p.fall,
    })));
    for (let i = 1; i < COUNT; i++) {
        expect(places[i].work, `place ${i + 1}`).toBeGreaterThan(places[i - 1].work);
        expect(places[i].fall, `place ${i + 1}`).toBeLessThan(places[i - 1].fall);
    }
});

test('no layout begins with three alike in a line', async ({ page }) => {
    const bad = await page.evaluate(() => {
        const found = [];
        const same = (...cells) => cells.every((x) => x && x.kind === 'hurt' && x.color === cells[0].color);
        for (let n = 1; n <= PLACES.length; n++) {
            for (let seed = 1; seed <= 60; seed++) {
                setSeed(seed);
                loadPlace(n);
                for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
                    if (c + 2 < COLS && same(grid[r][c], grid[r][c + 1], grid[r][c + 2])) found.push([n, seed, r, c]);
                    if (r + 2 < ROWS && same(grid[r][c], grid[r + 1][c], grid[r + 2][c])) found.push([n, seed, r, c]);
                }
            }
        }
        return found;
    });
    expect(bad).toEqual([]);
});

// A simple player tries every column and turn for the pair in hand and keeps
// the best looking, moving and turning them as a person does.
for (let n = 1; n <= COUNT; n++) {
    test(`place ${n} can be cleared`, async ({ page }) => {
        const cleared = await page.evaluate(([place, SEEDS]) => {
            autoStep = false;
            const lineOf = (r, c, dr, dc, color) => {
                let same = 0;
                let open = 0;
                for (const s of [-1, 1]) {
                    let through = false;
                    for (let i = 1; i < 4; i++) {
                        const row = grid[r + dr * i * s];
                        const cell = row && row[c + dc * i * s];
                        if (cell === undefined || (cell && cell.color !== color)) break;
                        if (cell && !through) same += cell.kind === 'hurt' ? 1.3 : 1;
                        else through = true;
                        open++;
                    }
                }
                return open >= 3 ? same : 0;
            };
            const worth = (cells) => {
                let v = 0;
                for (const { r, c, color } of cells) grid[r][c] = { kind: 'balm', color, pair: -1 };
                const hits = findMatches();
                for (const { r, c } of hits) v += grid[r][c].kind === 'hurt' ? 60 : 8;
                const hit = new Set(hits.map((h) => h.r * COLS + h.c));
                for (const { r, c, color } of cells) {
                    if (hit.has(r * COLS + c)) continue;
                    v += 5 * Math.max(lineOf(r, c, 0, 1, color), 1.4 * lineOf(r, c, 1, 0, color)) ** 1.5;
                    v -= (ROWS - r) * 0.8 + (r < 4 ? 30 : 0) + (r < 2 && (c === 3 || c === 4) ? 80 : 0);
                    for (let rr = r + 1; rr < ROWS; rr++) { // covering another colour
                        const under = grid[rr][c];
                        if (!under) { v -= 3; continue; }
                        if (under.color !== color) v -= under.kind === 'hurt' ? 9 : 4;
                        break;
                    }
                }
                for (const { r, c } of cells) grid[r][c] = null;
                return v;
            };
            let cleared = 0;
            for (let seed = 1; seed <= SEEDS; seed++) {
                setSeed(seed);
                startGame(place);
                for (let pairs = 0; pairs < 400 && state === 'playing'; pairs++) {
                    const start = pair;
                    let best = null;
                    for (let turns = 0; turns < 4; turns++) for (let c = 0; c < COLS; c++) {
                        pair = start;
                        for (let i = 0; i < turns; i++) rotate(1); // steered there, as a person would
                        while (pair.c !== c && move(Math.sign(c - pair.c))) { /* on its way */ }
                        if (pair.c !== c) continue;
                        const v = worth(landingCells());
                        if (!best || v > best.v) best = { v, pair };
                    }
                    pair = best ? best.pair : start;
                    hardDrop();
                    for (let i = 0; i < 5000 && state === 'playing' && phase !== 'falling'; i++) step(0.05);
                }
                if (state === 'cleared' || state === 'won') cleared++;
            }
            return cleared;
        }, [n, SEEDS]);
        expect(cleared).toBeGreaterThan(SEEDS / 2);
    });
}
