const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

// Cell value constants mirrored from rules.js. The player's suns were once
// sun discs and the computer's moons moon ones.
const EMPTY = 0, SUN = 1, MOON = 2;

test.describe('The rules of Reversi', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto(GAME_URL);
        // The classic board: eight by eight, with no clouds.
        await page.evaluate(() => newJourney(CLASSIC_SKY));
    });

    // -----------------------------------------------------------------------
    // Scaffolding & initial state
    // -----------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is Two Great Lights', async ({ page }) => {
            await expect(page).toHaveTitle('Two Great Lights');
        });

        test('exposes a game object on window', async ({ page }) => {
            expect(await page.evaluate(() => typeof window.game)).toBe('object');
        });

        test('board is 8x8', async ({ page }) => {
            const dims = await page.evaluate(() => ({
                rows: game.board.length,
                cols: game.board[0].length,
            }));
            expect(dims).toEqual({ rows: 8, cols: 8 });
        });

        test('opening position has the four centre discs', async ({ page }) => {
            const cells = await page.evaluate(() => ({
                a: game.board[3][3],
                b: game.board[4][4],
                c: game.board[3][4],
                d: game.board[4][3],
            }));
            expect(cells).toEqual({ a: MOON, b: MOON, c: SUN, d: SUN });
        });

        test('all non-centre cells start empty', async ({ page }) => {
            const empties = await page.evaluate(() => {
                let n = 0;
                for (let r = 0; r < 8; r++)
                    for (let c = 0; c < 8; c++)
                        if (game.board[r][c] === 0) n++;
                return n;
            });
            expect(empties).toBe(60);
        });

        test('sun moves first', async ({ page }) => {
            expect(await page.evaluate(() => game.currentPlayer)).toBe(SUN);
        });

        test('starts in the playing state', async ({ page }) => {
            expect(await page.evaluate(() => game.state)).toBe('playing');
        });

        test('opening score is 2-2', async ({ page }) => {
            const s = await page.evaluate(() => game.scores());
            expect(s).toEqual({ sun: 2, moon: 2 });
        });

        test('HUD shows the opening scores', async ({ page }) => {
            await expect(page.locator('#sun-score')).toHaveText('2');
            await expect(page.locator('#moon-score')).toHaveText('2');
        });
    });

    // -----------------------------------------------------------------------
    // Legal move detection
    // -----------------------------------------------------------------------
    test.describe('legal moves', () => {
        test('sun has exactly four opening moves', async ({ page }) => {
            const moves = await page.evaluate(() =>
                game.legalMoves(SUN).map(([r, c]) => r + ',' + c).sort()
            );
            expect(moves).toEqual(['2,3', '3,2', '4,5', '5,4']);
        });

        test('isLegalMove is true for a flanking cell', async ({ page }) => {
            expect(await page.evaluate(() => game.isLegalMove(2, 3, SUN))).toBe(true);
        });

        test('isLegalMove is false for a non-flanking empty cell', async ({ page }) => {
            expect(await page.evaluate(() => game.isLegalMove(0, 0, SUN))).toBe(false);
        });

        test('isLegalMove is false for an occupied cell', async ({ page }) => {
            expect(await page.evaluate(() => game.isLegalMove(3, 3, SUN))).toBe(false);
        });

        test('moon also has four opening moves', async ({ page }) => {
            const n = await page.evaluate(() => game.legalMoves(MOON).length);
            expect(n).toBe(4);
        });
    });

    // -----------------------------------------------------------------------
    // Playing a move / flipping
    // -----------------------------------------------------------------------
    test.describe('playing a move', () => {
        test('playing (2,3) as sun flips the flanked moon disc', async ({ page }) => {
            const res = await page.evaluate(() => {
                const ok = game.play(2, 3);
                return {
                    ok,
                    placed: game.board[2][3],
                    flipped: game.board[3][3], // was moon, now sun
                };
            });
            expect(res.ok).toBe(true);
            expect(res.placed).toBe(SUN);
            expect(res.flipped).toBe(SUN);
        });

        test('a legal move updates the score to 4-1', async ({ page }) => {
            const s = await page.evaluate(() => {
                game.play(2, 3);
                return game.scores();
            });
            expect(s).toEqual({ sun: 4, moon: 1 });
        });

        test('the turn passes to moon after a sun move', async ({ page }) => {
            const p = await page.evaluate(() => {
                game.play(2, 3);
                return game.currentPlayer;
            });
            expect(p).toBe(MOON);
        });

        test('an illegal move is rejected and changes nothing', async ({ page }) => {
            const res = await page.evaluate(() => {
                const ok = game.play(0, 0);
                return { ok, player: game.currentPlayer, scores: game.scores() };
            });
            expect(res.ok).toBe(false);
            expect(res.player).toBe(SUN);
            expect(res.scores).toEqual({ sun: 2, moon: 2 });
        });

        test('cannot play on an occupied cell', async ({ page }) => {
            expect(await page.evaluate(() => game.play(3, 3))).toBe(false);
        });

        test('flipping captures a run of two in one direction', async ({ page }) => {
            const res = await page.evaluate(() => {
                // Row 4: sun at col 1, moon at cols 2 and 3, empty at col 4.
                const g = Array.from({ length: 8 }, () => Array(8).fill(0));
                g[4][1] = 1; g[4][2] = 2; g[4][3] = 2;
                game.setBoard(g, 1); // sun to move
                const ok = game.play(4, 4); // flanks (4,2)&(4,3)
                return {
                    ok,
                    c2: game.board[4][2],
                    c3: game.board[4][3],
                    c4: game.board[4][4],
                };
            });
            expect(res.ok).toBe(true);
            expect(res).toMatchObject({ c2: SUN, c3: SUN, c4: SUN });
        });
    });

    // -----------------------------------------------------------------------
    // Passing & game over (via the setBoard hook)
    // -----------------------------------------------------------------------
    test.describe('passing and game over', () => {
        test('a player with no move is passed automatically', async ({ page }) => {
            const player = await page.evaluate(() => {
                // Board where sun (to move) has no legal move but moon does.
                // Fill top rows with moon, leave a spot only moon can use.
                const g = Array.from({ length: 8 }, () => Array(8).fill(0));
                // A lone moon disc with an adjacent sun gives moon a move but
                // sun nothing to flank.
                g[0][0] = 2; g[0][1] = 1; // moon, sun
                // Sun has no way to flank (no moon between two suns anywhere).
                game.setBoard(g, 1); // ask sun to move
                return game.currentPlayer;
            });
            // Sun cannot move, so the turn is handed to moon.
            expect(player).toBe(MOON);
        });

        test('game ends when neither player can move', async ({ page }) => {
            const res = await page.evaluate(() => {
                // Completely full board, sun leads 3 to 1 in this corner sample.
                const g = Array.from({ length: 8 }, () => Array(8).fill(1)); // all sun
                g[0][0] = 2; // one moon
                game.setBoard(g, 1);
                return { state: game.state, winner: game.winner };
            });
            expect(res.state).toBe('gameover');
            expect(res.winner).toBe('sun');
        });

        test('a tied full board is a draw', async ({ page }) => {
            const res = await page.evaluate(() => {
                const g = Array.from({ length: 8 }, (_, r) =>
                    Array.from({ length: 8 }, () => (r < 4 ? 1 : 2))
                );
                game.setBoard(g, 1);
                return { state: game.state, winner: game.winner, scores: game.scores() };
            });
            expect(res.state).toBe('gameover');
            expect(res.scores).toEqual({ sun: 32, moon: 32 });
            expect(res.winner).toBe('draw');
        });

        test('moon wins when it has more discs on a locked board', async ({ page }) => {
            const winner = await page.evaluate(() => {
                const g = Array.from({ length: 8 }, () => Array(8).fill(2)); // all moon
                g[0][0] = 1;
                game.setBoard(g, 1);
                return game.winner;
            });
            expect(winner).toBe('moon');
        });
    });

    // -----------------------------------------------------------------------
    // AI opponent
    // -----------------------------------------------------------------------
    test.describe('AI', () => {
        test('aiMove plays a legal moon move and changes the board', async ({ page }) => {
            const res = await page.evaluate(() => {
                game.play(2, 3);          // sun moves, now moon's turn
                const before = game.scores().moon;
                const legalBefore = game.legalMoves(MOON).length;
                game.aiMove();            // moon responds
                return {
                    legalBefore,
                    moonBefore: before,
                    moonAfter: game.scores().moon,
                    player: game.currentPlayer,
                };
            });
            expect(res.legalBefore).toBeGreaterThan(0);
            // Moon placed a disc and flipped at least one sun -> count rose.
            expect(res.moonAfter).toBeGreaterThan(res.moonBefore);
        });

        test('aiMove prefers a corner when one is available', async ({ page }) => {
            const corner = await page.evaluate(() => {
                Math.random = () => 0.99;     // no move made without thinking
                // Set up so that moon can take corner (0,0) by flanking (0,1)
                // over a sun disc, and give a duller alternative elsewhere.
                const g = Array.from({ length: 8 }, () => Array(8).fill(0));
                g[0][1] = 1; g[0][2] = 2;     // moon can play (0,0) to take corner
                g[5][5] = 1; g[5][6] = 2;     // moon can also play (5,4)... a plain move
                g[4][4] = 2; g[7][7] = 2;     // enough discs to be past the opening
                game.setBoard(g, 2);          // moon to move
                game.aiMove();
                return game.board[0][0];      // did the AI grab the corner?
            });
            expect(corner).toBe(MOON);
        });

        test('aiMove does nothing when it is not moon to move', async ({ page }) => {
            const res = await page.evaluate(() => {
                const before = JSON.stringify(game.board);
                game.aiMove(); // sun to move -> no-op
                return { changed: JSON.stringify(game.board) !== before, player: game.currentPlayer };
            });
            expect(res.changed).toBe(false);
            expect(res.player).toBe(SUN);
        });
    });

    // -----------------------------------------------------------------------
    // Reset
    // -----------------------------------------------------------------------
    test.describe('reset', () => {
        test('reset restores the opening position', async ({ page }) => {
            const res = await page.evaluate(() => {
                game.play(2, 3);
                game.reset();
                return {
                    player: game.currentPlayer,
                    state: game.state,
                    scores: game.scores(),
                    centre: [game.board[3][3], game.board[4][4], game.board[3][4], game.board[4][3]],
                };
            });
            expect(res.player).toBe(SUN);
            expect(res.state).toBe('playing');
            expect(res.scores).toEqual({ sun: 2, moon: 2 });
            expect(res.centre).toEqual([MOON, MOON, SUN, SUN]);
        });

        test('Restart button resets the board', async ({ page }) => {
            await page.evaluate(() => game.play(2, 3));
            await page.locator('#btn-restart').click();
            const s = await page.evaluate(() => game.scores());
            expect(s).toEqual({ sun: 2, moon: 2 });
        });

        test('pressing R resets the board', async ({ page }) => {
            await page.evaluate(() => game.play(2, 3));
            await page.keyboard.press('r');
            const s = await page.evaluate(() => game.scores());
            expect(s).toEqual({ sun: 2, moon: 2 });
        });
    });

    // -----------------------------------------------------------------------
    // Pointer input
    // -----------------------------------------------------------------------
    test.describe('input', () => {
        async function clickSquare(page, r, c) {
            const box = await page.locator('#canvas').boundingBox();
            const p = await page.evaluate(([row, col]) => squareCentre(row, col), [r, c]);
            await page.mouse.click(box.x + p.x, box.y + p.y);
        }

        test('clicking a legal cell places a sun disc there', async ({ page }) => {
            await clickSquare(page, 2, 3);
            expect(await page.evaluate(() => game.board[2][3])).toBe(SUN);
        });

        test('clicking an illegal cell does nothing', async ({ page }) => {
            await clickSquare(page, 0, 0);
            expect(await page.evaluate(() => game.board[0][0])).toBe(EMPTY);
        });

        test('the AI eventually replies after a human move', async ({ page }) => {
            await clickSquare(page, 2, 3);
            await page.waitForFunction(() => game.currentPlayer === SUN && game.scores().moon >= 2);
            const { sun, moon } = await page.evaluate(() => game.scores());
            expect(sun + moon).toBe(6);
        });
    });
});
