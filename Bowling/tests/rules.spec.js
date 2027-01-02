// The rules: scoring, the ten frames, the pins and the twelve lanes.
const { test, expect } = require('@playwright/test');
const { open } = require('./helpers');

const rollAll = (page, counts) => page.evaluate((cs) => {
    newGame();
    const taken = cs.map((c) => roll(c));
    return { taken, rolls: [...rolls], frame, ballInFrame, over, frames: frameScores(rolls), total: totalScore(), marks: marks(rolls) };
}, counts);
const zeros = (n) => Array(n).fill(0);

test.beforeEach(async ({ page }) => { await open(page); });

test.describe('scoring', () => {
    for (const [name, counts, total] of [
        ['a gutter game', zeros(20), 0],
        ['all ones', Array(20).fill(1), 20],
        ['a perfect game', Array(12).fill(10), 300],
        ['all spares of five', Array(21).fill(5), 150],
        ['nine and a miss every time', Array(10).fill([9, 0]).flat(), 90],
        ['a well-known mixed game', [1, 4, 4, 5, 6, 4, 5, 5, 10, 0, 1, 7, 3, 6, 4, 10, 2, 8, 6], 133],
    ]) {
        test(`${name} scores ${total}`, async ({ page }) => {
            const r = await rollAll(page, counts);
            expect(r.taken.every(Boolean)).toBe(true);
            expect(r.over).toBe(true);
            expect(r.total).toBe(total);
            expect(r.frames[9]).toBe(total);
        });
    }

    test('a spare adds the next ball, a strike the next two', async ({ page }) => {
        expect((await rollAll(page, [5, 5, 3, 0])).frames.slice(0, 2)).toEqual([13, 16]);
        expect((await rollAll(page, [10, 4, 3])).frames.slice(0, 2)).toEqual([17, 24]);
    });

    test('ten pins on the second ball are a spare, not a strike', async ({ page }) => {
        const r = await rollAll(page, [0, 10, 4, 2]);
        expect(r.frames.slice(0, 2)).toEqual([14, 20]);
        expect(r.frame).toBe(3);
    });

    test('a frame stays blank until its bonus is known, and so do those after it', async ({ page }) => {
        expect((await rollAll(page, [10])).frames[0]).toBeNull();
        expect((await rollAll(page, [10, 10, 3])).frames.slice(0, 3)).toEqual([23, null, null]);
    });
});

test.describe('the ten frames', () => {
    test('a strike ends a frame, otherwise it takes two balls', async ({ page }) => {
        expect(await rollAll(page, [10])).toMatchObject({ frame: 2, ballInFrame: 1 });
        expect(await rollAll(page, [3])).toMatchObject({ frame: 1, ballInFrame: 2 });
        expect(await rollAll(page, [3, 4])).toMatchObject({ frame: 2, ballInFrame: 1 });
    });

    test('the tenth has a third ball after a strike or a spare only', async ({ page }) => {
        expect(await rollAll(page, [...zeros(18), 10, 10])).toMatchObject({ frame: 10, ballInFrame: 3, over: false });
        expect(await rollAll(page, [...zeros(18), 10, 2])).toMatchObject({ ballInFrame: 3, over: false });
        expect(await rollAll(page, [...zeros(18), 4, 6])).toMatchObject({ ballInFrame: 3, over: false });
        expect(await rollAll(page, [...zeros(18), 4, 5])).toMatchObject({ over: true });
    });

    test('no ball counts after the end', async ({ page }) => {
        const r = await rollAll(page, zeros(21));
        expect(r.taken[20]).toBe(false);
        expect(r.rolls).toHaveLength(20);
    });

    test('more pins than are standing cannot fall', async ({ page }) => {
        expect((await rollAll(page, [11, -1, 2.5, NaN])).rolls).toEqual([]);
        expect((await rollAll(page, [7, 4])).rolls).toEqual([7]);
        expect((await rollAll(page, [...zeros(18), 10, 6, 5])).rolls).toHaveLength(20);
    });

    test('the rack is set again for each frame and after a strike or spare in the tenth', async ({ page }) => {
        const up = await page.evaluate(() => {
            newGame();
            const seen = [];
            bowl(0.7); seen.push(standing.size);
            bowl(1); seen.push(standing.size);
            newGame();
            for (let i = 0; i < 10; i++) bowl(0);
            seen.push(standing.size); // a strike in the tenth
            bowl(0.7); seen.push(standing.size);
            return seen;
        });
        expect(up[0]).toBeLessThan(10);
        expect(up[1]).toBe(10);
        expect(up[2]).toBe(10);
        expect(up[3]).toBeLessThan(10);
    });
});

test.describe('the marks on the scorecard', () => {
    test('strikes, spares and misses', async ({ page }) => {
        const { marks } = await rollAll(page, [10, 3, 7, 0, 10, 0, 0, 5, 0, 0, 5]);
        expect(marks.slice(0, 7)).toEqual([['X'], ['3', '/'], ['-', '/'], ['-', '-'], ['5', '-'], ['-', '5'], []]);
    });

    for (const [balls, shown] of [
        [[10, 10, 10], ['X', 'X', 'X']],
        [[5, 5, 5], ['5', '/', '5']], // was 5 / /
        [[0, 10, 10], ['-', '/', 'X']], // was - X X
        [[10, 0, 10], ['X', '-', '/']], // was X - X
        [[10, 3, 7], ['X', '3', '/']],
        [[3, 7, 0], ['3', '/', '-']],
        [[4, 5], ['4', '5']],
    ]) {
        test(`a tenth frame of ${balls.join(', ')}`, async ({ page }) => {
            expect((await rollAll(page, [...zeros(18), ...balls])).marks[9]).toEqual(shown);
        });
    }
});

test.describe('the pins', () => {
    const fall = (page, x, up = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], r) => page.evaluate(
        ([at, ids, ball]) => [...knockPins(at, new Set(ids), ball)].sort((a, b) => a - b), [x, up, r]);

    test('ten stand in a triangle', async ({ page }) => {
        expect(await page.evaluate(() => [0, 1, 2, 3].map((row) => PINS.filter((p) => p.row === row).length))).toEqual([1, 2, 3, 4]);
    });

    test('a ball in the middle is a strike and one in the gutter hits nothing', async ({ page }) => {
        expect(await fall(page, 0)).toHaveLength(10);
        expect(await fall(page, 2.85)).toEqual([]);
    });

    test('pins fall away from the bowler, never back', async ({ page }) => {
        expect(await fall(page, 0.7)).toEqual([3, 4, 5, 6, 7, 8, 9, 10]);
        expect(await fall(page, -0.7)).toEqual([2, 4, 5, 6, 7, 8, 9, 10]);
        expect(await fall(page, -1.5, [1, 7])).toEqual([7]);
    });

    test('a smaller ball has to be nearer', async ({ page }) => {
        expect(await fall(page, 0.6)).toHaveLength(10);
        expect((await fall(page, 0.6, undefined, 0.42)).length).toBeLessThan(10);
    });

    test('bowl() counts what falls, the same every time', async ({ page }) => {
        const twice = await page.evaluate(() => [0, 1].map(() => { newGame(); bowl(0.4); bowl(-0.6); bowl(0); return [...rolls]; }));
        expect(twice[0]).toEqual(twice[1]);
        expect(twice[0][2]).toBe(10);
    });
});

test.describe('the twelve lanes', () => {
    test('there are twelve, with names of their own and rising handicaps', async ({ page }) => {
        const lanes = await page.evaluate(() => LANES);
        expect(lanes).toHaveLength(12);
        expect(new Set(lanes.map((l) => l.name)).size).toBe(12);
        const handicaps = await page.evaluate(() => LANES.map((_, i) => handicap(i + 1)));
        expect(handicaps[0]).toBe(0);
        for (let i = 1; i < 12; i++) expect(handicaps[i]).toBeGreaterThan(handicaps[i - 1]);
    });

    test('the first is the plain game: level, steady and with the big ball', async ({ page }) => {
        expect(await page.evaluate(() => LANES[0])).toMatchObject({ slope: 0, sway: 0, ball: 0.62 });
    });

    test('a slope carries the ball sideways, and some change sides every frame', async ({ page }) => {
        const drift = await page.evaluate(() => LANES.map((l, i) => {
            newGame(i + 1);
            const first = slopeNow();
            roll(10);
            return { slope: l.slope, turns: !!l.turns, first, second: slopeNow() };
        }));
        for (const d of drift) {
            expect(d.first).toBe(d.slope);
            expect(d.second).toBe(d.turns ? -d.slope : d.slope);
        }
        expect(drift.some((d) => d.turns)).toBe(true);
    });

    test('the sway stays within its bounds and the ball on the lane', async ({ page }) => {
        const worst = await page.evaluate(() => LANES.map((l, i) => {
            newGame(i + 1);
            let sway = 0;
            let edge = 0;
            for (let t = 0; t < 60000; t += 50) {
                sway = Math.max(sway, Math.abs(swayAt(t)));
                edge = Math.max(edge, Math.abs(markerX(1, t)), Math.abs(markerX(-1, t)));
            }
            return { sway: sway <= l.sway + 1e-9, edge };
        }));
        for (const w of worst) {
            expect(w.sway).toBe(true);
            expect(w.edge).toBeLessThan(3);
        }
    });

    test('every pin of every lane can be hit when it stands alone', async ({ page }) => {
        const missed = await page.evaluate(() => LANES.flatMap((l, i) => [l.slope, l.turns ? -l.slope : l.slope].flatMap((slope) => PINS
            // 0.1 to spare inside the edge of the aim, without help from the sway
            .filter((p) => Math.abs(p.x - slope) > AIM_RANGE + l.ball - 0.1)
            .map((p) => `lane ${i + 1}, pin ${p.id}`))));
        expect(missed).toEqual([]);
    });

    // Plays 40 games on every lane with a player who knows the slope but is off by
    // `miss` pin widths (standard deviation), and one who only presses the key.
    const play = (page, miss) => page.evaluate((sd) => {
        let s = 12345;
        const rnd = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
        const gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
        const best = () => { // the middle of the widest place that fells the most
            let most = -1; let at = [];
            for (let x = -1.9; x <= 1.9; x += 0.05) {
                const n = knockPins(x + slopeNow(), standing, LANES[lane - 1].ball).size;
                if (n > most) { most = n; at = []; }
                if (n === most) at.push(x);
            }
            return at[Math.floor(at.length / 2)];
        };
        return LANES.map((l, i) => {
            const totals = [];
            for (let g = 0; g < 40; g++) {
                newGame(i + 1);
                let t = 0;
                while (!over) {
                    t += 2000 + rnd() * 2000;
                    if (sd === null) bowl(startAim(), t);
                    else bowl((best() + gauss() * (sd + l.sway * 0.25)) / AIM_RANGE);
                }
                totals.push(totalScore());
            }
            return { passed: totals.filter((n) => n >= l.target).length / 40, mean: totals.reduce((a, b) => a + b) / 40, target: l.target };
        });
    }, miss);

    test('a careful player passes every lane, and later lanes are harder', async ({ page }) => {
        const lanes = await play(page, 0.3);
        for (const [i, l] of lanes.entries()) expect(l.passed, `lane ${i + 1}: ${JSON.stringify(l)}`).toBeGreaterThan(0.8);
        expect(lanes[11].mean).toBeLessThan(lanes[0].mean - 40);
    });

    test('pressing the key without aiming passes none', async ({ page }) => {
        const lanes = await play(page, null);
        for (const [i, l] of lanes.entries()) expect(l.passed, `lane ${i + 1}: ${JSON.stringify(l)}`).toBeLessThan(0.05);
    });
});
