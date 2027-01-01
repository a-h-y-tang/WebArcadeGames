// The rules: laying shoals, casting, turns, winning, losing and the score.
const { test, expect } = require('@playwright/test');
const { open, startLaid, allButOne, win, lose } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

test('a shoal lies along or down, and never off the water, on another or on a rock', async ({ page }) => {
    expect(await page.evaluate(() => {
        const b = newBoard({ size: 8, shoals: [4, 3] }, [{ r: 5, c: 5 }]);
        return {
            along: lay(b, 0, 2, 3, true),
            cells: b.shoals[0].cells,
            across: lay(b, 1, 0, 4, false),
            off: lay(b, 1, 0, 6, true),
            rock: lay(b, 1, 5, 4, true),
            down: lay(b, 1, 5, 0, false),
        };
    })).toEqual({
        along: true,
        cells: [{ r: 2, c: 3 }, { r: 2, c: 4 }, { r: 2, c: 5 }, { r: 2, c: 6 }],
        across: false, off: false, rock: false, down: true,
    });
});

test('a shoal taken up leaves its squares free', async ({ page }) => {
    expect(await page.evaluate(() => {
        const b = newBoard({ size: 8, shoals: [4, 3] }, []);
        lay(b, 0, 2, 3, true);
        takeUp(b, 0);
        return [b.shoals[0].cells.length, lay(b, 1, 2, 3, true), b.grid[2][6]];
    })).toEqual([0, true, null]);
});

test('shuffling always lays every shoal, on every water', async ({ page }) => {
    expect(await page.evaluate(() => WATERS.every((_, i) => {
        for (let n = 0; n < 25; n++) {
            startGame(i + 1);
            for (const b of [mine, theirs]) {
                shuffle(b);
                const cells = b.shoals.flatMap((s) => s.cells);
                const spots = new Set(cells.map(({ r, c }) => `${r},${c}`));
                if (cells.length !== WATERS[i].shoals.reduce((a, x) => a + x, 0) || spots.size !== cells.length) return false;
                if (cells.some(({ r, c }) => b.rock[r][c])) return false;
            }
        }
        return true;
    }))).toBe(true);
});

test('a cast finds a fish or nothing, and names the shoal when it is all found', async ({ page }) => {
    expect(await page.evaluate(() => {
        const b = newBoard({ size: 8, shoals: [2] }, [{ r: 7, c: 7 }]);
        lay(b, 0, 0, 0, true);
        return [castAt(b, 3, 3), castAt(b, 0, 0), allFound(b), castAt(b, 0, 1), allFound(b), castAt(b, 0, 0), castAt(b, 7, 7), castAt(b, 8, 0)];
    })).toEqual([
        { fish: false, whole: null }, { fish: true, whole: null }, false, { fish: true, whole: 0 }, true,
        null, null, null,
    ]);
});

test('you lay your shoals by hand, can take one up again, and say when you are ready', async ({ page }) => {
    const seen = await page.evaluate(() => {
        startGame(1);
        mine.rock.forEach((row) => row.fill(false));
        const out = [state, hand];
        act(0, 0);
        out.push(hand, mine.shoals[0].cells.length);
        act(0, 1); // on the shoal just laid: up it comes
        out.push(hand, mine.shoals[0].cells.length);
        turnShoal();
        act(0, 0);
        out.push(mine.grid[3][0]);
        ready(); // not yet
        out.push(state);
        for (let c = 2; hand >= 0; c++) act(0, c);
        ready();
        out.push(state, turn);
        return out;
    });
    expect(seen).toEqual(['placing', 0, 1, 4, 0, 0, 0, 'placing', 'casting', 'you']);
});

test('near the edge a shoal in hand is moved in to fit', async ({ page }) => {
    expect(await page.evaluate(() => {
        startGame(1);
        mine.rock.forEach((row) => row.fill(false));
        act(7, 7);
        return mine.shoals[0].cells.map(({ r, c }) => `${r}${c}`);
    })).toEqual(['74', '75', '76', '77']);
});

test('the crews take turns, and you cannot cast out of turn or twice in one place', async ({ page }) => {
    await startLaid(page);
    expect(await page.evaluate(() => {
        const count = (b) => b.cast.flat().filter(Boolean).length;
        const out = [];
        act(7, 7);
        out.push(turn, count(theirs));
        act(7, 6); // their turn
        out.push(count(theirs), count(mine));
        step(5000);
        out.push(turn, count(mine));
        act(7, 7); // already cast there
        out.push(turn, count(theirs));
        return out;
    })).toEqual(['them', 1, 1, 0, 'you', 1, 'you', 1]);
});

test('in deep water each crew casts two nets a turn', async ({ page }) => {
    await startLaid(page, 9);
    expect(await page.evaluate(() => {
        const count = (b) => b.cast.flat().filter(Boolean).length;
        const out = [nets];
        act(9, 9);
        out.push(turn, nets);
        act(9, 8);
        out.push(turn);
        for (let i = 0; i < 20; i++) step(200);
        out.push(turn, nets, count(mine));
        return out;
    })).toEqual([2, 'you', 1, 'them', 'you', 2, 2]);
});

test('finding every shoal wins the water at once, and pays for it', async ({ page }) => {
    await startLaid(page);
    const last = await allButOne(page, 'theirs');
    const seen = await page.evaluate(({ r, c }) => {
        castAt(mine, 0, 0); // one of your twelve fish found
        act(r, c);
        const during = state;
        const casts = theirs.cast.flat().filter(Boolean).length;
        step(5000);
        return { during, casts, state, score, reached };
    }, last);
    expect(seen.during).toBe('ending');
    // 100 for the water, 10 for each of 11 fish kept, 2 for each of the 52 squares not cast at.
    expect(seen).toMatchObject({ casts: 12, state: 'cleared', score: 100 + 110 + 104, reached: 2 });
});

test('losing costs a life and the water is tried again with the score kept; the last ends the game', async ({ page }) => {
    await startLaid(page);
    await page.evaluate(() => { score = 500; });
    await lose(page);
    expect(await page.evaluate(() => [state, lives, score])).toEqual(['lost', 2, 500]);
    await page.waitForTimeout(600);
    await page.keyboard.press('Space');
    expect(await page.evaluate(() => [state, level, mine.shoals[0].cells.length])).toEqual(['placing', 1, 0]);
    await page.evaluate(() => { lives = 1; shuffleMine(); ready(); });
    await lose(page);
    expect(await page.evaluate(() => [state, lives, won])).toEqual(['over', 0, false]);
});

test('a life comes with waters 5 and 9, up to five', async ({ page }) => {
    for (const [n, before, after] of [[3, 3, 3], [4, 3, 4], [8, 4, 5], [8, 5, 5]]) {
        await startLaid(page, n);
        await page.evaluate((k) => { lives = k; }, before);
        await win(page);
        expect(await page.evaluate(() => lives), `after water ${n}`).toBe(after);
    }
});

test('the last water ends the game as won, with points for the lives left', async ({ page }) => {
    await startLaid(page, 12);
    await win(page);
    const seen = await page.evaluate(() => ({ state, won, score, expected: waterPoints() + 3 * 500 }));
    expect(seen.state).toBe('over');
    expect(seen.won).toBe(true);
    expect(seen.score).toBe(seen.expected);
});

test('nothing moves while the game is paused', async ({ page }) => {
    await startLaid(page);
    expect(await page.evaluate(() => {
        act(7, 7);
        pauseGame();
        step(5000);
        act(7, 6);
        const out = [state, mine.cast.flat().some(Boolean)];
        resumeGame();
        step(5000);
        return [...out, state, mine.cast.flat().some(Boolean)];
    })).toEqual(['paused', false, 'casting', true]);
});
