const { test, expect } = require('@playwright/test');
const { GAME_URL, begin, board, give, settle, gather, rows } = require('./helpers');

const get = (page, name) => page.evaluate((n) => eval(n), name);

test.beforeEach(async ({ page }) => {
    page.errors = [];
    page.on('pageerror', (e) => page.errors.push(e.message));
    await page.goto(GAME_URL);
});
test.afterEach(async ({ page }) => { expect(page.errors).toEqual([]); });

test.describe('the home screen', () => {
    test('has the title, the verse, a start button and the high scores', async ({ page }) => {
        await expect(page).toHaveTitle('Dew of Hermon');
        await expect(page.locator('#overlay-title')).toHaveText('Dew of Hermon');
        await expect(page.locator('.verse')).toContainText('Psalm 133:3');
        await expect(page.locator('#btn-start')).toBeVisible();
        await expect(page.locator('#btn-scores')).toBeVisible();
        expect(await get(page, 'state')).toBe('idle');
    });

    test('Start begins the first place, with dew to gather', async ({ page }) => {
        await page.locator('#btn-start').click();
        await expect(page.locator('#overlay')).toBeHidden();
        expect(await get(page, 'state')).toBe('playing');
        await expect(page.locator('#level')).toHaveText('1/12');
        await expect(page.locator('#left')).toHaveText(String(await get(page, 'PLACES[0].goal')));
        await expect(page.locator('#lives')).toHaveText('3');
    });

    test('Space begins too', async ({ page }) => {
        await page.keyboard.press('Space');
        expect(await get(page, 'state')).toBe('playing');
    });

    test('a first visit has no place picker', async ({ page }) => {
        await expect(page.locator('#picker')).toBeHidden();
    });

    test('places reached before can be chosen', async ({ page }) => {
        await page.evaluate(() => localStorage.setItem('dewofhermon-reached', '3'));
        await page.reload();
        await expect(page.locator('#pick-name')).toContainText('3.');
        await page.locator('#btn-next').click({ force: true }); // marked disabled, but it can be pressed
        await expect(page.locator('#pick-name')).toContainText('3.');
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-name')).toContainText('2.');
        await page.locator('#btn-start').click();
        await expect(page.locator('#level')).toHaveText('2/12');
    });
});

test.describe('menus', () => {
    test('Space starts the place just picked with the mouse', async ({ page }) => {
        await page.evaluate(() => localStorage.setItem('dewofhermon-reached', '5'));
        await page.reload();
        await page.locator('#btn-prev').click();
        await page.keyboard.press('Space');
        await expect(page.locator('#level')).toHaveText('4/12');
        expect(await get(page, 'state')).toBe('playing');
    });

    test('picked with the keyboard, the arrow keeps the focus', async ({ page }) => {
        await page.evaluate(() => localStorage.setItem('dewofhermon-reached', '5'));
        await page.reload();
        await page.locator('#btn-prev').focus();
        await page.keyboard.press('Enter');
        await page.keyboard.press('Enter');
        await expect(page.locator('#pick-name')).toContainText('3.');
        await expect(page.locator('#btn-prev')).toBeFocused();
    });

    test('a double-click on Start does not turn the first pair', async ({ page }) => {
        await page.locator('#btn-start').dblclick();
        expect(await get(page, 'pair.orient')).toBe(0);
    });

    test('Tab stays off the game behind a menu', async ({ page }) => {
        await begin(page);
        await page.keyboard.press('p');
        const seen = [];
        for (let i = 0; i < 5; i++) {
            await page.keyboard.press('Tab');
            seen.push(await page.evaluate(() => document.activeElement.id));
        }
        expect(seen[0]).toBe('btn-start');
        expect(seen).not.toContain('btn-pause');
        await page.keyboard.press('p');
        await page.locator('#btn-pause').click();
        expect(await get(page, 'state')).toBe('paused');
    });
});

test.describe('moving a pair', () => {
    test('a pair comes in at the top, one drop over the other', async ({ page }) => {
        await begin(page);
        expect(await page.evaluate(() => pairCells().map(({ r, c }) => [r, c]))).toEqual([[1, 2], [0, 2]]);
    });

    test('the arrow keys, A and D move it one column', async ({ page }) => {
        await begin(page);
        await page.keyboard.press('ArrowLeft');
        expect(await get(page, 'pair.c')).toBe(1);
        await page.keyboard.press('d');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('A');
        expect(await get(page, 'pair.c')).toBe(3);
    });

    test('the walls stop it', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { for (let i = 0; i < 12; i++) move(1); });
        expect(await get(page, 'pair.c')).toBe(5);
        await page.evaluate(() => { for (let i = 0; i < 12; i++) move(-1); });
        expect(await get(page, 'pair.c')).toBe(0);
    });

    test('it cannot move into anything', async ({ page }) => {
        await board(page, '...#..');
        await give(page, 1, 2, { r: 11 });
        await page.evaluate(() => move(1));
        expect(await get(page, 'pair.c')).toBe(2);
    });

    test('a held arrow runs on, at the same pace on any screen', async ({ page }) => {
        const runs = await page.evaluate(() => [60, 144].map((hz) => {
            autoStep = false;
            startGame(1);
            pressDir(1);
            for (let i = 0; i < hz * 0.21; i++) step(1 / hz);
            releaseKeys();
            return pair.c;
        }));
        expect(runs[0]).toBe(runs[1]);
        expect(runs[0]).toBeGreaterThan(3);
    });

    test('letting go of an arrow while the other is down keeps moving the other way', async ({ page }) => {
        await begin(page);
        await page.keyboard.down('ArrowLeft');
        await page.keyboard.down('ArrowRight');
        await page.keyboard.up('ArrowLeft');
        await page.evaluate(() => { for (let i = 0; i < 40; i++) step(0.01); });
        expect(await get(page, 'pair.c')).toBe(5);
        await page.keyboard.up('ArrowRight');
    });

    test('Ctrl and Alt shortcuts are left to the browser', async ({ page }) => {
        await begin(page);
        const stopped = await page.evaluate(() => ['ctrlKey', 'altKey', 'metaKey'].flatMap((mod) => ['d', 's', 'p', 'r'].map((key) => {
            const e = new KeyboardEvent('keydown', { key, [mod]: true, bubbles: true, cancelable: true });
            document.body.dispatchEvent(e);
            return e.defaultPrevented;
        })));
        expect(stopped).not.toContain(true);
        expect(await get(page, 'pair.c')).toBe(2);
        expect(await get(page, 'state')).toBe('playing');
    });
});

test.describe('turning a pair', () => {
    const colorsAt = (page) => page.evaluate(() => pairCells().map(({ r, c, color }) => [r, c, color]));

    test('clockwise, the upper drop goes to the right', async ({ page }) => {
        await begin(page);
        await give(page, 1, 2, { r: 5 });
        await page.keyboard.press('ArrowUp');
        expect(await colorsAt(page)).toEqual([[5, 2, 1], [5, 3, 2]]);
    });

    test('Z turns it the other way', async ({ page }) => {
        await begin(page);
        await give(page, 1, 2, { r: 5 });
        await page.keyboard.press('z');
        expect(await colorsAt(page)).toEqual([[5, 2, 1], [5, 1, 2]]);
    });

    test('four turns bring it back, at the very top too', async ({ page }) => {
        await begin(page);
        const seen = await page.evaluate(() => [1, 2, 3, 4].map(() => { rotate(1); return [pair.orient, pair.r, pair.c]; }));
        expect(seen).toEqual([[1, 1, 2], [2, 1, 2], [3, 1, 2], [0, 1, 2]]);
    });

    test('against a wall it steps in to turn', async ({ page }) => {
        await begin(page);
        await give(page, 1, 2, { r: 5, c: 5 });
        await page.evaluate(() => rotate(1));
        expect(await colorsAt(page)).toEqual([[5, 4, 1], [5, 5, 2]]);
    });

    test('lying on the ground it steps up to stand', async ({ page }) => {
        await begin(page);
        await give(page, 1, 2, { r: 11, orient: 1 });
        await page.evaluate(() => rotate(1));
        expect(await colorsAt(page)).toEqual([[10, 2, 1], [11, 2, 2]]);
    });

    test('in a slot one column wide it turns end over end', async ({ page }) => {
        await board(page, '##.###', '##.###', '##.###');
        await give(page, 1, 2, { r: 11 });
        await page.evaluate(() => rotate(1));
        expect(await colorsAt(page)).toEqual([[10, 2, 1], [11, 2, 2]]);
        await page.evaluate(() => rotate(1));
        expect(await colorsAt(page)).toEqual([[11, 2, 1], [10, 2, 2]]);
    });
});

test.describe('landing', () => {
    test('it falls by itself, at the same pace at 30 and at 144 frames a second', async ({ page }) => {
        const fell = await page.evaluate(() => [30, 144].map((hz) => {
            autoStep = false;
            startGame(1);
            for (let i = 0; i < hz * 3; i++) step(1 / hz);
            return pair.r;
        }));
        expect(fell[0]).toBeGreaterThan(3);
        expect(fell[0]).toBe(fell[1]);
    });

    test('Down lowers it a row', async ({ page }) => {
        await begin(page);
        await page.keyboard.press('ArrowDown');
        expect(await get(page, 'pair.r')).toBe(2);
    });

    test('Space drops it to the floor, and the pair shown as next comes in', async ({ page }) => {
        await board(page, '......');
        const next = await get(page, 'nextColors.slice()');
        await give(page, 1, 2);
        await page.keyboard.press('Space');
        await settle(page);
        expect(await rows(page, 2)).toEqual(['..y...', '..r...']);
        expect(await get(page, 'pair.colors.slice()')).toEqual(next);
    });

    test('lying over a step, the drop with nothing beneath it falls on', async ({ page }) => {
        await board(page, '..g...');
        await give(page, 1, 2, { orient: 1 });
        await page.evaluate(() => hardDrop());
        await settle(page);
        expect(await rows(page, 2)).toEqual(['..r...', '..gy..']);
    });

    test('the outline shows where each drop comes to rest, not where the pair touches', async ({ page }) => {
        await board(page, '..g...');
        const outline = () => page.evaluate(() => landingCells().map(({ r, c, color }) => [r, c, color]));
        await give(page, 1, 2, { orient: 1 });
        expect(await outline()).toEqual([[10, 2, 1], [11, 3, 2]]);
        await give(page, 1, 2, { orient: 0 });
        expect(await outline()).toEqual([[10, 2, 1], [9, 2, 2]]);
        await give(page, 1, 2, { orient: 2 });
        expect(await outline()).toEqual([[9, 2, 1], [10, 2, 2]]);
    });

    test('a held Space drops only one pair', async ({ page }) => {
        await board(page, '......');
        await page.keyboard.down('Space');
        await settle(page);
        for (let i = 0; i < 5; i++) await page.keyboard.down('Space'); // auto-repeat
        await page.keyboard.up('Space');
        expect(await get(page, 'grid.flat().filter(Boolean).length')).toBe(2);
        expect(await get(page, 'pair.r')).toBe(1);
    });

    test('a held Down lets go when the pair lands', async ({ page }) => {
        await board(page, '......');
        await give(page, 1, 2, { r: 11 });
        await page.keyboard.down('ArrowDown');
        await settle(page);
        await page.evaluate(() => { for (let i = 0; i < 20; i++) step(0.01); });
        expect(await get(page, 'pair.r')).toBe(1);
        await page.keyboard.up('ArrowDown');
    });
});

test.describe('gathering', () => {
    test('three alike stay; a fourth gathers all that touch', async ({ page }) => {
        await board(page, 'rrr...');
        await gather(page);
        expect(await rows(page, 1)).toEqual(['rrr...']);
        await give(page, 1, 1, { c: 3 });
        await page.evaluate(() => hardDrop());
        await settle(page);
        expect(await rows(page, 2)).toEqual(['......', '......']);
        expect(await get(page, 'score')).toBe(50);
        await expect(page.locator('#left')).toHaveText(String(await get(page, 'PLACES[0].goal - 5')));
    });

    test('a bent group counts, a cornerwise one does not', async ({ page }) => {
        await board(page, 'g...b.', 'gg.b..', '.g..b.', '.....b');
        const groups = await page.evaluate(() => findGroups(grid).map((g) => g.length));
        expect(groups).toEqual([4]);
    });

    test('two colours side by side are not one group', async ({ page }) => {
        await board(page, 'rryy..');
        await gather(page);
        expect(await rows(page, 1)).toEqual(['rryy..']);
    });

    test('drops above a gap fall into it, and a second group is a chain', async ({ page }) => {
        await board(page, 'y.....', 'r.....', 'ry....', 'ry....', 'ry....');
        await gather(page);
        expect(await rows(page, 5)).toEqual(['......', '......', '......', '......', '......']);
        // As it always was: every drop of the whole fall, times ten, times the chain.
        expect(await get(page, 'score')).toBe(8 * 10 * 2);
        expect(await get(page, 'gathered')).toBe(8);
    });

    test('the steps of a chain can be seen one at a time', async ({ page }) => {
        await board(page, 'y.....', 'r.....', 'ry....', 'ry....', 'ry....');
        const seen = await page.evaluate(() => {
            const list = [];
            pair = null;
            resolve();
            for (let i = 0; i < 1000 && phase !== 'falling'; i++) {
                if (list.at(-1) !== phase) list.push(phase);
                step(0.02);
            }
            return list;
        });
        expect(seen).toEqual(['gathering', 'settling', 'gathering', 'settling']);
    });

    test('dry ground stays put until dew is gathered beside it', async ({ page }) => {
        await board(page, '####..');
        await gather(page);
        expect(await rows(page, 1)).toEqual(['####..']);
        await board(page, 'rrrr##');
        await gather(page);
        expect(await rows(page, 1)).toEqual(['.....#']);
        expect(await get(page, 'score')).toBe(50);
        expect(await get(page, 'gathered')).toBe(4); // ground is not dew
    });

    test('dry ground falls with what is beneath it', async ({ page }) => {
        await board(page, '#.....', 'g.....', 'rrrr..');
        await gather(page);
        expect(await rows(page, 3)).toEqual(['......', '#.....', 'g.....']);
    });
});

test.describe('a run', () => {
    const clearPlace = async (page) => {
        await page.evaluate(() => { gathered = placeAt(level).goal - 4; loadBoard(['rrrr..']); });
        await gather(page);
    };

    test('gathering enough dew clears the place, for 250', async ({ page }) => {
        await begin(page);
        await clearPlace(page);
        expect(await get(page, 'state')).toBe('cleared');
        expect(await get(page, 'score')).toBe(40 + 250);
        await expect(page.locator('#left')).toHaveText('0');
        await expect(page.locator('#overlay-sub')).toContainText('Psalm 133:1');
        await expect(page.locator('#home-verse')).toBeHidden(); // one verse at a time
        await page.waitForTimeout(550);
        await page.keyboard.press('Space');
        await expect(page.locator('#level')).toHaveText('2/12');
        expect(await page.evaluate(() => [score, gathered])).toEqual([290, 0]);
        expect(await get(page, "localStorage.getItem('dewofhermon-reached')")).toBe('2');
    });

    test('a chain is played out before the place ends', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { gathered = placeAt(1).goal - 1; loadBoard(['y.....', 'r.....', 'ry....', 'ry....', 'ry....']); });
        await gather(page);
        expect(await get(page, 'score')).toBe(160 + 250);
    });

    test('a key pressed in the heat of play does not skip the result', async ({ page }) => {
        await begin(page);
        await clearPlace(page);
        await page.keyboard.press('Space');
        expect(await get(page, 'state')).toBe('cleared');
    });

    test('a full well costs a life, and the place starts again', async ({ page }) => {
        await begin(page, 4);
        await page.evaluate(() => { score = 500; gathered = 9; grid[1][2] = 1; spawn(); });
        expect(await get(page, 'state')).toBe('lost');
        await expect(page.locator('#lives')).toHaveText('2');
        await page.waitForTimeout(550);
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [state, level, score, gathered, grid[1][2]])).toEqual(['playing', 4, 500, 0, 0]);
    });

    test('the third time ends the run', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { lives = 1; grid[0][2] = 1; spawn(); });
        expect(await get(page, 'state')).toBe('over');
    });

    test('the twelfth place wins, with 1000 for each life left', async ({ page }) => {
        await begin(page, 12);
        await clearPlace(page);
        expect(await get(page, 'state')).toBe('won');
        expect(await get(page, 'score')).toBe(40 + 250 + 3000);
    });

    test('P pauses and resumes; nothing moves meanwhile', async ({ page }) => {
        await begin(page);
        await page.keyboard.press('p');
        await expect(page.locator('#overlay-title')).toHaveText('Paused');
        await page.evaluate(() => { for (let i = 0; i < 100; i++) step(0.05); move(1); rotate(1); hardDrop(); });
        expect(await page.evaluate(() => [pair.r, pair.c, pair.orient])).toEqual([1, 2, 0]);
        await page.keyboard.press('p');
        expect(await get(page, 'state')).toBe('playing');
    });

    test('the pause button works, and Space afterwards still drops the pair', async ({ page }) => {
        await begin(page);
        await page.locator('#btn-pause').click();
        expect(await get(page, 'state')).toBe('paused');
        await page.locator('#btn-start').click();
        expect(await get(page, 'state')).toBe('playing');
        await page.keyboard.press('Space');
        expect(await get(page, 'grid.flat().filter(Boolean).length')).toBe(2);
        expect(await get(page, 'state')).toBe('playing');
    });

    test('R starts the run again where it began, and keeps the score', async ({ page }) => {
        await begin(page, 2);
        await page.evaluate(() => { score = 700; startPlace(3); });
        await page.keyboard.press('r');
        expect(await page.evaluate(() => [state, level, score, lives])).toEqual(['playing', 2, 0, 3]);
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Friend', score: 700, place: 3 }]);
        await expect(page.locator('#best')).toHaveText('700');
    });

    test('R works from the pause menu and is nothing on the home screen', async ({ page }) => {
        await page.keyboard.press('r');
        expect(await get(page, 'state')).toBe('idle');
        await begin(page);
        await page.keyboard.press('p');
        await page.keyboard.press('r');
        expect(await get(page, 'state')).toBe('playing');
        await expect(page.locator('#overlay')).toBeHidden();
    });

    test('leaving the window pauses', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await get(page, 'state')).toBe('paused');
    });

    test('so does hiding the tab', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => {
            Object.defineProperty(document, 'hidden', { get: () => true });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        expect(await get(page, 'state')).toBe('paused');
    });

    test('the outline is drawn on the board', async ({ page }) => {
        await begin(page);
        const at = (r) => page.evaluate((row) => {
            draw();
            const size = canvas.width / COLS;
            return [...ctx.getImageData(2.5 * size, (row + 0.5) * size, 1, 1).data];
        }, r);
        const before = await at(11);
        await page.evaluate(() => { pair = null; });
        expect(await at(11)).not.toEqual(before);
    });

    test('one frame that cannot be drawn does not stop the game', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => {
            const real = ctx.setTransform;
            ctx.setTransform = () => { ctx.setTransform = real; throw new Error('one bad frame'); };
            autoStep = true;
        });
        await expect.poll(() => get(page, 'pair.r')).toBeGreaterThan(1);
        expect(page.errors.splice(0)).toEqual(['one bad frame']);
    });

    test('dry ground is drawn in browsers without roundRect', async ({ page }) => {
        await page.evaluate(() => { delete CanvasRenderingContext2D.prototype.roundRect; startGame(4); draw(); });
        expect(page.errors).toEqual([]);
    });

    test('drawing every place, colour and effect throws nothing', async ({ page }) => {
        await page.evaluate(() => {
            for (let n = 1; n <= PLACES.length; n++) {
                startPlace(n);
                loadBoard(['r.....', 'rygb##', 'rrygb#', 'rryygb']);
                pair = null;
                resolve();
                for (let i = 0; i < 60; i++) { step(0.03); updateEffects(0.03); draw(); }
            }
        });
        expect(page.errors).toEqual([]);
    });
});

test.describe('the mouse', () => {
    test('a click on the board turns the pair and a drag moves it', async ({ page }) => {
        await begin(page);
        await page.waitForTimeout(350); // a click just after a menu closes is not for the board
        const box = await page.locator('#canvas').boundingBox();
        const cell = box.width / 6;
        const x = box.x + box.width / 2;
        const y = box.y + box.height / 2;
        await page.mouse.click(x, y);
        expect(await get(page, 'pair.orient')).toBe(1);
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x - cell * 2.1, y, { steps: 10 });
        await page.mouse.up();
        expect(await page.evaluate(() => [pair.c, pair.orient])).toEqual([0, 1]);
    });
});

test.describe('a finger or mouse held on the board', () => {
    /** Sends the board a pointer event, x and y in cells from its middle. */
    const point = (page, type, x = 0, y = 0, id = 1) => page.evaluate(([kind, dx, dy, pointerId]) => {
        const box = canvas.getBoundingClientRect();
        const cell = box.width / COLS;
        canvas.setPointerCapture = () => {}; // refuses pointers that are not real
        canvas.dispatchEvent(new PointerEvent(kind, {
            pointerId, button: 0, bubbles: true,
            clientX: box.x + box.width / 2 + dx * cell, clientY: box.y + box.height / 2 + dy * cell,
        }));
    }, [type, x, y, id]);

    test.beforeEach(async ({ page }) => {
        await begin(page);
        await page.waitForTimeout(350);
    });

    test('put down between two pairs, it steers the one that comes in', async ({ page }) => {
        await page.evaluate(() => hardDrop());
        await point(page, 'pointerdown');
        await settle(page);
        await point(page, 'pointermove', 0.1);
        await point(page, 'pointermove', 2.1);
        expect(await get(page, 'pair.c')).toBe(4);
        await point(page, 'pointerup', 2.1);
        expect(await get(page, 'pair.orient')).toBe(0);
    });

    test('it does not undo what the keys have done', async ({ page }) => {
        await point(page, 'pointerdown');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('ArrowRight');
        await point(page, 'pointermove', 0.02);
        expect(await get(page, 'pair.c')).toBe(4);
        await point(page, 'pointermove', -1);
        expect(await get(page, 'pair.c')).toBe(3);
    });

    test('drawn past the wall, the pair waits there for it to come back', async ({ page }) => {
        await point(page, 'pointerdown');
        await point(page, 'pointermove', -5);
        expect(await get(page, 'pair.c')).toBe(0);
        await point(page, 'pointermove', -3);
        expect(await get(page, 'pair.c')).toBe(0);
        await point(page, 'pointermove', -1);
        expect(await get(page, 'pair.c')).toBe(1);
    });

    test('a second finger changes nothing', async ({ page }) => {
        await point(page, 'pointerdown');
        await point(page, 'pointerdown', 1, 0, 2);
        await point(page, 'pointermove', 3, 2, 2);
        await point(page, 'pointerup', 3, 2, 2);
        expect(await page.evaluate(() => [pair.r, pair.c, pair.orient])).toEqual([1, 2, 0]);
    });
});

test.describe('high scores', () => {
    const SCORES = 'dewofhermon-scores';
    const five = [900, 800, 700, 600, 500].map((score, i) => ({ name: `P${i}`, score, place: 1 }));
    const save = (page, list) => page.evaluate(([k, v]) => localStorage.setItem(k, v), [SCORES, JSON.stringify(list)]);
    const saved = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), SCORES);
    const end = async (page, points) => {
        await begin(page);
        await page.evaluate((n) => { score = n; lives = 1; loseLife(); }, points);
        await page.waitForTimeout(550);
    };

    test('are open from the home screen, empty or not', async ({ page }) => {
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-title')).toHaveText('High Scores');
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await save(page, five);
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        await expect(page.locator('#scores tbody tr').first()).toContainText('P0');
        await page.locator('#btn-home').click();
        await expect(page.locator('#btn-start')).toHaveText('Start');
    });

    test('a top five score is signed with a name and kept', async ({ page }) => {
        await save(page, five);
        await end(page, 750);
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Luke P');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toContainText('Luke P');
        expect((await saved(page)).map((s) => s.name)).toEqual(['P0', 'P1', 'Luke P', 'P2', 'P3']);
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores')).toContainText('Luke P');
    });

    test('a lower score is not asked for a name', async ({ page }) => {
        await save(page, five);
        await end(page, 500);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores')).toBeVisible();
        expect(await saved(page)).toHaveLength(5);
    });

    test('a score of nothing is not a high score', async ({ page }) => {
        await end(page, 0);
        await expect(page.locator('#name-form')).toBeHidden();
    });

    test('a score nobody signed is still kept', async ({ page }) => {
        await end(page, 640);
        await page.locator('#btn-start').click();
        expect(await saved(page)).toEqual([{ name: 'Friend', score: 640, place: 1 }]);
    });

    test('a run left for the menu is kept too', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { score = 300; });
        await page.keyboard.press('p');
        await page.locator('#btn-home').click();
        expect(await saved(page)).toHaveLength(1);
        expect(await get(page, 'state')).toBe('idle');
    });

    test('Enter held on the name shows the table and starts nothing', async ({ page }) => {
        await end(page, 640);
        await page.keyboard.type('Ruth');
        for (let i = 0; i < 4; i++) await page.keyboard.down('Enter'); // auto-repeat
        await page.keyboard.up('Enter');
        expect(await get(page, 'state')).toBe('over');
        await expect(page.locator('#scores .mine')).toContainText('Ruth');
    });

    test('keys still held from play do not get into the name', async ({ page }) => {
        await begin(page);
        await page.keyboard.down('d');
        await page.evaluate(() => { score = 640; lives = 1; loseLife(); });
        await page.keyboard.down('d');
        await page.waitForTimeout(550);
        await page.keyboard.down('d');
        await expect(page.locator('#name-input')).toHaveValue('');
        await page.keyboard.up('d');
        await page.keyboard.type('dd');
        await expect(page.locator('#name-input')).toHaveValue('dd');
    });

    test('a name typed but not saved is used, and offered next time', async ({ page }) => {
        await end(page, 640);
        await page.keyboard.type('Ruth');
        await page.locator('#btn-start').click();
        expect((await saved(page))[0].name).toBe('Ruth');
        await end(page, 700);
        await expect(page.locator('#name-input')).toHaveValue('Ruth');
    });

    test('saving with the box emptied signs as Friend, not as whoever was last', async ({ page }) => {
        await page.evaluate(() => localStorage.setItem('dewofhermon-name', 'Ruth'));
        await end(page, 640);
        await page.locator('#name-input').fill('');
        await page.locator('#name-form button').click();
        expect((await saved(page))[0].name).toBe('Friend');
    });

    test('closing the page with a score unsigned keeps it', async ({ page }) => {
        await end(page, 640);
        await page.reload();
        expect(await saved(page)).toHaveLength(1);
    });

    test('closing the page in the middle of a run keeps its score, once', async ({ page }) => {
        await begin(page, 2);
        await page.evaluate(() => {
            score = 480;
            window.dispatchEvent(new Event('pagehide'));
            window.dispatchEvent(new Event('pagehide')); // back from the page cache, and away again
        });
        expect(await saved(page)).toEqual([{ name: 'Friend', score: 480, place: 2 }]);
        await page.reload();
        await expect(page.locator('#best')).toHaveText('480');
    });

    test('the best score is saved when a run ends', async ({ page }) => {
        await end(page, 640);
        expect(await get(page, "localStorage.getItem('blob-drop-best')")).toBe('640');
    });

    test('another tab that got further is not undone', async ({ page }) => {
        await begin(page);
        await page.evaluate(() => { // as another tab would
            localStorage.setItem('dewofhermon-reached', '7');
            localStorage.setItem('blob-drop-best', '9000');
            score = 2000;
            winPlace();
        });
        expect(await page.evaluate(() => [localStorage.getItem('dewofhermon-reached'), localStorage.getItem('blob-drop-best')]))
            .toEqual(['7', '9000']);
        await expect(page.locator('#best')).toHaveText('9000');
        await page.waitForTimeout(550);
        await page.locator('#btn-home').click();
        await expect(page.locator('#pick-name')).toContainText('2.'); // the next place is offered
    });

    test('a name is text, never markup', async ({ page }) => {
        await end(page, 640);
        await page.locator('#name-input').fill('<b>Hi</b>');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine td').nth(1)).toHaveText('<b>Hi</b>');
    });

    test('damaged saves are ignored', async ({ page }) => {
        await page.evaluate(() => {
            localStorage.setItem('dewofhermon-scores', '[{"name":5},null,{"name":"Ok","score":70,"place":2},{"name":"No","score":-4,"place":1}]');
            localStorage.setItem('dewofhermon-reached', 'x');
            localStorage.setItem('blob-drop-best', 'NaN');
        });
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
        await page.evaluate(() => localStorage.setItem('dewofhermon-scores', '{oops'));
        await page.reload();
        await expect(page.locator('#overlay-title')).toHaveText('Dew of Hermon');
    });

    test('the best score from Blob Drop still counts', async ({ page }) => {
        await page.evaluate(() => localStorage.setItem('blob-drop-best', '4321'));
        await page.reload();
        await expect(page.locator('#best')).toHaveText('4321');
    });

    test('the game plays with storage blocked', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await page.reload();
        await end(page, 640);
        await page.locator('#name-input').fill('Ruth');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores')).toContainText('Ruth');
    });
});

test.describe('any window', () => {
    test('the next pair is still shown after the window changes size', async ({ page }) => {
        await begin(page);
        const shown = () => page.evaluate(() => {
            draw();
            return nextCtx.getImageData(0, 0, nextCanvas.width, nextCanvas.height).data.some(Boolean);
        });
        expect(await shown()).toBe(true);
        await page.evaluate(() => fitBoard()); // sizing a canvas wipes it, even to the size it had
        expect(await shown()).toBe(true);
    });

    for (const [width, height] of [[1920, 1080], [1280, 720], [1024, 600], [600, 900], [360, 640], [360, 280], [420, 240]]) {
        test(`fits ${width}×${height} without scrolling`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await begin(page);
            await expect.poll(async () => {
                const b = await page.locator('#canvas').boundingBox();
                return b.x >= 0 && b.y >= 0 && b.x + b.width <= width && b.y + b.height <= height;
            }).toBe(true);
            const box = await page.locator('#canvas').boundingBox();
            expect(box.height / box.width).toBeCloseTo(2, 1);
            if (height > 300) expect(box.height).toBeGreaterThan(height * 0.72);
            for (const id of ['#score', '#left', '#lives', '#next', '#btn-pause', '#tip', '.help']) {
                const b = await page.locator(id).boundingBox();
                if (!b) { // only help may give way
                    expect(['#tip', '.help']).toContain(id);
                    continue;
                }
                expect(b.x >= 0 && b.x + b.width <= width && b.y + b.height <= height, id).toBe(true);
                expect(b.x + b.width <= box.x || b.x >= box.x + box.width
                    || b.y + b.height <= box.y || b.y >= box.y + box.height, `${id} is clear of the board`).toBe(true);
            }
            expect(await page.evaluate(() => [
                document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth,
            ].every((n) => n <= 0))).toBe(true);
        });
    }
});
