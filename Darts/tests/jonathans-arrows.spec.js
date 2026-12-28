const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');
const { PLAYER } = require('./helpers');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

/** Opens the game, with anything given already in localStorage. */
async function open(page, saved = {}) {
    await page.addInitScript((entries) => {
        if (sessionStorage.getItem('seeded')) return;
        sessionStorage.setItem('seeded', '1');
        for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v);
    }, saved);
    await page.goto(GAME_URL);
    await page.evaluate(PLAYER);
}

const text = (page, id) => page.locator(`#${id}`);
const list = (...scores) => JSON.stringify(scores.map((score, i) => ({ name: `P${i + 1}`, score, field: 3 })));

test.describe('the target', () => {
    test.beforeEach(({ page }) => open(page));

    const cases = [
        ['the centre', 0, 0, 50], ['the outer bull', 0, -0.07, 25], ['the top', 0, -0.5, 20],
        ['the top treble', 0, -0.6, 60], ['the top double', 0, -0.98, 40],
        ["3 o'clock", 0.5, 0, 6], ["9 o'clock", -0.5, 0, 11], ["6 o'clock", 0, 0.5, 3], ['outside', 1.2, 0, 0],
    ];
    for (const [name, fx, fy, value] of cases) {
        test(`${name} is worth ${value}`, async ({ page }) => {
            expect(await page.evaluate(([x, y]) => scoreDart(CX + x * R, CY + y * R).value, [fx, fy])).toBe(value);
        });
    }

    test('the middle of every bed scores as that bed', async ({ page }) => {
        const wrong = await page.evaluate(() => EASE.filter((b) => {
            const c = bedCentre(b);
            const s = scoreDart(c.x, c.y);
            return s.label !== b.label || s.value !== b.value || s.mult !== b.mult;
        }));
        expect(wrong).toEqual([]);
    });

    test('a number covered by stone is worth nothing, in every ring', async ({ page }) => {
        const values = await page.evaluate(() => ['20', 'D20', 'T20', 'D1'].map((l) => {
            const c = bedCentre(bed(l));
            return scoreDart(c.x, c.y, [20]).value;
        }));
        expect(values).toEqual([0, 0, 0, 2]);
    });

    test('a target farther off is drawn smaller, and wind carries the arrow', async ({ page }) => {
        expect(await page.evaluate(() => landing(CX + 80, CY, 0.8, { x: 8, y: -16 }))).toEqual({ x: 360, y: 230 });
    });
});

test.describe('the fields', () => {
    test.beforeEach(({ page }) => open(page));

    test('there are twelve, each with a name, a verse and a quiver of whole turns', async ({ page }) => {
        const fields = await page.evaluate(() => FIELDS);
        expect(fields).toHaveLength(12);
        expect(new Set(fields.map((f) => f.name)).size).toBe(12);
        for (const f of fields) {
            expect(f.ref).toMatch(/\d+:\d+$/);
            expect(f.verse.length).toBeGreaterThan(10);
            expect(f.arrows % 3).toBe(0);
        }
    });

    test('no count in any field is a dead end', async ({ page }) => {
        const stuck = await page.evaluate(() => [...FIELDS, CLASSIC].flatMap((f) => {
            const advice = adviceFor(f.stones);
            return Array.from({ length: f.start - 1 }, (_, i) => i + 2).filter((n) => !advice[n]);
        }));
        expect(stuck).toEqual([]);
    });

    test('the advice finishes, on a double, in the arrows it promises', async ({ page }) => {
        const wrong = await page.evaluate(() => [...FIELDS, CLASSIC].filter((f) => {
            const advice = adviceFor(f.stones);
            let left = f.start;
            let last;
            for (let i = 0; i < advice[f.start].arrows; i++) {
                last = advice[left].bed;
                left -= last.value;
            }
            return left !== 0 || last.mult !== 2;
        }));
        expect(wrong).toEqual([]);
        expect(await page.evaluate(() => adviceFor([])[501].arrows)).toBe(9);
    });

    test('every quiver holds at least twice what a perfect archer needs', async ({ page }) => {
        const spare = await page.evaluate(() => FIELDS.map((f) => f.arrows / adviceFor(f.stones)[f.start].arrows));
        expect(Math.min(...spare)).toBeGreaterThanOrEqual(2);
    });

    test('wind never carries an arrow further than the field allows', async ({ page }) => {
        const over = await page.evaluate(() => FIELDS.flatMap((f) => Array.from({ length: 20 }, (_, t) => windFor(f, t))
            .filter((w) => Math.hypot(w.x, w.y) > f.wind + 1)));
        expect(over).toEqual([]);
    });
});

test.describe('home screen', () => {
    test('has the title, the text and the ways in', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle("Jonathan's Arrows");
        await expect(text(page, 'overlay-verse')).toContainText('1 Samuel 20:20');
        for (const id of ['btn-start', 'btn-fields', 'btn-scores', 'btn-classic']) await expect(text(page, id)).toBeVisible();
    });

    test('Space sets out on the first field', async ({ page }) => {
        await open(page);
        await page.keyboard.press('Space');
        await expect(text(page, 'overlay')).toBeHidden();
        await expect(text(page, 'field-name')).toContainText('The Pass of Michmash');
        await expect(text(page, 'remaining')).toHaveText('61');
        await expect(text(page, 'arrows')).toHaveText('12');
        await expect(text(page, 'quivers')).toHaveText('3');
        await expect(text(page, 'points')).toHaveText('0');
    });

    test('the page behind the title shows the first field', async ({ page }) => {
        await open(page);
        await expect(text(page, 'remaining')).toHaveText('61');
        await expect(text(page, 'arrows')).toHaveText('12');
    });

    test('Tab stays among the buttons of an open panel', async ({ page }) => {
        await open(page);
        const seen = [];
        for (let i = 0; i < 8; i++) {
            await page.keyboard.press('Tab');
            seen.push(await page.evaluate(() => Boolean(document.activeElement.closest('#play'))));
        }
        expect(seen).not.toContain(true);
        await page.evaluate(() => startRun(0));
        await text(page, 'btn-shoot').focus();
        await expect(text(page, 'btn-shoot')).toBeFocused();
    });

    test('fields open as they are reached', async ({ page }) => {
        await open(page, { 'darts-field': '4' });
        await text(page, 'btn-fields').click();
        const buttons = page.locator('#field-select button');
        await expect(buttons).toHaveCount(12);
        await expect(buttons.nth(3)).toBeEnabled();
        await expect(buttons.nth(4)).toBeDisabled();
        await buttons.nth(3).click();
        await expect(text(page, 'field-name')).toContainText('A Good Word');
    });

    for (const bad of ['0', '-3', '99', 'abc', '2.5']) {
        test(`a saved field of "${bad}" is not trusted`, async ({ page }) => {
            await open(page, { 'darts-field': bad });
            await text(page, 'btn-fields').click();
            await expect(page.locator('#field-select button:enabled')).toHaveCount(1);
        });
    }
});

test.describe('shooting', () => {
    test.beforeEach(async ({ page }) => {
        await open(page);
        await page.evaluate(() => startRun(0));
    });

    test('one press sets the line, the next shoots', async ({ page }) => {
        const seen = await page.evaluate(() => {
            const out = [phase];
            step(400);
            press();
            out.push(phase);
            step(400);
            press();
            return [...out, phase, arrowsShot];
        });
        expect(seen).toEqual(['x', 'y', 'x', 1]);
    });

    test('Space works, and holding it down does not shoot', async ({ page }) => {
        await page.waitForTimeout(400);
        await page.keyboard.down('Space');
        for (let i = 0; i < 12; i++) {
            await page.waitForTimeout(50);
            await page.keyboard.down('Space');
        }
        await page.keyboard.up('Space');
        expect(await page.evaluate(() => [phase, arrowsShot])).toEqual(['y', 0]);
    });

    test('a press on the target shoots by timing, not where it was pressed', async ({ page }) => {
        await page.waitForTimeout(400);
        await text(page, 'canvas').click({ position: { x: 5, y: 5 } });
        expect(await page.evaluate(() => [phase, arrowsShot])).toEqual(['y', 0]);
    });

    test('the Shoot button works by mouse and by keyboard', async ({ page }) => {
        await page.waitForTimeout(400);
        await text(page, 'btn-shoot').click();
        expect(await page.evaluate(() => [phase, arrowsShot])).toEqual(['y', 0]);
        await page.waitForTimeout(400);
        await text(page, 'btn-shoot').focus();
        await page.keyboard.press('Enter');
        expect(await page.evaluate(() => [phase, arrowsShot])).toEqual(['x', 1]);
    });

    test('a bounced second press is ignored while the line rests', async ({ page }) => {
        expect(await page.evaluate(() => { step(400); press(); press(); return [phase, arrowsShot]; })).toEqual(['y', 0]);
    });

    test('the line starts from the same place for each arrow', async ({ page }) => {
        const starts = await page.evaluate(() => {
            const a = aimX;
            aimAt('20');
            return [a, aimX];
        });
        expect(starts[1]).toBe(starts[0]);
    });

    test('the line covers the same ground at any frame rate', async ({ page }) => {
        const [slow, fast] = await page.evaluate(() => [50, 5].map((ms) => {
            startRun(0);
            for (let t = 0; t < 4000; t += ms) step(ms);
            return aimX;
        }));
        expect(Math.abs(slow - fast)).toBeLessThan(0.01);
    });

    test('a good eye hits what it aims at, through wind and distance', async ({ page }) => {
        const got = await page.evaluate(() => [0, 2, 4, 6, 8, 11].map((field) => {
            startRun(field);
            aimAt('D16');
            return turnMarks[0].label;
        }));
        expect(got).toEqual(Array(6).fill('D16'));
    });
});

test.describe('the count', () => {
    test.beforeEach(async ({ page }) => {
        await open(page);
        await page.evaluate(() => startRun(0));
    });

    test('an arrow comes off the count and out of the quiver', async ({ page }) => {
        await page.evaluate(() => hit('20'));
        await expect(text(page, 'remaining')).toHaveText('41');
        await expect(text(page, 'arrows')).toHaveText('11');
        await expect(text(page, 'message')).toContainText('20');
    });

    test('the third arrow stays in the target until the next is aimed', async ({ page }) => {
        const marks = await page.evaluate(() => {
            hit('1', '2', '3');
            const after = turnMarks.length;
            step(400);
            press();
            return [after, turnMarks.length];
        });
        expect(marks).toEqual([3, 0]);
    });

    for (const [name, count, label] of [['past nothing', 10, '20'], ['to one', 21, '20'], ['to nothing without a double', 20, '20']]) {
        test(`going ${name} is a bust, and says so`, async ({ page }) => {
            await page.evaluate(([n, l]) => { setCount(n); hit(l); }, [count, label]);
            await expect(text(page, 'remaining')).toHaveText(String(count));
            await expect(text(page, 'message')).toContainText(`back to ${count}`);
            expect(await page.evaluate(() => state)).toBe('running');
        });
    }

    test('a bust gives back the whole turn', async ({ page }) => {
        await page.evaluate(() => { hit('20', '20', 'T20'); });
        await expect(text(page, 'remaining')).toHaveText('61');
        await expect(text(page, 'arrows')).toHaveText('9');
    });

    test('the message says what to aim at', async ({ page }) => {
        await page.evaluate(() => { setCount(60); hit('20'); });
        await expect(text(page, 'message')).toContainText('double 20');
    });
});

test.describe('a run', () => {
    test.beforeEach(({ page }) => open(page));

    test('finishing a field scores it, saves progress and opens the next', async ({ page }) => {
        await page.evaluate(() => { startRun(0); playField(); });
        await expect(text(page, 'overlay-title')).toContainText('The Pass of Michmash');
        await expect(text(page, 'overlay-points')).toContainText('200'); // 100, and ten arrows left
        await expect(text(page, 'overlay-verse')).toContainText('1 Samuel 14:6');
        expect(await page.evaluate(() => localStorage.getItem('darts-field'))).toBe('2');
        await page.keyboard.press('Enter');
        await expect(text(page, 'field-name')).toContainText('Honey in the Wood');
        await expect(text(page, 'points')).toHaveText('200');
    });

    test('a bullseye finishes too', async ({ page }) => {
        await page.evaluate(() => { startRun(0); setCount(50); hit('Bull'); });
        await expect(text(page, 'overlay-title')).toContainText('The Pass of Michmash');
    });

    test('an empty quiver costs a quiver and starts the field again', async ({ page }) => {
        await page.evaluate(() => { startRun(1); hit('20'); emptyQuiver(); });
        await expect(text(page, 'overlay-title')).toContainText('empty');
        await text(page, 'btn-next').click();
        await expect(text(page, 'quivers')).toHaveText('2');
        await expect(text(page, 'remaining')).toHaveText('81');
        await expect(text(page, 'arrows')).toHaveText('12');
    });

    test('the last arrow of the quiver can still finish', async ({ page }) => {
        await page.evaluate(() => { startRun(0); for (let i = 0; i < 11; i++) hit('Miss'); setCount(40); hit('D20'); });
        await expect(text(page, 'overlay-points')).toContainText('100');
    });

    test('the third empty quiver ends the run and keeps its points', async ({ page }) => {
        await page.evaluate(() => { startRun(0); playField(); nextField(); emptyQuiver(); retryField(); emptyQuiver(); retryField(); emptyQuiver(); });
        await expect(text(page, 'overlay-points')).toContainText('200');
        await expect(text(page, 'name-form')).toBeVisible();
    });

    test('all twelve fields can be won by aiming, and the run comes to an end', async ({ page }) => {
        test.setTimeout(30_000);
        await page.evaluate(() => {
            startRun(0);
            for (let i = 0; i < FIELDS.length; i++) {
                playField(aimAt);
                if (i < FIELDS.length - 1) nextField();
            }
        });
        await expect(text(page, 'overlay-sub')).toContainText('All twelve');
        await expect(text(page, 'name-form')).toBeVisible();
        expect(await page.evaluate(() => run.quivers)).toBe(3);
        expect(await page.evaluate(() => localStorage.getItem('darts-field'))).toBe('12');
    });

    test('Escape pauses, and the run can go on or be ended', async ({ page }) => {
        await page.evaluate(() => { startRun(0); playField(); nextField(); });
        await page.keyboard.press('Escape');
        await expect(text(page, 'btn-resume')).toBeVisible();
        const before = await page.evaluate(() => aimX);
        await page.waitForTimeout(300);
        expect(await page.evaluate(() => aimX)).toBe(before);
        await page.keyboard.press('Escape');
        await expect(text(page, 'overlay')).toBeHidden();
        await text(page, 'btn-menu').click();
        await text(page, 'btn-end').click();
        await expect(text(page, 'overlay-points')).toContainText('200');
        await expect(text(page, 'name-form')).toBeVisible();
    });

    test('the line waits a moment after a pause', async ({ page }) => {
        const moved = await page.evaluate(() => {
            startRun(0);
            step(1000);
            const before = aimX;
            pause();
            resume();
            step(100);
            return aimX - before;
        });
        expect(moved).toBe(0);
    });

    test('a finished field cannot be left behind by a late menu press', async ({ page }) => {
        await page.evaluate(() => { startRun(0); playField(); });
        await page.keyboard.press('Escape');
        await expect(text(page, 'btn-next')).toBeVisible();
        await page.waitForTimeout(1200);
        await expect(text(page, 'btn-next')).toBeVisible();
        expect(await page.evaluate(() => run.points)).toBe(200);
    });
});

test.describe('Classic 501', () => {
    test('counts arrows, never runs out, and keeps the fewest', async ({ page }) => {
        await open(page);
        await text(page, 'btn-classic').click();
        await expect(text(page, 'remaining')).toHaveText('501');
        await page.evaluate(() => { for (let i = 0; i < 60; i++) hit('Miss'); });
        await expect(text(page, 'arrows')).toHaveText('60');
        await page.evaluate(() => playField());
        await expect(text(page, 'overlay-points')).toContainText('69 arrows');
        await expect(text(page, 'name-form')).toBeHidden();
        expect(await page.evaluate(() => localStorage.getItem('darts-best'))).toBe('69');
    });

    test('a best from the old game still counts, and a worse one leaves it', async ({ page }) => {
        await open(page, { 'darts-best': '30' });
        await expect(text(page, 'btn-classic')).toContainText('30');
        await page.evaluate(() => { startClassic(); for (let i = 0; i < 40; i++) hit('Miss'); playField(); });
        await expect(text(page, 'overlay')).toBeVisible();
        expect(await page.evaluate(() => localStorage.getItem('darts-best'))).toBe('30');
    });

    for (const bad of ['NaN', '3', '-1', '']) {
        test(`a saved best of "${bad}" is ignored`, async ({ page }) => {
            await open(page, { 'darts-best': bad });
            await expect(text(page, 'btn-classic')).toHaveText('Classic 501');
        });
    }
});

test.describe('high scores', () => {
    const endWith = (page, points) => page.evaluate((p) => { startRun(0); run.points = p; endRun(); }, points);

    test('a top-five score is signed, kept, and shown from the home screen', async ({ page }) => {
        await open(page);
        await endWith(page, 500);
        await text(page, 'name-input').fill('  Mary   Ann ');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tbody tr.mine')).toContainText('Mary Ann');
        await page.reload();
        await text(page, 'btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
        await expect(page.locator('#scores')).toContainText('500');
    });

    test('Space can be typed in a name', async ({ page }) => {
        await open(page);
        await endWith(page, 500);
        await text(page, 'name-input').fill('');
        await text(page, 'name-input').pressSequentially('A B');
        await expect(text(page, 'name-input')).toHaveValue('A B');
    });

    test('only five are kept, best first', async ({ page }) => {
        await open(page, { 'darts-scores': list(900, 700, 500, 300, 200) });
        await endWith(page, 600);
        await text(page, 'name-input').fill('New');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        await expect(page.locator('#scores tbody tr').nth(2)).toContainText('New');
        await expect(page.locator('#scores')).not.toContainText('200');
    });

    test('a score that does not make the list is not asked for a name', async ({ page }) => {
        await open(page, { 'darts-scores': list(900, 700, 500, 300, 200) });
        await endWith(page, 200);
        await expect(text(page, 'overlay-points')).toContainText('200');
        await expect(text(page, 'name-form')).toBeHidden();
    });

    test('nothing is not a high score', async ({ page }) => {
        await open(page);
        await endWith(page, 0);
        await expect(text(page, 'overlay')).toBeVisible();
        await expect(text(page, 'name-form')).toBeHidden();
    });

    test('leaving without signing still keeps the score', async ({ page }) => {
        await open(page);
        await endWith(page, 500);
        await text(page, 'btn-home').click();
        await text(page, 'btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
        await expect(page.locator('#scores')).toContainText('Archer');
    });

    test('a run that has just ended is kept even if the page closes at once', async ({ page }) => {
        await open(page, { 'darts-name': 'Ruth' });
        await page.evaluate(() => {
            startRun(0);
            run.points = 700;
            run.quivers = 1;
            emptyQuiver();
        });
        await page.reload();
        await text(page, 'btn-scores').click();
        await expect(page.locator('#scores')).toContainText('700');
        await expect(page.locator('#scores')).toContainText('Ruth');
    });

    test('coming back to a page already signed shows the list, not a dead form', async ({ page }) => {
        await open(page);
        await endWith(page, 500);
        await page.evaluate(() => {
            window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
            window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
        });
        await expect(text(page, 'name-form')).toBeHidden();
        await expect(page.locator('#scores')).toContainText('500');
    });

    test('a run is listed once, even if the page goes and comes back as it ends', async ({ page }) => {
        await open(page);
        await page.evaluate(() => {
            startRun(0);
            run.points = 700;
            run.quivers = 1;
            emptyQuiver();
            window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
        });
        await expect(text(page, 'overlay-points')).toContainText('700');
        await text(page, 'btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
    });

    test('the name can be typed at once', async ({ page }) => {
        await open(page);
        // Selecting text need not move the focus; browsers differ.
        await page.evaluate(() => { HTMLInputElement.prototype.select = () => {}; });
        await endWith(page, 500);
        await expect(text(page, 'name-input')).toBeFocused();
    });

    test('the last name is remembered', async ({ page }) => {
        await open(page);
        await endWith(page, 500);
        await text(page, 'name-input').fill('Ruth');
        await page.keyboard.press('Enter');
        await endWith(page, 600);
        await expect(text(page, 'name-input')).toHaveValue('Ruth');
    });

    test('a name is shown as text, not markup', async ({ page }) => {
        await open(page, { 'darts-scores': JSON.stringify([{ name: '<b>x</b>', score: 10, field: 1 }]) });
        await text(page, 'btn-scores').click();
        await expect(page.locator('#scores')).toContainText('<b>x</b>');
    });

    for (const bad of ['{', 'null', '{"a":1}', '[null,{"name":1,"score":5},{"name":"A","score":"9"}]']) {
        test(`a damaged list is survived: ${bad}`, async ({ page }) => {
            await open(page, { 'darts-scores': bad });
            await text(page, 'btn-scores').click();
            await expect(page.locator('#scores tbody tr')).toHaveCount(0);
            await expect(text(page, 'overlay-sub')).toContainText('No scores yet');
        });
    }

    test('the game plays with storage blocked', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await page.goto(GAME_URL);
        await page.evaluate(PLAYER);
        await endWith(page, 500);
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
        expect(errors).toEqual([]);
    });
});

test.describe('the screen', () => {
    for (const [width, height] of [[1280, 720], [1920, 1080], [800, 600], [1024, 1366], [844, 390], [360, 640], [320, 568]]) {
        test(`everything fits at ${width} x ${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page);
            for (const field of [0, 8]) {
                await page.evaluate((f) => startRun(f), field);
                const out = await page.evaluate(() => [...document.querySelectorAll('#play *')]
                    .filter((e) => e.offsetWidth)
                    .filter((e) => {
                        const r = e.getBoundingClientRect();
                        return r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5;
                    }).map((e) => e.id || e.className || e.tagName));
                expect(out).toEqual([]);
            }
            const box = await text(page, 'canvas').boundingBox();
            expect(Math.abs(box.width - box.height)).toBeLessThan(1);
            expect(box.width).toBeGreaterThan(Math.min(width, height) * 0.5);
        });
    }

    test('still fits after one large change of window size', async ({ page }) => {
        await page.setViewportSize({ width: 1920, height: 1080 });
        await open(page);
        await page.evaluate(() => startRun(8));
        await page.setViewportSize({ width: 600, height: 500 });
        await expect.poll(() => page.evaluate(() => {
            const r = document.getElementById('play').getBoundingClientRect();
            return [r.top >= 0, r.bottom <= innerHeight];
        })).toEqual([true, true]);
    });

    test('the target is drawn at the full sharpness of the screen', async ({ browser }) => {
        const context = await browser.newContext({ deviceScaleFactor: 2 });
        const page = await context.newPage();
        await open(page);
        expect(await page.evaluate(() => canvas.width / canvas.clientWidth)).toBeCloseTo(2, 1);
        await context.close();
    });
});
