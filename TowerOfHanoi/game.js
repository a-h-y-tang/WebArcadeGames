// Stone upon Stone: the state of play and everything that changes it. The page
// (ui.js) and the picture (draw.js) only read it, through refresh() and show().

// 'menu'     nothing is being built
// 'playing'  stones can be carried
// 'paused'
// 'between'  a course of the journey is finished, the next not begun
// 'finished' the journey is over
// 'done'     a practice building is finished
let state = 'menu';
let mode = 'journey'; // or 'practice'
let courseIndex = 0;
let course = COURSES[0];
let pegs = startPegs(course);
let solver = null;
let par = 0;
let selected = null; // the place whose top stone is lifted
let moves = 0; // never goes down, so undo cannot buy back a perfect course
let hints = 0;
let restarts = 0;
let total = 0; // points of the courses finished on this journey
let log = []; // the moves that lead to this building, for undo and the save
let hinted = null; // the move [from, to] on show
let restartAsked = false;
let assisted = false; // practice: Show me or a hint was used
let solving = false;
let solveTimer = 0;
let resumeTo = 'playing'; // the state a pause goes back to

const placeName = (i) => PLACE_NAMES[course.places][i];
const canMove = (from, to) => isLegal(pegs, from, to, course.road);
const bestMove = () => solver.next(pegs);
const isBuilt = () => pegs[course.places - 1].length === course.stones;

// --- Starting -------------------------------------------------------------

function begin(newCourse) {
    stopSolving();
    if (newCourse !== course || !solver) solver = createSolver(newCourse);
    course = newCourse;
    par = solver.distance(startPegs(course));
    hints = 0;
    restarts = 0;
    assisted = false;
    clearBoard();
    state = 'playing';
}

/** Puts every stone back where the course began. */
function clearBoard() {
    pegs = startPegs(course);
    log = [];
    moves = 0;
    selected = null;
    hinted = null;
    restartAsked = false;
    stopMotion();
}

function startJourney(index = 0) {
    total = 0;
    startCourse(index);
}

function startCourse(index) {
    mode = 'journey';
    courseIndex = index;
    begin(COURSES[index]);
    hideOverlay();
    say(taskText());
    refresh();
}

function startPractice(stones) {
    mode = 'practice';
    begin({ stones, places: 3, road: 'open' });
    hideOverlay();
    say(taskText());
    refresh();
}

function taskText() {
    const task = `Bring every stone to the ${placeName(course.places - 1)}.`;
    if (course.road === 'next') return `${task} The roads join each place to the next place only.`;
    if (course.road === 'round') return `${task} The road goes one way round: Quarry, Yard, Temple, Quarry.`;
    return courseIndex === 0 && mode === 'journey' && !moves ? `${task} Choose a place to lift its top stone.` : task;
}

// --- Carrying -------------------------------------------------------------

/** Carries the top stone of one place to another. Returns whether it was allowed. */
function moveStone(from, to, start) {
    if (state !== 'playing' || !canMove(from, to)) return false;
    animateMove(from, to, start);
    pegs[to].push(pegs[from].pop());
    log.push([from, to]);
    moves++;
    afterChange();
    if (isBuilt()) finishBuilding();
    else say(taskText());
    refresh();
    return true;
}

/** What every change to the board has in common. */
function afterChange() {
    selected = null;
    hinted = null;
    restartAsked = false;
    saveJourney();
}

/** A place was chosen by a click, a tap or a key: lift, set down or put back. */
function handlePegClick(i) {
    if (state !== 'playing' || i < 0 || i >= pegs.length) return;
    stopSolving();
    restartAsked = false;
    if (selected === null) {
        if (pegs[i].length) {
            selected = i;
            stopMotion(); // it may still be on its way here
            say(`Lifted from the ${placeName(i)}. Choose where to set it down.`);
        } else say(`There is no stone in the ${placeName(i)} to lift.`);
    } else if (selected === i) {
        putBack();
    } else if (!moveStone(selected, i)) {
        say(refusal(selected, i));
        // With a road, the player most likely meant to lift the smaller stone.
        if (hasRoad(course.road, course.places, selected, i)) selected = i;
    }
    refresh();
}

function putBack() {
    selected = null;
    say(taskText());
    refresh();
}

function refusal(from, to) {
    return hasRoad(course.road, course.places, from, to)
        ? 'A larger stone cannot rest on a smaller one.'
        : `There is no road from the ${placeName(from)} to the ${placeName(to)} here.`;
}

function undo() {
    if (state !== 'playing' || !log.length) return;
    stopSolving();
    const [from, to] = log.pop();
    animateMove(to, from);
    pegs[from].push(pegs[to].pop());
    afterChange();
    say('Put back. The move still counts.');
    refresh();
}

function askHint() {
    if (state !== 'playing') return;
    stopSolving();
    selected = null;
    restartAsked = false;
    if (!hinted) {
        hinted = bestMove();
        hints++;
        assisted = true;
        saveJourney();
    }
    const [from, to] = hinted;
    say(`Hint: carry stone ${topOf(pegs[from])} from the ${placeName(from)} to the ${placeName(to)}.`);
    refresh();
}

/** In a journey a restart costs points, so it has to be asked for twice. */
function askRestart() {
    if (state !== 'done' && (state !== 'playing' || !moves)) return;
    if (mode === 'practice') {
        startPractice(course.stones);
        return;
    }
    if (!restartAsked) {
        restartAsked = true;
        say(`Begin this course again for ${RESTART_COST} points? Press Restart again.`);
        return;
    }
    restarts++;
    clearBoard();
    saveJourney();
    say(taskText());
    refresh();
}

// --- Show me --------------------------------------------------------------

/** Practice only: finishes the building from wherever the stones are. */
function solve() {
    if (mode !== 'practice') return;
    if (state === 'done') startPractice(course.stones);
    if (state !== 'playing') return;
    stopSolving();
    solving = true;
    assisted = true;
    const pause = Math.max(110, Math.min(420, 15000 / solver.distance(pegs)));
    const step = () => {
        moveStone(...bestMove());
        if (state === 'playing') solveTimer = setTimeout(step, pause);
        else solving = false;
    };
    step();
}

function stopSolving() {
    clearTimeout(solveTimer);
    solving = false;
}

// --- Finishing ------------------------------------------------------------

function finishBuilding() {
    const perfect = moves === par;
    if (mode === 'practice') {
        state = 'done';
        if (!assisted) saveBest(course.stones, moves);
        say(`Built in ${moves} moves${perfect ? ', the fewest there are' : `. It can be done in ${par}`}.`);
        return;
    }
    const points = coursePoints({ par, moves, hints, restarts });
    total += points;
    state = 'between';
    say(`Course finished: ${points} points.`);
    if (courseIndex === COURSES.length - 1) {
        endJourney();
        showSoon('finished');
        return;
    }
    if (courseIndex + 2 > loadReached()) store.set(REACHED_KEY, courseIndex + 2);
    writeSave({ course: courseIndex + 1, total, moves: 0, hints: 0, restarts: 0, log: [] });
    showSoon('between', { points, perfect });
}

/** Ends the journey here, keeping the points of the courses already finished. */
function finishJourney() {
    endJourney();
    show('finished');
}

/** The score stays saved until it is signed, so a closed page does not lose it. */
function endJourney() {
    stopSolving();
    state = 'finished';
    if (rankOf(total) < 0) store.remove(SAVE_KEY);
    else writeSave({ course: courseIndex, total, moves: 0, hints: 0, restarts: 0, log: [], finished: true });
}

function signScore(name) {
    const rank = addScore(name, total, courseIndex + 1);
    store.set(NAME_KEY, cleanName(name));
    store.remove(SAVE_KEY);
    return rank;
}

// --- Saving ---------------------------------------------------------------

const writeSave = (save) => store.set(SAVE_KEY, JSON.stringify(save));

function saveJourney() {
    if (mode === 'journey') writeSave({ course: courseIndex, total, moves, hints, restarts, log });
}

function continueJourney() {
    const save = loadSave();
    if (!save) {
        show('menu');
        return;
    }
    startCourse(save.course);
    ({ total, moves, hints, restarts, log, pegs } = save);
    if (save.finished) finishJourney();
    else refresh();
}

function saveBest(stones, count) {
    const best = loadBest();
    if (best[stones] && best[stones] <= count) return;
    best[stones] = count;
    store.set(BEST_KEY, JSON.stringify(best));
}

// --- Pausing --------------------------------------------------------------

function pause() {
    if (state !== 'playing' && state !== 'done') return;
    stopSolving();
    selected = null;
    resumeTo = state;
    state = 'paused';
    show('paused');
}

function resume() {
    if (state !== 'paused') return;
    state = resumeTo;
    hideOverlay();
    refresh();
}
