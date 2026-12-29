// The board itself: dealing, turning cards, slips, pausing and input.
// Voyages, scores and saved games are in voyage.spec.js.
const { test, expect } = require('@playwright/test');
const { GAME_URL, playBoard, setDeck, clearBoard } = require('./helpers');

test.beforeEach(async ({ page }) => { await page.goto(GAME_URL); });

test.describe('the twelve boards', () => {
    test('there are twelve, and none is smaller than the one before', async ({ page }) => {
        const pairs = await page.evaluate(() => BOARDS.map((b) => b.pairs));
        expect(pairs).toHaveLength(12);
        expect(pairs).toEqual([...pairs].sort((a, b) => a - b));
    });

    test('every board has a shape that holds its cards exactly', async ({ page }) => {
        const wrong = await page.evaluate(() => BOARDS.filter((b) => b.short * b.long !== b.pairs * 2 || b.short > b.long));
        expect(wrong).toEqual([]);
    });

    test('every board has a name and a verse from Genesis', async ({ page }) => {
        const boards = await page.evaluate(() => BOARDS.map(({ name, verse, ref }) => ({ name, verse, ref })));
        for (const b of boards) {
            expect(b.name).not.toBe('');
            expect(b.verse.length).toBeGreaterThan(20);
            expect(b.ref).toMatch(/^Genesis [6-9]:\d+$/);
        }
        expect(new Set(boards.map((b) => b.name)).size).toBe(12);
    });

    test('every kind of picture has a different name', async ({ page }) => {
        const { names, count, faces } = await page.evaluate(() => ({
            count: Object.keys(KINDS).length,
            names: new Set(Object.values(KINDS).map((k) => k.name)).size,
            faces: new Set(Object.values(KINDS).map((k) => k.face)).size,
        }));
        expect(names).toBe(count);
        expect(faces).toBe(count);
    });

    test('dealing puts exactly two of each picture on every board', async ({ page }) => {
        const bad = await page.evaluate(() => BOARDS.flatMap((b, level) => {
            const out = [];
            for (let n = 0; n < 40; n++) {
                const { deck } = deal(level);
                const tally = {};
                for (const id of deck) tally[id] = (tally[id] || 0) + 1;
                const fair = deck.length === b.pairs * 2
                    && Object.keys(tally).length === b.pairs
                    && Object.values(tally).every((v) => v === 2)
                    && deck.every((id) => id in KINDS);
                if (!fair) out.push(level);
            }
            return out;
        }));
        expect(bad).toEqual([]);
    });

    test('two deals of a board are laid out differently', async ({ page }) => {
        const layouts = await page.evaluate(() => new Set(Array.from({ length: 10 }, () => deal(11).deck.join())).size);
        expect(layouts).toBeGreaterThan(5);
    });
});

test.describe('turning cards', () => {
    test.beforeEach(async ({ page }) => { await playBoard(page, 3); await setDeck(page); });

    test('a board starts with every card face down', async ({ page }) => {
        await expect(page.locator('.card-tile')).toHaveCount(16);
        await expect(page.locator('.card-tile.up')).toHaveCount(0);
        await expect(page.locator('#pairs')).toHaveText('0/8');
        await expect(page.locator('#moves')).toHaveText('0');
        await expect(page.locator('#slips')).toHaveText('0');
    });

    test('clicking a card turns it over', async ({ page }) => {
        await page.locator('.card-tile').nth(5).click();
        await expect(page.locator('.card-tile').nth(5)).toHaveClass(/up/);
        await expect(page.locator('#moves')).toHaveText('0');
    });

    test('a matching pair stays up, counts one move and goes aboard', async ({ page }) => {
        await page.locator('.card-tile').nth(0).click();
        await page.locator('.card-tile').nth(1).click();
        await expect(page.locator('.card-tile.found')).toHaveCount(2);
        await expect(page.locator('#pairs')).toHaveText('1/8');
        await expect(page.locator('#moves')).toHaveText('1');
        await expect(page.locator('#aboard span')).toHaveCount(1);
    });

    test('a miss turns both cards back by itself', async ({ page }) => {
        await page.locator('.card-tile').nth(0).click();
        await page.locator('.card-tile').nth(2).click();
        await expect(page.locator('.card-tile.up')).toHaveCount(2);
        await expect(page.locator('#moves')).toHaveText('1');
        await expect(page.locator('.card-tile.up')).toHaveCount(0);
        await expect(page.locator('#pairs')).toHaveText('0/8');
    });

    test('a third card turned after a miss puts the missed pair back at once', async ({ page }) => {
        const up = await page.evaluate(() => {
            flipAt(0); flipAt(2);
            missedAt -= SKIP_AFTER_MS;
            flipAt(4);
            return board.deck.map((_, i) => i).filter(isUp);
        });
        expect(up).toEqual([4]);
        await page.waitForTimeout(1100);    // the old miss must not turn the new card back
        await expect(page.locator('.card-tile.up')).toHaveCount(1);
    });

    test('a third card is ignored in the first instant after a miss', async ({ page }) => {
        const up = await page.evaluate(() => {
            flipAt(0); flipAt(2); flipAt(4);
            return board.deck.map((_, i) => i).filter(isUp);
        });
        expect(up).toEqual([0, 2]);
    });

    test('turning the same card twice is not a pair', async ({ page }) => {
        await page.locator('.card-tile').nth(0).dblclick();
        await expect(page.locator('#moves')).toHaveText('0');
        await expect(page.locator('.card-tile.up')).toHaveCount(1);
    });

    test('a found card cannot be turned again', async ({ page }) => {
        const first = await page.evaluate(() => { flipAt(0); flipAt(1); flipAt(0); return board.first; });
        expect(first).toBeNull();
    });
});

test.describe('slips', () => {
    // turnOver() is the whole rule, so it is tested without a page to play on.
    const play = (page, turns) => page.evaluate((list) => {
        const b = { ...deal(0), deck: ['lion', 'lion', 'bear', 'bear', 'sheep', 'sheep', 'camel', 'camel'] };
        for (const i of list) turnOver(b, i);
        return { slips: b.slips, moves: b.moves };
    }, turns);

    test('missing with two cards never seen before is no slip', async ({ page }) => {
        expect(await play(page, [0, 2])).toEqual({ slips: 0, moves: 1 });
    });

    test('missing when the partner had been seen is a slip', async ({ page }) => {
        // lion, bear; then the other lion with a sheep
        expect(await play(page, [0, 2, 1, 4])).toEqual({ slips: 1, moves: 2 });
    });

    test('turning a second card already seen not to match is a slip', async ({ page }) => {
        expect(await play(page, [0, 2, 4, 2])).toEqual({ slips: 1, moves: 2 });
    });

    test('starting from a known card whose partner is unseen is no slip', async ({ page }) => {
        expect(await play(page, [0, 2, 0, 4])).toEqual({ slips: 0, moves: 2 });
    });

    test('pairs never cost a slip', async ({ page }) => {
        expect(await play(page, [0, 2, 1, 0, 3, 2])).toEqual({ slips: 0, moves: 3 });
    });

    test('points are 100 a pair, less 25 a slip, and never under 20 a pair', async ({ page }) => {
        const p = await page.evaluate(() => [boardPoints(2, 0), boardPoints(2, 3), boardPoints(2, 500)]);
        expect(p).toEqual([800, 725, 160]);
    });

    test('a slip shows in the counts', async ({ page }) => {
        await playBoard(page, 3);
        await setDeck(page);
        await page.evaluate(() => { flipAt(0); flipAt(2); settleMiss(); flipAt(1); flipAt(4); });
        await expect(page.locator('#slips')).toHaveText('1');
    });
});

test.describe('clearing a board', () => {
    test('the last pair brings up the result', async ({ page }) => {
        await playBoard(page, 3);
        await clearBoard(page);
        await expect(page.locator('#overlay')).toBeVisible();
        await expect(page.locator('#overlay-title')).toHaveText('All aboard!');
        await expect(page.locator('#overlay-sub')).toContainText('8 pairs in 8 moves');
        await expect(page.locator('#overlay-verse')).toContainText('Genesis 7:14');
    });

    test('the finished board is seen before the panel covers it', async ({ page }) => {
        await playBoard(page, 1);
        await setDeck(page);
        const hidden = await page.evaluate(() => {
            for (let i = 0; i < 8; i++) flipAt(i);
            return document.getElementById('overlay').hidden;
        });
        expect(hidden).toBe(true);
        await expect(page.locator('#overlay')).toBeVisible();
    });

    test('the next board opens and Next leads to it', async ({ page }) => {
        await playBoard(page, 1);
        await clearBoard(page);
        await page.locator('#btn-next').click();
        await expect(page.locator('#level')).toHaveText('2/12');
        await expect(page.locator('.card-tile')).toHaveCount(12);
    });

    test('Play again deals the same board afresh', async ({ page }) => {
        await playBoard(page, 1);
        await clearBoard(page);
        await page.locator('#btn-again').click();
        await expect(page.locator('#level')).toHaveText('1/12');
        await expect(page.locator('.card-tile.up')).toHaveCount(0);
        await expect(page.locator('#moves')).toHaveText('0');
    });

    test('there is no Next after the last board', async ({ page }) => {
        await playBoard(page, 12);
        await clearBoard(page);
        await expect(page.locator('#overlay')).toBeVisible();
        await expect(page.locator('#btn-next')).toBeHidden();
    });
});

test.describe('keyboard', () => {
    test('a whole board can be played from the title without a mouse', async ({ page }) => {
        await page.keyboard.press('Enter');     // the first button: begin the voyage
        await expect(page.locator('#overlay')).toBeHidden();
        await setDeck(page);
        await page.keyboard.press('Enter');
        await expect(page.locator('.card-tile').nth(0)).toHaveClass(/up/);
        await page.evaluate(() => { document.querySelectorAll('.card-tile')[1].focus(); });
        await page.keyboard.press('Space');
        await expect(page.locator('#pairs')).toHaveText('1/4');
    });

    test('arrows walk the grid as it is drawn, and stop at its edges', async ({ page }) => {
        await playBoard(page, 6);               // 4 by 5, so rows and columns differ
        const at = () => page.evaluate(() => {
            const r = document.activeElement.getBoundingClientRect();
            return { x: Math.round(r.left), y: Math.round(r.top) };
        });
        const start = await at();
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('ArrowUp');
        expect(await at()).toEqual(start);
        await page.keyboard.press('ArrowRight');
        const right = await at();
        expect(right.y).toBe(start.y);
        expect(right.x).toBeGreaterThan(start.x);
        await page.keyboard.press('ArrowDown');
        const down = await at();
        expect(down.x).toBe(right.x);
        expect(down.y).toBeGreaterThan(right.y);
        for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowRight');
        expect((await at()).y).toBe(down.y);
    });

    test('holding Enter does not turn a card over and over', async ({ page }) => {
        await playBoard(page, 3);
        await setDeck(page);
        await page.keyboard.down('Enter');
        await page.evaluate(() => { flipAt(2); settleMiss(); });
        await page.keyboard.down('Enter');      // a repeat
        await page.keyboard.up('Enter');
        await expect(page.locator('.card-tile.up')).toHaveCount(0);
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        await playBoard(page, 3);
        await page.keyboard.press('Control+p');
        await expect(page.locator('#overlay')).toBeHidden();
    });
});

test.describe('pausing', () => {
    test.beforeEach(async ({ page }) => { await playBoard(page, 3); await setDeck(page); });

    for (const key of ['p', 'Escape']) {
        test(`${key} pauses and resumes`, async ({ page }) => {
            await page.keyboard.press(key);
            await expect(page.locator('#overlay-title')).toHaveText('Paused');
            await page.keyboard.press(key);
            await expect(page.locator('#overlay')).toBeHidden();
        });
    }

    test('no card turns while paused', async ({ page }) => {
        await page.locator('#btn-pause').click();
        await page.evaluate(() => flipAt(0));
        await expect(page.locator('.card-tile.up')).toHaveCount(0);
    });

    test('the clock stands still while paused', async ({ page }) => {
        await page.locator('#btn-pause').click();
        const before = await page.evaluate(() => boardMs);
        await page.waitForTimeout(500);
        expect(await page.evaluate(() => boardMs)).toBe(before);
    });

    test('pausing on a miss does not give longer to look at it', async ({ page }) => {
        await page.evaluate(() => { flipAt(0); flipAt(2); pause(); });
        await expect(page.locator('.card-tile.up')).toHaveCount(0);
    });

    test('leaving the page pauses the board', async ({ page }) => {
        await page.evaluate(() => {
            Object.defineProperty(document, 'hidden', { value: true, configurable: true });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        await expect(page.locator('#overlay-title')).toHaveText('Paused');
    });

    test('Menu leads back to the title', async ({ page }) => {
        await page.locator('#btn-pause').click();
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText("Noah's Ark Pairs");
    });
});

test.describe('screen readers', () => {
    test('a face-down card says where it is, but not what it is', async ({ page }) => {
        await playBoard(page, 3);
        await setDeck(page);
        await expect(page.locator('.card-tile').first()).toHaveAttribute('aria-label', 'Row 1, column 1, face down');
        await expect(page.locator('.card-tile').first()).toHaveText('');
    });

    test('turned cards and pairs are named and announced', async ({ page }) => {
        await playBoard(page, 3);
        await setDeck(page);
        await page.evaluate(() => flipAt(0));
        const name = await page.evaluate(() => KINDS[board.deck[0]].name);
        await expect(page.locator('.card-tile').first()).toHaveAttribute('aria-label', `Row 1, column 1, ${name}`);
        await expect(page.locator('#announce')).toContainText(name);
        await page.evaluate(() => flipAt(1));
        await expect(page.locator('#announce')).toContainText('a pair');
    });

    test('the board cannot be reached behind a panel', async ({ page }) => {
        expect(await page.evaluate(() => document.getElementById('play').inert)).toBe(true);
        await playBoard(page, 3);
        expect(await page.evaluate(() => document.getElementById('play').inert)).toBe(false);
    });
});
