// The rules, played through game.js without touching the page.
const { test, expect } = require('@playwright/test');
const { open } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });

test.describe('the scrolls', () => {
    test('there are twelve, with six different words each, and no word comes twice', async ({ page }) => {
        const scrolls = await page.evaluate(() => SCROLLS);
        expect(scrolls).toHaveLength(12);
        for (const s of scrolls) expect(s.words, s.name).toHaveLength(6);
        const all = scrolls.flatMap((s) => s.words.map((w) => w.word));
        expect(new Set(all).size).toBe(72);
        for (const w of all) expect(w).toMatch(/^[a-z]{5}$/);
    });

    test('every hidden word may be guessed', async ({ page }) => {
        expect(await page.evaluate(() => SCROLLS.flatMap((s) => s.words).filter((w) => !WORDS.has(w.word)))).toEqual([]);
    });

    test('every verse has its word and a reference, and the hint never gives the word away', async ({ page }) => {
        const rows = await page.evaluate(() => SCROLLS.flatMap((s) => s.words)
            .map((w) => ({ ...w, hint: verseParts(w).map((p) => (p.hidden ? '_' : p.text)).join('') })));
        for (const { word, ref, verse, hint } of rows) {
            expect(verse, word).toMatch(new RegExp(`\\b${word}\\b`, 'i'));
            expect(ref, word).toMatch(/^[1-3]? ?[A-Z][a-z]+ \d+:\d+$/);
            expect(hint, word).toContain('_');
            expect(hint.toLowerCase(), word).not.toContain(word);
        }
    });
});

test.describe('the word list', () => {
    test('has everyday words, Bible names and nothing but five letters', async ({ page }) => {
        const r = await page.evaluate(() => ({
            size: WORDS.size,
            odd: [...WORDS].filter((w) => !/^[a-z]{5}$/.test(w)),
            // All refused by the short list the game first had.
            known: ['slate', 'adieu', 'haman', 'rhoda', 'abbey', 'lemon', 'tiger'].filter((w) => !WORDS.has(w)),
        }));
        expect(r.size).toBeGreaterThan(5000);
        expect(r.odd).toEqual([]);
        expect(r.known).toEqual([]);
    });
});

test.describe('marking a guess', () => {
    for (const [guess, answer, marks] of [
        ['crane', 'crane', 'ccccc'],
        ['fudgy', 'crank', 'aaaaa'],
        ['react', 'crane', 'ppcpa'],
        ['bobby', 'abbey', 'pacac'],
        ['sheep', 'psalm', 'paaap'],
        ['manna', 'aaron', 'acpap'],
    ]) {
        test(`${guess} against ${answer}`, async ({ page }) => {
            const got = await page.evaluate(([g, a]) => evaluate(g, a).map((m) => m[0]).join(''), [guess, answer]);
            expect(got).toBe(marks);
        });
    }
});

test.describe('a game', () => {
    test('a new one has three lamps, no points and three words of its scroll', async ({ page }) => {
        const r = await page.evaluate(() => {
            newGame(3);
            return { game, pool: SCROLLS[3].words.map((w) => w.word) };
        });
        expect(r.game).toMatchObject({ phase: 'guess', scroll: 3, index: 0, lamps: 3, score: 0, guesses: [], current: '' });
        expect(new Set(r.game.words).size).toBe(3);
        for (const w of r.game.words) expect(r.pool).toContain(w);
    });

    test('two games in a row at one scroll show all six words', async ({ page }) => {
        const n = await page.evaluate(() => {
            newGame(0);
            const first = game.words;
            newGame(0);
            return new Set([...first, ...game.words]).size;
        });
        expect(n).toBe(6);
    });

    test('a short word and an unknown word cost nothing', async ({ page }) => {
        const r = await page.evaluate(() => {
            newGame(0, ['light', 'earth', 'night']);
            [...'lig'].forEach(typeLetter);
            const short = submitGuess().reason;
            [...'zz'].forEach(typeLetter);
            const unknown = submitGuess().reason;
            return { short, unknown, rows: game.guesses.length, current: game.current };
        });
        expect(r).toEqual({ short: 'short', unknown: 'unknown', rows: 0, current: 'ligzz' });
    });

    test('a row takes five letters, and backspace takes them away', async ({ page }) => {
        const r = await page.evaluate(() => {
            newGame(0);
            [...'abcdefg', '1', 'é'].forEach(typeLetter);
            const full = game.current;
            backspace();
            return [full, game.current];
        });
        expect(r).toEqual(['abcde', 'abcd']);
    });

    test('points fall by 100 with each try, and halve with the verse', async ({ page }) => {
        const points = await page.evaluate(() => [1, 2, 3, 4, 5, 6].map((tries) => {
            const play = (hint) => {
                newGame(0, ['light', 'earth', 'night']);
                if (hint) askHint();
                for (let i = 1; i < tries; i++) guessWord('moldy');
                guessWord('light');
                return game.score;
            };
            return [play(false), play(true)];
        }));
        expect(points).toEqual([[600, 300], [500, 250], [400, 200], [300, 150], [200, 100], [100, 50]]);
    });

    test('the verse can only be asked for once, while guessing', async ({ page }) => {
        const r = await page.evaluate(() => {
            newGame(0, ['light', 'earth', 'night']);
            const asked = [askHint(), askHint()];
            guessWord('light');
            nextWord();
            const fresh = game.hinted;
            guessWord('earth');
            return [...asked, fresh, askHint()];
        });
        expect(r).toEqual([true, false, false, false]);
    });

    test('six wrong guesses put out a lamp and go on to the next word', async ({ page }) => {
        const r = await page.evaluate(() => {
            newGame(0, ['light', 'earth', 'night']);
            for (let i = 0; i < 6; i++) guessWord('moldy');
            const told = { phase: game.phase, lamps: game.lamps, found: wordFound() };
            nextWord();
            return { told, index: game.index, phase: game.phase };
        });
        expect(r).toEqual({ told: { phase: 'told', lamps: 2, found: false }, index: 1, phase: 'guess' });
    });

    test('the third lamp ends the game', async ({ page }) => {
        const r = await page.evaluate(() => {
            newGame(0, ['light', 'earth', 'night']);
            for (let w = 0; w < 3; w++) {
                for (let i = 0; i < 6; i++) guessWord('moldy');
                nextWord();
            }
            return game;
        });
        expect(r).toMatchObject({ phase: 'over', won: false, lamps: 0, scroll: 0, score: 0 });
    });

    test('a finished scroll gives 100 for each lamp and opens the next', async ({ page }) => {
        const r = await page.evaluate(() => {
            newGame(0, ['light', 'earth', 'night']);
            for (const w of ['light', 'earth', 'night']) { guessWord(w); if (w !== 'night') nextWord(); }
            const told = { ...game };
            nextWord();
            return { told, next: { ...game }, reached: loadReached(), pool: SCROLLS[1].words.map((w) => w.word) };
        });
        expect(r.told.score).toBe(2100);
        expect(r.told.gained).toEqual({ word: 600, lamps: 300, relit: false });
        expect(r.next).toMatchObject({ scroll: 1, index: 0, phase: 'guess', score: 2100 });
        for (const w of r.next.words) expect(r.pool).toContain(w);
        expect(r.reached).toBe(2);
    });

    test('a scroll without a miss lights one lamp again, and a scroll with one does not', async ({ page }) => {
        const r = await page.evaluate(() => {
            const scroll = (missFirst) => {
                game.words.forEach((w, i) => {
                    if (missFirst && i === 0) for (let k = 0; k < 6; k++) guessWord('moldy');
                    else guessWord(w);
                    nextWord();
                });
                return game.lamps;
            };
            newGame(0);
            return [scroll(true), scroll(false), scroll(false)];
        });
        expect(r).toEqual([2, 3, 3]);
    });

    test('the twelfth scroll ends the game with a win', async ({ page }) => {
        const r = await page.evaluate(() => {
            newGame(0);
            let turns = 0;
            while (game.phase !== 'over' && turns++ < 100) { guessWord(game.words[game.index]); nextWord(); }
            return { turns, game, reached: loadReached() };
        });
        expect(r.turns).toBe(36);
        expect(r.game).toMatchObject({ phase: 'over', won: true, scroll: 11, score: 36 * 600 + 12 * 300 });
        expect(r.reached).toBe(12);
    });

    test('the keys keep the best news about a letter, and only for this word', async ({ page }) => {
        const r = await page.evaluate(() => {
            newGame(0, ['light', 'earth', 'night']);
            guessWord('right');
            guessWord('girls');
            const seen = ['i', 'g', 'l', 'r', 'z'].map(keyState);
            guessWord('light');
            nextWord();
            return { seen, after: keyState('g') };
        });
        expect(r).toEqual({ seen: ['correct', 'correct', 'present', 'absent', ''], after: '' });
    });
});

test.describe('the streak', () => {
    test('grows with every word found and ends with a miss', async ({ page }) => {
        const r = await page.evaluate(() => {
            newGame(0, ['light', 'earth', 'night']);
            guessWord('light'); nextWord();
            guessWord('earth'); nextWord();
            const two = loadStreak();
            for (let i = 0; i < 6; i++) guessWord('moldy');
            return { two, after: loadStreak(), longest: loadLongest() };
        });
        expect(r).toEqual({ two: 2, after: 0, longest: 2 });
    });

    test('walking away from a word already begun ends it', async ({ page }) => {
        const r = await page.evaluate(() => {
            newGame(0, ['light', 'earth', 'night']);
            guessWord('light'); nextWord();
            newGame(0, ['light', 'earth', 'night']); // nothing guessed yet: no harm
            const kept = loadStreak();
            guessWord('moldy');
            newGame(0);
            return [kept, loadStreak()];
        });
        expect(r).toEqual([1, 0]);
    });
});
