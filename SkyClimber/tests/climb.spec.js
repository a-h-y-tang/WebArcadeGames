// The rules of the climb: hands, clefts, falling stones, slips and points.
const { test, expect } = require('@playwright/test');
const { open, start, advance, placeHands, hands } = require('./helpers');

const press = (page, ...keys) => keys.reduce((done, key) => done.then(() => page.keyboard.press(key)), Promise.resolve());
const at = async (page) => {
    const { left, right } = await hands(page);
    return [left.col, left.row, right.col, right.row];
};
const read = (page, name) => page.evaluate((n) => (0, eval)(n), name);

test.beforeEach(async ({ page }) => {
    await open(page);
    await start(page);
});

test.describe('hands', () => {
    test('start side by side at the foot, on a rock with every cleft open', async ({ page }) => {
        expect(await at(page)).toEqual([3, 0, 4, 0]);
        expect(await page.evaluate(() => wall.flat().every((c) => c.state === 'open'))).toBe(true);
        expect(await read(page, 'roofRow')).toBe(20);
    });

    test('W A S D move the left hand and the arrows the right', async ({ page }) => {
        await press(page, 'w');
        expect(await at(page)).toEqual([3, 1, 4, 0]);
        await press(page, 'ArrowUp');
        expect(await at(page)).toEqual([3, 1, 4, 1]);
        await press(page, 's', 'ArrowDown');
        expect(await at(page)).toEqual([3, 0, 4, 0]);
    });

    test('capital letters count too, and a held key is one press', async ({ page }) => {
        await press(page, 'W');
        expect(await at(page)).toEqual([3, 1, 4, 0]);
        await page.keyboard.down('ArrowUp');
        await page.keyboard.down('ArrowUp'); // the browser's repeat
        await page.evaluate(() => moveHand('left', 0, 1));
        await page.keyboard.down('ArrowUp');
        expect(await at(page)).toEqual([3, 2, 4, 1]);
    });

    test('taking turns climbs the rock', async ({ page }) => {
        for (let i = 0; i < 4; i++) await press(page, 'w', 'ArrowUp');
        expect(await at(page)).toEqual([3, 4, 4, 4]);
    });

    test('a stagger lets them go sideways', async ({ page }) => {
        await press(page, 'w', 'd');
        expect(await at(page)).toEqual([4, 1, 4, 0]);
        await press(page, 'ArrowRight');
        expect(await at(page)).toEqual([4, 1, 5, 0]);
        await press(page, 's', 'w', 'ArrowLeft');
        expect(await at(page)).toEqual([4, 1, 4, 0]);
    });

    for (const [name, where, [which, dx, dy], why] of [
        ['more than one row apart', [3, 1, 4, 0], ['left', 0, 1], 'reach'],
        ['more than one column apart', [3, 0, 4, 0], ['left', -1, 0], 'reach'],
        ['onto each other', [3, 0, 4, 0], ['left', 1, 0], 'taken'],
        ['the left past the right', [4, 1, 4, 0], ['left', 1, 0], 'cross'],
        ['the right past the left', [3, 1, 3, 0], ['right', -1, 0], 'cross'],
        ['off the left side', [0, 1, 1, 0], ['left', -1, 0], 'edge'],
        ['off the right side', [6, 1, 6, 0], ['right', 1, 0], 'edge'],
        ['below the foot', [3, 0, 4, 0], ['left', 0, -1], 'edge'],
        ['above the summit', [3, 20, 4, 19], ['left', 0, 1], 'edge'],
    ]) {
        test(`may not go ${name}, and the page says why`, async ({ page }) => {
            const out = await page.evaluate(([w, m]) => {
                Object.assign(leftHand, { col: w[0], row: w[1] });
                Object.assign(rightHand, { col: w[2], row: w[3] });
                return [moveHand(...m), refusal && refusal.why];
            }, [where, [which, dx, dy]]);
            expect(out).toEqual([false, why]);
            expect(await at(page)).toEqual(where);
        });
    }

    test('a cleft that is shutting, shut or not there cannot be held', async ({ page }) => {
        for (const state of ['closing', 'closed', 'bare']) {
            expect(await page.evaluate((s) => {
                wall[1][3].state = s;
                wall[1][3].timer = 1;
                return [moveHand('left', 0, 1), refusal.why];
            }, state), state).toEqual([false, 'shut']);
        }
    });

    test('a refusal fades, and a good move clears it', async ({ page }) => {
        await page.evaluate(() => moveHand('left', 1, 0));
        await advance(page, 90);
        expect(await read(page, 'refusal')).toBe(null);
        await page.evaluate(() => { moveHand('left', 1, 0); moveHand('left', 0, 1); });
        expect(await read(page, 'refusal')).toBe(null);
    });
});

test.describe('clefts', () => {
    test('one that comes loose warns, fills with stones, then clears', async ({ page }) => {
        const state = () => page.evaluate(() => wall[4][2].state);
        await page.evaluate(() => loosen(4, 2));
        expect(await state()).toBe('closing');
        await advance(page, 60);
        expect(await state()).toBe('closed');
        await advance(page, 240);
        expect(await state()).toBe('open');
    });

    test('filling under a hand costs a life and three rows', async ({ page }) => {
        await placeHands(page, 8);
        await page.evaluate(() => loosen(8, 3));
        await advance(page, 60);
        expect(await at(page)).toEqual([3, 5, 4, 5]);
        expect(await read(page, 'lives')).toBe(2);
        await expect(page.locator('#lives')).toHaveText('2');
        await expect(page.locator('#live')).toContainText('came loose');
    });

    test('filling elsewhere does no harm', async ({ page }) => {
        await placeHands(page, 8);
        await page.evaluate(() => loosen(2, 0));
        await advance(page, 60);
        expect([await read(page, 'lives'), ...(await at(page))]).toEqual([3, 3, 8, 4, 8]);
    });

    test('just after a slip a held cleft stays open, so nobody hangs from stones', async ({ page }) => {
        await placeHands(page, 8);
        await page.evaluate(() => { knock('stone'); loosen(5, 3); });
        await advance(page, 60);
        expect(await page.evaluate(() => [lives, wall[5][3].state])).toEqual([2, 'open']);
    });

    test('a slip always ends on two open clefts side by side', async ({ page }) => {
        await placeHands(page, 8);
        await page.evaluate(() => { loosen(5, 3); loosen(5, 4); knock('stone'); });
        expect(await page.evaluate(() => [wall[5][3].state, wall[5][4].state])).toEqual(['open', 'open']);
        // Bare rock three rows down: to the nearest pair of clefts instead.
        await start(page, 11); // The Mount: rows of '#####..' and '..#####'
        for (let row = 4; row < 20; row++) {
            for (let col = 0; col < 6; col++) {
                const ok = await page.evaluate(([r, c]) => {
                    lives = 9;
                    invuln = 0;
                    Object.assign(leftHand, { col: c, row: r });
                    Object.assign(rightHand, { col: c + 1, row: r });
                    knock('stone');
                    return leftHand.row === rightHand.row && rightHand.col === leftHand.col + 1 && leftHand.row <= r - 3
                        && [leftHand, rightHand].every((h) => wall[h.row][h.col].state === 'open');
                }, [row, col]);
                expect(ok, `row ${row}, column ${col}`).toBe(true);
            }
        }
    });

    test('a slip near the foot stops at the foot', async ({ page }) => {
        await placeHands(page, 1);
        await page.evaluate(() => knock('stone'));
        expect(await at(page)).toEqual([3, 0, 4, 0]);
    });

    test('a slip with both hands in the last column finds room', async ({ page }) => {
        for (const col of [0, 6]) {
            await page.evaluate((c) => {
                lives = 3;
                invuln = 0;
                Object.assign(leftHand, { col: c, row: 8 });
                Object.assign(rightHand, { col: c, row: 7 });
                knock('stone');
            }, col);
            expect(await at(page)).toEqual(col ? [5, 4, 6, 4] : [0, 4, 1, 4]);
        }
    });

    test('come loose by themselves, but never on the summit or bare rock', async ({ page }) => {
        await start(page, 8);
        const seen = await page.evaluate(() => {
            cleftsLoosen = true;
            const bare = wall.flat().filter((c) => c.state === 'bare').length;
            let shut = 0;
            for (let i = 0; i < 3600; i++) {
                lives = 3;
                step(1 / 60);
                shut += wall.flat().some((c) => c.state === 'closed') ? 1 : 0;
                if (wall[roofRow].some((c) => c.state !== 'open')) return 'summit';
            }
            return [shut > 0, bare > 0, wall.flat().filter((c) => c.state === 'bare').length === bare];
        });
        expect(seen).toEqual([true, true, true]);
    });
});

test.describe('falling stones', () => {
    test('fall from above the summit, down one column, and are gone past the foot', async ({ page }) => {
        await placeHands(page, 6, 0);
        await page.evaluate(() => dropStone(5));
        const from = await page.evaluate(() => stones[0].row);
        expect(from).toBeGreaterThan(20);
        await advance(page, 30);
        const now = await page.evaluate(() => ({ ...stones[0] }));
        expect([now.row < from, now.col]).toEqual([true, 5]);
        await advance(page, 600);
        expect(await page.evaluate(() => [stones.length, lives])).toEqual([0, 3]);
    });

    test('one that strikes a hand costs a life and three rows, and is used up', async ({ page }) => {
        await placeHands(page, 6);
        await page.evaluate(() => dropStone(4));
        await advance(page, 420);
        expect(await at(page)).toEqual([3, 3, 4, 3]);
        expect(await page.evaluate(() => [lives, stones.length])).toEqual([2, 0]);
        await expect(page.locator('#live')).toContainText('stone');
    });

    test('a second cannot strike straight away', async ({ page }) => {
        await placeHands(page, 6);
        for (let i = 0; i < 2; i++) {
            await page.evaluate(() => { dropStone(leftHand.col).row = leftHand.row + 0.5; });
            await advance(page, 2);
        }
        expect(await read(page, 'lives')).toBe(2);
    });

    test('are seen or marked at least 0.8 seconds before they can strike, even at the summit', async ({ page }) => {
        const warning = await page.evaluate(() => MOUNTAINS.map((_, i) => {
            startGame(i + 1);
            stonesFall = cleftsLoosen = false;
            return Math.min(...Array.from({ length: roofRow }, (_row, r) => {
                Object.assign(leftHand, { row: r });
                Object.assign(rightHand, { row: r });
                camRow = cameraTarget();
                const stone = dropStone(3);
                const first = Math.min(stone.row, topOfView() + MARK_ROWS);
                stones = [];
                return (first - r - STONE_HIT) / stoneSpeed();
            }));
        }));
        for (const [i, seconds] of warning.entries()) expect(seconds, `mountain ${i + 1}`).toBeGreaterThan(0.8);
    });

    test('come by themselves', async ({ page }) => {
        await page.evaluate(() => { stonesFall = true; });
        await advance(page, 300);
        expect(await page.evaluate(() => stones.length)).toBeGreaterThan(0);
    });

    test('are not the same every time the page is opened', async ({ page }) => {
        const first = await page.evaluate(() => [rng(), rng()]);
        await page.reload();
        expect(await page.evaluate(() => [rng(), rng()])).not.toEqual(first);
    });
});

test.describe('points', () => {
    test('ten for each new row, once both hands are up', async ({ page }) => {
        await press(page, 'w');
        await expect(page.locator('#score')).toHaveText('0');
        await press(page, 'ArrowUp');
        await expect(page.locator('#score')).toHaveText('10');
        await expect(page.locator('#height')).toHaveText('1/20');
    });

    test('nothing for rows climbed before', async ({ page }) => {
        await press(page, 'w', 'ArrowUp', 'w', 'ArrowUp', 's', 'ArrowDown', 'w', 'ArrowUp');
        await expect(page.locator('#score')).toHaveText('20');
    });

    test('a row is paid even if the next moment brings a slip', async ({ page }) => {
        await placeHands(page, 7);
        await page.evaluate(() => {
            lives = 1;
            dropStone(3).row = 8.1;
            moveHand('left', 0, 1);
            moveHand('right', 0, 1);
            step(1 / 60);
        });
        expect(await page.evaluate(() => [state, score])).toEqual(['over', 10]);
    });

    test('the summit pays for the mountain and for time in hand', async ({ page }) => {
        await start(page, 3);
        await page.evaluate(() => { climbTime = 50.4; }); // 30 rows: 60 seconds
        await placeHands(page, 30);
        await page.evaluate(() => checkSummit());
        expect(await page.evaluate(() => [state, score])).toEqual(['cleared', 1500 + 90]);
        await expect(page.locator('#overlay-goal')).toContainText('1500');
        await expect(page.locator('#overlay-goal')).toContainText('90');
    });

    test('a slow climb pays no less than the summit', async ({ page }) => {
        await page.evaluate(() => { climbTime = 500; });
        await placeHands(page, 20);
        await page.evaluate(() => checkSummit());
        expect(await read(page, 'score')).toBe(500);
    });
});

test.describe('lives and summits', () => {
    test('the third slip ends the game', async ({ page }) => {
        await placeHands(page, 8);
        await page.evaluate(() => { for (let i = 0; i < 3; i++) { invuln = 0; knock('stone'); } });
        expect(await page.evaluate(() => [state, lives])).toEqual(['over', 0]);
        await expect(page.locator('#overlay-title')).toHaveText('Game Over');
    });

    test('one hand on the summit is not enough', async ({ page }) => {
        await placeHands(page, 19);
        await press(page, 'w');
        expect(await read(page, 'state')).toBe('running');
        await press(page, 'ArrowUp');
        expect(await read(page, 'state')).toBe('cleared');
    });

    test('the next mountain is taller, begins at the foot and gives a life back', async ({ page }) => {
        await page.evaluate(() => { lives = 1; loosen(4, 2); dropStone(1); });
        await placeHands(page, 20);
        await page.evaluate(() => checkSummit());
        expect(await read(page, 'lives')).toBe(2);
        await page.evaluate(() => nextMountain());
        expect(await page.evaluate(() => [state, level, roofRow, maxHeight, stones.length, camRow, climbTime]))
            .toEqual(['running', 2, 25, 0, 0, 0, 0]);
        expect(await at(page)).toEqual([3, 0, 4, 0]);
        await expect(page.locator('#level')).toHaveText('2/12');
    });

    test('there are never more than three lives', async ({ page }) => {
        await placeHands(page, 20);
        await page.evaluate(() => checkSummit());
        expect(await read(page, 'lives')).toBe(3);
    });

    test('the twelfth summit is the end, and is won', async ({ page }) => {
        await start(page, 12);
        await placeHands(page, 75);
        await page.evaluate(() => checkSummit());
        expect(await page.evaluate(() => [state, won])).toEqual(['over', true]);
        await expect(page.locator('#overlay-sub')).toContainText('Revelation');
    });
});

test.describe('pause', () => {
    test('P stops everything and starts it again', async ({ page }) => {
        await page.evaluate(() => dropStone(2));
        await press(page, 'p');
        await expect(page.locator('#overlay-title')).toHaveText('Paused');
        const before = await page.evaluate(() => stones[0].row);
        await advance(page, 60);
        expect(await page.evaluate(() => [stones[0].row, moveHand('left', 0, 1)])).toEqual([before, false]);
        await press(page, 'p');
        expect(await read(page, 'state')).toBe('running');
    });

    test('leaving the window pauses', async ({ page }) => {
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await read(page, 'state')).toBe('paused');
    });

    test('the pause button does the same as P', async ({ page }) => {
        await page.locator('#btn-pause').click();
        expect(await read(page, 'state')).toBe('paused');
        await press(page, 'Space');
        expect(await read(page, 'state')).toBe('running');
        await press(page, 'Space'); // the button must not have kept the focus
        expect(await read(page, 'state')).toBe('running');
    });
});

test('drawing changes nothing and never fails, on any mountain at any height', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const same = await page.evaluate(() => MOUNTAINS.every((_, i) => {
        startGame(i + 1);
        loosen(1, 1);
        loosen(1, 2);
        step(0.3);
        dropStone(2).row = 3;
        dropStone(3).row = 9;
        moveHand('left', 1, 0);
        return [0, roofRow / 2, roofRow - 1].every((row) => {
            leftHand.row = rightHand.row = Math.floor(row);
            camRow = cameraTarget();
            const was = JSON.stringify([wall, stones, leftHand, rightHand, camRow, score]);
            draw();
            return JSON.stringify([wall, stones, leftHand, rightHand, camRow, score]) === was;
        });
    }));
    expect(same).toBe(true);
    expect(errors).toEqual([]);
});
