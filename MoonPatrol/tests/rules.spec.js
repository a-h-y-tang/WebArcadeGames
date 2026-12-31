// The rules of play, one at a time, on an empty road.
const { test, expect } = require('@playwright/test');
const { open, start } = require('./helpers');

test.beforeEach(async ({ page }) => {
    await open(page);
    await start(page);
});

/** Runs the game until a condition holds, or gives up after `max` seconds. */
const until = (page, condition, max = 6) => page.evaluate(([src, limit]) => {
    const done = new Function(`return (${src})`);
    let t = 0;
    for (; t < limit * 60 && !done(); t++) step(1 / 60);
    return done();
}, [condition, max]);

test.describe('the leap', () => {
    test('goes up, comes down, and cannot be doubled', async ({ page }) => {
        const r = await page.evaluate(() => {
            jump();
            step(0.1);
            const { y, vy } = wagon;
            jump();
            const again = wagon.vy === vy;
            let top = y;
            for (let i = 0; i < 60; i++) { step(1 / 60); top = Math.min(top, wagon.y); }
            return { up: y < GROUND_Y, again, top, end: wagon.y, onGround: wagon.onGround, GROUND_Y };
        });
        expect(r.up).toBe(true);
        expect(r.again).toBe(true);
        expect(r.GROUND_Y - r.top).toBeGreaterThan(120); // the old buggy's height
        expect(r.GROUND_Y - r.top).toBeLessThan(135);
        expect(r.end).toBe(r.GROUND_Y);
        expect(r.onGround).toBe(true);
    });

    test('pressed just before landing counts on landing; pressed too early it does not', async ({ page }) => {
        const leapAgainAfter = (wait) => page.evaluate((w) => {
            startGame(1); ahead = []; roadLength = 1e9;
            jump();
            step(w);
            jump();
            let highest = GROUND_Y;
            step(0.64 - w);
            for (let i = 0; i < 20; i++) { step(1 / 60); highest = Math.min(highest, wagon.y); }
            return highest < GROUND_Y - 50;
        }, wait);
        expect(await leapAgainAfter(0.58)).toBe(true);
        expect(await leapAgainAfter(0.3)).toBe(false);
    });
});

test.describe('pits', () => {
    test('break a wheel on the ground', async ({ page }) => {
        await page.evaluate(() => { addPit({ x: 250 }); });
        expect(await until(page, 'lives === 2', 2)).toBe(true);
    });

    test('are safe in the air', async ({ page }) => {
        await page.evaluate(() => { addPit({ x: WAGON_X + 80 }); jump(); });
        expect(await until(page, 'pits.length === 0')).toBe(true);
        expect(await page.evaluate(() => lives)).toBe(3);
    });

    test('are safe while only an end of the wagon hangs over', async ({ page }) => {
        const r = await page.evaluate(() => {
            speed = 0;
            const at = (x) => { pits = [{ x, w: 40 }]; wagon.invuln = 0; lives = 3; collide(); return lives; };
            return [at(WAGON_X + WAGON_W - WHEEL_IN + 1), at(WAGON_X + WAGON_W - WHEEL_IN - 1)];
        });
        expect(r).toEqual([3, 2]);
    });

    test('cannot be filled by a stone', async ({ page }) => {
        await page.evaluate(() => { addPit({ x: 300 }); sling(); step(0.3); });
        expect(await page.evaluate(() => pits.length)).toBe(1);
    });
});

test.describe('the sling', () => {
    test('one press throws one stone ahead and one up', async ({ page }) => {
        const r = await page.evaluate(() => {
            sling();
            const before = stones.map((b) => ({ ...b }));
            step(0.05);
            return stones.map((b, i) => [b.dir, Math.sign(b.x - before[i].x), Math.sign(b.y - before[i].y)]);
        });
        expect(r).toEqual([['fwd', 1, 0], ['up', 0, -1]]);
    });

    test('a rock breaks with one stone, a boulder with two', async ({ page }) => {
        const r = await page.evaluate(() => {
            const shot = (big) => {
                bonus = 0;
                rocks = [];
                addRock({ x: 300, big });
                sling();
                step(0.35);
                return [rocks.length, bonus];
            };
            const small = shot(false);
            const once = shot(true);
            sling();
            step(0.35);
            return { small, once, twice: [rocks.length, bonus], lives };
        });
        expect(r).toEqual({ small: [0, 50], once: [1, 0], twice: [0, 150], lives: 3 });
    });

    test('a stone is spent on the first thing it hits', async ({ page }) => {
        const left = await page.evaluate(() => {
            addRock({ x: 250 });
            addRock({ x: 280 });
            sling();
            step(0.4);
            return rocks.length;
        });
        expect(left).toBe(1);
    });

    test('stones that leave the picture are gone, and break nothing out of sight', async ({ page }) => {
        const r = await page.evaluate(() => {
            speed = 0;
            addRock({ x: WIDTH + 10 });
            sling();
            for (let i = 0; i < 80; i++) { speed = 0; roadSpeed = () => 0; step(1 / 60); }
            return [stones.length, rocks.length];
        });
        expect(r).toEqual([0, 1]);
    });

    test('a stone thrown up is not lost before the top of the tallest sky', async ({ page }) => {
        const highest = await page.evaluate(() => {
            let top = 0;
            sling();
            for (let i = 0; i < 80; i++) { step(1 / 60); for (const s of stones) top = Math.min(top, s.y); }
            return [top, -(MAX_VIEW_H - VIEW_H) * 0.7];
        });
        expect(highest[0]).toBeLessThan(highest[1]);
    });

    test('nothing is thrown or leapt unless in play', async ({ page }) => {
        const r = await page.evaluate(() => { pauseGame(); sling(); jump(); return [stones.length, wagon.onGround]; });
        expect(r).toEqual([0, true]);
    });
});

test.describe('rocks', () => {
    for (const big of [false, true]) {
        test(`${big ? 'a boulder' : 'a rock'} breaks a wheel, and can be leapt`, async ({ page }) => {
            await page.evaluate((b) => { addRock({ x: 220, big: b }); }, big);
            expect(await until(page, 'lives === 2', 2)).toBe(true);
            await start(page);
            await page.evaluate((b) => { addRock({ x: WAGON_X + WAGON_W + 20, big: b }); jump(); }, big);
            expect(await until(page, 'rocks.length === 0')).toBe(true);
            expect(await page.evaluate(() => lives)).toBe(3);
        });
    }
});

test.describe('kites', () => {
    test('one left alone hovers, dives and costs a wheel, on every road', async ({ page }) => {
        const r = await page.evaluate(() => ROADS.map((_, i) => {
            startGame(i + 1); ahead = []; roadLength = 1e9;
            addBird();
            let t = 0;
            let hovered = 0;
            for (; t < 600 && lives === 3; t++) { step(1 / 60); if (birds.some((b) => b.phase === 'hover')) hovered++; }
            return { lives, seconds: t / 60, hovered: hovered / 60 };
        }));
        for (const [i, one] of r.entries()) {
            expect(one.lives, `road ${i + 1}`).toBe(2);
            expect(one.hovered, `road ${i + 1}`).toBeGreaterThan(0.8); // time to look up
        }
    });

    test('a stone from below sends it off unhurt for 100 points', async ({ page }) => {
        await page.evaluate(() => { addBird(); });
        expect(await until(page, "birds[0].phase === 'hover' && Math.abs(birds[0].x + BIRD_W / 2 - SLING_X) < 8")).toBe(true);
        const r = await page.evaluate(() => {
            const before = bonus;
            sling();
            step(0.3);
            const { phase } = birds[0];
            for (let i = 0; i < 180; i++) step(1 / 60);
            return { paid: bonus - before, phase, left: birds.length, lives };
        });
        expect(r).toEqual({ paid: 100, phase: 'off', left: 0, lives: 3 });
    });
});

test.describe('crashing', () => {
    test('clears the way and gives a moment of grace', async ({ page }) => {
        const r = await page.evaluate(() => {
            addRock({ x: WAGON_X + 20 });
            addRock({ x: 400 });
            addPit({ x: 500 });
            step(1 / 60);
            const after = [lives, rocks.length, pits.length, wagon.invuln > 1];
            addRock({ x: WAGON_X + 20 });
            step(0.1);
            return [...after, lives];
        });
        expect(r).toEqual([2, 0, 0, true, 2]);
    });

    for (const [what, add, words] of [
        ['a rock', 'addRock({ x: WAGON_X + 20 })', /stone in the road/i],
        ['a pit', 'addPit({ x: WAGON_X })', /pit/i],
        ['a kite', "birds.push({ x: WAGON_X, y: GROUND_Y - 30, vx: 0, vy: 10, phase: 'dive', t: 0 })", /kite/i],
    ]) {
        test(`the third ends the game and says it was ${what}`, async ({ page }) => {
            await page.evaluate((src) => { lives = 1; eval(src); step(1 / 60); }, add);
            expect(await page.evaluate(() => [state, lives])).toEqual(['over', 0]);
            await expect(page.locator('#overlay-title')).toHaveText('Game Over');
            await expect(page.locator('#overlay-sub')).toContainText(words);
        });
    }
});

test.describe('points and roads', () => {
    test('ten units of road are a point, and stones and kites add to it', async ({ page }) => {
        const r = await page.evaluate(() => { step(2); const a = [score, Math.floor(travelled / 10)]; bonus += 50; step(0.001); return [...a, score]; });
        expect(r[0]).toBe(r[1]);
        expect(r[0]).toBeGreaterThan(40);
        expect(r[2]).toBe(r[0] + 50);
    });

    test('the end of a road opens the next, mends a wheel and pays for a clean drive', async ({ page }) => {
        const r = await page.evaluate(() => {
            lives = 2;
            roadLength = distance + 1;
            step(0.1);
            return { state, lives, reached, bonus, saved: localStorage.getItem('moonpatrol-reached') };
        });
        expect(r).toEqual({ state: 'cleared', lives: 3, reached: 2, bonus: 200, saved: '2' });
        await expect(page.locator('#overlay-sub')).toContainText('Genesis 45:21');
        const next = await page.evaluate(() => { const had = score; nextRoad(); return [state, level, lives, score === had, distance]; });
        expect(next).toEqual(['playing', 2, 3, true, 0]);
    });

    test('a road with a crash pays nothing extra, and wheels never pass three', async ({ page }) => {
        const r = await page.evaluate(() => {
            crash('pit');
            roadLength = distance + 1;
            step(0.1);
            const first = [lives, bonus];
            nextRoad(); ahead = []; roadLength = 1;
            step(0.1);
            return [...first, lives, bonus];
        });
        expect(r).toEqual([3, 0, 3, 200]);
    });

    test('the end of the last road wins, and pays for the wheels left', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(12); ahead = []; roadLength = 1; lives = 2; crashedHere = 1;
            step(0.1);
            return [state, won, bonus, reached];
        });
        expect(r).toEqual(['over', true, 600, 12]);
        await expect(page.locator('#overlay-sub')).toContainText('Genesis 46:29');
    });

    test('nothing moves once the game has stopped', async ({ page }) => {
        const r = await page.evaluate(() => { endGame(); const { x } = { x: travelled }; step(0.5); return travelled === x; });
        expect(r).toBe(true);
    });
});
