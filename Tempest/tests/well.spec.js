// The page around the game: menus, high scores, saves, keys, mouse, window sizes.
const { test, expect } = require('@playwright/test');
const { GAME_URL, open, begin, settle } = require('./helpers');

test.describe.configure({ mode: 'parallel' });
test.beforeEach(async ({ page }) => { await open(page); });
test.afterEach(async ({ page }) => { expect(page.errors).toEqual([]); });

const state = (page) => page.evaluate(() => window.eval('state'));
const finish = async (page, points) => {
    await page.evaluate((p) => { startGame(0); score = p; endGame(); }, points);
    await settle(page);
};
const LIST = [500, 400, 300, 200, 100].map((score, i) => ({ name: `P${i + 1}`, score, well: i + 1 }));
const save = (page, key, value) => page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, typeof value === 'string' ? value : JSON.stringify(value)]);

test.describe('menu', () => {
    test('names the game and its verse, with no trademarked title left', async ({ page }) => {
        await expect(page).toHaveTitle('Spring Up, O Well');
        await expect(page.locator('#overlay-title')).toHaveText('Spring Up, O Well');
        await expect(page.locator('#overlay-sub')).toContainText('Numbers 21:17');
        expect(await page.content()).not.toMatch(/tempest|blaster|zapper|flipper/i);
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

    test('any well reached can be chosen, and none beyond', async ({ page }) => {
        await expect(page.locator('#picker')).toBeHidden();
        await save(page, 'springup-reached', '3');
        await page.reload();
        await expect(page.locator('#pick-name')).toContainText('3.');
        await page.locator('#btn-next').click({ force: true }); // it is aria-disabled
        await expect(page.locator('#pick-name')).toContainText('3.');
        await page.locator('#btn-prev').click();
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => well)).toBe(1);
        await expect(page.locator('#well')).toHaveText('2/12');
    });

    test('a cleared well shows its verse and leads to the next', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { clearWell(); step(16); });
        await expect(page.locator('#overlay-sub')).toContainText('Genesis');
        await settle(page);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, well])).toEqual(['running', 1]);
    });

    test('strength is said to return only when some does', async ({ page }) => {
        for (const [strength, says] of [[2, true], [3, false]]) {
            await begin(page);
            await page.evaluate((n) => { lives = n; clearWell(); step(16); }, strength);
            await expect(page.locator('#overlay-help')).toContainText('Spring unused: +100.');
            expect((await page.locator('#overlay-help').textContent()).includes('strength returns')).toBe(says);
        }
    });

    test('a strike and the rising water are told to screen readers', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { struck(); });
        await expect(page.locator('#live')).toHaveText('Struck. Strength 2.');
        await page.keyboard.press('z');
        await expect(page.locator('#live')).toHaveText('The well springs up.');
        await expect(page.locator('#spring')).toHaveText('0');
    });

    test('the end tells of living water', async ({ page }) => {
        await begin(page, 11);
        await page.evaluate(() => { clearWell(); step(16); });
        await expect(page.locator('#overlay-sub')).toContainText('everlasting life');
        await settle(page);
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Spring Up, O Well');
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
        await save(page, 'springup-scores', LIST);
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
        await save(page, 'springup-scores', LIST);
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
        expect(await page.evaluate(() => loadScores())).toMatchObject([{ score: 640, well: 1 }]);
        expect(await state(page)).toBe('running');
    });

    test('leaving a game half way, or closing the page, keeps its score', async ({ page }) => {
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
        for (const bad of ['{', 'null', '[null, 4, {"name":"x"}]', '[{"name":"x","score":-4,"well":1}]', '[{"name":"x","score":5,"well":99}]']) {
            await save(page, 'springup-scores', bad);
            await save(page, 'springup-reached', '99');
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
    test('keys still held when the game ends do not start another', async ({ page }) => {
        await begin(page);
        await page.keyboard.down('Space');
        await page.evaluate(() => { score = 0; endGame(); });
        await page.keyboard.down('Space'); // a repeat
        await page.keyboard.press('ArrowLeft');
        expect(await state(page)).toBe('over');
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        const press = (key) => page.evaluate((k) => {
            const e = new KeyboardEvent('keydown', { key: k, ctrlKey: true, bubbles: true, cancelable: true });
            document.body.dispatchEvent(e);
            return [e.defaultPrevented, state];
        }, key);
        for (const k of ['a', 'd', 'p']) expect(await press(k)).toEqual([false, 'idle']);
        await begin(page);
        expect(await press('p')).toEqual([false, 'running']);
    });

    test('letting go of A with Shift down stops the keeper', async ({ page }) => {
        await begin(page);
        await page.keyboard.down('a');
        await page.keyboard.down('Shift');
        await page.keyboard.up('A');
        expect(await page.evaluate(() => steering())).toBe(0);
    });

    test('leaving the window pauses and lets go of every key', async ({ page }) => {
        await begin(page);
        await page.keyboard.down('ArrowLeft');
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await page.evaluate(() => [state, steering()])).toEqual(['paused', 0]);
    });

    test('Space pours and does not press a button left behind', async ({ page }) => {
        await page.locator('#btn-start').click();
        await page.keyboard.press('Space');
        await page.evaluate(() => step(1));
        expect(await page.evaluate(() => [state, splashes.length])).toEqual(['running', 1]);
    });
});

test('with the mouse held on the well the keeper runs to that lane and pours', async ({ page }) => {
    await begin(page);
    const box = await page.locator('#canvas').boundingBox();
    const at = await page.evaluate(() => { const p = pointAt(6, 1); return [p.x / WIDTH, p.y / HEIGHT]; });
    await page.mouse.move(box.x + box.width * at[0], box.y + box.height * at[1]);
    await page.mouse.down();
    const got = await page.evaluate(() => {
        let poured = false;
        for (let i = 0; i < 60; i++) { step(16); poured = poured || splashes.length > 0; }
        return [keeper.lane, poured];
    });
    expect(got).toEqual([6, true]);
    await page.mouse.up();
    expect(await page.evaluate(() => holds.size)).toBe(0);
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
        expect(m.board.height).toBeGreaterThan(Math.min(height, width) * 0.6);
        expect(m.board.width / m.board.height).toBeCloseTo(1, 1);
    }
});

test('the name and tip of a well are shown as it begins, and every tip fits', async ({ page }) => {
    const got = await page.evaluate(() => WELLS.map((w, i) => {
        const shown = [];
        const real = ctx.fillText;
        ctx.fillText = (text) => shown.push([text, ctx.measureText(text).width]);
        startGame(i);
        draw();
        const early = shown.splice(0);
        nextOut = Infinity;
        for (let t = 0; t < TIP_MS; t += 16) step(16);
        draw();
        ctx.fillText = real;
        return [early.map(([t]) => t).join(' ') === `${w.name} ${w.tip}`, Math.max(...early.map(([, x]) => x)) < 540, shown.length];
    }));
    for (const g of got) expect(g).toEqual([true, true, 0]);
});

test('the figures above the well follow the game', async ({ page }) => {
    await begin(page);
    await page.evaluate(() => { spawn('beetle', keeper.lane, 0.999); step(16); step(16); });
    await expect(page.locator('#lives')).toHaveText('2');
    await expect(page.locator('#well')).toHaveText('1/12');
});

test('every well, every creature and the rising water can be drawn', async ({ page }) => {
    await page.evaluate(() => {
        WELLS.forEach((w, i) => {
            startGame(i);
            Object.keys(KINDS).forEach((kind, k) => spawn(kind, k * 2, 0.2 * k));
            for (let t = 0; t < 4000; t += 16) {
                grace = 1000;
                if (t === 2000) springUp();
                step(16);
                if (t % 160 === 0) draw(t);
            }
        });
        clearWell();
        step(16);
        draw(0);
    });
    expect(await state(page)).toBe('won');
});

test.describe('found in review', () => {
    const hide = (page, hidden) => page.evaluate((h) => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
        document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    const scores = (page) => page.evaluate(() => loadScores().map((s) => [s.name, s.score, s.well]));
    /** Opens the page again as after a browser that was killed: no pagehide was sent. */
    const reopen = async (page) => {
        await page.evaluate(() => window.addEventListener('pagehide', (e) => e.stopImmediatePropagation(), { capture: true }));
        await page.evaluate(() => { state = 'idle'; }); // pagehide then has nothing to keep
        await page.reload();
    };

    test('wells opened in another tab stay open', async ({ page }) => {
        await begin(page);
        await save(page, 'springup-reached', '8');
        await page.evaluate(() => { clearWell(); step(16); });
        expect(await page.evaluate(() => [reached, loadReached()])).toEqual([8, 8]);
    });

    test('a game in the background keeps its score if the browser is closed', async ({ page }) => {
        await save(page, 'springup-name', 'Leah');
        await begin(page, 2);
        await page.evaluate(() => { score = 340; });
        await hide(page, true);
        await reopen(page);
        expect(await scores(page)).toEqual([['Leah', 340, 3]]);
        await page.reload();
        expect(await scores(page)).toHaveLength(1);
    });

    test('and counts once if the player comes back and goes on', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { score = 340; });
        await hide(page, true);
        await hide(page, false);
        await page.evaluate(() => { resumeGame(); score = 500; endGame(); });
        await settle(page);
        await hide(page, true); // while the name is asked for
        await hide(page, false);
        await page.keyboard.type('Dinah');
        await page.keyboard.press('Enter');
        await page.reload();
        expect(await scores(page)).toEqual([['Dinah', 500, 1]]);
    });

    test('a damaged kept score is ignored', async ({ page }) => {
        for (const bad of ['{', 'null', '{"score":-1,"well":1}', '{"score":50,"well":40}', '{"score":"9","well":1}']) {
            await save(page, 'springup-unsigned', bad);
            await page.reload();
            expect(await scores(page)).toEqual([]);
        }
    });

    test('any arrow key starts the game, and a tap of it does not move the keeper', async ({ page }) => {
        for (const key of ['ArrowUp', 'ArrowDown', 'ArrowRight']) {
            await page.reload();
            await page.evaluate(() => { autoStep = false; });
            await page.keyboard.down(key);
            const got = await page.evaluate(() => { for (let i = 0; i < 6; i++) step(16); return [state, keeper.lane]; });
            await page.keyboard.up(key);
            expect(got, key).toEqual(['running', 0]);
        }
    });

    test('a click shorter than a frame still moves the keeper a lane and pours', async ({ page }) => {
        await begin(page);
        const box = await page.locator('#canvas').boundingBox();
        const at = await page.evaluate(() => { const p = pointAt(4, 1); return [p.x / WIDTH, p.y / HEIGHT]; });
        await page.mouse.click(box.x + box.width * at[0], box.y + box.height * at[1]);
        expect(await page.evaluate(() => [keeper.lane, splashes.length, holds.size])).toEqual([1, 1, 0]);
    });
});
