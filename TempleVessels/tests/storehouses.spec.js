// The twelve storehouses, and the rules added with them.
const { test, expect } = require('@playwright/test');
const { open, playLevel } = require('./helpers');

const LEDGE = [
    '            ',
    '            ',
    '   P     G  ',
    ' ########## ',
    '            ',
    '============',
];

test.beforeEach(async ({ page }) => { await open(page); });

test.describe('the storehouses', () => {
    test('there are twelve, each 30 by 18 with its own name and verse', async ({ page }) => {
        const s = await page.evaluate(() => LEVELS.map((l) => ({
            name: l.name, verse: l.verse, ref: l.ref, look: LOOKS[l.look] !== undefined,
            rows: l.map.length, widths: [...new Set(l.map.map((row) => row.length))],
        })));
        expect(s).toHaveLength(12);
        expect(new Set(s.map((l) => l.name)).size).toBe(12);
        expect(new Set(s.map((l) => l.verse)).size).toBe(12);
        for (const l of s) {
            expect(l).toMatchObject({ rows: 18, widths: [30], look: true });
            expect(l.ref).toMatch(/^[A-Z][a-z]+ \d+:\d+$/);
        }
    });

    test('each has one runner, at least five vessels and a guard, all on firm footing', async ({ page }) => {
        const bad = await page.evaluate(() => {
            const problems = [];
            LEVELS.forEach((l, i) => {
                const flat = l.map.join('');
                const count = (ch) => flat.split(ch).length - 1;
                if (count('P') !== 1 || count('$') < 5 || count('G') < 1) problems.push(`${l.name}: counts`);
                loadLevel(i + 1);
                for (const a of [player, ...guards]) if (!isSupported(a.c, a.r)) problems.push(`${l.name}: ${a.c},${a.r}`);
            });
            return problems;
        });
        expect(bad).toEqual([]);
    });

    test('from every place that can be reached, every vessel and the way out can be too', async ({ page }) => {
        const bad = await page.evaluate(() => {
            const next = (k) => {
                const [c, r] = k.split(',').map(Number);
                const out = [];
                const go = (nc, nr) => { if (isPassable(nc, nr)) out.push(`${nc},${nr}`); };
                const dug = tileAt(c, r) === TILE.BRICK;
                go(c, r + 1);
                if (!dug && !isSupported(c, r)) return out;
                go(c - 1, r);
                go(c + 1, r);
                if (tileAt(c, r) === TILE.LADDER) go(c, r - 1);
                if (dug || tileAt(c, r) === TILE.LADDER || tileAt(c, r) === TILE.BAR) return out;
                for (const d of [-1, 1]) {
                    if (tileAt(c + d, r + 1) === TILE.BRICK && isPassable(c + d, r) && isPassable(c + d, r + 2)) out.push(`${c + d},${r + 1}`);
                }
                return out;
            };
            const flood = (from) => {
                const seen = new Set([from]);
                for (const k of seen) for (const n of next(k)) seen.add(n);
                return seen;
            };
            const problems = [];
            LEVELS.forEach((l, i) => {
                loadLevel(i + 1);
                const vessels = [];
                grid.forEach((row, r) => row.forEach((t, c) => { if (t === TILE.GOLD) vessels.push(`${c},${r}`); }));
                const places = flood(`${player.c},${player.r}`);
                for (const from of places) {
                    exitOpen = false;
                    const seen = flood(from);
                    if (!vessels.every((v) => seen.has(v))) problems.push(`${l.name}: vessels from ${from}`);
                    exitOpen = true;
                    if (![...flood(from)].some((k) => k.endsWith(',0'))) problems.push(`${l.name}: out from ${from}`);
                }
            });
            return problems.slice(0, 10);
        });
        expect(bad).toEqual([]);
    });

    for (let n = 1; n <= 12; n++) {
        test(`storehouse ${n} can be cleared with its guards about`, async ({ page }) => {
            test.setTimeout(60_000);
            const runs = [];
            for (const seed of [1, 2, 3, 4, 5]) runs.push(await page.evaluate(playLevel, { n, seed }));
            const good = runs.filter((r) => r.cleared && r.caught < 3);
            expect(good.length, JSON.stringify(runs)).toBeGreaterThanOrEqual(2);
        });
    }
});

test.describe('a new start', () => {
    test('nothing moves until the player does', async ({ page }) => {
        const s = await page.evaluate(() => {
            startGame();
            const g = guards[0];
            const before = [g.c, g.r];
            for (let i = 0; i < 200; i++) step(0.016);
            const still = [g.c, g.r];
            setInput(1, 0);
            for (let i = 0; i < 60; i++) step(0.016);
            return { before, still, waiting, moved: g.c !== before[0], clock: clock > 0 };
        });
        expect(s.still).toEqual(s.before);
        expect(s).toMatchObject({ waiting: false, moved: true, clock: true });
    });

    test('digging starts it too', async ({ page }) => {
        expect(await page.evaluate(() => { startGame(5); dig(1); return [waiting, holes.length]; })).toEqual([false, 1]);
    });

    test('it waits again after a life is lost, and says why', async ({ page }) => {
        await page.evaluate(() => { startGame(); waiting = false; killPlayer('guard'); });
        expect(await page.evaluate(() => waiting)).toBe(true);
        await expect(page.locator('#banner')).toContainText('2 lives left');
        await page.evaluate(() => { waiting = false; killPlayer('hole'); });
        await expect(page.locator('#banner')).toContainText(/hole closed.*1 life left/i);
    });

    test('the banner names the storehouse and gives its hint', async ({ page }) => {
        await page.evaluate(() => startGame(3));
        await expect(page.locator('#banner')).toContainText('The Crossings');
        await expect(page.locator('#banner')).toContainText('Grey stone cannot be dug');
        await page.keyboard.press('ArrowRight');
        await page.evaluate(() => { setInput(1, 0); step(0.016); });
        await expect(page.locator('#banner')).toBeHidden();
    });

    test('a key held through a lost life does not run on', async ({ page }) => {
        await page.evaluate((lines) => { startGame(); loadLevelLines(lines); }, LEDGE);
        await page.keyboard.down('ArrowRight');
        await page.evaluate(() => killPlayer('guard'));
        await page.keyboard.down('ArrowRight'); // the keyboard repeating it
        const c = await page.evaluate(() => { for (let i = 0; i < 40; i++) step(0.016); return player.c; });
        expect(c).toBe(3);
        await page.keyboard.up('ArrowRight');
    });

    test('nor do two, when one of them is let go', async ({ page }) => {
        await page.evaluate((lines) => { startGame(); loadLevelLines(lines); }, LEDGE);
        await page.keyboard.down('ArrowRight');
        await page.keyboard.down('ArrowUp');
        await page.evaluate(() => killPlayer('guard'));
        await page.keyboard.up('ArrowUp');
        expect(await page.evaluate(() => { for (let i = 0; i < 40; i++) step(0.016); return [player.c, waiting]; })).toEqual([3, true]);
        await page.keyboard.up('ArrowRight');
    });
});

test.describe('guards', () => {
    test('a guard right below the runner finds the ladder', async ({ page }) => {
        const s = await page.evaluate(() => {
            startGame();
            loadLevelLines([
                '            ',
                '     P      ',
                ' H##########',
                ' H          ',
                ' H   G      ',
                '============',
            ]);
            const before = lives;
            for (let i = 0; i < 400 && lives === before; i++) step(0.016);
            return before - lives;
        });
        expect(s).toBe(1);
    });

    test('a guard still walks into an open hole', async ({ page }) => {
        const trapped = await page.evaluate((lines) => {
            startGame();
            loadLevelLines(lines);
            dig(1);
            for (let i = 0; i < 300 && !guards[0].trapped; i++) step(0.016);
            return guards[0].trapped;
        }, LEDGE);
        expect(trapped).toBe(true);
    });

    test('a guard who falls on the runner in a hole catches them, and pays nothing', async ({ page }) => {
        const s = await page.evaluate((lines) => {
            startGame();
            loadLevelLines(lines);
            dig(1);
            setPlayerCell(4, 3);
            Object.assign(guards[0], { c: 4, r: 2 });
            const before = lives;
            for (let i = 0; i < 40 && lives === before; i++) step(0.016);
            return { lost: before - lives, score };
        }, LEDGE);
        expect(s).toEqual({ lost: 1, score: 0 });
    });

    test('a buried guard stays away a while, and never returns on top of the runner', async ({ page }) => {
        const s = await page.evaluate((lines) => {
            startGame();
            loadLevelLines(lines);
            const g = guards[0];
            buryGuard(g);
            setPlayerCell(g.spawn.c, g.spawn.r);
            const before = lives;
            for (let i = 0; i < 400; i++) step(0.016);
            const near = { lost: before - lives, away: g.away > 0 };
            setPlayerCell(1, 2);
            for (let i = 0; i < 10; i++) step(0.016);
            return { ...near, back: !(g.away > 0) };
        }, LEDGE);
        expect(s).toEqual({ lost: 0, away: true, back: true });
    });

    test('catches stop paying after ten, so waiting about earns nothing', async ({ page }) => {
        const s = await page.evaluate((lines) => {
            startGame();
            loadLevelLines(lines);
            for (let i = 0; i < 30; i++) trapGuard(guards[0]);
            return { score, TRAP_POINTS, PAID_CATCHES };
        }, LEDGE);
        expect(s.PAID_CATCHES).toBe(10);
        expect(s.score).toBe(10 * s.TRAP_POINTS);
    });
});

test.describe('clearing a storehouse', () => {
    const clear = (page, n, seconds = 30) => page.evaluate(([lv, t]) => {
        startGame(lv);
        waiting = false;
        clock = t;
        completeLevel();
    }, [n, seconds]);

    test('pays for the climb, the lives left and the time left', async ({ page }) => {
        await clear(page, 1, 30);
        expect(await page.evaluate(() => score)).toBe(500 + 300 + 90 * 5);
        await clear(page, 1, 1000);
        expect(await page.evaluate(() => score)).toBe(800);
    });

    test('shows its verse, opens the next and is remembered', async ({ page }) => {
        await clear(page, 1);
        await expect(page.locator('#overlay-title')).toContainText('The Outer Store');
        await expect(page.locator('#overlay-sub')).toContainText('Ezra\u00a01:7');
        await expect(page.locator('#btn-start')).toHaveText('On to The Rope Walk');
        expect(await page.evaluate(() => localStorage.getItem('temple-vessels-reached'))).toBe('2');
    });

    test('every fourth gives a life', async ({ page }) => {
        await clear(page, 3);
        expect(await page.evaluate(() => lives)).toBe(3);
        await clear(page, 4);
        expect(await page.evaluate(() => lives)).toBe(4);
        await expect(page.locator('#overlay-goal')).toContainText('a life more');
    });

    test('the last one brings the vessels home', async ({ page }) => {
        await clear(page, 12);
        expect(await page.evaluate(() => state)).toBe('won');
        await expect(page.locator('#overlay-title')).toContainText('Home to Jerusalem');
    });
});
