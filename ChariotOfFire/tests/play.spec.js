// The rules: riding, throwing fire, what can be hit and what hits back.
const { test, expect } = require('@playwright/test');
const { open, start, advance, place, left } = require('./helpers');

const at = (page) => page.evaluate(() => ({ ...chariot }));
const hold = (page, way, down = true) => page.evaluate(([w, d]) => { keys[w] = d; }, [way, down]);
const GATE = { kind: 'wall', z: 150, openX: [60, 140], openAlt: [40, 90] };

test.beforeEach(({ page }) => open(page));

test.describe('the picture', () => {
    test('depth goes up and to the right, height straight up, and all of it is on the canvas', async ({ page }) => {
        const r = await page.evaluate(() => {
            const [near, far, high] = [proj(100, 0, 0), proj(100, 0, 300), proj(100, 60, 0)];
            let inside = true;
            for (const x of [0, CITY_W]) for (const a of [0, MAX_ALT]) for (const z of [0, VIEW_DEPTH]) {
                const p = proj(x, a, z);
                inside = inside && p.sx >= 0 && p.sx <= W && p.sy >= 0 && p.sy <= H;
            }
            return [far.sx > near.sx, far.sy < near.sy, high.sx === near.sx, high.sy < near.sy, inside];
        });
        expect(r).toEqual([true, true, true, true, true]);
    });

    test('draws every state and every kind of thing without an error', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.evaluate(() => {
            for (let n = 1; n <= CITIES.length; n++) {
                startGame(n);
                for (let i = 0; i < 3000 && state === 'playing'; i++) {
                    lives = 3;
                    keys.fire = true;
                    step(1 / 120);
                    if (i % 60 === 0) draw();
                }
            }
            keys.fire = false;
            for (const s of ['idle', 'playing', 'paused', 'cleared', 'over']) { state = s; draw(); }
        });
        expect(errors).toEqual([]);
    });

    test('the height scale moves with the chariot, and shows the height of the next gate', async ({ page }) => {
        await start(page, [GATE]);
        const r = await page.evaluate(() => [scaleY(0) > scaleY(MAX_ALT), nextGate().openAlt]);
        expect(r).toEqual([true, [40, 90]]);
        await advance(page, 300);
        expect(await page.evaluate(() => nextGate())).toBeUndefined();
    });
});

test.describe('riding', () => {
    test('steers, climbs and dives, and never leaves the city', async ({ page }) => {
        await start(page);
        for (const [way, axis, sign, end] of [['left', 'x', -1, 10], ['right', 'x', 1, 190], ['down', 'alt', -1, 0], ['up', 'alt', 1, 90]]) {
            const before = await at(page);
            await hold(page, way);
            await advance(page, 30);
            expect(Math.sign((await at(page))[axis] - before[axis]), way).toBe(sign);
            await page.evaluate(() => { oil = 100; });
            await advance(page, 600);
            expect((await at(page))[axis], way).toBe(end);
            await hold(page, way, false);
        }
    });

    test('a finger on the board steers no faster than the keys, and stops where it points', async ({ page }) => {
        await start(page);
        await page.evaluate(() => { steer = { x: 160, alt: 20 }; });
        await advance(page, 12);
        const soon = await at(page);
        expect(soon.x).toBeCloseTo(112, 5);
        expect(soon.alt).toBeCloseTo(39.5, 5);
        await advance(page, 120);
        expect(await at(page)).toEqual({ x: 160, alt: 20 });
    });

    test('the city comes closer, and later cities faster', async ({ page }) => {
        await start(page, [{ kind: 'jar', x: 60, z: 400 }]);
        await advance(page, 120);
        expect(await page.evaluate(() => objects[1].z)).toBeCloseTo(290, 3);
        const speeds = await page.evaluate(() => CITIES.map((_, i) => scrollSpeedFor(i + 1)));
        expect(speeds).toEqual([...speeds].sort((a, b) => a - b));
        expect(new Set(speeds).size).toBe(12);
    });
});

test.describe('throwing fire', () => {
    test('flies level from the chariot, one at a time, three in the air at most', async ({ page }) => {
        await start(page);
        await place(page, 70, 62);
        const first = await page.evaluate(() => { fire(); fire(); return flames.map((f) => ({ ...f })); });
        expect(first).toEqual([{ x: 70, alt: 62, z: 8 }]);
        await advance(page, 40);
        expect(await page.evaluate(() => [flames[0].alt, flames[0].z > 100])).toEqual([62, true]);
        await hold(page, 'fire');
        const most = await page.evaluate(() => {
            let n = 0;
            for (let i = 0; i < 240; i++) { step(1 / 120); n = Math.max(n, flames.length); }
            return n;
        });
        expect(most).toBe(3);
        await hold(page, 'fire', false);
        await advance(page, 400);
        expect(await page.evaluate(() => flames.length)).toBe(0);
    });

    for (const [kind, high, points] of [['jar', 80, 150], ['altar', 70, 200]]) {
        test(`from low down it breaks the ${kind}, from high up it flies over`, async ({ page }) => {
            await start(page, [{ kind, x: 100, z: 200 }]);
            await place(page, 100, high);
            await page.evaluate(() => fire());
            await advance(page, 60);
            expect(await left(page)).toBe(1);
            await place(page, 100, 10);
            await page.evaluate(() => fire());
            await advance(page, 30);
            expect(await left(page)).toBe(0);
            expect(await page.evaluate(() => score)).toBe(points);
        });
    }

    test('misses what is off to the side, and is spent on the first thing it hits', async ({ page }) => {
        await start(page, [{ kind: 'jar', x: 170, z: 200 }, { kind: 'jar', x: 60, z: 200 }, { kind: 'jar', x: 60, z: 240 }]);
        await place(page, 60, 10);
        await page.evaluate(() => fire());
        await advance(page, 90);
        expect(await left(page)).toBe(2);
        expect(await page.evaluate(() => flames.length)).toBe(0);
    });

    test('an enemy chariot must be met at its own height, and closes in faster than the city', async ({ page }) => {
        await start(page, [{ kind: 'rider', x: 100, alt: 60, z: 300 }]);
        await place(page, 100, 5);
        await page.evaluate(() => fire());
        await advance(page, 30);
        expect(await left(page)).toBe(1);
        expect(await page.evaluate(() => objects.at(-1).z)).toBeCloseTo(300 - (110 + 70) / 4, 3);
        await place(page, 100, 60);
        await page.evaluate(() => fire());
        await advance(page, 60);
        expect(await page.evaluate(() => score)).toBe(300);
    });

    test('does nothing to a wall', async ({ page }) => {
        await start(page, [{ ...GATE, z: 300, openAlt: [0, 50] }]);
        await place(page, 100, 80);
        await page.evaluate(() => fire());
        await advance(page, 60);
        expect(await left(page)).toBe(1);
    });

    test('the idol takes six hits', async ({ page }) => {
        await start(page, [{ kind: 'idol', x: 100, z: 300 }]);
        const r = await page.evaluate(() => {
            const idol = objects.at(-1);
            const out = [];
            for (let i = 0; i < 6; i++) { strike(idol); out.push(objects.includes(idol)); }
            return [...out, score, toppled];
        });
        expect(r).toEqual([true, true, true, true, true, false, 2000, true]);
    });
});

test.describe('oil', () => {
    test('burns all the time, a jar gives thirty back, and never more than a full measure', async ({ page }) => {
        await start(page, [{ kind: 'jar', x: 100, z: 200 }]);
        await advance(page, 120);
        expect(await page.evaluate(() => oil)).toBeCloseTo(94.5, 3);
        expect(await page.evaluate(() => { oil = 40; strike(objects.at(-1)); return oil; })).toBe(70);
        expect(await page.evaluate(() => { oil = 90; strike(makeObject({ kind: 'jar', z: 50 })); return oil; })).toBe(100);
    });

    test('running out costs a chariot and says so', async ({ page }) => {
        await start(page);
        await page.evaluate(() => { oil = 0.01; });
        await advance(page, 1);
        expect(await page.evaluate(() => [lives, oil, note.text])).toEqual([2, 100, 'Out of oil']);
    });
});

test.describe('crashing', () => {
    // what is in the way, where the chariot is, and whether it gets by
    for (const [what, thing, x, alt, safe] of [
        ['into a jar', { kind: 'jar', x: 100, z: 120 }, 100, 0, false],
        ['over a jar', { kind: 'jar', x: 100, z: 120 }, 100, 80, true],
        ['past an altar', { kind: 'altar', x: 180, z: 60 }, 20, 0, true],
        ['through a gate', GATE, 100, 65, true],
        ['under a gate', GATE, 100, 5, false],
        ['beside a gate', GATE, 20, 65, false],
        ['half into a gate', GATE, 62, 65, false],
        ['through a gate by the ground', { ...GATE, openAlt: [0, 50] }, 100, 0, true],
        ['under an enemy chariot', { kind: 'rider', x: 100, alt: 70, z: 120 }, 100, 20, true],
    ]) {
        test(`${what} is ${safe ? 'safe' : 'a crash'}`, async ({ page }) => {
            await start(page, [thing]);
            await place(page, x, alt);
            await advance(page, 240);
            expect(await page.evaluate(() => lives)).toBe(safe ? 3 : 2);
        });
    }

    test('fills the oil, goes back to the middle and is safe for a moment', async ({ page }) => {
        await start(page, [{ kind: 'jar', x: 100, z: 5 }]);
        await page.evaluate(() => { oil = 5; steer = { x: 10, alt: 0 }; crash('Test'); });
        expect(await page.evaluate(() => [oil, chariot.x, chariot.alt, steer, invuln > 0])).toEqual([100, 100, 45, null, true]);
        await place(page, 100, 0);
        await advance(page, 10);
        expect(await page.evaluate(() => lives)).toBe(2);
        await advance(page, 200);
        expect(await page.evaluate(() => invuln)).toBe(0);
    });

    test('the last chariot ends the ride', async ({ page }) => {
        await start(page);
        await page.evaluate(() => { lives = 1; crash('Test'); });
        expect(await page.evaluate(() => [state, lives])).toEqual(['over', 0]);
        await expect(page.locator('#overlay-title')).toHaveText('Game Over');
    });
});

test.describe('fire from the altars', () => {
    const altar = (z) => [{ kind: 'altar', x: 100, z }];
    const ready = (page) => page.evaluate(() => { objects.at(-1).cool = 0; });

    test('comes from those in range, and from the idol', async ({ page }) => {
        for (const [list, n] of [[altar(200), 1], [altar(500), 0], [[{ kind: 'idol', x: 100, z: 200 }], 1]]) {
            await start(page, list);
            await ready(page);
            await advance(page, 2);
            expect(await page.evaluate(() => embers.length)).toBe(n);
        }
    });

    test('is never thrown from so near that it cannot be dodged', async ({ page }) => {
        const unfair = await page.evaluate(() => {
            for (const kind of ['altar', 'idol']) for (let z = 1; z < 320; z += 1) {
                startGame(1);
                objects = [makeObject({ kind, x: 100, z })];
                objects[0].cool = 0;
                Object.assign(chariot, { x: 100, alt: 85 });
                keys.left = true;
                for (let i = 0; i < 200 && state === 'playing'; i++) {
                    step(1 / 120);
                    if (embers.length && objects.length) objects[0].cool = 99; // the one ember, and no more
                }
                keys.left = false;
                if (lives < 3) return [kind, z];
            }
            return null;
        });
        expect(unfair).toBe(null);
    });

    test('hits a chariot that stays where it was, and misses one that moves', async ({ page }) => {
        for (const [move, lost] of [[false, 1], [true, 0]]) {
            await start(page, altar(200));
            await place(page, 100, 60);
            await ready(page);
            await advance(page, 2);
            await hold(page, 'right', move);
            await advance(page, 120);
            await hold(page, 'right', false);
            expect(await page.evaluate(() => 3 - lives)).toBe(lost);
            expect(await page.evaluate(() => embers.length)).toBe(0);
        }
    });
});
