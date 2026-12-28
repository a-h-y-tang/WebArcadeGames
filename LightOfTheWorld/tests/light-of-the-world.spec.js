const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;
const SAVE_KEY = 'lightoftheworld-progress';

// ---------------------------------------------------------------------------
// A second, separate copy of the rules, so the game is not marking its own
// work. Boards are arrays of rows of characters; rays are followed recursively.
// ---------------------------------------------------------------------------
const STEP = { '>': [1, 0], '<': [-1, 0], '^': [0, -1], v: [0, 1] };
const GLASS = { r: 'r', g: 'g', b: 'b', y: 'rg', c: 'gb', m: 'rb' };
const STAND = { R: 'r', G: 'g', B: 'b', Y: 'rg', C: 'gb', M: 'rb', W: 'rgb' };

function litStands(rows) {
    const lit = new Set();
    const been = new Set();
    const bend = (ch, [dx, dy]) => ('/('.includes(ch) ? [-dy, -dx] : [dy, dx]);
    function ray(x, y, d, colour) {
        x += d[0]; y += d[1];
        const ch = rows[y] && rows[y][x];
        const id = [x, y, d, colour].join();
        if (!ch || been.has(id)) return;
        been.add(id);
        if (ch === '.') ray(x, y, d, colour);
        else if (ch === '/' || ch === '\\') ray(x, y, bend(ch, d), colour);
        else if (ch === '(' || ch === ')') { ray(x, y, d, colour); ray(x, y, bend(ch, d), colour); }
        else if (GLASS[ch]) {
            const kept = [...colour].filter(k => GLASS[ch].includes(k)).join('');
            if (kept) ray(x, y, d, kept);
        } else if (STAND[ch] === colour) lit.add(`${x},${y}`);
    }
    rows.forEach((row, y) => [...row].forEach((ch, x) => { if (STEP[ch]) ray(x, y, STEP[ch], 'rgb'); }));
    return lit;
}

const cells = (rows, chars) => rows.flatMap((row, y) =>
    [...row].flatMap((ch, x) => (chars.includes(ch) ? [[x, y]] : [])));

/** Every set of mirrors that solves the board when turned, shortest first. */
function answers(rows) {
    const mirrors = cells(rows, '/\\');
    const stands = cells(rows, 'RGBYCMW').length;
    const g = rows.map(r => [...r]);
    const out = [];
    for (let k = 0; k < 1 << mirrors.length; k++) {
        const turned = mirrors.filter((_, i) => k >> i & 1);
        for (const [x, y] of turned) g[y][x] = g[y][x] === '/' ? '\\' : '/';
        if (litStands(g).size === stands) out.push(turned);
        for (const [x, y] of turned) g[y][x] = g[y][x] === '/' ? '\\' : '/';
    }
    return out.sort((a, b) => a.length - b.length);
}

const pad = rows => [...rows, ...Array(6 - rows.length).fill('......')];
const getLevels = page => page.evaluate(() => LEVELS);
const begin = (page, n) => page.evaluate(n => startLevel(n), n);
const boardNow = page => page.evaluate(() => JSON.stringify(grid.map(r => r.map(c => c.orient || c.type))));

/** Centre of cell (x, y) in window coordinates. */
async function at(page, x, y) {
    return page.evaluate(([x, y]) => {
        const b = canvas.getBoundingClientRect();
        const p = cellCentre(x, y);
        return { x: b.left + p.x, y: b.top + p.y };
    }, [x, y]);
}
async function clickCell(page, x, y) {
    const p = await at(page, x, y);
    await page.mouse.click(p.x, p.y);
}
/** Solves the board in play through turn(), in the fewest turns. */
async function solveNow(page) {
    await page.evaluate(() => { for (const [x, y] of solveBoard(grid)) turn(x, y); });
}

test.beforeEach(async ({ page }) => { await page.goto(GAME_URL); });

test.describe('the start screen', () => {
    test('has its name, its verse and its rule', async ({ page }) => {
        await expect(page).toHaveTitle('Light of the World');
        await expect(page.locator('#overlay')).toBeVisible();
        await expect(page.locator('#overlay-title')).toHaveText('Light of the World');
        await expect(page.locator('#overlay-score')).toContainText('John 8:12');
        await expect(page.locator('#overlay-sub')).toContainText('mirror');
    });

    for (const key of ['Enter', 'Space']) {
        test(`${key} starts once and does not also turn a mirror`, async ({ page }) => {
            await page.keyboard.press(key);
            expect(await page.evaluate(() => [state, level, moves])).toEqual(['playing', 1, 0]);
        });
    }

    test('other keys and clicks beside the button do not start the game', async ({ page }) => {
        for (const k of ['Shift', 'r', 'n', 'ArrowUp']) await page.keyboard.press(k);
        await page.locator('#overlay-title').click();
        expect(await page.evaluate(() => state)).toBe('idle');
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => state)).toBe('playing');
    });
});

test.describe('the twelve boards', () => {
    test('each has a name, a reference, a verse and well-formed rows', async ({ page }) => {
        const levels = await getLevels(page);
        expect(levels).toHaveLength(12);
        expect(new Set(levels.map(l => l.name)).size).toBe(12);
        for (const l of levels) {
            expect(l.ref).toMatch(/\d+:\d+$/);
            expect(l.verse.length).toBeGreaterThan(10);
            expect(l.rows.length).toBeLessThanOrEqual(8); // cells stay finger-sized
            for (const r of l.rows) {
                expect(r).toMatch(/^[.#<>^v/\\()rgbycmRGBYCMW]+$/);
                expect(r.length).toBe(l.rows.length);
            }
        }
    });

    test('every par is the true fewest turns, by a separate search', async ({ page }) => {
        for (const l of await getLevels(page)) expect(answers(l.rows)[0].length, l.name).toBe(l.par);
    });

    test('there is one answer, apart from mirrors the light never needs', async ({ page }) => {
        for (const l of await getLevels(page)) {
            const all = answers(l.rows);
            const needed = all[0].map(String);
            const mirrors = cells(l.rows, '/\\').length;
            for (const a of all) expect(a.map(String), l.name).toEqual(expect.arrayContaining(needed));
            const idle = Math.log2(all.length);
            expect(Number.isInteger(idle), l.name).toBe(true);
            expect(idle, l.name).toBeLessThanOrEqual(1);
            expect(mirrors - idle).toBeGreaterThanOrEqual(l.par);
        }
    });

    test('after the first, turning every mirror is never the answer', async ({ page }) => {
        // In the old game it was the answer to all six levels.
        for (const l of (await getLevels(page)).slice(1)) {
            const mirrors = cells(l.rows, '/\\').length;
            expect(answers(l.rows).some(a => a.length === mirrors), l.name).toBe(false);
        }
    });

    test('par never falls, and every piece has a use in the answer', async ({ page }) => {
        const levels = await getLevels(page);
        levels.slice(1).forEach((l, i) => expect(l.par).toBeGreaterThanOrEqual(levels[i].par));
        for (const l of levels) {
            const g = l.rows.map(r => [...r]);
            for (const [x, y] of answers(l.rows)[0]) g[y][x] = g[y][x] === '/' ? '\\' : '/';
            const all = cells(l.rows, 'RGBYCMW').length;
            expect(litStands(g).size).toBe(all);
            for (const [x, y] of cells(l.rows, '()rgbycm')) {
                const was = g[y][x];
                g[y][x] = '#';
                expect(litStands(g).size, `${l.name}: ${was} at ${x},${y}`).toBeLessThan(all);
                g[y][x] = was;
            }
        }
    });

    test('the game agrees with the separate rules on hundreds of positions', async ({ page }) => {
        const got = await page.evaluate(() => LEVELS.map(l => {
            const g = parseBoard(l.rows);
            const mirrors = mirrorsOf(g);
            const out = [];
            for (let i = 0; i < 40; i++) {
                const k = (i * 37) % (1 << mirrors.length);
                const h = parseBoard(l.rows);
                mirrors.forEach(([x, y], j) => { if (k >> j & 1) h[y][x].orient = flip(h[y][x].orient); });
                const rows = h.map((r, y) => r.map((c, x) => (c.type === 'mirror' ? c.orient : l.rows[y][x])).join(''));
                out.push({ rows, lit: [...traceLight(h).lit.keys()].sort() });
            }
            return out;
        }).flat());
        expect(got).toHaveLength(480);
        for (const p of got) expect(p.lit).toEqual([...litStands(p.rows)].sort());
    });
});

test.describe('how the light travels', () => {
    const lights = {
        'white light lights a white stand': [['>....W'], 1],
        'white light does not light a red stand': [['>....R'], 0],
        'a wall stops it': [['>..#.W'], 0],
        'another lamp stops it': [['>..v.W'], 0],
        'red glass makes it red': [['>.r..R'], 1],
        'yellow then cyan glass leaves green': [['>.y.cG'], 1],
        'red then blue glass leaves nothing': [['>.r.bB'], 0],
        'a stand takes the light, so none goes past it': [['>..W.W'], 1],
        'a prism lets it through and turns it aside': [['>..)..W', '.......', '...W...'], 2],
        '/ turns right to up': [['...W..', '......', '>../..'], 1],
        '/ turns left to down': [['.../.<', '......', '...W..'], 1],
        '/ turns down to left': [['...v..', '......', 'W../..'], 1],
        '/ turns up to right': [['.../.W', '......', '...^..'], 1],
        '\\ turns right to down': [['>..\\..', '......', '...W..'], 1],
        '\\ turns left to up': [['...W..', '......', '...\\.<'], 1],
        '\\ turns down to right': [['...v..', '......', '...\\.W'], 1],
        '\\ turns up to left': [['W..\\..', '......', '...^..'], 1],
        'two lamps shine at once': [['>....W', 'W....<'], 2],
    };
    for (const [name, [rows, n]] of Object.entries(lights)) {
        test(name, async ({ page }) => {
            expect(await page.evaluate(r => traceLight(parseBoard(r)).lit.size, rows)).toBe(n);
        });
    }

    test('a ring of mirrors does not go on for ever', async ({ page }) => {
        const n = await page.evaluate(r => traceLight(parseBoard(r)).segs.length,
            pad(['>..(\\.', '......', '...\\/.']));
        expect(n).toBeGreaterThan(5);
        expect(n).toBeLessThan(60);
    });

    test('two colours along one line are drawn side by side', async ({ page }) => {
        // Red goes right and blue comes back along the same cells.
        const off = await page.evaluate(() => {
            const { segs } = traceLight(parseBoard(['>r....b<']));
            return segs.filter(s => Math.min(s.x, s.x + s.dx) === 3 && s.dy === 0).map(s => [s.color, s.lane]);
        });
        expect(off).toHaveLength(2);
        expect(off[0][1]).not.toBe(off[1][1]);
    });
});

test.describe('playing', () => {
    test('clicking each mirror on each board turns that mirror', async ({ page }) => {
        for (let n = 1; n <= 12; n++) {
            await begin(page, n);
            const mirrors = await page.evaluate(() => mirrorsOf(grid));
            for (const [x, y] of mirrors) {
                await begin(page, n);
                const was = await page.evaluate(([x, y]) => grid[y][x].orient, [x, y]);
                await clickCell(page, x, y);
                expect(await page.evaluate(([x, y]) => [grid[y][x].orient, moves], [x, y]))
                    .toEqual([was === '/' ? '\\' : '/', 1]);
            }
        }
    });

    test('clicking anything else does nothing', async ({ page }) => {
        await begin(page, 4);
        const g = await boardNow(page);
        const others = await page.evaluate(() => grid.flatMap((r, y) =>
            r.flatMap((c, x) => (c.type === 'mirror' ? [] : [[x, y]]))));
        for (const [x, y] of others.slice(0, 25)) await clickCell(page, x, y);
        expect(await boardNow(page)).toBe(g);
        expect(await page.evaluate(() => moves)).toBe(0);
    });

    test('nothing turns before the start or after the board is solved', async ({ page }) => {
        const tryAll = () => page.evaluate(() => {
            const a = JSON.stringify(grid);
            for (const [x, y] of mirrorsOf(grid)) turn(x, y);
            return a === JSON.stringify(grid);
        });
        expect(await tryAll()).toBe(true);
        await begin(page, 2);
        await solveNow(page);
        expect(await page.evaluate(() => state)).toBe('won');
        expect(await tryAll()).toBe(true);
    });

    test('the HUD keeps count', async ({ page }) => {
        await begin(page, 4);
        const l = (await getLevels(page))[3];
        await expect(page.locator('#level')).toHaveText('4 / 12');
        await expect(page.locator('#par')).toHaveText(String(l.par));
        await expect(page.locator('#board-name')).toContainText(l.name);
        await expect(page.locator('#lit')).toHaveText(`${litStands(l.rows).size} / 2`);
        await page.evaluate(() => turn(...mirrorsOf(grid)[0]));
        await expect(page.locator('#moves')).toHaveText('1');
    });

    test('arrows or WASD move a marker, Enter or Space turns', async ({ page }) => {
        await begin(page, 5);
        await page.keyboard.press('Enter'); // shows the marker first, on a mirror
        expect(await page.evaluate(() => [cursor.shown, grid[cursor.y][cursor.x].type, moves]))
            .toEqual([true, 'mirror', 0]);
        const goal = await page.evaluate(() => mirrorsOf(grid).at(-1));
        for (const [plus, minus, i] of [['ArrowRight', 'a', 0], ['s', 'ArrowUp', 1]]) {
            for (let k = 0; k < 8; k++) {
                const now = await page.evaluate(() => [cursor.x, cursor.y]);
                if (now[i] < goal[i]) await page.keyboard.press(plus);
                if (now[i] > goal[i]) await page.keyboard.press(minus);
            }
        }
        expect(await page.evaluate(() => [cursor.x, cursor.y])).toEqual(goal);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => moves)).toBe(1);
        for (let k = 0; k < 12; k++) await page.keyboard.press('ArrowLeft');
        expect(await page.evaluate(() => cursor.x)).toBe(0); // stays on the board
    });

    test('holding Enter does not rattle a mirror to and fro', async ({ page }) => {
        await begin(page, 5);
        await page.keyboard.press('Enter');
        for (let i = 0; i < 4; i++) await page.keyboard.down('Enter');
        await page.keyboard.up('Enter');
        expect(await page.evaluate(() => moves)).toBe(1);
    });

    test('Ctrl+R and the like are left to the browser', async ({ page }) => {
        await begin(page, 5);
        const r = await page.evaluate(() => {
            turn(...mirrorsOf(grid)[0]);
            const e = new KeyboardEvent('keydown', { key: 'r', ctrlKey: true, bubbles: true, cancelable: true });
            document.body.dispatchEvent(e);
            return [moves, e.defaultPrevented];
        });
        expect(r).toEqual([1, false]);
    });

    test('Enter after clicking a tool does not use the tool again', async ({ page }) => {
        await begin(page, 5);
        await page.evaluate(() => { const m = mirrorsOf(grid); turn(...m[0]); turn(...m[1]); });
        await page.locator('#btn-undo').click();
        await page.keyboard.press('Enter');
        expect(await page.evaluate(() => moves)).toBe(1);
    });

    test('undo takes back one turn at a time and gives it back', async ({ page }) => {
        await begin(page, 6);
        await expect(page.locator('#btn-undo')).toBeDisabled();
        const g0 = await boardNow(page);
        await page.evaluate(() => turn(...mirrorsOf(grid)[0]));
        const g1 = await boardNow(page);
        await page.evaluate(() => turn(...mirrorsOf(grid)[1]));
        await page.locator('#btn-undo').click();
        expect(await boardNow(page)).toBe(g1);
        await page.keyboard.press('u');
        expect(await boardNow(page)).toBe(g0);
        await page.keyboard.press('u');
        expect(await page.evaluate(() => moves)).toBe(0);
    });

    test('reset puts the board back', async ({ page }) => {
        await begin(page, 6);
        const g0 = await boardNow(page);
        await page.evaluate(() => { turn(...mirrorsOf(grid)[0]); turn(...mirrorsOf(grid)[2]); });
        await page.keyboard.press('r');
        expect(await boardNow(page)).toBe(g0);
        expect(await page.evaluate(() => moves)).toBe(0);
        await expect(page.locator('#btn-undo')).toBeDisabled();
    });

    test('following hints solves every board in par', async ({ page }) => {
        const r = await page.evaluate(() => LEVELS.map((l, i) => {
            startLevel(i + 1);
            for (let k = 0; k < 20 && state === 'playing'; k++) { showHint(); turn(...hint); }
            return [state, moves - l.par];
        }));
        for (const x of r) expect(x).toEqual(['won', 0]);
    });

    test('a hint still points the right way after a mistake', async ({ page }) => {
        await begin(page, 7);
        const l = (await getLevels(page))[6];
        const right = answers(l.rows)[0].map(String);
        const wrong = cells(l.rows, '/\\').find(m => !answers(l.rows).some(a => a.map(String).includes(String(m))));
        await page.evaluate(m => turn(...m), wrong);
        await page.locator('#btn-hint').click();
        const h = await page.evaluate(() => hint);
        expect([...right, String(wrong)]).toContain(String(h));
        expect(await page.evaluate(() => solveBoard(grid).length)).toBe(l.par + 1);
    });

    test('screen readers are told what each turn did', async ({ page }) => {
        await begin(page, 1);
        await page.evaluate(() => turn(...mirrorsOf(grid)[0]));
        await expect(page.locator('#announce')).toContainText('1 of 1');
    });
});

test.describe('finishing a board', () => {
    test('the lit board is seen before the overlay comes up', async ({ page }) => {
        await begin(page, 1);
        await solveNow(page);
        await expect(page.locator('#overlay')).toBeHidden();
        await expect(page.locator('#overlay-title')).toHaveText('Every lampstand is lit');
        await expect(page.locator('#overlay')).toBeVisible();
        await expect(page.locator('#overlay-sub')).toContainText('Genesis 1:3');
        await page.keyboard.press('Enter');
        expect(await page.evaluate(() => [state, level])).toEqual(['playing', 2]);
    });

    test('leaving early never brings the overlay up later', async ({ page }) => {
        await begin(page, 1);
        await solveNow(page);
        await begin(page, 2);
        await page.waitForTimeout(1500);
        await expect(page.locator('#overlay')).toBeHidden();
    });

    test('stars follow turns against par, and a hint costs the third', async ({ page }) => {
        expect(await page.evaluate(() => [
            starsFor(4, 4, false), starsFor(4, 4, true), starsFor(6, 4, false), starsFor(7, 4, false), starsFor(9, 4, true),
        ])).toEqual([3, 2, 2, 1, 1]);
        await begin(page, 3);
        await page.evaluate(() => { showHint(); resetBoard(); });
        await solveNow(page);
        expect(await page.evaluate(() => progress.stars[2])).toBe(2); // reset does not wash the hint away
    });

    test('best and stars are kept per board, only improve, and survive a reload', async ({ page }) => {
        await begin(page, 1);
        await solveNow(page);
        await begin(page, 1);
        await page.evaluate(() => {
            const m = mirrorsOf(grid)[0];
            history_.push(m, m); moves = 2; // as if turned there and back
            turn(...m);
        });
        expect(await page.evaluate(() => [moves, progress.best[0], progress.stars[0]])).toEqual([3, 1, 3]);
        await page.reload();
        await expect(page.locator('#btn-start')).toHaveText('Continue');
        await page.locator('#btn-start').click();
        expect(await page.evaluate(() => [level, progress.best[0]])).toEqual([2, 1]);
    });

    test('the twelfth board ends the journey with its own message', async ({ page }) => {
        await page.evaluate(() => { for (let i = 1; i <= 12; i++) { startLevel(i); for (const m of solveBoard(grid)) turn(...m); } });
        await expect(page.locator('#overlay-title')).toHaveText('All twelve boards are lit');
        await expect(page.locator('#overlay-score')).toContainText('36 of 36');
        await page.locator('#btn-start').click();
        await expect(page.locator('#levels')).toBeVisible();
    });

    for (const bad of ['{', 'null', '[]', '{"best":[-1,"x"],"stars":[9,null]}']) {
        test(`damaged saved progress is ignored: ${bad}`, async ({ page }) => {
            await page.evaluate(([k, v]) => localStorage.setItem(k, v), [SAVE_KEY, bad]);
            await page.reload();
            expect(await page.evaluate(() => [...progress.best, ...progress.stars].every(v => v === 0))).toBe(true);
            await page.locator('#btn-start').click();
            expect(await page.evaluate(() => state)).toBe('playing');
        });
    }

    test('plays on when the browser refuses storage', async ({ page }) => {
        await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('no'); } }));
        await page.reload();
        await page.locator('#btn-start').click();
        await solveNow(page);
        await expect(page.locator('#overlay-title')).toHaveText('Every lampstand is lit');
    });
});

test.describe('the board list', () => {
    test('opens the solved boards and the next, and locks the rest', async ({ page }) => {
        await page.evaluate(() => { for (const i of [1, 2]) { startLevel(i); for (const m of solveBoard(grid)) turn(...m); } });
        await page.locator('#btn-boards').click();
        const b = page.locator('#levels button');
        await expect(b).toHaveCount(12);
        await expect(b.nth(2)).toBeEnabled();
        await expect(b.nth(3)).toBeDisabled();
        await b.nth(1).click();
        expect(await page.evaluate(() => [state, level])).toEqual(['playing', 2]);
    });

    test('opening and closing it goes back to the same board', async ({ page }) => {
        await begin(page, 5);
        await page.evaluate(() => turn(...mirrorsOf(grid)[0]));
        const g = await boardNow(page);
        await page.keyboard.press('l');
        await expect(page.locator('#levels')).toBeVisible();
        await expect(page.locator('#btn-hint')).toBeDisabled();
        await page.keyboard.press('Enter');
        await page.keyboard.press('Escape');
        await expect(page.locator('#overlay')).toBeHidden();
        expect(await boardNow(page)).toBe(g);
    });
});

test.describe('fits the window', () => {
    for (const [w, h] of [[1920, 1080], [1280, 720], [1024, 768], [800, 600], [375, 667], [320, 568], [667, 375], [844, 390]]) {
        test(`${w} x ${h}`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            for (const n of [6, 12]) {
                await begin(page, n);
                await page.waitForTimeout(200);
                const m = await page.evaluate(() => {
                    const e = document.documentElement;
                    const inside = [...document.querySelectorAll('.wrap *')].filter(x => x.id !== 'announce' && x.offsetWidth)
                        .every(x => { const b = x.getBoundingClientRect(); return b.left >= 0 && b.top >= 0 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1; });
                    return { sw: e.scrollWidth, sh: e.scrollHeight, inside, size: canvas.getBoundingClientRect().width };
                });
                expect(m.inside).toBe(true);
                expect(m.sw).toBeLessThanOrEqual(w);
                expect(m.sh).toBeLessThanOrEqual(h);
                expect(m.size).toBeGreaterThan(Math.min(w, h) * 0.6);
            }
        });
    }

    test('the overlay stays inside the stage on a small screen', async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 568 });
        const fits = () => page.evaluate(() => overlay.scrollHeight <= overlay.clientHeight + 1);
        await page.waitForTimeout(250);
        expect(await fits()).toBe(true);
        await page.evaluate(() => { for (let i = 1; i <= 12; i++) { startLevel(i); for (const m of solveBoard(grid)) turn(...m); } });
        await expect(page.locator('#overlay')).toBeVisible();
        expect(await fits()).toBe(true);
        await page.locator('#btn-boards').click();
        expect(await fits()).toBe(true);
    });

    test('is drawn at the screen\'s own pixel density', async ({ browser }) => {
        const page = await browser.newPage({ deviceScaleFactor: 3 });
        await page.goto(GAME_URL);
        expect(await page.evaluate(() => canvas.width / canvas.getBoundingClientRect().width)).toBeCloseTo(3, 1);
        await page.close();
    });
});

test('lighting a lampstand changes the picture', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await begin(page, 1);
    const shot = () => page.evaluate(() => {
        draw(performance.now());
        const [x, y] = grid.flatMap((r, y) => r.flatMap((c, x) => (c.type === 'target' ? [[x, y]] : [])))[0];
        const p = cellCentre(x, y), k = canvas.width / viewSize, s = Math.round(k * 20);
        const d = ctx.getImageData(p.x * k - s, p.y * k - s, 2 * s, 2 * s).data;
        let sum = 0;
        for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
        return sum / (d.length / 4);
    });
    const dark = await shot();
    await solveNow(page);
    expect(await shot()).toBeGreaterThan(dark * 1.3);
});
