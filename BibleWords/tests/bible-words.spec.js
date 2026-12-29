// The game as it is played on a computer: keyboard, mouse, menus and storage.
const { test, expect } = require('@playwright/test');
const { GAME_URL, KEYS, open, begin, guess, miss, goOn, five } = require('./helpers');

const title = (page) => page.locator('#overlay-title');
const overlay = (page) => page.locator('#overlay');
const tile = (page, row, col) => page.locator('#grid .row').nth(row).locator('.tile').nth(col);
const saved = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);

test.afterEach(async ({ page }) => { expect(page.gameErrors || []).toEqual([]); });

test.describe('menu', () => {
    test('has the right name, and starts by button, Space or Enter', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('Bible Words');
        await expect(title(page)).toHaveText('Bible Words');
        for (const start of [() => page.locator('#btn-start').click(), () => page.keyboard.press(' '), () => page.keyboard.press('Enter')]) {
            await page.reload();
            await start();
            await expect(overlay(page)).toBeHidden();
            await expect(page.locator('#scroll-name')).toContainText('In the Beginning');
        }
    });

    test('offers only the scrolls that have been reached', async ({ page }) => {
        await open(page, { [KEYS.reached]: '3' });
        await expect(page.locator('#pick-name')).toContainText('The Family of Abraham');
        await expect(page.locator('#btn-forward')).toHaveAttribute('aria-disabled', 'true');
        await page.locator('#btn-forward').click({ force: true });
        await expect(page.locator('#pick-name')).toContainText('The Family of Abraham');
        await page.locator('#btn-back').click();
        await expect(page.locator('#pick-name')).toContainText('The Ark and the Rainbow');
        await page.locator('#btn-start').click();
        await expect(page.locator('#scroll-name')).toContainText('The Ark and the Rainbow');
    });

    test('has no picker before a second scroll is reached', async ({ page }) => {
        await open(page);
        await expect(page.locator('#picker')).toBeHidden();
    });
});

test.describe('playing', () => {
    test.beforeEach(async ({ page }) => { await open(page); await begin(page); });

    test('letters, Backspace and Enter work from the keyboard', async ({ page }) => {
        await page.keyboard.type('NIGHX');
        await page.keyboard.press('Backspace');
        await page.keyboard.type('t');
        await expect(tile(page, 0, 4)).toHaveText('T');
        await page.keyboard.press('Enter');
        await expect(tile(page, 0, 0)).toHaveClass(/absent/);
        await expect(tile(page, 0, 1)).toHaveClass(/correct/);
        await expect(page.locator('#grid .row').first()).toHaveAttribute('aria-label', /N not in the word, I in place/);
        await expect(page.locator('.key[data-key="n"]')).toHaveClass(/absent/);
        await expect(page.locator('.key[data-key="n"]')).toHaveAttribute('aria-label', 'N, not in the word');
    });

    test('the keys on the screen work with a mouse, and do not take Enter from the keyboard', async ({ page }) => {
        for (const k of 'light') await page.locator(`.key[data-key="${k}"]`).click();
        await page.keyboard.press('Enter');
        await expect(page.locator('#told')).toBeVisible();
        expect(await page.evaluate(() => game.guesses.length)).toBe(1);
    });

    test('the keys on the screen work with Tab and Enter, once', async ({ page }) => {
        await page.locator('.key[data-key="q"]').focus();
        await page.keyboard.press('Enter');
        expect(await page.evaluate(() => game.current)).toBe('q');
    });

    test('a short or unknown word says so and keeps the letters', async ({ page }) => {
        await guess(page, 'lig');
        await expect(page.locator('#message')).toHaveText('Not enough letters');
        await guess(page, 'zz');
        await expect(page.locator('#message')).toHaveText('LIGZZ is not in the word list');
        await expect(tile(page, 0, 0)).toHaveText('L');
        await page.keyboard.press('Backspace');
        await expect(page.locator('#message')).toHaveText('');
    });

    test('browser shortcuts type nothing', async ({ page }) => {
        await page.keyboard.press('Control+b');
        await page.keyboard.press('Alt+x');
        expect(await page.evaluate(() => game.current)).toBe('');
    });

    test('Enter pressed the moment the menu closes still counts', async ({ page }) => {
        const n = await page.evaluate(() => {
            showMenu();
            document.querySelector('#btn-continue').click();
            game.current = 'right';
            (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
            return game.guesses.length;
        });
        expect(n).toBe(1);
    });

    test('a held Enter sends one guess', async ({ page }) => {
        await page.keyboard.type('right');
        await page.keyboard.down('Enter');
        await page.keyboard.type('light');
        await page.keyboard.down('Enter'); // a repeat, as it was never let go
        expect(await page.evaluate(() => [game.guesses.length, game.current])).toEqual([1, 'light']);
        await page.keyboard.up('Enter');
    });

    test('the verse is shown with its word left out', async ({ page }) => {
        await page.locator('#btn-hint').click();
        await expect(page.locator('#hint-verse')).toContainText('And God said, Let there be');
        await expect(page.locator('#hint-verse')).not.toContainText(/light/i);
        await expect(page.locator('#btn-hint')).toBeHidden();
    });

    test('? asks for the verse too', async ({ page }) => {
        await page.keyboard.press('?');
        await expect(page.locator('#hint-verse')).toBeVisible();
    });

    test('a word found shows its verse, the points and the next word', async ({ page }) => {
        await guess(page, 'light');
        const told = page.locator('#told');
        await expect(told).toContainText('LIGHT');
        await expect(told).toContainText('Let there be light: and there was light.');
        await expect(told).toContainText('Genesis 1:3');
        await expect(told).toContainText('600');
        await expect(page.locator('#score')).toHaveText('600');
        await expect(page.locator('#keyboard')).toBeHidden();
        await page.locator('#btn-next').click();
        await expect(page.locator('#word')).toHaveText('2/3');
        await expect(tile(page, 0, 0)).toHaveText('');
        await expect(page.locator('#keyboard')).toBeVisible();
    });

    test('a word missed is told, and a lamp goes out', async ({ page }) => {
        await miss(page);
        await expect(page.locator('#told')).toContainText('LIGHT');
        await expect(page.locator('#lamps')).toHaveAttribute('aria-label', '2 of 3');
        await expect(page.locator('#lamps .lit')).toHaveCount(2);
    });

    test('Escape opens the menu, and the game goes on where it was', async ({ page }) => {
        await guess(page, 'right');
        await page.keyboard.type('ni');
        await page.keyboard.press('Escape');
        await expect(overlay(page)).toBeVisible();
        await page.keyboard.type('x'); // nothing is typed behind the menu
        await page.locator('#btn-continue').click();
        await expect(overlay(page)).toBeHidden();
        expect(await page.evaluate(() => [game.guesses.length, game.current])).toEqual([1, 'ni']);
    });

    test('a guess is read out', async ({ page }) => {
        await guess(page, 'right');
        await expect(page.locator('#live')).toContainText('R not in the word');
    });
});

test.describe('coming back later', () => {
    test('a reload keeps the guesses, the lamps, the points and the verse', async ({ page }) => {
        await open(page);
        await begin(page);
        await miss(page);
        await goOn(page);
        await page.keyboard.press('?');
        await guess(page, 'heart');
        await page.reload();
        await expect(page.locator('#btn-continue')).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(page.locator('#word')).toHaveText('2/3');
        await expect(page.locator('#lamps')).toHaveAttribute('aria-label', '2 of 3');
        await expect(tile(page, 0, 0)).toHaveText('H');
        await expect(page.locator('#hint-verse')).toBeVisible();
        await guess(page, 'earth');
        await expect(page.locator('#score')).toHaveText('250');
    });

    test('a reload after a word is over neither pays twice nor offers it again', async ({ page }) => {
        await open(page);
        await begin(page);
        await guess(page, 'light');
        await page.reload();
        await page.locator('#btn-continue').click();
        await expect(page.locator('#told')).toContainText('LIGHT');
        await expect(page.locator('#score')).toHaveText('600');
        await goOn(page);
        await expect(page.locator('#word')).toHaveText('2/3');
        await expect(page.locator('#streak')).toHaveText('1');
    });

    test('a new game over an old one asks first', async ({ page }) => {
        await open(page);
        await begin(page);
        await guess(page, 'light');
        await page.keyboard.press('Escape');
        await page.locator('#btn-start').click();
        await expect(overlay(page)).toBeVisible();
        await expect(page.locator('#overlay-sub')).toContainText('600 points');
        await page.locator('#btn-start').click();
        await expect(overlay(page)).toBeHidden();
        await expect(page.locator('#score')).toHaveText('0');
    });

    for (const [what, value] of [
        ['nonsense', '{oops'],
        ['null', 'null'],
        ['a scroll that is not there', { phase: 'guess', scroll: 99, index: 0, words: ['light', 'earth', 'night'], guesses: [], lamps: 3, score: 0 }],
        ['words of another scroll', { phase: 'guess', scroll: 2, index: 0, words: ['light', 'earth', 'night'], guesses: [], lamps: 3, score: 0 }],
        ['a guess that is not a word', { phase: 'guess', scroll: 0, index: 0, words: ['light', 'earth', 'night'], guesses: ['<b>x'], lamps: 3, score: 0 }],
        ['too many lamps', { phase: 'guess', scroll: 0, index: 0, words: ['light', 'earth', 'night'], guesses: [], lamps: 50, score: 0 }],
        ['a finished word still open', { phase: 'guess', scroll: 0, index: 0, words: ['light', 'earth', 'night'], guesses: ['light'], lamps: 3, score: 0 }],
    ]) {
        test(`a damaged save (${what}) is put aside`, async ({ page }) => {
            await open(page, { [KEYS.save]: value });
            await expect(page.locator('#btn-continue')).toBeHidden();
            await page.locator('#btn-start').click();
            await guess(page, 'moldy');
            expect(await page.evaluate(() => game.guesses.length)).toBe(1);
        });
    }
});

test('a save without a typed row can still be typed into', async ({ page }) => {
    await open(page, { [KEYS.save]: { phase: 'guess', scroll: 0, index: 0, words: ['light', 'earth', 'night'], guesses: [], lamps: 3, score: 0, current: null } });
    await page.locator('#btn-continue').click();
    await guess(page, 'moldy');
    expect(await page.evaluate(() => game.guesses.length)).toBe(1);
});

test('the menu offers the scroll the game in hand has come to', async ({ page }) => {
    await open(page);
    await begin(page);
    for (const w of ['light', 'earth', 'night']) { await guess(page, w); await goOn(page); }
    await page.keyboard.press('Escape');
    await expect(page.locator('#pick-name')).toContainText('The Ark and the Rainbow');
});

test.describe('high scores', () => {
    /** Finds one word, then loses all three lamps. */
    async function lose(page) {
        await begin(page);
        await guess(page, 'light');
        await goOn(page);
        await miss(page); await goOn(page);
        await miss(page); await goOn(page);
        await miss(page); await goOn(page);
        await expect(title(page)).toHaveText('The lamps are out');
    }
    const SCORE = 600 + 100; // the word, and the one lamp left at the end of the scroll

    test('a top five score asks for a name, and is kept and shown from the menu', async ({ page }) => {
        await open(page);
        await lose(page);
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Ruth');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toContainText('Ruth');
        expect(await saved(page, KEYS.scores)).toEqual([{ name: 'Ruth', score: SCORE, scroll: 2 }]);
        await page.reload();
        await expect(page.locator('#best')).toHaveText(String(SCORE));
        await expect(page.locator('#btn-continue')).toBeHidden();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
        await expect(page.locator('#scores tbody tr')).toContainText(/1\s*Ruth\s*700\s*2/);
    });

    test('the last name is offered again', async ({ page }) => {
        await open(page, { [KEYS.name]: 'Boaz' });
        await lose(page);
        await expect(page.locator('#name-input')).toHaveValue('Boaz');
    });

    test('the list never holds more than five, and the lowest drops out', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await lose(page);
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').click();
        const list = await saved(page, KEYS.scores);
        expect(list.map((s) => s.name)).toEqual(['Player 1', 'Player 2', 'Player 3', 'Ruth', 'Player 4']);
    });

    test('a score outside the top five asks for nothing', async ({ page }) => {
        await open(page, { [KEYS.scores]: five.map((s) => ({ ...s, score: s.score + 5000 })) });
        await lose(page);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#btn-start')).toBeFocused();
    });

    test('leaving without saving still keeps the score, once', async ({ page }) => {
        await open(page);
        await lose(page);
        await page.locator('#btn-home').click();
        expect(await saved(page, KEYS.scores)).toEqual([{ name: 'Friend', score: SCORE, scroll: 2 }]);
        await page.locator('#btn-start').click();
        await expect(overlay(page)).toBeHidden();
        expect(await saved(page, KEYS.scores)).toHaveLength(1);
    });

    test('closing the page before saving loses nothing', async ({ page }) => {
        await open(page);
        await lose(page);
        await page.reload();
        await page.locator('#btn-continue').click();
        await goOn(page);
        await expect(page.locator('#name-form')).toBeVisible();
        await page.keyboard.press('Enter');
        expect(await saved(page, KEYS.scores)).toHaveLength(1);
    });

    test('names are shown as plain text and cut to twelve letters', async ({ page }) => {
        await open(page, { [KEYS.scores]: [{ name: '<img src=x onerror=boom()>', score: 50, scroll: 1 }] });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody')).toContainText('<img src=x o');
        await expect(page.locator('#scores img')).toHaveCount(0);
    });

    test('damaged scores are left out', async ({ page }) => {
        await open(page, { [KEYS.scores]: [null, { name: 'A' }, { name: 'B', score: 'x', scroll: 1 }, { name: 'C', score: 10, scroll: 1 }], [KEYS.longest]: 'abc' });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
        await expect(page.locator('#overlay-sub')).not.toContainText('NaN');
    });

    test('with no scores yet the list says so', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.keyboard.press('Escape');
        await expect(title(page)).toHaveText('Bible Words');
    });

    test('an old longest streak is kept', async ({ page }) => {
        await open(page, { [KEYS.longest]: '17', [KEYS.streak]: '4' });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('17');
        await begin(page);
        await guess(page, 'light');
        await expect(page.locator('#streak')).toHaveText('5');
    });
});

test('the verse, the points and the lamps wait until the tiles have turned', async ({ page }) => {
    await open(page, {}, 'no-preference');
    await begin(page);
    await guess(page, 'light');
    await expect(page.locator('#told')).toBeHidden();
    await expect(page.locator('#score')).toHaveText('0');
    await page.keyboard.press('Enter'); // too early to go on
    await expect(page.locator('#told')).toBeVisible();
    await expect(page.locator('#score')).toHaveText('600');
});

test('finishing the twelfth scroll is a win', async ({ page }) => {
    await open(page);
    await begin(page, ['faith', 'grace', 'alpha'], 11);
    for (const w of ['faith', 'grace', 'alpha']) { await guess(page, w); await goOn(page); }
    await expect(title(page)).toHaveText('All twelve scrolls!');
    await expect(page.locator('#name-form')).toBeVisible();
});

test('the game can be played with storage blocked', async ({ page }) => {
    page.gameErrors = [];
    page.on('pageerror', (e) => page.gameErrors.push(e.message));
    await page.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('no', 'SecurityError'); } });
    });
    await page.goto(GAME_URL);
    await begin(page);
    await guess(page, 'light');
    await goOn(page);
    await expect(page.locator('#word')).toHaveText('2/3');
});

for (const [width, height] of [[1280, 720], [1920, 1080], [800, 600], [320, 568], [390, 844], [568, 320], [844, 390], [768, 1024]]) {
    test(`everything fits a ${width}x${height} window`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await open(page, { [KEYS.reached]: '6' });
        await expect(page.locator('#btn-start')).toBeInViewport({ ratio: 1 });
        const inside = async (what) => {
            const out = await page.evaluate(() => {
                const bad = [...document.querySelectorAll('.hud *, #scroll-name, .tile, .key, #btn-hint, #hint-verse, #told, #btn-next')]
                    .filter((e) => e.offsetWidth > 0)
                    .filter((e) => { const r = e.getBoundingClientRect(); return r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5; })
                    .map((e) => e.id || e.className || e.tagName);
                const told = document.querySelector('#told');
                if (told.scrollHeight > told.clientHeight + 1) bad.push('told scrolls');
                const box = (s) => document.querySelector(s).getBoundingClientRect();
                const g = box('#grid'), d = box('#desk');
                if (g.bottom > d.top + 0.5 && g.right > d.left + 0.5) bad.push('grid over desk');
                return [...new Set(bad)];
            });
            expect(out, what).toEqual([]);
        };
        await begin(page, ['pearl', 'sheep', 'lamps'], 10); // the longest verse
        await inside('keys');
        await page.keyboard.press('?');
        await inside('hint');
        await guess(page, 'pearl');
        await page.locator('#btn-next').waitFor();
        await inside('told');
        expect(await tile(page, 0, 0).evaluate((e) => e.offsetWidth)).toBeGreaterThanOrEqual(30);
    });
}
