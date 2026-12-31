const { test, expect } = require('@playwright/test');
const { URL, quick, open, begin, setUp, click, WINNING, LOSING } = require('./helpers');

const title = (page) => page.locator('#overlay-title');
const overlay = (page) => page.locator('#overlay');
const tip = (page) => page.locator('#tip');
const cells = (page) => page.evaluate(() => game.pos.cells);
const whites = (page) => page.evaluate(() => game.pos.cells.filter((c) => c === WHITE).length);
const yourTurn = (page) => expect.poll(() => page.evaluate(() => yourTurn())).toBe(true);

const FIVE = [500, 400, 300, 200, 100].map((score, i) => ({ name: `P${i}`, score, place: 1 }));

let errors;
test.beforeEach(({ page }) => {
    errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
});
test.afterEach(() => expect(errors).toEqual([]));

test.describe('the menu', () => {
    test('opens with the name, a verse and a way to begin', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle("Nine Men's Morris");
        await expect(title(page)).toHaveText("Nine Men's Morris");
        await expect(page.locator('#overlay-verse')).toContainText('Psalm 100:4');
        await expect(page.locator('#picker')).toBeHidden();
        await page.locator('#btn-start').click();
        await expect(overlay(page)).toBeHidden();
        expect(await page.evaluate(() => game.state)).toBe('playing');
    });

    test('Enter begins, as the main button has the focus', async ({ page }) => {
        await open(page);
        await page.keyboard.press('Enter');
        await expect(overlay(page)).toBeHidden();
    });

    test('how to play and high scores open from it and go back', async ({ page }) => {
        await open(page);
        await page.locator('#btn-help').click();
        await expect(title(page)).toHaveText('How to play');
        await page.locator('#btn-home').click();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-text')).toContainText('No scores yet');
        await page.keyboard.press('Escape');
        await expect(title(page)).toHaveText("Nine Men's Morris");
    });

    test('a place already reached can be chosen, with its verse', async ({ page }) => {
        await open(page, { reached: '3' });
        await expect(page.locator('#pick-name')).toHaveText(/^3\. /);
        await page.locator('#btn-next').click({ force: true }); // marked as disabled
        await expect(page.locator('#pick-name')).toHaveText(/^3\. /);
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-name')).toHaveText(/^2\. /);
        expect(await page.locator('#overlay-verse').textContent()).toContain(await page.evaluate(() => PLACES[1].ref));
        await page.locator('#btn-start').click();
        await expect(page.locator('#place')).toHaveText('2/12');
    });

    test('Black waits while the menu is open', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.evaluate(() => { pace.reply = 150; });
        await click(page, 0);
        await page.keyboard.press('m');
        await expect(overlay(page)).toBeVisible();
        await page.waitForTimeout(350);
        expect((await cells(page)).filter(Boolean)).toHaveLength(1);
        await page.keyboard.press('Escape');
        await expect.poll(async () => (await cells(page)).filter(Boolean).length).toBe(2);
    });
});

test.describe('playing', () => {
    test.beforeEach(async ({ page }) => { await open(page); await begin(page); });

    test('a click places a stone and Black answers', async ({ page }) => {
        await click(page, 4);
        await expect.poll(async () => (await cells(page)).filter((c) => c === 2).length).toBe(1);
        expect((await cells(page))[4]).toBe(1);
        await expect(page.locator('#white-hand')).toHaveText('8 to place');
        await expect(page.locator('#black-hand')).toHaveText('8 to place');
    });

    test('a click on a stone already there, or off the points, does nothing', async ({ page }) => {
        await setUp(page, { white: [], black: [5], hand: [9, 8], turn: 1 });
        await click(page, 5);
        const box = await page.locator('#canvas').boundingBox();
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); // the empty middle
        expect(await whites(page)).toBe(0);
    });

    test('with none in hand, choose a stone, then where it goes', async ({ page }) => {
        await setUp(page, { white: [0, 5, 15, 8], black: [22, 10, 3, 2], turn: 1 });
        await expect(tip(page)).toContainText('Choose a stone');
        await click(page, 0);
        expect(await page.evaluate(() => [game.selected, targets()])).toEqual([0, [1, 9]]);
        await click(page, 5); // changes the choice
        expect(await page.evaluate(() => game.selected)).toBe(5);
        await click(page, 5); // puts it down again
        expect(await page.evaluate(() => game.selected)).toBe(-1);
        await click(page, 0);
        await click(page, 6); // too far
        expect((await cells(page))[0]).toBe(1);
        await click(page, 1);
        expect((await cells(page))[0]).toBe(0);
        expect((await cells(page))[1]).toBe(1);
    });

    test('a stone that is shut in says so', async ({ page }) => {
        await setUp(page, { white: [0, 5, 15, 8], black: [1, 9, 3, 23], turn: 1 });
        await click(page, 0);
        await expect(tip(page)).toContainText('shut in');
    });

    test('a mill waits for you to take a stone', async ({ page }) => {
        await setUp(page, { white: [0, 1], black: [9, 10, 11, 5], hand: [7, 5], turn: 1 });
        await click(page, 2);
        await expect(tip(page)).toContainText('A mill!');
        expect(await page.evaluate(() => game.pos.turn)).toBe(1);
        await click(page, 10); // safe in its mill
        await expect(tip(page)).toContainText('safe in a mill');
        expect((await cells(page))[10]).toBe(2);
        await page.evaluate(() => { pace.reply = 60000; });
        await click(page, 5);
        expect((await cells(page))[5]).toBe(0);
        expect(await page.evaluate(() => game.pos.turn)).toBe(2);
    });

    test('with three stones you may fly', async ({ page }) => {
        await setUp(page, { white: [0, 5, 15], black: [22, 10, 3, 2], turn: 1 });
        await expect(tip(page)).toContainText('fly');
        await click(page, 0);
        await click(page, 23);
        expect((await cells(page))[23]).toBe(1);
    });

    test('a board can be played from the keyboard alone', async ({ page }) => {
        await page.keyboard.press('ArrowUp');
        await page.keyboard.press('Enter');
        await expect.poll(() => whites(page)).toBe(1);
        await expect(page.locator('#live')).not.toBeEmpty();
    });

    test('the arrow keys can reach every point of every board', async ({ page }) => {
        expect(await page.evaluate(() => Object.values(BOARDS).map((board) => {
            const seen = new Set([0]);
            for (const i of seen) for (const d of Object.values(ARROWS)) seen.add(pointToward(board, i, d));
            return seen.size === board.points.length;
        }))).toEqual([true, true, true]);
    });

    test('browser shortcuts such as Ctrl+R are left alone', async ({ page }) => {
        await click(page, 4);
        await yourTurn(page);
        const stopped = await page.evaluate(() => !document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, bubbles: true, cancelable: true })));
        expect(stopped).toBe(false);
        expect(await whites(page)).toBe(1);
    });

    test('says when a draw is near', async ({ page }) => {
        await setUp(page, { white: [0, 5, 15, 8], black: [22, 10, 3, 2], turn: 1 });
        await page.evaluate(() => { game.pos.trail = Array.from({ length: QUIET_LIMIT - 9 }, (_, i) => `x${i}`); render(); });
        await expect(tip(page)).toContainText('draw in 9 turns');
    });
});

test.describe('help', () => {
    test.beforeEach(async ({ page }) => { await open(page); await begin(page); });
    const helps = (page) => page.evaluate(() => journey.helps);

    test('undo takes back your turn and the reply, and costs points', async ({ page }) => {
        await expect(page.locator('#btn-undo')).toBeDisabled();
        await click(page, 4);
        await yourTurn(page);
        await page.locator('#btn-undo').click();
        expect((await cells(page)).filter(Boolean)).toHaveLength(0);
        expect(await helps(page)).toBe(1);
        await expect(page.locator('#btn-undo')).toBeDisabled();
    });

    test('undo with a mill just made takes back only that, and is free', async ({ page }) => {
        await setUp(page, { white: [0, 1], black: [10, 5], hand: [7, 7], turn: 1 });
        await click(page, 2);
        await page.keyboard.press('u');
        await expect(tip(page)).not.toContainText('A mill!');
        expect(await page.evaluate(() => [game.draft, game.pos.cells[2], journey.helps])).toEqual([null, 0, 0]);
    });

    test('a hint shows a strong move once, down to the stone to take', async ({ page }) => {
        await setUp(page, WINNING);
        await page.keyboard.press('h');
        await page.keyboard.press('h');
        expect(await page.evaluate(() => [game.hint.from, game.hint.to, game.selected])).toEqual([4, 1, 4]);
        await expect(tip(page)).toContainText('ringed');
        expect(await helps(page)).toBe(1);
        await click(page, 1);
        await click(page, await page.evaluate(() => game.hint.take));
        expect(await page.evaluate(() => [game.hint, result.kind])).toEqual([null, 'won']);
    });

    test('restart begins the board again, and can be undone', async ({ page }) => {
        await click(page, 4);
        await yourTurn(page);
        await page.keyboard.press('r');
        expect((await cells(page)).filter(Boolean)).toHaveLength(0);
        await page.keyboard.press('u');
        expect((await cells(page))[4]).toBe(1);
        expect(await helps(page)).toBe(2);
    });

    test('Enter plays at the cursor, even just after a button was clicked', async ({ page }) => {
        await page.locator('#btn-hint').click();
        await page.keyboard.press('ArrowUp');
        await page.keyboard.press('Enter');
        await expect.poll(() => whites(page)).toBe(1);
        expect(await helps(page)).toBe(1);
    });

    test('a game taken up again after closing the page can be restarted', async ({ page }) => {
        await expect(page.locator('#btn-restart')).toBeDisabled();
        await click(page, 4);
        await yourTurn(page);
        await page.reload();
        await page.locator('#btn-start').click();
        await page.locator('#btn-restart').click();
        expect((await cells(page)).filter(Boolean)).toHaveLength(0);
        await expect(page.locator('#btn-restart')).toBeDisabled();
    });

    test('restart drops the reply Black was about to make', async ({ page }) => {
        await page.evaluate(() => { pace.reply = 100; });
        await click(page, 4);
        await page.keyboard.press('r');
        await page.waitForTimeout(300);
        expect((await cells(page)).filter(Boolean)).toHaveLength(0);
    });
});

test.describe('the journey', () => {
    test('a win pays points and opens the next place', async ({ page }) => {
        await open(page);
        await begin(page);
        await setUp(page, WINNING);
        await click(page, 4);
        await click(page, 1);
        await click(page, 9);
        await expect(title(page)).toHaveText('The Gatehouse is yours');
        await expect(page.locator('#overlay-text')).toContainText('160 points'); // 100 + 20 + 4 stones
        await expect(page.locator('#score')).toHaveText('160');
        await page.locator('#btn-start').click();
        await expect(page.locator('#place')).toHaveText('2/12');
        expect(await page.evaluate(() => localStorage.getItem('ninemensmorris-reached'))).toBe('2');
    });

    test('points fall with help but never below the least', async ({ page }) => {
        await open(page);
        expect(await page.evaluate(() => [winPoints(1, 4, 0), winPoints(12, 9, 0), winPoints(1, 4, 2), winPoints(1, 4, 9)]))
            .toEqual([160, 430, 100, 50]);
    });

    test('a loss uses a try and the place is played again', async ({ page }) => {
        await open(page);
        await begin(page, 12);
        await setUp(page, LOSING);
        await expect(title(page)).toHaveText('Black has this one');
        await expect(page.locator('#tries')).toHaveText('2');
        await page.locator('#btn-start').click();
        await expect(page.locator('#place')).toHaveText('12/12');
        expect((await cells(page)).filter(Boolean)).toHaveLength(0);
    });

    test('a draw costs nothing', async ({ page }) => {
        await open(page);
        await begin(page);
        await setUp(page, { white: [0, 5, 15, 8], black: [22, 10, 3, 2], turn: 1 });
        await page.evaluate(() => { game.pos.trail = Array.from({ length: QUIET_LIMIT - 1 }, (_, i) => `x${i}`); });
        await click(page, 0);
        await click(page, 9);
        await expect(title(page)).toHaveText('A draw');
        await expect(page.locator('#tries')).toHaveText('3');
    });

    test('winning the last place finishes the journey', async ({ page }) => {
        await open(page);
        await begin(page, 12);
        await setUp(page, WINNING);
        await click(page, 4);
        await click(page, 1);
        await click(page, 9);
        await expect(title(page)).toHaveText('The whole abbey');
        await expect(page.locator('#name-form')).toBeVisible();
    });

    test('a journey is picked up again after closing the page', async ({ page }) => {
        await open(page);
        await begin(page);
        await click(page, 4);
        await yourTurn(page);
        const before = await cells(page);
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Continue place 1');
        await page.locator('#btn-start').click();
        expect(await cells(page)).toEqual(before);
    });

    test('a page closed while Black is thinking goes on with the reply', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.evaluate(() => { pace.reply = 60000; });
        await click(page, 4);
        await page.reload();
        await quick(page);
        await page.locator('#btn-start').click();
        await yourTurn(page);
        expect((await cells(page)).filter(Boolean)).toHaveLength(2);
    });
});

test.describe('high scores', () => {
    const list = (page) => page.evaluate(() => loadScores());

    async function endWith(page, score) {
        await begin(page);
        await page.evaluate((s) => { journey.score = s; showMenu(); }, score);
        await page.locator('#btn-end').click();
    }

    test('a top five score is signed, kept and shown from the menu', async ({ page }) => {
        await open(page);
        await endWith(page, 250);
        await expect(title(page)).toHaveText('The journey ends');
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Ruth');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toContainText('Ruth');
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
        await expect(page.locator('#scores tbody')).toContainText('Ruth');
        await expect(page.locator('#scores tbody')).toContainText('250');
    });

    test('a new journey begun from the result has a working menu', async ({ page }) => {
        await open(page);
        await endWith(page, 0);
        await page.locator('#btn-start').click();
        await page.locator('#btn-menu').click();
        await expect(page.locator('#btn-start')).toHaveText('Continue place 1');
        await page.keyboard.press('m');
        await expect(overlay(page)).toBeHidden();
    });

    test('only five are kept, best first', async ({ page }) => {
        await open(page, { scores: FIVE });
        await endWith(page, 350);
        await page.keyboard.type('Boaz');
        await page.keyboard.press('Enter');
        expect((await list(page)).map((s) => s.name)).toEqual(['P0', 'P1', 'Boaz', 'P2', 'P3']);
    });

    test('a lower score, an equal fifth or nothing at all is not asked to sign', async ({ page }) => {
        await open(page, { scores: FIVE });
        for (const score of [50, 100, 0]) {
            await endWith(page, score);
            await expect(page.locator('#name-form')).toBeHidden();
            await expect(page.locator('#scores')).toBeVisible();
        }
        expect(await list(page)).toEqual(FIVE);
    });

    test('a name left blank, or a page closed before signing, still keeps the score', async ({ page }) => {
        await open(page);
        await endWith(page, 250);
        await page.locator('#btn-home').click();
        expect(await list(page)).toEqual([{ name: 'Friend', score: 250, place: 1 }]);
        await endWith(page, 300);
        await page.reload();
        expect((await list(page)).map((s) => s.score)).toEqual([300, 250]);
        await page.reload();
        expect(await list(page)).toHaveLength(2);
    });

    test('keys typed in a name are not taken for commands, and markup stays text', async ({ page }) => {
        await open(page);
        await endWith(page, 250);
        await page.keyboard.type('<b>mhru</b>');
        await expect(page.locator('#name-input')).toHaveValue('<b>mhru</b>');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tbody')).toContainText('<b>mhru</b>');
        expect(await page.locator('#scores b').count()).toBe(0);
    });

    test('damaged saves are ignored', async ({ page }) => {
        const bad = { scores: '{"a":', reached: '99', journey: { place: 1, score: 5, tries: 2, helps: 0, cells: '9'.repeat(24), hand: [1, 1], turn: 1 } };
        await open(page, bad);
        await expect(page.locator('#btn-start')).toHaveText('Begin');
        expect(await page.evaluate(() => [loadScores(), loadReached()])).toEqual([[], 1]);
        await open(page, { scores: [{ name: 'A', score: -4, place: 1 }, null, { name: 'B', score: 7, place: 40 }, { name: 'C', score: 7, place: 3 }] });
        expect(await list(page)).toEqual([{ name: 'C', score: 7, place: 3 }]);
    });

    test('a saved game that is already over is not opened', async ({ page }) => {
        for (const cells of ['1'.repeat(24), '112' + '0'.repeat(21)]) {
            await open(page, { journey: { place: 1, score: 5, tries: 2, helps: 0, cells, hand: [0, 0], turn: 2 } });
            await expect(page.locator('#btn-start')).toHaveText('Begin');
        }
    });

    test('works with storage blocked', async ({ page }) => {
        await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }));
        await page.goto(URL);
        await quick(page);
        await endWith(page, 250);
        await page.keyboard.type('Ruth');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tbody')).toContainText('Ruth');
    });
});

test.describe('fitting the window', () => {
    for (const [width, height] of [[1280, 720], [1024, 500], [320, 568], [1920, 1080], [700, 900]]) {
        test(`everything shows at ${width} x ${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page);
            await begin(page, 5);
            const m = await page.evaluate(() => ({
                over: [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight],
                canvas: canvas.getBoundingClientRect().toJSON(),
            }));
            expect(Math.max(...m.over)).toBeLessThanOrEqual(0);
            expect(m.canvas.width).toBeCloseTo(m.canvas.height, 0);
            expect(m.canvas.width).toBeGreaterThanOrEqual(Math.min(width, height) * 0.6);
        });
    }

    test('everything said below the board fits its two lines on a small phone', async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 568 });
        await open(page);
        await begin(page);
        const tall = await page.evaluate(() => {
            const tip = byId('tip');
            const lines = [...PLACES.map((p) => p.tip), 'That stone is safe in a mill. Take one that is not.', 'Three stones left: they can fly to any empty point.'];
            return lines.filter((text) => { tip.textContent = text; return tip.scrollHeight > tip.clientHeight; });
        });
        expect(tall).toEqual([]);
    });

    test('clicks land after the window changes size', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.setViewportSize({ width: 600, height: 700 });
        await expect.poll(() => page.evaluate(() => canvas.getBoundingClientRect().right <= innerWidth)).toBe(true);
        await click(page, 23);
        expect((await cells(page))[23]).toBe(1);
    });
});

test('the board, stones and all, is drawn for each kind of board', async ({ page }) => {
    await open(page);
    const looks = [];
    for (const place of [1, 2, 5]) {
        await begin(page, place);
        looks.push(await page.evaluate(() => canvas.toDataURL()));
    }
    expect(new Set(looks).size).toBe(3);
});
