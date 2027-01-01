// The twelve places, caves, bread, scouts, high scores, saves, input and window
// sizes. rocks-of-the-wild-goats.spec.js holds the original rules.
const { test, expect } = require('@playwright/test');
const { GAME_URL, SETTLE, open, start, finish, playPlace } = require('./helpers');

const advance = (page, frames) => page.evaluate((n) => { for (let i = 0; i < n; i++) step(1 / 60); }, frames);
const scoreRows = (page) => page.locator('#scores tbody tr');
const savedScores = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('rally-x-scores')));
const list = (...points) => JSON.stringify(points.map((score, i) => ({ name: `P${i + 1}`, score, place: 1 })));

test.describe('the twelve places', () => {
    test.beforeEach(({ page }) => open(page));

    test('there are twelve, each with its own name, verse, ground and maze', async ({ page }) => {
        const places = await page.evaluate(() => PLACES.map((p, i) => { startGame(i + 1); return { ...p, maze: JSON.stringify(maze) }; }));
        expect(places).toHaveLength(12);
        for (const what of ['name', 'ref', 'verse', 'maze', 'ground']) {
            expect(new Set(places.map((p) => p[what])).size, what).toBe(12);
        }
        for (const p of places) expect(p.ref).toMatch(/^1 Samuel \d+:\d+$/);
    });

    test('they grow harder, and no searcher outruns the runner', async ({ page }) => {
        const [places, runnerSpeed] = await page.evaluate(() => [PLACES, RUNNER_SPEED]);
        for (let i = 1; i < places.length; i++) {
            expect(places[i].speed).toBeGreaterThan(places[i - 1].speed);
            expect(places[i].searchers).toBeGreaterThanOrEqual(places[i - 1].searchers);
            expect(places[i].scouts).toBeGreaterThanOrEqual(places[i - 1].scouts);
        }
        expect(places[11].searchers).toBeGreaterThan(places[0].searchers);
        expect(places[11].speed).toBeLessThan(runnerSpeed);
    });

    test('everything can be reached on foot, with nothing on top of anything else', async ({ page }) => {
        const bad = await page.evaluate(() => PLACES.flatMap((p, i) => {
            startGame(i + 1);
            const from = tileOf(runner);
            const field = distanceField(from.cx, from.cy);
            const things = [runner, ...friends, ...caves, ...searchers, ...(bread ? [bread] : [])].map(tileOf);
            const out = things.filter((t) => !Number.isFinite(field[t.cy][t.cx])).map(() => `${p.name}: out of reach`);
            if (new Set(things.map((t) => `${t.cx},${t.cy}`)).size !== things.length) out.push(`${p.name}: overlap`);
            if (friends.length !== p.friends || searchers.length !== p.searchers || caves.length !== p.caves * 2) out.push(`${p.name}: count`);
            return out;
        }));
        expect(bad).toEqual([]);
    });

    test('searchers start far from the runner and apart from each other', async ({ page }) => {
        const near = await page.evaluate(() => PLACES.map((p, i) => {
            startGame(i + 1);
            const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) / TILE;
            return [Math.min(...searchers.map((s) => gap(s, runner))),
                Math.min(...searchers.flatMap((s, k) => searchers.slice(k + 1).map((o) => gap(s, o))))];
        }));
        for (const [toRunner, toEachOther] of near) {
            expect(toRunner).toBeGreaterThanOrEqual(7);
            expect(toEachOther).toBeGreaterThanOrEqual(5);
        }
    });

    for (let n = 1; n <= 12; n++) {
        test(`place ${n} can be cleared by a careful player`, async ({ page }) => {
            const run = await page.evaluate(playPlace, { n });
            expect(run.cleared, JSON.stringify(run)).toBe(true);
            expect(run.caught, JSON.stringify(run)).toBeLessThan(3);
        });
    }

    test('the last friend brings a card with the verse, and the way on', async ({ page }) => {
        await start(page, 4);
        await page.evaluate(() => { grain = 50; clearPlace(); });
        await expect(page.locator('#overlay-title')).toHaveText('Adullam is behind you');
        await expect(page.locator('#overlay-sub')).toContainText('1 Samuel 22:1');
        await expect(page.locator('#overlay-goal')).toContainText('500 for the grain left over');
        await expect(page.locator('#btn-start')).toHaveText('On to Mizpeh of Moab');
        await page.waitForTimeout(SETTLE);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level, grain])).toEqual(['playing', 5, 100]);
    });

    test('every fourth place gives a life, up to five', async ({ page }) => {
        const after = (n, have) => page.evaluate(([c, l]) => { startGame(c); lives = l; clearPlace(); return lives; }, [n, have]);
        expect(await after(4, 3)).toBe(4);
        expect(await after(5, 3)).toBe(3);
        await expect(page.locator('#overlay-goal')).not.toContainText('a life more');
        expect(await after(8, 5)).toBe(5);
        await expect(page.locator('#overlay-goal')).not.toContainText('a life more'); // there was no room for it
        await after(8, 4);
        await expect(page.locator('#overlay-goal')).toContainText('You have a life more.');
    });

    test('places reached can be started from the menu, and stay open', async ({ page }) => {
        await expect(page.locator('#picker')).toBeHidden();
        await page.evaluate(() => { startGame(); clearPlace(); });
        await page.reload();
        await expect(page.locator('#pick-name')).toHaveText('2. Nob');
        await page.locator('#btn-next').click({ force: true }); // no further than reached
        await expect(page.locator('#pick-name')).toHaveText('2. Nob');
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, level])).toEqual(['playing', 2]);
    });

    test('after a game over the same place is tried again', async ({ page }) => {
        await start(page, 5);
        await finish(page, 0);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, level, score])).toEqual(['playing', 5, 0]);
    });

    test('Hachilah ends the story', async ({ page }) => {
        await start(page, 12);
        await page.evaluate(() => { score = 100; clearPlace(); });
        await expect(page.locator('#overlay-sub')).toContainText('1 Samuel 27:4');
        await expect(page.locator('#btn-start')).toHaveText('Play Again');
        await page.waitForTimeout(SETTLE);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, level])).toEqual(['playing', 1]);
    });
});

test.describe('caves', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page, 4); });

    test('a cave leads to its twin, and the runner walks out of it', async ({ page }) => {
        const r = await page.evaluate(() => {
            const [a, b] = caves;
            placeRunnerAt(a.cx + a.out.x, a.cy + a.out.y);
            setDirection(-a.out.x, -a.out.y);
            let frames = 0;
            while (Math.hypot(runner.x - b.x, runner.y - b.y) > 1 && frames++ < 60) step(1 / 60);
            const arrived = frames < 60;
            for (let i = 0; i < 25; i++) step(1 / 60);
            return { arrived, now: tileOf(runner), want: { cx: b.cx + b.out.x, cy: b.cy + b.out.y } };
        });
        expect(r.arrived).toBe(true);
        expect(r.now).toEqual(r.want);
    });

    test('turning back at the mouth goes in again', async ({ page }) => {
        const back = await page.evaluate(() => {
            const [a, b] = caves;
            placeRunnerAt(a.cx + a.out.x, a.cy + a.out.y);
            setDirection(-a.out.x, -a.out.y);
            for (let i = 0; i < 60 && Math.hypot(runner.x - b.x, runner.y - b.y) > 1; i++) step(1 / 60);
            for (let i = 0; i < 20; i++) step(1 / 60);
            setDirection(-b.out.x, -b.out.y);
            for (let i = 0; i < 60; i++) {
                step(1 / 60);
                if (Math.hypot(runner.x - a.x, runner.y - a.y) < 30) return true;
            }
            return false;
        });
        expect(back).toBe(true);
    });

    test('each is a dead end, so nobody walks through one by accident', async ({ page }) => {
        const ways = await page.evaluate(() => PLACES.flatMap((p, i) => {
            startGame(i + 1);
            return caves.map((c) => DIRS.filter((d) => !isWall(c.cx + d.x, c.cy + d.y)).length);
        }));
        expect(ways.length).toBeGreaterThan(0);
        expect(new Set(ways)).toEqual(new Set([1]));
    });

    test('searchers do not use them', async ({ page }) => {
        const jumped = await page.evaluate(() => {
            startGame(4);
            const [a] = caves;
            const s = searchers[0];
            Object.assign(s, { x: a.x, y: a.y, tx: a.x, ty: a.y });
            let far = 0;
            for (let i = 0; i < 60; i++) {
                const was = { x: s.x, y: s.y };
                step(1 / 60);
                far = Math.max(far, Math.hypot(s.x - was.x, s.y - was.y));
            }
            return far;
        });
        expect(jumped).toBeLessThan(5);
    });
});

test.describe('bread and searchers', () => {
    test.beforeEach(({ page }) => open(page));

    test('bread gives back grain, once, and never more than the bag holds', async ({ page }) => {
        const eat = (have) => page.evaluate((g) => {
            startGame(2);
            searchers = [];
            grain = g;
            placeRunnerAt(tileOf(bread).cx, tileOf(bread).cy);
            step(1 / 60);
            return [Math.round(grain), bread];
        }, have);
        expect(await eat(20)).toEqual([60, null]);
        expect((await eat(90))[0]).toBe(100);
    });

    test('bread eaten stays eaten after being caught', async ({ page }) => {
        const left = await page.evaluate(() => { startGame(2); bread = null; caught(''); return bread; });
        expect(left).toBeNull();
    });

    test('a scout makes for the road ahead, a tracker for the runner', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(12);
            const at = tileOf(runner);
            runner.dir = DIRS.find((d) => !isWall(at.cx + d.x, at.cy + d.y));
            const far = { x: runner.x + 400, y: runner.y };
            return { at, dir: runner.dir, scout: quarry({ ...far, kind: 'scout' }), tracker: quarry({ ...far, kind: 'tracker' }) };
        });
        expect(r.tracker).toEqual(r.at);
        const ahead = (r.scout.cx - r.at.cx) * r.dir.x + (r.scout.cy - r.at.cy) * r.dir.y;
        expect(ahead).toBeGreaterThan(0);
        expect(ahead).toBeLessThanOrEqual(4);
    });

    test('a scout still catches a runner who stands still', async ({ page }) => {
        const caughtHim = await page.evaluate(() => {
            startGame(12);
            searchers = searchers.filter((s) => s.kind === 'scout');
            for (let i = 0; i < 60 * 30; i++) { step(1 / 60); grain = 100; if (lives < 3) return true; }
            return false;
        });
        expect(caughtHim).toBe(true);
    });
});

test.describe('input', () => {
    test.beforeEach(({ page }) => open(page));

    test('holding Space scatters one handful, not the whole bag', async ({ page }) => {
        await start(page);
        for (let i = 0; i < 6; i++) await page.keyboard.down('Space'); // the first press, then repeats
        expect(await page.evaluate(() => herds.length)).toBe(1);
    });

    test('Space held when the last life goes does not skip the result', async ({ page }) => {
        await start(page);
        await page.keyboard.down('Space');
        await page.evaluate(() => { score = 0; endGame(); });
        await page.keyboard.down('Space');
        expect(await page.evaluate(() => state)).toBe('over');
        await page.keyboard.up('Space');
        await page.keyboard.press('Space'); // too soon to be meant
        expect(await page.evaluate(() => state)).toBe('over');
    });

    test('leaving the window pauses the game', async ({ page }) => {
        await start(page);
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await page.evaluate(() => state)).toBe('paused');
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => state)).toBe('playing');
    });

    test('Space on a menu button works that button only', async ({ page }) => {
        await page.locator('#btn-scores').focus();
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => state)).toBe('idle');
        await expect(page.locator('#overlay-title')).toHaveText('High Scores');
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        await start(page);
        await page.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', ctrlKey: true, bubbles: true })));
        expect(await page.evaluate(() => state)).toBe('playing');
    });

    test('the runner turns round at once', async ({ page }) => {
        await start(page);
        const r = await page.evaluate(() => {
            const row = maze.findIndex((line) => line.join('').includes('000'));
            const col = maze[row].join('').indexOf('000');
            placeRunnerAt(col + 1, row);
            setDirection(1, 0);
            for (let i = 0; i < 8; i++) step(1 / 60);
            const far = runner.x;
            setDirection(-1, 0);
            step(1 / 60);
            return runner.x < far;
        });
        expect(r).toBe(true);
    });
});

test.describe('high scores', () => {
    test('the menu opens them, empty at first', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Rocks of the Wild Goats');
    });

    test('a top five score asks for a name, saves it and marks the row', async ({ page }) => {
        await open(page, { 'rally-x-scores': list(900, 300) });
        await start(page, 3);
        await finish(page, 500);
        await page.locator('#name-input').fill('Miriam');
        await page.keyboard.press('Enter');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores .mine')).toContainText('Miriam');
        await page.reload();
        expect(await savedScores(page)).toEqual([
            { name: 'P1', score: 900, place: 1 }, { name: 'Miriam', score: 500, place: 3 }, { name: 'P2', score: 300, place: 1 },
        ]);
        await page.locator('#btn-scores').click();
        await expect(scoreRows(page).nth(1)).toContainText('Miriam');
    });

    test('only five are kept, and a sixth place is not asked for a name', async ({ page }) => {
        await open(page, { 'rally-x-scores': list(900, 800, 700, 600, 500) });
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
        await page.evaluate(() => { score = 20000; clearPlace(); });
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
                if (s === 'over') endGame();
                if (s === 'paused') pauseGame();
                if (s === 'cleared') { grain = 0; clearPlace(); }
            }, where);
            await page.reload();
            expect(await savedScores(page)).toEqual([{ name: 'Friend', score: 700, place: 1 }]);
            await expect(page.locator('#best')).toHaveText('700');
        });
    }

    test('a game left from the pause card is kept once, under the last name', async ({ page }) => {
        await open(page, { 'rally-x-name': 'Ruth' });
        await start(page);
        await page.evaluate(() => { score = 440; pauseGame(); });
        await page.locator('#btn-home').click();
        await page.reload();
        expect(await savedScores(page)).toEqual([{ name: 'Ruth', score: 440, place: 1 }]);
    });

    test('keys held from play do not end up in the name', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.down('d');
        await page.evaluate(() => { score = 500; endGame(); });
        await page.waitForTimeout(SETTLE);
        await page.keyboard.down('d'); // a repeat
        await expect(page.locator('#name-input')).toHaveValue('');
        await page.keyboard.up('d');
        await page.keyboard.type('Dan');
        await expect(page.locator('#name-input')).toHaveValue('Dan');
    });
});

test.describe('saves', () => {
    test('damaged saves are ignored', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page, {
            'rally-x-best': 'lots', 'rally-x-reached': '99.5',
            'rally-x-scores': '[{"name":5,"score":"x"},null,{"name":"Ok","score":10,"place":2},{"name":"No","score":5,"place":77}]',
        });
        await expect(page.locator('#best')).toHaveText('10');
        await expect(page.locator('#picker')).toBeHidden();
        await page.locator('#btn-scores').click();
        await expect(scoreRows(page)).toHaveCount(1);
        expect(errors).toEqual([]);
    });

    test('the game plays and scores with storage blocked', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await page.goto(GAME_URL);
        await page.evaluate(() => { autoStep = false; });
        await start(page);
        await finish(page, 70);
        await page.locator('#name-form button').click();
        await expect(scoreRows(page)).toHaveCount(1);
        expect(errors).toEqual([]);
    });
});

test.describe('window sizes', () => {
    for (const [w, h] of [[1920, 1080], [1280, 720], [1024, 600], [800, 480], [640, 480], [600, 400], [600, 900], [320, 568]]) {
        test(`everything fits at ${w}×${h}`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            await open(page);
            await start(page);
            await page.waitForTimeout(100);
            const m = await page.evaluate(() => {
                const box = (el) => el.getBoundingClientRect().toJSON();
                return {
                    over: [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight],
                    board: box(canvas),
                    others: [...document.querySelectorAll('.stat, #map, .gauge')].map(box),
                    view: [viewW, viewH],
                };
            });
            expect(Math.max(...m.over)).toBeLessThanOrEqual(0);
            for (const r of [m.board, ...m.others]) {
                expect(r.left).toBeGreaterThanOrEqual(0);
                expect(r.top).toBeGreaterThanOrEqual(0);
                expect(r.right).toBeLessThanOrEqual(w);
                expect(r.bottom).toBeLessThanOrEqual(h);
            }
            for (const r of m.others) { // clear of the board
                expect(r.right <= m.board.left || r.left >= m.board.right || r.bottom <= m.board.top || r.top >= m.board.bottom).toBe(true);
            }
            // Square tiles, and at least four of them to see in every direction.
            expect(m.board.width / m.board.height).toBeCloseTo(m.view[0] / m.view[1], 1);
            for (const side of m.view) {
                expect(side).toBeGreaterThanOrEqual(340);
                expect(side).toBeLessThanOrEqual(840);
            }
            expect(m.board.width * m.board.height).toBeGreaterThan(w * h * 0.45);
        });
    }

    test('every card fits a short window or scrolls to its buttons', async ({ page }) => {
        await page.setViewportSize({ width: 640, height: 320 });
        await open(page, { 'rally-x-scores': list(5, 4, 3, 2, 1), 'rally-x-reached': '5' });
        for (const id of ['#btn-start', '#btn-scores', '#btn-home']) {
            if (id === '#btn-home') await page.locator('#btn-scores').click();
            await page.locator(id).scrollIntoViewIfNeeded();
            await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
        }
    });
});
