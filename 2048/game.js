// 2048: the game being played. ui.js draws it.

// Milliseconds. The tests set these to nothing.
const pace = { slide: 110, result: 700 };

// Replaced by the tests to choose where new tiles go.
let random = Math.random;

// { index, cells, score, undos, goalMade, past }. `index` is the board, and
// `past` holds the turns that can still be undone, the latest last.
let game = null;

// Set between the last move and the card about it. Nothing can be played meanwhile.
let resultTimer = null;

const highestTile = () => Math.max(...game.cells);
const isStuck = () => !canMove(BOARDS[game.index].board, game.cells);

function addTile() {
    const tile = newTile(BOARDS[game.index].board, game.cells, random);
    if (tile) game.cells[tile.at] = tile.value;
    return tile;
}

function newGame(index) {
    const { board } = BOARDS[index];
    game = { index, cells: Array(board.rows * board.cols).fill(0), score: 0, undos: UNDOS, goalMade: false, past: [] };
    const added = [addTile(), addTile()];
    saveGame(game);
    beginPlay(added);
}

/** Goes on with a board's saved game, or starts one. */
function playBoard(index) {
    const saved = loadGame(index);
    if (!saved) {
        newGame(index);
        return;
    }
    game = saved;
    beginPlay();
    if (isStuck()) showEnd();
}

function beginPlay(added = []) {
    clearResult();
    signedRank = null;
    store.set(BOARD_KEY, BOARDS[game.index].id);
    drawBoard({ added });
    drawHud();
    showView('play');
}

function turn(dir) {
    if (currentView !== 'play' || resultTimer) return;
    const { board, goal } = BOARDS[game.index];
    const slid = slide(board, game.cells, dir);
    if (!slid) return;

    if (game.undos) game.past = [...game.past, { cells: game.cells, score: game.score }].slice(-game.undos);
    game.cells = slid.cells;
    game.score += slid.gained;
    const added = addTile();
    const madeGoal = !game.goalMade && highestTile() >= goal;
    if (madeGoal) {
        game.goalMade = true;
        openBoards(game.index + 2);
    }
    saveGame(game);

    drawBoard({ steps: slid.steps, added: [added] });
    drawHud();
    announceTurn(dir, added);
    if (madeGoal) showResult(() => showView('goal'));
    else if (isStuck()) showResult(showEnd);
}

/** Shows a card after a pause, so that the last move is seen first. */
function showResult(show) {
    if (!pace.result) {
        show();
        return;
    }
    resultTimer = setTimeout(() => {
        resultTimer = null;
        show();
    }, pace.result);
}

function clearResult() {
    clearTimeout(resultTimer);
    resultTimer = null;
}

/** Back to the game from the goal card. The move that made the goal may also have been the last. */
function keepGoing() {
    if (isStuck()) showEnd();
    else showView('play');
}

function undo() {
    if (!game.past.length || resultTimer) return;
    const { cells, score } = game.past.pop();
    Object.assign(game, { cells, score, undos: game.undos - 1 });
    saveGame(game);
    drawBoard();
    drawHud();
    showView('play');
    say(`Undone. Score ${game.score}. ${undosLeft()}`);
}

/** "New": asks first, unless there is nothing to lose. */
function askNewGame() {
    if (resultTimer) return;
    if (game.score) showEnd();
    else newGame(game.index);
}

/** Puts the finished game in the top five under this name, and lets go of it. Returns its rank. */
function sign(name) {
    store.set(NAME_KEY, cleanName(name));
    const rank = addScore(BOARDS[game.index].id, name, game.score, highestTile());
    forgetGame(game.index);
    return rank;
}
