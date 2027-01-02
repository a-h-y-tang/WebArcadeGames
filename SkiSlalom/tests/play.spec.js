// The rules: skiing, gates, trees, finishing a hill and the whole mountain.
const { test, expect } = require('@playwright/test');
const { open, start, advance } = require('./helpers');

const look = (page, source) => page.evaluate(source);

test.beforeEach(({ page }) => open(page));

test.describe('skiing', () => {
    test('a game begins at the top of hill 1 with three lives, standing still', async ({ page }) => {
        await page.keyboard.press('Space');
        expect(await look(page, () => [state, level, lives, score, skier.x, skier.y, skier.speed])).toEqual(['running', 1, 3, 0, 300, 0, 0]);
        await expect(page.locator('#gates')).toHaveText('0/12');
    });

    test('the skier gathers speed to 260, to 380 in a tuck, and a turn costs 70', async ({ page }) => {
        await start(page);
        await advance(page, 0.5);
        expect(await look(page, () => skier.speed)).toBeCloseTo(110, 0);
        await advance(page, 2);
        expect(await look(page, () => skier.speed)).toBe(260);
        await page.keyboard.down('ArrowDown');
        await advance(page, 1);
        expect(await look(page, () => skier.speed)).toBe(380);
        await page.keyboard.up('ArrowDown');
        await page.keyboard.down('ArrowLeft');
        await advance(page, 1);
        expect(await look(page, () => skier.speed)).toBe(190);
    });

    test('carving goes the way of the key, and no further than the netting', async ({ page }) => {
        await start(page);
        await page.keyboard.down('a');
        await advance(page, 0.5);
        expect(await look(page, () => skier.x)).toBeCloseTo(185, 0);
        await advance(page, 3);
        expect(await look(page, () => skier.x)).toBe(9);
        await page.keyboard.up('a');
        await page.keyboard.down('ArrowRight');
        await advance(page, 5);
        expect(await look(page, () => skier.x)).toBe(591);
    });

    test('both ways at once is straight on', async ({ page }) => {
        await start(page);
        await page.keyboard.down('ArrowLeft');
        await page.keyboard.down('ArrowRight');
        await advance(page, 0.5);
        expect(await look(page, () => skier.x)).toBe(300);
    });
});

test.describe('gates', () => {
    test('one skied through turns green and pays, more on later hills', async ({ page }) => {
        for (const [n, points] of [[1, 100], [5, 200]]) {
            await start(page, { n, gates: [{ x: 300, y: 50 }] });
            await advance(page, 1);
            expect(await look(page, () => [course.gates[0].state, score, tally.passed, tally.missed])).toEqual(['passed', points, 1, 0]);
        }
    });

    test('one missed is crossed out, pays nothing and costs two seconds', async ({ page }) => {
        await start(page, { gates: [{ x: 100, y: 50 }] });
        await advance(page, 1);
        expect(await look(page, () => [course.gates[0].state, score, tally.missed])).toEqual(['missed', 0, 1]);
        expect(await look(page, () => tally.time)).toBeCloseTo(3, 1);
        expect(await look(page, () => note.text)).toBe('Missed a gate: +2 s');
    });

    test('the poles themselves are the edge of a gate', async ({ page }) => {
        for (const [x, state] of [[360, 'passed'], [361, 'missed'], [240, 'passed'], [239, 'missed']]) {
            await start(page, { gates: [{ x, y: 50 }] });
            await advance(page, 1);
            expect(await look(page, () => course.gates[0].state), `gate at ${x}`).toBe(state);
        }
    });
});

test.describe('trees', () => {
    test('one hit costs a life and a second in the snow, and then the skier goes on', async ({ page }) => {
        await start(page, { trees: [{ x: 305, y: 80 }] });
        await advance(page, 1);
        const fallen = await look(page, () => ({ lives, speed: skier.speed, y: skier.y, down: skier.down }));
        expect(fallen).toMatchObject({ lives: 2, speed: 0 });
        expect(fallen.down).toBeGreaterThan(0);
        await page.keyboard.down('ArrowRight');
        await advance(page, 0.3);
        expect(await look(page, () => [skier.x, skier.y])).toEqual([300, fallen.y]);
        await advance(page, 1.5);
        expect(await look(page, () => [skier.y > 120, skier.x > 300, lives])).toEqual([true, true, 2]);
    });

    test('a thicket takes one life, not one for each tree', async ({ page }) => {
        await start(page, { trees: [80, 112, 144].map((y) => ({ x: 300, y })) });
        await advance(page, 3);
        expect(await look(page, () => [lives, skier.y > 200])).toEqual([2, true]);
    });

    test('after that the trees are hard again', async ({ page }) => {
        await start(page, { trees: [80, 500].map((y) => ({ x: 300, y })) });
        await advance(page, 5);
        expect(await look(page, () => lives)).toBe(1);
    });

    test('one well to the side is skied past', async ({ page }) => {
        await start(page, { trees: [{ x: 322, y: 80 }] });
        await advance(page, 2);
        expect(await look(page, () => lives)).toBe(3);
    });

    test('the third fall ends the game', async ({ page }) => {
        await start(page, { n: 4, trees: [{ x: 300, y: 80 }] });
        await look(page, () => { lives = 1; score = 700; });
        await advance(page, 1);
        expect(await look(page, () => [state, won, lives])).toEqual(['over', false, 0]);
        await expect(page.locator('#overlay-title')).toHaveText('Wipe Out');
        await expect(page.locator('#overlay-score')).toHaveText('700 pts');
        await expect(page.locator('#btn-start')).toHaveText('Ski Again');
    });
});

test.describe('the finish', () => {
    /** Puts the skier just short of the line after this many seconds and misses. */
    const nearEnd = (page, time, missed = 0) => page.evaluate(([t, m]) => {
        skier.y = course.length - 1;
        skier.speed = 260;
        tally.time = t;
        tally.missed = m;
        step(1 / 120);
    }, [time, missed]);

    test('pays 500, 25 for each second under par, and 300 for no gate missed', async ({ page }) => {
        await start(page);
        const par = await look(page, () => course.par);
        await nearEnd(page, par - 4);
        expect(await look(page, () => [state, score])).toEqual(['cleared', 900]);
        await expect(page.locator('#overlay-goal')).toContainText('500');
        await expect(page.locator('#overlay-goal')).toContainText('300');
        await start(page);
        await nearEnd(page, par + 10, 1);
        expect(await look(page, () => score)).toBe(500);
    });

    test('gives a life back, up to five, and opens the next hill', async ({ page }) => {
        for (const [before, after] of [[2, 3], [5, 5]]) {
            await start(page);
            await look(page, before === 2 ? () => { lives = 2; } : () => { lives = 5; });
            await nearEnd(page, 20);
            expect(await look(page, () => lives)).toBe(after);
        }
        await page.waitForTimeout(600);
        await page.keyboard.press('Space');
        expect(await look(page, () => [state, level, skier.y, skier.speed, tally])).toEqual(
            ['running', 2, 0, 0, { passed: 0, missed: 0, time: 0 }],
        );
        expect(await look(page, () => score)).toBeGreaterThan(0);
        expect(await look(page, () => localStorage.getItem('ski-slalom-reached'))).toBe('2');
    });

    test('of the last hill wins the game', async ({ page }) => {
        await start(page, { n: 12 });
        await nearEnd(page, 99, 1);
        expect(await look(page, () => [state, won])).toEqual(['over', true]);
        await expect(page.locator('#overlay-title')).toHaveText('Home from the hills!');
    });
});

test.describe('the picture', () => {
    for (const n of [1, 2, 3, 4]) {
        test(`is drawn without changing the game, in the light of hill ${n}`, async ({ page }) => {
            const errors = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await start(page, { n, gates: ['ahead', 'passed', 'missed'].map((s, i) => ({ x: 300, y: 40 + i * 60, state: s })), trees: [{ x: 200, y: 60 }] });
            const [before, after] = await look(page, () => {
                const snap = () => JSON.stringify([state, score, lives, skier, course, tally]);
                const was = snap();
                draw();
                skier.down = 1;
                draw();
                skier.down = 0;
                skier.y = course.length;
                draw();
                skier.y = 0;
                return [was, snap()];
            });
            expect(after).toBe(before);
            expect(errors).toEqual([]);
        });
    }
});
