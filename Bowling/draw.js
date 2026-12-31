// Bowling: the picture. Reads the state of rules.js and ui.js, never changes it.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const VIEW_W = 7.4;       // the lane, its gutters and a little floor, in pin spacings
const MIN_VIEW_H = 8.6;
const HEAD_Y = 4.7;       // the head pin, from the top
const ROW_Y = 1.05;       // between rows; more than the true 0.87 so that no pin hides another
const FOUL_Y = 1.7;       // the foul line, from the bottom
const PIN_H = 1.05;
const BALL_SIZE = 0.42;   // the biggest ball as drawn; its path through the pins is wider
const FALL_MS = 420;

let viewH = MIN_VIEW_H;   // in pin spacings; set by fitLane()
const heldY = () => viewH - FOUL_Y + 0.75;

/** Fits the lane into a space of this many pixels. */
function fitLane(roomW, roomH) {
    const w = Math.max(1, Math.floor(Math.min(roomW, (roomH * VIEW_W) / MIN_VIEW_H)));
    const h = Math.max(1, Math.floor(Math.min(roomH, w * 2.2)));
    viewH = (h / w) * VIEW_W;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
}

function rect(x, y, w, h, fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
}

function drawLane() {
    rect(-VIEW_W / 2, 0, VIEW_W, viewH, '#141a28');
    const gutter = 0.55;
    for (const x of [-LANE_HALF - gutter, LANE_HALF]) {
        const shade = ctx.createLinearGradient(x, 0, x + gutter, 0);
        shade.addColorStop(0, '#0b0f18');
        shade.addColorStop(0.5, '#39435c');
        shade.addColorStop(1, '#0b0f18');
        rect(x, 0, gutter, viewH, shade);
    }
    const wood = ctx.createLinearGradient(0, 0, 0, viewH);
    wood.addColorStop(0, '#b87a34');
    wood.addColorStop(1, '#e8b566');
    rect(-LANE_HALF, 0, LANE_HALF * 2, viewH, wood);
    const boards = 12;
    const board = (LANE_HALF * 2) / boards;
    for (let b = 0; b < boards; b++) {
        rect(-LANE_HALF + b * board, 0, board, viewH, b % 2 ? 'rgba(255,225,160,0.10)' : 'rgba(95,50,10,0.10)');
        rect(-LANE_HALF + b * board, 0, 0.02, viewH, 'rgba(90,45,10,0.35)');
    }
    rect(-LANE_HALF, viewH - FOUL_Y, LANE_HALF * 2, 0.09, '#6d2f12');
}

/** Rows of arrowheads that point down the slope. */
function drawSlope() {
    const slope = slopeNow();
    if (!slope) return;
    const way = Math.sign(slope);
    ctx.strokeStyle = 'rgba(80,35,5,0.6)';
    ctx.lineWidth = 0.09;
    ctx.lineJoin = 'round';
    const from = HEAD_Y + 0.9;
    const to = viewH - FOUL_Y - 0.5;
    const rows = Math.max(1, Math.floor((to - from) / 1.3));
    for (let r = 0; r < rows; r++) {
        const y = from + ((r + 0.5) * (to - from)) / rows;
        for (const x of [-2, 0, 2]) {
            ctx.beginPath();
            ctx.moveTo(x - way * 0.12, y - 0.24);
            ctx.lineTo(x + way * 0.12, y);
            ctx.lineTo(x - way * 0.12, y + 0.24);
            ctx.stroke();
        }
    }
}

/** One pin with its foot at the origin. */
function pinShape() {
    ctx.beginPath();
    ctx.moveTo(-0.11, 0);
    ctx.bezierCurveTo(-0.3, -0.32, -0.2, -0.5, -0.09, -0.68);
    ctx.bezierCurveTo(-0.07, -0.76, -0.13, -0.82, -0.13, -0.91);
    ctx.bezierCurveTo(-0.13, -PIN_H - 0.04, 0.13, -PIN_H - 0.04, 0.13, -0.91);
    ctx.bezierCurveTo(0.13, -0.82, 0.07, -0.76, 0.09, -0.68);
    ctx.bezierCurveTo(0.2, -0.5, 0.3, -0.32, 0.11, 0);
    ctx.closePath();
}

/** `fallen` runs from 0, standing, to 1, gone. */
function drawPin(pin, fallen, push) {
    if (fallen >= 1) return;
    const y = HEAD_Y - pin.row * ROW_Y;
    ctx.save();
    ctx.translate(pin.x + push * fallen * 0.7, y - fallen * 0.8);
    ctx.globalAlpha = 1 - fallen ** 3;
    ctx.fillStyle = 'rgba(50,20,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(0.05, 0, 0.24, 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(push * fallen * 1.7);
    pinShape();
    const body = ctx.createLinearGradient(-0.24, 0, 0.24, 0);
    body.addColorStop(0, '#ffffff');
    body.addColorStop(0.55, '#f6f1e6');
    body.addColorStop(1, '#b9b0a0');
    ctx.fillStyle = body;
    ctx.fill();
    ctx.strokeStyle = 'rgba(70,40,20,0.55)';
    ctx.lineWidth = 0.025;
    ctx.stroke();
    rect(-0.085, -0.72, 0.17, 0.045, '#c8372d');
    rect(-0.1, -0.64, 0.2, 0.045, '#c8372d');
    ctx.restore();
}

function drawBall(x, y, rolled) {
    const r = BALL_SIZE * (LANES[lane - 1].ball / BALL_R);
    ctx.fillStyle = 'rgba(50,20,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(x + 0.07, y + 0.1, r, r * 0.95, 0, 0, Math.PI * 2);
    ctx.fill();
    const shine = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    shine.addColorStop(0, '#9fc4ff');
    shine.addColorStop(0.35, '#2f6fdc');
    shine.addColorStop(1, '#143a85');
    ctx.fillStyle = shine;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    // The finger holes come round as it rolls.
    const turn = rolled * 5;
    if (Math.cos(turn) > 0) {
        ctx.fillStyle = '#0b2350';
        for (const [hx, hy] of [[-0.18, -0.1], [0.14, -0.14], [0, 0.2]]) {
            ctx.beginPath();
            ctx.arc(x + hx * r * 1.6, y + hy * r * 1.6 - Math.sin(turn) * r * 0.7, r * 0.12, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

/** The dashed line shows the way on a level lane, but only its beginning on a slope. */
function drawGuide(x) {
    const far = slopeNow() ? (heldY() + HEAD_Y) / 2 : HEAD_Y;
    ctx.setLineDash([0.2, 0.2]);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 0.07;
    ctx.beginPath();
    ctx.moveTo(x, heldY() - 0.5);
    ctx.lineTo(x, far);
    ctx.stroke();
    ctx.setLineDash([]);
}

/** Where a thrown ball is: `way` is 0 at the bowler and 1 at the head pin. */
function ballAt({ from, slope }, way) {
    const drift = slope * Math.min(way, 1) ** 2;
    const x = from + drift;
    const gutter = LANE_HALF + 0.27;
    return {
        x: Math.abs(x) > LANE_HALF - 0.1 ? Math.sign(x) * gutter : x,
        y: heldY() + (HEAD_Y - heldY()) * way,
    };
}

function draw() {
    const scale = canvas.width / VIEW_W;
    ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, 0);
    drawLane();
    drawSlope();

    const ball = throwing && ballAt(throwing, throwing.t / ROLL_MS);
    if (state === 'aiming') drawGuide(markerX(aim, clock));
    const rows = [3, 2, 1, 0];
    const drawRolling = () => { if (ball.y > -1) drawBall(ball.x, ball.y, viewH - ball.y); };
    let drawn = !ball;
    for (const row of rows) {
        const y = HEAD_Y - row * ROW_Y;
        if (!drawn && ball.y < y) { drawRolling(); drawn = true; }
        for (const pin of PINS.filter((p) => p.row === row)) {
            if (!throwing) {
                if (standing.has(pin.id)) drawPin(pin, 0, 0);
            } else if (throwing.before.has(pin.id)) {
                const since = throwing.knocked.has(pin.id) ? throwing.t - hitAt(pin) : 0;
                drawPin(pin, clamp(since / FALL_MS, 0, 1), Math.sign(pin.x - throwing.to) || 1);
            }
        }
    }
    if (!drawn) drawRolling();
    if (state === 'aiming') drawBall(markerX(aim, clock), heldY(), 0);
}
