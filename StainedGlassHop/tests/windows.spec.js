// The twelve windows, draughts, the cat, doves, points, high scores, saves, input
// and window sizes. stained-glass-hop.spec.js holds the original rules.
const { test, expect } = require('@playwright/test');
const { SETTLE, open, start, advance, hop, at, finish, playWindow } = require('./helpers');

const scoreRows = (page) => page.locator('#scores tbody tr');
const savedScores = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('stainedglass-scores')));
const list = (...points) => JSON.stringify(points.map((score, i) => ({ name: `P${i + 1}`, score, window: 1 })));
const now = (page) => page.evaluate(() => [state, level]);

test.describe('the twelve windows', () => {
    test.beforeEach(({ page }) => open(page));

    test('there are twelve, each with its own name, verse and colours', async ({ page }) => {
        const all = await page.evaluate(() => WINDOWS);
        expect(all).toHaveLength(12);
        for (const what of ['name', 'ref', 'verse', 'glass', 'tip']) {
            expect(new Set(all.map((w) => JSON.stringify(w[what]))).size, what).toBe(12);
        }
        for (const w of all) expect(w.ref).toMatch(/^[A-Z][a-z]+ \d+:\d+$/);
    });

    test('they grow harder', async ({ page }) => {
        const all = await page.evaluate(() => WINDOWS);
        for (let i = 1; i < all.length; i++) {
            expect(all[i].pace).toBeLessThan(all[i - 1].pace);
            expect(all[i].every).toBeLessThanOrEqual(all[i - 1].every);
            expect(all[i].stones).toBeGreaterThanOrEqual(all[i - 1].stones);
        }
    });

    test('every pane can be reached, and every dove is off the window beside a pane', async ({ page }) => {
        const bad = await page.evaluate(() => WINDOWS.flatMap((w, i) => {
            loadWindow(i + 1);
            const out = [];
            if (w.shape.length !== ROWS || w.shape.some((row, r) => row.length !== r + 1)) out.push([w.name, 'shape']);
            if (!hasPane(0, 0)) out.push([w.name, 'no top']);
            if (distancesFrom(0, 0).size !== paneCount()) out.push([w.name, 'cut off']);
            for (const [r, c] of w.doves) {
                if (hasPane(r, c)) out.push([w.name, 'dove on a pane', r, c]);
                if (!Object.keys(HOPS).some((d) => { const q = neighbour(r, c, d); return hasPane(q.r, q.c); })) out.push([w.name, 'dove too far', r, c]);
                const p = centre(r, c);
                if (p.x < 24 || p.x > BOARD_W - 24 || p.y < 30) out.push([w.name, 'dove off the board', r, c]);
            }
            if (w.cat && !w.doves.length) out.push([w.name, 'a cat, but no dove']);
            return out;
        }));
        expect(bad).toEqual([]);
    });

    // With everything coming: a careful player gets through on the three lives there are.
    for (let n = 1; n <= 12; n++) {
        test(`window ${n} can be finished by a careful player`, async ({ page }) => {
            const runs = [];
            for (const seed of [11, 222, 3333]) runs.push(await page.evaluate(playWindow, { n, seed }));
            expect(runs.map((r) => r.cleared), JSON.stringify(runs)).toEqual([true, true, true]);
            expect(runs.filter((r) => r.lost < 3).length, JSON.stringify(runs)).toBeGreaterThanOrEqual(2);
        });
    }

    test('the card has the verse, the points and what is new next', async ({ page }) => {
        await start(page, 4);
        await page.evaluate(() => clearWindow());
        await expect(page.locator('#overlay-sub')).toContainText('Exodus 13:21');
        await expect(page.locator('#overlay-goal')).toContainText('a life more');
        await expect(page.locator('#overlay-goal')).toContainText(await page.evaluate(() => WINDOWS[4].tip));
        await expect(page.locator('#btn-start')).toHaveText('On to The Lampstand');
        await page.waitForTimeout(SETTLE);
        await page.keyboard.press('Space');
        expect(await now(page)).toEqual(['playing', 5]);
    });

    test('every fourth window gives a life, up to five', async ({ page }) => {
        const after = (n, have) => page.evaluate(([w, l]) => { startGame(w); lives = l; clearWindow(); return lives; }, [n, have]);
        expect(await after(4, 3)).toBe(4);
        expect(await after(5, 3)).toBe(3);
        expect(await after(8, 5)).toBe(5);
    });

    test('windows reached can be started from the menu, and stay open', async ({ page }) => {
        await expect(page.locator('#picker')).toBeHidden();
        await page.evaluate(() => { startGame(); clearWindow(); });
        await page.reload();
        await expect(page.locator('#pick-name')).toHaveText('2. The Rainbow');
        await page.keyboard.press('ArrowRight'); // no further than reached
        await expect(page.locator('#pick-name')).toHaveText('2. The Rainbow');
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#pick-name')).toHaveText('1. First Light');
        await page.locator('#btn-next').click();
        await page.locator('#btn-start').click();
        expect(await now(page)).toEqual(['playing', 2]);
    });

    test('after a game over the same window is tried again; after the last, the first', async ({ page }) => {
        await start(page, 5);
        await finish(page, 0);
        await page.locator('#btn-start').click();
        expect(await now(page)).toEqual(['playing', 5]);
        await start(page, 12);
        await page.evaluate(() => clearWindow());
        await expect(page.locator('#overlay-sub')).toContainText('Revelation 21:23');
        await page.waitForTimeout(SETTLE);
        await page.locator('#btn-start').click();
        expect(await now(page)).toEqual(['playing', 1]);
    });
});

test.describe('panes', () => {
    test.beforeEach(({ page }) => open(page));

    test('a gap is a fall', async ({ page }) => {
        await start(page, 2);
        await page.evaluate(() => standOn(4, 1));
        await hop(page, 'ArrowRight', 2);
        expect(await page.evaluate(() => lives)).toBe(2);
    });

    test('a window of two coats needs two landings a pane, 25 points each', async ({ page }) => {
        await start(page, 4);
        await hop(page, 'ArrowDown');
        expect(await page.evaluate(() => [panes[1][0].lit, litCount(), score])).toEqual([1, 1, 25]);
        await hop(page, 'ArrowUp');
        await hop(page, 'ArrowDown');
        expect(await page.evaluate(() => [panes[1][0].lit, litCount(), score])).toEqual([2, 2, 50]);
    });

    test('in a window that fades, landing on a lit pane puts it out, and it pays once', async ({ page }) => {
        await start(page, 6);
        await hop(page, 'ArrowDown');
        await hop(page, 'ArrowUp');
        expect(await page.evaluate(() => [panes[0][0].lit, panes[1][0].lit])).toEqual([0, 1]);
        await hop(page, 'ArrowDown');
        await hop(page, 'ArrowUp');
        await hop(page, 'ArrowDown');
        expect(await page.evaluate(() => [panes[1][0].lit, score])).toEqual([1, 25]);
    });
});

test.describe('what comes down', () => {
    test.beforeEach(({ page }) => open(page));

    test('a shadow warns before anything drops in, and never onto him', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(12);
            grace = 1e9;
            const seen = new Set();
            let least = Infinity;
            let onHim = 0;
            for (let i = 0; i < 400; i++) {
                for (const kind of Object.keys(timers)) {
                    movers.length = 0;
                    addNew(kind);
                    const [m] = movers;
                    seen.add(kind);
                    least = Math.min(least, m.air);
                    if (m.r === hopper.r && m.c === hopper.c) onHim++;
                }
            }
            return { seen: [...seen].sort(), least, onHim, drop: DROP_S };
        });
        expect(r).toEqual({ seen: ['cat', 'draught', 'stone'], least: r.drop, onHim: 0, drop: r.drop });
        expect(r.drop).toBeGreaterThanOrEqual(0.7);
    });

    test('the windows have only what they say', async ({ page }) => {
        const kinds = (n) => page.evaluate((w) => {
            startGame(w);
            grace = 1e9;
            const seen = new Set();
            for (let i = 0; i < 60 * 60; i++) { step(1 / 60); for (const m of movers) seen.add(m.kind); }
            return [...seen].sort();
        }, n);
        expect(await kinds(1)).toEqual(['stone']);
        expect(await kinds(3)).toEqual(['draught', 'stone']);
        expect(await kinds(5)).toEqual(['cat', 'stone']);
    });

    test('no more stones at once than the window allows', async ({ page }) => {
        const most = await page.evaluate(() => {
            startGame(12);
            grace = 1e9;
            let n = 0;
            for (let i = 0; i < 60 * 60; i++) { step(1 / 60); n = Math.max(n, movers.filter((m) => m.kind === 'stone' && !m.gone).length); }
            return [n, win.stones];
        });
        expect(most[0]).toBe(most[1]);
    });

    test('a draught takes a coat off the panes it lands on, never below none', async ({ page }) => {
        await start(page, 3);
        const lit = await page.evaluate(() => {
            random = () => 0;
            standOn(3, 3);
            panes[2][0].lit = 1;
            addMover('draught', 1, 0).wait = 0;
            for (let i = 0; i < 20; i++) step(1 / 60);
            const first = panes[2][0].lit;
            movers[0].wait = 0;
            for (let i = 0; i < 20; i++) step(1 / 60);
            return [first, panes[3][0].lit];
        });
        expect(lit).toEqual([0, 0]);
    });

    test('catching a draught pays 300, for the first three in a window', async ({ page }) => {
        await start(page, 3);
        const scores = await page.evaluate(() => {
            const out = [];
            panes[1][0].paid = 1;
            for (let i = 0; i < 4; i++) {
                standOn(0, 0);
                addMover('draught', 1, 0).wait = 99;
                press('downLeft');
                for (let k = 0; k < 20; k++) step(1 / 60);
                out.push(score);
            }
            return [out, lives, movers.length];
        });
        expect(scores).toEqual([[300, 600, 900, 900], 3, 0]);
    });

    test('a remembered press survives catching a draught, or a stone that cannot hurt yet', async ({ page }) => {
        await start(page, 3);
        const go = (kind, safe) => page.evaluate(([k, g]) => {
            loadWindow(3);
            for (const t of Object.keys(timers)) timers[t] = 1e9;
            grace = g;
            score = 0;
            addMover(k, 1, 0).wait = 99;
            press('downLeft');
            press('downRight');
            for (let i = 0; i < 30; i++) step(1 / 60);
            return [hopper.r, hopper.c, score, lives];
        }, [kind, safe]);
        expect(await go('draught', 0)).toEqual([2, 1, 350, 3]);
        expect(await go('stone', 1)).toEqual([2, 1, 50, 3]);
    });

    test('for a moment after losing a life nothing hurts, then it does', async ({ page }) => {
        await start(page);
        await hop(page, 'ArrowLeft', 1);
        expect(await page.evaluate(() => [lives, grace > 0])).toEqual([2, true]);
        await page.evaluate(() => { for (const k of Object.keys(timers)) timers[k] = 1e9; addMover('stone', 1, 0).wait = 99; });
        await hop(page, 'ArrowDown');
        expect(await page.evaluate(() => lives)).toBe(2);
        await advance(page, 4);
        expect(await page.evaluate(() => lives)).toBe(1);
    });
});

test.describe('the cat and the doves', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page, 8); });

    test('the cat drops in on the pane furthest away', async ({ page }) => {
        expect(await page.evaluate(() => { standOn(6, 0); addNew('cat'); return [movers[0].r, movers[0].c]; })).toEqual([6, 6]);
    });

    test('the cat comes the shortest way, and costs a life', async ({ page }) => {
        const hops = await page.evaluate(() => {
            standOn(6, 0);
            const cat = addMover('cat', 2, 0);
            const seen = [];
            for (let i = 0; i < 900 && hopper.mode === 'stand'; i++) { step(1 / 60); if (seen.at(-1) !== cat.r) seen.push(cat.r); }
            return seen;
        });
        expect(hops).toEqual([2, 3, 4, 5, 6]);
        await advance(page, 1.5);
        expect(await page.evaluate(() => [lives, movers.length])).toEqual([2, 0]);
    });

    test('a dove carries him to the top once, and the cat goes after it for 500', async ({ page }) => {
        const r = await page.evaluate(() => {
            const [dr, dc] = win.doves[0];
            const dir = Object.keys(HOPS).find((d) => { const q = neighbour(dr, dc, d); return hasPane(q.r, q.c); });
            const from = neighbour(dr, dc, dir);
            const back = { upLeft: 'downRight', upRight: 'downLeft', downLeft: 'upRight', downRight: 'upLeft' }[dir];
            standOn(from.r, from.c);
            const before = doves.length;
            addMover('cat', 0, 0).wait = 99;
            press(back);
            for (let i = 0; i < 120; i++) step(1 / 60);
            return { at: [hopper.r, hopper.c], lives, score, used: before - doves.length, cats: movers.length };
        });
        expect(r).toEqual({ at: [0, 0], lives: 3, score: 500, used: 1, cats: 0 });
    });
});

test.describe('points', () => {
    test('a finished window pays 500, what is left of the daylight, and 100 a dove', async ({ page }) => {
        await open(page);
        await start(page, 5);
        const r = await page.evaluate(() => { clock = DAYLIGHT_S - 10; const n = doves.length; clearWindow(); return [score, n]; });
        expect(r[0]).toBe(500 + 50 + 100 * r[1]);
        await start(page, 1);
        expect(await page.evaluate(() => { clock = 9999; clearWindow(); return score; })).toBe(500);
    });

    test('points float up and are tidied away', async ({ page }) => {
        await open(page);
        await start(page);
        await hop(page, 'ArrowDown');
        expect(await page.evaluate(() => effects.length)).toBe(1);
        await advance(page, 2);
        expect(await page.evaluate(() => effects.length)).toBe(0);
    });
});

test.describe('input', () => {
    test.beforeEach(({ page }) => open(page));

    test('a click on the board hops towards it', async ({ page }) => {
        await start(page);
        for (const [dir, where] of [['downRight', [4, 2]], ['downLeft', [4, 1]], ['upRight', [2, 1]], ['upLeft', [2, 0]]]) {
            const p = await page.evaluate((d) => {
                standOn(3, 1);
                const q = neighbour(3, 1, d);
                const box = canvas.getBoundingClientRect();
                const { x, y } = centre(q.r, q.c);
                return [box.left + (x / BOARD_W) * box.width, box.top + (y / BOARD_H) * box.height];
            }, dir);
            await page.mouse.click(...p);
            await advance(page, 0.25);
            expect(await at(page), dir).toEqual(where);
        }
    });

    test('leaving the window or hiding the tab pauses', async ({ page }) => {
        await start(page);
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await page.evaluate(() => state)).toBe('paused');
        await page.evaluate(() => {
            resumeGame();
            Object.defineProperty(document, 'hidden', { value: true });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        expect(await page.evaluate(() => state)).toBe('paused');
    });

    test('a press left over from play does not skip the card', async ({ page }) => {
        await start(page);
        await page.evaluate(() => clearWindow());
        await page.keyboard.press('Space');
        await page.keyboard.press('ArrowDown');
        expect(await page.evaluate(() => state)).toBe('cleared');
    });

    test('the pause button is out of reach behind a card', async ({ page }) => {
        expect(await page.evaluate(() => document.querySelector('.hud').inert)).toBe(true);
        await start(page);
        expect(await page.evaluate(() => document.querySelector('.hud').inert)).toBe(false);
    });

    test('Space on a menu button works that button only', async ({ page }) => {
        await page.locator('#btn-scores').focus();
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => state)).toBe('idle');
        await expect(page.locator('#overlay-title')).toHaveText('High Scores');
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        await start(page);
        await page.evaluate(() => {
            for (const key of ['p', 'd']) document.body.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true }));
        });
        expect(await page.evaluate(() => [state, hopper.mode])).toEqual(['playing', 'stand']);
    });
});

test.describe('high scores', () => {
    test('the menu opens them, empty at first', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Stained Glass Hop');
    });

    test('a top five score asks for a name, saves it and marks the row', async ({ page }) => {
        await open(page, { 'stainedglass-scores': list(900, 300) });
        await start(page, 3);
        await finish(page, 500);
        await page.locator('#name-input').fill('Miriam');
        await page.keyboard.press('Enter');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores .mine')).toContainText('Miriam');
        await page.reload();
        expect(await savedScores(page)).toEqual([
            { name: 'P1', score: 900, window: 1 }, { name: 'Miriam', score: 500, window: 3 }, { name: 'P2', score: 300, window: 1 },
        ]);
        await page.locator('#btn-scores').click();
        await expect(scoreRows(page).nth(1)).toContainText('Miriam');
    });

    test('only five are kept, and a sixth place is not asked for a name', async ({ page }) => {
        await open(page, { 'stainedglass-scores': list(900, 800, 700, 600, 500) });
        await start(page);
        await finish(page, 500); // equal to the fifth: the older one stays
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(scoreRows(page)).toHaveCount(5);
        await start(page);
        await finish(page, 750);
        await page.locator('#name-form button').click();
        expect((await savedScores(page)).map((s) => s.score)).toEqual([900, 800, 750, 700, 600]);
    });

    test('winning asks for a name too', async ({ page }) => {
        await open(page);
        await start(page, 12);
        await page.evaluate(() => { score = 20000; clearWindow(); });
        await expect(page.locator('#name-form')).toBeVisible();
    });

    test('a name is shown as text, and an empty one gets a stand-in', async ({ page }) => {
        await open(page);
        for (const [typed, shown] of [['<b>x</b>', '<b>x</b>'], ['   ', 'Friend']]) {
            await start(page);
            await finish(page, 100);
            await page.locator('#name-input').fill(typed);
            await page.keyboard.press('Enter');
            await expect(page.locator('#scores .mine')).toContainText(shown);
        }
    });

    for (const where of ['over', 'cleared', 'paused', 'playing']) {
        test(`the score is kept when the page closes (${where})`, async ({ page }) => {
            await open(page);
            await start(page);
            await page.evaluate((s) => {
                score = 700;
                if (s === 'cleared') { clock = 9999; score = 200; clearWindow(); }
                if (s === 'over') endGame();
                if (s === 'paused') pauseGame();
            }, where);
            await page.reload();
            expect(await savedScores(page)).toEqual([{ name: 'Friend', score: 700, window: 1 }]);
            await expect(page.locator('#best')).toHaveText('700');
        });
    }

    test('a game left from the pause card is kept once, under the last name', async ({ page }) => {
        await open(page, { 'stainedglass-name': 'Asaph' });
        await start(page, 2);
        await page.evaluate(() => { score = 400; pauseGame(); });
        await page.locator('#btn-home').click();
        await page.reload();
        expect(await savedScores(page)).toEqual([{ name: 'Asaph', score: 400, window: 2 }]);
    });

    test('another tab that got further is not overwritten', async ({ page }) => {
        await open(page);
        await page.evaluate(() => {
            localStorage.setItem('stainedglass-reached', '6');
            localStorage.setItem('stainedglass-best', '9000');
            startGame(1);
            clearWindow();
        });
        expect(await page.evaluate(() => ['reached', 'best'].map((k) => localStorage.getItem(`stainedglass-${k}`)))).toEqual(['6', '9000']);
    });

    test('pausing saves the best score, in case the browser never comes back', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { score = 640; pauseGame(); });
        expect(await page.evaluate(() => localStorage.getItem('stainedglass-best'))).toBe('640');
    });

    test('damaged saves are passed over, and the old best score still counts', async ({ page }) => {
        await open(page, {
            'qbert-best': '725', 'stainedglass-reached': '99',
            'stainedglass-scores': JSON.stringify([null, { name: 5, score: 9 }, { name: 'x', score: -1, window: 1 }, { name: 'Ruth', score: 50, window: 2 }]),
        });
        await expect(page.locator('#best')).toHaveText('725');
        await expect(page.locator('#picker')).toBeHidden();
        await page.locator('#btn-scores').click();
        await expect(scoreRows(page)).toHaveCount(1);
        await page.evaluate(() => localStorage.setItem('stainedglass-scores', '{oops'));
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
    });

    test('it plays, and remembers for now, when the browser blocks storage', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await open(page);
        await start(page);
        await finish(page, 300);
        await page.locator('#name-form button').click();
        await expect(scoreRows(page)).toHaveCount(1);
    });
});

test.describe('fitting the window', () => {
    for (const [width, height] of [[1920, 1080], [1280, 600], [800, 600], [500, 900], [500, 330]]) {
        test(`${width}×${height}: all on screen, sharp, nothing to scroll`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page);
            await start(page);
            await page.evaluate(() => { score = 28450; best = 131250; updateHud(); });
            expect(await page.evaluate(() => { const hud = document.querySelector('.hud'); return hud.scrollWidth - hud.clientWidth; })).toBeLessThanOrEqual(0);
            await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
            const box = await page.locator('#canvas').boundingBox();
            expect(box.x).toBeGreaterThanOrEqual(0);
            expect(box.x + box.width).toBeLessThanOrEqual(width);
            expect(box.width / box.height).toBeCloseTo(620 / 540, 1);
            expect(Math.max(box.width / width, box.height / height)).toBeGreaterThan(0.7);
            expect(await page.evaluate(() => canvas.width / canvas.clientWidth)).toBeCloseTo(1, 1);
        });
    }
});
