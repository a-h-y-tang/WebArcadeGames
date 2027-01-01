// Klondike: one game from the deal to the win, and its score.
//
// A game is kept as the list of moves made, and the position is always what the rules
// make of that list. Undo, restart and loading a save all rest on that.

const PAY = { win: 2000, deal: 100, random: 500, move: 5, hint: 50, least: 100 };

let state = 'menu';   // menu, playing or won
let at = null;        // the position now
let selection = null; // what is picked up: { from, count, since }
let advice = null;    // the hint in view: { move, text }
let refused = '';     // why the last thing tried could not be done
let way = [];         // what is left of the way to win the last hint found

/*
 * The game in hand, just as it is saved:
 *   deal     1 to 12, or 0 for a random deal
 *   number   which game was dealt
 *   turns    lists of moves; each list was made at one stroke, and is undone at one
 *   moves    the count shown, which undoing adds to
 *   hints    how many hints have been charged for
 *   hinted   whether one of them was for this position
 *   seconds  time played
 *   shelved  { turns, moves } as they were before a restart, until the next move
 */
let game = null;

const saveGame = () => save(GAME_KEY, game);
const isUnderway = () => game !== null && !isWon(at);

function score() {
    const pay = PAY.win + (game.deal ? PAY.deal * game.deal : PAY.random);
    return Math.max(PAY.least, pay - PAY.move * game.moves - PAY.hint * game.hints);
}

// ---------------------------------------------------------------------------
// Dealing, saving and winning
// ---------------------------------------------------------------------------

function settle() {
    selection = null;
    advice = null;
    refused = '';
}

/** Deals one of the twelve, or a random game if `deal` is 0. */
function newGame(deal, number = deal ? DEALS[deal - 1].number : randomNumber()) {
    game = { deal, number, turns: [], moves: 0, hints: 0, hinted: false, seconds: 0, shelved: null };
    at = dealCards(number);
    way = [];
    settle();
    saveGame();
    resumeGame();
}

function resumeGame() {
    state = 'playing';
    showBoard();
}

const isMove = (move) => Array.isArray(move) && move.length === 3 && move.every(Number.isInteger);

/** Plays saved turns from the deal, as far as they can be played. */
function replay(number, turns) {
    let position = dealCards(number);
    const sound = [];
    for (const turn of Array.isArray(turns) ? turns : []) {
        let next = position;
        for (const move of Array.isArray(turn) ? turn : []) next = next && isMove(move) ? play(next, move) : null;
        if (!next || next === position) break;
        position = next;
        sound.push(turn);
    }
    return { position, turns: sound };
}
const countMoves = (turns) => turns.reduce((sum, turn) => sum + turn.length, 0);

/** Takes up the saved game, if there is a sound one. */
function restoreGame() {
    settle();
    way = [];
    game = null;
    at = dealCards(DEALS[0].number); // something to show behind the menu
    const saved = load(GAME_KEY);
    if (!saved || !isDeal(saved.deal) || !isCount(saved.number)) return;
    if (saved.deal ? saved.number !== DEALS[saved.deal - 1].number : saved.number < 1 || saved.number > LAST_NUMBER) return;

    // Undoing only ever adds to the count, so it cannot be less than the moves in view.
    const read = (from) => {
        const { position, turns } = replay(saved.number, from.turns);
        return { position, turns, moves: Math.max(isCount(from.moves) ? from.moves : 0, countMoves(turns)) };
    };
    const { position, turns, moves } = read(saved);
    if (isWon(position)) return;
    let shelved = null;
    if (saved.shelved && !turns.length) {
        const old = read(saved.shelved);
        if (old.turns.length && !isWon(old.position)) shelved = { turns: old.turns, moves: old.moves };
    }
    at = position;
    game = {
        deal: saved.deal,
        number: saved.number,
        turns,
        moves,
        hints: isCount(saved.hints) ? saved.hints : 0,
        hinted: saved.hinted === true,
        seconds: isCount(saved.seconds) ? saved.seconds : 0,
        shelved,
    };
}

function winGame() {
    addWin(game.deal, game.moves);
    save(GAME_KEY, null);
    state = 'won';
    showScreen('won');
}

// ---------------------------------------------------------------------------
// What the player does
// ---------------------------------------------------------------------------

/** Makes some moves at one stroke. Returns whether the rules allow them. */
function makeMoves(moves) {
    if (state !== 'playing' || !moves.length) return false;
    const next = moves.reduce((position, move) => position && play(position, move), at);
    if (!next) return false;
    const onTheWay = String(way.slice(0, moves.length)) === String(moves);
    way = onTheWay ? way.slice(moves.length) : [];
    // A hint to turn the stock to some card holds until that card comes up.
    const holds = game.hinted && onTheWay && String(moves) === String([TURN]);
    at = next;
    game.turns.push(moves);
    game.moves += moves.length;
    game.hinted = holds;
    game.shelved = null;
    settle();
    if (holds) showWay();
    if (isWon(at)) winGame();
    else saveGame();
    refresh();
    return true;
}

/** Puts down what is being moved, and says why something could not be done. */
function refuse(why) {
    settle();
    refused = why;
    refresh();
}

/** Tries a move, and says why if it cannot be made. Returns whether it was. */
function tryMove(from, to, count = 1) {
    if (state !== 'playing') return false;
    if (makeMoves([[from, to, count]])) return true;
    const [card] = lifted(at, from, count);
    if (isHome(to)) refuse(count > 1 ? 'Cards go home one at a time.' : `The ${cardName(card)} is not ready to go home.`);
    else if (!at.cols[to].length) refuse('Only a king can start an empty column.');
    else refuse(`The ${cardName(card)} does not go on the ${cardName(at.cols[to].at(-1))}.`);
    return false;
}

/** Turns a card from the stock or, when it is empty, turns the waste back over. */
function turnStock() {
    if (state === 'playing' && !makeMoves([TURN])) refuse('There are no more cards to turn.');
}

/** Picks up a card and the `count - 1` cards lying on it. */
function pickUp(from, count) {
    if (!lifted(at, from, count)) return refuse('Move the cards off a face-down card to turn it up.');
    settle();
    selection = { from, count, since: performance.now() };
    refresh();
}

/** Sends home every card that nothing can need, or all that are left once every card is face up. */
function autoHome() {
    if (state !== 'playing') return;
    const moves = [];
    let position = at;
    for (let move = autoMove(position); move; move = autoMove(position)) {
        moves.push(move);
        position = play(position, move);
    }
    if (!makeMoves(moves)) refuse('No card can safely go home yet.');
}

const canUndo = () => Boolean(game && (game.turns.length || game.shelved));

function undo() {
    if (state !== 'playing' || !canUndo()) return;
    if (game.turns.length) game.turns.pop();
    else {
        ({ turns: game.turns, moves: game.moves } = game.shelved);
        game.shelved = null;
    }
    game.moves++;
    goBack();
}

function restart() {
    if (state !== 'playing' || !game.turns.length) return;
    game.shelved = { turns: game.turns, moves: game.moves };
    game.turns = [];
    game.moves = 0;
    goBack();
    refuse('The same cards again. Undo brings your game back.');
}

function goBack() {
    at = replay(game.number, game.turns).position;
    game.hinted = false;
    way = [];
    settle();
    saveGame();
    refresh();
}

const showWay = () => { advice = { move: way[0], text: wayText(way) }; };

/** Shows the next move of a way to win. Asking again before moving is free. */
function giveHint() {
    if (state !== 'playing' || advice) return;
    settle();
    if (!way.length) {
        const found = findWay(at);
        if (found) way = found;
        else {
            advice = { move: null, text: found === false
                ? 'There is no way to win from here. Undo, and go another way.'
                : 'No way to win was found from here, but there may be one. Undoing a few moves may help.' };
        }
    }
    if (!advice) showWay();
    if (!game.hinted) game.hints++;
    game.hinted = true;
    saveGame();
    refresh();
}
