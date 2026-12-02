const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

// Start the game but stop the animation loop, so that the tests advance the
// world themselves with step(dt) and nothing moves behind their backs.
async function startFrozen(page) {
    await page.evaluate(() => {
        startGame();
        loopEnabled = false;
    });
}

// Stand the player on top of the tile below (col, row).
async function standAt(page, col, row) {
    await page.evaluate(([c, r]) => {
        player.x = c * TILE + (TILE - player.w) / 2;
        player.y = (r + 1) * TILE - player.h;
        player.vx = 0;
        player.vy = 0;
        player.onGround = true;
        player.coyote = 0;
        player.jumpBuffer = 0;
    }, [col, row]);
}

test.describe('Lost Coin', () => {
    const errors = [];

    test.beforeEach(async ({ page }) => {
        errors.length = 0;
        page.on('pageerror', e => errors.push(e.message));
        page.on('console', m => {
            if (m.type() === 'error') errors.push(m.text());
        });
        await page.goto(GAME_URL);
    });

    // -------------------------------------------------------------------
    // Initial state
    // -------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is Lost Coin', async ({ page }) => {
            await expect(page).toHaveTitle('Lost Coin');
        });

        test('canvas is 640x480', async ({ page }) => {
            await expect(page.locator('#canvas')).toHaveAttribute('width', '640');
            await expect(page.locator('#canvas')).toHaveAttribute('height', '480');
        });

        test('the start overlay is visible and prompts the player', async ({ page }) => {
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-sub')).toContainText('Press');
        });

        test('the title screen quotes Luke 15', async ({ page }) => {
            await expect(page.locator('.verse')).toContainText('Luke 15');
        });

        test('score, lives and best start at their opening values', async ({ page }) => {
            await expect(page.locator('#score')).toHaveText('0');
            await expect(page.locator('#lives')).toHaveText('3');
            await expect(page.locator('#best')).toHaveText('0');
        });

        test('the first room is loaded and named in the HUD', async ({ page }) => {
            const name = await page.evaluate(() => LEVELS[0].name);
            await expect(page.locator('#room')).toHaveText(name);
        });

        test('the coin counter shows none of the room gathered', async ({ page }) => {
            const total = await page.evaluate(() => coins.length);
            await expect(page.locator('#coins')).toHaveText(`0 / ${total}`);
        });

        test('state is idle before the game starts', async ({ page }) => {
            expect(await page.evaluate(() => state)).toBe('idle');
        });

        test('the lamp starts full', async ({ page }) => {
            expect(await page.evaluate(() => oil)).toBe(await page.evaluate(() => OIL_MAX));
        });

        test('the player starts on the spawn tile, at rest', async ({ page }) => {
            const ok = await page.evaluate(() => {
                const rows = LEVELS[0].rows;
                let spawn = null;
                rows.forEach((row, r) => {
                    const c = row.indexOf('P');
                    if (c >= 0) spawn = { r, c };
                });
                return (
                    player.vx === 0 &&
                    player.vy === 0 &&
                    Math.abs(player.y + player.h - (spawn.r + 1) * TILE) < 1 &&
                    player.x >= spawn.c * TILE - TILE &&
                    player.x <= (spawn.c + 1) * TILE
                );
            });
            expect(ok).toBe(true);
        });

        test('the camera starts at the left edge of the room', async ({ page }) => {
            expect(await page.evaluate(() => cameraX)).toBe(0);
        });

        test('nothing on the page reports an error', async ({ page }) => {
            await page.waitForTimeout(300);
            expect(errors).toEqual([]);
        });
    });

    // -------------------------------------------------------------------
    // Room data: these checks are what makes the hand-drawn rooms safe.
    // -------------------------------------------------------------------
    test.describe('room data', () => {
        test('there are four rooms, each with a name', async ({ page }) => {
            const names = await page.evaluate(() => LEVELS.map(l => l.name));
            expect(names).toHaveLength(4);
            for (const name of names) expect(name.length).toBeGreaterThan(3);
        });

        for (const i of [0, 1, 2, 3]) {
            test(`room ${i + 1} is a rectangle of legal tiles`, async ({ page }) => {
                const report = await page.evaluate(idx => {
                    const rows = LEVELS[idx].rows;
                    const bad = [];
                    if (rows.length !== ROWS) bad.push(`${rows.length} rows`);
                    const w = rows[0].length;
                    if (w < 40) bad.push(`only ${w} columns`);
                    rows.forEach((row, r) => {
                        if (row.length !== w) bad.push(`row ${r} is ${row.length} wide`);
                        for (const ch of row) {
                            if (!'.#=cowPE~mH'.includes(ch)) bad.push(`illegal tile ${ch}`);
                        }
                    });
                    return bad;
                }, i);
                expect(report).toEqual([]);
            });

            test(`room ${i + 1} is walled in`, async ({ page }) => {
                const report = await page.evaluate(idx => {
                    const rows = LEVELS[idx].rows;
                    const bad = [];
                    if ([...rows[0]].some(ch => ch !== '#')) bad.push('ceiling is open');
                    for (const ch of rows[rows.length - 1]) {
                        if (ch !== '#' && ch !== 'w') bad.push(`floor has ${ch}`);
                    }
                    rows.forEach((row, r) => {
                        if (row[0] !== '#' || row[row.length - 1] !== '#') bad.push(`row ${r} is open`);
                    });
                    return bad;
                }, i);
                expect(report).toEqual([]);
            });

            test(`room ${i + 1} has one spawn, one alcove and coins to gather`, async ({ page }) => {
                const counts = await page.evaluate(idx => {
                    const flat = LEVELS[idx].rows.join('');
                    const n = ch => [...flat].filter(x => x === ch).length;
                    return { spawn: n('P'), alcove: n('E'), coins: n('c') };
                }, i);
                expect(counts.spawn).toBe(1);
                expect(counts.alcove).toBe(1);
                expect(counts.coins).toBeGreaterThanOrEqual(5);
            });

            test(`room ${i + 1} stands its hazards, spawn and alcove on solid ground`, async ({ page }) => {
                const report = await page.evaluate(idx => {
                    const rows = LEVELS[idx].rows;
                    const bad = [];
                    rows.forEach((row, r) => {
                        [...row].forEach((ch, c) => {
                            if (!'PE~m'.includes(ch)) return;
                            const below = r + 1 < rows.length ? rows[r + 1][c] : '#';
                            if (below !== '#' && below !== '=') bad.push(`${ch} at ${r},${c} floats`);
                        });
                    });
                    return bad;
                }, i);
                expect(report).toEqual([]);
            });

            test(`room ${i + 1} gives every sliding scaffold a clear run`, async ({ page }) => {
                const report = await page.evaluate(idx => {
                    const rows = LEVELS[idx].rows;
                    const bad = [];
                    rows.forEach((row, r) => {
                        [...row].forEach((ch, c) => {
                            if (ch !== 'H') return;
                            for (let d = 0; d < SCAFFOLD_SPAN + 2; d++) {
                                const here = rows[r][c + d];
                                if (here === undefined || here === '#') bad.push(`scaffold ${r},${c} hits stone`);
                                const below = rows[r + 1][c + d];
                                if (below === '#' || below === '=') bad.push(`scaffold ${r},${c} drags the floor`);
                                if (rows[r - 1][c + d] === '#') bad.push(`scaffold ${r},${c} has no headroom`);
                            }
                        });
                    });
                    return bad;
                }, i);
                expect(report).toEqual([]);
            });

            test(`every coin, jar and the alcove in room ${i + 1} can be reached`, async ({ page }) => {
                // Flood fill over "standing places" - an open tile with support
                // directly below - using the moves the physics allows: walk to a
                // neighbour, hop up to two rows while crossing up to three
                // columns, or step off a ledge and fall.
                const unreachable = await page.evaluate(idx => {
                    const rows = LEVELS[idx].rows;
                    const h = rows.length;
                    const w = rows[0].length;
                    const at = (r, c) => (r < 0 || r >= h || c < 0 || c >= w ? '#' : rows[r][c]);
                    const stone = (r, c) => at(r, c) === '#';
                    const stand = new Set();
                    const key = (r, c) => `${r},${c}`;
                    for (let r = 1; r < h; r++) {
                        for (let c = 1; c < w - 1; c++) {
                            if (at(r, c) === '#' || at(r, c) === 'w') continue;
                            const below = at(r + 1, c);
                            if (below === '#' || below === '=') stand.add(key(r, c));
                        }
                    }
                    for (let r = 0; r < h; r++) {
                        for (let c = 0; c < w; c++) {
                            if (at(r, c) !== 'H') continue;
                            for (let d = 0; d < SCAFFOLD_SPAN + 2; d++) stand.add(key(r - 1, c + d));
                        }
                    }
                    const clear = (r, c0, c1) => {
                        for (let c = Math.min(c0, c1); c <= Math.max(c0, c1); c++) {
                            if (stone(r, c)) return false;
                        }
                        return true;
                    };
                    let start = null;
                    rows.forEach((row, r) => {
                        const c = row.indexOf('P');
                        if (c >= 0) start = [r, c];
                    });
                    const seen = new Set([key(...start)]);
                    const queue = [start];
                    while (queue.length) {
                        const [r, c] = queue.pop();
                        const next = [];
                        for (const dc of [-1, 1]) {
                            if (stand.has(key(r, c + dc)) && !stone(r, c + dc)) next.push([r, c + dc]);
                        }
                        for (let dr = 0; dr <= 2; dr++) {
                            for (let dc = -3; dc <= 3; dc++) {
                                if (stand.has(key(r - dr, c + dc)) && clear(r - dr, c, c + dc)) {
                                    next.push([r - dr, c + dc]);
                                }
                            }
                        }
                        for (let dc = -3; dc <= 3; dc++) {
                            const cc = c + dc;
                            if (stone(r, cc)) continue;
                            for (let rr = r + 1; rr < h; rr++) {
                                if (stone(rr, cc)) break;
                                if (stand.has(key(rr, cc))) {
                                    next.push([rr, cc]);
                                    break;
                                }
                            }
                        }
                        for (const [nr, nc] of next) {
                            if (!seen.has(key(nr, nc))) {
                                seen.add(key(nr, nc));
                                queue.push([nr, nc]);
                            }
                        }
                    }
                    const missed = [];
                    rows.forEach((row, r) => {
                        [...row].forEach((ch, c) => {
                            if (!'coE'.includes(ch)) return;
                            let ok = false;
                            for (let sr = r; sr <= r + 2; sr++) {
                                for (let sc = c - 3; sc <= c + 3; sc++) {
                                    if (seen.has(key(sr, sc))) ok = true;
                                }
                            }
                            if (!ok) missed.push(`${ch} at ${r},${c}`);
                        });
                    });
                    return missed;
                }, i);
                expect(unreachable).toEqual([]);
            });
        }
    });

    // -------------------------------------------------------------------
    // Starting and parsing a room
    // -------------------------------------------------------------------
    test.describe('starting the game', () => {
        test('Space starts the game and hides the overlay', async ({ page }) => {
            await page.keyboard.press('Space');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('the Start button starts the game', async ({ page }) => {
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('the room is parsed into coins, jars, hazards and scaffolds', async ({ page }) => {
            const parsed = await page.evaluate(() => {
                const flat = LEVELS[0].rows.join('');
                const n = ch => [...flat].filter(x => x === ch).length;
                return {
                    coins: [coins.length, n('c')],
                    jars: [oilJars.length, n('o')],
                    hazards: [hazards.length, n('~') + n('m')],
                    scaffolds: [scaffolds.length, n('H')],
                };
            });
            expect(parsed.coins[0]).toBe(parsed.coins[1]);
            expect(parsed.jars[0]).toBe(parsed.jars[1]);
            expect(parsed.hazards[0]).toBe(parsed.hazards[1]);
            expect(parsed.scaffolds[0]).toBe(parsed.scaffolds[1]);
        });

        test('coins and jars are laid on open tiles', async ({ page }) => {
            const onStone = await page.evaluate(() =>
                [...coins, ...oilJars].filter(it => tileChar(it.col, it.row) === '#').length
            );
            expect(onStone).toBe(0);
        });
    });

    // -------------------------------------------------------------------
    // Physics
    // -------------------------------------------------------------------
    test.describe('physics', () => {
        test('gravity pulls a falling player down faster', async ({ page }) => {
            await startFrozen(page);
            const faster = await page.evaluate(() => {
                player.y = 100;
                player.vy = 0;
                step(20);
                return player.vy > 0;
            });
            expect(faster).toBe(true);
        });

        test('falling speed is capped at terminal velocity', async ({ page }) => {
            await startFrozen(page);
            const vy = await page.evaluate(() => {
                player.y = 40;
                player.vy = 5;
                step(16);
                return player.vy;
            });
            expect(vy).toBeLessThanOrEqual(await page.evaluate(() => TERMINAL_VY) + 1e-9);
        });

        test('a falling player lands on the stone floor', async ({ page }) => {
            await startFrozen(page);
            const landed = await page.evaluate(() => {
                player.x = 2 * TILE;
                player.y = 8 * TILE;
                player.vy = 0.5;
                for (let i = 0; i < 60; i++) step(16);
                return {
                    onGround: player.onGround,
                    feet: player.y + player.h,
                    floor: 14 * TILE,
                    vy: player.vy,
                };
            });
            expect(landed.onGround).toBe(true);
            expect(landed.feet).toBeCloseTo(landed.floor, 5);
            expect(landed.vy).toBe(0);
        });

        test('holding right moves the player right, left moves left', async ({ page }) => {
            await startFrozen(page);
            const moved = await page.evaluate(() => {
                const x0 = player.x;
                keys['ArrowRight'] = true;
                for (let i = 0; i < 10; i++) step(16);
                keys['ArrowRight'] = false;
                const right = player.x - x0;
                // Reset the momentum she has built up, then walk back.
                player.vx = 0;
                const x1 = player.x;
                keys['ArrowLeft'] = true;
                for (let i = 0; i < 10; i++) step(16);
                keys['ArrowLeft'] = false;
                return { right, left: player.x - x1 };
            });
            expect(moved.right).toBeGreaterThan(0);
            expect(moved.left).toBeLessThan(0);
        });

        test('running speed is capped', async ({ page }) => {
            await startFrozen(page);
            const vx = await page.evaluate(() => {
                keys['ArrowRight'] = true;
                for (let i = 0; i < 100; i++) step(16);
                keys['ArrowRight'] = false;
                return Math.abs(player.vx);
            });
            expect(vx).toBeLessThanOrEqual(await page.evaluate(() => MAX_RUN) + 1e-9);
        });

        test('letting go of the controls brings the player to a stop', async ({ page }) => {
            await startFrozen(page);
            const stopped = await page.evaluate(() => {
                player.vx = MAX_RUN;
                for (let i = 0; i < 60; i++) step(16);
                return player.vx;
            });
            expect(stopped).toBe(0);
        });

        test('jumping from the ground sends the player up', async ({ page }) => {
            await startFrozen(page);
            await standAt(page, 2, 13);
            const vy = await page.evaluate(() => {
                keys[' '] = true;
                jumpHeld = true;
                step(16);
                return player.vy;
            });
            expect(vy).toBeLessThan(0);
        });

        test('a jump cannot be repeated in mid-air', async ({ page }) => {
            await startFrozen(page);
            await standAt(page, 2, 13);
            const second = await page.evaluate(() => {
                jumpHeld = true;
                step(16);
                const rising = player.vy;
                for (let i = 0; i < 6; i++) step(16); // burn the coyote window
                jumpHeld = false;
                step(16);
                jumpHeld = true;
                step(16);
                return { rising, after: player.vy };
            });
            expect(second.rising).toBeLessThan(0);
            expect(second.after).toBeGreaterThan(second.rising);
        });

        test('releasing the jump key cuts the climb short', async ({ page }) => {
            await startFrozen(page);
            const apexes = await page.evaluate(() => {
                const run = hold => {
                    loadLevel(levelIndex);
                    state = 'running';
                    let top = player.y;
                    jumpHeld = true;
                    step(16);
                    for (let i = 0; i < 40; i++) {
                        if (!hold && i === 2) jumpHeld = false;
                        step(16);
                        top = Math.min(top, player.y);
                    }
                    jumpHeld = false;
                    return top;
                };
                return { held: run(true), tapped: run(false) };
            });
            expect(apexes.tapped).toBeGreaterThan(apexes.held);
        });

        test('a wall stops the player moving into it', async ({ page }) => {
            await startFrozen(page);
            const x = await page.evaluate(() => {
                player.x = 1 * TILE + 2;
                player.y = 13 * TILE;
                player.vx = 0;
                keys['ArrowLeft'] = true;
                for (let i = 0; i < 30; i++) step(16);
                keys['ArrowLeft'] = false;
                return player.x;
            });
            expect(x).toBeGreaterThanOrEqual(await page.evaluate(() => TILE));
        });

        test('jumping into a ceiling stops the climb', async ({ page }) => {
            await startFrozen(page);
            const stopped = await page.evaluate(() => {
                // Under the stone ceiling of row 0.
                player.x = 5 * TILE;
                player.y = 1 * TILE + 4;
                player.vy = -0.7;
                step(16);
                return { y: player.y, vy: player.vy };
            });
            expect(stopped.vy).toBeGreaterThanOrEqual(0); // no longer climbing
            expect(stopped.y).toBeGreaterThanOrEqual(await page.evaluate(() => TILE));
        });

        test('coyote time lets a jump happen just after leaving a ledge', async ({ page }) => {
            await startFrozen(page);
            await standAt(page, 2, 13);
            const vy = await page.evaluate(() => {
                player.onGround = false;
                player.coyote = COYOTE_MS;
                player.y -= 4; // just off the edge
                jumpHeld = true;
                step(16);
                return player.vy;
            });
            expect(vy).toBeLessThan(0);
        });
    });

    // -------------------------------------------------------------------
    // Beams and scaffolds are one-way platforms
    // -------------------------------------------------------------------
    test.describe('beams and scaffolds', () => {
        test('a falling player lands on a wooden beam', async ({ page }) => {
            await startFrozen(page);
            const landed = await page.evaluate(() => {
                // Room 1 has a beam along row 10, columns 12-15.
                player.x = 13 * TILE;
                player.y = 10 * TILE - player.h - 4;
                player.vy = 0.3;
                step(16);
                return { onGround: player.onGround, feet: player.y + player.h, beam: 10 * TILE };
            });
            expect(landed.onGround).toBe(true);
            expect(landed.feet).toBeCloseTo(landed.beam, 5);
        });

        test('a rising player passes straight through a beam', async ({ page }) => {
            await startFrozen(page);
            const vy = await page.evaluate(() => {
                player.x = 13 * TILE;
                player.y = 10 * TILE + 6;
                player.vy = -0.6;
                step(16);
                return player.vy;
            });
            expect(vy).toBeLessThan(0);
        });

        test('a scaffold slides along its run and turns round at the end', async ({ page }) => {
            await startFrozen(page);
            const trip = await page.evaluate(() => {
                loadLevel(1); // The Courtyard has a sliding scaffold
                state = 'running';
                const s = scaffolds[0];
                const start = s.x;
                let maxX = s.x;
                let minX = s.x;
                for (let i = 0; i < 2000; i++) {
                    step(16);
                    maxX = Math.max(maxX, s.x);
                    minX = Math.min(minX, s.x);
                }
                return { start, maxX, minX, left: s.minX, right: s.maxX };
            });
            expect(trip.maxX).toBeGreaterThan(trip.start);
            expect(trip.maxX).toBeLessThanOrEqual(trip.right + 1e-6);
            expect(trip.minX).toBeGreaterThanOrEqual(trip.left - 1e-6);
            expect(trip.right - trip.left).toBeCloseTo(
                (await page.evaluate(() => SCAFFOLD_SPAN)) * (await page.evaluate(() => TILE)),
                5
            );
        });

        test('a player standing on a scaffold is carried along', async ({ page }) => {
            await startFrozen(page);
            const carried = await page.evaluate(() => {
                loadLevel(1);
                state = 'running';
                const s = scaffolds[0];
                s.vx = Math.abs(s.vx);
                s.x = s.minX;
                player.x = s.x + 4;
                player.y = s.y - player.h;
                player.vx = 0;
                player.vy = 0.01;
                const before = player.x;
                for (let i = 0; i < 20; i++) step(16);
                return player.x - before;
            });
            expect(carried).toBeGreaterThan(0);
        });
    });

    // -------------------------------------------------------------------
    // Coins, the alcove and the lost coin
    // -------------------------------------------------------------------
    test.describe('gathering coins', () => {
        test('touching a coin gathers it and scores', async ({ page }) => {
            await startFrozen(page);
            const result = await page.evaluate(() => {
                const coin = coins[0];
                player.x = coin.x - player.w / 2;
                player.y = coin.y - player.h / 2;
                const before = score;
                step(16);
                return { taken: coin.taken, gained: score - before, count: coinsTaken };
            });
            expect(result.taken).toBe(true);
            expect(result.gained).toBe(await page.evaluate(() => COIN_POINTS));
            expect(result.count).toBe(1);
        });

        test('the HUD counter follows the coins gathered', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                loopEnabled = false;
                const coin = coins[0];
                player.x = coin.x - player.w / 2;
                player.y = coin.y - player.h / 2;
                step(16);
                draw();
            });
            const total = await page.evaluate(() => coins.length);
            await expect(page.locator('#coins')).toHaveText(`1 / ${total}`);
        });

        test('a coin is only gathered once', async ({ page }) => {
            await startFrozen(page);
            const gained = await page.evaluate(() => {
                const coin = coins[0];
                player.x = coin.x - player.w / 2;
                player.y = coin.y - player.h / 2;
                step(16);
                const mid = score;
                step(16);
                return score - mid;
            });
            expect(gained).toBe(0);
        });

        test('the alcove stays shut until every coin is gathered', async ({ page }) => {
            await startFrozen(page);
            const shut = await page.evaluate(() => {
                player.x = alcove.x;
                player.y = alcove.y;
                step(16);
                return { open: alcoveOpen, state };
            });
            expect(shut.open).toBe(false);
            expect(shut.state).toBe('running');
        });

        test('the lost coin appears once the room is swept', async ({ page }) => {
            await startFrozen(page);
            const open = await page.evaluate(() => {
                coins.forEach(c => (c.taken = true));
                coinsTaken = coins.length;
                step(16);
                return alcoveOpen;
            });
            expect(open).toBe(true);
        });

        test('taking the lost coin finishes the room and scores a bonus', async ({ page }) => {
            await startFrozen(page);
            const done = await page.evaluate(() => {
                coins.forEach(c => (c.taken = true));
                coinsTaken = coins.length;
                score = 0;
                player.x = alcove.x;
                player.y = alcove.y;
                step(16);
                return { state, score };
            });
            expect(done.state).toBe('cleared');
            expect(done.score).toBeGreaterThanOrEqual(await page.evaluate(() => ROOM_BONUS));
        });

        test('the room-cleared overlay rejoices, and Space opens the next room', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                coins.forEach(c => (c.taken = true));
                coinsTaken = coins.length;
                player.x = alcove.x;
                player.y = alcove.y;
                step(16);
            });
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText('Found');
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => levelIndex)).toBe(1);
            expect(await page.evaluate(() => state)).toBe('running');
            const name = await page.evaluate(() => LEVELS[1].name);
            await expect(page.locator('#room')).toHaveText(name);
        });

        test('gathering a coin leaves a spark that fades away', async ({ page }) => {
            await startFrozen(page);
            const sparks = await page.evaluate(() => {
                const coin = coins[0];
                player.x = coin.x - player.w / 2;
                player.y = coin.y - player.h / 2;
                step(16);
                const right_after = sparkles.length;
                // Walk her away and let the spark burn out.
                player.x = 2 * TILE;
                player.y = 13 * TILE;
                for (let i = 0; i < 60; i++) step(16);
                return { right_after, later: sparkles.length };
            });
            expect(sparks.right_after).toBe(1);
            expect(sparks.later).toBe(0);
        });

        test('the moment the lost coin appears is remembered, for the banner', async ({ page }) => {
            await startFrozen(page);
            const marked = await page.evaluate(() => {
                const before = alcoveOpenedAt;
                coins.forEach(c => (c.taken = true));
                coinsTaken = coins.length;
                step(16);
                return { before, after: alcoveOpenedAt, clock };
            });
            expect(marked.before).toBe(-1);
            expect(marked.after).toBeGreaterThanOrEqual(0);
            expect(marked.after).toBeLessThanOrEqual(marked.clock);
        });

        test('a fresh room restores its coins and refills the lamp', async ({ page }) => {
            await startFrozen(page);
            const fresh = await page.evaluate(() => {
                oil = 10;
                loadLevel(2);
                return { taken: coins.filter(c => c.taken).length, oil, open: alcoveOpen };
            });
            expect(fresh.taken).toBe(0);
            expect(fresh.oil).toBe(await page.evaluate(() => OIL_MAX));
            expect(fresh.open).toBe(false);
        });

        test('finishing the last room wins the game', async ({ page }) => {
            await startFrozen(page);
            const won = await page.evaluate(() => {
                loadLevel(LEVELS.length - 1);
                state = 'running';
                coins.forEach(c => (c.taken = true));
                coinsTaken = coins.length;
                player.x = alcove.x;
                player.y = alcove.y;
                step(16);
                return state;
            });
            expect(won).toBe('won');
            await expect(page.locator('#overlay-title')).toContainText('Rejoice');
        });
    });

    // -------------------------------------------------------------------
    // The lamp
    // -------------------------------------------------------------------
    test.describe('the lamp', () => {
        test('oil burns down as the room is searched', async ({ page }) => {
            await startFrozen(page);
            const drained = await page.evaluate(() => {
                const before = oil;
                for (let i = 0; i < 60; i++) step(16);
                return before - oil;
            });
            expect(drained).toBeGreaterThan(0);
        });

        test('an oil jar refills the lamp and scores', async ({ page }) => {
            await startFrozen(page);
            const refill = await page.evaluate(() => {
                const jar = oilJars[0];
                oil = 20;
                const before = score;
                player.x = jar.x - player.w / 2;
                player.y = jar.y - player.h / 2;
                step(16);
                return { oil, taken: jar.taken, gained: score - before };
            });
            expect(refill.taken).toBe(true);
            expect(refill.oil).toBeCloseTo(20 + (await page.evaluate(() => OIL_REFILL)), 1);
            expect(refill.gained).toBe(await page.evaluate(() => OIL_POINTS));
        });

        test('the lamp never holds more oil than it can', async ({ page }) => {
            await startFrozen(page);
            const capped = await page.evaluate(() => {
                const jar = oilJars[0];
                oil = OIL_MAX;
                player.x = jar.x - player.w / 2;
                player.y = jar.y - player.h / 2;
                step(16);
                return oil;
            });
            expect(capped).toBeLessThanOrEqual(await page.evaluate(() => OIL_MAX));
            expect(capped).toBeCloseTo(await page.evaluate(() => OIL_MAX), 0);
        });

        test('the lit circle shrinks as the oil runs low', async ({ page }) => {
            await startFrozen(page);
            const radii = await page.evaluate(() => {
                oil = OIL_MAX;
                const full = lightRadius();
                oil = 5;
                const low = lightRadius();
                return { full, low };
            });
            expect(radii.low).toBeLessThan(radii.full);
            expect(radii.low).toBeGreaterThan(0);
        });

        test('an empty lamp costs a life', async ({ page }) => {
            await startFrozen(page);
            const result = await page.evaluate(() => {
                const before = lives;
                oil = 0.0001;
                step(50);
                return { lost: before - lives, oil };
            });
            expect(result.lost).toBe(1);
            expect(result.oil).toBeCloseTo(await page.evaluate(() => OIL_MAX), 0);
        });

        test('the oil bar on the HUD narrows as the lamp burns', async ({ page }) => {
            await page.keyboard.press('Space');
            const before = await page.locator('#oil-bar').evaluate(el => el.style.width);
            await page.evaluate(() => {
                loopEnabled = false;
                oil = OIL_MAX / 4;
                draw();
            });
            const after = await page.locator('#oil-bar').evaluate(el => el.style.width);
            expect(parseFloat(after)).toBeLessThan(parseFloat(before));
        });
    });

    // -------------------------------------------------------------------
    // Hazards, water and lives
    // -------------------------------------------------------------------
    test.describe('hazards and lives', () => {
        test('hazards patrol and turn round rather than walk off a ledge', async ({ page }) => {
            await startFrozen(page);
            const patrol = await page.evaluate(() => {
                const h = hazards[0];
                const start = h.x;
                let min = h.x;
                let max = h.x;
                let turned = false;
                const dir0 = Math.sign(h.vx);
                for (let i = 0; i < 1200; i++) {
                    step(16);
                    min = Math.min(min, h.x);
                    max = Math.max(max, h.x);
                    if (Math.sign(h.vx) !== dir0) turned = true;
                    // never leaves solid ground
                    const col = Math.floor((h.x + h.w / 2) / TILE);
                    const row = Math.floor((h.y + h.h) / TILE);
                    if (!isSupport(col, row)) return { error: `left the ledge at ${col},${row}` };
                }
                return { start, min, max, turned };
            });
            expect(patrol.error).toBeUndefined();
            expect(patrol.max).toBeGreaterThan(patrol.min);
            expect(patrol.turned).toBe(true);
        });

        test('touching a hazard costs a life and starts the room again', async ({ page }) => {
            await startFrozen(page);
            const hit = await page.evaluate(() => {
                coins[0].taken = true;
                coinsTaken = 1;
                const h = hazards[0];
                const before = lives;
                player.x = h.x;
                player.y = h.y;
                step(16);
                return { lost: before - lives, coinsTaken, state };
            });
            expect(hit.lost).toBe(1);
            expect(hit.coinsTaken).toBe(0);
            expect(hit.state).toBe('running');
        });

        test('losing a life flashes a warning on the canvas', async ({ page }) => {
            await startFrozen(page);
            const flashing = await page.evaluate(() => {
                const h = hazards[0];
                player.x = h.x;
                player.y = h.y;
                step(16);
                return flashUntil > clock;
            });
            expect(flashing).toBe(true);
        });

        test('the score survives losing a life', async ({ page }) => {
            await startFrozen(page);
            const kept = await page.evaluate(() => {
                score = 500;
                const h = hazards[0];
                player.x = h.x;
                player.y = h.y;
                step(16);
                return score;
            });
            expect(kept).toBe(500);
        });

        test('falling in the water channel costs a life', async ({ page }) => {
            await startFrozen(page);
            const lost = await page.evaluate(() => {
                // Room 1 has water in the floor at columns 24-25.
                const before = lives;
                player.x = 24 * TILE + 4;
                player.y = 13 * TILE;
                player.vy = 0.5;
                for (let i = 0; i < 20; i++) step(16);
                return before - lives;
            });
            expect(lost).toBe(1);
        });

        test('losing the last life ends the game', async ({ page }) => {
            await startFrozen(page);
            const over = await page.evaluate(() => {
                lives = 1;
                const h = hazards[0];
                player.x = h.x;
                player.y = h.y;
                step(16);
                return { state, lives };
            });
            expect(over.state).toBe('over');
            expect(over.lives).toBe(0);
            await expect(page.locator('#overlay-title')).toContainText('Over');
        });

        test('the best score is remembered', async ({ page }) => {
            await startFrozen(page);
            await page.evaluate(() => {
                score = 1234;
                lives = 1;
                const h = hazards[0];
                player.x = h.x;
                player.y = h.y;
                step(16);
            });
            await expect(page.locator('#best')).toHaveText('1234');
            expect(await page.evaluate(() => localStorage.getItem('lostcoin-best'))).toBe('1234');
        });

        test('a new game starts over from the first room with full lives', async ({ page }) => {
            await startFrozen(page);
            const fresh = await page.evaluate(() => {
                levelIndex = 2;
                lives = 1;
                score = 900;
                startGame();
                loopEnabled = false;
                return { levelIndex, lives, score, state };
            });
            expect(fresh.levelIndex).toBe(0);
            expect(fresh.lives).toBe(await page.evaluate(() => START_LIVES));
            expect(fresh.score).toBe(0);
            expect(fresh.state).toBe('running');
        });
    });

    // -------------------------------------------------------------------
    // Camera
    // -------------------------------------------------------------------
    test.describe('the camera', () => {
        test('it follows the player across the room', async ({ page }) => {
            await startFrozen(page);
            const moved = await page.evaluate(() => {
                player.x = 20 * TILE;
                step(16);
                return cameraX;
            });
            expect(moved).toBeGreaterThan(0);
        });

        test('it never shows past the walls of the room', async ({ page }) => {
            await startFrozen(page);
            const clamped = await page.evaluate(() => {
                player.x = 0;
                step(16);
                const left = cameraX;
                player.x = level.pxWidth;
                step(16);
                return { left, right: cameraX, max: level.pxWidth - WIDTH };
            });
            expect(clamped.left).toBe(0);
            expect(clamped.right).toBeCloseTo(clamped.max, 5);
        });
    });

    // -------------------------------------------------------------------
    // Pausing and restarting
    // -------------------------------------------------------------------
    test.describe('pause and restart', () => {
        test('P pauses and P resumes', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.keyboard.press('p');
            expect(await page.evaluate(() => state)).toBe('paused');
            await expect(page.locator('#overlay-title')).toContainText('Paused');
            await page.keyboard.press('p');
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('a paused game does not move', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.keyboard.press('p');
            const still = await page.evaluate(() => {
                const before = { x: player.x, y: player.y, oil };
                step(500);
                return before.x === player.x && before.y === player.y && before.oil === oil;
            });
            expect(still).toBe(true);
        });

        test('R starts the room again at the cost of a life', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                loopEnabled = false;
                coins[0].taken = true;
                coinsTaken = 1;
            });
            await page.keyboard.press('r');
            const after = await page.evaluate(() => ({ coinsTaken, lives }));
            expect(after.coinsTaken).toBe(0);
            expect(after.lives).toBe((await page.evaluate(() => START_LIVES)) - 1);
        });
    });

    // -------------------------------------------------------------------
    // Every room can actually be finished.
    //
    // A small search bot plays each room with the real physics: from every
    // standing place it has found, it tries walking and jumping in both
    // directions at a spread of timings, and records where it lands. Coins it
    // touches on the way are gathered as a player's would be, so a room passes
    // only if the bot ends up holding every coin and standing in the alcove.
    // -------------------------------------------------------------------
    test.describe('finishing a room', () => {
        for (const roomIndex of [0, 1, 2, 3]) {
            test(`a bot can gather every coin in room ${roomIndex + 1} and reach the alcove`, async ({
                page,
            }) => {
                const result = await page.evaluate(index => {
                    loopEnabled = false;
                    loadLevel(index);
                    state = 'running';
                    // The bot is checking the geometry, not its reflexes: the
                    // hazards stand aside, and a fall just fails the attempt.
                    hazards.length = 0;
                    let died = false;
                    const realLoseLife = loseLife;
                    const realCompleteRoom = completeRoom;
                    loseLife = () => { died = true; };
                    completeRoom = () => {};

                    const save = () => ({
                        p: { ...player, riding: player.riding ? scaffolds.indexOf(player.riding) : -1 },
                        s: scaffolds.map(s => ({ x: s.x, vx: s.vx })),
                    });
                    const restore = snap => {
                        const riding = snap.p.riding;
                        Object.assign(player, snap.p);
                        player.riding = riding >= 0 ? scaffolds[riding] : null;
                        snap.s.forEach((v, i) => {
                            scaffolds[i].x = v.x;
                            scaffolds[i].vx = v.vx;
                        });
                        oil = OIL_MAX;
                        died = false;
                    };
                    const tileOf = () => [
                        Math.floor((player.x + player.w / 2) / TILE),
                        Math.floor((player.y + player.h) / TILE) - 1,
                    ];

                    const actions = [];
                    for (const dir of [-1, 1]) {
                        for (const runMs of [200, 400, 700, 1100, 1600]) {
                            actions.push({ dir, runMs, jumpAfter: null });
                        }
                        for (const jumpAfter of [0, 160, 320, 450, 600, 800, 1100]) {
                            for (const hold of [110, 450]) {
                                actions.push({ dir, runMs: 0, jumpAfter, hold });
                            }
                        }
                    }
                    actions.push({ dir: 0, runMs: 0, jumpAfter: 0, hold: 450 });

                    const attempt = a => {
                        keys['ArrowLeft'] = false;
                        keys['ArrowRight'] = false;
                        jumpHeld = false;
                        jumpLatched = false;
                        jumping = false;
                        jumpBuffer = 0;
                        const jumps = a.jumpAfter !== null;
                        let t = 0;
                        let leftGround = false;
                        while (t < 2600) {
                            const steering = jumps ? t < a.jumpAfter + 900 : t < a.runMs;
                            keys['ArrowLeft'] = a.dir < 0 && steering;
                            keys['ArrowRight'] = a.dir > 0 && steering;
                            jumpHeld = jumps && t >= a.jumpAfter && t < a.jumpAfter + a.hold;
                            step(16);
                            t += 16;
                            if (died) break;
                            if (!player.onGround) leftGround = true;
                            if (jumps) {
                                if (leftGround && player.onGround && t > a.jumpAfter + 160) break;
                            } else if (t > a.runMs && player.onGround && Math.abs(player.vx) < 0.005) {
                                break;
                            }
                        }
                        keys['ArrowLeft'] = false;
                        keys['ArrowRight'] = false;
                        jumpHeld = false;
                        for (let i = 0; i < 40 && !died; i++) {
                            if (player.onGround && Math.abs(player.vx) < 0.005) break;
                            step(16);
                        }
                        if (died || !player.onGround) return null;
                        return tileOf();
                    };

                    const key = (col, row) => `${col},${row}`;
                    const found = new Map([[key(...tileOf()), save()]]);
                    const queue = [...found.keys()];
                    while (queue.length) {
                        const snap = found.get(queue.shift());
                        for (const a of actions) {
                            restore(snap);
                            const landed = attempt(a);
                            if (!landed) continue;
                            const k = key(...landed);
                            if (!found.has(k)) {
                                found.set(k, save());
                                queue.push(k);
                            }
                        }
                    }

                    loseLife = realLoseLife;
                    completeRoom = realCompleteRoom;
                    return {
                        places: found.size,
                        missedCoins: coins.filter(c => !c.taken).map(c => `${c.row},${c.col}`),
                        missedJars: oilJars.filter(j => !j.taken).map(j => `${j.row},${j.col}`),
                        alcoveReached: found.has(key(alcove.col, alcove.row)),
                    };
                }, roomIndex);

                expect(result.missedCoins).toEqual([]);
                expect(result.missedJars).toEqual([]);
                expect(result.alcoveReached).toBe(true);
                expect(result.places).toBeGreaterThan(20);
            });
        }
    });

    // -------------------------------------------------------------------
    // Playing it for real, through the keyboard and the animation loop
    // -------------------------------------------------------------------
    test.describe('playing with the keyboard', () => {
        test('holding the right arrow walks the woman to the right', async ({ page }) => {
            await page.keyboard.press('Space');
            const x0 = await page.evaluate(() => player.x);
            await page.keyboard.down('ArrowRight');
            await page.waitForTimeout(400);
            await page.keyboard.up('ArrowRight');
            const x1 = await page.evaluate(() => player.x);
            expect(x1).toBeGreaterThan(x0 + TILE_PX);
        });

        test('tapping the jump key lifts her off the floor', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                player.vy = 0;
                player.onGround = true;
            });
            const floor = await page.evaluate(() => player.y);
            await page.keyboard.down('ArrowUp');
            await page.waitForTimeout(150);
            const mid = await page.evaluate(() => player.y);
            await page.keyboard.up('ArrowUp');
            expect(mid).toBeLessThan(floor);
        });

        test('she can walk into a coin and gather it', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                // Put the nearest coin right in front of her.
                const coin = coins.find(c => !c.taken);
                coin.x = player.x + 40;
                coin.y = player.y + 8;
            });
            await page.keyboard.down('ArrowRight');
            await page.waitForTimeout(500);
            await page.keyboard.up('ArrowRight');
            expect(await page.evaluate(() => coinsTaken)).toBeGreaterThanOrEqual(1);
        });

        test('the canvas is actually painted', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.waitForTimeout(200);
            const painted = await page.evaluate(() => {
                const data = canvas.getContext('2d').getImageData(0, 0, WIDTH, HEIGHT).data;
                const seen = new Set();
                for (let i = 0; i < data.length; i += 4) {
                    seen.add(`${data[i]},${data[i + 1]},${data[i + 2]}`);
                    if (seen.size > 8) return true;
                }
                return false;
            });
            expect(painted).toBe(true);
        });

        test('playing for a while raises no errors', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.keyboard.down('ArrowRight');
            await page.waitForTimeout(600);
            await page.keyboard.up('ArrowRight');
            await page.keyboard.press('Space');
            await page.waitForTimeout(600);
            expect(errors).toEqual([]);
        });
    });
});

// The tile size, repeated here so the keyboard tests can talk in tiles.
const TILE_PX = 32;
