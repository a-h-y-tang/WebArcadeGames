'use strict';
// Walk Together: the journey, the panels, the controls and fitting the screen.

const el = (id) => document.getElementById(id);
const LEVELS = ['Gentle', 'Steady', 'Keen'];
const PLAIN_GOAL = 100;

let run = null;             // { road, score, tries, over }, or null in a plain game
let match = null;           // see rules.js
let selected = -1;          // a bone waiting for you to choose its end
let lastSelected = 0;       // where focus goes back to from the ends
let message = '';
let fresh = null;           // the bone just laid, by its place on the road, to bring it in
const view = { across: 0, unit: 0, width: 0, height: 0 };

let friendDelay = 700;      // ms before each thing the friend does
let friendWaits = false;    // tests hold the friend still with this
let friendTimer = 0;

// --- The journey -----------------------------------------------------------------

function beginJourney(road) {
    run = { road, score: 0, tries: MAX_TRIES, over: null };
    beginRoad();
}

/** Deals the first hand of the road the journey has come to. */
function beginRoad() {
    match = newMatch(ROADS[run.road - 1]);
    openHand();
    save();
    render();
    fresh = match.first; // brought in again once the panel is out of the way
    showIntro();
}

function beginPlain(level) {
    run = null;
    match = newMatch({ rule: 'draw', level, goals: [PLAIN_GOAL, PLAIN_GOAL] });
    openHand();
    save();
    closePanel();
}

function nextHand() {
    dealHand(match);
    openHand();
    hidePanel();
    settle();
    restoreFocus();
}

/** Says who led, after a deal. */
function openHand() {
    selected = -1;
    fresh = match.first;
    const bone = nameOf(match.road[0]);
    const five = match.rule === 'fives' ? fivesOf(match.road) : 0;
    message = match.turn === 1 ? `You had to lead, with the ${bone}.` : `Your friend had to lead, with the ${bone}.`;
    if (five) message += ` That scores ${five}.`;
}

const save = () => saveGame(run, match);

/** After anything that changes the match: pays or charges, saves, draws and carries on. */
function settle() {
    if (run && match.winner === 0) {
        run.score += payFor(run.road, match.points);
        run.tries = Math.min(MAX_TRIES, run.tries + gift(run.road));
        if (run.road === ROADS.length) run.over = 'won';
        else reachRoad(++run.road);
    } else if (run && match.winner === 1) {
        run.tries--;
        if (run.tries === 0) run.over = 'lost';
    }
    if (!run && match.winner !== null) clearPlain();
    else save();
    render();
    if (match.result) showResult();
    else wakeFriend();
}

/** Picks up a saved game wherever it was left. */
function resume(saved) {
    ({ run, match } = saved);
    selected = -1;
    fresh = null;
    message = match.turn === 0 ? 'Your turn.' : 'Your friend’s turn.';
    if (match.result) { render(); showResult(); } else closePanel();
}

/** Puts a finished or abandoned journey away. */
function endRun() {
    clearJourney();
    run = null;
    match = null;
}

// --- Taking turns ------------------------------------------------------------------

const nameOf = ([a, b]) => (a === b ? `double ${a}` : `${a} and ${b}`);
const yourTurn = () => match && !match.result && match.turn === 0;

/** A bone in your hand was pressed. */
function chooseBone(index) {
    if (!yourTurn()) return;
    const bone = match.hands[0][index];
    const fits = fitsOf(bone, match.road);
    if (fits.left && fits.right) {
        selected = selected === index ? -1 : index;
        message = selected < 0 ? 'Your turn.' : `The ${nameOf(bone)} fits both ends. Choose one.`;
        render();
        if (selected >= 0) el('end-left').focus();
    } else if (fits.left || fits.right) {
        layBone(index, fits.left ? 'left' : 'right');
    } else {
        const { left, right } = endsOf(match.road);
        selected = -1;
        message = `The ${nameOf(bone)} does not fit. You need a ${left === right ? left : `${left} or ${right}`}.`;
        render();
    }
}

function layBone(index, end) {
    if (!yourTurn()) return;
    const bone = match.hands[0][index];
    const before = match.points[0];
    if (!play(match, index, end)) return;
    selected = -1;
    fresh = end === 'left' ? 0 : match.road.length - 1;
    message = `You laid the ${nameOf(bone)}.${fivesNote(match.points[0] - before)}`;
    settle();
}

const fivesNote = (gained) => (match.rule === 'fives' && gained && !match.result ? ` The ends score ${gained}!` : '');

function drawOne() {
    if (!yourTurn()) return;
    const bone = draw(match);
    if (!bone) return;
    const pressed = document.activeElement === el('btn-draw');
    message = `You drew the ${nameOf(bone)}.`;
    settle();
    if (pressed && el('btn-draw').disabled) el('hand').lastElementChild.focus();
}

function passTurn() {
    if (!yourTurn() || !pass(match)) return;
    message = 'You passed.';
    settle();
}

function wakeFriend() {
    clearTimeout(friendTimer);
    if (friendWaits || !match || match.result || match.turn !== 1 || !el('overlay').hidden) return;
    friendTimer = setTimeout(friendTurn, friendDelay);
}

function friendTurn() {
    const before = match.points[1];
    const first = match.first;
    const { act, bone } = takeTurn(match);
    if (act === 'play') {
        fresh = match.first > first ? 0 : match.road.length - 1;
        message = `Your friend laid the ${nameOf(bone)}.${fivesNote(match.points[1] - before)}`;
    } else {
        fresh = null;
        message = act === 'draw' ? 'Your friend is drawing.' : 'Your friend passed.';
    }
    settle();
}

// --- Fitting the screen ----------------------------------------------------------------

const BONE_GAP = 6;

/** The widest a bone in a hand of n can be and still fit in w by h. */
function handBoneWidth(n, w, h) {
    for (let size = 54; size > 26; size--) {
        const perRow = Math.floor((w + BONE_GAP) / (size + BONE_GAP));
        const rows = Math.ceil(n / perRow);
        if (rows * (size * 2 + BONE_GAP) - BONE_GAP <= h) return size;
    }
    return 26;
}

function fitHand() {
    const hand = el('hand');
    const side = innerWidth > innerHeight && innerHeight < 560;
    el('play').classList.toggle('side', side);
    const height = side ? hand.clientHeight : innerHeight * 0.3;
    hand.style.setProperty('--bone', `${handBoneWidth(match.hands[0].length, hand.clientWidth, height)}px`);
}

// --- Drawing ------------------------------------------------------------------------------

function render() {
    if (!match) return;
    renderNumbers();
    renderHand();
    fitHand();
    renderTable();
}

function renderNumbers() {
    const { points, goals } = match;
    el('you').textContent = `${points[0]}/${goals[0]}`;
    el('friend').textContent = `${points[1]}/${goals[1]}`;
    for (const id of ['road', 'score', 'tries']) el(id).parentElement.hidden = !run;
    el('road-line').textContent = 'Plain game';
    if (run) {
        const place = ROADS[roadShown() - 1];
        el('road').textContent = `${roadShown()}/${ROADS.length}`;
        el('score').textContent = run.score;
        el('tries').textContent = run.tries;
        el('road-line').textContent = `${place.pair}, on the way ${place.place}`;
    }
    const count = match.hands[1].length;
    el('friend-bones').innerHTML = '<i></i>'.repeat(count);
    el('friend-count').textContent = `Friend holds ${count}`;
    el('pile').textContent = match.rule === 'block' ? 'No drawing' : `Pile ${match.pile.length}`;
    el('message').textContent = yourTurn() && isStuck(match)
        ? `${message} Nothing fits: ${canDraw(match) ? 'draw a bone.' : 'you must pass.'}` : message;
    for (const [id, can] of [['btn-draw', canDraw], ['btn-pass', canPass]]) {
        const on = yourTurn() && can(match);
        el(id).disabled = !on;
        el(id).classList.toggle('primary', on);
    }
}

/** The road on the table. Once a road is won, `run.road` is already the next one. */
const roadShown = () => run.road - (match.winner === 0 && run.over !== 'won' ? 1 : 0);

function renderHand() {
    const hand = el('hand');
    const active = document.activeElement;
    const had = [...hand.children].indexOf(active);
    const focus = active.classList.contains('end') && selected < 0 ? lastSelected : had;
    if (selected >= 0) lastSelected = selected;
    const fitting = playable(match.hands[0], match.road);
    hand.replaceChildren(...match.hands[0].map((bone, i) => {
        const fits = fitting.includes(i);
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.bone = bone.join('-');
        button.innerHTML = boneIcon(bone);
        button.setAttribute('aria-label', `${nameOf(bone)}, ${fits ? 'fits' : 'does not fit'}`);
        button.setAttribute('aria-pressed', String(i === selected));
        button.className = yourTurn() && fits ? 'fits' : 'waits';
        button.addEventListener('click', () => chooseBone(i));
        return button;
    }));
    if (focus >= 0 && hand.children.length) hand.children[Math.min(focus, hand.children.length - 1)].focus();
}

function renderTable() {
    const cloth = el('cloth');
    const w = cloth.clientWidth;
    const h = cloth.clientHeight;
    if (!w || !h) return;
    // The rows keep their width through a hand, so that bones do not move about.
    if (match.road.length === 1 || view.width !== innerWidth || view.height !== innerHeight || !view.across) {
        Object.assign(view, { across: chooseAcross(w, h), width: innerWidth, height: innerHeight });
    }
    const chosen = match.hands[0][selected];
    const shape = roadShape(match.road, match.first, view.across, Boolean(chosen && isDouble(chosen)));
    const unit = Math.min(44, w / (view.across + MARGIN * 2), h / (shape.bottom - shape.top));
    view.unit = unit;
    const left = -w / unit / 2;
    const top = (shape.top + shape.bottom) / 2 - h / unit / 2;

    const table = el('table');
    table.setAttribute('viewBox', `${left} ${top} ${w / unit} ${h / unit}`);
    table.setAttribute('aria-label', `The road, from left to right: ${match.road.map((b) => b.join(' and ')).join(', ')}`);
    const path = roadPath(shape);
    table.innerHTML = `<path class="verge" d="${path}"/><path class="way" d="${path}"/>`
        + shape.bones.map((b, i) => boneSvg(b.x, b.y, b.w, b.h, b.faces, i === fresh ? 'fresh' : '')).join('');
    fresh = null;

    for (const end of ['left', 'right']) {
        const button = el(`end-${end}`);
        button.hidden = !chosen;
        if (!chosen) continue;
        const slot = shape.next[end];
        const bw = Math.max(44, slot.w * unit);
        const bh = Math.max(44, slot.h * unit);
        button.style.cssText = `left:${(slot.x - left) * unit - bw / 2}px;top:${(slot.y - top) * unit - bh / 2}px;width:${bw}px;height:${bh}px`;
        button.setAttribute('aria-label', `Lay it at the ${end} end, on the ${endsOf(match.road)[end]}`);
    }
}

// --- Panels -----------------------------------------------------------------------------------

const PARTS = ['left-over', 'name-form', 'scores', 'roads'];
const GUARD = 400;          // ms in which a press meant for the table is ignored
let shownAt = 0;
let focusBefore = null;     // what had focus on the table: an id, or a place in the hand
let openingTimer = 0;
let paused = false;         // the open panel is only the menu, so Escape may close it

/**
 * Opens the one panel. `show` names the parts it needs besides words and
 * buttons. Each button is [words, what it does]; the first is the main one.
 */
function showPanel({ title, text = [], verse = '', cite = '', show = [], buttons, plain = false, menu = false }) {
    clearTimeout(friendTimer);
    if (el('overlay').hidden) leaveTable(menu);
    el('panel-title').textContent = title;
    el('panel-text').replaceChildren(...[].concat(text).map((words) => {
        const p = document.createElement('p');
        p.textContent = words;
        return p;
    }));
    el('panel-verse').hidden = !verse;
    el('panel-verse').firstElementChild.textContent = verse;
    el('panel-verse').lastElementChild.textContent = cite;
    for (const id of PARTS) el(id).hidden = !show.includes(id);
    el('panel-buttons').replaceChildren(...buttons.map(([words, action], i) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = words;
        if (i === 0 && !plain) button.className = 'primary';
        button.addEventListener('click', action);
        return button;
    }));
    el('overlay').hidden = false;
    document.body.classList.toggle('at-home', !match); // nothing to show behind the panel
    el('play').inert = true;
    el('overlay').scrollTop = 0;
    el('panel').focus();
    shownAt = performance.now();
    paused = menu;
}

/** A panel is about to cover the table. */
function leaveTable(asked) {
    const active = document.activeElement;
    const place = [...el('hand').children].indexOf(active);
    focusBefore = place >= 0 ? place : active.id;
    // The second tap of a double tap on a bone must not land on a button of a
    // panel that the player did not ask for.
    clearTimeout(openingTimer);
    el('panel').classList.toggle('opening', !asked);
    openingTimer = setTimeout(() => el('panel').classList.remove('opening'), GUARD);
}

function hidePanel() {
    el('overlay').hidden = true;
    document.body.classList.remove('at-home');
    el('play').inert = false;
}

/** Puts focus back where it was, or else on the hand as a whole, so that Tab and the arrows go on from there. */
function restoreFocus() {
    if (!el('overlay').hidden) return;
    const hand = el('hand');
    const before = typeof focusBefore === 'number' ? hand.children[focusBefore] : focusBefore && el(focusBefore);
    (before && !before.disabled && !before.hidden && el('play').contains(before) ? before : hand).focus();
}

function closePanel() {
    hidePanel();
    render();
    restoreFocus();
    wakeFriend();
}

function showHome() {
    const saved = loadJourney();
    run = null;
    match = null;
    if (saved && saved.run.over) {
        ({ run, match } = saved);
        showRunOver();
        return;
    }
    showPanel({
        title: 'Walk Together',
        text: saved
            ? `Your journey is on road ${saved.run.road} of ${ROADS.length}, with ${saved.run.score} points.`
            : 'A game of dominoes. Lay a road with a friend, matching number to number, along twelve roads that people in the Bible travelled together.',
        verse: 'Can two walk together, except they be agreed?',
        cite: 'Amos 3:3',
        buttons: [
            saved ? ['Continue', () => resume(saved)] : ['Begin', () => beginJourney(1)],
            ['Choose a road', showRoads],
            ['High scores', () => showScores()],
            ['How to play', () => showHelp(showHome)],
            ['Plain game', showPlain],
        ],
    });
}

function showHelp(back) {
    showPanel({
        title: 'How to play',
        text: [
            'Take turns laying a bone at either end of the road, so that the touching numbers match. The bones that fit are bright.',
            'If nothing fits, draw from the pile until something does. If there is nothing to draw, pass.',
            'Lay your last bone and you win the hand, scoring the pips your friend still holds. If neither of you can go on, the lighter hand wins.',
            'Reach your goal first to win the road. You have three tries, and every third road gives one back.',
        ],
        buttons: [['Back', back]],
    });
}

function showRoads() {
    const reached = loadReached();
    el('roads').replaceChildren(...ROADS.map(({ pair }, i) => {
        const button = document.createElement('button');
        const small = document.createElement('small');
        button.type = 'button';
        button.disabled = i >= reached;
        small.textContent = `Road ${i + 1}`;
        button.append(small, pair);
        button.addEventListener('click', () => chooseRoad(i + 1));
        return button;
    }));
    showPanel({
        title: 'Choose a road',
        text: 'Start a new journey from any road you have reached.',
        show: ['roads'], buttons: [['Back', showHome]],
    });
}

function chooseRoad(road) {
    const saved = loadJourney();
    if (!saved) { beginJourney(road); return; }
    showPanel({
        title: 'Start afresh?',
        text: `You are on road ${saved.run.road} with ${saved.run.score} points. Starting again ends that journey.`,
        buttons: [['Keep my journey', showHome], ['Start afresh', () => {
            addScore(loadName(), saved.run.score, saved.run.road);
            beginJourney(road);
        }]],
    });
}

function showPlain() {
    const saved = loadPlain();
    const levels = LEVELS.map((name, i) => [name, () => beginPlain(i + 1)]);
    showPanel({
        title: 'Plain game',
        text: [
            `One game of draw dominoes, first to ${PLAIN_GOAL}. It is not in the high scores.`,
            saved ? `Your last game stands at ${saved.match.points.join(' to ')}. A new one replaces it.` : 'How well should your friend play?',
        ],
        buttons: [...(saved ? [['Go on with the last game', () => resume(saved)]] : []), ...levels, ['Back', showHome]],
        plain: !saved,
    });
}

function showIntro() {
    const { pair, place, verse, ref, rule, goals } = ROADS[run.road - 1];
    showPanel({
        title: pair,
        text: [`Road ${run.road} of ${ROADS.length}, ${place}. You need ${goals[0]} points; your friend needs ${goals[1]}.`, RULE_TEXT[rule]],
        verse, cite: ref,
        buttons: [['Set out', closePanel], ['Home', showHome]],
    });
}

function showMenu() {
    if (!match || !el('overlay').hidden) return;
    showPanel({
        title: 'Paused',
        text: run ? RULE_TEXT[match.rule] : 'Your game is saved as you play.',
        buttons: [
            ['Carry on', closePanel],
            ['How to play', () => showHelp(() => { closePanel(); showMenu(); })],
            ...(run ? [['End journey', askToEnd]] : []),
            ['Home', showHome],
        ],
        menu: true,
    });
}

function askToEnd() {
    showPanel({
        title: 'End the journey?',
        text: `You have ${run.score} points. The journey is saved, so you can also come back to it later.`,
        buttons: [['Carry on', closePanel], ['Yes, end it', () => { run.over = 'ended'; save(); showRunOver(); }]],
    });
}

/** The end of a hand, a road, a plain game or the journey. */
function showResult() {
    const { result, winner, points } = match;
    const you = result.winner === 0;
    const left = match.hands[1];
    el('left-over').innerHTML = left.map(boneIcon).join('');
    let how;
    if (result.winner === null) how = 'The road is blocked and your hands are level, so nobody scores.';
    else if (result.by === 'blocked') how = `The road is blocked. ${you ? 'Your hand is' : 'Your friend’s hand is'} lighter, and scores ${result.gained}.`;
    else if (result.by === 'ends') how = `${you ? 'You' : 'Your friend'} scored ${result.gained} from the ends of the road.`;
    else how = `${you ? 'You' : 'Your friend'} laid the last bone, and scored the ${result.gained} pips left in ${you ? 'your friend’s hand' : 'your hand'}.`;
    const tally = `You have ${points[0]} and your friend ${points[1]}.`;
    const show = left.length ? ['left-over'] : [];

    if (run && run.over) { showRunOver(how); return; }
    if (winner === null) {
        showPanel({
            title: result.winner === null ? 'Level hands' : `${you ? 'You win' : 'Your friend wins'} the hand`,
            text: [how, tally], show, buttons: [['Next hand', nextHand], ['Home', showHome]],
        });
    } else if (!run) {
        const { level } = match;
        showPanel({
            title: you ? 'You win the game!' : 'Your friend wins the game',
            text: [how, tally], show, buttons: [['Play again', () => beginPlain(level)], ['Home', showHome]],
        });
    } else if (you) {
        showPanel({
            title: 'Road finished!',
            text: [how, `It pays ${payFor(roadShown(), points)}, so you have ${run.score}. ${triesLeft()}`],
            show, buttons: [['Next road', beginRoad], ['Home', showHome]],
        });
    } else {
        showPanel({
            title: 'Your friend got there first',
            text: [how, `Walk this road again. ${triesLeft()}`],
            show, buttons: [['Try again', beginRoad], ['Home', showHome]],
        });
    }
}

const triesLeft = () => `You have ${run.tries} ${run.tries === 1 ? 'try' : 'tries'} left.`;

function showRunOver(how = '') {
    const won = run.over === 'won';
    const ranked = rankOf(run.score) >= 0;
    const { score, road } = run;
    el('name-input').value = loadName();
    showPanel({
        title: won ? 'Journey’s end' : 'The journey ends here',
        text: [
            how,
            won ? `You walked all twelve roads and scored ${score}.` : `You reached road ${road} and scored ${score}.`,
            ranked ? 'That is one of the best five scores.' : '',
        ].filter(Boolean),
        verse: 'Two are better than one; because they have a good reward for their labour. For if they fall, the one will lift up his fellow.',
        cite: 'Ecclesiastes 4:9–10',
        show: ranked ? ['name-form'] : [],
        buttons: [['Home', () => { if (ranked) sign(); else endRun(); showHome(); }]],
        plain: ranked,
    });
    if (!ranked) clearJourney();
}

/** Puts the finished journey in the list under the name in the box. Returns its place. */
function sign() {
    const name = el('name-input').value;
    if (name.trim()) saveName(name);
    const rank = addScore(name, run.score, run.road);
    endRun();
    return rank;
}

function showScores(mine = -1) {
    const list = loadScores();
    el('scores').tBodies[0].replaceChildren(...list.map(({ name, score, road }, i) => {
        const row = document.createElement('tr');
        for (const words of [i + 1, name, score, road || '–']) {
            row.insertCell().textContent = words;
        }
        if (i === mine) row.className = 'mine';
        return row;
    }));
    showPanel({
        title: 'High scores',
        text: list.length ? [] : 'No scores yet. Finish a journey to put your name here.',
        show: list.length ? ['scores'] : [],
        buttons: mine >= 0 ? [['Home', showHome]] : [['Back', showHome]],
    });
}

// --- Controls ------------------------------------------------------------------------------------

/** Moves the focus along the ends if they are being chosen, otherwise along the hand. */
function moveFocus(step) {
    const list = selected >= 0 ? [el('end-left'), el('end-right')] : [...el('hand').children];
    if (!list.length) return;
    const at = list.indexOf(document.activeElement);
    list[at < 0 ? 0 : (at + step + list.length) % list.length].focus();
}

const KEYS = {
    arrowright: () => moveFocus(1),
    arrowleft: () => moveFocus(-1),
    l: () => { if (selected >= 0) layBone(selected, 'left'); },
    r: () => { if (selected >= 0) layBone(selected, 'right'); },
    d: drawOne,
    p: passTurn,
    m: showMenu,
    escape: () => { if (selected >= 0) chooseBone(selected); },
};

window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (!el('overlay').hidden) {
        if (event.key === 'Escape' && paused) closePanel();
        // Enter stands for the main button, but a press meant for the table must
        // not answer a panel that has only just opened.
        const main = el('panel-buttons').querySelector('.primary');
        if (event.key !== 'Enter' || ![el('panel'), document.body].includes(document.activeElement) || !main) return;
        event.preventDefault();
        if (!event.repeat && performance.now() - shownAt > GUARD) main.click();
        return;
    }
    // Holding Enter on a bone must not go on to press the end it moves to.
    if (event.repeat && event.key === 'Enter') event.preventDefault();
    const action = KEYS[event.key.toLowerCase()];
    if (!action || (event.repeat && !event.key.startsWith('Arrow'))) return;
    event.preventDefault();
    action();
});

el('btn-draw').addEventListener('click', drawOne);
el('btn-pass').addEventListener('click', passTurn);
el('btn-menu').addEventListener('click', showMenu);
el('end-left').addEventListener('click', () => layBone(selected, 'left'));
el('end-right').addEventListener('click', () => layBone(selected, 'right'));
el('name-form').addEventListener('submit', (event) => {
    event.preventDefault();
    showScores(sign());
});
new ResizeObserver(() => { if (match) { fitHand(); renderTable(); } }).observe(el('cloth'));

showHome();
