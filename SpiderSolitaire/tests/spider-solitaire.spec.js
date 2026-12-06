const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

// Deal a deterministic board, then empty it so a test can build an exact
// position by hand. Leaves the game in the 'running' state.
async function blankBoard(page) {
    await page.evaluate(() => {
        dealGame(1, 2);
        tableau = Array.from({ length: 10 }, () => []);
        stock = [];
        completed = [];
        history = [];
        moves = 0;
        updateHud();
        render();
    });
}

// Click a point given in the canvas's own pixel coordinates.
async function clickCanvas(page, x, y, options) {
    const canvas = page.locator('#canvas');
    const box = await canvas.boundingBox();
    const size = await canvas.evaluate((c) => ({ w: c.width, h: c.height }));
    const px = box.x + (x / size.w) * box.width;
    const py = box.y + (y / size.h) * box.height;
    if (options && options.double) await page.mouse.dblclick(px, py);
    else await page.mouse.click(px, py);
}

// The canvas point at the centre of card `k` of column `col`.
async function cardPoint(page, col, k) {
    return page.evaluate(
        ([c, i]) => ({ x: COL_X[c] + CARD_W / 2, y: cardY(c, i) + 8 }),
        [col, k]
    );
}

const card = (rank, suit, faceUp = true) => ({ rank, suit, faceUp });

test.describe('Spider Solitaire', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto(GAME_URL);
    });

    // -----------------------------------------------------------------------
    // Initial state
    // -----------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is Spider Solitaire', async ({ page }) => {
            await expect(page).toHaveTitle('Spider Solitaire');
        });

        test('start overlay is visible and prompts to start', async ({ page }) => {
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-sub')).toContainText('start');
        });

        test('state is idle before starting', async ({ page }) => {
            expect(await page.evaluate(() => state)).toBe('idle');
        });

        test('moves counter starts at 0 and the score starts at 500', async ({ page }) => {
            await expect(page.locator('#moves')).toHaveText('0');
            await expect(page.locator('#score')).toHaveText('500');
        });

        test('best shows a placeholder when none is stored', async ({ page }) => {
            await expect(page.locator('#best')).toHaveText('—');
        });

        test('there are 10 tableau columns', async ({ page }) => {
            expect(await page.evaluate(() => tableau.length)).toBe(10);
        });

        test('the default difficulty is two suits', async ({ page }) => {
            expect(await page.evaluate(() => suitCount)).toBe(2);
        });
    });

    // -----------------------------------------------------------------------
    // Dealing
    // -----------------------------------------------------------------------
    test.describe('dealing', () => {
        test('New Game dismisses the overlay and starts running', async ({ page }) => {
            await page.locator('#btn-start').click();
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('a deal puts 54 cards in the tableau and 50 in the stock', async ({ page }) => {
            const counts = await page.evaluate(() => {
                dealGame(1, 2);
                return {
                    tableau: tableau.reduce((n, c) => n + c.length, 0),
                    stock: stock.length,
                };
            });
            expect(counts).toEqual({ tableau: 54, stock: 50 });
        });

        test('columns 0-3 get 6 cards and columns 4-9 get 5', async ({ page }) => {
            const lengths = await page.evaluate(() => {
                dealGame(1, 2);
                return tableau.map((c) => c.length);
            });
            expect(lengths).toEqual([6, 6, 6, 6, 5, 5, 5, 5, 5, 5]);
        });

        test('only the last card of each column is face up', async ({ page }) => {
            const ok = await page.evaluate(() => {
                dealGame(1, 2);
                return tableau.every((col) =>
                    col.every((c, i) => c.faceUp === (i === col.length - 1))
                );
            });
            expect(ok).toBe(true);
        });

        test('a deal uses 104 cards — eight of every rank', async ({ page }) => {
            const counts = await page.evaluate(() => {
                dealGame(1, 2);
                const all = [...tableau.flat(), ...stock];
                const byRank = {};
                for (const c of all) byRank[c.rank] = (byRank[c.rank] || 0) + 1;
                return { total: all.length, ranks: Object.values(byRank) };
            });
            expect(counts.total).toBe(104);
            expect(counts.ranks).toEqual(new Array(13).fill(8));
        });

        test('the stock is face down and the finished pile is empty', async ({ page }) => {
            const after = await page.evaluate(() => {
                dealGame(1, 2);
                return { faceDown: stock.every((c) => !c.faceUp), completed: completed.length };
            });
            expect(after).toEqual({ faceDown: true, completed: 0 });
        });

        test('the same game number always deals the same board', async ({ page }) => {
            const same = await page.evaluate(() => {
                const snap = () => tableau.map((c) => c.map((x) => x.rank + x.suit).join(',')).join('|');
                dealGame(617, 2);
                const a = snap();
                dealGame(617, 2);
                return a === snap();
            });
            expect(same).toBe(true);
        });

        test('different game numbers deal different boards', async ({ page }) => {
            const differ = await page.evaluate(() => {
                const snap = () => tableau.map((c) => c.map((x) => x.rank + x.suit).join(',')).join('|');
                dealGame(1, 2);
                const a = snap();
                dealGame(2, 2);
                return a !== snap();
            });
            expect(differ).toBe(true);
        });

        test('the header shows the game number of the deal', async ({ page }) => {
            await page.evaluate(() => dealGame(617, 2));
            await expect(page.locator('#game')).toHaveText('617');
        });

        test('a deal resets the move counter and the history', async ({ page }) => {
            const after = await page.evaluate(() => {
                dealGame(1, 2);
                moves = 7;
                history.push({});
                dealGame(2, 2);
                return { moves, history: history.length };
            });
            expect(after).toEqual({ moves: 0, history: 0 });
        });
    });

    // -----------------------------------------------------------------------
    // Difficulty
    // -----------------------------------------------------------------------
    test.describe('difficulty', () => {
        for (const [suits, perCard] of [[1, 8], [2, 4], [4, 2]]) {
            test(`a ${suits}-suit deck uses ${suits} suit(s), ${perCard} of each card`, async ({ page }) => {
                const info = await page.evaluate((n) => {
                    dealGame(5, n);
                    const all = [...tableau.flat(), ...stock];
                    const byCard = {};
                    for (const c of all) {
                        const k = c.rank + c.suit;
                        byCard[k] = (byCard[k] || 0) + 1;
                    }
                    return {
                        suits: new Set(all.map((c) => c.suit)).size,
                        counts: [...new Set(Object.values(byCard))],
                        total: all.length,
                    };
                }, suits);
                expect(info).toEqual({ suits, counts: [perCard], total: 104 });
            });
        }

        test('setSuits changes the difficulty and deals a fresh board', async ({ page }) => {
            const after = await page.evaluate(() => {
                dealGame(1, 2);
                setSuits(4);
                return {
                    suitCount,
                    suits: new Set([...tableau.flat(), ...stock].map((c) => c.suit)).size,
                    state,
                };
            });
            expect(after).toEqual({ suitCount: 4, suits: 4, state: 'running' });
        });

        test('the suits button cycles 2 → 4 → 1 → 2', async ({ page }) => {
            const seen = [];
            for (let i = 0; i < 3; i++) {
                await page.locator('#btn-suits').click();
                seen.push(await page.evaluate(() => suitCount));
            }
            expect(seen).toEqual([4, 1, 2]);
        });
    });

    // -----------------------------------------------------------------------
    // Runs
    // -----------------------------------------------------------------------
    test.describe('runs', () => {
        test('isRun accepts a descending same-suit sequence', async ({ page }) => {
            const ok = await page.evaluate(() =>
                isRun([{ rank: 9, suit: 'S' }, { rank: 8, suit: 'S' }, { rank: 7, suit: 'S' }])
            );
            expect(ok).toBe(true);
        });

        test('isRun rejects a mixed-suit sequence', async ({ page }) => {
            const ok = await page.evaluate(() =>
                isRun([{ rank: 9, suit: 'S' }, { rank: 8, suit: 'H' }])
            );
            expect(ok).toBe(false);
        });

        test('isRun rejects a gap in the ranks', async ({ page }) => {
            const ok = await page.evaluate(() =>
                isRun([{ rank: 9, suit: 'S' }, { rank: 7, suit: 'S' }])
            );
            expect(ok).toBe(false);
        });

        test('isRun accepts a single card', async ({ page }) => {
            expect(await page.evaluate(() => isRun([{ rank: 4, suit: 'H' }]))).toBe(true);
        });

        test('movableRun accepts the face-up same-suit tail of a column', async ({ page }) => {
            await blankBoard(page);
            const ok = await page.evaluate(() => {
                tableau[0] = [
                    { rank: 2, suit: 'H', faceUp: false },
                    { rank: 9, suit: 'S', faceUp: true },
                    { rank: 8, suit: 'S', faceUp: true },
                ];
                return movableRun(0, 1);
            });
            expect(ok).toBe(true);
        });

        test('movableRun rejects a face-down card', async ({ page }) => {
            await blankBoard(page);
            const ok = await page.evaluate(() => {
                tableau[0] = [{ rank: 9, suit: 'S', faceUp: false }];
                return movableRun(0, 0);
            });
            expect(ok).toBe(false);
        });

        test('movableRun rejects a tail of mixed suits', async ({ page }) => {
            await blankBoard(page);
            const ok = await page.evaluate(() => {
                tableau[0] = [
                    { rank: 9, suit: 'S', faceUp: true },
                    { rank: 8, suit: 'H', faceUp: true },
                ];
                return movableRun(0, 0);
            });
            expect(ok).toBe(false);
        });
    });

    // -----------------------------------------------------------------------
    // Where a run may go
    // -----------------------------------------------------------------------
    test.describe('placement rules', () => {
        test('a card is accepted onto any suit one rank higher', async ({ page }) => {
            await blankBoard(page);
            const ok = await page.evaluate(() => {
                tableau[1] = [{ rank: 9, suit: 'H', faceUp: true }];
                return [
                    tableauAccepts({ rank: 8, suit: 'S' }, 1),
                    tableauAccepts({ rank: 8, suit: 'H' }, 1),
                ];
            });
            expect(ok).toEqual([true, true]);
        });

        test('a card is rejected onto the wrong rank', async ({ page }) => {
            await blankBoard(page);
            const ok = await page.evaluate(() => {
                tableau[1] = [{ rank: 9, suit: 'H', faceUp: true }];
                return [
                    tableauAccepts({ rank: 9, suit: 'S' }, 1),
                    tableauAccepts({ rank: 7, suit: 'S' }, 1),
                    tableauAccepts({ rank: 10, suit: 'S' }, 1),
                ];
            });
            expect(ok).toEqual([false, false, false]);
        });

        test('any card is accepted onto an empty column', async ({ page }) => {
            await blankBoard(page);
            expect(await page.evaluate(() => tableauAccepts({ rank: 6, suit: 'C' }, 4))).toBe(true);
        });

        test('a face-down top card accepts nothing', async ({ page }) => {
            await blankBoard(page);
            const ok = await page.evaluate(() => {
                tableau[2] = [{ rank: 9, suit: 'H', faceUp: false }];
                return tableauAccepts({ rank: 8, suit: 'S' }, 2);
            });
            expect(ok).toBe(false);
        });
    });

    // -----------------------------------------------------------------------
    // Moving
    // -----------------------------------------------------------------------
    test.describe('moving runs', () => {
        test('a single card moves onto the next rank up', async ({ page }) => {
            await blankBoard(page);
            const after = await page.evaluate(() => {
                tableau[0] = [{ rank: 5, suit: 'S', faceUp: true }];
                tableau[1] = [{ rank: 6, suit: 'H', faceUp: true }];
                const ok = moveRun(0, 0, 1);
                return { ok, from: tableau[0].length, to: tableau[1].map((c) => c.rank + c.suit) };
            });
            expect(after).toEqual({ ok: true, from: 0, to: ['6H', '5S'] });
        });

        test('a three-card same-suit run moves together', async ({ page }) => {
            await blankBoard(page);
            const after = await page.evaluate(() => {
                tableau[0] = [
                    { rank: 9, suit: 'S', faceUp: true },
                    { rank: 8, suit: 'S', faceUp: true },
                    { rank: 7, suit: 'S', faceUp: true },
                ];
                tableau[1] = [{ rank: 10, suit: 'H', faceUp: true }];
                const ok = moveRun(0, 0, 1);
                return { ok, from: tableau[0].length, to: tableau[1].map((c) => c.rank + c.suit) };
            });
            expect(after).toEqual({ ok: true, from: 0, to: ['10H', '9S', '8S', '7S'] });
        });

        test('a mixed-suit tail cannot be moved as a run', async ({ page }) => {
            await blankBoard(page);
            const after = await page.evaluate(() => {
                tableau[0] = [
                    { rank: 9, suit: 'S', faceUp: true },
                    { rank: 8, suit: 'H', faceUp: true },
                ];
                tableau[1] = [{ rank: 10, suit: 'H', faceUp: true }];
                const ok = moveRun(0, 0, 1);
                return { ok, from: tableau[0].length, to: tableau[1].length };
            });
            expect(after).toEqual({ ok: false, from: 2, to: 1 });
        });

        test('a run that does not fit the destination is rejected', async ({ page }) => {
            await blankBoard(page);
            const after = await page.evaluate(() => {
                tableau[0] = [{ rank: 5, suit: 'S', faceUp: true }];
                tableau[1] = [{ rank: 9, suit: 'H', faceUp: true }];
                return { ok: moveRun(0, 0, 1), from: tableau[0].length };
            });
            expect(after).toEqual({ ok: false, from: 1 });
        });

        test('a run moves onto an empty column', async ({ page }) => {
            await blankBoard(page);
            const after = await page.evaluate(() => {
                tableau[0] = [{ rank: 5, suit: 'S', faceUp: true }];
                const ok = moveRun(0, 0, 7);
                return { ok, to: tableau[7].map((c) => c.rank + c.suit) };
            });
            expect(after).toEqual({ ok: true, to: ['5S'] });
        });

        test('moving a card onto its own column is rejected', async ({ page }) => {
            await blankBoard(page);
            const after = await page.evaluate(() => {
                tableau[0] = [{ rank: 5, suit: 'S', faceUp: true }];
                return { ok: moveRun(0, 0, 0), len: tableau[0].length };
            });
            expect(after).toEqual({ ok: false, len: 1 });
        });

        test('uncovering a face-down card turns it face up', async ({ page }) => {
            await blankBoard(page);
            const after = await page.evaluate(() => {
                tableau[0] = [
                    { rank: 2, suit: 'H', faceUp: false },
                    { rank: 5, suit: 'S', faceUp: true },
                ];
                tableau[1] = [{ rank: 6, suit: 'H', faceUp: true }];
                moveRun(0, 1, 1);
                return tableau[0][0].faceUp;
            });
            expect(after).toBe(true);
        });

        test('a successful move counts one move; a rejected one counts none', async ({ page }) => {
            await blankBoard(page);
            await page.evaluate(() => {
                tableau[0] = [{ rank: 5, suit: 'S', faceUp: true }];
                tableau[1] = [{ rank: 6, suit: 'H', faceUp: true }];
                moveRun(0, 0, 1);  // legal
                moveRun(1, 0, 0);  // 6H-5S is not a same-suit run -> rejected
            });
            await expect(page.locator('#moves')).toHaveText('1');
        });

        test('moves are rejected once the game is not running', async ({ page }) => {
            await blankBoard(page);
            const after = await page.evaluate(() => {
                tableau[0] = [{ rank: 5, suit: 'S', faceUp: true }];
                tableau[1] = [{ rank: 6, suit: 'H', faceUp: true }];
                state = 'won';
                return moveRun(0, 0, 1);
            });
            expect(after).toBe(false);
        });
    });

    // -----------------------------------------------------------------------
    // Completed sequences
    // -----------------------------------------------------------------------
    test.describe('completed sequences', () => {
        // A King-to-Ace run of `suit`, face up.
        const fullRun = (suit) =>
            Array.from({ length: 13 }, (_, i) => card(13 - i, suit));

        test('a King-to-Ace same-suit run is gathered up', async ({ page }) => {
            await blankBoard(page);
            const after = await page.evaluate((run) => {
                tableau[3] = [{ rank: 4, suit: 'H', faceUp: false }, ...run.slice(0, 12)];
                tableau[4] = [run[12]]; // the Ace, moved in last
                moveRun(4, 0, 3);
                return { col: tableau[3].length, completed: completed.slice(), flipped: tableau[3][0].faceUp };
            }, fullRun('S'));
            expect(after).toEqual({ col: 1, completed: ['S'], flipped: true });
        });

        test('a thirteen-card run of mixed suits is not gathered', async ({ page }) => {
            await blankBoard(page);
            const after = await page.evaluate((run) => {
                const mixed = run.slice();
                mixed[5] = { rank: 8, suit: 'H', faceUp: true };
                tableau[3] = mixed;
                collectCompleted();
                return { col: tableau[3].length, completed: completed.length };
            }, fullRun('S'));
            expect(after).toEqual({ col: 13, completed: 0 });
        });

        test('a King-to-Two run is not gathered', async ({ page }) => {
            await blankBoard(page);
            const after = await page.evaluate((run) => {
                tableau[3] = run.slice(0, 12);
                collectCompleted();
                return { col: tableau[3].length, completed: completed.length };
            }, fullRun('S'));
            expect(after).toEqual({ col: 12, completed: 0 });
        });

        test('a completed sequence is worth 100 points', async ({ page }) => {
            await blankBoard(page);
            const after = await page.evaluate((run) => {
                tableau[3] = run;
                collectCompleted();
                return { score: score(), moves };
            }, fullRun('H'));
            expect(after).toEqual({ score: 600, moves: 0 });
        });

        test('two sequences in one column are both gathered', async ({ page }) => {
            await blankBoard(page);
            const after = await page.evaluate((run) => {
                tableau[3] = [...run, ...run.map((c) => ({ ...c, suit: 'H' }))];
                collectCompleted();
                return { col: tableau[3].length, completed: completed.slice() };
            }, fullRun('S'));
            expect(after).toEqual({ col: 0, completed: ['H', 'S'] });
        });
    });

    // -----------------------------------------------------------------------
    // The stock
    // -----------------------------------------------------------------------
    test.describe('the stock', () => {
        test('a deal gives every column one more face-up card', async ({ page }) => {
            const after = await page.evaluate(() => {
                dealGame(1, 2);
                const before = tableau.map((c) => c.length);
                const ok = dealRow();
                return {
                    ok,
                    grew: tableau.every((c, i) => c.length === before[i] + 1),
                    faceUp: tableau.every((c) => c[c.length - 1].faceUp),
                    stock: stock.length,
                };
            });
            expect(after).toEqual({ ok: true, grew: true, faceUp: true, stock: 40 });
        });

        test('a deal counts as a move', async ({ page }) => {
            await page.evaluate(() => {
                dealGame(1, 2);
                dealRow();
            });
            await expect(page.locator('#moves')).toHaveText('1');
        });

        test('five deals empty the stock', async ({ page }) => {
            const after = await page.evaluate(() => {
                dealGame(1, 2);
                for (let i = 0; i < 5; i++) dealRow();
                const cards = tableau.reduce((n, c) => n + c.length, 0);
                return { stock: stock.length, canDeal: canDeal(), accounted: cards + 13 * completed.length };
            });
            expect(after).toEqual({ stock: 0, canDeal: false, accounted: 104 });
        });

        test('dealing is refused while a column is empty', async ({ page }) => {
            const after = await page.evaluate(() => {
                dealGame(1, 2);
                tableau[5] = [];
                return { canDeal: canDeal(), ok: dealRow(), stock: stock.length };
            });
            expect(after).toEqual({ canDeal: false, ok: false, stock: 50 });
        });

        test('clicking the stock deals a row', async ({ page }) => {
            await page.evaluate(() => dealGame(1, 2));
            const p = await page.evaluate(() => ({ x: STOCK_X + CARD_W / 2, y: TOP_Y + CARD_H / 2 }));
            await clickCanvas(page, p.x, p.y);
            expect(await page.evaluate(() => stock.length)).toBe(40);
        });

        test('the stock readout counts the deals left', async ({ page }) => {
            await page.evaluate(() => dealGame(1, 2));
            await expect(page.locator('#stock')).toHaveText('5');
            await page.evaluate(() => dealRow());
            await expect(page.locator('#stock')).toHaveText('4');
        });

        test('a dealt row can complete a sequence', async ({ page }) => {
            const after = await page.evaluate(() => {
                dealGame(1, 2);
                // Column 0 holds King..Two of spades; the stock's next card for it is the Ace.
                tableau[0] = Array.from({ length: 12 }, (_, i) => ({ rank: 13 - i, suit: 'S', faceUp: true }));
                stock[stock.length - 10] = { rank: 1, suit: 'S', faceUp: false };
                dealRow();
                return { completed: completed.slice(), col0: tableau[0].length };
            });
            expect(after).toEqual({ completed: ['S'], col0: 0 });
        });
    });

    // -----------------------------------------------------------------------
    // Selecting and placing with the mouse
    // -----------------------------------------------------------------------
    test.describe('mouse play', () => {
        test('clicking a face-up card selects its run', async ({ page }) => {
            await blankBoard(page);
            await page.evaluate(() => {
                tableau[0] = [{ rank: 9, suit: 'S', faceUp: true }, { rank: 8, suit: 'S', faceUp: true }];
                tableau[1] = [{ rank: 10, suit: 'H', faceUp: true }];
                render();
            });
            const p = await cardPoint(page, 0, 0);
            await clickCanvas(page, p.x, p.y);
            expect(await page.evaluate(() => selection && { col: selection.col, k: selection.k })).toEqual({ col: 0, k: 0 });
        });

        test('clicking a destination column places the selected run', async ({ page }) => {
            await blankBoard(page);
            await page.evaluate(() => {
                tableau[0] = [{ rank: 9, suit: 'S', faceUp: true }, { rank: 8, suit: 'S', faceUp: true }];
                tableau[1] = [{ rank: 10, suit: 'H', faceUp: true }];
                render();
            });
            const from = await cardPoint(page, 0, 0);
            await clickCanvas(page, from.x, from.y);
            const to = await cardPoint(page, 1, 0);
            await clickCanvas(page, to.x, to.y);
            const after = await page.evaluate(() => ({
                col0: tableau[0].length,
                col1: tableau[1].map((c) => c.rank + c.suit),
                selection,
            }));
            expect(after).toEqual({ col0: 0, col1: ['10H', '9S', '8S'], selection: null });
        });

        test('clicking the selected run again puts it down', async ({ page }) => {
            await blankBoard(page);
            await page.evaluate(() => {
                tableau[0] = [{ rank: 9, suit: 'S', faceUp: true }];
                render();
            });
            const p = await cardPoint(page, 0, 0);
            await clickCanvas(page, p.x, p.y);
            await clickCanvas(page, p.x, p.y);
            expect(await page.evaluate(() => selection)).toBe(null);
        });

        test('clicking a face-down card selects nothing', async ({ page }) => {
            await blankBoard(page);
            await page.evaluate(() => {
                tableau[0] = [{ rank: 9, suit: 'S', faceUp: false }];
                render();
            });
            const p = await cardPoint(page, 0, 0);
            await clickCanvas(page, p.x, p.y);
            expect(await page.evaluate(() => selection)).toBe(null);
        });

        test('a click below a short pile still aims at that column', async ({ page }) => {
            await blankBoard(page);
            await page.evaluate(() => {
                tableau[2] = [{ rank: 9, suit: 'S', faceUp: true }];
                render();
            });
            const hit = await page.evaluate(() => hitTest(COL_X[2] + CARD_W / 2, canvas.height - 20));
            expect(hit).toEqual({ zone: 't', col: 2, k: 0 });
        });

        test('held runs mark the columns that would take them', async ({ page }) => {
            await blankBoard(page);
            const marks = await page.evaluate(() => {
                tableau[0] = [{ rank: 5, suit: 'S', faceUp: true }];
                tableau[1] = [{ rank: 6, suit: 'H', faceUp: true }];
                tableau[2] = [{ rank: 9, suit: 'H', faceUp: true }];
                selection = { col: 0, k: 0 };
                render();
                return tableau.map((_, i) => isDropTarget(i));
            });
            expect(marks[0]).toBe(false);   // the column it came from
            expect(marks[1]).toBe(true);    // the 6 takes the 5
            expect(marks[2]).toBe(false);   // the 9 does not
            expect(marks[9]).toBe(true);    // an empty column takes anything
        });

        test('nothing is marked when no run is held', async ({ page }) => {
            await blankBoard(page);
            const any = await page.evaluate(() => {
                tableau[0] = [{ rank: 5, suit: 'S', faceUp: true }];
                selection = null;
                return tableau.some((_, i) => isDropTarget(i));
            });
            expect(any).toBe(false);
        });

        test('hitTest finds the column and card under a point', async ({ page }) => {
            await page.evaluate(() => dealGame(1, 2));
            const hit = await page.evaluate(() =>
                hitTest(COL_X[3] + CARD_W / 2, cardY(3, 2) + 4)
            );
            expect(hit).toEqual({ zone: 't', col: 3, k: 2 });
        });

        test('hitTest finds the stock', async ({ page }) => {
            await page.evaluate(() => dealGame(1, 2));
            const hit = await page.evaluate(() => hitTest(STOCK_X + CARD_W / 2, TOP_Y + CARD_H / 2));
            expect(hit).toEqual({ zone: 'stock' });
        });

        test('double-clicking a card sends it to a column that fits', async ({ page }) => {
            await blankBoard(page);
            await page.evaluate(() => {
                tableau[0] = [{ rank: 5, suit: 'S', faceUp: true }];
                tableau[6] = [{ rank: 6, suit: 'H', faceUp: true }];
                render();
            });
            const p = await cardPoint(page, 0, 0);
            await clickCanvas(page, p.x, p.y, { double: true });
            const after = await page.evaluate(() => ({
                col0: tableau[0].length,
                col6: tableau[6].map((c) => c.rank + c.suit),
            }));
            expect(after).toEqual({ col0: 0, col6: ['6H', '5S'] });
        });
    });

    // -----------------------------------------------------------------------
    // Auto-move
    // -----------------------------------------------------------------------
    test.describe('auto-move', () => {
        test('bestDestination prefers a same-suit landing spot', async ({ page }) => {
            await blankBoard(page);
            const best = await page.evaluate(() => {
                tableau[0] = [{ rank: 5, suit: 'S', faceUp: true }];
                tableau[1] = [{ rank: 6, suit: 'H', faceUp: true }];
                tableau[2] = [{ rank: 6, suit: 'S', faceUp: true }];
                return bestDestination(0, 0);
            });
            expect(best).toBe(2);
        });

        test('bestDestination prefers a filled column over an empty one', async ({ page }) => {
            await blankBoard(page);
            const best = await page.evaluate(() => {
                tableau[0] = [{ rank: 5, suit: 'S', faceUp: true }];
                tableau[9] = [{ rank: 6, suit: 'H', faceUp: true }];
                return bestDestination(0, 0);
            });
            expect(best).toBe(9);
        });

        test('bestDestination falls back to an empty column', async ({ page }) => {
            await blankBoard(page);
            const best = await page.evaluate(() => {
                tableau[0] = [{ rank: 2, suit: 'H', faceUp: false }, { rank: 5, suit: 'S', faceUp: true }];
                return bestDestination(0, 1);
            });
            expect(best).toBeGreaterThan(0);
        });

        test('bestDestination will not empty a column onto another empty one', async ({ page }) => {
            await blankBoard(page);
            const best = await page.evaluate(() => {
                tableau[0] = [{ rank: 5, suit: 'S', faceUp: true }];
                return bestDestination(0, 0);
            });
            expect(best).toBe(-1);
        });

        test('autoMove reports false when nothing fits', async ({ page }) => {
            await blankBoard(page);
            const ok = await page.evaluate(() => {
                tableau[0] = [{ rank: 5, suit: 'S', faceUp: true }];
                return autoMove(0, 0);
            });
            expect(ok).toBe(false);
        });
    });

    // -----------------------------------------------------------------------
    // Running out of moves
    // -----------------------------------------------------------------------
    test.describe('running out of moves', () => {
        // A board with nothing left to do: Kings with no empty column to go to.
        async function deadEnd(page) {
            await page.evaluate(() => {
                dealGame(1, 2);
                stock = [];
                tableau = Array.from({ length: 10 }, () => [{ rank: 13, suit: 'S', faceUp: true }]);
                tableau[0] = [
                    { rank: 2, suit: 'H', faceUp: false },
                    { rank: 5, suit: 'S', faceUp: true },
                    { rank: 4, suit: 'S', faceUp: true },
                ];
                tableau[1] = [{ rank: 6, suit: 'H', faceUp: true }];
                moves = 0;
                history = [];
                updateHud();
                render();
            });
        }

        test('a fresh deal always has a move', async ({ page }) => {
            expect(await page.evaluate(() => { dealGame(1, 2); return hasMove(); })).toBe(true);
        });

        test('a lone card with only empty columns beside it is no move at all', async ({ page }) => {
            await blankBoard(page);
            const any = await page.evaluate(() => {
                tableau[0] = [{ rank: 5, suit: 'S', faceUp: true }];
                return hasMove();
            });
            expect(any).toBe(false);
        });

        test('the game says so when the board is stuck', async ({ page }) => {
            await deadEnd(page);
            await page.evaluate(() => moveRun(0, 1, 1));
            expect(await page.evaluate(() => hasMove())).toBe(false);
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toHaveText('No Moves Left');
        });

        test('undo clears the stuck message and play goes on', async ({ page }) => {
            await deadEnd(page);
            await page.evaluate(() => moveRun(0, 1, 1));
            await page.locator('#btn-undo').click();
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
            const after = await page.evaluate(() => ({ state, hasMove: hasMove() }));
            expect(after).toEqual({ state: 'running', hasMove: true });
        });

        test('a board with cards still to deal is never called stuck', async ({ page }) => {
            await page.evaluate(() => {
                dealGame(1, 2);
                tableau = Array.from({ length: 10 }, () => [{ rank: 13, suit: 'S', faceUp: true }]);
                tableau[0] = [{ rank: 5, suit: 'S', faceUp: true }, { rank: 4, suit: 'S', faceUp: true }];
                tableau[1] = [{ rank: 6, suit: 'H', faceUp: true }];
                moveRun(0, 0, 1);
            });
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });
    });

    // -----------------------------------------------------------------------
    // Undo
    // -----------------------------------------------------------------------
    test.describe('undo', () => {
        test('undo puts a moved run back', async ({ page }) => {
            await blankBoard(page);
            const after = await page.evaluate(() => {
                tableau[0] = [{ rank: 9, suit: 'S', faceUp: true }, { rank: 8, suit: 'S', faceUp: true }];
                tableau[1] = [{ rank: 10, suit: 'H', faceUp: true }];
                moveRun(0, 0, 1);
                const ok = undo();
                return {
                    ok,
                    col0: tableau[0].map((c) => c.rank + c.suit),
                    col1: tableau[1].map((c) => c.rank + c.suit),
                    moves,
                };
            });
            expect(after).toEqual({ ok: true, col0: ['9S', '8S'], col1: ['10H'], moves: 0 });
        });

        test('undo turns an uncovered card back over', async ({ page }) => {
            await blankBoard(page);
            const after = await page.evaluate(() => {
                tableau[0] = [{ rank: 2, suit: 'H', faceUp: false }, { rank: 5, suit: 'S', faceUp: true }];
                tableau[1] = [{ rank: 6, suit: 'H', faceUp: true }];
                moveRun(0, 1, 1);
                undo();
                return tableau[0][0].faceUp;
            });
            expect(after).toBe(false);
        });

        test('undo takes back a whole dealt row', async ({ page }) => {
            const after = await page.evaluate(() => {
                dealGame(1, 2);
                const before = tableau.map((c) => c.length);
                dealRow();
                undo();
                return {
                    same: tableau.every((c, i) => c.length === before[i]),
                    stock: stock.length,
                    moves,
                };
            });
            expect(after).toEqual({ same: true, stock: 50, moves: 0 });
        });

        test('undo restores a gathered sequence', async ({ page }) => {
            await blankBoard(page);
            const after = await page.evaluate(() => {
                const run = Array.from({ length: 13 }, (_, i) => ({ rank: 13 - i, suit: 'S', faceUp: true }));
                tableau[3] = run.slice(0, 12);
                tableau[4] = [run[12]];
                moveRun(4, 0, 3);
                undo();
                return { completed: completed.length, col3: tableau[3].length, col4: tableau[4].length };
            });
            expect(after).toEqual({ completed: 0, col3: 12, col4: 1 });
        });

        test('undo at the start of a game does nothing', async ({ page }) => {
            const after = await page.evaluate(() => {
                dealGame(1, 2);
                return { ok: undo(), moves };
            });
            expect(after).toEqual({ ok: false, moves: 0 });
        });

        test('the Undo button steps back a move', async ({ page }) => {
            await blankBoard(page);
            await page.evaluate(() => {
                tableau[0] = [{ rank: 5, suit: 'S', faceUp: true }];
                tableau[1] = [{ rank: 6, suit: 'H', faceUp: true }];
                moveRun(0, 0, 1);
            });
            await page.locator('#btn-undo').click();
            await expect(page.locator('#moves')).toHaveText('0');
        });
    });

    // -----------------------------------------------------------------------
    // Scoring and winning
    // -----------------------------------------------------------------------
    test.describe('scoring and winning', () => {
        test('the score is 500 less one point per move', async ({ page }) => {
            await blankBoard(page);
            const after = await page.evaluate(() => {
                tableau[0] = [{ rank: 5, suit: 'S', faceUp: true }];
                tableau[1] = [{ rank: 6, suit: 'H', faceUp: true }];
                moveRun(0, 0, 1);
                return score();
            });
            expect(after).toBe(499);
            await expect(page.locator('#score')).toHaveText('499');
        });

        test('isWon is true only when all eight sequences are finished', async ({ page }) => {
            await blankBoard(page);
            const after = await page.evaluate(() => {
                const before = isWon();
                completed = ['S', 'S', 'S', 'S', 'H', 'H', 'H', 'H'];
                return { before, after: isWon() };
            });
            expect(after).toEqual({ before: false, after: true });
        });

        test('finishing the eighth sequence wins the game', async ({ page }) => {
            await blankBoard(page);
            await page.evaluate(() => {
                completed = ['S', 'S', 'S', 'S', 'H', 'H', 'H'];
                const run = Array.from({ length: 13 }, (_, i) => ({ rank: 13 - i, suit: 'H', faceUp: true }));
                tableau[3] = run.slice(0, 12);
                tableau[4] = [run[12]];
                moveRun(4, 0, 3);
            });
            expect(await page.evaluate(() => state)).toBe('won');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText(/win/i);
        });

        test('a win stores the best score', async ({ page }) => {
            await blankBoard(page);
            await page.evaluate(() => {
                completed = ['S', 'S', 'S', 'S', 'H', 'H', 'H'];
                const run = Array.from({ length: 13 }, (_, i) => ({ rank: 13 - i, suit: 'H', faceUp: true }));
                tableau[3] = run.slice(0, 12);
                tableau[4] = [run[12]];
                moveRun(4, 0, 3);
            });
            const stored = await page.evaluate(() => localStorage.getItem('spider-best'));
            expect(Number(stored)).toBe(1299); // 500 - 1 move + 8 x 100
            await expect(page.locator('#best')).toHaveText('1299');
        });
    });

    // -----------------------------------------------------------------------
    // Keyboard
    // -----------------------------------------------------------------------
    test.describe('keyboard', () => {
        test('any key starts a game from the title screen', async ({ page }) => {
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => state)).toBe('running');
        });

        test('D deals a row', async ({ page }) => {
            await page.evaluate(() => dealGame(1, 2));
            await page.keyboard.press('d');
            expect(await page.evaluate(() => stock.length)).toBe(40);
        });

        test('U undoes the last move', async ({ page }) => {
            await page.evaluate(() => dealGame(1, 2));
            await page.keyboard.press('d');
            await page.keyboard.press('u');
            const after = await page.evaluate(() => ({ stock: stock.length, moves }));
            expect(after).toEqual({ stock: 50, moves: 0 });
        });

        test('N deals a new game', async ({ page }) => {
            await page.evaluate(() => {
                dealGame(1, 2);
                dealRow();
            });
            await page.keyboard.press('n');
            const after = await page.evaluate(() => ({ moves, stock: stock.length, state }));
            expect(after).toEqual({ moves: 0, stock: 50, state: 'running' });
        });
    });

    // -----------------------------------------------------------------------
    // Rendering
    // -----------------------------------------------------------------------
    test.describe('rendering', () => {
        test('the canvas is drawn on without errors', async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await page.evaluate(() => {
                dealGame(1, 4);
                render();
            });
            expect(errors).toEqual([]);
        });

        test('a long column is squeezed to fit the canvas', async ({ page }) => {
            const fits = await page.evaluate(() => {
                dealGame(1, 2);
                tableau[0] = Array.from({ length: 30 }, (_, i) => ({ rank: 13, suit: 'S', faceUp: true }));
                render();
                return cardY(0, 29) + CARD_H <= canvas.height;
            });
            expect(fits).toBe(true);
        });

        test('cards in a column are drawn in order down the screen', async ({ page }) => {
            const ordered = await page.evaluate(() => {
                dealGame(1, 2);
                return cardY(0, 0) < cardY(0, 1) && cardY(0, 1) < cardY(0, 5);
            });
            expect(ordered).toBe(true);
        });
    });
});
