const { test, expect } = require('@playwright/test');
const { GAME_URL, TABLE, open, start, lay, piece, weaveUntil, badTrio } = require('./helpers');

const get = (page, name) => page.evaluate((n) => game[n], name);
const stateOf = (page) => page.evaluate(() => state);
const FIVE = [900, 700, 500, 300, 100].map((score, i) => ({ name: `P${i}`, score, work: 1 }));

test.describe('playing a work', () => {
    test('starts from the menu', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('Blue, Purple and Scarlet');
        await page.click('#btn-start');
        await expect(page.locator('#overlay')).toBeHidden();
        await expect(page.locator('#board .piece')).toHaveCount(6);
        await expect(page.locator('#level')).toHaveText('1/12');
        await expect(page.locator('#trios')).toHaveText('0/4');
    });

    test('a trio pays, is woven in, and only its own places change', async ({ page }) => {
        await open(page);
        await lay(page);
        for (const slot of [0, 1, 2]) await piece(page, slot).click();
        const table = await get(page, 'table');
        expect(table.slice(3)).toEqual(TABLE.slice(3));
        expect(table.slice(0, 3)).not.toEqual([0, 1, 2]);
        expect(await get(page, 'cloth')).toEqual([[0, 1, 2]]);
        expect(await page.evaluate(() => score())).toBeGreaterThan(190); // 100, and nearly all the quick pay
        await expect(page.locator('#status')).toContainText('A trio!');
        await expect(page.locator('#cloth .patch.done')).toHaveCount(1);
        expect(await page.evaluate(() => triosIn(game.table).length)).toBeGreaterThan(0);
    });

    test('a piece can be put back', async ({ page }) => {
        await open(page);
        await lay(page);
        await piece(page, 0).click();
        await expect(piece(page, 0)).toHaveAttribute('aria-pressed', 'true');
        await piece(page, 0).click();
        await expect(piece(page, 0)).toHaveAttribute('aria-pressed', 'false');
    });

    test('a wrong trio costs a thread and says why', async ({ page }) => {
        await open(page);
        await lay(page);
        for (const slot of [0, 1, 3]) await piece(page, slot).click();
        expect(await get(page, 'threads')).toBe(2);
        expect(await get(page, 'table')).toEqual(TABLE);
        await expect(page.locator('#status')).toContainText('two are pomegranates and one is a bell');
        await expect(page.locator('#board [aria-pressed="true"]')).toHaveCount(0);
        await expect(page.locator('#threads')).toHaveAttribute('aria-label', '2 threads');
    });

    test('the last thread ends the journey', async ({ page }) => {
        await open(page);
        await lay(page, { threads: 1 });
        for (const slot of [0, 1, 3]) await piece(page, slot).click();
        expect(await stateOf(page)).toBe('over');
        await expect(page.locator('#overlay-title')).toHaveText('The thread has run out');
        await expect(page.locator('#overlay-detail')).toContainText('two are pomegranates and one is a bell');
    });

    test('quick pay runs down with the clock and never below nothing', async ({ page }) => {
        await open(page);
        await lay(page);
        const quick = (ms) => page.evaluate((t) => { game.elapsed = t; return quickPay(); }, ms);
        expect(await quick(0)).toBe(100);
        expect(await quick(30000)).toBe(50);
        expect(await quick(600000)).toBe(0);
    });

    test('the clock stops while the menu is up', async ({ page }) => {
        await open(page);
        await lay(page);
        await expect.poll(() => get(page, 'elapsed')).toBeGreaterThan(0);
        await page.keyboard.press('Escape');
        const then = await get(page, 'elapsed');
        await page.waitForTimeout(500);
        expect(await get(page, 'elapsed')).toBe(then);
        await expect(page.locator('#board svg').first()).toBeHidden(); // no studying the table either
    });

    test('runs pay more, up to a limit, and a mistake ends them', async ({ page }) => {
        await open(page);
        await lay(page);
        expect(await page.evaluate(() => [1, 2, 3, 6, 40].map(runPay))).toEqual([0, 10, 20, 50, 50]);
        await page.evaluate(() => { for (const s of goodTrios()[0]) pickPiece(s); });
        expect(await get(page, 'run')).toBe(1);
        const bad = await badTrio(page);
        await page.evaluate((slots) => slots.forEach(pickPiece), bad);
        expect(await get(page, 'run')).toBe(0);
    });

    test('hints light one more piece each time, and lower what the trio pays', async ({ page }) => {
        await open(page);
        await lay(page);
        for (let n = 1; n <= 3; n++) {
            await page.keyboard.press('h');
            await expect(page.locator('#board .hinted')).toHaveCount(n);
        }
        await page.keyboard.press('h');
        await expect(page.locator('#board .hinted')).toHaveCount(3);
        const slots = await get(page, 'target');
        for (const slot of slots) await piece(page, slot).click();
        expect(await page.evaluate(() => score())).toBe(10);
        expect(await get(page, 'run')).toBe(0);
        await expect(page.locator('#board .hinted')).toHaveCount(0);
    });

    test('a hint goes on from the pieces already picked', async ({ page }) => {
        await open(page);
        await lay(page);
        await piece(page, 4).click();
        await piece(page, 5).click();
        await page.keyboard.press('h');
        expect(await get(page, 'target')).toEqual(expect.arrayContaining([3, 4, 5]));
        await expect(piece(page, 3)).toHaveClass(/hinted/);
    });

    test('the marked piece must be in the trio, and forgetting it costs nothing', async ({ page }) => {
        await open(page);
        await lay(page, { pin: 3 });
        await expect(page.locator('#task')).toContainText('marked piece');
        for (const slot of [0, 1, 2]) await piece(page, slot).click();
        expect(await get(page, 'threads')).toBe(3);
        expect(await get(page, 'cloth')).toEqual([]);
        await expect(page.locator('#status')).toContainText('marked piece');
        for (const slot of [3, 4, 5]) await piece(page, slot).click();
        expect(await get(page, 'cloth')).toHaveLength(1);
    });

    test('a trio that was asked for pays more', async ({ page }) => {
        await open(page);
        const pay = (order) => page.evaluate(async ([o, table]) => {
            startJourney(4);
            Object.assign(game, { table: table.slice(), pin: null, order: o, elapsed: 1e6 });
            [0, 1, 2].forEach(pickPiece);
            return score();
        }, [order, TABLE]);
        expect(await pay({ feature: 'stitch', same: false })).toBe(150);
        expect(await pay({ feature: 'stitch', same: true })).toBe(100);
    });

    test('works with orders and marked pieces always ask for something possible', async ({ page }) => {
        await open(page);
        const kinds = await page.evaluate(() => WORKS.map((w, i) => {
            startJourney(i + 1);
            const seen = [];
            while (state === 'playing') {
                const trio = goodTrios()[0];
                const { pin, order } = game;
                if (w.twist === 'pin' && !trio.includes(pin)) seen.push('bad pin');
                if (w.twist === 'order' && !goodTrios().some((t) => fitsOrder(order, t.map((s) => game.table[s])))) seen.push('bad order');
                if (!w.twist && (pin !== null || order)) seen.push('extra');
                trio.forEach(pickPiece);
            }
            return seen;
        }));
        expect(kinds.flat()).toEqual([]);
    });
});

test.describe('the journey', () => {
    test('finishing a work pays, gives a thread back and opens the next', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { game.threads = 2; });
        await weaveUntil(page);
        expect(await stateOf(page)).toBe('finished');
        await expect(page.locator('#overlay-title')).toHaveText('The Spinning is finished');
        await expect(page.locator('#overlay-detail')).toContainText('100 for 2 threads');
        await page.click('#btn-start');
        expect(await get(page, 'level')).toBe(2);
        expect(await get(page, 'threads')).toBe(3);
        await expect(page.locator('#board .piece')).toHaveCount(9);
        await page.keyboard.press('Escape');
        await expect(page.locator('#picker')).toBeVisible();
    });

    test('threads stop at five', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { game.threads = 5; });
        await weaveUntil(page);
        await page.click('#btn-start');
        expect(await get(page, 'threads')).toBe(5);
    });

    test('all twelve can be played through', async ({ page }) => {
        await open(page);
        await start(page);
        for (let n = 1; n <= 12; n++) {
            expect(await get(page, 'level')).toBe(n);
            await weaveUntil(page);
            if (n < 12) await page.click('#btn-start');
        }
        expect(await stateOf(page)).toBe('over');
        await expect(page.locator('#overlay-title')).toHaveText('All the work is finished!');
        await expect(page.locator('#name-form')).toBeVisible();
    });

    test('a reload comes back to the same table', async ({ page }) => {
        await open(page);
        await start(page, 1);
        await weaveUntil(page, 2);
        await page.keyboard.press('h');
        const before = await page.evaluate(() => ({ ...game, elapsed: 0, score: score() }));
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Continue');
        await page.click('#btn-start');
        expect(await page.evaluate(() => ({ ...game, elapsed: 0, score: score() }))).toEqual(before);
    });

    test('a reload does not wind the clock back', async ({ page }) => {
        await open(page);
        await lay(page);
        await page.evaluate(() => { game.elapsed = 40000; });
        await page.reload();
        expect(await get(page, 'elapsed')).toBeGreaterThanOrEqual(40000);
    });

    test('a reload between works goes on to the next', async ({ page }) => {
        await open(page);
        await start(page);
        await weaveUntil(page);
        const points = await page.evaluate(() => score());
        await page.reload();
        await page.click('#btn-start');
        expect(await get(page, 'level')).toBe(2);
        expect(await page.evaluate(() => score())).toBe(points);
    });

    test('damaged saves are put aside', async ({ page }) => {
        const good = { level: 1, before: 0, earned: 0, threads: 3, run: 0, elapsed: 0, hints: 0, target: null, pin: null, order: null, cloth: [], table: [0, 3, 6, 9, 12, 15] };
        const works = async (save) => {
            await open(page, { 'setgame-journey': save });
            return page.evaluate(() => underway);
        };
        expect(await works(good)).toBe(true);
        for (const bad of [
            '{oops', 'null', '[]', '7',
            { ...good, level: 9 }, { ...good, level: 1.5 }, { ...good, threads: 0 }, { ...good, threads: 99 },
            { ...good, table: [0, 0, 6, 9, 12, 15] }, { ...good, table: [0, 1, 2, 3, 4, 5] }, { ...good, table: [0, 3] }, { ...good, table: 'x' },
            { ...good, before: 5 }, { ...good, earned: 1e9 }, { ...good, cloth: [[0, 3, 9]] }, { ...good, cloth: 4 },
            { ...good, pin: 77 }, { ...good, hints: 2, target: [0, 1, 3] }, { ...good, order: { feature: 'x' } },
        ]) expect(await works(bad), JSON.stringify(bad)).toBe(false);
    });

    test('plays on when the browser blocks storage', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await page.goto(GAME_URL);
        await page.click('#btn-start');
        await weaveUntil(page);
        await page.click('#btn-start');
        expect(await get(page, 'level')).toBe(2);
        expect(errors).toEqual([]);
    });

    test('another tab taking the journey on sends this one to the menu', async ({ page, context }) => {
        await open(page);
        await start(page);
        const other = await context.newPage();
        await other.goto(GAME_URL);
        await other.click('#btn-start');
        await weaveUntil(other, 2);
        await expect(page.locator('#overlay')).toBeVisible();
        await expect.poll(async () => (await get(page, 'cloth')).length).toBe(2);
    });
});

test.describe('high scores', () => {
    const finishWith = (page, points) => page.evaluate((p) => {
        startJourney(1);
        game.earned = p;
        endJourney();
    }, points);

    test('are opened from the title screen, empty at first', async ({ page }) => {
        await open(page);
        await page.click('#btn-scores');
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.click('#btn-home');
        await expect(page.locator('#btn-start')).toBeVisible();
    });

    test('a top five score takes a name and keeps it', async ({ page }) => {
        await open(page, { 'setgame-scores': FIVE });
        await finishWith(page, 600);
        await page.fill('#name-input', 'Bezaleel');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toContainText('Bezaleel');
        await page.reload();
        await page.click('#btn-scores');
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        await expect(page.locator('#scores tbody tr').nth(2)).toContainText('Bezaleel');
        await expect(page.locator('#scores')).not.toContainText('P4');
    });

    test('a lower score, or none, is not asked for a name', async ({ page }) => {
        await open(page, { 'setgame-scores': FIVE });
        await finishWith(page, 100);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores')).toBeVisible();
        await open(page, { 'setgame-scores': '[]' });
        await finishWith(page, 0);
        await expect(page.locator('#name-form')).toBeHidden();
    });

    test('an unsigned score is kept even if the page is closed', async ({ page }) => {
        await open(page);
        await finishWith(page, 250);
        await page.reload();
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Friend', score: 250, work: 1 }]);
    });

    test('names are shown as text, never as markup', async ({ page }) => {
        await open(page);
        await finishWith(page, 250);
        await page.fill('#name-input', '<b>x</b>');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toContainText('<b>x</b>');
        await expect(page.locator('#scores b')).toHaveCount(0);
    });

    test('a journey can be ended early and scored', async ({ page }) => {
        await open(page);
        await start(page);
        await weaveUntil(page, 3);
        await page.keyboard.press('Escape');
        await page.click('#btn-end');
        expect(await stateOf(page)).toBe('over');
        expect(await page.evaluate(() => loadScores().length)).toBe(1);
    });

    test('damaged scores are dropped', async ({ page }) => {
        await open(page, { 'setgame-scores': [{ name: 'Ok', score: 5, work: 2 }, { name: 4, score: 9, work: 1 }, { name: 'x', score: -4, work: 1 }, null] });
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Ok', score: 5, work: 2 }]);
    });
});

test.describe('keys, screens and help', () => {
    test('can be played from the keyboard', async ({ page }) => {
        await open(page);
        await lay(page);
        await piece(page, 0).focus();
        await page.keyboard.press('Space');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Enter');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Space');
        expect(await get(page, 'cloth')).toEqual([[0, 1, 2]]);
        await expect(piece(page, 2)).toBeFocused();
        await page.keyboard.press('ArrowDown');
        const columns = await page.evaluate(() => Number(getComputedStyle(board).getPropertyValue('--columns')));
        await expect(piece(page, 2 + columns)).toBeFocused();
    });

    test('shortcuts leave the browser its own keys', async ({ page }) => {
        await open(page);
        await lay(page);
        await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', ctrlKey: true, bubbles: true })));
        expect(await get(page, 'hints')).toBe(0);
    });

    test('How to play shows trios, and one that is not', async ({ page }) => {
        await open(page);
        await page.click('#btn-how');
        await expect(page.locator('#examples .example')).toHaveCount(3);
        const ids = await page.evaluate(() => EXAMPLES.map((e) => isTrio(...e.ids)));
        expect(ids).toEqual([true, true, false]);
        await page.click('#btn-home');
        await expect(page.locator('#examples')).toBeHidden();
    });

    test('three shapes on a piece stand apart', async ({ page }) => {
        await open(page);
        await lay(page, { table: [54, 57, 60, 3, 4, 5, 9, 13, 26, 40, 53, 79] });
        for (const slot of [0, 1, 2]) {
            const gaps = await piece(page, slot).evaluate((button) => {
                const boxes = [...button.querySelectorAll('path')].map((path) => path.getBoundingClientRect());
                const line = 3 * boxes[0].width / 36; // half a line on either side, which the boxes leave out
                return [boxes[1].left - boxes[0].right - line, boxes[2].left - boxes[1].right - line];
            });
            expect(Math.min(...gaps)).toBeGreaterThan(0);
        }
    });

    test('colour letters can be turned on, and stay on', async ({ page }) => {
        await open(page);
        await expect(page.locator('body')).not.toHaveClass(/letters/);
        await page.click('#btn-letters');
        await expect(page.locator('#btn-letters')).toHaveAttribute('aria-pressed', 'true');
        await page.reload();
        await lay(page);
        await expect(piece(page, 0).locator('.letter')).toBeVisible();
        await expect(piece(page, 0).locator('.letter')).toHaveText('B');
    });

    for (const [width, height] of [[320, 568], [568, 320], [390, 844], [844, 390], [768, 1024], [1280, 720], [1920, 1080]]) {
        test(`fits ${width} by ${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page);
            for (const n of [1, 2, 6, 7]) {
                await start(page, n);
                const m = await page.evaluate(() => {
                    const boxes = [...document.querySelectorAll('#board .piece')].map((b) => b.getBoundingClientRect());
                    const others = [...document.querySelectorAll('.hud, .foot, #cloth, #task')].map((b) => b.getBoundingClientRect());
                    const hits = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
                    return {
                        scroll: [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight],
                        inside: boxes.every((b) => b.left >= 5 && b.top >= 5 && b.right <= innerWidth - 5 && b.bottom <= innerHeight),
                        small: Math.min(...boxes.map((b) => Math.min(b.width, b.height))),
                        overlaps: boxes.some((b, i) => boxes.some((c, j) => j > i && hits(b, c)) || others.some((o) => hits(b, o))),
                        tools: [...document.querySelectorAll('.tools button')].every((b) => b.getBoundingClientRect().bottom <= innerHeight),
                    };
                });
                expect(Math.max(...m.scroll)).toBeLessThanOrEqual(0);
                expect(m).toMatchObject({ inside: true, overlaps: false, tools: true });
                expect(m.small).toBeGreaterThanOrEqual(44);
            }
        });
    }
});
