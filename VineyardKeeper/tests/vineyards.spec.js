// The twelve vineyards: what they are made of, and that each can be cleared.
const { test, expect } = require('@playwright/test');
const { open, playField } = require('./helpers');

test('twelve vineyards, each with its own name, verse and planting', async ({ page }) => {
    await open(page);
    const list = await page.evaluate(() => FIELDS.map((f, i) => {
        loadField(i + 1);
        const spots = grapes.flatMap((r, y) => r.flatMap((g, x) => (g ? [`${x},${y}`] : [])));
        return { name: f.name, verse: f.verse, ref: f.ref, spots, segs: total, pace: f.pace };
    }));
    expect(list.length).toBe(12);
    for (const key of ['name', 'verse', 'spots']) expect(new Set(list.map((f) => String(f[key]))).size, key).toBe(12);
    for (const f of list) {
        expect(f.ref, f.name).toMatch(/^(\d )?[A-Z][a-z]+ \d+:\d+$/);
        expect(f.spots.length, f.name).toBeGreaterThanOrEqual(20);
        expect(f.spots.length, f.name).toBeLessThanOrEqual(90);
        const rows = f.spots.map((s) => Number(s.split(',')[1]));
        expect(Math.min(...rows), f.name).toBeGreaterThanOrEqual(2);  // the way in is clear
        expect(Math.max(...rows), f.name).toBeLessThan(23);           // and so is the keeper's band
    }
});

test('they get harder, never easier, and new pests come one at a time', async ({ page }) => {
    await open(page);
    const f = await page.evaluate(() => FIELDS.map((v, i) => { loadField(i + 1); return { pace: v.pace, total, hopper: !!v.hopperEvery, snail: !!v.snailEvery, two: trains.length > 1 }; }));
    for (let i = 1; i < 12; i++) {
        expect(f[i].pace).toBeLessThan(f[i - 1].pace); // ms for a cell
        expect(f[i].total).toBeGreaterThanOrEqual(f[i - 1].total);
        const fresh = ['hopper', 'snail', 'two'].filter((k) => f[i][k] && !f[i - 1][k]);
        expect(fresh.length, `vineyard ${i + 1}`).toBeLessThanOrEqual(1);
    }
    expect(f[0]).toMatchObject({ hopper: false, snail: false, two: false });
    expect(f[11]).toMatchObject({ hopper: true, snail: true, two: true });
});

for (let n = 1; n <= 12; n++) {
    test(`vineyard ${n} can be cleared by a plain player`, async ({ page }) => {
        await open(page);
        const got = await page.evaluate(playField, { n, slow: 200 });
        expect(got.cleared).toBe(true);
        expect(got.hits).toBeLessThanOrEqual(n <= 5 ? 0 : n <= 8 ? 2 : 4);
    });
}

test('standing still and holding the flick does not win the game', async ({ page }) => {
    test.setTimeout(30_000);
    await open(page);
    const got = await page.evaluate(() => {
        const ends = [];
        for (const ms of [7, 16, 16.7]) {
            for (const x of [0, 12, 24]) {
                startGame(1);
                keys.fire = true;
                aim = { x, y: ROWS - 1 };
                for (let t = 0; t < 1200000 && state !== 'over'; t += ms) {
                    if (state === 'cleared') nextField();
                    step(ms);
                }
                ends.push({ ms, x, won, level });
            }
        }
        return ends;
    });
    for (const end of got) expect(end.won, JSON.stringify(end)).toBe(false);
});
