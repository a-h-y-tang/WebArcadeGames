const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const KEY = 'lampsburning-progress';

/** Collects page errors so every test can assert there were none. */
async function open(page, progress) {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    if (progress !== undefined) {
        await page.addInitScript(([k, v]) => {
            if (localStorage.getItem(k) === null) localStorage.setItem(k, v);
        }, [KEY, typeof progress === 'string' ? progress : JSON.stringify(progress)]);
    }
    await page.goto(GAME_URL);
    return errors;
}

/** Progress with the first `n` boards finished. */
const cleared = n => ({ best: Array.from({ length: n }, () => 20), stars: Array.from({ length: n }, () => 1) });

/** Page position of the middle of lamp (r, c). */
async function lampAt(page, r, c) {
    const box = await page.locator('#canvas').boundingBox();
    const f = await page.evaluate(([r, c]) => {
        const p = lampCentre(r, c);
        return [p.x / viewSize, p.y / viewSize];
    }, [r, c]);
    return { x: box.x + box.width * f[0], y: box.y + box.height * f[1] };
}

/** Plays the solver's answer through the real rules. */
const solveIt = page => page.evaluate(() => { for (const [r, c] of solveBoard(grid)) press(r, c); });

/**
 * Fewest presses to light a board, found without the game's own algebra: a
 * row-by-row search over every pattern of presses in two neighbouring rows.
 */
function fewestPresses(rows) {
    const R = rows.length;
    const C = rows[0].length;
    const mask = f => rows.map(row => [...row].reduce((m, ch, c) => (f(ch) ? m | (1 << c) : m), 0));
    const lamps = mask(ch => ch !== '.');
    const dark = mask(ch => ch === 'o');
    const bits = n => { let k = 0; for (; n; n &= n - 1) k++; return k; };
    const S = 1 << C;
    let states = new Map([[0, 0]]); // (press above << C | press here) -> presses so far
    for (let p = 0; p < S; p++) if (!(p & ~lamps[0])) states.set(p, bits(p));
    for (let r = 0; r < R; r++) {
        const next = new Map();
        for (const [key, n] of states) {
            const above = key >> C;
            const here = key & (S - 1);
            const flips = (above ^ here ^ (here << 1) ^ (here >> 1)) & lamps[r];
            const need = flips ^ dark[r]; // lamps the row below must put right
            if (r === R - 1) {
                if (need === 0) next.set(0, Math.min(n, next.get(0) ?? Infinity));
                continue;
            }
            if (need & ~lamps[r + 1]) continue;
            // Lamps in the next row that sit under a lamp are forced; the rest are free.
            const free = lamps[r + 1] & ~lamps[r];
            for (let f = free; ; f = (f - 1) & free) {
                const k = (here << C) | need | f;
                const t = n + bits(need | f);
                if (t < (next.get(k) ?? Infinity)) next.set(k, t);
                if (f === 0) break;
            }
        }
        states = next;
    }
    return states.get(0) ?? null;
}

test.describe('Lamps Burning', () => {
    test.describe('title screen', () => {
        test('has its name, its verse and its rule', async ({ page }) => {
            const errors = await open(page);
            await expect(page).toHaveTitle('Lamps Burning');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toHaveText('Lamps Burning');
            await expect(page.locator('#overlay')).toContainText('Luke 12:35');
            await expect(page.locator('#overlay-sub')).toContainText('neighbours');
            expect(await page.evaluate(() => state)).toBe('idle');
            expect(errors).toEqual([]);
        });

        test('Begin starts board 1', async ({ page }) => {
            await open(page);
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => [state, level, moves])).toEqual(['playing', 1, 0]);
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
            await expect(page.locator('#level')).toHaveText('1 / 12');
            await expect(page.locator('#par')).toHaveText('1');
            await expect(page.locator('#best')).toHaveText('—');
            await expect(page.locator('#board-name')).toContainText('Let There Be Light');
            await expect(page.locator('#board-name')).toContainText('Genesis 1:3');
        });

        for (const key of ['Enter', 'Space']) {
            test(`${key} starts once and does not also press a lamp`, async ({ page }) => {
                await open(page);
                await page.keyboard.press(key);
                expect(await page.evaluate(() => [state, level, moves])).toEqual(['playing', 1, 0]);
            });
        }

        test('Shift, Tab and browser shortcuts do not start the game', async ({ page }) => {
            await open(page);
            for (const k of ['Shift', 'Control', 'Alt', 'Tab', 'Escape', 'F2']) await page.keyboard.press(k);
            expect(await page.evaluate(() => state)).toBe('idle');
        });
    });

    test.describe('the twelve boards', () => {
        test('there are twelve, each with a name, a reference and a verse', async ({ page }) => {
            await open(page);
            const list = await page.evaluate(() => LEVELS.map(l => ({ ...l })));
            expect(list).toHaveLength(12);
            expect(new Set(list.map(l => l.name)).size).toBe(12);
            for (const l of list) {
                expect(l.ref).toMatch(/^[1-3]? ?[A-Z][a-z]+ \d+:\d+$/);
                expect(l.verse.length).toBeGreaterThan(20);
                expect(new Set(l.rows.map(r => r.length)).size).toBe(1);
                expect(l.rows.join('')).toMatch(/^[*o.]+$/);
            }
        });

        test('every par is the true fewest presses, checked by a separate search', async ({ page }) => {
            await open(page);
            const list = await page.evaluate(() => LEVELS.map(l => ({ rows: l.rows, par: l.par })));
            expect(list.map(l => fewestPresses(l.rows))).toEqual(list.map(l => l.par));
        });

        test('par never falls from one board to the next', async ({ page }) => {
            await open(page);
            const pars = await page.evaluate(() => LEVELS.map(l => l.par));
            expect(pars).toEqual([...pars].sort((a, b) => a - b));
            expect(pars[0]).toBe(1);
            expect(pars[11]).toBe(12);
        });

        test("the solver's answer lights every board in par", async ({ page }) => {
            await open(page);
            const out = await page.evaluate(() => LEVELS.map((l, i) => {
                startLevel(i + 1);
                for (const [r, c] of solveBoard(grid)) press(r, c);
                return [state, moves === l.par, lampsDark()];
            }));
            for (const o of out) expect(o).toEqual(['won', true, 0]);
        });

        test('a board that cannot be lit is reported as such', async ({ page }) => {
            await open(page);
            // 5 x 5 with a single dark corner lamp: a known impossible position.
            expect(await page.evaluate(() =>
                solveBoard(parseBoard(['o****', '*****', '*****', '*****', '*****'])))).toBeNull();
            expect(await page.evaluate(() => solveBoard(parseBoard(['***', '***'])))).toEqual([]);
        });
    });

    test.describe('the rule', () => {
        const count = (page, n, r, c) => page.evaluate(([n, r, c]) => {
            startLevel(n);
            grid = grid.map(row => row.map(v => (v === null ? null : true)));
            press(r, c);
            const out = [];
            grid.forEach((row, y) => row.forEach((v, x) => { if (v === false) out.push(`${y},${x}`); }));
            return out;
        }, [n, r, c]);

        test('a press flips the lamp and its four neighbours, not the diagonals', async ({ page }) => {
            await open(page);
            expect(await count(page, 12, 3, 3)).toEqual(['2,3', '3,2', '3,3', '3,4', '4,3']);
        });

        test('neighbours off the board are ignored', async ({ page }) => {
            await open(page);
            expect(await count(page, 12, 0, 0)).toEqual(['0,0', '0,1', '1,0']);
            expect(await count(page, 12, 6, 3)).toEqual(['5,3', '6,2', '6,3', '6,4']);
        });

        test('a gap in the board has no lamp to flip or press', async ({ page }) => {
            await open(page);
            // Board 6 has a gap at its centre.
            expect(await count(page, 6, 2, 1)).toEqual(['1,1', '2,0', '2,1', '3,1']);
            expect(await page.evaluate(() => {
                const before = moves;
                press(2, 2); press(-1, 0); press(0, 99);
                return [moves - before, grid[2][2]];
            })).toEqual([0, null]);
        });

        test('pressing the same lamp twice undoes it, and counts both', async ({ page }) => {
            await open(page);
            expect(await page.evaluate(() => {
                startLevel(5);
                const g = JSON.stringify(grid);
                press(0, 0); press(0, 0);
                return [JSON.stringify(grid) === g, moves];
            })).toEqual([true, 2]);
        });

        test('nothing can be pressed before the start or after a win', async ({ page }) => {
            await open(page);
            expect(await page.evaluate(() => { press(1, 1); return moves; })).toBe(0);
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => { press(1, 1); press(1, 1); return [state, moves]; })).toEqual(['won', 1]);
        });
    });

    test.describe('mouse and keyboard', () => {
        test('clicking a lamp presses that lamp on every board', async ({ page }) => {
            await open(page);
            for (const n of [2, 4, 5, 9, 12]) {
                await page.evaluate(n => startLevel(n), n);
                const spots = await page.evaluate(() => {
                    const all = [];
                    grid.forEach((row, r) => row.forEach((v, c) => { if (v !== null) all.push([r, c]); }));
                    return [all[0], all[all.length - 1]];
                });
                for (const [r, c] of spots) {
                    const before = await page.evaluate(([r, c]) => grid[r][c], [r, c]);
                    const p = await lampAt(page, r, c);
                    await page.mouse.click(p.x, p.y);
                    expect(await page.evaluate(([r, c]) => grid[r][c], [r, c])).toBe(!before);
                }
                expect(await page.evaluate(() => moves)).toBe(2);
            }
        });

        test('clicking beside the board or in a gap does nothing', async ({ page }) => {
            await open(page);
            await page.evaluate(() => startLevel(6));
            const p = await lampAt(page, 2, 2);
            await page.mouse.click(p.x, p.y);
            await page.evaluate(() => startLevel(4)); // 3 wide, 6 tall: empty at the sides
            await page.locator('#canvas').click({ position: { x: 8, y: 200 } });
            expect(await page.evaluate(() => moves)).toBe(0);
        });

        test('arrows move a marker over the lamps and Enter or Space presses', async ({ page }) => {
            await open(page);
            await page.keyboard.press('Enter');
            await page.evaluate(() => startLevel(12));
            const at = () => page.evaluate(() => [cursor.r, cursor.c]);
            await page.keyboard.press('ArrowRight');
            const a = await at();
            await page.keyboard.press('ArrowRight');
            expect(await at()).toEqual([a[0], a[1] + 1]);
            await page.keyboard.press('ArrowDown');
            expect(await at()).toEqual([a[0] + 1, a[1] + 1]);
            await page.keyboard.press('Enter');
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => moves)).toBe(2);
            for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowLeft');
            expect((await at())[1]).toBe(0);
        });

        test('the marker can reach every lamp on every board and never rests on a gap', async ({ page }) => {
            await open(page);
            const bad = await page.evaluate(() => LEVELS.map((l, i) => {
                startLevel(i + 1);
                moveCursor(0, 1);
                const seen = new Set();
                const todo = [[cursor.r, cursor.c]];
                while (todo.length) {
                    const [r, c] = todo.pop();
                    if (seen.has(r + ',' + c)) continue;
                    seen.add(r + ',' + c);
                    if (grid[r][c] === null) return 'gap';
                    for (const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
                        cursor.r = r; cursor.c = c;
                        moveCursor(dr, dc);
                        todo.push([cursor.r, cursor.c]);
                    }
                }
                return seen.size === l.rows.join('').replace(/\./g, '').length ? 'ok' : `board ${i + 1}: ${seen.size}`;
            }));
            expect(bad).toEqual(Array(12).fill('ok'));
        });

        test('holding Enter down does not rattle a lamp on and off', async ({ page }) => {
            await open(page);
            await page.evaluate(() => startLevel(5));
            await page.keyboard.press('ArrowRight');
            await page.keyboard.down('Enter');
            await page.keyboard.down('Enter');
            await page.keyboard.down('Enter');
            await page.keyboard.up('Enter');
            expect(await page.evaluate(() => moves)).toBe(1);
        });

        test('Ctrl+R, Ctrl+N and the like are left to the browser', async ({ page }) => {
            await open(page);
            await page.evaluate(() => { startLevel(5); press(0, 0); });
            await page.evaluate(() => {
                for (const key of ['n', 'r', 'u', 'h']) {
                    document.body.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true }));
                }
            });
            expect(await page.evaluate(() => [moves, hint])).toEqual([1, null]);
        });

        test('Enter after clicking a tool button does not use the button again', async ({ page }) => {
            await open(page);
            await page.evaluate(() => { startLevel(5); press(0, 0); press(0, 2); press(0, 4); });
            await page.keyboard.press('ArrowRight');
            await page.locator('#btn-undo').click();
            await page.keyboard.press('Enter');
            expect(await page.evaluate(() => moves)).toBe(3);
        });
    });

    test.describe('undo, reset, hint and new board', () => {
        test('undo takes back one press at a time and gives the move back', async ({ page }) => {
            await open(page);
            await page.evaluate(() => startLevel(5));
            await expect(page.locator('#btn-undo')).toBeDisabled();
            const g0 = await page.evaluate(() => JSON.stringify(grid));
            await page.evaluate(() => { press(0, 0); press(2, 3); });
            await page.locator('#btn-undo').click();
            await expect(page.locator('#moves')).toHaveText('1');
            await page.keyboard.press('u');
            await page.keyboard.press('u');
            expect(await page.evaluate(() => [JSON.stringify(grid), moves])).toEqual([g0, 0]);
        });

        test('reset puts the board back and clears the undo list', async ({ page }) => {
            await open(page);
            await page.evaluate(() => startLevel(5));
            const g0 = await page.evaluate(() => JSON.stringify(grid));
            await page.evaluate(() => { press(0, 0); press(2, 3); });
            await page.keyboard.press('r');
            expect(await page.evaluate(() => [JSON.stringify(grid), moves])).toEqual([g0, 0]);
            await expect(page.locator('#btn-undo')).toBeDisabled();
        });

        test('following hints always finishes the board in the fewest presses', async ({ page }) => {
            await open(page);
            await page.evaluate(() => startLevel(8));
            for (let i = 0; i < 8; i++) {
                await page.keyboard.press('h');
                await page.evaluate(() => press(hint[0], hint[1]));
            }
            expect(await page.evaluate(() => [state, moves, hint])).toEqual(['won', 8, null]);
        });

        test('a hint still points the right way after a mistake', async ({ page }) => {
            await open(page);
            expect(await page.evaluate(() => {
                startLevel(12);
                press(3, 3); // not part of the answer
                let n = 0;
                while (state === 'playing' && n < 40) { showHint(); press(hint[0], hint[1]); n++; }
                return [state, n];
            })).toEqual(['won', 13]);
        });

        test('a new board keeps the shape, the par and is really that hard', async ({ page }) => {
            await open(page);
            for (const n of [1, 3, 6, 7, 10, 12]) {
                const out = await page.evaluate(n => {
                    startLevel(n);
                    const shape = rows => JSON.stringify(rows.map(r => r.map(v => v === null)));
                    const s0 = shape(grid);
                    const deals = [];
                    for (let i = 0; i < 6; i++) {
                        press(0, 0);
                        newBoard();
                        deals.push({
                            same: shape(grid) === s0, moves, par,
                            rows: grid.map(r => r.map(v => (v === null ? '.' : v ? '*' : 'o')).join('')),
                        });
                    }
                    return { par: LEVELS[n - 1].par, deals };
                }, n);
                for (const d of out.deals) {
                    expect(d.same).toBe(true);
                    expect(d.moves).toBe(0);
                    expect(d.par).toBe(out.par);
                    expect(fewestPresses(d.rows)).toBe(out.par);
                }
            }
        });

        test('N deals and R goes back to the dealt board, not the first one', async ({ page }) => {
            await open(page);
            await page.evaluate(() => startLevel(12));
            const g0 = await page.evaluate(() => JSON.stringify(grid));
            await page.keyboard.press('n');
            const g1 = await page.evaluate(() => JSON.stringify(grid));
            expect(g1).not.toBe(g0);
            await page.evaluate(() => press(0, 0));
            await page.keyboard.press('r');
            expect(await page.evaluate(() => JSON.stringify(grid))).toBe(g1);
        });
    });

    test.describe('winning, stars and progress', () => {
        test('the lit board is seen before the overlay comes up', async ({ page }) => {
            await open(page);
            await page.evaluate(() => startLevel(1));
            const now = await page.evaluate(() => { press(1, 1); return [state, overlay.classList.contains('visible')]; });
            expect(now).toEqual(['won', false]);
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toHaveText('Every lamp is lit');
            await expect(page.locator('#overlay-sub')).toContainText('Let there be light');
            await expect(page.locator('#overlay-stars')).toHaveText('★★★');
            await page.keyboard.press('Enter');
            expect(await page.evaluate(() => [state, level, moves])).toEqual(['playing', 2, 0]);
        });

        test('leaving a won board early never brings its overlay up later', async ({ page }) => {
            await open(page);
            await page.evaluate(() => { startLevel(1); press(1, 1); startLevel(2); });
            await page.waitForTimeout(1100);
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });

        test('stars follow presses against par, and a hint costs the third', async ({ page }) => {
            await open(page);
            expect(await page.evaluate(() => [
                starsFor(6, 6, false), starsFor(7, 6, false), starsFor(9, 6, false),
                starsFor(10, 6, false), starsFor(99, 6, false), starsFor(6, 6, true), starsFor(10, 6, true),
            ])).toEqual([3, 2, 2, 1, 1, 2, 1]);
        });

        test('reset does not wash away a used hint', async ({ page }) => {
            await open(page);
            await page.evaluate(() => { startLevel(2); showHint(); resetPuzzle(); });
            await solveIt(page);
            await expect(page.locator('#overlay-stars')).toHaveText('★★☆');
        });

        test('best and stars are kept per board, only improve, and survive a reload', async ({ page }) => {
            await open(page);
            await page.evaluate(() => { startLevel(2); press(0, 0); press(0, 0); });
            await solveIt(page);
            await expect(page.locator('#best')).toHaveText('5');
            await page.evaluate(() => startLevel(2));
            await solveIt(page);
            await expect(page.locator('#best')).toHaveText('3');
            await page.evaluate(() => { startLevel(2); press(0, 0); press(0, 0); });
            await solveIt(page);
            await expect(page.locator('#best')).toHaveText('3');
            await page.reload();
            expect(await page.evaluate(() => [progress.best[1], progress.stars[1]])).toEqual([3, 3]);
            await page.evaluate(() => startLevel(3));
            await expect(page.locator('#best')).toHaveText('—');
        });

        test('coming back carries on from the first unlit board', async ({ page }) => {
            await open(page, cleared(4));
            await expect(page.locator('#btn-start')).toHaveText('Continue');
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => level)).toBe(5);
        });

        test('the twelfth board ends the journey with its own message', async ({ page }) => {
            await open(page, cleared(11));
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => level)).toBe(12);
            await solveIt(page);
            await expect(page.locator('#overlay-title')).toHaveText('All twelve are lit');
            await expect(page.locator('#overlay-score')).toContainText('14 of 36');
            await expect(page.locator('#btn-start')).toHaveText('Choose a board');
            await page.locator('#btn-start').click();
            await expect(page.locator('#levels')).toBeVisible();
        });

        for (const bad of ['not json', 'null', '[]', '{"best":"x","stars":7}', '{"best":[-4,"a",null],"stars":[99,{}]}']) {
            test(`damaged saved progress is ignored: ${bad}`, async ({ page }) => {
                const errors = await open(page, bad);
                await page.locator('#btn-start').click();
                expect(await page.evaluate(() => [state, level, unlocked()])).toEqual(['playing', 1, 1]);
                expect(errors).toEqual([]);
            });
        }

        test('plays on when the browser refuses storage', async ({ page }) => {
            await page.addInitScript(() => {
                Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
            });
            const errors = await open(page);
            await page.locator('#btn-start').click();
            await solveIt(page);
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            expect(errors).toEqual([]);
        });
    });

    test.describe('choosing a board', () => {
        test('lists all twelve, opens the lit ones and the next, locks the rest', async ({ page }) => {
            await open(page, cleared(3));
            await page.locator('#btn-boards').click();
            const b = page.locator('#levels button');
            await expect(b).toHaveCount(12);
            await expect(b.nth(3)).toBeEnabled();
            await expect(b.nth(4)).toBeDisabled();
            await expect(b.nth(0)).toHaveAttribute('aria-label', /Let There Be Light.*1 star/);
            await b.nth(1).click();
            expect(await page.evaluate(() => [state, level])).toEqual(['playing', 2]);
            await expect(page.locator('#levels')).toBeHidden();
        });

        test('opening it mid-board and closing it goes back to the same board', async ({ page }) => {
            await open(page);
            await page.evaluate(() => { startLevel(2); press(0, 0); });
            const g = await page.evaluate(() => JSON.stringify(grid));
            await page.keyboard.press('l');
            await expect(page.locator('#levels')).toBeVisible();
            await page.evaluate(() => press(1, 1)); // covered boards cannot be pressed
            await page.keyboard.press('n');
            await page.keyboard.press('Escape');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
            expect(await page.evaluate(() => [state, moves, JSON.stringify(grid)])).toEqual(['playing', 1, g]);
        });

        test('the tool buttons are off while there is no board in play', async ({ page }) => {
            await open(page);
            for (const id of ['undo', 'hint', 'reset', 'new']) await expect(page.locator(`#btn-${id}`)).toBeDisabled();
            await page.locator('#btn-start').click();
            for (const id of ['hint', 'reset', 'new']) await expect(page.locator(`#btn-${id}`)).toBeEnabled();
        });
    });

    test.describe('fits the window', () => {
        for (const [w, h] of [[1920, 1080], [1280, 720], [1024, 600], [800, 450], [600, 900], [360, 640], [667, 375]]) {
            test(`${w} x ${h}`, async ({ page }) => {
                await page.setViewportSize({ width: w, height: h });
                await open(page, cleared(11));
                await page.evaluate(() => startLevel(12));
                await page.waitForTimeout(300);
                const m = await page.evaluate(() => {
                    const c = canvas.getBoundingClientRect();
                    const tools = document.querySelector('.tools').getBoundingClientRect();
                    return {
                        sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
                        size: c.width, square: Math.abs(c.width - c.height) < 1,
                        toolsIn: tools.bottom <= innerHeight + 0.5 && tools.right <= innerWidth + 0.5 && tools.left >= -0.5,
                        apart: tools.top >= c.bottom - 0.5 || tools.left >= c.right - 0.5,
                    };
                });
                expect(m.sw).toBeLessThanOrEqual(w);
                expect(m.sh).toBeLessThanOrEqual(h);
                expect(m.square).toBe(true);
                expect(m.toolsIn).toBe(true);
                expect(m.apart).toBe(true);
                expect(m.size).toBeGreaterThanOrEqual(Math.min(720, Math.min(w, h) * 0.6));
            });
        }

        test('the overlay text and all twelve board buttons stay inside it', async ({ page }) => {
            for (const [w, h] of [[1280, 720], [360, 640], [667, 375]]) {
                await page.setViewportSize({ width: w, height: h });
                await open(page, cleared(11));
                const over = () => page.evaluate(() => {
                    const o = overlay.getBoundingClientRect();
                    return overlay.scrollHeight > overlay.clientHeight + 1 ||
                        [...overlay.querySelectorAll('h1, p, button')].filter(e => e.offsetParent).some(e => {
                            const r = e.getBoundingClientRect();
                            return r.top < o.top - 1 || r.bottom > o.bottom + 1 || r.left < o.left - 1 || r.right > o.right + 1;
                        });
                });
                await page.waitForTimeout(250);
                expect(await over(), `title at ${w}`).toBe(false);
                await page.evaluate(() => showLevels());
                expect(await over(), `boards at ${w}`).toBe(false);
                await page.evaluate(() => { startLevel(12); for (const [r, c] of solveBoard(grid)) press(r, c); });
                await expect(page.locator('#overlay')).toHaveClass(/visible/);
                expect(await over(), `win at ${w}`).toBe(false);
            }
        });

        test('resizing mid-board keeps the board and clicks stay true', async ({ page }) => {
            await open(page);
            await page.evaluate(() => { startLevel(9); press(3, 3); });
            await page.setViewportSize({ width: 500, height: 620 });
            await page.waitForTimeout(300);
            const p = await lampAt(page, 6, 3);
            const was = await page.evaluate(() => grid[6][3]);
            await page.mouse.click(p.x, p.y);
            expect(await page.evaluate(() => [moves, grid[6][3]])).toEqual([2, !was]);
        });

        test('is drawn at the screen\'s own pixel density', async ({ browser }) => {
            const ctx = await browser.newContext({ deviceScaleFactor: 2, viewport: { width: 800, height: 700 } });
            const page = await ctx.newPage();
            await open(page);
            await page.waitForTimeout(250);
            expect(await page.evaluate(() => canvas.width / canvas.getBoundingClientRect().width)).toBeCloseTo(2, 1);
            await ctx.close();
        });
    });

    test('lit and dark lamps look different on the canvas', async ({ page }) => {
        await open(page);
        await page.evaluate(() => startLevel(1));
        await page.waitForTimeout(500);
        const [lit, dark] = await page.evaluate(() => [[0, 0], [1, 1]].map(([r, c]) => {
            const p = lampCentre(r, c);
            const k = canvas.width / viewSize;
            const d = canvas.getContext('2d').getImageData(p.x * k - 10, p.y * k - 10, 20, 20).data;
            let s = 0;
            for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1];
            return s / (d.length / 4);
        }));
        expect(lit).toBeGreaterThan(dark * 1.8);
    });

    test('screen readers are told what each press did', async ({ page }) => {
        await open(page);
        await page.evaluate(() => { startLevel(2); press(0, 0); });
        await expect(page.locator('#announce')).toContainText(/\d+ of 12 lamps are dark/);
    });
});
