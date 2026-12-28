// The twelve gates, the live state of the wall, ending a phase early, and the
// named top five.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const SCORES = 'nehemiahswall-scores';
const REACHED = 'nehemiahswall-reached';

const quiet = (page, gate = 0) => page.evaluate((g) => {
    autoStep = false;
    shipSpawnEnabled = false;
    startGame(g);
}, gate);

const save = async (page, entries) => {
    await page.evaluate((e) => {
        for (const [k, v] of Object.entries(e)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    }, entries);
    await page.reload();
};

/** Lets the short pause after a run ends go by; until then presses are ignored. */
const settle = (page) => page.waitForTimeout(700);

test.beforeEach(async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.errors = errors;
    await page.goto(GAME_URL);
});

test.afterEach(async ({ page }) => { expect(page.errors).toEqual([]); });

test.describe('twelve gates', () => {
    test('there are twelve, each with its own name, verse and map', async ({ page }) => {
        const got = await page.evaluate(() => ({
            names: new Set(GATES.map((g) => g.name)).size,
            refs: GATES.every((g) => /^Nehemiah (3|12):\d+$/.test(g.ref)),
            maps: new Set(GATES.map((g, i) => { loadGate(i); return JSON.stringify([terrain, structures]); })).size,
        }));
        expect(got).toEqual({ names: 12, refs: true, maps: 12 });
    });

    test('every map is sound: towers and wall on open ground, one tower held, room to build', async ({ page }) => {
        const bad = await page.evaluate(() => GATES.flatMap((g, i) => {
            loadGate(i);
            const out = [];
            const n = g.towers.length;
            let stone = 0;
            let ring = 0;
            for (let r = 0; r < ROWS; r++) {
                for (let c = 0; c < COLS; c++) {
                    if (structures[r][c] !== EMPTY && terrain[r][c] !== LAND) out.push(`${g.name}: ${c},${r} built off the land`);
                    if (structures[r][c] === CASTLE) stone++;
                    if (structures[r][c] === WALL) ring++;
                }
            }
            if (stone !== n * 9) out.push(`${g.name}: towers overlap`);
            if (ring !== 2 * (RING.right - RING.left + RING.bottom - RING.top)) out.push(`${g.name}: a tower stands in the wall`);
            if (heldCastles() !== 1) out.push(`${g.name}: holds ${heldCastles()}`);
            if (countTerritory() < 24) out.push(`${g.name}: only ${countTerritory()} cells to build on`);
            // Every other tower can be walled in too.
            for (const k of castles) {
                for (let r = k.row - 1; r <= k.row + 3; r++) {
                    for (let c = k.col - 1; c <= k.col + 3; c++) {
                        if (!inBounds(c, r) || terrain[r][c] !== LAND) out.push(`${g.name}: no room round a tower at ${c},${r}`);
                    }
                }
            }
            return out;
        }));
        expect(bad).toEqual([]);
    });

    test('a steady player can finish every gate', async ({ page }) => {
        const lost = await page.evaluate(() => {
            autoStep = false;
            const out = [];
            const DT = 1 / 30;
            GATES.forEach((g, i) => {
                startGame(i);
                const ring = [];
                structures.forEach((row, r) => row.forEach((s, c) => { if (s === WALL) ring.push([c, r]); }));
                let wait = 0;
                for (let t = 0; t < 400 && state === 'running'; t += DT) {
                    wait -= DT;
                    if (phase === 'place') {
                        for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) placeCannon(c, r);
                        ready();
                    } else if (phase === 'battle' && wait <= 0) {
                        const near = ships.slice().sort((a, b) => b.x - a.x)[0];
                        if (near) fireAt(near.x + SHIP_W / 2 + 12, cellCenter(near.row));
                        wait = 0.4; // no quicker than a person
                    } else if (phase === 'repair' && wait <= 0) {
                        const gaps = new Set(ring.filter(([c, r]) => structures[r][c] !== WALL).map(String));
                        if (!gaps.size) { ready(); continue; }
                        let best = null;
                        for (let turn = 0; turn < 4; turn++) {
                            for (let r = 0; r < ROWS; r++) {
                                for (let c = 0; c < COLS; c++) {
                                    if (!canPlacePiece(c, r)) continue;
                                    const fills = currentPiece.cells.filter(([dc, dr]) => gaps.has(String([c + dc, r + dr]))).length;
                                    const value = fills * 100 + c / 100;
                                    if (!best || value > best.value) best = { c, r, turn, value };
                                }
                            }
                            rotatePiece();
                        }
                        if (best) {
                            for (let n = 0; n < best.turn; n++) rotatePiece();
                            placePiece(best.c, best.r);
                        }
                        wait = 1.6;
                    }
                    step(DT);
                }
                if (state !== 'gate' && state !== 'won') out.push(`${g.name}: ${state}, watch ${round}`);
            });
            return out;
        });
        expect(lost).toEqual([]);
    });

    test('holding for two watches finishes a gate, pays a bonus and opens the next', async ({ page }) => {
        await quiet(page);
        await page.evaluate(() => { for (let i = 0; i < 6; i++) endPhase(); });
        expect(await page.evaluate(() => [state, score])).toEqual(['gate', 2 * 150 + 500]);
        await expect(page.locator('#overlay-title')).toContainText('Sheep Gate');
        await settle(page);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, phase, gateIndex(round), cannons.length, score])).toEqual(['running', 'place', 1, 0, 800]);
        await expect(page.locator('#gate')).toHaveText('2/12');
        await expect(page.locator('#round')).toHaveText('1/2');
    });

    test('the twelfth gate finishes the wall', async ({ page }) => {
        await quiet(page, 11);
        await page.evaluate(() => { for (let i = 0; i < 6; i++) endPhase(); });
        expect(await page.evaluate(() => state)).toBe('won');
        await expect(page.locator('#overlay')).toContainText('Nehemiah 6:15');
        await settle(page);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, round, score])).toEqual(['running', 1, 0]);
    });

    test('later gates bring scouts and heavy wagons, worth more', async ({ page }) => {
        const got = await page.evaluate(() => {
            const kinds = (r) => { round = r; const s = new Set(); for (let i = 0; i < 200; i++) s.add(pickKind()); return [...s].sort(); };
            return { first: kinds(1), last: kinds(24), pay: ['cart', 'scout', 'heavy'].map((k) => RAIDERS[k].points) };
        });
        expect(got).toEqual({ first: ['cart'], last: ['cart', 'heavy', 'scout'], pay: [200, 250, 400] });
    });

    test('the menu starts at any gate reached, and no further', async ({ page }) => {
        await expect(page.locator('#picker')).toBeHidden();
        await save(page, { [REACHED]: '3' });
        await expect(page.locator('#pick-name')).toContainText('Old Gate');
        await expect(page.locator('#btn-next')).toBeDisabled();
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-name')).toContainText('Fish Gate');
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [round, score, state])).toEqual([3, 0, 'running']);
    });

    test('a damaged save is put right', async ({ page }) => {
        await save(page, { [REACHED]: '99', [SCORES]: '[{"name":5},null,{"name":"Ezer","score":300,"gate":2}]', 'rampart-best': 'x' });
        await expect(page.locator('#pick-name')).toContainText('12');
        await expect(page.locator('#best')).toHaveText('300');
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
    });
});

test.describe('the wall as it stands', () => {
    test('a breach shows at once, and so does closing it', async ({ page }) => {
        await quiet(page);
        const got = await page.evaluate(() => {
            const seen = [heldCastles()];
            endPhase();
            explode(cellCenter(RING.left), cellCenter(RING.top + 3), 'ship');
            seen.push(heldCastles());
            endPhase();
            for (let r = RING.top + 2; r <= RING.top + 4; r++) {
                currentPiece = makePiece('dot');
                placePiece(RING.left, r);
            }
            seen.push(heldCastles());
            return seen;
        });
        expect(got).toEqual([1, 0, 1]);
        await expect(page.locator('#towers')).toHaveText('1/3');
    });
});

test.describe('ending a phase early', () => {
    test('N or the Ready button begins the battle', async ({ page }) => {
        await quiet(page);
        await page.keyboard.press('n');
        expect(await page.evaluate(() => phase)).toBe('battle');
        await quiet(page);
        await page.locator('#btn-ready').click();
        expect(await page.evaluate(() => phase)).toBe('battle');
        await expect(page.locator('#btn-ready')).toBeHidden();
    });

    test('Ready cannot give the city away while every tower is open', async ({ page }) => {
        await quiet(page);
        await page.evaluate(() => {
            endPhase();
            explode(cellCenter(RING.left), cellCenter(RING.top + 3), 'ship');
            endPhase();
        });
        await page.keyboard.press('n');
        expect(await page.evaluate(() => [state, phase])).toEqual(['running', 'repair']);
        await expect(page.locator('#btn-ready')).toBeDisabled();
    });

    test('Ready does not cut a battle short', async ({ page }) => {
        await quiet(page);
        await page.evaluate(() => { endPhase(); ready(); });
        expect(await page.evaluate(() => phase)).toBe('battle');
    });

    test('the battle ends when the last raider has been driven off', async ({ page }) => {
        await quiet(page);
        const got = await page.evaluate(() => {
            endPhase();
            shipSpawnEnabled = true;
            shipsSpawned = shipsForRound(round) - 1;
            shipTimer = 0;
            step(0.01);
            const before = [ships.length, phase];
            explode(ships[0].x + SHIP_W / 2, cellCenter(ships[0].row), 'player');
            step(0.01);
            return [...before, phase];
        });
        expect(got).toEqual([1, 'battle', 'repair']);
    });
});

test.describe('pause', () => {
    test('a paused game cannot be turned, built on or hurried', async ({ page }) => {
        await quiet(page);
        await page.evaluate(() => { endPhase(); endPhase(); currentPiece = makePiece('L'); togglePause(); });
        const cells = () => page.evaluate(() => JSON.stringify([currentPiece.cells, phase, cursor]));
        const before = await cells();
        for (const k of ['r', 'n', 'ArrowLeft']) await page.keyboard.press(k);
        expect(await cells()).toBe(before);
    });

    test('leaving the page pauses a running game', async ({ page }) => {
        await quiet(page);
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await page.evaluate(() => state)).toBe('paused');
    });

    test('a paused game can be left for the menu', async ({ page }) => {
        await quiet(page);
        await page.keyboard.press('p');
        await page.locator('#btn-home').click();
        expect(await page.evaluate(() => state)).toBe('idle');
        await expect(page.locator('#overlay-title')).toContainText("Nehemiah's Wall");
    });
});

test.describe('high scores', () => {
    const list = (...scores) => scores.map((score, i) => ({ name: `Builder ${i + 1}`, score, gate: 1 }));
    const finish = async (page, points) => {
        await quiet(page);
        await page.evaluate((p) => { score = p; gameOver(); }, points);
        await settle(page);
    };

    test('a top five score is signed, listed, and there after a reload', async ({ page }) => {
        await finish(page, 700);
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Shallum');
        await page.keyboard.press('Enter');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores tbody tr').first()).toContainText('Shallum');
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveText([/1\s*Shallum\s*700/]);
    });

    test('only five are kept, best first', async ({ page }) => {
        await save(page, { [SCORES]: list(900, 800, 700, 600, 500) });
        await finish(page, 750);
        await page.locator('#name-input').fill('Rephaiah');
        await page.locator('#name-form button').click();
        const got = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).map((s) => [s.name, s.score]), SCORES);
        expect(got).toEqual([['Builder 1', 900], ['Builder 2', 800], ['Rephaiah', 750], ['Builder 3', 700], ['Builder 4', 600]]);
    });

    test('a score outside the five, or of nothing, asks for no name', async ({ page }) => {
        await save(page, { [SCORES]: list(900, 800, 700, 600, 500) });
        await finish(page, 500);
        await expect(page.locator('#name-form')).toBeHidden();
        await page.evaluate(() => localStorage.clear());
        await finish(page, 0);
        await expect(page.locator('#name-form')).toBeHidden();
    });

    test('a score left unsigned is still kept, under the last name used', async ({ page }) => {
        await finish(page, 640);
        await page.locator('#btn-start').click();
        const got = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), SCORES);
        expect(got).toEqual([{ name: 'Builder', score: 640, gate: 1 }]);
    });

    test('a run left from the pause menu keeps its score, once', async ({ page }) => {
        await quiet(page);
        await page.evaluate(() => { score = 640; togglePause(); });
        await page.locator('#btn-home').click();
        await page.locator('#btn-scores').click();
        await page.locator('#btn-home').click();
        await page.locator('#btn-start').click();
        const got = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), SCORES);
        expect(got).toEqual([{ name: 'Builder', score: 640, gate: 1 }]);
    });

    test('a name is shown as text, never as markup', async ({ page }) => {
        await finish(page, 640);
        await page.locator('#name-input').fill('<b>x</b>');
        await page.locator('#name-form button').click();
        await expect(page.locator('#scores tbody')).toContainText('<b>x</b>');
        expect(await page.locator('#scores b').count()).toBe(0);
    });

    test('letters typed in the name do not play the game', async ({ page }) => {
        await finish(page, 640);
        await page.keyboard.type('R N P');
        await expect(page.locator('#name-input')).toHaveValue('R N P');
        expect(await page.evaluate(() => state)).toBe('over');
    });

    test('a press still in flight when the city falls does not skip the result', async ({ page }) => {
        await quiet(page);
        await page.evaluate(() => { score = 0; gameOver(); });
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => state)).toBe('over');
        await settle(page);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => state)).toBe('running');
    });

    test('the best score is saved as it is made, not only at the end', async ({ page }) => {
        await quiet(page);
        await page.evaluate(() => { for (let i = 0; i < 3; i++) endPhase(); });
        await page.reload();
        await expect(page.locator('#best')).toHaveText('150');
    });

    test('the game plays on when the browser refuses to store anything', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await page.reload();
        await finish(page, 400);
        await page.locator('#name-input').fill('Meshullam');
        await page.locator('#name-form button').click();
        await expect(page.locator('#scores')).toContainText('Meshullam');
    });
});

test.describe('small slips', () => {
    test('a key still held when the city falls is not typed as a name', async ({ page }) => {
        await quiet(page);
        await page.keyboard.down('d');
        await page.evaluate(() => { score = 700; gameOver(); });
        await page.keyboard.down('d');
        await settle(page);
        await page.keyboard.down('d'); // still held: a repeat
        await page.keyboard.up('d');
        await expect(page.locator('#name-input')).toHaveValue('');
        await page.keyboard.type('Dan');
        await expect(page.locator('#name-input')).toHaveValue('Dan');
    });

    test('stepping to the first gate with Space does not start the game', async ({ page }) => {
        await save(page, { [REACHED]: '3' });
        await page.locator('#btn-prev').focus();
        for (let i = 0; i < 3; i++) {
            await page.keyboard.press('Space');
            await page.waitForTimeout(100);
        }
        await expect(page.locator('#pick-name')).toContainText('Sheep Gate');
        expect(await page.evaluate(() => state)).toBe('idle');
    });

    test('pressing Ready twice does not skip setting catapults', async ({ page }) => {
        await quiet(page);
        await page.evaluate(() => { endPhase(); endPhase(); ready(); ready(); });
        expect(await page.evaluate(() => [phase, round])).toEqual(['place', 2]);
        await page.evaluate(() => { for (let i = 0; i < 30; i++) step(1 / 60); ready(); });
        expect(await page.evaluate(() => phase)).toBe('battle');
    });

    test('the menu offers the gate just opened', async ({ page }) => {
        await quiet(page);
        await page.evaluate(() => { for (let i = 0; i < 6; i++) endPhase(); });
        await settle(page);
        await page.locator('#btn-home').click();
        await expect(page.locator('#pick-name')).toContainText('Fish Gate');
    });

    test('Ctrl-click, a right-click on a Mac, does not build', async ({ page }) => {
        await quiet(page);
        const box = await page.locator('#canvas').boundingBox();
        await page.keyboard.down('Control');
        await page.mouse.click(box.x + (11.5 / 28) * box.width, box.y + (7.5 / 22) * box.height);
        await page.keyboard.up('Control');
        expect(await page.evaluate(() => cannons.length)).toBe(0);
    });

    test('the sights show when nothing can reach', async ({ page }) => {
        await quiet(page);
        const got = await page.evaluate(() => {
            placeCannon(RING.left + 1, RING.top + 1);
            endPhase();
            return [canReach(60, 120), canReach(CANVAS_W - 1, CANVAS_H - 1)];
        });
        expect(got).toEqual([true, false]);
    });

    test('screen readers hear about a pause and the end', async ({ page }) => {
        await quiet(page);
        await page.keyboard.press('p');
        await expect(page.locator('#live')).toContainText('Paused');
        await page.keyboard.press('p');
        await page.evaluate(() => gameOver());
        await expect(page.locator('#live')).toContainText('The city has fallen');
    });
});

test.describe('fitting the window', () => {
    for (const [w, h] of [[1280, 720], [1024, 600], [768, 1024], [1920, 1080]]) {
        test(`no scrolling at ${w} by ${h}`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            await quiet(page);
            await expect.poll(() => page.evaluate(() => [
                document.documentElement.scrollWidth <= innerWidth,
                document.documentElement.scrollHeight <= innerHeight,
            ])).toEqual([true, true]);
            const box = await page.locator('#canvas').boundingBox();
            expect(box.width).toBeGreaterThan(Math.min(w * 0.9, h * 0.8, 480));
        });
    }
});
