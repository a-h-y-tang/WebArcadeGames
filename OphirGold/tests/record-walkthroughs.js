// Finds a way to clear a mine without losing a life, badgers and all, and writes it to
// walkthroughs.json for mines.spec.js to play back. Needed after a change to a layout,
// a speed or a rule:
//
//   node OphirGold/tests/record-walkthroughs.js          every mine
//   node OphirGold/tests/record-walkthroughs.js 3 7      only these
//
// It plays the real game.js by beam search: of all the games it has going, it keeps the
// most promising ones at each moment and tries every move from there.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const OUT = path.join(__dirname, 'walkthroughs.json');
const source = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

/* eslint-disable no-undef -- search() runs inside the game */
function search(mine, width) {
    const MOVES = { l: 'left', r: 'right', u: 'up', d: 'down' };
    const SLOT = 10; // steps; games are compared with others at about the same time
    const copy = (o) => ({ ...o, move: o.move && { ...o.move } });
    const save = () => ({
        player: copy(player), guards: guards.map(copy), holes: holes.map((h) => ({ ...h })),
        grid: grid.map((row) => [...row]), goldLeft, mineTime,
    });
    const load = (s) => {
        player = copy(s.player);
        guards = s.guards.map(copy);
        holes = s.holes.map((h) => ({ ...h }));
        grid = s.grid.map((row) => [...row]);
        ({ goldLeft, mineTime } = s);
        state = 'running';
    };

    startGame(mine - 1);

    // How far it is from everywhere to each piece of gold and to the top, digging allowed.
    const id = (c, r) => r * COLS + c;
    const ways = (c, r) => (isBlocking(c, r)
        ? [[c, r + 1]].filter(([x, y]) => !isBlocking(x, y))
        : [...neighbors(c, r), ...[-1, 1].filter((d) => canDig(c, r, d)).map((d) => [c + d, r + 1, 4])]);
    const distances = (targets) => {
        const back = Array.from({ length: COLS * ROWS }, () => []);
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) for (const [x, y, cost = 1] of ways(c, r)) back[id(x, y)].push([id(c, r), cost]);
        }
        const dist = new Array(COLS * ROWS).fill(Infinity);
        const queue = targets.map(([c, r]) => [0, id(c, r)]);
        while (queue.length) {
            queue.sort((a, b) => a[0] - b[0]);
            const [d, cell] = queue.shift();
            if (d >= dist[cell]) continue;
            dist[cell] = d;
            for (const [from, cost] of back[cell]) if (d + cost < dist[from]) queue.push([d + cost, from]);
        }
        return dist;
    };
    const gold = [];
    grid.forEach((row, r) => row.forEach((t, c) => { if (t === '$') gold.push([c, r]); }));
    const toGold = gold.map((g) => distances([g]));
    const all = goldLeft;
    goldLeft = 0; // opens the way out
    const toTop = distances([...Array(COLS).keys()].filter((c) => isLadder(c, 0)).map((c) => [c, 0]));
    goldLeft = all;

    /** About how far there is still to go, taking the nearest gold each time; less is better. */
    const ahead = () => {
        let at = id(Math.round(player.x), Math.round(player.y));
        let sum = 0;
        const left = gold.map((g, i) => i).filter((i) => grid[gold[i][1]][gold[i][0]] === '$');
        while (left.length) {
            left.sort((a, b) => toGold[a][at] - toGold[b][at]);
            const next = left.shift();
            sum += toGold[next][at] + 2;
            at = id(...gold[next]);
        }
        sum += toTop[at];
        for (const g of guards) { // and keep away from badgers
            const near = Math.abs(g.x - player.x) + Math.abs(g.y - player.y);
            if (g.state === 'active' && near < 5) sum += (5 - near) * 1.5;
        }
        return sum;
    };

    const slots = new Map([[0, [{ s: save(), steps: 0, log: null, h: 0 }]]]);
    for (let slot = 0; slot < 720; slot++) {
        const seen = new Set();
        const games = (slots.get(slot) || []).sort((a, b) => a.h - b.h).filter((g) => {
            if (seen.has(g.key)) return false;
            seen.add(g.key);
            return true;
        }).slice(0, width);
        slots.delete(slot);
        for (const game of games) {
            for (const key of 'lrudZX.') {
                load(game.s);
                let n = 0;
                const go = (k) => {
                    for (const [name, way] of Object.entries(MOVES)) keys[way] = name === k;
                    step(1 / 60);
                    n++;
                };
                if (key === 'Z' || key === 'X') { if (!dig(key === 'Z' ? -1 : 1)) continue; go('.'); }
                else if (key === '.') while (n < SLOT && state === 'running') go('.');
                else {
                    go(key);
                    if (state === 'running' && !player.move && player.x === game.s.player.x && player.y === game.s.player.y) continue;
                }
                const first = key === '.' ? n : 1;
                while (state === 'running' && player.move) go('.');
                const log = { back: game.log, text: `${key}${first}${n > first ? `.${n - first}` : ''}` };
                if (state === 'cleared' || state === 'won') {
                    const out = [];
                    for (let l = log; l; l = l.back) out.push(l.text);
                    return { text: out.reverse().join(' '), seconds: mineTime, lives };
                }
                if (state !== 'running') { lives = START_LIVES; continue; }
                const steps = game.steps + n;
                const to = Math.max(slot + 1, Math.floor(steps / SLOT));
                const near = guards.map((g) => `${Math.round(g.x)},${Math.round(g.y)}${g.state[0]}`).join();
                if (!slots.has(to)) slots.set(to, []);
                slots.get(to).push({
                    s: save(), steps, log, h: ahead(),
                    key: [player.x, player.y, grid.map((row) => row.join('')).join(''), near].join(),
                });
            }
        }
    }
    return null;
}

function record(mine) {
    const game = vm.createContext({
        window: { localStorage: { getItem: () => null, setItem() {} } },
        hideOverlay() {}, showScreen() {}, updateHud() {},
    });
    vm.runInContext(['mines.js', 'scores.js', 'game.js'].map(source).join('\n'), game);
    for (const width of [40, 120, 400]) {
        const found = vm.runInContext(`(${search})(${mine}, ${width})`, game);
        if (found) return found;
    }
    return null;
}

const asked = process.argv.slice(2).map(Number);
for (const mine of asked.length ? asked : [...Array(12).keys()].map((i) => i + 1)) {
    const found = record(mine);
    if (!found) {
        console.log(`mine ${mine}: nothing found`);
        process.exitCode = 1;
        continue;
    }
    const list = JSON.parse(fs.readFileSync(OUT, 'utf8')); // read late: several may run at once
    while (list.length < mine) list.push('');
    list[mine - 1] = found.text;
    fs.writeFileSync(OUT, `${JSON.stringify(list, null, 2)}\n`);
    console.log(`mine ${mine}: cleared in ${found.seconds.toFixed(1)} s`);
}
