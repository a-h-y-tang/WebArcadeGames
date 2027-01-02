// The levels and the way a run moves, without a page.
const { test, expect } = require('@playwright/test');
const R = require('./solver');

const { LEVELS, buildCourse, startRun, tick, press } = R;
const flat = (mode, extra = {}) => {
    const level = { ...LEVELS[0], seq: [mode], ...extra };
    const course = { solids: [], tunnels: [], nodes: [{ x: 0, y: 360 }, { x: 1e6, y: 360 }], orbs: [], gates: [], checkpoints: [], coins: [], goal: { x: 1e5, y: 360 }, length: 1e5 - 300 };
    return startRun(level, course);
};
const run = (r, seconds, holding = false) => { for (let i = 0; i < seconds * 120 && !r.over; i++) tick(r, holding); return r; };

test.describe('the levels', () => {
    test('there are a hundred from Psalm 18, in verse order, and ten hidden from Habakkuk 3', () => {
        expect(LEVELS).toHaveLength(110);
        const verses = LEVELS.slice(0, 100).map((l) => Number(l.ref.match(/^Psalm 18:(\d+)$/)[1]));
        expect(verses).toEqual([...verses].sort((a, b) => a - b));
        expect(LEVELS.slice(100).every((l) => l.secret && /^Habakkuk 3:\d+$/.test(l.ref))).toBe(true);
        expect(new Set(LEVELS.map((l) => l.name)).size).toBe(110);
    });

    test('a level is the same course every time, and no two are alike', () => {
        expect(buildCourse(LEVELS[41])).toEqual(buildCourse(LEVELS[41]));
        expect(buildCourse(LEVELS[41]).solids).not.toEqual(buildCourse(LEVELS[46]).solids);
    });

    test('nothing stands on top of a checkpoint', () => {
        for (const level of LEVELS) {
            const course = buildCourse(level);
            expect(course.checkpoints).toHaveLength(level.seq.length);
            for (const c of course.checkpoints) expect(course.solids.filter((s) => Math.abs(s.x - c.x) < 400)).toEqual([]);
        }
    });

    // The heart of it. The old courses were drawn by chance on every load, and about one in sixteen beat this solver.
    for (let first = 0; first < 110; first += 10) {
        test(`levels ${first + 1} to ${first + 10} can be cleared with every coin, and from every checkpoint`, () => {
            test.setTimeout(60_000);
            for (const level of LEVELS.slice(first, first + 10)) {
                // Two paces, as what is easy at one can fall between the beats of the other.
                const faults = [8, 10, 12, 15, 18].reduce((all, pace) => (all.includes(null) ? all : [...all, R.faultIn(level, { pace })]), []);
                expect(faults, `level ${level.index + 1}`).toContain(null);
            }
        });
    }
});

test.describe('the run', () => {
    test('leaps from the ground, and only from the ground', () => {
        const r = run(flat('run'), 0.1);
        press(r);
        tick(r, false);
        expect(r.vy).toBeLessThan(0);
        run(r, 0.3);
        const falling = r.vy;
        r.memory = 1;
        tick(r, false);
        expect(r.vy).toBeGreaterThan(falling);
    });

    test('a press just before landing still counts', () => {
        const r = run(flat('run'), 0.1);
        press(r);
        tick(r, false);
        while (r.y < 540 || r.vy < 0) tick(r, false);
        press(r);
        let leaps = 0;
        for (let i = 0; i < 30; i++) { tick(r, false); leaps += r.events.filter((e) => e.type === 'leap').length; }
        expect(leaps).toBe(1);
    });

    test('wind rises while held, cloud puffs in the air, hail falls the other way', () => {
        const wind = run(flat('wind'), 0.5, true);
        expect(wind.y).toBeLessThan(500);
        const cloud = run(flat('cloud'), 0.1);
        for (let i = 0; i < 3; i++) { press(cloud); run(cloud, 0.1); }
        expect(cloud.y).toBeLessThan(450);
        const hail = run(flat('hail'), 0.1);
        press(hail);
        run(hail, 0.6);
        expect(hail.up).toBe(false);
        expect(hail.y).toBe(R.CEILING_Y);
    });

    test('hail pressed a moment before it lands turns when it lands', () => {
        const r = run(flat('hail'), 0.1);
        press(r);
        while (r.y > 200) tick(r, false);
        press(r);
        run(r, 0.5);
        expect(r.up).toBe(true);
    });

    test('lightning is hurt by the ground, but not in its first moment', () => {
        const r = run(flat('lightning'), 0.4);
        expect(r.over).toBe(null);
        expect(run(r, 0.3).over).toBe('hurt');
    });

    test('a gate into lightning gives a moment to leave the ground', () => {
        const r = flat('run');
        r.course.gates.push({ kind: 'mode', mode: 'lightning', x: 1045, at: 1000 });
        while (r.mode === 'run') tick(r, false);
        run(r, 0.3);
        expect(r.over).toBe(null);
        expect(run(r, 0.3).over).toBe('hurt');
    });

    test('a coin is caught once', () => {
        const r = flat('run');
        r.course.coins.push({ x: 600, y: 600, id: 0 });
        let caught = 0;
        for (let i = 0; i < 240; i++) { tick(r, false); caught += r.events.filter((e) => e.type === 'coin').length; }
        expect(caught).toBe(1);
        expect(r.coins.size).toBe(1);
    });

    test('a run goes the same way each time it is given the same presses', () => {
        const level = LEVELS[60], course = buildCourse(level);
        const way = R.solve(course, startRun(level, course), { until: 9000 });
        const ends = [1, 2].map(() => R.replay(startRun(level, course), way));
        expect(ends[0].y).toBe(ends[1].y);
        expect(ends[0].scroll).toBe(ends[1].scroll);
    });

    test('the goal is 100%, and nothing short of it is', () => {
        const r = flat('run');
        r.scroll = r.course.length - 1;
        expect(R.percent(r)).toBe(99);
        run(r, 1);
        expect(r.over).toBe('goal');
        expect(R.percent(r)).toBe(100);
    });
});
