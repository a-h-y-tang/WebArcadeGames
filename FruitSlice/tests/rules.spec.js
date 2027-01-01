// The rules, the orchards, the balance and storage, called directly.
const { test, expect } = require('@playwright/test');
const { KEYS, five, open } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });
test.afterEach(({ page }) => { expect(page.gameErrors).toEqual([]); });

test.describe('flight', () => {
    test('fruit flies in an arc under gravity', async ({ page }) => {
        const t = await page.evaluate(() => {
            const r = bare([thing('fig', 300, 300, { vx: 120, vy: -300 })]);
            for (let i = 0; i < Math.round(0.5 / DT); i++) step(r);
            return r.things[0];
        });
        expect(t.x).toBeCloseTo(360, 0);
        expect(t.vy).toBeCloseTo(150, 0);
        expect(t.y).toBeCloseTo(300 - 300 * 0.5 + 0.5 * 900 * 0.25, 0);
    });

    test('wind carries it aside', async ({ page }) => {
        const vx = await page.evaluate(() => {
            const r = bare([thing('fig', 300, 300)], ORCHARDS.findIndex((o) => o.wind > 0));
            step(r);
            return r.things[0].vx;
        });
        expect(vx).toBeGreaterThan(0);
    });
});

test.describe('cutting', () => {
    const cut = (page, things, ...strokes) => page.evaluate(([list, lines]) => {
        const r = bare(list.map((t) => thing(...t)));
        const hits = lines.map((l) => slice(r, ...l));
        return { score: r.score, cut: r.cut, left: r.things.length, hits };
    }, [things, strokes]);

    test('a stroke through a fruit cuts it for one point', async ({ page }) => {
        expect(await cut(page, [['fig', 300, 300]], [240, 300, 360, 300])).toMatchObject({ score: 1, cut: 1, left: 0 });
    });

    test('a stroke that misses does nothing', async ({ page }) => {
        expect(await cut(page, [['fig', 300, 300]], [0, 0, 20, 20])).toMatchObject({ score: 0, cut: 0, left: 1 });
    });

    test('a blade held still cuts nothing', async ({ page }) => {
        expect(await cut(page, [['fig', 300, 300]], [300, 300, 300, 300])).toMatchObject({ score: 0, left: 1 });
    });

    test('each more fruit in a stroke pays three, in one movement or in many', async ({ page }) => {
        const row = [['fig', 150, 300], ['fig', 300, 300], ['fig', 450, 300]];
        expect((await cut(page, row, [100, 300, 500, 300])).score).toBe(7);
        expect((await cut(page, row, [100, 300, 200, 300], [200, 300, 350, 300], [350, 300, 500, 300])).score).toBe(7);
    });

    test('lifting the blade, or a pause, ends the combo', async ({ page }) => {
        const scores = await page.evaluate(() => {
            const two = () => bare([thing('fig', 200, 300), thing('fig', 400, 300)]);
            const lifted = two();
            slice(lifted, 150, 300, 250, 300);
            endStroke(lifted);
            slice(lifted, 350, 300, 450, 300);
            const slow = two();
            slice(slow, 150, 300, 250, 300);
            slow.time += COMBO_GAP + 0.01;
            slice(slow, 350, 300, 450, 300);
            return [lifted.score, slow.score];
        });
        expect(scores).toEqual([2, 2]);
    });

    test('a stone ends the harvest', async ({ page }) => {
        const { hits } = await cut(page, [['stone', 300, 300]], [240, 300, 360, 300]);
        expect(hits[0].end).toBe('over');
        expect(hits[0].stone.kind).toBe('stone');
    });

    test('fruit before the stone counts, fruit behind it does not', async ({ page }) => {
        const things = [['fig', 450, 300], ['stone', 300, 300], ['fig', 150, 300]];
        expect(await cut(page, things, [100, 300, 500, 300])).toMatchObject({ score: 1, left: 1 });
    });

    test('brushing the edge of a stone is forgiven; the edge of a fruit counts', async ({ page }) => {
        expect((await cut(page, [['stone', 300, 300]], [240, 276, 360, 276])).hits[0].end).toBe(null);
        expect((await cut(page, [['fig', 300, 300]], [240, 274, 360, 274])).score).toBe(1);
    });

    test('filling the basket clears the orchard, even with a stone behind', async ({ page }) => {
        const out = await page.evaluate(() => {
            const r = bare([thing('fig', 200, 300), thing('stone', 400, 300)]);
            r.cut = ORCHARDS[0].goal - 1;
            r.lives = 2;
            const hit = slice(r, 100, 300, 500, 300);
            return [hit.end, r.lives, r.score, hit.healed];
        });
        // 1 for the fruit, 10 for the orchard, 5 for each of the two lives; then a life comes back.
        expect(out).toEqual(['cleared', 3, 21, true]);
    });

    test('never more than three lives', async ({ page }) => {
        expect(await page.evaluate(() => {
            const r = bare([thing('fig', 200, 300)]);
            r.cut = ORCHARDS[0].goal - 1;
            const hit = slice(r, 100, 300, 500, 300);
            return [r.lives, hit.healed];
        })).toEqual([3, false]);
    });
});

test.describe('dropping', () => {
    const fall = (page, kind, lives) => page.evaluate(([k, n]) => {
        const r = bare([thing(k, 300, H - 1, { vy: 300 })]);
        r.lives = n;
        let end = null;
        let dropped = 0;
        for (let i = 0; i < 60 && !end; i++) { const now = step(r); end = now.end; dropped += now.dropped.length; }
        return { lives: r.lives, left: r.things.length, end, dropped };
    }, [kind, lives]);

    test('a fruit that falls past costs a life', async ({ page }) => {
        expect(await fall(page, 'fig', 3)).toEqual({ lives: 2, left: 0, end: null, dropped: 1 });
    });
    test('a stone that falls past costs nothing', async ({ page }) => {
        expect(await fall(page, 'stone', 3)).toEqual({ lives: 3, left: 0, end: null, dropped: 0 });
    });
    test('the last life ends the harvest', async ({ page }) => {
        expect(await fall(page, 'fig', 1)).toMatchObject({ lives: 0, end: 'over' });
    });
});

test.describe('orchards', () => {
    test('there are twelve, each with a name, a verse, known fruit and a goal', async ({ page }) => {
        const list = await page.evaluate(() => ORCHARDS.map((o) => ({ ...o, known: o.fruits.every((f) => FRUITS[f]), waves: o.waves.every((w) => WAVES[w]) })));
        expect(list).toHaveLength(12);
        expect(new Set(list.map((o) => o.name)).size).toBe(12);
        for (const o of list) {
            expect(o.verse.length).toBeGreaterThan(10);
            expect(o.ref).toMatch(/^(\d )?[A-Z][a-z]+ \d+:\d+$/);
            expect(o.known && o.waves).toBe(true);
            expect(o.goal).toBeGreaterThanOrEqual(12);
        }
    });

    test('every wave has fruit, comes up into view and comes down inside the board', async ({ page }) => {
        const bad = await page.evaluate(() => {
            const wrong = [];
            ORCHARDS.forEach((o, n) => {
                const rng = seeded(n + 1);
                for (let i = 0; i < 300; i++) {
                    const wave = makeWave(o, rng);
                    if (!wave.some((w) => w.kind !== 'stone')) wrong.push(`${o.name}: no fruit`);
                    if (wave.filter((w) => w.kind === 'stone').length > 2) wrong.push(`${o.name}: too many stones`);
                    for (const w of wave) {
                        const r = bare([w], n);
                        let top = H;
                        let side = 0;
                        for (let k = 0; k < 600 && r.things.length; k++) {
                            top = Math.min(top, w.y);
                            side = Math.max(side, Math.abs(w.x - W / 2) + w.r);
                            step(r);
                        }
                        if (top > H * 0.6 || top < w.r) wrong.push(`${o.name}: ${w.kind} rose to ${top}`);
                        if (side > W / 2) wrong.push(`${o.name}: ${w.kind} left by the side`);
                    }
                }
            });
            return [...new Set(wrong)].slice(0, 10);
        });
        expect(bad).toEqual([]);
    });

    test('a stone never comes up where a fruit does', async ({ page }) => {
        const closest = await page.evaluate(() => {
            let min = Infinity;
            ORCHARDS.forEach((o, n) => {
                const rng = seeded(n + 50);
                for (let i = 0; i < 300; i++) {
                    const wave = makeWave(o, rng);
                    for (const s of wave.filter((w) => w.kind === 'stone')) {
                        for (const f of wave) if (f !== s) min = Math.min(min, Math.abs(f.x - s.x) - f.r - s.r);
                    }
                }
            });
            return min;
        });
        expect(closest).toBeGreaterThan(0);
    });

    test('waves keep coming until the basket is full', async ({ page }) => {
        const kinds = await page.evaluate(() => {
            const r = newRun(0, 0, 3, seeded(3));
            let n = 0;
            for (let i = 0; i < Math.round(10 / DT); i++) { step(r); n = Math.max(n, r.things.length); r.lives = 3; }
            return n;
        });
        expect(kinds).toBeGreaterThan(0);
    });
});

test.describe('balance', () => {
    test('an ordinary player can clear every orchard, and the later ones are harder', async ({ page }) => {
        test.setTimeout(60_000);
        const rates = await page.evaluate(() => ORCHARDS.map((_, n) => {
            let won = 0;
            for (let seed = 1; seed <= 40; seed++) won += playOrchard(n, seed * 13 + n).end === 'cleared' ? 1 : 0;
            return won / 40;
        }));
        console.log('cleared:', rates.join(' '));
        expect(rates[0]).toBeGreaterThan(0.85);
        for (const rate of rates) expect(rate).toBeGreaterThan(0.1);
        const mean = (list) => list.reduce((a, b) => a + b) / list.length;
        expect(mean(rates.slice(0, 4))).toBeGreaterThan(mean(rates.slice(8)) + 0.15);
    });
});

test.describe('storage', () => {
    test('keeps five, best first, and the older ahead of an equal', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        const out = await page.evaluate(() => [addScore('Late', 500, 2), addScore('Ruth', 800, 3), loadScores().map((s) => s.name)]);
        expect(out).toEqual([-1, 2, ['Player 1', 'Player 2', 'Ruth', 'Player 3', 'Player 4']]);
    });

    test('nothing is not a score', async ({ page }) => {
        expect(await page.evaluate(() => addScore('Ruth', 0, 1))).toBe(-1);
    });

    test('the best score of the old game is kept as a row of the list', async ({ page }) => {
        await open(page, { [KEYS.oldBest]: '42' });
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Friend', score: 42, orchard: 1 }]);
        expect(await page.evaluate(() => { addScore('Ruth', 50, 2); return loadScores().map((s) => s.score); })).toEqual([50, 42]);
    });

    test('names are trimmed, cut to twelve letters and never empty', async ({ page }) => {
        expect(await page.evaluate(() => ['  Ruth   of Moab ', 'Nebuchadnezzar', ' ', null, '🍇🍇'].map(cleanName)))
            .toEqual(['Ruth of Moab', 'Nebuchadnezz', 'Friend', 'Friend', '🍇🍇']);
    });

    for (const junk of ['{', '7', 'null', '[null,{"name":3},{"name":"x","score":-1,"orchard":1},{"name":"x","score":5,"orchard":99}]']) {
        test(`damaged storage is ignored: ${junk.slice(0, 20)}`, async ({ page }) => {
            await open(page, { [KEYS.scores]: junk, [KEYS.save]: junk, [KEYS.reached]: junk === '7' ? '-3' : junk, [KEYS.oldBest]: 'x' });
            expect(await page.evaluate(() => [loadScores(), loadRun(), loadReached()])).toEqual([[], null, 1]);
        });
    }

    test('a saved harvest with impossible figures is not opened', async ({ page }) => {
        for (const save of [{ orchard: 12, score: 1, lives: 3 }, { orchard: 1, score: 1, lives: 0 }, { orchard: 1, score: 1, lives: 9 }, { orchard: 1, score: -1, lives: 3 }]) {
            await open(page, { [KEYS.save]: save });
            expect(await page.evaluate(() => loadRun())).toBe(null);
        }
    });

    test('works for as long as the page is open when storage is blocked', async ({ page }) => {
        const list = await page.evaluate(() => {
            Storage.prototype.setItem = () => { throw new Error('blocked'); };
            addScore('Ruth', 10, 1);
            addScore('Boaz', 20, 1);
            return loadScores().map((s) => s.name);
        });
        expect(list).toEqual(['Boaz', 'Ruth']);
    });
});
