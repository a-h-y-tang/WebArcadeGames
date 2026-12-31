// The page on a computer: cards, mouse, keys, scores and window sizes.
const { test, expect } = require('@playwright/test');
const { GAME_URL, KEYS, five, open, begin, lose, clearStage, settle, stored } = require('./helpers');

test.afterEach(({ page }) => { expect(page.gameErrors).toEqual([]); });

const get = (page, what) => page.evaluate(what);

/** Where a point of the board is on the page. */
const onPage = (page, x, y) => page.evaluate(([a, b]) => toPage(a, b), [x, y]);

test.describe('menu', () => {
    test('says what to do, and starts the first stage', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('Marble Shooter');
        await expect(page.locator('h1')).toHaveText('Marble Shooter');
        await expect(page.locator('#overlay-verse')).toContainText('1 Chronicles 29:2');
        await expect(page.locator('#picker')).toBeHidden();
        await page.locator('#btn-start').click();
        await expect(page.locator('#overlay')).toBeHidden();
        expect(await get(page, () => [screen, run.stage, run.score])).toEqual(['playing', 0, 0]);
        await expect(page.locator('#stage')).toHaveText('1/12');
        await expect(page.locator('#marbles')).toHaveText('28');
    });

    test('Space starts it too, without firing', async ({ page }) => {
        await open(page);
        await page.keyboard.press('Space');
        expect(await get(page, () => [screen, run.shots.length])).toEqual(['playing', 0]);
    });

    test('shows the high scores', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await page.locator('#btn-scores').click();
        await expect(page.locator('h1')).toHaveText('High scores');
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        await expect(page.locator('#scores tbody tr').first()).toHaveText(/Player 1\s*9000\s*1/);
        await page.locator('#btn-home').click();
        await expect(page.locator('h1')).toHaveText('Marble Shooter');
        await expect(page.locator('#scores')).toBeHidden();
    });

    test('says so when there are none yet', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
    });

    test('starts from any stage that has been reached, and no other', async ({ page }) => {
        await open(page, { [KEYS.reached]: '3' });
        await expect(page.locator('#pick-name')).toContainText('3.');
        await page.locator('#btn-forward').click({ force: true }); // aria-disabled, not disabled
        await expect(page.locator('#pick-name')).toContainText('3.');
        await page.locator('#btn-back').click();
        await page.locator('#btn-start').click();
        await expect(page.locator('#stage')).toHaveText('2/12');
    });

    test('an old best score still counts', async ({ page }) => {
        await open(page, { [KEYS.oldBest]: '742' });
        await expect(page.locator('#best')).toHaveText('742');
    });
});

test.describe('mouse', () => {
    test.beforeEach(async ({ page }) => { await open(page); await begin(page); });

    test('moving aims and clicking fires one marble that way', async ({ page }) => {
        const p = await onPage(page, 520, 280);
        await page.mouse.move(p.x, p.y);
        expect(await get(page, () => run.aim)).toBeCloseTo(0, 1);
        await page.mouse.click(p.x, p.y);
        expect(await get(page, () => run.shots.length)).toBe(1);
        expect(await get(page, () => run.shots[0].vx)).toBeGreaterThan(600);
    });

    test('clicking the shooter swaps', async ({ page }) => {
        await page.evaluate(() => { run.loaded = 0; run.next = 1; });
        const p = await onPage(page, 320, 280);
        await page.mouse.click(p.x, p.y);
        expect(await get(page, () => [run.loaded, run.next, run.shots.length])).toEqual([1, 0, 0]);
    });

    test('the right button does nothing', async ({ page }) => {
        const p = await onPage(page, 500, 280);
        await page.mouse.click(p.x, p.y, { button: 'right' });
        expect(await get(page, () => run.shots.length)).toBe(0);
    });

    test('the Swap button swaps, and Space still fires after it', async ({ page }) => {
        await page.evaluate(() => { run.loaded = 0; run.next = 1; });
        await page.locator('#btn-swap').click();
        expect(await get(page, () => [run.loaded, run.next])).toEqual([1, 0]);
        await page.keyboard.press('Space');
        expect(await get(page, () => [run.shots.length, run.loaded])).toEqual([1, 0]);
    });
});

test.describe('keys', () => {
    test.beforeEach(async ({ page }) => { await open(page); await begin(page); });

    test('a press of an arrow is a small turn, and holding it sweeps', async ({ page }) => {
        const start = await get(page, () => run.aim);
        await page.keyboard.press('ArrowRight');
        const nudged = await get(page, () => run.aim);
        expect(nudged - start).toBeGreaterThan(0.005);
        expect(nudged - start).toBeLessThan(0.05);
        await page.keyboard.down('ArrowLeft');
        await expect.poll(() => get(page, () => run.aim)).toBeLessThan(start - 0.5);
        await page.keyboard.up('ArrowLeft');
        const still = await get(page, () => run.aim);
        await page.waitForTimeout(100);
        expect(await get(page, () => run.aim)).toBe(still);
    });

    test('a turn stops when the window loses the keyboard', async ({ page }) => {
        await page.keyboard.down('ArrowRight');
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        await expect(page.locator('h1')).toHaveText('Paused');
        const aim = await get(page, () => run.aim);
        await page.locator('#btn-start').click();
        await page.waitForTimeout(300);
        expect(await get(page, () => run.aim)).toBe(aim);
    });

    test('Space fires once however long it is held', async ({ page }) => {
        await page.keyboard.down('Space');
        for (let i = 0; i < 5; i++) await page.keyboard.down('Space');
        await page.keyboard.up('Space');
        expect(await get(page, () => run.shots.length)).toBe(1);
    });

    test('S swaps', async ({ page }) => {
        await page.evaluate(() => { run.loaded = 0; run.next = 1; });
        await page.keyboard.press('s');
        expect(await get(page, () => run.loaded)).toBe(1);
    });

    test('browser shortcuts are not play', async ({ page }) => {
        await page.evaluate(() => { run.loaded = 0; run.next = 1; });
        await page.keyboard.press('Control+s');
        await page.keyboard.press('Control+p');
        expect(await get(page, () => [run.loaded, screen])).toEqual([0, 'playing']);
    });

    test('P pauses and resumes, and time stands still between', async ({ page }) => {
        await page.evaluate(() => { autoRun = true; });
        await page.keyboard.press('p');
        await expect(page.locator('h1')).toHaveText('Paused');
        const head = await get(page, () => run.head);
        await page.waitForTimeout(150);
        expect(await get(page, () => run.head)).toBe(head);
        await page.keyboard.press('p');
        await expect(page.locator('#overlay')).toBeHidden();
        await expect.poll(() => get(page, () => run.head)).toBeGreaterThan(head);
    });
});

test.describe('the course of a game', () => {
    test('clearing a stage opens the next and keeps the score', async ({ page }) => {
        await open(page);
        await begin(page);
        await clearStage(page);
        await expect(page.locator('h1')).toHaveText('Stage 1 cleared!');
        expect(await stored(page, KEYS.reached)).toBe(2);
        await settle(page);
        await page.locator('#btn-start').click();
        await expect(page.locator('#stage')).toHaveText('2/12');
        await expect(page.locator('#score')).toHaveText('30');
    });

    test('a stage just cleared is not lost by closing the page', async ({ page }) => {
        await open(page);
        await begin(page);
        await clearStage(page);
        await page.reload();
        await page.locator('#btn-continue').click();
        await expect(page.locator('#stage')).toHaveText('2/12');
        await expect(page.locator('#score')).toHaveText('30');
    });

    test('clearing the twelfth wins', async ({ page }) => {
        await open(page);
        await begin(page, 11);
        await clearStage(page);
        await expect(page.locator('h1')).toHaveText('The house is finished!');
        await expect(page.locator('#overlay-verse')).toContainText('1 Kings 8:11');
        await expect(page.locator('#name-form')).toBeVisible();
        expect(await stored(page, KEYS.scores)).toEqual([{ name: 'Mason', score: 360, stage: 12 }]);
    });

    test('keys still going from play do not skip the result', async ({ page }) => {
        await open(page);
        await begin(page);
        await lose(page, 0);
        await page.keyboard.press('Space');
        await expect(page.locator('h1')).toHaveText('Into the pit');
        await settle(page);
        await page.keyboard.press('Space');
        await expect(page.locator('#overlay')).toBeHidden();
    });

    test('Try again starts the same stage from nothing', async ({ page }) => {
        await open(page);
        await begin(page, 3);
        await lose(page, 0);
        await settle(page);
        await page.locator('#btn-start').click();
        expect(await get(page, () => [run.stage, run.score, screen])).toEqual([3, 0, 'playing']);
    });

    test('a game left halfway is there to continue', async ({ page }) => {
        await open(page);
        await begin(page, 1);
        await page.evaluate(() => { runFor(run, 12); run.score = 90; fire(run); });
        const before = await get(page, () => JSON.stringify(run));
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('New game');
        await page.evaluate(() => { autoRun = false; });
        await page.locator('#btn-continue').click();
        expect(await get(page, () => JSON.stringify(run))).toBe(before);
    });

    test('a new game puts the one left behind on the list', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.evaluate(() => { run.score = 500; saveRun(run); });
        await page.reload();
        await page.locator('#btn-start').click();
        expect(await stored(page, KEYS.scores)).toEqual([{ name: 'Mason', score: 500, stage: 1 }]);
    });
});

test.describe('signing a high score', () => {
    test('a top five score asks for a name and shows it in its place', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await begin(page, 2);
        await lose(page, 7500);
        await expect(page.locator('#name-input')).toBeFocused();
        await settle(page);
        await page.keyboard.type('Huram');
        await page.keyboard.press('Enter');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores .mine')).toHaveText(/3\s*Huram\s*7500\s*3/);
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr').nth(2)).toContainText('Huram');
    });

    test('a lower score does not ask', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await begin(page);
        await lose(page, 4000);
        await expect(page.locator('#name-form')).toBeHidden();
        expect(await stored(page, KEYS.scores)).toEqual(five);
    });

    test('closing the page at the name box loses nothing', async ({ page }) => {
        await open(page);
        await begin(page);
        await lose(page, 640);
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveText([/Mason\s*640/]);
    });

    test('letters typed in the box are not play, and the name is remembered', async ({ page }) => {
        await open(page);
        await begin(page);
        await lose(page, 100);
        await settle(page);
        await page.keyboard.type('Pasps d');
        await expect(page.locator('#name-input')).toHaveValue('Pasps d');
        await page.locator('#btn-start').click(); // without pressing Save
        await lose(page, 200);
        await expect(page.locator('#name-input')).toHaveValue('Pasps d');
        expect((await stored(page, KEYS.scores)).map((s) => s.name)).toEqual(['Pasps d', 'Pasps d']);
    });

    test('a name is shown as text, never as markup', async ({ page }) => {
        await open(page, { [KEYS.scores]: [{ name: '<b>x</b>', score: 5, stage: 1 }] });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody')).toContainText('<b>x</b>');
    });
});

test('plays on when the browser blocks storage', async ({ page }) => {
    page.gameErrors = [];
    page.on('pageerror', (e) => page.gameErrors.push(e.message));
    await page.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
    });
    await page.goto(GAME_URL);
    await begin(page);
    await lose(page, 300);
    await settle(page);
    await page.locator('#btn-home').click();
    await page.locator('#btn-scores').click();
    await expect(page.locator('#scores tbody tr')).toHaveText([/Mason\s*300/]);
});

test.describe('any window', () => {
    for (const [width, height] of [[1280, 720], [1920, 1080], [800, 600], [500, 900], [1000, 400], [320, 480]]) {
        test(`the whole board shows at ${width}×${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page, { [KEYS.scores]: five });
            const card = await page.locator('#overlay').evaluate((el) => el.scrollWidth - el.clientWidth);
            expect(card).toBeLessThanOrEqual(0);
            await begin(page, 11);
            await page.waitForTimeout(80);
            const s = await get(page, () => {
                const box = canvas.getBoundingClientRect();
                const corners = [[0, 0], [W, 0], [0, H], [W, H]].map(([x, y]) => toPage(x, y));
                const back = toBoard(corners[3].x, corners[3].y);
                return {
                    out: corners.some((c) => c.x < box.left - 1 || c.x > box.right + 1 || c.y < box.top - 1 || c.y > box.bottom + 1),
                    back: Math.hypot(back.x - W, back.y - H),
                    page: [document.documentElement.scrollWidth - innerWidth, box.bottom - innerHeight],
                    sharp: Math.abs(canvas.width - box.width * devicePixelRatio) < 2,
                };
            });
            expect(s.out).toBe(false);
            expect(s.back).toBeLessThan(0.01);
            expect(Math.max(...s.page)).toBeLessThanOrEqual(0);
            expect(s.sharp).toBe(true);
        });
    }
});

test('the game behind a card cannot be reached', async ({ page }) => {
    await open(page);
    await expect(page.locator('#game')).toHaveAttribute('inert', '');
    await begin(page);
    expect(await page.locator('#game').getAttribute('inert')).toBeNull();
});
