// The page round the board: menus, keys, high scores, what is saved, and fitting the screen.
const { test, expect } = require('@playwright/test');
const { SETTLE, open, read, startFrozen, ticks, clearCoast, finish } = require('./helpers');

const START = '#btn-start';
const rows = (page) => page.locator('#scores tbody tr').allInnerTexts().then((all) => all.map((r) => r.split(/\s+/).filter(Boolean).join(' ')));
const SCORES = (...list) => ({ 'proud-waves-scores': JSON.stringify(list.map(([name, score, coast]) => ({ name, score, coast }))) });
const FIVE = SCORES(['Ada', 5000, 5], ['Ben', 4000, 4], ['Cy', 3000, 3], ['Di', 2000, 2], ['Eve', 1000, 1]);

test.describe('the menu', () => {
    test('says what the game is and how to start', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('Proud Waves');
        await expect(page.locator('#overlay-title')).toHaveText('Proud Waves');
        await expect(page.locator('#overlay-sub')).toContainText('Job 38:11');
        await expect(page.locator('#overlay-goal')).toContainText('75%');
        await expect(page.locator('#overlay-help')).toContainText(/space/i);
        await expect(page.locator('#controls-hint')).toContainText(/bank/i);
        expect(await read(page, () => state)).toBe('idle');
        await expect(page.locator('#coast')).toHaveText('1/12');
    });

    for (const key of ['Space', 'Enter']) {
        test(`${key} starts the game`, async ({ page }) => {
            await open(page);
            await page.keyboard.press(key);
            expect(await read(page, () => state)).toBe('running');
            await expect(page.locator('#overlay')).toBeHidden();
        });
    }

    test('a movement key starts the game and sets off', async ({ page }) => {
        await open(page, { 'proud-waves-reached': '3' });
        await page.keyboard.press('ArrowDown');
        expect(await read(page, () => [state, coast])).toEqual(['running', 3]);
        await ticks(page, 2);
        expect(await read(page, () => player.y)).toBe(2);
    });

    test('the Start button starts the game; a click beside it does not', async ({ page }) => {
        await open(page);
        await page.mouse.click(5, 5);
        expect(await read(page, () => state)).toBe('idle');
        await page.locator(START).click();
        expect(await read(page, () => state)).toBe('running');
    });

    test('any coast reached can be chosen, by button or arrow key', async ({ page }) => {
        await open(page, { 'proud-waves-reached': '3' });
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
        expect(await read(page, () => [state, coast])).toEqual(['running', 2]);
    });

    test('with one coast open there is nothing to choose', async ({ page }) => {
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
        const where = () => read(page, () => waves.map((w) => [w.x, w.y]));
        const before = await where();
        await ticks(page, 20);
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

    test('a mouse drag steers, but not once the button is up, wherever it was let go', async ({ page }) => {
        await open(page);
        await startFrozen(page);
        const waiting = (buttons, x) => read(page, ([held, to]) => {
            window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, pointerType: 'mouse', buttons: held, clientX: to, clientY: 300 }));
            return turns.length;
        }, [buttons, x]);
        await read(page, () => canvas.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, pointerType: 'mouse', buttons: 1, clientX: 300, clientY: 300 })));
        expect(await waiting(1, 340)).toBe(1);
        expect(await waiting(0, 240)).toBe(1); // let go outside the window: no pointerup came
        expect(await waiting(1, 140)).toBe(1); // and that drag is over
    });

    test('leaving the window pauses', async ({ page }) => {
        await open(page);
        await startFrozen(page);
        await read(page, () => window.dispatchEvent(new Event('blur')));
        expect(await read(page, () => state)).toBe('paused');
    });

    test('a browser shortcut neither steers nor restarts', async ({ page }) => {
        await open(page);
        await startFrozen(page);
        await read(page, () => {
            score = 40;
            for (const code of ['KeyS', 'KeyR', 'KeyP']) document.dispatchEvent(new KeyboardEvent('keydown', { code, ctrlKey: true, bubbles: true }));
        });
        await ticks(page, 2);
        expect(await read(page, () => [player.y, score, state])).toEqual([0, 40, 'running']);
    });

    test('R starts again from the coast the game began on, and keeps the score', async ({ page }) => {
        await open(page, { 'proud-waves-reached': '5', 'proud-waves-name': 'Jonah' });
        await startFrozen(page, 4);
        await read(page, () => { nextCoast(); score = 300; lives = 1; });
        await page.keyboard.press('r');
        expect(await read(page, () => [state, coast, score, lives])).toEqual(['running', 4, 0, 3]);
        expect(await read(page, () => loadScores())).toEqual([{ name: 'Jonah', score: 300, coast: 5 }]);
    });

    test('the pause screen can start again too', async ({ page }) => {
        await open(page);
        await startFrozen(page);
        await read(page, () => { lives = 1; pauseGame(); });
        await page.locator('#btn-again').click();
        expect(await read(page, () => [state, lives])).toEqual(['running', 3]);
    });

    test('Space still held when play stops does not skip the result', async ({ page }) => {
        await open(page);
        await startFrozen(page);
        await page.keyboard.down('Space');
        await read(page, () => { lives = 1; loseLife('wave'); });
        await page.waitForTimeout(SETTLE);
        await page.keyboard.down('Space'); // the keyboard's own repeat
        expect(await read(page, () => state)).toBe('over');
        await page.keyboard.up('Space');
        await page.keyboard.press('Space');
        expect(await read(page, () => [state, score, lives])).toEqual(['running', 0, 3]);
    });
});

test.describe('clearing a coast', () => {
    test('shows its verse and the points, and Space goes on', async ({ page }) => {
        await open(page);
        await startFrozen(page);
        await clearCoast(page);
        const total = await read(page, () => score);
        expect(total).toBe(28 * 34);
        await expect(page.locator('#overlay-score')).toHaveText(`${total} pts`);
        await expect(page.locator('#overlay-sub')).toContainText('Genesis 14:3');
        await expect(page.locator(START)).toContainText('The Red Sea');
        await page.waitForTimeout(SETTLE);
        await page.keyboard.press('Space');
        expect(await read(page, () => [state, coast, score])).toEqual(['running', 2, total]);
    });

    test('the coasts reached are remembered', async ({ page }) => {
        await open(page);
        await startFrozen(page);
        await clearCoast(page);
        await page.reload();
        await expect(page.locator('#pick-name')).toHaveText(/^2\. The Red Sea/);
    });

    test('the last coast wins the game, and the first is offered again', async ({ page }) => {
        await open(page, { 'proud-waves-reached': '12', 'proud-waves-name': 'Lydia' });
        await startFrozen(page, 12);
        await clearCoast(page);
        await expect(page.locator('#overlay-sub')).toContainText('Revelation 21:1');
        await expect(page.locator('#name-form')).toBeVisible();
        await page.waitForTimeout(SETTLE);
        await page.locator(START).click();
        expect(await read(page, () => coast)).toBe(1);
        expect(await read(page, () => loadScores()[0])).toMatchObject({ name: 'Lydia', coast: 12 });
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
        await page.keyboard.type('Jonah');
        await page.keyboard.press('Enter');
        expect(await rows(page)).toEqual(['1 Jonah 1234 1']);
        await page.reload();
        await expect(page.locator('#best')).toHaveText('1234');
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-title')).toHaveText('High Scores');
        expect(await rows(page)).toEqual(['1 Jonah 1234 1']);
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Proud Waves');
    });

    test('a full list keeps five: the new score goes in its place and the last drops out', async ({ page }) => {
        await open(page, FIVE);
        await startFrozen(page, 1);
        await finish(page, 3000);
        await page.locator('#name-input').fill('Hiram');
        await page.locator('#name-form button').click();
        expect(await rows(page)).toEqual(['1 Ada 5000 5', '2 Ben 4000 4', '3 Cy 3000 3', '4 Hiram 3000 1', '5 Di 2000 2']);
        await expect(page.locator('#scores .mine')).toContainText('Hiram');
    });

    test('a score below the five is not asked for a name, nor is nought', async ({ page }) => {
        await open(page, FIVE);
        await startFrozen(page);
        await finish(page, 1000);
        await expect(page.locator('#name-form')).toBeHidden();
        expect(await rows(page)).toHaveLength(5);
        await open(page, { 'proud-waves-scores': '[]' });
        await startFrozen(page);
        await finish(page, 0);
        await expect(page.locator('#name-form')).toBeHidden();
    });

    test('a name is trimmed and cut to twelve letters, never run as HTML, and offered next time', async ({ page }) => {
        await open(page);
        await startFrozen(page);
        await finish(page, 50);
        await read(page, () => { nameInput.value = '  <b>Nebuchadnezzar</b>'; });
        await page.locator('#name-form button').click();
        await expect(page.locator('#scores tbody td').nth(1)).toHaveText('<b>Nebuchadnezzar'.slice(0, 12));
        await page.keyboard.press('Space');
        await finish(page, 60);
        await expect(page.locator('#name-input')).toHaveValue('<b>Nebuchadnezzar'.slice(0, 12));
    });

    test('an unsigned score is kept when the player goes straight on', async ({ page }) => {
        await open(page);
        await startFrozen(page);
        await finish(page, 700);
        await page.locator(START).click();
        expect(await read(page, () => [state, score])).toEqual(['running', 0]);
        expect(await read(page, () => loadScores())).toEqual([{ name: 'Friend', score: 700, coast: 1 }]);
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

    test('leaving after clearing a coast offers the next one', async ({ page }) => {
        await open(page);
        await startFrozen(page);
        await clearCoast(page);
        await page.waitForTimeout(SETTLE);
        await page.locator('#btn-home').click(); // a top five score: asks for a name first
        await page.waitForTimeout(SETTLE);
        await page.locator('#btn-home').click();
        await expect(page.locator('#pick-name')).toHaveText(/^2\. /);
    });

    test('closing the page in play keeps the score', async ({ page }) => {
        await open(page, { 'proud-waves-name': 'Jonah' });
        await startFrozen(page);
        await read(page, () => { score = 900; });
        await page.reload();
        expect(await read(page, () => loadScores())).toEqual([{ name: 'Jonah', score: 900, coast: 1 }]);
    });

    test('the best score of the first version is carried over', async ({ page }) => {
        await open(page, { 'xonix-best': '48250' });
        await expect(page.locator('#best')).toHaveText('48250');
    });

    test('damaged saves are ignored', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        for (const bad of ['{', '7', 'null', '[null,3,{"name":4,"score":5,"coast":1},{"name":"X","score":-5,"coast":1},{"name":"Y","score":9,"coast":40}]']) {
            await open(page, { 'proud-waves-scores': bad, 'proud-waves-reached': '99', 'xonix-best': 'lots' });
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
            expect(box.width / box.height).toBeCloseTo(4 / 3, 1);
            expect(Math.max(box.width / w, box.height / h)).toBeGreaterThan(0.65);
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
        expect(Math.abs(wide - shown * 2)).toBeLessThan(0.5);
        expect(wide % 40).toBe(0); // whole pixels to a cell, so no seams
        await page.close();
    });

    test('every coast draws in full, at any stage, without an error', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page);
        for (let n = 1; n <= 12; n++) {
            await startFrozen(page, n);
            await read(page, () => {
                movePlayer(0, 1);
                movePlayer(0, 1);
                claimFlash = { cells: [[3, 3], [4, 3]], left: 0.3 };
                lossFlash = 0.3;
                draw(1000);
            });
        }
        expect(errors).toEqual([]);
    });

    test('sea that is claimed is painted as land', async ({ page }) => {
        await open(page);
        await startFrozen(page);
        const green = () => read(page, () => {
            claimFlash = null;
            draw(0);
            const size = canvas.width / 40;
            const { data } = ctx.getImageData(size * 3, size * 15, size * 2, size * 10);
            let [g, b] = [0, 0];
            for (let i = 0; i < data.length; i += 4) { g += data[i + 1]; b += data[i + 2]; }
            return g > b;
        });
        expect(await green()).toBe(false);
        await clearCoast(page);
        expect(await green()).toBe(false); // the wave's side is still sea
        await read(page, () => { waves = []; closeBank(); });
        expect(await green()).toBe(true);
    });

    test('the clock runs by itself', async ({ page }) => {
        await open(page);
        await startFrozen(page);
        const at = () => read(page, () => waves[0].x);
        const before = await at();
        await read(page, () => { autoRun = true; });
        await expect.poll(at).not.toBe(before);
    });
});
