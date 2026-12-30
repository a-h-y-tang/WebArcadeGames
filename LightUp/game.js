// Light Up: the rules. Set lamps so that every square is lit, no lamp shines on
// another, and each numbered stone has that many lamps beside it.
//
// Squares are numbered along the rows from 0. ui.js and draw.js read what is here;
// refresh(), showScreen() and hideOverlay() are in ui.js.

const LIGHT_POINTS = 50; // for each lamp the room needs
const CARE_POINTS = 50;  // for each such lamp, if none is wasted
const WASTE_COST = 10;   // for each lamp set over the fewest, from care only
const HINT_COST = 100;
const UNDO_LIMIT = 200;

// The journey
let state = 'menu';     // menu, playing, cleared or over
let underway = false;   // there is a journey to go on with
let won = false;        // it went all the way
let room = 1;           // from 1
let score = 0;
let reached = loadReached();
let earned = null;      // what the last room paid: { light, care, hints, total }

// The room
let size = 0;
let map = null;         // its squares, from mapRoom in solver.js
let answer = [];        // the squares its lamps belong on
let lamps = new Set();
let marks = new Set();  // squares the player has noted as having no lamp
let fixed = new Set();  // lamps set by a hint: they stay
let placed = 0;         // lamps the player has set, those taken up again too
let hints = 0;
let undos = [];         // { lamps, marks } before each change

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

function loadRoom(n) {
    let stones;
    room = n;
    ({ size, stones, answer } = readRoom(ROOMS[n - 1]));
    map = mapRoom(size, stones);
    lamps = new Set();
    marks = new Set();
    fixed = new Set();
    placed = 0;
    hints = 0;
    undos = [];
}

const isFloor = (i) => map.stones[i] === null;
const isLit = (i) => isFloor(i) && (lamps.has(i) || map.sees[i].some((j) => lamps.has(j)));
/** Whether the lamp on a square shines on another. */
const clashes = (i) => lamps.has(i) && map.sees[i].some((j) => lamps.has(j));
const lampsBeside = (i) => map.beside[i].filter((j) => lamps.has(j)).length;
const darkCount = () => map.stones.filter((_, i) => isFloor(i) && !isLit(i)).length;

/** How a stone stands: plain, short of lamps, right, or over. */
function stoneState(i) {
    const wanted = map.stones[i];
    if (wanted < 0) return 'plain';
    const have = lampsBeside(i);
    return have === wanted ? 'right' : have < wanted ? 'short' : 'over';
}

const anyStone = (kind) => map.stones.some((_, i) => !isFloor(i) && stoneState(i) === kind);
const anyClash = () => [...lamps].some(clashes);
const isSolved = () => !darkCount() && !anyClash() && !anyStone('short') && !anyStone('over');

// ---------------------------------------------------------------------------
// Moves
// ---------------------------------------------------------------------------

/** Notes the board so that undo can come back to it. The sets are replaced by copies. */
function remember() {
    undos.push({ lamps, marks });
    if (undos.length > UNDO_LIMIT) undos.shift();
    lamps = new Set(lamps);
    marks = new Set(marks);
}

/** After anything that changes the board: light the room if it is done, and save. Returns true. */
function settle() {
    if (isSolved()) clearRoom();
    else saveJourney();
    refresh();
    return true;
}

// Each move returns whether it changed anything.

function toggleLamp(i) {
    if (state !== 'playing' || !isFloor(i) || fixed.has(i)) return false;
    remember();
    marks.delete(i);
    if (!lamps.delete(i)) {
        lamps.add(i);
        placed++;
    }
    return settle();
}

function toggleMark(i) {
    if (state !== 'playing' || !isFloor(i) || lamps.has(i)) return false;
    remember();
    if (!marks.delete(i)) marks.add(i);
    return settle();
}

function undo() {
    if (state !== 'playing' || !undos.length) return false;
    ({ lamps, marks } = undos.pop());
    return settle();
}

/** Clears everything but the lamps set by hints. */
function restartRoom() {
    if (state !== 'playing' || lamps.size + marks.size === fixed.size) return false;
    remember();
    lamps = new Set(fixed);
    marks.clear();
    return settle();
}

/**
 * Takes away everything that is not right or, if nothing is wrong, reasons its way
 * to one lamp and sets it for good. Returns what it did: { kind: 'wrong' } or what
 * findLamp() found.
 */
function giveHint() {
    if (state !== 'playing') return null;
    const right = new Set(answer);
    const kept = { lamps: [...lamps].filter((i) => right.has(i)), marks: [...marks].filter((i) => !right.has(i)) };
    const wrong = kept.lamps.length < lamps.size || kept.marks.length < marks.size;
    const found = wrong ? { kind: 'wrong' } : findLamp(map, lamps, marks);
    if (!found) return null;

    lamps = new Set(kept.lamps);
    marks = new Set(kept.marks);
    if (!wrong) {
        for (const i of found.marks) marks.add(i);
        lamps.add(found.lamp);
        fixed.add(found.lamp);
    }
    hints++;
    undos = []; // there is no going back to before a hint
    settle();
    return found;
}

// ---------------------------------------------------------------------------
// The journey
// ---------------------------------------------------------------------------

function startJourney(n) {
    loadRoom(n);
    score = 0;
    won = false;
    earned = null;
    underway = true;
    resumeJourney();
}

function resumeJourney() {
    state = 'playing';
    saveJourney();
    hideOverlay();
    refresh();
}

function nextRoom() {
    loadRoom(room + 1);
    resumeJourney();
}

function clearRoom() {
    const wasted = Math.max(0, placed - (answer.length - fixed.size));
    const light = answer.length * LIGHT_POINTS;
    const care = Math.max(0, answer.length * CARE_POINTS - wasted * WASTE_COST);
    const total = Math.max(0, light + care - hints * HINT_COST);
    earned = { light, care, hints: light + care - total, total };
    score += total;
    keepBest(room, total);
    // Read again, as another tab may have gone further.
    reached = Math.max(reached, loadReached(), Math.min(room + 1, ROOMS.length));
    store.set(REACHED_KEY, reached);

    if (room === ROOMS.length) {
        won = true;
        endJourney();
    } else {
        state = 'cleared';
        saveJourney();
        showScreen('cleared');
    }
}

function endJourney() {
    underway = false;
    state = 'over';
    store.set(JOURNEY_KEY, '');
    showScreen('over');
    refresh();
}

/** The most a journey can have earned before it comes to a room. */
const mostBefore = (n) => ROOMS.slice(0, n - 1)
    .reduce((sum, r) => sum + readRoom(r).answer.length * (LIGHT_POINTS + CARE_POINTS), 0);

function saveJourney() {
    if (!underway) return;
    // A room that has been lit is paid for: the save is at the start of the next.
    const board = state === 'cleared'
        ? { room: room + 1, placed: 0, hints: 0, lamps: [], marks: [], fixed: [] }
        : { room, placed, hints, lamps: [...lamps], marks: [...marks], fixed: [...fixed] };
    store.set(JOURNEY_KEY, JSON.stringify({ ...board, score }));
}

/** Puts the saved journey back on the board, if there is one that could have happened. */
function restoreJourney() {
    const saved = loadJourney();
    if (!saved || !isRoom(saved.room) || !isCount(saved.score) || saved.score > mostBefore(saved.room)) return;
    loadRoom(saved.room);
    score = saved.score;
    underway = true;

    const squares = (list) => (Array.isArray(list) ? list.filter((i) => isCount(i) && isFloor(i)) : []);
    lamps = new Set(squares(saved.lamps));
    if (isSolved()) lamps.clear(); // it would have been paid for already
    marks = new Set(squares(saved.marks).filter((i) => !lamps.has(i)));
    fixed = new Set(squares(saved.fixed).filter((i) => lamps.has(i) && answer.includes(i)));
    placed = Math.max(isCount(saved.placed) ? saved.placed : 0, lamps.size - fixed.size);
    hints = Math.max(isCount(saved.hints) ? saved.hints : 0, fixed.size);
}
