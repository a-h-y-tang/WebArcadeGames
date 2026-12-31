// The page around the game: menus, high scores, saves, keys, window sizes.
const { test, expect } = require('@playwright/test');
const { GAME_URL, open, begin, arena, settle } = require('./helpers');

test.describe.configure({ mode: 'parallel' });
test.beforeEach(async ({ page }) => { await open(page); });
test.afterEach(async ({ page }) => { expect(page.errors).toEqual([]); });

const state = (page) => page.evaluate(() => window.eval('state'));
const finish = async (page, points) => {
    await page.evaluate((p) => { startGame(0); score = p; endGame(); }, points);
    await settle(page);
};
const LIST = [500, 400, 300, 200, 100].map((score, i) => ({ name: `P${i + 1}`, score, room: i + 1 }));
const save = (page, key, value) => page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, typeof value === 'string' ? value : JSON.stringify(value)]);

test.describe('menu', () => {
    test('names the game and its source, with no trademarked name left', async ({ page }) => {
        await expect(page).toHaveTitle('Doubting Castle');
        await expect(page.locator('#overlay-title')).toHaveText('Doubting Castle');
        await expect(page.locator('#overlay-sub')).toContainText('Bunyan');
        expect(await page.content()).not.toMatch(/berzerk|otto|robot|intruder/i);
    });

    test('Space starts, P pauses and resumes', async ({ page }) => {
        await page.keyboard.press('Space');
        expect(await state(page)).toBe('running');
        await expect(page.locator('#overlay')).toBeHidden();
        await page.keyboard.press('p');
        expect(await state(page)).toBe('paused');
        await expect(page.locator('#overlay-title')).toHaveText('Paused');
        await page.keyboard.press('p');
        expect(await state(page)).toBe('running');
    });

    test('nothing moves while paused', async ({ page }) => {
        await begin(page);
        expect(await page.evaluate(() => {
            setDir(1, 0);
            pauseGame();
            const before = JSON.stringify([player, doubts, roomTime]);
            step(1);
            return before === JSON.stringify([player, doubts, roomTime]);
        })).toBe(true);
    });

    test('any chamber reached can be chosen, and none beyond', async ({ page }) => {
        await expect(page.locator('#picker')).toBeHidden();
        await save(page, 'doubtingcastle-reached', '3');
        await page.reload();
        await expect(page.locator('#pick-name')).toContainText('3.');
        await page.locator('#btn-next').click({ force: true }); // it is aria-disabled
        await expect(page.locator('#pick-name')).toContainText('3.');
        await page.locator('#btn-prev').click();
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => room)).toBe(1);
        await expect(page.locator('#room')).toHaveText('2/12');
    });

    test('a new chamber shows its name and verse, tells screen readers, and is remembered', async ({ page }) => {
        await begin(page);
        const next = await page.evaluate(() => { exitRoom('right'); return CHAMBERS[1]; });
        await expect(page.locator('#verse')).toContainText(next.name);
        await expect(page.locator('#verse')).toContainText(next.ref);
        await expect(page.locator('#live')).toContainText(next.name);
        await page.reload();
        await expect(page.locator('#pick-name')).toContainText('2.');
    });

    test('the end is out in the morning, and leads back to the menu', async ({ page }) => {
        await arena(page, 11);
        await page.evaluate(() => { exitRoom('top'); });
        await expect(page.locator('#overlay-sub')).toContainText('Psalm 30:5');
        await settle(page);
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Doubting Castle');
    });

    test('after losing, the same chamber can be tried again', async ({ page }) => {
        await begin(page, 4);
        await page.evaluate(() => { score = 0; endGame(); });
        await settle(page);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, room, score, lives])).toEqual(['running', 4, 0, 3]);
    });
});

test.describe('high scores', () => {
    test('a first score is signed, kept, and found on the menu after a reload', async ({ page }) => {
        await finish(page, 730);
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Miriam');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tbody tr.mine')).toContainText('Miriam');
        await page.reload();
        await expect(page.locator('#best')).toHaveText('730');
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
        await expect(page.locator('#scores tbody tr')).toContainText('730');
    });

    test('only five are kept, best first; a sixth pushes the last out', async ({ page }) => {
        await save(page, 'doubtingcastle-scores', LIST);
        await page.reload();
        await page.evaluate(() => { autoStep = false; });
        await finish(page, 250);
        await page.keyboard.type('New');
        await page.keyboard.press('Enter');
        const rows = await page.locator('#scores tbody tr').allInnerTexts();
        expect(rows.map((r) => r.split('\t')[1])).toEqual(['P1', 'P2', 'P3', 'New', 'P4']);
    });

    test('a score below the fifth, or equal to it, or of nothing, asks for no name', async ({ page }) => {
        await finish(page, 0);
        await expect(page.locator('#name-form')).toBeHidden();
        await save(page, 'doubtingcastle-scores', LIST);
        for (const points of [50, 100]) {
            await finish(page, points);
            await expect(page.locator('#name-form')).toBeHidden();
            await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        }
    });

    test('a name is trimmed, cut to twelve letters and shown as plain text', async ({ page }) => {
        await finish(page, 100);
        await page.evaluate(() => { nameInput.value = '  <b>Zipporah the Second</b> '; });
        await page.locator('#name-form button').click();
        await expect(page.locator('#scores tbody td').nth(1)).toHaveText('<b>Zipporah');
        expect(await page.locator('#scores b').count()).toBe(0);
    });

    test('an unsigned score is kept when the player goes on', async ({ page }) => {
        await finish(page, 640);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => loadScores())).toMatchObject([{ score: 640, room: 1 }]);
        expect(await state(page)).toBe('running');
    });

    test('leaving half way, or closing the page, keeps the score', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { score = 90; pauseGame(); });
        await page.locator('#btn-home').click();
        expect(await page.evaluate(() => loadScores().map((s) => s.score))).toEqual([90]);
        await begin(page);
        await page.evaluate(() => { score = 120; });
        await page.reload();
        expect(await page.evaluate(() => loadScores().map((s) => s.score))).toEqual([120, 90]);
    });

    test('damaged saves are ignored', async ({ page }) => {
        for (const bad of ['{', 'null', '[null, 4, {"name":"x"}]', '[{"name":"x","score":-4,"room":1}]', '[{"name":"x","score":5,"room":99}]']) {
            await save(page, 'doubtingcastle-scores', bad);
            await save(page, 'doubtingcastle-reached', '99');
            await page.reload();
            await expect(page.locator('#best')).toHaveText('0');
            await expect(page.locator('#picker')).toBeHidden();
        }
    });

    test('the game plays and keeps scores for the visit when storage is blocked', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await page.goto(GAME_URL);
        await page.evaluate(() => { autoStep = false; });
        await finish(page, 70);
        await page.keyboard.type('Ana');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tbody tr')).toContainText('Ana');
    });
});

test.describe('keys', () => {
    test('arrows and letters walk, two at once on a slant', async ({ page }) => {
        await begin(page);
        for (const [keys, want] of [[['ArrowRight'], [1, 0]], [['w'], [0, -1]], [['a', 's'], [-1, 1]], [['ArrowLeft', 'ArrowRight'], [0, 0]]]) {
            for (const k of keys) await page.keyboard.down(k);
            expect(await page.evaluate(() => [player.dx, player.dy])).toEqual(want);
            for (const k of keys) await page.keyboard.up(k);
            expect(await page.evaluate(() => [player.dx, player.dy])).toEqual([0, 0]);
        }
    });

    test('Space speaks, and does not press a button left behind', async ({ page }) => {
        await page.locator('#btn-start').click();
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, shots.length])).toEqual(['running', 1]);
    });

    test('keys still held at the end do not start another game', async ({ page }) => {
        await begin(page);
        await page.keyboard.down('Space');
        await page.evaluate(() => { score = 0; endGame(); });
        await page.keyboard.down('Space'); // a repeat
        await page.keyboard.press('Space'); // a press too soon
        expect(await state(page)).toBe('over');
    });

    test('P held down pauses once', async ({ page }) => {
        await begin(page);
        await page.keyboard.down('p');
        await page.keyboard.down('p');
        expect(await state(page)).toBe('paused');
    });

    test('a key held from before the pause still walks after it, and one let go does not', async ({ page }) => {
        await begin(page);
        await page.keyboard.down('ArrowRight');
        await page.keyboard.press('p');
        await page.keyboard.up('ArrowRight');
        await page.keyboard.down('ArrowUp');
        await page.keyboard.press('p');
        expect(await page.evaluate(() => [state, player.dx, player.dy])).toEqual(['running', 0, -1]);
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        const press = (key) => page.evaluate((k) => {
            const e = new KeyboardEvent('keydown', { key: k, ctrlKey: true, bubbles: true, cancelable: true });
            document.body.dispatchEvent(e);
            return [e.defaultPrevented, state, player.dx];
        }, key);
        await begin(page);
        for (const k of ['a', 'd', 's', 'p']) expect(await press(k)).toEqual([false, 'running', 0]);
    });

    test('arrows scroll a long card, and do not scroll the page in play', async ({ page }) => {
        const taken = () => page.evaluate(() => {
            const e = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true });
            document.body.dispatchEvent(e);
            return e.defaultPrevented;
        });
        expect(await taken()).toBe(false);
        await begin(page);
        expect(await taken()).toBe(true);
    });

    test('letting go of A with Shift down stops him', async ({ page }) => {
        await begin(page);
        await page.keyboard.down('a');
        await page.keyboard.down('Shift');
        await page.keyboard.up('A');
        expect(await page.evaluate(() => player.dx)).toBe(0);
    });

    test('leaving the window pauses and lets go of every key', async ({ page }) => {
        await begin(page);
        await page.keyboard.down('ArrowLeft');
        await page.keyboard.down('Space');
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await page.evaluate(() => [state, player.dx, speaking])).toEqual(['paused', 0, false]);
    });
});

test('the whole game fits windows of many sizes', async ({ page }) => {
    for (const [width, height] of [[1280, 720], [800, 600], [1920, 1080], [600, 400], [360, 740], [1000, 320]]) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(120);
        const m = await page.evaluate(() => ({
            w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight,
            board: canvas.getBoundingClientRect().toJSON(),
        }));
        expect(m.w, `${width}×${height}`).toBeLessThanOrEqual(width);
        expect(m.h, `${width}×${height}`).toBeLessThanOrEqual(height);
        expect(m.board.height, `${width}×${height}`).toBeGreaterThan(Math.min(height, width * 0.75) * 0.65);
        expect(m.board.width / m.board.height).toBeCloseTo(4 / 3, 1);
    }
});

test('the board keeps its size from one chamber to the next', async ({ page }) => {
    await page.setViewportSize({ width: 420, height: 620 });
    await begin(page);
    const sizes = [];
    for (let i = 0; i < 12; i++) {
        await page.evaluate((n) => enterRoom(n, null), i);
        await page.waitForTimeout(40);
        sizes.push(await page.evaluate(() => [canvas.clientWidth, document.documentElement.scrollHeight <= innerHeight].join()));
    }
    expect(new Set(sizes).size).toBe(1);
    expect(sizes[0]).toContain('true');
});

test('every verse fits below the board on a narrow phone', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    const cut = await page.evaluate(() => CHAMBERS.filter((_, i) => {
        enterRoom(i, null);
        const line = document.getElementById('verse');
        return line.scrollHeight > line.clientHeight;
    }).map((c) => c.name));
    expect(cut).toEqual([]);
});

test('the figures above the board follow the game', async ({ page }) => {
    await arena(page);
    await page.evaluate(() => { loseHope(); score = 150; step(1 / 60); });
    await expect(page.locator('#lives')).toHaveText('2');
    await expect(page.locator('#score')).toHaveText('150');
    await expect(page.locator('#room')).toHaveText('1/12');
});

test('Giant Despair is announced before he comes', async ({ page }) => {
    await arena(page);
    await page.evaluate(() => { spawnDoubt('murmur', CELL * 2, CELL * 2).fireIn = 99; roomTime = 15.5; step(1 / 60); draw(0); });
    await expect(page.locator('#live')).toContainText('Giant Despair');
});

test('every chamber, kind and ending can be drawn', async ({ page }) => {
    await page.evaluate(() => {
        CHAMBERS.forEach((_, i) => {
            startGame(i);
            spawnGiant();
            spawnDoubt('old', CELL * 2, CELL * 2);
            speak();
            for (let t = 0; t < 3; t += 0.05) { grace = 1; step(0.05); draw(t * 1000); }
        });
        exitRoom('top');
        draw(0);
    });
    expect(await state(page)).toBe('won');
});
