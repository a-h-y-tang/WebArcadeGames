// The rules alone: storeys.js, scores.js and game.js, called directly.
const { test, expect } = require('@playwright/test');
const { KEYS, five, open } = require('./helpers');

/** Drops one block on a tower whose top is `top`, with the block at `x`. */
const dropAt = (page, top, x, extra = {}) => page.evaluate(([t, at, more]) => {
    const r = Object.assign(newRun(0), more);
    r.tower = [t];
    r.active = { x: at, w: t.w, vx: 110 };
    const result = drop(r);
    return { result, top: r.tower.at(-1), courses: r.tower.length - 1, score: r.score, lives: r.lives, streak: r.streak, next: r.active };
}, [top, x, extra]);

test.describe('Count the Cost: rules', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('twelve storeys, each named, with a verse, and faster than the last', async ({ page }) => {
        const s = await page.evaluate(() => STOREYS);
        expect(s).toHaveLength(12);
        expect(new Set(s.map((x) => x.name)).size).toBe(12);
        expect(s.reduce((n, x) => n + x.courses, 0)).toBe(69);
        s.forEach((x, i) => {
            expect(x.verse.length).toBeGreaterThan(10);
            expect(x.ref).toMatch(/^[1-3]?\s?[A-Z][a-z]+ \d+:\d+(-\d+)?$/);
            if (i) {
                expect(x.speed).toBeGreaterThan(s[i - 1].speed);
                expect(x.courses).toBeGreaterThanOrEqual(s[i - 1].courses);
            }
        });
    });

    test('the block slides and turns back at both walls', async ({ page }) => {
        const r = await page.evaluate(() => {
            const a = newRun(0);
            const x0 = a.active.x;
            slide(a, 0.1);
            const moved = a.active.x - x0;
            a.active.x = WIDTH - a.active.w - 1;
            slide(a, 0.1);
            const right = { x: a.active.x + a.active.w, vx: a.active.vx };
            a.active.x = 1;
            slide(a, 0.1);
            return { moved, right, left: { x: a.active.x, vx: a.active.vx } };
        });
        expect(r.moved).toBeCloseTo(11, 5);
        expect(r.right.x).toBe(480);
        expect(r.right.vx).toBeLessThan(0);
        expect(r.left.x).toBe(0);
        expect(r.left.vx).toBeGreaterThan(0);
    });

    test('an overhang on either side is cut away', async ({ page }) => {
        const right = await dropAt(page, { x: 100, w: 100 }, 130);
        expect(right.top).toEqual({ x: 130, w: 70 });
        expect(right.result.cut).toEqual([{ x: 200, w: 30 }]);
        expect(right.next.w).toBe(70);
        const left = await dropAt(page, { x: 100, w: 100 }, 60);
        expect(left.top).toEqual({ x: 100, w: 60 });
        expect(left.result.cut).toEqual([{ x: 60, w: 40 }]);
        expect(left).toMatchObject({ courses: 1, score: 10, streak: 0, lives: 3 });
    });

    test('a true drop keeps the width, grows a little and pays more in a row', async ({ page }) => {
        const first = await dropAt(page, { x: 100, w: 100 }, 103);
        expect(first.top).toEqual({ x: 96, w: 108 });
        expect(first).toMatchObject({ streak: 1, score: 15 });
        expect((await dropAt(page, { x: 100, w: 100 }, 100, { streak: 3 })).score).toBe(30);
        expect((await dropAt(page, { x: 100, w: 100 }, 100, { streak: 40 })).score).toBe(35);
    });

    test('no block is ever wider than the first or through a wall', async ({ page }) => {
        expect((await dropAt(page, { x: 140, w: 200 }, 140)).top).toEqual({ x: 140, w: 200 });
        expect((await dropAt(page, { x: 0, w: 60 }, 0)).top).toEqual({ x: 0, w: 68 });
        expect((await dropAt(page, { x: 420, w: 60 }, 420)).top).toEqual({ x: 412, w: 68 });
    });

    test('a miss costs a life, not a course; touching edges is a miss', async ({ page }) => {
        const r = await dropAt(page, { x: 100, w: 100 }, 200, { streak: 4 });
        expect(r).toMatchObject({ lives: 2, courses: 0, score: 0, streak: 0 });
        expect(r.result.kind).toBe('missed');
        expect(r.next).toMatchObject({ x: 0, w: 100 });
        expect((await dropAt(page, { x: 100, w: 100 }, 300, { lives: 1 })).result.end).toBe('over');
    });

    test('the true window covers half a frame of travel, so no speed can jump over it', async ({ page }) => {
        const r = await page.evaluate(() => {
            const a = newRun(11);
            a.placed = 7;
            a.active = { x: 0, w: 100, vx: slideSpeed(a) };
            return { at60: trueWindow(a, 1 / 60), at30: trueWindow(a, 1 / 30), slow: trueWindow(newRun(0), 1 / 60), v: a.active.vx, stalled: trueWindow(a, 5) };
        });
        expect(r.slow).toBe(4);
        expect(r.at60).toBe(4);
        expect(r.at30).toBeCloseTo(r.v / 60, 5);
        expect(r.stalled).toBe(r.at30); // a stutter is no help
    });

    test('finishing a storey pays, widens and opens the next', async ({ page }) => {
        const r = await page.evaluate(() => {
            const a = newRun(0);
            a.tower = Array.from({ length: 4 }, () => ({ x: 100, w: 100 }));
            a.placed = 3;
            a.active.x = 110;
            a.active.w = 100;
            const result = drop(a);
            return { a, result };
        });
        expect(r.result.storeyDone).toBe(true);
        expect(r.a).toMatchObject({ stage: 1, placed: 0, score: 60 });
        expect(r.a.tower.at(-1)).toEqual({ x: 98, w: 114 });
        expect(r.a.active.vx).toBe(130);
    });

    test('the last course finishes the tower and pays for each life left', async ({ page }) => {
        const r = await page.evaluate(() => {
            const a = newRun(11);
            a.placed = 7;
            a.lives = 2;
            a.active.x = a.tower.at(-1).x;
            return { end: drop(a).end, score: a.score };
        });
        expect(r).toEqual({ end: 'won', score: 15 + 50 + 200 });
    });

    test('a steady hand can build every storey at 60 frames a second', async ({ page }) => {
        const r = await page.evaluate(() => {
            const a = newRun(0);
            let end = null;
            let frames = 0;
            while (!end && frames++ < 60 * 600) {
                slide(a, 1 / 60);
                if (Math.abs(a.active.x - a.tower.at(-1).x) <= trueWindow(a, 1 / 60)) end = drop(a, 1 / 60).end;
            }
            return { end, seconds: frames / 60, lives: a.lives, height: a.tower.length };
        });
        expect(r).toMatchObject({ end: 'won', lives: 3, height: 70 });
        expect(r.seconds).toBeLessThan(180);
    });

    test('a run can begin on any storey, on a tower already that tall', async ({ page }) => {
        const r = await page.evaluate(() => { const a = newRun(4); return { n: a.tower.length, stage: a.stage, score: a.score, v: a.active.vx }; });
        expect(r).toEqual({ n: 19, stage: 4, score: 0, v: 190 });
    });

    test.describe('what the browser remembers', () => {
        test('keeps five scores, best first, older ahead of equals', async ({ page }) => {
            const r = await page.evaluate((list) => {
                localStorage.setItem('countthecost-scores', JSON.stringify(list));
                return [addScore('Low', 500, 1), addScore('  Ruth   of Moab the gleaner ', 800, 3), addScore('Zero', 0, 1), loadScores()];
            }, five);
            expect(r.slice(0, 3)).toEqual([-1, 2, -1]);
            expect(r[3].map((s) => s.score)).toEqual([900, 800, 800, 700, 600]);
            expect(r[3][2]).toEqual({ name: 'Ruth of Moab', score: 800, storey: 3 });
        });

        test('renames only the score it was given', async ({ page }) => {
            const names = await page.evaluate((list) => {
                localStorage.setItem('countthecost-scores', JSON.stringify(list));
                renameScore(1, 800, 'Ezra');
                renameScore(2, 123, 'Wrong');
                renameScore(9, 500, 'Nobody');
                return loadScores().map((s) => s.name);
            }, five);
            expect(names).toEqual(['Player 1', 'Ezra', 'Player 3', 'Player 4', 'Player 5']);
        });

        test('spoiled storage is ignored', async ({ page }) => {
            const r = await page.evaluate((K) => {
                const out = [];
                for (const bad of ['{', 'null', '7', '[null,{"name":3},{"name":"A","score":-1,"storey":1},{"name":"B","score":5,"storey":99}]']) {
                    localStorage.setItem(K.scores, bad);
                    localStorage.setItem(K.save, bad);
                    localStorage.setItem(K.reached, bad);
                    out.push([loadScores().length, loadRun(), loadReached()]);
                }
                return out;
            }, KEYS);
            expect(r).toEqual([[0, null, 1], [0, null, 1], [0, null, 7], [0, null, 1]]);
        });

        test('a saved run comes back exactly; one that breaks the rules does not', async ({ page }) => {
            const r = await page.evaluate(() => {
                const a = newRun(2);
                a.active.x = a.tower.at(-1).x + 33.3;
                drop(a);
                saveRun(a);
                const back = loadRun();
                const good = localStorage.getItem('countthecost-save');
                const tries = [
                    (s) => { s.lives = 9; }, (s) => { s.stage = 12; }, (s) => { s.placed = 5; }, (s) => { s.tower.pop(); },
                    (s) => { s.tower[0][1] = 900; }, (s) => { s.tower[0][0] = 'x'; }, (s) => { s.score = 1.5; }, (s) => { delete s.streak; },
                ].map((spoil) => {
                    const s = JSON.parse(good);
                    spoil(s);
                    localStorage.setItem('countthecost-save', JSON.stringify(s));
                    return loadRun();
                });
                return { same: JSON.stringify(back) === JSON.stringify(a), tries };
            });
            expect(r.same).toBe(true);
            expect(r.tries).toEqual(Array(8).fill(null));
        });

        test('works for as long as the page is open when storage is refused', async ({ page }) => {
            const r = await page.evaluate(() => {
                Storage.prototype.setItem = () => { throw new Error('full'); };
                Storage.prototype.removeItem = () => { throw new Error('no'); };
                addScore('Ezra', 40, 1);
                saveRun(newRun(0));
                const had = !!loadRun();
                clearRun();
                return [loadScores().length, had, loadRun()];
            });
            expect(r).toEqual([1, true, null]);
        });
    });
});
