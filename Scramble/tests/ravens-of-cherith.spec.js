// The rules: flying, the ravine, calls, pebbles, strength, mishaps and resting places.
const { test, expect } = require('@playwright/test');
const { open, start, advance } = require('./helpers');

test.beforeEach(({ page }) => open(page));

test.describe('the menu', () => {
    test('names the game, says how to begin, and shows a full bar', async ({ page }) => {
        await expect(page).toHaveTitle('Ravens of Cherith');
        await expect(page.locator('#overlay')).toHaveClass(/visible/);
        await expect(page.locator('#overlay-sub')).toContainText('1 Kings 17:4');
        await expect(page.locator('#overlay-help')).toHaveText('Press Space to start');
        for (const [id, text] of [['score', '0'], ['best', '0'], ['level', '1/12'], ['way', '0%'], ['lives', '3']]) {
            await expect(page.locator(`#${id}`)).toHaveText(text);
        }
        await expect(page.locator('#strength')).toHaveAttribute('aria-valuenow', '100');
        expect(await page.evaluate(() => state)).toBe('idle');
    });

    test('nothing moves, calls or drops before the start', async ({ page }) => {
        const r = await page.evaluate(() => {
            const before = [camX, raven.x];
            for (let i = 0; i < 30; i++) step(1 / 60);
            return [call(), dropPebble(), camX === before[0], raven.x === before[1]];
        });
        expect(r).toEqual([false, false, true, true]);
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
        const r = await page.evaluate(() => {
            startGame(2);
            const fresh = JSON.stringify([things, camX, raven]);
            Object.assign(things[0], { gone: true });
            score = 900; lives = 1; strength = 3; ledge = 2; camX = 700;
            startGame(2);
            return [score, lives, strength, ledge, JSON.stringify([things, camX, raven]) === fresh];
        });
        expect(r).toEqual([0, 3, 100, 0, true]);
    });
});

test.describe('flying', () => {
    test.beforeEach(({ page }) => start(page));

    test('the ravine goes by on its own and carries the raven along', async ({ page }) => {
        const r = await page.evaluate(() => {
            const from = [camX, raven.x, raven.y];
            for (let i = 0; i < 60; i++) step(1 / 60);
            return [camX - from[0], raven.x - from[1], raven.y - from[2], flight().speed];
        });
        expect(r[0]).toBeCloseTo(r[3], 3);
        expect(r[1]).toBeCloseTo(r[3], 3);
        expect(r[2]).toBe(0);
    });

    for (const [key, axis, way] of [['ArrowUp', 'y', -1], ['w', 'y', -1], ['ArrowDown', 'y', 1], ['s', 'y', 1],
        ['ArrowRight', 'x', 1], ['d', 'x', 1], ['ArrowLeft', 'x', -1], ['a', 'x', -1]]) {
        test(`${key} flies`, async ({ page }) => {
            const at = () => page.evaluate((a) => (a === 'x' ? raven.x - camX : raven.y), axis);
            const from = await at();
            await page.keyboard.down(key);
            await advance(page, 12);
            await page.keyboard.up(key);
            const to = await at();
            expect(Math.sign(to - from)).toBe(way);
            await advance(page, 5);
            expect(await at()).toBeCloseTo(to, 6);
        });
    }

    test('the raven stays between the back and the front of the view', async ({ page }) => {
        const r = await page.evaluate(() => {
            const out = [];
            for (const k of ['left', 'right']) {
                keys.left = keys.right = false;
                keys[k] = true;
                for (let i = 0; i < 180; i++) { strength = 100; step(1 / 60); }
                out.push(Math.round(raven.x - camX));
            }
            return [...out, RAVEN_MIN, RAVEN_MAX];
        });
        expect(r.slice(0, 2)).toEqual(r.slice(2));
    });

    test('it cannot leave by the top of the sky', async ({ page }) => {
        await page.evaluate(() => { keys.up = true; });
        await advance(page, 120);
        expect(await page.evaluate(() => [raven.y, state])).toEqual([0, 'playing']);
    });

    test('a long gap between frames counts as a short one, and frame rate makes no difference', async ({ page }) => {
        const r = await page.evaluate(() => {
            const x = camX;
            step(10);
            const jump = camX - x;
            const run = (n) => { startGame(1); keys.up = true; for (let i = 0; i < n; i++) step(0.5 / n); keys.up = false; return raven.y; };
            return [jump, run(10), run(72)];
        });
        expect(r[0]).toBeLessThan(10);
        expect(r[1]).toBeCloseTo(r[2], 3);
    });
});

test.describe('calling and dropping', () => {
    test.beforeEach(({ page }) => start(page));

    test('Space calls, and the call flies ahead until it is out of hearing', async ({ page }) => {
        await page.keyboard.press('Space');
        const x = await page.evaluate(() => calls[0].x);
        await advance(page, 5);
        expect(await page.evaluate(() => calls[0].x)).toBeGreaterThan(x + 20);
        await advance(page, 120);
        expect(await page.evaluate(() => calls.length)).toBe(0);
    });

    test('holding Space goes on calling, with a rest between and four in the air at most', async ({ page }) => {
        const most = await page.evaluate(() => {
            keys.call = true;
            const seen = [];
            for (let i = 0; i < 90; i++) { step(1 / 60); seen.push(calls.length); }
            return [seen[2], Math.max(...seen)];
        });
        expect(most).toEqual([1, 4]);
    });

    for (const key of ['b', 'x', 'B']) {
        test(`${key} drops a pebble, which falls in a curve`, async ({ page }) => {
            await page.keyboard.press(key);
            const track = await page.evaluate(() => {
                const p = pebbles[0];
                const out = [];
                for (let i = 0; i < 3; i++) { for (let k = 0; k < 6; k++) step(1 / 60); out.push([p.x, p.y]); }
                return out;
            });
            expect(track[1][0]).toBeGreaterThan(track[0][0]);
            expect(track[2][1] - track[1][1]).toBeGreaterThan(track[1][1] - track[0][1]);
            await advance(page, 90);
            expect(await page.evaluate(() => pebbles.length)).toBe(0);
        });
    }

    test('three pebbles in the air at most', async ({ page }) => {
        const most = await page.evaluate(() => {
            raven.y = 5;
            keys.drop = true;
            let m = 0;
            for (let i = 0; i < 90; i++) { step(1 / 60); m = Math.max(m, pebbles.length); }
            return m;
        });
        expect(most).toBe(3);
    });

    test('rock stops a call', async ({ page }) => {
        await page.evaluate(() => { call(); ravine.floor.fill(390, 12); raven.x = 100; });
        await advance(page, 20);
        expect(await page.evaluate(() => calls.length)).toBe(0);
    });

    for (const [type, points] of [['fig', 80], ['partridge', 50], ['hawk', 100]]) {
        test(`calling at a ${type} is worth ${points}`, async ({ page }) => {
            const r = await page.evaluate((t) => {
                strength = 50;
                const o = addThing(t, raven.x + 90, raven.y);
                call();
                for (let i = 0; i < 20; i++) step(1 / 60);
                return [score, o.gone, calls.length, strength < 50, state];
            }, type);
            expect(r).toEqual([points, true, 0, true, 'playing']);
            await expect(page.locator('#score')).toHaveText(String(points));
        });
    }

    test('one call reaches only the first thing in its way', async ({ page }) => {
        const r = await page.evaluate(() => {
            // The further one is first in the list, and both can be reached in one step.
            const far = addThing('partridge', raven.x + 44, raven.y);
            const near = addThing('partridge', raven.x + 36, raven.y);
            calls.push({ x: raven.x + 30, y: raven.y + 7 });
            keys.left = true;
            step(1 / 60);
            return [score, near.gone, far.gone];
        });
        expect(r).toEqual([50, true, false]);
    });

    test('a call goes no further than CALL_REACH, however wide the screen', async ({ page }) => {
        const r = await page.evaluate(() => {
            const o = addThing('partridge', camX + CALL_REACH + 40, raven.y);
            call();
            for (let i = 0; i < 10; i++) step(1 / 60);
            calls[0].x = camX + CALL_REACH + 1;
            step(1 / 60);
            return [calls.length, o.gone];
        });
        expect(r).toEqual([0, false]);
    });
});

test.describe('strength', () => {
    test.beforeEach(({ page }) => start(page));

    test('runs down in the air, and the bar shows it', async ({ page }) => {
        await advance(page, 300);
        const [left, burn] = await page.evaluate(() => [strength, flight().burn]);
        expect(left).toBeCloseTo(100 - 5 * burn, 3);
        await expect(page.locator('#strength')).toHaveAttribute('aria-valuenow', String(Math.round(left)));
        await page.evaluate(() => { strength = 20; step(1 / 60); });
        await expect(page.locator('#strength')).toHaveClass(/low/);
    });

    test('a pebble on a fig tree gives 22 back, and 80 points', async ({ page }) => {
        const r = await page.evaluate(() => {
            strength = 50;
            const o = addThing('fig', raven.x + 20);
            raven.y = o.y - RAVEN_H - 20;
            dropPebble();
            const burnt = 20 * flight().burn / 60;
            for (let i = 0; i < 20; i++) step(1 / 60);
            return [score, o.gone, Math.round((strength + burnt) * 100) / 100];
        });
        expect(r).toEqual([80, true, 72]);
    });

    test('never past full', async ({ page }) => {
        const r = await page.evaluate(() => {
            strength = 95;
            const o = addThing('fig', raven.x + 20);
            pebbles.push({ x: o.x + 5, y: o.y, vx: 0, vy: 0 });
            step(1 / 60);
            return [o.gone, strength];
        });
        expect(r).toEqual([true, 100]);
    });

    test('a pebble on a bird moves it on, but is no meal', async ({ page }) => {
        const r = await page.evaluate(() => {
            strength = 50;
            const o = addThing('partridge', raven.x + 300);
            pebbles.push({ x: o.x + 5, y: o.y, vx: 0, vy: 0 });
            step(1 / 60);
            return [o.gone, score, strength < 50];
        });
        expect(r).toEqual([true, 50, true]);
    });

    test('with none left the raven must stop', async ({ page }) => {
        await page.evaluate(() => { strength = 0.01; step(1 / 60); });
        expect(await page.evaluate(() => [state, lives, strength])).toEqual(['down', 2, 0]);
    });
});

test.describe('birds', () => {
    test.beforeEach(({ page }) => start(page));

    test('a partridge sits until the raven is near, then flies straight up', async ({ page }) => {
        const r = await page.evaluate(() => {
            const o = addThing('partridge', raven.x + TRIGGER + 60);
            const [x, y] = [o.x, o.y];
            step(1 / 60);
            const sat = o.y === y && !o.up;
            for (let i = 0; i < 90; i++) step(1 / 60);
            return [sat, o.up, o.y < y - 30, o.x === x];
        });
        expect(r).toEqual([true, true, true, true]);
    });

    test('a hawk glides back towards the raven, never through the rock', async ({ page }) => {
        const r = await page.evaluate(() => {
            ravine.floor.fill(180);
            ravine.roof.fill(120);
            raven.safe = 1e9;
            const o = addThing('hawk', raven.x + 400, 170);
            const from = o.x;
            let ok = true;
            for (let i = 0; i < 240; i++) {
                step(1 / 60);
                ok = ok && o.y >= 120 && o.y + o.h <= VIEW_H - 180;
            }
            return [ok, o.x < from - 100];
        });
        expect(r).toEqual([true, true]);
    });

    test('birds far down the ravine wait their turn', async ({ page }) => {
        const r = await page.evaluate(() => {
            const o = addThing('hawk', raven.x + 2000, 100);
            const x = o.x;
            for (let i = 0; i < 60; i++) step(1 / 60);
            return o.x === x;
        });
        expect(r).toBe(true);
    });
});

test.describe('mishaps', () => {
    test.beforeEach(({ page }) => start(page));

    for (const type of ['fig', 'partridge', 'hawk']) {
        test(`flying into a ${type} costs a raven and pays nothing`, async ({ page }) => {
            const r = await page.evaluate((t) => {
                addThing(t, raven.x + 5, raven.y);
                step(1 / 60);
                return [state, lives, score];
            }, type);
            expect(r).toEqual(['down', 2, 0]);
        });
    }

    test('so do the floor and the roof', async ({ page }) => {
        const r = await page.evaluate(() => {
            const out = [];
            raven.y = VIEW_H - 70 - RAVEN_H + 2;
            step(1 / 60);
            out.push(state);
            startGame(1);
            things.length = 0;
            ravine.roof.fill(100);
            raven.y = 95;
            step(1 / 60);
            out.push(state);
            return out;
        });
        expect(r).toEqual(['down', 'down']);
    });

    test('a point of rock between the wing tips is felt', async ({ page }) => {
        const r = await page.evaluate(() => {
            ravine.floor[10] = 200; // a spike at x = 200
            return [hitsRock(186, VIEW_H - 195, 30, 14), hitsRock(186, VIEW_H - 220, 30, 14), hitsRock(240, VIEW_H - 195, 30, 14)];
        });
        expect(r).toEqual([true, false, false]);
    });

    test('another raven sets out from the last resting place, full and safe for a moment', async ({ page }) => {
        const r = await page.evaluate(() => {
            raven.x = LEDGE_W + 200;
            camX = raven.x - 100;
            step(1 / 60);
            const bird = addThing('partridge', raven.x + 100);
            for (let i = 0; i < 30; i++) step(1 / 60);
            strength = 10;
            call();
            dropPebble();
            fall();
            const down = [state, calls.length, pebbles.length];
            for (let i = 0; i < 80; i++) step(1 / 60);
            const waits = Math.abs(bird.y + bird.h - floorAt(bird.x + bird.w / 2)) < 0.01;
            return [down, state, ledge, raven.x > LEDGE_W && raven.x < LEDGE_W + 60, strength > 95, raven.safe > 0, waits];
        });
        expect(r).toEqual([['down', 0, 0], 'playing', 1, true, true, true, true]);
    });

    test('while safe the raven keeps clear of the rock by itself', async ({ page }) => {
        const r = await page.evaluate(() => {
            ravine.floor.fill(150);
            raven.safe = 1;
            raven.y = 200;
            keys.down = true;
            for (let i = 0; i < 40; i++) step(1 / 60);
            return [state, hitsRock(raven.x, raven.y, RAVEN_W, RAVEN_H)];
        });
        expect(r).toEqual(['playing', false]);
    });

    test('birds and trees do no harm while safe, but only for a moment', async ({ page }) => {
        const r = await page.evaluate(() => {
            raven.safe = 0.2;
            const o = addThing('fig', raven.x, raven.y);
            const out = [];
            for (let i = 0; i < 30; i++) { o.x = raven.x; step(1 / 60); if (i === 6 || i === 29) out.push(state); }
            return out;
        });
        expect(r).toEqual(['playing', 'down']);
    });

    test('what was moved on stays moved on', async ({ page }) => {
        const r = await page.evaluate(() => {
            const o = addThing('fig', raven.x + 300);
            pebbles.push({ x: o.x + 5, y: o.y, vx: 0, vy: 0 });
            step(1 / 60);
            fall();
            for (let i = 0; i < 90; i++) step(1 / 60);
            return [state, o.gone];
        });
        expect(r).toEqual(['playing', true]);
    });

    test('the last raven ends the game', async ({ page }) => {
        await page.evaluate(() => { lives = 1; score = 240; fall(); });
        await advance(page, 90);
        expect(await page.evaluate(() => [state, lives])).toEqual(['over', 0]);
        await expect(page.locator('#overlay-title')).toHaveText('Game Over');
        await expect(page.locator('#overlay-score')).toHaveText('240 pts');
        await expect(page.locator('#btn-start')).toHaveText('Try Again');
    });
});

test.describe('pause', () => {
    test('P stops the flight and goes on from exactly the same place', async ({ page }) => {
        await start(page, 3);
        const now = () => page.evaluate(() => JSON.stringify([state, level, score, camX, strength, raven, things]));
        await advance(page, 20);
        const before = await now();
        await page.keyboard.press('p');
        await expect(page.locator('#overlay-title')).toHaveText('Paused');
        await advance(page, 10);
        await page.keyboard.press('p');
        expect(await now()).toBe(before);
    });

    test('works between ravens too', async ({ page }) => {
        await start(page);
        await page.evaluate(() => fall());
        await page.keyboard.press('p');
        await advance(page, 120);
        expect(await page.evaluate(() => [state, lives])).toEqual(['paused', 2]);
        await page.keyboard.press('p');
        expect(await page.evaluate(() => state)).toBe('down');
        await advance(page, 80);
        expect(await page.evaluate(() => state)).toBe('playing');
    });

    test('does nothing once the game is over', async ({ page }) => {
        await start(page);
        await page.evaluate(() => endGame());
        await page.locator('#btn-start').focus();
        await page.keyboard.press('p');
        expect(await page.evaluate(() => state)).toBe('over');
    });
});

test('every screen draws without an error, and the board is not blank', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const colours = await page.evaluate(() => {
        const out = [];
        for (let n = 1; n <= 12; n++) {
            startGame(n);
            call();
            dropPebble();
            for (let i = 0; i < 40; i++) step(1 / 60);
            draw();
            camX = finishX() - 300; // Elijah by the brook
            draw();
            fall();
            step(1 / 60);
            draw();
            const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
            const seen = new Set();
            for (let i = 0; i < data.length; i += 4004) seen.add(`${data[i]},${data[i + 1]},${data[i + 2]}`);
            out.push(seen.size);
        }
        return out;
    });
    expect(Math.min(...colours)).toBeGreaterThan(8);
    expect(errors).toEqual([]);
});
