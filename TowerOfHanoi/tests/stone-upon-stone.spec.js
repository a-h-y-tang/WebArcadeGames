const { test, expect } = require('@playwright/test');
const { open, seed, startJourney, startPractice, solveIt, clickPlace, get } = require('./helpers');

const FIVE = [900, 800, 700, 600, 500].map((score, i) => ({ name: `P${i}`, score, course: 1 }));
const SCORES = 'stoneuponstone-scores';
const SAVE = 'stoneuponstone-save';
const REACHED = 'stoneuponstone-reached';

test.describe('Stone upon Stone', () => {
    test.beforeEach(async ({ page }) => { await open(page); });
    test.afterEach(async ({ page }) => { expect(page.errors).toEqual([]); });

    test.describe('menu', () => {
        test('shows the name, the verse it comes from and the ways to play', async ({ page }) => {
            await expect(page).toHaveTitle('Stone upon Stone');
            await expect(page.locator('#overlay-title')).toHaveText('Stone upon Stone');
            await expect(page.locator('#overlay')).toContainText('Haggai 2:15');
            for (const id of ['#btn-start', '#btn-practice', '#btn-scores']) await expect(page.locator(id)).toBeVisible();
            await expect(page.locator('#btn-continue')).toBeHidden();
        });

        test('high scores open from the menu, and say so when there are none', async ({ page }) => {
            await page.locator('#btn-scores').click();
            await expect(page.locator('#overlay')).toContainText(/no scores yet/i);
            await page.locator('#btn-home').click();
            await expect(page.locator('#btn-start')).toBeVisible();
        });

        test('only courses already reached can be chosen', async ({ page }) => {
            await expect(page.locator('#picker')).toBeHidden();
            await seed(page, { [REACHED]: '3' });
            await expect(page.locator('#pick-name')).toContainText('1. ');
            await expect(page.locator('#btn-prev')).toBeDisabled();
            await page.locator('#btn-next').click();
            await page.locator('#btn-next').click();
            await expect(page.locator('#btn-next')).toBeDisabled();
            await startJourney(page);
            expect(await get(page, () => courseIndex)).toBe(2);
        });

        test('the start button lets go of the focus at once, so Space cannot press it again', async ({ page }) => {
            expect(await get(page, () => {
                const before = document.activeElement.id;
                document.getElementById('btn-start').click();
                return [before, document.activeElement === document.body];
            })).toEqual(['btn-start', true]);
        });

        test('keys do nothing to the board behind the menu', async ({ page }) => {
            await page.keyboard.press('1');
            await page.keyboard.press('3');
            expect(await get(page, () => [state, moves, selected])).toEqual(['menu', 0, null]);
        });
    });

    test.describe('carrying stones', () => {
        test.beforeEach(async ({ page }) => { await startJourney(page); });

        test('the first course has three stones, all in the first place', async ({ page }) => {
            expect(await get(page, () => ({ pegs, moves, par, state }))).toEqual(
                { pegs: [[3, 2, 1], [], []], moves: 0, par: 7, state: 'playing' });
            await expect(page.locator('#moves')).toHaveText('0 / 7');
            await expect(page.locator('#course')).toHaveText('1/12');
        });

        test('a legal move carries the top stone and counts', async ({ page }) => {
            expect(await get(page, () => [moveStone(0, 1), pegs, moves])).toEqual([true, [[3, 2], [1], []], 1]);
        });

        test('a larger stone cannot rest on a smaller one', async ({ page }) => {
            expect(await get(page, () => [moveStone(0, 1), moveStone(0, 1), pegs, moves]))
                .toEqual([true, false, [[3, 2], [1], []], 1]);
        });

        test('moves from an empty place or to the same place are refused', async ({ page }) => {
            expect(await get(page, () => [moveStone(2, 1), moveStone(0, 0), moves])).toEqual([false, false, 0]);
        });

        test('click a place to lift, click another to set down', async ({ page }) => {
            await clickPlace(page, 0);
            expect(await get(page, () => selected)).toBe(0);
            await clickPlace(page, 1);
            expect(await get(page, () => [pegs, selected])).toEqual([[[3, 2], [1], []], null]);
        });

        test('clicking the same place puts the stone back, and an empty place lifts nothing', async ({ page }) => {
            await clickPlace(page, 0);
            await clickPlace(page, 0);
            expect(await get(page, () => selected)).toBe(null);
            await clickPlace(page, 1);
            expect(await get(page, () => selected)).toBe(null);
        });

        test('an illegal set-down lifts the stone there instead, and says why', async ({ page }) => {
            await get(page, () => { moveStone(0, 1); });
            await clickPlace(page, 0);
            await clickPlace(page, 1);
            expect(await get(page, () => [pegs[1], selected, moves])).toEqual([[1], 1, 1]);
            await expect(page.locator('#status')).toContainText(/larger stone cannot rest on a smaller/i);
        });

        test('drag a stone with the mouse', async ({ page }) => {
            const b = await page.locator('#canvas').boundingBox();
            await page.mouse.move(b.x + b.width / 6, b.y + b.height * 0.7);
            await page.mouse.down();
            await page.mouse.move(b.x + b.width * 0.83, b.y + b.height * 0.5, { steps: 5 });
            await page.mouse.up();
            expect(await get(page, () => [pegs, selected])).toEqual([[[3, 2], [], [1]], null]);
        });

        test('a drag let go off the board puts the stone back', async ({ page }) => {
            const b = await page.locator('#canvas').boundingBox();
            await page.mouse.move(b.x + b.width / 6, b.y + b.height * 0.7);
            await page.mouse.down();
            await page.mouse.move(b.x + b.width / 2, b.y - 30, { steps: 5 });
            await page.mouse.up();
            expect(await get(page, () => [moves, selected])).toEqual([0, null]);
        });

        test('number keys, and arrows with Space, do the same', async ({ page }) => {
            await page.keyboard.press('1');
            await page.keyboard.press('3');
            expect(await get(page, () => pegs)).toEqual([[3, 2], [], [1]]);
            await page.keyboard.press('ArrowLeft'); // from the Temple to the Yard
            await page.keyboard.press('ArrowLeft');
            await page.keyboard.press('Space');
            await page.keyboard.press('ArrowRight');
            await page.keyboard.press('Space');
            expect(await get(page, () => pegs)).toEqual([[3], [2], [1]]);
        });

        test('a stone lifted again while still moving is drawn once', async ({ page }) => {
            expect(await get(page, () => {
                moveStone(0, 1);
                const moving = motion !== null;
                handlePegClick(1);
                return [moving, motion, selected];
            })).toEqual([true, null, 1]);
        });

        test('a new player is told how to begin', async ({ page }) => {
            await expect(page.locator('#status')).toContainText('Choose a place to lift');
        });

        test('browser shortcuts are left alone', async ({ page }) => {
            await get(page, () => {
                moveStone(0, 1);
                for (const key of ['r', 'u', 'h']) document.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true }));
            });
            expect(await get(page, () => [moves, hints, restarts, pegs[1]])).toEqual([1, 0, 0, [1]]);
        });
    });

    test.describe('undo, hints and restart', () => {
        test.beforeEach(async ({ page }) => { await startJourney(page); });

        test('undo puts the stone back but the move still counts', async ({ page }) => {
            await expect(page.locator('#btn-undo')).toBeDisabled();
            await get(page, () => { moveStone(0, 1); });
            await page.locator('#btn-undo').click();
            expect(await get(page, () => [pegs, moves])).toEqual([[[3, 2, 1], [], []], 1]);
            await expect(page.locator('#btn-undo')).toBeDisabled();
        });

        test('a hint names a best move, and asking twice at one place is charged once', async ({ page }) => {
            await page.locator('#btn-hint').click();
            await expect(page.locator('#status')).toContainText('Quarry to the Temple');
            await page.keyboard.press('h');
            expect(await get(page, () => hints)).toBe(1);
        });

        test('restart asks first once stones have moved, then costs a restart', async ({ page }) => {
            await get(page, () => { moveStone(0, 1); });
            await page.locator('#btn-restart').click();
            expect(await get(page, () => moves)).toBe(1);
            await expect(page.locator('#status')).toContainText(/again/i);
            await page.locator('#btn-restart').click();
            expect(await get(page, () => [pegs[0], moves, restarts])).toEqual([[3, 2, 1], 0, 1]);
        });

        test('restarting does not wipe out what hints cost', async ({ page }) => {
            await get(page, () => { askHint(); moveStone(0, 1); askRestart(); askRestart(); });
            expect(await get(page, () => [hints, restarts])).toEqual([1, 1]);
        });

        test('another action cancels a restart that was asked for', async ({ page }) => {
            await get(page, () => { moveStone(0, 1); askRestart(); moveStone(0, 2); askRestart(); });
            expect(await get(page, () => [moves, restarts])).toEqual([2, 0]);
        });
    });

    test.describe('the journey', () => {
        test('finishing a course shows its points and opens the next', async ({ page }) => {
            await startJourney(page);
            await solveIt(page);
            expect(await get(page, () => [state, total])).toEqual(['between', 1000]);
            await expect(page.locator('#overlay')).toContainText('1000');
            await page.locator('#btn-start').click();
            expect(await get(page, () => [state, courseIndex, moves])).toEqual(['playing', 1, 0]);
            expect(await get(page, () => localStorage.getItem('stoneuponstone-reached'))).toBe('2');
        });

        test('no stones move once a course is finished', async ({ page }) => {
            await startJourney(page);
            await solveIt(page);
            expect(await get(page, () => [moveStone(2, 0), pegs[2]])).toEqual([false, [3, 2, 1]]);
        });

        test('all twelve courses can be played through to a perfect 12000', async ({ page }) => {
            await page.emulateMedia({ reducedMotion: 'reduce' });
            await startJourney(page);
            for (let i = 0; i < 12; i++) {
                await solveIt(page);
                if (i < 11) await page.locator('#btn-start').click();
            }
            expect(await get(page, () => [state, total])).toEqual(['finished', 12000]);
            await expect(page.locator('#overlay')).toContainText('Ezra 6:15');
            await expect(page.locator('#name-form')).toBeVisible();
        });

        test('roads are enforced, and a refusal says so', async ({ page }) => {
            await get(page, () => startCourse(COURSES.findIndex((c) => c.road === 'next')));
            await expect(page.locator('#status')).toContainText(/next place/i);
            await page.keyboard.press('1');
            await page.keyboard.press('3');
            expect(await get(page, () => moves)).toBe(0);
            await expect(page.locator('#status')).toContainText(/no road/i);
        });

        test('pause hides nothing that is lost: Resume goes on', async ({ page }) => {
            await startJourney(page);
            await get(page, () => { moveStone(0, 1); });
            await page.keyboard.press('p');
            expect(await get(page, () => state)).toBe('paused');
            await page.keyboard.press('Escape');
            expect(await get(page, () => [state, moves])).toEqual(['playing', 1]);
        });
    });

    test.describe('saving', () => {
        test('Continue brings back the board, the moves, undo and the score', async ({ page }) => {
            await startJourney(page);
            await solveIt(page);
            await page.locator('#btn-start').click();
            const before = await get(page, () => { moveStone(...bestMove()); askHint(); return { pegs, moves, hints, total, courseIndex }; });
            await page.reload();
            await page.locator('#btn-continue').click();
            expect(await get(page, () => ({ pegs, moves, hints, total, courseIndex }))).toEqual(before);
            await expect(page.locator('#btn-undo')).toBeEnabled();
        });

        test('leaving between courses goes on at the next one, with points counted once', async ({ page }) => {
            await startJourney(page);
            await solveIt(page);
            await page.reload();
            await page.locator('#btn-continue').click();
            expect(await get(page, () => [courseIndex, total, moves])).toEqual([1, 1000, 0]);
        });

        test('a finished score not yet signed is still there after a reload', async ({ page }) => {
            await startJourney(page);
            await solveIt(page);
            await get(page, () => finishJourney());
            await page.reload();
            await page.locator('#btn-continue').click();
            await expect(page.locator('#name-form')).toBeVisible();
            expect(await get(page, () => total)).toBe(1000);
        });

        for (const [what, bad] of [
            ['not JSON', '{oops'], ['null', 'null'],
            ['an unknown course', { course: 99, total: 0, moves: 0, hints: 0, restarts: 0, log: [] }],
            ['an illegal move', { course: 0, total: 0, moves: 2, hints: 0, restarts: 0, log: [[0, 1], [0, 1]] }],
            ['a score too good to be true', { course: 1, total: 99999, moves: 0, hints: 0, restarts: 0, log: [] }],
            ['fewer moves than were made', { course: 0, total: 0, moves: 0, hints: 0, restarts: 0, log: [[0, 1]] }],
        ]) {
            test(`a damaged save (${what}) is ignored`, async ({ page }) => {
                await seed(page, { [SAVE]: bad });
                await expect(page.locator('#btn-start')).toBeVisible();
                await expect(page.locator('#btn-continue')).toBeHidden();
            });
        }

        test('the game still plays when the browser refuses storage', async ({ page }) => {
            await page.addInitScript(() => {
                Storage.prototype.getItem = () => { throw new Error('no'); };
                Storage.prototype.setItem = () => { throw new Error('no'); };
                Storage.prototype.removeItem = () => { throw new Error('no'); };
            });
            await page.reload();
            await startJourney(page);
            await solveIt(page);
            await get(page, () => finishJourney());
            await page.locator('#name-input').fill('Ruth');
            await page.locator('#name-form button').click();
            await expect(page.locator('#scores tbody tr')).toContainText(['Ruth']);
        });
    });

    test.describe('high scores', () => {
        const finishWith = (page, points) => page.evaluate((n) => { startJourney(0); total = n; finishJourney(); }, points);

        test('a top five score is signed and listed, then found from the menu', async ({ page }) => {
            await finishWith(page, 1500);
            await page.locator('#name-input').fill('  Haggai  ');
            await page.keyboard.press('Enter');
            await expect(page.locator('#name-form')).toBeHidden();
            await page.locator('#btn-home').click();
            await expect(page.locator('#btn-continue')).toBeHidden();
            await page.reload();
            await page.locator('#btn-scores').click();
            await expect(page.locator('#scores tbody tr')).toHaveCount(1);
            await expect(page.locator('#scores tbody tr')).toContainText('Haggai');
            await expect(page.locator('#scores tbody tr')).toContainText('1500');
        });

        test('the list keeps five, best first, and drops the lowest', async ({ page }) => {
            await seed(page, { [SCORES]: FIVE });
            await finishWith(page, 750);
            await page.locator('#name-input').fill('New');
            await page.locator('#name-form button').click();
            expect(await get(page, () => loadScores().map((s) => s.score))).toEqual([900, 800, 750, 700, 600]);
        });

        test('a score below the five, or equal to the fifth, is not asked for a name', async ({ page }) => {
            await seed(page, { [SCORES]: FIVE });
            for (const n of [400, 500]) {
                await finishWith(page, n);
                await expect(page.locator('#name-form')).toBeHidden();
            }
        });

        test('a journey with no points is not a high score', async ({ page }) => {
            await finishWith(page, 0);
            await expect(page.locator('#name-form')).toBeHidden();
        });

        test('names are shown as text, cut to 12 letters, and remembered', async ({ page }) => {
            await finishWith(page, 1500);
            await get(page, () => { document.getElementById('name-input').value = '<b>Zerubbabel</b>'; });
            await page.locator('#name-form button').click();
            await expect(page.locator('#scores tbody td').nth(1)).toHaveText('<b>Zerubbabe');
            await finishWith(page, 1600);
            await expect(page.locator('#name-input')).toHaveValue('<b>Zerubbabe');
        });

        test('an empty name becomes Builder', async ({ page }) => {
            await finishWith(page, 1500);
            await page.locator('#name-form button').click();
            await expect(page.locator('#scores tbody tr')).toContainText(['Builder']);
        });

        test('letters typed in the name do not play the game', async ({ page }) => {
            await finishWith(page, 1500);
            await page.locator('#name-input').pressSequentially('Ruphp 1');
            await expect(page.locator('#name-input')).toHaveValue('Ruphp 1');
            expect(await get(page, () => state)).toBe('finished');
        });

        test('a damaged list is read as far as it makes sense', async ({ page }) => {
            await seed(page, { [SCORES]: [null, 5, { name: 'Ok', score: 300, course: 2 }, { name: 'Bad', score: 'x', course: 1 }, { name: 'Neg', score: -3, course: 1 }] });
            expect(await get(page, () => loadScores())).toEqual([{ name: 'Ok', score: 300, course: 2 }]);
        });

        test('Finish now, from the pause menu, ends the journey and keeps the points', async ({ page }) => {
            await startJourney(page);
            await solveIt(page);
            await page.locator('#btn-start').click();
            await page.locator('#btn-menu').click();
            await page.locator('#btn-finish').click();
            await expect(page.locator('#name-form')).toBeVisible();
            expect(await get(page, () => [state, total])).toEqual(['finished', 1000]);
        });
    });

    test.describe('practice', () => {
        test('choose three to eight stones', async ({ page }) => {
            await startPractice(page, 5);
            expect(await get(page, () => [mode, pegs[0], par])).toEqual(['practice', [5, 4, 3, 2, 1], 31]);
            for (const n of [3, 4, 6, 7, 8]) await expect(page.locator(`#stones-${n}`)).toBeVisible();
        });

        test('the fewest moves are kept, bests from the old game included', async ({ page }) => {
            await seed(page, { 'tower-of-hanoi-best': { 3: 9, 4: 20 } });
            await startPractice(page, 4);
            await expect(page.locator('#best')).toHaveText('20');
            await startPracticeAgain(page, 3);
            await solveIt(page);
            await expect(page.locator('#best')).toHaveText('7');
            expect(await get(page, () => JSON.parse(localStorage.getItem('tower-of-hanoi-best')))).toEqual({ 3: 7, 4: 20 });
        });
        const startPracticeAgain = (page, n) => page.locator(`#stones-${n}`).click();

        test('Show me finishes from wherever the stones are, and is not kept as a best', async ({ page }) => {
            await startPractice(page, 3);
            await get(page, () => { moveStone(0, 1); });
            await page.locator('#btn-solve').click();
            await page.waitForFunction(() => state === 'done', null, { timeout: 8000 });
            expect(await get(page, () => localStorage.getItem('tower-of-hanoi-best'))).toBe(null);
        });

        test('Show me stops when the player takes over', async ({ page }) => {
            await startPractice(page, 5);
            await page.locator('#btn-solve').click();
            await page.keyboard.press('p');
            const n = await get(page, () => moves);
            await page.waitForTimeout(700);
            expect(await get(page, () => [moves, solving])).toEqual([n, false]);
        });

        test('practice leaves a saved journey alone', async ({ page }) => {
            await startJourney(page);
            await get(page, () => { moveStone(0, 1); });
            await page.locator('#btn-menu').click();
            await page.locator('#btn-home').click();
            await startPractice(page, 3);
            await solveIt(page);
            await page.reload();
            await page.locator('#btn-continue').click();
            expect(await get(page, () => [mode, moves, pegs[1]])).toEqual(['journey', 1, [1]]);
        });
    });

    test.describe('screen', () => {
        for (const [w, h] of [[1280, 720], [1920, 1080], [800, 600], [600, 340]]) {
            test(`everything fits at ${w}×${h} without scrolling`, async ({ page }) => {
                await page.setViewportSize({ width: w, height: h });
                await get(page, () => startCourse(11));
                await expect.poll(() => get(page, () => document.documentElement.scrollHeight <= innerHeight
                    && document.documentElement.scrollWidth <= innerWidth)).toBe(true);
                const b = await page.locator('#canvas').boundingBox();
                expect(b.height).toBeGreaterThan(h * 0.4);
                await clickPlace(page, 0);
                expect(await get(page, () => selected)).toBe(0);
            });
        }

        test('every stone is drawn inside its own place, whatever the size', async ({ page }) => {
            for (const width of [320, 700, 1400]) {
                await page.setViewportSize({ width, height: 600 });
                const ok = await get(page, () => {
                    startCourse(11);
                    fitBoard();
                    const col = view.w / 4;
                    return [1, 2, 3, 4, 5, 6, 7, 8].every((s) => stoneWidth(s) < col && (s === 1 || stoneWidth(s) > stoneWidth(s - 1)));
                });
                expect(ok).toBe(true);
            }
        });

        test('the canvas tells a screen reader where the stones are', async ({ page }) => {
            await startJourney(page);
            await get(page, () => { moveStone(0, 2); });
            await expect(page.locator('#canvas')).toHaveAttribute('aria-label', /Quarry: 3, 2\. Yard: empty\. Temple: 1/);
        });
    });
});
