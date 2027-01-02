// Land of Inheritance: the rules. The ground is divided into fields, each with one stone
// in it and as many squares as the number on the stone.
//
// ui.js and draw.js read what is here; refresh(), showScreen() and hideOverlay() are in
// ui.js. A field set by a hint has `fixed: true`.

const GROUND_POINTS = 10; // for each square the player allotted
const CARE_POINTS = 10;   // for each such square, if no field was marked in vain
const EXTRA_COST = 20;    // for each field of the right size over the fewest, from care only
const CORRECTION_COST = 100;
const UNDO_LIMIT = 200;

// The journey
let state = 'menu';     // menu, playing, cleared or over
let underway = false;   // there is a journey to go on with
let won = false;        // it went all the way
let land = 1;           // from 1
let score = 0;
let reached = loadReached();
let earned = null;      // what the last land paid: { ground, care, corrections, total }
let nextSeed = 0;       // the land to come, settled when the one before it is finished

// The land
let seed = 0;
let size = 0;
let stones = [];
let answer = [];        // the field of each stone
let fields = [];        // what is marked now. The list is replaced, never changed.
let marked = 0;         // fields of the right size the player has marked, those cleared again too
let corrections = 0;    // hints that took wrong fields away
let undos = [];         // { fields } before each change, with `was` if the land itself changed

const freshSeed = () => Math.floor(Math.random() * 2 ** 32);

function layOut(n, newSeed) {
    land = n;
    seed = newSeed;
    size = LANDS[n - 1].size;
    ({ stones, answer } = makeLand(size, LANDS[n - 1].most, seed));
    fields = [];
    marked = 0;
    corrections = 0;
    undos = [];
}

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

/** Which stone is in a field, or -1. A field that is marked never has more than one. */
const stoneIn = (field) => stones.findIndex((s) => holds(field, s.r, s.c));
const fieldAt = (r, c) => fields.find((f) => holds(f, r, c));
const isExact = (field) => stones[stoneIn(field)].n === areaOf(field);
const isRight = (field) => isSame(field, answer[stoneIn(field)]);
const exactCount = () => fields.filter(isExact).length;
// The stones add up to the whole ground and no field overlaps another, so this is enough.
const isDivided = () => exactCount() === stones.length;

/** Why a field may not be marked, or null. */
function whyNot(field) {
    if (field.r < 0 || field.c < 0 || field.r + field.h > size || field.c + field.w > size) return 'outside';
    if (areaOf(field) < MIN_FIELD) return 'small';
    if (fields.some((f) => overlaps(f, field))) return 'taken';
    const held = stones.filter((s) => holds(field, s.r, s.c)).length;
    if (held === 1) return null;
    return held ? 'many' : 'none';
}

// ---------------------------------------------------------------------------
// Moves
// ---------------------------------------------------------------------------

function change(next) {
    undos.push({ fields });
    if (undos.length > UNDO_LIMIT) undos.shift();
    fields = next;
}

/** After anything that changes the land: finish it if it is done, and save. Returns true. */
function settle() {
    if (isDivided()) finishLand();
    else saveJourney();
    refresh();
    return true;
}

// Each move returns whether it changed anything.

function markField({ r, c, w, h }) {
    const field = { r, c, w, h };
    if (state !== 'playing' || whyNot(field)) return false;
    change([...fields, field]);
    if (isExact(field)) marked++;
    return settle();
}

function clearField(r, c) {
    const field = fieldAt(r, c);
    if (state !== 'playing' || !field || field.fixed) return false;
    change(fields.filter((f) => f !== field));
    return settle();
}

function undo() {
    if (state !== 'playing' || !undos.length) return false;
    const last = undos.pop();
    if (last.was) {
        const rest = undos;
        layOut(land, last.was.seed);
        ({ marked, corrections } = last.was);
        undos = rest;
    }
    fields = last.fields;
    return settle();
}

/** Clears everything but the fields set by hints. */
function restartLand() {
    if (state !== 'playing' || fields.every((f) => f.fixed)) return false;
    change(fields.filter((f) => f.fixed));
    return settle();
}

/** Casts the lot again: other stones on ground of the same size. */
function newLand() {
    if (state !== 'playing') return false;
    const before = [...undos, { fields, was: { seed, marked, corrections } }];
    layOut(land, freshSeed());
    undos = before;
    return settle();
}

/**
 * Takes away every field that is not right or, if none is wrong, reasons its way to one
 * more and sets it for good. Returns what it did: { kind: 'wrong', count }, or
 * { kind: 'field' } with what findField() found.
 */
function giveHint() {
    if (state !== 'playing') return null;
    const right = fields.filter(isRight);
    const count = fields.length - right.length;
    let done = { kind: 'wrong', count };
    if (count) {
        corrections++;
        fields = right;
    } else {
        const choices = stones.map((s) => (fieldAt(s.r, s.c) ? []
            : fieldsFor(s, stones, size).filter((option) => !fields.some((f) => overlaps(f, option)))));
        done = { kind: 'field', ...findField(choices, size) };
        fields = [...fields, { ...done.field, fixed: true }];
    }
    undos = []; // there is no going back to before a hint
    settle();
    return done;
}

// ---------------------------------------------------------------------------
// The journey
// ---------------------------------------------------------------------------

function startJourney(n, firstSeed = freshSeed()) {
    layOut(n, firstSeed);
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

function nextLand() {
    layOut(land + 1, nextSeed);
    resumeJourney();
}

function finishLand() {
    const own = fields.filter((f) => !f.fixed);
    const squares = own.reduce((sum, f) => sum + areaOf(f), 0);
    const ground = squares * GROUND_POINTS;
    const care = Math.max(0, squares * CARE_POINTS - (marked - own.length) * EXTRA_COST);
    const total = Math.max(0, ground + care - corrections * CORRECTION_COST);
    earned = { ground, care, corrections: ground + care - total, total };
    score += total;
    keepBest(land, total);
    // Read again, as another tab may have gone further.
    reached = Math.max(reached, loadReached(), Math.min(land + 1, LANDS.length));
    store.set(REACHED_KEY, reached);

    if (land === LANDS.length) {
        won = true;
        endJourney();
    } else {
        nextSeed = freshSeed();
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

/** The most a journey can have earned before it comes to a land. */
const mostBefore = (n) => LANDS.slice(0, n - 1)
    .reduce((sum, l) => sum + l.size ** 2 * (GROUND_POINTS + CARE_POINTS), 0);

function saveJourney() {
    if (!underway) return;
    // A land that has been finished is paid for: the save is at the start of the next.
    const now = state === 'cleared'
        ? { land: land + 1, seed: nextSeed, marked: 0, corrections: 0, fields: [] }
        : { land, seed, marked, corrections, fields };
    store.set(JOURNEY_KEY, JSON.stringify({ ...now, score }));
}

/** Puts the saved journey back, if there is one that could have happened. */
function restoreJourney() {
    const saved = loadJourney();
    if (!saved || !isLand(saved.land) || !isCount(saved.score) || saved.score > mostBefore(saved.land)
        || !isCount(saved.seed) || saved.seed >= 2 ** 32) return;
    layOut(saved.land, saved.seed);
    score = saved.score;
    underway = true;

    for (const f of Array.isArray(saved.fields) ? saved.fields : []) {
        if (!f || ![f.r, f.c, f.w, f.h].every(isCount)) continue;
        const field = { r: f.r, c: f.c, w: f.w, h: f.h };
        if (whyNot(field)) continue;
        if (f.fixed === true && isRight(field)) field.fixed = true;
        fields = [...fields, field];
    }
    if (isDivided()) fields = []; // it would have been paid for already
    const own = fields.filter((f) => !f.fixed && isExact(f)).length;
    marked = Math.max(isCount(saved.marked) ? saved.marked : 0, own);
    corrections = isCount(saved.corrections) ? saved.corrections : 0;
}
