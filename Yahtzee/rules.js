// Twelve Baskets: the scoring rules. Nothing here knows about the page.

const DICE = 5;
const ROLLS = 3;
const FISHES_AT = 63; // the first six rows together, for the two fishes
const FISHES = 35;

/** The thirteen rows of a full card, in order. `note` is the small print under the name. */
const ROWS = [
    { key: 'ones', label: 'Ones', note: 'add the 1s' },
    { key: 'twos', label: 'Twos', note: 'add the 2s' },
    { key: 'threes', label: 'Threes', note: 'add the 3s' },
    { key: 'fours', label: 'Fours', note: 'add the 4s' },
    { key: 'fives', label: 'Fives', note: 'add the 5s' },
    { key: 'sixes', label: 'Sixes', note: 'add the 6s' },
    { key: 'threeAlike', label: 'Three Alike', note: 'add all five dice' },
    { key: 'fourAlike', label: 'Four Alike', note: 'add all five dice' },
    { key: 'threeTwo', label: 'Three and Two', note: '25' },
    { key: 'fourInOrder', label: 'Four in Order', note: '30' },
    { key: 'fiveInOrder', label: 'Five in Order', note: '40' },
    { key: 'fiveLoaves', label: 'Five Loaves', note: 'five alike, 50' },
    { key: 'fragments', label: 'Fragments', note: 'add any five dice' },
];
const ALL_ROWS = ROWS.map((r) => r.key);
const FACE_ROWS = ALL_ROWS.slice(0, 6);

const sum = (numbers) => numbers.reduce((a, b) => a + b, 0);

/** Whether the dice hold `length` faces that follow one another. */
function inOrder(dice, length) {
    return [1, 2, 3].some((from) => Array.from({ length }, (_, i) => from + i).every((face) => dice.includes(face)));
}

/** What five dice are worth in a row. */
function scoreFor(key, dice) {
    const face = FACE_ROWS.indexOf(key) + 1;
    if (face) return face * dice.filter((d) => d === face).length;
    const alike = [1, 2, 3, 4, 5, 6].map((f) => dice.filter((d) => d === f).length);
    const most = Math.max(...alike);
    switch (key) {
        case 'threeAlike': return most >= 3 ? sum(dice) : 0;
        case 'fourAlike': return most >= 4 ? sum(dice) : 0;
        case 'threeTwo': return most === 3 && alike.includes(2) ? 25 : 0;
        case 'fourInOrder': return inOrder(dice, 4) ? 30 : 0;
        case 'fiveInOrder': return inOrder(dice, 5) ? 40 : 0;
        case 'fiveLoaves': return most === 5 ? 50 : 0;
        case 'fragments': return sum(dice);
        default: throw new Error(`no such row: ${key}`);
    }
}

// A card is { row: points } for the rows already written.

const faceTotal = (card) => sum(FACE_ROWS.map((key) => card[key] || 0));
const fishes = (card) => (faceTotal(card) >= FISHES_AT ? FISHES : 0);
const cardTotal = (card) => sum(Object.values(card)) + fishes(card);
