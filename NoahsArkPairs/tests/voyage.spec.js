// The title, the scored voyage, the high scores, what is saved, and the layout.
const { test, expect } = require('@playwright/test');
const { GAME_URL, playBoard, setDeck, clearBoard } = require('./helpers');

const SCORES = 'noahsarkpairs-scores';
const RUN = 'noahsarkpairs-run';

const put = (page, key, value) => page.evaluate(([k, v]) => localStorage.setItem(k, v),
    [key, typeof value === 'string' ? value : JSON.stringify(value)]);
const read = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
const score = (name, points, ms = 60000) => ({ name, score: points, ms });

/** Clears boards from the panel or the board in hand until `count` are done. */
async function sail(page, count) {
    for (let i = 0; i < count; i++) {
        await clearBoard(page);
        await expect(page.locator('#overlay')).toBeVisible();
        if (i < count - 1) await page.locator('#btn-next').click();
    }
}

test.beforeEach(async ({ page }) => { await page.goto(GAME_URL); });

test.describe('title', () => {
    test('offers a voyage, the boards and the high scores', async ({ page }) => {
        await expect(page).toHaveTitle("Noah's Ark Pairs");
        await expect(page.locator('#overlay-title')).toHaveText("Noah's Ark Pairs");
        await expect(page.locator('#btn-voyage')).toHaveText('Begin the voyage');
        await expect(page.locator('#btn-boards')).toBeVisible();
        await expect(page.locator('#btn-scores')).toBeVisible();
        await expect(page.locator('#btn-end')).toBeHidden();
    });

    test('high scores open from the title and lead back to it', async ({ page }) => {
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-title')).toHaveText('High scores');
        await expect(page.locator('#overlay-sub')).toContainText('No voyages yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText("Noah's Ark Pairs");
    });

    test('only boards already reached can be chosen', async ({ page }) => {
        await put(page, 'noahsarkpairs-progress', '4');
        await page.reload();
        await page.locator('#btn-boards').click();
        await expect(page.locator('#level-select button')).toHaveCount(12);
        await expect(page.locator('#level-select button:enabled')).toHaveCount(4);
        await page.locator('#level-select button').nth(3).click();
        await expect(page.locator('#level')).toHaveText('4/12');
    });
});

test.describe('best moves', () => {
    test('the fewest moves are kept for each board', async ({ page }) => {
        await playBoard(page, 1);
        await clearBoard(page, 2);
        await expect(page.locator('#overlay')).toBeVisible();
        expect(await read(page, 'noahsarkpairs-bests')).toEqual({ 1: 7 });
        await playBoard(page, 1);
        await clearBoard(page);
        await playBoard(page, 1);
        await clearBoard(page, 1);
        expect(await read(page, 'noahsarkpairs-bests')).toEqual({ 1: 4 });
    });

    test('a best from the old single-board game counts for board 3', async ({ page }) => {
        await put(page, 'memory-match-best', '13');
        await page.reload();
        await playBoard(page, 3);
        await expect(page.locator('#run')).toHaveText('Best: 13 moves');
        await page.evaluate(() => showHome());
        await page.locator('#btn-boards').click();
        await expect(page.locator('#level-select button:enabled')).toHaveCount(4);
    });

    test('an impossible or damaged best is ignored', async ({ page }) => {
        await put(page, 'memory-match-best', '5');      // eight pairs cannot take five moves
        await put(page, 'noahsarkpairs-bests', '{"1":"four","2":3,"4":9.5');
        await page.reload();
        expect(await page.evaluate(() => bests)).toEqual({});
    });
});

test.describe('voyage', () => {
    test('points add up from board to board', async ({ page }) => {
        await page.locator('#btn-voyage').click();
        await clearBoard(page);
        await expect(page.locator('#overlay-points')).toHaveText('+400 points · 400 in all');
        await page.locator('#btn-next').click();
        await expect(page.locator('#run')).toHaveText('400 points');
        await clearBoard(page, 2);
        await expect(page.locator('#overlay-points')).toHaveText('+550 points · 950 in all');
    });

    test('no board of a voyage can be played again for a better score', async ({ page }) => {
        await page.locator('#btn-voyage').click();
        await clearBoard(page);
        await expect(page.locator('#overlay')).toBeVisible();
        await expect(page.locator('#btn-again')).toBeHidden();
    });

    test('the twelfth board ends it, and asks for a name', async ({ page }) => {
        await put(page, RUN, { level: 10, points: 9900, ms: 600000, board: null, over: false });
        await page.reload();
        await page.locator('#btn-voyage').click();
        await sail(page, 2);
        await expect(page.locator('#overlay-title')).toHaveText('Dry land!');
        await page.locator('#btn-next').click();
        await expect(page.locator('#name-form')).toBeVisible();
        await expect(page.locator('#overlay-sub')).toContainText('13,700 points');
        await page.locator('#name-input').fill('Ruth');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tr.mine')).toContainText('Ruth');
        await expect(page.locator('#scores tr.mine')).toContainText('13,700');
        expect(await read(page, RUN)).toBeNull();
    });

    test('it can be ended early from the title, keeping its points', async ({ page }) => {
        await page.locator('#btn-voyage').click();
        await sail(page, 1);
        await page.locator('#btn-home').click();
        await expect(page.locator('#btn-voyage')).toHaveText('Continue the voyage');
        await page.locator('#btn-end').click();
        await page.locator('#btn-finish').click();
        await expect(page.locator('#overlay-sub')).toContainText('400 points');
        await page.locator('#name-input').fill('Joel');
        await page.locator('#name-form button').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
    });

    test('ending asks first, and can be called off', async ({ page }) => {
        await page.locator('#btn-voyage').click();
        await sail(page, 1);
        await page.locator('#btn-home').click();
        await page.locator('#btn-end').click();
        await expect(page.locator('#overlay-title')).toHaveText('End the voyage?');
        await page.locator('#btn-voyage').click();
        await expect(page.locator('#level')).toHaveText('2/12');
    });

    test('ending with no points asks for no name', async ({ page }) => {
        await page.locator('#btn-voyage').click();
        await page.locator('#btn-pause').click();
        await page.locator('#btn-home').click();
        await page.locator('#btn-end').click();
        await page.locator('#btn-finish').click();
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#btn-voyage')).toHaveText('Begin the voyage');
        expect(await read(page, RUN)).toBeNull();
    });

    test('practice leaves a saved voyage alone', async ({ page }) => {
        await page.locator('#btn-voyage').click();
        await sail(page, 1);
        const before = await read(page, RUN);
        await playBoard(page, 1);
        await clearBoard(page);
        await expect(page.locator('#overlay')).toBeVisible();
        expect(await read(page, RUN)).toEqual(before);
    });
});

test.describe('saved voyage', () => {
    test('a reload brings back the same board, cards, counts and turned card', async ({ page }) => {
        await page.locator('#btn-voyage').click();
        await setDeck(page);
        await page.evaluate(() => { flipAt(0); flipAt(1); flipAt(2); flipAt(4); settleMiss(); flipAt(6); });
        const before = await page.evaluate(() => JSON.stringify(board));
        await page.reload();
        await page.locator('#btn-voyage').click();
        expect(await page.evaluate(() => JSON.stringify(board))).toBe(before);
        await expect(page.locator('#pairs')).toHaveText('1/4');
        await expect(page.locator('#moves')).toHaveText('2');
        await expect(page.locator('.card-tile.up')).toHaveCount(3);     // the pair and the card just turned
        await expect(page.locator('#aboard span')).toHaveCount(1);
    });

    test('closing the page as a board is cleared does not lose it', async ({ page }) => {
        await page.locator('#btn-voyage').click();
        await clearBoard(page);
        await page.reload();
        await page.locator('#btn-voyage').click();
        await expect(page.locator('#level')).toHaveText('2/12');
        await expect(page.locator('#run')).toHaveText('400 points');
    });

    test('closing the page at the name form does not lose the score', async ({ page }) => {
        await page.locator('#btn-voyage').click();
        await sail(page, 1);
        await page.locator('#btn-home').click();
        await page.locator('#btn-end').click();
        await page.locator('#btn-finish').click();
        await expect(page.locator('#name-form')).toBeVisible();
        await page.reload();
        await page.locator('#btn-voyage').click();
        await expect(page.locator('#name-form')).toBeVisible();
        await expect(page.locator('#overlay-sub')).toContainText('400 points');
    });

    for (const [what, value] of [
        ['cut short', '{"level":2,"poi'],
        ['a list', '[]'],
        ['past the last board', { level: 40, points: 0, ms: 0, board: null, over: false }],
        ['with impossible points', { level: 1, points: 99999, ms: 0, board: null, over: false }],
        ['with negative time', { level: 1, points: 100, ms: -5, board: null, over: false }],
    ]) {
        test(`a save ${what} is set aside`, async ({ page }) => {
            await put(page, RUN, value);
            await page.reload();
            await expect(page.locator('#btn-voyage')).toHaveText('Begin the voyage');
            await page.locator('#btn-voyage').click();
            await expect(page.locator('#level')).toHaveText('1/12');
        });
    }

    test('a damaged board is dealt again without losing the points', async ({ page }) => {
        const board = { level: 1, deck: Array(12).fill('lion'), found: [], seen: [], first: null, moves: 0, slips: 0 };
        await put(page, RUN, { level: 1, points: 400, ms: 1000, board, over: false });
        await page.reload();
        await page.locator('#btn-voyage').click();
        await expect(page.locator('#run')).toHaveText('400 points');
        expect(await page.evaluate(() => new Set(board.deck).size)).toBe(6);
    });
});

test.describe('high scores', () => {
    const FIVE = [900, 800, 700, 600, 500].map((p, i) => score(`P${i + 1}`, p));

    async function endWith(page, points, ms = 60000) {
        await put(page, RUN, { level: 3, points, ms, board: null, over: true });
        await page.reload();
        await page.locator('#btn-voyage').click();
    }

    test('keeps the best five in order', async ({ page }) => {
        await put(page, SCORES, FIVE);
        await endWith(page, 750);
        await page.locator('#name-input').fill('Anna');
        await page.keyboard.press('Enter');
        const list = await read(page, SCORES);
        expect(list.map((s) => s.name)).toEqual(['P1', 'P2', 'Anna', 'P3', 'P4']);
    });

    test('a score below the five asks for no name', async ({ page }) => {
        await put(page, SCORES, FIVE);
        await endWith(page, 400);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#overlay-sub')).toContainText('Not among the top five');
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
    });

    test('equal points go to the quicker voyage, then the older', async ({ page }) => {
        await put(page, SCORES, FIVE);
        const ranks = await page.evaluate(() => [rankOf(700, 59999), rankOf(700, 60000), rankOf(500, 60000), rankOf(0, 1)]);
        expect(ranks).toEqual([2, 3, -1, -1]);
    });

    test('a blank name becomes Pilgrim, a long one is cut, and markup is only text', async ({ page }) => {
        expect(await page.evaluate(() => [cleanName('   '), cleanName('Mahershalalhashbaz'), cleanName(' a   b ')]))
            .toEqual(['Pilgrim', 'Mahershalalh', 'a b']);
        await endWith(page, 500);
        await page.locator('#name-input').fill('<b>x</b>');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tr.mine')).toContainText('<b>x</b>');
    });

    test('the last name is offered again', async ({ page }) => {
        await endWith(page, 500);
        await page.locator('#name-input').fill('Miriam');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores')).toBeVisible();
        await endWith(page, 600);
        await expect(page.locator('#name-input')).toHaveValue('Miriam');
    });

    test('typing p in a name does not pause anything', async ({ page }) => {
        await endWith(page, 500);
        await page.locator('#name-input').fill('');
        await page.keyboard.type('pip');
        await expect(page.locator('#name-input')).toHaveValue('pip');
        await expect(page.locator('#name-form')).toBeVisible();
    });

    test('the list survives a reload, and damaged entries are dropped', async ({ page }) => {
        await put(page, SCORES, [score('Good', 500), null, { name: 5, score: 1, ms: 1 }, score('Neg', -4), score('NaN', 'x')]);
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
        await expect(page.locator('#scores')).toContainText('Good');
    });
});

test('the game plays on when the browser refuses storage', async ({ page }) => {
    await page.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', { get() { throw new Error('refused'); } });
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.reload();
    await page.locator('#btn-voyage').click();
    await sail(page, 1);
    await page.locator('#btn-home').click();
    await page.locator('#btn-end').click();
    await page.locator('#btn-finish').click();
    await page.locator('#name-input').fill('Dan');
    await page.keyboard.press('Enter');
    await expect(page.locator('#scores tr.mine')).toContainText('Dan');
    expect(errors).toEqual([]);
});

test.describe('layout', () => {
    for (const [width, height] of [[320, 568], [390, 664], [664, 340], [844, 390], [768, 1024], [1280, 720], [1920, 1080]]) {
        test(`every board fits ${width}x${height} without scrolling`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            for (let n = 1; n <= 12; n++) {
                await playBoard(page, n);
                await page.evaluate(() => fitBoard());
                const m = await page.evaluate(() => {
                    const rects = [...document.querySelectorAll('.card-tile, #btn-pause')].map((e) => e.getBoundingClientRect());
                    const tile = document.querySelector('.card-tile').getBoundingClientRect();
                    return {
                        inside: rects.every((r) => r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5),
                        square: Math.abs(tile.width - tile.height) < 1,
                        size: tile.width,
                        scroll: document.documentElement.scrollHeight > innerHeight || document.documentElement.scrollWidth > innerWidth,
                    };
                });
                expect(m, `board ${n}`).toMatchObject({ inside: true, square: true, scroll: false });
                expect(m.size, `board ${n} card size`).toBeGreaterThanOrEqual(40);
            }
        });
    }

    test('turning the phone keeps every card beside its neighbours', async ({ page }) => {
        const near = () => page.evaluate(() => {
            const at = [...document.querySelectorAll('.card-tile')].map((e) => e.getBoundingClientRect());
            const step = at[0].width * 1.3;
            return at.map((a) => at.flatMap((b, j) => (Math.abs(a.left - b.left) + Math.abs(a.top - b.top) < step ? [j] : [])));
        });
        await page.setViewportSize({ width: 390, height: 844 });
        await playBoard(page, 11);
        await page.evaluate(() => fitBoard());
        const upright = await near();
        await page.setViewportSize({ width: 844, height: 390 });
        await page.evaluate(() => fitBoard());
        expect(await near()).toEqual(upright);
    });
});
