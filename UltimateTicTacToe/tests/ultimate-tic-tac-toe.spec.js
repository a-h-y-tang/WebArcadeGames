const { test, expect } = require('@playwright/test');
const { open, finishWith } = require('./helpers');

const overlay = (page) => page.locator('#overlay');
const title = (page) => page.locator('#overlay-title');
const marks = (page) => page.evaluate(() => [...game.pos.cells].filter(Boolean).length);

test.describe('Ultimate Tic-Tac-Toe', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test.describe('the twelve rounds', () => {
        test('there are twelve, each with a name, a proverb and a tip', async ({ page }) => {
            const rounds = await page.evaluate(() => ROUNDS.map((r) => ({ ...r, moves: movesFor(makePosition(r)).length })));
            expect(rounds).toHaveLength(12);
            expect(new Set(rounds.map((r) => r.name)).size).toBe(12);
            for (const r of rounds) {
                expect(r.ref).toMatch(/^Proverbs \d+:\d+$/);
                expect(r.verse.length).toBeGreaterThan(10);
                expect(r.tip.length).toBeGreaterThan(10);
                expect(r.moves).toBeGreaterThanOrEqual(54);
            }
        });

        test('O plays better in the later rounds', async ({ page }) => {
            test.setTimeout(120_000);
            const points = await page.evaluate(() => {
                const rand = seeded(7);
                let total = 0;
                for (let g = 0; g < 10; g++) {
                    const pos = makePosition();
                    const last = g % 2 ? X : O;
                    while (!outcome(pos)) {
                        playMove(pos, bestMove(pos, ROUNDS[pos.turn === last ? 11 : 0].skill, rand));
                    }
                    total += outcome(pos) === last ? 1 : outcome(pos) === DRAW ? 0.5 : 0;
                }
                return total;
            });
            expect(points).toBeGreaterThanOrEqual(9);
        });

        test('every round can be won by a careful player within a few games', async ({ page }) => {
            test.setTimeout(240_000);
            const wins = await page.evaluate(() => {
                const rand = seeded(3);
                return ROUNDS.map((round) => {
                    for (let g = 1; g <= 8; g++) {
                        const pos = makePosition(round);
                        while (!outcome(pos)) playMove(pos, bestMove(pos, pos.turn === X ? HINT_SKILL : round.skill, rand));
                        if (outcome(pos) === X) return g;
                    }
                    return 0;
                });
            });
            expect(wins).not.toContain(0);
        });

        test('O answers quickly', async ({ page }) => {
            const worst = await page.evaluate(() => {
                const rand = seeded(5);
                const pos = makePosition();
                let slowest = 0;
                while (!outcome(pos)) {
                    const t = performance.now();
                    playMove(pos, bestMove(pos, ROUNDS[11].skill, rand));
                    slowest = Math.max(slowest, performance.now() - t);
                }
                return slowest;
            });
            expect(worst).toBeLessThan(400);
        });

        test('in a round where O starts, it does', async ({ page }) => {
            await page.evaluate(() => newJourney(ROUNDS.findIndex((r) => r.first === O) + 1));
            await page.waitForFunction(() => yourTurn());
            expect(await marks(page)).toBe(1);
            await expect(page.locator('#btn-undo')).toBeDisabled(); // nothing of yours to take back
        });
    });

    test.describe('playing', () => {
        test.beforeEach(async ({ page }) => { await page.evaluate(() => newJourney(1)); });

        test('clicking a cell plays X, and O answers in the board it points to', async ({ page }) => {
            const box = await page.locator('#canvas').boundingBox();
            const at = await page.evaluate(() => { const p = cellCentre(4, 2); return [p.x, p.y]; });
            await page.mouse.click(box.x + at[0], box.y + at[1]);
            await page.waitForFunction(() => yourTurn());
            const r = await page.evaluate(() => ({
                x: game.pos.cells[cellIndex(4, 2)], o: [...game.pos.cells].slice(18, 27).filter((v) => v === O).length,
            }));
            expect(r).toEqual({ x: 1, o: 1 });
        });

        test('a cell outside the open board, or already taken, cannot be played', async ({ page }) => {
            const r = await page.evaluate(() => {
                game.setUp({ marks: { 5: '000020000' }, active: 5 });
                return [choose(3, 0), choose(5, 4), [...game.pos.cells].filter(Boolean).length];
            });
            expect(r).toEqual([false, false, 1]);
        });

        test('you cannot play while O is thinking, or once the game is over', async ({ page }) => {
            const r = await page.evaluate(() => {
                pace.reply = pace.result = 60_000;
                choose(4, 4);
                const thinking = choose(4, 0);
                game.setUp({ marks: { 0: '111000000', 1: '111000000', 2: '110000000' }, active: 2 });
                choose(2, 2);
                return [thinking, game.state, game.winner, choose(3, 3)];
            });
            expect(r).toEqual([false, 'gameover', 'x', false]);
        });

        test('the words say where to play', async ({ page }) => {
            await page.evaluate(() => game.setUp({ marks: { 0: '220000000', 4: '111000000' }, active: 2 }));
            await expect(page.locator('#tip')).toContainText('top right');
            await page.evaluate(() => game.setUp({ marks: { 0: '220000000', 4: '111000000' } }));
            await expect(page.locator('#tip')).toContainText('any');
        });

        test('the counters show the boards each side has won', async ({ page }) => {
            await page.evaluate(() => game.setUp({ marks: { 0: '111000000', 3: '222000000', 8: '222000000' } }));
            await expect(page.locator('#x-boards')).toHaveText('1');
            await expect(page.locator('#o-boards')).toHaveText('2');
        });
    });

    test.describe('a journey', () => {
        test('Begin starts the first round with three tries', async ({ page }) => {
            await page.locator('#btn-start').click();
            await expect(overlay(page)).toBeHidden();
            await expect(page.locator('#round')).toHaveText('1/12');
            await expect(page.locator('#tries')).toHaveText('3');
            await expect(page.locator('#score')).toHaveText('0');
        });

        test('winning scores by the boards you are ahead and leads to the next round', async ({ page }) => {
            await page.evaluate(() => newJourney(1));
            await finishWith(page, 'x');
            await expect(title(page)).toContainText('First Steps');
            expect(await page.evaluate(() => journey.score)).toBe(100 + 20 + 15 * 3);
            await page.locator('#btn-start').click();
            await expect(page.locator('#round')).toHaveText('2/12');
            await expect(page.locator('#score')).toHaveText('165');
        });

        test('losing takes a try and plays the same round again', async ({ page }) => {
            await page.evaluate(() => newJourney(1));
            await finishWith(page, 'o');
            await expect(page.locator('#overlay-text')).toContainText('2 tries left');
            await page.locator('#btn-start').click();
            await expect(page.locator('#round')).toHaveText('1/12');
            await expect(page.locator('#tries')).toHaveText('2');
            expect(await marks(page)).toBe(0);
        });

        test('a draw costs nothing and is played again', async ({ page }) => {
            await page.evaluate(() => newJourney(2));
            await finishWith(page, 'draw');
            await expect(title(page)).toHaveText('A draw');
            await page.locator('#btn-start').click();
            await expect(page.locator('#round')).toHaveText('2/12');
            await expect(page.locator('#tries')).toHaveText('3');
        });

        test('losing the last try ends the journey', async ({ page }) => {
            await page.evaluate(() => { newJourney(1); journey.tries = 1; });
            await finishWith(page, 'o');
            await expect(title(page)).toHaveText('The journey ends');
            expect(await page.evaluate(() => journey)).toBeNull();
        });

        test('winning the last round finishes it', async ({ page }) => {
            await page.evaluate(() => { pace.reply = 60_000; newJourney(12); });
            await finishWith(page, 'x');
            await expect(title(page)).toHaveText('All twelve rounds');
            await expect(page.locator('#name-form')).toBeVisible();
        });

        test('hints and undos cost points, but a win always pays', async ({ page }) => {
            expect(await page.evaluate(() => [winPoints(1, 2, 0), winPoints(1, 2, 2), winPoints(1, 2, 50), winPoints(1, -2, 0)]))
                .toEqual([150, 90, 50, 120]);
        });

        test('it can be left and continued, even after closing the page', async ({ page }) => {
            await page.evaluate(() => { newJourney(2); journey.score = 555; choose(4, 4); });
            await page.waitForFunction(() => yourTurn());
            const before = await page.evaluate(() => JSON.stringify(game.pos));
            await page.reload();
            await expect(page.locator('#btn-start')).toHaveText('Continue round 2');
            await page.locator('#btn-start').click();
            await expect(page.locator('#score')).toHaveText('555');
            expect(await page.evaluate(() => JSON.stringify(game.pos))).toBe(before);
        });

        test('closing the page on O\'s turn does not lose its move', async ({ page }) => {
            await page.evaluate(() => { pace.reply = 60_000; newJourney(1); choose(4, 4); });
            await page.reload();
            await page.evaluate(() => { pace.reply = 0; });
            await page.locator('#btn-start').click();
            await page.waitForFunction(() => yourTurn());
            expect(await marks(page)).toBe(2);
        });

        test('closing the page on the result keeps the win', async ({ page }) => {
            await page.evaluate(() => newJourney(1));
            await finishWith(page, 'x');
            await page.reload();
            await expect(page.locator('#btn-start')).toHaveText('Continue round 2');
        });

        test('a whole game can be played through to its result', async ({ page }) => {
            await page.locator('#btn-start').click();
            await page.evaluate(() => {
                const play = setInterval(() => {
                    if (game.state !== 'playing') clearInterval(play);
                    else if (yourTurn()) choose(...cellPlace(bestMove(game.pos, { nodes: 500, slip: 0 }, Math.random)));
                }, 5);
            });
            await expect(page.locator('#overlay-text')).toContainText(/\d+ boards? to \d+/);
        });

        test('a damaged or impossible save is ignored', async ({ page }) => {
            const base = { round: 1, tries: 3, score: 0, helps: 0, active: -1, turn: 1 };
            const saves = ['{', '[]', 'null', { ...base, round: 99 }, { ...base, tries: -1 }, { ...base, cells: 'xx' },
                { ...base, cells: '1'.repeat(81) }, { ...base, cells: '0'.repeat(81), active: 9 },
                { ...base, cells: '111'.padEnd(81, '0'), active: 0 }, { ...base, cells: '0'.repeat(81), turn: 3 },
                { ...base, cells: '0'.repeat(81), active: '0' }];
            for (const bad of saves) {
                await page.evaluate((v) => localStorage.setItem('uttt-journey', v), typeof bad === 'string' ? bad : JSON.stringify(bad));
                await page.reload();
                await expect(page.locator('#btn-start'), JSON.stringify(bad)).toHaveText('Begin');
            }
        });

        test('the menu after a journey shows a fresh start, at the round chosen', async ({ page }) => {
            await page.evaluate(() => { reach(3); newJourney(3); journey.tries = 1; journey.score = 200; });
            await finishWith(page, 'o');
            await expect(title(page)).toHaveText('The journey ends');
            await page.locator('#btn-home').click();
            await expect(page.locator('#score')).toHaveText('0');
            await expect(page.locator('#tries')).toHaveText('3');
            await page.locator('#btn-prev').click();
            await expect(page.locator('#round')).toHaveText('2/12');
        });

        test('rounds already reached can be chosen; others cannot', async ({ page }) => {
            await expect(page.locator('#picker')).toBeHidden();
            await page.evaluate(() => localStorage.setItem('uttt-reached', '3'));
            await page.reload();
            await expect(page.locator('#pick-name')).toContainText('3.');
            await page.locator('#btn-next').click({ force: true }); // marked as disabled
            await expect(page.locator('#pick-name')).toContainText('3.');
            await page.locator('#btn-prev').click();
            await page.locator('#btn-start').click();
            await expect(page.locator('#round')).toHaveText('2/12');
        });
    });

    test.describe('undo, hint and restart', () => {
        test.beforeEach(async ({ page }) => { await page.evaluate(() => newJourney(1)); });

        test('undo takes back your move and the reply', async ({ page }) => {
            await expect(page.locator('#btn-undo')).toBeDisabled();
            await page.evaluate(() => choose(4, 4));
            await page.waitForFunction(() => yourTurn());
            await page.locator('#btn-undo').click();
            expect(await marks(page)).toBe(0);
            expect(await page.evaluate(() => journey.helps)).toBe(1);
        });

        test('undo or restart while O is thinking stops its reply', async ({ page }) => {
            for (const act of ['undo', 'restart']) {
                await page.evaluate((a) => { pace.reply = 100; choose(4, 4); window.eval(a)(); }, act);
                await page.waitForTimeout(250);
                expect(await marks(page), act).toBe(0);
                expect(await page.evaluate(() => yourTurn())).toBe(true);
            }
        });

        test('a hint marks a legal move, once paid for', async ({ page }) => {
            await page.keyboard.press('h');
            await page.keyboard.press('h');
            expect(await page.evaluate(() => [canPlay(game.pos, ...game.hint), journey.helps])).toEqual([true, 1]);
            await page.evaluate(() => choose(...game.hint));
            expect(await page.evaluate(() => game.hint)).toBeNull();
        });

        test('restart counts as a help and can itself be undone', async ({ page }) => {
            await page.keyboard.press('r');
            expect(await page.evaluate(() => journey.helps)).toBe(0); // nothing to restart
            await page.evaluate(() => choose(4, 4));
            await page.waitForFunction(() => yourTurn());
            const before = await page.evaluate(() => JSON.stringify(game.pos));
            await page.keyboard.press('r');
            expect(await marks(page)).toBe(0);
            await page.keyboard.press('u');
            expect(await page.evaluate(() => JSON.stringify(game.pos))).toBe(before);
        });

        test('browser shortcuts such as Ctrl+R are left alone', async ({ page }) => {
            const kept = await page.evaluate(() => {
                pace.reply = 60_000;
                choose(4, 4);
                const e = new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, bubbles: true, cancelable: true });
                document.body.dispatchEvent(e);
                return !e.defaultPrevented && game.pos.cells[40] === X;
            });
            expect(kept).toBe(true);
        });
    });

    test.describe('high scores', () => {
        const save = (page, list) => page.evaluate((l) => localStorage.setItem('uttt-topfive', JSON.stringify(l)), list);
        const five = [900, 800, 700, 600, 500].map((score, i) => ({ name: `P${i}`, score, round: 2 }));

        async function endWith(page, score) {
            await page.evaluate((n) => { newJourney(1); journey.score = n; journey.tries = 1; }, score);
            await finishWith(page, 'o');
            await expect(title(page)).toHaveText('The journey ends');
        }

        test('the menu opens the list, empty at first', async ({ page }) => {
            await page.locator('#btn-scores').click();
            await expect(title(page)).toHaveText('High scores');
            await expect(page.locator('#overlay-text')).toContainText('No scores yet');
            await page.locator('#btn-home').click();
            await expect(title(page)).toHaveText('Ultimate Tic-Tac-Toe');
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
            await page.locator('#name-input').fill('Boaz');
            await page.locator('#name-form button').click();
            await expect(page.locator('#scores tbody tr')).toContainText('Boaz');
        });

        test('names are shown as text, and damaged lists are survived', async ({ page }) => {
            await save(page, [{ name: '<img src=x onerror=alert(1)>', score: 10, round: 1 }, { name: 5, score: 'x' }, null,
                { name: 'NoRound', score: 9, round: 40 }]);
            await page.locator('#btn-scores').click();
            await expect(page.locator('#scores tbody tr')).toHaveCount(1);
            await expect(page.locator('#scores img')).toHaveCount(0);
        });

        test('the wins, draws and losses kept by the first version still count', async ({ page }) => {
            await page.evaluate(() => {
                localStorage.setItem('uttt-score', JSON.stringify({ x: 4, o: 2, draws: 1 }));
                newJourney(1);
            });
            await finishWith(page, 'x');
            await expect(overlay(page)).toBeVisible();
            await page.locator('#btn-home').click();
            await page.locator('#btn-scores').click();
            await expect(page.locator('#overlay-text')).toContainText('5 won, 1 drawn, 2 lost');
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
            await page.evaluate(() => choose(4, 4));
            await page.waitForTimeout(100);
            await expect(page.locator('#tip')).toContainText('O to play');
            await page.evaluate(() => choose(4, 0));
            expect(await marks(page)).toBe(2);
            await page.locator('#btn-undo').click();
            expect(await page.evaluate(() => game.pos.turn)).toBe(2);
        });

        test('the result does not touch the journey, the scores or the record', async ({ page }) => {
            await finishWith(page, 'x');
            await expect(title(page)).toHaveText('X wins');
            expect(await page.evaluate(() => [journey, loadScores().length, loadRecord()])).toEqual([null, 0, { x: 0, o: 0, draws: 0 }]);
            await page.locator('#btn-start').click();
            expect(await marks(page)).toBe(0);
        });

        test('a journey left for a two player game is still there', async ({ page }) => {
            await page.locator('#btn-menu').click();
            await page.locator('#btn-start').click();
            await page.evaluate(() => { journey.score = 321; });
            await page.locator('#btn-menu').click();
            await page.locator('#btn-two').click();
            await expect(page.locator('#round')).toHaveText('—');
            await page.locator('#btn-menu').click();
            await page.locator('#btn-start').click();
            await expect(page.locator('#score')).toHaveText('321');
        });
    });

    test.describe('screen and keyboard', () => {
        test('the board fits every window and stays sharp', async ({ page }) => {
            await page.evaluate(() => newJourney(1));
            for (const [width, height] of [[1280, 720], [1920, 1080], [800, 600], [1024, 400], [500, 900], [320, 568]]) {
                await page.setViewportSize({ width, height });
                await expect.poll(() => page.evaluate(() => {
                    const c = document.getElementById('canvas');
                    const b = c.getBoundingClientRect();
                    const t = document.querySelector('.tools').getBoundingClientRect();
                    return b.top >= 0 && b.left >= 0 && Math.max(b.bottom, t.bottom) <= innerHeight
                        && Math.max(b.right, t.right) <= innerWidth && Math.abs(b.width - b.height) < 1
                        && Math.abs(c.width - b.width * devicePixelRatio) <= 1;
                }), `${width}x${height}`).toBe(true);
            }
        });

        test('the board can be played from the keyboard', async ({ page }) => {
            await page.evaluate(() => { newJourney(1); pace.reply = 60_000; });
            await page.keyboard.press('ArrowUp');   // from the middle cell of all
            await page.keyboard.press('ArrowUp');   // into the top middle board
            await page.keyboard.press('ArrowLeft');
            expect(await page.evaluate(() => cursor)).toEqual([1, 6]);
            await expect(page.locator('#live')).toContainText('top middle board, bottom left');
            await page.keyboard.press('Enter');
            expect(await page.evaluate(() => game.pos.cells[cellIndex(1, 6)])).toBe(1);
        });

        test('M opens the menu, which stops O until it is closed', async ({ page }) => {
            await page.evaluate(() => { newJourney(1); pace.reply = 100; choose(4, 4); });
            await page.keyboard.press('m');
            await page.waitForTimeout(250);
            expect(await marks(page)).toBe(1);
            await page.keyboard.press('Escape');
            await expect(overlay(page)).toBeHidden();
            await page.waitForFunction(() => yourTurn());
        });

        test('a key held down from the last move does not close the result', async ({ page }) => {
            await page.evaluate(() => newJourney(1));
            await finishWith(page, 'x');
            await expect(overlay(page)).toBeVisible();
            const kept = await page.evaluate(() => !document.activeElement.dispatchEvent(
                new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true, cancelable: true })));
            expect(kept).toBe(true);
            await expect(overlay(page)).toBeVisible();
        });

        test('pointing at a cell shows which board it would send O to', async ({ page }) => {
            await page.evaluate(() => newJourney(1));
            const box = await page.locator('#canvas').boundingBox();
            const at = await page.evaluate(() => { const p = cellCentre(4, 2); return [p.x, p.y]; });
            await page.mouse.move(box.x + at[0], box.y + at[1]);
            expect(await page.evaluate(() => sendsTo())).toEqual([2]);
            await page.evaluate(() => game.setUp({ marks: { 2: '111000000', 0: '222000000' } })); // now a free choice
            expect(await page.evaluate(() => sendsTo())).toEqual([1, 3, 4, 5, 6, 7, 8]);
            await page.mouse.move(box.x - 20, box.y);
            expect(await page.evaluate(() => sendsTo())).toEqual([]);
        });

        test('moves are read out', async ({ page }) => {
            await page.evaluate(() => { newJourney(1); pace.reply = 60_000; choose(4, 2); });
            await expect(page.locator('#live')).toContainText('X in the middle board, top right');
        });

        test('after O\'s move, where you must play is read out too', async ({ page }) => {
            await page.evaluate(() => {
                newJourney(1);
                game.setUp({ marks: { 8: '122000000' }, active: 8, turn: O });
            });
            await expect(page.locator('#live')).toContainText(/O in the bottom right board, .*Your turn: play in/);
        });

        test('How to play explains where a move sends the other side', async ({ page }) => {
            await page.locator('#btn-help').click();
            await expect(page.locator('#overlay-text')).toContainText('sends');
            await page.locator('#btn-home').click();
            await expect(title(page)).toHaveText('Ultimate Tic-Tac-Toe');
        });
    });
});
