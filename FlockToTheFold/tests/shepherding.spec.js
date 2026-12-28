// Handling the flock: picking sheep, Still and Fast, pausing, the rules fixed
// in the polish pass, and a board that fits its window.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

// A frozen, empty hillside with one flat floor whose top row is 31.
async function sandbox(page) {
    await page.evaluate(() => {
        startLevel(1);
        autoRun = false;
        autoResolve = false;
        clearTerrain();
        fillRect(0, 31, 80, 4, DIRT);
        critters.length = 0;
        spawned = totalCritters;
        exitRect = { x: -99, y: -99, w: 0, h: 0 };
        ABILITIES.forEach((a) => { inventory[a] = 5; });
    });
}

const run = (page, n) => page.evaluate((k) => { for (let i = 0; i < k; i++) simStep(); }, n);

// Click a point given in world units (8 to a cell).
async function clickWorld(page, x, y) {
    const box = await page.locator('#canvas').boundingBox();
    await page.mouse.click(box.x + (x / 640) * box.width, box.y + (y / 480) * box.height);
}

test.beforeEach(async ({ page }) => { await page.goto(GAME_URL); });

test.describe('jobs', () => {
    test.beforeEach(async ({ page }) => { await sandbox(page); });

    test('giving a sheep the job it already has costs nothing', async ({ page }) => {
        const out = await page.evaluate(() => {
            const c = spawnCritter(10, 30, 1);
            return [assignAbility(c, 'floater'), assignAbility(c, 'floater'), inventory.floater];
        });
        expect(out).toEqual([true, false, 4]);
    });

    for (const job of ['digger', 'basher']) {
        test(`a ${job} chosen in mid-air starts work when it lands`, async ({ page }) => {
            const out = await page.evaluate((j) => {
                fillRect(12, 20, 6, 11, DIRT);
                const c = spawnCritter(11, 24, 1);
                assignAbility(c, j);
                for (let i = 0; i < 6; i++) simStep();
                return { ability: c.ability, x: c.x, y: c.y };
            }, job);
            expect(out.ability).toBe(job);
            expect(job === 'digger' ? out.y > 30 : out.x > 11).toBe(true);
        });
    }

    test('a basher walks a little way to find its wall', async ({ page }) => {
        const out = await page.evaluate(() => {
            fillRect(16, 20, 4, 11, DIRT);
            const c = spawnCritter(10, 30, 1);
            assignAbility(c, 'basher');
            for (let i = 0; i < 10; i++) simStep();
            const done = { x: c.x, ability: c.ability };
            simStep();
            return { done, after: c.ability, hole: cellAt(17, 30) };
        });
        expect(out.hole).toBe(0);
        expect(out.done.x).toBeGreaterThanOrEqual(19);
        expect(out.after, 'through the wall, back to walking').toBe('walker');
    });

    test('a basher that finds no wall gives up', async ({ page }) => {
        const out = await page.evaluate(() => {
            const c = spawnCritter(10, 30, 1);
            assignAbility(c, 'basher');
            for (let i = 0; i < BASH_REACH + 2; i++) simStep();
            return c.ability;
        });
        expect(out).toBe('walker');
    });

    for (const [where, top] of [['up a two-cell step', 29], ['down a two-cell step', 33]]) {
        test(`a blocker ${where} still turns the flock`, async ({ page }) => {
            const out = await page.evaluate((t) => {
                clearTerrain();
                fillRect(0, 31, 20, 9, DIRT);
                fillRect(20, t, 60, 11, DIRT);
                const b = spawnCritter(20, t - 1, 1);
                b.ability = 'blocker';
                const c = spawnCritter(18, 30, 1);
                for (let i = 0; i < 4; i++) simStep();
                return { x: c.x, dir: c.dir };
            }, top);
            expect(out.dir).toBe(-1);
            expect(out.x).toBeLessThan(20);
        });
    }

    test('the hillside ends once only blockers are left standing', async ({ page }) => {
        const out = await page.evaluate(() => {
            autoResolve = true;
            const b = spawnCritter(10, 30, 1);
            assignAbility(b, 'blocker');
            saved = requiredCritters;
            simStep();
            return state;
        });
        expect(out).toBe('levelcomplete');
    });
});

test.describe('picking a sheep', () => {
    test.beforeEach(async ({ page }) => { await sandbox(page); });

    test('a near miss still finds the sheep', async ({ page }) => {
        await page.evaluate(() => { spawnCritter(20, 30, 1); selectAbility('digger'); });
        await clickWorld(page, 20 * 8 + 14, 30 * 8 - 4);
        expect(await page.evaluate(() => critters[0].ability)).toBe('digger');
    });

    test('a blocker never steals the click from a sheep beside it', async ({ page }) => {
        await page.evaluate(() => {
            const b = spawnCritter(20, 30, 1);
            b.ability = 'blocker';
            spawnCritter(21, 30, 1);
            selectAbility('digger');
        });
        await clickWorld(page, 20 * 8 + 4, 30 * 8);
        expect(await page.evaluate(() => critters.map((c) => c.ability))).toEqual(['blocker', 'digger']);
    });

    test('running out of a job says so', async ({ page }) => {
        await page.evaluate(() => { spawnCritter(20, 30, 1); inventory.builder = 0; selectAbility('builder'); });
        await clickWorld(page, 20 * 8 + 4, 30 * 8);
        expect(await page.evaluate(() => [critters[0].ability, notice.text])).toEqual(['walker', 'No builders left']);
    });

    test('losing too many sheep says so', async ({ page }) => {
        await page.evaluate(() => {
            for (let i = 0; i < 3; i++) kill(spawnCritter(20, 30, 1));
            simStep();
        });
        expect(await page.evaluate(() => notice.text)).toMatch(/too few/i);
    });
});

test.describe('Still, Fast and pause', () => {
    test('Space holds the hillside still, jobs can be given, Space lets go', async ({ page }) => {
        await page.keyboard.press('Space');
        await page.waitForFunction(() => critters.length > 0 && isSolid(critters[0].x, critters[0].y + 1));
        await page.keyboard.press('Space');
        const at = await page.evaluate(() => ({ state, still, ticksLeft, x: critters[0].x, y: critters[0].y }));
        expect(at.state).toBe('running');
        expect(at.still).toBe(true);
        await page.waitForTimeout(400);
        expect(await page.evaluate(() => [ticksLeft, critters[0].x])).toEqual([at.ticksLeft, at.x]);
        await clickWorld(page, at.x * 8 + 4, at.y * 8);
        expect(await page.evaluate(() => critters[0].ability)).toBe('blocker');
        await page.keyboard.press('Space');
        await expect.poll(() => page.evaluate(() => ticksLeft)).toBeLessThan(at.ticksLeft);
    });

    test('F runs the hillside three times as fast, and a new hillside starts normal', async ({ page }) => {
        await page.keyboard.press('Space');
        await page.keyboard.press('KeyF');
        const out = await page.evaluate(() => {
            autoRun = false;
            const before = ticksLeft;
            autoRun = true;
            advance(100);
            autoRun = false;
            return { speed, stepped: before - ticksLeft };
        });
        expect(out).toEqual({ speed: 3, stepped: 3 });
        await page.evaluate(() => startLevel(2));
        expect(await page.evaluate(() => [speed, still])).toEqual([1, false]);
    });

    test('the button on the pause card resumes', async ({ page }) => {
        await page.keyboard.press('Space');
        await page.keyboard.press('KeyP');
        await expect(page.locator('#btn-start')).toHaveText('Resume');
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => state)).toBe('running');
        await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
    });

    test('pausing holds every clock, the banner included', async ({ page }) => {
        await page.keyboard.press('Space');
        await page.keyboard.press('KeyP');
        const t = await page.evaluate(() => ticks);
        await page.waitForTimeout(300);
        expect(await page.evaluate(() => ticks)).toBe(t);
    });

    test('hiding the tab pauses the game', async ({ page }) => {
        await page.keyboard.press('Space');
        await page.evaluate(() => {
            Object.defineProperty(document, 'hidden', { value: true, configurable: true });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        expect(await page.evaluate(() => state)).toBe('paused');
    });

    test('an idle HUD writes nothing to the page', async ({ page }) => {
        const n = await page.evaluate(async () => {
            let count = 0;
            new MutationObserver((m) => { count += m.length; })
                .observe(document.querySelector('.game'), { childList: true, subtree: true, characterData: true });
            await new Promise((r) => setTimeout(r, 300));
            return count;
        });
        expect(n).toBe(0);
    });
});

test.describe('fitting the window', () => {
    for (const [w, h] of [[1280, 720], [1920, 1080], [1024, 600], [768, 1024], [667, 375], [320, 568]]) {
        test(`everything needed to play is on screen at ${w}x${h}`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            await page.waitForTimeout(450);
            await page.evaluate(() => startLevel(12));
            await page.waitForTimeout(250);
            for (const sel of ['#canvas', '.stats', '.abilities', '#tip']) {
                const b = await page.locator(sel).boundingBox();
                expect(b.x, sel).toBeGreaterThanOrEqual(0);
                expect(b.y, sel).toBeGreaterThanOrEqual(0);
                expect(b.x + b.width, sel).toBeLessThanOrEqual(w);
                expect(b.y + b.height, sel).toBeLessThanOrEqual(h);
            }
            const c = await page.locator('#canvas').boundingBox();
            expect(c.width / c.height).toBeCloseTo(4 / 3, 1);
            // the board takes most of whichever side limits it
            expect(Math.max(c.width / w, c.height / h)).toBeGreaterThan(0.72);
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(w);
        });
    }

    test('cells are whole pixels, so the terrain has no seams', async ({ page }) => {
        for (const w of [500, 777, 1280]) {
            await page.setViewportSize({ width: w, height: 800 });
            await page.waitForTimeout(350);
            const c = await page.evaluate(() => [canvas.width / COLS, canvas.height / ROWS]);
            expect(Number.isInteger(c[0])).toBe(true);
            expect(c[1]).toBe(c[0]);
        }
    });
});
