// The twelve stages, the feel of the board, and a regression test for each bug
// found in the polish pass. breastplate-gems.spec.js covers the match-three
// rules through Free Play.
const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const PLAIN = ['01230123', '12301230', '23012301', '30123012', '01230123', '12301230', '23012301', '30123012'];

const ev = (page, fn, arg) => page.evaluate(fn, arg);

/** Lays out a board; "PLAIN" has no line on it and no swap that makes one. */
const layGrid = (page, rows) => ev(page, (rows) => {
    rows.forEach((row, r) => [...row].forEach((ch, c) => { grid[r][c] = Number(ch); }));
    render();
}, rows);

/** PLAIN with one line of three of gem 4 ready: swap (0,2) with (0,3). */
const READY = ['44343123', ...PLAIN.slice(1)];

const cellAt = async (page, r, c) => {
    const b = await page.locator('#canvas').boundingBox();
    return { x: b.x + (c + 0.5) * b.width / 8, y: b.y + (r + 0.5) * b.height / 8 };
};
const clickCell = async (page, r, c) => {
    const p = await cellAt(page, r, c);
    await page.mouse.click(p.x, p.y);
};
const settle = (page) => expect.poll(() => ev(page, () => timeline.length)).toBe(0);

test.beforeEach(async ({ page }) => {
    page.errors = [];
    page.on('pageerror', (e) => page.errors.push(e.message));
    await page.goto(GAME_URL);
});
test.afterEach(async ({ page }) => { expect(page.errors).toEqual([]); });

test.describe('the twelve stages', () => {
    test('are the twelve stones of Exodus 28, in order', async ({ page }) => {
        expect(await ev(page, () => STAGES.map((s) => s.stone))).toEqual([
            'carnelian', 'chrysolite', 'beryl',
            'turquoise', 'lapis lazuli', 'emerald',
            'jacinth', 'agate', 'amethyst',
            'topaz', 'onyx', 'jasper',
        ]);
    });

    test('are all well formed', async ({ page }) => {
        const bad = await ev(page, () => {
            const out = [];
            const pools = [...STAGES.map((s) => s.pool), FREE_POOL];
            for (const pool of pools) {
                if (pool.length < 5 || pool.length > 6) out.push('size ' + pool);
                if (pool.some((n) => !STONES[n])) out.push('unknown stone ' + pool);
                // told apart by shape, not only by colour
                if (new Set(pool.map((n) => STONES[n].cut)).size !== pool.length) out.push('same cut ' + pool);
            }
            STAGES.forEach((s, i) => {
                if (!s.pool.includes(s.stone)) out.push('own stone ' + i);
                for (const n of Object.keys(s.collect || {})) if (!s.pool.includes(n)) out.push('goal ' + i);
                if (!s.collect && !s.score && !s.gold) out.push('no goal ' + i);
                if (s.gold && (s.gold.length !== 8 || s.gold.some((r) => !/^[.12]{8}$/.test(r)))) out.push('gold ' + i);
                if (!(s.moves >= 10)) out.push('moves ' + i);
            });
            return out;
        });
        expect(bad).toEqual([]);
    });

    test('only the first is open at the start', async ({ page }) => {
        const stones = page.locator('#picker button');
        await expect(stones).toHaveCount(12);
        await expect(stones.nth(0)).toBeEnabled();
        await expect(stones.nth(1)).toBeDisabled();
        await expect(page.locator('#pick-name')).toContainText('Carnelian');
    });

    test('Start plays the chosen stage with its moves and goals', async ({ page }) => {
        await page.locator('#btn-start').click();
        const s = await ev(page, () => ({ state, stage, movesLeft, moves: STAGES[0].moves, left: goals.collect.carnelian, want: STAGES[0].collect.carnelian }));
        expect(s).toMatchObject({ state: 'running', stage: 0, movesLeft: s.moves, left: s.want });
        await expect(page.locator('#stage')).toHaveText('1/12');
        await expect(page.locator('#goals .goal')).toHaveCount(1);
        await expect(page.locator('#goals .goal').first()).toContainText(String(s.want));
    });

    test('clearing the wanted stone counts toward the goal', async ({ page }) => {
        await page.locator('#btn-start').click();
        await layGrid(page, READY);
        const r = await ev(page, () => {
            // make the ready line the stage's own stone
            const own = pool.indexOf('carnelian');
            for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
                if (grid[r][c] === 4) grid[r][c] = own; else if (grid[r][c] === own) grid[r][c] = 4;
            }
            const before = goals.collect.carnelian;
            trySwap({ r: 0, c: 2 }, { r: 0, c: 3 });
            return before - goals.collect.carnelian;
        });
        expect(r).toBeGreaterThanOrEqual(3);
    });

    test('a line over a gold setting finishes it, a double one takes two', async ({ page }) => {
        await ev(page, () => { cleared = 2; startStage(2); });
        await layGrid(page, READY);
        const r = await ev(page, () => {
            for (const row of gold) row.fill(0);
            gold[0][0] = 1; gold[0][1] = 2; gold[7][7] = 1;
            trySwap({ r: 0, c: 2 }, { r: 0, c: 3 });
            return [gold[0][0], gold[0][1], gold[7][7], goldLeft()];
        });
        expect(r.slice(0, 2)).toEqual([0, 1]);
        expect(r[3]).toBe(r[1] + r[2]);
    });

    test('meeting every goal wins, pays for spare moves and opens the next', async ({ page }) => {
        await page.locator('#btn-start').click();
        await layGrid(page, READY);
        const r = await ev(page, () => {
            goals.collect.carnelian = 0; movesLeft = 5;
            trySwap({ r: 0, c: 2 }, { r: 0, c: 3 });
            return { state, cleared, score, bonus: 4 * SPARE_POINTS };
        });
        expect(r.state).toBe('over');
        expect(r.cleared).toBe(1);
        expect(r.score).toBeGreaterThanOrEqual(r.bonus + 30);
        await expect(page.locator('#overlay-title')).toHaveText(/carnelian is set/i);
        await expect(page.locator('#btn-start')).toHaveText(/next stage/i);
        await page.reload();
        await expect(page.locator('#picker button').nth(1)).toBeEnabled();
        await expect(page.locator('#picker button').nth(0)).toHaveClass(/set/);
        await expect(page.locator('#pick-name')).toContainText('Chrysolite');
    });

    test('goals met on the very last move still win', async ({ page }) => {
        await page.locator('#btn-start').click();
        await layGrid(page, READY);
        expect(await ev(page, () => {
            goals.collect.carnelian = 0; movesLeft = 1;
            trySwap({ r: 0, c: 2 }, { r: 0, c: 3 });
            return cleared;
        })).toBe(1);
    });

    test('running out of moves offers the same stage again', async ({ page }) => {
        await page.locator('#btn-start').click();
        await layGrid(page, READY);
        await ev(page, () => { goals.collect.carnelian = 99; movesLeft = 1; trySwap({ r: 0, c: 2 }, { r: 0, c: 3 }); });
        await expect(page.locator('#overlay-title')).toHaveText(/out of moves/i);
        await expect(page.locator('#btn-start')).toHaveText(/try again/i);
        await page.locator('#btn-start').click();
        expect(await ev(page, () => [stage, state, cleared])).toEqual([0, 'running', 0]);
    });

    test('finishing the twelfth completes the breastplate', async ({ page }) => {
        await ev(page, () => { cleared = 11; startStage(11); winStage(); });
        await expect(page.locator('#overlay-title')).toHaveText(/breastplate is finished/i);
        await expect(page.locator('#overlay-sub')).toContainText('Exodus 28:29');
        await expect(page.locator('#picker .set')).toHaveCount(12);
    });

    test('an earlier stage can be replayed without losing progress', async ({ page }) => {
        await ev(page, () => localStorage.setItem('breastplate-gems-progress', JSON.stringify({ cleared: 4, bests: [] })));
        await page.reload();
        await page.locator('#picker button').nth(1).click();
        await page.locator('#btn-start').click();
        expect(await ev(page, () => { const s = stage; winStage(); return [s, cleared]; })).toEqual([1, 4]);
    });

    test('Free Play is the original game: 25 moves and no goals', async ({ page }) => {
        await page.locator('#btn-free').click();
        expect(await ev(page, () => [stage, movesLeft])).toEqual([null, 25]);
        await expect(page.locator('#stage')).toHaveText('Free');
        await expect(page.locator('#goals .goal')).toHaveCount(0);
    });

    test('stage scores do not touch the Free Play best', async ({ page }) => {
        await ev(page, () => { startStage(0); score = 5000; winStage(); });
        expect(await ev(page, () => localStorage.getItem('gemmatch-best'))).toBeNull();
        expect(await ev(page, () => JSON.parse(localStorage.getItem('breastplate-gems-progress')).bests[0])).toBeGreaterThanOrEqual(5000);
    });

    test('every stage deals a playable board with no lines on it', async ({ page }) => {
        const bad = await ev(page, () => {
            cleared = 11;
            const out = [];
            for (let i = 0; i < 12; i++) for (let k = 0; k < 10; k++) {
                startStage(i);
                if (findMatches().size || !hasAvailableMove()) out.push(i);
                if (grid.flat().some((t) => t < 0 || t >= STAGES[i].pool.length)) out.push('type ' + i);
            }
            return out;
        });
        expect(bad).toEqual([]);
    });
});

test.describe('rules', () => {
    test('a line of four costs no move', async ({ page }) => {
        await page.locator('#btn-free').click();
        await layGrid(page, ['44343123', '12402301', ...PLAIN.slice(2)]);
        // row 0 becomes 4 4 3 4: bringing the 4 up from below makes a line of four
        const spent = await ev(page, () => {
            grid[0][3] = 4; grid[0][2] = 3;
            const before = movesLeft;
            trySwap({ r: 0, c: 2 }, { r: 1, c: 2 });
            return before - movesLeft;
        });
        expect(spent).toBe(0);
        await expect(page.locator('#message')).toContainText(/free/i);
    });

    test('a board with no swap left is shuffled, and says so', async ({ page }) => {
        await page.locator('#btn-free').click();
        await ev(page, () => {
            const real = hasAvailableMove;
            let first = true;
            window.hasAvailableMove = () => (first ? (first = false) : real());
        });
        await layGrid(page, READY);
        await ev(page, () => trySwap({ r: 0, c: 2 }, { r: 0, c: 3 }));
        await expect(page.locator('#message')).toContainText(/shuffled/i);
        expect(await ev(page, () => hasAvailableMove())).toBe(true);
    });

    test('the hint is always a swap that works', async ({ page }) => {
        const bad = await ev(page, () => {
            cleared = 11;
            let bad = 0;
            for (let i = 0; i < 12; i++) {
                startStage(i);
                const h = findHint();
                if (!h || !trySwap(h.a, h.b)) bad++;
            }
            return bad;
        });
        expect(bad).toBe(0);
        await ev(page, () => startStage(0));
        await page.locator('#btn-hint').click();
        expect(await ev(page, () => hint !== null)).toBe(true);
        expect(await ev(page, () => movesLeft === STAGES[0].moves)).toBe(true);
    });
});

test.describe('the board in motion', () => {
    test('a swap, its clears and falls are played, then the board is still', async ({ page }) => {
        await page.locator('#btn-free').click();
        await layGrid(page, READY);
        const kinds = await ev(page, () => { trySwap({ r: 0, c: 2 }, { r: 0, c: 3 }); return timeline.map((p) => p.kind); });
        expect(kinds.slice(0, 3)).toEqual(['swap', 'clear', 'fall']);
        await settle(page);
    });

    test('a click while stones are still clearing is not taken for the new board', async ({ page }) => {
        await page.locator('#btn-free').click();
        await layGrid(page, READY);
        expect(await ev(page, () => {
            trySwap({ r: 0, c: 2 }, { r: 0, c: 3 });
            chooseCell({ r: 5, c: 5 });
            return selected;
        })).toBeNull();
    });

    test('the result waits for the last stones to land', async ({ page }) => {
        await page.locator('#btn-free').click();
        await layGrid(page, READY);
        const shownAtOnce = await ev(page, () => {
            movesLeft = 1; trySwap({ r: 0, c: 2 }, { r: 0, c: 3 });
            return overlay.classList.contains('visible');
        });
        expect(shownAtOnce).toBe(false);
        await expect(page.locator('#overlay')).toHaveClass(/visible/);
    });

    test('reduced motion skips the animation', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.locator('#btn-free').click();
        await layGrid(page, READY);
        expect(await ev(page, () => { trySwap({ r: 0, c: 2 }, { r: 0, c: 3 }); return timeline.length; })).toBe(0);
    });

    test('dragging a gem onto its neighbour swaps them', async ({ page }) => {
        await page.locator('#btn-free').click();
        await layGrid(page, READY);
        const a = await cellAt(page, 0, 2);
        const b = await cellAt(page, 0, 3);
        await page.mouse.move(a.x, a.y);
        await page.mouse.down();
        await page.mouse.move(b.x, b.y, { steps: 5 });
        await page.mouse.up();
        expect(await ev(page, () => [score > 0, selected])).toEqual([true, null]);
    });

    test('dragging off the edge of the board does nothing', async ({ page }) => {
        await page.locator('#btn-free').click();
        const a = await cellAt(page, 0, 0);
        await page.mouse.move(a.x, a.y);
        await page.mouse.down();
        await page.mouse.move(a.x - 80, a.y, { steps: 5 });
        await page.mouse.up();
        expect(await ev(page, () => [movesLeft, selected])).toEqual([25, null]);
    });
});

test.describe('keyboard and menu', () => {
    test('Enter starts, arrows and Space swap', async ({ page }) => {
        await page.waitForTimeout(550);
        await page.keyboard.press('Enter');
        expect(await ev(page, () => [state, stage])).toEqual(['running', 0]);
        await layGrid(page, READY);
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press(' ');
        expect(await ev(page, () => selected)).toEqual({ r: 0, c: 2 });
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press(' ');
        expect(await ev(page, () => score)).toBeGreaterThan(0);
    });

    test('Menu holds the game and Keep Playing returns to it', async ({ page }) => {
        await page.locator('#btn-start').click();
        const before = await ev(page, () => JSON.stringify(grid));
        await page.locator('#btn-menu').click();
        expect(await ev(page, () => state)).toBe('paused');
        await expect(page.locator('#btn-resume')).toBeVisible();
        await page.locator('#btn-resume').click();
        expect(await ev(page, () => state)).toBe('running');
        expect(await ev(page, () => JSON.stringify(grid))).toBe(before);
        await page.keyboard.press('Escape');
        expect(await ev(page, () => state)).toBe('paused');
        await page.keyboard.press('Escape');
        expect(await ev(page, () => state)).toBe('running');
    });
});

test.describe('bugs fixed', () => {
    test('equalling the best is not called a new best', async ({ page }) => {
        await ev(page, () => localStorage.setItem('gemmatch-best', '500'));
        await page.reload();
        await ev(page, () => { startFree(); score = 500; movesLeft = 0; endGame(); });
        await expect(page.locator('#overlay-sub')).not.toContainText(/new best/i);
        await ev(page, () => { startFree(); score = 501; movesLeft = 0; endGame(); });
        await expect(page.locator('#overlay-sub')).toContainText(/new best/i);
    });

    test('scoring nothing is not called a new best', async ({ page }) => {
        await ev(page, () => { startFree(); movesLeft = 0; endGame(); });
        await expect(page.locator('#overlay-sub')).not.toContainText(/new best/i);
    });

    test('the outermost pixels of the board still belong to a gem', async ({ page }) => {
        await page.locator('#btn-free').click();
        expect(await ev(page, () => {
            const b = canvas.getBoundingClientRect();
            return [pickCell(b.right - 0.5, b.bottom - 0.5), pickCell(b.left + 0.5, b.top + 0.5)];
        })).toEqual([{ r: 7, c: 7 }, { r: 0, c: 0 }]);
    });

    test('the game loads and plays when storage is blocked', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await page.reload();
        await page.locator('#btn-start').click();
        await ev(page, () => winStage());
        await expect(page.locator('#overlay-title')).toHaveText(/is set/i);
    });

    test('damaged saves are ignored', async ({ page }) => {
        for (const bad of ['{oops', 'null', '{"cleared":99,"bests":7}', '{"cleared":"x"}']) {
            await ev(page, (bad) => {
                localStorage.setItem('gemmatch-best', 'abc');
                localStorage.setItem('breastplate-gems-progress', bad);
            }, bad);
            await page.reload();
            const s = await ev(page, () => ({ best, cleared, bests: Array.isArray(bests) }));
            expect(s).toMatchObject({ best: 0, bests: true });
            expect(s.cleared).toBeGreaterThanOrEqual(0);
            expect(s.cleared).toBeLessThanOrEqual(12);
        }
    });

    test('a held Space does not flick the selection on and off', async ({ page }) => {
        await page.locator('#btn-free').click();
        await page.keyboard.down(' ');
        await page.keyboard.down(' ');
        await page.keyboard.down(' ');
        await page.keyboard.up(' ');
        expect(await ev(page, () => selected)).toEqual({ r: 0, c: 0 });
    });

    test('mashing Space on the last move does not skip the result', async ({ page }) => {
        await page.locator('#btn-free').click();
        await ev(page, () => { movesLeft = 0; endGame(); });
        await page.keyboard.press(' ');
        await page.keyboard.press(' ');
        expect(await ev(page, () => state)).toBe('over');
        await page.waitForTimeout(600);
        await page.keyboard.press(' ');
        expect(await ev(page, () => state)).toBe('running');
    });

    test('the hidden menu cannot be reached with Tab', async ({ page }) => {
        await page.locator('#btn-start').click();
        await expect(page.locator('#btn-free')).toBeHidden();
        for (let i = 0; i < 8; i++) {
            await page.keyboard.press('Tab');
            expect(await ev(page, () => overlay.contains(document.activeElement))).toBe(false);
        }
    });
});

test.describe('fits any window', () => {
    for (const [w, h] of [[1920, 1080], [1280, 720], [1024, 600], [768, 1024], [700, 420], [360, 640], [320, 568]]) {
        test(`${w}x${h}`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            const measure = () => ev(page, () => {
                const b = canvas.getBoundingClientRect();
                const el = document.documentElement;
                const panel = overlay.scrollHeight - overlay.clientHeight;
                return { sw: el.scrollWidth, sh: el.scrollHeight, l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, panel };
            });
            await expect.poll(async () => (await measure()).sh).toBeLessThanOrEqual(h);
            const menu = await measure();
            expect(menu.panel).toBeLessThanOrEqual(0); // the whole menu shows without scrolling
            await page.locator('#btn-start').click();
            const m = await measure();
            expect(m.sw).toBeLessThanOrEqual(w);
            expect(m.sh).toBeLessThanOrEqual(h);
            expect(Math.min(m.l, m.t)).toBeGreaterThanOrEqual(0);
            expect(m.r).toBeLessThanOrEqual(w);
            expect(m.b).toBeLessThanOrEqual(h);
            expect(m.w).toBeGreaterThan(Math.min(w, h) * 0.6);
            await clickCell(page, 7, 6);
            expect(await ev(page, () => selected)).toEqual({ r: 7, c: 6 });
        });
    }
});
