const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

// ---------------------------------------------------------------------------
// Helpers. Everything is expressed in canvas pixel coordinates and converted
// to page coordinates through the canvas's bounding box, so the tests do not
// care whether the canvas is drawn at its natural size or scaled down.
// ---------------------------------------------------------------------------
async function toPage(page, cx, cy) {
    const canvas = page.locator('#canvas');
    const box = await canvas.boundingBox();
    const size = await canvas.evaluate((c) => ({ w: c.width, h: c.height }));
    return { x: box.x + (cx / size.w) * box.width, y: box.y + (cy / size.h) * box.height };
}

/** The state of one piece, by index. */
async function piece(page, i) {
    return page.evaluate((i) => {
        const p = pieces[i];
        const c = pieceCentre(p);
        const home = homeCentre(p);
        return { row: p.row, col: p.col, dx: p.dx, dy: p.dy, placed: p.placed, cx: c.x, cy: c.y, hx: home.x, hy: home.y };
    }, i);
}

async function pieceCount(page) {
    return page.evaluate(() => pieces.length);
}

async function placedCount(page) {
    return page.evaluate(() => placedCount());
}

/** Index of the first piece that is not locked in place. */
async function firstLoose(page) {
    return page.evaluate(() => pieces.findIndex((p) => !p.placed));
}

/** Drags from one canvas point to another with the mouse. */
async function dragCanvas(page, from, to, steps = 6) {
    const a = await toPage(page, from.x, from.y);
    const b = await toPage(page, to.x, to.y);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    for (let i = 1; i <= steps; i++) {
        await page.mouse.move(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps);
    }
    await page.mouse.up();
}

/** Drags piece `i` so that its centre lands on `target` (canvas coordinates). */
async function dragPieceTo(page, i, target) {
    const p = await piece(page, i);
    await dragCanvas(page, { x: p.cx, y: p.cy }, target);
}

/** Drags piece `i` home, offset by (ox, oy) canvas pixels. */
async function dragPieceHome(page, i, ox = 0, oy = 0) {
    const p = await piece(page, i);
    await dragCanvas(page, { x: p.cx, y: p.cy }, { x: p.hx + ox, y: p.hy + oy });
}

test.describe('Creation Window', () => {
    const errors = [];

    test.beforeEach(async ({ page }) => {
        errors.length = 0;
        page.on('pageerror', (e) => errors.push(String(e)));
        page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
        await page.goto(GAME_URL);
        await page.waitForFunction(() => window.pieces && pieces.length > 0);
    });

    test.afterEach(() => {
        expect(errors, 'the page logged no errors').toEqual([]);
    });

    // -------------------------------------------------------------------
    // Page and initial state
    // -------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is Creation Window', async ({ page }) => {
            await expect(page).toHaveTitle('Creation Window');
        });

        test('shows a canvas with a described purpose', async ({ page }) => {
            const canvas = page.locator('#canvas');
            await expect(canvas).toBeVisible();
            await expect(canvas).toHaveAttribute('aria-label', /window|jigsaw|piece/i);
        });

        test('quotes a verse from the creation account', async ({ page }) => {
            await expect(page.locator('#verse')).toContainText(/Genesis/);
        });

        test('starts on the standard 4x4 cut with sixteen pieces', async ({ page }) => {
            expect(await page.evaluate(() => gridSize)).toBe(4);
            expect(await pieceCount(page)).toBe(16);
        });

        test('starts with nothing placed and the game running', async ({ page }) => {
            expect(await placedCount(page)).toBe(0);
            expect(await page.evaluate(() => gameState)).toBe('playing');
            await expect(page.locator('#placed')).toHaveText('0 / 16');
            await expect(page.locator('#hints')).toHaveText('0');
        });

        test('deals every piece onto the workbench, clear of the frame', async ({ page }) => {
            const info = await page.evaluate(() =>
                pieces.map((p) => {
                    const c = pieceCentre(p);
                    return { x: c.x, y: c.y, offset: Math.hypot(p.dx, p.dy) };
                })
            );
            const frame = await page.evaluate(() => ({ x: BOARD_X, y: BOARD_Y, size: BOARD_SIZE, snap: SNAP_RADIUS }));
            for (const p of info) {
                const insideFrame = p.x > frame.x && p.x < frame.x + frame.size;
                expect(insideFrame, 'piece centre is outside the frame').toBe(false);
                expect(p.offset, 'piece is well away from its home').toBeGreaterThan(frame.snap);
            }
        });

        test('names the window being built', async ({ page }) => {
            const name = await page.evaluate(() => SCENES[sceneIndex].name);
            await expect(page.locator('#scene-label')).toHaveText(name);
        });

        test('has five windows to build, each with a verse', async ({ page }) => {
            const scenes = await page.evaluate(() => SCENES.map((s) => ({ name: s.name, verse: s.verse, ref: s.ref })));
            expect(scenes.length).toBe(5);
            for (const s of scenes) {
                expect(s.name.length).toBeGreaterThan(3);
                expect(s.verse.length).toBeGreaterThan(10);
                expect(s.ref).toMatch(/Genesis/);
            }
        });

        test('the clock stands still until the first move', async ({ page }) => {
            await expect(page.locator('#clock')).toHaveText('0:00');
            await page.waitForTimeout(1200);
            await expect(page.locator('#clock')).toHaveText('0:00');
        });
    });

    // -------------------------------------------------------------------
    // Dragging pieces
    // -------------------------------------------------------------------
    test.describe('dragging', () => {
        test('a piece dropped on its home snaps in and locks', async ({ page }) => {
            await dragPieceHome(page, 0);
            const p = await piece(page, 0);
            expect(p.placed).toBe(true);
            expect(p.dx).toBe(0);
            expect(p.dy).toBe(0);
            expect(await placedCount(page)).toBe(1);
            await expect(page.locator('#placed')).toHaveText('1 / 16');
        });

        test('a piece dropped nearly home still snaps in', async ({ page }) => {
            const snap = await page.evaluate(() => SNAP_RADIUS);
            await dragPieceHome(page, 3, snap * 0.5, -snap * 0.4);
            expect((await piece(page, 3)).placed).toBe(true);
        });

        test('a piece dropped away from home stays loose where it was dropped', async ({ page }) => {
            const before = await piece(page, 1);
            const target = await page.evaluate(() => ({ x: BOARD_X + BOARD_SIZE * 0.5, y: BOARD_Y + BOARD_SIZE + 20 }));
            await dragPieceTo(page, 1, target);
            const after = await piece(page, 1);
            expect(after.placed).toBe(false);
            expect(Math.hypot(after.cx - target.x, after.cy - target.y)).toBeLessThan(3);
            expect(Math.hypot(after.cx - before.cx, after.cy - before.cy)).toBeGreaterThan(10);
            expect(await placedCount(page)).toBe(0);
        });

        test('a piece will not snap into another piece\'s home', async ({ page }) => {
            const other = await piece(page, 5);
            await dragPieceTo(page, 0, { x: other.hx, y: other.hy });
            expect((await piece(page, 0)).placed).toBe(false);
            expect(await placedCount(page)).toBe(0);
        });

        test('a locked piece cannot be dragged away', async ({ page }) => {
            await dragPieceHome(page, 2);
            expect((await piece(page, 2)).placed).toBe(true);
            const target = await page.evaluate(() => ({ x: 60, y: 500 }));
            await dragPieceTo(page, 2, target);
            const p = await piece(page, 2);
            expect(p.placed).toBe(true);
            expect(p.dx).toBe(0);
            expect(p.dy).toBe(0);
        });

        test('pressing on empty workbench picks nothing up', async ({ page }) => {
            const spot = await toPage(page, 8, 8);
            await page.mouse.move(spot.x, spot.y);
            await page.mouse.down();
            expect(await page.evaluate(() => held)).toBe(null);
            await page.mouse.up();
        });

        test('the piece under the pointer is the one that is lifted', async ({ page }) => {
            const p = await piece(page, 7);
            const spot = await toPage(page, p.cx, p.cy);
            await page.mouse.move(spot.x, spot.y);
            await page.mouse.down();
            expect(await page.evaluate(() => (held ? held.row * gridSize + held.col : -1))).toBe(p.row * 4 + p.col);
            await page.mouse.up();
        });

        test('the clock runs once a piece has been moved', async ({ page }) => {
            await dragPieceHome(page, 0);
            await expect.poll(() => page.locator('#clock').textContent(), { timeout: 4000 }).not.toBe('0:00');
        });
    });

    // -------------------------------------------------------------------
    // Keyboard play
    // -------------------------------------------------------------------
    test.describe('keyboard', () => {
        test('Space selects a piece that is still loose', async ({ page }) => {
            await page.keyboard.press('Space');
            const sel = await page.evaluate(() => (selected ? { placed: selected.placed, i: pieces.indexOf(selected) } : null));
            expect(sel).not.toBeNull();
            expect(sel.placed).toBe(false);
            expect(sel.i).toBeGreaterThanOrEqual(0);
        });

        test('Space walks on to the next loose piece', async ({ page }) => {
            await page.keyboard.press('Space');
            const first = await page.evaluate(() => pieces.indexOf(selected));
            await page.keyboard.press('Space');
            const second = await page.evaluate(() => pieces.indexOf(selected));
            expect(second).not.toBe(first);
        });

        test('arrow keys carry the selected piece, Shift makes the step fine', async ({ page }) => {
            await page.keyboard.press('Space');
            const step = await page.evaluate(() => MOVE_STEP);
            const before = await page.evaluate(() => ({ dx: selected.dx, dy: selected.dy }));
            await page.keyboard.press('ArrowRight');
            await page.keyboard.press('ArrowUp');
            let now = await page.evaluate(() => ({ dx: selected.dx, dy: selected.dy }));
            expect(now.dx - before.dx).toBeCloseTo(step, 5);
            expect(now.dy - before.dy).toBeCloseTo(-step, 5);
            await page.keyboard.press('Shift+ArrowLeft');
            const fine = await page.evaluate(() => ({ dx: selected.dx, dy: selected.dy }));
            expect(now.dx - fine.dx).toBeCloseTo(1, 5);
        });

        test('Enter refuses a piece that is not near its home', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.keyboard.press('Enter');
            expect(await page.evaluate(() => selected.placed)).toBe(false);
            await expect(page.locator('#status')).toContainText(/not|close/i);
        });

        test('a piece can be carried home with the arrows and pressed in with Enter', async ({ page }) => {
            await page.keyboard.press('Space');
            const step = await page.evaluate(() => MOVE_STEP);
            for (let guard = 0; guard < 200; guard++) {
                const d = await page.evaluate(() => ({ dx: selected.dx, dy: selected.dy }));
                if (Math.abs(d.dx) < step && Math.abs(d.dy) < step) break;
                if (Math.abs(d.dx) >= step) await page.keyboard.press(d.dx > 0 ? 'ArrowLeft' : 'ArrowRight');
                if (Math.abs(d.dy) >= step) await page.keyboard.press(d.dy > 0 ? 'ArrowUp' : 'ArrowDown');
            }
            await page.keyboard.press('Enter');
            expect(await placedCount(page)).toBe(1);
        });

        test('a locked piece is never selected', async ({ page }) => {
            await page.keyboard.press('h');
            for (let i = 0; i < 6; i++) {
                await page.keyboard.press('Space');
                expect(await page.evaluate(() => selected.placed)).toBe(false);
            }
        });
    });

    // -------------------------------------------------------------------
    // Hint, shuffle, new cut, difficulty
    // -------------------------------------------------------------------
    test.describe('helpers and controls', () => {
        test('a hint sends one piece home and is counted', async ({ page }) => {
            await page.locator('#btn-hint').click();
            expect(await placedCount(page)).toBe(1);
            expect(await page.evaluate(() => hintsUsed)).toBe(1);
            await expect(page.locator('#hints')).toHaveText('1');
        });

        test('H is the keyboard hint', async ({ page }) => {
            await page.keyboard.press('h');
            expect(await placedCount(page)).toBe(1);
        });

        test('shuffle moves the loose pieces and clears the ones placed', async ({ page }) => {
            await dragPieceHome(page, 0);
            const before = await page.evaluate(() => pieces.map((p) => [p.dx, p.dy]));
            await page.locator('#btn-shuffle').click();
            expect(await placedCount(page)).toBe(0);
            const after = await page.evaluate(() => pieces.map((p) => [p.dx, p.dy]));
            expect(after).not.toEqual(before);
            expect(await page.evaluate(() => pieces.every((p) => !p.placed))).toBe(true);
            await expect(page.locator('#placed')).toHaveText('0 / 16');
        });

        test('a new cut keeps the window but re-cuts the pieces', async ({ page }) => {
            const before = await page.evaluate(() => ({ scene: sceneIndex, seed: cutSeed }));
            await page.locator('#btn-new').click();
            const after = await page.evaluate(() => ({ scene: sceneIndex, seed: cutSeed }));
            expect(after.scene).toBe(before.scene);
            expect(after.seed).not.toBe(before.seed);
            expect(await placedCount(page)).toBe(0);
        });

        test('the difficulty buttons change the cut', async ({ page }) => {
            await page.locator('.level-btn[data-size="3"]').click();
            expect(await page.evaluate(() => gridSize)).toBe(3);
            expect(await pieceCount(page)).toBe(9);
            await expect(page.locator('#placed')).toHaveText('0 / 9');
            await expect(page.locator('.level-btn[data-size="3"]')).toHaveClass(/active/);

            await page.locator('.level-btn[data-size="5"]').click();
            expect(await page.evaluate(() => gridSize)).toBe(5);
            expect(await pieceCount(page)).toBe(25);
            await expect(page.locator('.level-btn[data-size="5"]')).toHaveClass(/active/);
            await expect(page.locator('.level-btn[data-size="3"]')).not.toHaveClass(/active/);
        });

        test('number keys choose the difficulty too', async ({ page }) => {
            await page.keyboard.press('1');
            expect(await page.evaluate(() => gridSize)).toBe(3);
            await page.keyboard.press('3');
            expect(await page.evaluate(() => gridSize)).toBe(5);
            await page.keyboard.press('2');
            expect(await page.evaluate(() => gridSize)).toBe(4);
        });

        test('the pieces of every cut tile the whole window', async ({ page }) => {
            for (const size of [3, 4, 5]) {
                await page.locator(`.level-btn[data-size="${size}"]`).click();
                const cells = await page.evaluate(() => pieces.map((p) => `${p.row},${p.col}`).sort());
                const want = [];
                for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) want.push(`${r},${c}`);
                expect(cells).toEqual(want.sort());
            }
        });
    });

    // -------------------------------------------------------------------
    // Finishing a window
    // -------------------------------------------------------------------
    test.describe('finishing', () => {
        async function solve(page) {
            const n = await pieceCount(page);
            for (let i = 0; i < n; i++) await page.keyboard.press('h');
        }

        test('placing the last piece wins the window', async ({ page }) => {
            await page.locator('.level-btn[data-size="3"]').click();
            // Place all but one by hint, and the last one by hand.
            for (let i = 0; i < 8; i++) await page.keyboard.press('h');
            expect(await page.evaluate(() => gameState)).toBe('playing');
            const last = await firstLoose(page);
            await dragPieceHome(page, last);
            expect(await page.evaluate(() => gameState)).toBe('won');
            expect(await placedCount(page)).toBe(9);
            expect(await page.evaluate(() => pieces.every((p) => p.placed && p.dx === 0 && p.dy === 0))).toBe(true);
        });

        test('the finished window shows its verse and reference', async ({ page }) => {
            await page.locator('.level-btn[data-size="3"]').click();
            await solve(page);
            await expect(page.locator('#overlay')).toBeVisible();
            const scene = await page.evaluate(() => SCENES[sceneIndex]);
            await expect(page.locator('#overlay-sub')).toContainText(scene.ref);
            await expect(page.locator('#overlay-title')).toContainText(/window|complete|good/i);
        });

        test('the next window button moves on and starts a fresh puzzle', async ({ page }) => {
            await page.locator('.level-btn[data-size="3"]').click();
            await solve(page);
            await page.locator('#btn-next').click();
            expect(await page.evaluate(() => sceneIndex)).toBe(1);
            expect(await page.evaluate(() => gameState)).toBe('playing');
            expect(await placedCount(page)).toBe(0);
            expect(await page.evaluate(() => hintsUsed)).toBe(0);
            await expect(page.locator('#overlay')).toBeHidden();
            const name = await page.evaluate(() => SCENES[1].name);
            await expect(page.locator('#scene-label')).toHaveText(name);
        });

        test('after the last window it starts again at the first', async ({ page }) => {
            await page.evaluate(() => setScene(SCENES.length - 1));
            await page.locator('.level-btn[data-size="3"]').click();
            await solve(page);
            await page.locator('#btn-next').click();
            expect(await page.evaluate(() => sceneIndex)).toBe(0);
        });

        test('a won window ignores further dragging', async ({ page }) => {
            await page.locator('.level-btn[data-size="3"]').click();
            await solve(page);
            const target = await page.evaluate(() => ({ x: 60, y: 480 }));
            await dragPieceTo(page, 0, target);
            expect(await page.evaluate(() => pieces[0].dx)).toBe(0);
            expect(await page.evaluate(() => gameState)).toBe('won');
        });

        test('the clock stops when the window is finished', async ({ page }) => {
            await page.locator('.level-btn[data-size="3"]').click();
            await solve(page);
            const stopped = await page.locator('#clock').textContent();
            await page.waitForTimeout(1300);
            expect(await page.locator('#clock').textContent()).toBe(stopped);
        });
    });

    // -------------------------------------------------------------------
    // Drawing
    // -------------------------------------------------------------------
    test.describe('drawing', () => {
        test('the scene art is painted, not blank', async ({ page }) => {
            const colours = await page.evaluate(() => {
                const ctx = sceneCanvas.getContext('2d');
                const seen = new Set();
                for (let y = 10; y < sceneCanvas.height; y += 37) {
                    for (let x = 10; x < sceneCanvas.width; x += 37) {
                        const d = ctx.getImageData(x, y, 1, 1).data;
                        seen.add(`${d[0] >> 4},${d[1] >> 4},${d[2] >> 4}`);
                    }
                }
                return seen.size;
            });
            expect(colours, 'the window has many colours').toBeGreaterThan(5);
        });

        test('every scene paints something different', async ({ page }) => {
            const signatures = await page.evaluate(() => {
                const out = [];
                for (let i = 0; i < SCENES.length; i++) {
                    setScene(i);
                    const ctx = sceneCanvas.getContext('2d');
                    const d = ctx.getImageData(0, 0, sceneCanvas.width, sceneCanvas.height).data;
                    let sum = 0;
                    for (let k = 0; k < d.length; k += 401) sum = (sum + d[k] * (k % 97)) % 1e9;
                    out.push(sum);
                }
                return out;
            });
            expect(new Set(signatures).size).toBe(signatures.length);
        });

        test('the canvas is drawn on every frame without errors', async ({ page }) => {
            const painted = await page.evaluate(() => {
                const ctx = document.getElementById('canvas').getContext('2d');
                const d = ctx.getImageData(0, 0, 40, 40).data;
                return d.some((v, i) => i % 4 !== 3 && v > 0);
            });
            expect(painted).toBe(true);
        });
    });
});
