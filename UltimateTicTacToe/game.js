// Ultimate Tic-Tac-Toe: the game being played, and the journey it belongs to.
// The rules are in rules.js. What this file needs from the page it calls from
// draw.js and ui.js: render(), animate(), say(), tipText(), showScreen() and hideOverlay().

const POINTS = { win: 100, round: 20, board: 15, help: -30, least: 50 };

// Waits in ms: before O answers, and before the result covers the board.
const pace = { reply: 600, result: 1500 };

let journey = null;    // { round, score, tries, helps, cells, active, turn, ended }, or null
let twoPlayers = false;
let paused = true;     // a menu covers the board
let result = null;     // how the last game ended, for the result screen
let timer = 0;

const game = {
    pos: makePosition(),
    state: 'idle',     // 'idle' | 'playing' | 'gameover'
    winner: null,      // null | 'x' | 'o' | 'draw'
    past: [],          // the position before each move, for undo
    last: -1,          // the cell last played
    hint: null,        // [b, c]

    /** Plays for whoever's turn it is. Returns false, changing nothing, if it is not allowed. */
    play(b, c) {
        if (this.state !== 'playing' || !canPlay(this.pos, b, c)) return false;
        const side = this.pos.turn;
        const i = cellIndex(b, c);
        this.past.push(copyPosition(this.pos));
        playMove(this.pos, i);
        this.last = i;
        this.hint = null;
        animate();
        say(`${sideName(side)} in ${cellName(b, c)}.`);
        if (this.pos.boards[b] === side) say(`${sideName(side)} wins the ${PLACES[b]} board.`);
        nextTurn();
        if (yourTurn()) say(tipText());
        return true;
    },

    /** The computer plays O, as well as this round lets it. */
    aiMove() {
        if (this.state !== 'playing' || this.pos.turn !== O || twoPlayers) return false;
        return this.play(...cellPlace(bestMove(this.pos, ROUNDS[journey.round - 1].skill, Math.random)));
    },

    /** Sets up any position (see makePosition), for tests. */
    setUp(setup) {
        begin(makePosition(setup));
        nextTurn();
    },
};

window.game = game;

const PLACES = ['top left', 'top middle', 'top right', 'middle left', 'middle', 'middle right',
    'bottom left', 'bottom middle', 'bottom right'];
const cellName = (b, c) => `the ${PLACES[b]} board, ${PLACES[c]}`;
const sideName = (side) => (side === X ? 'X' : 'O');
const boardsWon = (side) => game.pos.boards.filter((v) => v === side).length;

/** How the game in hand starts. */
const startPosition = () => makePosition(twoPlayers ? {} : ROUNDS[journey.round - 1]);

/** Whether the person at the screen is to move. */
function yourTurn() {
    return game.state === 'playing' && !paused && (twoPlayers || game.pos.turn === X);
}

/** Whether nobody but the computer has played yet. */
function untouched() {
    const start = startPosition();
    return game.pos.cells.every((v, i) => v === start.cells[i] || (!twoPlayers && v === O));
}

// ---------------------------------------------------------------------------
// Turns
// ---------------------------------------------------------------------------

/** Puts a position on the board and forgets what belonged to the last game. */
function begin(pos) {
    clearTimeout(timer);
    Object.assign(game, { pos, state: 'playing', winner: null, past: [], last: -1, hint: null });
    result = null;
    animate(false);
}

/** After any change of position: ends the game, or saves it and waits for whoever is next. */
function nextTurn() {
    if (outcome(game.pos)) {
        finish();
        return;
    }
    keepPosition();
    awaitComputer();
    render();
}

/** O answers after a pause, unless a menu is open. */
function awaitComputer() {
    clearTimeout(timer);
    if (game.state !== 'playing' || paused || twoPlayers || game.pos.turn !== O) return;
    timer = setTimeout(() => game.aiMove(), pace.reply);
}

/** A person plays here. */
function choose(b, c) {
    return yourTurn() && game.play(b, c);
}

// ---------------------------------------------------------------------------
// Help
// ---------------------------------------------------------------------------

function chargeHelp() {
    if (!twoPlayers) journey.helps++;
}

/** The last position in which it was a person's turn, or -1. */
function undoPoint() {
    return game.past.findLastIndex((p) => twoPlayers || p.turn === X);
}

function canUndo() {
    return game.state === 'playing' && !paused && undoPoint() >= 0;
}

function goTo(pos) {
    Object.assign(game, { pos, last: -1, hint: null });
    animate(false);
    nextTurn();
}

function undo() {
    if (!canUndo()) return;
    chargeHelp();
    const at = undoPoint();
    const pos = game.past[at];
    game.past.length = at;
    goTo(pos);
    say('Move taken back.');
}

function showHint() {
    if (!yourTurn() || game.hint) return;
    chargeHelp();
    game.hint = cellPlace(bestMove(game.pos, HINT_SKILL, Math.random));
    keepPosition();
    say(`Hint: ${cellName(...game.hint)}.`);
    render();
}

/** Back to the start of this game. It can be undone, so a slip of the finger is no loss. */
function restart() {
    if (game.state !== 'playing' || paused || untouched()) return;
    chargeHelp();
    game.past.push(copyPosition(game.pos));
    goTo(startPosition());
    say('Started again.');
}

// ---------------------------------------------------------------------------
// The journey
// ---------------------------------------------------------------------------

/** Points for a win: more for later rounds and for boards you are ahead by, fewer for each help. */
function winPoints(round, ahead, helps) {
    return Math.max(POINTS.least,
        POINTS.win + POINTS.round * round + POINTS.board * Math.max(0, ahead) + POINTS.help * helps);
}

function newJourney(round) {
    journey = { round, score: 0, tries: TRIES, helps: 0 };
    playRound();
}

/** Opens the journey's round, taking up the saved position if there is one. */
function playRound() {
    twoPlayers = false;
    startPlaying(journey.cells ? savedPosition(journey) : startPosition());
}

function playTwo() {
    twoPlayers = true;
    startPlaying(startPosition());
}

function startPlaying(pos) {
    paused = false;
    begin(pos);
    hideOverlay();
    nextTurn();
}

/** Saves the position after every move, so a journey survives the page closing. */
function keepPosition() {
    if (twoPlayers || !journey) return;
    const { cells, active, turn } = game.pos;
    Object.assign(journey, { cells: cells.join(''), active, turn });
    saveJourney(journey);
}

/** The game is over. What it does to the journey is saved at once; the screen follows. */
function finish() {
    clearTimeout(timer);
    game.state = 'gameover';
    game.winner = { [X]: 'x', [O]: 'o', [DRAW]: 'draw' }[outcome(game.pos)];
    result = { kind: game.winner, x: boardsWon(X), o: boardsWon(O), twoPlayers };
    if (!twoPlayers) settle();
    render();
    timer = setTimeout(() => showScreen('result'), pace.result);
}

/** What the end of a game does to the journey. */
function settle() {
    const won = game.winner === 'x';
    addToRecord(game.winner === 'draw' ? 'draws' : game.winner);
    Object.assign(result, { round: journey.round, points: 0 });
    if (won) {
        result.points = winPoints(journey.round, result.x - result.o, journey.helps);
        journey.score += result.points;
    } else if (game.winner === 'o') {
        journey.tries--;
    }
    const finished = won && journey.round === ROUNDS.length;
    if (finished || !journey.tries) {
        closeJourney(finished);
        return;
    }
    if (won) reach(journey.round + 1);
    result.score = journey.score;
    result.tries = journey.tries;
    journey = { round: journey.round + (won ? 1 : 0), score: journey.score, tries: journey.tries, helps: 0 };
    saveJourney(journey);
}

/** Ends the journey. Until its score is signed it stays saved, marked as ended. */
function closeJourney(finished) {
    const { round, score, tries } = journey;
    result = { ...result, ended: true, finished, score, round, tries };
    saveJourney({ round, score, tries, helps: 0, ended: true });
    journey = null;
}

/** Ended by choice, from the menu. */
function endJourney() {
    clearTimeout(timer);
    game.state = 'idle';
    twoPlayers = false;
    result = { kind: 'left' };
    closeJourney(false);
    showScreen('result');
}

/** Puts an ended journey in the list, if it belongs there, and forgets it. */
function signScore(name) {
    const rank = result ? addScore(name, result.score, result.round) : -1;
    saveJourney(null);
    return rank;
}

/** What the last visit left behind: a journey to go on with, or a score nobody signed. */
function restoreJourney() {
    const saved = loadJourney();
    if (saved && saved.ended) {
        addScore(store.get(NAME_KEY), saved.score, saved.round);
        saveJourney(null);
    } else {
        journey = saved;
    }
}
