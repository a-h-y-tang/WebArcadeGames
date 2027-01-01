const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

/** Starts a game with a fixed seed so the pitches are always the same. */
async function start(page, seed = 7) {
    await page.evaluate((s) => { setSeed(s); startGame(); }, seed);
    await expect.poll(() => page.evaluate(() => state)).toBe('running');
}

/**
 * Waits for a pitch, lines the bat up with the ball and swings as the ball
 * reaches the plate. Returns the timing/height errors of the swing.
 */
async function swingAtPitch(page) {
    return page.evaluate(() => new Promise((resolve, reject) => {
        const started = Date.now();
        const id = setInterval(() => {
            if (Date.now() - started > 6000) { clearInterval(id); reject(new Error('no pitch came')); return; }
            if (phase !== 'pitch' || !ball) return;
            batY = ball.y;                            // line the bat up with the ball
            if (ball.x - PLATE_X <= 8) {
                clearInterval(id);
                const e = (ball.x - PLATE_X) / SWING_WINDOW;
                const h = (ball.y - batY) / BAT_REACH;
                swing();
                resolve({ e, h });
            }
        }, 8);
    }));
}

test.describe('Sandlot Slugger', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto(GAME_URL);
    });

    // ------------------------------------------------------------------
    // Page and initial state
    // ------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is Sandlot Slugger', async ({ page }) => {
            await expect(page).toHaveTitle('Sandlot Slugger');
        });

        test('canvas is 640x420', async ({ page }) => {
            const canvas = page.locator('#canvas');
            await expect(canvas).toHaveAttribute('width', '640');
            await expect(canvas).toHaveAttribute('height', '420');
        });

        test('title overlay is visible and invites a swing', async ({ page }) => {
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-sub')).toContainText('Space');
        });

        test('state starts idle', async ({ page }) => {
            expect(await page.evaluate(() => state)).toBe('idle');
        });

        test('score, home runs and longest hit start at zero', async ({ page }) => {
            await expect(page.locator('#score')).toHaveText('0');
            await expect(page.locator('#homers')).toHaveText('0');
            await expect(page.locator('#longest')).toHaveText('—');
        });

        test('best is a dash with nothing stored', async ({ page }) => {
            await expect(page.locator('#best')).toHaveText('—');
        });

        test('the field, plate and fence are laid out one foot to the pixel', async ({ page }) => {
            const geo = await page.evaluate(() => ({ plate: PLATE_X, fence: FENCE_FT, w: CANVAS_W }));
            expect(geo.plate + geo.fence).toBeLessThan(geo.w);
        });
    });

    // ------------------------------------------------------------------
    // Starting
    // ------------------------------------------------------------------
    test.describe('starting a game', () => {
        test('Space starts the game and hides the overlay', async ({ page }) => {
            await page.keyboard.press('Space');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('the Start button starts the game', async ({ page }) => {
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('a game opens in round 1 with ten pitches to come', async ({ page }) => {
            await start(page);
            await expect(page.locator('#round')).toHaveText('1 / 3');
            expect(await page.evaluate(() => PITCHES_PER_ROUND)).toBe(10);
        });

        test('a pitch is on its way to the plate', async ({ page }) => {
            await start(page);
            await expect.poll(() => page.evaluate(() => phase)).toBe('pitch');
            const b = await page.evaluate(() => ({ x: ball.x, type: ball.type }));
            expect(b.x).toBeLessThanOrEqual(await page.evaluate(() => PITCH_START_X));
            expect(['fastball', 'curve', 'changeup']).toContain(b.type);
        });

        test('the pitch moves toward the plate', async ({ page }) => {
            await start(page);
            const first = await page.evaluate(() => ball.x);
            await page.waitForTimeout(120);
            const second = await page.evaluate(() => ball.x);
            expect(second).toBeLessThan(first);
        });

        test('the same seed gives the same pitches', async ({ page }) => {
            const plan = () => page.evaluate(() => {
                setSeed(42);
                return Array.from({ length: 6 }, () => planPitch(1)).map((p) => `${p.type}:${Math.round(p.targetY)}`);
            });
            expect(await plan()).toEqual(await plan());
        });
    });

    // ------------------------------------------------------------------
    // Contact (pure)
    // ------------------------------------------------------------------
    test.describe('contact', () => {
        const contact = (page, e, h) => page.evaluate(([e, h]) => contactFor(e, h), [e, h]);

        test('a perfect swing is the best contact there is', async ({ page }) => {
            const c = await contact(page, 0, 0);
            expect(c.kind).toBe('hit');
            expect(c.quality).toBeCloseTo(1, 5);
            expect(c.exitSpeed).toBeCloseTo(await page.evaluate(() => MAX_EXIT), 5);
        });

        test('swinging far too early misses', async ({ page }) => {
            expect((await contact(page, 1.4, 0)).kind).toBe('miss');
        });

        test('swinging far too late misses', async ({ page }) => {
            expect((await contact(page, -1.4, 0)).kind).toBe('miss');
        });

        test('a bat far from the ball misses', async ({ page }) => {
            expect((await contact(page, 0, 1.6)).kind).toBe('miss');
        });

        test('mistimed but reachable contact is a foul', async ({ page }) => {
            expect((await contact(page, 0.8, 0)).kind).toBe('foul');
            expect((await contact(page, -0.8, 0)).kind).toBe('foul');
        });

        test('worse timing means less exit speed', async ({ page }) => {
            const good = await contact(page, 0.1, 0);
            const poor = await contact(page, 0.45, 0);
            expect(poor.exitSpeed).toBeLessThan(good.exitSpeed);
            expect(poor.exitSpeed).toBeGreaterThanOrEqual(await page.evaluate(() => MIN_EXIT));
        });

        test('topping the ball flattens the launch angle', async ({ page }) => {
            const topped = await contact(page, 0, 0.8);
            const flush = await contact(page, 0, 0);
            expect(topped.launchAngle).toBeLessThan(flush.launchAngle);
        });

        test('getting under the ball pops it up', async ({ page }) => {
            const under = await contact(page, 0, -0.8);
            const flush = await contact(page, 0, 0);
            expect(under.launchAngle).toBeGreaterThan(flush.launchAngle);
        });

        test('the launch angle stays inside sensible limits', async ({ page }) => {
            const angles = await page.evaluate(() =>
                [-1, -0.5, 0, 0.5, 1].map((h) => contactFor(0, h).launchAngle));
            for (const a of angles) {
                expect(a).toBeGreaterThanOrEqual(4);
                expect(a).toBeLessThanOrEqual(72);
            }
        });
    });

    // ------------------------------------------------------------------
    // Flight (pure)
    // ------------------------------------------------------------------
    test.describe('flight', () => {
        const dist = (page, v, a, w = 0) => page.evaluate(([v, a, w]) => flightDistance(v, a, w), [v, a, w]);

        test('a harder hit travels further', async ({ page }) => {
            expect(await dist(page, 120, 32)).toBeGreaterThan(await dist(page, 90, 32));
        });

        test('45 degrees carries further than a line drive at the same speed', async ({ page }) => {
            expect(await dist(page, 110, 45)).toBeGreaterThan(await dist(page, 110, 10));
        });

        test('a tailwind adds distance and a headwind takes it away', async ({ page }) => {
            const calm = await dist(page, 110, 32, 0);
            expect(await dist(page, 110, 32, 8)).toBeGreaterThan(calm);
            expect(await dist(page, 110, 32, -8)).toBeLessThan(calm);
        });

        test('a distance is never negative', async ({ page }) => {
            expect(await dist(page, 20, 5, -10)).toBeGreaterThanOrEqual(0);
        });

        test('a flush swing clears the fence', async ({ page }) => {
            const d = await page.evaluate(() => {
                const c = contactFor(0, 0);
                return flightDistance(c.exitSpeed, c.launchAngle, 0);
            });
            expect(d).toBeGreaterThan(await page.evaluate(() => FENCE_FT));
        });

        test('a weak swing does not clear the fence', async ({ page }) => {
            const d = await page.evaluate(() => {
                const c = contactFor(0.5, 0.3);
                return flightDistance(c.exitSpeed, c.launchAngle, 0);
            });
            expect(d).toBeLessThan(await page.evaluate(() => FENCE_FT));
        });
    });

    // ------------------------------------------------------------------
    // Scoring (pure)
    // ------------------------------------------------------------------
    test.describe('scoring a hit', () => {
        const score = (page, d, a = 32, r = 1) =>
            page.evaluate(([d, a, r]) => scoreHit(d, a, r), [d, a, r]);

        test('a ball over the fence is a home run worth at least ten', async ({ page }) => {
            const s = await score(page, 340);
            expect(s.kind).toBe('homer');
            expect(s.points).toBeGreaterThanOrEqual(10);
        });

        test('a longer home run is worth more', async ({ page }) => {
            const near = await score(page, 335);
            const far = await score(page, 425);
            expect(far.points).toBeGreaterThan(near.points);
        });

        test('a ball short of the fence is caught for nothing', async ({ page }) => {
            const s = await score(page, 250, 32);
            expect(s.kind).toBe('flyout');
            expect(s.points).toBe(0);
        });

        test('a low hit is a grounder', async ({ page }) => {
            const s = await score(page, 120, 6);
            expect(s.kind).toBe('grounder');
            expect(s.points).toBe(0);
        });

        test('landing on the hay cart earns the bonus', async ({ page }) => {
            const s = await page.evaluate(() => scoreHit(ROUNDS[0].target, 32, 1));
            expect(s.bonus).toBe(25);
            expect(s.points).toBeGreaterThanOrEqual(35);
        });

        test('a home run away from the cart earns no bonus', async ({ page }) => {
            const s = await page.evaluate(() => scoreHit(ROUNDS[0].target - 25, 32, 1));
            expect(s.kind).toBe('homer');
            expect(s.bonus).toBe(0);
        });
    });

    // ------------------------------------------------------------------
    // Playing a pitch through
    // ------------------------------------------------------------------
    test.describe('playing a pitch', () => {
        test('a well timed swing on a strike is hit into play', async ({ page }) => {
            await start(page);
            const got = await swingAtPitch(page);
            expect(Math.abs(got.e)).toBeLessThanOrEqual(1);
            await expect.poll(() => page.evaluate(() => phase), { timeout: 4000 })
                .toMatch(/flight|result/);
        });

        test('a hit is scored and reported when it lands', async ({ page }) => {
            await start(page);
            await swingAtPitch(page);
            await expect.poll(() => page.evaluate(() => lastResult && lastResult.text), { timeout: 6000 })
                .toBeTruthy();
            const r = await page.evaluate(() => lastResult);
            expect(r.distance).toBeGreaterThan(0);
        });

        test('a pitch let go is counted and the next one comes', async ({ page }) => {
            await start(page);
            await expect.poll(() => page.evaluate(() => pitchNo), { timeout: 8000 }).toBeGreaterThanOrEqual(2);
        });

        test('swinging at nothing is a miss, not a hit', async ({ page }) => {
            await start(page);
            await expect.poll(() => page.evaluate(() => phase)).toBe('pitch');
            await page.evaluate(() => { batY = ZONE_TOP - 60; });   // bat nowhere near the ball
            await page.evaluate(() => swing());
            const r = await page.evaluate(() => lastResult);
            expect(r.kind).toBe('miss');
        });

        test('you cannot swing twice at the same pitch', async ({ page }) => {
            await start(page);
            await swingAtPitch(page);
            const swings = await page.evaluate(() => { const before = swings; swing(); return [before, swings]; });
            expect(swings[1]).toBe(swings[0]);
        });

        test('a home run adds to the score, the tally and the longest hit', async ({ page }) => {
            await start(page);
            await page.evaluate(() => { applyLanding(380, 32); });
            await expect(page.locator('#homers')).toHaveText('1');
            await expect(page.locator('#longest')).toContainText('380');
            expect(await page.evaluate(() => score)).toBeGreaterThan(0);
        });

        test('a caught ball scores nothing', async ({ page }) => {
            await start(page);
            await page.evaluate(() => { applyLanding(210, 32); });
            expect(await page.evaluate(() => score)).toBe(0);
            await expect(page.locator('#homers')).toHaveText('0');
        });

        test('back to back home runs build a streak multiplier', async ({ page }) => {
            await start(page);
            const scores = await page.evaluate(() => {
                const out = [];
                for (let i = 0; i < 3; i++) { applyLanding(340, 32); out.push([streak, score]); }
                return out;
            });
            expect(scores.map((s) => s[0])).toEqual([1, 2, 3]);
            // the second homer is worth more than the first because of the multiplier
            expect(scores[1][1] - scores[0][1]).toBeGreaterThan(scores[0][1]);
        });

        test('the streak multiplier is capped at three', async ({ page }) => {
            await start(page);
            const s = await page.evaluate(() => {
                for (let i = 0; i < 6; i++) applyLanding(340, 32);
                return streak;
            });
            expect(s).toBe(3);
        });

        test('a caught ball breaks the streak', async ({ page }) => {
            await start(page);
            const s = await page.evaluate(() => {
                applyLanding(340, 32);
                applyLanding(340, 32);
                applyLanding(200, 32);
                return streak;
            });
            expect(s).toBe(0);
        });

        test('the longest hit keeps the best, not the latest', async ({ page }) => {
            await start(page);
            await page.evaluate(() => { applyLanding(400, 32); applyLanding(340, 32); });
            await expect(page.locator('#longest')).toContainText('400');
        });
    });

    // ------------------------------------------------------------------
    // Bat control
    // ------------------------------------------------------------------
    test.describe('the bat', () => {
        test('the bat starts in the middle of the strike zone', async ({ page }) => {
            await start(page);
            const m = await page.evaluate(() => ({ bat: batY, top: ZONE_TOP, bottom: ZONE_BOTTOM }));
            expect(m.bat).toBeGreaterThan(m.top);
            expect(m.bat).toBeLessThan(m.bottom);
        });

        test('the up arrow raises the bat', async ({ page }) => {
            await start(page);
            const before = await page.evaluate(() => batY);
            await page.keyboard.press('ArrowUp');
            expect(await page.evaluate(() => batY)).toBeLessThan(before);
        });

        test('the down arrow lowers the bat', async ({ page }) => {
            await start(page);
            const before = await page.evaluate(() => batY);
            await page.keyboard.press('ArrowDown');
            expect(await page.evaluate(() => batY)).toBeGreaterThan(before);
        });

        test('the bat cannot be raised out of reach', async ({ page }) => {
            await start(page);
            for (let i = 0; i < 40; i++) await page.keyboard.press('ArrowUp');
            const m = await page.evaluate(() => ({ bat: batY, min: BAT_MIN_Y }));
            expect(m.bat).toBeGreaterThanOrEqual(m.min);
        });

        test('the bat cannot be lowered out of reach', async ({ page }) => {
            await start(page);
            for (let i = 0; i < 40; i++) await page.keyboard.press('ArrowDown');
            const m = await page.evaluate(() => ({ bat: batY, max: BAT_MAX_Y }));
            expect(m.bat).toBeLessThanOrEqual(m.max);
        });

        test('the mouse moves the bat over the canvas', async ({ page }) => {
            await start(page);
            const box = await page.locator('#canvas').boundingBox();
            await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.62);
            const low = await page.evaluate(() => batY);
            await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.5);
            expect(await page.evaluate(() => batY)).toBeLessThan(low);
        });

        test('clicking the field swings', async ({ page }) => {
            await start(page);
            await expect.poll(() => page.evaluate(() => phase)).toBe('pitch');
            const box = await page.locator('#canvas').boundingBox();
            await page.mouse.click(box.x + box.width * 0.2, box.y + box.height * 0.7);
            expect(await page.evaluate(() => swings)).toBeGreaterThanOrEqual(1);
        });
    });

    // ------------------------------------------------------------------
    // Rounds and the end of the game
    // ------------------------------------------------------------------
    test.describe('rounds', () => {
        test('there are three rounds, each with its own pitcher, wind and cart', async ({ page }) => {
            const rounds = await page.evaluate(() => ROUNDS);
            expect(rounds).toHaveLength(3);
            for (const r of rounds) {
                expect(r.pitcher).toBeTruthy();
                expect(r.target).toBeGreaterThan(0);
                expect(Array.isArray(r.mix)).toBe(true);
            }
            expect(rounds[2].target).toBeGreaterThan(rounds[0].target);
        });

        test('later pitchers throw harder', async ({ page }) => {
            const t = await page.evaluate(() => ROUNDS.map((r) => r.flightMs));
            expect(t[2]).toBeLessThan(t[0]);
        });

        test('the HUD names the current pitcher and wind', async ({ page }) => {
            await start(page);
            await expect(page.locator('#pitcher')).toHaveText(await page.evaluate(() => ROUNDS[0].pitcher));
            await expect(page.locator('#wind')).toContainText('mph');
        });

        test('ten pitches ends the round and moves to the next', async ({ page }) => {
            await start(page);
            await page.evaluate(() => { pitchNo = PITCHES_PER_ROUND; endPitch(); });
            await expect.poll(() => page.evaluate(() => round), { timeout: 4000 }).toBe(2);
            await expect(page.locator('#round')).toHaveText('2 / 3');
        });

        test('the pitch count restarts each round', async ({ page }) => {
            await start(page);
            await page.evaluate(() => { pitchNo = PITCHES_PER_ROUND; endPitch(); });
            await expect.poll(() => page.evaluate(() => round), { timeout: 4000 }).toBe(2);
            expect(await page.evaluate(() => pitchNo)).toBeLessThan(2);
        });

        test('the last round ends the game and shows the score', async ({ page }) => {
            await start(page);
            await page.evaluate(() => {
                score = 48;
                round = ROUNDS.length;
                pitchNo = PITCHES_PER_ROUND;
                endPitch();
            });
            await expect.poll(() => page.evaluate(() => state), { timeout: 4000 }).toBe('over');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-score')).toContainText('48');
        });

        test('the best score is kept between games', async ({ page }) => {
            await start(page);
            await page.evaluate(() => {
                score = 55;
                round = ROUNDS.length;
                pitchNo = PITCHES_PER_ROUND;
                endPitch();
            });
            await expect.poll(() => page.evaluate(() => state), { timeout: 4000 }).toBe('over');
            expect(await page.evaluate(() => localStorage.getItem('sandlot-slugger-best'))).toBe('55');
            await page.reload();
            await expect(page.locator('#best')).toHaveText('55');
        });

        test('a lower score does not overwrite the best', async ({ page }) => {
            await page.evaluate(() => localStorage.setItem('sandlot-slugger-best', '90'));
            await page.reload();
            await start(page);
            await page.evaluate(() => {
                score = 12;
                round = ROUNDS.length;
                pitchNo = PITCHES_PER_ROUND;
                endPitch();
            });
            await expect.poll(() => page.evaluate(() => state), { timeout: 4000 }).toBe('over');
            expect(await page.evaluate(() => localStorage.getItem('sandlot-slugger-best'))).toBe('90');
        });

        test('Space after the game starts a fresh one', async ({ page }) => {
            await start(page);
            await page.evaluate(() => {
                score = 30;
                round = ROUNDS.length;
                pitchNo = PITCHES_PER_ROUND;
                endPitch();
            });
            await expect.poll(() => page.evaluate(() => state), { timeout: 4000 }).toBe('over');
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => state)).toBe('running');
            expect(await page.evaluate(() => score)).toBe(0);
            expect(await page.evaluate(() => round)).toBe(1);
        });
    });

    // ------------------------------------------------------------------
    // Housekeeping
    // ------------------------------------------------------------------
    test.describe('housekeeping', () => {
        test('nothing throws while a game is played', async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await start(page);
            await swingAtPitch(page);
            await page.waitForTimeout(1500);
            expect(errors).toEqual([]);
        });

        test('the page explains the controls', async ({ page }) => {
            await expect(page.locator('#controls-hint')).toContainText('Space');
        });

        test('the field is drawn before the first pitch', async ({ page }) => {
            const painted = await page.evaluate(() => {
                const d = document.getElementById('canvas').getContext('2d')
                    .getImageData(0, 0, CANVAS_W, CANVAS_H).data;
                for (let i = 0; i < d.length; i += 4) if (d[i] || d[i + 1] || d[i + 2]) return true;
                return false;
            });
            expect(painted).toBe(true);
        });
    });
});
