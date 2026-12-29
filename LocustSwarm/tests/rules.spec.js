// The rules, one step at a time.
const { test, expect } = require('@playwright/test');
const { open, start } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

test.describe('the smoke pot', () => {
    test('moves with the keys and stays in the field', async ({ page }) => {
        await start(page);
        const xs = await page.evaluate(() => {
            const out = [pot.x];
            keys.right = true; step(100); out.push(pot.x);
            step(5000); out.push(pot.x + pot.w);
            keys.right = false; keys.left = true; step(9000); out.push(pot.x);
            return out;
        });
        expect(xs[1]).toBeCloseTo(xs[0] + 35, 0);
        expect(xs[2]).toBe(500);
        expect(xs[3]).toBe(0);
    });

    test('follows a finger no faster than the keys, and stops under it', async ({ page }) => {
        await start(page);
        const r = await page.evaluate(() => {
            const x0 = pot.x;
            aimX = 400;
            step(100);
            const after = pot.x - x0;
            step(1000);
            return { after, mid: pot.x + pot.w / 2 };
        });
        expect(r.after).toBeCloseTo(35, 0);
        expect(r.mid).toBeCloseTo(400, 3);
    });

    test('has three puffs in the air at most', async ({ page }) => {
        await start(page);
        expect(await page.evaluate(() => { for (let i = 0; i < 9; i++) puff(); return puffs.length; })).toBe(3);
    });

    test('keeps puffing while the key is held', async ({ page }) => {
        await start(page);
        const n = await page.evaluate(() => {
            locusts.forEach((l) => { l.hy = l.y = -400; }); // nothing in the way
            keys.fire = true;
            step(16);
            const first = puffs.length;
            step(PUFF_GAP * 1.2);
            return [first, puffs.length];
        });
        expect(n).toEqual([1, 2]);
    });

    test('tapping fast is no better than holding, and an early tap is remembered', async ({ page }) => {
        await start(page);
        const n = await page.evaluate(() => {
            locusts.forEach((l) => { l.hy = l.y = -400; }); // nothing in the way
            const tap = () => { holdFire(true); holdFire(false); };
            for (let i = 0; i < 5; i++) tap();
            const now = puffs.length;
            step(PUFF_GAP + 20);
            const later = puffs.length;
            step(PUFF_GAP);
            return [now, later, puffs.length];
        });
        expect(n).toEqual([1, 2, 2]);
    });

    test('a puff that misses is gone at the top', async ({ page }) => {
        await start(page);
        expect(await page.evaluate(() => {
            locusts.forEach((l) => { l.x = l.hx = 450; });
            puff();
            step(900);
            return puffs.length;
        })).toBe(0);
    });
});

test.describe('the swarm', () => {
    test('marches, then turns and comes down at the edge', async ({ page }) => {
        await start(page);
        const r = await page.evaluate(() => {
            const y = locusts[0].y;
            const x = locusts[0].x;
            step(100);
            const moved = locusts[0].x > x;
            const drops = [];
            for (let i = 0; i < 2000 && locusts[0].y === y; i++) step(16);
            drops.push(locusts[0].y - y, marchDir);
            return { moved, drops, right: Math.max(...locusts.map((l) => l.x + l.w)) };
        });
        expect(r.moved).toBe(true);
        expect(r.drops).toEqual([16, -1]);
        expect(r.right).toBeLessThanOrEqual(500);
    });

    test('goes faster as it thins out', async ({ page }) => {
        await start(page);
        const [full, thin] = await page.evaluate(() => {
            const a = marchSpeed();
            locusts.slice(1).forEach((l) => { l.alive = false; });
            return [a, marchSpeed()];
        });
        expect(thin).toBeGreaterThan(full * 2);
    });

    test('each kind pays its own points', async ({ page }) => {
        await start(page);
        const paid = await page.evaluate(() => Object.fromEntries(Object.keys(KINDS).map((kind) => {
            const l = locusts[0];
            Object.assign(l, { alive: true, kind, puffs: KINDS[kind].puffs });
            const before = score;
            let hits = 0;
            while (l.alive && hits < 9) {
                puffs = [{ x: l.x + l.w / 2, y: l.y + 4, w: 3, h: 12 }];
                step(1);
                hits++;
            }
            return [kind, [score - before, hits]];
        })));
        expect(paid).toEqual({ a: [10, 1], b: [20, 1], c: [30, 1], H: [50, 2], L: [40, 1] });
    });

    test('a puff spends itself on one locust', async ({ page }) => {
        await start(page);
        const r = await page.evaluate(() => {
            const [a, b] = locusts;
            b.x = b.hx = a.x; // one on top of the other
            puffs = [{ x: a.x + 10, y: a.y + 4, w: 3, h: 12 }];
            step(1);
            return [a.alive, b.alive, puffs.length];
        });
        expect(r).toEqual([false, true, 0]);
    });

    test('no puff slips through on a slow phone', async ({ page }) => {
        await start(page);
        // 50 ms is the longest frame: 30 px for a puff, more than a locust is tall.
        const missed = await page.evaluate(() => {
            let n = 0;
            for (let gap = 0; gap < 40; gap++) {
                startGame(1);
                const l = locusts[0];
                locusts = [l, locusts[1]]; // nobody below to catch it
                puffs = [{ x: l.x + l.w / 2, y: l.y + l.h + gap, w: 3, h: 1 }];
                step(50); step(50);
                if (l.alive) n++;
            }
            return n;
        });
        expect(missed).toBe(0);
    });

    test('landing costs a life and sends the swarm back up, thinned as it was', async ({ page }) => {
        await start(page);
        const r = await page.evaluate(() => {
            locusts[0].alive = false;
            const left = swarm().length;
            swarm().forEach((l) => { l.hy += 330; l.y = l.hy; });
            step(16);
            return { lives, state, same: swarm().length === left, top: Math.min(...swarm().map((l) => l.y)) };
        });
        expect(r).toEqual({ lives: 2, state: 'running', same: true, top: 56 });
    });
});

test('one moment never costs two lives', async ({ page }) => {
    await start(page);
    const r = await page.evaluate(() => {
        swarm().forEach((l) => { l.hy += 330; l.y = l.hy; });
        husks = [{ x: pot.x + 10, y: pot.y, w: 4, h: 10 }];
        step(1);
        return [lives, Math.min(...swarm().map((l) => l.y))];
    });
    expect(r).toEqual([2, 56]);
});

test.describe('husks and the crop', () => {
    test('a husk falls from the lowest locust of a column', async ({ page }) => {
        await start(page);
        const r = await page.evaluate(() => {
            dropHusk();
            const h = husks[0];
            const over = swarm().filter((l) => Math.abs(l.x + l.w / 2 - h.x - h.w / 2) < 1);
            const y = h.y;
            const from = Math.max(...over.map((l) => l.y + l.h));
            step(100);
            return { from, y, fell: husks[0].y > y };
        });
        expect(r.y).toBe(r.from);
        expect(r.fell).toBe(true);
    });

    test('every third husk comes from over the pot', async ({ page }) => {
        await start(page);
        const far = await page.evaluate(() => {
            movePot(400);
            husks = [];
            for (let i = 0; i < 6; i++) dropHusk();
            return husks.map((h) => Math.abs(h.x - pot.x - pot.w / 2));
        });
        expect(far[2]).toBeLessThan(Math.min(far[0], far[1]));
        expect(far[5]).toBe(far[2]);
    });

    test('every column takes its turn, however many are left', async ({ page }) => {
        await start(page, 10);
        const idle = await page.evaluate(() => {
            const out = [];
            for (let n = 11; n >= 1; n--) {
                locusts = locusts.filter((l) => l.col < n);
                husks = [];
                movePot(WIDTH); // the husks aimed at the pot come from the last column
                for (let i = 0; i < 40; i++) dropHusk();
                if (new Set(husks.map((h) => h.x)).size !== n) out.push(n);
            }
            return out;
        });
        expect(idle).toEqual([]);
    });

    test('the crop stops a husk and loses a piece, but lets smoke by', async ({ page }) => {
        await start(page);
        const r = await page.evaluate(() => {
            const c = crop.filter((p) => p.alive)[0];
            const n = cropLeft();
            puffs = [{ x: c.x + 2, y: c.y + 30, w: 3, h: 12 }];
            step(60);
            const smoke = [cropLeft() === n, puffs.length];
            puffs = [];
            husks = [{ x: c.x + 2, y: c.y - 14, w: 4, h: 10 }];
            step(60);
            return { smoke, lost: n - cropLeft(), husks: husks.length };
        });
        expect(r).toEqual({ smoke: [true, 1], lost: 1, husks: 0 });
    });

    test('a husk on the pot costs a life, then leaves a moment to recover', async ({ page }) => {
        await start(page);
        const r = await page.evaluate(() => {
            const hit = () => { husks = [{ x: pot.x + 10, y: pot.y, w: 4, h: 10 }]; step(16); };
            hit();
            const first = lives;
            hit();
            const soon = lives;
            husks = [];
            step(SAFE_MS);
            hit();
            return [first, soon, lives];
        });
        expect(r).toEqual([2, 2, 1]);
    });

    test('the third life lost ends the game', async ({ page }) => {
        await start(page);
        expect(await page.evaluate(() => {
            lives = 1;
            husks = [{ x: pot.x + 10, y: pot.y, w: 4, h: 10 }];
            step(16);
            return [state, lives, won];
        })).toEqual(['over', 0, false]);
    });
});

test.describe('leapers', () => {
    test('one leaps down at the pot, and goes back to its place', async ({ page }) => {
        await start(page, 6);
        const r = await page.evaluate(() => {
            const n = swarm().length;
            leap();
            const l = locusts.find((o) => o.dive);
            const kind = l.kind;
            pot.x = l.x > 250 ? 0 : 460; // well out of the way
            let low = 0;
            for (let i = 0; i < 1500 && l.dive; i++) { pot.x = l.x > 250 ? 0 : 460; step(16); low = Math.max(low, l.y); }
            return { kind, low, back: [l.x === l.hx, l.y === l.hy], same: swarm().length === n, lives };
        });
        expect(r.kind).toBe('L');
        expect(r.low).toBeGreaterThan(480);
        expect(r).toMatchObject({ back: [true, true], same: true, lives: 3 });
    });

    test('one that lands on the pot costs a life and is gone', async ({ page }) => {
        await start(page, 6);
        expect(await page.evaluate(() => {
            leap();
            const l = locusts.find((o) => o.dive);
            const before = score;
            l.x = pot.x; l.y = pot.y;
            step(1);
            return [lives, l.alive, score - before];
        })).toEqual([2, false, 0]);
    });

    test('a leaping locust pays double', async ({ page }) => {
        await start(page, 6);
        expect(await page.evaluate(() => {
            leap();
            const l = locusts.find((o) => o.dive);
            step(300);
            puffs = [{ x: l.x + 10, y: l.y + 4, w: 3, h: 12 }];
            step(1);
            return score;
        })).toBe(80);
    });

    test('a leap is not a landing, and the field is not clear until it is gone', async ({ page }) => {
        await start(page, 6);
        expect(await page.evaluate(() => {
            leap();
            const l = locusts.find((o) => o.dive);
            locusts.forEach((o) => { if (o !== l) o.alive = false; });
            pot.x = 0; l.x = 400; l.y = 470;
            step(1);
            return [state, lives];
        })).toEqual(['running', 3]);
    });
});

test.describe('the west wind', () => {
    test('a cloud drifts over from the west, and away', async ({ page }) => {
        await start(page);
        const r = await page.evaluate(() => {
            cloudTimer = 1;
            step(16);
            const x = cloud.x;
            step(1000);
            const moved = cloud.x > x;
            for (let i = 0; i < 1000 && cloud; i++) { swarm().forEach((l) => { l.hy = l.y = 56; }); step(16); }
            return [moved, cloud];
        });
        expect(r).toEqual([true, null]);
    });

    test('a puff into the cloud lifts the swarm and clears the husks', async ({ page }) => {
        await start(page);
        const r = await page.evaluate(() => {
            swarm().forEach((l) => { l.hy += 100; l.y = l.hy; });
            const y = locusts[0].y;
            husks = [{ x: 5, y: 300, w: 4, h: 10 }];
            cloudTimer = 1;
            step(300);
            puffs = [{ x: cloud.x + 20, y: cloud.y + 4, w: 3, h: 12 }];
            const before = score;
            step(1);
            const paid = score - before;
            const x = locusts[0].x;
            step(WIND_MS + 20);
            return { paid, husks: husks.length, cloud, lifted: y - locusts[0].y, held: Math.abs(locusts[0].x - x) < 3 };
        });
        expect(r).toMatchObject({ paid: 100, husks: 0, cloud: null, held: true });
        expect(r.lifted).toBeGreaterThan(40);
    });

    test('the wind sends a leaper back to its place', async ({ page }) => {
        await start(page, 6);
        expect(await page.evaluate(() => {
            leap();
            const l = locusts.find((o) => o.dive);
            l.x = pot.x;
            l.y = 400;
            blowWind();
            let low = 0;
            for (let i = 0; i < 300 && l.dive; i++) { step(16); low = Math.max(low, l.y); }
            return [lives, l.alive, l.dive, low <= 400, l.x === l.hx];
        })).toEqual([3, true, null, true, true]);
    });

    test('only the first cloud in a field pays, so waiting for more earns nothing', async ({ page }) => {
        await start(page);
        expect(await page.evaluate(() => {
            const paid = () => { const s = score; blowWind(); return score - s; };
            const got = [paid(), paid()];
            startGame(2);
            return [...got, paid()];
        })).toEqual([100, 0, 100]);
    });

    test('the wind never lifts the swarm above where it began', async ({ page }) => {
        await start(page);
        expect(await page.evaluate(() => {
            wind = WIND_MS;
            step(WIND_MS);
            return Math.min(...swarm().map((l) => l.y));
        })).toBe(56);
    });
});

test.describe('from field to field', () => {
    const clear = () => { locusts.forEach((l) => { l.alive = false; }); step(16); };

    test('clearing a field pays for the field and the crop left', async ({ page }) => {
        await start(page, 2);
        await page.evaluate(() => { crop[0].alive = false; });
        const left = await page.evaluate(() => cropLeft());
        await page.evaluate(clear);
        expect(await page.evaluate(() => [state, score])).toEqual(['cleared', 200 + left * 5]);
    });

    test('the next field is freshly sown, with the score and lives carried on', async ({ page }) => {
        await start(page);
        await page.evaluate(() => { crop.forEach((c) => { c.alive = false; }); lives = 2; });
        await page.evaluate(clear);
        const r = await page.evaluate(() => { const s = score; nextField(); return [state, level, lives, score === s, cropLeft() === crop.length]; });
        expect(r).toEqual(['running', 2, 2, true, true]);
    });

    test('the fourth and eighth fields give a life, up to five', async ({ page }) => {
        const after = [];
        for (const [n, had] of [[3, 3], [4, 3], [8, 5]]) {
            await start(page, n);
            await page.evaluate((h) => { lives = h; }, had);
            await page.evaluate(clear);
            after.push(await page.evaluate(() => lives));
        }
        expect(after).toEqual([3, 4, 5]);
    });

    test('the last field wins, and pays for the lives left', async ({ page }) => {
        await start(page, 12);
        await page.evaluate(clear);
        const r = await page.evaluate(() => [state, won, score - 1200 - cropLeft() * 5]);
        expect(r).toEqual(['over', true, 1500]);
    });

    test('nothing moves unless the game is running', async ({ page }) => {
        await start(page);
        expect(await page.evaluate(() => {
            pauseGame();
            const x = locusts[0].x;
            step(500);
            return locusts[0].x === x;
        })).toBe(true);
    });
});
