'use strict';
// Walk Together: the rules of dominoes and the friend's choices. Nothing here
// touches the page. A bone is [a, b] with a <= b; on the road it is [left, right].
//
// match = {
//   rule      'draw' | 'block' (nothing may be drawn) | 'fives' (ends that add
//             up to a multiple of five score at once)
//   level     1 to 3: how well the friend plays
//   goals     [you, friend] points each side needs
//   points    [you, friend]
//   hands     [[bone...], [bone...]]
//   pile      bones not dealt
//   road      bones laid, left to right
//   first     where in `road` the bone that opened the hand is
//   turn      0 you, 1 the friend
//   passes    passes in a row
//   lacks     for each side, numbers everyone knows it does not hold
//   result    null while a hand is played, then { winner, gained, by }, where
//             by is 'last' (bone laid), 'blocked' or 'ends' (fives reached the goal)
//   winner    null until a side reaches its goal
// }

const HAND_SIZE = 7;
const RULES = ['draw', 'block', 'fives'];

function fullSet() {
    const set = [];
    for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) set.push([a, b]);
    return set;
}

const pipsOf = ([a, b]) => a + b;
const isDouble = ([a, b]) => a === b;
const handPips = (hand) => hand.reduce((sum, bone) => sum + pipsOf(bone), 0);

/** The numbers showing at each end of the road, or null before it is begun. */
function endsOf(road) {
    return road.length ? { left: road[0][0], right: road[road.length - 1][1] } : null;
}

function fitsOf(bone, road) {
    const ends = endsOf(road);
    return { left: bone.includes(ends.left), right: bone.includes(ends.right) };
}

/** Where in the hand the bones that can be laid are. */
function playable(hand, road) {
    return hand.map((bone, i) => (Object.values(fitsOf(bone, road)).includes(true) ? i : -1)).filter((i) => i >= 0);
}

/** Points under the fives rule: a double at an end counts both its halves. */
function fivesOf(road) {
    const last = road[road.length - 1];
    const sum = road.length === 1
        ? pipsOf(last)
        : (isDouble(road[0]) ? 2 : 1) * road[0][0] + (isDouble(last) ? 2 : 1) * last[1];
    return sum % 5 === 0 ? sum : 0;
}

/** Who must lead, and with what: the highest double, or failing that the heaviest bone. */
function openingMove(hands) {
    const worth = (bone) => pipsOf(bone) + (isDouble(bone) ? 100 : 0);
    let best = null;
    hands.forEach((hand, player) => hand.forEach((bone, index) => {
        if (!best || worth(bone) > best.worth) best = { player, index, worth: worth(bone) };
    }));
    return { player: best.player, index: best.index };
}

function shuffled(items, random) {
    const out = items.slice();
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

// --- Playing -----------------------------------------------------------------

function newMatch({ rule, level, goals }, random = Math.random) {
    const match = { rule, level, goals: goals.slice(), points: [0, 0] };
    dealHand(match, random);
    return match;
}

/** Deals a new hand and lays the opening bone, which is never a choice. */
function dealHand(match, random = Math.random) {
    const set = shuffled(fullSet(), random);
    const hands = [set.slice(0, HAND_SIZE), set.slice(HAND_SIZE, HAND_SIZE * 2)];
    const { player, index } = openingMove(hands);
    Object.assign(match, {
        hands, pile: set.slice(HAND_SIZE * 2), road: hands[player].splice(index, 1), first: 0,
        turn: 1 - player, passes: 0, lacks: [[], []], result: null, winner: null,
    });
    scoreFives(match, player);
}

/** Lays a bone known to fit, turned so that the touching numbers match. */
function extend(match, [a, b], end) {
    const ends = endsOf(match.road);
    if (end === 'left') {
        match.road.unshift(b === ends.left ? [a, b] : [b, a]);
        match.first++;
    } else {
        match.road.push(a === ends.right ? [a, b] : [b, a]);
    }
}

function scoreFives(match, player) {
    const gained = match.rule === 'fives' ? fivesOf(match.road) : 0;
    match.points[player] += gained;
    if (gained && match.points[player] >= match.goals[player]) {
        match.result = { winner: player, gained, by: 'ends' };
        match.winner = player;
    }
}

function endHand(match, winner, by) {
    const gained = winner === null ? 0 : handPips(match.hands[1 - winner]);
    match.result = { winner, gained, by };
    if (winner === null) return;
    match.points[winner] += gained;
    if (match.points[winner] >= match.goals[winner]) match.winner = winner;
}

/** Lays a bone from the hand of whoever's turn it is. False if it may not be. */
function play(match, index, end) {
    const player = match.turn;
    const bone = match.hands[player][index];
    if (match.result || !bone || !fitsOf(bone, match.road)[end]) return false;
    match.hands[player].splice(index, 1);
    extend(match, bone, end);
    match.passes = 0;
    scoreFives(match, player);
    if (match.result) return true;
    if (match.hands[player].length === 0) endHand(match, player, 'last');
    else match.turn = 1 - player;
    return true;
}

const isStuck = (match) => !match.result && playable(match.hands[match.turn], match.road).length === 0;
const canDraw = (match) => isStuck(match) && match.rule !== 'block' && match.pile.length > 0;
const canPass = (match) => isStuck(match) && !canDraw(match);

/** Being stuck tells the other side which numbers this one does not hold. */
function noteStuck(match) {
    match.lacks[match.turn] = Object.values(endsOf(match.road));
}

/** Draws one bone and returns it, or null if that is not allowed. The turn is kept. */
function draw(match) {
    if (!canDraw(match)) return null;
    noteStuck(match);
    const bone = match.pile.pop();
    match.hands[match.turn].push(bone);
    return bone;
}

function pass(match) {
    if (!canPass(match)) return false;
    noteStuck(match);
    match.passes++;
    if (match.passes < 2) {
        match.turn = 1 - match.turn;
        return true;
    }
    const [mine, theirs] = match.hands.map(handPips);
    endHand(match, mine === theirs ? null : Number(theirs < mine), 'blocked');
    return true;
}

// --- The friend --------------------------------------------------------------

/**
 * A move for whoever's turn it is, or null when stuck. It goes only by its own
 * hand, the road and what the other side has shown it lacks.
 *   1  anything that fits
 *   2  the most points now, then the heaviest bone
 *   3  also keeps its own hand easy to play and leaves ends the other lacks
 */
function chooseMove(match, random = Math.random) {
    const hand = match.hands[match.turn];
    const lacks = match.lacks[1 - match.turn];
    const moves = [];
    for (const index of playable(hand, match.road)) {
        const fits = fitsOf(hand[index], match.road);
        for (const end of ['left', 'right']) if (fits[end]) moves.push({ index, end });
    }
    if (!moves.length) return null;
    if (match.level === 1) return moves[Math.floor(random() * moves.length)];

    const worth = ({ index, end }) => {
        const bone = hand[index];
        const after = { road: match.road.slice(), first: 0 };
        extend(after, bone, end);
        const gain = match.rule === 'fives' ? fivesOf(after.road) : 0;
        const base = gain * 2 + pipsOf(bone) + (isDouble(bone) ? 0.5 : 0);
        if (match.level === 2) return base;
        const rest = hand.filter((_, i) => i !== index);
        const shown = Object.values(endsOf(after.road));
        return base + (isDouble(bone) ? 3 : 0) + 2 * playable(rest, after.road).length
            + 5 * shown.filter((n) => lacks.includes(n)).length;
    };
    return moves.map((move) => ({ move, worth: worth(move) })).reduce((a, b) => (b.worth > a.worth ? b : a)).move;
}

/** Plays, draws or passes once for whoever's turn it is, and says what was done. */
function takeTurn(match, random = Math.random) {
    const move = chooseMove(match, random);
    if (move) {
        const bone = match.hands[match.turn][move.index];
        play(match, move.index, move.end);
        return { act: 'play', bone };
    }
    if (draw(match)) return { act: 'draw' };
    pass(match);
    return { act: 'pass' };
}

// --- Checking a saved match ----------------------------------------------------

/** Returns the match if it could have come from the rules above, otherwise null. */
function soundMatch(m) {
    try {
        const side = (n) => n === 0 || n === 1;
        const count = (n) => Number.isSafeInteger(n) && n >= 0;
        const pair = (list, ok) => Array.isArray(list) && list.length === 2 && list.every(ok);
        const digits = (list) => Array.isArray(list) && list.every((n) => count(n) && n <= 6);
        const bones = [...m.hands[0], ...m.hands[1], ...m.pile];
        const set = new Set([...bones, ...m.road.map(([a, b]) => (a <= b ? [a, b] : [b, a]))].map(String));
        const { result } = m;
        const ok = RULES.includes(m.rule) && [1, 2, 3].includes(m.level)
            && pair(m.goals, (n) => count(n) && n > 0) && pair(m.points, count)
            && m.hands.length === 2 && bones.length + m.road.length === 28 && fullSet().every((bone) => set.has(String(bone)))
            && [...bones, ...m.road].every(digits) && m.road.length > 0 && m.road.every(([a], i) => i === 0 || m.road[i - 1][1] === a)
            && count(m.first) && m.first < m.road.length && side(m.turn) && (m.passes === 0 || m.passes === 1 || (m.passes === 2 && result))
            && pair(m.lacks, digits)
            && (result === null
                ? m.winner === null && m.hands.every((hand) => hand.length > 0)
                : (result.winner === null || side(result.winner)) && count(result.gained) && ['last', 'blocked', 'ends'].includes(result.by))
            && (m.winner === null
                ? m.points.every((n, i) => n < m.goals[i])
                : side(m.winner) && m.points[m.winner] >= m.goals[m.winner]);
        return ok ? m : null;
    } catch (_) {
        return null; // something was missing or of the wrong kind
    }
}
