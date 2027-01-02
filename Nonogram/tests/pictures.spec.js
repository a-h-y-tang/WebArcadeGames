// The pictures, the clues and the reasoning behind hints.
const { test, expect } = require('@playwright/test');
const { open, start, board, usePicture } = require('./helpers');
const { countSolutions, cluesOf, placements } = require('./clue-solver');

test.beforeEach(async ({ page }) => { await open(page); });

test.describe('clues', () => {
    test('count the runs of filled squares, in order', async ({ page }) => {
        const clues = await page.evaluate(() => ['##.#', '...', '###', '.#.#.', '#'].map((s) => clueOf([...s].map((c) => c === '#'))));
        expect(clues).toEqual([[2, 1], [0], [3], [1, 1], [1]]);
    });

    test('are read from the picture, along and down', async ({ page }) => {
        const clues = await page.evaluate(() => {
            const { size, rows, cols, total } = mapPicture({ rows: ['##.', '#..', '#.#'] });
            return { size, rows, cols, total };
        });
        expect(clues).toEqual({ size: 3, rows: [[2], [1], [1, 1]], cols: [[3], [1], [1]], total: 5 });
    });
});

test.describe('the eighteen pictures', () => {
    test('each has its own name, a verse, a reference and a square board', async ({ page }) => {
        const pictures = await page.evaluate(() => PICTURES);
        expect(pictures).toHaveLength(18);
        expect(new Set(pictures.map((p) => p.name)).size).toBe(18);
        for (const { name, verse, ref, rows } of pictures) {
            expect(verse.length, name).toBeGreaterThan(20);
            expect(ref, name).toMatch(/^(\d )?[A-Z][a-z]+ \d+:\d+$/);
            expect([5, 10, 15], name).toContain(rows.length);
            for (const row of rows) expect(row, name).toMatch(new RegExp(`^[.#]{${rows.length}}$`));
        }
    });

    test('never get smaller, and keep the twelve older names', async ({ page }) => {
        const pictures = await page.evaluate(() => PICTURES.map((p) => [p.name, p.rows.length]));
        const sizes = pictures.map(([, size]) => size);
        expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
        expect(pictures.map(([name]) => name)).toEqual(expect.arrayContaining([
            'Lamp', 'Cross', 'Star', 'Fish', 'Dove', 'New Heart', 'Crown', 'Harp', 'Lost Sheep', 'Anchor', 'The Ark', 'Rainbow',
        ]));
    });

    test('each has exactly one answer', async ({ page }) => {
        for (const { name, rows } of await page.evaluate(() => PICTURES)) {
            const { rowClues, colClues } = cluesOf(rows);
            expect(countSolutions(rowClues, colClues), name).toBe(1);
        }
    });

    test('each can be finished by hints alone, which never guess or go wrong, and pays nothing', async ({ page }) => {
        const results = await page.evaluate(() => PICTURES.map((p, i) => {
            startJourney(i + 1);
            for (let n = 0; n < 200 && state === 'playing'; n++) {
                giveHint();
                if (cells.some((c, j) => c !== EMPTY && (c === FILLED) !== map.filled[j])) return [p.name, 'wrong'];
            }
            return [p.name, earned && earned.total];
        }));
        expect(results.filter(([, total]) => total !== 0)).toEqual([]);
    });
});

test.describe('reasoning about a line', () => {
    test('proves exactly what every way of laying the runs agrees on', async ({ page }) => {
        // Checked against a plain list of every way, for many lines part done.
        const cases = [];
        let seed = 7;
        const random = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
        for (let k = 0; k < 400; k++) {
            const width = 5 + random(8);
            const truth = Array.from({ length: width }, () => random(5) > 1);
            const line = truth.map((f) => (random(3) ? 0 : f ? 1 : 2));
            const runs = truth.map((f) => (f ? '#' : '.')).join('').split('.').filter(Boolean).map((r) => r.length);
            const clue = runs.length ? runs : [0];
            const ways = placements(clue, width).filter((w) => w.every((f, i) => !line[i] || (line[i] === 1) === f));
            const want = line.map((_, i) => (ways.every((w) => w[i]) ? 1 : ways.every((w) => !w[i]) ? 2 : 0));
            cases.push({ line, clue, want });
        }
        const got = await page.evaluate((list) => list.map(({ line, clue }) => proveLine(line, clue)), cases);
        expect(got).toEqual(cases.map((c) => c.want));
    });

    test('says when a line cannot be right', async ({ page }) => {
        expect(await page.evaluate(() => [proveLine([1, 2, 1, 0], [3]), proveLine([1, 0, 0], [0])])).toEqual([null, null]);
    });
});

test.describe('hints', () => {
    test('settle one line, ring what they set and say why', async ({ page }) => {
        await start(page);
        await page.locator('#btn-hint').click();
        await expect(page.locator('#status')).toHaveText('Row 5 (5): there is only one way to lay its runs.');
        expect(await board(page)).toBe(`${'.'.repeat(20)}#####`);
        expect(await page.evaluate(() => [hints, given.size, ringed])).toEqual([1, 5, [20, 21, 22, 23, 24]]);
        await page.evaluate(() => use(() => toggleCross(0)));
        await expect(page.locator('#status')).not.toContainText('Row 5');
        expect(await page.evaluate(() => ringed)).toEqual([]);
    });

    test('say so when a line is only partly settled', async ({ page }) => {
        await usePicture(page, '.###.', '.....', '.....', '.....', '.....');
        await page.evaluate(() => { for (let i = 5; i < 25; i++) toggleCross(i); for (const i of [0, 1, 3, 4]) cells[i] = EMPTY; });
        const text = await page.evaluate(() => hintText({ kind: 'line', row: true, index: 0, set: [2], whole: false }));
        expect(text).toBe('Row 1 (3): however its runs are laid, the ringed squares come out the same.');
    });

    test('first take away whatever is wrong', async ({ page }) => {
        await start(page);
        await page.evaluate(() => { toggleFill(0); toggleFill(2); toggleCross(20); toggleCross(1); });
        await page.keyboard.press('h');
        await expect(page.locator('#status')).toHaveText('Something was not right, and has been taken away.');
        expect(await board(page)).toBe(`.x#${'.'.repeat(22)}`);
    });

    test('can be undone, but are still paid for', async ({ page }) => {
        await start(page);
        await page.evaluate(() => { giveHint(); undo(); });
        expect(await page.evaluate(() => [cells.every((c) => c === EMPTY), hints, given.size])).toEqual([true, 1, 5]);
    });
});
