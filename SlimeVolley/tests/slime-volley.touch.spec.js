const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.describe('Slime Volley on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'SlimeVolley'); });

    test('fits the screen with move, jump and pause', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'p']) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/Press Space/)).toHaveCount(0);
    });

    test('move, jump and pause with the buttons', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        const x0 = await page.evaluate(() => player.x);
        await T.hold(page, T.control(page, 'ArrowRight'), 300);
        expect(await page.evaluate(() => player.x)).toBeGreaterThan(x0);
        await page.waitForTimeout(300);
        await T.tapControl(page, 'ArrowUp');
        await expect.poll(() => page.evaluate(() => player.y)).toBeLessThan(await page.evaluate(() => GROUND_Y));
        await T.tapControl(page, 'p');
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
    });

    // Nothing on the button bar may cover the court.
    async function layout(page) {
        return page.evaluate(() => {
            const c = canvas.getBoundingClientRect();
            const hit = [...document.querySelectorAll('#tc-bar .tc-btn')]
                .map((b) => b.getBoundingClientRect())
                .filter((b) => b.left < c.right && b.right > c.left && b.top < c.bottom && b.bottom > c.top);
            return {
                w: c.width, top: c.top, bottom: c.bottom, covered: hit.length,
                iw: innerWidth, ih: innerHeight,
                sh: document.documentElement.scrollHeight,
                backing: canvas.width,
            };
        });
    }

    test('portrait: the court fills the width, clear of the buttons', async ({ page }) => {
        const r = await layout(page);
        expect(r.iw).toBe(390);                             // not zoomed out
        expect(r.w).toBeGreaterThan(r.iw * 0.9);
        expect(r.covered).toBe(0);
        expect(r.sh).toBeLessThanOrEqual(r.ih);
        expect(r.backing).toBeGreaterThan(r.w * 1.9);       // sharp on a retina screen
    });

    test('landscape: the buttons sit beside the court', async ({ page }) => {
        await page.setViewportSize({ width: 750, height: 342 });
        await page.waitForTimeout(600);
        await T.expectFitsScreen(page);
        const r = await layout(page);
        expect(r.covered).toBe(0);
        expect(r.sh).toBeLessThanOrEqual(r.ih);
        expect(r.top).toBeGreaterThanOrEqual(0);
        expect(r.bottom).toBeLessThanOrEqual(r.ih);
        expect(r.w).toBeGreaterThan(380);
    });

    test('two thumbs: run and jump at the same time', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await T.touchDown(page, T.control(page, 'ArrowRight'), 1);
        await T.touchDown(page, T.control(page, 'ArrowUp'), 2);
        await expect.poll(() => page.evaluate(() => player.dir === 1 && player.y < GROUND_Y)).toBe(true);
        await T.touchUp(page, 2);
        await T.touchUp(page, 1);
        expect(await page.evaluate(() => player.dir)).toBe(0);
    });

    test('tapping the court jumps', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await T.tapAt(page, page.locator('#canvas'), 0.3, 0.5);
        await expect.poll(() => page.evaluate(() => player.y < GROUND_Y)).toBe(true);
    });

    test('choosing a rival by touch', async ({ page }) => {
        await page.evaluate(() => { localStorage.setItem('slime-volley-unlocked', '3'); });
        await page.reload();
        await page.waitForTimeout(400);
        await page.locator('#btn-prev').tap();
        await expect(page.locator('#round')).toHaveText('3/12');
        await page.locator('#btn-start').tap();
        expect(await page.evaluate(() => level)).toBe(2);
    });

    // Ends a match with something to sign.
    const finish = (page) => page.evaluate(() => {
        startGame();
        scoreP1 = WIN_SCORE - 1;
        ai.x = 340;
        setBall(560, GROUND_Y - 20, 0, 400);
        for (let i = 0; i < 20; i++) step(0.016);
    });

    for (const [name, size] of [['upright', null], ['sideways', { width: 750, height: 342 }]]) {
        test(`signing the top five and reading it back, ${name}`, async ({ page }) => {
            if (size) { await page.setViewportSize(size); await page.waitForTimeout(500); }
            await finish(page);
            const box = page.locator('#name-input');
            expect(await box.evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(16); // or iOS zooms in
            await box.tap();
            await box.fill('Ruth');
            await page.locator('#name-form button').tap();
            await page.locator('#btn-scores').tap();
            await expect(page.locator('#scores tbody tr')).toContainText('Ruth');
            for (const id of ['#btn-back', '#scores tbody tr']) {
                const b = await page.locator(id).boundingBox();
                const o = await page.locator('#overlay').boundingBox();
                expect(b.y).toBeGreaterThanOrEqual(o.y - 1);
                expect(b.y + b.height).toBeLessThanOrEqual(o.y + o.height + 1);
            }
            await page.locator('#btn-back').tap();
            await page.locator('#btn-start').tap();
            expect(await page.evaluate(() => state)).toBe('running');
        });
    }

    for (const [w, h] of [[320, 568], [568, 320], [667, 375]]) {
        test(`every menu is readable and reachable on a ${w}x${h} phone`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            await page.evaluate(() => localStorage.setItem('slime-volley-scores',
                JSON.stringify([1, 2, 3, 4].map((i) => ({ name: 'WWWWWWWWWWWW', score: 12345 + i, round: 12 })))));
            await page.waitForTimeout(500);
            // Everything shown is inside both the overlay and the screen, and nothing lies on top of a button.
            const wrong = () => page.evaluate(() => {
                const o = overlay.getBoundingClientRect();
                const l = Math.max(0, o.left), t = Math.max(0, o.top);
                const r = Math.min(innerWidth, o.right), b = Math.min(innerHeight, o.bottom);
                return [...overlay.querySelectorAll('h2, p, button, input, td')].filter((e) => e.offsetParent).filter((e) => {
                    const q = e.getBoundingClientRect();
                    if (q.left < l - 1 || q.right > r + 1 || q.top < t - 1 || q.bottom > b + 1) return true;
                    return e.matches('button') && !e.contains(document.elementFromPoint((q.left + q.right) / 2, (q.top + q.bottom) / 2));
                }).map((e) => e.id || e.textContent);
            });
            expect(await wrong()).toEqual([]);
            await page.locator('#btn-scores').tap();
            expect(await wrong()).toEqual([]);
            await page.locator('#btn-back').tap();
            await page.evaluate(() => { unlocked = 11; selectRival(11); });
            await finish(page);
            await expect(page.locator('#overlay')).not.toHaveClass(/settling/);
            expect(await wrong()).toEqual([]);
            await page.locator('#name-form button').tap();
            expect(await wrong()).toEqual([]);
            await page.locator('#btn-start').tap();
            const hud = await page.locator('.stats').boundingBox();
            expect(hud.x).toBeGreaterThanOrEqual(0);
            expect(hud.x + hud.width).toBeLessThanOrEqual(w);
            await T.tapControl(page, 'p');
            expect(await wrong()).toEqual([]);
        });
    }

    test('a jump tapped on the court as the match ends does not skip the result', async ({ page }) => {
        await finish(page);
        const b = await page.locator('#btn-start').boundingBox();
        await page.evaluate(() => startGame());
        await finish(page);
        await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
        await expect(page.locator('#name-form')).toBeVisible();
        expect(await page.evaluate(() => state)).toBe('over');
        await page.locator('#btn-start').tap();                 // a moment later it works
        expect(await page.evaluate(() => state)).toBe('running');
    });

    test('the keyboard sliding up does not reshape the court', async ({ page }) => {
        await finish(page);
        await page.locator('#name-input').tap();
        const before = await page.evaluate(() => canvas.width);
        await page.setViewportSize({ width: 390, height: 330 });    // what Android does
        await page.waitForTimeout(300);
        expect(await page.evaluate(() => canvas.width)).toBe(before);
        await expect(page.locator('#name-input')).toBeInViewport();
    });

    test('leaving a paused match by touch', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await T.tapControl(page, 'p');
        await page.locator('#btn-leave').tap();
        await expect(page.locator('#btn-start')).toHaveText('Try Again');
    });

    test('no message mentions a key', async ({ page }) => {
        const seen = [];
        const look = async () => { await page.waitForTimeout(50); seen.push(await page.locator('.game').innerText()); };
        await look();
        await page.evaluate(() => { startGame(); togglePause(); }); await look();
        await page.evaluate(() => { togglePause(); endGame('p1'); }); await look();
        await page.evaluate(() => { startGame(); endGame('p2'); }); await look();
        await finish(page); await look();
        await page.locator('#name-form button').tap(); await look();
        await page.locator('#btn-scores').tap(); await look();
        expect(seen.join('\n')).not.toMatch(/press|space|arrow/i);
    });
});
