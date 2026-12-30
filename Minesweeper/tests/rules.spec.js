const { test, expect } = require('@playwright/test');
const { GAME_URL } = require('./helpers');

test.describe('Wheat and Tares: rules', () => {
    test.beforeEach(async ({ page }) => { await page.goto(GAME_URL); });

    /** A 5 by 5 plot with tares at the squares listed, run through `fn`. */
    const onPlot = (page, tares, fn) => page.evaluate(([list, body]) => {
        const plot = newPlot({ w: 5, h: 5, tares: list.length });
        setTares(plot, list);
        return (0, eval)(`(${body})`)(plot);
    }, [tares, fn.toString()]);

    test('each square counts the tares in the squares around it', async ({ page }) => {
        const near = await onPlot(page, [0, 1, 6], (p) => p.near);
        expect(near.slice(0, 15)).toEqual([2, 2, 2, 0, 0, 3, 2, 2, 0, 0, 1, 1, 1, 0, 0]);
    });

    test('a number opens alone; an empty square opens its surroundings', async ({ page }) => {
        expect(await onPlot(page, [0], (p) => gather(p, 6))).toEqual([6]);
        expect(await onPlot(page, [0], (p) => gather(p, 24).length)).toBe(24);
        expect(await onPlot(page, [0], (p) => { gather(p, 24); return isCleared(p); })).toBe(true);
    });

    test('opening does not wrap round the edges', async ({ page }) => {
        // Tares down column 3 wall off column 4.
        const opened = await onPlot(page, [3, 8, 13, 18, 23], (p) => gather(p, 0).sort((a, b) => a - b));
        expect(opened).toEqual([0, 1, 2, 5, 6, 7, 10, 11, 12, 15, 16, 17, 20, 21, 22]);
    });

    test('a marked square is never opened, not even by its neighbours', async ({ page }) => {
        const got = await onPlot(page, [0], (p) => { p.mark[12] = true; gather(p, 12); gather(p, 24); return [p.open[12], isCleared(p)]; });
        expect(got).toEqual([false, false]);
    });

    test('a number with all its marks opens the rest around it', async ({ page }) => {
        const got = await onPlot(page, [0, 4], (p) => {
            gather(p, 6);
            const before = gather(p, 6);
            p.mark[0] = true;
            return [before, gather(p, 6).length > 0, p.open[4], rootedUp(p)];
        });
        expect(got).toEqual([[], true, false, -1]);
    });

    test('a number with its marks in the wrong place roots up a tare', async ({ page }) => {
        const got = await onPlot(page, [0], (p) => { gather(p, 6); p.mark[1] = true; gather(p, 6); return rootedUp(p); });
        expect(got).toBe(0);
    });

    test('the field is sown only when the first square is gathered, clear of it and its neighbours', async ({ page }) => {
        const bad = await page.evaluate(() => {
            const wrong = [];
            for (const field of FIELDS) {
                for (let n = 0; n < 8; n++) {
                    const plot = newPlot(field);
                    if (plot.tare) wrong.push('sown early');
                    const first = Math.floor(Math.random() * field.w * field.h);
                    gather(plot, first);
                    if (plot.tare.filter(Boolean).length !== field.tares) wrong.push(`${field.name}: count`);
                    if ([first, ...around(plot)[first]].some((i) => plot.tare[i])) wrong.push(`${field.name}: first`);
                }
            }
            return wrong;
        });
        expect(bad).toEqual([]);
    });

    test('a marked first square neither opens nor sows the field', async ({ page }) => {
        expect(await page.evaluate(() => {
            const plot = newPlot(FIELDS[0]);
            plot.mark[10] = true;
            return [gather(plot, 10), plot.tare];
        })).toEqual([[], null]);
    });

    test('every field can be cleared by following hints, which are never wrong', async ({ page }) => {
        const bad = await page.evaluate(() => {
            const wrong = [];
            FIELDS.forEach((field, f) => {
                for (let n = 0; n < 5; n++) {
                    const plot = newPlot(field);
                    gather(plot, Math.floor(Math.random() * field.w * field.h));
                    while (!isCleared(plot)) {
                        const hint = findHint(plot);
                        if (!hint) { wrong.push(`field ${f + 1}: stuck`); break; }
                        if (plot.tare[hint.square]) { wrong.push(`field ${f + 1}: led to a tare`); break; }
                        if (!hint.why.every((i) => plot.open[i])) wrong.push(`field ${f + 1}: covered reason`);
                        gather(plot, hint.square);
                    }
                }
            });
            return wrong;
        });
        expect(bad).toEqual([]);
    });

    test('what is deduced holds in every layout that fits the numbers', async ({ page }) => {
        const wrong = await page.evaluate(() => {
            const bad = [];
            for (let n = 0; n < 60; n++) {
                const plot = newPlot({ w: 4, h: 4, tares: 3 });
                const squares = [...Array(16).keys()].sort(() => Math.random() - 0.5);
                setTares(plot, squares.slice(0, 3));
                squares.slice(3, 9).forEach((i) => { plot.open[i] = true; });
                const { safe, tares } = deduce(plot);
                // Try every way to place three tares in the covered squares.
                const covered = squares.filter((i) => !plot.open[i]);
                for (const a of covered) for (const b of covered) for (const c of covered) {
                    if (!(a < b && b < c)) continue;
                    const other = newPlot({ w: 4, h: 4, tares: 3 });
                    setTares(other, [a, b, c]);
                    if (plot.open.some((open, i) => open && other.near[i] !== plot.near[i])) continue;
                    if ([...safe.keys()].some((i) => other.tare[i]) || [...tares.keys()].some((i) => !other.tare[i])) bad.push([a, b, c]);
                }
            }
            return bad;
        });
        expect(wrong).toEqual([]);
    });

    test('hints ignore marks, which may be wrong', async ({ page }) => {
        const got = await onPlot(page, [0], (p) => { p.open[6] = true; p.open[1] = true; p.open[5] = true; p.mark[2] = true; return deduce(p).tares.has(2); });
        expect(got).toBe(false);
    });

    test('twelve fields, each with a verse, and none easier than the one before', async ({ page }) => {
        const fields = await page.evaluate(() => FIELDS);
        expect(fields).toHaveLength(12);
        expect(fields[3]).toMatchObject({ w: 9, h: 9, tares: 10 }); // the board of the first version
        for (const f of fields) for (const key of ['name', 'ref', 'verse']) expect(f[key], f.name).toBeTruthy();
        for (let i = 1; i < 12; i++) {
            expect(fields[i].tares).toBeGreaterThan(fields[i - 1].tares - 1);
            expect(fields[i].w * fields[i].h).toBeGreaterThanOrEqual(fields[i - 1].w * fields[i - 1].h);
        }
        expect(new Set(fields.map((f) => f.name)).size).toBe(12);
    });
});
