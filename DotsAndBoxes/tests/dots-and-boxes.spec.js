const { test, expect } = require('@playwright/test');
const { URL, quick, open, begin, setUp, position, drawn, spot, click, waitForTurn, WINNING, LOSING } = require('./helpers');

const title = (page) => page.locator('#overlay-title');
const overlay = (page) => page.locator('#overlay');
const tip = (page) => page.locator('#tip');
const start = (page) => page.locator('#btn-start');
const FIVE = [500, 400, 300, 200, 100].map((score, i) => ({ name: `P${i}`, score, field: 1 }));

test.describe('the menu', () => {
    test('comes first, with nothing stored and no picker', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page);
        await expect(page).toHaveTitle('Dots and Boxes');
        await expect(title(page)).toHaveText('Dots and Boxes');
        await expect(page.locator('#picker')).toBeHidden();
        await expect(page.locator('#btn-end')).toBeHidden();
        await page.keyboard.press('Enter');
        await expect(overlay(page)).toBeHidden();
        await expect(page.locator('#field')).toHaveText('1/12');
        expect(errors).toEqual([]);
    });

    test('how to play and high scores open from it and go back', async ({ page }) => {
        await open(page, { scores: FIVE });
        await page.locator('#btn-help').click();
        await expect(title(page)).toHaveText('How to play');
        await page.locator('#btn-home').click();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        await page.keyboard.press('Escape');
        await expect(title(page)).toHaveText('Dots and Boxes');
    });

    test('a field already reached can be chosen, with its verse', async ({ page }) => {
        await open(page, { reached: '3' });
        await expect(page.locator('#pick-name')).toHaveText(/^3\. /);
        await page.locator('#btn-next').click({ force: true }); // marked as disabled
        await expect(page.locator('#pick-name')).toHaveText(/^3\. /);
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-name')).toHaveText(/^2\. /);
        await expect(page.locator('#overlay-verse')).toContainText('Psalm 100:3');
        await start(page).click();
        await expect(page.locator('#field')).toHaveText('2/12');
    });

    test('Red waits while the menu is open', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.evaluate(() => { pace.reply = 150; });
        await click(page, 0);
        await page.keyboard.press('m');
        await expect(overlay(page)).toBeVisible();
        await page.waitForTimeout(350);
        expect(await drawn(page)).toBe(1);
        await page.keyboard.press('Escape');
        await expect.poll(() => drawn(page)).toBe(2);
    });
});

test.describe('playing', () => {
    test.beforeEach(async ({ page }) => { await open(page); await begin(page); });

    test('a click draws a line and Red answers', async ({ page }) => {
        await click(page, 4);
        await waitForTurn(page);
        const { lines } = await position(page);
        expect(lines[4]).toBe(1);
        expect(lines.filter((v) => v < 0)).toEqual([-1]);
    });

    test('closing a box claims it, and you go again', async ({ page }) => {
        await setUp(page, { left: [0, 1, 11] });
        await click(page, 0);
        expect((await position(page)).boxes[0]).toBe(1);
        expect(await page.evaluate(() => yourTurn())).toBe(true);
        await expect(tip(page)).toContainText('again');
        await expect(page.locator('#blue-count')).toHaveText('7');
    });

    test('Red goes on drawing for as long as it closes boxes', async ({ page }) => {
        await page.evaluate(() => { FIELDS[0].skill = { playouts: 0 }; });
        await setUp(page, { left: [0, 1, 2, 11], turn: -1 });
        await expect.poll(() => drawn(page)).toBe(24);
        await expect(page.locator('#red-count')).toHaveText('4');
    });

    test('a click on a line already drawn is refused, and does not draw the one beside it', async ({ page }) => {
        await click(page, 4);
        await waitForTurn(page);
        const before = await drawn(page);
        await click(page, 4);
        expect(await drawn(page)).toBe(before);
        await expect(tip(page)).toContainText('already drawn');
    });

    test('a click anywhere along a line finds it, even close to a dot', async ({ page }) => {
        const p = await spot(page, 4);
        const size = await page.evaluate(() => view.size);
        await page.mouse.click(p.x + size * 0.38, p.y + 3);
        expect((await position(page)).lines[4]).toBe(1);
    });

    test('the line under the mouse is shown before it is drawn', async ({ page }) => {
        const p = await spot(page, 4);
        await page.mouse.move(p.x, p.y);
        expect(await page.evaluate(() => hover)).toBe(4);
        expect(await drawn(page)).toBe(0);
        await page.mouse.move(2, 2);
        expect(await page.evaluate(() => hover)).toBe(-1);
    });

    test('the right mouse button draws nothing', async ({ page }) => {
        const p = await spot(page, 4);
        await page.mouse.click(p.x, p.y, { button: 'right' });
        expect(await drawn(page)).toBe(0);
    });

    test('a press made during Red’s turn, or under a menu opened since, draws nothing', async ({ page }) => {
        const [first, second] = [await spot(page, 4), await spot(page, 20)];
        await page.mouse.move(first.x, first.y);
        await page.mouse.down();
        await page.keyboard.press('m');
        await page.mouse.up();
        expect(await drawn(page)).toBe(0);
        await page.keyboard.press('m');

        await page.evaluate(() => { pace.reply = 200; });
        await page.mouse.click(first.x, first.y);
        await page.mouse.move(second.x, second.y);
        await page.mouse.down();
        await waitForTurn(page);
        await page.mouse.up();
        expect(await drawn(page)).toBe(2);
    });

    test('Red does not wait as long between the boxes of one turn', async ({ page }) => {
        const waits = await page.evaluate(() => {
            pace.reply = 500;
            const seen = [];
            window.setTimeout = (fn, ms) => { seen.push(ms); return 0; };
            game.pos = { ...game.pos, turn: RED };
            game.again = false;
            awaitRed();
            game.again = true;
            awaitRed();
            return seen;
        });
        expect(waits).toEqual([500, 250]);
    });

    test('clicks during Red’s turn do nothing', async ({ page }) => {
        await page.evaluate(() => { pace.reply = 60000; });
        await click(page, 4);
        await click(page, 5);
        expect(await drawn(page)).toBe(1);
        await expect(tip(page)).toContainText('Red is thinking');
    });

    test('a field can be played from the keyboard alone', async ({ page }) => {
        await page.keyboard.press('ArrowRight'); // only shows where the keys are
        await page.keyboard.press('ArrowRight');
        const at = await page.evaluate(() => cursor);
        expect(at).toBeGreaterThan(0);
        await page.keyboard.press('Enter');
        await waitForTurn(page);
        expect((await position(page)).lines[at]).toBe(1);
        await expect(page.locator('#live')).not.toBeEmpty();
    });

    test('the arrow keys can reach every line of every field, and go back the way they came', async ({ page }) => {
        expect(await page.evaluate(() => FIELDS.filter(({ board }) => {
            const seen = new Set([0]);
            for (const i of seen) for (const d of Object.values(ARROWS)) seen.add(lineToward(board, i, d));
            return seen.size !== board.lines.length;
        }).map((f) => f.name))).toEqual([]);
        expect(await page.evaluate(() => {
            const down = lineToward(FIELDS[0].board, 4, ARROWS.ArrowDown);
            return lineToward(FIELDS[0].board, down, ARROWS.ArrowUp);
        })).toBe(4);
    });

    test('browser shortcuts such as Ctrl+R are left alone', async ({ page }) => {
        await click(page, 4);
        await waitForTurn(page);
        const stopped = await page.evaluate(() => !document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, bubbles: true, cancelable: true })));
        expect(stopped).toBe(false);
        expect(await drawn(page)).toBe(2);
    });
});

test.describe('help', () => {
    test.beforeEach(async ({ page }) => { await open(page); await begin(page); });
    const helps = (page) => page.evaluate(() => journey.helps);

    test('undo takes back your line and the reply, and costs points', async ({ page }) => {
        await expect(page.locator('#btn-undo')).toBeDisabled();
        await click(page, 12);
        await waitForTurn(page);
        await page.locator('#btn-undo').click();
        expect(await drawn(page)).toBe(0);
        expect(await helps(page)).toBe(1);
        await expect(page.locator('#btn-undo')).toBeDisabled();
    });

    test('a hint marks a good line, and asking twice costs once', async ({ page }) => {
        await setUp(page, WINNING);
        await page.keyboard.press('h');
        await page.keyboard.press('h');
        expect(await page.evaluate(() => game.hint)).toBe(0);
        await expect(tip(page)).toContainText('gold');
        expect(await helps(page)).toBe(1);
    });

    test('restart begins the field again, and can be undone', async ({ page }) => {
        await expect(page.locator('#btn-restart')).toBeDisabled();
        await click(page, 12);
        await waitForTurn(page);
        await page.keyboard.press('r');
        expect(await drawn(page)).toBe(0);
        await page.keyboard.press('u');
        expect((await position(page)).lines[12]).toBe(1);
        expect(await helps(page)).toBe(2);
    });

    test('restart drops the reply Red was about to make', async ({ page }) => {
        await page.evaluate(() => { pace.reply = 100; });
        await click(page, 12);
        await page.keyboard.press('r');
        await page.waitForTimeout(300);
        expect(await drawn(page)).toBe(0);
    });

    test('Enter draws the line the keys are on, even just after a button was clicked', async ({ page }) => {
        await page.locator('#btn-hint').click();
        await page.keyboard.press('ArrowUp');
        await page.keyboard.press('Enter');
        await waitForTurn(page);
        expect(await drawn(page)).toBe(2);
        expect(await helps(page)).toBe(1);
    });

    test('undo takes back only the last line when you have gone again', async ({ page }) => {
        await setUp(page, { left: [0, 1, 11] });
        await click(page, 0);
        await page.keyboard.press('u');
        const pos = await position(page);
        expect([pos.lines[0], pos.boxes[0], pos.turn]).toEqual([0, 0, 1]);
    });
});

test.describe('the journey', () => {
    test('a win pays points and opens the next field', async ({ page }) => {
        await open(page);
        await begin(page);
        await setUp(page, WINNING);
        await click(page, 0);
        await expect(title(page)).toHaveText('The Home Pasture is yours');
        await expect(page.locator('#overlay-text')).toContainText('145 points'); // 100 + 20 + 5 x (7 boxes - 2)
        await expect(page.locator('#score')).toHaveText('145');
        await start(page).click();
        await expect(page.locator('#field')).toHaveText('2/12');
        expect(await drawn(page)).toBe(0);
        expect(await page.evaluate(() => localStorage.getItem('dotsandboxes-reached'))).toBe('2');
    });

    test('points rise with the field and the lead and fall with help, to a least', async ({ page }) => {
        await open(page);
        expect(await page.evaluate(() => [winPoints(1, 5, 0), winPoints(12, 5, 0), winPoints(1, 1, 0), winPoints(1, 5, 2), winPoints(1, 5, 9)]))
            .toEqual([145, 365, 125, 85, 50]);
    });

    test('a loss uses a try and the field is played again', async ({ page }) => {
        await open(page);
        await begin(page, 12);
        await setUp(page, { ...LOSING, red: 30 });
        await expect(title(page)).toHaveText('Red has this one');
        await expect(page.locator('#tries')).toHaveText('2');
        await start(page).click();
        await expect(page.locator('#field')).toHaveText('12/12');
        expect(await drawn(page)).toBe(0);
    });

    test('the last try lost ends the journey', async ({ page }) => {
        await open(page);
        await begin(page, 12);
        await page.evaluate(() => { journey.tries = 1; });
        await setUp(page, { ...LOSING, red: 30 });
        await expect(title(page)).toHaveText('The journey ends');
        await expect(start(page)).toHaveText('Begin at field 12');
    });

    test('winning the last field finishes the journey', async ({ page }) => {
        await open(page);
        await begin(page, 12);
        await setUp(page, WINNING);
        await click(page, 0);
        await expect(title(page)).toHaveText('All twelve fields');
        await expect(page.locator('#name-form')).toBeVisible();
    });

    test('the whole field is seen before the result covers it', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.evaluate(() => { pace.result = 300; });
        await setUp(page, WINNING);
        await click(page, 0);
        await expect(overlay(page)).toBeHidden();
        await expect(title(page)).toHaveText('The Home Pasture is yours');
    });

    test('a journey is picked up again after closing the page', async ({ page }) => {
        await open(page);
        await begin(page);
        await click(page, 12);
        await waitForTurn(page);
        const before = await position(page);
        await page.reload();
        await expect(start(page)).toHaveText('Continue field 1');
        await start(page).click();
        expect(await position(page)).toEqual(before);
    });

    test('a page closed while Red is thinking goes on with the reply', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.evaluate(() => { pace.reply = 60000; });
        await click(page, 12);
        await page.reload();
        await quick(page);
        await start(page).click();
        await waitForTurn(page);
        expect(await drawn(page)).toBe(2);
    });
});

test.describe('two players', () => {
    const pair = (page) => page.locator('#btn-pair');

    test('blue and red take turns on the four by four board', async ({ page }) => {
        await open(page);
        await pair(page).click();
        await expect(overlay(page)).toBeHidden();
        await expect(page.locator('#score')).toBeHidden();
        await expect(tip(page)).toContainText('Blue');
        await click(page, 5);
        await expect(tip(page)).toContainText('Red');
        await click(page, 9);
        const pos = await position(page);
        expect(pos.boxes).toHaveLength(16);
        expect(pos.lines).toHaveLength(40);
        expect([pos.lines[5], pos.lines[9]]).toEqual([1, -1]);
    });

    test('either can win, or neither, and play again', async ({ page }) => {
        await open(page);
        await pair(page).click();
        for (const [red, said] of [[10, 'Red wins!'], [2, 'Blue wins!'], [8, 'A draw']]) {
            await setUp(page, { left: [0], red });
            await click(page, 0);
            await expect(title(page)).toHaveText(said);
            await expect(page.locator('#name-form')).toBeHidden();
            await start(page).click();
            await expect(overlay(page)).toBeHidden();
            expect(await drawn(page)).toBe(0);
            expect(await page.evaluate(() => game.pair)).toBe(true);
        }
    });

    test('undo is free and takes back one line', async ({ page }) => {
        await open(page);
        await pair(page).click();
        await click(page, 5);
        await click(page, 9);
        await page.keyboard.press('u');
        expect(await drawn(page)).toBe(1);
        await expect(tip(page)).toContainText('Red');
    });

    test('leaves the journey as it was, and both can be gone back to', async ({ page }) => {
        await open(page);
        await begin(page);
        await click(page, 4);
        await waitForTurn(page);
        const before = await position(page);
        await page.keyboard.press('m');
        await pair(page).click();
        await click(page, 5);
        await page.keyboard.press('m');
        await expect(pair(page)).toHaveText('Continue two players');
        await expect(start(page)).toHaveText('Continue field 1');
        await start(page).click();
        expect(await position(page)).toEqual(before);
        await expect(page.locator('#score')).toBeVisible();
        await page.reload();
        await pair(page).click();
        expect((await position(page)).lines[5]).toBe(1);
    });

    test('a journey can be ended from the menu over a two player game', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.evaluate(() => { journey.score = 250; showMenu(); });
        await pair(page).click();
        await page.keyboard.press('m');
        await page.locator('#btn-end').click();
        await expect(title(page)).toHaveText('The journey ends');
        await expect(page.locator('#score')).toHaveText('250');
        await page.keyboard.type('Ruth');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toContainText('Ruth');
        await expect(page.locator('#scores .mine')).toContainText('250');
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
        expect(await list(page)).toEqual([{ name: 'Friend', score: 250, field: 1 }]);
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
        await open(page, { scores: '{"a":', reached: '99', pair: '[1,2]', journey: { field: 1, score: 5, tries: 2, helps: 0, pos: 'x' } });
        await expect(start(page)).toHaveText('Begin');
        await expect(page.locator('#btn-pair')).toHaveText('Two players');
        expect(await page.evaluate(() => [loadScores(), loadReached()])).toEqual([[], 1]);
        await open(page, { scores: [{ name: 'A', score: -4, field: 1 }, null, { name: 'B', score: 7, field: 40 }, { name: 'C', score: 7, field: 3 }] });
        expect(await list(page)).toEqual([{ name: 'C', score: 7, field: 3 }]);
    });

    test('a saved game that is over, or could never have been, is not opened', async ({ page }) => {
        const good = { lines: Array(24).fill(0), boxes: Array(9).fill(0), turn: 1 };
        for (const wrong of [
            { lines: Array(24).fill(1), boxes: Array(9).fill(1) }, // over
            { boxes: [1, 0, 0, 0, 0, 0, 0, 0, 0] },                // a box without its sides
            { lines: Array(24).fill(0.5) },
            { turn: 0 },
        ]) {
            await open(page, { journey: { field: 1, score: 5, tries: 2, helps: 0, pos: { ...good, ...wrong } } });
            await expect(start(page)).toHaveText('Begin');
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
            for (const field of [4, 12]) {
                await begin(page, field);
                const m = await page.evaluate(() => {
                    const box = canvas.getBoundingClientRect();
                    return {
                        over: Math.max(document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight),
                        inside: box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight,
                        shape: box.width / box.height - (game.board.cols + 2 * PAD) / (game.board.rows + 2 * PAD),
                        tall: box.height,
                    };
                });
                expect(m.over).toBeLessThanOrEqual(0);
                expect(m.inside).toBe(true);
                expect(Math.abs(m.shape)).toBeLessThan(0.02);
                expect(m.tall).toBeGreaterThanOrEqual(Math.min(width, height) * 0.6);
            }
        });
    }

    test('everything said below the board fits its two lines on a small phone', async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 568 });
        await open(page);
        await begin(page);
        const tall = await page.evaluate(() => {
            const box = byId('tip');
            return [...FIELDS.map((f) => f.tip), ...Object.values(SAYINGS)]
                .filter((text) => { box.textContent = text; return box.scrollHeight > box.clientHeight; });
        });
        expect(tall).toEqual([]);
    });

    test('clicks land after the window changes size', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.setViewportSize({ width: 600, height: 700 });
        await expect.poll(() => page.evaluate(() => canvas.getBoundingClientRect().right <= innerWidth)).toBe(true);
        await click(page, 23);
        expect((await position(page)).lines[23]).toBe(1);
    });
});

test('each field looks different, and lines and boxes show on it', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    const looks = [];
    for (const field of [1, 3, 10]) {
        await begin(page, field);
        looks.push(await page.evaluate(() => canvas.toDataURL()));
        await setUp(page, { left: [0, 1], red: 3 });
        looks.push(await page.evaluate(() => canvas.toDataURL()));
    }
    expect(new Set(looks).size).toBe(6);
});
