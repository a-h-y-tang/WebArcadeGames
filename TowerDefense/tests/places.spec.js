// The twelve places: their roads, their ground, and whether each can be kept.
const { test, expect } = require('@playwright/test');
const { open, read } = require('./helpers');
const { BOT } = require('./bot');

test.describe('the twelve places', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('each has its own name, road and verse', async ({ page }) => {
        const places = await read(page, () => PLACES);
        expect(places).toHaveLength(12);
        expect(new Set(places.map((p) => p.name)).size).toBe(12);
        expect(new Set(places.map((p) => JSON.stringify(p.road))).size).toBe(12);
        for (const p of places) {
            expect(p.verse.length, p.name).toBeGreaterThan(20);
            expect(p.ref, p.name).toMatch(/^(\d )?[A-Z][a-z]+ \d+:\d+$/);
        }
    });

    test('the first is the road the game always had, unchanged', async ({ page }) => {
        const first = await read(page, () => ({ ...PLACES[0], hp: creepHp(1) }));
        expect(first.road).toEqual([
            [-1, 2], [4, 2], [4, 6], [10, 6], [10, 2], [15, 2], [15, 10], [6, 10], [6, 13], [20, 13],
        ]);
        expect(first.tough).toBe(1);
        expect(first.hp).toBe(18);
    });

    test('every road runs square, from one edge of the map to another', async ({ page }) => {
        for (const { name, road } of await read(page, () => PLACES)) {
            const off = ([c, r]) => c < 0 || c > 19 || r < 0 || r > 14;
            expect(off(road[0]), `${name} starts off the map`).toBe(true);
            expect(off(road[road.length - 1]), `${name} ends off the map`).toBe(true);
            expect(road.slice(1, -1).some(off), `${name} leaves the map part way`).toBe(false);
            for (let i = 1; i < road.length; i++) {
                const [a, b] = [road[i - 1], road[i]];
                expect((a[0] === b[0]) !== (a[1] === b[1]), `${name}, leg ${i}`).toBe(true);
            }
        }
    });

    test('rock, trees and water cannot be built on, and never lie on the road', async ({ page }) => {
        const seen = await read(page, () => PLACES.map((p, i) => {
            loadPlace(i + 1);
            gold = 1000;
            towers.length = 0;
            const cells = [...blockedCells.keys()].map((k) => k.split(',').map(Number));
            return {
                name: p.name,
                count: cells.length,
                built: cells.filter(([c, r]) => placeTower(c, r, 'arrow')).length,
                onRoad: cells.filter(([c, r]) => isOnPath(c, r)).length,
            };
        }));
        expect(seen[0].count).toBe(0); // the first place is open ground, as it was
        expect(seen.filter((s) => s.count > 0).length).toBeGreaterThanOrEqual(8);
        for (const s of seen) expect([s.built, s.onRoad], s.name).toEqual([0, 0]);
    });

    test('a pest walks the road of the place it is in', async ({ page }) => {
        const ends = await read(page, () => PLACES.map((p, i) => {
            startGame(i + 1);
            const pest = spawnCreep({ speed: 5, hp: 10 });
            const start = { x: pest.x, y: pest.y };
            const [c, r] = p.road[0];
            return { start, want: cellCenter(c, r), length: pathLength };
        }));
        for (const e of ends) expect(e.start).toEqual(e.want);
        expect(new Set(ends.map((e) => e.length)).size).toBeGreaterThan(6);
    });

    // Each of these plays twenty waves at every one of the places, so they are split up
    // to run side by side.
    for (const [from, to] of [[1, 3], [4, 6], [7, 9], [10, 12]]) {
        test(`a careful player keeps places ${from} to ${to}, and a careless one does not`, async ({ page }) => {
            test.setTimeout(60_000);
            for (let n = from; n <= to; n++) {
                const r = await page.evaluate(`(() => { ${BOT}
                    return { good: playPlace(${n}, careful), poor: playPlace(${n}, careless) }; })()`);
                expect(r.good.state, `place ${n}, careful: ${JSON.stringify(r.good)}`).toBe('won');
                expect(r.poor.state, `place ${n}, careless: ${JSON.stringify(r.poor)}`).toBe('over');
                expect(r.poor.wave).toBeLessThan(12);
            }
        });
    }

    test('a harder place is worth more when it is kept', async ({ page }) => {
        const win = (n) => read(page, (k) => {
            startGame(k);
            wave = MAX_WAVES;
            score = 0;
            waveActive = true;
            step(0.02);
            return score;
        }, n);
        const [first, last] = [await win(1), await win(12)];
        expect(first).toBe(120 + 20 * 25); // the scoring the game always had
        expect(last).toBe(first + 11 * 250);
    });
});
