// Blue, Purple and Scarlet: the twelve works, and dealing a table for one.
//
// `fixed` holds the features left out, and the value they all have. `trios` is how
// many there should be on the table, fewest and most. `twist` is 'order' (a kind of
// trio is asked for) or 'pin' (the trio must have the marked piece).

const SIMPLE = { count: 0, stitch: 0 };

const WORKS = [
    {
        name: 'The Spinning', size: 6, goal: 4, fixed: SIMPLE, trios: [1, 99],
        verse: 'And all the women that were wise hearted did spin with their hands, and brought that which they had spun, both of blue, and of purple, and of scarlet, and of fine linen.', ref: 'Exodus 35:25',
    },
    {
        name: 'The Curtains', size: 9, goal: 5, fixed: { stitch: 0 }, trios: [1, 99],
        verse: 'Thou shalt make the tabernacle with ten curtains of fine twined linen, and blue, and purple, and scarlet.', ref: 'Exodus 26:1',
    },
    {
        name: 'The Vail', size: 9, goal: 6, fixed: { count: 0 }, trios: [1, 99],
        verse: 'And thou shalt make a vail of blue, and purple, and scarlet, and fine twined linen of cunning work.', ref: 'Exodus 26:31',
    },
    {
        name: 'The Door of the Tent', size: 12, goal: 6, fixed: {}, trios: [4, 99],
        verse: 'And thou shalt make an hanging for the door of the tent, of blue, and purple, and scarlet, and fine twined linen, wrought with needlework.', ref: 'Exodus 26:36',
    },
    {
        name: 'The Robe', size: 9, goal: 6, fixed: { colour: 0 }, trios: [1, 2],
        verse: 'And thou shalt make the robe of the ephod all of blue.', ref: 'Exodus 28:31',
    },
    {
        name: 'The Hem', size: 12, goal: 7, fixed: {}, trios: [3, 99], twist: 'order',
        verse: 'And beneath upon the hem of it thou shalt make pomegranates of blue, and of purple, and of scarlet, round about the hem thereof; and bells of gold between them round about.', ref: 'Exodus 28:33',
    },
    {
        name: 'The Gate of the Court', size: 12, goal: 7, fixed: {}, trios: [3, 99], twist: 'pin',
        verse: 'And for the gate of the court shall be an hanging of twenty cubits, of blue, and purple, and scarlet, and fine twined linen, wrought with needlework.', ref: 'Exodus 27:16',
    },
    {
        name: 'The Ephod', size: 12, goal: 8, fixed: {}, trios: [2, 3], twist: 'order',
        verse: 'And they shall make the ephod of gold, of blue, and of purple, of scarlet, and fine twined linen, with cunning work.', ref: 'Exodus 28:6',
    },
    {
        name: 'The Girdle', size: 12, goal: 8, fixed: {}, trios: [2, 3], twist: 'pin',
        verse: 'And a girdle of fine twined linen, and blue, and purple, and scarlet, of needlework; as the LORD commanded Moses.', ref: 'Exodus 39:29',
    },
    {
        name: 'The Breastplate', size: 12, goal: 8, fixed: {}, trios: [1, 1],
        verse: 'And thou shalt make the breastplate of judgment with cunning work; after the work of the ephod thou shalt make it.', ref: 'Exodus 28:15',
    },
    {
        name: 'The Cloths of Service', size: 12, goal: 9, fixed: {}, trios: [1, 2], twist: 'pin',
        verse: 'And of the blue, and purple, and scarlet, they made cloths of service, to do service in the holy place.', ref: 'Exodus 39:1',
    },
    {
        name: 'The Holy Garments', size: 12, goal: 10, fixed: {}, trios: [1, 2], twist: 'order',
        verse: 'And Moses did look upon all the work, and, behold, they had done it as the LORD had commanded, even so had they done it: and Moses blessed them.', ref: 'Exodus 39:43',
    },
];

const DEAL_TRIES = 200;

/** Every piece that belongs to a work. */
const cardsOf = ({ fixed }) => Array.from({ length: 81 }, (_, id) => id)
    .filter((id) => Object.entries(fixed).every(([f, value]) => digit(id, f) === value));

const pickFrom = (list) => list[Math.floor(Math.random() * list.length)];

/** `n` different things from a list, at random. */
function sample(list, n) {
    const left = list.slice();
    return Array.from({ length: n }, () => left.splice(Math.floor(Math.random() * left.length), 1)[0]);
}

/**
 * Fills the empty slots (null) of a table, leaving out the pieces just taken. The
 * new table has at least one trio and, if luck allows, as many as the work wants.
 */
function dealTable(work, table, taken, tries = DEAL_TRIES) {
    const empty = table.flatMap((id, slot) => (id === null ? [slot] : []));
    const pool = cardsOf(work).filter((id) => !table.includes(id) && !taken.includes(id));
    const [fewest, most] = work.trios;
    const draw = () => {
        const next = table.slice();
        sample(pool, empty.length).forEach((id, i) => { next[empty[i]] = id; });
        return next;
    };

    let nearest = null;
    let nearestMiss = Infinity;
    for (let i = 0; i < tries && nearestMiss > 0; i++) {
        const next = draw();
        const trios = triosIn(next).length;
        const miss = Math.max(fewest - trios, trios - most, 0);
        if (trios && miss < nearestMiss) [nearest, nearestMiss] = [next, miss];
    }
    if (nearest) return nearest;

    // No luck. Put down the third of two pieces that stay, in the last empty slot.
    const next = draw();
    const last = empty.at(-1);
    const [a, b] = next.filter((_, slot) => slot !== last);
    if (!next.includes(thirdOf(a, b))) next[last] = thirdOf(a, b);
    return next;
}
