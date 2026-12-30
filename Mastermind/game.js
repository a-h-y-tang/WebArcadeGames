// Hard Questions: the rules. Nothing here touches the page; ui.js shows `game`.
// Stones are numbers, places in STONES. A row is a list of them.

const MAX_CHANCES = 3;
const PER_QUESTION = 100; // times the question's number
const PER_GUESS = 50;     // for each guess left over
const PER_CHANCE = 500;   // for each chance left after the twelfth question

// phase: 'menu' no game in hand
//        'ask'  a hidden row is being looked for
//        'told' it was found or missed, and is shown
//        'over' the chances are gone, or the twelfth question is answered
let game = blank();

function blank() {
    return {
        phase: 'menu',
        won: false,
        question: 0,  // from 0
        code: [],     // the hidden row
        guesses: [],  // { row, inPlace, elsewhere }
        row: [],      // the row being laid, null where empty
        at: 0,        // the place the next stone goes to, or null when the row is full
        hint: null,   // the place a hint has opened
        chances: MAX_CHANCES,
        score: 0,
        gained: null, // what the last question brought: { points, bonus }
    };
}

const rules = () => QUESTIONS[game.question];
const guessesLeft = () => rules().guesses - game.guesses.length;
const same = (a, b) => a.length === b.length && a.every((s, i) => s === b[i]);
const isFound = () => game.guesses.some((g) => same(g.row, game.code));

/** Counts the stones in place, then those elsewhere, no stone more often than the code has it. */
function markRow(row, code) {
    const inPlace = row.filter((s, i) => s === code[i]).length;
    const rest = code.filter((s, i) => s !== row[i]);
    let elsewhere = 0;
    row.forEach((s, i) => {
        const k = s === code[i] ? -1 : rest.indexOf(s);
        if (k < 0) return;
        rest.splice(k, 1);
        elsewhere++;
    });
    return { inPlace, elsewhere };
}

/** A random hidden row for a question. */
function hideRow({ places, stones, repeats }) {
    const bag = Array.from({ length: stones }, (_, i) => i);
    return Array.from({ length: places }, () => {
        const k = Math.floor(Math.random() * bag.length);
        return repeats ? bag[k] : bag.splice(k, 1)[0];
    });
}

// ---------------------------------------------------------------------
// Play
// ---------------------------------------------------------------------

/** Starts at a question (from 0). `code` sets its hidden row, for tests. */
function newGame(question, code) {
    game = blank();
    pose(question, code);
}

function pose(question, code) {
    const q = QUESTIONS[question];
    Object.assign(game, {
        phase: 'ask', question, code: code || hideRow(q), guesses: [], hint: null, gained: null,
    });
    clearRow();
}

function clearRow() {
    if (game.phase !== 'ask') return;
    game.row = new Array(rules().places).fill(null);
    game.at = 0;
    saveGame();
}

/** Lays a stone in the chosen place and moves on to the next gap. */
function layStone(stone) {
    if (game.phase !== 'ask' || game.at === null || !(stone >= 0 && stone < rules().stones)) return false;
    game.row[game.at] = stone;
    const { length } = game.row;
    const next = game.row.map((_, i) => (game.at + 1 + i) % length).find((i) => game.row[i] === null);
    game.at = next === undefined ? null : next;
    saveGame();
    return true;
}

/** Takes the stone from the chosen place, or else the one before it, or else the last. */
function takeStone() {
    if (game.phase !== 'ask') return;
    const { row, at } = game;
    const filled = row.flatMap((s, i) => (s === null ? [] : [i]));
    if (!filled.length) return;
    const from = at !== null && filled.filter((i) => i <= at).pop();
    game.at = typeof from === 'number' ? from : filled.pop();
    row[game.at] = null;
    saveGame();
}

function choosePlace(i) {
    if (game.phase !== 'ask' || !(i >= 0 && i < rules().places)) return;
    game.at = i;
    saveGame();
}

/** Opens one place, for half the question's points. False if it cannot be asked for now. */
function takeHint() {
    if (game.phase !== 'ask' || game.hint !== null) return false;
    const last = game.guesses.length ? game.guesses[game.guesses.length - 1].row : [];
    const unknown = game.code.flatMap((s, i) => (s === last[i] ? [] : [i]));
    game.hint = unknown[Math.floor(Math.random() * unknown.length)];
    saveGame();
    return true;
}

/** Tries the row that was laid. Returns { ok, reason }; reason is 'closed', 'short' or 'again'. */
function submitRow() {
    if (game.phase !== 'ask') return { ok: false, reason: 'closed' };
    const { row } = game;
    if (row.includes(null)) return { ok: false, reason: 'short' };
    if (game.guesses.some((g) => same(g.row, row))) return { ok: false, reason: 'again' };

    game.guesses.push({ row, ...markRow(row, game.code) });
    clearRow();
    if (isFound() || guessesLeft() === 0) finishQuestion();
    saveGame();
    return { ok: true };
}

/** Lays and tries a whole row at once. */
function askRow(row) {
    game.row = [...row];
    return submitRow();
}

function finishQuestion() {
    const gained = { points: 0, bonus: 0 };
    if (isFound()) {
        gained.points = PER_QUESTION * (game.question + 1) + PER_GUESS * guessesLeft();
        if (game.hint !== null) gained.points /= 2;
        if (game.question === QUESTIONS.length - 1) gained.bonus = PER_CHANCE * game.chances;
    } else {
        game.chances--;
    }
    game.score += gained.points + gained.bonus;
    game.gained = gained;
    game.phase = 'told';
}

/** Whether nothing follows the question just finished. */
const isLast = () => game.chances === 0 || (isFound() && game.question === QUESTIONS.length - 1);

/** Leaves a finished question for the next one, the same one again after a miss, or the end. */
function next() {
    if (game.phase !== 'told') return;
    if (isLast()) {
        // Not saved: until the score is dealt with, a reload comes back to the finished question.
        game.won = game.chances > 0;
        game.phase = 'over';
        return;
    }
    if (isFound()) return pose(game.question + 1);
    let code;
    do code = hideRow(rules()); while (same(code, game.code));
    pose(game.question, code);
}

// ---------------------------------------------------------------------
// The game in hand, kept over a reload
// ---------------------------------------------------------------------

function saveGame() {
    store.set(SAVE_KEY, JSON.stringify({ ...game, guesses: game.guesses.map((g) => g.row) }));
}

/** Ends the game in hand and forgets it. */
function closeGame() {
    game = blank();
    store.set(SAVE_KEY, '');
}

/** Takes up the saved game. False if there is none, or it does not make sense. */
function restoreGame() {
    const s = store.getJSON(SAVE_KEY);
    if (!s || !['ask', 'told'].includes(s.phase) || !isCount(s.question) || s.question >= QUESTIONS.length) return false;
    const q = QUESTIONS[s.question];
    const isStone = (n) => isCount(n) && n < q.stones;
    const isPlace = (n) => isCount(n) && n < q.places;
    const isRow = (r, fits) => Array.isArray(r) && r.length === q.places && r.every(fits);
    const sound = isRow(s.code, isStone)
        && Array.isArray(s.guesses) && s.guesses.length <= q.guesses && s.guesses.every((r) => isRow(r, isStone))
        && isRow(s.row, (n) => n === null || isStone(n))
        && (isPlace(s.at) || (s.at === null && !s.row.includes(null)))
        && (s.hint === null || isPlace(s.hint))
        && isCount(s.chances) && s.chances <= MAX_CHANCES && isCount(s.score);
    if (!sound) return false;

    const hit = s.guesses.findIndex((r) => same(r, s.code));
    if (hit >= 0 && hit !== s.guesses.length - 1) return false;
    const finished = hit >= 0 || s.guesses.length === q.guesses;
    if (finished !== (s.phase === 'told')) return false;
    if (s.chances === 0 && (!finished || hit >= 0)) return false;
    if (finished && !(s.gained && isCount(s.gained.points) && isCount(s.gained.bonus))) return false;

    game = {
        ...blank(),
        phase: s.phase,
        question: s.question,
        code: s.code,
        guesses: s.guesses.map((row) => ({ row, ...markRow(row, s.code) })),
        row: s.row,
        at: s.at,
        hint: s.hint,
        chances: s.chances,
        score: s.score,
        gained: finished ? { points: s.gained.points, bonus: s.gained.bonus } : null,
    };
    return true;
}
