// The page on a computer.
const { test, expect } = require('@playwright/test');
const { GAME_URL, KEYS, open, begin, line, lose, square, five } = require('./helpers');

const phase = (page) => page.evaluate(() => game.phase);
const typeAt = (page, r, c) => page.evaluate(([row, col]) => game.grid[row][col]?.type ?? null, [r, c]);

test.afterEach(async ({ page }) => { expect(page.gameErrors || []).toEqual([]); });

test.describe('menu', () => {
    test('opens on it, with nothing running', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('Living Water');
        await expect(page.locator('#overlay-title')).toHaveText('Living Water');
        await expect(page.locator('#overlay-verse')).toContainText('Exodus 17:6');
        await expect(page.locator('#picker')).toBeHidden();
        await expect(page.locator('#btn-continue')).toBeHidden();
        await expect(page.locator('#pipes')).toHaveText('0/8');
        await page.clock.runFor(3000);
        expect(await phase(page)).toBe('idle');
    });

    test('any place reached can be chosen, and no other', async ({ page }) => {
        await open(page, { [KEYS.reached]: '3' });
        await expect(page.locator('#pick-name')).toHaveText('3. Rehoboth');
        await page.locator('#btn-forward').click({ force: true });
        await expect(page.locator('#pick-name')).toHaveText('3. Rehoboth');
        await page.locator('#btn-back').click();
        await page.locator('#btn-start').click();
        await expect(page.locator('#place')).toHaveText('2/12');
        await expect(page.locator('#place-name')).toContainText('Beersheba');
    });

    test('high scores are reached from it, and say so when there are none', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#btn-start')).toBeVisible();
    });

    test('high scores show name, score and place', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        await expect(page.locator('#scores tbody tr').first()).toHaveText(/1\s*Player 1\s*900\s*1/);
    });

    test('a new game over one in hand has to be asked for twice', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.keyboard.press('r');
        await expect(page.locator('#overlay')).toBeVisible();
        await page.locator('#btn-start').click();
        await expect(page.locator('#overlay-sub')).toContainText('again');
        await page.locator('#btn-start').click();
        await expect(page.locator('#overlay')).toBeHidden();
    });
});

test.describe('playing', () => {
    test('the countdown shows, and the water comes by itself', async ({ page }) => {
        await open(page);
        await page.locator('#btn-start').click();
        await expect(page.locator('#message')).toContainText(/water comes in \d+/i);
        await page.clock.runFor(21_000);
        expect(await phase(page)).toBe('flowing');
        await expect(page.locator('#message')).toContainText('8 more');
    });

    test('a click lays the next pipe on that square, at any size of window', async ({ page }) => {
        await open(page);
        for (const [width, height] of [[1280, 720], [700, 500]]) {
            await page.setViewportSize({ width, height });
            await begin(page);
            const next = await page.evaluate(() => game.queue[0]);
            const p = await square(page, 6, 8);
            await page.mouse.click(p.x, p.y);
            expect(await typeAt(page, 6, 8)).toBe(next);
        }
    });

    test('the arrows and WASD move the frame, and Space and Enter lay', async ({ page }) => {
        await open(page);
        await begin(page); // the frame starts beside the rock, at 3,1
        await page.keyboard.press('ArrowUp');
        await page.keyboard.press('d');
        await page.keyboard.press(' ');
        expect(await typeAt(page, 2, 2)).not.toBeNull();
        await page.keyboard.press('s');
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('Enter');
        expect(await typeAt(page, 3, 1)).not.toBeNull();
        for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowLeft');
        expect(await page.evaluate(() => cursor.col)).toBe(0);
    });

    test('a held Space lays one pipe, and browser shortcuts lay none', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.keyboard.press('Control+d');
        expect(await page.evaluate(() => cursor.col)).toBe(1);
        await page.keyboard.down(' ');
        await page.keyboard.down('ArrowRight');
        await page.keyboard.down(' ');
        await page.keyboard.up(' ');
        expect(await typeAt(page, 3, 1)).not.toBeNull();
        expect(await typeAt(page, 3, 2)).toBeNull();
    });

    test('F and the button let the water out, then hurry it', async ({ page }) => {
        await open(page);
        await begin(page, 0, line(8));
        await expect(page.locator('#btn-flow')).toContainText('Release');
        await page.keyboard.press('f');
        expect(await phase(page)).toBe('flowing');
        await page.clock.runFor(50);
        await expect(page.locator('#btn-flow')).toContainText('Hurry');
        await page.locator('#btn-flow').click();
        expect(await page.evaluate(() => game.fast)).toBe(true);
    });

    test('a cleared place shows its verse, and the next one counts down too', async ({ page }) => {
        await open(page);
        await begin(page, 0, line(8));
        await page.keyboard.press('f');
        await page.keyboard.press('f');
        await page.clock.runFor(5000);
        await expect(page.locator('#overlay-title')).toContainText('Eden');
        await expect(page.locator('#overlay-verse')).toContainText('Genesis 2:10');
        await expect(page.locator('#overlay-score')).toContainText('650');
        await page.locator('#btn-continue').click();
        await expect(page.locator('#place')).toHaveText('2/12');
        await page.clock.runFor(25_000);
        expect(await phase(page)).not.toBe('laying');
    });

    test('a spill can be seen before the card comes, and the place can be tried again', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.keyboard.press('f');
        await page.evaluate(() => advance(5000));
        await page.clock.runFor(200);
        await expect(page.locator('#overlay')).toBeHidden();
        await page.clock.runFor(2000);
        await expect(page.locator('#overlay-title')).toContainText(/spilled/i);
        await expect(page.locator('#pots')).toHaveAttribute('aria-label', '2 of 3');
        await page.locator('#btn-continue').click();
        await expect(page.locator('#place')).toHaveText('1/12');
        expect(await phase(page)).toBe('laying');
    });

    test('a Space or click meant for the board does not dismiss the card', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.evaluate(() => { release(); advance(5000); });
        for (let i = 0; i < 40 && await page.locator('#overlay').isHidden(); i++) await page.clock.runFor(50);
        await page.keyboard.press(' ');
        const box = await page.locator('#btn-continue').boundingBox();
        await page.mouse.click(box.x + 10, box.y + 10);
        await expect(page.locator('#overlay')).toBeVisible();
        await page.clock.runFor(1000);
        await page.keyboard.press(' ');
        await expect(page.locator('#overlay')).toBeHidden();
    });

    test('Esc stops the water, and starts it again', async ({ page }) => {
        await open(page);
        await begin(page, 0, line(8));
        await page.clock.runFor(1000);
        await page.keyboard.press('Escape');
        const wait = await page.evaluate(() => game.wait);
        await page.clock.runFor(30_000);
        expect(await page.evaluate(() => game.wait)).toBe(wait);
        await page.keyboard.press('Escape');
        await expect(page.locator('#overlay')).toBeHidden();
        await page.clock.runFor(1000);
        expect(await page.evaluate(() => game.wait)).toBeLessThan(wait);
    });

    test('leaving the window stops the water', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        await expect(page.locator('#overlay')).toBeVisible();
        await expect(page.locator('#btn-continue')).toBeVisible();
    });

    test('a game goes on after the page is closed', async ({ page }) => {
        await open(page);
        await begin(page, 0, line(8));
        await page.evaluate(() => { release(); advance(60_000); });
        await page.clock.runFor(3000);
        await page.reload();
        await expect(page.locator('#btn-continue')).toBeVisible();
        await page.locator('#btn-continue').click();
        await expect(page.locator('#place')).toHaveText('2/12');
        await expect(page.locator('#score')).toHaveText('650');
    });

    test('the board tells a screen reader where the frame is', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.keyboard.press('ArrowRight');
        await expect(page.locator('#live')).toHaveText(/row 4, column 3, empty/i);
        await page.keyboard.press(' ');
        await expect(page.locator('#live')).toHaveText(/laid.*next/i);
    });
});

test.describe('the end of a game', () => {
    test('a top five score is saved with a name, which is remembered', async ({ page }) => {
        await open(page, { [KEYS.scores]: five.slice(0, 4) });
        await lose(page, 7);
        await expect(page.locator('#overlay-score')).toHaveText('350 points');
        await page.locator('#name-input').fill('Miriam');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toHaveText(/5\s*Miriam\s*350\s*1/);
        await expect(page.locator('#name-form')).toBeHidden();
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores')).toContainText('Miriam');
        await page.locator('#btn-home').click();
        await lose(page, 7);
        await expect(page.locator('#name-input')).toBeHidden(); // 350 again is sixth
    });

    test('keys meant for the board are not typed into the name box', async ({ page }) => {
        await open(page);
        await begin(page, 0, line(4));
        await page.evaluate(() => { game.pots = 1; release(); advance(60_000); });
        for (let i = 0; i < 40 && await page.locator('#overlay').isHidden(); i++) await page.clock.runFor(50);
        await page.keyboard.type('dfs');
        await expect(page.locator('#name-input')).toHaveValue('');
        await page.clock.runFor(1000);
        await page.keyboard.type('Dan');
        await expect(page.locator('#name-input')).toHaveValue('Dan');
    });

    test('a name cannot put markup in the page', async ({ page }) => {
        await open(page);
        await lose(page);
        await page.locator('#name-input').fill('<b>x</b>');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toContainText('<b>x</b>');
        await expect(page.locator('#scores b')).toHaveCount(0);
    });

    test('a score that is not in the top five asks for no name', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await lose(page);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
    });

    test('no points at all ask for no name', async ({ page }) => {
        await open(page);
        await lose(page, 0);
        await expect(page.locator('#overlay-score')).toHaveText('0 points');
        await expect(page.locator('#name-form')).toBeHidden();
    });

    test('going on without saving keeps the score all the same, once', async ({ page }) => {
        await open(page);
        await lose(page);
        await page.locator('#btn-start').click();
        await page.keyboard.press('Escape');
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
        await expect(page.locator('#scores')).toContainText('Friend');
    });

    test('closing the page at the name box does not lose the score', async ({ page }) => {
        await open(page);
        await lose(page);
        await page.reload();
        await expect(page.locator('#name-form')).toBeVisible();
        await page.locator('#name-input').fill('Hur');
        await page.locator('#name-form button').click();
        await page.reload();
        await expect(page.locator('#overlay-title')).toHaveText('Living Water');
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Hur', score: 200, place: 1 }]);
    });

    test('the twelfth place has an ending of its own', async ({ page }) => {
        await open(page);
        await begin(page, 11);
        await page.evaluate(() => {
            game.target = 1;
            const next = neighbour(game.source.row, game.source.col, game.source.dir);
            game.grid[next.row][next.col] = makePipe('cross');
            release();
            advance(60_000);
        });
        await page.clock.runFor(3000);
        await expect(page.locator('#overlay-verse')).toContainText('Revelation 22:17');
        await expect(page.locator('#btn-start')).toHaveText('Play again');
    });
});

test('works without storage', async ({ page }) => {
    page.gameErrors = [];
    page.on('pageerror', (e) => page.gameErrors.push(e.message));
    await page.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
    });
    await page.clock.install({ time: 0 });
    await page.goto(GAME_URL);
    await page.clock.pauseAt(60_000);
    await lose(page);
    await page.locator('#name-input').fill('Asa');
    await page.keyboard.press('Enter');
    await expect(page.locator('#scores .mine')).toContainText('Asa');
});

for (const [width, height] of [[1920, 1080], [1280, 720], [1024, 600], [768, 1024], [390, 664], [360, 560], [320, 480], [740, 340], [568, 280]]) {
    test(`fits a window of ${width} by ${height}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await open(page);
        await begin(page);
        const m = await page.evaluate(() => {
            const box = (id) => { const { left, top, right, bottom } = document.getElementById(id).getBoundingClientRect(); return { left, top, right, bottom }; };
            const c = document.getElementById('canvas').getBoundingClientRect();
            return {
                boxes: ['canvas', 'queue', 'btn-flow', 'btn-menu', 'message', 'score'].map((id) => [id, box(id)]),
                scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
                cell: c.width / 9,
                square: Math.abs(c.width / 9 - c.height / 7),
            };
        });
        expect(m.scroll[0]).toBeLessThanOrEqual(width);
        expect(m.scroll[1]).toBeLessThanOrEqual(height);
        for (const [id, b] of m.boxes) {
            expect(b.left, id).toBeGreaterThanOrEqual(0);
            expect(b.top, id).toBeGreaterThanOrEqual(0);
            expect(b.right, id).toBeLessThanOrEqual(width);
            expect(b.bottom, id).toBeLessThanOrEqual(height);
        }
        for (const [i, [a, p]] of m.boxes.entries()) for (const [b, q] of m.boxes.slice(i + 1)) {
            const apart = p.right <= q.left + 1 || q.right <= p.left + 1 || p.bottom <= q.top + 1 || q.bottom <= p.top + 1;
            expect(apart, `${a} over ${b}`).toBe(true);
        }
        expect(m.square).toBeLessThan(0.5);
        expect(m.cell).toBeGreaterThanOrEqual(30);
    });
}
