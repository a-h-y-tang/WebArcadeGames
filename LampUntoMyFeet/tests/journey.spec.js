// Journeys, points, the five high scores, hints, saved games and the layout.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const RUN = 'lampuntomyfeet-run';
const SCORES = 'lampuntomyfeet-scores';

/** Opens the game with these localStorage values already there. */
async function open(page, saved = {}) {
    await page.goto(GAME_URL);
    if (Object.keys(saved).length) {
        await page.evaluate((items) => {
            // Leave first, so that nothing the open game writes on its way out wins.
            window.onpagehide = null;
            for (const [k, v] of Object.entries(items)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
        }, saved);
        await page.reload();
    }
}

const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);

/** Solves the board in play with the fewest turns, after `waste` wasted pairs. */
const solve = (page, waste = 0) => page.evaluate((n) => {
    const list = fewestTurns(grid);
    for (let i = 0; i < n; i++) { rotate(...list[0]); rotate(...list[0]); }
    for (const [c, r] of list) rotate(c, r);
}, waste);

const fiveScores = [900, 700, 500, 300, 100].map((score, i) => ({ name: `Friend ${i + 1}`, score, ms: 60000 }));
const runAt = (level, points, extra = {}) => ({ level, points, ms: 61000, moves: 0, hints: 0, states: '', over: false, ...extra });

test.describe('title screen', () => {
    test('opens on the title with the verse, and no turn can be made behind it', async ({ page }) => {
        await open(page);
        await expect(page.locator('#overlay-title')).toHaveText('Lamp unto My Feet');
        await expect(page.locator('#overlay-verse')).toContainText('Psalm 119:105');
        await page.keyboard.press('r');
        expect(await page.evaluate(() => [state, rotate(7, 2)])).toEqual(['title', false]);
    });

    test('Enter sets out on a journey from the first board', async ({ page }) => {
        await open(page);
        await page.keyboard.press('Enter');
        expect(await page.evaluate(() => [state, level, run.points])).toEqual(['playing', 0, 0]);
        await expect(page.locator('#overlay')).toBeHidden();
        await expect(page.locator('#run')).toHaveText('0 points');
    });

    test('the main button has a row to itself', async ({ page }) => {
        await open(page);
        const [main, other] = [await page.locator('#btn-journey').boundingBox(), await page.locator('#btn-boards').boundingBox()];
        expect(other.y).toBeGreaterThanOrEqual(main.y + main.height);
    });

    test('high scores open from the title, and Escape comes back', async ({ page }) => {
        await open(page, { [SCORES]: fiveScores });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        await expect(page.locator('#scores tbody tr').first()).toContainText('Friend 1');
        await expect(page.locator('#scores tbody tr').first()).toContainText('900');
        await expect(page.locator('#scores tbody tr').first()).toContainText('1:00');
        await page.keyboard.press('Escape');
        await expect(page.locator('#overlay-title')).toHaveText('Lamp unto My Feet');
    });

    test('with no scores yet it says so', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText(/no journeys/i);
        await expect(page.locator('#scores')).toBeHidden();
    });

    test('the game behind the panel cannot be reached with Tab', async ({ page }) => {
        await open(page);
        for (let i = 0; i < 6; i++) {
            await page.keyboard.press('Tab');
            expect(await page.evaluate(() => Boolean(document.activeElement.closest('#play')))).toBe(false);
        }
    });
});

test.describe('points', () => {
    test('a board is worth 100, less 10 a turn over par and 20 a hint, never under 10', async ({ page }) => {
        await open(page);
        expect(await page.evaluate(() => [
            boardPoints(3, 3, 0), boardPoints(5, 3, 0), boardPoints(3, 3, 1), boardPoints(2, 3, 0), boardPoints(90, 3, 4),
        ])).toEqual([100, 80, 80, 100, 10]);
    });

    test('points add up from board to board', async ({ page }) => {
        await open(page);
        await page.locator('#btn-journey').click();
        await solve(page);
        await expect(page.locator('#overlay-points')).toContainText('+100');
        await expect(page.locator('#overlay-verse')).toContainText('Psalm 119:105');
        await page.locator('#btn-next').click();
        await solve(page, 1);
        await expect(page.locator('#overlay-points')).toContainText('+80');
        await expect(page.locator('#overlay-points')).toContainText('180');
        expect(await page.evaluate(() => run.points)).toBe(180);
    });

    test('resetting a journey board puts the mirrors back but keeps the turns used', async ({ page }) => {
        await open(page);
        await page.evaluate(() => { startJourney(); solveNow(); nextLevel(); function solveNow() { for (const [c, r] of fewestTurns(grid)) rotate(c, r); } });
        const before = await page.evaluate(() => deviceStates());
        await page.evaluate(() => rotate(...fewestTurns(grid)[0]));
        await page.locator('#btn-reset').click();
        expect(await page.evaluate(() => [deviceStates(), moves])).toEqual([before, 1]);
    });

    test('a solved journey board cannot be reset and scored twice', async ({ page }) => {
        await open(page);
        await page.locator('#btn-journey').click();
        await solve(page);
        await page.keyboard.press('r');
        expect(await page.evaluate(() => [state, run.points])).toEqual(['solved', 100]);
    });

    test('time runs only while a journey board is in play', async ({ page }) => {
        await open(page);
        await page.locator('#btn-journey').click();
        await expect.poll(() => page.evaluate(() => run.ms)).toBeGreaterThan(50);
        await solve(page);
        const at = await page.evaluate(() => run.ms);
        await page.waitForTimeout(150);
        expect(await page.evaluate(() => run.ms)).toBe(at);
    });
});

test.describe('hints', () => {
    test('a hint points at a mirror on the shortest way', async ({ page }) => {
        await open(page);
        await page.evaluate(() => loadLevel(9));
        for (let left = await page.evaluate(() => LEVELS[9].par); left > 0; left--) {
            await page.keyboard.press('h');
            await expect(page.locator('#message')).toContainText(/glowing/i);
            await page.evaluate(() => rotate(...hint));
        }
        expect(await page.evaluate(() => state)).toBe('solved');
    });

    test('asking twice before turning costs one hint', async ({ page }) => {
        await open(page);
        await page.locator('#btn-journey').click();
        await page.locator('#btn-hint').click();
        await page.locator('#btn-hint').click();
        expect(await page.evaluate(() => hints)).toBe(1);
        await solve(page);
        await expect(page.locator('#overlay-points')).toContainText('+80');
    });

    test('a board solved with a hint unlocks the next but sets no best', async ({ page }) => {
        await open(page);
        await page.evaluate(() => { loadLevel(0); showHint(); });
        await solve(page);
        expect(await page.evaluate(() => [progress, bests])).toEqual([2, {}]);
        await expect(page.locator('#overlay-sub')).not.toContainText(/perfect/i);
    });

    test('hints on every board are found quickly', async ({ page }) => {
        await open(page);
        const slowest = await page.evaluate(() => Math.max(...LEVELS.map((lv) => {
            const t = performance.now();
            fewestTurns(parseLevel(lv));
            return performance.now() - t;
        })));
        expect(slowest).toBeLessThan(400);
    });
});

test.describe('the end of a journey', () => {
    test('a whole journey can be walked to the name form and the list', async ({ page }) => {
        test.slow();    // sixteen boards, each with its pause
        await open(page);
        await page.locator('#btn-journey').click();
        for (let i = 0; i < 16; i++) {
            expect(await page.evaluate(() => level)).toBe(i);
            await solve(page);
            await page.locator('#btn-next').click();
        }
        await expect(page.locator('#overlay-sub')).toContainText('1600 points');
        await page.locator('#name-input').fill('Ruth');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tbody tr.mine')).toContainText('Ruth');
        const list = await stored(page, SCORES);
        expect(list).toHaveLength(1);
        expect(list[0]).toMatchObject({ name: 'Ruth', score: 1600 });
        expect(await stored(page, RUN)).toBeNull();
        expect(await page.evaluate(() => state)).toBe('title');
    });

    test('a journey can be ended early from the title', async ({ page }) => {
        await open(page, { [RUN]: runAt(4, 390) });
        await page.locator('#btn-end').click();
        await expect(page.locator('#overlay-sub')).toContainText('390 points');
        await page.locator('#name-input').fill('Boaz');
        await page.locator('#name-form button').click();
        await expect(page.locator('#scores tbody tr')).toContainText(['Boaz']);
    });

    test('a sixth place is not asked for a name', async ({ page }) => {
        await open(page, { [SCORES]: fiveScores, [RUN]: runAt(1, 90) });
        await page.locator('#btn-end').click();
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#overlay-sub')).toContainText('90 points');
        expect(await stored(page, SCORES)).toHaveLength(5);
        expect(await stored(page, RUN)).toBeNull();
    });

    test('a top five score pushes the lowest off the list', async ({ page }) => {
        await open(page, { [SCORES]: fiveScores, [RUN]: runAt(7, 600) });
        await page.locator('#btn-end').click();
        await page.locator('#name-input').fill('Naomi');
        await page.keyboard.press('Enter');
        expect((await stored(page, SCORES)).map((s) => s.score)).toEqual([900, 700, 600, 500, 300]);
        await expect(page.locator('#scores tbody tr').nth(2)).toHaveClass(/mine/);
    });

    test('equal points go to the quicker journey', async ({ page }) => {
        await open(page);
        const order = await page.evaluate(() => {
            addScore('Slow', 500, 90000);
            addScore('Quick', 500, 30000);
            addScore('Later', 500, 30000);
            return loadScores().map((s) => s.name);
        });
        expect(order).toEqual(['Quick', 'Later', 'Slow']);
    });

    test('a journey without a point can be started again, without a form', async ({ page }) => {
        await open(page, { [RUN]: runAt(0, 0, { moves: 3 }) });
        await expect(page.locator('#btn-end')).toHaveText('Start again');
        await page.locator('#btn-end').click();
        await expect(page.locator('#overlay')).toBeHidden();
        expect(await page.evaluate(() => [state, level, moves, run.points])).toEqual(['playing', 0, 0, 0]);
    });

    test('signing does not take a journey begun meanwhile in another tab', async ({ page }) => {
        await open(page, { [RUN]: runAt(5, 480) });
        await page.locator('#btn-end').click();
        // The other tab signs the score and sets out again.
        await page.evaluate((r) => localStorage.setItem('lampuntomyfeet-run', JSON.stringify(r)), runAt(2, 170));
        await page.locator('#name-input').fill('Ruth');
        await page.keyboard.press('Enter');
        expect(await stored(page, RUN)).toMatchObject({ level: 2, points: 170 });
        expect(await stored(page, SCORES)).toBeNull();
    });

    test('closing the page at the name form does not lose the score', async ({ page }) => {
        await open(page, { [RUN]: runAt(5, 480) });
        await page.locator('#btn-end').click();
        await expect(page.locator('#name-form')).toBeVisible();
        await page.reload();
        await expect(page.locator('#name-form')).toBeVisible();
        await expect(page.locator('#overlay-sub')).toContainText('480 points');
    });

    test('typing a name does not work the game, and the name is remembered', async ({ page }) => {
        await open(page, { [RUN]: runAt(2, 200) });
        await page.locator('#btn-end').click();
        await page.locator('#name-input').fill('');
        await page.keyboard.type('Hannah nr');
        await expect(page.locator('#name-input')).toHaveValue('Hannah nr');
        await page.keyboard.press('Enter');
        await page.evaluate((r) => localStorage.setItem('lampuntomyfeet-run', JSON.stringify(r)), runAt(2, 150));
        await page.reload();
        await page.locator('#btn-end').click();
        await expect(page.locator('#name-input')).toHaveValue('Hannah nr');
    });

    test('names are shown as text, cut to twelve letters, and never blank', async ({ page }) => {
        await open(page);
        const names = await page.evaluate(() => [
            cleanName('   '), cleanName('  Mary   Magdalene of Magdala '), cleanName('<b>x</b>'), cleanName('🕯'.repeat(20)),
        ]);
        expect(names).toEqual(['Pilgrim', 'Mary Magdale', '<b>x</b>', '🕯'.repeat(12)]);
        await page.evaluate(() => { addScore('<b>x</b>', 10, 5); showScores(); });
        await expect(page.locator('#scores b')).toHaveCount(0);
        await expect(page.locator('#scores')).toContainText('<b>x</b>');
    });
});

test.describe('saved games', () => {
    test('a journey picks up where it was left, mirrors, turns and all', async ({ page }) => {
        await open(page);
        await page.locator('#btn-journey').click();
        await solve(page);
        await page.locator('#btn-next').click();
        await page.evaluate(() => rotate(...fewestTurns(grid)[0]));
        const before = await page.evaluate(() => deviceStates());
        await page.reload();
        await expect(page.locator('#btn-journey')).toContainText(/continue/i);
        await page.locator('#btn-journey').click();
        expect(await page.evaluate(() => [level, moves, run.points, deviceStates()])).toEqual([1, 1, 100, before]);
    });

    test('leaving on the solved screen continues at the next board, scored once', async ({ page }) => {
        await open(page);
        await page.locator('#btn-journey').click();
        await solve(page);
        await page.reload();
        await page.locator('#btn-journey').click();
        expect(await page.evaluate(() => [level, moves, run.points])).toEqual([1, 0, 100]);
    });

    test('the menu keeps the journey, and a single board leaves it alone', async ({ page }) => {
        await open(page, { [RUN]: runAt(3, 300), 'lasermaze-progress': '4' });
        await page.locator('#btn-journey').click();
        await page.locator('#btn-menu').click();
        await page.locator('#btn-boards').click();
        await page.locator('.level-btn').nth(0).click();
        await expect(page.locator('#run')).toHaveText('Single board');
        await solve(page);
        await expect(page.locator('#overlay-points')).toBeHidden();
        expect(await stored(page, RUN)).toMatchObject({ level: 3, points: 300 });
    });

    test('someone who had finished the old eight boards finds the ninth open', async ({ page }) => {
        const bests = Object.fromEntries([1, 2, 2, 2, 3, 2, 3, 3].map((n, i) => [i + 1, n]));
        await open(page, { 'lasermaze-best': bests, 'lasermaze-progress': '8' });
        await page.locator('#btn-boards').click();
        await expect(page.locator('.level-btn').nth(8)).toBeEnabled();
        await expect(page.locator('.level-btn').nth(9)).toBeDisabled();
        await expect(page.locator('.level-btn').nth(7)).toHaveClass(/cleared/);
    });

    for (const [what, value] of [
        ['not JSON', '{oops'], ['null', 'null'], ['a number', '7'], ['a list', '[1,2]'],
        ['nonsense inside', '{"level":99,"points":-5,"ms":"x","name":3,"1":"two"}'],
        ['bad entries', '[null,{"name":4,"score":"9"},{"score":1e999}]'],
    ]) {
        test(`a save that is ${what} is ignored`, async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await open(page, {
                [RUN]: value, [SCORES]: value, 'lasermaze-best': value, 'lasermaze-progress': value, 'lampuntomyfeet-name': value,
            });
            await expect(page.locator('#btn-journey')).toHaveText(/set out/i);
            await page.locator('#btn-scores').click();
            await expect(page.locator('#scores')).toBeHidden();
            await page.locator('#btn-home').click();
            await page.locator('#btn-journey').click();
            await expect(page.locator('#best')).toHaveText('—');
            expect(errors).toEqual([]);
        });
    }

    test('the game plays on when the browser refuses storage', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('denied'); } });
        });
        await page.goto(GAME_URL);
        await page.locator('#btn-journey').click();
        await solve(page);
        await page.locator('#btn-next').click();
        expect(await page.evaluate(() => level)).toBe(1);
        // Even unsaved, a score is kept for as long as the page is open.
        await page.locator('#btn-menu').click();
        await page.locator('#btn-end').click();
        await page.locator('#name-input').fill('Lydia');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores')).toContainText('Lydia');
        expect(errors).toEqual([]);
    });
});

test.describe('keyboard and mouse', () => {
    test('a browser shortcut such as Ctrl+R does not reset the board', async ({ page }) => {
        await open(page);
        await page.evaluate(() => { loadLevel(1); rotate(...fewestTurns(grid)[0]); });
        await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, bubbles: true })));
        expect(await page.evaluate(() => moves)).toBe(1);
    });

    test('Space after clicking Reset turns the mirror, not the button', async ({ page }) => {
        await open(page);
        await page.evaluate(() => loadLevel(1));
        await page.locator('#btn-reset').click();
        await page.evaluate(() => { cursor.c = 8; cursor.r = 1; });
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => moves)).toBe(1);
    });

    test('Space on a button reached with Tab works the button only', async ({ page }) => {
        await open(page);
        await page.evaluate(() => { loadLevel(1); cursor.c = 8; cursor.r = 1; });
        await page.locator('#btn-hint').focus();
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [moves, hints])).toEqual([0, 1]);
    });

    test('holding Space turns a mirror once', async ({ page }) => {
        await open(page);
        await page.evaluate(() => { loadLevel(1); cursor.c = 8; cursor.r = 1; });
        await page.keyboard.down('Space');
        await page.keyboard.down('Space');
        await page.keyboard.down('Space');
        expect(await page.evaluate(() => moves)).toBe(1);
    });

    test('the lit board is seen before the panel covers it', async ({ page }) => {
        await open(page);
        await page.evaluate(() => loadLevel(0));
        await solve(page);
        await expect(page.locator('#overlay')).toBeHidden();
        await expect(page.locator('#overlay')).toBeVisible();
    });

    test('a single board can be played again from its solved panel', async ({ page }) => {
        await open(page);
        await page.evaluate(() => loadLevel(1));
        await solve(page, 1);
        await page.locator('#btn-again').click();
        expect(await page.evaluate(() => [level, moves, state])).toEqual([1, 0, 'playing']);
    });

    test('leaving before the panel appears does not bring it up later', async ({ page }) => {
        await open(page);
        await page.evaluate(() => loadLevel(0));
        await solve(page);
        await page.keyboard.press('n');
        await page.waitForTimeout(1200);
        await expect(page.locator('#overlay')).toBeHidden();
        expect(await page.evaluate(() => [level, state])).toEqual([1, 'playing']);
    });
});

test.describe('fits any window', () => {
    for (const [w, h] of [[1920, 1080], [1280, 720], [1024, 600], [800, 480], [844, 390], [667, 375], [768, 1024], [390, 664], [320, 568]]) {
        test(`${w} x ${h}`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            await open(page);
            for (const panel of ['#btn-boards', '#btn-scores']) {
                await page.evaluate(() => { for (let i = 0; i < 5; i++) addScore('Zerubbabel W', 1600, 3599000); });
                await page.locator(panel).click();
                const card = await page.locator('.card').boundingBox();
                expect(card.x).toBeGreaterThanOrEqual(0);
                expect(card.x + card.width).toBeLessThanOrEqual(w);
                expect(card.y).toBeGreaterThanOrEqual(0);
                expect(card.y + card.height).toBeLessThanOrEqual(h);
                await page.locator('#btn-home').click();
            }
            await page.locator('#btn-journey').click();
            for (const id of ['#canvas', '#btn-hint', '#btn-reset', '#btn-menu', '#moves', '#message']) {
                const b = await page.locator(id).boundingBox();
                expect(b.x, id).toBeGreaterThanOrEqual(0);
                expect(b.y, id).toBeGreaterThanOrEqual(0);
                expect(b.x + b.width, id).toBeLessThanOrEqual(w + 0.5);
                expect(b.y + b.height, id).toBeLessThanOrEqual(h + 0.5);
            }
            const board = await page.locator('#canvas').boundingBox();
            // Nearly all of the narrower room is used.
            expect(Math.max(board.width / w, board.height / h)).toBeGreaterThan(0.55);
            expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(true);
        });
    }

    test('the picture is as sharp as the screen', async ({ browser }) => {
        const page = await browser.newPage({ deviceScaleFactor: 3, viewport: { width: 390, height: 664 } });
        await open(page);
        const [px, css] = await page.evaluate(() => [canvas.width, canvas.clientWidth]);
        expect(Math.abs(px - css * 3)).toBeLessThanOrEqual(2);
        await page.close();
    });
});

test('random keys and clicks never break the game or the saves', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await open(page);
    const broken = await page.evaluate(() => {
        let seed = 7;
        const pick = (list) => list[(seed = (seed * 48271) % 2147483647) % list.length];
        const keys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Enter', 'r', 'n', 'h', 'Escape'];
        for (let i = 0; i < 4000; i++) {
            const what = pick(['key', 'key', 'solve', 'turn', 'button']);
            if (what === 'key') document.body.dispatchEvent(new KeyboardEvent('keydown', { key: pick(keys), bubbles: true }));
            if (what === 'solve' && state === 'playing') fewestTurns(grid).forEach(([c, r]) => rotate(c, r));
            if (what === 'turn') rotate(...pick(devicesOf(grid)));
            if (what === 'button') pick([...document.querySelectorAll('button')].filter((b) => b.offsetParent && !b.closest('[inert]') && !b.disabled)).click();
            const saved = localStorage.getItem('lampuntomyfeet-run');
            const scores = loadScores();
            if (saved && !loadRun()) return `step ${i}: unreadable journey ${saved}`;
            if (scores.length > 5 || scores.some((x) => x.score > 1600)) return `step ${i}: bad scores`;
            if ((state === 'title') === $('overlay').hidden) return `step ${i}: ${state} with the wrong panel`;
        }
        return loadScores().length ? '' : 'no journey was ever signed';
    });
    expect(broken).toBe('');
    expect(errors).toEqual([]);
});
