// A careful but ordinary player, for measuring how hard each place is. Each
// turn it goes for the most points above what each row usually brings. It sees
// only this turn: it plans neither for the two fishes nor for the goal.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const load = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const { PLACES, CARD, DICE, ROLLS, scoreFor, cardTotal } = vm.runInNewContext(
    `${load('rules.js')}\n${load('places.js')}\n({ PLACES, CARD, DICE, ROLLS, scoreFor, cardTotal })`,
);

const USUAL = {
    ones: 2, twos: 5, threes: 8.5, fours: 12, fives: 15.5, sixes: 19, threeAlike: 22, fourAlike: 13,
    threeTwo: 15, fourInOrder: 18, fiveInOrder: 16, fiveLoaves: 8, fragments: 22,
};
const FACES = [1, 2, 3, 4, 5, 6];

const idOf = (dice) => [...dice].sort().join('');
const handsOf = (n, from = 1) => (n ? FACES.slice(from - 1).flatMap((f) => handsOf(n - 1, f).map((h) => [f, ...h])) : [[]]);

// Every different hand of five, the ways to hold some of it, and what it is worth in each row.
const HANDS = handsOf(DICE).map((dice) => ({
    id: idOf(dice),
    keeps: [...new Set(Array.from({ length: 2 ** DICE }, (_, bits) => idOf(dice.filter((_d, i) => bits & (1 << i)))))],
    gain: Object.fromEntries(CARD.rows.map((key) => [key, scoreFor(key, dice) - USUAL[key]])),
}));
const BY_ID = new Map(HANDS.map((h) => [h.id, h]));

// Each set of dice to hold, and the six it may become with one die more.
const KEEPS = [4, 3, 2, 1, 0].flatMap((n) => handsOf(n)).map((dice) => [idOf(dice), FACES.map((f) => idOf([...dice, f]))]);

const plans = new Map();
/** For each number of rolls left, a map from the hand to the dice to hold. */
function planFor(open) {
    const key = open.join();
    if (plans.has(key)) return plans.get(key);
    let worth = new Map(HANDS.map((h) => [h.id, Math.max(...open.map((k) => h.gain[k]))]));
    const hold = [null];
    for (let rolls = 1; rolls < ROLLS; rolls++) {
        for (const [id, next] of KEEPS) worth.set(id, next.reduce((t, n) => t + worth.get(n), 0) / 6);
        const better = new Map();
        hold[rolls] = new Map();
        for (const h of HANDS) {
            const best = h.keeps.reduce((a, b) => (worth.get(b) > worth.get(a) ? b : a));
            better.set(h.id, worth.get(best));
            hold[rolls].set(h.id, best);
        }
        worth = better;
    }
    plans.set(key, hold);
    return hold;
}

/** A small seeded generator, so that a run of the tests is the same every time. */
function seeded(seed) {
    let s = seed;
    return () => {
        s = (s + 0x6d2b79f5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
    };
}

/** Plays a card out and returns its total. */
function playCard(rows, random) {
    const throwInto = (keep) => idOf([...keep, ...Array.from({ length: DICE - keep.length }, () => 1 + Math.floor(random() * 6))]);
    const card = {};
    for (let open = rows; open.length; open = open.filter((k) => !(k in card))) {
        const hold = planFor(open);
        let hand = throwInto('');
        for (let rolls = ROLLS - 1; rolls > 0; rolls--) hand = throwInto(hold[rolls].get(hand));
        const { gain } = BY_ID.get(hand);
        const key = open.reduce((a, b) => (gain[b] > gain[a] ? b : a));
        card[key] = scoreFor(key, [...hand].map(Number));
    }
    return cardTotal(card);
}

/** How often, from 0 to 1, the player reaches the goal of a place. */
function winRate(place, games, seed = 1) {
    const random = seeded(seed);
    let won = 0;
    for (let g = 0; g < games; g++) if (playCard(place.rows, random) >= place.goal) won++;
    return won / games;
}

module.exports = { PLACES, CARD, winRate, playCard, seeded };
