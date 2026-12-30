const { test, expect } = require('@playwright/test');
const { open, startCalm, hitMark } = require('./helpers');

test.describe('The rules', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('a new game: first trial, no score, three marks a side, your shot', async ({ page }) => {
        expect(await page.evaluate(() => {
            startGame(1);
            return [state, level, score, turn, marks.you.length, marks.rival.length, stone];
        })).toEqual(['running', 1, 0, 'you', 3, 3, null]);
    });

    test('aim moves by one and stays within its limits', async ({ page }) => {
        expect(await page.evaluate(() => {
            startGame(1);
            setAim(45, 55);
            aim(1, 0); aim(0, -1);
            const near = [angle, power];
            aim(500, 500);
            const top = [angle, power];
            aim(-500, -500);
            return [near, top, [angle, power]];
        })).toEqual([[46, 54], [80, 100], [15, 20]]);
    });

    test('a stone rises, curves and comes down', async ({ page }) => {
        await startCalm(page);
        const r = await page.evaluate(() => {
            shoot();
            const from = { ...stone };
            step(200);
            const up = { ...stone };
            while (stone) step(20);
            return { from, up, landed: trail[trail.length - 1] };
        });
        expect(r.up.x).toBeGreaterThan(r.from.x);
        expect(r.up.h).toBeGreaterThan(r.from.h);
        expect(r.landed.h).toBeLessThan(r.up.h);
    });

    test('the same shot lands in the same place whatever the size of the steps', async ({ page }) => {
        const land = (ms) => page.evaluate((dt) => {
            startGame(1); wind = 0; setAim(50, 40); shoot();
            while (stone) step(dt);
            return trail[trail.length - 1].x;
        }, ms);
        expect(await land(4)).toBeCloseTo(await land(50), 5);
        expect(await land(17)).toBeCloseTo(await land(4), 5);
    });

    test('wind carries the stone', async ({ page }) => {
        const land = (w) => page.evaluate((n) => {
            startGame(1); wind = n; setAim(45, 45); shoot();
            while (stone) step(20);
            return trail[trail.length - 1].x;
        }, w);
        const [against, calm, along] = [await land(-5), await land(0), await land(5)];
        expect(against).toBeLessThan(calm);
        expect(along).toBeGreaterThan(calm);
    });

    test('a hit takes the mark down and scores; then it is the rival’s turn', async ({ page }) => {
        await startCalm(page, 1);
        await hitMark(page, 1);
        expect(await page.evaluate(() => [score, marks.rival.map((m) => m.standing)])).toEqual([50, [true, false, true]]);
        expect(await page.evaluate(() => { step(REST_MS); return [turn, state]; })).toEqual(['rival', 'running']);
    });

    test('a miss scores nothing and passes the turn', async ({ page }) => {
        await startCalm(page, 1);
        expect(await page.evaluate(() => {
            setAim(80, 20); shoot();
            while (stone) step(20);
            step(REST_MS);
            return [score, turn, marks.rival.every((m) => m.standing)];
        })).toEqual([0, 'rival', true]);
    });

    test('nothing can be shot or aimed out of turn, or with a stone in the air', async ({ page }) => {
        await startCalm(page, 1);
        expect(await page.evaluate(() => {
            shoot(); step(100);
            const before = [angle, stone.x, stones];
            shoot(); aim(5, 5);
            const flying = [angle, stone.x, stones];
            while (stone) step(20);
            step(REST_MS);
            shoot(); aim(5, 5);
            return [JSON.stringify(before) === JSON.stringify(flying), stone, stones, angle === before[0]];
        })).toEqual([true, null, 1, true]);
    });

    test('the rival thinks, shoots, and a true shot takes one of your marks', async ({ page }) => {
        await startCalm(page, 1);
        expect(await page.evaluate(() => {
            Math.random = () => 0.5; // no error
            turn = 'rival'; think = THINK_MS;
            step(THINK_MS / 2);
            const waiting = stone;
            step(THINK_MS / 2);
            const shot = stone.owner;
            while (stone) step(20);
            step(REST_MS);
            return [waiting, shot, marks.you.filter((m) => m.standing).length, turn, state];
        })).toEqual([null, 'rival', 2, 'you', 'running']);
    });

    test('the rival allows for the wind', async ({ page }) => {
        for (const w of [-9, 9]) {
            expect(await page.evaluate((n) => {
                Math.random = () => 0.5;
                startGame(1); wind = n; turn = 'rival'; think = 1;
                step(1);
                while (stone) step(20);
                return marks.you.filter((m) => m.standing).length;
            }, w), `wind ${w}`).toBe(2);
        }
    });

    test('a hill or a wall stops a stone', async ({ page }) => {
        await startCalm(page, 5);
        const end = await page.evaluate(() => {
            setAim(20, 70); shoot();
            while (stone) step(20);
            return trail[trail.length - 1];
        });
        expect(end.x).toBeGreaterThan(200);
        expect(end.x).toBeLessThan(260);
        expect(end.h).toBeGreaterThan(10);
    });

    test('the third mark wins the trial, with its bonuses', async ({ page }) => {
        await startCalm(page, 2);
        expect(await page.evaluate(() => {
            marks.rival[0].standing = marks.rival[2].standing = false;
            marks.you[0].standing = false;
            return stones;
        })).toBe(0);
        await hitMark(page, 1);
        const r = await page.evaluate(() => { const early = state; step(REST_MS); return { early, state, score, reached }; });
        // on trial 2: a mark 100, the trial 200, two marks still up 200, nine stones not needed 180
        expect(r).toEqual({ early: 'running', state: 'cleared', score: 680, reached: 3 });
    });

    test('your last mark down ends the game', async ({ page }) => {
        await startCalm(page, 1);
        expect(await page.evaluate(() => {
            Math.random = () => 0.5;
            marks.you[1].standing = marks.you[2].standing = false;
            turn = 'rival'; think = 1;
            step(1);
            while (stone) step(20);
            step(REST_MS);
            return [state, won];
        })).toEqual(['over', false]);
    });

    test('winning the last trial finishes the game', async ({ page }) => {
        await startCalm(page, 12);
        await page.evaluate(() => { marks.rival[0].standing = marks.rival[1].standing = false; });
        await hitMark(page, 2);
        expect(await page.evaluate(() => { step(REST_MS); return [state, won]; })).toEqual(['over', true]);
        await expect(page.locator('#overlay-title')).toHaveText('Every trial won!');
    });

    test('the score carries on to the next trial, with fresh marks', async ({ page }) => {
        await startCalm(page, 1);
        await page.evaluate(() => { marks.rival[0].standing = marks.rival[1].standing = false; });
        await hitMark(page, 2);
        expect(await page.evaluate(() => {
            step(REST_MS);
            const had = score;
            nextTrial();
            return [level, score === had && score > 0, stones, marks.rival.concat(marks.you).every((m) => m.standing), state, turn];
        })).toEqual([2, true, 0, true, 'running', 'you']);
    });

    test('while paused nothing moves', async ({ page }) => {
        await startCalm(page, 1);
        expect(await page.evaluate(() => {
            shoot(); step(100);
            pauseGame();
            const x = stone.x;
            step(500);
            const still = stone.x === x;
            resumeGame(); step(50);
            return [still, stone.x > x];
        })).toEqual([true, true]);
    });
});
