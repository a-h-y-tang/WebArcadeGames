// The rules, the twelve tracks and what is stored. Nothing here waits for a clock.
const { test, expect } = require('@playwright/test');
const { KEYS, five, open } = require('./helpers');

test.beforeEach(async ({ page }) => {
    await open(page);
    await page.evaluate(() => { autoRun = false; });
});
test.afterEach(({ page }) => { expect(page.gameErrors).toEqual([]); });

test.describe('stages', () => {
    test('there are twelve, each with its own name, verse and track', async ({ page }) => {
        const s = await page.evaluate(() => STAGES.map(({ name, verse, ref }, i) => ({
            name, verse, ref, track: JSON.stringify([0.2, 0.5, 0.8].map((f) => trackFor(i).at(f * trackFor(i).length))),
        })));
        expect(s).toHaveLength(12);
        for (const key of ['name', 'verse', 'track']) expect(new Set(s.map((x) => x[key])).size, key).toBe(12);
        for (const { ref } of s) expect(ref).toMatch(/^(1 Kings|2 Chronicles) \d+:\d+$/);
    });

    test('later stages have more marbles, and are never slower or shorter of colours', async ({ page }) => {
        const s = await page.evaluate(() => STAGES.map(({ marbles, speed, colors }) => ({ marbles, speed, colors })));
        for (let i = 1; i < s.length; i++) {
            expect(s[i].marbles).toBeGreaterThan(s[i - 1].marbles);
            expect(s[i].speed).toBeGreaterThanOrEqual(s[i - 1].speed);
            expect(s[i].colors).toBeGreaterThanOrEqual(s[i - 1].colors);
        }
        expect(s[0]).toEqual({ marbles: 28, speed: 26, colors: 3 }); // as it always began
        expect(s[11].colors).toBe(5);
    });

    test('every track stays on the board, clear of the shooter and of itself', async ({ page }) => {
        const bad = await page.evaluate(() => {
            const out = [];
            STAGES.forEach((_, s) => {
                const t = trackFor(s);
                const pts = [];
                for (let d = 0; d <= t.length; d += 7) pts.push({ d, ...t.at(d) });
                for (const p of pts) {
                    if (p.x < R || p.x > W - R || p.y < R || p.y > H - R) out.push([s + 1, 'off the board', p.d]);
                    if (Math.hypot(p.x - W / 2, p.y - H / 2) < SHOOTER_R + 2 * R + 6) out.push([s + 1, 'too near the shooter', p.d]);
                    for (const q of pts) {
                        if (q.d > p.d + 4 * D && Math.hypot(p.x - q.x, p.y - q.y) < 2 * R + 4) out.push([s + 1, 'crosses itself', p.d]);
                    }
                }
            });
            return out.slice(0, 5);
        });
        expect(bad).toEqual([]);
    });

    test('a place on the track is a true distance, and clamps at both ends', async ({ page }) => {
        const worst = await page.evaluate(() => Math.max(...STAGES.map((_, s) => {
            const t = trackFor(s);
            let off = 0;
            for (let d = 0; d + 5 < t.length; d += 5) {
                const a = t.at(d), b = t.at(d + 5);
                off = Math.max(off, Math.abs(Math.hypot(a.x - b.x, a.y - b.y) - 5));
            }
            return off;
        })));
        expect(worst).toBeLessThan(0.6);
        expect(await page.evaluate(() => {
            const t = trackFor(0);
            return [t.at(-50), t.at(t.length + 50)].map((p, i) => Math.hypot(p.x - t.at(i * t.length).x, p.y - t.at(i * t.length).y));
        })).toEqual([0, 0]);
    });

    for (let stage = 0; stage < 12; stage++) {
        test(`a careful player can clear stage ${stage + 1}`, async ({ page }) => {
            test.setTimeout(60_000);
            const ends = await page.evaluate((s) => [1, 2, 3, 4, 5].map((seed) => playStage(s, seed).end), stage);
            expect(ends.filter((e) => e === 'cleared').length, ends.join()).toBeGreaterThanOrEqual(4);
        });
    }

    test('firing without looking loses', async ({ page }) => {
        const ends = await page.evaluate(() => [1, 2, 3].map((seed) => {
            const r = newRun(4, 0, seed);
            for (let i = 0; i < 200 / DT; i++) {
                if (i % 24 === 0) { r.aim = i * 0.7; fire(r); }
                const { end } = step(r);
                if (end) return end;
            }
            return 'too long';
        }));
        expect(ends).toEqual(['over', 'over', 'over']);
    });
});

test.describe('the line', () => {
    test('hurries in, then crawls at the speed of the stage', async ({ page }) => {
        const [early, before, after, speed] = await page.evaluate(() => {
            const r = newRun(0, 0, 1);
            runFor(r, 2);
            const e = r.head;
            runFor(r, 8);
            const b = r.head;
            runFor(r, 2);
            return [e, b, r.head, STAGES[0].speed];
        });
        expect(early).toBeGreaterThan(speed * 4);
        expect((after - before) / 2).toBeCloseTo(speed, 1);
    });

    test('comes in one marble apart until none are left to come', async ({ page }) => {
        const s = await page.evaluate(() => {
            const r = newRun(0, 0, 1);
            const all = marblesLeft(r);
            runFor(r, 45);
            return { all, still: marblesLeft(r), queue: r.queue, n: r.line.length, gaps: r.line.slice(1).map((m, i) => r.line[i].d - m.d), D };
        });
        expect(s).toMatchObject({ all: 28, still: 28, queue: 0, n: 28 });
        for (const g of s.gaps) expect(g).toBeCloseTo(s.D, 3);
    });

    test('a marble that lands moves those ahead one place on and leaves the rest', async ({ page }) => {
        const s = await page.evaluate(() => {
            const r = lineRun([0, 1, 2, 3], 600);
            land(r, 4, 1); // behind the second
            runFor(r, 0.3);
            const crawl = STAGES[0].speed * (0.3 + DT);
            return { colors: r.line.map((m) => m.color), d: r.line.map((m) => m.d - crawl) };
        });
        expect(s.colors).toEqual([0, 1, 4, 2, 3]);
        [628, 600, 572, 544, 516].forEach((d, i) => expect(s.d[i]).toBeCloseTo(d, 1));
    });

    test('lands ahead of or behind the marble it touches, by the side it came from', async ({ page }) => {
        expect(await page.evaluate(() => [true, false].map((ahead) => {
            const r = lineRun([0, 1, 2], 600);
            land(r, 4, 0, ahead);
            return r.line.map((m) => m.color);
        }))).toEqual([[4, 0, 1, 2], [0, 4, 1, 2]]);
    });

    test('new marbles roll in from the entrance, and never appear half way along', async ({ page }) => {
        const newest = await page.evaluate(() => {
            const r = lineRun([0, 0, 1, 2, 2], 700);
            r.queue = 10;
            r.line.length = 5;
            land(r, 2, 4);     // the end of the line goes
            const seen = new Set(r.line);
            let far = 0;
            for (let i = 0; i < 200; i++) {
                step(r);
                for (const m of r.line) if (!seen.has(m)) { seen.add(m); far = Math.max(far, m.d); }
            }
            return far;
        });
        expect(newest).toBeLessThan(28);
    });

    test('ends the run when the first marble reaches the pit', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = lineRun([0, 1], trackFor(0).length - 1);
            return [step(r).end, runFor(r, 1).end];
        })).toEqual([null, 'over']);
    });
});

test.describe('popping', () => {
    test('three alike pop for ten each, times the stage', async ({ page }) => {
        const s = await page.evaluate(() => [0, 4].map((stage) => {
            const r = lineRun([1, 2, 2, 3], 600, stage);
            const { pops } = land(r, 2, 1);
            return [r.score, pops.length, pops[0].points, r.line.map((m) => m.color)];
        }));
        expect(s).toEqual([[30, 1, 30, [1, 3]], [150, 1, 150, [1, 3]]]);
    });

    test('two alike stay', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = lineRun([1, 2, 3], 600);
            land(r, 2, 1);
            return [r.score, r.line.length];
        })).toEqual([0, 4]);
    });

    test('popping the front costs no ground', async ({ page }) => {
        const [head, first] = await page.evaluate(() => {
            const r = lineRun([2, 2, 1, 3], 800);
            land(r, 2, 0);
            return [r.head, r.line[0].d];
        });
        expect(head).toBeCloseTo(800 - 56, 0);
        expect(first).toBeCloseTo(800 - 56, 0);
    });

    test('the marbles behind a gap roll up to close it', async ({ page }) => {
        const [at, soon] = await page.evaluate(() => {
            const r = lineRun([1, 2, 2, 3, 4], 900);
            land(r, 2, 1);
            const gap = () => r.line[0].d - r.line[1].d;
            const now = gap();
            runFor(r, 0.5);
            return [now, gap()];
        });
        expect(at).toBeGreaterThan(60);
        expect(soon).toBeCloseTo(28, 3);
    });

    test('ends that meet alike pop too, for double, then triple', async ({ page }) => {
        const s = await page.evaluate(() => {
            const r = lineRun([4, 3, 1, 1, 2, 2, 1, 3, 3], 900);
            const first = land(r, 2, 4).pops;
            const line = r.line.length;
            return { first: first.map((p) => p.points), line, then: runFor(r, 1).pops.map((p) => [p.chain, p.points]), left: r.line.length, score: r.score };
        });
        expect(s).toEqual({ first: [30], line: 7, then: [[2, 60], [3, 90]], left: 1, score: 180 });
    });

    test('marbles still to come carry the chain on when the end of the line pops', async ({ page }) => {
        const { first, saved, then } = await page.evaluate(() => {
            // Seeds differ in the colour that comes in next; take one that matches.
            for (let seed = 1; ; seed++) {
                const r = lineRun([3, 1, 1, 2, 2], 100); // the last is just off the track, the next not yet in the line
                r.seed = seed;
                r.queue = 1;
                const { pops } = land(r, 2, 3);
                saveRun(r);
                const back = loadRun();
                step(back);
                if (back.line.at(-1).color === 1) return { first: pops[0].chain, saved: r.line.length, then: runFor(back, 2).pops.map((p) => [p.chain, p.points]) };
            }
        });
        expect([first, saved]).toEqual([1, 3]);
        expect(then).toEqual([[2, 60]]);
    });

    test('ends that meet alike but make only two stay', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = lineRun([1, 2, 2, 1], 900);
            land(r, 2, 1);
            return [runFor(r, 1).pops.length, r.line.length];
        })).toEqual([0, 2]);
    });

    test('popping the last marble clears the stage', async ({ page }) => {
        expect(await page.evaluate(() => land(lineRun([2, 2], 600), 2, 0).end)).toBe('cleared');
    });

    test('a stage is not cleared while marbles are still to come', async ({ page }) => {
        const s = await page.evaluate(() => {
            const r = lineRun([2, 2], 600);
            r.queue = 5;
            const { end } = land(r, 2, 0);
            runFor(r, 2);
            return [end, r.line.length, r.queue];
        });
        expect(s).toEqual([null, 5, 0]);
    });
});

test.describe('the shooter', () => {
    test('fires where it points, and the next marble moves up', async ({ page }) => {
        const s = await page.evaluate(() => {
            const r = lineRun([0, 1], 300);
            r.loaded = 3;
            r.next = 1;
            aimAt(r, W / 2 + 100, H / 2);
            fire(r);
            const [shot] = r.shots;
            return [shot.color, shot.vx > 0, Math.abs(shot.vy) < 1e-6, r.loaded];
        });
        expect(s).toEqual([3, true, true, 1]);
    });

    test('a shot that meets nothing leaves the board and costs nothing', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = lineRun([0, 1], 100);
            aimAt(r, W / 2, H);
            fire(r);
            runFor(r, 1);
            return [r.shots.length, r.line.length, r.score];
        })).toEqual([0, 2, 0]);
    });

    test('swap changes the two marbles over', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = newRun(0, 0, 1);
            r.loaded = 0;
            r.next = 2;
            swap(r);
            return [r.loaded, r.next];
        })).toEqual([2, 0]);
    });

    test('is given only colours that are on the track', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = lineRun([1, 4, 1, 4], 700);
            const got = new Set();
            for (let i = 0; i < 60; i++) { fire(r); got.add(r.next); }
            return [...got].sort();
        })).toEqual([1, 4]);
    });

    test('a marble in hand is changed if its colour has gone for good', async ({ page }) => {
        const [last, more] = await page.evaluate(() => [0, 5].map((queue) => {
            const r = lineRun([1, 2, 2, 1], 700);
            r.queue = queue;
            r.loaded = 2;
            r.next = 2;
            land(r, 2, 1);
            return [r.loaded, r.next];
        }));
        expect(last).toEqual([1, 1]);
        expect(more).toEqual([2, 2]); // others of that colour may yet come
    });

    test('nor is it kept if the last marbles come in without that colour', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = lineRun([1, 0, 1, 0], 700);
            r.queue = 1;
            r.loaded = 2;
            r.next = 2;
            r.seed = 1;
            while (r.queue || r.line.at(-1).color === 2) { // bring in one that is not of that colour
                if (!r.queue) { r.line.pop(); r.queue = 1; }
                step(r);
            }
            step(r);
            return [r.loaded, r.next].every((c) => r.line.some((x) => x.color === c));
        })).toBe(true);
    });

    test('a colour on its way through the air is still of use', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = lineRun([1, 0, 1, 0], 700);
            r.loaded = 2;
            r.next = 2;
            fire(r);
            step(r);
            return r.loaded;
        })).toBe(2);
    });

    test('the sight line ends where the marble would land', async ({ page }) => {
        const wrong = await page.evaluate(() => {
            let bad = 0;
            for (let i = 0; i < 60; i++) {
                const r = newRun(2, 0, 3);
                r.head = 1500;
                step(r);
                r.queue = 0;
                r.line.forEach((m, k) => { m.d = r.head - k * D; m.color = k % 2; });
                r.loaded = 4;
                const sight = lookAlong(r, i / 60 * Math.PI * 2);
                r.aim = i / 60 * Math.PI * 2;
                const before = r.line.length;
                fire(r);
                runFor(r, 0.7);
                const at = r.line.findIndex((m) => m.color === 4);
                if ((sight.at === undefined) !== (r.line.length === before)) bad++;
                else if (sight.at !== undefined && Math.abs(at - sight.at) > 1) bad++; // the line crawls meanwhile
            }
            return bad;
        });
        expect(wrong).toBeLessThanOrEqual(2);
    });

    test('the same seed gives the same game', async ({ page }) => {
        const [a, b, c] = await page.evaluate(() => [5, 5, 6].map((seed) => {
            const r = newRun(1, 0, seed);
            runFor(r, 30);
            return JSON.stringify([r.loaded, r.next, r.line.map((m) => m.color)]);
        }));
        expect(a).toBe(b);
        expect(a).not.toBe(c);
    });
});

test.describe('what is stored', () => {
    test('keeps the best five, best first, the older ahead of an equal', async ({ page }) => {
        const s = await page.evaluate(() => {
            const ranks = [50, 70, 60, 70, 10, 5, 65].map((score, i) => addScore(`P${i}`, score, 1));
            return { ranks, list: loadScores().map((x) => `${x.name} ${x.score}`) };
        });
        expect(s.ranks).toEqual([0, 0, 1, 1, 4, -1, 2]);
        expect(s.list).toEqual(['P1 70', 'P3 70', 'P6 65', 'P2 60', 'P0 50']);
    });

    test('a score of nothing is no high score', async ({ page }) => {
        expect(await page.evaluate(() => addScore('A', 0, 1))).toBe(-1);
    });

    test('tidies names', async ({ page }) => {
        expect(await page.evaluate(() => ['  Ruth   of Moab  ', '', '   ', 'Nebuchadnezzar'].map(cleanName)))
            .toEqual(['Ruth of Moab', 'Mason', 'Mason', 'Nebuchadnezz']);
    });

    test('ignores a damaged list', async ({ page }) => {
        const s = await page.evaluate(([key, good]) => ['{', '7', 'null', JSON.stringify([null, { name: 3 }, { name: 'x', score: -1, stage: 1 },
            { name: 'x', score: 5, stage: 99 }, good])].map((text) => { localStorage.setItem(key, text); return loadScores(); }), [KEYS.scores, five[0]]);
        expect(s).toEqual([[], [], [], [five[0]]]);
    });

    test('a saved run comes back just as it was', async ({ page }) => {
        const [a, b] = await page.evaluate(() => {
            const r = newRun(3, 420, 9);
            runFor(r, 20);
            fire(r);
            runFor(r, 0.05);
            saveRun(r);
            const back = loadRun();
            const kept = JSON.stringify(back) === JSON.stringify(r);
            runFor(r, 10);
            runFor(back, 10);
            return [kept, JSON.stringify(back) === JSON.stringify(r)];
        });
        expect([a, b]).toEqual([true, true]);
    });

    test('a run whose only marble has yet to roll in is no damaged one', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = lineRun([2, 2, 1], 40);
            r.score = 500;
            land(r, 2, 0);
            saveRun(r);
            return [r.head < 0, loadRun()?.score];
        })).toEqual([true, 530]);
    });

    test('a saved run that breaks the rules is ignored', async ({ page }) => {
        const got = await page.evaluate((key) => {
            const r = newRun(1, 100, 4);
            runFor(r, 10);
            const good = JSON.parse(JSON.stringify(r));
            const broken = [
                { stage: 12 }, { stage: -1 }, { score: -5 }, { score: 'a' }, { queue: 9999 }, { head: null }, { head: 1e9 }, { line: 3 },
                { line: [{ color: 9, d: 5, link: 0 }] }, { line: [{ color: 1, d: 'x', link: 0 }] }, { line: [null] }, { loaded: 7 }, { next: null },
                { aim: 'up' }, { shots: [{}] }, { seed: null }, { link: 'x' }, { line: [], queue: 0 },
            ];
            const load = (v) => { localStorage.setItem(key, JSON.stringify(v)); return loadRun(); };
            return [!!load(good), broken.map((b) => load({ ...good, ...b })), load(null), load([])];
        }, KEYS.save);
        expect(got[0]).toBe(true);
        expect(got.slice(1).flat()).toEqual(Array(20).fill(null));
    });
});
