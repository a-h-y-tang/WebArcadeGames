// The rules of play: clays, throws, misses, points, sparrows and wind.
const { test, expect } = require('@playwright/test');
const { open, start } = require('./helpers');

test.beforeEach(async ({ page }) => {
    await open(page);
    await start(page);
});

// Puts one clay in the air, still unless told otherwise. Defined in the page.
test.beforeEach(async ({ page }) => {
    await page.evaluate(() => {
        window.hang = (kind = 'plate', x = 350, y = 200, vx = 0, vy = 0) => {
            const c = { kind, x, y, vx, vy, hits: CLAYS[kind].hits, turn: 0, spin: 0 };
            clays.push(c);
            return c;
        };
    });
});

test.describe('clays', () => {
    test('go up from a bottom corner towards the middle', async ({ page }) => {
        const all = await page.evaluate(() => {
            for (let i = 0; i < 40; i++) launch('plate');
            return clays.map(({ x, y, vx, vy }) => ({ x, y, vx, vy }));
        });
        for (const c of all) {
            expect(c.vy).toBeLessThan(0);
            expect(c.x < 350 ? c.vx > 0 : c.vx < 0).toBe(true);
            expect(c.y).toBeGreaterThan(480);
        }
        expect(new Set(all.map((c) => c.x)).size).toBe(2);
    });

    test('fall back under gravity', async ({ page }) => {
        const [v0, v1] = await page.evaluate(() => { const c = hang('plate', 350, 250, 0, -200); step(0.1); const a = c.vy; step(0.1); return [a, c.vy]; });
        expect(v0).toBeGreaterThan(-200);
        expect(v1).toBeGreaterThan(v0);
    });

    test('never leave by the top or the sides in still air, at any range', async ({ page }) => {
        const bad = await page.evaluate(() => {
            let n = 0;
            for (let r = 1; r <= RANGES.length; r++) {
                startGame(r); nextLaunch = 1e9; wind = 0;
                for (const kind of Object.keys(CLAYS)) for (let i = 0; i < 30; i++) launch(kind);
                const all = [...clays];
                misses = -1e6;
                for (let i = 0; i < 240; i++) {
                    step(1 / 60);
                    n += all.filter((c) => c.y < 0 || c.x < 0 || c.x > WIDTH).length;
                }
            }
            return n;
        });
        expect(bad).toBe(0);
    });

    test('a long frame lands in the same place as many short ones', async ({ page }) => {
        const d = await page.evaluate(() => {
            const a = hang('plate', 200, 400, 150, -300);
            step(0.5);
            const one = [a.x, a.y];
            clays = [];
            const b = hang('plate', 200, 400, 150, -300);
            for (let i = 0; i < 30; i++) step(0.5 / 30);
            return Math.hypot(b.x - one[0], b.y - one[1]);
        });
        expect(d).toBeLessThan(3);
    });

    test('wind carries them sideways', async ({ page }) => {
        const x = await page.evaluate(() => { wind = 40; const c = hang('plate', 350, 200, 0, -200); step(0.5); return c.x; });
        expect(x).toBeGreaterThan(352);
    });
});

test.describe('throwing', () => {
    test('a throw on a clay breaks it, scores, and leaves shards', async ({ page }) => {
        const r = await page.evaluate(() => { hang(); const hit = fireAt(365, 200); return [hit, clays.length, score, streak, shards.length > 0]; });
        expect(r).toEqual([true, 0, 10, 1, true]);
        await expect(page.locator('#score')).toHaveText('10');
    });

    test('a near miss just outside the edge still counts, further does not', async ({ page }) => {
        const r = await page.evaluate(() => {
            const reach = CLAYS.plate.r + HIT_SLOP;
            hang();
            const far = fireAt(350 + reach + 1, 200);
            const near = fireAt(350 + reach - 1, 200);
            return [far, near];
        });
        expect(r).toEqual([false, true]);
    });

    test('dead centre is a hair\'s breadth, and pays double', async ({ page }) => {
        const r = await page.evaluate(() => { hang(); fireAt(352, 201); return score; });
        expect(r).toBe(20);
    });

    test('one throw breaks one clay: the nearest', async ({ page }) => {
        const r = await page.evaluate(() => { hang('plate', 350); hang('plate', 370); fireAt(364, 200); return clays.map((c) => c.x); });
        expect(r).toEqual([350]);
    });

    test('an empty throw costs no points and no miss, only the streak', async ({ page }) => {
        const r = await page.evaluate(() => { score = 50; streak = 7; const hit = fireAt(100, 100); return [hit, score, misses, streak]; });
        expect(r).toEqual([false, 50, 0, 0]);
    });

    test('nothing can be thrown when the game is not in play', async ({ page }) => {
        const r = await page.evaluate(() => { hang(); pauseGame(); fireAt(350, 200); return [clays.length, score]; });
        expect(r).toEqual([1, 0]);
    });

    test('a cup is smaller and worth more; a jar takes two stones', async ({ page }) => {
        const r = await page.evaluate(() => {
            hang('cup'); fireAt(360, 200);
            const cup = score;
            score = 0; streak = 0;
            const jar = hang('jar', 350, 200, 0, 90);
            const first = fireAt(370, 200);
            const after = [score, clays.length, streak, jar.vy < 0];
            fireAt(370, 200);
            return { cup, first, after, jar: score, left: clays.length, small: CLAYS.cup.r < CLAYS.plate.r };
        });
        expect(r).toEqual({ cup: 20, first: true, after: [0, 1, 1, true], jar: 30, left: 0, small: true });
    });

    test('every five hits in a row pay more, up to four times', async ({ page }) => {
        const pays = await page.evaluate(() => {
            const out = [];
            for (let i = 0; i < 22; i++) { const was = score; hang(); fireAt(365, 200); out.push(score - was); }
            return out;
        });
        expect(pays.slice(0, 5)).toEqual([10, 10, 10, 10, 10]);
        expect(pays[5]).toBe(20);
        expect(pays[10]).toBe(30);
        expect(pays[15]).toBe(40);
        expect(pays[21]).toBe(40);
        await expect(page.locator('#streak')).toHaveText('×4');
    });
});

test.describe('misses', () => {
    test('a clay that comes down is one, and ends the streak', async ({ page }) => {
        const r = await page.evaluate(() => { streak = 6; hang('plate', 350, HEIGHT + 10, 0, 300); step(0.2); return [misses, streak, clays.length]; });
        expect(r).toEqual([1, 0, 0]);
        await expect(page.locator('#misses')).toHaveText('1/5');
    });

    test('the fifth ends the game, and only once', async ({ page }) => {
        const r = await page.evaluate(() => {
            for (let i = 0; i < 7; i++) hang('plate', 100 + i * 50, HEIGHT + 15, 0, 300);
            step(0.2);
            const a = [state, misses];
            step(1);
            return [a, state];
        });
        expect(r).toEqual([['over', 5], 'over']);
        await expect(page.locator('#overlay-title')).toHaveText('Game Over');
        await expect(page.locator('#overlay-sub')).toHaveText('That was your fifth miss, at Bethlehem, range 1 of 12.');
        await expect(page.locator('#misses')).toHaveText('5/5');
    });
});

test.describe('sparrows', () => {
    test('fly by at no cost', async ({ page }) => {
        const r = await page.evaluate(() => { addSparrow('left'); for (let i = 0; i < 900; i++) step(1 / 60); return [sparrows.length, misses]; });
        expect(r).toEqual([0, 0]);
    });

    test('one startled by a stone flies off, and costs points and the streak', async ({ page }) => {
        const r = await page.evaluate(() => {
            score = 100; streak = 8;
            addSparrow('left');
            Object.assign(sparrows[0], { x: 300, y: 150 });
            const hit = fireAt(300, 150);
            const after = [hit, score, streak, misses, sparrows[0].startled];
            fireAt(sparrows[0].x, sparrows[0].y); // already on its way: not again
            return [...after, score];
        });
        expect(r).toEqual([false, 70, 0, 0, true, 70]);
    });

    test('never take the score below nothing', async ({ page }) => {
        expect(await page.evaluate(() => { score = 10; addSparrow('left'); fireAt(sparrows[0].x, sparrows[0].y); return score; })).toBe(0);
    });

    test('a clay in reach is hit before a sparrow behind it', async ({ page }) => {
        const r = await page.evaluate(() => {
            addSparrow('left');
            Object.assign(sparrows[0], { x: 350, y: 200 });
            hang();
            return [fireAt(352, 200), sparrows[0].startled];
        });
        expect(r).toEqual([true, false]);
    });
});
