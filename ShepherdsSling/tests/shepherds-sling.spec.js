// The rules: the basket, stones, beasts, rocks, the boulder and losing a life.
const { test, expect } = require('@playwright/test');
const { open, start, advance } = require('./helpers');

test.beforeEach(({ page }) => open(page));

test.describe('the menu', () => {
    test('names the game, says how to begin, and shows a fresh HUD', async ({ page }) => {
        await expect(page).toHaveTitle("Shepherd's Sling");
        await expect(page.locator('#overlay')).toHaveClass(/visible/);
        await expect(page.locator('#overlay-title')).toHaveText("Shepherd's Sling");
        await expect(page.locator('#overlay-sub')).toContainText('Psalm 78:70');
        await expect(page.locator('#overlay-help')).toHaveText('Press Space to start');
        for (const [id, text] of [['score', '0'], ['best', '0'], ['level', '1/12'], ['left', '10'], ['lives', '3']]) {
            await expect(page.locator(`#${id}`)).toHaveText(text);
        }
        expect(await page.evaluate(() => state)).toBe('idle');
    });

    test('nothing moves and no stone is slung before the start', async ({ page }) => {
        await page.evaluate(() => { keys.up = true; });
        const y = await page.evaluate(() => basket.y);
        await advance(page, 200);
        expect(await page.evaluate(() => [sling(), stones.length, beasts.length, basket.y])).toEqual([false, 0, 0, y]);
    });

    for (const key of ['Space', 'Enter']) {
        test(`${key} starts`, async ({ page }) => {
            await page.keyboard.press(key);
            expect(await page.evaluate(() => state)).toBe('playing');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });
    }

    test('so does the button, and starting again puts everything back', async ({ page }) => {
        await page.locator('#btn-start').click();
        await page.evaluate(() => {
            score = 900; lives = 1; toCome = 2; basket.y = 100;
            addBeast('wolf', 200, 200); addRock(300, 300); sling();
            startGame();
        });
        expect(await page.evaluate(() => [state, score, lives, toCome, basket.y, beasts.length, rocks.length, stones.length]))
            .toEqual(['playing', 0, 3, 10, 240, 0, 0, 0]);
    });
});

test.describe('the basket', () => {
    test.beforeEach(({ page }) => start(page));

    for (const [key, way] of [['ArrowUp', -1], ['w', -1], ['ArrowDown', 1], ['s', 1]]) {
        test(`${key} rides it, and letting go stops it`, async ({ page }) => {
            await page.keyboard.down(key);
            await advance(page, 12);
            await page.keyboard.up(key);
            const y = await page.evaluate(() => basket.y);
            expect(y - 240).toBeCloseTo(way * 185 * 0.2, 0);
            await advance(page, 5);
            expect(await page.evaluate(() => basket.y)).toBe(y);
        });
    }

    test('both ways at once stay still, and the rope has two ends', async ({ page }) => {
        const r = await page.evaluate(() => {
            const run = (up, down) => {
                Object.assign(keys, { up, down });
                for (let i = 0; i < 200; i++) step(1 / 60);
                return basket.y;
            };
            return [run(true, true), run(true, false) === BASKET_TOP, run(false, true) === BASKET_BOTTOM];
        });
        expect(r).toEqual([240, true, true]);
    });

    test('the mouse leads it at its own pace, and a click slings', async ({ page }) => {
        const box = await page.locator('#canvas').boundingBox();
        const y = box.y + (box.height * 340) / 480;
        await page.mouse.move(box.x + 100, y);
        await advance(page, 6);
        expect(await page.evaluate(() => basket.y)).toBeCloseTo(240 + 18.5, 0); // not there at once
        await advance(page, 60);
        expect(await page.evaluate(() => basket.y)).toBeCloseTo(340, 0);
        await page.mouse.down();
        await page.mouse.up();
        expect(await page.evaluate(() => stones.length)).toBe(1);
        // The keys take over from it.
        await page.keyboard.down('ArrowUp');
        await advance(page, 12);
        await page.keyboard.up('ArrowUp');
        const now = await page.evaluate(() => basket.y);
        expect(now).toBeLessThan(310);
        await advance(page, 12);
        expect(await page.evaluate(() => basket.y)).toBe(now);
    });

    test('a finger or pen slings too where there are no touch buttons', async ({ page }) => {
        for (const type of ['touch', 'pen']) {
            const r = await page.evaluate((pointerType) => {
                stones.length = 0;
                const fire = (name) => canvas.dispatchEvent(new PointerEvent(name, { pointerType, pointerId: 7, bubbles: true, clientY: 200, buttons: 1 }));
                fire('pointerdown');
                const down = keys.sling;
                fire('pointerup');
                return [stones.length, down, keys.sling, aim];
            }, type);
            expect(r, type).toEqual([1, true, false, null]);
        }
    });

    test('a second finger on the board does not take the lead', async ({ page }) => {
        const r = await page.evaluate(() => {
            const box = canvas.getBoundingClientRect();
            const fire = (name, pointerId, y) => canvas.dispatchEvent(new PointerEvent(name, { pointerType: 'touch', pointerId, bubbles: true, clientY: box.top + (box.height * y) / VIEW_H, buttons: 1 }));
            fire('pointerdown', 1, 400);
            fire('pointerdown', 2, 100);
            fire('pointerup', 2, 100);
            const led = Math.round(aim);
            fire('pointerup', 1, 400);
            return [led, aim];
        });
        expect(r).toEqual([400, null]);
    });

    test('a long gap between frames counts as a short one', async ({ page }) => {
        await page.evaluate(() => { keys.up = true; step(10); });
        expect(await page.evaluate(() => basket.y)).toBeGreaterThan(230);
    });
});

test.describe('stones', () => {
    test.beforeEach(({ page }) => start(page));

    test('Space slings one from the basket, to the left and off the board', async ({ page }) => {
        await page.keyboard.press('Space');
        const s = await page.evaluate(() => ({ ...stones[0] }));
        expect(s.y).toBe(240);
        await advance(page, 10);
        expect(await page.evaluate(() => stones[0].x)).toBeLessThan(s.x);
        await advance(page, 90);
        expect(await page.evaluate(() => stones.length)).toBe(0);
    });

    test('three at most are in the air', async ({ page }) => {
        const r = await page.evaluate(() => [sling(), sling(), sling(), sling(), stones.length]);
        expect(r).toEqual([true, true, true, false, 3]);
    });

    test('holding Space goes on slinging, spaced out', async ({ page }) => {
        await page.keyboard.down('Space');
        await advance(page, 10);
        expect(await page.evaluate(() => stones.length)).toBe(1);
        await advance(page, 40);
        expect(await page.evaluate(() => stones.length)).toBe(3);
        await page.keyboard.up('Space');
        await advance(page, 120);
        expect(await page.evaluate(() => stones.length)).toBe(0);
    });

    test('a stone hits only the first thing it reaches', async ({ page }) => {
        const r = await page.evaluate(() => {
            // The further one is first in the list, and both can be reached in one step.
            for (const x of [500, 512]) addBeast('wolf', x, basket.y).speed = 0;
            sling();
            step(0.05);
            return [score, beasts.map((b) => b.x), stones.length];
        });
        expect(r).toEqual([100, [500], 0]);
    });

    test('a beast still off the board cannot be hit', async ({ page }) => {
        const r = await page.evaluate(() => {
            addBeast('wolf', -20, basket.y).speed = 0;
            stones.push({ x: 8, y: basket.y });
            for (let i = 0; i < 10; i++) step(1 / 60);
            return [score, beasts.length];
        });
        expect(r).toEqual([0, 1]);
    });

    test('one at the wrong height flies by', async ({ page }) => {
        const r = await page.evaluate(() => {
            addBeast('wolf', 400, basket.y - 40).speed = 0;
            sling();
            for (let i = 0; i < 90; i++) step(1 / 60);
            return [score, beasts.length];
        });
        expect(r).toEqual([0, 1]);
    });
});

test.describe('beasts', () => {
    test.beforeEach(({ page }) => start(page));

    test('drift to the right, a lion fastest and a bear slowest, and level without wind', async ({ page }) => {
        const r = await page.evaluate(() => {
            const all = ['bear', 'wolf', 'lion'].map((k, i) => addBeast(k, 60, 120 + i * 100));
            for (let i = 0; i < 60; i++) step(1 / 60);
            return all.map((b) => [b.x - 60, b.y]);
        });
        expect(r[0][0]).toBeGreaterThan(0);
        expect(r[1][0]).toBeGreaterThan(r[0][0]);
        expect(r[2][0]).toBeGreaterThan(r[1][0]);
        expect(r.map((b) => b[1])).toEqual([120, 220, 320]);
    });

    test('sway in the wind, but no further than it blows', async ({ page }) => {
        const r = await page.evaluate(() => {
            fold().sway = 20;
            const b = addBeast('wolf', 60, 200);
            b.speed = 0;
            const ys = [];
            for (let i = 0; i < 600; i++) { step(1 / 60); ys.push(b.y); }
            return [Math.min(...ys), Math.max(...ys)];
        });
        expect(r[0]).toBeCloseTo(180, 0);
        expect(r[1]).toBeCloseTo(220, 0);
    });

    for (const [kind, points] of [['wolf', 100], ['lion', 200]]) {
        test(`one stone drops a ${kind}, for ${points}, and it is off the count`, async ({ page }) => {
            const r = await page.evaluate((k) => {
                addBeast(k, 400, basket.y).speed = 0;
                step(0);
                const before = document.getElementById('left').textContent;
                sling();
                for (let i = 0; i < 40; i++) step(1 / 60);
                return [score, beasts.length, before - document.getElementById('left').textContent];
            }, kind);
            expect(r).toEqual([points, 0, 1]);
        });
    }

    test('a bear has two balloons, and each is worth 100', async ({ page }) => {
        const shot = () => page.evaluate(() => {
            sling();
            for (let i = 0; i < 40; i++) step(1 / 60);
            return [score, beasts.length];
        });
        await page.evaluate(() => { addBeast('bear', 400, basket.y).speed = 0; });
        expect(await shot()).toEqual([100, 1]);
        expect(await shot()).toEqual([200, 0]);
    });

    test('the last one goes on falling behind the card, but not behind a pause', async ({ page }) => {
        const r = await page.evaluate(() => {
            toCome = 0;
            sendHome(addBeast('wolf', 300, 200), 100);
            step(1 / 60);
            const ages = [effects[0].age];
            step(1 / 60);
            ages.push(effects[0].age);
            const then = state;
            state = 'paused';
            step(1 / 60);
            ages.push(effects[0].age);
            return [then, ages[1] > ages[0], ages[2] === ages[1]];
        });
        expect(r).toEqual(['cleared', true, true]);
    });

    test('one that reaches the fold costs a life', async ({ page }) => {
        const r = await page.evaluate(() => {
            addBeast('wolf', FOLD_X - 20, 100);
            for (let i = 0; i < 10; i++) step(1 / 60);
            return [lives, beasts.length, state];
        });
        expect(r).toEqual([2, 0, 'playing']);
    });
});

test.describe('rocks', () => {
    test.beforeEach(({ page }) => start(page));

    test('wolves and bears throw them, lions do not', async ({ page }) => {
        const r = await page.evaluate(() => ['wolf', 'bear', 'lion'].map((k) => {
            rocks.length = beasts.length = 0;
            const b = addBeast(k, 200, 100);
            b.throwIn = 0;
            step(1 / 60);
            const thrown = rocks.length;
            const x = thrown && rocks[0].x;
            step(1 / 60);
            return [thrown, !thrown || rocks[0].x > x];
        }));
        expect(r).toEqual([[1, true], [1, true], [0, true]]);
    });

    test('never from off the board, nor too near to dodge', async ({ page }) => {
        const r = await page.evaluate(() => [20, 480].map((x) => {
            rocks.length = beasts.length = 0;
            addBeast('wolf', x, 100).throwIn = 0;
            step(1 / 60);
            return rocks.length;
        }));
        expect(r).toEqual([0, 0]);
        // From the nearest a rock can be thrown, there is time to see it and ride clear.
        const time = await page.evaluate(() => (FOLD_X - THROW_UNTIL - KINDS.bear.w) / ROCK_SPEED);
        expect(time).toBeGreaterThan(0.35 + (24 + 7) / 185);
    });

    test('one that hits the basket costs a life, one that misses does not', async ({ page }) => {
        const r = await page.evaluate(() => [40, 0].map((off) => {
            addRock(540, basket.y + off);
            for (let i = 0; i < 40; i++) step(1 / 60);
            return [lives, rocks.length];
        }));
        expect(r).toEqual([[3, 0], [2, 0]]);
    });

    test('a stone knocks one out of the air for 25', async ({ page }) => {
        const r = await page.evaluate(() => {
            addRock(300, basket.y);
            sling();
            for (let i = 0; i < 40; i++) step(1 / 60);
            return [score, rocks.length, lives];
        });
        expect(r).toEqual([25, 0, 3]);
    });
});

test.describe('the boulder', () => {
    test.beforeEach(({ page }) => start(page));

    test('comes once, when half the beasts have', async ({ page }) => {
        const r = await page.evaluate(() => {
            const seen = [];
            toCome = 6; step(1 / 60); seen.push(boulder !== null);
            toCome = 5; step(1 / 60); seen.push(boulder !== null);
            boulder = null; step(1 / 60); seen.push(boulder !== null);
            return seen;
        });
        expect(r).toEqual([false, true, false]);
    });

    test('left alone it drifts away', async ({ page }) => {
        const r = await page.evaluate(() => {
            boulderSent = true;
            boulder = { x: 600, y: 236, falling: false };
            for (let i = 0; i < 120; i++) step(1 / 60);
            return [boulder, lives, score];
        });
        expect(r).toEqual([null, 3, 0]);
    });

    test('a stone brings it down on every beast below, for 200 each, and no others', async ({ page }) => {
        const r = await page.evaluate(() => {
            boulderSent = true;
            boulder = { x: 300, y: 236, falling: false };
            basket.y = 236;
            for (const [k, x, y] of [['wolf', 290, 300], ['bear', 320, 390], ['wolf', 300, 120], ['wolf', 180, 330]]) addBeast(k, x, y).speed = 0;
            sling();
            for (let i = 0; i < 150; i++) step(1 / 60);
            return [score, beasts.map((b) => [b.x, b.y]), boulder];
        });
        expect(r).toEqual([400, [[300, 120], [180, 330]], null]);
    });
});

test.describe('losing a life', () => {
    test.beforeEach(({ page }) => start(page));

    test('clears the sky, waits a moment, and starts from mid-rope', async ({ page }) => {
        const r = await page.evaluate(() => {
            basket.y = 100;
            addBeast('wolf', 200, 300); addRock(300, 300); sling();
            toCome = 3;
            loseLife('rock');
            const at = [lives, beasts.length, rocks.length, stones.length, toCome, sling()];
            keys.down = true;
            step(1 / 60);
            at.push(basket.y);
            keys.down = false;
            for (let i = 0; i < 90; i++) step(1 / 60);
            return [...at, basket.y, sling()];
        });
        expect(r).toEqual([2, 0, 0, 0, 3, false, 100, 240, true]);
    });

    test('two mishaps in one step cost one life', async ({ page }) => {
        const r = await page.evaluate(() => {
            addBeast('wolf', FOLD_X, 100);
            addRock(590, basket.y);
            step(1 / 60);
            step(1 / 60);
            return lives;
        });
        expect(r).toBe(2);
    });

    test('losing it to the last beast still ends the fold', async ({ page }) => {
        const r = await page.evaluate(() => {
            toCome = 0;
            boulderSent = true;
            addBeast('wolf', FOLD_X, 100);
            for (let i = 0; i < 100; i++) step(1 / 60);
            return [state, lives, score];
        });
        expect(r).toEqual(['cleared', 2, 500]); // no bonus for an unbroken watch
    });

    test('the third ends the game', async ({ page }) => {
        await page.evaluate(() => { lives = 1; score = 240; loseLife('fold'); });
        expect(await page.evaluate(() => [state, lives])).toEqual(['over', 0]);
        await expect(page.locator('#overlay-title')).toHaveText('Game Over');
        await expect(page.locator('#overlay-score')).toHaveText('240 pts');
        await expect(page.locator('#btn-start')).toHaveText('Try Again');
    });
});

test.describe('pause', () => {
    const now = (page) => page.evaluate(() => JSON.stringify([state, score, basket, beasts, rocks, stones, hurtFor, nextIn]));

    test('P stops everything and goes on from exactly the same place', async ({ page }) => {
        await page.evaluate(() => { startGame(3); });
        await advance(page, 300);
        await page.evaluate(() => sling());
        const before = await now(page);
        await page.keyboard.press('p');
        await expect(page.locator('#overlay-title')).toHaveText('Paused');
        await advance(page, 10);
        await page.keyboard.press('p');
        expect(await now(page)).toBe(before);
    });

    test('works in the moment after a life is lost', async ({ page }) => {
        await start(page);
        await page.evaluate(() => { loseLife('rock'); });
        await page.keyboard.press('p');
        await advance(page, 200);
        expect(await page.evaluate(() => [state, hurtFor > 1])).toEqual(['paused', true]);
    });

    test('does nothing once the game is over', async ({ page }) => {
        await start(page);
        await page.evaluate(() => endGame());
        await page.locator('#btn-start').focus();
        await page.keyboard.press('p');
        expect(await page.evaluate(() => state)).toBe('over');
    });
});
