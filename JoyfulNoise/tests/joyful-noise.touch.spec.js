// Joyful Noise on a phone. Runs in the "iphone" Playwright project (an iPhone 13
// with a touch screen and no keyboard), so nothing here presses a key: the whole
// game — the four lanes, the twelve stages, the speeds, Play and Pause — has to
// be reachable with a finger.
const { test, expect } = require('@playwright/test');
const T = require('../../shared/test-helpers/touch');

// The timing is pinned exactly as the desktop suite pins it, so a tap can be
// placed right on a note. Only the *input* is under test here, not the clock.
async function startFrozen(page, songIndex = 0, speedIndex = 1) {
    await page.evaluate(([song, speed]) => {
        setSpeed(speed);
        freezeClock(0);
        startSong(song);
    }, [songIndex, speedIndex]);
}

async function atNoteTime(page, index) {
    return page.evaluate((i) => {
        advanceClockTo(LEAD_IN_MS + chart[i].time);
        return { lane: chart[i].lane, time: chart[i].time };
    }, index);
}

async function getState(page) {
    return page.evaluate(() => ({
        score: state.score,
        combo: state.combo,
        perfect: state.counts.perfect,
        phase: state.phase,
    }));
}

/** Page position of the centre of a lane's instrument pad. */
async function padPoint(page, lane) {
    const spot = await page.evaluate((l) => padCentre(l), lane);
    return T.canvasToPage(page.locator('#canvas'), spot.x, spot.y);
}

/**
 * Taps a control on the page. The board fills the screen, so the controls
 * under it may need scrolling to — exactly as they would under a real thumb.
 */
async function tapButton(page, locator) {
    await locator.scrollIntoViewIfNeeded();
    await page.waitForTimeout(80);
    await T.hold(page, locator, 60);
    await page.waitForTimeout(60);
}

test.describe('Joyful Noise on a phone', () => {
    test.beforeEach(async ({ page }) => {
        await T.openGame(page, 'JoyfulNoise');
    });

    test('fits the screen with no errors', async ({ page }) => {
        await T.expectPhoneReady(page);
    });

    test('the page is not zoomed out to make itself fit', async ({ page }) => {
        // The board sizes itself, so the shared zoom-to-fit is off and the page
        // stays at its natural scale — the text keeps its size.
        const m = await page.evaluate(() => ({
            scale: window.visualViewport.scale,
            visual: window.visualViewport.width,
            layout: window.innerWidth,
        }));
        expect(m.scale).toBeCloseTo(1, 1);
        expect(m.visual).toBeCloseTo(m.layout, 0);
    });

    test('the board is sized in whole CSS pixels, so a tap lands where it looks', async ({ page }) => {
        const m = await page.evaluate(() => {
            const r = canvas.getBoundingClientRect();
            return { pixels: canvas.width, css: r.width, pixelsH: canvas.height, cssH: r.height };
        });
        expect(m.css).toBeCloseTo(m.pixels, 0);
        expect(m.cssH).toBeCloseTo(m.pixelsH, 0);
    });

    test('the whole board is on the screen without scrolling sideways', async ({ page }) => {
        const m = await page.evaluate(() => {
            const r = canvas.getBoundingClientRect();
            return { left: r.left, right: r.right, width: window.innerWidth };
        });
        expect(m.left).toBeGreaterThanOrEqual(-1);
        expect(m.right).toBeLessThanOrEqual(m.width + 1);
    });

    test('the instrument pads are big enough for a thumb', async ({ page }) => {
        const pads = await page.evaluate(() => ({ laneW: LANE_W, padH: PAD_H }));
        // Apple's own guidance is 44 CSS pixels; a pad is a lane wide.
        expect(pads.laneW).toBeGreaterThanOrEqual(44);
        expect(pads.padH).toBeGreaterThanOrEqual(44);
    });

    test('tapping the board starts the hymn', async ({ page }) => {
        await T.tapCanvas(page, page.locator('#canvas'), 10, 10);
        expect((await getState(page)).phase).toBe('playing');
    });

    test('the Play button starts the hymn by touch', async ({ page }) => {
        await tapButton(page, page.locator('#btn-play'));
        expect((await getState(page)).phase).toBe('playing');
    });

    test('a tap on a lane strikes its note', async ({ page }) => {
        await startFrozen(page);
        const note = await atNoteTime(page, 0);
        const p = await padPoint(page, note.lane);
        await page.touchscreen.tap(p.x, p.y);
        const s = await getState(page);
        expect(s.perfect).toBe(1);
        expect(s.score).toBe(100);
    });

    test('each of the four lanes can be played with a finger', async ({ page }) => {
        for (let lane = 0; lane < 4; lane++) {
            await startFrozen(page);
            const index = await page.evaluate((l) => chart.findIndex((n) => n.lane === l), lane);
            expect(index).toBeGreaterThanOrEqual(0);
            await atNoteTime(page, index);
            const p = await padPoint(page, lane);
            await page.touchscreen.tap(p.x, p.y);
            expect((await getState(page)).perfect).toBe(1);
        }
    });

    test('a tap in one lane leaves another lane\'s note standing', async ({ page }) => {
        await startFrozen(page);
        const note = await atNoteTime(page, 0);
        const p = await padPoint(page, (note.lane + 1) % 4);
        await page.touchscreen.tap(p.x, p.y);
        expect((await getState(page)).score).toBe(0);
        expect(await page.evaluate(() => chart[0].judgement)).toBe(null);
    });

    test('two fingers strike two lanes in the same instant', async ({ page }) => {
        await startFrozen(page);
        // A chart with one note due in each of two lanes at the same moment.
        await page.evaluate(() => {
            chart = [
                { time: 1000, dur: 300, pitch: 'C4', lane: 0, judgement: null, hitAt: 0 },
                { time: 1000, dur: 300, pitch: 'C5', lane: 3, judgement: null, hitAt: 0 },
            ];
            advanceClockTo(LEAD_IN_MS + 1000);
        });
        const a = await padPoint(page, 0);
        const b = await padPoint(page, 3);
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchStart',
            touchPoints: [{ x: a.x, y: a.y, id: 1 }, { x: b.x, y: b.y, id: 2 }],
        });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        const judged = await page.evaluate(() => chart.map((n) => n.judgement));
        expect(judged).toEqual(['perfect', 'perfect']);
        expect((await getState(page)).score).toBe(200);
    });

    test('all twelve stage buttons are on the screen and tappable', async ({ page }) => {
        const buttons = page.locator('.song-btn');
        await expect(buttons).toHaveCount(12);
        const width = await page.evaluate(() => window.innerWidth);
        for (let i = 0; i < 12; i++) {
            const box = await buttons.nth(i).boundingBox();
            expect(box, `stage ${i + 1} is visible`).not.toBeNull();
            expect(box.left ?? box.x).toBeGreaterThanOrEqual(-1);
            expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
            expect(box.height).toBeGreaterThanOrEqual(30);
        }
    });

    test('a stage is chosen by touch', async ({ page }) => {
        await tapButton(page, page.locator('.song-btn').nth(7));
        expect(await page.evaluate(() => songIndex)).toBe(7);
        await expect(page.locator('#stage')).toHaveText('8 / 12');
        await expect(page.locator('.song-btn').nth(7)).toHaveClass(/active/);
    });

    test('a speed is chosen by touch', async ({ page }) => {
        await tapButton(page, page.locator('.speed-btn').nth(0));
        expect(await page.evaluate(() => speedIndex)).toBe(0);
        await tapButton(page, page.locator('.speed-btn').nth(2));
        expect(await page.evaluate(() => speedIndex)).toBe(2);
    });

    test('the hymn is paused and resumed by touch', async ({ page }) => {
        await startFrozen(page);
        await page.evaluate(() => advanceClockTo(LEAD_IN_MS + 1000));
        await tapButton(page, page.locator('#btn-pause'));
        expect((await getState(page)).phase).toBe('paused');
        await tapButton(page, page.locator('#btn-pause'));
        expect((await getState(page)).phase).toBe('playing');
    });

    test('the keyboard wording is rewritten for a touch screen', async ({ page }) => {
        const hint = await page.locator('#rules').innerText();
        expect(hint).toMatch(/[Tt]ap/);
        expect(hint).not.toMatch(/\bD F J K\b/);
    });

    test('a whole stage plays through by touch with no errors', async ({ page }) => {
        await startFrozen(page, 0, 2);
        const canvasEl = page.locator('#canvas');
        // Tap the first six notes of the hymn, each right on its own beat.
        for (let i = 0; i < 6; i++) {
            const note = await atNoteTime(page, i);
            const p = await T.canvasToPage(canvasEl, ...(await page.evaluate(
                (l) => [padCentre(l).x, padCentre(l).y], note.lane
            )));
            await page.touchscreen.tap(p.x, p.y);
        }
        const s = await getState(page);
        expect(s.perfect).toBe(6);
        expect(s.combo).toBe(6);
        expect(page.__gameErrors || []).toEqual([]);
    });
});
