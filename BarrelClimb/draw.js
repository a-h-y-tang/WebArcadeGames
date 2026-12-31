// Barrel Climb: draws the state. Nothing here changes the game.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const WARN = 0.5;              // seconds before a barrel that the store's lamp flares
const FLOOR_H = 12;

/** The parts that never move, drawn once for each tower and board size. */
const still = document.createElement('canvas');
let stillKey = '';

/** Lightens (or, below 0, darkens) a #rrggbb colour by up to 1. */
function shade(hex, by) {
    const n = parseInt(hex.slice(1), 16);
    const to = by < 0 ? 0 : 255;
    const part = (shift) => Math.round(((n >> shift) & 255) + (to - ((n >> shift) & 255)) * Math.abs(by));
    return `rgb(${part(16)}, ${part(8)}, ${part(0)})`;
}

function vertical(g, y1, y2, ...colours) {
    const grad = g.createLinearGradient(0, y1, 0, y2);
    colours.forEach((c, i) => grad.addColorStop(i / (colours.length - 1), c));
    return grad;
}

function drawWall(g, tower) {
    const { stone, sky } = tower;
    g.fillStyle = vertical(g, 0, CANVAS_H, shade(stone, 0.08), shade(stone, -0.25));
    g.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // courses of stone
    for (let row = 0; row * 18 < CANVAS_H; row++) {
        const y = row * 18;
        for (let i = -1; i < 13; i++) {
            const x = i * 50 + (row % 2) * 25;
            const tint = ((row * 7 + i * 13) % 5 + 5) % 5;
            g.fillStyle = `rgba(${tint > 2 ? '255, 240, 215' : '0, 0, 0'}, ${0.015 + tint * 0.008})`;
            g.fillRect(x + 1, y + 1, 48, 16);
        }
        g.fillStyle = 'rgba(0, 0, 0, 0.13)';
        g.fillRect(0, y, CANVAS_W, 1);
        for (let x = (row % 2) * 25; x < CANVAS_W; x += 50) g.fillRect(x, y, 1, 18);
    }

    // arched windows, one row to a storey, where nothing stands in front
    for (let f = 0; f <= TOP_FLOOR; f++) {
        const base = FLOOR_Y[f] - 30;
        for (const x of f % 2 ? [150, 300, 450] : [75, 225, 375, 525]) {
            if (ladders.some((l) => l.floor === f && Math.abs(l.x - x) < 32)) continue;
            if (f === TOP_FLOOR && [HATCH.x, GOAL.x].some((at) => Math.abs(at - x) < 50)) continue;
            const arch = (grow) => {
                g.beginPath();
                g.moveTo(x - 9 - grow, base + grow);
                g.lineTo(x - 9 - grow, base - 18);
                g.arc(x, base - 18, 9 + grow, Math.PI, 0);
                g.lineTo(x + 9 + grow, base + grow);
                g.closePath();
            };
            g.fillStyle = shade(stone, -0.35);
            arch(3);
            g.fill();
            g.fillStyle = vertical(g, base - 27, base, ...sky);
            arch(0);
            g.fill();
        }
    }
}

function drawFloors(g) {
    platforms.forEach((p, f) => {
        for (const { from, to } of p.spans) {
            g.fillStyle = 'rgba(0, 0, 0, 0.28)';
            g.fillRect(from, p.y + FLOOR_H, to - from, 5);
            g.fillStyle = f ? '#a8733f' : '#8d7a63';
            g.fillRect(from, p.y, to - from, f ? FLOOR_H : CANVAS_H - p.y);
            g.fillStyle = f ? '#dcae72' : '#c9b594';
            g.fillRect(from, p.y, to - from, 3);
            g.fillStyle = f ? '#6f4824' : '#6d5d4a';
            g.fillRect(from, p.y + FLOOR_H - 2, to - from, 2);
            for (let x = from + 45; x < to - 8; x += 45) g.fillRect(x, p.y + 3, 1.5, FLOOR_H - 3);
            // the ends of the beams, so that every edge is plain to see
            if (!f) continue;
            g.fillStyle = '#7d5229';
            if (from > 0) g.fillRect(from, p.y, 5, FLOOR_H);
            if (to < CANVAS_W) g.fillRect(to - 5, p.y, 5, FLOOR_H);
        }
    });
}

function drawLadders(g) {
    for (const l of ladders) {
        const top = platforms[l.floor + 1].y;
        const bottom = platforms[l.floor].y;
        const line = (colour, by) => {
            g.strokeStyle = colour;
            g.lineCap = 'round';
            g.beginPath();
            for (const side of [-11, 11]) {
                g.moveTo(l.x + side, top - 2 + by);
                g.lineTo(l.x + side, bottom + by);
            }
            for (let y = top + 9; y < bottom - 3; y += 12) {
                g.moveTo(l.x - 11, y + by);
                g.lineTo(l.x + 11, y + by);
            }
            g.stroke();
        };
        g.lineWidth = 5;
        line('rgba(0, 0, 0, 0.4)', 1);
        g.lineWidth = 3;
        line('#f3dba6', 0);
    }
}

/** The store the barrels roll out of: a doorway with barrels stacked inside. */
function drawStore(g) {
    const y = platforms[TOP_FLOOR].y;
    g.save();
    g.translate(HATCH.x, y);
    g.fillStyle = '#2a1b10';
    g.beginPath();
    g.moveTo(-26, 0);
    g.lineTo(-26, -34);
    g.arc(0, -34, 26, Math.PI, 0);
    g.lineTo(26, 0);
    g.fill();
    for (const [bx, by] of [[-13, -11], [11, -11], [-1, -31]]) barrelEnd(g, bx, by, 0.4, 0.55);
    g.lineWidth = 5;
    g.strokeStyle = '#7d5229';
    g.beginPath();
    g.moveTo(-26, 0);
    g.lineTo(-26, -34);
    g.arc(0, -34, 26, Math.PI, 0);
    g.lineTo(26, 0);
    g.stroke();
    g.restore();
}

function drawStill() {
    const key = [level, canvas.width].join();
    if (key === stillKey) return;
    stillKey = key;
    still.width = canvas.width;
    still.height = canvas.height;
    const g = still.getContext('2d');
    g.scale(canvas.width / CANVAS_W, canvas.height / CANVAS_H);
    drawWall(g, TOWERS[level - 1]);
    drawLadders(g);
    drawFloors(g);
    drawStore(g);
}

function barrelEnd(g, x, y, spin, alpha = 1) {
    g.save();
    g.globalAlpha = alpha;
    g.translate(x, y);
    g.rotate(spin);
    g.beginPath();
    g.arc(0, 0, BARREL_R, 0, Math.PI * 2);
    g.fillStyle = '#d98a3c';
    g.fill();
    g.fillStyle = '#8a4f1d';
    for (const at of [-5, 0, 5]) g.fillRect(-BARREL_R + 2, at - 0.7, 2 * BARREL_R - 4, 1.4);
    g.beginPath();
    g.arc(0, 0, BARREL_R - 1.5, 0, Math.PI * 2);
    g.lineWidth = 3;
    g.strokeStyle = '#4a2a10';
    g.stroke();
    g.restore();
}

/** On a ladder a barrel is seen from the side. */
function barrelSide(b) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.fillStyle = '#d98a3c';
    ctx.strokeStyle = '#4a2a10';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-11, -8);
    ctx.quadraticCurveTo(0, -13, 11, -8);
    ctx.lineTo(11, 8);
    ctx.quadraticCurveTo(0, 13, -11, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#4a2a10';
    ctx.fillRect(-7, -10, 2.5, 20);
    ctx.fillRect(4.5, -10, 2.5, 20);
    ctx.restore();
}

/** The lamp over the store flares just before a barrel comes. */
function drawStoreLamp() {
    const y = platforms[TOP_FLOOR].y - 68;
    const flare = state === 'running' && spawnTimer < WARN;
    ctx.fillStyle = flare ? 'rgba(255, 190, 80, 0.5)' : 'rgba(255, 190, 80, 0.14)';
    ctx.beginPath();
    ctx.arc(HATCH.x, y, flare ? 17 : 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = flare ? '#fff3b8' : '#f0a83c';
    ctx.beginPath();
    ctx.ellipse(HATCH.x, y, flare ? 4.5 : 2.5, flare ? 8 : 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
}

/** The trumpet: a ram's horn hung from a post. */
function drawTrumpet() {
    const y = platforms[TOP_FLOOR].y;
    ctx.save();
    ctx.translate(GOAL.x, y);
    ctx.fillStyle = 'rgba(255, 224, 140, 0.28)';
    ctx.beginPath();
    ctx.arc(0, -26, 27, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6f4824';
    ctx.fillRect(-20, -48, 4, 48);
    ctx.fillRect(-20, -48, 24, 4);
    ctx.strokeStyle = '#d9c39a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -46);
    ctx.lineTo(-7, -29);
    ctx.moveTo(0, -46);
    ctx.lineTo(9, -25);
    ctx.stroke();
    // the horn, thin at the mouthpiece and wide at the bell
    ctx.beginPath();
    ctx.moveTo(-14, -31);
    ctx.quadraticCurveTo(-3, -17, 11, -21);
    ctx.quadraticCurveTo(15, -25, 15, -34);
    ctx.lineTo(24, -32);
    ctx.quadraticCurveTo(24, -13, 9, -11);
    ctx.quadraticCurveTo(-8, -9, -16, -29);
    ctx.closePath();
    ctx.fillStyle = '#ffe3a1';
    ctx.fill();
    ctx.strokeStyle = '#7a4d17';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
}

function drawPlayer() {
    const { x, y, face, climbing } = player;
    const moving = climbing ? player.climbDir !== 0 : player.dir !== 0;
    const swing = moving ? Math.sin(player.walk) : 0;
    const airborne = !player.onGround && !climbing;
    ctx.save();
    ctx.translate(x, y);

    // legs and sandals
    const legs = airborne ? [[-6, -3], [5, -1]] : [[-4 + swing * 4, 0], [4 - swing * 4, 0]];
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#c98d5c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    legs.forEach(([lx, ly], i) => {
        const lift = climbing ? (i ? swing : -swing) * 3 : 0;
        ctx.moveTo(i ? 3 : -3, -9);
        ctx.lineTo(climbing ? (i ? 4 : -4) : lx, ly - 2 + Math.min(0, lift));
    });
    ctx.stroke();

    // robe and belt
    ctx.fillStyle = '#2f7f93';
    ctx.beginPath();
    ctx.moveTo(-5, -20);
    ctx.lineTo(5, -20);
    ctx.lineTo(8.5, -6);
    ctx.lineTo(-8.5, -6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#123740';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#f0c65a';
    ctx.fillRect(-6.5, -14, 13, 2.5);

    // arms: reaching on a ladder, out in a jump
    ctx.strokeStyle = '#e8f1ee';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    for (const side of [-1, 1]) {
        ctx.moveTo(side * 5, -18);
        if (climbing) ctx.lineTo(side * 9, -25 + side * swing * 4);
        else if (airborne) ctx.lineTo(side * 10, -22);
        else ctx.lineTo(side * 7 + swing * side * 2, -11);
    }
    ctx.stroke();

    // head, beard and headcloth
    ctx.fillStyle = '#d9a171';
    ctx.beginPath();
    ctx.arc(0, -24, 5, 0, Math.PI * 2);
    ctx.fill();
    if (!climbing) {
        ctx.fillStyle = '#4a2f1b';
        ctx.beginPath();
        ctx.arc(face * 1.5, -22, 3.5, 0, Math.PI);
        ctx.fill();
        ctx.fillRect(face * 2.5 - 0.7, -25.5, 1.5, 1.8);
    }
    ctx.fillStyle = '#fbf6e9';
    ctx.beginPath();
    ctx.arc(0, -25.5, 5.8, Math.PI, 0);
    ctx.lineTo(-face * 3, -25.5);
    ctx.lineTo(-face * 5, -17);
    ctx.lineTo(-face * 8, -17);
    ctx.lineTo(-face * 5.8, -25.5);
    ctx.closePath();
    ctx.fill();
    if (climbing) ctx.fillRect(-5.8, -26, 11.6, 6); // from behind
    ctx.fillStyle = '#b5432f';
    ctx.fillRect(-5.8, -27.5, 11.6, 2);
    ctx.restore();
}

function drawPopups() {
    ctx.textAlign = 'center';
    ctx.font = 'bold 15px "Segoe UI", system-ui, sans-serif';
    ctx.lineWidth = 3;
    for (const p of popups) {
        ctx.globalAlpha = Math.min(1, p.life / 0.6);
        ctx.strokeStyle = '#2a1a06';
        ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = '#ffdf86';
        ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
}

function draw() {
    drawStill();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(still, 0, 0);
    ctx.setTransform(canvas.width / CANVAS_W, 0, 0, canvas.height / CANVAS_H, 0, 0);

    drawStoreLamp();
    drawTrumpet();
    for (const b of barrels) {
        if (b.onLadder) barrelSide(b);
        else barrelEnd(ctx, b.x, b.y, b.spin);
    }
    drawPlayer();
    drawPopups();

    if (hitFlash > 0) {
        ctx.fillStyle = `rgba(190, 60, 40, ${hitFlash * 0.45})`;
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    }
}
