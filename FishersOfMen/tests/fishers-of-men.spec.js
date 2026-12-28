const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const REPO_ROOT = path.resolve(__dirname, '../..');

// ---------------------------------------------------------------------------
// Helpers
//
// The simulation runs on a fixed 1/60 s step, so a test can switch off the
// animation loop, empty the sea, drop in exactly the fish or snag it cares
// about and then advance the world one tick at a time.
// ---------------------------------------------------------------------------

// Start the game and freeze the render loop.
async function sandbox(page, level = 1) {
    await page.evaluate((n) => {
        startGame();
        autoRun = false;
        loadLevel(n);
        state = 'running';
        fish.length = 0;
        snags.length = 0;
    }, level);
}

const step = (page, ticks = 1) =>
    page.evaluate((n) => { for (let i = 0; i < n; i++) simStep(); }, ticks);

// Drop one fish into the water at an exact spot, swimming at an exact speed.
const placeFish = (page, spec) =>
    page.evaluate((s) => {
        fish.push(makeFish(s.kind || 'sardine', s.x, s.y, s.dir === undefined ? 1 : s.dir, s.speed || 0));
        return fish.length;
    }, spec);

const placeSnag = (page, spec) =>
    page.evaluate((s) => {
        snags.push(makeSnag(s.x, s.y, s.dir === undefined ? 1 : s.dir, s.speed || 0));
        return snags.length;
    }, spec);

// Put the net exactly where the test wants it.
const putNet = (page, spec) =>
    page.evaluate((s) => {
        net.mode = s.mode;
        net.x = s.x;
        net.y = s.y;
        net.tearCd = 0;
        net.fish = (s.load || []).map((kind) => makeCatch(kind));
        return { x: net.x, y: net.y, mode: net.mode, load: net.fish.length };
    }, spec);

const snapshot = (page) =>
    page.evaluate(() => ({
        state,
        score,
        landed,
        level,
        timeLeft,
        quota: LEVELS[level - 1].quota,
        capacity: LEVELS[level - 1].capacity,
        net: { x: net.x, y: net.y, w: net.w, h: net.h, mode: net.mode, load: net.fish.length },
        boat: { x: boat.x, y: boat.y, w: boat.w, h: boat.h },
        fish: fish.length,
        snags: snags.length,
        tears: tears,
        world: { W, H, WATER_TOP, SEA_FLOOR },
    }));

test.beforeEach(async ({ page }) => {
    await page.goto(GAME_URL);
    await page.waitForFunction(() => typeof simStep === 'function');
});

// ---------------------------------------------------------------------------
// Page scaffolding
// ---------------------------------------------------------------------------
test.describe('page', () => {
    test('has the game title and a canvas of the documented size', async ({ page }) => {
        await expect(page).toHaveTitle(/Fishers of Men/i);
        const canvas = page.locator('#canvas');
        await expect(canvas).toHaveAttribute('width', '640');
        await expect(canvas).toHaveAttribute('height', '520');
    });

    test('shows every HUD readout', async ({ page }) => {
        for (const id of ['#level', '#catch', '#score', '#time', '#best', '#level-name']) {
            await expect(page.locator(id)).toBeVisible();
        }
    });

    test('opens on the title screen with the Matthew 4:19 verse', async ({ page }) => {
        expect(await page.evaluate(() => state)).toBe('title');
        await expect(page.locator('#overlay')).toBeVisible();
        await expect(page.locator('#overlay-title')).toHaveText(/FISHERS OF MEN/i);
        await expect(page.locator('.verse')).toContainText(/Matthew 4:19/);
    });

    test('Space leaves the title screen and starts the level', async ({ page }) => {
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => state)).toBe('running');
        await expect(page.locator('#overlay')).toBeHidden();
    });

    test('the Start button starts the game too', async ({ page }) => {
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => state)).toBe('running');
    });
});

// ---------------------------------------------------------------------------
// The overlay button
// ---------------------------------------------------------------------------
test.describe('the overlay button', () => {
    test('reads Start on the title screen', async ({ page }) => {
        await expect(page.locator('#btn-start')).toHaveText('Start');
    });

    test('offers the next level once one is cleared, and sails on when clicked', async ({ page }) => {
        await sandbox(page);
        await page.evaluate(() => {
            landed = LEVELS[0].quota - 1;
            net.mode = 'up';
            net.y = WATER_TOP + 10;
            net.fish = [makeCatch('sardine')];
            landCatch();
        });
        await expect(page.locator('#btn-start')).toHaveText('Next Level');
        await page.locator('#btn-start').click();
        const s = await snapshot(page);
        expect(s.level).toBe(2);
        expect(s.state).toBe('running');
    });

    test('offers another morning after the clock runs out', async ({ page }) => {
        await sandbox(page);
        await page.evaluate(() => { timeLeft = 0.01; simStep(); });
        await expect(page.locator('#btn-start')).toHaveText('Try Again');
        await page.locator('#btn-start').click();
        expect((await snapshot(page)).state).toBe('running');
    });

    test('resumes a paused game when clicked', async ({ page }) => {
        await sandbox(page);
        await page.keyboard.press('KeyP');
        await expect(page.locator('#btn-start')).toHaveText('Resume');
        await page.locator('#btn-start').click();
        expect((await snapshot(page)).state).toBe('running');
        await expect(page.locator('#overlay')).toBeHidden();
    });

    test('the verse is kept for the title and the finish, not every interruption', async ({ page }) => {
        await expect(page.locator('.verse')).toBeVisible();
        await sandbox(page);
        await page.keyboard.press('KeyP');
        await expect(page.locator('.verse')).toBeHidden();
    });
});

// ---------------------------------------------------------------------------
// The boat
// ---------------------------------------------------------------------------
test.describe('the boat', () => {
    test('sails right and left with the arrow keys', async ({ page }) => {
        await sandbox(page);
        const start = (await snapshot(page)).boat.x;

        await page.keyboard.down('ArrowRight');
        await step(page, 30);
        await page.keyboard.up('ArrowRight');
        const right = (await snapshot(page)).boat.x;
        expect(right).toBeGreaterThan(start);

        await page.keyboard.down('ArrowLeft');
        await step(page, 30);
        await page.keyboard.up('ArrowLeft');
        expect((await snapshot(page)).boat.x).toBeLessThan(right);
    });

    test('never sails off either edge of the sea', async ({ page }) => {
        await sandbox(page);
        await page.keyboard.down('ArrowLeft');
        await step(page, 600);
        await page.keyboard.up('ArrowLeft');
        expect((await snapshot(page)).boat.x).toBe(0);

        await page.keyboard.down('ArrowRight');
        await step(page, 600);
        await page.keyboard.up('ArrowRight');
        const after = await snapshot(page);
        expect(after.boat.x).toBe(after.world.W - after.boat.w);
    });

    test('stays put while the net is in the water', async ({ page }) => {
        await sandbox(page);
        await page.evaluate(() => castNet());
        const before = (await snapshot(page)).boat.x;
        await page.keyboard.down('ArrowRight');
        await step(page, 30);
        await page.keyboard.up('ArrowRight');
        expect((await snapshot(page)).boat.x).toBe(before);
    });
});

// ---------------------------------------------------------------------------
// Casting and steering the net
// ---------------------------------------------------------------------------
test.describe('the net', () => {
    test('starts stowed and casts from the middle of the boat', async ({ page }) => {
        await sandbox(page);
        expect((await snapshot(page)).net.mode).toBe('stowed');
        await page.keyboard.press('Space');
        const s = await snapshot(page);
        expect(s.net.mode).toBe('down');
        expect(s.net.x + s.net.w / 2).toBeCloseTo(s.boat.x + s.boat.w / 2, 5);
        expect(s.net.y).toBe(await page.evaluate(() => WATER_TOP));
    });

    test('sinks while it is down', async ({ page }) => {
        await sandbox(page);
        await page.evaluate(() => castNet());
        const y0 = (await snapshot(page)).net.y;
        await step(page, 30);
        expect((await snapshot(page)).net.y).toBeGreaterThan(y0);
    });

    test('cannot be cast twice before it comes home', async ({ page }) => {
        await sandbox(page);
        await page.evaluate(() => castNet());
        await step(page, 30);
        const mid = (await snapshot(page)).net.y;
        await page.evaluate(() => castNet());
        expect((await snapshot(page)).net.y).toBe(mid);
    });

    test('steers sideways with the arrow keys and stays in the water', async ({ page }) => {
        await sandbox(page);
        await page.evaluate(() => { castNet(); net.x = 300; });

        await page.keyboard.down('ArrowLeft');
        await step(page, 20);
        await page.keyboard.up('ArrowLeft');
        expect((await snapshot(page)).net.x).toBeLessThan(300);

        // Steer into each wall from just beside it; 30 ticks of steering covers
        // far more ground than the gap, and the net is still well clear of the
        // sea floor so it keeps sinking rather than turning for home.
        await page.evaluate(() => { net.x = 10; });
        await page.keyboard.down('ArrowLeft');
        await step(page, 30);
        await page.keyboard.up('ArrowLeft');
        expect((await snapshot(page)).net.x).toBe(0);

        await page.evaluate(() => { net.x = W - net.w - 10; });
        await page.keyboard.down('ArrowRight');
        await step(page, 30);
        await page.keyboard.up('ArrowRight');
        const s = await snapshot(page);
        expect(s.net.mode).toBe('down');
        expect(s.net.x).toBe(s.world.W - s.net.w);
    });

    test('Space hauls a sinking net back up', async ({ page }) => {
        await sandbox(page);
        await page.evaluate(() => castNet());
        await step(page, 60);
        const deep = (await snapshot(page)).net.y;
        await page.keyboard.press('Space');
        expect((await snapshot(page)).net.mode).toBe('up');
        await step(page, 20);
        expect((await snapshot(page)).net.y).toBeLessThan(deep);
    });

    test('hauls itself up when it touches the sea floor', async ({ page }) => {
        await sandbox(page);
        await page.evaluate(() => { castNet(); net.y = SEA_FLOOR - net.h - 1; });
        await step(page, 2);
        expect((await snapshot(page)).net.mode).toBe('up');
    });

    test('a loaded net is slower to haul than an empty one', async ({ page }) => {
        const speeds = await page.evaluate(() => {
            startGame();
            autoRun = false;
            net.fish = [];
            const empty = haulSpeed();
            net.fish = [makeCatch('tilapia'), makeCatch('tilapia'), makeCatch('tilapia')];
            const loaded = haulSpeed();
            net.fish = [];
            return { empty, loaded };
        });
        expect(speeds.loaded).toBeLessThan(speeds.empty);
        expect(speeds.loaded).toBeGreaterThan(0);
    });
});

// ---------------------------------------------------------------------------
// Pointer and touch control
// ---------------------------------------------------------------------------
test.describe('pointer control', () => {
    // Canvas coordinates -> page coordinates, since the canvas is laid out
    // responsively and is usually drawn smaller than its backing store.
    async function pointAt(page, x, y) {
        const box = await page.locator('#canvas').boundingBox();
        const sx = box.width / 640;
        const sy = box.height / 520;
        return { x: box.x + x * sx, y: box.y + y * sy };
    }

    test('a tap on the water casts the net and a second tap hauls it in', async ({ page }) => {
        await sandbox(page);
        const p = await pointAt(page, 320, 260);
        await page.mouse.click(p.x, p.y);
        expect((await snapshot(page)).net.mode).toBe('down');
        await step(page, 30);
        await page.mouse.click(p.x, p.y);
        expect((await snapshot(page)).net.mode).toBe('up');
    });

    test('dragging rows the boat toward the pointer', async ({ page }) => {
        await sandbox(page);
        await page.evaluate(() => { boat.x = 40; });
        const p = await pointAt(page, 560, 40);
        await page.mouse.move(p.x, p.y);
        await step(page, 40);
        const after = (await snapshot(page)).boat.x;
        expect(after).toBeGreaterThan(40);
        expect(after).toBeLessThanOrEqual(640 - 110);
    });

    test('dragging steers the net once it is in the water', async ({ page }) => {
        await sandbox(page);
        await page.evaluate(() => { castNet(); net.x = 500; });
        const p = await pointAt(page, 80, 300);
        await page.mouse.move(p.x, p.y);
        await step(page, 40);
        expect((await snapshot(page)).net.x).toBeLessThan(500);
    });

    test('the pointer never drags anything out of bounds', async ({ page }) => {
        await sandbox(page);
        const p = await pointAt(page, 639, 500);
        await page.mouse.move(p.x, p.y);
        await step(page, 400);
        const s = await snapshot(page);
        expect(s.boat.x).toBeLessThanOrEqual(s.world.W - s.boat.w);
        expect(s.boat.x).toBeGreaterThanOrEqual(0);
    });

    test('the boat does not snap back to a parked cursor after a key press', async ({ page }) => {
        await sandbox(page);
        await page.evaluate(() => { boat.x = 300; });
        const p = await pointAt(page, 620, 40);
        await page.mouse.move(p.x, p.y);     // cursor left sitting over the water
        await page.keyboard.down('ArrowLeft');
        await step(page, 20);
        await page.keyboard.up('ArrowLeft');
        const taken = (await snapshot(page)).boat.x;
        await step(page, 60);                // keyboard keeps the helm until the pointer moves again
        expect((await snapshot(page)).boat.x).toBe(taken);
    });

    test('a tap picks the nets back up when the game is paused', async ({ page }) => {
        await sandbox(page);
        await page.keyboard.press('KeyP');
        expect((await snapshot(page)).state).toBe('paused');
        const p = await pointAt(page, 320, 260);
        await page.mouse.click(p.x, p.y);
        expect((await snapshot(page)).state).toBe('running');
        expect((await snapshot(page)).net.mode).toBe('stowed');
    });

    test('the keyboard still wins when both are used', async ({ page }) => {
        await sandbox(page);
        await page.evaluate(() => { boat.x = 300; });
        const p = await pointAt(page, 620, 40);
        await page.mouse.move(p.x, p.y);
        await page.keyboard.down('ArrowLeft');
        await step(page, 30);
        await page.keyboard.up('ArrowLeft');
        expect((await snapshot(page)).boat.x).toBeLessThan(300);
    });
});

// ---------------------------------------------------------------------------
// Catching fish
// ---------------------------------------------------------------------------
test.describe('catching fish', () => {
    test('a fish the net reaches is scooped out of the water', async ({ page }) => {
        await sandbox(page);
        await putNet(page, { mode: 'down', x: 200, y: 200 });
        await placeFish(page, { kind: 'sardine', x: 210, y: 210, speed: 0 });
        await step(page, 1);
        const s = await snapshot(page);
        expect(s.net.load).toBe(1);
        expect(s.fish).toBe(0);
    });

    test('a fish swimming well clear of the net is left alone', async ({ page }) => {
        await sandbox(page);
        await putNet(page, { mode: 'down', x: 200, y: 200 });
        await placeFish(page, { kind: 'sardine', x: 500, y: 450, speed: 0 });
        await step(page, 1);
        const s = await snapshot(page);
        expect(s.net.load).toBe(0);
        expect(s.fish).toBe(1);
    });

    test('a stowed net catches nothing', async ({ page }) => {
        await sandbox(page);
        await putNet(page, { mode: 'stowed', x: 200, y: 200 });
        await placeFish(page, { kind: 'bream', x: 210, y: 210, speed: 0 });
        await step(page, 1);
        expect((await snapshot(page)).net.load).toBe(0);
    });

    test('the net holds no more than the level capacity and then hauls itself up', async ({ page }) => {
        await sandbox(page);
        const capacity = (await snapshot(page)).capacity;
        await putNet(page, { mode: 'down', x: 200, y: 200 });
        for (let i = 0; i < capacity + 3; i++) {
            await placeFish(page, { kind: 'sardine', x: 205 + i, y: 205, speed: 0 });
        }
        await step(page, 1);
        const s = await snapshot(page);
        expect(s.net.load).toBe(capacity);
        expect(s.net.mode).toBe('up');
        expect(s.fish).toBe(3);
    });

    test('fish only count once the net is back at the boat', async ({ page }) => {
        await sandbox(page);
        await putNet(page, { mode: 'up', x: 200, y: 200 });
        await placeFish(page, { kind: 'tilapia', x: 210, y: 210, speed: 0 });
        await step(page, 1);
        let s = await snapshot(page);
        expect(s.net.load).toBe(1);
        expect(s.landed).toBe(0);
        expect(s.score).toBe(0);

        await step(page, 600);
        s = await snapshot(page);
        expect(s.net.mode).toBe('stowed');
        expect(s.landed).toBe(1);
        expect(s.score).toBe(await page.evaluate(() => FISH_POINTS('tilapia')));
    });

    test('a full haul pays a bonus over landing the same fish one at a time', async ({ page }) => {
        const single = await page.evaluate(() => {
            startGame();
            autoRun = false;
            loadLevel(1);
            state = 'running';
            fish.length = 0;
            snags.length = 0;
            net.mode = 'up';
            net.y = WATER_TOP + 10;
            net.fish = [makeCatch('sardine')];
            landCatch();
            return score;
        });
        const triple = await page.evaluate(() => {
            loadLevel(1);
            state = 'running';
            net.mode = 'up';
            net.y = WATER_TOP + 10;
            net.fish = [makeCatch('sardine'), makeCatch('sardine'), makeCatch('sardine')];
            landCatch();
            return score;
        });
        expect(triple).toBeGreaterThan(single * 3);
    });

    test('bigger fish are worth more', async ({ page }) => {
        const points = await page.evaluate(() => [
            FISH_POINTS('sardine'),
            FISH_POINTS('bream'),
            FISH_POINTS('tilapia'),
        ]);
        expect(points[0]).toBeLessThan(points[1]);
        expect(points[1]).toBeLessThan(points[2]);
    });
});

// ---------------------------------------------------------------------------
// Snags
// ---------------------------------------------------------------------------
test.describe('snags', () => {
    test('a snag tears the net and one fish escapes back into the sea', async ({ page }) => {
        await sandbox(page);
        await putNet(page, { mode: 'up', x: 200, y: 300, load: ['bream', 'bream'] });
        await placeSnag(page, { x: 205, y: 305, speed: 0 });
        await step(page, 1);
        const s = await snapshot(page);
        expect(s.net.load).toBe(1);
        expect(s.fish).toBe(1);
        expect(s.tears).toBe(1);
    });

    test('a fish that escapes darts clear instead of falling straight back in', async ({ page }) => {
        await sandbox(page);
        await putNet(page, { mode: 'up', x: 200, y: 300, load: ['bream', 'bream'] });
        await placeSnag(page, { x: 205, y: 305, speed: 0 });
        await step(page, 2);
        const immune = await page.evaluate(() => fish.map((f) => f.immune));
        expect(immune.length).toBe(1);
        expect(immune[0]).toBeGreaterThan(0);
        expect((await snapshot(page)).net.load).toBe(1);
    });

    test('one snag cannot empty the net in a single pass', async ({ page }) => {
        await sandbox(page);
        await putNet(page, { mode: 'up', x: 200, y: 300, load: ['bream', 'bream', 'bream'] });
        await placeSnag(page, { x: 205, y: 305, speed: 0 });
        await step(page, 10);
        expect((await snapshot(page)).net.load).toBe(2);
    });

    test('an empty net can pass a snag unharmed', async ({ page }) => {
        await sandbox(page);
        await putNet(page, { mode: 'down', x: 200, y: 300 });
        await placeSnag(page, { x: 205, y: 305, speed: 0 });
        await step(page, 5);
        const s = await snapshot(page);
        expect(s.net.load).toBe(0);
        expect(s.net.mode).toBe('down');
    });

    test('escaped fish are not scored', async ({ page }) => {
        await sandbox(page);
        await putNet(page, { mode: 'up', x: 200, y: 300, load: ['tilapia', 'tilapia'] });
        await placeSnag(page, { x: 205, y: 305, speed: 0 });
        await step(page, 1);
        await page.evaluate(() => { snags.length = 0; fish.length = 0; });
        await step(page, 600);
        const s = await snapshot(page);
        expect(s.landed).toBe(1);
        expect(s.score).toBe(await page.evaluate(() => FISH_POINTS('tilapia')));
    });
});

// ---------------------------------------------------------------------------
// Levels, timer and game state
// ---------------------------------------------------------------------------
test.describe('levels and state', () => {
    test('every level has a name, a quota, a time limit and a net capacity', async ({ page }) => {
        const levels = await page.evaluate(() => LEVELS);
        expect(levels.length).toBeGreaterThanOrEqual(5);
        for (const l of levels) {
            expect(l.name.length).toBeGreaterThan(3);
            expect(l.quota).toBeGreaterThan(0);
            expect(l.seconds).toBeGreaterThan(10);
            expect(l.capacity).toBeGreaterThan(1);
        }
        for (let i = 1; i < levels.length; i++) {
            expect(levels[i].quota).toBeGreaterThanOrEqual(levels[i - 1].quota);
            expect(levels[i].capacity).toBeGreaterThanOrEqual(levels[i - 1].capacity);
            expect(levels[i].snags).toBeGreaterThanOrEqual(levels[i - 1].snags);
        }
    });

    test('filling the quota clears the level and Space moves on', async ({ page }) => {
        await sandbox(page);
        await page.evaluate(() => {
            landed = LEVELS[0].quota - 1;
            net.mode = 'up';
            net.y = WATER_TOP + 10;
            net.fish = [makeCatch('sardine')];
            landCatch();
        });
        let s = await snapshot(page);
        expect(s.state).toBe('cleared');
        await expect(page.locator('#overlay')).toBeVisible();
        await expect(page.locator('#overlay-title')).toHaveText(/NET FULL|LEVEL/i);

        await page.keyboard.press('Space');
        s = await snapshot(page);
        expect(s.level).toBe(2);
        expect(s.state).toBe('running');
        expect(s.landed).toBe(0);
    });

    test('clearing the last level wins the game', async ({ page }) => {
        await page.evaluate(() => {
            startGame();
            autoRun = false;
            loadLevel(LEVELS.length);
            state = 'running';
            landed = LEVELS[LEVELS.length - 1].quota;
            net.mode = 'up';
            net.y = WATER_TOP + 10;
            net.fish = [makeCatch('sardine')];
            landCatch();
        });
        expect((await snapshot(page)).state).toBe('won');
        await expect(page.locator('#overlay-title')).toHaveText(/WELL DONE|FISHERS/i);
    });

    test('the clock runs down while the level is running and ends the game at zero', async ({ page }) => {
        await sandbox(page);
        const full = (await snapshot(page)).timeLeft;
        await step(page, 60);
        const after = (await snapshot(page)).timeLeft;
        expect(after).toBeLessThan(full);
        expect(after).toBeCloseTo(full - 1, 1);

        await page.evaluate(() => { timeLeft = 0.01; });
        await step(page, 5);
        expect((await snapshot(page)).state).toBe('gameover');
        await expect(page.locator('#overlay-title')).toHaveText(/TIME/i);
    });

    test('the clock stops when the game is over', async ({ page }) => {
        await sandbox(page);
        await page.evaluate(() => { timeLeft = 0.01; });
        await step(page, 5);
        const frozen = (await snapshot(page)).timeLeft;
        await step(page, 60);
        expect((await snapshot(page)).timeLeft).toBe(frozen);
    });

    test('P pauses and unpauses', async ({ page }) => {
        await sandbox(page);
        await page.keyboard.press('KeyP');
        expect((await snapshot(page)).state).toBe('paused');
        const held = (await snapshot(page)).timeLeft;
        await step(page, 60);
        expect((await snapshot(page)).timeLeft).toBe(held);
        await page.keyboard.press('KeyP');
        expect((await snapshot(page)).state).toBe('running');
    });

    test('R restarts the level with a fresh clock, an empty net and no catch', async ({ page }) => {
        await sandbox(page);
        await page.evaluate(() => {
            net.mode = 'down';
            net.fish = [makeCatch('bream')];
            landed = 3;
            timeLeft = 5;
        });
        await page.keyboard.press('KeyR');
        const s = await snapshot(page);
        expect(s.landed).toBe(0);
        expect(s.net.load).toBe(0);
        expect(s.net.mode).toBe('stowed');
        expect(s.timeLeft).toBe(await page.evaluate(() => LEVELS[level - 1].seconds));
        expect(s.score).toBe(0);
    });

    test('the HUD reports the level, catch, score and clock', async ({ page }) => {
        await sandbox(page, 2);
        await page.evaluate(() => {
            net.mode = 'up';
            net.y = WATER_TOP + 10;
            net.fish = [makeCatch('bream'), makeCatch('bream')];
            landCatch();
            draw();
        });
        await expect(page.locator('#level')).toHaveText('2');
        await expect(page.locator('#catch')).toHaveText(`2 / ${(await snapshot(page)).quota}`);
        await expect(page.locator('#score')).toHaveText(String((await snapshot(page)).score));
        await expect(page.locator('#time')).not.toHaveText('');
    });

    test('the best score is remembered across a reload', async ({ page }) => {
        await sandbox(page);
        await page.evaluate(() => {
            score = 1234;
            timeLeft = 0.01;
            simStep();
        });
        expect(await page.evaluate(() => window.localStorage.getItem(BEST_KEY))).toBe('1234');
        await page.reload();
        await page.waitForFunction(() => typeof simStep === 'function');
        expect(await page.evaluate(() => best)).toBe(1234);
        await expect(page.locator('#best')).toHaveText('1234');
    });
});

// ---------------------------------------------------------------------------
// The sea
// ---------------------------------------------------------------------------
test.describe('the sea', () => {
    test('a level stocks the sea with fish and snags', async ({ page }) => {
        await page.evaluate(() => { startGame(); autoRun = false; loadLevel(1); });
        const s = await snapshot(page);
        expect(s.fish).toBeGreaterThan(5);
        expect(s.snags).toBeGreaterThan(0);
    });

    test('every fish and snag swims below the waterline and above the sea floor', async ({ page }) => {
        await page.evaluate(() => { startGame(); autoRun = false; loadLevel(3); state = 'running'; });
        await step(page, 240);
        const bad = await page.evaluate(() =>
            [...fish, ...snags].filter((f) => f.y < WATER_TOP || f.y + f.h > SEA_FLOOR).length);
        expect(bad).toBe(0);
    });

    test('fish swim and are recycled at the far edge rather than vanishing', async ({ page }) => {
        await page.evaluate(() => { startGame(); autoRun = false; loadLevel(2); state = 'running'; });
        const before = await page.evaluate(() => ({ n: fish.length, xs: fish.map((f) => f.x) }));
        await step(page, 30);
        const after = await page.evaluate(() => ({ n: fish.length, xs: fish.map((f) => f.x) }));
        expect(after.n).toBe(before.n);
        expect(after.xs).not.toEqual(before.xs);

        await step(page, 1800);
        expect(await page.evaluate(() => fish.length)).toBe(before.n);
        const offscreen = await page.evaluate(() =>
            fish.filter((f) => f.x + f.w < -80 || f.x > W + 80).length);
        expect(offscreen).toBe(0);
    });

    test('a fish taken out of the sea is replaced by one swimming in from the edge', async ({ page }) => {
        await sandbox(page);
        await putNet(page, { mode: 'down', x: 200, y: 200 });
        await placeFish(page, { kind: 'sardine', x: 210, y: 210, speed: 0 });
        await step(page, 1);
        expect((await snapshot(page)).fish).toBe(0);

        await step(page, Math.ceil(await page.evaluate(() => RESTOCK_DELAY) * 60) + 10);
        const sea = await page.evaluate(() => fish.map((f) => ({ x: f.x, w: f.w, kind: f.kind, speed: f.speed })));
        expect(sea.length).toBe(1);
        expect(sea[0].kind).toBe('sardine');
        expect(sea[0].speed).toBeGreaterThan(0);
        // It swims in from off-stage rather than appearing in front of the boat.
        expect(sea[0].x <= 0 || sea[0].x >= 640 - sea[0].w - 1).toBe(true);
    });

    test('the shoal keeps coming, so a level cannot be fished dry', async ({ page }) => {
        await page.evaluate(() => { startGame(); autoRun = false; loadLevel(5); state = 'running'; });
        const stocked = (await snapshot(page)).fish;
        expect(stocked).toBeGreaterThan(10);

        // Scoop the entire sea, emptying the net each time so capacity never blocks.
        const caught = await page.evaluate(() => {
            let taken = 0;
            for (let guard = 0; fish.length && guard < 500; guard++) {
                const f = fish[0];
                net.mode = 'down';
                net.x = f.x;
                net.y = Math.min(f.y, SEA_FLOOR - net.h - 10);
                net.fish = [];
                const before = fish.length;
                simStep();
                taken += before - fish.length;
            }
            return taken;
        });
        expect(caught).toBe(stocked);
        expect((await snapshot(page)).fish).toBe(0);

        await step(page, 600);
        expect((await snapshot(page)).fish).toBe(stocked);
    });

    test('the same level always lays out the same sea', async ({ page }) => {
        const a = await page.evaluate(() => { startGame(); loadLevel(4); return JSON.stringify(fish); });
        const b = await page.evaluate(() => { loadLevel(4); return JSON.stringify(fish); });
        expect(a).toBe(b);
    });
});

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
test.describe('rendering', () => {
    test('the canvas is painted', async ({ page }) => {
        const painted = await page.evaluate(() => {
            const ctx = document.getElementById('canvas').getContext('2d');
            const { data } = ctx.getImageData(0, 0, W, H);
            for (let i = 0; i < data.length; i += 4) if (data[i] || data[i + 1] || data[i + 2]) return true;
            return false;
        });
        expect(painted).toBe(true);
    });

    test('draw() can be called in any state without throwing', async ({ page }) => {
        const ok = await page.evaluate(() => {
            for (const s of ['title', 'running', 'paused', 'cleared', 'gameover', 'won']) {
                state = s;
                draw();
            }
            return true;
        });
        expect(ok).toBe(true);
    });
});

// ---------------------------------------------------------------------------
// Repository wiring
// ---------------------------------------------------------------------------
test.describe('repository', () => {
    const catalog = () =>
        JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'game-browser/src/assets/games.json'), 'utf8'));

    test('the game browser catalogues the game', () => {
        const entry = catalog().find((g) => g.id === 'fishers-of-men');
        expect(entry).toBeTruthy();
        expect(entry.name).toBe('Fishers of Men');
        expect(entry.dir).toBe('FishersOfMen');
        expect(entry.path).toBe('games/FishersOfMen/index.html');
        expect(entry.thumbnail).toBe('games/FishersOfMen/screenshot.png');
        expect(entry.category).toBe('Action');
        expect(entry.description.length).toBeGreaterThan(10);
    });

    test('the games.json entry sits alphabetically among its neighbours', () => {
        const games = catalog();
        const i = games.findIndex((g) => g.id === 'fishers-of-men');
        expect(i).toBeGreaterThan(0);
        expect(games[i - 1].name.localeCompare(games[i].name)).toBeLessThanOrEqual(0);
        expect(games[i].name.localeCompare(games[i + 1].name)).toBeLessThanOrEqual(0);
    });

    test('the thumbnail the browser points at exists', () => {
        expect(fs.existsSync(path.join(REPO_ROOT, 'FishersOfMen/screenshot.png'))).toBe(true);
    });

    test('the root README lists the game', () => {
        const readme = fs.readFileSync(path.join(REPO_ROOT, 'README.md'), 'utf8');
        expect(readme).toMatch(/\|\s*Fishers of Men\s*\|\s*\[FishersOfMen\/\]\(FishersOfMen\/\)\s*\|\s*(Complete|In Progress)\s*\|/);
    });

    test('the game ships its own README and DESIGN docs', () => {
        expect(fs.existsSync(path.join(REPO_ROOT, 'FishersOfMen/README.md'))).toBe(true);
        expect(fs.existsSync(path.join(REPO_ROOT, 'FishersOfMen/DESIGN.md'))).toBe(true);
    });
});

// ---------------------------------------------------------------------------
// Twelve mornings
//
// The level table grew from five mornings to twelve. These tests pin the shape
// of the table, the Scripture each morning is named for, and - the one that
// matters most - that a careless player can still finish every one of them.
// ---------------------------------------------------------------------------
test.describe('twelve mornings', () => {
    test('the voyage runs to twelve named mornings', async ({ page }) => {
        const levels = await page.evaluate(() => LEVELS);
        expect(levels.length).toBe(12);
        expect(new Set(levels.map((l) => l.name)).size).toBe(12);
        expect(levels[0].name).toBe('Launch Out into the Deep');
        expect(levels[11].name).toBe('A Hundred and Fifty-Three');
    });

    test('every morning carries an accurate Scripture reference', async ({ page }) => {
        const levels = await page.evaluate(() => LEVELS);
        for (const l of levels) {
            expect(l.ref, `${l.name} has a reference`).toMatch(/^(Matthew|Mark|Luke|John)\s\d+:\d+/);
            expect(l.note.length).toBeGreaterThan(10);
        }
        expect(levels[0].ref).toMatch(/^Luke 5:4/);
        expect(levels[11].ref).toMatch(/^John 21:11/);
    });

    test('each morning asks for more than the last without ever easing off', async ({ page }) => {
        const levels = await page.evaluate(() => LEVELS);
        for (let i = 1; i < levels.length; i++) {
            expect(levels[i].quota).toBeGreaterThanOrEqual(levels[i - 1].quota);
            expect(levels[i].capacity).toBeGreaterThanOrEqual(levels[i - 1].capacity);
            expect(levels[i].snags).toBeGreaterThanOrEqual(levels[i - 1].snags);
            expect(levels[i].seconds).toBeGreaterThanOrEqual(60);
        }
        // The last morning really is harder than the first.
        expect(levels[11].quota).toBeGreaterThan(levels[0].quota);
        expect(levels[11].snags).toBeGreaterThan(levels[0].snags);
    });

    test('every morning is stocked with enough fish to be worth casting into', async ({ page }) => {
        for (let n = 1; n <= 12; n++) {
            const stocked = await page.evaluate((lv) => {
                startGame();
                autoRun = false;
                loadLevel(lv);
                return { fish: fish.length, snags: snags.length, quota: LEVELS[lv - 1].quota };
            }, n);
            expect(stocked.fish, `level ${n} stocks fish`).toBeGreaterThan(9);
            expect(stocked.snags, `level ${n} drifts driftwood`).toBeGreaterThan(0);
        }
    });

    test('the HUD counts the morning out of twelve', async ({ page }) => {
        await expect(page.locator('#level-count')).toHaveText('Morning 1 of 12');
        await sandbox(page, 7);
        await page.evaluate(() => draw());
        await expect(page.locator('#level-count')).toHaveText('Morning 7 of 12');
        await expect(page.locator('#level')).toHaveText('7');
    });

    test('the subhead names the morning and the passage it comes from', async ({ page }) => {
        await sandbox(page, 12);
        await expect(page.locator('#level-name')).toHaveText('A Hundred and Fifty-Three');
        await expect(page.locator('#level-ref')).toContainText('John 21:11');
    });

    // The balance guarantee: a bot that chases the nearest fish and ploughs
    // straight through driftwood must still land every quota with time left.
    test('a careless player can finish all twelve mornings', async ({ page }) => {
        test.setTimeout(60_000);
        const runs = await page.evaluate(() => {
            // Chase the fish nearest the net that the net can still reach.
            function target() {
                let best = null;
                let bestDx = Infinity;
                for (const f of fish) {
                    if (f.immune > 0) continue;
                    if (net.mode === 'down' && f.y + f.h < net.y) continue;   // already passed it
                    const dx = Math.abs((f.x + f.w / 2) - (net.x + net.w / 2));
                    if (dx < bestDx) { bestDx = dx; best = f; }
                }
                return best;
            }

            const out = [];
            for (let lv = 1; lv <= LEVELS.length; lv++) {
                startGame();
                autoRun = false;
                loadLevel(lv);
                state = 'running';
                let steps = 0;
                const limit = Math.ceil(LEVELS[lv - 1].seconds * 60) + 120;
                while (state === 'running' && steps < limit) {
                    const t = target();
                    if (t) {
                        const mover = net.mode === 'stowed' ? boat : net;
                        const want = t.x + t.w / 2 - mover.w / 2;
                        keys.ArrowLeft = mover.x > want + 4;
                        keys.ArrowRight = mover.x < want - 4;
                        if (net.mode === 'stowed' && !keys.ArrowLeft && !keys.ArrowRight) castNet();
                    }
                    if (net.mode === 'down' && net.fish.length >= netCapacity()) haulNet();
                    simStep();
                    steps++;
                }
                keys = {};
                out.push({ level: lv, state, landed, quota: LEVELS[lv - 1].quota, timeLeft, score });
            }
            return out;
        });

        for (const r of runs) {
            expect(r.landed, `level ${r.level} (${r.quota} wanted) was landed`).toBeGreaterThanOrEqual(r.quota);
            expect(['cleared', 'won'], `level ${r.level} ended cleared`).toContain(r.state);
            expect(r.timeLeft, `level ${r.level} finished with time to spare`).toBeGreaterThan(5);
        }
    });
});

// ---------------------------------------------------------------------------
// Tap or drag
//
// On a phone the only way to steer is to drag a finger across the water, so a
// drag must not also mean "cast" or "haul". A tap - a press that goes down and
// comes up in the same place - still works the handle.
// ---------------------------------------------------------------------------
test.describe('tap or drag', () => {
    async function pointAt(page, x, y) {
        const box = await page.locator('#canvas').boundingBox();
        return { x: box.x + (x / 640) * box.width, y: box.y + (y / 520) * box.height };
    }

    test('a drag across the water steers without casting the net', async ({ page }) => {
        await sandbox(page);
        const a = await pointAt(page, 120, 300);
        const b = await pointAt(page, 520, 300);
        await page.mouse.move(a.x, a.y);
        await page.mouse.down();
        await page.mouse.move(b.x, b.y, { steps: 10 });
        await page.mouse.up();
        expect((await snapshot(page)).net.mode).toBe('stowed');
        await step(page, 60);
        expect((await snapshot(page)).boat.x).toBeGreaterThan(100);
    });

    test('a drag while the net is down steers it without hauling it', async ({ page }) => {
        await sandbox(page);
        await page.evaluate(() => { castNet(); net.x = 500; });
        const a = await pointAt(page, 500, 300);
        const b = await pointAt(page, 80, 300);
        await page.mouse.move(a.x, a.y);
        await page.mouse.down();
        await page.mouse.move(b.x, b.y, { steps: 10 });
        await page.mouse.up();
        expect((await snapshot(page)).net.mode).toBe('down');
        await step(page, 60);
        expect((await snapshot(page)).net.x).toBeLessThan(500);
    });

    test('a press that barely moves is still a tap', async ({ page }) => {
        await sandbox(page);
        const a = await pointAt(page, 320, 260);
        await page.mouse.move(a.x, a.y);
        await page.mouse.down();
        await page.mouse.move(a.x + 2, a.y + 1);
        await page.mouse.up();
        expect((await snapshot(page)).net.mode).toBe('down');
    });
});

// ---------------------------------------------------------------------------
// Fitting a small screen
// ---------------------------------------------------------------------------
test.describe('a small screen', () => {
    test('loads the shared touch layer', () => {
        const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
        expect(html).toContain('../shared/touch-controls.js');
        expect(html).toMatch(/TouchControls\.init\(/);
    });

    test('a narrow window never scrolls sideways', async ({ page }) => {
        await page.setViewportSize({ width: 360, height: 640 });
        await page.waitForTimeout(100);
        const m = await page.evaluate(() => {
            const r = document.getElementById('canvas').getBoundingClientRect();
            return {
                scrollWidth: document.documentElement.scrollWidth,
                innerWidth: window.innerWidth,
                left: r.left,
                right: r.right,
            };
        });
        expect(m.scrollWidth).toBeLessThanOrEqual(m.innerWidth + 1);
        expect(m.left).toBeGreaterThanOrEqual(-1);
        expect(m.right).toBeLessThanOrEqual(m.innerWidth + 1);
    });

    test('the sea still fits above the fold on a short, wide window', async ({ page }) => {
        await page.setViewportSize({ width: 740, height: 420 });
        await page.waitForTimeout(100);
        const m = await page.evaluate(() => {
            const r = document.getElementById('canvas').getBoundingClientRect();
            return { h: r.height, viewport: window.innerHeight };
        });
        expect(m.h).toBeLessThanOrEqual(m.viewport);
        // and it is still the main event, not a postage stamp under the title
        expect(m.h / m.viewport).toBeGreaterThan(0.45);
    });

    test('the five readouts stay on one row on a phone-sized screen', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.waitForTimeout(100);
        const rows = await page.evaluate(() =>
            [...document.querySelectorAll('.stat')].map((el) => Math.round(el.getBoundingClientRect().top)));
        expect(rows.length).toBe(5);
        expect(new Set(rows).size, 'all five readouts share one row').toBe(1);
    });
});
