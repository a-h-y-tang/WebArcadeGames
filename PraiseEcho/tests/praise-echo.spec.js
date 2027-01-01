// The page on a computer.
const { test, expect } = require('@playwright/test');
const { KEYS, LAST, open, begin, finishSong, lose, five, state } = require('./helpers');

test.afterEach(async ({ page }) => { expect(page.gameErrors).toEqual([]); });

const pad = (page, i) => page.locator('#pads .pad').nth(i);

test.describe('menu', () => {
    test('shows the name, how to play, and the high scores', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await expect(page).toHaveTitle('Praise Echo');
        await expect(page.locator('#overlay-sub')).toContainText('echo');
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        await expect(page.locator('#scores tbody tr').first()).toContainText('Player 1');
        await page.keyboard.press('Escape');
        await expect(page.locator('#btn-scores')).toBeVisible();
    });

    test('says so when there are no scores', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await expect(page.locator('#scores')).toBeHidden();
    });

    test('any song can be chosen, from the first to the twelfth', async ({ page }) => {
        await open(page);
        await expect(page.locator('#btn-back')).toHaveAttribute('aria-disabled', 'true');
        for (let i = 0; i < 8; i++) await page.locator('#btn-forward').click();
        await expect(page.locator('#pick-rule')).toContainText('6 instruments');
        await page.locator('#btn-start').click();
        await expect(page.locator('#song')).toHaveText('9/12');
        await expect(page.locator('#pads .pad')).toHaveCount(6);
        await page.keyboard.press('Escape');
        for (let i = 0; i < 9; i++) await page.locator('#btn-forward').dispatchEvent('click');
        await expect(page.locator('#pick-name')).toContainText('12.');
        await expect(page.locator('#btn-forward')).toHaveAttribute('aria-disabled', 'true');
    });

    for (const key of ['Enter', 'Space']) {
        test(`${key} starts one game`, async ({ page }) => {
            await open(page);
            await page.keyboard.press(key);
            await expect(page.locator('#overlay')).toBeHidden();
            expect((await state(page)).phase).toBe('play');
        });
    }
});

test.describe('playing', () => {
    test('the melody lights its pads in order, then it is the player’s turn', async ({ page }) => {
        await open(page);
        await page.evaluate(() => {
            window.seen = [];
            startGame(1, [2, 2, 0]);
            let before = null;
            (function look() { // once a frame, as an eye would
                const now = document.querySelector('.pad.lit')?.dataset.pad ?? null;
                if (now !== null && now !== before) seen.push(Number(now));
                before = now;
                requestAnimationFrame(look);
            })();
        });
        await expect(page.locator('#turn')).toHaveText('Listen');
        await page.keyboard.press('1'); // too soon
        await expect(page.locator('#turn')).toHaveText('Your turn');
        expect(await page.evaluate(() => seen)).toEqual([2, 2, 0]);
        expect(await state(page)).toMatchObject({ at: 0, chances: 3 });
    });

    test('number keys echo the melody, and a longer one follows by itself', async ({ page }) => {
        await open(page);
        await begin(page, 0, [0, 3]);
        await page.keyboard.press('1');
        await expect(page.locator('#count')).toHaveText('1 / 2');
        await page.keyboard.press('4');
        await expect(page.locator('#score')).toHaveText('20');
        await expect(page.locator('#turn')).toHaveText('Listen');
        await expect(page.locator('#turn')).toHaveText('Your turn', { timeout: 6000 });
        await expect(page.locator('#count')).toHaveText('0 / 3');
    });

    test('the mouse plays the pads, but not beside the ring', async ({ page }) => {
        await open(page);
        await begin(page, 0, [1, 2]);
        const box = await page.locator('#ring').boundingBox();
        await page.mouse.click(box.x + 4, box.y + 4);
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        expect(await state(page)).toMatchObject({ at: 0, chances: 3 });
        await page.mouse.click(box.x + box.width * 0.75, box.y + box.height * 0.25);
        await page.mouse.click(box.x + box.width * 0.25, box.y + box.height * 0.75);
        await expect(page.locator('#score')).toHaveText('20');
    });

    test('pads are in reading order for four, five and six', async ({ page }) => {
        await open(page);
        for (const [song, top] of [[0, 2], [4, 3], [8, 3]]) {
            await begin(page, song, [0]);
            const at = await page.locator('#pads .icon').evaluateAll((all) => all.map((g) => {
                const b = g.getBoundingClientRect();
                return [b.x + b.width / 2, b.y + b.height / 2];
            }));
            const rows = [at.slice(0, top), at.slice(top)];
            for (const row of rows) for (let i = 1; i < row.length; i++) expect(row[i][0]).toBeGreaterThan(row[i - 1][0]);
            expect(Math.max(...rows[0].map((p) => p[1]))).toBeLessThan(Math.min(...rows[1].map((p) => p[1])));
        }
    });

    test('a pad can be reached with Tab and struck with Enter, once', async ({ page }) => {
        await open(page);
        await begin(page, 0, [2, 0]);
        await pad(page, 2).focus();
        await page.keyboard.press('Enter');
        expect(await state(page)).toMatchObject({ at: 1, chances: 3 });
        await expect(pad(page, 2)).toHaveAttribute('aria-label', /Timbrel/);
    });

    test('a key held down counts once', async ({ page }) => {
        await open(page);
        await begin(page, 0, [0, 1]);
        for (let i = 0; i < 4; i++) await page.keyboard.down('1');
        await page.keyboard.up('1');
        expect(await state(page)).toMatchObject({ at: 1, chances: 3 });
    });

    test('the number row works on a French keyboard', async ({ page }) => {
        await open(page);
        await begin(page, 0, [0, 1]);
        await page.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '&', code: 'Digit1', bubbles: true })));
        expect(await state(page)).toMatchObject({ at: 1, chances: 3 });
    });

    test('shortcuts of the browser are left alone', async ({ page }) => {
        await open(page);
        await begin(page, 0, [0]);
        await page.keyboard.press('Control+2');
        await page.keyboard.press('Alt+2');
        expect(await state(page)).toMatchObject({ at: 0, chances: 3 });
    });

    test('a wrong note says what was right, and the same melody comes again', async ({ page }) => {
        await open(page);
        await begin(page, 0, [0, 1]);
        await page.keyboard.press('1');
        await page.keyboard.press('3');
        await expect(page.locator('#message')).toContainText('harp');
        await expect(pad(page, 1)).toHaveClass(/wanted/);
        await expect(page.locator('#chances .lit')).toHaveCount(2);
        await expect(page.locator('#turn')).toHaveText('Your turn', { timeout: 6000 });
        await expect(pad(page, 1)).not.toHaveClass(/wanted/);
        expect((await state(page)).melody).toEqual([0, 1]);
    });

    test('Hear again plays it over for half the points', async ({ page }) => {
        await open(page);
        await page.evaluate(() => startGame(0, [0, 1]));
        await expect(page.locator('#btn-again')).toBeDisabled();
        await page.evaluate(() => takeTurn());
        await page.keyboard.press('h');
        await expect(page.locator('#turn')).toHaveText('Listen');
        await expect(page.locator('#turn')).toHaveText('Your turn', { timeout: 6000 });
        await page.keyboard.press('1');
        await page.keyboard.press('2');
        await expect(page.locator('#score')).toHaveText('10');
    });

    test('a finished song shows its verse, which a hurried key does not skip', async ({ page }) => {
        await open(page);
        await begin(page, 0, [0, 1, 2, 3]);
        for (const k of '1234') await page.keyboard.press(k);
        await page.keyboard.press('Enter');
        await expect(page.locator('#told')).toBeVisible();
        await expect(page.locator('#told-verse')).toContainText('Exodus 15:1');
        await expect(page.locator('#told-points')).toContainText('+100');
        await expect(page.locator('#btn-next')).toBeEnabled();
        await page.keyboard.press('Enter');
        await expect(page.locator('#told')).toBeHidden();
        await expect(page.locator('#song')).toHaveText('2/12');
    });

    test('a song ended from the keyboard, on a focused pad, is left with Enter too', async ({ page }) => {
        await open(page);
        await begin(page, 0, [2, 2, 1, 2]);
        await page.evaluate(() => [2, 2, 1].forEach(strike));
        await pad(page, 2).focus();
        await page.keyboard.press('Enter');
        await expect(page.locator('#btn-next')).toBeEnabled();
        await page.keyboard.press('Enter');
        await expect(page.locator('#song')).toHaveText('2/12');
    });

    test('every pad has its own icon, name and colour', async ({ page }) => {
        await open(page);
        const sets = await page.evaluate(() => ['name', 'colour', 'icon', 'pitch'].map((k) => new Set(INSTRUMENTS.map((x) => x[k])).size));
        expect(sets).toEqual([6, 6, 6, 6]);
    });

    test('leaving the tab stops the melody, and coming back plays it from the start', async ({ page }) => {
        await open(page);
        const hide = (hidden) => page.evaluate((h) => {
            Object.defineProperty(document, 'hidden', { value: h, configurable: true });
            document.dispatchEvent(new Event('visibilitychange'));
        }, hidden);
        await page.evaluate(() => startGame(0, [0, 1]));
        await hide(true);
        await page.waitForTimeout(2500);
        expect((await state(page)).turn).toBe('listen');
        await expect(page.locator('.pad.lit')).toHaveCount(0);
        await hide(false);
        await expect(page.locator('#turn')).toHaveText('Your turn', { timeout: 6000 });
        expect((await state(page)).heard).toBe(false);
    });
});

test.describe('sound', () => {
    /** Counts the sound sources that are started. */
    const listen = (page) => page.addInitScript(() => {
        window.sounds = 0;
        const start = AudioScheduledSourceNode.prototype.start;
        AudioScheduledSourceNode.prototype.start = function (...args) { window.sounds++; return start.apply(this, args); };
    });

    test('every instrument sounds, and M turns it off and on for good', async ({ page }) => {
        await listen(page);
        await open(page);
        await page.keyboard.press('Enter'); // no sound before a press
        await expect.poll(() => page.evaluate(() => audio?.context.state)).toBe('running');
        await begin(page, 0, [0, 1, 2]);
        for (let i = 0; i < 6; i++) {
            const before = await page.evaluate(() => sounds);
            await page.evaluate((n) => sound(n), i);
            expect(await page.evaluate(() => sounds)).toBeGreaterThan(before);
        }
        await page.keyboard.press('m');
        await expect(page.locator('#btn-sound')).toHaveAttribute('aria-pressed', 'false');
        const quiet = await page.evaluate(() => sounds);
        await page.keyboard.press('1');
        expect(await page.evaluate(() => sounds)).toBe(quiet);
        await page.reload();
        await expect(page.locator('#btn-sound')).toHaveAttribute('aria-pressed', 'false');
        await page.locator('#btn-continue').click();
        await page.locator('#btn-sound').click();
        await expect(page.locator('#btn-sound')).toHaveAttribute('aria-pressed', 'true');
    });

    test('M works in the menu too', async ({ page }) => {
        await open(page);
        await page.keyboard.press('m');
        expect(await page.evaluate((k) => localStorage.getItem(k), KEYS.muted)).toBe('true');
        await expect(page.locator('#overlay')).toBeVisible();
    });

    test('notes held back by the browser are left out, not piled up', async ({ page }) => {
        await listen(page);
        await open(page);
        await page.keyboard.press('Enter');
        await expect.poll(() => page.evaluate(() => audio?.context.state)).toBe('running');
        await page.evaluate(() => takeTurn());
        const piled = await page.evaluate(async () => {
            await audio.context.suspend();
            const real = audio.context.resume.bind(audio.context);
            let free;
            const held = new Promise((r) => { free = r; });
            audio.context.resume = () => held;
            const before = sounds;
            for (let i = 0; i < 4; i++) sound(i);
            await new Promise((r) => setTimeout(r, 200));
            await real();
            free();
            await new Promise((r) => setTimeout(r, 50));
            return sounds - before;
        });
        expect(piled).toBe(0);
    });

    test('the game plays on where there is no Web Audio', async ({ page }) => {
        await page.addInitScript(() => { delete window.AudioContext; delete window.webkitAudioContext; });
        await open(page);
        await begin(page, 0, [0]);
        await page.keyboard.press('1');
        await expect(page.locator('#score')).toHaveText('10');
    });
});

test.describe('the end and the top five', () => {
    test('a top five score is saved with a name, and the name is remembered', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await begin(page, 10, [0, 1, 2, 3, 4]);
        await finishSong(page);
        await expect(page.locator('#btn-next')).toBeEnabled();
        await page.locator('#btn-next').click();
        await lose(page);
        await expect(page.locator('#overlay-score')).toHaveText('1550 points');
        await expect(page.locator('#overlay-sub')).toContainText('10 notes');
        await page.keyboard.type('Ruth 1 mh');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores tbody tr').nth(4)).toHaveClass('mine');
        await expect(page.locator('#scores .mine')).toContainText('Ruth 1 mh');
        await expect(page.locator('#name-form')).toBeHidden();
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores')).toContainText('Ruth 1 mh');
        await expect(page.locator('#scores')).not.toContainText('Player 5');
        expect(await page.evaluate((k) => localStorage.getItem(k), KEYS.name)).toBe('Ruth 1 mh');
    });

    test('no name is asked for a score below the five, or for none', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await begin(page, 0, [0]);
        await page.keyboard.press('1');
        await lose(page);
        await expect(page.locator('#overlay-score')).toHaveText('10 points');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores')).toBeVisible();
    });

    test('leaving without saving keeps the score once, as Friend', async ({ page }) => {
        await open(page);
        await begin(page, 0, [0]);
        await page.keyboard.press('1');
        await lose(page);
        await page.locator('#btn-start').click();
        await expect(page.locator('#overlay')).toBeHidden();
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Friend', score: 10, longest: 1 }]);
    });

    test('Esc before the result shows still leads to it', async ({ page }) => {
        await open(page);
        await begin(page, 0, [0]);
        await page.evaluate(() => { game.score = 70; game.chances = 1; });
        await page.keyboard.press('2');
        await page.keyboard.press('Escape');
        await expect(page.locator('#name-form')).toBeVisible();
        await page.waitForTimeout(1800);
        await expect(page.locator('#name-form')).toBeVisible();
    });

    test('a name is shown as text, never as markup', async ({ page }) => {
        await open(page, { [KEYS.scores]: [{ name: '<b>x</b>', score: 5, longest: 1 }] });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody')).toContainText('<b>x</b>');
    });
});

test.describe('coming back', () => {
    test('a reload while echoing keeps the game, and hearing it again halves the melody', async ({ page }) => {
        await open(page);
        await begin(page, 4, [0, 4, 2]);
        await page.keyboard.press('1');
        await page.reload();
        await page.locator('#btn-continue').click();
        expect(await state(page)).toMatchObject({ song: 4, melody: [0, 4, 2], at: 0, heard: true, turn: 'listen' });
        await expect(page.locator('#turn')).toHaveText('Your turn', { timeout: 6000 });
    });

    test('a reload while listening costs nothing', async ({ page }) => {
        await open(page);
        await page.evaluate(() => startGame(4, [0, 4, 2]));
        await page.reload();
        await page.locator('#btn-continue').click();
        expect(await state(page)).toMatchObject({ melody: [0, 4, 2], heard: false });
    });

    test('the menu stops the melody, and Esc comes back to it', async ({ page }) => {
        await open(page);
        await page.evaluate(() => startGame(0, [0]));
        await page.locator('#btn-menu').click();
        await page.waitForTimeout(1500);
        expect((await state(page)).turn).toBe('listen');
        await page.keyboard.press('Escape');
        await expect(page.locator('#turn')).toHaveText('Your turn');
        expect((await state(page)).heard).toBe(false);
    });

    test('a reload at the verse and at the name box loses nothing', async ({ page }) => {
        await open(page);
        await begin(page, 0, [0, 1, 2, 3]);
        await finishSong(page);
        await page.reload();
        await page.locator('#btn-continue').click();
        await expect(page.locator('#told')).toBeVisible();
        await expect(page.locator('#score')).toHaveText('140');
        await expect(page.locator('#btn-next')).toBeEnabled();
        await page.locator('#btn-next').click();
        await lose(page);
        await page.reload();
        await expect(page.locator('#name-form')).toBeVisible();
        await expect(page.locator('#overlay-score')).toHaveText('140 points');
    });

    test('a new game over one in hand is asked for twice', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.keyboard.press('Escape');
        await page.locator('#btn-start').click();
        await expect(page.locator('#overlay-sub')).toContainText('ends the game in hand');
        await expect(page.locator('#overlay-sub')).toHaveAttribute('role', 'status');
        await expect(page.locator('#btn-start')).toHaveText('Yes, new game');
        await page.locator('#btn-start').click();
        await expect(page.locator('#overlay')).toBeHidden();
    });

    const good = { phase: 'play', turn: 'echo', song: 1, melody: [0, 1], heard: false, chances: 3, score: 0, longest: 0 };
    test('a good save is taken up', async ({ page }) => {
        await open(page, { [KEYS.save]: good });
        await expect(page.locator('#btn-continue')).toBeVisible();
    });
    for (const [name, change] of Object.entries({
        'too long a melody': { melody: [0, 1, 2, 3, 0, 1] },
        'too short a melody': { melody: [0] },
        'an unknown note': { melody: [0, 4] },
        'no melody': { melody: 'la' },
        'no such song': { song: 12 },
        'a verse before the goal': { phase: 'told' },
        'a verse for the song without end': { song: LAST, phase: 'told' },
        'an unknown phase': { phase: 'x' },
        'no chances': { chances: 0 },
        'chances after the end': { phase: 'over' },
        'a score that is not a number': { score: 'x' },
    })) {
        test(`a save with ${name} is ignored`, async ({ page }) => {
            await open(page, { [KEYS.save]: { ...good, ...change } });
            await expect(page.locator('#btn-start')).toBeVisible();
            await expect(page.locator('#btn-continue')).toBeHidden();
        });
    }

    test('the game works with storage blocked', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await open(page);
        await begin(page, 0, [0]);
        await page.keyboard.press('1');
        await expect(page.locator('#score')).toHaveText('10');
        expect(await page.evaluate(() => { addScore('Ruth', 10, 1); return loadScores().length; })).toBe(1);
    });
});

test.describe('every screen', () => {
    for (const [width, height] of [[320, 568], [360, 640], [390, 664], [480, 320], [512, 288], [568, 320], [750, 342], [667, 375], [768, 1024], [1280, 600], [1920, 1080]]) {
        test(`fits ${width}×${height} without scrolling, verses and all`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page);
            const bad = await page.evaluate(() => {
                const wrong = [];
                const check = (what) => {
                    const doc = document.documentElement;
                    if (doc.scrollHeight > innerHeight || doc.scrollWidth > innerWidth) wrong.push(`${what} scrolls`);
                    for (const el of document.querySelectorAll('#game button, .face, .stat, #song-name, #rule, #message')) {
                        if (!el.checkVisibility()) continue;
                        const b = el.getBoundingClientRect();
                        if (b.left < -0.5 || b.top < -0.5 || b.right > innerWidth + 0.5 || b.bottom > innerHeight + 0.5) wrong.push(`${what} ${el.id || el.className}`);
                        if (el.scrollWidth > el.clientWidth + 1 && el.matches('#song-name, #rule, #message')) wrong.push(`${what} ${el.id} is cut`);
                    }
                };
                SONGS.forEach((s, i) => {
                    startGame(i);
                    check(`song ${i + 1}`);
                    game.melody[0] = s.pads - 1; // the last instrument has the longest name
                    game.score = 12345;
                    takeTurn();
                    strike(0);
                    check(`slip ${i + 1}`);
                    if (s.goal === Infinity) return;
                    while (game.phase === 'play') { takeTurn(); strike(game.melody[game.at]); }
                    check(`verse ${i + 1}`);
                    const told = document.querySelector('#told');
                    if (told.scrollHeight > told.clientHeight + 1) wrong.push(`verse ${i + 1} is too long`);
                });
                return wrong;
            });
            expect(bad).toEqual([]);
            const ring = await page.locator('#ring').boundingBox();
            expect(ring.width).toBeGreaterThan(Math.min(width, height, 1000) * 0.55);
        });
    }
});
