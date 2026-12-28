// ---------------------------------------------------------------------------
// Benaiah's Snowy Day: a maze-action game on an HTML5 canvas.
//
// Benaiah "went down also and slew a lion in the midst of a pit in time of
// snow" (2 Samuel 23:20). Push a snow block and it slides until it hits
// something, burying any lion in its way. Bury them all to clear the stage.
//
// A single classic (non-module) script, so the state and the rules are
// reachable from the Playwright tests as globals. See DESIGN.md.
// ---------------------------------------------------------------------------

// --- Geometry (the board is drawn in these units and scaled to the screen) ---
const COLS = 13;
const ROWS = 13;
const CELL = 36;
const W = COLS * CELL;
const H = ROWS * CELL;

// --- Tiles ---
const EMPTY = 0;
const SNOW = 1;   // slides, and breaks when it has no room to
const SHIELD = 2; // slides, never breaks; three in a line hold the lions still
const ROCK = 3;   // never moves

// --- Scoring ---
const SCORE_BURY = 100;
const SCORE_BREAK = 10;
const SCORE_SHIELDS = 500;
const SCORE_STAGE = 200;

// --- Timing, in milliseconds ---
const HOLD_FIRST = 230;     // a held direction waits this long, then
const HOLD_NEXT = 110;      // walks a cell this often
const CALM_START = 1300;    // the lions wait at the start of a stage or life
const CALM_SHIELDS = 4000;  // and when the shields are lined up
const CLEAR_TIME = 1000;    // a cleared stage stays in view
const SLIDE_CELL = 26;      // drawing only: a block's slide, per cell
const SNOWFALL = 2500;      // a new block falls this often while there are
const MIN_SNOW = 8;         // fewer than this many
const END_LOCK = 500;       // keys are ignored this long after the game ends
const WANDER = 5;           // every fifth step a lion wanders instead of chasing
const DIG_COST = 4;         // a digger prefers a walk of up to 4 cells to a dig

const MAX_ENEMIES = 6;      // in the open field

// --- The twelve stages ---
// Each map is its left half and centre column; the right half mirrors it.
// '.' clear  '#' snow  'O' shield  'R' rock  'L' lion  'G' digging lion  'B' Benaiah
const STAGES = [
    { name: 'Kabzeel', note: 'Benaiah’s home town', ref: '2 Samuel 23:20', speed: 600, half: [
        '......L', '.#.#.#.', 'L......', '.#.#.#O', '.......', '.#.#.#.', '.......',
        '.#.O.#.', '.......', '.#.#.#.', '.......', '.#.#.#.', '......B'] },
    { name: 'En-gedi', note: 'Springs among steep paths', ref: '1 Samuel 24:1', speed: 570, half: [
        'L......', '##.###.', '.......', '.##.##O', '......L', '###.##.', '.......',
        '.##.###', '.O.....', '##.##.#', '.......', '.###.#.', '......B'] },
    { name: 'Cave of Adullam', note: 'Rocks stand firm', ref: '2 Samuel 23:13', speed: 550, half: [
        'R..L..R', '..#..#.', '.#..R..', '#..R..#', '.....O.', 'R.#.#.#', '..#...L',
        '.#..R.O', '...R..#', '##..#..', '..#..#.', '.#..#..', 'R.....B'] },
    { name: 'Valley of Rephaim', note: 'Slopes on both sides', ref: '2 Samuel 23:13', speed: 530, half: [
        'L.....#', '##.....', '...#..#', '.##....', '....L#.', '##.#...', '......O',
        'O.##...', '....#.#', '.##....', '...##..', '.#....#', 'R.##..B'] },
    { name: 'Well of Bethlehem', note: 'Some lions dig through snow', ref: '2 Samuel 23:15', speed: 520, half: [
        '..L...G', '.#.##..', '.#....#', '.##.#..', '.....#O', '##.#...', '......R',
        '##.#...', '.O...#.', '.##.#..', '.#....#', '.#.##..', '......B'] },
    { name: 'Hills of Moab', note: 'Two and two', ref: '2 Samuel 23:20', speed: 500, half: [
        'G.....#', '.###.#.', '.#R#...', '.#.#.#.', 'L..#.#.', '.##..#O', '.....#.',
        '##.#...', '...#.##', '.O.#...', '.#...#.', '.##.##.', '...#..B'] },
    { name: 'Ziklag', note: 'A town of ashes', ref: '1 Samuel 30:1', speed: 480, half: [
        'L.#..#G', '..#....', '#...#.#', '..R.#..', '.#...#.', '.#L#..O', '...#.#.',
        '#.....#', '.#.#R..', '.#.#..#', 'O....#.', '.##.#..', '...#..B'] },
    { name: 'Hebron', note: 'Walls within walls', ref: '2 Samuel 5:3', speed: 460, half: [
        'L......', '.###.##', '.#.G...', '.#.##.#', '.#.#...', '...#.#L', '.#...#O',
        '.#.#.#.', '.#.#...', '.#.##.#', '.O.....', '.###.##', '......B'] },
    { name: 'Stronghold of Zion', note: 'Rock walls and narrow gates', ref: '2 Samuel 5:7', speed: 450, half: [
        'L..#...', '.#...#.', '.RR.RR.', '.R....#', '#..#..G', '.R.#.#O', '.RL....',
        '#..#.#.', '.R....#', '.RR.RR#', '..#....', '.#O.#.#', '...#..B'] },
    { name: 'Gihon Spring', note: 'Six on the water’s edge', ref: '1 Kings 1:38', speed: 430, half: [
        'G..#...', '.#.#.##', '.#...L.', '.####.#', '.......', '##.##.#', '.O.L.#O',
        '.#.#...', '.#.###.', '...#...', '.#...#.', '.##.##.', '......B'] },
    { name: 'King’s Guard', note: 'Blocks in rank and file', ref: '2 Samuel 23:23', speed: 410, half: [
        'L.G....', '#.#.#.#', '.......', '.#.#.#.', '..L....', '#.#R#.#', '......O',
        '.#.#.#.', '.O.....', '#.#R#.#', '.......', '.#.#.#.', '......B'] },
    { name: 'The Snowy Pit', note: 'In the midst of a pit', ref: '2 Samuel 23:20', speed: 390, half: [
        'RR.L..G', 'R..#.#.', '..#....', 'L#..R.#', '...#...', '.#.#.#O', '#...G..',
        '.#.#.#.', '..O...#', '.#..R..', '..#..#.', 'R..#..#', 'RR....B'] },
];
const OPEN_FIELD = STAGES.length; // the picker's last entry: a game without end

// --- DOM ---
const $ = (id) => document.getElementById(id);
const canvas = $('canvas');
const ctx = canvas.getContext('2d');
const playfield = $('playfield');
const overlay = $('overlay');
const btnStart = $('btn-start');

// --- State (var, so tests can read and assign it) ---
var grid, player, enemies, score, lives, level, best, state;
var playerStart, enemySpawns, awardedShields, enemyInterval, animId = null;
var pick = 0;        // chosen in the picker: 0 to 11 is a stage, OPEN_FIELD the endless game
var endless = false;
var furthest = 1;    // the highest stage reached
var calm = 0;        // the lions stand still while this lasts
var held = null;     // the direction being held: { dr, dc, wait, done }
var pressed = [];    // the direction keys that are down, oldest first
var stepAcc = 0, clearLeft = 0, snowLeft = 0, endedAt = -Infinity, clock = 0;
var slides = [], puffs = []; // drawing only

// ---------------------------------------------------------------------------
// Saved values (storage may be blocked: the game must not mind)
// ---------------------------------------------------------------------------
function load(key, fallback) {
    try {
        const n = Math.floor(Number(localStorage.getItem(key)));
        return n > 0 ? n : fallback;
    } catch (e) { return fallback; }
}

function save(key, value) {
    try { localStorage.setItem(key, String(value)); } catch (e) { /* play on */ }
}

// ---------------------------------------------------------------------------
// Building a stage
// ---------------------------------------------------------------------------
function openFieldMap(lvl) {
    const rows = [];
    for (let r = 0; r < ROWS; r++) {
        rows.push(Array.from({ length: COLS }, (_, c) => (r % 2 === 0 && c % 2 === 0 ? '#' : '.')));
    }
    rows[ROWS - 1][6] = 'B';
    for (const [r, c] of [[4, 4], [8, 8], [4, 8]]) rows[r][c] = 'O';
    const dens = [[1, 6], [1, 4], [1, 8], [3, 6], [1, 2], [1, 10]];
    dens.slice(0, Math.min(2 + lvl, MAX_ENEMIES)).forEach(([r, c], i) => {
        rows[r][c] = i % 2 === 1 && lvl > 3 ? 'G' : 'L';
    });
    return rows;
}

function buildLevel(lvl) {
    const stage = STAGES[lvl - 1];
    const map = endless || !stage
        ? openFieldMap(lvl)
        : stage.half.map(h => [...h, ...[...h.slice(0, 6)].reverse()]);
    const TILE = { '#': SNOW, O: SHIELD, R: ROCK };

    enemySpawns = [];
    grid = map.map((row, r) => row.map((ch, c) => {
        if (ch === 'B') playerStart = { r, c };
        if (ch === 'L' || ch === 'G') enemySpawns.push({ r, c, digger: ch === 'G' });
        return TILE[ch] || EMPTY;
    }));
    player = { ...playerStart, dr: 1, dc: 0 };
    enemies = enemySpawns.map(s => ({ ...s, alive: true }));
    enemyInterval = endless || !stage ? Math.max(200, 580 - (lvl - 1) * 35) : stage.speed;

    awardedShields = false;
    calm = CALM_START;
    stepAcc = 0;
    snowLeft = SNOWFALL;
    slides = [];
    puffs = [];
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function inBounds(r, c) {
    return r >= 0 && r < ROWS && c >= 0 && c < COLS;
}

function enemyAt(r, c) {
    return enemies.findIndex(e => e.alive && e.r === r && e.c === c);
}

function lionsLeft() {
    return enemies.filter(e => e.alive).length;
}

function levelCleared() {
    return lionsLeft() === 0;
}

function cellsOf(type) {
    const out = [];
    for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++)
            if (grid[r][c] === type) out.push([r, c]);
    return out;
}

// True when all three shields sit in three neighbouring cells of one line.
// cellsOf() reads row by row, so a line comes out already in order.
function shieldsAligned() {
    const s = cellsOf(SHIELD);
    if (s.length !== 3) return false;
    const step = (dr, dc) => [1, 2].every(i => s[i][0] === s[0][0] + dr * i && s[i][1] === s[0][1] + dc * i);
    return step(0, 1) || step(1, 0);
}

// ---------------------------------------------------------------------------
// Pushing and sliding
// ---------------------------------------------------------------------------
// Slides the block at (r, c) until the next cell is taken or outside, burying
// every lion it meets. The rules happen at once; the slide is only drawn.
function pushBlock(r, c, dr, dc) {
    const type = grid[r][c];
    if (type !== SNOW && type !== SHIELD) return { moved: false, broke: false, buried: 0 };

    let curR = r, curC = c, dist = 0;
    const victims = [];
    while (inBounds(curR + dr, curC + dc) && grid[curR + dr][curC + dc] === EMPTY) {
        curR += dr; curC += dc; dist++;
        const lion = enemies[enemyAt(curR, curC)];
        if (lion) {
            lion.alive = false;
            victims.push({ r: curR, c: curC, digger: lion.digger, at: (dist - 0.5) * SLIDE_CELL });
        }
    }

    if (dist === 0) {
        const broke = type === SNOW;
        if (broke) {
            grid[r][c] = EMPTY;
            puffs.push({ r, c, t: 0 });
        }
        return { moved: false, broke, buried: 0 };
    }

    grid[r][c] = EMPTY;
    grid[curR][curC] = type;
    slides = slides.filter(s => s.r1 !== r || s.c1 !== c); // pushed on before it was drawn at rest
    slides.push({ type, r0: r, c0: c, r1: curR, c1: curC, t: 0, dur: dist * SLIDE_CELL, victims });
    return { moved: true, broke: false, buried: victims.length, type };
}

// ---------------------------------------------------------------------------
// Benaiah
// ---------------------------------------------------------------------------
function addScore(n) {
    score += n;
    if (score > best) { best = score; save('pengo-best', best); }
}

function movePlayer(dr, dc) {
    if (state !== 'playing' || !player) return false;
    const nr = player.r + dr, nc = player.c + dc;
    player.dr = dr; player.dc = dc;
    if (!inBounds(nr, nc)) return false;

    if (grid[nr][nc] === EMPTY) {
        player.r = nr; player.c = nc;
        if (enemyAt(nr, nc) !== -1) loseLife();
        updateHUD();
        return true;
    }

    const res = pushBlock(nr, nc, dr, dc);
    if (res.broke) addScore(SCORE_BREAK);
    // 100 for one lion, 300 for two in one slide, 600 for three...
    addScore(SCORE_BURY * res.buried * (res.buried + 1) / 2);
    if (res.moved) {
        player.r = nr; player.c = nc;
        if (res.type === SHIELD && !awardedShields && shieldsAligned()) {
            awardedShields = true;
            addScore(SCORE_SHIELDS);
            calm = Math.max(calm, CALM_SHIELDS);
            say('The shields stand together! +' + SCORE_SHIELDS);
        }
    }
    if (res.buried && levelCleared()) completeLevel();
    updateHUD();
    return res.moved;
}

// A direction goes down: move at once, then keep walking while it is held.
function hold(dr, dc) {
    held = { dr, dc, wait: HOLD_FIRST, done: false };
    movePlayer(dr, dc);
}

function letGo() {
    held = null;
    pressed = [];
}

// Holding walks, and pushes a block it comes to, but only once: otherwise the
// next step would break the block that was just pushed.
function stepHeld() {
    const { dr, dc } = held;
    const r = player.r + dr, c = player.c + dc;
    if (!inBounds(r, c)) return;
    if (grid[r][c] !== EMPTY) {
        held.done = true;
        const beyond = inBounds(r + dr, c + dc) && grid[r + dr][c + dc] === EMPTY;
        if (!beyond) return;
    }
    movePlayer(dr, dc);
}

// ---------------------------------------------------------------------------
// The lions
// ---------------------------------------------------------------------------
function canEnemyEnter(r, c) {
    return inBounds(r, c) && grid[r][c] === EMPTY && enemyAt(r, c) === -1;
}

// Steps from every cell to Benaiah (Dijkstra, spreading out from him).
// For a digger, snow can be crossed at a price.
function distances(digger) {
    const dist = grid.map(row => row.map(() => Infinity));
    dist[player.r][player.c] = 0;
    const open = [[player.r, player.c]];
    while (open.length) {
        const [r, c] = open.shift();
        // Leaving this cell towards Benaiah costs 1; entering snow costs the dig.
        const cost = dist[r][c] + (grid[r][c] === SNOW ? DIG_COST : 1);
        for (const [dr, dc] of DIRS) {
            const a = r + dr, b = c + dc;
            if (!inBounds(a, b) || cost >= dist[a][b]) continue;
            if (grid[a][b] === EMPTY || (digger && grid[a][b] === SNOW)) {
                dist[a][b] = cost;
                open.push([a, b]);
            }
        }
    }
    return dist;
}

// Every living lion takes one step (or claws through one block).
function enemyStep() {
    if (state !== 'playing') return;
    const maps = {};
    for (const e of enemies) {
        if (!e.alive) continue;
        const kind = e.digger ? 'digger' : 'plain';
        const dist = maps[kind] || (maps[kind] = distances(e.digger));
        e.steps = (e.steps || 0) + 1;

        const here = dist[e.r][e.c];
        const ways = DIRS.map(([dr, dc]) => [e.r + dr, e.c + dc]);
        let to;
        if (here === Infinity || e.steps % WANDER === 0) {
            const free = ways.filter(([r, c]) => canEnemyEnter(r, c));
            to = free[Math.floor(Math.random() * free.length)];
        } else {
            to = ways
                .filter(([r, c]) => inBounds(r, c) && dist[r][c] < here && enemyAt(r, c) === -1)
                .sort((a, b) => dist[a[0]][a[1]] - dist[b[0]][b[1]])[0];
        }
        if (!to) continue;

        const [r, c] = to;
        if (grid[r][c] === SNOW) {
            grid[r][c] = EMPTY;
            slides = slides.filter(s => s.r1 !== r || s.c1 !== c);
            puffs.push({ r, c, t: 0 });
            continue;
        }
        e.r = r; e.c = c;
        if (player.r === r && player.c === c) { loseLife(); return; }
    }
}

// ---------------------------------------------------------------------------
// The weather: new blocks fall when few are left, so a stage never gets stuck
// ---------------------------------------------------------------------------
function snowfall(dt) {
    if (cellsOf(SNOW).length >= MIN_SNOW) { snowLeft = SNOWFALL; return; }
    snowLeft -= dt;
    if (snowLeft > 0) return;
    snowLeft = SNOWFALL;
    const spots = cellsOf(EMPTY).filter(([r, c]) =>
        enemyAt(r, c) === -1 && Math.abs(r - player.r) + Math.abs(c - player.c) > 2);
    if (!spots.length) return;
    const [r, c] = spots[Math.floor(Math.random() * spots.length)];
    grid[r][c] = SNOW;
    puffs.push({ r, c, t: 0 });
}

// ---------------------------------------------------------------------------
// Lives, stages, endings
// ---------------------------------------------------------------------------
// The free cell nearest to (r, c): a block may have come to rest on it.
function freeCellNear(r, c, taken) {
    const away = ([a, b]) => Math.abs(a - r) + Math.abs(b - c);
    const free = cellsOf(EMPTY).filter(([a, b]) => !taken.some(p => p.r === a && p.c === b));
    const [a, b] = free.sort((x, y) => away(x) - away(y))[0];
    return { r: a, c: b };
}

function respawn() {
    player = { ...freeCellNear(playerStart.r, playerStart.c, []), dr: 1, dc: 0 };
    const taken = [player];
    enemies = enemies.map((e, i) => {
        if (!e.alive) return e;
        const den = enemySpawns[i] || e;
        const back = { ...freeCellNear(den.r, den.c, taken), digger: e.digger, alive: true };
        taken.push(back);
        return back;
    });
    calm = CALM_START;
    stepAcc = 0;
}

function loseLife() {
    lives--;
    letGo();
    if (lives <= 0) { gameOver(); return; }
    respawn();
    say(lives === 1 ? 'Last life' : lives + ' lives left');
    updateHUD();
}

function completeLevel() {
    letGo();
    addScore(level * SCORE_STAGE);
    clearLeft = CLEAR_TIME;
    if (!endless && level >= STAGES.length) {
        state = 'winning';
        say('The pit is quiet');
    } else {
        state = 'cleared';
        level++;
        if (!endless && level > furthest) { furthest = level; save('pengo-stage', furthest); }
        say('Stage clear');
    }
    updateHUD();
}

function nextStage() {
    if (state === 'winning') {
        pick = 0;
        endGame('won', 'Well done!', 'All twelve stages, ' + score + ' points. The lions are gone.');
        return;
    }
    buildLevel(level);
    state = 'playing';
    announceStage();
    updateHUD();
}

function announceStage() {
    say(endless ? 'Open Field ' + level : 'Stage ' + level + ': ' + STAGES[level - 1].name);
}

function gameOver() {
    if (!endless) pick = Math.min(level, STAGES.length) - 1;
    endGame('over', 'Game Over', 'You scored ' + score + '. Try the stage again?');
}

function endGame(how, title, sub) {
    state = how;
    addScore(0); // keeps a best score, however it was reached
    endedAt = performance.now();
    stopLoop();
    say('');
    updateHUD();
    showOverlay(title, sub, 'Play again');
    draw();
}

// ---------------------------------------------------------------------------
// Flow
// ---------------------------------------------------------------------------
function startGame() {
    stopLoop();
    letGo();
    endless = pick === OPEN_FIELD;
    score = 0; lives = 3; level = endless ? 1 : pick + 1;
    buildLevel(level);
    state = 'playing';
    overlay.classList.remove('visible');
    announceStage();
    updateHUD();
    startLoop();
}

function reset() {
    stopLoop();
    score = 0; lives = 3; level = pick + 1; endless = false;
    buildLevel(level);
    state = 'idle';
    showOverlay('Benaiah’s Snowy Day', 'Push the snow blocks. They slide, and bury any lion in the way.', 'Start');
    updateHUD();
    draw();
}

function togglePause() {
    if (state === 'playing') {
        state = 'paused';
        letGo();
        stopLoop();
        showOverlay('Paused', 'Press P to go on.', 'Resume');
    } else if (state === 'paused') {
        state = 'playing';
        overlay.classList.remove('visible');
        startLoop();
    }
}

// The stages reached so far, then the open field, round and round.
function choose(step) {
    const picks = [...Array(furthest).keys(), OPEN_FIELD];
    const i = Math.max(0, picks.indexOf(pick));
    pick = picks[(i + step + picks.length) % picks.length];
    showPick();
}

// ---------------------------------------------------------------------------
// Time
// ---------------------------------------------------------------------------
function update(dt) {
    dt = Math.min(dt, 100); // a tab in the background, or a slow frame
    clock += dt;
    animate(dt);

    if (state === 'cleared' || state === 'winning') {
        clearLeft -= dt;
        if (clearLeft <= 0) nextStage();
        return;
    }
    if (state !== 'playing') return;

    if (held && !held.done) {
        held.wait -= dt;
        if (held.wait <= 0) {
            held.wait += HOLD_NEXT;
            stepHeld();
            if (state !== 'playing') return;
        }
    }

    snowfall(dt);

    if (calm > 0) {
        calm -= dt;
        if (calm <= 0) say('');
        return;
    }
    stepAcc += dt;
    if (stepAcc >= enemyInterval) {
        stepAcc -= enemyInterval;
        enemyStep();
    }
}

function startLoop() {
    stopLoop();
    let last = performance.now();
    const frame = (now) => {
        animId = requestAnimationFrame(frame);
        const dt = Math.max(0, now - last);
        last = now;
        update(dt); // may stop the loop
        draw();
    };
    animId = requestAnimationFrame(frame);
}

function stopLoop() {
    if (animId !== null) cancelAnimationFrame(animId);
    animId = null;
}

// Moves what is drawn towards where things are.
function animate(dt) {
    const glide = (p, perCell) => {
        if (p.vr === undefined || Math.abs(p.r - p.vr) + Math.abs(p.c - p.vc) > 2.5) { p.vr = p.r; p.vc = p.c; }
        const step = dt / perCell;
        p.vr += Math.max(-step, Math.min(step, p.r - p.vr));
        p.vc += Math.max(-step, Math.min(step, p.c - p.vc));
    };
    glide(player, HOLD_NEXT * 0.85);
    for (const e of enemies) if (e.alive) glide(e, enemyInterval * 0.6);
    for (const s of slides) {
        s.t += dt;
        for (const v of s.victims) {
            if (!v.gone && s.t >= v.at) { v.gone = true; puffs.push({ r: v.r, c: v.c, t: 0 }); }
        }
    }
    slides = slides.filter(s => s.t < s.dur);
    for (const p of puffs) p.t += dt;
    puffs = puffs.filter(p => p.t < 400);
}

// ---------------------------------------------------------------------------
// HUD and overlay
// ---------------------------------------------------------------------------
function updateHUD() {
    $('level-label').textContent = endless ? 'Field' : 'Stage';
    $('score').textContent = score;
    $('lives').textContent = lives;
    $('level').textContent = level;
    $('left').textContent = lionsLeft();
    $('best').textContent = best;
}

function say(text) {
    $('banner').textContent = text;
}

function showPick() {
    const s = STAGES[pick];
    $('pick-name').textContent = s ? (pick + 1) + '. ' + s.name : 'Open Field';
    $('pick-note').textContent = s ? s.note + ' (' + s.ref + ')' : 'More lions each time, without end';
}

function showOverlay(title, sub, button) {
    $('overlay-title').textContent = title;
    $('overlay-sub').textContent = sub;
    btnStart.textContent = button;
    $('picker').hidden = state === 'paused';
    $('overlay-verse').hidden = state !== 'idle';
    showPick();
    overlay.classList.add('visible');
}

// ---------------------------------------------------------------------------
// Fitting the screen
// ---------------------------------------------------------------------------
// The board takes all the room the title, the numbers and the touch buttons
// leave, and is drawn at the screen's own sharpness.
function fitBoard() {
    const px = (v) => parseFloat(v) || 0;
    const body = document.body;
    const bar = $('tc-bar');
    const side = !!bar && window.innerWidth > window.innerHeight;
    const room = { l: 0, r: 0, b: 0 };
    if (side) {
        room.l = bar.querySelector('.tc-left').offsetWidth + 18;
        room.r = bar.querySelector('.tc-right').offsetWidth + 18;
    } else if (bar) {
        room.b = bar.offsetHeight;
    }
    body.classList.toggle('side', side);
    for (const k in room) body.style.setProperty('--bar-' + k, room[k] + 'px');

    const bs = getComputedStyle(body);
    const box = $('container');
    let h = window.innerHeight - px(bs.paddingTop) - px(bs.paddingBottom);
    for (const el of box.children) {
        if (el !== playfield && el.offsetHeight && getComputedStyle(el).position !== 'fixed') {
            h -= el.offsetHeight + px(getComputedStyle(box).rowGap);
        }
    }
    const w = window.innerWidth - px(bs.paddingLeft) - px(bs.paddingRight);
    const cell = Math.max(12, Math.min(64, Math.floor((Math.min(w, h) - 6) / COLS))); // 6: the rim
    const size = cell * COLS;

    canvas.style.width = canvas.style.height = size + 'px';
    canvas.width = canvas.height = Math.round(size * (window.devicePixelRatio || 1));
    playfield.style.setProperty('--size', size + 'px');
    draw();
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------
function dot(x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
}

function box(x, y, w, h, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.fill();
}

function drawTile(type, x, y) {
    if (type === ROCK) {
        box(x + 1, y + 3, 34, 32, 11, '#4a4038');
        box(x + 2, y + 1, 31, 28, 11, '#75675a');
        box(x + 7, y + 4, 14, 7, 3, '#93836f');
        return;
    }
    box(x + 2, y + 3, 32, 32, 7, '#7d9dbd');
    box(x + 2, y + 1, 32, 29, 7, '#ffffff');
    box(x + 5, y + 20, 26, 7, 3, '#e3edf7');
    if (type === SHIELD) {
        const cx = x + 18, cy = y + 16;
        dot(cx, cy, 12, '#8a5a12');
        dot(cx, cy, 10.5, '#f2b632');
        dot(cx, cy, 7, '#c98a1b');
        dot(cx, cy, 5.5, '#f2b632');
        dot(cx, cy, 2.5, '#8a5a12');
    }
}

function drawLion(x, y, digger, waiting) {
    const cx = x + 18, cy = y + 18;
    const mane = digger ? '#4e2c1c' : '#a4571a';
    for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        dot(cx + Math.cos(a) * 10, cy + Math.sin(a) * 10, 4.6, mane);
    }
    dot(cx, cy, 11, mane);
    dot(cx - 7, cy - 8, 3.4, '#e9a94a');
    dot(cx + 7, cy - 8, 3.4, '#e9a94a');
    dot(cx, cy + 0.5, 8.8, digger ? '#d08a45' : '#f0b65a');
    dot(cx - 2.6, cy + 4.4, 3.1, '#fbe3b9');
    dot(cx + 2.6, cy + 4.4, 3.1, '#fbe3b9');
    dot(cx, cy + 2.4, 1.9, '#4a2412');
    ctx.strokeStyle = ctx.fillStyle = '#2e1a10';
    ctx.lineWidth = 1.5;
    for (const s of [-1, 1]) {
        if (waiting) { // eyes shut
            ctx.beginPath(); ctx.moveTo(cx + s * 5.4, cy - 2); ctx.lineTo(cx + s * 2.2, cy - 2); ctx.stroke();
        } else dot(cx + s * 3.7, cy - 2.2, 1.6, '#2e1a10');
    }
    if (digger) { // snow on its paws
        for (const s of [-1, 1]) {
            dot(cx + s * 9, cy + 13, 4.2, '#d08a45');
            dot(cx + s * 9, cy + 14.5, 3, '#ffffff');
        }
    }
}

function drawBenaiah(x, y, dr, dc) {
    const cx = x + 18, cy = y + 18;
    // staff
    ctx.strokeStyle = '#6b4320';
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(cx + 12, cy - 13); ctx.lineTo(cx + 12, cy + 14); ctx.stroke();
    // cloak, tunic, belt
    box(cx - 11, cy - 2, 22, 18, 7, '#1d4e89');
    box(cx - 5, cy, 10, 16, 3, '#f3ead8');
    box(cx - 6, cy + 7, 12, 3, 1, '#b3372f');
    dot(cx + 11.5, cy + 3, 2.8, '#c98a5b');
    // head: hair, face turned the way he goes, beard, headband
    dot(cx, cy - 7, 8.6, '#3a2417');
    if (dr >= 0) {
        const f = dc * 2.4;
        dot(cx + f, cy - 6, 6.6, '#c98a5b');
        box(cx + f - 5, cy - 4, 10, 5, 2.4, '#3a2417');
        dot(cx + f - 2.4, cy - 6.4, 1.2, '#1b120c');
        dot(cx + f + 2.4, cy - 6.4, 1.2, '#1b120c');
    }
    box(cx - 8, cy - 12, 16, 3, 1.4, '#b3372f');
}

function draw() {
    const k = canvas.width / W;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.fillStyle = '#a3bbd2';
    ctx.fillRect(0, 0, W, H);
    for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++)
            if ((r + c) % 2) { ctx.fillStyle = '#9ab3cb'; ctx.fillRect(c * CELL, r * CELL, CELL, CELL); }

    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (grid[r][c] !== EMPTY && !slides.some(s => s.r1 === r && s.c1 === c)) drawTile(grid[r][c], c * CELL, r * CELL);
        }
    }

    const at = (p) => (p.vr === undefined ? [p.c * CELL, p.r * CELL] : [p.vc * CELL, p.vr * CELL]);
    const waiting = calm > 0 && state === 'playing';
    for (const e of enemies) if (e.alive) drawLion(...at(e), e.digger, waiting);
    for (const s of slides) {
        for (const v of s.victims) if (!v.gone) drawLion(v.c * CELL, v.r * CELL, v.digger, false);
    }
    drawBenaiah(...at(player), player.dr === undefined ? 1 : player.dr, player.dc || 0);
    for (const s of slides) {
        const f = Math.min(1, s.t / s.dur);
        drawTile(s.type, (s.c0 + (s.c1 - s.c0) * f) * CELL, (s.r0 + (s.r1 - s.r0) * f) * CELL);
    }
    for (const p of puffs) {
        const f = p.t / 400;
        ctx.globalAlpha = 1 - f;
        for (let i = 0; i < 7; i++) {
            const a = (i / 7) * Math.PI * 2;
            dot((p.c + 0.5) * CELL + Math.cos(a) * (6 + 16 * f), (p.r + 0.5) * CELL + Math.sin(a) * (6 + 16 * f), 6 * (1 - f * 0.6), '#ffffff');
        }
        ctx.globalAlpha = 1;
    }

    // Falling snow
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    const time = STILL ? 0 : clock;
    for (let i = 0; i < 36; i++) {
        const x = (i * 97 + Math.sin(time / 900 + i) * 12 + W) % W;
        const y = (i * 53 + time * (0.02 + (i % 5) * 0.006)) % H;
        ctx.fillRect(x, y, 2 + (i % 2), 2 + (i % 2));
    }
}

const STILL = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------
const MOVES = {
    arrowup: [-1, 0], arrowdown: [1, 0], arrowleft: [0, -1], arrowright: [0, 1],
    w: [-1, 0], s: [1, 0], a: [0, -1], d: [0, 1],
};

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; // the browser's own shortcuts
    const k = e.key.toLowerCase();
    const move = MOVES[k];

    if (k === 'r' || k === 'p') {
        e.preventDefault();
        if (e.repeat) return;
        if (k === 'r') startGame(); else togglePause();
        return;
    }

    if (state === 'idle' || state === 'over' || state === 'won') {
        const go = k === 'enter' || k === ' ';
        if (!move && !go) return;
        // Tabbing to the picker's buttons and pressing them works as usual.
        if (go && e.target.closest && e.target.closest('#picker button')) return;
        e.preventDefault();
        if (e.repeat || performance.now() - endedAt < END_LOCK) return;
        if (move && move[1]) choose(move[1]);
        else startGame();
        return;
    }

    if (!move) return;
    e.preventDefault();
    if (e.repeat || state !== 'playing') return;
    pressed = pressed.filter(p => p !== k).concat(k);
    hold(...move);
});

document.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (!pressed.includes(k)) return;
    const wasLast = pressed[pressed.length - 1] === k;
    pressed = pressed.filter(p => p !== k);
    if (!wasLast) return;
    // Another direction may still be down: carry on that way.
    const [dr, dc] = MOVES[pressed[pressed.length - 1]] || [];
    held = dr === undefined ? null : { dr, dc, wait: HOLD_NEXT, done: false };
});

// A finger on the board: slide it to walk, keep it down to walk on, bend to turn.
const SWIPE_MIN = 20;
let finger = null;

playfield.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || state !== 'playing' || finger) return;
    finger = { id: e.pointerId, x: e.clientX, y: e.clientY, dir: null };
});

window.addEventListener('pointermove', (e) => {
    if (!finger || e.pointerId !== finger.id) return;
    const dx = e.clientX - finger.x, dy = e.clientY - finger.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN) return;
    finger.x = e.clientX; finger.y = e.clientY;
    const [dr, dc] = Math.abs(dx) > Math.abs(dy) ? [0, Math.sign(dx)] : [Math.sign(dy), 0];
    if (finger.dir === dr + ',' + dc) return;
    finger.dir = dr + ',' + dc;
    if (state === 'playing') hold(dr, dc);
});

for (const type of ['pointerup', 'pointercancel']) {
    window.addEventListener(type, (e) => {
        if (!finger || e.pointerId !== finger.id) return;
        finger = null;
        letGo();
    });
}

window.addEventListener('blur', letGo);
document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'playing') togglePause();
});

// The mouse should not leave the keyboard's focus on a button.
overlay.addEventListener('mousedown', (e) => e.preventDefault());
btnStart.addEventListener('click', () => {
    if (state === 'paused') togglePause();
    else if (state !== 'playing') startGame();
});
$('btn-prev').addEventListener('click', () => choose(-1));
$('btn-next').addEventListener('click', () => choose(1));

// ---------------------------------------------------------------------------
// Begin
// ---------------------------------------------------------------------------
best = load('pengo-best', 0);
furthest = Math.min(STAGES.length, load('pengo-stage', 1));
pick = furthest - 1;
reset();
fitBoard();
window.addEventListener('resize', fitBoard);
window.addEventListener('load', fitBoard);
