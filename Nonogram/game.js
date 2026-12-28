(() => {
    'use strict';

    // ---------------------------------------------------------------------
    // The course: twelve pictures from Scripture, easiest first.
    // '#' = filled, anything else = empty. Each picture is a square block of
    // equal-length rows, and each has exactly one solution for its clues
    // (the test suite counts them).
    // ---------------------------------------------------------------------
    const PUZZLES = [
        {
            name: 'Lamp',
            ref: 'Psalm 119:105',
            verse: 'Your word is a lamp to my feet and a light to my path.',
            rows: [
                '..#..',
                '.#.#.',
                '..#..',
                '.###.',
                '#####',
            ],
        },
        {
            name: 'Cross',
            ref: '1 Corinthians 1:18',
            verse: 'The word of the cross … is the power of God.',
            rows: [
                '..#..',
                '..#..',
                '#####',
                '..#..',
                '..#..',
            ],
        },
        {
            name: 'Star',
            ref: 'Matthew 2:10',
            verse: 'When they saw the star, they rejoiced exceedingly with great joy.',
            rows: [
                '..#..',
                '.###.',
                '#####',
                '.###.',
                '#.#.#',
            ],
        },
        {
            name: 'Fish',
            ref: 'Matthew 4:19',
            verse: 'Follow me, and I will make you fishers of men.',
            rows: [
                '..........',
                '#....###..',
                '##..#####.',
                '###.######',
                '##########',
                '###.######',
                '##..#####.',
                '#....###..',
                '..........',
                '..........',
            ],
        },
        {
            name: 'Dove',
            ref: 'Genesis 8:11',
            verse: 'The dove came back to him in the evening, and behold, in her mouth was a freshly plucked olive leaf.',
            rows: [
                '..........',
                '..###.....',
                '.#####....',
                '#######...',
                '.########.',
                '..#######.',
                '...######.',
                '....###...',
                '...#..#...',
                '..........',
            ],
        },
        {
            name: 'New Heart',
            ref: 'Ezekiel 36:26',
            verse: 'I will give you a new heart, and a new spirit I will put within you.',
            rows: [
                '.##....##.',
                '##########',
                '##########',
                '##########',
                '.########.',
                '..######..',
                '...####...',
                '....##....',
                '..........',
                '..........',
            ],
        },
        {
            name: 'Crown',
            ref: '2 Timothy 4:8',
            verse: 'There is laid up for me the crown of righteousness.',
            rows: [
                '..........',
                '#...##...#',
                '#...##...#',
                '##.####.##',
                '##########',
                '##########',
                '#.#.##.#.#',
                '##########',
                '..........',
                '..........',
            ],
        },
        {
            name: 'Harp',
            ref: 'Psalm 33:2',
            verse: 'Give thanks to the Lord with the lyre; make melody to him with the harp of ten strings.',
            rows: [
                '..####....',
                '.#....#...',
                '#..##..#..',
                '#.#..#.#..',
                '#.#..#.#..',
                '#.#..#.#..',
                '.#.##.#...',
                '..####....',
                '...##.....',
                '..........',
            ],
        },
        {
            name: 'Lost Sheep',
            ref: 'Luke 15:4',
            verse: 'Does he not leave the ninety-nine … and go after the one that is lost, until he finds it?',
            rows: [
                '..........',
                '..####....',
                '.######.#.',
                '##########',
                '########.#',
                '.######...',
                '.#.##.#...',
                '.#.##.#...',
                '..........',
                '..........',
            ],
        },
        {
            name: 'Anchor',
            ref: 'Hebrews 6:19',
            verse: 'We have this as a sure and steadfast anchor of the soul.',
            rows: [
                '....##....',
                '...####...',
                '....##....',
                '.########.',
                '....##....',
                '#...##...#',
                '#...##...#',
                '##..##..##',
                '.########.',
                '...####...',
            ],
        },
        {
            name: 'The Ark',
            ref: 'Genesis 6:14',
            verse: 'Make yourself an ark of gopher wood.',
            rows: [
                '...............',
                '.....#####.....',
                '....#######....',
                '....##...##....',
                '....#######....',
                '...............',
                '###############',
                '###############',
                '.#############.',
                '.#############.',
                '..###########..',
                '...#########...',
                '....#######....',
                '.....#####.....',
                '...............',
            ],
        },
        {
            name: 'Rainbow',
            ref: 'Genesis 9:13',
            verse: 'I have set my bow in the cloud, and it shall be a sign of the covenant between me and the earth.',
            rows: [
                '...............',
                '..###########..',
                '####.......####',
                '...............',
                '...#########...',
                '#####.....#####',
                '#.............#',
                '....#######....',
                '.#####...#####.',
                '##...........##',
                '...............',
                '...............',
                '...............',
                '###############',
                '###############',
            ],
        },
    ];

    const STORE_KEY = 'nonogram.solved';

    // ---------------------------------------------------------------------
    // Geometry. CELL and the two gutters are recomputed by fitBoard() from
    // the room the window has; nothing here is a fixed pixel size.
    // ---------------------------------------------------------------------
    const MIN_CELL = 12;
    const MAX_CELL = 64;
    // A stacked column-clue number takes this much of a cell, vertically.
    const CLUE_ROW = 0.58;
    // Conservative widths, as a fraction of a cell, for a clue drawn at
    // CLUE_FONT_SCALE × CELL: one digit, and the space between two numbers.
    const CLUE_FONT_SCALE = 0.44;
    const DIGIT_W = 0.30;
    const SPACE_W = 0.16;
    const GUTTER_PAD = 0.35;

    let CELL = 32;
    let ORIGIN_X = 104;
    let ORIGIN_Y = 104;

    // ---------------------------------------------------------------------
    // Pure helper: run-length clue for a boolean line ([0] when empty).
    // ---------------------------------------------------------------------
    function lineClue(bools) {
        const runs = [];
        let count = 0;
        for (const b of bools) {
            if (b) {
                count++;
            } else if (count > 0) {
                runs.push(count);
                count = 0;
            }
        }
        if (count > 0) runs.push(count);
        return runs.length ? runs : [0];
    }

    function arraysEqual(a, b) {
        if (a.length !== b.length) return false;
        for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
        return true;
    }

    function clueText(clue) {
        return clue.join(' ');
    }

    // ---------------------------------------------------------------------
    // Game object (state + logic). Exposed as window.game.
    // ---------------------------------------------------------------------
    const game = {
        CELL, ORIGIN_X, ORIGIN_Y,
        clueFont: '', clueStep: 0,
        COLS: 0, ROWS: 0,
        grid: [], solution: [], rowClues: [], colClues: [],
        state: 'ready', puzzleIndex: 0, custom: false, solved: [],
        lineClue,
        toggleFill, toggleMark, setCell,
        isSolved, mistakes, reset,
        loadPuzzle, loadBuiltin, next, prev, start, fitBoard,
    };

    function column(x) {
        const col = [];
        for (let y = 0; y < game.ROWS; y++) col.push(!!game.solution[y][x]);
        return col;
    }

    /** Loads a picture given as '#'/'.' rows. The deterministic entry point. */
    function loadPuzzle(rows, builtin) {
        game.custom = !builtin;
        game.ROWS = rows.length;
        game.COLS = rows[0].length;
        game.solution = rows.map((r) => r.split('').map((c) => c === '#'));
        game.rowClues = game.solution.map((row) => lineClue(row));
        game.colClues = [];
        for (let x = 0; x < game.COLS; x++) game.colClues.push(lineClue(column(x)));
        game.grid = Array.from({ length: game.ROWS },
            () => Array(game.COLS).fill(0));
        game.state = 'playing';
        cursor = { x: 0, y: 0 };
        hideOverlay();
        fitBoard();
        syncHud();
        render();
    }

    /** Loads built-in puzzle `i`, wrapping around the twelve. */
    function loadBuiltin(i) {
        game.puzzleIndex = ((i % PUZZLES.length) + PUZZLES.length) % PUZZLES.length;
        loadPuzzle(PUZZLES[game.puzzleIndex].rows, true);
    }

    function next() { loadBuiltin(game.puzzleIndex + 1); }
    function prev() { loadBuiltin(game.puzzleIndex - 1); }

    function inBounds(x, y) {
        return x >= 0 && x < game.COLS && y >= 0 && y < game.ROWS;
    }

    function setCell(x, y, s) {
        if (!inBounds(x, y)) return false;
        game.grid[y][x] = s;
        afterChange();
        return true;
    }

    function toggleFill(x, y) {
        if (!inBounds(x, y)) return false;
        game.grid[y][x] = game.grid[y][x] === 1 ? 0 : 1;
        afterChange();
        return true;
    }

    function toggleMark(x, y) {
        if (!inBounds(x, y)) return false;
        game.grid[y][x] = game.grid[y][x] === 2 ? 0 : 2;
        afterChange();
        return true;
    }

    function afterChange() {
        syncHud();
        render();
        if (game.state === 'playing' && isSolved()) win();
    }

    function isSolved() {
        for (let y = 0; y < game.ROWS; y++) {
            const filled = game.grid[y].map((c) => c === 1);
            if (!arraysEqual(lineClue(filled), game.rowClues[y])) return false;
        }
        for (let x = 0; x < game.COLS; x++) {
            const filled = [];
            for (let y = 0; y < game.ROWS; y++) filled.push(game.grid[y][x] === 1);
            if (!arraysEqual(lineClue(filled), game.colClues[x])) return false;
        }
        return true;
    }

    function mistakes() {
        let n = 0;
        for (let y = 0; y < game.ROWS; y++) {
            for (let x = 0; x < game.COLS; x++) {
                if (game.grid[y][x] === 1 && !game.solution[y][x]) n++;
            }
        }
        return n;
    }

    function reset() {
        game.grid = Array.from({ length: game.ROWS },
            () => Array(game.COLS).fill(0));
        game.state = 'playing';
        hideOverlay();
        syncHud();
        render();
    }

    function win() {
        game.state = 'won';
        const p = game.custom ? null : PUZZLES[game.puzzleIndex];
        if (p) recordSolved(p.name);
        syncHud();
        render();
        if (p) {
            showOverlay('Solved!', 'You revealed the <strong>' + p.name + '</strong>.',
                '\u201C' + p.verse + '\u201D \u2014 ' + p.ref, 'won');
        } else {
            showOverlay('Solved!', 'Every clue is satisfied.', '', 'won');
        }
    }

    function start() {
        if (game.state === 'won') reset();
        game.state = 'playing';
        hideOverlay();
        syncHud();
        render();
    }

    // ---------------------------------------------------------------------
    // Progress: which pictures have been solved (kept per browser).
    // ---------------------------------------------------------------------
    function loadProgress() {
        try {
            const raw = localStorage.getItem(STORE_KEY);
            const list = raw ? JSON.parse(raw) : [];
            if (Array.isArray(list)) {
                const names = PUZZLES.map((p) => p.name);
                game.solved = list.filter((n) => names.includes(n));
            }
        } catch (e) { /* private mode, or nothing stored */ }
    }

    function recordSolved(name) {
        if (game.solved.includes(name)) return;
        game.solved.push(name);
        try { localStorage.setItem(STORE_KEY, JSON.stringify(game.solved)); } catch (e) { /* private mode */ }
        buildPicker();
    }

    // ---------------------------------------------------------------------
    // Layout: the biggest board that fits the window, gutters included.
    // ---------------------------------------------------------------------
    const canvas = document.getElementById('canvas');
    const ctx = canvas.getContext('2d');
    const wrapper = document.getElementById('canvas-wrapper');
    const containerEl = document.getElementById('container');
    const rotateHint = document.getElementById('rotate-hint');
    let cursor = { x: 0, y: 0 };

    function px(v) { return parseFloat(v) || 0; }

    /** Width the row-clue gutter needs, in cells. */
    function rowGutterUnits() {
        let widest = 0;
        for (const clue of game.rowClues) {
            const digits = clue.reduce((t, n) => t + String(n).length, 0);
            widest = Math.max(widest, digits * DIGIT_W + (clue.length - 1) * SPACE_W);
        }
        return widest + GUTTER_PAD;
    }

    /** Height the column-clue gutter needs, in cells. */
    function colGutterUnits() {
        let deepest = 0;
        for (const clue of game.colClues) deepest = Math.max(deepest, clue.length);
        return deepest * CLUE_ROW + GUTTER_PAD;
    }

    function sizeCanvas(w, h) {
        if (canvas.width !== w) canvas.width = w;
        if (canvas.height !== h) canvas.height = h;
        // The CSS size is the pixel size, so a click maps straight onto a cell.
        canvas.style.width = w + 'px';
        canvas.style.height = h + 'px';
    }

    /**
     * Picks the largest whole-pixel cell for which the clue gutters plus the
     * grid still fit the window both ways, and resizes the canvas to match.
     * Everything that is not the board — body and container padding, the
     * heading, HUD, picker, buttons, hints and the room the shared touch bar
     * reserves — is measured, not guessed.
     */
    function fitBoard() {
        if (!game.COLS) return;
        // Decided before anything is measured: the hint takes up room of its
        // own, so toggling it after measuring would leave the board too tall.
        const touch = !!(window.TouchControls && window.TouchControls.enabled);
        rotateHint.hidden = !(touch && game.ROWS >= 10
            && window.innerWidth > window.innerHeight);

        const bodyStyle = getComputedStyle(document.body);
        const contStyle = getComputedStyle(containerEl);
        const border = 4; // the wrapper's 2px frame on each side

        const availW = window.innerWidth
            - px(bodyStyle.paddingLeft) - px(bodyStyle.paddingRight)
            - px(contStyle.paddingLeft) - px(contStyle.paddingRight)
            - border - 2; // slack for rounding

        // Everything in the page except the board itself. Measured, so it
        // stays right whatever the touch layer adds below.
        const chromeH = containerEl.offsetHeight - wrapper.offsetHeight
            + px(bodyStyle.paddingTop) + px(bodyStyle.paddingBottom);
        const availH = window.innerHeight - chromeH - border - 4;

        const gx = rowGutterUnits();
        const gy = colGutterUnits();
        const fitted = Math.floor(Math.min(
            availW / (game.COLS + gx),
            availH / (game.ROWS + gy)));
        const cell = Math.max(MIN_CELL, Math.min(MAX_CELL, fitted || MIN_CELL));

        CELL = cell;
        ORIGIN_X = Math.ceil(gx * cell);
        ORIGIN_Y = Math.ceil(gy * cell);
        game.CELL = CELL;
        game.ORIGIN_X = ORIGIN_X;
        game.ORIGIN_Y = ORIGIN_Y;
        game.clueStep = CLUE_ROW * CELL;
        game.clueFont = Math.max(8, Math.round(CELL * CLUE_FONT_SCALE)) +
            'px "Segoe UI", sans-serif';

        sizeCanvas(ORIGIN_X + game.COLS * CELL, ORIGIN_Y + game.ROWS * CELL);
        render();
    }

    // ---------------------------------------------------------------------
    // Rendering
    // ---------------------------------------------------------------------
    function render() {
        if (!game.grid.length) return;
        const W = canvas.width, H = canvas.height;
        const heavy = game.COLS > 5 ? 5 : game.COLS;
        ctx.clearRect(0, 0, W, H);

        // Gutter backgrounds.
        ctx.fillStyle = '#221c3a';
        ctx.fillRect(0, 0, W, ORIGIN_Y);
        ctx.fillRect(0, 0, ORIGIN_X, H);

        // Clue text.
        ctx.fillStyle = '#d8ccf5';
        ctx.font = game.clueFont;
        ctx.textBaseline = 'middle';
        // Row clues: one line, right-aligned in the left gutter.
        ctx.textAlign = 'right';
        for (let y = 0; y < game.ROWS; y++) {
            const cy = ORIGIN_Y + y * CELL + CELL / 2;
            ctx.fillText(clueText(game.rowClues[y]), ORIGIN_X - CELL * 0.18, cy);
        }
        // Column clues: stacked, bottom-aligned in the top gutter.
        ctx.textAlign = 'center';
        for (let x = 0; x < game.COLS; x++) {
            const clue = game.colClues[x];
            const cx = ORIGIN_X + x * CELL + CELL / 2;
            for (let i = 0; i < clue.length; i++) {
                const cy = ORIGIN_Y - CELL * 0.3
                    - (clue.length - 1 - i) * game.clueStep;
                ctx.fillText(String(clue[i]), cx, cy);
            }
        }

        // Cells.
        const inset = Math.max(1, Math.round(CELL * 0.07));
        const xInset = Math.max(2, Math.round(CELL * 0.28));
        for (let y = 0; y < game.ROWS; y++) {
            for (let x = 0; x < game.COLS; x++) {
                const pxx = ORIGIN_X + x * CELL;
                const pyy = ORIGIN_Y + y * CELL;
                const s = game.grid[y][x];
                ctx.fillStyle = (x + y) % 2 === 0 ? '#241f3d' : '#201b36';
                ctx.fillRect(pxx, pyy, CELL, CELL);
                if (s === 1) {
                    ctx.fillStyle = game.state === 'won' ? '#ffd76a' : '#c9a6ff';
                    ctx.fillRect(pxx + inset, pyy + inset, CELL - inset * 2, CELL - inset * 2);
                } else if (s === 2) {
                    ctx.strokeStyle = '#8a7ba8';
                    ctx.lineWidth = Math.max(1.5, CELL * 0.08);
                    ctx.beginPath();
                    ctx.moveTo(pxx + xInset, pyy + xInset);
                    ctx.lineTo(pxx + CELL - xInset, pyy + CELL - xInset);
                    ctx.moveTo(pxx + CELL - xInset, pyy + xInset);
                    ctx.lineTo(pxx + xInset, pyy + CELL - xInset);
                    ctx.stroke();
                }
            }
        }

        // Grid lines (heavier every five cells).
        for (let x = 0; x <= game.COLS; x++) {
            ctx.strokeStyle = x % heavy === 0 ? '#5a4d85' : '#332b52';
            ctx.lineWidth = x % heavy === 0 ? 2 : 1;
            const pxx = ORIGIN_X + x * CELL + 0.5;
            ctx.beginPath();
            ctx.moveTo(pxx, ORIGIN_Y);
            ctx.lineTo(pxx, ORIGIN_Y + game.ROWS * CELL);
            ctx.stroke();
        }
        for (let y = 0; y <= game.ROWS; y++) {
            ctx.strokeStyle = y % heavy === 0 ? '#5a4d85' : '#332b52';
            ctx.lineWidth = y % heavy === 0 ? 2 : 1;
            const pyy = ORIGIN_Y + y * CELL + 0.5;
            ctx.beginPath();
            ctx.moveTo(ORIGIN_X, pyy);
            ctx.lineTo(ORIGIN_X + game.COLS * CELL, pyy);
            ctx.stroke();
        }

        // Cursor.
        if (game.state === 'playing' && inBounds(cursor.x, cursor.y)) {
            ctx.strokeStyle = '#ffd76a';
            ctx.lineWidth = Math.max(2, Math.round(CELL * 0.09));
            ctx.strokeRect(ORIGIN_X + cursor.x * CELL + 1.5,
                ORIGIN_Y + cursor.y * CELL + 1.5, CELL - 3, CELL - 3);
        }
    }

    // ---------------------------------------------------------------------
    // HUD, picker & overlay
    // ---------------------------------------------------------------------
    const $name = document.getElementById('puzzle-name');
    const $level = document.getElementById('level');
    const $levelTotal = document.getElementById('level-total');
    const $solvedCount = document.getElementById('solved-count');
    const $solvedTotal = document.getElementById('solved-total');
    const $mistakes = document.getElementById('mistakes');
    const $status = document.getElementById('status');
    const $pick = document.getElementById('puzzle-pick');
    const $overlay = document.getElementById('overlay');
    const $overlayTitle = document.getElementById('overlay-title');
    const $overlaySub = document.getElementById('overlay-sub');
    const $overlayVerse = document.getElementById('overlay-verse');
    const $btnStart = document.getElementById('btn-start');
    const $btnNextPuzzle = document.getElementById('btn-next-puzzle');

    function buildPicker() {
        const want = PUZZLES.map((p, i) => {
            const tick = game.solved.includes(p.name) ? ' \u2713' : '';
            return `${i + 1}. ${p.name} (${p.rows.length}\u00D7${p.rows.length})${tick}`;
        });
        if ($pick.options.length !== PUZZLES.length) {
            $pick.innerHTML = '';
            want.forEach((label, i) => {
                const o = document.createElement('option');
                o.value = String(i);
                o.textContent = label;
                $pick.appendChild(o);
            });
        } else {
            want.forEach((label, i) => {
                if ($pick.options[i].textContent !== label) $pick.options[i].textContent = label;
            });
        }
        $pick.value = String(game.puzzleIndex);
    }

    function syncHud() {
        const p = PUZZLES[game.puzzleIndex];
        $name.textContent = game.custom ? 'Custom' : (p ? p.name : '\u2013');
        $level.textContent = String(game.puzzleIndex + 1);
        $levelTotal.textContent = String(PUZZLES.length);
        $solvedCount.textContent = String(game.solved.length);
        $solvedTotal.textContent = String(PUZZLES.length);
        $mistakes.textContent = String(mistakes());
        const label = { ready: 'Ready', playing: 'Solving', won: 'Solved!' };
        $status.textContent = label[game.state] || game.state;
        if ($pick.value !== String(game.puzzleIndex)) $pick.value = String(game.puzzleIndex);
    }

    function showOverlay(title, sub, verse, kind) {
        $overlayTitle.textContent = title;
        $overlaySub.innerHTML = sub;
        $overlayVerse.innerHTML = verse || '';
        $overlayVerse.hidden = !verse;
        $btnStart.hidden = kind === 'won';
        $btnNextPuzzle.hidden = kind !== 'won';
        $overlay.classList.add('visible');
    }

    function hideOverlay() {
        $overlay.classList.remove('visible');
    }

    // ---------------------------------------------------------------------
    // Input
    // ---------------------------------------------------------------------
    function cellAt(clientX, clientY) {
        const rect = canvas.getBoundingClientRect();
        const x = Math.floor((clientX - rect.left - ORIGIN_X) / CELL);
        const y = Math.floor((clientY - rect.top - ORIGIN_Y) / CELL);
        return { x, y };
    }

    // A mouse press paints: the first cell decides the state, and every cell
    // the pointer crosses while the button is held takes it too. Touch is left
    // to the shared layer (tap fills, hold marks), so a drag can still scroll.
    let paint = null;             // { value, last } while a mouse button is held
    let mouseHandled = false;      // the click after a mouse press is not a tap
    let skipContextMenu = false;   // a mouse right-press already marked a cell

    function paintCell(x, y) {
        if (!inBounds(x, y) || !paint) return;
        cursor = { x, y };
        if (game.grid[y][x] === paint.value) return;
        setCell(x, y, paint.value);
    }

    /**
     * Paints every cell between the last one and (x, y). A pointer moves in
     * jumps — a quick drag across a row reports three or four positions, not
     * fifteen — so the cells in between are filled in rather than skipped.
     */
    function paintTo(x, y) {
        if (!paint) return;
        const from = paint.last;
        const steps = Math.max(Math.abs(x - from.x), Math.abs(y - from.y));
        for (let i = 1; i <= steps; i++) {
            paintCell(from.x + Math.round(((x - from.x) * i) / steps),
                from.y + Math.round(((y - from.y) * i) / steps));
        }
        if (inBounds(x, y)) paint.last = { x, y };
    }

    canvas.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'mouse') {
            // Clear anything a previous mouse press left set, so a flag can
            // never outlive its press and swallow a tap.
            skipContextMenu = false;
            mouseHandled = false;
            return;
        }
        mouseHandled = true;
        if (game.state === 'ready') start();
        if (game.state !== 'playing') return;
        const { x, y } = cellAt(e.clientX, e.clientY);
        if (!inBounds(x, y)) return;
        const right = e.button === 2;
        if (right) skipContextMenu = true;
        const current = game.grid[y][x];
        const want = right ? (current === 2 ? 0 : 2) : (current === 1 ? 0 : 1);
        paint = { value: want, last: { x, y } };
        cursor = { x, y };
        setCell(x, y, want);
        if (canvas.setPointerCapture) {
            try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        }
    });

    canvas.addEventListener('pointermove', (e) => {
        if (!paint || e.pointerType !== 'mouse' || e.buttons === 0) return;
        const { x, y } = cellAt(e.clientX, e.clientY);
        paintTo(x, y);
    });

    const endPaint = () => { paint = null; };
    canvas.addEventListener('pointerup', endPaint);
    canvas.addEventListener('pointercancel', endPaint);
    window.addEventListener('pointerup', endPaint);

    // A tap on a touch screen arrives as a click (the shared touch layer
    // suppresses the click that follows a long press, so a hold only marks).
    // A synthesised tap can arrive without useful coordinates, so the cell the
    // finger went down on is remembered and used instead.
    let lastTap = { x: -1, y: -1 };

    canvas.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse') return;
        lastTap = cellAt(e.clientX, e.clientY);
    });

    canvas.addEventListener('click', (e) => {
        if (mouseHandled) { mouseHandled = false; return; }
        if (game.state === 'ready') start();
        if (game.state !== 'playing') return;
        const here = cellAt(e.clientX, e.clientY);
        const { x, y } = inBounds(here.x, here.y) ? here : lastTap;
        if (inBounds(x, y)) { cursor = { x, y }; toggleFill(x, y); }
    });

    canvas.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        if (skipContextMenu) { skipContextMenu = false; return; }
        if (game.state === 'ready') start();
        if (game.state !== 'playing') return;
        const { x, y } = cellAt(e.clientX, e.clientY);
        if (inBounds(x, y)) { cursor = { x, y }; toggleMark(x, y); }
    });

    window.addEventListener('keydown', (e) => {
        const k = e.key.toLowerCase();
        if (k === 'r') { reset(); return; }
        if (k === 'n') { next(); return; }
        if (k === 'p') { prev(); return; }
        if (game.state !== 'playing') return;

        if (k === 'arrowleft' || k === 'a') { cursor.x = Math.max(0, cursor.x - 1); render(); e.preventDefault(); }
        else if (k === 'arrowright' || k === 'd') { cursor.x = Math.min(game.COLS - 1, cursor.x + 1); render(); e.preventDefault(); }
        else if (k === 'arrowup' || k === 'w') { cursor.y = Math.max(0, cursor.y - 1); render(); e.preventDefault(); }
        else if (k === 'arrowdown' || k === 's') { cursor.y = Math.min(game.ROWS - 1, cursor.y + 1); render(); e.preventDefault(); }
        else if (k === 'f' || k === ' ') { toggleFill(cursor.x, cursor.y); e.preventDefault(); }
        else if (k === 'x') { toggleMark(cursor.x, cursor.y); e.preventDefault(); }
    });

    $btnStart.addEventListener('click', start);
    $btnNextPuzzle.addEventListener('click', next);
    document.getElementById('btn-reset').addEventListener('click', reset);
    document.getElementById('btn-next').addEventListener('click', next);
    document.getElementById('btn-prev').addEventListener('click', prev);
    $pick.addEventListener('change', () => { loadBuiltin(parseInt($pick.value, 10) || 0); });

    // ---------------------------------------------------------------------
    // Keep the board fitted to whatever room the page has.
    // ---------------------------------------------------------------------
    window.addEventListener('resize', fitBoard);
    window.addEventListener('orientationchange', () => setTimeout(fitBoard, 250));
    window.addEventListener('load', fitBoard);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', fitBoard);
    // The shared touch layer reserves room for its bar by setting the body's
    // padding; re-fit when it does (no resize event is fired for that).
    new MutationObserver(() => fitBoard())
        .observe(document.body, { attributes: true, attributeFilter: ['style'] });
    setTimeout(fitBoard, 150);
    setTimeout(fitBoard, 450);

    // ---------------------------------------------------------------------
    // Boot
    // ---------------------------------------------------------------------
    window.game = game;
    window.PUZZLES = PUZZLES;
    loadProgress();
    loadBuiltin(0);
    buildPicker();
    game.state = 'ready';   // the start overlay shows until the player begins
    syncHud();
    render();
    showOverlay('Nonogram',
        'Use the row &amp; column clues to fill the hidden picture. Left-click fills, right-click marks.',
        '\u201CYour word is a lamp to my feet and a light to my path.\u201D \u2014 Psalm 119:105',
        'ready');
})();
