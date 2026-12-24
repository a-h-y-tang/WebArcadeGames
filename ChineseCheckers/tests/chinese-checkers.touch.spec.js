// Chinese Checkers on a phone. Runs in the "iphone" Playwright project (an
// iPhone 13 with a touch screen and no keyboard), so nothing here presses a
// key: the whole game — picking a peg, a chain of jumps, ending it early,
// Undo, New game and the level — has to be reachable with one finger.
const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

const canvas = (page) => page.locator('#canvas');

/** Taps the hole at lattice coordinates (r, u), wherever the fit has put it. */
async function tapHole(page, r, u) {
    const spot = await page.evaluate(([r, u]) => holeCentre(holeAt(r, u)), [r, u]);
    await T.tapCanvas(page, canvas(page), spot.x, spot.y);
}

/** Places an exact position, as the desktop suite does. */
async function setup(page, player, cpu, turn = 'player') {
    await page.evaluate(
        ([player, cpu, turn]) =>
            setupPosition({
                player: player.map(([r, u]) => holeAt(r, u)),
                cpu: cpu.map(([r, u]) => holeAt(r, u)),
                turn,
            }),
        [player, cpu, turn]
    );
}

const pegAt = (page, r, u) => page.evaluate(([r, u]) => board[holeAt(r, u)], [r, u]);

test.describe('Chinese Checkers on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'ChineseCheckers');
    });

    test('fits the screen with no errors', async ({ page }) => {
        await T.expectPhoneReady(page);
    });

    test('the page is not zoomed out to make itself fit', async ({ page }) => {
        // The star sizes itself, so the shared zoom-to-fit is off and the page
        // stays at its natural scale — the text keeps its size.
        const m = await page.evaluate(() => ({
            scale: window.visualViewport.scale,
            visual: window.visualViewport.width,
            layout: window.innerWidth,
        }));
        expect(m.scale).toBeCloseTo(1, 1);
        expect(m.visual).toBeCloseTo(m.layout, 0);
    });

    test('the canvas is sized in whole CSS pixels, so a tap lands where it looks', async ({ page }) => {
        const m = await page.evaluate(() => {
            const c = document.getElementById('canvas');
            const r = c.getBoundingClientRect();
            return { pixels: c.width, css: r.width, height: c.height, cssHeight: r.height };
        });
        expect(m.css).toBeCloseTo(m.pixels, 0);
        expect(m.cssHeight).toBeCloseTo(m.height, 0);
    });

    test('the whole star is on the canvas, with room for a peg at every edge', async ({ page }) => {
        const outside = await page.evaluate(() =>
            HOLES.filter((h) =>
                h.x < PEG_R || h.y < PEG_R ||
                h.x > canvas.width - PEG_R || h.y > canvas.height - PEG_R).length
        );
        expect(outside).toBe(0);
    });

    test('the holes are far enough apart to aim a finger at one', async ({ page }) => {
        // Neighbouring holes are STEP apart, so STEP is the width of a peg's
        // tap target. Anything under about 28px is a lottery with a fingertip.
        expect(await page.evaluate(() => STEP)).toBeGreaterThanOrEqual(28);
    });

    test('a tap on a peg comes back as that same peg', async ({ page }) => {
        // Every peg on the board must be reachable: its centre has to read
        // back as itself, or a finger aimed at one peg would pick up another.
        const wrong = await page.evaluate(() =>
            HOLES.filter((h) => board[h.id])
                .filter((h) => holeAtPoint(h.x, h.y) !== h.id)
                .map((h) => `${h.r},${h.u}`)
        );
        expect(wrong).toEqual([]);
    });

    test('tapping a peg selects it and rings its destinations', async ({ page }) => {
        await tapHole(page, 13, 1);
        expect(await page.evaluate(() => selected)).toBe(await page.evaluate(() => holeAt(13, 1)));
        expect(await page.evaluate(() => legalDestinations(selected).length)).toBeGreaterThan(0);
    });

    test('tapping a ringed hole moves the peg', async ({ page }) => {
        await tapHole(page, 13, 1);
        await tapHole(page, 12, 0);
        expect(await pegAt(page, 12, 0)).toBe('player');
        expect(await pegAt(page, 13, 1)).toBe(null);
    });

    test('tapping the peg again puts it back down', async ({ page }) => {
        await tapHole(page, 13, 1);
        await tapHole(page, 13, 1);
        expect(await page.evaluate(() => selected)).toBe(null);
    });

    test('a chain of jumps can be played and stopped with a finger', async ({ page }) => {
        // A green peg at 12,0 with stepping stones at 11,1 and 9,1: it can
        // jump to 10,2 and then on to 8,0 — or stop after the first jump.
        await setup(page, [[12, 0]], [[11, 1], [9, 1]]);
        await tapHole(page, 12, 0);
        await tapHole(page, 10, 2);
        expect(await pegAt(page, 10, 2)).toBe('player');
        // Mid-chain the turn is still the player's, and a Stop button is offered.
        expect(await page.evaluate(() => turn)).toBe('player');
        await expect(page.locator('#btn-stop')).toBeVisible();
        // The status line offers the keyboard's Esc on a desktop; on a phone
        // it has to name the button instead.
        await expect(page.locator('#status')).toContainText(/tap Stop here/i);
        await expect(page.locator('#status')).not.toContainText(/Esc/i);
        await page.locator('#btn-stop').tap();
        expect(await page.evaluate(() => selected)).toBe(null);
        expect(await page.evaluate(() => moves)).toBe(1);
    });

    test('the Stop button is hidden until a chain is under way', async ({ page }) => {
        await expect(page.locator('#btn-stop')).toBeHidden();
        await tapHole(page, 13, 1);
        await expect(page.locator('#btn-stop')).toBeHidden();
    });

    test('Undo and New game work by touch', async ({ page }) => {
        const opening = await page.evaluate(() =>
            HOLES.filter((h) => board[h.id]).map((h) => `${h.r},${h.u}:${board[h.id]}`).join(' '));
        await tapHole(page, 13, 1);
        await tapHole(page, 12, 0);
        await expect.poll(() => page.evaluate(() => turn), { timeout: 5000 }).toBe('player');
        await page.locator('#btn-undo').tap();
        expect(await page.evaluate(() =>
            HOLES.filter((h) => board[h.id]).map((h) => `${h.r},${h.u}:${board[h.id]}`).join(' '))).toBe(opening);
        await tapHole(page, 13, 1);
        await tapHole(page, 12, 0);
        await expect.poll(() => page.evaluate(() => turn), { timeout: 5000 }).toBe('player');
        await page.locator('#btn-new').tap();
        expect(await page.evaluate(() =>
            HOLES.filter((h) => board[h.id]).map((h) => `${h.r},${h.u}:${board[h.id]}`).join(' '))).toBe(opening);
    });

    test('the level can be chosen by touch and is remembered', async ({ page }) => {
        await page.locator('#difficulty').selectOption('keen');
        expect(await page.evaluate(() => difficulty)).toBe('keen');
        await page.reload();
        await page.waitForFunction(() => window.TouchControls && window.TouchControls.enabled);
        expect(await page.evaluate(() => difficulty)).toBe('keen');
        await expect(page.locator('#difficulty')).toHaveValue('keen');
    });

    test('the keyboard-only hint is replaced by a touch one', async ({ page }) => {
        await expect(page.locator('body')).not.toContainText(/arrow keys/i);
        await expect(page.locator('body')).not.toContainText(/click/i);
        expect(await page.evaluate(() => TouchControls.options.hint)).toMatch(/tap/i);
    });

    test('no floating button bar: every control is a page button', async ({ page }) => {
        await expect(page.locator('#btn-new')).toBeVisible();
        await expect(page.locator('#btn-undo')).toBeVisible();
        await expect(page.locator('#difficulty')).toBeVisible();
        await expect(page.locator('#tc-bar')).toHaveCount(0);
    });

    test('the board and the controls are above the fold', async ({ page }) => {
        // A player should not have to scroll to see the star or reach Undo.
        const m = await page.evaluate(() => ({
            bottom: document.getElementById('controls').getBoundingClientRect().bottom,
            height: window.innerHeight,
        }));
        expect(m.bottom).toBeLessThanOrEqual(m.height);
    });

    test('a win can be reached and the overlay tapped away', async ({ page }) => {
        // Nine pegs home, the last one a single step from the empty tenth hole
        // at 3,3 — a tap picks it up, a tap puts it home and wins.
        await page.evaluate(() => {
            const home = ZONES.north.filter((hid) => hid !== holeAt(3, 3));
            setupPosition({ player: [...home, holeAt(4, 4)], cpu: [] });
        });
        expect(await pegAt(page, 3, 3)).toBe(null);
        await tapHole(page, 4, 4);
        await tapHole(page, 3, 3);
        await expect(page.locator('#overlay')).toHaveClass(/show/);
        await page.locator('#btn-again').tap();
        await expect(page.locator('#overlay')).not.toHaveClass(/show/);
        expect(await page.evaluate(() => winner)).toBe(null);
    });

    test('sideways the star still fits across and a hint suggests turning upright', async ({ page }) => {
        await page.setViewportSize({ width: 844, height: 390 });
        await page.waitForTimeout(400);
        await T.expectFitsScreen(page);
        await expect(page.locator('#rotate-hint')).toBeVisible();
        // A hint below the fold is no hint at all: it sits above the board.
        const m = await page.evaluate(() => ({
            bottom: document.getElementById('rotate-hint').getBoundingClientRect().bottom,
            height: window.innerHeight,
        }));
        expect(m.bottom).toBeLessThanOrEqual(m.height);
    });

    test('upright, no rotate hint is shown', async ({ page }) => {
        await expect(page.locator('#rotate-hint')).toBeHidden();
    });
});
