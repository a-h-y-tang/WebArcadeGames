// The twelve stretches, the new hazards, the bug fixes and the board that fits
// the window. The basic flight rules are covered by cavern-raider.spec.js.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

test.beforeEach(async ({ page }) => {
    await page.goto(GAME_URL);
    await page.evaluate(() => {
        window.CENTRE = () => {
            const wx = world.scrollX + ship.x;
            ship.y = (ceilingAt(wx) + floorAt(wx)) / 2;
        };
        // Stops the real animation loop, so only the test moves the game on.
        window.FREEZE = () => { window.requestAnimationFrame = () => 0; };
        // The last crash of the run.
        window.LOSE = () => { lives = 1; ship.y = ceilingAt(world.scrollX + ship.x) + 1; step(0.01); };
    });
});

test.describe('twelve stretches', () => {
    test('there are twelve, each named, and together they are 1,200 cubits', async ({ page }) => {
        const r = await page.evaluate(() => ({
            names: new Set(STAGES.map((s) => s.name)).size,
            notes: STAGES.every((s) => s.note.length > 0),
            cubits: STAGES.length * LEVEL_DIST / CUBIT,
            speeds: STAGES.map((s) => s.speed),
        }));
        expect(r.names).toBe(12);
        expect(r.notes).toBe(true);
        expect(r.cubits).toBe(1200);
        expect([...r.speeds].sort((a, b) => a - b)).toEqual(r.speeds);
    });

    test('the tunnel is the same on every run, so it can be learned', async ({ page }) => {
        const r = await page.evaluate(() => {
            const read = () => { startGame(0); return JSON.stringify([300, 900, 2000].map((i) => terrainColumn(i))); };
            return read() === read();
        });
        expect(r).toBe(true);
    });

    test('the walls never jump, even where one stretch meets the next', async ({ page }) => {
        const worst = await page.evaluate(() => {
            startGame(0);
            let w = 0;
            for (let i = 1; i < 2600; i++) {
                for (const k of ['ceiling', 'floor']) w = Math.max(w, Math.abs(terrainColumn(i)[k] - terrainColumn(i - 1)[k]));
            }
            return w;
        });
        expect(worst).toBeLessThan(18);
    });

    test('every stretch opens with a safe chamber and nothing standing in it', async ({ page }) => {
        const r = await page.evaluate(() => STAGES.map((_, k) => {
            startGame(k);
            const cols = [];
            for (let i = 0; i < 24; i++) { const c = terrainColumn(k * 200 + i); cols.push(c.floor - c.ceiling); }
            return { gap: Math.min(...cols), near: entities.filter((e) => e.x < world.scrollX + 360).length, level, alive: ship.alive };
        }));
        r.forEach((s, k) => {
            expect(s.gap).toBeGreaterThanOrEqual(200);
            expect(s.near).toBe(0);
            expect(s.level).toBe(k + 1);
        });
    });

    test('every stretch has lamps enough to refill the oil it burns', async ({ page }) => {
        const r = await page.evaluate(() => STAGES.map((s, k) => {
            startGame(k);
            world.scrollX = (k + 1) * LEVEL_DIST - CANVAS_W - 121;
            spawnAhead();
            const lamps = entities.filter((e) => e.type === 'fuel').length;
            return lamps * FUEL_BONUS / (LEVEL_DIST / s.speed * s.burn);
        }));
        for (const supply of r) expect(supply).toBeGreaterThan(1.1);
    });

    test('clearing a stretch pays a bonus, names the next and remembers it', async ({ page }) => {
        const r = await page.evaluate(() => {
            FREEZE();
            startGame(0);
            world.scrollX = LEVEL_DIST - 0.1;
            entities.length = 0;
            CENTRE();
            const before = killScore;
            step(0.01);
            return { gain: killScore - before, level, banner: bannerText, caption: document.getElementById('caption').textContent,
                saved: localStorage.getItem('cavern-raider-reached') };
        });
        expect(r.level).toBe(2);
        expect(r.gain).toBeGreaterThanOrEqual(100);
        expect(r.banner).toContain(await page.evaluate(() => STAGES[1].name));
        expect(r.caption).toContain(await page.evaluate(() => STAGES[1].name));
        expect(r.saved).toBe('2');
    });

    test('a spare lamp is given at the fifth and ninth stretches', async ({ page }) => {
        const r = await page.evaluate(() => {
            FREEZE();
            return [2, 3, 4, 7].map((k) => {
                startGame(k);
                world.scrollX = (k + 1) * LEVEL_DIST - 0.1;
                CENTRE();
                step(0.01);
                return lives;
            });
        });
        expect(r).toEqual([3, 4, 3, 4]);
    });

    test('coming out at the pool wins, banks the score and stops the game', async ({ page }) => {
        const r = await page.evaluate(() => {
            FREEZE();
            startGame(11);
            world.scrollX = 12 * LEVEL_DIST - 0.1;
            CENTRE();
            step(0.01);
            return { state, title: overlayTitle.textContent, shown: overlay.classList.contains('visible'), best, score, level: levelEl.textContent };
        });
        expect(r.state).toBe('won');
        expect(r.title).toMatch(/siloam/i);
        expect(r.shown).toBe(true);
        expect(r.best).toBe(r.score);
        expect(r.score).toBeGreaterThan(0);
        expect(r.level).toBe('12');
    });

    test('starting further in does not pay for cubits never flown', async ({ page }) => {
        expect(await page.evaluate(() => { startGame(8); step(0.01); return score; })).toBeLessThan(3);
    });

    test('Without End goes on past the pool and differs each time', async ({ page }) => {
        const r = await page.evaluate(() => {
            FREEZE();
            startGame(ENDLESS);
            const a = terrainColumn(500).centre;
            world.scrollX = 13 * LEVEL_DIST;
            CENTRE();
            step(0.01);
            const speed = scrollSpeed();
            const st = state;
            startGame(ENDLESS);
            return { st, speed, differs: terrainColumn(500).centre !== a };
        });
        expect(r.st).toBe('running');
        expect(r.speed).toBeGreaterThan(250);
        expect(r.differs).toBe(true);
    });
});

test.describe('choosing a stretch', () => {
    test('only stretches already reached can be chosen, plus Without End', async ({ page }) => {
        await expect(page.locator('#pick-name')).toContainText('The Gihon Spring');
        await page.click('#btn-next');
        await expect(page.locator('#pick-name')).toContainText('Without End');
        await expect(page.locator('#btn-next')).toBeDisabled();
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#pick-name')).toContainText('The Gihon Spring');
        await expect(page.locator('#btn-prev')).toBeDisabled();
    });

    test('a returning player is offered the furthest stretch', async ({ page }) => {
        await page.evaluate(() => localStorage.setItem('cavern-raider-reached', '4'));
        await page.reload();
        await expect(page.locator('#pick-name')).toContainText(await page.evaluate(() => STAGES[3].name));
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => level)).toBe(4);
    });

    test('nonsense in storage is ignored', async ({ page }) => {
        for (const v of ['99', '-3', 'abc']) {
            await page.evaluate((x) => localStorage.setItem('cavern-raider-reached', x), v);
            await page.reload();
            const n = await page.evaluate(() => reached);
            expect(n).toBeGreaterThanOrEqual(1);
            expect(n).toBeLessThanOrEqual(12);
        }
    });

    test('the caption follows the choice', async ({ page }) => {
        await page.evaluate(() => localStorage.setItem('cavern-raider-reached', '4'));
        await page.reload();
        const name = (i) => page.evaluate((k) => STAGES[k].name, i);
        await expect(page.locator('#caption')).toContainText(await name(3));
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#caption')).toContainText(await name(2));
    });

    test('Without End never promises the pool', async ({ page }) => {
        const r = await page.evaluate(() => {
            FREEZE();
            startGame(ENDLESS);
            world.scrollX = 12 * LEVEL_DIST - 0.1;
            level = 12;
            CENTRE();
            step(0.01);
            return { banner: bannerText, caption: document.getElementById('caption').textContent, level };
        });
        expect(r.level).toBe(13);
        expect(r.banner).toContain('13');
        expect(r.banner + r.caption).not.toMatch(/siloam|daylight/i);
        expect(r.caption).toContain('Without End');
    });

    test('after a loss the stretch you fell in is offered', async ({ page }) => {
        await page.evaluate(() => { startGame(0); world.scrollX = 2 * LEVEL_DIST + 5; CENTRE(); step(0.01); LOSE(); });
        await expect(page.locator('#pick-name')).toContainText(await page.evaluate(() => STAGES[2].name));
    });

    test('the pause screen can go back to the start screen, keeping the best', async ({ page }) => {
        await page.evaluate(() => { startGame(0); killScore = 500; step(0.01); togglePause(); });
        await expect(page.locator('#picker')).toBeHidden();
        await page.click('#btn-quit');
        expect(await page.evaluate(() => state)).toBe('idle');
        expect(await page.evaluate(() => best)).toBeGreaterThanOrEqual(500);
        await expect(page.locator('#picker')).toBeVisible();
    });
});

test.describe('loose stones', () => {
    const drop = (page, dx) => page.evaluate((d) => {
        FREEZE();
        startGame(0);
        CENTRE();
        entities.length = 0;
        entities.push(makeEntity('stone', world.scrollX + ship.x + d));
        const y0 = entities[0].y;
        const roof = ceilingAt(entities[0].x);
        for (let i = 0; i < 40; i++) { step(1 / 60); CENTRE(); }
        return { roof, y0, h: 0, fell: entities.length ? entities[0].y - y0 : 999 };
    }, dx);

    test('one hangs from the roof and falls as you come near', async ({ page }) => {
        const r = await drop(page, 220);
        expect(r.y0).toBeGreaterThan(r.roof);
        expect(r.fell).toBeGreaterThan(10);
    });

    test('a distant one stays put', async ({ page }) => {
        expect((await drop(page, 600)).fell).toBe(0);
    });

    test('light breaks it up for points, and touching it costs a lamp', async ({ page }) => {
        const r = await page.evaluate(() => {
            FREEZE();
            startGame(0);
            CENTRE();
            entities.length = 0;
            const e = makeEntity('stone', world.scrollX + ship.x + 60);
            entities.push(e);
            fire();
            bullets[0].x = e.x;
            bullets[0].y = e.y - 5;
            step(0.001);
            const gain = killScore;
            const f = makeEntity('stone', world.scrollX + ship.x);
            f.y = ship.y + 5;
            entities.push(f);
            step(0.001);
            return { gain, broken: !e.alive, lives };
        });
        expect(r.broken).toBe(true);
        expect(r.gain).toBeGreaterThan(0);
        expect(r.lives).toBe(2);
    });
});

test.describe('bug fixes', () => {
    test('the rock you see is the rock you hit, between columns too', async ({ page }) => {
        const r = await page.evaluate(() => {
            setSeed(5);
            const a = terrainColumn(40), b = terrainColumn(41);
            const wx = 40.5 * COL_W;
            return [ceilingAt(wx) - (a.ceiling + b.ceiling) / 2, floorAt(wx) - (a.floor + b.floor) / 2];
        });
        expect(r[0]).toBeCloseTo(0, 6);
        expect(r[1]).toBeCloseTo(0, 6);
    });

    test('a spike of rock between nose and tail still counts', async ({ page }) => {
        const r = await page.evaluate(() => {
            FREEZE();
            startGame(0);
            CENTRE();
            const i = Math.ceil((shipBox().l + 3) / COL_W);
            terrainColumn(i).ceiling = ship.y;
            return hitsCave();
        });
        expect(r).toBe(true);
    });

    test('a direction held through a crash still works afterwards', async ({ page }) => {
        await page.evaluate(() => { FREEZE(); startGame(0); });
        await page.keyboard.down('ArrowUp');
        const dir = await page.evaluate(() => { crash(); for (let i = 0; i < 90; i++) step(0.016); return [ship.alive, ship.dirY]; });
        await page.keyboard.up('ArrowUp');
        expect(dir).toEqual([true, -1]);
        expect(await page.evaluate(() => ship.dirY)).toBe(0);
    });

    test('Shift pressed half way through does not leave a key stuck', async ({ page }) => {
        await page.evaluate(() => { FREEZE(); startGame(0); });
        await page.keyboard.down('w');
        await page.keyboard.down('Shift');
        await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keyup', { key: 'W', code: 'KeyW' })));
        expect(await page.evaluate(() => ship.dirY)).toBe(0);
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        const r = await page.evaluate(() => {
            FREEZE();
            startGame(0);
            const send = (key) => {
                const e = new KeyboardEvent('keydown', { key, ctrlKey: true, cancelable: true });
                window.dispatchEvent(e);
                return e.defaultPrevented;
            };
            return [send('s'), send('p'), send('d'), ship.dirY, ship.dirX, state];
        });
        expect(r).toEqual([false, false, false, 0, 0, 'running']);
    });

    test('holding the beam keeps shining without keyboard repeat', async ({ page }) => {
        await page.evaluate(() => { FREEZE(); startGame(0); });
        await page.keyboard.down(' ');
        const n = await page.evaluate(() => { for (let i = 0; i < 30; i++) { step(1 / 60); CENTRE(); } return bullets.length; });
        expect(n).toBeGreaterThanOrEqual(3);
        await page.keyboard.up(' ');
        const after = await page.evaluate(() => { bullets.length = 0; for (let i = 0; i < 30; i++) { step(1 / 60); CENTRE(); } return bullets.length; });
        expect(after).toBe(0);
    });

    test('a beam key held or mashed at the end does not skip the result', async ({ page }) => {
        await page.evaluate(() => { FREEZE(); startGame(0); LOSE(); });
        await page.keyboard.press(' ');
        expect(await page.evaluate(() => state)).toBe('over');
        await page.waitForTimeout(700);
        await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', repeat: true })));
        expect(await page.evaluate(() => state)).toBe('over');
        await page.keyboard.press(' ');
        expect(await page.evaluate(() => state)).toBe('running');
    });

    test('hiding the page pauses', async ({ page }) => {
        const s = await page.evaluate(() => {
            startGame(0);
            Object.defineProperty(document, 'hidden', { value: true, configurable: true });
            document.dispatchEvent(new Event('visibilitychange'));
            return state;
        });
        expect(s).toBe('paused');
    });

    test('leaving mid-run keeps the best score', async ({ page }) => {
        await page.evaluate(() => { FREEZE(); startGame(0); killScore = 900; step(0.01); });
        await page.reload();
        expect(await page.evaluate(() => best)).toBeGreaterThanOrEqual(900);
    });

    test('a fresh lamp has a moment of grace from bats already close', async ({ page }) => {
        const r = await page.evaluate(() => {
            FREEZE();
            startGame(0);
            crash();
            for (let i = 0; i < 76; i++) step(0.016);
            const alive = ship.alive;
            entities.length = 0;
            const hit = () => { const e = makeEntity('rocket', world.scrollX + ship.x); e.y = ship.y + 8; entities.push(e); step(0.001); };
            hit();
            const during = ship.alive;
            graceTimer = 0;
            hit();
            return [alive, during, ship.alive];
        });
        expect(r).toEqual([true, true, false]);
    });

    test('Space on the pause screen resumes', async ({ page }) => {
        await page.evaluate(() => startGame(0));
        await page.keyboard.press('Escape');
        expect(await page.evaluate(() => state)).toBe('paused');
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => state)).toBe('running');
    });

    test('the game loads when storage is blocked', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await page.reload();
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => state)).toBe('running');
        expect(errors).toEqual([]);
    });
});

test.describe('fits any screen', () => {
    for (const [w, h] of [[1920, 1080], [1280, 720], [1024, 768], [800, 500], [480, 700], [320, 480]]) {
        test(`${w}x${h} shows the whole game without scrolling`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            await page.waitForTimeout(150);
            for (const running of [false, true]) {
                if (running) await page.evaluate(() => startGame(0));
                const r = await page.evaluate(() => {
                    const c = canvas.getBoundingClientRect();
                    return { l: c.left, r: c.right, t: c.top, b: c.bottom, ratio: c.width / c.height, w: c.width,
                        sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
                        spill: overlay.scrollHeight - overlay.clientHeight };
                });
                expect(r.sw).toBeLessThanOrEqual(w);
                expect(r.sh).toBeLessThanOrEqual(h);
                expect(r.l).toBeGreaterThanOrEqual(0);
                expect(r.b).toBeLessThanOrEqual(h);
                expect(r.ratio).toBeCloseTo(720 / 440, 1);
                expect(r.w).toBeGreaterThan(Math.min(w * 0.85, h * 0.95, 900));
                if (!running) await page.evaluate(() => movePick(1));      // the longest note
                if (!running) expect(await page.evaluate(() => overlay.scrollHeight - overlay.clientHeight)).toBeLessThanOrEqual(0);
                if (!running) expect(r.spill).toBeLessThanOrEqual(0);
            }
        });
    }

    test('dragging on the board leads the dove, no faster than it can fly', async ({ page }) => {
        await page.evaluate(() => { FREEZE(); startGame(0); });
        const box = await page.locator('#canvas').boundingBox();
        await page.mouse.move(box.x + 300, box.y + 200);
        await page.mouse.down();
        await page.mouse.move(box.x + 300, box.y + 160);
        const r = await page.evaluate(() => {
            const y0 = ship.y;
            step(0.1);
            const first = y0 - ship.y;
            return { first, max: SHIP_SPEED_Y * 0.1 + 0.01 };
        });
        expect(r.first).toBeGreaterThan(5);
        expect(r.first).toBeLessThanOrEqual(r.max);
        await page.mouse.up();
        const drift = await page.evaluate(() => { const y = ship.y; step(0.1); return Math.abs(ship.y - y); });
        expect(drift).toBe(0);
    });
});

// A simple pilot that looks about half a second ahead. It shows that every
// stretch can be flown at the speeds and with the hazards it really has.
test.describe('every stretch can be finished', () => {
    for (let k = 0; k < 12; k++) {
        test(`stretch ${k + 1}`, async ({ page }) => {
            test.setTimeout(60_000);
            const r = await page.evaluate((from) => {
                FREEZE();
                startGame(from);
                const T = 0.12, PLY = 5;
                // Worst clearance of a position `t` seconds from now, or -1 for a crash.
                const clear = (y, t) => {
                    const wx = world.scrollX + scrollSpeed() * t + ship.x;
                    let c = Infinity;
                    for (const dx of [-18, -9, 0, 9, 18]) {
                        c = Math.min(c, y - 9 - ceilingAt(wx + dx), floorAt(wx + dx) - y - 9);
                    }
                    for (const e of entities) {
                        if (!e.alive) continue;
                        let ex = e.x, ey = e.y;
                        if (e.type === 'rocket' && e.launched) { ex += e.vx * t; ey += e.vy * t - 11 * t * t; }
                        if (e.type === 'stone' && e.launched) { const f = Math.max(0, t - e.wait); ey += e.vy * f + STONE_GRAVITY * f * f / 2; }
                        if (Math.abs(ex - wx) < 34 && y + 13 > ey - e.h && y - 13 < ey) return -1;
                    }
                    return c;
                };
                const search = (y, t, ply) => {
                    if (!ply) return { v: 0, d: 0 };
                    let bestV = -Infinity, bestD = 0;
                    for (const d of [0, -1, 1]) {
                        const y2 = y + d * SHIP_SPEED_Y * T;
                        const c = Math.min(clear(y + d * SHIP_SPEED_Y * T / 2, t + T / 2), clear(y2, t + T));
                        const v = c <= 0 ? -1000 * ply : Math.min(c, 45) - Math.abs(d) * 2 + search(y2, t + T, ply - 1).v;
                        if (v > bestV) { bestV = v; bestD = d; }
                    }
                    return { v: bestV, d: bestD };
                };
                let guard = 0;
                while (state === 'running' && level === from + 1 && guard++ < 4000) {
                    steer(0, search(ship.y, 0, PLY).d);
                    fire();
                    dropBomb();
                    step(T / 2);
                }
                return { state, level, lives };
            }, k);
            expect(r.state).toBe(k === 11 ? 'won' : 'running');
            expect(r.lives).toBeGreaterThanOrEqual(2);
        });
    }
});
