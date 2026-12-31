// The rules of Dan's Rearguard, driven through step() with the clock stopped.
const { test, expect } = require('@playwright/test');
const { open, begin, field } = require('./helpers');

test.describe.configure({ mode: 'parallel' });
test.beforeEach(async ({ page }) => { await open(page); });
test.afterEach(async ({ page }) => { expect(page.errors).toEqual([]); });

test.describe('the twelve places', () => {
    test('each has a name of its own, a verse and its reference', async ({ page }) => {
        const places = await page.evaluate(() => PLACES);
        expect(places).toHaveLength(12);
        expect(new Set(places.map((p) => p.name)).size).toBe(12);
        for (const p of places) {
            expect(p.verse.length).toBeGreaterThan(10);
            expect(p.ref).toMatch(/^[1-2]?\s?[A-Z][a-z]+ \d+:\d+$/);
        }
    });

    test('the first has scorpions only, and every beast is met by the fourth', async ({ page }) => {
        const kinds = await page.evaluate(() => PLACES.map((p) => Object.keys(p.beasts)));
        expect(kinds[0]).toEqual(['scorpion']);
        expect(new Set(kinds.slice(0, 4).flat()).size).toBe(4);
    });

    test('each opens with its own beasts and stragglers, inside the edges and clear of the watchman', async ({ page }) => {
        const bad = await page.evaluate(() => {
            const out = [];
            PLACES.forEach((p, i) => {
                for (let seed = 0; seed < 20; seed++) {
                    seedRandom(seed);
                    startGame(i);
                    const want = Object.values(p.beasts).reduce((a, b) => a + b);
                    if (beasts.length !== want || stragglers.length !== p.stragglers) out.push([i, 'numbers']);
                    for (const o of [...beasts, ...stragglers]) {
                        if (o.x < EDGE + o.r || o.x > WIDTH - EDGE - o.r || o.y < EDGE + o.r || o.y > HEIGHT - EDGE - o.r) out.push([i, 'outside']);
                        if (Math.hypot(o.x - watchman.x, o.y - watchman.y) < CLEARANCE) out.push([i, 'too near']);
                    }
                }
            });
            return out;
        });
        expect(bad).toEqual([]);
    });

    test('beasts are quicker from place to place', async ({ page }) => {
        const speeds = await page.evaluate(() => [0, 5, 11].map((i) => { startGame(i); return spawnBeast('scorpion', 99, 99).speed; }));
        expect(speeds[1]).toBeGreaterThan(speeds[0]);
        expect(speeds[2]).toBeGreaterThan(speeds[1]);
    });

    test('driving off every beast leads to the next place after a moment', async ({ page }) => {
        await field(page);
        expect(await page.evaluate(() => {
            beasts.length = 0;
            step(REST - 0.2);
            const before = place;
            step(0.4);
            return [before, place, beasts.length > 0, watchman.safe > 0];
        })).toEqual([0, 1, true, true]);
    });

    test('the next place starts with no stones, no venom and a new chain, but the same lives', async ({ page }) => {
        await field(page);
        expect(await page.evaluate(() => {
            loseLife();
            chain = 3;
            beasts.length = 0;
            step(REST - 0.05);
            setSling(1, 0);
            spawnVenom(60, 60, 0, 0);
            step(0.1);
            return [place, chain, venom.length, stones.length <= 1, lives];
        })).toEqual([1, 0, 0, true, 2]);
    });

    test('the last place cleared wins the game, with points for each life kept', async ({ page }) => {
        await field(page, 11);
        expect(await page.evaluate(() => {
            score = 1000;
            beasts.length = 0;
            step(REST + 0.1);
            return [state, score - 1000, LIFE_POINTS * LIVES];
        })).toEqual(['won', 1500, 1500]);
    });
});

test.describe('walking', () => {
    for (const [dx, dy, name] of [[1, 0, 'right'], [-1, 0, 'left'], [0, -1, 'up'], [0, 1, 'down']]) {
        test(`he walks ${name} at his own pace, and stops when let go`, async ({ page }) => {
            await field(page);
            const got = await page.evaluate(([x, y]) => {
                const from = { x: watchman.x, y: watchman.y };
                setMove(x, y);
                step(0.5);
                setMove(0, 0);
                step(0.5);
                return [watchman.x - from.x, watchman.y - from.y, WALK_SPEED / 2];
            }, [dx, dy]);
            expect(got[0]).toBeCloseTo(dx * got[2], 3);
            expect(got[1]).toBeCloseTo(dy * got[2], 3);
        });
    }

    test('he is no faster on a slant', async ({ page }) => {
        await field(page);
        const got = await page.evaluate(() => {
            const from = { x: watchman.x, y: watchman.y };
            setMove(1, 1);
            step(0.5);
            return [Math.hypot(watchman.x - from.x, watchman.y - from.y), WALK_SPEED / 2];
        });
        expect(got[0]).toBeCloseTo(got[1], 3);
    });

    test('the edges stop him', async ({ page }) => {
        await field(page);
        expect(await page.evaluate(() => {
            watchman.safe = 99;
            setMove(1, 1);
            step(5);
            return [watchman.x, watchman.y].join() === [WIDTH - EDGE - WATCHMAN_R, HEIGHT - EDGE - WATCHMAN_R].join();
        })).toBe(true);
    });
});

test.describe('the sling', () => {
    test('a stone flies the way he slings, whichever way he walks', async ({ page }) => {
        await field(page);
        const got = await page.evaluate(() => {
            setMove(1, 0);
            setSling(0, -1);
            step(0.05);
            return [stones.length, stones[0].vx, stones[0].vy, watchman.x > WIDTH / 2, STONE_SPEED];
        });
        expect(got.slice(0, 4)).toEqual([1, 0, -got[4], true]);
    });

    test('held, it slings again and again at a steady rate', async ({ page }) => {
        await field(page);
        const thrown = await page.evaluate(() => {
            let n = 0;
            const before = new Set();
            setSling(1, 0);
            for (let i = 0; i < 60; i++) {
                step(1 / 60);
                for (const s of stones) if (!before.has(s)) { before.add(s); n++; }
            }
            return [n, 1 / SLING_WAIT];
        });
        expect(Math.abs(thrown[0] - thrown[1])).toBeLessThanOrEqual(1.2);
    });

    test('stones end at the edge', async ({ page }) => {
        await field(page);
        expect(await page.evaluate(() => {
            setSling(1, 0);
            step(0.01);
            setSling(0, 0);
            const n = stones.length;
            step(2);
            return [n, stones.length];
        })).toEqual([1, 0]);
    });

    test('wind bends a stone, and only where the place is windy', async ({ page }) => {
        const drift = async (n) => {
            await field(page, n);
            return page.evaluate(() => {
                const s = throwStone(300, 400, 0, -1);
                step(0.4);
                return Math.round(s.x - 300);
            });
        };
        const windy = await page.evaluate(() => PLACES.findIndex((p) => p.wind > 0));
        expect(windy).toBeGreaterThan(0);
        expect(await drift(0)).toBe(0);
        expect(await drift(windy)).toBeGreaterThan(5);
    });
});

test.describe('beasts', () => {
    test('a scorpion comes straight for him', async ({ page }) => {
        await field(page);
        const [before, after] = await page.evaluate(() => {
            const b = spawnBeast('scorpion', 500, 400);
            const far = () => Math.hypot(b.x - watchman.x, b.y - watchman.y);
            const d = far();
            step(1);
            return [d, far()];
        });
        expect(before - after).toBeGreaterThan(40);
    });

    test('a wolf is faster, and heads for where he is going', async ({ page }) => {
        await field(page);
        const got = await page.evaluate(() => {
            const b = spawnBeast('wolf', watchman.x, 60);
            setMove(1, 0);
            step(0.02);
            const x = b.x;
            step(0.1);
            return [KINDS.wolf.speed > KINDS.scorpion.speed, b.x > x + 1];
        });
        expect(got).toEqual([true, true]);
    });

    test('an ostrich runs straight on and turns back at the edge', async ({ page }) => {
        await field(page);
        expect(await page.evaluate(() => {
            const b = spawnBeast('ostrich', WIDTH - 60, 100);
            Object.assign(b, { vx: 200, vy: 0 });
            step(0.6);
            return [b.vx, Math.round(b.y), b.x < WIDTH - EDGE - b.r];
        })).toEqual([-200, 100, true]);
    });

    test('an adder spits at him', async ({ page }) => {
        await field(page);
        const v = await page.evaluate(() => {
            const b = spawnBeast('adder', watchman.x, 60);
            b.speed = 0;
            b.spitIn = 0.1;
            step(0.15);
            return venom.map(({ vx, vy }) => [Math.round(vx), vy > 0]);
        });
        expect(v).toEqual([[0, true]]);
    });

    test('one stone drives off a scorpion, and it runs away', async ({ page }) => {
        await field(page);
        expect(await page.evaluate(() => {
            spawnBeast('scorpion', watchman.x + 80, watchman.y);
            setSling(1, 0);
            step(0.3);
            return [beasts.length, score, fleeing.length, fleeing[0].vx > 0];
        })).toEqual([1, 100, 1, true]);
    });

    test('an adder takes two', async ({ page }) => {
        await field(page);
        expect(await page.evaluate(() => {
            const b = spawnBeast('adder', 200, 200);
            hitBeast(b);
            const first = [beasts.includes(b), score];
            hitBeast(b);
            return [...first, beasts.includes(b), score];
        })).toEqual([true, 0, false, 150]);
    });

    test('a beast runs off without harming anyone, and is soon gone', async ({ page }) => {
        await field(page);
        expect(await page.evaluate(() => {
            hitBeast(spawnBeast('wolf', watchman.x, watchman.y));
            step(0.05);
            const now = lives;
            step(2);
            return [now, fleeing.length];
        })).toEqual([3, 0]);
    });

    test('they all stay inside the edges', async ({ page }) => {
        await begin(page, 11);
        expect(await page.evaluate(() => {
            for (let i = 0; i < 80; i++) {
                watchman.safe = 9;
                step(0.1);
                if (![...beasts, ...stragglers].every((b) => b.x >= EDGE + b.r - 0.01 && b.x <= WIDTH - EDGE - b.r + 0.01
                    && b.y >= EDGE + b.r - 0.01 && b.y <= HEIGHT - EDGE - b.r + 0.01)) return false;
            }
            return true;
        })).toBe(true);
    });
});

test.describe('lives', () => {
    test('a beast costs one, and he gets up in the middle, safe for a moment', async ({ page }) => {
        await field(page);
        expect(await page.evaluate(() => {
            Object.assign(watchman, { x: 200, y: 200 });
            spawnBeast('scorpion', 202, 200);
            spawnVenom(500, 400, 0, 0);
            step(0.01);
            spawnBeast('scorpion', watchman.x, watchman.y);
            step(0.1);
            return [lives, watchman.x, watchman.y, venom.length, watchman.safe > 1];
        })).toEqual([2, 320, 240, 0, true]);
    });

    test('venom costs one, unless he is safe', async ({ page }) => {
        await field(page);
        expect(await page.evaluate(() => {
            watchman.safe = 0.5;
            spawnVenom(watchman.x, watchman.y, 0, 0);
            step(0.1);
            const safe = lives;
            step(0.6);
            return [safe, lives];
        })).toEqual([3, 2]);
    });

    test('losing one does not start the place again', async ({ page }) => {
        await begin(page, 3);
        expect(await page.evaluate(() => {
            hitBeast(beasts.find((b) => b.kind === 'scorpion'));
            const left = beasts.length;
            loseLife();
            return beasts.length === left && score === 100 && place === 3;
        })).toBe(true);
    });

    test('with none left the game is over and the world stands still', async ({ page }) => {
        await field(page);
        expect(await page.evaluate(() => {
            for (let i = 0; i < LIVES; i++) loseLife();
            const b = spawnBeast('wolf', 100, 100);
            step(1);
            return [state, lives, b.x];
        })).toEqual(['over', 0, 100]);
    });
});

test.describe('stragglers', () => {
    test('each brought in is worth 100 more than the last, up to 1000', async ({ page }) => {
        await field(page);
        const gains = await page.evaluate(() => Array.from({ length: 12 }, () => {
            const before = score;
            spawnStraggler(watchman.x + 5, watchman.y);
            step(1 / 60);
            return score - before;
        }));
        expect(gains).toEqual([100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1000, 1000]);
    });

    test('they wander, and beasts leave them alone', async ({ page }) => {
        await field(page);
        expect(await page.evaluate(() => {
            const s = spawnStraggler(500, 120);
            spawnBeast('ostrich', 500, 120);
            step(1);
            return [stragglers.includes(s), Math.hypot(s.x - 500, s.y - 120) > 5];
        })).toEqual([true, true]);
    });
});

test('the game is the same whatever the frame rate', async ({ page }) => {
    await field(page);
    const run = (dt) => page.evaluate((d) => {
        startGame(0);
        beasts.length = 0;
        stragglers.length = 0;
        spawnBeast('scorpion', 60, 60).sway = 0;
        setMove(1, 0);
        for (let t = 0; t < 1 - 1e-9; t += d) step(d);
        return [watchman.x, beasts[0].x, beasts[0].y].map(Math.round);
    }, dt);
    expect(await run(1 / 20)).toEqual(await run(1 / 60));
});

// A simple player: slings at the nearest beast, backs away from what is close.
// It shows that every place can be cleared, not how hard it is for a person.
test('a careful player can clear every place', async ({ page }) => {
    test.setTimeout(60_000);
    const stuck = await page.evaluate(() => {
        const play = (number, seed) => {
            seedRandom(seed);
            startGame(number);
            for (let t = 0; t < 180 && state === 'running' && place === number; t += 1 / 30) {
                let [mx, my] = [(WIDTH / 2 - watchman.x) / 400, (HEIGHT / 2 - watchman.y) / 300];
                let near = null;
                let least = Infinity;
                for (const o of [...beasts, ...venom]) {
                    const [dx, dy] = [watchman.x - o.x, watchman.y - o.y];
                    const d = Math.hypot(dx, dy) || 1;
                    if (d < 130) { mx += (dx / d) * (60 / d); my += (dy / d) * (60 / d); }
                    if (o.kind && d < least) { least = d; near = o; }
                }
                setMove(Math.hypot(mx, my) > 0.1 ? mx : 0, Math.hypot(mx, my) > 0.1 ? my : 0);
                if (near) {
                    const angle = Math.round(Math.atan2(near.y - watchman.y, near.x - watchman.x) / (Math.PI / 4)) * (Math.PI / 4);
                    setSling(Math.cos(angle), Math.sin(angle)); // eight ways, as with the keys
                } else setSling(0, 0);
                step(1 / 30);
            }
            return state === 'won' || place > number;
        };
        return PLACES.map((_, i) => [1, 2, 3, 4, 5, 6].filter((seed) => play(i, seed)).length);
    });
    console.log('cleared, of 6 tries:', stuck.join(' '));
    expect(Math.min(...stuck)).toBeGreaterThan(0);
});
