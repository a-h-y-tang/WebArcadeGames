// Tower Defense: the rules. Build towers beside a winding road and keep twenty waves of
// pests from the harvest at the end of it.
//
// This file draws nothing and knows nothing of the page. It calls updateHud(),
// showScreen() and hideOverlay(), which ui.js supplies. There is no randomness here apart
// from the sparks, and time passes only in step().

// The map, in logical pixels. The canvas may be any size: see ui.js.
const CELL = 32;
const GRID_COLS = 20;
const GRID_ROWS = 15;
const CANVAS_W = GRID_COLS * CELL;   // 640
const CANVAS_H = GRID_ROWS * CELL;   // 480

// --- Towers ---
const TOWER_TYPES = {
    arrow: { name: 'Arrow', cost: 20, range: 2.6, damage: 6, cooldown: 0.5, color: '#f4e3b2' },
    cannon: { name: 'Stones', cost: 45, range: 2.2, damage: 14, cooldown: 1.6, splash: 1.0, color: '#c9c2b4' },
    frost: { name: 'Well', cost: 35, range: 2.4, damage: 3, cooldown: 0.9, slow: true, color: '#7cc7ee' },
};
const MAX_LEVEL = 5;
const UPGRADE_DAMAGE_MULT = 1.6;   // per level above 1
const UPGRADE_RANGE_BONUS = 0.3;   // cells per level above 1
const PROJECTILE_SPEED = 420;      // px/s

// --- Pests ("creeps" in the code) ---
const SLOW_FACTOR = 0.45;          // speed multiplier while wet
const SLOW_DURATION = 1.5;         // seconds
const SPAWN_INTERVAL = 0.7;        // seconds between creeps on wave 1

// Four kinds of pest, each a set of multipliers on the wave's base pest.
const CREEP_TYPES = {
    grunt: { name: 'Locust', hp: 1, speed: 1, bounty: 1, lives: 1, radius: 8, color: '#b7c93a' },
    runner: { name: 'Fox', hp: 0.55, speed: 1.75, bounty: 1, lives: 1, radius: 6, color: '#e07b2e' },
    brute: { name: 'Boar', hp: 2.8, speed: 0.72, bounty: 2, lives: 2, radius: 11, color: '#5d4a42' },
    boss: { name: 'Bear', hp: 10, speed: 0.6, bounty: 10, lives: 5, radius: 13, color: '#8a5a2b' },
};

// --- Economy ---
const START_GOLD = 100;
const START_LIVES = 20;
const MAX_WAVES = 20;
const LIFE_BONUS = 25;             // points for each sheaf left at the end
const PLACE_BONUS = 250;           // points for each place further down the list

// One name per wave. Bears end waves 5, 10, 15 and 20, and their names say so.
const WAVE_NAMES = [
    'First Locusts', 'Stragglers', 'The Little Foxes', 'A Gathering Swarm', 'The Bear',
    'Boars out of the Wood', 'A Parted Swarm', 'The Long March', 'Foxes by Night', 'The Hungry Bear',
    'Running Foxes', 'The Wild Boars', 'Cloud of Locusts', 'Without Number', 'The Great Bear',
    'The Endless Swarm', 'On the East Wind', 'The Last Foxes', 'The Whole Wood', 'Two Bears',
];

// --- State ---
// state: 'idle' | 'running' | 'paused' | 'over' | 'won'
let state = 'idle';
let place = 1;                     // which of PLACES, from 1
let wave = 1;
let gold = START_GOLD;
let lives = START_LIVES;           // the sheaves left
let score = 0;
let waveActive = false;            // false while building, between waves
let spawnTimer = 0;
let selectedType = 'arrow';
let speedMult = 1;                 // 1 or 2
const creeps = [];
const towers = [];
const projectiles = [];
const spawnQueue = [];
const sparks = [];

// ---------------------------------------------------------------------------
// Path
// ---------------------------------------------------------------------------

function cellCenter(col, row) {
    return { x: col * CELL + CELL / 2, y: row * CELL + CELL / 2 };
}

function cellKey(col, row) {
    return col + ',' + row;
}

/** The corners of a road as a line in pixels, and the set of cells it covers. */
function buildPath(road) {
    const points = road.map(([c, r]) => cellCenter(c, r));
    const segments = [];
    const cells = new Set();
    let total = 0;

    for (let i = 0; i < points.length - 1; i++) {
        const a = points[i], b = points[i + 1];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        segments.push({ a, b, len, start: total });
        total += len;

        // Mark every cell between the two corners (the legs are square to the grid).
        const [ac, ar] = road[i];
        const [bc, br] = road[i + 1];
        const dc = Math.sign(bc - ac), dr = Math.sign(br - ar);
        let c = ac, r = ar;
        cells.add(cellKey(c, r));
        while (c !== bc || r !== br) {
            c += dc; r += dr;
            cells.add(cellKey(c, r));
        }
    }
    return { points, segments, cells, length: total };
}

/** The cells of a place that cannot be built on, as key -> kind. The road goes over them. */
function buildGround(ground, roadCells) {
    const cells = new Map();
    for (const [kind, col, row, w, h] of ground) {
        for (let r = row; r < row + h; r++) {
            for (let c = col; c < col + w; c++) {
                if (!roadCells.has(cellKey(c, r))) cells.set(cellKey(c, r), kind);
            }
        }
    }
    return cells;
}

// The place in hand, set by loadPlace().
let pathPoints, pathSegments, pathCells, pathLength, blockedCells;

function loadPlace(n) {
    place = n;
    const { road, ground } = PLACES[n - 1];
    const path = buildPath(road);
    pathPoints = path.points;
    pathSegments = path.segments;
    pathCells = path.cells;
    pathLength = path.length;
    blockedCells = buildGround(ground, path.cells);
}

// Position `d` pixels along the road.
function pointAt(d) {
    const dist = Math.max(0, Math.min(pathLength, d));
    for (const seg of pathSegments) {
        if (dist <= seg.start + seg.len || seg === pathSegments[pathSegments.length - 1]) {
            const t = seg.len === 0 ? 0 : (dist - seg.start) / seg.len;
            return { x: seg.a.x + (seg.b.x - seg.a.x) * t, y: seg.a.y + (seg.b.y - seg.a.y) * t };
        }
    }
    return { x: pathPoints[0].x, y: pathPoints[0].y };
}

function inGrid(col, row) {
    return col >= 0 && col < GRID_COLS && row >= 0 && row < GRID_ROWS;
}

function isOnPath(col, row) {
    return pathCells.has(cellKey(col, row));
}

function towerAt(col, row) {
    for (const t of towers) if (t.col === col && t.row === row) return t;
    return null;
}

function isBuildable(col, row) {
    return inGrid(col, row) && !isOnPath(col, row) && !blockedCells.has(cellKey(col, row)) && !towerAt(col, row);
}

// ---------------------------------------------------------------------------
// Towers
// ---------------------------------------------------------------------------

function towerDamage(tower) {
    return TOWER_TYPES[tower.type].damage * Math.pow(UPGRADE_DAMAGE_MULT, tower.level - 1);
}

// Range in pixels, level included.
function towerRange(tower) {
    return (TOWER_TYPES[tower.type].range + UPGRADE_RANGE_BONUS * (tower.level - 1)) * CELL;
}

function makeTower(col, row, type, level) {
    const { x, y } = cellCenter(col, row);
    const tower = { col, row, x, y, type, level, cooldown: 0, shots: 0, angle: 0 };
    towers.push(tower);
    return tower;
}

function placeTower(col, row, type) {
    const def = Object.hasOwn(TOWER_TYPES, type) && TOWER_TYPES[type];
    if (!def || !isBuildable(col, row) || gold < def.cost) return null;
    gold -= def.cost;
    const tower = makeTower(col, row, type, 1);
    saveGame();
    updateHud();
    return tower;
}

function upgradeTower(col, row) {
    const tower = towerAt(col, row);
    if (!tower || tower.level >= MAX_LEVEL) return false;
    const cost = TOWER_TYPES[tower.type].cost;
    if (gold < cost) return false;
    gold -= cost;
    tower.level += 1;
    saveGame();
    updateHud();
    return true;
}

function selectTower(type) {
    if (!TOWER_TYPES[type]) return;
    selectedType = type;
    updateHud();
}

// ---------------------------------------------------------------------------
// Creeps
// ---------------------------------------------------------------------------

// The base creep of wave `w`, before its type's multipliers. The HP curve is
// geometric so every one of the twenty waves is harder than the one before,
// but gently enough that the gold the player earns can keep up.
function creepHp(w) { return Math.round(18 * Math.pow(1.25, w - 1) * PLACES[place - 1].tough); }
function creepSpeed(w) { return 1.5 + 0.045 * (w - 1); }  // cells/s
function creepBounty(w) { return 2 + Math.ceil(w * 0.75); }
function creepCount(w) { return 4 + 2 * w; }

// Creeps arrive closer together on later waves, so a wave of 44 is not a
// four-minute trickle.
function spawnInterval(w) { return Math.max(0.35, SPAWN_INTERVAL - 0.02 * (w - 1)); }

/**
 * What wave `w` sends, in order — a pure function of the wave number, so the
 * campaign is the same every time it is played.
 *
 *   waves 1-2   grunts only
 *   wave 3+     every third creep is a runner (fast, frail)
 *   wave 6+     every fifth is a brute (slow, tough, worth two lives)
 *   wave 12+    a second brute in every five
 *   waves 5, 10, 15, 20 end with a boss
 */
function waveComposition(w) {
    const list = [];
    const n = creepCount(w);
    for (let i = 0; i < n; i++) {
        let type = 'grunt';
        if (w >= 3 && i % 3 === 2) type = 'runner';
        if (w >= 6 && i % 5 === 4) type = 'brute';
        if (w >= 12 && i % 5 === 1) type = 'brute';
        list.push({ type });
    }
    // A boss closes every fifth wave, and the twentieth closes with two.
    if (w % 5 === 0) list.push({ type: 'boss', boss: true });
    if (w === MAX_WAVES) list.push({ type: 'boss', boss: true });
    return list;
}

function syncCreep(creep) {
    const p = pointAt(creep.dist);
    creep.x = p.x;
    creep.y = p.y;
}

function spawnCreep(opts) {
    const o = opts || {};
    const type = o.type || (o.boss ? 'boss' : 'grunt');
    const def = CREEP_TYPES[type] || CREEP_TYPES.grunt;
    const hp = o.hp != null ? o.hp : Math.round(creepHp(wave) * def.hp);
    const creep = {
        dist: o.dist != null ? o.dist : 0,
        hp,
        maxHp: hp,
        speed: o.speed != null ? o.speed : creepSpeed(wave) * def.speed,
        bounty: o.bounty != null ? o.bounty : creepBounty(wave) * def.bounty,
        type,
        livesCost: def.lives,
        boss: type === 'boss',
        slowTimer: 0,
        dead: false,
        x: 0,
        y: 0,
    };
    syncCreep(creep);
    creeps.push(creep);
    return creep;
}

function removeCreep(creep) {
    creep.dead = true;
    const i = creeps.indexOf(creep);
    if (i >= 0) creeps.splice(i, 1);
}

function killCreep(creep) {
    removeCreep(creep);
    gold += creep.bounty;
    score += creep.bounty;
    spawnSparks(creep.x, creep.y, creep.boss ? 16 : 7);
    updateHud();
}

function damageCreep(creep, amount) {
    if (creep.dead) return;
    creep.hp -= amount;
    if (creep.hp <= 0) killCreep(creep);
}

function leakCreep(creep) {
    removeCreep(creep);
    lives = Math.max(0, lives - (creep.livesCost || 1));
    updateHud();
    if (lives === 0) endGame();
}

// ---------------------------------------------------------------------------
// Firing
// ---------------------------------------------------------------------------

// Towers shoot whatever is furthest along the road — i.e. closest to leaking.
function pickTarget(tower) {
    const range = towerRange(tower);
    let best = null;
    for (const creep of creeps) {
        if (Math.hypot(creep.x - tower.x, creep.y - tower.y) > range) continue;
        if (!best || creep.dist > best.dist) best = creep;
    }
    return best;
}

function fire(tower, target) {
    const def = TOWER_TYPES[tower.type];
    tower.cooldown = def.cooldown;
    tower.shots += 1;
    tower.angle = Math.atan2(target.y - tower.y, target.x - tower.x);
    projectiles.push({
        x: tower.x,
        y: tower.y,
        target,
        damage: towerDamage(tower),
        splash: def.splash ? def.splash * CELL : 0,
        slow: !!def.slow,
        color: def.color,
    });
}

function impact(proj, x, y) {
    if (proj.splash > 0) {
        // Snapshot first: damaging a creep can remove it from `creeps`.
        const hit = creeps.filter((c) => Math.hypot(c.x - x, c.y - y) <= proj.splash);
        for (const creep of hit) damageCreep(creep, proj.damage);
        spawnSparks(x, y, 10);
    } else if (!proj.target.dead) {
        if (proj.slow) proj.target.slowTimer = SLOW_DURATION;
        damageCreep(proj.target, proj.damage);
        spawnSparks(x, y, 4);
    }
}

// ---------------------------------------------------------------------------
// Simulation
// ---------------------------------------------------------------------------

function substep(h) {
    // Release queued creeps.
    if (waveActive && spawnQueue.length > 0) {
        spawnTimer -= h;
        if (spawnTimer <= 0) {
            spawnCreep(spawnQueue.shift());
            spawnTimer += spawnInterval(wave);
        }
    }

    // Creeps walk; anything reaching the exit leaks.
    for (let i = creeps.length - 1; i >= 0; i--) {
        const creep = creeps[i];
        let factor = 1;
        if (creep.slowTimer > 0) {
            creep.slowTimer = Math.max(0, creep.slowTimer - h);
            factor = SLOW_FACTOR;
        }
        creep.dist += creep.speed * CELL * factor * h;
        syncCreep(creep);
        if (creep.dist >= pathLength) {
            leakCreep(creep);
            if (state !== 'running') return;
        }
    }

    // Towers acquire and fire.
    for (const tower of towers) {
        tower.cooldown = Math.max(0, tower.cooldown - h);
        if (tower.cooldown > 0) continue;
        const target = pickTarget(tower);
        if (target) fire(tower, target);
    }

    // Projectiles home in on their target.
    for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i];
        if (p.target.dead) {
            // Shells still detonate where the target fell; arrows just vanish.
            if (p.splash > 0) impact(p, p.target.x, p.target.y);
            projectiles.splice(i, 1);
            continue;
        }
        const dx = p.target.x - p.x, dy = p.target.y - p.y;
        const gap = Math.hypot(dx, dy);
        const travel = PROJECTILE_SPEED * h;
        if (gap <= travel) {
            impact(p, p.target.x, p.target.y);
            projectiles.splice(i, 1);
        } else {
            p.x += (dx / gap) * travel;
            p.y += (dy / gap) * travel;
        }
    }

    // A wave ends when the queue is empty and the map is clear.
    if (waveActive && spawnQueue.length === 0 && creeps.length === 0) completeWave();
}

function step(dt) {
    if (state !== 'running') return;
    const SUB = 1 / 120;
    // Fast forward scales time, not the rules: every rate in the game is per
    // second, so a 2x step is exactly two 1x steps.
    let remaining = dt * speedMult;
    while (remaining > 1e-6) {
        const h = Math.min(SUB, remaining);
        substep(h);
        remaining -= h;
        if (state !== 'running') break;
    }
    updateSparks(dt);
    updateHud();
}

// ---------------------------------------------------------------------------
// Game flow
// ---------------------------------------------------------------------------

/** Puts place n as it is before anything is done there. */
function resetGame(n) {
    loadPlace(n);
    wave = 1;
    gold = START_GOLD;
    lives = START_LIVES;
    score = 0;
    waveActive = false;
    spawnTimer = 0;
    for (const list of [creeps, towers, projectiles, spawnQueue, sparks]) list.length = 0;
}

/** Opens a game at place n. Any saved game is given up. */
function startGame(n = place) {
    resetGame(n);
    state = 'running';
    setSpeed(1);
    saveGame();
    hideOverlay();
    updateHud();
}

/** Back to the menu, with place n behind it. A saved game stays saved. */
function leaveGame(n) {
    resetGame(n);
    state = 'idle';
    updateHud();
}

function startWave() {
    if (state !== 'running' || waveActive) return;
    saveGame(); // closing the page in mid wave comes back to here
    waveActive = true;
    spawnTimer = 0;
    spawnQueue.length = 0;
    for (const spec of waveComposition(wave)) spawnQueue.push(spec);
    updateHud();
}

function waveBonus(w) { return 20 + 5 * w; }

function completeWave() {
    waveActive = false;
    const bonus = waveBonus(wave);
    gold += bonus;
    score += bonus;
    if (wave >= MAX_WAVES) {
        winGame();
        return;
    }
    wave += 1;
    saveGame();
    updateHud();
}

function winGame() {
    state = 'won';
    score += lives * LIFE_BONUS + (place - 1) * PLACE_BONUS;
    clearSave();
    saveKept(place);
    updateHud();
    showScreen('won');
}

function endGame() {
    state = 'over';
    clearSave();
    updateHud();
    showScreen('over');
}

function pauseGame() {
    if (state !== 'running') return;
    state = 'paused';
    showScreen('paused');
}

function resumeGame() {
    if (state !== 'paused') return;
    state = 'running';
    hideOverlay();
}

function togglePause() {
    if (state === 'paused') resumeGame();
    else pauseGame();
}

function setSpeed(mult) {
    speedMult = mult;
    updateHud();
}

function toggleSpeed() {
    setSpeed(speedMult === 1 ? 2 : 1);
}

// ---------------------------------------------------------------------------
// The saved game: the game in hand, as it was at the last moment between waves
// ---------------------------------------------------------------------------

const isUntouched = () => wave === 1 && !waveActive && towers.length === 0;

function saveGame() {
    if (waveActive) return; // what changes in mid wave is saved when the wave is over
    if (isUntouched()) {
        clearSave();
        return;
    }
    store.set(SAVE_KEY, JSON.stringify({
        place, wave, gold, lives, score, towers: towers.map((t) => [t.col, t.row, t.type, t.level]),
    }));
}

function clearSave() { store.remove(SAVE_KEY); }

/** The saved game, or null if there is none or it could not have come from play. */
function loadSave() {
    const s = store.json(SAVE_KEY);
    const ok = s && isPlace(s.place)
        && isCount(s.wave) && s.wave >= 1 && s.wave <= MAX_WAVES
        && isCount(s.lives) && s.lives >= 1 && s.lives <= START_LIVES
        && isCount(s.gold) && isCount(s.score) && Array.isArray(s.towers);
    if (!ok) return null;
    const { road, ground } = PLACES[s.place - 1];
    const roadCells = buildPath(road).cells;
    const taken = new Set([...roadCells, ...buildGround(ground, roadCells).keys()]);
    for (const t of s.towers) {
        if (!Array.isArray(t)) return null;
        const [col, row, type, level] = t;
        const sound = Number.isInteger(col) && Number.isInteger(row) && inGrid(col, row)
            && !taken.has(cellKey(col, row))
            && Object.hasOwn(TOWER_TYPES, type)
            && Number.isInteger(level) && level >= 1 && level <= MAX_LEVEL;
        if (!sound) return null;
        taken.add(cellKey(col, row));
    }
    return s;
}

/** Takes up the saved game between waves. Returns false if there is none. */
function resumeSave() {
    const s = loadSave();
    if (!s) return false;
    startGame(s.place);
    ({ wave, gold, lives, score } = s);
    for (const t of s.towers) makeTower(...t);
    saveGame();
    updateHud();
    return true;
}

// ---------------------------------------------------------------------------
// Hit sparks (decoration only — never read by game logic)
// ---------------------------------------------------------------------------

function spawnSparks(x, y, n) {
    for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.random();
        const speed = 40 + Math.random() * 90;
        sparks.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: 0.35 });
    }
}

function updateSparks(dt) {
    for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.life -= dt;
        if (s.life <= 0) sparks.splice(i, 1);
    }
}

loadPlace(1);
