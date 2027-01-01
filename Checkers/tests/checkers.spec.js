// Checkers in a desktop browser. rules.spec.js covers the rules themselves.
const { test, expect } = require('@playwright/test');
const { URL, quick, open, begin, sq, setUp, click, WINNING, LOSING, QUIET } = require('./helpers');

const title = (page) => page.locator('#overlay-title');
const overlay = (page) => page.locator('#overlay');
const tip = (page) => page.locator('#tip');
const cells = (page) => page.evaluate(() => game.pos.cells);
const at = async (page, r, c) => (await cells(page))[sq(r, c)];
const selected = (page) => page.evaluate(() => game.selected);
const yourTurn = (page) => expect.poll(() => page.evaluate(() => yourTurn())).toBe(true);
const holdBlack = (page) => page.evaluate(() => { pace.reply = 60000; });

const FIVE = [500, 400, 300, 200, 100].map((score, i) => ({ name: `P${i}`, score, table: 1 }));

// Two ways from (5,2) to (1,2), round either side.
const TWO_WAYS = `
    ........
    ........
    .b.b....
    ........
    .b.b....
    ..r.....
    ........
    ........`;
// From (5,0) the jump goes on to (1,0) or (1,4).
const FORK = `
    ........
    ........
    .b.b....
    ........
    .b......
    r.......
    .......b
    ........`;

let errors;
test.beforeEach(({ page }) => {
    errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
});
test.afterEach(() => expect(errors).toEqual([]));

test.describe('the menu', () => {
    test('opens with the name, a verse and a way to begin', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('Checkers');
        await expect(title(page)).toHaveText('Checkers');
        await expect(page.locator('#overlay-verse')).toContainText('1 Peter 4:9');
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
        await expect(title(page)).toHaveText('Checkers');
    });

    test('a table already reached can be chosen, with its verse', async ({ page }) => {
        await open(page, { reached: '3' });
        await expect(page.locator('#pick-name')).toHaveText(/^3\. /);
        await page.locator('#btn-next').click({ force: true }); // marked as disabled
        await expect(page.locator('#pick-name')).toHaveText(/^3\. /);
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-name')).toHaveText(/^2\. /);
        expect(await page.locator('#overlay-verse').textContent()).toContain(await page.evaluate(() => TABLES[1].ref));
        await expect(page.locator('#table')).toHaveText('2/12'); // the board behind follows
        await page.locator('#btn-start').click();
        await expect(page.locator('#table')).toHaveText('2/12');
    });

    test('Black waits while the menu is open', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.evaluate(() => { pace.reply = 150; });
        await click(page, 5, 0);
        await click(page, 4, 1);
        await page.keyboard.press('m');
        await expect(overlay(page)).toBeVisible();
        const before = await cells(page);
        await page.waitForTimeout(350);
        expect(await cells(page)).toEqual(before);
        await page.keyboard.press('Escape');
        await expect.poll(() => cells(page)).not.toEqual(before);
    });
});

test.describe('playing', () => {
    test.beforeEach(async ({ page }) => { await open(page); await begin(page); });

    test('choose a man, then where it goes, and Black answers', async ({ page }) => {
        await expect(page.locator('#red-left')).toHaveText('12');
        await click(page, 5, 2);
        expect(await page.evaluate(() => [game.selected, targets()])).toEqual([sq(5, 2), [sq(4, 1), sq(4, 3)]]);
        await click(page, 4, 3);
        expect([await at(page, 5, 2), await at(page, 4, 3)]).toEqual([0, 1]);
        await yourTurn(page);
        expect((await cells(page)).slice(0, 12).filter((c) => c === 2)).toHaveLength(11);
    });

    test('another man can be chosen instead, or the same one put down', async ({ page }) => {
        await click(page, 5, 2);
        await click(page, 5, 4);
        expect(await selected(page)).toBe(sq(5, 4));
        await click(page, 5, 4);
        expect(await selected(page)).toBe(-1);
        await click(page, 5, 4);
        await click(page, 3, 0); // out of reach, so nothing is chosen any more
        expect(await selected(page)).toBe(-1);
        expect(await at(page, 5, 4)).toBe(1);
    });

    test('black men, light squares and men shut in cannot be chosen', async ({ page }) => {
        await click(page, 2, 1);
        await click(page, 5, 1);
        expect(await selected(page)).toBe(-1);
        await click(page, 7, 0);
        expect(await selected(page)).toBe(-1);
        await expect(tip(page)).toContainText('shut in');
    });

    test('says so when a jump must be taken', async ({ page }) => {
        await setUp(page, WINNING);
        await expect(tip(page)).toContainText('must jump');
        await click(page, 7, 0);
        expect(await selected(page)).toBe(-1);
        await expect(tip(page)).toContainText('ringed');
    });

    test('a jump with one way to go is played whole from its first square', async ({ page }) => {
        await holdBlack(page);
        await setUp(page, `
            .b......
            ........
            .....b..
            ........
            ...b....
            ..r.....
            ........
            ........`);
        await click(page, 5, 2);
        await click(page, 3, 4);
        expect([await at(page, 1, 6), await at(page, 4, 3), await at(page, 2, 5)]).toEqual([1, 0, 0]);
        await expect(page.locator('#black-left')).toHaveText('1');
    });

    test('a jump that forks waits at the fork for you to choose', async ({ page }) => {
        await holdBlack(page);
        await setUp(page, FORK);
        await click(page, 5, 0);
        await click(page, 3, 2);
        expect(await page.evaluate(() => [game.pos.turn, targets()])).toEqual([1, [sq(1, 0), sq(1, 4)]]);
        await expect(tip(page)).toContainText('Keep jumping');
        await click(page, 5, 0); // no going back to it, or to another man
        expect(await page.evaluate(() => game.draft.path.length)).toBe(1);
        await click(page, 1, 0);
        expect([await at(page, 1, 0), await at(page, 2, 1), await at(page, 2, 3)]).toEqual([1, 0, 2]);
        expect(await page.evaluate(() => game.pos.turn)).toBe(2);
    });

    test('the last square of a jump can be clicked straight away', async ({ page }) => {
        await holdBlack(page);
        await setUp(page, FORK);
        await click(page, 5, 0);
        await click(page, 1, 4);
        expect([await at(page, 1, 4), await at(page, 2, 1), await at(page, 2, 3)]).toEqual([1, 2, 0]);
    });

    test('when two jumps end on the same square, you choose which to make', async ({ page }) => {
        await holdBlack(page);
        for (const side of [0, 4]) {
            await setUp(page, TWO_WAYS);
            await click(page, 5, 2);
            await click(page, 1, 2);
            await expect(tip(page)).toContainText('Two ways');
            expect(await at(page, 5, 2)).toBe(1);
            await click(page, 3, side);
            expect([await at(page, 1, 2), await at(page, 4, side ? 3 : 1), await at(page, 4, side ? 1 : 3)]).toEqual([1, 0, 2]);
        }
    });

    test('a king can jump round to the square it began on', async ({ page }) => {
        await holdBlack(page);
        await setUp(page, `
            .b......
            ........
            ...b.b..
            ..R.....
            ...b.b..
            ........
            ........
            ........`);
        await click(page, 3, 2);
        await click(page, 3, 2);
        await expect(tip(page)).toContainText('Two ways'); // it can go round either way
        await click(page, 1, 4);
        expect([await at(page, 3, 2), await page.locator('#black-left').textContent()]).toEqual([3, '1']);
    });

    test('a man reaching the far row is crowned, and the kings are counted', async ({ page }) => {
        await holdBlack(page);
        await setUp(page, `
            ........
            r.......
            ........
            ........
            ........
            ..b.....
            ........
            ........`);
        await click(page, 1, 0);
        await click(page, 0, 1);
        expect(await at(page, 0, 1)).toBe(3);
        await expect(page.locator('#red-kings')).toHaveText('1 king');
    });

    test('Black goes first at every other table', async ({ page }) => {
        await begin(page, 2);
        await yourTurn(page);
        expect((await cells(page)).slice(0, 12).filter((c) => c === 2)).toHaveLength(11);
    });

    test('a game can be played from the keyboard alone', async ({ page }) => {
        const go = async (...keys) => { for (const k of keys) await page.keyboard.press(k); };
        await go('ArrowUp'); // the first press only shows the cursor
        expect(await page.evaluate(() => cursor)).toBe(sq(5, 2));
        await go('Enter');
        expect(await selected(page)).toBe(sq(5, 2));
        await go('ArrowUp', 'Enter');
        expect(await at(page, 5, 2)).toBe(0);
        await expect(page.locator('#live')).not.toBeEmpty();
    });

    test('the arrow keys reach every dark square and stop at the edges', async ({ page }) => {
        expect(await page.evaluate(() => {
            const seen = new Set([0]);
            for (const i of seen) for (const d of Object.values(ARROWS)) seen.add(squareToward(i, d));
            return [...seen].sort((a, b) => a - b);
        })).toEqual(Array.from({ length: 32 }, (_, i) => i));
    });

    test('browser shortcuts such as Ctrl+R are left alone', async ({ page }) => {
        await holdBlack(page);
        await click(page, 5, 2);
        await click(page, 4, 3);
        const stopped = await page.evaluate(() => !document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, bubbles: true, cancelable: true })));
        expect(stopped).toBe(false);
        expect(await at(page, 4, 3)).toBe(1);
    });

    test('says when a draw is near', async ({ page }) => {
        await setUp(page, QUIET);
        await page.evaluate(() => { game.pos.trail = Array.from({ length: QUIET_LIMIT - 8 }, (_, i) => `x${i}`); render(); });
        await expect(tip(page)).toContainText('draw in 9 turns');
    });
});

test.describe('help', () => {
    test.beforeEach(async ({ page }) => { await open(page); await begin(page); });
    const helps = (page) => page.evaluate(() => run.helps);
    const start = (page) => page.evaluate(() => opening(1).cells);
    async function playOne(page) {
        await click(page, 5, 2);
        await click(page, 4, 3);
        await yourTurn(page);
    }

    test('undo takes back your turn and the reply, and costs points', async ({ page }) => {
        await expect(page.locator('#btn-undo')).toBeDisabled();
        await playOne(page);
        await page.locator('#btn-undo').click();
        expect(await cells(page)).toEqual(await start(page));
        expect(await helps(page)).toBe(1);
        await expect(page.locator('#btn-undo')).toBeDisabled();
    });

    test('undo part way through a jump takes back only that, and is free', async ({ page }) => {
        await setUp(page, FORK);
        await click(page, 5, 0);
        await click(page, 3, 2);
        await page.keyboard.press('u');
        expect(await page.evaluate(() => [game.draft, run.helps])).toEqual([null, 0]);
        expect(await at(page, 5, 0)).toBe(1);
    });

    test('a hint rings a strong move, once', async ({ page }) => {
        await setUp(page, `
            .b......
            ........
            .....b..
            ........
            ...b....
            ..r.....
            ........
            r.......`);
        await page.keyboard.press('h');
        await page.keyboard.press('h');
        expect(await page.evaluate(() => [game.hint.path.at(-1), game.selected])).toEqual([sq(1, 6), sq(5, 2)]);
        await expect(tip(page)).toContainText('strong');
        expect(await helps(page)).toBe(1);
        await holdBlack(page);
        await click(page, 3, 4);
        expect(await page.evaluate(() => game.hint)).toBeNull();
    });

    test('a hint at a fork goes on from there', async ({ page }) => {
        await setUp(page, FORK);
        await click(page, 5, 0);
        await click(page, 3, 2);
        await page.keyboard.press('h');
        expect(await page.evaluate(() => [game.hint.path[0], game.draft.path.length])).toEqual([sq(3, 2), 1]);
    });

    test('restart begins the game again, and can be undone', async ({ page }) => {
        await expect(page.locator('#btn-restart')).toBeDisabled();
        await playOne(page);
        const before = await cells(page);
        await page.keyboard.press('r');
        expect(await cells(page)).toEqual(await start(page));
        await page.keyboard.press('u');
        expect(await cells(page)).toEqual(before);
        expect(await helps(page)).toBe(2);
    });

    test('restart drops the reply Black was about to make', async ({ page }) => {
        await page.evaluate(() => { pace.reply = 100; });
        await click(page, 5, 2);
        await click(page, 4, 3);
        await page.keyboard.press('r');
        await page.waitForTimeout(300);
        expect(await cells(page)).toEqual(await start(page));
    });

    test('Enter plays at the cursor, even just after a button was clicked', async ({ page }) => {
        await page.locator('#btn-hint').click();
        await page.evaluate(() => { game.selected = -1; });
        await page.keyboard.press('ArrowUp');
        await page.keyboard.press('Enter');
        expect(await selected(page)).toBe(sq(5, 2));
        expect(await helps(page)).toBe(1);
    });
});

test.describe('the run', () => {
    async function win(page) {
        await setUp(page, WINNING);
        await click(page, 5, 2);
        await click(page, 3, 4);
    }

    test('a win pays points and opens the next table', async ({ page }) => {
        await open(page);
        await begin(page);
        await win(page);
        await expect(title(page)).toHaveText('You win!');
        await expect(page.locator('#overlay-text')).toContainText('140 points'); // 100 + 20 + 2 pieces
        await expect(page.locator('#score')).toHaveText('140');
        await page.locator('#btn-start').click();
        await expect(page.locator('#table')).toHaveText('2/12');
        expect(await page.evaluate(() => localStorage.getItem('checkers-reached'))).toBe('2');
    });

    test('points fall with help but never below the least', async ({ page }) => {
        await open(page);
        expect(await page.evaluate(() => [winPoints(1, 4, 0), winPoints(12, 12, 0), winPoints(1, 4, 2), winPoints(1, 4, 9)]))
            .toEqual([160, 460, 100, 50]);
    });

    test('a loss uses a try and the table is played again', async ({ page }) => {
        await open(page);
        await begin(page, 3);
        await setUp(page, LOSING, 2);
        await expect(title(page)).toHaveText('Black wins this one');
        await expect(page.locator('#tries')).toHaveText('2');
        await page.locator('#btn-start').click();
        await expect(page.locator('#table')).toHaveText('3/12');
        await expect(page.locator('#red-left')).toHaveText('12');
    });

    test('the third loss ends the run', async ({ page }) => {
        await open(page);
        await begin(page, 3);
        await page.evaluate(() => { run.tries = 1; });
        await setUp(page, LOSING, 2);
        await expect(title(page)).toHaveText('Well played');
        await expect(page.locator('#btn-start')).toHaveText('Begin at table 3');
    });

    test('a draw costs nothing', async ({ page }) => {
        await open(page);
        await begin(page);
        await setUp(page, QUIET);
        await page.evaluate(() => { game.pos.trail = Array.from({ length: QUIET_LIMIT }, (_, i) => `x${i}`); });
        await click(page, 7, 0);
        await click(page, 6, 1);
        await expect(title(page)).toHaveText('A draw');
        await expect(page.locator('#tries')).toHaveText('3');
    });

    test('winning the last table finishes the run', async ({ page }) => {
        await open(page);
        await begin(page, 12);
        await win(page);
        await expect(title(page)).toHaveText('All twelve tables!');
        await expect(page.locator('#name-form')).toBeVisible();
    });

    test('a run is picked up again after closing the page', async ({ page }) => {
        await open(page);
        await begin(page);
        await click(page, 5, 2);
        await click(page, 4, 3);
        await yourTurn(page);
        const before = await cells(page);
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Continue table 1');
        await page.locator('#btn-start').click();
        expect(await cells(page)).toEqual(before);
        await page.locator('#btn-restart').click();
        expect(await cells(page)).not.toEqual(before);
    });

    test('a page closed while Black is thinking goes on with the reply', async ({ page }) => {
        await open(page);
        await begin(page);
        await holdBlack(page);
        await click(page, 5, 2);
        await click(page, 4, 3);
        const before = await cells(page);
        await page.reload();
        await quick(page);
        await page.locator('#btn-start').click();
        await yourTurn(page);
        expect(await cells(page)).not.toEqual(before);
    });
});

test.describe('high scores', () => {
    const list = (page) => page.evaluate(() => loadScores());

    async function endWith(page, score) {
        await begin(page);
        await page.evaluate((s) => { run.score = s; showMenu(); }, score);
        await page.locator('#btn-end').click();
    }

    test('a top five score is signed, kept and shown from the menu', async ({ page }) => {
        await open(page);
        await endWith(page, 250);
        await expect(title(page)).toHaveText('Well played');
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

    test('a new run begun from the result has a working menu', async ({ page }) => {
        await open(page);
        await endWith(page, 0);
        await page.locator('#btn-start').click();
        await page.locator('#btn-menu').click();
        await expect(page.locator('#btn-start')).toHaveText('Continue table 1');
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
        expect(await list(page)).toEqual([{ name: 'Friend', score: 250, table: 1 }]);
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
        const game = (cells, turn = 1) => ({ table: 1, score: 5, tries: 2, helps: 0, cells, turn });
        await open(page, { scores: '{"a":', reached: '99', run: game('9'.repeat(32)) });
        await expect(page.locator('#btn-start')).toHaveText('Begin');
        expect(await page.evaluate(() => [loadScores(), loadReached()])).toEqual([[], 1]);
        // Too many men, a man where only a king can be, and a game already over.
        for (const cells of ['1'.repeat(13).padStart(31, '0') + '2', `1${'0'.repeat(20)}2${'0'.repeat(10)}`, '0'.repeat(31) + '1']) {
            await open(page, { run: game(cells, 2) });
            await expect(page.locator('#btn-start')).toHaveText('Begin');
        }
        await open(page, { scores: [{ name: 'A', score: -4, table: 1 }, null, { name: 'B', score: 7, table: 40 }, { name: 'C', score: 7, table: 3 }] });
        expect(await list(page)).toEqual([{ name: 'C', score: 7, table: 3 }]);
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
            await begin(page);
            const m = await page.evaluate(() => ({
                over: [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight],
                canvas: canvas.getBoundingClientRect().toJSON(),
            }));
            expect(Math.max(...m.over)).toBeLessThanOrEqual(0);
            expect(m.canvas.width).toBeCloseTo(m.canvas.height, 0);
            expect(m.canvas.width).toBeGreaterThanOrEqual(Math.min(width, height) * 0.6);
        });
    }

    test('every table’s tip fits its two lines on a small phone', async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 568 });
        await open(page);
        await begin(page);
        expect(await page.evaluate(() => TABLES.map((t) => t.tip).filter((text) => {
            const el = document.getElementById('tip');
            el.textContent = text;
            return el.scrollHeight > el.clientHeight;
        }))).toEqual([]);
    });

    test('clicks land after the window changes size', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.setViewportSize({ width: 600, height: 700 });
        await expect.poll(() => page.evaluate(() => canvas.getBoundingClientRect().right <= innerWidth)).toBe(true);
        await click(page, 5, 6);
        expect(await selected(page)).toBe(sq(5, 6));
    });
});

test('pieces slide and jump across the board, and land where the rules say', async ({ page }) => {
    await open(page);
    await begin(page);
    await page.evaluate(() => { Object.assign(pace, { reply: 60000, hop: 150 }); });
    await setUp(page, FORK);
    await click(page, 5, 0);
    await click(page, 1, 4);
    expect(await page.evaluate(() => motion !== null)).toBe(true);
    await expect.poll(() => page.evaluate(() => motion)).toBeNull();
    const moving = await page.evaluate(() => canvas.toDataURL());
    await page.evaluate(() => draw());
    expect(await page.evaluate(() => canvas.toDataURL())).toBe(moving);
});

test('nothing slides for those who ask for less motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    await begin(page);
    await page.evaluate(() => { Object.assign(pace, { reply: 60000, hop: 150 }); });
    await click(page, 5, 2);
    await click(page, 4, 3);
    expect(await page.evaluate(() => motion)).toBeNull();
});
