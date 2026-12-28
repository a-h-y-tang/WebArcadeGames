const { test, expect } = require('@playwright/test');
const { gameUrl } = require('../../shared/test-helpers/touch');

const URL_ = gameUrl('SameGame');
const text = (page, id) => page.locator('#' + id).innerText();

/** Puts a small position on the board. Rows are strings: digits are crops, dots are gaps. */
function setBoard(page, rows) {
    return page.evaluate(rows => {
        board = rows.map(row => [...row].map(ch => (ch === '.' ? null : Number(ch))));
        refresh();
    }, rows);
}

/** Clicks the middle of a cell with the real mouse. */
async function clickCell(page, r, c) {
    const p = await page.evaluate(([r, c]) => {
        const box = canvas.getBoundingClientRect();
        const q = cellCentre(r, c);
        return { x: box.left + q.x, y: box.top + q.y };
    }, [r, c]);
    await page.mouse.click(p.x, p.y);
}

/** Plays the deal's own way through, one pick at a time. */
function playPlan(page) {
    return page.evaluate(() => { for (const [r, c] of deal.plan) gather(r, c); });
}

test.beforeEach(async ({ page }) => {
    page.errors = [];
    page.on('pageerror', e => page.errors.push(e.message));
    await page.goto(URL_);
});
test.afterEach(async ({ page }) => { expect(page.errors).toEqual([]); });

test.describe('rules', () => {
    const parse = `(rows => rows.map(row => [...row].map(ch => (ch === '.' ? null : Number(ch)))))`;
    const show = `(b => b.map(row => row.map(v => (v === null ? '.' : v)).join('')))`;

    test('a heap is the touching crops of one kind, not counting corners', async ({ page }) => {
        const n = await page.evaluate(`(() => { const b = ${parse}(['110', '012', '201']);
            return [groupAt(b, 0, 0).length, groupAt(b, 2, 2).length, groupAt(b, 1, 0).length, groupAt(b, 9, 9).length]; })()`);
        expect(n).toEqual([3, 1, 1, 0]);
    });

    test('crops above a gap fall, in order', async ({ page }) => {
        const b = await page.evaluate(`${show}(pick(${parse}(['20', '11', '11', '32']), 2, 0).board)`);
        expect(b).toEqual(['..', '..', '20', '32']);
    });

    test('an empty column closes up to the left', async ({ page }) => {
        const b = await page.evaluate(`${show}(pick(${parse}(['210', '312']), 0, 1).board)`);
        expect(b).toEqual(['20.', '32.']);
    });

    test('a lone crop or a gap cannot be picked, and the board given is not changed', async ({ page }) => {
        const r = await page.evaluate(`(() => { const b = ${parse}(['.0', '11']);
            const out = [pick(b, 0, 1), pick(b, 0, 0), pick(b, -1, 5)]; pick(b, 1, 0); return [out, ${show}(b)]; })()`);
        expect(r).toEqual([[null, null, null], ['.0', '11']]);
    });

    test('bigger heaps are worth disproportionately more', async ({ page }) => {
        expect(await page.evaluate(() => [2, 3, 4, 5, 10].map(pointsFor))).toEqual([2, 6, 12, 20, 90]);
    });

    test('stars go by what is left, and a hint costs the third', async ({ page }) => {
        expect(await page.evaluate(() => [
            starsFor(0, 8, false), starsFor(1, 8, false), starsFor(4, 8, false), starsFor(5, 8, false),
            starsFor(8, 8, false), starsFor(9, 8, false), starsFor(0, 8, true),
        ])).toEqual([3, 2, 2, 1, 1, 0, 2]);
    });
});

test.describe('the twelve harvests', () => {
    // A second, separate set of rules, so the plans are not checked by the code that made them.
    function replay(board, plan) {
        let cols = board[0].map((_, c) => board.map(row => row[c]).reverse()); // bottom first
        const rows = board.length;
        for (const [r, c] of plan) {
            const kind = cols[c] && cols[c][rows - 1 - r];
            if (kind === undefined || kind === null) return -1;
            const todo = [[c, rows - 1 - r]];
            const seen = new Set();
            while (todo.length) {
                const [x, y] = todo.pop();
                if (seen.has(x + ',' + y) || !cols[x] || cols[x][y] !== kind) continue;
                seen.add(x + ',' + y);
                todo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
            }
            if (seen.size < 2) return -1;
            cols = cols.map((col, x) => col.filter((_, y) => !seen.has(x + ',' + y))).filter(col => col.length);
        }
        return cols.reduce((n, col) => n + col.length, 0);
    }

    test('there are twelve, each named, with a verse, and they grow', async ({ page }) => {
        const s = await page.evaluate(() => STAGES);
        expect(s).toHaveLength(12);
        expect(new Set(s.map(x => x.name)).size).toBe(12);
        for (const x of s) {
            expect(x.ref).toMatch(/^[1-3]?\s?[A-Z][a-z]+ \d+:\d+$/);
            expect(x.verse.length).toBeGreaterThan(10);
            expect(Math.max(x.rows, x.cols)).toBeLessThanOrEqual(10);
        }
        expect(s[11].rows * s[11].cols).toBeGreaterThan(s[0].rows * s[0].cols * 3);
        expect(s[11].kinds).toBeGreaterThan(s[0].kinds);
    });

    test('every one starts full, uses all its crops, and can be gathered to the last', async ({ page }) => {
        const all = await page.evaluate(() => STAGES.map(s => ({ s, d: dealHarvest(s, s.seed) })));
        for (const { s, d } of all) {
            expect(d.board).toHaveLength(s.rows);
            expect(d.board.flat()).toHaveLength(s.rows * s.cols);
            expect(new Set(d.board.flat())).toEqual(new Set([...Array(s.kinds).keys()]));
            expect(replay(d.board, d.plan), s.name).toBe(0);
        }
    });

    test('the same seed gives the same board; fifty other deals can all be cleared too', async ({ page }) => {
        const [same, deals] = await page.evaluate(() => [
            JSON.stringify(dealHarvest(STAGES[6], 5)) === JSON.stringify(dealHarvest(STAGES[6], 5)),
            Array.from({ length: 50 }, (_, i) => dealHarvest(STAGES[i % 12], 1000 + i)),
        ]);
        expect(same).toBe(true);
        for (const d of deals) expect(replay(d.board, d.plan)).toBe(0);
    });

    test('the route finder agrees with the separate rules', async ({ page }) => {
        const r = await page.evaluate(() => {
            const d = dealHarvest(STAGES[5], 77);
            return { board: d.board, plan: findRoute(d.board) };
        });
        expect(r.plan).not.toBeNull();
        expect(replay(r.board, r.plan)).toBe(0);
        // One crop on its own can never be gathered.
        expect(await page.evaluate(() => findRoute([[null, null], [0, 1]]))).toBeNull();
    });
});

test.describe('playing', () => {
    test('opens on a title with a verse, and Begin starts harvest 1', async ({ page }) => {
        await expect(page.locator('#overlay-title')).toHaveText('Harvest Heaps');
        expect(await text(page, 'overlay-score')).toMatch(/Proverbs\s3:9/);
        expect(await page.evaluate(() => state)).toBe('idle');
        await page.locator('#btn-start').click();
        await expect(page.locator('#overlay')).toBeHidden();
        expect(await text(page, 'level')).toBe('1 / 12');
    });

    test('a click gathers the heap under the mouse and scores it', async ({ page }) => {
        await page.locator('#btn-start').click();
        await setBoard(page, ['...', '110', '102']);
        await clickCell(page, 1, 0);
        expect(await page.evaluate(() => countLeft(board))).toBe(3);
        expect(await text(page, 'score')).toBe('6');
        expect(await text(page, 'left')).toBe('3');
    });

    test('hovering shows what the heap is worth; a lone crop shows nothing', async ({ page }) => {
        await page.locator('#btn-start').click();
        await setBoard(page, ['...', '110', '102']);
        const at = async (r, c) => {
            const p = await page.evaluate(([r, c]) => {
                const b = canvas.getBoundingClientRect(); const q = cellCentre(r, c);
                return [b.left + q.x, b.top + q.y];
            }, [r, c]);
            await page.mouse.move(p[0], p[1]);
            return page.evaluate(() => previewPoints());
        };
        expect(await at(1, 0)).toBe(6);
        expect(await at(2, 2)).toBe(0);
    });

    test('undo gives back the crops and the score, all the way to the start', async ({ page }) => {
        await page.locator('#btn-start').click();
        const start = await page.evaluate(() => JSON.stringify(board));
        await expect(page.locator('#btn-undo')).toBeDisabled();
        await page.evaluate(() => { gather(...deal.plan[0]); gather(...deal.plan[1]); });
        await page.locator('#btn-undo').click();
        await page.locator('#btn-undo').click();
        expect(await page.evaluate(() => JSON.stringify(board))).toBe(start);
        expect(await text(page, 'score')).toBe('0');
        await expect(page.locator('#btn-undo')).toBeDisabled();
    });

    test('gathering everything earns the bonus and three stars, and opens the next', async ({ page }) => {
        await page.locator('#btn-start').click();
        await playPlan(page);
        expect(await page.evaluate(() => score)).toBeGreaterThan(1000);
        await expect(page.locator('#overlay-stars')).toHaveText('★★★');
        await expect(page.locator('#overlay-score')).toContainText('Genesis 2:9');
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, stage])).toEqual(['playing', 2]);
    });

    test('the board is seen settling before the message covers it', async ({ page }) => {
        await page.locator('#btn-start').click();
        await playPlan(page);
        await expect(page.locator('#overlay')).toBeHidden({ timeout: 100 });
        await expect(page.locator('#overlay')).toBeVisible();
    });

    test('too much left over: the next stays shut, and the last pick can be taken back', async ({ page }) => {
        await page.locator('#btn-start').click();
        await setBoard(page, ['22101', '01010', '10101', '01010', '10101']);
        await page.evaluate(() => gather(0, 0));
        await expect(page.locator('#overlay-title')).toHaveText('Some is left in the field');
        expect(await page.evaluate(() => unlocked())).toBe(1);
        await page.locator('#btn-again').click();
        await expect(page.locator('#overlay')).toBeHidden();
        expect(await page.evaluate(() => [state, countLeft(board), score])).toEqual(['playing', 25, 0]);
    });

    test('a few left over is enough to go on, for fewer stars', async ({ page }) => {
        await page.locator('#btn-start').click();
        await setBoard(page, ['.....', '.....', '.....', '11...', '01...']);
        await page.evaluate(() => gather(3, 0));
        await expect(page.locator('#overlay-stars')).toHaveText('★★☆');
        expect(await page.evaluate(() => [unlocked(), score])).toEqual([2, 6]);
    });

    test('undo works from the end, even while the message is still on its way', async ({ page }) => {
        await page.locator('#btn-start').click();
        await playPlan(page);
        await page.evaluate(() => undo());
        await page.waitForTimeout(900);
        await expect(page.locator('#overlay')).toBeHidden();
        expect(await page.evaluate(() => state)).toBe('playing');
    });

    test('reset gives the same board back, new gives another', async ({ page }) => {
        await page.locator('#btn-start').click();
        const start = await page.evaluate(() => JSON.stringify(board));
        await page.evaluate(() => gather(...deal.plan[0]));
        await page.locator('#btn-reset').click();
        expect(await page.evaluate(() => JSON.stringify(board))).toBe(start);
        await page.locator('#btn-new').click();
        expect(await page.evaluate(() => JSON.stringify(board))).not.toBe(start);
    });
});

test.describe('hints', () => {
    test('following hints from the start gathers every harvest', async ({ page }) => {
        const left = await page.evaluate(() => STAGES.map((_, i) => {
            startStage(i + 1);
            while (state === 'playing') { showHint(); if (!hint) return 'no hint'; gather(...hint); }
            return countLeft(board);
        }));
        expect(left).toEqual(Array(12).fill(0));
    });

    test('a hint is still right after leaving the known way', async ({ page }) => {
        const left = await page.evaluate(() => {
            startStage(4);
            // Any legal first pick that is not the planned one.
            const planned = JSON.stringify(groupAt(board, ...deal.plan[0]).sort());
            outer: for (let r = 0; r < board.length; r++) for (let c = 0; c < board[0].length; c++) {
                const g = groupAt(board, r, c);
                if (g.length > 1 && JSON.stringify(g.sort()) !== planned) { gather(r, c); break outer; }
            }
            while (state === 'playing') { showHint(); if (!hint) return 'no hint'; gather(...hint); }
            return countLeft(board);
        });
        expect(left).toBe(0);
    });

    test('when nothing can be done it says so, and costs nothing', async ({ page }) => {
        await page.locator('#btn-start').click();
        await setBoard(page, ['...', '112', '110']);
        await page.locator('#btn-hint').click();
        await expect(page.locator('#board-name')).toContainText('Undo');
        expect(await page.evaluate(() => [hint, hinted])).toEqual([null, false]);
    });

    test('a hinted harvest gets two stars at most, reset does not lift that, new does', async ({ page }) => {
        await page.locator('#btn-start').click();
        await page.keyboard.press('h');
        await page.keyboard.press('r');
        expect(await page.evaluate(() => hinted)).toBe(true);
        await playPlan(page);
        await expect(page.locator('#overlay-stars')).toHaveText('★★☆');
        await expect(page.locator('#overlay-sub')).toContainText('hint');
        await page.evaluate(() => { startStage(1); showHint(); newDeal(); });
        expect(await page.evaluate(() => hinted)).toBe(false);
    });
});

test.describe('keyboard', () => {
    test('a harvest can be picked with the arrows and Enter', async ({ page }) => {
        await page.keyboard.press('Enter');
        await setBoard(page, ['...', '110', '102']);
        await page.keyboard.press('ArrowRight'); // only shows the marker
        await page.evaluate(() => { cursor.r = 2; cursor.c = 1; });
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('ArrowUp');
        await page.keyboard.press('Enter');
        expect(await page.evaluate(() => countLeft(board))).toBe(3);
    });

    test('the marker stays on the crops when the board shrinks', async ({ page }) => {
        await page.keyboard.press('Enter');
        await setBoard(page, ['022', '101', '020']);
        await page.evaluate(() => { cursor = { r: 0, c: 2, shown: true }; gather(0, 2); });
        expect(await page.evaluate(() => board[cursor.r][cursor.c])).not.toBeNull();
    });

    test('U, H, R, N and L work; browser shortcuts and stray keys do nothing', async ({ page }) => {
        await page.keyboard.press('Shift');
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('x');
        expect(await page.evaluate(() => state)).toBe('idle');
        await page.keyboard.press(' ');
        expect(await page.evaluate(() => state)).toBe('playing');
        const start = await page.evaluate(() => JSON.stringify(board));
        await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', ctrlKey: true })));
        expect(await page.evaluate(() => JSON.stringify(board))).toBe(start);
        await page.evaluate(() => gather(...deal.plan[0]));
        await page.keyboard.press('u');
        expect(await page.evaluate(() => JSON.stringify(board))).toBe(start);
        await page.keyboard.press('l');
        await expect(page.locator('#levels')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.locator('#overlay')).toBeHidden();
    });
});

test.describe('progress', () => {
    test('is kept after a reload, and the list opens only what has been reached', async ({ page }) => {
        await page.locator('#btn-start').click();
        await playPlan(page);
        const best = await page.evaluate(() => score);
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Continue');
        expect(await text(page, 'level')).toBe('2 / 12');
        await page.locator('#btn-start').click();
        await page.locator('#btn-stages').click();
        const buttons = page.locator('#levels button');
        await expect(buttons).toHaveCount(12);
        await expect(buttons.nth(1)).toBeEnabled();
        await expect(buttons.nth(2)).toBeDisabled();
        await buttons.nth(0).click();
        expect(await text(page, 'best')).toBe(String(best));
    });

    test('a worse result never replaces a better one', async ({ page }) => {
        await page.locator('#btn-start').click();
        await playPlan(page);
        const before = await page.evaluate(() => JSON.stringify(progress));
        await page.evaluate(() => {
            startStage(1);
            board = [[null, null], [1, 1], [0, 1]];
            gather(1, 0);
        });
        expect(await page.evaluate(() => JSON.stringify(progress))).toBe(before);
    });

    test('damaged saves are ignored', async ({ page }) => {
        for (const bad of ['{', 'null', '[]', '{"best":[-4,"x"],"stars":[9,null]}', '{"best":7}']) {
            await page.evaluate(v => localStorage.setItem(SAVE_KEY, v), bad);
            await page.reload();
            expect(await page.evaluate(() => unlocked()), bad).toBe(1);
        }
    });

    test('the game runs where the browser blocks storage', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await page.reload();
        await page.locator('#btn-start').click();
        await playPlan(page);
        await expect(page.locator('#overlay-stars')).toHaveText('★★★');
    });

    test('after the twelfth, the ending leads to the list', async ({ page }) => {
        await page.evaluate(() => {
            progress.stars.fill(3); progress.best.fill(5);
            startStage(12);
        });
        await playPlan(page);
        await expect(page.locator('#overlay-score')).toContainText('Revelation 22:2');
        await page.locator('#btn-start').click();
        await expect(page.locator('#levels')).toBeVisible();
    });
});

test.describe('fitting the window', () => {
    for (const [w, h] of [[1280, 720], [1920, 1080], [800, 600], [375, 667], [844, 390], [320, 568]]) {
        test(`everything fits in ${w}×${h}`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            await page.waitForTimeout(250);
            for (const view of ['title', 'board', 'list', 'short', 'done']) {
                await page.evaluate(view => {
                    if (view === 'title') return;
                    startStage(8); // the longest verses are here and at 10
                    if (view === 'list') showStages();
                    if (view === 'short') { gather(...deal.plan[0]); state = 'done'; showEnd(); }
                    if (view === 'done') {
                        startStage(10);
                        gather(...deal.plan[0]);
                        board = board.map((row, r) => row.map((v, c) => (r === 8 && c === 0 ? v : null)));
                        state = 'done';
                        showEnd();
                    }
                }, view);
                const m = await page.evaluate(() => {
                    const boxes = ['canvas', '.hud', '.tools'].map(s => document.querySelector(s).getBoundingClientRect());
                    const inner = [...document.querySelectorAll('#overlay.visible > *')].filter(e => e.offsetParent)
                        .map(e => e.getBoundingClientRect());
                    const st = document.querySelector('.stage').getBoundingClientRect();
                    return {
                        x: Math.max(...boxes.map(b => b.right)), y: Math.max(...boxes.map(b => b.bottom)),
                        top: Math.min(...boxes.map(b => b.top)),
                        spill: inner.some(b => b.top < st.top - 1 || b.bottom > st.bottom + 1),
                        scroll: document.documentElement.scrollHeight - innerHeight,
                    };
                });
                expect(m.x).toBeLessThanOrEqual(w);
                expect(m.y).toBeLessThanOrEqual(h);
                expect(m.top).toBeGreaterThanOrEqual(0);
                expect(m.scroll).toBeLessThanOrEqual(0);
                expect(m.spill, view).toBe(false);
            }
        });
    }

    test('clicks still land after the window changes size', async ({ page }) => {
        await page.locator('#btn-start').click();
        await page.setViewportSize({ width: 500, height: 900 });
        await page.waitForTimeout(250);
        await setBoard(page, ['...', '110', '102']);
        await clickCell(page, 1, 0);
        expect(await text(page, 'left')).toBe('3');
    });
});
