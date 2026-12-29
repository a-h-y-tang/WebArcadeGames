// Words of Life: the picture. Reads the game's state and never changes it. The
// twelve verses go from starlight to full day.

const NIGHT = [[12, 18, 48], [48, 42, 92], [20, 40, 44]];   // top of the sky, bottom, hills
const DAWN = [[58, 62, 120], [240, 160, 122], [44, 74, 62]];
const DAY = [[74, 146, 206], [214, 236, 240], [84, 138, 74]];

const blend = (a, b, t) => a.map((n, i) => Math.round(n + (b[i] - n) * t));
const css = (rgb, alpha = 1) => `rgba(${rgb.join(',')},${alpha})`;

// Scattered evenly enough by the golden ratio: x and y as parts of the sky, and a size.
const STARS = Array.from({ length: 60 }, (_, i) => [(i * 0.618034) % 1, ((i * 0.754878) % 1) * 0.8, 0.7 + (i % 3) * 0.4]);

let effects = [];       // { kind, x, y, text, width, age }, with age in seconds
let slipAge = 1;        // seconds since the last wrong letter
const EFFECT_LIFE = { catch: 0.8, drop: 0.6 };

const showCatch = (w, points) => effects.push({ kind: 'catch', x: w.x, y: w.y, width: w.width, text: `+${points}`, age: 0 });
const showDrop = (w) => effects.push({ kind: 'drop', x: w.x, y: DANGER_Y, width: w.width, text: w.text, age: 0 });
const showSlip = () => { slipAge = 0; };

function ageEffects(seconds) {
    slipAge += seconds;
    for (const e of effects) e.age += seconds;
    effects = effects.filter((e) => e.age < EFFECT_LIFE[e.kind]);
}

function drawHills(base, height, colour, shift) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(0, HEIGHT);
    for (let i = 0; i <= 40; i++) {
        const a = i / 40;
        const rise = Math.sin(a * 5 + shift) * 0.5 + Math.sin(a * 11 + shift * 2) * 0.25;
        ctx.lineTo(a * WIDTH, base - height * (0.6 + rise * 0.6));
    }
    ctx.lineTo(WIDTH, HEIGHT);
    ctx.fill();
}

function drawScene() {
    const t = (level - 1) / (VERSES.length - 1);
    const [top, low, hill] = t < 0.5
        ? NIGHT.map((c, i) => blend(c, DAWN[i], t * 2))
        : DAWN.map((c, i) => blend(c, DAY[i], t * 2 - 1));

    const sky = ctx.createLinearGradient(0, 0, 0, DANGER_Y);
    sky.addColorStop(0, css(top));
    sky.addColorStop(1, css(low));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    if (t < 0.5) {
        ctx.fillStyle = `rgba(255,250,230,${0.9 * (1 - t * 2)})`;
        for (const [x, y, r] of STARS) {
            ctx.beginPath();
            ctx.arc(x * WIDTH, y * DANGER_Y, r, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    // The light comes up from behind the hills, higher with every verse.
    const size = Math.min(WIDTH, HEIGHT);
    const sun = { x: WIDTH * 0.72, y: DANGER_Y - size * (t * 0.85 - 0.08) };
    const glow = ctx.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, size * 0.6);
    glow.addColorStop(0, 'rgba(255,232,170,0.75)');
    glow.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = '#fff3c9';
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, size * 0.055, 0, Math.PI * 2);
    ctx.fill();

    drawHills(DANGER_Y, HEIGHT * 0.2, css(blend(hill, low, 0.45)), 0.6);
    drawHills(DANGER_Y + 6, HEIGHT * 0.09, css(blend(hill, low, 0.2)), 2.4);
    ctx.fillStyle = css(hill);
    ctx.fillRect(0, DANGER_Y, WIDTH, HEIGHT - DANGER_Y);

    ctx.strokeStyle = 'rgba(255,240,190,0.8)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(0, DANGER_Y);
    ctx.lineTo(WIDTH, DANGER_Y);
    ctx.stroke();
    ctx.setLineDash([]);
}

/** A word on its slip of parchment. */
function drawWord(w) {
    const isActive = w === activeWord;
    const near = w.y > DANGER_Y * 0.75;
    ctx.beginPath();
    ctx.roundRect(w.x - 7, w.y - 18, w.width + 14, 36, 8);
    ctx.fillStyle = isActive ? '#fffaf0' : '#f3e6c8';
    ctx.fill();
    ctx.lineWidth = isActive ? 4 : 2;
    ctx.strokeStyle = isActive && slipAge < 0.2 ? '#c0392b' : isActive ? '#e0a020' : near ? '#c4512d' : '#a98f5f';
    ctx.stroke();

    ctx.font = WORD_FONT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const letter = w.width / w.text.length; // the font is one width
    [...w.text].forEach((ch, i) => {
        ctx.fillStyle = i < w.typed ? '#b9a777' : '#2b2118';
        ctx.fillText(ch, w.x + i * letter, w.y + 1);
    });
    if (isActive) {
        ctx.fillStyle = '#b46a00';
        ctx.fillRect(w.x + w.typed * letter + 1, w.y + 12, letter - 2, 3);
    }
}

function drawEffect(e) {
    const t = e.age / EFFECT_LIFE[e.kind];
    ctx.globalAlpha = 1 - t;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#2b2118';
    ctx.fillStyle = e.kind === 'catch' ? '#ffe9a8' : '#ffb39a';
    const x = clamp(e.x + e.width / 2, 40, WIDTH - 40);
    const y = Math.max(16, e.kind === 'catch' ? e.y - t * 30 : e.y + 20);
    ctx.strokeText(e.text, x, y);
    ctx.fillText(e.text, x, y);
    ctx.globalAlpha = 1;
}

function draw() {
    ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
    drawScene();
    if (state !== 'paused') { // a pause is not for reading ahead
        for (const w of words) if (w !== activeWord) drawWord(w);
        if (activeWord) drawWord(activeWord);
    }
    effects.forEach(drawEffect);
}
