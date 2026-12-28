// Prepare the Way: the twelve roads, as data, and the curves they are drawn from.
//
// A road is a list of points in board units (640 x 480), from the hillside where
// the stones come down to the gate they must not reach. `stand` is where the
// player stands. roads.spec.js checks every road for room, clearance and length,
// and has a simulated player clear it.

const BOARD_W = 640;
const BOARD_H = 480;

/**
 * A road that winds inward round the player.
 * `square` bends the circle toward a rectangle (2 is a circle), `waves` and
 * `depth` ripple it, and a negative `turns` winds the other way.
 */
function winding({ turns, from, outer = 210, inner = 88, aspect = 1.35, square = 2, waves = 0, depth = 0 }) {
    const points = [];
    const SAMPLES = 1200;
    for (let i = 0; i <= SAMPLES; i++) {
        const t = i / SAMPLES;
        const a = (from + t * turns) * Math.PI * 2;
        const c = Math.cos(a);
        const s = Math.sin(a);
        const corner = (Math.abs(c) ** square + Math.abs(s) ** square) ** (-1 / square);
        const r = (outer + (inner - outer) * t) * corner * (1 + depth * Math.sin(waves * a));
        points.push({ x: BOARD_W / 2 + c * r * aspect, y: BOARD_H / 2 + s * r });
    }
    return points;
}

/** A smooth road through the places given (a centripetal Catmull-Rom curve). */
function through(...places) {
    const p = places.map(([x, y]) => ({ x, y }));
    const reflect = (a, b) => ({ x: 2 * a.x - b.x, y: 2 * a.y - b.y });
    const all = [reflect(p[0], p[1]), ...p, reflect(p[p.length - 1], p[p.length - 2])];
    const mix = (a, b, ta, tb, t) => ({
        x: (a.x * (tb - t) + b.x * (t - ta)) / (tb - ta),
        y: (a.y * (tb - t) + b.y * (t - ta)) / (tb - ta),
    });
    const points = [p[0]];
    const STEPS = 40;
    for (let i = 1; i < all.length - 2; i++) {
        const [a, b, c, d] = all.slice(i - 1, i + 3);
        const knot = (u, v) => Math.sqrt(Math.hypot(v.x - u.x, v.y - u.y));
        const t1 = knot(a, b);
        const t2 = t1 + knot(b, c);
        const t3 = t2 + knot(c, d);
        for (let k = 1; k <= STEPS; k++) {
            const t = t1 + ((t2 - t1) * k) / STEPS;
            const ab = mix(a, b, 0, t1, t);
            const bc = mix(b, c, t1, t2, t);
            const cd = mix(c, d, t2, t3, t);
            points.push(mix(mix(ab, bc, 0, t2, t), mix(bc, cd, t1, t3, t), t1, t2, t));
        }
    }
    return points;
}

const CENTRE = [320, 240];

// stones: how many come down; speed: their crawl, in units a second;
// colors: how many kinds; marked: the chance that a stone is a marked one;
// ground: the land's colour.
const ROADS = [
    {
        name: 'Jericho Road', ref: 'Luke 10:30',
        note: 'Where a Samaritan stopped to help a stranger',
        stones: 34, speed: 20, colors: 3, marked: 0, ground: '#b98f5c',
        stand: CENTRE, points: winding({ turns: 2.15, from: -0.425 }),
    },
    {
        name: 'Bethlehem Road', ref: 'Luke 2:4',
        note: 'Joseph and Mary came this way from Nazareth',
        stones: 34, speed: 20, colors: 4, marked: 0, ground: '#a3985e',
        stand: [320, 432],
        points: through([30, 42], [320, 42], [590, 50], [608, 100], [570, 146], [320, 146], [80, 150], [36, 200],
            [80, 250], [320, 250], [560, 254], [604, 310], [560, 352], [450, 356]),
    },
    {
        name: 'Emmaus Road', ref: 'Luke 24:15',
        note: 'Jesus himself came near and walked with them',
        stones: 36, speed: 22, colors: 4, marked: 0.08, ground: '#8f9a5e',
        stand: CENTRE, points: winding({ turns: -2.1, from: 0.1, square: 5, outer: 208, inner: 92 }),
    },
    {
        name: 'Gaza Road', ref: 'Acts 8:26',
        note: 'Philip met a traveller reading Isaiah',
        stones: 36, speed: 23, colors: 4, marked: 0.08, ground: '#c9a56a',
        stand: [320, 240],
        points: through([30, 440], [30, 240], [40, 70], [100, 34], [320, 34], [540, 34], [604, 80], [608, 240],
            [600, 400], [540, 444], [320, 446], [150, 444], [92, 390], [90, 240], [100, 130], [160, 96],
            [320, 94], [480, 96], [536, 140], [542, 240], [530, 340], [470, 380], [320, 384], [220, 380]),
    },
    {
        name: 'Damascus Road', ref: 'Acts 9:3',
        note: 'A light from heaven shone round Saul',
        stones: 38, speed: 22, colors: 5, marked: 0.08, ground: '#b57f55',
        stand: CENTRE, points: winding({ turns: 2.1, from: 0.3, waves: 5, depth: 0.05, outer: 200, inner: 90 }),
    },
    {
        name: 'Road to Shur', ref: 'Genesis 16:7',
        note: 'The angel of the Lord found Hagar by the spring',
        stones: 38, speed: 23, colors: 5, marked: 0.09, ground: '#d0ab72',
        stand: [52, 240],
        points: through([150, 34], [380, 34], [580, 40], [608, 80], [570, 120], [380, 122], [210, 126], [166, 170],
            [210, 212], [380, 214], [570, 218], [608, 262], [570, 304], [380, 306], [200, 308], [150, 350],
            [180, 396], [380, 400], [500, 402]),
    },
    {
        name: "King's Highway", ref: 'Numbers 20:17',
        note: 'Israel promised to turn neither right nor left',
        stones: 40, speed: 25, colors: 5, marked: 0.09, ground: '#a97b52',
        stand: CENTRE, points: winding({ turns: 2.2, from: 0.62, square: 9, outer: 210, inner: 90, aspect: 1.36 }),
    },
    {
        name: 'Red Sea Road', ref: 'Exodus 13:18',
        note: 'God led the people round by the wilderness',
        stones: 40, speed: 25, colors: 5, marked: 0.1, ground: '#c08a63',
        stand: [320, 240],
        points: through([320, 30], [160, 32], [52, 80], [30, 240], [52, 400], [160, 446], [250, 410], [258, 340],
            [200, 330], [130, 330], [100, 240], [130, 150], [200, 106], [320, 100], [440, 106], [510, 150],
            [540, 240], [510, 330], [440, 330], [382, 340], [390, 410], [480, 446], [588, 400], [610, 240],
            [588, 80], [490, 36]),
    },
    {
        name: 'Olivet Road', ref: 'Luke 19:37',
        note: 'The whole crowd of disciples praised God with joy',
        stones: 42, speed: 25, colors: 5, marked: 0.1, ground: '#8c9160',
        stand: CENTRE, points: winding({ turns: -2.25, from: 0.75, waves: 3, depth: 0.07, outer: 196, inner: 90 }),
    },
    {
        name: 'Ancient Paths', ref: 'Jeremiah 6:16',
        note: 'Ask where the good way is, and walk in it',
        stones: 42, speed: 26, colors: 6, marked: 0.1, ground: '#a08a64',
        stand: [320, 236],
        points: through([34, 34], [34, 240], [40, 410], [90, 446], [140, 410], [146, 240], [150, 80], [200, 36],
            [320, 34], [440, 36], [490, 80], [494, 240], [500, 410], [550, 446], [600, 410], [606, 240], [600, 50]),
    },
    {
        name: 'Highway to Zion', ref: 'Psalm 84:5',
        note: 'Blessed are those whose hearts are set on pilgrimage',
        stones: 44, speed: 27, colors: 6, marked: 0.1, ground: '#b8955f',
        stand: CENTRE, points: winding({ turns: 2.3, from: -0.1, waves: 4, depth: 0.045, square: 3, outer: 200, inner: 90 }),
    },
    {
        name: 'Way of Holiness', ref: 'Isaiah 35:8',
        note: 'The redeemed will walk there, and come to Zion with singing',
        stones: 46, speed: 28, colors: 6, marked: 0.1, ground: '#93a067',
        stand: CENTRE, points: winding({ turns: -2.35, from: 0.4, square: 2.6, outer: 212, inner: 88 }),
    },
];
