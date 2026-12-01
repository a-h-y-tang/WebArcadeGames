const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

// ---------------------------------------------------------------------------
// Helpers
//
// The game keeps its rules and its state in plain globals, so the suite can
// deal a known hand with setupHand() and then drive the same functions the
// buttons and the canvas use.
// ---------------------------------------------------------------------------

// Lay out a fixed position. Cards are two-character codes: rank then suit,
// e.g. 'AS', 'TD', 'QH'. stock[0] is the next card drawn; the last entry of
// discard is the face-up card.
async function setupHand(page, position) {
    await page.evaluate((pos) => setupHand(pos), position);
}

async function state(page) {
    return page.evaluate(() => ({
        player: hands[0].map(cardCode),
        ai: hands[1].map(cardCode),
        stock: stock.map(cardCode),
        discard: discard.map(cardCode),
        turn,
        phase,
        scores: [...scores],
        selected,
        lastHand: lastHand && JSON.parse(JSON.stringify(lastHand)),
    }));
}

async function solution(page, codes) {
    return page.evaluate((cs) => {
        const sol = bestMeldSolution(cs.map(parseCard));
        return {
            melds: sol.melds.map((m) => m.map(cardCode)),
            deadwood: sol.deadwood.map(cardCode),
            value: sol.deadwoodValue,
        };
    }, codes);
}

async function clickCanvasRect(page, rect) {
    await page.locator('#canvas').click({
        position: { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 },
    });
}

async function clickHandCard(page, index) {
    const rect = await page.evaluate((i) => cardSlotRect(i), index);
    await clickCanvasRect(page, rect);
}

// A hand that knocks for six: three melds, 6D as deadwood and KS to throw.
const KNOCK_HAND = ['5S', '5H', '5D', '7C', '8C', '9C', '2H', '3H', '4H', '6D', 'KS'];
// Ten cards with no melds and nothing that lays off onto KNOCK_HAND's melds.
const JUNK_HAND = ['KD', 'QD', 'JH', 'TS', '9S', '8D', '7H', '6S', '4C', '3S'];

test.describe('Gin Rummy', () => {
    const errors = [];
    test.beforeEach(async ({ page }) => {
        errors.length = 0;
        page.on('pageerror', (e) => errors.push(String(e)));
        page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
        await page.goto(GAME_URL);
    });

    // -------------------------------------------------------------------
    // Cards
    // -------------------------------------------------------------------
    test.describe('cards', () => {
        test('aces are worth one, pips their face value and court cards ten', async ({ page }) => {
            const values = await page.evaluate(() =>
                ['AS', '2H', '5D', '9C', 'TS', 'JH', 'QD', 'KC'].map((c) => cardValue(parseCard(c)))
            );
            expect(values).toEqual([1, 2, 5, 9, 10, 10, 10, 10]);
        });

        test('every card code survives a round trip', async ({ page }) => {
            const codes = await page.evaluate(() => makeDeck().map(cardCode));
            expect(codes).toHaveLength(52);
            expect(new Set(codes).size).toBe(52);
            const back = await page.evaluate((cs) => cs.map((c) => cardCode(parseCard(c))), codes);
            expect(back).toEqual(codes);
        });
    });

    // -------------------------------------------------------------------
    // Melds and deadwood
    // -------------------------------------------------------------------
    test.describe('melds and deadwood', () => {
        test('three of a rank is a set', async ({ page }) => {
            const sol = await solution(page, ['5S', '5H', '5D', 'KC']);
            expect(sol.melds).toHaveLength(1);
            expect(sol.melds[0].sort()).toEqual(['5D', '5H', '5S']);
            expect(sol.value).toBe(10);
        });

        test('three in sequence in one suit is a run', async ({ page }) => {
            const sol = await solution(page, ['7C', '8C', '9C', '2D']);
            expect(sol.melds).toHaveLength(1);
            expect(sol.melds[0].sort()).toEqual(['7C', '8C', '9C']);
            expect(sol.value).toBe(2);
        });

        test('a long run counts as a single meld', async ({ page }) => {
            const sol = await solution(page, ['4H', '5H', '6H', '7H', '8H']);
            expect(sol.melds).toHaveLength(1);
            expect(sol.melds[0]).toHaveLength(5);
            expect(sol.value).toBe(0);
        });

        test('a run does not wrap from king to ace', async ({ page }) => {
            const sol = await solution(page, ['QS', 'KS', 'AS']);
            expect(sol.melds).toEqual([]);
            expect(sol.value).toBe(21);
        });

        test('ace, two, three of a suit is a run', async ({ page }) => {
            const sol = await solution(page, ['AS', '2S', '3S']);
            expect(sol.melds).toHaveLength(1);
            expect(sol.value).toBe(0);
        });

        test('picks the arrangement that leaves the cheapest deadwood', async ({ page }) => {
            // 7S belongs either to the run or to the set of sevens, not both.
            const sol = await solution(page, ['7S', '8S', '9S', '7H', '7D']);
            expect(sol.melds).toHaveLength(1);
            expect(sol.melds[0].sort()).toEqual(['7S', '8S', '9S']);
            expect(sol.deadwood.sort()).toEqual(['7D', '7H']);
            expect(sol.value).toBe(14);
        });

        test('a gin hand melds all ten cards for no deadwood', async ({ page }) => {
            const sol = await solution(page, [
                'AS', '2S', '3S', '4S', '7H', '8H', '9H', 'QD', 'QC', 'QH',
            ]);
            expect(sol.value).toBe(0);
            expect(sol.deadwood).toEqual([]);
            expect(sol.melds.flat()).toHaveLength(10);
        });
    });

    // -------------------------------------------------------------------
    // Laying off
    // -------------------------------------------------------------------
    test.describe('laying off', () => {
        test('extends a run at either end and completes a set', async ({ page }) => {
            const result = await page.evaluate(() => {
                const melds = [
                    ['7C', '8C', '9C'].map(parseCard),
                    ['5S', '5H', '5D'].map(parseCard),
                ];
                const out = layOff(['6C', 'TC', '5C', 'KD'].map(parseCard), melds);
                return {
                    laidOff: out.laidOff.map(cardCode),
                    deadwood: out.deadwood.map(cardCode),
                    value: out.deadwoodValue,
                };
            });
            expect(result.laidOff.sort()).toEqual(['5C', '6C', 'TC']);
            expect(result.deadwood).toEqual(['KD']);
            expect(result.value).toBe(10);
        });

        test('leaves cards that fit nothing alone', async ({ page }) => {
            const result = await page.evaluate(() => {
                const melds = [['7C', '8C', '9C'].map(parseCard)];
                const out = layOff(['2H', 'KS'].map(parseCard), melds);
                return { laidOff: out.laidOff.map(cardCode), value: out.deadwoodValue };
            });
            expect(result.laidOff).toEqual([]);
            expect(result.value).toBe(12);
        });
    });

    // -------------------------------------------------------------------
    // The deal
    // -------------------------------------------------------------------
    test.describe('the deal', () => {
        test('deals ten cards each, turns one up and keeps thirty-one in the stock', async ({ page }) => {
            const s = await state(page);
            expect(s.player).toHaveLength(10);
            expect(s.ai).toHaveLength(10);
            expect(s.discard).toHaveLength(1);
            expect(s.stock).toHaveLength(31);
        });

        test('uses each of the fifty-two cards exactly once', async ({ page }) => {
            const s = await state(page);
            const all = [...s.player, ...s.ai, ...s.stock, ...s.discard];
            expect(all).toHaveLength(52);
            expect(new Set(all).size).toBe(52);
        });

        test('starts with your draw and the match level at nil', async ({ page }) => {
            const s = await state(page);
            expect(s.phase).toBe('draw');
            expect(s.turn).toBe(0);
            expect(s.scores).toEqual([0, 0]);
        });

        test('a new match deals a different hand', async ({ page }) => {
            const first = (await state(page)).player.join('');
            await page.evaluate(() => newGame());
            const second = (await state(page)).player.join('');
            expect(second).not.toBe(first);
        });
    });

    // -------------------------------------------------------------------
    // Drawing and discarding
    // -------------------------------------------------------------------
    test.describe('a turn', () => {
        test('drawing from the stock gives an eleventh card', async ({ page }) => {
            await page.evaluate(() => drawFromStock());
            const s = await state(page);
            expect(s.player).toHaveLength(11);
            expect(s.stock).toHaveLength(30);
            expect(s.phase).toBe('discard');
        });

        test('the card drawn is the top of the stock', async ({ page }) => {
            const top = (await state(page)).stock[0];
            await page.evaluate(() => drawFromStock());
            const s = await state(page);
            expect(s.player).toContain(top);
            expect(s.stock).not.toContain(top);
        });

        test('taking the face-up card moves it from the pile to your hand', async ({ page }) => {
            const up = (await state(page)).discard[0];
            await page.evaluate(() => takeDiscard());
            const s = await state(page);
            expect(s.player).toContain(up);
            expect(s.discard).toEqual([]);
            expect(s.phase).toBe('discard');
        });

        test('you cannot discard before you have drawn', async ({ page }) => {
            const ok = await page.evaluate(() => discardAt(0));
            const s = await state(page);
            expect(ok).toBe(false);
            expect(s.player).toHaveLength(10);
            expect(s.phase).toBe('draw');
        });

        test('you cannot draw twice in one turn', async ({ page }) => {
            await page.evaluate(() => drawFromStock());
            const ok = await page.evaluate(() => drawFromStock());
            const s = await state(page);
            expect(ok).toBe(false);
            expect(s.player).toHaveLength(11);
        });

        test('discarding puts the card face up and passes the turn', async ({ page }) => {
            await setupHand(page, {
                player: KNOCK_HAND,
                ai: JUNK_HAND,
                stock: ['2C', '3D', '4S', '5C', '6H'],
                discard: ['AD'],
                phase: 'discard',
            });
            const ok = await page.evaluate(() => discardAt(hands[0].findIndex((c) => cardCode(c) === 'KS')));
            const s = await state(page);
            expect(ok).toBe(true);
            expect(s.player).toHaveLength(10);
            expect(s.player).not.toContain('KS');
            expect(s.discard[s.discard.length - 1]).toBe('KS');
            expect(s.turn).toBe(1);
        });

        test('the card just taken from the pile cannot go straight back', async ({ page }) => {
            await setupHand(page, {
                player: KNOCK_HAND.slice(0, 10),
                ai: JUNK_HAND,
                stock: ['2C', '3D', '4S'],
                discard: ['QC'],
                phase: 'draw',
            });
            await page.evaluate(() => takeDiscard());
            const ok = await page.evaluate(() => discardAt(hands[0].findIndex((c) => cardCode(c) === 'QC')));
            const s = await state(page);
            expect(ok).toBe(false);
            expect(s.player).toContain('QC');
            expect(s.phase).toBe('discard');
        });
    });

    // -------------------------------------------------------------------
    // Knocking and scoring
    // -------------------------------------------------------------------
    test.describe('knocking', () => {
        test('you may not knock while more than ten points are left over', async ({ page }) => {
            await setupHand(page, {
                player: KNOCK_HAND,
                ai: JUNK_HAND,
                stock: ['2C', '3D', '4S'],
                discard: ['AD'],
                phase: 'discard',
            });
            // Throwing 6D leaves KS, but the king alone is still worth ten...
            const sixth = await page.evaluate(() => canKnockWith(hands[0].findIndex((c) => cardCode(c) === '6D')));
            expect(sixth).toBe(true);
            // ...while throwing a melded card leaves far too much.
            const melded = await page.evaluate(() => canKnockWith(hands[0].findIndex((c) => cardCode(c) === '5S')));
            expect(melded).toBe(false);
        });

        test('a knock scores the difference in deadwood', async ({ page }) => {
            await setupHand(page, {
                player: KNOCK_HAND,
                ai: JUNK_HAND,
                stock: ['2C', '3D', '4S'],
                discard: ['AD'],
                phase: 'discard',
            });
            await page.evaluate(() => knockWith(hands[0].findIndex((c) => cardCode(c) === 'KS')));
            const s = await state(page);
            expect(s.lastHand.knocker).toBe(0);
            expect(s.lastHand.gin).toBe(false);
            expect(s.lastHand.knockerDeadwood).toBe(6);
            expect(s.lastHand.defenderDeadwood).toBe(77);
            expect(s.lastHand.points).toBe(71);
            expect(s.lastHand.winner).toBe(0);
            expect(s.scores).toEqual([71, 0]);
            expect(s.phase).toBe('handOver');
        });

        test('gin pays the bonus and refuses the defender any lay-off', async ({ page }) => {
            await setupHand(page, {
                player: ['AS', '2S', '3S', '4S', '7H', '8H', '9H', 'QD', 'QC', 'QH', 'KD'],
                // 5S would extend the spade run and QS would fill the set —
                // but there is no laying off against gin.
                ai: ['5S', 'QS', 'KH', 'JC', 'TD', '9C', '7D', '6H', '4C', '2D'],
                stock: ['2C', '3D', '4D'],
                discard: ['AH'],
                phase: 'discard',
            });
            await page.evaluate(() => knockWith(hands[0].findIndex((c) => cardCode(c) === 'KD')));
            const s = await state(page);
            expect(s.lastHand.gin).toBe(true);
            expect(s.lastHand.knockerDeadwood).toBe(0);
            expect(s.lastHand.laidOff).toEqual([]);
            expect(s.lastHand.defenderDeadwood).toBe(73);
            expect(s.lastHand.points).toBe(98);
            expect(s.scores).toEqual([98, 0]);
        });

        test('the defender lays odd cards onto the knock before scoring', async ({ page }) => {
            await setupHand(page, {
                player: KNOCK_HAND,
                // 5C fills the set of fives; 6C and TC extend the club run.
                ai: ['5C', '6C', 'TC', 'KD', 'QH', 'JS', '9D', '8S', '4H', '2D'],
                stock: ['2C', '3D', '4S'],
                discard: ['AD'],
                phase: 'discard',
            });
            await page.evaluate(() => knockWith(hands[0].findIndex((c) => cardCode(c) === 'KS')));
            const s = await state(page);
            expect(s.lastHand.laidOff.sort()).toEqual(['5C', '6C', 'TC']);
            expect(s.lastHand.defenderDeadwoodBefore).toBe(74);
            expect(s.lastHand.defenderDeadwood).toBe(53);
            expect(s.lastHand.points).toBe(47);
        });

        test('an undercut pays the defender the difference and a bonus', async ({ page }) => {
            await setupHand(page, {
                player: ['2C', '3C', '4C', '9S', '9H', '9D', '6H', '7H', '8H', '8D', 'KS'],
                ai: ['AH', '2H', '3H', '5C', '5D', '5S', 'TC', 'JC', 'QC', '2S'],
                stock: ['4D', '7D', 'TD'],
                discard: ['AD'],
                phase: 'discard',
            });
            await page.evaluate(() => knockWith(hands[0].findIndex((c) => cardCode(c) === 'KS')));
            const s = await state(page);
            expect(s.lastHand.knockerDeadwood).toBe(8);
            expect(s.lastHand.defenderDeadwood).toBe(2);
            expect(s.lastHand.undercut).toBe(true);
            expect(s.lastHand.winner).toBe(1);
            expect(s.lastHand.points).toBe(31);
            expect(s.scores).toEqual([0, 31]);
        });

        test('reaching a hundred points wins the match', async ({ page }) => {
            await setupHand(page, {
                player: ['AS', '2S', '3S', '4S', '7H', '8H', '9H', 'QD', 'QC', 'QH', 'KD'],
                ai: ['5S', 'QS', 'KH', 'JC', 'TD', '9C', '7D', '6H', '4C', '2D'],
                stock: ['2C', '3D', '4D'],
                discard: ['AH'],
                phase: 'discard',
                scores: [60, 0],
            });
            await page.evaluate(() => knockWith(hands[0].findIndex((c) => cardCode(c) === 'KD')));
            const s = await state(page);
            expect(s.scores[0]).toBeGreaterThanOrEqual(100);
            expect(s.phase).toBe('gameOver');
        });

        test('the next hand is dealt fresh and the score carries over', async ({ page }) => {
            await setupHand(page, {
                player: KNOCK_HAND,
                ai: JUNK_HAND,
                stock: ['2C', '3D', '4S'],
                discard: ['AD'],
                phase: 'discard',
            });
            await page.evaluate(() => knockWith(hands[0].findIndex((c) => cardCode(c) === 'KS')));
            await page.evaluate(() => nextHand());
            const s = await state(page);
            expect(s.scores).toEqual([71, 0]);
            expect(s.player).toHaveLength(10);
            expect(s.ai).toHaveLength(10);
            expect(s.stock).toHaveLength(31);
            expect(s.phase).toBe('draw');
            expect(s.turn).toBe(0);
        });

        test('the hand is washed out when the stock runs down to two cards', async ({ page }) => {
            await setupHand(page, {
                player: KNOCK_HAND,
                ai: JUNK_HAND,
                stock: ['2C', '3D'],
                discard: ['AD'],
                phase: 'discard',
            });
            await page.evaluate(() => discardAt(hands[0].findIndex((c) => cardCode(c) === '6D')));
            const s = await state(page);
            expect(s.lastHand.wash).toBe(true);
            expect(s.scores).toEqual([0, 0]);
            expect(s.phase).toBe('handOver');
        });
    });

    // -------------------------------------------------------------------
    // The computer
    // -------------------------------------------------------------------
    test.describe('the computer', () => {
        test('draws, discards and hands the turn back', async ({ page }) => {
            await setupHand(page, {
                player: KNOCK_HAND.slice(0, 10),
                ai: ['KD', 'QH', 'JS', 'TD', '9C', '8H', '7S', '6D', '4C', '2H'],
                stock: ['3S', '5C', '6C', '9D', 'TH', 'KC'],
                discard: ['AD'],
                turn: 1,
                phase: 'draw',
            });
            await page.evaluate(() => aiStep());
            const s = await state(page);
            expect(s.ai).toHaveLength(10);
            expect(s.turn).toBe(0);
            expect(s.phase).toBe('draw');
            expect(s.discard.length).toBeGreaterThan(0);
        });

        test('takes the face-up card when it completes a meld', async ({ page }) => {
            await setupHand(page, {
                player: KNOCK_HAND.slice(0, 10),
                ai: ['5S', '5H', 'KD', 'QH', 'JS', 'TD', '9C', '8H', '7S', '4C'],
                stock: ['2C', '3D', '4S'],
                discard: ['5D'],
                turn: 1,
                phase: 'draw',
            });
            await page.evaluate(() => aiStep());
            const s = await state(page);
            expect(s.ai).toContain('5D');
            expect(s.stock).toHaveLength(3);
        });

        test('never throws back the card it has just taken', async ({ page }) => {
            await setupHand(page, {
                player: KNOCK_HAND.slice(0, 10),
                ai: ['5S', '5H', 'KD', 'QH', 'JS', 'TD', '9C', '8H', '7S', '4C'],
                stock: ['2C', '3D', '4S'],
                discard: ['5D'],
                turn: 1,
                phase: 'draw',
            });
            await page.evaluate(() => aiStep());
            const s = await state(page);
            expect(s.discard[s.discard.length - 1]).not.toBe('5D');
        });

        test('knocks once its deadwood is low enough', async ({ page }) => {
            await setupHand(page, {
                player: JUNK_HAND,
                ai: ['AH', '2H', '3H', '5C', '5D', '5S', 'TC', 'JC', 'QC', '2S'],
                stock: ['KD', '4S', '7D'],
                discard: ['AD'],
                turn: 1,
                phase: 'draw',
            });
            await page.evaluate(() => aiStep());
            const s = await state(page);
            expect(s.lastHand).not.toBeNull();
            expect(s.lastHand.knocker).toBe(1);
            expect(s.phase).toBe('handOver');
            expect(s.scores[1]).toBeGreaterThan(0);
        });

        test('plays on when you have emptied the discard pile', async ({ page }) => {
            await setupHand(page, {
                player: KNOCK_HAND.slice(0, 10),
                ai: ['KD', 'QH', 'JS', 'TD', '9H', '8D', '7S', '6S', '4C', '2D'],
                stock: ['3S', '5C', '6C', '9D', 'TH', 'KC'],
                discard: ['AD'],
                phase: 'draw',
            });
            await page.evaluate(() => takeDiscard());
            expect((await state(page)).discard).toEqual([]);
            await expect(page.locator('#btn-take')).toBeDisabled();
            await page.evaluate(() => discardAt(hands[0].findIndex((c) => cardCode(c) === 'AD')));
            await page.evaluate(() => aiStep());
            const s = await state(page);
            expect(s.ai).toHaveLength(10);
            expect(s.turn).toBe(0);
            expect(errors).toEqual([]);
        });

        test('plays its turn by itself after you discard', async ({ page }) => {
            await setupHand(page, {
                player: KNOCK_HAND,
                ai: ['KD', 'QH', 'JS', 'TD', '9C', '8H', '7S', '6S', '4C', '2H'],
                stock: ['3S', '5C', '6C', '9D', 'TH'],
                discard: ['AD'],
                phase: 'discard',
            });
            await page.evaluate(() => discardAt(hands[0].findIndex((c) => cardCode(c) === 'KS')));
            await expect.poll(async () => (await state(page)).turn, { timeout: 5000 }).toBe(0);
            const s = await state(page);
            expect(s.phase).toBe('draw');
            expect(s.ai).toHaveLength(10);
        });
    });

    // -------------------------------------------------------------------
    // The page
    // -------------------------------------------------------------------
    test.describe('the page', () => {
        test('is titled Gin Rummy', async ({ page }) => {
            await expect(page).toHaveTitle(/Gin Rummy/);
            await expect(page.locator('h1')).toHaveText('Gin Rummy');
        });

        test('has an 860 by 560 canvas', async ({ page }) => {
            await expect(page.locator('#canvas')).toHaveAttribute('width', '860');
            await expect(page.locator('#canvas')).toHaveAttribute('height', '560');
        });

        test('loads with no page or console errors', async ({ page }) => {
            await page.waitForTimeout(300);
            expect(errors).toEqual([]);
        });

        test('shows both scores, the stock count and the target', async ({ page }) => {
            await expect(page.locator('#your-score')).toHaveText('0');
            await expect(page.locator('#opp-score')).toHaveText('0');
            await expect(page.locator('#stock-count')).toHaveText('31');
            await expect(page.locator('#target')).toHaveText('100');
        });

        test('reports what your deadwood is worth', async ({ page }) => {
            const shown = await page.locator('#deadwood').textContent();
            const actual = await page.evaluate(() => bestMeldSolution(hands[0]).deadwoodValue);
            expect(Number(shown)).toBe(actual);
        });

        test('asks you to draw at the start of your turn', async ({ page }) => {
            await expect(page.locator('#status')).toContainText(/draw/i);
        });
    });

    // -------------------------------------------------------------------
    // Playing with the mouse
    // -------------------------------------------------------------------
    test.describe('the mouse', () => {
        test('clicking the stock draws from it', async ({ page }) => {
            const rect = await page.evaluate(() => stockRect());
            await clickCanvasRect(page, rect);
            const s = await state(page);
            expect(s.player).toHaveLength(11);
            expect(s.phase).toBe('discard');
        });

        test('clicking the discard pile takes the face-up card', async ({ page }) => {
            const up = (await state(page)).discard[0];
            const rect = await page.evaluate(() => discardRect());
            await clickCanvasRect(page, rect);
            const s = await state(page);
            expect(s.player).toContain(up);
            expect(s.phase).toBe('discard');
        });

        test('clicking a card in your hand picks it out', async ({ page }) => {
            await clickHandCard(page, 3);
            expect((await state(page)).selected).toBe(3);
        });

        test('clicking the picked card again throws it away', async ({ page }) => {
            await page.evaluate(() => drawFromStock());
            await clickHandCard(page, 2);
            const chosen = (await state(page)).player[2];
            await clickHandCard(page, 2);
            const s = await state(page);
            expect(s.player).toHaveLength(10);
            expect(s.discard[s.discard.length - 1]).toBe(chosen);
        });

        test('clicking the table outside everything changes nothing', async ({ page }) => {
            await page.locator('#canvas').click({ position: { x: 5, y: 5 } });
            const s = await state(page);
            expect(s.player).toHaveLength(10);
            expect(s.phase).toBe('draw');
            expect(errors).toEqual([]);
        });
    });

    // -------------------------------------------------------------------
    // Buttons
    // -------------------------------------------------------------------
    test.describe('the buttons', () => {
        test('offer the two draws at the start of a turn and nothing else', async ({ page }) => {
            await expect(page.locator('#btn-stock')).toBeEnabled();
            await expect(page.locator('#btn-take')).toBeEnabled();
            await expect(page.locator('#btn-discard')).toBeDisabled();
            await expect(page.locator('#btn-knock')).toBeDisabled();
        });

        test('offer the discard once you have drawn', async ({ page }) => {
            await page.locator('#btn-stock').click();
            await expect(page.locator('#btn-stock')).toBeDisabled();
            await expect(page.locator('#btn-take')).toBeDisabled();
            await expect(page.locator('#btn-discard')).toBeEnabled();
        });

        test('offer the knock only when the pick would leave ten or less', async ({ page }) => {
            await setupHand(page, {
                player: KNOCK_HAND,
                ai: JUNK_HAND,
                stock: ['2C', '3D', '4S'],
                discard: ['AD'],
                phase: 'discard',
            });
            await page.evaluate(() => selectCard(hands[0].findIndex((c) => cardCode(c) === '5S')));
            await expect(page.locator('#btn-knock')).toBeDisabled();
            await page.evaluate(() => selectCard(hands[0].findIndex((c) => cardCode(c) === 'KS')));
            await expect(page.locator('#btn-knock')).toBeEnabled();
        });

        test('the knock button ends the hand', async ({ page }) => {
            await setupHand(page, {
                player: KNOCK_HAND,
                ai: JUNK_HAND,
                stock: ['2C', '3D', '4S'],
                discard: ['AD'],
                phase: 'discard',
            });
            await page.evaluate(() => selectCard(hands[0].findIndex((c) => cardCode(c) === 'KS')));
            await page.locator('#btn-knock').click();
            await expect(page.locator('#overlay')).toBeVisible();
            await expect(page.locator('#overlay-title')).toContainText(/knock/i);
            expect((await state(page)).phase).toBe('handOver');
        });

        test('the overlay button deals the next hand', async ({ page }) => {
            await setupHand(page, {
                player: KNOCK_HAND,
                ai: JUNK_HAND,
                stock: ['2C', '3D', '4S'],
                discard: ['AD'],
                phase: 'discard',
            });
            await page.evaluate(() => knockWith(hands[0].findIndex((c) => cardCode(c) === 'KS')));
            await page.locator('#btn-next').click();
            await expect(page.locator('#overlay')).toBeHidden();
            const s = await state(page);
            expect(s.phase).toBe('draw');
            expect(s.player).toHaveLength(10);
        });

        test('the overlay spells out the lay-off and the running score', async ({ page }) => {
            await setupHand(page, {
                player: KNOCK_HAND,
                ai: ['5C', '6C', 'TC', 'KD', 'QH', 'JS', '9D', '8S', '4H', '2D'],
                stock: ['2C', '3D', '4S'],
                discard: ['AD'],
                phase: 'discard',
            });
            await page.evaluate(() => knockWith(hands[0].findIndex((c) => cardCode(c) === 'KS')));
            const detail = await page.locator('#overlay-sub').textContent();
            expect(detail).toContain('5C');
            expect(detail).toContain('6C');
            expect(detail).toContain('TC');
            expect(detail).toContain('47 points to you');
        });

        test('a new match clears the scores', async ({ page }) => {
            await setupHand(page, {
                player: KNOCK_HAND,
                ai: JUNK_HAND,
                stock: ['2C', '3D', '4S'],
                discard: ['AD'],
                phase: 'discard',
            });
            await page.evaluate(() => knockWith(hands[0].findIndex((c) => cardCode(c) === 'KS')));
            await page.locator('#btn-new').click();
            const s = await state(page);
            expect(s.scores).toEqual([0, 0]);
            expect(s.phase).toBe('draw');
            await expect(page.locator('#your-score')).toHaveText('0');
        });
    });

    // -------------------------------------------------------------------
    // Keyboard
    // -------------------------------------------------------------------
    test.describe('the keyboard', () => {
        test('S draws from the stock and T takes the face-up card', async ({ page }) => {
            await page.keyboard.press('s');
            expect((await state(page)).player).toHaveLength(11);
            await page.evaluate(() => { setupHand({ phase: 'draw' }); });
            const up = (await state(page)).discard.slice(-1)[0];
            await page.keyboard.press('t');
            expect((await state(page)).player).toContain(up);
        });

        test('the arrow keys move the pick along your hand', async ({ page }) => {
            await page.keyboard.press('ArrowRight');
            const first = (await state(page)).selected;
            await page.keyboard.press('ArrowRight');
            expect((await state(page)).selected).toBe(first + 1);
            await page.keyboard.press('ArrowLeft');
            expect((await state(page)).selected).toBe(first);
        });

        test('Enter throws the picked card', async ({ page }) => {
            await page.keyboard.press('s');
            await page.evaluate(() => selectCard(4));
            const chosen = (await state(page)).player[4];
            await page.keyboard.press('Enter');
            const s = await state(page);
            expect(s.player).toHaveLength(10);
            expect(s.discard[s.discard.length - 1]).toBe(chosen);
        });

        test('K knocks when the pick allows it', async ({ page }) => {
            await setupHand(page, {
                player: KNOCK_HAND,
                ai: JUNK_HAND,
                stock: ['2C', '3D', '4S'],
                discard: ['AD'],
                phase: 'discard',
            });
            await page.evaluate(() => selectCard(hands[0].findIndex((c) => cardCode(c) === 'KS')));
            await page.keyboard.press('k');
            const s = await state(page);
            expect(s.phase).toBe('handOver');
            expect(s.lastHand.knocker).toBe(0);
        });

        test('Enter deals the next hand once one is over', async ({ page }) => {
            await setupHand(page, {
                player: KNOCK_HAND,
                ai: JUNK_HAND,
                stock: ['2C', '3D', '4S'],
                discard: ['AD'],
                phase: 'discard',
            });
            await page.evaluate(() => knockWith(hands[0].findIndex((c) => cardCode(c) === 'KS')));
            await page.keyboard.press('Enter');
            const s = await state(page);
            expect(s.phase).toBe('draw');
            expect(s.player).toHaveLength(10);
            expect(s.scores).toEqual([71, 0]);
            await expect(page.locator('#overlay')).toBeHidden();
        });

        test('N starts a new match', async ({ page }) => {
            await page.evaluate(() => { scores[0] = 40; });
            await page.keyboard.press('n');
            expect((await state(page)).scores).toEqual([0, 0]);
        });
    });
});
