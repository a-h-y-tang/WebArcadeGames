// The rules: the line, throwing, cords, chains, gold thread, lives.
const { test, expect } = require('@playwright/test');
const { open, start, lay, letters, land, advance, playWork } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); await start(page); });

test.describe('the line', () => {
    test('a work begins with part of its yarn on the track and the rest to come', async ({ page }) => {
        const r = await page.evaluate(() => ({ on: line.length, all: line.length + queue.length, count: work().count, lead: line[0].dist }));
        expect(r).toEqual({ on: 14, all: r.count, count: r.count, lead: 13 * 26 });
        await expect(page.locator('#left')).toHaveText(String(r.count));
    });

    test('no three alike are dealt together, and every colour of the work is used', async ({ page }) => {
        for (const n of [1, 4, 12]) {
            await start(page, n);
            const r = await page.evaluate(() => ({ dealt: [...line, ...queue].map((b) => b.color), colors: work().colors }));
            expect(r.dealt.some((c, i) => c === r.dealt[i + 1] && c === r.dealt[i + 2])).toBe(false);
            expect(new Set(r.dealt).size).toBe(r.colors);
        }
    });

    test('it crawls at the speed of the work, held one ball apart', async ({ page }) => {
        await advance(page, 60);
        const r = await page.evaluate(() => ({ d: line.map((b) => b.dist), speed: work().speed }));
        expect(r.d[0] - 13 * 26).toBeCloseTo(r.speed, 3);
        for (let i = 1; i < 14; i++) expect(r.d[i - 1] - r.d[i]).toBeCloseTo(26, 6);
    });

    test('the rest follows on behind until all of it is on the track', async ({ page }) => {
        await advance(page, 60 * 25);
        const r = await page.evaluate(() => ({ on: line.length, count: work().count, last: line[line.length - 1].dist, waiting: queue.length }));
        expect(r.on).toBe(r.count);
        expect(r.last).toBeGreaterThanOrEqual(0);
        expect(r.waiting).toBe(0);
    });

    test('a line cut short hurries to where lines begin, and then crawls', async ({ page }) => {
        await lay(page, 'abab', 80);
        await advance(page, 60);
        expect(await page.evaluate(() => line[0].dist)).toBeGreaterThan(180);
        await advance(page, 180);
        expect(await page.evaluate(() => line[0].dist)).toBeLessThan(400);
    });

    test('after two and a half minutes the line quickens', async ({ page }) => {
        const pace = () => page.evaluate(() => { line[0].dist = 800; step(1 / 60); return (line[0].dist - 800) * 60; });
        const early = await pace();
        await page.evaluate(() => { spent = 150 + 100; });
        expect(await pace()).toBeCloseTo(early * 2, 0);
    });
});

test.describe('throwing', () => {
    test('a throw carries the loaded colour the way the spindle points, and loads the next', async ({ page }) => {
        const r = await page.evaluate(() => {
            const { now, next } = spindle;
            aimAt(CENTER.x + 100, CENTER.y);
            throwYarn();
            return { now, next, shot: { ...shots[0] }, loaded: spindle.now };
        });
        expect(r.shot.color).toBe(r.now);
        expect(r.shot.vx).toBeCloseTo(520, 3);
        expect(r.shot.vy).toBeCloseTo(0, 3);
        expect(r.loaded).toBe(r.next);
    });

    test('there is a quarter of a second between throws', async ({ page }) => {
        expect(await page.evaluate(() => [throwYarn(), throwYarn()])).toEqual([true, false]);
        await advance(page, 16);
        expect(await page.evaluate(() => throwYarn())).toBe(true);
    });

    test('swapping changes the loaded and the next', async ({ page }) => {
        expect(await page.evaluate(() => { spindle.now = 0; spindle.next = 1; swapYarn(); return [spindle.now, spindle.next]; })).toEqual([1, 0]);
    });

    test('nothing is thrown or swapped while paused', async ({ page }) => {
        const r = await page.evaluate(() => { spindle.now = 0; spindle.next = 1; pauseGame(); throwYarn(); swapYarn(); return [shots.length, spindle.now]; });
        expect(r).toEqual([0, 0]);
    });

    test('a throw that meets nothing leaves the board', async ({ page }) => {
        await lay(page, 'ab', 100);
        await page.evaluate(() => { aimAt(CENTER.x - 100, CENTER.y); throwYarn(); });
        await advance(page, 60);
        expect(await page.evaluate(() => [shots.length, line.length])).toEqual([0, 2]);
    });

    test('the sight line ends where the throw lands', async ({ page }) => {
        for (const dist of [500, 900, 1500, 2000]) {
            await lay(page, 'ababababab', dist);
            const r = await page.evaluate(() => {
                const p = pathPoint(line[4].dist);
                aimAt(p.x, p.y);
                spindle.now = 2;
                const seen = castRay(spindle.angle);
                reload = 0;
                throwYarn();
                let at = null;
                while (shots.length) { at = { ...shots[0] }; step(1 / 240); }
                return { hit: seen.hit, where: line.findIndex((b) => b.color === 2), off: Math.hypot(seen.x - at.x, seen.y - at.y) };
            });
            expect(Math.abs(r.where - r.hit), `at ${dist}`).toBeLessThanOrEqual(1);
            expect(r.off, `at ${dist}`).toBeLessThan(8);
        }
    });

    test('loaded yarn is changed when its colour has gone from the track', async ({ page }) => {
        await lay(page, 'bbaab', 800);
        await page.evaluate(() => { spindle.now = 0; spindle.next = 0; });
        await land(page, 2, 'a', 1);
        expect(await letters(page)).toBe('bbb');
        expect(await page.evaluate(() => [spindle.now, spindle.next])).toEqual([1, 1]);
    });
});

test.describe('joining the line', () => {
    test('ahead of a ball or behind it, by the side it came from', async ({ page }) => {
        await lay(page, 'abab', 800);
        await land(page, 2, 'c', 1);
        expect(await letters(page)).toBe('abcab');
        await lay(page, 'abab', 800);
        await land(page, 2, 'c', -1);
        expect(await letters(page)).toBe('abacb');
    });

    const places = (page) => page.evaluate(() => line.map((b) => Math.round(b.dist)));

    test('the yarn behind is pushed back and the leader stays', async ({ page }) => {
        await lay(page, 'abab', 800);
        await land(page, 1, 'c', -1);
        expect(await places(page)).toEqual([800, 774, 748, 722, 696]);
    });

    test('ahead of the leader it becomes the leader, and does not push the line back', async ({ page }) => {
        await lay(page, 'abab', 800);
        await land(page, 0, 'c', 1);
        expect(await letters(page)).toBe('cabab');
        expect(await places(page)).toEqual([826, 800, 774, 748, 722]);
    });

    test('a new leader never drops into the basket by being thrown there', async ({ page }) => {
        await lay(page, 'abab', await page.evaluate(() => LEN - 10));
        await land(page, 0, 'c', 1);
        expect(await page.evaluate(() => [fallFor, line.length])).toEqual([0, 5]);
    });

    test('yarn pushed back off the track cannot be hit there', async ({ page }) => {
        expect(await page.evaluate(() => {
            const p = pathPoint(0);
            line.length = 1;
            line[0].dist = -20;
            return joinLine({ x: p.x, y: p.y, color: 0 });
        })).toBe(false);
    });
});

test.describe('cords', () => {
    const points = (page) => page.evaluate(() => score);

    test('three alike are twisted into a cord for ten points each', async ({ page }) => {
        await lay(page, 'baab', 800);
        await land(page, 1, 'a', 1);
        expect(await letters(page)).toBe('bb');
        expect(await points(page)).toBe(30);
        await expect(page.locator('#left')).toHaveText('2');
    });

    test('two are not enough, and five go together', async ({ page }) => {
        await lay(page, 'bab', 800);
        await land(page, 1, 'a', 1);
        expect(await letters(page)).toBe('baab');
        await lay(page, 'baaaab', 800);
        await land(page, 2, 'a', 1);
        expect(await letters(page)).toBe('bb');
        expect(await points(page)).toBe(50);
    });

    test('balls either side of a gap do not touch', async ({ page }) => {
        await lay(page, 'ba..ab', 800);
        await land(page, 1, 'a', 1);
        expect(await letters(page)).toBe('baaab');
        expect(await points(page)).toBe(0);
    });

    test('ends that meet alike make a cord worth double, then triple', async ({ page }) => {
        await lay(page, 'cbbaabbccd', 800);
        await land(page, 3, 'a', 1);
        await advance(page, 60);
        expect(await letters(page)).toBe('d');
        expect(await points(page)).toBe(30 + 2 * 40 + 3 * 30);
    });

    test('ends that meet and differ close up and stay', async ({ page }) => {
        await lay(page, 'baacb', 800);
        await land(page, 1, 'a', 1);
        await advance(page, 30);
        expect(await letters(page)).toBe('bcb');
        expect(await page.evaluate(() => line[0].dist - line[2].dist)).toBeCloseTo(52, 5);
    });

    test('a throw elsewhere does not break a chain that is closing', async ({ page }) => {
        await lay(page, 'cbb.bcac', 800);
        await land(page, 5, 'a', 1);
        await advance(page, 30);
        expect(await letters(page)).toBe('ccaac');
        expect(await points(page)).toBe(60);
    });

    test('a ball set on the front of the closing part carries the chain on', async ({ page }) => {
        await lay(page, 'cbb..cac', 800);
        await land(page, 3, 'b', 1);
        expect(await letters(page)).toBe('cbbbcac');
        await advance(page, 30);
        expect(await letters(page)).toBe('ccac');
        expect(await points(page)).toBe(60);
    });

    test('a cord with gold thread counts double, and the line rests three seconds', async ({ page }) => {
        await lay(page, 'baabab', 800);
        await page.evaluate(() => { line[1].gold = true; });
        await land(page, 1, 'a', 1);
        expect(await points(page)).toBe(60);
        const lead = () => page.evaluate(() => line[0].dist);
        const before = await lead();
        await advance(page, 60 * 2.9);
        expect(await lead()).toBe(before);
        await advance(page, 60);
        expect(await lead()).toBeGreaterThan(before);
    });

    test('each work has as much gold thread as it says', async ({ page }) => {
        for (const n of [1, 4, 12]) {
            await start(page, n);
            const [seen, said] = await page.evaluate(() => [[...line, ...queue].filter((b) => b.gold).length, work().gold]);
            expect(seen).toBe(said);
        }
    });
});

test.describe('finishing and failing', () => {
    const now = (page, fn) => page.evaluate(fn);

    test('a work is done when its yarn is, for a hundred points times its number', async ({ page }) => {
        await start(page, 3);
        await lay(page, 'aa', 800);
        await land(page, 0, 'a', 1);
        expect(await now(page, () => [state, score])).toEqual(['cleared', 330]);
    });

    test('a ball in the basket costs a life, and the work begins again with the score brought to it', async ({ page }) => {
        await now(page, () => { score = 400; clearWork(); nextWork(); score += 70; line[0].dist = LEN; step(1 / 60); });
        expect(await now(page, () => [lives, fallFor > 0, state])).toEqual([2, true, 'running']);
        await advance(page, 130);
        expect(await now(page, () => [level, score, fallFor > 0, lives, line.length + queue.length === work().count])).toEqual([2, 500, false, 2, true]);
    });

    test('nothing can be thrown while the line rolls away', async ({ page }) => {
        expect(await now(page, () => { line[0].dist = LEN; step(1 / 60); return throwYarn(); })).toBe(false);
    });

    test('the last life gone ends the game, and keeps the score', async ({ page }) => {
        await now(page, () => { lives = 1; score = 220; line[0].dist = LEN; step(1 / 60); });
        await advance(page, 130);
        expect(await now(page, () => [state, won, score, lives])).toEqual(['over', false, 220, 0]);
        await expect(page.locator('#overlay-title')).toHaveText('Game Over');
    });

    test('a life is gained after the fourth and eighth works, up to five', async ({ page }) => {
        const r = await now(page, () => [[3, 3], [4, 3], [8, 3], [4, 5]].map(([n, l]) => { startGame(n); lives = l; clearWork(); return lives; }));
        expect(r).toEqual([3, 4, 4, 5]);
    });

    test('the twelfth work ends the game, with 500 for each life left', async ({ page }) => {
        await now(page, () => { startGame(12); clearWork(); });
        expect(await now(page, () => [state, won, score])).toEqual(['over', true, 1200 + 1500]);
        await expect(page.locator('#overlay-title')).toHaveText('The work is finished!');
    });

    test('paused, nothing moves', async ({ page }) => {
        const before = await now(page, () => { pauseGame(); return line[0].dist; });
        await advance(page, 60);
        expect(await now(page, () => line[0].dist)).toBe(before);
    });

    test('the same seed plays the same game', async ({ page }) => {
        const a = await page.evaluate(playWork, { n: 2, seed: 5, seconds: 20 });
        expect(await page.evaluate(playWork, { n: 2, seed: 5, seconds: 20 })).toEqual(a);
    });
});
