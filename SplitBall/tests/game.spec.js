// The game around the rules: the journey, the panels, the controls and the scores.
const { test, expect } = require('@playwright/test');
const { open, begin, advance, clearTown, loseAll, cellPoint } = require('./helpers');

const STILL = ['ewe', 60, 60, 0, 0];                       // out of the way, top left
const get = (page, expression) => page.evaluate(expression);
const scoresOf = (n) => Array.from({ length: n }, (_, i) => ({ name: `P${i + 1}`, score: 9000 - i * 1000, town: 3 }));

test.describe('home screen', () => {
    test('offers a journey, the towns and the scores', async ({ page }) => {
        const errors = await open(page);
        await expect(page).toHaveTitle('Folds of Gilead');
        await expect(page.locator('#overlay-title')).toHaveText('Folds of Gilead');
        await expect(page.locator('#overlay')).toContainText('Numbers 32:16');
        for (const id of ['btn-start', 'btn-towns', 'btn-scores']) await expect(page.locator(`#${id}`)).toBeVisible();
        await expect(page.locator('#btn-continue')).toHaveCount(0);
        expect(errors).toEqual([]);
    });

    test('nothing moves until a journey begins', async ({ page }) => {
        await open(page);
        const before = await get(page, () => JSON.stringify(field.sheep));
        await advance(page, 1);
        expect(await get(page, () => JSON.stringify(field.sheep))).toBe(before);
    });

    test('Enter sets out', async ({ page }) => {
        await open(page);
        await page.waitForTimeout(450);
        await page.keyboard.press('Enter');
        await expect(page.locator('#overlay')).toBeHidden();
        expect(await get(page, () => [state, run.town, run.lives, run.score])).toEqual(['playing', 1, 3, 0]);
    });
});

test.describe('a town', () => {
    test('closing land scores five a cell and moves the bar', async ({ page }) => {
        await open(page);
        await begin(page, [STILL]);
        await get(page, () => { setHurdle(field, 20, 10, 'v'); tick(2); });
        await expect(page.locator('#score')).toHaveText(String(9 * 18 * 5));
        await expect(page.locator('#closed')).toHaveText('32%');
        expect(await get(page, () => document.getElementById('bar').value)).toBeCloseTo(32.1, 1);
    });

    test('the percentage shown never claims a goal that is not reached', async ({ page }) => {
        await open(page);
        await begin(page, [STILL]);
        await get(page, () => { field.closed = field.size * 0.699; updateStats(); });
        await expect(page.locator('#closed')).toHaveText('69%');
    });

    test('a fallen hurdle costs a life and no land', async ({ page }) => {
        await open(page);
        await begin(page, [STILL]);
        await get(page, () => {
            setHurdle(field, 20, 10, 'v'); tick(2);
            addSheep(field, 'ewe', 10.5 * TILE, 3.5 * TILE, 0, 0);
            setHurdle(field, 10, 10, 'v'); tick(1);
        });
        expect(await get(page, () => [run.lives, field.closed, state])).toEqual([2, 162, 'playing']);
        await expect(page.locator('#lives')).toHaveText('2');
    });

    test('reaching the goal clears it, adds the points up and names the next', async ({ page }) => {
        await open(page);
        await begin(page);
        await clearTown(page);
        expect(await get(page, () => state)).toBe('cleared');
        const sum = await get(page, () => {
            const p = townPoints(field);
            return field.closed * CELL_POINTS + p.town + p.over + p.daylight;
        });
        await expect(page.locator('#score')).toHaveText(sum.toLocaleString('en-US'));
        await expect(page.locator('#overlay-title')).toContainText('Dibon');
        await expect(page.locator('#overlay')).toContainText('Daylight');
        await expect(page.locator('#btn-next')).toContainText('Ataroth');
        await page.locator('#btn-next').click();
        expect(await get(page, () => [state, run.town, field.closed, field.sheep.length])).toEqual(['playing', 2, 0, 3]);
    });

    test('every third town gives a life back, up to five', async ({ page }) => {
        await open(page);
        await begin(page, [], 3);
        await clearTown(page);
        expect(await get(page, () => run.lives)).toBe(4);
        await begin(page, [], 6);
        await get(page, () => { run.lives = 5; });
        await clearTown(page);
        expect(await get(page, () => run.lives)).toBe(5);
    });

    test('a key held down or mashed as the town ends does not skip the panel', async ({ page }) => {
        await open(page);
        await begin(page);
        await clearTown(page);
        await page.keyboard.press('Space');
        expect(await get(page, () => state)).toBe('cleared');
        await page.waitForTimeout(450);
        await page.keyboard.press('Space');
        expect(await get(page, () => state)).toBe('playing');
    });

    test('the twelfth town ends the journey with a thousand for each life', async ({ page }) => {
        await open(page);
        await begin(page, [], 12);
        const before = await get(page, () => run.lives);
        await clearTown(page);
        expect(await get(page, () => state)).toBe('won');
        await expect(page.locator('#overlay')).toContainText('Joshua 22');
        expect(await get(page, () => {
            const p = townPoints(field);
            return run.score - field.closed * CELL_POINTS - p.town - p.over - p.daylight;
        })).toBe(before * 1000);
        await expect(page.locator('#name-form')).toBeVisible();
    });
});

test.describe('controls', () => {
    test.beforeEach(async ({ page }) => {
        await open(page);
        await begin(page, [STILL]);
    });

    test('the mouse aims, a click sets a hurdle, and a right click turns it', async ({ page }) => {
        const p = await cellPoint(page, 17, 6);
        await page.mouse.move(p.x, p.y);
        expect(await get(page, () => [aim.c, aim.r])).toEqual([17, 6]);
        await page.mouse.click(p.x, p.y, { button: 'right' });
        expect(await get(page, () => [axis, field.wall])).toEqual(['h', null]);
        await page.mouse.click(p.x, p.y);
        expect(await get(page, () => [field.wall.axis, field.wall.cells[0]])).toEqual(['h', [17, 6]]);
    });

    test('arrows aim, X turns and Space sets', async ({ page }) => {
        const [c, r] = await get(page, () => [aim.c, aim.r]);
        for (const k of ['ArrowRight', 'ArrowRight', 'ArrowDown', 'x', 'Space']) await page.keyboard.press(k);
        expect(await get(page, () => [field.wall.axis, field.wall.cells[0]])).toEqual(['h', [c + 2, r + 1]]);
    });

    test('the aim stays on the pasture', async ({ page }) => {
        await get(page, () => { aim = { c: 1, r: 1 }; });
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('ArrowUp');
        expect(await get(page, () => [aim.c, aim.r])).toEqual([1, 1]);
    });

    test('holding Space sets one hurdle, not a string of them', async ({ page }) => {
        await page.keyboard.down('Space');
        await get(page, () => { tick(2); });
        await page.keyboard.down('Space');                  // sent as a repeat
        expect(await get(page, () => field.wall)).toBeNull();
        await page.keyboard.up('Space');
    });

    test('Space still sets a hurdle after the Turn button was clicked', async ({ page }) => {
        await page.locator('#btn-turn').click();
        expect(await get(page, () => axis)).toBe('h');
        await page.keyboard.press('Space');
        expect(await get(page, () => [axis, Boolean(field.wall)])).toEqual(['h', true]);
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        await page.keyboard.press('Control+x');
        await page.keyboard.press('Control+p');
        expect(await get(page, () => [axis, state])).toEqual(['v', 'playing']);
    });

    test('P pauses and resumes; Escape does too', async ({ page }) => {
        for (const key of ['p', 'Escape']) {
            await page.keyboard.press(key);
            await expect(page.locator('#overlay-title')).toHaveText('Paused');
            const t = await get(page, () => field.time);
            await advance(page, 1);
            expect(await get(page, () => field.time)).toBe(t);
            await page.keyboard.press(key);
            await expect(page.locator('#overlay')).toBeHidden();
            expect(await get(page, () => state)).toBe('playing');
        }
    });

    test('leaving the page pauses the game', async ({ page }) => {
        await get(page, () => { window.dispatchEvent(new Event('blur')); });
        expect(await get(page, () => state)).toBe('paused');
    });
});

test.describe('the journey is remembered', () => {
    test('a journey can be continued from the town it had reached', async ({ page }) => {
        await open(page);
        await begin(page);
        await clearTown(page);
        const score = await get(page, () => run.score);
        await page.locator('#btn-next').click();
        await get(page, () => {                               // land closed here is not kept
            field.sheep = []; addSheep(field, 'ewe', 60, 60, 0, 0);
            setHurdle(field, 20, 10, 'v'); tick(2);
        });
        await page.reload();
        await expect(page.locator('#btn-continue')).toContainText('Ataroth');
        await page.locator('#btn-continue').click();
        expect(await get(page, () => [run.town, run.score, run.lives])).toEqual([2, score, 3]);
    });

    test('closing the page does not bring a lost life back', async ({ page }) => {
        await open(page);
        await begin(page, [['ewe', 10.5 * 24, 3.5 * 24, 0, 0]]);
        await get(page, () => { setHurdle(field, 10, 10, 'v'); tick(1); });
        await page.reload();
        await page.locator('#btn-continue').click();
        expect(await get(page, () => run.lives)).toBe(2);
    });

    test('spoiled saves are ignored', async ({ page }) => {
        const errors = await open(page, { storage: {
            'foldsofgilead-run': { town: 99, score: 1, lives: 3, over: false, won: false },
            'foldsofgilead-scores': '[{"name":5},null,{"name":"Ruth","score":700,"town":44}]',
            'foldsofgilead-progress': 'banana',
        } });
        await expect(page.locator('#btn-continue')).toHaveCount(0);
        expect(await get(page, () => [loadProgress(), loadScores()])).toEqual([1, [{ name: 'Ruth', score: 700, town: null }]]);
        expect(errors).toEqual([]);
    });

    test('the game plays with storage blocked', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        const errors = await open(page);
        await begin(page);
        await get(page, () => { run.score = 500; });
        await loseAll(page);
        await page.locator('#name-input').fill('Dan');
        await page.locator('#name-form button').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
        expect(errors).toEqual([]);
    });
});

test.describe('towns', () => {
    test('only towns reached can be chosen, and playing one keeps no score', async ({ page }) => {
        await open(page, { storage: { 'foldsofgilead-progress': '4' } });
        await page.locator('#btn-towns').click();
        await expect(page.locator('#towns button')).toHaveCount(12);
        await expect(page.locator('#towns button:enabled')).toHaveCount(4);
        await page.locator('#towns button').nth(3).click();
        expect(await get(page, () => [state, run.town, run.practice])).toEqual(['playing', 4, true]);
        await get(page, () => { run.score = 5000; });
        await loseAll(page);
        await expect(page.locator('#name-form')).toBeHidden();
        expect(await get(page, () => [loadScores(), loadRun()])).toEqual([[], null]);
    });

    test('playing one town leaves the saved journey alone', async ({ page }) => {
        const saved = { town: 3, score: 4000, lives: 2, over: false, won: false };
        await open(page, { storage: { 'foldsofgilead-progress': '3', 'foldsofgilead-run': saved } });
        await page.locator('#btn-towns').click();
        await page.locator('#towns button').first().click();
        await clearTown(page);
        expect(await get(page, () => loadRun())).toEqual(saved);
    });
});

test.describe('high scores', () => {
    test('a score in the best five can be signed, and is there from the home screen after a reload', async ({ page }) => {
        await open(page, { storage: { 'foldsofgilead-scores': scoresOf(5) } });
        await begin(page);
        await get(page, () => { run.score = 7500; });
        await loseAll(page);
        await expect(page.locator('#overlay')).toContainText('Third');
        await page.locator('#name-input').fill('  Miriam  ');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tr.mine')).toContainText('Miriam');
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        await expect(page.locator('#scores tbody tr').nth(2)).toContainText(/Miriam.*7,500/);
        await expect(page.locator('#scores')).not.toContainText('P5');
    });

    test('a score outside the best five is not asked for a name', async ({ page }) => {
        await open(page, { storage: { 'foldsofgilead-scores': scoresOf(5) } });
        await begin(page);
        await get(page, () => { run.score = 100; });
        await loseAll(page);
        expect(await get(page, () => state)).toBe('over');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#btn-again')).toBeVisible();
    });

    test('a finished journey still waits for its name after a reload', async ({ page }) => {
        await open(page);
        await begin(page);
        await get(page, () => { run.score = 1234; });
        await loseAll(page);
        await page.reload();
        await expect(page.locator('#name-form')).toBeVisible();
        await page.locator('#name-input').fill('Ezra');
        await page.locator('#name-form button').click();
        await page.reload();
        await expect(page.locator('#btn-start')).toBeVisible();
        expect(await get(page, () => loadScores())).toEqual([{ name: 'Ezra', score: 1234, town: 1 }]);
    });

    test('moving on without pressing Save still keeps the score, once', async ({ page }) => {
        await open(page);
        await begin(page);
        await get(page, () => { run.score = 1234; });
        await loseAll(page);
        await page.locator('#btn-again').click();
        expect(await get(page, () => [state, loadScores()])).toEqual(['playing', [{ name: 'Shepherd', score: 1234, town: 1 }]]);
    });

    test('typing a name does not work the game, and markup in it is only text', async ({ page }) => {
        await open(page);
        await begin(page);
        await get(page, () => { run.score = 1234; });
        await loseAll(page);
        await page.locator('#name-input').fill('');
        await page.locator('#name-input').pressSequentially('<b>x p</b>');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores')).toContainText('<b>x p</b>');
        await expect(page.locator('#scores b')).toHaveCount(0);
    });

    test('a score left unsigned does not put "Shepherd" in the box next time', async ({ page }) => {
        await open(page);
        await begin(page);
        await get(page, () => { run.score = 1234; });
        await loseAll(page);
        await page.locator('#btn-again').click();
        await get(page, () => { run.score = 2345; });
        await loseAll(page);
        await expect(page.locator('#name-input')).toHaveValue('');
    });

    test('a journey can be ended early for the points it has', async ({ page }) => {
        await open(page);
        await begin(page);
        await get(page, () => { run.score = 800; });
        await page.locator('#btn-pause').click();
        await page.locator('#btn-end').click();
        await expect(page.locator('#name-form')).toBeVisible();
        expect(await get(page, () => run.score)).toBe(800);
    });

    test('the best score from the first version is brought over once', async ({ page }) => {
        await open(page, { storage: { 'splitball-best': '1165' } });
        expect(await get(page, () => [loadScores(), localStorage.getItem('splitball-best')]))
            .toEqual([[{ name: 'Shepherd', score: 1165, town: null }], null]);
    });
});

test.describe('layout', () => {
    for (const [w, h] of [[1280, 720], [1920, 1080], [800, 600], [1024, 1366], [667, 375], [320, 568]]) {
        test(`everything fits a ${w} by ${h} window`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            await open(page);
            await begin(page, [STILL]);
            await page.waitForTimeout(100);
            const m = await get(page, () => ({
                sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
                box: canvas.getBoundingClientRect().toJSON(), cell: cellSize,
            }));
            expect(m.sw).toBeLessThanOrEqual(w);
            expect(m.sh).toBeLessThanOrEqual(h);
            expect(m.box.top).toBeGreaterThanOrEqual(0);
            expect(m.box.bottom).toBeLessThanOrEqual(h);
            expect(m.cell).toBeGreaterThanOrEqual(11);
        });
    }

    test('turning the screen turns the pasture and keeps the game', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 760 });
        await open(page);
        await begin(page, [STILL]);
        expect(await get(page, () => tall)).toBe(true);
        const [c, r] = await get(page, () => [aim.c, aim.r]);
        await page.keyboard.press('ArrowRight');             // right on the screen, a row in the field
        expect(await get(page, () => [aim.c, aim.r])).toEqual([c, r + 1]);
        const p = await cellPoint(page, 22, 5);
        await page.mouse.click(p.x, p.y);
        expect(await get(page, () => field.wall.cells[0])).toEqual([22, 5]);
        await page.setViewportSize({ width: 1000, height: 700 });
        await page.waitForTimeout(100);
        expect(await get(page, () => [tall, Boolean(field.wall), state])).toEqual([false, true, 'playing']);
    });
});

test('older browsers without rounded canvas corners can still play', async ({ page }) => {
    await page.addInitScript(() => { delete CanvasRenderingContext2D.prototype.roundRect; });
    const errors = await open(page);
    await page.waitForTimeout(100);
    expect(errors).toEqual([]);
    expect(await get(page, () => Boolean(ground))).toBe(true);
});

test('the game runs by itself without errors', async ({ page }) => {
    const errors = await open(page);
    await get(page, () => { autoStep = true; startJourney(); });
    await expect.poll(() => get(page, () => field.time)).toBeGreaterThan(0.3);
    expect(errors).toEqual([]);
});
