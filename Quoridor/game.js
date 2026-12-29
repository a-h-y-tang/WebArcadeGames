// Hedge of Thorns: the game being played, and the journey it belongs to.
// The rules are in rules.js. What this file needs from the page it calls from
// draw.js and ui.js: animate(), render(), say() and showScreen().

const POINTS = { win: 100, field: 20, step: 10, help: -30, least: 50 };

// Waits in ms: before the other traveller answers, and before the result covers the field.
const pace = { reply: 600, result: 1300 };

let journey = null;    // { field, score, tries, helps, board, ended }, or null
let twoPlayers = false;
let paused = true;     // a menu covers the field
let result = null;     // how the last game ended, for the result screen
let timer = 0;

const game = {
    pos: newPosition(FIELDS[0]),
    state: 'idle',     // 'idle' | 'playing' | 'over'
    past: [],          // the position before each move, for undo
    hint: null,        // a move: see rules.js

    /** Plays for the side to move. Returns false, changing nothing, if it is not allowed. */
    walk(r, c) {
        const cell = cellIndex(this.pos, r, c);
        return this.state === 'playing' && walksFor(this.pos, this.pos.turn).includes(cell) && this.play({ walk: cell });
    },

    plant(hedge) {
        return this.state === 'playing' && canPlant(this.pos, hedge) && this.play(hedge);
    },

    /** Plays a move already known to be allowed. */
    play(move) {
        const side = this.pos.turn;
        const from = this.pos.at[side];
        this.past.push(clonePosition(this.pos));
        playMove(this.pos, move);
        this.hint = null;
        animate(side, from, move);
        say(`${sideName(side)} ${moveText(this.pos, move)}.`);
        if (isHome(this.pos, side)) finish(side); else afterTurn();
        return true;
    },

    /** The other traveller moves, as well as this field lets them. */
    answer() {
        if (this.state !== 'playing' || twoPlayers || this.pos.turn !== THEM) return false;
        return this.play(bestMove(this.pos, FIELDS[journey.field - 1].skill, Math.random));
    },
};

/** A square as players name it: letters across, and numbers up from your side. */
function squareName(pos, i) {
    const [r, c] = cellPlace(pos, i);
    return 'abcdefghi'[c] + (pos.size - r);
}

function moveText(pos, move) {
    if (move.walk !== undefined) return `to ${squareName(pos, move.walk)}`;
    const corner = squareName(pos, cellIndex(pos, move.r, move.c));
    return `hedge ${move.o === 'h' ? 'across below' : 'upright right of'} ${corner}`;
}

const sideName = (side) => (twoPlayers ? ['Blue', 'Rose'] : ['You', 'They'])[side];

/** Whether the person at the screen is to move. */
function yourTurn() {
    return game.state === 'playing' && !paused && (twoPlayers || game.pos.turn === YOU);
}

/** A person's move. */
function choose(move) {
    if (!yourTurn()) return false;
    return move.walk === undefined ? game.plant(move) : game.walk(...cellPlace(game.pos, move.walk));
}

// ---------------------------------------------------------------------------
// Turns
// ---------------------------------------------------------------------------

function afterTurn() {
    keepBoard();
    awaitAnswer();
    render();
}

/** The other traveller answers after a pause, unless a menu is open. */
function awaitAnswer() {
    clearTimeout(timer);
    if (game.state !== 'playing' || paused || twoPlayers || game.pos.turn !== THEM) return;
    timer = setTimeout(() => game.answer(), pace.reply);
}

/** Starts play from a position. */
function begin(pos) {
    clearTimeout(timer);
    paused = false;
    result = null;
    Object.assign(game, { pos, state: 'playing', past: [], hint: null });
    animate();
    hideOverlay();
    afterTurn();
}

// ---------------------------------------------------------------------------
// Help
// ---------------------------------------------------------------------------

function chargeHelp() {
    if (!twoPlayers) journey.helps++;
}

/** The last position in which it was a person's turn, or -1. */
function undoPoint() {
    return game.past.findLastIndex((p) => twoPlayers || p.turn === YOU);
}

function canUndo() {
    return game.state === 'playing' && !paused && undoPoint() >= 0;
}

function goTo(pos) {
    game.pos = pos;
    game.hint = null;
    animate();
    afterTurn();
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
    game.hint = bestMove(game.pos, HINT_SKILL, Math.random);
    keepBoard();
    say(`Hint: ${moveText(game.pos, game.hint)}.`);
    render();
}

/** Back to the start of this game. It can be undone, so a slip of the finger is no loss. */
function restart() {
    if (game.state !== 'playing' || paused) return;
    const fresh = newPosition(FIELDS[(twoPlayers ? CLASSIC_FIELD : journey.field) - 1]);
    if (JSON.stringify(fresh) === JSON.stringify(game.pos)) return;
    chargeHelp();
    game.past.push(game.pos);
    goTo(fresh);
    say('Started again.');
}

// ---------------------------------------------------------------------------
// The journey
// ---------------------------------------------------------------------------

/** Points for a win: more for later fields and longer leads, fewer for each hint or undo. */
function winPoints(field, lead, helps) {
    return Math.max(POINTS.least, POINTS.win + POINTS.field * field + POINTS.step * lead + POINTS.help * helps);
}

function newJourney(field) {
    journey = { field, score: 0, tries: TRIES, helps: 0 };
    playField();
}

/** Opens the journey's field, taking up the saved position if there is one. */
function playField() {
    twoPlayers = false;
    begin((journey.board && unpackPosition(journey.field, journey.board)) || newPosition(FIELDS[journey.field - 1]));
}

function playTwo() {
    twoPlayers = true;
    begin(newPosition(FIELDS[CLASSIC_FIELD - 1]));
}

/** Saves the position after every move, so a journey survives the page closing. */
function keepBoard() {
    if (twoPlayers || !journey) return;
    journey.board = packPosition(game.pos);
    saveJourney(journey);
}

/** Somebody is home. What it does to the journey is saved at once; the screen follows. */
function finish(winner) {
    clearTimeout(timer);
    game.state = 'over';
    result = { winner, lead: distance(game.pos, 1 - winner), twoPlayers };
    if (!twoPlayers) settle();
    render();
    timer = setTimeout(() => showScreen('result'), pace.result);
}

function settle() {
    const won = result.winner === YOU;
    Object.assign(result, { field: journey.field, points: 0 });
    if (won) {
        result.points = winPoints(journey.field, result.lead, journey.helps);
        journey.score += result.points;
    } else {
        journey.tries--;
    }
    const last = won && journey.field === FIELDS.length;
    if (last || !journey.tries) {
        closeJourney(last);
        return;
    }
    if (won) {
        journey.field++;
        reach(journey.field);
    }
    journey = { field: journey.field, score: journey.score, tries: journey.tries, helps: 0 };
    Object.assign(result, { score: journey.score, tries: journey.tries });
    saveJourney(journey);
}

/** Ends the journey. Until its score is signed it stays saved, marked as ended. */
function closeJourney(finished) {
    const { field, score, tries } = journey;
    result = { ...result, ended: true, finished, field, score, tries };
    saveJourney({ field, score, tries, helps: 0, ended: true });
    journey = null;
}

/** Ended by choice, from the menu. */
function endJourney() {
    game.state = 'idle';
    twoPlayers = false;
    result = {};
    closeJourney(false);
    showScreen('result');
}

/** Puts an ended journey in the list, if it belongs there, and forgets it. */
function signScore(name) {
    const rank = addScore(name, result.score, result.field);
    saveJourney(null);
    return rank;
}

/** What the last visit left behind: a journey to go on with, or a score nobody signed. */
function restoreJourney() {
    const saved = loadJourney();
    if (saved && saved.ended) {
        addScore(store.get(NAME_KEY), saved.score, saved.field);
        saveJourney(null);
    } else {
        journey = saved;
    }
}
