// The menu, the saved game, the top five and the keyboard.
const { test, expect } = require('@playwright/test');
const { KEYS, FIVE, SETTLE, open, lose, stored, read } = require('./helpers');

const title = (page) => page.locator('#overlay-title');
const rows = (page) => page.locator('#scores tbody tr');

test.describe('choosing a place', () => {
    test('every place is open from the start, by button or by arrow key', async ({ page }) => {
        await open(page);
        await expect(page.locator('#pick-name')).toHaveText('1. Bethlehem');
        await page.locator('#btn-next').click();
        await expect(page.locator('#pick-name')).toContainText('2. ');
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('ArrowLeft'); // round the end
        await expect(page.locator('#pick-name')).toContainText('12. ');
        await page.keyboard.press('Space');
        expect(await read(page, () => [state, place])).toEqual(['running', 12]);
        await expect(page.locator('#wave-name')).toContainText(await read(page, () => PLACES[11].name));
    });

    test('a place once kept is ticked on the menu, and the next is offered', async ({ page }) => {
        await open(page);
        await page.locator('#btn-start').click();
        await read(page, () => { wave = MAX_WAVES; waveActive = true; step(0.02); });
        await expect(title(page)).toHaveText('The harvest is home');
        await page.waitForTimeout(SETTLE);
        await page.locator('#btn-home').click();
        await expect(page.locator('#pick-name')).toContainText('2. ');
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-note')).toContainText('Kept');
        expect(await stored(page, KEYS.kept)).toEqual([1]);
    });
});

test.describe('a game saved between waves', () => {
    /** Two towers, one of them raised, and wave 1 behind us. */
    const playAWave = (page) => read(page, () => {
        startGame(3);
        gold = 500;
        const spots = [];
        for (let r = 1; r < 14; r++) for (let c = 1; c < 19; c++) if (isBuildable(c, r)) spots.push([c, r]);
        placeTower(...spots[0], 'cannon');
        placeTower(...spots[9], 'frost');
        upgradeTower(...spots[9]);
        startWave();
        spawnQueue.length = 0;
        step(0.02);
        lives = 17;
        placeTower(...spots[20], 'arrow');
        return { place, wave, gold, lives, score, towers: towers.map((t) => [t.col, t.row, t.type, t.level]) };
    });
    const now = (page) => read(page, () => (
        { place, wave, gold, lives, score, towers: towers.map((t) => [t.col, t.row, t.type, t.level]) }));

    test('goes on after the page is closed', async ({ page }) => {
        await open(page);
        const before = await playAWave(page);
        expect(before.wave).toBe(2);
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText(/Go on.*wave 2/);
        await page.keyboard.press('Space');
        expect(await read(page, () => [state, waveActive])).toEqual(['running', false]);
        expect(await now(page)).toEqual(before);
    });

    test('closing in the middle of a wave goes back to the start of that wave', async ({ page }) => {
        await open(page);
        const before = await playAWave(page);
        await read(page, () => { startWave(); for (let i = 0; i < 200; i++) step(0.02); lives = 3; gold = 1; });
        await page.reload();
        await page.locator('#btn-start').click();
        expect(await now(page)).toEqual(before);
    });

    test('can be left from the pause screen and taken up again', async ({ page }) => {
        await open(page);
        const before = await playAWave(page);
        await page.keyboard.press('p');
        await page.locator('#btn-home').click();
        await expect(title(page)).toHaveText('Tower Defense');
        await page.locator('#btn-start').click();
        expect(await now(page)).toEqual(before);
    });

    test('is gone once the game is lost', async ({ page }) => {
        await open(page);
        await playAWave(page);
        await lose(page, 50);
        expect(await page.evaluate((k) => localStorage.getItem(k), KEYS.save)).toBeNull();
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Start Game');
    });

    test('an untouched game is not worth saving', async ({ page }) => {
        await open(page);
        await page.locator('#btn-start').click();
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Start Game');
    });

    test('starting another asks first', async ({ page }) => {
        await open(page);
        const before = await playAWave(page);
        await page.reload();
        await page.locator('#btn-new').click();
        await expect(title(page)).toHaveText('Start afresh?');
        await page.locator('#btn-home').click(); // no
        await page.locator('#btn-start').click();
        expect(await now(page)).toEqual(before);
        await page.keyboard.press('p');
        await page.locator('#btn-home').click();
        await page.locator('#btn-next').click();
        const picked = await page.locator('#pick-name').textContent();
        await page.locator('#btn-new').click();
        await page.locator('#btn-start').click(); // yes
        const after = await now(page);
        expect([after.wave, after.towers, after.gold]).toEqual([1, [], 100]);
        expect(picked).toContain(`${after.place}. `);
    });

    for (const [what, save] of Object.entries({
        'not JSON': '{oops',
        'the wrong shape': '[1,2,3]',
        'a place that does not exist': { place: 40, wave: 2, gold: 1, lives: 1, score: 1, towers: [] },
        'a wave that does not exist': { place: 1, wave: 21, gold: 1, lives: 1, score: 1, towers: [] },
        'no lives': { place: 1, wave: 2, gold: 1, lives: 0, score: 1, towers: [] },
        'a tower on the road': { place: 1, wave: 2, gold: 1, lives: 1, score: 1, towers: [[4, 4, 'arrow', 1]] },
        'two towers on one cell': { place: 1, wave: 2, gold: 1, lives: 1, score: 1, towers: [[0, 0, 'arrow', 1], [0, 0, 'arrow', 1]] },
        'an unknown tower': { place: 1, wave: 2, gold: 1, lives: 1, score: 1, towers: [[0, 0, 'toString', 1]] },
        'a level too high': { place: 1, wave: 2, gold: 1, lives: 1, score: 1, towers: [[0, 0, 'arrow', 9]] },
    })) {
        test(`a damaged save is passed over: ${what}`, async ({ page }) => {
            await open(page, { [KEYS.save]: save });
            await expect(page.locator('#btn-start')).toHaveText('Start Game');
            await page.keyboard.press('Space');
            expect(await read(page, () => [state, wave, gold, towers.length])).toEqual(['running', 1, 100, 0]);
        });
    }
});

test.describe('restarting', () => {
    test('R asks before it throws away a game', async ({ page }) => {
        await open(page);
        await page.keyboard.press('Space');
        await read(page, () => { placeTower(0, 0, 'arrow'); });
        await page.keyboard.press('r');
        await expect(title(page)).toHaveText('Start afresh?');
        await page.locator('#btn-home').click(); // no: back to the game, paused
        await expect(title(page)).toHaveText('Paused');
        expect(await read(page, () => towers.length)).toBe(1);
        await page.keyboard.press('r');
        await page.keyboard.press('Space'); // yes
        expect(await read(page, () => [state, towers.length, gold])).toEqual(['running', 0, 100]);
    });

    test('Ctrl+R and Ctrl+F are left to the browser', async ({ page }) => {
        await open(page);
        await page.keyboard.press('Space');
        const blocked = await read(page, () => {
            placeTower(0, 0, 'arrow');
            return ['r', 'f', 'p'].map((key) => !document.body.dispatchEvent(
                new KeyboardEvent('keydown', { key, code: `Key${key.toUpperCase()}`, ctrlKey: true, bubbles: true, cancelable: true })));
        });
        expect(blocked).toEqual([false, false, false]);
        expect(await read(page, () => [state, towers.length, speedMult])).toEqual(['running', 1, 1]);
    });
});

test.describe('the top five', () => {
    test('can be seen from the home screen, best first', async ({ page }) => {
        await open(page, { [KEYS.scores]: [...FIVE].reverse() });
        await page.locator('#btn-scores').click();
        await expect(rows(page)).toHaveCount(5);
        await expect(rows(page).first()).toContainText('Friend 1');
        await expect(rows(page).first()).toContainText('500');
        await expect(rows(page).first()).toContainText('Bethlehem');
        await page.locator('#btn-home').click();
        await expect(title(page)).toHaveText('Tower Defense');
    });

    test('says so when it is empty', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
    });

    test('a score that makes the list is signed', async ({ page }) => {
        await open(page, { [KEYS.scores]: FIVE });
        await read(page, () => startGame(4));
        await lose(page, 350);
        await expect(page.locator('#name-form')).toBeVisible();
        await page.locator('#name-input').fill(' Ruth   Moab');
        await page.keyboard.press('Enter');
        const list = await stored(page, KEYS.scores);
        expect(list.map((s) => s.score)).toEqual([500, 400, 350, 300, 200]);
        expect(list[2]).toEqual({ name: 'Ruth Moab', score: 350, place: 4 });
        await expect(page.locator('#scores .mine')).toContainText('Ruth Moab');
    });

    test('typing a name plays nothing', async ({ page }) => {
        await open(page);
        await page.keyboard.press('Space');
        await lose(page, 99);
        await page.locator('#name-input').focus();
        await page.keyboard.type('Pfr 123');
        await expect(page.locator('#name-input')).toHaveValue('Pfr 123');
        expect(await read(page, () => [state, speedMult, selectedType])).toEqual(['over', 1, 'arrow']);
    });

    test('a score that does not make it asks for no name', async ({ page }) => {
        await open(page, { [KEYS.scores]: FIVE });
        await read(page, () => startGame(1));
        await lose(page, 100); // level with the fifth, who came first
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(rows(page)).toHaveCount(5);
        expect(await stored(page, KEYS.scores)).toEqual(FIVE);
    });

    test('no score, no name', async ({ page }) => {
        await open(page);
        await page.keyboard.press('Space');
        await lose(page, 0);
        await expect(page.locator('#name-form')).toBeHidden();
    });

    test('a score left unsigned is kept under the last name used', async ({ page }) => {
        await open(page, { [KEYS.name]: 'Boaz' });
        await read(page, () => startGame(1));
        await lose(page, 77);
        await expect(page.locator('#name-input')).toHaveValue('Boaz');
        await page.locator('#btn-start').click(); // straight on to another game
        expect(await stored(page, KEYS.scores)).toEqual([{ name: 'Boaz', score: 77, place: 1 }]);
        await lose(page, 88);
        await page.reload(); // or off the page
        expect((await stored(page, KEYS.scores)).map((s) => s.score)).toEqual([88, 77]);
    });

    test('a name is shown as text, whatever it says', async ({ page }) => {
        await open(page, { [KEYS.scores]: [{ name: '<img src=x>', score: 5, place: 1 }] });
        await page.locator('#btn-scores').click();
        await expect(rows(page)).toContainText('<img src=x>');
        await expect(page.locator('#scores img')).toHaveCount(0);
    });

    test('a damaged list is passed over', async ({ page }) => {
        await open(page, { [KEYS.scores]: [null, { name: 'A' }, { name: 'B', score: -1, place: 1 }, { name: 'C', score: 9, place: 99 }, { name: 'D', score: 9, place: 1 }] });
        await page.locator('#btn-scores').click();
        await expect(rows(page)).toHaveCount(1);
    });

    test('the best score of the old game still shows', async ({ page }) => {
        await open(page, { [KEYS.oldBest]: '4242' });
        await expect(page.locator('#best')).toHaveText('4242');
    });

    test('works for as long as the page is open when nothing can be stored', async ({ page }) => {
        await page.addInitScript(() => {
            Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
        });
        await open(page);
        await page.keyboard.press('Space');
        await lose(page, 60);
        await page.locator('#name-input').fill('Naomi');
        await page.keyboard.press('Enter');
        await expect(rows(page)).toContainText(['Naomi']);
    });
});

test.describe('without a mouse', () => {
    test('the arrow keys aim and Enter builds, then upgrades', async ({ page }) => {
        await open(page);
        await page.keyboard.press('Space');
        await page.keyboard.press('ArrowRight'); // the first press shows the mark
        const at = await read(page, () => ({ ...hover }));
        expect(await read(page, ({ col, row }) => inGrid(col, row), at)).toBe(true);
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('ArrowDown');
        expect(await read(page, () => ({ ...hover }))).toEqual({ col: at.col + 1, row: at.row + 1 });
        await read(page, () => { hover.col = 1; hover.row = 1; });
        await page.keyboard.press('Enter');
        await page.keyboard.press('Enter');
        expect(await read(page, () => towers.map((t) => [t.col, t.row, t.level]))).toEqual([[1, 1, 2]]);
    });

    test('the mark stops at the edge of the map', async ({ page }) => {
        await open(page);
        await page.keyboard.press('Space');
        for (let i = 0; i < 25; i++) await page.keyboard.press('ArrowLeft');
        expect(await read(page, () => hover.col)).toBe(0);
    });

    test('Space sends the wave even after a button has been clicked', async ({ page }) => {
        await open(page);
        await page.keyboard.press('Space');
        await page.locator('#tower-cannon').click();
        await page.keyboard.press('Space');
        expect(await read(page, () => [waveActive, selectedType])).toEqual([true, 'cannon']);
    });
});

test('presses left over from play do not skip the result', async ({ page }) => {
    await open(page);
    await page.keyboard.press('Space');
    await read(page, () => { lives = 1; score = 9; spawnCreep({ dist: pathLength - 1, speed: 50, hp: 9 }); step(0.1); });
    await page.keyboard.press('Space');
    expect(await read(page, () => state)).toBe('over');
});

test('the menu fits, and every part of it can be reached, in a small window', async ({ page }) => {
    await open(page, { [KEYS.scores]: FIVE });
    for (const size of [{ width: 320, height: 480 }, { width: 568, height: 320 }, { width: 1280, height: 720 }]) {
        await page.setViewportSize(size);
        await page.waitForTimeout(150);
        const m = await read(page, () => ({ w: document.documentElement.scrollWidth, card: document.querySelector('.card').getBoundingClientRect().toJSON() }));
        expect(m.w).toBeLessThanOrEqual(size.width);
        expect(m.card.left).toBeGreaterThanOrEqual(0);
        expect(m.card.right).toBeLessThanOrEqual(size.width);
        await page.locator('#btn-scores').scrollIntoViewIfNeeded();
        await expect(page.locator('#btn-scores')).toBeInViewport();
    }
});

test('the pause screen says the game is saved only when it is', async ({ page }) => {
    await open(page);
    await page.keyboard.press('Space');
    await page.keyboard.press('p');
    await expect(page.locator('#overlay-goal')).toHaveText('');
    await page.keyboard.press('p');
    await read(page, () => { placeTower(0, 0, 'arrow'); });
    await page.keyboard.press('p');
    await expect(page.locator('#overlay-goal')).toContainText('saved');
});

test('the buttons stay on one line each, and on the page, at every width', async ({ page }) => {
    await open(page);
    await page.keyboard.press('Space');
    await expect(page.locator('.help')).toContainText('Enter');
    for (const width of [1280, 900, 760, 660, 621, 620, 480, 360, 320]) {
        await page.setViewportSize({ width, height: 800 });
        await page.waitForTimeout(100);
        const m = await read(page, () => ({
            page: document.documentElement.scrollWidth,
            bottom: document.querySelector('.game').getBoundingClientRect().bottom,
            labels: [...document.querySelectorAll('.tower-btn span')].map((s) => s.getBoundingClientRect().height),
            right: Math.max(...[...document.querySelectorAll('.palette button')].map((b) => b.getBoundingClientRect().right)),
        }));
        expect(m.page, `${width}`).toBeLessThanOrEqual(width);
        expect(m.right, `${width}`).toBeLessThanOrEqual(width);
        expect(m.bottom, `${width}`).toBeLessThanOrEqual(800);
        for (const h of m.labels) expect(h, `${width}`).toBeLessThan(28);
    }
});
