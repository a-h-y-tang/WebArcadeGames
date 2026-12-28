const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

/**
 * Drives with the road kept clear, so the car cannot be hit, until `done()`
 * says to stop or the budget runs out. Returns the source of a page-side
 * function; the tests paste it into their own page.evaluate bodies.
 */
const DRIVE = `
function drive(done, budget = 6000) {
    for (let i = 0; i < budget; i++) {
        enemies.length = 0;
        step(50);
        if (state !== 'running' || done()) return true;
    }
    return false;
}`;

/** Runs `body` in the page with drive() in scope. */
function run(page, body) {
    return page.evaluate(`(() => { ${DRIVE}; return (${body})(); })()`);
}

test.describe('Turbo Racer', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto(GAME_URL);
    });

    // -----------------------------------------------------------------------
    // Initial state
    // -----------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is Turbo Racer', async ({ page }) => {
            await expect(page).toHaveTitle('Turbo Racer');
        });

        test('the world grid is 400×600 units', async ({ page }) => {
            expect(await page.evaluate(() => [WIDTH, HEIGHT])).toEqual([400, 600]);
        });

        test('start overlay is visible', async ({ page }) => {
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('overlay prompts to start', async ({ page }) => {
            await expect(page.locator('#overlay-sub')).toContainText('Press');
        });

        test('score starts at 0', async ({ page }) => {
            await expect(page.locator('#score')).toHaveText('0');
        });

        test('best score starts at 0 when localStorage is empty', async ({ page }) => {
            await expect(page.locator('#best')).toHaveText('0');
        });

        test('three lives are shown', async ({ page }) => {
            await expect(page.locator('#lives')).toHaveText('3');
            expect(await page.evaluate(() => lives)).toBe(3);
        });

        test('the first stage is shown', async ({ page }) => {
            await expect(page.locator('#stage')).toHaveText('1');
            await expect(page.locator('#stage-name')).toHaveText(
                await page.evaluate(() => STAGES[0].name)
            );
        });

        test('state is idle before starting', async ({ page }) => {
            expect(await page.evaluate(() => state)).toBe('idle');
        });

        test('no traffic before starting', async ({ page }) => {
            expect(await page.evaluate(() => enemies.length)).toBe(0);
        });

        test('player car starts on the road', async ({ page }) => {
            const onRoad = await page.evaluate(
                () => player.x >= ROAD_LEFT && player.x + player.w <= ROAD_RIGHT
            );
            expect(onRoad).toBe(true);
        });

        test('player car sits near the bottom of the world', async ({ page }) => {
            const low = await page.evaluate(() => player.y > HEIGHT / 2);
            expect(low).toBe(true);
        });

        test('road is centred with verges on both sides', async ({ page }) => {
            const ok = await page.evaluate(
                () => ROAD_LEFT > 0 && ROAD_RIGHT < WIDTH && ROAD_RIGHT > ROAD_LEFT
            );
            expect(ok).toBe(true);
        });
    });

    // -----------------------------------------------------------------------
    // The twelve stages
    // -----------------------------------------------------------------------
    test.describe('the stage table', () => {
        test('there are twelve stages', async ({ page }) => {
            expect(await page.evaluate(() => STAGES.length)).toBe(12);
        });

        test('every stage has a distinct, non-empty name', async ({ page }) => {
            const names = await page.evaluate(() => STAGES.map((s) => s.name));
            expect(names.every((n) => typeof n === 'string' && n.trim().length > 0)).toBe(true);
            expect(new Set(names).size).toBe(12);
        });

        test('each stage is longer than the one before it', async ({ page }) => {
            const dists = await page.evaluate(() => STAGES.map((s) => s.dist));
            for (let i = 1; i < dists.length; i++) {
                expect(dists[i]).toBeGreaterThan(dists[i - 1]);
            }
        });

        test('each stage is quicker than the one before it', async ({ page }) => {
            const speeds = await page.evaluate(() => STAGES.map((s) => [s.from, s.to]));
            for (const [from, to] of speeds) expect(to).toBeGreaterThanOrEqual(from);
            for (let i = 1; i < speeds.length; i++) {
                expect(speeds[i][0]).toBeGreaterThanOrEqual(speeds[i - 1][1] - 1e-9);
            }
        });

        test('no stage exceeds the speed cap', async ({ page }) => {
            const ok = await page.evaluate(() => STAGES.every((s) => s.to <= MAX_SCROLL + 1e-9));
            expect(ok).toBe(true);
        });

        test('stage spawn intervals never go below the floor', async ({ page }) => {
            const ok = await page.evaluate(() => STAGES.every((s) => s.spawn >= SPAWN_MIN));
            expect(ok).toBe(true);
        });
    });

    // -----------------------------------------------------------------------
    // Starting the game
    // -----------------------------------------------------------------------
    test.describe('starting the game', () => {
        test('Space dismisses the overlay', async ({ page }) => {
            await page.keyboard.press('Space');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('a steering key dismisses the overlay', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('Start button dismisses the overlay', async ({ page }) => {
            await page.locator('#btn-start').click();
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('state is running after start', async ({ page }) => {
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('starting resets the score, stage and lives', async ({ page }) => {
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => [score, stage, lives])).toEqual([0, 1, 3]);
        });

        test('the first stage opens at its own speed', async ({ page }) => {
            await page.keyboard.press('Space');
            const [scrollNow, from] = await page.evaluate(() => {
                step(1);
                return [scroll, STAGES[0].from];
            });
            expect(scrollNow).toBeCloseTo(from, 3);
        });
    });

    // -----------------------------------------------------------------------
    // Steering
    // -----------------------------------------------------------------------
    test.describe('steering', () => {
        test('ArrowRight moves the car right', async ({ page }) => {
            await page.keyboard.press('Space');
            const start = await page.evaluate(() => player.x);
            const end = await page.evaluate(() => {
                keys.right = true;
                step(200);
                keys.right = false;
                return player.x;
            });
            expect(end).toBeGreaterThan(start);
        });

        test('ArrowLeft moves the car left', async ({ page }) => {
            await page.keyboard.press('Space');
            const end = await page.evaluate(() => {
                player.x = WIDTH / 2;
                const before = player.x;
                keys.left = true;
                step(200);
                keys.left = false;
                return { before, after: player.x };
            });
            expect(end.after).toBeLessThan(end.before);
        });

        test('car cannot steer off the right edge of the road', async ({ page }) => {
            await page.keyboard.press('Space');
            const x = await page.evaluate(() => {
                keys.right = true;
                for (let i = 0; i < 60; i++) { enemies.length = 0; step(100); }
                keys.right = false;
                return player.x;
            });
            const roadRight = await page.evaluate(() => ROAD_RIGHT - player.w);
            expect(x).toBeLessThanOrEqual(roadRight + 0.001);
        });

        test('car cannot steer off the left edge of the road', async ({ page }) => {
            await page.keyboard.press('Space');
            const x = await page.evaluate(() => {
                keys.left = true;
                for (let i = 0; i < 60; i++) { enemies.length = 0; step(100); }
                keys.left = false;
                return player.x;
            });
            const roadLeft = await page.evaluate(() => ROAD_LEFT);
            expect(x).toBeGreaterThanOrEqual(roadLeft - 0.001);
        });
    });

    // -----------------------------------------------------------------------
    // Drag steering (works for a mouse and, through the same events, a finger)
    // -----------------------------------------------------------------------
    test.describe('drag steering', () => {
        test('dragging to the right edge of the road steers right', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => { player.x = ROAD_LEFT; });
            const box = await page.locator('#canvas').boundingBox();
            await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.8);
            await page.mouse.down();
            await page.mouse.move(box.x + box.width * 0.9, box.y + box.height * 0.8, { steps: 4 });
            const moved = await page.evaluate(() => {
                const before = player.x;
                for (let i = 0; i < 20; i++) { enemies.length = 0; step(50); }
                return player.x > before;
            });
            await page.mouse.up();
            expect(moved).toBe(true);
        });

        test('dragging to the left edge of the road steers left', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => { player.x = ROAD_RIGHT - player.w; });
            const box = await page.locator('#canvas').boundingBox();
            await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.8);
            await page.mouse.down();
            await page.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.8, { steps: 4 });
            const moved = await page.evaluate(() => {
                const before = player.x;
                for (let i = 0; i < 20; i++) { enemies.length = 0; step(50); }
                return player.x < before;
            });
            await page.mouse.up();
            expect(moved).toBe(true);
        });

        test('the car settles on the drag target instead of jittering', async ({ page }) => {
            await page.keyboard.press('Space');
            const box = await page.locator('#canvas').boundingBox();
            await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.8);
            await page.mouse.down();
            await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.8, { steps: 3 });
            const settled = await page.evaluate(() => {
                for (let i = 0; i < 40; i++) { enemies.length = 0; step(50); }
                const a = player.x;
                for (let i = 0; i < 10; i++) { enemies.length = 0; step(50); }
                return Math.abs(player.x - a) < 0.001;
            });
            await page.mouse.up();
            expect(settled).toBe(true);
        });

        test('releasing the pointer hands control back to the keys', async ({ page }) => {
            await page.keyboard.press('Space');
            const box = await page.locator('#canvas').boundingBox();
            await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.8);
            await page.mouse.down();
            await page.mouse.up();
            expect(await page.evaluate(() => dragTargetX)).toBe(null);
        });

        test('a held pointer still steers after a knock', async ({ page }) => {
            await page.keyboard.press('Space');
            const box = await page.locator('#canvas').boundingBox();
            await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.8);
            await page.mouse.down();
            // Take a knock while the pointer is still held down.
            await page.evaluate(() => {
                enemies.length = 0;
                enemies.push({ x: player.x, y: player.y, w: CAR_W, h: CAR_H, speed: 0, lane: 0 });
                step(16);
            });
            expect(await page.evaluate(() => lives)).toBe(2);
            await page.mouse.move(box.x + box.width * 0.9, box.y + box.height * 0.8, { steps: 4 });
            const moved = await page.evaluate(() => {
                const before = player.x;
                for (let i = 0; i < 20; i++) { enemies.length = 0; step(50); }
                return player.x > before;
            });
            await page.mouse.up();
            expect(moved).toBe(true);
        });

        test('the car stays on the road when dragged past the verge', async ({ page }) => {
            await page.keyboard.press('Space');
            const box = await page.locator('#canvas').boundingBox();
            await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.8);
            await page.mouse.down();
            await page.mouse.move(box.x + 1, box.y + box.height * 0.8, { steps: 3 });
            const onRoad = await page.evaluate(() => {
                for (let i = 0; i < 40; i++) { enemies.length = 0; step(50); }
                return player.x >= ROAD_LEFT - 0.001 && player.x + player.w <= ROAD_RIGHT + 0.001;
            });
            await page.mouse.up();
            expect(onRoad).toBe(true);
        });
    });

    // -----------------------------------------------------------------------
    // Traffic & scrolling
    // -----------------------------------------------------------------------
    test.describe('traffic', () => {
        test('traffic appears once the game is running', async ({ page }) => {
            await page.keyboard.press('Space');
            const count = await page.evaluate(() => {
                for (let i = 0; i < 40; i++) step(100);
                return enemies.length;
            });
            expect(count).toBeGreaterThan(0);
        });

        test('every spawned car sits inside a lane on the road', async ({ page }) => {
            await page.keyboard.press('Space');
            const ok = await page.evaluate(() => {
                for (let i = 0; i < 60; i++) step(100);
                return enemies.every(
                    (e) => e.x >= ROAD_LEFT - 0.001 && e.x + e.w <= ROAD_RIGHT + 0.001
                );
            });
            expect(ok).toBe(true);
        });

        test('traffic moves downward over time', async ({ page }) => {
            await page.keyboard.press('Space');
            const moved = await page.evaluate(() => {
                enemies.length = 0;
                enemies.push({ x: ROAD_LEFT, y: -CAR_H, w: CAR_W, h: CAR_H, speed: 0.1, lane: 0 });
                const e = enemies[0];
                const before = e.y;
                step(100);
                return e.y > before;
            });
            expect(moved).toBe(true);
        });

        test('cars that pass the bottom are removed', async ({ page }) => {
            await page.keyboard.press('Space');
            const gone = await page.evaluate(() => {
                enemies.length = 0;
                enemies.push({ x: ROAD_LEFT, y: HEIGHT + 200, w: CAR_W, h: CAR_H, speed: 0, lane: 0 });
                step(16);
                return enemies.length === 0;
            });
            expect(gone).toBe(true);
        });
    });

    // -----------------------------------------------------------------------
    // Scoring & difficulty
    // -----------------------------------------------------------------------
    test.describe('scoring', () => {
        test('score increases while driving', async ({ page }) => {
            await page.keyboard.press('Space');
            const grew = await page.evaluate(() => {
                const before = score;
                for (let i = 0; i < 40; i++) { enemies.length = 0; step(100); }
                return score > before;
            });
            expect(grew).toBe(true);
        });

        test('the HUD score reflects the game score', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                for (let i = 0; i < 30; i++) { enemies.length = 0; step(100); }
            });
            const hud = await page.locator('#score').textContent();
            const s = await page.evaluate(() => score);
            expect(Number(hud)).toBe(s);
        });

        test('scroll speed ramps up across a stage', async ({ page }) => {
            await page.keyboard.press('Space');
            const faster = await run(page, `() => {
                step(1);
                const slow = scroll;
                drive(() => stageDistance > STAGES[0].dist * 0.8);
                return scroll > slow;
            }`);
            expect(faster).toBe(true);
        });

        test('scroll speed is capped at MAX_SCROLL', async ({ page }) => {
            await page.keyboard.press('Space');
            const capped = await run(page, `() => {
                let ok = true;
                drive(() => { ok = ok && scroll <= MAX_SCROLL + 1e-9; return false; });
                return ok;
            }`);
            expect(capped).toBe(true);
        });
    });

    // -----------------------------------------------------------------------
    // Stage progression
    // -----------------------------------------------------------------------
    test.describe('stage progression', () => {
        test('covering a stage advances to the next one', async ({ page }) => {
            await page.keyboard.press('Space');
            const reached = await run(page, `() => drive(() => stage >= 2) && stage`);
            expect(reached).toBe(2);
        });

        test('the HUD names the new stage', async ({ page }) => {
            await page.keyboard.press('Space');
            await run(page, `() => drive(() => stage >= 2)`);
            await expect(page.locator('#stage')).toHaveText('2');
            await expect(page.locator('#stage-name')).toHaveText(
                await page.evaluate(() => STAGES[1].name)
            );
        });

        test('clearing a stage awards its bonus', async ({ page }) => {
            await page.keyboard.press('Space');
            const jumped = await page.evaluate(() => {
                enemies.length = 0;
                stageDistance = STAGES[0].dist - 1;
                const before = score;
                step(50);
                return score - before >= STAGE_BONUS;
            });
            expect(jumped).toBe(true);
        });

        test('a new stage starts with a clear road', async ({ page }) => {
            await page.keyboard.press('Space');
            const cleared = await page.evaluate(() => {
                stageDistance = STAGES[0].dist - 1;
                enemies.length = 0;
                enemies.push({ x: ROAD_LEFT, y: 10, w: CAR_W, h: CAR_H, speed: 0, lane: 0 });
                step(50);
                return enemies.length === 0;
            });
            expect(cleared).toBe(true);
        });

        test('a new stage restarts the stage distance', async ({ page }) => {
            await page.keyboard.press('Space');
            const small = await page.evaluate(() => {
                enemies.length = 0;
                stageDistance = STAGES[0].dist - 1;
                step(50);
                return stageDistance < STAGES[1].dist;
            });
            expect(small).toBe(true);
        });

        test('the stage banner announces the new stretch', async ({ page }) => {
            await page.keyboard.press('Space');
            const shown = await page.evaluate(() => {
                enemies.length = 0;
                stageDistance = STAGES[0].dist - 1;
                step(50);
                return bannerTimer > 0 && bannerText.includes(STAGES[1].name);
            });
            expect(shown).toBe(true);
        });

        test('the banner fades away again', async ({ page }) => {
            await page.keyboard.press('Space');
            const gone = await run(page, `() => {
                enemies.length = 0;
                stageDistance = STAGES[0].dist - 1;
                step(50);
                // Long enough for the banner (2 s) to clear, but not long
                // enough to cover the next stretch and raise a new one.
                for (let i = 0; i < 60; i++) { enemies.length = 0; step(50); }
                return bannerTimer === 0 && stage === 2;
            }`);
            expect(gone).toBe(true);
        });

        test('the stage never runs past the end of the table', async ({ page }) => {
            await page.keyboard.press('Space');
            const ok = await run(page, `() => {
                let max = 0;
                drive(() => { max = Math.max(max, stage); return false; }, 60000);
                return max <= STAGES.length;
            }`);
            expect(ok).toBe(true);
        });

        test('clearing the twelfth stage wins the drive', async ({ page }) => {
            await page.keyboard.press('Space');
            const s = await page.evaluate(() => {
                enemies.length = 0;
                stage = STAGES.length;
                stageDistance = STAGES[STAGES.length - 1].dist - 1;
                step(50);
                return state;
            });
            expect(s).toBe('won');
        });

        test('winning shows a finish overlay', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                enemies.length = 0;
                stage = STAGES.length;
                stageDistance = STAGES[STAGES.length - 1].dist - 1;
                step(50);
            });
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText(/complete/i);
        });

        test('the whole twelve-stage drive can be finished', async ({ page }) => {
            await page.keyboard.press('Space');
            const won = await run(page, `() => {
                drive(() => state === 'won', 200000);
                return state;
            }`);
            expect(won).toBe('won');
        });

        test('a won game does not keep driving', async ({ page }) => {
            await page.keyboard.press('Space');
            const same = await page.evaluate(() => {
                enemies.length = 0;
                stage = STAGES.length;
                stageDistance = STAGES[STAGES.length - 1].dist - 1;
                step(50);
                const d = distance;
                step(1000);
                return distance === d;
            });
            expect(same).toBe(true);
        });
    });

    // -----------------------------------------------------------------------
    // Lives & collisions
    // -----------------------------------------------------------------------
    test.describe('lives and collisions', () => {
        const hit = () => {
            enemies.length = 0;
            enemies.push({ x: player.x, y: player.y, w: CAR_W, h: CAR_H, speed: 0, lane: 0 });
            step(16);
        };

        test('hitting a car costs a life but keeps the drive going', async ({ page }) => {
            await page.keyboard.press('Space');
            const after = await page.evaluate(`(() => { const hit = ${hit}; hit();
                return { lives, state }; })()`);
            expect(after).toEqual({ lives: 2, state: 'running' });
        });

        test('the HUD counts the lives down', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(`(${hit})()`);
            await expect(page.locator('#lives')).toHaveText('2');
        });

        test('a hit clears the road around the car', async ({ page }) => {
            await page.keyboard.press('Space');
            const near = await page.evaluate(`(() => { const hit = ${hit}; hit();
                return enemies.filter((e) => Math.abs(e.y - player.y) < CLEAR_RADIUS).length; })()`);
            expect(near).toBe(0);
        });

        test('a hit makes the car briefly untouchable', async ({ page }) => {
            await page.keyboard.press('Space');
            const inv = await page.evaluate(`(() => { const hit = ${hit}; hit();
                return invuln; })()`);
            expect(inv).toBeGreaterThan(0);
        });

        test('an untouchable car cannot lose a second life', async ({ page }) => {
            await page.keyboard.press('Space');
            const after = await page.evaluate(`(() => { const hit = ${hit}; hit();
                hit(); return lives; })()`);
            expect(after).toBe(2);
        });

        test('the car is touchable again once the shield expires', async ({ page }) => {
            await page.keyboard.press('Space');
            const after = await page.evaluate(`(() => { const hit = ${hit}; hit();
                enemies.length = 0;
                for (let i = 0; i < 100; i++) { enemies.length = 0; step(50); }
                hit();
                return lives; })()`);
            expect(after).toBe(1);
        });

        test('losing the last life ends the run', async ({ page }) => {
            await page.keyboard.press('Space');
            const end = await page.evaluate(`(() => { const hit = ${hit};
                const clear = () => { for (let i = 0; i < 100; i++) { enemies.length = 0; step(50); } };
                hit(); clear(); hit(); clear(); hit();
                return { lives, state }; })()`);
            expect(end).toEqual({ lives: 0, state: 'gameover' });
        });

        test('a car in a different lane does not cost a life', async ({ page }) => {
            await page.keyboard.press('Space');
            const out = await page.evaluate(() => {
                player.x = ROAD_LEFT;
                enemies.length = 0;
                enemies.push({
                    x: ROAD_RIGHT - CAR_W, y: player.y, w: CAR_W, h: CAR_H, speed: 0, lane: 0,
                });
                step(16);
                return { lives, state };
            });
            expect(out).toEqual({ lives: 3, state: 'running' });
        });

        test('a car that only clips the rounded corner is forgiven', async ({ page }) => {
            await page.keyboard.press('Space');
            const out = await page.evaluate(() => {
                enemies.length = 0;
                enemies.push({
                    x: player.x + CAR_W - HIT_INSET, y: player.y + CAR_H - HIT_INSET,
                    w: CAR_W, h: CAR_H, speed: 0, lane: 0,
                });
                step(1);
                return lives;
            });
            expect(out).toBe(3);
        });

        test('game over shows the overlay again', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => { lives = 1; });
            await page.evaluate(`(${hit})()`);
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('game over records a best score', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(`(() => { const hit = ${hit};
                for (let i = 0; i < 30; i++) { enemies.length = 0; step(100); }
                lives = 1; hit(); })()`);
            expect(await page.evaluate(() => best)).toBeGreaterThan(0);
        });

        test('the game does not advance after game over', async ({ page }) => {
            await page.keyboard.press('Space');
            const same = await page.evaluate(`(() => { const hit = ${hit};
                lives = 1; hit();
                const s = score;
                step(1000);
                return score === s; })()`);
            expect(same).toBe(true);
        });
    });

    // -----------------------------------------------------------------------
    // Pause & restart
    // -----------------------------------------------------------------------
    test.describe('pause & restart', () => {
        test('P pauses the game', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.keyboard.press('KeyP');
            expect(await page.evaluate(() => state)).toBe('paused');
        });

        test('P again resumes the game', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.keyboard.press('KeyP');
            await page.keyboard.press('KeyP');
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('the Pause button pauses and resumes', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.locator('#btn-pause').click();
            expect(await page.evaluate(() => state)).toBe('paused');
            await page.locator('#btn-pause').click();
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('a paused game does not advance', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.keyboard.press('KeyP');
            const same = await page.evaluate(() => {
                enemies.length = 0;
                const s = score;
                step(1000);
                return score === s;
            });
            expect(same).toBe(true);
        });

        test('R restarts a run in progress', async ({ page }) => {
            await page.keyboard.press('Space');
            await run(page, `() => drive(() => stage >= 2)`);
            await page.keyboard.press('KeyR');
            expect(await page.evaluate(() => [state, stage, lives])).toEqual(['running', 1, 3]);
        });

        test('the Restart button starts a fresh drive', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => { lives = 1; stage = 4; });
            await page.locator('#btn-restart').click();
            expect(await page.evaluate(() => [state, stage, lives])).toEqual(['running', 1, 3]);
        });

        test('restarting after game over resets the score', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                for (let i = 0; i < 30; i++) { enemies.length = 0; step(100); }
                lives = 1;
                enemies.length = 0;
                enemies.push({ x: player.x, y: player.y, w: CAR_W, h: CAR_H, speed: 0, lane: 0 });
                step(16);
            });
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => [score, state])).toEqual([0, 'running']);
        });

        test('Space starts a fresh drive after a win', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                enemies.length = 0;
                stage = STAGES.length;
                stageDistance = STAGES[STAGES.length - 1].dist - 1;
                step(50);
            });
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => [state, stage])).toEqual(['running', 1]);
        });
    });

    // -----------------------------------------------------------------------
    // Fitting the screen
    // -----------------------------------------------------------------------
    test.describe('fitting the screen', () => {
        const sizes = [
            { width: 1280, height: 800 },
            { width: 1024, height: 640 },
            { width: 800, height: 600 },
            { width: 420, height: 740 },
            { width: 360, height: 640 },
            { width: 740, height: 420 },
        ];

        for (const size of sizes) {
            test(`the whole game fits a ${size.width}×${size.height} window`, async ({ page }) => {
                await page.setViewportSize(size);
                await page.evaluate(() => fitRoad());
                const m = await page.evaluate(() => {
                    const r = document.getElementById('canvas').getBoundingClientRect();
                    return {
                        left: r.left, right: r.right, top: r.top, bottom: r.bottom,
                        scrollWidth: document.documentElement.scrollWidth,
                        scrollHeight: document.documentElement.scrollHeight,
                        w: window.innerWidth, h: window.innerHeight,
                    };
                });
                expect(m.left).toBeGreaterThanOrEqual(-1);
                expect(m.right).toBeLessThanOrEqual(m.w + 1);
                expect(m.scrollWidth).toBeLessThanOrEqual(m.w + 1);
                expect(m.scrollHeight).toBeLessThanOrEqual(m.h + 1);
            });
        }

        test('the road keeps its 2:3 shape at every size', async ({ page }) => {
            for (const size of sizes) {
                await page.setViewportSize(size);
                await page.evaluate(() => fitRoad());
                const ratio = await page.evaluate(() => {
                    const c = document.getElementById('canvas');
                    return (c.height / c.width) / (HEIGHT / WIDTH);
                });
                expect(ratio).toBeGreaterThan(0.98);
                expect(ratio).toBeLessThan(1.02);
            }
        });

        test('a short, wide window puts the HUD beside the road', async ({ page }) => {
            await page.setViewportSize({ width: 740, height: 420 });
            await page.evaluate(() => fitRoad());
            const m = await page.evaluate(() => {
                const c = document.getElementById('canvas').getBoundingClientRect();
                const hud = document.getElementById('hud').getBoundingClientRect();
                return { canvasLeft: c.left, canvasW: c.width, hudRight: hud.right };
            });
            expect(m.hudRight).toBeLessThanOrEqual(m.canvasLeft + 1);
            expect(m.canvasW).toBeGreaterThan(220);
        });

        test('a tall window keeps the HUD above the road', async ({ page }) => {
            await page.setViewportSize({ width: 420, height: 740 });
            await page.evaluate(() => fitRoad());
            const m = await page.evaluate(() => {
                const c = document.getElementById('canvas').getBoundingClientRect();
                const hud = document.getElementById('hud').getBoundingClientRect();
                return { canvasTop: c.top, hudBottom: hud.bottom };
            });
            expect(m.hudBottom).toBeLessThanOrEqual(m.canvasTop + 1);
        });

        test('the canvas backing store matches its drawn size', async ({ page }) => {
            await page.setViewportSize({ width: 500, height: 900 });
            await page.evaluate(() => fitRoad());
            const m = await page.evaluate(() => {
                const c = document.getElementById('canvas');
                return { attr: c.width, css: Math.round(c.getBoundingClientRect().width) };
            });
            expect(Math.abs(m.attr - m.css)).toBeLessThanOrEqual(1);
        });

        test('the view scale maps the world onto the canvas', async ({ page }) => {
            await page.setViewportSize({ width: 500, height: 900 });
            await page.evaluate(() => fitRoad());
            const m = await page.evaluate(() => ({
                scale: viewScale,
                expected: document.getElementById('canvas').width / WIDTH,
            }));
            expect(m.scale).toBeCloseTo(m.expected, 5);
        });

        test('the road never shrinks past its minimum', async ({ page }) => {
            await page.setViewportSize({ width: 200, height: 260 });
            await page.evaluate(() => fitRoad());
            const w = await page.evaluate(() => document.getElementById('canvas').width);
            expect(w).toBeGreaterThanOrEqual(await page.evaluate(() => MIN_VIEW_W));
        });

        test('the road does not grow past its maximum on a big screen', async ({ page }) => {
            await page.setViewportSize({ width: 1900, height: 1400 });
            await page.evaluate(() => fitRoad());
            const w = await page.evaluate(() => document.getElementById('canvas').width);
            expect(w).toBeLessThanOrEqual(await page.evaluate(() => MAX_VIEW_W));
        });

        test('resizing does not disturb the drive', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                for (let i = 0; i < 20; i++) { enemies.length = 0; step(100); }
            });
            const before = await page.evaluate(() => [player.x, score, state]);
            await page.setViewportSize({ width: 420, height: 740 });
            await page.evaluate(() => fitRoad());
            expect(await page.evaluate(() => [player.x, score, state])).toEqual(before);
        });

        test('drag steering still lines up after a resize', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.setViewportSize({ width: 420, height: 740 });
            await page.evaluate(() => fitRoad());
            await page.evaluate(() => { player.x = ROAD_LEFT; });
            const box = await page.locator('#canvas').boundingBox();
            await page.mouse.move(box.x + box.width * 0.85, box.y + box.height * 0.8);
            await page.mouse.down();
            const target = await page.evaluate(() => dragTargetX);
            await page.mouse.up();
            expect(target).toBeGreaterThan(200);
            expect(target).toBeLessThanOrEqual(400);
        });
    });
});
