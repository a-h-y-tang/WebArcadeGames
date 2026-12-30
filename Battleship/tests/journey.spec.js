// Menus, pausing, input, and what the browser remembers.
const { test, expect } = require('@playwright/test');
const { GAME_URL, SETTLE, open, startLaid, allButOne, win, finish } = require('./helpers');

const five = [500, 400, 300, 200, 100].map((score, i) => ({ name: `Hand ${i + 1}`, score, water: 1 }));
const saved = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);
const cell = async (page, id, r, c) => {
    const box = await page.locator(id).boundingBox();
    const f = await page.evaluate(([row, col]) => centreOf(row, col), [r, c]);
    return [box.x + box.width * f.x, box.y + box.height * f.y];
};

test('the menu tells the story, and Space or the button starts', async ({ page }) => {
    await open(page);
    await expect(page).toHaveTitle('A Draught of Fishes');
    await expect(page.locator('#overlay-title')).toHaveText('A Draught of Fishes');
    await expect(page.locator('#overlay-sub')).toContainText('Luke 5:10');
    await expect(page.locator('#picker')).toBeHidden();
    await page.keyboard.press('Space');
    await expect(page.locator('#overlay')).toBeHidden();
    await expect(page.locator('#level')).toHaveText('1/12');
    await page.reload();
    await page.locator('#btn-start').click();
    await expect(page.locator('#overlay')).toBeHidden();
});

test('leaving the window pauses', async ({ page }) => {
    await open(page);
    await startLaid(page);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    expect(await page.evaluate(() => state)).toBe('paused');
});

test('a top five score is signed, listed, and there from the menu after a reload', async ({ page }) => {
    await open(page);
    await startLaid(page);
    await finish(page, 1234);
    await expect(page.locator('#name-form')).toBeVisible();
    await page.locator('#name-input').fill('  Ruth   of Moab the gleaner ');
    await page.keyboard.press('Enter');
    await expect(page.locator('#scores tr.mine')).toHaveText('1Ruth of Moab12341');
    await page.reload();
    await expect(page.locator('#best')).toHaveText('1234');
    await page.locator('#btn-scores').click();
    await expect(page.locator('#scores tbody tr')).toHaveText(['1Ruth of Moab12341']);
    await page.locator('#btn-home').click();
    await expect(page.locator('#overlay-title')).toHaveText('A Draught of Fishes');
});

test('the last name is offered again', async ({ page }) => {
    await open(page, { 'battleship-name': 'Boaz' });
    await startLaid(page);
    await finish(page, 10);
    await expect(page.locator('#name-input')).toHaveValue('Boaz');
});

test('only the best five are kept, and an equal score comes after the older', async ({ page }) => {
    await open(page, { 'battleship-scores': five });
    await startLaid(page);
    await finish(page, 300);
    await page.locator('#name-input').fill('New');
    await page.keyboard.press('Enter');
    expect(JSON.parse(await saved(page, 'battleship-scores')).map((s) => s.name)).toEqual(['Hand 1', 'Hand 2', 'Hand 3', 'New', 'Hand 4']);
});

test('a score below the fifth, or of nothing, is not asked about', async ({ page }) => {
    await open(page, { 'battleship-scores': five });
    for (const points of [100, 0]) {
        await startLaid(page);
        await finish(page, points);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
    }
});

test('a name is shown as text, never as markup', async ({ page }) => {
    await open(page, { 'battleship-scores': [{ name: '<b>x</b>', score: 5, water: 1 }] });
    await page.locator('#btn-scores').click();
    await expect(page.locator('#scores tbody td').nth(1)).toHaveText('<b>x</b>');
});

test('a score nobody signs is kept, whether play goes on or the page closes', async ({ page }) => {
    await open(page, { 'battleship-name': 'Anna' });
    await startLaid(page);
    await finish(page, 50);
    await page.locator('#btn-start').click();
    expect(JSON.parse(await saved(page, 'battleship-scores'))).toEqual([{ name: 'Anna', score: 50, water: 1 }]);
    await page.evaluate(() => { score = 90; });
    await page.goto('about:blank');
    await page.goto(GAME_URL);
    expect(JSON.parse(await saved(page, 'battleship-scores')).map((s) => s.score)).toEqual([90, 50]);
});

test('leaving a paused game keeps its score, and the best is up to date at once', async ({ page }) => {
    await open(page);
    await startLaid(page);
    await page.evaluate(() => { score = 640; pauseGame(); });
    await page.locator('#btn-home').click();
    await expect(page.locator('#best')).toHaveText('640');
    await page.locator('#btn-scores').click();
    await expect(page.locator('#scores tbody tr')).toHaveText(['1Friend6401']);
});

test('closing the page just after the winning cast still counts the water', async ({ page }) => {
    for (const [n, kept] of [[1, 1], [12, 12]]) {
        await open(page);
        await page.evaluate(() => localStorage.clear());
        await page.reload();
        await startLaid(page, n);
        const last = await allButOne(page, 'theirs');
        const due = await page.evaluate(({ r, c }) => { act(r, c); return [state, waterPoints() + (level === 12 ? 1500 : 0)]; }, last);
        expect(due[0]).toBe('ending');
        await page.goto('about:blank');
        await page.goto(GAME_URL);
        expect(JSON.parse(await saved(page, 'battleship-scores'))).toEqual([{ name: 'Friend', score: due[1], water: kept }]);
    }
});

test('damaged saves are ignored', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await open(page, {
        'battleship-scores': [null, 7, { name: 'A', score: 'x', water: 1 }, { name: 'B', score: 5, water: 99 }, { name: 'Good', score: 9, water: 2 }],
        'battleship-reached': '999',
    });
    expect(await page.evaluate(() => [loadScores(), reached])).toEqual([[{ name: 'Good', score: 9, water: 2 }], 1]);
    await page.evaluate(() => localStorage.setItem('battleship-scores', '{oops'));
    await page.reload();
    expect(await page.evaluate(() => loadScores())).toEqual([]);
    expect(errors).toEqual([]);
});

test('the game plays on when the browser refuses storage', async ({ page }) => {
    await page.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('refused', 'SecurityError'); } });
    });
    await open(page);
    await startLaid(page);
    await finish(page, 77);
    await page.locator('#name-input').fill('Job');
    await page.keyboard.press('Enter');
    await expect(page.locator('#scores tbody tr')).toHaveText(['1Job771']);
});

test('keys still held when the game ends do not type a name or start again', async ({ page }) => {
    await open(page);
    await startLaid(page);
    await page.evaluate(() => { score = 60; endGame(); });
    await page.keyboard.press('d');
    await page.keyboard.press('Enter');
    await expect(page.locator('#name-form')).toBeVisible();
    await expect(page.locator('#name-input')).toHaveValue('');
});

test('P and the Menu button pause, and P goes on', async ({ page }) => {
    await open(page);
    await startLaid(page);
    await page.keyboard.press('p');
    await expect(page.locator('#overlay-title')).toHaveText('Paused');
    await page.keyboard.press('P');
    await expect(page.locator('#overlay')).toBeHidden();
    await page.locator('#btn-pause').click();
    await page.locator('#btn-start').click();
    expect(await page.evaluate(() => state)).toBe('casting');
});

test('finding every shoal opens the next water, and it can be started from the menu', async ({ page }) => {
    await open(page);
    await startLaid(page);
    await win(page);
    expect(await saved(page, 'battleship-reached')).toBe('2');
    await expect(page.locator('#overlay-sub')).toContainText('Mark 1:16');
    await page.keyboard.press('Space'); // left over from play: ignored
    expect(await page.evaluate(() => state)).toBe('cleared');
    await page.waitForTimeout(SETTLE);
    const before = await page.evaluate(() => score);
    await page.keyboard.press('Space');
    expect(await page.evaluate(() => [state, level, score])).toEqual(['placing', 2, before]);
    await page.reload();
    await expect(page.locator('#pick-name')).toContainText('2. ');
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('#pick-name')).toContainText('1. ');
    await page.keyboard.press('ArrowRight');
    await page.locator('#btn-start').click();
    expect(await page.evaluate(() => level)).toBe(2);
});

test('a water opened in another tab is not shut again', async ({ page }) => {
    await open(page);
    await startLaid(page);
    await page.evaluate(() => localStorage.setItem('battleship-reached', '6'));
    await win(page);
    expect(await saved(page, 'battleship-reached')).toBe('6');
});

test('a game can be played with the mouse alone', async ({ page }) => {
    await open(page);
    await page.locator('#btn-start').click();
    await page.evaluate(() => mine.rock.forEach((row) => row.fill(false)));
    await expect(page.locator('#btn-ready')).toHaveAttribute('aria-disabled', 'true');
    await page.mouse.click(...await cell(page, '#yours', 0, 0));
    expect(await page.evaluate(() => mine.shoals[0].cells.length)).toBe(4);
    await page.locator('#btn-turn').click();
    expect(await page.evaluate(() => along)).toBe(false);
    await page.locator('#btn-shuffle').click();
    await expect(page.locator('#btn-ready')).toHaveAttribute('aria-disabled', 'false');
    await page.locator('#btn-ready').click();
    await expect(page.locator('#btn-ready')).toBeHidden();
    await page.mouse.click(...await cell(page, '#theirs', 3, 4));
    expect(await page.evaluate(() => [theirs.cast[3][4], turn])).toEqual([true, 'them']);
});

test('a press can be moved before it is let go, and dropped off the board does nothing', async ({ page }) => {
    await open(page);
    await startLaid(page);
    await page.mouse.move(...await cell(page, '#theirs', 6, 6));
    await page.mouse.down();
    await page.mouse.move(2, 2);
    await page.mouse.up();
    expect(await page.evaluate(() => theirs.cast.flat().some(Boolean))).toBe(false);
    await page.mouse.move(...await cell(page, '#theirs', 6, 6));
    await page.mouse.down();
    await page.mouse.move(...await cell(page, '#theirs', 6, 5));
    await page.mouse.up();
    expect(await page.evaluate(() => [theirs.cast[6][6], theirs.cast[6][5]])).toEqual([false, true]);
});

test('a game can be played with the keys alone', async ({ page }) => {
    await open(page);
    await page.keyboard.press('Space');
    await page.evaluate(() => mine.rock.forEach((row) => row.fill(false)));
    await page.evaluate(() => { cursor = { r: 0, c: 0 }; });
    await page.keyboard.press('r');
    await page.keyboard.press('Enter');
    expect(await page.evaluate(() => mine.grid[3][0])).toBe(0);
    for (let i = 0; i < 3; i++) {
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Space');
    }
    expect(await page.evaluate(() => hand)).toBe(-1);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter'); // on open water with every shoal laid: ready
    expect(await page.evaluate(() => state)).toBe('casting');
    await page.evaluate(() => { cursor = { r: 0, c: 0 }; });
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp'); // stays on the board
    await page.keyboard.press('d');
    await page.keyboard.press('Space');
    expect(await page.evaluate(() => theirs.cast[0][1])).toBe(true);
});

test('pausing from the focused Menu button leaves Space for Resume', async ({ page }) => {
    await open(page);
    await startLaid(page);
    await page.locator('#btn-pause').focus();
    await page.keyboard.press('Space');
    expect(await page.evaluate(() => state)).toBe('paused');
    await page.keyboard.press('Space');
    expect(await page.evaluate(() => state)).toBe('casting');
});

test('the square aimed at with the keys is said for a screen reader', async ({ page }) => {
    await open(page);
    await startLaid(page);
    await page.evaluate(() => { castAt(theirs, 0, 0); cursor = { r: 0, c: 1 }; });
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('#live')).toHaveText('A1, a fish');
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('#live')).toHaveText('A2');
});

test('what happened is said in words', async ({ page }) => {
    await open(page);
    await startLaid(page);
    await page.evaluate(() => act(7, 7));
    await expect(page.locator('#say')).toContainText('H8');
    await expect(page.locator('#say')).toHaveAttribute('role', 'status');
});

test('the shoals still to find are listed, and struck off as they are found', async ({ page }) => {
    await open(page);
    await startLaid(page);
    await expect(page.locator('#theirs-left i')).toHaveCount(4);
    await page.evaluate(() => { for (let c = 0; c < 4; c++) castAt(theirs, 0, c); updateHud(); });
    await expect(page.locator('#theirs-left i.found')).toHaveCount(1);
    await expect(page.locator('#theirs-left')).toHaveAttribute('aria-label', 'Shoals left: 3, 3, 2');
});

test('the game fits windows of every shape without scrolling', async ({ page }) => {
    await open(page);
    for (const n of [1, 12]) {
        for (const [width, height] of [[1280, 720], [1920, 1080], [500, 900], [900, 420], [360, 640], [1024, 768]]) {
            await page.setViewportSize({ width, height });
            await page.evaluate((k) => startGame(k), n);
            for (const phase of ['placing', 'casting']) {
                if (phase === 'casting') await page.evaluate(() => { shuffleMine(); ready(); });
                await page.waitForTimeout(80);
                const where = `${width}×${height} ${phase} ${n}`;
                const m = await page.evaluate((id) => {
                    const box = (el) => { const b = el.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom, b.width]; };
                    return {
                        boards: [...document.querySelectorAll('canvas')].filter((c) => c.offsetWidth).map(box),
                        main: box(document.querySelector(id)),
                        sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
                    };
                }, phase === 'placing' ? '#yours' : '#theirs');
                expect(m.sw, where).toBeLessThanOrEqual(width);
                expect(m.sh, where).toBeLessThanOrEqual(height);
                for (const [l, t, r, b] of m.boards) {
                    expect(Math.min(l, t), where).toBeGreaterThanOrEqual(0);
                    expect(r, where).toBeLessThanOrEqual(width);
                    expect(b, where).toBeLessThanOrEqual(height);
                }
                expect(m.main[4], where).toBeGreaterThan(Math.min(width, height) * 0.6);
            }
        }
    }
});
