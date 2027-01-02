// The twelve places: what they hold, how they follow each other, and that each can be run.
const { test, expect } = require('@playwright/test');
const { KEYS, open, start, advance } = require('./helpers');

test.beforeEach(({ page }) => open(page));
test.afterEach(({ page }) => { expect(page.gameErrors).toEqual([]); });

test('there are twelve, each with a name, a verse, colours and scenery of its own', async ({ page }) => {
    const places = await page.evaluate(() => PLACES.map((p) => ({ ...p, drawn: p.sides.every((s) => SCENERY[s]) })));
    expect(places).toHaveLength(12);
    expect(new Set(places.map((p) => p.name)).size).toBe(12);
    for (const p of places) {
        expect(p.verse.length, p.name).toBeGreaterThan(20);
        expect(p.ref, p.name).toMatch(/^(\d )?[A-Z][a-z]+ \d+:\d+$/);
        expect(p.drawn, p.name).toBe(true);
    }
});

test('they get longer and faster, from the speed the game always began at to its old top speed', async ({ page }) => {
    const speeds = await page.evaluate(() => PLACES.map((p) => [speedAt(p.at), p.dist]));
    for (let i = 1; i < 12; i++) {
        expect(speeds[i][0]).toBeGreaterThan(speeds[i - 1][0]);
        expect(speeds[i][1]).toBeGreaterThan(speeds[i - 1][1]);
    }
    expect(speeds[0][0]).toBeCloseTo(0.22, 5);
    expect(speeds[11][0]).toBeCloseTo(0.55, 5);
    expect(await page.evaluate(() => speedAt(1e9))).toBeCloseTo(0.55, 5);
});

test('one runs on into the next, which is then open', async ({ page }) => {
    await start(page);
    await page.evaluate(() => { distance = PLACES[0].dist - 1; });
    await expect(page.locator('#place')).toHaveText('1/12');
    await advance(page, 20);
    await expect(page.locator('#place')).toHaveText('2/12');
    await expect(page.locator('#live')).toContainText('The Wood of Carmel');
    expect(await page.evaluate((k) => [state, note.text, localStorage.getItem(k)], KEYS.reached))
        .toEqual(['running', '2. The Wood of Carmel', '2']);
});

test('the last has no end', async ({ page }) => {
    await start(page, 12);
    await page.evaluate(() => { distance = 500_000; });
    await advance(page, 20);
    expect(await page.evaluate(() => [state, level])).toEqual(['running', 12]);
});

test('Jezreel, once reached, is told at the end of the run', async ({ page }) => {
    await start(page, 12);
    await page.evaluate(() => { score = 50; endGame(); });
    await expect(page.locator('#overlay-title')).toHaveText('You came to Jezreel');
    await expect(page.locator('#overlay-sub')).toContainText('1\u00a0Kings\u00a018:46');
});

/**
 * Whether anyone could get through: keeps every spot the runner could be in, moment by
 * moment, and drops those that touch a traveller. Runs in the page.
 */
function wayThrough({ n, seed, seconds }) {
    const DT = 20;
    startGame(n);
    seedRng(seed);
    const { y } = player;
    player.y = 1e6; // the real runner is out of the way
    let open = Array.from({ length: ROAD_RIGHT - ROAD_LEFT - CAR_W + 1 }, (_, i) => i === laneCenter(1) - CAR_W / 2 - ROAD_LEFT);
    const reach = Math.floor(PLAYER_SPEED * DT);
    for (let t = 0; t < seconds * 1000; t += DT) {
        step(DT);
        const near = carts.filter((c) => c.y + CAR_H > y && c.y < y + CAR_H);
        open = open.map((_, i) => {
            for (let d = -reach; d <= reach; d++) {
                if (open[i + d]) return !near.some((c) => overlaps({ x: ROAD_LEFT + i, y, w: CAR_W, h: CAR_H }, c));
            }
            return false;
        });
        if (!open.includes(true)) return `shut after ${t} ms`;
    }
    return 'open';
}

/**
 * Runs as a careful person might, and says how far it came in `seconds`. It steers by what
 * the road looked like 200 ms ago, for the lane that stays clear the longest. In the page.
 */
function run({ n, seed, seconds }) {
    const DT = 10;
    const SLOW = 200;
    startGame(n);
    seedRng(seed);
    const seen = [];
    let goal = laneCenter(1);
    const clearFor = (x, road) => {
        let at = player.x + CAR_W / 2;
        for (let t = 0; t < 2400; t += 40) {
            at += clamp(x - at, -PLAYER_SPEED * 40, PLAYER_SPEED * 40);
            const me = { x: at - CAR_W / 2, y: player.y - 6, w: CAR_W, h: CAR_H + 12 };
            if (road.some((c) => overlaps(me, { ...c, y: c.y + scroll * c.pace * (t + SLOW) }))) return t;
        }
        return 2400;
    };
    let t = 0;
    for (; state === 'running' && t < seconds * 1000; t += DT) {
        seen.push(carts.map((c) => ({ ...c })));
        const road = seen.length > SLOW / DT ? seen.shift() : [];
        if (t % 100 === 0) {
            let best = clearFor(goal, road);
            for (let x = ROAD_LEFT + CAR_W / 2; x <= ROAD_RIGHT - CAR_W / 2; x += 11) {
                const ms = clearFor(x, road);
                if (ms > best + 80) { best = ms; goal = x; }
            }
        }
        keys.left = player.x + CAR_W / 2 > goal + 3;
        keys.right = player.x + CAR_W / 2 < goal - 3;
        step(DT);
    }
    keys.left = false;
    keys.right = false;
    return Math.round(t / 1000);
}

for (let n = 1; n <= 12; n++) {
    test(`place ${n} always has a way through, and a careful runner finds it`, async ({ page }) => {
        for (const seed of [1, 2, 3, 4]) {
            expect(await page.evaluate(wayThrough, { n, seed, seconds: 30 }), `seed ${seed}`).toBe('open');
        }
        const times = [];
        for (const seed of [1, 2, 3, 4, 5, 6]) times.push(await page.evaluate(run, { n, seed, seconds: 16 }));
        expect(times.filter((s) => s >= 16).length, `seconds run: ${times}`).toBeGreaterThanOrEqual(5);
    });
}
