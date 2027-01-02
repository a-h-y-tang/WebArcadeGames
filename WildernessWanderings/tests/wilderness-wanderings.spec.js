const { test, expect } = require('@playwright/test');
const { GAME_URL, SETTLE, open, start, solve, finish, build, at } = require('./helpers');

const read = (page, fn) => page.evaluate(fn);
const step = (page, seconds) => page.evaluate((s) => { for (let t = 0; t < s - 1e-9; t += 0.05) step(0.05); }, seconds);
const scoresOf = (list) => JSON.stringify(list.map(([name, score, camp = 1]) => ({ name, score, camp })));

// A passage with a bend in it, then a fork: left to a dead end, or down to the camp.
const BEND = [
    '#########',
    '#S      #',
    '####### #',
    '#       #',
    '# ##### #',
    '# #    E#',
    '#########',
];

test.describe('menu', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('shows the title, the goal and a Start button', async ({ page }) => {
        await expect(page).toHaveTitle('Wilderness Wanderings');
        await expect(page.locator('#overlay')).toHaveClass(/visible/);
        await expect(page.locator('#overlay-title')).toHaveText('Wilderness Wanderings');
        await expect(page.locator('#overlay-goal')).toContainText('camp');
        await expect(page.locator('#btn-start')).toHaveText('Start Game');
        expect(await read(page, () => state)).toBe('idle');
    });

    test('Start, Space and Enter each begin at the first camp', async ({ page }) => {
        for (const go of [() => page.locator('#btn-start').click(), () => page.keyboard.press('Space'), () => page.keyboard.press('Enter')]) {
            await go();
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
            expect(await read(page, () => [state, level, score, tries])).toEqual(['playing', 1, 0, 3]);
            await read(page, () => goHome());
        }
    });

    test('high scores open from the menu, empty at first, and go back', async ({ page }) => {
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-title')).toHaveText('High Scores');
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await expect(page.locator('#scores')).toBeHidden();
        await page.locator('#btn-home').click();
        await expect(page.locator('#btn-start')).toHaveText('Start Game');
    });

    test('there is no camp to choose until a second is reached', async ({ page }) => {
        await expect(page.locator('#picker')).toBeHidden();
    });
});

test.describe('choosing a camp', () => {
    test('any camp reached can be started, with buttons or arrows', async ({ page }) => {
        await open(page, { 'wilderness-reached': '4' });
        await expect(page.locator('#pick-name')).toHaveText('4. Marah');
        await expect(page.locator('#btn-next')).toHaveAttribute('aria-disabled', 'true');
        await page.locator('#btn-next').click({ force: true });
        await expect(page.locator('#pick-name')).toHaveText('4. Marah');
        await page.keyboard.press('ArrowLeft');
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-name')).toHaveText('2. Etham');
        await page.keyboard.press('Space');
        expect(await read(page, () => [state, level])).toEqual(['playing', 2]);
    });

    test('mazes solved in the first version of the game open that many camps', async ({ page }) => {
        await open(page, { 'maze-best': '3' });
        await expect(page.locator('#pick-name')).toHaveText('4. Marah');
        await expect(page.locator('#best')).toHaveText('0');
    });

    for (const bad of ['99', '-2', 'x', '2.5', '']) {
        test(`a damaged save of the furthest camp (${JSON.stringify(bad)}) means the first`, async ({ page }) => {
            await open(page, { 'wilderness-reached': bad });
            expect(await read(page, () => reached)).toBe(1);
        });
    }
});

test.describe('walking', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); await build(page, BEND); });

    test('a press is one cell, by arrows or WASD, and walls stop it', async ({ page }) => {
        await page.keyboard.press('ArrowRight');
        expect(await at(page)).toEqual([1, 0]);
        await page.keyboard.press('d');
        expect(await at(page)).toEqual([2, 0]);
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('w');
        expect(await at(page)).toEqual([2, 0]);
        await page.keyboard.press('A'); // Caps Lock
        expect(await at(page)).toEqual([1, 0]);
    });

    test('a key held walks on after a moment, and stops when let go', async ({ page }) => {
        await page.keyboard.down('ArrowRight');
        await step(page, 0.1);
        expect(await at(page)).toEqual([1, 0]);
        await step(page, 1);
        expect(await at(page)).toEqual([3, 0]);
        await page.keyboard.up('ArrowRight');
        await page.keyboard.down('ArrowLeft');
        await page.keyboard.up('ArrowLeft');
        await step(page, 1);
        expect(await at(page)).toEqual([2, 0]);
    });

    test('a turn can be held before the corner', async ({ page }) => {
        await page.keyboard.down('ArrowRight');
        await page.keyboard.down('ArrowDown');
        await step(page, 1.5);
        expect(await at(page)).toEqual([3, 2]);
        expect(await read(page, () => state)).toBe('arrived');
    });

    test('the keyboard repeating a held key does not add steps', async ({ page }) => {
        for (let i = 0; i < 4; i++) await page.keyboard.down('ArrowRight');
        expect(await at(page)).toEqual([1, 0]);
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        await page.keyboard.press('Control+d');
        expect(await at(page)).toEqual([0, 0]);
    });

    test('a run follows the bends and stops at a fork', async ({ page }) => {
        await read(page, () => run('ArrowRight'));
        await step(page, 2);
        expect(await at(page)).toEqual([3, 1]); // the camp is down, the other way is left
    });

    test('a way asked for on the run is taken when it opens', async ({ page }) => {
        await read(page, () => { run('ArrowRight'); run('ArrowLeft'); });
        await step(page, 0.3);
        expect(await at(page)).toEqual([0, 0]); // back again: that way was open at once
        await build(page, [
            '###########',
            '#S        #',
            '##### #####',
            '#    E    #',
            '###########',
        ]);
        await read(page, () => { run('ArrowRight'); run('ArrowDown'); });
        await step(page, 1);
        expect(await read(page, () => state)).toBe('arrived');
    });

    test('a run stops at a dead end, and at a key press', async ({ page }) => {
        await read(page, () => { player = { x: 3, y: 1 }; run('ArrowLeft'); });
        await step(page, 2);
        expect(await at(page)).toEqual([0, 2]);
        await read(page, () => { player = { x: 0, y: 0 }; run('ArrowRight'); });
        await page.keyboard.press('ArrowLeft');
        await step(page, 1);
        expect(await at(page)).toEqual([0, 0]);
    });

    test('dragging on the maze runs that way', async ({ page }) => {
        const box = await page.locator('#canvas').boundingBox();
        const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + 60, y, { steps: 4 });
        await page.mouse.up();
        await step(page, 2);
        expect(await at(page)).toEqual([3, 1]);
    });
});

test('one long drag goes on past a fork', async ({ page }) => {
    await open(page);
    await start(page);
    await build(page, [
        '###########',
        '#S        #',
        '##### #####',
        '#    E    #',
        '###########',
    ]);
    const box = await page.locator('#canvas').boundingBox();
    await page.mouse.move(box.x + 50, box.y + 50);
    await page.mouse.down();
    await page.mouse.move(box.x + 80, box.y + 50);
    await step(page, 1);
    expect(await at(page)).toEqual([2, 0]);
    await page.mouse.move(box.x + 110, box.y + 50);
    await step(page, 1);
    expect(await at(page)).toEqual([4, 0]);
});

test.describe('on the way', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); await build(page, BEND); });

    test('bread is worth 20, once, and all of it 50 more', async ({ page }) => {
        await read(page, () => { things = [{ kind: 'bread', x: 1, y: 0 }, { kind: 'bread', x: 2, y: 0 }]; });
        await read(page, () => { movePlayer('ArrowRight'); movePlayer('ArrowLeft'); movePlayer('ArrowRight'); });
        await expect(page.locator('#score')).toHaveText('20');
        await expect(page.locator('#bread')).toHaveText('1/2');
        await read(page, () => movePlayer('ArrowRight'));
        await expect(page.locator('#score')).toHaveText('90');
    });

    test('a well gives ten seconds, once', async ({ page }) => {
        await read(page, () => { things = [{ kind: 'well', x: 1, y: 0 }]; });
        await read(page, () => { movePlayer('ArrowRight'); movePlayer('ArrowLeft'); movePlayer('ArrowRight'); });
        expect(await read(page, () => timeLeft)).toBe(70);
        await expect(page.locator('#caption')).toContainText('10 seconds');
    });

    test('the camp stays shut until the standards are found', async ({ page }) => {
        await read(page, () => { things = [{ kind: 'standard', name: 'Judah', x: 0, y: 2 }]; player = { x: 3, y: 1 }; movePlayer('ArrowDown'); });
        expect(await read(page, () => state)).toBe('playing');
        await expect(page.locator('#caption')).toContainText('1 flag');
        expect(await read(page, () => solvePath().length)).toBe(10); // there and back
        await solve(page);
        expect(await read(page, () => state)).toBe('arrived');
    });

    test('waiting for the pillar costs five seconds and marks the way', async ({ page }) => {
        await page.keyboard.press('h');
        const r = await read(page, () => ({ timeLeft, trail, route: solvePath().length }));
        expect(r.timeLeft).toBe(55);
        expect(r.trail).toHaveLength(r.route);
        expect(r.trail[0]).toEqual({ x: 1, y: 0 });
        expect(r.trail.at(-1)).toEqual({ x: 3, y: 2 });
        await page.keyboard.press('ArrowRight');
        expect(await read(page, () => trail[0])).toEqual({ x: 2, y: 0 });
        await page.keyboard.press('h'); // still marked, so nothing more to pay for
        expect(await read(page, () => timeLeft)).toBe(55);
    });

    test('the marks go when the way is left', async ({ page }) => {
        await read(page, () => { player = { x: 3, y: 1 }; askPillar(); movePlayer('ArrowLeft'); });
        expect(await read(page, () => trail)).toEqual([]);
    });

    test('the pillar is not asked when there is no time to wait', async ({ page }) => {
        await read(page, () => { timeLeft = 5; askPillar(); });
        expect(await read(page, () => [timeLeft, trail.length])).toEqual([5, 0]);
        await expect(page.locator('#caption')).toContainText('no time');
    });

    test('at night, ground is seen as it is walked, and stays seen', async ({ page }) => {
        await start(page, 3);
        const r = await read(page, () => {
            const before = seen.size;
            const first = [...seen];
            const far = seen.has(cellId(exit.x, exit.y));
            for (const way of solvePath().slice(0, 6)) movePlayer(way);
            return { before, far, grew: seen.size > before, kept: first.every((c) => seen.has(c)) };
        });
        expect(r.before).toBeGreaterThan(0);
        expect(r).toMatchObject({ far: false, grew: true, kept: true });
    });
});

test.describe('camps and tries', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); });

    test('a camp pays 100, and 2 for each second left', async ({ page }) => {
        await build(page, BEND);
        await read(page, () => { timeLeft = 30.6; });
        await solve(page);
        expect(await read(page, () => [state, score])).toEqual(['arrived', 160]);
        await expect(page.locator('#overlay-title')).toContainText('Succoth');
        await expect(page.locator('#overlay-sub')).toContainText('Exodus 12:37');
        await expect(page.locator('#overlay-goal')).toContainText('60');
    });

    test('goes on to the next camp, which stays open', async ({ page }) => {
        await solve(page);
        await page.keyboard.press('Space'); // too soon: left over from play
        expect(await read(page, () => state)).toBe('arrived');
        await page.waitForTimeout(SETTLE);
        await page.keyboard.press('Space');
        expect(await read(page, () => [state, level])).toEqual(['playing', 2]);
        expect(await read(page, () => localStorage.getItem('wilderness-reached'))).toBe('2');
    });

    test('time up costs a try and starts the same maze again', async ({ page }) => {
        const before = await read(page, () => JSON.stringify([maze, things]));
        await read(page, () => { for (const way of solvePath().slice(0, 5)) movePlayer(way); score = 40; timeLeft = 0.01; step(0.05); });
        expect(await read(page, () => [state, tries])).toEqual(['lost', 2]);
        await page.waitForTimeout(SETTLE);
        await page.locator('#btn-start').click();
        expect(await read(page, () => [state, score, player.x, player.y, timeLeft === timeLimit])).toEqual(['playing', 0, 0, 0, true]);
        expect(await read(page, () => JSON.stringify([maze, things]))).toBe(before);
    });

    test('the third try lost ends the game; Try Again starts at that camp', async ({ page }) => {
        await start(page, 1);
        await solve(page);
        await read(page, () => { nextStage(); score = 0; tries = 1; timeLeft = 0; step(0.05); });
        expect(await read(page, () => state)).toBe('over');
        await expect(page.locator('#overlay-title')).toHaveText('Game Over');
        await page.waitForTimeout(SETTLE);
        await page.locator('#btn-start').click();
        expect(await read(page, () => [state, level, tries, score])).toEqual(['playing', 2, 3, 0]);
    });

    test('the twelfth camp ends the journey', async ({ page }) => {
        await start(page, 12);
        await solve(page);
        expect(await read(page, () => [state, won])).toEqual(['over', true]);
        await expect(page.locator('#overlay-title')).toContainText('Jordan');
    });

    test('a key held when time runs out does not go past the result', async ({ page }) => {
        await page.keyboard.down('ArrowRight');
        await read(page, () => { tries = 1; timeLeft = 0.01; step(0.05); });
        await page.keyboard.down('ArrowRight');
        await page.waitForTimeout(SETTLE);
        await page.keyboard.down('ArrowRight');
        expect(await read(page, () => state)).toBe('over');
    });
});

test.describe('pause', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); });

    test('P stops the clock and goes on again', async ({ page }) => {
        await page.keyboard.press('p');
        const t = await read(page, () => timeLeft);
        await step(page, 1);
        expect(await read(page, () => [state, timeLeft])).toEqual(['paused', t]);
        await expect(page.locator('#overlay-title')).toHaveText('Paused');
        await page.keyboard.press('p');
        await step(page, 1);
        expect(await read(page, () => timeLeft)).toBeCloseTo(t - 1, 5);
    });

    test('the maze cannot be studied while the clock is stopped', async ({ page }) => {
        const covered = () => read(page, () => !/rgba/.test(getComputedStyle(overlay).backgroundColor));
        await page.keyboard.press('p');
        expect(await covered()).toBe(true);
        await page.locator('#btn-home').click();
        expect(await covered()).toBe(false);
    });

    test('leaving the window pauses, and lets go of the keys', async ({ page }) => {
        await page.keyboard.down('ArrowRight');
        await read(page, () => window.dispatchEvent(new Event('blur')));
        expect(await read(page, () => [state, held.length])).toEqual(['paused', 0]);
    });

    test('leaving with a top five score asks for the name first', async ({ page }) => {
        await read(page, () => { score = 70; pauseGame(); });
        await page.locator('#btn-home').click();
        await expect(page.locator('#name-form')).toBeVisible();
        await page.locator('#name-input').fill('Miriam');
        await page.waitForTimeout(SETTLE);
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tbody tr')).toContainText(['Miriam']);
    });

    test('leaving from a camp ends the game there, and the next camp is ahead', async ({ page }) => {
        await solve(page);
        await page.waitForTimeout(SETTLE);
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-sub')).toContainText('ended at Succoth');
        await page.waitForTimeout(SETTLE);
        await page.locator('#btn-home').click();
        await expect(page.locator('#pick-name')).toHaveText('2. Etham');
    });

    test('leaving with nothing goes straight to the menu', async ({ page }) => {
        await page.keyboard.press('p');
        await page.locator('#btn-home').click();
        await expect(page.locator('#btn-start')).toHaveText('Start Game');
        expect(await read(page, () => state)).toBe('idle');
    });
});

test.describe('top five', () => {
    test('a score is signed, kept after a reload, and shown from the menu', async ({ page }) => {
        await open(page);
        await start(page);
        await finish(page, 340);
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Caleb');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toContainText('Caleb');
        await page.reload();
        await expect(page.locator('#best')).toHaveText('340');
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveText(['1Caleb3401']);
    });

    test('the list holds five, best first, and the older of equals stays ahead', async ({ page }) => {
        await open(page, { 'wilderness-scores': scoresOf([['A', 500], ['B', 400], ['C', 300], ['D', 200], ['E', 100]]) });
        await start(page);
        await finish(page, 300);
        await page.locator('#name-input').fill('New');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tbody tr td:nth-child(2)')).toHaveText(['A', 'B', 'C', 'New', 'D']);
    });

    test('a score outside the five, or nothing, is not asked for a name', async ({ page }) => {
        await open(page, { 'wilderness-scores': scoresOf([['A', 500], ['B', 400], ['C', 300], ['D', 200], ['E', 100]]) });
        await start(page);
        await finish(page, 100);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
    });

    test('a score left unsigned is kept under the last name', async ({ page }) => {
        await open(page, { 'wilderness-name': 'Joshua' });
        await start(page);
        await finish(page, 90);
        await expect(page.locator('#name-input')).toHaveValue('Joshua');
        await page.locator('#btn-start').click();
        expect(await read(page, () => loadScores())).toEqual([{ name: 'Joshua', score: 90, camp: 1 }]);
    });

    test('closing the page keeps the score, once', async ({ page }) => {
        await open(page);
        await start(page);
        await read(page, () => { score = 120; });
        await page.reload();
        expect(await read(page, () => loadScores())).toEqual([{ name: 'Friend', score: 120, camp: 1 }]);
    });

    test('names are shown as text, and cut to twelve letters', async ({ page }) => {
        await open(page, { 'wilderness-scores': scoresOf([['<img src=x onerror=alert(1)>', 50]]) });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody td').nth(1)).toHaveText('<img src=x o');
        await expect(page.locator('#scores img')).toHaveCount(0);
    });

    for (const bad of ['{', '{}', 'null', '[1,null,{"name":"A","score":"9","camp":1},{"name":"B","score":5,"camp":40}]']) {
        test(`a damaged list is taken as empty: ${bad.slice(0, 12)}`, async ({ page }) => {
            await open(page, { 'wilderness-scores': bad });
            expect(await read(page, () => loadScores())).toEqual([]);
        });
    }

    test('without storage the game still plays, and keeps scores while it is open', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('refused'); } });
        });
        await page.goto(GAME_URL);
        await read(page, () => { autoStep = false; startGame(1); score = 60; endGame(); signScore('Aaron'); });
        expect(await read(page, () => loadScores()[0].name)).toBe('Aaron');
        expect(errors).toEqual([]);
    });
});

test.describe('fitting the window', () => {
    for (const [width, height] of [[1280, 720], [1920, 1080], [820, 600], [600, 900], [360, 560]]) {
        test(`the whole game shows at ${width}×${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page);
            await start(page, 12);
            await page.waitForTimeout(100);
            const board = await page.locator('#canvas').boundingBox();
            const all = await page.locator('#game').boundingBox();
            expect(Math.abs(board.width - board.height)).toBeLessThanOrEqual(1);
            expect(board.width).toBeGreaterThan(Math.min(width, height) * 0.7);
            expect(all.y).toBeGreaterThanOrEqual(0);
            expect(all.y + all.height).toBeLessThanOrEqual(height + 1);
            expect(await read(page, () => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        });
    }

    test('the clock runs by itself, and every camp draws without an error', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page);
        for (let n = 1; n <= 12; n++) { await start(page, n); await read(page, () => { askPillar(); draw(); }); }
        await read(page, () => { autoStep = true; });
        const t = await read(page, () => timeLeft);
        await expect.poll(() => read(page, () => timeLeft)).toBeLessThan(t);
        expect(errors).toEqual([]);
    });
});
