// Hearts: the menu, the twelve tables, the saved game and the top five.
const { test, expect } = require('@playwright/test');
const { open, setupHands, play, clickCard, finish } = require('./helpers');

const DEAL = [
    ['2C', '3C', '4C', '5C', '2S', '3S', '4S', '2H', '3H', '4H', '2D', '3D', '4D'],
    ['6C', '7C', '8C', '5S', '6S', '7S', '5H', '6H', '7H', '5D', '6D', '7D', '8D'],
    ['9C', 'TC', 'JC', '8S', '9S', 'TS', '8H', '9H', 'TH', '9D', 'TD', 'JD', 'QD'],
    ['QC', 'KC', 'AC', 'JS', 'QS', 'KS', 'AS', 'JH', 'QH', 'KH', 'AH', 'KD', 'AD'],
];
const FULL = [500, 400, 300, 200, 100].map((score, i) => ({ name: `P${i}`, score, table: 3 }));

const saved = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(`hearts-${k}`)), key);

let errors;
test.beforeEach(async ({ page }) => {
    errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
});
test.afterEach(() => expect(errors).toEqual([]));

test.describe('the twelve tables', () => {
    test('each has its own name, verse, players and finish', async ({ page }) => {
        await open(page);
        const tables = await page.evaluate(() => TABLES);
        expect(tables).toHaveLength(12);
        for (const key of ['name', 'verse', 'ref']) expect(new Set(tables.map((t) => t[key])).size).toBe(12);
        expect(new Set(tables.map((t) => `${t.seats} ${t.target}`)).size).toBe(12);
        for (const t of tables) {
            expect(t.seats).toHaveLength(3);
            for (const level of t.seats) expect(['gentle', 'club', 'sharp']).toContain(level);
            expect([50, 75, 100]).toContain(t.target);
        }
    });

    test('the three original games, to a hundred at each level, are still there', async ({ page }) => {
        await open(page);
        for (const level of ['gentle', 'club', 'sharp']) {
            expect(await page.evaluate((l) => TABLES.some((t) => t.target === 100 && t.seats.every((s) => s === l)), level)).toBe(true);
        }
    });

    for (const [level, table] of [['gentle', 3], ['club', 7], ['sharp', 12]]) {
        test(`somebody who played ${level} before finds that game chosen`, async ({ page }) => {
            await open(page, { level });
            await expect(page.locator('#pick-name')).toContainText(`${table}.`);
        });
    }

    test('any table can be chosen, and its players and finish are told', async ({ page }) => {
        await open(page);
        await expect(page.locator('#pick-name')).toContainText('1. A Merry Heart');
        await page.click('#btn-prev', { force: true }); // there is nothing before the first
        await expect(page.locator('#pick-name')).toContainText('1. ');
        await page.click('#btn-next');
        await expect(page.locator('#pick-name')).toContainText('2. ');
        await expect(page.locator('#pick-about')).toContainText('North Club');
        await expect(page.locator('#pick-about')).toContainText('50');
        for (let i = 0; i < 12; i++) await page.click('#btn-next', { force: true });
        await expect(page.locator('#pick-name')).toContainText('12. ');
        await page.click('#btn-start');
        expect(await page.evaluate(() => [table, target()])).toEqual([12, 100]);
    });

    test('each seat plays at the level its table sets', async ({ page }) => {
        await open(page);
        expect(await page.evaluate(() => {
            startGame(2);
            return [1, 2, 3].map((p) => levelOf(p));
        })).toEqual(['gentle', 'club', 'gentle']);
    });

    test('a game ends when somebody reaches the table\'s finish', async ({ page }) => {
        await open(page);
        const ends = await page.evaluate(() => [1, 4, 7].map((t) => {
            const at = (score) => {
                startGame(t);
                scores = [0, 0, score, 0];
                finishHand([0, 0, 0, 0]);
                return state;
            };
            return [at(TABLES[t - 1].target - 1), at(TABLES[t - 1].target)];
        }));
        expect(ends).toEqual([['handover', 'over'], ['handover', 'over'], ['handover', 'over']]);
    });

    test('a table you have won is ticked', async ({ page }) => {
        await open(page);
        await finish(page, [10, 50, 20, 30], 2);
        await page.click('#btn-home');
        await expect(page.locator('#pick-name')).toContainText('2. ');
        await expect(page.locator('#pick-name')).toContainText('✓');
        await page.reload();
        await page.click('#btn-prev');
        await expect(page.locator('#pick-name')).not.toContainText('✓');
    });
});

test.describe('the end of a hand and of a game', () => {
    test('the last trick is seen before the scores come up', async ({ page }) => {
        await open(page);
        await page.evaluate(() => { pace.trick = 400; });
        await setupHands(page, [['2C'], ['3C'], ['4C'], ['5H']], { leader: 0, trickNumber: 13 });
        for (const [p, c] of [[0, '2C'], [1, '3C'], [2, '4C'], [3, '5H']]) await play(page, p, c);
        expect(await page.evaluate(() => state)).toBe('handover');
        await expect(page.locator('#overlay')).toBeHidden();
        expect(await page.evaluate(() => holdingTrick())).toBe(true);
        await expect(page.locator('#overlay-title')).toHaveText('Hand over');
        await expect(page.locator('#overlay')).toBeVisible();
    });

    test('the hand table shows every seat, and the next pass', async ({ page }) => {
        await open(page);
        await page.evaluate(() => {
            startGame(7);
            aiEnabled = false;
            scores = [10, 20, 30, 40];
            finishHand([1, 2, 3, 20]);
            settle();
        });
        await expect(page.locator('#hand-table tbody tr')).toHaveText([/You\s*1\s*11/, /West\s*2\s*22/, /North\s*3\s*33/, /East\s*20\s*60/]);
        await expect(page.locator('#overlay-text')).toContainText('right');
        await page.click('#btn-start');
        expect(await page.evaluate(() => state)).toBe('passing');
    });

    test('shooting the moon says who did it', async ({ page }) => {
        await open(page);
        for (const [points, words] of [[[0, 26, 26, 26], 'You shot the moon!'], [[26, 26, 0, 26], 'North shot the moon!']]) {
            await page.evaluate((p) => { startGame(7); aiEnabled = false; finishHand(p); settle(); }, points);
            await expect(page.locator('#overlay-title')).toHaveText(words);
        }
    });

    test('the result names the winner, alone or shared', async ({ page }) => {
        await open(page);
        for (const [final, words] of [
            [[10, 50, 20, 30], 'You win!'],
            [[10, 50, 10, 30], 'You and North win'],
            [[30, 50, 10, 20], 'North wins'],
            [[30, 50, 10, 10], 'North and East win'],
        ]) {
            await finish(page, final);
            await expect(page.locator('#overlay-title')).toHaveText(words);
        }
    });

    test('the score is how far the others finish above you, with more for winning', async ({ page }) => {
        await open(page);
        const points = await page.evaluate(() => [
            gameScore([10, 50, 20, 30], 1),  // 40 + 10 + 20, and 50 + 10 for the win
            gameScore([10, 100, 10, 30], 12), // a shared win is a win
            gameScore([30, 50, 10, 20], 5),  // only West finished above you
            gameScore([50, 40, 10, 20], 5),
        ]);
        expect(points).toEqual([130, 280, 20, 0]);
    });
});

test.describe('the top five', () => {
    test('a good score is signed, kept and reached from the menu', async ({ page }) => {
        await open(page);
        await finish(page, [10, 50, 20, 30]);
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Ruth');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toHaveText(/1\s*Ruth\s*130\s*1/);
        await page.reload();
        await page.click('#btn-scores');
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
        await expect(page.locator('#scores')).toContainText('Ruth');
        await page.keyboard.press('Escape');
        await expect(page.locator('#overlay-title')).toHaveText('Hearts');
    });

    test('only five are kept, and a tie goes below the older score', async ({ page }) => {
        await open(page, { scores: FULL });
        expect(await page.evaluate(() => [rankOf(100), rankOf(101), rankOf(300), rankOf(0)])).toEqual([-1, 4, 3, -1]);
        await finish(page, [0, 50, 0, 0]);
        await page.keyboard.type('New');
        await page.keyboard.press('Enter');
        expect((await saved(page, 'scores')).map((s) => s.name)).toEqual(['P0', 'P1', 'P2', 'P3', 'New']);
    });

    test('a score outside the five is not asked for a name', async ({ page }) => {
        await open(page, { scores: FULL });
        await finish(page, [50, 10, 20, 30]);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
    });

    test('the same game is not scored twice', async ({ page }) => {
        await open(page);
        await finish(page, [10, 50, 20, 30]);
        await page.click('#name-form button');
        await page.reload();
        await expect(page.locator('#overlay-title')).toHaveText('Hearts');
        expect(await saved(page, 'scores')).toHaveLength(1);
    });

    test('a score left without a name is still kept', async ({ page }) => {
        await open(page, { name: 'Naomi' });
        await finish(page, [10, 50, 20, 30]);
        await expect(page.locator('#name-input')).toHaveValue('Naomi');
        await page.click('#btn-home');
        expect((await saved(page, 'scores'))[0].name).toBe('Naomi');
    });

    test('closing the page before signing does not lose the score', async ({ page }) => {
        await open(page);
        await finish(page, [10, 100, 20, 30], 3);
        await page.reload();
        await expect(page.locator('#overlay-title')).toHaveText('You win!');
        await page.fill('#name-input', 'Boaz');
        await page.click('#name-form button');
        expect(await saved(page, 'scores')).toEqual([{ name: 'Boaz', score: 200, table: 3 }]);
    });

    test('names are tidied and never read as HTML', async ({ page }) => {
        await open(page);
        expect(await page.evaluate(() => ['  a   b ', '', 'x'.repeat(40), '😀'.repeat(20)].map(cleanName)))
            .toEqual(['a b', 'Friend', 'x'.repeat(12), '😀'.repeat(12)]);
        await finish(page, [10, 50, 20, 30]);
        await page.fill('#name-input', '<b>x</b>');
        await page.click('#name-form button');
        await expect(page.locator('#scores tbody td').nth(1)).toHaveText('<b>x</b>');
    });

    test('a broken list is mended', async ({ page }) => {
        for (const scores of ['{oops', '7', [null, { name: 3, score: 5, table: 1 }, { name: 'A', score: -1, table: 1 },
            { name: 'B', score: 9, table: 99 }, { name: 'Ok', score: 9, table: 1 }]]) {
            await open(page, { scores });
            const list = await page.evaluate(() => loadScores());
            expect(list).toEqual(Array.isArray(scores) ? [{ name: 'Ok', score: 9, table: 1 }] : []);
        }
    });

    test('the game still plays and keeps score when storage is refused', async ({ page }) => {
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('refused'); } });
        });
        await open(page);
        await finish(page, [10, 50, 20, 30]);
        await page.click('#name-form button');
        await expect(page.locator('#scores tbody tr')).toHaveCount(1);
    });
});

test.describe('the saved game', () => {
    const snapshot = (page) => page.evaluate(() => ({
        table, scores, handNumber, state, turn, trickNumber, heartsBroken,
        hands: hands.map((h) => h.map(cardName)),
        taken: taken.map((h) => h.map(cardName)),
        trick: trick.map((t) => [t.player, cardName(t.card)]),
    }));

    test('closing the page in the middle of a trick loses nothing', async ({ page }) => {
        await open(page);
        await setupHands(page, DEAL);
        await page.evaluate(() => { scores = [4, 5, 6, 11]; });
        for (const [p, c] of [[0, '2C'], [1, '8C'], [2, 'JC'], [3, 'QC'], [3, 'QS'], [0, '2S']]) expect(await play(page, p, c)).toBe(true);
        const before = await snapshot(page);
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Go on');
        expect(await snapshot(page)).toEqual(before);
        await page.evaluate(() => { aiEnabled = false; });
        await page.click('#btn-start');
        await expect(page.locator('#overlay')).toBeHidden();
        expect(await play(page, 1, '5S')).toBe(true);
    });

    test('the pass, and the gap between hands, are saved too', async ({ page }) => {
        await open(page);
        await setupHands(page, DEAL, { phase: 'passing', handNumber: 1 });
        const before = await snapshot(page);
        await page.reload();
        expect(await snapshot(page)).toEqual(before);
        await page.evaluate(() => { startGame(7); aiEnabled = false; finishHand([1, 2, 3, 20]); });
        await page.reload();
        await page.click('#btn-start');
        expect(await page.evaluate(() => [scores, handNumber, state])).toEqual([[1, 2, 3, 20], 1, 'passing']);
    });

    test('a computer player whose turn it was plays on', async ({ page }) => {
        await open(page);
        await setupHands(page, DEAL);
        await play(page, 0, '2C');
        await page.reload();
        await page.click('#btn-start');
        await page.waitForFunction(() => trickNumber > 1);
    });

    test('nobody plays while the menu is open', async ({ page }) => {
        await open(page);
        await page.evaluate(() => { pace.play = 150; });
        await page.evaluate((d) => { startGame(); setupHands(d); }, DEAL);
        await clickCard(page, '2C');
        await page.click('#btn-menu');
        await page.waitForTimeout(400);
        expect(await page.evaluate(() => trick.length)).toBe(1);
        await page.click('#btn-start');
        await page.waitForFunction(() => trickNumber > 1);
    });

    test('a save that could not be a real game is ignored', async ({ page }) => {
        await open(page);
        await setupHands(page, DEAL);
        for (const [p, c] of [[0, '2C'], [1, '8C'], [2, 'JC'], [3, 'QC'], [3, 'QS']]) await play(page, p, c);
        const good = await saved(page, 'game');
        const results = await page.evaluate((g) => {
            const read = (change) => {
                const copy = structuredClone(g);
                change(copy);
                localStorage.setItem('hearts-game', JSON.stringify(copy));
                return Boolean(loadGame());
            };
            return {
                good: read(() => {}),
                table: read((j) => { j.table = 13; }),
                scores: read((j) => { j.scores = [0, 0, -1, 0]; }),
                finished: read((j) => { j.scores = [0, 0, 100, 0]; }),
                state: read((j) => { j.state = 'ready'; }),
                twice: read((j) => { j.hands[0][0] = j.hands[1][0]; }),
                short: read((j) => { j.hands[0].pop(); }),
                nonsense: read((j) => { j.hands[0][0] = 'ZZ'; }),
                turn: read((j) => { j.turn = 2; }),
                trick: read((j) => { j.trick[0][0] = 1; }),
                missing: read((j) => { delete j.taken; }),
            };
        }, good);
        const { good: ok, ...bad } = results;
        expect(ok).toBe(true);
        expect(Object.entries(bad).filter(([, read]) => read)).toEqual([]);
        for (const game of ['{oops', '[]', '7', '{}']) {
            await open(page, { game });
            await expect(page.locator('#btn-start')).toHaveText('Begin');
        }
    });
});

test.describe('the menus and the keys', () => {
    test('how to play is on the menu', async ({ page }) => {
        await open(page);
        await page.click('#btn-help');
        await expect(page.locator('#overlay-text')).toContainText('queen of spades');
        await page.click('#btn-home');
        await expect(page.locator('#overlay-title')).toHaveText('Hearts');
    });

    test('R asks before it gives a game up', async ({ page }) => {
        await open(page);
        await setupHands(page, DEAL);
        await page.evaluate(() => { scores = [20, 30, 40, 41]; });
        await page.keyboard.press('r');
        await expect(page.locator('#overlay-title')).toHaveText('Give up this game?');
        await page.click('#btn-home'); // keep playing
        await expect(page.locator('#overlay')).toBeHidden();
        expect(await page.evaluate(() => scores)).toEqual([20, 30, 40, 41]);
        await page.keyboard.press('r');
        await page.click('#btn-start');
        await expect(page.locator('#overlay-title')).toHaveText('Hearts');
        await page.click('#btn-start');
        expect(await page.evaluate(() => scores)).toEqual([0, 0, 0, 0]);
    });

    test('R while the last trick is in view does not skip the result', async ({ page }) => {
        await open(page);
        await page.evaluate(() => { pace.trick = 60_000; });
        await setupHands(page, [['2C'], ['3C'], ['4C'], ['5H']], { leader: 0, trickNumber: 13 });
        await page.evaluate(() => { scores = [0, 49, 49, 49]; });
        for (const [p, c] of [[0, '2C'], [1, '3C'], [2, '4C'], [3, '5H']]) await play(page, p, c);
        expect(await page.evaluate(() => state)).toBe('over');
        await page.keyboard.press('r');
        await expect(page.locator('#overlay-title')).toHaveText('You win!');
        await expect(page.locator('#name-form')).toBeVisible();
    });

    test('your turn comes after a trick even if the clock stands still', async ({ page }) => {
        await open(page);
        await setupHands(page, DEAL);
        await page.evaluate(() => { const now = Date.now(); Date.now = () => now; pace.trick = 50; });
        for (const [p, c] of [[0, '2C'], [1, '6C'], [2, '9C'], [3, 'QC'], [3, 'JS'], [0, '2S'], [1, '5S'], [2, '8S']]) await play(page, p, c);
        await page.evaluate(() => { turn = 0; });
        await expect(page.locator('#status')).toHaveText('Your lead');
        expect(await page.evaluate(() => yourTurn())).toBe(true);
    });

    test('the cards are drawn in browsers without roundRect', async ({ page }) => {
        await page.addInitScript(() => { delete CanvasRenderingContext2D.prototype.roundRect; });
        await open(page);
        await setupHands(page, DEAL); // any error fails the test
    });

    test('Ctrl+R is left to the browser', async ({ page }) => {
        await open(page);
        await setupHands(page, DEAL);
        const r = await page.evaluate(() => {
            const e = new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, bubbles: true, cancelable: true });
            document.body.dispatchEvent(e);
            return [e.defaultPrevented, overlay.hidden];
        });
        expect(r).toEqual([false, true]);
    });

    test('the keys R, M and space can be typed into a name', async ({ page }) => {
        await open(page);
        await finish(page, [10, 50, 20, 30]);
        await page.keyboard.type('Mr R M');
        await expect(page.locator('#name-input')).toHaveValue('Mr R M');
    });

    test('a whole pass and a play can be made from the keyboard', async ({ page }) => {
        await open(page);
        await setupHands(page, DEAL, { phase: 'passing', handNumber: 0 });
        await page.keyboard.press('ArrowRight'); // shows the cursor on the first card
        await page.keyboard.press('Enter');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Enter');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Enter');
        expect(await page.evaluate(() => selectedCards)).toEqual(['2S', '3S', '4S']);
        await page.keyboard.press('Space');
        await expect.poll(() => page.evaluate(() => state)).toBe('playing');

        await setupHands(page, DEAL);
        await page.keyboard.press('ArrowLeft'); // and on the last, from the other side
        for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('Enter');
        expect(await page.evaluate(() => trick.map((t) => cardName(t.card)))).toEqual(['2C']);
    });

    test('Space on a button presses only that button', async ({ page }) => {
        await open(page);
        await page.locator('#btn-help').focus();
        await page.keyboard.press('Space');
        await expect(page.locator('#overlay-title')).toHaveText('How to play');
        expect(await page.evaluate(() => state)).toBe('ready');
    });

    test('Escape closes the menu over a game', async ({ page }) => {
        await open(page);
        await setupHands(page, DEAL);
        await page.keyboard.press('m');
        await expect(page.locator('#overlay')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.locator('#overlay')).toBeHidden();
    });

    test('the scoreboard shows the points taken so far this hand', async ({ page }) => {
        await open(page);
        await setupHands(page, [['2C', '3C'], ['4C', '5C'], ['6C', '7C'], ['QS', '4H']], { leader: 0, trickNumber: 12 });
        for (const [p, c] of [[0, '2C'], [1, '4C'], [2, '6C'], [3, 'QS']]) await play(page, p, c);
        await expect(page.locator('#hand-2')).toHaveText('+13');
        await expect(page.locator('#hand-0')).toHaveText('');
    });

    test('what the others play is read out', async ({ page }) => {
        await open(page);
        await setupHands(page, DEAL);
        await play(page, 0, '2C');
        await play(page, 1, '8C');
        await expect(page.locator('#live')).toContainText('West plays the 8 of clubs');
    });
});

test('whole games can be played through the page, from the menu to the result', async ({ page }) => {
    test.setTimeout(40_000);
    await open(page);
    await page.click('#btn-start');
    for (let guard = 0; guard < 400; guard++) {
        await page.waitForFunction(() => screen || state === 'passing' || (state === 'playing' && turn === 0 && !holdingTrick()));
        const next = await page.evaluate(() => {
            if (screen === 'result') return null;
            if (screen) return { click: '#btn-start' };
            const cards = state === 'passing' ? aiChoosePass(0) : [aiChoosePlay(0)];
            return { cards: cards.map(cardName), pass: state === 'passing' };
        });
        if (!next) break;
        if (next.click) await page.click(next.click);
        else {
            for (const code of next.cards) await clickCard(page, code);
            if (next.pass) await page.click('#btn-pass');
        }
    }
    await expect(page.locator('#overlay-title')).toHaveText(/win/);
    expect(await page.evaluate(() => Math.max(...scores))).toBeGreaterThanOrEqual(50);
});
