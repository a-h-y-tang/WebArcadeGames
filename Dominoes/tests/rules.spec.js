const { test, expect } = require('@playwright/test');
const { open } = require('./helpers');

test.describe('Walk Together: rules', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('a set is 28 different bones worth 168 pips', async ({ page }) => {
        const r = await page.evaluate(() => {
            const set = fullSet();
            return [set.length, new Set(set.map(String)).size, handPips(set), set.every(([a, b]) => a <= b)];
        });
        expect(r).toEqual([28, 28, 168, true]);
    });

    test('a bone fits an end that shows one of its numbers', async ({ page }) => {
        const r = await page.evaluate(() => {
            const road = [[2, 5], [5, 4]];
            return [endsOf(road), fitsOf([2, 6], road), fitsOf([4, 6], road), fitsOf([2, 4], road), fitsOf([5, 5], road),
                endsOf([]), playable([[0, 1], [2, 3], [4, 4]], road)];
        });
        expect(r).toEqual([
            { left: 2, right: 4 }, { left: true, right: false }, { left: false, right: true },
            { left: true, right: true }, { left: false, right: false }, null, [1, 2],
        ]);
    });

    test('the highest double leads, or the heaviest bone when there is none', async ({ page }) => {
        const r = await page.evaluate(() => [
            openingMove([[[1, 1], [5, 6]], [[4, 4], [0, 1]]]),
            openingMove([[[1, 2], [0, 6]], [[3, 4], [5, 6]]]),
        ]);
        expect(r).toEqual([{ player: 1, index: 0 }, { player: 1, index: 1 }]);
    });

    test('a deal gives seven each, leads for whoever must, and passes the turn', async ({ page }) => {
        const bad = await page.evaluate(() => {
            const wrong = [];
            for (let i = 0; i < 60; i++) {
                const m = newMatch({ rule: 'draw', level: 1, goals: [50, 50] });
                const all = [...m.hands.flat(), ...m.pile, ...m.road.map(([a, b]) => [Math.min(a, b), Math.max(a, b)])];
                const ok = new Set(all.map(String)).size === 28 && all.length === 28 && m.pile.length === 14
                    && m.road.length === 1 && m.hands[m.turn].length === 7 && m.hands[1 - m.turn].length === 6;
                if (!ok) wrong.push(m);
            }
            return wrong;
        });
        expect(bad).toEqual([]);
    });

    const lay = (page, over, index, end) => page.evaluate(([o, i, e]) => {
        const m = Object.assign(newMatch({ rule: 'draw', level: 1, goals: [50, 50] }),
            { pile: [], turn: 0, points: [0, 0], first: 0, passes: 0 }, o);
        const done = play(m, i, e);
        return { done, road: m.road, first: m.first, turn: m.turn, points: m.points, result: m.result, winner: m.winner, hand: m.hands[0] };
    }, [over, index, end]);

    test('a bone is turned so that the touching numbers match', async ({ page }) => {
        const base = { road: [[2, 5]], hands: [[[2, 6], [3, 5], [0, 0]], [[1, 1]]] };
        expect(await lay(page, base, 0, 'left')).toMatchObject({ done: true, road: [[6, 2], [2, 5]], first: 1, turn: 1 });
        expect(await lay(page, base, 1, 'right')).toMatchObject({ done: true, road: [[2, 5], [5, 3]], first: 0, turn: 1 });
    });

    test('a bone that does not fit is refused and changes nothing', async ({ page }) => {
        const base = { road: [[2, 5]], hands: [[[2, 6]], [[1, 1]]] };
        for (const [i, e] of [[0, 'right'], [4, 'left'], [0, 'middle']]) {
            expect(await lay(page, base, i, e)).toMatchObject({ done: false, road: [[2, 5]], turn: 0, hand: [[2, 6]] });
        }
    });

    test('the last bone wins the hand and scores what the other still holds', async ({ page }) => {
        const r = await lay(page, { road: [[2, 5]], hands: [[[2, 6]], [[1, 1], [3, 4]]] }, 0, 'left');
        expect(r).toMatchObject({ points: [9, 0], winner: null, result: { winner: 0, gained: 9, blocked: false } });
        const won = await lay(page, { road: [[2, 5]], points: [41, 0], hands: [[[2, 6]], [[1, 1], [3, 4]]] }, 0, 'left');
        expect(won).toMatchObject({ points: [50, 0], winner: 0 });
    });

    test('each side has its own goal', async ({ page }) => {
        const r = await page.evaluate(() => {
            const m = Object.assign(newMatch({ rule: 'draw', level: 1, goals: [50, 80] }),
                { pile: [], turn: 1, points: [0, 60], road: [[2, 5]], hands: [[[5, 5]], [[2, 6]]] });
            play(m, 0, 'left');
            return [m.points, m.winner];
        });
        expect(r).toEqual([[0, 70], null]);
    });

    test('you may draw only when stuck, and pass only when there is nothing to draw', async ({ page }) => {
        const r = await page.evaluate(() => {
            const make = (hand, pile, rule = 'draw') => Object.assign(newMatch({ rule, level: 1, goals: [50, 50] }),
                { road: [[2, 5]], turn: 0, hands: [hand, [[1, 1]]], pile });
            const out = [[[[2, 3]], [[0, 0]]], [[[0, 1]], [[0, 0]]], [[[0, 1]], []]]
                .map(([h, p]) => { const m = make(h, p); return [canDraw(m), canPass(m)]; });
            const m = make([[0, 1]], [[0, 0], [3, 3]]);
            const refused = pass(m);
            const got = draw(m);
            const closed = make([[0, 1]], [[0, 0]], 'block');
            return { out, refused, got, hand: m.hands[0], turn: m.turn, lacks: m.lacks[0], closed: [canDraw(closed), canPass(closed)] };
        });
        expect(r).toEqual({
            out: [[false, false], [true, false], [false, true]],
            refused: false, got: [3, 3], hand: [[0, 1], [3, 3]], turn: 0, lacks: [2, 5], closed: [false, true],
        });
    });

    test('two passes stop the road: the lighter hand scores, level hands do not', async ({ page }) => {
        const r = await page.evaluate(() => [[[0, 1]], [[4, 4]], [[3, 3], [0, 0]]].map((mine) => {
            const m = Object.assign(newMatch({ rule: 'draw', level: 1, goals: [50, 50] }),
                { road: [[2, 5]], turn: 0, points: [0, 0], hands: [mine, [[3, 3]]], pile: [] });
            pass(m); pass(m);
            return [m.result, m.points];
        }));
        expect(r).toEqual([
            [{ winner: 0, gained: 6, blocked: true }, [6, 0]],
            [{ winner: 1, gained: 8, blocked: true }, [0, 8]],
            [{ winner: null, gained: 0, blocked: true }, [0, 0]],
        ]);
    });

    test('counting fives: the open ends score when they add up to a multiple of five', async ({ page }) => {
        const r = await page.evaluate(() => [
            [[5, 5]], [[6, 6]], [[4, 6]], [[0, 0]], [[1, 6], [6, 4]], [[5, 5], [5, 0]], [[2, 2], [2, 1], [1, 1]], [[3, 3], [3, 4]],
        ].map(fivesOf));
        // One double alone counts once; at an end it counts both halves.
        expect(r).toEqual([10, 0, 10, 0, 5, 10, 0, 10]);
        const m = await page.evaluate(() => {
            const g = Object.assign(newMatch({ rule: 'fives', level: 1, goals: [50, 50] }),
                { road: [[1, 6]], turn: 0, points: [45, 0], hands: [[[4, 6], [0, 0]], [[1, 1]]], pile: [] });
            play(g, 0, 'right');
            return [g.points, g.winner, g.result];
        });
        // Reaching the goal in the middle of a hand wins there and then.
        expect(m).toEqual([[50, 0], 0, { winner: 0, gained: 5, blocked: false }]);
    });

    test('every hand ends, with all the bones accounted for and the road joined', async ({ page }) => {
        const bad = await page.evaluate(() => {
            const wrong = [];
            for (const rule of ['draw', 'block', 'fives']) for (const level of [1, 2, 3]) for (let n = 0; n < 60; n++) {
                const m = newMatch({ rule, level, goals: [30, 30] });
                let steps = 0;
                while (m.winner === null && steps++ < 2000) {
                    if (m.result) { dealHand(m); continue; }
                    takeTurn(m);
                    const all = [...m.hands.flat(), ...m.pile, ...m.road];
                    const joined = m.road.every(([a], i) => i === 0 || m.road[i - 1][1] === a);
                    if (all.length !== 28 || !joined || !soundMatch(JSON.parse(JSON.stringify(m)))) { wrong.push([rule, level, m]); break; }
                }
                if (m.winner === null) wrong.push([rule, level, 'did not end']);
            }
            return wrong.slice(0, 2);
        });
        expect(bad).toEqual([]);
    });

    test('a better friend wins more', async ({ page }) => {
        const share = await page.evaluate(() => {
            // A fixed run of numbers, so this never fails by bad luck.
            let s = 7;
            const random = () => {
                s = (s + 0x6d2b79f5) | 0;
                let t = Math.imul(s ^ (s >>> 15), s | 1);
                t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
                return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
            };
            const duel = (rule, one, two) => {
                let wins = 0;
                for (let n = 0; n < 1500; n++) {
                    const m = newMatch({ rule, level: 1, goals: [50, 50] }, random);
                    while (m.winner === null) {
                        if (m.result) { dealHand(m, random); continue; }
                        m.level = m.turn === 0 ? one : two;
                        takeTurn(m, random);
                    }
                    wins += m.winner === 0;
                }
                return wins / 1500;
            };
            return Object.fromEntries(['draw', 'block', 'fives'].map((r) => [r, [duel(r, 2, 1), duel(r, 3, 2)]]));
        });
        console.log(JSON.stringify(share));
        for (const [rule, [two, three]] of Object.entries(share)) {
            expect(two, `${rule}: steady beats easy-going`).toBeGreaterThan(0.53);
            expect(three, `${rule}: keen beats steady`).toBeGreaterThan(0.52);
        }
    });

    test('the friend never uses bones it cannot see', async ({ page }) => {
        const r = await page.evaluate(() => {
            const m = Object.assign(newMatch({ rule: 'draw', level: 3, goals: [50, 50] }),
                { road: [[2, 5]], turn: 1, hands: [[[0, 1], [6, 6]], [[2, 3], [5, 6], [2, 5]]], pile: [[4, 4]] });
            const first = chooseMove(m, () => 0);
            m.hands[0] = [[4, 4], [2, 2]];
            m.pile = [[6, 6]];
            return [first, chooseMove(m, () => 0)];
        });
        expect(r[0]).toEqual(r[1]);
    });

    test('there are twelve roads, each with a pair, a passage and fair goals', async ({ page }) => {
        const roads = await page.evaluate(() => ROADS);
        expect(roads).toHaveLength(12);
        expect(new Set(roads.map((r) => r.pair)).size).toBe(12);
        for (const r of roads) {
            expect(r.verse.length).toBeGreaterThan(10);
            expect(r.ref).toMatch(/^(\d )?[A-Z][a-z]+ \d+:\d+/);
            expect(['draw', 'block', 'fives']).toContain(r.rule);
            expect(r.goals[1]).toBeGreaterThanOrEqual(r.goals[0]);
        }
        expect(new Set(roads.map((r) => r.rule)).size).toBe(3);
    });

    test('the whole journey can be finished by a careful player', async ({ page }) => {
        const rate = await page.evaluate(() => {
            let done = 0;
            for (let n = 0; n < 200; n++) {
                let tries = MAX_TRIES;
                let road = 1;
                while (tries > 0 && road <= ROADS.length) {
                    const m = newMatch(ROADS[road - 1]);
                    const level = m.level;
                    while (m.winner === null) {
                        if (m.result) { dealHand(m); continue; }
                        m.level = m.turn === 0 ? 3 : level;
                        takeTurn(m);
                    }
                    if (m.winner === 0) { tries = Math.min(MAX_TRIES, tries + gift(road)); road++; } else tries--;
                }
                done += road > ROADS.length;
            }
            return done / 200;
        });
        console.log('careful player finishes', rate);
        expect(rate).toBeGreaterThan(0.25);
        expect(rate).toBeLessThan(0.9);
    });

    test('a damaged save is turned away', async ({ page }) => {
        const r = await page.evaluate(() => {
            const good = () => JSON.parse(JSON.stringify(newMatch(ROADS[0])));
            const breaks = [
                (m) => { m.hands[0].pop(); }, (m) => { m.pile[0] = m.hands[0][0]; }, (m) => { m.pile[0] = [9, 9]; },
                (m) => { m.turn = 7; }, (m) => { m.points = ['a', 0]; }, (m) => { m.rule = 'x'; }, (m) => { m.road = 5; },
                (m) => { m.goals = [0, 0]; }, (m) => { m.first = 9; }, (m) => { m.lacks = null; }, (m) => { m.result = 3; }, (m) => { m.winner = 0; },
                (m) => { m.level = 9; }, (m) => { m.hands = [null, []]; },
            ];
            return [!!soundMatch(good()), [null, 4, []].map((x) => !!soundMatch(x)),
                breaks.map((f) => { const m = good(); f(m); return !!soundMatch(m); })];
        });
        expect(r[0]).toBe(true);
        expect(r[1]).toEqual([false, false, false]);
        expect(r[2]).toEqual(r[2].map(() => false));
    });

    test('the road never overlaps itself or leaves the table, however long it gets', async ({ page }) => {
        const bad = await page.evaluate(() => {
            const wrong = [];
            for (let n = 0; n < 150; n++) {
                // A long road: keep laying whatever fits, always on one end or on either.
                const m = newMatch({ rule: 'draw', level: 1, goals: [50, 50] });
                const rest = [...m.hands.flat(), ...m.pile];
                for (let i = 0; i < rest.length;) {
                    const fit = fitsOf(rest[i], m.road);
                    const end = n % 3 === 0 && fit.left ? 'left' : fit.right ? 'right' : fit.left ? 'left' : null;
                    if (!end) { i++; continue; }
                    extend(m, rest.splice(i, 1)[0], end);
                    i = 0;
                }
                for (const across of [8, 12, 20, 30]) {
                    const g = roadShape(m.road, m.first, across);
                    const boxes = [...g.bones, g.next.left, g.next.right].map((b) => [b.x - b.w / 2, b.y - b.h / 2, b.x + b.w / 2, b.y + b.h / 2]);
                    boxes.forEach((p, i) => {
                        if (p[0] < -across / 2 - 1e-6 || p[2] > across / 2 + 1e-6 || p[1] < g.top || p[3] > g.bottom) wrong.push(['out', across, i]);
                        boxes.slice(i + 1).forEach((q, j) => {
                            if (p[0] < q[2] - 1e-6 && q[0] < p[2] - 1e-6 && p[1] < q[3] - 1e-6 && q[1] < p[3] - 1e-6) wrong.push(['overlap', across, i, i + 1 + j]);
                        });
                    });
                }
            }
            return wrong.slice(0, 5);
        });
        expect(bad).toEqual([]);
    });

    test('bones already on the road stay put when one is added', async ({ page }) => {
        const r = await page.evaluate(() => {
            const before = roadShape([[2, 5], [5, 5], [5, 4]], 1, 12).bones.map((b) => [b.x, b.y]);
            const after = roadShape([[6, 2], [2, 5], [5, 5], [5, 4]], 2, 12).bones.map((b) => [b.x, b.y]);
            return [before, after.slice(1)];
        });
        expect(r[0]).toEqual(r[1]);
    });
});
