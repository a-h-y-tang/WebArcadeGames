// The rules, and playing with a mouse and a keyboard.
const { test, expect } = require('@playwright/test');
const { open, start, solve, at, drag, corners, useSmall } = require('./helpers');

const F = (r, c, w, h) => ({ r, c, w, h });
const A = F(0, 0, 3, 1);
const B = F(1, 0, 1, 2);
const C = F(1, 1, 2, 2);

const marks = (page) => page.evaluate(() => fields.map(({ r, c, w, h }) => ({ r, c, w, h })));
const mark = (page, field) => page.evaluate((f) => markField(f), field);

test.describe('Land of Inheritance', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test.describe('starting', () => {
        test('opens on the menu', async ({ page }) => {
            await expect(page).toHaveTitle('Land of Inheritance');
            await expect(page.locator('#overlay-title')).toHaveText('Land of Inheritance');
            await expect(page.locator('#overlay-sub')).toContainText('Joshua 18:10');
            await expect(page.locator('#overlay-detail')).toContainText('stone');
            await expect(page.locator('#btn-scores')).toBeVisible();
            expect(await page.evaluate(() => state)).toBe('menu');
        });

        test('Enter starts a journey in the first land', async ({ page }) => {
            await page.keyboard.press('Enter');
            await expect(page.locator('#overlay')).toBeHidden();
            await expect(page.locator('#level')).toHaveText('1/12');
            await expect(page.locator('#count')).toHaveText(/^0\/\d+$/);
            await expect(page.locator('#canvas')).toBeFocused();
            expect(await page.evaluate(() => [state, size])).toEqual(['playing', 7]);
        });

        test('nothing can be marked behind the menu', async ({ page }) => {
            expect(await page.evaluate(() => [markField(answer[0]), fields.length])).toEqual([false, 0]);
        });
    });

    test.describe('rules', () => {
        test.beforeEach(async ({ page }) => { await useSmall(page); });

        test('a field needs one stone, and ground nobody has', async ({ page }) => {
            expect(await page.evaluate(() => [
                whyNot({ r: 2, c: 0, w: 3, h: 1 }),
                whyNot({ r: 0, c: 0, w: 1, h: 2 }),
                whyNot({ r: 1, c: 0, w: 1, h: 1 }),
                whyNot({ r: 2, c: 2, w: 2, h: 1 }),
                whyNot({ r: 0, c: 0, w: 3, h: 1 }),
            ])).toEqual(['none', 'many', 'small', 'outside', null]);
            await mark(page, A);
            expect(await page.evaluate(() => whyNot({ r: 0, c: 1, w: 2, h: 2 }))).toBe('taken');
            expect(await mark(page, F(0, 1, 2, 2))).toBe(false);
            expect(await marks(page)).toEqual([A]);
        });

        test('a field of the wrong size may stand, but does not count', async ({ page }) => {
            await drag(page, [0, 0], [0, 1]);
            expect(await marks(page)).toEqual([F(0, 0, 2, 1)]);
            await expect(page.locator('#count')).toHaveText('0/3');
            await expect(page.locator('#status')).toContainText('wrong size');
            await page.evaluate(() => { clearField(0, 1); });
            await mark(page, A);
            await expect(page.locator('#count')).toHaveText('1/3');
        });

        test('a land with a wrong field in it is not divided', async ({ page }) => {
            await page.evaluate(() => { markField({ r: 0, c: 0, w: 3, h: 1 }); markField({ r: 1, c: 0, w: 1, h: 2 }); markField({ r: 1, c: 1, w: 2, h: 1 }); });
            expect(await page.evaluate(() => [state, isDivided()])).toEqual(['playing', false]);
        });

        test('a field of the right size in the wrong place is not given away', async ({ page }) => {
            await page.evaluate(() => { stones = [{ r: 0, c: 0, n: 2 }, { r: 2, c: 2, n: 7 }]; refresh(); });
            const said = async (to) => {
                await drag(page, [0, 0], to);
                const text = await page.locator('#status').textContent();
                await page.evaluate(() => clearField(0, 0));
                return text;
            };
            expect(await said([0, 1])).toBe(await said([1, 0]));
        });
    });

    test.describe('finishing a land', () => {
        test('the last field finishes it, and pays 20 a square', async ({ page }) => {
            await start(page);
            await solve(page, 1);
            expect(await page.evaluate(() => state)).toBe('playing');
            await solve(page);
            expect(await page.evaluate(() => [state, score])).toEqual(['cleared', 980]);
            await expect(page.locator('#overlay-title')).toHaveText('The land of Reuben is divided');
            await expect(page.locator('#overlay-sub')).toContainText('Joshua 13:23');
        });

        test('a field of the right size over the fewest costs 20, a slip of the wrong size nothing', async ({ page }) => {
            const pay = (slip, times) => page.evaluate(([short, n]) => {
                startJourney(1, 7);
                const long = answer.find((a) => a.w > 2);
                const used = short ? { ...long, w: long.w - 1, c: long.c + (stones[answer.indexOf(long)].c > long.c ? 1 : 0) } : long;
                for (let i = 0; i < n; i++) if (!markField(used) || !undo()) throw new Error('not marked');
                for (const a of answer) markField(a);
                return score;
            }, [slip, times]);
            expect(await pay(false, 3)).toBe(920);
            expect(await pay(false, 500)).toBe(490);
            expect(await pay(true, 9)).toBe(980);
        });

        test('squares marked by a hint pay nothing', async ({ page }) => {
            await start(page);
            const given = await page.evaluate(() => areaOf(giveHint().field));
            await solve(page);
            expect(await page.evaluate(() => score)).toBe(980 - 20 * given);
            await start(page);
            await page.evaluate(() => { while (state === 'playing') giveHint(); });
            expect(await page.evaluate(() => [state, score])).toEqual(['cleared', 0]);
        });

        test('the button goes on to the next land with the score', async ({ page }) => {
            await start(page);
            await solve(page);
            await expect(page.locator('#btn-start')).toHaveText('On to Gad');
            await page.locator('#btn-start').click();
            await expect(page.locator('#level')).toHaveText('2/12');
            expect(await page.evaluate(() => [land, state, marked, score, fields.length])).toEqual([2, 'playing', 0, 980, 0]);
        });

        test('the last land ends the journey', async ({ page }) => {
            await start(page, 12);
            await solve(page);
            await expect(page.locator('#overlay-title')).toHaveText('The whole land is divided');
            await expect(page.locator('#name-form')).toBeVisible();
            expect(await page.evaluate(() => [state, underway])).toEqual(['over', false]);
        });

        test('the finished land is seen before the card can be pressed', async ({ page }) => {
            await start(page);
            await solve(page);
            const look = (what) => page.evaluate((p) => getComputedStyle(overlay)[p], what);
            expect([await look('opacity'), await look('pointerEvents')]).toEqual(['0', 'none']);
            await expect.poll(() => look('opacity')).toBe('1');
            expect(await look('pointerEvents')).toBe('auto');
        });
    });

    test.describe('undo, restart, new land and hint', () => {
        test.beforeEach(async ({ page }) => { await useSmall(page); });

        test('undo takes back one thing at a time', async ({ page }) => {
            await page.evaluate(([a, b]) => { markField(a); markField(b); clearField(0, 0); }, [A, B]);
            await page.locator('#btn-undo').click();
            expect(await marks(page)).toEqual([A, B]);
            await page.keyboard.press('Control+z');
            expect(await marks(page)).toEqual([A]);
            await page.keyboard.press('u');
            expect(await marks(page)).toEqual([]);
            expect(await page.evaluate(() => marked)).toBe(2);
            await expect(page.locator('#btn-undo')).toHaveAttribute('aria-disabled', 'true');
        });

        test('restart clears all but the fields set by hints, and can be undone', async ({ page }) => {
            const given = await page.evaluate(() => { const { field } = giveHint(); const { r, c, w, h } = field; return { r, c, w, h }; });
            const free = [A, B, C].find((f) => JSON.stringify(f) !== JSON.stringify(given));
            await mark(page, free);
            await page.locator('#btn-restart').click();
            expect(await marks(page)).toEqual([given]);
            await page.keyboard.press('u');
            expect(await marks(page)).toEqual([given, free]);
        });

        test('a field set by a hint stays', async ({ page }) => {
            const [r, c] = await page.evaluate(() => { const { field } = giveHint(); return [field.r, field.c]; });
            await page.mouse.click(...await at(page, r, c));
            expect(await marks(page)).toHaveLength(1);
            await expect(page.locator('#status')).toContainText('hint');
            expect(await page.evaluate(() => undo())).toBe(false);
        });

        test('a hint takes away wrong fields first, for 100', async ({ page }) => {
            await page.evaluate(() => { markField({ r: 0, c: 0, w: 2, h: 1 }); markField({ r: 1, c: 1, w: 2, h: 2 }); });
            await page.locator('#btn-hint').click();
            expect(await marks(page)).toEqual([C]);
            await expect(page.locator('#status')).toContainText('taken away');
            expect(await page.evaluate(() => corrections)).toBe(1);
        });

        test('a hint says why', async ({ page }) => {
            await page.keyboard.press('h');
            await expect(page.locator('#status')).toContainText(/only field of \d|nothing else can reach/);
        });

        test('a new land can be undone, with all that was marked', async ({ page }) => {
            await start(page);
            await solve(page, 3);
            const before = await page.evaluate(() => [stones, fields, marked]);
            await page.locator('#btn-new-land').click();
            const after = await page.evaluate(() => [stones, fields, marked]);
            expect(after[0]).not.toEqual(before[0]);
            expect(after.slice(1)).toEqual([[], 0]);
            await page.evaluate(() => markField(answer[0]));
            await page.keyboard.press('u');
            await page.keyboard.press('u');
            expect(await page.evaluate(() => [stones, fields, marked])).toEqual(before);
            await page.keyboard.press('u');
            expect(await marks(page)).toHaveLength(before[1].length - 1);
        });

        test('keys with Ctrl or Alt are left to the browser', async ({ page }) => {
            await mark(page, A);
            const kept = await page.evaluate(() => ['r', 'n', 'h'].flatMap((key) => ['ctrlKey', 'metaKey', 'altKey'].map((held) => {
                const e = new KeyboardEvent('keydown', { key, [held]: true, bubbles: true, cancelable: true });
                document.body.dispatchEvent(e);
                return e.defaultPrevented;
            })));
            expect(kept).toEqual(Array(9).fill(false));
            expect(await marks(page)).toEqual([A]);
        });
    });

    test.describe('mouse', () => {
        test.beforeEach(async ({ page }) => { await useSmall(page); });

        test('drag a field in any direction', async ({ page }) => {
            for (const [from, to] of [[[1, 1], [2, 2]], [[2, 2], [1, 1]], [[1, 2], [2, 1]], [[2, 1], [1, 2]]]) {
                await drag(page, from, to);
                expect(await marks(page)).toEqual([C]);
                await page.mouse.click(...await at(page, 2, 2));
                expect(await marks(page)).toEqual([]);
            }
        });

        test('a drag may end off the land', async ({ page }) => {
            const [x, y] = await at(page, 0, 0);
            await page.mouse.move(x, y);
            await page.mouse.down();
            await page.mouse.move(x + 4000, y, { steps: 3 });
            await page.mouse.move(1270, 2);
            await page.mouse.up();
            expect(await marks(page)).toEqual([A]);
        });

        test('click one corner, then the other', async ({ page }) => {
            await page.mouse.click(...await at(page, 1, 0));
            expect(await page.evaluate(() => corner)).toEqual({ r: 1, c: 0 });
            await page.mouse.move(...await at(page, 2, 0));
            await expect(page.locator('#status')).toHaveText('2 squares. The stone asks for 2.');
            await page.mouse.click(...await at(page, 2, 0));
            expect(await marks(page)).toEqual([B]);
            expect(await page.evaluate(() => corner)).toBeNull();
        });

        test('the same corner clicked again is let go, and costs nothing', async ({ page }) => {
            await page.mouse.click(...await at(page, 0, 0));
            await page.mouse.click(...await at(page, 0, 0));
            expect(await page.evaluate(() => [corner, fields.length, marked])).toEqual([null, 0, 0]);
        });

        test('right click clears a field', async ({ page }) => {
            await mark(page, C);
            await page.mouse.click(...await at(page, 1, 1), { button: 'right' });
            expect(await marks(page)).toEqual([]);
        });

        test('the count is told while dragging, and why a field is refused', async ({ page }) => {
            await page.mouse.move(...await at(page, 1, 1));
            await page.mouse.down();
            await page.mouse.move(...await at(page, 1, 2));
            await expect(page.locator('#status')).toHaveText('2 squares. The stone asks for 4.');
            await page.mouse.move(...await at(page, 2, 1));
            await expect(page.locator('#status')).toHaveText('2 squares, and no stone.');
            await page.mouse.up();
            await expect(page.locator('#status')).toHaveText('Every field needs a stone in it.');
        });

        test('a drag cut short leaves nothing behind', async ({ page }) => {
            await page.mouse.move(...await at(page, 1, 1));
            await page.mouse.down();
            await page.mouse.move(...await at(page, 2, 2));
            await page.evaluate(() => canvas.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, isPrimary: true })));
            await page.mouse.up();
            expect(await page.evaluate(() => [press, fields.length])).toEqual([null, 0]);
        });

        test('works at every size the land is drawn', async ({ page }) => {
            await start(page, 12);
            for (const [width, height] of [[1600, 1000], [420, 600], [900, 420]]) {
                await page.setViewportSize({ width, height });
                const field = await page.evaluate(() => answer.at(-1));
                await drag(page, ...corners(field));
                expect(await marks(page), `${width}×${height}`).toEqual([field]);
                await page.evaluate(() => restartLand());
            }
        });
    });

    test.describe('keyboard', () => {
        test.beforeEach(async ({ page }) => { await useSmall(page); });

        test('arrows move, Space sets each corner, Backspace clears', async ({ page }) => {
            for (const key of ['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'Space', 'ArrowDown', 'd', 'd']) await page.keyboard.press(key);
            await expect(page.locator('#live')).toContainText('4 squares');
            await page.keyboard.press('Space');
            expect(await marks(page)).toEqual([C]);
            await page.keyboard.press('Backspace');
            expect(await marks(page)).toEqual([]);
        });

        test('Escape lets go of a corner first, and then opens the menu', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.keyboard.press('Escape');
            expect(await page.evaluate(() => [corner, state])).toEqual([null, 'playing']);
            await page.keyboard.press('Escape');
            await expect(page.locator('#btn-start')).toHaveText('Continue');
            await page.keyboard.press('Enter');
            expect(await page.evaluate(() => state)).toBe('playing');
        });

        test('the square is read out, with its stone and its field', async ({ page }) => {
            await page.keyboard.press('ArrowDown');
            await expect(page.locator('#live')).toHaveText('Row 2, column 1: a stone of 2. Free.');
            await mark(page, F(0, 0, 2, 1));
            await page.keyboard.press('ArrowUp');
            await expect(page.locator('#live')).toHaveText('Row 1, column 1: a stone of 3. In a field of 2, the wrong size.');
        });

        test('Space on a tool button works that button', async ({ page }) => {
            await mark(page, A);
            await page.locator('#btn-undo').focus();
            await page.keyboard.press('Space');
            expect(await marks(page)).toEqual([]);
            expect(await page.evaluate(() => corner)).toBeNull();
        });

        test('held keys do not press a button or set corners again and again', async ({ page }) => {
            await page.locator('#btn-hint').focus();
            for (let i = 0; i < 4; i++) await page.keyboard.down('Enter');
            await page.keyboard.up('Enter');
            expect(await marks(page)).toHaveLength(1);
            await page.locator('#canvas').focus();
            for (let i = 0; i < 4; i++) await page.keyboard.down('Space');
            expect(await page.evaluate(() => corner)).not.toBeNull();
        });

        test('a whole land, and on to the next, without a mouse', async ({ page }) => {
            await start(page);
            const go = async (r, c) => {
                const [dr, dc] = await page.evaluate(([y, x]) => [y - cursor.r, x - cursor.c], [r, c]);
                for (let i = 0; i < Math.abs(dr); i++) await page.keyboard.press(dr > 0 ? 'ArrowDown' : 'ArrowUp');
                for (let i = 0; i < Math.abs(dc); i++) await page.keyboard.press(dc > 0 ? 'ArrowRight' : 'ArrowLeft');
            };
            for (const field of await page.evaluate(() => answer)) {
                for (const end of corners(field)) { await go(...end); await page.keyboard.press('Space'); }
            }
            await expect(page.locator('#btn-start')).toHaveText('On to Gad');
            await expect.poll(() => page.evaluate(() => getComputedStyle(overlay).pointerEvents)).toBe('auto');
            await page.keyboard.press('Enter');
            await expect(page.locator('#level')).toHaveText('2/12');
        });

        test('a key held from play does nothing to the card that opens', async ({ page }) => {
            await start(page, 12);
            await solve(page, 1);
            await page.evaluate(() => {
                const last = answer.find((a) => !fields.some((f) => isSame(a, f)));
                corner = { r: last.r, c: last.c };
                cursor = { r: last.r + last.h - 1, c: last.c + last.w - 1 };
            });
            for (let i = 0; i < 4; i++) await page.keyboard.down('Space');
            await expect(page.locator('#name-form')).toBeVisible();
            await expect(page.locator('#name-input')).toHaveValue('');
            await page.keyboard.up('Space');
            await page.keyboard.press('Enter');
            expect(await page.evaluate(() => loadScores())).toEqual([]);
        });
    });

    test('everything fits any window without scrolling', async ({ page }) => {
        await start(page, 12);
        for (const [width, height] of [[1920, 1080], [1280, 720], [1024, 768], [800, 600], [768, 1024], [360, 640], [320, 480], [640, 360]]) {
            await page.setViewportSize({ width, height });
            const where = `${width}×${height}`;
            const fit = await page.evaluate(() => {
                const doc = document.documentElement;
                const boxes = [canvas, ...document.querySelectorAll('.foot button, .hud strong')].map((el) => el.getBoundingClientRect());
                return {
                    side: Math.min(boxes[0].width, boxes[0].height),
                    scrolls: doc.scrollHeight > doc.clientHeight || doc.scrollWidth > doc.clientWidth,
                    inside: boxes.every((b) => b.top >= 0 && b.left >= 0 && b.bottom <= innerHeight && b.right <= innerWidth),
                };
            });
            expect(fit.scrolls, where).toBe(false);
            expect(fit.inside, where).toBe(true);
            expect(fit.side, where).toBeGreaterThan(Math.min(width, height) * 0.5);
        }
    });

    test('the land is as sharp as the screen', async ({ browser }) => {
        const page = await browser.newPage({ deviceScaleFactor: 2 });
        await open(page);
        await start(page);
        await expect.poll(() => page.evaluate(() => canvas.width / canvas.clientWidth)).toBeCloseTo(2, 1);
        await page.close();
    });
});
