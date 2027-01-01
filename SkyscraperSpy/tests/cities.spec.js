// The twelve cities, the kinds of guard, points, high scores, saves, input and
// window sizes. down-in-a-basket.spec.js holds the original rules.
const { test, expect } = require('@playwright/test');
const { GAME_URL, SETTLE, open, start, finish, playCity } = require('./helpers');

const advance = (page, frames) => page.evaluate((n) => { for (let i = 0; i < n; i++) step(1 / 60); }, frames);
const scoreRows = (page) => page.locator('#scores tbody tr');
const savedScores = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('skyscraperspy-scores')));
const list = (...points) => JSON.stringify(points.map((score, i) => ({ name: `P${i + 1}`, score, city: 1 })));

/** Stands the player on a floor, facing right. */
const stand = (page, floor, x) => page.evaluate(([f, px]) => {
    Object.assign(player, { floor: f, y: floorY(f), x: px, riding: -1, facing: 1 });
}, [floor, x]);

test.describe('the twelve cities', () => {
    test.beforeEach(({ page }) => open(page));

    test('there are twelve, each with its own name, verse and tower', async ({ page }) => {
        const cities = await page.evaluate(() => CITIES);
        expect(cities).toHaveLength(12);
        for (const what of ['name', 'ref', 'doors', 'shafts']) {
            expect(new Set(cities.map((c) => JSON.stringify(c[what]))).size, what).toBe(12);
        }
        for (const c of cities) expect(c.ref).toMatch(/^(\d )?[A-Z][a-z]+ \d+:\d+(-\d+)?$/);
    });

    test('they grow harder', async ({ page }) => {
        const cities = await page.evaluate(() => CITIES);
        for (let i = 1; i < cities.length; i++) {
            expect(cities[i].guards).toBeGreaterThanOrEqual(cities[i - 1].guards);
            expect(cities[i].speed).toBeGreaterThan(cities[i - 1].speed);
            expect(cities[i].spawnInterval).toBeLessThanOrEqual(cities[i - 1].spawnInterval);
        }
    });

    test('no shaft covers a door, leaves the tower or crosses another shaft', async ({ page }) => {
        const bad = await page.evaluate(() => CITIES.flatMap(({ name, shafts: list }) => {
            const out = [];
            list.forEach(([x, top, bottom], i) => {
                if (x < 0 || x + SHAFT_W > TOWER_W || top < 0 || bottom >= FLOORS || top >= bottom) out.push([name, i]);
                for (const slot of DOOR_SLOTS) if (x < slot + DOOR_W && slot < x + SHAFT_W) out.push([name, i, slot]);
                for (const [x2, top2, bottom2] of list.slice(i + 1)) {
                    if (Math.abs(x - x2) < SHAFT_W && top <= bottom2 && top2 <= bottom) out.push([name, i, x2]);
                }
            });
            return out;
        }));
        expect(bad).toEqual([]);
    });

    // With guards coming: a careful player gets through on the three tries there are.
    for (let n = 1; n <= 12; n++) {
        test(`city ${n} can be won by a careful player`, async ({ page }) => {
            const runs = [];
            for (const seed of [11, 222, 3333]) runs.push(await page.evaluate(playCity, { n, seed }));
            expect(runs.map((r) => r.cleared)).toEqual([true, true, true]);
            expect(runs.filter((r) => r.caught < 3).length, JSON.stringify(runs)).toBeGreaterThanOrEqual(2);
        });
    }

    test('the gate leads to a card with the verse, and on to the next city', async ({ page }) => {
        await start(page, 2);
        await page.evaluate(() => { scrollsLeft = 0; });
        await stand(page, 15, 20);
        await advance(page, 1);
        await expect(page.locator('#overlay-title')).toHaveText('Jerusalem is behind you');
        await expect(page.locator('#overlay-sub')).toContainText('Acts 9:28');
        await expect(page.locator('#btn-start')).toHaveText('On to Tarsus');
        await page.waitForTimeout(SETTLE);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level])).toEqual(['playing', 3]);
    });

    test('every fourth city gives a life, up to five', async ({ page }) => {
        const after = (n, have) => page.evaluate(([c, l]) => { startGame(c); lives = l; clearCity(); return lives; }, [n, have]);
        expect(await after(4, 3)).toBe(4);
        expect(await after(5, 3)).toBe(3);
        expect(await after(8, 5)).toBe(5);
    });

    test('cities reached can be started from the menu, and stay open', async ({ page }) => {
        await expect(page.locator('#picker')).toBeHidden();
        await page.evaluate(() => { startGame(); clearCity(); });
        await page.reload();
        await expect(page.locator('#pick-name')).toHaveText('2. Jerusalem');
        await page.locator('#btn-next').click({ force: true }); // no further than reached
        await expect(page.locator('#pick-name')).toHaveText('2. Jerusalem');
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, level])).toEqual(['playing', 2]);
    });

    test('after a game over the same city is tried again', async ({ page }) => {
        await start(page, 5);
        await finish(page, 0);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, level, score])).toEqual(['playing', 5, 0]);
    });
});

test.describe('guards', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page, 6); });

    test('a guard lifts his arm before he throws', async ({ page }) => {
        await stand(page, 8, 300);
        const r = await page.evaluate(() => {
            Object.assign(spawnGuard(8, 420), { cooldown: 0 });
            const seen = [];
            for (let i = 0; i < 60 && !throws.length; i++) { step(1 / 60); seen.push(guards[0].windup > 0); }
            return { lifted: seen.filter(Boolean).length, thrown: throws.length };
        });
        expect(r.thrown).toBe(1);
        expect(r.lifted).toBeGreaterThanOrEqual(20);
    });

    test('he forgets the throw if the player leaves his floor', async ({ page }) => {
        await stand(page, 8, 300);
        await page.evaluate(() => { spawnGuard(8, 420).cooldown = 0; });
        await advance(page, 5);
        await stand(page, 9, 300);
        await advance(page, 60);
        expect(await page.evaluate(() => [throws.length, guards[0].windup])).toEqual([0, 0]);
    });

    test('a runner is quicker, throws nothing and runs right up', async ({ page }) => {
        await stand(page, 8, 100);
        const thrown = await page.evaluate(() => {
            spawnGuard(8, 400, -1, 'runner');
            keys.down = true; // crouching does not help
            let any = false;
            for (let i = 0; i < 240 && lives === 3; i++) { step(1 / 60); any = any || throws.length > 0; }
            return any;
        });
        expect(thrown).toBe(false);
        expect(await page.evaluate(() => lives)).toBe(2);
    });

    test('a shield stops a low sack, but not a high one, nor one from behind', async ({ page }) => {
        const hit = (crouching, facing) => page.evaluate(([c, f]) => {
            guards.length = throws.length = 0;
            const g = spawnGuard(8, 340, f, 'shield');
            Object.assign(player, { x: 300, y: floorY(8), floor: 8, facing: 1, crouching: c, cooldown: 0 });
            throwSack();
            updateThrows(0.05);
            return !guards.includes(g);
        }, [crouching, facing]);
        expect(await hit(true, -1)).toBe(false);
        expect(await hit(false, -1)).toBe(true);
        expect(await hit(true, 1)).toBe(true);
    });

    test('a basket takes a shield bearer all the same', async ({ page }) => {
        const left = await page.evaluate(() => {
            spawnGuard(7, shafts[2].x + 26, -1, 'shield').speed = 0;
            Object.assign(player, { x: shafts[2].x + 26, y: floorY(6), floor: 6 });
            baskets[2].y = floorY(6);
            keys.down = true;
            for (let i = 0; i < 40; i++) step(1 / 60);
            return guards.length;
        });
        expect(left).toBe(0);
    });

    test('runners and shields come only where the city has them', async ({ page }) => {
        const kinds = (n) => page.evaluate((c) => {
            loadCity(c);
            return [...new Set(Array.from({ length: 300 }, pickKind))].sort();
        }, n);
        expect(await kinds(1)).toEqual(['watch']);
        expect(await kinds(3)).toEqual(['runner', 'watch']);
        expect(await kinds(12)).toEqual(['runner', 'shield', 'watch']);
    });

    test('a runner comes out only where there is time to see him', async ({ page }) => {
        const nearest = await page.evaluate(() => {
            startGame(12);
            let least = Infinity;
            // Every spot on every floor that has a guardroom.
            for (const f of new Set(doors.filter((d) => d.kind === 'guard').map((d) => d.floor))) {
                for (let x = 20; x < TOWER_W; x += 20) {
                    Object.assign(player, { floor: f, y: floorY(f), x, riding: -1 });
                    for (let i = 0; i < 20; i++) {
                        guards.length = spawnTimer = 0;
                        updateSpawner(0);
                        const [g] = guards;
                        if (g && g.kind === 'runner' && g.floor === f) least = Math.min(least, Math.abs(g.x - x));
                    }
                }
            }
            return least;
        });
        expect(nearest).toBeGreaterThanOrEqual(240);
        expect(nearest).toBeLessThan(720); // some did come out
    });

    test('being caught gives a moment before the next guard comes', async ({ page }) => {
        await page.evaluate(() => { spawnTimer = 0.01; caught(); });
        expect(await page.evaluate(() => spawnTimer === city().spawnInterval)).toBe(true);
    });
});

test.describe('baskets', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); });

    test('stepping out while still holding down does not step back in', async ({ page }) => {
        await page.evaluate(() => {
            Object.assign(player, { x: 176, riding: 0, y: floorY(0) + 20 });
            baskets[0].y = player.y;
            keys.down = keys.right = true;
        });
        await advance(page, 90);
        expect(await page.evaluate(() => [player.riding, player.floor, player.x > shafts[0].x + SHAFT_W])).toEqual([-1, 1, true]);
    });

    test('the player moves to the middle of the basket', async ({ page }) => {
        await page.evaluate(() => { player.x = shafts[0].x + 2; keys.down = true; });
        await advance(page, 40);
        expect(await page.evaluate(() => [player.riding, player.x])).toEqual([0, 176]);
    });

    test('a basket held against the end of its rope is not moving, and sweeps up nobody', async ({ page }) => {
        await page.evaluate(() => {
            Object.assign(player, { x: 176, riding: 0 });
            Object.assign(spawnGuard(0, 207), { speed: 0, cooldown: 99 });
            player.x = 160;
            keys.up = true;
        });
        await advance(page, 1);
        expect(await page.evaluate(() => [baskets[0].vy, guards.length])).toEqual([0, 1]);
    });
});

test.describe('points', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); });

    test('only the first twelve guards in a city pay, so waiting about does not', async ({ page }) => {
        const r = await page.evaluate(() => {
            for (let i = 0; i < 20; i++) { spawnGuard(3, 300); dropGuard(0, GUARD_POINTS); }
            return score;
        });
        expect(r).toBe(1200);
        await page.evaluate(() => { loadCity(2); spawnGuard(3, 300); dropGuard(0, GUARD_POINTS); });
        expect(await page.evaluate(() => score)).toBe(1300);
    });

    test('the night runs out, but the city can still be cleared', async ({ page }) => {
        await page.evaluate(() => { nightLeft = 0.01; scrollsLeft = 0; });
        await advance(page, 2);
        await stand(page, 15, 20);
        await advance(page, 1);
        expect(await page.evaluate(() => [nightLeft, nightBonus, score])).toEqual([0, 0, 1000]);
    });

    test('points float up and are tidied away', async ({ page }) => {
        await page.evaluate(() => award(100, 50, 50));
        expect(await page.evaluate(() => effects.length)).toBe(1);
        await advance(page, 70);
        expect(await page.evaluate(() => effects.length)).toBe(0);
    });
});

test.describe('input', () => {
    test.beforeEach(({ page }) => open(page));

    test('letting go of A with Shift down stops the player', async ({ page }) => {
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

    test('Space held from play does not skip the card', async ({ page }) => {
        await start(page);
        await page.keyboard.down('Space');
        await page.evaluate(() => { scrollsLeft = 0; clearCity(); });
        await page.waitForTimeout(SETTLE);
        await page.keyboard.down('Space'); // a repeat
        expect(await page.evaluate(() => state)).toBe('cleared');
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

    test('P goes on from exactly where things were', async ({ page }) => {
        await start(page, 3);
        const now = () => page.evaluate(() => JSON.stringify([state, level, score, player, baskets, nightLeft]));
        await page.evaluate(() => { keys.left = true; for (let i = 0; i < 50; i++) step(1 / 60); keys.left = false; });
        const before = await now();
        await page.keyboard.press('p');
        await advance(page, 10);
        await page.keyboard.press('p');
        expect(await now()).toBe(before);
    });
});

test.describe('high scores', () => {
    test('the menu opens them, empty at first', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Down in a Basket');
    });

    test('a top five score asks for a name, saves it and marks the row', async ({ page }) => {
        await open(page, { 'skyscraperspy-scores': list(900, 300) });
        await start(page, 3);
        await finish(page, 500);
        await page.locator('#name-input').fill('Miriam');
        await page.keyboard.press('Enter');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores .mine')).toContainText('Miriam');
        await page.reload();
        expect(await savedScores(page)).toEqual([
            { name: 'P1', score: 900, city: 1 }, { name: 'Miriam', score: 500, city: 3 }, { name: 'P2', score: 300, city: 1 },
        ]);
        await page.locator('#btn-scores').click();
        await expect(scoreRows(page).nth(1)).toContainText('Miriam');
    });

    test('only five are kept, and a sixth place is not asked for a name', async ({ page }) => {
        await open(page, { 'skyscraperspy-scores': list(900, 800, 700, 600, 500) });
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
        await page.evaluate(() => { score = 20000; clearCity(); });
        await expect(page.locator('#name-form')).toBeVisible();
        await expect(page.locator('#overlay-sub')).toContainText('Acts 28:31');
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
                if (s === 'cleared') { nightLeft = 0; score = -300; clearCity(); }
            }, where);
            await page.reload();
            expect(await savedScores(page)).toEqual([{ name: 'Friend', score: 700, city: 1 }]);
            await expect(page.locator('#best')).toHaveText('700');
        });
    }

    test('a game left from the pause card is kept once, under the last name', async ({ page }) => {
        await open(page, { 'skyscraperspy-name': 'Ruth' });
        await start(page);
        await page.evaluate(() => { score = 440; pauseGame(); });
        await page.locator('#btn-home').click();
        await page.reload();
        expect(await savedScores(page)).toEqual([{ name: 'Ruth', score: 440, city: 1 }]);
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
            'skyscraperspy-best': 'lots', 'skyscraperspy-reached': '99.5',
            'skyscraperspy-scores': '[{"name":5,"score":"x"},null,{"name":"Ok","score":10,"city":2},{"name":"No","score":5,"city":77}]',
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
            const m = await page.evaluate(() => ({
                over: [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight],
                r: canvas.getBoundingClientRect().toJSON(),
                hud: [...document.querySelectorAll('.stat')].map((el) => el.getBoundingClientRect().toJSON()),
                viewH,
            }));
            for (const stat of m.hud) {
                expect(stat.left).toBeGreaterThanOrEqual(0);
                expect(stat.right).toBeLessThanOrEqual(w);
                expect(stat.bottom).toBeLessThanOrEqual(m.r.top);
            }
            expect(Math.max(...m.over)).toBeLessThanOrEqual(0);
            expect(m.r.top).toBeGreaterThanOrEqual(0);
            expect(m.r.bottom).toBeLessThanOrEqual(h);
            expect(m.r.width / m.r.height).toBeCloseTo(720 / m.viewH, 1);
            expect(m.viewH).toBeGreaterThanOrEqual(480);
            expect(m.viewH).toBeLessThanOrEqual(960);
            // It fills the window one way or the other.
            expect(Math.max(m.r.width / w, m.r.height / h)).toBeGreaterThan(0.75);
        });
    }

    test('a tall window shows more of the tower, and the camera still reaches the foot', async ({ page }) => {
        await page.setViewportSize({ width: 500, height: 640 });
        await open(page);
        await start(page);
        await page.waitForTimeout(100);
        expect(await page.evaluate(() => viewH)).toBeGreaterThan(600);
        await stand(page, 15, 400);
        await advance(page, 1);
        expect(await page.evaluate(() => camY + viewH)).toBe(960);
    });

    test('every card fits a short window or scrolls to its buttons', async ({ page }) => {
        await page.setViewportSize({ width: 640, height: 320 });
        await open(page, { 'skyscraperspy-scores': list(5, 4, 3, 2, 1), 'skyscraperspy-reached': '5' });
        for (const id of ['#btn-start', '#btn-scores', '#btn-home']) {
            if (id === '#btn-home') await page.locator('#btn-scores').click();
            await page.locator(id).scrollIntoViewIfNeeded();
            await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
        }
    });
});
