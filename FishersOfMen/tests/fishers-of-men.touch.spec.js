// Fishers of Men on a phone.
//
// These run in the "iphone" Playwright project: an iPhone 13 screen with a
// touch digitiser and no keyboard at all. Nothing here presses a key - the boat
// is rowed with the on-screen arrows or by dragging a finger across the water,
// and the net is cast with the Cast button or a tap on the sea.
const { test, expect } = require('@playwright/test');
const {
    openGame, expectPhoneReady, control, tapControl, touchDown, touchUp,
    dragCanvas, tapCanvas, tapAt,
} = require('../../shared/test-helpers/touch');

const DIR = 'FishersOfMen';

// Put out from shore and freeze the render loop, so a test can advance the
// world a tick at a time exactly as the desktop suite does.
async function putOut(page) {
    await page.evaluate(() => {
        startGame();
        autoRun = false;
        state = 'running';
        fish.length = 0;
        snags.length = 0;
    });
}

const step = (page, ticks = 1) =>
    page.evaluate((n) => { for (let i = 0; i < n; i++) simStep(); }, ticks);

const snapshot = (page) =>
    page.evaluate(() => ({
        state, score, landed, level, timeLeft,
        net: { x: net.x, y: net.y, mode: net.mode, load: net.fish.length },
        boat: { x: boat.x, w: boat.w },
    }));

test.beforeEach(async ({ page }) => {
    await openGame(page, DIR);
});

test('the whole sea fits the screen with nothing thrown', async ({ page }) => {
    await expectPhoneReady(page);
});

test('the on-screen controls are there to be pressed', async ({ page }) => {
    await expect(control(page, 'ArrowLeft')).toBeVisible();
    await expect(control(page, 'ArrowRight')).toBeVisible();
    await expect(control(page, ' ')).toBeVisible();
    await expect(control(page, 'p')).toBeVisible();
});

test('a tap on the title screen puts out from shore', async ({ page }) => {
    expect(await page.evaluate(() => state)).toBe('title');
    await tapAt(page, page.locator('#overlay'), 0.5, 0.2);
    expect(await page.evaluate(() => state)).toBe('running');
    await expect(page.locator('#overlay')).toBeHidden();
});

test('the arrow buttons row the boat both ways', async ({ page }) => {
    await putOut(page);
    await page.evaluate(() => { boat.x = 300; });

    await touchDown(page, control(page, 'ArrowRight'));
    await step(page, 30);
    await touchUp(page);
    const right = (await snapshot(page)).boat.x;
    expect(right).toBeGreaterThan(300);

    await touchDown(page, control(page, 'ArrowLeft'));
    await step(page, 60);
    await touchUp(page);
    expect((await snapshot(page)).boat.x).toBeLessThan(right);
});

test('the Cast button drops the net and a second press hauls it in', async ({ page }) => {
    await putOut(page);
    await tapControl(page, ' ');
    expect((await snapshot(page)).net.mode).toBe('down');

    await step(page, 30);
    const sunkTo = (await snapshot(page)).net.y;
    expect(sunkTo).toBeGreaterThan(await page.evaluate(() => WATER_TOP));

    await tapControl(page, ' ');
    expect((await snapshot(page)).net.mode).toBe('up');
    await step(page, 20);
    expect((await snapshot(page)).net.y).toBeLessThan(sunkTo);
});

test('a tap on the water casts the net', async ({ page }) => {
    await putOut(page);
    await tapCanvas(page, page.locator('#canvas'), 320, 300);
    expect((await snapshot(page)).net.mode).toBe('down');
});

test('dragging a finger across the water rows the boat', async ({ page }) => {
    await putOut(page);
    await page.evaluate(() => { boat.x = 40; });
    await dragCanvas(page, page.locator('#canvas'), [120, 300], [560, 300]);
    expect((await snapshot(page)).net.mode).toBe('stowed');   // a drag is not a cast
    await step(page, 60);
    expect((await snapshot(page)).boat.x).toBeGreaterThan(40);
});

test('dragging steers the net without hauling it home', async ({ page }) => {
    await putOut(page);
    await page.evaluate(() => { castNet(); net.x = 500; });
    await dragCanvas(page, page.locator('#canvas'), [520, 320], [80, 320]);
    expect((await snapshot(page)).net.mode).toBe('down');
    await step(page, 60);
    expect((await snapshot(page)).net.x).toBeLessThan(500);
});

test('a finger can gather a shoal and bring it aboard', async ({ page }) => {
    await putOut(page);
    await page.evaluate(() => {
        boat.x = 292;
        net.x = boat.x + boat.w / 2 - net.w / 2;
        for (const y of [200, 240, 280]) fish.push(makeFish('bream', 300, y, 1, 0));
    });
    await tapCanvas(page, page.locator('#canvas'), 320, 300);
    expect((await snapshot(page)).net.mode).toBe('down');

    // Sink through the shoal, then haul the catch back to the boat.
    await step(page, 120);
    let s = await snapshot(page);
    expect(s.net.load + s.landed).toBeGreaterThan(0);
    await step(page, 400);
    s = await snapshot(page);
    expect(s.landed).toBeGreaterThan(0);
    expect(s.score).toBeGreaterThan(0);
});

test('the pause button holds the clock and a tap picks the nets back up', async ({ page }) => {
    await putOut(page);
    await tapControl(page, 'p');
    expect((await snapshot(page)).state).toBe('paused');
    const held = (await snapshot(page)).timeLeft;
    await step(page, 60);
    expect((await snapshot(page)).timeLeft).toBe(held);

    await tapAt(page, page.locator('#overlay'), 0.5, 0.2);
    expect((await snapshot(page)).state).toBe('running');
});

test('the help speaks of taps rather than keys', async ({ page }) => {
    const help = await page.locator('.help').innerText();
    expect(help).toMatch(/tap|Cast/i);
    expect(help).not.toMatch(/Press Space/i);
});
