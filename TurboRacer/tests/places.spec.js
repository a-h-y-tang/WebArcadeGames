// The twelve stretches: their table, and that a person can drive every one of them.
const { test, expect } = require('@playwright/test');
const { open, start, drive } = require('./helpers');

test.beforeEach(({ page }) => open(page));

test('there are twelve, each with a name, a verse and a reference of its own', async ({ page }) => {
    const places = await page.evaluate(() => PLACES);
    expect(places).toHaveLength(12);
    for (const key of ['name', 'verse', 'ref']) expect(new Set(places.map((p) => p[key])).size).toBe(12);
    for (const p of places) expect(p.ref).toMatch(/^(\d )?[A-Z][a-z]+ \d+:\d+$/);
});

test('each is longer than the last and starts at the speed the last one ended at', async ({ page }) => {
    const places = await page.evaluate(() => PLACES);
    for (const [i, p] of places.entries()) {
        expect(p.to).toBeGreaterThan(p.from);
        if (!i) continue;
        expect(p.dist).toBeGreaterThan(places[i - 1].dist);
        expect(p.from).toBe(places[i - 1].to);
        expect(p.every).toBeLessThan(places[i - 1].every);
    }
});

test('each is drawn, and looks unlike the others', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.evaluate(() => { document.getElementById('overlay').style.display = 'none'; });
    const looks = new Set();
    for (let n = 1; n <= 12; n++) {
        await start(page, n);
        looks.add(await page.evaluate(() => {
            note = null;
            for (const kind of Object.keys(TRAVELLERS)) carts.push({ x: 56, y: 100, w: CAR_W, h: CAR_H, speed: 0, lane: 0, kind });
            draw();
            return canvas.toDataURL();
        }));
    }
    expect(looks.size).toBe(12);
    expect(errors).toEqual([]);
});

for (let n = 1; n <= 12; n++) {
    test(`stretch ${n} can be driven on three wheels, and not by standing still`, async ({ page }) => {
        let still = 0;
        for (const seed of [1, 2, 3, 4, 5, 6]) {
            const r = await page.evaluate(drive, { n, seed });
            expect(r.arrived, `seed ${seed}`).toBe(true);
            expect(r.knocks, `knocks with seed ${seed}`).toBeLessThan(3);
            expect(r.worst, 'lanes shut at once').toBeLessThanOrEqual(2);
            expect(r.touching, 'travellers driving through each other').toBe(0);
            still += (await page.evaluate(drive, { n, seed, idle: true })).knocks;
        }
        expect(still, 'knocks on the six roads without steering').toBeGreaterThan(4);
    });
}

test('the whole road, from Gaza to home, can be driven on three wheels', async ({ page }) => {
    const r = await page.evaluate(drive, { n: 1, to: 12, seed: 7 });
    expect(r.arrived).toBe(true);
    expect(r.knocks).toBeLessThan(3);
});
