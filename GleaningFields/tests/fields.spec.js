// The twelve fields and what is in them, high scores, saves and window sizes.
const { test, expect } = require('@playwright/test');
const { GAME_URL, SETTLE, open, start, finish, playField } = require('./helpers');

const rows = (page) => page.locator('#scores tbody tr');
const savedScores = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('gleaningfields-scores')));
const list = (...points) => JSON.stringify(points.map((score, i) => ({ name: `P${i + 1}`, score, field: 1 })));

test.describe('the twelve fields', () => {
    test.beforeEach(({ page }) => open(page));

    test('each has a name, a verse, a tip and a maze of its own', async ({ page }) => {
        const all = await page.evaluate(() => FIELDS);
        expect(all).toHaveLength(12);
        for (const key of ['name', 'ref']) expect(new Set(all.map((f) => f[key])).size).toBe(12);
        expect(new Set(all.map((f) => f.maze.join())).size).toBe(12);
        for (const f of all) {
            expect(f.ref).toMatch(/^Ruth 2:\d+$/);
            expect(f.verse).toMatch(/\S/);
            expect(f.tip).toMatch(/\S/);
        }
    });

    test('every maze is whole: closed in, all reachable, no dead ends, four lamps', async ({ page }) => {
        const mazes = await page.evaluate(() => FIELDS.map((f) => f.maze));
        mazes.forEach((maze, i) => {
            const at = `field ${i + 1}`;
            expect(maze, at).toHaveLength(21);
            for (const row of maze) expect(row, at).toMatch(/^[#.o PhwD-]{19}$/);
            const text = maze.join('');
            const count = (ch) => text.split(ch).length - 1;
            expect([count('o'), count('P'), count('h'), count('D')], at).toEqual([4, 1, 1, 1]);
            for (const row of maze) expect(row[0] === ' ', at).toBe(row[18] === ' '); // gaps come in pairs
            const open = (c, r) => r >= 0 && r < 21 && !'#D-'.includes(maze[r][(c + 19) % 19]);
            const ways = (c, r) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => [(c + x + 19) % 19, r + y]).filter(([x, y]) => open(x, y));
            const seen = new Set(['9,17']);
            const queue = [[9, 17]];
            for (const [c, r] of queue) for (const [x, y] of ways(c, r)) if (!seen.has(`${x},${y}`)) { seen.add(`${x},${y}`); queue.push([x, y]); }
            let total = 0;
            for (let r = 0; r < 21; r++) for (let c = 0; c < 19; c++) if (open(c, r)) { total++; expect(ways(c, r).length, `${at} ${c},${r}`).toBeGreaterThan(1); }
            expect(seen.size, at).toBe(total);
        });
    });

    test('they get harder, but a fox is never as fast as Ruth', async ({ page }) => {
        const [all, ruthSpeed] = await page.evaluate(() => [FIELDS, RUTH_SPEED]);
        all.forEach((f, i) => {
            expect(f.speed).toBeLessThan(ruthSpeed);
            expect(f.lamp).toBeGreaterThanOrEqual(3);
            if (!i) return;
            expect(f.speed).toBeGreaterThan(all[i - 1].speed);
            expect(f.lamp).toBeLessThanOrEqual(all[i - 1].lamp);
            expect(f.foxes.length).toBeGreaterThanOrEqual(all[i - 1].foxes.length);
        });
    });

    test('a gap in the hedge leads to the other side', async ({ page }) => {
        const gap = await page.evaluate(() => {
            const i = FIELDS.findIndex((f) => f.maze.some((r) => r[0] === ' '));
            startGame(i, 7);
            hold = 0;
            foxes.length = 0;
            const row = FIELDS[i].maze.findIndex((r) => r[0] === ' ');
            Object.assign(ruth, { col: 1, row, t: 0, dir: [-1, 0], want: [-1, 0] });
            step(0.4);
            return [ruth.col, ruth.row === row];
        });
        expect(gap[0]).toBeGreaterThan(14);
        expect(gap[1]).toBe(true);
    });

    test('foxes find each other across a gap too', async ({ page }) => {
        const hit = await page.evaluate(() => {
            startGame(2, 7);
            hold = 0;
            const row = maze.findIndex((r) => r[0] === ' ');
            foxes.length = 1;
            Object.assign(foxes[0], { mode: 'roam', col: 18, row, t: 0.7, dir: [1, 0] });
            Object.assign(ruth, { col: 0, row, t: 0, dir: [-1, 0], want: [-1, 0] });
            step(1 / 120);
            return caught;
        });
        expect(hit).toBe(true);
    });

    for (let i = 0; i < 12; i++) {
        test(`field ${i + 1} can be cleared by a careful player`, async ({ page }) => {
            const runs = [];
            for (const seed of [1, 2, 3, 4]) {
                runs.push(await playField(page, i, seed));
                if (['cleared', 'won'].includes(runs.at(-1).state)) return;
            }
            expect(runs, 'one of these should have cleared the field').toEqual([]);
        });
    }
});

test.describe('kinds of fox', () => {
    test.beforeEach(({ page }) => open(page));
    const target = (page, kind, fox, dir = [1, 0]) => page.evaluate(([k, f, d]) => {
        startGame(0, 7);
        scatter = false;
        Object.assign(ruth, { col: 5, row: 4, t: 0, dir: d });
        const { col, row } = quarry({ kind: k, col: f[0], row: f[1], corner: { col: 1, row: 1 } });
        return [col, row];
    }, [kind, fox, dir]);

    test('a tracker comes for her', async ({ page }) => expect(await target(page, 'tracker', [15, 19])).toEqual([5, 4]));
    test('a cutter-off runs to where she is going', async ({ page }) => expect(await target(page, 'cutter', [15, 19])).toEqual([9, 4]));
    test('a shy one comes, then loses heart close by', async ({ page }) => {
        expect(await target(page, 'shy', [15, 19])).toEqual([5, 4]);
        expect(await target(page, 'shy', [7, 4])).toEqual([1, 1]);
    });
    test('between chases all go to their corners', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(0, 7);
            scatter = true;
            const q = quarry({ kind: 'tracker', col: 9, row: 9, corner: { col: 17, row: 1 } });
            return [q.col, q.row];
        });
        expect(r).toEqual([17, 1]);
    });
});

test.describe('handfuls of purpose and jars', () => {
    test.beforeEach(({ page }) => open(page));

    test('a handful is let fall after a third of the grain, and does not lie for ever', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(1, 7);
            hold = 0;
            foxes.length = 0;
            const none = handful.time;
            while (gathered() < 1 / 3) { // sweep up without walking
                const row = grain.findIndex((g) => g.includes(1));
                gather(grain[row].indexOf(1), row);
            }
            step(1 / 60);
            const there = handful.time;
            step(there + 0.1);
            return [none, there, handful.time];
        });
        expect(r[0]).toBe(0);
        expect(r[1]).toBeGreaterThan(5);
        expect(r[2]).toBe(0);
    });

    test('picking it up scores more in later fields', async ({ page }) => {
        const worth = (i) => page.evaluate((n) => {
            startGame(n, 7);
            hold = 0;
            foxes.length = 0;
            handful.time = 5;
            grain[handful.row][handful.col] = 0;
            Object.assign(ruth, { col: handful.col, row: handful.row, t: 0 });
            step(1 / 120);
            return [score, handful.time];
        }, i);
        expect(await worth(1)).toEqual([200, 0]);
        expect(await worth(7)).toEqual([800, 0]);
    });

    test('a drink makes her quicker for a while, once for each jar', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(3, 7);
            hold = 0;
            foxes.length = 0;
            const jars = jarsLeft.length;
            const [j] = jarsLeft;
            Object.assign(ruth, { col: j.col, row: j.row, t: 0 });
            step(1 / 120);
            const fast = ruthSpeed();
            const time = jarTime;
            jarTime = 0;
            return { jars, left: jarsLeft.length, time, faster: fast > RUTH_SPEED && ruthSpeed() === RUTH_SPEED };
        });
        expect(r).toMatchObject({ jars: 2, left: 1, faster: true });
        expect(r.time).toBeGreaterThan(3);
    });

    test('one more life at 10,000 points, once', async ({ page }) => {
        await start(page);
        expect(await page.evaluate(() => { addPoints(9990); const a = lives; addPoints(10); const b = lives; addPoints(20000); return [a, b, lives]; }))
            .toEqual([3, 4, 4]);
    });
});

test.describe('from field to field', () => {
    test('clearing opens the next, shows the verse, and keeps score and lives', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { score = 500; lives = 2; clearField(); });
        await expect(page.locator('#overlay-title')).toContainText('gleaned');
        await expect(page.locator('#overlay-sub')).toContainText('Ruth 2:');
        await page.keyboard.press('Space'); // still held from play: ignored
        expect(await page.evaluate(() => state)).toBe('cleared');
        await page.waitForTimeout(SETTLE);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [field, score, lives, state])).toEqual([1, 500, 2, 'running']);
        expect(await page.evaluate(() => localStorage.getItem('gleaningfields-reached'))).toBe('2');
    });

    test('the last field ends the harvest, with points for lives left', async ({ page }) => {
        await open(page);
        await start(page, 11);
        await page.evaluate(() => { score = 1000; lives = 3; clearField(); });
        expect(await page.evaluate(() => [state, score])).toEqual(['won', 4000]);
        await expect(page.locator('#overlay-sub')).toContainText('Ruth 4:14');
    });

    test('those points do not earn a life once the harvest is over', async ({ page }) => {
        await open(page);
        await start(page, 11);
        await page.evaluate(() => { score = 9000; clearField(); });
        expect(await page.evaluate(() => [score, lives])).toEqual([12000, 3]);
    });

    test('a field already reached can be chosen, by mouse or keys', async ({ page }) => {
        await open(page, { 'gleaningfields-reached': '3' });
        await expect(page.locator('#pick-name')).toContainText('3.');
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-name')).toContainText('2.');
        await page.locator('#btn-prev').focus();
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#pick-name')).toContainText('1.');
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => field)).toBe(0);
    });

    test('there is nothing to choose at first', async ({ page }) => {
        await open(page);
        await expect(page.locator('#picker')).toBeHidden();
    });

    test('an arrow still held when the game ends does not start another', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.down('ArrowLeft');
        await finish(page, 0);
        await page.keyboard.down('ArrowLeft');
        expect(await page.evaluate(() => state)).toBe('over');
    });
});

test.describe('high scores', () => {
    test('a top five score is signed, listed, and there from the menu after a reload', async ({ page }) => {
        await open(page);
        await start(page, 2);
        await finish(page, 1230);
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Naomi');
        await page.keyboard.press('Enter');
        await expect(rows(page)).toHaveCount(1);
        await expect(rows(page).first()).toHaveClass('mine');
        expect(await savedScores(page)).toEqual([{ name: 'Naomi', score: 1230, field: 3 }]);
        await page.reload();
        await expect(page.locator('#best')).toHaveText('1230');
        await page.locator('#btn-scores').click();
        await expect(rows(page)).toContainText(['Naomi']);
        await page.locator('#btn-home').click();
        await expect(page.locator('#btn-scores')).toBeVisible();
    });

    test('only five are kept, best first, and an equal score goes below', async ({ page }) => {
        await open(page, { 'gleaningfields-scores': list(500, 400, 300, 200, 100) });
        await start(page);
        await finish(page, 300);
        await page.locator('#name-input').fill('New');
        await page.locator('#name-form button').click();
        expect((await savedScores(page)).map((s) => [s.name, s.score])).toEqual([['P1', 500], ['P2', 400], ['P3', 300], ['New', 300], ['P4', 200]]);
    });

    test('a score below the five, or of nothing, asks for no name', async ({ page }) => {
        await open(page, { 'gleaningfields-scores': list(500, 400, 300, 200, 100) });
        for (const points of [100, 0]) {
            await start(page);
            await finish(page, points);
            await expect(page.locator('#name-form')).toBeHidden();
            await expect(rows(page)).toHaveCount(5);
        }
    });

    test('a score nobody signed is kept under the last name', async ({ page }) => {
        await open(page, { 'gleaningfields-name': 'Boaz' });
        await start(page);
        await finish(page, 70);
        await page.locator('#btn-start').click();
        expect(await savedScores(page)).toEqual([{ name: 'Boaz', score: 70, field: 1 }]);
    });

    test('leaving halfway, or closing the page, keeps the score', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { score = 90; });
        await page.keyboard.press('p');
        await page.locator('#btn-home').click();
        await start(page);
        await page.evaluate(() => { score = 80; window.dispatchEvent(new Event('pagehide')); });
        expect((await savedScores(page)).map((s) => s.score)).toEqual([90, 80]);
    });

    test('a name is shown as text, trimmed to twelve letters', async ({ page }) => {
        await open(page);
        await start(page);
        await finish(page, 50);
        await page.evaluate(() => { nameInput.value = '  <b>Ruth</b> of Moab '; nameForm.requestSubmit(); });
        await expect(rows(page).first().locator('td').nth(1)).toHaveText('<b>Ruth</b>');
    });

    test('an old best score still counts', async ({ page }) => {
        await open(page, { 'pacman-best': '4321' });
        await expect(page.locator('#best')).toHaveText('4321');
    });

    test('damaged saves are ignored', async ({ page }) => {
        await open(page, {
            'gleaningfields-scores': '[{"name":"A","score":-4,"field":1},null,7,{"name":"B","score":50,"field":99},{"name":"C","score":60,"field":2}]',
            'gleaningfields-reached': '99', 'pacman-best': 'NaN',
        });
        expect(await page.evaluate(() => [loadScores(), reached, best])).toEqual([[{ name: 'C', score: 60, field: 2 }], 1, 60]);
        await page.evaluate(() => localStorage.setItem('gleaningfields-scores', '{oops'));
        expect(await page.evaluate(() => loadScores())).toEqual([]);
    });

    test('it plays, and remembers for now, where storage is blocked', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }));
        await page.goto(GAME_URL);
        await page.evaluate(() => { autoStep = false; });
        await start(page);
        await finish(page, 40);
        await page.locator('#name-form button').click();
        await expect(rows(page)).toHaveCount(1);
        expect(errors).toEqual([]);
    });
});

test.describe('the window', () => {
    for (const [width, height] of [[1280, 720], [1920, 1080], [800, 500], [360, 640], [700, 320]]) {
        test(`everything fits ${width}×${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page);
            await start(page);
            await page.waitForTimeout(100);
            const box = await page.locator('#canvas').boundingBox();
            expect(box.y).toBeGreaterThanOrEqual(0);
            expect(box.y + box.height).toBeLessThanOrEqual(height);
            expect(box.x + box.width).toBeLessThanOrEqual(width);
            expect(box.height).toBeGreaterThan(Math.min(height, (width * 21) / 19) * 0.7);
            expect(box.width / box.height).toBeCloseTo(19 / 21, 1);
            expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(true);
        });
    }

    test('it runs by itself, drawing every state, without an error', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.goto(GAME_URL);
        await page.keyboard.press('ArrowLeft');
        await expect.poll(() => page.evaluate(() => score), { timeout: 5000 }).toBeGreaterThan(0);
        await page.evaluate(() => {
            autoStep = false;
            for (let i = 0; i < FIELDS.length; i++) {
                startGame(i, 1);
                draw();
                hold = 0;
                foxes.forEach((f, n) => Object.assign(f, { mode: ['roam', 'home', 'roam', 'den'][n], afraid: n === 0 }));
                Object.assign(foxes[2], { col: 18, t: 0.5, dir: [1, 0] });
                lampTime = 1;
                jarTime = 1;
                handful.time = 1;
                addPopup(3, 3, 200);
                draw();
            }
        });
        expect(errors).toEqual([]);
    });
});
