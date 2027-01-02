// The twelve mountains: that each can be climbed, and how hard it is.
const { test, expect } = require('@playwright/test');
const { open, climbMountain } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

test('there are twelve, each with its own name, verse and face, and each taller', async ({ page }) => {
    const list = await page.evaluate(() => MOUNTAINS.map((m, i) => ({ ...m, rows: rowsOf(i + 1) })));
    expect(list).toHaveLength(12);
    for (const key of ['name', 'ref', 'verse']) expect(new Set(list.map((m) => m[key])).size, key).toBe(12);
    expect(new Set(list.map((m) => m.face.join())).size).toBe(12);
    expect(list.map((m) => m.rows)).toEqual([20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75]);
    for (const m of list) for (const row of m.face) expect(row, m.name).toMatch(/^[.#]{7}$/);
});

test('no slip and no wrong turn can strand a climber: every pair of clefts is joined to the summit', async ({ page }) => {
    const stranded = await page.evaluate(() => MOUNTAINS.flatMap((m, i) => {
        startGame(i + 1);
        const key = (l, r) => `${l.col},${l.row},${r.col},${r.row}`;
        const queue = [[{ ...leftHand }, { ...rightHand }]];
        const been = new Set([key(...queue[0])]);
        for (let at = 0; at < queue.length; at++) {
            for (const side of [0, 1]) {
                for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
                    const pair = queue[at].map((h) => ({ ...h }));
                    pair[side].col += dx;
                    pair[side].row += dy;
                    if (blockOf(pair[0], pair[1], pair[side]) || been.has(key(...pair))) continue;
                    been.add(key(...pair));
                    queue.push(pair);
                }
            }
        }
        const out = [];
        for (let row = 0; row < roofRow; row++) { // no one is left on the summit: two hands there end the climb
            for (let col = 0; col < COLS - 1; col++) {
                const pair = [{ col, row }, { col: col + 1, row }];
                if (pair.some((h) => wall[h.row][h.col].state !== 'open')) continue;
                if (!been.has(key(...pair))) out.push(`${m.name}: ${col},${row}`);
            }
        }
        return out;
    }));
    expect(stranded).toEqual([]);
});

for (let n = 1; n <= 12; n++) {
    test(`mountain ${n} can be climbed by a fair player, and not by someone who only hangs on`, async ({ page }) => {
        test.setTimeout(60_000);
        // The climber in climbMountain is fair but not clever, so one bad day in three is allowed.
        let good = 0;
        for (const seedFrom of [1, 2, 3]) {
            const run = await page.evaluate(climbMountain, { n, seedFrom });
            expect(run.top, `seed ${seedFrom}: ${JSON.stringify(run)}`).toBe(true);
            if (run.lost < 3) good++;
        }
        expect(good, 'climbs with three lives').toBeGreaterThanOrEqual(2);
        const idle = await page.evaluate(climbMountain, { n, seedFrom: 1, idle: true });
        expect(idle.top).toBe(false);
        expect(idle.lost).toBeGreaterThan(2);
    });
}

test('a later mountain throws stones faster and oftener, and shakes more clefts loose', async ({ page }) => {
    const curve = await page.evaluate(() => MOUNTAINS.map((_, i) => {
        level = i + 1;
        return [stoneSpeed(), -stoneInterval(), -looseInterval()];
    }));
    for (let i = 1; i < 12; i++) {
        expect(curve[i][0]).toBeGreaterThan(curve[i - 1][0]);
        expect(curve[i][1]).toBeGreaterThanOrEqual(curve[i - 1][1]);
        expect(curve[i][2]).toBeGreaterThanOrEqual(curve[i - 1][2]);
    }
    expect(curve[0]).toEqual([4, -2.2, -1.6]); // the first is as it always was
});
