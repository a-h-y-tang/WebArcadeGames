const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');
const Solver = require('../solver.js');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const ONE_AWAY = [1, 2, 3, 4, 5, 6, 7, 0, 8]; // a 3×3 board one move from home

const open = (page) => page.goto(GAME_URL);
const snap = (page) => page.evaluate(() => ({ board: board.slice(), moves, state, scene, size }));

/** Solves the board on screen by pressing the solver's tiles. */
const solve = (page) => page.evaluate(() => { for (const i of Solver.quick(board, size)) slideTile(i); });

/** Clicks the middle of a cell with the real mouse. */
async function clickCell(page, i, options = {}) {
    const p = await page.evaluate((n) => cellCenter(n), i);
    await page.locator('#canvas').click({ position: p, ...options });
}

/** Drags the real mouse from the middle of a cell. */
async function dragCell(page, i, dx, dy) {
    const p = await page.evaluate((n) => cellCenter(n), i);
    const box = await page.locator('#canvas').boundingBox();
    await page.mouse.move(box.x + p.x, box.y + p.y);
    await page.mouse.down();
    await page.mouse.move(box.x + p.x + dx, box.y + p.y + dy, { steps: 4 });
    await page.mouse.up();
}

test.describe('the twelve pictures', () => {
    test('every board can be solved, and its par is exactly the fewest moves', async ({ page }) => {
        await open(page);
        const scenes = await page.evaluate(() => SCENES.map(({ name, ref, story, size, par, start }) => ({ name, ref, story, size, par, start })));
        expect(scenes).toHaveLength(12);
        expect(new Set(scenes.map(s => s.name)).size).toBe(12);
        for (const s of scenes) {
            expect([...s.start].sort((a, b) => a - b), s.name).toEqual([...Array(s.size ** 2).keys()]);
            expect(Solver.shortest(s.start, s.size).length, s.name).toBe(s.par);
            expect(s.ref, s.name).toMatch(/^(\d )?[A-Z][a-z]+ \d+:\d+/);
            expect(s.story.length, s.name).toBeGreaterThan(20);
        }
    });

    test('they grow from 3×3 to 5×5, each set harder than the last', async ({ page }) => {
        await open(page);
        const s = await page.evaluate(() => SCENES.map(x => [x.size, x.par]));
        for (let i = 1; i < s.length; i++) {
            expect(s[i][0]).toBeGreaterThanOrEqual(s[i - 1][0]);
            if (s[i][0] === s[i - 1][0]) expect(s[i][1]).toBeGreaterThan(s[i - 1][1]);
        }
        expect(s[0][0]).toBe(3);
        expect(s[11][0]).toBe(5);
    });

    test('no two tiles of a picture look alike, so it can be done without numbers', async ({ page }) => {
        await open(page);
        const close = await page.evaluate(() => {
            const out = [];
            SCENES.forEach((s, n) => {
                const px = s.size * 16;
                const c = document.createElement('canvas');
                c.width = c.height = px;
                const g = c.getContext('2d');
                g.imageSmoothingQuality = 'high';
                g.drawImage(paintScene(n + 1, 480), 0, 0, px, px);
                const tiles = [];
                for (let i = 0; i < s.size ** 2; i++) {
                    tiles.push(g.getImageData((i % s.size) * 16, Math.floor(i / s.size) * 16, 16, 16).data);
                }
                for (let a = 0; a < tiles.length; a++) for (let b = a + 1; b < tiles.length; b++) {
                    const d = tiles[a].reduce((t, v, k) => t + Math.abs(v - tiles[b][k]), 0) / (16 * 16 * 3);
                    if (d < 7) out.push(`${s.name}: ${a + 1} and ${b + 1} differ by ${d.toFixed(1)}`);
                }
            });
            return out;
        });
        expect(close).toEqual([]);
    });
});

test.describe('the solver', () => {
    test('knows which boards can never be solved', () => {
        expect(Solver.solvable([1, 2, 3, 4, 5, 6, 8, 7, 0], 3)).toBe(false);
        expect(Solver.solvable([1, 2, 3, 4, 5, 6, 7, 8, 0], 3)).toBe(true);
        expect(Solver.solvable([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 14, 0], 4)).toBe(false);
        expect(Solver.quick([1, 2, 3, 4, 5, 6, 8, 7, 0], 3)).toBeNull();
    });

    test('is quick enough for a hint on a thoroughly mixed 5×5', async ({ page }) => {
        await open(page);
        const worst = await page.evaluate(() => {
            startScene(12);
            let max = 0;
            for (let t = 0; t < 8; t++) {
                shuffle(2001);
                const t0 = performance.now();
                const plan = Solver.quick(board, 5);
                max = Math.max(max, performance.now() - t0);
                for (const i of plan) rawSlide(i);
                if (!isSolved()) return Infinity;
            }
            return max;
        });
        expect(worst).toBeLessThan(1500);
    });
});

test.describe('playing', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('opens on a title screen naming the game and its verse', async ({ page }) => {
        await expect(page).toHaveTitle('Story Mosaic');
        await expect(page.locator('#overlay-title')).toHaveText('Story Mosaic');
        await expect(page.locator('#overlay')).toContainText('Psalm 78:4');
        expect((await snap(page)).state).toBe('ready');
        await page.evaluate(() => slideTile(blankIndex ? blankIndex - 1 : 1));
        expect((await snap(page)).moves).toBe(0);
        await page.locator('#btn-start').click();
        expect(await snap(page)).toMatchObject({ state: 'playing', scene: 1, size: 3 });
    });

    test('Enter starts the game', async ({ page }) => {
        await page.keyboard.press('Enter');
        expect((await snap(page)).state).toBe('playing');
    });

    test('pressing a tile further along slides the whole line, one move for each tile', async ({ page }) => {
        const r = await page.evaluate(() => {
            startScene(1);
            setBoard([1, 2, 3, 4, 5, 6, 7, 8, 0]);
            slideTile(6);
            return { board: board.slice(), moves, blankIndex };
        });
        expect(r).toEqual({ board: [1, 2, 3, 4, 5, 6, 0, 7, 8], moves: 2, blankIndex: 6 });
    });

    test('a real click slides a tile; the right button does not', async ({ page }) => {
        await page.evaluate(() => { startScene(1); setBoard([1, 2, 3, 4, 5, 6, 7, 8, 0]); });
        await clickCell(page, 7, { button: 'right' });
        expect((await snap(page)).moves).toBe(0);
        await clickCell(page, 7);
        expect((await snap(page)).board).toEqual([1, 2, 3, 4, 5, 6, 7, 0, 8]);
    });

    test('dragging a tile toward the gap slides it, with those in between', async ({ page }) => {
        await page.evaluate(() => { startScene(1); setBoard([1, 2, 3, 4, 5, 6, 7, 8, 0]); });
        await dragCell(page, 6, 80, 5);
        expect(await snap(page)).toMatchObject({ board: [1, 2, 3, 4, 5, 6, 0, 7, 8], moves: 2 });
    });

    test('dragging anywhere else moves the tile beside the gap that way', async ({ page }) => {
        await page.evaluate(() => { startScene(1); setBoard([1, 2, 3, 4, 5, 6, 7, 8, 0]); });
        await dragCell(page, 0, 4, 80);
        expect((await snap(page)).board).toEqual([1, 2, 3, 4, 5, 0, 7, 8, 6]);
        await dragCell(page, 0, 4, -80);
        expect((await snap(page)).board).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 0]);
    });

    test('undo takes back a whole slide and its moves', async ({ page }) => {
        const r = await page.evaluate(() => {
            startScene(1);
            const b0 = JSON.stringify(board);
            const far = blankIndex % 3 === 0 ? blankIndex + 2 : blankIndex - (blankIndex % 3);
            slideTile(far);
            const mid = moves;
            undo();
            return { same: JSON.stringify(board) === b0, mid, moves };
        });
        expect(r.same).toBe(true);
        expect(r.mid).toBeGreaterThan(0);
        expect(r.moves).toBe(0);
        await expect(page.locator('#btn-undo')).toBeDisabled();
    });

    test('reset puts the board back as it was dealt', async ({ page }) => {
        const r = await page.evaluate(() => {
            startScene(3);
            const b0 = JSON.stringify(board);
            for (const i of Solver.quick(board, size).slice(0, 5)) slideTile(i);
            resetBoard();
            return [JSON.stringify(board) === b0, moves];
        });
        expect(r).toEqual([true, 0]);
    });

    test('peek shows the finished picture, and a move puts it away', async ({ page }) => {
        await page.evaluate(() => startScene(2));
        const shot = () => page.evaluate(() => { draw(); return canvas.toDataURL(); });
        const before = await shot();
        await page.keyboard.press('p');
        expect(await page.evaluate(() => peeking)).toBe(true);
        expect(await shot()).not.toBe(before);
        await expect(page.locator('#btn-peek')).toHaveAttribute('aria-pressed', 'true');
        await clickCell(page, 0); // the first press only puts the picture away
        expect(await page.evaluate(() => [peeking, moves])).toEqual([false, 0]);
    });

    test('numbers can be turned off, and stay off', async ({ page }) => {
        await page.evaluate(() => startScene(1));
        expect(await page.evaluate(() => progress.numbers)).toBe(true);
        await page.locator('#btn-numbers').click();
        await expect(page.locator('#btn-numbers')).toHaveAttribute('aria-pressed', 'false');
        await page.reload();
        expect(await page.evaluate(() => progress.numbers)).toBe(false);
    });

    test('arrows with Ctrl, Alt or Cmd are left to the browser', async ({ page }) => {
        const r = await page.evaluate(() => {
            startScene(1);
            setBoard([1, 2, 3, 4, 0, 5, 6, 7, 8]);
            return ['ctrlKey', 'altKey', 'metaKey'].map(k => {
                const e = new KeyboardEvent('keydown', { key: 'ArrowLeft', [k]: true, bubbles: true, cancelable: true });
                document.body.dispatchEvent(e);
                return e.defaultPrevented;
            }).concat(moves);
        });
        expect(r).toEqual([false, false, false, 0]);
    });

    test('Space on a focused button presses that button only', async ({ page }) => {
        await page.evaluate(() => startScene(1));
        await page.locator('#btn-peek').focus();
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [peeking, state])).toEqual([true, 'playing']);
    });
});

test.describe('hints', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('following hints solves the largest picture', async ({ page }) => {
        const r = await page.evaluate(() => {
            startScene(12);
            slideTile(blankIndex - 1);
            let n = 0;
            while (state === 'playing' && n < 200) { showHint(); slideTile(hint); n++; }
            return { state, n, par };
        });
        expect(r.state).toBe('won');
        expect(r.n).toBeLessThan(r.par * 3);
    });

    test('hints keep to their plan and never go round in circles', async ({ page }) => {
        const r = await page.evaluate(() => {
            startClassic();
            const seen = new Set();
            let n = 0;
            while (state === 'playing' && n < 400) {
                const k = board.join();
                if (seen.has(k)) return 'repeat';
                seen.add(k);
                showHint();
                slideTile(hint);
                n++;
            }
            return state;
        });
        expect(r).toBe('won');
    });

    test('a hinted solve earns at most two stars and sets no record', async ({ page }) => {
        const r = await page.evaluate((b) => {
            startScene(1);
            setBoard(b);
            showHint();
            slideTile(hint);
            return [state, progress.stars[0], progress.best[0]];
        }, ONE_AWAY);
        expect(r).toEqual(['won', 2, 0]);
        const c = await page.evaluate(() => {
            startClassic();
            setBoard([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 0, 15]);
            showHint();
            slideTile(hint);
            return [state, localStorage.getItem('fifteen-best-moves'), localStorage.getItem('fifteen-best-time')];
        });
        expect(c).toEqual(['won', null, null]);
    });
});

test.describe('finishing a picture', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('tells the story, gives stars, and leads to the next', async ({ page }) => {
        await page.evaluate(() => startScene(1));
        await solve(page);
        await expect(page.locator('#overlay')).toHaveClass(/visible/);
        await expect(page.locator('#overlay-stars')).toHaveText('★★★');
        const s = await page.evaluate(() => [SCENES[0].story, SCENES[0].name]);
        await expect(page.locator('#overlay-sub')).toContainText(s[0]);
        await expect(page.locator('#overlay-title')).toHaveText(s[1]);
        await page.locator('#btn-start').click();
        expect(await snap(page)).toMatchObject({ state: 'playing', scene: 2 });
    });

    test('the whole picture is seen before the overlay covers it', async ({ page }) => {
        const shown = await page.evaluate((b) => {
            startScene(1); setBoard(b); slideTile(8);
            return [state, overlay.classList.contains('visible')];
        }, ONE_AWAY);
        expect(shown).toEqual(['won', false]);
        await expect(page.locator('#overlay')).toHaveClass(/visible/);
    });

    test('stars follow the goal', async ({ page }) => {
        const r = await page.evaluate(() => {
            const p = SCENES[4].par;
            const g = goalFor(p);
            return [g >= p, starsFor(g, p, false), starsFor(g + 1, p, false), starsFor(p * 3, p, false), starsFor(p * 3 + 1, p, false), starsFor(p, p, true)];
        });
        expect(r).toEqual([true, 3, 2, 2, 1, 2]);
    });

    test('a worse replay never takes away a star or a best', async ({ page }) => {
        const r = await page.evaluate(() => {
            startScene(1);
            for (const i of Solver.quick(board, size)) slideTile(i);
            const first = [progress.stars[0], progress.best[0]];
            startScene(1);
            for (let k = 0; k < 40; k++) slideTile(Solver.neighbours(3)[blankIndex][0]);
            for (const i of Solver.quick(board, size)) slideTile(i);
            return [first, [progress.stars[0], progress.best[0]], moves > 40];
        });
        expect(r[1]).toEqual(r[0]);
        expect(r[2]).toBe(true);
    });

    test('all twelve can be played through, to an ending', async ({ page }) => {
        const names = await page.evaluate(() => {
            startScene(1);
            const seen = [];
            for (let n = 0; n < 12; n++) {
                seen.push(scene);
                for (const i of Solver.quick(board, size)) slideTile(i);
                showWin();
                if (n < 11) goOn();
            }
            return seen;
        });
        expect(names).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
        await expect(page.locator('#overlay-score')).toContainText('all twelve');
        await page.locator('#btn-start').click();
        await expect(page.locator('#levels')).toBeVisible();
    });
});

test.describe('choosing a picture', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('only the next unfinished picture is open', async ({ page }) => {
        await page.evaluate(() => { startScene(1); });
        await page.keyboard.press('l');
        const b = page.locator('#levels button');
        await expect(b).toHaveCount(12);
        await expect(b.nth(0)).toBeEnabled();
        await expect(b.nth(1)).toBeDisabled();
        await page.keyboard.press('Escape');
        await solve(page);
        await page.evaluate(() => { showWin(); showMenu(); });
        await expect(b.nth(1)).toBeEnabled();
        await expect(b.nth(2)).toBeDisabled();
    });

    test('the list stops the clock and the board, and Back returns to them', async ({ page }) => {
        await page.evaluate(() => { startScene(2); for (const i of Solver.quick(board, size).slice(0, 1)) slideTile(i); });
        await page.locator('#btn-levels').click();
        const t0 = await page.evaluate(() => elapsedMs);
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('ArrowRight');
        await page.waitForTimeout(300);
        expect(await page.evaluate(() => [moves, elapsedMs])).toEqual([1, t0]);
        await page.locator('#btn-close').click();
        await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        await page.waitForTimeout(200);
        expect(await page.evaluate(() => elapsedMs)).toBeGreaterThan(t0);
    });

    test('Classic 15 is open from the start', async ({ page }) => {
        await page.locator('#btn-start').click();
        await page.keyboard.press('l');
        await page.locator('#btn-classic').click();
        expect(await snap(page)).toMatchObject({ scene: 0, size: 4, state: 'playing' });
        await expect(page.locator('#btn-new')).toBeVisible();
        await expect(page.locator('#btn-peek')).toBeHidden();
    });

    test('Classic deals leave the gap on either colour of square', async ({ page }) => {
        // 200 single steps always landed the gap on the same half of the board.
        const parities = await page.evaluate(() => {
            const s = new Set();
            for (let i = 0; i < 60; i++) { startClassic(); s.add((Math.floor(blankIndex / 4) + blankIndex % 4) % 2); }
            return s.size;
        });
        expect(parities).toBe(2);
    });
});

test.describe('saving', () => {
    test('a half-finished board is there after a reload, undo and all', async ({ page }) => {
        await open(page);
        const before = await page.evaluate(() => {
            progress.stars[0] = progress.stars[1] = 1;
            saveProgress();
            startScene(3);
            const start = board.slice();
            for (const i of Solver.quick(board, size).slice(0, 4)) slideTile(i);
            return { board: board.slice(), start };
        });
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Continue');
        await page.locator('#btn-start').click();
        expect(await snap(page)).toMatchObject({ scene: 3, moves: 4, state: 'playing', board: before.board });
        expect(await page.evaluate(() => { for (let i = 0; i < 4; i++) undo(); return board; })).toEqual(before.start);
    });

    test('hints already used are remembered over a reload', async ({ page }) => {
        await open(page);
        await page.evaluate(() => { startScene(1); showHint(); slideTile(hint); });
        await page.reload();
        await page.locator('#btn-start').click();
        await solve(page);
        expect(await page.evaluate(() => [progress.stars[0], progress.best[0]])).toEqual([2, 0]);
    });

    test('a finished board is not brought back', async ({ page }) => {
        await open(page);
        await page.evaluate(() => startScene(1));
        await solve(page);
        await page.reload();
        expect(await snap(page)).toMatchObject({ scene: 2, moves: 0, state: 'ready' });
    });

    for (const [what, value] of [
        ['nonsense', '{oops'],
        ['null', 'null'],
        ['a board that cannot be solved', JSON.stringify({ scene: 1, board: [1, 2, 3, 4, 5, 6, 8, 7, 0], moves: 0, elapsed: 0, trail: [] })],
        ['a trail that does not fit', JSON.stringify({ scene: 1, board: [1, 2, 3, 4, 5, 6, 7, 0, 8], moves: 1, elapsed: 5, trail: [0] })],
        ['a locked picture', JSON.stringify({ scene: 9, board: [1, 2, 0], moves: 1, elapsed: 5, trail: [2] })],
    ]) {
        test(`${what} in storage starts afresh`, async ({ page }) => {
            const errors = [];
            page.on('pageerror', e => errors.push(e.message));
            await page.addInitScript((v) => {
                localStorage.setItem('storymosaic-board', v);
                localStorage.setItem('storymosaic-progress', v);
                localStorage.setItem('fifteen-best-moves', v);
            }, value);
            await open(page);
            await page.locator('#btn-start').click();
            expect(await snap(page)).toMatchObject({ scene: 1, moves: 0, state: 'playing' });
            await page.evaluate(() => startClassic());
            await expect(page.locator('#best')).toHaveText('—');
            expect(errors).toEqual([]);
        });
    }

    test('the game plays on where storage is blocked', async ({ page }) => {
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } });
        });
        await open(page);
        await page.locator('#btn-start').click();
        await solve(page);
        expect((await snap(page)).state).toBe('won');
        await page.evaluate(() => { startClassic(); });
        await solve(page);
        expect((await snap(page)).state).toBe('won');
        expect(errors).toEqual([]);
    });

    test('a best from the old 15 Puzzle still counts', async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('fifteen-best-moves', '87'));
        await open(page);
        await page.evaluate(() => startClassic());
        await expect(page.locator('#best')).toHaveText('87');
    });
});

test.describe('fitting the window', () => {
    for (const [w, h] of [[1920, 1080], [1280, 720], [1024, 600], [800, 450], [360, 640], [320, 568]]) {
        test(`everything fits ${w}×${h}`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            await open(page);
            for (const n of [12, 0]) {
                const r = await page.evaluate((k) => {
                    if (k) startScene(k); else startClassic();
                    fitBoard();
                    const box = document.getElementById('wrap').getBoundingClientRect();
                    return { box: [box.left, box.top, box.right, box.bottom], canvas: canvas.getBoundingClientRect().width };
                }, n);
                expect(r.box[0]).toBeGreaterThanOrEqual(0);
                expect(r.box[1]).toBeGreaterThanOrEqual(0);
                expect(r.box[2]).toBeLessThanOrEqual(w);
                expect(r.box[3]).toBeLessThanOrEqual(h);
                expect(r.canvas).toBeGreaterThan(Math.min(w, h) * 0.6);
            }
            // The list and the longest story must fit over the board too.
            const over = await page.evaluate(() => {
                const spills = [];
                const check = (what) => {
                    if (overlay.scrollHeight > overlay.clientHeight + 1 || overlay.scrollWidth > overlay.clientWidth + 1) spills.push(what);
                };
                startScene(1);
                showMenu();
                check('list');
                closeMenu();
                for (let n = 1; n <= 12; n++) {
                    startScene(n);
                    for (const i of Solver.quick(board, size)) slideTile(i);
                    showWin();
                    check(SCENES[n - 1].name);
                }
                return spills;
            });
            expect(over).toEqual([]);
        });
    }
});

test.describe('on a sharp screen', () => {
    test.use({ deviceScaleFactor: 2 });
    test('the board is drawn at the screen\'s own resolution', async ({ page }) => {
        await open(page);
        const r = await page.evaluate(() => canvas.width / canvas.getBoundingClientRect().width);
        expect(r).toBeCloseTo(2, 1);
    });
});
