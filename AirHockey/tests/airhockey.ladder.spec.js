// The twelve tables, the fixes to the physics, and the fit to the window.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

test.describe('Air Hockey tournament', () => {
    test.beforeEach(async ({ page }) => { await page.goto(GAME_URL); });

    // Stops the real loop from stepping, so a test owns the clock.
    const begin = (page, table = 0) => page.evaluate((t) => {
        chosen = t; startGame(); state = 'paused'; serveTimer = 0; seed = 7;
    }, table);

    test.describe('physics', () => {
        test('a fast mallet hits the puck instead of jumping over it', async ({ page }) => {
            await begin(page);
            const r = await page.evaluate(() => {
                Object.assign(player, { x: 230, y: 600, px: 230, py: 600 });
                Object.assign(puck, { x: 230, y: 480, vx: 0, vy: 0 });
                pointer = { x: 230, y: 400 };
                for (let i = 0; i < 8; i++) update(1 / 60);
                return { vy: puck.vy, below: puck.y > player.y };
            });
            expect(r.below).toBe(false);
            expect(r.vy).toBeLessThan(-300);
        });

        test('a gentle push gives a gentle hit', async ({ page }) => {
            await begin(page);
            const v = await page.evaluate(() => {
                Object.assign(player, { x: 230, y: 600, px: 230, py: 600 });
                Object.assign(puck, { x: 230, y: 545, vx: 0, vy: 0 });
                for (let i = 0; i < 20; i++) { pointer = { x: 230, y: 600 - i * 2 }; update(1 / 60); }
                return Math.hypot(puck.vx, puck.vy);
            });
            expect(v).toBeGreaterThan(50);
            expect(v).toBeLessThan(300);
        });

        test('a goal cannot be scored through the solid wall, and the puck never leaves the table', async ({ page }) => {
            await begin(page);
            const bad = await page.evaluate(() => {
                const bad = [];
                for (let s = 0; s < 40; s++) {
                    seed = s + 1;
                    Object.assign(puck, { x: 40 + rand() * 380, y: 40 + rand() * 620, vx: (rand() - 0.5) * 1600, vy: (rand() - 0.5) * 1600 });
                    serveTimer = 0;
                    for (let i = 0; i < 600; i++) {
                        if (i % 20 === 0) pointer = { x: rand() * WIDTH, y: HEIGHT / 2 + rand() * HEIGHT / 2 };
                        const before = playerScore + cpuScore;
                        const x = puck.x;
                        update(1 / 60);
                        if (playerScore + cpuScore !== before) {
                            if (x < GOAL_LEFT - 1 || x > GOAL_RIGHT + 1) bad.push(['goal', x]);
                            playerScore = cpuScore = 0; state = 'paused';
                            continue;
                        }
                        const inMouth = puck.x > GOAL_LEFT && puck.x < GOAL_RIGHT;
                        const out = puck.x < puck.r - 0.5 || puck.x > WIDTH - puck.r + 0.5
                            || (!inMouth && (puck.y < puck.r - 0.5 || puck.y > HEIGHT - puck.r + 0.5));
                        if (out) bad.push(['out', puck.x, puck.y]);
                    }
                }
                return bad;
            });
            expect(bad).toEqual([]);
        });

        test('the puck bounces off a goal post', async ({ page }) => {
            await begin(page);
            const r = await page.evaluate(() => {
                Object.assign(puck, { x: GOAL_LEFT + 6, y: 40, vx: 0, vy: -400 });
                for (let i = 0; i < 6; i++) update(1 / 60);
                return { vx: puck.vx, vy: puck.vy, score: playerScore };
            });
            expect(r.score).toBe(0);
            expect(r.vy).toBeGreaterThan(0);
            expect(r.vx).toBeGreaterThan(0);
        });

        test('a puck resting in the computer’s corner is dug out', async ({ page }) => {
            await begin(page);
            const out = await page.evaluate(() => {
                const c = TABLE_CORNER;
                const d = (c - puck.r) * Math.SQRT1_2;
                Object.assign(puck, { x: c - d, y: c - d, vx: 0, vy: 0 });
                for (let i = 0; i < 60 * (HOLD_LIMIT + 1); i++) {
                    update(1 / 60);
                    if (puck.y > HEIGHT / 2 - 1) return true;
                }
                return false;
            });
            expect(out).toBe(true);
        });

        test('the step does not depend on the frame rate', async ({ page }) => {
            await begin(page);
            const [a, b] = await page.evaluate(() => [30, 120].map((fps) => {
                Object.assign(puck, { x: 60, y: 380, vx: 300, vy: 200 });
                Object.assign(player, { x: 420, y: 660, px: 420, py: 660 });
                for (let i = 0; i < fps; i++) update(1 / fps);
                return puck.x + puck.y;
            }));
            expect(Math.abs(a - b)).toBeLessThan(6);
        });

        test('mallets keep to their own half and off the face-off circle', async ({ page }) => {
            await begin(page);
            const r = await page.evaluate(() => {
                pointer = { x: 230, y: 0 };
                for (let i = 0; i < 60; i++) update(1 / 60);
                const y = player.y - player.r;
                servePuck(false);
                update(0.1);
                return { y, gap: Math.hypot(player.x - 230, player.y - 350) - player.r };
            });
            expect(r.y).toBeGreaterThanOrEqual(349.9);
            expect(r.gap).toBeGreaterThan(20);
        });
    });

    test.describe('seven-second rule', () => {
        test('a puck kept too long goes to the other side', async ({ page }) => {
            await begin(page);
            const r = await page.evaluate(() => {
                const park = () => { Object.assign(puck, { x: 60, y: 600, vx: 0, vy: 0 }); };
                park();
                for (let i = 0; i < 60 * (HOLD_LIMIT - 0.5); i++) { park(); update(1 / 60); }
                const early = serveTimer;
                for (let i = 0; i < 40 && serveTimer <= 0; i++) { update(1 / 60); }
                const served = { x: puck.x, y: puck.y };
                update(SERVE_DELAY + 0.1);
                return { early, served, vy: puck.vy, score: [playerScore, cpuScore] };
            });
            expect(r.early).toBeLessThanOrEqual(0);
            expect(r.served).toEqual({ x: 230, y: 350 });
            expect(r.vy).toBeLessThan(0);
            expect(r.score).toEqual([0, 0]);
            await expect(page.locator('#toast')).toContainText(/7 seconds/);
        });
    });

    test.describe('twelve tables', () => {
        test('each has its own name and note, and legal posts', async ({ page }) => {
            const r = await page.evaluate(() => TABLES.map((t) => ({
                name: t.name, note: t.note,
                ok: (t.posts || []).every(([x, y]) => x > 60 && x < WIDTH - 60 && y > 150 && y < HEIGHT - 150
                    && Math.hypot(x - WIDTH / 2, y - HEIGHT / 2) > 70),
                // A post on one half has a twin on the other: the table is fair.
                fair: (t.posts || []).every(([x, y]) => t.posts.some(([a, b]) => a === WIDTH - x && b === HEIGHT - y)),
            })));
            expect(r).toHaveLength(12);
            expect(new Set(r.map((t) => t.name)).size).toBe(12);
            expect(new Set(r.map((t) => t.note)).size).toBe(12);
            expect(r.every((t) => t.ok && t.fair)).toBe(true);
        });

        test('winning opens the next table and saves stars', async ({ page }) => {
            await page.evaluate(() => { startGame(); playerScore = 7; cpuScore = 1; endGame('player'); });
            await expect(page.locator('#overlay-score')).toContainText('7 – 1');
            await expect(page.locator('#overlay-score')).toContainText('★★★');
            // The heading has moved on to the next rival, so not with this score.
            await expect(page.locator('#rival-name')).toHaveText('Flower Arrangers');
            await expect(page.locator('#score-cpu')).toHaveText('0');
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => level)).toBe(1);
            await page.reload();
            await expect(page.locator('#table-no')).toHaveText('2/12');
            await page.locator('#btn-prev').click();
            await expect(page.locator('#pick-stars')).toHaveAttribute('aria-label', /3 of 3/);
        });

        test('stars never go down', async ({ page }) => {
            const s = await page.evaluate(() => {
                const out = [];
                for (const c of [1, 6, 4]) { chosen = 0; startGame(); playerScore = 7; cpuScore = c; endGame('player'); out.push(stars[0]); }
                return [out, [0, 2, 3, 4, 5, 6].map(starsFor)];
            });
            expect(s).toEqual([[3, 3, 3], [3, 3, 2, 2, 1, 1]]);
        });

        test('losing stays on the same table and opens nothing', async ({ page }) => {
            await page.evaluate(() => { startGame(); endGame('cpu'); });
            expect(await page.evaluate(() => [unlocked, chosen])).toEqual([0, 0]);
            await expect(page.locator('#btn-next')).toBeDisabled();
        });

        test('winning the last table crowns the champion', async ({ page }) => {
            await page.evaluate(() => { unlocked = 11; chosen = 11; startGame(); playerScore = 7; endGame('player'); });
            await expect(page.locator('#overlay-title')).toContainText('Champion');
            expect(await page.evaluate(() => [unlocked, chosen])).toEqual([11, 11]);
            await expect(page.locator('#btn-start')).toHaveText('Play Again');
        });

        test('arrow keys choose a table', async ({ page }) => {
            await page.evaluate(() => { localStorage.setItem('airhockey-unlocked', '4'); });
            await page.reload();
            await expect(page.locator('#table-no')).toHaveText('5/12');
            await page.keyboard.press('ArrowLeft');
            await page.keyboard.press('ArrowLeft');
            await expect(page.locator('#table-no')).toHaveText('3/12');
            await page.keyboard.press('ArrowRight');
            await page.keyboard.press('Enter');
            expect(await page.evaluate(() => [state, level])).toEqual(['running', 3]);
        });

        test('spoiled saves are ignored', async ({ page }) => {
            await page.evaluate(() => {
                localStorage.setItem('airhockey-unlocked', '99');
                localStorage.setItem('airhockey-stars', '{"0":"x"');
                localStorage.setItem('airhockey-wins', 'lots');
            });
            await page.reload();
            expect(await page.evaluate(() => [unlocked, stars.length, wins, state])).toEqual([11, 12, 0, 'idle']);
        });
    });

    test.describe('the computer', () => {
        // A steady player with human limits: it sees the puck 0.2 s late and
        // moves its hand at 700 px/s. It guards the goal, and swings through a
        // slow puck in reach.
        const league = (page, tables, goals) => page.evaluate(({ tables, goals }) => tables.map((t) => {
            chosen = t; startGame(); state = 'paused'; seed = 11;
            const out = { you: 0, cpu: 0, own: 0, calls: 0, secs: 0 };
            let lastHit = null;
            const seen = [];
            const d = (m) => Math.hypot(puck.x - m.x, puck.y - m.y) < puck.r + m.r + 3;
            while (out.you + out.cpu < goals && out.secs < 3000) {
                seen.push({ ...puck });
                const p = seen.length > 12 ? seen.shift() : seen[0];
                if (p.y > HEIGHT / 2 && p.y < player.y - 20 && Math.hypot(p.vx, p.vy) < 420) pointer = { x: p.x, y: p.y };
                else if (p.y > player.y - 20) pointer = { x: p.x + (p.x < 230 ? 50 : -50), y: p.y + 50 };
                else pointer = { x: 230 + (p.x - 230) * 0.5, y: 600 };
                const dx = pointer.x - player.x, dy = pointer.y - player.y, l = Math.hypot(dx, dy), m = 700 / 60;
                if (l > m) pointer = { x: player.x + dx / l * m, y: player.y + dy / l * m };
                const wasServing = serveTimer > 0;
                update(1 / 60);
                out.secs += 1 / 60;
                if (d(player)) lastHit = 'you'; else if (d(cpu)) lastHit = 'cpu';
                if (playerScore) { out.you++; if (lastHit === 'cpu') out.own++; }
                else if (cpuScore) out.cpu++;
                else if (!wasServing && serveTimer > 0) out.calls++;
                playerScore = cpuScore = 0; state = 'paused';
            }
            return out;
        }), { tables, goals });

        test('gets harder from the first table to the last', async ({ page }) => {
            test.setTimeout(90_000);
            const r = await league(page, [...Array(12).keys()], 60);
            const share = r.map((x) => x.cpu / (x.you + x.cpu));
            for (const x of r) expect(x.secs / (x.you + x.cpu), 'seconds to a goal').toBeLessThan(60);
            const mean = (a) => a.reduce((p, q) => p + q, 0) / a.length;
            const thirds = [share.slice(0, 4), share.slice(4, 8), share.slice(8)].map(mean);
            expect(share[0]).toBeLessThan(0.3);
            expect(thirds[1]).toBeGreaterThan(thirds[0]);
            expect(thirds[2]).toBeGreaterThan(thirds[1]);
            expect(share[11]).toBeGreaterThan(0.55);
            expect(share[11]).toBeLessThan(0.95);
        });

        test('leaves the puck neither stuck nor held', async ({ page }) => {
            test.setTimeout(60_000);
            const stuck = await page.evaluate(() => TABLES.map((t, i) => {
                chosen = i; startGame(); state = 'paused'; seed = 5;
                let called = 0;
                for (let n = 0; n < 40; n++) {
                    Object.assign(puck, { x: 20 + rand() * 420, y: 20 + rand() * 310, vx: 0, vy: 0 });
                    serveTimer = 0; holdTime = 0;
                    let f = 0;
                    while (puck.y < HEIGHT / 2 && f++ < 60 * HOLD_LIMIT && !playerScore) { update(1 / 60); state = 'paused'; }
                    if (f >= 60 * HOLD_LIMIT) called++;
                    playerScore = cpuScore = 0;
                }
                return called;
            }));
            expect(Math.max(...stuck), stuck.join()).toBeLessThanOrEqual(2);
        });
    });

    test.describe('keys', () => {
        test('a movement key while paused does not restart the match', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => { playerScore = 3; });
            await page.keyboard.press('p');
            for (const k of ['ArrowLeft', 'ArrowUp', 'w']) await page.keyboard.press(k);
            expect(await page.evaluate(() => [state, playerScore])).toEqual(['paused', 3]);
            await page.keyboard.press(' ');
            expect(await page.evaluate(() => [state, playerScore])).toEqual(['running', 3]);
        });

        test('browser shortcuts are left alone', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.keyboard.press('Control+p');
            expect(await page.evaluate(() => state)).toBe('running');
            await page.keyboard.down('Control');
            await page.keyboard.down('a');
            expect(await page.evaluate(() => keys.left)).toBe(false);
        });

        test('holding P does not flicker', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.keyboard.down('p');
            await page.keyboard.down('p');
            await page.keyboard.down('p');
            expect(await page.evaluate(() => state)).toBe('paused');
        });

        test('a key released with Shift changed is still released', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.keyboard.down('a');
            await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keyup', { key: 'A' })));
            expect(await page.evaluate(() => keys.left)).toBe(false);
        });

        test('losing focus releases keys, and a hidden page pauses', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.keyboard.down('ArrowLeft');
            await page.evaluate(() => window.dispatchEvent(new Event('blur')));
            expect(await page.evaluate(() => keys.left)).toBe(false);
            await page.evaluate(() => {
                Object.defineProperty(document, 'hidden', { get: () => true, configurable: true });
                document.dispatchEvent(new Event('visibilitychange'));
            });
            expect(await page.evaluate(() => state)).toBe('paused');
        });

        test('a key mashed at the final goal does not skip the result', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => endGame('player'));
            await page.keyboard.press(' ');
            expect(await page.evaluate(() => state)).toBe('over');
            await page.waitForTimeout(600);
            await page.keyboard.press(' ');
            expect(await page.evaluate(() => state)).toBe('running');
        });
    });

    test.describe('mouse', () => {
        test('the mallet follows the mouse, even past the edge of the table', async ({ page }) => {
            await page.locator('#btn-start').click();
            const box = await page.locator('#canvas').boundingBox();
            await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.8);
            await expect.poll(() => page.evaluate(() => Math.round(player.x))).toBeLessThan(150);
            await page.mouse.move(box.x - 60, box.y + box.height * 0.8);
            await expect.poll(() => page.evaluate(() => Math.round(player.x - player.r))).toBe(0);
        });

        test('the pause button works', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.locator('#btn-pause').click();
            expect(await page.evaluate(() => state)).toBe('paused');
            await page.locator('#btn-pause').click();
            expect(await page.evaluate(() => state)).toBe('running');
        });
    });

    test.describe('fits any window', () => {
        for (const [w, h] of [[1920, 1080], [1280, 720], [1024, 600], [800, 420], [500, 900], [320, 480]]) {
            test(`${w}×${h}: nothing is cut off`, async ({ page }) => {
                await page.setViewportSize({ width: w, height: h });
                await page.waitForTimeout(100);
                const r = await page.evaluate(() => {
                    const c = canvas.getBoundingClientRect();
                    const s = overlay.getBoundingClientRect();
                    const parts = [...overlay.querySelectorAll('*')].filter((e) => e.offsetWidth).map((e) => e.getBoundingClientRect());
                    return {
                        c: [c.left, c.top, c.right, c.bottom], w: c.width, h: c.height,
                        sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
                        spill: parts.filter((p) => p.top < s.top - 1 || p.bottom > s.bottom + 1 || p.left < s.left - 1 || p.right > s.right + 1).length,
                    };
                });
                expect(r.c[0]).toBeGreaterThanOrEqual(0);
                expect(r.c[1]).toBeGreaterThanOrEqual(0);
                expect(r.c[2]).toBeLessThanOrEqual(w);
                expect(r.c[3]).toBeLessThanOrEqual(h);
                expect(r.sw).toBeLessThanOrEqual(w);
                expect(r.sh).toBeLessThanOrEqual(h);
                expect(r.spill).toBe(0);
                expect(Math.max(r.w / w, r.h / h)).toBeGreaterThan(0.6);
            });
        }

        test('a wide, short window lays the table on its side', async ({ page }) => {
            await page.setViewportSize({ width: 800, height: 400 });
            await page.waitForTimeout(100);
            await page.locator('#btn-start').click();
            const box = await page.locator('#canvas').boundingBox();
            expect(box.width).toBeGreaterThan(box.height);
            // Your goal is on the left; right means toward the computer.
            const r = await page.evaluate(() => {
                state = 'paused'; serveTimer = 0;
                Object.assign(player, { x: 230, y: 600, px: 230, py: 600 });
                return { at: toScreen(player.x, player.y), back: toTable(...toScreen(100, 600)), w: boardWrap.clientWidth };
            });
            expect(r.at[0]).toBeLessThan(r.w / 3);
            expect(r.back[0]).toBeCloseTo(100, 3);
            expect(r.back[1]).toBeCloseTo(600, 3);
            await page.evaluate(() => { state = 'running'; serveTimer = 99; });
            await page.keyboard.down('ArrowRight');
            await expect.poll(() => page.evaluate(() => player.y)).toBeLessThan(590);
        });
    });

    test('plays without storage', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } });
        });
        await page.reload();
        await page.locator('#btn-start').click();
        await page.evaluate(() => endGame('player'));
        await expect(page.locator('#wins')).toHaveText('1');
        expect(errors).toEqual([]);
    });
});
