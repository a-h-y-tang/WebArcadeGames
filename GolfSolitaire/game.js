// Golf Solitaire: the game in hand and its score. After every change it calls refresh,
// showScreen or showBoard, which are in ui.js.

const PAY = { cleared: 500, hole: 100, random: 500, stock: 50, undo: 20, hint: 50, least: 100 };

let state = 'menu';  // 'menu', 'playing', 'stuck' (no move left) or 'over'
let game = null;     // { hole, number, turns, undos, hints, before }, `before` being the moves a restart put aside
let dealt = null;    // the position as it was dealt
let at = null;       // the position now
let advice = null;   // the move last hinted, until something else happens
let way = null;      // the rest of a way to clear the columns, while it is being followed
let message = '';    // what the status line says

const isUnderway = () => Boolean(game) && state !== 'over';
const isCleared = () => !cardsLeft(at);
const canUndo = () => Boolean(game) && (game.turns.length > 0 || Boolean(game.before));

/** What the score is made of: [points, reason]. */
function payments() {
    const parts = [[at.points, 'for cards']];
    if (isCleared()) {
        parts.push([PAY.cleared, 'for clearing them'],
            game.hole ? [PAY.hole * game.hole, `for hole ${game.hole}`] : [PAY.random, 'for a random deal'],
            [PAY.stock * at.stock.length, `for ${plural(at.stock.length, 'card')} in the stock`]);
    }
    parts.push([-PAY.undo * game.undos, `for ${plural(game.undos, 'undo')}`], [-PAY.hint * game.hints, `for ${plural(game.hints, 'hint')}`]);
    return parts.filter(([points]) => points);
}
const score = () => (game ? Math.max(isCleared() ? PAY.least : 0, payments().reduce((sum, [points]) => sum + points, 0)) : 0);

// ---------------------------------------------------------------------------
// Saving
// ---------------------------------------------------------------------------

const replay = (turns) => turns.reduce((position, move) => position && play(position, move), dealt);

/** Reads the saved game, if there is a sound one. Moves go through the rules again. */
function restoreGame() {
    game = null;
    const saved = load(GAME_KEY);
    if (!saved || !isHole(saved.hole) || !isCount(saved.number) || !isCount(saved.undos) || !isCount(saved.hints)) return;
    if (saved.hole && saved.number !== HOLES[saved.hole - 1].number) return;
    const { hole, number, turns, undos, hints, before } = saved;
    const isMoves = (list) => Array.isArray(list) && list.every(isCount);
    if (!isMoves(turns) || !(before === null || isMoves(before))) return;
    dealt = dealCards(number);
    at = replay(turns);
    if (!at || isCleared() || (before && !replay(before))) return;
    game = { hole, number, turns, undos, hints, before };
    settle();
}
const saveGame = () => save(GAME_KEY, isUnderway() ? game : null);

// ---------------------------------------------------------------------------
// Playing
// ---------------------------------------------------------------------------

/** Forgets what was only about the position just left. */
function settle() {
    advice = null;
    way = null;
    message = '';
}

function newGame(hole, number = hole ? HOLES[hole - 1].number : randomNumber()) {
    game = { hole, number, turns: [], undos: 0, hints: 0, before: null };
    dealt = dealCards(number);
    at = dealt;
    settle();
    resumeGame();
}

/** Goes on with the game in hand. */
function resumeGame() {
    state = isStuck(at) ? 'stuck' : 'playing';
    saveGame();
    if (state === 'stuck') showScreen('stuck');
    else showBoard();
}

function makeMove(move) {
    if (state !== 'playing') return;
    const next = play(at, move);
    if (!next) {
        advice = null;
        message = refusal(move);
        refresh();
        return;
    }
    const rest = way && way[0] === move ? way.slice(1) : null;
    settle();
    way = rest;
    at = next;
    game.turns.push(move);
    game.before = null;
    message = moveText(move);
    addMost(TABLEAU - cardsLeft(at));
    if (isCleared()) return endHole();
    if (isStuck(at)) state = 'stuck';
    saveGame();
    refresh();
    if (state === 'stuck') showScreen('stuck');
}

function undo() {
    if (state !== 'playing' && state !== 'stuck') return;
    const undone = canUndo();
    settle();
    if (game.turns.length) {
        game.turns.pop();
        game.undos++;
    } else if (game.before) {
        game.turns = game.before; // taking back a restart, which costs nothing
        game.before = null;
    }
    message = undone ? 'Undone.' : 'There is nothing to undo.';
    at = replay(game.turns);
    resumeGame();
}

/** Lays the same cards out again. Undos and hints stay charged. */
function restart() {
    if (state !== 'playing' && state !== 'stuck') return;
    settle();
    if (game.turns.length) {
        game.before = game.turns;
        game.turns = [];
        message = 'Dealt again. Undo brings your game back.';
    }
    at = dealt;
    resumeGame();
}

/** Marks the next move of a way to clear the columns. A hint is charged once, and only if there is one. */
function giveHint() {
    if (state !== 'playing' || advice !== null) return;
    way = way || findWay(at);
    if (way) {
        [advice] = way;
        game.hints++;
        message = hintText(advice);
        saveGame();
    } else message = 'This can no longer be cleared. Undo to go back, or play on for points.';
    refresh();
}

/** Ends the hole, cleared or not. The score is kept by the screen that follows. */
function endHole() {
    state = 'over';
    saveGame();
    if (isCleared()) addCleared(game.hole, score());
    refresh();
    showScreen('over');
}
