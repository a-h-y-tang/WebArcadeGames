// The rules, the twelve places, the balance and what is stored, without the cards.
const { test, expect } = require('@playwright/test');
const { KEYS, five, open, stored } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });
test.afterEach(({ page }) => { expect(page.gameErrors).toEqual([]); });

test.describe('shields', () => {
    test('a ray leaves the tower, costs one, and opens where it was sent', async ({ page }) => {
        const r = await page.evaluate(() => {
            const r = calm();
            const sent = raiseShield(r, 300, 100);
            const from = [r.rays, r.beams[0].x, r.beams[0].y];
            step(r);
            const up = r.beams[0].y < TOWER.y;
            const { opened } = runFor(r, 1);
            return { sent, from, tower: [RAYS - 1, TOWER.x, TOWER.y], up, opened, beams: r.beams.length, at: r.shields.map((s) => [s.x, s.y]) };
        });
        expect(r).toMatchObject({ sent: true, up: true, opened: 1, beams: 0, at: [[300, 100]] });
        expect(r.from).toEqual(r.tower);
    });

    test('the nearer the point, the sooner it opens', async ({ page }) => {
        const [near, far] = await page.evaluate(() => [400, 50].map((y) => {
            const r = calm();
            raiseShield(r, 300, y);
            let n = 0;
            while (r.beams.length) { step(r); n++; }
            return n;
        }));
        expect(near * 3).toBeLessThan(far);
    });

    test('a shield grows, shrinks and is gone', async ({ page }) => {
        const sizes = await page.evaluate(() => [0, 0.25, 0.5, 0.75, 1].map((part) => shieldRadius(part * SHIELD_TIME)));
        expect(sizes.map((n) => Math.round(n))).toEqual([0, 21, 42, 21, 0]);
        expect(await page.evaluate(() => {
            const r = calm();
            raiseShield(r, 300, 100);
            runFor(r, 2);
            return r.shields.length;
        })).toBe(0);
    });

    test('without rays nothing can be raised', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = calm();
            r.rays = 0;
            return [raiseShield(r, 300, 100), r.beams.length, r.rays];
        })).toEqual([false, 0, 0]);
    });

    test('a point on the hillside or off the field is brought into the sky', async ({ page }) => {
        const points = await page.evaluate(() => [[300, 499], [-20, 200], [900, -5]].map(([x, y]) => {
            const r = calm();
            raiseShield(r, x, y);
            return [r.beams[0].toX, r.beams[0].toY];
        }));
        expect(points[0][1]).toBeLessThan(470);
        expect(points[1]).toEqual([0, 200]);
        expect(points[2]).toEqual([600, 0]);
    });

    test('once the last dart is gone no ray can be wasted', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = calm();
            r.toCome = 0;
            return [raiseShield(r, 300, 100), r.rays === RAYS];
        })).toEqual([false, true]);
    });
});

test.describe('darts', () => {
    test('a dart falls from the top to a village that is lit', async ({ page }) => {
        const ok = await page.evaluate(() => {
            for (let seed = 1; seed < 60; seed++) {
                const r = newRun({ place: 3, lit: [false, true, false, false, true, false], seed });
                while (!r.darts.length) step(r);
                const d = { ...r.darts[0] };
                if (!r.lit[d.village] || d.y > 5 || d.x < 0 || d.x > WIDTH) return `seed ${seed}`;
                const time = (ROOF - d.y) / d.vy;
                if (Math.abs(d.x + d.vx * time - VILLAGES[d.village]) > 1e-6) return `seed ${seed} misses`;
                if (Math.abs(Math.hypot(d.vx, d.vy) - dartSpeed(3)) > 1e-6) return 'speed';
            }
            return 'ok';
        });
        expect(ok).toBe('ok');
    });

    test('a shield quenches what is inside it, and nothing outside', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = calm();
            r.shields.push({ x: 300, y: 200, age: SHIELD_TIME / 2 });
            r.darts.push(dartAt(300, 200), dartAt(330, 190), dartAt(360, 200));
            const now = step(r);
            return [now.quenched.length, r.darts.map((d) => d.x), r.score];
        })).toEqual([2, [360], 50]);
    });

    test('a dart that comes through darkens its village, once', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = calm();
            r.darts.push(landing(2), landing(2));
            const now = step(r);
            return [now.struck, r.lit, now.end, r.darts.length, r.score];
        })).toEqual([[2], [true, true, false, true, true, true], null, 0, 0]);
    });

    test('a shield over the roof still saves a village at the last moment', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = calm();
            r.shields.push({ x: VILLAGES[2], y: ROOF - 5, age: SHIELD_TIME / 2 });
            r.darts.push(landing(2));
            step(r);
            return [r.lit[2], r.score];
        })).toEqual([true, 25]);
    });

    test('the same seed brings the same darts', async ({ page }) => {
        expect(await page.evaluate(() => {
            const all = [7, 7, 8].map((seed) => {
                const r = newRun({ place: 2, seed });
                runFor(r, 6);
                return JSON.stringify(r.darts);
            });
            return [all[0] === all[1], all[0] === all[2]];
        })).toEqual([true, false]);
    });
});

test.describe('the end of a place', () => {
    test('exactly as many darts come as were promised', async ({ page }) => {
        const counts = await page.evaluate(() => PLACES.map((_, place) => {
            const r = newRun({ place, seed: 5 });
            let seen = 0;
            let was = 0;
            for (let i = 0; i < 120 / DT && r.toCome; i++) {
                r.lit.fill(true);
                step(r);
                if (r.toCome !== was) { seen++; was = r.toCome; }
            }
            return [seen - (was === 0 ? 1 : 0) + 1, dartCount(place)];
        }));
        for (const [seen, due] of counts) expect(seen).toBe(due + 1); // the first look counts as one
    });

    test('pays for villages and for rays kept back', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = calm();
            r.lit[0] = false;
            r.rays = 7;
            r.toCome = 0;
            const now = step(r);
            return [now.end, now.villages, now.rays, r.score];
        })).toEqual(['cleared', 5, 7, 535]);
    });

    test('waits for a shield that is still on its way', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = calm();
            raiseShield(r, 300, 100);
            r.toCome = 0;
            const first = step(r).end;
            return [first, runFor(r, 3).end];
        })).toEqual([null, 'cleared']);
    });

    test('the last village gone dark ends it at once', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = calm();
            r.lit = [false, true, false, false, false, false];
            r.toCome = 0;
            r.darts.push(landing(1));
            return [step(r).end, r.score];
        })).toEqual(['over', 0]);
    });

    test('after every third place one dark village is lit again', async ({ page }) => {
        const got = await page.evaluate(() => PLACES.map((_, place) => {
            const r = calm(place);
            r.lit[1] = r.lit[4] = false;
            r.toCome = 0;
            const { relit } = step(r);
            return [relit, r.lit.filter(Boolean).length];
        }));
        expect(got.map(([relit]) => relit)).toEqual([null, null, 1, null, null, 1, null, null, 1, null, null, null]);
        expect(got.map(([, n]) => n)).toEqual([4, 4, 5, 4, 4, 5, 4, 4, 5, 4, 4, 4]);
        expect(await page.evaluate(() => { const r = calm(2); r.toCome = 0; return step(r).relit; })).toBe(null);
    });
});

test.describe('the twelve places', () => {
    test('each has a name, a verse, and colours of its own', async ({ page }) => {
        const places = await page.evaluate(() => PLACES);
        expect(places).toHaveLength(12);
        for (const what of ['name', 'ref', 'verse']) expect(new Set(places.map((p) => p[what])).size).toBe(12);
        expect(new Set(places.map((p) => p.sky.join())).size).toBe(12);
    });

    test('begin as the game always did, and bring more darts, faster, each time', async ({ page }) => {
        const table = await page.evaluate(() => PLACES.map((_, p) => [dartCount(p), dartSpeed(p)]));
        expect(table[0]).toEqual([8, 55]);
        for (let i = 1; i < 12; i++) {
            expect(table[i][0]).toBeGreaterThan(table[i - 1][0]);
            expect(table[i][1]).toBeGreaterThan(table[i - 1][1]);
        }
    });

    test('an ordinary player keeps the first place whole, and can keep every other', async ({ page }) => {
        test.setTimeout(60_000);
        const lit = await page.evaluate(() => PLACES.map((_, place) => Array.from({ length: 40 }, (_x, i) => playPlace(newRun({ place, seed: i + 1 }), 1000 + i).lit)));
        const mean = lit.map((a) => a.reduce((x, y) => x + y) / a.length);
        console.log(mean.map((n) => n.toFixed(2)).join(' '));
        expect(mean[0]).toBeGreaterThan(5.8);
        for (const [i, m] of mean.entries()) expect(m, `place ${i + 1}`).toBeGreaterThan(3.5);
        expect(mean[11]).toBeLessThan(5.5); // and it is not a stroll
    });

    test('a whole journey is hard to finish, but not out of reach', async ({ page }) => {
        test.setTimeout(60_000);
        const won = await page.evaluate(() => {
            let n = 0;
            for (let seed = 1; seed <= 60; seed++) {
                let lit;
                let end;
                for (let place = 0; place < PLACES.length; place++) {
                    const r = newRun({ place, lit, seed: seed * 100 + place });
                    ({ end } = playPlace(r, seed * 77 + place));
                    if (end !== 'cleared') break;
                    lit = r.lit;
                }
                if (end === 'cleared') n++;
            }
            return n;
        });
        console.log(`journeys finished: ${won} of 60`);
        expect(won).toBeGreaterThan(6);
        expect(won).toBeLessThan(54);
    });
});

test.describe('storage', () => {
    test('keeps five, best first, and the older ahead of an equal', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        expect(await page.evaluate(() => [addScore('Low', 5000, 1), addScore('Same', 9000, 2), addScore('Top', 9500, 3)])).toEqual([-1, 1, 0]);
        expect((await stored(page, KEYS.scores)).map((s) => s.name)).toEqual(['Top', 'Player 1', 'Same', 'Player 2', 'Player 3']);
    });

    test('a score of nothing is not a high score', async ({ page }) => {
        expect(await page.evaluate(() => addScore('Nil', 0, 1))).toBe(-1);
    });

    test('names are trimmed, cut and never empty', async ({ page }) => {
        expect(await page.evaluate(() => ['  Ruth   of Moab ', '', '   ', '👑'.repeat(20)].map(cleanName)))
            .toEqual(['Ruth of Moab', 'Watchman', 'Watchman', '👑'.repeat(12)]);
    });

    for (const bad of ['{', 'null', '[null, 3, {"name": 1}]', '[{"name":"A","score":-4,"place":1},{"name":"B","score":5,"place":99}]']) {
        test(`high scores that read ${bad} are no scores`, async ({ page }) => {
            await open(page, { [KEYS.scores]: bad });
            expect(await page.evaluate(() => loadScores())).toEqual([]);
        });
    }

    test('a saved game that makes no sense is no saved game', async ({ page }) => {
        const good = { place: 2, score: 300, lit: [true, false, true, true, true, true] };
        const bad = [{ ...good, place: 12 }, { ...good, score: -1 }, { ...good, lit: [true] }, { ...good, lit: Array(6).fill(false) }, { ...good, lit: 'yes' }, { ...good, lit: [1, 1, 1, 1, 1, 1] }, 7];
        for (const save of bad) {
            await open(page, { [KEYS.save]: save });
            expect(await page.evaluate(() => loadRun()), JSON.stringify(save)).toBe(null);
        }
        await open(page, { [KEYS.save]: good });
        expect(await page.evaluate(() => loadRun())).toEqual(good);
    });

    test('works, for as long as the page is open, where storage is refused', async ({ page }) => {
        await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('refused'); } }));
        await open(page);
        expect(await page.evaluate(() => { addScore('Ruth', 50, 1); return loadScores(); })).toEqual([{ name: 'Ruth', score: 50, place: 1 }]);
    });
});
