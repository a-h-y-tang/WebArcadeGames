// 8-Ball Pool: the picture of the table. In a tall window it stands on end,
// with the break going up the screen.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

// The canvas in CSS pixels, and how large a pixel of the table is in it.
const view = { w: TABLE_W, h: TABLE_H, scale: 1, upright: false };

const COLORS = ['#f8fafc', '#f2c14e', '#2f6fec', '#dc3535', '#8b4ae0', '#f07a1f', '#1aa04f', '#8c2323', '#161616'];
const colorOf = (id) => (id > 8 ? COLORS[id - 8] : COLORS[id]);

/** A point of the table as a point of the canvas, and the other way. */
function toView(x, y) {
    const { scale, upright } = view;
    return upright ? { x: y * scale, y: (TABLE_W - x) * scale } : { x: x * scale, y: y * scale };
}
function toTable(x, y) {
    const { scale, upright } = view;
    return upright ? { x: TABLE_W - y / scale, y: x / scale } : { x: x / scale, y: y / scale };
}

function disc(x, y, radius, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
}

function line(x0, y0, x1, y1) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
}

function draw() {
    const { scale, upright } = view;
    const sharp = canvas.width / view.w;
    const s = scale * sharp;
    if (upright) ctx.setTransform(0, -s, s, 0, 0, s * TABLE_W);
    else ctx.setTransform(s, 0, 0, s, 0, 0);
    drawTable();
    if (game.state === 'aiming' && !paused) drawMarks();
    for (const b of game.world.live) drawBall(b);
    if (game.state === 'aiming' && !paused) drawCue();
}

function drawTable() {
    const { pocket } = game.world;
    ctx.fillStyle = '#4a2e1c';
    ctx.fillRect(0, 0, TABLE_W, TABLE_H);
    ctx.fillStyle = '#5f3d26';
    ctx.fillRect(4, 4, TABLE_W - 8, TABLE_H - 8);
    // The sights along the rails.
    for (let i = 1; i < 8; i++) {
        if (i === 4) continue;
        const x = PLAY.x0 + (PLAY.x1 - PLAY.x0) * i / 8;
        disc(x, 13, 2.2, '#e8d9b8');
        disc(x, TABLE_H - 13, 2.2, '#e8d9b8');
    }
    for (let i = 1; i < 4; i++) {
        const y = PLAY.y0 + (PLAY.y1 - PLAY.y0) * i / 4;
        disc(13, y, 2.2, '#e8d9b8');
        disc(TABLE_W - 13, y, 2.2, '#e8d9b8');
    }

    const { cloth } = roomNow();
    ctx.fillStyle = cloth;
    ctx.fillRect(PLAY.x0 - 14, PLAY.y0 - 14, PLAY.x1 - PLAY.x0 + 28, PLAY.y1 - PLAY.y0 + 28);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)'; // the cushions, in the shade
    ctx.fillRect(PLAY.x0 - 14, PLAY.y0 - 14, PLAY.x1 - PLAY.x0 + 28, PLAY.y1 - PLAY.y0 + 28);
    ctx.fillStyle = cloth;
    ctx.fillRect(PLAY.x0, PLAY.y0, PLAY.x1 - PLAY.x0, PLAY.y1 - PLAY.y0);
    const light = ctx.createRadialGradient(MID, TABLE_H / 2, 40, MID, TABLE_H / 2, 420);
    light.addColorStop(0, 'rgba(255, 255, 255, 0.1)');
    light.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
    ctx.fillStyle = light;
    ctx.fillRect(PLAY.x0, PLAY.y0, PLAY.x1 - PLAY.x0, PLAY.y1 - PLAY.y0);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    line(HEAD.x, PLAY.y0, HEAD.x, PLAY.y1);
    disc(APEX.x, APEX.y, 3, 'rgba(255, 255, 255, 0.2)');
    for (const p of POCKETS) disc(p.x, p.y, pocket, '#07090c');
}

/** A faint ring round each ball that may be hit, as solids and stripes are hard to tell apart on a phone. */
function drawMarks() {
    const due = mustHit(game.match, game.world, game.match.turn);
    if (!due) return;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 1.5;
    for (const b of game.world.live) {
        if (b.kind !== due) continue;
        ctx.beginPath();
        ctx.arc(b.x, b.y, R + 3, 0, Math.PI * 2);
        ctx.stroke();
    }
}

function drawBall(b) {
    ctx.save();
    ctx.translate(b.x, b.y);
    if (view.upright) ctx.rotate(Math.PI / 2); // numbers stay the right way up
    disc(1.5, 2.5, R, 'rgba(0, 0, 0, 0.35)');
    disc(0, 0, R, b.kind === 'stripe' ? COLORS[0] : colorOf(b.id));
    if (b.kind === 'stripe') {
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, R, 0, Math.PI * 2);
        ctx.clip();
        ctx.fillStyle = colorOf(b.id);
        ctx.fillRect(-R, -R * 0.55, R * 2, R * 1.1);
        ctx.restore();
    }
    if (b.kind !== 'cue') {
        disc(0, 0, R * 0.55, '#f8fafc');
        ctx.fillStyle = '#111827';
        ctx.font = 'bold 8px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.id, 0, 0.5);
    }
    const shine = ctx.createRadialGradient(-R * 0.35, -R * 0.4, 1, 0, 0, R);
    shine.addColorStop(0, 'rgba(255, 255, 255, 0.45)');
    shine.addColorStop(1, 'rgba(255, 255, 255, 0)');
    disc(0, 0, R, shine);
    ctx.restore();
}

/** The cue, and where the shot is headed. */
function drawCue() {
    const cue = game.world.balls[0];
    const dx = Math.cos(game.aim);
    const dy = Math.sin(game.aim);

    if (isYours(game.match.turn)) { // the computer keeps its plans to itself
        const guide = guideFor(game.world, game.aim);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 6]);
        line(cue.x, cue.y, guide.x, guide.y);
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(guide.x, guide.y, R, 0, Math.PI * 2);
        ctx.stroke();
        if (guide.line) {
            const met = game.world.balls[guide.ball];
            ctx.strokeStyle = '#ffe28a';
            line(met.x + guide.line.x * R, met.y + guide.line.y * R, met.x + guide.line.x * 42, met.y + guide.line.y * 42);
        }
    }

    const back = 16 + game.power * 50; // the cue draws back with the power
    const stick = ctx.createLinearGradient(cue.x - dx * back, cue.y - dy * back, cue.x - dx * (back + 180), cue.y - dy * (back + 180));
    stick.addColorStop(0, '#9fd6ff');
    stick.addColorStop(0.03, '#f5deb3');
    stick.addColorStop(0.6, '#c9975b');
    stick.addColorStop(1, '#4a2815');
    ctx.strokeStyle = stick;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    line(cue.x - dx * back, cue.y - dy * back, cue.x - dx * (back + 180), cue.y - dy * (back + 180));
    ctx.lineCap = 'butt';
}
