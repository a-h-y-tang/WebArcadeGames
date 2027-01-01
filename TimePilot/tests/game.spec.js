// The page around the game: menus, high scores, saves, keys, window sizes.
const { test, expect } = require('@playwright/test');
const { GAME_URL, open, begin, field, settle } = require('./helpers');

test.describe.configure({ mode: 'parallel' });
test.beforeEach(async ({ page }) => { await open(page); });
test.afterEach(async ({ page }) => { expect(page.errors).toEqual([]); });

const state = (page) => page.evaluate(() => window.eval('state'));
const finish = async (page, points) => {
    await page.evaluate((p) => { startGame(0); score = p; endGame(); }, points);
    await settle(page);
};
const LIST = [500, 400, 300, 200, 100].map((score, i) => ({ name: `P${i + 1}`, score, meadow: i + 1 }));
const save = (page, key, value) => page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, typeof value === 'string' ? value : JSON.stringify(value)]);

test.describe('menu', () => {
    test('names the game and its verse, with no trademarked name left', async ({ page }) => {
        await expect(page).toHaveTitle('Honey out of the Rock');
        await expect(page.locator('#overlay-title')).toHaveText('Honey out of the Rock');
        await expect(page.locator('#overlay-sub')).toContainText('Psalm 81:16');
        expect(await page.content()).not.toMatch(/time ?pilot|biplane|saucer|parachute/i);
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
            steer.turn = 1;
            pauseGame();
            const before = JSON.stringify([bee, foes, young]);
            step(DT);
            return before === JSON.stringify([bee, foes, young]);
        })).toBe(true);
    });

    test('any meadow reached can be chosen, and none beyond', async ({ page }) => {
        await expect(page.locator('#picker')).toBeHidden();
        await save(page, 'honeyrock-reached', '3');
        await page.reload();
        await expect(page.locator('#pick-name')).toContainText('3.');
        await page.locator('#btn-next').click({ force: true }); // it is aria-disabled
        await expect(page.locator('#pick-name')).toContainText('3.');
        await page.locator('#btn-prev').click();
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => meadow)).toBe(1);
        await expect(page.locator('#meadow')).toHaveText('2/12');
    });

    test('a new meadow shows its name and verse, tells screen readers, and is remembered', async ({ page }) => {
        await begin(page);
        const next = await page.evaluate(() => { finishMeadow(); return MEADOWS[1]; });
        await expect(page.locator('#verse')).toContainText(next.name);
        await expect(page.locator('#verse')).toContainText(next.ref);
        await expect(page.locator('#live')).toContainText(next.name);
        await page.reload();
        await expect(page.locator('#pick-name')).toContainText('2.');
    });

    test('the last meadow leads back to the menu', async ({ page }) => {
        await field(page, 11);
        await page.evaluate(() => { finishMeadow(); });
        await expect(page.locator('#overlay-sub')).toContainText('Psalm 119:103');
        await settle(page);
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Honey out of the Rock');
    });

    test('going back to the menu leaves nothing of the last game behind it', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { spawnFoe(0); blow(foes[0]); spawnYoung(); throwPollen(); loseBee(); brought = 2; pauseGame(); });
        await page.locator('#btn-home').click();
        expect(await page.evaluate(() => [foes, gusts, young, pollen, puffs].map((l) => l.length).concat(brought, bee.x)))
            .toEqual([0, 0, 0, 0, 0, 0, 0]);
    });

    test('after losing, the same meadow can be tried again', async ({ page }) => {
        await begin(page, 4);
        await page.evaluate(() => { score = 0; endGame(); });
        await settle(page);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, meadow, score, lives])).toEqual(['running', 4, 0, 3]);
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
        await save(page, 'honeyrock-scores', LIST);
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
        await save(page, 'honeyrock-scores', LIST);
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
        expect(await page.evaluate(() => loadScores())).toMatchObject([{ score: 640, meadow: 1 }]);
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
        for (const bad of ['{', 'null', '[null, 4, {"name":"x"}]', '[{"name":"x","score":-4,"meadow":1}]', '[{"name":"x","score":5,"meadow":99}]']) {
            await save(page, 'honeyrock-scores', bad);
            await save(page, 'honeyrock-reached', '99');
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
    test('arrows or A and D turn, and both at once cancel', async ({ page }) => {
        await begin(page);
        const turn = () => page.evaluate(() => steer.turn);
        for (const [keys, want] of [
            [['ArrowLeft'], -1], [['ArrowRight'], 1], [['a'], -1], [['d'], 1], [['a', 'ArrowRight'], 0], [['d', 'ArrowRight'], 1],
        ]) {
            for (const k of keys) await page.keyboard.down(k);
            expect(await turn(), keys.join('+')).toBe(want);
            await page.keyboard.up(keys[0]);
            expect(await turn(), `${keys.join('+')} less the first`).toBe(keys[1] ? 1 : 0);
            for (const k of keys.slice(1)) await page.keyboard.up(k);
            expect(await turn()).toBe(0);
        }
    });

    test('Space throws pollen for as long as it is held, and at least once however quick the press', async ({ page }) => {
        await begin(page);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [pollen.length, steer.pollen])).toEqual([1, false]);
        await page.keyboard.down('Space');
        expect(await page.evaluate(() => { for (let i = 0; i < 60; i++) step(DT); return pollen.length; })).toBeGreaterThan(2);
        await page.keyboard.up('Space');
        expect(await page.evaluate(() => steer.pollen)).toBe(false);
    });

    test('the Space that starts a game does not go on to throw pollen', async ({ page }) => {
        await page.keyboard.down('Space');
        await page.keyboard.down('Space'); // a repeat
        expect(await page.evaluate(() => [state, pollen.length, steer.pollen])).toEqual(['running', 0, false]);
    });

    test('the mouse throws pollen while its button is down, and does not steer', async ({ page }) => {
        await begin(page);
        const box = await page.locator('#canvas').boundingBox();
        await page.mouse.move(box.x + 30, box.y + 30);
        await page.mouse.down();
        expect(await page.evaluate(() => [steer.pollen, steer.aim, pollen.length])).toEqual([true, null, 1]);
        await page.mouse.move(5, 5);
        await page.mouse.up();
        expect(await page.evaluate(() => steer.pollen)).toBe(false);
    });

    test('keys held at the end do not start another game', async ({ page }) => {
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

    test('a key held from before the pause still turns after it, and one let go does not', async ({ page }) => {
        await begin(page);
        await page.keyboard.down('d');
        await page.keyboard.press('p');
        await page.keyboard.up('d');
        await page.keyboard.down('a');
        await page.keyboard.press('p');
        expect(await page.evaluate(() => [state, steer.turn])).toEqual(['running', -1]);
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        const press = (key) => page.evaluate((k) => {
            const e = new KeyboardEvent('keydown', { key: k, ctrlKey: true, bubbles: true, cancelable: true });
            document.body.dispatchEvent(e);
            return [e.defaultPrevented, state, steer.turn];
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

    test('letting go of A with Shift down stops the turn', async ({ page }) => {
        await begin(page);
        await page.keyboard.down('a');
        await page.keyboard.down('Shift');
        await page.keyboard.up('A');
        expect(await page.evaluate(() => steer.turn)).toBe(0);
    });

    test('leaving the window pauses and lets go of every key', async ({ page }) => {
        await begin(page);
        await page.keyboard.down('a');
        await page.keyboard.down('Space');
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await page.evaluate(() => [state, steer.turn, steer.pollen])).toEqual(['paused', 0, false]);
    });
});

test('the whole game fits windows of many sizes', async ({ page }) => {
    for (const [width, height] of [[1280, 720], [800, 600], [1920, 1080], [600, 400], [360, 740], [1000, 320]]) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(120);
        const m = await page.evaluate(() => ({
            w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight,
            board: canvas.getBoundingClientRect().toJSON(), view,
        }));
        expect(m.w, `${width}×${height}`).toBeLessThanOrEqual(width);
        expect(m.h, `${width}×${height}`).toBeLessThanOrEqual(height);
        expect(Math.min(m.board.width, m.board.height), `${width}×${height}`).toBeGreaterThan(Math.min(width, height) * 0.6);
        // The view has the shape of the board, so that nothing is stretched.
        expect(m.view.w / m.view.h, `${width}×${height}`).toBeCloseTo(m.board.width / m.board.height, 1);
        expect(Math.min(m.view.w, m.view.h)).toBeCloseTo(560, 0);
    }
});

test('the board keeps its size from one meadow to the next', async ({ page }) => {
    await page.setViewportSize({ width: 420, height: 620 });
    await begin(page);
    const sizes = [];
    for (let i = 0; i < 12; i++) {
        await page.evaluate((n) => enterMeadow(n), i);
        await page.waitForTimeout(40);
        sizes.push(await page.evaluate(() => [canvas.clientWidth, document.documentElement.scrollHeight <= innerHeight].join()));
    }
    expect(new Set(sizes).size).toBe(1);
    expect(sizes[0]).toContain('true');
});

test('every verse fits below the board on a narrow phone', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    const cut = await page.evaluate(() => MEADOWS.filter((_, i) => {
        enterMeadow(i);
        const line = document.getElementById('verse');
        return line.scrollHeight > line.clientHeight;
    }).map((c) => c.name));
    expect(cut).toEqual([]);
});

test('the figures above the board follow the game', async ({ page }) => {
    await field(page);
    await page.evaluate(() => { loseBee(); score = 150; driven = 3; step(DT); updateHud(); });
    await expect(page.locator('#lives')).toHaveText('2');
    await expect(page.locator('#score')).toHaveText('150');
    await expect(page.locator('#left')).toHaveText('5');
    await expect(page.locator('#meadow')).toHaveText('1/12');
});

test('the bee is drawn in the middle of the board', async ({ page }) => {
    await field(page);
    expect(await page.evaluate(() => {
        const patch = () => {
            const s = Math.round(canvas.width / 30);
            return [...ctx.getImageData(canvas.width / 2 - s / 2, canvas.height / 2 - s / 2, s, s).data];
        };
        bee.safe = 0;
        draw(0);
        const withBee = patch();
        state = 'over'; // nobody is flying
        draw(0);
        const without = patch();
        state = 'running';
        return withBee.some((v, i) => Math.abs(v - without[i]) > 40);
    })).toBe(true);
});

test('the ground repeats without a seam', async ({ page }) => {
    const seams = await page.evaluate(() => MEADOWS.map((m, i) => {
        const image = paintTile(i, 1);
        const row = (y) => image.getContext('2d').getImageData(0, y, image.width, 1).data;
        const [top, bottom] = [row(0), row(image.height - 1)];
        let far = 0;
        for (let n = 0; n < top.length; n += 4) if (Math.abs(top[n] - bottom[n]) > 30) far++;
        return far;
    }));
    expect(Math.max(...seams), seams.join()).toBeLessThan(40); // of 1000
});

test('every meadow, foe and ending can be drawn', async ({ page }) => {
    test.setTimeout(30_000);
    await page.evaluate(() => {
        MEADOWS.forEach((_, i) => {
            startGame(i);
            steer.pollen = true;
            for (let n = 0; n < 480; n++) { bee.safe = 1; step(DT); if (n % 60 === 0) draw(n * 8); }
            finishMeadow();
            draw(0);
        });
    });
    expect(await state(page)).toBe('won');
});
