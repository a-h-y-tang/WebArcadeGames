// The rules of Doubting Castle, driven through the engine with the clock stopped.
const { test, expect } = require('@playwright/test');
const { open, begin, arena } = require('./helpers');

test.describe.configure({ mode: 'parallel' });
test.beforeEach(async ({ page }) => { await open(page); });
test.afterEach(async ({ page }) => { expect(page.errors).toEqual([]); });

test.describe('chambers', () => {
    test('there are twelve, each with its own name and verse', async ({ page }) => {
        const got = await page.evaluate(() => CHAMBERS.map((c) => [c.name, c.verse, c.ref]));
        expect(got).toHaveLength(12);
        for (const column of [0, 1, 2]) expect(new Set(got.map((c) => c[column])).size).toBe(12);
        for (const [, , ref] of got) expect(ref).toMatch(/^(\d )?[A-Z][a-z]+ \d+:\d+$/);
    });

    test('they get harder: more doubts, faster ones, and new kinds one at a time', async ({ page }) => {
        const got = await page.evaluate(() => {
            const seen = new Set();
            return CHAMBERS.map((c, i) => {
                const before = seen.size;
                Object.keys(c.doubts).forEach((k) => seen.add(k));
                return { count: Object.values(c.doubts).reduce((a, b) => a + b), speed: speedFor(i), fresh: seen.size - before };
            });
        });
        expect(got.map((c) => c.count)).toEqual([3, 4, 5, 6, 7, 8, 8, 8, 8, 8, 8, 8]);
        for (let i = 1; i < got.length; i++) expect(got[i].speed).toBeGreaterThan(got[i - 1].speed);
        expect(got.reduce((sum, c) => sum + c.fresh, 0)).toBe(4);
        for (const c of got) expect(c.fresh).toBeLessThanOrEqual(1);
    });

    test('every doorway can be reached from every other, and nobody starts in a wall', async ({ page }) => {
        const bad = await page.evaluate(() => {
            const out = [];
            CHAMBERS.forEach((c, i) => {
                startGame(i);
                for (const side of [null, 'left', 'right', 'top', 'bottom']) {
                    enterRoom(i, side);
                    const seen = reachableFrom(walls, Math.floor(player.x / CELL), Math.floor(player.y / CELL));
                    if (!exitCells().every(([x, y]) => seen.has(`${x},${y}`))) out.push([i, side, 'cut off']);
                    if (boxHitsWall(player.x, player.y, PLAYER_HALF)) out.push([i, side, 'in a wall']);
                    if (doubts.length !== Object.values(c.doubts).reduce((a, b) => a + b)) out.push([i, side, 'doubts missing']);
                    for (const d of doubts) {
                        if (boxHitsWall(d.x, d.y, DOUBT_HALF)) out.push([i, side, 'doubt in a wall']);
                        if (Math.max(Math.abs(d.x - player.x), Math.abs(d.y - player.y)) < CELL * 4) out.push([i, side, 'doubt too near']);
                    }
                }
            });
            return out;
        });
        expect(bad).toEqual([]);
    });

    test('a chamber is the same each time, and no two are alike', async ({ page }) => {
        const got = await page.evaluate(() => {
            const look = (i) => { startGame(i); return JSON.stringify([walls, doubts]); };
            return [CHAMBERS.map((_, i) => look(i)), CHAMBERS.map((_, i) => look(i))];
        });
        expect(got[0]).toEqual(got[1]);
        expect(new Set(got[0]).size).toBe(12);
    });
});

test.describe('walking', () => {
    for (const [dx, dy, name] of [[1, 0, 'right'], [-1, 0, 'left'], [0, -1, 'up'], [0, 1, 'down']]) {
        test(`he walks ${name} at his own pace`, async ({ page }) => {
            await arena(page);
            const got = await page.evaluate(([x, y]) => {
                const from = { ...player };
                setDir(x, y);
                step(0.5);
                return [player.x - from.x, player.y - from.y, PLAYER_SPEED / 2];
            }, [dx, dy]);
            expect(got[0]).toBeCloseTo(dx * got[2], 3);
            expect(got[1]).toBeCloseTo(dy * got[2], 3);
        });
    }

    test('he is no faster on a slant', async ({ page }) => {
        await arena(page);
        const got = await page.evaluate(() => {
            const from = { ...player };
            setDir(1, 1);
            step(0.5);
            return [Math.hypot(player.x - from.x, player.y - from.y), PLAYER_SPEED / 2];
        });
        expect(got[0]).toBeCloseTo(got[1], 3);
    });

    test('walls stop him, and he slides along them', async ({ page }) => {
        await arena(page);
        const got = await page.evaluate(() => {
            for (let r = 1; r < ROWS - 1; r++) walls[r][12] = true;
            const y = player.y;
            setDir(1, 1);
            step(0.8);
            return [player.x + PLAYER_HALF, 12 * CELL, player.y - y];
        });
        expect(got[0]).toBeLessThanOrEqual(got[1]);
        expect(got[0]).toBeGreaterThan(got[1] - 1);
        expect(got[2]).toBeGreaterThan(50);
    });
});

test.describe('promises', () => {
    test('one flies the way he faces, and only one at a time', async ({ page }) => {
        await arena(page);
        const got = await page.evaluate(() => {
            setDir(0, -1);
            setDir(0, 0);
            const first = speak();
            const second = speak();
            const y = first.y;
            step(0.1);
            return [second, shots.length, shots[0].y < y, shots[0].vx];
        });
        expect(got).toEqual([null, 1, true, 0]);
    });

    test('held down, the next goes as soon as the last is spent', async ({ page }) => {
        await arena(page);
        const spoken = await page.evaluate(() => {
            speaking = true;
            let last = null;
            let n = 0;
            for (let i = 0; i < 180; i++) {
                step(1 / 60);
                if (shots[0] && shots[0] !== last) { n++; last = shots[0]; }
            }
            return n;
        });
        expect(spoken).toBeGreaterThanOrEqual(3);
    });

    test('a wall stops one', async ({ page }) => {
        await arena(page);
        expect(await page.evaluate(() => {
            walls[7][12] = true;
            player.y = 7.5 * CELL;
            setDir(1, 0);
            setDir(0, 0);
            speak();
            spawnDoubt('murmur', 14.5 * CELL, 7.5 * CELL).fireIn = 99;
            step(0.5);
            return [shots.length, doubts.length];
        })).toEqual([0, 1]);
    });

    for (const [kind, points, hits] of [['fear', 50, 1], ['worry', 70, 1], ['murmur', 80, 1], ['old', 100, 2]]) {
        test(`a ${kind} takes ${hits} and gives ${points}`, async ({ page }) => {
            await arena(page);
            const trail = await page.evaluate(([k, n]) => {
                spawnDoubt(k, CELL * 3, CELL * 3).fireIn = 99;
                const out = [];
                for (let i = 0; i < n; i++) {
                    shots.push({ x: doubts[0].x, y: doubts[0].y, vx: 0, vy: 0, owner: 'promise' });
                    step(1 / 240);
                    out.push([doubts.length, score]);
                }
                return out;
            }, [kind, hits]);
            expect(trail.at(-1)).toEqual([0, points]);
            if (hits > 1) expect(trail[0]).toEqual([1, 0]);
        });
    }
});

test.describe('doubts', () => {
    test('they come at him, all but the murmur', async ({ page }) => {
        await arena(page);
        const got = await page.evaluate(() => Object.keys(DOUBTS).map((k) => {
            doubts.length = 0;
            const d = spawnDoubt(k, CELL * 3, CELL * 7.5);
            d.fireIn = 99;
            step(0.5);
            return [k, Math.round(d.x - CELL * 3)];
        }));
        const moved = Object.fromEntries(got);
        expect(moved.murmur).toBe(0);
        expect(moved.fear).toBeGreaterThan(15);
        expect(moved.worry).toBeGreaterThan(moved.fear);
        expect(moved.old).toBeGreaterThan(0);
        expect(moved.old).toBeLessThan(moved.fear);
    });

    test('walls stop them too', async ({ page }) => {
        await arena(page);
        expect(await page.evaluate(() => {
            for (let r = 0; r < ROWS; r++) walls[r][6] = true;
            const d = spawnDoubt('fear', CELL * 3, CELL * 7.5);
            step(1.3);
            step(1.3);
            return d.x + DOUBT_HALF <= 6 * CELL;
        })).toBe(true);
    });

    test('all but the worry throw darts, never more than four in the air', async ({ page }) => {
        await arena(page);
        const got = await page.evaluate(() => Object.keys(DOUBTS).map((k) => {
            shots.length = 0;
            doubts.length = 0;
            for (let i = 0; i < 6; i++) spawnDoubt(k, CELL * 1.5, CELL * (2 + i * 2)).fireIn /= 1000;
            grace = 5;
            step(0.05);
            return [k, shots.length];
        }));
        expect(Object.fromEntries(got)).toEqual({ fear: 4, worry: 0, murmur: 4, old: 4 });
    });

    test('a dart thrown on a slant does not hit its own thrower', async ({ page }) => {
        await arena(page);
        expect(await page.evaluate(() => {
            spawnDoubt('murmur', player.x - 150, player.y - 150).fireIn = 0.01;
            step(0.2);
            return [doubts.length, shots.length];
        })).toEqual([1, 1]);
    });

    test('a dart that meets another doubt ends it, for no points', async ({ page }) => {
        await arena(page);
        expect(await page.evaluate(() => {
            const d = spawnDoubt('fear', CELL * 3, CELL * 3);
            shots.push({ x: d.x, y: d.y, vx: 0, vy: 0, owner: 'dart' });
            step(1 / 240);
            return [doubts.length, score];
        })).toEqual([0, 0]);
    });
});

test.describe('losing hope', () => {
    const ways = {
        'a doubt that touches him': () => { spawnDoubt('fear', player.x, player.y); },
        'a dart': () => { shots.push({ x: player.x, y: player.y, vx: 0, vy: 0, owner: 'dart' }); },
        'Giant Despair': () => { spawnGiant(); giant.x = player.x; giant.y = player.y; },
    };
    for (const [name, put] of Object.entries(ways)) {
        test(`${name} costs one, and the chamber starts afresh`, async ({ page }) => {
            await arena(page, 1);
            await page.evaluate(put);
            expect(await page.evaluate(() => { score = 70; step(1 / 60); return [lives, room, doubts.length, shots.length, giant, score, state]; }))
                .toEqual([2, 1, 4, 0, null, 70, 'running']);
        });

        test(`${name} does nothing in the first moment`, async ({ page }) => {
            await arena(page);
            await page.evaluate(put);
            expect(await page.evaluate(() => { grace = GRACE; step(0.2); return lives; })).toBe(3);
        });
    }

    test('his own promise does him no harm', async ({ page }) => {
        await arena(page);
        expect(await page.evaluate(() => {
            shots.push({ x: player.x, y: player.y, vx: 0, vy: 0, owner: 'promise' });
            step(0.1);
            return lives;
        })).toBe(3);
    });

    test('the third ends the game', async ({ page }) => {
        await arena(page);
        expect(await page.evaluate(() => {
            for (let i = 0; i < 3; i++) loseHope();
            step(1);
            return [state, lives];
        })).toEqual(['over', 0]);
    });
});

test.describe('doorways', () => {
    for (const [side, dx, dy] of [['right', 1, 0], ['left', -1, 0], ['bottom', 0, 1], ['top', 0, -1]]) {
        test(`out by the ${side}, in from the other side`, async ({ page }) => {
            await arena(page);
            const got = await page.evaluate(([x, y]) => {
                spawnDoubt('murmur', CELL * 2, CELL * 2).fireIn = 99;
                setDir(x, y);
                for (let i = 0; i < 300 && room === 0; i++) step(1 / 60);
                return [room, Math.sign(player.x - WIDTH / 2), Math.sign(player.y - HEIGHT / 2), score, reached, state];
            }, [dx, dy]);
            expect(got[0]).toBe(1);
            if (dx) expect(got[1]).toBe(-dx);
            else expect(got[2]).toBe(-dy);
            expect(got.slice(3)).toEqual([0, 2, 'running']);
        });
    }

    test('he goes on walking through a doorway while the key is held', async ({ page }) => {
        await arena(page);
        expect(await page.evaluate(() => {
            setDir(1, 0);
            for (let i = 0; i < 300 && room === 0; i++) step(1 / 60);
            return [player.dx, player.dy];
        })).toEqual([1, 0]);
    });

    test('an empty chamber gives 100', async ({ page }) => {
        await arena(page);
        expect(await page.evaluate(() => { exitRoom('right'); return [score, room]; })).toEqual([100, 1]);
    });

    test('the last door leads out of the castle, and hope left counts', async ({ page }) => {
        await arena(page, 11);
        expect(await page.evaluate(() => { lives = 2; exitRoom('top'); return [state, score, room]; }))
            .toEqual(['won', 100 + 2 * 200, 11]);
    });
});

test.describe('Giant Despair', () => {
    test('he comes after his time, and sooner to an empty chamber', async ({ page }) => {
        const got = await page.evaluate(() => {
            const wait = (empty) => {
                startGame(0);
                walls = blankRoom();
                doubts.length = 0;
                if (!empty) spawnDoubt('murmur', CELL * 2, CELL * 2);
                let t = 0;
                while (!giant && t < 60) { grace = 1; step(0.1); t += 0.1; }
                return Math.round(t);
            };
            return [wait(false), wait(true)];
        });
        expect(got).toEqual([20, 5]);
    });

    test('the last doubt gone, there are always five seconds left', async ({ page }) => {
        await arena(page);
        expect(await page.evaluate(() => {
            const d = spawnDoubt('murmur', CELL * 2, CELL * 2);
            d.fireIn = 99;
            step(12);
            doubts.length = 0;
            step(4.9);
            const early = giant;
            step(0.2);
            return [early, Boolean(giant)];
        })).toEqual([null, true]);
    });

    test('he never appears beside Christian', async ({ page }) => {
        await arena(page);
        const near = await page.evaluate(() => {
            let least = Infinity;
            for (let c = 1; c < COLS - 1; c++) {
                for (let r = 1; r < ROWS - 1; r++) {
                    player.x = (c + 0.5) * CELL;
                    player.y = (r + 0.5) * CELL;
                    spawnGiant();
                    least = Math.min(least, Math.hypot(giant.x - player.x, giant.y - player.y));
                }
            }
            return least / CELL;
        });
        expect(near).toBeGreaterThan(8);
    });

    test('he walks through walls, ever faster, up to a limit, and promises do not stop him', async ({ page }) => {
        await arena(page);
        const got = await page.evaluate(() => {
            for (let r = 0; r < ROWS; r++) walls[r][5] = true;
            player.x = CELL * 18.5;
            spawnGiant();
            const slow = giant.speed;
            grace = 99;
            shots.push({ x: giant.x, y: giant.y, vx: 0, vy: 0, owner: 'promise' });
            step(1);
            const x = giant.x;
            step(9);
            return [slow < PLAYER_SPEED, giant.speed, x > 0, Math.hypot(giant.x - player.x, giant.y - player.y) < 12, PLAYER_SPEED];
        });
        expect(got[0]).toBe(true);
        expect(got[1]).toBe(175);
        expect(got[1]).toBeGreaterThan(got[4]);
        expect(got[2] && got[3]).toBe(true);
    });
});

test('the state after a slow frame is the state after many quick ones', async ({ page }) => {
    const got = await page.evaluate(() => {
        const play = (dt, n) => {
            startGame(4);
            setDir(1, 0);
            for (let i = 0; i < n; i++) step(dt);
            return [player.x, ...doubts.map((d) => d.x + d.y)].map((v) => Math.round(v));
        };
        return [play(0.05, 20), play(1 / 240, 240)];
    });
    expect(got[0]).toEqual(got[1]);
});

// A simple player: takes the shortest way to one side of the chamber and speaks to
// any doubt it is in line with. It dodges nothing, so it may need a few tries: at
// each it makes for another side, or lets doubts come nearer before it speaks.
test('every chamber can be left by a simple player', async ({ page }) => {
    test.setTimeout(60_000);
    const left = await page.evaluate(() => {
        const beyond = { right: ([c]) => c === COLS - 1, left: ([c]) => c === 0, top: ([, r]) => r === 0, bottom: ([, r]) => r === ROWS - 1 };
        const out = { right: [1, 0], left: [-1, 0], top: [0, -1], bottom: [0, 1] };
        const route = (side) => {
            const start = [Math.floor(player.x / CELL), Math.floor(player.y / CELL)];
            const from = new Map([[start.join(), null]]);
            const queue = [start];
            const goals = new Set(exitCells().filter(beyond[side]).map(String));
            while (queue.length) {
                const at = queue.shift();
                if (goals.has(at.join())) {
                    let here = at;
                    while (from.get(here.join()) && from.get(here.join()).join() !== start.join()) here = from.get(here.join());
                    return here.join() === start.join() ? [here[0] + out[side][0], here[1] + out[side][1]] : here;
                }
                for (const [dc, dr] of [[1, 0], [0, 1], [0, -1], [-1, 0]]) {
                    const next = [at[0] + dc, at[1] + dr];
                    if (from.has(next.join()) || next[0] < 0 || next[1] < 0 || next[0] >= COLS || next[1] >= ROWS || walls[next[1]][next[0]]) continue;
                    from.set(next.join(), at);
                    queue.push(next);
                }
            }
            return start;
        };
        const lead = (value) => (Math.abs(value) < 2 ? 0 : Math.sign(value));
        return CHAMBERS.map((_, i) => {
            let tries = 0;
            for (; tries < 20; tries++) {
                const side = Object.keys(out)[tries % 4];
                startGame(i);
                lives = 1;
                for (let t = 0; t < 60 * 40 && state === 'running' && room === i; t++) {
                    const near = doubts.find((d) => Math.hypot(d.x - player.x, d.y - player.y) < CELL * (3 + Math.floor(tries / 4))
                        && (Math.abs(d.x - player.x) < 10 || Math.abs(d.y - player.y) < 10));
                    if (near && !shots.some((s) => s.owner === 'promise')) {
                        const dx = near.x - player.x;
                        const dy = near.y - player.y;
                        if (Math.abs(dx) > Math.abs(dy)) setDir(Math.sign(dx), 0);
                        else setDir(0, Math.sign(dy));
                        speak();
                    }
                    const [c, r] = route(side);
                    const dx = lead((c + 0.5) * CELL - player.x);
                    const dy = lead((r + 0.5) * CELL - player.y);
                    setDir(dx, dy);
                    step(1 / 60);
                }
                if (state === 'won' || room > i) return tries;
            }
            return 'never';
        });
    });
    expect(left).not.toContain('never');
});
