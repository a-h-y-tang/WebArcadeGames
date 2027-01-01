// The rules in game.js, songs.js and scores.js, without the page's timers.
const { test, expect } = require('@playwright/test');
const { KEYS, LAST, open, five } = require('./helpers');

test.beforeEach(async ({ page }) => { await open(page); });
test.afterEach(async ({ page }) => { expect(page.gameErrors).toEqual([]); });

test.describe('songs', () => {
    test('there are twelve, and each has a name, a verse and fair numbers', async ({ page }) => {
        const songs = await page.evaluate(() => SONGS.map((s) => ({ ...s, open: s.goal === Infinity })));
        expect(songs).toHaveLength(12);
        songs.forEach((s, i) => {
            expect(s.name && s.verse && s.ref).toBeTruthy();
            expect([4, 5, 6]).toContain(s.pads);
            expect(s.open).toBe(i === LAST);
            if (!s.open) expect(s.goal).toBeGreaterThan(s.from);
        });
        expect(new Set(songs.map((s) => s.name)).size).toBe(12);
    });

    test('the first eleven grow longer, wider and quicker, and the last is the classic game', async ({ page }) => {
        const songs = await page.evaluate(() => SONGS);
        for (let i = 1; i < LAST; i++) {
            expect(songs[i].pads).toBeGreaterThanOrEqual(songs[i - 1].pads);
            expect(songs[i].beat).toBeLessThanOrEqual(songs[i - 1].beat);
        }
        expect(songs[LAST]).toMatchObject({ pads: 4, from: 1, beat: 460 });
    });

    test('no light flashes three times in a second', async ({ page }) => {
        const beats = await page.evaluate(() => SONGS.map((s) => s.beat));
        expect(Math.min(...beats)).toBeGreaterThan(334);
    });
});

test.describe('melodies', () => {
    test('start at the length of the song, on its own instruments, never one note three times running', async ({ page }) => {
        const bad = await page.evaluate(() => {
            const wrong = [];
            SONGS.forEach((s, i) => {
                for (let n = 0; n < 200; n++) {
                    newGame(i);
                    if (game.melody.length !== s.from) wrong.push('length');
                    while (game.melody.length < 12) game.melody.push(nextNote());
                    if (game.melody.some((v) => !(v >= 0 && v < s.pads))) wrong.push('note');
                    if (game.melody.some((v, k) => k > 1 && v === game.melody[k - 1] && v === game.melody[k - 2])) wrong.push('three');
                }
            });
            return wrong;
        });
        expect(bad).toEqual([]);
    });

    test('differ from game to game', async ({ page }) => {
        const melodies = await page.evaluate(() => Array.from({ length: 20 }, () => {
            newGame(10);
            return game.melody.join();
        }));
        expect(new Set(melodies).size).toBeGreaterThan(10);
    });
});

test.describe('echoing', () => {
    const run = (page, song, melody, notes, set = {}) => page.evaluate(([s, m, ns, extra]) => {
        newGame(s, m);
        game.turn = 'echo';
        Object.assign(game, extra);
        const kinds = ns.map((n) => playNote(n)?.kind ?? null);
        return { kinds, game: JSON.parse(JSON.stringify(game)) };
    }, [song, melody, notes, set]);

    test('a right note moves on, and is worth nothing alone', async ({ page }) => {
        const { kinds, game } = await run(page, 1, [0, 2, 1], [0]);
        expect(kinds).toEqual(['right']);
        expect(game).toMatchObject({ at: 1, score: 0, turn: 'echo' });
    });

    test('a whole melody brings ten points a note and grows by one', async ({ page }) => {
        const { kinds, game } = await run(page, 1, [0, 2, 1], [0, 2, 1]);
        expect(kinds).toEqual(['right', 'right', 'melody']);
        expect(game).toMatchObject({ at: 0, score: 30, turn: 'listen', longest: 3, phase: 'play' });
        expect(game.melody.slice(0, 3)).toEqual([0, 2, 1]);
        expect(game.melody).toHaveLength(4);
    });

    test('a melody heard again brings half, and the next one is whole again', async ({ page }) => {
        const { game } = await run(page, 1, [0, 2, 1], [0, 2, 1], { heard: true });
        expect(game).toMatchObject({ score: 15, heard: false });
    });

    test('hearing again starts the melody over', async ({ page }) => {
        const result = await page.evaluate(() => {
            newGame(1, [0, 1]);
            const early = hearAgain(); // it is still playing
            game.turn = 'echo';
            playNote(0);
            return [early, hearAgain(), game.at, game.turn, game.heard, game.chances];
        });
        expect(result).toEqual([false, true, 0, 'listen', true, 3]);
    });

    test('the goal ends the song, with a bonus', async ({ page }) => {
        const { kinds, game } = await run(page, 1, [0, 1, 2, 3, 0], [0, 1, 2, 3, 0]);
        expect(kinds[4]).toBe('song');
        expect(game).toMatchObject({ phase: 'told', score: 50 + 200, longest: 5 });
        expect(game.melody).toHaveLength(5);
    });

    test('a wrong note costs a chance and starts the same melody over', async ({ page }) => {
        const { kinds, game } = await run(page, 1, [0, 2, 1], [0, 3]);
        expect(kinds).toEqual(['right', 'wrong']);
        expect(game).toMatchObject({ at: 0, chances: 2, melody: [0, 2, 1], turn: 'listen', score: 0, phase: 'play' });
    });

    test('the third wrong note ends the game and keeps the points', async ({ page }) => {
        const { game } = await run(page, 1, [0], [2], { chances: 1, score: 90 });
        expect(game).toMatchObject({ phase: 'over', chances: 0, score: 90 });
    });

    test('nothing counts while the melody plays, nor a pad that is not there', async ({ page }) => {
        expect((await run(page, 1, [0], [0, 2], { turn: 'listen' })).kinds).toEqual([null, null]);
        expect((await run(page, 1, [0], [4, -1, 1.5, NaN])).kinds).toEqual([null, null, null, null]);
    });

    test('the last song has no goal', async ({ page }) => {
        const melody = Array.from({ length: 60 }, (_, i) => i % 4);
        const { kinds, game } = await run(page, LAST, melody, melody);
        expect(kinds[59]).toBe('melody');
        expect(game.melody).toHaveLength(61);
    });

    test('the next song keeps the points and the chances', async ({ page }) => {
        const game = await page.evaluate(() => {
            newGame(0, [0, 1, 2, 3]);
            Object.assign(game, { turn: 'echo', chances: 2 });
            [0, 1, 2, 3].forEach(playNote);
            nextSong();
            return game;
        });
        expect(game).toMatchObject({ song: 1, phase: 'play', turn: 'listen', chances: 2, score: 140 });
        expect(game.melody).toHaveLength(2);
    });
});

test.describe('scores', () => {
    test('keep the best five, best first, the older ahead between equals', async ({ page }) => {
        const list = await page.evaluate(() => {
            [30, 10, 50, 20, 40, 60, 5].forEach((n) => addScore(`P${n}`, n, 3));
            const places = [rankOf(60), rankOf(20), rankOf(0), rankOf(NaN)];
            return { places, names: loadScores().map((s) => s.name) };
        });
        expect(list).toEqual({ places: [1, -1, -1, -1], names: ['P60', 'P50', 'P40', 'P30', 'P20'] });
    });

    test('names are trimmed and cut, and an empty one becomes Friend', async ({ page }) => {
        const names = await page.evaluate(() => ['  Mary   Ann ', '', '   ', 'x'.repeat(40), '🎵'.repeat(20)].map(cleanName));
        expect(names).toEqual(['Mary Ann', 'Friend', 'Friend', 'x'.repeat(12), '🎵'.repeat(12)]);
    });

    for (const [name, raw] of Object.entries({ nonsense: '{oops', 'not a list': '{"a":1}', null: 'null' })) {
        test(`a stored list that is ${name} counts as empty`, async ({ page }) => {
            expect(await page.evaluate(([k, v]) => { localStorage.setItem(k, v); return loadScores(); }, [KEYS.scores, raw])).toEqual([]);
        });
    }

    test('bad entries are dropped and good ones kept', async ({ page }) => {
        const list = await page.evaluate(([k, good]) => {
            localStorage.setItem(k, JSON.stringify([null, 7, { name: 'a' }, { name: 'b', score: -1, longest: 1 }, { name: 'c', score: 1e99, longest: 1 }, ...good]));
            return loadScores();
        }, [KEYS.scores, five]);
        expect(list).toEqual(five);
    });
});
