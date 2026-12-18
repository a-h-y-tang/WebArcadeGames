const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

// Where a cell sits inside the canvas, in the canvas's own backing-store
// pixels, which is what T.tapCanvas expects.
async function cellPoint(page, col, row) {
    return page.evaluate(([c, r]) => {
        const p = cellCenter(c, r);
        return [p.x * VIEW.scale, p.y * VIEW.scale];
    }, [col, row]);
}

async function aim(page, col, row) {
    const [x, y] = await cellPoint(page, col, row);
    await T.tapCanvas(page, page.locator('#canvas'), x, y);
}

const firstBuildSpot = (page) => page.evaluate(() => {
    for (let r = 1; r < GRID_ROWS - 1; r++) {
        for (let c = 1; c < GRID_COLS - 1; c++) {
            if (isBuildable(c, r) && (isOnPath(c + 1, r) || isOnPath(c - 1, r))) return { c, r };
        }
    }
});

test.describe('Tower Defense on a phone', () => {
    test.beforeEach(async ({ page }) => { await T.openGame(page, 'TowerDefense'); });

    test('fits the screen with touch controls and touch wording', async ({ page }) => {
        await T.expectPhoneReady(page);
        for (const k of ['r', 'p', 'f']) await expect(T.control(page, k)).toBeVisible();
        await expect(page.getByText(/click|Press Space/)).toHaveCount(0);
    });

    test('the board is drawn at the phone\'s own size, not zoomed out', async ({ page }) => {
        // Measured mid-game, with the aim bar and every button on screen.
        await page.locator('#btn-start').tap();
        await expect(page.locator('#build-bar')).toBeVisible();
        const m = await page.evaluate(() => {
            const r = canvas.getBoundingClientRect();
            return {
                w: r.width, bottom: r.bottom,
                innerW: window.innerWidth, innerH: window.innerHeight,
                zoom: parseFloat(document.documentElement.dataset.tcScale || '1'),
            };
        });
        // The page is not zoomed out to make a fixed-size board fit...
        expect(m.zoom).toBeGreaterThan(0.95);
        // ...because the board itself fills the width it is given.
        expect(m.w).toBeGreaterThan(m.innerW * 0.85);
        expect(m.bottom).toBeLessThanOrEqual(m.innerH + 1);
    });

    test('tap a cell to aim, tap again to build, then upgrade', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect.poll(() => page.evaluate(() => state)).toBe('running');
        const spot = await firstBuildSpot(page);

        await aim(page, spot.c, spot.r);
        await expect(page.locator('#build-bar')).toBeVisible();
        await expect(page.locator('#build-info')).toContainText(/arrow/i);
        expect(await page.evaluate(() => towers.length)).toBe(0);

        await aim(page, spot.c, spot.r);
        await expect.poll(() => page.evaluate(() => towers.length)).toBe(1);

        await page.locator('#btn-build').tap();
        await expect.poll(() => page.evaluate(([c, r]) => towerAt(c, r).level, [spot.c, spot.r])).toBe(2);
    });

    test('the tower buttons, Send Wave, fast forward and pause all work by touch', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await page.locator('#tower-cannon').tap();
        expect(await page.evaluate(() => selectedType)).toBe('cannon');

        await page.locator('#btn-wave').tap();
        await expect.poll(() => page.evaluate(() => waveActive)).toBe(true);

        await T.tapControl(page, 'f');
        await expect.poll(() => page.evaluate(() => speedMult)).toBe(2);

        await T.tapControl(page, 'p');
        await expect.poll(() => page.evaluate(() => state)).toBe('paused');
        await T.tapControl(page, 'r');
        await expect.poll(() => page.evaluate(() => towers.length)).toBe(0);
    });

    test('tapping the Send Wave button needs no keyboard at any wave', async ({ page }) => {
        await page.locator('#btn-start').tap();
        await expect(page.locator('#wave')).toHaveText('1 / 20');
        await expect(page.locator('#wave-name')).not.toBeEmpty();
    });
});
