// The twelve waters, and the other crew.
const { test, expect } = require('@playwright/test');
const { open } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

test('there are twelve waters, each with its own name and verse', async ({ page }) => {
    const waters = await page.evaluate(() => WATERS);
    expect(waters).toHaveLength(12);
    expect(new Set(waters.map((w) => w.name)).size).toBe(12);
    expect(new Set(waters.map((w) => w.verse)).size).toBe(12);
    for (const w of waters) expect(w.ref).toMatch(/^[1-3]?\s?[A-Z][a-z]+ \d+:\d+$/);
});

test('rocks come with water 5, two nets with water 9, and the other crew only gets sharper within a stage', async ({ page }) => {
    const waters = await page.evaluate(() => WATERS);
    waters.forEach((w, i) => {
        expect(w.rocks > 0, `rocks on ${i + 1}`).toBe(i >= 4 && i < 8 || i >= 10);
        expect(w.nets, `nets on ${i + 1}`).toBe(i >= 8 ? 2 : 1);
        if (i % 4) expect(w.eye, `eye on ${i + 1}`).toBeGreaterThan(waters[i - 1].eye);
    });
});

test('both crews have the same shoals and the same rocks', async ({ page }) => {
    expect(await page.evaluate(() => {
        startGame(7);
        return JSON.stringify(mine.rock) === JSON.stringify(theirs.rock)
            && mine.rock.flat().filter(Boolean).length === WATERS[6].rocks
            && mine.shoals.map((s) => s.size).join() === theirs.shoals.map((s) => s.size).join();
    })).toBe(true);
});

test('the other crew sees only what has been cast for, never where your shoals lie', async ({ page }) => {
    expect(await page.evaluate(() => {
        const at = (r) => {
            const b = newBoard({ size: 8, shoals: [3, 2] }, []);
            lay(b, 0, r, 0, true);
            lay(b, 1, 7, 0, true);
            castAt(b, 7, 0);
            castAt(b, 4, 4);
            return JSON.stringify(look(b));
        };
        return at(0) === at(2);
    })).toBe(true);
});

test('with a fish found it casts beside it, and along the line once it has two', async ({ page }) => {
    const seen = await page.evaluate(() => {
        const next = (casts, eye) => {
            const b = newBoard({ size: 8, shoals: [4] }, []);
            lay(b, 0, 3, 2, true);
            for (const [r, c] of casts) castAt(b, r, c);
            const { r, c } = choose(look(b), eye);
            return `${r}${c}`;
        };
        const many = (casts, eye) => [...new Set(Array.from({ length: 80 }, () => next(casts, eye)))].sort();
        return { sharp: many([[3, 3]], 1), dull: many([[3, 3]], 0), line: many([[3, 3], [3, 4]], 1), end: many([[3, 3], [3, 4], [3, 5], [3, 6]], 1) };
    });
    for (const spot of [...seen.sharp, ...seen.dull]) expect(['23', '43', '32', '34']).toContain(spot);
    expect(seen.dull).toHaveLength(4);
    expect(seen.line.every((s) => s === '32' || s === '35')).toBe(true);
    expect(seen.end).toEqual(['32']);
});

test('it never casts where it cannot: a whole game on every water, at every sharpness', async ({ page }) => {
    expect(await page.evaluate(() => WATERS.every((_, i) => [0, 0.5, 1].every((eye) => {
        startGame(i + 1);
        while (!allFound(theirs)) {
            const { r, c } = choose(look(theirs), eye);
            if (!castAt(theirs, r, c)) return false;
        }
        return true;
    })))).toBe(true);
});

test('a sharper crew needs fewer casts', async ({ page }) => {
    const mean = await page.evaluate(() => {
        const run = (eye) => {
            let casts = 0;
            for (let n = 0; n < 60; n++) {
                startGame(6);
                while (!allFound(theirs)) {
                    const { r, c } = choose(look(theirs), eye);
                    castAt(theirs, r, c);
                    casts++;
                }
            }
            return casts / 60;
        };
        return [run(0), run(1)];
    });
    expect(mean[1]).toBeLessThan(mean[0] - 5);
});
