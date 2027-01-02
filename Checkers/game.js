// Checkers: the game being played, and the run of tables it belongs to.
// The rules are in rules.js. What this file needs from the page it calls from
// ui.js and draw.js: render(), animate(), say(), showScreen() and hideOverlay().

const POINTS = { win: 100, table: 20, piece: 10, help: -30, least: 50 };
const HINT_SKILL = { nodes: 25000 };

// Waits in ms: before Black answers, for a piece to cross each square, and
// before the result covers the board.
const pace = { reply: 450, hop: 220, result: 1300 };

let run = null;        // { table, score, tries, helps, pos, ended }, or null
let paused = true;     // a menu covers the board
let result = null;     // how the last game ended, for the result screen
let timer = 0;

const game = {
    pos: opening(RED),
    state: 'idle',     // 'idle' | 'playing' | 'over'
    selected: -1,      // your piece about to move
    draft: null,       // the first part of a jump, when there is a way still to choose
    past: [],          // the position before each turn, for undo
    last: null,        // the last whole turn
    hint: null,        // a turn
    notice: '',        // why a click was refused

    /** Sets up any position, for tests. */
    setUp({ cells, turn }) {
        begin(newPosition(cells, turn));
        nextTurn();
    },
};

/** Whether you are to move. */
function yourTurn() {
    return game.state === 'playing' && !paused && game.pos.turn === RED;
}

/** What is on each square, a jump part way through included. */
const shownCells = () => (game.draft ? moved(game.pos.cells, game.draft) : game.pos.cells);

/** Whether you have not moved yet: your men cannot go back, so one gone from home shows it. */
const isFresh = () => game.pos.cells.slice(-MEN).every((p) => p === RED);

const squareName = (i) => String(i + 1);

/** The turns still open to the chosen piece, a jump already begun included. */
function openTurns() {
    if (!yourTurn() || game.selected < 0) return [];
    const begun = game.draft ? game.draft.path : [];
    return turnsFor(game.pos.cells, RED).filter((t) => t.from === game.selected && begun.every((i, k) => t.path[k] === i));
}

const stepsDone = () => (game.draft ? game.draft.path.length : 0);

/** Every square the chosen piece may be sent to, near or further along a jump. */
function targets() {
    return [...new Set(openTurns().flatMap((t) => t.path.slice(stepsDone())))].sort((a, b) => a - b);
}

/** The pieces that must jump, if any. */
function jumpers() {
    return yourTurn() ? [...new Set(jumpsFor(game.pos.cells, RED).map((t) => t.from))] : [];
}

// ---------------------------------------------------------------------------
// Turns
// ---------------------------------------------------------------------------

/** Clears what belonged to the last game. */
function begin(pos) {
    clearTimeout(timer);
    result = null;
    Object.assign(game, { state: 'playing', past: [] });
    goTo(pos);
}

/** Puts a position on the board, dropping anything half done in the old one. */
function goTo(pos) {
    Object.assign(game, { pos, selected: -1, draft: null, last: null, hint: null, notice: '' });
    animate(null);
}

/** You choose a square: a piece, or where it goes. -1 is anywhere that is not a dark square. */
function choose(i) {
    if (!yourTurn()) return;
    game.notice = '';
    if (targets().includes(i)) {
        advance(i);
    } else if (!game.draft) {
        const again = game.selected === i;
        game.selected = -1;
        if (!again && i >= 0 && sideOf(game.pos.cells[i]) === RED) select(i);
    }
    render();
}

function select(i) {
    game.selected = i;
    if (openTurns().length) {
        say(`${squareName(i)} chosen.`);
        return;
    }
    game.selected = -1;
    refuse(jumpers().length ? 'You must jump, with a ringed piece.' : 'That piece is shut in. Choose another.');
}

function refuse(why) {
    game.notice = why;
    say(why);
}

/** The first `length` squares of a turn. */
const cut = (turn, length) => ({
    from: turn.from, path: turn.path.slice(0, length), takes: turn.takes.slice(0, length),
});

/**
 * Sends the chosen piece to one of its targets, and on for as long as there is
 * only one way to go. A whole turn is then played; at a fork it waits for you.
 */
function advance(to) {
    const open = openTurns(), done = stepsDone();
    // Each way there, as the turn up to that square. The shortest is meant.
    const ways = open.filter((t) => t.path.includes(to, done)).map((t) => cut(t, t.path.indexOf(to, done) + 1))
        .sort((a, b) => a.path.length - b.path.length);
    const same = (a, b) => a.path.join() === b.path.join();
    if (ways.some((w) => w.path.length === ways[0].path.length && !same(w, ways[0]))) {
        refuse('Two ways lead there. Choose the next square first.');
        return;
    }
    const left = open.filter((t) => same(cut(t, ways[0].path.length), ways[0]));
    let length = ways[0].path.length;
    while (left[0].path.length > length && left.every((t) => t.path[length] === left[0].path[length])) length++;
    const turn = cut(left[0], length);
    if (game.hint && !same(cut(game.hint, length), turn)) game.hint = null;
    if (length === left[0].path.length) {
        commit(turn);
        return;
    }
    game.draft = turn;
    animate(turn, done);
    say(`Jumped to ${squareName(turn.path.at(-1))}. Keep jumping.`);
}

/** Plays a whole turn for whoever's turn it is. */
function commit(turn) {
    const side = game.pos.turn, done = stepsDone();
    const before = game.pos;
    game.past.push(before);
    goTo(playTurn(before, turn));
    game.last = turn;
    animate(turn, done);
    const to = turn.path.at(-1);
    say(`${side === RED ? 'You' : 'Black'}: ${squareName(turn.from)} to ${squareName(to)}`
        + `${turn.takes.length ? `, taking ${turn.takes.length}` : ''}`
        + `${isKing(game.pos.cells[to]) && !isKing(before.cells[turn.from]) ? ', and crowned' : ''}.`);
    nextTurn(pace.hop * (turn.path.length - done));
}

/** `moving` is how long the piece that has just moved takes to get there. */
function nextTurn(moving = 0) {
    const end = outcome(game.pos);
    if (end) {
        finish(end, moving);
        return;
    }
    keepPosition();
    awaitBlack(moving);
    render();
}

/** Black answers after a pause, unless a menu is open. */
function awaitBlack(moving = 0) {
    clearTimeout(timer);
    if (game.state !== 'playing' || paused || game.pos.turn !== BLACK) return;
    timer = setTimeout(() => commit(bestTurn(game.pos, TABLES[run.table - 1].skill)), moving + pace.reply);
}

// ---------------------------------------------------------------------------
// Help
// ---------------------------------------------------------------------------

/** The last position in which it was your turn, or -1. */
const undoPoint = () => game.past.findLastIndex((pos) => pos.turn === RED);

function canUndo() {
    return game.state === 'playing' && !paused && (Boolean(game.draft) || undoPoint() >= 0);
}

function undo() {
    if (!canUndo()) return;
    if (game.draft) { // nothing has been learnt from it, so it is free
        goTo(game.pos);
        render();
    } else {
        run.helps++;
        const at = undoPoint();
        const pos = game.past[at];
        game.past.length = at;
        goTo(pos);
        nextTurn();
    }
    say('Move taken back.');
}

function showHint() {
    if (!yourTurn() || game.hint) return;
    run.helps++;
    const turns = game.draft ? openTurns() : undefined;
    game.hint = bestTurn(game.pos, HINT_SKILL, Math.random, turns);
    game.selected = game.hint.from;
    game.notice = '';
    say(`Hint: ${[game.hint.from, ...game.hint.path].slice(stepsDone()).map(squareName).join(' to ')}.`);
    keepPosition();
    render();
}

/** Back to the start of this game. It can be undone, so a slip of the finger is no loss. */
function restart() {
    if (game.state !== 'playing' || paused || isFresh()) return;
    run.helps++;
    game.past.push(game.pos);
    goTo(opening(firstAt(run.table)));
    nextTurn();
    say('Started again.');
}

// ---------------------------------------------------------------------------
// The run
// ---------------------------------------------------------------------------

/** Points for a win: more for later tables and pieces kept, fewer for each help. */
function winPoints(table, pieces, helps) {
    return Math.max(POINTS.least, POINTS.win + POINTS.table * table + POINTS.piece * pieces + POINTS.help * helps);
}

function newRun(table) {
    run = { table, score: 0, tries: TRIES, helps: 0 };
    playTable();
}

/** Opens the run's table, taking up the saved position if there is one. */
function playTable() {
    paused = false;
    begin(run.pos || opening(firstAt(run.table)));
    hideOverlay();
    nextTurn();
}

/** Saves the position after every turn, so a run survives the page closing. */
function keepPosition() {
    if (!run) return;
    run.pos = game.pos;
    saveRun(run);
}

/** The game is over. What it does to the run is saved at once; the screen follows. */
function finish({ winner, why }, moving) {
    clearTimeout(timer);
    game.state = 'over';
    const { table, helps } = run;
    const won = winner === RED;
    result = { kind: ['draw', 'won', 'lost'][winner], why, table, points: 0 };
    if (won) {
        result.points = winPoints(table, piecesLeft(game.pos.cells, RED), helps);
        run.score += result.points;
    } else if (winner === BLACK) {
        run.tries--;
    }
    Object.assign(result, { score: run.score, tries: run.tries });

    const finished = won && table === TABLES.length;
    if (finished || !run.tries) {
        closeRun(finished);
    } else {
        run = { table: won ? table + 1 : table, score: run.score, tries: run.tries, helps: 0 };
        reach(run.table);
        saveRun(run);
    }
    render();
    timer = setTimeout(() => showScreen('result'), moving + pace.result);
}

/** Ends the run. Until its score is signed it stays saved, marked as ended. */
function closeRun(finished) {
    const { table, score, tries } = run;
    result = { ...result, ended: true, finished, table, score, tries };
    saveRun({ table, score, tries, helps: 0, ended: true });
    run = null;
}

/** Ended by choice, from the menu. */
function endRun() {
    clearTimeout(timer);
    game.state = 'idle';
    result = { kind: 'left' };
    closeRun(false);
    showScreen('result');
}

/** Puts an ended run in the list, if it belongs there, and forgets it. */
function signScore(name) {
    const rank = addScore(name, result.score, result.table);
    saveRun(null);
    return rank;
}

/** What the last visit left behind: a run to go on with, or a score nobody signed. */
function restoreRun() {
    const saved = loadRun();
    if (saved && saved.ended) {
        addScore(store.get(NAME_KEY), saved.score, saved.table);
        saveRun(null);
    } else {
        run = saved;
    }
}
