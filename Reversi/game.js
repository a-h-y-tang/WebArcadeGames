// Two Great Lights: the game being played, and the journey it belongs to.
// The rules are in rules.js. What this file needs from the page it calls from
// ui.js: render(), animate(), say() and showScreen().

const POINTS = { win: 100, sky: 20, disc: 10, help: -30, least: 50 };

// Waits in ms: before the moon answers, before it answers again when you have
// had to miss a turn, and before the result covers the board.
const pace = { reply: 800, pass: 1700, result: 1500 };

let journey = null;    // { sky, score, tries, helps, board, turn, ended }, or null
let twoPlayers = false;
let paused = true;     // a menu covers the board
let result = null;     // how the last game ended, for the result screen
let timer = 0;

const START = { cells: parseSky(PLAIN_EIGHT).cells, turn: SUN };

const game = {
    size: 8,
    cells: START.cells.slice(),
    currentPlayer: SUN,
    state: 'idle',     // 'idle' | 'playing' | 'gameover'
    winner: null,      // null | 'sun' | 'moon' | 'draw'
    past: [],          // { cells, turn } before each move, for undo
    last: -1,          // the cell last played on
    hint: null,        // [r, c]
    notice: '',        // a missed turn

    /** The squares as rows, for reading only. */
    get board() {
        return Array.from({ length: this.size }, (_, r) =>
            Array.from({ length: this.size }, (__, c) => this.cells[cellIndex(r, c)]));
    },

    scores() {
        const counts = count(this.cells);
        return { sun: counts[SUN], moon: counts[MOON] };
    },

    legalMoves(side) {
        return movesFor(this.cells, side).map(cellPlace);
    },

    isLegalMove(r, c, side) {
        return onBoard(r, c) && canPlay(this.cells, cellIndex(r, c), side);
    },

    /** Plays for whoever's turn it is. Returns false, changing nothing, if it is not allowed. */
    play(r, c) {
        const side = this.currentPlayer;
        if (this.state !== 'playing' || !this.isLegalMove(r, c, side)) return false;
        this.past.push({ cells: this.cells.slice(), turn: side });
        const i = cellIndex(r, c);
        const flips = applyMove(this.cells, i, side);
        this.last = i;
        this.hint = null;
        animate(i, flips, side);
        say(`${sideName(side)} on ${squareName(r, c)}, turning ${flips.length}.`);
        passTurn(nextSide(this.cells, side), other(side));
        return true;
    },

    /** The computer plays the moon's best move, as well as this sky lets it. */
    aiMove() {
        if (this.state !== 'playing' || this.currentPlayer !== MOON || twoPlayers) return false;
        const i = bestMove(this.cells, MOON, SKIES[journey.sky - 1].skill, Math.random);
        return this.play(...cellPlace(i));
    },

    reset() { restart(); },

    /** Sets up any position, for tests. If the side to move cannot, its turn is missed. */
    setBoard(grid, side) {
        this.size = grid.length;
        this.cells.fill(CLOUD);
        grid.forEach((row, r) => row.forEach((v, c) => { this.cells[cellIndex(r, c)] = v; }));
        begin(side);
        const next = canMove(this.cells, side) ? side : nextSide(this.cells, side);
        passTurn(next, side);
    },
};

window.game = game;

const onBoard = (r, c) => r >= 0 && c >= 0 && r < game.size && c < game.size;
const canMove = (cells, side) => movesFor(cells, side).length > 0;
const squareName = (r, c) => 'abcdefgh'[c] + (r + 1);
const sideName = (side) => (side === SUN ? 'Sun' : 'Moon');

/** Whether the person at the screen is to move. */
function yourTurn() {
    return game.state === 'playing' && !paused && (twoPlayers || game.currentPlayer === SUN);
}

// ---------------------------------------------------------------------------
// Turns
// ---------------------------------------------------------------------------

/** Clears what belonged to the last game. The cells are already in place. */
function begin(side) {
    clearTimeout(timer);
    Object.assign(game, { currentPlayer: side, state: 'playing', winner: null, past: [], last: -1, hint: null, notice: '' });
    result = null;
    animate(-1, []);
}

/** Gives the turn to `next`, or ends the game if it is 0. `due` should have been next. */
function passTurn(next, due) {
    game.notice = '';
    if (!next) {
        finish();
        return;
    }
    game.currentPlayer = next;
    if (next !== due) {
        if (twoPlayers) game.notice = `${sideName(due)} has no move. ${sideName(next)} goes again.`;
        else game.notice = due === MOON ? 'The moon has no move. You go again.' : 'You have no move. The moon goes again.';
        say(game.notice);
    }
    keepBoard();
    awaitMoon();
    render();
}

/** The moon answers after a pause, unless a menu is open. */
function awaitMoon() {
    clearTimeout(timer);
    if (game.state !== 'playing' || paused || twoPlayers || game.currentPlayer !== MOON) return;
    timer = setTimeout(() => game.aiMove(), game.notice ? pace.pass : pace.reply);
}

/** A person plays here. */
function choose(r, c) {
    return yourTurn() && game.play(r, c);
}

// ---------------------------------------------------------------------------
// Help
// ---------------------------------------------------------------------------

function chargeHelp() {
    if (!twoPlayers) journey.helps++;
}

/** The last position in which it was a person's turn, or -1. */
function undoPoint() {
    return game.past.findLastIndex((p) => twoPlayers || p.turn === SUN);
}

function canUndo() {
    return game.state === 'playing' && !paused && undoPoint() >= 0;
}

function goTo(position) {
    game.cells = position.cells.slice();
    Object.assign(game, { currentPlayer: position.turn, last: -1, hint: null, notice: '' });
    animate(-1, []);
    keepBoard();
    awaitMoon();
    render();
}

function undo() {
    if (!canUndo()) return;
    chargeHelp();
    const at = undoPoint();
    const position = game.past[at];
    game.past.length = at;
    goTo(position);
    say('Move taken back.');
}

function showHint() {
    if (!yourTurn() || game.hint) return;
    chargeHelp();
    const i = bestMove(game.cells, game.currentPlayer, HINT_SKILL, Math.random);
    game.hint = cellPlace(i);
    keepBoard();
    say(`Hint: ${squareName(...game.hint)}.`);
    render();
}

/** Back to the start of this game. It can be undone, so a slip of the finger is no loss. */
function restart() {
    if (game.state !== 'playing' || paused) return;
    const fresh = twoPlayers ? START : { cells: parseSky(SKIES[journey.sky - 1].map).cells, turn: SUN };
    if (fresh.cells.every((v, i) => v === game.cells[i])) return;
    chargeHelp();
    game.past.push({ cells: game.cells.slice(), turn: game.currentPlayer });
    goTo(fresh);
    say('Started again.');
}

// ---------------------------------------------------------------------------
// The journey
// ---------------------------------------------------------------------------

/** Points for a win: more for later skies and wider margins, fewer for each hint or undo. */
function winPoints(sky, margin, helps) {
    return Math.max(POINTS.least, POINTS.win + POINTS.sky * sky + POINTS.disc * margin + POINTS.help * helps);
}

function newJourney(sky) {
    journey = { sky, score: 0, tries: TRIES, helps: 0 };
    playSky();
}

/** Opens the journey's sky, taking up the saved position if there is one. */
function playSky() {
    const { size, cells } = parseSky(SKIES[journey.sky - 1].map);
    twoPlayers = false;
    paused = false;
    game.size = size;
    game.cells = journey.board ? Int8Array.from(journey.board, Number) : cells;
    begin(journey.board ? journey.turn : SUN);
    hideOverlay();
    keepBoard();
    awaitMoon();
    render();
}

function playTwo() {
    twoPlayers = true;
    paused = false;
    game.size = 8;
    game.cells = START.cells.slice();
    begin(START.turn);
    hideOverlay();
    render();
}

/** Saves the position after every move, so a journey survives the page closing. */
function keepBoard() {
    if (twoPlayers || !journey) return;
    journey.board = game.cells.join('');
    journey.turn = game.currentPlayer;
    saveJourney(journey);
}

/** The game is over. What it does to the journey is saved at once; the screen follows. */
function finish() {
    clearTimeout(timer);
    const { sun, moon } = game.scores();
    game.state = 'gameover';
    game.winner = sun > moon ? 'sun' : moon > sun ? 'moon' : 'draw';
    result = { kind: game.winner, sun, moon, twoPlayers };
    if (!twoPlayers) settle();
    render();
    timer = setTimeout(() => showScreen('result'), pace.result);
}

function settle() {
    Object.assign(result, { sky: journey.sky, points: 0 });
    if (game.winner === 'sun') {
        result.points = winPoints(journey.sky, result.sun - result.moon, journey.helps);
        journey.score += result.points;
    } else if (game.winner === 'moon') {
        journey.tries--;
    }
    const last = game.winner === 'sun' && journey.sky === SKIES.length;
    if (last || !journey.tries) {
        closeJourney(last);
        return;
    }
    if (game.winner === 'sun') {
        journey.sky++;
        reach(journey.sky);
    }
    result.score = journey.score;
    result.tries = journey.tries;
    journey = { sky: journey.sky, score: journey.score, tries: journey.tries, helps: 0 };
    saveJourney(journey);
}

/** Ends the journey. Until its score is signed it stays saved, marked as ended. */
function closeJourney(finished) {
    result = { ...result, ended: true, finished, score: journey.score, sky: journey.sky };
    saveJourney({ sky: journey.sky, score: journey.score, tries: journey.tries, helps: 0, ended: true });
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
    const rank = result ? addScore(name, result.score, result.sky) : -1;
    saveJourney(null);
    return rank;
}

/** What the last visit left behind: a journey to go on with, or a score nobody signed. */
function restoreJourney() {
    const saved = loadJourney();
    if (saved && saved.ended) {
        addScore(store.get(NAME_KEY), saved.score, saved.sky);
        saveJourney(null);
    } else {
        journey = saved;
    }
}
