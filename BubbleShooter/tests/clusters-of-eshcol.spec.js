const { test, expect } = require('@playwright/test');
const { SETTLE, open, startBare, finish } = require('./helpers');

const stateOf = (page) => page.evaluate(() => state);
const [A, B, C] = ['pomegranate', 'olive', 'honey'];

/** Hangs fruit: [[row, column, kind], ...]. */
const hang = (page, cells) => page.evaluate((list) => {
    for (const [r, c, kind] of list) grid[r][c] = kind;
}, cells);
const land = (page, r, c, kind) => page.evaluate(([a, b, k]) => landBubble(a, b, k), [r, c, kind]);
const left = (page) => page.evaluate(() => grid.flat().filter((f) => f !== null));

test.describe('Clusters of Eshcol', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test.describe('the title screen', () => {
        test('names the game and gives a verse', async ({ page }) => {
            await expect(page).toHaveTitle('Clusters of Eshcol');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toHaveText('Clusters of Eshcol');
            await expect(page.locator('#overlay-sub')).toContainText('Numbers 13:20');
            expect(await stateOf(page)).toBe('idle');
        });

        test('starts with nothing scored', async ({ page }) => {
            await expect(page.locator('#score')).toHaveText('0');
            await expect(page.locator('#best')).toHaveText('0');
            await expect(page.locator('#level')).toHaveText('1/12');
        });

        test('Space and the button both start the game', async ({ page }) => {
            await page.keyboard.press('Space');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
            expect(await stateOf(page)).toBe('ready');
            await page.reload();
            await page.locator('#btn-start').click();
            expect(await stateOf(page)).toBe('ready');
        });

        test('there is no place to choose until a second one is reached', async ({ page }) => {
            await expect(page.locator('#picker')).toBeHidden();
        });
    });

    test.describe('the lattice', () => {
        test('the board is as wide as a full row', async ({ page }) => {
            expect(await page.evaluate(() => W === COLS * 2 * R)).toBe(true);
        });

        test('pixelToGrid undoes gridToPixel, however far the branch has sagged', async ({ page }) => {
            const wrong = await page.evaluate(() => {
                const bad = [];
                for (sag of [0, 1, 4]) {
                    for (let r = 0; r < ROWS; r++) {
                        for (let c = 0; c < colsInRow(r); c++) {
                            const p = gridToPixel(r, c);
                            const g = pixelToGrid(p.x, p.y);
                            if (g.r !== r || g.c !== c) bad.push([sag, r, c]);
                        }
                    }
                }
                return bad;
            });
            expect(wrong).toEqual([]);
        });

        test('neighbours touch, and each is the other\'s neighbour', async ({ page }) => {
            const res = await page.evaluate(() => {
                let far = 0;
                let oneWay = 0;
                for (let r = 0; r < ROWS; r++) {
                    for (let c = 0; c < colsInRow(r); c++) {
                        const p = gridToPixel(r, c);
                        for (const [a, b] of neighbors(r, c)) {
                            const q = gridToPixel(a, b);
                            if (Math.abs(Math.hypot(p.x - q.x, p.y - q.y) - D) > 0.01) far++;
                            if (!neighbors(a, b).some(([x, y]) => x === r && y === c)) oneWay++;
                        }
                    }
                }
                return { far, oneWay, middle: neighbors(2, 3).length, corner: neighbors(0, 0).length };
            });
            expect(res).toEqual({ far: 0, oneWay: 0, middle: 6, corner: 2 });
        });
    });

    test.describe('aiming', () => {
        test.beforeEach(async ({ page }) => { await startBare(page); });
        const angle = (page) => page.evaluate(() => shooter.angle);

        test('starts straight up, and the arrows turn it', async ({ page }) => {
            expect(await angle(page)).toBeCloseTo(-Math.PI / 2, 5);
            await page.keyboard.press('ArrowLeft');
            const l = await angle(page);
            expect(l).toBeLessThan(-Math.PI / 2);
            await page.keyboard.press('ArrowRight');
            await page.keyboard.press('ArrowRight');
            expect(await angle(page)).toBeGreaterThan(l);
        });

        test('a tap of an arrow is a fine turn; holding it sweeps', async ({ page }) => {
            await page.keyboard.down('ArrowRight');
            const nudged = await angle(page);
            expect(nudged + Math.PI / 2).toBeLessThan(0.03);
            await page.evaluate(() => { for (let i = 0; i < 60; i++) step(1 / 60); });
            const swept = await angle(page);
            expect(swept - nudged).toBeGreaterThan(0.6);
            await page.keyboard.up('ArrowRight');
            await page.evaluate(() => { for (let i = 0; i < 60; i++) step(1 / 60); });
            expect(await angle(page)).toBe(swept);
        });

        test('never points down', async ({ page }) => {
            const [lo, hi] = await page.evaluate(() => {
                aim(-9); const a = shooter.angle; aim(9);
                return [a - MIN_ANGLE, shooter.angle - MAX_ANGLE];
            });
            expect([lo, hi]).toEqual([0, 0]);
        });

        test('points at the mouse even when the board is drawn smaller', async ({ page }) => {
            await page.setViewportSize({ width: 700, height: 420 });
            await page.waitForTimeout(150);
            const box = await page.locator('#canvas').boundingBox();
            expect(box.width).toBeLessThan(330);
            await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.3);
            const want = await page.evaluate(() => Math.atan2(H * 0.3 - SHOOTER_Y, W * 0.2 - SHOOTER_X));
            expect(await angle(page)).toBeCloseTo(want, 1);
        });

        test('the guide ends where the fruit lands', async ({ page }) => {
            const bad = await page.evaluate(() => {
                const wrong = [];
                for (let a = MIN_ANGLE; a <= MAX_ANGLE; a += 0.07) {
                    startGame(3);
                    aim(a);
                    const { cell } = traceShot(shooter.angle);
                    let got = null;
                    const real = landBubble;
                    landBubble = (r, c) => { got = { r, c }; state = 'ready'; };
                    fire();
                    for (let i = 0; i < 2000 && !got; i++) stepMovingBubble();
                    landBubble = real;
                    if (JSON.stringify(got) !== JSON.stringify(cell)) wrong.push([a, got, cell]);
                }
                return wrong;
            });
            expect(bad).toEqual([]);
        });
    });

    test.describe('tossing', () => {
        test.beforeEach(async ({ page }) => { await startBare(page); });

        test('Space tosses one fruit and brings up the next', async ({ page }) => {
            const next = await page.evaluate(() => shooter.nextColor);
            await page.keyboard.press('Space');
            const res = await page.evaluate(() => ({ state, flying: !!movingBubble, held: shooter.color }));
            expect(res).toEqual({ state: 'firing', flying: true, held: next });
        });

        test('a click tosses toward the click', async ({ page }) => {
            const box = await page.locator('#canvas').boundingBox();
            await page.mouse.click(box.x + box.width * 0.2, box.y + box.height * 0.3);
            expect(await page.evaluate(() => [state, movingBubble.vx < 0])).toEqual(['firing', true]);
        });

        test('it sticks to the branch and play goes on', async ({ page }) => {
            await hang(page, [[0, 0, A]]);
            await page.evaluate(() => { fire(); for (let i = 0; i < 500 && state === 'firing'; i++) stepMovingBubble(); });
            expect(await page.evaluate(() => [state, movingBubble, tosses])).toEqual(['ready', null, 1]);
            expect(await left(page)).toHaveLength(2);
        });

        test('it flies at the same speed on a 60 and a 120 hertz screen', async ({ page }) => {
            const [a, b] = await page.evaluate(() => [60, 120].map((hz) => {
                startGame(1);
                for (const row of grid) row.fill(null);
                fire();
                for (let i = 0; i < hz / 5; i++) step(1 / hz);
                return movingBubble.y;
            }));
            expect(Math.abs(a - b)).toBeLessThanOrEqual(8);
        });

        test('it never lands on another fruit or hangs from nothing', async ({ page }) => {
            const bad = await page.evaluate(() => {
                let s = 7;
                const roll = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
                random = roll;
                const wrong = [];
                for (let n = 1; n <= PLACES.length; n++) {
                    startGame(n);
                    for (let i = 0; i < 60 && state === 'ready'; i++) {
                        const { cell } = traceShot(MIN_ANGLE + roll() * (MAX_ANGLE - MIN_ANGLE));
                        const held = cell.r === 0 || neighbors(cell.r, cell.c).some(([r, c]) => grid[r][c] !== null);
                        if (grid[cell.r][cell.c] !== null || !held) wrong.push([n, i, cell]);
                        landBubble(cell.r, cell.c, shooter.color);
                    }
                }
                return wrong;
            });
            expect(bad).toEqual([]);
        });

        test('only fruit that is on the vine comes to hand', async ({ page }) => {
            // The next fruit was picked before the last of its kind came down.
            await hang(page, [[0, 0, A], [0, 1, A], [0, 5, B]]);
            await page.evaluate(([a, c]) => { shooter.color = a; shooter.nextColor = c; }, [A, C]);
            await land(page, 1, 0, A);
            expect(await page.evaluate(() => [shooter.color, shooter.nextColor])).toEqual([B, B]);
        });

        test('Down swaps the fruit in hand for the next, and so does tapping the basket', async ({ page }) => {
            await page.evaluate(([a, b]) => { shooter.color = a; shooter.nextColor = b; }, [A, B]);
            await page.keyboard.press('ArrowDown');
            const held = () => page.evaluate(() => [shooter.color, shooter.nextColor, state]);
            expect(await held()).toEqual([B, A, 'ready']);
            const box = await page.locator('#canvas').boundingBox();
            await page.mouse.click(box.x + box.width / 2, box.y + (box.height * 490) / 520);
            expect(await held()).toEqual([A, B, 'ready']);
        });

        test('a click on the ground beside the basket does nothing', async ({ page }) => {
            await page.evaluate(([a, b]) => { shooter.color = a; shooter.nextColor = b; }, [A, B]);
            const box = await page.locator('#canvas').boundingBox();
            for (const x of [0.1, 0.92]) {
                await page.mouse.click(box.x + box.width * x, box.y + (box.height * 490) / 520);
                expect(await page.evaluate(() => [shooter.color, shooter.nextColor, state])).toEqual([A, B, 'ready']);
            }
        });

        test('holding Space does not empty the basket', async ({ page }) => {
            await page.keyboard.down('Space');
            await page.evaluate(() => { for (let i = 0; i < 500 && state === 'firing'; i++) stepMovingBubble(); });
            await page.keyboard.down('Space'); // a repeat
            expect(await page.evaluate(() => [tosses, state])).toEqual([1, 'ready']);
        });
    });

    test.describe('picking', () => {
        test.beforeEach(async ({ page }) => { await startBare(page); });

        test('three alike come down, for ten points each', async ({ page }) => {
            await hang(page, [[0, 0, A], [0, 1, A], [0, 9, B]]);
            expect(await land(page, 1, 0, A)).toEqual({ popped: 3, dropped: 0 });
            expect(await left(page)).toEqual([B]);
            await expect(page.locator('#score')).toHaveText('30');
        });

        test('two alike stay', async ({ page }) => {
            await hang(page, [[0, 0, A]]);
            expect(await land(page, 1, 0, A)).toEqual({ popped: 0, dropped: 0 });
            expect(await left(page)).toHaveLength(2);
        });

        test('whatever hung from them falls, for twenty each', async ({ page }) => {
            await hang(page, [[0, 0, B], [1, 0, A], [1, 1, A], [2, 0, C]]);
            expect(await land(page, 1, 2, A)).toEqual({ popped: 3, dropped: 1 });
            expect(await left(page)).toEqual([B]);
            expect(await page.evaluate(() => score)).toBe(50);
        });

        test('dry leaves never match, but fall with the rest', async ({ page }) => {
            await hang(page, [[0, 0, A], [0, 1, A], [0, 9, B], [1, 1, 'leaf'], [2, 1, 'leaf'], [2, 2, 'leaf']]);
            expect(await land(page, 1, 0, A)).toEqual({ popped: 3, dropped: 3 });
            expect(await left(page)).toEqual([B]);
            expect(await page.evaluate(() => [shooter.color, shooter.nextColor])).not.toContain('leaf');
        });
    });

    test.describe('the sagging branch', () => {
        test.beforeEach(async ({ page }) => {
            await startBare(page);
            await hang(page, [[0, 0, A], [0, 9, B]]);
        });

        test('sags one row after so many tosses that pick nothing', async ({ page }) => {
            const every = await page.evaluate(() => PLACES[0].sagEvery);
            await expect(page.locator('#sag')).toHaveText(String(every));
            const y = await page.evaluate(() => gridToPixel(0, 0).y);
            for (let i = 0; i < every; i++) await land(page, 0, 2 + i, i % 2 ? A : B);
            const res = await page.evaluate(() => ({ sag, misses, y: gridToPixel(0, 0).y, row: ROW_H }));
            expect(res).toMatchObject({ sag: 1, misses: 0 });
            expect(res.y).toBeCloseTo(y + res.row, 5);
            await expect(page.locator('#sag')).toHaveText(String(every));
        });

        test('a toss that picks something is not counted', async ({ page }) => {
            await hang(page, [[0, 1, A]]);
            await land(page, 1, 0, A);
            expect(await page.evaluate(() => [misses, sag])).toEqual([0, 0]);
        });

        test('fruit can still be tossed up to a branch that has sagged', async ({ page }) => {
            const cell = await page.evaluate(() => { sag = 3; return traceShot(-Math.PI / 2).cell; });
            expect(cell.r).toBe(0);
        });
    });

    test.describe('clearing and losing', () => {
        const lowRow = () => {
            for (let r = 0; r < ROWS; r++) if (gridToPixel(r, 0).y > DEATH_Y) return r;
            return -1;
        };
        const spill = (page) => page.evaluate((src) => {
            grid[0][0] = 'olive';
            landBubble(eval(`(${src})()`), 0, 'pomegranate');
        }, lowRow.toString());

        test('a bare vine clears the place, with a bonus for few tosses', async ({ page }) => {
            await startBare(page);
            await hang(page, [[0, 0, A], [0, 1, A]]);
            const par = await page.evaluate(() => { tosses = PLACES[0].par - 3; return PLACES[0].par; });
            await land(page, 1, 0, A);
            expect(par).toBeGreaterThan(3);
            expect(await page.evaluate(() => [state, score, reached])).toEqual(['cleared', 30 + 100 + 3 * 20, 2]);
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-goal')).toContainText('100');
            await page.waitForTimeout(SETTLE);
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => [state, place])).toEqual(['ready', 2]);
        });

        test('place names read well inside a sentence', async ({ page }) => {
            await startBare(page, 4);
            await hang(page, [[0, 0, A], [0, 1, A]]);
            await land(page, 1, 0, A);
            await expect(page.locator('#btn-start')).toHaveText('On to the Hill Country');
        });

        test('more tosses than par cost nothing', async ({ page }) => {
            await startBare(page);
            await hang(page, [[0, 0, A], [0, 1, A]]);
            await page.evaluate(() => { tosses = 500; });
            await land(page, 1, 0, A);
            expect(await page.evaluate(() => score)).toBe(130);
        });

        test('every fourth place gives a try more, up to five', async ({ page }) => {
            const tries = async (n, had) => {
                await startBare(page, n);
                await page.evaluate((l) => { lives = l; grid[0][0] = grid[0][1] = 'olive'; landBubble(1, 0, 'olive'); }, had);
                return page.evaluate(() => lives);
            };
            expect(await tries(3, 3)).toBe(3);
            expect(await tries(4, 3)).toBe(4);
            expect(await tries(8, 5)).toBe(5);
        });

        test('fruit past the line costs a try, and the place begins again', async ({ page }) => {
            await page.evaluate(() => { startGame(1); score = 70; });
            await spill(page);
            expect(await page.evaluate(() => [state, lives])).toEqual(['spilled', 2]);
            await page.waitForTimeout(SETTLE);
            await page.keyboard.press('Space');
            // The score goes back too, or a place could be picked over and over.
            expect(await page.evaluate(() => [state, place, lives, score, tosses, sag])).toEqual(['ready', 1, 2, 0, 0, 0]);
        });

        test('a sag can carry fruit past the line as well', async ({ page }) => {
            await startBare(page);
            const got = await page.evaluate((src) => {
                const r = eval(`(${src})()`) - 1;
                for (let i = 0; i <= r; i++) grid[i][0] = i % 2 ? 'olive' : 'honey';
                misses = PLACES[0].sagEvery - 1;
                landBubble(0, 5, 'olive');
                return state;
            }, lowRow.toString());
            expect(got).toBe('spilled');
        });

        test('the last try ends the game', async ({ page }) => {
            await page.evaluate(() => { startGame(1); lives = 1; });
            await spill(page);
            expect(await stateOf(page)).toBe('lost');
            await expect(page.locator('#overlay-title')).toHaveText('Game Over');
            await page.waitForTimeout(SETTLE);
            await page.keyboard.press('Space');
            expect(await page.evaluate(() => [state, lives, score])).toEqual(['ready', 3, 0]);
        });

        test('clearing the twelfth place wins', async ({ page }) => {
            await startBare(page, 12);
            await hang(page, [[0, 0, A], [0, 1, A]]);
            await land(page, 1, 0, A);
            expect(await stateOf(page)).toBe('won');
            await expect(page.locator('#overlay-sub')).toContainText('Numbers 14:7');
        });

        test('Space pressed as play stops does not skip the card', async ({ page }) => {
            await page.evaluate(() => { startGame(1); lives = 1; });
            await spill(page);
            await page.keyboard.press('Space');
            expect(await stateOf(page)).toBe('lost');
        });
    });

    test.describe('pausing', () => {
        test('P and the button stop play, fruit in the air and all', async ({ page }) => {
            await startBare(page);
            await page.evaluate(() => { fire(); step(0.05); });
            const y = await page.evaluate(() => movingBubble.y);
            await page.keyboard.press('p');
            expect(await stateOf(page)).toBe('paused');
            expect(await page.evaluate(() => { step(0.5); return movingBubble.y; })).toBe(y);
            await page.keyboard.press('p');
            expect(await stateOf(page)).toBe('firing');
            await page.locator('#btn-pause').click();
            await expect(page.locator('#overlay-title')).toHaveText('Paused');
            await page.locator('#btn-start').click();
            expect(await stateOf(page)).toBe('firing');
        });

        test('Space goes on after pausing with the button', async ({ page }) => {
            await startBare(page);
            await page.locator('#btn-pause').click();
            await page.keyboard.press('Space');
            expect(await stateOf(page)).toBe('ready');
        });

        test('from there the menu can be reached, and the place is still open', async ({ page }) => {
            await page.evaluate(() => { startGame(1); });
            await page.keyboard.press('p');
            await page.locator('#btn-home').click();
            await expect(page.locator('#overlay-title')).toHaveText('Clusters of Eshcol');
            expect(await stateOf(page)).toBe('idle');
        });
    });
});

test.describe('What the browser remembers', () => {
    const rows = (page) => page.locator('#scores tbody tr');

    test('a top five score is signed, and opens from the menu', async ({ page }) => {
        await open(page);
        await page.evaluate(() => startGame(3));
        await finish(page, 450);
        await expect(page.locator('#name-form')).toBeVisible();
        await page.locator('#name-input').fill('Caleb');
        await page.keyboard.press('Enter');
        await expect(rows(page)).toHaveText(['1Caleb4503']);
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(rows(page)).toHaveText(['1Caleb4503']);
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Clusters of Eshcol');
    });

    test('five are kept, best first, and a sixth is not asked for a name', async ({ page }) => {
        const list = [500, 400, 300, 200, 100].map((score, i) => ({ name: `P${i}`, score, place: 1 }));
        await open(page, { 'bubble-shooter-scores': JSON.stringify(list) });
        await page.evaluate(() => startGame(1));
        await finish(page, 90);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(rows(page)).toHaveCount(5);
        await page.keyboard.press('Space');
        await finish(page, 350);
        await page.locator('#name-input').fill('Joshua');
        await page.keyboard.press('Enter');
        await expect(rows(page)).toHaveCount(5);
        await expect(rows(page).nth(2)).toHaveText('3Joshua3501');
        await expect(rows(page).nth(2)).toHaveClass('mine');
    });

    test('the name is offered again, and typing it does not play the game', async ({ page }) => {
        await open(page, { 'bubble-shooter-name': 'Joshua' });
        await page.evaluate(() => startGame(1));
        await finish(page, 50);
        await expect(page.locator('#name-input')).toHaveValue('Joshua');
        await page.locator('#name-input').press('End');
        await page.keyboard.type(' sp');
        await expect(page.locator('#name-input')).toHaveValue('Joshua sp');
        expect(await stateOf(page)).toBe('lost');
    });

    test('a name is shown as text, never as markup', async ({ page }) => {
        await open(page, { 'bubble-shooter-scores': JSON.stringify([{ name: '<b>x</b>', score: 9, place: 1 }]) });
        await page.locator('#btn-scores').click();
        await expect(rows(page)).toHaveText(['1<b>x</b>91']);
    });

    test('a score left unsigned is kept', async ({ page }) => {
        await open(page);
        await page.evaluate(() => startGame(1));
        await finish(page, 70);
        await page.locator('#btn-home').click();
        await page.locator('#btn-scores').click();
        await expect(rows(page)).toHaveText(['1Friend701']);
    });

    test('leaving a game halfway keeps its score, once', async ({ page }) => {
        await open(page);
        await page.evaluate(() => { startGame(2); score = 80; });
        await page.keyboard.press('p');
        await page.locator('#btn-home').click();
        await page.locator('#btn-scores').click();
        await expect(rows(page)).toHaveText(['1Friend802']);
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(rows(page)).toHaveCount(1);
    });

    test('a best score from the old game still counts', async ({ page }) => {
        await open(page, { 'bubble-shooter-best': '770' });
        await expect(page.locator('#best')).toHaveText('770');
    });

    test('damaged saves are passed over', async ({ page }) => {
        const bad = [null, 5, { name: 'x', score: -1, place: 1 }, { name: 'y', score: 10, place: 99 }, { name: 'Ok', score: 10, place: 2 }];
        await open(page, {
            'bubble-shooter-scores': JSON.stringify(bad), 'bubble-shooter-best': 'NaN', 'bubble-shooter-reached': '999',
        });
        await expect(page.locator('#level')).toHaveText('1/12');
        await page.locator('#btn-scores').click();
        await expect(rows(page)).toHaveText(['1Ok102']);
    });

    test('any place reached can be started from the menu', async ({ page }) => {
        await open(page, { 'bubble-shooter-reached': '4' });
        await expect(page.locator('#pick-name')).toContainText('4.');
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-name')).toContainText('3.');
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => place)).toBe(2);
    });

    test('it plays without storage', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await open(page);
        await page.evaluate(() => startGame(1));
        await finish(page, 60);
        await page.keyboard.press('Enter');
        await expect(rows(page)).toHaveText(['1Friend601']);
    });
});

test.describe('Fitting the window', () => {
    for (const [width, height] of [[1280, 720], [1920, 1080], [800, 600], [360, 640], [1024, 400]]) {
        test(`the whole game shows at ${width}×${height}`, async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await page.setViewportSize({ width, height });
            await open(page);
            await page.keyboard.press('Space');
            await page.waitForTimeout(150);
            const fits = await page.evaluate(() => {
                const el = document.documentElement;
                return el.scrollHeight <= innerHeight && el.scrollWidth <= innerWidth;
            });
            expect(fits).toBe(true);
            const box = await page.locator('#canvas').boundingBox();
            expect(box.height).toBeGreaterThan(height * 0.6);
            expect(box.width / box.height).toBeCloseTo(400 / 520, 1);
            expect(errors).toEqual([]);
        });
    }
});
