const { test, expect } = require('@playwright/test');
const { open, start, advance } = require('./helpers');

const add = (page, bird) => page.evaluate((b) => addBird(b).id, bird);

test.describe('starting', () => {
    test('the menu is up and the sky is empty', async ({ page }) => {
        await open(page);
        await expect(page).toHaveTitle('Doves to Their Windows');
        await expect(page.locator('#overlay')).toHaveClass(/visible/);
        await expect(page.locator('#overlay-sub')).toContainText('Isaiah 60:8');
        expect(await page.evaluate(() => [state, birds.length])).toEqual(['idle', 0]);
        await page.evaluate(() => { addBird({ kind: 'dove', x: 300, y: 240, heading: 0 }); step(1); });
        expect(await page.evaluate(() => birds[0].x)).toBe(300);
    });

    test('Space or the button starts, with a bird on its way', async ({ page }) => {
        await open(page);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, coming.length, lives, score])).toEqual(['playing', 1, 3, 0]);
        await expect(page.locator('#overlay')).toBeHidden();
        await page.reload();
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => state)).toBe('playing');
    });
});

test.describe('flying', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); });

    test('a bird with no path flies straight on at its own speed', async ({ page }) => {
        await add(page, { kind: 'dove', x: 300, y: 240, heading: 0 });
        await advance(page, 1);
        const b = await page.evaluate(() => birds[0]);
        expect(b.x).toBeCloseTo(350, 3);
        expect(b.y).toBeCloseTo(240, 3);
    });

    test('swallows are quickest, then doves, sparrows and storks', async ({ page }) => {
        const v = await page.evaluate(() => ['swallow', 'dove', 'sparrow', 'stork'].map((k) => KINDS[k].speed));
        expect(v).toEqual([...v].sort((a, b) => b - a));
        expect(new Set(v).size).toBe(4);
    });

    test('it follows its path, then keeps its last heading', async ({ page }) => {
        const r = await page.evaluate(() => {
            const b = addBird({ kind: 'dove', x: 300, y: 100, heading: 0 });
            b.path = [{ x: 300, y: 125 }, { x: 325, y: 125 }];
            fly(b, 0.5);
            const first = [b.x, b.y, b.path.length];
            fly(b, 1);
            return { first, x: b.x, y: b.y, left: b.path.length };
        });
        expect(r.first).toEqual([300, 125, 1]);
        expect(r).toMatchObject({ y: 125, left: 0 });
        expect(r.x).toBeCloseTo(350, 3);
    });

    test('one step can pass several waypoints', async ({ page }) => {
        const r = await page.evaluate(() => {
            const b = addBird({ kind: 'dove', x: 300, y: 100, heading: 0 });
            b.path = [1, 2, 3, 4].map((i) => ({ x: 300 + i * 5, y: 100 }));
            fly(b, 0.5);
            return [b.x, b.path.length];
        });
        expect(r).toEqual([325, 0]);
    });

    test('it turns back at every edge', async ({ page }) => {
        const r = await page.evaluate(() => [[700, 240, 0], [20, 240, Math.PI], [360, 20, -Math.PI / 2], [360, 460, Math.PI / 2]].map(([x, y, heading]) => {
            const b = addBird({ kind: 'dove', x, y, heading });
            for (let i = 0; i < 60; i++) fly(b, 1 / 60);
            return [b.x >= EDGE && b.x <= W - EDGE && b.y >= EDGE && b.y <= H - EDGE, Math.cos(b.heading - heading)];
        }));
        for (const [inside, turned] of r) {
            expect(inside).toBe(true);
            expect(turned).toBeCloseTo(-1, 5);
        }
    });

    test('a path drawn off the edge does not trap it there', async ({ page }) => {
        const r = await page.evaluate(() => {
            const b = addBird({ kind: 'dove', x: 40, y: 60, heading: 0 });
            lead(b, -50, 60);
            lead(b, 200, 60);
            for (let i = 0; i < 300; i++) fly(b, 1 / 60);
            return [b.path.length, b.x];
        });
        expect(r[0]).toBe(0);
        expect(r[1]).toBeGreaterThan(150);
    });
});

test.describe('drawing a path', () => {
    test.beforeEach(async ({ page }) => {
        await open(page);
        await start(page);
        await add(page, { kind: 'dove', x: 100, y: 400, heading: 0 });
    });

    test('a press on a bird takes hold of it; on empty sky, or too far off, nothing', async ({ page }) => {
        expect(await page.evaluate(() => [!!grab(100, 400), !!drawing])).toEqual([true, true]);
        expect(await page.evaluate(() => { release(); return [!!grab(400, 100), !!grab(100 + grabRadius + 1, 400), !!drawing]; })).toEqual([false, false, false]);
    });

    test('the nearest of two birds is taken', async ({ page }) => {
        const r = await page.evaluate(() => {
            const b = addBird({ kind: 'sparrow', x: 125, y: 400, heading: 0 });
            return grab(115, 400) === b;
        });
        expect(r).toBe(true);
    });

    test('the bird sets off along the path while it is still being drawn', async ({ page }) => {
        const y = await page.evaluate(() => {
            grab(100, 400);
            drag(100, 300);
            for (let i = 0; i < 60; i++) step(1 / 60);
            return birds[0].y;
        });
        expect(y).toBeCloseTo(350, 1);
    });

    test('points too close together are left out', async ({ page }) => {
        const n = await page.evaluate(() => { grab(100, 400); for (let i = 0; i <= 20; i++) drag(100, 380 - i); return birds[0].path.length; });
        expect(n).toBe(4);
    });

    test('a new path replaces the old one, and a tap wipes it', async ({ page }) => {
        const r = await page.evaluate(() => {
            const b = birds[0];
            lead(b, 100, 300); lead(b, 50, 250);
            grab(100, 400); drag(200, 400); release();
            const drawn = b.path.map((p) => [p.x, p.y]);
            grab(100, 400); release();
            return { drawn, after: b.path.length };
        });
        expect(r).toEqual({ drawn: [[200, 400]], after: 0 });
    });

    test('an unsteady tap, a little off the bird, is still a tap', async ({ page }) => {
        const n = await page.evaluate(() => {
            lead(birds[0], 100, 200);
            grab(115, 400); drag(117, 402); release();
            return birds[0].path.length;
        });
        expect(n).toBe(0);
    });

    test('a path that touches the right home ends there', async ({ page }) => {
        const r = await page.evaluate(() => {
            const h = evening().homes.find((x) => x.kind === 'dove');
            grab(100, 400);
            drag(h.x - 60, h.y); drag(h.x + 90, h.y + 5); drag(h.x + 120, h.y + 90); // a quick stroke right across it
            const b = birds[0];
            const end = b.path[b.path.length - 1];
            return [end.x === h.x && end.y === h.y, b.path.length, drawing, goingHome(b)];
        });
        expect(r).toEqual([true, 2, null, true]);
    });

    test('a path over another kind of home goes on', async ({ page }) => {
        const r = await page.evaluate(() => {
            const h = evening().homes.find((x) => x.kind === 'sparrow');
            grab(100, 400); drag(h.x, h.y);
            return [!!drawing, goingHome(birds[0])];
        });
        expect(r).toEqual([true, false]);
    });

    test('nothing can be drawn while paused, and pausing lets go', async ({ page }) => {
        const r = await page.evaluate(() => { grab(100, 400); pauseGame(); return [drawing, !!grab(100, 400)]; });
        expect(r).toEqual([null, false]);
    });

    test('drawing with the mouse', async ({ page }) => {
        const at = (x, y) => page.evaluate(([a, b]) => { const p = toPage(a, b); return [p.x, p.y]; }, [x, y]);
        await page.mouse.move(...await at(100, 400));
        await page.mouse.down();
        await page.mouse.move(...await at(100, 300), { steps: 5 });
        await page.mouse.up();
        const end = await page.evaluate(() => birds[0].path.at(-1));
        expect(end.x).toBeCloseTo(100, 0);
        expect(end.y).toBeCloseTo(300, 0);
        expect(await page.evaluate(() => drawing)).toBe(null);
    });
});

test.describe('coming home', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page, 7); });

    test('each kind goes in at its own home, and at no other', async ({ page }) => {
        const r = await page.evaluate(() => {
            const out = [];
            for (const kind of Object.keys(KINDS)) {
                for (const h of evening().homes) {
                    birds = [];
                    const before = homed;
                    addBird({ kind, x: h.x, y: h.y, heading: 0 });
                    step(1 / 60);
                    out.push((homed > before) === (h.kind === kind) && birds.length === (h.kind === kind ? 0 : 1));
                }
            }
            return out;
        });
        expect(r.length).toBe(16);
        expect(r.every(Boolean)).toBe(true);
    });

    test('100 each, and more for birds that come in close behind each other', async ({ page }) => {
        const r = await page.evaluate(() => {
            const h = evening().homes.find((x) => x.kind === 'dove');
            const home = (wait) => {
                for (let i = 0; i < wait * 60; i++) step(1 / 60);
                const before = score;
                addBird({ kind: 'dove', x: h.x, y: h.y });
                step(1 / 60);
                return score - before;
            };
            return [home(0), home(1), home(1), home(1), home(1), home(1), home(FLOCK_TIME + 0.1)];
        });
        expect(r).toEqual([100, 150, 200, 250, 300, 300, 100]);
    });

    test('a bird that gets home while its path is drawn lets go of the pen', async ({ page }) => {
        const r = await page.evaluate(() => {
            const h = evening().homes[0];
            addBird({ kind: h.kind, x: h.x, y: h.y });
            grab(h.x, h.y);
            step(1 / 60);
            drag(300, 300);
            release();
            return [drawing, birds.length];
        });
        expect(r).toEqual([null, 0]);
    });

    test('the last bird home ends the evening', async ({ page }) => {
        const r = await page.evaluate(() => {
            homed = evening().goal - 1;
            const h = evening().homes[0];
            addBird({ kind: h.kind, x: h.x, y: h.y });
            step(1 / 60);
            return [state, score];
        });
        expect(r).toEqual(['cleared', 100 + 500 + 500]); // home, evening, nobody startled
    });

    test('a startled bird costs the peaceful evening bonus', async ({ page }) => {
        const r = await page.evaluate(() => { bumps = 1; clearEvening(); return score; });
        expect(r).toBe(500);
    });
});

test.describe('too close', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); });

    test('birds near each other are marked, until they part', async ({ page }) => {
        const r = await page.evaluate(() => {
            addBird({ kind: 'dove', x: 300, y: 240, heading: Math.PI });
            addBird({ kind: 'dove', x: 345, y: 240, heading: 0 });
            step(1 / 60);
            const near = birds.map((b) => b.near);
            for (let i = 0; i < 30; i++) step(1 / 60);
            return [near, birds.map((b) => b.near)];
        });
        expect(r).toEqual([[true, true], [false, false]]);
    });

    test('birds that touch take fright: both leave and a life goes', async ({ page }) => {
        const r = await page.evaluate(() => {
            addBird({ kind: 'dove', x: 300, y: 240 });
            addBird({ kind: 'sparrow', x: 315, y: 240 });
            addBird({ kind: 'dove', x: 100, y: 400 });
            step(1 / 60);
            return [birds.length, lives, homed, state, bumps];
        });
        expect(r).toEqual([1, 2, 0, 'playing', 1]);
    });

    test('three together cost one life, not two', async ({ page }) => {
        const r = await page.evaluate(() => {
            for (const x of [300, 312, 324]) addBird({ kind: 'dove', x, y: 240 });
            step(1 / 60);
            step(1 / 60);
            return [birds.length, lives];
        });
        expect(r).toEqual([1, 2]);
    });

    test('the third fright ends the game, and nothing moves after', async ({ page }) => {
        const r = await page.evaluate(() => {
            lives = 1;
            addBird({ kind: 'dove', x: 300, y: 240 });
            addBird({ kind: 'dove', x: 315, y: 240 });
            addBird({ kind: 'dove', x: 100, y: 400 });
            step(1 / 60);
            const x = birds[0].x;
            step(1);
            return [state, lives, birds[0].x === x];
        });
        expect(r).toEqual(['over', 0, true]);
        await expect(page.locator('#overlay-title')).toHaveText('Game Over');
    });

    test('a bird already home cannot be bumped into', async ({ page }) => {
        const r = await page.evaluate(() => {
            const h = evening().homes.find((x) => x.kind === 'dove');
            addBird({ kind: 'dove', x: h.x, y: h.y });
            addBird({ kind: 'sparrow', x: h.x + 10, y: h.y });
            step(1 / 60);
            return [lives, homed, birds.length];
        });
        expect(r).toEqual([3, 1, 1]);
    });
});

test.describe('arrivals', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page, 7); });

    test('are shown at the edge before they come, and head inwards', async ({ page }) => {
        const r = await page.evaluate(() => {
            const out = [];
            for (let i = 0; i < 60; i++) {
                birds = [];
                coming = [];
                announce();
                const c = coming[0];
                const atEdge = Math.min(c.x, c.y, W - c.x, H - c.y) <= EDGE + 8;
                const inward = Math.cos(c.heading) * (W / 2 - c.x) + Math.sin(c.heading) * (H / 2 - c.y) > 0;
                out.push(atEdge && inward && c.kind in KINDS);
                step(NOTICE - 0.1);
                out.push(birds.length === 0);
                step(0.2);
                out.push(birds.length === 1 && coming.length === 0);
            }
            return out;
        });
        expect(r.every(Boolean)).toBe(true);
    });

    test('wait at the edge until there is room', async ({ page }) => {
        const r = await page.evaluate(() => {
            announce();
            const { x, y } = coming[0];
            const b = addBird({ kind: 'stork', x, y });
            b.speed = 0;
            for (let i = 0; i < 300; i++) step(1 / 60);
            const waiting = [birds.length, coming.length, lives];
            birds = [];
            step(1 / 60);
            return [waiting, birds.length];
        });
        expect(r).toEqual([[1, 1, 3], 1]);
    });

    test('are never more at once than the evening allows, nor more than are needed', async ({ page }) => {
        const r = await page.evaluate(() => {
            arrivals = true;
            let most = 0;
            for (let i = 0; i < 3000; i++) {
                spawnTimer = 0;
                for (const b of birds) { b.speed = 0; }
                lives = 3;
                state = 'playing';
                step(1 / 30);
                most = Math.max(most, birds.length + coming.length);
            }
            homed = evening().goal - 2;
            birds = [];
            coming = [];
            for (let i = 0; i < 10; i++) { spawnTimer = 0; step(1 / 60); }
            return [most <= evening().most, birds.length + coming.length];
        });
        expect(r).toEqual([true, 2]);
    });

    test('come sooner as the evening goes on, and at once into an empty sky', async ({ page }) => {
        const r = await page.evaluate(() => {
            const first = arrivalGap();
            homed = evening().goal - 1;
            const last = arrivalGap();
            homed = 0;
            arrivals = true;
            spawnTimer = 99;
            const h = evening().homes[0];
            addBird({ kind: h.kind, x: h.x, y: h.y });
            for (let i = 0; i < 60; i++) step(1 / 60);
            return [first > last, coming.length + birds.length];
        });
        expect(r).toEqual([true, 1]);
    });
});

test.describe('rain clouds', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page, 4); });

    test('a bird that flies into one loses its path, once', async ({ page }) => {
        const r = await page.evaluate(() => {
            const c = cloudsAt(time)[0];
            const b = addBird({ kind: 'stork', x: c.x - c.r - 1, y: c.y, heading: 0 });
            b.path = [{ x: c.x + 200, y: c.y }];
            grab(b.x, b.y);
            for (let i = 0; i < 30; i++) step(1 / 60);
            const lost = [b.path.length, drawing, b.x > c.x - c.r];
            lead(b, b.x, b.y - 150); // and can be led out again
            for (let i = 0; i < 10; i++) step(1 / 60);
            return [...lost, b.path.length];
        });
        expect(r).toEqual([0, null, true, 1]);
    });
});

test.describe('pausing', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); });

    test('P, the button, and leaving the window all pause; P goes on', async ({ page }) => {
        const now = () => page.evaluate(() => state);
        await page.keyboard.press('p');
        expect(await now()).toBe('paused');
        await page.keyboard.press('p');
        expect(await now()).toBe('playing');
        await page.locator('#btn-pause').click();
        expect(await now()).toBe('paused');
        await page.locator('#btn-start').click();
        expect(await now()).toBe('playing');
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await now()).toBe('paused');
    });

    test('nothing moves while paused', async ({ page }) => {
        await add(page, { kind: 'dove', x: 300, y: 240 });
        await page.keyboard.press('p');
        await advance(page, 1);
        expect(await page.evaluate(() => birds[0].x)).toBe(300);
    });

    test('P does nothing on the menu', async ({ page }) => {
        await page.reload();
        await page.keyboard.press('p');
        expect(await page.evaluate(() => state)).toBe('idle');
    });
});
