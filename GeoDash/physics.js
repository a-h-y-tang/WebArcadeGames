// Leaped over a Wall: how a run moves. Nothing here draws, sounds or reads the clock, so the
// tests can play a level through without a page.

const TICKS_PER_SECOND = 120;
const SLICES = 4; // each tick is worked out in this many parts, so nothing thin is passed through
const SLICE = 1 / TICKS_PER_SECOND / SLICES;

const PRESS_MEMORY = Math.round(0.2 * TICKS_PER_SECOND); // ticks for which an early press still counts
const SAFE_AFTER_START = 0.5;
const ORB_REACH = 60;
const COIN_REACH = 45;

/** A run at the start of a course, or at a checkpoint that save() gave. */
function startRun(level, course, from = null) {
    const run = {
        level, course,
        scroll: 0, y: GROUND_Y - PLAYER_SIZE, vy: 0,
        mode: level.seq[0], up: true, pace: 1, time: 0, // `up` is false while the way down is up
        ...from,
        grounded: false,
        memory: 0,          // ticks left in which the last press still counts
        safe: SAFE_AFTER_START,
        orb: -1,            // the last orb used
        near: 0,            // solids before this one have gone by
        gate: 0, checkpoint: 0,
        coins: new Set(from ? from.coins : []),
        over: null,         // 'hurt' or 'goal'
        events: [],
    };
    const x = run.scroll + PLAYER_X + PLAYER_SIZE / 2;
    while (run.gate < course.gates.length && course.gates[run.gate].at <= x) run.gate++;
    while (run.checkpoint < course.checkpoints.length && course.checkpoints[run.checkpoint].x <= x) run.checkpoint++;
    return run;
}

/** All that is needed to carry on from here later. */
const save = ({ scroll, y, vy, mode, up, pace, time, coins }) => ({ scroll, y, vy, mode, up, pace, time, coins: [...coins] });

/** The run as it will be when it starts again from one of the course's checkpoints. */
const saveAt = (run, place) => ({
    ...save(run), scroll: place.x - PLAYER_X, y: place.y, vy: 0, mode: place.mode, up: place.up,
});

const press = (run) => { run.memory = PRESS_MEMORY; };

/** What the runner touches: null, or { kind, y } with kind 'floor', 'ceiling', 'edge', 'hurt' or 'goal'. */
function touching(run) {
    const { course, y, vy, mode, up } = run;
    const x = run.scroll + PLAYER_X;
    if (course.goal.x <= x + PLAYER_SIZE) return { kind: 'goal' };

    while (run.near < course.solids.length && course.solids[run.near].right < x - 100) run.near++;
    for (let i = run.near; i < course.solids.length; i++) {
        const s = course.solids[i];
        if (s.left > x + PLAYER_SIZE) break;
        if (s.type === 'wheel') {
            const dx = x + 20 - s.x, dy = y + 20 - s.y, reach = s.r - 4;
            if (dx * dx + dy * dy < reach * reach) return { kind: 'hurt' };
        } else if (s.type === 'thorn') {
            if (x + 26 <= s.x || x - 26 >= s.x) continue;
            if (s.up ? y + PLAYER_SIZE > s.y - 34 && y < s.y : y < s.y + 34 && y + PLAYER_SIZE > s.y) return { kind: 'hurt' };
        } else {
            if (x + 38 < s.x || x + 2 > s.x + s.w) continue;
            const block = blockAt(s, run.time);
            if (y + PLAYER_SIZE < block.y || y > block.y + block.h) continue;
            const was = y - vy * 0.02;
            const fromAbove = was + PLAYER_SIZE <= block.y + 15;
            const fromBelow = was >= block.y + block.h - 15;
            if (mode === 'wind') {
                if (vy >= 0 && fromAbove) return { kind: 'floor', y: block.y - PLAYER_SIZE };
                if (vy <= 0 && fromBelow) return { kind: 'ceiling', y: block.y + block.h };
            } else if (mode !== 'lightning') {
                if (up && fromAbove) return { kind: 'floor', y: block.y - PLAYER_SIZE };
                if (!up && fromBelow) return { kind: 'floor', y: block.y + block.h };
            }
            if (y + 38 < block.y || y + 2 > block.y + block.h) continue; // no more than a graze
            return { kind: 'hurt' };
        }
    }

    if (mode === 'lightning') {
        for (const t of course.tunnels) {
            if (t.x >= x + PLAYER_SIZE) break;
            if (t.end <= x) continue;
            const middle = tunnelMiddle(course.nodes, Math.max(t.x, Math.min(t.end, x + 20)));
            if (y < middle - t.space || y + PLAYER_SIZE > middle + t.space) return { kind: 'hurt' };
        }
    }

    const top = y <= CEILING_Y, bottom = y + PLAYER_SIZE >= GROUND_Y;
    if (!top && !bottom) return null;
    const edge = top ? CEILING_Y : GROUND_Y - PLAYER_SIZE;
    if (mode === 'lightning') return { kind: 'hurt' };
    if (mode === 'wind') return { kind: top ? 'ceiling' : 'floor', y: edge };
    return { kind: mode !== 'cloud' && top !== up ? 'floor' : 'edge', y: edge };
}

/** Uses the press in hand, if the mode has a use for it now. */
function usePress(run) {
    const { level, course } = run;
    const down = run.up ? 1 : -1;
    if (run.mode === 'cloud') {
        run.vy = level.jump * 0.85 * down;
        run.events.push({ type: 'leap' });
        run.memory = 0;
    } else if (run.mode === 'hail') {
        if (!run.grounded) return;
        run.up = !run.up;
        run.grounded = false;
        run.vy = -800 * down;
        run.events.push({ type: 'leap' });
        run.memory = 0;
    } else if (run.mode === 'run') {
        const x = run.scroll + PLAYER_X + 20;
        const orb = course.orbs.findIndex((o, i) => i > run.orb && Math.abs(o.x - x) < ORB_REACH && Math.abs(o.y - run.y - 20) < ORB_REACH);
        if (orb < 0) return;
        run.orb = orb;
        run.vy = level.jump * 1.05 * down;
        run.grounded = false;
        run.events.push({ type: 'orb', x: course.orbs[orb].x, y: course.orbs[orb].y });
        run.memory = 0;
    }
}

/** How each mode moves through one slice of a tick, before anything is touched. */
function move(run, holding) {
    const { level } = run;
    const down = run.up ? 1 : -1;
    if (run.mode === 'lightning') {
        run.y += level.speed * run.pace * (holding ? -1 : 1) * down * SLICE;
    } else {
        const pull = { run: level.grav, hail: level.grav * 5, cloud: level.grav * 1.5, wind: holding ? -2100 : 2100 }[run.mode];
        const limit = { run: Infinity, hail: 2500, cloud: 1500, wind: 500 }[run.mode];
        run.vy = Math.max(-limit, Math.min(limit, run.vy + pull * down * SLICE));
        run.y += run.vy * SLICE;
    }
    const inside = Math.max(CEILING_Y, Math.min(GROUND_Y - PLAYER_SIZE, run.y));
    if (inside !== run.y) { run.y = inside; run.vy = 0; }
}

/** Passes gates and checkpoints, and catches coins. */
function pickUp(run) {
    const { course, events } = run;
    const x = run.scroll + PLAYER_X + 20;
    while (run.gate < course.gates.length && course.gates[run.gate].at <= x) {
        const gate = course.gates[run.gate++];
        if (gate.kind === 'mode') {
            run.mode = gate.mode;
            run.up = true;
            // Lightning never rests on the ground, so there is a moment to leave it.
            if (gate.mode === 'lightning') run.safe = Math.max(run.safe, SAFE_AFTER_START);
        } else if (gate.kind === 'pace') {
            run.pace = gate.pace;
        } else {
            run.up = !run.up;
            run.vy = 0;
        }
        events.push({ type: 'gate', gate });
    }
    while (run.checkpoint < course.checkpoints.length && course.checkpoints[run.checkpoint].x <= x) {
        events.push({ type: 'checkpoint', place: course.checkpoints[run.checkpoint++] });
    }
    for (const coin of course.coins) {
        if (run.coins.has(coin.id) || Math.abs(coin.x - x) >= COIN_REACH || Math.abs(coin.y - run.y - 20) >= COIN_REACH) continue;
        run.coins.add(coin.id);
        events.push({ type: 'coin' });
    }
}

/** Moves the run on by one tick. Fills run.events with what happened, for sounds and sparks. */
function tick(run, holding) {
    run.events.length = 0;
    if (run.over) return;
    run.safe = Math.max(0, run.safe - 1 / TICKS_PER_SECOND);
    if (run.memory > 0) { usePress(run); if (run.memory > 0) run.memory--; }

    for (let i = 0; i < SLICES; i++) {
        run.scroll += run.level.speed * run.pace * SLICE;
        run.time += SLICE;
        move(run, holding);
        pickUp(run);
        const touch = touching(run);
        run.grounded = !!touch && touch.kind === 'floor';
        if (!touch) continue;
        if (touch.kind === 'goal') { run.over = 'goal'; return; }
        if (touch.kind === 'hurt') {
            if (run.safe > 0) continue;
            run.over = 'hurt';
            return;
        }
        run.y = touch.y;
        run.vy = 0;
        if (run.mode === 'run' && run.grounded && (holding || run.memory > 0)) {
            run.vy = run.level.jump * (run.up ? 1 : -1);
            run.grounded = false;
            run.memory = 0;
            run.events.push({ type: 'leap' });
        }
    }
}

/** How far along the course the run is, from 0 to 100. It is 100 only at the goal. */
const percent = (run) => (run.over === 'goal' ? 100 : Math.max(0, Math.min(99, Math.floor(100 * run.scroll / run.course.length))));
