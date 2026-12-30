// Four Anchors: the game being played, and the voyage it belongs to.
// The rules are in rules.js. What this file needs from the page it calls from
// draw.js and ui.js: render(), animate(), say(), tipText(), showScreen() and hideOverlay().

const POINTS = { win: 100, place: 20, free: 2, help: -30, least: 50 };

// Waits in ms: before Yellow answers, and before the result covers the board.
const pace = { reply: 600, result: 1500 };

let voyage = null;     // { place, score, tries, helps, cells, turn, ended }, or null
let twoPlayers = false;
const sitting = { red: 0, yellow: 0, draws: 0 }; // two player games since the page opened
let paused = true;     // a menu covers the board
let result = null;     // how the last game ended, for the result screen
let timer = 0;

const game = {
    pos: makePosition(),
    state: 'idle',     // 'idle' | 'playing' | 'gameover'
    winner: null,      // null | 'red' | 'yellow' | 'draw'
    past: [],          // the position before each move, for undo
    last: -1,          // the cell last played
    hint: -1,          // a column, or -1

    /** Casts for whoever's turn it is. Returns false, changing nothing, if it is not allowed. */
    play(col) {
        if (this.state !== 'playing' || !openColumns(this.pos).includes(col)) return false;
        const side = this.pos.turn;
        this.past.push(copyPosition(this.pos));
        this.last = playMove(this.pos, col);
        this.hint = -1;
        animate();
        say(`${sideName(side)} in column ${col + 1}.`);
        nextTurn();
        if (yourTurn()) say(tipText());
        return true;
    },

    /** The computer plays Yellow, as well as this place lets it. */
    computerMove() {
        if (this.state !== 'playing' || this.pos.turn !== YELLOW || twoPlayers) return false;
        return this.play(bestMove(this.pos, PLACES[voyage.place - 1].skill, Math.random));
    },

    /** Sets up any position (see makePosition), for tests. */
    setUp(setup) {
        begin(makePosition(setup));
        nextTurn();
    },
};

window.game = game;

const sideName = (side) => (side === RED ? 'Red' : 'Yellow');
const freePlaces = () => game.pos.cells.filter((v) => v === EMPTY).length;

/** How the game in hand starts. */
const startPosition = () => makePosition(twoPlayers ? {} : PLACES[voyage.place - 1]);

/** Whether the person at the screen is to move. */
function yourTurn() {
    return game.state === 'playing' && !paused && (twoPlayers || game.pos.turn === RED);
}

/** Whether nobody but the computer has played yet. */
function untouched() {
    const start = startPosition();
    return game.pos.cells.every((v, i) => v === start.cells[i] || (!twoPlayers && v === YELLOW));
}

// ---------------------------------------------------------------------------
// Turns
// ---------------------------------------------------------------------------

/** Puts a position on the board and forgets what belonged to the last game. */
function begin(pos) {
    clearTimeout(timer);
    Object.assign(game, { pos, state: 'playing', winner: null, past: [], last: -1, hint: -1 });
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

/** Yellow answers after a pause, unless a menu is open. */
function awaitComputer() {
    clearTimeout(timer);
    if (game.state !== 'playing' || paused || twoPlayers || game.pos.turn !== YELLOW) return;
    timer = setTimeout(() => game.computerMove(), pace.reply);
}

/** A person casts in this column. */
function choose(col) {
    if (!yourTurn()) return false;
    if (game.play(col)) return true;
    say(`Column ${col + 1} is full.`);
    return false;
}

// ---------------------------------------------------------------------------
// Help
// ---------------------------------------------------------------------------

function chargeHelp() {
    if (!twoPlayers) voyage.helps++;
}

/** The last position in which it was a person's turn, or -1. */
function undoPoint() {
    return game.past.findLastIndex((p) => twoPlayers || p.turn === RED);
}

function canUndo() {
    return game.state === 'playing' && !paused && undoPoint() >= 0;
}

function goTo(pos) {
    Object.assign(game, { pos, last: -1, hint: -1 });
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
    if (!yourTurn() || game.hint >= 0) return;
    chargeHelp();
    game.hint = bestMove(game.pos, HINT_SKILL, Math.random);
    keepPosition();
    say(`Hint: column ${game.hint + 1}.`);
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
// The voyage
// ---------------------------------------------------------------------------

/** Points for a win: more for later places and for places left free, fewer for each help. */
function winPoints(place, free, helps) {
    return Math.max(POINTS.least,
        POINTS.win + POINTS.place * place + POINTS.free * free + POINTS.help * helps);
}

function newVoyage(place) {
    voyage = { place, score: 0, tries: TRIES, helps: 0 };
    playHere();
}

/** Opens the voyage's place, taking up the saved position if there is one. */
function playHere() {
    twoPlayers = false;
    startPlaying(voyage.cells ? savedPosition(voyage) : startPosition());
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

/** Saves the position after every move, so a voyage survives the page closing. */
function keepPosition() {
    if (twoPlayers || !voyage) return;
    const { cells, turn } = game.pos;
    Object.assign(voyage, { cells: cells.join(''), turn });
    saveVoyage(voyage);
}

const tallyKey = () => (game.winner === 'draw' ? 'draws' : game.winner);

/** The game is over. What it does to the voyage is saved at once; the screen follows. */
function finish() {
    clearTimeout(timer);
    game.state = 'gameover';
    game.winner = { [RED]: 'red', [YELLOW]: 'yellow', [DRAW]: 'draw' }[outcome(game.pos)];
    result = { kind: game.winner, free: freePlaces(), twoPlayers };
    if (twoPlayers) sitting[tallyKey()]++;
    else settle();
    render();
    timer = setTimeout(() => showScreen('result'), pace.result);
}

/** What the end of a game does to the voyage. */
function settle() {
    const won = game.winner === 'red';
    addToRecord(tallyKey());
    Object.assign(result, { place: voyage.place, points: 0 });
    if (won) {
        result.points = winPoints(voyage.place, result.free, voyage.helps);
        voyage.score += result.points;
    } else if (game.winner === 'yellow') {
        voyage.tries--;
    }
    const finished = won && voyage.place === PLACES.length;
    if (finished || !voyage.tries) {
        closeVoyage(finished);
        return;
    }
    if (won) reach(voyage.place + 1);
    result.score = voyage.score;
    result.tries = voyage.tries;
    voyage = { place: voyage.place + (won ? 1 : 0), score: voyage.score, tries: voyage.tries, helps: 0 };
    saveVoyage(voyage);
}

/** Ends the voyage. Until its score is signed it stays saved, marked as ended. */
function closeVoyage(finished) {
    const { place, score, tries } = voyage;
    result = { ...result, ended: true, finished, score, place, tries };
    saveVoyage({ place, score, tries, helps: 0, ended: true });
    voyage = null;
}

/** Ended by choice, from the menu. */
function endVoyage() {
    clearTimeout(timer);
    game.state = 'idle';
    twoPlayers = false;
    result = { kind: 'left' };
    closeVoyage(false);
    showScreen('result');
}

/** Puts an ended voyage in the list, if it belongs there, and forgets it. */
function signScore(name) {
    const rank = result ? addScore(name, result.score, result.place) : -1;
    saveVoyage(null);
    return rank;
}

/** What the last visit left behind: a voyage to go on with, or a score nobody signed. */
function restoreVoyage() {
    const saved = loadVoyage();
    if (saved && saved.ended) {
        addScore(store.get(NAME_KEY), saved.score, saved.place);
        saveVoyage(null);
    } else {
        voyage = saved;
    }
}
