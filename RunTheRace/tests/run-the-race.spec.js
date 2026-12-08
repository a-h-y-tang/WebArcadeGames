const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

// Advance the simulation deterministically: `frames` calls to step(dt).
const advance = (page, frames, dt = 1 / 60) =>
    page.evaluate(([f, d]) => {
        for (let i = 0; i < f; i++) step(d);
    }, [frames, dt]);

// Every handled keydown bumps `inputCount`, so a press can be confirmed as
// *processed* even when the game correctly refuses to act on it. Without this
// the "refused press" specs would race the browser's event dispatch.
const press = async (page, key) => {
    const before = await page.evaluate(() => inputCount);
    await page.keyboard.press(key);
    await page.waitForFunction((n) => inputCount > n, before);
};

// Start a race and skip the countdown, so a spec can get straight to running.
const startRace = (page) =>
    page.evaluate(() => {
        startGame();
        countdown = 0;
        step(1 / 60);
    });

// Put the runner in a known place on the track at a known speed.
const place = (page, metres, mps, str = null) =>
    page.evaluate(([d, s, st]) => {
        dist = d;
        speed = s;
        if (st !== null) strength = st;
        settleMarkers();
        updateHud();
    }, [metres, mps, str]);

// Holds a speed for `frames` frames, so what strength does at that speed can
// be read without the drag changing the speed underneath the test.
const runAt = (page, mps, frames) =>
    page.evaluate(([v, f]) => {
        for (let i = 0; i < f; i++) {
            speed = v;
            step(1 / 60);
        }
    }, [mps, frames]);

const snap = (page) =>
    page.evaluate(() => ({
        state, dist, speed, strength, spent, airborne, stumble, raceTime,
    }));

test.describe('Run the Race', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto(GAME_URL);
        await page.evaluate(() => {
            localStorage.clear();
            // The render loop would otherwise advance the simulation between a
            // test's own step() calls, which no deterministic spec can allow.
            autoStep = false;
        });
    });

    // -----------------------------------------------------------------------
    // Initial / idle state
    // -----------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is Run the Race', async ({ page }) => {
            await expect(page).toHaveTitle('Run the Race');
        });

        test('start overlay is visible and prompts the player', async ({ page }) => {
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-sub')).toContainText(/space|start/i);
        });

        test('canvas is 720x420', async ({ page }) => {
            await expect(page.locator('#canvas')).toHaveAttribute('width', '720');
            await expect(page.locator('#canvas')).toHaveAttribute('height', '420');
        });

        test('state is idle before starting', async ({ page }) => {
            expect(await page.evaluate(() => state)).toBe('idle');
        });

        test('HUD starts at nought metres, full strength and no best time', async ({ page }) => {
            await expect(page.locator('#distance')).toHaveText('0');
            await expect(page.locator('#speed')).toHaveText('0.0');
            await expect(page.locator('#strength')).toHaveText('100');
            await expect(page.locator('#time')).toHaveText('0.00');
            await expect(page.locator('#best')).toHaveText('—');
        });

        test('the help text names the stride, jump and pause controls', async ({ page }) => {
            const help = page.locator('.help');
            await expect(help).toContainText(/stride/i);
            await expect(help).toContainText(/jump/i);
            await expect(help).toContainText(/pause/i);
        });

        test('the title screen carries the Hebrews reference', async ({ page }) => {
            await expect(page.locator('body')).toContainText(/Hebrews 12:1/);
        });

        test('step does nothing while idle', async ({ page }) => {
            await advance(page, 120);
            expect(await snap(page)).toMatchObject({ state: 'idle', dist: 0, speed: 0 });
        });

        test('a stride key is refused while idle', async ({ page }) => {
            await press(page, 'ArrowLeft');
            expect((await snap(page)).speed).toBe(0);
        });
    });

    // -----------------------------------------------------------------------
    // The start of the race
    // -----------------------------------------------------------------------
    test.describe('the start', () => {
        test('Space starts the countdown and hides the overlay', async ({ page }) => {
            await press(page, 'Space');
            expect(await page.evaluate(() => state)).toBe('countdown');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('the Start button starts the countdown too', async ({ page }) => {
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => state)).toBe('countdown');
        });

        test('strides and jumps are refused during the countdown', async ({ page }) => {
            await press(page, 'Space');
            await press(page, 'ArrowLeft');
            await press(page, 'ArrowRight');
            await press(page, 'ArrowUp');
            const s = await snap(page);
            expect(s.speed).toBe(0);
            expect(s.airborne).toBe(false);
        });

        test('the clock does not run during the countdown', async ({ page }) => {
            await press(page, 'Space');
            await advance(page, 30);
            expect((await snap(page)).raceTime).toBe(0);
        });

        test('the gun goes after the countdown and the race runs', async ({ page }) => {
            await press(page, 'Space');
            await advance(page, 121, 1 / 60);
            expect((await snap(page)).state).toBe('running');
        });

        test('the render loop runs the race on its own', async ({ page }) => {
            await page.evaluate(() => { autoStep = true; });
            await page.locator('#btn-start').click();
            await expect.poll(() => page.evaluate(() => state), { timeout: 5000 }).toBe('running');
            await page.keyboard.press('ArrowLeft');
            await page.keyboard.press('ArrowRight');
            await expect.poll(() => page.evaluate(() => dist)).toBeGreaterThan(0);
            await expect(page.locator('#time')).not.toHaveText('0.00');
        });

        test('the clock runs once the race is running', async ({ page }) => {
            await startRace(page);
            await advance(page, 60);
            expect((await snap(page)).raceTime).toBeGreaterThan(0.9);
        });
    });

    // -----------------------------------------------------------------------
    // Striding
    // -----------------------------------------------------------------------
    test.describe('striding', () => {
        test('alternating the two stride keys builds speed', async ({ page }) => {
            await startRace(page);
            await press(page, 'ArrowLeft');
            const first = (await snap(page)).speed;
            expect(first).toBeGreaterThan(0);
            await press(page, 'ArrowRight');
            expect((await snap(page)).speed).toBeGreaterThan(first);
        });

        test('A and D stride as well as the arrow keys', async ({ page }) => {
            await startRace(page);
            await press(page, 'a');
            await press(page, 'd');
            expect((await snap(page)).speed).toBeGreaterThan(0);
        });

        test('the same side twice in a row is refused', async ({ page }) => {
            await startRace(page);
            await press(page, 'ArrowLeft');
            const first = (await snap(page)).speed;
            await press(page, 'ArrowLeft');
            expect((await snap(page)).speed).toBe(first);
        });

        test('a refused stride does not break the rhythm', async ({ page }) => {
            await startRace(page);
            await press(page, 'ArrowLeft');
            await press(page, 'ArrowLeft');
            const before = (await snap(page)).speed;
            await press(page, 'ArrowRight');
            expect((await snap(page)).speed).toBeGreaterThan(before);
        });

        test('speed bleeds away when the player stops striding', async ({ page }) => {
            await startRace(page);
            await place(page, 0, 9);
            await advance(page, 60);
            expect((await snap(page)).speed).toBeLessThan(9);
        });

        test('running moves the runner down the track', async ({ page }) => {
            await startRace(page);
            await place(page, 0, 8);
            await advance(page, 60);
            const s = await snap(page);
            expect(s.dist).toBeGreaterThan(4);
            expect(s.dist).toBeLessThan(9);
        });

        test('speed never passes the cap', async ({ page }) => {
            await startRace(page);
            for (let i = 0; i < 40; i++) await press(page, i % 2 ? 'ArrowLeft' : 'ArrowRight');
            expect((await snap(page)).speed).toBeLessThanOrEqual(await page.evaluate(() => MAX_SPEED));
        });

        test('the HUD follows the metres covered and the speed', async ({ page }) => {
            await startRace(page);
            await place(page, 125, 7.5);
            await page.evaluate(() => updateHud());
            await expect(page.locator('#distance')).toHaveText('125');
            await expect(page.locator('#speed')).toHaveText('7.5');
        });
    });

    // -----------------------------------------------------------------------
    // Strength
    // -----------------------------------------------------------------------
    test.describe('strength', () => {
        test('sprinting above the cruise speed drains strength', async ({ page }) => {
            await startRace(page);
            await runAt(page, 10, 120);
            expect((await snap(page)).strength).toBeLessThan(85);
        });

        test('the faster the pace, the dearer it is', async ({ page }) => {
            await startRace(page);
            await runAt(page, 8, 60);
            const easy = 100 - (await snap(page)).strength;
            await page.evaluate(() => { strength = 100; });
            await runAt(page, 10, 60);
            const hard = 100 - (await snap(page)).strength;
            expect(hard).toBeGreaterThan(easy * 2);
        });

        test('easing off below the cruise speed brings strength back', async ({ page }) => {
            await startRace(page);
            await place(page, 0, 3, 40);
            await advance(page, 60);
            expect((await snap(page)).strength).toBeGreaterThan(40);
        });

        test('strength never passes 100 or falls below 0', async ({ page }) => {
            await startRace(page);
            await place(page, 0, 0, 99);
            await advance(page, 300);
            expect((await snap(page)).strength).toBeLessThanOrEqual(100);
            await place(page, 0, 11, 1);
            await advance(page, 300);
            expect((await snap(page)).strength).toBeGreaterThanOrEqual(0);
        });

        test('a runner who spends every last bit of strength is spent', async ({ page }) => {
            await startRace(page);
            await place(page, 0, 11, 2);
            await advance(page, 120);
            expect((await snap(page)).spent).toBe(true);
        });

        test('a spent runner is pulled down to the jogging cap', async ({ page }) => {
            await startRace(page);
            await place(page, 0, 11, 0);
            await advance(page, 60);
            const { speed } = await snap(page);
            const cap = await page.evaluate(() => SPENT_MAX_SPEED);
            expect(speed).toBeLessThan(11);
            await advance(page, 300);
            expect((await snap(page)).speed).toBeLessThanOrEqual(cap + 0.01);
        });

        test('a spent runner recovers after easing off', async ({ page }) => {
            await page.evaluate(() => {
                startGame();
                countdown = 0;
                step(1 / 60);
                strength = 0;
                spent = true;
                speed = 0;
            });
            await advance(page, 600);
            expect((await snap(page)).spent).toBe(false);
        });

        test('the HUD shows strength as a whole number', async ({ page }) => {
            await startRace(page);
            await place(page, 0, 0, 55.4);
            await expect(page.locator('#strength')).toHaveText('55');
        });
    });

    // -----------------------------------------------------------------------
    // Hurdles
    // -----------------------------------------------------------------------
    test.describe('hurdles', () => {
        test('there are six hurdles, inside the race', async ({ page }) => {
            const marks = await page.evaluate(() => HURDLE_MARKS);
            expect(marks).toHaveLength(6);
            const len = await page.evaluate(() => RACE_LENGTH);
            for (const m of marks) {
                expect(m).toBeGreaterThan(0);
                expect(m).toBeLessThan(len);
            }
        });

        test('Space jumps while running', async ({ page }) => {
            await startRace(page);
            await press(page, 'Space');
            expect((await snap(page)).airborne).toBe(true);
        });

        test('the up arrow jumps as well', async ({ page }) => {
            await startRace(page);
            await press(page, 'ArrowUp');
            expect((await snap(page)).airborne).toBe(true);
        });

        test('a jump lands again', async ({ page }) => {
            await startRace(page);
            await press(page, 'Space');
            await advance(page, 60);
            expect((await snap(page)).airborne).toBe(false);
        });

        test('there is no double jump', async ({ page }) => {
            await startRace(page);
            await press(page, 'Space');
            const air = await page.evaluate(() => airTime);
            await advance(page, 6);
            await press(page, 'Space');
            expect(await page.evaluate(() => airTime)).toBeGreaterThan(air);
        });

        test('strides are refused in the air', async ({ page }) => {
            await startRace(page);
            await place(page, 0, 6);
            await press(page, 'Space');
            await press(page, 'ArrowLeft');
            expect((await snap(page)).speed).toBeLessThanOrEqual(6);
        });

        test('running into a hurdle on the ground is a stumble', async ({ page }) => {
            await startRace(page);
            await place(page, 55, 9);
            await advance(page, 60);
            const s = await snap(page);
            expect(s.stumble).toBeGreaterThan(0);
            expect(s.speed).toBeLessThan(9 * 0.5);
        });

        test('a stumbling runner cannot stride or jump', async ({ page }) => {
            await startRace(page);
            await place(page, 55, 9);
            await advance(page, 60);
            const hurt = (await snap(page)).speed;
            await press(page, 'ArrowLeft');
            await press(page, 'Space');
            const s = await snap(page);
            expect(s.speed).toBeLessThanOrEqual(hurt);
            expect(s.airborne).toBe(false);
        });

        test('a stumble wears off', async ({ page }) => {
            await startRace(page);
            await place(page, 55, 9);
            await advance(page, 60);
            expect((await snap(page)).stumble).toBeGreaterThan(0);
            await advance(page, 90);
            expect((await snap(page)).stumble).toBe(0);
            await press(page, 'ArrowLeft');
            expect((await snap(page)).speed).toBeGreaterThan(0);
        });

        test('a hurdle crossed in the air is cleared', async ({ page }) => {
            await startRace(page);
            await place(page, 57, 8);
            await page.evaluate(() => jump());
            await advance(page, 30);
            const s = await snap(page);
            expect(s.dist).toBeGreaterThan(60);
            expect(s.stumble).toBe(0);
            expect(s.speed).toBeGreaterThan(7);
        });

        test('each hurdle is only judged once', async ({ page }) => {
            await startRace(page);
            await place(page, 55, 9);
            await advance(page, 60);
            await advance(page, 120);
            await place(page, 65, 9);
            await advance(page, 6);
            expect((await snap(page)).stumble).toBe(0);
        });
    });

    // -----------------------------------------------------------------------
    // Water cups
    // -----------------------------------------------------------------------
    test.describe('water cups', () => {
        test('cups stand along the track, inside the race', async ({ page }) => {
            const marks = await page.evaluate(() => CUP_MARKS);
            expect(marks.length).toBeGreaterThanOrEqual(3);
            const len = await page.evaluate(() => RACE_LENGTH);
            for (const m of marks) expect(m).toBeLessThan(len);
        });

        test('running past a cup gives strength back', async ({ page }) => {
            await startRace(page);
            await place(page, 95, 9, 20);
            await advance(page, 60);
            expect((await snap(page)).strength).toBeGreaterThan(40);
        });

        test('a cup is only taken once', async ({ page }) => {
            await startRace(page);
            await place(page, 95, 9, 20);
            await advance(page, 60);
            expect((await snap(page)).strength).toBeGreaterThan(40);
            // Run the same stretch again: the cup has gone, so only the pace
            // moves strength now.
            await page.evaluate(() => { dist = 95; strength = 20; });
            await runAt(page, 9, 60);
            expect((await snap(page)).strength).toBeLessThan(40);
        });

        test('a cup cannot push strength past 100', async ({ page }) => {
            await startRace(page);
            await place(page, 95, 1, 95);
            await advance(page, 600);
            expect((await snap(page)).strength).toBeLessThanOrEqual(100);
        });
    });

    // -----------------------------------------------------------------------
    // Rivals and placing
    // -----------------------------------------------------------------------
    test.describe('rivals', () => {
        test('three rivals line up with the player', async ({ page }) => {
            await page.evaluate(() => startGame());
            expect(await page.evaluate(() => rivals.length)).toBe(3);
            expect(await page.evaluate(() => rivals.map((r) => r.dist))).toEqual([0, 0, 0]);
            await advance(page, 30);   // still on the blocks
            expect(await page.evaluate(() => rivals.map((r) => r.dist))).toEqual([0, 0, 0]);
        });

        test('rivals run down the track once the gun goes', async ({ page }) => {
            await startRace(page);
            await advance(page, 120);
            const ds = await page.evaluate(() => rivals.map((r) => r.dist));
            for (const d of ds) expect(d).toBeGreaterThan(5);
        });

        test('rivals run the same race twice over', async ({ page }) => {
            const run = async () => {
                await startRace(page);
                await advance(page, 300);
                return page.evaluate(() => rivals.map((r) => Math.round(r.dist * 1000)));
            };
            const a = await run();
            await page.reload();
            // The reload brings the page back with the render loop armed again.
            await page.evaluate(() => { autoStep = false; });
            const b = await run();
            expect(b).toEqual(a);
        });

        test('rivals stop at the finish line', async ({ page }) => {
            await startRace(page);
            await page.evaluate(() => rivals.forEach((r) => { r.dist = 399; }));
            await advance(page, 300);
            const len = await page.evaluate(() => RACE_LENGTH);
            for (const d of await page.evaluate(() => rivals.map((r) => r.dist))) {
                expect(d).toBeLessThanOrEqual(len);
            }
        });

        test('the place shown counts the rivals in front', async ({ page }) => {
            await startRace(page);
            await page.evaluate(() => {
                dist = 100;
                rivals[0].dist = 150;
                rivals[1].dist = 120;
                rivals[2].dist = 50;
                updateHud();
            });
            await expect(page.locator('#place')).toHaveText('3rd');
            await page.evaluate(() => {
                dist = 200;
                updateHud();
            });
            await expect(page.locator('#place')).toHaveText('1st');
        });
    });

    // -----------------------------------------------------------------------
    // The finish
    // -----------------------------------------------------------------------
    test.describe('the finish', () => {
        const finishAhead = (page) =>
            page.evaluate(() => {
                dist = 399.5;
                speed = 9;
                rivals.forEach((r) => { r.dist = 100; });
                step(1 / 10);
            });

        test('crossing the line ends the race', async ({ page }) => {
            await startRace(page);
            await finishAhead(page);
            expect((await snap(page)).state).toBe('over');
        });

        test('the runner stops on the line, not past it', async ({ page }) => {
            await startRace(page);
            await finishAhead(page);
            expect((await snap(page)).dist).toBe(await page.evaluate(() => RACE_LENGTH));
        });

        test('winning shows first place', async ({ page }) => {
            await startRace(page);
            await finishAhead(page);
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText(/first|won/i);
            await expect(page.locator('#place')).toHaveText('1st');
        });

        test('finishing behind every rival is fourth place', async ({ page }) => {
            await startRace(page);
            await page.evaluate(() => {
                dist = 399.5;
                speed = 9;
                rivals.forEach((r) => { r.dist = RACE_LENGTH; r.finished = true; });
                step(1 / 10);
            });
            await expect(page.locator('#place')).toHaveText('4th');
        });

        test('the results overlay reports the time', async ({ page }) => {
            await startRace(page);
            await advance(page, 60);
            await finishAhead(page);
            await expect(page.locator('#overlay-score')).toContainText(/\d+\.\d\ds/);
        });

        test('the clock stops at the line', async ({ page }) => {
            await startRace(page);
            await finishAhead(page);
            const t = (await snap(page)).raceTime;
            await advance(page, 120);
            expect((await snap(page)).raceTime).toBe(t);
        });

        test('the best time is kept and shown', async ({ page }) => {
            await startRace(page);
            await advance(page, 60);
            await finishAhead(page);
            const time = (await snap(page)).raceTime;
            const stored = await page.evaluate(() => localStorage.getItem('runtherace-best'));
            expect(Number(stored)).toBeCloseTo(time, 2);
            await expect(page.locator('#best')).toHaveText(time.toFixed(2));
        });

        test('a slower race does not replace the best time', async ({ page }) => {
            await page.evaluate(() => localStorage.setItem('runtherace-best', '12.5'));
            await page.reload();
            await page.evaluate(() => { autoStep = false; });
            await expect(page.locator('#best')).toHaveText('12.50');
            await startRace(page);
            await advance(page, 60 * 13);
            await page.evaluate(() => {
                dist = 399.5;
                speed = 9;
                step(1 / 10);
            });
            expect((await snap(page)).raceTime).toBeGreaterThan(12.5);
            expect(await page.evaluate(() => localStorage.getItem('runtherace-best'))).toBe('12.5');
        });

        test('the race can be run again', async ({ page }) => {
            await startRace(page);
            await finishAhead(page);
            await press(page, 'Space');
            const s = await snap(page);
            expect(s.state).toBe('countdown');
            expect(s.dist).toBe(0);
            expect(s.strength).toBe(100);
            expect(s.raceTime).toBe(0);
            expect(await page.evaluate(() => rivals.map((r) => r.dist))).toEqual([0, 0, 0]);
        });
    });

    // -----------------------------------------------------------------------
    // Pausing
    // -----------------------------------------------------------------------
    test.describe('pausing', () => {
        test('P pauses and unpauses the race', async ({ page }) => {
            await startRace(page);
            await press(page, 'p');
            expect((await snap(page)).state).toBe('paused');
            await press(page, 'p');
            expect((await snap(page)).state).toBe('running');
        });

        test('nothing moves while paused', async ({ page }) => {
            await startRace(page);
            await place(page, 50, 9);
            await press(page, 'p');
            const before = await snap(page);
            await advance(page, 120);
            expect(await snap(page)).toEqual(before);
        });

        test('Space unpauses', async ({ page }) => {
            await startRace(page);
            await press(page, 'p');
            await press(page, 'Space');
            expect((await snap(page)).state).toBe('running');
        });

        test('P does nothing before the race starts', async ({ page }) => {
            await press(page, 'p');
            expect((await snap(page)).state).toBe('idle');
        });
    });

    // -----------------------------------------------------------------------
    // Rendering
    // -----------------------------------------------------------------------
    test.describe('rendering', () => {
        test('the track is drawn on the canvas', async ({ page }) => {
            const painted = await page.evaluate(() => {
                draw();
                const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
                const seen = new Set();
                for (let i = 0; i < d.length; i += 4) seen.add(`${d[i]},${d[i + 1]},${d[i + 2]}`);
                return seen.size;
            });
            expect(painted).toBeGreaterThan(8);
        });

        test('a whole race can be drawn without throwing', async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await startRace(page);
            await page.evaluate(() => {
                for (let i = 0; i < 600; i++) {
                    if (i % 7 === 0) jump();
                    stride(i % 2 ? 'left' : 'right');
                    step(1 / 60);
                    draw();
                }
            });
            expect(errors).toEqual([]);
            expect((await snap(page)).dist).toBeGreaterThan(50);
        });
    });

    // -----------------------------------------------------------------------
    // A race that can actually be won
    // -----------------------------------------------------------------------
    test.describe('the race is winnable but not by mashing', () => {
        // A paced runner: sprint, then ease off to let strength come back.
        test('a runner who paces the race beats the field', async ({ page }) => {
            await startRace(page);
            const result = await page.evaluate(() => {
                let side = 'left';
                let acc = 0;
                for (let i = 0; i < 60 * 120 && state === 'running'; i++) {
                    // Jump when the next hurdle is about three metres away.
                    const next = HURDLE_MARKS.find((m) => m > dist);
                    if (next !== undefined && next - dist < 3 && !airborne) jump();
                    // Stride hard while there is strength, jog when there is not.
                    const want = strength > 35 ? 8 : 20; // frames between strides
                    if (++acc >= want) {
                        acc = 0;
                        stride(side);
                        side = side === 'left' ? 'right' : 'left';
                    }
                    step(1 / 60);
                }
                return { state, place: place(), time: raceTime };
            });
            expect(result.state).toBe('over');
            expect(result.place).toBe(1);
            expect(result.time).toBeLessThan(60);
        });

        test('a runner who mashes from the gun burns out and loses', async ({ page }) => {
            await startRace(page);
            const result = await page.evaluate(() => {
                let side = 'left';
                for (let i = 0; i < 60 * 120 && state === 'running'; i++) {
                    const next = HURDLE_MARKS.find((m) => m > dist);
                    if (next !== undefined && next - dist < 3 && !airborne) jump();
                    stride(side);
                    side = side === 'left' ? 'right' : 'left';
                    step(1 / 60);
                }
                return { state, place: place(), spent, time: raceTime };
            });
            expect(result.state).toBe('over');
            expect(result.place).toBeGreaterThan(1);
        });
    });
});
