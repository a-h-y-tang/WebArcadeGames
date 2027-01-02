// The rules: rowing, the river, bread, strength, mishaps and gates.
const { test, expect } = require('@playwright/test');
const { open, start, advance } = require('./helpers');

test.beforeEach(({ page }) => open(page));

test.describe('the menu', () => {
    test('names the game, says how to begin, and shows a full boat', async ({ page }) => {
        await expect(page).toHaveTitle('Bread upon the Waters');
        await expect(page.locator('#overlay')).toHaveClass(/visible/);
        await expect(page.locator('#overlay-sub')).toContainText('Ecclesiastes 11:1');
        await expect(page.locator('#overlay-help')).toHaveText('Press Space to start');
        for (const [id, text] of [['score', '0'], ['best', '0'], ['level', '1/12'], ['gates', '0/4'], ['lives', '3']]) {
            await expect(page.locator(`#${id}`)).toHaveText(text);
        }
        await expect(page.locator('#strength')).toHaveAttribute('aria-valuenow', '100');
        expect(await page.evaluate(() => state)).toBe('idle');
    });

    test('nothing moves and no bread is thrown before the start', async ({ page }) => {
        await advance(page, 30);
        expect(await page.evaluate(() => [throwLoaf(), loaf, distance])).toEqual([false, null, 0]);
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
            score = 900; lives = 1; strength = 3; distance = 700; gatesPassed = 2;
            startGame();
        });
        expect(await page.evaluate(() => [score, lives, strength, distance, gatesPassed])).toEqual([0, 3, 100, 0, 0]);
        expect(await page.evaluate(() => { const b = riverAt(0); return Math.abs(boat.x - (b.left + b.right) / 2); })).toBeLessThan(1);
    });
});

test.describe('the river', () => {
    const survey = (page, n) => page.evaluate((r) => {
        startGame(r);
        makeRiver(lastGateY() + 400);
        return { rows, things, spec: river(), W: VIEW_W, H: ROW_H, last: lastGateY() };
    }, n);

    test('banks stay on the board, within the river\'s own widths, and wander', async ({ page }) => {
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

    test('has its gates, evenly spaced, each from bank to bank', async ({ page }) => {
        const { rows, things, spec, H, last } = await survey(page, 5);
        const gates = things.filter((t) => t.type === 'gate');
        expect(gates.length).toBe(spec.gates);
        expect(gates[gates.length - 1].y).toBe(last);
        for (const g of gates) {
            const row = rows[Math.floor(g.y / H)];
            expect(g.x - g.w / 2).toBeLessThanOrEqual(row.left);
            expect(g.x + g.w / 2).toBeGreaterThanOrEqual(row.right);
        }
    });

    test('everything on it starts between the banks and off the gates', async ({ page }) => {
        const { rows, things, H } = await survey(page, 9);
        const gates = things.filter((t) => t.type === 'gate');
        const others = things.filter((t) => t.type !== 'gate');
        expect(others.length).toBeGreaterThan(15);
        for (const t of others) {
            const row = rows[Math.floor(t.y / H)];
            expect(t.x - t.w / 2).toBeGreaterThanOrEqual(row.left);
            expect(t.x + t.w / 2).toBeLessThanOrEqual(row.right);
            for (const g of gates) expect(Math.abs(g.y - t.y)).toBeGreaterThan(40);
        }
    });

    test('a place to rest is never far off, on any river', async ({ page }) => {
        for (let n = 1; n <= 12; n++) {
            const { things, spec, H, last } = await survey(page, n);
            const stops = [0, ...things.filter((t) => t.type === 'rest').map((t) => t.y), last];
            const gaps = stops.slice(1).map((y, i) => y - stops[i]);
            // A gate and its approach can put a stop off by a few rows.
            expect(Math.max(...gaps), `river ${n}`).toBeLessThanOrEqual((spec.rest + 7) * H);
        }
    });

    test('there is always room to row past a rock', async ({ page }) => {
        const { rows, things, H } = await survey(page, 12);
        const rocks = things.filter((t) => t.type === 'rock');
        expect(rocks.length).toBeGreaterThan(0);
        for (const r of rocks) {
            const row = rows[Math.floor(r.y / H)];
            const room = Math.max(r.x - r.w / 2 - row.left, row.right - r.x - r.w / 2);
            expect(room).toBeGreaterThanOrEqual(56); // the boat is 22 wide
        }
    });
});

test.describe('rowing', () => {
    test('the boat goes up the river, faster and slower with the oars', async ({ page }) => {
        const gone = [];
        for (const key of [null, 'up', 'down']) {
            await start(page);
            await page.evaluate((k) => { if (k) keys[k] = true; }, key);
            await advance(page, 30);
            gone.push(await page.evaluate(() => { keys.up = keys.down = false; return distance; }));
        }
        expect(gone[1]).toBeGreaterThan(gone[0]);
        expect(gone[2]).toBeLessThan(gone[0]);
        expect(gone[2]).toBeGreaterThan(0);
    });

    for (const [key, way] of [['ArrowLeft', -1], ['a', -1], ['ArrowRight', 1], ['d', 1]]) {
        test(`${key} steers`, async ({ page }) => {
            await start(page);
            await page.keyboard.down(key);
            await advance(page, 12);
            await page.keyboard.up(key);
            const x = await page.evaluate(() => boat.x);
            expect(Math.sign(x - 240)).toBe(way);
            await advance(page, 5);
            expect(await page.evaluate(() => boat.x)).toBe(x);
        });
    }

    test('a current carries the boat aside, more gently than the oars can steer', async ({ page }) => {
        await start(page);
        await page.evaluate(() => { river().current = 40; });
        await advance(page, 30);
        const x = await page.evaluate(() => boat.x);
        expect(x).toBeCloseTo(260, 0);
        await page.evaluate(() => { keys.left = true; });
        await advance(page, 30);
        expect(await page.evaluate(() => boat.x)).toBeLessThan(x);
    });

    test('a long gap between frames counts as a short one', async ({ page }) => {
        await start(page);
        await page.evaluate(() => step(10));
        expect(await page.evaluate(() => distance)).toBeLessThan(10);
    });

    test('other boats cross between the banks, and are forgotten once passed', async ({ page }) => {
        await start(page);
        const ok = await page.evaluate(() => {
            boat.safe = 1e9; strength = 1e9;
            const swift = addThing('swift', 240, 300);
            let inside = true;
            const xs = new Set();
            for (let i = 0; i < 180; i++) {
                step(1 / 60);
                const b = riverAt(swift.y);
                inside = inside && swift.x - swift.w / 2 >= b.left - 0.01 && swift.x + swift.w / 2 <= b.right + 0.01;
                xs.add(Math.round(swift.x));
            }
            while (distance < 600) { strength = 100; step(1 / 60); }
            return [inside, xs.size > 20, things.includes(swift)];
        });
        expect(ok).toEqual([true, true, false]);
    });
});

test.describe('bread', () => {
    test.beforeEach(({ page }) => start(page));

    test('Space throws one loaf at a time, up the river', async ({ page }) => {
        await page.keyboard.press('Space');
        const y = await page.evaluate(() => loaf.y);
        expect(await page.evaluate(() => throwLoaf())).toBe(false);
        await advance(page, 5);
        expect(await page.evaluate(() => loaf.y)).toBeGreaterThan(y);
    });

    test('holding Space throws again as soon as the last loaf has landed', async ({ page }) => {
        await page.evaluate(() => {
            keys.throw = true;
            step(1 / 60);
            loaf.y = distance + LOAF_RANGE;
            step(1 / 60); // lands
            step(1 / 60);
        });
        expect(await page.evaluate(() => loaf.y - distance)).toBeLessThan(60);
    });

    test('flies just as far ahead of a fast boat as of a slow one', async ({ page }) => {
        const flight = (key) => page.evaluate((k) => {
            loaf = null;
            keys.up = keys.down = false;
            keys[k] = true;
            throwLoaf();
            let n = 0;
            while (loaf) { step(1 / 60); n++; }
            return n;
        }, key);
        expect(Math.abs(await flight('up') - await flight('down'))).toBeLessThanOrEqual(1);
    });

    for (const [type, points] of [['raft', 30], ['reed', 60], ['swift', 100], ['rest', 80]]) {
        test(`feeding a ${type} is worth ${points}, and it goes on its way`, async ({ page }) => {
            const r = await page.evaluate((t) => {
                addThing(t, boat.x, distance + 60).vx = 0;
                throwLoaf();
                for (let i = 0; i < 30; i++) step(1 / 60);
                return [score, things.length, loaf];
            }, type);
            expect(r).toEqual([points, 0, null]);
            await expect(page.locator('#score')).toHaveText(String(points));
        });
    }

    test('a loaf feeds only the first boat it reaches', async ({ page }) => {
        const r = await page.evaluate(() => {
            // The further one is first in the list, and both can be reached in one step.
            for (const y of [44, 34]) addThing('raft', boat.x, distance + y).vx = 0;
            throwLoaf();
            step(0.05);
            return [score, things.map((t) => Math.round(t.y))];
        });
        expect(r).toEqual([30, [44]]);
    });

    test('rocks and banks stop a loaf, for nothing', async ({ page }) => {
        const r = await page.evaluate(() => {
            addThing('rock', boat.x, distance + 60);
            throwLoaf();
            for (let i = 0; i < 8; i++) step(1 / 60);
            const rock = [score, loaf, things.length];
            loaf = { x: 40, y: distance + 100, spin: 0 };
            step(1 / 60);
            return [rock, loaf];
        });
        expect(r).toEqual([[0, null, 1], null]);
    });
});

test.describe('strength', () => {
    test.beforeEach(({ page }) => start(page));

    test('runs down with rowing, and the bar shows it', async ({ page }) => {
        await advance(page, 120);
        const left = await page.evaluate(() => strength);
        expect(left).toBeCloseTo(87, 0);
        await expect(page.locator('#strength')).toHaveAttribute('aria-valuenow', String(Math.round(left)));
        await page.evaluate(() => { strength = 20; step(1 / 60); });
        await expect(page.locator('#strength')).toHaveClass(/low/);
    });

    test('the bar turns red in the same step as the warning on the board', async ({ page }) => {
        const r = await page.evaluate(() => {
            strength = LOW + 0.4;
            step(0);
            const before = document.getElementById('strength').classList.contains('low');
            strength = LOW - 0.1; // the same whole number as before
            step(0);
            return [before, document.getElementById('strength').classList.contains('low')];
        });
        expect(r).toEqual([false, true]);
    });

    test('a resting place gives it back, never past full, and is safe to touch', async ({ page }) => {
        await page.evaluate(() => { strength = 30; addThing('rest', boat.x, distance + 10); });
        await advance(page, 12);
        expect(await page.evaluate(() => strength)).toBeGreaterThan(38);
        await page.evaluate(() => { strength = 99.9; addThing('rest', boat.x, distance + 10); step(1 / 60); });
        expect(await page.evaluate(() => [strength, lives])).toEqual([100, 3]);
    });

    test('with none left a life is lost, and the rowers start fresh', async ({ page }) => {
        await page.evaluate(() => { strength = 0.01; step(1 / 60); });
        expect(await page.evaluate(() => [lives, strength])).toEqual([2, 100]);
    });
});

test.describe('mishaps', () => {
    test.beforeEach(({ page }) => start(page));

    for (const type of ['raft', 'reed', 'swift', 'rock']) {
        test(`running into a ${type} costs a life`, async ({ page }) => {
            await page.evaluate((t) => { addThing(t, boat.x, distance + 5); step(1 / 60); }, type);
            expect(await page.evaluate(() => lives)).toBe(2);
        });
    }

    test('so does the bank, and the boat comes back mid-river with the way clear', async ({ page }) => {
        const r = await page.evaluate(() => {
            throwLoaf();
            addThing('raft', 300, distance + 120);
            strength = 40;
            boat.x = 100;
            step(1 / 60);
            return [lives, boat.x, strength, loaf, things.length, boat.safe > 1];
        });
        expect(r).toEqual([2, 240, 100, null, 0, true]);
    });

    test('for a moment after it nothing can go wrong, but only for a moment', async ({ page }) => {
        const r = await page.evaluate(() => {
            boat.safe = 0.5;
            boat.x = 100;
            step(1 / 60);
            const during = lives;
            for (let i = 0; i < 40; i++) step(1 / 60);
            return [during, lives];
        });
        expect(r).toEqual([3, 2]);
    });

    test('the third ends the game', async ({ page }) => {
        await page.evaluate(() => { lives = 1; score = 240; boat.x = 100; step(1 / 60); });
        expect(await page.evaluate(() => [state, lives])).toEqual(['over', 0]);
        await expect(page.locator('#overlay-title')).toHaveText('Game Over');
        await expect(page.locator('#overlay-score')).toHaveText('240 pts');
        await expect(page.locator('#btn-start')).toHaveText('Try Again');
    });
});

test.describe('gates', () => {
    test.beforeEach(({ page }) => start(page));

    test('a loaf for the keeper opens one, for 500', async ({ page }) => {
        const r = await page.evaluate(() => {
            const g = addThing('gate', 240, distance + 80);
            throwLoaf();
            for (let i = 0; i < 90; i++) step(1 / 60);
            return [score, g.open, gatesPassed, lives, distance > 80];
        });
        expect(r).toEqual([500, true, 1, 3, true]);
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

    test('one reached in the safe moment after a mishap lets the boat by, unpaid', async ({ page }) => {
        const r = await page.evaluate(() => {
            boat.safe = 1;
            const g = addThing('gate', 240, distance + 10);
            step(1 / 60);
            return [score, lives, g.open, gatesPassed];
        });
        expect(r).toEqual([0, 3, true, 1]);
    });

    test('bread goes on through an open gate', async ({ page }) => {
        const r = await page.evaluate(() => {
            addThing('gate', 240, distance + 60).open = true;
            throwLoaf();
            for (let i = 0; i < 20; i++) step(1 / 60);
            return [score, loaf !== null];
        });
        expect(r).toEqual([0, true]);
    });
});

test.describe('pause', () => {
    test('P stops the river and goes on from exactly the same place', async ({ page }) => {
        await start(page, 3);
        const now = () => page.evaluate(() => JSON.stringify([state, level, score, distance, strength, boat, things]));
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
