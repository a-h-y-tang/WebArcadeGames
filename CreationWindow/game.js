/*
 * Creation Window — a stained glass jigsaw.
 *
 * Five windows, one for each day of creation, are painted in code onto an
 * offscreen canvas, cut into interlocking jigsaw pieces and tipped out onto the
 * workbench either side of an empty frame. Drag the glass back into the frame.
 *
 * Everything lives in script scope so the Playwright tests can read the state.
 */

'use strict';

// ---------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------
var CANVAS_W = 900;
var CANVAS_H = 580;
var BOARD_SIZE = 400;
var BOARD_X = Math.round((CANVAS_W - BOARD_SIZE) / 2);   // 250
var BOARD_Y = 80;
var SCENE_SIZE = BOARD_SIZE;
var FRAME = 16;                   // the stone frame around the glass
var MOVE_STEP = 10;               // arrow-key step, in canvas pixels
var FINE_STEP = 1;                // ...with Shift held
var TAB = 0.2;                    // knob height, as a fraction of a piece side

// The two workbench strips, left and right of the frame.
var BENCH = [
    { x: 8, y: 44, w: BOARD_X - FRAME - 20, h: CANVAS_H - 88 },
    { x: BOARD_X + BOARD_SIZE + FRAME + 12, y: 44, w: CANVAS_W - (BOARD_X + BOARD_SIZE + FRAME + 12) - 8, h: CANVAS_H - 88 },
];

// ---------------------------------------------------------------------------
// The windows
// ---------------------------------------------------------------------------
var SCENES = [
    {
        name: 'Let there be light',
        verse: 'And God said, "Let there be light," and there was light.',
        ref: 'Genesis 1:3',
    },
    {
        name: 'The waters and the sky',
        verse: 'And God made the vault and separated the water under the vault from the water above it. God called the vault "sky".',
        ref: 'Genesis 1:7-8',
    },
    {
        name: 'Land, seed and fruit',
        verse: 'Then God said, "Let the land produce vegetation: seed-bearing plants and trees on the land that bear fruit with seed in it."',
        ref: 'Genesis 1:11',
    },
    {
        name: 'Sun, moon and stars',
        verse: 'God made two great lights — the greater light to govern the day and the lesser light to govern the night. He also made the stars.',
        ref: 'Genesis 1:16',
    },
    {
        name: 'Fish of the sea, birds of the air',
        verse: 'And God said, "Let the water teem with living creatures, and let birds fly above the earth across the vault of the sky."',
        ref: 'Genesis 1:20',
    },
];

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
var canvas = document.getElementById('canvas');
var ctx = canvas.getContext('2d');

var sceneCanvas = document.createElement('canvas');
sceneCanvas.width = SCENE_SIZE;
sceneCanvas.height = SCENE_SIZE;
var sceneCtx = sceneCanvas.getContext('2d');

// A canvas used only for hit testing, so the main transform is never involved.
var hitCanvas = document.createElement('canvas');
hitCanvas.width = CANVAS_W;
hitCanvas.height = CANVAS_H;
var hitCtx = hitCanvas.getContext('2d');

var gridSize = 4;                 // pieces across and down
var cellSize = BOARD_SIZE / gridSize;
var SNAP_RADIUS = cellSize / 3;
var sceneIndex = 0;
var cutSeed = 1;
var benchSeed = 1;            // which workbench slot each piece is dealt to
var pieces = [];                  // in row-major order; indexes are stable
var zOrder = [];                  // draw / pick order, last is on top
var held = null;                  // piece under the pointer, while dragging
var selected = null;              // piece chosen with the keyboard
var grab = { x: 0, y: 0 };        // pointer offset inside the held piece
var hintsUsed = 0;
var gameState = 'playing';        // 'playing' | 'won'
var startedAt = 0;                // 0 until the first move
var finishedAt = 0;
var glow = 0;                     // win animation

// ---------------------------------------------------------------------------
// A small seeded random number generator, so a cut can be reproduced.
// ---------------------------------------------------------------------------
function rng(seed) {
    var s = (seed >>> 0) || 1;
    return function () {
        s ^= s << 13; s >>>= 0;
        s ^= s >> 17;
        s ^= s << 5; s >>>= 0;
        return s / 4294967296;
    };
}

// ---------------------------------------------------------------------------
// Painting the glass
// ---------------------------------------------------------------------------
var LEAD = '#141826';

function pane(c, draw, fill, lead) {
    c.beginPath();
    draw();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (lead !== null) {
        c.strokeStyle = lead || LEAD;
        c.lineWidth = 3;
        c.lineJoin = 'round';
        c.stroke();
    }
}

function starPath(c, x, y, r, points) {
    for (var i = 0; i < points * 2; i++) {
        var rad = i % 2 ? r * 0.44 : r;
        var a = (Math.PI * i) / points - Math.PI / 2;
        var px = x + Math.cos(a) * rad;
        var py = y + Math.sin(a) * rad;
        if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.closePath();
}

/** The ring of small coloured panes every window carries round its edge. */
function paintBorder(c, colours) {
    var band = SCENE_SIZE * 0.07;
    var step = SCENE_SIZE / 10;
    var k = 0;
    for (var i = 0; i < 10; i++) {
        var fill = colours[k++ % colours.length];
        pane(c, function () { c.rect(i * step, 0, step, band); }, fill);
        pane(c, function () { c.rect(i * step, SCENE_SIZE - band, step, band); }, colours[k++ % colours.length]);
    }
    for (var j = 1; j < 9; j++) {
        pane(c, function () { c.rect(0, j * step, band, step); }, colours[k++ % colours.length]);
        pane(c, function () { c.rect(SCENE_SIZE - band, j * step, band, step); }, colours[k++ % colours.length]);
    }
}

/** A soft wash of light over the finished glass. */
function paintGlassSheen(c) {
    var g = c.createLinearGradient(0, 0, SCENE_SIZE * 0.6, SCENE_SIZE);
    g.addColorStop(0, 'rgba(255,255,255,0.22)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.05)');
    g.addColorStop(1, 'rgba(0,0,0,0.12)');
    c.fillStyle = g;
    c.fillRect(0, 0, SCENE_SIZE, SCENE_SIZE);
}

function paintScene(c, index) {
    var S = SCENE_SIZE;
    c.save();
    c.clearRect(0, 0, S, S);
    c.lineJoin = 'round';

    if (index === 0) {
        // Day one: light divided from the darkness.
        var sky = c.createLinearGradient(0, 0, 0, S);
        sky.addColorStop(0, '#2a1b57');
        sky.addColorStop(1, '#090c1e');
        c.fillStyle = sky;
        c.fillRect(0, 0, S, S);
        var cx = S / 2, cy = S * 0.42;
        var rays = ['#ffe9a8', '#ffd066', '#f6b23c', '#ffdf8d'];
        for (var i = 0; i < 16; i++) {
            var a0 = (Math.PI * 2 * i) / 16;
            var a1 = a0 + Math.PI / 16;
            pane(c, (function (a0, a1) {
                return function () {
                    c.moveTo(cx, cy);
                    c.lineTo(cx + Math.cos(a0) * S, cy + Math.sin(a0) * S);
                    c.lineTo(cx + Math.cos(a1) * S, cy + Math.sin(a1) * S);
                    c.closePath();
                };
            })(a0, a1), rays[i % rays.length]);
        }
        pane(c, function () { c.arc(cx, cy, S * 0.17, 0, Math.PI * 2); }, '#fffbe8');
        pane(c, function () { c.arc(cx, cy, S * 0.1, 0, Math.PI * 2); }, '#ffffff');
        // the deep still waters below
        pane(c, function () { c.rect(0, S * 0.74, S, S * 0.26); }, '#10224a');
        for (var w = 0; w < 3; w++) {
            pane(c, (function (w) {
                return function () {
                    var y = S * (0.78 + w * 0.07);
                    c.moveTo(0, y);
                    for (var x = 0; x <= S; x += S / 8) c.quadraticCurveTo(x + S / 16, y - 7, x + S / 8, y);
                };
            })(w), null, '#2e4f8f');
        }
        paintBorder(c, ['#3d2f7a', '#5a3fa8', '#8f6ad6', '#2a1b57']);
    } else if (index === 1) {
        // Day two: the vault, with water above and water below.
        var up = c.createLinearGradient(0, 0, 0, S * 0.5);
        up.addColorStop(0, '#9fd2f5');
        up.addColorStop(1, '#4e9fe0');
        c.fillStyle = up;
        c.fillRect(0, 0, S, S * 0.5);
        pane(c, function () { c.rect(0, S * 0.46, S, S * 0.08); }, '#d8ecff');
        var low = c.createLinearGradient(0, S * 0.54, 0, S);
        low.addColorStop(0, '#1d6fa8');
        low.addColorStop(1, '#0b3a63');
        c.fillStyle = low;
        c.fillRect(0, S * 0.54, S, S * 0.46);
        // clouds, built from overlapping panes of white glass
        var clouds = [[S * 0.27, S * 0.21, S * 0.085], [S * 0.68, S * 0.28, S * 0.075], [S * 0.47, S * 0.13, S * 0.055]];
        clouds.forEach(function (q) {
            [[-0.9, 0.18, 0.72], [0.9, 0.2, 0.66], [0, -0.12, 1]].forEach(function (lobe) {
                pane(c, function () {
                    c.arc(q[0] + q[2] * lobe[0], q[1] + q[2] * lobe[1], q[2] * lobe[2], 0, Math.PI * 2);
                }, '#f4f9ff');
            });
        });
        // drops of the water above, held up by the vault
        [[0.17, 0.37], [0.37, 0.41], [0.58, 0.36], [0.82, 0.42]].forEach(function (d) {
            pane(c, function () {
                c.moveTo(S * d[0], S * (d[1] - 0.045));
                c.quadraticCurveTo(S * (d[0] + 0.035), S * (d[1] + 0.02), S * d[0], S * (d[1] + 0.03));
                c.quadraticCurveTo(S * (d[0] - 0.035), S * (d[1] + 0.02), S * d[0], S * (d[1] - 0.045));
            }, '#d8ecff');
        });
        for (var ww = 0; ww < 5; ww++) {
            pane(c, (function (ww) {
                return function () {
                    var y = S * (0.6 + ww * 0.08);
                    c.moveTo(0, y);
                    for (var x = 0; x <= S; x += S / 6) c.quadraticCurveTo(x + S / 12, y - 10, x + S / 6, y);
                };
            })(ww), null, '#7fc4ef');
        }
        paintBorder(c, ['#0b3a63', '#1d6fa8', '#9fd2f5', '#4e9fe0']);
    } else if (index === 2) {
        // Day three: dry land, seed and fruit.
        var sk = c.createLinearGradient(0, 0, 0, S * 0.6);
        sk.addColorStop(0, '#bfe3f7');
        sk.addColorStop(1, '#f3e2b6');
        c.fillStyle = sk;
        c.fillRect(0, 0, S, S);
        pane(c, function () { c.arc(S * 0.2, S * 0.74, S * 0.34, Math.PI, 0); }, '#5fa14b');
        pane(c, function () { c.arc(S * 0.82, S * 0.78, S * 0.3, Math.PI, 0); }, '#3f7f3c');
        pane(c, function () { c.rect(0, S * 0.8, S, S * 0.2); }, '#2f6b33');
        pane(c, function () {
            c.moveTo(S * 0.46, S * 0.82);
            c.lineTo(S * 0.5, S * 0.42);
            c.lineTo(S * 0.58, S * 0.42);
            c.lineTo(S * 0.56, S * 0.82);
            c.closePath();
        }, '#8a5a2b');
        pane(c, function () { c.arc(S * 0.54, S * 0.36, S * 0.2, 0, Math.PI * 2); }, '#49913f');
        pane(c, function () { c.arc(S * 0.4, S * 0.44, S * 0.11, 0, Math.PI * 2); }, '#5fae4c');
        pane(c, function () { c.arc(S * 0.68, S * 0.44, S * 0.1, 0, Math.PI * 2); }, '#5fae4c');
        [[0.48, 0.3], [0.6, 0.38], [0.44, 0.44], [0.66, 0.3]].forEach(function (f) {
            pane(c, function () { c.arc(S * f[0], S * f[1], S * 0.031, 0, Math.PI * 2); }, '#d8453c');
        });
        [[0.12, 0.88], [0.26, 0.92], [0.78, 0.9], [0.9, 0.85]].forEach(function (f) {
            pane(c, function () { starPath(c, S * f[0], S * f[1], S * 0.035, 6); }, '#ffd863');
        });
        paintBorder(c, ['#2f6b33', '#5fa14b', '#f3e2b6', '#8a5a2b']);
    } else if (index === 3) {
        // Day four: the greater light, the lesser light, and the stars.
        var nt = c.createLinearGradient(0, 0, S, S);
        nt.addColorStop(0, '#ffd37a');
        nt.addColorStop(0.45, '#9a6fbd');
        nt.addColorStop(1, '#11173a');
        c.fillStyle = nt;
        c.fillRect(0, 0, S, S);
        pane(c, function () { c.arc(S * 0.3, S * 0.32, S * 0.16, 0, Math.PI * 2); }, '#ffe8a3');
        for (var r = 0; r < 12; r++) {
            pane(c, (function (r) {
                return function () {
                    var a = (Math.PI * 2 * r) / 12;
                    c.moveTo(S * 0.3 + Math.cos(a) * S * 0.17, S * 0.32 + Math.sin(a) * S * 0.17);
                    c.lineTo(S * 0.3 + Math.cos(a) * S * 0.25, S * 0.32 + Math.sin(a) * S * 0.25);
                };
            })(r), null, '#fff3cd');
        }
        pane(c, function () {
            c.arc(S * 0.73, S * 0.66, S * 0.16, Math.PI * 0.42, Math.PI * 1.58);
            c.arc(S * 0.635, S * 0.66, S * 0.145, Math.PI * 1.5, Math.PI * 0.5, true);
            c.closePath();
        }, '#eef3ff');
        [[0.56, 0.22, 0.034], [0.84, 0.3, 0.026], [0.46, 0.6, 0.022], [0.2, 0.74, 0.03],
         [0.9, 0.5, 0.02], [0.36, 0.86, 0.026], [0.62, 0.86, 0.022], [0.84, 0.82, 0.03],
         [0.3, 0.52, 0.018], [0.5, 0.44, 0.02], [0.14, 0.42, 0.022], [0.68, 0.14, 0.02]].forEach(function (s) {
            pane(c, function () { starPath(c, S * s[0], S * s[1], S * s[2], 5); }, '#fff6d2');
        });
        paintBorder(c, ['#11173a', '#9a6fbd', '#ffd37a', '#3b2b6b']);
    } else {
        // Day five: fish in the water, birds in the air.
        var air = c.createLinearGradient(0, 0, 0, S * 0.55);
        air.addColorStop(0, '#ffe0a8');
        air.addColorStop(1, '#8fd0ef');
        c.fillStyle = air;
        c.fillRect(0, 0, S, S);
        var sea = c.createLinearGradient(0, S * 0.5, 0, S);
        sea.addColorStop(0, '#2f9bc9');
        sea.addColorStop(1, '#0d4b74');
        c.fillStyle = sea;
        c.fillRect(0, S * 0.5, S, S * 0.5);
        pane(c, function () {
            c.moveTo(0, S * 0.52);
            for (var x = 0; x <= S; x += S / 6) c.quadraticCurveTo(x + S / 12, S * 0.49, x + S / 6, S * 0.52);
        }, null, '#cdeeff');
        var fish = [[0.3, 0.68, 0.1, '#ffb23f'], [0.62, 0.78, 0.085, '#e8625f'], [0.78, 0.6, 0.07, '#f3dd6a']];
        fish.forEach(function (f) {
            var fx = S * f[0], fy = S * f[1], fr = S * f[2];
            pane(c, function () { c.ellipse(fx, fy, fr, fr * 0.6, 0, 0, Math.PI * 2); }, f[3]);
            pane(c, function () {
                c.moveTo(fx - fr * 0.95, fy);
                c.lineTo(fx - fr * 1.7, fy - fr * 0.55);
                c.lineTo(fx - fr * 1.7, fy + fr * 0.55);
                c.closePath();
            }, f[3]);
            pane(c, function () { c.arc(fx + fr * 0.45, fy - fr * 0.12, fr * 0.1, 0, Math.PI * 2); }, '#10131f');
        });
        pane(c, function () { c.arc(S * 0.21, S * 0.19, S * 0.08, 0, Math.PI * 2); }, '#ffd87a');
        [[0.2, 0.18], [0.44, 0.13], [0.8, 0.16]].forEach(function (wd) {
            var base = S * 0.925;
            pane(c, function () {
                c.moveTo(S * wd[0] - S * 0.026, base);
                c.quadraticCurveTo(S * (wd[0] - 0.08), base - S * wd[1] * 0.6, S * wd[0], base - S * wd[1]);
                c.quadraticCurveTo(S * (wd[0] + 0.08), base - S * wd[1] * 0.6, S * wd[0] + S * 0.026, base);
                c.closePath();
            }, '#2f7d5f');
        });
        var birds = [[0.34, 0.16, 0.06], [0.56, 0.1, 0.05], [0.74, 0.22, 0.058]];
        birds.forEach(function (b) {
            var bx = S * b[0], by = S * b[1], br = S * b[2];
            pane(c, function () {
                c.moveTo(bx - br * 2, by);
                c.quadraticCurveTo(bx - br, by - br * 1.5, bx, by);
                c.quadraticCurveTo(bx + br, by - br * 1.5, bx + br * 2, by);
            }, null, '#3c2d4f');
        });
        // the dove: tail, body, wing, head and beak
        var dx0 = S * 0.47, dy0 = S * 0.36, dr = S * 0.085;
        pane(c, function () {
            c.moveTo(dx0 - dr * 0.7, dy0);
            c.lineTo(dx0 - dr * 1.9, dy0 - dr * 0.5);
            c.lineTo(dx0 - dr * 1.75, dy0 + dr * 0.45);
            c.closePath();
        }, '#e8edff');
        pane(c, function () { c.ellipse(dx0, dy0, dr, dr * 0.62, -0.15, 0, Math.PI * 2); }, '#fdfdff');
        pane(c, function () {
            c.moveTo(dx0 - dr * 0.5, dy0 - dr * 0.25);
            c.quadraticCurveTo(dx0 + dr * 0.1, dy0 - dr * 1.25, dx0 + dr * 0.6, dy0 - dr * 0.15);
            c.quadraticCurveTo(dx0 + dr * 0.1, dy0 + dr * 0.2, dx0 - dr * 0.5, dy0 - dr * 0.25);
        }, '#dfe7ff');
        pane(c, function () { c.arc(dx0 + dr * 0.95, dy0 - dr * 0.55, dr * 0.4, 0, Math.PI * 2); }, '#fdfdff');
        pane(c, function () {
            c.moveTo(dx0 + dr * 1.3, dy0 - dr * 0.6);
            c.lineTo(dx0 + dr * 1.95, dy0 - dr * 0.4);
            c.lineTo(dx0 + dr * 1.3, dy0 - dr * 0.2);
            c.closePath();
        }, '#f0b23c');
        pane(c, function () { c.arc(dx0 + dr * 1.0, dy0 - dr * 0.72, dr * 0.1, 0, Math.PI * 2); }, '#10131f');
        paintBorder(c, ['#0d4b74', '#2f9bc9', '#ffe0a8', '#f3dd6a']);
    }

    paintGlassSheen(c);
    c.restore();
}

// ---------------------------------------------------------------------------
// Cutting the window into pieces
// ---------------------------------------------------------------------------
/**
 * One edge between two pieces. Straight edges (the outside of the window) hold
 * only their end points; cut edges also hold the control points of the knob,
 * so both pieces that share the edge trace exactly the same curve.
 */
function makeEdge(ax, ay, bx, by, sign) {
    if (!sign) return { straight: true, a: [ax, ay], b: [bx, by] };
    var dx = bx - ax, dy = by - ay;
    var len = Math.hypot(dx, dy);
    var ux = dx / len, uy = dy / len;
    var vx = -uy * sign, vy = ux * sign;
    var t = len * TAB;
    var at = function (f, o) { return [ax + ux * len * f + vx * t * o, ay + uy * len * f + vy * t * o]; };
    return {
        straight: false,
        a: [ax, ay], b: [bx, by],
        p1: at(0.38, 0), c1: at(0.3, 0.32), c2: at(0.32, 1.02),
        p2: at(0.5, 1.02),
        c3: at(0.68, 1.02), c4: at(0.7, 0.32), p3: at(0.62, 0),
    };
}

function traceEdge(path, e, forward) {
    if (e.straight) { path.lineTo.apply(path, forward ? e.b : e.a); return; }
    if (forward) {
        path.lineTo(e.p1[0], e.p1[1]);
        path.bezierCurveTo(e.c1[0], e.c1[1], e.c2[0], e.c2[1], e.p2[0], e.p2[1]);
        path.bezierCurveTo(e.c3[0], e.c3[1], e.c4[0], e.c4[1], e.p3[0], e.p3[1]);
        path.lineTo(e.b[0], e.b[1]);
    } else {
        path.lineTo(e.p3[0], e.p3[1]);
        path.bezierCurveTo(e.c4[0], e.c4[1], e.c3[0], e.c3[1], e.p2[0], e.p2[1]);
        path.bezierCurveTo(e.c2[0], e.c2[1], e.c1[0], e.c1[1], e.p1[0], e.p1[1]);
        path.lineTo(e.a[0], e.a[1]);
    }
}

function homeCentre(p) {
    return { x: BOARD_X + (p.col + 0.5) * cellSize, y: BOARD_Y + (p.row + 0.5) * cellSize };
}

function pieceCentre(p) {
    var h = homeCentre(p);
    return { x: h.x + p.dx, y: h.y + p.dy };
}

function buildPuzzle() {
    cellSize = BOARD_SIZE / gridSize;
    SNAP_RADIUS = cellSize / 3;
    var rand = rng(cutSeed * 7919 + gridSize * 131 + sceneIndex * 17);
    var n = gridSize;
    var px = function (c) { return BOARD_X + c * cellSize; };
    var py = function (r) { return BOARD_Y + r * cellSize; };

    // hEdge[r][c] runs left to right along the top of cell (r, c).
    var hEdge = [], vEdge = [];
    for (var r = 0; r <= n; r++) {
        hEdge[r] = [];
        for (var c = 0; c < n; c++) {
            var sign = r === 0 || r === n ? 0 : (rand() < 0.5 ? -1 : 1);
            hEdge[r][c] = makeEdge(px(c), py(r), px(c + 1), py(r), sign);
        }
    }
    // vEdge[r][c] runs top to bottom along the left of cell (r, c).
    for (var rr = 0; rr < n; rr++) {
        vEdge[rr] = [];
        for (var cc = 0; cc <= n; cc++) {
            var s2 = cc === 0 || cc === n ? 0 : (rand() < 0.5 ? -1 : 1);
            vEdge[rr][cc] = makeEdge(px(cc), py(rr), px(cc), py(rr + 1), s2);
        }
    }

    pieces = [];
    for (var row = 0; row < n; row++) {
        for (var col = 0; col < n; col++) {
            var path = new Path2D();
            path.moveTo(px(col), py(row));
            traceEdge(path, hEdge[row][col], true);           // top, left to right
            traceEdge(path, vEdge[row][col + 1], true);       // right, top to bottom
            traceEdge(path, hEdge[row + 1][col], false);      // bottom, right to left
            traceEdge(path, vEdge[row][col], false);          // left, bottom to top
            path.closePath();
            pieces.push({ row: row, col: col, path: path, dx: 0, dy: 0, placed: false });
        }
    }
    zOrder = pieces.slice();
}

/** Deals the pieces out onto the two workbench strips. */
function shufflePieces(seed) {
    var rand = rng(seed);
    var n = pieces.length;
    var slots = [];
    var perStrip = Math.ceil(n / 2);
    BENCH.forEach(function (strip) {
        var cols = Math.max(1, Math.ceil(Math.sqrt((perStrip * strip.w) / strip.h)));
        var rows = Math.ceil(perStrip / cols);
        var sx = strip.w / cols;
        var sy = strip.h / rows;
        for (var r = 0; r < rows; r++) {
            for (var c = 0; c < cols; c++) {
                slots.push({
                    x: strip.x + sx * (c + 0.5) + (rand() - 0.5) * sx * 0.2,
                    y: strip.y + sy * (r + 0.5) + (rand() - 0.5) * sy * 0.2,
                });
            }
        }
    });
    // Fisher-Yates, so the picture is well scrambled across the bench.
    for (var i = slots.length - 1; i > 0; i--) {
        var j = Math.floor(rand() * (i + 1));
        var t = slots[i]; slots[i] = slots[j]; slots[j] = t;
    }
    var order = pieces.map(function (p, k) { return k; });
    for (var a = order.length - 1; a > 0; a--) {
        var b = Math.floor(rand() * (a + 1));
        var tmp = order[a]; order[a] = order[b]; order[b] = tmp;
    }

    var margin = cellSize * 0.72;
    order.forEach(function (idx, k) {
        var p = pieces[idx];
        var slot = slots[k % slots.length];
        var home = homeCentre(p);
        var x = clamp(slot.x, margin, CANVAS_W - margin);
        var y = clamp(slot.y, margin, CANVAS_H - margin);
        p.dx = x - home.x;
        p.dy = y - home.y;
        p.placed = false;
    });
    zOrder = pieces.slice();
    held = null;
    selected = null;
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

// ---------------------------------------------------------------------------
// Game flow
// ---------------------------------------------------------------------------
function placedCount() {
    return pieces.reduce(function (n, p) { return n + (p.placed ? 1 : 0); }, 0);
}

function setStatus(text) {
    document.getElementById('status').textContent = text;
}

function formatTime(ms) {
    var total = Math.floor(ms / 1000);
    return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0');
}

function elapsed() {
    if (!startedAt) return 0;
    return (finishedAt || Date.now()) - startedAt;
}

function updateHud() {
    document.getElementById('placed').textContent = placedCount() + ' / ' + pieces.length;
    document.getElementById('hints').textContent = String(hintsUsed);
    document.getElementById('clock').textContent = formatTime(elapsed());
    document.getElementById('scene-label').textContent = SCENES[sceneIndex].name;
    document.querySelectorAll('.level-btn').forEach(function (btn) {
        btn.classList.toggle('active', Number(btn.dataset.size) === gridSize);
    });
}

function startClock() {
    if (!startedAt && gameState === 'playing') startedAt = Date.now();
}

function newPuzzle(options) {
    var opts = options || {};
    if (opts.seed !== undefined) cutSeed = opts.seed;
    benchSeed = (benchSeed + 1) >>> 0;
    hintsUsed = 0;
    startedAt = 0;
    finishedAt = 0;
    glow = 0;
    gameState = 'playing';
    hideOverlay();
    buildPuzzle();
    shufflePieces(benchSeed * 2654435761 + cutSeed * 7717 + gridSize);
    updateHud();
    setStatus('Drag the glass back into the frame.');
    draw();
}

function setScene(index) {
    sceneIndex = ((index % SCENES.length) + SCENES.length) % SCENES.length;
    paintScene(sceneCtx, sceneIndex);
    newPuzzle({ seed: cutSeed + 1 });
}

function setGridSize(size) {
    if (size === gridSize) {
        newPuzzle({ seed: cutSeed + 1 });
        return;
    }
    gridSize = size;
    newPuzzle({ seed: cutSeed + 1 });
}

function hideOverlay() {
    document.getElementById('overlay').classList.remove('show');
}

function showWin() {
    var scene = SCENES[sceneIndex];
    document.getElementById('overlay-title').textContent = 'The window is whole — very good!';
    document.getElementById('overlay-sub').textContent =
        '“' + scene.verse + '” — ' + scene.ref +
        '  ·  ' + pieces.length + ' pieces in ' + formatTime(elapsed()) +
        (hintsUsed ? ' with ' + hintsUsed + (hintsUsed === 1 ? ' hint' : ' hints') : ' with no hints');
    document.getElementById('overlay').classList.add('show');
}

function checkWin() {
    if (gameState !== 'playing' || placedCount() < pieces.length) return;
    gameState = 'won';
    finishedAt = Date.now();
    if (!startedAt) startedAt = finishedAt;
    held = null;
    selected = null;
    setStatus('Every piece is home — the light comes through.');
    updateHud();
    showWin();
}

/** Snaps a piece home if it is close enough. Returns true if it went in. */
function tryPlace(p) {
    if (p.placed) return false;
    if (Math.hypot(p.dx, p.dy) > SNAP_RADIUS) return false;
    p.dx = 0;
    p.dy = 0;
    p.placed = true;
    // Placed pieces live at the bottom of the pile.
    zOrder = zOrder.filter(function (q) { return q !== p; });
    zOrder.unshift(p);
    updateHud();
    checkWin();
    return true;
}

function hint() {
    if (gameState !== 'playing') return;
    var p = pieces.find(function (q) { return !q.placed; });
    if (!p) return;
    startClock();
    hintsUsed++;
    p.dx = 0;
    p.dy = 0;
    p.placed = true;
    zOrder = zOrder.filter(function (q) { return q !== p; });
    zOrder.unshift(p);
    if (held === p) held = null;
    if (selected === p) selected = nextLoose(p);
    setStatus('A piece of glass finds its place.');
    updateHud();
    checkWin();
    draw();
}

function nextLoose(after) {
    var start = after ? pieces.indexOf(after) : -1;
    for (var k = 1; k <= pieces.length; k++) {
        var p = pieces[(start + k + pieces.length) % pieces.length];
        if (!p.placed) return p;
    }
    return null;
}

// ---------------------------------------------------------------------------
// Picking pieces up
// ---------------------------------------------------------------------------
function canvasPoint(event) {
    var rect = canvas.getBoundingClientRect();
    return {
        x: ((event.clientX - rect.left) / rect.width) * canvas.width,
        y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
}

function pieceAt(x, y) {
    for (var i = zOrder.length - 1; i >= 0; i--) {
        var p = zOrder[i];
        if (p.placed) continue;
        if (hitCtx.isPointInPath(p.path, x - p.dx, y - p.dy)) return p;
    }
    return null;
}

function pointerDown(event) {
    if (gameState !== 'playing') return;
    var pt = canvasPoint(event);
    var p = pieceAt(pt.x, pt.y);
    if (!p) return;
    held = p;
    selected = p;
    var c = pieceCentre(p);
    grab = { x: pt.x - c.x, y: pt.y - c.y };
    zOrder = zOrder.filter(function (q) { return q !== p; });
    zOrder.push(p);
    canvas.classList.add('dragging');
    startClock();
    draw();
}

function pointerMove(event) {
    if (!held) return;
    var pt = canvasPoint(event);
    var home = homeCentre(held);
    var margin = cellSize * 0.4;
    held.dx = clamp(pt.x - grab.x, margin, CANVAS_W - margin) - home.x;
    held.dy = clamp(pt.y - grab.y, margin, CANVAS_H - margin) - home.y;
    draw();
}

function pointerUp() {
    if (!held) return;
    var p = held;
    held = null;
    canvas.classList.remove('dragging');
    if (tryPlace(p)) {
        if (gameState === 'playing') setStatus('That one clicks in.');
    } else {
        setStatus('Still loose — try it somewhere else.');
    }
    draw();
}

canvas.addEventListener('mousedown', pointerDown);
window.addEventListener('mousemove', pointerMove);
window.addEventListener('mouseup', pointerUp);
canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

// ---------------------------------------------------------------------------
// Keyboard
// ---------------------------------------------------------------------------
var ARROWS = {
    ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
};

window.addEventListener('keydown', function (event) {
    var key = event.key;

    if (key === ' ' || key === 'Spacebar') {
        event.preventDefault();
        if (gameState !== 'playing') return;
        selected = nextLoose(selected);
        setStatus(selected ? 'Piece chosen — carry it with the arrow keys.' : 'Every piece is home.');
        draw();
        return;
    }

    if (ARROWS[key]) {
        event.preventDefault();
        if (gameState !== 'playing') return;
        if (!selected || selected.placed) selected = nextLoose(selected);
        if (!selected) return;
        startClock();
        var step = event.shiftKey ? FINE_STEP : MOVE_STEP;
        var home = homeCentre(selected);
        var c = pieceCentre(selected);
        var margin = cellSize * 0.4;
        selected.dx = clamp(c.x + ARROWS[key][0] * step, margin, CANVAS_W - margin) - home.x;
        selected.dy = clamp(c.y + ARROWS[key][1] * step, margin, CANVAS_H - margin) - home.y;
        zOrder = zOrder.filter(function (q) { return q !== selected; });
        zOrder.push(selected);
        draw();
        return;
    }

    if (key === 'Enter') {
        event.preventDefault();
        if (gameState !== 'playing') {
            nextWindow();
            return;
        }
        if (!selected) {
            setStatus('Press Space to choose a piece first.');
            return;
        }
        if (tryPlace(selected)) {
            if (gameState === 'playing') {
                setStatus('That one clicks in.');
                selected = nextLoose(selected);
            }
        } else {
            setStatus('Not close enough yet — keep carrying it.');
        }
        draw();
        return;
    }

    var lower = key.toLowerCase();
    if (lower === 'h') hint();
    else if (lower === 'r') newPuzzle({ seed: cutSeed });
    else if (lower === 'n') newPuzzle({ seed: cutSeed + 1 });
    else if (key === '1') setGridSize(3);
    else if (key === '2') setGridSize(4);
    else if (key === '3') setGridSize(5);
});

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------
function drawFrame() {
    // stone surround
    var g = ctx.createLinearGradient(BOARD_X - FRAME, BOARD_Y - FRAME, BOARD_X + BOARD_SIZE + FRAME, BOARD_Y + BOARD_SIZE + FRAME);
    g.addColorStop(0, '#6b5636');
    g.addColorStop(0.5, '#473722');
    g.addColorStop(1, '#2d2316');
    ctx.fillStyle = g;
    ctx.fillRect(BOARD_X - FRAME, BOARD_Y - FRAME, BOARD_SIZE + FRAME * 2, BOARD_SIZE + FRAME * 2);
    ctx.strokeStyle = 'rgba(255, 217, 138, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(BOARD_X - FRAME + 1, BOARD_Y - FRAME + 1, BOARD_SIZE + FRAME * 2 - 2, BOARD_SIZE + FRAME * 2 - 2);

    // the empty opening, with a ghost of the finished window
    ctx.fillStyle = '#0a0d16';
    ctx.fillRect(BOARD_X, BOARD_Y, BOARD_SIZE, BOARD_SIZE);
    ctx.save();
    ctx.globalAlpha = 0.12;
    ctx.drawImage(sceneCanvas, BOARD_X, BOARD_Y, BOARD_SIZE, BOARD_SIZE);
    ctx.restore();

    // the cut lines of the empty cells, so the eye can find a place for a piece
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.lineWidth = 1;
    for (var i = 1; i < gridSize; i++) {
        ctx.beginPath();
        ctx.moveTo(BOARD_X + i * cellSize, BOARD_Y);
        ctx.lineTo(BOARD_X + i * cellSize, BOARD_Y + BOARD_SIZE);
        ctx.moveTo(BOARD_X, BOARD_Y + i * cellSize);
        ctx.lineTo(BOARD_X + BOARD_SIZE, BOARD_Y + i * cellSize);
        ctx.stroke();
    }
    ctx.restore();
}

function drawBench() {
    ctx.save();
    BENCH.forEach(function (strip) {
        var g = ctx.createLinearGradient(strip.x, strip.y, strip.x, strip.y + strip.h);
        g.addColorStop(0, 'rgba(255,255,255,0.045)');
        g.addColorStop(1, 'rgba(255,255,255,0.015)');
        ctx.fillStyle = g;
        ctx.fillRect(strip.x - 6, strip.y - 6, strip.w + 12, strip.h + 12);
    });
    ctx.restore();
}

function drawPiece(p, lifted) {
    ctx.save();
    ctx.translate(p.dx, p.dy);
    if (!p.placed) {
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, ' + (lifted ? 0.65 : 0.45) + ')';
        ctx.shadowBlur = lifted ? 18 : 8;
        ctx.shadowOffsetY = lifted ? 7 : 3;
        ctx.fillStyle = '#0c1018';
        ctx.fill(p.path);
        ctx.restore();
    }
    ctx.save();
    ctx.clip(p.path);
    ctx.drawImage(sceneCanvas, BOARD_X, BOARD_Y, BOARD_SIZE, BOARD_SIZE);
    ctx.restore();
    ctx.strokeStyle = p.placed ? 'rgba(10, 13, 22, 0.75)' : 'rgba(250, 246, 234, 0.7)';
    ctx.lineWidth = p.placed ? 1.4 : 1.6;
    ctx.lineJoin = 'round';
    ctx.stroke(p.path);
    if (p === selected && !p.placed) {
        ctx.strokeStyle = '#ffd98a';
        ctx.lineWidth = 3;
        ctx.setLineDash([7, 5]);
        ctx.stroke(p.path);
        ctx.setLineDash([]);
    }
    ctx.restore();
}

function draw() {
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    var sky = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    sky.addColorStop(0, '#1b2238');
    sky.addColorStop(1, '#0d1120');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    drawBench();
    drawFrame();

    zOrder.forEach(function (p) {
        if (p !== held) drawPiece(p, false);
    });
    if (held) drawPiece(held, true);

    if (gameState === 'won') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.18 + 0.12 * Math.sin(glow);
        var halo = ctx.createRadialGradient(
            BOARD_X + BOARD_SIZE / 2, BOARD_Y + BOARD_SIZE / 2, BOARD_SIZE * 0.1,
            BOARD_X + BOARD_SIZE / 2, BOARD_Y + BOARD_SIZE / 2, BOARD_SIZE * 0.85);
        halo.addColorStop(0, '#fff3c4');
        halo.addColorStop(1, 'rgba(255, 243, 196, 0)');
        ctx.fillStyle = halo;
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
        ctx.restore();
    }

    // The frame sits proud of the glass.
    ctx.strokeStyle = 'rgba(255, 217, 138, 0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(BOARD_X - 1, BOARD_Y - 1, BOARD_SIZE + 2, BOARD_SIZE + 2);
}

function tick() {
    if (gameState === 'won') { glow += 0.04; draw(); }
    document.getElementById('clock').textContent = formatTime(elapsed());
    requestAnimationFrame(tick);
}

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------
function nextWindow() {
    setScene(sceneIndex + 1);
}

document.getElementById('btn-hint').addEventListener('click', hint);
document.getElementById('btn-shuffle').addEventListener('click', function () { newPuzzle({ seed: cutSeed }); });
document.getElementById('btn-new').addEventListener('click', function () { newPuzzle({ seed: cutSeed + 1 }); });
document.getElementById('btn-next').addEventListener('click', nextWindow);
document.querySelectorAll('.level-btn').forEach(function (btn) {
    btn.addEventListener('click', function () { setGridSize(Number(btn.dataset.size)); });
});

paintScene(sceneCtx, sceneIndex);
newPuzzle({ seed: 1 });
requestAnimationFrame(tick);
