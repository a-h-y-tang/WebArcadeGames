// Ark Builder: the rules. Nothing here touches the page or keeps time: ui.js
// calls advance() with the milliseconds that have gone by.

const YARD_W = 400;       // the width of the yard, in the units of everything below
const PERFECT = 6;        // this near to the timber below is in line with it
const REGROW = 8;         // width given back by a perfect drop
const MIN_OVERLAP = 1;    // less than this left is a miss
const SPEED_STEP = 10;    // units a second more with each timber laid
const TOP_SPEED = 380;
const GUST_TIME = 2400;   // milliseconds from one gust of wind to the next
const STRAY_TIME = 200;   // a drop this soon that would miss is taken for an accident

const TIMBER_POINTS = 1;
const PERFECT_POINTS = 2;
const STAGE_POINTS = 10;

const game = {
    phase: 'idle',        // idle → building → cleared → building … → over
    stage: 0,
    score: 0,
    base: 0,              // the score this stage was come to with
    gained: 0,            // points from the stage just cleared
    won: false,
    tower: [],            // { x, w }, the lowest first
    timber: null,         // the one on the move: { x, w, fromRight, t }, with t the milliseconds it has been moving
};

const topOf = (tower) => tower[tower.length - 1];
const laidCount = () => game.tower.length - 1; // the one the stage starts with does not count
const speedOf = (stage, laid) => Math.min(TOP_SPEED, STAGES[stage].speed + laid * SPEED_STEP);

/** Swings the next timber in, as wide as the top of the stack. */
function hangTimber() {
    const fromRight = game.stage > 0 && laidCount() % 2 === 1;
    const { w } = topOf(game.tower);
    game.timber = { x: fromRight ? YARD_W - w : 0, w, fromRight, t: 0 };
}

/** Where a timber is after t milliseconds: to and fro between the walls. */
function timberX({ w, fromRight, t }) {
    const { wind } = STAGES[game.stage];
    const turn = (2 * Math.PI) / GUST_TIME;
    // The distance gone at a speed of 1 + wind * sin(turn * t).
    const gone = (t + (wind * (1 - Math.cos(turn * t))) / turn) * (speedOf(game.stage, laidCount()) / 1000);
    const span = YARD_W - w;
    const along = gone % (2 * span);
    const x = along <= span ? along : 2 * span - along;
    return fromRight ? span - x : x;
}

function advance(ms) {
    if (game.phase !== 'building') return;
    game.timber.t += ms;
    game.timber.x = timberX(game.timber);
}

/**
 * Drops the timber where it is. Returns what came of it, or null if nothing did:
 * { kind: 'perfect' | 'cut' | 'miss', off }, with `off` the { x, w } that fell.
 */
function drop() {
    if (game.phase !== 'building') return null;
    const { x, w, t } = game.timber;
    const top = topOf(game.tower);
    const left = Math.max(x, top.x);
    const right = Math.min(x + w, top.x + top.w);
    if (right - left < MIN_OVERLAP) {
        if (t < STRAY_TIME) return null;
        game.phase = 'over';
        saveGame();
        return { kind: 'miss', off: { x, w } };
    }

    let result;
    if (Math.abs(x - top.x) <= PERFECT) {
        const wide = Math.min(top.w + REGROW, STAGES[game.stage].width);
        const at = top.x - (wide - top.w) / 2;
        // Inside the yard, or no timber could get in line with it.
        game.tower.push({ x: Math.min(Math.max(at, 0), YARD_W - wide), w: wide });
        game.score += PERFECT_POINTS;
        result = { kind: 'perfect', off: null };
    } else {
        game.tower.push({ x: left, w: right - left });
        game.score += TIMBER_POINTS;
        result = { kind: 'cut', off: x < left ? { x, w: left - x } : { x: right, w: x + w - right } };
    }

    if (laidCount() >= STAGES[game.stage].target) endStage();
    else hangTimber();
    saveGame();
    return result;
}

function endStage() {
    game.score += STAGE_POINTS;
    game.gained = game.score - game.base;
    saveReached(game.stage + 2);
    game.won = game.stage === STAGES.length - 1;
    game.phase = game.won ? 'over' : 'cleared';
}

// ---------------------------------------------------------------------
// From stage to stage
// ---------------------------------------------------------------------

function startStage(stage) {
    const { width } = STAGES[stage];
    Object.assign(game, {
        phase: 'building', stage, base: game.score, gained: 0, won: false,
        tower: [{ x: (YARD_W - width) / 2, w: width }],
    });
    hangTimber();
}

/** A new game, from any stage (from 0). */
function newGame(stage = 0) {
    game.score = 0;
    startStage(stage);
    saveGame();
}

/** From a cleared stage to the next one. */
function goOn() {
    if (game.phase !== 'cleared') return;
    startStage(game.stage + 1);
    saveGame();
}

/** Puts a finished game away. */
function closeGame() {
    game.phase = 'idle';
    saveGame();
}

// ---------------------------------------------------------------------
// Keeping the game
// ---------------------------------------------------------------------

function saveGame() {
    const { phase, stage, score, base, won, tower } = game;
    store.set(SAVE_KEY, phase === 'idle' ? '' : JSON.stringify({ phase, stage, score, base, won, tower }));
}

const isTimber = (b, width) => Boolean(b) && Number.isFinite(b.x) && Number.isFinite(b.w)
    && b.w >= MIN_OVERLAP && b.w <= width && b.x >= 0 && b.x + b.w <= YARD_W;

function restoreGame() {
    const save = store.getJSON(SAVE_KEY);
    if (!save || !isCount(save.stage) || save.stage >= STAGES.length
        || !isCount(save.score) || !isCount(save.base) || save.base > save.score) return;
    const { target, width } = STAGES[save.stage];
    const { stage, score, base, tower } = save;
    if (!Array.isArray(tower) || tower.length < 1 || tower.length > target + 1
        || !tower.every((b) => isTimber(b, width))) return;

    const full = tower.length === target + 1;
    const last = stage === STAGES.length - 1;
    Object.assign(game, {
        stage, score, base, gained: score - base, won: full && last,
        tower: tower.map(({ x, w }) => ({ x, w })),
        // A full stack is never still being built, whatever the save says.
        phase: full ? (last ? 'over' : 'cleared') : save.phase === 'over' ? 'over' : 'building',
    });
    hangTimber();
}
