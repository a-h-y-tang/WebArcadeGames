const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

// The rules in rules.js work on a plain position and never touch the page, so
// these tests build positions directly. Rows and columns count from the top left.
test.describe('The rules', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto(GAME_URL);
        await page.evaluate(() => {
            window.classic = () => newPosition({ size: 9, stock: 10 });
            /** A position with the travellers and hedges given; hedges are 'h34' or 'v34'. */
            window.set = (you, them, ...hedges) => {
                const pos = classic();
                if (you) pos.at[YOU] = cellIndex(pos, ...you);
                if (them) pos.at[THEM] = cellIndex(pos, ...them);
                for (const text of hedges) addHedge(pos, parseHedge(text));
                return pos;
            };
            window.walks = (pos, side = YOU) => walksFor(pos, side).map((i) => cellPlace(pos, i).join()).sort();
            window.allowed = (pos, text) => canPlant(pos, parseHedge(text));
        });
    });

    test('travellers start at opposite middles, eight steps from home', async ({ page }) => {
        const res = await page.evaluate(() => {
            const pos = classic();
            return {
                at: pos.at.map((i) => cellPlace(pos, i)), left: pos.left, turn: pos.turn,
                goals: [goalRow(pos, YOU), goalRow(pos, THEM)], steps: [distance(pos, YOU), distance(pos, THEM)],
            };
        });
        expect(res).toEqual({ at: [[8, 4], [0, 4]], left: [10, 10], turn: 0, goals: [0, 8], steps: [8, 8] });
    });

    test.describe('walking', () => {
        test('one square up, down, left or right, and never off the field', async ({ page }) => {
            const res = await page.evaluate(() => [walks(classic()), walks(set([4, 4])), walks(set([8, 0]))]);
            expect(res).toEqual([['7,4', '8,3', '8,5'], ['3,4', '4,3', '4,5', '5,4'], ['7,0', '8,1']]);
        });

        test('a hedge cannot be walked through, from either side', async ({ page }) => {
            const res = await page.evaluate(() => {
                const pos = set([5, 4], null, 'h44');
                const ways = [[4, 4, 5, 4], [5, 5, 4, 5], [4, 6, 5, 6]].map((w) => isBlocked(pos, ...w));
                return { walks: walks(pos), ways };
            });
            expect(res.walks).toEqual(['5,3', '5,5', '6,4']);
            expect(res.ways).toEqual([true, true, false]);
        });

        test('an upright hedge only blocks the way across', async ({ page }) => {
            expect(await page.evaluate(() => {
                const pos = set(null, null, 'v44');
                return [[4, 4, 4, 5], [5, 5, 5, 4], [4, 4, 5, 4]].map((w) => isBlocked(pos, ...w));
            })).toEqual([true, true, false]);
        });

        test('face to face, you pass straight over to the square beyond', async ({ page }) => {
            expect(await page.evaluate(() => walks(set([5, 4], [4, 4])))).toEqual(['3,4', '5,3', '5,5', '6,4']);
        });

        test('with a hedge behind the other traveller you step round', async ({ page }) => {
            const res = await page.evaluate(() => [
                walks(set([5, 4], [4, 4], 'h34')),
                walks(set([5, 4], [4, 4], 'h34', 'v43')), // the hedge also shuts off one side
            ]);
            expect(res[0]).toEqual(['4,3', '4,5', '5,3', '5,5', '6,4']);
            expect(res[1]).toEqual(['4,5', '5,5', '6,4']);
        });

        test('the edge of the field behind them works the same way', async ({ page }) => {
            expect(await page.evaluate(() => walks(set([1, 4], [0, 4])))).toEqual(['0,3', '0,5', '1,3', '1,5', '2,4']);
        });

        test('a hedge between the two stops the pass altogether', async ({ page }) => {
            expect(await page.evaluate(() => walks(set([5, 4], [4, 4], 'h44')))).toEqual(['5,3', '5,5', '6,4']);
        });
    });

    test.describe('hedges', () => {
        test('two cannot overlap or cross, but may touch', async ({ page }) => {
            const res = await page.evaluate(() => {
                const flat = set(null, null, 'h44');
                const upright = set(null, null, 'v44');
                return {
                    no: [allowed(flat, 'h44'), allowed(flat, 'v44'), allowed(flat, 'h43'), allowed(flat, 'h45'),
                        allowed(upright, 'v34'), allowed(upright, 'v54'), allowed(upright, 'h44')],
                    yes: [allowed(flat, 'h46'), allowed(flat, 'h42'), allowed(flat, 'h54'), allowed(flat, 'v45'),
                        allowed(upright, 'v64'), allowed(upright, 'v45')],
                };
            });
            expect(res.no).toEqual(Array(7).fill(false));
            expect(res.yes).toEqual(Array(6).fill(true));
        });

        test('none can stick out of the field', async ({ page }) => {
            expect(await page.evaluate(() => {
                const pos = classic();
                return [[-1, 0, 'h'], [8, 0, 'h'], [0, 8, 'v'], [0, -1, 'v'], [1, 1, 'x']]
                    .map(([r, c, o]) => canPlant(pos, { r, c, o }));
            })).toEqual(Array(5).fill(false));
        });

        test('none can be planted once your stock is gone', async ({ page }) => {
            expect(await page.evaluate(() => {
                const pos = classic();
                pos.left[YOU] = 0;
                const mine = allowed(pos, 'h44');
                pos.turn = THEM;
                return [mine, allowed(pos, 'h44')];
            })).toEqual([false, true]);
        });

        test('neither traveller may be shut in', async ({ page }) => {
            const res = await page.evaluate(() => [
                allowed(set([8, 0], null, 'h70'), 'v71'),               // you, in a corner
                allowed(set(null, [0, 0], 'h00'), 'v01'),               // them
                allowed(set([8, 0]), 'v71'),                            // the same hedge with a way out
                allowed(set(null, null, 'h40', 'h42', 'h44', 'v57', 'h67'), 'h46'), // a line right across
            ]);
            expect(res).toEqual([false, false, true, false]);
        });

        test('asking whether a hedge fits changes nothing', async ({ page }) => {
            expect(await page.evaluate(() => {
                const pos = set([8, 0], null, 'h70');
                const before = JSON.stringify(pos);
                allowed(pos, 'v71'); allowed(pos, 'h33');
                return JSON.stringify(pos) === before;
            })).toBe(true);
        });

        test('taking one away opens exactly what it closed', async ({ page }) => {
            expect(await page.evaluate(() => {
                const pos = set(null, null, 'h34', 'v45');
                const before = JSON.stringify(pos);
                addHedge(pos, parseHedge('h47'));
                removeLastHedge(pos);
                return JSON.stringify(pos) === before;
            })).toBe(true);
        });

        test('one in the way makes the walk longer', async ({ page }) => {
            expect(await page.evaluate(() => distance(set(null, null, 'h73', 'h75'), YOU))).toBeGreaterThan(8);
        });
    });

    test.describe('the computer', () => {
        const LAST = { nodes: 3000, slip: 0 };

        test('takes a winning step at every strength', async ({ page }) => {
            const res = await page.evaluate(() => [...FIELDS.map((f) => f.skill), HINT_SKILL].map((skill) => {
                const pos = set([1, 0], [7, 6]);
                pos.turn = THEM;
                return cellPlace(pos, bestMove(pos, skill, Math.random).walk)[0];
            }));
            expect(res).toEqual(Array(13).fill(8));
        });

        test('plants a hedge when you are one step from home and it is not', async ({ page }) => {
            const res = await page.evaluate((skill) => {
                const pos = set([1, 4], [3, 4]);
                pos.turn = THEM;
                playMove(pos, bestMove(pos, skill, Math.random));
                return { hedges: pos.hedges.length, steps: distance(pos, YOU) };
            }, LAST);
            expect(res.hedges).toBe(1);
            expect(res.steps).toBeGreaterThan(1);
        });

        test('only walks when it has slipped or has no hedges', async ({ page }) => {
            const res = await page.evaluate((skill) => {
                const pos = set([1, 4], [3, 4]);
                pos.turn = THEM;
                const slipped = bestMove(pos, { nodes: 0, slip: 1 }, Math.random);
                pos.left[THEM] = 0;
                return [slipped, bestMove(pos, skill, Math.random)].map((m) => cellPlace(pos, m.walk));
            }, LAST);
            expect(res).toEqual([[4, 4], [4, 4]]);
        });

        test('leaves the position as it found it, and every move it makes is allowed', async ({ page }) => {
            const res = await page.evaluate(() => {
                const wrong = [];
                FIELDS.forEach((field, f) => {
                    const pos = newPosition(field);
                    for (let i = 0; i < 40 && winnerOf(pos) < 0; i++) {
                        const before = JSON.stringify(pos);
                        const move = bestMove(pos, { nodes: 300, slip: 0.2 }, Math.random);
                        if (JSON.stringify(pos) !== before) wrong.push(`field ${f + 1}: changed`);
                        const ok = move.walk === undefined ? canPlant(pos, move) : walksFor(pos, pos.turn).includes(move.walk);
                        if (!ok) wrong.push(`field ${f + 1}: ${JSON.stringify(move)}`);
                        playMove(pos, move);
                        if (distance(pos, YOU) < 0 || distance(pos, THEM) < 0) wrong.push(`field ${f + 1}: shut in`);
                    }
                });
                return wrong;
            });
            expect(res).toEqual([]);
        });

        test('a stronger setting beats a weaker one', async ({ page }) => {
            const wins = await page.evaluate(() => {
                // A small fixed generator, so the result is the same every run.
                let seed = 7;
                const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
                let won = 0;
                for (let g = 0; g < 10; g++) {
                    const pos = newPosition(FIELDS[5]);
                    const strong = g % 2;
                    for (let i = 0; i < 160 && winnerOf(pos) < 0; i++) {
                        const skill = pos.turn === strong ? { nodes: 800, slip: 0 } : { nodes: 0, slip: 0.5 };
                        playMove(pos, bestMove(pos, skill, rnd));
                    }
                    if (winnerOf(pos) === strong) won++;
                }
                return won;
            });
            expect(wins).toBeGreaterThanOrEqual(8);
        });

        test('answers fast enough not to freeze the page', async ({ page }) => {
            const slowest = await page.evaluate(() => {
                const { skill } = FIELDS[11];
                let worst = 0;
                const pos = newPosition(FIELDS[11]);
                for (let i = 0; i < 30 && winnerOf(pos) < 0; i++) {
                    const t = performance.now();
                    const move = bestMove(pos, skill, Math.random);
                    worst = Math.max(worst, performance.now() - t);
                    playMove(pos, move);
                }
                return worst;
            });
            expect(slowest).toBeLessThan(500);
        });
    });
});
