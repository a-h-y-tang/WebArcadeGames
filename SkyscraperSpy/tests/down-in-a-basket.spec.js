const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const REPO_ROOT = path.resolve(__dirname, '../..');

// Advance the simulation deterministically: `frames` calls to step(dt).
const advance = (page, frames, dt = 1 / 60) =>
    page.evaluate(([f, d]) => {
        for (let i = 0; i < f; i++) step(d);
    }, [frames, dt]);

// Nearly every spec is about one rule at a time, so the guards and the spawner
// are taken out of the way; the guard specs spawn exactly the guards they care
// about. Switching `autoStep` off stops the requestAnimationFrame loop from
// advancing the simulation behind the spec's back, leaving time entirely under
// test control. `spawnTimer` is pushed out of reach rather than disabled with a
// flag, so nothing in the game is aware it is being tested.
const startQuiet = (page) =>
    page.evaluate(() => {
        startGame();
        guards.length = 0;
        throws.length = 0;
        spawnTimer = 1e9;
        autoStep = false;
    });

// Chromium can acknowledge a synthetic key event before the page listener has
// run, so key presses are confirmed against the game's key state before the
// simulation is advanced.
const hold = async (page, key, flag) => {
    await page.keyboard.down(key);
    await page.waitForFunction((f) => keys[f], flag);
};

// Put the player on a floor at an exact x, standing, off any basket.
const place = (page, floor, x) =>
    page.evaluate(([f, px]) => {
        player.floor = f;
        player.y = floorY(f);
        player.x = px;
        player.crouching = false;
        player.riding = -1;
    }, [floor, x]);

// The rules the game has always had. cities.spec.js covers the twelve cities,
// the kinds of guard, high scores, saves and window sizes.
test.describe('Down in a Basket', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto(GAME_URL);
    });

    // -----------------------------------------------------------------------
    // Initial / idle state
    // -----------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is Down in a Basket', async ({ page }) => {
            await expect(page).toHaveTitle('Down in a Basket');
        });

        test('start overlay is visible', async ({ page }) => {
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('overlay prompts the player to start', async ({ page }) => {
            await expect(page.locator('#overlay-help')).toContainText(/space/i);
            await expect(page.locator('#btn-start')).toHaveText('Start Game');
        });

        test('the tower is sixteen floors of 60px', async ({ page }) => {
            expect(await page.evaluate(() => [FLOORS, FLOOR_H, TOWER_H])).toEqual([16, 60, 960]);
        });

        test('floorY places floor 0 at the top and floor 15 at the bottom', async ({ page }) => {
            const ys = await page.evaluate(() => [floorY(0), floorY(1), floorY(FLOORS - 1)]);
            expect(ys).toEqual([50, 110, 950]);
        });

        test('state is idle before starting', async ({ page }) => {
            expect(await page.evaluate(() => state)).toBe('idle');
        });

        test('HUD shows the starting score, level and lives', async ({ page }) => {
            await expect(page.locator('#score')).toHaveText('0');
            await expect(page.locator('#level')).toHaveText('1/12');
            await expect(page.locator('#lives')).toHaveText('3');
        });

        test('best score loads from localStorage', async ({ page }) => {
            await page.evaluate(() => window.localStorage.setItem('skyscraperspy-best', '7400'));
            await page.reload();
            await expect(page.locator('#best')).toHaveText('7400');
        });

        test('no guards and no throws before starting', async ({ page }) => {
            expect(await page.evaluate(() => [guards.length, throws.length])).toEqual([0, 0]);
        });

        test('step() does nothing while idle', async ({ page }) => {
            await page.evaluate(() => {
                keys.right = true;
            });
            const before = await page.evaluate(() => player.x);
            await advance(page, 60);
            expect(await page.evaluate(() => player.x)).toBe(before);
        });
    });

    // -----------------------------------------------------------------------
    // Tower layout
    // -----------------------------------------------------------------------
    test.describe('tower layout', () => {
        test('three shafts cover overlapping bands of floors', async ({ page }) => {
            expect(await page.evaluate(() => shafts.map((s) => [s.x, s.top, s.bottom]))).toEqual([
                [150, 0, 7],
                [360, 4, 11],
                [570, 8, 15],
            ]);
        });

        test('no shaft overlaps a door slot', async ({ page }) => {
            const clashes = await page.evaluate(() => {
                const out = [];
                for (const s of shafts) {
                    for (const slot of DOOR_SLOTS) {
                        if (s.x < slot + DOOR_W && slot < s.x + SHAFT_W) out.push([s.x, slot]);
                    }
                }
                return out;
            });
            expect(clashes).toEqual([]);
        });

        test('every door slot fits inside the tower', async ({ page }) => {
            expect(await page.evaluate(() => DOOR_SLOTS.every((x) => x >= 0 && x + DOOR_W <= TOWER_W))).toBe(true);
        });

        test('every level is sixteen rows of four door slots', async ({ page }) => {
            expect(
                await page.evaluate(() =>
                    CITIES.every((l) => l.doors.length === FLOORS && l.doors.every((r) => r.length === DOOR_SLOTS.length)),
                ),
            ).toBe(true);
        });

        test('the top and the foot of the wall carry no doors', async ({ page }) => {
            expect(
                await page.evaluate(() =>
                    CITIES.every((l) => /^\.+$/.test(l.doors[0]) && /^\.+$/.test(l.doors[FLOORS - 1])),
                ),
            ).toBe(true);
        });

        test('each level has at least three scrolls, rising with difficulty', async ({ page }) => {
            const counts = await page.evaluate(() =>
                CITIES.map((l) => l.doors.join('').split('').filter((c) => c === 'R').length),
            );
            expect(counts[0]).toBeGreaterThanOrEqual(3);
            for (let i = 1; i < counts.length; i++) expect(counts[i]).toBeGreaterThanOrEqual(counts[i - 1]);
        });

        test('doors are built from the level layout', async ({ page }) => {
            await startQuiet(page);
            const built = await page.evaluate(() =>
                doors.map((d) => [d.floor, d.x, d.kind]).sort((a, b) => a[0] - b[0] || a[1] - b[1]),
            );
            const expected = await page.evaluate(() => {
                const out = [];
                CITIES[0].doors.forEach((row, f) => {
                    row.split('').forEach((c, i) => {
                        if (c === 'R') out.push([f, DOOR_SLOTS[i], 'scroll']);
                        if (c === 'B') out.push([f, DOOR_SLOTS[i], 'guard']);
                    });
                });
                return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
            });
            expect(built).toEqual(expected);
        });

        test('scrollsLeft starts as the number of scroll rooms', async ({ page }) => {
            await startQuiet(page);
            expect(await page.evaluate(() => scrollsLeft)).toBe(
                await page.evaluate(() => doors.filter((d) => d.kind === 'scroll').length),
            );
        });
    });

    // -----------------------------------------------------------------------
    // Starting a game
    // -----------------------------------------------------------------------
    test.describe('starting', () => {
        test('Space starts the game and hides the overlay', async ({ page }) => {
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => state)).toBe('playing');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('the start button starts the game', async ({ page }) => {
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => state)).toBe('playing');
        });

        test('the player drops in on the top at the right hand side', async ({ page }) => {
            await startQuiet(page);
            const p = await page.evaluate(() => [player.floor, player.y, player.x > TOWER_W / 2]);
            expect(p).toEqual([0, 50, true]);
        });

        test('each basket starts inside its own shaft range', async ({ page }) => {
            await startQuiet(page);
            expect(
                await page.evaluate(() => baskets.every((c, i) => c.y >= floorY(shafts[i].top) && c.y <= floorY(shafts[i].bottom))),
            ).toBe(true);
        });

        test('the first basket is level with the top so the player can board at once', async ({ page }) => {
            await startQuiet(page);
            expect(await page.evaluate(() => baskets[0].y)).toBe(50);
        });

        test('P pauses and unpauses', async ({ page }) => {
            await startQuiet(page);
            await page.keyboard.press('p');
            expect(await page.evaluate(() => state)).toBe('paused');
            await page.keyboard.press('p');
            expect(await page.evaluate(() => state)).toBe('playing');
        });

        test('step() does nothing while paused', async ({ page }) => {
            await startQuiet(page);
            await page.evaluate(() => {
                pauseGame();
                keys.right = true;
            });
            const before = await page.evaluate(() => player.x);
            await advance(page, 60);
            expect(await page.evaluate(() => player.x)).toBe(before);
        });
    });

    // -----------------------------------------------------------------------
    // Walking
    // -----------------------------------------------------------------------
    test.describe('walking', () => {
        test('right moves the player right and sets the facing', async ({ page }) => {
            await startQuiet(page);
            await place(page, 3, 300);
            await page.evaluate(() => {
                keys.right = true;
            });
            await advance(page, 30);
            const after = await page.evaluate(() => [player.x, player.facing]);
            expect(after[0]).toBeGreaterThan(300);
            expect(after[1]).toBe(1);
        });

        test('left moves the player left and sets the facing', async ({ page }) => {
            await startQuiet(page);
            await place(page, 3, 300);
            await page.evaluate(() => {
                keys.left = true;
            });
            await advance(page, 30);
            const after = await page.evaluate(() => [player.x, player.facing]);
            expect(after[0]).toBeLessThan(300);
            expect(after[1]).toBe(-1);
        });

        test('walking speed matches WALK_SPEED', async ({ page }) => {
            await startQuiet(page);
            await place(page, 3, 300);
            await page.evaluate(() => {
                keys.right = true;
            });
            await advance(page, 60);
            const moved = (await page.evaluate(() => player.x)) - 300;
            expect(moved).toBeCloseTo(await page.evaluate(() => WALK_SPEED), 0);
        });

        test('the player cannot walk out of the left wall', async ({ page }) => {
            await startQuiet(page);
            await place(page, 3, 40);
            await page.evaluate(() => {
                keys.left = true;
            });
            await advance(page, 120);
            expect(await page.evaluate(() => player.x - PLAYER_W / 2)).toBeGreaterThanOrEqual(0);
        });

        test('the player cannot walk out of the right wall', async ({ page }) => {
            await startQuiet(page);
            await place(page, 3, 700);
            await page.evaluate(() => {
                keys.right = true;
            });
            await advance(page, 120);
            expect(await page.evaluate(() => player.x + PLAYER_W / 2)).toBeLessThanOrEqual(
                await page.evaluate(() => TOWER_W),
            );
        });

        test('the arrow keys and WASD both drive the player', async ({ page }) => {
            await startQuiet(page);
            await place(page, 3, 300);
            await hold(page, 'd', 'right');
            await advance(page, 30);
            expect(await page.evaluate(() => player.x)).toBeGreaterThan(300);
        });

        test('the player stays on the same floor while walking', async ({ page }) => {
            await startQuiet(page);
            await place(page, 5, 300);
            await page.evaluate(() => {
                keys.right = true;
            });
            await advance(page, 60);
            expect(await page.evaluate(() => [player.floor, player.y])).toEqual([5, 350]);
        });
    });

    // -----------------------------------------------------------------------
    // Crouching
    // -----------------------------------------------------------------------
    test.describe('crouching', () => {
        test('down crouches the player on a floor away from any shaft', async ({ page }) => {
            await startQuiet(page);
            await place(page, 3, 300);
            await page.evaluate(() => {
                keys.down = true;
            });
            await advance(page, 2);
            expect(await page.evaluate(() => player.crouching)).toBe(true);
        });

        test('a crouching player is shorter', async ({ page }) => {
            await startQuiet(page);
            await place(page, 3, 300);
            await page.evaluate(() => {
                keys.down = true;
            });
            await advance(page, 2);
            expect(await page.evaluate(() => playerHeight())).toBe(await page.evaluate(() => CROUCH_H));
        });

        test('a crouching player cannot walk', async ({ page }) => {
            await startQuiet(page);
            await place(page, 3, 300);
            await page.evaluate(() => {
                keys.down = true;
                keys.right = true;
            });
            await advance(page, 60);
            expect(await page.evaluate(() => player.x)).toBe(300);
        });

        test('releasing down stands the player back up', async ({ page }) => {
            await startQuiet(page);
            await place(page, 3, 300);
            await page.evaluate(() => {
                keys.down = true;
            });
            await advance(page, 2);
            await page.evaluate(() => {
                keys.down = false;
            });
            await advance(page, 2);
            expect(await page.evaluate(() => player.crouching)).toBe(false);
        });

        test('down inside a reachable shaft works the basket instead of crouching', async ({ page }) => {
            await startQuiet(page);
            await place(page, 0, 176);
            await page.evaluate(() => {
                keys.down = true;
            });
            await advance(page, 2);
            expect(await page.evaluate(() => player.crouching)).toBe(false);
        });

        test('down inside a shaft that does not reach this floor still crouches', async ({ page }) => {
            await startQuiet(page);
            await place(page, 13, 176); // shaft A stops at floor 7
            await page.evaluate(() => {
                keys.down = true;
            });
            await advance(page, 2);
            expect(await page.evaluate(() => player.crouching)).toBe(true);
        });
    });

    // -----------------------------------------------------------------------
    // Baskets
    // -----------------------------------------------------------------------
    test.describe('baskets', () => {
        test('holding down in a shaft with a level basket boards it', async ({ page }) => {
            await startQuiet(page);
            await place(page, 0, 176);
            await page.evaluate(() => {
                keys.down = true;
            });
            await advance(page, 2);
            expect(await page.evaluate(() => player.riding)).toBe(0);
        });

        test('a boarded basket carries the player down', async ({ page }) => {
            await startQuiet(page);
            await place(page, 0, 176);
            await page.evaluate(() => {
                keys.down = true;
            });
            await advance(page, 60);
            const after = await page.evaluate(() => [player.y, baskets[0].y, player.riding]);
            expect(after[0]).toBeGreaterThan(50);
            expect(after[0]).toBe(after[1]);
            expect(after[2]).toBe(0);
        });

        test('the basket descends at BASKET_SPEED', async ({ page }) => {
            await startQuiet(page);
            await place(page, 0, 176);
            await page.evaluate(() => {
                keys.down = true;
            });
            await advance(page, 60);
            expect((await page.evaluate(() => baskets[0].y)) - 50).toBeCloseTo(
                await page.evaluate(() => BASKET_SPEED),
                0,
            );
        });

        test('a basket cannot be driven past the bottom of its shaft', async ({ page }) => {
            await startQuiet(page);
            await place(page, 0, 176);
            await page.evaluate(() => {
                keys.down = true;
            });
            await advance(page, 600);
            expect(await page.evaluate(() => baskets[0].y)).toBe(await page.evaluate(() => floorY(shafts[0].bottom)));
        });

        test('a basket cannot be driven past the top of its shaft', async ({ page }) => {
            await startQuiet(page);
            await place(page, 0, 176);
            await page.evaluate(() => {
                keys.up = true;
            });
            await advance(page, 120);
            expect(await page.evaluate(() => baskets[0].y)).toBe(await page.evaluate(() => floorY(shafts[0].top)));
        });

        test('a distant basket is summoned towards the player', async ({ page }) => {
            await startQuiet(page);
            await place(page, 4, 386); // shaft B, basket parked far below
            const before = await page.evaluate(() => baskets[1].y);
            await page.evaluate(() => {
                keys.up = true;
            });
            await advance(page, 30);
            const after = await page.evaluate(() => baskets[1].y);
            expect(after).toBeLessThan(before);
            expect(await page.evaluate(() => player.riding)).toBe(-1);
        });

        test('a summoned basket is called towards the player whichever key is held', async ({ page }) => {
            await startQuiet(page);
            await place(page, 4, 386);
            const before = await page.evaluate(() => baskets[1].y);
            await page.evaluate(() => {
                keys.down = true;
            });
            await advance(page, 30);
            expect(await page.evaluate(() => baskets[1].y)).toBeLessThan(before);
        });

        test('a summoned basket stops level with the player instead of covering them', async ({ page }) => {
            await startQuiet(page);
            await place(page, 4, 386);
            await page.evaluate(() => {
                keys.up = true;
            });
            await advance(page, 600);
            const after = await page.evaluate(() => [baskets[1].y, floorY(4), lives]);
            expect(after[0]).toBe(after[1]);
            expect(after[2]).toBe(3);
        });

        test('the player boards the basket the moment it arrives', async ({ page }) => {
            await startQuiet(page);
            await place(page, 4, 386);
            await page.evaluate(() => {
                keys.up = true;
            });
            await advance(page, 600);
            expect(await page.evaluate(() => player.riding)).toBe(1);
        });

        test('a basket outside the shaft x span cannot be summoned', async ({ page }) => {
            await startQuiet(page);
            await place(page, 4, 300); // between shafts
            const before = await page.evaluate(() => baskets.map((c) => c.y));
            await page.evaluate(() => {
                keys.up = true;
            });
            await advance(page, 60);
            expect(await page.evaluate(() => baskets.map((c) => c.y))).toEqual(before);
        });

        test('a shaft that does not reach the floor cannot be called', async ({ page }) => {
            await startQuiet(page);
            await place(page, 13, 176); // shaft A ends at floor 7
            const before = await page.evaluate(() => baskets[0].y);
            await page.evaluate(() => {
                keys.up = true;
            });
            await advance(page, 60);
            expect(await page.evaluate(() => baskets[0].y)).toBe(before);
        });

        test('pressing left steps the player off a basket level with a floor', async ({ page }) => {
            await startQuiet(page);
            await page.evaluate(() => {
                player.riding = 0;
                baskets[0].y = floorY(5);
                player.y = floorY(5);
                player.x = 176;
                keys.left = true;
            });
            await advance(page, 4);
            const after = await page.evaluate(() => [player.riding, player.floor, player.y]);
            expect(after).toEqual([-1, 5, 350]);
        });

        test('stepping out between floors levels the basket with the nearest one first', async ({ page }) => {
            await startQuiet(page);
            await page.evaluate(() => {
                player.riding = 0;
                baskets[0].y = floorY(5) - 25;
                player.y = baskets[0].y;
                player.x = 176;
                keys.right = true;
            });
            await advance(page, 10);
            expect(await page.evaluate(() => [player.riding, player.x])).toEqual([0, 176]);
            expect(await page.evaluate(() => baskets[0].y)).toBeGreaterThan(await page.evaluate(() => floorY(5) - 25));
            await advance(page, 20);
            expect(await page.evaluate(() => [player.riding, player.y - floorY(5), player.x > 176])).toEqual([-1, 0, true]);
        });

        test('the player can ride all the way from the top to the foot of the wall by transferring', async ({ page }) => {
            await startQuiet(page);
            const reached = await page.evaluate(() => {
                // Drive A down to 7, walk to shaft B, ride to 11, walk to C, ride to 15.
                const ride = (shaft, targetFloor) => {
                    player.x = shafts[shaft].x + SHAFT_W / 2;
                    // Call the basket to this floor, then drive it to the target.
                    for (let i = 0; i < 3000 && player.riding !== shaft; i++) {
                        keys.up = baskets[shaft].y > player.y;
                        keys.down = baskets[shaft].y < player.y;
                        if (!keys.up && !keys.down) keys.down = true;
                        step(1 / 60);
                    }
                    const want = floorY(targetFloor);
                    for (let i = 0; i < 3000; i++) {
                        keys.up = baskets[shaft].y > want;
                        keys.down = baskets[shaft].y < want;
                        if (!keys.up && !keys.down) break;
                        step(1 / 60);
                    }
                    keys.up = keys.down = false;
                    keys.right = true;
                    step(1 / 60);
                    keys.right = false;
                };
                ride(0, 7);
                ride(1, 11);
                ride(2, 15);
                return player.floor;
            });
            expect(reached).toBe(15);
        });

        test('the camera follows the player down the tower', async ({ page }) => {
            await startQuiet(page);
            await place(page, 0, 300);
            await advance(page, 1);
            const top = await page.evaluate(() => camY);
            await place(page, 15, 300);
            await advance(page, 1);
            const bottom = await page.evaluate(() => camY);
            expect(top).toBe(0);
            expect(bottom).toBe(await page.evaluate(() => TOWER_H - viewH));
        });
    });

    // -----------------------------------------------------------------------
    // Scrolls and the exit
    // -----------------------------------------------------------------------
    test.describe('scrolls', () => {
        test('walking onto a scroll room takes the scroll and scores', async ({ page }) => {
            await startQuiet(page);
            const before = await page.evaluate(() => scrollsLeft);
            await page.evaluate(() => {
                const d = doors.find((x) => x.kind === 'scroll');
                player.floor = d.floor;
                player.y = floorY(d.floor);
                player.x = d.x + DOOR_W / 2;
                player.riding = -1;
            });
            await advance(page, 2);
            expect(await page.evaluate(() => scrollsLeft)).toBe(before - 1);
            expect(await page.evaluate(() => score)).toBe(await page.evaluate(() => SCROLL_POINTS));
        });

        test('a taken door is marked open and cannot be taken twice', async ({ page }) => {
            await startQuiet(page);
            await page.evaluate(() => {
                const d = doors.find((x) => x.kind === 'scroll');
                player.floor = d.floor;
                player.y = floorY(d.floor);
                player.x = d.x + DOOR_W / 2;
                player.riding = -1;
            });
            await advance(page, 2);
            const once = await page.evaluate(() => [scrollsLeft, score]);
            await advance(page, 60);
            expect(await page.evaluate(() => [scrollsLeft, score])).toEqual(once);
            expect(await page.evaluate(() => doors.find((x) => x.kind === 'scroll').open)).toBe(true);
        });

        test('a guardroom is not a scroll', async ({ page }) => {
            await startQuiet(page);
            const before = await page.evaluate(() => [scrollsLeft, score]);
            await page.evaluate(() => {
                const d = doors.find((x) => x.kind === 'guard');
                player.floor = d.floor;
                player.y = floorY(d.floor);
                player.x = d.x + DOOR_W / 2;
                player.riding = -1;
            });
            await advance(page, 2);
            expect(await page.evaluate(() => [scrollsLeft, score])).toEqual(before);
        });

        test('walking past a door without overlapping it takes nothing', async ({ page }) => {
            await startQuiet(page);
            const before = await page.evaluate(() => scrollsLeft);
            await page.evaluate(() => {
                const d = doors.find((x) => x.kind === 'scroll');
                player.floor = d.floor;
                player.y = floorY(d.floor);
                player.x = d.x + DOOR_W + 40;
                player.riding = -1;
            });
            await advance(page, 2);
            expect(await page.evaluate(() => scrollsLeft)).toBe(before);
        });

        test('the HUD counts the scrolls still to find', async ({ page }) => {
            await startQuiet(page);
            await page.evaluate(() => {
                const d = doors.find((x) => x.kind === 'scroll');
                player.floor = d.floor;
                player.y = floorY(d.floor);
                player.x = d.x + DOOR_W / 2;
                player.riding = -1;
            });
            await advance(page, 2);
            await expect(page.locator('#scrolls')).toHaveText(String(await page.evaluate(() => scrollsLeft)));
        });
    });

    test.describe('the exit', () => {
        test('the foot of the wall exit does nothing while scrolls remain', async ({ page }) => {
            await startQuiet(page);
            await place(page, 15, 20);
            await advance(page, 10);
            expect(await page.evaluate(() => [state, level])).toEqual(['playing', 1]);
        });

        test('reaching the exit with every scroll clears the city, and the next one follows', async ({ page }) => {
            await startQuiet(page);
            await page.evaluate(() => {
                scrollsLeft = 0;
            });
            await place(page, 15, 20);
            await advance(page, 10);
            expect(await page.evaluate(() => [state, level])).toEqual(['cleared', 1]);
            await page.evaluate(() => nextCity());
            const after = await page.evaluate(() => [state, level, player.floor, scrollsLeft > 0, guards.length]);
            expect(after).toEqual(['playing', 2, 0, true, 0]);
        });

        test('clearing a city scores the gate and the night left over', async ({ page }) => {
            await startQuiet(page);
            await page.evaluate(() => {
                scrollsLeft = 0;
                score = 0;
                nightLeft = 60.5;
            });
            await place(page, 15, 20);
            await advance(page, 1);
            expect(await page.evaluate(() => score - GATE_POINTS - 60 * NIGHT_POINTS)).toBe(0);
        });

        test('escaping the last level wins the game', async ({ page }) => {
            await startQuiet(page);
            await page.evaluate(() => {
                level = CITIES.length;
                scrollsLeft = 0;
            });
            await place(page, 15, 20);
            await advance(page, 10);
            expect(await page.evaluate(() => [state, won])).toEqual(['over', true]);
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText('Rome');
        });

        test('the exit only counts on the left hand side of the foot of the wall', async ({ page }) => {
            await startQuiet(page);
            await page.evaluate(() => {
                scrollsLeft = 0;
            });
            await place(page, 15, 400);
            await advance(page, 10);
            expect(await page.evaluate(() => [state, level])).toEqual(['playing', 1]);
        });
    });

    // -----------------------------------------------------------------------
    // Throwing
    // -----------------------------------------------------------------------
    test.describe('throwing', () => {
        test('firing adds a sack travelling the way the player faces', async ({ page }) => {
            await startQuiet(page);
            await place(page, 3, 300);
            await page.evaluate(() => {
                player.facing = 1;
                throwSack();
            });
            const b = await page.evaluate(() => throws.map((x) => [x.from, Math.sign(x.vx)]));
            expect(b).toEqual([['player', 1]]);
        });

        test('facing left fires left', async ({ page }) => {
            await startQuiet(page);
            await place(page, 3, 300);
            await page.evaluate(() => {
                player.facing = -1;
                throwSack();
            });
            expect(await page.evaluate(() => Math.sign(throws[0].vx))).toBe(-1);
        });

        test('a standing shot leaves at chest height', async ({ page }) => {
            await startQuiet(page);
            await place(page, 3, 300);
            await page.evaluate(() => throwSack());
            expect(await page.evaluate(() => floorY(3) - throws[0].y)).toBe(await page.evaluate(() => SHOT_H));
        });

        test('a crouching shot leaves low', async ({ page }) => {
            await startQuiet(page);
            await place(page, 3, 300);
            await page.evaluate(() => {
                player.crouching = true;
                throwSack();
            });
            expect(await page.evaluate(() => floorY(3) - throws[0].y)).toBe(await page.evaluate(() => CROUCH_SHOT_H));
        });

        test('the sack arm has a cooldown', async ({ page }) => {
            await startQuiet(page);
            await place(page, 3, 300);
            await page.evaluate(() => {
                throwSack();
                throwSack();
                throwSack();
            });
            expect(await page.evaluate(() => throws.length)).toBe(1);
        });

        test('the sack arm fires again once the cooldown elapses', async ({ page }) => {
            await startQuiet(page);
            await place(page, 3, 300);
            await page.evaluate(() => throwSack());
            await advance(page, 30);
            await page.evaluate(() => {
                throws.length = 0;
                throwSack();
            });
            expect(await page.evaluate(() => throws.length)).toBe(1);
        });

        test('Space fires while playing', async ({ page }) => {
            await startQuiet(page);
            await place(page, 3, 300);
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => throws.length)).toBe(1);
        });

        test('Z fires while playing', async ({ page }) => {
            await startQuiet(page);
            await place(page, 3, 300);
            await page.keyboard.press('z');
            expect(await page.evaluate(() => throws.length)).toBe(1);
        });

        test('throws travel at THROW_SPEED', async ({ page }) => {
            await startQuiet(page);
            await place(page, 3, 300);
            await page.evaluate(() => {
                player.facing = 1;
                throwSack();
            });
            const x0 = await page.evaluate(() => throws[0].x);
            await advance(page, 30);
            expect((await page.evaluate(() => throws[0].x)) - x0).toBeCloseTo(
                (await page.evaluate(() => THROW_SPEED)) / 2,
                0,
            );
        });

        test('throws are retired at the walls', async ({ page }) => {
            await startQuiet(page);
            await place(page, 3, 300);
            await page.evaluate(() => {
                player.facing = 1;
                throwSack();
            });
            await advance(page, 120);
            expect(await page.evaluate(() => throws.length)).toBe(0);
        });
    });

    // -----------------------------------------------------------------------
    // Guards
    // -----------------------------------------------------------------------
    test.describe('guards', () => {
        test('spawnGuard places a guard on a floor', async ({ page }) => {
            await startQuiet(page);
            const e = await page.evaluate(() => {
                const a = spawnGuard(6, 400, -1);
                return [a.floor, a.x, a.y, a.kind, guards.length];
            });
            expect(e).toEqual([6, 400, 410, 'watch', 1]);
        });

        test('a guard walks towards the player on its own floor', async ({ page }) => {
            await startQuiet(page);
            await place(page, 6, 200);
            await page.evaluate(() => spawnGuard(6, 500, 1));
            await advance(page, 30);
            expect(await page.evaluate(() => guards[0].x)).toBeLessThan(500);
        });

        test('a guard faces the player it is walking towards', async ({ page }) => {
            await startQuiet(page);
            await place(page, 6, 200);
            await page.evaluate(() => spawnGuard(6, 500, 1));
            await advance(page, 10);
            expect(await page.evaluate(() => guards[0].facing)).toBe(-1);
        });

        test('a guard stays on its own floor when the player is elsewhere', async ({ page }) => {
            await startQuiet(page);
            await place(page, 2, 200);
            await page.evaluate(() => spawnGuard(9, 500, 1));
            await advance(page, 120);
            expect(await page.evaluate(() => [guards[0].floor, guards[0].y])).toEqual([9, 590]);
        });

        test('a guard in range on the same floor opens fire', async ({ page }) => {
            await startQuiet(page);
            await place(page, 6, 300);
            // Watch for the shot as it is fired rather than after the fact: a
            // throw that reaches the player ends the run, and one that misses
            // has left the tower again long before the last frame.
            const fired = await page.evaluate(() => {
                spawnGuard(6, 420, -1).speed = 0;
                let seen = false;
                for (let i = 0; i < 180; i++) {
                    step(1 / 60);
                    if (throws.some((b) => b.from === 'guard')) seen = true;
                    throws.length = 0;
                }
                return seen;
            });
            expect(fired).toBe(true);
        });

        test('a guard on another floor never fires', async ({ page }) => {
            await startQuiet(page);
            await place(page, 2, 300);
            await page.evaluate(() => {
                spawnGuard(9, 320, -1).speed = 0;
            });
            await advance(page, 300);
            expect(await page.evaluate(() => throws.length)).toBe(0);
        });

        test('a guard out of range holds its fire', async ({ page }) => {
            await startQuiet(page);
            await place(page, 6, 20);
            await page.evaluate(() => {
                const a = spawnGuard(6, 700, -1);
                a.speed = 0;
            });
            await advance(page, 180);
            expect(await page.evaluate(() => throws.length)).toBe(0);
        });

        test('a sack kills a guard and scores', async ({ page }) => {
            await startQuiet(page);
            await place(page, 6, 300);
            await page.evaluate(() => {
                score = 0;
                const a = spawnGuard(6, 420, -1);
                a.speed = 0;
                player.facing = 1;
                throwSack();
            });
            await advance(page, 30);
            expect(await page.evaluate(() => guards.length)).toBe(0);
            expect(await page.evaluate(() => score)).toBe(await page.evaluate(() => GUARD_POINTS));
        });

        test('the throw is spent on the guard it kills', async ({ page }) => {
            await startQuiet(page);
            await place(page, 6, 300);
            await page.evaluate(() => {
                const a = spawnGuard(6, 420, -1);
                a.speed = 0;
                player.facing = 1;
                throwSack();
            });
            await advance(page, 30);
            expect(await page.evaluate(() => throws.length)).toBe(0);
        });

        test('a sack passes guards on other floors', async ({ page }) => {
            await startQuiet(page);
            await place(page, 6, 300);
            await page.evaluate(() => {
                const a = spawnGuard(7, 420, -1);
                a.speed = 0;
                player.facing = 1;
                throwSack();
            });
            await advance(page, 20);
            expect(await page.evaluate(() => guards.length)).toBe(1);
        });

        test('a crouching player can still throw at a guard', async ({ page }) => {
            await startQuiet(page);
            await place(page, 6, 300);
            await page.evaluate(() => {
                const a = spawnGuard(6, 420, -1);
                a.speed = 0;
                player.crouching = true;
                player.facing = 1;
                throwSack();
            });
            await advance(page, 30);
            expect(await page.evaluate(() => guards.length)).toBe(0);
        });

        test('the spawner brings guards out of guardrooms over time', async ({ page }) => {
            await startQuiet(page);
            await place(page, 6, 300);
            await page.evaluate(() => {
                spawnTimer = 0;
                for (let i = 0; i < 300; i++) {
                    step(1 / 60);
                    throws.length = 0; // the spawner is under test here, not the gunfight
                }
            });
            const spawned = await page.evaluate(() =>
                guards.map((e) => doors.some((d) => d.kind === 'guard' && d.floor === e.floor)),
            );
            expect(spawned.length).toBeGreaterThan(0);
            expect(spawned.every(Boolean)).toBe(true);
        });

        test('the spawner never drops a guard into the player\'s lap', async ({ page }) => {
            await startQuiet(page);
            // Floor 6 of the first tower has a guardroom at slot 1; stand on
            // its threshold and nothing may be born on top of us.
            await page.evaluate(() => {
                const d = doors.find((x) => x.kind === 'guard' && x.floor === 6);
                player.floor = 6;
                player.y = floorY(6);
                player.x = d.x + DOOR_W / 2;
                player.riding = -1;
                spawnTimer = 0;
                for (let i = 0; i < 600; i++) {
                    step(1 / 60);
                    throws.length = 0;
                }
            });
            const tooClose = await page.evaluate(() =>
                guards.filter((e) => e.y === player.y && Math.abs(e.x - player.x) < SPAWN_CLEARANCE).length,
            );
            expect(await page.evaluate(() => guards.length)).toBeGreaterThan(0);
            expect(tooClose).toBe(0);
            expect(await page.evaluate(() => lives)).toBe(3);
        });

        test('the spawner respects the level guard cap', async ({ page }) => {
            await startQuiet(page);
            await place(page, 6, 300);
            await page.evaluate(() => {
                spawnTimer = 0;
                for (let i = 0; i < 1200; i++) {
                    step(1 / 60);
                    throws.length = 0;
                }
            });
            expect(await page.evaluate(() => guards.length)).toBeLessThanOrEqual(
                await page.evaluate(() => CITIES[0].guards),
            );
        });
    });

    // -----------------------------------------------------------------------
    // Getting hit
    // -----------------------------------------------------------------------
    test.describe('getting hit', () => {
        test('a guard's net costs the player a try', async ({ page }) => {
            await startQuiet(page);
            await place(page, 6, 300);
            await page.evaluate(() => {
                throws.push({ x: 320, y: floorY(6) - SHOT_H, vx: -THROW_SPEED, from: 'guard' });
            });
            await advance(page, 10);
            expect(await page.evaluate(() => lives)).toBe(2);
        });

        test('a hit puts the player back on the top with the floor cleared', async ({ page }) => {
            await startQuiet(page);
            await place(page, 6, 300);
            await page.evaluate(() => {
                spawnGuard(6, 500, -1);
                throws.push({ x: 320, y: floorY(6) - SHOT_H, vx: -THROW_SPEED, from: 'guard' });
            });
            await advance(page, 10);
            const after = await page.evaluate(() => [player.floor, guards.length, throws.length]);
            expect(after).toEqual([0, 0, 0]);
        });

        test('scrolls already found are kept when caught', async ({ page }) => {
            await startQuiet(page);
            await page.evaluate(() => {
                scrollsLeft = 1;
                player.floor = 6;
                player.y = floorY(6);
                player.x = 300;
                player.riding = -1;
                throws.push({ x: 320, y: floorY(6) - SHOT_H, vx: -THROW_SPEED, from: 'guard' });
            });
            await advance(page, 10);
            expect(await page.evaluate(() => scrollsLeft)).toBe(1);
        });

        test('crouching ducks under a guard's net', async ({ page }) => {
            await startQuiet(page);
            await place(page, 6, 300);
            await page.evaluate(() => {
                player.crouching = true;
                keys.down = true;
                throws.push({ x: 360, y: floorY(6) - SHOT_H, vx: -THROW_SPEED, from: 'guard' });
            });
            await advance(page, 30);
            expect(await page.evaluate(() => lives)).toBe(3);
        });

        test('a guard's net on another floor misses', async ({ page }) => {
            await startQuiet(page);
            await place(page, 6, 300);
            await page.evaluate(() => {
                throws.push({ x: 360, y: floorY(7) - SHOT_H, vx: -THROW_SPEED, from: 'guard' });
            });
            await advance(page, 30);
            expect(await page.evaluate(() => lives)).toBe(3);
        });

        test('the player cannot be shot by their own throw', async ({ page }) => {
            await startQuiet(page);
            await place(page, 6, 300);
            await page.evaluate(() => {
                throws.push({ x: 300, y: floorY(6) - SHOT_H, vx: 0, from: 'player' });
            });
            await advance(page, 10);
            expect(await page.evaluate(() => lives)).toBe(3);
        });

        test('touching a guard costs a try', async ({ page }) => {
            await startQuiet(page);
            await place(page, 6, 300);
            await page.evaluate(() => spawnGuard(6, 305, -1));
            await advance(page, 4);
            expect(await page.evaluate(() => lives)).toBe(2);
        });

        test('the last life ends the game', async ({ page }) => {
            await startQuiet(page);
            await page.evaluate(() => {
                lives = 1;
                player.floor = 6;
                player.y = floorY(6);
                player.x = 300;
                player.riding = -1;
                throws.push({ x: 320, y: floorY(6) - SHOT_H, vx: -THROW_SPEED, from: 'guard' });
            });
            await advance(page, 10);
            expect(await page.evaluate(() => [state, lives, won])).toEqual(['over', 0, false]);
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('the HUD tracks the remaining lives', async ({ page }) => {
            await startQuiet(page);
            await place(page, 6, 300);
            await page.evaluate(() => {
                throws.push({ x: 320, y: floorY(6) - SHOT_H, vx: -THROW_SPEED, from: 'guard' });
            });
            await advance(page, 10);
            await expect(page.locator('#lives')).toHaveText('2');
        });

        test('a riding player between floors is above the gunfire', async ({ page }) => {
            await startQuiet(page);
            await page.evaluate(() => {
                player.riding = 0;
                baskets[0].y = floorY(6) - 30;
                player.y = baskets[0].y;
                player.x = 176;
                throws.push({ x: 400, y: floorY(6) - SHOT_H, vx: -THROW_SPEED, from: 'guard' });
            });
            await advance(page, 60);
            expect(await page.evaluate(() => lives)).toBe(3);
        });
    });

    // -----------------------------------------------------------------------
    // Covering guards with a car
    // -----------------------------------------------------------------------
    test.describe('covering', () => {
        test('a basket driven down onto a guard covers it', async ({ page }) => {
            await startQuiet(page);
            await page.evaluate(() => {
                score = 0;
                const a = spawnGuard(1, shafts[0].x + SHAFT_W / 2, -1);
                a.speed = 0;
                player.floor = 0;
                player.y = floorY(0);
                player.x = shafts[0].x + SHAFT_W / 2;
                player.riding = -1;
                keys.down = true;
            });
            await advance(page, 120);
            expect(await page.evaluate(() => guards.length)).toBe(0);
            expect(await page.evaluate(() => score)).toBe(await page.evaluate(() => BASKET_POINTS));
        });

        test('a still basket covers nobody', async ({ page }) => {
            await startQuiet(page);
            await page.evaluate(() => {
                const a = spawnGuard(0, shafts[0].x + SHAFT_W / 2, -1);
                a.speed = 0;
            });
            await advance(page, 120);
            expect(await page.evaluate(() => guards.length)).toBe(1);
        });

        test('a guard clear of the shaft is not covered', async ({ page }) => {
            await startQuiet(page);
            await page.evaluate(() => {
                const a = spawnGuard(1, 300, -1);
                a.speed = 0;
                player.floor = 0;
                player.y = floorY(0);
                player.x = shafts[0].x + SHAFT_W / 2;
                player.riding = -1;
                keys.down = true;
            });
            await advance(page, 120);
            expect(await page.evaluate(() => guards.length)).toBe(1);
        });
    });

    // -----------------------------------------------------------------------
    // Scoring and restart
    // -----------------------------------------------------------------------
    test.describe('score keeping', () => {
        test('the HUD mirrors the score', async ({ page }) => {
            await startQuiet(page);
            await page.evaluate(() => {
                score = 1234;
                updateHud();
            });
            await expect(page.locator('#score')).toHaveText('1234');
        });

        test('a game over writes a new best score to localStorage', async ({ page }) => {
            await startQuiet(page);
            await page.evaluate(() => {
                score = 4321;
                lives = 1;
                player.floor = 6;
                player.y = floorY(6);
                player.x = 300;
                player.riding = -1;
                throws.push({ x: 320, y: floorY(6) - SHOT_H, vx: -THROW_SPEED, from: 'guard' });
            });
            await advance(page, 10);
            expect(await page.evaluate(() => window.localStorage.getItem('skyscraperspy-best'))).toBe('4321');
        });

        test('a lower score does not overwrite the best', async ({ page }) => {
            await page.evaluate(() => window.localStorage.setItem('skyscraperspy-best', '9000'));
            await page.reload();
            await startQuiet(page);
            await page.evaluate(() => {
                score = 10;
                lives = 1;
                player.floor = 6;
                player.y = floorY(6);
                player.x = 300;
                player.riding = -1;
                throws.push({ x: 320, y: floorY(6) - SHOT_H, vx: -THROW_SPEED, from: 'guard' });
            });
            await advance(page, 10);
            expect(await page.evaluate(() => window.localStorage.getItem('skyscraperspy-best'))).toBe('9000');
        });

        test('the overlay reports the final score', async ({ page }) => {
            await startQuiet(page);
            await page.evaluate(() => {
                score = 2500;
                lives = 1;
                player.floor = 6;
                player.y = floorY(6);
                player.x = 300;
                player.riding = -1;
                throws.push({ x: 320, y: floorY(6) - SHOT_H, vx: -THROW_SPEED, from: 'guard' });
            });
            await advance(page, 10);
            await expect(page.locator('#overlay-score')).toContainText('2500');
        });

        test('Space after a game over starts a fresh run', async ({ page }) => {
            await startQuiet(page);
            await page.evaluate(() => {
                score = 2500;
                lives = 1;
                player.floor = 6;
                player.y = floorY(6);
                player.x = 300;
                player.riding = -1;
                throws.push({ x: 320, y: floorY(6) - SHOT_H, vx: -THROW_SPEED, from: 'guard' });
            });
            await advance(page, 10);
            await page.keyboard.press('Space'); // left over from play: too soon to count
            expect(await page.evaluate(() => state)).toBe('over');
            await page.waitForTimeout(600);
            await page.locator('#btn-start').focus();
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => [state, score, lives, level])).toEqual(['playing', 0, 3, 1]);
        });
    });

    // -----------------------------------------------------------------------
    // Game browser integration
    // -----------------------------------------------------------------------
    test.describe('game browser integration', () => {
        const games = () =>
            JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'game-browser/src/assets/games.json'), 'utf8'));

        test('games.json lists Down in a Basket', () => {
            const entry = games().find((g) => g.id === 'skyscraper-spy');
            expect(entry).toBeTruthy();
            expect(entry.name).toBe('Down in a Basket');
            expect(entry.dir).toBe('SkyscraperSpy');
            expect(entry.path).toBe('games/SkyscraperSpy/index.html');
            expect(entry.thumbnail).toBe('games/SkyscraperSpy/screenshot.png');
            expect(entry.description.length).toBeGreaterThan(10);
        });

        test('the game is filed under a category the browser already knows', () => {
            const all = games();
            const entry = all.find((g) => g.id === 'skyscraper-spy');
            const known = new Set(all.filter((g) => g.id !== 'skyscraper-spy').map((g) => g.category));
            expect(known.has(entry.category)).toBe(true);
        });

        test('the thumbnail the browser points at exists', () => {
            expect(fs.existsSync(path.join(REPO_ROOT, 'SkyscraperSpy/screenshot.png'))).toBe(true);
        });

        test('the root README lists the game', () => {
            const readme = fs.readFileSync(path.join(REPO_ROOT, 'README.md'), 'utf8');
            expect(readme).toMatch(
                /\|\s*Down in a Basket\s*\|\s*\[SkyscraperSpy\/\]\(SkyscraperSpy\/\)\s*\|\s*(Complete|In Progress)\s*\|/,
            );
        });

        test('the game ships its own README and DESIGN docs', () => {
            expect(fs.existsSync(path.join(REPO_ROOT, 'SkyscraperSpy/README.md'))).toBe(true);
            expect(fs.existsSync(path.join(REPO_ROOT, 'SkyscraperSpy/DESIGN.md'))).toBe(true);
        });
    });

    // -----------------------------------------------------------------------
    // Rendering
    // -----------------------------------------------------------------------
    test.describe('rendering', () => {
        test('the canvas is painted', async ({ page }) => {
            await startQuiet(page);
            await page.evaluate(() => draw());
            const painted = await page.evaluate(() => {
                const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
                for (let i = 3; i < data.length; i += 4) if (data[i] !== 0) return true;
                return false;
            });
            expect(painted).toBe(true);
        });

        test('draw() is safe before the game starts', async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await page.evaluate(() => draw());
            expect(errors).toEqual([]);
        });

        test('the running game throws no errors over a long stretch', async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await page.evaluate(() => {
                startGame();
                autoStep = false;
            });
            await page.evaluate(() => {
                for (let i = 0; i < 3000; i++) {
                    keys.right = i % 240 < 120;
                    keys.left = !keys.right;
                    keys.down = i % 97 < 40;
                    if (i % 31 === 0) throwSack();
                    step(1 / 60);
                    draw();
                }
            });
            expect(errors).toEqual([]);
        });
    });
});
