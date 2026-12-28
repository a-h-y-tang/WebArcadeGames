// The twelve shafts, lives, lamp, water, held keys, screen fitting, and a
// regression test for each bug found in the polish pass (see DESIGN.md).
const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');
const SOLUTIONS = require('./solutions.json');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

// Stops the page's own loop, so only the test moves time on; adds helpers.
const freeze = (page) => page.evaluate(() => {
    window.requestAnimationFrame = () => 0;
    window.fill = (code) => {
        for (let y = 0; y < ROWS; y++)
            for (let x = 0; x < COLS; x++)
                grid[y][x] = (x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1) ? WALL : code;
        falling = new Set();
        ticks = 0;
    };
    window.run = (s) => { for (let t = 0; t < s - 1e-9; t += 0.01) update(0.01); };
});

test.beforeEach(async ({ page }) => {
    await page.goto(GAME_URL);
    await freeze(page);
});

test.describe('the twelve shafts', () => {
    test('each has a name, a verse, a quota and a lamp', async ({ page }) => {
        const r = await page.evaluate(() => LEVELS.map((l, i) => {
            const all = l.map.join('');
            const n = (c) => all.split(c).length - 1;
            return {
                shape: l.map.length === ROWS && l.map.every((row) => row.length === COLS),
                one: n('P') === 1 && n('E') === 1,
                enough: n('*') > l.need, ref: l.ref === 'Job 28:' + (i + 1),
                text: !!l.name && l.verse.length > 20, lamp: l.lamp >= 60,
            };
        }));
        expect(r.length).toBe(12);
        for (const l of r) expect(l).toEqual({ shape: true, one: true, enough: true, ref: true, text: true, lamp: true });
        expect(await page.evaluate(() => new Set(LEVELS.map((l) => l.name)).size)).toBe(12);
    });

    for (let i = 0; i < 12; i++) {
        test(`shaft ${i + 1} can be finished with time to spare`, async ({ page }) => {
            const r = await page.evaluate(({ i, moves }) => {
                unlocked = 11; chosen = i;
                startGame();
                const dir = { L: [-1, 0], R: [1, 0], U: [0, -1], D: [0, 1] };
                for (const c of moves) {
                    if (state !== 'running') break;
                    if (dir[c]) movePlayer(...dir[c]);
                    if (state === 'running') step();
                }
                return { state, lives, used: moves.length * STEP_S, lamp: LEVELS[i].lamp };
            }, { i, moves: SOLUTIONS[i] });
            expect(r.state).toBe(i === 11 ? 'won' : 'cleared');
            expect(r.lives).toBe(3);
            expect(r.used * 5).toBeLessThan(r.lamp);
        });
    }

    test('clearing a shaft unlocks the next and carries the score on', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(); score = 100; lamp = 30.4; lives = 2; win();
            const banked = score;
            proceed();
            return { banked, score, level, lives, state, collected, saved: localStorage.getItem('boulderdash-unlocked') };
        });
        expect(r).toEqual({ banked: 160, score: 160, level: 1, lives: 2, state: 'running', collected: 0, saved: '1' });
        await expect(page.locator('#shaft')).toHaveText('2/12');
        await expect(page.locator('#caption')).toContainText('Job 28:2');
    });

    test('the last shaft ends with the answer of Job 28:28', async ({ page }) => {
        await page.evaluate(() => { unlocked = 11; chosen = 11; startGame(); win(); });
        expect(await page.evaluate(() => state)).toBe('won');
        await expect(page.locator('#overlay-sub')).toContainText('the fear of the LORD, that is wisdom');
        await page.evaluate(() => proceed());
        expect(await page.evaluate(() => level)).toBe(0);
    });

    test('the picker reaches only unlocked shafts, and remembers them', async ({ page }) => {
        await expect(page.locator('#btn-next')).toBeDisabled();
        await page.evaluate(() => localStorage.setItem('boulderdash-unlocked', '3'));
        await page.reload();
        await expect(page.locator('#pick-name')).toContainText('4.');
        await expect(page.locator('#btn-next')).toBeDisabled();
        await page.keyboard.press('ArrowLeft');
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-name')).toContainText('2.');
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => level)).toBe(1);
    });

    test('nonsense in storage is ignored', async ({ page }) => {
        await page.evaluate(() => { localStorage.setItem('boulderdash-unlocked', '99'); localStorage.setItem('boulderdash-best', 'x'); });
        await page.reload();
        expect(await page.evaluate(() => [unlocked, best])).toEqual([11, 0]);
    });

    test('sapphires beyond the quota are worth double', async ({ page }) => {
        const s = await page.evaluate(() => {
            startGame(); fill(EMPTY); player = { x: 5, y: 5 };
            collected = required; score = 0; grid[5][6] = DIAMOND; movePlayer(1, 0);
            return score;
        });
        expect(s).toBe(50);
    });
});

test.describe('lives and lamp', () => {
    test('losing a life starts the shaft again with the score it began with', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(); score = 100; win(); proceed();
            const start = score;
            score += 75; collected = 3; lamp = 5; loseLife('x');
            const lost = state;
            proceed();
            return { lost, same: score === start, collected, level, lives, state, full: lamp === LEVELS[1].lamp };
        });
        expect(r).toEqual({ lost: 'lost', same: true, collected: 0, level: 1, lives: 2, state: 'running', full: true });
    });

    test('the third life lost ends the run; the next begins at the same shaft', async ({ page }) => {
        const r = await page.evaluate(() => {
            unlocked = 4; chosen = 4; startGame();
            loseLife('x'); proceed(); loseLife('x'); proceed(); loseLife('x');
            const s = state;
            proceed();
            return { s, level, lives, score };
        });
        expect(r).toEqual({ s: 'over', level: 4, lives: 3, score: 0 });
    });

    test('the lamp burns down, and going out costs a life', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(); fill(DIRT);
            const a = lamp; run(1); const b = lamp;
            lamp = 0.05; run(0.1);
            return { burned: a - b, state, lives };
        });
        expect(r.burned).toBeCloseTo(1, 1);
        expect(r.state).toBe('lost');
        expect(r.lives).toBe(2);
        await expect(page.locator('#overlay-sub')).toContainText(/lamp/i);
    });
});

test.describe('water', () => {
    test('runs down first, then sideways, and is held back by earth', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(); fill(DIRT); player = { x: 1, y: 1 };
            grid[5][5] = WATER; grid[6][5] = EMPTY; grid[6][6] = EMPTY;
            const seen = [];
            for (let i = 0; i < FLOW_TICKS * 4; i++) { step(); seen.push([grid[6][5], grid[6][6]].join()); }
            return { first: seen[FLOW_TICKS - 1], last: seen.at(-1), W: WATER, E: EMPTY, up: grid[4][5], side: grid[5][6], D: DIRT };
        });
        expect(r.first).toBe([r.W, r.E].join());
        expect(r.last).toBe([r.W, r.W].join());
        expect(r.up).toBe(r.D);
        expect(r.side).toBe(r.D);
    });

    test('cannot be walked into, but sweeps away a miner it reaches', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(); fill(DIRT); player = { x: 5, y: 5 };
            grid[5][5] = EMPTY; grid[5][6] = WATER;
            movePlayer(1, 0);
            const x = player.x;
            for (let i = 0; i < FLOW_TICKS && state === 'running'; i++) step();
            return { x, state, lives };
        });
        expect(r).toEqual({ x: 5, state: 'lost', lives: 2 });
    });

    test('stones sink through it and can be pushed in', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(); fill(DIRT); player = { x: 5, y: 5 };
            grid[5][6] = BOULDER; grid[5][7] = WATER; grid[6][7] = WATER;
            movePlayer(1, 0);
            const pushed = grid[5][7] === BOULDER;
            step();
            return { pushed, sunk: grid[6][7] === BOULDER };
        });
        expect(r).toEqual({ pushed: true, sunk: true });
    });
});

test.describe('bugs fixed', () => {
    test('a stone rolls right one cell per tick, the same as left', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(); fill(EMPTY); player = { x: 1, y: 1 };
            grid[11][8] = BOULDER; grid[12][8] = BOULDER;
            grid[11][7] = WALL;                 // only the right is free
            step();
            return { beside: grid[11][9] === BOULDER, below: grid[12][9] === BOULDER };
        });
        expect(r).toEqual({ beside: true, below: false });
    });

    test('a held key walks at the game\'s pace, whatever the keyboard repeats', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(); fill(DIRT); player = { x: 1, y: 5 };
            const down = (repeat) => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', repeat }));
            down(false);
            const first = player.x;
            for (let i = 0; i < 20; i++) down(true);
            const mashed = player.x;
            run(1);
            const walked = player.x;
            document.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowRight' }));
            run(1);
            return { first, mashed, walked, stopped: player.x };
        });
        expect(r.first).toBe(2);
        expect(r.mashed).toBe(2);
        expect(r.walked).toBeGreaterThanOrEqual(8);
        expect(r.walked).toBeLessThanOrEqual(11);
        expect(r.stopped).toBe(r.walked);
    });

    test('Caps Lock mid-press and losing focus both let go of the key', async ({ page }) => {
        const r = await page.evaluate(() => {
            const send = (type, key) => document.dispatchEvent(new KeyboardEvent(type, { key }));
            startGame(); fill(DIRT); player = { x: 1, y: 5 };
            send('keydown', 'd'); send('keyup', 'D'); run(1);
            const a = player.x;
            send('keydown', 'd'); window.dispatchEvent(new Event('blur')); run(1);
            return { a, b: player.x };
        });
        expect(r).toEqual({ a: 2, b: 3 });
    });

    test('browser shortcuts such as Ctrl+S are left alone', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(); fill(DIRT); player = { x: 5, y: 5 };
            const e = new KeyboardEvent('keydown', { key: 's', ctrlKey: true, cancelable: true });
            document.dispatchEvent(e);
            return { y: player.y, stolen: e.defaultPrevented };
        });
        expect(r).toEqual({ y: 5, stolen: false });
    });

    test('the pause button says what it does', async ({ page }) => {
        await page.evaluate(() => startGame());
        await page.keyboard.press('p');
        await expect(page.locator('#btn-start')).toHaveText('Resume');
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => state)).toBe('running');
    });

    test('a miner who is walled in can start the shaft again, for a life', async ({ page }) => {
        await expect(page.locator('#btn-restart')).toBeHidden();
        await page.evaluate(() => startGame());
        await page.keyboard.press('r');                     // only from the pause screen
        expect(await page.evaluate(() => lives)).toBe(3);
        await page.keyboard.press('p');
        await page.locator('#btn-restart').click();
        expect(await page.evaluate(() => [lives, state])).toEqual([2, 'running']);
        await page.keyboard.press('p');
        await page.keyboard.press('r');
        expect(await page.evaluate(() => [lives, state])).toEqual([1, 'running']);
        await page.keyboard.press('p');
        await page.keyboard.press('r');
        expect(await page.evaluate(() => [lives, state])).toEqual([0, 'over']);
    });

    test('a Space pressed in the heat of the moment does not skip the result', async ({ page }) => {
        await page.evaluate(() => { startGame(); loseLife('x'); });
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => state)).toBe('lost');
        await page.waitForTimeout(600);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => state)).toBe('running');
    });

    test('hiding the tab pauses', async ({ page }) => {
        const s = await page.evaluate(() => {
            startGame();
            Object.defineProperty(document, 'hidden', { get: () => true });
            document.dispatchEvent(new Event('visibilitychange'));
            return state;
        });
        expect(s).toBe('paused');
    });

    test('the game loads and plays when storage is blocked', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await page.reload();
        await page.locator('#btn-start').click();
        await page.evaluate(() => win());
        expect(await page.evaluate(() => state)).toBe('cleared');
        expect(errors).toEqual([]);
    });
});

test.describe('fitting the window', () => {
    for (const [w, h, min] of [[1280, 720, 700], [1024, 600, 560], [500, 800, 470], [700, 380, 380], [320, 560, 290]]) {
        test(`${w}x${h}: everything fits and the board is as big as it can be`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            await page.reload();
            await page.waitForTimeout(150);
            const r = await page.evaluate(() => {
                const c = canvas.getBoundingClientRect(), o = overlay;
                return {
                    w: c.width, left: c.left, right: c.right, top: c.top, bottom: c.bottom,
                    sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
                    spill: o.scrollHeight - o.clientHeight,
                };
            });
            expect(r.w).toBeGreaterThan(min);
            expect(r.left).toBeGreaterThanOrEqual(0);
            expect(r.right).toBeLessThanOrEqual(w);
            expect(r.top).toBeGreaterThanOrEqual(0);
            expect(r.bottom).toBeLessThanOrEqual(h);
            expect(r.sw).toBeLessThanOrEqual(w);
            expect(r.sh).toBeLessThanOrEqual(h);
            expect(r.spill).toBeLessThanOrEqual(0);
        });
    }

    test('a read-out that wraps onto another line does not push the board off', async ({ page }) => {
        await page.setViewportSize({ width: 470, height: 440 });
        await page.reload();
        const lines = () => page.evaluate(() => document.getElementById('hud').offsetHeight);
        const before = await lines();
        await page.evaluate(() => { startGame(); score = 123456789012345; syncHud(); });
        expect(await lines()).toBeGreaterThan(before);
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
        expect(await page.evaluate(() => canvas.getBoundingClientRect().bottom)).toBeLessThanOrEqual(440);
    });

    test('the board follows a window that is resized', async ({ page }) => {
        await page.reload();
        await page.setViewportSize({ width: 420, height: 700 });
        await expect.poll(() => page.evaluate(() => canvas.getBoundingClientRect().right)).toBeLessThanOrEqual(420);
    });
});
