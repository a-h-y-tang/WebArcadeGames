// A builder that plays a coast by the same rules as a person: it walks the land, steps
// out, turns twice and comes back. It works out where the waves will be for `foresight`
// ticks after it leaves the land, and trusts to luck beyond that.

const installBot = (page) => page.evaluate(() => {
    /** What a walk would claim, or -1 if it is seen to end in a wave. */
    function tryWalk(path, foresight) {
        const real = grid;
        grid = real.map((row) => row.slice());
        const clones = waves.map((w) => ({ ...w }));
        let out = 0;
        let bank = 0;
        let gain = -1;
        for (const [x, y] of path) {
            if (grid[y][x] === TILE.BANK) break;
            if (grid[y][x] === TILE.SEA) {
                if (out < foresight && clones.some((w) => w.x === x && w.y === y)) break;
                grid[y][x] = TILE.BANK;
                bank++;
            } else if (bank) {
                gain = bank + cutOff(clones).length;
                break;
            }
            if (bank) out++;
            let broken = false;
            for (const w of clones) if (moveWave(w)) broken = true;
            if (broken && out <= foresight) break;
        }
        grid = real;
        return gain;
    }

    /** Every land cell the builder can walk to, with the way there. */
    function walks() {
        const from = new Map([[player.y * COLS + player.x, null]]);
        const queue = [[player.x, player.y]];
        for (const [x, y] of queue) {
            for (const [dx, dy] of Object.values(WAYS)) {
                const key = (y + dy) * COLS + x + dx;
                if (cell(x + dx, y + dy) !== TILE.LAND || !inBounds(x + dx, y + dy) || from.has(key)) continue;
                from.set(key, [x, y]);
                queue.push([x + dx, y + dy]);
            }
        }
        const wayTo = ([x, y]) => {
            const path = [];
            for (let at = [x, y]; at; at = from.get(at[1] * COLS + at[0])) path.unshift(at);
            return path.slice(1);
        };
        return { cells: queue, wayTo };
    }

    window.playCoast = ({ foresight, seed, tries = 160, limit = 20000 }) => {
        let n = seed;
        const random = () => { n = (n * 1103515245 + 12345) % 2147483648; return n / 2147483648; };
        const upTo = (k) => Math.floor(random() * k);
        const ways = Object.values(WAYS);
        let clock = 0;
        const began = coast;
        while (state === 'running' && clock < limit) {
            const { cells, wayTo } = walks();
            const shores = cells.flatMap(([x, y]) => ways.filter(([dx, dy]) => cell(x + dx, y + dy) === TILE.SEA).map((way) => ({ at: [x, y], way })));
            let best = { worth: 0, path: null };
            for (let i = 0; i < tries; i++) {
                const { at, way } = shores[upTo(shores.length)];
                const side = ways.filter(([dx]) => (dx === 0) !== (way[0] === 0))[upTo(2)];
                const path = wayTo(at);
                let [x, y] = at;
                const legs = [[way, 1 + upTo(16)], [side, 1 + upTo(16)], [[-way[0], -way[1]], 40]];
                let home = false;
                for (const [[dx, dy], length] of legs) {
                    for (let k = 0; k < length && !home; k++) {
                        x += dx;
                        y += dy;
                        path.push([x, y]);
                        home = cell(x, y) === TILE.LAND;
                    }
                }
                const gain = tryWalk(path, foresight);
                const worth = gain / (path.length + 12);
                if (gain > 0 && worth > best.worth) best = { worth, path };
            }
            const before = lives;
            for (const [x, y] of best.path || [[player.x, player.y]]) {
                const way = ways.find(([dx, dy]) => player.x + dx === x && player.y + dy === y);
                heading = way || null;
                turns = [];
                tick();
                clock++;
                if (state !== 'running' || lives < before) break;
            }
            heading = null;
        }
        return { cleared: coastIsClear(), coast: began, lives, score, seconds: Math.round(clock * TICK) };
    };
});

module.exports = { installBot };
