// The balls, the rules and the computer's thinking, without the page around them.
const { test, expect } = require('@playwright/test');
const { open, lay, potShot, settle, startDuo } = require('./helpers');

test.beforeEach(async ({ page }) => {
    await open(page);
    await startDuo(page);
});
test.afterEach(({ page }) => expect(page.gameErrors).toEqual([]));

const now = (page) => page.evaluate(() => ({
    state: game.state, turn: game.match.turn, groups: game.match.groups, foul: game.foul, winner: game.winner, message: messageText(),
}));
const ball = (page, id) => page.evaluate((i) => ({ ...game.world.balls[i] }), id);
const shoot = async (page, angle, power) => {
    await page.evaluate(([a, p]) => shoot(a, p), [angle, power]);
    await settle(page);
};

test.describe('the rack', () => {
    test('holds the cue ball, seven solids, seven stripes and the 8', async ({ page }) => {
        const kinds = await page.evaluate(() => game.world.balls.map((b) => b.kind));
        expect(kinds).toHaveLength(16);
        expect(kinds[0]).toBe('cue');
        expect(kinds[8]).toBe('eight');
        expect(kinds.filter((k) => k === 'solid')).toHaveLength(7);
        expect(kinds.filter((k) => k === 'stripe')).toHaveLength(7);
    });

    test('has the cue ball on the head spot, the 8 in the middle and no overlaps, however it is jostled', async ({ page }) => {
        const r = await page.evaluate(() => {
            const gaps = [];
            for (let n = 0; n < 200; n++) {
                const { balls } = new World(ROOMS[0]).rack();
                for (const a of balls) for (const b of balls) if (a.id < b.id) gaps.push(Math.hypot(a.x - b.x, a.y - b.y));
            }
            const { balls } = game.world;
            return { least: Math.min(...gaps) - 2 * R, cue: [balls[0].x, balls[0].y], eight: balls[8].y };
        });
        expect(r.least).toBeGreaterThan(0);
        expect(r.cue).toEqual([220, 220]);
        expect(Math.abs(r.eight - 220)).toBeLessThan(1);
    });

    test('no two breaks are the same', async ({ page }) => {
        const ends = await page.evaluate(() => [1, 2].map(() => {
            const world = new World(ROOMS[0]).rack();
            world.strike(0, 1);
            world.run();
            return JSON.stringify(world.save());
        }));
        expect(ends[0]).not.toBe(ends[1]);
    });
});

test.describe('the balls', () => {
    test('the same shot gives the same table at any frame rate', async ({ page }) => {
        const ends = await page.evaluate(() => [1 / 30, 1 / 60, 1 / 144].map((dt) => {
            game.world.load(new World(DUO).rack(() => 0.3).save());
            Object.assign(game.match, newMatch());
            nextTurn();
            shoot(0.03, 1);
            for (let i = 0; i < 5000 && game.state === 'rolling'; i++) advance(dt);
            return JSON.stringify(game.world.save());
        }));
        expect(ends[1]).toBe(ends[0]);
        expect(ends[2]).toBe(ends[0]);
    });

    test('a hard break stays on the table and leaves nothing overlapping', async ({ page }) => {
        const r = await page.evaluate(() => {
            let out = 0;
            let least = Infinity;
            for (let n = 0; n < 12; n++) {
                const world = new World(ROOMS[n]).rack();
                world.strike((n - 6) / 60, 1);
                while (world.moving) {
                    world.tick();
                    for (const b of world.live) {
                        if (b.x < PLAY.x0 + R - 0.5 || b.x > PLAY.x1 - R + 0.5 || b.y < PLAY.y0 + R - 0.5 || b.y > PLAY.y1 - R + 0.5) out++;
                    }
                }
                for (const a of world.live) for (const b of world.live) if (a.id < b.id) least = Math.min(least, Math.hypot(a.x - b.x, a.y - b.y));
            }
            return { out, least };
        });
        expect(r.out).toBe(0);
        expect(r.least).toBeGreaterThan(19.5);
    });

    test('a ball bounces off a cushion, slows down and stops', async ({ page }) => {
        await lay(page, { 0: [300, 220], 1: [700, 60] });
        await shoot(page, Math.PI, 0.5);
        const cue = await ball(page, 0);
        expect(cue.x).toBeGreaterThan(100);
        expect([cue.vx, cue.vy]).toEqual([0, 0]);
    });

    test('a slower cloth stops a ball sooner', async ({ page }) => {
        const [fast, slow] = await page.evaluate(() => [100, 300].map((friction) => {
            const world = new World({ friction, pocket: 19 });
            for (const b of world.balls) b.potted = b.id > 0;
            Object.assign(world.balls[0], { x: 100, y: 220 });
            world.strike(0, 0.25);
            world.run();
            return world.balls[0].x;
        }));
        expect(fast).toBeGreaterThan(slow + 100);
    });

    test('the guide says exactly where the cue ball and the ball it hits will go', async ({ page }) => {
        const guide = await page.evaluate(() => {
            const world = new World(DUO);
            for (const b of world.balls) b.potted = b.id > 1;
            Object.assign(world.balls[0], { x: 200, y: 220 });
            Object.assign(world.balls[1], { x: 400, y: 230 });
            return guideFor(world, 0);
        });
        expect(guide.ball).toBe(1);
        expect(guide.x).toBeCloseTo(400 - Math.sqrt(300), 6); // 20 apart when they touch, 10 of it sideways
        expect(guide.y).toBeCloseTo(220, 6);
        expect(guide.line.y).toBeCloseTo(0.5, 6);
    });
});

test.describe('the rules', () => {
    test('the first ball down gives out the groups and another shot', async ({ page }) => {
        await potShot(page, 1, { groups: [null, null] });
        expect(await now(page)).toMatchObject({ groups: ['solid', 'stripe'], turn: 0, foul: false });
        await potShot(page, 9, { groups: [null, null], turn: 1 });
        expect(await now(page)).toMatchObject({ groups: ['solid', 'stripe'], turn: 1 });
    });

    test('one of your own down earns another shot; one of theirs does not', async ({ page }) => {
        await potShot(page, 1, { others: { 2: [60, 60] } });
        expect(await now(page)).toMatchObject({ turn: 0, foul: false });
        await potShot(page, 9, { others: { 2: [60, 60] } });
        expect(await now(page)).toMatchObject({ turn: 1, foul: true });
    });

    test('a hit without a pot passes the turn', async ({ page }) => {
        await lay(page, { 0: [200, 220], 1: [400, 220] });
        await shoot(page, 0, 0.4);
        expect(await now(page)).toMatchObject({ turn: 1, foul: false, message: expect.stringContaining('Player 2') });
    });

    test('the wrong ball first is a foul', async ({ page }) => {
        await lay(page, { 0: [200, 220], 1: [60, 60], 9: [400, 220] });
        await shoot(page, 0, 0.4);
        expect(await now(page)).toMatchObject({ turn: 1, foul: true, message: expect.stringMatching(/wrong ball/i) });
    });

    test('hitting nothing is a foul', async ({ page }) => {
        await lay(page, { 0: [200, 350], 1: [400, 100] });
        await shoot(page, 0, 0.15);
        expect(await now(page)).toMatchObject({ turn: 1, foul: true, message: expect.stringMatching(/no ball/i) });
    });

    test('the cue ball down is a foul, and it comes back clear of the others', async ({ page }) => {
        await lay(page, { 0: [100, 100], 1: [220, 220], 2: [230, 240] });
        await shoot(page, -3 * Math.PI / 4, 0.5);
        expect(await now(page)).toMatchObject({ turn: 1, foul: true, message: expect.stringMatching(/cue ball/i) });
        const cue = await ball(page, 0);
        expect(cue.potted).toBe(false);
        for (const id of [1, 2]) {
            const b = await ball(page, id);
            expect(Math.hypot(b.x - cue.x, b.y - cue.y)).toBeGreaterThan(20);
        }
    });

    test('the 8 wins once your group is clear', async ({ page }) => {
        await potShot(page, 8, { others: { 9: [60, 60] } });
        expect(await now(page)).toMatchObject({ state: 'over', winner: 0 });
    });

    test('player 2 can win too', async ({ page }) => {
        await potShot(page, 8, { turn: 1, others: { 1: [60, 60] } });
        expect(await now(page)).toMatchObject({ state: 'over', winner: 1 });
    });

    test('the 8 too early loses', async ({ page }) => {
        await potShot(page, 8, { others: { 1: [60, 60] } });
        expect(await now(page)).toMatchObject({ state: 'over', winner: 1 });
        await page.evaluate(() => startMatch());
        await potShot(page, 8, { groups: [null, null], others: { 1: [60, 60] } });
        expect(await now(page)).toMatchObject({ state: 'over', winner: 1 });
    });

    test('the 8 with the cue ball loses', async ({ page }) => {
        const r = await page.evaluate(() => {
            const world = new World(DUO).rack();
            for (const b of world.balls) b.potted = b.kind !== 'stripe';
            return judge({ groups: ['solid', 'stripe'], turn: 0, broken: true }, world, { first: 8, potted: [8, 0] });
        });
        expect(r.winner).toBe(1);
    });

    test('the 8 down on the break is only put back', async ({ page }) => {
        await potShot(page, 8, { groups: [null, null], broken: false, others: { 1: [60, 60], 2: [560, 220] } });
        expect(await now(page)).toMatchObject({ state: 'aiming', winner: null });
        const eight = await ball(page, 8);
        expect(eight.potted).toBe(false);
        expect(Math.hypot(eight.x - 560, eight.y - 220)).toBeGreaterThan(20);
        expect(Math.hypot(eight.x - 560, eight.y - 220)).toBeLessThan(40);
    });
});

test.describe('the computer', () => {
    /** What the best player of the twelve, with a perfect cue arm, would do here. */
    const think = (page) => page.evaluate(() => {
        const skill = { ...ROOMS[11].skill, error: 0 };
        const shot = chooseShot(game.world, game.match, skill);
        const world = game.world.copy();
        world.strike(shot.angle, shot.power);
        world.run();
        return { ...judge(game.match, world, world.shot), potted: world.shot.potted };
    });

    test('takes an easy pot', async ({ page }) => {
        await lay(page, { 0: [500, 300], 1: [680, 330], 9: [300, 100] });
        expect(await think(page)).toMatchObject({ foul: '', potted: [1] });
    });

    test('pots the 8 to win, and not before', async ({ page }) => {
        await lay(page, { 0: [500, 300], 8: [680, 330], 9: [300, 100] });
        expect((await think(page)).winner).toBe(0);
        await lay(page, { 0: [500, 300], 8: [680, 330], 1: [300, 100] });
        expect((await think(page)).winner).toBeNull();
    });

    test('gets out of a snooker off a cushion', async ({ page }) => {
        await lay(page, { 0: [100, 220], 9: [130, 220], 10: [130, 242], 11: [130, 198], 1: [600, 220] });
        expect((await think(page)).foul).toBe('');
    });

    test('always has a shot, and a table played by two computers comes to an end', async ({ page }) => {
        test.setTimeout(60_000);
        const shots = await page.evaluate(() => [0, 6, 11].map((n) => {
            const world = new World(ROOMS[n]).rack();
            const match = newMatch();
            for (let i = 1; i <= 400; i++) {
                const shot = chooseShot(world, match, ROOMS[n].skill);
                if (!Number.isFinite(shot.angle) || !(shot.power > 0 && shot.power <= 1)) return -1;
                world.strike(shot.angle, shot.power);
                world.run();
                const verdict = judge(match, world, world.shot);
                if (verdict.winner !== null) return i;
                settleTable(world, match, verdict);
            }
            return Infinity;
        }));
        for (const n of shots) {
            expect(n).toBeGreaterThan(0);
            expect(n).toBeLessThan(400);
        }
    });
});
