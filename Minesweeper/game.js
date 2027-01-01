// Wheat and Tares: a journey through the fields. This file holds what is being
// played; ui.js draws it and passes on what the player does.

/** { field, score, tries, hints, secs, ended }, or null. Hints and seconds are for this field. */
let journey = null;
/** `state` is 'idle', 'playing' or 'over' (won or lost, until the next field). */
let game = { state: 'idle', plot: newPlot(FIELDS[0]), hint: null };
/** What the last field came to, for the result screen. */
let result = null;

/** How long a finished field is shown before its result, in milliseconds. */
const pace = { won: 1300, lost: 2000 };
let resultTimer = 0;
let overSince = 0; // when the last field was finished, on the page's clock

// ---------------------------------------------------------------------------
// The clock runs from the first square gathered, and only while the field is in
// sight. `since` is when it was last started, or null while it is stopped.
// ---------------------------------------------------------------------------
let since = null;

const elapsed = () => (journey ? journey.secs : 0) + (since === null ? 0 : (performance.now() - since) / 1000);

function startClock() {
    if (since === null && game.state === 'playing' && game.plot.tare) since = performance.now();
}

function stopClock() {
    if (since === null) return;
    journey.secs = elapsed();
    since = null;
}

// ---------------------------------------------------------------------------
// Journeys
// ---------------------------------------------------------------------------
function save() {
    const seconds = Math.floor(elapsed());
    saveJourney(journey && { ...journey, secs: seconds }, game.state === 'playing' ? game.plot : null);
}

function newJourney(field) {
    journey = { field, score: 0, tries: TRIES, hints: 0, secs: 0, ended: false };
    playField();
}

/** Starts this journey's field, or goes back to `plot` if some of it is gathered. */
function playField(plot = null) {
    clearTimeout(resultTimer);
    since = null;
    if (!plot) Object.assign(journey, { hints: 0, secs: 0 });
    game = { state: 'playing', plot: plot || newPlot(FIELDS[journey.field - 1]), hint: null };
    result = null;
    save();
    showField();
    startClock();
}

/** Takes up whatever was saved when the page was last closed. */
function restoreJourney() {
    const saved = loadJourney();
    if (!saved) return;
    const { plot, ...rest } = saved;
    journey = rest;
    if (journey.ended) {
        result = { kind: 'ended', field: journey.field, score: journey.score, tries: journey.tries };
        game = { state: 'over', plot: newPlot(FIELDS[journey.field - 1]), hint: null };
        return;
    }
    game = { state: 'playing', plot: plot || newPlot(FIELDS[journey.field - 1]), hint: null };
}

/** Gathers a square, or the rest around an open number. Returns how many were opened. */
function act(i) {
    if (game.state !== 'playing') return 0;
    const opened = gather(game.plot, i).length;
    if (!opened) return 0;
    game.hint = null;
    startClock();
    if (rootedUp(game.plot) >= 0) finishField(false);
    else if (isCleared(game.plot)) finishField(true);
    else save();
    render();
    return opened;
}

function toggleMark(i) {
    const { plot, state } = game;
    if (state !== 'playing' || plot.open[i]) return false;
    plot.mark[i] = !plot.mark[i];
    save();
    render();
    return true;
}

/** Points out a square that is surely wheat. Asking again before using it is free. */
function showHint() {
    if (game.state !== 'playing' || game.hint) return;
    if (!game.plot.tare) {
        game.hint = { square: null, why: [] };
    } else {
        game.hint = findHint(game.plot) || { square: null, why: [], none: true };
        if (game.hint.square !== null) journey.hints++;
    }
    save();
    render();
}

function finishField(won) {
    stopClock();
    game.state = 'over';
    overSince = performance.now();
    const { field } = journey;
    const secs = Math.floor(journey.secs);
    if (won) {
        game.plot.mark = game.plot.tare.slice(); // a tidy finish: every tare is bound
        const points = pointsFor(field, secs, journey.hints);
        const finished = field === FIELDS.length;
        journey.score += points + (finished ? TRY_BONUS * journey.tries : 0);
        journey.ended = finished;
        if (!finished) reach(++journey.field);
        // Before the new time is kept, so that the old one can be told.
        result = { kind: finished ? 'finished' : 'won', field, secs, points, before: loadBest(field) };
        keepBest(field, secs);
    } else {
        journey.tries--;
        journey.ended = journey.tries === 0;
        result = { kind: journey.ended ? 'ended' : 'lost', field };
    }
    Object.assign(result, { score: journey.score, tries: journey.tries });
    save(); // at once: a try lost is not won back by closing the page
    clearTimeout(resultTimer);
    resultTimer = setTimeout(() => showScreen('result'), won ? pace.won : pace.lost);
}

function endJourney() {
    if (!journey) return;
    clearTimeout(resultTimer);
    since = null;
    journey.ended = true;
    game.state = 'over';
    result = { kind: 'ended', field: journey.field, score: journey.score, tries: journey.tries };
    save();
    showScreen('result');
}

/** Puts an ended journey's score in the list, if it makes it, and forgets the journey. */
function signScore(name) {
    const rank = addScore(name, result.score, result.field);
    journey = null;
    save();
    return rank;
}
