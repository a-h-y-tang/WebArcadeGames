// The rules, the solver and the twelve courses, without the page around them.
const { test, expect } = require('@playwright/test');
const { open, get } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

test.describe('courses', () => {
    test('there are twelve, each with a name, a verse and a reference', async ({ page }) => {
        const list = await get(page, () => COURSES);
        expect(list).toHaveLength(12);
        expect(new Set(list.map((c) => c.name)).size).toBe(12);
        for (const c of list) {
            expect(c.verse.length).toBeGreaterThan(15);
            expect(c.ref).toMatch(/^(Ezra|Haggai|Zechariah) \d+:\d+$/);
        }
    });

    test('every start is a legal building with every stone once, and not finished', async ({ page }) => {
        const starts = await get(page, () => COURSES.map((c) => ({ n: c.stones, places: c.places, pegs: startPegs(c) })));
        for (const s of starts) {
            expect(s.pegs).toHaveLength(s.places);
            expect(s.pegs.flat().sort((a, b) => a - b)).toEqual(Array.from({ length: s.n }, (_, i) => i + 1));
            for (const p of s.pegs) expect(p).toEqual([...p].sort((a, b) => b - a));
            expect(s.pegs[s.places - 1].length).toBeLessThan(s.n);
        }
    });

    test('the shortest way of each course is known and playable', async ({ page }) => {
        const pars = await get(page, () => COURSES.map((c) => createSolver(c).distance(startPegs(c))));
        expect(pars).toEqual([7, 13, 15, 13, 19, 26, 31, 17, 21, 45, 57, 33]);
    });

    test('some courses add a fourth place, some limit the roads, some start half carried', async ({ page }) => {
        const c = await get(page, () => COURSES.map(({ places, road, start }) => ({ places, road, start: !!start })));
        expect(c.filter((x) => x.places === 4).length).toBeGreaterThanOrEqual(3);
        expect(c.some((x) => x.road === 'next')).toBe(true);
        expect(c.some((x) => x.road === 'round')).toBe(true);
        expect(c.some((x) => x.start)).toBe(true);
    });
});

test.describe('roads', () => {
    test('open roads join every place to every other', async ({ page }) => {
        expect(await get(page, () => [hasRoad('open', 3, 0, 2), hasRoad('open', 3, 2, 0), hasRoad('open', 3, 1, 1)]))
            .toEqual([true, true, false]);
    });
    test('the next-place road joins neighbours only', async ({ page }) => {
        expect(await get(page, () => [hasRoad('next', 3, 0, 1), hasRoad('next', 3, 1, 0), hasRoad('next', 3, 0, 2)]))
            .toEqual([true, true, false]);
    });
    test('the ring road goes one way round', async ({ page }) => {
        expect(await get(page, () => [hasRoad('round', 3, 0, 1), hasRoad('round', 3, 2, 0), hasRoad('round', 3, 1, 0), hasRoad('round', 3, 0, 2)]))
            .toEqual([true, true, false, false]);
    });
    test('places off the board have no road', async ({ page }) => {
        expect(await get(page, () => [hasRoad('open', 3, 0, 3), hasRoad('open', 3, -1, 0)])).toEqual([false, false]);
    });
});

test.describe('solver', () => {
    test('a full stack of n stones takes 2^n - 1 moves', async ({ page }) => {
        const d = await get(page, () => [1, 2, 3, 4, 5, 6, 7, 8].map((stones) => {
            const c = { places: 3, stones, road: 'open' };
            return createSolver(c).distance(startPegs(c));
        }));
        expect(d).toEqual([1, 3, 7, 15, 31, 63, 127, 255]);
    });

    test('a finished building is 0 moves away and has no next move', async ({ page }) => {
        expect(await get(page, () => {
            const s = createSolver({ places: 3, stones: 3, road: 'open' });
            return [s.distance([[], [], [3, 2, 1]]), s.next([[], [], [3, 2, 1]])];
        })).toEqual([0, null]);
    });

    test('on every course, following next() from the start arrives in exactly par moves', async ({ page }) => {
        const ok = await get(page, () => COURSES.map((c) => {
            const s = createSolver(c);
            const p = startPegs(c);
            const par = s.distance(p);
            let n = 0;
            for (let m = s.next(p); m; m = s.next(p)) {
                if (!isLegal(p, m[0], m[1], c.road) || n > par) return false;
                p[m[1]].push(p[m[0]].pop());
                n++;
            }
            return n === par && p[c.places - 1].length === c.stones;
        }));
        expect(ok).toEqual(Array(12).fill(true));
    });
});

test.describe('points', () => {
    test('par earns 1000 and extra moves earn less', async ({ page }) => {
        expect(await get(page, () => [
            coursePoints({ par: 15, moves: 15, hints: 0, restarts: 0 }),
            coursePoints({ par: 15, moves: 30, hints: 0, restarts: 0 }),
        ])).toEqual([1000, 500]);
    });
    test('hints cost 50, restarts 100, and a finished course is never worth less than 100', async ({ page }) => {
        expect(await get(page, () => [
            coursePoints({ par: 15, moves: 15, hints: 1, restarts: 0 }),
            coursePoints({ par: 15, moves: 15, hints: 0, restarts: 2 }),
            coursePoints({ par: 15, moves: 400, hints: 9, restarts: 9 }),
        ])).toEqual([950, 800, 100]);
    });
});
