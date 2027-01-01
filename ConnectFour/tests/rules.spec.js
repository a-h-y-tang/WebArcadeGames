// The rules and the computer player, with no menus or drawing involved.
const { test, expect } = require('@playwright/test');
const { open } = require('./helpers');

test.describe('Four Anchors: rules', () => {
    test.beforeEach(async ({ page }) => { await open(page); });

    test('the board is seven places wide and six deep, and Red starts', async ({ page }) => {
        const pos = await page.evaluate(() => makePosition());
        expect(pos.cells).toHaveLength(42);
        expect(pos.cells.every((v) => v === 0)).toBe(true);
        expect(pos.turn).toBe(1);
    });

    test('an anchor sinks to the lowest free place, and the turn passes', async ({ page }) => {
        const seen = await page.evaluate(() => {
            const pos = makePosition();
            const landed = [playMove(pos, 3), playMove(pos, 3), playMove(pos, 0)];
            return { landed, turn: pos.turn, sides: landed.map((i) => pos.cells[i]) };
        });
        expect(seen).toEqual({ landed: [38, 31, 35], turn: 2, sides: [1, 2, 1] });
    });

    test('a full column takes no more', async ({ page }) => {
        const seen = await page.evaluate(() => {
            const pos = makePosition();
            for (let i = 0; i < 6; i++) playMove(pos, 2);
            return { place: landingCell(pos, 2), open: openColumns(pos) };
        });
        expect(seen.place).toBe(-1);
        expect([...seen.open].sort()).toEqual([0, 1, 3, 4, 5, 6]);
    });

    test('an anchor comes to rest on a rock', async ({ page }) => {
        const at = await page.evaluate(() => landingCell(makePosition({ rows: ['0003000'] }), 3));
        expect(at).toBe(31);
    });

    const WINS = {
        'side by side': ['0111100'],
        'one above another': ['1000000', '1000000', '1000000', '1000000'],
        'rising to the right': ['0001000', '0012000', '0122000', '1222000'],
        'rising to the left': ['1000000', '2100000', '2210000', '2221000'],
        'in the top right corner': ['0000001', '0000012', '0000122', '0001221', '0001122', '0001211'],
    };
    for (const [how, rows] of Object.entries(WINS)) {
        test(`four ${how} win`, async ({ page }) => {
            const seen = await page.evaluate((r) => {
                const pos = makePosition({ rows: r });
                return { outcome: outcome(pos), line: winningCells(pos).map((i) => pos.cells[i]) };
            }, rows);
            expect(seen.outcome).toBe(1);
            expect(seen.line).toEqual([1, 1, 1, 1]);
        });
    }

    test('three, a broken four, four rocks, or a line round the edge do not win', async ({ page }) => {
        const outcomes = await page.evaluate(() => [
            ['1110000'], ['1101100'], ['3333000'], ['1000000', '2000111'],
        ].map((rows) => outcome(makePosition({ rows }))));
        expect(outcomes).toEqual([0, 0, 0, 0]);
    });

    test('five in a row lights every anchor in the line', async ({ page }) => {
        expect(await page.evaluate(() => winningCells(makePosition({ rows: ['1111100'] })).length)).toBe(5);
    });

    test('a full board with no line is a draw', async ({ page }) => {
        const result = await page.evaluate(() => outcome(makePosition({
            rows: ['1121121', '2112111', '1211212', '2112212', '2221221', '1121122'],
        })) === DRAW);
        expect(result).toBe(true);
    });

    test.describe('the computer', () => {
        const move = (page, setup, skill = { nodes: 2000, slip: 0 }) => page.evaluate(
            ([s, k]) => bestMove(makePosition(s), k, Math.random), [setup, skill]);

        test('opens in the middle', async ({ page }) => {
            expect(await move(page, { turn: 2 })).toBe(3);
        });

        test('takes a win before blocking one, however weak it is', async ({ page }) => {
            const rows = ['1000002', '1000002', '1000002'];
            for (const slip of [0, 1]) expect(await move(page, { rows, turn: 2 }, { nodes: 1, slip })).toBe(6);
        });

        test('blocks a win', async ({ page }) => {
            expect(await move(page, { rows: ['1000000', '1000200', '1000200'], turn: 2 })).toBe(0);
        });

        test('stops a row of two with both ends open', async ({ page }) => {
            expect([1, 4]).toContain(await move(page, { rows: ['0020000', '0011000'], turn: 2 }));
        });

        test('does not give away the place above its own anchor', async ({ page }) => {
            // Red would win at the third level of column 4, so Yellow must not fill the second.
            const rows = ['1110000', '2210000', '1212000'];
            expect(await move(page, { rows, turn: 2 })).not.toBe(3);
        });

        test('leaves the position it is given alone', async ({ page }) => {
            const same = await page.evaluate(() => {
                const pos = makePosition({ rows: ['0012000'] });
                const before = JSON.stringify(pos);
                bestMove(pos, { nodes: 3000, slip: 0 }, Math.random);
                return JSON.stringify(pos) === before;
            });
            expect(same).toBe(true);
        });

        test('always finds a legal move, to the end of any game', async ({ page }) => {
            const bad = await page.evaluate(() => {
                for (let g = 0; g < 40; g++) {
                    const pos = makePosition(PLACES[g % PLACES.length]);
                    while (!outcome(pos)) {
                        const col = bestMove(pos, { nodes: 60, slip: 0.5 }, Math.random);
                        if (landingCell(pos, col) < 0) return true;
                        playMove(pos, col);
                    }
                }
                return false;
            });
            expect(bad).toBe(false);
        });

        test('looks further ahead at the last place than at the first', async ({ page }) => {
            test.setTimeout(30_000);
            const wins = await page.evaluate(() => {
                const strong = PLACES[11].skill, weak = PLACES[0].skill;
                let n = 0;
                for (let g = 0; g < 10; g++) {
                    const pos = makePosition({ turn: g % 2 ? RED : YELLOW });
                    while (!outcome(pos)) playMove(pos, bestMove(pos, pos.turn === YELLOW ? strong : weak, Math.random));
                    if (outcome(pos) === YELLOW) n++;
                }
                return n;
            });
            expect(wins).toBeGreaterThanOrEqual(9);
        });
    });

    test('there are twelve places, each with a name, verse and tip, and none begins decided', async ({ page }) => {
        const places = await page.evaluate(() => PLACES.map((p) => ({ ...p, start: outcome(makePosition(p)) })));
        expect(places).toHaveLength(12);
        expect(new Set(places.map((p) => p.name)).size).toBe(12);
        for (const p of places) {
            expect(p.ref).toMatch(/^Acts 27:\d+$/);
            expect(p.verse && p.tip).toBeTruthy();
            expect(p.start).toBe(0);
        }
    });

    test('no two places are alike in start and strength, and Yellow only gets stronger', async ({ page }) => {
        const skills = await page.evaluate(() => PLACES.map((p) => p.skill));
        for (let i = 1; i < skills.length; i++) {
            expect(skills[i].nodes).toBeGreaterThanOrEqual(skills[i - 1].nodes);
            expect(skills[i].slip).toBeLessThan(skills[i - 1].slip);
        }
    });
});
