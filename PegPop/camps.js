// Peg Pop: the twelve camps, in the order Israel came to them. Each board is
// drawn from rows, lines and rings, and is the same every time it is played.

const row = (cx, y, n, gap) => Array.from({ length: n }, (_, i) => [cx + (i - (n - 1) / 2) * gap, y]);

const line = (x1, y1, x2, y2, n) => Array.from({ length: n }, (_, i) => {
    const k = n > 1 ? i / (n - 1) : 0;
    return [x1 + (x2 - x1) * k, y1 + (y2 - y1) * k];
});

const ring = (cx, cy, r, n) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
});

const peg = ([x, y], type) => ({ x, y, type });

/** The middle peg is the blue one, and every `stride`-th is brass. */
function pattern(points, stride) {
    const blue = Math.floor(points.length / 2);
    return points.map((p, i) => peg(p, i === blue ? 'blue' : i % stride === 1 ? 'brass' : 'wood'));
}

/** Brass exactly where it is wanted; the peg numbered `blue` among the rest is the blue one. */
const placed = (brass, rest, blue) => [
    ...brass.map((p) => peg(p, 'brass')),
    ...rest.map((p, i) => peg(p, i === blue ? 'blue' : 'wood')),
];

/** Tents side by side: brass at each peak and at the foot of each side. */
function tents(y, xs) {
    return {
        brass: xs.flatMap((x) => [[x, y], [x - 45, y + 90], [x + 45, y + 90]]),
        rest: xs.flatMap((x) => [[x - 15, y + 30], [x + 15, y + 30], [x - 30, y + 60], [x + 30, y + 60]]),
    };
}
const upper = tents(190, [90, 240, 390]);
const lower = tents(390, [165, 315]);

const CAMPS = [
    {
        name: 'Rameses', // the tribes drawn up in ranks
        verse: 'And the children of Israel journeyed from Rameses to Succoth.',
        ref: 'Exodus 12:37',
        sky: ['#1d2750', '#b8674a'],
        pegs: pattern([190, 242, 294, 346, 398].flatMap((y) => row(240, y, 9, 45)), 6),
    },
    {
        name: 'Succoth', // a booth hung with fruit
        verse: 'I made the children of Israel to dwell in booths, when I brought them out of the land of Egypt.',
        ref: 'Leviticus 23:43',
        sky: ['#23366b', '#c98a55'],
        pegs: pattern([
            ...line(70, 270, 210, 187, 6), [240, 170], ...line(270, 187, 410, 270, 6),
            ...line(80, 310, 80, 510, 6), ...row(240, 330, 6, 44), ...row(240, 400, 5, 44), ...row(240, 470, 4, 44),
            ...line(400, 310, 400, 510, 6),
        ], 5),
    },
    {
        name: 'The Red Sea', // a wall of water on either hand
        verse: 'The waters were a wall unto them on their right hand, and on their left.',
        ref: 'Exodus 14:22',
        sky: ['#101b40', '#2f7a8c'],
        pegs: pattern([
            ...[45, 90, 135].flatMap((x, i) => line(x, 180 + (i % 2) * 24, x, 480 + (i % 2) * 24, 7)),
            ...row(240, 530, 4, 44),
            ...[345, 390, 435].flatMap((x, i) => line(x, 180 + (i % 2) * 24, x, 480 + (i % 2) * 24, 7)),
        ], 5),
    },
    {
        name: 'Marah', // bitter waves
        verse: 'The LORD shewed him a tree, which when he had cast into the waters, the waters were made sweet.',
        ref: 'Exodus 15:25',
        sky: ['#1c3a5c', '#5d9a94'],
        pegs: pattern([0, 1, 2, 3, 4, 5].flatMap((r) => row(239 + (r % 2 ? 13.5 : -13.5), 190 + r * 52, 8, 54)), 4),
    },
    {
        name: 'Elim', // twelve wells of brass among seventy palm trees
        verse: 'And they came to Elim, where were twelve wells of water, and threescore and ten palm trees.',
        ref: 'Exodus 15:27',
        sky: ['#1f4a5e', '#d9a25e'],
        pegs: placed(
            [[190, 200], [290, 200], [240, 235], [190, 270], [290, 270], [240, 305],
                [190, 340], [290, 340], [240, 375], [190, 410], [290, 410], [240, 445]],
            [...[40, 72, 104, 136].flatMap((x, i) => line(x, 170 + (i % 2) * 22, x, 474 + (i % 2) * 22, 8)),
                ...[344, 376, 408, 440].flatMap((x, i) => line(x, 192 - (i % 2) * 22, x, 496 - (i % 2) * 22, 8)),
                ...row(240, 530, 6, 44)],
            66,
        ),
    },
    {
        name: 'Wilderness of Sin', // the small round thing
        verse: 'Behold, upon the face of the wilderness there lay a small round thing, as small as the hoar frost on the ground.',
        ref: 'Exodus 16:14',
        sky: ['#2b2a5a', '#c7b08a'],
        pegs: pattern([...ring(240, 300, 60, 12), ...ring(240, 300, 110, 16), ...row(240, 490, 7, 50)], 3),
    },
    {
        name: 'Rephidim', // the rock
        verse: 'Thou shalt smite the rock, and there shall come water out of it, that the people may drink.',
        ref: 'Exodus 17:6',
        sky: ['#3a2348', '#c96f48'],
        pegs: pattern([1, 3, 5, 7, 5, 3, 1].flatMap((n, r) => row(240, 180 + r * 48, n, 44)), 3),
    },
    {
        name: 'Sinai', // the mount
        verse: 'And the LORD came down upon mount Sinai, on the top of the mount.',
        ref: 'Exodus 19:20',
        sky: ['#141830', '#7a5a78'],
        pegs: pattern([1, 2, 3, 4, 5, 6, 7, 8].flatMap((n, r) => row(240, 170 + r * 46, n, 50)), 3),
    },
    {
        name: 'Kadesh', // the cluster from the brook of Eshcol
        verse: 'And they came unto the brook of Eshcol, and cut down from thence a branch with one cluster of grapes.',
        ref: 'Numbers 13:23',
        sky: ['#2a1f4e', '#8d6a9e'],
        pegs: pattern([9, 8, 7, 6, 5, 4, 3, 2, 1].flatMap((n, r) => row(240, 180 + r * 42, n, 46)), 3),
    },
    {
        name: 'Punon', // the serpent of brass upon a pole
        verse: 'As Moses lifted up the serpent in the wilderness, even so must the Son of man be lifted up.',
        ref: 'John 3:14',
        sky: ['#331a2e', '#b5524a'],
        pegs: placed(
            Array.from({ length: 14 }, (_, i) => [240 + Math.cos((i * Math.PI) / 4) * 62, 200 + i * 21]),
            [...[160, 188, 215, 270, 298, 354, 382, 438, 480, 510, 540].map((y) => [240, y]), ...line(60, 180, 160, 180, 4), ...line(320, 180, 420, 180, 4),
                ...line(70, 300, 70, 500, 6), ...line(410, 300, 410, 500, 6)],
            10,
        ),
    },
    {
        name: 'Beer', // the well, its water far down
        verse: 'Then Israel sang this song, Spring up, O well; sing ye unto it.',
        ref: 'Numbers 21:17',
        sky: ['#15315a', '#4f8f9f'],
        pegs: placed(
            [...row(240, 440, 6, 36), ...row(240, 475, 5, 36), ...row(240, 510, 6, 36)],
            [...line(110, 220, 110, 530, 11), ...line(370, 220, 370, 530, 11), ...row(240, 180, 4, 70),
                ...row(240, 300, 3, 60), ...row(240, 370, 4, 50), ...line(50, 260, 50, 500, 5), ...line(430, 260, 430, 500, 5)],
            27,
        ),
    },
    {
        name: 'Plains of Moab', // goodly tents, with Jordan below them
        verse: 'How goodly are thy tents, O Jacob, and thy tabernacles, O Israel!',
        ref: 'Numbers 24:5',
        sky: ['#26265c', '#e0a05c'],
        pegs: placed(
            [...upper.brass, ...lower.brass],
            [...upper.rest, ...lower.rest, ...row(240, 340, 8, 50), ...row(240, 525, 9, 50)],
            24,
        ),
    },
];

for (const camp of CAMPS) camp.pegs.forEach((p, id) => { p.id = id; });
