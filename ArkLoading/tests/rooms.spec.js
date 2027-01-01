// The rules, the solver, and every room.
const { test, expect } = require('@playwright/test');
const { open } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

const solveIt = (page, plan) => page.evaluate((rows) => {
    const r = makeRoom(rows);
    return solve(r, r.start);
}, plan);

test('there are twelve rooms, each with its own name, verse and plan', async ({ page }) => {
    const rooms = await page.evaluate(() => ROOMS);
    expect(rooms).toHaveLength(12);
    expect(new Set(rooms.map((r) => r.name)).size).toBe(12);
    expect(new Set(rooms.map((r) => r.plan.join())).size).toBe(12);
    for (const { name, verse, ref, plan } of rooms) {
        expect(verse.length, name).toBeGreaterThan(20);
        expect(ref, name).toMatch(/^Genesis [67]:\d+$/);
        const all = plan.join('');
        const count = (marks) => [...all].filter((ch) => marks.includes(ch)).length;
        expect(all, name).toMatch(/^[# .$*@+]+$/);
        expect(new Set(plan.map((row) => row.length)).size, name).toBe(1);
        expect(count('@+'), name).toBe(1);
        expect(count('$*'), name).toBe(count('.*+'));
        expect(count('$'), name).toBeGreaterThan(0);
    }
});

test('every room is walled in, with all its floor in reach and none too big for the solver', async ({ page }) => {
    const rooms = await page.evaluate(() => ROOMS.map(({ name, plan }) => {
        const r = makeRoom(plan);
        const open = r.wall.flatMap((wall, i) => (wall ? [] : [i]));
        const edge = (i) => i < r.w || i >= r.w * (r.h - 1) || i % r.w === 0 || i % r.w === r.w - 1;
        return { name, open: open.length, floor: r.floor.length, atEdge: open.filter(edge).length };
    }));
    for (const { name, open: cells, floor, atEdge } of rooms) {
        expect(atEdge, name).toBe(0);
        expect(floor, name).toBe(cells);
        expect(floor, name).toBeLessThanOrEqual(31);
    }
});

test('every room can be loaded in exactly its aim', async ({ page }) => {
    const rooms = await page.evaluate(() => ROOMS.map(({ name, plan, aim: target }) => {
        const r = makeRoom(plan);
        const way = solve(r, r.start);
        const end = way.reduce((at, dir) => stepFrom(r, at, dir), r.start);
        return { name, target, steps: way.length, loaded: isLoaded(r, end), at: isLoaded(r, r.start) };
    }));
    for (const { name, target, steps, loaded, at } of rooms) {
        expect(steps, name).toBe(target);
        expect(loaded, name).toBe(true);
        expect(at, name).toBe(false);
    }
});

test('the solver agrees with a plain search written another way', async ({ page }) => {
    const results = await page.evaluate(() => [4, 5, 6, 7].map((n) => {
        const r = makeRoom(ROOMS[n - 1].plan);
        // No bit sets and no dead cells: rounds of positions kept as text.
        let round = [r.start];
        const seen = new Set([JSON.stringify([r.start.noah, r.start.crates])]);
        for (let steps = 0; round.length; steps++) {
            if (round.some((p) => isLoaded(r, p))) return [steps, solve(r, r.start).length];
            const next = [];
            for (const p of round) {
                for (const dir of DIRS) {
                    const q = stepFrom(r, p, dir);
                    if (!q) continue;
                    const key = JSON.stringify([q.noah, q.crates]);
                    if (!seen.has(key)) { seen.add(key); next.push(q); }
                }
            }
            round = next;
        }
        return null;
    }));
    for (const [plain, fast] of results) expect(fast).toBe(plain);
});

test('the solver knows when a room can no longer be loaded', async ({ page }) => {
    expect(await solveIt(page, ['#####', '#$ .#', '#  @#', '#####'])).toBeNull(); // a corner
    expect(await solveIt(page, ['######', '#$$ .#', '#@  .#', '######'])).toBeNull(); // a pair on the wall
    expect(await solveIt(page, ['######', '#@$ .#', '######'])).toEqual(['right', 'right']);
});

test('dead cells are those no crate can leave for a mark', async ({ page }) => {
    const dead = await page.evaluate(() => {
        const r = makeRoom(['#####', '#  .#', '# $ #', '#@  #', '#####']);
        return [...r.dead].sort((a, b) => a - b);
    });
    expect(dead).toEqual([6, 11, 16, 17, 18]); // the left side and the bottom
});
