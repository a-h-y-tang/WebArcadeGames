// The twelve towers, how barrels and hurdles behave in them, menus, high
// scores, saves and window sizes. barrel-climb.spec.js holds the original rules.
const { test, expect } = require('@playwright/test');
const { GAME_URL, SETTLE, open, finishWith } = require('./helpers');
const { climbTower } = require('./careful-climber');

test.describe('the twelve towers', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('each has a name, a verse, a reference and a layout of its own', async ({ page }) => {
        const towers = await page.evaluate(() => TOWERS);
        expect(towers).toHaveLength(12);
        for (const t of towers) {
            expect(t.name).toBeTruthy();
            expect(t.verse.length).toBeGreaterThan(10);
            expect(t.ref).toMatch(/^(\d )?[A-Z][a-z]+ \d+:\d+$/);
        }
        expect(new Set(towers.map((t) => t.name)).size).toBe(12);
        const layout = ({ floors, ladders, hatch, goal }) => JSON.stringify([floors, ladders, hatch, goal]);
        expect(new Set(towers.map(layout)).size).toBe(12);
    });

    test('ladders stand on solid floor at both ends, clear of every edge', async ({ page }) => {
        const bad = await page.evaluate(() => {
            const out = [];
            TOWERS.forEach((t, i) => {
                loadTower(i + 1);
                const solid = (p, x) => [-15, 0, 15].every((d) => onPlatform(p, x + d));
                for (const l of ladders) {
                    if (!solid(platforms[l.floor], l.x) || !solid(platforms[l.floor + 1], l.x)) out.push([t.name, l]);
                }
                if (!solid(platforms[TOP_FLOOR], GOAL.x)) out.push([t.name, 'trumpet']);
                if (!onPlatform(platforms[TOP_FLOOR], HATCH.x)) out.push([t.name, 'store']);
                if (Math.abs(HATCH.x - GOAL.x) < 150) out.push([t.name, 'store too near']);
            });
            return out;
        });
        expect(bad).toEqual([]);
    });

    test('every hole can be jumped', async ({ page }) => {
        const r = await page.evaluate(() => ({
            widest: Math.max(...TOWERS.flatMap((t) => t.floors.flatMap((f) => f.slice(1).map((s, i) => s[0] - f[i][1])))),
            jump: (RUN_SPEED * 2 * -JUMP_V) / GRAVITY,
        }));
        expect(r.widest).toBeGreaterThan(0);
        expect(r.widest).toBeLessThanOrEqual(r.jump - 25); // room to take off early
    });

    test('every barrel finds its way out, whether or not it takes the ladders', async ({ page }) => {
        const stuck = await page.evaluate(() => {
            const out = [];
            for (let n = 1; n <= TOWERS.length; n++) {
                loadTower(n);
                level = n;
                for (const wantsLadder of [true, false]) {
                    for (const dir of [1, -1]) {
                        barrels.length = 0;
                        spawnBarrel({ wantsLadder, dir });
                        let t = 0;
                        while (barrels.length && t < 60) { updateBarrels(1 / 60); t += 1 / 60; }
                        if (barrels.length) out.push([n, wantsLadder, dir]);
                    }
                }
            }
            return out;
        });
        expect(stuck).toEqual([]);
    });

    test('barrels roll faster and come more often from each tower to the next', async ({ page }) => {
        const r = await page.evaluate(() => TOWERS.map((_, i) => { level = i + 1; return [barrelSpeed(), spawnInterval()]; }));
        for (let i = 1; i < r.length; i++) {
            expect(r[i][0]).toBeGreaterThan(r[i - 1][0]);
            expect(r[i][1]).toBeLessThan(r[i - 1][1]);
        }
    });

    for (let n = 1; n <= 12; n++) {
        test(`tower ${n} can be climbed by someone who only sees what is on the board`, async ({ page }) => {
            test.setTimeout(60_000);
            for (const seed of [7, 2026]) {
                const r = await climbTower(page, n, seed);
                expect(r, `seed ${seed}`).toMatchObject({ done: true });
                expect(r.bonus).toBeGreaterThan(0);
            }
        });
    }

    test('the trumpet clears a tower with its verse; the last one wins the game', async ({ page }) => {
        const reach = () => page.evaluate(() => { placePlayerOnFloor(TOP_FLOOR, GOAL.x); step(0.016); });
        await page.evaluate(() => startGame(10)); // counted from 0: the eleventh
        await reach();
        expect(await page.evaluate(() => state)).toBe('cleared');
        await expect(page.locator('#overlay-sub')).toContainText('Habakkuk 2:1');
        await page.waitForTimeout(SETTLE);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level])).toEqual(['running', 12]);
        await reach();
        expect(await page.evaluate(() => [state, level])).toEqual(['won', 12]);
        await expect(page.locator('#overlay-sub')).toContainText('Proverbs 18:10');
        await page.waitForTimeout(SETTLE);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, level, score])).toEqual(['running', 1, 0]);
    });

    test('a tower once reached can be chosen from the menu', async ({ page }) => {
        await expect(page.locator('#picker')).toBeHidden();
        await page.evaluate(() => { startGame(); placePlayerOnFloor(TOP_FLOOR, GOAL.x); step(0.016); });
        await page.reload();
        await expect(page.locator('#pick-name')).toHaveText('2. Tower of Edar'); // the furthest so far
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-name')).toHaveText('1. Tower in the Vineyard');
        await expect(page.locator('#btn-prev')).toHaveAttribute('aria-disabled', 'true');
        await page.locator('#btn-next').click();
        await expect(page.locator('#btn-next')).toHaveAttribute('aria-disabled', 'true');
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, level])).toEqual(['running', 2]);
    });

    test('the red of the last hit does not stay on the menu', async ({ page }) => {
        await page.evaluate(() => { startGame(); lives = 1; loseLife(); });
        expect(await page.evaluate(() => [state, hitFlash])).toEqual(['over', 0]);
    });

    test('Play Again takes up the tower where the game ended', async ({ page }) => {
        await page.evaluate(() => { startGame(3); endGame(); });
        await page.waitForTimeout(SETTLE);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, level, lives, score])).toEqual(['running', 4, 3, 0]);
    });
});

test.describe('barrels', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('turn round at the foot of a ladder, as they do after a fall', async ({ page }) => {
        const dir = await page.evaluate(() => {
            startGame();
            const l = ladders.find((x) => x.floor === 3);
            spawnBarrel({ x: l.x - 10, floor: 4, dir: 1, wantsLadder: true });
            for (let i = 0; i < 200 && barrels[0].floor !== 3; i++) updateBarrels(0.016);
            return barrels[0].dir;
        });
        expect(dir).toBe(-1);
    });

    test('bounce off the tower wall instead of rolling through it', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame();
            spawnBarrel({ x: 560, floor: 3, dir: 1, wantsLadder: false }); // this floor reaches the right wall
            let far = 0;
            for (let i = 0; i < 60; i++) { updateBarrels(0.016); far = Math.max(far, barrels[0].x); }
            return { n: barrels.length, dir: barrels[0].dir, floor: barrels[0].floor, far };
        });
        expect(r).toMatchObject({ n: 1, dir: -1, floor: 3 });
        expect(r.far).toBeLessThanOrEqual(600 - 11);
    });

    test('drop through a hole in the floor', async ({ page }) => {
        const r = await page.evaluate(() => {
            const n = TOWERS.findIndex((t) => t.floors[2].length === 2);
            startGame(n);
            const hole = TOWERS[n].floors[2][0][1];
            spawnBarrel({ x: hole - 20, floor: 2, dir: 1, wantsLadder: false });
            for (let i = 0; i < 200 && barrels[0].floor === 2; i++) updateBarrels(0.016);
            return barrels[0].floor;
        });
        expect(r).toBe(1);
    });

    test('from a store in the middle go left and right by turns', async ({ page }) => {
        const dirs = await page.evaluate(() => {
            startGame(TOWERS.findIndex((t) => t.hatch === 300));
            return [0, 1, 2, 3].map(() => spawnBarrel().dir);
        });
        expect(dirs).toEqual([1, -1, 1, -1]);
    });

    test('keep the same pace on a slow screen', async ({ page }) => {
        const [slow, fast] = await page.evaluate(() => [1 / 20, 1 / 120].map((dt) => {
            startGame();
            setSeed(5);
            placePlayerOnFloor(4, 200);
            jump();
            let peak = 999;
            for (let t = 0; t < 0.5; t += dt) { advance(dt); peak = Math.min(peak, player.y); }
            return peak;
        }));
        expect(Math.abs(slow - fast)).toBeLessThan(3);
    });
});

test.describe('hurdles', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    /** Jumps at x = 300 with a barrel at `x` rolling `dir`, then runs `dirs` until landing or a hit. */
    const hurdle = (page, x, dir, run = 0) => page.evaluate(([bx, d, r]) => {
        startGame();
        setPlayerX(300);
        spawnBarrel({ x: bx, floor: 0, dir: d });
        movePlayer(r);
        jump();
        for (let i = 0; i < 60 && lives === 3 && (i < 2 || !player.onGround); i++) step(1 / 60);
        movePlayer(0);
        return { score, lives };
    }, [x, dir, run]);

    test('a barrel that hits him pays nothing', async ({ page }) => {
        expect(await hurdle(page, 240, 1, -1)).toEqual({ score: 100, lives: 3 });
        expect(await hurdle(page, 215, 1)).toEqual({ score: 0, lives: 2 }); // jumped too soon
    });

    test('a jump beside a barrel that never crosses under him pays nothing', async ({ page }) => {
        expect(await hurdle(page, 322, 1)).toEqual({ score: 0, lives: 3 });
    });

    test('hurdles stop paying once the bonus has run out', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame();
            bonus = 0;
            setPlayerX(300);
            spawnBarrel({ x: 260, floor: 0, dir: 1 });
            jump();
            for (let i = 0; i < 40; i++) step(0.016);
            return { score, lives };
        });
        expect(r).toEqual({ score: 0, lives: 3 });
    });

    test('two at once pay twice', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame();
            setPlayerX(300);
            spawnBarrel({ x: 262, floor: 0, dir: 1 });
            spawnBarrel({ x: 338, floor: 0, dir: -1 });
            jump();
            for (let i = 0; i < 40; i++) step(0.016);
            return { score, lives };
        });
        expect(r).toEqual({ score: 200, lives: 3 });
    });
});

test.describe('keys', () => {
    test.beforeEach(async ({ page }) => { await open(page); });
    const dir = (page) => page.evaluate(() => player.dir);

    test('a key held through a lost life still works', async ({ page }) => {
        await page.keyboard.press('Space');
        await page.keyboard.down('ArrowRight');
        await page.evaluate(() => { spawnBarrel({ x: player.x, floor: 0 }); step(0.016); });
        expect(await page.evaluate(() => lives)).toBe(2);
        expect(await dir(page)).toBe(1);
        await page.keyboard.up('ArrowRight');
        expect(await dir(page)).toBe(0);
    });

    test('letting go of A with Shift down stops him', async ({ page }) => {
        await page.keyboard.press('Space');
        await page.keyboard.down('a');
        await page.keyboard.down('Shift');
        await page.keyboard.up('A');
        expect(await dir(page)).toBe(0);
    });

    test('losing the window pauses and lets go of every key', async ({ page }) => {
        await page.keyboard.press('Space');
        await page.keyboard.down('ArrowRight');
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await page.evaluate(() => [state, player.dir])).toEqual(['paused', 0]);
    });

    test('P pauses and goes on; Space goes on too, without jumping', async ({ page }) => {
        await page.keyboard.press('Space');
        await page.keyboard.press('p');
        expect(await page.evaluate(() => state)).toBe('paused');
        await page.keyboard.press('p');
        expect(await page.evaluate(() => state)).toBe('running');
        await page.keyboard.press('p');
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, player.onGround])).toEqual(['running', true]);
    });

    test('Space still held when the last life goes does not start again', async ({ page }) => {
        await page.keyboard.press('Space');
        await page.keyboard.down('Space');
        await page.evaluate(() => endGame());
        await page.keyboard.down('Space'); // the key repeating
        await page.waitForTimeout(SETTLE);
        await page.keyboard.down('Space');
        expect(await page.evaluate(() => state)).toBe('over');
        await page.keyboard.up('Space');
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => state)).toBe('running');
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        await page.keyboard.press('Space');
        await page.keyboard.press('Control+p');
        expect(await page.evaluate(() => state)).toBe('running');
    });

    test('Space on a menu button works that button only', async ({ page }) => {
        await page.locator('#btn-scores').focus();
        await page.keyboard.press('Space');
        await expect(page.locator('#overlay-title')).toHaveText('High Scores');
        expect(await page.evaluate(() => state)).toBe('idle');
        await page.keyboard.press('Space'); // the focus is on Menu
        await expect(page.locator('#overlay-title')).toHaveText('Barrel Climb');
    });
});

test.describe('high scores', () => {
    const rows = (page) => page.locator('#scores tbody tr');
    const five = JSON.stringify([500, 400, 300, 200, 100].map((score, i) => ({ name: `N${i}`, score, tower: 1 })));

    test('the menu opens them, empty at first', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Barrel Climb');
    });

    test('a top five score is signed, kept and shown from the menu', async ({ page }) => {
        await open(page, { 'barrel-climb-scores': five });
        await finishWith(page, 350);
        await page.locator('#name-input').fill('Ruth');
        await page.keyboard.press('Enter');
        await expect(rows(page)).toHaveCount(5);
        await expect(page.locator('#scores .mine')).toHaveText('3Ruth3501');
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(rows(page).nth(2)).toContainText('Ruth');
        await expect(page.getByText('N4')).toHaveCount(0);
    });

    test('a score outside the top five is not asked for a name, nor is nothing', async ({ page }) => {
        await open(page, { 'barrel-climb-scores': five });
        await finishWith(page, 100); // level with the fifth: the older stays
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(rows(page)).toHaveCount(5);
        await page.evaluate(() => localStorage.clear());
        await finishWith(page, 0);
        await expect(page.locator('#name-form')).toBeHidden();
    });

    test('a name is cut to twelve letters and shown as text; an empty one gets a stand-in', async ({ page }) => {
        await open(page);
        await finishWith(page, 50);
        await page.evaluate(() => { document.getElementById('name-input').value = '<b>x</b> and more'; });
        await page.locator('#name-form button').click();
        await expect(rows(page).first()).toContainText('<b>x</b> and');
        await finishWith(page, 60);
        await page.locator('#name-input').fill('   ');
        await page.locator('#name-form button').click();
        await expect(rows(page).first()).toContainText('Watchman');
    });

    test('a score left unsigned is kept under the last name, once', async ({ page }) => {
        await open(page, { 'barrel-climb-name': 'Joel' });
        await finishWith(page, 70);
        await expect(page.locator('#name-input')).toHaveValue('Joel');
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Joel', score: 70, tower: 1 }]);
    });

    for (const [how, leave] of [
        ['from the pause card', async (page) => { await page.keyboard.press('p'); await page.locator('#btn-home').click(); }],
        ['by closing the page', (page) => page.reload()],
    ]) {
        test(`a game left ${how} keeps its score, once`, async ({ page }) => {
            await open(page);
            await page.evaluate(() => { startGame(1); score = 900; });
            await leave(page);
            expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Watchman', score: 900, tower: 2 }]);
            await expect(page.locator('#best')).toHaveText('900');
        });
    }

    /** Phones often drop a hidden page without another word to it. */
    const hide = (page, hidden) => page.evaluate((h) => {
        Object.defineProperty(document, 'hidden', { value: h, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    const saves = (page) => page.evaluate(() => ({ ...localStorage }));

    test('a game whose page is dropped while hidden keeps its score, once', async ({ page }) => {
        await open(page, { 'barrel-climb-name': 'Joel' });
        await page.evaluate(() => { startGame(1); score = 900; });
        await hide(page, true);
        const left = await saves(page); // what the phone still has afterwards
        await page.evaluate(() => { startGame(); }); // so that closing this page saves nothing
        await open(page, left);
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Joel', score: 900, tower: 2 }]);
        await expect(page.locator('#best')).toHaveText('900');
        await page.reload();
        expect(await page.evaluate(() => loadScores())).toHaveLength(1);
    });

    test('coming back to a hidden game and finishing it does not list it twice', async ({ page }) => {
        await open(page);
        await page.evaluate(() => { startGame(); score = 900; });
        await hide(page, true);
        await hide(page, false);
        await page.evaluate(() => { resumeGame(); score = 1000; endGame(); });
        await page.waitForTimeout(SETTLE);
        await page.locator('#name-form button').click();
        await page.reload();
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Watchman', score: 1000, tower: 1 }]);
    });

    test('a game open in another tab does not take back towers or the best score', async ({ page }) => {
        await open(page);
        await page.evaluate(() => { // saved by the other tab since this one was opened
            localStorage.setItem('barrel-climb-reached', '6');
            localStorage.setItem('barrel-climb-best', '99999');
            startGame();
            placePlayerOnFloor(TOP_FLOOR, GOAL.x);
            step(0.016);
        });
        expect(await saves(page)).toMatchObject({ 'barrel-climb-reached': '6', 'barrel-climb-best': '99999' });
    });

    test('damaged saves are ignored', async ({ page }) => {
        await open(page, {
            'barrel-climb-best': 'lots',
            'barrel-climb-reached': '99',
            'barrel-climb-scores': JSON.stringify([null, 4, { name: 'A', score: -1, tower: 1 }, { name: 'B', score: 5, tower: 77 }, { name: 'C', score: 9, tower: 2 }]),
        });
        await expect(page.locator('#best')).toHaveText('9');
        await expect(page.locator('#picker')).toBeHidden();
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'C', score: 9, tower: 2 }]);
        await page.evaluate(() => localStorage.setItem('barrel-climb-scores', '{oops'));
        expect(await page.evaluate(() => loadScores())).toEqual([]);
    });

    test('the game plays and scores with storage blocked', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } });
        });
        await page.goto(GAME_URL);
        await finishWith(page, 80);
        await page.locator('#name-form button').click();
        await expect(rows(page)).toHaveCount(1);
        expect(errors).toEqual([]);
    });
});

test.describe('any screen', () => {
    for (const [w, h] of [[1280, 720], [1920, 1080], [1024, 600], [800, 400], [360, 640], [768, 1024]]) {
        test(`everything fits at ${w}×${h}`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            await open(page);
            await page.evaluate(() => startGame());
            await page.waitForTimeout(100);
            const r = await page.evaluate(() => ({
                w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight,
                c: document.getElementById('canvas').getBoundingClientRect().toJSON(),
            }));
            expect(r.w).toBeLessThanOrEqual(w);
            expect(r.h).toBeLessThanOrEqual(h);
            expect(r.c.width / r.c.height).toBeCloseTo(1.25, 1);
            expect(Math.max(r.c.width / w, r.c.height / h)).toBeGreaterThan(0.6);
        });
    }

    test('every card scrolls to its buttons in a short window', async ({ page }) => {
        await page.setViewportSize({ width: 480, height: 260 });
        await open(page, { 'barrel-climb-reached': '12' });
        await page.locator('#btn-start').click(); // Playwright scrolls to it, or fails
        expect(await page.evaluate(() => state)).toBe('running');
    });
});
