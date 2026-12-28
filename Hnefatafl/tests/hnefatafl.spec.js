const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

test.describe('Hnefatafl', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto(GAME_URL);
    });

    // -----------------------------------------------------------------------
    // Initial state
    // -----------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is Hnefatafl', async ({ page }) => {
            await expect(page).toHaveTitle('Hnefatafl');
        });

        test('start overlay is visible', async ({ page }) => {
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('canvas is square and sized from the cell', async ({ page }) => {
            const m = await page.evaluate(() => ({
                w: canvas.width, h: canvas.height, cell: CELL, size: SIZE,
            }));
            expect(m.w).toBe(m.h);
            expect(m.w).toBe(m.size * m.cell);
        });

        test('board is 7×7', async ({ page }) => {
            const size = await page.evaluate(() => SIZE);
            expect(size).toBe(7);
        });

        test('newGame places the King on the throne', async ({ page }) => {
            const p = await page.evaluate(() => { newGame(); return pieceAt(3, 3); });
            expect(p).toBe(await page.evaluate(() => KING));
        });

        test('newGame has 8 attackers, 4 defenders, 1 king', async ({ page }) => {
            const counts = await page.evaluate(() => {
                newGame();
                let a = 0, d = 0, k = 0;
                for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
                    const p = pieceAt(c, r);
                    if (p === ATTACKER) a++;
                    else if (p === DEFENDER) d++;
                    else if (p === KING) k++;
                }
                return { a, d, k };
            });
            expect(counts).toEqual({ a: 8, d: 4, k: 1 });
        });

        test('defenders start orthogonally adjacent to the King', async ({ page }) => {
            const ok = await page.evaluate(() => {
                newGame();
                return [[3, 2], [3, 4], [2, 3], [4, 3]].every(([c, r]) => pieceAt(c, r) === DEFENDER);
            });
            expect(ok).toBe(true);
        });

        test('attackers start on the expected cross squares', async ({ page }) => {
            const ok = await page.evaluate(() => {
                newGame();
                const cells = [[3, 0], [3, 1], [3, 5], [3, 6], [0, 3], [1, 3], [5, 3], [6, 3]];
                return cells.every(([c, r]) => pieceAt(c, r) === ATTACKER);
            });
            expect(ok).toBe(true);
        });

        test('attackers move first', async ({ page }) => {
            const t = await page.evaluate(() => { newGame(); return turn; });
            expect(t).toBe('attackers');
        });

        test('state starts as playing', async ({ page }) => {
            const s = await page.evaluate(() => { newGame(); return state; });
            expect(s).toBe('playing');
        });
    });

    // -----------------------------------------------------------------------
    // Movement rules
    // -----------------------------------------------------------------------
    test.describe('movement', () => {
        test('the King has no moves at the start (boxed in by defenders)', async ({ page }) => {
            const moves = await page.evaluate(() => { newGame(); return legalMovesFrom(3, 3); });
            expect(moves).toHaveLength(0);
        });

        test('a defender can slide along an open rank', async ({ page }) => {
            const moves = await page.evaluate(() => { newGame(); return legalMovesFrom(3, 2); });
            // defender at (3,2): up blocked by attacker (3,1), down by king (3,3);
            // can move left and right along row 2.
            expect(moves.length).toBeGreaterThan(0);
            expect(moves.every(m => m.r === 2)).toBe(true);
        });

        test('pieces cannot jump over others', async ({ page }) => {
            const legal = await page.evaluate(() => {
                newGame();               // attackers to move
                // attacker (3,0) is blocked downward by (3,1); it cannot reach (3,2).
                return move(3, 0, 3, 2);
            });
            expect(legal).toBe(false);
        });

        test('a move onto an occupied square is illegal', async ({ page }) => {
            const legal = await page.evaluate(() => {
                newGame();
                return move(0, 3, 1, 3); // (1,3) is another attacker
            });
            expect(legal).toBe(false);
        });

        test('a non-King piece may not stop on a corner', async ({ page }) => {
            const legal = await page.evaluate(() => {
                clearBoard();
                place(0, 2, ATTACKER);
                place(5, 5, KING);
                turn = 'attackers'; state = 'playing';
                return move(0, 2, 0, 0);
            });
            expect(legal).toBe(false);
        });

        test('a non-King piece may not stop on the throne', async ({ page }) => {
            const legal = await page.evaluate(() => {
                clearBoard();
                place(1, 3, ATTACKER);
                place(5, 5, KING);
                turn = 'attackers'; state = 'playing';
                return move(1, 3, 3, 3);
            });
            expect(legal).toBe(false);
        });

        test('a legal rook move updates the board', async ({ page }) => {
            const res = await page.evaluate(() => {
                newGame();
                const ok = move(0, 3, 0, 5); // attacker slides down the left file
                return { ok, from: pieceAt(0, 3), to: pieceAt(0, 5) };
            });
            expect(res.ok).toBe(true);
            expect(res.from).toBe(await page.evaluate(() => EMPTY));
            expect(res.to).toBe(await page.evaluate(() => ATTACKER));
        });

        test('a move switches the turn to the other side', async ({ page }) => {
            const t = await page.evaluate(() => {
                newGame();
                move(0, 3, 0, 5);
                return turn;
            });
            expect(t).toBe('defenders');
        });

        test('a side cannot move the other side\'s piece', async ({ page }) => {
            const legal = await page.evaluate(() => {
                newGame();               // attackers to move
                return move(3, 2, 2, 2); // (3,2) is a defender
            });
            expect(legal).toBe(false);
        });
    });

    // -----------------------------------------------------------------------
    // Captures
    // -----------------------------------------------------------------------
    test.describe('captures', () => {
        test('custodial capture removes a sandwiched soldier', async ({ page }) => {
            const after = await page.evaluate(() => {
                clearBoard();
                place(1, 1, ATTACKER);
                place(2, 1, DEFENDER);
                place(5, 1, ATTACKER);
                place(5, 5, KING);
                turn = 'attackers'; state = 'playing';
                move(5, 1, 3, 1); // attacker lands right of the defender -> sandwich
                return pieceAt(2, 1);
            });
            expect(after).toBe(await page.evaluate(() => EMPTY));
        });

        test('a soldier is captured against a corner', async ({ page }) => {
            const after = await page.evaluate(() => {
                clearBoard();
                place(0, 1, DEFENDER);
                place(6, 2, ATTACKER);
                place(5, 5, KING);
                turn = 'attackers'; state = 'playing';
                move(6, 2, 0, 2); // attacker below the defender, corner (0,0) above it
                return pieceAt(0, 1);
            });
            expect(after).toBe(await page.evaluate(() => EMPTY));
        });

        test('a soldier is captured against the throne', async ({ page }) => {
            const after = await page.evaluate(() => {
                clearBoard();
                place(2, 3, DEFENDER);
                place(1, 5, ATTACKER);
                place(5, 5, KING);
                turn = 'attackers'; state = 'playing';
                move(1, 5, 1, 3); // attacker left of defender, throne (3,3) right of it
                return pieceAt(2, 3);
            });
            expect(after).toBe(await page.evaluate(() => EMPTY));
        });

        test('moving into a gap between two enemies is safe', async ({ page }) => {
            const after = await page.evaluate(() => {
                clearBoard();
                place(1, 1, ATTACKER);
                place(3, 1, ATTACKER);
                place(2, 5, DEFENDER);
                place(5, 5, KING);
                turn = 'defenders'; state = 'playing';
                move(2, 5, 2, 1); // defender steps between two attackers
                return pieceAt(2, 1);
            });
            expect(after).toBe(await page.evaluate(() => DEFENDER));
        });

        test('the King is immune to custodial (2-sided) capture', async ({ page }) => {
            const res = await page.evaluate(() => {
                clearBoard();
                place(1, 1, ATTACKER);
                place(2, 1, KING);
                place(5, 1, ATTACKER);
                turn = 'attackers'; state = 'playing';
                move(5, 1, 3, 1); // king sandwiched left/right only
                return { piece: pieceAt(2, 1), state };
            });
            expect(res.piece).toBe(await page.evaluate(() => KING));
            expect(res.state).toBe('playing');
        });

        test('defenders can capture an attacker', async ({ page }) => {
            const after = await page.evaluate(() => {
                clearBoard();
                place(1, 1, DEFENDER);
                place(2, 1, ATTACKER);
                place(5, 1, DEFENDER);
                place(5, 5, KING);
                turn = 'defenders'; state = 'playing';
                move(5, 1, 3, 1);
                return pieceAt(2, 1);
            });
            expect(after).toBe(await page.evaluate(() => EMPTY));
        });
    });

    // -----------------------------------------------------------------------
    // Winning
    // -----------------------------------------------------------------------
    test.describe('winning', () => {
        test('defenders win when the King reaches a corner', async ({ page }) => {
            const s = await page.evaluate(() => {
                clearBoard();
                place(0, 2, KING);
                place(5, 5, ATTACKER);
                turn = 'defenders'; state = 'playing';
                move(0, 2, 0, 0); // King slides into the corner refuge
                return state;
            });
            expect(s).toBe('defenders-win');
        });

        test('attackers win by surrounding the King on all four sides', async ({ page }) => {
            const s = await page.evaluate(() => {
                clearBoard();
                place(2, 2, KING);
                place(2, 1, ATTACKER);
                place(1, 2, ATTACKER);
                place(3, 2, ATTACKER);
                place(2, 5, ATTACKER); // will move to (2,3) to close the box
                turn = 'attackers'; state = 'playing';
                move(2, 5, 2, 3);
                return state;
            });
            expect(s).toBe('attackers-win');
        });

        test('a King on the edge is captured by three attackers', async ({ page }) => {
            const s = await page.evaluate(() => {
                clearBoard();
                place(0, 2, KING);        // against the left edge
                place(0, 1, ATTACKER);
                place(0, 3, ATTACKER);
                place(3, 2, ATTACKER);    // moves to (1,2) to complete
                turn = 'attackers'; state = 'playing';
                move(3, 2, 1, 2);
                return state;
            });
            expect(s).toBe('attackers-win');
        });

        test('no further moves are accepted once the game is over', async ({ page }) => {
            const legal = await page.evaluate(() => {
                clearBoard();
                place(0, 2, KING);
                place(5, 5, ATTACKER);
                turn = 'defenders'; state = 'playing';
                move(0, 2, 0, 0);        // defenders win
                return move(5, 5, 5, 4); // should be rejected
            });
            expect(legal).toBe(false);
        });
    });

    // -----------------------------------------------------------------------
    // AI (attackers)
    // -----------------------------------------------------------------------
    test.describe('attacker AI', () => {
        test('aiMove plays a move and hands the turn back to defenders', async ({ page }) => {
            const t = await page.evaluate(() => {
                newGame();               // attackers to move
                aiMove();
                return turn;
            });
            expect(t).toBe('defenders');
        });

        test('aiMove is deterministic — same position, same move', async ({ page }) => {
            const { a, b } = await page.evaluate(() => {
                newGame(); const a = aiMove();
                newGame(); const b = aiMove();
                return { a, b };
            });
            expect(a).toEqual(b);
        });

        test('the AI takes an immediate King capture when available', async ({ page }) => {
            const s = await page.evaluate(() => {
                clearBoard();
                place(2, 2, KING);
                place(2, 1, ATTACKER);
                place(1, 2, ATTACKER);
                place(3, 2, ATTACKER);
                place(2, 5, ATTACKER);   // the winning move is (2,5)->(2,3)
                turn = 'attackers'; state = 'playing';
                aiMove();
                return state;
            });
            expect(s).toBe('attackers-win');
        });

        test('the AI captures a defender when nothing else is at stake', async ({ page }) => {
            // The King sits on the throne hemmed in by his own guards, so no
            // move changes his prospects and the capture is the only thing
            // going. Every level should take it.
            const taken = await page.evaluate(() => {
                const count = () => {
                    let n = 0;
                    for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++)
                        if (pieceAt(c, r) === DEFENDER) n++;
                    return n;
                };
                return Object.keys(LEVELS).map(key => {
                    setLevel(key);
                    clearBoard();
                    place(3, 3, KING);
                    for (const [c, r] of [[3, 2], [3, 4], [2, 3], [4, 3]]) place(c, r, DEFENDER);
                    place(1, 0, ATTACKER);
                    place(2, 0, DEFENDER);
                    place(6, 0, ATTACKER);   // (6,0)->(3,0) takes the defender at (2,0)
                    turn = 'attackers'; state = 'playing';
                    const before = count();
                    aiMove();
                    return before - count();
                });
            });
            expect(taken).toEqual([1, 1, 1]);
        });

        test('aiMove does nothing when it is not the attackers\' turn', async ({ page }) => {
            const res = await page.evaluate(() => {
                newGame();
                turn = 'defenders';
                return aiMove();
            });
            expect(res).toBeNull();
        });
    });

    // -----------------------------------------------------------------------
    // UI flow
    // -----------------------------------------------------------------------
    test.describe('UI', () => {
        test('the Start button dismisses the overlay', async ({ page }) => {
            await page.locator('#btn-start').click();
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });
    });
});

// ===========================================================================
// Polish: three boards, three levels, undo, and a board that fits any screen.
// ===========================================================================
test.describe('Hnefatafl — boards', () => {
    test.beforeEach(async ({ page }) => { await page.goto(GAME_URL); });

    test('three boards are offered', async ({ page }) => {
        const keys = await page.evaluate(() => Object.keys(VARIANTS));
        expect(keys).toEqual(['brandub', 'tablut', 'hnefatafl']);
    });

    test('each board declares its size', async ({ page }) => {
        const sizes = await page.evaluate(() =>
            Object.values(VARIANTS).map(v => v.size));
        expect(sizes).toEqual([7, 9, 11]);
    });

    test('the default board is Brandub 7×7', async ({ page }) => {
        const m = await page.evaluate(() => ({ variant, size: SIZE }));
        expect(m).toEqual({ variant: 'brandub', size: 7 });
    });

    test('Tablut is a 9×9 board with 16 attackers and 8 defenders', async ({ page }) => {
        const m = await page.evaluate(() => {
            setVariant('tablut');
            let a = 0, d = 0, k = 0;
            for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
                const p = pieceAt(c, r);
                if (p === ATTACKER) a++; else if (p === DEFENDER) d++; else if (p === KING) k++;
            }
            return { size: SIZE, a, d, k, king: kingPos(), turn, state };
        });
        expect(m).toEqual({
            size: 9, a: 16, d: 8, k: 1,
            king: { c: 4, r: 4 }, turn: 'attackers', state: 'playing',
        });
    });

    test('Great Hnefatafl is an 11×11 board with 24 attackers and 12 defenders', async ({ page }) => {
        const m = await page.evaluate(() => {
            setVariant('hnefatafl');
            let a = 0, d = 0, k = 0;
            for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
                const p = pieceAt(c, r);
                if (p === ATTACKER) a++; else if (p === DEFENDER) d++; else if (p === KING) k++;
            }
            return { size: SIZE, a, d, k, king: kingPos() };
        });
        expect(m).toEqual({ size: 11, a: 24, d: 12, k: 1, king: { c: 5, r: 5 } });
    });

    test('the throne and the corners move with the board', async ({ page }) => {
        const m = await page.evaluate(() => {
            setVariant('hnefatafl');
            return {
                throne: isThrone(5, 5),
                oldThrone: isThrone(3, 3),
                corners: [isCorner(0, 0), isCorner(10, 0), isCorner(0, 10), isCorner(10, 10)],
                oldCorner: isCorner(6, 6),
            };
        });
        expect(m.throne).toBe(true);
        expect(m.oldThrone).toBe(false);
        expect(m.corners).toEqual([true, true, true, true]);
        expect(m.oldCorner).toBe(false);
    });

    test('every board starts symmetrically, with the King on the throne', async ({ page }) => {
        const ok = await page.evaluate(() => {
            return Object.keys(VARIANTS).every(key => {
                setVariant(key);
                const mid = (SIZE - 1) / 2;
                if (pieceAt(mid, mid) !== KING) return false;
                // Mirroring the board in either axis must give the same picture.
                for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
                    if (pieceAt(c, r) !== pieceAt(SIZE - 1 - c, r)) return false;
                    if (pieceAt(c, r) !== pieceAt(c, SIZE - 1 - r)) return false;
                }
                return true;
            });
        });
        expect(ok).toBe(true);
    });

    test('the rules follow the board — a soldier may not stop on the 9×9 throne', async ({ page }) => {
        const legal = await page.evaluate(() => {
            setVariant('tablut');
            clearBoard();
            place(1, 4, ATTACKER);
            place(7, 7, KING);
            turn = 'attackers'; state = 'playing';
            return move(1, 4, 4, 4);
        });
        expect(legal).toBe(false);
    });

    test('the King wins in a corner of the 11×11 board', async ({ page }) => {
        const s = await page.evaluate(() => {
            setVariant('hnefatafl');
            clearBoard();
            place(10, 4, KING);
            place(5, 5, ATTACKER);
            turn = 'defenders'; state = 'playing';
            move(10, 4, 10, 0);
            return state;
        });
        expect(s).toBe('defenders-win');
    });

    test('an unknown board key is ignored', async ({ page }) => {
        const v = await page.evaluate(() => { setVariant('atlantis'); return variant; });
        expect(v).toBe('brandub');
    });

    test('the board picker lists all three boards and switches the game', async ({ page }) => {
        const opts = await page.locator('#variant option').evaluateAll(
            els => els.map(e => e.value));
        expect(opts).toEqual(['brandub', 'tablut', 'hnefatafl']);
        await page.selectOption('#variant', 'tablut');
        expect(await page.evaluate(() => SIZE)).toBe(9);
        await expect(page.locator('#variant-name')).toHaveText('Tablut');
    });
});

test.describe('Hnefatafl — levels', () => {
    test.beforeEach(async ({ page }) => { await page.goto(GAME_URL); });

    test('three levels are offered', async ({ page }) => {
        const keys = await page.evaluate(() => Object.keys(LEVELS));
        expect(keys).toEqual(['thrall', 'huscarl', 'jarl']);
    });

    test('the middle level is the default', async ({ page }) => {
        expect(await page.evaluate(() => level)).toBe('huscarl');
    });

    test('setLevel changes the level and the picker', async ({ page }) => {
        await page.evaluate(() => setLevel('jarl'));
        expect(await page.evaluate(() => level)).toBe('jarl');
        await expect(page.locator('#difficulty')).toHaveValue('jarl');
        await expect(page.locator('#level-name')).toHaveText('Jarl');
    });

    test('an unknown level is ignored', async ({ page }) => {
        const l = await page.evaluate(() => { setLevel('berserker'); return level; });
        expect(l).toBe('huscarl');
    });

    test('every level plays a legal opening move, deterministically', async ({ page }) => {
        const res = await page.evaluate(() => {
            const out = {};
            for (const key of Object.keys(LEVELS)) {
                setLevel(key);
                newGame(); const a = aiMove(); const t1 = turn;
                newGame(); const b = aiMove();
                out[key] = { a, b, t1 };
            }
            return out;
        });
        for (const key of Object.keys(res)) {
            expect(res[key].a, key).not.toBeNull();
            expect(res[key].a, key).toEqual(res[key].b);
            expect(res[key].t1, key).toBe('defenders');
        }
    });

    test('every level takes an immediate King capture', async ({ page }) => {
        const states = await page.evaluate(() => {
            return Object.keys(LEVELS).map(key => {
                setLevel(key);
                clearBoard();
                place(2, 2, KING);
                place(2, 1, ATTACKER);
                place(1, 2, ATTACKER);
                place(3, 2, ATTACKER);
                place(2, 5, ATTACKER);
                turn = 'attackers'; state = 'playing';
                aiMove();
                return state;
            });
        });
        expect(states).toEqual(['attackers-win', 'attackers-win', 'attackers-win']);
    });

    test('the guarding levels shut the door on a King one move from a corner', async ({ page }) => {
        // The King stands on the top rank with a clear run to (6,0). Only an
        // attacker landing in the run stops it. Thrall does not look.
        const res = await page.evaluate(() => {
            const setup = () => {
                clearBoard();
                place(2, 0, KING);
                place(1, 0, DEFENDER);   // his own guard shuts the left-hand run
                place(5, 4, ATTACKER);   // can reach (5,0) and block the right one
                place(1, 5, ATTACKER);
                turn = 'attackers'; state = 'playing';
            };
            const out = {};
            for (const key of Object.keys(LEVELS)) {
                setLevel(key); setup(); aiMove();
                out[key] = kingCanEscape(board);
            }
            return out;
        });
        expect(res.huscarl).toBe(false);
        expect(res.jarl).toBe(false);
    });

    test('Thrall crowds the King less than Huscarl does', async ({ page }) => {
        const crowd = await page.evaluate(() =>
            [LEVELS.thrall.crowd, LEVELS.huscarl.crowd, LEVELS.jarl.crowd]);
        expect(crowd[0]).toBeLessThan(crowd[1]);
        expect(crowd[1]).toBe(crowd[2]);
    });

    test('only Jarl looks a move ahead', async ({ page }) => {
        const look = await page.evaluate(() =>
            Object.keys(LEVELS).map(k => !!LEVELS[k].lookahead));
        expect(look).toEqual([false, false, true]);
    });

    test('Jarl answers on the 11×11 board without stalling', async ({ page }) => {
        const ms = await page.evaluate(() => {
            setVariant('hnefatafl');
            setLevel('jarl');
            newGame();
            const t0 = performance.now();
            aiMove();
            return performance.now() - t0;
        });
        expect(ms).toBeLessThan(2500);
    });

    test('changing the level or the board starts a fresh game', async ({ page }) => {
        const m = await page.evaluate(() => {
            newGame();
            move(0, 3, 0, 5);               // an attacker steps out
            setLevel('jarl');
            const afterLevel = { turn, piece: pieceAt(0, 3) };
            move(0, 3, 0, 5);
            setVariant('tablut');
            return { afterLevel, afterVariant: { turn, size: SIZE, state } };
        });
        expect(m.afterLevel.turn).toBe('attackers');
        expect(m.afterLevel.piece).toBe(await page.evaluate(() => ATTACKER));
        expect(m.afterVariant).toEqual({ turn: 'attackers', size: 9, state: 'playing' });
    });
});

test.describe('Hnefatafl — losing the move', () => {
    test.beforeEach(async ({ page }) => { await page.goto(GAME_URL); });

    test('kingCanEscape sees a clear run to a corner', async ({ page }) => {
        const m = await page.evaluate(() => {
            clearBoard();
            place(3, 0, KING);
            const open = kingCanEscape(board);
            place(1, 0, ATTACKER);
            place(5, 0, ATTACKER);
            return { open, shut: kingCanEscape(board) };
        });
        expect(m).toEqual({ open: true, shut: false });
    });

    test('a side with no legal move loses', async ({ page }) => {
        const m = await page.evaluate(() => {
            clearBoard();
            // The King is walled in with nowhere to go, and his last guard is
            // boxed in too — but one of his neighbours is that guard, so he is
            // not surrounded and this is the no-move rule, not a King capture.
            place(0, 1, KING);
            place(0, 0, DEFENDER);
            place(1, 0, ATTACKER);
            place(0, 2, ATTACKER);
            place(1, 1, ATTACKER);
            place(6, 6, ATTACKER);
            turn = 'attackers'; state = 'playing';
            const surrounded = kingSurrounded(board);
            move(6, 6, 6, 5);        // hands the move to the defenders
            return { surrounded, state, moves: allMovesForSide(board, 'defenders').length };
        });
        expect(m.surrounded).toBe(false);
        expect(m.moves).toBe(0);
        expect(m.state).toBe('attackers-win');
    });

    test('wiping out the attackers wins for the defenders', async ({ page }) => {
        const s = await page.evaluate(() => {
            clearBoard();
            place(1, 1, DEFENDER);
            place(2, 1, ATTACKER);
            place(5, 1, DEFENDER);
            place(5, 5, KING);
            turn = 'defenders'; state = 'playing';
            move(5, 1, 3, 1);        // captures the last attacker
            return state;
        });
        expect(s).toBe('defenders-win');
    });
});

test.describe('Hnefatafl — undo', () => {
    test.beforeEach(async ({ page }) => { await page.goto(GAME_URL); });

    test('nothing to undo at the start', async ({ page }) => {
        const m = await page.evaluate(() => ({ undone: undo(), history: history.length }));
        expect(m).toEqual({ undone: false, history: 0 });
    });

    test('undo rewinds the exchange and gives the move back', async ({ page }) => {
        const m = await page.evaluate(() => {
            newGame();
            aiMove();                         // attackers open
            const before = JSON.stringify(board);
            const my = legalMovesFrom(3, 2)[0] || legalMovesFrom(2, 3)[0];
            const from = legalMovesFrom(3, 2).length ? { c: 3, r: 2 } : { c: 2, r: 3 };
            move(from.c, from.r, my.c, my.r);  // the player moves
            aiMove();                         // the attackers answer
            const undone = undo();
            return { undone, same: JSON.stringify(board) === before, turn, state };
        });
        expect(m.undone).toBe(true);
        expect(m.same).toBe(true);
        expect(m.turn).toBe('defenders');
        expect(m.state).toBe('playing');
    });

    test('undo brings back a captured piece', async ({ page }) => {
        const m = await page.evaluate(() => {
            clearBoard();
            place(1, 1, DEFENDER);
            place(2, 1, ATTACKER);
            place(5, 1, DEFENDER);
            place(5, 5, KING);
            place(6, 6, ATTACKER);
            turn = 'defenders'; state = 'playing';
            history = [];
            move(5, 1, 3, 1);                 // captures the attacker at (2,1)
            const gone = pieceAt(2, 1);
            undo();
            return { gone, back: pieceAt(2, 1), turn };
        });
        expect(m.gone).toBe(await page.evaluate(() => EMPTY));
        expect(m.back).toBe(await page.evaluate(() => ATTACKER));
        expect(m.turn).toBe('defenders');
    });

    test('undo after a loss puts the player back in the game', async ({ page }) => {
        const m = await page.evaluate(() => {
            clearBoard();
            place(2, 2, KING);
            place(2, 1, ATTACKER);
            place(1, 2, ATTACKER);
            place(3, 2, ATTACKER);
            place(2, 5, ATTACKER);
            turn = 'attackers'; state = 'playing';
            history = [];
            aiMove();                         // the King falls
            const lost = state;
            undo();
            return { lost, state, turn };
        });
        expect(m.lost).toBe('attackers-win');
        expect(m.state).toBe('playing');
    });

    test('the Undo button starts disabled and wakes up after a move', async ({ page }) => {
        await expect(page.locator('#btn-undo')).toBeDisabled();
        await page.locator('#btn-start').click();
        await page.waitForFunction(() => state === 'playing' && turn === 'defenders' && !aiPending);
        await page.evaluate(() => {
            const from = legalMovesFrom(3, 2).length ? { c: 3, r: 2 } : { c: 2, r: 3 };
            const to = legalMovesFrom(from.c, from.r)[0];
            move(from.c, from.r, to.c, to.r);
            refresh();
        });
        await expect(page.locator('#btn-undo')).toBeEnabled();
    });
});

test.describe('Hnefatafl — the HUD', () => {
    test.beforeEach(async ({ page }) => { await page.goto(GAME_URL); });

    test('the board and the level are named', async ({ page }) => {
        await expect(page.locator('#variant-name')).toHaveText('Brandub');
        await expect(page.locator('#level-name')).toHaveText('Huscarl');
    });

    test('losses are counted for both sides', async ({ page }) => {
        await page.evaluate(() => {
            clearBoard();
            place(1, 1, DEFENDER);
            place(2, 1, ATTACKER);
            place(5, 1, DEFENDER);
            place(5, 5, KING);
            place(6, 6, ATTACKER);
            turn = 'defenders'; state = 'playing';
            move(5, 1, 3, 1);
            refresh();
        });
        await expect(page.locator('#lost-attackers')).toHaveText('1');
        await expect(page.locator('#lost-defenders')).toHaveText('0');
    });

    test('a new game clears the counters', async ({ page }) => {
        const m = await page.evaluate(() => {
            lost.attackers = 3; lost.defenders = 2;
            newGame();
            return { ...lost };
        });
        expect(m).toEqual({ attackers: 0, defenders: 0 });
    });
});

test.describe('Hnefatafl — fitting the screen', () => {
    test('the board fits a desktop window', async ({ page }) => {
        await page.goto(GAME_URL);
        const m = await page.evaluate(() => {
            const r = canvas.getBoundingClientRect();
            return {
                left: r.left, right: r.right, bottom: r.bottom,
                inner: window.innerWidth, scroll: document.documentElement.scrollWidth,
                cell: CELL,
            };
        });
        expect(m.left).toBeGreaterThanOrEqual(0);
        expect(m.right).toBeLessThanOrEqual(m.inner + 1);
        expect(m.scroll).toBeLessThanOrEqual(m.inner + 1);
        expect(m.cell).toBeGreaterThanOrEqual(22);
        expect(m.cell).toBeLessThanOrEqual(80);
    });

    test('one canvas pixel is one CSS pixel, so clicks land true', async ({ page }) => {
        await page.goto(GAME_URL);
        const m = await page.evaluate(() => {
            const r = canvas.getBoundingClientRect();
            return { w: canvas.width, h: canvas.height, cw: Math.round(r.width), ch: Math.round(r.height) };
        });
        expect(m.cw).toBe(m.w);
        expect(m.ch).toBe(m.h);
    });

    test('a narrow window shrinks the cell instead of overflowing', async ({ page }) => {
        await page.setViewportSize({ width: 360, height: 720 });
        await page.goto(GAME_URL);
        const m = await page.evaluate(() => {
            setVariant('hnefatafl');
            fitBoard();
            const r = canvas.getBoundingClientRect();
            return {
                cell: CELL, width: canvas.width, right: r.right,
                inner: window.innerWidth, scroll: document.documentElement.scrollWidth,
            };
        });
        expect(m.width).toBe(11 * m.cell);
        expect(m.right).toBeLessThanOrEqual(m.inner + 1);
        expect(m.scroll).toBeLessThanOrEqual(m.inner + 1);
    });

    test('resizing the window re-fits the board', async ({ page }) => {
        await page.setViewportSize({ width: 1200, height: 900 });
        await page.goto(GAME_URL);
        const big = await page.evaluate(() => CELL);
        await page.setViewportSize({ width: 420, height: 700 });
        await expect.poll(() => page.evaluate(() => CELL)).toBeLessThan(big);
        const m = await page.evaluate(() => ({
            right: canvas.getBoundingClientRect().right, inner: window.innerWidth,
        }));
        expect(m.right).toBeLessThanOrEqual(m.inner + 1);
    });

    test('a bigger board on the same window gets smaller cells', async ({ page }) => {
        await page.setViewportSize({ width: 700, height: 760 });
        await page.goto(GAME_URL);
        const cells = await page.evaluate(() => {
            const out = [];
            for (const key of Object.keys(VARIANTS)) { setVariant(key); out.push(CELL); }
            return out;
        });
        expect(cells[0]).toBeGreaterThan(cells[1]);
        expect(cells[1]).toBeGreaterThan(cells[2]);
    });

    test('a click maps to the right square whatever the cell size', async ({ page }) => {
        await page.setViewportSize({ width: 520, height: 820 });
        await page.goto(GAME_URL);
        await page.locator('#btn-start').click();
        await page.waitForFunction(() => state === 'playing' && turn === 'defenders' && !aiPending);
        const box = await page.locator('#canvas').boundingBox();
        const cell = await page.evaluate(() => CELL);
        // Click the defender that sits above the King at (3,2).
        await page.mouse.click(box.x + 3.5 * cell, box.y + 2.5 * cell);
        const sel = await page.evaluate(() => selected);
        expect(sel).toEqual({ c: 3, r: 2 });
    });
});

test.describe('Hnefatafl — keys and buttons', () => {
    test.beforeEach(async ({ page }) => { await page.goto(GAME_URL); });

    test('N starts a new game', async ({ page }) => {
        await page.locator('#btn-start').click();
        await page.waitForFunction(() => turn === 'defenders' && !aiPending);
        await page.evaluate(() => {
            const from = legalMovesFrom(3, 2).length ? { c: 3, r: 2 } : { c: 2, r: 3 };
            const to = legalMovesFrom(from.c, from.r)[0];
            move(from.c, from.r, to.c, to.r);
            lost.attackers = 2;
            refresh();
        });
        await page.keyboard.press('n');
        await page.waitForFunction(() => turn === 'defenders' && !aiPending);
        const m = await page.evaluate(() => ({
            history: history.length, state, lost: { ...lost }, king: kingPos(),
        }));
        // Only the Attackers' opening move is on the stack again.
        expect(m.history).toBe(1);
        expect(m.state).toBe('playing');
        expect(m.lost).toEqual({ attackers: 0, defenders: 0 });
        expect(m.king).toEqual({ c: 3, r: 3 });
    });

    test('U takes a move back', async ({ page }) => {
        await page.locator('#btn-start').click();
        await page.waitForFunction(() => turn === 'defenders' && !aiPending);
        await page.evaluate(() => {
            const from = legalMovesFrom(3, 2).length ? { c: 3, r: 2 } : { c: 2, r: 3 };
            const to = legalMovesFrom(from.c, from.r)[0];
            move(from.c, from.r, to.c, to.r);
            refresh();
        });
        const before = await page.evaluate(() => history.length);
        await page.keyboard.press('u');
        await expect.poll(() => page.evaluate(() => history.length)).toBeLessThan(before);
    });

    test('New Game resets the board from the button', async ({ page }) => {
        await page.evaluate(() => { lost.attackers = 2; });
        await page.locator('#btn-new').click();
        expect(await page.evaluate(() => lost.attackers)).toBe(0);
        await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
    });
});

test.describe('Hnefatafl — a game in progress', () => {
    test.beforeEach(async ({ page }) => { await page.goto(GAME_URL); });

    test('the status line waits for the player before the first game', async ({ page }) => {
        await expect(page.locator('#status')).toHaveText('Attackers move first');
    });

    test('switching the board mid-game deals a fresh position and plays on', async ({ page }) => {
        await page.locator('#btn-start').click();
        await page.waitForFunction(() => turn === 'defenders' && !aiPending);
        await page.selectOption('#variant', 'tablut');
        // The Attackers open on the new board without being prodded.
        await page.waitForFunction(() => SIZE === 9 && turn === 'defenders' && !aiPending);
        const m = await page.evaluate(() => ({ state, history: history.length, king: kingPos() }));
        expect(m.state).toBe('playing');
        expect(m.history).toBe(1);
        expect(m.king).toEqual({ c: 4, r: 4 });
        await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
    });

    test('a long game runs to a finish without breaking the rules', async ({ page }) => {
        // Both sides are deterministic: the Attackers play their level, the
        // Defenders always take their first legal move. Nothing here should
        // throw, and every position must stay legal.
        const res = await page.evaluate(() => {
            newGame();
            let plies = 0;
            while (state === 'playing' && plies < 120) {
                if (turn === 'attackers') {
                    if (!aiMove()) break;
                } else {
                    const my = allMovesForSide(board, 'defenders')[0];
                    if (!my) break;
                    if (!move(my.fc, my.fr, my.tc, my.tr)) return { error: 'illegal defender move' };
                }
                plies++;
                // Exactly one King, and no soldier parked on a refuge.
                let kings = 0;
                for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
                    const p = pieceAt(c, r);
                    if (p === KING) kings++;
                    else if (p !== EMPTY && isCorner(c, r)) return { error: 'soldier on a corner' };
                }
                if (state === 'playing' && kings !== 1) return { error: 'the King went missing' };
            }
            return { plies, state, history: history.length };
        });
        expect(res.error).toBeUndefined();
        expect(res.plies).toBeGreaterThan(0);
        expect(['playing', 'attackers-win', 'defenders-win']).toContain(res.state);
        expect(res.history).toBe(res.plies);
    });
});
