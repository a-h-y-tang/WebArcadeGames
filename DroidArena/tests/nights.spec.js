const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

test.beforeEach(async ({ page }) => { await page.goto(GAME_URL); });


test.describe('twelve nights', () => {
    test('there are twelve, each with its own name and verse', async ({ page }) => {
        const n = await page.evaluate(() => NIGHTS.map((x) => ({ name: x.name, verse: x.verse })));
        expect(n).toHaveLength(12);
        expect(new Set(n.map((x) => x.name)).size).toBe(12);
        for (const x of n) expect(x.verse).toMatch(/^Psalm 23:[1-6]$/);
    });

    test('a lion comes on nights 4, 8 and 12, stronger each time', async ({ page }) => {
        const hp = await page.evaluate(() => {
            startGame();
            return NIGHTS.map((_, i) => {
                loadNight(i + 1);
                const l = enemies.find((e) => e.type === 'lion');
                return l ? l.hp : 0;
            });
        });
        expect(hp.map((h) => h > 0)).toEqual([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1].map(Boolean));
        expect(hp[7]).toBeGreaterThan(hp[3]);
        expect(hp[11]).toBeGreaterThan(hp[7]);
    });

    test('rocks and pools leave room to walk, and keep clear of the centre', async ({ page }) => {
        const bad = await page.evaluate(() => {
            const out = [];
            const need = 2 * BEAR_R + 6;
            NIGHTS.forEach((n, i) => n.features.forEach((f, a) => {
                const edge = Math.min(f.x, f.y, FIELD_W - f.x, FIELD_H - f.y) - f.r - WALL;
                if (edge < need) out.push(`${i + 1}:${a} wall ${edge}`);
                if (Math.hypot(f.x - FIELD_W / 2, f.y - FIELD_H / 2) - f.r < 50) out.push(`${i + 1}:${a} centre`);
                n.features.slice(a + 1).forEach((g, b) => {
                    const gap = Math.hypot(f.x - g.x, f.y - g.y) - f.r - g.r;
                    if (gap < need) out.push(`${i + 1}:${a}-${a + 1 + b} gap ${gap}`);
                });
            }));
            return out;
        });
        expect(bad).toEqual([]);
    });

    test('nothing starts inside a rock or a pool', async ({ page }) => {
        const worst = await page.evaluate(() => {
            startGame();
            let w = Infinity;
            for (let k = 0; k < 5; k++) for (let n = 1; n <= 12; n++) {
                loadNight(n);
                for (const e of enemies.concat(lambs)) for (const f of features) {
                    w = Math.min(w, Math.hypot(e.x - f.x, e.y - f.y) - f.r);
                }
            }
            return w;
        });
        expect(worst).toBeGreaterThan(0);
    });

    test('raiders hold still while the name of the night is shown', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame();
            const at = enemies.map((e) => [e.x, e.y]);
            step(1 / 60);
            const still = enemies.every((e, i) => e.x === at[i][0] && e.y === at[i][1]);
            for (let i = 0; i < 150; i++) step(1 / 60);
            return { still, moved: enemies.some((e, i) => !at[i] || e.x !== at[i][0]) };
        });
        expect(r).toEqual({ still: true, moved: true });
    });

    test('driving off the last raider of night 12 wins', async ({ page }) => {
        await page.evaluate(() => {
            startGame(12);
            clearEntities();
            for (let i = 0; i < 180; i++) step(1 / 60);
        });
        expect(await page.evaluate(() => state)).toBe('won');
        await expect(page.locator('#overlay-title')).toContainText(/safe/i);
        await expect(page.locator('#overlay-sub')).toContainText('1 Samuel 17:37');
    });

    test('the Long Watch goes on past twelve', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame('long');
            night = 12;
            clearEntities();
            for (let i = 0; i < 180; i++) step(1 / 60);
            return { state, night, n: enemies.length };
        });
        expect(r.state).toBe('running');
        expect(r.night).toBe(13);
        expect(r.n).toBeGreaterThan(0);
        await expect(page.locator('#night')).toHaveText('13');
    });

    test('every raider can reach David: a still player is caught on every night', async ({ page }) => {
        test.setTimeout(30000);
        const far = await page.evaluate(() => {
            const out = [];
            for (let n = 1; n <= 12; n++) {
                startGame(n);
                introTimer = 0;
                enemies.splice(0, enemies.length, ...enemies.filter((e) => e.type === 'wolf'));
                player.invuln = 1e9;
                for (let i = 0; i < 60 * 25; i++) step(1 / 60);
                for (const e of enemies) {
                    if (Math.hypot(e.x - player.x, e.y - player.y) > 40) out.push([n, e.x, e.y]);
                }
            }
            return out;
        });
        expect(far).toEqual([]);
    });
});

test.describe('rocks and pools', () => {
    test('a rock stops David and stones; a pool stops only David', async ({ page }) => {
        const r = await page.evaluate(() => {
            const run = (kind) => {
                startGame(); clearEntities(); spawnWolf(600, 460); player.invuln = 1e9;
                features.push({ kind, x: player.x + 80, y: player.y, r: 30 });
                setAim(1, 0); setMove(1, 0.0001);
                let maxStone = 0, nearest = 999;
                for (let i = 0; i < 20; i++) {
                    step(1 / 60);
                    for (const s of stones) maxStone = Math.max(maxStone, s.x);
                    nearest = Math.min(nearest, Math.hypot(player.x - features[0].x, player.y - features[0].y));
                }
                setAim(0, 0); setMove(0, 0);
                return { crossed: maxStone > features[0].x, nearest };
            };
            return { rock: run('rock'), pool: run('pool'), touch: 30 + PLAYER_R };
        });
        expect(r.rock.crossed).toBe(false);
        expect(r.pool.crossed).toBe(true);
        expect(r.rock.nearest).toBeGreaterThanOrEqual(r.touch - 0.01);
        expect(r.pool.nearest).toBeGreaterThanOrEqual(r.touch - 0.01);
    });

    test('a thief cannot hit David through a rock', async ({ page }) => {
        const l = await page.evaluate(() => {
            startGame(); clearEntities(); player.invuln = 0;
            features.push({ kind: 'rock', x: player.x + 60, y: player.y, r: 30 });
            spawnWolf(30, 30).stuck = true;
            thrown.push({ x: player.x + 140, y: player.y, vx: -165, vy: 0 });
            for (let i = 0; i < 60; i++) step(1 / 60);
            return { lives, thrown: thrown.length };
        });
        expect(l).toEqual({ lives: 3, thrown: 0 });
    });
});

test.describe('the bear', () => {
    test('takes a lamb and carries it to the edge of the field, where it is lost', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(); clearEntities(); player.invuln = 1e9; score = 0;
            const b = spawnBear(120, 200);
            spawnLamb(122, 200);
            spawnThief(600, 440).fireTimer = 1e9;
            step(1 / 60);
            const taken = !!b.lamb, loose = lambs.length;
            for (let i = 0; i < 60 * 12 && b.lamb; i++) step(1 / 60);
            return { taken, loose, still: !!b.lamb, lost: lambsLost, score };
        });
        expect(r).toEqual({ taken: true, loose: 0, still: false, lost: 1, score: 0 });
    });

    test('drops the lamb after enough stones, for a bonus', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(); clearEntities(); player.invuln = 1e9; score = 0;
            spawnThief(60, 60).fireTimer = 1e9;
            const b = spawnBear(player.x + 80, player.y);
            spawnLamb(b.x, b.y);
            step(1 / 60);
            const had = !!b.lamb;
            setAim(1, 0);
            for (let i = 0; i < 60; i++) { step(1 / 60); if (!b.lamb) break; }
            return { had, has: !!b.lamb, loose: lambs.length, score, bonus: SCORE_DELIVER, lost: lambsLost };
        });
        expect(r.had).toBe(true);
        expect(r.has).toBe(false);
        expect(r.loose).toBe(1);
        expect(r.score).toBe(r.bonus);
        expect(r.lost).toBe(0);
    });

    test('is not caught against the wall for good', async ({ page }) => {
        const away = await page.evaluate(() => {
            let n = 0;
            for (let k = 0; k < 20; k++) {
                startGame(); clearEntities(); player.invuln = 1e9;
                spawnThief(600, 440).fireTimer = 1e9;
                const b = spawnBear(WALL + BEAR_R, 240);
                b.vx = 0; b.vy = BEAR_SPEED;
                let left = false;
                for (let i = 0; i < 60 * 25; i++) { step(1 / 60); if (b.x > WALL + BEAR_R + 20) { left = true; break; } }
                if (left) n += 1;
            }
            return n;
        });
        expect(away).toBeGreaterThanOrEqual(18);
    });
});

test.describe('the lion', () => {
    test('crouches before it springs, then springs in a straight line', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(4); clearEntities(); player.invuln = 1e9;
            const l = spawnLion(120, 120, 10);
            const seen = [];
            let crouchMoved = 0, last = null, top = 0;
            for (let i = 0; i < 60 * 8; i++) {
                const x = l.x, y = l.y, m = l.mode;
                step(1 / 60);
                if (m !== last) { seen.push(m); last = m; }
                const d = Math.hypot(l.x - x, l.y - y);
                if (m === 'crouch' && l.mode === 'crouch') crouchMoved = Math.max(crouchMoved, d);
                if (m === 'spring') top = Math.max(top, d * 60);
            }
            return { seen: seen.slice(0, 4), crouchMoved, top, speed: PLAYER_SPEED };
        });
        expect(r.seen).toEqual(['prowl', 'crouch', 'spring', 'rest']);
        expect(r.crouchMoved).toBe(0);
        expect(r.top).toBeGreaterThan(r.speed);
    });

    test('takes many stones, holds the night open, and scores when driven off', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(4); clearEntities(); player.invuln = 1e9; score = 0;
            const l = spawnLion(player.x + 80, player.y, 3);
            const hit = () => { stones.push({ x: l.x, y: l.y, vx: 1, vy: 0 }); step(1 / 60); };
            hit(); hit();
            const mid = { n: enemies.length, score };
            hit();
            return { mid, n: enemies.length, score, want: SCORE_LION };
        });
        expect(r.mid).toEqual({ n: 1, score: 0 });
        expect(r.n).toBe(0);
        expect(r.score).toBe(r.want);
    });
});

test.describe('losing a life', () => {
    test('keeps the night as it was: lambs already safe do not come back', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(); clearEntities(); player.invuln = 0;
            spawnLamb(player.x + 4, player.y);
            spawnThief(600, 440).fireTimer = 1e9;
            step(1 / 60);
            spawnWolf(player.x + 3, player.y);
            step(1 / 60);
            return { lives, lambs: lambs.length, enemies: enemies.length };
        });
        expect(r).toEqual({ lives: 2, lambs: 0, enemies: 2 });
    });

    test('moves raiders away from where David comes back', async ({ page }) => {
        const near = await page.evaluate(() => {
            startGame(); clearEntities(); player.invuln = 0;
            for (let i = 0; i < 10; i++) spawnWolf(player.x + 3, player.y + i);
            step(1 / 60);
            return Math.min(...enemies.map((e) => Math.hypot(e.x - player.x, e.y - player.y))) / MIN_SPAWN_DIST;
        });
        expect(near).toBeGreaterThanOrEqual(0.999);
    });

    test('cannot happen once the field is clear', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(); clearEntities(); player.invuln = 0;
            thrown.push({ x: 40, y: 40, vx: 0, vy: 0 });
            step(1 / 60);
            const gone = thrown.length;
            spawnBear(player.x + 3, player.y);
            step(1 / 60);
            return { gone, lives };
        });
        expect(r).toEqual({ gone: 0, lives: 3 });
    });
});

test.describe('clearing a night', () => {
    test('the lambs still out are safe, for 1000 each', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(); clearEntities(); score = 0;
            spawnLamb(100, 100); spawnLamb(500, 100);
            step(1 / 60);
            return { score, lambs: lambs.length, saved: lambsSaved };
        });
        expect(r).toEqual({ score: 2000, lambs: 0, saved: 2 });
    });

    test('stars: one for the night, one for every lamb safe, one for no life lost', async ({ page }) => {
        const r = await page.evaluate(() => {
            const go = (lost, hurt) => {
                starsByNight.fill(0);
                startGame(1); clearEntities();
                lambsLost = lost; livesLost = hurt;
                step(1 / 60);
                return starsByNight[0];
            };
            return [go(0, 0), go(1, 0), go(0, 1), go(1, 1)];
        });
        expect(r).toEqual([3, 2, 2, 1]);
    });

    test('stars are kept, opening the next night, and never go down', async ({ page }) => {
        await page.evaluate(() => {
            startGame(1); clearEntities(); step(1 / 60);
            startGame(1); clearEntities(); livesLost = 1; step(1 / 60);
        });
        await page.reload();
        expect(await page.evaluate(() => [starsByNight[0], unlockedNights()])).toEqual([3, 2]);
    });
});

test.describe('choosing a night', () => {
    test('a new player starts at night 1, with the Long Watch also open', async ({ page }) => {
        await expect(page.locator('#pick-name')).toContainText('The LORD Is My Shepherd');
        await page.keyboard.press('ArrowRight');
        await expect(page.locator('#pick-name')).toContainText('The Long Watch');
        await page.keyboard.press('ArrowRight');
        await expect(page.locator('#pick-name')).toContainText('The LORD Is My Shepherd');
    });

    test('opens at the furthest night reached, and Start begins there', async ({ page }) => {
        await page.evaluate(() => localStorage.setItem('lion-and-bear-stars', '[3,1,2]'));
        await page.reload();
        await expect(page.locator('#pick-note')).toContainText('Night 4');
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-note')).toContainText('Night 3');
        await page.locator('#btn-start').click();
        await expect(page.locator('#night')).toHaveText('3/12');
    });

    for (const junk of ['nonsense', '{"a":1}', 'null', '[9,"x",-4,null]']) {
        test(`survives a damaged save: ${junk}`, async ({ page }) => {
            await page.evaluate((j) => localStorage.setItem('lion-and-bear-stars', j), junk);
            await page.reload();
            const s = await page.evaluate(() => starsByNight);
            expect(s).toHaveLength(12);
            expect(s.every((v) => Number.isInteger(v) && v >= 0 && v <= 3)).toBe(true);
        });
    }
});

test.describe('keeping the best score', () => {
    test('is saved when the page is left in the middle of a game', async ({ page }) => {
        await page.evaluate(() => { startGame(); score = 4321; });
        await page.reload();
        await expect(page.locator('#best')).toHaveText('4321');
    });

    test('the game loads and plays where storage is blocked', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.reload();
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => state)).toBe('running');
        await page.evaluate(() => { clearEntities(); step(1 / 60); lives = 1; gameOver(); });
        expect(errors).toEqual([]);
    });
});

test.describe('input', () => {
    test('holding the mouse button slings toward the pointer', async ({ page }) => {
        await page.evaluate(() => { startGame(); clearEntities(); spawnBear(40, 440); spawnThief(40, 40).fireTimer = 1e9; });
        const box = await page.locator('#canvas').boundingBox();
        await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.8);
        await page.mouse.down();
        const a = await page.evaluate(() => { step(1 / 60); return [player.aimX, player.aimY]; });
        const want = Math.atan2(0.3 * 480, 0.25 * 640);
        expect(Math.atan2(a[1], a[0])).toBeCloseTo(want, 1);
        await page.mouse.up();
        expect(await page.evaluate(() => mouseAim)).toBe(null);
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame();
            const fire = (key, code, o) => {
                const e = new KeyboardEvent('keydown', { key, code, bubbles: true, cancelable: true, ...o });
                window.dispatchEvent(e);
                return e.defaultPrevented;
            };
            const p = [fire('p', 'KeyP', { ctrlKey: true }), fire('s', 'KeyS', { metaKey: true }), fire('ArrowLeft', 'ArrowLeft', { altKey: true })];
            return { p, state, move: { ...move }, aim: { ...aim } };
        });
        expect(r).toEqual({ p: [false, false, false], state: 'running', move: { x: 0, y: 0 }, aim: { x: 0, y: 0 } });
    });

    test('holding P does not flicker the pause', async ({ page }) => {
        await page.keyboard.press('Space');
        await page.keyboard.down('p');
        await page.keyboard.down('p');
        await page.keyboard.up('p');
        expect(await page.evaluate(() => state)).toBe('paused');
    });

    test('WASD goes by place on the keyboard, so AZERTY works', async ({ page }) => {
        const y = await page.evaluate(() => {
            startGame();
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', code: 'KeyW', bubbles: true }));
            const up = move.y;
            window.dispatchEvent(new KeyboardEvent('keyup', { key: 'z', code: 'KeyW', bubbles: true }));
            return [up, move.y];
        });
        expect(y).toEqual([-1, 0]);
    });

    test('the pause button pauses, and Resume carries on the same game', async ({ page }) => {
        await page.keyboard.press('Space');
        await page.evaluate(() => { score = 700; });
        await page.locator('#btn-pause').click();
        await expect(page.locator('#btn-start')).toHaveText('Resume');
        await expect(page.locator('#picker')).toBeHidden();
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, score])).toEqual(['running', 700]);
    });

    test('losing focus, or hiding the tab, pauses', async ({ page }) => {
        await page.keyboard.press('Space');
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await page.evaluate(() => state)).toBe('paused');
        await page.keyboard.press('p');
        await page.evaluate(() => {
            Object.defineProperty(document, 'hidden', { value: true, configurable: true });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        expect(await page.evaluate(() => state)).toBe('paused');
    });
});

test.describe('a long frame', () => {
    test('is cut into small steps, so stones do not pass through raiders', async ({ page }) => {
        const n = await page.evaluate(() => {
            let missed = 0;
            for (let d = 30; d < 80; d++) {
                startGame(); clearEntities(); player.invuln = 1e9;
                const w = spawnWolf(player.x + d, player.y + 9);
                stones.push({ x: player.x, y: player.y, vx: STONE_SPEED, vy: 0 });
                for (let i = 0; i < 6; i++) advance(0.05);
                if (enemies.includes(w)) missed += 1;
            }
            return missed;
        });
        expect(n).toBe(0);
    });
});

test.describe('fits any window', () => {
    for (const [w, h] of [[1280, 720], [1920, 1080], [1024, 600], [800, 480], [500, 900], [360, 640]]) {
        test(`${w}x${h}`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            await page.waitForTimeout(100);
            const m = await page.evaluate(() => {
                const r = canvas.getBoundingClientRect();
                const o = overlay;
                return {
                    l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width,
                    sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
                    spill: [o.scrollHeight - o.clientHeight, o.scrollWidth - o.clientWidth],
                    top: document.getElementById('overlay-title').getBoundingClientRect().top - r.top,
                };
            });
            expect(m.l).toBeGreaterThanOrEqual(0);
            expect(m.t).toBeGreaterThanOrEqual(0);
            expect(m.r).toBeLessThanOrEqual(w);
            expect(m.b).toBeLessThanOrEqual(h);
            expect(m.sw).toBeLessThanOrEqual(w);
            expect(m.sh).toBeLessThanOrEqual(h);
            expect(m.w).toBeGreaterThan(Math.min(w * 0.85, h * 0.9) * 0.95);
            expect(m.spill[0]).toBeLessThanOrEqual(0);
            expect(m.spill[1]).toBeLessThanOrEqual(0);
            expect(m.top).toBeGreaterThanOrEqual(0);
        });
    }

    test('is drawn at the full resolution of the screen', async ({ browser }) => {
        const ctx = await browser.newContext({ deviceScaleFactor: 2 });
        const page = await ctx.newPage();
        await page.goto(GAME_URL);
        const r = await page.evaluate(() => canvas.width / canvas.getBoundingClientRect().width);
        expect(r).toBeCloseTo(2, 1);
        await ctx.close();
    });
});

test.describe('packs', () => {
    test('later nights send more wolves in from the edge before the night is over', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(3);
            introTimer = 0; player.invuln = 1e9;
            const packs = packsLeft;
            enemies.length = 0;
            step(1 / 60);
            const second = {
                clear: clearTimer > 0, left: packsLeft, n: enemies.length,
                edge: enemies.every((e) => Math.min(e.x, e.y, FIELD_W - e.x, FIELD_H - e.y) < WALL + 40),
                away: enemies.every((e) => Math.hypot(e.x - player.x, e.y - player.y) >= MIN_SPAWN_DIST),
                dry: enemies.every((e) => features.every((f) => Math.hypot(e.x - f.x, e.y - f.y) >= f.r)),
            };
            enemies.length = 0;
            step(1 / 60);
            return { packs, second, clear: clearTimer > 0 };
        });
        expect(r.packs).toBe(1);
        expect(r.second).toMatchObject({ clear: false, left: 0, edge: true, away: true, dry: true });
        expect(r.second.n).toBeGreaterThan(3);
        expect(r.clear).toBe(true);
    });

    test('there are never fewer packs than the night before', async ({ page }) => {
        const p = await page.evaluate(() => { startGame(1); return NIGHTS.map((_, i) => { loadNight(i + 1); return packsLeft; }); });
        expect(p[0]).toBe(0);
        expect(p[11]).toBe(2);
        expect([...p].sort()).toEqual(p);
    });
});
