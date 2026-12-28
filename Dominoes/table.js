'use strict';
// Walk Together: where the bones go on the table, and drawing them. One unit is
// half a bone. The first bone is at (0, 0) and never moves: each end grows away
// from it, to the edge and then back along the next row, the right-hand end
// downwards and the left-hand end upwards.

const ROW = 2.5;        // from one row to the next; a double is 2 tall
const GAP = 0.06;
const MARGIN = 1.95;    // beside the rows, for the bends in the road
const LONGEST = 50;     // units in a road of all 28 bones, near enough

/**
 * Where everything goes when a row is `across` units wide. Every box is given
 * by its middle. `next` is where the next bone would go at each end.
 */
function roadShape(road, first, across, nextIsDouble = false) {
    const half = across / 2;
    const width = (bone) => (isDouble(bone) ? 1 : 2);
    const box = (x, y, w) => ({ x, y, w, h: w === 1 ? 2 : 1 });
    const bones = [];
    const start = width(road[first]);
    bones[first] = { ...box(0, 0, start), faces: road[first] };

    // side: +1 for the right-hand end, which grows down, -1 for the left-hand end.
    const grow = (side) => {
        let heading = side;
        let row = 0;
        let x = side * (start / 2 + GAP);
        const bends = [];
        const place = (w) => {
            if (x * heading + w > half + 1e-9) {
                bends.push({ x: heading * half, y: row * ROW, side, heading });
                row += side;
                heading = -heading;
                x = -heading * half;
            }
            const at = box(x + (heading * w) / 2, row * ROW, w);
            x += heading * (w + GAP);
            return at;
        };
        for (let i = first + side; i >= 0 && i < road.length; i += side) {
            const at = place(width(road[i]));
            // Rows that run backwards show each bone the other way round.
            const [a, b] = road[i];
            bones[i] = { ...at, faces: heading === side ? [a, b] : [b, a] };
        }
        return { next: place(nextIsDouble ? 1 : 2), bends };
    };
    const right = grow(1);
    const left = grow(-1);
    return {
        bones,
        next: { left: left.next, right: right.next },
        bends: { left: left.bends, right: right.bends },
        top: left.next.y - ROW / 2,
        bottom: right.next.y + ROW / 2,
    };
}

/** The row width that lets the longest road be drawn largest in a space of w by h. */
function chooseAcross(w, h) {
    let best = { across: 8, unit: 0 };
    for (let across = 8; across <= 34; across++) {
        const rows = Math.ceil(LONGEST / across) + 1;
        const unit = Math.min(w / (across + MARGIN * 2), h / (rows * ROW));
        if (unit > best.unit) best = { across, unit };
    }
    return best.across;
}

/** The middle of the road, from the left-hand end to the right-hand one, as an SVG path. */
function roadPath({ next, bends }) {
    const arm = (list, end) => list.map(({ x, y, side, heading }) =>
        `L${x} ${y}A${ROW / 2} ${ROW / 2} 0 0 ${heading * side > 0 ? 1 : 0} ${x} ${y + side * ROW}`).join('') + `L${end.x} ${end.y}`;
    return `M0 0${arm(bends.left, next.left)}M0 0${arm(bends.right, next.right)}`;
}

// --- Bones ---------------------------------------------------------------------------

// Where the pips go in half a bone, on a 3 by 3 grid, as [column, row].
const PIPS = [
    [],
    [[1, 1]],
    [[0, 0], [2, 2]],
    [[0, 0], [1, 1], [2, 2]],
    [[0, 0], [2, 0], [0, 2], [2, 2]],
    [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
    [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]],
];

/** SVG for one bone in a box of w by h units whose middle is (x, y). */
function boneSvg(x, y, w, h, faces, extra = '') {
    const flat = w > h;
    const half = (value, k) => {
        const cx = x + (flat ? k - 0.5 : 0);
        const cy = y + (flat ? 0 : k - 0.5);
        return PIPS[value].map(([c, r]) => {
            // Turn the pattern with the bone, so that a six keeps its rows along the short side.
            const [dx, dy] = flat ? [r - 1, 1 - c] : [c - 1, r - 1];
            return `<circle cx="${cx + dx * 0.26}" cy="${cy + dy * 0.26}" r="0.1"/>`;
        }).join('');
    };
    const inset = 0.03;
    return `<g class="bone ${extra}">`
        + `<rect class="edge" x="${x - w / 2 + inset}" y="${y - h / 2 + inset + 0.05}" width="${w - inset * 2}" height="${h - inset * 2}" rx="0.16"/>`
        + `<rect class="face" x="${x - w / 2 + inset}" y="${y - h / 2 + inset}" width="${w - inset * 2}" height="${h - inset * 2 - 0.05}" rx="0.16"/>`
        + `<path class="bar" d="${flat ? `M${x} ${y - 0.32}v0.64` : `M${x - 0.32} ${y}h0.64`}"/>`
        + `<g class="n${faces[0]}">${half(faces[0], 0)}</g><g class="n${faces[1]}">${half(faces[1], 1)}</g></g>`;
}

/** An upright bone as a picture of its own, for a hand. */
const boneIcon = (bone) => `<svg viewBox="-0.5 -1 1 2" aria-hidden="true">${boneSvg(0, 0, 1, 2, bone)}</svg>`;
