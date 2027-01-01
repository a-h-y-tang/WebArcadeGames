// The page round the field: menus, keys, high scores, what is saved, and fitting the screen.
const { test, expect } = require('@playwright/test');
const { SETTLE, open, startFrozen, isolate, step, place, clearLand, finish, read } = require('./helpers');

const START = '#btn-start';
const rows = (page) => page.locator('#scores tbody tr').allInnerTexts().then((all) => all.map((r) => r.split(/\s+/).filter(Boolean).join(' ')));
const SCORES = (...list) => ({ 'promised-land-scores': JSON.stringify(list.map(([name, score, land]) => ({ name, score, land }))) });
const FIVE = SCORES(['Ada', 5000, 5], ['Ben', 4000, 4], ['Cy', 3000, 3], ['Di', 2000, 2], ['Eve', 1000, 1]);

test.describe('the menu', () => {
    test('says what the game is and how to start', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('Promised Land');
        await expect(page.locator('#overlay-title')).toHaveText('Promised Land');
        await expect(page.locator('#overlay-sub')).toContainText('Joshua 18:3');
        await expect(page.locator('#overlay-goal')).toContainText('75%');
        await expect(page.locator('#overlay-help')).toContainText(/space/i);
        await expect(page.locator('#controls-hint')).toContainText(/fence/i);
        expect(await read(page, () => state)).toBe('idle');
        await expect(page.locator('#level')).toHaveText('1/12');
    });

    for (const key of ['Space', 'Enter']) {
        test(`${key} starts the game`, async ({ page }) => {
            await open(page);
            await page.keyboard.press(key);
            expect(await read(page, () => state)).toBe('running');
            await expect(page.locator('#overlay')).toBeHidden();
        });
    }

    test('the Start button starts the game; a click beside it does not', async ({ page }) => {
        await open(page);
        await page.mouse.click(5, 5);
        expect(await read(page, () => state)).toBe('idle');
        await page.locator(START).click();
        expect(await read(page, () => state)).toBe('running');
    });

    test('any land reached can be chosen, by button or arrow key', async ({ page }) => {
        await open(page, { 'promised-land-reached': '3' });
        await expect(page.locator('#pick-name')).toHaveText(/^3\. /);
        await expect(page.locator('#btn-next')).toHaveAttribute('aria-disabled', 'true');
        await page.keyboard.press('ArrowRight');
        await expect(page.locator('#pick-name')).toHaveText(/^3\. /);
        await page.locator('#btn-prev').click();
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#pick-name')).toHaveText(/^1\. /);
        await page.keyboard.press('ArrowRight');
        await expect(page.locator('#pick-name')).toHaveText(/^2\. /);
        await page.keyboard.press('Space');
        expect(await read(page, () => [state, level])).toEqual(['running', 2]);
    });

    test('with one land open there is nothing to choose', async ({ page }) => {
        await open(page);
        await expect(page.locator('#picker')).toBeHidden();
    });
});

test.describe('pausing and keys', () => {
    test('P pauses and goes on, and nothing moves meanwhile', async ({ page }) => {
        await open(page);
        await startFrozen(page);
        await page.keyboard.press('p');
        await expect(page.locator('#overlay-title')).toHaveText('Paused');
        const where = () => read(page, () => [whirlwind.x, whirlwind.y]);
        const before = await where();
        await step(page, 120);
        expect(await where()).toEqual(before);
        await page.keyboard.press('p');
        expect(await read(page, () => state)).toBe('running');
        await expect(page.locator('#overlay')).toBeHidden();
    });

    test('P does nothing before the game starts', async ({ page }) => {
        await open(page);
        await page.keyboard.press('p');
        expect(await read(page, () => state)).toBe('idle');
    });

    test('leaving the window pauses and lets go of every key', async ({ page }) => {
        await open(page);
        await startFrozen(page);
        await page.keyboard.down('ArrowRight');
        await page.keyboard.down('Shift');
        await read(page, () => window.dispatchEvent(new Event('blur')));
        expect(await read(page, () => [state, steer.slow])).toEqual(['paused', false]);
        await page.keyboard.press('p');
        await isolate(page);
        const x = await read(page, () => player.px);
        await step(page, 60);
        expect(await read(page, () => player.px)).toBe(x);
    });

    test('a browser shortcut does not move the marker', async ({ page }) => {
        await open(page);
        await startFrozen(page);
        await isolate(page);
        await read(page, () => document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyS', key: 's', ctrlKey: true, bubbles: true })));
        await step(page, 30);
        expect(await read(page, () => drawing)).toBe(false);
    });

    test('both Shift keys and Z draw slowly until all are up', async ({ page }) => {
        await open(page);
        await startFrozen(page);
        const slow = () => read(page, () => steer.slow);
        await page.keyboard.down('ShiftLeft');
        await page.keyboard.down('KeyZ');
        expect(await slow()).toBe(true);
        await page.keyboard.up('ShiftLeft');
        expect(await slow()).toBe(true);
        await page.keyboard.up('KeyZ');
        expect(await slow()).toBe(false);
    });

    test('Shift held from one land into the next still draws slowly', async ({ page }) => {
        await open(page);
        await startFrozen(page);
        await page.keyboard.down('ShiftLeft');
        await clearLand(page);
        await read(page, () => nextLevel());
        expect(await read(page, () => steer.slow)).toBe(true);
    });

    test('Space still held when play stops does not skip the result', async ({ page }) => {
        await open(page);
        await startFrozen(page);
        await page.keyboard.down('Space');
        await read(page, () => { lives = 1; killPlayer('fox'); });
        await page.waitForTimeout(SETTLE);
        await page.keyboard.down('Space'); // the keyboard's own repeat
        expect(await read(page, () => state)).toBe('gameover');
        await page.keyboard.up('Space');
        await page.keyboard.press('Space');
        expect(await read(page, () => [state, score, lives])).toEqual(['running', 0, 3]);
    });
});

test.describe('clearing a land', () => {
    test('shows its verse and the points, and Space goes on', async ({ page }) => {
        await open(page);
        await startFrozen(page);
        await clearLand(page);
        const total = await read(page, () => score);
        expect(total).toBe(32 * 10 + 1000);
        await expect(page.locator('#overlay-score')).toHaveText(`${total} pts`);
        await expect(page.locator('#overlay-sub')).toContainText('Joshua 3:17');
        await expect(page.locator(START)).toContainText('Gilgal');
        await page.waitForTimeout(SETTLE);
        await page.keyboard.press('Space');
        expect(await read(page, () => [state, level, score])).toEqual(['running', 2, total]);
    });

    test('the lands reached are remembered', async ({ page }) => {
        await open(page);
        await startFrozen(page);
        await clearLand(page);
        await page.reload();
        await expect(page.locator('#pick-name')).toHaveText(/^2\. Gilgal/);
    });

    test('the last land wins the game, and the first is offered again', async ({ page }) => {
        await open(page, { 'promised-land-reached': '12', 'promised-land-name': 'Achsah' });
        await startFrozen(page, 12);
        await clearLand(page);
        await expect(page.locator('#overlay-sub')).toContainText('Joshua 21:45');
        await expect(page.locator('#name-form')).toBeVisible();
        await page.waitForTimeout(SETTLE);
        await page.locator(START).click();
        expect(await read(page, () => level)).toBe(1);
        expect(await read(page, () => loadScores()[0])).toMatchObject({ name: 'Achsah', land: 12 });
    });
});

test.describe('losing a life', () => {
    for (const [cause, word] of [['whirlwind', /whirlwind/i], ['fox', /fox/i], ['fire', /fire/i]]) {
        test(`says what happened: ${cause}`, async ({ page }) => {
            await open(page);
            await startFrozen(page);
            await read(page, (c) => killPlayer(c), cause);
            await expect(page.locator('#caption')).toContainText(word);
            await expect(page.locator('#lives')).toHaveText('2');
        });
    }

    test('the rules give the cause', async ({ page }) => {
        await open(page);
        await startFrozen(page);
        await isolate(page);
        await place(page, 30, 1);
        await read(page, () => { tryStep(0, 1); tryStep(0, 1); });
        await step(page, 240);
        await expect(page.locator('#caption')).toContainText(/fire/i);
    });
});

test.describe('high scores', () => {
    test('a first score is signed, kept, and found from the menu', async ({ page }) => {
        await open(page);
        await startFrozen(page);
        await finish(page, 1234);
        await expect(page.locator('#overlay-title')).toHaveText('Game Over');
        await expect(page.locator('#overlay-score')).toHaveText('1234 pts');
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Caleb');
        await page.keyboard.press('Enter');
        expect(await rows(page)).toEqual(['1 Caleb 1234 1']);
        await page.reload();
        await expect(page.locator('#best')).toHaveText('1234');
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-title')).toHaveText('High Scores');
        expect(await rows(page)).toEqual(['1 Caleb 1234 1']);
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Promised Land');
    });

    test('a full list keeps five: the new score goes in its place and the last drops out', async ({ page }) => {
        await open(page, FIVE);
        await startFrozen(page, 1);
        await finish(page, 3000);
        await page.locator('#name-input').fill('Joshua');
        await page.locator('#name-form button').click();
        expect(await rows(page)).toEqual(['1 Ada 5000 5', '2 Ben 4000 4', '3 Cy 3000 3', '4 Joshua 3000 1', '5 Di 2000 2']);
        await expect(page.locator('#scores .mine')).toContainText('Joshua');
    });

    test('a score below the five is not asked for a name, nor is nought', async ({ page }) => {
        await open(page, FIVE);
        await startFrozen(page);
        await finish(page, 1000);
        await expect(page.locator('#name-form')).toBeHidden();
        expect(await rows(page)).toHaveLength(5);
        await open(page, { 'promised-land-scores': '[]' });
        await startFrozen(page);
        await finish(page, 0);
        await expect(page.locator('#name-form')).toBeHidden();
    });

    test('a name is trimmed and cut to twelve letters, never run as HTML, and offered next time', async ({ page }) => {
        await open(page);
        await startFrozen(page);
        await finish(page, 50);
        await read(page, () => { nameInput.value = '  <b>Zelophehad</b>'; });
        await page.locator('#name-form button').click();
        await expect(page.locator('#scores tbody td').nth(1)).toHaveText('<b>Zelophehad'.slice(0, 12));
        await page.keyboard.press('Space');
        await finish(page, 60);
        await expect(page.locator('#name-input')).toHaveValue('<b>Zelophehad'.slice(0, 12));
    });

    test('an unsigned score is kept when the player goes straight on', async ({ page }) => {
        await open(page);
        await startFrozen(page);
        await finish(page, 700);
        await page.locator(START).click();
        expect(await read(page, () => [state, score])).toEqual(['running', 0]);
        expect(await read(page, () => loadScores())).toEqual([{ name: 'Friend', score: 700, land: 1 }]);
    });

    test('leaving from the pause screen ends the game and asks for a name', async ({ page }) => {
        await open(page);
        await startFrozen(page);
        await read(page, () => { score = 480; pauseGame(); });
        await page.locator('#btn-home').click();
        await expect(page.locator('#name-form')).toBeVisible();
        await page.waitForTimeout(SETTLE);
        await page.locator('#btn-home').click();
        expect(await read(page, () => [screen, state, loadScores().length])).toEqual(['menu', 'idle', 1]);
    });

    test('leaving after clearing a land offers the next one', async ({ page }) => {
        await open(page);
        await startFrozen(page);
        await clearLand(page);
        await page.waitForTimeout(SETTLE);
        await page.locator('#btn-home').click(); // a top five score: asks for a name first
        await page.waitForTimeout(SETTLE);
        await page.locator('#btn-home').click();
        await expect(page.locator('#pick-name')).toHaveText(/^2\. /);
    });

    test('closing the page in play keeps the score', async ({ page }) => {
        await open(page, { 'promised-land-name': 'Caleb' });
        await startFrozen(page);
        await read(page, () => { score = 900; });
        await page.reload();
        expect(await read(page, () => loadScores())).toEqual([{ name: 'Caleb', score: 900, land: 1 }]);
    });

    test('the best score of the first version is carried over', async ({ page }) => {
        await open(page, { 'qix-best': '48250' });
        await expect(page.locator('#best')).toHaveText('48250');
    });

    test('damaged saves are ignored', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        for (const bad of ['{', '7', 'null', '[null,3,{"name":4,"score":5,"land":1},{"name":"X","score":-5,"land":1},{"name":"Y","score":9,"land":40}]']) {
            await open(page, { 'promised-land-scores': bad, 'promised-land-reached': '99', 'qix-best': 'lots' });
            await expect(page.locator('#best')).toHaveText('0');
            await page.locator('#btn-scores').click();
            await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        }
        expect(errors).toEqual([]);
    });

    test('the game goes on without storage', async ({ page }) => {
        await page.addInitScript(() => {
            Storage.prototype.getItem = () => { throw new Error('blocked'); };
            Storage.prototype.setItem = () => { throw new Error('blocked'); };
        });
        await open(page);
        await startFrozen(page);
        await finish(page, 300);
        await page.keyboard.type('Ruth');
        await page.keyboard.press('Enter');
        expect(await rows(page)).toEqual(['1 Ruth 300 1']);
    });
});

test.describe('the screen', () => {
    for (const [w, h] of [[1280, 720], [1920, 1080], [800, 600], [700, 420], [360, 640]]) {
        test(`the whole game fits ${w}x${h}`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            await open(page);
            await page.keyboard.press('Space');
            await page.waitForTimeout(100);
            const box = await page.locator('#canvas').boundingBox();
            expect(box.width).toBeCloseTo(box.height, 0);
            expect(box.width).toBeGreaterThan(Math.min(w, h) * 0.5);
            const fits = await read(page, () => {
                const r = document.getElementById('game').getBoundingClientRect();
                return r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1;
            });
            expect(fits).toBe(true);
        });
    }

    test('the board is drawn with the screen’s own pixels', async ({ browser }) => {
        const page = await browser.newPage({ deviceScaleFactor: 2 });
        await open(page);
        await page.waitForTimeout(100);
        const [wide, shown] = await read(page, () => [canvas.width, canvas.getBoundingClientRect().width]);
        expect(wide).toBe(Math.round(shown * 2));
        await page.close();
    });

    test('every land draws in full, at any stage, without an error', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page);
        for (let n = 1; n <= 12; n++) {
            await startFrozen(page, n);
            await read(page, () => {
                setPlayerAt(...Object.values(farthestBoundaryPoint([{ x: 30, y: 30 }])));
                const way = DIRS.find(([dx, dy]) => canMove(dx, dy) && startsLine(dx, dy));
                if (way) { tryStep(...way); tryStep(...way); fire.active = true; }
                claimFlash.push({ cells: [1, 2, 3], life: 0.3 });
                deathFlash = 0.3;
                draw(1000);
            });
        }
        expect(errors).toEqual([]);
    });

    test('ground that is claimed is painted as such', async ({ page }) => {
        await open(page);
        await startFrozen(page);
        await isolate(page);
        const colour = () => read(page, () => {
            draw(0);
            const k = canvas.width / 600;
            return [...ctx.getImageData(Math.round(200 * k), Math.round(200 * k), 1, 1).data];
        });
        const before = await colour();
        await read(page, () => { setClaimed(19, 19, true); setClaimed(20, 20, true); setClaimed(20, 19, true); setClaimed(19, 20, true); });
        expect(await colour()).not.toEqual(before);
    });

    test('the clock runs by itself', async ({ page }) => {
        await open(page);
        await startFrozen(page);
        const before = await read(page, () => whirlwind.x + whirlwind.y);
        await read(page, () => { autoRun = true; });
        await expect.poll(() => read(page, () => whirlwind.x + whirlwind.y)).not.toBe(before);
    });
});
