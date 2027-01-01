const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

const overlay = (page) => page.locator('#overlay');
const title = (page) => page.locator('#overlay-title');
const rows = (page) => page.locator('#scores tbody tr');

/** Opens the game with no waiting before a reply or the result. */
async function open(page) {
    await page.goto(GAME_URL);
    await page.evaluate(() => { pace.reply = pace.result = 0; });
}

/** Starts the plain 9 x 9 field with the other traveller standing still. */
async function openClassic(page) {
    await page.evaluate(() => { pace.reply = 1e9; newJourney(CLASSIC_FIELD); });
}

const you = (page) => page.evaluate(() => cellPlace(game.pos, game.pos.at[YOU]));
const hedges = (page) => page.evaluate(() => game.pos.hedges.map((h) => h.o + h.r + h.c));

/** Puts both travellers a step from home, then lets `side` arrive. */
async function finishWith(page, side) {
    await page.evaluate((s) => {
        const { pos } = game;
        const last = pos.size - 1;
        pos.at = [cellIndex(pos, 1, 0), cellIndex(pos, last - 1, last)];
        pos.turn = s;
        game.walk(s === YOU ? 0 : last, s === YOU ? 0 : last);
    }, side);
}

async function clickAt(page, point, options = {}) {
    await page.locator('#canvas').click({ position: point, ...options });
}
const squarePoint = (page, r, c) => page.evaluate(([a, b]) => squareCentre(a, b), [r, c]);
const slotPoint = (page, r, c) => page.evaluate(([a, b]) => slotCentre(a, b), [r, c]);

test.describe('Hedge of Thorns', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('opens on a menu with the new name', async ({ page }) => {
        await expect(page).toHaveTitle('Hedge of Thorns');
        await expect(title(page)).toHaveText('Hedge of Thorns');
        await expect(page.locator('#btn-start')).toHaveText('Begin');
        await expect(page.locator('body')).not.toContainText(/quoridor/i);
    });

    test('Space on the menu begins the first field', async ({ page }) => {
        await page.keyboard.press('Space');
        await expect(overlay(page)).toBeHidden();
        expect(await page.evaluate(() => [game.state, journey.field])).toEqual(['playing', 1]);
        await expect(page.locator('#field')).toHaveText('1/12');
    });

    test('there are twelve different fields, each fair to both sides', async ({ page }) => {
        const fields = await page.evaluate(() => FIELDS.map((f) => {
            const pos = newPosition(f);
            const turned = pos.hedges.map((h) => `${h.o}${f.size - 2 - h.r}${f.size - 2 - h.c}`).sort().join();
            return {
                ...f, steps: [distance(pos, YOU), distance(pos, THEM)], count: pos.hedges.length,
                same: turned === pos.hedges.map((h) => `${h.o}${h.r}${h.c}`).sort().join(),
            };
        }));
        expect(fields).toHaveLength(12);
        expect(new Set(fields.map((f) => f.name)).size).toBe(12);
        expect(new Set(fields.map((f) => f.ref)).size).toBe(12);
        for (const f of fields) {
            expect(f.ref, f.name).toMatch(/\d+:\d+/);
            expect(f.verse.length, f.name).toBeGreaterThan(20);
            expect(f.tip.length, f.name).toBeGreaterThan(10);
            expect(f.same, `${f.name} looks the same from both ends`).toBe(true);
            expect(f.steps[0], f.name).toBeGreaterThan(0);
            expect(f.steps[0], f.name).toBe(f.steps[1]);
            expect(f.count, `${f.name}: all its hedges fit`).toBe((f.old || []).length * 2);
        }
    });

    test.describe('playing with the mouse', () => {
        test.beforeEach(async ({ page }) => { await openClassic(page); });

        test('a click on a lit square walks there and passes the turn', async ({ page }) => {
            await clickAt(page, await squarePoint(page, 7, 4));
            expect(await you(page)).toEqual([7, 4]);
            expect(await page.evaluate(() => game.pos.turn)).toBe(1);
        });

        test('a click on any other square does nothing', async ({ page }) => {
            await clickAt(page, await squarePoint(page, 2, 2));
            expect(await you(page)).toEqual([8, 4]);
            expect(await hedges(page)).toEqual([]);
        });

        test('a click on a groove plants a hedge', async ({ page }) => {
            await clickAt(page, await slotPoint(page, 4, 4));
            expect(await hedges(page)).toEqual(['h44']);
            await expect(page.locator('#hedges-you')).toHaveText('9');
            await expect(page.locator('#hedges-them')).toHaveText('10');
        });

        test('it need not be at a crossing: part way along a groove will do', async ({ page }) => {
            const a = await slotPoint(page, 4, 4);
            const b = await slotPoint(page, 4, 5);
            await clickAt(page, { x: a.x + (b.x - a.x) * 0.4, y: a.y });
            expect(await hedges(page)).toEqual(['h44']);
        });

        test('R, the right button and Turn all turn the hedge', async ({ page }) => {
            const way = () => page.evaluate(() => aim);
            expect(await way()).toBe('h');
            await page.keyboard.press('r');
            expect(await way()).toBe('v');
            await page.locator('#btn-turn').click();
            expect(await way()).toBe('h');
            await clickAt(page, await slotPoint(page, 4, 4), { button: 'right' });
            expect(await way()).toBe('v');
            await clickAt(page, await slotPoint(page, 4, 4));
            expect(await hedges(page)).toEqual(['v44']);
        });

        test('a hedge that is not allowed says why and costs nothing', async ({ page }) => {
            await page.evaluate(() => { addHedge(game.pos, parseHedge('h44')); });
            await clickAt(page, await slotPoint(page, 4, 5));
            await expect(page.locator('#tip')).toContainText('in the way');

            await page.evaluate(() => {
                game.pos.at[YOU] = cellIndex(game.pos, 8, 0);
                addHedge(game.pos, parseHedge('h70'));
                aim = 'v';
            });
            await clickAt(page, await slotPoint(page, 7, 1));
            await expect(page.locator('#tip')).toContainText('shut');

            await page.evaluate(() => { game.pos.left[YOU] = 0; });
            await clickAt(page, await slotPoint(page, 2, 2));
            await expect(page.locator('#tip')).toContainText('no hedges left');
            expect(await page.evaluate(() => [game.pos.turn, game.pos.hedges.length])).toEqual([0, 2]);
        });

        test('clicks land on the right square at any size', async ({ page }) => {
            for (const size of [{ width: 700, height: 500 }, { width: 1600, height: 1100 }]) {
                await page.setViewportSize(size);
                await openClassic(page);
                await page.waitForTimeout(300);
                await clickAt(page, await squarePoint(page, 7, 4));
                expect(await you(page)).toEqual([7, 4]);
            }
        });

        test('nothing can be played out of turn', async ({ page }) => {
            await clickAt(page, await squarePoint(page, 7, 4));
            await clickAt(page, await slotPoint(page, 4, 4));
            await page.keyboard.press('ArrowUp');
            expect(await you(page)).toEqual([7, 4]);
            expect(await hedges(page)).toEqual([]);
        });
    });

    test.describe('playing from the keyboard', () => {
        test.beforeEach(async ({ page }) => { await openClassic(page); });

        test('arrows and WASD walk', async ({ page }) => {
            await page.keyboard.press('ArrowUp');
            expect(await you(page)).toEqual([7, 4]);
            await page.evaluate(() => { game.pos.turn = YOU; });
            await page.keyboard.press('a');
            expect(await you(page)).toEqual([7, 3]);
        });

        test('Enter takes out a hedge, arrows move it, R turns it, Enter plants it', async ({ page }) => {
            await page.keyboard.press('Enter');
            const from = await page.evaluate(() => ({ ...ghost }));
            await page.keyboard.press('ArrowDown');
            await page.keyboard.press('ArrowRight');
            await page.keyboard.press('r');
            expect(await you(page)).toEqual([8, 4]);
            await page.keyboard.press('Enter');
            expect(await hedges(page)).toEqual([`v${from.r + 1}${from.c + 1}`]);
            expect(await page.evaluate(() => ghost)).toBeNull();
        });

        test('Escape puts the hedge away again', async ({ page }) => {
            await page.keyboard.press('Enter');
            await page.keyboard.press('Escape');
            expect(await page.evaluate(() => ghost)).toBeNull();
            await expect(overlay(page)).toBeHidden();
            await page.keyboard.press('ArrowUp');
            expect(await you(page)).toEqual([7, 4]);
        });

        test('an arrow passes over the other traveller', async ({ page }) => {
            await page.evaluate(() => { game.pos.at = [cellIndex(game.pos, 5, 4), cellIndex(game.pos, 4, 4)]; });
            await page.keyboard.press('ArrowUp');
            expect(await you(page)).toEqual([3, 4]);
        });

        test('with two ways round, a second arrow chooses', async ({ page }) => {
            await page.evaluate(() => {
                game.pos.at = [cellIndex(game.pos, 5, 4), cellIndex(game.pos, 4, 4)];
                addHedge(game.pos, parseHedge('h34'));
            });
            await page.keyboard.press('ArrowUp');
            expect(await you(page)).toEqual([5, 4]);
            await expect(page.locator('#tip')).toContainText('round');
            await page.keyboard.press('ArrowRight');
            expect(await you(page)).toEqual([4, 5]);
        });

        test('with one way round, the arrow takes it', async ({ page }) => {
            await page.evaluate(() => {
                game.pos.at = [cellIndex(game.pos, 5, 4), cellIndex(game.pos, 4, 4)];
                addHedge(game.pos, parseHedge('h34'));
                addHedge(game.pos, parseHedge('v43'));
            });
            await page.keyboard.press('ArrowUp');
            expect(await you(page)).toEqual([4, 5]);
        });

        test('browser shortcuts are left alone', async ({ page }) => {
            await page.evaluate(() => {
                for (const key of ['r', 'u', 'h', 'm']) {
                    document.body.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true }));
                }
            });
            expect(await page.evaluate(() => [aim, journey.helps, paused])).toEqual(['h', 0, false]);
        });
    });

    test.describe('the other traveller', () => {
        test('answers each move by itself', async ({ page }) => {
            await page.evaluate(() => newJourney(1));
            await page.keyboard.press('ArrowUp');
            await expect.poll(() => page.evaluate(() => game.past.length)).toBe(2);
            expect(await page.evaluate(() => game.pos.turn)).toBe(0);
        });

        test('never moves early in a new game', async ({ page }) => {
            const moves = await page.evaluate(async () => {
                pace.reply = 60;
                newJourney(1);
                const walked = game.walk(5, 2);
                newJourney(1);
                await new Promise((done) => { setTimeout(done, 200); });
                return [walked, game.past.length];
            });
            expect(moves).toEqual([true, 0]);
        });

        test('waits while the menu is open', async ({ page }) => {
            await page.evaluate(() => { pace.reply = 60; newJourney(1); game.walk(5, 2); showMenu(); });
            await page.waitForTimeout(200);
            expect(await page.evaluate(() => game.past.length)).toBe(1);
            await page.locator('#btn-start').click();
            await expect.poll(() => page.evaluate(() => game.past.length)).toBe(2);
        });
    });

    test.describe('undo, hint and restart', () => {
        test.beforeEach(async ({ page }) => { await openClassic(page); });

        test('undo takes back your move and the reply', async ({ page }) => {
            await page.evaluate(() => { game.plant(parseHedge('h44')); game.answer(); });
            await page.keyboard.press('u');
            expect(await hedges(page)).toEqual([]);
            expect(await page.evaluate(() => [game.pos.turn, ...game.pos.left, journey.helps])).toEqual([0, 10, 10, 1]);
            await expect(page.locator('#btn-undo')).toBeDisabled();
        });

        test('a hint shows a move that is allowed, once', async ({ page }) => {
            await page.keyboard.press('h');
            await page.keyboard.press('h');
            expect(await page.evaluate(() => {
                const h = game.hint;
                const ok = h.walk === undefined ? canPlant(game.pos, h) : walksFor(game.pos, YOU).includes(h.walk);
                return [ok, journey.helps];
            })).toEqual([true, 1]);
        });

        test('restart clears the field and can itself be undone', async ({ page }) => {
            await page.evaluate(() => { game.plant(parseHedge('h44')); game.pos.turn = YOU; });
            await page.locator('#btn-restart').click();
            expect(await hedges(page)).toEqual([]);
            await page.locator('#btn-undo').click();
            expect(await hedges(page)).toEqual(['h44']);
        });

        test('what was half done does not outlive the position it was for', async ({ page }) => {
            const meet = () => page.evaluate(() => {
                newJourney(CLASSIC_FIELD);
                game.plant(parseHedge('v77')); // something to undo
                game.pos.turn = YOU;
                game.pos.at = [cellIndex(game.pos, 5, 4), cellIndex(game.pos, 4, 4)];
                addHedge(game.pos, parseHedge('h34'));
            });
            await meet();
            await page.keyboard.press('ArrowUp'); // two ways round: not chosen yet
            await page.keyboard.press('u');
            await expect(page.locator('#tip')).not.toContainText('round');
            await page.keyboard.press('ArrowLeft');
            expect(await you(page)).toEqual([8, 3]);

            await meet();
            await page.keyboard.press('Enter');
            await page.locator('#btn-restart').click();
            expect(await page.evaluate(() => ghost)).toBeNull();
        });

        test('a hint is explained even just after a refusal', async ({ page }) => {
            await page.evaluate(() => { addHedge(game.pos, parseHedge('h44')); });
            await clickAt(page, await slotPoint(page, 4, 5));
            await expect(page.locator('#tip')).toContainText('in the way');
            await page.keyboard.press('h');
            await expect(page.locator('#tip')).toContainText('strong move');
        });

        test('restart with nothing played costs nothing', async ({ page }) => {
            await page.locator('#btn-restart').click();
            expect(await page.evaluate(() => journey.helps)).toBe(0);
        });
    });

    test.describe('the journey', () => {
        test('a win pays points and opens the next field', async ({ page }) => {
            await page.evaluate(() => newJourney(1));
            await finishWith(page, 0);
            await expect(title(page)).toHaveText('The Plain Path');
            await expect(page.locator('#overlay-text')).toContainText('points');
            const res = await page.evaluate(() => [journey.field, journey.score, loadReached(), winPoints(1, 1, 0)]);
            expect(res[0]).toBe(2);
            expect(res[1]).toBe(res[3]);
            expect(res[2]).toBe(2);
            await page.locator('#btn-start').click();
            await expect(page.locator('#field')).toHaveText('2/12');
        });

        test('points grow with the field and the lead, and shrink with help, but never vanish', async ({ page }) => {
            const p = await page.evaluate(() => [
                winPoints(1, 1, 0), winPoints(2, 1, 0), winPoints(1, 4, 0), winPoints(1, 1, 1), winPoints(1, 1, 99),
            ]);
            expect(p[1]).toBeGreaterThan(p[0]);
            expect(p[2]).toBeGreaterThan(p[0]);
            expect(p[3]).toBeLessThan(p[0]);
            expect(p[4]).toBeGreaterThan(0);
        });

        test('three losses end it', async ({ page }) => {
            await page.evaluate(() => newJourney(3));
            for (const left of [2, 1]) {
                await finishWith(page, 1);
                await expect(page.locator('#overlay-text')).toContainText(`${left} tr`);
                await expect(page.locator('#tries')).toHaveText(String(left));
                await page.locator('#btn-start').click();
                expect(await page.evaluate(() => journey.field)).toBe(3);
            }
            await finishWith(page, 1);
            await expect(title(page)).toHaveText('The journey ends');
            await expect(page.locator('#name-form')).toBeHidden(); // no points, no place
        });

        test('winning the twelfth field finishes it', async ({ page }) => {
            await page.evaluate(() => newJourney(12));
            await finishWith(page, 0);
            await expect(title(page)).toHaveText('All twelve fields');
            await expect(page.locator('#name-form')).toBeVisible();
        });

        test('it goes on where it was after a reload', async ({ page }) => {
            await openClassic(page);
            await page.evaluate(() => { game.plant(parseHedge('v23')); game.answer(); journey.score = 300; keepBoard(); });
            const before = await page.evaluate(() => JSON.stringify([game.pos, journey.score]));
            await open(page);
            await expect(page.locator('#btn-start')).toHaveText(/^Continue field/);
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => JSON.stringify([game.pos, journey.score]))).toBe(before);
        });

        test('any field reached can be started from the menu', async ({ page }) => {
            await page.evaluate(() => reach(4));
            await page.reload();
            await expect(page.locator('#pick-name')).toContainText('4.');
            await page.locator('#btn-next').press('Enter'); // there is no next: nothing happens
            await expect(page.locator('#pick-name')).toContainText('4.');
            await page.locator('#btn-prev').click();
            await page.locator('#btn-start').click();
            await expect(page.locator('#field')).toHaveText('3/12');
        });
    });

    test.describe('high scores', () => {
        async function endWith(page, score) {
            await page.evaluate((s) => { newJourney(2); journey.score = s; endJourney(); }, score);
        }

        test('a top five score is signed, kept, and shown from the menu', async ({ page }) => {
            await endWith(page, 420);
            await page.locator('#name-input').fill('  Ruth  ');
            await page.keyboard.press('Enter');
            await expect(rows(page).first()).toHaveText('1Ruth4202');
            await expect(rows(page).first()).toHaveClass('mine');
            await page.reload();
            await page.locator('#btn-scores').click();
            await expect(rows(page)).toHaveCount(1);
            await expect(rows(page).first()).toContainText('Ruth');
        });

        test('only the best five are kept, in order, and a sixth is not asked for', async ({ page }) => {
            await page.evaluate(() => { for (const s of [10, 50, 30, 40, 20, 60]) addScore(`N${s}`, s, 1); });
            expect(await page.evaluate(() => loadScores().map((s) => s.score))).toEqual([60, 50, 40, 30, 20]);
            await endWith(page, 20); // equal to the last: the older stays
            await expect(page.locator('#name-form')).toBeHidden();
            await expect(rows(page)).toHaveCount(5);
        });

        test('the last name is offered again, and a blank one becomes Traveller', async ({ page }) => {
            await endWith(page, 100);
            await page.locator('#name-form button').click();
            await expect(rows(page).first()).toContainText('Traveller');
            await endWith(page, 200);
            await page.locator('#name-input').fill('Silas');
            await page.locator('#name-form button').click();
            await endWith(page, 300);
            await expect(page.locator('#name-input')).toHaveValue('Silas');
        });

        test('a score nobody signs is still kept, whichever way the screen is left', async ({ page }) => {
            await endWith(page, 111);
            await page.locator('#btn-home').click();
            await endWith(page, 222);
            await page.reload();
            await endWith(page, 333);
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => loadScores().map((s) => s.score))).toEqual([333, 222, 111]);
        });

        test('typing a name does not play the game', async ({ page }) => {
            await endWith(page, 100);
            await page.locator('#name-input').pressSequentially('humr');
            await expect(page.locator('#name-input')).toHaveValue('humr');
            await expect(page.locator('#name-form')).toBeVisible();
        });

        test('a name is shown as text, never as markup', async ({ page }) => {
            await endWith(page, 100);
            await page.locator('#name-input').fill('<b>x</b>');
            await page.keyboard.press('Enter');
            await expect(rows(page).first()).toContainText('<b>x</b>');
            expect(await page.locator('#scores b').count()).toBe(0);
        });
    });

    test.describe('saves', () => {
        test('damaged ones are ignored', async ({ page }) => {
            const good = await page.evaluate(() => { newJourney(4); return JSON.parse(store.get(JOURNEY_KEY)); });
            const bad = [
                'null', '{', '[]', '{"field":99}',
                JSON.stringify({ ...good, tries: 0 }),
                JSON.stringify({ ...good, board: { ...good.board, at: [999, 4] } }),
                JSON.stringify({ ...good, board: { ...good.board, at: [4, 4] } }),
                JSON.stringify({ ...good, board: { ...good.board, turn: 2 } }),
                JSON.stringify({ ...good, board: { ...good.board, planted: ['h440', 'h451'] } }),
                JSON.stringify({ ...good, board: { ...good.board, planted: [null] } }),
                JSON.stringify({ ...good, board: { ...good.board, planted: 'h' } }),
            ];
            for (const text of bad) {
                await page.evaluate((t) => {
                    localStorage.setItem(JOURNEY_KEY, t);
                    localStorage.setItem(SCORES_KEY, t);
                }, text);
                await page.reload();
                await expect(page.locator('#btn-start'), text).toHaveText('Begin');
            }
        });

        test('a hedge that has shut off the square you started on is no damage', async ({ page }) => {
            const same = await page.evaluate(() => {
                newJourney(CLASSIC_FIELD);
                const { pos } = game;
                pos.at[YOU] = cellIndex(pos, 5, 0);
                // A pen round the starting square, which nobody is in any more.
                for (const text of ['h73', 'v72', 'h75', 'v76']) addHedge(pos, { ...parseHedge(text), by: YOU });
                pos.left[YOU] -= 4;
                keepBoard();
                return JSON.stringify(loadJourney()?.board) === JSON.stringify(packPosition(pos));
            });
            expect(same).toBe(true);
        });

        test('the game still plays and keeps scores when storage is blocked', async ({ browser }) => {
            const page = await (await browser.newContext()).newPage();
            await page.addInitScript(() => {
                Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('no', 'SecurityError'); } });
            });
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await open(page);
            await page.evaluate(() => { newJourney(1); journey.score = 70; endJourney(); });
            await page.locator('#name-form button').click();
            await expect(rows(page)).toHaveCount(1);
            expect(errors).toEqual([]);
            await page.context().close();
        });
    });

    test.describe('two players', () => {
        test('both sides are played here, and the journey is untouched', async ({ page }) => {
            await openClassic(page);
            await page.evaluate(() => { journey.score = 50; keepBoard(); showMenu(); });
            await page.locator('#btn-two').click();
            await page.keyboard.press('ArrowUp');
            expect(await page.evaluate(() => [game.pos.turn, yourTurn()])).toEqual([1, true]);
            await page.keyboard.press('ArrowDown');
            expect(await page.evaluate(() => game.pos.at.map((i) => cellPlace(game.pos, i)))).toEqual([[7, 4], [1, 4]]);
            await finishWith(page, 1);
            await expect(title(page)).toHaveText('Rose is home first');
            expect(await page.evaluate(() => [journey.score, journey.tries])).toEqual([50, 3]);
        });
    });

    test.describe('screen', () => {
        for (const [width, height] of [[1280, 720], [1920, 1080], [800, 420], [500, 900]]) {
            test(`everything is in view at ${width} x ${height}`, async ({ page }) => {
                await page.setViewportSize({ width, height });
                await openClassic(page);
                await page.waitForTimeout(300);
                for (const sel of ['#canvas', '.hud', '#tip', '.tools']) {
                    await expect(page.locator(sel), sel).toBeInViewport({ ratio: 0.99 });
                }
                const box = await page.locator('#canvas').boundingBox();
                expect(box.width).toBeCloseTo(box.height, 0);
            });
        }

        test('the menu keeps the keyboard, and moves are read out', async ({ page }) => {
            await openClassic(page);
            await page.keyboard.press('ArrowUp');
            await expect(page.locator('#live')).toContainText('e2');
            await page.keyboard.press('m');
            await expect(overlay(page)).toBeVisible();
            expect(await page.evaluate(() => document.getElementById('wrap').inert)).toBe(true);
            await page.keyboard.press('Escape');
            await expect(overlay(page)).toBeHidden();
        });
    });
});
