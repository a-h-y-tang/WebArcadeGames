// Mahjong Solitaire: the game in hand, its clock and its score. After every change it calls
// refresh, showScreen or showBoard, which are in ui.js.

const PAY = { tile: 10, cleared: 500, board: 100, second: 2, undo: 20, hint: 50, least: 100 };
const SECONDS_A_TILE = 6; // a board cleared faster than this is paid for speed

let state = 'menu';   // 'menu', 'playing', 'stuck' (no pair left) or 'over'
let game = null;      // { board, number, turns, undos, hints, time, before }, `before` being the turns a restart put aside
let tiles = [];       // the board
let deal = null;      // { faces, way }, as dealt
let gone = [];        // the position
let selected = null;  // the tile chosen first
let advice = null;    // the pair last hinted, until another is taken
let way = null;       // pairs that clear the board from here, if they are known
let message = '';     // what the status line says
let since = null;     // when the clock was last started, or null while it stands

const isUnderway = () => Boolean(game) && state !== 'over';
const tilesLeft = () => gone.filter((taken) => !taken).length;
const isCleared = () => !tilesLeft();
const isStuck = () => !findPairs(tiles, deal.faces, gone).length;
const canUndo = () => Boolean(game) && (game.turns.length > 0 || Boolean(game.before));

// ---------------------------------------------------------------------------
// The clock
// ---------------------------------------------------------------------------

/** Milliseconds this game has been in play. */
const playTime = () => (game ? game.time + (since === null ? 0 : Math.round(performance.now() - since)) : 0);

function stopClock() {
    if (since === null) return;
    game.time = playTime();
    since = null;
}
function runClock() {
    stopClock();
    if (state === 'playing' && !document.hidden) since = performance.now();
}

// ---------------------------------------------------------------------------
// The score
// ---------------------------------------------------------------------------

/** What the score is made of: [points, reason]. */
function payments() {
    const parts = [[PAY.tile * (tiles.length - tilesLeft()), 'for tiles']];
    if (isCleared()) {
        const spare = tiles.length * SECONDS_A_TILE - Math.floor(playTime() / 1000);
        parts.push([PAY.cleared, 'for clearing them'], [PAY.board * game.board, `for board ${game.board}`], [PAY.second * Math.max(0, spare), 'for speed']);
    }
    parts.push([-PAY.undo * game.undos, `for ${plural(game.undos, 'undo')}`], [-PAY.hint * game.hints, `for ${plural(game.hints, 'hint')}`]);
    return parts.filter(([points]) => points);
}
const score = () => (game ? Math.max(isCleared() ? PAY.least : 0, payments().reduce((sum, [points]) => sum + points, 0)) : 0);

// ---------------------------------------------------------------------------
// Saving
// ---------------------------------------------------------------------------

/** The position after these turns, or null if one of them is against the rules. */
const replay = (turns) => turns.reduce((position, pair) => position && takePair(tiles, deal.faces, position, pair), tiles.map(() => false));

/** Puts a full board down. */
function layTiles(board, number) {
    tiles = buildBoard(BOARDS[board - 1].plan);
    deal = dealFaces(tiles, number);
    gone = replay([]);
    settle();
    way = deal.way;
}

/** Reads the saved game, if there is a sound one. Turns go through the rules again. */
function restoreGame() {
    game = null;
    since = null;
    const saved = load(GAME_KEY);
    if (!saved || !isBoard(saved.board)) return;
    const { board, number, turns, undos, hints, time, before } = saved;
    if (![number, undos, hints, time].every(isCount)) return;
    const isTurns = (list) => Array.isArray(list) && list.every((pair) => Array.isArray(pair) && pair.length === 2 && pair.every(isCount));
    if (!isTurns(turns) || !(before === null || isTurns(before))) return;
    layTiles(board, number);
    const position = replay(turns);
    if (!position || position.every(Boolean) || (before && !replay(before))) return;
    gone = position;
    if (turns.length) way = null;
    if (isTurns([saved.advice]) && takePair(tiles, deal.faces, gone, saved.advice)) advice = saved.advice;
    game = { board, number, turns, undos, hints, time, before };
}
const saveGame = () => save(GAME_KEY, isUnderway() ? { ...game, time: playTime(), advice } : null);

// ---------------------------------------------------------------------------
// Playing
// ---------------------------------------------------------------------------

/** Forgets what was only about the position just left. */
function settle() {
    selected = null;
    advice = null;
    message = '';
}

function newGame(board, number = randomDeal()) {
    layTiles(board, number);
    since = null;
    game = { board, number, turns: [], undos: 0, hints: 0, time: 0, before: null };
    resumeGame();
}

/** Goes on with the game in hand. */
function resumeGame() {
    state = isStuck() ? 'stuck' : 'playing';
    runClock();
    saveGame();
    if (state === 'stuck') showScreen('stuck');
    else showBoard();
}

/** What a click or tap on a tile does: choose it, let it go, or take it with the one chosen before. */
function chooseTile(i) {
    if (state !== 'playing' || gone[i]) return;
    if (!isFree(tiles, gone, i)) message = refusal(i);
    else if (selected === i) {
        selected = null;
        message = '';
    } else if (selected !== null && deal.faces[selected] === deal.faces[i]) return takeTiles([selected, i]);
    else {
        selected = i;
        message = `The ${faceName(i)}. Now find another.`;
    }
    refresh();
}

/**
 * The known way once a pair is taken. If the pair is anywhere in it the rest still holds,
 * because tiles that go early only free others.
 */
function restOfWay(pair) {
    if (!way) return null;
    const at = way.findIndex((step) => step.includes(pair[0]) && step.includes(pair[1]));
    return at < 0 ? null : way.filter((_, k) => k !== at);
}

function takeTiles(pair) {
    const next = takePair(tiles, deal.faces, gone, pair);
    way = restOfWay(pair);
    settle();
    gone = next;
    game.turns.push(pair);
    game.before = null;
    message = `Two ${facePlural(pair[0])} taken. ${plural(tilesLeft(), 'tile')} left.`;
    if (isCleared()) return endBoard();
    if (isStuck()) state = 'stuck';
    if (state === 'stuck') stopClock();
    saveGame();
    refresh();
    if (state === 'stuck') showScreen('stuck');
}

function undo() {
    if (state !== 'playing' && state !== 'stuck') return;
    const undone = canUndo();
    settle();
    if (game.turns.length) {
        const pair = game.turns.pop();
        if (way) way = [pair, ...way];
        game.undos++;
    } else if (game.before) {
        game.turns = game.before; // taking back a restart, which costs nothing
        game.before = null;
        way = null;
    }
    message = undone ? 'Undone.' : 'There is nothing to undo.';
    gone = replay(game.turns);
    resumeGame();
}

/** Lays the same deal out again. Time, undos and hints stay charged. */
function restart() {
    if (state !== 'playing' && state !== 'stuck') return;
    settle();
    if (game.turns.length) {
        game.before = game.turns;
        game.turns = [];
        message = 'Laid out again. Undo brings your game back.';
    }
    way = deal.way;
    gone = replay([]);
    resumeGame();
}

/**
 * Marks the next pair of a way to clear the board. If the search gives up first, any pair
 * is marked. A hint is charged once, and not if the board can no longer be cleared.
 */
function giveHint() {
    if (state !== 'playing' || advice) return;
    let sure = true;
    if (!way) ({ way, sure } = findWay(tiles, deal.faces, gone));
    if (!way && sure) message = 'This can no longer be cleared. Undo to go back, or play on for points.';
    else {
        [advice] = way || findPairs(tiles, deal.faces, gone);
        selected = null;
        game.hints++;
        message = way ? `Take the two ${facePlural(advice[0])}.` : `These ${facePlural(advice[0])} go, but I cannot see all the way from here.`;
        saveGame();
    }
    refresh();
}

/** Ends the board, cleared or not. The score is kept by the screen that follows. */
function endBoard() {
    stopClock();
    state = 'over';
    saveGame();
    if (isCleared()) addCleared(game.board, score(), game.time);
    refresh();
    showScreen('over');
}
