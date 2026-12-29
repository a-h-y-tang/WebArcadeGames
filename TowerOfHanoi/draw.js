// Stone upon Stone: the picture. The canvas is drawn at the size it has on the
// screen, so stones and lettering stay sharp on any display.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const view = { w: 600, h: 360 }; // CSS pixels, set by fitBoard()

const CARRY_MS = 190;
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
const STONE_COLOURS = ['#f3d9a4', '#e9b384', '#d98f76', '#c98b9b', '#a993bd', '#8ea3c4', '#83b0ab', '#9aae7f'];

let motion = null; // the stone on its way: { stone, from: {x, y}, to: {x, y}, began }
let drag = null; // where the pointer holds the lifted stone: { x, y }
let cursor = null; // the place chosen with the arrow keys
let frame = 0;

function fitBoard() {
    const box = canvas.parentElement.getBoundingClientRect();
    const ratio = Math.min(3, window.devicePixelRatio || 1);
    view.w = Math.max(1, box.width);
    view.h = Math.max(1, box.height);
    canvas.width = Math.round(view.w * ratio);
    canvas.height = Math.round(view.h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw();
}

// --- Measures -------------------------------------------------------------

const columnWidth = () => view.w / course.places;
const placeX = (i) => columnWidth() * (i + 0.5);
const groundY = () => view.h - Math.min(44, view.h * 0.16);
// Room for every stone in one stack, with a lifted one above it.
const stoneHeight = () => Math.min(48, (groundY() - 8) / (course.stones + 1.7));

function stoneWidth(size) {
    const widest = Math.min(270, columnWidth() * 0.92);
    const least = widest * 0.34;
    return least + ((widest - least) * (size - 1)) / Math.max(1, course.stones - 1);
}

/** The middle of the stone at `level` (from 0) of a place. */
const restAt = (place, level) => ({ x: placeX(place), y: groundY() - stoneHeight() * (level + 0.5) });
const liftedAt = (place) => ({ x: placeX(place), y: groundY() - stoneHeight() * (course.stones + 0.9) });

// --- Motion ---------------------------------------------------------------

function requestDraw() {
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; draw(); });
}

/** Called before the stacks change. A dragged stone starts from the pointer. */
function animateMove(from, to, start) {
    if (calm.matches) return;
    motion = {
        stone: topOf(pegs[from]),
        from: start || (selected === from ? liftedAt(from) : restAt(from, pegs[from].length - 1)),
        to: restAt(to, pegs[to].length),
        began: performance.now(),
    };
}

function stopMotion() { motion = null; }

/** Where the moving stone is now, over the top of the stacks and down. */
function motionPoint() {
    const t = Math.min(1, (performance.now() - motion.began) / CARRY_MS);
    const ease = t * t * (3 - 2 * t);
    const { from, to } = motion;
    const lift = Math.max(0, Math.min(from.y, to.y) - liftedAt(0).y) * 4 * ease * (1 - ease);
    const point = { x: from.x + (to.x - from.x) * ease, y: from.y + (to.y - from.y) * ease - lift };
    if (t >= 1) motion = null;
    return point;
}

// --- Scene ----------------------------------------------------------------

function drawSky() {
    const ground = groundY();
    const sky = ctx.createLinearGradient(0, 0, 0, ground);
    sky.addColorStop(0, '#27406b');
    sky.addColorStop(0.6, '#8a7f9c');
    sky.addColorStop(1, '#edb98a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, view.w, view.h);

    // The hills about Jerusalem.
    for (const [height, colour, shift] of [[0.42, '#6d6484', 0.3], [0.26, '#574f6b', 1.7]]) {
        ctx.fillStyle = colour;
        ctx.beginPath();
        ctx.moveTo(0, ground);
        for (let x = 0; x <= view.w + 8; x += 8) {
            const wave = 0.75 + 0.18 * Math.sin((x / view.w) * 7 + shift) + 0.07 * Math.sin((x / view.w) * 17 + shift);
            ctx.lineTo(x, ground - view.h * height * wave);
        }
        ctx.lineTo(view.w, ground);
        ctx.fill();
    }

    ctx.fillStyle = '#4a3a2c';
    ctx.fillRect(0, ground, view.w, view.h - ground);
    ctx.fillStyle = '#c9a877';
    ctx.fillRect(0, ground, view.w, 3);
}

/** Two unfinished pillars stand where the stones are to go. */
function drawTemple() {
    const x = placeX(course.places - 1);
    const half = columnWidth() * 0.47;
    const width = Math.max(5, columnWidth() * 0.06);
    const top = liftedAt(0).y + stoneHeight() * 0.6;
    ctx.fillStyle = 'rgba(255, 236, 200, 0.16)';
    ctx.fillRect(x - half, top, half * 2, groundY() - top);
    ctx.fillStyle = 'rgba(247, 226, 184, 0.75)';
    for (const px of [x - half, x + half - width]) {
        ctx.fillRect(px, top, width, groundY() - top);
        ctx.fillRect(px - 2, top - 5, width + 4, 6);
    }
}

function drawPlace(i) {
    const col = columnWidth();
    const x = placeX(i);
    const ground = groundY();
    const target = selected !== null && canMove(selected, i);
    const isHint = hinted && hinted.includes(i);
    if (target || isHint) {
        ctx.fillStyle = target ? 'rgba(150, 232, 160, 0.2)' : 'rgba(255, 214, 92, 0.22)';
        ctx.strokeStyle = target ? '#a5efb0' : '#ffd65c';
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 6]);
        const box = [x - col / 2 + 4, 4, col - 8, ground - 6];
        ctx.fillRect(...box);
        ctx.strokeRect(...box);
        ctx.setLineDash([]);
    }
    const chosen = i === selected || i === cursor;
    ctx.fillStyle = chosen ? '#ffe9a8' : '#f2e3c6';
    ctx.font = `600 ${Math.max(12, Math.min(17, col * 0.14))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const y = (ground + 3 + view.h) / 2;
    ctx.fillText(placeName(i), x, y);
    if (i === cursor) {
        const w = ctx.measureText(placeName(i)).width;
        ctx.fillRect(x - w / 2, y + 10, w, 2);
    }
}

/** On the courses with fewer roads, arrows between the names show them. */
function drawRoads() {
    if (course.road === 'open') return;
    const y = (groundY() + 3 + view.h) / 2;
    ctx.fillStyle = '#ffd65c';
    ctx.font = `600 ${Math.max(12, Math.min(20, columnWidth() * 0.15))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    for (let i = 1; i < course.places; i++) ctx.fillText(course.road === 'next' ? '↔' : '→', columnWidth() * i, y);
    if (course.road !== 'round') return;
    ctx.fillText('↪', view.w - 14, y);
    ctx.fillText('↪', 14, y);
}

function drawStone(size, { x, y }, lifted) {
    const w = stoneWidth(size);
    const h = stoneHeight() - 2;
    const left = x - w / 2;
    const top = y - h / 2;
    ctx.save();
    if (lifted) {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
        ctx.shadowBlur = 14;
        ctx.shadowOffsetY = 5;
    }
    ctx.fillStyle = STONE_COLOURS[size - 1];
    ctx.beginPath();
    ctx.rect(left, top, w, h);
    ctx.fill();
    ctx.restore();

    // A dressed margin, lit from above.
    const edge = Math.max(2, Math.min(4, h * 0.12));
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(left, top, w, edge);
    ctx.fillStyle = 'rgba(60, 35, 20, 0.3)';
    ctx.fillRect(left, top + h - edge, w, edge);
    ctx.fillRect(left + w - edge, top, edge, h);
    if (lifted) {
        ctx.strokeStyle = '#fff6dc';
        ctx.lineWidth = 2;
        ctx.strokeRect(left, top, w, h);
    }
    if (h < 9) return;
    ctx.fillStyle = 'rgba(50, 28, 16, 0.85)';
    ctx.font = `700 ${Math.min(18, h * 0.62)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(size, x, y + 1);
}

function draw() {
    ctx.clearRect(0, 0, view.w, view.h);
    drawSky();
    drawTemple();
    for (let i = 0; i < course.places; i++) drawPlace(i);
    drawRoads();

    pegs.forEach((stack, i) => stack.forEach((size, level) => {
        const isTop = level === stack.length - 1;
        if (isTop && (i === selected || (motion && motion.stone === size))) return;
        drawStone(size, restAt(i, level));
    }));
    if (selected !== null) drawStone(topOf(pegs[selected]), drag || liftedAt(selected), true);
    if (motion) {
        const { stone } = motion;
        drawStone(stone, motionPoint(), true);
        requestDraw();
    }
}
