const { test, expect } = require('@playwright/test');
const { open, SQUARE } = require('./helpers');

test.beforeEach(({ page }) => open(page));

const count = (page, dots, lines) => page.evaluate(([d, l]) => countCrossings(d.map(([x, y]) => ({ x, y })), l).count, [dots, lines]);

for (const [what, dots, lines, want] of [
    ['the diagonals of a square', SQUARE, [[0, 2], [1, 3]], 1],
    ['its opposite sides', SQUARE, [[0, 1], [2, 3]], 0],
    ['sides that share a corner', SQUARE, [[0, 1], [1, 2]], 0],
    ['diagonals and a side', SQUARE, [[0, 2], [1, 3], [0, 1]], 1],
    ['a dot on a line it is not joined to', [[100, 100], [500, 100], [300, 100], [300, 400]], [[0, 1], [2, 3]], 1],
    ['lines in a row that do not meet', [[100, 100], [200, 100], [300, 100], [400, 100]], [[0, 1], [2, 3]], 0],
    ['lines from one dot, one lying along the other', [[100, 100], [300, 100], [500, 100]], [[0, 1], [0, 2]], 1],
    ['lines from one dot in opposite directions', [[300, 100], [100, 100], [500, 100]], [[0, 1], [0, 2]], 0],
    ['two joined dots on the same spot, and a third', [[100, 100], [100, 100], [500, 100]], [[0, 1], [0, 2], [1, 2]], 3],
]) {
    test(`crossings: ${what}`, async ({ page }) => {
        expect(await count(page, dots, lines)).toBe(want);
    });
}

test('each line is told how many it crosses', async ({ page }) => {
    const each = await page.evaluate((d) => countCrossings(d.map(([x, y]) => ({ x, y })), [[0, 2], [1, 3], [0, 1]]).each, SQUARE);
    expect(each).toEqual([1, 1, 0]);
});

// An independent check of every net: lines are crossed here by solving for the point where
// they meet, which shares nothing with the game's own test.
function meets([a, b], [c, d]) {
    const den = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x);
    if (!den) return false;
    const t = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / den;
    const u = ((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) / den;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}
function crossings(dots, lines) {
    let n = 0;
    lines.forEach((p, i) => lines.slice(i + 1).forEach((q) => {
        if (!p.some((end) => q.includes(end)) && meets(p.map((k) => dots[k]), q.map((k) => dots[k]))) n++;
    }));
    return n;
}

test('there are twelve nets, each tangled, whole and with an answer', async ({ page }) => {
    const nets = await page.evaluate(() => NETS.map((plan) => ({ ...buildNet(plan), plan })));
    expect(nets).toHaveLength(12);
    expect(new Set(nets.map(({ plan }) => plan.name)).size).toBe(12);
    nets.forEach(({ start, answer, lines, plan }, i) => {
        const which = `net ${i + 1}`;
        expect(start.length, which).toBe(plan.dots);
        expect(answer.length, which).toBe(plan.dots);
        expect(lines.length, which).toBe(plan.lines || 3 * plan.dots - 6);
        expect(new Set(lines.map(String)).size, which).toBe(lines.length);
        expect(crossings(start, lines), which).toBeGreaterThan(2);
        expect(crossings(answer, lines), which).toBe(0);
        for (const { x, y } of [...start, ...answer]) {
            expect(Number.isInteger(x) && Number.isInteger(y), which).toBe(true);
            expect(Math.min(x, y), which).toBeGreaterThanOrEqual(60);
            expect(Math.max(x, y), which).toBeLessThanOrEqual(540);
        }
        const joined = new Set([0]);
        for (const dot of joined) lines.filter((l) => l.includes(dot)).flat().forEach((end) => joined.add(end));
        expect(joined.size, which).toBe(plan.dots);
        for (let d = 0; d < plan.dots; d++) expect(lines.filter((l) => l.includes(d)).length, which).toBeGreaterThan(1);
    });
});

// Where the older game laid the first and last dot of its four nets, and the last line it joined.
const OLD_NETS = [
    [{ x: 369, y: 267 }, { x: 250, y: 157 }, [4, 5]],
    [{ x: 198, y: 185 }, { x: 111, y: 150 }, [6, 7]],
    [{ x: 135, y: 157 }, { x: 536, y: 388 }, [8, 9]],
    [{ x: 133, y: 77 }, { x: 69, y: 181 }, [9, 11]],
];
test('the four nets of the older game are as they were', async ({ page }) => {
    const nets = await page.evaluate(() => [1, 4, 7, 9].map((n) => buildNet(NETS[n - 1])).map(({ start, lines }) => [start[0], start.at(-1), lines.at(-1)]));
    expect(nets).toEqual(OLD_NETS);
});

test('an answer leaves every dot clear of the lines it is not joined to', async ({ page }) => {
    const rooms = await page.evaluate(() => NETS.map(buildNet).map(({ answer, lines }) => Math.min(...answer.map((_, i) => roomFor(answer, lines, i)))));
    for (const room of rooms) expect(room).toBeGreaterThan(30);
});

test('the same net is the same every time', async ({ page }) => {
    const twice = await page.evaluate(() => [0, 1].map(() => JSON.stringify(NETS.map(buildNet))));
    expect(twice[0]).toBe(twice[1]);
});

test('following hints untangles every net, in no more moves than it has dots', async ({ page }) => {
    test.setTimeout(30_000);
    const runs = await page.evaluate(() => NETS.map((plan) => {
        const made = buildNet(plan);
        let dots = made.start;
        let moves = 0;
        let slowest = 0;
        while (countCrossings(dots, made.lines).count && moves < 100) {
            const from = performance.now();
            const { dot, x, y } = findHint(made, dots);
            slowest = Math.max(slowest, performance.now() - from);
            dots = dots.map((was, i) => (i === dot ? { x, y } : was));
            moves++;
        }
        return { moves, most: plan.dots, slowest };
    }));
    for (const { moves, most, slowest } of runs) {
        expect(moves).toBeLessThanOrEqual(most);
        expect(slowest).toBeLessThan(1500);
    }
});

test('a hint finishes the net at once if one move can', async ({ page }) => {
    const { hint, left } = await page.evaluate(() => {
        const made = buildNet(NETS[9]);
        const dots = [...made.answer];
        const cross = (spot) => countCrossings(dots.map((was, i) => (i === 3 ? spot : was)), made.lines).count;
        dots[3] = [[70, 70], [530, 70], [70, 530], [530, 530]].map(([x, y]) => ({ x, y })).find(cross);
        // Turned on its side, so that no dot is where the stored answer has it.
        const turned = dots.map(({ x, y }) => ({ x: y, y: SIZE - 7 - x }));
        const found = findHint(made, turned);
        turned[found.dot] = { x: found.x, y: found.y };
        return { hint: found, left: countCrossings(turned, made.lines).count };
    });
    expect(hint.isLast).toBe(true);
    expect(left).toBe(0);
});
