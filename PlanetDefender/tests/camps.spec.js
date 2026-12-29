// The twelve camps, what is new in them, points, high scores, saves, input, window
// sizes and the game browser. on-eagles-wings.spec.js holds the original rules.
const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');
const { GAME_URL, SETTLE, open, start, finish, playCamp } = require('./helpers');

const ROOT = path.resolve(__dirname, '../..');
const advance = (page, frames) => page.evaluate((n) => { for (let i = 0; i < n; i++) step(1 / 60); }, frames);
const scoreRows = (page) => page.locator('#scores tbody tr');
const savedScores = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('planet-defender-scores')));
const list = (...points) => JSON.stringify(points.map((score, i) => ({ name: `P${i + 1}`, score, camp: 1 })));

test.describe('the twelve camps', () => {
    test.beforeEach(({ page }) => open(page));

    test('there are twelve, each with its own name and verse', async ({ page }) => {
        const camps = await page.evaluate(() => CAMPS);
        expect(camps).toHaveLength(12);
        expect(camps[0].name).toBe('Rameses');
        expect(camps[11].name).toBe('Sinai');
        for (const what of ['name', 'ref', 'verse']) expect(new Set(camps.map((c) => c[what])).size, what).toBe(12);
        for (const c of camps) expect(c.ref).toMatch(/^(Exodus|Numbers) \d+:\d+$/);
    });

    test('they grow harder', async ({ page }) => {
        const camps = await page.evaluate(() => CAMPS);
        for (let i = 1; i < camps.length; i++) {
            expect(camps[i].kites * camps[i].flocks).toBeGreaterThanOrEqual(camps[i - 1].kites * camps[i - 1].flocks);
            expect(camps[i].pace).toBeGreaterThan(camps[i - 1].pace);
            expect(camps[i].falconAfter).toBeLessThanOrEqual(camps[i - 1].falconAfter);
        }
    });

    // With everything on: a fair player gets through on the three lives there are.
    for (let n = 1; n <= 12; n++) {
        test(`camp ${n} can be won by a fair player`, async ({ page }) => {
            test.setTimeout(30_000);
            const runs = [];
            for (const seed of [11, 222, 3333]) runs.push(await page.evaluate(playCamp, { n, seed }));
            expect(runs.map((r) => r.cleared), JSON.stringify(runs)).toEqual([true, true, true]);
            expect(runs.filter((r) => r.lost < 3).length, JSON.stringify(runs)).toBeGreaterThanOrEqual(2);
        });
    }

    test('the last bird gone shows the verse, and leads on to the next camp', async ({ page }) => {
        await start(page);
        await page.evaluate(() => { campActive = true; step(1 / 60); });
        await expect(page.locator('#overlay-title')).toContainText('Rameses');
        await expect(page.locator('#overlay-sub')).toContainText('Exodus 12:38');
        await expect(page.locator('#btn-start')).toHaveText('On to Succoth');
        await page.waitForTimeout(SETTLE);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, camp])).toEqual(['playing', 2]);
    });

    test('camps reached can be started from the menu, and stay open', async ({ page }) => {
        await expect(page.locator('#picker')).toBeHidden();
        await start(page, 4);
        await page.evaluate(() => clearCamp());
        await page.reload();
        await expect(page.locator('#pick-name')).toHaveText('5. Marah');
        await page.locator('#btn-prev').click();
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => camp)).toBe(4);
    });

    test('after a game over the same camp is tried again, from nothing', async ({ page }) => {
        await start(page, 6);
        await finish(page, 0);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [camp, score, lives, state])).toEqual([6, 0, 3, 'playing']);
    });

    test('Sinai is the end of the road', async ({ page }) => {
        await start(page, 12);
        await page.evaluate(() => { score = 100; clearCamp(); });
        expect(await page.evaluate(() => [state, won])).toEqual(['over', true]);
        await expect(page.locator('#overlay-sub')).toContainText('Exodus 19:4');
        await expect(page.locator('#name-form')).toBeVisible();
    });
});

test.describe('birds', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); });

    test('a great kite takes two gusts, and pays more', async ({ page }) => {
        const r = await page.evaluate(() => {
            const b = spawnKite(600, 200, true);
            hitBird(b);
            const after = [birds.length, score];
            hitBird(b);
            return [...after, birds.length, score];
        });
        expect(r).toEqual([1, 0, 0, 250]);
    });

    test('great kites come only where the camp has them', async ({ page }) => {
        const counts = await page.evaluate(() => CAMPS.map((c, i) => {
            startGame(i + 1);
            return [birds.filter((b) => b.strong).length, c.strong, birds.length, c.kites];
        }));
        for (const [strong, want, total, kites] of counts) { expect(strong).toBe(want); expect(total).toBe(kites); }
        expect(counts[0][0]).toBe(0);
        expect(counts[11][0]).toBeGreaterThan(0);
    });

    test('a flock follows the last one when it is gone, or in time', async ({ page }) => {
        const count = () => page.evaluate(() => [birds.filter((b) => b.type === 'kite').length, flocksLeft, state]);
        await page.evaluate(() => { spawnEnabled = false; startGame(8); });
        expect(await count()).toEqual([5, 2, 'playing']);
        await page.evaluate(() => { birds.length = 0; step(1 / 60); });
        expect(await count()).toEqual([5, 1, 'playing']);
        await page.evaluate(() => { for (const b of birds) b.x = wrapX(eagle.x + 1600); flockTimer = 0.01; step(1 / 60); });
        expect(await count()).toEqual([10, 0, 'playing']);
        await page.evaluate(() => { birds.length = 0; step(1 / 60); });
        expect((await count())[2]).toBe('cleared');
    });

    test('with the flock scattered no more kites come', async ({ page }) => {
        await page.evaluate(() => { startGame(8); lambs.length = 1; loseLamb(lambs[0]); });
        expect(await page.evaluate(() => birds.every((b) => b.type === 'vulture'))).toBe(true);
        await page.evaluate(() => { birds.length = 0; step(1 / 60); });
        expect(await page.evaluate(() => state)).toBe('cleared');
        await expect(page.locator('#overlay-title')).toHaveText('Wilderness of Sin is behind you');
        await page.evaluate(() => nextCamp());
        expect(await page.evaluate(() => lambs.length)).toBe(10);
    });

    test('no kite starts near the eagle', async ({ page }) => {
        const near = await page.evaluate(() => {
            let min = Infinity;
            for (let i = 0; i < 200; i++) {
                setSeed(i + 1);
                startGame(12);
                for (const b of birds) min = Math.min(min, Math.abs(wrapDX(b.x, eagle.x)));
            }
            return min;
        });
        expect(near).toBeGreaterThanOrEqual(420);
    });

    test('only the first three falcons in a camp pay, so waiting about does not', async ({ page }) => {
        expect(await page.evaluate(() => {
            for (let i = 0; i < 9; i++) hitBird(spawnFalcon(500, 200));
            return score;
        })).toBe(600);
    });

    test('a gust does not pass through a bird on a slow computer', async ({ page }) => {
        const left = await page.evaluate(() => {
            const missed = [];
            for (let off = 0; off < 50; off += 5) {
                birds.length = 0; gusts.length = 0; fireCooldown = 0;
                Object.assign(eagle, { x: 400, y: 200, vx: 0, vy: 0, facing: 1 });
                Object.assign(spawnKite(600 + off, 208), { state: 'lift' }); // rising slowly through the line
                gust();
                for (let i = 0; i < 6; i++) advanceBy(0.1); // ten frames a second
                if (birds.length) missed.push(off);
            }
            return missed;
        });
        expect(left).toEqual([]);
    });
});

test.describe('lambs', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); });

    test('the camp is not over while a lamb is still falling', async ({ page }) => {
        const r = await page.evaluate(() => {
            const l = lambs[0];
            Object.assign(l, { y: 150, state: 'falling', vy: 0, releaseY: 150 });
            campActive = true;
            step(1 / 60);
            const during = state;
            Object.assign(eagle, { x: l.x, y: l.y });
            step(1 / 60);
            step(1 / 60);
            return [during, state, lambs.length, eagle.held];
        });
        // Caught, and there is nobody left to fear: it is set down for you.
        expect(r).toEqual(['playing', 'cleared', 10, null]);
    });

    test('the camp card counts the lambs and what they paid', async ({ page }) => {
        await page.evaluate(() => { camp = 3; lambs.length = 7; clearCamp(); });
        expect(await page.evaluate(() => score)).toBe(2100);
        await expect(page.locator('#overlay-goal')).toContainText('7 lambs safe');
        await expect(page.locator('#overlay-goal')).toContainText('2100');
    });
});

test.describe('the east wind', () => {
    test('blows the eagle and falling lambs along, only where there is wind', async ({ page }) => {
        await open(page);
        const drift = (n) => page.evaluate((c) => {
            startGame(c);
            birds.length = 0; campActive = false; spawnEnabled = false;
            Object.assign(lambs[0], { x: 1000, y: 120, state: 'falling', vy: 0, releaseY: 120 });
            const x = eagle.x;
            for (let i = 0; i < 30; i++) step(1 / 60);
            return [wrapDX(x, eagle.x), wrapDX(1000, lambs[0].x), CAMPS[c - 1].wind];
        }, n);
        expect(await drift(1)).toEqual([0, 0, 0]);
        const [bird, lamb, wind] = await drift(4);
        expect(wind).toBeLessThan(0); // from the east
        expect(bird).toBeLessThan(-5);
        expect(lamb).toBeLessThan(-2);
    });

    test('the eagle can always fly against it', async ({ page }) => {
        await open(page);
        const worst = await page.evaluate(() => Math.max(...CAMPS.map((c) => Math.abs(c.wind))) / MAX_VX);
        expect(worst).toBeLessThan(0.35);
    });
});

test.describe('losing a life', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); });

    test('clears the thorns out of the air', async ({ page }) => {
        const n = await page.evaluate(() => {
            thorns.push({ x: 1500, y: 200, vx: 0, vy: 0, life: 99 });
            loseEagle();
            return thorns.length;
        });
        expect(n).toBe(0);
    });

    test('can be paused, and goes on from there', async ({ page }) => {
        await page.evaluate(() => { loseEagle(); step(0.1); pauseGame(); });
        expect(await page.evaluate(() => state)).toBe('paused');
        await page.keyboard.press('p');
        expect(await page.evaluate(() => state)).toBe('dying');
        await advance(page, 120);
        expect(await page.evaluate(() => [state, lives])).toEqual(['playing', 2]);
    });
});

test.describe('the ring', () => {
    test('a hair to the left of the join is still on the land', async ({ page }) => {
        await open(page);
        const r = await page.evaluate(() => [wrapX(-1e-14), wrapX(-1), wrapX(WORLD_W), groundYAt(-1e-14) === terrain[0].y]);
        expect(r).toEqual([0, 3199, 0, true]);
    });
});

test.describe('drawing', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); });

    test('the land joins up across the seam of the world', async ({ page }) => {
        const r = await page.evaluate(() => {
            const at = (cam) => {
                camX = wrapX(cam);
                return visiblePoints(terrain, 1).map((p) => p[0]);
            };
            return [at(WORLD_W - 400), at(0), at(1600)].map((xs) => ({
                ordered: xs.every((x, i) => !i || x > xs[i - 1]), first: xs[0], last: xs[xs.length - 1],
            }));
        });
        for (const s of r) {
            expect(s.ordered).toBe(true);
            expect(s.first).toBeLessThanOrEqual(0);
            expect(s.last).toBeGreaterThanOrEqual(800);
        }
    });

    test('every camp draws without error, by day or night', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.evaluate(() => {
            for (let n = 1; n <= 12; n++) {
                startGame(n);
                spawnVulture(500, 200); spawnFalcon(300, 200);
                greatWind();
                spawnKite(500, 200, true);
                lambs[0].state = 'falling';
                for (let i = 0; i < 5; i++) { step(1 / 60); draw(); }
            }
        });
        expect(errors).toEqual([]);
    });

    test('points float up and are tidied away', async ({ page }) => {
        await page.evaluate(() => award(100, 50, 200));
        expect(await page.evaluate(() => floats.length)).toBe(1);
        await advance(page, 80);
        expect(await page.evaluate(() => floats.length)).toBe(0);
    });
});

test.describe('input', () => {
    test.beforeEach(({ page }) => open(page));

    test('holding Space keeps sending gusts', async ({ page }) => {
        await start(page);
        await page.keyboard.down('Space');
        await advance(page, 25);
        expect(await page.evaluate(() => gusts.length)).toBeGreaterThanOrEqual(3);
        await page.keyboard.up('Space');
        await advance(page, 60);
        expect(await page.evaluate(() => gusts.length)).toBe(0);
    });

    test('letting go of A with Shift down stops the eagle', async ({ page }) => {
        await start(page);
        await page.keyboard.down('a');
        expect(await page.evaluate(() => keys.left)).toBe(true);
        await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keyup', { key: 'A', bubbles: true })));
        expect(await page.evaluate(() => keys.left)).toBe(false);
    });

    test('letting go of A keeps going while the arrow is still held', async ({ page }) => {
        await start(page);
        await page.keyboard.down('a');
        await page.keyboard.down('ArrowLeft');
        await page.keyboard.up('a');
        expect(await page.evaluate(() => keys.left)).toBe(true);
    });

    test('leaving the window or hiding the tab pauses, and lets go of every key', async ({ page }) => {
        await start(page);
        await page.keyboard.down('ArrowRight');
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await page.evaluate(() => [state, keys.right])).toEqual(['paused', false]);
        await page.evaluate(() => {
            resumeGame();
            Object.defineProperty(document, 'hidden', { value: true });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        expect(await page.evaluate(() => state)).toBe('paused');
    });

    for (const [name, end] of [['cleared', 'clearCamp'], ['over', 'endGame']]) {
        test(`Space held from play does not skip the card (${name})`, async ({ page }) => {
            await start(page);
            await page.keyboard.down('Space');
            await page.evaluate((f) => window.eval(`${f}()`), end);
            await page.keyboard.down('Space');
            await page.waitForTimeout(SETTLE);
            await page.keyboard.down('Space'); // a repeat
            expect(await page.evaluate(() => state)).toBe(name);
        });
    }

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

    test('a key held while the eagle is away works when it is back', async ({ page }) => {
        await start(page);
        await page.evaluate(() => loseEagle());
        await page.keyboard.down('Space');
        await page.keyboard.down('ArrowRight');
        await advance(page, 110);
        expect(await page.evaluate(() => [state, gusts.length > 0, eagle.vx > 0])).toEqual(['playing', true, true]);
    });

    test('a held B sends one great wind, not all of them', async ({ page }) => {
        await start(page);
        await page.keyboard.down('b');
        await page.keyboard.down('b');
        await page.keyboard.down('b');
        expect(await page.evaluate(() => winds)).toBe(2);
    });
});

test.describe('high scores', () => {
    test('the menu opens them, empty at first', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('On Eagles’ Wings');
    });

    test('a top five score asks for a name, saves it and marks the row', async ({ page }) => {
        await open(page, { 'planet-defender-scores': list(900, 300) });
        await start(page, 3);
        await finish(page, 500);
        await page.locator('#name-input').fill('Miriam');
        await page.keyboard.press('Enter');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores .mine')).toContainText('Miriam');
        await page.reload();
        expect(await savedScores(page)).toEqual([
            { name: 'P1', score: 900, camp: 1 }, { name: 'Miriam', score: 500, camp: 3 }, { name: 'P2', score: 300, camp: 1 },
        ]);
        await page.locator('#btn-scores').click();
        await expect(scoreRows(page).nth(1)).toContainText('Miriam');
    });

    test('only five are kept, and a sixth place is not asked for a name', async ({ page }) => {
        await open(page, { 'planet-defender-scores': list(900, 800, 700, 600, 500) });
        await start(page);
        await finish(page, 500); // equal to the fifth: the older one stays
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(scoreRows(page)).toHaveCount(5);
        await start(page);
        await finish(page, 750);
        await page.locator('#name-form button').click();
        expect((await savedScores(page)).map((s) => s.score)).toEqual([900, 800, 750, 700, 600]);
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

    for (const where of ['over', 'dying', 'paused', 'playing']) {
        test(`the score is kept when the page closes (${where})`, async ({ page }) => {
            await open(page);
            await start(page);
            await page.evaluate((s) => {
                score = 700;
                if (s === 'over') endGame();
                if (s === 'dying') loseEagle();
                if (s === 'paused') pauseGame();
            }, where);
            await page.reload();
            expect(await savedScores(page)).toEqual([{ name: 'Friend', score: 700, camp: 1 }]);
            await expect(page.locator('#best')).toHaveText('700');
        });
    }

    test('a game left from the pause card is kept once, under the last name', async ({ page }) => {
        await open(page, { 'planet-defender-name': 'Ruth' });
        await start(page);
        await page.evaluate(() => { score = 440; pauseGame(); });
        await page.locator('#btn-home').click();
        await page.reload();
        expect(await savedScores(page)).toEqual([{ name: 'Ruth', score: 440, camp: 1 }]);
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
        await page.keyboard.type('Deb');
        await expect(page.locator('#name-input')).toHaveValue('Deb');
    });
});

test.describe('saves', () => {
    test('a best score from Planet Defender still counts', async ({ page }) => {
        await open(page, { 'planet-defender-best': '4200' });
        await expect(page.locator('#best')).toHaveText('4200');
    });

    test('damaged saves are ignored', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page, {
            'planet-defender-best': 'lots', 'planet-defender-reached': '99.5',
            'planet-defender-scores': '[{"name":5,"score":"x"},null,{"name":"Ok","score":10,"camp":2},{"name":"No","score":5,"camp":77}]',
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
            await page.evaluate(() => { score = 123450; best = 123450; updateHud(); });
            await page.waitForTimeout(100);
            const m = await page.evaluate(() => ({
                over: [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight],
                r: canvas.getBoundingClientRect().toJSON(),
                hud: [...document.querySelectorAll('.stat')].map((el) => el.getBoundingClientRect().toJSON()),
                viewW,
            }));
            m.hud.forEach((stat, i) => {
                expect(stat.left).toBeGreaterThanOrEqual(0);
                expect(stat.right).toBeLessThanOrEqual(w);
                expect(stat.bottom).toBeLessThanOrEqual(m.r.top);
                if (i) expect(stat.left).toBeGreaterThan(m.hud[i - 1].right);
            });
            expect(Math.max(...m.over)).toBeLessThanOrEqual(0);
            expect(m.r.top).toBeGreaterThanOrEqual(0);
            expect(m.r.bottom).toBeLessThanOrEqual(h);
            expect(m.r.width / m.r.height).toBeCloseTo(m.viewW / 480, 1);
            expect(m.viewW).toBeGreaterThanOrEqual(480);
            expect(m.viewW).toBeLessThanOrEqual(800);
            // It fills the window one way or the other.
            expect(Math.max(m.r.width / w, m.r.height / h)).toBeGreaterThan(0.75);
        });
    }

    test('every card fits a short window or scrolls to its buttons', async ({ page }) => {
        await page.setViewportSize({ width: 640, height: 320 });
        await open(page, { 'planet-defender-scores': list(5, 4, 3, 2, 1), 'planet-defender-reached': '5' });
        for (const id of ['#btn-start', '#btn-scores', '#btn-home']) {
            if (id === '#btn-home') await page.locator('#btn-scores').click();
            await page.locator(id).scrollIntoViewIfNeeded();
            await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
        }
    });
});

test.describe('the game browser', () => {
    test('lists the game under its new name, and its picture is there', () => {
        const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'game-browser/src/assets/games.json'), 'utf8'));
        const entry = games.find((g) => g.id === 'planet-defender');
        expect(entry).toMatchObject({
            name: "On Eagles' Wings", category: 'Action', dir: 'PlanetDefender', path: 'games/PlanetDefender/index.html',
        });
        expect(fs.existsSync(path.join(ROOT, entry.thumbnail.replace(/^games\//, '')))).toBe(true);
    });

    test('the root README lists it', () => {
        const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
        expect(readme).toMatch(/\| On Eagles' Wings \| \[PlanetDefender\/\]\(PlanetDefender\/\) \| (Complete|In Progress) \|/);
    });
});
