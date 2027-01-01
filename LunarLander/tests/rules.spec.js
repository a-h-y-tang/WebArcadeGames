// How she flies, lands and scores.
const { test, expect } = require('@playwright/test');
const { open, start, land } = require('./helpers');

/** Puts her somewhere open in the first place, runs `ms`, and returns what she was before and after. */
const flying = (page, set, ms) => page.evaluate(([s, t]) => {
    Object.assign(stork, { x: 300, y: 100, vx: 0, vy: 0, angle: 0 });
    const { leaning: l, ...rest } = s;
    leaning = l || 0;
    Object.assign(stork, rest);
    const before = { ...stork };
    step(t);
    return { before, after: { ...stork } };
}, [set, ms]);

/** Brings her down on the first nest like this, and says how it went. */
const touchDown = (page, set) => page.evaluate((s) => {
    const nest = field.stands[0];
    Object.assign(stork, { x: nest.x + (s.off || 0), y: nest.y - FOOT - 0.01, vx: s.vx || 0, vy: s.vy ?? 0.03, angle: s.angle || 0 });
    step(20);
    return { phase, mishap, tries, score };
}, set);

test.describe('flying', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); });

    test('she falls when she does not beat her wings', async ({ page }) => {
        const { before, after } = await flying(page, {}, 300);
        expect(after.vy).toBeGreaterThan(0);
        expect(after.y).toBeGreaterThan(before.y);
        expect(after.strength).toBe(before.strength);
    });

    test('beating lifts her and uses strength', async ({ page }) => {
        const { after } = await flying(page, { beating: true }, 300);
        expect(after.vy).toBeLessThan(0);
        expect(after.strength).toBeLessThan(1000);
    });

    test('with no strength left beating does nothing', async ({ page }) => {
        const { after } = await flying(page, { beating: true, strength: 0 }, 300);
        expect(after.vy).toBeGreaterThan(0);
        expect(after.strength).toBe(0);
    });

    test('beating while leaning takes her that way', async ({ page }) => {
        expect((await flying(page, { beating: true, angle: 0.5 }, 200)).after.vx).toBeGreaterThan(0);
        expect((await flying(page, { beating: true, angle: -0.5 }, 200)).after.vx).toBeLessThan(0);
    });

    test('she leans both ways, but never past level with the ground', async ({ page }) => {
        expect((await flying(page, { leaning: -1 }, 100)).after.angle).toBeCloseTo(-0.26, 2);
        expect((await flying(page, { leaning: 1 }, 1200)).after.angle).toBeCloseTo(Math.PI / 2, 5);
    });

    test('the sides and the top of the sky hold her, all of her in view', async ({ page }) => {
        const left = (await flying(page, { x: 20, vx: -0.4 }, 300)).after;
        expect(left.vx).toBe(0);
        expect(left.x).toBeGreaterThanOrEqual(10);
        expect((await flying(page, { x: 580, vx: 0.4 }, 300)).after.x).toBeLessThanOrEqual(590);
        const top = (await flying(page, { y: 20, vy: -0.4 }, 200)).after;
        expect(top.y).toBeGreaterThanOrEqual(10);
    });

    test('one long step ends where many short ones do', async ({ page }) => {
        const [a, b] = await page.evaluate(() => {
            const run = (n) => {
                Object.assign(stork, { x: 300, y: 80, vx: 0.05, vy: 0, angle: 0.2, beating: true, strength: 1000 });
                for (let i = 0; i < n; i++) step(400 / n);
                return [stork.x, stork.y];
            };
            return [run(1), run(40)];
        });
        expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(0.5);
    });

    test('wind carries her, and warm air lifts her', async ({ page }) => {
        const r = await page.evaluate(() => {
            const run = (air) => {
                Object.assign(field, { wind: 0, gust: 0, warm: [] }, air);
                Object.assign(stork, { x: 300, y: 100, vx: 0, vy: 0, angle: 0, beating: false });
                step(300);
                return stork;
            };
            return { still: run({}).vy, wind: run({ wind: 0.00001 }).vx, warm: run({ warm: [{ x: 300, w: 80, lift: 0.00003 }] }).vy };
        });
        expect(r.wind).toBeGreaterThan(0);
        expect(r.warm).toBeLessThan(r.still);
        expect(r.warm).toBeGreaterThan(0); // it eases her fall, and never carries her off
    });
});

test.describe('landing', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); });

    test('gently, upright and on the nest is home', async ({ page }) => {
        expect(await touchDown(page, {})).toMatchObject({ phase: 'home', mishap: '', tries: 3 });
    });

    for (const [name, set, why] of [
        ['too fast down', { vy: 0.08 }, 'fast'],
        ['drifting', { vx: 0.05 }, 'drift'],
        ['leaning', { angle: 0.4 }, 'lean'],
    ]) {
        test(`${name} costs a try, and she is told why`, async ({ page }) => {
            expect(await touchDown(page, set)).toEqual({ phase: 'tumble', mishap: why, tries: 2, score: 0 });
            await expect(page.locator('#banner')).toBeVisible();
            await expect(page.locator('#live')).toContainText('2 tries left');
        });
    }

    test('beside the nest, on the ground, is not home', async ({ page }) => {
        const r = await page.evaluate(() => {
            const x = [...Array(60).keys()].map((i) => i * 10 + 5).find((v) => v > 20 && field.stands.every((s) => Math.abs(s.x - v) > 60));
            Object.assign(stork, { x, y: landAt(x) - FOOT - 0.01, vx: 0, vy: 0.02, angle: 0 });
            step(20);
            return [phase, mishap];
        });
        expect(r).toEqual(['tumble', 'missed']);
    });

    test('flying into the side of something is a mishap too', async ({ page }) => {
        const r = await page.evaluate(() => {
            const nest = field.stands[0];
            Object.assign(stork, { x: nest.x - nest.w / 2 - 14, y: nest.y + 6, vx: 0.2, vy: 0, angle: 0 });
            step(100);
            return [phase, mishap];
        });
        expect(r).toEqual(['tumble', 'brushed']);
    });

    test('she then tries the same place again, rested', async ({ page }) => {
        await touchDown(page, { vy: 0.1 });
        const r = await page.evaluate(() => {
            const same = field;
            step(TUMBLE_MS);
            return { phase, level, strength: stork.strength, same: field === same, y: stork.y === field.start.y };
        });
        expect(r).toEqual({ phase: 'ready', level: 1, strength: 1000, same: true, y: true });
    });

    test('the third mishap ends the game', async ({ page }) => {
        await page.evaluate(() => { tries = 1; });
        await touchDown(page, { vy: 0.1 });
        await page.evaluate(() => step(TUMBLE_MS));
        expect(await page.evaluate(() => [state, tries, won])).toEqual(['over', 0, false]);
        await expect(page.locator('#overlay-title')).toHaveText('Game Over');
    });

    test('nothing moves during the count', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(1);
            const { y } = stork;
            step(READY_MS - 1);
            const held = stork.y === y;
            step(301);
            return [held, phase, stork.y > y];
        });
        expect(r).toEqual([true, 'fly', true]);
    });
});

test.describe('scoring', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); });

    const landed = (page, set) => page.evaluate((s) => {
        openPlace(s.n || 1, false);
        phase = 'fly';
        score = 0;
        const nest = field.stands[s.nest || 0];
        Object.assign(stork, { x: nest.x, y: nest.y - FOOT - 0.0001, vx: 0, vy: s.vy ?? 0.001, angle: 0, strength: s.strength ?? 1000 });
        step(1);
        return { score, worth: nest.worth, landing };
    }, set);

    test('strength left is worth up to 50', async ({ page }) => {
        const full = await landed(page, {});
        const spent = await landed(page, { strength: 0 });
        expect(full.landing.strength).toBe(50);
        expect(full.score - spent.score).toBe(50 * full.worth);
    });

    test('a softer landing is worth more, as the old instructions said and the old game forgot', async ({ page }) => {
        const soft = await landed(page, { vy: 0.001 });
        const firm = await landed(page, { vy: 0.055 });
        expect(soft.landing.gentle).toBeGreaterThan(firm.landing.gentle);
        expect(soft.score).toBeGreaterThan(firm.score);
    });

    test('later places are worth more, and a hard nest multiplies it all', async ({ page }) => {
        const r = await page.evaluate(() => {
            const hard = field.stands.findIndex((s) => s.worth > 1);
            return { hard };
        });
        expect(r.hard).toBeGreaterThan(-1);
        const a = await landed(page, { n: 1 });
        const b = await landed(page, { n: 2 });
        expect(b.landing.place - a.landing.place).toBe(10);
        const h = await landed(page, { nest: r.hard });
        const { place, strength, gentle } = h.landing;
        expect(h.score).toBe((place + strength + gentle) * h.worth);
    });

    test('at the end every try left is worth 100', async ({ page }) => {
        await start(page, 12);
        await page.evaluate(() => { tries = 2; });
        await land(page);
        const r = await page.evaluate(() => [state, won, score - landing.points]);
        expect(r).toEqual(['over', true, 200]);
    });
});
