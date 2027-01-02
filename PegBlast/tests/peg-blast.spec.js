// The game as a player meets it, by keyboard and mouse.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');
const { KEYS, five, open, begin, dropBall, lose, clearCall, settle, stored } = require('./helpers');

const ROOT = path.resolve(__dirname, '../..');
const title = (page) => page.locator('#overlay-title');
const overlay = (page) => page.locator('#overlay');

test.afterEach(async ({ page }) => { expect(page.gameErrors || []).toEqual([]); });

test.describe('the menu', () => {
    test('names the game, says what to do, and starts with Space', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('Peg Blast');
        await expect(title(page)).toHaveText('Peg Blast');
        await expect(page.locator('#overlay-sub')).toContainText('gold');
        await expect(page.locator('#picker')).toBeHidden();
        await page.keyboard.press('Space');
        await expect(overlay(page)).toBeHidden();
        await expect(page.locator('#balls')).toHaveText('10');
        await expect(page.locator('#call')).toHaveText('1/12');
        await expect(page.locator('#gold')).toHaveText('12');
    });

    test('starts from any call already reached', async ({ page }) => {
        await open(page, { [KEYS.reached]: '3' });
        await expect(page.locator('#pick-name')).toContainText('3. ');
        await page.locator('#btn-forward').click({ force: true }); // aria-disabled
        await expect(page.locator('#pick-name')).toContainText('3. ');
        await page.locator('#btn-back').click();
        await page.locator('#btn-start').click();
        await expect(page.locator('#call')).toHaveText('2/12');
    });

    test('opens the high scores, and goes back', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        await expect(page.locator('#scores tbody tr').first()).toContainText('Player 1');
        await page.locator('#btn-home').click();
        await expect(page.locator('#btn-start')).toBeVisible();
    });

    test('says so when there are no scores yet', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await expect(page.locator('#scores')).toBeHidden();
    });
});

test.describe('playing', () => {
    test.beforeEach(async ({ page }) => { await open(page); await begin(page); });
    const aim = (page) => page.evaluate(() => run.aim);
    const at = (page, x, y) => page.evaluate(([wx, wy]) => {
        const { left, top } = canvas.getBoundingClientRect();
        return { x: left + view.x + wx * view.scale, y: top + view.y + wy * view.scale };
    }, [x, y]);

    test('arrows and A/D turn the horn: a tap a little, a hold a lot', async ({ page }) => {
        for (const [right, left] of [['ArrowRight', 'ArrowLeft'], ['d', 'a']]) {
            await page.evaluate(() => setAim(run, 0));
            await page.keyboard.press(right);
            const nudge = await aim(page);
            expect(nudge).toBeGreaterThan(0);
            expect(nudge).toBeLessThan(0.05);
            await page.keyboard.press(left);
            expect(await aim(page)).toBeCloseTo(0);
        }
        await page.keyboard.down('ArrowRight');
        await expect.poll(() => aim(page)).toBeGreaterThan(0.4);
        await page.keyboard.up('ArrowRight');
        const stopped = await aim(page);
        await page.waitForTimeout(100);
        expect(await aim(page)).toBe(stopped);
    });

    test('the mouse aims at what it points to, at any window size', async ({ page }) => {
        for (const size of [{ width: 1280, height: 720 }, { width: 700, height: 900 }]) {
            await page.setViewportSize(size);
            await page.waitForTimeout(100);
            const p = await at(page, 330, 300);
            await page.mouse.move(p.x, p.y);
            const want = await page.evaluate(() => { const r = newRun(0); aimAt(r, 330, 300); return r.aim; });
            expect(await aim(page)).toBeCloseTo(want, 1);
        }
    });

    test('Space and a click each fire one ball', async ({ page }) => {
        await page.keyboard.press('Space');
        await expect(page.locator('#balls')).toHaveText('9');
        await page.evaluate(() => { run.ball = null; });
        const p = await at(page, 320, 400);
        await page.mouse.click(p.x, p.y);
        await expect(page.locator('#balls')).toHaveText('8');
    });

    test('holding Space fires only once, and a right click never', async ({ page }) => {
        await page.keyboard.down('Space');
        await page.evaluate(() => { run.ball = null; });
        await page.keyboard.down('Space'); // a repeat
        await page.keyboard.up('Space');
        const p = await at(page, 320, 400);
        await page.mouse.click(p.x, p.y, { button: 'right' });
        await expect(page.locator('#balls')).toHaveText('9');
    });

    test('browser shortcuts such as Ctrl+D do not turn the horn', async ({ page }) => {
        await page.keyboard.press('Control+d');
        expect(await aim(page)).toBe(0);
    });

    test('changing direction without letting go first turns the new way', async ({ page }) => {
        await page.keyboard.down('ArrowRight');
        await page.keyboard.down('ArrowLeft');
        await page.keyboard.up('ArrowRight');
        await expect.poll(() => aim(page)).toBeLessThan(-0.2);
        await page.keyboard.up('ArrowLeft');
    });

    test('hits show in the header at once', async ({ page }) => {
        await page.evaluate(() => {
            const gold = run.pegs.find((p) => p.type === 'gold');
            const [x, y] = [gold.x, gold.y - 17];
            run.ball = { x, y, vx: 0, vy: 200, age: 0, rest: { x, y, age: 0 } };
            tick();
        });
        await expect(page.locator('#score')).toHaveText('100');
        await expect(page.locator('#gold')).toHaveText('11');
    });

    test('the clock moves the ball by itself, and the picture with it', async ({ page }) => {
        await page.evaluate(() => { autoRun = true; });
        await page.keyboard.press('Space');
        const y = await page.evaluate(() => run.ball.y);
        await expect.poll(() => page.evaluate(() => (run.ball ? run.ball.y : 999))).toBeGreaterThan(y + 20);
        expect(await page.evaluate(() => {
            const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
            return new Set(Array.from({ length: 4000 }, (_, i) => d[i * 4 * 97 % d.length & ~3])).size;
        })).toBeGreaterThan(10);
    });

    test('P, Escape and the button pause; nothing fires meanwhile', async ({ page }) => {
        for (const key of ['p', 'Escape']) {
            await page.keyboard.press(key);
            await expect(title(page)).toHaveText('Paused');
            await page.keyboard.press(key);
            await expect(overlay(page)).toBeHidden();
        }
        await page.locator('#btn-pause').click();
        await expect(title(page)).toHaveText('Paused');
        await page.keyboard.press('Space');
        await expect(overlay(page)).toBeHidden();
        await expect(page.locator('#balls')).toHaveText('10');
    });

    test('looking away pauses, and lets go of the keys', async ({ page }) => {
        await page.keyboard.down('ArrowLeft');
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        await expect(title(page)).toHaveText('Paused');
        await page.locator('#btn-start').click();
        const a = await aim(page);
        await page.waitForTimeout(350);
        expect(await aim(page)).toBe(a);
    });
});

test.describe('the end of a call', () => {
    test('a cleared call pays for the balls in hand and leads to the next', async ({ page }) => {
        await open(page);
        await begin(page);
        await clearCall(page, 4);
        await expect(title(page)).toHaveText('Call 1 answered!');
        await expect(page.locator('#overlay-score')).toHaveText('2000 points');
        await expect(page.locator('#overlay-sub')).toContainText('Sinai, with 2000 points');
        expect(await page.evaluate(() => loadReached())).toBe(2);
        await page.keyboard.press('Space'); // left over from play
        await expect(overlay(page)).toBeVisible();
        await settle(page);
        await page.keyboard.press('Space');
        await expect(page.locator('#call')).toHaveText('2/12');
        await expect(page.locator('#score')).toHaveText('2000');
        await expect(page.locator('#balls')).toHaveText('10');
    });

    test('closing the page on a cleared call continues at the next', async ({ page }) => {
        await open(page);
        await begin(page);
        await clearCall(page, 2);
        await page.reload();
        await page.locator('#btn-continue').click();
        await expect(page.locator('#call')).toHaveText('2/12');
        await expect(page.locator('#score')).toHaveText('1000');
    });

    test('the twelfth call ends the journey', async ({ page }) => {
        await open(page);
        await begin(page, 11);
        await clearCall(page, 1);
        await expect(title(page)).toContainText('twelve calls');
        await expect(page.locator('#name-form')).toBeVisible();
        expect(await stored(page, KEYS.save)).toBeNull();
    });

    test('running out of balls ends the run, and the same call can be tried again', async ({ page }) => {
        await open(page);
        await begin(page, 3);
        await lose(page, 0);
        await expect(title(page)).toHaveText('No balls left');
        await expect(page.locator('#name-form')).toBeHidden();
        await settle(page);
        await page.keyboard.press('Space');
        await expect(page.locator('#call')).toHaveText('4/12');
    });
});

test.describe('high scores', () => {
    test('a top five score is kept at once, then signed', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await begin(page, 1);
        await lose(page, 75000);
        expect((await stored(page, KEYS.scores))[2]).toEqual({ name: 'Trumpeter', score: 75000, call: 2 });
        await settle(page);
        await page.locator('#name-input').fill('  Miriam ');
        await page.keyboard.press('Enter');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores .mine')).toContainText('Miriam');
        expect((await stored(page, KEYS.scores)).map((s) => s.score)).toEqual([90000, 80000, 75000, 70000, 60000]);
        await page.keyboard.press('Space');
        await lose(page, 99999);
        await expect(page.locator('#name-input')).toHaveValue('Miriam');
    });

    test('a score below the five is not asked for a name', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await begin(page);
        await lose(page, 4000);
        await expect(page.locator('#name-form')).toBeHidden();
        expect(await stored(page, KEYS.scores)).toEqual(five);
    });

    test('a name typed but not saved is still used', async ({ page }) => {
        await open(page);
        await begin(page);
        await lose(page, 700);
        await settle(page);
        await page.locator('#name-input').fill('Joel');
        await page.locator('#btn-home').click();
        expect((await stored(page, KEYS.scores))[0].name).toBe('Joel');
    });

    test('letters in a name do not play the game', async ({ page }) => {
        await open(page);
        await begin(page);
        await lose(page, 700);
        await settle(page);
        await page.locator('#name-input').pressSequentially('Pad a');
        await expect(page.locator('#name-input')).toHaveValue('Pad a');
        await expect(title(page)).toHaveText('No balls left');
    });

    test('names are shown as text, never as markup', async ({ page }) => {
        await open(page, { [KEYS.scores]: [{ name: '<img src=x>', score: 10, call: 1 }] });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores')).toContainText('<img src=x>');
        await expect(page.locator('#scores img')).toHaveCount(0);
    });
});

test.describe('coming back', () => {
    test('a run goes on after a reload, spent balls and all', async ({ page }) => {
        await open(page);
        await begin(page, 2);
        await page.keyboard.press('Space');
        await dropBall(page);
        await page.reload();
        await page.locator('#btn-continue').click();
        await expect(page.locator('#call')).toHaveText('3/12');
        await expect(page.locator('#balls')).toHaveText('9');
    });

    test('reloading in mid-flight does not give the ball back', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.keyboard.press('Space');
        await page.reload();
        await page.evaluate(() => { autoRun = false; });
        await page.locator('#btn-continue').click();
        await expect(page.locator('#balls')).toHaveText('9');
        expect(await page.evaluate(() => run.ball !== null)).toBe(true);
    });

    test('a run left for a new one still counts', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.evaluate(() => { run.score = 640; saveRun(run); showCard('paused'); });
        await page.locator('#btn-home').click();
        await expect(page.locator('#btn-continue')).toBeVisible();
        await page.locator('#btn-start').click();
        await expect(page.locator('#score')).toHaveText('0');
        expect((await stored(page, KEYS.scores))[0].score).toBe(640);
    });
});

test.describe('sound', () => {
    test('M and the button turn it off and on, and the choice is kept', async ({ page }) => {
        await open(page);
        const button = page.locator('#btn-sound');
        await expect(button).toHaveText('Sound: on');
        await button.click();
        await expect(button).toHaveText('Sound: off');
        await page.reload();
        await expect(button).toHaveText('Sound: off');
        await page.keyboard.press('m');
        await expect(button).toHaveText('Sound: on');
    });

    test('a browser without sound plays on in silence', async ({ page }) => {
        await page.addInitScript(() => { window.AudioContext = undefined; window.webkitAudioContext = undefined; });
        await open(page);
        await begin(page);
        await page.keyboard.press('Space');
        await expect(page.locator('#balls')).toHaveText('9');
    });
});

test('the multiplier is announced as it rises', async ({ page }) => {
    await open(page);
    await begin(page);
    await page.evaluate(() => {
        const gold = run.pegs.filter((p) => p.type === 'gold');
        for (const p of gold.slice(0, 3)) p.lit = true;
        const [x, y] = [gold[3].x, gold[3].y - 17];
        run.ball = { x, y, vx: 0, vy: 200, age: 0, rest: { x, y, age: 0 } };
        tick();
    });
    await expect(page.locator('#score')).toHaveText('200');
    await expect(page.locator('#live')).toContainText('times 2');
});

test('the button on a card says what it does', async ({ page }) => {
    await open(page);
    await begin(page);
    await page.keyboard.press('p');
    await expect(page.locator('#btn-start')).toHaveText('Resume');
    await page.keyboard.press('p');
    await clearCall(page);
    await expect(page.locator('#btn-start')).toHaveText('On to The Jubilee');
});

test('the board fits any window, and stays sharp', async ({ browser }) => {
    const page = await browser.newPage({ deviceScaleFactor: 2 });
    await open(page);
    await begin(page);
    for (const size of [{ width: 1920, height: 1080 }, { width: 1024, height: 600 }, { width: 360, height: 740 }, { width: 900, height: 420 }]) {
        await page.setViewportSize(size);
        await page.waitForTimeout(100);
        const m = await page.evaluate(() => {
            const b = canvas.getBoundingClientRect();
            return {
                left: view.x, top: view.y, right: view.x + W * view.scale - b.width, bottom: view.y + H * view.scale - b.height,
                over: b.bottom - innerHeight, sharp: canvas.width / b.width, board: (H * view.scale) / innerHeight, wide: (W * view.scale) / innerWidth,
            };
        });
        const at = `${size.width}×${size.height}`;
        expect(m.left, at).toBeGreaterThanOrEqual(-0.5);
        expect(m.top, at).toBeGreaterThanOrEqual(-0.5);
        expect(m.right, at).toBeLessThanOrEqual(0.5);
        expect(m.bottom, at).toBeLessThanOrEqual(0.5);
        expect(m.over, at).toBeLessThanOrEqual(0.5);
        expect(m.sharp, at).toBeCloseTo(2, 1);
        expect(Math.max(m.board, m.wide), at).toBeGreaterThan(0.85);
    }
    await page.close();
});

test('the game browser and the README list it', () => {
    const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'game-browser/src/assets/games.json'), 'utf8'));
    const entry = games.find((g) => g.id === 'peg-blast');
    expect(entry).toMatchObject({ name: 'Peg Blast', category: 'Puzzle', path: 'games/PegBlast/index.html' });
    expect(entry.description).toContain('twelve');
    expect(fs.existsSync(path.join(ROOT, 'PegBlast/screenshot.png'))).toBe(true);
    expect(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8')).toContain('| Peg Blast | [PegBlast/](PegBlast/) |');
});
