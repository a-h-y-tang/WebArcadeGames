// The rules of play: bats, ball, things in the way, points and the match.
const { test, expect } = require('@playwright/test');
const { open, start, winMatch } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

test.describe('the bats', () => {
    test('yours is on the left and your friend’s on the right, both in the middle', async ({ page }) => {
        await start(page);
        const r = await page.evaluate(() => ({ you: you.x, friend: friend.x, ys: [you.y, friend.y] }));
        expect(r.you).toBeLessThan(350);
        expect(r.friend).toBeGreaterThan(350);
        expect(r.ys).toEqual([250, 250]);
    });

    test('yours moves while a key is held, at the speed it always had', async ({ page }) => {
        await start(page);
        const r = await page.evaluate(() => {
            const ys = [you.y];
            held.up = true; step(100); ys.push(you.y); held.up = false;
            held.down = true; step(200); ys.push(you.y); held.down = false;
            step(100); ys.push(you.y);
            return ys;
        });
        expect(r[1]).toBeCloseTo(204, 3);
        expect(r[2]).toBeCloseTo(296, 3);
        expect(r[3]).toBe(r[2]);
    });

    test('yours stays inside the street, by key or by pointer', async ({ page }) => {
        await start(page);
        const r = await page.evaluate(() => {
            const half = you.h / 2;
            wait = 99999;
            held.up = true; step(3000); held.up = false;
            const top = you.y - half;
            moveTo(99999);
            const bottom = you.y + half;
            moveTo(-99999);
            return [top, bottom, you.y - half];
        });
        expect(r).toEqual([0, 500, 0]);
    });

    test('you can move before the ball is served', async ({ page }) => {
        const y = await page.evaluate(() => { startGame(1); held.down = true; step(100); held.down = false; return [you.y, ball.x]; });
        expect(y[0]).toBeGreaterThan(250);
        expect(y[1]).toBe(350);
    });
});

test.describe('the ball', () => {
    test('waits in the middle, then goes to your friend first', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(1);
            step(SERVE_MS - 1);
            const still = ball.x;
            step(50);
            return [still, ball.x > 350];
        });
        expect(r).toEqual([350, true]);
    });

    test('is not served the same way every time', async ({ page }) => {
        const slopes = await page.evaluate(() => Array.from({ length: 12 }, () => { startGame(1); return ball.vy.toFixed(1); }));
        expect(new Set(slopes).size).toBeGreaterThan(6);
    });

    for (const [wall, y, vy] of [['top', 9, -300], ['bottom', 491, 300]]) {
        test(`bounces off the ${wall} wall`, async ({ page }) => {
            await start(page);
            const r = await page.evaluate(([by, bvy]) => {
                Object.assign(ball, { x: 350, y: by, vx: 100, vy: bvy });
                step(50);
                return [ball.vy, ball.y];
            }, [y, vy]);
            expect(r[0]).toBe(-vy);
            expect(r[1]).toBeGreaterThanOrEqual(7);
            expect(r[1]).toBeLessThanOrEqual(493);
        });
    }

    for (const [where, offset] of [['the top', -30], ['the middle', 0], ['the bottom', 30]]) {
        test(`struck with ${where} of the bat it goes that way, and faster`, async ({ page }) => {
            await start(page);
            const r = await page.evaluate((o) => {
                Object.assign(ball, { x: 60, y: 250 + o, vx: -300, vy: 0 });
                step(100);
                return { vx: ball.vx, vy: ball.vy, speed: Math.hypot(ball.vx, ball.vy) };
            }, offset);
            expect(r.vx).toBeGreaterThan(0);
            expect(Math.sign(r.vy) + 0).toBe(Math.sign(offset));
            expect(r.speed).toBeCloseTo(318, 3);
        });
    }

    test('never gets faster than the street allows', async ({ page }) => {
        await start(page);
        const r = await page.evaluate(() => {
            Object.assign(ball, { x: 60, y: 250, vx: -street().top, vy: 0 });
            step(60);
            return [Math.hypot(ball.vx, ball.vy), street().top, ball.vx > 0];
        });
        expect(r[0]).toBeCloseTo(r[1], 3);
        expect(r[2]).toBe(true);
    });

    test('never passes through a bat, however slow the browser', async ({ page }) => {
        await start(page, 12);
        const through = await page.evaluate(() => {
            let n = 0;
            for (let i = 0; i < 200; i++) {
                you.y = friend.y = 250;
                const side = i % 2 ? 1 : -1;
                Object.assign(ball, { x: 350 + side * (230 + i / 4), y: 250, vx: side * street().top, vy: 0 });
                const before = points.yours + points.theirs;
                step(100); step(100);
                if (points.yours + points.theirs !== before) n++;
                wait = 0; points = { yours: 0, theirs: 0 };
            }
            return n;
        });
        expect(through).toBe(0);
    });
});

test.describe('things in the way', () => {
    test('turn the ball back without changing its speed', async ({ page }) => {
        await start(page, 2);
        const r = await page.evaluate(() => {
            const [t] = thingsNow();
            Object.assign(ball, { x: t.x - t.r - 20, y: t.y + 4, vx: 300, vy: 0 });
            step(100);
            return [ball.vx, Math.hypot(ball.vx, ball.vy)];
        });
        expect(r[0]).toBeLessThan(0);
        expect(r[1]).toBeCloseTo(300, 3);
    });

    test('never leave it bouncing up and down between two walls', async ({ page }) => {
        const worst = await page.evaluate(() => {
            moveFriend = () => {};
            const real = bounceOff;
            let struck = false;
            bounceOff = (t) => { if (real(t)) struck = true; };
            let least = 1;
            STREETS.forEach((s, i) => {
                if (!s.things.length) return;
                for (let k = 0; k < 60; k++) {
                    startGame(i + 1);
                    wait = 0;
                    struck = false;
                    const a = (k / 60) * Math.PI * 2;
                    const [t] = thingsNow();
                    Object.assign(ball, { x: t.x + Math.cos(a) * 90, y: Math.min(480, Math.max(20, t.y + Math.sin(a) * 90)), vx: -Math.cos(a) * 400, vy: -Math.sin(a) * 400 });
                    for (let m = 0; m < 12; m++) step(16);
                    if (struck) least = Math.min(least, Math.abs(ball.vx) / Math.hypot(ball.vx, ball.vy));
                }
            });
            return least;
        });
        expect(worst).toBeGreaterThan(0.45);
        expect(worst).toBeLessThan(1); // something was hit
    });

    for (const [n, x, y, vx, vy] of [[5, 373, 347, -305, 528], [9, 341, 49, 335, 580]]) {
        test(`never pass it between them for ever: a loop once seen in street ${n}`, async ({ page }) => {
            await start(page, n);
            const ms = await page.evaluate((b) => {
                Object.assign(ball, b);
                let t = 0;
                while (!wait && t < 60000) { step(20); t += 20; }
                return t;
            }, { x, y, vx, vy });
            expect(ms).toBeLessThan(30000);
        });
    }

    test('a long run of any street loses no ball and ends every point', async ({ page }) => {
        const bad = await page.evaluate(() => {
            const wrong = [];
            for (let n = 1; n <= STREETS.length; n++) {
                seedRng(n);
                startGame(n);
                let idle = 0;
                for (let i = 0; i < 9000 && state === 'playing'; i++) {
                    moveTo(ball.y + Math.sin(i / 37) * 30);
                    const before = points.yours + points.theirs;
                    const hits = rally;
                    step(16);
                    idle = points.yours + points.theirs !== before || rally !== hits || wait > 0 ? 0 : idle + 16;
                    const lost = !Number.isFinite(ball.x + ball.y) || ball.y < 0 || ball.y > HEIGHT || ball.x < -40 || ball.x > WIDTH + 40;
                    if (lost || idle > 15000) { wrong.push([n, i, ball.x, ball.y, idle]); break; }
                }
            }
            return wrong;
        });
        expect(bad).toEqual([]);
    });
});

test.describe('points', () => {
    for (const [side, x, vx, want] of [['yours', 698, 300, [1, 0]], ['your friend’s', 2, -300, [0, 1]]]) {
        test(`the point is ${side} when the ball gets past, and the ball waits in the middle`, async ({ page }) => {
            await start(page);
            const r = await page.evaluate(([bx, bvx]) => {
                Object.assign(ball, { x: bx, y: 60, vx: bvx, vy: 0 });
                step(80);
                return { p: [points.yours, points.theirs], at: [ball.x, ball.y], waiting: wait > 0, toward: Math.sign(ball.vx) };
            }, [x, vx]);
            expect(r.p).toEqual(want);
            expect(r.at).toEqual([350, 250]);
            expect(r.waiting).toBe(true);
            expect(r.toward).toBe(Math.sign(vx)); // to whoever lost the point
        });
    }

    test('are worth 100, and 10 more for each return up to ten', async ({ page }) => {
        await start(page);
        const r = await page.evaluate(() => [0, 3, 25].map((n) => {
            score = 0; returns = n; endPoint('yours');
            return score;
        }));
        expect(r).toEqual([100, 130, 200]);
    });

    test('your friend’s points cost you nothing', async ({ page }) => {
        await start(page);
        expect(await page.evaluate(() => { score = 40; returns = 6; endPoint('theirs'); return [score, returns, rally]; })).toEqual([40, 0, 0]);
    });

    test('hitting the ball again before your friend has is not another return', async ({ page }) => {
        await start(page);
        const r = await page.evaluate(() => {
            for (let i = 0; i < 3; i++) {
                Object.assign(ball, { x: 60, y: 250, vx: -300, vy: 0 });
                step(100);
            }
            return [rally, returns];
        });
        expect(r).toEqual([1, 1]);
    });

    test('the longest rally counts both bats and is saved', async ({ page }) => {
        await start(page);
        const r = await page.evaluate(() => {
            Object.assign(ball, { x: 60, y: 250, vx: -300, vy: 0 }); step(100);
            Object.assign(ball, { x: 640, y: 250, vx: 300, vy: 0 }); step(100);
            return [rally, returns, bestRally, localStorage.getItem('pong-best')];
        });
        expect(r).toEqual([2, 1, 2, '2']);
    });
});

test.describe('the match', () => {
    test('seven points win it, with 50 for each point of the margin, and open the next street', async ({ page }) => {
        await start(page);
        await winMatch(page, 4);
        expect(await page.evaluate(() => [state, score, reached, localStorage.getItem('pong-reached')])).toEqual(['cleared', 250, 2, '2']);
    });

    test('six do not', async ({ page }) => {
        await start(page);
        expect(await page.evaluate(() => { points.yours = 5; endPoint('yours'); return state; })).toBe('playing');
    });

    test('your friend’s seventh ends the game', async ({ page }) => {
        await start(page);
        expect(await page.evaluate(() => { points.theirs = 6; endPoint('theirs'); return [state, won, reached]; })).toEqual(['over', false, 1]);
    });

    test('the score carries into the next street and the points do not', async ({ page }) => {
        await start(page);
        await winMatch(page);
        expect(await page.evaluate(() => { nextStreet(); return [state, level, score, points.yours, points.theirs, wait > 0]; })).toEqual(['playing', 2, 450, 0, 0, true]);
    });

    test('the last street wins the game', async ({ page }) => {
        await start(page, 12);
        await winMatch(page);
        expect(await page.evaluate(() => [state, won])).toEqual(['over', true]);
    });
});

test.describe('your friend', () => {
    test('goes to meet the ball, no faster than the street says', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(1);
            wait = 0;
            Object.assign(ball, { x: 450, y: 450, vx: 200, vy: 0 });
            const y0 = friend.y;
            step(100);
            return [friend.y - y0, street().quick / 10];
        });
        expect(r[0]).toBeGreaterThan(0);
        expect(r[0]).toBeLessThanOrEqual(r[1] + 0.001);
    });

    test('goes back to the middle when the ball is yours to play', async ({ page }) => {
        const y = await page.evaluate(() => {
            startGame(1);
            wait = 0;
            friend.y = 100;
            Object.assign(ball, { x: 600, y: 60, vx: -100, vy: 0 });
            for (let i = 0; i < 10; i++) step(100);
            return friend.y;
        });
        expect(y).toBeCloseTo(250, 3);
    });
});
