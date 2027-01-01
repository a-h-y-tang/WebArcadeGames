// Hopping, walking, timber, daylight, baskets, swells and the tide.
const { test, expect } = require('@playwright/test');
const { open, startCalm } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); await startCalm(page); });

const run = (page, fn, arg) => page.evaluate(fn, arg);

test('a hop onto a fresh float takes a timber, and a second landing there does not', async ({ page }) => {
    expect(await run(page, () => { hop(-1); return [player.row, timber, score, lanes[3].fresh]; })).toEqual([4, 1, 10, false]);
    expect(await run(page, () => { hop(1); hop(-1); return [player.row, timber, score]; })).toEqual([4, 1, 10]);
});

test('when all four rows are taken, all four are fresh again', async ({ page }) => {
    expect(await run(page, () => { for (let i = 0; i < 4; i++) hop(-1); return [timber, lanes.map((l) => l.fresh)]; })).toEqual([4, [true, true, true, true]]);
});

test('there is nowhere to hop beyond either shore', async ({ page }) => {
    expect(await run(page, () => { hop(1); return [player.row, lives]; })).toEqual([5, 3]);
    expect(await run(page, () => { for (let i = 0; i < 7; i++) hop(-1); return [player.row, state]; })).toEqual([0, 'running']);
});

test('a hop into the water costs a life, keeps the timber and starts the day again', async ({ page }) => {
    const r = await run(page, () => {
        hop(-1);
        step(5000);
        lanes[2].offset += 80;
        hop(-1);
        const during = [lives, state, sunk > 0];
        hop(1); // presses do nothing in the water
        const held = player.row;
        step(SUNK_MS + 10);
        return { during, held, after: [player.row, player.x, timber, lives, sunk], day: daylight > work.day * 1000 - 100 };
    });
    expect(r).toEqual({ during: [2, 'running', true], held: 3, after: [5, 200, 1, 2, 0], day: true });
});

test('there is a little grace at the end of a float, and it puts you on it', async ({ page }) => {
    expect(await run(page, () => { player.x = 146; hop(-1); return [lives, player.x >= 150]; })).toEqual([3, true]);
    expect(await run(page, () => { hop(1); player.x = 142; hop(-1); return lives; })).toBe(2);
});

test('walking goes on along the shore, but stops at the end of a float', async ({ page }) => {
    expect(await run(page, () => { walking = 1; step(3000); return player.x; })).toBe(388);
    const r = await run(page, () => { player.x = 200; hop(-1); step(3000); return [player.x, lives]; });
    expect(r[0]).toBeGreaterThan(240);
    expect(r[0]).toBeLessThanOrEqual(250);
    expect(r[1]).toBe(3);
});

test('a float carries you, and off the side of the board you fall', async ({ page }) => {
    const r = await run(page, () => {
        hop(-1);
        lanes[3].dir = 1;
        lanes[3].speed = 50;
        step(1000);
        const x = player.x;
        step(5000);
        return [x, lives];
    });
    expect(r[0]).toBeCloseTo(250, 0);
    expect(r[1]).toBe(2);
});

test('nightfall costs a life, and the last life ends the game', async ({ page }) => {
    expect(await run(page, () => { daylight = 50; step(100); return [lives, sunk > 0]; })).toEqual([2, true]);
    await run(page, () => { step(SUNK_MS); lives = 1; daylight = 50; step(SUNK_MS + 200); });
    expect(await run(page, () => [state, lives, won])).toEqual(['over', 0, false]);
});

test('no more than the load is taken, and the far shore then ends the work', async ({ page }) => {
    const r = await run(page, () => {
        timber = work.need - 1;
        for (let i = 0; i < 3; i++) hop(-1);
        const full = [timber, score];
        daylight = 20500;
        hop(-1); hop(-1);
        return { need: work.need, full, state, score };
    });
    expect(r.full).toEqual([r.need, 10]);
    expect(r.state).toBe('cleared');
    expect(r.score).toBe(10 + 100 + 20 * 2);
});

test('the far shore without the load is only a place to stand', async ({ page }) => {
    expect(await run(page, () => { for (let i = 0; i < 5; i++) hop(-1); step(500); return [player.row, state, lives]; })).toEqual([0, 'running', 3]);
});

test('a basket rides in on a float and is worth 50 to whoever walks to it', async ({ page }) => {
    const r = await run(page, () => {
        basket = { lane: 3, k: 0 };
        player.x = 160;
        hop(-1);
        const before = score;
        walking = 1;
        step(400);
        return [score - before, basket];
    });
    expect(r).toEqual([50, null]);
    const seen = await run(page, () => {
        startGame(1);
        const places = [];
        for (let i = 0; i < 400 && !places.some((x) => x > 0 && x < W); i++) {
            step(100);
            daylight = 30000;
            if (basket) places.push(floatLeft(lanes[basket.lane], basket.k) + work.width / 2);
        }
        return [places[0] < 0 || places[0] > W, places.length > 1];
    });
    expect(seen).toEqual([true, true]);
});

test('a swell warns, then sweeps its row and no other', async ({ page }) => {
    const sweep = (row) => run(page, (r) => {
        startGame(1);
        for (const lane of lanes) Object.assign(lane, { speed: 0, offset: 150 - work.width / 2 + 50 });
        nextBasket = Infinity;
        while (player.row > r) hop(-1);
        swell = newSwell(3);
        step(SWELL_WARN - 20);
        const warned = lives;
        step(3000);
        return [warned, lives, swell];
    }, row);
    expect(await sweep(4)).toEqual([3, 2, null]);
    expect(await sweep(3)).toEqual([3, 3, null]);
});

test('swells come from work 5 and the tide turns from work 9', async ({ page }) => {
    const r = await run(page, () => [1, 5, 9].map((n) => {
        startGame(n);
        const dirs = lanes.map((l) => l.dir).join();
        let swells = 0;
        let turned = false;
        for (let i = 0; i < 300; i++) {
            step(50);
            if (swell) swells++;
            if (lanes.map((l) => l.dir).join() !== dirs) turned = true;
        }
        return [swells > 0, turned];
    }));
    expect(r).toEqual([[false, false], [true, false], [true, true]]);
});

test('a long wait between frames is taken in small steps', async ({ page }) => {
    const r = await run(page, () => {
        const go = (ms) => { startGame(6); for (let t = 0; t < 4000; t += ms) step(ms); return lanes.map((l) => Math.round(l.offset)); };
        return [go(10), go(50)];
    });
    expect(r[0]).toEqual(r[1]);
});

test('a life comes with works 5 and 9, never more than five', async ({ page }) => {
    const after = (n, had) => run(page, ([level, l]) => { startGame(level); lives = l; finishWork(); return lives; }, [n, had]);
    expect(await after(3, 3)).toBe(3);
    expect(await after(4, 3)).toBe(4);
    expect(await after(8, 5)).toBe(5);
});

test('the last work ends the game, with 500 for each life', async ({ page }) => {
    const r = await run(page, () => { startGame(12); daylight = 0; lives = 2; finishWork(); return [state, won, score]; });
    expect(r).toEqual(['over', true, 1200 + 1000]);
    await expect(page.locator('#overlay-title')).toHaveText('The house is finished!');
});
