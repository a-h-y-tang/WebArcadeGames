// Levels, falls, scores and saves, in the page.
const { test, expect } = require('@playwright/test');
const H = require('./helpers');

const { open, openLevel, clearLevel, fall, pass, SAVE, SCORES } = H;
const row = (name, score, level = 1) => ({ name, score, level });
const FIVE = [row('Ann', 9000, 80), row('Ben', 8000, 70), row('Cal', 7000, 60), row('Dot', 6500, 50), row('Eve', 6000, 40)];
const savedScores = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), SCORES);
const saved = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), SAVE);

test.describe('clearing a level', () => {
    test('shows what the score is made of, and adds up', async ({ page }) => {
        await open(page);
        await clearLevel(page, 1, { allCoins: true });
        // 1000 for the level, 3 coins, no checkpoint gone back to, no falls.
        await expect(page.locator('#clear-total')).toHaveText('2,600');
        await expect(page.locator('#clear-lines')).toContainText('600');
        await expect(page.locator('#clear-lines')).toContainText('1,000');
        expect((await saved(page)).stats[0]).toEqual({ prog: 100, noChk: true, prac: false });
    });

    test('a top five score is stored at once, and signing it changes the name', async ({ page }) => {
        await open(page);
        await clearLevel(page, 1, { allCoins: true });
        expect(await savedScores(page)).toEqual([row('Friend', 2600)]);
        await page.locator('#name-input').fill('Ruth <b>x</b> and more');
        await page.locator('#name-form button').click();
        await expect(page.locator('#name-form')).toBeHidden();
        expect((await savedScores(page))[0].name).toBe('Ruth <b>x</b');
        await expect(page.locator('#clear-overlay .score-table .mine')).toContainText('Ruth <b>x</b');
        await page.reload();
        await page.locator('#level-select-scores-btn').click();
        await expect(page.locator('#scores-overlay')).toContainText('Ruth <b>x</b');
        await expect(page.locator('#scores-overlay')).toContainText('2,600');
    });

    test('the last name signed is offered next time', async ({ page }) => {
        await open(page, { 'leaped-over-a-wall-name': 'Naomi' });
        await clearLevel(page);
        await expect(page.locator('#name-input')).toHaveValue('Naomi');
        expect((await savedScores(page))[0].name).toBe('Naomi');
    });

    test('a score below the five is not asked for a name', async ({ page }) => {
        await open(page, { [SCORES]: FIVE });
        await clearLevel(page);
        await expect(page.locator('#name-form')).toBeHidden();
        expect(await savedScores(page)).toEqual(FIVE);
    });

    test('a better score takes its place and the fifth drops off', async ({ page }) => {
        await open(page, { [SCORES]: FIVE });
        await clearLevel(page, 100);
        const list = await savedScores(page);
        expect(list).toHaveLength(5);
        expect(list.map((s) => s.name)).not.toContain('Eve');
        expect(list.find((s) => s.name === 'Friend').level).toBe(100);
    });

    test('goes on to the next level', async ({ page }) => {
        await open(page);
        await clearLevel(page);
        await page.locator('#clear-next-btn').click();
        await expect(page.locator('#biome-name')).toContainText('LEVEL 2');
        expect(await page.evaluate(() => [menu, state.status])).toEqual([null, 'ready']);
    });

    test('a key still held from the run does not press a button or sign the score', async ({ page }) => {
        await open(page);
        await openLevel(page);
        await H.play(page, H.wayThrough(1));
        await page.keyboard.down('Space');
        await pass(page, 6);
        await expect(page.locator('#clear-overlay')).toBeVisible();
        for (let i = 0; i < 5; i++) await page.keyboard.down('Space');
        await page.keyboard.up('Space');
        await expect(page.locator('#clear-overlay')).toBeVisible();
        await expect(page.locator('#name-form')).toBeVisible();
        await expect(page.locator('#name-input')).toHaveValue('');
    });

    test('leaving while the runner goes into the goal still counts the clear', async ({ page }) => {
        await open(page);
        await openLevel(page);
        await H.play(page, H.wayThrough(1, { allCoins: true }));
        expect(await page.evaluate(() => state.status)).toBe('arriving');
        await page.locator('#hamburger').click();
        expect(await savedScores(page)).toEqual([row('Friend', 2600)]);
        expect((await saved(page)).stats[0]).toEqual({ prog: 100, noChk: true, prac: false });
        expect((await saved(page)).coins).toBe(3 + 10 + 25); // and two trophies
    });

    test('a practice clear gives a badge and no score', async ({ page }) => {
        await open(page);
        await openLevel(page);
        await page.locator('#practice-btn').click();
        await H.play(page, H.wayThrough(1));
        await pass(page, 6);
        await expect(page.locator('#clear-overlay')).toContainText('PRACTICE');
        expect(await savedScores(page)).toBe(null);
        expect((await saved(page)).stats[0]).toEqual({ prog: 0, noChk: false, prac: true });
    });
});

test.describe('points', () => {
    const scoreFor = (page, number, how) => page.evaluate(([n, h]) => scoreFor(LEVELS[n - 1], h).total, [number, how]);

    test('later levels are worth more, and falls take away at most half', async ({ page }) => {
        await open(page);
        const plain = { coins: 0, falls: 0, usedCheckpoint: true };
        expect(await scoreFor(page, 1, plain)).toBe(1000);
        expect(await scoreFor(page, 100, plain)).toBe(5950);
        expect(await scoreFor(page, 101, plain)).toBe(6000);
        expect(await scoreFor(page, 1, { ...plain, falls: 3 })).toBe(700);
        expect(await scoreFor(page, 1, { ...plain, falls: 99 })).toBe(500);
        expect(await scoreFor(page, 1, { coins: 2, falls: 1, usedCheckpoint: false })).toBe(2300);
    });
});

test.describe('falling', () => {
    test('the best percentage is kept, and the run starts again', async ({ page }) => {
        await open(page);
        await openLevel(page);
        await fall(page);
        const best = (await saved(page)).stats[0].prog;
        expect(best).toBeGreaterThan(0);
        await pass(page, 1);
        expect(await page.evaluate(() => [state.status, state.attempts])).toEqual(['running', 2]);
        await expect(page.locator('#attempts')).toHaveText('2');
        await expect(page.locator('#best-perc')).toHaveText(`${best}%`);
    });

    test('leaving in the middle keeps the best percentage too', async ({ page }) => {
        await open(page);
        await openLevel(page);
        await H.play(page, H.wayThrough(1, { until: 9000 }));
        await page.locator('#pause-btn').click();
        await page.locator('#pause-exit-btn').click();
        expect((await saved(page)).stats[0].prog).toBeGreaterThan(20);
        await expect(page.locator('.level-card').first()).not.toContainText(/^.*\b0%/);
    });

    test('a fall does not follow the player into another level', async ({ page }) => {
        await open(page);
        await openLevel(page);
        await fall(page);
        await page.locator('#hamburger').click();
        await page.locator('.level-card').nth(1).click();
        await page.waitForTimeout(1000);
        expect(await page.evaluate(() => [state.level.index, state.status, state.attempts])).toEqual([1, 'ready', 1]);
    });

    /** Goes past the first checkpoint and a coin after it, then falls. */
    const fallPastCheckpoint = async (page) => {
        await openLevel(page);
        await page.evaluate(() => {
            const place = Object.assign(state.course.checkpoints[0], { up: true, y: 580 });
            state.course.coins = [{ id: 0, x: place.x + 200, y: place.y + 20 }];
            state.course.solids = [{ type: 'wheel', x: place.x + 420, y: 600, r: 60, left: place.x + 360, right: place.x + 480 }];
            state.course.gates = [];
            state.status = 'running';
            state.run.scroll = place.x - 500;
            for (let i = 0; i < 600 && state.status === 'running'; i++) tickGame();
        });
    };

    test('a checkpoint is gone back to, and a coin past it cannot be caught twice', async ({ page }) => {
        await open(page);
        await fallPastCheckpoint(page);
        expect(await page.evaluate(() => state.run.coins.size)).toBe(1);
        for (let n = 0; n < 3; n++) {
            await pass(page, 0.85);
            expect(await page.evaluate(() => state.run.scroll)).toBeGreaterThan(3000);
            await page.evaluate(() => { for (let i = 0; i < 600 && state.status === 'running'; i++) tickGame(); });
        }
        expect(await page.evaluate(() => state.run.coins.size)).toBe(1);
        expect(await page.evaluate(() => state.usedCheckpoint)).toBe(true);
    });

    test('with checkpoints off it goes back to the start, and that is remembered', async ({ page }) => {
        await open(page);
        await openLevel(page);
        await page.locator('#auto-chk-btn').click();
        await fallPastCheckpoint(page);
        await pass(page, 0.85);
        expect(await page.evaluate(() => state.run.scroll)).toBeLessThan(200);
        await page.reload();
        await expect(page.locator('#auto-chk-btn')).toContainText('OFF');
    });

    test('practice marks are set and taken away with Z and X', async ({ page }) => {
        await open(page);
        await openLevel(page);
        await page.keyboard.press('KeyZ');
        expect(await page.evaluate(() => state.marks.length)).toBe(0); // not in practice
        await page.locator('#practice-btn').click();
        await page.evaluate(() => { state.status = 'running'; for (let i = 0; i < 60; i++) tickGame(); });
        await page.keyboard.press('KeyZ');
        expect(await page.evaluate(() => state.marks.length)).toBe(1);
        await page.evaluate(() => { for (let i = 0; i < 6000 && state.status === 'running'; i++) tickGame(); });
        await pass(page, 0.85);
        expect(await page.evaluate(() => state.run.scroll)).toBeGreaterThan(150);
        await page.keyboard.press('KeyX');
        expect(await page.evaluate(() => state.marks.length)).toBe(0);
    });
});

test.describe('the keys', () => {
    test('holding a key in hail turns it once, not over and over', async ({ page }) => {
        await open(page);
        await openLevel(page);
        await page.evaluate(() => { state.course.solids = []; state.course.gates = []; state.run.mode = 'hail'; });
        await page.keyboard.down('Space');
        let turns = 0;
        for (let i = 0; i < 12; i++) {
            await page.keyboard.down('Space');
            turns += await page.evaluate(() => { let n = 0; for (let t = 0; t < 30; t++) { tickGame(); n += state.run.events.filter((e) => e.type === 'leap').length; } return n; });
        }
        expect(turns).toBeLessThanOrEqual(1);
    });

    test('the whole menu works from the keyboard', async ({ page }) => {
        await open(page);
        await page.locator('.level-card').nth(2).focus();
        await page.keyboard.press('Enter');
        await expect(page.locator('#biome-name')).toContainText('LEVEL 3');
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => state.status)).toBe('running');
        await page.keyboard.press('Escape');
        await expect(page.locator('#pause-overlay')).toBeVisible();
        await page.locator('#pause-shop-btn').focus();
        await page.keyboard.press('Space');
        await expect(page.locator('#shop-overlay')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.locator('#pause-overlay')).toBeVisible();
        await page.keyboard.press('Escape');
        expect(await page.evaluate(() => [menu, state.paused])).toEqual([null, false]);
    });

    test('P pauses on a keyboard where P is elsewhere', async ({ page }) => {
        await open(page);
        await openLevel(page);
        await page.keyboard.press('Space');
        const key = (init) => page.evaluate((i) => { window.dispatchEvent(new KeyboardEvent('keydown', i)); return state.paused; }, init);
        expect(await key({ key: 'l', code: 'KeyP' })).toBe(false);
        expect(await key({ key: 'p', code: 'KeyR' })).toBe(true);
    });

    test('a shortcut of the browser is left alone', async ({ page }) => {
        await open(page);
        await openLevel(page);
        await page.keyboard.press('Space');
        await page.keyboard.press('Control+KeyP');
        expect(await page.evaluate(() => state.paused)).toBe(false);
    });
});

test.describe('around the run', () => {
    test('the shop and the trophies pause a run and lead back to it', async ({ page }) => {
        await open(page);
        for (const name of ['shop', 'achievements']) {
            await openLevel(page);
            await page.keyboard.press('Space');
            await page.locator(`#${name}-btn`).click();
            expect(await page.evaluate(() => state.paused)).toBe(true);
            await page.locator(`#close-${name}`).click();
            await expect(page.locator('#pause-overlay')).toBeVisible();
            await page.locator('#pause-resume-btn').click();
            expect(await page.evaluate(() => [state.paused, state.level.index])).toEqual([false, 0]);
        }
    });

    test('the game waits when the window is left', async ({ page }) => {
        await open(page);
        await openLevel(page);
        await page.keyboard.press('Space');
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        await expect(page.locator('#pause-overlay')).toBeVisible();
    });

    test('sound starts with the first press', async ({ page }) => {
        await open(page);
        await page.locator('.level-card').first().click();
        await page.keyboard.press('Space');
        await expect.poll(() => page.evaluate(() => audio && audio.state)).toBe('running');
    });

    test('a hidden level says how it is opened, and opens', async ({ page }) => {
        page.on('dialog', () => { throw new Error('no browser dialogs'); });
        await open(page);
        const hidden = page.locator('.level-card').nth(102);
        await expect(hidden).toContainText('LOCKED');
        await hidden.click();
        await expect(page.locator('#toast')).toContainText('Clear Level 1');
        await expect(page.locator('#level-select-overlay')).toBeVisible();
        await clearLevel(page);
        await page.locator('#clear-levels-btn').click();
        await expect(hidden).not.toContainText('LOCKED');
        await hidden.click();
        await expect(page.locator('#biome-name')).toContainText(/brightness was as the light/i);
    });

    test('the home screen leads to the next level that is not cleared', async ({ page }) => {
        const stats = (cleared) => ({ [SAVE]: { stats: Array.from({ length: cleared }, () => ({ prog: 100 })) } });
        await open(page, stats(7));
        await page.locator('#continue-btn').click();
        await expect(page.locator('#biome-name')).toContainText('LEVEL 8');
        await open(page, stats(100));
        await expect(page.locator('#continue-btn')).toHaveText('▶ PLAY A HIDDEN LEVEL');
    });

    test('coins won with a trophy can win the next', async ({ page }) => {
        await open(page, { [SAVE]: { coins: 90 } });
        await clearLevel(page);
        expect((await saved(page)).unlockedAchievements).toEqual(expect.arrayContaining(['level_1', 'rich']));
    });

    test('the shop sells, and puts on', async ({ page }) => {
        await open(page, { [SAVE]: { coins: 30 } });
        await page.locator('#level-select-shop-btn').click();
        await page.locator('.shop-card', { hasText: 'FINE GOLD' }).locator('button').click();
        await expect(page.locator('#shop-coin-display')).toContainText('20');
        await expect(page.locator('.shop-card', { hasText: 'FINE GOLD' })).toContainText('WEARING');
        await page.locator('.shop-card', { hasText: 'AMETHYST' }).locator('button').click({ force: true });
        await expect(page.locator('#shop-coin-display')).toContainText('20');
        await page.reload();
        expect(await page.evaluate(() => game.worn.skins)).toBe('gold');
    });
});

test.describe('saves', () => {
    test('a save from before the new name keeps everything', async ({ page }) => {
        await open(page, { [SAVE]: {
            coins: 77, equipped: { skins: 'gold', trails: 'fire', deaths: 'pixel' },
            stats: [{ prog: 100, noChk: false, prac: true }, { prog: 42, noChk: false, prac: false }],
            unlockedSecrets: ['VOID SINGULARITY'], unlockedAchievements: ['level_1', 'practice', 'first_death'], totalJumps: 12, totalDeaths: 9,
            settings: { volume: 0.5, particles: false, showFPS: false, musicEnabled: false },
            unlockedSkins: ['cyan', 'gold'], unlockedTrails: ['classic', 'fire'], unlockedDeaths: ['explode', 'pixel'],
        } });
        expect(await page.evaluate(() => [game.coins, game.leaps, game.falls, game.worn, game.levels[1].best, game.open[102], game.settings.volume, game.settings.sound]))
            .toEqual([77, 12, 9, { skins: 'gold', trails: 'fire', deaths: 'pixel' }, 42, true, 0.5, false]);
        await expect(page.locator('.level-card').nth(1)).toContainText('42%');
    });

    for (const [what, save, scores] of [
        ['cut short', '{"coins": 4', '[{"na'],
        ['the wrong shape', '[1,2]', '{"a":1}'],
        ['full of nonsense', { coins: 'lots', stats: [null, { prog: -5 }, { prog: 900 }], equipped: { skins: 'nope' }, settings: 7, unlockedSkins: 'x' }, [null, 5, { name: 3 }, { name: 'A', score: -1, level: 1 }, { name: 'B', score: 5, level: 999 }]],
    ]) {
        test(`a save that is ${what} does not stop the game`, async ({ page }) => {
            await open(page, { [SAVE]: save, [SCORES]: scores });
            await expect(page.locator('.level-card')).toHaveCount(110);
            expect(await page.evaluate(() => [game.coins, game.worn.skins, loadScores()])).toEqual([0, 'cyan', []]);
            expect(await page.evaluate(() => game.levels.every((l) => l.best >= 0 && l.best <= 100))).toBe(true);
        });
    }

    test('two windows do not undo each other', async ({ page, context }) => {
        await open(page, { [SAVE]: { coins: 30 } });
        const other = await context.newPage();
        await open(other);
        await other.evaluate(() => { shopTab = 'skins'; buyOrWear('gold'); });
        await expect.poll(() => page.evaluate(() => game.coins)).toBe(20);
        await openLevel(page);
        await fall(page);
        expect((await saved(page)).unlockedSkins).toContain('gold');
    });

    test('the leaps of a run are kept when it is left', async ({ page }) => {
        await open(page, { [SAVE]: { stats: [{ prog: 90 }] } });
        await openLevel(page);
        await H.play(page, H.wayThrough(1, { until: 4000 }));
        await page.locator('#hamburger').click();
        expect((await saved(page)).totalJumps).toBeGreaterThan(0);
    });

    test('the game plays, and keeps scores, when the browser will not store', async ({ page }) => {
        await page.addInitScript(() => {
            Storage.prototype.setItem = () => { throw new Error('full'); };
            Storage.prototype.getItem = () => { throw new Error('blocked'); };
        });
        await open(page);
        await clearLevel(page);
        await page.locator('#clear-levels-btn').click();
        await page.locator('#level-select-scores-btn').click();
        await expect(page.locator('#scores-overlay .score-table tbody tr')).toHaveCount(1);
    });
});
