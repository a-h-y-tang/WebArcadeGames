const { test, expect } = require('@playwright/test');
const { GAME_URL, open, finishWith } = require('./helpers');

const columnPoint = (page, col) => page.evaluate((c) => {
    const box = canvas.getBoundingClientRect();
    return { x: box.left + ((c + 0.5) * box.width) / 7, y: box.top + box.height / 2 };
}, col);
const clickColumn = async (page, col) => {
    const { x, y } = await columnPoint(page, col);
    await page.mouse.click(x, y);
};
const anchors = (page, side) => page.evaluate((s) => game.pos.cells.filter((v) => v === s).length, side);
const yourTurnAgain = (page) => page.waitForFunction(() => yourTurn());

test.describe('Four Anchors', () => {
    let errors;
    test.beforeEach(async ({ page }) => {
        errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page);
    });
    test.afterEach(() => { expect(errors).toEqual([]); });

    test.describe('menu', () => {
        test('opens with its name and verse, and no trademark', async ({ page }) => {
            await expect(page).toHaveTitle('Four Anchors');
            await expect(page.locator('#overlay-title')).toHaveText('Four Anchors');
            await expect(page.locator('#overlay-verse')).toContainText('Acts 27:29');
            await expect(page.locator('html')).not.toContainText(/connect\s*(four|4)/i);
        });

        test('high scores and help open from the menu and go back to it', async ({ page }) => {
            await page.click('#btn-scores');
            await expect(page.locator('#overlay-title')).toHaveText('High scores');
            await expect(page.locator('#overlay-text')).toContainText('No scores yet');
            await page.click('#btn-home');
            await page.click('#btn-help');
            await expect(page.locator('#overlay-title')).toHaveText('How to play');
            await page.keyboard.press('Escape');
            await expect(page.locator('#btn-start')).toHaveText('Set sail');
        });

        test('a place already reached can be started from', async ({ page }) => {
            await expect(page.locator('#picker')).toBeHidden();
            await page.evaluate(() => localStorage.setItem('four-anchors-reached', '4'));
            await page.reload();
            await expect(page.locator('#pick-name')).toContainText('4. ');
            await page.click('#btn-next', { force: true }); // no further than was reached
            await expect(page.locator('#pick-name')).toContainText('4. ');
            await page.click('#btn-prev');
            await page.click('#btn-start');
            await expect(page.locator('#place')).toHaveText('3/12');
        });

        test('the board cannot be played while a menu is open', async ({ page }) => {
            await page.click('#btn-start');
            await page.click('#btn-menu');
            await page.keyboard.press('4');
            expect(await anchors(page, 1)).toBe(0);
            expect(await page.evaluate(() => wrap.inert)).toBe(true);
            await page.keyboard.press('Escape');
            await expect(page.locator('#overlay')).toBeHidden();
        });
    });

    test.describe('playing', () => {
        test.beforeEach(async ({ page }) => { await page.click('#btn-start'); });

        test('clicking a column casts there, and Yellow answers', async ({ page }) => {
            await clickColumn(page, 5);
            await yourTurnAgain(page);
            expect(await page.evaluate(() => game.pos.cells[40])).toBe(1);
            expect(await anchors(page, 2)).toBe(1);
        });

        test('a press can slide to another column, or off the board to change your mind', async ({ page }) => {
            const from = await columnPoint(page, 1), to = await columnPoint(page, 4);
            await page.mouse.move(from.x, from.y);
            await page.mouse.down();
            await page.mouse.move(from.x, 1);
            await page.mouse.up();
            expect(await anchors(page, 1)).toBe(0);
            await page.mouse.move(from.x, from.y);
            await page.mouse.down();
            await page.mouse.move(to.x, to.y);
            await page.mouse.up();
            expect(await page.evaluate(() => game.pos.cells[39])).toBe(1);
        });

        test('only the main mouse button casts', async ({ page }) => {
            const { x, y } = await columnPoint(page, 2);
            await page.mouse.click(x, y, { button: 'right' });
            expect(await anchors(page, 1)).toBe(0);
        });

        test('keys 1 to 7 cast in their column', async ({ page }) => {
            await page.keyboard.press('1');
            await yourTurnAgain(page);
            await page.keyboard.press('7');
            await yourTurnAgain(page);
            const at = await page.evaluate(() => [game.pos.cells[35], game.pos.cells[41]]);
            expect(at).toEqual([1, 1]);
        });

        test('the arrows choose a column, read it out, and Enter casts', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            await expect(page.locator('#live')).toContainText('Column 3');
            await page.keyboard.press('ArrowLeft');
            await page.keyboard.press('Enter');
            expect(await page.evaluate(() => game.pos.cells[36])).toBe(1);
        });

        test('a full column is refused and says so', async ({ page }) => {
            await page.evaluate(() => game.setUp({ rows: ['2000000', '1000000', '2000000', '1000000', '2000000', '1000000'] }));
            await page.keyboard.press('1');
            await expect(page.locator('#live')).toContainText('full');
            expect(await page.evaluate(() => game.pos.turn)).toBe(1);
        });

        test('nobody can play out of turn', async ({ page }) => {
            await page.evaluate(() => { pace.reply = 60_000; });
            await page.keyboard.press('4');
            await page.keyboard.press('4');
            expect(await anchors(page, 1)).toBe(1);
            await expect(page.locator('#tip')).toContainText('Yellow is choosing');
        });

        test('Yellow waits while the menu is open', async ({ page }) => {
            await page.evaluate(() => { pace.reply = 80; });
            await page.keyboard.press('4');
            await page.click('#btn-menu');
            await page.waitForTimeout(200);
            expect(await anchors(page, 2)).toBe(0);
            await page.click('#btn-start');
            await yourTurnAgain(page);
            expect(await anchors(page, 2)).toBe(1);
        });

        test('undo takes back your cast and the reply', async ({ page }) => {
            await expect(page.locator('#btn-undo')).toBeDisabled();
            await page.keyboard.press('4');
            await yourTurnAgain(page);
            await page.keyboard.press('u');
            expect(await anchors(page, 1) + await anchors(page, 2)).toBe(0);
        });

        test('a hint names a strong column', async ({ page }) => {
            await page.evaluate(() => game.setUp({ rows: ['0222000', '0111000'] }));
            await page.keyboard.press('h');
            expect([0, 4]).toContain(await page.evaluate(() => game.hint));
            await expect(page.locator('#live')).toContainText('Hint: column');
        });

        test('restart clears the board and can be undone; Ctrl+R is left to the browser', async ({ page }) => {
            await page.keyboard.press('4');
            await yourTurnAgain(page);
            const before = await page.evaluate(() => game.pos.cells.join(''));
            await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', ctrlKey: true })));
            expect(await anchors(page, 1)).toBe(1);
            await page.keyboard.press('r');
            expect(await anchors(page, 1)).toBe(0);
            await page.keyboard.press('u');
            expect(await page.evaluate(() => game.pos.cells.join(''))).toBe(before);
        });
    });

    test.describe('the voyage', () => {
        test.beforeEach(async ({ page }) => { await page.click('#btn-start'); });

        test('a win scores, shows the verse and opens the next place', async ({ page }) => {
            await finishWith(page, 'red');
            await expect(page.locator('#overlay-text')).toContainText('Red wins');
            await expect(page.locator('#overlay-verse')).toContainText('Acts 27:');
            // 100 + 20 for place one + 2 for each of the 35 free places
            expect(await page.evaluate(() => voyage.score)).toBe(190);
            await page.click('#btn-start');
            await expect(page.locator('#place')).toHaveText('2/12');
            await expect(page.locator('#score')).toHaveText('190');
        });

        test('where Yellow casts first, it does, and the tip waits for your turn', async ({ page }) => {
            await page.evaluate(() => newVoyage(10));
            await yourTurnAgain(page);
            expect([await anchors(page, 2), await anchors(page, 1), await anchors(page, 3)]).toEqual([1, 0, 2]);
            await expect(page.locator('#tip')).toHaveText('The sea grows shallow at the sides.');
            await expect(page.locator('#btn-restart')).toBeDisabled();
        });

        test('help costs points, down to a floor', async ({ page }) => {
            const points = await page.evaluate(() => [winPoints(1, 30, 0), winPoints(1, 30, 2), winPoints(1, 0, 50)]);
            expect(points).toEqual([180, 120, 50]);
        });

        test('a loss takes a try and a draw takes nothing', async ({ page }) => {
            await finishWith(page, 'yellow');
            await expect(page.locator('#overlay-title')).toHaveText('Yellow wins this one');
            await page.click('#btn-start');
            await expect(page.locator('#tries')).toHaveText('2');
            await finishWith(page, 'draw');
            await expect(page.locator('#overlay-title')).toHaveText('A draw');
            await page.click('#btn-start');
            await expect(page.locator('#tries')).toHaveText('2');
            await expect(page.locator('#place')).toHaveText('1/12');
        });

        test('the third loss ends the voyage', async ({ page }) => {
            await page.evaluate(() => { voyage.tries = 1; voyage.score = 250; });
            await finishWith(page, 'yellow');
            await expect(page.locator('#overlay-title')).toHaveText('The voyage ends');
            await expect(page.locator('#name-form')).toBeVisible();
        });

        test('winning at the last place finishes the voyage', async ({ page }) => {
            await page.evaluate(() => newVoyage(12));
            await finishWith(page, 'red');
            await expect(page.locator('#overlay-title')).toHaveText('All Safe to Land');
            await expect(page.locator('#btn-start')).toHaveText('New voyage');
        });

        test('a voyage survives a reload, with its board', async ({ page }) => {
            await page.keyboard.press('4');
            await yourTurnAgain(page);
            const before = await page.evaluate(() => game.pos.cells.join(''));
            await page.reload();
            await expect(page.locator('#btn-start')).toHaveText('Continue at place 1');
            await page.click('#btn-start');
            expect(await page.evaluate(() => game.pos.cells.join(''))).toBe(before);
        });
    });

    test.describe('high scores', () => {
        const endWith = (page, score) => page.evaluate((s) => {
            newVoyage(1);
            voyage.score = s;
            endVoyage();
        }, score);

        test('a top five score is signed, listed and remembered', async ({ page }) => {
            await endWith(page, 420);
            await expect(page.locator('#name-input')).toBeFocused();
            await page.keyboard.type('Julius');
            await page.keyboard.press('Enter');
            await expect(page.locator('#scores .mine')).toContainText('Julius');
            await page.reload();
            await page.click('#btn-scores');
            await expect(page.locator('#scores tbody tr')).toHaveText(['1Julius4201']);
            await page.click('#btn-home');
            await endWith(page, 500);
            await expect(page.locator('#name-input')).toHaveValue('Julius');
        });

        test('only the best five are kept, best first, and a sixth is not asked to sign', async ({ page }) => {
            await page.evaluate(() => { for (const n of [300, 100, 500, 200, 400, 350]) addScore(`P${n}`, n, 2); });
            expect(await page.evaluate(() => loadScores().map((s) => s.score))).toEqual([500, 400, 350, 300, 200]);
            await endWith(page, 150);
            await expect(page.locator('#name-form')).toBeHidden();
            await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        });

        test('a score of nothing is not listed', async ({ page }) => {
            await endWith(page, 0);
            await expect(page.locator('#name-form')).toBeHidden();
            expect(await page.evaluate(() => loadScores())).toEqual([]);
        });

        test('a name is shown as text, trimmed to length, or Player', async ({ page }) => {
            await endWith(page, 90);
            await page.fill('#name-input', '<b>x</b>');
            await page.click('#name-form button');
            await expect(page.locator('#scores .mine')).toContainText('<b>x</b>');
            expect(await page.evaluate(() => [cleanName('  a   b '), cleanName('x'.repeat(40)).length, cleanName('')]))
                .toEqual(['a b', 12, 'Player']);
        });

        test('leaving without signing keeps the score, once', async ({ page }) => {
            await endWith(page, 90);
            await page.click('#btn-home');
            await page.reload();
            expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Player', score: 90, place: 1 }]);
        });

        test('so does closing the page', async ({ page }) => {
            await endWith(page, 90);
            await page.reload();
            await page.reload();
            expect(await page.evaluate(() => loadScores().length)).toBe(1);
        });
    });

    test.describe('storage', () => {
        test('wins, draws and losses from the first version still count', async ({ page }) => {
            await page.evaluate(() => localStorage.setItem('connect-four-score', '{"red":7,"yellow":3,"draws":1}'));
            await page.reload();
            await expect(page.locator('#red-wins')).toHaveText('7');
            await page.evaluate(() => { pace.reply = pace.result = 0; });
            await page.click('#btn-start');
            await finishWith(page, 'red');
            await expect(page.locator('#red-wins')).toHaveText('8');
            await expect(page.locator('#yellow-wins')).toHaveText('3');
        });

        const save = (over) => JSON.stringify({ place: 1, score: 10, helps: 0, tries: 3, cells: '0'.repeat(42), turn: 1, ...over });
        const BAD = {
            'not JSON': '{oops',
            'an unknown place': save({ place: 99 }),
            'a floating anchor': save({ cells: `1${'0'.repeat(41)}` }),
            'too many of one side': save({ cells: '0'.repeat(38) + '1101' }),
            'a game already won': save({ cells: '0'.repeat(28) + '2220000' + '1111000', turn: 2 }),
            'a rock that is not there': save({ cells: '0'.repeat(41) + '3' }),
            'no tries': save({ tries: 0 }),
        };
        for (const [what, text] of Object.entries(BAD)) {
            test(`a save with ${what} is ignored`, async ({ page }) => {
                await page.evaluate((t) => {
                    localStorage.setItem('four-anchors-voyage', t);
                    localStorage.setItem('four-anchors-topfive', '[{"name":5},null,{"name":"A","score":-1,"place":1}]');
                }, text);
                await page.reload();
                await expect(page.locator('#btn-start')).toHaveText('Set sail');
                expect(await page.evaluate(() => loadScores())).toEqual([]);
            });
        }

        test('with storage blocked the game still plays and keeps scores for the visit', async ({ browser }) => {
            const page = await browser.newPage();
            page.on('pageerror', (e) => errors.push(e.message));
            await page.addInitScript(() => {
                Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
            });
            await page.goto(GAME_URL);
            await page.click('#btn-start');
            await page.keyboard.press('4');
            expect(await anchors(page, 1)).toBe(1);
            expect(await page.evaluate(() => { addScore('A', 50, 1); return loadScores().length; })).toBe(1);
            await page.close();
        });
    });

    test.describe('two players', () => {
        test('take turns, with no computer, no hints charged and no effect on the voyage', async ({ page }) => {
            await page.click('#btn-start');
            await page.keyboard.press('4');
            await yourTurnAgain(page);
            const voyage = await page.evaluate(() => localStorage.getItem('four-anchors-voyage'));
            await page.click('#btn-menu');
            await page.click('#btn-two');
            for (const key of ['1', '2', '1', '2', '1', '2', '1']) await page.keyboard.press(key);
            await expect(page.locator('#overlay-title')).toHaveText('Red wins');
            await expect(page.locator('#red-wins')).toHaveText('1');
            expect(await page.evaluate(() => localStorage.getItem('four-anchors-voyage'))).toBe(voyage);
            expect(await page.evaluate(() => loadRecord())).toEqual({ red: 0, yellow: 0, draws: 0 });
            await page.click('#btn-start'); // play again
            expect(await anchors(page, 1)).toBe(0);
            await page.click('#btn-menu');
            await expect(page.locator('#btn-start')).toHaveText('Continue at place 1');
        });
    });

    test('the board fits the window at any size, with no scrolling', async ({ page }) => {
        await page.click('#btn-start');
        for (const [width, height] of [[1280, 720], [1024, 500], [1920, 1080], [500, 900]]) {
            await page.setViewportSize({ width, height });
            await expect.poll(() => page.evaluate(() => {
                const r = canvas.getBoundingClientRect();
                return r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth && r.width > 250
                    && document.documentElement.scrollHeight <= innerHeight;
            }), `${width}x${height}`).toBe(true);
        }
    });
});
