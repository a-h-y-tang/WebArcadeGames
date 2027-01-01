const { test, expect } = require('@playwright/test');
const { open, holdFriend, setUp, bone, stored } = require('./helpers');

const roadNow = (page) => page.evaluate(() => match.road);
const MID = { road: [[2, 5]], hands: [[[2, 6], [2, 5], [0, 0]], [[1, 1], [3, 4]]], pile: [] };
/** One bone from winning the first road, by exactly enough. */
const WINNING = { road: [[2, 5]], points: [29, 10], hands: [[[2, 6]], [[1, 1], [3, 4]]], pile: [] };
const LOSING = { road: [[2, 5]], turn: 1, points: [0, 39], hands: [[[6, 6]], [[2, 4]]], pile: [] };
const FIVE = [900, 700, 500, 300, 100].map((score, i) => ({ name: `P${i}`, score, road: 5 - i }));

test.describe('Walk Together: home', () => {
    test('opens on a home screen with everything one press away', async ({ page }) => {
        const errors = await open(page);
        await expect(page).toHaveTitle('Walk Together');
        await expect(page.locator('#panel-title')).toHaveText('Walk Together');
        await expect(page.locator('#panel')).toContainText('Amos 3:3');
        for (const name of ['Begin', 'Choose a road', 'High scores', 'How to play', 'Plain game']) {
            await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
        }
        await expect(page.locator('#play')).toBeHidden(); // no empty table behind it
        expect(errors).toEqual([]);
    });

    test('high scores: empty, then the best five in order', async ({ page }) => {
        await open(page);
        await page.getByRole('button', { name: 'High scores' }).click();
        await expect(page.locator('#panel')).toContainText('No scores yet');
        await page.evaluate(() => { [30, 90, 60, 10, 80, 70].forEach((s, i) => addScore(`N${i}`, s, 2)); });
        await page.getByRole('button', { name: 'Back' }).click();
        await page.getByRole('button', { name: 'High scores' }).click();
        await expect(page.locator('#scores tbody tr td:nth-child(3)')).toHaveText(['90', '80', '70', '60', '30']);
    });

    test('only roads already reached can be chosen, and they start from nothing', async ({ page }) => {
        await open(page, { storage: { 'walktogether-reached': '3' } });
        await page.getByRole('button', { name: 'Choose a road' }).click();
        await expect(page.locator('#roads button')).toHaveCount(12);
        await expect(page.locator('#roads button:enabled')).toHaveCount(3);
        await page.locator('#roads button').nth(2).click();
        await expect(page.locator('#panel-title')).toHaveText(await page.evaluate(() => ROADS[2].pair));
        expect(await page.evaluate(() => [run.road, run.score, run.tries])).toEqual([3, 0, 3]);
    });

    test('Begin introduces the first road, then deals', async ({ page }) => {
        await open(page);
        await page.getByRole('button', { name: 'Begin' }).click();
        await expect(page.locator('#panel')).toContainText('Genesis 22:8');
        await page.getByRole('button', { name: 'Set out' }).click();
        await expect(page.locator('#overlay')).toBeHidden();
        await expect(page.locator('#hand button')).toHaveCount(await page.evaluate(() => match.hands[0].length));
        await expect(page.locator('#road-line')).toContainText('Abraham and Isaac');
    });
});

test.describe('Walk Together: playing', () => {
    test('a bone that fits one end is laid with one press', async ({ page }) => {
        await open(page);
        await setUp(page, MID);
        await bone(page, 2, 6).click();
        expect(await roadNow(page)).toEqual([[6, 2], [2, 5]]);
        await expect(page.locator('#table .bone')).toHaveCount(2);
    });

    test('a bone that fits both ends waits for you to choose one', async ({ page }) => {
        await open(page);
        await setUp(page, MID);
        await bone(page, 2, 5).click();
        await expect(page.locator('.end:visible')).toHaveCount(2);
        expect(await roadNow(page)).toHaveLength(1);
        await page.locator('#end-right').click();
        expect(await roadNow(page)).toEqual([[2, 5], [5, 2]]);
        await expect(page.locator('.end:visible')).toHaveCount(0);
    });

    test('a bone that fits nowhere is refused, and the game says why', async ({ page }) => {
        await open(page);
        await setUp(page, MID);
        await bone(page, 0, 0).click();
        expect(await roadNow(page)).toHaveLength(1);
        await expect(page.locator('#message')).toContainText('2 or 5');
    });

    test('nothing can be laid on the friend’s turn', async ({ page }) => {
        await open(page);
        await setUp(page, { ...MID, turn: 1 });
        await bone(page, 2, 6).click();
        expect(await roadNow(page)).toHaveLength(1);
    });

    test('Draw and Pass can be pressed only when the rules allow', async ({ page }) => {
        await open(page);
        await setUp(page, MID);
        await expect(page.locator('#btn-draw')).toBeDisabled();
        await expect(page.locator('#btn-pass')).toBeDisabled();
        await setUp(page, { ...MID, hands: [[[0, 0]], [[1, 1]]], pile: [[3, 3]] });
        await expect(page.locator('#btn-pass')).toBeDisabled();
        await page.locator('#btn-draw').click();
        await expect(page.locator('#hand button')).toHaveCount(2);
        await expect(page.locator('#btn-draw')).toBeDisabled();
        await page.locator('#btn-pass').click();
        expect(await page.evaluate(() => match.turn)).toBe(1);
    });

    test('the friend draws and answers by itself', async ({ page }) => {
        await open(page);
        await setUp(page, { ...MID, hands: [[[2, 6], [0, 0]], [[1, 1]]], pile: [[5, 6], [3, 3]] });
        await page.evaluate(() => { friendWaits = false; friendDelay = 10; });
        await bone(page, 2, 6).click();
        await expect.poll(() => page.evaluate(() => match.turn)).toBe(0);
        expect(await roadNow(page)).toHaveLength(3);
    });

    test('the friend waits while the menu is open', async ({ page }) => {
        await open(page);
        await setUp(page, { ...MID, hands: [[[2, 6], [0, 0]], [[6, 6], [1, 1]]] });
        await page.evaluate(() => { friendWaits = false; friendDelay = 80; });
        await bone(page, 2, 6).click();
        await page.locator('#btn-menu').click();
        await page.waitForTimeout(250);
        expect(await roadNow(page)).toHaveLength(2);
        await page.getByRole('button', { name: 'Carry on' }).click();
        await expect.poll(async () => (await roadNow(page)).length).toBe(3);
    });

    test('keyboard: arrows and Enter lay a bone and choose an end, focus is kept', async ({ page }) => {
        await open(page);
        await setUp(page, MID);
        await page.keyboard.press('ArrowRight');
        await expect(bone(page, 2, 6)).toBeFocused();
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Enter');
        await expect(page.locator('#end-left')).toBeFocused();
        await page.keyboard.press('ArrowRight');
        await expect(page.locator('#end-right')).toBeFocused();
        await page.keyboard.press('Enter');
        expect(await roadNow(page)).toEqual([[2, 5], [5, 2]]);
        await expect(page.locator('#hand button:focus')).toHaveCount(1);
    });

    test('keyboard: letters work alone, and browser shortcuts are left alone', async ({ page }) => {
        await open(page);
        await setUp(page, { ...MID, hands: [[[0, 0]], [[1, 1]]], pile: [[3, 3]] });
        await page.evaluate(() => {
            for (const mod of ['ctrlKey', 'metaKey', 'altKey']) {
                window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', [mod]: true, bubbles: true }));
            }
        });
        await expect(page.locator('#hand button')).toHaveCount(1);
        await page.keyboard.press('d');
        await expect(page.locator('#hand button')).toHaveCount(2);
        await page.keyboard.press('p');
        expect(await page.evaluate(() => match.turn)).toBe(1);
        await page.keyboard.press('m');
        await expect(page.locator('#overlay')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.locator('#overlay')).toBeHidden();
    });

    test('bones have names for a screen reader, and moves are announced', async ({ page }) => {
        await open(page);
        await setUp(page, MID);
        await expect(bone(page, 2, 6)).toHaveAccessibleName('2 and 6, fits');
        await expect(bone(page, 0, 0)).toHaveAccessibleName('double 0, does not fit');
        await expect(page.locator('#message')).toHaveAttribute('aria-live', 'polite');
        await expect(page.locator('#table')).toHaveAccessibleName(/2 and 5/);
    });

    test('counting fives pays at once', async ({ page }) => {
        await open(page);
        await setUp(page, { road: [[1, 6]], hands: [[[4, 6], [0, 0]], [[1, 1]]] }, 4);
        expect(await page.evaluate(() => match.rule)).toBe('fives');
        await bone(page, 4, 6).click();
        await expect(page.locator('#you')).toHaveText(/^5\//);
        await expect(page.locator('#message')).toContainText('5');
    });

    test('a last bone that wins on its ends is explained as that', async ({ page }) => {
        await open(page);
        await setUp(page, { road: [[1, 6]], points: [55, 0], hands: [[[4, 6]], [[1, 1]]] }, 4);
        await bone(page, 4, 6).click();
        await expect(page.locator('#panel')).toContainText('scored 5 from the ends of the road');
    });

    test('a bone is brought in once, not every time the table is drawn', async ({ page }) => {
        await open(page);
        await setUp(page, { ...MID, hands: [[[2, 6], [0, 0]], [[6, 6], [3, 4]]] });
        await page.evaluate(() => { fresh = 0; render(); });
        await expect(page.locator('#table .fresh')).toHaveCount(1);
        await bone(page, 0, 0).click();
        await expect(page.locator('#table .fresh')).toHaveCount(0);
    });
});

test.describe('Walk Together: the journey', () => {
    test('the end of a hand shows what was left, and the next is dealt', async ({ page }) => {
        await open(page);
        await setUp(page, { ...WINNING, points: [0, 0] });
        await bone(page, 2, 6).click();
        await expect(page.locator('#left-over .bone')).toHaveCount(2);
        await expect(page.locator('#panel')).toContainText('9');
        await page.getByRole('button', { name: 'Next hand' }).click();
        await expect(page.locator('#overlay')).toBeHidden();
        await expect(page.locator('#you')).toHaveText(/^9\//);
    });

    test('winning a road pays, opens the next, and is saved', async ({ page }) => {
        await open(page);
        await setUp(page, WINNING);
        await bone(page, 2, 6).click();
        // 100 + 20 for road 1 + 2 for each of the 28 points ahead.
        expect(await page.evaluate(() => [run.road, run.score, run.tries])).toEqual([2, 176, 3]);
        expect(await stored(page, 'walktogether-reached')).toBe(2);
        await page.getByRole('button', { name: 'Next road' }).click();
        await expect(page.locator('#panel-title')).toHaveText('Moses and Aaron');
    });

    test('losing a road costs a try and plays it again', async ({ page }) => {
        await open(page);
        await setUp(page, LOSING);
        await page.evaluate(() => friendTurn());
        expect(await page.evaluate(() => [run.road, run.score, run.tries])).toEqual([1, 0, 2]);
        await page.getByRole('button', { name: 'Try again' }).click();
        expect(await page.evaluate(() => [match.points[1], match.winner])).toEqual([expect.any(Number), null]);
    });

    test('every third road gives a try back, up to three', async ({ page }) => {
        await open(page);
        const win = async (tries, road) => {
            await setUp(page, { ...WINNING, points: [59, 0] }, road);
            await page.evaluate((t) => { run.tries = t; match.goals = [60, 60]; }, tries);
            await bone(page, 2, 6).click();
            return page.evaluate(() => run.tries);
        };
        expect(await win(1, 3)).toBe(2);
        expect(await win(3, 3)).toBe(3);
        expect(await win(1, 2)).toBe(1);
    });

    test('a top five score is signed, remembered and open from home', async ({ page }) => {
        await open(page, { storage: { 'walktogether-scores': FIVE } });
        await setUp(page, LOSING);
        await page.evaluate(() => { run.tries = 1; run.score = 600; friendTurn(); });
        await page.getByLabel('Your name').fill('Ruth of Moab');
        await page.getByRole('button', { name: 'Save' }).click();
        await expect(page.locator('#scores tbody tr td:nth-child(2)')).toHaveText(['P0', 'P1', 'Ruth of Moab', 'P2', 'P3']);
        await expect(page.locator('#scores tr.mine')).toHaveCount(1);
        await page.reload();
        await expect(page.locator('#panel-title')).toHaveText('Walk Together');
        await page.getByRole('button', { name: 'High scores' }).click();
        await expect(page.locator('#scores')).toContainText('Ruth of Moab');
        expect(await stored(page, 'walktogether-run')).toBeNull();
        expect(await stored(page, 'walktogether-scores')).toHaveLength(5);
    });

    test('a score below the top five is not asked for a name', async ({ page }) => {
        await open(page, { storage: { 'walktogether-scores': FIVE } });
        await setUp(page, LOSING);
        await page.evaluate(() => { run.tries = 1; run.score = 100; friendTurn(); });
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#panel')).toContainText('100');
        await page.getByRole('button', { name: 'Home' }).click();
        await expect(page.getByRole('button', { name: 'Begin' })).toBeVisible();
    });

    test('a score left unsigned survives a reload, and leaving signs it', async ({ page }) => {
        await open(page);
        await setUp(page, LOSING);
        await page.evaluate(() => { run.tries = 1; run.score = 600; friendTurn(); });
        await page.reload();
        await expect(page.locator('#name-form')).toBeVisible();
        await page.getByRole('button', { name: 'Home' }).click();
        expect(await stored(page, 'walktogether-scores')).toEqual([{ name: 'Walker', score: 600, road: 1 }]);
    });

    test('names are shown as text, never as markup', async ({ page }) => {
        await open(page);
        await page.evaluate(() => { addScore('<b>x</b>', 50, 1); });
        await page.getByRole('button', { name: 'High scores' }).click();
        await expect(page.locator('#scores')).toContainText('<b>x</b>');
        await expect(page.locator('#scores b')).toHaveCount(0);
    });

    test('names are tidied and kept short', async ({ page }) => {
        await open(page);
        expect(await page.evaluate(() => ['  Ruth  of   Moab x ', '   ', 'Ada'].map(cleanName))).toEqual(['Ruth of Moab', 'Walker', 'Ada']);
    });

    test('a key held from the table does not answer the panel that follows', async ({ page }) => {
        await open(page);
        await setUp(page, { ...WINNING, points: [0, 0] });
        await bone(page, 2, 6).focus();
        await page.keyboard.press('Enter');
        await page.keyboard.press('Enter');
        await expect(page.locator('#panel-title')).toHaveText('You win the hand');
        await page.waitForTimeout(450);
        await page.keyboard.press('Enter');
        await expect(page.locator('#overlay')).toBeHidden();
    });

    test('finishing the twelfth road ends the journey', async ({ page }) => {
        await open(page);
        await setUp(page, WINNING, 12);
        await page.evaluate(() => { match.goals = [30, 30]; });
        await bone(page, 2, 6).click();
        expect(await page.evaluate(() => [run.over, run.road])).toEqual(['won', 12]);
        await expect(page.locator('#panel')).toContainText('all twelve roads');
        await expect(page.locator('#name-form')).toBeVisible();
    });

    test('closing the page mid-hand loses nothing', async ({ page }) => {
        await open(page);
        await setUp(page, { ...MID, pile: await page.evaluate(() => {
            const used = new Set(['2,5', '2,6', '0,0', '1,1', '3,4', '3,3']);
            return fullSet().filter((b) => !used.has(String(b)));
        }), road: [[2, 5]], hands: [[[2, 6], [0, 0], [3, 3]], [[1, 1], [3, 4]]] });
        await bone(page, 2, 6).click();
        const before = await page.evaluate(() => [match, run]);
        await page.reload();
        await holdFriend(page);
        await page.getByRole('button', { name: 'Continue' }).click();
        await expect(page.locator('#overlay')).toBeHidden();
        expect(await page.evaluate(() => [match, run])).toEqual(before);
    });

    test('a reload at the end of a road does not pay or charge twice', async ({ page }) => {
        await open(page);
        await page.getByRole('button', { name: 'Begin' }).click();
        await page.evaluate(() => {
            while (match.winner === null) { if (match.result) dealHand(match); else takeTurn(match); }
            settle();
        });
        const before = await page.evaluate(() => run);
        await page.reload();
        await page.getByRole('button', { name: 'Continue' }).click();
        expect(await page.evaluate(() => run)).toEqual(before);
        await expect(page.getByRole('button', { name: before.road === 2 ? 'Next road' : 'Try again' })).toBeVisible();
    });

    test('ending the journey early asks first', async ({ page }) => {
        await open(page);
        await setUp(page, MID);
        await page.evaluate(() => { run.score = 200; });
        await page.locator('#btn-menu').click();
        await page.getByRole('button', { name: 'End journey' }).click();
        expect(await page.evaluate(() => run.over)).toBeNull();
        await page.getByRole('button', { name: 'Yes, end it' }).click();
        await expect(page.locator('#name-form')).toBeVisible();
    });

    test('starting another journey asks before it gives up the one in hand', async ({ page }) => {
        await open(page, { storage: { 'walktogether-reached': '3' } });
        await setUp(page, MID);
        await page.evaluate(() => { run.score = 200; save(); showHome(); });
        await page.getByRole('button', { name: 'Choose a road' }).click();
        await page.locator('#roads button').nth(1).click();
        await expect(page.locator('#panel')).toContainText('200');
        expect((await stored(page, 'walktogether-run')).run.score).toBe(200);
        await page.getByRole('button', { name: 'Start afresh' }).click();
        expect(await page.evaluate(() => [run.road, run.score])).toEqual([2, 0]);
        // The score given up still counts if it earns a place.
        expect(await stored(page, 'walktogether-scores')).toEqual([{ name: 'Walker', score: 200, road: 1 }]);
    });
});

test.describe('Walk Together: plain game', () => {
    test('is first to a hundred and leaves the journey as it was', async ({ page }) => {
        await open(page);
        await setUp(page, MID);
        await page.evaluate(() => { run.score = 200; save(); showHome(); });
        await page.getByRole('button', { name: 'Plain game' }).click();
        await page.getByRole('button', { name: 'Steady' }).click();
        expect(await page.evaluate(() => [run, match.goals, match.rule, match.level])).toEqual([null, [100, 100], 'draw', 2]);
        await expect(page.locator('#overlay')).toBeHidden();
        await page.evaluate(() => {
            while (match.winner === null) { if (match.result) dealHand(match); else takeTurn(match); }
            settle();
        });
        await expect(page.locator('#name-form')).toBeHidden();
        await page.getByRole('button', { name: 'Home' }).click();
        await page.getByRole('button', { name: 'Continue' }).click();
        expect(await page.evaluate(() => run.score)).toBe(200);
    });
});

test.describe('Walk Together: robustness', () => {
    test('works with browser storage blocked', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        const errors = await open(page);
        await page.getByRole('button', { name: 'Begin' }).click();
        await page.getByRole('button', { name: 'Set out' }).click();
        await page.evaluate(() => addScore('Ada', 10, 1));
        expect(await page.evaluate(() => loadScores())).toEqual([{ name: 'Ada', score: 10, road: 1 }]);
        expect(errors).toEqual([]);
    });

    test('ignores saves that make no sense', async ({ page }) => {
        const errors = await open(page, { storage: {
            'walktogether-run': '{"run":{"road":99},"match":{}}',
            'walktogether-scores': [{ name: 5, score: 'x' }, null, { name: 'Ok', score: 5, road: 77 }],
            'walktogether-reached': 'banana',
        } });
        await expect(page.getByRole('button', { name: 'Begin' })).toBeVisible();
        expect(await page.evaluate(() => [loadScores(), loadReached()])).toEqual([[{ name: 'Ok', score: 5, road: null }], 1]);
        expect(errors).toEqual([]);
    });

    for (const [width, height] of [[1280, 720], [1920, 1080], [768, 1024], [1024, 500], [320, 568]]) {
        test(`everything fits a ${width}x${height} window, even with a full hand`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page);
            const full = await page.evaluate(() => {
                const set = fullSet().filter(([a, b]) => !(a === 6 && b === 6));
                return { road: [[6, 6]], hands: [set.slice(0, 14), set.slice(14, 21)], pile: set.slice(21) };
            });
            await setUp(page, full);
            const m = await page.evaluate(() => {
                const r = (e) => e.getBoundingClientRect();
                const out = [...document.querySelectorAll('#hand button, #btn-draw, #btn-pass, #btn-menu, #table, #you')]
                    .map(r).filter((b) => b.left < -0.5 || b.top < -0.5 || b.right > innerWidth + 0.5 || b.bottom > innerHeight + 0.5).length;
                return { out, sideways: document.documentElement.scrollWidth - innerWidth, bone: r(document.querySelector('#hand button')).width, unit: view.unit };
            });
            expect(m.out).toBe(0);
            expect(m.sideways).toBeLessThanOrEqual(0);
            expect(m.bone).toBeGreaterThanOrEqual(26);
            expect(m.unit).toBeGreaterThan(10);
        });
    }

    test('the table is redrawn when the window changes, mid-choice', async ({ page }) => {
        await open(page);
        await setUp(page, MID);
        await bone(page, 2, 5).click();
        await page.setViewportSize({ width: 420, height: 800 });
        await page.waitForTimeout(100);
        const inside = await page.evaluate(() => {
            const t = document.getElementById('table').getBoundingClientRect();
            return [...document.querySelectorAll('.end')].every((e) => {
                const r = e.getBoundingClientRect();
                return r.width >= 40 && r.left >= t.left - 1 && r.right <= t.right + 1 && r.top >= t.top - 1 && r.bottom <= t.bottom + 1;
            });
        });
        expect(inside).toBe(true);
    });
});

test.describe('Walk Together: slips of the hand', () => {
    test('a double click on the winning bone does not skip the result', async ({ page }) => {
        await open(page);
        await setUp(page, { ...WINNING, points: [0, 0] });
        await bone(page, 2, 6).click();
        const at = await page.getByRole('button', { name: 'Next hand' }).boundingBox();
        await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
        await expect(page.locator('#panel-title')).toHaveText('You win the hand');
        await page.getByRole('button', { name: 'Next hand' }).click();
        await expect(page.locator('#overlay')).toBeHidden();
    });

    test('holding Enter on a bone does not choose its end', async ({ page }) => {
        await open(page);
        await setUp(page, MID);
        await bone(page, 2, 5).focus();
        await page.keyboard.down('Enter');
        await page.keyboard.down('Enter');
        await page.keyboard.down('Enter');
        await page.keyboard.up('Enter');
        expect(await roadNow(page)).toHaveLength(1);
        await expect(page.locator('#end-left')).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(bone(page, 2, 5)).toBeFocused();
    });

    test('focus comes back to where it was when the menu closes', async ({ page }) => {
        await open(page);
        await setUp(page, MID);
        await bone(page, 2, 5).focus();
        await page.keyboard.press('m');
        await page.keyboard.press('Escape');
        await expect(bone(page, 2, 5)).toBeFocused();
    });

    test('focus follows a drawn bone that fits', async ({ page }) => {
        await open(page);
        await setUp(page, { ...MID, hands: [[[0, 0]], [[1, 1]]], pile: [[5, 6]] });
        await page.locator('#btn-draw').focus();
        await page.keyboard.press('Enter');
        await expect(bone(page, 5, 6)).toBeFocused();
    });

    test('Enter still answers a panel after a click beside it', async ({ page }) => {
        await open(page);
        await page.mouse.click(5, 5);
        await page.waitForTimeout(450);
        await page.keyboard.press('Enter');
        await expect(page.locator('#panel-title')).toHaveText('Abraham and Isaac');
        await expect(page.locator('#you')).toHaveText('0/30');
    });

    test('a match that does not belong to its road is dealt again', async ({ page }) => {
        await open(page);
        const r = await page.evaluate(() => {
            const won = newMatch(ROADS[0]);
            while (won.winner === null) { if (won.result) dealHand(won); else takeTurn(won); }
            const read = (road, m) => {
                store.set(RUN_KEY, JSON.stringify({ run: { road, score: 0, tries: 3, over: null }, match: m }));
                return loadJourney().match;
            };
            won.goals = [30, 40];
            const early = read(1, { ...won, winner: 0, points: [30, 0], result: { winner: 0, gained: 1, by: 'last' } });
            const other = read(5, newMatch(ROADS[11]));
            return [early.winner, other.rule, other.goals];
        });
        expect(r).toEqual([null, 'draw', [50, 60]]);
    });

    test('starting a plain game says when it will replace one', async ({ page }) => {
        await open(page);
        await page.evaluate(() => { beginPlain(1); showHome(); showPlain(); });
        await expect(page.locator('#panel')).toContainText('replaces it');
    });
});
