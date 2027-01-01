// The game on a desktop: a journey through the fields, scores, menus, input, screen.
const { test, expect } = require('@playwright/test');
const { SETTLE, ENDS, open, start, finish } = require('./helpers');

const FOURS = [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0];
const j = (page) => page.evaluate(() => JSON.parse(JSON.stringify(journey)));
const furrow = (page, n) => page.locator(`#furrows button[data-pit="${n - 1}"]`);
const rows = (page) => page.locator('#scores tbody tr');
const score = (name, points, field = 1) => ({ name, score: points, field });

test.describe('menu', () => {
    test('opens on the title, with the verse it is named for', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('Seedtime and Harvest');
        await expect(page.locator('#card-title')).toHaveText('Seedtime and Harvest');
        await expect(page.locator('#card')).toContainText('Genesis 8:22');
        await expect(page.locator('#picker')).toBeHidden();
    });

    test('Enter starts the first field', async ({ page }) => {
        await open(page);
        await page.waitForTimeout(SETTLE);
        await page.keyboard.press('Enter');
        await expect(page.locator('#overlay')).toBeHidden();
        expect(await j(page)).toMatchObject({ field: 1, score: 0, tries: 3, phase: 'play' });
    });

    test('How to play tells the three rules', async ({ page }) => {
        await open(page);
        await page.locator('#btn-help').click();
        await expect(page.locator('#card')).toContainText('another turn');
        await expect(page.locator('#card')).toContainText('opposite');
        await page.locator('#btn-home').click();
        await expect(page.locator('#btn-start')).toBeVisible();
    });

    test('a field reached before can be started from', async ({ page }) => {
        await open(page, { 'mancala-reached': '4' });
        await expect(page.locator('#pick-name')).toContainText('4.');
        await page.locator('#btn-next').click({ force: true }); // as far as it goes
        await expect(page.locator('#pick-name')).toContainText('4.');
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-name')).toContainText('3.');
        await page.waitForTimeout(SETTLE);
        await page.locator('#btn-start').click();
        expect((await j(page)).field).toBe(3);
    });
});

test.describe('play', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('a click sows a furrow, and the neighbour answers', async ({ page }) => {
        await start(page, 1, FOURS);
        await furrow(page, 1).click();
        expect((await j(page)).board.slice(0, 7)).toEqual([0, 5, 5, 5, 5, 4, 0]);
        await page.evaluate(() => { settle(); });
        await expect(page.locator('#status')).toContainText(/neighbour/i);
        const before = (await j(page)).board;
        await page.evaluate(() => { for (let i = 0; i < 900 && !yourTurn(); i++) step(1 / 30); });
        const after = await j(page);
        expect(after.turn).toBe(1);
        expect(after.board).not.toEqual(before);
    });

    test('keys 1 to 6 sow', async ({ page }) => {
        await start(page, 1, FOURS);
        await page.keyboard.press('3');
        expect(await j(page)).toMatchObject({ turn: 1, board: [4, 4, 0, 5, 5, 5, 1, 4, 4, 4, 4, 4, 4, 0] });
        await page.evaluate(() => settle());
        await expect(page.locator('#status')).toContainText(/again/i);
    });

    test('arrows choose a furrow with seed in it, and Enter sows it', async ({ page }) => {
        await start(page, 1, [4, 0, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]);
        await page.keyboard.press('ArrowRight');
        await expect(furrow(page, 1)).toBeFocused();
        await page.keyboard.press('ArrowRight');
        await expect(furrow(page, 3)).toBeFocused();
        await page.keyboard.press('Enter');
        expect((await j(page)).board[2]).toBe(0);
    });

    test('nothing can be sown while seed is moving or the neighbour is at work', async ({ page }) => {
        await start(page, 1, FOURS);
        await page.keyboard.press('1');
        const once = (await j(page)).board;
        await page.keyboard.press('2');
        await furrow(page, 4).click({ force: true }); // Playwright waits for aria-disabled buttons
        await page.evaluate(() => settle());
        await page.keyboard.press('2');
        expect((await j(page)).board).toEqual(once);
    });

    test('an empty furrow says why it will not do', async ({ page }) => {
        await start(page, 1, [0, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]);
        await page.keyboard.press('1');
        await expect(page.locator('#status')).toContainText(/empty/i);
    });

    test('what is drawn ends as what the rules say, through every kind of move', async ({ page }) => {
        const wrong = await page.evaluate(() => {
            const out = [];
            for (let f = 1; f <= 12; f++) {
                startJourney(f);
                let guard = 0;
                while (journey.phase === 'play' && guard++ < 400) {
                    if (journey.turn === 1) sow(legalMoves(journey.board, 1)[0]); else neighbourSows();
                    while (motion.length) endPhase(motion.shift());
                    if (JSON.stringify(shown) !== JSON.stringify(journey.board)) out.push(`field ${f}: ${shown} is not ${journey.board}`);
                }
            }
            return out;
        });
        expect(wrong).toEqual([]);
    });

    test('pointing at a furrow marks where its last seed will fall', async ({ page }) => {
        await start(page, 1, FOURS);
        await furrow(page, 3).hover();
        expect(await page.evaluate(() => landing())).toBe(6);
        await expect(furrow(page, 3)).toHaveAttribute('aria-label', /Furrow 3, 4 seeds.*another turn/);
    });

    test('Ctrl and a number is left to the browser', async ({ page }) => {
        await start(page, 1, FOURS);
        await page.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '1', ctrlKey: true, bubbles: true })));
        expect((await j(page)).board).toEqual(FOURS);
    });

    test('the menu waits: the neighbour does not play behind it', async ({ page }) => {
        await start(page, 1, FOURS);
        await page.keyboard.press('1');
        await page.evaluate(() => settle());
        await page.keyboard.press('m');
        await expect(page.locator('#overlay')).toBeVisible();
        const before = await j(page);
        await page.evaluate(() => { for (let i = 0; i < 200; i++) step(0.05); });
        expect(await j(page)).toEqual(before);
        await page.waitForTimeout(SETTLE);
        await expect(page.locator('#btn-start')).toContainText('Go on');
        await page.locator('#btn-start').click();
        await page.evaluate(() => { for (let i = 0; i < 900 && !yourTurn(); i++) step(1 / 30); });
        expect((await j(page)).board).not.toEqual(before.board);
    });
});

test.describe('hints and undo', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('a hint names a good furrow, and is paid for once', async ({ page }) => {
        await start(page, 1, [0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 9, 1, 1, 0]);
        await page.keyboard.press('h');
        await expect(page.locator('#status')).toContainText('furrow 2');
        await page.keyboard.press('h');
        expect((await j(page)).helps).toBe(1);
    });

    test('undo goes back to before your last sowing, and costs a help', async ({ page }) => {
        await start(page, 1, FOURS);
        await expect(page.locator('#btn-undo')).toHaveAttribute('aria-disabled', 'true');
        await page.keyboard.press('u'); // nothing to undo costs nothing
        expect((await j(page)).helps).toBe(0);
        await page.keyboard.press('1');
        await page.evaluate(() => { for (let i = 0; i < 900 && !yourTurn(); i++) step(1 / 30); });
        await page.keyboard.press('u');
        expect(await j(page)).toMatchObject({ board: FOURS, turn: 1, helps: 1 });
    });
});

test.describe('the journey', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('a win pays for the field and the lead, less the help taken', async ({ page }) => {
        await start(page, 3, null, { helps: 2 });
        await finish(page, 'won');
        // 100, 20 for each field before this one, 10 for each seed ahead, less 20 a help
        expect(await j(page)).toMatchObject({ phase: 'won', score: 100 + 40 + 100 - 40, tries: 3 });
        await expect(page.locator('#card-title')).toContainText('harvest');
        await page.locator('#btn-start').click();
        expect(await j(page)).toMatchObject({ field: 4, phase: 'play', helps: 0, score: 200 });
        expect(await page.evaluate(() => localStorage.getItem('mancala-reached'))).toBe('4');
    });

    test('however much help it took, a win is worth something', async ({ page }) => {
        await start(page, 1, null, { helps: 50 });
        await finish(page, 'won');
        expect((await j(page)).score).toBe(20);
    });

    test('a loss costs a try and sows the same field again', async ({ page }) => {
        await start(page, 2);
        await finish(page, 'lost');
        expect(await j(page)).toMatchObject({ phase: 'lost', tries: 2, score: 0 });
        await page.locator('#btn-start').click();
        expect(await j(page)).toMatchObject({ field: 2, phase: 'play', tries: 2 });
        expect((await j(page)).board[6]).toBe(0);
    });

    test('a tie costs nothing and pays nothing', async ({ page }) => {
        await start(page, 2, null, { score: 150 });
        await finish(page, 'tied');
        expect(await j(page)).toMatchObject({ phase: 'tied', tries: 3, score: 150 });
        await page.locator('#btn-start').click();
        expect(await j(page)).toMatchObject({ field: 2, phase: 'play' });
    });

    test('the third loss ends the journey', async ({ page }) => {
        await start(page, 2, null, { tries: 1 });
        await finish(page, 'lost');
        await expect(page.locator('#card-title')).toHaveText('Journey’s end');
        await expect(page.locator('#name-form')).toBeHidden(); // no points, no list
        await page.locator('#btn-start').click();
        expect(await j(page)).toMatchObject({ field: 2, score: 0, tries: 3, phase: 'play' });
    });

    test('the twelfth field ends it in joy, with points for tries left', async ({ page }) => {
        await start(page, 12, null, { score: 1000, tries: 2 });
        await finish(page, 'won');
        expect((await j(page)).score).toBe(1000 + 100 + 220 + 100 + 400);
        await expect(page.locator('#card-title')).toHaveText('Harvest home!');
        await expect(page.locator('#name-form')).toBeVisible();
    });

    test('is still there after a reload, neighbour to move or not', async ({ page }) => {
        await start(page, 5, null, { score: 320, tries: 2 });
        await page.keyboard.press('1');
        const before = await j(page);
        await page.reload();
        await page.waitForTimeout(SETTLE);
        await expect(page.locator('#btn-start')).toContainText('Go on');
        await page.locator('#btn-start').click();
        await page.evaluate(() => { autoStep = false; });
        expect(await j(page)).toMatchObject({ field: 5, score: 320, tries: 2, board: before.board });
    });

    test('a field won just before the page closed is not played or paid twice', async ({ page }) => {
        await start(page, 1);
        await finish(page, 'won');
        const { score: paid } = await j(page);
        await page.reload();
        await page.waitForTimeout(SETTLE);
        await page.locator('#btn-start').click();
        expect(await j(page)).toMatchObject({ field: 2, score: paid, phase: 'play' });
    });

    test('a new journey keeps the score of the one it replaces', async ({ page }) => {
        await start(page, 3, null, { score: 410 });
        await page.keyboard.press('m');
        await page.waitForTimeout(SETTLE);
        await expect(page.locator('#btn-new')).toHaveText('New journey from field 1');
        await page.locator('#btn-new').click();
        expect(await j(page)).toMatchObject({ score: 0, tries: 3, phase: 'play' });
        expect(await page.evaluate(() => loadScores())).toEqual([score('Friend', 410, 3)]);
    });
});

test.describe('top five', () => {
    const FULL = [score('Ruth', 900, 6), score('Boaz', 700, 5), score('Naomi', 500, 4), score('Obed', 300, 3), score('Isaac', 100, 1)];

    test('a journey in the top five is signed, and found from the menu', async ({ page }) => {
        await open(page, { 'mancala-scores': FULL });
        await start(page, 4, null, { score: 600, tries: 1 });
        await finish(page, 'lost');
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Lydia 123'); // digits and spaces are for the name, not the game
        await page.keyboard.press('Enter');
        await expect(rows(page)).toHaveCount(5);
        await expect(rows(page).nth(2)).toContainText('Lydia 123');
        await expect(rows(page).nth(2)).toHaveClass(/mine/);
        await page.locator('#btn-home').click();
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(rows(page).nth(2)).toContainText('Lydia 123');
        await expect(page.locator('#scores')).not.toContainText('Isaac');
    });

    test('a score below the five is not asked for a name', async ({ page }) => {
        await open(page, { 'mancala-scores': FULL });
        await start(page, 1, null, { score: 90, tries: 1 });
        await finish(page, 'lost');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(rows(page)).toHaveCount(5);
    });

    test('a score nobody signs is kept once, under the last name used', async ({ page }) => {
        await open(page, { 'mancala-name': 'Martha' });
        await start(page, 1, null, { score: 250, tries: 1 });
        await finish(page, 'lost');
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(rows(page)).toHaveCount(1);
        await expect(rows(page)).toContainText('Martha');
    });

    test('the menu key cannot skip a result while the last seed is falling', async ({ page }) => {
        await open(page);
        await start(page, 1, ENDS.lost, { score: 250, tries: 1 });
        await page.keyboard.press('6');
        await page.keyboard.press('m');
        await expect(page.locator('#card-title')).toHaveText('Journey’s end');
        await expect(page.locator('#name-form')).toBeVisible();
    });

    test('a name typed but not saved is kept on the way out', async ({ page }) => {
        await open(page);
        await start(page, 1, null, { score: 250, tries: 1 });
        await finish(page, 'lost');
        await page.keyboard.type('Tabitha');
        await page.locator('#btn-home').click();
        expect(await page.evaluate(() => loadScores())).toEqual([score('Tabitha', 250)]);
    });

    test('names are shown as text and cut to twelve letters', async ({ page }) => {
        await open(page);
        await start(page, 1, null, { score: 250, tries: 1 });
        await finish(page, 'lost');
        await page.evaluate(() => { document.getElementById('name-input').removeAttribute('maxlength'); });
        await page.locator('#name-input').fill('<b>Bold</b> and long');
        await page.locator('#name-form button').click();
        await expect(rows(page).locator('td').nth(1)).toHaveText('<b>Bold</b>');
    });

    test('says so when there are none yet', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#card')).toContainText('No scores yet');
    });
});

test.describe('damaged or missing storage', () => {
    const BAD = ['{"field":', 'null', '[]', '{"field":99}', '{"field":2,"score":-5,"tries":3,"helps":0,"turn":1,"phase":"play","board":[1]}',
        '{"field":2,"score":5,"tries":3,"helps":0,"turn":1,"phase":"play","board":[0,0,0,0,0,0,0,0,0,0,0,0,0,0]}'];
    for (const bad of BAD) {
        test(`a journey saved as ${bad.slice(0, 40)} is ignored`, async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await open(page, { 'mancala-journey': bad, 'mancala-scores': '{"a":1}', 'mancala-reached': 'x' });
            await expect(page.locator('#btn-start')).toHaveText('Start');
            await page.waitForTimeout(SETTLE);
            await page.locator('#btn-start').click();
            expect(await j(page)).toMatchObject({ field: 1, phase: 'play' });
            expect(errors).toEqual([]);
        });
    }

    test('scores that make no sense are left out', async ({ page }) => {
        await open(page, { 'mancala-scores': [score('Ruth', 900, 6), { name: 4, score: 1 }, score('Bad', 1e400, 1), score('Far', 50, 40), null] });
        expect(await page.evaluate(() => loadScores())).toEqual([score('Ruth', 900, 6)]);
    });

    test('a browser that refuses storage still plays and remembers until closed', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('refused'); } });
        });
        await open(page);
        await start(page, 1, null, { score: 250, tries: 1 });
        await finish(page, 'lost');
        await page.locator('#name-input').fill('Dorcas');
        await page.keyboard.press('Enter');
        await expect(rows(page)).toContainText('Dorcas');
    });
});

test.describe('screen', () => {
    for (const [width, height] of [[1280, 800], [800, 600], [1000, 420], [1920, 1080], [500, 900], [320, 480]]) {
        test(`everything fits a ${width}×${height} window`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page);
            await start(page, 1, FOURS);
            const m = await page.evaluate(() => {
                const el = document.documentElement;
                const box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
                return {
                    over: [el.scrollWidth - innerWidth, el.scrollHeight - innerHeight],
                    boxes: [...document.querySelectorAll('#play button, #play .stat, #status, #canvas')].map(box),
                    furrows: [...document.querySelectorAll('#furrows button')].map((b) => [b.offsetWidth, b.offsetHeight]),
                };
            });
            expect(Math.max(...m.over)).toBeLessThanOrEqual(0);
            for (const [l, t, r, b] of m.boxes) {
                expect(Math.min(l, t)).toBeGreaterThanOrEqual(0);
                expect(r).toBeLessThanOrEqual(width + 0.5);
                expect(b).toBeLessThanOrEqual(height + 0.5);
            }
            for (const [w, h] of m.furrows) expect(Math.min(w, h)).toBeGreaterThanOrEqual(30);
        });
    }

    test('a window too short for the board, as when a keyboard opens, does not stop the game', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page);
        await start(page, 1, FOURS);
        for (const size of [{ width: 640, height: 110 }, { width: 200, height: 60 }, { width: 640, height: 360 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(100);
        }
        expect(errors).toEqual([]);
        await page.keyboard.press('1');
        await expect.poll(() => page.evaluate(() => stale), 'it is still being drawn').toBe(false);
    });

    test('with reduced motion a sowing is done at once', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await open(page);
        await start(page, 1, FOURS);
        await page.keyboard.press('1');
        expect(await page.evaluate(() => [motion.length, shown.slice(0, 5)])).toEqual([0, [0, 5, 5, 5, 5]]);
    });

    test('left to itself the clock runs and the neighbour plays', async ({ page }) => {
        await open(page);
        await start(page, 1, FOURS);
        await page.evaluate(() => { autoStep = true; });
        await page.keyboard.press('1');
        await expect.poll(() => page.evaluate(() => yourTurn()), { timeout: 9000 }).toBe(true);
    });
});
