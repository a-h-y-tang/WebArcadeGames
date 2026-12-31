// The twelve places: that each is laid out soundly, and can be flown.
const { test, expect } = require('@playwright/test');
const { open, fly } = require('./helpers');

const PLACE_COUNT = 12;

test('there are twelve places, each with a verse, and they get no easier', async ({ page }) => {
    await open(page);
    const places = await page.evaluate(() => PLACES.map(({ name, verse, ref, note, pull }) => ({ name, verse, ref, note, pull })));
    expect(places).toHaveLength(PLACE_COUNT);
    expect(new Set(places.map((p) => p.name)).size).toBe(PLACE_COUNT);
    places.forEach((p, i) => {
        expect(p.ref, p.name).toMatch(/^[1-3]? ?[A-Z][a-z]+ \d+:\d+(-\d+)?$/);
        expect(p.verse.length, p.name).toBeGreaterThan(20);
        expect(p.note, p.name).toBeTruthy();
        if (i) expect(p.pull, p.name).toBeGreaterThanOrEqual(places[i - 1].pull);
    });
});

test('nests are on the land, in view, wide enough, and apart; the start is clear; wind can be leaned against', async ({ page }) => {
    await open(page);
    const faults = await page.evaluate(() => PLACES.flatMap((p, i) => [false, true].flatMap((flip) => {
        openPlace(i + 1, flip);
        const bad = [];
        const say = (what) => bad.push(`${p.name}${flip ? ' mirrored' : ''}: ${what}`);
        const { stands, start } = field;
        if (!stands.length) say('no nest');
        if (!stands.some((s) => s.worth === 1)) say('no plain nest');
        stands.forEach((s, k) => {
            if (s.w < 40) say(`nest ${k} is narrow`);
            if (s.x - s.w / 2 < 15 || s.x + s.w / 2 > WIDTH - 15) say(`nest ${k} is at the edge`);
            if (s.y > landAt(s.x) || s.y < 60) say(`nest ${k} is at a wrong height`);
            if (solidAt(s.x, s.y - FOOT - HEAD - 4)) say(`nest ${k} has no room over it`);
            stands.forEach((o, j) => { if (j > k && Math.abs(o.x - s.x) < (o.w + s.w) / 2 + 24) say(`nests ${k} and ${j} are too close`); });
        });
        for (const [dx, dy] of BODY) if (solidAt(start.x + dx, start.y + dy)) say('the start is blocked');
        // Leaning as far as a landing allows must be able to hold her still in the strongest wind.
        if (Math.abs(field.wind) + field.gust > pull() * Math.tan(MAX_LEAN * 0.8)) say('too much wind');
        if (field.warm.some((w) => w.lift >= pull())) say('warm air would carry her off');
        if (THRUST < pull() * 1.6) say('she is too heavy to lift');
        return bad;
    })));
    expect(faults).toEqual([]);
});

test('a place is mirrored about half the time, wind and all, and not between tries', async ({ page }) => {
    await open(page);
    const r = await page.evaluate(() => {
        const n = PLACES.findIndex((p) => p.wind) + 1;
        openPlace(n, false);
        const a = field;
        openPlace(n, true);
        const b = field;
        seedRng(5);
        let flips = 0;
        for (let i = 0; i < 200; i++) { openPlace(n); flips += field.stands[0].x === b.stands[0].x; }
        return { sum: a.stands[0].x + b.stands[0].x, wind: a.wind + b.wind, land: landAt(100), flips };
    });
    expect(r.sum).toBe(600);
    expect(r.wind).toBe(0);
    expect(r.flips).toBeGreaterThan(70);
    expect(r.flips).toBeLessThan(130);
});

for (let n = 1; n <= PLACE_COUNT; n++) {
    test(`place ${n}: a careful flyer can reach every nest with strength to spare`, async ({ page }) => {
        await open(page);
        const nests = await page.evaluate((k) => { openPlace(k, false); return field.stands.length; }, n);
        for (let nest = 0; nest < nests; nest++) {
            const r = await page.evaluate(fly, { n, nest });
            expect(r, `nest ${nest}`).toMatchObject({ home: true, why: '' });
            expect(r.strength, `nest ${nest}`).toBeGreaterThan(100);
        }
    });

    test(`place ${n}: an ordinary flyer comes home often enough`, async ({ page }) => {
        await open(page);
        const nest = await page.evaluate((k) => { openPlace(k, false); return field.stands.findIndex((s) => s.worth === 1); }, n);
        let home = 0;
        for (let seed = 1; seed <= 24; seed++) {
            home += (await page.evaluate(fly, { n, nest, seed, react: 180, wobble: 0.4 })).home;
        }
        expect(home).toBeGreaterThanOrEqual(8);
    });
}
