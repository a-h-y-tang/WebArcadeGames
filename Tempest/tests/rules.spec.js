// The rules, driven straight through the engine.
const { test, expect } = require('@playwright/test');
const { open, begin, run } = require('./helpers');

test.describe.configure({ mode: 'parallel' });
test.beforeEach(async ({ page }) => { await open(page); });
test.afterEach(async ({ page }) => { expect(page.errors).toEqual([]); });

const CLOSED = 0;   // Beer-lahai-roi, a ring
const OPEN = 3;     // Esek, with two ends

test.describe('the wells', () => {
    test('there are twelve, each with a name, a verse, a tip and a shape of its own', async ({ page }) => {
        const wells = await page.evaluate(() => WELLS.map(({ name, ref, verse, tip, rim, lanes, open }) => ({ name, ref, verse, tip, rim, lanes, open })));
        expect(wells).toHaveLength(12);
        for (const w of wells) {
            for (const text of [w.name, w.ref, w.verse, w.tip]) expect(text.length).toBeGreaterThan(3);
            expect(w.lanes).toBeGreaterThanOrEqual(12);
            expect(w.rim).toHaveLength(w.open ? w.lanes + 1 : w.lanes);
        }
        expect(new Set(wells.map((w) => w.name)).size).toBe(12);
        expect(new Set(wells.map((w) => JSON.stringify(w.rim))).size).toBe(12);
        expect(wells.some((w) => w.open)).toBe(true);
    });

    test('every lane is on the canvas, wide enough to see, and found by a finger at its rim', async ({ page }) => {
        const bad = await page.evaluate(() => WELLS.flatMap((w, i) => {
            loadWell(i);
            const out = [];
            for (let l = 0; l < w.lanes; l++) {
                const p = pointAt(l, 1);
                const [a, b] = [w.rim[l], w.rim[(l + 1) % w.rim.length]];
                if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 26) out.push(`${w.name} ${l} narrow`);
                if (p.x < 36 || p.y < 36 || p.x > WIDTH - 36 || p.y > HEIGHT - 36) out.push(`${w.name} ${l} off`);
                if (laneAt(p.x, p.y) !== l) out.push(`${w.name} ${l} missed`);
            }
            return out;
        }));
        expect(bad).toEqual([]);
    });

    test('a later well sends more creatures than the first', async ({ page }) => {
        const n = await page.evaluate(() => WELLS.map((w, i) => { loadWell(i); return queue.length; }));
        expect(n[11]).toBeGreaterThan(n[0]);
    });
});

test.describe('the keeper', () => {
    test('goes round a closed well past the first lane', async ({ page }) => {
        await begin(page, CLOSED);
        expect(await page.evaluate(() => { keeper.lane = 0; nudge(-1); return keeper.lane === laneCount() - 1; })).toBe(true);
        expect(await page.evaluate(() => { nudge(1); return keeper.lane; })).toBe(0);
    });

    test('stops at the ends of an open one', async ({ page }) => {
        await begin(page, OPEN);
        const got = await page.evaluate(() => {
            keeper.lane = 0; nudge(-1);
            const low = keeper.lane;
            keeper.lane = laneCount() - 1; nudge(1);
            return [low, keeper.lane === laneCount() - 1];
        });
        expect(got).toEqual([0, true]);
    });

    test('a held key keeps moving and pouring at the same time', async ({ page }) => {
        await begin(page);
        const got = await page.evaluate(() => {
            const from = keeper.lane;
            keys.ArrowRight = true; keys[' '] = true;
            let poured = 0;
            for (let i = 0; i < 40; i++) { step(16); poured = Math.max(poured, splashes.length); }
            return [keeper.lane - from, poured];
        });
        expect(got[0]).toBeGreaterThanOrEqual(5);
        expect(got[1]).toBeGreaterThanOrEqual(3);
    });
});

test.describe('water', () => {
    test('a splash runs down the lane and washes a creature out', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { spawn('beetle', keeper.lane, 0.4); spawn('beetle', keeper.lane + 3, 0.4); pour(); });
        await run(page, 700);
        expect(await page.evaluate(() => [creatures.length, score, splashes.length])).toEqual([1, 10, 0]);
    });

    test('no more than four splashes at once', async ({ page }) => {
        await begin(page);
        expect(await page.evaluate(() => {
            for (let i = 0; i < 9; i++) { pourWait = 0; pour(); }
            return splashes.length;
        })).toBe(4);
    });

    test('one splash washes out one creature: the nearest', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { spawn('beetle', keeper.lane, 0.3); spawn('beetle', keeper.lane, 0.6); pour(); });
        await run(page, 700);
        expect(await page.evaluate(() => creatures.map((c) => c.depth < 0.5))).toEqual([true]);
    });

    test('a splash already past a creature does not reach back for it', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { splashes.push({ lane: 2, depth: 0.3 }); spawn('beetle', 2, 0.8); });
        await run(page, 400);
        expect(await page.evaluate(() => creatures.length)).toBe(1);
    });
});

test.describe('creatures', () => {
    test('at the rim a beetle goes round toward the keeper the short way, and strikes', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { keeper.lane = 1; spawn('beetle', laneCount() - 1, 0.999); });
        await run(page, 1000);
        expect(await page.evaluate(() => creatures[0].lane)).toBe(0);
        await run(page, 1000);
        expect(await page.evaluate(() => lives)).toBe(2);
    });

    test('in an open well it does not leap across the gap', async ({ page }) => {
        await begin(page, OPEN);
        await page.evaluate(() => { keeper.lane = 0; spawn('beetle', laneCount() - 1, 0.999); });
        await run(page, 1000);
        expect(await page.evaluate(() => laneCount() - creatures[0].lane)).toBeLessThanOrEqual(3);
        expect(await page.evaluate(() => lives)).toBe(3);
    });

    test('a creature stepping across at the rim can be washed off once it is past halfway, for double', async ({ page }) => {
        await begin(page);
        const at = (hop) => page.evaluate((h) => {
            keeper.lane = 5; pourWait = 0; splashes = []; score = 0;
            creatures = [];
            spawn('beetle', 6, 1);
            Object.assign(creatures[0], { atRim: true, dir: -1, hop: h });
            pour();
            return score;
        }, hop);
        expect(await at(0.4)).toBe(0);
        expect(await at(0.55)).toBe(20);
    });

    test('a clod breaks into two beetles, side by side', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { keeper.lane = 4; spawn('clod', 4, 0.5); pour(); });
        await run(page, 400);
        expect(await page.evaluate(() => creatures.map((c) => [c.kind, c.lane]).sort())).toEqual([['beetle', 3], ['beetle', 5]]);
    });

    test('a clod at the end of an open well keeps both halves inside', async ({ page }) => {
        await begin(page, OPEN);
        await page.evaluate(() => { keeper.lane = 0; spawn('clod', 0, 0.5); pour(); });
        await run(page, 400);
        expect(await page.evaluate(() => creatures.map((c) => c.lane).sort())).toEqual([0, 1]);
    });

    test('a gecko changes lanes as it climbs', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { spawn('gecko', 8, 0); });
        const seen = await page.evaluate(() => {
            let changes = 0;
            for (let i = 0, lane = 8; i < 250; i++) {
                step(16);
                if (creatures[0].lane !== lane) { changes++; lane = creatures[0].lane; }
            }
            return changes;
        });
        expect(seen).toBeGreaterThanOrEqual(3);
    });

    test('a frog sits, then leaps', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { spawn('frog', 8, 0); });
        await run(page, 300);
        expect(await page.evaluate(() => creatures[0].depth)).toBe(0);
        await run(page, 1500);
        expect(await page.evaluate(() => creatures[0].depth)).toBeGreaterThan(0.2);
    });

    test('a brier leaves thorns that shelter what is under them until they are cut', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { spawn('brier', 8, 0.5); });
        await run(page, 4000);
        const [left, height] = await page.evaluate(() => [creatures.length, thorns[8]]);
        expect(left).toBe(0);
        expect(height).toBeCloseTo(0.7, 1);

        await begin(page);
        await page.evaluate(() => { thorns[8] = 0.7; keeper.lane = 8; spawn('beetle', 8, 0.1); pour(); });
        await run(page, 400);
        const after = await page.evaluate(() => [creatures.length, thorns[8]]);
        expect(after[0]).toBe(1);
        expect(after[1]).toBeLessThan(0.7);
        await page.evaluate(() => { keys[' '] = true; });
        await run(page, 2500);
        expect(await page.evaluate(() => [creatures.length, thorns[8]])).toEqual([0, 0]);
    });
});

test.describe('spring up', () => {
    test('once in each well the water rises and carries everything off, without points', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => {
            queue.push('beetle');
            spawn('beetle', 3, 0.2); spawn('frog', 9, 0.6); spawn('gecko', 12, 1);
            thorns[5] = 0.5;
            springUp();
        });
        await run(page, 900);
        expect(await page.evaluate(() => [creatures.length, score, springReady, thorns[5], lives])).toEqual([0, 0, false, 0, 3]);
        await page.evaluate(() => { spawn('beetle', 3, 0.2); springUp(); });
        await run(page, 900);
        expect(await page.evaluate(() => creatures.length)).toBe(1);
        await page.evaluate(() => startGame(1));
        expect(await page.evaluate(() => springReady)).toBe(true);
    });
});

test.describe('strength and points', () => {
    test('being struck costs one strength, sends everything back down and gives a moment of safety', async ({ page }) => {
        await begin(page);
        const got = await page.evaluate(() => {
            spawn('beetle', keeper.lane, 0.999); spawn('beetle', keeper.lane + 1, 0.9);
            for (let i = 0; i < 5; i++) step(16);
            return [lives, creatures.length, creatures.every((c) => c.depth < 0.4), grace > 1000, state];
        });
        expect(got).toEqual([2, 1, true, true, 'running']);
        await page.evaluate(() => { spawn('beetle', keeper.lane, 0.999); });
        await run(page, 500);
        expect(await page.evaluate(() => lives)).toBe(2);
    });

    test('the third strike ends the game', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { lives = 1; spawn('beetle', keeper.lane, 0.999); });
        await run(page, 100);
        expect(await page.evaluate(() => [state, lives])).toEqual(['over', 0]);
    });

    test('a clear well pays for clean lanes and an unused spring, and rest returns a strength', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { lives = 2; queue.length = 0; thorns[1] = 0.3; step(16); });
        const got = await page.evaluate(() => [state, score, lives, reached, laneCount()]);
        expect(got).toEqual(['cleared', 100 + 5 * (got[4] - 1), 3, 2, got[4]]);
    });

    test('no strength returns after a strike in the same well, nor above three', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { spawn('beetle', keeper.lane, 0.999); });
        await run(page, 50);
        await page.evaluate(() => { queue.length = 0; creatures = []; step(16); });
        expect(await page.evaluate(() => [state, lives])).toEqual(['cleared', 2]);
        await begin(page);
        await page.evaluate(() => { queue.length = 0; step(16); });
        expect(await page.evaluate(() => lives)).toBe(3);
    });

    test('the twelfth well ends the journey and pays for strength left', async ({ page }) => {
        await begin(page, 11);
        const got = await page.evaluate(() => { queue.length = 0; step(16); return [state, score, 100 + 5 * laneCount() + 3 * 500]; });
        expect(got[0]).toBe('won');
        expect(got[1]).toBe(got[2]);
    });
});

test('a slow frame plays out as many quick ones do', async ({ page }) => {
    const play = (dt) => page.evaluate((d) => {
        seedRng(3);
        startGame(2);
        keys[' '] = true;
        for (let t = 0; t < 9600; t += d) step(d);
        return JSON.stringify([score, creatures.map((c) => [c.kind, c.lane, c.depth.toFixed(3)])]);
    }, dt);
    expect(await play(48)).toBe(await play(16));
});

// Plays a well with a player's limits: it looks for the highest creature every
// `look` ms, moves a lane every 112 ms, and never uses the spring. With look = 0
// it stands still and pours.
const bot = (wellIndex, seed, look) => {
    seedRng(seed);
    startGame(wellIndex);
    let t = 0;
    let target = null;
    while (state === 'running' && t < 240000) {
        if (look && t % look === 0) target = creatures.reduce((a, c) => (!a || c.depth > a.depth ? c : a), null);
        const near = creatures.some((c) => c.atRim && Math.abs(gap(c.lane, keeper.lane)) < 3);
        if (target && !near && !target.atRim && t % 112 === 0) nudge(Math.sign(gap(keeper.lane, target.lane)));
        keys[' '] = true;
        step(16);
        t += 16;
    }
    return { how: state, lives, t };
};
const playAll = (page, wellIndex, look) => page.evaluate(
    `(() => { const bot = ${bot}; return [1, 2, 3, 4, 5, 6].map((seed) => bot(${wellIndex}, seed, ${look})); })()`,
);
for (let w = 0; w < 12; w++) {
    test(`well ${w + 1} can be cleared by aiming, in good time, but not by standing still`, async ({ page }) => {
        const aimed = await playAll(page, w, 400);
        const done = aimed.filter((g) => g.how !== 'over');
        expect(done.length, JSON.stringify(aimed)).toBeGreaterThanOrEqual(4);
        for (const { t } of done) {
            expect(t).toBeGreaterThan(15000);
            expect(t).toBeLessThan(75000);
        }
        const stood = (await playAll(page, w, 0)).filter((g) => g.how !== 'over');
        expect(stood.length).toBeLessThanOrEqual(2);
    });
}

test('a keeper who does nothing loses', async ({ page }) => {
    await page.evaluate(() => { startGame(0); for (let i = 0; i < 6000; i++) step(16); });
    expect(await page.evaluate(() => state)).toBe('over');
});
