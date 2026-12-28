const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

/** Two players at an exact position, so the rules can be checked without a computer reply. */
async function setPosition(page, foxRC, houndsRC, side = 'fox', you = 'both') {
    await page.evaluate(({ f, h, side, you }) => {
        startFree(you, 'perfect');
        cancelReply();
        fox = { r: f[0], c: f[1] };
        hounds = h.map(([r, c]) => ({ r, c }));
        turn = side;
        selected = null;
        render();
    }, { f: foxRC, h: houndsRC, side, you });
}

const snapshot = page => page.evaluate(() => JSON.stringify([fox, hounds, turn, state]));
const move = (page, from, to) => page.evaluate(([a, b]) => tryMove({ r: a[0], c: a[1] }, { r: b[0], c: b[1] }), [from, to]);

async function clickCell(page, r, c) {
    const p = await page.evaluate(([r, c]) => cellCentre(r, c), [r, c]);
    await page.locator('#canvas').click({ position: p });
}

/** Plays the solver's move for the player until the game is over. The computer replies at once. */
async function playOut(page) {
    await page.evaluate(() => {
        cancelReply();
        for (let i = 0; state === 'playing' && i < 200; i++) {
            if (turn === you) { const m = bestMove(position()); tryMove(m.from, m.to); } else reply();
            cancelReply();
        }
    });
}

test.beforeEach(async ({ page }) => {
    page.errors = [];
    page.on('pageerror', e => page.errors.push(e.message));
    await page.goto(GAME_URL);
});
test.afterEach(async ({ page }) => { expect(page.errors).toEqual([]); });

test.describe('the rules', () => {
    test('four hounds on the top row, the fox at the bottom, all on dark squares, fox first', async ({ page }) => {
        const p = await page.evaluate(() => startPosition());
        expect(p.hounds).toEqual([1, 3, 5, 7].map(c => ({ r: 0, c })));
        expect(p.fox).toEqual({ r: 7, c: 4 });
        expect(p.turn).toBe('fox');
        for (const s of [p.fox, ...p.hounds]) expect((s.r + s.c) % 2).toBe(1);
    });

    test('the fox steps one square any way diagonally', async ({ page }) => {
        await setPosition(page, [4, 3], [[0, 1], [0, 3], [0, 5], [0, 7]]);
        expect(await page.evaluate(() => legalMovesFrom(4, 3).map(m => [m.r, m.c]).sort())).toEqual([[3, 2], [3, 4], [5, 2], [5, 4]]);
        await setPosition(page, [7, 0], [[0, 1], [0, 3], [0, 5], [0, 7]]);
        expect(await page.evaluate(() => legalMovesFrom(7, 0))).toEqual([{ r: 6, c: 1 }]);
    });

    test('a hound only steps forward, and nobody steps onto a taken square', async ({ page }) => {
        await setPosition(page, [4, 1], [[3, 2], [4, 3], [0, 5], [0, 7]], 'hounds');
        expect(await page.evaluate(() => legalMovesFrom(3, 2))).toEqual([]);
        expect(await page.evaluate(() => legalMovesFrom(4, 3).map(m => [m.r, m.c]).sort())).toEqual([[5, 2], [5, 4]]);
        expect(await move(page, [4, 3], [3, 4])).toBe(false);
    });

    test('a move passes the turn; an illegal one or the wrong side changes nothing', async ({ page }) => {
        await setPosition(page, [7, 4], [[0, 1], [0, 3], [0, 5], [0, 7]]);
        const before = await snapshot(page);
        expect(await move(page, [7, 4], [5, 4])).toBe(false);
        expect(await move(page, [0, 1], [1, 0])).toBe(false);
        expect(await snapshot(page)).toBe(before);
        expect(await move(page, [7, 4], [6, 3])).toBe(true);
        expect(await page.evaluate(() => [fox.r, fox.c, turn])).toEqual([6, 3, 'hounds']);
    });

    test('the fox wins by reaching the top row', async ({ page }) => {
        await setPosition(page, [1, 2], [[0, 1], [4, 3], [4, 5], [4, 7]]);
        expect(await move(page, [1, 2], [0, 3])).toBe(true);
        expect(await page.evaluate(() => state)).toBe('fox');
    });

    test('the fox wins as soon as no hound can get in front of it', async ({ page }) => {
        await setPosition(page, [5, 2], [[4, 3], [4, 5], [5, 6], [6, 7]]);
        await move(page, [5, 2], [4, 1]);
        expect(await page.evaluate(() => state)).toBe('fox');
        // The last hound can also give it away by stepping down level with the fox.
        await setPosition(page, [4, 1], [[3, 4], [4, 5], [5, 6], [6, 7]], 'hounds');
        await move(page, [3, 4], [4, 3]);
        expect(await page.evaluate(() => state)).toBe('fox');
    });

    test('a fox with no move has been caught', async ({ page }) => {
        await setPosition(page, [7, 0], [[5, 2], [0, 3], [0, 5], [0, 7]], 'hounds');
        await move(page, [5, 2], [6, 1]);
        expect(await page.evaluate(() => state)).toBe('hounds');
    });

    test('hounds with no move miss their turn, and the player is told', async ({ page }) => {
        // Three hounds are home, and the fox steps in front of the fourth.
        await setPosition(page, [7, 2], [[5, 0], [7, 0], [7, 4], [7, 6]]);
        await move(page, [7, 2], [6, 1]);
        expect(await page.evaluate(() => [turn, state])).toEqual(['fox', 'playing']);
        await expect(page.locator('#tip')).toContainText(/no move/i);
    });
});

test.describe('the solution', () => {
    // A second copy of the rules, written separately from the game's.
    function solver() {
        const memo = new Map();
        const HOUND = [[1, -1], [1, 1]], FOX = [[-1, -1], [-1, 1], ...HOUND];
        const steps = (s, dirs, taken) => dirs.map(([dr, dc]) => [(s >> 3) + dr, (s & 7) + dc])
            .filter(([r, c]) => r >= 0 && r < 8 && c >= 0 && c < 8).map(([r, c]) => r * 8 + c).filter(t => !taken.includes(t));
        /** Does the fox get through? */
        return function foxWins(f, hs, foxTurn) {
            if (hs.every(h => (h >> 3) >= (f >> 3))) return true;
            hs = hs.slice().sort((a, b) => a - b);
            const key = ((((f * 64 + hs[0]) * 64 + hs[1]) * 64 + hs[2]) * 64 + hs[3]) * 2 + (foxTurn ? 1 : 0);
            if (memo.has(key)) return memo.get(key);
            memo.set(key, false);              // going round in a circle gets the fox nowhere
            let out;
            if (foxTurn) out = steps(f, FOX, hs).some(t => foxWins(t, hs, false));
            else {
                const all = hs.flatMap((h, i) => steps(h, HOUND, [f, ...hs]).map(t => hs.map((x, j) => (j === i ? t : x))));
                out = all.length ? all.every(next => foxWins(f, next, true)) : foxWins(f, hs, true);
            }
            memo.set(key, out);
            return out;
        };
    }

    test('a separate solver agrees that every night can be won, and on every move of a game', async ({ page }) => {
        test.setTimeout(60_000);
        const foxWins = solver();
        const at = ([r, c]) => r * 8 + c;
        const nights = await page.evaluate(() => NIGHTS);
        expect(nights).toHaveLength(12);
        for (const n of nights) expect([n.name, foxWins(at(n.fox), n.hounds.map(at), true)]).toEqual([n.name, n.you === 'fox']);

        // Careless games from the start, so that both sides are ahead at times.
        const seen = await page.evaluate(() => {
            const out = [];
            let seed = 7;
            const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
            for (let g = 0; g < 40; g++) {
                let p = startPosition();
                while (!winnerOf(p)) { out.push([p, favours(p)]); p = afterMove(p, computerMove(p, 0.5, rnd)); }
            }
            return out;
        });
        const sides = new Set();
        for (const [p, who] of seen) {
            sides.add(who);
            const mine = foxWins(p.fox.r * 8 + p.fox.c, p.hounds.map(h => h.r * 8 + h.c), p.turn === 'fox') ? 'fox' : 'hounds';
            expect([JSON.stringify(p), who]).toEqual([JSON.stringify(p), mine]);
        }
        expect(sides.size).toBe(2);
    });

    test('nothing is left unsolved', async ({ page }) => {
        expect(await page.evaluate(() => {
            solveSome();
            let bad = 0;
            for (let d = 3; d < 32; d++) for (let c = 2; c < d; c++) for (let b = 1; b < c; b++) for (let a = 0; a < b; a++) {
                const base = rankOf(a, b, c, d) * 32;
                for (let f = 0; f < 32; f++) if (f !== a && f !== b && f !== c && f !== d && !(foxToMove[base + f] && houndsToMove[base + f])) bad++;
            }
            return bad;
        })).toBe(0);
    });

    test('every night is lost by some wrong move, so none plays itself', async ({ page }) => {
        const canLose = await page.evaluate(() => NIGHTS.map((n, i) => {
            for (let p = nightPosition(i + 1); !winnerOf(p); p = afterMove(p, bestMove(p, () => 0))) {
                if (p.turn === n.you && movesFor(p).some(m => favours(afterMove(p, m)) !== n.you)) return true;
            }
            return false;
        }));
        expect(canLose).toEqual(Array(12).fill(true));
    });

    test('the solving is done in slices, so the page never freezes', async ({ page }) => {
        const longest = await page.evaluate(() => {
            solved = false;
            nextSet.splice(0, 4, 28, 29, 30, 31);
            const t = performance.now();
            solveSome(8);
            return performance.now() - t;
        });
        expect(longest).toBeLessThan(100);
    });

    test('a perfect computer never throws away a won game', async ({ page }) => {
        const winners = await page.evaluate(() => {
            const out = [];
            for (let g = 0; g < 20; g++) {
                let p = startPosition();
                while (!winnerOf(p)) p = afterMove(p, computerMove(p, p.turn === 'fox' ? 0.3 : 0));
                out.push(winnerOf(p));
            }
            return out;
        });
        expect(new Set(winners)).toEqual(new Set(['hounds']));
    });

    test('a gentle computer can be beaten from the start as the fox', async ({ page }) => {
        const wins = await page.evaluate(() => {
            let n = 0;
            for (let g = 0; g < 40; g++) {
                let p = startPosition();
                while (!winnerOf(p)) p = afterMove(p, computerMove(p, p.turn === 'fox' ? 0 : SKILLS.gentle.slips));
                if (winnerOf(p) === 'fox') n++;
            }
            return n;
        });
        expect(wins).toBeGreaterThan(20);
    });
});

test.describe('playing a night', () => {
    test('the title explains both sides and Begin starts the first night', async ({ page }) => {
        await expect(page).toHaveTitle('The Little Foxes');
        await expect(page.locator('#overlay')).toBeVisible();
        await expect(page.locator('#overlay')).toContainText('Song of Solomon 2:15');
        expect(await page.evaluate(() => state)).toBe('idle');
        await page.locator('#btn-start').click();
        await expect(page.locator('#overlay')).toBeHidden();
        expect(await page.evaluate(() => [state, mode.night, you])).toEqual(['playing', 1, 'hounds']);
        await expect(page.locator('#where')).toHaveText('1 / 12');
        await expect(page.locator('#side')).toHaveText('Hounds');
        await expect(page.locator('#board-name')).toContainText('Take Us the Foxes');
    });

    test('the computer opens as the fox and replies to a click', async ({ page }) => {
        await page.locator('#btn-start').click();
        await expect.poll(() => page.evaluate(() => turn)).toBe('hounds');
        const m = await page.evaluate(() => bestMove(position()));
        await clickCell(page, m.from.r, m.from.c);
        expect(await page.evaluate(() => selected)).toEqual(m.from);
        await clickCell(page, m.to.r, m.to.c);
        expect(await page.evaluate(() => [turn, past.length])).toEqual(['fox', 2]);
        await expect.poll(() => page.evaluate(() => past.length)).toBe(3);
    });

    test('as the fox, one click is a move', async ({ page }) => {
        await page.evaluate(() => startNight(2));
        expect(await page.evaluate(() => selected)).toEqual({ r: 4, c: 1 });
        const m = await page.evaluate(() => bestMove(position()));
        await clickCell(page, m.to.r, m.to.c);
        expect(await page.evaluate(() => fox)).toEqual(m.to);
    });

    test('a click while the computer is thinking does nothing', async ({ page }) => {
        await page.evaluate(() => { replyDelay = 5000; startNight(3); });
        const before = await snapshot(page);
        await clickCell(page, 7, 4);
        await clickCell(page, 6, 3);
        await clickCell(page, 0, 1);
        await clickCell(page, 1, 0);
        expect(await snapshot(page)).toBe(before);
        expect(await page.evaluate(() => selected)).toBeNull();
    });

    test('every night can be won, and each win opens the next', async ({ page }) => {
        for (let n = 1; n <= 12; n++) {
            await page.evaluate(k => startNight(k), n);
            await playOut(page);
            expect(await page.evaluate(() => [mode.night, state === you])).toEqual([n, true]);
            expect(await page.evaluate(() => progress.stars.length)).toBe(n);
        }
        await expect(page.locator('#overlay')).toBeVisible();
        await expect(page.locator('#overlay-title')).toContainText(/all twelve/i);
    });

    test('the last position is seen before the message covers it', async ({ page }) => {
        await page.evaluate(() => startNight(2));
        await playOut(page);
        await expect(page.locator('#overlay')).toBeHidden();
        await expect(page.locator('#overlay')).toBeVisible();
        await expect(page.locator('#overlay-stars')).toHaveText('★★★');
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [mode.night, state])).toEqual([3, 'playing']);
    });

    test('nothing pops up over a new game started before the message', async ({ page }) => {
        await page.evaluate(() => startNight(2));
        await playOut(page);
        await page.evaluate(() => startNight(1));
        await page.waitForTimeout(1500);
        await expect(page.locator('#overlay')).toBeHidden();
    });
});

test.describe('learning from a loss', () => {
    /** Loses night 2 by a wrong move, then lets the hounds finish. */
    async function lose(page) {
        await page.evaluate(() => {
            startNight(2);
            const wrong = () => movesFor(position()).find(m => favours(afterMove(position(), m)) === 'hounds');
            for (let i = 0; state === 'playing' && i < 200; i++) {
                if (turn === 'fox') { const m = wrong() || bestMove(position()); tryMove(m.from, m.to); } else reply();
                cancelReply();
            }
        });
        expect(await page.evaluate(() => state)).toBe('hounds');
        await expect(page.locator('#overlay')).toBeVisible();
    }

    test('it names the move that let the win go and takes you back to it', async ({ page }) => {
        await lose(page);
        const n = await page.evaluate(() => turningPoint().moveNo);
        await expect(page.locator('#overlay-text')).toContainText(`move ${n}`);
        await page.locator('#btn-back').click();
        await expect(page.locator('#overlay')).toBeHidden();
        expect(await page.evaluate(() => [state, turn, favours(position())])).toEqual(['playing', 'fox', 'fox']);
        await expect(page.locator('#helps')).toHaveText('1');
    });

    test('a loss does not open the next night, and Try again starts afresh', async ({ page }) => {
        await lose(page);
        expect(await page.evaluate(() => progress.stars.length)).toBe(0);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [mode.night, state, helps, past.length])).toEqual([2, 'playing', 0, 0]);
    });
});

test.describe('undo, hint and stars', () => {
    test('undo takes back your move and the reply', async ({ page }) => {
        await page.evaluate(() => { startNight(4); });
        const before = await snapshot(page);
        await expect(page.locator('#btn-undo')).toBeDisabled();
        await page.evaluate(() => { const m = bestMove(position()); tryMove(m.from, m.to); cancelReply(); reply(); });
        await page.locator('#btn-undo').click();
        expect(await snapshot(page)).toBe(before);
    });

    test('undo while the computer thinks stops its reply', async ({ page }) => {
        await page.evaluate(() => { replyDelay = 200; startNight(4); const m = bestMove(position()); tryMove(m.from, m.to); });
        await page.locator('#btn-undo').click();
        await page.waitForTimeout(400);
        expect(await page.evaluate(() => [turn, past.length])).toEqual(['fox', 0]);
    });

    test('the computer\'s first move cannot be undone', async ({ page }) => {
        await page.evaluate(() => { startNight(3); cancelReply(); reply(); });
        await expect(page.locator('#btn-undo')).toBeDisabled();
        await page.keyboard.press('u');
        expect(await page.evaluate(() => [turn, past.length])).toEqual(['hounds', 1]);
    });

    test('hints alone win the hardest night', async ({ page }) => {
        await page.evaluate(() => {
            startNight(11);
            for (let i = 0; state === 'playing' && i < 200; i++) {
                if (turn === you) { showHint(); tryMove(hint.from, hint.to); } else reply();
                cancelReply();
            }
        });
        expect(await page.evaluate(() => state)).toBe('fox');
        await expect(page.locator('#overlay-stars')).toHaveText('★☆☆');
    });

    test('asking twice for the same hint counts once, and it goes after the move', async ({ page }) => {
        await page.evaluate(() => startNight(2));
        await page.locator('#btn-hint').click();
        await page.locator('#btn-hint').click();
        await expect(page.locator('#helps')).toHaveText('1');
        await expect(page.locator('#tip')).toContainText(/hint/i);
        await page.evaluate(() => tryMove(hint.from, hint.to));
        expect(await page.evaluate(() => hint)).toBeNull();
    });

    test('one or two helps give two stars, and a worse result never replaces a better one', async ({ page }) => {
        const stars = [];
        for (const h of [3, 2, 0, 5]) {
            await page.evaluate(h => { startNight(1); helps = h; }, h);
            await playOut(page);
            stars.push(await page.evaluate(() => progress.stars[0]));
        }
        expect(stars).toEqual([1, 2, 3, 3]);
    });
});

test.describe('menus and saving', () => {
    test('only opened nights can be chosen', async ({ page }) => {
        await page.evaluate(() => { startNight(1); });
        await playOut(page);
        await page.evaluate(() => startNight(1));
        await page.locator('#btn-menu').click();
        const cells = page.locator('#nights button');
        await expect(cells).toHaveCount(12);
        await expect(cells.nth(1)).toBeEnabled();
        await expect(cells.nth(2)).toBeDisabled();
        await cells.nth(1).click();
        expect(await page.evaluate(() => mode.night)).toBe(2);
    });

    test('looking at the menu pauses the game, and Back returns to it', async ({ page }) => {
        await page.evaluate(() => { replyDelay = 150; startNight(3); });
        await page.locator('#btn-menu').click();
        await page.waitForTimeout(400);
        expect(await page.evaluate(() => past.length)).toBe(0);
        await page.locator('#btn-back').click();
        await expect.poll(() => page.evaluate(() => past.length)).toBe(1);
        expect(await page.evaluate(() => mode.night)).toBe(3);
    });

    test('stars and opened nights survive a reload', async ({ page }) => {
        await page.evaluate(() => startNight(1));
        await playOut(page);
        await page.reload();
        expect(await page.evaluate(() => progress.stars)).toEqual([3]);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => mode.night)).toBe(2);
    });

    for (const bad of ['{oops', 'null', '7', '{"stars":[9,"x",-1]}', '{"stars":{"length":99}}']) {
        test(`damaged saved data does no harm: ${bad}`, async ({ page }) => {
            await page.evaluate(v => localStorage.setItem('the-little-foxes', v), bad);
            await page.reload();
            expect(await page.evaluate(() => progress.stars)).toEqual([]);
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => mode.night)).toBe(1);
        });
    }
});

test.describe('free game', () => {
    test('any side at any strength, remembered next time', async ({ page }) => {
        await page.locator('#btn-free').click();
        await page.locator('#free button[data-side="fox"]').click();
        await page.locator('#free button[data-skill="gentle"]').click();
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [mode.night, you, mode.skill, fox])).toEqual([null, 'fox', 'gentle', { r: 7, c: 4 }]);
        await expect(page.locator('#where')).toHaveText('Free');
        await page.reload();
        await page.locator('#btn-free').click();
        await expect(page.locator('#free button[data-side="fox"]')).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator('#free button[data-skill="gentle"]')).toHaveAttribute('aria-pressed', 'true');
    });

    test('says plainly that the fox cannot beat perfect hounds', async ({ page }) => {
        await page.locator('#btn-free').click();
        await page.locator('#free button[data-side="fox"]').click();
        await page.locator('#free button[data-skill="perfect"]').click();
        await expect(page.locator('#overlay-text')).toContainText(/cannot be beaten/i);
        await page.locator('#free button[data-side="hounds"]').click();
        await expect(page.locator('#overlay-text')).not.toContainText(/cannot be beaten/i);
    });

    test('two players take turns, with no computer', async ({ page }) => {
        await page.locator('#btn-free').click();
        await page.locator('#free button[data-side="both"]').click();
        await expect(page.locator('#free button[data-skill="gentle"]')).toBeDisabled();
        await page.locator('#btn-start').click();
        await clickCell(page, 6, 3);
        await expect(page.locator('#turn')).toHaveText('Hounds');
        await page.waitForTimeout(900);
        expect(await page.evaluate(() => turn)).toBe('hounds');
        await clickCell(page, 0, 1);
        await clickCell(page, 1, 0);
        expect(await page.evaluate(() => [turn, past.length])).toEqual(['fox', 2]);
        await page.locator('#btn-undo').click();
        expect(await page.evaluate(() => [turn, past.length])).toEqual(['hounds', 1]);
    });

    test('a free game does not touch the nights', async ({ page }) => {
        await page.evaluate(() => startFree('hounds', 'gentle'));
        await playOut(page);
        await expect(page.locator('#overlay')).toBeVisible();
        expect(await page.evaluate(() => progress.stars)).toEqual([]);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [mode.night, state])).toEqual([null, 'playing']);
    });
});

test.describe('keyboard', () => {
    test('a whole move can be made with the arrows and Enter', async ({ page }) => {
        await page.evaluate(() => startNight(3));
        await expect.poll(() => page.evaluate(() => turn)).toBe('hounds');
        await page.evaluate(() => { cursor = { r: 0, c: 1 }; });
        await page.keyboard.press('Enter');
        expect(await page.evaluate(() => selected)).toEqual({ r: 0, c: 1 });
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('Enter');
        expect(await page.evaluate(() => hounds.some(h => h.r === 1 && h.c === 0))).toBe(true);
    });

    test('H, U, R and M work; Ctrl+R is left to the browser', async ({ page }) => {
        await page.evaluate(() => startNight(2));
        await page.keyboard.press('h');
        expect(await page.evaluate(() => helps)).toBe(1);
        await page.evaluate(() => { tryMove(hint.from, hint.to); cancelReply(); });
        await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', ctrlKey: true })));
        expect(await page.evaluate(() => past.length)).toBe(1);
        await page.keyboard.press('u');
        expect(await page.evaluate(() => past.length)).toBe(0);
        await page.keyboard.press('r');
        expect(await page.evaluate(() => helps)).toBe(0);
        await page.keyboard.press('m');
        await expect(page.locator('#nights')).toBeVisible();
    });

    test('Enter on a focused button only presses that button', async ({ page }) => {
        await page.evaluate(() => { startNight(2); cursor = { r: 3, c: 2 }; });
        await page.locator('#btn-hint').focus();
        await page.keyboard.press('Enter');
        expect(await page.evaluate(() => [helps, past.length])).toEqual([1, 0]);
    });

    test('moves are read out', async ({ page }) => {
        await page.evaluate(() => { startNight(2); cancelReply(); });
        const m = await page.evaluate(() => { const m = bestMove(position()); tryMove(m.from, m.to); return m; });
        await expect(page.locator('#announce')).toContainText(`Fox to ${'abcdefgh'[m.to.c]}${8 - m.to.r}`);
    });
});

test.describe('fits any screen', () => {
    for (const [w, h] of [[1280, 720], [1920, 1080], [800, 600], [768, 1024], [390, 664], [320, 568], [844, 390], [667, 375]]) {
        test(`${w}x${h}`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            await page.evaluate(() => startNight(12));
            const fit = () => page.evaluate(() => {
                const c = document.getElementById('canvas').getBoundingClientRect();
                const inside = [...document.querySelectorAll('.wrap > *')].filter(e => e.id !== 'announce' && e.offsetWidth)
                    .every(e => { const b = e.getBoundingClientRect(); return b.left >= -0.5 && b.top >= -0.5 && b.right <= innerWidth + 0.5 && b.bottom <= innerHeight + 0.5; });
                return { inside, share: c.width / Math.min(innerWidth, innerHeight) };
            });
            await expect.poll(async () => (await fit()).inside).toBe(true);
            expect((await fit()).share).toBeGreaterThan(0.65);
        });

        test(`every message fits at ${w}x${h}`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            const overflow = () => page.evaluate(() => {
                const o = document.getElementById('overlay'), b = o.getBoundingClientRect();
                return [...o.children].filter(e => e.offsetWidth && e.offsetHeight)
                    .filter(e => { const r = e.getBoundingClientRect(); return r.top < b.top || r.bottom > b.bottom || r.left < b.left || r.right > b.right; }).map(e => e.id);
            });
            await page.waitForTimeout(250);
            for (const show of ['showTitle()', 'showNights()', 'showFree()', 'startNight(12),state="hounds",showResult()', 'startNight(12),state="fox",showResult()', 'startNight(11),state="fox",showResult()']) {
                await page.evaluate(s => { eval(s); cancelReply(); }, show);
                expect([show, await overflow()]).toEqual([show, []]);
            }
        });
    }

    test('the picture is as sharp as the screen', async ({ browser }) => {
        const ctx = await browser.newContext({ deviceScaleFactor: 3, viewport: { width: 390, height: 664 } });
        const p = await ctx.newPage();
        await p.goto(GAME_URL);
        expect(await p.evaluate(() => { const c = document.getElementById('canvas'); return c.width / c.getBoundingClientRect().width; })).toBeCloseTo(3, 1);
        await ctx.close();
    });

    test('reduced motion moves pieces at once', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.evaluate(() => { startNight(2); const m = bestMove(position()); tryMove(m.from, m.to); });
        expect(await page.evaluate(() => slides.size)).toBe(0);
    });
});
