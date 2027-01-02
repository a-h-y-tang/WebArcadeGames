// The rules: flying, the round land, gusts, whirlwinds, storms, sheaves and calms.
const { test, expect } = require('@playwright/test');
const { open, start, advance } = require('./helpers');

test.beforeEach(({ page }) => open(page));

test.describe('the menu', () => {
    test('names the game and says how to begin', async ({ page }) => {
        await expect(page).toHaveTitle('Bringing in the Sheaves');
        await expect(page.locator('#overlay')).toHaveClass(/visible/);
        await expect(page.locator('#overlay-sub')).toContainText('Psalm 126:6');
        await expect(page.locator('#overlay-help')).toHaveText('Press Space to start');
        for (const [id, text] of [['score', '0'], ['best', '0'], ['level', '1/12'], ['lives', '3'], ['calms', '3'], ['left', '10']]) {
            await expect(page.locator(`#${id}`)).toHaveText(text);
        }
        expect(await page.evaluate(() => state)).toBe('idle');
    });

    test('nothing happens before the start', async ({ page }) => {
        const r = await page.evaluate(() => {
            const before = JSON.stringify([crane, winds, sheaves, calms]);
            keys.right = true;
            for (let i = 0; i < 30; i++) step(1 / 60);
            return [gust(), calm(), JSON.stringify([crane, winds, sheaves, calms]) === before];
        });
        expect(r).toEqual([false, false, true]);
    });

    for (const key of ['Space', 'Enter']) {
        test(`${key} starts`, async ({ page }) => {
            await page.keyboard.press(key);
            expect(await page.evaluate(() => state)).toBe('playing');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
        });
    }

    test('so does the button, with everything as it should be', async ({ page }) => {
        await page.locator('#btn-start').click();
        const r = await page.evaluate(() => [state, score, lives, calms, sheaves.length, winds.length + toCome === field().winds, crane.safe > 1.5]);
        expect(r).toEqual(['playing', 0, 3, 3, 10, true, true]);
    });

    test('starting again puts everything back', async ({ page }) => {
        const r = await page.evaluate(() => {
            startGame(3);
            Object.assign(sheaves[0], { state: 'lost' });
            score = 900; lives = 1; calms = 0; stripped = true; crane.x = 5; crane.vx = 300;
            addHail(winds[0]);
            gust();
            startGame(3);
            return [score, lives, calms, stripped, crane.x, crane.vx, hail.length, gusts.length, sheavesLeft()];
        });
        expect(r).toEqual([0, 3, 3, false, 1600, 0, 0, 0, 10]);
    });
});

test.describe('the land', () => {
    test('goes all the way round', async ({ page }) => {
        const r = await page.evaluate(() => [wrapX(-10), wrapX(WORLD_W + 10), wrapX(5),
            worldDx(WORLD_W - 10, 10), worldDx(10, WORLD_W - 10), worldDx(100, 300)]);
        expect(r).toEqual([3190, 10, 5, 20, -20, 200]);
    });

    test('the crane flies over the seam', async ({ page }) => {
        await start(page);
        const r = await page.evaluate(() => {
            crane.x = WORLD_W - 5;
            crane.vx = 400;
            keys.right = true;
            for (let i = 0; i < 6; i++) step(1 / 60);
            return crane.x;
        });
        expect(r).toBeGreaterThan(0);
        expect(r).toBeLessThan(60);
    });

    test('the map shows the whole land, with the view in the middle', async ({ page }) => {
        const r = await page.evaluate(() => {
            const middle = wrapX(camX + viewW / 2);
            return [mapX(middle) / viewW, mapX(wrapX(middle + 800)) / viewW, mapX(wrapX(middle - 800)) / viewW, mapY(0) >= 0, mapY(VIEW_H) <= MAP_H];
        });
        expect(r).toEqual([0.5, 0.75, 0.25, true, true]);
    });

    test('inView is what can be seen, and a little more', async ({ page }) => {
        const r = await page.evaluate(() => [0, viewW / 2, viewW, -200, viewW + 200].map((d) => inView(wrapX(camX + d))));
        expect(r).toEqual([true, true, true, false, false]);
    });

    test('the hills have no step in them where the land joins', async ({ page }) => {
        const r = await page.evaluate(() => {
            let most = 0;
            for (const far of [0.25, 0.5]) {
                for (let sx = 0; sx < 800; sx += 50) {
                    const a = hillAt(far, sx, WORLD_W - 0.01);
                    const b = hillAt(far, sx, 0);
                    most = Math.max(most, Math.abs(a - b));
                }
            }
            return most;
        });
        expect(r).toBeLessThan(0.5);
    });
});

test.describe('flying', () => {
    test.beforeEach(({ page }) => start(page));

    for (const [key, way] of [['ArrowRight', 1], ['d', 1], ['ArrowLeft', -1], ['a', -1]]) {
        test(`${key} speeds up that way and turns the crane; letting go glides to a stop`, async ({ page }) => {
            await page.keyboard.down(key);
            await advance(page, 20);
            const [v, dir] = await page.evaluate(() => [crane.vx, crane.dir]);
            expect([Math.sign(v), dir]).toEqual([way, way]);
            await page.keyboard.up(key);
            await advance(page, 20);
            const later = await page.evaluate(() => Math.abs(crane.vx));
            expect(later).toBeLessThan(Math.abs(v));
            expect(later).toBeGreaterThan(0);
            await advance(page, 400);
            expect(await page.evaluate(() => crane.vx)).toBe(0);
        });
    }

    for (const [key, way] of [['ArrowUp', -1], ['w', -1], ['ArrowDown', 1], ['s', 1]]) {
        test(`${key} climbs or dives, and stops at once`, async ({ page }) => {
            const y = () => page.evaluate(() => crane.y);
            const from = await y();
            await page.keyboard.down(key);
            await advance(page, 12);
            await page.keyboard.up(key);
            const to = await y();
            expect(Math.sign(to - from)).toBe(way);
            await advance(page, 5);
            expect(await y()).toBe(to);
        });
    }

    test('there is a top speed, a ceiling and the ground', async ({ page }) => {
        const r = await page.evaluate(() => {
            keys.right = true;
            keys.up = true;
            for (let i = 0; i < 240; i++) step(1 / 60);
            const top = [crane.vx, crane.y];
            keys.up = false;
            keys.down = true;
            for (let i = 0; i < 240; i++) step(1 / 60);
            return [...top, crane.y, state];
        });
        expect(r).toEqual([420, 20, 360, 'playing']);
    });

    test('the view follows, looking ahead of the crane', async ({ page }) => {
        const r = await page.evaluate(() => {
            const out = [];
            for (const k of ['right', 'left']) {
                keys.left = keys.right = false;
                keys[k] = true;
                for (let i = 0; i < 20; i++) step(1 / 60);
                keys[k] = false;
                for (let i = 0; i < 500; i++) step(1 / 60);
                out.push(worldDx(camX, crane.x) / viewW);
            }
            return out;
        });
        expect(r[0]).toBeCloseTo(0.3, 1);
        expect(r[1]).toBeCloseTo(0.7, 1);
    });

    test('a long gap between frames counts as a short one', async ({ page }) => {
        const r = await page.evaluate(() => {
            crane.vx = 420;
            keys.right = true;
            const x = crane.x;
            step(10);
            return worldDx(x, crane.x);
        });
        expect(r).toBeLessThan(30);
    });
});

test.describe('gusts', () => {
    test.beforeEach(({ page }) => start(page));

    for (const dir of [1, -1]) {
        test(`go the way the crane faces (${dir}), and die away`, async ({ page }) => {
            const r = await page.evaluate((d) => {
                crane.dir = d;
                const made = gust();
                const x = gusts[0].x;
                for (let i = 0; i < 3; i++) step(1 / 60);
                const gone = Math.sign(worldDx(x, gusts[0].x));
                for (let i = 0; i < 60; i++) step(1 / 60);
                return [made, gone, gusts.length];
            }, dir);
            expect(r).toEqual([true, dir, 0]);
        });
    }

    test('need a short rest between', async ({ page }) => {
        const r = await page.evaluate(() => {
            const out = [gust(), gust()];
            for (let i = 0; i < 9; i++) step(1 / 60);
            return [...out, gust()];
        });
        expect(r).toEqual([true, false, true]);
    });

    test('Space sends one at once, and holding it goes on', async ({ page }) => {
        await page.keyboard.down('Space');
        expect(await page.evaluate(() => gusts.length)).toBe(1);
        await advance(page, 30);
        expect(await page.evaluate(() => gusts.length)).toBeGreaterThan(2);
        await page.keyboard.up('Space');
        await advance(page, 60);
        expect(await page.evaluate(() => gusts.length)).toBe(0);
    });

    for (const storm of [false, true]) {
        test(`still a ${storm ? 'storm' : 'whirlwind'} for 150 points`, async ({ page }) => {
            const r = await page.evaluate((s) => {
                addWind({ x: crane.x + 120, y: crane.y, storm: s, still: true });
                gust();
                for (let i = 0; i < 10; i++) step(1 / 60);
                return [winds.length, score, gusts.length];
            }, storm);
            expect(r).toEqual([1, 150, 0]);
            await expect(page.locator('#score')).toHaveText('150');
        });
    }

    test('miss what is not in line, and still only the first in the way', async ({ page }) => {
        const r = await page.evaluate(() => {
            addWind({ x: crane.x + 100, y: crane.y + 60, still: true });
            const far = addWind({ x: crane.x + 130, y: crane.y, still: true });
            const near = addWind({ x: crane.x + 112, y: crane.y, still: true });
            gust();
            for (let i = 0; i < 10; i++) step(1 / 60);
            return [score, winds.includes(far), winds.includes(near), winds.length];
        });
        expect(r).toEqual([150, true, false, 3]);
    });

    test('never jump over a whirlwind when a frame is slow', async ({ page }) => {
        const r = await page.evaluate(() => {
            const out = [];
            for (let d = 60; d < 130; d += 7) {
                gusts.length = 0;
                crane.rest = 0;
                const w = addWind({ x: crane.x + d, y: crane.y, still: true });
                gust();
                for (let i = 0; i < 4; i++) step(0.05);
                out.push(winds.includes(w));
            }
            return out.some(Boolean);
        });
        expect(r).toBe(false);
    });

    test('hail goes through whirlwinds', async ({ page }) => {
        const r = await page.evaluate(() => {
            const w = addWind({ x: crane.x + 300, y: 200, still: true });
            hail.push({ x: w.x, y: w.y, vx: 0, vy: 0, life: 1 });
            step(1 / 60);
            return [winds.length, score];
        });
        expect(r).toEqual([2, 0]);
    });
});

test.describe('whirlwinds', () => {
    test.beforeEach(({ page }) => start(page));

    test('come down on the nearest sheaf and lift it', async ({ page }) => {
        const r = await page.evaluate(() => {
            sheaves.forEach((o, i) => { o.x = 100 + i * 300; });
            const s = sheaves[0];
            const w = addWind({ x: s.x + 30, y: 250 });
            w.rest = 1e9; // no hail
            crane.safe = 1e9;
            for (let i = 0; i < 20; i++) step(1 / 60);
            const down = w.y > 250 && Math.abs(worldDx(w.x, s.x)) < 30;
            for (let i = 0; i < 200 && !w.load; i++) step(1 / 60);
            const lifted = [w.load === s, s.state];
            const y = s.y;
            for (let i = 0; i < 30; i++) step(1 / 60);
            return [down, ...lifted, s.y < y - 10, s.x === w.x];
        });
        expect(r).toEqual([true, true, 'lifted', true, true]);
    });

    test('with a sheaf at the top of the sky, one becomes a storm and the sheaf is gone', async ({ page }) => {
        const r = await page.evaluate(() => {
            const s = sheaves[0];
            const w = addWind({ x: s.x, y: 16, load: s });
            for (let i = 0; i < 10; i++) step(1 / 60);
            return [w.storm, w.load, s.state, sheavesLeft(), stripped];
        });
        expect(r).toEqual([true, null, 'lost', 9, false]);
        await expect(page.locator('#left')).toHaveText('9');
    });

    test('with nothing left to lift they drift where the crane can reach them', async ({ page }) => {
        const r = await page.evaluate(() => {
            sheaves.forEach((s) => { s.state = 'held'; });
            const w = addWind({ x: crane.x + 700, y: 300 });
            for (let i = 0; i < 240; i++) step(1 / 60);
            return [w.load, w.y > 100 && w.y < 260];
        });
        expect(r).toEqual([null, true]);
    });

    test('never throw hail from out of sight, nor at a crane that is safe', async ({ page }) => {
        const r = await page.evaluate(() => {
            const near = addWind({ x: crane.x + 100, y: 100, still: true });
            const far = winds[0];
            crane.safe = 9;
            near.rest = far.rest = 0;
            step(1 / 60);
            const safe = hail.length;
            crane.safe = 0;
            near.rest = 9;
            far.rest = 0;
            step(1 / 60);
            const unseen = hail.length;
            near.rest = 0;
            step(1 / 60);
            return [safe, unseen, hail.length];
        });
        expect(r).toEqual([0, 0, 1]);
    });

    test('hail flies at the crane, and melts in the end', async ({ page }) => {
        const r = await page.evaluate(() => {
            const w = addWind({ x: crane.x + 200, y: crane.y - 100, still: true });
            addHail(w);
            const [h] = hail;
            const right = h.vx < 0 && h.vy > 0;
            crane.y = 20;
            crane.safe = 9;
            for (let i = 0; i < 240; i++) step(1 / 60);
            return [right, hail.length];
        });
        expect(r).toEqual([true, 0]);
    });

    test('hail has its own speed, and storms throw harder and more often', async ({ page }) => {
        const r = await page.evaluate(() => {
            const made = [false, true].map((storm) => {
                const w = addWind({ x: crane.x + 200, y: 100, storm, still: true });
                addHail(w);
                const h = hail.at(-1);
                let rest = 0;
                for (let i = 0; i < 300; i++) rest += hailRest(w) / 300;
                return { speed: Math.round(Math.hypot(h.vx, h.vy)), rest: rest * field().pace };
            });
            return made;
        });
        expect(r.map((m) => m.speed)).toEqual([260, 312]);
        expect(r[0].rest).toBeCloseTo(2.7, 0);
        expect(r[1].rest).toBeLessThan(r[0].rest - 0.6);
    });

    test('storms chase the crane, within a top speed', async ({ page }) => {
        const r = await page.evaluate(() => {
            crane.safe = 1e9;
            const w = addWind({ x: crane.x + 700, y: 60, storm: true });
            let top = 0;
            for (let i = 0; i < 150; i++) { step(1 / 60); top = Math.max(top, Math.abs(w.vx)); }
            return [Math.abs(worldDx(w.x, crane.x)) < 500, top <= STORM_MAX * field().pace + 0.01];
        });
        expect(r).toEqual([true, true]);
    });
});

test.describe('sheaves', () => {
    test.beforeEach(({ page }) => start(page));

    test('stilling a whirlwind lets its sheaf fall', async ({ page }) => {
        const r = await page.evaluate(() => {
            const s = sheaves[0];
            addWind({ x: crane.x + 90, y: crane.y, load: s, still: true });
            gust();
            for (let i = 0; i < 8; i++) step(1 / 60);
            return [s.state, sheavesLeft()];
        });
        expect(r).toEqual(['falling', 10]);
    });

    for (const [drop, end] of [[110, 'standing'], [200, 'lost']]) {
        test(`a fall of ${drop} leaves it ${end}`, async ({ page }) => {
            const r = await page.evaluate((d) => {
                const s = sheaves[0];
                s.x = wrapX(crane.x + 600);
                dropSheaf(s, GROUND_Y - d);
                for (let i = 0; i < 150; i++) step(1 / 60);
                return [s.state, score];
            }, drop);
            expect(r).toEqual([end, 0]);
        });
    }

    test('the crane catches one in the air, carries it and sets it down for 500', async ({ page }) => {
        const r = await page.evaluate(() => {
            const s = sheaves[0];
            s.x = crane.x;
            dropSheaf(s, crane.y - 30);
            for (let i = 0; i < 10; i++) step(1 / 60);
            const caught = s.state;
            keys.right = true;
            for (let i = 0; i < 30; i++) step(1 / 60);
            const along = s.x === crane.x;
            keys.right = false;
            keys.down = true;
            for (let i = 0; i < 60; i++) step(1 / 60);
            return [caught, along, s.state, s.y, score];
        });
        expect(r).toEqual(['held', true, 'standing', 360, 500]);
    });

    test('losing the last strips the field: every whirlwind becomes a storm', async ({ page }) => {
        const r = await page.evaluate(() => {
            sheaves.slice(1).forEach((s) => { s.state = 'lost'; });
            const w = addWind({ x: crane.x + 600, y: 90, still: true });
            loseSheaf(sheaves[0]);
            return [stripped, w.storm, winds.every((o) => o.storm), sheavesLeft()];
        });
        expect(r).toEqual([true, true, true, 0]);
    });
});

test.describe('a calm', () => {
    test.beforeEach(({ page }) => start(page));

    for (const key of ['b', 'x', 'B']) {
        test(`${key} stills all that is in view, and nothing else`, async ({ page }) => {
            await page.evaluate(() => {
                addWind({ x: crane.x + 60, y: 60, still: true });
                addWind({ x: crane.x + 90, y: 300, storm: true, still: true });
                hail.push({ x: crane.x + 50, y: 20, vx: 0, vy: 0, life: 2 });
            });
            await page.keyboard.press(key);
            expect(await page.evaluate(() => [winds.length, score, calms, hail.length])).toEqual([1, 300, 2, 0]);
            await expect(page.locator('#calms')).toHaveText('2');
        });
    }

    test('lets sheaves fall rather than losing them', async ({ page }) => {
        const r = await page.evaluate(() => {
            addWind({ x: crane.x + 60, y: 100, load: sheaves[0], still: true });
            calm();
            return [sheaves[0].state, sheavesLeft()];
        });
        expect(r).toEqual(['falling', 10]);
    });

    test('runs out', async ({ page }) => {
        const r = await page.evaluate(() => [calm(), calm(), calm(), calm(), calms]);
        expect(r).toEqual([true, true, true, false, 0]);
    });

    test('holding the key uses only one', async ({ page }) => {
        await page.keyboard.down('b');
        await page.keyboard.down('b');
        await advance(page, 60);
        expect(await page.evaluate(() => calms)).toBe(2);
    });
});

test.describe('losing a crane', () => {
    test.beforeEach(({ page }) => start(page));

    for (const what of ['hail', 'whirlwind']) {
        test(`${what} costs one, and the next is safe for a moment`, async ({ page }) => {
            const r = await page.evaluate((w) => {
                if (w === 'hail') hail.push({ x: crane.x, y: crane.y, vx: 0, vy: 0, life: 1 });
                else addWind({ x: crane.x + 8, y: crane.y, still: true });
                step(1 / 60);
                const one = [lives, crane.safe > 1.5, hail.length, score, crane.y];
                hail.push({ x: crane.x, y: crane.y, vx: 0, vy: 0, life: 1 });
                step(1 / 60);
                return [...one, lives, state];
            }, what);
            expect(r).toEqual([2, true, 0, 0, 200, 2, 'playing']);
        });
    }

    test('a sheaf it held falls', async ({ page }) => {
        const r = await page.evaluate(() => {
            crane.y = 100;
            sheaves[0].state = 'held';
            step(1 / 60);
            loseCrane();
            const fell = [sheaves[0].state, sheaves[0].fellFrom < 130];
            return fell;
        });
        expect(r).toEqual(['falling', true]);
    });

    test('a key still held goes on flying', async ({ page }) => {
        await page.keyboard.down('ArrowRight');
        await page.evaluate(() => loseCrane());
        await advance(page, 10);
        expect(await page.evaluate(() => crane.vx)).toBeGreaterThan(50);
    });

    test('the last one ends the game', async ({ page }) => {
        await page.evaluate(() => { lives = 1; score = 240; loseCrane(); });
        expect(await page.evaluate(() => [state, lives])).toEqual(['over', 0]);
        await expect(page.locator('#overlay-title')).toHaveText('Game Over');
        await expect(page.locator('#overlay-score')).toHaveText('240 pts');
        await expect(page.locator('#btn-start')).toHaveText('Try Again');
    });
});

test.describe('pause', () => {
    test('P stops everything and goes on from the same place', async ({ page }) => {
        await start(page, 3);
        const now = () => page.evaluate(() => JSON.stringify([state, level, score, camX, crane, sheaves, winds.length]));
        await advance(page, 20);
        const before = await now();
        await page.keyboard.press('p');
        await expect(page.locator('#overlay-title')).toHaveText('Paused');
        await advance(page, 10);
        await page.keyboard.press('p');
        expect(await now()).toBe(before);
    });

    test('does nothing once the game is over', async ({ page }) => {
        await start(page);
        await page.evaluate(() => endGame());
        await page.keyboard.press('p');
        expect(await page.evaluate(() => state)).toBe('over');
    });
});

test('everything the player must see is painted, in the view and on the map', async ({ page }) => {
    await start(page);
    const r = await page.evaluate(() => {
        toCome = 0;
        sheaves.forEach((s, i) => { s.x = wrapX(crane.x + 1000 + i * 20); });
        // Whether anything in a box round a place changes when a thing is put there.
        const box = (x, y) => {
            const k = canvas.width / viewW;
            return ctx.getImageData((x - 12) * k, (y - 12) * k, 24 * k, 24 * k).data.join();
        };
        const shows = (list, thing) => {
            const at = [[screenX(thing.x), thing.y + MAP_H], [mapX(thing.x), mapY(thing.y)]];
            draw();
            const before = at.map(([x, y]) => box(x, y));
            list.push(thing);
            draw();
            const seen = at.map(([x, y], i) => box(x, y) !== before[i]);
            list.pop();
            return seen;
        };
        const at = { x: wrapX(crane.x + 200), y: 120 };
        return {
            wind: shows(winds, { ...at, storm: false, turn: 0 }),
            storm: shows(winds, { ...at, storm: true, turn: 0 }),
            sheaf: shows(sheaves, { ...at, state: 'standing' }),
            hail: shows(hail, { ...at })[0],
            gust: shows(gusts, { ...at, dir: 1, life: 1 })[0],
        };
    });
    expect(r).toEqual({ wind: [true, true], storm: [true, true], sheaf: [true, true], hail: true, gust: true });
});

test('every field draws without an error, and the board is not blank', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const colours = await page.evaluate(() => {
        const out = [];
        for (let n = 1; n <= 12; n++) {
            startGame(n);
            winds[0].storm = true;
            winds[0].x = crane.x + 60;
            addWind({ x: crane.x + 120, y: 80, load: sheaves[1] });
            sheaves[0].state = 'held';
            dropSheaf(sheaves[2], 100);
            addHail(winds[0]);
            gust();
            for (let i = 0; i < 6; i++) step(1 / 60);
            draw();
            calm();
            draw();
            loseCrane();
            stripped = true;
            step(1 / 60);
            draw();
            const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
            const seen = new Set();
            for (let i = 0; i < data.length; i += 4004) seen.add(`${data[i]},${data[i + 1]},${data[i + 2]}`);
            out.push(seen.size);
        }
        return out;
    });
    expect(Math.min(...colours)).toBeGreaterThan(20);
    expect(errors).toEqual([]);
});
