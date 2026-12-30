// The rooms, the hints, and everything the browser remembers.
const { test, expect } = require('@playwright/test');
const { open, start, solve, at, useBoard, countAnswers } = require('./helpers');

test.describe('the twelve rooms', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('each is square, with a name, a verse and stones that count their lamps', async ({ page }) => {
        const rooms = await page.evaluate(() => ROOMS);
        expect(rooms).toHaveLength(12);
        expect(new Set(rooms.map((r) => r.name)).size).toBe(12);
        for (const { name, verse, ref, board } of rooms) {
            expect(verse.length, name).toBeGreaterThan(20);
            expect(ref, name).toMatch(/^(\d )?[A-Z][a-z]+ \d+:\d+$/);
            for (const row of board) {
                expect(row, name).toHaveLength(board.length);
                expect(row, name).toMatch(/^[.o#0-4]+$/);
            }
        }
    });

    test('each has exactly one answer, the one that is kept', async ({ page }) => {
        const rooms = await page.evaluate(() => ROOMS);
        for (const { name, board } of rooms) expect(countAnswers(board), name).toBe(1);
        expect(countAnswers(['..', '..'])).toBe(2); // the counter does see a second answer
        expect(countAnswers(['...', '.4.', '...'])).toBe(1);
        expect(countAnswers(['1.', '..'])).toBe(0);
        const solved = await page.evaluate(() => ROOMS.map((_, i) => {
            loadRoom(i + 1);
            for (const j of answer) lamps.add(j);
            return isSolved();
        }));
        expect(solved).toEqual(Array(12).fill(true));
    });

    test('they never get smaller, and the four older rooms come first', async ({ page }) => {
        const boards = await page.evaluate(() => ROOMS.map((r) => r.board));
        const sizes = boards.map((b) => b.length);
        expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
        expect(boards.slice(0, 4).map((b) => b[0].replace(/o/g, '.'))).toEqual(['1.3...1', '.2.3..0', '.3.2...', '.3..1..']);
    });
});

test.describe('hints', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('hints alone light every room, are never wrong, and pay nothing', async ({ page }) => {
        const results = await page.evaluate(() => ROOMS.map((_, n) => {
            startJourney(n + 1);
            let wrong = 0;
            for (let i = 0; state === 'playing' && i < 60; i++) {
                giveHint();
                for (const j of lamps) if (!answer.includes(j)) wrong++;
                for (const j of marks) if (answer.includes(j)) wrong++;
            }
            return [state !== 'playing', wrong, score];
        }));
        expect(results).toEqual(Array(12).fill([true, 0, 0]));
    });

    test('a hint sets one lamp for good and says why', async ({ page }) => {
        await start(page);
        await page.locator('#btn-hint').click();
        expect(await page.evaluate(() => [lamps.size, fixed.size, hints])).toEqual([1, 1, 1]);
        await expect(page.locator('#status')).toHaveText(/^Row \d, column \d: /);
        expect(await page.evaluate(() => {
            const [i] = lamps;
            toggleLamp(i);
            toggleMark(i);
            undo();
            restartRoom();
            return lamps.has(i);
        })).toBe(true);
    });

    test('a hint takes away wrong lamps and marks before anything else', async ({ page }) => {
        await start(page);
        await page.evaluate(() => {
            const floor = map.stones.map((s, i) => i).filter((i) => map.stones[i] === null);
            const wrong = floor.find((i) => !answer.includes(i));
            toggleLamp(wrong);
            toggleMark(answer[0]);
            toggleLamp(answer[1]);
        });
        await page.locator('#btn-hint').click();
        expect(await page.evaluate(() => [[...lamps].join() === String(answer[1]), marks.size, fixed.size])).toEqual([true, 0, 0]);
        await expect(page.locator('#status')).toContainText('not right');
    });

    test('what a hint said stays until something changes', async ({ page }) => {
        await start(page);
        await page.locator('#btn-hint').click();
        const said = await page.locator('#status').textContent();
        expect(said).toMatch(/ringed \d \(row \d, column \d\)/);
        await page.mouse.click(...await at(page, 0)); // a stone
        await page.keyboard.press('u'); // nothing to undo
        await expect(page.locator('#status')).toHaveText(said);
        await page.evaluate(() => use(toggleMark, map.stones.lastIndexOf(null)));
        await expect(page.locator('#status')).not.toHaveText(said);
    });

    test('the reasons given are true', async ({ page }) => {
        const reason = async (...board) => {
            await useBoard(page, ...board);
            return page.evaluate(() => { const h = giveHint(); return [h.kind, h.lamp, h.from]; });
        };
        expect(await reason('o2o', '.#.', '.o.')).toEqual(['stone', 2, 1]);
        expect(await reason('o#.', '##o', '.o#')).toEqual(['only', 0, 0]);
    });
});

test.describe('high scores', () => {
    const scores = [500, 400, 300, 200, 100].map((score, i) => ({ name: `P${i}`, score, room: 2 }));
    const names = (page) => page.locator('#scores tbody td:nth-child(2)').allTextContents();

    test('the menu opens the list, and says so when it is empty', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-title')).toHaveText('High Scores');
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Light Up');
    });

    test('a top five score is signed, kept in order, and still there after a reload', async ({ page }) => {
        await open(page, { 'lightup-scores': scores });
        await start(page);
        await page.evaluate(() => { score = 350; endJourney(); });
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Dorcas');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toContainText('Dorcas');
        await expect(page.locator('#name-form')).toBeHidden();
        await page.reload();
        await page.locator('#btn-scores').click();
        expect(await names(page)).toEqual(['P0', 'P1', 'Dorcas', 'P2', 'P3']);
    });

    test('a score below the five asks for no name, and an equal one comes after', async ({ page }) => {
        await open(page, { 'lightup-scores': scores });
        await start(page);
        await page.evaluate(() => { score = 100; endJourney(); });
        await expect(page.locator('#name-form')).toBeHidden();
        expect(await names(page)).toEqual(['P0', 'P1', 'P2', 'P3', 'P4']);
    });

    test('the last name is offered again, and signs a score nobody signed', async ({ page }) => {
        await open(page, { 'lightup-name': 'Lydia' });
        await start(page);
        await page.evaluate(() => { score = 90; endJourney(); });
        await expect(page.locator('#name-input')).toHaveValue('Lydia');
        await page.reload();
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Lydia', score: 90, room: 1 }]);
    });

    test('names are shortened, and shown as text rather than as a page', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { score = 90; endJourney(); });
        await page.evaluate(() => { nameInput.value = '<b>x</b>  and more'; });
        await page.locator('#name-form button').click();
        expect(await names(page)).toEqual(['<b>x</b> and']);
    });

    test('damaged saves are ignored', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        for (const bad of ['{', 'null', '7', '[null, 3, {"name": 4}]', '{"room": 99}', '{"room": 1, "score": 0, "lamps": 5}']) {
            await open(page, { 'lightup-scores': bad, 'lightup-journey': bad, 'lightup-reached': bad, 'lightup-bests': bad });
            await expect(page.locator('#overlay-title')).toHaveText('Light Up');
            expect(await page.evaluate(() => loadScores())).toEqual([]);
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => [state, room, score])).toEqual(['playing', 1, 0]);
        }
        expect(errors).toEqual([]);
    });

    test('the game plays when the browser refuses storage', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await open(page);
        await start(page);
        await solve(page);
        await expect(page.locator('#overlay-title')).toContainText('is full of light');
        await page.evaluate(() => { nextRoom(); endJourney(); });
        await page.locator('#name-input').fill('Silas');
        await page.locator('#name-form button').click();
        expect(await names(page)).toEqual(['Silas']);
    });
});

test.describe('a journey is kept', () => {
    test('lamps, marks, hints and score come back after a reload', async ({ page }) => {
        await open(page);
        await start(page);
        await solve(page);
        await page.evaluate(() => {
            nextRoom();
            giveHint();
            toggleLamp(answer.find((i) => !lamps.has(i)));
            toggleMark(map.stones.findIndex((s, i) => s === null && !lamps.has(i) && !marks.has(i)));
        });
        const board = () => page.evaluate(() => [room, score, placed, hints, [...lamps], [...marks], [...fixed]]);
        const before = await board();
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Continue');
        await page.locator('#btn-start').click();
        expect(await board()).toEqual(before);
    });

    test('a room just lit is not paid for twice', async ({ page }) => {
        await open(page);
        await start(page);
        await solve(page);
        const paid = await page.evaluate(() => score);
        await page.reload();
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [room, score, lamps.size, placed])).toEqual([2, paid, 0, 0]);
    });

    test('an impossible save is not believed', async ({ page }) => {
        const save = { room: 1, score: 0, placed: 0, hints: 0, lamps: [], marks: [], fixed: [] };
        await open(page, { 'lightup-journey': { ...save, score: 5 } });
        await expect(page.locator('#btn-start')).toHaveText('Start Journey');
        // Lamps on stones, off the board or finishing the room are left out.
        await open(page, { 'lightup-journey': { ...save, lamps: [0, 900, -1, 'x', 1], marks: [1, 2, 4], fixed: [4] } });
        expect(await page.evaluate(() => [[...lamps], [...marks], [...fixed], placed])).toEqual([[1], [4], [], 1]);
        const all = await page.evaluate(() => answer);
        await open(page, { 'lightup-journey': { ...save, lamps: all } });
        expect(await page.evaluate(() => lamps.size)).toBe(0);
    });

    test('a second tab left open does not close rooms again', async ({ page }) => {
        await open(page);
        await page.evaluate(() => localStorage.setItem('lightup-reached', '6'));
        await start(page);
        await solve(page);
        expect(await page.evaluate(() => loadReached())).toBe(6);
    });

    test('starting again keeps the score of the journey left behind', async ({ page }) => {
        await open(page, { 'lightup-name': 'Aquila' });
        await start(page);
        await solve(page);
        await page.evaluate(() => { nextRoom(); goHome(); });
        await page.locator('#btn-new').click();
        expect(await page.evaluate(() => loadScores().map((s) => s.name))).toEqual(['Aquila']);
        expect(await page.evaluate(() => score)).toBe(0);
    });

    test('a journey can be ended early and signed', async ({ page }) => {
        await open(page);
        await start(page);
        await solve(page);
        await page.locator('#btn-start').click();
        await page.locator('#btn-menu').click();
        await page.locator('#btn-end').click();
        await expect(page.locator('#overlay-title')).toHaveText('Journey’s end');
        await page.locator('#name-input').fill('Priscilla');
        await page.locator('#name-form button').click();
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Start Journey');
    });

    test('lighting a room opens the next one on the menu, with its best kept', async ({ page }) => {
        await open(page);
        await expect(page.locator('#picker')).toBeHidden();
        await start(page);
        await solve(page);
        await page.reload();
        await expect(page.locator('#pick-name')).toContainText('1. ');
        await expect(page.locator('#pick-best')).toHaveText(`best ${await page.evaluate(() => score)}`);
        await page.locator('#btn-next').click();
        await expect(page.locator('#pick-best')).toHaveText('not yet lit');
        await page.locator('#btn-next').click({ force: true }); // there is no third yet
        await page.locator('#btn-new').click();
        expect(await page.evaluate(() => room)).toBe(2);
    });
});
