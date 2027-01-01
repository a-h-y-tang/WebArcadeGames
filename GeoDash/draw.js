// Leaped over a Wall: the picture. Everything is in world coordinates, 1280 by 720; layoutStage
// in ui.js decides how many dots that is on the screen.

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

const rain = Array.from({ length: 40 }, () => ({
    x: Math.random() * WORLD_W, y: Math.random() * WORLD_H, speed: Math.random() * 120 + 60, size: Math.random() * 12 + 6,
}));

const modeColor = (mode) => MODES[mode].color || wearing('skins').color;

// --- Sparks ----------------------------------------------------------------

/** Sparks live in the world, so they stay behind as the runner goes on. */
function spark(x, y, vx, vy, life, size, color, more) {
    if (game.settings.sparks) state.sparks.push({ x, y, vx, vy, life, size, color, ...more });
}

function sprinkle(x, y, color, count) {
    for (let i = 0; i < count; i++) spark(x, y, (Math.random() - 0.5) * 300, (Math.random() - 0.5) * 300, 0.6, 4, color);
}

/** The runner comes apart, in the way bought in the shop. */
function scatter(x, y) {
    const style = game.worn.deaths;
    const color = style === 'shatter' ? '#ffffff' : modeColor(state.run.mode);
    for (let i = 0; i < 50; i++) {
        const vx = Math.random() - 0.5, vy = Math.random() - 0.5;
        if (style === 'implode') spark(x + vx * 220, y + vy * 220, -vx * 260, -vy * 260, 0.8, 5, color);
        else if (style === 'pixel') spark(x, y, vx * 200 - 160, vy * 200, 1, 8, color);
        else spark(x, y, vx * 500, vy * 500, 1, Math.random() * 6 + 3, color);
    }
}

const STEADY_TRAILS = {
    classic: () => ({ vx: -250, vy: 0, life: 0.35, size: 5 }),
    fire: () => ({ vx: -200, vy: -50, life: 0.5, size: 8, color: '#ff6a2a' }),
    matrix: () => ({ vx: -300, vy: (Math.random() - 0.5) * 50, life: 0.5, size: 6, color: '#fff3b0', star: true }),
};

function leaveTrail() {
    const { run } = state;
    const x = run.scroll + PLAYER_X, y = run.y + 20;
    if (run.mode === 'lightning' || game.worn.trails === 'line') {
        state.trail.push({ x: x + 20, y });
        if (state.trail.length > 100) state.trail.shift();
    } else {
        state.trail.length = 0;
    }
    if (Math.random() > 0.3) return;
    if (game.worn.skins === 'tangdev') {
        spark(x, y + (Math.random() - 0.5) * 24, -340, (Math.random() - 0.5) * 60, 0.55, Math.random() * 4 + 4, `hsl(${(state.clock * 200) % 360}, 100%, 65%)`, { star: true });
    } else if (run.mode !== 'lightning' && STEADY_TRAILS[game.worn.trails]) {
        const t = STEADY_TRAILS[game.worn.trails]();
        spark(x, y + (Math.random() - 0.5) * 12, t.vx, t.vy, t.life, t.size, t.color || modeColor(run.mode), { star: t.star });
    }
}

const CAMERA_SCALE = { wind: 0.9, cloud: 0.9 };

/** Moves what is only for show: the camera, the spin, sparks, rain and fireworks. */
function moveEffects(dt) {
    const { run, camera, status } = state;
    state.shake = Math.max(0, state.shake - 50 * dt);
    for (const s of state.sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt; }
    state.sparks = state.sparks.filter((s) => s.life > 0);

    if (status === 'running') {
        const scale = run.pace > 1 ? 0.85 : run.pace < 1 ? 1.15 : CAMERA_SCALE[run.mode] || 1;
        camera.scale += (scale - camera.scale) * 4 * dt;
        camera.y += ((run.y + 20 - MIDDLE_Y) * 0.4 - camera.y) * 6 * dt;
        const down = run.up ? 1 : -1;
        if (run.mode === 'run') state.spin = run.grounded ? Math.round(state.spin / 90) * 90 : state.spin + 950 * down * dt;
        else if (run.mode === 'hail') state.spin += 720 * down * dt;
        else if (run.mode === 'lightning') state.spin = (state.holding ? -45 : 45) * down;
        else state.spin = run.vy * 0.05;
        leaveTrail();
        for (const d of rain) {
            d.y += d.speed * dt;
            if (d.y > WORLD_H + 20) { d.y = -20; d.x = Math.random() * WORLD_W; }
        }
    } else if (status === 'arriving') {
        state.spin += 720 * dt;
    } else if (status === 'won') {
        if (!calm.matches && Math.random() < 8 * dt) {
            const x = WORLD_W * (0.2 + Math.random() * 0.6), y = WORLD_H * (0.2 + Math.random() * 0.4);
            state.bursts.push({
                color: `hsl(${Math.random() * 360}, 100%, 65%)`, life: 1.2,
                bits: Array.from({ length: 40 }, () => {
                    const angle = Math.random() * Math.PI * 2, speed = Math.random() * 200 + 50;
                    return { x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed };
                }),
            });
            tone(400 + Math.random() * 400, 'triangle', 0.15, { loud: 0.5 });
        }
        for (const burst of state.bursts) {
            burst.life -= dt;
            for (const b of burst.bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 200 * dt; }
        }
        state.bursts = state.bursts.filter((b) => b.life > 0);
    }
}

// --- The course ------------------------------------------------------------

function drawHills(scroll, height, alpha, f1, f2, drop) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = state.level.color;
    ctx.beginPath();
    ctx.moveTo(-200, GROUND_Y);
    for (let x = -200; x <= WORLD_W + 200; x += 20) {
        ctx.lineTo(x, Math.min(GROUND_Y, GROUND_Y - height + Math.sin((x + scroll) * f1) * 60 + Math.sin((x + scroll) * f2) * 30 + drop));
    }
    ctx.lineTo(WORLD_W + 200, GROUND_Y);
    ctx.fill();
    ctx.globalAlpha = 1;
}

/** A gate: pulsing rings of light, with a sign in the middle if it is a small one. */
function drawGate(x, y, color, height, sign) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = color;
    ctx.shadowBlur = 20;
    ctx.shadowColor = color;
    for (let ring = 0; ring < 3; ring++) {
        ctx.lineWidth = 5 - ring;
        ctx.beginPath();
        ctx.ellipse(0, 0, (26 + Math.sin(state.clock * 4 + ring * 1.5) * 8) * (sign ? 0.6 : 1), height, 0, 0, Math.PI * 2);
        ctx.stroke();
    }
    ctx.globalAlpha = 0.1;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.globalAlpha = 1;
    if (sign) {
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 22px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowBlur = 4;
        ctx.fillText(sign, 0, 0);
    }
    ctx.restore();
}

function drawCoin(x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(Math.cos(state.clock * 5), 1);
    ctx.fillStyle = '#966a00';
    ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffcc00';
    ctx.beginPath(); ctx.arc(0, 0, 20, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff3b0';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
}

function drawSolid(s, x) {
    const { color } = state.level;
    if (s.type === 'block') {
        const block = blockAt(s, state.run.time);
        ctx.fillStyle = '#0d0d14';
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.fillRect(x, block.y, s.w, block.h);
        ctx.strokeRect(x, block.y, s.w, block.h);
    } else if (s.type === 'thorn') {
        const tip = s.up ? -36 : 36;
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, s.y);
        ctx.quadraticCurveTo(x + 17, s.y + tip * 0.3, x + 20, s.y + tip);
        ctx.quadraticCurveTo(x + 23, s.y + tip * 0.3, x + 40, s.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    } else {
        ctx.save();
        ctx.translate(x, s.y);
        ctx.rotate(state.clock * 5.5);
        ctx.strokeStyle = color;
        ctx.lineWidth = 4;
        ctx.fillStyle = '#0d0d14';
        ctx.beginPath(); ctx.arc(0, 0, s.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, s.r * 0.25, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
            const c = Math.cos(i * Math.PI / 4), n = Math.sin(i * Math.PI / 4);
            ctx.moveTo(c * s.r * 0.25, n * s.r * 0.25);
            ctx.lineTo(c * (s.r + 6), n * (s.r + 6));
        }
        ctx.stroke();
        ctx.restore();
    }
}

/** The walls of a lightning tunnel, above and below the zigzag. */
function drawTunnel(tunnel, scroll) {
    const { nodes } = state.course;
    const from = Math.max(tunnel.x, scroll - 200), to = Math.min(tunnel.end, scroll + WORLD_W + 200);
    if (to <= from) return;
    const line = [{ x: from, y: tunnelMiddle(nodes, from) }, ...nodes.filter((n) => n.x > from && n.x < to), { x: to, y: tunnelMiddle(nodes, to) }];
    ctx.fillStyle = '#0d0d14';
    ctx.strokeStyle = state.level.color;
    ctx.lineWidth = 6;
    for (const [side, edge] of [[-1, CEILING_Y - 10], [1, GROUND_Y + 10]]) {
        ctx.beginPath();
        ctx.moveTo(from - scroll, edge);
        for (const n of line) ctx.lineTo(n.x - scroll, n.y + side * tunnel.space);
        ctx.lineTo(to - scroll, edge);
        ctx.fill();
        ctx.stroke();
    }
}

const PACE_SIGN = { true: ['#ffaa00', '»'], false: ['#00aaff', '«'] };

function drawCourse(scroll) {
    const { course, run, level } = state;
    const shown = (x, reach = 200) => x > scroll - reach && x < scroll + WORLD_W + reach;

    ctx.save();
    ctx.beginPath();
    ctx.rect(-200, CEILING_Y, WORLD_W + 400, GROUND_Y - CEILING_Y);
    ctx.clip();
    for (const t of course.tunnels) drawTunnel(t, scroll);
    for (const s of course.solids) if (shown(s.x, 320)) drawSolid(s, s.x - scroll);
    ctx.restore();

    course.orbs.forEach((o, i) => {
        if (!shown(o.x)) return;
        const used = i <= run.orb;
        ctx.strokeStyle = used ? '#555' : '#ff0';
        ctx.fillStyle = used ? '#333' : '#fffbd0';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(o.x - scroll, o.y, 15 + (used ? 0 : Math.sin(state.clock * 5) * 3), 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(o.x - scroll, o.y, 7, 0, Math.PI * 2); ctx.fill();
    });
    if (run.over !== 'goal') for (const c of course.coins) if (shown(c.x) && !run.coins.has(c.id)) drawCoin(c.x - scroll, c.y);
    if (game.settings.checkpoints && !state.practice) {
        for (const [i, c] of course.checkpoints.entries()) {
            if (!shown(c.x)) continue;
            ctx.strokeStyle = i < run.checkpoint ? '#00ff66' : 'rgba(255, 255, 255, 0.3)';
            ctx.lineWidth = 4;
            ctx.beginPath(); ctx.moveTo(c.x - scroll, MIDDLE_Y - 60); ctx.lineTo(c.x - scroll, MIDDLE_Y + 60); ctx.stroke();
        }
    }
    for (const g of course.gates) {
        if (!shown(g.x)) continue;
        if (g.kind === 'mode') drawGate(g.x - scroll, g.y, modeColor(g.mode), 260);
        else if (g.kind === 'turn') drawGate(g.x - scroll, g.y, '#00ff00', 54, '↕');
        else drawGate(g.x - scroll, g.y, PACE_SIGN[g.faster][0], 54, PACE_SIGN[g.faster][1]);
    }
    if (shown(course.goal.x)) {
        ctx.save();
        ctx.translate(course.goal.x - scroll, course.goal.y);
        ctx.rotate(state.clock * 0.6);
        const glow = ctx.createRadialGradient(0, 0, 5, 0, 0, 130);
        glow.addColorStop(0, '#ffffff'); glow.addColorStop(0.35, '#ffe9a0'); glow.addColorStop(1, 'transparent');
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(0, 0, 130, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); ctx.beginPath(); ctx.moveTo(115, 0); ctx.lineTo(45, 0); ctx.stroke(); }
        ctx.restore();
    }
    ctx.fillStyle = '#ff6600';
    for (const m of state.marks) {
        const x = m.scroll - scroll + PLAYER_X + 20;
        ctx.beginPath(); ctx.moveTo(x - 15, GROUND_Y); ctx.lineTo(x, GROUND_Y - 25); ctx.lineTo(x + 15, GROUND_Y); ctx.fill();
    }
    ctx.strokeStyle = level.color;
    ctx.lineWidth = 6;
    ctx.beginPath();
    for (const y of [CEILING_Y, GROUND_Y]) { ctx.moveTo(-200, y); ctx.lineTo(WORLD_W + 200, y); }
    ctx.stroke();
}

// --- The runner ------------------------------------------------------------

function fillDisc(x, y, rx, ry = rx) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
}

/** What is inside the runner's square, for each look in the shop. */
const LOOKS = {
    gold() {
        const shine = ctx.createLinearGradient(-20, -20, 20, 20);
        shine.addColorStop(0, '#fffbe6'); shine.addColorStop(0.5, '#ffd700'); shine.addColorStop(1, '#aa8800');
        ctx.fillStyle = shine;
        ctx.fillRect(-16, -16, 32, 32);
    },
    ruby() {
        ctx.fillStyle = '#330011'; ctx.fillRect(-16, -16, 32, 32);
        ctx.fillStyle = '#ff0055'; ctx.fillRect(-8, -16, 4, 32); ctx.fillRect(4, -16, 4, 32);
        ctx.fillStyle = '#ffaaaa'; ctx.fillRect(-2, -8, 4, 16);
    },
    emerald() {
        ctx.fillStyle = '#002200'; ctx.fillRect(-16, -16, 32, 32);
        ctx.fillStyle = '#00ff66';
        for (let x = -14; x <= 10; x += 8) for (let y = -14; y <= 10; y += 8) ctx.fillRect(x, y, 4, 4);
    },
    amethyst() {
        ctx.fillStyle = '#220044'; ctx.fillRect(-16, -16, 32, 32);
        ctx.fillStyle = '#9900ff'; ctx.fillRect(-16, -16, 16, 16); ctx.fillRect(0, 0, 16, 16);
        ctx.fillStyle = '#e580ff';
        ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(8, 0); ctx.lineTo(0, 8); ctx.lineTo(-8, 0); ctx.fill();
    },
    ghost() {
        ctx.fillStyle = '#28405c'; ctx.fillRect(-16, -16, 32, 32);
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) { ctx.moveTo(0, 0); ctx.lineTo(Math.cos(i * Math.PI / 3) * 13, Math.sin(i * Math.PI / 3) * 13); }
        ctx.stroke();
    },
    cyan() {
        ctx.fillStyle = '#080810'; ctx.fillRect(-16, -16, 32, 32);
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(10, 0); ctx.moveTo(0, -10); ctx.lineTo(0, 10); ctx.stroke();
    },
};

const SHAPES = {
    run(color) {
        ctx.strokeStyle = color; ctx.lineWidth = 4;
        ctx.strokeRect(-18, -18, 36, 36);
        (LOOKS[game.worn.skins] || LOOKS.cyan)();
    },
    wind(color) { // a bird, its wings beating while it rises
        const beat = state.holding ? Math.sin(state.clock * 30) * 10 : -4;
        ctx.fillStyle = color; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(24, 0); ctx.quadraticCurveTo(8, -12, -14, -4); ctx.lineTo(-26, -8); ctx.lineTo(-24, 6); ctx.quadraticCurveTo(4, 14, 24, 0);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.moveTo(8, -3); ctx.quadraticCurveTo(-4, -16 + beat, -18, -18 + beat); ctx.quadraticCurveTo(-12, -4, -8, 2); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#080810'; fillDisc(13, -2, 2);
    },
    lightning(color) {
        ctx.fillStyle = '#ffffff'; ctx.strokeStyle = color; ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(24, 0); ctx.lineTo(2, -12); ctx.lineTo(4, -3); ctx.lineTo(-20, -9); ctx.lineTo(-2, 12); ctx.lineTo(-4, 3); ctx.closePath();
        ctx.fill(); ctx.stroke();
    },
    hail(color) {
        ctx.fillStyle = '#dff1ff'; ctx.strokeStyle = color; ctx.lineWidth = 3;
        fillDisc(0, 0, 18); ctx.stroke();
        ctx.strokeStyle = '#7fb2d9'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, 11, 0.3, 2.2); ctx.moveTo(-5, -4); ctx.arc(0, 0, 6, 3.7, 5.5); ctx.stroke();
    },
    cloud(color) {
        ctx.fillStyle = color;
        fillDisc(-11, 5, 12); fillDisc(11, 5, 12); fillDisc(0, -3, 16); fillDisc(0, 9, 20, 10);
        ctx.fillStyle = '#ffffff';
        fillDisc(-10, 4, 9); fillDisc(10, 4, 9); fillDisc(0, -3, 13); fillDisc(0, 8, 16, 7);
    },
};

function drawRunner(scroll, y) {
    const { run, status } = state;
    if (status === 'hurt' || status === 'won') return;
    if (run.safe > 0 && status === 'running' && Math.floor(run.safe * 10) % 2) return; // blinks while it cannot be hurt
    let x = PLAYER_X + 20, middle = y + 20, scale = 1;
    if (status === 'arriving') {
        const gone = 1 - state.wait / ARRIVE_TIME;
        x += (state.course.goal.x - scroll - x) * gone;
        middle += (state.course.goal.y - middle) * gone;
        scale = 1 - gone;
    }
    const color = game.worn.skins === 'tangdev' ? `hsl(${(state.clock * 100) % 360}, 100%, 60%)` : modeColor(run.mode);
    ctx.save();
    ctx.translate(x, middle);
    ctx.rotate(state.spin * Math.PI / 180);
    ctx.scale(scale, scale);
    SHAPES[run.mode](color);
    ctx.restore();
}

/** Draws the game. `between` is how far along it is from the last tick to the next, from 0 to 1. */
function draw(between) {
    const { run, before, camera, level } = state;
    const scroll = before.scroll + (run.scroll - before.scroll) * between;
    const y = before.y + (run.y - before.y) * between;

    const dots = canvas.width / WORLD_W;
    ctx.setTransform(dots, 0, 0, dots, 0, 0);
    ctx.clearRect(0, 0, WORLD_W, WORLD_H);
    ctx.save();
    ctx.translate(WORLD_W / 2, WORLD_H / 2);
    ctx.scale(camera.scale, camera.scale);
    ctx.translate(-WORLD_W / 2, -WORLD_H / 2 - camera.y);
    if (state.shake > 0 && !calm.matches) ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);

    if (game.settings.sparks) {
        ctx.fillStyle = 'rgba(160, 200, 255, 0.12)';
        for (const d of rain) ctx.fillRect(d.x, d.y, 2, d.size);
    }
    drawHills(scroll * 0.05, 300, 0.05, 0.001, 0.002, -50);
    drawHills(scroll * 0.15, 200, 0.09, 0.003, 0.005, 0);
    drawHills(scroll * 0.35, 100, 0.18, 0.006, 0.009, 50);
    drawCourse(scroll);

    if (state.trail.length > 1) {
        ctx.strokeStyle = modeColor(run.mode);
        ctx.lineWidth = 4;
        ctx.beginPath();
        for (const p of state.trail) ctx.lineTo(p.x - scroll, p.y);
        ctx.stroke();
    }
    for (const s of state.sparks) {
        ctx.globalAlpha = Math.min(1, s.life);
        ctx.fillStyle = s.color;
        if (s.star) { ctx.font = `${s.size * 2.5}px Arial`; ctx.fillText('✦', s.x - scroll, s.y); }
        else ctx.fillRect(s.x - scroll, s.y, s.size, s.size);
    }
    ctx.globalAlpha = 1;
    drawRunner(scroll, y);
    ctx.restore();

    for (const burst of state.bursts) {
        ctx.globalAlpha = Math.min(1, burst.life);
        ctx.fillStyle = burst.color;
        for (const b of burst.bits) fillDisc(b.x, b.y, 4);
    }
    ctx.globalAlpha = 1;
}
