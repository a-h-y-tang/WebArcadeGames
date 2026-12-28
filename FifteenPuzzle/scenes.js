// ---------------------------------------------------------------------------
// The twelve pictures: their boards, their stories, and the code that paints
// them. Each `paint(g)` draws on a square 100 units wide; paintScene() then
// lays the result as small mosaic stones with a border around it.
//
// `start` is the dealt board (0 = gap) and `par` the fewest moves that solve
// it, which the tests check with solver.js.
// ---------------------------------------------------------------------------

// --- Painting helpers (units of 1/100 of the picture) ----------------------
const Paint = {
    /** A vertical blend over a band; colours are evenly spaced. */
    band(g, y0, y1, ...colours) {
        const f = g.createLinearGradient(0, y0, 0, y1);
        colours.forEach((c, i) => f.addColorStop(colours.length > 1 ? i / (colours.length - 1) : 0, c));
        g.fillStyle = f;
        g.fillRect(0, y0, 100, y1 - y0 + 0.2);
    },
    disc(g, x, y, r, colour) {
        g.fillStyle = colour;
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
    },
    oval(g, x, y, rx, ry, colour, turn = 0) {
        g.fillStyle = colour;
        g.beginPath();
        g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
        g.fill();
    },
    /** A filled shape from an SVG path. */
    shape(g, d, colour) {
        g.fillStyle = colour;
        g.fill(new Path2D(d));
    },
    /** A stroked SVG path. */
    line(g, d, colour, width) {
        g.strokeStyle = colour;
        g.lineWidth = width;
        g.lineCap = g.lineJoin = 'round';
        g.stroke(new Path2D(d));
    },
    glow(g, x, y, r, colour) {
        const f = g.createRadialGradient(x, y, 0, x, y, r);
        f.addColorStop(0, colour);
        f.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = f;
        g.fillRect(x - r, y - r, r * 2, r * 2);
    },
    star(g, x, y, r, colour, points = 4) {
        g.fillStyle = colour;
        g.beginPath();
        for (let i = 0; i < points * 2; i++) {
            const a = (i * Math.PI) / points - Math.PI / 2;
            const d = i % 2 ? r * 0.36 : r;
            g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
        }
        g.fill();
    },
    palm(g, x, y, h, lean = 0) {
        const tx = x + lean;
        const ty = y - h;
        Paint.line(g, `M${x} ${y}Q${x + lean * 0.2} ${y - h * 0.6} ${tx} ${ty}`, '#7b4a25', h * 0.09);
        for (const [dx, dy] of [[-0.55, 0.12], [-0.42, -0.2], [0, -0.36], [0.42, -0.2], [0.55, 0.12], [-0.3, 0.32], [0.3, 0.32]]) {
            Paint.line(g, `M${tx} ${ty}Q${tx + dx * h * 0.55} ${ty + dy * h - h * 0.16} ${tx + dx * h} ${ty + dy * h}`,
                dy > 0.2 ? '#2f7a3d' : '#49a04e', h * 0.075);
        }
    },
    sheep(g, x, y, s, flip = 1) {
        for (const dx of [-3.4, -1.6, 1.8, 3.4]) {
            g.fillStyle = '#3d342f';
            g.fillRect(x + dx * s - 0.45 * s, y + 1.5 * s, 0.95 * s, 4.2 * s);
        }
        Paint.oval(g, x, y, 5.6 * s, 3.9 * s, '#d9d2c2');
        for (const [dx, dy, r] of [[-3.4, -1.4, 2.3], [0, -2.2, 2.6], [3.2, -1.3, 2.3], [-1.6, 0.6, 2.4], [2, 0.8, 2.3]]) {
            Paint.disc(g, x + dx * s, y + dy * s, r * s, '#fbf7ec');
        }
        Paint.oval(g, x + flip * 6 * s, y - 0.6 * s, 2.1 * s, 2.7 * s, '#4a3d36', flip * -0.5);
        Paint.disc(g, x + flip * 5.6 * s, y - 2.8 * s, 1.4 * s, '#fbf7ec');
    },
    raven(g, x, y, s, flip = 1) {
        g.save();
        g.translate(x, y);
        g.scale(s * flip, s);
        Paint.shape(g, 'M-9 2Q-3 -3 5 -1Q9 -4 11 -1L15 0L11 1.4Q8 4 1 4Q-5 5 -9 2Z', '#1d1f33');
        Paint.shape(g, 'M-2 0Q-9 -7 -8 -14Q0 -11 5 -1Z', '#30365a');
        Paint.shape(g, 'M2 0Q1 -9 7 -14Q10 -7 7 0Z', '#454d7c');
        Paint.shape(g, 'M-8 2L-14 0L-13 5Z', '#1d1f33');
        Paint.disc(g, 10.4, -0.9, 0.6, '#fff');
        Paint.oval(g, 16.4, 1.6, 3, 2, '#e0a352');
        g.restore();
    },
    fish(g, x, y, s, colour, belly, turn = 0) {
        g.save();
        g.translate(x, y);
        g.rotate(turn);
        g.scale(s, s);
        Paint.shape(g, 'M-7 0L-13 -5Q-11 0 -13 5Z', colour);
        Paint.oval(g, 0, 0, 8.5, 4.2, colour);
        Paint.shape(g, 'M-7 1Q0 5.4 7.6 1.4Q0 3 -7 1Z', belly);
        Paint.shape(g, 'M-2 -3.8Q1 -7.6 4 -3.4Z', colour);
        Paint.line(g, 'M3.4 -2.8Q2 0 3.4 2.8', belly, 0.8);
        Paint.disc(g, 5.8, -0.9, 0.9, '#10192b');
        g.restore();
    },
    tent(g, x, y, w, h, light, dark) {
        Paint.shape(g, `M${x - w} ${y}L${x} ${y - h}L${x + w * 0.45} ${y}Z`, light);
        Paint.shape(g, `M${x + w * 0.45} ${y}L${x} ${y - h}L${x + w} ${y - h * 0.12}Z`, dark);
        Paint.shape(g, `M${x - w * 0.4} ${y}L${x - w * 0.12} ${y - h * 0.62}L${x + w * 0.14} ${y}Z`, '#ffcf70');
    },
};

const SCENES = [
    {
        name: 'The Bow in the Cloud', ref: 'Genesis 9:13', size: 3, par: 6,
        story: 'The ark came to rest, and God set his rainbow in the clouds as the sign of his promise.',
        start: [4, 1, 2, 7, 5, 3, 0, 8, 6],
        paint(g) {
            const P = Paint;
            P.band(g, 0, 70, '#3f86c6', '#8cc4e6', '#f7e3bd');
            ['#c8372d', '#ee8a2c', '#f7d046', '#4ea64f', '#2f74c0', '#6b4a9e'].forEach((c, i) => {
                P.line(g, `M${8 + i * 3.6} 74A${42 - i * 3.6} ${50 - i * 3.6} 0 0 1 ${92 - i * 3.6} 74`, c, 3.9);
            });
            for (const [x, y, r] of [[8, 14, 8], [17, 11, 9], [27, 15, 7], [76, 10, 6], [84, 13, 8], [94, 11, 7]]) P.disc(g, x, y, r, '#f8f6ee');
            P.shape(g, 'M-2 72L18 56L30 64L50 50L72 65L86 57L102 70V102H-2Z', '#8d7a5c');
            P.shape(g, 'M-2 84Q30 70 58 76T102 74V102H-2Z', '#5f9a4a');
            P.shape(g, 'M-2 96Q40 82 102 92V102H-2Z', '#3f7a3c');
            P.shape(g, 'M24 60Q50 66 78 58Q76 77 64 78H38Q26 77 24 60Z', '#8a4f25');
            P.line(g, 'M27 66Q50 71 75 64M30 72Q50 76 71 71', '#6a3917', 1.1);
            P.shape(g, 'M35 48H66V62H35Z', '#c98d4d');
            P.shape(g, 'M31 49L38 40H63L70 49Z', '#7a3a24');
            for (const x of [40, 49, 58]) { g.fillStyle = '#402412'; g.fillRect(x, 52, 4, 5); }
            P.shape(g, 'M78 40Q84 34 89 40Q93 37 95 40Q91 46 85 46Q80 45 78 40Z', '#ffffff');
            P.line(g, 'M78 42L73 45M74 42L73 45L76 46', '#3f7a3c', 1.2);
        },
    },
    {
        name: 'Count the Stars', ref: 'Genesis 15:5', size: 3, par: 10,
        story: '“Look up at the sky and count the stars,” God told Abram. “So shall your offspring be.”',
        start: [4, 1, 0, 7, 2, 3, 8, 6, 5],
        paint(g) {
            const P = Paint;
            P.band(g, 0, 74, '#131b4d', '#28408c', '#7a5a9c', '#e39a6c');
            P.shape(g, 'M-4 40Q30 34 60 14T104 -6V6Q72 20 52 34T-4 54Z', 'rgba(190,200,255,0.28)');
            P.glow(g, 20, 20, 20, 'rgba(255,240,190,0.6)');
            P.disc(g, 20, 20, 9, '#fff3c9');
            P.disc(g, 24, 18, 8, '#28367c');
            for (const [x, y, r] of [[40, 9, 3], [52, 24, 4], [66, 9, 5], [80, 20, 3.4], [91, 10, 4], [88, 34, 5], [70, 36, 3.4], [55, 42, 3.6],
                [38, 32, 3.8], [9, 43, 3.6], [25, 47, 3], [78, 50, 3], [94, 52, 3], [42, 52, 2.6]]) P.star(g, x, y, r, '#fff6cf');
            P.shape(g, 'M-2 74Q24 58 52 68T102 62V102H-2Z', '#a06a48');
            P.shape(g, 'M-2 86Q40 74 102 84V102H-2Z', '#7c4a35');
            P.tent(g, 66, 88, 24, 28, '#d9583b', '#7c2a26');
            P.tent(g, 36, 82, 10, 12, '#e9c98a', '#9c7443');
            P.shape(g, 'M12 96L14 76Q18 70 22 76L25 96Z', '#ece4cf');
            P.shape(g, 'M18 75L20 96H25L22 76Z', '#3f74a8');
            P.disc(g, 18, 71, 3.6, '#a86f49');
            P.shape(g, 'M14 71Q18 63 22 71L18 69Z', '#ece4cf');
            P.line(g, 'M22 80L30 70', '#a86f49', 2);
            P.line(g, 'M10 97L8 72', '#5e3a1f', 1.4);
        },
    },
    {
        name: 'A Coat of Many Colours', ref: 'Genesis 37:3', size: 3, par: 16,
        story: 'Jacob made his son Joseph a richly ornamented robe, because he loved him.',
        start: [7, 1, 6, 2, 3, 8, 0, 4, 5],
        paint(g) {
            const P = Paint;
            P.band(g, 0, 100, '#f2d9a0', '#e2b36c');
            P.disc(g, 80, 20, 12, '#f49a3c');
            P.disc(g, 80, 20, 8, '#fbd35c');
            P.shape(g, 'M-2 58Q22 36 44 52T102 44V102H-2Z', '#b9a05a');
            P.shape(g, 'M-2 80Q40 66 102 78V102H-2Z', '#7e9a4c');
            P.palm(g, 14, 82, 34, 3);
            g.save();
            g.clip(new Path2D('M40 28Q50 35 60 28L78 38Q88 50 90 64L78 68L70 54L73 90Q50 96 27 90L30 54L22 68L10 64Q12 50 22 38Z'));
            ['#b8322c', '#f0c23f', '#2a6cab', '#e87a2c', '#3f8f56', '#7a4a9a', '#e9e1c8', '#b8322c', '#2a6cab', '#f0c23f', '#3f8f56'].forEach((c, i) => {
                g.fillStyle = c;
                g.fillRect(8 + i * 7.7, 20, 7.8, 80);
            });
            g.fillStyle = 'rgba(70,20,20,0.22)';
            g.fillRect(0, 62, 100, 3);
            g.restore();
            P.line(g, 'M27 86Q50 92 73 86', '#fbe7a0', 2.4);
            P.line(g, 'M50 34V90', '#5a2418', 1.4);
            P.shape(g, 'M29 60Q50 66 71 60L71.5 66Q50 72 28.5 66Z', '#8c2430');
            P.shape(g, 'M50 66L57 82L52 83L48 68Z', '#a8323c');
            P.disc(g, 50, 20, 9.5, '#b87a4e');
            P.shape(g, 'M39.5 22Q38 7 50 7T60.5 22Q58 13 50 13T39.5 22Z', '#3a2318');
            P.disc(g, 46.6, 20, 1.2, '#2a1810');
            P.disc(g, 53.4, 20, 1.2, '#2a1810');
            P.line(g, 'M46.5 24.5Q50 27 53.5 24.5', '#7a3a2a', 1.1);
            P.sheep(g, 88, 86, 1.1, -1);
        },
    },
    {
        name: 'The Basket in the Reeds', ref: 'Exodus 2:3', size: 3, par: 22,
        story: 'Moses’ mother laid him in a basket among the reeds of the Nile, and his sister kept watch.',
        start: [4, 3, 8, 7, 0, 2, 1, 6, 5],
        paint(g) {
            const P = Paint;
            P.band(g, 0, 36, '#f6c877', '#fbe7b8');
            P.disc(g, 26, 16, 8, '#f28c38');
            P.shape(g, 'M44 36L62 12L80 36Z', '#d39a52');
            P.shape(g, 'M62 12L80 36H68Z', '#a86f38');
            P.shape(g, 'M76 36L87 21L99 36Z', '#c08a48');
            P.band(g, 36, 100, '#66b3c4', '#2f86a8', '#1b5578');
            P.shape(g, 'M-2 34H102V40Q60 44 -2 39Z', '#6fa04a');
            for (const [x, y, w] of [[34, 50, 12], [62, 47, 14], [18, 72, 12], [80, 70, 12], [46, 90, 18], [74, 92, 12], [48, 82, 24]]) {
                P.line(g, `M${x - w / 2} ${y}q${w / 4} -2 ${w / 2} 0t${w / 2} 0`, '#b8e0e4', 1.3);
            }
            P.shape(g, 'M24 60Q50 70 76 60Q73 80 58 81H42Q27 80 24 60Z', '#b07a38');
            P.line(g, 'M27 67Q50 76 73 67M31 74Q50 81 69 74', '#7a4c1e', 1.4);
            for (const x of [34, 42, 50, 58, 66]) P.line(g, `M${x} 65L${x + (x - 50) * -0.1} 79`, '#8c5c28', 1.1);
            P.oval(g, 50, 60, 24, 6.4, '#7a4c1e');
            P.oval(g, 52, 58, 19, 6, '#f4ead2');
            P.oval(g, 56, 58, 13, 4.6, '#7cb0d8');
            P.disc(g, 38, 56, 5.4, '#c78a5c');
            P.line(g, 'M35.6 56.4q1 1 2 0M39 56.4q1 1 2 0', '#3a2318', 0.8);
            for (const [x, h, c] of [[5, 62, '#3d7a3a'], [11, 48, '#5a9a42'], [17, 70, '#2f6a38'], [84, 52, '#5a9a42'], [90, 72, '#2f6a38'], [96, 58, '#3d7a3a']]) {
                P.line(g, `M${x} 100Q${x + 1} ${100 - h * 0.6} ${x + (x < 50 ? 2 : -2)} ${100 - h}`, c, 2);
                P.oval(g, x + (x < 50 ? 2 : -2), 100 - h, 1.9, 6, '#7a4420');
            }
        },
    },
    {
        name: 'Through the Sea', ref: 'Exodus 14:22', size: 4, par: 14,
        story: 'The Israelites went through the sea on dry ground, with a wall of water on their right and on their left.',
        start: [2, 3, 4, 8, 1, 10, 6, 7, 5, 11, 0, 12, 9, 13, 14, 15],
        paint(g) {
            const P = Paint;
            P.band(g, 0, 48, '#2c3a6e', '#8a6a9c', '#f6b26a');
            P.shape(g, 'M44 -2H60Q54 12 60 22Q54 34 53 44H48Q48 32 43 22Q49 10 44 -2Z', '#fbe9b0');
            P.glow(g, 51, 24, 26, 'rgba(255,220,120,0.55)');
            P.shape(g, 'M36 46H66L88 102H12Z', '#d9b06c');
            P.shape(g, 'M46 46H56L64 102H36Z', '#ecca8c');
            P.shape(g, 'M-2 16Q10 8 18 16Q26 12 30 22Q40 28 40 46L14 102H-2Z', '#2478a8');
            P.shape(g, 'M102 10Q90 6 82 14Q74 12 71 22Q62 28 62 46L86 102H102Z', '#1d5f98');
            for (const [d, c] of [['M4 28Q22 26 34 46L8 98', '#5fb4d0'], ['M-2 46Q16 44 24 58L4 90', '#8fd0de'], ['M2 20Q20 18 30 30', '#c8ecf0'],
                ['M98 24Q80 24 68 44L92 94', '#4a9cc8'], ['M102 48Q86 44 78 58L98 84', '#7cc0dc'], ['M97 14Q82 14 72 26', '#c8ecf0']]) P.line(g, d, c, 2.6);
            P.disc(g, 12, 64, 1.5, '#e6f6f4');
            P.fish(g, 12, 74, 0.7, '#f0a03c', '#fbe0a0', -0.5);
            P.fish(g, 88, 66, 0.7, '#e8604a', '#fbd0b0', Math.PI + 0.5);
            // The people, small in the distance and larger near at hand.
            [[49, 54, 0.5, '#7a3a5a'], [54, 56, 0.55, '#3f6a4a'], [46, 62, 0.75, '#c8502f'], [57, 65, 0.8, '#eee4cc'], [50, 74, 1.1, '#2f5a94'],
                [38, 82, 1.35, '#8a4a28'], [63, 84, 1.4, '#a8324a']].forEach(([x, y, s, c]) => {
                P.shape(g, `M${x - 3 * s} ${y + 9 * s}Q${x - 3 * s} ${y - 3 * s} ${x} ${y - 3 * s}T${x + 3 * s} ${y + 9 * s}Z`, c);
                P.disc(g, x, y - 4.4 * s, 2 * s, '#a86f49');
                P.shape(g, `M${x - 2.3 * s} ${y - 3.6 * s}Q${x} ${y - 9 * s} ${x + 2.3 * s} ${y - 3.6 * s}L${x} ${y - 5 * s}Z`, '#f3ead2');
            });
            P.line(g, 'M57 98V68', '#5e3a1f', 1.5);
            P.sheep(g, 48, 92, 0.75, 1);
        },
    },
    {
        name: 'Beside Still Waters', ref: 'Psalm 23:2', size: 4, par: 20,
        story: '“He makes me lie down in green pastures, he leads me beside quiet waters.”',
        start: [6, 5, 0, 2, 1, 10, 3, 4, 13, 9, 12, 8, 14, 11, 7, 15],
        paint(g) {
            const P = Paint;
            P.band(g, 0, 44, '#6ab2dc', '#d4ecec');
            P.disc(g, 82, 15, 8, '#fbd860');
            for (const [x, y, r] of [[22, 12, 6], [30, 10, 7], [38, 13, 5]]) P.disc(g, x, y, r, '#fbfaf2');
            P.shape(g, 'M-2 42L20 22L38 40L58 26L82 42L102 30V60H-2Z', '#8c9cb8');
            P.shape(g, 'M20 22L27 29L21 31L15 27ZM58 26L66 32L57 34L52 30Z', '#f6f6f4');
            P.shape(g, 'M-2 46Q26 34 54 44T102 40V102H-2Z', '#84b44e');
            P.shape(g, 'M-2 62Q34 50 70 58T102 54V102H-2Z', '#5f9c40');
            P.shape(g, 'M102 62Q70 62 58 72T26 90Q14 94 10 102H102Z', '#3a8cba');
            P.shape(g, 'M102 70Q78 70 68 80T40 96L36 102H102Z', '#66b4d4');
            for (const d of ['M78 80q5 -2 10 0t10 0', 'M60 91q5 -2 10 0t10 0', 'M84 92q4 -2 8 0']) P.line(g, d, '#d8f0f2', 1.4);
            // The shepherd and his staff.
            P.shape(g, 'M22 78L25 52Q30 46 35 52L39 78Z', '#c8503a');
            P.shape(g, 'M30 50L31 78H39L35 52Z', '#8c2f2a');
            P.disc(g, 30, 45, 4.4, '#b87a4e');
            P.shape(g, 'M25 47Q24 38 30 38T36 47L33 43H27Z', '#f3ead2');
            P.line(g, 'M42 80V46Q42 40 46 41T47 47', '#5e3a1f', 1.7);
            P.line(g, 'M34 56L42 60', '#b87a4e', 2.2);
            P.sheep(g, 55, 64, 0.95, 1);
            P.sheep(g, 11, 72, 1, 1);
            P.sheep(g, 72, 54, 0.6, -1);
            P.shape(g, 'M90 58V40H94V58Z', '#6a4424');
            P.disc(g, 88, 34, 8, '#3f7a3c');
            P.disc(g, 96, 32, 8, '#2f6a38');
            P.disc(g, 91, 26, 6.5, '#57933f');
            for (const [x, y, c] of [[6, 88, '#f0d040'], [16, 84, '#e8604a'], [7, 58, '#fff'], [40, 86, '#f0d040'], [60, 52, '#e8604a'], [18, 94, '#fff']]) P.star(g, x, y, 2.4, c, 5);
        },
    },
    {
        name: 'David’s Harp', ref: '1 Samuel 16:23', size: 4, par: 26,
        story: 'David would take up his lyre and play, and relief would come to Saul.',
        start: [3, 6, 8, 7, 2, 5, 4, 12, 0, 13, 10, 11, 1, 9, 14, 15],
        paint(g) {
            const P = Paint;
            P.band(g, 0, 100, '#5a2038', '#9c3a3c', '#c8703c');
            P.glow(g, 52, 48, 56, 'rgba(255,214,120,0.65)');
            P.shape(g, 'M-2 -2H26Q22 30 -2 52Z', '#23477c');
            P.shape(g, 'M102 -2H76Q80 34 102 58Z', '#2f6a5a');
            P.line(g, 'M26 0Q22 30 0 50', '#f0c23f', 2);
            P.line(g, 'M76 0Q80 34 100 56', '#f0c23f', 2);
            P.line(g, 'M6 0Q8 20 0 34M94 0Q90 24 100 40', '#8ab0d8', 1.4);
            g.fillStyle = '#4a2a24';
            g.fillRect(0, 88, 100, 12);
            for (let i = 0; i < 9; i++) P.shape(g, `M${2 + i * 12} 94l4 -4l4 4l-4 4Z`, ['#f0c23f', '#4a9cb8', '#e8604a'][i % 3]);
            P.shape(g, 'M30 78Q50 88 70 78L74 90H26Z', '#8a5224');
            P.line(g, 'M34 80Q14 54 26 28Q30 18 22 12', '#e8b040', 6);
            P.line(g, 'M66 80Q86 54 74 28Q70 18 78 12', '#d0902c', 6);
            P.line(g, 'M22 27L78 24', '#8a5224', 4.6);
            for (let i = 0; i < 7; i++) P.line(g, `M${32 + i * 6} 27L${38 + i * 4} 79`, '#fff6d8', 0.9);
            P.disc(g, 22, 11, 4, '#f8dc80');
            P.disc(g, 78, 11, 4, '#e8604a');
            P.disc(g, 50, 84, 3, '#4a9cb8');
            for (const [x, y, c] of [[12, 66, '#fbe7a0'], [88, 72, '#fbd0b0'], [50, 11, '#fbe7a0'], [90, 24, '#fff'], [10, 20, '#f0c23f']]) {
                P.oval(g, x, y, 3.2, 2.4, c, -0.4);
                P.line(g, `M${x + 2.8} ${y - 1}V${y - 11}q4 2 4 6`, c, 1.2);
            }
        },
    },
    {
        name: 'Fed by Ravens', ref: '1 Kings 17:6', size: 4, par: 32,
        story: 'The ravens brought Elijah bread and meat morning and evening, and he drank from the brook.',
        start: [2, 3, 4, 8, 11, 7, 10, 12, 0, 1, 15, 14, 5, 6, 9, 13],
        paint(g) {
            const P = Paint;
            P.band(g, 0, 70, '#f49a5c', '#fbd08c', '#fbeec8');
            P.disc(g, 52, 40, 11, '#fbf3d0');
            P.shape(g, 'M-2 -2H18L26 22L16 44L24 70L14 102H-2Z', '#8c5a48');
            P.shape(g, 'M-2 14L14 20L8 44L16 72L6 102H-2Z', '#6a3f3a');
            P.shape(g, 'M102 -2H88L80 26L90 50L82 74L92 102H102Z', '#a06a50');
            P.shape(g, 'M102 24L92 34L97 60L90 82L98 102H102Z', '#74463c');
            P.shape(g, 'M14 70Q40 58 62 64T90 62V102H8Z', '#b08c54');
            P.shape(g, 'M58 64Q70 70 60 78T66 90Q72 96 68 102H40Q48 94 44 88T48 76Q56 70 50 64Z', '#3a94bc');
            P.line(g, 'M54 72q4 2 1 6M52 86q5 3 3 9M60 90q4 4 3 9', '#c8ecf0', 1.4);
            P.raven(g, 34, 24, 1.15, 1);
            P.raven(g, 74, 18, 0.9, -1);
            P.raven(g, 72, 50, 0.75, -1);
            P.shape(g, 'M20 92Q18 70 28 64Q38 66 38 78L44 92Z', '#7a6a4a');
            P.shape(g, 'M28 64Q38 66 38 78L44 92H34Z', '#54482f');
            P.disc(g, 30, 58, 5, '#b87a4e');
            P.shape(g, 'M25 60Q24 51 31 51T35 57L34 58Q31 55 28 56L27 62Z', '#d8d2c4');
            P.shape(g, 'M29 61Q33 64 36 60L35 69Q30 70 29 61Z', '#d8d2c4');
            P.line(g, 'M34 70L44 60', '#b87a4e', 2.4);
            for (const [x, y, c] of [[80, 86, '#5a9a42'], [86, 92, '#3d7a3a'], [76, 95, '#6fa84a'], [12, 96, '#5a9a42']]) {
                P.line(g, `M${x} ${y + 5}L${x - 4} ${y - 5}M${x} ${y + 5}V${y - 8}M${x} ${y + 5}L${x + 4} ${y - 4}`, c, 1.7);
            }
        },
    },
    {
        name: 'The Great Fish', ref: 'Jonah 1:17', size: 4, par: 38,
        story: 'The LORD provided a great fish, and Jonah was inside it three days and three nights.',
        start: [5, 3, 4, 15, 2, 12, 8, 0, 10, 1, 13, 6, 11, 9, 14, 7],
        paint(g) {
            const P = Paint;
            P.band(g, 0, 32, '#4a5878', '#a8b4c0');
            for (const [x, y, r] of [[60, 5, 9], [74, 8, 10], [89, 5, 10]]) P.disc(g, x, y, r, '#38425e');
            P.line(g, 'M78 16L73 23H79L74 31', '#fbe070', 1.7);
            P.band(g, 30, 100, '#3a94a8', '#1f6490', '#123a66');
            P.shape(g, 'M-2 34Q8 25 18 32T40 31T62 32T84 31T102 32V40H-2Z', '#5ab4bc');
            P.line(g, 'M0 33Q8 26 18 32T40 31T62 32T84 31T100 32', '#eef8f4', 1.6);
            P.shape(g, 'M14 26H42Q40 35 34 36H22Q16 34 14 26Z', '#8a4f25');
            P.line(g, 'M28 26V6', '#5e3a1f', 1.6);
            P.shape(g, 'M29.5 7Q42 13 40 23H29.5Z', '#f3ead2');
            P.shape(g, 'M26.5 9V23H17Z', '#d98a4a');
            // The fish, mouth open towards the light.
            P.shape(g, 'M14 58Q8 46 2 46Q6 56 4 64Q2 74 4 82Q12 78 16 68Z', '#27507a');
            P.shape(g, 'M12 62Q28 42 60 44Q82 45 92 56L74 66L92 74Q78 88 52 87Q26 86 12 66Z', '#3a6ea0');
            P.shape(g, 'M22 74Q46 78 74 70L90 75Q78 88 52 87Q32 86 22 74Z', '#d4e4e4');
            for (const x of [38, 47, 56, 65]) P.line(g, `M${x} 77Q${x + 1} 81 ${x - 1} 85`, '#8cb0c4', 1.2);
            P.shape(g, 'M92 56L70 65L92 74Q84 66 92 56Z', '#8c2f3a');
            P.shape(g, 'M44 45Q48 36 60 37Q56 41 58 45Z', '#27507a');
            P.shape(g, 'M42 70Q38 82 28 88Q46 88 52 74Z', '#27507a');
            P.disc(g, 74, 54, 3.4, '#fbf7ec');
            P.disc(g, 75, 54.4, 1.7, '#10192b');
            P.oval(g, 50, 59, 11, 6.4, '#f6c860');
            P.shape(g, 'M43 64Q43 56 48 57T54 64Z', '#8c3a2c');
            P.disc(g, 49, 55, 2.3, '#b87a4e');
            P.line(g, 'M52 60L56 57', '#b87a4e', 1.3);
            for (const [x, y, r] of [[95, 60, 1.6], [96, 52, 2.2], [93, 45, 1.5]]) P.disc(g, x, y, r, '#c8ecf0');
            P.fish(g, 82, 92, 0.6, '#f0a03c', '#fbe0a0', 0.2);
            P.fish(g, 16, 91, 0.6, '#e8604a', '#fbd0b0', -0.2);
            P.line(g, 'M62 100Q58 95 62 91T60 86M68 100Q71 95 67 91', '#3d8a5a', 1.8);
        },
    },
    {
        name: 'The Star over Bethlehem', ref: 'Matthew 2:9', size: 5, par: 26,
        story: 'The star went ahead of the Magi until it stopped over the place where the child was.',
        start: [2, 3, 4, 5, 10, 1, 8, 9, 14, 15, 6, 7, 0, 18, 20, 16, 11, 13, 12, 19, 21, 17, 22, 23, 24],
        paint(g) {
            const P = Paint;
            P.band(g, 0, 72, '#101a4a', '#27408c', '#4a6ab0', '#c88a9c');
            P.glow(g, 70, 22, 40, 'rgba(255,240,170,0.75)');
            P.shape(g, 'M68 24L72 24L76 66H64Z', 'rgba(255,244,190,0.55)');
            P.star(g, 70, 22, 17, '#fff3b8', 4);
            P.star(g, 70, 22, 8, '#fffdf0', 8);
            for (const [x, y, r] of [[9, 10, 3], [24, 20, 3.6], [40, 9, 3.4], [50, 30, 2.8], [12, 36, 3.4], [32, 38, 2.8], [92, 9, 3.4], [94, 38, 3], [90, 24, 2.4]]) P.star(g, x, y, r, '#dfe6ff');
            P.shape(g, 'M-2 62Q18 50 40 60T102 58V102H-2Z', '#5a4a78');
            // The town.
            for (const [x, y, w, h, c] of [[46, 58, 9, 12, '#9a7a6c'], [84, 54, 14, 18, '#a8846c'], [54, 62, 34, 22, '#d0a878'], [92, 64, 10, 14, '#7c5e5c']]) { g.fillStyle = c; g.fillRect(x, y, w, h); }
            P.disc(g, 90, 54, 5, '#c89c78');
            P.shape(g, 'M50 62L70 50L92 62Z', '#7a4a30');
            P.shape(g, 'M60 84V72Q70 62 80 72V84Z', '#fbd870');
            P.shape(g, 'M65 84L66 77Q68 73 71 77L73 84Z', '#2f5a94');
            P.disc(g, 68.4, 74, 2, '#b87a4e');
            P.shape(g, 'M73 80H80L78.6 84H74.4Z', '#8a5224');
            P.oval(g, 76.4, 79.4, 2.6, 1.3, '#fff');
            for (const [x, y] of [[49, 62], [57, 66], [86, 60], [95, 68]]) { g.fillStyle = '#fbd870'; g.fillRect(x, y, 2.6, 3.4); }
            P.shape(g, 'M-2 84Q40 74 102 84V102H-2Z', '#8a5a4c');
            P.shape(g, 'M-2 95Q50 86 102 95V102H-2Z', '#5c3a40');
            // The Magi on their camels.
            [[9, 77, '#c8372d', 0.78], [27, 78, '#3f8f56', 0.72], [43, 79, '#e0a030', 0.62]].forEach(([x, y, c, s]) => {
                g.save();
                g.translate(x, y);
                g.scale(s, s);
                P.line(g, 'M-5 3L-6 13M-2 3V13M3 3L3 13M6 3L7 13', '#b88450', 1.4);
                P.shape(g, 'M-8 3Q-8 -3 -3 -3Q0 -9 3 -3Q7 -3 8 0L11 -8L15 -8L15 -5L12 -4Q11 4 6 5H-6Z', '#d0a064');
                P.shape(g, 'M-4 0L-3 -10Q0 -13 3 -10L4 0Z', c);
                P.disc(g, 0, -13.4, 2.3, '#a86f49');
                P.shape(g, 'M-2.6 -14L-2.4 -18L-1 -16L0 -18.6L1 -16L2.4 -18L2.6 -14Z', '#fbd860');
                g.restore();
            });
        },
    },
    {
        name: 'A Net Full of Fish', ref: 'Luke 5:6', size: 5, par: 34,
        story: 'At Jesus’ word they let down the nets, and caught so many fish that the nets began to break.',
        start: [6, 1, 2, 3, 10, 11, 0, 18, 5, 4, 12, 7, 9, 8, 13, 21, 17, 23, 14, 15, 22, 16, 19, 24, 20],
        paint(g) {
            const P = Paint;
            P.band(g, 0, 36, '#f4a870', '#fbdca0', '#fbf0d0');
            P.glow(g, 18, 22, 26, 'rgba(255,250,210,0.9)');
            P.disc(g, 18, 22, 8, '#fff6c8');
            P.shape(g, 'M-2 36L14 28L30 34L52 22L74 33L90 24L102 30V42H-2Z', '#7c84a8');
            P.shape(g, 'M52 36L78 30L102 35V42H52Z', '#7a9a68');
            P.band(g, 38, 100, '#5cb0b8', '#2a7ca0', '#17486e');
            P.line(g, 'M50 48V4', '#5e3a1f', 2);
            P.shape(g, 'M52 5Q76 18 74 38L52 42Z', '#f3ead2');
            P.shape(g, 'M52 14Q64 18 70 24L73 31Q62 26 52 26Z', '#c8503a');
            P.shape(g, 'M48 8L34 38L48 41Z', '#e0c898');
            for (const [x, c, h] of [[34, '#2f5a94', '#3a2318'], [62, '#8a4a78', '#6a4a2a'], [80, '#3f8f56', '#2a1a14']]) {
                P.shape(g, `M${x - 5} 54Q${x - 5} 42 ${x} 42T${x + 5} 54Z`, c);
                P.disc(g, x, 38.6, 3.4, '#b87a4e');
                P.shape(g, `M${x - 3.8} 39Q${x - 3} 33.6 ${x} 33.8T${x + 3.8} 39L${x} 36.6Z`, h);
            }
            P.line(g, 'M38 46L30 54M58 46L50 54', '#b87a4e', 2);
            P.shape(g, 'M14 48Q50 57 94 46Q90 65 76 66H34Q20 65 14 48Z', '#8a4f25');
            P.line(g, 'M18 55Q52 62 90 53', '#c98d4d', 1.8);
            P.line(g, 'M25 61Q54 66 84 60', '#5e3214', 1.3);
            for (const [x, y, w] of [[6, 47, 8], [90, 70, 14], [86, 82, 14], [92, 93, 10]]) P.line(g, `M${x - w / 2} ${y}q${w / 4} -2 ${w / 2} 0t${w / 2} 0`, '#c0e8e8', 1.3);
            g.save();
            const net = new Path2D('M12 58Q4 78 18 92Q44 102 68 92Q80 78 70 60Z');
            g.clip(net);
            g.fillStyle = 'rgba(10,40,70,0.35)';
            g.fillRect(0, 50, 100, 50);
            [[20, 70, '#f0a03c', 0.2], [38, 71, '#e8604a', -0.3], [58, 70, '#f3d060', 0.4], [28, 82, '#c8d8e0', -0.2], [48, 82, '#f0a03c', 3.3],
                [66, 82, '#e88a8a', -0.5], [38, 92, '#f3d060', 0.1], [18, 90, '#e8604a', 2.9], [58, 92, '#c8d8e0', 0.2]].forEach(([x, y, c, a]) => P.fish(g, x, y, 0.85, c, '#fff4dc', a));
            for (let i = -10; i < 20; i++) P.line(g, `M${i * 8} 50l50 50M${i * 8} 50l-50 50`, 'rgba(240,226,190,0.55)', 0.7);
            g.restore();
            g.strokeStyle = '#f0e2be';
            g.lineWidth = 1.5;
            g.stroke(net);
        },
    },
    {
        name: 'Five Loaves and Two Fish', ref: 'John 6:9', size: 5, par: 42,
        story: 'A boy gave the little he had. Jesus gave thanks, and five thousand ate and had enough.',
        start: [2, 3, 5, 10, 9, 1, 12, 4, 7, 14, 6, 17, 8, 23, 0, 11, 22, 13, 18, 24, 16, 21, 20, 19, 15],
        paint(g) {
            const P = Paint;
            P.band(g, 0, 34, '#5aa4d4', '#c8e6ec');
            P.disc(g, 14, 13, 7, '#fbd860');
            for (const [x, y, r] of [[52, 10, 5], [60, 8, 6], [68, 11, 5]]) P.disc(g, x, y, r, '#fbfaf2');
            P.shape(g, 'M-2 34Q22 18 46 30T102 22V60H-2Z', '#8ab85a');
            // The crowd, sitting on the grass.
            const robes = ['#c8503a', '#2f5a94', '#f0d8a0', '#7a4a8a', '#3f7a5a', '#e09a3c', '#f4f0e4'];
            for (let row = 0; row < 3; row++) {
                for (let i = 0; i < 11; i++) {
                    const x = 3 + i * 9.6 + (row % 2) * 4;
                    const y = 34 + row * 7.5 - Math.sin(i * 0.7) * 2;
                    P.oval(g, x, y + 3.4, 3.4, 3.8, robes[(i * 3 + row * 2) % 7]);
                    P.disc(g, x, y - 1.4, 2, ['#a86f49', '#c78a5c', '#8a5638'][(i + row) % 3]);
                }
            }
            P.shape(g, 'M-2 60Q50 50 102 60V102H-2Z', '#4f8f42');
            for (const [x, y, c] of [[5, 66, '#f0d040'], [93, 66, '#fff'], [4, 94, '#e8604a'], [95, 95, '#f0d040'], [7, 80, '#fff'], [96, 80, '#e8604a']]) P.star(g, x, y, 2.6, c, 5);
            // The boy's basket, and his food on a striped cloth.
            P.line(g, 'M66 66Q78 44 90 66', '#6a4018', 2.4);
            P.shape(g, 'M64 64H92L88 80Q78 83 68 80Z', '#a86c30');
            for (let i = 0; i < 4; i++) P.line(g, `M${69 + i * 6} 66L${70 + i * 5.2} 79`, '#6a4018', 1.2);
            P.line(g, 'M65 71H91M66 76H89', '#d8a860', 1.2);
            P.shape(g, 'M12 68L62 66L90 94L6 97Z', '#f4eee0');
            P.shape(g, 'M12 68L62 66L65 69L11 71.4Z', '#2f5a94');
            P.shape(g, 'M7.2 92.6L85.6 89.6L90 94L6 97Z', '#c8372d');
            [[22, 76, 8, '#c87a30'], [39, 74, 8, '#d88c3c'], [56, 74, 7, '#c07028'], [19, 87, 8.4, '#d88c3c'], [36, 86, 8.4, '#b86a28']].forEach(([x, y, r, c]) => {
                P.oval(g, x, y + 1.4, r, r * 0.66, '#7a4418');
                P.oval(g, x, y, r, r * 0.64, c);
                P.line(g, `M${x - r * 0.5} ${y}H${x + r * 0.5}M${x} ${y - r * 0.32}V${y + r * 0.32}`, '#f4d090', 1.2);
            });
            P.fish(g, 63, 82, 0.95, '#4a84ac', '#d4e8f0', -0.1);
            P.fish(g, 68, 91, 0.95, '#2f6490', '#c0dcea', 0.05);
        },
    },
];

/** The same scatter of numbers every time, so a picture never shimmers. */
function scatter(seed) {
    let s = seed;
    return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

const STONES = 96;  // mosaic stones along each side; shared evenly by 3 and 4
const BORDER = 4;   // how many of them the border takes

/** Paints picture `n` (1 to 12) as a mosaic on a new canvas `px` pixels wide. */
function paintScene(n, px) {
    const fine = document.createElement('canvas');
    fine.width = fine.height = STONES * 4;
    let g = fine.getContext('2d');
    const inset = (BORDER / STONES) * fine.width;
    g.translate(inset, inset);
    g.scale((fine.width - inset * 2) / 100, (fine.width - inset * 2) / 100);
    g.beginPath();
    g.rect(0, 0, 100, 100);
    g.clip();
    SCENES[n - 1].paint(g);

    const small = document.createElement('canvas');
    small.width = small.height = STONES;
    g = small.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(fine, 0, 0, STONES, STONES);
    const colour = g.getImageData(0, 0, STONES, STONES).data;

    const out = document.createElement('canvas');
    out.width = out.height = px;
    g = out.getContext('2d');
    g.fillStyle = '#5c5046'; // the mortar
    g.fillRect(0, 0, px, px);
    const rnd = scatter(n * 7919);
    const s = px / STONES;
    for (let y = 0; y < STONES; y++) {
        for (let x = 0; x < STONES; x++) {
            const at = (y * STONES + x) * 4;
            let rgb = [colour[at], colour[at + 1], colour[at + 2]];
            const edge = Math.min(x, y, STONES - 1 - x, STONES - 1 - y);
            if (edge < BORDER) {
                const along = edge === x || edge === STONES - 1 - x ? y : x;
                if (edge === 0 || edge === BORDER - 1) rgb = [122, 46, 38];
                else rgb = (along + edge) % 6 < 3 ? [238, 220, 176] : [58, 88, 122];
            }
            const shade = (rnd() - 0.5) * 26;
            const [r, gr, b] = rgb.map(v => Math.max(0, Math.min(255, Math.round(v + shade))));
            g.fillStyle = `rgb(${r},${gr},${b})`;
            const gap = s * 0.05;
            const j = s * 0.08;
            g.fillRect(x * s + gap / 2 + rnd() * j, y * s + gap / 2 + rnd() * j, s - gap - j, s - gap - j);
        }
    }
    return out;
}
