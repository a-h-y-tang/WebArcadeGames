/**
 * Plays one land by the rules, with three lives. Runs in the page. `luck` changes what
 * the whirlwind and the foxes do from then on. It only ever
 * fences plain oblongs off the edge it stands on: out, along, and back in. It picks
 * the biggest one the whirlwind cannot reach in time, and otherwise walks away from
 * the foxes.
 */
function botPlays([n, luck]) {
    autoRun = false;
    startGame(n);
    rngState += luck * 104729;
    let steps = 0;
    let deaths = 0;
    const WAYS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
    const nameOf = ([dx, dy]) => Object.keys(WAYS).find((k) => WAYS[k][0] === dx && WAYS[k][1] === dy);

    /** Takes one lattice step by tapping a key. False if the marker did not get there. */
    function go(way) {
        const [px, py, had] = [player.px, player.py, lives];
        press(nameOf(way));
        release(nameOf(way));
        for (let i = 0; i < 40 && state === 'running' && lives === had; i++) {
            stepGame(DT);
            steps++;
            if (player.px !== px || player.py !== py) return lives === had;
        }
        if (lives < had) deaths++;
        return false;
    }

    const foxGap = (x, y) => Math.min(99, ...foxes.map((f) => Math.hypot(f.px - x, f.py - y)));
    const windGap = (x, y) => pointNearSegment({ x: x * CELL, y: y * CELL }, whirlwind.p1, whirlwind.p2);

    /** The steps of an oblong, or null if it is no good. */
    function oblong(out, side, depth, width) {
        const back = [-out[0], -out[1]];
        let [x, y] = [player.px, player.py];
        const path = [];
        let gap = windGap(x, y);
        const take = (way) => {
            const [a, b] = flankClaimed(x, y, way[0], way[1]);
            if (a || b) return 'blocked';
            x += way[0]; y += way[1];
            path.push(way);
            gap = Math.min(gap, windGap(x, y));
            return isBoundaryPoint(x, y) ? 'home' : 'open';
        };
        let at = 'open';
        for (const [way, count] of [[out, depth], [side, width], [back, 70]]) {
            for (let i = 0; i < count && at === 'open'; i++) at = take(way);
        }
        if (at !== 'home' || path.length < 4) return null;
        const seconds = path.length / DRAW_FAST;
        if (gap < WIND_LEN * 0.5 + whirlwindSpeed() * seconds) return null;
        if (foxGap(x, y) < 6 + 11 * seconds * 0.5) return null;
        return { path, value: depth * width };
    }

    while (state === 'running' && steps < 120 * 60 * 15) {
        let best = null;
        for (const out of DIRS) {
            if (!canMove(...out) || !startsLine(...out)) continue;
            for (const side of DIRS.filter(([dx, dy]) => dx * out[0] + dy * out[1] === 0)) {
                for (let d = 1; d <= 14; d++) {
                    for (const w of [2, 4, 7, 10, 14, 20]) {
                        const o = oblong(out, side, d, w);
                        if (o && (!best || o.value > best.value)) best = o;
                    }
                }
            }
        }
        if (best) {
            for (const way of best.path) if (!go(way)) break;
            continue;
        }
        // Walk on, away from the foxes, and not to and fro.
        const ways = DIRS.filter(([dx, dy]) => isBorderEdge(player.px, player.py, dx, dy));
        // How near the foxes come to where each way leads, over the next ten steps.
        const worth = ([dx, dy]) => {
            let [x, y, near] = [player.px, player.py, 99];
            let way = [dx, dy];
            for (let i = 1; i <= 10 && way; i++) {
                x += way[0]; y += way[1];
                near = Math.min(near, foxGap(x, y) + i * 0.5);
                const from = way;
                way = DIRS.find((w) => isBorderEdge(x, y, ...w) && !(w[0] === -from[0] && w[1] === -from[1]));
            }
            return near + (dx === player.dirx && dy === player.diry ? 2 : 0);
        };
        ways.sort((a, b) => worth(b) - worth(a));
        if (!ways.length || !go(ways[0])) {
            if (state !== 'running') break;
            stepGame(DT);
            steps++;
        }
    }
    const cleared = state === 'levelclear' || won;
    return { state, cleared, deaths, lives, seconds: Math.round(steps / 120), percent: Math.round(claimedPercent()), score };
}

module.exports = { botPlays };
