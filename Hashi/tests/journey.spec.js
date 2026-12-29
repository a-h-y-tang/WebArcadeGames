// Journeys, points, the five high scores, hints, saved games and the layout.
const { test, expect } = require('@playwright/test');
const { GAME_URL, RUN, SCORES, open, stored, solve, spot, houseSpot } = require('./helpers');

const fiveScores = [900, 700, 500, 300, 100].map((score, i) => ({ name: `Friend ${i + 1}`, score, ms: 60000 }));
const runAt = (level, points, extra = {}) => ({ level, points, ms: 61000, moves: 0, hints: 0, cords: '', over: false, ...extra });

test.describe('title screen', () => {
    test('opens on the title with the verse, and no cord can be tied behind it', async ({ page }) => {
        await open(page);
        await expect(page.locator('#overlay-title')).toHaveText('Knit Together');
        await expect(page.locator('#overlay-verse')).toContainText('Colossians 2:2');
        await page.keyboard.press('r');
        expect(await page.evaluate(() => [state, tie(0)])).toEqual(['title', false]);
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
        await expect(page.locator('#overlay-title')).toHaveText('Knit Together');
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
    test('a board is worth 100, less 2 a move over par and 20 a hint, never under 10', async ({ page }) => {
        await open(page);
        expect(await page.evaluate(() => [
            boardPoints(8, 8, 0), boardPoints(10, 8, 0), boardPoints(8, 8, 1), boardPoints(7, 8, 0), boardPoints(90, 8, 4),
        ])).toEqual([100, 96, 80, 100, 10]);
    });

    test('points add up from board to board', async ({ page }) => {
        await open(page);
        await page.locator('#btn-journey').click();
        await solve(page);
        await expect(page.locator('#overlay-points')).toContainText('+100');
        await expect(page.locator('#overlay-verse')).toContainText('Acts 4:32');
        await page.locator('#btn-next').click();
        await solve(page, 1);
        await expect(page.locator('#overlay-points')).toContainText('+98');
        await expect(page.locator('#overlay-points')).toContainText('198');
        expect(await page.evaluate(() => run.points)).toBe(198);
    });

    test('resetting a journey board clears the cords but keeps the moves used', async ({ page }) => {
        await open(page);
        await page.locator('#btn-journey').click();
        await page.evaluate(() => { tie(0); tie(1); });
        await page.locator('#btn-reset').click();
        expect(await page.evaluate(() => [cords, moves, run.moves, undo()])).toEqual([[0, 0, 0, 0], 2, 2, false]);
    });

    test('a reset by itself, on an untouched board, changes nothing', async ({ page }) => {
        await open(page);
        await page.locator('#btn-journey').click();
        await page.keyboard.press('r');
        expect(await page.evaluate(() => [moves, hints, state])).toEqual([0, 0, 'playing']);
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
    test('a hint points at two houses and says why; asking again before moving is free', async ({ page }) => {
        await open(page);
        await page.locator('#btn-journey').click();
        await solve(page);
        await page.locator('#btn-next').click();
        await page.locator('#btn-hint').click();
        await expect(page.locator('#message')).toContainText(/cord/);
        await expect(page.locator('#message')).toContainText('20 points');
        await page.keyboard.press('h');
        expect(await page.evaluate(() => hints)).toBe(1);
        await page.evaluate(() => tie(hint.pair));
        expect(await page.evaluate(() => hint)).toBeNull();
        await page.evaluate(() => answer.forEach((n, p) => { while (cords[p] < n) tie(p); }));
        await expect(page.locator('#overlay-points')).toContainText('+80');
    });

    test('a refused cord does not use up the hint', async ({ page }) => {
        await open(page);
        await page.evaluate(() => {
            loadLevel(2);
            const p = board.crossings.findIndex((x) => x.length);
            tie(board.crossings[p][0]);
            showHint();
            tie(p);
        });
        await expect(page.locator('#message')).toContainText(/cannot cross/i);
        await page.keyboard.press('h');
        await expect(page.locator('#message')).toContainText(/here/);
        expect(await page.evaluate(() => [hints, hint !== null])).toEqual([1, true]);
    });

    test('a hinted board opens the next but sets no best', async ({ page }) => {
        await open(page);
        await page.evaluate(() => { loadLevel(0); showHint(); });
        await solve(page);
        expect(await page.evaluate(() => [progress, bests])).toEqual([2, {}]);
        await expect(page.locator('#overlay-sub')).not.toContainText(/perfect/i);
    });

    test('hints from anywhere on any board come at once', async ({ page }) => {
        await open(page);
        const slowest = await page.evaluate(() => Math.max(...LEVELS.map((lv, i) => {
            const t = performance.now();
            loadLevel(i);
            showHint();
            return performance.now() - t;
        })));
        expect(slowest).toBeLessThan(400);
    });
});

test.describe('the end of a journey', () => {
    test('a whole journey can be walked to the name form and the list', async ({ page }) => {
        test.slow();    // twelve boards, each with its pause
        await open(page);
        await page.locator('#btn-journey').click();
        for (let i = 0; i < 12; i++) {
            expect(await page.evaluate(() => level)).toBe(i);
            await solve(page);
            await page.locator('#btn-next').click();
        }
        await expect(page.locator('#overlay-sub')).toContainText('1200 points');
        await page.locator('#name-input').fill('Ruth');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tbody tr.mine')).toContainText('Ruth');
        const list = await stored(page, SCORES);
        expect(list).toHaveLength(1);
        expect(list[0]).toMatchObject({ name: 'Ruth', score: 1200 });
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
        await page.evaluate((r) => localStorage.setItem('knittogether-run', JSON.stringify(r)), runAt(2, 170));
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
        await page.evaluate((r) => localStorage.setItem('knittogether-run', JSON.stringify(r)), runAt(2, 150));
        await page.reload();
        await page.locator('#btn-end').click();
        await expect(page.locator('#name-input')).toHaveValue('Hannah nr');
    });

    test('names are shown as text, cut to twelve letters, and never blank', async ({ page }) => {
        await open(page);
        const names = await page.evaluate(() => [
            cleanName('   '), cleanName('  Mary   Magdalene of Magdala '), cleanName('<b>x</b>'), cleanName('🕯'.repeat(20)),
        ]);
        expect(names).toEqual(['Friend', 'Mary Magdale', '<b>x</b>', '🕯'.repeat(12)]);
        await page.evaluate(() => { addScore('<b>x</b>', 10, 5); showScores(); });
        await expect(page.locator('#scores b')).toHaveCount(0);
        await expect(page.locator('#scores')).toContainText('<b>x</b>');
    });
});

test.describe('saved games', () => {
    test('a journey picks up where it was left, cords, moves and all', async ({ page }) => {
        await open(page);
        await page.locator('#btn-journey').click();
        await solve(page);
        await page.locator('#btn-next').click();
        await page.evaluate(() => { tie(1); tie(1); tie(2); });
        const before = await page.evaluate(() => cords);
        await page.reload();
        await expect(page.locator('#btn-journey')).toContainText(/continue/i);
        await page.locator('#btn-journey').click();
        expect(await page.evaluate(() => [level, moves, run.points, cords])).toEqual([1, 3, 100, before]);
    });

    test('saved cords that break the rules are dropped', async ({ page }) => {
        const count = await (async () => { await open(page); return page.evaluate(() => parseLevel(LEVELS[2]).pairs.length); })();
        for (const saved of ['2'.repeat(count), '9'.repeat(count), '11', 'x']) {
            await open(page, { [RUN]: runAt(2, 200, { cords: saved }) });
            await page.locator('#btn-journey').click();
            expect(await page.evaluate(() => cords.every((n) => n === 0)), saved).toBe(true);
        }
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
        await open(page, { [RUN]: runAt(3, 300), 'knittogether-progress': '4' });
        await page.locator('#btn-journey').click();
        await page.locator('#btn-menu').click();
        await page.locator('#btn-boards').click();
        await page.locator('.level-btn').nth(0).click();
        await expect(page.locator('#run')).toHaveText('Single board');
        await solve(page);
        await expect(page.locator('#overlay-points')).toBeHidden();
        expect(await stored(page, RUN)).toMatchObject({ level: 3, points: 300 });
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
                [RUN]: value, [SCORES]: value, 'knittogether-best': value, 'knittogether-progress': value, 'knittogether-name': value,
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

test.describe('mouse', () => {
    test('click a house and then the one it faces', async ({ page }) => {
        await open(page);
        await page.evaluate(() => loadLevel(0));
        for (const h of [0, 1]) { const p = await houseSpot(page, h); await page.mouse.click(p.x, p.y); }
        expect(await page.evaluate(() => [cords[pairBetween(board, 0, 1)], moves, held])).toEqual([1, 1, -1]);
    });

    test('a second click on the same house lets go of it', async ({ page }) => {
        await open(page);
        await page.evaluate(() => loadLevel(0));
        const p = await houseSpot(page, 0);
        await page.mouse.click(p.x, p.y);
        expect(await page.evaluate(() => held)).toBe(0);
        await page.mouse.click(p.x, p.y);
        expect(await page.evaluate(() => held)).toBe(-1);
    });

    test('clicking a house out of line picks that one up instead', async ({ page }) => {
        await open(page);
        await page.evaluate(() => loadLevel(0));
        for (const h of [0, 3]) { const p = await houseSpot(page, h); await page.mouse.click(p.x, p.y); }
        expect(await page.evaluate(() => [held, moves])).toEqual([3, 0]);
    });

    test('click between two houses; the right button takes one cord off', async ({ page }) => {
        await open(page);
        await page.evaluate(() => loadLevel(0));
        const p = await spot(page, 2.5, 0.5);
        await page.mouse.click(p.x, p.y);
        await page.mouse.click(p.x, p.y);
        expect(await page.evaluate(() => cords[pairBetween(board, 0, 1)])).toBe(2);
        await page.mouse.click(p.x, p.y, { button: 'right' });
        expect(await page.evaluate(() => [cords[pairBetween(board, 0, 1)], moves])).toEqual([1, 3]);
        const empty = await spot(page, 2.5, 2.5);
        await page.mouse.click(empty.x, empty.y);
        expect(await page.evaluate(() => moves)).toBe(3);
    });

    test('drag from a house towards another, even if the drag stops short', async ({ page }) => {
        await open(page);
        await page.evaluate(() => loadLevel(0));
        const from = await houseSpot(page, 0);
        for (const to of [await houseSpot(page, 1), await spot(page, 0.6, 2.2)]) {
            await page.mouse.move(from.x, from.y);
            await page.mouse.down();
            await page.mouse.move(to.x, to.y, { steps: 4 });
            await page.mouse.up();
        }
        expect(await page.evaluate(() => [cords[pairBetween(board, 0, 1)], cords[pairBetween(board, 0, 2)], moves])).toEqual([1, 1, 2]);
    });

    test('where two ways cross, a click works on the cord that is there, and asks if there is none', async ({ page }) => {
        await open(page);
        const cell = await page.evaluate(() => {
            loadLevel(2);
            const p = board.crossings.findIndex((x) => x.length);
            const q = board.crossings[p][0];
            const at = board.pairs[p].cells.find((c) => board.pairs[q].cells.includes(c));
            window.crossing = [p, q];
            return [at % board.size, Math.floor(at / board.size)];
        });
        const p = await spot(page, cell[0] + 0.5, cell[1] + 0.5);
        await page.mouse.click(p.x, p.y);
        expect(await page.evaluate(() => moves)).toBe(0);
        await expect(page.locator('#message')).toContainText(/two ways cross/i);
        await page.evaluate(() => tie(crossing[1]));
        await page.mouse.click(p.x, p.y);
        expect(await page.evaluate(() => crossing.map((i) => cords[i]))).toEqual([0, 2]);
    });
});

test.describe('odd presses', () => {
    test('a button held down while another board opens does nothing there', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page);
        await page.evaluate(() => loadLevel(11));
        const p = await houseSpot(page, 23);
        await page.mouse.move(p.x, p.y);
        await page.mouse.down();
        await page.keyboard.press('Escape');
        await page.keyboard.press('Enter');
        await page.waitForTimeout(100);
        await page.mouse.up();
        expect(await page.evaluate(() => [level, state, held, moves])).toEqual([0, 'playing', -1, 0]);
        expect(errors).toEqual([]);
    });

    test('Ctrl and a click, a right-click on a Mac, does not tie as well', async ({ page }) => {
        await open(page);
        await page.evaluate(() => loadLevel(0));
        const p = await spot(page, 2.5, 0.5);
        await page.keyboard.down('Control');
        await page.mouse.click(p.x, p.y);
        await page.keyboard.up('Control');
        expect(await page.evaluate(() => moves)).toBe(0);
    });

    test('a long press by finger takes no cord off, in browsers that do not say it was a finger', async ({ page }) => {
        await open(page);
        const left = await page.evaluate(() => {
            loadLevel(0);
            tie(0);
            const box = canvas.getBoundingClientRect();
            const at = { clientX: box.x + box.width / 2, clientY: box.y + box.height / 10, bubbles: true };
            canvas.dispatchEvent(new PointerEvent('pointerdown', { ...at, pointerType: 'touch', isPrimary: true, button: 2 }));
            canvas.dispatchEvent(new MouseEvent('contextmenu', at));
            return cords[0];
        });
        expect(left).toBe(1);
    });

    test('plays in browsers without the newest array methods', async ({ page }) => {
        await page.addInitScript(() => { delete Array.prototype.with; delete Array.prototype.toSorted; });
        await open(page);
        expect(await page.evaluate(() => { loadLevel(0); return [tie(0), undo()]; })).toEqual([true, true]);
    });
});

test.describe('keyboard', () => {
    test('a board can be solved with the arrows and Space alone', async ({ page }) => {
        await open(page);
        await page.keyboard.press('Enter');
        // Round the four houses: take hold, tie, let go, walk on.
        for (const way of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) {
            await page.keyboard.press('Space');
            await page.keyboard.press(way);
            if (way === 'ArrowUp') break;
            await page.keyboard.press('Space');
            await page.keyboard.press(way);
        }
        expect(await page.evaluate(() => [state, moves])).toEqual(['solved', 4]);
    });

    test('U takes back, and a held key ties only once', async ({ page }) => {
        await open(page);
        await page.keyboard.press('Enter');
        await page.keyboard.press('Space');
        for (let i = 0; i < 3; i++) await page.keyboard.down('ArrowRight');
        expect(await page.evaluate(() => moves)).toBe(1);
        await page.keyboard.press('u');
        expect(await page.evaluate(() => Math.max(...cords))).toBe(0);
    });

    test('a browser shortcut such as Ctrl+R does not reset the board', async ({ page }) => {
        await open(page);
        await page.evaluate(() => { loadLevel(1); tie(0); });
        await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, bubbles: true })));
        expect(await page.evaluate(() => cords[0])).toBe(1);
    });

    test('Space on a button reached with Tab works the button only', async ({ page }) => {
        await open(page);
        await page.evaluate(() => loadLevel(1));
        await page.locator('#btn-hint').focus();
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [held, hints])).toEqual([-1, 1]);
    });

    test('Space after clicking Reset goes to the board, not the button', async ({ page }) => {
        await open(page);
        await page.evaluate(() => loadLevel(1));
        await page.locator('#btn-reset').click();
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => held)).toBe(0);
    });
});

test.describe('the solved board', () => {
    test('the joined board is seen before the panel covers it', async ({ page }) => {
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
                await page.evaluate(() => { for (let i = 0; i < 5; i++) addScore('Zerubbabel W', 1200, 3599000); });
                await page.locator(panel).click();
                const card = await page.locator('.card').boundingBox();
                expect(card.x).toBeGreaterThanOrEqual(0);
                expect(card.x + card.width).toBeLessThanOrEqual(w);
                expect(card.y).toBeGreaterThanOrEqual(0);
                expect(card.y + card.height).toBeLessThanOrEqual(h);
                await page.locator('#btn-home').click();
            }
            await page.locator('#btn-journey').click();
            for (const id of ['#canvas', '#btn-undo', '#btn-hint', '#btn-reset', '#btn-menu', '#moves', '#message']) {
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

    for (const [w, h] of [[667, 342], [568, 320], [390, 664], [320, 568]]) {
        test(`the longest messages fit at ${w} x ${h}, and the board keeps its size`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            await open(page);
            await page.evaluate(() => { startJourney(); showHint(); });
            const texts = await page.evaluate(() => {
                const all = LEVELS.map((lv) => lv.tip || '');
                hint = { pair: 0, change: 1, house: -1 };
                all.push(hintText());
                hint = { pair: 0, change: 1, house: 0 };
                all.push(`${hintText()} (20 points)`);
                hint = null;
                for (const act of [() => { tie(0); tie(0); tie(3); tie(3); }, () => refuse('Two ways cross here. Drag from one house to another instead.')]) {
                    act();
                    all.push(notice);
                }
                return all;
            });
            const sizes = new Set();
            for (const text of texts) {
                await page.evaluate((t) => { $('message').textContent = t; fitBoard(); }, text);
                sizes.add((await page.locator('#canvas').boundingBox()).width);
                for (const id of ['#canvas', '#message', '#btn-menu']) {
                    const b = await page.locator(id).boundingBox();
                    expect(b.y + b.height, `${id} with “${text}”`).toBeLessThanOrEqual(h);
                }
                const [message, tools] = [await page.locator('#message').boundingBox(), await page.locator('.tools').boundingBox()];
                expect(message.y + message.height).toBeLessThanOrEqual(tools.y);
            }
            expect(sizes.size).toBe(1);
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
        const keys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Enter', 'r', 'n', 'h', 'u', 'Escape'];
        for (let i = 0; i < 4000; i++) {
            const what = pick(['key', 'key', 'solve', 'tie', 'button']);
            if (what === 'key') document.body.dispatchEvent(new KeyboardEvent('keydown', { key: pick(keys), bubbles: true }));
            if (what === 'solve' && state === 'playing') { resetLevel(); answer.forEach((n, p) => { for (let k = 0; k < n; k++) tie(p); }); };
            if (what === 'tie') tie(pick([...board.pairs.keys()]));
            if (what === 'button') pick([...document.querySelectorAll('button')].filter((b) => b.offsetParent && !b.closest('[inert]') && !b.disabled)).click();
            const saved = localStorage.getItem('knittogether-run');
            const scores = loadScores();
            if (saved && !loadRun()) return `step ${i}: unreadable journey ${saved}`;
            if (scores.length > 5 || scores.some((x) => x.score > 1200)) return `step ${i}: bad scores`;
            if (board.pairs.some((_, p) => cords[p] && isCrossed(board, cords, p))) return `step ${i}: cords cross`;
            if ((state === 'title') === $('overlay').hidden) return `step ${i}: ${state} with the wrong panel`;
        }
        return loadScores().length ? '' : 'no journey was ever signed';
    });
    expect(broken).toBe('');
    expect(errors).toEqual([]);
});
