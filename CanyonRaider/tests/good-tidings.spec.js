// The rules: running, the valley, calling, strength, falls and gates.
const { test, expect } = require('@playwright/test');
const { open, start, advance } = require('./helpers');

test.beforeEach(({ page }) => open(page));

test.describe('the menu', () => {
    test('names the game, says how to begin, and shows a rested messenger', async ({ page }) => {
        await expect(page).toHaveTitle('Good Tidings');
        await expect(page.locator('#overlay')).toHaveClass(/visible/);
        await expect(page.locator('#overlay-sub')).toContainText('Isaiah 52:7');
        await expect(page.locator('#overlay-help')).toHaveText('Press Space to start');
        for (const [id, text] of [['score', '0'], ['best', '0'], ['level', '1/12'], ['gates', '0/4'], ['lives', '3']]) {
            await expect(page.locator(`#${id}`)).toHaveText(text);
        }
        await expect(page.locator('#strength')).toHaveAttribute('aria-valuenow', '100');
        expect(await page.evaluate(() => state)).toBe('idle');
    });

    test('nothing moves and nothing is called before the start', async ({ page }) => {
        await advance(page, 30);
        expect(await page.evaluate(() => [call(), calls.length, distance])).toEqual([false, 0, 0]);
    });

    test('Space starts, and so does the button', async ({ page }) => {
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => state)).toBe('playing');
        await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        await page.reload();
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => state)).toBe('playing');
    });

    test('starting again puts everything back', async ({ page }) => {
        await page.evaluate(() => {
            startGame();
            score = 900; lives = 1; strength = 3; distance = 700; gatesPassed = 2; pace = 300;
            call();
            startGame();
        });
        expect(await page.evaluate(() => [score, lives, strength, distance, gatesPassed, calls.length, pace === valley().speed]))
            .toEqual([0, 3, 100, 0, 0, 0, true]);
        expect(await page.evaluate(() => { const b = pathAt(0); return Math.abs(runner.x - (b.left + b.right) / 2); })).toBeLessThan(1);
    });
});

test.describe('the valley', () => {
    const survey = (page, n) => page.evaluate((r) => {
        startGame(r);
        makeValley(lastGateY() + 400);
        return { rows, things, spec: valley(), W: VIEW_W, H: ROW_H, last: lastGateY() };
    }, n);

    test('the same numbers drawn make the same valley', async ({ page }) => {
        const make = () => page.evaluate(() => {
            let s = 7;
            random = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
            startGame(4);
            makeValley(4000);
            return JSON.stringify([rows, things]);
        });
        expect(await make()).toBe(await make());
    });

    test('walls stay on the board, within the valley\'s own widths, and wander', async ({ page }) => {
        for (const n of [1, 6, 12]) {
            const { rows, spec, W } = await survey(page, n);
            for (const r of rows) {
                expect(r.left).toBeGreaterThanOrEqual(20);
                expect(r.right).toBeLessThanOrEqual(W - 20);
                expect(r.right - r.left).toBeGreaterThanOrEqual(spec.width[0] - 0.01);
                expect(r.right - r.left).toBeLessThanOrEqual(spec.width[1] + 0.01);
            }
            expect(new Set(rows.map((r) => Math.round(r.left))).size).toBeGreaterThan(5);
        }
    });

    test('has its gates, evenly spaced, each from wall to wall', async ({ page }) => {
        const { rows, things, spec, H, last } = await survey(page, 5);
        const gates = things.filter((t) => t.type === 'gate');
        expect(gates.length).toBe(spec.gates);
        expect(gates[gates.length - 1].y).toBe(last);
        for (const g of gates) {
            const row = rows[Math.floor(g.y / H)];
            expect(g.x - g.w / 2).toBeLessThanOrEqual(row.left + 0.01);
            expect(g.x + g.w / 2).toBeGreaterThanOrEqual(row.right - 0.01);
        }
    });

    test('everything in it starts between the walls and off the gates', async ({ page }) => {
        const { rows, things, H } = await survey(page, 9);
        const gates = things.filter((t) => t.type === 'gate');
        const others = things.filter((t) => t.type !== 'gate');
        expect(others.length).toBeGreaterThan(15);
        for (const t of others) {
            const row = rows[Math.floor(t.y / H)];
            expect(t.x - t.w / 2).toBeGreaterThanOrEqual(row.left - 0.01); // rounding
            expect(t.x + t.w / 2).toBeLessThanOrEqual(row.right + 0.01);
            for (const g of gates) expect(Math.abs(g.y - t.y)).toBeGreaterThan(40);
        }
    });

    test('a well is never far off, in any valley', async ({ page }) => {
        for (let n = 1; n <= 12; n++) {
            const { things, spec, H, last } = await survey(page, n);
            const stops = [0, ...things.filter((t) => t.type === 'well').map((t) => t.y), last];
            const gaps = stops.slice(1).map((y, i) => y - stops[i]);
            // A gate and its approach can put a well off by a few rows.
            expect(Math.max(...gaps), `valley ${n}`).toBeLessThanOrEqual((spec.wells + 7) * H);
        }
    });
});

test.describe('running', () => {
    test('the messenger runs on, quickening and easing by degrees, within limits', async ({ page }) => {
        await start(page);
        await page.evaluate(() => { keys.up = true; step(1 / 60); });
        const first = await page.evaluate(() => [pace > valley().speed, pace < valley().speed + 10, distance > 0]);
        expect(first).toEqual([true, true, true]);
        await advance(page, 120);
        expect(await page.evaluate(() => pace)).toBeCloseTo(await page.evaluate(() => valley().speed * FAST), 3);
        await page.evaluate(() => { keys.up = false; keys.down = true; });
        await advance(page, 180);
        expect(await page.evaluate(() => pace)).toBeCloseTo(await page.evaluate(() => valley().speed * SLOW), 3);
    });

    test('the pace stays where it was put', async ({ page }) => {
        await start(page);
        await page.evaluate(() => { keys.up = true; for (let i = 0; i < 15; i++) step(1 / 60); keys.up = false; });
        const before = await page.evaluate(() => pace);
        await advance(page, 30);
        expect(await page.evaluate(() => pace)).toBe(before);
    });

    for (const [key, way] of [['ArrowLeft', -1], ['a', -1], ['ArrowRight', 1], ['d', 1]]) {
        test(`${key} steers`, async ({ page }) => {
            await start(page);
            await page.keyboard.down(key);
            await advance(page, 12);
            await page.keyboard.up(key);
            const x = await page.evaluate(() => runner.x);
            expect(Math.sign(x - 240)).toBe(way);
            await advance(page, 5);
            expect(await page.evaluate(() => runner.x)).toBe(x);
        });
    }

    test('a long gap between frames counts as a short one', async ({ page }) => {
        await start(page);
        await page.evaluate(() => step(10));
        expect(await page.evaluate(() => distance)).toBeLessThan(10);
    });

    test('travellers cross between the walls, and are forgotten once passed', async ({ page }) => {
        await start(page);
        const ok = await page.evaluate(() => {
            runner.safe = 1e9;
            const rider = addThing('rider', 240, 300);
            let inside = true;
            const xs = new Set();
            for (let i = 0; i < 160; i++) {
                strength = 100;
                step(1 / 60);
                const b = pathAt(rider.y);
                inside = inside && rider.x - rider.w / 2 >= b.left - 0.01 && rider.x + rider.w / 2 <= b.right + 0.01;
                xs.add(Math.round(rider.x));
            }
            while (distance < 600) { strength = 100; step(1 / 60); }
            return [inside, xs.size > 20, things.includes(rider)];
        });
        expect(ok).toEqual([true, true, false]);
    });

    test('a loose stone waits at its wall, rolls across as the messenger nears, and stays there', async ({ page }) => {
        await start(page);
        const r = await page.evaluate(() => {
            runner.safe = 1e9;
            const stone = addThing('stone', 120, ROLL_AT + 40); // put against the left wall
            const at0 = stone.x;
            step(1 / 60);
            const waiting = stone.x;
            distance = 60;
            step(1 / 60);
            const rolling = stone.x;
            stone.x = 340;
            for (let i = 0; i < 20; i++) step(1 / 60);
            const far = stone.x;
            for (let i = 0; i < 10; i++) step(1 / 60);
            return [waiting === at0, rolling > at0, far, stone.x];
        });
        expect(r).toEqual([true, true, 345, 345]); // the far wall is at 360, the stone 30 wide
    });
});

test.describe('calling out', () => {
    test.beforeEach(({ page }) => start(page));

    test('Space calls up the valley, and six calls can carry at once', async ({ page }) => {
        await page.keyboard.press('Space');
        const y = await page.evaluate(() => calls[0].y);
        await advance(page, 5);
        expect(await page.evaluate(() => calls[0].y)).toBeGreaterThan(y);
        expect(await page.evaluate(() => { for (let i = 0; i < 9; i++) call(); return [calls.length, call()]; })).toEqual([6, false]);
    });

    test('holding Space goes on calling, a few times a second', async ({ page }) => {
        await page.keyboard.down('Space');
        const made = await page.evaluate(() => {
            let n = calls.length;
            for (let i = 0; i < 60; i++) { const before = calls.length; step(1 / 60); if (calls.length > before) n++; }
            return n;
        });
        expect(made).toBeGreaterThanOrEqual(4);
        expect(made).toBeLessThanOrEqual(7);
    });

    test('a call carries as far whatever the pace', async ({ page }) => {
        const flight = (speed) => page.evaluate((v) => {
            calls.length = 0;
            pace = v;
            call();
            let n = 0;
            while (calls.length) { step(1 / 60); n++; }
            return n;
        }, speed);
        expect(Math.abs(await flight(100) - await flight(300))).toBeLessThanOrEqual(1);
    });

    for (const [type, points] of [['flock', 30], ['rider', 60], ['well', 80]]) {
        test(`telling those at a ${type} is worth ${points}, and the way is clear`, async ({ page }) => {
            const r = await page.evaluate((t) => {
                addThing(t, runner.x, distance + 90).vx = 0;
                call();
                for (let i = 0; i < 20; i++) step(1 / 60);
                return [score, things.length, calls.length, lives];
            }, type);
            expect(r).toEqual([points, 0, 0, 3]);
            await expect(page.locator('#score')).toHaveText(String(points));
        });
    }

    test('one call is heard only by the nearest', async ({ page }) => {
        const r = await page.evaluate(() => {
            // The further one is first in the list, and both can be reached in one step.
            for (const y of [66, 50]) addThing('flock', runner.x, distance + y).vx = 0;
            call();
            step(0.05);
            return [score, things.map((t) => Math.round(t.y))];
        });
        expect(r).toEqual([30, [66]]);
    });

    test('a stone does not hear: the call goes on past it', async ({ page }) => {
        const r = await page.evaluate(() => {
            addThing('stone', 240, distance + 80).roll = 0;
            things[0].x = 240;
            addThing('flock', 240, distance + 150).vx = 0;
            call();
            for (let i = 0; i < 15; i++) step(1 / 60);
            return [score, things.map((t) => t.type)];
        });
        expect(r).toEqual([30, ['stone']]);
    });
});

test.describe('strength', () => {
    test.beforeEach(({ page }) => start(page));

    test('runs down, faster at a faster pace, and the bar shows it', async ({ page }) => {
        const used = (factor) => page.evaluate((f) => {
            strength = 100;
            pace = valley().speed * f;
            for (let i = 0; i < 60; i++) step(1 / 60);
            return 100 - strength;
        }, factor);
        const easy = await used(1);
        expect(await used(1.5)).toBeCloseTo(easy * 1.5, 3);
        const left = await page.evaluate(() => Math.round(strength));
        await expect(page.locator('#strength')).toHaveAttribute('aria-valuenow', String(left));
        await page.evaluate(() => { strength = 20; step(1 / 60); });
        await expect(page.locator('#strength')).toHaveClass(/low/);
    });

    test('a well gives it back, never past full, and is safe to touch', async ({ page }) => {
        await page.evaluate(() => { strength = 30; addThing('well', runner.x, distance + 10); });
        await advance(page, 12);
        expect(await page.evaluate(() => strength)).toBeGreaterThan(36);
        await page.evaluate(() => { strength = 99.9; addThing('well', runner.x, distance + 10); step(1 / 60); });
        expect(await page.evaluate(() => [strength, lives])).toEqual([100, 3]);
    });

    test('with none left a life is lost, and the messenger starts fresh', async ({ page }) => {
        await page.evaluate(() => { strength = 0.01; step(1 / 60); });
        expect(await page.evaluate(() => [lives, strength])).toEqual([2, 100]);
    });
});

test.describe('falls', () => {
    test.beforeEach(({ page }) => start(page));

    for (const type of ['flock', 'rider', 'stone']) {
        test(`running into a ${type} costs a life`, async ({ page }) => {
            await page.evaluate((t) => { addThing(t, runner.x, distance + 5).x = runner.x; step(1 / 60); }, type);
            expect(await page.evaluate(() => lives)).toBe(2);
        });
    }

    test('so does the wall, and the messenger comes back mid-path with the way clear', async ({ page }) => {
        const r = await page.evaluate(() => {
            call();
            addThing('flock', 300, distance + 120);
            strength = 40;
            pace = 200;
            runner.x = 100;
            step(1 / 60);
            return [lives, runner.x, strength, calls.length, things.length, runner.safe > 1, pace === valley().speed];
        });
        expect(r).toEqual([2, 240, 100, 0, 0, true, true]);
    });

    test('a wall counts all along the messenger, not only at the middle', async ({ page }) => {
        const r = await page.evaluate(() => {
            runner.x = 132; // 120 is the wall here
            step(1 / 60);
            const before = lives;
            for (const row of rows.slice(Math.ceil((distance + 12) / ROW_H))) row.left = 160; // and just ahead
            step(1 / 60);
            return [before, lives];
        });
        expect(r).toEqual([3, 2]);
    });

    test('for a moment after it nothing can go wrong, but only for a moment', async ({ page }) => {
        const r = await page.evaluate(() => {
            runner.safe = 0.5;
            runner.x = 100;
            step(1 / 60);
            const during = lives;
            for (let i = 0; i < 40; i++) step(1 / 60);
            return [during, lives];
        });
        expect(r).toEqual([3, 2]);
    });

    test('the third ends the game', async ({ page }) => {
        await page.evaluate(() => { lives = 1; score = 240; runner.x = 100; step(1 / 60); });
        expect(await page.evaluate(() => [state, lives])).toEqual(['over', 0]);
        await expect(page.locator('#overlay-title')).toHaveText('Game Over');
        await expect(page.locator('#overlay-score')).toHaveText('240 pts');
        await expect(page.locator('#btn-start')).toHaveText('Try Again');
    });
});

test.describe('gates', () => {
    test.beforeEach(({ page }) => start(page));

    test('the watchman opens to the news, for 500, and the pace picks up a little', async ({ page }) => {
        const r = await page.evaluate(() => {
            const g = addThing('gate', 240, distance + 80);
            const before = pace;
            call();
            for (let i = 0; i < 60; i++) step(1 / 60);
            return [score, g.open, gatesPassed, lives, distance > 80, pace > before, pace < before + 10];
        });
        expect(r).toEqual([500, true, 1, 3, true, true, true]);
        await expect(page.locator('#gates')).toHaveText('1/4');
    });

    test('a shut one costs a life, and is then open but pays nothing', async ({ page }) => {
        const r = await page.evaluate(() => {
            const g = addThing('gate', 240, distance + 10);
            step(1 / 60);
            const now = [score, lives, g.open, gatesPassed];
            for (let i = 0; i < 60; i++) step(1 / 60);
            return [now, [score, lives, gatesPassed]];
        });
        expect(r).toEqual([[0, 2, true, 1], [0, 2, 1]]);
    });

    test('one reached in the safe moment after a fall lets the messenger by, unpaid', async ({ page }) => {
        const r = await page.evaluate(() => {
            runner.safe = 1;
            const g = addThing('gate', 240, distance + 10);
            step(1 / 60);
            return [score, lives, g.open, gatesPassed];
        });
        expect(r).toEqual([0, 3, true, 1]);
    });

    test('calls go on through an open gate', async ({ page }) => {
        const r = await page.evaluate(() => {
            addThing('gate', 240, distance + 60).open = true;
            call();
            for (let i = 0; i < 20; i++) step(1 / 60);
            return [score, calls.length];
        });
        expect(r).toEqual([0, 1]);
    });

    test('a fall just before a gate does not take the gate away', async ({ page }) => {
        const r = await page.evaluate(() => {
            const g = addThing('gate', 240, distance + 100);
            crash();
            return things.includes(g);
        });
        expect(r).toBe(true);
    });
});

test.describe('pause', () => {
    test('P stops the run and goes on from exactly the same place', async ({ page }) => {
        await start(page, 3);
        const now = () => page.evaluate(() => JSON.stringify([state, level, score, distance, strength, pace, runner, things]));
        await advance(page, 20);
        const before = await now();
        await page.keyboard.press('p');
        await expect(page.locator('#overlay-title')).toHaveText('Paused');
        await advance(page, 10);
        await page.keyboard.press('p');
        expect(await now()).toBe(before);
    });

    test('does nothing once the game is over', async ({ page }) => {
        await start(page);
        await page.evaluate(() => endGame());
        await page.locator('#btn-start').focus();
        await page.keyboard.press('p');
        expect(await page.evaluate(() => state)).toBe('over');
    });
});
