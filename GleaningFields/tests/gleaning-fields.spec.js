// The rules of the chase: moving, gathering, foxes, lamps, lives. These come from
// the first version of the game; fields.spec.js holds everything added since.
const { test, expect } = require('@playwright/test');
const { open, start, SETTLE } = require('./helpers');

const st = (page) => page.evaluate(() => state);

/** Puts Ruth on a tile, facing and wanting to go this way, with no foxes about. */
const place = (page, col, row, dx, dy) => page.evaluate(([c, r, x, y]) => {
    foxes.length = 0;
    Object.assign(ruth, { col: c, row: r, t: 0, dir: [x, y], want: [x, y] });
}, [col, row, dx, dy]);

/** Puts the first fox on Ruth, alone. */
const meet = (page, props = {}) => page.evaluate((p) => {
    foxes.length = 1;
    Object.assign(foxes[0], { col: ruth.col, row: ruth.row, t: 0, mode: 'roam', afraid: false }, p);
    step(1 / 120);
    return { score, lives, state, mode: foxes[0].mode, hold };
}, props);

test.beforeEach(({ page }) => open(page));

test.describe('before the start', () => {
    test('title, menu and figures', async ({ page }) => {
        await expect(page).toHaveTitle('Gleaning Fields');
        await expect(page.locator('#overlay')).toHaveClass(/visible/);
        await expect(page.locator('#overlay-help')).toContainText('Press');
        await expect(page.locator('#score')).toHaveText('0');
        await expect(page.locator('#best')).toHaveText('0');
        await expect(page.locator('#lives')).toHaveText('3');
        await expect(page.locator('#field')).toHaveText('1/12');
        expect(await st(page)).toBe('idle');
    });

    for (const key of ['Space', 'Enter', 'ArrowLeft', 'd']) {
        test(`${key} starts`, async ({ page }) => {
            await page.keyboard.press(key);
            expect(await st(page)).toBe('running');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });
    }

    test('the button starts, and Ruth is at her place', async ({ page }) => {
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, ruth.col, ruth.row])).toEqual(['running', 9, 17]);
    });

    test('nobody moves for a moment, but she can be pointed', async ({ page }) => {
        await page.evaluate(() => startGame(0, 7));
        await page.keyboard.press('ArrowRight');
        const r = await page.evaluate(() => { step(0.5); return [ruth.col, ruth.t, ruth.want, hold > 0]; });
        expect(r).toEqual([9, 0, [1, 0], true]);
    });
});

test.describe('walking', () => {
    test.beforeEach(({ page }) => start(page));

    test('she walks the way she faces, at her own speed', async ({ page }) => {
        await place(page, 9, 17, -1, 0);
        const x = await page.evaluate(() => { for (let i = 0; i < 60; i++) step(1 / 120); return ruth.col - ruth.t; });
        expect(x).toBeCloseTo(9 - (await page.evaluate(() => RUTH_SPEED)) / 2, 4);
    });

    test('the frame rate makes no difference', async ({ page }) => {
        const run = (fps) => page.evaluate((n) => {
            foxes.length = 0;
            Object.assign(ruth, { col: 9, row: 17, t: 0, dir: [-1, 0], want: [-1, 0] });
            for (let i = 0; i < n; i++) step(1 / n);
            return ruth.col - ruth.t;
        }, fps);
        expect(await run(20)).toBeCloseTo(await run(144), 4);
    });

    test('a hedge stops her', async ({ page }) => {
        await place(page, 9, 17, 0, -1);
        expect(await page.evaluate(() => { step(0.2); return [ruth.col, ruth.row, ruth.t]; })).toEqual([9, 17, 0]);
    });

    test('she turns at the next opening', async ({ page }) => {
        await place(page, 3, 4, 1, 0);
        await page.keyboard.press('ArrowDown');
        expect(await page.evaluate(() => { step(0.25); return [ruth.col, ruth.row, ruth.dir]; })).toEqual([4, 4, [0, 1]]);
    });

    test('she can turn back between two tiles', async ({ page }) => {
        await place(page, 9, 17, -1, 0);
        const [before, after] = await page.evaluate(() => {
            step(0.05);
            const x = position(ruth).x;
            setDirection(1, 0);
            return [x, position(ruth).x];
        });
        expect(after).toBeCloseTo(before, 6);
        expect(await page.evaluate(() => { step(0.02); return position(ruth).x; })).toBeGreaterThan(before);
    });
});

test.describe('gathering', () => {
    test.beforeEach(({ page }) => start(page));

    test('a grain is 10 points, and is gone', async ({ page }) => {
        await place(page, 9, 17, -1, 0);
        const r = await page.evaluate(() => { const n = grainLeft; step(0.2); return [score, n - grainLeft, grain[17][8]]; });
        expect(r).toEqual([10, 1, 0]);
        await expect(page.locator('#score')).toHaveText('10');
    });

    test('a lamp is 50 points and frightens the foxes, who turn round', async ({ page }) => {
        const r = await page.evaluate(() => {
            foxes.length = 1;
            Object.assign(foxes[0], { col: 9, row: 4, t: 0.5, dir: [1, 0], mode: 'roam' });
            Object.assign(ruth, { col: 1, row: 4, t: 0.99, dir: [0, -1], want: [0, -1] });
            step(1 / 120);
            return { score, lampTime, fox: foxes[0].dir, afraid: foxes[0].afraid };
        });
        expect(r.score).toBe(50);
        expect(r.lampTime).toBeGreaterThan(5);
        expect(r.afraid).toBe(true);
        expect(r.fox).toEqual([-1, 0]);
    });

    test('the last grain clears the field, and the next one is full', async ({ page }) => {
        await page.evaluate(() => {
            for (const row of grain) row.fill(0);
            grain[17][8] = 1;
            grainLeft = 1;
        });
        await place(page, 9, 17, -1, 0);
        await page.evaluate(() => step(0.2));
        expect(await st(page)).toBe('cleared');
        await expect(page.locator('#overlay')).toHaveClass(/visible/);
        await page.waitForTimeout(SETTLE);
        await page.keyboard.press('Space');
        const r = await page.evaluate(() => [state, field, score, grainLeft > 100]);
        expect(r).toEqual(['running', 1, 10, true]);
    });
});

test.describe('foxes', () => {
    test.beforeEach(({ page }) => start(page));

    test('they come out of the den one after another', async ({ page }) => {
        const out = await page.evaluate(() => {
            const seen = [];
            ruth.want = [0, -1];
            ruth.dir = [0, -1];
            for (let i = 0; i < 9; i++) {
                seen.push(foxes.filter((f) => f.mode === 'roam').length);
                for (let k = 0; k < 60 && !caught; k++) step(1 / 60);
            }
            return seen;
        });
        expect(out[0]).toBe(0);
        expect(Math.max(...out)).toBeGreaterThan(1);
        out.forEach((n, i) => { if (i) expect(n - out[i - 1]).toBeLessThanOrEqual(1); });
    });

    test('a fox costs a life, and all go back to their places', async ({ page }) => {
        const r = await meet(page);
        expect(r.lives).toBe(2);
        expect(r.hold).toBeGreaterThan(0);
        const after = await page.evaluate(() => {
            const n = grainLeft;
            step(2);
            return [state, ruth.col, ruth.row, foxes.every((f) => f.mode === 'den'), grainLeft === n, lives];
        });
        expect(after).toEqual(['running', 9, 17, true, true, 2]);
    });

    test('a frightened fox runs home for 200, then 400', async ({ page }) => {
        await page.evaluate(() => { lampTime = 5; });
        expect(await meet(page, { afraid: true })).toMatchObject({ score: 200, lives: 3, mode: 'home' });
        expect(await meet(page, { afraid: true })).toMatchObject({ score: 600, lives: 3, mode: 'home' });
    });

    test('a fox running home does no harm, and comes out again unafraid', async ({ page }) => {
        await page.evaluate(() => { lampTime = 5; });
        expect(await meet(page, { mode: 'home' })).toMatchObject({ lives: 3, score: 0 });
        const f = await page.evaluate(() => {
            foxes[0].afraid = true;
            sendHome(foxes[0]);
            for (let i = 0; i < 600 && foxes[0].mode !== 'den'; i++) moveFox(foxes[0], 1 / 60);
            return [foxes[0].mode, foxes[0].afraid, foxes[0].col, foxes[0].row, den.col, den.row];
        });
        expect(f.slice(0, 2)).toEqual(['den', false]);
        expect(f.slice(2, 4)).toEqual(f.slice(4, 6));
    });

    test('they are brave again when the lamp burns out', async ({ page }) => {
        const r = await page.evaluate(() => {
            foxes.length = 1;
            Object.assign(foxes[0], { mode: 'roam', col: 1, row: 1, dir: [1, 0], afraid: true });
            lampTime = 0.05;
            step(0.1);
            return [lampTime, foxes[0].afraid];
        });
        expect(r).toEqual([0, false]);
    });

    test('the last life ends the game', async ({ page }) => {
        await page.evaluate(() => { lives = 1; });
        await meet(page);
        await page.evaluate(() => step(2));
        expect(await st(page)).toBe('over');
        await expect(page.locator('#overlay-title')).toHaveText('Game Over');
        await expect(page.locator('#overlay-score')).toContainText('pts');
        await expect(page.locator('#btn-start')).toHaveText('Play Again');
    });

    test('playing again starts afresh in the same field', async ({ page }) => {
        await page.evaluate(() => { startGame(4, 7); score = 990; lives = 1; endGame(); });
        await page.waitForTimeout(SETTLE);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [score, lives, field])).toEqual([0, 3, 4]);
    });
});

test.describe('pausing', () => {
    test.beforeEach(({ page }) => start(page));

    test('P pauses, nothing moves, and P goes on', async ({ page }) => {
        await page.keyboard.press('p');
        await expect(page.locator('#overlay-title')).toHaveText('Paused');
        expect(await page.evaluate(() => {
            const all = () => JSON.stringify([ruth, foxes]);
            const was = all();
            step(0.5);
            return [state, all() === was];
        })).toEqual(['paused', true]);
        await page.keyboard.press('p');
        expect(await st(page)).toBe('running');
        await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
    });

    test('leaving the window pauses', async ({ page }) => {
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await st(page)).toBe('paused');
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', ctrlKey: true, bubbles: true })));
        expect(await st(page)).toBe('running');
    });
});
