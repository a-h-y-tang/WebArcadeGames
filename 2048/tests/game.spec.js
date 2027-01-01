const { test, expect } = require('@playwright/test');
const { URL, quick, open, begin, setUp, cells, view, FULL, LAST_MOVE } = require('./helpers');

const NEARLY_WON = [[1024, 1024, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
const five = (...scores) => ({ classic: scores.map((score, i) => ({ name: `P${i + 1}`, score, tile: 64 })) });
const tiles = async (page) => (await cells(page)).filter(Boolean);
const names = (page) => page.locator('#scores tbody td:nth-child(2)').allTextContents();

test.describe('the menu', () => {
    test('opens on the classic board, ready to play', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('2048');
        await expect(page.locator('#overlay')).toBeVisible();
        await expect(page.locator('#pick-name')).toHaveText('Classic');
        await expect(page.locator('#pick-goal')).toContainText('2048');
        await page.locator('#btn-main').click();
        await expect(page.locator('#overlay')).toBeHidden();
        const start = await tiles(page);
        expect(start).toHaveLength(2);
        for (const v of start) expect([2, 4]).toContain(v);
        await expect(page.locator('.tile')).toHaveCount(2);
    });

    test('Enter starts the game', async ({ page }) => {
        await open(page);
        await page.keyboard.press('Enter');
        expect(await view(page)).toBe('play');
    });

    test('the second board is open and the third is locked until its goal is reached', async ({ page }) => {
        await open(page);
        await page.locator('#btn-next').click();
        await expect(page.locator('#btn-main')).toBeEnabled();
        await page.locator('#btn-next').click();
        await expect(page.locator('#pick-goal')).toContainText('Locked');
        await expect(page.locator('#btn-main')).toBeDisabled();
    });

    test('arrow keys look through the boards, round from first to last', async ({ page }) => {
        await open(page);
        await page.keyboard.press('ArrowRight');
        await expect(page.locator('#pick-name')).toHaveText('Open Field');
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#pick-name')).toHaveText('The Ring');
    });

    test('how to play and high scores open from the menu, and Escape goes back', async ({ page }) => {
        await open(page);
        await page.locator('#btn-help').click();
        await expect(page.locator('#overlay-text')).toContainText('join');
        await page.keyboard.press('Escape');
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-title')).toHaveText('High scores');
        await expect(page.locator('#overlay-text')).toContainText('No scores yet');
        await page.keyboard.press('Escape');
        await expect(page.locator('#overlay-title')).toHaveText('2048');
    });

    test('the game behind it cannot be reached', async ({ page }) => {
        await open(page);
        await expect(page.locator('#wrap')).toHaveJSProperty('inert', true);
        await page.locator('#btn-main').click();
        await expect(page.locator('#wrap')).toHaveJSProperty('inert', false);
    });
});

test.describe('playing', () => {
    test.beforeEach(async ({ page }) => { await open(page); await begin(page); });

    for (const [key, row] of [['ArrowLeft', [4, 0, 0, 0]], ['a', [4, 0, 0, 0]], ['ArrowRight', [0, 0, 0, 4]], ['D', [0, 0, 0, 4]]]) {
        test(`${key} slides the tiles, adds one and scores the join`, async ({ page }) => {
            // The new tile is sent to the last place, well out of the way.
            await page.evaluate(() => { random = () => 0.89; });
            await setUp(page, [[2, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
            await page.keyboard.press(key);
            expect((await cells(page)).slice(0, 4)).toEqual(row);
            expect(await tiles(page)).toHaveLength(2);
            await expect(page.locator('#score')).toHaveText('4');
            await expect(page.locator('#best')).toHaveText('4');
        });
    }

    test('a slide that moves nothing adds nothing', async ({ page }) => {
        await setUp(page, [[2, 0, 0, 0], [4, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
        await page.keyboard.press('ArrowLeft');
        expect(await tiles(page)).toHaveLength(2);
    });

    test('the picture matches the tiles after every turn', async ({ page }) => {
        await page.evaluate(() => { pace.slide = 80; });
        for (const key of ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) await page.keyboard.press(key);
        const drawn = () => page.evaluate(() => [...document.querySelectorAll('.tile')]
            .map((t) => [Number(t.dataset.at), Number(t.textContent)]).sort((a, b) => a[0] - b[0]));
        const real = await page.evaluate(() => game.cells.map((v, i) => [i, v]).filter(([, v]) => v));
        await expect.poll(drawn).toEqual(real);
    });

    test('undo takes back a turn, three times a game', async ({ page }) => {
        await page.evaluate(() => { random = () => 0; });
        await setUp(page, [[2, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
        const before = await cells(page);
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('u');
        expect(await cells(page)).toEqual(before);
        await expect(page.locator('#score')).toHaveText('0');
        await expect(page.locator('#btn-undo')).toHaveText('Undo (2)');
        for (let i = 0; i < 2; i++) {
            await page.keyboard.press('ArrowRight');
            await page.locator('#btn-undo').click();
        }
        await page.keyboard.press('ArrowRight');
        const after = await cells(page);
        await page.keyboard.press('u');
        expect(await cells(page)).toEqual(after);
        await expect(page.locator('#btn-undo')).toBeDisabled();
    });

    test('there is nothing to undo before the first turn', async ({ page }) => {
        await expect(page.locator('#btn-undo')).toBeDisabled();
    });

    test('browser shortcuts are not taken for moves', async ({ page }) => {
        await setUp(page, [[0, 0, 0, 2], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
        const before = await cells(page);
        const prevented = await page.evaluate(() => {
            const e = new KeyboardEvent('keydown', { key: 'a', ctrlKey: true, bubbles: true, cancelable: true });
            document.body.dispatchEvent(e);
            return e.defaultPrevented;
        });
        expect(prevented).toBe(false);
        expect(await cells(page)).toEqual(before);
    });

    test('turns are read out, and the board can be read', async ({ page }) => {
        await page.evaluate(() => { random = () => 0; });
        await setUp(page, [[2, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#live')).toContainText('Score 4');
        await expect(page.locator('#board')).toHaveAttribute('aria-label', /Row 1: 4, 2, empty, empty/);
    });
});

test.describe('the goal', () => {
    test('is celebrated once, and the game can go on', async ({ page }) => {
        await open(page);
        await begin(page);
        await setUp(page, NEARLY_WON);
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#overlay-title')).toHaveText('You made 2048!');
        await page.keyboard.press('ArrowRight');          // a stray arrow does not dismiss it
        expect(await view(page)).toBe('goal');
        await page.locator('#btn-main').click();
        expect(await view(page)).toBe('play');
        await page.keyboard.press('ArrowRight');
        expect(await view(page)).toBe('play');
    });

    test('opens the next board, and leaves the game to come back to', async ({ page }) => {
        await open(page);
        await begin(page, 'open');
        await page.evaluate(() => { game.cells.fill(0); game.cells[0] = game.cells[1] = 256; turn('left'); });
        await expect(page.locator('#overlay-title')).toHaveText('You made 512!');
        await page.locator('#btn-onward').click();
        expect(await page.evaluate(() => [currentView, BOARDS[game.index].id])).toEqual(['play', 'post']);
        await page.reload();
        await page.locator('#btn-prev').click();
        await expect(page.locator('#btn-main')).toHaveText('Continue');
        await page.locator('#btn-main').click();
        expect(Math.max(...await cells(page))).toBe(512);
    });

    test('reached by the very last move, the game still ends', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.evaluate(() => { random = () => 0; });
        await setUp(page, [[1024, 1024, 8, 16], [32, 64, 128, 256], [2, 4, 8, 16], [32, 64, 128, 256]]);
        // Left leaves one gap at the end of the top row, which the new 2 fills.
        await page.keyboard.press('ArrowLeft');
        expect(await view(page)).toBe('goal');
        await page.locator('#btn-main').click();
        await expect(page.locator('#overlay-title')).toHaveText('No moves left');
    });
});

test.describe('the end of a game', () => {
    const lose = async (page, score = 500) => {
        await begin(page);
        await setUp(page, LAST_MOVE, { score });
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#overlay-title')).toHaveText('No moves left');
    };

    test('a top five score is signed, kept, and shown from the menu', async ({ page }) => {
        await open(page, { '2048-scores': five(900, 400) });
        await lose(page);
        await page.locator('#name-input').fill('  Ruth  ');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toContainText('Ruth');
        expect(await names(page)).toEqual(['P1', 'Ruth', 'P2']);
        await page.reload();
        await page.locator('#btn-scores').click();
        expect(await names(page)).toEqual(['P1', 'Ruth', 'P2']);
        await expect(page.locator('#scores tbody tr').nth(1)).toContainText('256');
    });

    test('only five are kept, and an equal score goes below the older one', async ({ page }) => {
        await open(page, { '2048-scores': five(900, 800, 500, 400, 300) });
        await lose(page);
        await page.locator('#name-input').fill('New');
        await page.keyboard.press('Enter');
        expect(await names(page)).toEqual(['P1', 'P2', 'P3', 'New', 'P4']);
    });

    test('a score outside the top five is not asked for a name', async ({ page }) => {
        await open(page, { '2048-scores': five(900, 800, 700, 600, 501) });
        await lose(page);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#overlay-text')).toContainText('500');
    });

    test('New game without pressing Save still keeps the score, under the last name', async ({ page }) => {
        await open(page, { '2048-name': 'Boaz' });
        await lose(page);
        await expect(page.locator('#name-input')).toHaveValue('Boaz');
        await page.locator('#btn-main').click();
        expect(await view(page)).toBe('play');
        await expect(page.locator('#score')).toHaveText('0');
        expect(await page.evaluate(() => loadScores('classic').map((s) => [s.name, s.score]))).toEqual([['Boaz', 500]]);
    });

    test('names are shown as text, never as markup', async ({ page }) => {
        await open(page);
        await lose(page);
        await page.locator('#name-input').fill('<b>hi</b>');
        await page.keyboard.press('Enter');
        expect(await names(page)).toEqual(['<b>hi</b>']);
    });

    test('an arrow key does not wipe the result', async ({ page }) => {
        await open(page);
        await lose(page);
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#overlay-title')).toHaveText('No moves left');
    });

    test('the last move can be undone if an undo is left', async ({ page }) => {
        await open(page);
        await lose(page);
        await page.locator('#btn-back').click();
        expect(await view(page)).toBe('play');
        expect(await cells(page)).toEqual(LAST_MOVE.flat());
    });

    test('closing the page before signing loses nothing', async ({ page }) => {
        await open(page);
        await lose(page);
        await page.reload();
        await page.locator('#btn-main').click();
        await expect(page.locator('#overlay-title')).toHaveText('No moves left');
        await expect(page.locator('#name-form')).toBeVisible();
    });

    test('a signed game is over: it cannot be undone or signed again', async ({ page }) => {
        await open(page);
        await lose(page);
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores')).toBeVisible();
        await expect(page.locator('#btn-back')).toBeHidden();
        await expect(page.locator('#name-form')).toBeHidden();
        await page.locator('#btn-home').click();
        await expect(page.locator('#btn-main')).toHaveText('Play');
    });

    test('there is a pause to see the last move first', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.evaluate(() => { pace.result = 300; });
        await setUp(page, LAST_MOVE);
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#overlay')).toBeHidden();
        await expect(page.locator('#overlay')).toBeVisible();
    });
});

test.describe('New', () => {
    test('asks first, and the game can go on', async ({ page }) => {
        await open(page);
        await begin(page);
        await setUp(page, NEARLY_WON, { score: 40 });
        const before = await cells(page);
        await page.keyboard.press('n');
        await expect(page.locator('#overlay-title')).toHaveText('End this game?');
        await page.locator('#btn-back').click();
        expect(await view(page)).toBe('play');
        expect(await cells(page)).toEqual(before);
    });

    test('starts again at once when nothing would be lost', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.locator('#btn-new').click();
        expect(await view(page)).toBe('play');
    });
});

test.describe('what the browser remembers', () => {
    test('a game under way, with its undos', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('ArrowUp');
        await page.keyboard.press('ArrowRight');
        const before = await page.evaluate(() => JSON.stringify(game));
        await page.reload();
        await page.locator('#btn-main').click();
        expect(await page.evaluate(() => JSON.stringify(game))).toBe(before);
    });

    test('the best score from the old version', async ({ page }) => {
        await open(page, { 'best-2048': '3120' });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveText(/Friend.*3,?120/);
    });

    test('damaged saves are ignored', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        const bad = [
            { cells: [3, ...Array(15).fill(0)], score: 0, undos: 3, past: [] },
            { cells: [2], score: 0, undos: 3, past: [] },
            { cells: Array(16).fill(2), score: -5, undos: 3, past: [] },
            { cells: Array(16).fill(2), score: 0, undos: 99, past: [] },
            { cells: Array(16).fill(2), score: 0, undos: 3, past: [{ cells: 'x', score: 0 }] },
            { cells: Array(16).fill(0), score: 0, undos: 3, past: [] },
            null, 7,
        ];
        for (const classic of bad) {
            await open(page, { '2048-games': { classic }, '2048-scores': { classic: [null, { name: 4 }] }, '2048-reached': '99' });
            await expect(page.locator('#btn-main')).toHaveText('Play');
        }
        await open(page, { '2048-games': '{oops', '2048-scores': '[]' });
        await page.locator('#btn-main').click();
        expect(await view(page)).toBe('play');
        expect(errors).toEqual([]);
    });

    test('works for as long as the page is open when storage is blocked', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await page.goto(URL);
        await quick(page);
        await begin(page);
        await setUp(page, LAST_MOVE, { score: 90 });
        await page.keyboard.press('ArrowLeft');
        await page.locator('#name-input').fill('Naomi');
        await page.keyboard.press('Enter');
        expect(await names(page)).toEqual(['Naomi']);
    });

    test('a game changed in another tab is not signed twice', async ({ page, context }) => {
        await open(page);
        await begin(page);
        await setUp(page, LAST_MOVE, { score: 500 });
        await page.keyboard.press('ArrowLeft');
        const other = await context.newPage();
        await other.goto(URL);
        await quick(other);
        await other.locator('#btn-main').click();
        await other.locator('#name-input').press('Enter');
        await expect(page.locator('#btn-main')).toHaveText('Play');
        expect(await view(page)).toBe('menu');
        expect(await page.evaluate(() => loadScores('classic').length)).toBe(1);
    });
});

test.describe('found in review', () => {
    test('a game given up and signed does not claim there were no moves left', async ({ page }) => {
        await open(page);
        await begin(page);
        await setUp(page, NEARLY_WON, { score: 40 });
        await page.locator('#btn-new').click();
        await page.locator('#name-input').press('Enter');
        await expect(page.locator('#overlay-title')).toHaveText('Score saved');
    });

    test('playing another board in another tab leaves this one alone', async ({ page, context }) => {
        await open(page);
        await begin(page);
        const other = await context.newPage();
        await other.goto(URL);
        await quick(other);
        await begin(other, 'open');
        await other.keyboard.press('ArrowLeft');
        await other.keyboard.press('ArrowUp');
        await page.evaluate(() => new Promise((done) => { setTimeout(done, 200); }));
        expect(await view(page)).toBe('play');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('ArrowDown');
        const saved = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('2048-games'))).sort());
        expect(saved).toEqual(['classic', 'open']);
    });

    test('holding Enter on New does not go on to give up the game', async ({ page }) => {
        await open(page);
        await begin(page);
        await setUp(page, NEARLY_WON, { score: 40 });
        await page.locator('#btn-new').focus();
        for (let i = 0; i < 4; i++) await page.keyboard.down('Enter'); // the later ones are repeats
        await page.keyboard.up('Enter');
        await expect(page.locator('#overlay-title')).toHaveText('End this game?');
        expect(await page.evaluate(() => game.score)).toBe(40);
    });

    test('a key still held from the last move does not type a name', async ({ page }) => {
        await open(page);
        await begin(page);
        await setUp(page, LAST_MOVE, { score: 40 });
        for (let i = 0; i < 4; i++) await page.keyboard.down('a');
        await page.keyboard.up('a');
        await expect(page.locator('#name-input')).toHaveValue('');
        await page.keyboard.type('Anna');
        await expect(page.locator('#name-input')).toHaveValue('Anna');
    });

    test('a key press with no key, as autofill sends, does no harm', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page);
        await page.evaluate(() => document.body.dispatchEvent(new Event('keydown', { bubbles: true })));
        expect(errors).toEqual([]);
    });
});

test.describe('the screen', () => {
    for (const [width, height] of [[1280, 800], [1920, 1080], [320, 568], [390, 664], [664, 320], [844, 390], [1024, 768]]) {
        test(`every board fits ${width} by ${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page);
            for (let i = 0; i < 12; i++) {
                await page.evaluate((n) => newGame(n), i);
                const m = await page.evaluate(() => {
                    const box = (id) => document.getElementById(id).getBoundingClientRect();
                    const b = box('board');
                    const covered = ['hud', 'tools'].some((id) => {
                        const o = box(id);
                        return o.left < b.right - 1 && o.right > b.left + 1 && o.top < b.bottom - 1 && o.bottom > b.top + 1;
                    });
                    const t = document.querySelector('.tile').getBoundingClientRect();
                    return {
                        inside: b.left >= 0 && b.top >= 0 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1 && box('tools').bottom <= innerHeight + 1,
                        covered, cell: t.width, square: Math.abs(t.width - t.height) < 1,
                        scroll: document.documentElement.scrollHeight > innerHeight + 1 || document.documentElement.scrollWidth > innerWidth + 1,
                    };
                });
                expect(m, `board ${i + 1}`).toMatchObject({ inside: true, covered: false, square: true, scroll: false });
                expect(m.cell).toBeGreaterThanOrEqual(40);
            }
        });
    }

    test('the whole menu shows on a phone held sideways', async ({ page }) => {
        await page.setViewportSize({ width: 750, height: 342 });
        await open(page);
        for (let i = 0; i < 12; i++) {
            const box = await page.locator('.card').boundingBox();
            expect(box.y).toBeGreaterThanOrEqual(0);
            expect(box.y + box.height).toBeLessThanOrEqual(342);
            await page.locator('#btn-next').click();
        }
    });

    test('every number is easy to read and stays on its tile', async ({ page }) => {
        await open(page);
        await begin(page);
        await setUp(page, [[2, 4, 8, 16], [32, 64, 128, 256], [512, 1024, 2048, 4096], [8192, 16384, 65536, 131072]]);
        const got = await page.evaluate(() => {
            const light = (css) => css.match(/\d+/g).slice(0, 3).map((n) => n / 255)
                .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
                .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
            return [...document.querySelectorAll('.tile span')].map((t) => {
                const s = getComputedStyle(t);
                const [a, b] = [light(s.color), light(s.backgroundColor)].sort((x, y) => y - x);
                return { contrast: (a + 0.05) / (b + 0.05), spills: t.scrollWidth > t.clientWidth };
            });
        });
        expect(got).toHaveLength(16);
        for (const t of got) {
            expect(t.contrast).toBeGreaterThan(4.5);
            expect(t.spills).toBe(false);
        }
    });

    test('nothing slides when the system asks for less motion', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await open(page);
        await page.evaluate(() => { pace.slide = 5000; });
        await begin(page);
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('ArrowUp');
        expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    });
});

test('a full board that is stuck has no moves', async ({ page }) => {
    await open(page);
    expect(await page.evaluate((c) => canMove(BOARDS[0].board, c), FULL.flat())).toBe(false);
});
