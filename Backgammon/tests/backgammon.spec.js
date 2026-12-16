const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

// Start a game, wipe the board and lay out an exact position with the computer
// disabled, so a test owns every checker on the table.
//   place = { w: { <point>: count }, b: { <point>: count },
//             barW, barB, offW, offB }
async function setup(page, place = {}, player = 'white') {
    await page.evaluate(
        ({ place, player }) => {
            startGame();
            aiEnabled = false;
            if (place.w || place.b) {
                pos.pts = new Array(24).fill(0);
                for (const [p, n] of Object.entries(place.w || {})) pos.pts[p - 1] = n;
                for (const [p, n] of Object.entries(place.b || {})) pos.pts[p - 1] = -n;
            }
            pos.barW = place.barW || 0;
            pos.barB = place.barB || 0;
            pos.offW = place.offW || 0;
            pos.offB = place.offB || 0;
            currentPlayer = player;
            state = 'rolling';
            dice = [];
            moves = [];
            selected = null;
            message = '';
            sync();
        },
        { place, player }
    );
}

// Roll a known pair of dice.
async function roll(page, values) {
    await page.evaluate((values) => {
        diceQueue = values.slice();
        rollDice();
    }, values);
}

// Click a canvas pixel, wherever the canvas sits on the page, whatever size it
// has been fitted to and whichever orientation it is in.
async function clickBoard(page, x, y) {
    const canvas = page.locator('#canvas');
    const box = await canvas.boundingBox();
    const size = await canvas.evaluate((c) => ({ w: c.width, h: c.height }));
    await page.mouse.click(box.x + (x / size.w) * box.width, box.y + (y / size.h) * box.height);
}

// Click the board where point `n` (1-24) is drawn, asking the page itself where
// that is so the test reads the same in either orientation.
async function clickPointN(page, n, slot = 0) {
    const p = await page.evaluate(({ n, slot }) => stackPos(n - 1, slot), { n, slot });
    await clickBoard(page, p.x, p.y);
}

// Lay the page out for a given window size and let the board re-fit.
async function resize(page, width, height) {
    await page.setViewportSize({ width, height });
    await page.waitForFunction(
        ([w]) => window.innerWidth === w, [width], { timeout: 3000 }
    );
    await page.waitForTimeout(120);
}

const snapshot = (page) =>
    page.evaluate(() => ({
        pts: pos.pts.slice(),
        barW: pos.barW,
        barB: pos.barB,
        offW: pos.offW,
        offB: pos.offB,
        moves: moves.slice(),
        currentPlayer,
        state,
    }));

test.describe('Backgammon', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto(GAME_URL);
    });

    // -----------------------------------------------------------------------
    // Initial state
    // -----------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is Backgammon', async ({ page }) => {
            await expect(page).toHaveTitle('Backgammon');
        });

        test('start overlay is visible', async ({ page }) => {
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('state starts as ready', async ({ page }) => {
            expect(await page.evaluate(() => state)).toBe('ready');
        });

        test('canvas is sized by the board layout, not by a fixed attribute', async ({ page }) => {
            const m = await page.evaluate(() => ({
                w: canvas.width, h: canvas.height, lw: L.w, lh: L.h,
            }));
            expect(m.w).toBe(m.lw);
            expect(m.h).toBe(m.lh);
        });

        test('board has 24 points', async ({ page }) => {
            expect(await page.evaluate(() => pos.pts.length)).toBe(24);
        });

        test('opening position is the standard one', async ({ page }) => {
            expect(await page.evaluate(() => pos.pts.slice())).toEqual([
                -2, 0, 0, 0, 0, 5, 0, 3, 0, 0, 0, -5,
                5, 0, 0, 0, -3, 0, -5, 0, 0, 0, 0, 2,
            ]);
        });

        test('each side starts with fifteen checkers', async ({ page }) => {
            expect(await page.evaluate(() => ({
                white: checkerCount('white'),
                black: checkerCount('black'),
            }))).toEqual({ white: 15, black: 15 });
        });

        test('both pip counts start at 167', async ({ page }) => {
            expect(await page.evaluate(() => ({
                white: pipCount('white'),
                black: pipCount('black'),
            }))).toEqual({ white: 167, black: 167 });
        });

        test('nothing is on the bar or borne off', async ({ page }) => {
            expect(await page.evaluate(() => [pos.barW, pos.barB, pos.offW, pos.offB]))
                .toEqual([0, 0, 0, 0]);
        });
    });

    // -----------------------------------------------------------------------
    // Starting and restarting
    // -----------------------------------------------------------------------
    test.describe('starting a game', () => {
        test('Start hides the overlay and waits for a roll', async ({ page }) => {
            await page.click('#btn-start');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
            expect(await page.evaluate(() => ({ state, currentPlayer })))
                .toEqual({ state: 'rolling', currentPlayer: 'white' });
        });

        test('the roll button is enabled while waiting to roll', async ({ page }) => {
            await page.click('#btn-start');
            await expect(page.locator('#btn-roll')).toBeEnabled();
        });

        test('the roll button is disabled once dice are in hand', async ({ page }) => {
            await setup(page, { w: { 6: 5 } });
            await roll(page, [3, 5]);
            await expect(page.locator('#btn-roll')).toBeDisabled();
        });

        test('R restarts to the opening position', async ({ page }) => {
            await setup(page, { w: { 1: 15 }, offB: 4 });
            await page.keyboard.press('r');
            expect(await page.evaluate(() => ({
                pip: pipCount('white'),
                offB: pos.offB,
                state,
                player: currentPlayer,
            }))).toEqual({ pip: 167, offB: 0, state: 'rolling', player: 'white' });
        });
    });

    // -----------------------------------------------------------------------
    // Dice
    // -----------------------------------------------------------------------
    test.describe('dice', () => {
        test('a roll gives two moves', async ({ page }) => {
            await setup(page);
            await roll(page, [3, 5]);
            expect(await page.evaluate(() => ({ dice: dice.slice(), moves: moves.slice(), state })))
                .toEqual({ dice: [3, 5], moves: [3, 5], state: 'moving' });
        });

        test('doubles give four moves', async ({ page }) => {
            await setup(page);
            await roll(page, [4, 4]);
            expect(await page.evaluate(() => moves.slice())).toEqual([4, 4, 4, 4]);
        });

        test('real rolls only ever produce 1-6', async ({ page }) => {
            const values = await page.evaluate(() => {
                startGame();
                aiEnabled = false;
                const seen = [];
                for (let i = 0; i < 200; i++) {
                    const d = rollDie();
                    seen.push(d);
                }
                return seen;
            });
            expect(values.every((v) => Number.isInteger(v) && v >= 1 && v <= 6)).toBe(true);
            expect(new Set(values).size).toBe(6);
        });

        test('cannot roll while moves are still in hand', async ({ page }) => {
            await setup(page);
            await roll(page, [3, 5]);
            await roll(page, [1, 1]);
            expect(await page.evaluate(() => moves.slice())).toEqual([3, 5]);
        });
    });

    // -----------------------------------------------------------------------
    // Moving
    // -----------------------------------------------------------------------
    test.describe('moving', () => {
        test('white moves down the board', async ({ page }) => {
            await setup(page, { w: { 24: 2 } });
            await roll(page, [3, 5]);
            await page.evaluate(() => applyMove({ from: 23, to: 20, die: 3 }));
            const s = await snapshot(page);
            expect(s.pts[23]).toBe(1);
            expect(s.pts[20]).toBe(1);
            expect(s.moves).toEqual([5]);
        });

        test('dark moves up the board', async ({ page }) => {
            await setup(page, { b: { 1: 2 } }, 'black');
            await roll(page, [3, 5]);
            await page.evaluate(() => applyMove({ from: 0, to: 3, die: 3 }));
            const s = await snapshot(page);
            expect(s.pts[0]).toBe(-1);
            expect(s.pts[3]).toBe(-1);
        });

        test('a point held by two enemy checkers is closed', async ({ page }) => {
            await setup(page, { w: { 6: 2 }, b: { 5: 2, 4: 2, 3: 2 } });
            await roll(page, [1, 2]);
            const froms = await page.evaluate(() => legalMoves().map((m) => `${m.from}>${m.to}`));
            expect(froms).not.toContain('5>4');
            expect(froms).not.toContain('5>3');
        });

        test('a point held by one enemy checker can be hit', async ({ page }) => {
            await setup(page, { w: { 6: 2 }, b: { 5: 1 } });
            await roll(page, [1, 3]);
            await page.evaluate(() => applyMove({ from: 5, to: 4, die: 1 }));
            const s = await snapshot(page);
            expect(s.pts[4]).toBe(1);
            expect(s.barB).toBe(1);
        });

        test('hitting keeps both sides at fifteen checkers', async ({ page }) => {
            await setup(page, { w: { 6: 2 }, b: { 5: 1, 20: 14 } });
            await roll(page, [1, 3]);
            await page.evaluate(() => applyMove({ from: 5, to: 4, die: 1 }));
            expect(await page.evaluate(() => ({
                white: checkerCount('white'),
                black: checkerCount('black'),
            }))).toEqual({ white: 2, black: 15 });
        });

        test('using the last die ends the turn', async ({ page }) => {
            await setup(page, { w: { 24: 2 } });
            await roll(page, [3, 5]);
            await page.evaluate(() => {
                applyMove({ from: 23, to: 20, die: 3 });
                applyMove({ from: 23, to: 18, die: 5 });
            });
            const s = await snapshot(page);
            expect(s.moves).toEqual([]);
            expect(s.currentPlayer).toBe('black');
            expect(s.state).toBe('rolling');
        });

        test('an illegal move is rejected', async ({ page }) => {
            await setup(page, { w: { 24: 2 }, b: { 21: 2 } });
            await roll(page, [3, 5]);
            const ok = await page.evaluate(() => applyMove({ from: 23, to: 20, die: 3 }));
            expect(ok).toBe(false);
            expect((await snapshot(page)).pts[23]).toBe(2);
        });

        test('a die with no legal move is forfeited', async ({ page }) => {
            // The checker on 20 keeps white out of the bear-off, dark closes
            // points 16, 5, 4, 3 and 2, and a 5 plays 6 -> 1. After that a 4
            // has nowhere to go at all.
            await setup(page, { w: { 6: 1, 20: 1 }, b: { 16: 2, 5: 2, 4: 2, 3: 2, 2: 2 } });
            await roll(page, [4, 5]);
            await page.evaluate(() => applyMove({ from: 5, to: 0, die: 5 }));
            const s = await snapshot(page);
            expect(s.moves).toEqual([]);
            expect(s.currentPlayer).toBe('black');
        });

        test('a roll with no legal move at all passes the turn', async ({ page }) => {
            await setup(page, { w: { 6: 1 }, b: { 5: 2, 4: 2, 3: 2, 2: 2, 1: 2 } });
            await roll(page, [1, 2]);
            const s = await snapshot(page);
            expect(s.currentPlayer).toBe('black');
            expect(s.state).toBe('rolling');
            await expect(page.locator('#message')).toContainText(/no legal move/i);
        });
    });

    // -----------------------------------------------------------------------
    // The bar
    // -----------------------------------------------------------------------
    test.describe('the bar', () => {
        test('a checker on the bar must enter first', async ({ page }) => {
            await setup(page, { w: { 6: 5, 13: 5 }, barW: 1 });
            await roll(page, [2, 4]);
            const froms = await page.evaluate(() => [...new Set(legalMoves().map((m) => m.from))]);
            expect(froms).toEqual(['bar']);
        });

        test('white enters on 25 minus the die', async ({ page }) => {
            await setup(page, { w: { 6: 5 }, barW: 1 });
            await roll(page, [3, 6]);
            await page.evaluate(() => applyMove({ from: 'bar', to: 21, die: 3 }));
            const s = await snapshot(page);
            expect(s.barW).toBe(0);
            expect(s.pts[21]).toBe(1);
        });

        test('dark enters on the die', async ({ page }) => {
            await setup(page, { b: { 19: 5 }, barB: 1 }, 'black');
            await roll(page, [3, 6]);
            await page.evaluate(() => applyMove({ from: 'bar', to: 2, die: 3 }));
            const s = await snapshot(page);
            expect(s.barB).toBe(0);
            expect(s.pts[2]).toBe(-1);
        });

        test('entering can hit a blot', async ({ page }) => {
            await setup(page, { w: { 6: 5 }, b: { 22: 1 }, barW: 1 });
            await roll(page, [3, 3]);
            await page.evaluate(() => applyMove({ from: 'bar', to: 21, die: 3 }));
            const s = await snapshot(page);
            expect(s.pts[21]).toBe(1);
            expect(s.barB).toBe(1);
        });

        test('clicking an entry point enters straight from the bar', async ({ page }) => {
            await setup(page, { w: { 6: 5 }, barW: 1 });
            await roll(page, [3, 6]);
            await page.evaluate(() => clickPoint(21));   // point 22 = 25 - 3
            const s = await snapshot(page);
            expect(s.barW).toBe(0);
            expect(s.pts[21]).toBe(1);
        });

        test('while on the bar, nothing else can be picked up', async ({ page }) => {
            await setup(page, { w: { 6: 5 }, barW: 1 });
            await roll(page, [3, 6]);
            await page.evaluate(() => clickPoint(5));
            expect(await page.evaluate(() => selected)).toBe(null);
        });

        test('a closed home board means the turn is lost', async ({ page }) => {
            await setup(page, { w: { 6: 3 }, b: { 19: 2, 20: 2, 21: 2, 22: 2, 23: 2, 24: 2 }, barW: 1 });
            await roll(page, [2, 5]);
            const s = await snapshot(page);
            expect(s.barW).toBe(1);
            expect(s.currentPlayer).toBe('black');
        });
    });

    // -----------------------------------------------------------------------
    // Bearing off
    // -----------------------------------------------------------------------
    test.describe('bearing off', () => {
        test('not allowed while a checker is outside the home board', async ({ page }) => {
            await setup(page, { w: { 3: 4, 9: 1 } });
            expect(await page.evaluate(() => canBearOff('white'))).toBe(false);
        });

        test('not allowed while a checker is on the bar', async ({ page }) => {
            await setup(page, { w: { 3: 4 }, barW: 1 });
            expect(await page.evaluate(() => canBearOff('white'))).toBe(false);
        });

        test('allowed once every checker is home', async ({ page }) => {
            await setup(page, { w: { 3: 4, 1: 2 } });
            expect(await page.evaluate(() => canBearOff('white'))).toBe(true);
        });

        test('an exact die bears a checker off', async ({ page }) => {
            await setup(page, { w: { 3: 2, 1: 2 } });
            await roll(page, [3, 1]);
            await page.evaluate(() => applyMove({ from: 2, to: 'off', die: 3 }));
            const s = await snapshot(page);
            expect(s.offW).toBe(1);
            expect(s.pts[2]).toBe(1);
        });

        test('a bigger die bears off when nothing sits further back', async ({ page }) => {
            await setup(page, { w: { 2: 2 } });
            await roll(page, [5, 5]);
            const offs = await page.evaluate(() => legalMoves().filter((m) => m.to === 'off'));
            expect(offs.length).toBe(1);
            await page.evaluate(() => applyMove({ from: 1, to: 'off', die: 5 }));
            expect((await snapshot(page)).offW).toBe(1);
        });

        test('a bigger die may not skip a checker further back', async ({ page }) => {
            await setup(page, { w: { 6: 1, 2: 1 } });
            await roll(page, [5, 5]);
            const offs = await page.evaluate(() => legalMoves().filter((m) => m.to === 'off'));
            expect(offs).toEqual([]);
        });

        test('dark bears off past point 24', async ({ page }) => {
            await setup(page, { b: { 22: 2 } }, 'black');
            await roll(page, [3, 3]);
            await page.evaluate(() => applyMove({ from: 21, to: 'off', die: 3 }));
            const s = await snapshot(page);
            expect(s.offB).toBe(1);
            expect(s.pts[21]).toBe(-1);
        });

        test('the fifteenth checker off wins the game', async ({ page }) => {
            await setup(page, { w: { 1: 1 }, b: { 20: 10 }, offW: 14, offB: 5 });
            await roll(page, [1, 2]);
            await page.evaluate(() => applyMove({ from: 0, to: 'off', die: 1 }));
            expect(await page.evaluate(() => ({ state, winner, offW: pos.offW })))
                .toEqual({ state: 'over', winner: 'white', offW: 15 });
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('the overlay offers another game once one is won', async ({ page }) => {
            await setup(page, { w: { 1: 1 }, b: { 20: 10 }, offW: 14, offB: 5 });
            await roll(page, [1, 2]);
            await page.evaluate(() => applyMove({ from: 0, to: 'off', die: 1 }));
            await expect(page.locator('#btn-start')).toHaveText('Play Again');
            await page.click('#btn-start');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
            expect(await page.evaluate(() => ({ state, pip: pipCount('white') })))
                .toEqual({ state: 'rolling', pip: 167 });
        });

        test('a win with the loser on nothing is a gammon', async ({ page }) => {
            await setup(page, { w: { 1: 1 }, b: { 13: 15 }, offW: 14 });
            await roll(page, [1, 2]);
            await page.evaluate(() => applyMove({ from: 0, to: 'off', die: 1 }));
            await expect(page.locator('#overlay-sub')).toContainText(/gammon/i);
        });
    });

    // -----------------------------------------------------------------------
    // Clicking the board
    // -----------------------------------------------------------------------
    test.describe('clicking', () => {
        test('point geometry maps clicks back to points', async ({ page }) => {
            expect(await page.evaluate(() => {
                const bad = [];
                for (let i = 0; i < 24; i++) {
                    const { x, y } = stackPos(i, 0);
                    if (pointAt(x, y) !== i) bad.push([i + 1, pointAt(x, y)]);
                }
                return bad;
            })).toEqual([]);
        });

        test('the bar, the tray and the frame map to themselves', async ({ page }) => {
            expect(await page.evaluate(() => ({
                bar: pointAt(barSpot(WHITE).x, barSpot(WHITE).y),
                tray: pointAt(traySpot().x, traySpot().y),
                outside: pointAt(-5, -5),
            }))).toEqual({ bar: 'bar', tray: 'off', outside: null });
        });

        test('clicking your own point selects it', async ({ page }) => {
            await setup(page, { w: { 6: 5 } });
            await roll(page, [1, 2]);
            await clickPointN(page, 6);
            expect(await page.evaluate(() => selected)).toBe(5);
        });

        test('clicking a legal destination moves the checker', async ({ page }) => {
            await setup(page, { w: { 6: 5 } });
            await roll(page, [1, 2]);
            await clickPointN(page, 6);
            await clickPointN(page, 5);
            const s = await snapshot(page);
            expect(s.pts[5]).toBe(4);
            expect(s.pts[4]).toBe(1);
            expect(await page.evaluate(() => selected)).toBe(null);
        });

        test('clicking the selected point again cancels', async ({ page }) => {
            await setup(page, { w: { 6: 5 } });
            await roll(page, [1, 2]);
            await page.evaluate(() => clickPoint(5));
            await page.evaluate(() => clickPoint(5));
            expect(await page.evaluate(() => selected)).toBe(null);
        });

        test('an empty point cannot be selected', async ({ page }) => {
            await setup(page, { w: { 6: 5 } });
            await roll(page, [1, 2]);
            await page.evaluate(() => clickPoint(10));
            expect(await page.evaluate(() => selected)).toBe(null);
        });

        test("an enemy point cannot be selected", async ({ page }) => {
            await setup(page, { w: { 6: 5 }, b: { 12: 2 } });
            await roll(page, [1, 2]);
            await page.evaluate(() => clickPoint(11));
            expect(await page.evaluate(() => selected)).toBe(null);
        });

        test('clicking the tray bears the selected checker off', async ({ page }) => {
            await setup(page, { w: { 3: 2 } });
            await roll(page, [3, 3]);
            await page.evaluate(() => {
                clickPoint(2);
                clickPoint('off');
            });
            expect((await snapshot(page)).offW).toBe(1);
        });

        test('a selected point shows its legal destinations', async ({ page }) => {
            await setup(page, { w: { 6: 5 } });
            await roll(page, [1, 2]);
            await page.evaluate(() => clickPoint(5));
            expect(await page.evaluate(() => targetsFor(selected).map((m) => m.to).sort()))
                .toEqual([3, 4]);
        });

        test('clicks do nothing before the dice are rolled', async ({ page }) => {
            await setup(page, { w: { 6: 5 } });
            await page.evaluate(() => clickPoint(5));
            expect(await page.evaluate(() => selected)).toBe(null);
        });
    });

    // -----------------------------------------------------------------------
    // The computer opponent
    // -----------------------------------------------------------------------
    test.describe('the computer', () => {
        test('takes its turn and hands play back', async ({ page }) => {
            await page.click('#btn-start');
            await page.evaluate(() => {
                diceQueue = [6, 5];
                rollDice();
                for (const m of [{ from: 23, to: 17, die: 6 }, { from: 12, to: 7, die: 5 }]) applyMove(m);
            });
            await expect
                .poll(() => page.evaluate(() => currentPlayer), { timeout: 8000 })
                .toBe('white');
            expect(await page.evaluate(() => state)).toBe('rolling');
        });

        test('leaves fifteen checkers on each side', async ({ page }) => {
            await page.click('#btn-start');
            await page.evaluate(() => {
                diceQueue = [6, 5];
                rollDice();
                for (const m of [{ from: 23, to: 17, die: 6 }, { from: 12, to: 7, die: 5 }]) applyMove(m);
            });
            await expect
                .poll(() => page.evaluate(() => currentPlayer), { timeout: 8000 })
                .toBe('white');
            expect(await page.evaluate(() => ({
                white: checkerCount('white'),
                black: checkerCount('black'),
            }))).toEqual({ white: 15, black: 15 });
        });

        test('moves its own checkers in its own direction', async ({ page }) => {
            const before = await page.evaluate(() => {
                startGame();
                return pipCount('black');
            });
            await page.evaluate(() => {
                diceQueue = [6, 5];
                rollDice();
                for (const m of [{ from: 23, to: 17, die: 6 }, { from: 12, to: 7, die: 5 }]) applyMove(m);
            });
            await expect
                .poll(() => page.evaluate(() => currentPlayer), { timeout: 8000 })
                .toBe('white');
            const after = await page.evaluate(() => pipCount('black'));
            expect(after).toBeLessThan(before);
        });

        test('picks a sequence that uses both dice when it can', async ({ page }) => {
            const used = await page.evaluate(() => {
                startGame();
                aiEnabled = false;
                currentPlayer = 'black';
                return bestSequence(pos, 'black', [6, 5]).length;
            });
            expect(used).toBe(2);
        });
    });

    // -----------------------------------------------------------------------
    // A whole game
    // -----------------------------------------------------------------------
    test.describe('a full game', () => {
        test('plays out to a win with the checkers all accounted for', async ({ page }) => {
            const result = await page.evaluate(() => {
                startGame();
                aiEnabled = false;             // both sides driven from here
                const problems = [];
                let turns = 0;
                while (state !== 'over' && turns < 600) {
                    turns++;
                    const player = currentPlayer;
                    rollDice();
                    if (state === 'moving') {
                        for (const mv of bestSequence(pos, player, moves)) {
                            if (!applyMove(mv)) problems.push(`turn ${turns}: illegal move`);
                            if (state !== 'moving') break;
                        }
                        if (state === 'moving') pruneDice();
                    }
                    if (checkerCount('white') !== 15) problems.push(`turn ${turns}: white has ${checkerCount('white')}`);
                    if (checkerCount('black') !== 15) problems.push(`turn ${turns}: black has ${checkerCount('black')}`);
                    if (pos.pts.some((v) => Math.abs(v) > 15)) problems.push(`turn ${turns}: overstacked point`);
                    if (state === 'moving' && currentPlayer !== player) problems.push(`turn ${turns}: turn changed mid-move`);
                }
                return { turns, state, winner, offW: pos.offW, offB: pos.offB, problems };
            });
            expect(result.problems).toEqual([]);
            expect(result.state).toBe('over');
            expect([result.offW, result.offB]).toContain(15);
            expect(result.winner === 'white' ? result.offW : result.offB).toBe(15);
            expect(result.turns).toBeLessThan(600);
        });

        test('the loser never ends up with a negative pip count', async ({ page }) => {
            const pips = await page.evaluate(() => {
                startGame();
                aiEnabled = false;
                let turns = 0;
                const low = [];
                while (state !== 'over' && turns < 600) {
                    turns++;
                    const player = currentPlayer;
                    rollDice();
                    if (state === 'moving') {
                        for (const mv of bestSequence(pos, player, moves)) {
                            applyMove(mv);
                            if (state !== 'moving') break;
                        }
                        if (state === 'moving') pruneDice();
                    }
                    low.push(Math.min(pipCount('white'), pipCount('black')));
                }
                return low;
            });
            expect(pips.every((v) => v >= 0)).toBe(true);
        });
    });

    // -----------------------------------------------------------------------
    // HUD
    // -----------------------------------------------------------------------
    test.describe('HUD', () => {
        test('shows both pip counts', async ({ page }) => {
            await page.click('#btn-start');
            await expect(page.locator('#white-pips')).toHaveText('167');
            await expect(page.locator('#black-pips')).toHaveText('167');
        });

        test('pip count falls as you move', async ({ page }) => {
            await setup(page, { w: { 24: 2 } });
            await roll(page, [3, 5]);
            await page.evaluate(() => applyMove({ from: 23, to: 20, die: 3 }));
            await expect(page.locator('#white-pips')).toHaveText('45');
        });

        test('shows borne-off counts', async ({ page }) => {
            await setup(page, { w: { 3: 2 }, offW: 3, offB: 7 });
            await expect(page.locator('#white-off')).toHaveText('3');
            await expect(page.locator('#black-off')).toHaveText('7');
        });

        test('says whose turn it is', async ({ page }) => {
            await setup(page, { w: { 6: 5 } });
            await expect(page.locator('#turn-indicator')).toContainText(/your/i);
            await setup(page, { b: { 6: 5 } }, 'black');
            await expect(page.locator('#turn-indicator')).toContainText(/computer/i);
        });

        test('bar counts appear when a checker is hit', async ({ page }) => {
            await setup(page, { w: { 6: 2 }, b: { 5: 1 } });
            await roll(page, [1, 3]);
            await page.evaluate(() => applyMove({ from: 5, to: 4, die: 1 }));
            await expect(page.locator('#black-bar')).toHaveText('1');
        });
    });

    // -----------------------------------------------------------------------
    // A board that fits the screen it is on
    // -----------------------------------------------------------------------
    test.describe('the board fits its screen', () => {
        const sizes = [
            { name: 'a desktop window', w: 1280, h: 720 },
            { name: 'a small laptop', w: 1024, h: 640 },
            { name: 'a narrow window', w: 700, h: 900 },
            { name: 'a phone held upright', w: 390, h: 844 },
            { name: 'a phone held sideways', w: 844, h: 390 },
            { name: 'a tablet', w: 820, h: 1180 },
        ];

        for (const s of sizes) {
            test(`fits ${s.name}`, async ({ page }) => {
                await resize(page, s.w, s.h);
                const m = await page.evaluate(() => ({
                    board: canvas.getBoundingClientRect(),
                    doc: document.documentElement.scrollWidth,
                    innerW: window.innerWidth,
                    innerH: window.innerHeight,
                    bodyH: document.body.scrollHeight,
                    r: L.r,
                    min: MIN_R,
                    max: MAX_R,
                }));
                // Never wider than the window, and no sideways scrolling.
                expect(m.board.width).toBeLessThanOrEqual(m.innerW);
                expect(m.doc).toBeLessThanOrEqual(m.innerW + 1);
                // The whole page, board included, fits the height.
                expect(m.bodyH).toBeLessThanOrEqual(m.innerH + 1);
                // Checkers stay a sensible size.
                expect(m.r).toBeGreaterThanOrEqual(m.min);
                expect(m.r).toBeLessThanOrEqual(m.max);
            });
        }

        test('a tall narrow window uses the upright layout', async ({ page }) => {
            await resize(page, 390, 844);
            expect(await page.evaluate(() => L.portrait)).toBe(true);
        });

        test('a wide window uses the long layout', async ({ page }) => {
            await resize(page, 1280, 720);
            expect(await page.evaluate(() => L.portrait)).toBe(false);
        });

        test('the board grows again when the window grows', async ({ page }) => {
            await resize(page, 700, 500);
            const small = await page.evaluate(() => L.r);
            await resize(page, 1400, 900);
            const big = await page.evaluate(() => L.r);
            expect(big).toBeGreaterThan(small);
        });

        test('clicks land on the right point in the upright layout', async ({ page }) => {
            await resize(page, 390, 844);
            expect(await page.evaluate(() => L.portrait)).toBe(true);
            await setup(page, { w: { 6: 5 } });
            await roll(page, [1, 2]);
            await clickPointN(page, 6);
            expect(await page.evaluate(() => selected)).toBe(5);
            await clickPointN(page, 4);
            const s = await snapshot(page);
            expect(s.pts[5]).toBe(4);
            expect(s.pts[3]).toBe(1);
        });

        test('every point round-trips in the upright layout', async ({ page }) => {
            await resize(page, 390, 844);
            expect(await page.evaluate(() => {
                const bad = [];
                for (let i = 0; i < 24; i++) {
                    const { x, y } = stackPos(i, 0);
                    if (pointAt(x, y) !== i) bad.push([i + 1, pointAt(x, y)]);
                }
                return bad;
            })).toEqual([]);
        });

        test('the bar and the tray round-trip in the upright layout', async ({ page }) => {
            await resize(page, 390, 844);
            expect(await page.evaluate(() => ({
                bar: pointAt(barSpot(WHITE).x, barSpot(WHITE).y),
                barB: pointAt(barSpot(BLACK).x, barSpot(BLACK).y),
                tray: pointAt(traySpot().x, traySpot().y),
            }))).toEqual({ bar: 'bar', barB: 'bar', tray: 'off' });
        });

        test('bearing off by tapping the tray works in the upright layout', async ({ page }) => {
            await resize(page, 390, 844);
            await setup(page, { w: { 3: 2 } });
            await roll(page, [3, 3]);
            await clickPointN(page, 3);
            const t = await page.evaluate(() => traySpot());
            await clickBoard(page, t.x, t.y);
            expect((await snapshot(page)).offW).toBe(1);
        });

        test('the canvas is laid out at its own pixel size', async ({ page }) => {
            const m = await page.evaluate(() => ({
                attrW: canvas.width,
                attrH: canvas.height,
                cssW: Math.round(parseFloat(canvas.style.width)),
                cssH: Math.round(parseFloat(canvas.style.height)),
            }));
            expect(m.cssW).toBe(m.attrW);
            expect(m.cssH).toBe(m.attrH);
        });
    });

    // -----------------------------------------------------------------------
    // Three levels of computer play
    // -----------------------------------------------------------------------
    test.describe('levels', () => {
        test('three levels are offered, Steady by default', async ({ page }) => {
            await expect(page.locator('#difficulty')).toBeVisible();
            expect(await page.locator('#difficulty option').allTextContents())
                .toEqual(['Gentle', 'Steady', 'Sharp']);
            expect(await page.evaluate(() => difficulty)).toBe('steady');
        });

        test('choosing a level changes how the computer plays', async ({ page }) => {
            await page.selectOption('#difficulty', 'sharp');
            expect(await page.evaluate(() => difficulty)).toBe('sharp');
            expect(await page.evaluate(() => LEVELS[difficulty].lookahead)).toBe(true);
        });

        test('the chosen level is remembered', async ({ page }) => {
            await page.selectOption('#difficulty', 'gentle');
            await page.reload();
            expect(await page.evaluate(() => difficulty)).toBe('gentle');
            await expect(page.locator('#difficulty')).toHaveValue('gentle');
        });

        test('the level survives a restart', async ({ page }) => {
            await page.selectOption('#difficulty', 'sharp');
            await page.evaluate(() => startGame());
            expect(await page.evaluate(() => difficulty)).toBe('sharp');
        });

        test('only Sharp looks a roll ahead, only Gentle plays loose', async ({ page }) => {
            const m = await page.evaluate(() => ({
                gentle: { ...LEVELS.gentle },
                steady: { ...LEVELS.steady },
                sharp: { ...LEVELS.sharp },
            }));
            // Gentle scores the race and nothing else.
            expect(m.gentle.blot).toBe(0);
            expect(m.gentle.point).toBe(0);
            expect(m.gentle.slip).toBeGreaterThan(0);
            // Steady and Sharp weigh the same terms; only the depth differs.
            expect(m.sharp.blot).toBe(m.steady.blot);
            expect(m.sharp.point).toBe(m.steady.point);
            expect(m.steady.slip).toBe(0);
            expect(m.sharp.slip).toBe(0);
            expect(m.gentle.lookahead).toBe(false);
            expect(m.steady.lookahead).toBe(false);
            expect(m.sharp.lookahead).toBe(true);
        });

        test('every level plays a legal sequence', async ({ page }) => {
            for (const level of ['gentle', 'steady', 'sharp']) {
                const ok = await page.evaluate((level) => {
                    difficulty = level;
                    const p = initialPosition();
                    const seq = aiSequence(p, BLACK, [3, 1]);
                    const cur = clonePos(p);
                    const left = [3, 1];
                    for (const mv of seq) {
                        const legal = movesForPos(cur, BLACK, left)
                            .some((m) => m.from === mv.from && m.to === mv.to && m.die === mv.die);
                        if (!legal) return false;
                        applyMoveTo(cur, BLACK, mv);
                        left.splice(left.indexOf(mv.die), 1);
                    }
                    return seq.length > 0;
                }, level);
                expect(ok, `${level} plays a legal sequence`).toBe(true);
            }
        });

        test('the reply weighs all twenty-one rolls, doubles half as often', async ({ page }) => {
            const m = await page.evaluate(() => ({
                count: ROLLS.length,
                ways: ROLLS.reduce((t, [, , w]) => t + w, 0),
                doubles: ROLLS.filter(([a, b]) => a === b).map(([, , w]) => w),
            }));
            expect(m.count).toBe(21);
            expect(m.ways).toBe(36);
            expect(m.doubles).toEqual([1, 1, 1, 1, 1, 1]);
        });

        test('sequences are ranked best first, and the best is what Steady plays', async ({ page }) => {
            const m = await page.evaluate(() => {
                difficulty = 'steady';
                const p = initialPosition();
                const ranked = rankedSequences(p, BLACK, [3, 1]);
                const scores = ranked.map((r) => r.score);
                const sorted = scores.slice().sort((a, b) => b - a);
                const key = (q) => q.map((mv) => `${mv.from}>${mv.to}`).join(',');
                return {
                    many: ranked.length,
                    ordered: JSON.stringify(scores) === JSON.stringify(sorted),
                    bestIsPlayed: key(ranked[0].seq) === key(bestSequence(p, BLACK, [3, 1])),
                    carriesPosition: !!ranked[0].pos && ranked[0].pos.pts.length === 24,
                };
            });
            expect(m.many).toBeGreaterThan(1);
            expect(m.ordered).toBe(true);
            expect(m.bestIsPlayed).toBe(true);
            expect(m.carriesPosition).toBe(true);
        });

        test('Sharp weighs the reply to several sequences, not just the best', async ({ page }) => {
            const calls = await page.evaluate(() => {
                difficulty = 'sharp';
                let n = 0;
                const real = replyScore;
                replyScore = (...args) => { n++; return real(...args); };
                lookaheadSequence(initialPosition(), BLACK, [3, 1]);
                replyScore = real;
                return n;
            });
            expect(calls).toBeGreaterThan(1);
            expect(calls).toBeLessThanOrEqual(6);
        });

        test('Sharp leaves no shot where Steady leaves several', async ({ page }) => {
            // Dark has 3-3 to play. Running its lone back checker up the board
            // scores best on the position alone, and hands white a shot at it;
            // looking at the replies finds the quiet play instead.
            const m = await page.evaluate(() => {
                const p = { pts: new Array(24).fill(0), barW: 0, barB: 0, offW: 0, offB: 0 };
                p.pts[0] = 3; p.pts[1] = 4; p.pts[10] = 2;      // white
                p.pts[20] = 2; p.pts[21] = 2; p.pts[23] = 2;
                p.pts[8] = -1; p.pts[18] = -3;                  // dark
                p.pts[19] = -3; p.pts[22] = -8;
                const pips = [3, 3, 3, 3];
                // Direct shots white would have on dark's blots afterwards.
                const shotsAfter = (seq) => {
                    const after = clonePos(p);
                    for (const mv of seq) applyMoveTo(after, BLACK, mv);
                    let n = 0;
                    for (let i = 0; i < POINTS; i++) {
                        if (after.pts[i] !== -1) continue;
                        for (let d = 1; d <= 6; d++) {
                            if (i + d < POINTS && after.pts[i + d] > 0) n++;
                        }
                    }
                    return n;
                };
                difficulty = 'steady';
                const steady = shotsAfter(bestSequence(p, BLACK, pips));
                difficulty = 'sharp';
                const sharp = shotsAfter(lookaheadSequence(p, BLACK, pips));
                return { steady, sharp, checkers: checkerCountPos(p, BLACK) };
            });
            expect(m.checkers).toBe(15);
            expect(m.steady).toBeGreaterThan(0);
            expect(m.sharp).toBe(0);
        });

        test('Sharp takes the win rather than weigh a reply that cannot come', async ({ page }) => {
            const m = await page.evaluate(() => {
                difficulty = 'sharp';
                const p = { pts: new Array(24).fill(0), barW: 0, barB: 0, offW: 0, offB: 13 };
                p.pts[22] = -1;   // dark's last two checkers, both home
                p.pts[23] = -1;
                p.pts[0] = 15;    // white, nowhere near home
                const seq = lookaheadSequence(p, BLACK, [2, 1]);
                const after = clonePos(p);
                for (const mv of seq) applyMoveTo(after, BLACK, mv);
                const won = { pts: new Array(24).fill(0), barW: 0, barB: 0, offW: 0, offB: 15 };
                return { off: after.offB, wonScore: replyScore(won, BLACK) };
            });
            expect(m.off).toBe(15);
            expect(m.wonScore).toBe(Infinity);
        });

        test('Gentle plays the race and ignores the blot', async ({ page }) => {
            // Gentle scores a position purely on the race, so a blot of its
            // own costs it nothing where Steady marks it down.
            const m = await page.evaluate(() => {
                const p = { pts: new Array(24).fill(0), barW: 0, barB: 0, offW: 0, offB: 0 };
                p.pts[17] = -1;   // dark blot on point 18
                p.pts[20] = 2;    // white three pips behind it
                const score = (level) => { difficulty = level; return evaluate(p, BLACK); };
                return { gentle: score('gentle'), steady: score('steady') };
            });
            expect(m.gentle).toBeGreaterThan(m.steady);
        });

        test('the level shows on the start screen', async ({ page }) => {
            await page.selectOption('#difficulty', 'sharp');
            await expect(page.locator('#level-name')).toContainText(/sharp/i);
        });
    });

    // -----------------------------------------------------------------------
    // Taking a move back
    // -----------------------------------------------------------------------
    test.describe('undo', () => {
        test('the undo button starts disabled', async ({ page }) => {
            await setup(page, { w: { 6: 5 } });
            await expect(page.locator('#btn-undo')).toBeDisabled();
        });

        test('undo puts the checker and the die back', async ({ page }) => {
            await setup(page, { w: { 6: 5 } });
            await roll(page, [1, 2]);
            const before = await snapshot(page);
            await page.evaluate(() => applyMove({ from: 5, to: 4, die: 1 }));
            expect((await snapshot(page)).pts[4]).toBe(1);
            await page.click('#btn-undo');
            const after = await snapshot(page);
            expect(after.pts).toEqual(before.pts);
            expect(after.moves.slice().sort()).toEqual(before.moves.slice().sort());
            expect(after.currentPlayer).toBe('white');
            expect(after.state).toBe('moving');
        });

        test('undo is enabled once a move has been made', async ({ page }) => {
            await setup(page, { w: { 6: 5 } });
            await roll(page, [1, 2]);
            await expect(page.locator('#btn-undo')).toBeDisabled();
            await page.evaluate(() => applyMove({ from: 5, to: 4, die: 1 }));
            await expect(page.locator('#btn-undo')).toBeEnabled();
        });

        test('undo steps back one move at a time', async ({ page }) => {
            // Doubles give four moves, so the turn is still open after two.
            await setup(page, { w: { 6: 5 } });
            await roll(page, [1, 1]);
            await page.evaluate(() => {
                applyMove({ from: 5, to: 4, die: 1 });
                applyMove({ from: 5, to: 4, die: 1 });
            });
            expect((await snapshot(page)).pts[4]).toBe(2);
            await page.evaluate(() => undoMove());
            let s = await snapshot(page);
            expect(s.pts[4]).toBe(1);
            expect(s.pts[5]).toBe(4);
            expect(s.moves.length).toBe(3);
            await page.evaluate(() => undoMove());
            s = await snapshot(page);
            expect(s.pts[4]).toBe(0);
            expect(s.pts[5]).toBe(5);
            expect(s.moves.length).toBe(4);
            await expect(page.locator('#btn-undo')).toBeDisabled();
        });

        test('undo restores a checker it knocked onto the bar', async ({ page }) => {
            await setup(page, { w: { 6: 2 }, b: { 5: 1 } });
            await roll(page, [1, 3]);
            await page.evaluate(() => applyMove({ from: 5, to: 4, die: 1 }));
            expect((await snapshot(page)).barB).toBe(1);
            await page.evaluate(() => undoMove());
            const s = await snapshot(page);
            expect(s.barB).toBe(0);
            expect(s.pts[4]).toBe(-1);
        });

        test('the u key takes a move back', async ({ page }) => {
            await setup(page, { w: { 6: 5 } });
            await roll(page, [1, 2]);
            await page.evaluate(() => applyMove({ from: 5, to: 4, die: 1 }));
            await page.keyboard.press('u');
            expect((await snapshot(page)).pts[4]).toBe(0);
        });

        test('there is nothing to undo once the turn has passed', async ({ page }) => {
            await setup(page, { w: { 6: 1 } });
            await roll(page, [1, 2]);
            await page.evaluate(() => {
                applyMove({ from: 5, to: 4, die: 1 });
                applyMove({ from: 4, to: 2, die: 2 });
            });
            expect(await page.evaluate(() => currentPlayer)).toBe('black');
            await expect(page.locator('#btn-undo')).toBeDisabled();
        });

        test('undo cannot take back the computer moves', async ({ page }) => {
            await setup(page, { b: { 6: 5 } }, 'black');
            await roll(page, [1, 2]);
            await page.evaluate(() => applyMove({ from: 5, to: 6, die: 1 }));
            await expect(page.locator('#btn-undo')).toBeDisabled();
        });
    });
});
