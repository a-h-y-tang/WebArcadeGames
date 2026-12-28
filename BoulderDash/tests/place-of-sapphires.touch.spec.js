const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

test.describe('Place of Sapphires on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'BoulderDash'); });

    const start = async (page) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
    };
    // Open earth all round, so nothing falls and every direction is free.
    const openEarth = (page) => page.evaluate(() => {
        for (let y = 1; y < ROWS - 1; y++) for (let x = 1; x < COLS - 1; x++) grid[y][x] = DIRT;
        player = { x: 10, y: 7 };
    });

    test('fits the screen with a d-pad and pause', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'p']) await expect(T.control(page, k)).toBeVisible();
    });

    test('the pad and swipes dig through the cave', async ({ page }) => {
        await start(page);
        await openEarth(page);
        const pos = () => page.evaluate(() => player.x + ',' + player.y);
        await T.tapControl(page, 'ArrowRight');
        expect(await pos()).toBe('11,7');
        await T.tapControl(page, 'ArrowDown');
        expect(await pos()).toBe('11,8');
        await T.swipe(page, page.locator('#canvas'), 'left');
        expect(await page.evaluate(() => player.x)).toBeLessThan(11);
    });

    test('holding the pad keeps digging', async ({ page }) => {
        await start(page);
        await openEarth(page);
        await T.hold(page, T.control(page, 'ArrowLeft'), 700);
        const x = await page.evaluate(() => player.x);
        expect(x).toBeLessThanOrEqual(7);
        await page.waitForTimeout(300);
        expect(await page.evaluate(() => player.x)).toBe(x);
    });

    async function layout(page) {
        return page.evaluate(() => {
            const c = canvas.getBoundingClientRect();
            const hit = [...document.querySelectorAll('#tc-bar .tc-btn')]
                .map((b) => b.getBoundingClientRect())
                .filter((b) => b.left < c.right && b.right > c.left && b.top < c.bottom && b.bottom > c.top);
            return {
                w: c.width, top: c.top, bottom: c.bottom, covered: hit.length, iw: innerWidth, ih: innerHeight,
                sh: document.documentElement.scrollHeight, backing: canvas.width,
                spill: overlay.scrollHeight - overlay.clientHeight,
            };
        });
    }

    test('portrait: the board fills the width, clear of the buttons', async ({ page }) => {
        const r = await layout(page);
        expect(r.iw).toBe(390);
        expect(r.w).toBeGreaterThan(r.iw * 0.93);
        expect(r.covered).toBe(0);
        expect(r.sh).toBeLessThanOrEqual(r.ih);
        expect(r.spill).toBeLessThanOrEqual(0);
        expect(r.backing).toBeGreaterThan(r.w * 1.9);
    });

    test('landscape: the buttons sit beside the board', async ({ page }) => {
        await page.setViewportSize({ width: 750, height: 342 });
        await page.waitForTimeout(600);
        await T.expectFitsScreen(page);
        const r = await layout(page);
        expect(r.covered).toBe(0);
        expect(r.sh).toBeLessThanOrEqual(r.ih);
        expect(r.top).toBeGreaterThanOrEqual(0);
        expect(r.bottom).toBeLessThanOrEqual(r.ih);
        expect(r.spill).toBeLessThanOrEqual(0);
        expect(r.w).toBeGreaterThan(410);
    });

    test('a shaft can be lost, tried again, paused and restarted by touch', async ({ page }) => {
        await start(page);
        await page.evaluate(() => loseLife('A stone fell on you'));
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => [state, lives].join())).toBe('running,2');
        await T.tapControl(page, 'p');
        await page.locator('#btn-restart').tap();
        await expect.poll(() => page.evaluate(() => [state, lives].join())).toBe('running,1');
    });

    test('no message mentions a key', async ({ page }) => {
        const seen = [];
        const look = async () => { await page.waitForTimeout(50); seen.push(await page.locator('.game').innerText()); };
        await look();
        await page.evaluate(() => { startGame(); pauseGame(); }); await look();
        await page.evaluate(() => { resumeGame(); loseLife('A stone fell on you'); }); await look();
        await page.evaluate(() => { proceed(); win(); }); await look();
        await page.evaluate(() => { startGame(); gameOver('A stone fell on you'); }); await look();
        await page.evaluate(() => { unlocked = 11; chosen = 11; startGame(); win(); }); await look();
        expect(seen.join('\n')).not.toMatch(/\bpress\b|\bspace\b|arrow|W A S D/i);
    });
});
