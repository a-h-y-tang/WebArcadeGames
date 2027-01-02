// The rules, the fields and the computer, without the page around them.
const { test, expect } = require('@playwright/test');
const { open } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

test.describe('the board', () => {
    test('has a line on every side of every box, and shares those between two', async ({ page }) => {
        expect(await page.evaluate(() => {
            const b = makeBoard(['...', '...', '...']);
            return [b.boxes.length, b.lines.length, b.sides[0], b.lines[0].boxes, b.lines[3].boxes];
        })).toEqual([9, 24, [0, 3, 12, 13], [0], [0, 3]]);
    });

    test('has no lines where no box is', async ({ page }) => {
        expect(await page.evaluate(() => {
            const b = makeBoard(['.#', '##']);
            return [b.boxes.length, b.lines.length];
        })).toEqual([1, 4]);
    });
});

test.describe('turns', () => {
    test('a line that closes nothing passes the turn', async ({ page }) => {
        expect(await page.evaluate(() => {
            const b = makeBoard(['..']);
            const start = newPosition(b);
            const next = play(b, start, 0);
            return [next.lines[0], next.turn, start.lines[0]];
        })).toEqual([1, -1, 0]);
    });

    test('closing a box claims it and keeps the turn', async ({ page }) => {
        expect(await page.evaluate(() => {
            const b = makeBoard(['..']);
            let pos = newPosition(b);
            for (const l of b.sides[0]) pos = play(b, pos, l);
            return [pos.boxes, pos.turn];
        })).toEqual([[-1, 0], -1]);
    });

    test('one line can close two boxes', async ({ page }) => {
        expect(await page.evaluate(() => {
            const b = makeBoard(['..']);
            const middle = b.sides[0].find((l) => b.sides[1].includes(l));
            let pos = newPosition(b);
            b.lines.forEach((_, l) => { if (l !== middle) pos = play(b, pos, l); });
            const mover = pos.turn;
            pos = play(b, pos, middle);
            return [pos.boxes.map((o) => o === mover), isOver(pos), winnerOf(pos) === mover];
        })).toEqual([[true, true], true, true]);
    });

    test('equal boxes are a draw', async ({ page }) => {
        expect(await page.evaluate(() => winnerOf({ boxes: [1, -1, -1, 1] }))).toBe(0);
    });
});

test.describe('the fields', () => {
    test('there are twelve, in one piece, small enough for a phone, and none can be drawn', async ({ page }) => {
        const fields = await page.evaluate(() => FIELDS.map(({ name, board }) => {
            const seen = new Set([0]);
            for (const b of seen) for (const l of board.sides[b]) for (const n of board.lines[l].boxes) seen.add(n);
            return { name, boxes: board.boxes.length, joined: seen.size === board.boxes.length, cols: board.cols, rows: board.rows };
        }));
        expect(fields).toHaveLength(12);
        expect(new Set(fields.map((f) => f.name)).size).toBe(12);
        for (const f of fields) {
            expect(f.joined, f.name).toBe(true);
            expect(f.boxes % 2, f.name).toBe(1);
            expect(f.cols).toBeLessThanOrEqual(6);
            expect(f.rows).toBeLessThanOrEqual(7);
        }
    });

    test('each has a verse, a reference and a tip', async ({ page }) => {
        expect(await page.evaluate(() => FIELDS.filter((f) => !f.verse || !/ \d+:\d+$/.test(f.ref) || !f.tip).length)).toBe(0);
    });
});

test.describe('the computer', () => {
    // A row of boxes with every side drawn but those between them and the far ends.
    const SETUP = `
        const row = (n, ...undrawn) => {
            const b = makeBoard(['.'.repeat(n)]);
            const pos = newPosition(b);
            // Up and down lines come last, n + 1 of them.
            const up = (k) => 2 * n + k;
            pos.lines = pos.lines.map((_, l) => (undrawn.some((k) => up(k) === l) ? 0 : 1));
            pos.boxes = pos.boxes.map((_, i) => (openSides(b, pos, i) ? 0 : 1));
            return { b, pos, up };
        };
        const strong = { playouts: 200 };
    `;
    const run = (page, body) => page.evaluate(`(() => { ${SETUP} ${body} })()`);

    test('takes a box that is there to be taken', async ({ page }) => {
        expect(await run(page, `
            const { b, pos, up } = row(3, 1, 3);
            return [0, 20].map((playouts) => bestLine(b, pos, { playouts }) === up(1));
        `)).toEqual([true, true]);
    });

    test('does not draw the third side of a box while another line will do', async ({ page }) => {
        expect(await run(page, `
            const b = makeBoard(['...', '...', '...']);
            let pos = newPosition(b);
            for (const l of b.sides[4].slice(0, 2)) pos = play(b, pos, l);
            const bad = b.sides[4].slice(2);
            return Array.from({ length: 60 }, () => bestLine(b, pos, { playouts: 0 })).filter((l) => bad.includes(l)).length;
        `)).toBe(0);
    });

    test('with only bad lines left, gives away the fewest boxes', async ({ page }) => {
        expect(await run(page, `
            // A chain of four boxes, and one box by itself: box 4.
            const split = makeBoard(['....#.']);
            const p = newPosition(split);
            split.lines.forEach((l, i) => { if (l.across) p.lines[i] = 1; });
            return split.lines[bestLine(split, p, { playouts: 0 })].boxes.every((x) => x === 4);
        `)).toBe(true);
    });

    test('leaves the last two boxes of a chain so as not to open the next', async ({ page }) => {
        // Two chains, of 3 and 6. The first is open: a beginner takes all three and
        // must then open the six. The strong player takes one and leaves two.
        expect(await run(page, `
            const b = makeBoard(['...#......']);
            const start = newPosition(b);
            b.lines.forEach((l, i) => { if (l.across) start.lines[i] = 1; });
            start.lines[b.lines.findIndex((l) => !l.across && l.x === 0)] = -1;
            const playOut = (skill) => {
                let pos = { ...start, turn: 1 };
                const mine = [];
                while (pos.turn === 1 && !isOver(pos)) { mine.push(bestLine(b, pos, skill)); pos = play(b, pos, mine.at(-1)); }
                return countOf(pos, 1);
            };
            return [playOut(strong), playOut({ playouts: 0 })];
        `)).toEqual([1, 3]);
    });

    test('beats the easy one on a big field, far more often than not', async ({ page }) => {
        test.setTimeout(60_000);
        const wins = await page.evaluate(() => {
            const { board } = FIELDS[4];
            let won = 0;
            for (let n = 0; n < 20; n++) {
                const strong = n % 2 ? BLUE : RED;
                let pos = newPosition(board);
                while (!isOver(pos)) pos = play(board, pos, bestLine(board, pos, pos.turn === strong ? { playouts: 10 } : { playouts: 0 }));
                if (winnerOf(pos) === strong) won++;
            }
            return won;
        });
        expect(wins).toBeGreaterThanOrEqual(14);
    });

    test('always gives a line not yet drawn, at every strength, to the end of every field', async ({ page }) => {
        test.setTimeout(60_000);
        expect(await page.evaluate(() => FIELDS.filter(({ board, skill }) => {
            let pos = newPosition(board);
            while (!isOver(pos)) {
                const l = bestLine(board, pos, { ...skill, playouts: Math.min(1, skill.playouts) });
                if (pos.lines[l] !== 0) return true;
                pos = play(board, pos, l);
            }
            return countOf(pos, BLUE) + countOf(pos, RED) !== board.boxes.length;
        }).length)).toBe(0);
    });
});
