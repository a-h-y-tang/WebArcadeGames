// Digging, moles, the bellows, falling rocks and lives.
const { test, expect } = require('@playwright/test');
const { open, stage, along, down } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

const where = (page) => page.evaluate(() => [player.r, player.c]);

test.describe('digging', () => {
    test('a step into earth leaves a tunnel behind it', async ({ page }) => {
        await stage(page);
        expect(await page.evaluate(() => { const before = isDug(1, 6); movePlayer('down'); return [before, isDug(1, 6), player.r]; })).toEqual([false, true, 1]);
    });

    test('nobody leaves the board, but they do turn to face the edge', async ({ page }) => {
        await stage(page, { at: [14, 12] });
        expect(await page.evaluate(() => [movePlayer('right'), player.dir, movePlayer('down'), player.dir, player.r, player.c]))
            .toEqual([false, 'right', false, 'down', 14, 12]);
    });

    test('a rock is in the way', async ({ page }) => {
        await stage(page, { at: [5, 5], rocks: [[5, 6]] });
        expect(await page.evaluate(() => [movePlayer('right'), player.c, player.dir])).toEqual([false, 5, 'right']);
    });

    test('a held direction digs at one pace, however fast the key repeats', async ({ page }) => {
        await stage(page);
        await page.keyboard.down('ArrowDown');
        for (let i = 0; i < 6; i++) await page.keyboard.down('ArrowDown'); // the keyboard's own repeats
        expect(await where(page)).toEqual([1, 6]);
        await page.evaluate(() => step(PLAYER_STEP_MS * 3 + 5));
        expect(await where(page)).toEqual([4, 6]);
        await page.keyboard.up('ArrowDown');
        await page.evaluate(() => step(500));
        expect(await where(page)).toEqual([4, 6]);
    });

    test('quick taps are not lost, and are no faster than holding', async ({ page }) => {
        await stage(page);
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('ArrowRight');
        expect(await where(page)).toEqual([1, 6]);
        await page.evaluate(() => step(PLAYER_STEP_MS + 5));
        expect(await where(page)).toEqual([1, 7]);
    });

    test('of two directions held, the later one counts', async ({ page }) => {
        await stage(page, { at: [5, 5] });
        await page.keyboard.down('ArrowUp');
        await page.keyboard.down('d');
        await page.evaluate(() => step(PLAYER_STEP_MS + 5));
        expect(await where(page)).toEqual([4, 6]);
        await page.keyboard.up('d');
        await page.evaluate(() => step(PLAYER_STEP_MS));
        expect(await where(page)).toEqual([3, 6]);
        await page.keyboard.up('ArrowUp');
    });
});

test.describe('the bellows', () => {
    test('four puffs float a mole away for 200', async ({ page }) => {
        await stage(page, { at: [5, 2], dir: 'right', dug: along(5, 2, 5), moles: [[5, 5], [14, 0]] });
        const r = await page.evaluate(() => {
            const out = [];
            for (let i = 0; i < 4; i++) { pump(); out.push(moles[0].puff); }
            return { out, left: moles.length, score };
        });
        expect(r).toEqual({ out: [1, 2, 3, 0], left: 1, score: 200 });
        await expect(page.locator('#moles')).toHaveText('1');
    });

    test('they reach three cells and no further', async ({ page }) => {
        await stage(page, { at: [5, 2], dir: 'right', dug: along(5, 2, 6), moles: [[5, 6]] });
        expect(await page.evaluate(() => [pump(), moles[0].puff])).toEqual([false, 0]);
    });

    test('a puff stays where it was blown, though the digger turns away', async ({ page }) => {
        await stage(page, { at: [5, 2], dir: 'right', dug: along(5, 2, 4) });
        expect(await page.evaluate(() => { pump(); movePlayer('up'); return [gust.r, gust.c, gust.dir, gust.cells.length]; })).toEqual([5, 2, 'right', 2]);
    });

    test('they do not blow through earth, or through a rock', async ({ page }) => {
        await stage(page, { at: [5, 2], dir: 'right', dug: [[5, 4]], moles: [[5, 4]] });
        expect(await page.evaluate(() => pump())).toBe(false);
        await stage(page, { at: [5, 2], dir: 'right', dug: along(5, 2, 4), moles: [[5, 4]], rocks: [[5, 3]] });
        expect(await page.evaluate(() => pump())).toBe(false);
    });

    test('of two moles in line the nearer is puffed, and of two in one cell the fuller', async ({ page }) => {
        await stage(page, { at: [5, 2], dir: 'right', dug: along(5, 2, 5), moles: [[5, 5], [5, 4], [5, 4]] });
        expect(await page.evaluate(() => { moles[2].puff = 2; pump(); return moles.map((m) => m.puff); })).toEqual([0, 0, 3]);
    });

    test('a puffed mole stays where it is, then slowly shrinks and comes on', async ({ page }) => {
        await stage(page, { at: [5, 2], dir: 'right', dug: along(5, 2, 5), moles: [[5, 5]] });
        const r = await page.evaluate(() => {
            pump(); pump();
            step(DEFLATE_MS - 50);
            const held = [moles[0].c, moles[0].puff];
            step(100);
            const less = moles[0].puff;
            step(DEFLATE_MS + ground.pace);
            return { held, less, puff: moles[0].puff, c: moles[0].c };
        });
        expect(r).toEqual({ held: [5, 2], less: 1, puff: 0, c: 4 });
    });

    test('holding the key goes on puffing at a steady pace, and letting go stops', async ({ page }) => {
        await stage(page, { at: [5, 2], dir: 'right', dug: along(5, 2, 4), moles: [[5, 4], [14, 0]] });
        await page.keyboard.down('Space');
        for (let i = 0; i < 5; i++) await page.keyboard.down('Space'); // the keyboard's own repeats
        expect(await page.evaluate(() => moles[0].puff)).toBe(1);
        expect(await page.evaluate(() => { step(PUMP_MS * 2 + 5); return moles[0].puff; })).toBe(3);
        await page.keyboard.up('Space');
        expect(await page.evaluate(() => { step(PUMP_MS + 5); return moles.length; })).toBe(2);
    });
});

test.describe('moles', () => {
    test('take the shortest tunnel to the digger, and cost a life when they arrive', async ({ page }) => {
        await stage(page, { at: [5, 2], dug: along(5, 2, 5), moles: [[5, 5]] });
        const r = await page.evaluate(() => {
            step(ground.pace);
            const { c } = moles[0];
            step(ground.pace * 2);
            return { c, lives, caught: caught > 0, caughtBy };
        });
        expect(r).toEqual({ c: 4, lives: 2, caught: true, caughtBy: 'mole' });
    });

    test('shut in, they wait, then push one cell through the earth', async ({ page }) => {
        await stage(page, { at: [5, 2], moles: [[5, 8]] });
        const r = await page.evaluate(() => {
            step(ground.patience - ground.pace);
            const waiting = moles[0].c;
            step(ground.pace * 2);
            return [waiting, moles[0].c, isDug(5, 7)];
        });
        expect(r).toEqual([8, 7, false]);
    });

    test('shut in behind a rock, they find the way round it', async ({ page }) => {
        await stage(page, { at: [5, 2], rocks: [[4, 4], [5, 4], [6, 4]], moles: [[5, 5]] });
        expect(await page.evaluate(() => { step(30000); return caughtBy; })).toBe('mole');
    });

    test('walking into one costs a life', async ({ page }) => {
        await stage(page, { at: [5, 2], dug: along(5, 2, 3), moles: [[5, 3]] });
        expect(await page.evaluate(() => { movePlayer('right'); return lives; })).toBe(2);
    });

    test('caught, nothing moves for a moment; then all go back, and tunnels stay', async ({ page }) => {
        await stage(page, { at: [5, 2], dug: along(5, 2, 5), moles: [[5, 4], [9, 9]] });
        const r = await page.evaluate(() => {
            step(ground.pace * 2);
            const during = [lives, player.r, movePlayer('left'), pump()];
            press('left');
            step(CAUGHT_MS + 10);
            return { during, player: [player.r, player.c], moles: moles.map((m) => [m.r, m.c, m.puff]), tunnel: isDug(5, 3), caught };
        });
        expect(r).toEqual({ during: [2, 5, false, false], player: [0, 6], moles: [[5, 4, 0], [9, 9, 0]], tunnel: true, caught: 0 });
    });

    test('the last life ends the game, on the same ground', async ({ page }) => {
        await stage(page, { at: [5, 2], dug: along(5, 2, 3), moles: [[5, 3]] });
        expect(await page.evaluate(() => { lives = 1; movePlayer('right'); step(CAUGHT_MS + 10); return [state, lives, won, level]; })).toEqual(['over', 0, false, 1]);
    });
});

test.describe('rocks', () => {
    test('stay put on earth', async ({ page }) => {
        await stage(page, { rocks: [[4, 3]] });
        expect(await page.evaluate(() => { step(1500); return rocks.map((k) => [k.r, k.c]); })).toEqual([[4, 3]]);
    });

    test('shake before they fall, so there is time to walk by underneath', async ({ page }) => {
        await stage(page, { at: [5, 1], rocks: [[4, 3]] });
        await page.keyboard.down('ArrowRight');
        const r = await page.evaluate(() => {
            step(PLAYER_STEP_MS + 5);
            const shaking = rocks[0].loose;
            step(1500);
            return { shaking, lives, rocks: rocks.length };
        });
        await page.keyboard.up('ArrowRight');
        expect(r).toEqual({ shaking: true, lives: 3, rocks: 0 });
    });

    test('fall down an open shaft and break at the bottom', async ({ page }) => {
        await stage(page, { dug: down(3, 5, 8), rocks: [[4, 3]] });
        const r = await page.evaluate(() => {
            step(ROCK_LOOSE_MS + ROCK_FALL_MS * 2 + 10);
            const mid = rocks[0].r;
            step(ROCK_FALL_MS * 4);
            return { mid, left: rocks.length, open: isDug(4, 3) };
        });
        expect(r).toEqual({ mid: 7, left: 0, open: true }); // the first cell as the shaking ends;
    });

    test('bowl over every mole below, even two in one cell, for 350 each', async ({ page }) => {
        await stage(page, { dug: down(3, 5, 8), rocks: [[4, 3]], moles: [[7, 3], [8, 3], [8, 3], [14, 12]] });
        const r = await page.evaluate(() => {
            for (const m of moles) m.puff = 1; // so that they keep still
            step(ROCK_LOOSE_MS); // still shaking: puffs must not run out
            for (const m of moles) { m.puff = 1; m.pumpedAt = clock; }
            step(ROCK_FALL_MS * 6);
            return [moles.length, score];
        });
        expect(r).toEqual([1, 1050]);
    });

    test('fall on the digger too', async ({ page }) => {
        await stage(page, { at: [5, 3], rocks: [[4, 3]] });
        expect(await page.evaluate(() => { step(ROCK_LOOSE_MS + ROCK_FALL_MS + 10); return [lives, caughtBy]; })).toEqual([2, 'rock']);
    });

    test('that takes the last mole and the digger at once finishes the ground', async ({ page }) => {
        await stage(page, { at: [6, 3], dug: down(3, 5, 6), rocks: [[4, 3]], moles: [[6, 3]] });
        expect(await page.evaluate(() => { moles[0].puff = 9; moles[0].pumpedAt = 1e9; step(ROCK_LOOSE_MS + ROCK_FALL_MS * 3); return [state, lives]; })).toEqual(['cleared', 3]);
    });

    test('one on top of another waits for the lower one', async ({ page }) => {
        await stage(page, { dug: down(3, 6, 7), rocks: [[4, 3], [5, 3]] });
        const r = await page.evaluate(() => {
            step(ROCK_LOOSE_MS + 20);
            const upper = rocks[0].r;
            step(3000);
            return [upper, rocks.length];
        });
        expect(r).toEqual([4, 0]);
    });
});

test.describe('grounds', () => {
    test('the last mole gone, the ground is finished and paid for', async ({ page }) => {
        await stage(page, { n: 3, at: [5, 2], dir: 'right', dug: along(5, 2, 3), moles: [[5, 3]] });
        expect(await page.evaluate(() => { for (let i = 0; i < 4; i++) pump(); return [state, score, reached]; })).toEqual(['cleared', 500, 4]);
    });

    test('a life comes with grounds 5 and 9, up to five', async ({ page }) => {
        expect(await page.evaluate(() => {
            const out = [];
            for (const [n, had] of [[4, 3], [8, 5], [5, 3]]) {
                startGame(n);
                lives = had;
                finishGround();
                nextGround();
                out.push([level, lives]);
            }
            return out;
        })).toEqual([[5, 4], [9, 5], [6, 3]]);
    });

    test('the twelfth finishes the house, and lives left are paid', async ({ page }) => {
        await stage(page, { n: 12, at: [5, 2], dir: 'right', dug: along(5, 2, 3), moles: [[5, 3]] });
        expect(await page.evaluate(() => { for (let i = 0; i < 4; i++) pump(); return [state, won, score]; })).toEqual(['over', true, 200 + 1200 + 1500]);
        await expect(page.locator('#overlay-title')).toHaveText('The house stands!');
    });
});
