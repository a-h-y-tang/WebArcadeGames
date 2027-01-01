// The page on a computer.
const { test, expect } = require('@playwright/test');
const { KEYS, open, lastPutt, tapIn, spot, five } = require('./helpers');

const read = (page, what) => page.evaluate(what);

test.afterEach(async ({ page }) => { expect(page.gameErrors || []).toEqual([]); });

test.describe('menu', () => {
    test('opens on it, with nothing in hand', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('Mini Golf');
        await expect(page.locator('#overlay-title')).toHaveText('Mini Golf');
        await expect(page.locator('#overlay-verse')).toContainText('Psalm 23:2');
        await expect(page.locator('#btn-continue')).toBeHidden();
        await expect(page.locator('#best')).toHaveText('–');
    });

    test('any hole can be practised, and it does not count', async ({ page }) => {
        await open(page);
        await page.locator('#btn-back').click();
        await expect(page.locator('#pick-name')).toContainText('12.');
        await page.locator('#btn-forward').click();
        await page.locator('#btn-forward').click();
        await expect(page.locator('#pick-name')).toContainText('2.');
        await page.locator('#btn-practise').click();
        await expect(page.locator('#hole')).toHaveText('2/12');
        await tapIn(page);
        await expect(page.locator('#overlay-title')).toHaveText('Hole in one!');
        await expect(page.locator('#name-form')).toBeHidden();
        await page.locator('#btn-continue').click();
        await expect(page.locator('#hole')).toHaveText('3/12');
        await expect(page.locator('#strokes')).toHaveText('0');
        await page.keyboard.press('Escape');
        await expect(page.locator('#btn-continue')).toBeHidden();
        expect(await page.evaluate((k) => localStorage.getItem(k), KEYS.round)).toBeNull();
    });

    test('a round in hand can be gone back to after a practice', async ({ page }) => {
        await open(page);
        await page.locator('#btn-start').click();
        await tapIn(page);
        await page.locator('#btn-continue').click();
        await page.keyboard.press('Escape');
        await page.locator('#btn-practise').click();
        await page.keyboard.press('Escape');
        await page.locator('#btn-continue').click();
        await expect(page.locator('#hole')).toHaveText('2/12');
        await expect(page.locator('#total')).toHaveText('1');
    });

    test('high scores are reached from it, and say so when there are none', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#btn-start')).toBeVisible();
    });

    test('high scores show name, strokes and how they stand to par', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        const par = await read(page, 'COURSE_PAR');
        await page.locator('#btn-scores').click();
        const rows = page.locator('#scores tbody tr');
        await expect(rows).toHaveCount(5);
        const over = 38 - par;
        const text = over === 0 ? 'level' : over > 0 ? `\\+${over}` : `−${-over}`;
        await expect(rows.last()).toHaveText(new RegExp(`5\\s*Player 5\\s*38\\s*${text}`));
    });

    test('a new round over one in hand has to be asked for twice', async ({ page }) => {
        await open(page);
        await page.locator('#btn-start').click();
        await page.keyboard.press('p');
        await page.locator('#btn-start').click(); // nothing played yet, so nothing to lose
        await expect(page.locator('#overlay')).toBeHidden();
        await page.keyboard.press(' ');
        await page.keyboard.press('p');
        await page.locator('#btn-start').click();
        await expect(page.locator('#overlay-sub')).toContainText('again');
        await expect(page.locator('#card-live')).toContainText('again');
        await page.locator('#btn-start').click();
        await expect(page.locator('#overlay')).toBeHidden();
    });
});

test.describe('playing', () => {
    test('pulling back and letting go putts the other way, at any size of window', async ({ page }) => {
        await open(page);
        for (const [width, height] of [[1280, 720], [420, 700], [800, 400]]) {
            await page.setViewportSize({ width, height });
            await page.evaluate(() => startPractice(0));
            const a = await spot(page, 250, 430);
            const b = await spot(page, 250, 490); // half of a full pull
            await page.mouse.move(a.x, a.y);
            await page.mouse.down();
            await page.mouse.move(b.x, b.y, { steps: 4 });
            const aim = await read(page, '({ ...aim })');
            expect(aim.angle).toBeCloseTo(-Math.PI / 2, 1);
            expect(aim.power).toBeCloseTo(0.46, 1);
            await page.mouse.up();
            expect(await read(page, 'game.phase')).toBe('rolling');
        }
    });

    test('the pull may start anywhere and go past the edge', async ({ page }) => {
        await open(page);
        await page.locator('#btn-start').click();
        const a = await spot(page, 100, 480);
        await page.mouse.move(a.x, a.y);
        await page.mouse.down();
        await page.mouse.move(a.x, a.y + 200, { steps: 4 });
        await page.mouse.up();
        expect(await read(page, 'game.strokes')).toBe(1);
        expect(await read(page, 'Math.hypot(game.ball.vx, game.ball.vy)')).toBeCloseTo(0.8, 2);
    });

    test('a click alone, or a pull taken back, costs no stroke', async ({ page }) => {
        await open(page);
        await page.locator('#btn-start').click();
        const before = await read(page, '({ ...aim })');
        const a = await spot(page, 300, 300);
        await page.mouse.click(a.x, a.y);
        await page.mouse.down();
        await page.mouse.move(a.x + 60, a.y + 60);
        await page.mouse.move(a.x + 2, a.y);
        await page.mouse.up();
        expect(await read(page, 'game.strokes')).toBe(0);
        expect(await read(page, '({ ...aim })')).toEqual(before);
    });

    test('Esc during a pull drops it', async ({ page }) => {
        await open(page);
        await page.locator('#btn-start').click();
        const a = await spot(page, 300, 300);
        await page.mouse.move(a.x, a.y);
        await page.mouse.down();
        await page.mouse.move(a.x + 60, a.y + 60);
        await page.keyboard.press('Escape');
        await page.mouse.up();
        expect(await read(page, 'game.strokes')).toBe(0);
    });

    test('the arrows and WASD aim: a tap turns a little, holding turns on', async ({ page }) => {
        await open(page);
        await page.locator('#btn-start').click();
        const angle = () => read(page, 'aim.angle');
        const a = await angle();
        await page.keyboard.press('ArrowRight');
        const step = await angle() - a;
        expect(step).toBeGreaterThan(0);
        expect(step * 350).toBeLessThan(11); // one tap moves the far end less than half a cup
        await page.keyboard.press('a');
        expect(await angle()).toBeCloseTo(a, 6);
        await page.keyboard.down('ArrowRight');
        await page.clock.runFor(1500);
        await page.keyboard.up('ArrowRight');
        const held = await angle();
        expect(held - a).toBeGreaterThan(0.5);
        await page.clock.runFor(1000);
        expect(await angle()).toBe(held);
        const power = await read(page, 'aim.power');
        await page.keyboard.press('w');
        expect(await read(page, 'aim.power')).toBeGreaterThan(power);
        await page.keyboard.press('ArrowDown');
        expect(await read(page, 'aim.power')).toBeCloseTo(power, 6);
    });

    test('the buttons do the same, and the power shows', async ({ page }) => {
        await open(page);
        await page.locator('#btn-start').click();
        const before = await read(page, '({ ...aim })');
        await page.locator('#btn-left').click();
        await page.locator('#btn-more').click();
        const after = await read(page, '({ ...aim })');
        expect(after.angle).toBeLessThan(before.angle);
        expect(after.power).toBeGreaterThan(before.power);
        await page.clock.runFor(50);
        await expect(page.locator('#message')).toContainText(/power \d+%/i);
        await page.locator('#btn-putt').click();
        expect(await read(page, 'game.phase')).toBe('rolling');
        await page.clock.runFor(50);
        await expect(page.locator('#btn-putt')).toHaveAttribute('aria-disabled', 'true');
    });

    test('Enter on a button aims too, even after a finger slid off it', async ({ page }) => {
        await open(page);
        await page.locator('#btn-start').click();
        await page.locator('#btn-right').hover();
        await page.mouse.down();
        await page.mouse.move(5, 5);
        await page.mouse.up();
        const a = await read(page, 'aim.angle');
        await page.clock.runFor(1000);
        expect(await read(page, 'aim.angle')).toBe(a); // sliding off let go of it
        await page.locator('#btn-right').focus();
        await page.keyboard.press('Enter');
        expect(await read(page, 'aim.angle')).toBeGreaterThan(a);
        expect(await read(page, 'game.strokes')).toBe(0);
    });

    test('Space putts once, however long it is held', async ({ page }) => {
        await open(page);
        await page.locator('#btn-start').click();
        await page.keyboard.down(' ');
        await page.clock.runFor(6000);
        await page.keyboard.down(' ');
        await page.keyboard.up(' ');
        expect(await read(page, 'game.strokes')).toBe(1);
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        await open(page);
        await page.locator('#btn-start').click();
        const a = await read(page, 'aim.angle');
        await page.keyboard.press('Control+d');
        expect(await read(page, 'aim.angle')).toBe(a);
    });

    test('a ball in the water says what it cost', async ({ page }) => {
        await open(page);
        await page.evaluate(() => startPractice(6));
        await page.evaluate(() => {
            const w = HOLES[6].water[0];
            placeBall(w.x + w.w / 2, w.y - 12);
            putt(Math.PI / 2, 0.3);
        });
        await page.clock.runFor(1500);
        await expect(page.locator('#strokes')).toHaveText('2');
        await expect(page.locator('#message')).toContainText(/water/i);
        await expect(page.locator('#live')).toContainText(/water/i);
    });

    test('a sunk ball shows the verse and how it went, and goes on to the next hole', async ({ page }) => {
        await open(page);
        await page.locator('#btn-start').click();
        await tapIn(page);
        await expect(page.locator('#overlay-title')).toHaveText('Hole in one!');
        await expect(page.locator('#overlay-verse')).toContainText('Psalm 23:2');
        await expect(page.locator('#card-table')).toBeVisible();
        await expect(page.locator('#overlay-sub')).toHaveText('1 stroke so far, 1 under par.');
        await page.keyboard.press('Enter');
        await expect(page.locator('#hole')).toHaveText('2/12');
        await expect(page.locator('#strokes')).toHaveText('0');
        await expect(page.locator('#total')).toHaveText('1');
    });

    test('a Space meant for the ball does not dismiss the card', async ({ page }) => {
        await open(page);
        await page.locator('#btn-start').click();
        await page.evaluate(() => {
            const { cup } = HOLES[0];
            placeBall(cup.x + 15, cup.y);
            putt(Math.PI, 0.2);
        });
        for (let i = 0; i < 60 && await page.locator('#overlay').isHidden(); i++) await page.clock.runFor(50);
        await page.keyboard.press(' ');
        await expect(page.locator('#overlay')).toBeVisible();
        await page.clock.runFor(1000);
        await page.keyboard.press(' ');
        await expect(page.locator('#overlay')).toBeHidden();
    });

    test('the menu stops the ball and lets it roll on', async ({ page }) => {
        await open(page);
        await page.locator('#btn-start').click();
        await page.keyboard.press(' ');
        await page.clock.runFor(100);
        await page.keyboard.press('p');
        const y = await read(page, 'game.ball.y');
        await page.clock.runFor(3000);
        expect(await read(page, 'game.ball.y')).toBe(y);
        await page.keyboard.press('p');
        await expect(page.locator('#overlay')).toBeHidden();
        await page.clock.runFor(3000);
        expect(await read(page, 'game.ball.y')).toBeLessThan(y);
    });

    test('a round goes on after the page is closed', async ({ page }) => {
        await open(page);
        await page.locator('#btn-start').click();
        await tapIn(page);
        await page.reload();
        await page.locator('#btn-continue').click(); // to the card of the hole just done
        await expect(page.locator('#overlay-title')).toHaveText('Hole in one!');
        await page.clock.runFor(1000);
        await page.locator('#btn-continue').click();
        await expect(page.locator('#hole')).toHaveText('2/12');
        await expect(page.locator('#total')).toHaveText('1');
    });

    test('Putt during a pull uses the pull up', async ({ page }) => {
        await open(page);
        await page.locator('#btn-start').click();
        const a = await spot(page, 300, 300);
        await page.mouse.move(a.x, a.y);
        await page.mouse.down();
        await page.mouse.move(a.x + 60, a.y + 60);
        await page.evaluate(() => document.querySelector('#btn-putt').click());
        await page.clock.runFor(3000);
        await page.mouse.up();
        expect(await read(page, 'game.strokes')).toBe(1);
    });

    test('a second finger that is cancelled leaves the pull alone', async ({ page }) => {
        await open(page);
        await page.locator('#btn-start').click();
        const a = await spot(page, 300, 300);
        await page.mouse.move(a.x, a.y);
        await page.mouse.down();
        await page.mouse.move(a.x + 60, a.y + 60);
        await page.evaluate(() => document.querySelector('#canvas').dispatchEvent(new PointerEvent('pointercancel', { pointerId: 99 })));
        await page.mouse.up();
        expect(await read(page, 'game.strokes')).toBe(1);
    });

    test('a key held since before the ball stopped aims as soon as it has', async ({ page }) => {
        await open(page);
        await page.locator('#btn-start').click();
        await page.keyboard.press(' ');
        await page.keyboard.down('ArrowLeft');
        await page.clock.runFor(3000);
        const a = await read(page, 'aim.angle');
        await page.keyboard.down('ArrowLeft'); // the keyboard repeating it
        expect(await read(page, 'aim.angle')).toBeLessThan(a);
    });
});

test.describe('the end of a round', () => {
    test('a stray click does not take the name box away', async ({ page }) => {
        await open(page);
        await lastPutt(page);
        await page.evaluate(() => putt(Math.PI, 0.2));
        for (let i = 0; i < 60 && await page.locator('#overlay').isHidden(); i++) await page.clock.runFor(50);
        const title = await page.locator('#overlay-title').boundingBox();
        const stray = () => page.mouse.click(title.x + 5, title.y + 5);
        await stray(); // while the card still takes no answer
        await page.clock.runFor(1000);
        await stray();
        await page.keyboard.type('Peter');
        await expect(page.locator('#name-input')).toHaveValue('Peter');
        await page.evaluate(() => document.activeElement.blur());
        await page.keyboard.press('p');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toContainText('Peter');
        await expect(page.locator('#card-live')).toContainText('36 strokes');
    });

    test('a round finished in one tab is not scored again in another', async ({ page }) => {
        await open(page);
        await lastPutt(page);
        await tapIn(page);
        await page.evaluate(([key, scores]) => { // what the other tab does
            localStorage.removeItem(key);
            localStorage.setItem(scores, JSON.stringify([{ name: 'Ruth', strokes: 36 }]));
        }, [KEYS.round, KEYS.scores]);
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
    });

    test('a top five round is saved with a name, which is remembered', async ({ page }) => {
        await open(page, { [KEYS.scores]: five.slice(0, 4) });
        await lastPutt(page); // 33 on the first eleven, and 3 on the last
        await tapIn(page);
        await expect(page.locator('#overlay-score')).toHaveText('36 strokes, 4 under par');
        await page.locator('#name-input').fill('Miriam');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toHaveText(/5\s*Miriam\s*36/); // after the older 36
        await expect(page.locator('#name-form')).toBeHidden();
        await page.reload();
        await expect(page.locator('#btn-continue')).toBeHidden();
        await expect(page.locator('#best')).toHaveText('30');
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores')).toContainText('Miriam');
        await page.locator('#btn-home').click();
        await lastPutt(page, Array(11).fill(2));
        await tapIn(page);
        await expect(page.locator('#name-input')).toHaveValue('Miriam');
    });

    test('a round that is not in the top five asks for no name', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await lastPutt(page, Array(11).fill(5));
        await tapIn(page);
        await expect(page.locator('#overlay-score')).toContainText('58 strokes');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
    });

    test('a finished round waits for its name if the page is closed', async ({ page }) => {
        await open(page);
        await lastPutt(page);
        await tapIn(page);
        await page.reload();
        await expect(page.locator('#name-form')).toBeVisible();
        await page.locator('#name-input').fill('Silas');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toContainText('Silas');
    });

    test('leaving without a name still keeps the score, once', async ({ page }) => {
        await open(page);
        await lastPutt(page);
        await tapIn(page);
        await page.keyboard.press('Escape');
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
        await expect(page.locator('#scores')).toContainText('Friend');
    });

    test('a name cannot put markup in the page', async ({ page }) => {
        await open(page);
        await lastPutt(page);
        await tapIn(page);
        await page.locator('#name-input').fill('<b>x</b>');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toContainText('<b>x</b>');
        await expect(page.locator('#scores b')).toHaveCount(0);
    });
});

test.describe('layout', () => {
    for (const [width, height] of [[280, 653], [320, 568], [390, 664], [568, 320], [844, 390], [768, 1024], [1280, 720], [1920, 1080]]) {
        test(`everything fits ${width} by ${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page);
            const inside = async (selector) => {
                for (const el of await page.locator(selector).all()) {
                    if (!await el.isVisible()) continue;
                    const b = await el.boundingBox();
                    expect(b.x, selector).toBeGreaterThanOrEqual(0);
                    expect(b.y, selector).toBeGreaterThanOrEqual(0);
                    expect(b.x + b.width, selector).toBeLessThanOrEqual(width + 0.5);
                    expect(b.y + b.height, selector).toBeLessThanOrEqual(height + 0.5);
                }
            };
            await page.locator('#btn-start').click();
            await page.evaluate(() => { game.strokes = 12; game.hole = 9; render(); });
            await inside('#canvas, .stat, #game button, #message, #place-name');
            const overlaps = await page.evaluate(() => {
                const boxes = [...document.querySelectorAll('#canvas, .stat, #game button, #message')]
                    .filter((el) => el.offsetWidth).map((el) => [el.id || el.textContent, el.getBoundingClientRect()]);
                return boxes.flatMap(([a, p], i) => boxes.slice(i + 1).filter(([, q]) =>
                    p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1).map(([b]) => `${a} × ${b}`));
            });
            expect(overlaps).toEqual([]);
            await lastPutt(page);
            await tapIn(page);
            expect(await page.evaluate(() => {
                const o = document.querySelector('#overlay');
                return o.scrollWidth <= o.clientWidth;
            })).toBe(true);
        });
    }
});
