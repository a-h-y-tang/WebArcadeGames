const { test, expect } = require('@playwright/test');
const { URL, quick, open, begin, setUp, weave, spot, click, beginDuo, WINNING, LOSING } = require('./helpers');

const title = (page) => page.locator('#overlay-title');
const overlay = (page) => page.locator('#overlay');
const tip = (page) => page.locator('#tip');
const moves = (page) => page.evaluate(() => game.table.moves);
const cell = (page, i) => page.evaluate((n) => game.table.cells[n], i);
const stones = (page) => page.evaluate(() => [...game.table.cells]);
const yourTurn = (page) => expect.poll(() => page.evaluate(() => yourTurn())).toBe(true);
const helps = (page) => page.evaluate(() => journey.helps);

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
        await expect(page).toHaveTitle(/Hex/);
        await expect(title(page)).toHaveText('Hex');
        await expect(page.locator('#overlay-verse')).toContainText('Genesis 12:6');
        await expect(page.locator('#picker')).toBeHidden();
        await page.locator('#btn-start').click();
        await expect(overlay(page)).toBeHidden();
        expect(await page.evaluate(() => game.state)).toBe('playing');
    });

    test('Enter begins, as the main button has the focus', async ({ page }) => {
        await open(page);
        await page.keyboard.press('Enter');
        await expect(overlay(page)).toBeHidden();
        expect(await moves(page)).toEqual([]);
    });

    test('how to play and high scores open from it and go back', async ({ page }) => {
        await open(page);
        await page.locator('#btn-help').click();
        await expect(title(page)).toHaveText('How to play');
        await page.locator('#btn-home').click();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-text')).toContainText('No scores yet');
        await page.keyboard.press('Escape');
        await expect(title(page)).toHaveText('Hex');
    });

    test('a place already reached can be chosen, with its verse', async ({ page }) => {
        await open(page, { reached: '3' });
        await expect(page.locator('#pick-name')).toHaveText(/^3\. /);
        await page.locator('#btn-next').click({ force: true }); // marked as disabled
        await expect(page.locator('#pick-name')).toHaveText(/^3\. /);
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-name')).toHaveText(/^2\. /);
        await expect(page.locator('#overlay-verse')).toContainText('the ford Jabbok');
        await page.locator('#btn-start').click();
        await expect(page.locator('#place')).toHaveText('2/12');
    });

    test('Blue waits while the menu is open', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.evaluate(() => { pace.reply = 150; });
        await click(page, 12);
        await page.keyboard.press('m');
        await expect(overlay(page)).toBeVisible();
        await page.waitForTimeout(350);
        expect(await moves(page)).toEqual([12]);
        await page.keyboard.press('Escape');
        await expect.poll(async () => (await moves(page)).length).toBe(2);
    });
});

test.describe('playing', () => {
    test.beforeEach(async ({ page }) => { await open(page); await begin(page); });

    test('a click places a red stone and Blue answers', async ({ page }) => {
        await expect(page.locator('#turn')).toHaveText('You');
        await click(page, 12);
        await expect.poll(async () => (await moves(page)).length).toBe(2);
        expect(await cell(page, 12)).toBe(1);
        await expect(page.locator('#moves')).toHaveText('2');
        await yourTurn(page);
    });

    test('Blue is shown as thinking, and clicks then do nothing', async ({ page }) => {
        await page.evaluate(() => { pace.reply = 60000; });
        await click(page, 12);
        await expect(page.locator('#turn')).toHaveText('Blue');
        await expect(tip(page)).toContainText('thinking');
        await click(page, 0);
        expect(await moves(page)).toEqual([12]);
    });

    test('a click on a stone is refused with a reason', async ({ page }) => {
        await setUp(page, [12, 13]);
        await click(page, 13);
        await expect(tip(page)).toContainText('already a stone');
        expect(await moves(page)).toEqual([12, 13]);
    });

    test('the pointer can slide to the right point before letting go, or off the board to cancel', async ({ page }) => {
        await page.evaluate(() => { pace.reply = 60000; });
        const [a, b] = [await spot(page, 6), await spot(page, 18)];
        const box = await page.locator('#canvas').boundingBox();
        await page.mouse.move(a.x, a.y);
        await page.mouse.down();
        await page.mouse.move(box.x - 15, a.y, { steps: 3 });
        await page.mouse.up();
        expect(await moves(page)).toEqual([]);
        await page.mouse.move(a.x, a.y);
        await page.mouse.down();
        await page.mouse.move(b.x, b.y, { steps: 3 });
        await page.mouse.up();
        expect(await moves(page)).toEqual([18]);
    });

    test('only the main mouse button plays', async ({ page }) => {
        const p = await spot(page, 12);
        await page.mouse.click(p.x, p.y, { button: 'right' });
        expect(await moves(page)).toEqual([]);
    });

    test('a board can be played from the keyboard alone', async ({ page }) => {
        await page.keyboard.press('ArrowUp'); // shows the cursor in the middle
        await page.keyboard.press('ArrowUp');
        await page.keyboard.press('Enter');
        await expect.poll(() => cell(page, 7)).toBe(1);
        await expect(page.locator('#live')).not.toBeEmpty();
        await yourTurn(page);
        for (let n = 0; n < 6; n++) await page.keyboard.press('ArrowLeft');
        expect(await page.evaluate(() => marked)).toBe(5); // stops at the edge
    });

    test('browser shortcuts such as Ctrl+R are left alone', async ({ page }) => {
        await click(page, 12);
        await yourTurn(page);
        const stopped = await page.evaluate(() => !document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, bubbles: true, cancelable: true })));
        expect(stopped).toBe(false);
        expect(await moves(page)).toHaveLength(2);
    });

    test('Blue plays first where a place says so', async ({ page }) => {
        const place = await page.evaluate(() => PLACES.findIndex((p) => p.first === BLUE) + 1);
        expect(place).toBeGreaterThan(1);
        await begin(page, place);
        await yourTurn(page);
        expect(await page.evaluate(() => [game.table.moves.length, game.table.cells[game.table.moves[0]]])).toEqual([1, 2]);
        await expect(page.locator('#btn-undo')).toBeDisabled(); // there is nothing of yours to take back
        await expect(page.locator('#btn-restart')).toBeDisabled();
    });
});

test.describe('the swap', () => {
    const swap = (page) => page.locator('#btn-swap');

    test('Blue may take an opening that is too strong, and says so', async ({ page }) => {
        await open(page);
        const place = await page.evaluate(() => PLACES.findIndex((p) => p.first === RED && p.skill.swap) + 1);
        await begin(page, place);
        const size = await page.evaluate(() => game.table.size);
        const middle = Math.floor(size / 2) * (size + 1);
        await click(page, middle);
        await yourTurn(page);
        expect(await moves(page)).toEqual([middle, -1]);
        expect(await page.evaluate(() => game.table.stones)).toBe(1);
        await expect(tip(page)).toContainText('Blue took your stone');
    });

    test('you may take the first stone of Blue, once', async ({ page }) => {
        await open(page);
        const place = await page.evaluate(() => PLACES.findIndex((p) => p.first === BLUE) + 1);
        await begin(page, place);
        await yourTurn(page);
        await page.evaluate(() => { pace.reply = 60000; });
        await expect(swap(page)).toBeEnabled();
        await swap(page).click();
        expect((await stones(page)).filter(Boolean)).toEqual([1]);
        await expect(swap(page)).toBeDisabled();
        await page.keyboard.press('u'); // and give it back
        expect((await stones(page)).filter(Boolean)).toEqual([2]);
        await page.keyboard.press('s');
        expect((await stones(page)).filter(Boolean)).toEqual([1]);
    });

    test('is not offered when you opened, or later on', async ({ page }) => {
        await open(page);
        await begin(page);
        await expect(swap(page)).toBeDisabled();
        await click(page, 12);
        await yourTurn(page);
        await expect(swap(page)).toBeDisabled();
        await page.keyboard.press('s');
        expect(await moves(page)).toHaveLength(2);
    });
});

test.describe('two players', () => {
    test('take turns on the full board, with the swap, and no score', async ({ page }) => {
        await open(page);
        await page.locator('#btn-duo').click();
        expect(await page.evaluate(() => game.table.size)).toBe(11);
        await expect(page.locator('#score')).toBeHidden();
        await expect(page.locator('#turn')).toHaveText('Red');
        await click(page, 14);
        await expect(page.locator('#turn')).toHaveText('Blue');
        await page.locator('#btn-swap').click();
        expect(await cell(page, 34)).toBe(2); // turned over the long diagonal
        await expect(page.locator('#turn')).toHaveText('Red');
        await click(page, 60);
        await click(page, 61);
        expect(await moves(page)).toEqual([14, -1, 60, 61]);
        await page.keyboard.press('u'); // one stone at a time
        expect(await moves(page)).toEqual([14, -1, 60]);
    });

    for (const [side, first] of [['Red', (k) => k * 11 + 5], ['Blue', (k) => 55 + k]]) {
        test(`${side} wins, is named, and another game can be played`, async ({ page }) => {
            await open(page);
            await beginDuo(page);
            const chain = Array.from({ length: 10 }, (_, k) => first(k));
            const away = side === 'Red' ? [0, 1, 2, 3, 4, 7, 8, 9, 20, 21] : [0, 1, 2, 3, 4, 110, 111, 112, 113, 114, 7];
            await setUp(page, side === 'Red' ? weave(chain, away) : weave(away, chain));
            await click(page, first(10));
            await expect(title(page)).toHaveText(`${side} wins`);
            await expect(page.locator('#name-form')).toBeHidden();
            await page.locator('#btn-start').click();
            expect(await moves(page)).toEqual([]);
            await expect(page.locator('#turn')).toHaveText('Red');
        });
    }

    test('leaves the journey where it was, and each game is kept', async ({ page }) => {
        await open(page);
        await begin(page);
        await click(page, 12);
        await yourTurn(page);
        const before = await moves(page);
        await page.keyboard.press('m');
        await page.locator('#btn-duo').click();
        await click(page, 60);
        await page.keyboard.press('m');
        await page.locator('#btn-start').click(); // continue the journey
        expect(await moves(page)).toEqual(before);
        await expect(page.locator('#score')).toBeVisible();
        await page.reload();
        await page.locator('#btn-duo').click();
        expect(await moves(page)).toEqual([60]);
        await page.keyboard.press('m');
        await page.locator('#btn-end').click();
        await expect(title(page)).toHaveText('The journey ends');
    });

    test('hints and undos there cost the journey nothing', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.keyboard.press('m');
        await page.locator('#btn-duo').click();
        await click(page, 60);
        await page.keyboard.press('h');
        await expect(tip(page)).not.toBeEmpty();
        await page.keyboard.press('u');
        await page.keyboard.press('m');
        await page.locator('#btn-start').click();
        expect(await helps(page)).toBe(0);
    });
});

test.describe('help', () => {
    test.beforeEach(async ({ page }) => { await open(page); await begin(page); });

    test('undo takes back your stone and the reply, and costs points', async ({ page }) => {
        await expect(page.locator('#btn-undo')).toBeDisabled();
        await click(page, 12);
        await yourTurn(page);
        await page.locator('#btn-undo').click();
        expect(await moves(page)).toEqual([]);
        expect(await helps(page)).toBe(1);
        await expect(page.locator('#btn-undo')).toBeDisabled();
    });

    test('undo while Blue is thinking takes back only your stone', async ({ page }) => {
        await setUp(page, [12, 13]);
        await page.evaluate(() => { pace.reply = 100; });
        await click(page, 11);
        await page.keyboard.press('u');
        await page.waitForTimeout(250);
        expect(await moves(page)).toEqual([12, 13]);
    });

    test('a hint rings a cell once and says why', async ({ page }) => {
        await setUp(page, WINNING);
        await page.keyboard.press('h');
        await page.keyboard.press('h');
        expect([21, 22]).toContain(await page.evaluate(() => game.hint.at));
        await expect(tip(page)).toContainText('joins your two sides');
        expect(await helps(page)).toBe(1);
        await click(page, await page.evaluate(() => game.hint.at));
        expect(await page.evaluate(() => [game.hint, result.kind])).toEqual([null, 'won']);
    });

    test('a hint names a cell that has to be blocked', async ({ page }) => {
        await setUp(page, weave([0, 2, 4, 9], [10, 11, 12, 13]));
        await page.keyboard.press('h');
        expect(await page.evaluate(() => game.hint.at)).toBe(14);
        await expect(tip(page)).toContainText('Block');
    });

    test('restart clears the board, and can be undone', async ({ page }) => {
        await setUp(page, [12, 13, 6, 8]);
        await page.keyboard.press('r');
        expect(await moves(page)).toEqual([]);
        await expect(page.locator('#btn-restart')).toBeDisabled();
        await page.keyboard.press('u');
        expect(await moves(page)).toEqual([12, 13, 6, 8]);
        expect(await helps(page)).toBe(2);
    });

    test('restart drops the reply Blue was about to make', async ({ page }) => {
        await page.evaluate(() => { pace.reply = 100; });
        await click(page, 12);
        await page.keyboard.press('r');
        await page.waitForTimeout(300);
        expect(await moves(page)).toEqual([]);
    });

    test('Enter plays at the cursor, even just after a button was clicked', async ({ page }) => {
        await page.locator('#btn-hint').click();
        await page.keyboard.press('ArrowUp');
        await page.keyboard.press('Enter');
        await expect.poll(() => cell(page, 12)).toBe(1);
        expect(await helps(page)).toBe(1);
    });
});

test.describe('the journey', () => {
    test('a win pays points and opens the next place', async ({ page }) => {
        await open(page);
        await begin(page);
        await setUp(page, WINNING);
        await click(page, 22);
        await expect(title(page)).toHaveText('You are across');
        const points = await page.evaluate(() => winPoints(1, 5, 5, 0));
        await expect(page.locator('#overlay-text')).toContainText(`${points} points`);
        await expect(page.locator('#score')).toHaveText(String(points));
        await page.locator('#btn-start').click();
        await expect(page.locator('#place')).toHaveText('2/12');
        expect(await page.evaluate(() => localStorage.getItem('hex.reached'))).toBe('2');
    });

    test('the winning chain is shown before the result covers it', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.evaluate(() => { pace.result = 60000; });
        await setUp(page, WINNING);
        await click(page, 22);
        expect(await page.evaluate(() => [game.line.length, overlay.hidden])).toEqual([5, true]);
        await expect(tip(page)).toHaveText('You have joined your two sides!');
        await expect(page.locator('#turn')).toHaveText('–');
        await page.locator('#btn-menu').click(); // no need to wait for it
        await expect(title(page)).toHaveText('You are across');
    });

    test('points rise with the place and with fewer stones, fall with help, and have a least', async ({ page }) => {
        await open(page);
        // winPoints(place, size, stones, helps)
        expect(await page.evaluate(() => [winPoints(1, 5, 15, 0), winPoints(12, 11, 33, 0), winPoints(1, 5, 5, 0), winPoints(1, 5, 40, 0), winPoints(1, 5, 15, 1), winPoints(1, 5, 15, 9)]))
            .toEqual([120, 340, 150, 120, 90, 50]);
    });

    test('a loss uses a try and the place is played again', async ({ page }) => {
        await open(page);
        await begin(page);
        await setUp(page, LOSING);
        await expect(title(page)).toHaveText('Blue got across first');
        await expect(page.locator('#tries')).toHaveText('2');
        await page.locator('#btn-start').click();
        await expect(page.locator('#place')).toHaveText('1/12');
        expect(await moves(page)).toEqual([]);
    });

    test('the last try ends the journey', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.evaluate(() => { journey.tries = 1; journey.score = 250; });
        await setUp(page, LOSING);
        await expect(title(page)).toHaveText('The journey ends');
        await expect(page.locator('#name-form')).toBeVisible();
    });

    test('winning the last place finishes the journey', async ({ page }) => {
        await open(page);
        await begin(page, 12);
        await page.evaluate(() => finish({ winner: RED, line: [] }));
        await expect(title(page)).toHaveText('All twelve crossings');
        await expect(page.locator('#name-form')).toBeVisible();
    });

    test('a journey is picked up again after closing the page', async ({ page }) => {
        await open(page);
        await begin(page);
        await click(page, 12);
        await yourTurn(page);
        const before = await moves(page);
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Continue place 1');
        await page.locator('#btn-start').click();
        expect(await moves(page)).toEqual(before);
        await expect(page.locator('#btn-undo')).toBeEnabled();
    });

    test('a page closed while Blue is thinking goes on with the reply', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.evaluate(() => { pace.reply = 60000; });
        await click(page, 12);
        await page.reload();
        await quick(page);
        await page.locator('#btn-start').click();
        await yourTurn(page);
        expect(await moves(page)).toHaveLength(2);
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
        const journey = { place: 1, score: 5, tries: 2, helps: 0 };
        // A stone twice on one cell, off the board, not a number, not a list, a late swap, a game already won.
        for (const bad of [[12, 12], [25], ['7'], 'x', [3, 4, -1], [...WINNING, 22]]) {
            await open(page, { scores: '{"a":', reached: '99', journey: { ...journey, moves: bad } });
            await expect(page.locator('#btn-start')).toHaveText('Begin');
            expect(await page.evaluate(() => [loadScores(), loadReached()])).toEqual([[], 1]);
        }
        await open(page, { scores: [{ name: 'A', score: -4, place: 1 }, null, { name: 'B', score: 7, place: 40 }, { name: 'C', score: 7, place: 3 }] });
        expect(await list(page)).toEqual([{ name: 'C', score: 7, place: 3 }]);
    });

    test('a damaged game for two players starts afresh', async ({ page }) => {
        for (const bad of ['{', [5, 5], [999], { a: 1 }, [null]]) {
            await open(page, { duo: bad });
            await page.locator('#btn-duo').click();
            expect(await moves(page)).toEqual([]);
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
            await begin(page, 12);
            const m = await page.evaluate(() => ({
                over: [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight],
                canvas: canvas.getBoundingClientRect().toJSON(),
            }));
            expect(Math.max(...m.over)).toBeLessThanOrEqual(0);
            expect(m.canvas.height).toBeGreaterThanOrEqual(Math.min(width * 0.5, height * 0.5));
            expect(m.canvas.bottom).toBeLessThanOrEqual(height);
        });
    }

    test('everything said below the board fits its two lines on a small phone', async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 568 });
        await open(page);
        await begin(page);
        const tall = await page.evaluate(() => {
            const el = document.getElementById('tip');
            return [...PLACES.map((p) => p.tip), DUO.tip, ...Object.values(TIPS), ...Object.values(HINTS),
                ...Object.values(DUO_TIPS).flatMap(Object.values)]
                .filter((text) => { el.textContent = text; return el.scrollHeight > el.clientHeight; });
        });
        expect(tall).toEqual([]);
        const wide = await page.evaluate(() => [...document.querySelectorAll('.tools button')].filter((b) => b.scrollWidth > b.clientWidth).length);
        expect(wide).toBe(0);
    });

    test('clicks land after the window changes size', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.setViewportSize({ width: 600, height: 700 });
        await expect.poll(() => page.evaluate(() => canvas.getBoundingClientRect().right <= innerWidth)).toBe(true);
        await click(page, 24);
        expect(await cell(page, 24)).toBe(1);
    });
});

test('each size of board is drawn, and cells answer all over it', async ({ page }) => {
    await open(page);
    const places = await page.evaluate(() => [5, 8, 11].map((size) => PLACES.findIndex((p) => p.size === size) + 1));
    const looks = [];
    for (const place of places) {
        await begin(page, place);
        looks.push(await page.evaluate(() => canvas.toDataURL()));
        expect(await page.evaluate(() => game.table.cells.every((_, i) => cellNear(...cellAt(i)) === i))).toBe(true);
    }
    expect(new Set(looks).size).toBe(3);
});
