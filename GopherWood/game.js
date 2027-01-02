// Gopher Wood: the rules. Nothing here knows about the page or the clock on
// the wall: ui.js calls chop() and tick(), and draw.js shows `game`.

const PIECES = 8;          // pieces of trunk in play; piece 0 stands beside Noah
const CHOP_GAIN = 0.16;    // light won back by a chop
const PLANK_POINTS = 10;
const LIGHT_POINTS = 10;   // for each second a stage could still have lasted
const GRACE = 1;           // seconds to look at a new trunk before the light drains

const game = {
    phase: 'none',         // 'none', 'chopping', 'cleared' (between two stages) or 'over'
    won: false,
    reason: '',            // why it was lost: 'branch' or 'daylight'
    stage: 0,              // from 0
    trunk: [],             // the branch on each piece: 'left', 'right' or 'none'
    side: 'left',          // where Noah stands
    timer: 1,              // the light left, from 0 to 1
    grace: 0,              // seconds before the light starts to drain
    elapsed: 0,            // seconds of light used on this stage
    planks: 0,             // cut on this stage
    cut: 0,                // cut in this game
    score: 0,
    bonus: 0,              // points for light to spare on the stage just cleared
};

/** A piece has a branch on one side at most, so the other side is always clear. */
function growBranch(stage) {
    if (Math.random() >= STAGES[stage].branches) return 'none';
    return Math.random() < 0.5 ? 'left' : 'right';
}

function startStage(stage) {
    // The lowest two pieces have no branch, so that the first chop is safe on either side.
    const trunk = Array.from({ length: PIECES }, (_, i) => (i < 2 ? 'none' : growBranch(stage)));
    Object.assign(game, { phase: 'chopping', stage, trunk, side: 'left', timer: 1, grace: GRACE, elapsed: 0, planks: 0, bonus: 0 });
}

function newGame(stage) {
    Object.assign(game, { won: false, reason: '', cut: 0, score: 0 });
    startStage(stage);
}

function nextStage() {
    if (game.phase === 'cleared') startStage(game.stage + 1);
}

function closeGame() {
    game.phase = 'none';
}

function lose(reason) {
    game.phase = 'over';
    game.reason = reason;
    savePlanks(game.cut);
}

/** The longest a stage can last, in seconds: a full bar, and a chop's gain for all planks but the last. */
function longestStage(stage) {
    const { planks, drain } = STAGES[stage];
    return (1 + (planks - 1) * CHOP_GAIN) / drain;
}

function clearStage() {
    const spare = longestStage(game.stage) - game.elapsed;
    game.bonus = Math.max(0, Math.floor(spare * LIGHT_POINTS));
    game.score += game.bonus;
    savePlanks(game.cut);
    if (game.stage === STAGES.length - 1) {
        game.phase = 'over';
        game.won = true;
    } else {
        game.phase = 'cleared';
        saveReached(game.stage + 2);
    }
}

/**
 * Noah steps to a side and chops there. The trunk drops by one piece, and a
 * branch that comes down on his side ends the game.
 * Returns 'plank', 'branch', or null if there is no chopping now.
 */
function chop(side) {
    if (game.phase !== 'chopping') return null;
    game.side = side;
    game.grace = 0;
    game.trunk.shift();
    game.trunk.push(growBranch(game.stage));
    if (game.trunk[0] === side) {
        lose('branch');
        return 'branch';
    }
    game.planks++;
    game.cut++;
    game.score += PLANK_POINTS;
    game.timer = Math.min(1, game.timer + CHOP_GAIN);
    if (game.planks === STAGES[game.stage].planks) clearStage();
    return 'plank';
}

/** Lets `seconds` go by. */
function tick(seconds) {
    if (game.phase !== 'chopping') return;
    const held = Math.min(game.grace, seconds);
    game.grace -= held;
    const used = seconds - held;
    game.elapsed += used;
    game.timer = Math.max(0, game.timer - used * STAGES[game.stage].drain);
    if (game.timer === 0) lose('daylight');
}
