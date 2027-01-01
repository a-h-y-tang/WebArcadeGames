// Spring Up, O Well: the shapes, the creatures and the twelve wells. Data only.

const WIDTH = 600;
const HEIGHT = 600;

// ---------------------------------------------------------------------------
// Shapes. A rim is a list of [x, y] points; a lane is the strip between two
// neighbours. Closed rims run clockwise from the top, open ones left to right.
// ---------------------------------------------------------------------------

/** A rim given by its distance from the middle at each angle. */
const around = (count, radius, stretch = 1, turn = 0) => Array.from({ length: count }, (_, i) => {
    const a = ((i + turn) / count) * 2 * Math.PI - Math.PI / 2;
    const r = typeof radius === 'function' ? radius(a) : radius;
    return [WIDTH / 2 + r * Math.cos(a), HEIGHT / 2 + r * stretch * Math.sin(a)];
});

/** Cuts the sides of a figure into lanes: `cuts` holds how many for each side in turn. */
function sides(corners, cuts, open = false) {
    const rim = [];
    const count = open ? corners.length - 1 : corners.length;
    for (let i = 0; i < count; i++) {
        const [x0, y0] = corners[i];
        const [x1, y1] = corners[(i + 1) % corners.length];
        const n = cuts[i % cuts.length];
        for (let k = 0; k < n; k++) rim.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]);
    }
    if (open) rim.push(corners[corners.length - 1]);
    return rim;
}

const star = (points, outer, inner) => Array.from({ length: points * 2 }, (_, i) => {
    const a = (i / (points * 2)) * 2 * Math.PI - Math.PI / 2;
    const r = i % 2 ? inner : outer;
    return [WIDTH / 2 + r * Math.cos(a), HEIGHT / 2 + r * Math.sin(a)];
});

/** Points along a curve from x0 to x1. */
const curve = (count, x0, x1, y) => Array.from({ length: count + 1 }, (_, i) => {
    const p = i / count;
    return [x0 + (x1 - x0) * p, y(p)];
});

// ---------------------------------------------------------------------------
// Creatures
// ---------------------------------------------------------------------------

const KINDS = {
    beetle: { points: 10, climb: 7000 },   // climb: ms from the bottom to the rim
    clod: { points: 15, climb: 8000 },     // breaks into two beetles
    gecko: { points: 20, climb: 8000 },    // changes lanes on the way
    frog: { points: 30, climb: 0 },        // sits, then leaps
    brier: { points: 15, climb: 9000 },    // leaves thorns in its lane
};

// ---------------------------------------------------------------------------
// The wells, in the order the Bible comes to them. `eye` is where the bottom of
// the well is seen, `gap` the ms between creatures, `pace` how fast they climb
// beside the times in KINDS, and `hop` the ms they take from lane to lane at
// the rim.
// ---------------------------------------------------------------------------

const MIDDLE = [WIDTH / 2, HEIGHT / 2];

const WELLS = [
    {
        name: 'Beer-lahai-roi',
        ref: 'Genesis 21:19',
        verse: 'And God opened her eyes, and she saw a well of water.',
        tip: 'Pour water down the lanes before the beetles reach the rim',
        rim: around(16, 232, 1, 0.5),
        gap: 1050, pace: 1.15, hop: 480,
        send: { beetle: 20 },
    },
    {
        name: 'Beersheba',
        ref: 'Genesis 21:31',
        verse: 'Wherefore he called that place Beersheba; because there they sware both of them.',
        tip: 'A clod of earth breaks into two beetles',
        rim: sides(around(7, 244), [2]),
        gap: 1030, pace: 1.2, hop: 470,
        send: { beetle: 15, clod: 7 },
    },
    {
        name: 'The City of Nahor',
        ref: 'Genesis 24:16',
        verse: 'And she went down to the well, and filled her pitcher, and came up.',
        tip: 'Geckos change lanes as they climb',
        rim: sides([[92, 92], [508, 92], [508, 508], [92, 508]], [4]),
        gap: 1000, pace: 1.25, hop: 460,
        send: { beetle: 14, clod: 3, gecko: 10 },
    },
    {
        name: 'Esek',
        ref: 'Genesis 26:18',
        verse: 'And Isaac digged again the wells of water, which they had digged in the days of Abraham his father.',
        tip: 'This one is open: there is no way past its ends',
        rim: sides([[90, 130], [90, 390], [200, 510], [400, 510], [510, 390], [510, 130]], [4, 2, 3, 2, 4], true),
        open: true,
        eye: [300, 250],
        gap: 980, pace: 1.3, hop: 450,
        send: { beetle: 16, clod: 5, gecko: 9 },
    },
    {
        name: 'Sitnah',
        ref: 'Genesis 26:21',
        verse: 'And they digged another well, and strove for that also: and he called the name of it Sitnah.',
        tip: 'Frogs sit still, then leap',
        rim: sides([[300, 66], [534, 480], [66, 480]], [5]),
        eye: [300, 340],
        gap: 960, pace: 1.35, hop: 440,
        send: { beetle: 14, gecko: 9, frog: 9 },
    },
    {
        name: 'Rehoboth',
        ref: 'Genesis 26:22',
        verse: 'For now the LORD hath made room for us, and we shall be fruitful in the land.',
        tip: 'A brier leaves thorns that stop your water. Cut them back',
        rim: curve(16, 50, 550, (p) => 260 + 280 * Math.sin(p * Math.PI)),
        open: true,
        eye: [300, 130],
        gap: 940, pace: 1.4, hop: 430,
        send: { beetle: 16, clod: 5, brier: 11 },
    },
    {
        name: 'The Field of Haran',
        ref: 'Genesis 29:2',
        verse: 'And he looked, and behold a well in the field, and, lo, there were three flocks of sheep lying by it.',
        tip: 'All five kinds together',
        rim: around(16, 246, 0.72, 0.5),
        gap: 910, pace: 1.45, hop: 420,
        send: { beetle: 13, clod: 5, gecko: 7, frog: 7, brier: 5 },
    },
    {
        name: 'The Well of Midian',
        ref: 'Exodus 2:17',
        verse: 'But Moses stood up and helped them, and watered their flock.',
        tip: 'Mind the corners',
        rim: sides([
            [220, 64], [380, 64], [380, 220], [536, 220], [536, 380], [380, 380],
            [380, 536], [220, 536], [220, 380], [64, 380], [64, 220], [220, 220],
        ], [2, 1, 1]),
        gap: 890, pace: 1.5, hop: 410,
        send: { beetle: 16, clod: 5, gecko: 11, frog: 7 },
    },
    {
        name: 'Elim',
        ref: 'Exodus 15:27',
        verse: 'And they came to Elim, where were twelve wells of water, and threescore and ten palm trees.',
        tip: 'More lanes to keep than before',
        rim: around(20, (a) => 206 - 40 * Math.cos(4 * a), 1, 0.5),
        gap: 870, pace: 1.55, hop: 400,
        send: { beetle: 18, clod: 7, gecko: 9, frog: 7, brier: 6 },
    },
    {
        name: 'Beer',
        ref: 'Numbers 21:17',
        verse: 'Then Israel sang this song, Spring up, O well; sing ye unto it.',
        tip: 'Open again, and quick',
        rim: sides([[52, 290], [160, 535], [300, 370], [440, 535], [548, 290]], [4], true),
        open: true,
        eye: [300, 90],
        gap: 850, pace: 1.6, hop: 390,
        send: { beetle: 19, clod: 7, gecko: 11, frog: 9, brier: 4 },
    },
    {
        name: 'Bethlehem',
        ref: '2 Samuel 23:15',
        verse: 'Oh that one would give me drink of the water of the well of Bethlehem, which is by the gate!',
        tip: 'A star, with points and hollows',
        rim: sides(star(5, 252, 150), [2]),
        gap: 820, pace: 1.65, hop: 380,
        send: { beetle: 19, clod: 9, gecko: 11, frog: 9, brier: 6 },
    },
    {
        name: 'Jacob\'s Well',
        ref: 'John 4:14',
        verse: 'The water that I shall give him shall be in him a well of water springing up into everlasting life.',
        tip: 'The last well, and the well is deep',
        rim: around(18, 238, 1, 0.5),
        far: 0.08,
        gap: 800, pace: 1.7, hop: 370,
        send: { beetle: 23, clod: 10, gecko: 13, frog: 11, brier: 8 },
    },
].map((w) => ({
    open: false,
    eye: MIDDLE,
    far: 0.16, // the size of the bottom of the well beside the rim
    lanes: w.open ? w.rim.length - 1 : w.rim.length,
    ...w,
}));
