// The nine gardens, the board feedback, the extra controls and the layout.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

const EMPTY = '........';
// Swapping (7,0) with (7,1) lines up three 1s in column 0.
const ONE_MATCH = [EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, '1.......', '1.......', '21......'];

/** Starts garden `i` with an exact board, no random fruit and the goals given. */
async function garden(page, i, rows, opts = {}) {
    await page.evaluate(({ i, rows, opts }) => {
        startGarden(i);
        autoRefill = false;
        if (opts.need) need = opts.need;
        if (opts.weeds) weeds = opts.weeds.map((s) => [...s].map((ch) => (ch === '.' ? 0 : +ch)));
        else weeds = weeds.map((row) => row.map(() => 0));
        if (opts.moves) movesLeft = opts.moves;
        loadBoard(rows);
    }, { i, rows, opts });
}

const swap = (page, a, b) => page.evaluate(([a, b]) => {
    const ok = trySwap({ r: a[0], c: a[1] }, { r: b[0], c: b[1] });
    return { ok, state, score, movesLeft, need: [...need], weeds: weeds.flat().reduce((x, y) => x + y, 0) };
}, [a, b]);

const settled = (page) => expect.poll(() => page.evaluate(() => isAnimating())).toBe(false);

/** Page position of the middle of a board cell. */
async function cellAt(page, r, c) {
    const box = await page.locator('#canvas').boundingBox();
    return [box.x + ((c + 0.5) * box.width) / 8, box.y + ((r + 0.5) * box.height) / 8];
}

test.describe('Fruit of the Spirit: gardens and polish', () => {
    let errors;
    test.beforeEach(async ({ page }) => {
        errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.goto(GAME_URL);
    });
    test.afterEach(() => { expect(errors).toEqual([]); });

    test.describe('the nine gardens', () => {
        test('are named for the nine fruits of Galatians 5:22-23, in order', async ({ page }) => {
            expect(await page.evaluate(() => GARDENS.map((g) => g.name))).toEqual([
                'Love', 'Joy', 'Peace', 'Forbearance', 'Kindness',
                'Goodness', 'Faithfulness', 'Gentleness', 'Self-Control',
            ]);
        });

        test('each has moves, goals, a verse and well-formed weeds', async ({ page }) => {
            for (const g of await page.evaluate(() => GARDENS)) {
                expect(g.moves).toBeGreaterThan(9);
                expect(g.verse.length).toBeGreaterThan(10);
                expect(g.ref).toMatch(/\d+:\d+/);
                expect(g.kinds).toBeGreaterThanOrEqual(5);
                expect(g.kinds).toBeLessThanOrEqual(6);
                const kinds = Object.keys(g.gather).map(Number);
                expect(kinds.length + (g.weeds ? 1 : 0)).toBeGreaterThan(0);
                for (const k of kinds) expect(k).toBeLessThan(g.kinds);
                if (g.weeds) {
                    expect(g.weeds).toHaveLength(8);
                    for (const row of g.weeds) expect(row).toMatch(/^[.12]{8}$/);
                }
            }
        });

        test('Start opens the first garden and shows its name and goals', async ({ page }) => {
            await page.locator('#btn-start').click();
            await expect(page.locator('#place')).toContainText('Love');
            const g = await page.evaluate(() => GARDENS[0]);
            await expect(page.locator('#moves')).toHaveText(String(g.moves));
            await expect(page.locator('#goals .goal')).toHaveCount(Object.keys(g.gather).length + (g.weeds ? 1 : 0));
        });

        test('a garden only grows its own kinds of fruit', async ({ page }) => {
            const max = await page.evaluate(() => { startGarden(0); return Math.max(...board.flat()); });
            expect(max).toBeLessThan(await page.evaluate(() => GARDENS[0].kinds));
        });

        test('gathering fruit counts towards the goal and never below zero', async ({ page }) => {
            await garden(page, 0, ONE_MATCH, { need: [0, 2, 9, 0, 0, 0] });
            const r = await swap(page, [7, 0], [7, 1]);
            expect(r.ok).toBe(true);
            expect(r.need).toEqual([0, 0, 9, 0, 0, 0]);
            expect(r.state).toBe('running');
        });

        test('meeting every goal clears the garden, even on the last move', async ({ page }) => {
            await garden(page, 0, ONE_MATCH, { need: [0, 3, 0, 0, 0, 0], moves: 1 });
            const r = await swap(page, [7, 0], [7, 1]);
            expect(r.state).toBe('won');
            expect(r.score).toBe(30);
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText('Love');
            await expect(page.locator('#btn-start')).toContainText('Joy');
        });

        test('spare moves pay a bonus', async ({ page }) => {
            await garden(page, 0, ONE_MATCH, { need: [0, 3, 0, 0, 0, 0], moves: 5 });
            expect((await swap(page, [7, 0], [7, 1])).score).toBe(30 + 4 * 50);
        });

        test('running out of moves offers the same garden again', async ({ page }) => {
            await garden(page, 2, ONE_MATCH, { need: [0, 9, 0, 0, 0, 0], moves: 1 });
            expect((await swap(page, [7, 0], [7, 1])).state).toBe('lost');
            await expect(page.locator('#btn-start')).toHaveText('Try Again');
            await page.locator('#btn-start').click();
            const s = await page.evaluate(() => ({ state, garden, score, m: movesLeft, want: GARDENS[2].moves }));
            expect(s).toMatchObject({ state: 'running', garden: 2, score: 0 });
            expect(s.m).toBe(s.want);
        });

        test('the button after a win opens the next garden', async ({ page }) => {
            await garden(page, 0, ONE_MATCH, { need: [0, 3, 0, 0, 0, 0] });
            await swap(page, [7, 0], [7, 1]);
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => [state, garden])).toEqual(['running', 1]);
        });

        test('the ninth garden finishes the vine', async ({ page }) => {
            await garden(page, 8, ONE_MATCH, { need: [0, 3, 0, 0, 0, 0] });
            expect((await swap(page, [7, 0], [7, 1])).state).toBe('complete');
            await expect(page.locator('#overlay-title')).toContainText('All nine');
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => state)).toBe('idle');
        });

        test('gathering over weeds pulls one layer of them', async ({ page }) => {
            const weeds = [EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, '2.......', '1.......', '1......1'];
            await garden(page, 3, ONE_MATCH, { need: [0, 0, 0, 0, 0, 0], weeds });
            const r = await swap(page, [7, 0], [7, 1]);
            expect(r.weeds).toBe(2);
            expect(r.state).toBe('running');
        });

        test('a garden with weeds is won only when they are all pulled', async ({ page }) => {
            const weeds = [EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, '1.......', '1.......', '1.......'];
            await garden(page, 3, ONE_MATCH, { need: [0, 0, 0, 0, 0, 0], weeds });
            expect((await swap(page, [7, 0], [7, 1])).state).toBe('won');
        });

        test('four in a row gives a spare move', async ({ page }) => {
            const rows = [EMPTY, EMPTY, EMPTY, EMPTY, '1.......', '1.......', '21......', '1.......'];
            await garden(page, 0, rows, { need: [0, 9, 0, 0, 0, 0], moves: 5 });
            expect((await swap(page, [6, 0], [6, 1])).movesLeft).toBe(5);
        });

        test('Harvest Chase gives no spare moves, so old best scores stay fair', async ({ page }) => {
            await page.locator('#btn-chase').click();
            const left = await page.evaluate(() => {
                autoRefill = false;
                loadBoard(['........', '........', '........', '........', '1.......', '1.......', '21......', '1.......']);
                trySwap({ r: 6, c: 0 }, { r: 6, c: 1 });
                return [mode, movesLeft];
            });
            expect(left).toEqual(['chase', 19]);
        });
    });

    test.describe('progress', () => {
        test('only the first garden is open to a new player', async ({ page }) => {
            await expect(page.locator('#picker button')).toHaveCount(9);
            await expect(page.locator('#picker button:enabled')).toHaveCount(1);
        });

        test('clearing a garden opens the next one, and it is remembered', async ({ page }) => {
            await garden(page, 0, ONE_MATCH, { need: [0, 3, 0, 0, 0, 0], moves: 1 });
            await swap(page, [7, 0], [7, 1]);
            await page.reload();
            await expect(page.locator('#picker button:enabled')).toHaveCount(2);
            await expect(page.locator('#btn-start')).toContainText('Joy');
            await page.locator('#picker button').first().click();
            expect(await page.evaluate(() => garden)).toBe(0);
            await expect(page.locator('#best')).toHaveText('30');
        });

        test('replaying an early garden does not lock later ones', async ({ page }) => {
            await page.evaluate(() => localStorage.setItem('fruit-gardens', JSON.stringify({ open: 5, best: [] })));
            await page.reload();
            await garden(page, 0, ONE_MATCH, { need: [0, 3, 0, 0, 0, 0] });
            await swap(page, [7, 0], [7, 1]);
            await page.reload();
            await expect(page.locator('#picker button:enabled')).toHaveCount(6);
        });

        for (const bad of ['not json', 'null', '{"open":99,"best":"x"}', '{"open":-3}', '[]']) {
            test(`damaged progress is ignored: ${bad}`, async ({ page }) => {
                await page.evaluate((v) => localStorage.setItem('fruit-gardens', v), bad);
                await page.reload();
                await page.locator('#btn-start').click();
                expect(await page.evaluate(() => state)).toBe('running');
            });
        }

        test('a damaged best score reads as 0 and can be beaten', async ({ page }) => {
            await page.evaluate(() => localStorage.setItem('match3-best', 'oops'));
            await page.reload();
            const stored = await page.evaluate((rows) => {
                startGame();
                autoRefill = false;
                loadBoard(rows);
                movesLeft = 1;
                trySwap({ r: 7, c: 0 }, { r: 7, c: 1 });
                return localStorage.getItem('match3-best');
            }, ONE_MATCH);
            expect(stored).toBe('30');
        });

        test('the game works when storage is blocked', async ({ page }) => {
            await page.addInitScript(() => {
                Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
            });
            await page.reload();
            await garden(page, 0, ONE_MATCH, { need: [0, 3, 0, 0, 0, 0] });
            expect((await swap(page, [7, 0], [7, 1])).state).toBe('won');
        });
    });

    test.describe('controls', () => {
        test('dragging a fruit onto its neighbour swaps them', async ({ page }) => {
            await garden(page, 0, ONE_MATCH, { need: [0, 9, 0, 0, 0, 0] });
            await page.mouse.move(...await cellAt(page, 7, 1));
            await page.mouse.down();
            await page.mouse.move(...await cellAt(page, 7, 0), { steps: 4 });
            await page.mouse.up();
            expect(await page.evaluate(() => score)).toBe(30);
            expect(await page.evaluate(() => selected)).toBe(null);
        });

        test('clicking two neighbours with the mouse swaps them', async ({ page }) => {
            await garden(page, 0, ONE_MATCH, { need: [0, 9, 0, 0, 0, 0] });
            await page.mouse.click(...await cellAt(page, 7, 0));
            await page.mouse.click(...await cellAt(page, 7, 1));
            expect(await page.evaluate(() => score)).toBe(30);
        });

        test('the right mouse button does not pick up fruit', async ({ page }) => {
            await garden(page, 0, ONE_MATCH);
            await page.mouse.click(...await cellAt(page, 7, 0), { button: 'right' });
            expect(await page.evaluate(() => selected)).toBe(null);
        });

        test('the board can be played from the keyboard', async ({ page }) => {
            await garden(page, 0, ONE_MATCH, { need: [0, 9, 0, 0, 0, 0] });
            await page.evaluate(() => { cursor = { r: 6, c: 0 }; });
            await page.keyboard.press('ArrowDown');
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => selected)).toEqual({ r: 7, c: 0 });
            await page.keyboard.press('ArrowRight');
            expect(await page.evaluate(() => score)).toBe(30);
        });

        test('the cursor stops at the edge of the board', async ({ page }) => {
            await page.evaluate(() => { startGarden(0); cursor = { r: 0, c: 0 }; });
            await page.keyboard.press('ArrowUp');
            await page.keyboard.press('ArrowLeft');
            expect(await page.evaluate(() => cursor)).toEqual({ r: 0, c: 0 });
        });

        test('holding Space does not skip a result card', async ({ page }) => {
            await garden(page, 0, ONE_MATCH, { need: [0, 3, 0, 0, 0, 0] });
            await page.keyboard.down('Space');
            await swap(page, [7, 0], [7, 1]);
            await settled(page);
            for (let i = 0; i < 5; i++) await page.keyboard.down('Space');
            expect(await page.evaluate(() => state)).toBe('won');
        });

        test('Hint points at a swap that works, and costs nothing', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.locator('#btn-hint').click();
            const r = await page.evaluate(() => {
                const h = hint; const before = movesLeft;
                return { before, start: GARDENS[0].moves, ok: trySwap(h[0], h[1]) };
            });
            expect(r.before).toBe(r.start);
            expect(r.ok).toBe(true);
        });

        test('Gardens pauses and the round can be resumed', async ({ page }) => {
            await page.locator('#btn-start').click();
            const before = await page.evaluate(() => JSON.stringify(board));
            await page.locator('#btn-menu').click();
            expect(await page.evaluate(() => state)).toBe('paused');
            await expect(page.locator('#btn-start')).toHaveText('Resume');
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => [state, JSON.stringify(board)])).toEqual(['running', before]);
        });
    });

    test.describe('feedback', () => {
        test('a swap that lines nothing up says so', async ({ page }) => {
            await garden(page, 0, [...Array(7).fill(EMPTY), '21......']);
            await swap(page, [7, 0], [7, 1]);
            await expect(page.locator('#message')).toContainText('No line');
        });

        test('swaps are animated, and taps wait for the fruit to land', async ({ page }) => {
            await garden(page, 0, ONE_MATCH, { need: [0, 9, 0, 0, 0, 0] });
            const r = await page.evaluate(() => {
                trySwap({ r: 7, c: 0 }, { r: 7, c: 1 });
                clickCell(0, 0);
                return [isAnimating(), selected];
            });
            expect(r).toEqual([true, null]);
            await settled(page);
        });

        test('the board is still when the player prefers reduced motion', async ({ page }) => {
            await page.emulateMedia({ reducedMotion: 'reduce' });
            await garden(page, 0, ONE_MATCH, { need: [0, 9, 0, 0, 0, 0] });
            expect(await page.evaluate(() => {
                trySwap({ r: 7, c: 0 }, { r: 7, c: 1 });
                return isAnimating();
            })).toBe(false);
        });

        test('a stuck board is reshuffled and the player is told', async ({ page }) => {
            const r = await page.evaluate(() => {
                startGame();
                // Six fruit in a diagonal pattern: no swap lines up three.
                const rows = Array.from({ length: 8 }, (_, r) =>
                    Array.from({ length: 8 }, (_, c) => (c + r * 2) % 6).join(''));
                loadBoard(rows);
                const stuck = !hasPossibleMove();
                resolveBoard();
                return { stuck, moves: hasPossibleMove(), runs: findMatches().length };
            });
            expect(r).toEqual({ stuck: true, moves: true, runs: 0 });
            await expect(page.locator('#message')).toContainText('shuffled');
        });

        test('a board that no shuffle can save is replanted, not looped on for ever', async ({ page }) => {
            const ok = await page.evaluate(() => {
                startGame();
                loadBoard(Array(8).fill('00000000'));
                reshuffle();
                return hasPossibleMove() && findMatches().length === 0;
            });
            expect(ok).toBe(true);
        });
    });

    test.describe('layout', () => {
        for (const [w, h] of [[1280, 720], [1920, 1080], [1024, 600], [820, 1180], [360, 640], [800, 360]]) {
            test(`fits a ${w}×${h} window without scrolling`, async ({ page }) => {
                await page.setViewportSize({ width: w, height: h });
                for (const start of [false, true]) {
                    if (start) await page.locator('#btn-start').click();
                    const m = await page.evaluate(() => {
                        const card = document.querySelector('#overlay');
                        return {
                            sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
                            spill: card.scrollHeight - card.clientHeight,
                            board: document.querySelector('#canvas').getBoundingClientRect().width,
                        };
                    });
                    expect(m.sw).toBeLessThanOrEqual(w);
                    expect(m.sh).toBeLessThanOrEqual(h);
                    if (!start) expect(m.spill).toBeLessThanOrEqual(0);
                    expect(m.board).toBeGreaterThan(Math.min(w, h) * 0.6);
                }
            });
        }

        test('the board is drawn at the size it is shown', async ({ page }) => {
            for (const [w, h] of [[1280, 720], [400, 700]]) {
                await page.setViewportSize({ width: w, height: h });
                await expect.poll(() => page.evaluate(() => {
                    const c = document.querySelector('#canvas');
                    return Math.abs(c.width - c.clientWidth * devicePixelRatio);
                })).toBeLessThan(2);
            }
        });
    });
});
