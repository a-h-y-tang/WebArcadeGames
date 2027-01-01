// Marble Shooter: the board, the twelve stages and the tracks they are played on.

const W = 640;
const H = 560;
const R = 14;            // radius of a marble
const D = 28;            // room one marble takes up on the track
const SHOOTER_R = 20;    // the shooter stands in the middle of the board

// `marbles`: how many come. `speed`: units a second. `colors`: how many kinds.
// `track`: see buildTrack. `floor`: the paving, and the groove cut into it.
// The verses follow the building of the temple, from the threshing floor to the last stone.
const STAGES = [
    {
        name: 'The threshing floor', ref: '2 Chronicles 3:1',
        verse: 'Then Solomon began to build the house of the LORD at Jerusalem in mount Moriah',
        marbles: 28, speed: 26, colors: 3, floor: ['#dcc997', '#a98a52'], track: { turns: 2.5 },
    },
    {
        name: 'The foundation', ref: '1 Kings 5:17',
        verse: 'They brought great stones, costly stones, and hewed stones, to lay the foundation of the house.',
        marbles: 31, speed: 26, colors: 3, floor: ['#c9c6bd', '#8b867a'], track: { turns: 2.4, square: 5, start: -0.25 },
    },
    {
        name: 'The quiet quarry', ref: '1 Kings 6:7',
        verse: 'There was neither hammer nor axe nor any tool of iron heard in the house, while it was in building.',
        marbles: 34, speed: 26, colors: 3, floor: ['#cdb9a4', '#8f7258'], track: { turns: 2.5, petals: 3, depth: 0.09, start: 0.5 },
    },
    {
        name: 'The windows', ref: '1 Kings 6:4',
        verse: 'And for the house he made windows of narrow lights.',
        marbles: 35, speed: 27, colors: 4, floor: ['#d3d0c0', '#86908f'], track: { turns: 2.5, square: 1.35, turn: -1, start: 0.5 },
    },
    {
        name: 'The winding stairs', ref: '1 Kings 6:8',
        verse: 'They went up with winding stairs into the middle chamber, and out of the middle into the third.',
        marbles: 37, speed: 27, colors: 4, floor: ['#d8c4a8', '#997a56'], track: { turns: 3.3, start: 0.25 },
    },
    {
        name: 'The cedar walls', ref: '1 Kings 6:18',
        verse: 'All was cedar; there was no stone seen.',
        marbles: 39, speed: 27, colors: 4, floor: ['#c99c70', '#7f5230'], track: { turns: 2.6, square: 3, turn: -1, start: 0.75 },
    },
    {
        name: 'The oracle', ref: '1 Kings 6:19',
        verse: 'And the oracle he prepared in the house within, to set there the ark of the covenant of the LORD.',
        marbles: 41, speed: 28, colors: 4, floor: ['#e0c372', '#a07a28'], track: { turns: 2.8, square: 8, start: 0.125 },
    },
    {
        name: 'Palm trees and open flowers', ref: '1 Kings 6:29',
        verse: 'And he carved all the walls of the house round about with carved figures of cherubims and palm trees and open flowers.',
        marbles: 42, speed: 28, colors: 4, floor: ['#cfc48c', '#7f8248'], track: { turns: 3.2, petals: 6, depth: 0.055, start: 0.25 },
    },
    {
        name: 'The two pillars', ref: '1 Kings 7:21',
        verse: 'And he set up the pillars in the porch of the temple.',
        marbles: 43, speed: 28, colors: 5, floor: ['#d5b48c', '#946339'], track: { turns: 3.2, petals: 2, depth: 0.1, turn: -1, start: 0 },
    },
    {
        name: 'The molten sea', ref: '1 Kings 7:23',
        verse: 'And he made a molten sea, ten cubits from the one brim to the other: it was round all about.',
        marbles: 45, speed: 28, colors: 5, floor: ['#a9c4bd', '#547a76'], track: { turns: 3.4, turn: -1, start: 0.5 },
    },
    {
        name: 'The candlesticks', ref: '1 Kings 7:49',
        verse: 'And the candlesticks of pure gold, five on the right side, and five on the left, before the oracle.',
        marbles: 47, speed: 29, colors: 5, floor: ['#dfc38c', '#9b6f33'], track: { turns: 3.3, petals: 5, depth: 0.065, turn: -1, start: 0.75 },
    },
    {
        name: 'The finished house', ref: '1 Kings 6:38',
        verse: 'So was he seven years in building it.',
        marbles: 50, speed: 29, colors: 5, floor: ['#e6dcc3', '#a68d5c'], track: { turns: 3.5, square: 2.8, start: -0.25 },
    },
];

/**
 * A winding groove from the edge of the board to the pit beside the shooter.
 * `start` is where it comes in, in turns clockwise from the right, and `turn` is
 * 1 for clockwise or -1. `square` is 2 for round, more for squarer, less for a
 * diamond. `petals` and `depth` make the edge wave.
 */
function buildTrack({ turns, start = -0.25, turn = 1, square = 2, petals = 0, depth = 0 }) {
    const outer = { x: W / 2 - R - 20, y: H / 2 - R - 20 };
    const inner = { x: 82, y: 72 };
    const bare = (t) => {
        const a = (start + turn * t * turns) * Math.PI * 2;
        const c = Math.cos(a), s = Math.sin(a);
        const shape = (Math.abs(c) ** square + Math.abs(s) ** square) ** (-1 / square) * (1 + depth * Math.cos(petals * a));
        return { x: c * shape * (outer.x + (inner.x - outer.x) * t), y: s * shape * (outer.y + (inner.y - outer.y) * t) };
    };
    // Stretched to fill the board, whatever its shape.
    let widest = 0, highest = 0;
    for (let t = 0; t <= 1; t += 0.001) {
        const p = bare(t);
        widest = Math.max(widest, Math.abs(p.x));
        highest = Math.max(highest, Math.abs(p.y));
    }
    const point = (t) => {
        const p = bare(t);
        return { x: W / 2 + p.x * outer.x / widest, y: H / 2 + p.y * outer.y / highest };
    };

    // Points one unit apart, so that a place on the track is just a distance.
    const points = [point(0)];
    let last = points[0];
    let owed = 1;
    const SAMPLES = 20000;
    for (let i = 1; i <= SAMPLES; i++) {
        const next = point(i / SAMPLES);
        const step = Math.hypot(next.x - last.x, next.y - last.y);
        if (step >= owed) {
            const f = owed / step;
            points.push({ x: last.x + (next.x - last.x) * f, y: last.y + (next.y - last.y) * f });
            owed += 1;
        }
        owed -= step;
        last = next;
    }

    const length = points.length - 1;
    return {
        length,
        points,
        /** The point this far along, and which way the track runs there. */
        at(d) {
            const place = Math.max(0, Math.min(length, d));
            const i = Math.min(Math.floor(place), length - 1);
            const a = points[i], b = points[i + 1];
            const f = place - i;
            return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, angle: Math.atan2(b.y - a.y, b.x - a.x) };
        },
    };
}

const tracks = [];
/** The track of a stage, counted from 0. */
const trackFor = (stage) => (tracks[stage] ??= buildTrack(STAGES[stage].track));
