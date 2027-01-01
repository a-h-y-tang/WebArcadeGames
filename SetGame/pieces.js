// Blue, Purple and Scarlet: the pieces, and what makes three of them a trio.
//
// A piece is a number from 0 to 80. Its digits in base 3 are its features:
// number * 27 + colour * 9 + shape * 3 + stitch.

const WEIGHTS = { colour: 9, shape: 3, count: 27, stitch: 1 };
const FEATURES = Object.keys(WEIGHTS); // in the order a wrong trio is explained

const COLOURS = ['blue', 'purple', 'scarlet'];
const SHAPES = [['pomegranate', 'pomegranates'], ['bell', 'bells'], ['almond', 'almonds']];
const STITCHES = ['full', 'striped', 'open'];
const NUMBERS = ['one', 'two', 'three'];

const digit = (id, feature) => Math.floor(id / WEIGHTS[feature]) % 3;
const featuresOf = (id) => Object.fromEntries(FEATURES.map((f) => [f, digit(id, f)]));

/** Three digits are all alike or all different just when they add up to a multiple of 3. */
const isTrio = (a, b, c) => FEATURES.every((f) => (digit(a, f) + digit(b, f) + digit(c, f)) % 3 === 0);

/** The one piece that makes a trio with two others. */
const thirdOf = (a, b) => FEATURES.reduce((id, f) => id + ((6 - digit(a, f) - digit(b, f)) % 3) * WEIGHTS[f], 0);

/** Every trio on a table, each as three slots. */
function triosIn(table) {
    const slotOf = new Map(table.map((id, slot) => [id, slot]));
    const found = [];
    for (let i = 0; i < table.length; i++) {
        for (let j = i + 1; j < table.length; j++) {
            const k = slotOf.get(thirdOf(table[i], table[j]));
            if (k > j) found.push([i, j, k]);
        }
    }
    return found;
}

function pieceName(id) {
    const { count, colour, shape, stitch } = featuresOf(id);
    return `${count + 1} ${COLOURS[colour]} ${SHAPES[shape][count ? 1 : 0]}, ${STITCHES[stitch]}`;
}

/** How to say that two pieces have one value of a feature and the third another. */
const SAYINGS = {
    colour: (two, one) => `two are ${COLOURS[two]} and one is ${COLOURS[one]}`,
    shape: (two, one) => `two are ${SHAPES[two][1]} and one is ${one === 2 ? 'an' : 'a'} ${SHAPES[one][0]}`,
    count: (two, one) => `two show ${NUMBERS[two]} and one shows ${NUMBERS[one]}`,
    stitch: (two, one) => `two are ${STITCHES[two]} and one is ${STITCHES[one]}`,
};

/** The first thing that keeps three pieces from being a trio, or '' if they are one. */
function whyNot(ids) {
    for (const f of FEATURES) {
        const [a, b, c] = ids.map((id) => digit(id, f)).sort();
        if (a === b && b !== c) return SAYINGS[f](a, c);
        if (a !== b && b === c) return SAYINGS[f](c, a);
    }
    return '';
}
