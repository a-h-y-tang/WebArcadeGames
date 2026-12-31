const { test, expect } = require('@playwright/test');
const { URL, quick, open, begin, setUp, position, planted, click, waitForTurn, WINNING, LOSING } = require('./helpers');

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
        await expect(page).toHaveTitle('Chain Reaction');
        await expect(title(page)).toHaveText('Chain Reaction');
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
        await expect(title(page)).toHaveText('Chain Reaction');
    });

    test('a field already reached can be chosen, with its verse', async ({ page }) => {
        await open(page, { reached: '3' });
        await expect(page.locator('#pick-name')).toHaveText(/^3\. /);
        await page.locator('#btn-next').click({ force: true }); // marked as disabled
        await expect(page.locator('#pick-name')).toHaveText(/^3\. /);
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-name')).toHaveText(/^2\. /);
        await expect(page.locator('#overlay-verse')).toContainText('Matthew 6:28');
        await start(page).click();
        await expect(page.locator('#field')).toHaveText('2/12');
    });

    test('Blue waits while the menu is open', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.evaluate(() => { pace.reply = 150; });
        await click(page, 0);
        await page.keyboard.press('m');
        await expect(overlay(page)).toBeVisible();
        await page.waitForTimeout(350);
        expect(await planted(page)).toBe(1);
        await page.keyboard.press('Escape');
        await expect.poll(() => planted(page)).toBe(2);
    });
});

test.describe('playing', () => {
    test.beforeEach(async ({ page }) => { await open(page); await begin(page); });

    test('a click plants a flower and Blue answers', async ({ page }) => {
        await click(page, 12);
        await waitForTurn(page);
        const pos = await position(page);
        expect(pos[12]).toBe(1);
        expect(pos.filter((v) => v < 0)).toEqual([-1]);
        await expect(page.locator('#red-left')).toHaveText('1');
        await expect(page.locator('#blue-left')).toHaveText('1');
    });

    test('a click on a blue plot is refused, and says why', async ({ page }) => {
        await setUp(page, { 6: -1, 12: 1 });
        await click(page, 6);
        expect(await planted(page)).toBe(2);
        await expect(tip(page)).toContainText('Blue');
    });

    test('a click on a stone says why too', async ({ page }) => {
        await begin(page, 5);
        const p = await page.evaluate(() => {
            const box = canvas.getBoundingClientRect();
            return { x: box.left + 2.5 * plotSize(), y: box.top + 1.5 * plotSize() };
        });
        await page.mouse.click(p.x, p.y);
        await expect(tip(page)).toContainText('Nothing grows');
        expect(await planted(page)).toBe(0);
    });

    test('bursts are shown a round at a time, and nobody can play until they settle', async ({ page }) => {
        await setUp(page, { 0: 1, 1: -2, 24: -1 });
        await page.evaluate(() => { Object.assign(pace, { wave: 250, reply: 60000 }); });
        await click(page, 0);
        expect(await page.evaluate(() => [Boolean(motion), yourTurn(), shownPosition()[2]])).toEqual([true, false, 0]);
        await expect.poll(() => page.evaluate(() => [motion, shownPosition()[2]])).toEqual([null, 1]);
        await expect(page.locator('#red-left')).toHaveText('4');
    });

    test('a very long run of bursts is over in a few seconds', async ({ page }) => {
        expect(await page.evaluate(() => {
            pace.wave = 260;
            return animate(newPosition(game.board), 0, Array(400).fill({ burst: [0], pos: newPosition(game.board) }));
        })).toBeLessThanOrEqual(3000);
    });

    test('with reduced motion the bursts are not animated', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await setUp(page, { 0: 1, 1: -2, 24: -1 });
        await page.evaluate(() => { Object.assign(pace, { wave: 60000, reply: 60000 }); });
        await click(page, 0);
        expect(await page.evaluate(() => [motion, game.pos[2]])).toEqual([null, 1]);
    });

    test('a field can be played from the keyboard alone', async ({ page }) => {
        await page.keyboard.press('ArrowRight'); // only shows where the keys are
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Enter');
        await waitForTurn(page);
        expect((await position(page))[1]).toBe(1);
        await expect(page.locator('#live')).not.toBeEmpty();
    });

    test('the arrow keys can reach every plot of every field', async ({ page }) => {
        expect(await page.evaluate(() => FIELDS.filter(({ board }) => {
            const seen = new Set([0]);
            for (const i of seen) for (const d of Object.values(ARROWS)) seen.add(plotToward(board, i, d));
            return seen.size !== board.plots.length;
        }).map((f) => f.name))).toEqual([]);
    });

    test('browser shortcuts such as Ctrl+R are left alone', async ({ page }) => {
        await click(page, 12);
        await waitForTurn(page);
        const stopped = await page.evaluate(() => !document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, bubbles: true, cancelable: true })));
        expect(stopped).toBe(false);
        expect(await planted(page)).toBe(2);
    });
});

test.describe('help', () => {
    test.beforeEach(async ({ page }) => { await open(page); await begin(page); });
    const helps = (page) => page.evaluate(() => journey.helps);

    test('undo takes back your turn and the reply, and costs points', async ({ page }) => {
        await expect(page.locator('#btn-undo')).toBeDisabled();
        await click(page, 12);
        await waitForTurn(page);
        await page.locator('#btn-undo').click();
        expect(await planted(page)).toBe(0);
        expect(await helps(page)).toBe(1);
        await expect(page.locator('#btn-undo')).toBeDisabled();
    });

    test('a hint rings a strong plot, and asking twice costs once', async ({ page }) => {
        await setUp(page, WINNING);
        await page.keyboard.press('h');
        await page.keyboard.press('h');
        expect(await page.evaluate(() => game.hint)).toBe(0);
        await expect(tip(page)).toContainText('ringed');
        expect(await helps(page)).toBe(1);
    });

    test('restart begins the field again, and can be undone', async ({ page }) => {
        await expect(page.locator('#btn-restart')).toBeDisabled();
        await click(page, 12);
        await waitForTurn(page);
        await page.keyboard.press('r');
        expect(await planted(page)).toBe(0);
        await page.keyboard.press('u');
        expect((await position(page))[12]).toBe(1);
        expect(await helps(page)).toBe(2);
    });

    test('restart drops the reply Blue was about to make', async ({ page }) => {
        await page.evaluate(() => { pace.reply = 100; });
        await click(page, 12);
        await page.keyboard.press('r');
        await page.waitForTimeout(300);
        expect(await planted(page)).toBe(0);
    });

    test('Enter plants at the cursor, even just after a button was clicked', async ({ page }) => {
        await page.locator('#btn-hint').click();
        await page.keyboard.press('ArrowUp');
        await page.keyboard.press('Enter');
        await waitForTurn(page);
        expect(await planted(page)).toBe(2);
        expect(await helps(page)).toBe(1);
    });
});

test.describe('the journey', () => {
    test('a win pays points and opens the next field', async ({ page }) => {
        await open(page);
        await begin(page);
        await setUp(page, WINNING);
        await click(page, 0);
        await expect(title(page)).toHaveText('The Garden Plot is all red');
        await expect(page.locator('#overlay-text')).toContainText('235 points'); // 100 + 20 + 5 x (25 plots - 2 turns)
        await expect(page.locator('#score')).toHaveText('235');
        await start(page).click();
        await expect(page.locator('#field')).toHaveText('2/12');
        expect(await planted(page)).toBe(0);
        expect(await page.evaluate(() => localStorage.getItem('chainreaction-reached'))).toBe('2');
    });

    test('points rise with the field and fall with turns and help, to a least', async ({ page }) => {
        await open(page);
        expect(await page.evaluate(() => [winPoints(1, 5, 0), winPoints(12, 5, 0), winPoints(1, -3, 0), winPoints(1, 5, 2), winPoints(1, 5, 9)]))
            .toEqual([145, 365, 120, 85, 50]);
    });

    test('a loss uses a try and the field is played again', async ({ page }) => {
        await open(page);
        await begin(page, 12);
        await setUp(page, LOSING);
        await expect(title(page)).toHaveText('Blue has this one');
        await expect(page.locator('#tries')).toHaveText('2');
        await start(page).click();
        await expect(page.locator('#field')).toHaveText('12/12');
        expect(await planted(page)).toBe(0);
    });

    test('the last try lost ends the journey', async ({ page }) => {
        await open(page);
        await begin(page, 12);
        await page.evaluate(() => { journey.tries = 1; });
        await setUp(page, LOSING);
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
        await expect(title(page)).toHaveText('The Garden Plot is all red');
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

    test('a page closed while Blue is thinking goes on with the reply', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.evaluate(() => { pace.reply = 60000; });
        await click(page, 12);
        await page.reload();
        await quick(page);
        await start(page).click();
        await waitForTurn(page);
        expect(await planted(page)).toBe(2);
    });
});

test.describe('two players', () => {
    const pair = (page) => page.locator('#btn-pair');

    test('red and blue take turns on the six by six field', async ({ page }) => {
        await open(page);
        await pair(page).click();
        await expect(overlay(page)).toBeHidden();
        await expect(page.locator('#score')).toBeHidden();
        await expect(tip(page)).toContainText('Red');
        await click(page, 14);
        await expect(tip(page)).toContainText('Blue');
        await click(page, 14); // red's
        await click(page, 21);
        const pos = await position(page);
        expect(pos).toHaveLength(36);
        expect([pos[14], pos[21]]).toEqual([1, -1]);
    });

    test('either can win, and play again', async ({ page }) => {
        await open(page);
        await pair(page).click();
        await setUp(page, { 0: -1, 1: 2 });
        await click(page, 0);
        await expect(title(page)).toHaveText('Blue wins!');
        await expect(page.locator('#name-form')).toBeHidden();
        await start(page).click();
        await expect(overlay(page)).toBeHidden();
        expect(await planted(page)).toBe(0);
        expect(await page.evaluate(() => game.pair)).toBe(true);
    });

    test('undo is free and takes back one turn', async ({ page }) => {
        await open(page);
        await pair(page).click();
        await click(page, 14);
        await click(page, 21);
        await page.keyboard.press('u');
        expect(await planted(page)).toBe(1);
        await expect(tip(page)).toContainText('Blue');
    });

    test('leaves the journey as it was, and both can be gone back to', async ({ page }) => {
        await open(page);
        await begin(page);
        await click(page, 12);
        await waitForTurn(page);
        const before = await position(page);
        await page.keyboard.press('m');
        await pair(page).click();
        await click(page, 14);
        await page.keyboard.press('m');
        await expect(pair(page)).toHaveText('Continue two players');
        await expect(start(page)).toHaveText('Continue field 1');
        await start(page).click();
        expect(await position(page)).toEqual(before);
        await expect(page.locator('#score')).toBeVisible();
        await page.reload();
        await pair(page).click();
        expect((await position(page))[14]).toBe(1);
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

    test('a saved game that is over, or could never settle, is not opened', async ({ page }) => {
        const empty = Array(25).fill(0);
        for (const flowers of [{ 0: 1, 1: 1 }, { 0: 2, 1: -1 }, { 0: 0.5, 1: -1 }]) {
            await open(page, { journey: { field: 1, score: 5, tries: 2, helps: 0, pos: Object.assign([...empty], flowers) } });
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
                        shape: box.width / box.height - game.board.cols / game.board.rows,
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
            return [...FIELDS.map((f) => f.tip), ...Object.values(REFUSED)]
                .filter((text) => { box.textContent = text; return box.scrollHeight > box.clientHeight; });
        });
        expect(tall).toEqual([]);
    });

    test('clicks land after the window changes size', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.setViewportSize({ width: 600, height: 700 });
        await expect.poll(() => page.evaluate(() => canvas.getBoundingClientRect().right <= innerWidth)).toBe(true);
        await click(page, 24);
        expect((await position(page))[24]).toBe(1);
    });
});

test('each field looks different, and flowers show on it', async ({ page }) => {
    await open(page);
    const looks = [];
    for (const field of [1, 3, 10]) {
        await begin(page, field);
        looks.push(await page.evaluate(() => canvas.toDataURL()));
        await setUp(page, { 0: 1, 1: -1 });
        looks.push(await page.evaluate(() => canvas.toDataURL()));
    }
    expect(new Set(looks).size).toBe(6);
});
