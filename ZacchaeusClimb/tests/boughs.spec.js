// The twelve boughs, the branches they are made of, lives, high scores, saves
// and window sizes. zacchaeus-climb.spec.js holds the original rules.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const SETTLE = 600; // a little over the pause after a run ends

/** Opens the game with these things already saved, and the clock in the test's hands. */
async function open(page, saved = {}) {
    // Not with addInitScript: on file:// pages, storage it has touched is sometimes
    // empty after a reload, which this suite tests.
    await page.goto(GAME_URL);
    if (Object.keys(saved).length) {
        await page.evaluate((items) => {
            for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v);
        }, saved);
        await page.reload();
    }
    await page.evaluate(() => { autoStep = false; });
}

const start = (page, stageIndex = 0, seed = 7) =>
    page.evaluate(([i, s]) => startGame(i, s), [stageIndex, seed]);

/** Ends the run in hand with this score, and waits until the page takes presses. */
async function finish(page, points) {
    await page.evaluate((n) => { score = n; endGame(); }, points);
    await page.waitForTimeout(SETTLE);
}

const scoreRows = (page) => page.locator('#scores tbody tr');
const savedScores = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('zacchaeusclimb-scores')));
const list = (...points) => JSON.stringify(points.map((score, i) => ({ name: `P${i + 1}`, score, stage: 1 })));

/** Puts one branch of the given type under a falling Zacchaeus and lands him on it. */
const landOn = (page, type) => page.evaluate((t) => {
    platforms.length = 0;
    platforms.push({ x: 166, y: 400, w: 68, h: PLATFORM_H, type: t, alive: true, vx: 0 });
    Object.assign(player, { x: 183, y: 400 - PLAYER_H - 2, vy: 0.3 });
    step(16);
    return { vy: player.vy, alive: platforms[0].alive, state };
}, type);

test.describe('the twelve boughs', () => {
    test.beforeEach(({ page }) => open(page));

    test('there are twelve, each named, each with a verse, each longer than the last', async ({ page }) => {
        const boughs = await page.evaluate(() => STAGES);
        expect(boughs).toHaveLength(12);
        expect(new Set(boughs.map((b) => b.name)).size).toBe(12);
        boughs.forEach((b, i) => {
            expect(b.verse).toMatch(/\S/);
            expect(b.ref).toMatch(/^[A-Z][a-z]+ \d+:\d+/);
            if (i) expect(b.length).toBeGreaterThan(boughs[i - 1].length);
        });
    });

    test('every next branch is within reach, up and across, on every bough', async ({ page }) => {
        const bad = await page.evaluate(() => {
            const out = [];
            for (let i = 0; i < STAGES.length; i++) {
                for (let seed = 1; seed <= 20; seed++) {
                    startGame(i, seed);
                    fillPlatformsUpTo(-1e6);
                    const chain = platforms.filter((p) => p.type !== 'breakable').sort((a, b) => b.y - a.y);
                    for (let n = 1; n < chain.length; n++) {
                        const [from, to] = [chain[n - 1], chain[n]];
                        const gap = from.y - to.y;
                        if (gap <= 0 || gap > 95) out.push(`bough ${i + 1} seed ${seed}: gap ${gap}`);
                        if (from.type === 'moving' || to.type === 'moving') continue; // it comes to him
                        const across = Math.abs(wrapDelta(from.x + from.w / 2, to.x + to.w / 2));
                        const need = across - to.w / 2 - PLAYER_W / 2;
                        const air = JUMP_VELOCITY / GRAVITY + Math.sqrt(2 * (JUMP_VELOCITY ** 2 / (2 * GRAVITY) - gap) / GRAVITY);
                        const speed = MOVE_SPEED - (STAGES[i].wind || 0);
                        if (need > air * speed) out.push(`bough ${i + 1} seed ${seed}: ${need} across`);
                    }
                }
            }
            return out;
        });
        expect(bad).toEqual([]);
    });

    test('a branch that breaks under him is never followed by one that sways', async ({ page }) => {
        // He cannot wait on a branch that is gone.
        const bad = await page.evaluate(() => {
            let n = 0;
            for (let i = 0; i < STAGES.length; i++) {
                for (let seed = 1; seed <= 20; seed++) {
                    startGame(i, seed);
                    fillPlatformsUpTo(-1e6);
                    const chain = platforms.filter((p) => p.type !== 'breakable').sort((a, b) => b.y - a.y);
                    chain.forEach((p, k) => { if (p.type === 'frail' && chain[k + 1].type === 'moving') n++; });
                }
            }
            return n;
        });
        expect(bad).toBe(0);
    });

    test('each bough can be climbed by steering alone', async ({ page }) => {
        test.setTimeout(60_000);
        const failed = await page.evaluate(() => {
            // A plain climber: heads for the next safe branch if it can be there in
            // time, and otherwise comes down where it is.
            function climb(i, seed) {
                startGame(i, seed);
                let from = platforms[0];
                let wasUp = true;
                for (let t = 0; t < 400_000 && state === 'running'; t += 8) {
                    const feet = player.y + player.h;
                    const up = player.vy < 0;
                    if (up && !wasUp) {
                        const under = platforms.filter((p) => p.type !== 'breakable' && Math.abs(p.y - feet) < 12);
                        if (under.length) from = under[0];
                    }
                    wasUp = up;
                    const timeTo = (y) => {
                        const d = player.vy ** 2 + 2 * GRAVITY * (y - feet);
                        return d < 0 ? -1 : (-player.vy + Math.sqrt(d)) / GRAVITY;
                    };
                    const plan = (p) => {
                        const time = timeTo(p.y);
                        let x = p.x + p.vx * time;
                        const room = WIDTH - p.w;
                        if (x < 0) x = -x;
                        if (x > room) x = 2 * room - x;
                        const d = wrapDelta(player.x + player.w / 2, x + p.w / 2);
                        return { d, ok: time > 0 && Math.abs(d) - p.w / 2 < time * (MOVE_SPEED - (STAGES[i].wind || 0)) };
                    };
                    const safe = platforms.filter((p) => p.alive && p.type !== 'breakable');
                    const goal = safe.filter((p) => p.y < from.y - 1).sort((a, b) => b.y - a.y).map(plan).slice(0, 1).filter((q) => q.ok)[0]
                        || (from.alive ? plan(from) : safe.filter((p) => p.y > feet).map(plan).filter((q) => q.ok)[0]) || { d: 0 };
                    keys.ArrowLeft = goal.d < -4;
                    keys.ArrowRight = goal.d > 4;
                    step(8);
                }
                keys.ArrowLeft = keys.ArrowRight = false;
                return state;
            }
            const out = [];
            for (let i = 0; i < STAGES.length; i++) {
                for (const seed of [1, 2, 3]) {
                    const end = climb(i, seed);
                    if (end !== (i === STAGES.length - 1 ? 'won' : 'cleared')) out.push(`bough ${i + 1}, seed ${seed}: ${end}, height ${Math.round(height)}`);
                }
            }
            return out;
        });
        expect(failed).toEqual([]);
    });

    test('a dry twig is level with a safe branch and clear of it', async ({ page }) => {
        const r = await page.evaluate(() => {
            const out = { twigs: 0, bad: 0 };
            for (let i = 0; i < STAGES.length; i++) {
                for (let seed = 1; seed <= 20; seed++) {
                    startGame(i, seed);
                    fillPlatformsUpTo(-1e6);
                    for (const t of platforms.filter((p) => p.type === 'breakable')) {
                        out.twigs++;
                        const safe = platforms.find((p) => p.type !== 'breakable' && p.y === t.y);
                        if (!safe || t.x < 0 || t.x + t.w > WIDTH || (t.x < safe.x + safe.w && safe.x < t.x + t.w)) out.bad++;
                    }
                }
            }
            return out;
        });
        expect(r.twigs).toBeGreaterThan(100);
        expect(r.bad).toBe(0);
    });

    test('the view stops once the lookout is in place', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(0, 3);
            scrollBy(climbOf(0) - 5);
            Object.assign(player, { y: CAMERA_LINE - 60, vy: -0.3 });
            step(16);
            return [height - climbOf(0), platforms.find((p) => p.type === 'lookout').y - LOOKOUT_Y];
        });
        r.forEach((n) => expect(n).toBeCloseTo(0, 5));
    });

    test('landing on the lookout finishes the bough, and Space goes on to the next', async ({ page }) => {
        await start(page);
        expect((await landOn(page, 'lookout')).state).toBe('cleared');
        await expect(page.locator('#overlay-title')).toContainText('The Lowest Bough');
        await expect(page.locator('#overlay-sub')).toContainText('Luke 19:1');
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => state)).toBe('cleared'); // too soon: left over from play
        await page.waitForTimeout(SETTLE);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, stage])).toEqual(['running', 1]);
        await expect(page.locator('#stage')).toHaveText('2/12');
    });

    test('the score carries from bough to bough, and a rest gives back one life', async ({ page }) => {
        await start(page);
        await page.evaluate(() => { bank = 500; height = 300; lives = 1; });
        await landOn(page, 'lookout');
        await page.evaluate(() => nextStage());
        const climb = await page.evaluate(() => climbOf(0));
        expect(await page.evaluate(() => [score, lives, height])).toEqual([500 + climb, 2, 0]);
    });

    test('lives never go above three', async ({ page }) => {
        await start(page);
        await landOn(page, 'lookout');
        await page.evaluate(() => nextStage());
        expect(await page.evaluate(() => lives)).toBe(3);
    });

    test('the top of the tree ends the climb with Luke 19:5', async ({ page }) => {
        await start(page, 11);
        await page.evaluate(() => { bank = 1000; lives = 2; });
        expect((await landOn(page, 'lookout')).state).toBe('won');
        await expect(page.locator('#overlay-sub')).toContainText('Luke 19:5');
        expect(await page.evaluate(() => score - climbOf(11) - 2 * LIFE_POINTS)).toBe(1000);
    });

    test('leaving from a lookout keeps the score and offers the next bough', async ({ page }) => {
        await start(page);
        await landOn(page, 'lookout');
        await page.evaluate(() => { score = 900; });
        await page.waitForTimeout(SETTLE);
        await page.locator('#btn-home').click();
        await expect(page.locator('#pick-name')).toContainText('2.');
        await expect(page.locator('#best')).toHaveText('900');
        expect(await savedScores(page)).toEqual([{ name: 'Climber', score: 900, stage: 1 }]);
    });

    test('a bough once reached can be chosen from the menu', async ({ page }) => {
        await expect(page.locator('#picker')).toBeHidden();
        await start(page);
        await landOn(page, 'lookout');
        await page.reload();
        await expect(page.locator('#picker')).toBeVisible();
        await expect(page.locator('#pick-name')).toContainText('2.');
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-name')).toContainText('1.');
        await page.locator('#btn-next').click();
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, stage, score])).toEqual(['running', 1, 0]);
    });
});

test.describe('branches, figs and wind', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); });

    test('a springy branch throws him higher', async ({ page }) => {
        const { vy, alive } = await landOn(page, 'springy');
        expect(vy).toBeCloseTo(await page.evaluate(() => -SPRING_VELOCITY), 5);
        expect(vy).toBeLessThan(-0.62);
        expect(alive).toBe(true);
    });

    test('a frail branch bounces him once and is gone', async ({ page }) => {
        const { vy, alive } = await landOn(page, 'frail');
        expect(vy).toBeCloseTo(-0.62, 5);
        expect(alive).toBe(false);
    });

    test('a broken branch grows back when he lands below it, so he is never stranded', async ({ page }) => {
        const alive = await page.evaluate(() => {
            const at = (y, type) => ({ x: 166, y, w: 68, h: PLATFORM_H, type, alive: true, vx: 0 });
            platforms = [at(400, 'normal'), at(320, 'frail')];
            Object.assign(player, { x: 183, y: 320 - PLAYER_H - 2, vy: 0.3 });
            step(16);
            const broken = platforms[1].alive;
            Object.assign(player, { x: 183, y: 400 - PLAYER_H - 2, vy: 0.3 });
            step(16);
            return [broken, platforms[1].alive];
        });
        expect(alive).toEqual([false, true]);
    });

    test('figs scroll with the branches', async ({ page }) => {
        const moved = await page.evaluate(() => {
            figs = [{ x: 20, y: 300 }];
            scrollBy(40);
            return figs[0].y;
        });
        expect(moved).toBe(340);
    });

    test('a fig is picked once, for points', async ({ page }) => {
        const got = await page.evaluate(() => {
            platforms.length = 0;
            figs = [{ x: 200, y: 400 }];
            Object.assign(player, { x: 183, y: 385, vy: -0.1 });
            const before = score;
            step(8); step(8);
            return [score - before, figs.length];
        });
        expect(got).toEqual([await page.evaluate(() => FIG_POINTS), 0]);
    });

    test('wind pushes him, less than he can steer, and only while it blows', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(STAGES.findIndex((s) => s.wind), 3);
            const shift = (t) => {
                windClock = t;
                platforms.length = 0;
                Object.assign(player, { x: 183, y: 300, vy: 0 });
                step(16);
                return Math.abs(player.x - 183);
            };
            const gust = (n) => { windClock = n * (WIND_CALM + WIND_BLOW) + WIND_CALM + 1; return Math.sign(windNow()); };
            return { turns: gust(0) * gust(1), calm: shift(0), blow: shift(WIND_CALM + WIND_BLOW / 2), steer: MOVE_SPEED * 16 };
        });
        expect(r.turns).toBe(-1);
        expect(r.calm).toBe(0);
        expect(r.blow).toBeGreaterThan(0);
        expect(r.blow).toBeLessThan(r.steer / 2);
    });

    test('half off the edge, he still lands on what is at the other side', async ({ page }) => {
        const vy = await page.evaluate(() => {
            platforms.length = 0;
            platforms.push({ x: 0, y: 400, w: 68, h: PLATFORM_H, type: 'normal', alive: true, vx: 0 });
            Object.assign(player, { x: WIDTH - 10, y: 400 - PLAYER_H - 2, vy: 0.3 });
            step(16);
            return player.vy;
        });
        expect(vy).toBeLessThan(0);
    });

    test('a slow frame does not drop him through a branch', async ({ page }) => {
        const vy = await page.evaluate(() => {
            platforms.length = 0;
            platforms.push({ x: 166, y: 400, w: 68, h: PLATFORM_H, type: 'normal', alive: true, vx: 0 });
            Object.assign(player, { x: 183, y: 400 - PLAYER_H - 5, vy: 1.2 });
            step(50);
            return player.vy;
        });
        expect(vy).toBeLessThan(0);
    });

    test('a bounce is as high at 30 frames a second as at 144', async ({ page }) => {
        const tops = await page.evaluate(() => [1000 / 30, 1000 / 144].map((dt) => {
            platforms.length = 0;
            generated.y = -1e9; // nothing new grows
            Object.assign(player, { x: 183, y: 500, vy: -JUMP_VELOCITY });
            let top = 500;
            for (let t = 0; t < 500; t += dt) { step(dt); top = Math.min(top, player.y); }
            return top;
        }));
        expect(Math.abs(tops[0] - tops[1])).toBeLessThan(1);
    });
});

test.describe('lives', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); });

    test('a fall costs a life and sets him on the lowest branch in view', async ({ page }) => {
        const r = await page.evaluate(() => {
            platforms.forEach((p) => { if (p.type === 'frail') p.alive = false; });
            const before = score;
            Object.assign(player, { y: HEIGHT + 5, vy: 0.5 });
            step(1);
            const lowest = Math.max(...platforms.filter((p) => p.type !== 'breakable' && p.y <= HEIGHT - 60).map((p) => p.y));
            const under = platforms.find((p) => p.y === lowest && Math.abs(p.y - (player.y + player.h)) < 1);
            return { state, lives, same: score === before, on: under && under.type, seen: player.y < HEIGHT - 40, waits: catchTime > 0 };
        });
        expect(r).toEqual({ state: 'running', lives: 2, same: true, on: 'normal', seen: true, waits: true });
        await expect(page.locator('#lives')).toHaveText('2');
    });

    test('he waits a moment, then climbs again', async ({ page }) => {
        const vys = await page.evaluate(() => {
            Object.assign(player, { y: HEIGHT + 5, vy: 0.5 });
            step(1);
            step(16);
            const waiting = player.vy;
            for (let t = 0; t <= CATCH_MS; t += 16) step(16);
            return [waiting, player.vy < 0];
        });
        expect(vys).toEqual([0, true]);
    });

    test('a swaying branch that caught him carries him along while he waits', async ({ page }) => {
        const r = await page.evaluate(() => {
            platforms = [{ x: 100, y: 500, w: 60, h: PLATFORM_H, type: 'moving', alive: true, vx: MOVING_SPEED }];
            Object.assign(player, { y: HEIGHT + 5, vy: 0.5 });
            step(1);
            const before = player.x;
            step(160);
            return { moved: player.x - before, offMiddle: player.x + player.w / 2 - platforms[0].x - 30 };
        });
        expect(r.moved).toBeGreaterThan(10);
        expect(r.offMiddle).toBeCloseTo(0, 5);
    });

    test('a cracked branch that broke is whole again when it catches him', async ({ page }) => {
        const r = await page.evaluate(() => {
            platforms = [{ x: 100, y: 500, w: 60, h: PLATFORM_H, type: 'frail', alive: false, vx: 0 }];
            Object.assign(player, { y: HEIGHT + 5, vy: 0.5 });
            step(1);
            return [platforms[0].alive, player.y + player.h];
        });
        expect(r).toEqual([true, 500]);
    });

    test('the third fall ends the climb', async ({ page }) => {
        const s = await page.evaluate(() => {
            for (let i = 0; i < 3; i++) { Object.assign(player, { y: HEIGHT + 5, vy: 0.5 }); catchTime = 0; step(1); }
            return state;
        });
        expect(s).toBe('over');
    });
});

test.describe('input', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('an arrow still held when he falls does not start another climb', async ({ page }) => {
        await start(page);
        await page.keyboard.down('ArrowLeft');
        await page.evaluate(() => endGame());
        await page.waitForTimeout(SETTLE);
        await page.keyboard.down('ArrowLeft'); // a repeat
        expect(await page.evaluate(() => state)).toBe('over');
    });

    test('letting go of A with Shift down stops him', async ({ page }) => {
        await start(page);
        await page.keyboard.down('a');
        expect(await page.evaluate(() => steering())).toBe(-1);
        await page.keyboard.down('Shift');
        await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keyup', { key: 'A', bubbles: true })));
        expect(await page.evaluate(() => steering())).toBe(0);
    });

    test('leaving the window pauses, and lets go of every key', async ({ page }) => {
        await start(page);
        await page.keyboard.down('ArrowRight');
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await page.evaluate(() => [state, steering()])).toEqual(['paused', 0]);
    });

    test('so does hiding the tab, and lets go of the mouse', async ({ page }) => {
        await start(page);
        await page.locator('#canvas').hover({ position: { x: 5, y: 50 } });
        await page.mouse.down();
        expect(await page.evaluate(() => steering())).toBe(-1);
        const after = await page.evaluate(() => {
            Object.defineProperty(document, 'hidden', { value: true });
            document.dispatchEvent(new Event('visibilitychange'));
            return [state, steering()];
        });
        expect(after).toEqual(['paused', 0]);
    });

    test('P goes on from exactly where he was', async ({ page }) => {
        await start(page, 2);
        const now = () => page.evaluate(() => [state, stage, height, score, player.x, player.y, player.vy]);
        await page.evaluate(() => { scrollBy(300); step(200); });
        const before = await now();
        await page.keyboard.press('p');
        await page.keyboard.press('p');
        expect(await now()).toEqual(before);
    });

    test('arrows choose a bough while the picker has the focus, and Space starts after a click', async ({ page }) => {
        await page.evaluate(() => { reached = 5; showScreen('menu'); });
        await page.locator('#btn-next').focus();
        await page.keyboard.press('ArrowRight');
        expect(await page.evaluate(() => [state, pick])).toEqual(['idle', 1]);
        await page.locator('#btn-next').click();
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, stage])).toEqual(['running', 2]);
    });

    test('Enter held while saving a name does not start a new climb', async ({ page }) => {
        await start(page);
        await finish(page, 90);
        await page.keyboard.down('Enter');
        await page.keyboard.down('Enter'); // a repeat, now on Play Again
        expect(await page.evaluate(() => state)).toBe('over');
        await expect(page.locator('#scores .mine')).toBeVisible();
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        await start(page);
        await page.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', ctrlKey: true, bubbles: true })));
        expect(await page.evaluate(() => state)).toBe('running');
    });

    test('holding the mouse on a side of the tree steers that way', async ({ page }) => {
        await start(page);
        const box = await page.locator('#canvas').boundingBox();
        await page.mouse.move(box.x + box.width * 0.8, box.y + box.height / 2);
        await page.mouse.down();
        expect(await page.evaluate(() => steering())).toBe(1);
        await page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2);
        expect(await page.evaluate(() => steering())).toBe(-1);
        await page.mouse.up();
        expect(await page.evaluate(() => steering())).toBe(0);
    });

    test('Space on a menu button works that button only', async ({ page }) => {
        await page.locator('#btn-scores').focus();
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => state)).toBe('idle');
        await expect(page.locator('#overlay-title')).toHaveText('High Scores');
    });
});

test.describe('high scores', () => {
    test('the menu opens them, empty at first', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Zacchaeus Climb');
    });

    test('a top five score asks for a name, saves it and marks the row', async ({ page }) => {
        await open(page, { 'zacchaeusclimb-scores': list(900, 300) });
        await start(page, 2);
        await finish(page, 500);
        await page.locator('#name-input').fill('Miriam');
        await page.keyboard.press('Enter');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores .mine')).toContainText('Miriam');
        expect(await savedScores(page)).toEqual([
            { name: 'P1', score: 900, stage: 1 }, { name: 'Miriam', score: 500, stage: 3 }, { name: 'P2', score: 300, stage: 1 },
        ]);
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(scoreRows(page)).toHaveCount(3);
        await expect(scoreRows(page).nth(1)).toContainText('Miriam');
    });

    test('the next climb offers the same name', async ({ page }) => {
        await open(page, { 'zacchaeusclimb-name': 'Miriam' });
        await start(page);
        await finish(page, 500);
        await expect(page.locator('#name-input')).toHaveValue('Miriam');
    });

    test('only five are kept, and a sixth place is not asked for a name', async ({ page }) => {
        await open(page, { 'zacchaeusclimb-scores': list(900, 800, 700, 600, 500) });
        await start(page);
        await finish(page, 500); // equal to the fifth: the older one stays
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(scoreRows(page)).toHaveCount(5);
        await start(page);
        await finish(page, 750);
        await page.locator('#name-form button').click();
        expect((await savedScores(page)).map((s) => s.score)).toEqual([900, 800, 750, 700, 600]);
    });

    test('nothing climbed is not a high score', async ({ page }) => {
        await open(page);
        await start(page);
        await finish(page, 0);
        await expect(page.locator('#name-form')).toBeHidden();
    });

    test('a name is shown as text, and an empty one gets a stand-in', async ({ page }) => {
        await open(page);
        await start(page);
        await finish(page, 10);
        await page.locator('#name-input').fill('<b>x</b>');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toContainText('<b>x</b>');
        await start(page);
        await finish(page, 20);
        await page.locator('#name-input').fill('   ');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toContainText('Climber');
    });

    test('a score left unsigned is kept', async ({ page }) => {
        await open(page);
        await start(page);
        await finish(page, 640);
        await page.reload();
        expect(await savedScores(page)).toEqual([{ name: 'Climber', score: 640, stage: 1 }]);
    });

    for (const where of ['cleared', 'paused', 'running']) {
        test(`so is the score of a climb when the page closes (${where})`, async ({ page }) => {
            await open(page);
            await start(page);
            await page.evaluate((s) => {
                score = 700;
                if (s === 'paused') pauseGame();
                if (s === 'cleared') { bank = 700 - climbOf(0); finishStage(); }
            }, where);
            await page.reload();
            expect(await savedScores(page)).toEqual([{ name: 'Climber', score: 700, stage: 1 }]);
            await expect(page.locator('#best')).toHaveText('700');
        });
    }

    test('a name typed before Play Again is remembered', async ({ page }) => {
        await open(page, { 'zacchaeusclimb-name': 'Ruth' });
        await start(page);
        await finish(page, 500);
        await page.locator('#name-input').fill('Miriam');
        await page.locator('#btn-start').click();
        await finish(page, 600);
        await expect(page.locator('#name-input')).toHaveValue('Miriam');
    });

    test('so is the score of a climb left from the pause menu, once', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { score = 440; pauseGame(); });
        await page.locator('#btn-home').click();
        expect(await savedScores(page)).toEqual([{ name: 'Climber', score: 440, stage: 1 }]);
        await page.reload();
        expect(await savedScores(page)).toHaveLength(1);
    });

    test('keys held from play do not end up in the name', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.down('d');
        await page.evaluate(() => { score = 50; endGame(); });
        await page.keyboard.down('d');
        await page.waitForTimeout(SETTLE);
        await page.keyboard.down('d');
        await expect(page.locator('#name-input')).toHaveValue('');
        await page.keyboard.up('d');
        await page.keyboard.type('Dan');
        await expect(page.locator('#name-input')).toHaveValue('Dan');
    });
});

test.describe('saves', () => {
    test('a best from before the list still counts', async ({ page }) => {
        await open(page, { 'doodlejump-best': '4321' });
        await expect(page.locator('#best')).toHaveText('4321');
    });

    test('damaged saves are ignored', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page, {
            'doodlejump-best': 'lots', 'zacchaeusclimb-reached': '99.5',
            'zacchaeusclimb-scores': '[{"name":5,"score":"x"},null,{"name":"Ok","score":10,"stage":2},{"name":"No","score":5,"stage":77}]',
        });
        await expect(page.locator('#best')).toHaveText('10');
        await expect(page.locator('#picker')).toBeHidden();
        await page.locator('#btn-scores').click();
        await expect(scoreRows(page)).toHaveCount(1);
        expect(errors).toEqual([]);
    });

    test('the game plays and scores with storage blocked', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await page.goto(GAME_URL);
        await page.evaluate(() => { autoStep = false; });
        await start(page);
        await finish(page, 70);
        await page.locator('#name-form button').click();
        await expect(scoreRows(page)).toHaveCount(1);
        expect(errors).toEqual([]);
    });
});

test.describe('window sizes', () => {
    for (const [w, h] of [[1920, 1080], [1280, 720], [1024, 600], [800, 480], [320, 568]]) {
        test(`everything fits at ${w}×${h}`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            await open(page);
            await start(page);
            await page.waitForTimeout(100);
            const m = await page.evaluate(() => ({
                over: [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight],
                r: canvas.getBoundingClientRect().toJSON(),
            }));
            expect(Math.max(...m.over)).toBeLessThanOrEqual(0);
            expect(m.r.top).toBeGreaterThanOrEqual(0);
            expect(m.r.bottom).toBeLessThanOrEqual(h);
            expect(m.r.height).toBeGreaterThan(h * 0.65);
            expect(m.r.width / m.r.height).toBeCloseTo(2 / 3, 1);
        });
    }

    test('every card fits a short window or scrolls to its buttons', async ({ page }) => {
        await page.setViewportSize({ width: 640, height: 320 });
        await open(page, { 'zacchaeusclimb-scores': list(5, 4, 3, 2, 1), 'zacchaeusclimb-reached': '5' });
        for (const id of ['#btn-start', '#btn-scores', '#btn-home']) {
            if (id === '#btn-home') await page.locator('#btn-scores').click();
            await page.locator(id).scrollIntoViewIfNeeded();
            await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
        }
    });
});
