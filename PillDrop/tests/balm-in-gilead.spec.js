const { test, expect } = require('@playwright/test');
const { GAME_URL, begin, board, give, settle, rows } = require('./helpers');

const get = (page, name) => page.evaluate((n) => eval(n), name);

test.beforeEach(async ({ page }) => {
    page.errors = [];
    page.on('pageerror', (e) => page.errors.push(e.message));
    await page.goto(GAME_URL);
});
test.afterEach(async ({ page }) => { expect(page.errors).toEqual([]); });

test.describe('the home screen', () => {
    test('has the title, the verse, a start button and the high scores', async ({ page }) => {
        await expect(page).toHaveTitle('Balm in Gilead');
        await expect(page.locator('#overlay-title')).toHaveText('Balm in Gilead');
        await expect(page.locator('.verse')).toContainText('Jeremiah 8:22');
        await expect(page.locator('#btn-start')).toBeVisible();
        await expect(page.locator('#btn-scores')).toBeVisible();
        expect(await get(page, 'state')).toBe('idle');
    });

    test('Start begins the first place, with hurts to soothe', async ({ page }) => {
        await page.locator('#btn-start').click();
        await expect(page.locator('#overlay')).toBeHidden();
        expect(await get(page, 'state')).toBe('playing');
        await expect(page.locator('#level')).toHaveText('1/12');
        await expect(page.locator('#hurts')).toHaveText(String(await get(page, 'hurtCount()')));
        await expect(page.locator('#lives')).toHaveText('3');
    });

    test('Space begins too', async ({ page }) => {
        await page.keyboard.press('Space');
        expect(await get(page, 'state')).toBe('playing');
    });

    test('a first visit has no place picker', async ({ page }) => {
        await expect(page.locator('#picker')).toBeHidden();
    });

    test('places reached before can be chosen', async ({ page }) => {
        await page.evaluate(() => localStorage.setItem('pilldrop-reached', '3'));
        await page.reload();
        await expect(page.locator('#pick-name')).toContainText('3.');
        await page.locator('#btn-next').click({ force: true }); // marked disabled, but it can be pressed
        await expect(page.locator('#pick-name')).toContainText('3.');
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-name')).toContainText('2.');
        await page.locator('#btn-start').click();
        await expect(page.locator('#level')).toHaveText('2/12');
    });
});

test.describe('menus', () => {
    test('Space starts the place just picked with the mouse', async ({ page }) => {
        await page.evaluate(() => localStorage.setItem('pilldrop-reached', '5'));
        await page.reload();
        await page.locator('#btn-prev').click();
        await page.keyboard.press('Space');
        await expect(page.locator('#level')).toHaveText('4/12');
        expect(await get(page, 'state')).toBe('playing');
    });

    test('picked with the keyboard, the arrow keeps the focus', async ({ page }) => {
        await page.evaluate(() => localStorage.setItem('pilldrop-reached', '5'));
        await page.reload();
        await page.locator('#btn-prev').focus();
        await page.keyboard.press('Enter');
        await page.keyboard.press('Enter');
        await expect(page.locator('#pick-name')).toContainText('3.');
        await expect(page.locator('#btn-prev')).toBeFocused();
    });

    test('a double-click on Start does not turn the first pair', async ({ page }) => {
        await page.locator('#btn-start').dblclick();
        expect(await get(page, 'pair.orient')).toBe(0);
    });

    test('Tab stays off the game behind a menu', async ({ page }) => {
        await begin(page);
        await page.keyboard.press('p');
        const seen = [];
        for (let i = 0; i < 5; i++) {
            await page.keyboard.press('Tab');
            seen.push(await page.evaluate(() => document.activeElement.id));
        }
        expect(seen[0]).toBe('btn-start');
        expect(seen).not.toContain('btn-pause');
        await page.keyboard.press('p');
        await page.locator('#btn-pause').click();
        expect(await get(page, 'state')).toBe('paused');
    });
});

test.describe('moving a pair', () => {
    test('a pair comes in at the top, in the middle', async ({ page }) => {
        await begin(page);
        expect(await page.evaluate(() => pairCells().map(({ r, c }) => [r, c]))).toEqual([[0, 3], [0, 4]]);
    });

    test('the arrow keys move it one column', async ({ page }) => {
        await begin(page);
        await page.keyboard.press('ArrowLeft');
        expect(await get(page, 'pair.c')).toBe(2);
        await page.keyboard.press('d');
        await page.keyboard.press('ArrowRight');
        expect(await get(page, 'pair.c')).toBe(4);
    });

    test('the walls stop it', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { for (let i = 0; i < 12; i++) move(1); });
        expect(await get(page, 'pair.c')).toBe(6);
        await page.evaluate(() => { for (let i = 0; i < 12; i++) move(-1); });
        expect(await get(page, 'pair.c')).toBe(0);
    });

    test('it cannot move into anything', async ({ page }) => {
        await board(page, '.....#..');
        await give(page, 0, 1, { r: 15 });
        await page.evaluate(() => move(1));
        expect(await get(page, 'pair.c')).toBe(3);
    });

    test('a held arrow runs to the wall, at the same pace on any screen', async ({ page }) => {
        const runs = await page.evaluate(() => [60, 144].map((hz) => {
            autoStep = false;
            startGame(1);
            pressDir(-1);
            for (let i = 0; i < hz * 0.24; i++) step(1 / hz);
            releaseKeys();
            return pair.c;
        }));
        expect(runs[0]).toBe(runs[1]);
        expect(runs[0]).toBeLessThan(2);
    });

    test('letting go of an arrow while the other is down keeps moving the other way', async ({ page }) => {
        await begin(page);
        await page.keyboard.down('ArrowLeft');
        await page.keyboard.down('ArrowRight');
        await page.keyboard.up('ArrowLeft');
        await page.evaluate(() => { for (let i = 0; i < 40; i++) step(0.01); });
        expect(await get(page, 'pair.c')).toBeGreaterThan(4);
        await page.keyboard.up('ArrowRight');
    });

    test('Ctrl and Alt shortcuts are left to the browser', async ({ page }) => {
        await begin(page);
        const stopped = await page.evaluate(() => ['ctrlKey', 'altKey', 'metaKey'].flatMap((mod) => ['d', 's', 'p'].map((key) => {
            const e = new KeyboardEvent('keydown', { key, [mod]: true, bubbles: true, cancelable: true });
            document.body.dispatchEvent(e);
            return e.defaultPrevented;
        })));
        expect(stopped).not.toContain(true);
        expect(await get(page, 'pair.c')).toBe(3);
        expect(await get(page, 'state')).toBe('playing');
    });
});

test.describe('turning a pair', () => {
    const colorsAt = (page) => page.evaluate(() => pairCells().map(({ r, c, color }) => [r, c, color]));

    test('clockwise, the left half goes to the top', async ({ page }) => {
        await begin(page);
        await give(page, 0, 1, { r: 5 });
        await page.keyboard.press('ArrowUp');
        expect(await colorsAt(page)).toEqual([[4, 3, 0], [5, 3, 1]]);
    });

    test('Z turns it the other way', async ({ page }) => {
        await begin(page);
        await give(page, 0, 1, { r: 5 });
        await page.keyboard.press('z');
        expect(await colorsAt(page)).toEqual([[5, 3, 0], [4, 3, 1]]);
    });

    test('four turns bring it back, even on the top row', async ({ page }) => {
        await begin(page);
        await give(page, 0, 1);
        const seen = await page.evaluate(() => [1, 2, 3, 4].map(() => { rotate(1); return pair.orient; }));
        expect(seen).toEqual([1, 2, 3, 0]);
        expect(await get(page, 'pair.c')).toBe(3);
    });

    test('against the right wall it steps in to turn', async ({ page }) => {
        await begin(page);
        await give(page, 0, 1, { r: 5, c: 7, orient: 1 });
        await page.evaluate(() => rotate(1));
        expect(await get(page, 'pair.c')).toBe(6);
        expect(await get(page, 'pair.orient')).toBe(2);
    });

    test('with something overhead it steps to the right to stand up', async ({ page }) => {
        await begin(page);
        await give(page, 0, 1, { r: 5 });
        await page.evaluate(() => { grid[4][3] = { kind: 'stone' }; rotate(1); });
        expect(await page.evaluate(() => [pair.c, pair.orient])).toEqual([4, 1]);
    });

    test('in a slot one column wide it turns end over end', async ({ page }) => {
        await board(page, '###.####', '###.####', '###.####');
        await give(page, 0, 1, { r: 15, c: 3, orient: 1 });
        await page.evaluate(() => rotate(1));
        expect(await colorsAt(page)).toEqual([[15, 3, 0], [14, 3, 1]]);
    });
});

test.describe('landing', () => {
    test('it falls by itself, at the same pace at 30 and at 144 frames a second', async ({ page }) => {
        const fell = await page.evaluate(() => [30, 144].map((hz) => {
            autoStep = false;
            startGame(1);
            for (let i = 0; i < hz * 3; i++) step(1 / hz);
            return pair.r;
        }));
        expect(fell[0]).toBeGreaterThan(1);
        expect(Math.abs(fell[0] - fell[1])).toBeLessThanOrEqual(1);
    });

    test('Down lowers it a row', async ({ page }) => {
        await begin(page);
        await page.keyboard.press('ArrowDown');
        expect(await get(page, 'pair.r')).toBe(1);
    });

    test('Space drops it to the floor, and the pair shown as next comes in', async ({ page }) => {
        await board(page, '......#B');
        const next = await get(page, 'nextColors.slice()');
        await give(page, 0, 1);
        await page.keyboard.press('Space');
        await settle(page);
        expect(await rows(page, 1)).toEqual(['...rb.#B']);
        expect(await get(page, 'pair.colors.slice()')).toEqual(next);
    });

    test('a shadow shows where it will land', async ({ page }) => {
        await board(page, '...B....');
        await give(page, 0, 1);
        const at = await page.evaluate(() => landingCells().map(({ r, c }) => [r, c]));
        expect(at).toEqual([[14, 3], [14, 4]]);
    });

    test('a held Space drops only one pair', async ({ page }) => {
        await board(page, 'B.......');
        await page.keyboard.down('Space');
        await settle(page);
        for (let i = 0; i < 5; i++) await page.keyboard.down('Space'); // auto-repeat
        await page.keyboard.up('Space');
        expect(await get(page, "grid.flat().filter((x) => x && x.kind === 'balm').length")).toBe(2);
        expect(await get(page, 'pair.r')).toBe(0);
    });

    test('a held Down lets go when the pair lands', async ({ page }) => {
        await board(page, 'B.......');
        await give(page, 0, 1, { r: 15 });
        await page.keyboard.down('ArrowDown');
        await settle(page);
        await page.evaluate(() => { for (let i = 0; i < 20; i++) step(0.01); });
        expect(await get(page, 'pair.r')).toBe(0);
        await page.keyboard.up('ArrowDown');
    });
});

test.describe('soothing', () => {
    test('four in a row clear; three do not', async ({ page }) => {
        await board(page, 'rrr....B');
        await page.evaluate(() => { pair = null; resolve(); });
        await settle(page);
        expect(await rows(page, 1)).toEqual(['rrr....B']);
        await give(page, 0, 0, { r: 1, orient: 1 });
        await page.evaluate(() => hardDrop());
        await settle(page);
        expect(await rows(page, 1)).toEqual(['...r...B']);
    });

    test('four in a column clear', async ({ page }) => {
        await board(page, 'B.......', 'B.......', 'R.....Y.');
        await give(page, 1, 1, { c: 0, orient: 1, r: 1 });
        await page.evaluate(() => hardDrop());
        await settle(page);
        expect(await rows(page, 5)).toEqual(['........', '........', '........', '........', 'R.....Y.']);
    });

    test('balm gives 10 and a hurt 100', async ({ page }) => {
        await board(page, 'RR....B.');
        await give(page, 0, 0, { c: 2 });
        await page.evaluate(() => hardDrop());
        await settle(page);
        expect(await get(page, 'score')).toBe(220);
        await expect(page.locator('#hurts')).toHaveText('1');
    });

    test('halves of a pair fall together', async ({ page }) => {
        // Yellow lies across the red column and the empty one beside it.
        await board(page, 'R.......', 'R......B');
        await give(page, 0, 0, { c: 0, orient: 1, r: 1 });
        await page.evaluate(() => {
            grid[11][0] = { kind: 'balm', color: 2, pair: 900 };
            grid[11][1] = { kind: 'balm', color: 1, pair: 900 };
            grid[15][1] = { kind: 'stone' };
            pair.r = 13;
            hardDrop();
        });
        await settle(page);
        expect(await rows(page, 2)).toEqual(['yb......', '.#.....B']);
    });

    test('a half left alone falls alone', async ({ page }) => {
        await board(page, '.R......', '.R......', '.R.....B');
        await give(page, 2, 0, { c: 0 });
        await page.evaluate(() => hardDrop());
        await settle(page);
        expect(await rows(page, 1)).toEqual(['y......B']);
    });

    test('balm that falls into another four is a chain, and hurts count double', async ({ page }) => {
        // Clearing the reds drops the blue pair onto the blue hurts.
        await board(page, '.......Y', 'RR......', 'BB......');
        await page.evaluate(() => {
            grid[14][0] = grid[14][1] = null;
            grid[14][2] = { kind: 'hurt', color: 0 };
            grid[14][3] = { kind: 'hurt', color: 0 };
            grid[13][2] = { kind: 'balm', color: 1, pair: 900 };
            grid[13][3] = { kind: 'balm', color: 1, pair: 900 };
            grid[15][4] = { kind: 'stone' };
            grid[15][5] = { kind: 'stone' };
        });
        await give(page, 0, 0, { c: 4 });
        await page.evaluate(() => hardDrop());
        await settle(page);
        // 2 balm + 2 hurts, then 2 balm + 2 hurts at chain two.
        expect(await get(page, 'score')).toBe(220 + 20 + 400);
        expect(await rows(page, 2)).toEqual(['........', '....##..']);
    });

    test('a deep hurt needs soothing twice', async ({ page }) => {
        await board(page, '1.......', 'B.....Y.');
        for (const left of ['R', '.']) {
            await page.evaluate(() => {
                for (const r of [11, 12, 13]) grid[r][0] = { kind: 'balm', color: 0, pair: 900 + r };
                pair = null;
                resolve();
            });
            await settle(page);
            expect((await rows(page, 2))[0][0]).toBe(left);
        }
    });

    test('stone never clears and never falls', async ({ page }) => {
        await board(page, '####...B');
        await page.evaluate(() => { grid[10][5] = { kind: 'stone' }; resolve(); });
        await settle(page);
        expect(await rows(page, 1)).toEqual(['####...B']);
        expect(await get(page, 'grid[10][5].kind')).toBe('stone');
    });
});

test.describe('a run', () => {
    const clearPlace = async (page) => {
        await page.evaluate(() => {
            loadBoard(['RR......']);
            pair = { r: 15, c: 2, orient: 0, colors: [0, 0] };
            hardDrop();
        });
        await settle(page);
    };

    test('soothing the last hurt clears the place, for 1000', async ({ page }) => {
        await begin(page);
        await clearPlace(page);
        expect(await get(page, 'state')).toBe('cleared');
        expect(await get(page, 'score')).toBe(1220);
        await expect(page.locator('#overlay-sub')).toContainText('Luke 10');
        await page.waitForTimeout(550);
        await page.keyboard.press('Space');
        await expect(page.locator('#level')).toHaveText('2/12');
        expect(await get(page, 'score')).toBe(1220);
        expect(await get(page, "localStorage.getItem('pilldrop-reached')")).toBe('2');
    });

    test('a key pressed in the heat of play does not skip the result', async ({ page }) => {
        await begin(page);
        await clearPlace(page);
        await page.keyboard.press('Space');
        expect(await get(page, 'state')).toBe('cleared');
    });

    test('balm to the top costs a life, and the place starts again', async ({ page }) => {
        await begin(page, 2);
        await page.evaluate(() => { score = 500; grid[0][3] = { kind: 'stone' }; spawn(); });
        expect(await get(page, 'state')).toBe('lost');
        await expect(page.locator('#lives')).toHaveText('2');
        await page.waitForTimeout(550);
        await page.locator('#btn-start').click();
        expect(await get(page, 'state')).toBe('playing');
        await expect(page.locator('#level')).toHaveText('2/12');
        expect(await get(page, 'score')).toBe(500);
        expect(await get(page, 'grid[0][3]')).toBeNull();
    });

    test('the third time ends the run', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { lives = 1; grid[0][3] = { kind: 'stone' }; spawn(); });
        expect(await get(page, 'state')).toBe('over');
    });

    test('the twelfth place wins, with 1000 for each life left', async ({ page }) => {
        await begin(page, 12);
        await clearPlace(page);
        expect(await get(page, 'state')).toBe('won');
        expect(await get(page, 'score')).toBe(220 + 1000 + 3000);
    });

    test('P pauses and resumes; nothing moves meanwhile', async ({ page }) => {
        await begin(page);
        await page.keyboard.press('p');
        await expect(page.locator('#overlay-title')).toHaveText('Paused');
        await page.evaluate(() => { for (let i = 0; i < 100; i++) step(0.05); move(1); rotate(1); hardDrop(); });
        expect(await page.evaluate(() => [pair.r, pair.c, pair.orient])).toEqual([0, 3, 0]);
        await page.keyboard.press('p');
        expect(await get(page, 'state')).toBe('playing');
    });

    test('the pause button works, and Space afterwards still drops the balm', async ({ page }) => {
        await begin(page);
        await page.locator('#btn-pause').click();
        expect(await get(page, 'state')).toBe('paused');
        await page.locator('#btn-start').click();
        expect(await get(page, 'state')).toBe('playing');
        await page.keyboard.press('Space');
        expect(await get(page, "grid.flat().filter((x) => x && x.kind === 'balm').length")).toBe(2);
        expect(await get(page, 'state')).toBe('playing');
    });

    test('leaving the window pauses', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await get(page, 'state')).toBe('paused');
    });
});

test.describe('the mouse', () => {
    test('a click on the board turns the pair and a drag moves it', async ({ page }) => {
        await begin(page);
        await page.waitForTimeout(350); // a click just after a menu closes is not for the board
        const box = await page.locator('#canvas').boundingBox();
        const cell = box.width / 8;
        const x = box.x + box.width / 2;
        const y = box.y + box.height / 2;
        await page.mouse.click(x, y);
        expect(await get(page, 'pair.orient')).toBe(1);
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x - cell * 2.1, y, { steps: 10 });
        await page.mouse.up();
        expect(await page.evaluate(() => [pair.c, pair.orient])).toEqual([1, 1]);
    });
});

test.describe('high scores', () => {
    const SCORES = 'pilldrop-scores';
    const five = [900, 800, 700, 600, 500].map((score, i) => ({ name: `P${i}`, score, place: 1 }));
    const save = (page, list) => page.evaluate(([k, v]) => localStorage.setItem(k, v), [SCORES, JSON.stringify(list)]);
    const saved = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), SCORES);
    const end = async (page, points) => {
        await begin(page);
        await page.evaluate((n) => { score = n; lives = 1; loseLife(); }, points);
        await page.waitForTimeout(550);
    };

    test('are open from the home screen, empty or not', async ({ page }) => {
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-title')).toHaveText('High Scores');
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await save(page, five);
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        await expect(page.locator('#scores tbody tr').first()).toContainText('P0');
        await page.locator('#btn-home').click();
        await expect(page.locator('#btn-start')).toHaveText('Start');
    });

    test('a top five score is signed with a name and kept', async ({ page }) => {
        await save(page, five);
        await end(page, 750);
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Luke P');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toContainText('Luke P');
        expect((await saved(page)).map((s) => s.name)).toEqual(['P0', 'P1', 'Luke P', 'P2', 'P3']);
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores')).toContainText('Luke P');
    });

    test('a lower score is not asked for a name', async ({ page }) => {
        await save(page, five);
        await end(page, 500);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores')).toBeVisible();
        expect(await saved(page)).toHaveLength(5);
    });

    test('a score of nothing is not a high score', async ({ page }) => {
        await end(page, 0);
        await expect(page.locator('#name-form')).toBeHidden();
    });

    test('a score nobody signed is still kept', async ({ page }) => {
        await end(page, 640);
        await page.locator('#btn-start').click();
        expect(await saved(page)).toEqual([{ name: 'Traveller', score: 640, place: 1 }]);
    });

    test('a run left for the menu is kept too', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { score = 300; });
        await page.keyboard.press('p');
        await page.locator('#btn-home').click();
        expect(await saved(page)).toHaveLength(1);
        expect(await get(page, 'state')).toBe('idle');
    });

    test('Enter held on the name shows the table and starts nothing', async ({ page }) => {
        await end(page, 640);
        await page.keyboard.type('Ruth');
        for (let i = 0; i < 4; i++) await page.keyboard.down('Enter'); // auto-repeat
        await page.keyboard.up('Enter');
        expect(await get(page, 'state')).toBe('over');
        await expect(page.locator('#scores .mine')).toContainText('Ruth');
    });

    test('keys still held from play do not get into the name', async ({ page }) => {
        await begin(page);
        await page.keyboard.down('d');
        await page.evaluate(() => { score = 640; lives = 1; loseLife(); });
        await page.keyboard.down('d');
        await page.waitForTimeout(550);
        await page.keyboard.down('d');
        await expect(page.locator('#name-input')).toHaveValue('');
        await page.keyboard.up('d');
        await page.keyboard.type('dd');
        await expect(page.locator('#name-input')).toHaveValue('dd');
    });

    test('a name typed but not saved is used, and offered next time', async ({ page }) => {
        await end(page, 640);
        await page.keyboard.type('Ruth');
        await page.locator('#btn-start').click();
        expect((await saved(page))[0].name).toBe('Ruth');
        await end(page, 700);
        await expect(page.locator('#name-input')).toHaveValue('Ruth');
    });

    test('closing the page with a score unsigned keeps it', async ({ page }) => {
        await end(page, 640);
        await page.reload();
        expect(await saved(page)).toHaveLength(1);
    });

    test('the best score is saved when a run ends', async ({ page }) => {
        await end(page, 640);
        expect(await get(page, "localStorage.getItem('pilldrop.best')")).toBe('640');
    });

    test('another tab that got further is not undone', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { // as another tab would
            localStorage.setItem('pilldrop-reached', '7');
            localStorage.setItem('pilldrop.best', '9000');
            score = 2000;
            winPlace();
        });
        expect(await page.evaluate(() => [localStorage.getItem('pilldrop-reached'), localStorage.getItem('pilldrop.best')]))
            .toEqual(['7', '9000']);
        await expect(page.locator('#best')).toHaveText('9000');
        await page.waitForTimeout(550);
        await page.locator('#btn-home').click();
        await expect(page.locator('#pick-name')).toContainText('2.'); // the next place is offered
    });

    test('a name is text, never markup', async ({ page }) => {
        await end(page, 640);
        await page.locator('#name-input').fill('<b>Hi</b>');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine td').nth(1)).toHaveText('<b>Hi</b>');
    });

    test('damaged saves are ignored', async ({ page }) => {
        await page.evaluate(() => {
            localStorage.setItem('pilldrop-scores', '[{"name":5},null,{"name":"Ok","score":70,"place":2},{"name":"No","score":-4,"place":1}]');
            localStorage.setItem('pilldrop-reached', 'x');
            localStorage.setItem('pilldrop.best', 'NaN');
        });
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
        await page.evaluate(() => localStorage.setItem('pilldrop-scores', '{oops'));
        await page.reload();
        await expect(page.locator('#overlay-title')).toHaveText('Balm in Gilead');
    });

    test('the best score from Pill Drop still counts', async ({ page }) => {
        await page.evaluate(() => localStorage.setItem('pilldrop.best', '4321'));
        await page.reload();
        await expect(page.locator('#best')).toHaveText('4321');
    });

    test('the game plays with storage blocked', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await page.reload();
        await end(page, 640);
        await page.locator('#name-input').fill('Ruth');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores')).toContainText('Ruth');
    });
});

test.describe('any window', () => {
    for (const [width, height] of [[1920, 1080], [1280, 720], [1024, 600], [600, 900], [360, 640], [360, 280], [420, 240]]) {
        test(`fits ${width}×${height} without scrolling`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await begin(page);
            await expect.poll(async () => {
                const b = await page.locator('#canvas').boundingBox();
                return b.x >= 0 && b.y >= 0 && b.x + b.width <= width && b.y + b.height <= height;
            }).toBe(true);
            const box = await page.locator('#canvas').boundingBox();
            expect(box.height / box.width).toBeCloseTo(2, 1);
            if (height > 300) expect(box.height).toBeGreaterThan(height * 0.72);
            for (const id of ['#score', '#hurts', '#lives', '#next', '#btn-pause', '#tip', '.help']) {
                const b = await page.locator(id).boundingBox();
                if (!b) { // only help may give way
                    expect(['#tip', '.help']).toContain(id);
                    continue;
                }
                expect(b.x >= 0 && b.x + b.width <= width && b.y + b.height <= height, id).toBe(true);
                expect(b.x + b.width <= box.x || b.x >= box.x + box.width
                    || b.y + b.height <= box.y || b.y >= box.y + box.height, `${id} is clear of the board`).toBe(true);
            }
            expect(await page.evaluate(() => [
                document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth,
            ].every((n) => n <= 0))).toBe(true);
        });
    }
});
