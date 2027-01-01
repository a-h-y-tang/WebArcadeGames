// The rules, the twelve fields and what the browser remembers.
const { test, expect } = require('@playwright/test');
const { KEYS, five, open } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });
test.afterEach(({ page }) => { expect(page.gameErrors).toEqual([]); });

test.describe('thistles', () => {
    test('a thistle of one size always bounces to the same height, and the smallest lowest', async ({ page }) => {
        const peaks = await page.evaluate(() => [0, 1, 2, 3].map((tier) => {
            const r = bare([{ tier, x: 60, y: 300 }]);
            r.hand.x = 600;
            runFor(r, 3);
            while (r.thistles[0].vy >= 0) step(r, STILL); // up to a bounce
            const tops = [];
            for (let i = 0; i < 3; i++) {
                let top = H;
                while (r.thistles[0].vy < 0) { step(r, STILL); top = Math.min(top, r.thistles[0].y); }
                while (r.thistles[0].vy >= 0) step(r, STILL);
                tops.push(Math.round(H - top));
            }
            return tops;
        }));
        for (const tops of peaks) expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(3);
        const last = peaks.map((tops) => tops[2]);
        expect([...last].sort((a, b) => a - b)).toEqual(last);
    });

    test('they never leave the field and never stop drifting', async ({ page }) => {
        const bad = await page.evaluate(() => {
            const wrong = [];
            FIELDS.forEach((_, f) => {
                const r = newRun(f);
                r.wait = 0;
                r.hand.x = -5000; // nobody is there
                const speeds = r.thistles.map((t) => Math.abs(t.vx));
                for (let i = 0; i < 40 / DT; i++) {
                    step(r, STILL);
                    r.hand.x = -5000;
                    r.thistles.forEach((t, n) => {
                        const rad = RADII[t.tier];
                        if (t.x < rad - 1 || t.x > W - rad + 1 || t.y < rad - 1 || t.y > H - rad + 1) wrong.push([f, 'out', t.x, t.y]);
                        if (Math.abs(Math.abs(t.vx) - speeds[n]) > 0.01) wrong.push([f, 'speed']);
                        for (const w of r.walls) {
                            const dx = t.x - Math.max(w.x, Math.min(t.x, w.x + w.w));
                            const dy = t.y - Math.max(w.y, Math.min(t.y, w.y + w.h));
                            if (Math.hypot(dx, dy) < rad - 2) wrong.push([f, 'in a wall']);
                        }
                    });
                    if (wrong.length) break;
                }
            });
            return wrong;
        });
        expect(bad).toEqual([]);
    });

    test('a wall turns a thistle back, from above, below and the side', async ({ page }) => {
        const out = await page.evaluate(() => {
            const wall = [{ kind: 'stone', x: 200, y: 200, w: 200, h: 20 }];
            const send = (t) => { const r = bare([{ tier: 0, ...t }], wall); runFor(r, 0.2); return r.thistles[0]; };
            return [send({ x: 300, y: 185, vy: 100 }).vy, send({ x: 300, y: 235, vy: -200 }).vy, send({ x: 185, y: 210, vx: 100 }).vx];
        });
        expect(out[0]).toBeLessThan(0);
        expect(out[1]).toBeGreaterThan(0);
        expect(out[2]).toBe(-100);
    });
});

test.describe('the cord', () => {
    test('goes straight up from the hand, one at a time, and is gone at the top', async ({ page }) => {
        const out = await page.evaluate(() => {
            const r = bare([{ tier: 0, x: 60, y: 100 }]);
            step(r, { move: 0, fire: true });
            const first = { ...r.cord };
            runFor(r, 0.2, { move: 1, fire: true });
            const second = { ...r.cord };
            runFor(r, 1);
            return { first, second, x: r.hand.x, gone: r.cord, left: r.thistles.length };
        });
        expect(out.second.x).toBe(out.first.x);
        expect(out.second.top).toBeLessThan(out.first.top);
        expect(out.x).toBeGreaterThan(out.first.x);
        expect(out.gone).toBe(null);
        expect(out.left).toBe(1); // well to one side, so never touched
    });

    test('a big thistle breaks into two of the next size, flying apart', async ({ page }) => {
        const out = await page.evaluate(() => {
            const r = bare([{ tier: 2, x: 320, y: 200 }]);
            r.cord = { x: 330, top: 300 };
            const all = runFor(r, 0.25);
            return { all, thistles: r.thistles, score: r.score, cord: r.cord };
        });
        expect(out.all.popped).toMatchObject([{ tier: 2, points: 50 }]);
        expect(out.thistles.map((t) => t.tier)).toEqual([1, 1]);
        expect(out.thistles.map((t) => Math.sign(t.vx))).toEqual([-1, 1]);
        expect(out.score).toBe(50);
        expect(out.cord).toBe(null);
    });

    test('the smallest is gone for good, and any part of the cord will do it', async ({ page }) => {
        const left = await page.evaluate(() => {
            const r = bare([{ tier: 0, x: 325, y: 400 }, { tier: 0, x: 60, y: 100 }]);
            r.cord = { x: 320, top: 100 };
            step(r, STILL);
            return r.thistles.length;
        });
        expect(left).toBe(1);
    });

    test('takes the lower of two, and passes beside a round edge', async ({ page }) => {
        const out = await page.evaluate(() => {
            const both = bare([{ tier: 3, x: 320, y: 100 }, { tier: 0, x: 320, y: 300 }]);
            both.cord = { x: 320, top: 130 };
            step(both, STILL);
            const edge = bare([{ tier: 3, x: 320, y: 200 }]);
            edge.cord = { x: 358, top: 238 }; // under the corner of its box, not under it
            step(edge, STILL);
            return [both.thistles.map((t) => t.tier), edge.thistles.length];
        });
        expect(out).toEqual([[3], 1]);
    });

    test('stone stops it, brushwood is cut down by it', async ({ page }) => {
        const out = await page.evaluate(() => ['stone', 'brush'].map((kind) => {
            const r = bare([{ tier: 0, x: 320, y: 100 }], [{ kind, x: 280, y: 250, w: 80, h: 20 }]);
            r.cord = { x: 320, top: 300 };
            const { cut } = runFor(r, 0.2);
            return [cut.length, r.walls.length, r.thistles.length, r.cord];
        }));
        expect(out).toEqual([[0, 1, 1, null], [1, 0, 1, null]]);
    });
});

test.describe('the hand', () => {
    test('walks at one speed and stops at the edges', async ({ page }) => {
        const out = await page.evaluate(() => {
            const r = bare([{ tier: 0, x: 600, y: 100 }]);
            const from = r.hand.x;
            runFor(r, 0.5, { move: -1, fire: false });
            const half = from - r.hand.x;
            runFor(r, 2, { move: -1, fire: false });
            return [half, r.hand.x, HAND_W / 2];
        });
        expect(out[0]).toBeCloseTo(150, 0);
        expect(out[1]).toBe(out[2]);
    });

    test('a touch costs a life, and the field begins again with the score it began with', async ({ page }) => {
        const out = await page.evaluate(() => {
            const r = newRun(1, 500);
            const fresh = JSON.stringify(r.thistles);
            r.wait = 0;
            r.score = 650;
            r.light = 5;
            r.thistles = [{ tier: 1, x: r.hand.x, y: H - 20, vx: 0, vy: 0 }];
            const now = step(r, STILL);
            const held = JSON.stringify(r.thistles);
            runFor(r, STUNG_PAUSE + 0.1);
            return { now, held, lives: r.lives, score: r.score, same: JSON.stringify(r.thistles) === fresh, wait: r.wait, light: r.light === FIELDS[1].light };
        });
        expect(out.now).toMatchObject({ stung: true, end: null });
        expect(out).toMatchObject({ lives: 2, score: 500, same: true, light: true });
        expect(out.wait).toBeGreaterThan(0);
    });

    test('the last life ends it, and what was won in the field counts', async ({ page }) => {
        const out = await page.evaluate(() => {
            const r = bare([{ tier: 0, x: 320, y: H - 12 }]);
            r.lives = 1;
            r.score = 350;
            return [step(r, STILL).end, r.lives, r.score];
        });
        expect(out).toEqual(['over', 0, 350]);
    });

    test('nothing moves before a field begins, but you may walk', async ({ page }) => {
        const out = await page.evaluate(() => {
            const r = newRun(0);
            const before = JSON.stringify(r.thistles);
            runFor(r, 0.5, { move: 1, fire: true });
            return [JSON.stringify(r.thistles) === before, r.cord, r.hand.x > W / 2, r.light === FIELDS[0].light];
        });
        expect(out).toEqual([true, null, true, true]);
    });
});

test.describe('points', () => {
    test('a cleared field pays for the daylight left', async ({ page }) => {
        const out = await page.evaluate(() => {
            const last = () => {
                const r = bare([{ tier: 0, x: 320, y: 200 }]);
                r.cord = { x: 320, top: 205 };
                return r;
            };
            const early = last();
            early.light = 30.5;
            const late = last();
            late.light = 0;
            return [step(early, STILL).end, early.score, step(late, STILL).end, late.score];
        });
        expect(out).toEqual(['cleared', 50 + 200 + 310, 'cleared', 50 + 200]);
    });

    test('daylight runs out harmlessly', async ({ page }) => {
        const out = await page.evaluate(() => {
            const r = bare([{ tier: 0, x: 60, y: 100 }]);
            r.light = 0.05;
            const { end } = runFor(r, 0.5);
            return [end, r.light, r.lives];
        });
        expect(out).toEqual([null, 0, 3]);
    });

    test('a life is given after every fourth field, up to five, and lives left at the end pay', async ({ page }) => {
        const out = await page.evaluate(() => {
            const finish = (field, lives) => {
                const r = newRun(field, 0, lives);
                r.wait = 0;
                r.light = 0;
                r.walls = [];
                r.thistles = [{ tier: 0, x: 320, y: 200, vx: 0, vy: 0 }];
                r.cord = { x: 320, top: 205 };
                step(r, STILL);
                return [r.lives, r.score];
            };
            return [finish(2, 3), finish(3, 3), finish(7, 5), finish(11, 2)];
        });
        expect(out).toEqual([[3, 250], [4, 250], [5, 250], [2, 250 + 1000]]);
    });
});

test.describe('the twelve fields', () => {
    test('each has a name, a verse and thistles that begin clear of everything', async ({ page }) => {
        const fields = await page.evaluate(() => FIELDS.map((f) => ({
            ...f,
            clear: f.thistles.every((t) => f.walls.every((w) => {
                const dx = t.x - Math.max(w.x, Math.min(t.x, w.x + w.w));
                const dy = t.y - Math.max(w.y, Math.min(t.y, w.y + w.h));
                return Math.hypot(dx, dy) > RADII[t.tier];
            }) && t.y + RADII[t.tier] < H - 100 && t.vx !== 0),
            roomy: f.walls.every((w) => w.y + w.h <= H - 140),
        })));
        expect(fields).toHaveLength(12);
        expect(new Set(fields.map((f) => f.name)).size).toBe(12);
        for (const f of fields) {
            expect(f.verse.length, f.name).toBeGreaterThan(20);
            expect(f.ref, f.name).toMatch(/^(\d )?[A-Z][a-z]+ \d+:\d+$/);
            expect([f.clear, f.roomy], f.name).toEqual([true, true]);
        }
    });

    test('the first three open with the thistles they always had', async ({ page }) => {
        const tiers = await page.evaluate(() => FIELDS.slice(0, 3).map((f) => f.thistles.map((t) => t.tier)));
        expect(tiers).toEqual([[2], [2, 2], [3]]);
    });

    for (let part = 0; part < 4; part++) {
        test(`an ordinary player can clear fields ${part * 3 + 1} to ${part * 3 + 3}`, async ({ page }) => {
            test.setTimeout(60_000);
            const games = await page.evaluate((p) => [0, 1, 2].flatMap((i) => [1, 2, 3, 4, 5, 6].map((seed) => ({
                field: p * 3 + i + 1, ...playField(p * 3 + i, seed),
            }))), part);
            for (const field of [1, 2, 3].map((i) => part * 3 + i)) {
                const played = games.filter((g) => g.field === field);
                const won = played.filter((g) => g.end === 'cleared');
                expect(won.length, JSON.stringify(played)).toBeGreaterThanOrEqual(2);
                expect(won.some((g) => g.light > 0), `daylight enough: ${JSON.stringify(played)}`).toBe(true);
            }
        });
    }
});

test.describe('what the browser remembers', () => {
    test('keeps five scores, best first, and the older of two equals ahead', async ({ page }) => {
        const out = await page.evaluate((list) => {
            localStorage.setItem('thornsandthistles-scores', JSON.stringify(list));
            return [addScore('Low', 4000, 1), addScore('Same', 7000, 2), addScore('None', 0, 1), loadScores()];
        }, five);
        expect(out.slice(0, 3)).toEqual([-1, 3, -1]);
        expect(out[3].map((s) => s.name)).toEqual(['Player 1', 'Player 2', 'Player 3', 'Same', 'Player 4']);
    });

    test('a name is tidied and cut to twelve letters', async ({ page }) => {
        const names = await page.evaluate(() => ['  Ruth   of Moab ', 'Nebuchadnezzar', '', '😀'.repeat(15)].map(cleanName));
        expect(names).toEqual(['Ruth of Moab', 'Nebuchadnezz', 'Gleaner', '😀'.repeat(12)]);
    });

    test('nonsense in storage is ignored', async ({ page }) => {
        const out = await page.evaluate(([scores, reached, save]) => {
            const tries = ['', '{', 'null', '7', '[null,1,{"name":3,"score":5,"field":1}]', '{"field":99,"score":1,"lives":3}', '{"field":1,"score":-1,"lives":3}', '{"field":1,"score":1,"lives":9}'];
            return tries.map((text) => {
                for (const key of [scores, reached, save]) localStorage.setItem(key, text);
                return [loadScores().length, loadRun(), loadReached() >= 1 && loadReached() <= 12];
            });
        }, [KEYS.scores, KEYS.reached, KEYS.save]);
        for (const row of out) expect(row).toEqual([0, null, true]);
    });

    test('still works when storage is blocked', async ({ page }) => {
        const out = await page.evaluate(() => {
            Storage.prototype.setItem = () => { throw new Error('blocked'); };
            Storage.prototype.getItem = () => { throw new Error('blocked'); };
            addScore('Ruth', 100, 1);
            return loadScores();
        });
        expect(out).toEqual([{ name: 'Ruth', score: 100, field: 1 }]);
    });
});
