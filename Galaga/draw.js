// Abram's Watch: drawing only. Everything is in field units (480 × 600); the
// canvas is scaled to the screen.

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

const HORIZON = 470;

// The sky through the day: [top, bottom], for each hour and for the dark after.
const SKIES = [
    ['#7d8fc4', '#f7c59a'], ['#7fa6d8', '#f8dcb4'], ['#77b0e4', '#e9ecd8'], ['#6db0ea', '#dcedf0'],
    ['#66adeb', '#d5ecf5'], ['#62a9ea', '#e6f0e4'], ['#74abdc', '#f0e2bd'], ['#7ba7d6', '#efdcb8'],
    ['#7f9fd0', '#f2d3a4'], ['#8794c6', '#f5c186'], ['#8480b4', '#f3a468'], ['#6c6199', '#e58558'],
    ['#0e1230', '#2c2a55'],
];

function ellipse(x, y, rx, ry, turn = 0) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
    ctx.fill();
}

function shape(points) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fill();
}

function drawLand(night) {
    const [top, bottom] = SKIES[night ? 12 : hour];
    const sky = ctx.createLinearGradient(0, 0, 0, HORIZON);
    sky.addColorStop(0, top);
    sky.addColorStop(1, bottom);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WIDTH, HORIZON);

    if (night) {
        ctx.fillStyle = '#fff';
        for (let i = 0; i < 90; i++) ellipse((i * 137.5) % WIDTH, (i * 71.3) % (HORIZON - 60), 0.6 + (i % 4) * 0.35, 0.6 + (i % 4) * 0.35);
    } else {
        // The sun goes over, from one side to the other.
        const a = Math.PI * (hour + 0.35) / 11.7;
        const x = WIDTH / 2 - Math.cos(a) * 215;
        const y = HORIZON + 5 - Math.sin(a) * 410;
        ctx.fillStyle = 'rgba(255, 244, 200, 0.3)';
        ellipse(x, y, 40, 40);
        ctx.fillStyle = '#fff3c4';
        ellipse(x, y, 24, 24);
    }

    ctx.fillStyle = night ? '#1c1d3f' : '#a99a86';
    ctx.beginPath();
    ctx.moveTo(0, HORIZON + 4);
    for (let x = 0; x <= WIDTH; x += 12) ctx.lineTo(x, HORIZON - 22 - 13 * Math.sin(x / 57) - 8 * Math.sin(x / 23 + 2));
    ctx.lineTo(WIDTH, HORIZON + 4);
    ctx.fill();

    const ground = ctx.createLinearGradient(0, HORIZON, 0, HEIGHT);
    ground.addColorStop(0, night ? '#25233f' : '#cfae74');
    ground.addColorStop(1, night ? '#17162c' : '#a37d48');
    ctx.fillStyle = ground;
    ctx.fillRect(0, HORIZON, WIDTH, HEIGHT - HORIZON);

    // An oak of Mamre and his tent, far off.
    ctx.fillStyle = night ? '#141530' : '#6d5a3c';
    ctx.fillRect(62, HORIZON - 26, 6, 30);
    ctx.fillStyle = night ? '#1a2038' : '#6f8450';
    ellipse(65, HORIZON - 34, 27, 15);
    ellipse(50, HORIZON - 27, 15, 9);
    ellipse(82, HORIZON - 27, 15, 9);
    ctx.fillStyle = night ? '#100f22' : '#5b4636';
    shape([[372, HORIZON + 4], [386, HORIZON - 20], [404, HORIZON - 26], [424, HORIZON - 19], [438, HORIZON + 4]]);

    ctx.fillStyle = night ? 'rgba(0,0,0,0.25)' : 'rgba(110, 80, 40, 0.28)';
    for (let i = 0; i < 34; i++) ellipse((i * 89.7) % WIDTH, HORIZON + 12 + (i * 47.3) % 118, 3 + (i % 3), 1.3);
}

/** The offering: five covered pieces on stones. A spoiled one is a bare stone. */
function drawPieces() {
    pieces.forEach((kept, i) => {
        const x = pieceX(i);
        ctx.fillStyle = '#6f675c';
        ellipse(x, 582, 30, 9);
        ctx.fillStyle = '#968d7f';
        ellipse(x, 578, 30, 8);
        if (!kept) return;
        ctx.fillStyle = '#efe3c8';
        ctx.beginPath();
        ctx.moveTo(x - 22, 578);
        ctx.quadraticCurveTo(x - 18, 560, x, 560);
        ctx.quadraticCurveTo(x + 18, 560, x + 22, 578);
        ctx.quadraticCurveTo(x, 583, x - 22, 578);
        ctx.fill();
        ctx.strokeStyle = '#a5563a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - 10, 580);
        ctx.quadraticCurveTo(x - 9, 566, x - 5, 561);
        ctx.moveTo(x + 10, 580);
        ctx.quadraticCurveTo(x + 9, 566, x + 5, 561);
        ctx.stroke();
    });
}

function drawAbram() {
    if (grace > 0 && state === 'running' && Math.floor(grace / 110) % 2) return; // just struck
    const { x, y, w, facing } = abram;
    const throwing = throwWait > 90;
    ctx.save();
    ctx.translate(x + w / 2, y);
    ctx.scale(facing, 1);
    ctx.fillStyle = 'rgba(60, 40, 20, 0.3)';
    ellipse(0, 43, 15, 3.5);
    ctx.fillStyle = '#7a4b2b'; // feet
    ctx.fillRect(-7, 38, 6, 4);
    ctx.fillRect(2, 38, 6, 4);
    ctx.fillStyle = '#f0e6d0'; // robe
    shape([[-7, 13], [7, 13], [12, 39], [-12, 39]]);
    ctx.fillStyle = '#2f5d8a'; // cloak
    shape([[-7, 13], [-1, 13], [-5, 39], [-13, 39]]);
    ctx.fillStyle = '#a5563a'; // sash
    ctx.fillRect(-8, 23, 17, 3.5);
    ctx.strokeStyle = '#f0e6d0';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath(); // the throwing arm
    ctx.moveTo(6, 16);
    if (throwing) ctx.lineTo(9, 1);
    else ctx.lineTo(12, 25);
    ctx.stroke();
    ctx.fillStyle = '#b57b50';
    if (throwing) ellipse(9, -2, 2.8, 2.8);
    else ellipse(12.5, 28, 2.8, 2.8);
    ellipse(0, 7, 6, 6.5); // face
    ctx.fillStyle = '#d9d3c8';
    shape([[-3, 9], [6, 8], [4, 18], [-1, 16]]); // beard
    ctx.fillStyle = '#fff8e6'; // head cloth
    shape([[-7, 15], [-7, 4], [-3, -1], [4, -1], [7, 4], [1, 4], [-2, 14]]);
    ctx.fillStyle = '#a5563a';
    ctx.fillRect(-7, 2, 14, 2);
    ctx.restore();
}

const FEATHERS = {
    raven: { wing: '#23232e', body: '#14141b', beak: '#55555f' },
    kite: { wing: '#8a4a24', body: '#6b3317', beak: '#f0c040' },
    falcon: { wing: '#43607c', body: '#e9e2d2', beak: '#f0c040' },
    vulture: { wing: '#3b2d25', body: '#5a463a', beak: '#e6d9b8' },
};

/** Each kind has its own shape, so that colour is never the only sign. */
function drawBird(b, dir = 0, flap = 1) {
    const { wing, body, beak } = FEATHERS[b.kind];
    const span = b.w / 2;
    const beat = Math.sin(clock / (b.kind === 'vulture' ? 190 : 95) + (b.homeX || 0)) * flap;
    const tip = -b.h * 0.42 * beat;
    ctx.save();
    ctx.translate(b.x + b.w / 2, b.y + b.h / 2);
    ctx.rotate(dir);
    ctx.fillStyle = wing;
    ctx.strokeStyle = 'rgba(255, 250, 235, 0.75)'; // stands out against dusk
    ctx.lineWidth = 1.6;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const s of [-1, 1]) {
        ctx.moveTo(0, -4);
        if (b.kind === 'falcon') { // narrow and swept back
            ctx.quadraticCurveTo(s * span * 0.5, -9 + tip * 0.4, s * span, tip + 5);
            ctx.quadraticCurveTo(s * span * 0.45, tip * 0.4 + 1, 0, 5);
        } else if (b.kind === 'vulture') { // broad, with fingers at the ends
            ctx.quadraticCurveTo(s * span * 0.5, -12 + tip * 0.6, s * span, tip - 3);
            ctx.lineTo(s * span * 0.86, tip + 1);
            ctx.lineTo(s * span * 0.96, tip + 4);
            ctx.lineTo(s * span * 0.8, tip + 6);
            ctx.quadraticCurveTo(s * span * 0.45, 7 + tip * 0.3, 0, 7);
        } else {
            ctx.quadraticCurveTo(s * span * 0.5, -9 + tip * 0.6, s * span, tip);
            ctx.quadraticCurveTo(s * span * 0.55, 4 + tip * 0.4, 0, 5);
        }
    }
    if (b.kind === 'kite') { ctx.moveTo(-2, -4); ctx.lineTo(-7, -12); ctx.lineTo(0, -8); ctx.lineTo(7, -12); ctx.lineTo(2, -4); } // forked tail
    ctx.stroke();
    ctx.fill();
    ctx.fillStyle = body;
    ellipse(0, 0, b.kind === 'vulture' ? 6 : 4, b.kind === 'vulture' ? 9 : 7.5);
    if (b.kind === 'falcon') {
        ctx.fillStyle = wing;
        for (const y of [-2, 1, 4]) ctx.fillRect(-3, y, 6, 1);
    }
    ctx.fillStyle = b.kind === 'vulture' ? '#d98a7a' : b.kind === 'falcon' ? wing : body;
    const head = b.kind === 'vulture' ? 10 : 7;
    ellipse(0, head, 3.4, 3.4);
    ctx.fillStyle = beak;
    shape([[-2, head + 2], [2, head + 2], [0, head + 7]]);
    ctx.fillStyle = '#fff';
    ellipse(-1.5, head, 0.9, 0.9);
    ellipse(1.5, head, 0.9, 0.9);
    if (b.kind === 'vulture' && b.hits === 1) { // one more will do
        ctx.strokeStyle = '#fff3c4';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, span + 2, -2.4, -0.7);
        ctx.stroke();
    }
    ctx.restore();
}

function drawWind() {
    const wind = windNow();
    if (!HOURS[hour].wind) return;
    ctx.strokeStyle = 'rgba(255, 250, 235, 0.65)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 12; i++) {
        const y = 60 + i * 35;
        // Streaks as long as the wind is strong, on the side it blows to.
        const x = (((i * 173 + clock * 0.02 * (i % 3 + 1) * Math.sign(wind)) % WIDTH) + WIDTH) % WIDTH;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + wind * 420, y);
        ctx.lineTo(x + wind * 420 - Math.sign(wind) * 4, y - 3);
        ctx.stroke();
    }
}

function label(text, x, y, size, color = '#fff') {
    ctx.font = `600 ${size}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(30, 22, 12, 0.85)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
}

/** Genesis 15:17: a smoking furnace, and a burning lamp between the pieces. */
function drawCovenant(now) {
    for (const [x, big] of [[WIDTH * 0.4, true], [WIDTH * 0.6, false]]) {
        const y = 548;
        const glow = ctx.createRadialGradient(x, y, 2, x, y, 90);
        glow.addColorStop(0, 'rgba(255, 190, 90, 0.75)');
        glow.addColorStop(1, 'rgba(255, 150, 50, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(x - 90, y - 90, 180, 142);
        if (big) {
            ctx.fillStyle = 'rgba(190, 185, 200, 0.18)';
            for (let i = 0; i < 6; i++) ellipse(x + 9 * Math.sin(now / 900 + i), y - 34 - i * 24, 10 + i * 5, 11 + i * 3);
            ctx.fillStyle = '#6b3d28';
            shape([[x - 16, y + 22], [x - 11, y - 16], [x + 11, y - 16], [x + 16, y + 22]]);
        }
        const f = 1 + 0.12 * Math.sin(now / 130 + x);
        ctx.fillStyle = '#ff9a3c';
        ellipse(x, y + 6, 7, 13 * f);
        ctx.fillStyle = '#ffe9a8';
        ellipse(x, y + 10, 3.5, 7 * f);
    }
}

function draw(now = 0) {
    const k = canvas.width / WIDTH;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    const night = state === 'won';
    drawLand(night);
    drawPieces();
    if (night) {
        drawCovenant(now);
        return;
    }
    drawWind();
    for (const b of birds) {
        if (b.gone) continue;
        const lean = b.mode === 'swooping' && b.kind === 'falcon' ? -(b.swoop.vx || 0) * 1.6 : 0;
        drawBird(b, lean, b.mode === 'swooping' && b.kind === 'falcon' && b.swoop.vx ? 0.2 : 1);
    }
    ctx.globalAlpha = 0.7;
    for (const f of fleeing) drawBird(f, Math.PI);
    ctx.globalAlpha = 1;

    ctx.lineCap = 'round';
    for (const t of twigs) {
        for (const [color, width] of [['#fff6df', 6], ['#7a2e12', 3]]) {
            ctx.strokeStyle = color;
            ctx.lineWidth = width;
            ctx.beginPath();
            ctx.moveTo(t.x + 3, t.y);
            ctx.lineTo(t.x + 3, t.y + t.h);
            ctx.moveTo(t.x + 3, t.y + 7);
            ctx.lineTo(t.x + 7, t.y + 3);
            ctx.stroke();
        }
    }
    for (const s of shots) {
        ctx.fillStyle = '#fff6df';
        ellipse(s.x + 3, s.y + 3, 4.6, 4.6);
        ctx.fillStyle = '#4d453c';
        ellipse(s.x + 3, s.y + 3, 3.2, 3.2);
    }
    drawAbram();
    for (const n of notes) label(n.text, n.x, n.y, 14, '#ffe9a8');
    if (state === 'running' && clock < 2800) {
        const { name, tip } = HOURS[hour];
        label(`${hour + 1}. ${name}`, WIDTH / 2, 410, 24);
        label(tip, WIDTH / 2, 436, 16, '#ffe9a8');
    }
}
