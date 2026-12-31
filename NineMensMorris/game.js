// Nine Men's Morris: the game being played, and the journey it belongs to.
// The rules are in rules.js. What this file needs from the page it calls from
// ui.js and draw.js: render(), animate(), say(), showScreen() and hideOverlay().

const POINTS = { win: 100, place: 20, stone: 10, help: -30, least: 50 };
const HINT_SKILL = { nodes: 15000 };

// Waits in ms: before Black answers, and before the result covers the board.
const pace = { reply: 700, result: 1500 };

let journey = null;    // { place, score, tries, helps, pos, ended }, or null
let paused = true;     // a menu covers the board
let result = null;     // how the last game ended, for the result screen
let timer = 0;

const game = {
    board: BOARDS.nine,
    pos: newPosition(BOARDS.nine),
    state: 'idle',     // 'idle' | 'playing' | 'over'
    selected: -1,      // your stone about to move
    draft: null,       // { from, to }: a mill made, with the stone to take still to choose
    past: [],          // the position before each turn, for undo
    last: null,        // the last whole turn, { from, to, take }
    hint: null,        // a turn
    notice: '',        // why a click was refused

    /** Sets up any position, for tests. */
    setUp({ white, black, hand = [0, 0], turn }) {
        const cells = this.board.points.map((_, i) => (white.includes(i) ? WHITE : black.includes(i) ? BLACK : EMPTY));
        begin({ cells, hand: [0, ...hand], turn, trail: [] });
        nextTurn();
    },
};

/** Whether you are to move. */
function yourTurn() {
    return game.state === 'playing' && !paused && game.pos.turn === WHITE;
}

/** What is on each point, a mill not yet paid for included. */
function shownCells() {
    if (!game.draft) return game.pos.cells;
    return playTurn(game.board, game.pos, { ...game.draft, take: -1 }).cells;
}

/** Whether nothing has been played yet. */
const isFresh = () => game.pos.cells.every((v) => v === EMPTY);

const isStep = (turn, from, to) => turn.from === from && turn.to === to;
const pointName = (i) => {
    const [x, y] = game.board.points[i];
    return 'abcdefg'[x] + (game.board.span + 1 - y);
};

/** The points that may be chosen now, besides choosing another of your stones. */
function targets() {
    if (!yourTurn()) return [];
    const turns = turnsFor(game.board, game.pos);
    if (game.draft) return turns.filter((t) => isStep(t, game.draft.from, game.draft.to)).map((t) => t.take);
    return [...new Set(turns.filter((t) => t.from === game.selected).map((t) => t.to))];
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

/** You choose a point: a stone, where it goes, or the stone a mill takes. */
function choose(i) {
    if (!yourTurn()) return;
    game.notice = '';
    const legal = targets().includes(i);
    if (game.draft) {
        if (legal) commit({ ...game.draft, take: i });
        else if (game.pos.cells[i] === BLACK) refuse('That stone is safe in a mill. Take one that is not.');
    } else if (legal) {
        step(game.selected, i);
    } else if (!game.pos.hand[WHITE] && game.pos.cells[i] === WHITE) {
        game.selected = game.selected === i ? -1 : i;
        if (game.selected === i) {
            if (targets().length) say(`${pointName(i)} chosen.`);
            else refuse('That stone is shut in. Choose another.');
        }
    }
    render();
}

function refuse(why) {
    game.notice = why;
    say(why);
}

/** Your stone lands. A mill then waits for you to choose the stone it takes. */
function step(from, to) {
    if (game.hint && !isStep(game.hint, from, to)) game.hint = null;
    const turn = turnsFor(game.board, game.pos).find((t) => isStep(t, from, to));
    if (turn.take < 0) {
        commit(turn);
        return;
    }
    Object.assign(game, { draft: { from, to }, selected: -1 });
    animate({ from, to, take: -1 });
    say('A mill! Take a black stone.');
}

/** Plays a whole turn for whoever's turn it is. */
function commit(turn) {
    const side = game.pos.turn;
    const slid = Boolean(game.draft);
    game.past.push(game.pos);
    goTo(playTurn(game.board, game.pos, turn));
    game.last = turn;
    animate(slid ? { ...turn, from: -1 } : turn); // your stone has already moved
    say(`${side === WHITE ? 'You' : 'Black'}: ${turn.from < 0 ? '' : `${pointName(turn.from)} to `}${pointName(turn.to)}`
        + `${turn.take < 0 ? '' : `, a mill, taking ${pointName(turn.take)}`}.`);
    nextTurn();
}

function nextTurn() {
    const end = outcome(game.board, game.pos);
    if (end) {
        finish(end);
        return;
    }
    keepPosition();
    awaitBlack();
    render();
}

/** Black answers after a pause, unless a menu is open. */
function awaitBlack() {
    clearTimeout(timer);
    if (game.state !== 'playing' || paused || game.pos.turn !== BLACK) return;
    timer = setTimeout(() => {
        commit(bestTurn(game.board, game.pos, PLACES[journey.place - 1].skill));
    }, pace.reply);
}

// ---------------------------------------------------------------------------
// Help
// ---------------------------------------------------------------------------

/** The last position in which it was your turn, or -1. */
const undoPoint = () => game.past.findLastIndex((pos) => pos.turn === WHITE);

function canUndo() {
    return game.state === 'playing' && !paused && (Boolean(game.draft) || undoPoint() >= 0);
}

function undo() {
    if (!canUndo()) return;
    if (game.draft) { // nothing has been learnt from it, so it is free
        goTo(game.pos);
        render();
    } else {
        journey.helps++;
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
    journey.helps++;
    game.hint = bestTurn(game.board, game.pos, HINT_SKILL, Math.random, game.draft);
    const { from, to, take } = game.hint;
    game.selected = game.draft ? -1 : from;
    game.notice = '';
    say(`Hint: ${game.draft ? `take ${pointName(take)}` : `${from < 0 ? '' : `${pointName(from)} to `}${pointName(to)}`}.`);
    keepPosition();
    render();
}

/** Back to the start of this game. It can be undone, so a slip of the finger is no loss. */
function restart() {
    if (game.state !== 'playing' || paused || isFresh()) return;
    journey.helps++;
    game.past.push(game.pos);
    goTo(newPosition(game.board));
    nextTurn();
    say('Started again.');
}

// ---------------------------------------------------------------------------
// The journey
// ---------------------------------------------------------------------------

/** Points for a win: more for later places and stones kept, fewer for each help. */
function winPoints(place, stones, helps) {
    return Math.max(POINTS.least, POINTS.win + POINTS.place * place + POINTS.stone * stones + POINTS.help * helps);
}

function newJourney(place) {
    journey = { place, score: 0, tries: TRIES, helps: 0 };
    playPlace();
}

/** Opens the journey's place, taking up the saved position if there is one. */
function playPlace() {
    paused = false;
    game.board = BOARDS[PLACES[journey.place - 1].board];
    begin(journey.pos || newPosition(game.board));
    hideOverlay();
    nextTurn();
}

/** Saves the position after every turn, so a journey survives the page closing. */
function keepPosition() {
    if (!journey) return;
    journey.pos = game.pos;
    saveJourney(journey);
}

/** The game is over. What it does to the journey is saved at once; the screen follows. */
function finish({ winner, why }) {
    clearTimeout(timer);
    game.state = 'over';
    const { place, helps } = journey;
    const won = winner === WHITE;
    result = { kind: ['draw', 'won', 'lost'][winner], why, place, points: 0 };
    if (won) {
        result.points = winPoints(place, stonesLeft(game.pos, WHITE), helps);
        journey.score += result.points;
    } else if (winner === BLACK) {
        journey.tries--;
    }
    Object.assign(result, { score: journey.score, tries: journey.tries });

    const finished = won && place === PLACES.length;
    if (finished || !journey.tries) {
        closeJourney(finished);
    } else {
        journey = { place: won ? place + 1 : place, score: journey.score, tries: journey.tries, helps: 0 };
        reach(journey.place);
        saveJourney(journey);
    }
    render();
    timer = setTimeout(() => showScreen('result'), pace.result);
}

/** Ends the journey. Until its score is signed it stays saved, marked as ended. */
function closeJourney(finished) {
    const { place, score, tries } = journey;
    result = { ...result, ended: true, finished, place, score, tries };
    saveJourney({ place, score, tries, helps: 0, ended: true });
    journey = null;
}

/** Ended by choice, from the menu. */
function endJourney() {
    clearTimeout(timer);
    game.state = 'idle';
    result = { kind: 'left' };
    closeJourney(false);
    showScreen('result');
}

/** Puts an ended journey in the list, if it belongs there, and forgets it. */
function signScore(name) {
    const rank = addScore(name, result.score, result.place);
    saveJourney(null);
    return rank;
}

/** What the last visit left behind: a journey to go on with, or a score nobody signed. */
function restoreJourney() {
    const saved = loadJourney();
    if (saved && saved.ended) {
        addScore(store.get(NAME_KEY), saved.score, saved.place);
        saveJourney(null);
    } else {
        journey = saved;
    }
}
