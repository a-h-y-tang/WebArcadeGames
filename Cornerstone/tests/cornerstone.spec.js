const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

// ---------------------------------------------------------------------------
// Helpers
//
// Every spec runs with `autoStep = false`, so the requestAnimationFrame loop
// keeps drawing but stops advancing the simulation: time only moves when a
// spec calls `advance`. That takes all timing out of the tests.
// ---------------------------------------------------------------------------
const advance = (page, frames, dt = 1 / 60) =>
    page.evaluate(([f, d]) => {
        for (let i = 0; i < f; i++) step(d);
    }, [frames, dt]);

const quiet = (page) => page.evaluate(() => { autoStep = false; });

const snap = (page) =>
    page.evaluate(() => ({
        status: game.status,
        paused: game.paused,
        score: game.score,
        best: game.best,
        lives: game.lives,
        levelIndex: game.levelIndex,
        paddle: { ...game.paddle },
        balls: game.balls.map((b) => ({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, r: b.r })),
        bricks: game.bricks.map((b) => ({ col: b.col, row: b.row, x: b.x, y: b.y, w: b.w, h: b.h, kind: b.kind, hp: b.hp })),
        gifts: game.gifts.map((g) => ({ kind: g.kind, x: g.x, y: g.y })),
    }));

// Put a single chisel at a position with a velocity, in the playing state.
const setBall = (page, x, y, vx, vy) =>
    page.evaluate(([x, y, vx, vy]) => {
        game.status = 'playing';
        game.balls = [{ x, y, vx, vy, r: BALL_R }];
    }, [x, y, vx, vy]);

// Build a face by hand from {kind, x, y} stones and return what was built.
const setFace = (page, stones) =>
    page.evaluate((list) =>
        (game.bricks = list.map((s, i) => ({
            col: i, row: 0, kind: s.kind, hp: STONE[s.kind].hp,
            x: s.x, y: s.y, w: BRICK_W, h: BRICK_H,
        }))).map((b) => ({ col: b.col, row: b.row, kind: b.kind, x: b.x, y: b.y, w: b.w, h: b.h })),
    stones);

// A target stone in clear air at (200, 300), plus a spare far away so that
// freeing the target does not also clear the stage.
const TARGET = { x: 200, y: 300 };
const SPARE = { kind: 's', x: 20, y: 84 };

const faceWith = async (page, kind) => {
    const [target] = await setFace(page, [{ kind, ...TARGET }, SPARE]);
    return target;
};

// Send the chisel up into a stone from clear air below it.
const strikeFromBelow = async (page, b) => {
    await setBall(page, b.x + b.w / 2, b.y + b.h + 16, 0, -240);
    await advance(page, 8);
};

// Page coordinates for a point in canvas coordinates, honouring the canvas
// border and any CSS scaling.
const point = async (page, x, y) => {
    const m = await page.evaluate(() => {
        const r = canvas.getBoundingClientRect();
        return {
            left: r.left + (r.width - canvas.clientWidth) / 2,
            top: r.top + (r.height - canvas.clientHeight) / 2,
            scale: canvas.clientWidth / W,
        };
    });
    return { x: m.left + x * m.scale, y: m.top + y * m.scale };
};

const speed = (b) => Math.hypot(b.vx, b.vy);

test.describe('Cornerstone', () => {
    // The canvas is 620 tall and sits below the title and HUD, so the default
    // viewport cannot reach the board: give every spec room for the whole page.
    test.use({ viewport: { width: 1000, height: 1000 } });

    const errors = [];
    test.beforeEach(async ({ page }) => {
        errors.length = 0;
        page.on('pageerror', (e) => errors.push(String(e)));
        page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
        await page.goto(GAME_URL);
        await quiet(page);
    });

    // -------------------------------------------------------------------
    // Initial state
    // -------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is Cornerstone', async ({ page }) => {
            await expect(page).toHaveTitle('Cornerstone');
        });

        test('canvas is 480x620', async ({ page }) => {
            await expect(page.locator('#canvas')).toHaveAttribute('width', '480');
            await expect(page.locator('#canvas')).toHaveAttribute('height', '620');
        });

        test('loads with no page or console errors', async ({ page }) => {
            await page.waitForTimeout(250);
            expect(errors).toEqual([]);
        });

        test('the title quotes the cornerstone verse', async ({ page }) => {
            await expect(page.locator('#verse')).toContainText(/cornerstone/i);
            await expect(page.locator('#verse')).toContainText(/118/);
        });

        test('HUD starts at nothing scored, three chisels, first stage', async ({ page }) => {
            await expect(page.locator('#score')).toHaveText('0');
            await expect(page.locator('#chisels')).toHaveText('3');
            await expect(page.locator('#stage')).toHaveText('Quarry Face');
        });

        test('one chisel is docked on the board, waiting', async ({ page }) => {
            const s = await snap(page);
            expect(s.status).toBe('ready');
            expect(s.balls).toHaveLength(1);
            expect(s.balls[0].vx).toBe(0);
            expect(s.balls[0].vy).toBe(0);
            expect(s.balls[0].x).toBeCloseTo(s.paddle.x + s.paddle.w / 2, 1);
            expect(s.balls[0].y).toBeCloseTo(s.paddle.y - s.balls[0].r, 1);
        });

        test('the first face is built from the level-1 layout', async ({ page }) => {
            const s = await snap(page);
            expect(s.bricks.length).toBeGreaterThan(20);
            // Every stone sits inside the canvas, above the board.
            for (const b of s.bricks) {
                expect(b.x).toBeGreaterThanOrEqual(0);
                expect(b.x + b.w).toBeLessThanOrEqual(480);
                expect(b.y).toBeGreaterThan(0);
                expect(b.y + b.h).toBeLessThan(s.paddle.y);
            }
            // No two stones share a cell.
            const cells = s.bricks.map((b) => `${b.row},${b.col}`);
            expect(new Set(cells).size).toBe(cells.length);
        });

        test('the overlay is hidden until something happens', async ({ page }) => {
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('the status line explains how to launch', async ({ page }) => {
            await expect(page.locator('#status')).toContainText(/space|click|tap/i);
        });
    });

    // -------------------------------------------------------------------
    // Controls
    // -------------------------------------------------------------------
    test.describe('controls', () => {
        test('moving the pointer moves the board under it', async ({ page }) => {
            const p = await point(page, 150, 600);
            await page.mouse.move(p.x, p.y);
            const s = await snap(page);
            expect(s.paddle.x + s.paddle.w / 2).toBeCloseTo(150, 0);
        });

        test('the board stops at the left wall', async ({ page }) => {
            const p = await point(page, 2, 600);
            await page.mouse.move(p.x, p.y);
            const s = await snap(page);
            expect(s.paddle.x).toBe(0);
        });

        test('the board stops at the right wall', async ({ page }) => {
            const p = await point(page, 478, 600);
            await page.mouse.move(p.x, p.y);
            const s = await snap(page);
            expect(s.paddle.x + s.paddle.w).toBe(480);
        });

        test('the right arrow key slides the board right', async ({ page }) => {
            const before = (await snap(page)).paddle.x;
            await page.keyboard.down('ArrowRight');
            await advance(page, 30);
            await page.keyboard.up('ArrowRight');
            expect((await snap(page)).paddle.x).toBeGreaterThan(before + 20);
        });

        test('the left arrow key slides the board left', async ({ page }) => {
            const before = (await snap(page)).paddle.x;
            await page.keyboard.down('ArrowLeft');
            await advance(page, 30);
            await page.keyboard.up('ArrowLeft');
            expect((await snap(page)).paddle.x).toBeLessThan(before - 20);
        });

        test('A and D also slide the board', async ({ page }) => {
            const before = (await snap(page)).paddle.x;
            await page.keyboard.down('d');
            await advance(page, 20);
            await page.keyboard.up('d');
            const right = (await snap(page)).paddle.x;
            expect(right).toBeGreaterThan(before);
            await page.keyboard.down('a');
            await advance(page, 40);
            await page.keyboard.up('a');
            expect((await snap(page)).paddle.x).toBeLessThan(right);
        });

        test('a docked chisel rides along with the board', async ({ page }) => {
            const p = await point(page, 320, 600);
            await page.mouse.move(p.x, p.y);
            const s = await snap(page);
            expect(s.balls[0].x).toBeCloseTo(320, 0);
        });

        test('space launches the chisel upward', async ({ page }) => {
            await page.keyboard.press('Space');
            const s = await snap(page);
            expect(s.status).toBe('playing');
            expect(s.balls[0].vy).toBeLessThan(0);
            expect(speed(s.balls[0])).toBeCloseTo(await page.evaluate(() => BASE_SPEED), 0);
        });

        test('clicking the canvas launches the chisel too', async ({ page }) => {
            await page.locator('#canvas').click({ position: { x: 240, y: 400 } });
            expect((await snap(page)).status).toBe('playing');
        });

        test('P pauses and resumes the simulation', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.keyboard.press('p');
            const before = await snap(page);
            expect(before.paused).toBe(true);
            await advance(page, 20);
            const during = await snap(page);
            expect(during.balls[0].x).toBeCloseTo(before.balls[0].x, 5);
            expect(during.balls[0].y).toBeCloseTo(before.balls[0].y, 5);
            await page.keyboard.press('p');
            await advance(page, 20);
            const after = await snap(page);
            expect(after.paused).toBe(false);
            expect(after.balls[0].y).toBeLessThan(before.balls[0].y - 5);
        });

        test('the chisel flies on its own once the loop is running', async ({ page }) => {
            await page.evaluate(() => { autoStep = true; });
            await page.keyboard.press('Space');
            const before = (await snap(page)).balls[0].y;
            await page.waitForTimeout(250);
            expect((await snap(page)).balls[0].y).toBeLessThan(before - 5);
        });
    });

    // -------------------------------------------------------------------
    // Flight and the board
    // -------------------------------------------------------------------
    test.describe('flight', () => {
        test('the chisel reflects off the left wall', async ({ page }) => {
            await setBall(page, 12, 300, -200, 0);
            await advance(page, 10);
            const b = (await snap(page)).balls[0];
            expect(b.vx).toBeGreaterThan(0);
            expect(b.x).toBeGreaterThanOrEqual(b.r - 0.5);
        });

        test('the chisel reflects off the right wall', async ({ page }) => {
            await setBall(page, 468, 300, 200, 0);
            await advance(page, 10);
            const b = (await snap(page)).balls[0];
            expect(b.vx).toBeLessThan(0);
            expect(b.x + b.r).toBeLessThanOrEqual(480.5);
        });

        test('the chisel reflects off the ceiling', async ({ page }) => {
            await page.evaluate(() => { game.bricks = []; });
            await setBall(page, 240, 10, 0, -200);
            await advance(page, 10);
            const b = (await snap(page)).balls[0];
            expect(b.vy).toBeGreaterThan(0);
        });

        test('the board sends a falling chisel back up', async ({ page }) => {
            const s = await snap(page);
            const cx = s.paddle.x + s.paddle.w / 2;
            await setBall(page, cx, s.paddle.y - 10, 0, 240);
            await advance(page, 6);
            expect((await snap(page)).balls[0].vy).toBeLessThan(0);
        });

        test('a strike left of the board centre throws the chisel left', async ({ page }) => {
            const s = await snap(page);
            await setBall(page, s.paddle.x + 8, s.paddle.y - 10, 0, 240);
            await advance(page, 6);
            const b = (await snap(page)).balls[0];
            expect(b.vx).toBeLessThan(0);
            expect(b.vy).toBeLessThan(0);
        });

        test('a strike right of the board centre throws the chisel right', async ({ page }) => {
            const s = await snap(page);
            await setBall(page, s.paddle.x + s.paddle.w - 8, s.paddle.y - 10, 0, 240);
            await advance(page, 6);
            expect((await snap(page)).balls[0].vx).toBeGreaterThan(0);
        });

        test('the board steers without changing the speed', async ({ page }) => {
            const s = await snap(page);
            await setBall(page, s.paddle.x + 20, s.paddle.y - 10, 60, 294);
            const before = speed({ vx: 60, vy: 294 });
            await advance(page, 6);
            expect(speed((await snap(page)).balls[0])).toBeCloseTo(before, 0);
        });

        test('a chisel lost below the floor costs one from the tally and re-docks', async ({ page }) => {
            await setBall(page, 240, 600, 0, 300);
            await advance(page, 30);
            const s = await snap(page);
            expect(s.lives).toBe(2);
            expect(s.status).toBe('ready');
            expect(s.balls).toHaveLength(1);
            expect(s.balls[0].vy).toBe(0);
            await expect(page.locator('#chisels')).toHaveText('2');
        });

        test('losing one of several chisels costs nothing', async ({ page }) => {
            await page.evaluate(() => {
                game.status = 'playing';
                game.balls = [
                    { x: 240, y: 600, vx: 0, vy: 300, r: BALL_R },
                    { x: 100, y: 300, vx: 0, vy: -300, r: BALL_R },
                ];
            });
            await advance(page, 20);
            const s = await snap(page);
            expect(s.lives).toBe(3);
            expect(s.balls).toHaveLength(1);
            expect(s.status).toBe('playing');
        });

        test('losing the last chisel ends the game', async ({ page }) => {
            await page.evaluate(() => { game.lives = 1; });
            await setBall(page, 240, 600, 0, 300);
            await advance(page, 30);
            const s = await snap(page);
            expect(s.status).toBe('gameover');
            expect(s.lives).toBe(0);
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText(/quarry|over|rest/i);
        });

        test('nothing moves once the game is over', async ({ page }) => {
            await page.evaluate(() => { game.lives = 1; });
            await setBall(page, 240, 600, 0, 300);
            await advance(page, 30);
            const before = await snap(page);
            await advance(page, 60);
            const after = await snap(page);
            expect(after.status).toBe('gameover');
            expect(after.balls).toEqual(before.balls);
        });
    });

    // -------------------------------------------------------------------
    // Stones
    // -------------------------------------------------------------------
    test.describe('stones', () => {
        test('striking a dressed stone frees it and scores 50', async ({ page }) => {
            const b = await faceWith(page, 's');
            await strikeFromBelow(page, b);
            const s = await snap(page);
            expect(s.bricks.find((x) => x.col === b.col)).toBeUndefined();
            expect(s.score).toBe(50);
            await expect(page.locator('#score')).toHaveText('50');
        });

        test('the chisel rebounds from the stone it strikes', async ({ page }) => {
            const b = await faceWith(page, 's');
            await strikeFromBelow(page, b);
            expect((await snap(page)).balls[0].vy).toBeGreaterThan(0);
        });

        test('rough stone cracks first and frees on the second strike', async ({ page }) => {
            const b = await faceWith(page, 'r');
            await strikeFromBelow(page, b);
            let s = await snap(page);
            const cracked = s.bricks.find((x) => x.col === b.col);
            expect(cracked).toBeTruthy();
            expect(cracked.hp).toBe(1);
            expect(s.score).toBe(25);

            await strikeFromBelow(page, b);
            s = await snap(page);
            expect(s.bricks.find((x) => x.col === b.col)).toBeUndefined();
            expect(s.score).toBe(100);
        });

        test('bedrock never moves', async ({ page }) => {
            const b = await faceWith(page, 'b');
            await strikeFromBelow(page, b);
            const s = await snap(page);
            const still = s.bricks.find((x) => x.col === b.col);
            expect(still).toBeTruthy();
            expect(still.kind).toBe('b');
            expect(s.balls[0].vy).toBeGreaterThan(0);
            expect(s.score).toBe(0);
        });

        test('a cedar beam is worth 150', async ({ page }) => {
            const b = await faceWith(page, 'g');
            await strikeFromBelow(page, b);
            expect((await snap(page)).score).toBe(150);
        });

        test('every stage of the quarry is built from its own layout', async ({ page }) => {
            const stages = await page.evaluate(() =>
                LEVELS.map((lvl, i) => {
                    setLevel(i);
                    return {
                        name: lvl.name,
                        total: game.bricks.length,
                        loose: game.bricks.filter((b) => b.kind !== 'b').length,
                    };
                }));
            expect(stages).toHaveLength(5);
            expect(stages[0].name).toBe('Quarry Face');
            expect(stages[4].name).toBe('The Holy Place');
            for (const st of stages) expect(st.loose).toBeGreaterThan(15);
        });

        test('freeing the last stone finishes the stage', async ({ page }) => {
            const [b] = await setFace(page, [{ kind: 's', ...TARGET }, { kind: 'b', x: 20, y: 84 }]);
            await strikeFromBelow(page, b);
            const s = await snap(page);
            expect(s.status).toBe('levelClear');
            expect(s.bricks.every((x) => x.kind === 'b')).toBe(true);
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('the stage bonus is added when the face is cleared', async ({ page }) => {
            const [b] = await setFace(page, [{ kind: 's', ...TARGET }]);
            await strikeFromBelow(page, b);
            expect((await snap(page)).score).toBe(50 + 250);
        });

        test('carrying on builds the next stage', async ({ page }) => {
            const [b] = await setFace(page, [{ kind: 's', ...TARGET }]);
            await strikeFromBelow(page, b);
            await page.locator('#btn-next').click();
            const s = await snap(page);
            expect(s.levelIndex).toBe(1);
            expect(s.status).toBe('ready');
            expect(s.bricks.some((x) => x.kind !== 'b')).toBe(true);
            await expect(page.locator('#stage')).toHaveText('The Foundation');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('the chisel flies faster on later stages', async ({ page }) => {
            const base = await page.evaluate(() => BASE_SPEED);
            await page.evaluate(() => setLevel(3));
            await page.keyboard.press('Space');
            expect(speed((await snap(page)).balls[0])).toBeGreaterThan(base);
        });

        test('clearing the last stage finishes the temple', async ({ page }) => {
            await page.evaluate(() => setLevel(LEVELS.length - 1));
            const [b] = await setFace(page, [{ kind: 's', ...TARGET }]);
            await strikeFromBelow(page, b);
            expect((await snap(page)).status).toBe('won');
            await expect(page.locator('#overlay-title')).toContainText(/temple|finished/i);
        });
    });

    // -------------------------------------------------------------------
    // Gifts
    // -------------------------------------------------------------------
    test.describe('gifts', () => {
        test('a gift falls down the screen', async ({ page }) => {
            await page.evaluate(() => { game.status = 'playing'; spawnGift('wide', 240, 200); });
            const before = (await snap(page)).gifts[0];
            expect(before.kind).toBe('wide');
            await advance(page, 30);
            expect((await snap(page)).gifts[0].y).toBeGreaterThan(before.y + 20);
        });

        test('catching the wide gift widens the board', async ({ page }) => {
            const s = await snap(page);
            await page.evaluate(([x, y]) => { game.status = 'playing'; spawnGift('wide', x, y); }, [s.paddle.x + s.paddle.w / 2, s.paddle.y - 40]);
            await advance(page, 40);
            const after = await snap(page);
            expect(after.gifts).toHaveLength(0);
            expect(after.paddle.w).toBeGreaterThan(s.paddle.w);
        });

        test('the wide gift wears off', async ({ page }) => {
            const s = await snap(page);
            await page.evaluate(([x, y]) => { game.status = 'playing'; spawnGift('wide', x, y); }, [s.paddle.x + s.paddle.w / 2, s.paddle.y - 40]);
            await advance(page, 40);
            expect((await snap(page)).paddle.w).toBeGreaterThan(s.paddle.w);
            await advance(page, 60 * 13);
            expect((await snap(page)).paddle.w).toBe(s.paddle.w);
        });

        test('catching the three-chisel gift splits the chisel into three', async ({ page }) => {
            const s = await snap(page);
            await page.evaluate(([x, y, py]) => {
                game.status = 'playing';
                game.balls = [{ x, y: py - 120, vx: 0, vy: -200, r: BALL_R }];
                spawnGift('multi', x, y);
            }, [s.paddle.x + s.paddle.w / 2, s.paddle.y - 40, s.paddle.y]);
            await advance(page, 40);
            const after = await snap(page);
            expect(after.balls).toHaveLength(3);
            // All three are moving.
            for (const b of after.balls) expect(speed(b)).toBeGreaterThan(50);
        });

        test('catching the slow gift slows the chisel', async ({ page }) => {
            const s = await snap(page);
            await page.evaluate(([x, y, py]) => {
                game.status = 'playing';
                game.balls = [{ x, y: py - 160, vx: 0, vy: -300, r: BALL_R }];
                spawnGift('slow', x, y);
            }, [s.paddle.x + s.paddle.w / 2, s.paddle.y - 40, s.paddle.y]);
            await advance(page, 40);
            expect(speed((await snap(page)).balls[0])).toBeLessThan(260);
        });

        test('catching a spare chisel adds one to the tally', async ({ page }) => {
            const s = await snap(page);
            await page.evaluate(([x, y]) => { game.status = 'playing'; spawnGift('chisel', x, y); }, [s.paddle.x + s.paddle.w / 2, s.paddle.y - 40]);
            await advance(page, 40);
            expect((await snap(page)).lives).toBe(4);
            await expect(page.locator('#chisels')).toHaveText('4');
        });

        test('a gift that reaches the floor is gone', async ({ page }) => {
            await page.evaluate(() => { game.status = 'playing'; game.paddle.x = 0; spawnGift('wide', 460, 200); });
            await advance(page, 60 * 6);
            expect((await snap(page)).gifts).toHaveLength(0);
        });

        test('freed stones do release gifts', async ({ page }) => {
            // Clear the whole face stone by stone; the seeded generator must
            // release at least one gift along the way.
            const seen = await page.evaluate(() => {
                game.status = 'playing';
                let count = 0;
                const face = game.bricks.filter((b) => b.kind !== 'b');
                for (const b of face) {
                    game.balls = [{ x: b.x + b.w / 2, y: b.y + b.h + 2, vx: 0, vy: -240, r: BALL_R }];
                    for (let i = 0; i < 4; i++) step(1 / 60);
                    count += game.gifts.length;
                    game.gifts.length = 0;
                    if (game.status !== 'playing') break;
                }
                return count;
            });
            expect(seen).toBeGreaterThan(0);
        });

        test('gifts are cleared away when a chisel is lost', async ({ page }) => {
            await page.evaluate(() => {
                game.status = 'playing';
                spawnGift('wide', 100, 100);
                game.balls = [{ x: 240, y: 600, vx: 0, vy: 300, r: BALL_R }];
            });
            await advance(page, 30);
            const s = await snap(page);
            expect(s.status).toBe('ready');
            expect(s.gifts).toHaveLength(0);
        });
    });

    // -------------------------------------------------------------------
    // Score keeping and restarting
    // -------------------------------------------------------------------
    test.describe('score and restart', () => {
        test('the best score is kept and shown', async ({ page }) => {
            await page.evaluate(() => {
                game.score = 1234;
                game.lives = 1;
                game.status = 'playing';
                game.balls = [{ x: 240, y: 600, vx: 0, vy: 300, r: BALL_R }];
            });
            await advance(page, 30);
            expect((await snap(page)).status).toBe('gameover');
            await expect(page.locator('#best')).toHaveText('1234');
            expect(await page.evaluate(() => localStorage.getItem('cornerstone.best'))).toBe('1234');
        });

        test('a kept best score is read back on the next visit', async ({ page }) => {
            await page.evaluate(() => localStorage.setItem('cornerstone.best', '4321'));
            await page.reload();
            await expect(page.locator('#best')).toHaveText('4321');
        });

        test('New Game puts everything back to the start', async ({ page }) => {
            await page.evaluate(() => {
                setLevel(2);
                game.score = 900;
                game.lives = 1;
            });
            await page.locator('#btn-new').click();
            const s = await snap(page);
            expect(s.score).toBe(0);
            expect(s.lives).toBe(3);
            expect(s.levelIndex).toBe(0);
            expect(s.status).toBe('ready');
            expect(s.bricks.length).toBeGreaterThan(20);
            await expect(page.locator('#stage')).toHaveText('Quarry Face');
        });

        test('N also starts a new game', async ({ page }) => {
            await page.evaluate(() => { game.score = 500; });
            await page.keyboard.press('n');
            expect((await snap(page)).score).toBe(0);
        });

        test('New Game after a loss clears the overlay', async ({ page }) => {
            await page.evaluate(() => { game.lives = 1; });
            await setBall(page, 240, 600, 0, 300);
            await advance(page, 30);
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await page.locator('#btn-new').click();
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
            expect((await snap(page)).status).toBe('ready');
        });
    });

    // -------------------------------------------------------------------
    // Playing it through
    // -------------------------------------------------------------------
    test.describe('robustness', () => {
        test('a long run with the real loop raises no errors', async ({ page }) => {
            await page.evaluate(() => { autoStep = true; game.lives = 99; });
            await page.keyboard.press('Space');
            for (let i = 0; i < 6; i++) {
                const p = await point(page, 60 + i * 60, 600);
                await page.mouse.move(p.x, p.y);
                await page.waitForTimeout(120);
            }
            expect(errors).toEqual([]);
        });

        test('a stone can be cleared with the board alone, start to finish', async ({ page }) => {
            // Drive the board to track the chisel and let the simulation run
            // until the first stage is clear; the stage must be winnable.
            const result = await page.evaluate(() => {
                game.lives = 99;
                launch();
                for (let i = 0; i < 60 * 240 && game.status === 'playing'; i++) {
                    const b = game.balls[0];
                    if (b) game.paddle.x = Math.max(0, Math.min(W - game.paddle.w, b.x - game.paddle.w / 2));
                    step(1 / 60);
                    if (game.status === 'ready') launch();
                }
                return { status: game.status, left: game.bricks.filter((b) => b.kind !== 'b').length };
            });
            expect(result.left).toBe(0);
            expect(['levelClear', 'won']).toContain(result.status);
        });
    });
});
