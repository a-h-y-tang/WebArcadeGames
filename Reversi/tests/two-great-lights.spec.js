const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

const overlay = (page) => page.locator('#overlay');
const title = (page) => page.locator('#overlay-title');

/** Opens the game with no waiting before the moon's reply or the result. */
async function open(page) {
    await page.goto(GAME_URL);
    await page.evaluate(() => { pace.reply = pace.pass = pace.result = 0; });
}

/** Leaves one empty square, a1, and plays it. The winner has all but a few discs. */
async function finishWith(page, winner) {
    await page.evaluate((side) => {
        const grid = game.board.map((row) => row.map((v) => (v === CLOUD ? CLOUD : side)));
        grid[0] = grid[0].map(() => MOON);
        grid[0][0] = EMPTY;
        grid[0][2] = SUN;
        game.setBoard(grid, SUN);
        choose(0, 0);
    }, winner === 'sun' ? 1 : 2);
}

test.describe('Two Great Lights', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test.describe('the twelve skies', () => {
        test('there are twelve, each with a name, a verse and a fair start', async ({ page }) => {
            const skies = await page.evaluate(() => SKIES.map((s, i) => {
                newJourney(i + 1);
                return {
                    name: s.name, ref: s.ref, verse: s.verse, size: game.size,
                    counts: game.scores(), moves: game.legalMoves(SUN).length,
                    playable: game.board.flat().filter((v) => v !== CLOUD).length,
                };
            }));
            expect(skies).toHaveLength(12);
            expect(new Set(skies.map((s) => s.name)).size).toBe(12);
            for (const s of skies) {
                expect(s.ref).toMatch(/\d+:\d+/);
                expect(s.verse.length).toBeGreaterThan(10);
                expect([6, 8]).toContain(s.size);
                expect(s.counts.sun).toBe(s.counts.moon);
                expect(s.moves).toBeGreaterThan(1);
                expect(s.playable).toBeGreaterThanOrEqual(30);
            }
        });

        test('a cloud cannot be played on and stops a line', async ({ page }) => {
            const res = await page.evaluate(() => {
                newJourney(CLASSIC_SKY);
                const g = Array.from({ length: 8 }, () => Array(8).fill(EMPTY));
                g[4][1] = SUN; g[4][2] = MOON; g[4][3] = CLOUD;   // the cloud blocks e
                g[6][1] = SUN; g[6][2] = MOON;                    // open, for comparison
                game.setBoard(g, SUN);
                return {
                    cloud: game.isLegalMove(4, 3, SUN), past: game.isLegalMove(4, 4, SUN),
                    open: game.isLegalMove(6, 3, SUN),
                };
            });
            expect(res).toEqual({ cloud: false, past: false, open: true });
        });

        test('the moon plays better in the later skies', async ({ page }) => {
            test.setTimeout(120_000);
            // The first moon plays the last moon, both ways round.
            const lastWins = await page.evaluate(() => {
                const rand = seeded(7);
                let wins = 0;
                for (let g = 0; g < 10; g++) {
                    const cells = parseSky(SKIES[CLASSIC_SKY - 1].map).cells;
                    const last = g % 2 ? SUN : MOON;
                    let side = SUN;
                    while (side) {
                        const skill = SKIES[side === last ? SKIES.length - 1 : 0].skill;
                        applyMove(cells, bestMove(cells, side, skill, rand), side);
                        side = nextSide(cells, side);
                    }
                    const n = count(cells);
                    if (n[last] > n[other(last)]) wins++;
                }
                return wins;
            });
            expect(lastWins).toBeGreaterThanOrEqual(9);
        });

        test('every sky can be won by a careful player within a few games', async ({ page }) => {
            test.setTimeout(240_000);
            const wins = await page.evaluate(() => {
                const rand = seeded(3);
                const careful = { nodes: 4000, end: 8, slip: 0 };
                return SKIES.map((sky) => {
                    for (let g = 1; g <= 6; g++) {
                        const { cells } = parseSky(sky.map);
                        let side = SUN;
                        while (side) {
                            applyMove(cells, bestMove(cells, side, side === SUN ? careful : sky.skill, rand), side);
                            side = nextSide(cells, side);
                        }
                        const n = count(cells);
                        if (n[SUN] > n[MOON]) return g;
                    }
                    return 0;
                });
            });
            expect(wins).not.toContain(0);
        });

        test('the moon answers quickly', async ({ page }) => {
            const worst = await page.evaluate(() => {
                const rand = seeded(5);
                const { cells } = parseSky(SKIES[11].map);
                let side = SUN, slowest = 0;
                while (side) {
                    const t = performance.now();
                    const skill = side === SUN ? SKIES[2].skill : SKIES[11].skill;
                    applyMove(cells, bestMove(cells, side, skill, rand), side);
                    if (side === MOON) slowest = Math.max(slowest, performance.now() - t);
                    side = nextSide(cells, side);
                }
                return slowest;
            });
            expect(worst).toBeLessThan(400);
        });
    });

    test.describe('a journey', () => {
        test('Begin starts the first sky with three tries', async ({ page }) => {
            await page.locator('#btn-start').click();
            await expect(overlay(page)).toBeHidden();
            await expect(page.locator('#sky')).toHaveText('1/12');
            await expect(page.locator('#tries')).toHaveText('3');
            await expect(page.locator('#score')).toHaveText('0');
        });

        test('winning scores by the margin and leads to the next sky', async ({ page }) => {
            await page.evaluate(() => newJourney(1));
            await finishWith(page, 'sun');
            await expect(title(page)).toContainText('Let There Be Light');
            const { score, expected } = await page.evaluate(() => {
                const { sun, moon } = game.scores();
                return { score: journey.score, expected: 100 + 20 + 10 * (sun - moon) };
            });
            expect(score).toBe(expected);
            await page.locator('#btn-start').click();
            await expect(page.locator('#sky')).toHaveText('2/12');
            await expect(page.locator('#score')).toHaveText(String(expected));
            expect(await page.evaluate(() => game.scores())).toEqual({ sun: 2, moon: 2 });
        });

        test('losing takes a try and plays the same sky again', async ({ page }) => {
            await page.evaluate(() => newJourney(1));
            await finishWith(page, 'moon');
            await expect(page.locator('#overlay-text')).toContainText('2 tries left');
            await page.locator('#btn-start').click();
            await expect(page.locator('#sky')).toHaveText('1/12');
            await expect(page.locator('#tries')).toHaveText('2');
        });

        test('a draw costs nothing and is played again', async ({ page }) => {
            await page.evaluate(() => {
                newJourney(4);
                const g = Array.from({ length: 8 }, (_, r) => Array(8).fill(r < 4 ? SUN : MOON));
                game.setBoard(g, SUN);
            });
            await expect(title(page)).toHaveText('A draw');
            await page.locator('#btn-start').click();
            await expect(page.locator('#sky')).toHaveText('4/12');
            await expect(page.locator('#tries')).toHaveText('3');
        });

        test('losing the last try ends the journey', async ({ page }) => {
            await page.evaluate(() => { newJourney(1); journey.tries = 1; });
            await finishWith(page, 'moon');
            await expect(title(page)).toHaveText('The journey ends');
            expect(await page.evaluate(() => journey)).toBeNull();
        });

        test('winning the last sky finishes it', async ({ page }) => {
            await page.evaluate(() => newJourney(12));
            await finishWith(page, 'sun');
            await expect(title(page)).toHaveText('All twelve skies');
            await expect(page.locator('#overlay-verse')).toContainText('Revelation 21:23');
            await expect(page.locator('#name-form')).toBeVisible();
        });

        test('hints and undos cost points, but a win always pays', async ({ page }) => {
            const pts = await page.evaluate(() => [winPoints(1, 10, 0), winPoints(1, 10, 2), winPoints(1, 2, 50)]);
            expect(pts).toEqual([220, 160, 50]);
        });

        test('it can be left and continued, even after closing the page', async ({ page }) => {
            await page.evaluate(() => {
                newJourney(3);
                journey.score = 555;
                const [r, c] = game.legalMoves(SUN)[0];
                choose(r, c);
            });
            await page.waitForFunction(() => game.currentPlayer === SUN);
            const before = await page.evaluate(() => JSON.stringify(game.board));
            await page.reload();
            await expect(page.locator('#btn-start')).toHaveText('Continue sky 3');
            await page.locator('#btn-start').click();
            await expect(page.locator('#score')).toHaveText('555');
            expect(await page.evaluate(() => JSON.stringify(game.board))).toBe(before);
        });

        test('closing the page on the moon\'s turn does not lose its move', async ({ page }) => {
            await page.evaluate(() => {
                pace.reply = 60_000;
                newJourney(1);
                const [r, c] = game.legalMoves(SUN)[0];
                choose(r, c);
            });
            await page.reload();
            await page.evaluate(() => { pace.reply = 0; });
            await page.locator('#btn-start').click();
            await page.waitForFunction(() => game.currentPlayer === SUN && game.scores().sun + game.scores().moon === 6);
        });

        test('closing the page on the result keeps the win', async ({ page }) => {
            await page.evaluate(() => newJourney(1));
            await finishWith(page, 'sun');
            await page.reload();
            await expect(page.locator('#btn-start')).toHaveText('Continue sky 2');
        });

        test('a whole game can be played through to its result', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => {
                const play = setInterval(() => {
                    if (game.state !== 'playing') clearInterval(play);
                    else if (yourTurn()) choose(...cellPlace(bestMove(game.cells, SUN, HINT_SKILL, Math.random)));
                }, 5);
            });
            await expect(page.locator('#overlay-text')).toContainText(/\d+ suns? to \d+ moons?/);
            expect(await page.evaluate(() => [SUN, MOON].flatMap((side) => game.legalMoves(side)))).toEqual([]);
        });

        test('a saved board that nobody can play on is ignored', async ({ page }) => {
            await page.evaluate(() => {
                newJourney(1);
                saveJourney({ ...journey, board: journey.board.replace(/[012]/g, '0') });
            });
            await page.reload();
            await expect(page.locator('#btn-start')).toHaveText('Begin');
        });

        test('a damaged save is ignored', async ({ page }) => {
            for (const bad of ['{', '[]', '{"sky":99,"tries":3,"score":0}', '{"sky":1,"tries":3,"score":0,"helps":0,"turn":1,"board":"xx"}',
                '{"sky":1,"tries":-1,"score":0,"helps":0}', 'null']) {
                await page.evaluate((v) => localStorage.setItem('twogreatlights-journey', v), bad);
                await page.reload();
                await expect(page.locator('#btn-start')).toHaveText('Begin');
            }
        });

        test('skies already reached can be chosen; others cannot', async ({ page }) => {
            await expect(page.locator('#picker')).toBeHidden();
            await page.evaluate(() => localStorage.setItem('twogreatlights-reached', '3'));
            await page.reload();
            await expect(page.locator('#pick-name')).toContainText('3.');
            await page.locator('#btn-next').click({ force: true }); // marked as disabled
            await expect(page.locator('#pick-name')).toContainText('3.');
            await page.locator('#btn-prev').click();
            await expect(page.locator('#pick-name')).toContainText('2.');
            await page.locator('#btn-start').click();
            await expect(page.locator('#sky')).toHaveText('2/12');
        });
    });

    test.describe('undo, hint and restart', () => {
        test.beforeEach(async ({ page }) => { await page.evaluate(() => newJourney(4)); });

        test('undo takes back your move and the reply', async ({ page }) => {
            await expect(page.locator('#btn-undo')).toBeDisabled();
            await page.evaluate(() => choose(2, 3));
            await page.waitForFunction(() => game.currentPlayer === SUN);
            await page.locator('#btn-undo').click();
            expect(await page.evaluate(() => game.scores())).toEqual({ sun: 2, moon: 2 });
            expect(await page.evaluate(() => journey.helps)).toBe(1);
        });

        test('undo while the moon is thinking stops its reply', async ({ page }) => {
            await page.evaluate(() => { pace.reply = 150; choose(2, 3); undo(); });
            await page.waitForTimeout(400);
            expect(await page.evaluate(() => game.scores())).toEqual({ sun: 2, moon: 2 });
        });

        test('a hint marks a legal move, once paid for', async ({ page }) => {
            await page.keyboard.press('h');
            await page.keyboard.press('h');
            const res = await page.evaluate(() => ({
                legal: game.isLegalMove(game.hint[0], game.hint[1], SUN), helps: journey.helps,
            }));
            expect(res).toEqual({ legal: true, helps: 1 });
            await page.evaluate(() => choose(...game.hint));
            expect(await page.evaluate(() => game.hint)).toBeNull();
        });

        test('restart counts as a help and can itself be undone', async ({ page }) => {
            await page.keyboard.press('r');
            expect(await page.evaluate(() => journey.helps)).toBe(0);  // nothing to restart
            await page.evaluate(() => choose(2, 3));
            await page.waitForFunction(() => game.currentPlayer === SUN);
            const board = await page.evaluate(() => JSON.stringify(game.board));
            await page.keyboard.press('r');
            expect(await page.evaluate(() => game.scores())).toEqual({ sun: 2, moon: 2 });
            expect(await page.evaluate(() => journey.helps)).toBe(1);
            await page.keyboard.press('u');
            expect(await page.evaluate(() => JSON.stringify(game.board))).toBe(board);
        });

        test('restarting while the moon is thinking does not bring a stray move', async ({ page }) => {
            await page.evaluate(() => { pace.reply = 150; choose(2, 3); });
            await page.locator('#btn-restart').click();
            await page.evaluate(() => choose(2, 3));
            await page.waitForTimeout(100);
            expect(await page.evaluate(() => game.currentPlayer)).toBe(2);
            await page.waitForTimeout(400);
            expect(await page.evaluate(() => game.scores().sun + game.scores().moon)).toBe(6);
        });

        test('browser shortcuts such as Ctrl+R are left alone', async ({ page }) => {
            const taken = await page.evaluate(() => {
                choose(2, 3);
                const e = new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, bubbles: true, cancelable: true });
                document.body.dispatchEvent(e);
                return e.defaultPrevented || game.scores().sun === 2;
            });
            expect(taken).toBe(false);
        });
    });

    test.describe('passing', () => {
        test('the game says when the moon misses its turn', async ({ page }) => {
            await page.evaluate(() => {
                newJourney(4);
                const g = Array.from({ length: 8 }, () => Array(8).fill(EMPTY));
                g[0][0] = SUN; g[0][1] = MOON;
                g[7][0] = SUN; g[7][1] = MOON;
                game.setBoard(g, SUN);
                choose(0, 2);
            });
            await expect(page.locator('#tip')).toContainText('The moon has no move');
            expect(await page.evaluate(() => game.currentPlayer)).toBe(1);
        });

        test('the game says when you miss yours, and the moon goes again', async ({ page }) => {
            await page.evaluate(() => {
                pace.pass = 60_000;
                newJourney(4);
                const g = Array.from({ length: 8 }, () => Array(8).fill(EMPTY));
                g[0][0] = MOON; g[0][1] = SUN;
                game.setBoard(g, SUN);
            });
            await expect(page.locator('#tip')).toContainText('You have no move');
        });
    });

    test.describe('high scores', () => {
        const save = (page, list) => page.evaluate((l) => localStorage.setItem('twogreatlights-scores', JSON.stringify(l)), list);
        const five = [900, 800, 700, 600, 500].map((score, i) => ({ name: `P${i}`, score, sky: 2 }));

        async function endWith(page, score) {
            await page.evaluate((n) => { newJourney(1); journey.score = n; journey.tries = 1; }, score);
            await finishWith(page, 'moon');
            await expect(title(page)).toHaveText('The journey ends');
        }

        test('the menu opens the list, empty at first', async ({ page }) => {
            await page.locator('#btn-scores').click();
            await expect(title(page)).toHaveText('High scores');
            await expect(page.locator('#overlay-text')).toContainText('No scores yet');
            await page.locator('#btn-home').click();
            await expect(title(page)).toHaveText('Two Great Lights');
        });

        test('a top five score asks for a name and is remembered', async ({ page }) => {
            await save(page, five);
            await endWith(page, 750);
            await page.locator('#name-input').fill('Deborah');
            await page.keyboard.press('Enter');
            await expect(page.locator('#scores tbody tr')).toHaveCount(5);
            await expect(page.locator('#scores tbody tr').nth(2)).toContainText('Deborah');
            await expect(page.locator('#scores .mine')).toContainText('750');
            await page.reload();
            await page.locator('#btn-scores').click();
            await expect(page.locator('#scores tbody tr').nth(2)).toContainText('Deborah');
            await expect(page.locator('#scores')).not.toContainText('P4');
        });

        test('a score outside the top five, or of nothing, does not ask', async ({ page }) => {
            await save(page, five);
            await endWith(page, 500);
            await expect(page.locator('#name-form')).toBeHidden();
            await page.evaluate(() => localStorage.clear());
            await page.locator('#btn-home').click();
            await endWith(page, 0);
            await expect(page.locator('#name-form')).toBeHidden();
        });

        test('typing a name does not work the game', async ({ page }) => {
            await endWith(page, 750);
            await page.locator('#name-input').click();
            await page.keyboard.type('Ruth M');
            await expect(page.locator('#name-input')).toHaveValue('Ruth M');
            await expect(title(page)).toHaveText('The journey ends');
        });

        test('an unsigned score is kept, on leaving or closing the page', async ({ page }) => {
            await endWith(page, 750);
            await page.locator('#btn-home').click();
            await endWith(page, 850);
            await page.reload();
            await page.locator('#btn-scores').click();
            await expect(page.locator('#scores tbody tr')).toHaveCount(2);
            await expect(page.locator('#scores tbody tr').first()).toContainText('850');
        });

        test('ending a journey from the menu asks for a name too', async ({ page }) => {
            await page.evaluate(() => { newJourney(2); journey.score = 300; });
            await page.locator('#btn-menu').click();
            await page.locator('#btn-end').click();
            await expect(page.locator('#name-form')).toBeVisible();
            await page.locator('#name-input').fill('Boaz');
            await page.locator('#name-form button').click();
            await expect(page.locator('#scores tbody tr')).toContainText('Boaz');
        });

        test('names are shown as text, and damaged lists are survived', async ({ page }) => {
            await save(page, [{ name: '<img src=x onerror=alert(1)>', score: 10, sky: 1 }, { name: 5, score: 'x' }, null,
                { name: 'NoSky', score: 9, sky: 40 }]);
            await page.locator('#btn-scores').click();
            await expect(page.locator('#scores tbody tr')).toHaveCount(1);
            await expect(page.locator('#scores img')).toHaveCount(0);
        });

        test('the game still plays with storage blocked', async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await page.addInitScript(() => {
                Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
            });
            await open(page);
            await endWith(page, 750);
            await page.locator('#name-form button').click();
            await expect(page.locator('#scores tbody tr')).toHaveCount(1);
            expect(errors).toEqual([]);
        });
    });

    test.describe('two players', () => {
        test.beforeEach(async ({ page }) => { await page.locator('#btn-two').click(); });

        test('both sides are played by people', async ({ page }) => {
            await page.evaluate(() => choose(2, 3));
            await page.waitForTimeout(100);
            await expect(page.locator('#tip')).toContainText('Moon');
            await page.evaluate(() => choose(2, 2));
            expect(await page.evaluate(() => game.scores())).toEqual({ sun: 3, moon: 3 });
            await page.locator('#btn-undo').click();
            expect(await page.evaluate(() => game.currentPlayer)).toBe(2);
        });

        test('the result does not touch the journey or the scores', async ({ page }) => {
            await finishWith(page, 'moon');
            await expect(title(page)).toHaveText('The moon wins');
            expect(await page.evaluate(() => [journey, loadScores().length])).toEqual([null, 0]);
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => game.scores())).toEqual({ sun: 2, moon: 2 });
        });

        test('a journey left for a two player game is still there', async ({ page }) => {
            await page.locator('#btn-menu').click();
            await page.locator('#btn-start').click();
            await expect(page.locator('#sky')).toHaveText('1/12');
            await page.evaluate(() => { journey.score = 321; });
            await page.locator('#btn-menu').click();
            await page.locator('#btn-two').click();
            await expect(page.locator('#sky')).toHaveText('—');
            await page.locator('#btn-menu').click();
            await page.locator('#btn-start').click();
            await expect(page.locator('#score')).toHaveText('321');
        });
    });

    test.describe('screen and keyboard', () => {
        test('the board fits every window and stays sharp', async ({ page }) => {
            await page.evaluate(() => newJourney(4));
            for (const [width, height] of [[1280, 720], [1920, 1080], [800, 600], [1024, 400], [500, 900]]) {
                await page.setViewportSize({ width, height });
                await expect.poll(() => page.evaluate(() => {
                    const b = document.getElementById('canvas').getBoundingClientRect();
                    const t = document.querySelector('.tools').getBoundingClientRect();
                    return b.top >= 0 && b.left >= 0 && Math.max(b.bottom, t.bottom) <= innerHeight
                        && Math.max(b.right, t.right) <= innerWidth && Math.abs(b.width - b.height) < 1;
                }), `${width}x${height}`).toBe(true);
            }
        });

        test('the board can be played from the keyboard', async ({ page }) => {
            await page.evaluate(() => { newJourney(4); pace.reply = 60_000; });
            const at = () => page.evaluate(() => cursor);
            await page.keyboard.press('ArrowUp');
            const first = await at();
            for (let i = first[0]; i > 2; i--) await page.keyboard.press('ArrowUp');
            const [, c] = await at();
            for (let i = c; i < 3; i++) await page.keyboard.press('ArrowRight');
            for (let i = c; i > 3; i--) await page.keyboard.press('ArrowLeft');
            expect(await at()).toEqual([2, 3]);
            await page.keyboard.press('Enter');
            expect(await page.evaluate(() => game.board[2][3])).toBe(1);
        });

        test('M opens the menu, which stops the moon until it is closed', async ({ page }) => {
            await page.evaluate(() => { newJourney(4); pace.reply = 100; choose(2, 3); });
            await page.keyboard.press('m');
            await page.waitForTimeout(300);
            expect(await page.evaluate(() => game.currentPlayer)).toBe(2);
            await page.keyboard.press('Escape');
            await expect(overlay(page)).toBeHidden();
            await page.waitForFunction(() => game.currentPlayer === SUN);
        });

        test('a key held down from the last move does not close the result', async ({ page }) => {
            await page.evaluate(() => newJourney(1));
            await finishWith(page, 'sun');
            await expect(overlay(page)).toBeVisible();
            const kept = await page.evaluate(() => !document.activeElement.dispatchEvent(
                new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true, cancelable: true })));
            expect(kept).toBe(true);
            await expect(overlay(page)).toBeVisible();
        });

        test('moves are read out', async ({ page }) => {
            await page.evaluate(() => { newJourney(4); pace.reply = 60_000; choose(2, 3); });
            await expect(page.locator('#live')).toContainText('d3');
        });

        test('How to play explains the rules', async ({ page }) => {
            await page.locator('#btn-help').click();
            await expect(page.locator('#overlay-text')).toContainText('turn');
            await page.locator('#btn-home').click();
            await expect(title(page)).toHaveText('Two Great Lights');
        });
    });
});
