const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const GRACE = 600;                      // just past the result screen's grace period

const seed = (...scores) => scores.map((score, i) => ({ name: 'P' + (i + 1), score, round: 1 }));

/** Reloads with this list saved. */
async function withScores(page, list) {
    await page.evaluate((v) => localStorage.setItem('slime-volley-scores', v), typeof list === 'string' ? list : JSON.stringify(list));
    await page.reload();
}

const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('slime-volley-scores')));

/** Lands the ball on the far side ('p1' scores) or the near one, through the real rules. */
async function point(page, who, hits = 0) {
    await page.evaluate(([who, hits]) => {
        rally = hits;
        if (who === 'p1') { ai.x = 340; setBall(560, GROUND_Y - 20, 0, 400); }
        else { player.x = 40; setBall(220, GROUND_Y - 20, 0, 400); }
        const before = scoreP1 + scoreP2;
        for (let i = 0; i < 20 && scoreP1 + scoreP2 === before; i++) step(0.016);
    }, [who, hits]);
}

/** Plays a match against rival `i` (from 0) to `mine`-`theirs`, ending on the winner's point. */
async function match(page, i, mine, theirs) {
    await page.evaluate((i) => { unlocked = Math.max(unlocked, i); selectRival(i); startGame(); }, i);
    const won = mine > theirs;
    for (let k = 0; k < mine - (won ? 1 : 0); k++) await point(page, 'p1');
    for (let k = 0; k < theirs - (won ? 0 : 1); k++) await point(page, 'p2');
    await point(page, won ? 'p1' : 'p2');
}

test.beforeEach(async ({ page }) => { await page.goto(GAME_URL); });

test.describe('the score', () => {
    test('a point won is worth ten a round, and one for each hit in its rally', async ({ page }) => {
        await page.evaluate(() => { unlocked = 2; selectRival(2); startGame(); });
        await point(page, 'p1', 6);
        await expect(page.locator('#points')).toHaveText('36');
        await point(page, 'p1');
        await expect(page.locator('#points')).toHaveText('66');
    });

    test('a point lost costs nothing and earns nothing', async ({ page }) => {
        await page.evaluate(() => startGame());
        await point(page, 'p1');
        await point(page, 'p2', 9);
        await expect(page.locator('#points')).toHaveText('10');
    });

    test('winning adds the margin, and the result says the total', async ({ page }) => {
        await match(page, 1, 7, 3);     // 7 x 20, then 4 x 20 for the margin
        await expect(page.locator('#overlay-score')).toContainText('220 points');
        expect((await saved(page))[0].score).toBe(220);
    });

    test('a lost match still counts what was won', async ({ page }) => {
        await match(page, 0, 3, 7);
        expect(await saved(page)).toMatchObject([{ score: 30, round: 1 }]);
    });

    test('a new match starts from nothing', async ({ page }) => {
        await match(page, 0, 7, 0);
        await page.evaluate(() => startGame());
        await expect(page.locator('#points')).toHaveText('0');
    });

    test('a match without a point is not worth signing', async ({ page }) => {
        await match(page, 0, 0, 7);
        await expect(page.locator('#name-form')).toBeHidden();
        expect(await saved(page)).toBeNull();
    });
});

test.describe('signing the top five', () => {
    test('a top five score asks for a name and keeps it', async ({ page }) => {
        await match(page, 0, 7, 2);
        await expect(page.locator('#name-form')).toBeVisible();
        await page.locator('#name-input').fill('Ruth');
        await page.locator('#name-form button').click();
        await expect(page.locator('#name-form')).toBeHidden();
        expect(await saved(page)).toEqual([{ name: 'Ruth', score: 120, round: 1 }]);
        await page.reload();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
        await expect(page.locator('#scores tbody tr')).toContainText('Ruth');
        await expect(page.locator('#scores tbody tr')).toContainText('120');
    });

    test('Enter saves, and the next match remembers the name', async ({ page }) => {
        await match(page, 0, 7, 2);
        await page.locator('#name-input').fill('Ruth');
        await page.keyboard.press('Enter');
        await match(page, 0, 7, 0);
        await expect(page.locator('#name-input')).toHaveValue('Ruth');
    });

    test('going on without saving keeps the score, under the name in the box', async ({ page }) => {
        await match(page, 0, 7, 2);
        await page.locator('#name-input').fill('Boaz');
        await page.locator('#btn-start').click();
        expect(await saved(page)).toMatchObject([{ name: 'Boaz', score: 120 }]);
    });

    test('closing the page on the result keeps the score', async ({ page }) => {
        await match(page, 0, 7, 2);
        await page.reload();
        expect(await saved(page)).toEqual([{ name: 'Player', score: 120, round: 1 }]);
    });

    test('an emptied box signs Player, not the last name', async ({ page }) => {
        await page.evaluate(() => localStorage.setItem('slime-volley-name', 'Ruth'));
        await match(page, 0, 7, 2);
        await page.locator('#name-input').fill('   ');
        await page.locator('#name-form button').click();
        expect(await saved(page)).toMatchObject([{ name: 'Player' }]);
    });

    test('a score below a full list is not asked for', async ({ page }) => {
        await withScores(page, seed(900, 800, 700, 600, 500));
        await match(page, 0, 7, 2);
        await expect(page.locator('#name-form')).toBeHidden();
        expect((await saved(page)).map((s) => s.score)).toEqual([900, 800, 700, 600, 500]);
    });

    test('a score in the middle pushes the last one out', async ({ page }) => {
        await withScores(page, seed(900, 800, 50, 40, 30));
        await match(page, 0, 7, 2);
        const list = await saved(page);
        expect(list.map((s) => s.score)).toEqual([900, 800, 120, 50, 40]);
    });

    test('between equal scores the older one stays ahead', async ({ page }) => {
        await withScores(page, seed(120, 120));
        await match(page, 0, 7, 2);
        await page.locator('#name-input').fill('New');
        await page.locator('#name-form button').click();
        expect((await saved(page)).map((s) => s.name)).toEqual(['P1', 'P2', 'New']);
    });

    test('letters that are also controls can be typed', async ({ page }) => {
        await match(page, 0, 7, 2);
        await page.locator('#name-input').fill('');
        await page.locator('#name-input').pressSequentially('Wade P');
        await expect(page.locator('#name-input')).toHaveValue('Wade P');
        expect(await page.evaluate(() => [state, chosen, player.dir])).toEqual(['over', 1, 0]);
    });

    test('Space goes to the name first, then on to the next match', async ({ page }) => {
        await match(page, 0, 7, 2);
        await page.waitForTimeout(GRACE);
        await page.keyboard.press('Space');
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Ruth');
        await page.keyboard.press('Enter');
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level])).toEqual(['running', 1]);
        expect(await saved(page)).toMatchObject([{ name: 'Ruth' }]);
    });

    test('a name is shown as text, never as markup, and is cut to twelve letters', async ({ page }) => {
        await withScores(page, [{ name: '<img src=x onerror=alert(1)>', score: 10, round: 1 }]);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores img')).toHaveCount(0);
        await expect(page.locator('#scores tbody td').nth(1)).toHaveText('<img src=x o');
    });
});

test.describe('the high score list', () => {
    test('opens from the home screen and closes again', async ({ page }) => {
        await withScores(page, seed(90, 80));
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(2);
        await expect(page.locator('#btn-start')).toBeHidden();
        await page.locator('#btn-back').click();
        await expect(page.locator('#scores-panel')).toBeHidden();
        await expect(page.locator('#btn-start')).toBeVisible();
        expect(await page.evaluate(() => state)).toBe('idle');
    });

    test('says so when it is empty', async ({ page }) => {
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores-empty')).toBeVisible();
        await expect(page.locator('#scores')).toBeHidden();
    });

    test('works by keyboard, and no key starts a match behind it', async ({ page }) => {
        await page.evaluate(() => { unlocked = 3; selectRival(2); });
        await page.locator('#btn-scores').focus();
        await page.keyboard.press('Space');
        await expect(page.locator('#scores-panel')).toBeVisible();
        await page.keyboard.press('ArrowLeft');
        expect(await page.evaluate(() => [state, chosen])).toEqual(['idle', 2]);
        await page.keyboard.press('Space');         // on the Back button
        await expect(page.locator('#scores-panel')).toBeHidden();
        expect(await page.evaluate(() => state)).toBe('idle');
        await page.locator('#btn-scores').click();
        await page.keyboard.press('Escape');
        await expect(page.locator('#scores-panel')).toBeHidden();
    });

    test('marks the score just made', async ({ page }) => {
        await withScores(page, seed(900, 30));
        await match(page, 0, 7, 2);
        await page.locator('#name-form button').click();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tr.new')).toHaveCount(1);
        await expect(page.locator('#scores tr.new')).toContainText('120');
    });

    test('a damaged list is ignored, and its good rows are kept', async ({ page }) => {
        for (const bad of ['{oops', '7', 'null', '{"a":1}']) {
            await withScores(page, bad);
            await page.locator('#btn-scores').click();
            await expect(page.locator('#scores-empty')).toBeVisible();
        }
        await withScores(page, [null, { name: 'A', score: -4, round: 1 }, { name: 'B', score: '9', round: 1 },
            { name: 'C', score: 5, round: 13 }, { name: 7, score: 5, round: 1 }, { name: 'Good', score: 5, round: 2 }]);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
        await expect(page.locator('#scores tbody tr')).toContainText('Good');
    });

    test('is kept in memory when storage is blocked', async ({ page }) => {
        await page.addInitScript(() => {
            Storage.prototype.getItem = () => { throw new Error('blocked'); };
            Storage.prototype.setItem = () => { throw new Error('blocked'); };
        });
        await page.reload();
        await match(page, 0, 7, 2);
        await page.locator('#name-form button').click();
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
    });

    for (const [w, h] of [[1280, 720], [360, 640], [568, 320]]) {
        test(`the list, the form and the result fit the court at ${w}x${h}`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            await withScores(page, seed(99999, 88888, 77777, 10, 9));
            const clipped = () => page.evaluate(() => {
                const o = overlay.getBoundingClientRect();
                return [...overlay.querySelectorAll('h2, p, button, input, tr')]
                    .filter((e) => e.offsetParent)
                    .filter((e) => { const b = e.getBoundingClientRect(); return b.top < o.top - 1 || b.bottom > o.bottom + 1 || b.left < o.left - 1 || b.right > o.right + 1; })
                    .map((e) => e.id || e.tagName);
            });
            await page.waitForTimeout(200);
            expect(await clipped()).toEqual([]);
            await page.locator('#btn-scores').click();
            expect(await clipped()).toEqual([]);
            await page.keyboard.press('Escape');
            await match(page, 11, 7, 2);
            expect(await clipped()).toEqual([]);
            await page.locator('#name-form button').click();
            expect(await clipped()).toEqual([]);
        });
    }
});

test.describe('leaving a match', () => {
    test('a paused match can be left, and its score still counts', async ({ page }) => {
        await page.evaluate(() => startGame());
        await expect(page.locator('#btn-leave')).toBeHidden();
        await point(page, 'p1');
        await page.keyboard.press('p');
        await page.locator('#btn-leave').click();
        await expect(page.locator('#overlay-title')).toHaveText('Match Ended');
        await expect(page.locator('#name-form')).toBeVisible();
        expect(await page.evaluate(() => [state, unlocked])).toEqual(['over', 0]);
        expect(await saved(page)).toMatchObject([{ score: 10 }]);
    });

    test('the high scores are not offered in the middle of a match', async ({ page }) => {
        await page.evaluate(() => { startGame(); togglePause(); });
        await expect(page.locator('#btn-scores')).toBeHidden();
    });
});
