const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

// Puts the courier level with a building's doorway and throws at it, then runs
// the simulation on until the scroll has crossed the street.
async function throwAtDoor(page, { kind = 'church', index = 0, side = null, offset = 0 } = {}) {
    return page.evaluate(({ kind, index, side, offset }) => {
        const target = route.buildings.filter((b) => b.kind === kind)[index];
        const door = doorRect(target);
        travel = (door.y0 + door.y1) / 2 + offset;
        player.x = (ROAD_X0 + ROAD_X1) / 2;
        throwScroll(side === null ? target.side : side);
        for (let i = 0; i < 40; i++) update(16);
        return { delivered, score, scrolls, targetDelivered: !!target.delivered, name: target.name };
    }, { kind, index, side, offset });
}

test.describe('Seven Letters', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto(GAME_URL);
    });

    // -----------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is Seven Letters', async ({ page }) => {
            await expect(page).toHaveTitle('Seven Letters');
        });

        test('start overlay is visible', async ({ page }) => {
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('overlay explains the throw', async ({ page }) => {
            await expect(page.locator('#overlay-sub')).toContainText('scroll');
        });

        test('score starts at 0', async ({ page }) => {
            await expect(page.locator('#score')).toHaveText('0');
        });

        test('best starts at 0 when localStorage is empty', async ({ page }) => {
            await expect(page.locator('#best')).toHaveText('0');
        });

        test('lives start at 3', async ({ page }) => {
            await expect(page.locator('#lives')).toHaveText('3');
        });

        test('scrolls start at START_SCROLLS', async ({ page }) => {
            const start = await page.evaluate(() => START_SCROLLS);
            expect(start).toBeGreaterThan(0);
            await expect(page.locator('#scrolls')).toHaveText(String(start));
        });

        test('letters start at 0 of 7', async ({ page }) => {
            await expect(page.locator('#letters')).toHaveText('0 / 7');
        });

        test('level starts at 1', async ({ page }) => {
            await expect(page.locator('#level')).toHaveText('1');
        });

        test('canvas is 480 by 520 and labelled', async ({ page }) => {
            const canvas = page.locator('#canvas');
            await expect(canvas).toHaveAttribute('width', '480');
            await expect(canvas).toHaveAttribute('height', '520');
            await expect(canvas).toHaveAttribute('aria-label', /road|street|churches/i);
        });

        test('state is idle before starting', async ({ page }) => {
            expect(await page.evaluate(() => state)).toBe('idle');
        });

        test('the title screen cites Revelation 1:11', async ({ page }) => {
            await expect(page.locator('#verse')).toContainText('Revelation 1:11');
        });

        test('the rules name the seven churches', async ({ page }) => {
            const rules = page.locator('#rules');
            for (const name of ['Ephesus', 'Smyrna', 'Pergamum', 'Thyatira', 'Sardis', 'Philadelphia', 'Laodicea']) {
                await expect(rules).toContainText(name);
            }
        });

        test('CHURCHES lists the seven churches in the order of Revelation 1:11', async ({ page }) => {
            expect(await page.evaluate(() => CHURCHES)).toEqual([
                'Ephesus', 'Smyrna', 'Pergamum', 'Thyatira', 'Sardis', 'Philadelphia', 'Laodicea',
            ]);
        });
    });

    // -----------------------------------------------------------------------
    test.describe('pure helpers', () => {
        test('mulberry32 is deterministic and stays in [0, 1)', async ({ page }) => {
            const out = await page.evaluate(() => {
                const a = mulberry32(42), b = mulberry32(42), c = mulberry32(43);
                const first = [a(), a(), a()];
                const same = [b(), b(), b()];
                const other = [c(), c(), c()];
                return { first, same, other };
            });
            expect(out.first).toEqual(out.same);
            expect(out.first).not.toEqual(out.other);
            for (const v of out.first) {
                expect(v).toBeGreaterThanOrEqual(0);
                expect(v).toBeLessThan(1);
            }
        });

        test('speedFor rises with the level and is capped', async ({ page }) => {
            const out = await page.evaluate(() => [speedFor(1), speedFor(2), speedFor(5), speedFor(50)]);
            expect(out[1]).toBeGreaterThan(out[0]);
            expect(out[2]).toBeGreaterThan(out[1]);
            expect(out[3]).toEqual(out[3]);
            expect(out[3]).toBeLessThanOrEqual(0.4);
            expect(out[0]).toBeGreaterThan(0);
        });

        test('rectsOverlap reports touching and separated rectangles', async ({ page }) => {
            const out = await page.evaluate(() => {
                const a = { x: 0, y: 0, w: 10, h: 10 };
                return {
                    same: rectsOverlap(a, { x: 5, y: 5, w: 10, h: 10 }),
                    right: rectsOverlap(a, { x: 11, y: 0, w: 10, h: 10 }),
                    below: rectsOverlap(a, { x: 0, y: 11, w: 10, h: 10 }),
                };
            });
            expect(out.same).toBe(true);
            expect(out.right).toBe(false);
            expect(out.below).toBe(false);
        });

        test('screenY puts the courier at PLAYER_Y and the road ahead above him', async ({ page }) => {
            const out = await page.evaluate(() => {
                travel = 500;
                return { here: screenY(500), ahead: screenY(700), behind: screenY(300) };
            });
            const playerY = await page.evaluate(() => PLAYER_Y);
            expect(out.here).toBe(playerY);
            expect(out.ahead).toBeLessThan(playerY);
            expect(out.behind).toBeGreaterThan(playerY);
        });

        test('doorRect sits on the street-facing edge, over the middle third', async ({ page }) => {
            const out = await page.evaluate(() => {
                const left = { side: 'left', wy: 1000, kind: 'church' };
                const right = { side: 'right', wy: 1000, kind: 'church' };
                return { left: doorRect(left), right: doorRect(right), h: BUILDING_H, w: DOOR_W, x0: ROAD_X0, x1: ROAD_X1 };
            });
            expect(out.left.x1).toBeCloseTo(out.x0, 5);
            expect(out.left.x1 - out.left.x0).toBeCloseTo(out.w, 5);
            expect(out.right.x0).toBeCloseTo(out.x1, 5);
            expect(out.right.x1 - out.right.x0).toBeCloseTo(out.w, 5);
            expect(out.left.y0).toBeCloseTo(1000 + out.h / 3, 5);
            expect(out.left.y1).toBeCloseTo(1000 + (2 * out.h) / 3, 5);
        });

        test('hitsDoor is true across the doorway and false above or below it', async ({ page }) => {
            const out = await page.evaluate(() => {
                const b = { side: 'left', wy: 1000, kind: 'church' };
                const d = doorRect(b);
                const mid = (d.y0 + d.y1) / 2;
                return {
                    centre: hitsDoor({ x: (d.x0 + d.x1) / 2, wy: mid }, b),
                    above: hitsDoor({ x: (d.x0 + d.x1) / 2, wy: d.y0 - 5 }, b),
                    below: hitsDoor({ x: (d.x0 + d.x1) / 2, wy: d.y1 + 5 }, b),
                    short: hitsDoor({ x: d.x1 + 40, wy: mid }, b),
                };
            });
            expect(out.centre).toBe(true);
            expect(out.above).toBe(false);
            expect(out.below).toBe(false);
            expect(out.short).toBe(false);
        });
    });

    // -----------------------------------------------------------------------
    test.describe('route generation', () => {
        test('a route holds exactly seven churches', async ({ page }) => {
            const n = await page.evaluate(() => buildRoute(1, 7).buildings.filter((b) => b.kind === 'church').length);
            expect(n).toBe(7);
        });

        test('the churches come in the order of Revelation 1:11', async ({ page }) => {
            const names = await page.evaluate(() =>
                buildRoute(1, 11).buildings
                    .filter((b) => b.kind === 'church')
                    .sort((a, b) => a.wy - b.wy)
                    .map((b) => b.name)
            );
            expect(names).toEqual(['Ephesus', 'Smyrna', 'Pergamum', 'Thyatira', 'Sardis', 'Philadelphia', 'Laodicea']);
        });

        test('every building is a house or a church on one side of the street', async ({ page }) => {
            const bad = await page.evaluate(() =>
                buildRoute(2, 3).buildings.filter(
                    (b) => !['house', 'church'].includes(b.kind) || !['left', 'right'].includes(b.side)
                ).length
            );
            expect(bad).toBe(0);
        });

        test('buildings on the same side never overlap', async ({ page }) => {
            const clashes = await page.evaluate(() => {
                const r = buildRoute(1, 99);
                let n = 0;
                for (const side of ['left', 'right']) {
                    const col = r.buildings.filter((b) => b.side === side).sort((a, b) => a.wy - b.wy);
                    for (let i = 1; i < col.length; i++) {
                        if (col[i].wy < col[i - 1].wy + BUILDING_H) n++;
                    }
                }
                return n;
            });
            expect(clashes).toBe(0);
        });

        test('the same seed gives the same route and a different seed does not', async ({ page }) => {
            const out = await page.evaluate(() => ({
                a: JSON.stringify(buildRoute(1, 5)),
                b: JSON.stringify(buildRoute(1, 5)),
                c: JSON.stringify(buildRoute(1, 6)),
            }));
            expect(out.a).toEqual(out.b);
            expect(out.a).not.toEqual(out.c);
        });

        test('later levels put more clutter on the road', async ({ page }) => {
            const out = await page.evaluate(() => [
                buildRoute(1, 8).obstacles.length,
                buildRoute(4, 8).obstacles.length,
            ]);
            expect(out[1]).toBeGreaterThan(out[0]);
        });

        test('clutter and baskets stay between the kerbs', async ({ page }) => {
            const bad = await page.evaluate(() => {
                const r = buildRoute(3, 21);
                const off = (o) => o.x - o.w / 2 < ROAD_X0 || o.x + o.w / 2 > ROAD_X1;
                return r.obstacles.filter(off).length + r.baskets.filter(off).length;
            });
            expect(bad).toBe(0);
        });

        test('a route carries scroll baskets', async ({ page }) => {
            const n = await page.evaluate(() => buildRoute(1, 4).baskets.length);
            expect(n).toBeGreaterThan(0);
        });

        test('the route runs past the last church', async ({ page }) => {
            const out = await page.evaluate(() => {
                const r = buildRoute(1, 13);
                const last = Math.max(...r.buildings.map((b) => b.wy));
                return { length: r.length, last };
            });
            expect(out.length).toBeGreaterThan(out.last);
        });
    });

    // -----------------------------------------------------------------------
    test.describe('starting', () => {
        test('the start button begins the journey', async ({ page }) => {
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => state)).toBe('playing');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('Space starts the journey from the title screen', async ({ page }) => {
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => state)).toBe('playing');
        });

        test('Enter starts the journey from the title screen', async ({ page }) => {
            await page.keyboard.press('Enter');
            expect(await page.evaluate(() => state)).toBe('playing');
        });

        test('starting lays out a route and fills the courier bag', async ({ page }) => {
            const out = await page.evaluate(() => {
                score = 999; lives = 1; delivered = 4;
                startGame();
                return { score, lives, delivered, scrolls, travel, buildings: route.buildings.length };
            });
            expect(out).toMatchObject({ score: 0, lives: 3, delivered: 0, travel: 0 });
            expect(out.scrolls).toBeGreaterThan(0);
            expect(out.buildings).toBeGreaterThan(7);
        });
    });

    // -----------------------------------------------------------------------
    test.describe('the road', () => {
        test('travel advances with time', async ({ page }) => {
            const out = await page.evaluate(() => {
                startGame();
                const before = travel;
                for (let i = 0; i < 10; i++) update(16);
                return { before, after: travel };
            });
            expect(out.before).toBe(0);
            expect(out.after).toBeGreaterThan(0);
        });

        test('the right arrow moves the courier right', async ({ page }) => {
            await page.locator('#btn-start').click();
            const before = await page.evaluate(() => player.x);
            await page.keyboard.down('ArrowRight');
            await page.evaluate(() => { for (let i = 0; i < 10; i++) update(16); });
            await page.keyboard.up('ArrowRight');
            expect(await page.evaluate(() => player.x)).toBeGreaterThan(before);
        });

        test('the left arrow moves the courier left', async ({ page }) => {
            await page.locator('#btn-start').click();
            const before = await page.evaluate(() => player.x);
            await page.keyboard.down('ArrowLeft');
            await page.evaluate(() => { for (let i = 0; i < 10; i++) update(16); });
            await page.keyboard.up('ArrowLeft');
            expect(await page.evaluate(() => player.x)).toBeLessThan(before);
        });

        test('the courier cannot leave the road', async ({ page }) => {
            const out = await page.evaluate(() => {
                startGame();
                player.x = -500; update(16);
                const low = player.x;
                player.x = 5000; update(16);
                return { low, high: player.x, x0: ROAD_X0, x1: ROAD_X1 };
            });
            expect(out.low).toBeGreaterThanOrEqual(out.x0);
            expect(out.high).toBeLessThanOrEqual(out.x1);
        });

        test('nothing moves while the game is idle', async ({ page }) => {
            const after = await page.evaluate(() => { travel = 0; update(100); return travel; });
            expect(after).toBe(0);
        });
    });

    // -----------------------------------------------------------------------
    test.describe('throwing', () => {
        test('a throw spends a scroll and puts one in flight', async ({ page }) => {
            const out = await page.evaluate(() => {
                startGame();
                const before = scrolls;
                const ok = throwScroll('left');
                return { ok, before, after: scrolls, flying: projectiles.length };
            });
            expect(out.ok).toBe(true);
            expect(out.after).toBe(out.before - 1);
            expect(out.flying).toBe(1);
        });

        test('an empty bag cannot throw', async ({ page }) => {
            const out = await page.evaluate(() => {
                startGame();
                scrolls = 0;
                const ok = throwScroll('left');
                return { ok, flying: projectiles.length, scrolls };
            });
            expect(out.ok).toBe(false);
            expect(out.flying).toBe(0);
            expect(out.scrolls).toBe(0);
        });

        test('Z throws to the left and X to the right', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.keyboard.press('z');
            await page.keyboard.press('x');
            const out = await page.evaluate(() => projectiles.map((p) => Math.sign(p.vx)));
            expect(out).toEqual([-1, 1]);
        });

        test('a scroll keeps its place on the road while it crosses the street', async ({ page }) => {
            const out = await page.evaluate(() => {
                startGame();
                throwScroll('right');
                const p = projectiles[0];
                const wy = p.wy, x = p.x;
                for (let i = 0; i < 3; i++) update(16);
                return { wy, keptWy: p.wy, moved: p.x - x };
            });
            expect(out.keptWy).toBe(out.wy);
            expect(out.moved).toBeGreaterThan(0);
        });

        test('a scroll that reaches nothing is dropped from the game', async ({ page }) => {
            const out = await page.evaluate(() => {
                startGame();
                // A stretch of road with nothing beside it.
                route.buildings = [];
                throwScroll('left');
                for (let i = 0; i < 60; i++) update(16);
                return projectiles.length;
            });
            expect(out).toBe(0);
        });

        test('throwing does nothing before the journey starts', async ({ page }) => {
            const out = await page.evaluate(() => ({ ok: throwScroll('left'), flying: projectiles.length }));
            expect(out.ok).toBe(false);
            expect(out.flying).toBe(0);
        });

        test('the scroll count is shown in the HUD', async ({ page }) => {
            await page.locator('#btn-start').click();
            const start = await page.evaluate(() => START_SCROLLS);
            await page.keyboard.press('z');
            await expect(page.locator('#scrolls')).toHaveText(String(start - 1));
        });
    });

    // -----------------------------------------------------------------------
    test.describe('delivering letters', () => {
        test('a scroll through a church doorway delivers the letter', async ({ page }) => {
            await page.locator('#btn-start').click();
            const out = await throwAtDoor(page);
            expect(out.delivered).toBe(1);
            expect(out.targetDelivered).toBe(true);
            const points = await page.evaluate(() => DELIVER_POINTS);
            expect(out.score).toBeGreaterThanOrEqual(points);
        });

        test('the letter count and status name the church', async ({ page }) => {
            await page.locator('#btn-start').click();
            const out = await throwAtDoor(page);
            await expect(page.locator('#letters')).toHaveText('1 / 7');
            await expect(page.locator('#status')).toContainText(out.name);
        });

        test('a church cannot take two letters', async ({ page }) => {
            await page.locator('#btn-start').click();
            await throwAtDoor(page);
            const scoreAfterFirst = await page.evaluate(() => score);
            const out = await throwAtDoor(page);
            expect(out.delivered).toBe(1);
            expect(out.score).toBe(scoreAfterFirst);
        });

        test('a scroll thrown at a house scores nothing', async ({ page }) => {
            await page.locator('#btn-start').click();
            const out = await throwAtDoor(page, { kind: 'house' });
            expect(out.delivered).toBe(0);
            expect(out.score).toBe(0);
        });

        test('a scroll thrown to the wrong side of the street misses', async ({ page }) => {
            await page.locator('#btn-start').click();
            const out = await page.evaluate(() => {
                const church = route.buildings.filter((b) => b.kind === 'church')[0];
                const door = doorRect(church);
                travel = (door.y0 + door.y1) / 2;
                player.x = (ROAD_X0 + ROAD_X1) / 2;
                throwScroll(church.side === 'left' ? 'right' : 'left');
                for (let i = 0; i < 40; i++) update(16);
                return { delivered, score };
            });
            expect(out.delivered).toBe(0);
            expect(out.score).toBe(0);
        });

        test('a throw made too early sails past the doorway', async ({ page }) => {
            await page.locator('#btn-start').click();
            const out = await throwAtDoor(page, { offset: -200 });
            expect(out.delivered).toBe(0);
        });

        test('each delivery is scored once and all seven can be delivered', async ({ page }) => {
            await page.locator('#btn-start').click();
            const out = await page.evaluate(() => {
                const churches = route.buildings.filter((b) => b.kind === 'church');
                route.obstacles = [];   // this test is about delivery, not stumbling
                scrolls = 99;
                for (const c of churches) {
                    const door = doorRect(c);
                    travel = (door.y0 + door.y1) / 2;
                    throwScroll(c.side);
                    for (let i = 0; i < 40; i++) update(16);
                }
                return { delivered, score };
            });
            expect(out.delivered).toBe(7);
            expect(out.score).toBe(7 * (await page.evaluate(() => DELIVER_POINTS)));
        });

        test('a church left behind undelivered is called out as missed', async ({ page }) => {
            await page.locator('#btn-start').click();
            const out = await page.evaluate(() => {
                const church = route.buildings.filter((b) => b.kind === 'church')[0];
                travel = church.wy + BUILDING_H + 10;
                update(16);
                return { missed: !!church.missed, name: church.name, delivered };
            });
            expect(out.missed).toBe(true);
            expect(out.delivered).toBe(0);
            await expect(page.locator('#status')).toContainText(out.name);
        });

        test('a delivered church is never marked missed', async ({ page }) => {
            await page.locator('#btn-start').click();
            const out = await page.evaluate(() => {
                const church = route.buildings.filter((b) => b.kind === 'church')[0];
                const door = doorRect(church);
                travel = (door.y0 + door.y1) / 2;
                throwScroll(church.side);
                for (let i = 0; i < 40; i++) update(16);
                travel = church.wy + BUILDING_H + 50;
                update(16);
                return { missed: !!church.missed, delivered: !!church.delivered };
            });
            expect(out.missed).toBe(false);
            expect(out.delivered).toBe(true);
        });
    });

    // -----------------------------------------------------------------------
    test.describe('scroll baskets', () => {
        test('running over a basket refills the bag', async ({ page }) => {
            await page.locator('#btn-start').click();
            const out = await page.evaluate(() => {
                const basket = route.baskets[0];
                scrolls = 2;
                travel = basket.wy;
                player.x = basket.x;
                update(1);
                return { scrolls, taken: !!basket.taken, add: BASKET_SCROLLS };
            });
            expect(out.taken).toBe(true);
            expect(out.scrolls).toBe(2 + out.add);
        });

        test('a basket is only picked up once', async ({ page }) => {
            await page.locator('#btn-start').click();
            const out = await page.evaluate(() => {
                const basket = route.baskets[0];
                scrolls = 0;
                travel = basket.wy;
                player.x = basket.x;
                update(1);
                const first = scrolls;
                update(1);
                return { first, second: scrolls };
            });
            expect(out.second).toBe(out.first);
        });

        test('the bag never holds more than MAX_SCROLLS', async ({ page }) => {
            await page.locator('#btn-start').click();
            const out = await page.evaluate(() => {
                const basket = route.baskets[0];
                scrolls = MAX_SCROLLS - 1;
                travel = basket.wy;
                player.x = basket.x;
                update(1);
                return { scrolls, max: MAX_SCROLLS };
            });
            expect(out.scrolls).toBe(out.max);
        });
    });

    // -----------------------------------------------------------------------
    test.describe('clutter and lives', () => {
        test('stumbling into clutter costs a life', async ({ page }) => {
            await page.locator('#btn-start').click();
            const out = await page.evaluate(() => {
                const obs = route.obstacles[0];
                travel = obs.wy;
                player.x = obs.x;
                update(1);
                return { lives, x: player.x, mid: (ROAD_X0 + ROAD_X1) / 2 };
            });
            expect(out.lives).toBe(2);
            expect(out.x).toBeCloseTo(out.mid, 5);
            await expect(page.locator('#lives')).toHaveText('2');
            await expect(page.locator('#status')).toContainText(/stumble/i);
        });

        test('one piece of clutter cannot take two lives', async ({ page }) => {
            await page.locator('#btn-start').click();
            const lives = await page.evaluate(() => {
                const obs = route.obstacles[0];
                travel = obs.wy;
                player.x = obs.x;
                update(1);
                player.x = obs.x;
                update(1);
                return lives;
            });
            expect(lives).toBe(2);
        });

        test('the grace period runs out', async ({ page }) => {
            const out = await page.evaluate(() => {
                startGame();
                route.obstacles = [];
                grace = GRACE_MS;
                for (let i = 0; i < 200; i++) update(16);
                return grace;
            });
            expect(out).toBe(0);
        });

        test('losing the last life ends the journey', async ({ page }) => {
            await page.locator('#btn-start').click();
            const out = await page.evaluate(() => {
                lives = 1;
                const obs = route.obstacles[0];
                travel = obs.wy;
                player.x = obs.x;
                update(1);
                return { state, lives };
            });
            expect(out.state).toBe('over');
            expect(out.lives).toBe(0);
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText(/journey|over/i);
        });

        test('the best score is kept after a game', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => { score = 450; endGame(); });
            await expect(page.locator('#best')).toHaveText('450');
            expect(await page.evaluate(() => localStorage.getItem('seven-letters-best'))).toBe('450');
        });

        test('the best score survives a reload', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => { score = 320; endGame(); });
            await page.reload();
            await expect(page.locator('#best')).toHaveText('320');
        });

        test('a lower score does not replace the best', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => { score = 500; endGame(); startGame(); score = 100; endGame(); });
            await expect(page.locator('#best')).toHaveText('500');
        });

        test('the journey can be restarted after it ends', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => { lives = 1; score = 70; endGame(); });
            await page.locator('#btn-start').click();
            const out = await page.evaluate(() => ({ state, score, lives, level }));
            expect(out).toMatchObject({ state: 'playing', score: 0, lives: 3, level: 1 });
        });
    });

    // -----------------------------------------------------------------------
    test.describe('finishing a route', () => {
        test('reaching the end of the road finishes the route', async ({ page }) => {
            await page.locator('#btn-start').click();
            const out = await page.evaluate(() => {
                travel = route.length + 1;
                update(1);
                return { state, score, bonus: ROUTE_BONUS };
            });
            expect(out.state).toBe('route-done');
            expect(out.score).toBe(out.bonus);
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('delivering all seven earns the extra blessing', async ({ page }) => {
            await page.locator('#btn-start').click();
            const out = await page.evaluate(() => {
                delivered = 7;
                travel = route.length + 1;
                update(1);
                return { score, bonus: ROUTE_BONUS, all: ALL_SEVEN_BONUS };
            });
            expect(out.score).toBe(out.bonus + out.all);
        });

        test('the next route is faster and starts fresh', async ({ page }) => {
            await page.locator('#btn-start').click();
            const out = await page.evaluate(() => {
                score = 1000; delivered = 3; scrolls = 1;
                const firstRoute = JSON.stringify(route.buildings.map((b) => b.wy));
                travel = route.length + 1;
                update(1);
                nextLevel();
                return {
                    level, state, score, delivered, travel, scrolls,
                    sameRoute: firstRoute === JSON.stringify(route.buildings.map((b) => b.wy)),
                    speedUp: speedFor(2) > speedFor(1),
                };
            });
            expect(out.level).toBe(2);
            expect(out.state).toBe('playing');
            expect(out.score).toBeGreaterThanOrEqual(1000);
            expect(out.delivered).toBe(0);
            expect(out.travel).toBe(0);
            expect(out.scrolls).toBeGreaterThan(1);
            expect(out.sameRoute).toBe(false);
            expect(out.speedUp).toBe(true);
            await expect(page.locator('#level')).toHaveText('2');
        });

        test('lives carry over into the next route', async ({ page }) => {
            await page.locator('#btn-start').click();
            const lives = await page.evaluate(() => {
                lives = 2;
                travel = route.length + 1;
                update(1);
                nextLevel();
                return lives;
            });
            expect(lives).toBe(2);
        });

        test('the start button carries on to the next route', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => { travel = route.length + 1; update(1); });
            await page.locator('#btn-start').click();
            const out = await page.evaluate(() => ({ state, level }));
            expect(out).toMatchObject({ state: 'playing', level: 2 });
        });

        test('a forced seed makes a route reproducible', async ({ page }) => {
            const out = await page.evaluate(() => {
                forcedSeed = 1234; startGame();
                const a = JSON.stringify(route);
                forcedSeed = 1234; startGame();
                return { same: a === JSON.stringify(route) };
            });
            expect(out.same).toBe(true);
        });
    });

    // -----------------------------------------------------------------------
    test.describe('pausing', () => {
        test('P pauses and resumes', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.keyboard.press('p');
            expect(await page.evaluate(() => state)).toBe('paused');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await page.keyboard.press('p');
            expect(await page.evaluate(() => state)).toBe('playing');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('Escape pauses', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.keyboard.press('Escape');
            expect(await page.evaluate(() => state)).toBe('paused');
        });

        test('the road stands still while paused', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.keyboard.press('p');
            const out = await page.evaluate(() => {
                const before = travel;
                for (let i = 0; i < 20; i++) update(16);
                return { before, after: travel };
            });
            expect(out.after).toBe(out.before);
        });
    });

    // -----------------------------------------------------------------------
    test.describe('on-screen buttons', () => {
        test('the move buttons steer the courier', async ({ page }) => {
            await page.locator('#btn-start').click();
            const start = await page.evaluate(() => player.x);
            await page.locator('#btn-right').dispatchEvent('pointerdown');
            await page.evaluate(() => { for (let i = 0; i < 10; i++) update(16); });
            await page.locator('#btn-right').dispatchEvent('pointerup');
            const right = await page.evaluate(() => player.x);
            expect(right).toBeGreaterThan(start);

            await page.locator('#btn-left').dispatchEvent('pointerdown');
            await page.evaluate(() => { for (let i = 0; i < 10; i++) update(16); });
            await page.locator('#btn-left').dispatchEvent('pointerup');
            expect(await page.evaluate(() => player.x)).toBeLessThan(right);
        });

        test('the pad does not steer while the game is paused', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.keyboard.press('p');
            await page.locator('#btn-right').dispatchEvent('pointerdown');
            expect(await page.evaluate(() => keys.right)).toBe(false);
        });

        test('the throw buttons throw to each side', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.locator('#btn-throw-left').dispatchEvent('pointerdown');
            await page.locator('#btn-throw-right').dispatchEvent('pointerdown');
            expect(await page.evaluate(() => projectiles.map((p) => Math.sign(p.vx)))).toEqual([-1, 1]);
        });
    });

    // -----------------------------------------------------------------------
    test.describe('robustness', () => {
        test('a run of the game logs no console errors', async ({ page }) => {
            const errors = [];
            page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
            page.on('pageerror', (e) => errors.push(e.message));
            await page.locator('#btn-start').click();
            await page.keyboard.press('z');
            await page.keyboard.press('x');
            await page.evaluate(() => { for (let i = 0; i < 400; i++) update(16); });
            await page.waitForTimeout(300);
            expect(errors).toEqual([]);
        });

        test('held keys are let go when the window loses focus', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.keyboard.down('ArrowRight');
            expect(await page.evaluate(() => keys.right)).toBe(true);
            await page.evaluate(() => window.dispatchEvent(new Event('blur')));
            expect(await page.evaluate(() => keys.right)).toBe(false);
        });

        test('a fresh journey starts with no key held', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.keyboard.down('ArrowLeft');
            const out = await page.evaluate(() => { startGame(); return { left: keys.left, right: keys.right }; });
            await page.keyboard.up('ArrowLeft');
            expect(out).toEqual({ left: false, right: false });
        });

        test('the simulation survives a very long route', async ({ page }) => {
            const out = await page.evaluate(() => {
                startGame();
                for (let i = 0; i < 4000; i++) update(16);
                return { state, travel: Number.isFinite(travel) };
            });
            expect(out.travel).toBe(true);
            expect(['playing', 'route-done', 'over']).toContain(out.state);
        });

        test('the canvas is actually painted', async ({ page }) => {
            await page.locator('#btn-start').click();
            const painted = await page.evaluate(() => {
                draw();
                const data = ctx.getImageData(0, 0, WIDTH, HEIGHT).data;
                let lit = 0;
                for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] > 30) lit++;
                return lit;
            });
            expect(painted).toBeGreaterThan(1000);
        });
    });
});
