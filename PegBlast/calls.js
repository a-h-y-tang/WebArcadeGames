// Peg Blast: twelve times the trumpet sounds in the Bible, in order. Each board
// is a picture of its call, and is the same every time it is played. `seed` says
// where the gold falls, and was chosen so that the calls grow harder: see DESIGN.md.

/** `n` pegs in a level row, `gap` apart, with their middle at `cx`. */
const row = (cx, y, n, gap) => Array.from({ length: n }, (_, i) => [cx + (i - (n - 1) / 2) * gap, y]);

/** `n` pegs evenly along a line, both ends included. */
const line = (x1, y1, x2, y2, n) => Array.from({ length: n }, (_, i) => {
    const k = i / (n - 1);
    return [x1 + (x2 - x1) * k, y1 + (y2 - y1) * k];
});

const ring = (cx, cy, r, n) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
});

/** Staggered rows, the lower pegs over the gaps of the upper, kept only where `keep(x, y)` says so. */
function bricks(y, rows, drop, gap, keep) {
    const points = [];
    for (let r = 0; r < rows; r++) {
        for (let x = 60 + (r % 2) * (gap / 2); x <= 580; x += gap) points.push([x, y + r * drop]);
    }
    return points.filter(([px, py]) => keep(px, py));
}

const trumpet = (y, way) => [
    ...line(320 - way * 250, y - 14, 320 + way * 90, y - 22, 8),
    ...line(320 - way * 250, y + 14, 320 + way * 90, y + 22, 8),
    ...[[140, 38], [190, 62], [235, 92]].flatMap(([x, d]) => [[320 + way * x, y - d], [320 + way * x, y + d]]),
];

/**
 * Numbers the pegs and makes twelve gold, by a shuffle that always falls the same
 * way for the same seed. Pegs the horn cannot reach stay silver, or a board could
 * come down to gold that no shot can ring.
 */
function paint(points, seed) {
    let state = seed;
    const chance = () => {
        state ^= state << 13; state >>>= 0;
        state ^= state >>> 17;
        state ^= state << 5; state >>>= 0;
        return state / 2 ** 32;
    };
    const order = points.map((_, i) => i).filter((i) => inReach(...points[i]));
    for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(chance() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
    }
    const gold = new Set(order.slice(0, GOLD));
    return points.map(([x, y], id) => ({ id, x, y, type: gold.has(id) ? 'gold' : 'silver' }));
}

const CALLS = [
    {
        name: 'Sinai', // the mount
        verse: 'And when the voice of the trumpet sounded long, and waxed louder and louder, Moses spake, and God answered him by a voice.',
        ref: 'Exodus 19:19',
        sky: ['#150f38', '#8a4a4f'], seed: 10,
        points: [1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((n, r) => row(320, 180 + r * 50, n, 58)),
    },
    {
        name: 'The Jubilee', // the fields, every man back in his own
        verse: 'Proclaim liberty throughout all the land unto all the inhabitants thereof: it shall be a jubile unto you.',
        ref: 'Leviticus 25:10',
        sky: ['#122c44', '#6f8a4a'], seed: 6,
        points: [0, 1, 2, 3, 4, 5, 6].flatMap((r) => row(320 + (r % 2) * 28, 205 + r * 58, 9, 56)),
    },
    {
        name: 'Two Silver Trumpets',
        verse: 'Make thee two trumpets of silver; of a whole piece shalt thou make them.',
        ref: 'Numbers 10:2',
        sky: ['#1a1d4a', '#9a7350'], seed: 19,
        points: [...trumpet(270, 1), ...trumpet(500, -1)],
    },
    {
        name: 'Jericho', // the wall, fallen down in the middle
        verse: 'The people shouted with a great shout, that the wall fell down flat.',
        ref: 'Joshua 6:20',
        sky: ['#2b1738', '#b0623a'], seed: 4,
        points: bricks(190, 8, 54, 52, (x, y) => Math.abs(x - 320) > 190 - (y - 190) * 0.5),
    },
    {
        name: 'Gideon', // three companies, each with its lamps
        verse: 'And the three companies blew the trumpets, and brake the pitchers, and held the lamps in their left hands.',
        ref: 'Judges 7:20',
        sky: ['#090c26', '#3d3560'], seed: 13,
        points: [
            ...[[150, 260], [490, 260], [320, 420]].flatMap(([x, y]) => [...ring(x, y, 74, 10), ...ring(x, y, 30, 3)]),
            ...row(320, 590, 9, 62),
        ],
    },
    {
        name: 'The Ark Brought Up', // the ark between its staves, and the cherubim over it
        verse: 'So David and all the house of Israel brought up the ark of the LORD with shouting, and with the sound of the trumpet.',
        ref: '2 Samuel 6:15',
        sky: ['#2a1a4a', '#c08a4a'], seed: 18,
        points: [
            ...line(170, 190, 290, 270, 4), ...line(470, 190, 350, 270, 4),
            ...row(320, 330, 8, 44), ...row(320, 390, 6, 44), ...row(320, 450, 7, 44), ...row(320, 510, 6, 44), ...row(320, 565, 8, 44),
            ...line(45, 450, 135, 450, 3), ...line(505, 450, 595, 450, 3),
        ],
    },
    {
        name: 'Solomon Anointed', // the crown
        verse: 'And they blew the trumpet; and all the people said, God save king Solomon.',
        ref: '1 Kings 1:39',
        sky: ['#331638', '#b8863e'], seed: 16,
        points: [
            ...line(90, 230, 120, 470, 6), ...line(120, 260, 205, 400, 4), ...line(235, 370, 305, 230, 4), [320, 190],
            ...line(335, 230, 405, 370, 4), ...line(435, 400, 520, 260, 4), ...line(550, 230, 520, 470, 6),
            ...row(320, 420, 3, 56), ...row(320, 480, 6, 56), ...row(320, 530, 9, 50), ...row(320, 580, 8, 50),
        ],
    },
    {
        name: 'The Temple', // the porch between its two pillars
        verse: 'The trumpeters and singers were as one, to make one sound to be heard in praising and thanking the LORD.',
        ref: '2 Chronicles 5:13',
        sky: ['#1b2350', '#c79a5c'], seed: 15,
        points: [
            ...[75, 565].flatMap((x) => [...line(x - 20, 210, x - 20, 578, 9), ...line(x + 20, 233, x + 20, 555, 8)]),
            ...line(170, 270, 320, 180, 5), ...line(357.5, 202.5, 470, 270, 4),
            ...[0, 1, 2, 3, 4, 5].flatMap((r) => row(320, 320 + r * 50, 5 + (r % 2), 54)),
        ],
    },
    {
        name: 'Berachah', // the valley of blessing
        verse: 'And they came to Jerusalem with psalteries and harps and trumpets unto the house of the LORD.',
        ref: '2 Chronicles 20:28',
        sky: ['#123046', '#a8935a'], seed: 25,
        points: [0, 1, 2, 3, 4, 5].flatMap((r) => row(320 + (r % 2) * 27, 200 + r * 66, 10, 54)
            .map(([x, y]) => [x, y + 46 * Math.sin(((x - 40) / 560) * Math.PI)])),
    },
    {
        name: 'The Foundation Laid', // courses of great stones
        verse: 'And when the builders laid the foundation of the temple of the LORD, they set the priests in their apparel with trumpets.',
        ref: 'Ezra 3:10',
        sky: ['#22244a', '#a06a4e'], seed: 32,
        points: [0, 1, 2, 3, 4, 5].flatMap((r) => row(320, 210 + r * 72, r % 2 ? 3 : 4, 150).flatMap(([x, y]) => row(x, y, 3, 36))),
    },
    {
        name: 'The Wall of Jerusalem', // and its towers
        verse: 'In what place therefore ye hear the sound of the trumpet, resort ye thither unto us: our God shall fight for us.',
        ref: 'Nehemiah 4:20',
        sky: ['#1a1838', '#94586a'], seed: 13,
        points: bricks(190, 8, 54, 52, (x, y) => y > 340 || [90, 320, 550].some((tower) => Math.abs(x - tower) < 50)),
    },
    {
        name: 'The Last Trumpet', // the sound going out to every side
        verse: 'For the trumpet shall sound, and the dead shall be raised incorruptible, and we shall be changed.',
        ref: '1 Corinthians 15:52',
        sky: ['#241a5c', '#e0b066'], seed: 54,
        points: [
            [320, 600],
            ...[100, 160, 220, 280, 340, 400].flatMap((r, i) => Array.from({ length: 5 + i }, (_, k) => {
                const a = Math.PI * (1.04 + (0.92 * (k + 0.5)) / (5 + i));
                return [320 + Math.cos(a) * r, 600 + Math.sin(a) * r];
            })).filter(([x]) => x >= 30 && x <= 610),
        ],
    },
];

for (const call of CALLS) call.pegs = paint(call.points, call.seed * 7919 + 13);
