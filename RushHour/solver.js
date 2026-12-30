// Little Ships: the search behind the hints. Nothing here touches the page.

/**
 * The fewest moves that bring the lead ship to the gate, as [{ id, by }], or null
 * if none do. It looks at every position one move away, then two, and so on. A
 * position is where each ship stands on its own line, packed into one number.
 */
function shortestWay(ships) {
    const lead = ships.findIndex((s) => s.id === LEAD);
    const goal = SIZE - ships[lead].len;
    const places = ships.map((_, i) => SIZE ** i);      // 6 to the 13th is well inside a safe integer
    const lines = ships.map((s) => (s.across ? [s.r * SIZE, 1] : [s.c, SIZE]));     // [first square, step]
    const placeOf = (key, i) => Math.floor(key / places[i]) % SIZE;

    const start = ships.reduce((sum, s, i) => sum + (s.across ? s.c : s.r) * places[i], 0);
    const cameFrom = new Map([[start, null]]);
    const queue = [start];      // it grows as it is read
    const water = new Uint8Array(SIZE * SIZE);

    for (const key of queue) {
        if (placeOf(key, lead) === goal) return wayTo(key);
        water.fill(1);
        ships.forEach(({ len }, i) => {
            const [first, step] = lines[i];
            const at = placeOf(key, i);
            for (let n = at; n < at + len; n++) water[first + n * step] = 0;
        });
        ships.forEach(({ len }, i) => {
            const [first, step] = lines[i];
            const at = placeOf(key, i);
            for (let to = at - 1; to >= 0 && water[first + to * step]; to--) visit(key, key + (to - at) * places[i]);
            for (let to = at + 1; to + len <= SIZE && water[first + (to + len - 1) * step]; to++) visit(key, key + (to - at) * places[i]);
        });
    }
    return null;

    function visit(from, key) {
        if (cameFrom.has(key)) return;
        cameFrom.set(key, from);
        queue.push(key);
    }

    function wayTo(end) {
        const way = [];
        for (let key = end; cameFrom.get(key) !== null; key = cameFrom.get(key)) {
            const from = cameFrom.get(key);
            const i = ships.findIndex((_, n) => placeOf(key, n) !== placeOf(from, n));
            way.unshift({ id: ships[i].id, by: placeOf(key, i) - placeOf(from, i) });
        }
        return way;
    }
}

/**
 * The move to hint at, as { id, by }. Sliding the ship that has just moved a bit
 * further, or back, costs nothing, so each place it could stop is looked at too.
 */
function bestMove(board) {
    const { ships, moves } = board;
    const way = shortestWay(ships);
    let best = way[0];      // there is always a way: any move can be made backwards
    let fewest = way.length;
    const last = moves.at(-1);
    if (!last) return best;
    const [back, on] = roomFor(ships, ships.find(({ id }) => id === last.id));
    for (let by = -back; by <= on; by++) {
        if (by === 0) continue;
        const moved = ships.map((ship) => ({ ...ship }));
        shift(moved, last.id, by);
        const more = shortestWay(moved).length - (by === -last.by ? 1 : 0);     // back where it began: one move fewer
        if (more < fewest) {
            fewest = more;
            best = { id: last.id, by };
        }
    }
    return best;
}
