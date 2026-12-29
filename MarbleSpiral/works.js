// Threefold Cord: the yarns, the twelve works of the tabernacle, and the tracks.

const VIEW_W = 600;
const VIEW_H = 480;
const CENTER = { x: 300, y: 240 };

/** Each yarn has a sign as well as a colour, so nobody has to tell the colours apart. */
const YARNS = [
    { name: 'blue', color: '#2f78e0', sign: 'ring' },
    { name: 'scarlet', color: '#e03a35', sign: 'triangle' },
    { name: 'linen', color: '#f1e8d6', sign: 'square' },
    { name: 'purple', color: '#a63fc9', sign: 'diamond' },
    { name: 'saffron', color: '#f0b01e', sign: 'bars' },
    { name: "goats' hair", color: '#5d4636', sign: 'dot' },
];

/*
 * count   balls of yarn in the work
 * colors  how many of YARNS it uses
 * speed   how fast the leader crawls, in units a second
 * gold    how many balls are wound with gold thread
 * cloth   the colour of the cloth behind the board
 * track   turns   how many times it winds round
 *         spin    1 clockwise, -1 the other way
 *         from    the side it comes in at, in degrees: 0 right, 90 below, 180 left, 270 above
 *         square  2 is an ellipse, more is squarer, less is nearer a diamond
 *         waves   [how many, how deep]: a scalloped edge
 */
const WORKS = [
    { name: 'The Ten Curtains', ref: 'Exodus 26:1', verse: 'Thou shalt make the tabernacle with ten curtains of fine twined linen, and blue, and purple, and scarlet.',
        count: 30, colors: 3, speed: 22, gold: 0, cloth: '#26364f', track: { turns: 2.2, spin: 1, from: 0, square: 2 } },
    { name: 'The Loops of Blue', ref: 'Exodus 26:4', verse: 'Thou shalt make loops of blue upon the edge of the one curtain.',
        count: 34, colors: 3, speed: 24, gold: 0, cloth: '#1f4356', track: { turns: 2.2, spin: -1, from: 180, square: 2, waves: [10, 0.035] } },
    { name: 'The Tent', ref: 'Exodus 26:7', verse: 'Thou shalt make curtains of goats’ hair to be a covering upon the tabernacle.',
        count: 38, colors: 3, speed: 27, gold: 0, cloth: '#463a30', track: { turns: 2.3, spin: 1, from: 270, square: 1.6 } },
    { name: 'The Vail', ref: 'Exodus 26:31', verse: 'Thou shalt make a vail of blue, and purple, and scarlet, and fine twined linen of cunning work.',
        count: 40, colors: 4, speed: 25, gold: 3, cloth: '#3c2b52', track: { turns: 2.4, spin: -1, from: 0, square: 4 } },
    { name: 'The Door of the Tent', ref: 'Exodus 26:36', verse: 'Thou shalt make an hanging for the door of the tent, of blue, and purple, and scarlet.',
        count: 44, colors: 4, speed: 27, gold: 3, cloth: '#51293a', track: { turns: 2.5, spin: 1, from: 90, square: 3 } },
    { name: 'The Court', ref: 'Exodus 27:9', verse: 'There shall be hangings for the court of fine twined linen of an hundred cubits long.',
        count: 48, colors: 4, speed: 29, gold: 3, cloth: '#4b4532', track: { turns: 2.6, spin: 1, from: 180, square: 6 } },
    { name: 'The Gate of the Court', ref: 'Exodus 27:16', verse: 'For the gate of the court shall be an hanging of twenty cubits, wrought with needlework.',
        count: 46, colors: 5, speed: 27, gold: 4, cloth: '#2d4a41', track: { turns: 2.6, spin: -1, from: 270, square: 2.5 } },
    { name: 'The Ephod', ref: 'Exodus 28:6', verse: 'They shall make the ephod of gold, of blue, and of purple, of scarlet, and fine twined linen.',
        count: 49, colors: 5, speed: 27, gold: 5, cloth: '#5a3c1e', track: { turns: 2.7, spin: 1, from: 180, square: 1.7 } },
    { name: 'The Robe of Blue', ref: 'Exodus 28:31', verse: 'Thou shalt make the robe of the ephod all of blue.',
        count: 52, colors: 5, speed: 29, gold: 5, cloth: '#1b3a70', track: { turns: 2.8, spin: -1, from: 90, square: 2 } },
    { name: 'The Pomegranates', ref: 'Exodus 28:33', verse: 'Upon the hem of it thou shalt make pomegranates of blue, and of purple, and of scarlet.',
        count: 54, colors: 5, speed: 28, gold: 5, cloth: '#5a2322', track: { turns: 2.6, spin: 1, from: 0, square: 2, waves: [8, 0.045] } },
    { name: 'The Mitre', ref: 'Exodus 28:39', verse: 'Thou shalt make the mitre of fine linen, and thou shalt make the girdle of needlework.',
        count: 52, colors: 6, speed: 29, gold: 6, cloth: '#44485a', track: { turns: 2.8, spin: -1, from: 0, square: 3.4 } },
    { name: 'The Work Finished', ref: 'Exodus 39:32', verse: 'Thus was all the work of the tabernacle of the tent of the congregation finished.',
        count: 56, colors: 6, speed: 30, gold: 7, cloth: '#33205c', track: { turns: 3, spin: 1, from: 270, square: 2.2 } },
];

const OUTER = { x: 280, y: 220 }; // half the size of the spiral where it begins,
const INNER = { x: 95, y: 74 };   // and where it ends
const LEAD = 0.12;                // the first part of a turn comes in from off the board
const LEAD_OUT = 0.34;

/**
 * The track as points one unit apart, from the entrance to the basket. A place on
 * it is then one number, the distance along it.
 */
function buildTrack({ turns, spin, from, square, waves: [many, deep] = [0, 0] }) {
    const curve = (t) => {
        const angle = (from * Math.PI) / 180 + spin * t * turns * Math.PI * 2;
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        const shape = (Math.abs(cos) ** square + Math.abs(sin) ** square) ** (-1 / square);
        const outside = Math.max(0, 1 - (t * turns) / LEAD);
        const reach = shape * (1 - deep + deep * Math.cos(many * angle)) * (1 + LEAD_OUT * outside * outside);
        return {
            x: CENTER.x + cos * reach * (OUTER.x + (INNER.x - OUTER.x) * t),
            y: CENTER.y + sin * reach * (OUTER.y + (INNER.y - OUTER.y) * t),
        };
    };

    const SAMPLES = 8000;
    let a = curve(0);
    const points = [a];
    let walked = 0;
    for (let i = 1; i <= SAMPLES; i++) {
        const b = curve(i / SAMPLES);
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        while (walked + length >= points.length) {
            const f = (points.length - walked) / length;
            points.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });
        }
        walked += length;
        a = b;
    }
    return points;
}
