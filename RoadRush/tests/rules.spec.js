// The rules, driven through step() with the test holding the clock.
const { test, expect } = require('@playwright/test');
const { open, startEmpty } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

test('the rider changes one lane at a press and stays on the road', async ({ page }) => {
    await startEmpty(page);
    const lanes = [];
    for (const key of ['ArrowRight', 'd', 'ArrowRight', 'ArrowLeft', 'a', 'ArrowLeft', 'ArrowLeft']) {
        await page.keyboard.press(key);
        lanes.push(await page.evaluate(() => player.lane));
    }
    expect(lanes).toEqual([2, 3, 3, 2, 1, 0, 0]);
});

test('capital letters steer too, and a held key moves one lane only', async ({ page }) => {
    await startEmpty(page);
    await page.keyboard.press('D');
    expect(await page.evaluate(() => player.lane)).toBe(2);
    await page.keyboard.down('ArrowLeft');
    await page.keyboard.down('ArrowLeft'); // a repeat
    expect(await page.evaluate(() => player.lane)).toBe(1);
});

test('the rider slides across rather than jumping', async ({ page }) => {
    await startEmpty(page);
    const x = await page.evaluate(() => {
        const from = player.x;
        hop(1);
        step(30);
        const mid = player.x;
        step(200);
        return { from, mid, to: player.x, lane2: laneX(2) };
    });
    expect(x.mid).toBeGreaterThan(x.from);
    expect(x.mid).toBeLessThan(x.lane2);
    expect(x.to).toBe(x.lane2);
});

test('the road is the same length in time whatever the frame rate', async ({ page }) => {
    const [a, b] = await page.evaluate(() => [8, 50].map((ms) => {
        startGame(1);
        for (let t = 0; t < 2000; t += ms) step(ms);
        return dist;
    }));
    expect(Math.abs(a - b)).toBeLessThan(2);
});

test('the pace rises along a road', async ({ page }) => {
    const [slow, fast] = await page.evaluate(() => {
        startGame(1);
        const first = pace();
        dist = road.length - 1;
        return [first, pace()];
    });
    expect(slow).toBe(await page.evaluate(() => ROADS[0].speed));
    expect(fast).toBeGreaterThan(slow * 1.1);
});

test('a bump costs one life, ends the run of letters, and is forgiven for a moment', async ({ page }) => {
    await startEmpty(page);
    const after = await page.evaluate(() => {
        streak = 4;
        road.things = [{ kind: 'stones', at: 100, lane: 1, drift: 0 }, { kind: 'stones', at: 180, lane: 1, drift: 0 }];
        while (dist < 400) step(10);
        return { lives, streak, state };
    });
    expect(after).toEqual({ lives: 2, streak: 0, state: 'running' });
});

test('something in another lane is ridden past', async ({ page }) => {
    await startEmpty(page);
    expect(await page.evaluate(() => {
        road.things = [0, 2, 3].map((lane) => ({ kind: 'cart', at: 100, lane, drift: 0 }));
        while (dist < 600) step(10);
        return lives;
    })).toBe(3);
});

test('changing lanes into something alongside is a bump', async ({ page }) => {
    await startEmpty(page);
    expect(await page.evaluate(() => {
        road.things = [{ kind: 'camels', at: 60, lane: 2, drift: 0 }];
        while (dist < 120) step(10);
        const before = lives;
        hop(1);
        step(150);
        return [before, lives];
    })).toEqual([3, 2]);
});

test('the last life ends the game, on the road it was on', async ({ page }) => {
    await startEmpty(page, 3);
    await page.evaluate(() => {
        lives = 1;
        road.things = [{ kind: 'stones', at: 50, lane: 1, drift: 0 }];
        while (state === 'running') step(10);
    });
    expect(await page.evaluate(() => [state, level, won])).toEqual(['over', 3, false]);
    await expect(page.locator('#overlay-title')).toHaveText('Game Over');
});

test('letters are worth more in a row, up to 100, and a missed one starts the run again', async ({ page }) => {
    await startEmpty(page);
    const gains = await page.evaluate(() => {
        const out = [];
        road.letters = [1, 1, 1, 1, 1, 1, 1, 3, 1].map((lane, i) => ({ kind: 'basket', at: 100 + i * 200, lane, drift: 0 }));
        for (const l of road.letters) {
            while (dist < l.at + 150) {
                const [before, ridden] = [score, Math.floor(dist / RIDE_UNITS)];
                step(10);
                const gain = score - before - (Math.floor(dist / RIDE_UNITS) - ridden);
                if (gain) out.push(gain);
            }
        }
        return { out, delivered, lives };
    });
    expect(gains).toEqual({ out: [50, 60, 70, 80, 90, 100, 100, 50], delivered: 8, lives: 3 });
});

test('a letter is counted once', async ({ page }) => {
    await startEmpty(page);
    expect(await page.evaluate(() => {
        road.letters = [{ kind: 'basket', at: 100, lane: 1, drift: 0 }];
        while (dist < 500) step(10);
        return [delivered, score - Math.floor(dist / RIDE_UNITS)];
    })).toEqual([1, 50]);
});

test('the end of a road pays for the road, and for every letter delivered', async ({ page }) => {
    const pay = await page.evaluate(() => [true, false].map((all) => {
        startGame(4);
        road = { ...road, things: [], letters: [{ kind: 'basket', at: 50, lane: all ? 1 : 3, drift: 0 }], length: 400 };
        while (state === 'running') step(10);
        return score - Math.floor(dist / RIDE_UNITS) - (all ? 50 : 0);
    }));
    expect(pay).toEqual([400 + 250, 400]);
    await expect(page.locator('#overlay-title')).toContainText('Achmetha');
});

test('a fresh mount brings a life more, up to five', async ({ page }) => {
    const got = await page.evaluate(() => [[2, 3], [3, 3], [6, 5], [9, 1]].map(([n, had]) => {
        startGame(n);
        lives = had;
        road = { ...road, things: [], length: 10 };
        while (state === 'running') step(10);
        return lives;
    }));
    expect(got).toEqual([3, 4, 5, 2]);
});

test('the card speaks of a life more only when one was given', async ({ page }) => {
    for (const [had, says] of [[2, true], [5, false]]) {
        await page.evaluate((n) => {
            startGame(3);
            lives = n;
            road = { ...road, things: [], length: 10 };
            while (state === 'running') step(10);
        }, had);
        const note = page.locator('#overlay-goal');
        await expect(note).toContainText('a mule');
        expect((await note.textContent()).includes('a life more')).toBe(says);
    }
});

test('the last road ends the ride, and lives left are worth 500 each', async ({ page }) => {
    const end = await page.evaluate(() => {
        startGame(12);
        lives = 2;
        road = { ...road, things: [], letters: [], length: 10 };
        while (state === 'running') step(10);
        return { state, won, bonus: score };
    });
    expect(end).toEqual({ state: 'over', won: true, bonus: 1200 + 1000 });
    await expect(page.locator('#overlay-goal')).toContainText('127');
});
