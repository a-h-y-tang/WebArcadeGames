// The rules, the solver, the hints and every board.
const { test, expect } = require('@playwright/test');
const { open } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

test.describe('every board', () => {
    test('there are twelve, each with its own name and a verse', async ({ page }) => {
        const info = await page.evaluate(() => LEVELS.map(({ name, verse, ref }) => ({ name, verse, ref })));
        expect(info).toHaveLength(12);
        expect(new Set(info.map((i) => i.name)).size).toBe(12);
        for (const { verse, ref } of info) {
            expect(verse.length).toBeGreaterThan(20);
            expect(ref).toMatch(/^[A-Z][a-z]+ \d+:\d+$/);
        }
    });

    test('is square, and no two houses touch', async ({ page }) => {
        const bad = await page.evaluate(() => LEVELS.flatMap((lv, i) => {
            const b = parseLevel(lv);
            const out = lv.map.every((row) => row.length === lv.map.length && /^[1-9.]+$/.test(row)) ? [] : [`${i + 1}: map`];
            if (b.pairs.some((p) => !p.cells.length)) out.push(`${i + 1}: touching`);
            return out;
        }));
        expect(bad).toEqual([]);
    });

    test('has exactly one answer, and the answer keeps every rule', async ({ page }) => {
        const got = await page.evaluate(() => LEVELS.map((lv) => {
            const b = parseLevel(lv);
            const all = solutions(b, 2);
            const [a] = all;
            // Checked here by hand, not with the game's own isSolved().
            const sums = b.houses.map(() => 0);
            const used = new Map();
            let fair = true;
            b.pairs.forEach((p, i) => {
                if (a[i] < 0 || a[i] > lv.most) fair = false;
                sums[p.a] += a[i];
                sums[p.b] += a[i];
                if (a[i]) for (const cell of p.cells) { if (used.has(cell)) fair = false; used.set(cell, i); }
            });
            const group = b.houses.map((_, h) => h);
            const root = (h) => (group[h] === h ? h : root(group[h]));
            b.pairs.forEach((p, i) => { if (a[i]) group[root(p.a)] = root(p.b); });
            return [all.length, fair, sums.every((n, h) => n === b.houses[h].need), new Set(group.map((_, h) => root(h))).size];
        }));
        expect(got).toEqual(Array(12).fill([1, true, true, 1]));
    });

    test('the solver agrees with trying everything, on small random boards', async ({ page }) => {
        const wrong = await page.evaluate(() => {
            let seed = 11;
            const roll = (n) => { seed = (seed * 48271) % 2147483647; return Math.floor((seed / 2147483647) * n); };
            const counts = new Set();
            for (let t = 0; t < 400; t++) {
                // Boards with two answers are rare, so one is put in by hand.
                const map = t === 0 ? ['3.3', '...', '3.3'] : Array.from({ length: 5 }, (_, r) => Array.from({ length: 5 }, (_, c) => (
                    (r + c) % 2 === 0 && roll(2) ? String(1 + roll(3)) : '.')).join(''));
                const b = parseLevel({ map, most: 2 });
                if (t % 2) { // half the boards are made from cords, so that they have an answer
                    const c = noCords(b);
                    c.forEach((_, i) => { if (!isCrossed(b, c, i) && roll(4)) c[i] = 1 + roll(2); });
                    b.houses.forEach((house, h) => { house.need = cordsAt(b, c, h); });
                    if (b.houses.some((house) => !house.need)) continue;
                }
                if (b.houses.length < 2 || b.pairs.length > 8) continue;
                let n = 0;
                for (let code = 0; code < 3 ** b.pairs.length; code++) {
                    const a = b.pairs.map((_, p) => Math.floor(code / 3 ** p) % 3);
                    if (a.every((k, p) => !k || !isCrossed(b, a, p)) && isSolved(b, a)) n++;
                }
                counts.add(Math.min(n, 2));
                if (solutions(b, 1000).length !== n) return `${map.join('/')}: ${n}`;
            }
            return counts.size === 3 ? '' : `only boards with ${[...counts]} answers were tried`;
        });
        expect(wrong).toBe('');
    });

    test('boards grow, and three cords come in at the ninth', async ({ page }) => {
        const got = await page.evaluate(() => LEVELS.map((lv) => {
            const b = parseLevel(lv);
            return { most: lv.most, houses: b.houses.length, threes: solutions(b)[0].includes(3) };
        }));
        expect(got.map((g) => g.most)).toEqual([...Array(8).fill(2), ...Array(4).fill(3)]);
        expect(got.slice(8).every((g) => g.threes)).toBe(true);
        expect(got[0].houses).toBe(4);
        expect(got[11].houses).toBeGreaterThan(20);
    });
});

test.describe('hints', () => {
    test('following them solves every board in par, each step a right one', async ({ page }) => {
        const got = await page.evaluate(() => LEVELS.map((lv) => {
            const b = parseLevel(lv);
            const [a] = solutions(b);
            const c = noCords(b);
            let steps = 0;
            for (let h = nextHint(b, c, a); h && steps < 99; h = nextHint(b, c, a)) {
                c[h.pair] += h.change;
                steps++;
                if (c[h.pair] > a[h.pair]) return 'wrong step';
            }
            return isSolved(b, c) && steps === parOf(b);
        }));
        expect(got).toEqual(Array(12).fill(true));
    });

    test('when it names a house, that house alone proves the cord', async ({ page }) => {
        // For such a hint, no way at all of filling that one house leaves the pair as it is.
        const bad = await page.evaluate(() => LEVELS.flatMap((lv, i) => {
            const b = parseLevel(lv);
            const [a] = solutions(b);
            const c = noCords(b);
            const out = [];
            for (let h = nextHint(b, c, a); h; h = nextHint(b, c, a)) {
                if (h.house >= 0) {
                    const others = b.pairsOf[h.house].filter((p) => p !== h.pair && !isCrossed(b, c, p));
                    const most = others.reduce((sum, p) => {
                        const { a: x, b: y } = b.pairs[p];
                        const far = x === h.house ? y : x;
                        return sum + Math.min(lv.most - c[p], b.houses[far].need - cordsAt(b, c, far));
                    }, 0);
                    if (b.houses[h.house].need - cordsAt(b, c, h.house) <= most) out.push([i, h]);
                }
                c[h.pair] += h.change;
            }
            return out;
        }));
        expect(bad).toEqual([]);
    });

    test('a cord too many is pointed out first', async ({ page }) => {
        const got = await page.evaluate(() => {
            const b = parseLevel(LEVELS[0]);
            return nextHint(b, [2, 0, 0, 0], solutions(b)[0]);
        });
        expect(got).toMatchObject({ pair: 0, change: -1 });
    });
});

test.describe('tying cords', () => {
    test('a press goes none, one, two and back to none, a move each', async ({ page }) => {
        const got = await page.evaluate(() => {
            loadLevel(0);
            return [1, 2, 3].map(() => { tie(0); return [cords[0], moves]; });
        });
        expect(got).toEqual([[1, 1], [2, 2], [0, 3]]);
    });

    test('from the ninth board it goes up to three', async ({ page }) => {
        const got = await page.evaluate(() => {
            loadLevel(8);
            return [1, 2, 3, 4].map(() => { tie(0); return cords[0]; });
        });
        expect(got).toEqual([1, 2, 3, 0]);
    });

    test('a cord that would cross another is refused, said so, and costs nothing', async ({ page }) => {
        const got = await page.evaluate(() => {
            loadLevel(2);
            const p = board.crossings.findIndex((x) => x.length);
            const [q] = board.crossings[p];
            tie(q);
            return [tie(p), cords[p], moves];
        });
        expect(got).toEqual([false, 0, 1]);
        await expect(page.locator('#message')).toContainText(/cross/i);
    });

    test('once the cord in the way is gone, it can be tied', async ({ page }) => {
        const got = await page.evaluate(() => {
            loadLevel(2);
            const p = board.crossings.findIndex((x) => x.length);
            tie(board.crossings[p][0]);
            undo();
            return tie(p);
        });
        expect(got).toBe(true);
    });

    test('all numbers right but in two groups is not solved, and it says why', async ({ page }) => {
        const got = await page.evaluate(() => {
            loadLevel(0);
            const top = pairBetween(board, 0, 1);
            const bottom = pairBetween(board, 2, 3);
            for (const p of [top, top, bottom, bottom]) tie(p);
            return [allFilled(board, cords), state];
        });
        expect(got).toEqual([true, 'playing']);
        await expect(page.locator('#message')).toContainText(/not all joined into one/i);
    });

    test('houses that do not face each other cannot be joined', async ({ page }) => {
        expect(await page.evaluate(() => { loadLevel(0); return [pairBetween(board, 0, 3), tie(-1), moves]; })).toEqual([-1, false, 0]);
    });

    test('nothing can be tied once the board is solved', async ({ page }) => {
        expect(await page.evaluate(() => {
            loadLevel(0);
            answer.forEach((n, p) => { if (n) tie(p); });
            return [state, tie(0), undo(), moves];
        })).toEqual(['solved', false, false, 4]);
    });

    test('undo takes back one press at a time, but moves stay counted', async ({ page }) => {
        const got = await page.evaluate(() => {
            loadLevel(0);
            for (const p of [0, 0, 0, 1]) tie(p);
            const seen = [];
            while (undo()) seen.push([...cords]);
            return [seen, moves];
        });
        expect(got).toEqual([[[0, 0, 0, 0], [2, 0, 0, 0], [1, 0, 0, 0], [0, 0, 0, 0]], 4]);
    });
});
