// The twelve roads, lives, marked stones, menus, the named top five, input edge
// cases and fitting the window.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const SCORES = 'marbleloop-scores';
const REACHED = 'marbleloop-reached';
const NAME = 'marbleloop-name';
const BEST = 'marbleloop-best';

const save = async (page, entries) => {
    await page.evaluate((e) => {
        for (const [k, v] of Object.entries(e)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    }, entries);
    await page.reload();
    await page.evaluate(() => { autoStep = false; });
};
const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);

/** Lets the short pause after a road ends go by; until then presses are ignored. */
const settle = (page) => page.waitForTimeout(700);

/** Ends the run in play with this score. */
const endRun = (page, points, from = 1) => page.evaluate(([p, f]) => {
    startGame(f);
    score = p;
    lives = 1;
    loseLife();
}, [points, from]);

const finishRoad = (page) => page.evaluate(() => {
    setSpawnQueue(0);
    chain.length = 0;
    step(0.016);
});

test.beforeEach(async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.errors = errors;
    await page.goto(GAME_URL);
    await page.evaluate(() => { autoStep = false; });
});

test.afterEach(async ({ page }) => { expect(page.errors).toEqual([]); });

test.describe('twelve roads', () => {
    test('there are twelve, each with its own name, verse and shape', async ({ page }) => {
        const got = await page.evaluate(() => ({
            names: new Set(ROADS.map((r) => r.name)).size,
            refs: ROADS.every((r) => /^[A-Z][a-z]+ \d+:\d+$/.test(r.ref)),
            shapes: new Set(ROADS.map((r) => JSON.stringify(r.points))).size,
        }));
        expect(got).toEqual({ names: 12, refs: true, shapes: 12 });
    });

    test('every road is on the board, clear of the player and never touches itself', async ({ page }) => {
        const bad = await page.evaluate(() => ROADS.flatMap((road, i) => {
            loadRoad(i + 1);
            const out = [];
            const at = [];
            for (let d = 0; d <= pathLength; d += 6) at.push(pointAt(d));
            for (const p of at) {
                if (p.x < 20 || p.x > BOARD_W - 20 || p.y < 20 || p.y > BOARD_H - 20) out.push(`${road.name}: off the board`);
                if (Math.hypot(p.x - launcher.x, p.y - launcher.y) < 80) out.push(`${road.name}: too near the player`);
            }
            for (let a = 0; a < at.length; a++) {
                for (let b = a + 12; b < at.length; b++) {
                    if (Math.hypot(at[a].x - at[b].x, at[a].y - at[b].y) < MARBLE_D + 14) out.push(`${road.name}: touches itself`);
                }
            }
            return [...new Set(out)];
        }));
        expect(bad).toEqual([]);
    });

    test('the stones of every road fill no more than half of it', async ({ page }) => {
        // Once, from level 11, the queue was longer than the track: it could not be won.
        const fill = await page.evaluate(() => ROADS.map((r, i) => {
            loadRoad(i + 1);
            return (r.stones * MARBLE_D) / pathLength;
        }));
        expect(Math.max(...fill)).toBeLessThan(0.55);
    });

    test('no road is easier on paper than the one before', async ({ page }) => {
        const drops = await page.evaluate(() => ROADS.slice(1).filter((r, i) =>
            r.stones < ROADS[i].stones || r.colors < ROADS[i].colors).map((r) => r.name));
        expect(drops).toEqual([]);
    });

    for (let half = 0; half < 4; half++) {
        test(`a steady player can clear roads ${half * 3 + 1} to ${half * 3 + 3}`, async ({ page }) => {
            test.setTimeout(60_000);
            const lost = await page.evaluate((h) => {
                const out = [];
                // How many alike a throw would join; between equals, nearest the gate.
                const worth = (hit, color) => {
                    const at = slotFor(hit.x, hit.y, hit.index).index;
                    let n = 1;
                    for (let i = at - 1; i >= 0 && chain[i].color === color; i--) n++;
                    for (let i = at; i < chain.length && chain[i].color === color; i++) n++;
                    return (n >= 3 ? 10 + n : n) - hit.index / 100;
                };
                for (let road = h * 3 + 1; road <= h * 3 + 3; road++) {
                    let wins = 0;
                    for (let seed = 1; seed <= 3; seed++) {
                        setSeed(seed * 97);
                        startGame(road);
                        let wait = 0;
                        for (let t = 0; t < 240 && state === 'running'; t += 0.02) {
                            step(0.02);
                            wait -= 0.02;
                            if (wait > 0 || !chain.length || projectiles.length) continue;
                            let best = { value: -1 };
                            for (let k = 0; k < 120; k++) {
                                const angle = (k / 120) * Math.PI * 2;
                                const hit = castRay(angle);
                                if (!hit) continue;
                                for (const swap of [false, true]) {
                                    const value = worth(hit, swap ? launcher.next : launcher.current);
                                    if (value > best.value) best = { value, angle, swap };
                                }
                            }
                            if (best.value < 0) continue;
                            if (best.swap) swapMarble();
                            launcher.angle = best.angle;
                            shoot();
                            wait = 0.9; // no quicker than a person
                        }
                        if (state === 'cleared' || state === 'won') wins++;
                    }
                    if (wins < 2) out.push(`${ROADS[road - 1].name}: cleared ${wins} of 3`);
                }
                return out;
            }, half);
            expect(lost).toEqual([]);
        });
    }

    test('clearing a road shows its verse and leads to the next', async ({ page }) => {
        await page.evaluate(() => startGame());
        await finishRoad(page);
        expect(await page.evaluate(() => state)).toBe('cleared');
        await expect(page.locator('#overlay-sub')).toContainText('Luke 10:30');
        await expect(page.locator('#btn-start')).toContainText('Bethlehem Road');
        await settle(page);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, level])).toEqual(['running', 2]);
    });

    test('clearing the twelfth road wins, with a bonus for each life left', async ({ page }) => {
        await page.evaluate(() => { startGame(12); score = 100; lives = 2; });
        await finishRoad(page);
        const r = await page.evaluate(() => ({ state, score, want: 100 + LEVEL_BONUS * 12 + 2 * LIFE_BONUS }));
        expect(r.state).toBe('won');
        expect(r.score).toBe(r.want);
        await expect(page.locator('#overlay-title')).toContainText(/way is prepared/i);
    });
});

test.describe('lives', () => {
    test('a run starts with three', async ({ page }) => {
        await page.evaluate(() => startGame());
        await expect(page.locator('#lives')).toHaveText('3');
    });

    test('a blocked gate costs a life and starts the road again with the score brought to it', async ({ page }) => {
        await page.evaluate(() => {
            startGame(2);
            setSpawnQueue(0);
            setChain([1, 2, 2, 2, 3, 1], 800);
            step(0.016);
            setChain([0, 1, 2], pathLength - 1);
            step(0.5);
        });
        expect(await page.evaluate(() => [state, lives])).toEqual(['lost', 2]);
        await settle(page);
        await page.keyboard.press('Space');
        const r = await page.evaluate(() => ({ state, level, score, lives, left: spawnQueue + chain.length }));
        expect(r).toEqual({ state: 'running', level: 2, score: 0, lives: 2, left: 34 });
    });

    test('the last life ends the run and keeps the points just won', async ({ page }) => {
        await endRun(page, 640);
        expect(await page.evaluate(() => [state, score, lives])).toEqual(['over', 640, 0]);
    });
});

test.describe('marked stones', () => {
    const burstMarked = (page, mark) => page.evaluate((m) => {
        startGame(3);
        setSpawnQueue(0);
        setChain([1, 0, 2, 2, 2, 1, 0], 900);
        chain[3].mark = m;
        step(0.001);
        const before = chain[0].dist;
        step(1);
        return { moved: chain[0].dist - before, len: chain.length };
    }, mark);

    test('a rest stone holds the stones still for a while', async ({ page }) => {
        const r = await burstMarked(page, 'rest');
        expect(r.len).toBe(4);
        expect(Math.abs(r.moved)).toBeLessThan(0.01);
        const later = await page.evaluate(() => { const d = chain[0].dist; step(6); return chain[0].dist - d; });
        expect(later).toBeGreaterThan(20);
    });

    test('a turn-back stone rolls them back up the road', async ({ page }) => {
        const r = await burstMarked(page, 'back');
        expect(r.moved).toBeLessThan(-60);
    });

    test('rolling back never lets stones overlap', async ({ page }) => {
        const min = await page.evaluate(() => {
            startGame(3);
            setSpawnQueue(0);
            setChain([1, 0, 2, 2, 2, 1, 0, 1, 0], 260);
            chain[3].mark = 'back';
            let least = Infinity;
            for (let i = 0; i < 200; i++) {
                step(0.016);
                for (let j = 1; j < chain.length; j++) least = Math.min(least, chain[j - 1].dist - chain[j].dist);
            }
            return least;
        });
        expect(min).toBeGreaterThan(26 - 0.01);
    });

    test('they come from the third road on, not before', async ({ page }) => {
        const n = await page.evaluate(() => [1, 2, 3, 12].map((road) => {
            let marks = 0;
            for (let seed = 1; seed < 9; seed++) {
                setSeed(seed);
                startGame(road);
                step(6);
                marks += chain.filter((m) => m.mark).length;
            }
            return marks;
        }));
        expect(n.slice(0, 2)).toEqual([0, 0]);
        expect(n[2]).toBeGreaterThan(0);
        expect(n[3]).toBeGreaterThan(0);
    });

    test('losing a life clears what a marked stone did', async ({ page }) => {
        await burstMarked(page, 'rest');
        const moved = await page.evaluate(() => {
            loseLife();
            retryRoad();
            step(0.5);
            return chain[0].dist;
        });
        expect(moved).toBeGreaterThan(20);
    });
});

test.describe('random play', () => {
    test('stones never overlap, vanish or leave the sums wrong, whatever is thrown', async ({ page }) => {
        const bad = await page.evaluate(() => {
            const out = new Set();
            for (let road = 1; road <= 12; road++) {
                setSeed(road * 31);
                startGame(road);
                for (let t = 0; t < 700 && state === 'running'; t++) {
                    if (t % 12 === 0) {
                        launcher.angle = rand() * Math.PI * 2;
                        if (rand() < 0.3) swapMarble();
                        shoot();
                    }
                    const total = spawnQueue + chain.length + projectiles.length;
                    const points = score;
                    step(0.05);
                    if (spawnQueue + chain.length + projectiles.length > total) out.add('stones from nowhere');
                    if (state === 'running' && score < points) out.add('points lost');
                    if (!chain.every((m) => Number.isFinite(m.dist) && COLORS[m.color])) out.add('a broken stone');
                    for (let i = 1; i < chain.length; i++) {
                        if (chain[i - 1].dist - chain[i].dist < MARBLE_D - 1e-6) out.add(`overlap on road ${road}`);
                    }
                }
            }
            return [...out];
        });
        expect(bad).toEqual([]);
    });
});

test.describe('the launcher', () => {
    test('a loaded colour that has left the road is changed for one still on it', async ({ page }) => {
        const loaded = await page.evaluate(() => {
            startGame();
            setSpawnQueue(0);
            launcher.current = 0;
            launcher.next = 0;
            setChain([1, 1, 1, 2, 2], 600);
            step(0.02);
            return [launcher.current, launcher.next];
        });
        expect(loaded).toEqual([2, 2]);
    });

    test('colours still to come are not changed', async ({ page }) => {
        const loaded = await page.evaluate(() => {
            startGame();
            launcher.current = 0;
            launcher.next = 0;
            setChain([1, 1, 1, 2, 2], 600);
            step(0.02);
            return [launcher.current, launcher.next];
        });
        expect(loaded).toEqual([0, 0]);
    });

    test('the sight line stops at the first stone it meets', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame();
            setSpawnQueue(0);
            setChain([0, 1, 0, 1, 0], pathLength - 200);
            const target = pointAt(chain[2].dist);
            aimAt(target.x, target.y);
            const hit = castRay(launcher.angle);
            aimAt(2 * launcher.x - target.x, 2 * launcher.y - target.y);
            return { index: hit.index, gap: Math.hypot(hit.x - target.x, hit.y - target.y), away: castRay(launcher.angle) };
        });
        expect(r.index).toBe(2);
        expect(r.gap).toBeLessThanOrEqual(26);
        expect(r.away).toBeNull();
    });

    test('letting go of a key while Shift is down still stops the launcher', async ({ page }) => {
        await page.evaluate(() => startGame());
        await page.keyboard.down('a');
        await page.keyboard.down('Shift');
        await page.keyboard.up('A');
        await page.keyboard.up('Shift');
        expect(await page.evaluate(() => aimDir)).toBe(0);
    });

    test('a key held when the window loses focus stops too, and the game pauses', async ({ page }) => {
        await page.evaluate(() => startGame());
        await page.keyboard.down('ArrowLeft');
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await page.evaluate(() => [aimDir, state])).toEqual([0, 'paused']);
    });

    test('a right-click throws nothing', async ({ page }) => {
        await page.evaluate(() => { startGame(); fireTimer = 0; });
        await page.locator('#canvas').click({ button: 'right', position: { x: 20, y: 20 } });
        expect(await page.evaluate(() => shotsFired)).toBe(0);
    });

    test('holding Space does not start the next road by itself', async ({ page }) => {
        await page.evaluate(() => startGame());
        await page.keyboard.down('Space');
        await finishRoad(page);
        await settle(page);
        await page.keyboard.down('Space'); // a repeat: it was never released
        expect(await page.evaluate(() => state)).toBe('cleared');
        await page.keyboard.up('Space');
    });

    test('a press left over from play does not skip the result', async ({ page }) => {
        await page.evaluate(() => startGame());
        await finishRoad(page);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => state)).toBe('cleared');
    });
});

test.describe('high scores', () => {
    test('a first score can be signed and is listed on the home screen', async ({ page }) => {
        await endRun(page, 730, 4);
        await expect(page.locator('#name-form')).toBeVisible();
        await settle(page);
        await page.locator('#name-input').fill('Barnabas');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
        await expect(page.locator('#scores .mine')).toContainText('Barnabas');
        expect(await stored(page, SCORES)).toEqual([{ name: 'Barnabas', score: 730, road: 4 }]);

        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveText([/1\s*Barnabas\s*730\s*4/]);
        await page.locator('#btn-home').click();
        await expect(page.locator('#btn-scores')).toBeVisible();
    });

    test('only the best five are kept, and a sixth is not asked for a name', async ({ page }) => {
        await save(page, { [SCORES]: [500, 400, 300, 200, 100].map((score, i) => ({ name: `P${i}`, score, road: 1 })) });
        await endRun(page, 90);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        await endRun(page, 350);
        await settle(page);
        await page.locator('#name-input').fill('Silas');
        await page.locator('#name-form button').click();
        expect((await stored(page, SCORES)).map((s) => s.score)).toEqual([500, 400, 350, 300, 200]);
    });

    test('a score of nothing is not a high score', async ({ page }) => {
        await endRun(page, 0);
        await expect(page.locator('#name-form')).toBeHidden();
    });

    test('the last name used is offered again, and an empty one becomes Traveller', async ({ page }) => {
        await endRun(page, 100);
        await settle(page);
        await page.locator('#name-input').fill('   ');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toContainText('Traveller');
        await endRun(page, 200);
        await settle(page);
        await page.locator('#name-input').fill('Lydia');
        await page.keyboard.press('Enter');
        await endRun(page, 300);
        await expect(page.locator('#name-input')).toHaveValue('Lydia');
    });

    test('a name is text, never markup, and at most twelve letters', async ({ page }) => {
        await save(page, { [SCORES]: [{ name: '<img src=x onerror=boom()>', score: 9, road: 1 }] });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores img')).toHaveCount(0);
        await expect(page.locator('#scores td').nth(1)).toHaveText('<img src=x o');
    });

    test('damaged saves are ignored', async ({ page }) => {
        await save(page, {
            [SCORES]: [null, 4, { name: 'A' }, { name: 'B', score: -1, road: 1 }, { name: 'C', score: 5, road: 99 }, { name: 'Good', score: 7, road: 2 }],
            [REACHED]: 'lots', [BEST]: 'NaN',
        });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
        await expect(page.locator('#best')).toHaveText('7');
        await save(page, { [SCORES]: '{not json' });
        await expect(page.locator('#btn-start')).toBeVisible();
    });

    test('a score left unsigned or a run given up is kept under the last name', async ({ page }) => {
        await save(page, { [NAME]: 'Timothy' });
        await endRun(page, 150);
        await settle(page);
        await page.locator('#btn-home').click();
        await page.evaluate(() => { startGame(); score = 250; togglePause(); });
        await page.locator('#btn-home').click();
        expect((await stored(page, SCORES)).map((s) => [s.name, s.score])).toEqual([['Timothy', 250], ['Timothy', 150]]);
    });

    test('going straight on to play again keeps an unsigned score', async ({ page }) => {
        await endRun(page, 420);
        await settle(page);
        await page.locator('#btn-start').click();
        expect(await stored(page, SCORES)).toEqual([{ name: 'Traveller', score: 420, road: 1 }]);
    });

    test('a run given up on a lost road is kept too, once', async ({ page }) => {
        await page.evaluate(() => { startGame(); score = 80; roadScore = 80; loseLife(); });
        await settle(page);
        await page.locator('#btn-home').click();
        expect((await stored(page, SCORES)).map((s) => s.score)).toEqual([80]);
    });

    test('keys for play do nothing while a name is typed', async ({ page }) => {
        await endRun(page, 100);
        await settle(page);
        await page.locator('#name-input').fill('');
        await page.keyboard.type('sad pasha');
        await expect(page.locator('#name-input')).toHaveValue('sad pasha');
        expect(await page.evaluate(() => state)).toBe('over');
    });

    test('the game plays, and remembers for the visit, with storage blocked', async ({ browser }) => {
        const page = await browser.newPage();
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await page.goto(GAME_URL);
        await endRun(page, 60);
        await settle(page);
        await page.locator('#name-input').fill('Phoebe');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores')).toContainText('Phoebe');
        expect(errors).toEqual([]);
        await page.close();
    });
});

test.describe('the menu', () => {
    test('a road once reached can be chosen', async ({ page }) => {
        await expect(page.locator('#picker')).toBeHidden();
        await page.evaluate(() => startGame());
        await finishRoad(page);
        await page.reload();
        await expect(page.locator('#pick-name')).toContainText('Bethlehem Road');
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-name')).toContainText('Jericho Road');
        await page.locator('#btn-prev').click({ force: true }); // dimmed: already at the first
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, level])).toEqual(['running', 1]);
    });

    test('after a run ends, play starts again on the same road', async ({ page }) => {
        await endRun(page, 10, 5);
        await settle(page);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, level, score, lives])).toEqual(['running', 5, 0, 3]);
    });

    test('leaving a cleared road for the menu offers the next one', async ({ page }) => {
        await page.evaluate(() => startGame(3));
        await finishRoad(page);
        await settle(page);
        await page.locator('#btn-home').click();
        await expect(page.locator('#pick-name')).toContainText('Ancient Paths');
    });
});

test.describe('any window', () => {
    for (const [width, height] of [[1920, 1080], [1280, 720], [1024, 600], [800, 1100], [500, 700]]) {
        test(`everything is in view at ${width} x ${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await page.evaluate(() => startGame());
            await expect.poll(() => page.evaluate(() => [
                document.documentElement.scrollHeight <= innerHeight, document.documentElement.scrollWidth <= innerWidth,
            ])).toEqual([true, true]);
            const box = await page.locator('#canvas').boundingBox();
            expect(Math.max(box.width / width, box.height / height)).toBeGreaterThan(0.68);
            // A click is thrown at the place clicked, whichever way the board is turned.
            const off = await page.evaluate(() => {
                const s = screenPoint(100, 400);
                const b = boardPoint(s.x, s.y);
                return Math.hypot(b.x - 100, b.y - 400);
            });
            expect(off).toBeLessThan(0.5);
        });
    }

    test('the canvas is as sharp as the screen', async ({ browser }) => {
        const page = await browser.newPage({ deviceScaleFactor: 2 });
        await page.goto(GAME_URL);
        await expect.poll(() => page.evaluate(() => Math.round(canvas.width / canvas.getBoundingClientRect().width))).toBe(2);
        await page.close();
    });

    test('every road, turned or not, is drawn without error', async ({ page }) => {
        for (const size of [{ width: 1280, height: 720 }, { width: 500, height: 800 }]) {
            await page.setViewportSize(size);
            await page.evaluate(() => {
                for (let i = 1; i <= ROADS.length; i++) { startGame(i); step(4); draw(); }
            });
        }
    });
});
