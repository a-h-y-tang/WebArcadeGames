// Leaped over a Wall: what is going on. Opening levels, falling, clearing, coins, trophies, sound
// and the loop. physics.js moves the run, draw.js draws it and ui.js has the menus and the input.

const TICK = 1 / TICKS_PER_SECOND;
const HURT_TIME = 0.8;
const ARRIVE_TIME = 1.6;
const CHEER_TIME = 1.8;

/** What is saved. See loadProgress. */
const game = loadProgress(SHOP, TROPHIES);

/** The level being played. */
const state = {
    level: LEVELS[0], course: null, run: null,
    status: 'ready',      // 'ready', 'running', 'hurt', 'arriving' or 'won'
    wait: 0,              // seconds left of 'hurt', 'arriving' or 'won'
    paused: false, holding: false,
    practice: false, marks: [], // places to start from that the player set in practice
    checkpoint: null, usedCheckpoint: false,
    result: null,         // what the last clear was worth
    attempts: 1, reached: 0,    // reached: the best percentage since the level was opened
    clock: 0,             // seconds, for what pulses and turns
    before: null,         // where the run was a tick ago, to draw between ticks
    spin: 0, shake: 0,
    camera: { y: 0, scale: 1 },
    sparks: [], trail: [], bursts: [],
};

const keep = () => saveProgress(game);
const wearing = (tab) => SHOP[tab].find((item) => item.id === game.worn[tab]);

// --- Sound -----------------------------------------------------------------

let audio = null;

/** Browsers stay silent until the player has pressed something, so every press and button calls this. */
function wakeSound() {
    if (!game.settings.sound) return;
    try {
        if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
        if (audio.state === 'suspended') audio.resume();
    } catch (_) { /* no sound here */ }
}

function tone(pitch, shape, seconds, { loud = 1, after = 0 } = {}) {
    const volume = game.settings.volume * loud;
    if (!game.settings.sound || !audio || audio.state !== 'running' || volume <= 0) return;
    const from = audio.currentTime + after;
    const voice = audio.createOscillator(), level = audio.createGain();
    voice.type = shape;
    voice.frequency.setValueAtTime(pitch * (state.run ? state.run.pace : 1), from);
    level.gain.setValueAtTime(volume, from);
    level.gain.exponentialRampToValueAtTime(0.00001, from + seconds);
    voice.connect(level);
    level.connect(audio.destination);
    voice.start(from);
    voice.stop(from + seconds);
}

// --- Coins and trophies ----------------------------------------------------

const purse = () => game.coins + (state.run ? state.run.coins.size : 0);

function award(id) {
    if (game.trophies.includes(id)) return;
    const trophy = TROPHIES.find((t) => t.id === id);
    game.trophies.push(id);
    game.coins += trophy.reward;
    keep();
    toast(`🏆 ${trophy.name}`, `${trophy.desc} +${trophy.reward} coins`);
    tone(600, 'sine', 0.1);
    tone(800, 'sine', 0.2, { loud: 1.5, after: 0.1 });
    showCoins();
}

function checkTrophies() {
    const cleared = (from, to) => game.levels.slice(from, to).filter((l) => l.best === 100).length;
    const psalm = cleared(0, 100), hidden = cleared(100, 110);
    const earned = {
        first_death: game.falls >= 1, dedication: game.falls >= 50, persistence: game.falls >= 250,
        jumper: game.leaps >= 1000,
        level_1: cleared(0, 1) === 1, halfway: cleared(49, 50) === 1, ten_levels: psalm >= 10,
        all_normal: psalm === 100, all_secret: hidden === 10, all_levels: psalm + hidden === 110,
        flawless: game.levels.some((l) => l.unaided), practice: game.levels.some((l) => l.practised),
        rich: purse() >= 100, richer: purse() >= 500,
    };
    const won = Object.keys(earned).filter((id) => earned[id] && !game.trophies.includes(id));
    won.forEach(award);
    if (won.length) checkTrophies(); // the coins they bring may win another
    else openHidden();
}

/** Opens the hidden levels whose time has come. */
function openHidden() {
    let opened = false;
    LEVELS.forEach((level, i) => {
        if (game.open[i]) return;
        const { coins, clear } = level.lock;
        if (coins ? game.coins >= coins : game.levels[clear - 1].best === 100) opened = game.open[i] = true;
    });
    if (opened) keep();
}

// --- A level, from opening it to clearing it -------------------------------

const isPlaying = () => state.status === 'running' && !state.paused;

/** Puts the runner at the start, or where the last fall sends them back to. */
function placeRunner() {
    const from = state.practice ? state.marks.at(-1) : state.checkpoint;
    state.run = startRun(state.level, state.course, from);
    // A run from the very start is a fresh one, whatever went before.
    state.usedCheckpoint = !!from;
    state.before = { scroll: state.run.scroll, y: state.run.y };
    state.sparks = [];
    state.trail = [];
    state.spin = 0;
    if (!from) state.camera.scale = 1;
    showCoins();
}

/** Lays the level out from its beginning and waits for a press. */
function resetLevel() {
    Object.assign(state, {
        status: 'ready', wait: 0, holding: false, marks: [], checkpoint: null,
        attempts: 1, reached: 0, bursts: [], shake: 0,
    });
    placeRunner();
    layPrompt();
    lockControls(false);
}

function openLevelAt(index) {
    state.level = LEVELS[index];
    state.course = buildCourse(state.level);
    state.paused = false;
    resetLevel();
    showLevel();
    closeMenus();
}

/** Keeps the best percentage of this level. True if it is a new one. */
function keepBest() {
    const record = game.levels[state.level.index];
    if (state.practice || state.reached <= record.best) return false;
    record.best = state.reached;
    keep();
    return true;
}

function setPractice(on) {
    keepBest();
    state.practice = on;
    resetLevel();
}

function setCheckpoints(on) {
    game.settings.checkpoints = on;
    if (!on) state.checkpoint = null;
    keep();
}

function addMark() {
    if (!state.practice || !isPlaying()) return;
    const { run } = state;
    if ((run.mode === 'run' || run.mode === 'hail') && !run.grounded) {
        hint('Not in the air', 'Set the mark while you are on the ground.');
        return;
    }
    state.marks.push(save(run));
    tone(1000, 'sine', 0.1);
}

function removeMark() {
    if (state.practice && state.marks.pop()) tone(300, 'sawtooth', 0.1);
}

function stumble() {
    const { run } = state;
    state.status = 'hurt';
    state.wait = HURT_TIME;
    state.holding = false;
    game.falls++;
    keep();
    if (keepBest()) showBest(state.reached);
    scatter(PLAYER_X + run.scroll + 20, run.y + 20);
    state.shake = 25;
    tone(90, 'sawtooth', 0.35);
    checkTrophies();
}

function riseAgain() {
    state.attempts++;
    state.status = 'running';
    placeRunner();
    state.holding = isHeld();
}

/** The goal is reached. It is paid and scored at once, so that leaving before the cheering is over loses nothing. */
function arrive() {
    const { level, run, practice, usedCheckpoint } = state;
    const record = game.levels[level.index];
    state.status = 'arriving';
    lockControls(true);
    state.wait = ARRIVE_TIME;
    state.holding = false;
    const coins = run.coins.size;
    game.coins += coins;
    run.coins.clear();
    if (practice) {
        record.practised = true;
        state.result = { practice, coins };
    } else {
        record.best = 100;
        if (!usedCheckpoint) record.unaided = true;
        const points = scoreFor(level, { coins, falls: state.attempts - 1, usedCheckpoint });
        state.result = { coins, points, place: addScore(loadName(), points.total, level.index + 1) };
    }
    keep();
    checkTrophies();
    showCoins();
}

function cheer() {
    state.status = 'won';
    state.wait = CHEER_TIME;
    tone(520, 'sine', 0.5);
}

/** Back to the list of levels, from anywhere. */
function leaveLevel() {
    keepBest();
    keep();
    state.paused = false;
    resetLevel();
    showLevels(state.level.index);
}

// --- Time ------------------------------------------------------------------

function tellRun(run) {
    for (const event of run.events) {
        if (event.type === 'leap') { game.leaps++; tone(run.mode === 'run' ? 290 : run.mode === 'hail' ? 480 : 350, 'square', 0.08); }
        else if (event.type === 'orb') { game.leaps++; tone(700, 'sine', 0.1); sprinkle(event.x, event.y, '#ffff00', 15); }
        else if (event.type === 'coin') { tone(950, 'sine', 0.12); showCoins(); checkTrophies(); }
        else if (event.type === 'gate') tone({ mode: 650, pace: 1200, turn: 450 }[event.gate.kind], event.gate.kind === 'mode' ? 'square' : 'sine', 0.13);
        else if (event.type === 'checkpoint' && game.settings.checkpoints && !state.practice) {
            state.checkpoint = saveAt(run, event.place);
            tone(1100, 'sine', 0.08);
        }
        if (game.leaps === 1000) checkTrophies();
    }
    // A coin stays caught after a fall, so it cannot be caught again.
    const from = state.practice ? state.marks.at(-1) : state.checkpoint;
    if (from) from.coins = [...run.coins];
}

/** Moves everything on by one tick, 1/120 of a second. */
function tickGame() {
    if (state.paused) return;
    state.clock += TICK;
    const { run } = state;
    if (state.status === 'running') {
        state.before = { scroll: run.scroll, y: run.y };
        tick(run, state.holding);
        tellRun(run);
        state.reached = Math.max(state.reached, percent(run));
        if (run.over === 'goal') arrive();
        else if (run.over === 'hurt') stumble();
    } else if (state.status !== 'ready') {
        state.before = { scroll: run.scroll, y: run.y }; // the course stands still
        state.wait -= TICK;
        if (state.wait <= 0) {
            if (state.status === 'hurt') riseAgain();
            else if (state.status === 'arriving') cheer();
            else if (menu !== 'clear') showResult();
        }
    }
    moveEffects(TICK);
}

let last = 0, owed = 0;

function frame(now) {
    const passed = Math.min((now - last) / 1000, 0.1); // a page that was asleep does not leap ahead
    last = now;
    if (!menu) {
        owed += passed;
        while (owed >= TICK) { owed -= TICK; tickGame(); }
    }
    draw(owed / TICK);
    showRun();
    countFrame(now);
    requestAnimationFrame(frame);
}
