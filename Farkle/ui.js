// Handfuls of Purpose: the dice and the words around them, the menus and input.

const byId = (id) => document.getElementById(id);
const wrap = byId('wrap');
const overlay = byId('overlay');
const btnStart = byId('btn-start');
const btnHome = byId('btn-home');
const nameForm = byId('name-form');
const nameInput = byId('name-input');

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const num = (n) => n.toLocaleString('en-US');

// ---------------------------------------------------------------------------
// The dice
// ---------------------------------------------------------------------------

// Nine places for a pip, left to right and top to bottom, and the faces that use each.
const PIPS = [[2, 3, 4, 5, 6], [], [4, 5, 6], [6], [1, 3, 5], [6], [4, 5, 6], [], [2, 3, 4, 5, 6]];

const dieButtons = Array.from({ length: DICE }, (_, i) => {
    const die = document.createElement('button');
    die.type = 'button';
    die.className = 'die';
    for (let p = 0; p < PIPS.length; p++) die.append(document.createElement('i'));
    die.addEventListener('click', () => toggle(i));
    byId('dice').append(die);
    return die;
});

const MARK_WORDS = ['', ', picked', ', kept'];

function renderDice(r) {
    const can = pickable(r);
    dieButtons.forEach((die, i) => {
        const face = r.dice[i] || 0;
        die.className = `die${face ? '' : ' blank'}${['', ' picked', ' kept'][r.marks[i] || 0]}${can[i] ? ' scores' : ''}`;
        [...die.children].forEach((pip, p) => pip.classList.toggle('on', PIPS[p].includes(face)));
        die.setAttribute('aria-label', face
            ? `Die ${i + 1}: ${face}${MARK_WORDS[r.marks[i]]}${can[i] || r.marks[i] === KEPT ? '' : ', scores nothing'}`
            : `Die ${i + 1}: not rolled`);
        die.setAttribute('aria-pressed', r.marks[i] === PICKED);
        die.setAttribute('aria-disabled', !can[i]);
    });
}

/** Tumbles the dice that were just thrown. */
function showThrow() {
    dieButtons.forEach((die, i) => {
        if (run.marks[i] === KEPT || !die.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const turn = (i % 2 ? -1 : 1) * 200;
        die.animate([
            { transform: `translateY(-30%) rotate(${turn}deg) scale(0.8)`, opacity: 0.3 },
            { transform: 'none', opacity: 1 },
        ], { duration: 260 + i * 40, easing: 'cubic-bezier(.2,.8,.3,1.2)' });
    });
}

// ---------------------------------------------------------------------------
// Around the dice
// ---------------------------------------------------------------------------

/** The run on show: a field that has just ended stays up until its result is read. */
const shownRun = () => (result ? result.shown : run) || { mode: 'fields', field: pick, score: 0, tries: TRIES, day: 1, home: 0, ...freshDay() };

function tipText(r) {
    if (result) return { lost: 'That was the last day.', left: '' }[result.kind] ?? 'It is enough!';
    if (notice) return notice;
    const { goal, days, least, tip } = placeOf(r);
    if (r.phase === 'roll') {
        if (r.day === 1) return tip;
        return r.day === days ? `The last day. You need ${num(goal - r.home)} more.` : 'A new day. Roll all six dice.';
    }
    if (r.phase === 'empty') return `Nothing scores.${r.lost ? ` The ${num(r.lost)} points you had gathered are lost.` : ''}`;
    if (!r.marks.includes(PICKED)) return 'Pick one or more dice that score.';
    if (!picked(r).allUsed) return 'Every die you pick must score. Pick more, or put some back.';

    const load = loadWith(r), dice = diceToRoll(r);
    if (r.home + load >= goal) return 'That is enough. Carry it home!';
    if (r.day === days) return `The last day: you need ${num(goal - r.home - load)} more. Roll again.`;
    if (load < least) return `Too little to carry: gather ${least} or more. Roll again.`;
    const chance = `${EMPTY_PERCENT[dice]} in 100 throws of ${dice === 1 ? 'one die' : `${dice} dice`} score nothing.`;
    return r.marks.includes(FREE) ? `Roll again? ${chance}` : `All six dice count! Roll them all again? ${chance}`;
}

const enable = (id, on) => byId(id).setAttribute('aria-disabled', !on); // not `disabled`, which would drop the focus

function render() {
    const r = shownRun();
    const { name, goal, days } = placeOf(r);
    const racing = r.mode === 'race';
    byId('day').textContent = racing ? r.day : `${r.day}/${days}`;
    byId('home').textContent = `${num(r.home)}/${num(goal)}`;
    byId('load').textContent = num(loadWith(r));
    byId('score-label').textContent = racing ? 'Best' : 'Score';
    const [best] = racing ? loadScores('race') : [];
    byId('score').textContent = racing ? (best ? plural(best.value, 'day') : '–') : num(r.score);
    byId('tries-stat').hidden = racing;
    byId('tries').textContent = r.tries;
    byId('field-name').textContent = racing ? name : `${r.field}. ${name}`;

    renderDice(r);
    byId('tip').textContent = tipText(r);

    const live = Boolean(run) && !result;
    byId('btn-roll').textContent = r.phase === 'empty' ? (r.day === days ? 'Go on' : 'Next day') : `Roll ${diceToRoll(r)}`;
    byId('btn-carry').textContent = canCarry(r) && live ? `Carry ${num(loadWith(r))}` : 'Carry';
    enable('btn-all', live && r.phase === 'choose');
    enable('btn-roll', live && canRoll(r));
    enable('btn-carry', live && canCarry(r));
    byId('btn-carry').classList.toggle('enough', live && canCarry(r) && r.home + loadWith(r) >= goal);
    draw();
}

// Everything said in one go is read out together, with the tip that follows from it.
let spoken = [];
function say(text) {
    if (!spoken.length) {
        queueMicrotask(() => {
            byId('live').textContent = [...spoken, byId('tip').textContent].join(' ').trim();
            spoken = [];
        });
    }
    spoken.push(text);
}

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

let screen = 'menu';   // 'menu' | 'result' | 'scores' | 'help', or '' over the dice
let pick = 1;          // the field chosen on the menu
let signing = false;   // a top five score is waiting for a name
let fromDice = false;  // the scoring table was opened over the dice

const quote = ({ verse, ref }) => `“${verse}” ${ref}`;

/** What each screen says: title, verse, text and the main button ('' for none). */
function screenText(name) {
    if (name === 'result') return resultText();
    if (name === 'scores') {
        const none = !loadScores('fields').length && !loadScores('race').length;
        return ['High scores', '', none ? 'No scores yet. Yours could be the first!' : '', ''];
    }
    if (name === 'help' && fromDice) return ['Scoring', '', 'Pick dice that make these. Any others score nothing.', 'Back to the dice'];
    if (name === 'help') {
        return ['How to play', '', 'Roll six dice and pick the ones that score. Then roll the rest for more, or carry '
            + 'what you have home and end the day. If a roll scores nothing, the day’s load is lost. When all six dice '
            + 'count, you may roll all six again. Carry home enough in the days you have to win the field. '
            + 'You have three tries in all. The race to 10,000 has no limit on days: take as few as you can.', ''];
    }
    const text = 'Glean with Ruth in the fields of Bethlehem. Roll the dice, keep what scores, and know when to carry it home.';
    if (!run) return ['Handfuls of Purpose', quote(FIELDS[pick - 1]), text, 'Begin'];
    return ['Handfuls of Purpose', quote(placeOf(run)), text, run.mode === 'race' ? 'Continue the race' : `Continue field ${run.field}`];
}

function resultText() {
    const { kind, shown, points, ended, value } = result;
    const { field, tries, home, day } = shown;
    const place = placeOf(shown);
    if (kind === 'race') return ['10,000 points!', quote(place), `You carried home ${num(home)} points in ${plural(day, 'day')}.`, 'Race again'];
    if (kind === 'won') {
        const sum = `${num(home)} points carried home, and ${num(points - home)} for ${plural(place.days - day, 'day')} left.`;
        return ended
            ? ['The harvest is home!', quote(place), `${sum} You have gathered all twelve fields. Your score is ${num(value)}.`, 'New run']
            : ['The field is gathered!', quote(place), sum, `On to field ${field + 1}`];
    }
    if (ended) {
        const why = kind === 'lost' ? 'The days ran out. ' : '';
        return ['Well gleaned', '', `${why}You reached field ${field}, ${place.name}. Your score is ${num(value)}.`, `Begin at field ${field}`];
    }
    return ['The days ran out', '', `You carried home ${num(home)} of ${num(place.goal)}. ${tries === 1 ? '1 try' : `${tries} tries`} left.`, 'Try again'];
}

function showScreen(name) {
    paused = true;
    screen = name;
    const [title, verse, text, action] = screenText(name);
    byId('overlay-title').textContent = title;
    byId('overlay-verse').textContent = verse;
    byId('overlay-text').textContent = text;
    btnStart.textContent = action;
    btnStart.hidden = !action;

    const menu = name === 'menu';
    byId('btn-race').hidden = !menu || Boolean(run);
    byId('btn-scores').hidden = !menu;
    byId('btn-howto').hidden = !menu;
    byId('btn-end').hidden = !menu || !run;
    byId('btn-end').textContent = run && run.mode === 'race' ? 'End race' : 'End run';
    btnHome.hidden = menu || (name === 'help' && fromDice);
    byId('picker').hidden = !menu || Boolean(run) || loadReached() < 2;
    if (!byId('picker').hidden) showPick();
    byId('values').hidden = name !== 'help';

    const ended = name === 'result' && result.ended;
    signing = Boolean(ended && result.id);
    nameForm.hidden = !signing;
    for (const mode of ['fields', 'race']) {
        showScores(mode, name === 'scores' || (ended && !signing && result.shown.mode === mode));
    }

    overlay.hidden = false;
    overlay.scrollTop = 0;
    wrap.inert = true;
    render();
    if (signing) nameInput.value = lastName();
    // On a phone, focusing the name would throw the keyboard over the result.
    const touch = document.documentElement.classList.contains('tc-touch');
    (signing && !touch ? nameInput : action ? btnStart : btnHome).focus();
}

/** Closes whatever is up, and plays on. */
function play() {
    clearTimeout(resultTimer);
    paused = false;
    screen = '';
    overlay.hidden = true;
    wrap.inert = false;
    if (document.activeElement) document.activeElement.blur(); // keys go to the dice
}

function showResult() {
    clearTimeout(resultTimer);
    showScreen('result');
}

function showMenu() {
    keepName();
    if (result && screen !== 'result') { // it is on its way: show it now
        showResult();
        return;
    }
    if (result) {
        pick = Math.min(result.shown.field, loadReached());
        result = null;
    }
    showScreen('menu');
}

function showHelp(overDice) {
    if (overDice && result) return;
    fromDice = overDice;
    showScreen('help');
}

function choosePick(n) {
    pick = Math.min(loadReached(), Math.max(1, n));
    showPick();
    render();
}

function showPick() {
    byId('pick-name').textContent = `${pick}. ${FIELDS[pick - 1].name}`;
    byId('overlay-verse').textContent = quote(FIELDS[pick - 1]);
    enable('btn-prev', pick > 1);
    enable('btn-next', pick < loadReached());
}

function showScores(mode, visible, mine = '') {
    const table = byId(mode === 'race' ? 'race-scores' : 'field-scores');
    const list = visible ? loadScores(mode) : [];
    table.hidden = !list.length;
    table.tBodies[0].replaceChildren(...list.map((s, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('mine', s.id === mine);
        const cells = [i + 1, s.name, num(s.value)];
        if (mode === 'fields') cells.push(s.field);
        for (const text of cells) row.insertCell().textContent = text;
        return row;
    }));
}

/** Puts the typed name, if any, to the score just listed. */
function keepName() {
    if (!signing) return;
    signing = false;
    const name = nameInput.value.trim();
    if (!name) return;
    store.set(NAME_KEY, cleanName(name));
    signScore(result.shown.mode, result.id, name);
}

/** The main button of whichever screen is up. */
function proceed() {
    keepName();
    if (screen === 'result' && result.ended) {
        const { mode, field } = result.shown;
        newRun(mode, result.kind === 'won' ? 1 : field);
    } else if (run) {
        result = null;
        play();
        render();
    } else {
        newRun('fields', pick);
    }
}

nameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!signing) return;
    keepName();
    nameForm.hidden = true;
    showScores(result.shown.mode, true, result.id);
    btnStart.focus();
});

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

for (const [id, act] of Object.entries({
    'btn-all': pickAll,
    'btn-roll': roll,
    'btn-carry': carry,
    'btn-help': () => showHelp(true),
    'btn-menu': showMenu,
    'btn-start': proceed,
    'btn-race': () => newRun('race'),
    'btn-scores': () => showScreen('scores'),
    'btn-howto': () => showHelp(false),
    'btn-end': endRun,
    'btn-home': showMenu,
    'btn-prev': () => choosePick(pick - 1),
    'btn-next': () => choosePick(pick + 1),
})) byId(id).addEventListener('click', act);

// After a click with the mouse the keys go back to the dice, or Space would
// press that button again. `detail` is 0 when a key pressed it.
wrap.addEventListener('click', (e) => {
    if (e.detail && document.activeElement && !screen) document.activeElement.blur();
});

function escape() {
    if (screen === 'help' && fromDice) proceed();
    else if (screen !== 'menu') showMenu();
    else if (run) proceed();
}

const KEYS = { r: roll, ' ': roll, a: pickAll, c: carry, b: carry, m: () => (screen === 'menu' ? escape() : showMenu()), escape };

document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target === nameInput && e.key !== 'Escape') return;
    const onButton = e.target instanceof HTMLButtonElement && (e.key === ' ' || e.key === 'Enter'); // which answers for itself
    if (e.repeat) {
        if (onButton || e.key === ' ') e.preventDefault(); // but not to a key still held from the last press
        return;
    }
    if (onButton) return;
    const act = KEYS[e.key.toLowerCase()];
    if (act) {
        e.preventDefault();
        act();
    } else if (e.key >= '1' && e.key <= String(DICE)) {
        toggle(Number(e.key) - 1);
    }
});

keepOldBest();
run = loadRun();
pick = loadReached();
showScreen('menu');
new ResizeObserver(draw).observe(canvas);
