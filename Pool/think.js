// 8-Ball Pool: how the computer picks a shot. Never touches the page.
//
//   error  how far its aim strays, in radians (one standard deviation)
//   tries  how many pots it plays out in its head first; a player with 0 takes
//          whichever looks easiest, scratch or no scratch
//
// It tries shots with a steady arm. Only the one it plays goes astray.

const WORTH = { win: 1000, lose: -1000, foul: -150, pot: 100 };
const NARROWEST = 0.25; // cosine of the thinnest cut it will look at
const SAFE_POWERS = [0.3, 0.55, 0.85];

/** Picks a shot for the side whose turn it is: { angle, power }. */
function chooseShot(world, match, { error, tries }, random = Math.random) {
    const due = mustHit(match, world, match.turn);
    const shot = (!match.broken && { angle: 0, power: 1 })
        || choosePot(world, match, due, error, tries)
        || chooseSafe(world, match, due, tries);
    return {
        angle: shot.angle + error * bell(random),
        power: clamp(shot.power * (1 + 3 * error * bell(random)), 0.08, 1),
    };
}

/** A random number about 0, mostly within 1 of it and never beyond 3. */
function bell(random) {
    let sum = 0;
    for (let i = 0; i < 3; i++) sum += random() * 2 - 1;
    return sum;
}

/** The best pot, or null if none is likely enough, or all come to grief. */
function choosePot(world, match, due, error, tries) {
    const pots = findPots(world, due).slice(0, Math.max(1, tries));
    if (!tries) return pots[0] || null;
    let best = null;
    let most = 0;
    for (const pot of pots) {
        const chance = Math.min(1, pot.margin / (2 * error + 1e-6));
        for (const more of [1, 1.35]) {
            const shot = { angle: pot.angle, power: Math.min(1, pot.power * more) };
            const end = tryOut(world, match, shot);
            const value = end.worth > 0 ? chance * end.worth : end.worth;
            if (value > most) {
                most = value;
                best = shot;
            }
        }
    }
    return best;
}

/**
 * Every straight pot of a ball that may be hit, easiest first:
 * { angle, power, margin }. The margin is how far the aim may stray.
 */
function findPots(world, due) {
    const cue = world.balls[0];
    const { live } = world;
    const pots = [];
    for (const ball of live) {
        if (!isLegal(due, ball.kind)) continue;
        for (const pocket of POCKETS) {
            const far = Math.hypot(pocket.x - ball.x, pocket.y - ball.y);
            const to = { x: (pocket.x - ball.x) / far, y: (pocket.y - ball.y) / far };
            const touch = { x: ball.x - to.x * 2 * R, y: ball.y - to.y * 2 * R }; // where the cue ball must meet it
            if (touch.x < PLAY.x0 + R || touch.x > PLAY.x1 - R || touch.y < PLAY.y0 + R || touch.y > PLAY.y1 - R) continue;
            const reach = Math.hypot(touch.x - cue.x, touch.y - cue.y);
            const cut = reach < 1 ? 1 : ((touch.x - cue.x) * to.x + (touch.y - cue.y) * to.y) / reach;
            if (cut < NARROWEST) continue;
            if (!isClear(live, cue, touch, [cue, ball]) || !isClear(live, ball, pocket, [cue, ball])) continue;
            // Enough speed to carry the ball half as far again as it must go.
            const push = Math.sqrt(2 * world.friction * 1.5 * far + 60 * 60) / cut;
            const speed = Math.sqrt(push * push + 2 * world.friction * reach);
            pots.push({
                angle: reach < 1 ? Math.atan2(to.y, to.x) : Math.atan2(touch.y - cue.y, touch.x - cue.x),
                power: Math.min(1, speed / MAX_SPEED),
                margin: world.pocket * 2 * R * cut / (Math.max(reach, 2 * R) * far),
            });
        }
    }
    return pots.sort((a, b) => b.margin - a.margin);
}

/** Whether a ball can go from one point to the other without touching any but the two named. */
function isClear(live, from, to, except) {
    const far = Math.hypot(to.x - from.x, to.y - from.y);
    if (!far) return true;
    const dx = (to.x - from.x) / far;
    const dy = (to.y - from.y) / far;
    return live.every((b) => {
        if (except.includes(b)) return true;
        const along = clamp((b.x - from.x) * dx + (b.y - from.y) * dy, 0, far);
        return Math.hypot(b.x - from.x - dx * along, b.y - from.y - dy * along) >= 2 * R;
    });
}

/** No pot is on: hit a legal ball and leave little, if need be off a cushion. */
function chooseSafe(world, match, due, tries) {
    const cue = world.balls[0];
    const shots = [];
    for (const b of world.live) {
        if (!isLegal(due, b.kind)) continue;
        const angle = Math.atan2(b.y - cue.y, b.x - cue.x);
        const width = Math.asin(Math.min(1, 2 * R / Math.hypot(b.x - cue.x, b.y - cue.y)));
        for (const part of [0, -0.6, 0.6]) {
            const at = angle + width * part;
            if (guideFor(world, at).ball === b.id) for (const power of SAFE_POWERS) shots.push({ angle: at, power });
        }
    }
    const fair = bestOf(world, match, tries ? shots : shots.slice(0, 3));
    if (fair && !fair.foul) return fair.shot;
    // Nothing straight, or all of it foul: look all round the table for a way off a cushion.
    const round = [];
    for (let i = 0; i < 120; i++) round.push({ angle: i / 120 * 2 * Math.PI, power: 0.6 });
    return bestOf(world, match, round).shot;
}

function bestOf(world, match, shots) {
    let best = null;
    for (const shot of shots) {
        const end = tryOut(world, match, shot);
        if (!best || end.worth > best.worth) best = { ...end, shot };
    }
    return best;
}

/** Plays a shot on a copy of the table: what came of it, and what it is worth. */
function tryOut(world, match, { angle, power }) {
    const table = world.copy();
    const after = { ...match };
    table.strike(angle, power);
    table.run();
    const verdict = judge(after, table, table.shot);
    const { foul, winner } = verdict;
    if (winner !== null) return { foul, worth: winner === match.turn ? WORTH.win : WORTH.lose };
    settleTable(table, after, verdict);
    // How easy the next pot is, for whoever plays it.
    const [next] = findPots(table, mustHit(after, table, after.turn));
    const ease = next ? Math.min(1, next.margin / 0.08) * 60 : 0;
    return { foul, worth: (foul ? WORTH.foul : 0) + (verdict.again ? WORTH.pot + ease : -ease) };
}
