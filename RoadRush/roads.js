// Riders in Haste: the twelve roads, what travels on them, and how a road is laid.
//
// Distances are in units: the world is 400 wide and 600 high whatever the screen.
// Verses are from the King James Version.

const W = 400;
const H = 600;
const LANES = 4;
const MARGIN = 40; // the verge on each side
const LANE_W = (W - 2 * MARGIN) / LANES;

const RIDER_W = 36;
const RIDER_H = 72;
const RIDER_Y = H - RIDER_H - 30;

// What can be met. `rate` is how fast it nears compared with the road: 1 stands
// still, less goes the same way as the rider, more comes the other way.
const KINDS = {
    stones: { w: 50, len: 46, rate: 1 },
    cart: { w: 46, len: 104, rate: 0.7 },
    flock: { w: 58, len: 66, rate: 1 },
    camels: { w: 38, len: 156, rate: 0.75 },
    chariot: { w: 48, len: 98, rate: 1.4 },
    basket: { w: 40, len: 40, rate: 1 },
};

// `speed` is in units a second at the start of a road; `breath` is the time, in ms,
// between one row of traffic and the next; `crowd` is how many lanes a row may block.
const ROADS = [
    {
        name: 'Shushan', mount: 'horse', letters: 8, rows: 20, speed: 220, breath: 440, crowd: [1, 2, 2], kinds: ['stones', 'cart'],
        verse: 'And he wrote in the king Ahasuerus’ name, and sealed it with the king’s ring, and sent letters by posts on horseback, and riders on mules, camels, and young dromedaries',
        ref: 'Esther 8:10', ground: '#b98f56', track: '#dcc08c', scenery: ['house', 'palm', 'house'],
    },
    {
        name: 'The River Ulai', mount: 'horse', letters: 8, rows: 23, speed: 242, breath: 415, crowd: [1, 2, 2, 3], kinds: ['stones', 'cart'],
        verse: 'The writing which is written in the king’s name, and sealed with the king’s ring, may no man reverse',
        ref: 'Esther 8:8', ground: '#7f9a4f', track: '#d8c08f', scenery: ['palm', 'bush', 'palm'], river: true,
    },
    {
        name: 'Babylon', mount: 'horse', letters: 9, rows: 26, speed: 264, breath: 390, crowd: [2, 2, 3], kinds: ['stones', 'cart'],
        verse: 'He sendeth forth his commandment upon earth: his word runneth very swiftly',
        ref: 'Psalm 147:15', ground: '#a8854f', track: '#e2cb9b', scenery: ['house', 'bush', 'palm'],
    },
    {
        name: 'Achmetha', mount: 'mule', letters: 10, rows: 30, speed: 288, breath: 365, crowd: [2, 2, 3], kinds: ['stones', 'cart', 'flock', 'flock'],
        verse: 'And there was found at Achmetha, in the palace that is in the province of the Medes, a roll',
        ref: 'Ezra 6:2', ground: '#7d8f5a', track: '#cdb88c', scenery: ['bush', 'rock', 'house'],
    },
    {
        name: 'The Hills of Media', mount: 'mule', letters: 10, rows: 33, speed: 312, breath: 345, crowd: [2, 2, 3], kinds: ['stones', 'stones', 'cart', 'flock'],
        verse: 'How beautiful upon the mountains are the feet of him that bringeth good tidings, that publisheth peace',
        ref: 'Isaiah 52:7', ground: '#6f8462', track: '#c2b193', scenery: ['rock', 'cypress', 'rock'],
    },
    {
        name: 'Assyria', mount: 'mule', letters: 11, rows: 36, speed: 336, breath: 325, crowd: [2, 3], kinds: ['stones', 'cart', 'flock'],
        verse: 'And Mordecai wrote these things, and sent letters unto all the Jews that were in all the provinces of the king Ahasuerus, both nigh and far',
        ref: 'Esther 9:20', ground: '#94a35c', track: '#d9c496', scenery: ['bush', 'cypress', 'bush'],
    },
    {
        name: 'The River Euphrates', mount: 'camel', letters: 11, rows: 39, speed: 362, breath: 305, crowd: [2, 2, 3], kinds: ['stones', 'cart', 'flock', 'camels', 'camels'],
        verse: 'As cold waters to a thirsty soul, so is good news from a far country',
        ref: 'Proverbs 25:25', ground: '#86a05a', track: '#dbc593', scenery: ['palm', 'palm', 'bush'], river: true,
    },
    {
        name: 'Tadmor', mount: 'camel', letters: 11, rows: 42, speed: 388, breath: 290, crowd: [2, 3], kinds: ['stones', 'cart', 'flock', 'camels'],
        verse: 'And he built Tadmor in the wilderness, and all the store cities, which he built in Hamath',
        ref: '2 Chronicles 8:4', ground: '#cda766', track: '#ecd6a4', scenery: ['rock', 'tent', 'rock'],
    },
    {
        name: 'Damascus', mount: 'camel', letters: 12, rows: 45, speed: 414, breath: 275, crowd: [2, 3, 3], kinds: ['stones', 'cart', 'flock', 'camels'],
        verse: 'The Jews had light, and gladness, and joy, and honour',
        ref: 'Esther 8:16', ground: '#7a9654', track: '#d3bf95', scenery: ['cypress', 'house', 'bush'],
    },
    {
        name: 'Jerusalem', mount: 'dromedary', letters: 12, rows: 48, speed: 442, breath: 260, crowd: [2, 2, 3], kinds: ['stones', 'cart', 'flock', 'camels', 'chariot', 'chariot'],
        verse: 'Who knoweth whether thou art come to the kingdom for such a time as this?',
        ref: 'Esther 4:14', ground: '#8d9660', track: '#dccaa4', scenery: ['cypress', 'rock', 'house'],
    },
    {
        name: 'Egypt', mount: 'dromedary', letters: 12, rows: 51, speed: 470, breath: 245, crowd: [2, 3], kinds: ['stones', 'cart', 'flock', 'camels', 'chariot'],
        verse: 'And he sent the letters unto all the Jews, to the hundred twenty and seven provinces of the kingdom of Ahasuerus, with words of peace and truth',
        ref: 'Esther 9:30', ground: '#d2ae6b', track: '#efdbab', scenery: ['palm', 'house', 'palm'], river: true,
    },
    {
        name: 'Ethiopia', mount: 'dromedary', letters: 13, rows: 54, speed: 500, breath: 230, crowd: [2, 3, 3], kinds: ['stones', 'cart', 'flock', 'camels', 'chariot'],
        verse: 'And in every province, and in every city, whithersoever the king’s commandment and his decree came, the Jews had joy and gladness, a feast and a good day',
        ref: 'Esther 8:17', ground: '#b9854e', track: '#e0b985', scenery: ['tent', 'bush', 'palm'],
    },
];

const RISE = 0.18;         // how much faster a road is at its end than at its start
const HOP_MS = 110;        // to slide across one lane
const FIRST_ROW = 700;     // open road at the start
const LAST_STRETCH = 260;  // and before the gate at the end
// A flock wanders into its lane this far off, and then stays there.
const DRIFT_FROM = 460;
const DRIFT_TO = 260;

/** The left edge of a rider in this lane. */
const laneX = (lane) => MARGIN + lane * LANE_W + (LANE_W - RIDER_W) / 2;

/** The top of a thing when this far has been ridden. */
const topOf = (t, ridden) => RIDER_Y - (t.at - ridden) * KINDS[t.kind].rate - KINDS[t.kind].len;

/** Its left edge. `drift` is how many lanes to the side it starts. */
function xOf(t, ridden) {
    const off = Math.min(1, Math.max(0, (t.at - ridden - DRIFT_TO) / (DRIFT_FROM - DRIFT_TO)));
    return MARGIN + (t.lane + 0.5 + t.drift * off) * LANE_W - KINDS[t.kind].w / 2;
}

/** How far is ridden while a thing goes by. */
const passing = (kind) => (KINDS[kind].len + RIDER_H) / KINDS[kind].rate;

/** A small seeded random number generator (mulberry32). */
function seeded(seed) {
    let a = seed;
    return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Whether two things would run into each other anywhere on the screen. */
function meet(a, b) {
    const GAP = 10;
    const from = Math.min(a.at, b.at) - 900;
    const to = Math.min(a.at, b.at) + 400;
    for (let d = from; d < to; d += 10) {
        const [ta, tb] = [topOf(a, d), topOf(b, d)];
        const [la, lb] = [KINDS[a.kind].len, KINDS[b.kind].len];
        if (ta > H || tb > H || ta + la < -40 || tb + lb < -40) continue;
        if (ta >= tb + lb + GAP || tb >= ta + la + GAP) continue;
        const [xa, xb] = [xOf(a, d), xOf(b, d)];
        if (xa < xb + KINDS[b.kind].w && xb < xa + KINDS[a.kind].w) return true;
    }
    return false;
}

/**
 * Lays road `n`: { length, rows, things, letters }. A way through is chosen first,
 * row by row; other lanes are then blocked, and letters put on the way. So a road
 * can always be ridden without a stumble and with every letter delivered.
 */
function buildRoad(n) {
    const spec = ROADS[n - 1];
    const random = seeded(n * 7919);
    const pickOf = (list) => list[Math.floor(random() * list.length)];
    const shuffled = (list) => list.map((v) => [random(), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
    const top = (spec.speed * (1 + RISE)) / 1000; // units a ms, at the fastest
    const things = [];
    const rows = [];
    let at = FIRST_ROW;
    let way = 1;

    for (let i = 0; i < spec.rows; i++) {
        const others = [0, 1, 2, 3].filter((lane) => lane !== way);
        const near = others.filter((lane) => Math.abs(lane - way) === 1);
        const last = way;
        // The way through turns more often than not, now and then by two lanes.
        if (random() < 0.8) way = random() < 0.85 ? pickOf(near) : pickOf(others.filter((lane) => Math.abs(lane - way) <= 2));
        at += Math.abs(way - last) * HOP_MS * top;

        // The lane just left is blocked first, so that staying put does not do.
        const lanes = shuffled([0, 1, 2, 3].filter((lane) => lane !== way && lane !== last));
        if (last !== way) lanes.unshift(last);
        const row = { at, end: at, lane: way };
        for (const lane of lanes.slice(0, pickOf(spec.crowd))) {
            for (const kind of shuffled(spec.kinds)) {
                const sides = kind === 'flock' ? shuffled([-1, 1]).filter((d) => lane + d >= 0 && lane + d < LANES) : [0];
                const t = { kind, at: at + random() * 40, lane, drift: sides[0] };
                const nearby = things.filter((o) => Math.abs(o.at - at) < 1500);
                if (nearby.some((o) => meet(o, t))) continue;
                things.push(t);
                row.end = Math.max(row.end, t.at + passing(kind));
                break;
            }
        }
        if (row.end === at) continue; // nothing fitted here
        rows.push(row);
        at = row.end + spec.breath * top;
    }

    // Letters go on the way through, spread along the whole road.
    const free = rows
        .map((r) => ({ kind: 'basket', at: r.at + 15, lane: r.lane, drift: 0 }))
        .filter((l) => !things.some((t) => Math.abs(t.at - l.at) < 1500 && meet(t, l)));
    const count = Math.min(spec.letters, free.length);
    const letters = Array.from({ length: count }, (_, i) => free[Math.floor(((i + 0.5) * free.length) / count)]);

    return { length: rows[rows.length - 1].end + LAST_STRETCH, rows, things, letters };
}
