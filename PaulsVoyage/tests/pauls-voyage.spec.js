const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const REPO_ROOT = path.resolve(__dirname, '../..');

// ---------------------------------------------------------------------------
// Helpers
//
// The simulation is a fixed 1/60 s step driven by `simStep()`. Tests freeze the
// render loop (`autoRun = false`), put the ship exactly where they want it and
// advance the world a tick at a time, so nothing depends on wall-clock timing.
// ---------------------------------------------------------------------------

// Start the voyage and freeze the animation loop.
async function sandbox(page, leg = 0) {
    await page.evaluate((i) => {
        startGame();
        autoRun = false;
        startLeg(i);
    }, leg);
}

// Place the ship and (optionally) set its heading, speed and sail.
async function setShip(page, spec) {
    await page.evaluate((s) => {
        if (s.x !== undefined) ship.x = s.x;
        if (s.y !== undefined) ship.y = s.y;
        if (s.heading !== undefined) ship.heading = s.heading;
        if (s.speed !== undefined) ship.speed = s.speed;
        if (s.sail !== undefined) setSail(s.sail);
        if (s.groundTicks !== undefined) ship.groundTicks = s.groundTicks;
    }, spec);
}

async function getShip(page) {
    return page.evaluate(() => ({ ...ship }));
}

// Advance the frozen simulation by `n` ticks.
async function step(page, n = 1) {
    await page.evaluate((count) => {
        for (let i = 0; i < count; i++) simStep();
    }, n);
}

async function snapshot(page) {
    return page.evaluate(() => ({
        state,
        score,
        timeLeft,
        portIndex,
        legIndex,
        ports: ports.length,
        windFrom: wind.from,
    }));
}

// Hold a key down for `n` ticks of the frozen simulation.
async function holdKey(page, key, n) {
    await page.keyboard.down(key);
    await step(page, n);
    await page.keyboard.up(key);
}

// Clear the sea so a test can study one thing at a time.
async function clearSea(page) {
    await page.evaluate(() => {
        reefs.length = 0;
        cargo.length = 0;
    });
}

test.describe("Paul's Voyage", () => {
    const errors = [];
    test.beforeEach(async ({ page }) => {
        errors.length = 0;
        page.on('pageerror', (e) => errors.push(String(e)));
        page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
        await page.goto(GAME_URL);
    });

    // -------------------------------------------------------------------
    // Page and initial state
    // -------------------------------------------------------------------
    test.describe('initial state', () => {
        test("page title is Paul's Voyage", async ({ page }) => {
            await expect(page).toHaveTitle("Paul's Voyage");
        });

        test('canvas is 640x480', async ({ page }) => {
            const canvas = page.locator('#canvas');
            await expect(canvas).toHaveAttribute('width', '640');
            await expect(canvas).toHaveAttribute('height', '480');
        });

        test('loads with no page or console errors', async ({ page }) => {
            await page.waitForTimeout(250);
            expect(errors).toEqual([]);
        });

        test('shows a Bible reference from the voyage', async ({ page }) => {
            await expect(page.locator('#verse')).toContainText('Acts 27');
        });

        test('waits in the idle state with the start overlay showing', async ({ page }) => {
            expect(await page.evaluate(() => state)).toBe('idle');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('the HUD reports the leg, the glass, the score and the wind', async ({ page }) => {
            await expect(page.locator('#leg-label')).not.toBeEmpty();
            await expect(page.locator('#glass')).not.toBeEmpty();
            await expect(page.locator('#score')).toHaveText('0');
            await expect(page.locator('#ports')).toContainText('/');
            await expect(page.locator('#wind-label')).not.toBeEmpty();
        });

        test('offers one button per leg of the voyage', async ({ page }) => {
            const legs = await page.evaluate(() => LEGS.length);
            expect(legs).toBe(3);
            await expect(page.locator('.leg-btn')).toHaveCount(legs);
        });

        test('nothing moves while the game is idle', async ({ page }) => {
            await page.evaluate(() => {
                autoRun = false;
            });
            const before = await getShip(page);
            await step(page, 60);
            expect(await getShip(page)).toEqual(before);
        });
    });

    // -------------------------------------------------------------------
    // Pure geometry helpers
    // -------------------------------------------------------------------
    test.describe('bearings', () => {
        test('bearingTo measures compass degrees with north up', async ({ page }) => {
            const b = await page.evaluate(() => ({
                north: bearingTo(0, 0, 0, -10),
                east: bearingTo(0, 0, 10, 0),
                south: bearingTo(0, 0, 0, 10),
                west: bearingTo(0, 0, -10, 0),
                northEast: bearingTo(0, 0, 10, -10),
            }));
            expect(b.north).toBeCloseTo(0, 5);
            expect(b.east).toBeCloseTo(90, 5);
            expect(b.south).toBeCloseTo(180, 5);
            expect(b.west).toBeCloseTo(270, 5);
            expect(b.northEast).toBeCloseTo(45, 5);
        });

        test('angleDiff returns the shortest signed turn', async ({ page }) => {
            const d = await page.evaluate(() => ({
                same: angleDiff(90, 90),
                right: angleDiff(10, 80),
                left: angleDiff(80, 10),
                wrapRight: angleDiff(350, 10),
                wrapLeft: angleDiff(10, 350),
                opposite: Math.abs(angleDiff(0, 180)),
            }));
            expect(d.same).toBeCloseTo(0, 5);
            expect(d.right).toBeCloseTo(70, 5);
            expect(d.left).toBeCloseTo(-70, 5);
            expect(d.wrapRight).toBeCloseTo(20, 5);
            expect(d.wrapLeft).toBeCloseTo(-20, 5);
            expect(d.opposite).toBeCloseTo(180, 5);
        });

        test('compassName names the sixteen points', async ({ page }) => {
            const names = await page.evaluate(() =>
                [0, 22.5, 45, 90, 135, 180, 225, 270, 315, 359].map((d) => compassName(d))
            );
            expect(names).toEqual(['N', 'NNE', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'N']);
        });

        test('apparentAngle is the angle off the wind, 0 to 180', async ({ page }) => {
            const a = await page.evaluate(() => ({
                intoIt: apparentAngle(0, 0),
                beam: apparentAngle(90, 0),
                running: apparentAngle(180, 0),
                otherBeam: apparentAngle(270, 0),
                wrapped: apparentAngle(10, 350),
            }));
            expect(a.intoIt).toBeCloseTo(0, 5);
            expect(a.beam).toBeCloseTo(90, 5);
            expect(a.running).toBeCloseTo(180, 5);
            expect(a.otherBeam).toBeCloseTo(90, 5);
            expect(a.wrapped).toBeCloseTo(20, 5);
        });
    });

    // -------------------------------------------------------------------
    // The sailing model
    // -------------------------------------------------------------------
    test.describe('the wind and the speed curve', () => {
        test('a ship pointed inside the no-go zone barely moves', async ({ page }) => {
            const f = await page.evaluate(() => ({
                dead: speedFactor(0),
                nearly: speedFactor(NO_GO - 0.1),
                limit: speedFactor(NO_GO),
            }));
            expect(f.dead).toBeCloseTo(0.1, 5);
            expect(f.nearly).toBeCloseTo(f.dead, 5);
            expect(f.limit).toBeGreaterThan(f.dead * 3);
        });

        test('a beam reach is the fastest point of sail', async ({ page }) => {
            const f = await page.evaluate(() => ({
                closeHauled: speedFactor(50),
                reachStart: speedFactor(70),
                beam: speedFactor(95),
                reachEnd: speedFactor(120),
                broad: speedFactor(150),
                running: speedFactor(180),
            }));
            expect(f.reachStart).toBeCloseTo(1, 5);
            expect(f.beam).toBeCloseTo(1, 5);
            expect(f.reachEnd).toBeCloseTo(1, 5);
            expect(f.closeHauled).toBeLessThan(f.beam);
            expect(f.broad).toBeLessThan(f.beam);
            expect(f.running).toBeLessThan(f.broad);
            expect(f.running).toBeGreaterThan(0.5);
        });

        test('the curve rises through the close-hauled band and falls when running', async ({
            page,
        }) => {
            const { up, down } = await page.evaluate(() => {
                const up = [];
                for (let a = 42; a <= 70; a += 4) up.push(speedFactor(a));
                const down = [];
                for (let a = 120; a <= 180; a += 10) down.push(speedFactor(a));
                return { up, down };
            });
            for (let i = 1; i < up.length; i++) expect(up[i]).toBeGreaterThanOrEqual(up[i - 1]);
            for (let i = 1; i < down.length; i++) expect(down[i]).toBeLessThanOrEqual(down[i - 1]);
        });

        test('the ship accelerates towards the speed its point of sail allows', async ({ page }) => {
            await sandbox(page);
            await clearSea(page);
            await page.evaluate(() => {
                wind.span = 0;
                wind.from = 0;
            });
            await setShip(page, { heading: 90, speed: 0, sail: 3 });
            await step(page, 1);
            const first = (await getShip(page)).speed;
            expect(first).toBeGreaterThan(0);
            await step(page, 600);
            const settled = (await getShip(page)).speed;
            const target = await page.evaluate(() => MAX_SPEED * speedFactor(90) * ship.sail);
            expect(settled).toBeCloseTo(target, 1);
        });

        test('taking in sail slows the ship down', async ({ page }) => {
            await sandbox(page);
            await clearSea(page);
            await page.evaluate(() => {
                wind.span = 0;
                wind.from = 0;
            });
            await setShip(page, { heading: 90, speed: 0, sail: 3 });
            await step(page, 600);
            const full = (await getShip(page)).speed;
            await setShip(page, { sail: 1 });
            await step(page, 600);
            const reefed = (await getShip(page)).speed;
            expect(reefed).toBeLessThan(full);
            expect(reefed).toBeGreaterThan(0);
        });

        test('a ship caught in irons loses almost all its way', async ({ page }) => {
            await sandbox(page);
            await clearSea(page);
            await page.evaluate(() => {
                wind.span = 0;
                wind.from = 0;
            });
            await setShip(page, { heading: 90, speed: 0, sail: 3 });
            await step(page, 600);
            const reaching = (await getShip(page)).speed;
            await setShip(page, { heading: 0 });
            await step(page, 600);
            const irons = (await getShip(page)).speed;
            expect(irons).toBeLessThan(reaching * 0.2);
        });

        test('the ship moves along its heading', async ({ page }) => {
            await sandbox(page);
            await clearSea(page);
            await page.evaluate(() => {
                wind.span = 0;
                wind.from = 0;
                ship.x = 400;
                ship.y = 400;
            });
            await setShip(page, { heading: 90, speed: 60, sail: 2 });
            await step(page, 30);
            const east = await getShip(page);
            expect(east.x).toBeGreaterThan(400);
            expect(Math.abs(east.y - 400)).toBeLessThan(1);

            await page.evaluate(() => {
                ship.x = 400;
                ship.y = 400;
            });
            await setShip(page, { heading: 0, speed: 60 });
            await step(page, 10);
            const north = await getShip(page);
            expect(north.y).toBeLessThan(400);
            expect(Math.abs(north.x - 400)).toBeLessThan(1);
        });

        test('the wind shifts during a leg but stays within its span', async ({ page }) => {
            await sandbox(page, 2);
            await clearSea(page);
            const start = (await snapshot(page)).windFrom;
            await step(page, 240);
            const later = (await snapshot(page)).windFrom;
            expect(Math.abs(await page.evaluate((a) => angleDiff(a, wind.from), start))).toBeGreaterThan(0.5);
            const span = await page.evaluate(() => wind.span);
            const off = await page.evaluate(() => Math.abs(angleDiff(wind.base, wind.from)));
            expect(off).toBeLessThanOrEqual(span + 0.001);
            expect(later).toBeGreaterThanOrEqual(0);
            expect(later).toBeLessThan(360);
        });

        test('a leg with no shift holds a steady wind', async ({ page }) => {
            await sandbox(page);
            await page.evaluate(() => {
                wind.span = 0;
            });
            const before = (await snapshot(page)).windFrom;
            await step(page, 300);
            expect((await snapshot(page)).windFrom).toBeCloseTo(before, 5);
        });
    });

    // -------------------------------------------------------------------
    // The helm
    // -------------------------------------------------------------------
    test.describe('the helm', () => {
        test('the arrow keys turn the ship to port and starboard', async ({ page }) => {
            await sandbox(page);
            await clearSea(page);
            await setShip(page, { heading: 90, speed: 80 });
            await holdKey(page, 'ArrowRight', 30);
            const right = (await getShip(page)).heading;
            expect(await page.evaluate((h) => angleDiff(90, h), right)).toBeGreaterThan(5);

            await setShip(page, { heading: 90 });
            await holdKey(page, 'ArrowLeft', 30);
            const left = (await getShip(page)).heading;
            expect(await page.evaluate((h) => angleDiff(90, h), left)).toBeLessThan(-5);
        });

        test('A and D steer as well as the arrow keys', async ({ page }) => {
            await sandbox(page);
            await clearSea(page);
            await setShip(page, { heading: 90, speed: 80 });
            await holdKey(page, 'd', 30);
            expect(await page.evaluate((h) => angleDiff(90, h), (await getShip(page)).heading)).toBeGreaterThan(5);
            await setShip(page, { heading: 90 });
            await holdKey(page, 'a', 30);
            expect(await page.evaluate((h) => angleDiff(90, h), (await getShip(page)).heading)).toBeLessThan(-5);
        });

        test('the heading stays normalised to 0-360', async ({ page }) => {
            await sandbox(page);
            await clearSea(page);
            await setShip(page, { heading: 5, speed: 80 });
            await holdKey(page, 'ArrowLeft', 120);
            const h = (await getShip(page)).heading;
            expect(h).toBeGreaterThanOrEqual(0);
            expect(h).toBeLessThan(360);
        });

        test('a full press of sail makes the helm lazier', async ({ page }) => {
            await sandbox(page);
            const rates = await page.evaluate(() => {
                const out = [];
                for (let i = 0; i < SAIL_STEPS.length; i++) {
                    setSail(i);
                    ship.speed = MAX_SPEED;
                    out.push(helmRate());
                }
                return out;
            });
            for (let i = 1; i < rates.length; i++) expect(rates[i]).toBeLessThan(rates[i - 1]);
        });

        test('a ship with no way on answers the helm sluggishly', async ({ page }) => {
            await sandbox(page);
            const { moving, stopped } = await page.evaluate(() => {
                setSail(2);
                ship.speed = MAX_SPEED;
                const moving = helmRate();
                ship.speed = 0;
                return { moving, stopped: helmRate() };
            });
            expect(stopped).toBeLessThan(moving);
            expect(stopped).toBeGreaterThan(0);
        });

        test('up and down hoist and take in sail', async ({ page }) => {
            await sandbox(page);
            await setShip(page, { sail: 1 });
            await page.keyboard.press('ArrowUp');
            expect(await page.evaluate(() => sailIndex)).toBe(2);
            await page.keyboard.press('w');
            expect(await page.evaluate(() => sailIndex)).toBe(3);
            await page.keyboard.press('ArrowUp');
            expect(await page.evaluate(() => sailIndex)).toBe(3);
            await page.keyboard.press('ArrowDown');
            expect(await page.evaluate(() => sailIndex)).toBe(2);
            await page.keyboard.press('s');
            expect(await page.evaluate(() => sailIndex)).toBe(1);
        });

        test('sail cannot be taken in past bare poles, and bare poles stops the ship', async ({
            page,
        }) => {
            await sandbox(page);
            await clearSea(page);
            await page.evaluate(() => {
                wind.span = 0;
                wind.from = 0;
            });
            await setShip(page, { heading: 90, speed: 100, sail: 0 });
            expect(await page.evaluate(() => sailIndex)).toBe(0);
            await page.keyboard.press('ArrowDown');
            expect(await page.evaluate(() => sailIndex)).toBe(0);
            await step(page, 600);
            expect((await getShip(page)).speed).toBeCloseTo(0, 1);
        });

        test('the on-screen sail buttons work without a keyboard', async ({ page }) => {
            await sandbox(page);
            await setShip(page, { sail: 1 });
            await page.locator('#btn-more-sail').click();
            expect(await page.evaluate(() => sailIndex)).toBe(2);
            await page.locator('#btn-less-sail').click();
            expect(await page.evaluate(() => sailIndex)).toBe(1);
        });

        test('pressing on the sea steers the ship towards the pointer', async ({ page }) => {
            await sandbox(page);
            await clearSea(page);
            await page.evaluate(() => {
                ship.x = camera.x + 320;
                ship.y = camera.y + 240;
                ship.heading = 0;
                ship.speed = 80;
            });
            const box = await page.locator('#canvas').boundingBox();
            await page.mouse.move(box.x + 500, box.y + 240);
            await page.mouse.down();
            await step(page, 30);
            await page.mouse.up();
            const h = (await getShip(page)).heading;
            expect(await page.evaluate((x) => angleDiff(0, x), h)).toBeGreaterThan(5);
            expect(await page.evaluate(() => steer.active)).toBe(false);
        });
    });

    // -------------------------------------------------------------------
    // Ports
    // -------------------------------------------------------------------
    test.describe('ports', () => {
        test('reaching the next port banks it, scores and adds to the glass', async ({ page }) => {
            await sandbox(page);
            await clearSea(page);
            const before = await snapshot(page);
            await page.evaluate(() => {
                const p = ports[portIndex];
                ship.x = p.x;
                ship.y = p.y;
                ship.speed = 0;
            });
            await step(page, 1);
            const after = await snapshot(page);
            expect(after.portIndex).toBe(before.portIndex + 1);
            expect(after.score).toBe(before.score + (await page.evaluate(() => PORT_BONUS)));
            expect(after.timeLeft).toBeGreaterThan(before.timeLeft);
        });

        test('ports must be visited in order', async ({ page }) => {
            await sandbox(page);
            await clearSea(page);
            await page.evaluate(() => {
                const last = ports[ports.length - 1];
                ship.x = last.x;
                ship.y = last.y;
                ship.speed = 0;
            });
            await step(page, 1);
            expect((await snapshot(page)).portIndex).toBe(0);
        });

        test('a port only counts once the ship is inside its radius', async ({ page }) => {
            await sandbox(page);
            await clearSea(page);
            await page.evaluate(() => {
                const p = ports[portIndex];
                ship.x = p.x + PORT_RADIUS + 20;
                ship.y = p.y;
                ship.speed = 0;
                ship.sail = 0;
                sailIndex = 0;
            });
            await step(page, 5);
            expect((await snapshot(page)).portIndex).toBe(0);
        });

        test('banking every port finishes the leg', async ({ page }) => {
            await sandbox(page);
            await clearSea(page);
            const total = (await snapshot(page)).ports;
            for (let i = 0; i < total; i++) {
                await page.evaluate(() => {
                    if (portIndex < ports.length) {
                        ship.x = ports[portIndex].x;
                        ship.y = ports[portIndex].y;
                    }
                });
                await step(page, 1);
            }
            const after = await snapshot(page);
            expect(after.portIndex).toBe(total);
            expect(after.state).toBe('legDone');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('the time left on the glass is paid as a bonus when a leg is finished', async ({
            page,
        }) => {
            await sandbox(page);
            await clearSea(page);
            const scoreBefore = await page.evaluate(() => {
                while (portIndex < ports.length - 1) {
                    ship.x = ports[portIndex].x;
                    ship.y = ports[portIndex].y;
                    simStep();
                }
                return score;
            });
            const { time, bonusRate, portBonus, portTime } = await page.evaluate(() => ({
                time: timeLeft,
                bonusRate: TIME_BONUS,
                portBonus: PORT_BONUS,
                portTime: PORT_TIME,
            }));
            await page.evaluate(() => {
                ship.x = ports[portIndex].x;
                ship.y = ports[portIndex].y;
                simStep();
            });
            const after = await snapshot(page);
            const expected = scoreBefore + portBonus + Math.round(time + portTime) * bonusRate;
            expect(after.score).toBeGreaterThanOrEqual(expected - bonusRate);
            expect(after.score).toBeLessThanOrEqual(expected + bonusRate);
        });

        test('finishing the last leg wins the voyage', async ({ page }) => {
            await page.evaluate(() => {
                startGame();
                autoRun = false;
                startLeg(LEGS.length - 1);
                reefs.length = 0;
                while (portIndex < ports.length) {
                    ship.x = ports[portIndex].x;
                    ship.y = ports[portIndex].y;
                    simStep();
                }
            });
            expect((await snapshot(page)).state).toBe('won');
            await expect(page.locator('#overlay-title')).toContainText(/voyage|Rome|Malta/i);
        });

        test('the HUD counts the ports banked', async ({ page }) => {
            await sandbox(page);
            await clearSea(page);
            const total = (await snapshot(page)).ports;
            await expect(page.locator('#ports')).toHaveText(`0 / ${total}`);
            await page.evaluate(() => {
                ship.x = ports[portIndex].x;
                ship.y = ports[portIndex].y;
                simStep();
                updateHud();
            });
            await expect(page.locator('#ports')).toHaveText(`1 / ${total}`);
        });
    });

    // -------------------------------------------------------------------
    // Reefs
    // -------------------------------------------------------------------
    test.describe('reefs', () => {
        test('striking a reef stops the ship and costs time', async ({ page }) => {
            await sandbox(page);
            await page.evaluate(() => {
                cargo.length = 0;
                reefs.length = 0;
                reefs.push({ x: 500, y: 500, r: 30 });
                ship.x = 500;
                ship.y = 480;
                ship.heading = 180;
                ship.speed = 120;
            });
            const before = await snapshot(page);
            await step(page, 1);
            const ship2 = await getShip(page);
            const after = await snapshot(page);
            expect(ship2.speed).toBe(0);
            expect(after.timeLeft).toBeLessThan(before.timeLeft - 1);
            expect(ship2.groundTicks).toBeGreaterThan(0);
        });

        test('a grounded ship is pushed clear of the reef', async ({ page }) => {
            await sandbox(page);
            await page.evaluate(() => {
                cargo.length = 0;
                reefs.length = 0;
                reefs.push({ x: 500, y: 500, r: 40 });
                ship.x = 505;
                ship.y = 500;
                ship.speed = 100;
            });
            await step(page, 1);
            const s = await getShip(page);
            const d = Math.hypot(s.x - 500, s.y - 500);
            expect(d).toBeGreaterThanOrEqual(40);
        });

        test('a grounded ship holds still until it is free again', async ({ page }) => {
            await sandbox(page);
            await page.evaluate(() => {
                cargo.length = 0;
                reefs.length = 0;
                reefs.push({ x: 500, y: 500, r: 30 });
                wind.span = 0;
                wind.from = 90;
                ship.x = 500;
                ship.y = 500;
                ship.heading = 0;
                ship.speed = 100;
                setSail(3);
            });
            await step(page, 1);
            const stuck = await getShip(page);
            await step(page, 5);
            const still = await getShip(page);
            expect(still.x).toBeCloseTo(stuck.x, 5);
            expect(still.y).toBeCloseTo(stuck.y, 5);
            await step(page, await page.evaluate(() => GROUND_TICKS));
            expect((await getShip(page)).groundTicks).toBe(0);
            await step(page, 60);
            const freed = await getShip(page);
            expect(Math.hypot(freed.x - stuck.x, freed.y - stuck.y)).toBeGreaterThan(1);
        });

        test('the helm is ignored while the ship is aground', async ({ page }) => {
            await sandbox(page);
            await clearSea(page);
            await setShip(page, { heading: 90, speed: 0, groundTicks: 30 });
            await holdKey(page, 'ArrowRight', 20);
            expect((await getShip(page)).heading).toBeCloseTo(90, 5);
        });

        test('running out of time on a reef loses the voyage', async ({ page }) => {
            await sandbox(page);
            await page.evaluate(() => {
                cargo.length = 0;
                reefs.length = 0;
                reefs.push({ x: 500, y: 500, r: 30 });
                ship.x = 500;
                ship.y = 500;
                timeLeft = 1;
            });
            await step(page, 1);
            const after = await snapshot(page);
            expect(after.state).toBe('lost');
            expect(after.timeLeft).toBe(0);
        });
    });

    // -------------------------------------------------------------------
    // Cargo
    // -------------------------------------------------------------------
    test.describe('cargo', () => {
        test('sailing over a crate takes it aboard and scores', async ({ page }) => {
            await sandbox(page);
            await page.evaluate(() => {
                reefs.length = 0;
                cargo.length = 0;
                cargo.push({ x: 600, y: 600, taken: false });
                ship.x = 600;
                ship.y = 600;
                ship.speed = 0;
            });
            const before = await snapshot(page);
            await step(page, 1);
            const after = await snapshot(page);
            expect(after.score).toBe(before.score + (await page.evaluate(() => CARGO_BONUS)));
            expect(await page.evaluate(() => cargo[0].taken)).toBe(true);
        });

        test('a crate is only scored once', async ({ page }) => {
            await sandbox(page);
            await page.evaluate(() => {
                reefs.length = 0;
                cargo.length = 0;
                cargo.push({ x: 600, y: 600, taken: false });
                ship.x = 600;
                ship.y = 600;
                ship.speed = 0;
            });
            await step(page, 1);
            const once = (await snapshot(page)).score;
            await step(page, 30);
            expect((await snapshot(page)).score).toBe(once);
        });

        test('every leg floats some cargo to pick up', async ({ page }) => {
            const counts = await page.evaluate(() => LEGS.map((l) => l.cargo.length));
            counts.forEach((n) => expect(n).toBeGreaterThan(0));
        });
    });

    // -------------------------------------------------------------------
    // The glass, the world edge and game flow
    // -------------------------------------------------------------------
    test.describe('the glass and the world', () => {
        test('the glass empties while sailing', async ({ page }) => {
            await sandbox(page);
            await clearSea(page);
            const before = (await snapshot(page)).timeLeft;
            await step(page, 60);
            const after = (await snapshot(page)).timeLeft;
            expect(after).toBeCloseTo(before - 1, 1);
        });

        test('an empty glass loses the voyage', async ({ page }) => {
            await sandbox(page);
            await clearSea(page);
            await page.evaluate(() => {
                timeLeft = 0.5;
            });
            await step(page, 60);
            const after = await snapshot(page);
            expect(after.state).toBe('lost');
            expect(after.timeLeft).toBe(0);
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('the ship cannot sail off the edge of the world', async ({ page }) => {
            await sandbox(page);
            await clearSea(page);
            await page.evaluate(() => {
                wind.span = 0;
                wind.from = 180;
                ship.x = 40;
                ship.y = 40;
                ship.heading = 315;
                ship.speed = MAX_SPEED;
                setSail(3);
            });
            await step(page, 300);
            const s = await getShip(page);
            const w = await page.evaluate(() => ({ ...world }));
            expect(s.x).toBeGreaterThanOrEqual(0);
            expect(s.y).toBeGreaterThanOrEqual(0);
            expect(s.x).toBeLessThanOrEqual(w.w);
            expect(s.y).toBeLessThanOrEqual(w.h);
        });

        test('the camera follows the ship and stays inside the world', async ({ page }) => {
            await sandbox(page, 1);
            await clearSea(page);
            await page.evaluate(() => {
                ship.x = world.w / 2;
                ship.y = world.h / 2;
                simStep();
            });
            const mid = await page.evaluate(() => ({ ...camera }));
            const worldSize = await page.evaluate(() => ({ ...world }));
            expect(mid.x).toBeCloseTo(worldSize.w / 2 - 320, 0);
            expect(mid.y).toBeCloseTo(worldSize.h / 2 - 240, 0);

            await page.evaluate(() => {
                ship.x = 10;
                ship.y = 10;
                simStep();
            });
            const corner = await page.evaluate(() => ({ ...camera }));
            expect(corner.x).toBe(0);
            expect(corner.y).toBe(0);
        });

        test('nothing advances while paused', async ({ page }) => {
            await sandbox(page);
            await clearSea(page);
            await setShip(page, { heading: 90, speed: 90 });
            await page.keyboard.press('p');
            expect(await page.evaluate(() => state)).toBe('paused');
            const before = await getShip(page);
            const t = (await snapshot(page)).timeLeft;
            await step(page, 120);
            expect(await getShip(page)).toEqual(before);
            expect((await snapshot(page)).timeLeft).toBe(t);
            await page.keyboard.press('p');
            expect(await page.evaluate(() => state)).toBe('sailing');
        });
    });

    test.describe('game flow', () => {
        test('space starts the voyage from the idle screen', async ({ page }) => {
            await page.evaluate(() => {
                autoRun = false;
            });
            await page.keyboard.press(' ');
            expect(await page.evaluate(() => state)).toBe('sailing');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('the next-leg button carries the voyage on with the score kept', async ({ page }) => {
            await sandbox(page);
            await clearSea(page);
            const score = await page.evaluate(() => {
                while (portIndex < ports.length) {
                    ship.x = ports[portIndex].x;
                    ship.y = ports[portIndex].y;
                    simStep();
                }
                return score;
            });
            expect((await snapshot(page)).state).toBe('legDone');
            await page.locator('#btn-next').click();
            const after = await snapshot(page);
            expect(after.legIndex).toBe(1);
            expect(after.state).toBe('sailing');
            expect(after.score).toBe(score);
            expect(after.portIndex).toBe(0);
        });

        test('R restarts the leg with a full glass', async ({ page }) => {
            await sandbox(page);
            await clearSea(page);
            await page.evaluate(() => {
                timeLeft = 5;
                score = 999;
                ship.x = 123;
                ship.y = 456;
            });
            await page.keyboard.press('r');
            const after = await snapshot(page);
            const allowance = await page.evaluate(() => LEGS[legIndex].time);
            expect(after.timeLeft).toBeCloseTo(allowance, 5);
            expect(after.portIndex).toBe(0);
            expect(after.state).toBe('sailing');
            const s = await getShip(page);
            const start = await page.evaluate(() => LEGS[legIndex].start);
            expect(s.x).toBeCloseTo(start.x, 5);
            expect(s.y).toBeCloseTo(start.y, 5);
        });

        test('a leg button jumps straight to that leg of the voyage', async ({ page }) => {
            await page.evaluate(() => {
                autoRun = false;
            });
            await page.locator('.leg-btn').nth(2).click();
            const after = await snapshot(page);
            expect(after.legIndex).toBe(2);
            expect(after.state).toBe('sailing');
            await expect(page.locator('.leg-btn').nth(2)).toHaveClass(/active/);
            await expect(page.locator('#leg-label')).toHaveText(await page.evaluate(() => LEGS[2].name));
        });

        test('every leg has ports, reefs, a start inside its world and a time allowance', async ({
            page,
        }) => {
            const legs = await page.evaluate(() =>
                LEGS.map((l) => ({
                    name: l.name,
                    verse: l.verse,
                    ports: l.ports.length,
                    reefs: l.reefs.length,
                    time: l.time,
                    world: l.world,
                    start: l.start,
                }))
            );
            for (const l of legs) {
                expect(l.name.length).toBeGreaterThan(2);
                expect(l.verse.length).toBeGreaterThan(5);
                expect(l.ports).toBeGreaterThanOrEqual(3);
                expect(l.reefs).toBeGreaterThan(0);
                expect(l.time).toBeGreaterThan(30);
                expect(l.world.w).toBeGreaterThan(640);
                expect(l.world.h).toBeGreaterThan(480);
                expect(l.start.x).toBeGreaterThan(0);
                expect(l.start.x).toBeLessThan(l.world.w);
                expect(l.start.y).toBeGreaterThan(0);
                expect(l.start.y).toBeLessThan(l.world.h);
            }
        });

        test('no port or crate of any leg is buried inside a reef', async ({ page }) => {
            const clashes = await page.evaluate(() => {
                const bad = [];
                LEGS.forEach((l, i) => {
                    const marks = [...l.ports, ...l.cargo, l.start];
                    marks.forEach((m) => {
                        l.reefs.forEach((r) => {
                            if (Math.hypot(m.x - r.x, m.y - r.y) < r.r + 18) {
                                bad.push(`${i}:${m.name || 'crate'}`);
                            }
                        });
                    });
                });
                return bad;
            });
            expect(clashes).toEqual([]);
        });

        test('the best score is remembered', async ({ page }) => {
            await page.evaluate(() => {
                startGame();
                autoRun = false;
                score = 4242;
                recordBest();
            });
            expect(await page.evaluate(() => window.localStorage.getItem('paulsVoyage.best'))).toBe('4242');
            await page.reload();
            await expect(page.locator('#best')).toHaveText('4242');
        });
    });

    // -------------------------------------------------------------------
    // Rendering
    // -------------------------------------------------------------------
    test.describe('rendering', () => {
        test('the canvas paints the sea rather than staying blank', async ({ page }) => {
            const blank = await page.evaluate(() => {
                const c = document.getElementById('canvas');
                const ctx = c.getContext('2d');
                const data = ctx.getImageData(0, 0, c.width, c.height).data;
                for (let i = 3; i < data.length; i += 4) if (data[i] !== 0) return false;
                return true;
            });
            expect(blank).toBe(false);
        });

        test('drawing a whole leg raises no errors', async ({ page }) => {
            await sandbox(page, 2);
            await page.evaluate(() => {
                for (let i = 0; i < 120; i++) {
                    simStep();
                    draw();
                }
                state = 'legDone';
                draw();
                state = 'lost';
                draw();
                state = 'won';
                draw();
            });
            await page.waitForTimeout(100);
            expect(errors).toEqual([]);
        });

        test('the wind arrow and the course pointer are reported in the HUD', async ({ page }) => {
            await sandbox(page);
            await page.evaluate(() => {
                wind.from = 45;
                updateHud();
            });
            await expect(page.locator('#wind-label')).toContainText('NE');
            await expect(page.locator('#wind-label')).toContainText('45');
        });
    });

    // -------------------------------------------------------------------
    // Repository integration
    // -------------------------------------------------------------------
    test.describe('repository integration', () => {
        const gamesJson = () =>
            JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'game-browser/src/assets/games.json'), 'utf8'));

        test('the game browser lists the game', () => {
            const entry = gamesJson().find((g) => g.id === 'pauls-voyage');
            expect(entry).toBeTruthy();
            expect(entry.name).toBe("Paul's Voyage");
            expect(entry.dir).toBe('PaulsVoyage');
            expect(entry.path).toBe('games/PaulsVoyage/index.html');
            expect(entry.thumbnail).toBe('games/PaulsVoyage/screenshot.png');
            expect(entry.description.length).toBeGreaterThan(10);
            expect(['Action', 'Puzzle', 'Strategy', 'Board Game', 'Cards & Dice', 'Sports']).toContain(
                entry.category
            );
        });

        test('the games.json entry stays alphabetically sorted by name', () => {
            const games = gamesJson();
            const i = games.findIndex((g) => g.id === 'pauls-voyage');
            expect(i).toBeGreaterThan(0);
            expect(games[i - 1].name.localeCompare(games[i].name)).toBeLessThanOrEqual(0);
            if (i < games.length - 1) {
                expect(games[i].name.localeCompare(games[i + 1].name)).toBeLessThanOrEqual(0);
            }
        });

        test('the thumbnail the browser points at exists', () => {
            expect(fs.existsSync(path.join(REPO_ROOT, 'PaulsVoyage/screenshot.png'))).toBe(true);
        });

        test('the root README lists the game', () => {
            const readme = fs.readFileSync(path.join(REPO_ROOT, 'README.md'), 'utf8');
            expect(readme).toMatch(/\|\s*Paul's Voyage\s*\|\s*\[PaulsVoyage\/\]\(PaulsVoyage\/\)\s*\|\s*Complete\s*\|/);
        });

        test('the game ships its own README and DESIGN docs', () => {
            expect(fs.existsSync(path.join(REPO_ROOT, 'PaulsVoyage/README.md'))).toBe(true);
            expect(fs.existsSync(path.join(REPO_ROOT, 'PaulsVoyage/DESIGN.md'))).toBe(true);
        });

        test('the DESIGN doc records the concept, mechanics, controls and assumptions', () => {
            const design = fs.readFileSync(path.join(REPO_ROOT, 'PaulsVoyage/DESIGN.md'), 'utf8');
            expect(design).toMatch(/## Concept/);
            expect(design).toMatch(/## Mechanics/);
            expect(design).toMatch(/## Controls/);
            expect(design).toMatch(/## Assumptions/);
        });

        test('the game is a self-contained folder with no build step', () => {
            for (const f of ['index.html', 'game.js', 'style.css']) {
                expect(fs.existsSync(path.join(REPO_ROOT, 'PaulsVoyage', f))).toBe(true);
            }
            const html = fs.readFileSync(path.join(REPO_ROOT, 'PaulsVoyage/index.html'), 'utf8');
            expect(html).not.toMatch(/https?:\/\//);
        });
    });
});
