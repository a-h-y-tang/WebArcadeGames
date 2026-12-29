const { test, expect } = require('@playwright/test');
const { SETTLE, open, start, finish, catchVerse, typeVerse } = require('./helpers');

const FIVE = [500, 400, 300, 200, 100].map((score, i) => ({ name: `P${i + 1}`, score, verse: 1 }));
const five = JSON.stringify(FIVE);
const rows = (page) => page.locator('#scores tbody tr');
const get = (page, fn, arg) => page.evaluate(fn, arg);

test.describe('the twelve verses', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('there are twelve, each with a name, a reference and something to type', async ({ page }) => {
        const list = await get(page, () => VERSES.map((v) => ({ ...v, falling: fallingWords(v.text).map((w) => w.text) })));
        expect(list).toHaveLength(12);
        expect(new Set(list.map((v) => v.ref)).size).toBe(12);
        for (const v of list) {
            expect(v.name).toBeTruthy();
            expect(v.ref).toMatch(/^(\d )?[A-Z][a-z]+ \d+:\d+(-\d+)?$/);
            expect(v.falling.length).toBeGreaterThanOrEqual(8);
            for (const w of v.falling) expect(w).toMatch(/^[a-z]{3,}$/);
        }
        const counts = list.map((v) => v.falling.length);
        expect(counts, 'they get longer').toEqual([...counts].sort((a, b) => a - b));
    });

    test('short words, "the" and "and" are already there', async ({ page }) => {
        const words = await get(page, () => fallingWords('And God said, I am the way.').map((w) => w.text));
        expect(words).toEqual(['god', 'said', 'way']);
    });

    test('the first word falls at once, and the words come in the order of the verse', async ({ page }) => {
        await start(page, 1);
        const texts = await get(page, () => {
            const seen = [];
            for (let i = 0; i < 3000 && state === 'running'; i++) {
                step(50);
                if (i === 0) seen.first = words.length;
                if (words.length) {
                    seen.push(words[0].text);
                    for (const ch of words[0].text) typeKey(ch);
                }
            }
            return { first: seen.first, all: [...seen] };
        });
        expect(texts.first).toBe(1);
        expect(texts.all).toEqual(['god', 'said', 'let', 'there', 'light', 'there', 'was', 'light']);
    });

    test('a caught word takes its place in the verse', async ({ page }) => {
        await start(page, 1);
        await expect(page.locator('#verse .gap')).toHaveCount(8);
        await get(page, () => { step(50); for (const ch of 'god') typeKey(ch); });
        await expect(page.locator('#verse .gap')).toHaveCount(7);
        await expect(page.locator('#verse .caught')).toHaveText(['God']);
        await expect(page.locator('#words')).toHaveText('1/8');
    });

    test('a dropped word costs a life and falls again', async ({ page }) => {
        await start(page, 1);
        const r = await get(page, () => {
            step(50);
            const first = words[0].text;
            words[0].y = DANGER_Y;
            update(100);
            const after = { lives, gone: words.length };
            step(5000);
            return { first, after, again: words[0].text };
        });
        expect(r).toEqual({ first: 'god', after: { lives: 2, gone: 0 }, again: 'god' });
    });

    test('every word caught clears the verse, and Space goes on to the next', async ({ page }) => {
        await start(page, 1);
        await get(page, catchVerse);
        expect(await get(page, () => state)).toBe('cleared');
        await expect(page.locator('#overlay-verse')).toContainText('And God said, Let there be light: and there was light.');
        await expect(page.locator('#overlay-verse')).toContainText('Genesis 1:3');
        await page.waitForTimeout(SETTLE);
        await page.keyboard.press('Space');
        expect(await get(page, () => [state, level])).toEqual(['running', 2]);
        await expect(page.locator('#level')).toHaveText('2/12');
    });

    test('verse bonuses: early catches, nothing dropped, no wrong letters, times the pace', async ({ page }) => {
        const play = async (pace, slip) => {
            await start(page, 1, pace);
            await get(page, (bad) => { step(50); if (bad) typeKey('q'); }, slip);
            await get(page, catchVerse);
            return get(page, () => ({ bonus, score }));
        };
        const letters = 'godsaidlettherelighttherewaslight'.length * 10;
        const gentle = await play('gentle', false);
        expect(gentle.bonus.dropped).toBe(100);
        expect(gentle.bonus.clean).toBe(100);
        expect(gentle.bonus.early).toBeGreaterThan(letters / 2);
        expect(gentle.score).toBe(letters + gentle.bonus.total);
        expect(gentle.bonus.total).toBe(gentle.bonus.early + 200);
        const swift = await play('swift', true);
        expect(swift.bonus.clean).toBe(0);
        expect(swift.bonus.total).toBe((swift.bonus.early + 100) * 3);
    });

    test('a life is gained after the fourth and eighth verses', async ({ page }) => {
        for (const [n, lives] of [[3, 3], [4, 4], [8, 4]]) {
            await start(page, n);
            await get(page, catchVerse);
            expect(await get(page, () => window.eval('lives')), `after verse ${n}`).toBe(lives);
        }
    });

    test('the last verse wins the game', async ({ page }) => {
        await start(page, 12);
        await get(page, catchVerse);
        expect(await get(page, () => [state, won])).toEqual(['over', true]);
        await expect(page.locator('#overlay-verse')).toContainText('Revelation 21:4');
        await page.waitForTimeout(SETTLE);
        await page.locator('#btn-start').click();
        expect(await get(page, () => [state, level])).toEqual(['running', 1]);
    });

    test('later verses are faster, and so are quicker paces', async ({ page }) => {
        const speeds = await get(page, () => Object.keys(PACES).map((p) => VERSES.map((_, i) => {
            pace = p;
            startGame(i + 1);
            return [fallSpeed(), -spawnInterval('grace')];
        })));
        for (const which of [0, 1]) {
            for (const list of speeds) for (let i = 1; i < 12; i++) expect(list[i][which]).toBeGreaterThan(list[i - 1][which]);
            for (let i = 0; i < 12; i++) {
                expect(speeds[1][i][which]).toBeGreaterThan(speeds[0][i][which]);
                expect(speeds[2][i][which]).toBeGreaterThan(speeds[1][i][which]);
            }
        }
    });

    test('words that are near each other never overlap', async ({ page }) => {
        const worst = await get(page, () => {
            let least = Infinity;
            for (const [w, h] of [[900, 560], [500, 420], [600, 260]]) {
                resizeField(w, h);
                for (let round = 0; round < 6; round++) {
                    pace = 'swift';
                    startGame(8 + (round % 5));
                    lives = 1e6;
                    for (let i = 0; i < 1500; i++) {
                        step(50);
                        for (const a of words) {
                            least = Math.min(least, a.x, WIDTH - a.x - a.width);
                            for (const b of words) {
                                if (a !== b && Math.abs(a.y - b.y) < 30) least = Math.min(least, Math.max(a.x - b.x - b.width, b.x - a.x - a.width));
                            }
                        }
                    }
                }
            }
            return least;
        });
        expect(worst).toBeGreaterThanOrEqual(0);
    });

    test('turning the phone keeps the words in play', async ({ page }) => {
        const r = await get(page, () => {
            resizeField(900, 600);
            startGame(8);
            step(50);
            words[0].y = DANGER_Y / 2;
            words[0].x = WIDTH - words[0].width - 10;
            resizeField(450, 300);
            return { half: words[0].y / DANGER_Y, right: words[0].x + words[0].width, speed: words[0].speed === fallSpeed() };
        });
        expect(r.half).toBeCloseTo(0.5, 5);
        expect(r.right).toBeLessThanOrEqual(450);
        expect(r.speed).toBe(true);
    });
});

test.describe('a fair game', () => {
    // Speeds in letters a second: 1 is a slow hunt and peck, 5 is about 60 words a minute.
    const TYPISTS = { gentle: 2.6, steady: 4.4, swift: 8 };
    for (const [pace, cps] of Object.entries(TYPISTS)) {
        test(`every verse can be finished at the ${pace} pace`, async ({ page }) => {
            await open(page);
            for (let n = 1; n <= 12; n++) {
                const runs = [];
                for (const seed of [1, 2, 3]) runs.push(await page.evaluate(typeVerse, { n, pace, cps, seed, think: pace === 'swift' ? 0.2 : 0.4 }));
                for (const r of runs) expect(r.cleared, `verse ${n}`).toBe(true);
                expect(runs.filter((r) => r.dropped < 3).length, `verse ${n} ${JSON.stringify(runs)}`).toBeGreaterThanOrEqual(2);
            }
        });
    }

    test('nobody clears it by waiting', async ({ page }) => {
        await open(page);
        await start(page, 1, 'gentle');
        await get(page, () => { for (let i = 0; i < 2000 && state === 'running'; i++) step(100); });
        expect(await get(page, () => [state, score])).toEqual(['over', 0]);
    });
});

test.describe('typing', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); });

    test('Backspace lets go of a word, so another can be typed', async ({ page }) => {
        await get(page, () => { words.length = 0; spawnWord('light', 100); spawnWord('lamp', 300); words[0].y = 200; words[1].y = 100; });
        await page.keyboard.press('l');
        await page.keyboard.press('Backspace');
        expect(await get(page, () => [activeWord, words[0].typed])).toEqual([null, 0]);
        await get(page, () => { words[1].y = 300; });
        await page.keyboard.press('l');
        expect(await get(page, () => activeWord.text)).toBe('lamp');
    });

    test('browser shortcuts and held keys do not type', async ({ page }) => {
        await get(page, () => { words.length = 0; spawnWord('sleep', 100); });
        await page.keyboard.press('Control+s');
        expect(await get(page, () => activeWord)).toBe(null);
        for (const k of ['s', 'l']) await page.keyboard.press(k);
        await page.keyboard.down('e');
        await page.keyboard.down('e'); // the key repeating by itself
        expect(await get(page, () => words[0].typed)).toBe(3);
        await page.keyboard.up('e');
        await page.keyboard.press('e');
        expect(await get(page, () => words[0].typed)).toBe(4);
    });

    test("punctuation is kept from the browser: ' and / open Firefox's quick find", async ({ page }) => {
        const kept = await get(page, () => ["'", '/', ' '].map((key) => !document.body.dispatchEvent(
            new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))));
        expect(kept).toEqual([true, true, true]);
        expect(await get(page, () => slips)).toBe(0);
    });

    test('capitals count too', async ({ page }) => {
        await get(page, () => { words.length = 0; spawnWord('god', 100); });
        await page.keyboard.press('G');
        expect(await get(page, () => words[0].typed)).toBe(1);
    });
});

test.describe('pausing', () => {
    test('losing the window pauses the game', async ({ page }) => {
        await open(page);
        await start(page);
        await get(page, () => window.dispatchEvent(new Event('blur')));
        expect(await get(page, () => state)).toBe('paused');
    });

    test('the words are hidden during a pause, so it gives no time to read ahead', async ({ page }) => {
        await open(page);
        await start(page);
        const drawn = await get(page, () => {
            const texts = [];
            const real = ctx.fillText;
            ctx.fillText = (t) => texts.push(t);
            step(50);
            draw();
            const playing = texts.length;
            texts.length = 0;
            pauseGame();
            draw();
            ctx.fillText = real;
            return [playing, texts.length];
        });
        expect(drawn).toEqual([3, 0]);
    });

    test('a long gap between frames does not drop the words', async ({ page }) => {
        await open(page);
        await start(page);
        const r = await get(page, () => {
            autoStep = true;
            spawnWord('lamp', 100);
            const { y } = words[0];
            const from = performance.now();
            frame(from + 1000);
            frame(from + 61000);
            autoStep = false;
            return { moved: words[0].y - y, lives };
        });
        expect(r.moved).toBeLessThan(30);
        expect(r.lives).toBe(3);
    });
});

test.describe('when play stops', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('letters still being typed neither restart the game nor go into the name', async ({ page }) => {
        await start(page);
        await get(page, () => { score = 90; endGame(); });
        await page.keyboard.type('shepherd', { delay: 100 }); // longer than SETTLE in all
        expect(await get(page, () => state)).toBe('over');
        await expect(page.locator('#name-input')).toHaveValue('');
        await page.waitForTimeout(SETTLE);
        await page.keyboard.type('Ruth');
        await expect(page.locator('#name-input')).toHaveValue('Ruth');
    });

    test('a letter does not skip the card between verses', async ({ page }) => {
        await start(page);
        await get(page, catchVerse);
        await page.waitForTimeout(SETTLE);
        await page.keyboard.press('a');
        expect(await get(page, () => state)).toBe('cleared');
    });

    test('Try again takes up the same verse with the score back at zero', async ({ page }) => {
        await start(page, 5);
        await finish(page, 0);
        await page.locator('#btn-start').click();
        expect(await get(page, () => [state, level, score, lives])).toEqual(['running', 5, 0, 3]);
    });
});

test.describe('high scores', () => {
    test('an empty list says so', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText('Words of Life');
    });

    test('a top five score is signed, kept and shown from the menu', async ({ page }) => {
        await open(page, { 'wordblaster-scores': five });
        await start(page, 3);
        await finish(page, 350);
        await page.locator('#name-input').fill('Ruth');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toHaveText('3Ruth3503');
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(rows(page)).toHaveText(['1P15001', '2P24001', '3Ruth3503', '4P33001', '5P42001']);
    });

    test('a score outside the top five is not asked for a name', async ({ page }) => {
        await open(page, { 'wordblaster-scores': five });
        await start(page);
        await finish(page, 100); // equal to the fifth: the older one stays
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(rows(page)).toHaveCount(5);
        await start(page);
        await finish(page, 0);
        await expect(page.locator('#name-form')).toBeHidden();
    });

    test('a score left unsigned is kept under the last name used', async ({ page }) => {
        await open(page, { 'wordblaster-name': 'Naomi' });
        await start(page);
        await finish(page, 70);
        await get(page, () => { nameInput.value = ''; });
        await page.locator('#btn-home').click();
        await page.locator('#btn-scores').click();
        await expect(rows(page)).toHaveText(['1Naomi701']);
    });

    test('leaving a game halfway keeps its score, once', async ({ page }) => {
        await open(page);
        await start(page, 2);
        await get(page, () => { score = 80; });
        await page.keyboard.press('Escape');
        await page.locator('#btn-home').click();
        await get(page, () => window.dispatchEvent(new Event('pagehide')));
        await page.locator('#btn-scores').click();
        await expect(rows(page)).toHaveText(['1Friend802']);
        await expect(page.locator('#best')).toHaveText('80');
    });

    test('names are cut to twelve letters and shown as text', async ({ page }) => {
        await open(page);
        await start(page);
        await finish(page, 60);
        await get(page, () => { nameInput.value = '<b>  Bartholomew the Great'; });
        await page.locator('#name-form button').click();
        await expect(rows(page).locator('td').nth(1)).toHaveText('<b> Bartholo');
    });

    test('damaged saves are ignored', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page, {
            'wordblaster-scores': JSON.stringify([null, 5, { name: 'A' }, { name: 'B', score: -1, verse: 1 }, { name: 'C', score: 9, verse: 99 }, FIVE[0]]),
            'wordblaster-best': 'lots', 'wordblaster-reached': '400', 'wordblaster-pace': 'constructor',
        });
        await expect(page.locator('#best')).toHaveText('500');
        expect(await get(page, () => [reached, pace])).toEqual([1, 'steady']);
        await page.locator('#btn-scores').click();
        await expect(rows(page)).toHaveCount(1);
        expect(errors).toEqual([]);
    });

    test('the best score from before the list still counts', async ({ page }) => {
        await open(page, { 'wordblaster-best': '1230' });
        await expect(page.locator('#best')).toHaveText('1230');
    });

    test('the game plays when the browser blocks storage', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await open(page);
        await start(page);
        await finish(page, 40);
        await page.locator('#name-input').fill('Ruth');
        await page.keyboard.press('Enter');
        await expect(rows(page)).toHaveText(['1Ruth401']);
    });
});

test.describe('the menu', () => {
    test('a verse once reached can be started again', async ({ page }) => {
        await open(page);
        await expect(page.locator('#picker')).toBeHidden();
        await start(page, 1);
        await get(page, catchVerse);
        await page.reload();
        await expect(page.locator('#pick-name')).toHaveText('2. A Lamp unto My Feet');
        await page.locator('#btn-prev').click();
        await expect(page.locator('#pick-name')).toHaveText('1. Let There Be Light');
        await page.locator('#btn-next').click();
        await page.locator('#btn-start').click();
        expect(await get(page, () => level)).toBe(2);
    });

    test('the pace is chosen on the menu and remembered', async ({ page }) => {
        await open(page);
        await expect(page.getByRole('radio', { name: 'Steady' })).toBeChecked();
        await page.getByText('Gentle', { exact: true }).click();
        await page.reload();
        await expect(page.getByRole('radio', { name: 'Gentle' })).toBeChecked();
        await page.locator('#btn-start').click();
        expect(await get(page, () => pace)).toBe('gentle');
        await expect(page.locator('#paces')).toBeHidden();
    });

    test('it can all be done from the keyboard', async ({ page }) => {
        await open(page, { 'wordblaster-reached': '3' });
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#pick-name')).toContainText('2.');
        await page.getByRole('radio', { name: 'Steady' }).focus();
        await page.keyboard.press('ArrowRight');
        await expect(page.getByRole('radio', { name: 'Swift' })).toBeChecked();
        await expect(page.locator('#pick-name'), 'the arrows moved the pace alone').toContainText('2.');
        await page.keyboard.press('Enter');
        expect(await get(page, () => [state, level, pace])).toEqual(['running', 2, 'swift']);
    });
});

test.describe('the screen', () => {
    for (const [width, height] of [[1280, 720], [1920, 1080], [800, 500], [1024, 768], [480, 800]]) {
        test(`fits a ${width}×${height} window`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page);
            for (const n of [1, 12]) {
                await start(page, n);
                await page.waitForTimeout(100);
                const m = await get(page, () => ({
                    board: canvas.getBoundingClientRect().toJSON(),
                    verse: byId('verse').getBoundingClientRect().toJSON(),
                    page: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
                    ratio: (canvas.width / canvas.height) / (WIDTH / HEIGHT),
                }));
                expect(m.page[0]).toBeLessThanOrEqual(width);
                expect(m.page[1]).toBeLessThanOrEqual(height);
                expect(m.board.height).toBeGreaterThan(height * 0.5);
                expect(m.verse.top).toBeGreaterThanOrEqual(m.board.bottom - 1);
                expect(m.ratio).toBeCloseTo(1, 1);
            }
        });
    }
});
