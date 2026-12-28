const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

// Advance the simulation deterministically: `frames` calls to step(dt).
const advance = (page, frames, dt = 1 / 60) =>
    page.evaluate(([f, d]) => {
        for (let i = 0; i < f; i++) step(d);
    }, [frames, dt]);

// Chromium can acknowledge a synthetic key event before the page's listener has
// run, so every key press is confirmed against the game state before the
// simulation is advanced. Without this the specs race the real animation loop.
const KEY_DIR = {
    ArrowLeft: { x: -1, y: 0 },
    ArrowRight: { x: 1, y: 0 },
    ArrowUp: { x: 0, y: -1 },
    ArrowDown: { x: 0, y: 1 },
    a: { x: -1, y: 0 },
    d: { x: 1, y: 0 },
    w: { x: 0, y: -1 },
    s: { x: 0, y: 1 },
};

const hold = async (page, key) => {
    await page.keyboard.down(key);
    await page.waitForFunction(
        (want) => steward.dir.x === want.x && steward.dir.y === want.y,
        KEY_DIR[key]
    );
};

const release = async (page, key) => {
    await page.keyboard.up(key);
    await page.waitForFunction(() => steward.dir.x === 0 && steward.dir.y === 0);
};

// Start a game with pest spawning switched off, so long simulations stay
// deterministic. Specs that are about pests leave spawning on.
const startQuiet = (page) =>
    page.evaluate(() => {
        startGame();
        spawnEnabled = false;
    });

test.describe("Joseph's Storehouse", () => {
    test.beforeEach(async ({ page }) => {
        await page.goto(GAME_URL);
    });

    // -----------------------------------------------------------------------
    // Initial / idle state
    // -----------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title', async ({ page }) => {
            await expect(page).toHaveTitle("Joseph's Storehouse");
        });

        test('start overlay is visible', async ({ page }) => {
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('overlay prompts the player to start', async ({ page }) => {
            await expect(page.locator('#overlay-sub')).toContainText(/space|start/i);
        });

        test('the world is 560x460, whatever size it is shown at', async ({ page }) => {
            expect(await page.evaluate(() => [CANVAS_W, CANVAS_H])).toEqual([560, 460]);
        });

        test('state is idle before starting', async ({ page }) => {
            expect(await page.evaluate(() => state)).toBe('idle');
        });

        test('HUD shows starting score, level, lives and chaff', async ({ page }) => {
            await expect(page.locator('#score')).toHaveText('0');
            await expect(page.locator('#level')).toHaveText('1');
            await expect(page.locator('#lives')).toHaveText('3');
            await expect(page.locator('#chaff')).toHaveText('5');
        });

        test('best score loads from localStorage', async ({ page }) => {
            await page.evaluate(() => window.localStorage.setItem('burgertime-best', '4200'));
            await page.reload();
            await expect(page.locator('#best')).toHaveText('4200');
        });

        test('no pests before starting', async ({ page }) => {
            expect(await page.evaluate(() => pests.length)).toBe(0);
        });

        test('there are twelve loads across three stacks', async ({ page }) => {
            expect(await page.evaluate(() => loads.length)).toBe(12);
            expect(await page.evaluate(() => carts.length)).toBe(3);
        });

        test('each stack has one load per non-cart floor', async ({ page }) => {
            const layout = await page.evaluate(() =>
                [0, 1, 2].map((s) =>
                    loads
                        .filter((i) => i.stack === s)
                        .map((i) => i.floor)
                        .sort()
                )
            );
            expect(layout).toEqual([
                [0, 1, 2, 3],
                [0, 1, 2, 3],
                [0, 1, 2, 3],
            ]);
        });

        test('loads start untripped and off the carts', async ({ page }) => {
            expect(
                await page.evaluate(() =>
                    loads.every((i) => i.steps.every((s) => !s) && !i.stored && !i.falling)
                )
            ).toBe(true);
            expect(await page.evaluate(() => loadsStored())).toBe(0);
        });

        test('step() does nothing while idle', async ({ page }) => {
            const before = await page.evaluate(() => steward.x);
            await advance(page, 60);
            expect(await page.evaluate(() => steward.x)).toBe(before);
        });
    });

    // -----------------------------------------------------------------------
    // Starting
    // -----------------------------------------------------------------------
    test.describe('starting', () => {
        test('Space starts the game', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.waitForFunction(() => state === 'running');
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('Enter starts the game', async ({ page }) => {
            await page.keyboard.press('Enter');
            await page.waitForFunction(() => state === 'running');
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('the start button starts the game', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.waitForFunction(() => state === 'running');
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('overlay hides once running', async ({ page }) => {
            await page.keyboard.press('Enter');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('steward starts on a floor between the stacks', async ({ page }) => {
            await page.keyboard.press('Enter');
            await page.waitForFunction(() => state === 'running');
            const c = await page.evaluate(() => ({ floor: steward.floor, mode: steward.mode }));
            expect(c.mode).toBe('floor');
            expect(c.floor).toBe(2);
            expect(await page.evaluate(() => stackOfX(steward.x))).toBe(-1);
        });
    });

    // -----------------------------------------------------------------------
    // Steward movement
    // -----------------------------------------------------------------------
    test.describe('movement', () => {
        test.beforeEach(async ({ page }) => {
            await startQuiet(page);
        });

        test('holding right walks the steward right', async ({ page }) => {
            const before = await page.evaluate(() => steward.x);
            await hold(page, 'ArrowRight');
            await advance(page, 30);
            expect(await page.evaluate(() => steward.x)).toBeGreaterThan(before);
        });

        test('holding left walks the steward left', async ({ page }) => {
            const before = await page.evaluate(() => steward.x);
            await hold(page, 'ArrowLeft');
            await advance(page, 30);
            expect(await page.evaluate(() => steward.x)).toBeLessThan(before);
        });

        test('W A S D also drive the steward', async ({ page }) => {
            const before = await page.evaluate(() => steward.x);
            await hold(page, 'd');
            await advance(page, 30);
            expect(await page.evaluate(() => steward.x)).toBeGreaterThan(before);
        });

        test('walking sets the facing direction', async ({ page }) => {
            await hold(page, 'ArrowLeft');
            await advance(page, 10);
            expect(await page.evaluate(() => steward.facing)).toBe(-1);
            await release(page, 'ArrowLeft');
            await hold(page, 'ArrowRight');
            await advance(page, 10);
            expect(await page.evaluate(() => steward.facing)).toBe(1);
        });

        test('steward is clamped to the left wall', async ({ page }) => {
            await hold(page, 'ArrowLeft');
            await advance(page, 240);
            const x = await page.evaluate(() => steward.x);
            expect(x).toBeGreaterThanOrEqual(0);
            expect(x).toBeLessThan(await page.evaluate(() => TILE_W));
        });

        test('steward is clamped to the right wall', async ({ page }) => {
            await hold(page, 'ArrowRight');
            await advance(page, 320);
            const x = await page.evaluate(() => steward.x);
            expect(x).toBeLessThanOrEqual(await page.evaluate(() => CANVAS_W));
            expect(x).toBeGreaterThan(await page.evaluate(() => CANVAS_W - TILE_W));
        });

        test('pressing up on a ladder starts a climb', async ({ page }) => {
            await page.evaluate(() => placeSteward(ladderX(0), 2));
            await hold(page, 'ArrowUp');
            await advance(page, 20);
            expect(await page.evaluate(() => steward.mode)).toBe('ladder');
            expect(await page.evaluate(() => steward.y)).toBeLessThan(
                await page.evaluate(() => FLOOR_Y[2])
            );
        });

        test('letting go at the floor above lands the steward there', async ({ page }) => {
            await page.evaluate(() => {
                placeSteward(ladderX(0), 2);
                steward.dir.y = -1;
                for (let i = 0; i < 400 && steward.y > FLOOR_Y[1]; i++) step(1 / 60);
                steward.dir.y = 0;
                step(1 / 60);
            });
            expect(await page.evaluate(() => steward.mode)).toBe('floor');
            expect(await page.evaluate(() => steward.floor)).toBe(1);
            expect(await page.evaluate(() => steward.y)).toBe(await page.evaluate(() => FLOOR_Y[1]));
        });

        test('letting go at the floor below lands the steward there', async ({ page }) => {
            await page.evaluate(() => {
                placeSteward(ladderX(0), 2);
                steward.dir.y = 1;
                for (let i = 0; i < 400 && steward.y < FLOOR_Y[3]; i++) step(1 / 60);
                steward.dir.y = 0;
                step(1 / 60);
            });
            expect(await page.evaluate(() => steward.mode)).toBe('floor');
            expect(await page.evaluate(() => steward.floor)).toBe(3);
        });

        test('holding up climbs to the top of the ladder and stops', async ({ page }) => {
            await page.evaluate(() => placeSteward(ladderX(0), 2));
            await hold(page, 'ArrowUp');
            await advance(page, 240);
            expect(await page.evaluate(() => steward.floor)).toBe(0);
            expect(await page.evaluate(() => steward.mode)).toBe('floor');
            expect(await page.evaluate(() => steward.y)).toBe(await page.evaluate(() => FLOOR_Y[0]));
        });

        test('holding down climbs to the bottom of the ladder and stops', async ({ page }) => {
            await page.evaluate(() => placeSteward(ladderX(0), 2));
            await hold(page, 'ArrowDown');
            await advance(page, 240);
            expect(await page.evaluate(() => steward.floor)).toBe(4);
            expect(await page.evaluate(() => steward.mode)).toBe('floor');
        });

        test('steward cannot climb where there is no ladder', async ({ page }) => {
            await page.evaluate(() => placeSteward(STACK_LEFT[0] + 2 * TILE_W, 2));
            await hold(page, 'ArrowUp');
            await advance(page, 60);
            expect(await page.evaluate(() => steward.mode)).toBe('floor');
            expect(await page.evaluate(() => steward.floor)).toBe(2);
        });

        test('steward cannot climb above the top floor', async ({ page }) => {
            await page.evaluate(() => placeSteward(ladderX(0), 0));
            await hold(page, 'ArrowUp');
            await advance(page, 60);
            expect(await page.evaluate(() => steward.y)).toBe(await page.evaluate(() => FLOOR_Y[0]));
        });

        test('steward cannot climb below the cart floor', async ({ page }) => {
            await page.evaluate(() => placeSteward(ladderX(0), 4));
            await hold(page, 'ArrowDown');
            await advance(page, 60);
            expect(await page.evaluate(() => steward.y)).toBe(await page.evaluate(() => FLOOR_Y[4]));
        });

        test('a half-height ladder does not continue past its span', async ({ page }) => {
            // The ladder in column 6 spans floors 0-2 only, so from floor 2 it
            // cannot be used to go further down.
            await page.evaluate(() => placeSteward(ladderX(6), 2));
            await hold(page, 'ArrowDown');
            await advance(page, 60);
            expect(await page.evaluate(() => steward.floor)).toBe(2);
            expect(await page.evaluate(() => steward.mode)).toBe('floor');
        });
    });

    // -----------------------------------------------------------------------
    // Tripping and dropping loads
    // -----------------------------------------------------------------------
    test.describe('loads', () => {
        test.beforeEach(async ({ page }) => {
            await startQuiet(page);
        });

        test('standing on an load tile presses that step down', async ({ page }) => {
            await page.evaluate(() => placeSteward(STACK_LEFT[0] + TILE_W / 2, 3));
            await advance(page, 2);
            const steps = await page.evaluate(
                () => loads.find((i) => i.stack === 0 && i.floor === 3).steps
            );
            expect(steps[0]).toBe(true);
            expect(steps[3]).toBe(false);
        });

        test('walking the full width trips every step', async ({ page }) => {
            await page.evaluate(() => {
                placeSteward(STACK_LEFT[0], 3);
                steward.dir.x = 1;
            });
            await advance(page, 44);
            const load = await page.evaluate(() =>
                loads.find((i) => i.stack === 0 && i.kind === 'jar')
            );
            expect(load.falling || load.stored).toBe(true);
        });

        test('dropping an load scores points', async ({ page }) => {
            await page.evaluate(() => {
                placeSteward(STACK_LEFT[0], 3);
                steward.dir.x = 1;
            });
            await advance(page, 120);
            expect(await page.evaluate(() => score)).toBeGreaterThan(0);
        });

        test('the bottom load lands on the cart', async ({ page }) => {
            await page.evaluate(() => {
                placeSteward(STACK_LEFT[0], 3);
                steward.dir.x = 1;
            });
            await advance(page, 200);
            expect(await page.evaluate(() => carts[0].count)).toBe(1);
            expect(await page.evaluate(() => loadsStored())).toBe(1);
        });

        test('an load landing on a resting one knocks it loose too', async ({ page }) => {
            // Trip the floor-2 sack; it falls onto the floor-3 jar, which
            // is knocked loose in turn and carries on to the cart.
            await page.evaluate(() => {
                placeSteward(STACK_LEFT[1], 2);
                steward.dir.x = 1;
            });
            await advance(page, 260);
            const stored = await page.evaluate(() =>
                loads
                    .filter((i) => i.stack === 1 && i.stored)
                    .map((i) => i.kind)
                    .sort()
            );
            expect(stored).toEqual(['jar', 'sack']);
            expect(await page.evaluate(() => carts[1].count)).toBe(2);
        });

        test('a chained drop resets the knocked-loose load steps', async ({ page }) => {
            await page.evaluate(() => {
                placeSteward(STACK_LEFT[1], 2);
                steward.dir.x = 1;
            });
            await advance(page, 260);
            expect(
                await page.evaluate(() =>
                    loads
                        .filter((i) => i.stack === 1 && !i.stored)
                        .every((i) => i.steps.every((s) => !s))
                )
            ).toBe(true);
        });

        test('a chain is worth more than the same drops taken singly', async ({ page }) => {
            const single = await page.evaluate(() => {
                startGame();
                spawnEnabled = false;
                placeSteward(STACK_LEFT[0], 3);
                steward.dir.x = 1;
                for (let i = 0; i < 200; i++) step(1 / 60);
                return score;
            });
            await page.reload();
            const chained = await page.evaluate(() => {
                startGame();
                spawnEnabled = false;
                placeSteward(STACK_LEFT[1], 2);
                steward.dir.x = 1;
                for (let i = 0; i < 260; i++) step(1 / 60);
                return score;
            });
            expect(single).toBeGreaterThan(0);
            expect(chained).toBeGreaterThan(single * 2);
        });

        test('the steward rides the load down to the cart floor', async ({ page }) => {
            const rode = await page.evaluate(() => {
                placeSteward(STACK_LEFT[0], 3);
                steward.dir.x = 1;
                let seen = false;
                for (let i = 0; i < 300; i++) {
                    step(1 / 60);
                    if (steward.mode === 'riding') seen = true;
                }
                return seen;
            });
            expect(rode).toBe(true);
            expect(await page.evaluate(() => steward.mode)).toBe('floor');
            expect(await page.evaluate(() => steward.floor)).toBe(4);
        });

        test('a stored load is no longer tripable', async ({ page }) => {
            await page.evaluate(() => {
                placeSteward(STACK_LEFT[0], 3);
                steward.dir.x = 1;
            });
            await advance(page, 260);
            await page.evaluate(() => {
                steward.dir.x = -1;
            });
            await advance(page, 120);
            expect(await page.evaluate(() => carts[0].count)).toBe(1);
        });
    });

    // -----------------------------------------------------------------------
    // Pests
    // -----------------------------------------------------------------------
    test.describe('pests', () => {
        test('pests appear over time', async ({ page }) => {
            // The steward may be caught and respawn (which clears the board) during a
            // ten second simulation, so this checks the peak population.
            const peak = await page.evaluate(() => {
                startGame();
                let most = 0;
                for (let i = 0; i < 600; i++) {
                    step(1 / 60);
                    most = Math.max(most, pests.length);
                }
                return most;
            });
            expect(peak).toBeGreaterThan(0);
        });

        test('a pest walks toward the steward', async ({ page }) => {
            await startQuiet(page);
            const gap = await page.evaluate(() => {
                placeSteward(CANVAS_W - TILE_W, 2);
                spawnPest('goat', TILE_W / 2, 2);
                return Math.abs(pests[0].x - steward.x);
            });
            await advance(page, 120);
            const after = await page.evaluate(() => Math.abs(pests[0].x - steward.x));
            expect(after).toBeLessThan(gap);
        });

        test('a pest on another floor heads for a ladder', async ({ page }) => {
            await startQuiet(page);
            await page.evaluate(() => {
                placeSteward(ladderX(0), 0);
                spawnPest('mouse', ladderX(0) + 3 * TILE_W, 2);
            });
            await advance(page, 240);
            expect(await page.evaluate(() => pests[0].floor)).toBeLessThan(2);
        });

        test('touching a pest costs a life', async ({ page }) => {
            await startQuiet(page);
            await page.evaluate(() => {
                placeSteward(CANVAS_W / 2, 2);
                spawnPest('weevil', CANVAS_W / 2, 2);
            });
            await advance(page, 3);
            expect(await page.evaluate(() => lives)).toBe(2);
            expect(await page.evaluate(() => state)).toBe('dying');
        });

        test('the steward respawns after dying', async ({ page }) => {
            await startQuiet(page);
            await page.evaluate(() => {
                placeSteward(CANVAS_W / 2, 2);
                spawnPest('weevil', CANVAS_W / 2, 2);
            });
            await advance(page, 200);
            expect(await page.evaluate(() => state)).toBe('running');
            expect(await page.evaluate(() => pests.length)).toBe(0);
            expect(await page.evaluate(() => steward.floor)).toBe(2);
        });

        test('load progress survives a death', async ({ page }) => {
            await startQuiet(page);
            await page.evaluate(() => {
                placeSteward(STACK_LEFT[0], 3);
                steward.dir.x = 1;
            });
            await advance(page, 260);
            await page.evaluate(() => spawnPest('mouse', steward.x, steward.floor));
            await advance(page, 220);
            expect(await page.evaluate(() => loadsStored())).toBe(1);
        });

        test('running out of lives ends the game', async ({ page }) => {
            await startQuiet(page);
            await page.evaluate(() => {
                lives = 1;
                placeSteward(CANVAS_W / 2, 2);
                spawnPest('weevil', CANVAS_W / 2, 2);
            });
            await advance(page, 3);
            expect(await page.evaluate(() => lives)).toBe(0);
            await advance(page, 200);
            expect(await page.evaluate(() => state)).toBe('over');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('a falling load shoos a pest off', async ({ page }) => {
            await startQuiet(page);
            await page.evaluate(() => {
                spawnPest('goat', STACK_LEFT[0] + 2 * TILE_W, 4).frozen = true;
                placeSteward(STACK_LEFT[0], 3);
                steward.dir.x = 1;
            });
            await advance(page, 260);
            expect(
                await page.evaluate(() => pests.filter((e) => e.state === 'active').length)
            ).toBe(0);
            expect(await page.evaluate(() => score)).toBeGreaterThanOrEqual(500);
        });

        test('a shooed pest cannot hurt the steward', async ({ page }) => {
            await startQuiet(page);
            await page.evaluate(() => {
                spawnPest('goat', STACK_LEFT[0] + 2 * TILE_W, 4).frozen = true;
                placeSteward(STACK_LEFT[0], 3);
                steward.dir.x = 1;
            });
            await advance(page, 260);
            expect(await page.evaluate(() => lives)).toBe(3);
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('the steward is safe from pests while riding', async ({ page }) => {
            await startQuiet(page);
            const safe = await page.evaluate(() => {
                placeSteward(STACK_LEFT[0], 3);
                steward.dir.x = 1;
                let ok = true;
                for (let i = 0; i < 300; i++) {
                    if (steward.mode === 'riding') {
                        pests.length = 0;
                        spawnPest('weevil', steward.x, 3).frozen = true;
                        pests[0].y = steward.y;
                    }
                    step(1 / 60);
                    if (state === 'dying') ok = false;
                }
                return ok;
            });
            expect(safe).toBe(true);
        });
    });

    // -----------------------------------------------------------------------
    // Pepper
    // -----------------------------------------------------------------------
    test.describe('chaff', () => {
        test.beforeEach(async ({ page }) => {
            await startQuiet(page);
        });

        test('Space tosses chaff and uses a handful', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.waitForFunction(() => chaff === 4);
            expect(await page.evaluate(() => chaff)).toBe(4);
            await expect(page.locator('#chaff')).toHaveText('4');
        });

        test('tossing chaff makes a cloud', async ({ page }) => {
            await page.evaluate(() => tossChaff());
            expect(await page.evaluate(() => clouds.length)).toBe(1);
        });

        test('the cloud fades away', async ({ page }) => {
            await page.evaluate(() => tossChaff());
            await advance(page, 60);
            expect(await page.evaluate(() => clouds.length)).toBe(0);
        });

        test('tossing chaff stuns a pest in front of the steward', async ({ page }) => {
            await page.evaluate(() => {
                placeSteward(CANVAS_W / 2, 2);
                steward.facing = 1;
                spawnPest('mouse', CANVAS_W / 2 + TILE_W, 2);
                tossChaff();
            });
            expect(await page.evaluate(() => pests[0].state)).toBe('stunned');
        });

        test('tossing chaff does not reach behind the steward', async ({ page }) => {
            await page.evaluate(() => {
                placeSteward(CANVAS_W / 2, 2);
                steward.facing = 1;
                spawnPest('mouse', CANVAS_W / 2 - 3 * TILE_W, 2);
                tossChaff();
            });
            expect(await page.evaluate(() => pests[0].state)).toBe('active');
        });

        test('a stunned pest does not move', async ({ page }) => {
            const before = await page.evaluate(() => {
                placeSteward(CANVAS_W / 2, 2);
                steward.facing = 1;
                spawnPest('mouse', CANVAS_W / 2 + TILE_W, 2);
                tossChaff();
                return pests[0].x;
            });
            await advance(page, 60);
            expect(await page.evaluate(() => pests[0].x)).toBeCloseTo(before, 5);
        });

        test('a stunned pest does not cost a life', async ({ page }) => {
            await page.evaluate(() => {
                placeSteward(CANVAS_W / 2, 2);
                steward.facing = 1;
                spawnPest('mouse', CANVAS_W / 2 + TILE_W, 2);
                tossChaff();
                steward.x = pests[0].x;
            });
            await advance(page, 30);
            expect(await page.evaluate(() => lives)).toBe(3);
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('a stun wears off', async ({ page }) => {
            // Stops the moment the stun lifts: once active again the pest walks
            // into the steward, which would clear the board.
            const result = await page.evaluate(() => {
                placeSteward(CANVAS_W / 2, 2);
                steward.facing = 1;
                const e = spawnPest('mouse', CANVAS_W / 2 + TILE_W, 2);
                tossChaff();
                const stunned = e.state;
                let elapsed = 0;
                while (elapsed < 8 && e.state === 'stunned') {
                    step(1 / 60);
                    elapsed += 1 / 60;
                }
                return { stunned, after: e.state, elapsed };
            });
            expect(result.stunned).toBe('stunned');
            expect(result.after).toBe('active');
            expect(result.elapsed).toBeGreaterThan(3.5);
        });

        test('the steward cannot toss with an empty pouch', async ({ page }) => {
            await page.evaluate(() => {
                chaff = 0;
                tossChaff();
            });
            expect(await page.evaluate(() => chaff)).toBe(0);
            expect(await page.evaluate(() => clouds.length)).toBe(0);
        });

        test('chaff cannot be tossed while riding', async ({ page }) => {
            const result = await page.evaluate(() => {
                placeSteward(STACK_LEFT[0], 3);
                steward.dir.x = 1;
                for (let i = 0; i < 300 && steward.mode !== 'riding'; i++) step(1 / 60);
                const before = chaff;
                tossChaff();
                return { riding: steward.mode === 'riding', before, after: chaff };
            });
            expect(result.riding).toBe(true);
            expect(result.after).toBe(result.before);
        });
    });

    // -----------------------------------------------------------------------
    // Level flow
    // -----------------------------------------------------------------------
    test.describe('levels', () => {
        test.beforeEach(async ({ page }) => {
            await startQuiet(page);
        });

        test('storing every load clears the level', async ({ page }) => {
            await page.evaluate(() => storeEverythingForTest());
            await advance(page, 2);
            expect(await page.evaluate(() => state)).toBe('levelclear');
        });

        test('the next level resets the loads and chaff', async ({ page }) => {
            await page.evaluate(() => {
                chaff = 1;
                storeEverythingForTest();
            });
            await advance(page, 202);
            expect(await page.evaluate(() => state)).toBe('running');
            expect(await page.evaluate(() => level)).toBe(2);
            expect(await page.evaluate(() => loadsStored())).toBe(0);
            expect(await page.evaluate(() => chaff)).toBe(5);
        });

        test('score carries into the next level', async ({ page }) => {
            await page.evaluate(() => {
                score = 1234;
                storeEverythingForTest();
            });
            await advance(page, 202);
            expect(await page.evaluate(() => score)).toBe(1234);
        });

        test('pests get faster each level', async ({ page }) => {
            const l1 = await page.evaluate(() => pestSpeed());
            await page.evaluate(() => {
                level = 4;
            });
            expect(await page.evaluate(() => pestSpeed())).toBeGreaterThan(l1);
        });

        test('pests never outrun the steward', async ({ page }) => {
            await page.evaluate(() => {
                level = 40;
            });
            expect(await page.evaluate(() => pestSpeed())).toBeLessThan(
                await page.evaluate(() => STEWARD_SPEED)
            );
        });

        test('pests arrive more often at higher levels', async ({ page }) => {
            const l1 = await page.evaluate(() => spawnInterval());
            await page.evaluate(() => {
                level = 5;
            });
            expect(await page.evaluate(() => spawnInterval())).toBeLessThan(l1);
        });
    });

    // -----------------------------------------------------------------------
    // Pause
    // -----------------------------------------------------------------------
    test.describe('pause', () => {
        test.beforeEach(async ({ page }) => {
            await startQuiet(page);
        });

        test('P pauses the game', async ({ page }) => {
            await page.keyboard.press('p');
            await page.waitForFunction(() => state === 'paused');
            expect(await page.evaluate(() => state)).toBe('paused');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('P resumes the game', async ({ page }) => {
            await page.keyboard.press('p');
            await page.waitForFunction(() => state === 'paused');
            await page.keyboard.press('p');
            await page.waitForFunction(() => state === 'running');
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('nothing moves while paused', async ({ page }) => {
            await page.evaluate(() => {
                steward.dir.x = 1;
                togglePause();
            });
            const before = await page.evaluate(() => steward.x);
            await advance(page, 60);
            expect(await page.evaluate(() => steward.x)).toBe(before);
        });
    });

    // -----------------------------------------------------------------------
    // Scoring persistence
    // -----------------------------------------------------------------------
    test.describe('best score', () => {
        test('a new best is stored on game over', async ({ page }) => {
            await startQuiet(page);
            await page.evaluate(() => {
                score = 7777;
                lives = 1;
                placeSteward(CANVAS_W / 2, 2);
                spawnPest('weevil', CANVAS_W / 2, 2);
            });
            await advance(page, 220);
            expect(await page.evaluate(() => state)).toBe('over');
            await expect(page.locator('#best')).toHaveText('7777');
            expect(await page.evaluate(() => window.localStorage.getItem('burgertime-best'))).toBe(
                '7777'
            );
        });

        test('a lower score does not replace the best', async ({ page }) => {
            await page.evaluate(() => window.localStorage.setItem('burgertime-best', '9999'));
            await page.reload();
            await startQuiet(page);
            await page.evaluate(() => {
                score = 10;
                lives = 1;
                placeSteward(CANVAS_W / 2, 2);
                spawnPest('weevil', CANVAS_W / 2, 2);
            });
            await advance(page, 220);
            await expect(page.locator('#best')).toHaveText('9999');
        });

        test('restarting after game over resets the run', async ({ page }) => {
            await startQuiet(page);
            await page.evaluate(() => {
                score = 500;
                lives = 1;
                level = 3;
                placeSteward(CANVAS_W / 2, 2);
                spawnPest('weevil', CANVAS_W / 2, 2);
            });
            await advance(page, 220);
            await page.waitForTimeout(700); // the result screen ignores keys for a moment
            await page.keyboard.press('Enter');
            await page.waitForFunction(() => state === 'running');
            expect(await page.evaluate(() => score)).toBe(0);
            expect(await page.evaluate(() => lives)).toBe(3);
            expect(await page.evaluate(() => level)).toBe(1);
        });
    });

    // -----------------------------------------------------------------------
    // Rendering
    // -----------------------------------------------------------------------
    test.describe('rendering', () => {
        test('the canvas is painted', async ({ page }) => {
            await startQuiet(page);
            await advance(page, 30);
            const painted = await page.evaluate(() => {
                draw();
                const d = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H).data;
                for (let i = 0; i < d.length; i += 4) {
                    if (d[i] > 20 || d[i + 1] > 20 || d[i + 2] > 20) return true;
                }
                return false;
            });
            expect(painted).toBe(true);
        });

        test('drawing works in every state without throwing', async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await page.evaluate(() => {
                draw(); // idle
                startGame();
                spawnEnabled = false;
                spawnPest('crow', TILE_W / 2, 4);
                spawnPest('goat', ladderX(0), 0);
                tossChaff();
                for (let i = 0; i < 120; i++) step(1 / 60);
                draw();
                togglePause();
                draw(); // paused
                togglePause();
                lives = 1;
                placeSteward(CANVAS_W / 2, 2);
                spawnPest('weevil', CANVAS_W / 2, 2);
                step(1 / 60);
                draw(); // dying
                for (let i = 0; i < 200; i++) step(1 / 60);
                draw(); // over
                startGame();
                spawnEnabled = false;
                storeEverythingForTest();
                step(1 / 60);
                draw(); // level clear
                for (let i = 0; i < 200; i++) step(1 / 60);
                draw();
            });
            expect(errors).toEqual([]);
        });
    });

    // -----------------------------------------------------------------------
    // The fourteen years
    // -----------------------------------------------------------------------
    test.describe('fourteen years', () => {
        test('seven years of plenty, then seven of famine, each with its own name', async ({ page }) => {
            const y = await page.evaluate(() => YEARS.map((v) => [v.name, v.verse, v.lean]));
            expect(y).toHaveLength(14);
            expect(new Set(y.map((v) => v[0])).size).toBe(14);
            expect(y.map((v) => v[2])).toEqual([...Array(7).fill(false), ...Array(7).fill(true)]);
            for (const v of y) expect(v[1]).toMatch(/^Genesis 4\d:\d+$/);
        });

        test('every layout is sound: no ladder under a load, and no floor is a dead end', async ({ page }) => {
            const bad = await page.evaluate(() => {
                const out = [];
                for (let n = 1; n <= YEARS.length; n++) {
                    startGame(n);
                    if (loads.length !== STACK_COUNT * 4) out.push(`${n}: loads`);
                    for (let s = 1; s < STACK_COUNT; s++) {
                        if (STACK_LEFT[s] < STACK_LEFT[s - 1] + LOAD_W) out.push(`${n}: stacks overlap`);
                    }
                    for (const l of LADDERS) if (stackOfX(ladderX(l.col)) !== -1) out.push(`${n}: ladder ${l.col} under a stack`);
                    for (let f = 0; f < FLOOR_COUNT; f++) {
                        if (f > 0 && !nearestLadder(0, f, -1)) out.push(`${n}: no way up from ${f}`);
                        if (f < FLOOR_COUNT - 1 && !nearestLadder(0, f, 1)) out.push(`${n}: no way down from ${f}`);
                    }
                    if (stackOfX(steward.x) !== -1) out.push(`${n}: starts on a load`);
                    if (!findLadderNear(steward.x, steward.floor, -1) && !findLadderNear(steward.x, steward.floor, 1)) out.push(`${n}: starts off a ladder`);
                }
                return out;
            });
            expect(bad).toEqual([]);
        });

        test('the layouts differ from year to year', async ({ page }) => {
            const n = await page.evaluate(() =>
                new Set(YEARS.map((_, i) => { startGame(i + 1); return JSON.stringify([LADDERS, STACK_LEFT]); })).size);
            expect(n).toBeGreaterThanOrEqual(7);
        });

        test('a steward can store every load of every year', async ({ page }) => {
            test.setTimeout(60_000);
            const left = await page.evaluate(() => {
                spawnEnabled = false;
                const dt = 1 / 60;
                const steer = (x, y) => { steward.dir.x = x; steward.dir.y = y; if (x) steward.facing = x; };
                const goTo = (x, floor) => {
                    for (let i = 0; i < 3000 && state === 'running'; i++) {
                        if (steward.mode === 'riding') { step(dt); continue; }
                        if (steward.mode === 'floor' && steward.floor === floor) {
                            if (Math.abs(steward.x - x) < 3) { steer(0, 0); return true; }
                            steer(Math.sign(x - steward.x), 0);
                        } else {
                            const need = Math.sign(FLOOR_Y[floor] - steward.y);
                            if (steward.mode === 'ladder') steer(0, need);
                            else {
                                const l = nearestLadder(steward.x, steward.floor, need);
                                const d = ladderX(l.col) - steward.x;
                                if (Math.abs(d) < 3) steer(0, need); else steer(Math.sign(d), 0);
                            }
                        }
                        step(dt);
                    }
                    return false;
                };
                const out = [];
                for (let n = 1; n <= YEARS.length; n++) {
                    startGame(n);
                    for (let go = 0; go < 80 && state === 'running'; go++) {
                        const l = loads.find((o) => !o.stored && !o.falling);
                        if (!l) { step(dt); continue; }
                        const i = l.steps.indexOf(false);
                        goTo(l.left + (i + 0.5) * TILE_W, l.floor);
                        step(dt);
                    }
                    out.push(state);
                }
                return out;
            });
            expect(left).toEqual(Array(14).fill('levelclear'));
        });

        test('clearing a year gives a life back, up to five', async ({ page }) => {
            const r = await page.evaluate(() => [1, 5].map((n) => {
                startGame(1); spawnEnabled = false; lives = n; storeEverythingForTest();
                for (let i = 0; i < 202; i++) step(1 / 60);
                return lives;
            }));
            expect(r).toEqual([2, 5]);
        });

        test('clearing the last year wins the game', async ({ page }) => {
            await page.evaluate(() => { startGame(14); spawnEnabled = false; score = 4321; storeEverythingForTest(); });
            await advance(page, 202);
            expect(await page.evaluate(() => state)).toBe('won');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toHaveText(/land is fed/i);
            await expect(page.locator('#best')).toHaveText('4321');
        });

        test('a year you have reached can be chosen, and later ones cannot', async ({ page }) => {
            await expect(page.locator('#btn-prev')).toBeDisabled();
            await expect(page.locator('#btn-next')).toBeDisabled();
            await page.evaluate(() => { startGame(); spawnEnabled = false; storeEverythingForTest(); });
            await advance(page, 202);
            await page.reload();
            await expect(page.locator('#pick-name')).toContainText('Year 2');
            await expect(page.locator('#btn-next')).toBeDisabled();
            await page.locator('#btn-prev').click();
            await expect(page.locator('#pick-name')).toContainText('Year 1');
            await page.keyboard.press('ArrowRight');
            await expect(page.locator('#pick-name')).toContainText('Year 2');
            await page.keyboard.press('Space');
            await page.waitForFunction(() => state === 'running');
            expect(await page.evaluate(() => level)).toBe(2);
        });

        test('nonsense in storage is ignored', async ({ page }) => {
            await page.evaluate(() => { localStorage.setItem('josephs-storehouse-unlocked', '999'); localStorage.setItem('burgertime-best', 'x'); });
            await page.reload();
            await expect(page.locator('#pick-name')).toContainText('Year 14');
            await expect(page.locator('#best')).toHaveText('0');
        });
    });

    // -----------------------------------------------------------------------
    // Pests, continued
    // -----------------------------------------------------------------------
    test.describe('pests, polished', () => {
        test.beforeEach(async ({ page }) => { await startQuiet(page); });

        test('hanging halfway up a ladder is not a hiding place', async ({ page }) => {
            const caught = await page.evaluate(() => {
                placeSteward(ladderX(0), 2);
                steward.dir.y = -1;
                for (let i = 0; i < 25; i++) step(1 / 60);
                steward.dir.y = 0;
                spawnPest('mouse', 300, 2);
                for (let i = 0; i < 900 && state === 'running'; i++) {
                    if (steward.mode !== 'ladder') return 'let go of the ladder';
                    steward.y = (FLOOR_Y[1] + FLOOR_Y[2]) / 2; // hold on tight
                    step(1 / 60);
                }
                return state;
            });
            expect(caught).toBe('dying');
        });

        test('no pest arrives on top of the steward', async ({ page }) => {
            const r = await page.evaluate(() => {
                const out = [];
                spawnEnabled = true;
                for (const p of spawnPoints()) {
                    placeSteward(p.x, p.floor);
                    pests.length = 0;
                    spawnTimer = 0;
                    step(1 / 60);
                    out.push(pests.length, state);
                    out.push(Math.hypot(pests[0].x - steward.x, pests[0].y - steward.y) > 140);
                }
                return out;
            });
            expect(r).toEqual([1, 'running', true, 1, 'running', true]);
        });

        test('each kind of pest has its own gait, and none outruns the steward', async ({ page }) => {
            const r = await page.evaluate(() => {
                level = 14;
                return Object.keys(PEST_KINDS).map((k) => [pestPace(k, false), pestPace(k, true)]);
            });
            expect(new Set(r.map(String)).size).toBe(4);
            for (const [walk, climb] of r) {
                expect(walk).toBeLessThan(120);
                expect(climb).toBeLessThan(96);
            }
        });

        test('chaff reaches a pest coming up the ladder below', async ({ page }) => {
            const s = await page.evaluate(() => {
                placeSteward(ladderX(0), 2);
                steward.dir.y = -1;
                for (let i = 0; i < 20; i++) step(1 / 60);
                const e = spawnPest('mouse', ladderX(0), 2);
                e.mode = 'ladder'; e.y = steward.y + 30; e.dir.y = -1; e.targetFloor = 1;
                tossChaff();
                return e.state;
            });
            expect(s).toBe('stunned');
        });
    });

    // -----------------------------------------------------------------------
    // Turning on and off ladders
    // -----------------------------------------------------------------------
    test.describe('ladder handling', () => {
        test.beforeEach(async ({ page }) => { await startQuiet(page); });

        test('holding a side key while climbing steps off at the next floor', async ({ page }) => {
            await page.evaluate(() => { placeSteward(ladderX(0), 3); });
            await hold(page, 'ArrowUp');
            await advance(page, 15);
            await page.keyboard.down('ArrowRight');
            await page.waitForFunction(() => steward.dir.x === 1);
            await advance(page, 75);
            const r = await page.evaluate(() => [steward.mode, steward.floor, steward.x > ladderX(0) + 10]);
            expect(r).toEqual(['floor', 2, true]);
        });

        test('holding up while walking takes the next ladder', async ({ page }) => {
            await page.evaluate(() => { placeSteward(STACK_LEFT[0] + LOAD_W - 10, 2); });
            await hold(page, 'ArrowRight');
            await page.keyboard.down('ArrowUp');
            await page.waitForFunction(() => steward.dir.y === -1);
            await advance(page, 45);
            expect(await page.evaluate(() => [steward.mode, steward.ladder && steward.ladder.col])).toEqual(['ladder', 6]);
        });

        test('a side key halfway up a ladder carries on to the nearest floor', async ({ page }) => {
            const r = await page.evaluate(() => {
                placeSteward(ladderX(0), 2);
                steward.dir.y = -1;
                for (let i = 0; i < 40; i++) step(1 / 60);
                steward.dir.y = 0; steward.dir.x = 1;
                for (let i = 0; i < 60; i++) step(1 / 60);
                return [steward.mode, steward.floor, steward.x > ladderX(0) + 10];
            });
            expect(r).toEqual(['floor', 1, true]);
        });
    });

    // -----------------------------------------------------------------------
    // The gift basket
    // -----------------------------------------------------------------------
    test.describe('gift basket', () => {
        test.beforeEach(async ({ page }) => { await startQuiet(page); });

        test('one appears after every fourth load, clear of the stacks', async ({ page }) => {
            const g = await page.evaluate(() => {
                for (let i = 0; i < 4; i++) countStored();
                return { ...gift, stack: stackOfX(gift.x), far: Math.hypot(gift.x - steward.x, FLOOR_Y[gift.floor] - steward.y) };
            });
            expect(g.stack).toBe(-1);
            expect(g.far).toBeGreaterThan(60);
        });

        test('taking it gives points and a handful of chaff', async ({ page }) => {
            const r = await page.evaluate(() => {
                for (let i = 0; i < 4; i++) countStored();
                const c = chaff, s = score;
                placeSteward(gift.x, gift.floor);
                step(1 / 60);
                return [chaff - c, score - s, gift];
            });
            expect(r).toEqual([1, 300, null]);
        });

        test('it does not wait for ever', async ({ page }) => {
            await page.evaluate(() => { for (let i = 0; i < 4; i++) countStored(); });
            await advance(page, 60 * 13);
            expect(await page.evaluate(() => gift)).toBeNull();
        });
    });

    // -----------------------------------------------------------------------
    // Keyboard bugs
    // -----------------------------------------------------------------------
    test.describe('keyboard', () => {
        test.beforeEach(async ({ page }) => { await startQuiet(page); });

        test('holding Space tosses one handful, not the whole pouch', async ({ page }) => {
            await page.keyboard.down('Space');
            for (let i = 0; i < 4; i++) await page.keyboard.down('Space'); // auto-repeat
            await page.waitForTimeout(50);
            expect(await page.evaluate(() => chaff)).toBe(4);
        });

        test('letting go of Shift first does not leave a key stuck', async ({ page }) => {
            await page.keyboard.down('Shift');
            await page.keyboard.down('D');
            await page.waitForFunction(() => steward.dir.x === 1);
            await page.keyboard.up('Shift');
            await page.keyboard.up('d');
            await page.waitForTimeout(50);
            expect(await page.evaluate(() => steward.dir.x)).toBe(0);
        });

        test('browser shortcuts are left alone', async ({ page }) => {
            const r = await page.evaluate(() => ['s', 'd', 'p'].map((key) => {
                const e = new KeyboardEvent('keydown', { key, ctrlKey: true, cancelable: true, bubbles: true });
                document.body.dispatchEvent(e);
                return [e.defaultPrevented, state, steward.dir.x, steward.dir.y];
            }));
            expect(r).toEqual(Array(3).fill([false, 'running', 0, 0]));
        });

        test('leaving the window pauses and lets go of the keys', async ({ page }) => {
            await hold(page, 'ArrowRight');
            await page.evaluate(() => window.dispatchEvent(new Event('blur')));
            expect(await page.evaluate(() => [state, steward.dir.x])).toEqual(['paused', 0]);
        });

        test('a pause during the pause after a spill comes back to it', async ({ page }) => {
            const r = await page.evaluate(() => {
                spawnPest('mouse', steward.x, steward.floor);
                step(1 / 60);
                const a = state; togglePause();
                const b = state; togglePause();
                return [a, b, state];
            });
            expect(r).toEqual(['dying', 'paused', 'dying']);
        });

        test('Space resumes from pause without tossing chaff', async ({ page }) => {
            await page.evaluate(() => togglePause());
            await page.keyboard.press('Space');
            await page.waitForFunction(() => state === 'running');
            expect(await page.evaluate(() => chaff)).toBe(5);
        });

        test('a mashed key does not skip the result', async ({ page }) => {
            await page.evaluate(() => { lives = 1; spawnPest('mouse', steward.x, steward.floor); });
            await advance(page, 200);
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => state)).toBe('over');
        });

        test('the best score survives closing the page in the middle of a run', async ({ page }) => {
            await page.evaluate(() => { score = 6500; });
            await page.reload();
            await expect(page.locator('#best')).toHaveText('6500');
        });
    });

    // -----------------------------------------------------------------------
    // Size
    // -----------------------------------------------------------------------
    for (const [w, h] of [[1920, 1080], [1280, 720], [1024, 768], [800, 500], [390, 700], [320, 568]]) {
        test(`fits a ${w}x${h} window without scrolling`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            await page.waitForTimeout(150);
            const r = await page.evaluate(() => {
                const c = canvas.getBoundingClientRect();
                const d = document.documentElement;
                return { sw: d.scrollWidth, sh: d.scrollHeight, w: c.width, h: c.height, ov: overlay.scrollHeight - overlay.clientHeight };
            });
            expect(r.sw).toBeLessThanOrEqual(w);
            expect(r.sh).toBeLessThanOrEqual(h);
            expect(r.ov).toBeLessThanOrEqual(0);
            expect(Math.max(r.w / w, r.h / h)).toBeGreaterThan(0.7);
            expect(r.w / r.h).toBeCloseTo(560 / 460, 1);
        });
    }
});
