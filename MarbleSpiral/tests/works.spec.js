// The twelve works, high scores, saves, keys and window sizes.
const { test, expect } = require('@playwright/test');
const { GAME_URL, SETTLE, open, start, advance, finish, playWork } = require('./helpers');

const list = (...scores) => JSON.stringify(scores.map((score, i) => ({ name: `P${i + 1}`, score, work: 1 })));
const savedScores = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('marble-spiral-scores')));
const scoreRows = (page) => page.locator('#scores tbody tr');

test.describe('the twelve works', () => {
    test('each has its own name, verse, track and cloth, and they grow harder', async ({ page }) => {
        await open(page);
        const works = await page.evaluate(() => WORKS);
        expect(works).toHaveLength(12);
        for (const key of ['name', 'verse', 'ref', 'cloth']) expect(new Set(works.map((w) => w[key])).size, key).toBe(12);
        expect(new Set(works.map((w) => JSON.stringify(w.track))).size).toBe(12);
        for (let i = 1; i < 12; i++) {
            expect(works[i].colors).toBeGreaterThanOrEqual(works[i - 1].colors);
            // More yarn, or more colours, or a quicker line.
            const hard = (w) => w.count * w.speed * w.colors;
            expect(hard(works[i]), works[i].name).toBeGreaterThan(hard(works[i - 1]));
        }
        expect(works[0].gold).toBe(0);
    });

    test('every track comes on from outside, stays on the board, and keeps clear of itself and the spindle', async ({ page }) => {
        await open(page);
        const all = await page.evaluate(() => WORKS.map((w) => {
            const pts = buildTrack(w.track);
            const inside = (p, m) => p.x >= m && p.x <= VIEW_W - m && p.y >= m && p.y <= VIEW_H - m;
            const first = pts.findIndex((p) => inside(p, R));
            let near = Infinity;
            for (let i = first; i < pts.length; i += 5) {
                for (let j = i + 70; j < pts.length; j += 5) near = Math.min(near, Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y));
            }
            return {
                name: w.name,
                outside: !inside(pts[0], -R),
                lead: first,
                stays: pts.slice(first).every((p) => inside(p, R)),
                even: pts.slice(1).every((p, i) => Math.abs(Math.hypot(p.x - pts[i].x, p.y - pts[i].y) - 1) < 0.05),
                eye: Math.min(...pts.map((p) => Math.hypot(p.x - CENTER.x, p.y - CENTER.y))),
                near,
                full: (w.count * D) / pts.length,
            };
        }));
        for (const t of all) {
            const told = JSON.stringify(t);
            expect(t.outside && t.stays && t.even, told).toBe(true);
            expect(t.lead, told).toBeLessThan(200);
            expect(t.eye, told).toBeGreaterThan(60);
            expect(t.near, told).toBeGreaterThan(38); // the groove is 36 wide
            expect(t.full, told).toBeLessThan(0.6);
        }
    });

    for (let n = 1; n <= 12; n++) {
        test(`work ${n} can be finished by a careful player`, async ({ page }) => {
            test.setTimeout(60_000);
            await open(page);
            const runs = [];
            for (const seed of [11, 222, 3333, 4, 55, 666]) runs.push(await page.evaluate(playWork, { n, seed }));
            expect(runs.filter((r) => r.cleared).length, JSON.stringify(runs)).toBeGreaterThanOrEqual(5);
        });
    }

    test('wild play on every work never breaks the line', async ({ page }) => {
        await open(page);
        const wrong = await page.evaluate(() => {
            let s = 77;
            random = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
            const found = [];
            for (let n = 1; n <= WORKS.length; n++) {
                startGame(n);
                lives = 99;
                let last = 0;
                for (let f = 0; f < 60 * 90 && state === 'running'; f++) {
                    if (random() < 0.1) spindle.angle = random() * 7;
                    if (random() < 0.05) swapYarn();
                    if (random() < 0.2) throwYarn();
                    step(1 / 20 * random());
                    const tight = line.some((b, i) => i && line[i - 1].dist - b.dist < D - 1e-6);
                    const sound = line.every((b) => YARNS[b.color] && Number.isFinite(b.dist) && (b.dist < LEN || fallFor > 0));
                    const back = score < last && score !== scoreBrought;
                    if (tight || !sound || back || !YARNS[spindle.now] || !YARNS[spindle.next]) {
                        found.push([n, f, tight, sound, back]);
                        break;
                    }
                    last = score;
                }
            }
            return found;
        });
        expect(wrong).toEqual([]);
    });

    test('the first work can be finished by someone in no hurry', async ({ page }) => {
        await open(page);
        for (const seed of [11, 222, 3333, 4]) {
            const r = await page.evaluate(playWork, { n: 1, seed, every: 1.8, off: 0.05 });
            expect(r.cleared, JSON.stringify(r)).toBe(true);
        }
    });

    test('a finished work shows its verse and what comes next, then goes on', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => clearWork());
        await expect(page.locator('#overlay-sub')).toContainText('Exodus 26:1');
        await expect(page.locator('#btn-start')).toHaveText('On to The Loops of Blue');
        await page.waitForTimeout(SETTLE);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level, score, shots.length])).toEqual(['running', 2, 100, 0]);
        await expect(page.locator('#level')).toHaveText('2/12');
    });

    test('the card before gold thread says what it does', async ({ page }) => {
        await open(page);
        await start(page, 3);
        await page.evaluate(() => clearWork());
        await expect(page.locator('#overlay-goal')).toContainText('gold thread');
    });

    test('works reached can be started from the menu, and stay open', async ({ page }) => {
        await open(page, { 'marble-spiral-reached': '3' });
        await expect(page.locator('#pick-name')).toHaveText('3. The Tent');
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#pick-name')).toHaveText('2. The Loops of Blue');
        await page.locator('#btn-next').click();
        await page.locator('#btn-next').click({ force: true }); // marked disabled: no further
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => level)).toBe(3);
    });

    test('after a game over the same work is tried again, from nothing', async ({ page }) => {
        await open(page);
        await start(page, 5);
        await finish(page, 0);
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => [state, level, score, lives])).toEqual(['running', 5, 0, 3]);
    });
});

test.describe('high scores', () => {
    test('the best score is on the high scores card, for screens with no room for it above', async ({ page }) => {
        await open(page, { 'marble-spiral-best': '43210' });
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-score')).toHaveText('Best 43210');
    });

    test('the menu opens them, empty at first', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-sub')).toContainText('No scores yet');
        await page.locator('#btn-home').click();
        await expect(page.locator('#overlay-title')).toHaveText("Threefold Cord");
    });

    test('a top five score asks for a name, saves it and marks the row', async ({ page }) => {
        await open(page, { 'marble-spiral-scores': list(900, 300) });
        await start(page, 3);
        await finish(page, 500);
        await page.locator('#name-input').fill('Miriam');
        await page.keyboard.press('Enter');
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores .mine')).toContainText('Miriam');
        await page.reload();
        expect(await savedScores(page)).toEqual([
            { name: 'P1', score: 900, work: 1 }, { name: 'Miriam', score: 500, work: 3 }, { name: 'P2', score: 300, work: 1 },
        ]);
        await page.locator('#btn-scores').click();
        await expect(scoreRows(page).nth(1).locator('td')).toHaveText(['2', 'Miriam', '500', '3']);
    });

    test('only five are kept, and a sixth place is not asked for a name', async ({ page }) => {
        await open(page, { 'marble-spiral-scores': list(900, 800, 700, 600, 500) });
        await start(page);
        await finish(page, 500); // equal to the fifth: the older one stays
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(scoreRows(page)).toHaveCount(5);
        await start(page);
        await finish(page, 750);
        await page.locator('#name-form button').click();
        expect((await savedScores(page)).map((s) => s.score)).toEqual([900, 800, 750, 700, 600]);
    });

    test('a score of nothing is not asked for a name', async ({ page }) => {
        await open(page);
        await start(page);
        await finish(page, 0);
        await expect(page.locator('#name-form')).toBeHidden();
    });

    test('a name is shown as text, and an empty one gets a stand-in', async ({ page }) => {
        await open(page);
        for (const [typed, shown] of [['<b>x</b>', '<b>x</b>'], ['   ', 'Friend']]) {
            await start(page);
            await finish(page, 100);
            await page.locator('#name-input').fill(typed);
            await page.keyboard.press('Enter');
            await expect(page.locator('#scores .mine')).toContainText(shown);
        }
    });

    for (const where of ['over', 'cleared', 'paused', 'running']) {
        test(`the score is kept when the page closes (${where})`, async ({ page }) => {
            await open(page);
            await start(page);
            await page.evaluate((s) => {
                score = 700;
                if (s === 'over') endGame();
                if (s === 'paused') pauseGame();
                if (s === 'cleared') { score = 600; clearWork(); }
            }, where);
            await page.reload();
            expect(await savedScores(page)).toEqual([{ name: 'Friend', score: 700, work: 1 }]);
            await expect(page.locator('#best')).toHaveText('700');
        });
    }

    test('a game left from the pause card is kept once, under the last name', async ({ page }) => {
        await open(page, { 'marble-spiral-name': 'Ruth' });
        await start(page);
        await page.evaluate(() => { score = 440; pauseGame(); });
        await page.locator('#btn-home').click();
        await page.reload();
        expect(await savedScores(page)).toEqual([{ name: 'Ruth', score: 440, work: 1 }]);
    });

    test('keys held from play do not end up in the name', async ({ page }) => {
        await open(page);
        await start(page);
        await page.keyboard.down('s');
        await finish(page, 500);
        await page.keyboard.down('s'); // a repeat
        await expect(page.locator('#name-input')).toHaveValue('');
        await page.keyboard.up('s');
        await page.keyboard.type('Dan p');
        await expect(page.locator('#name-input')).toHaveValue('Dan p');
    });
});

test.describe('saves', () => {
    test('a best score from the endless game still counts, and a lower one leaves it', async ({ page }) => {
        await open(page, { 'marble-spiral-best': '4820' });
        await expect(page.locator('#best')).toHaveText('4820');
        await start(page);
        await finish(page, 100);
        await expect(page.locator('#best')).toHaveText('4820');
    });

    test('what another tab has saved is never lowered', async ({ page }) => {
        await open(page);
        const r = await page.evaluate(() => {
            store.set(REACHED_KEY, 6);
            store.set(BEST_KEY, 10000);
            startGame();
            clearWork();
            return [store.get(REACHED_KEY), store.get(BEST_KEY), reached, best];
        });
        expect(r).toEqual(['6', '10000', 6, 10000]);
    });

    const hide = (page, hidden) => page.evaluate((h) => {
        Object.defineProperty(document, 'hidden', { value: h, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);

    /** What a phone leaves behind when it kills a tab: the saves as they are, and no pagehide. */
    async function killed(page) {
        const items = await page.evaluate(() => ({ ...localStorage }));
        const next = await page.context().browser().newPage();
        await open(next, items);
        return next;
    }

    for (const ended of [false, true]) {
        test(`a score is kept if a phone kills the hidden tab (${ended ? 'waiting for a name' : 'halfway'})`, async ({ page }) => {
            await open(page, { 'marble-spiral-name': 'Ruth' });
            await start(page, 2);
            await page.evaluate((e) => { score = 5000; if (e) endGame(); }, ended);
            await hide(page, true);
            const next = await killed(page);
            expect(await savedScores(next)).toEqual([{ name: 'Ruth', score: 5000, work: 2 }]);
            await next.reload();
            expect(await savedScores(next)).toHaveLength(1);
            await next.close();
        });
    }

    test('coming back to the tab and finishing saves the score once', async ({ page }) => {
        await open(page);
        await start(page);
        await page.evaluate(() => { score = 300; });
        await hide(page, true);
        await hide(page, false);
        await finish(page, 700);
        await page.locator('#name-form button').click();
        await page.reload();
        expect((await savedScores(page)).map((s) => s.score)).toEqual([700]);
    });

    test('damaged saves are ignored', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await open(page, {
            'marble-spiral-best': 'lots', 'marble-spiral-reached': '99.5',
            'marble-spiral-pending': '{"score":"many"}',
            'marble-spiral-scores': '[{"name":5,"score":"x"},null,{"name":"Ok","score":10,"work":2},{"name":"No","score":5,"work":77}]',
        });
        await expect(page.locator('#best')).toHaveText('10');
        await expect(page.locator('#picker')).toBeHidden();
        await page.locator('#btn-scores').click();
        await expect(scoreRows(page)).toHaveCount(1);
        expect(errors).toEqual([]);
    });

    test('the game plays and scores with storage blocked', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        });
        await page.goto(GAME_URL);
        await page.evaluate(() => { autoStep = false; });
        await start(page);
        await finish(page, 70);
        await page.locator('#name-form button').click();
        await expect(scoreRows(page)).toHaveCount(1);
        expect(errors).toEqual([]);
    });
});

test.describe('keys and mouse', () => {
    test.beforeEach(async ({ page }) => { await open(page); await start(page); });
    const angle = (page) => page.evaluate(() => spindle.angle);
    /** Clicks a point given in board units. */
    const at = async (page, x, y) => {
        const box = await page.locator('#canvas').boundingBox();
        return [box.x + (x / 600) * box.width, box.y + (y / 480) * box.height];
    };

    test('the arrows and A D turn the spindle, a little at first and then faster', async ({ page }) => {
        const a0 = await angle(page);
        await page.keyboard.down('ArrowRight');
        await advance(page, 6);
        const a1 = await angle(page);
        await advance(page, 30);
        await page.keyboard.up('ArrowRight');
        const a2 = await angle(page);
        expect(a1 - a0).toBeGreaterThan(0.02);
        expect(a1 - a0).toBeLessThan(0.15);
        expect(a2 - a1).toBeGreaterThan(5 * (a1 - a0));
        await page.keyboard.down('a');
        await advance(page, 10);
        await page.keyboard.up('a');
        expect(await angle(page)).toBeLessThan(a2);
    });

    test('letting go with Shift down does not leave it turning', async ({ page }) => {
        await page.keyboard.down('d');
        await page.keyboard.down('Shift');
        await page.keyboard.up('D');
        await page.keyboard.up('Shift');
        const before = await angle(page);
        await advance(page, 10);
        expect(await angle(page)).toBe(before);
    });

    test('Space throws once for each press, and S swaps', async ({ page }) => {
        await page.keyboard.down('Space');
        await advance(page, 20);
        await page.keyboard.down('Space'); // a repeat
        expect(await page.evaluate(() => shots.length)).toBe(1);
        await page.evaluate(() => { spindle.now = 0; spindle.next = 1; });
        await page.keyboard.press('s');
        expect(await page.evaluate(() => spindle.now)).toBe(1);
    });

    test('the mouse aims, its button throws, and the right one swaps', async ({ page }) => {
        const [x, y] = await at(page, 420, 240);
        await page.mouse.move(x, y);
        expect(await angle(page)).toBeCloseTo(0, 1);
        await page.mouse.down();
        expect(await page.evaluate(() => shots.length)).toBe(1);
        await page.mouse.up();
        await page.evaluate(() => { spindle.now = 0; spindle.next = 1; });
        await page.mouse.click(x, y, { button: 'right' });
        expect(await page.evaluate(() => [shots.length, spindle.now])).toEqual([1, 1]);
    });

    test('a click on the spindle swaps instead of throwing', async ({ page }) => {
        await page.evaluate(() => { spindle.now = 0; spindle.next = 1; });
        await page.mouse.click(...await at(page, 300, 240));
        expect(await page.evaluate(() => [shots.length, spindle.now])).toEqual([0, 1]);
    });

    test('leaving the window or hiding the tab pauses, and lets go of every key', async ({ page }) => {
        await page.keyboard.down('ArrowRight');
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        expect(await page.evaluate(() => state)).toBe('paused');
        await page.keyboard.press('p');
        const before = await angle(page);
        await advance(page, 5);
        expect(await angle(page)).toBe(before);
        await page.evaluate(() => {
            Object.defineProperty(document, 'hidden', { value: true });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        expect(await page.evaluate(() => state)).toBe('paused');
    });

    test('Space held from play does not skip the card, nor does a press left over from it', async ({ page }) => {
        await page.keyboard.down('Space');
        await page.evaluate(() => clearWork());
        await page.keyboard.up('Space');
        await page.keyboard.down('Space');
        expect(await page.evaluate(() => state)).toBe('cleared');
        await page.waitForTimeout(SETTLE);
        await page.keyboard.down('Space'); // a repeat
        expect(await page.evaluate(() => state)).toBe('cleared');
    });

    test('the Space that starts a work does not throw', async ({ page }) => {
        await page.evaluate(() => goHome());
        await page.keyboard.down('Space');
        await advance(page, 2);
        expect(await page.evaluate(() => [state, shots.length])).toEqual(['running', 0]);
    });

    test('Space on a menu button works that button only', async ({ page }) => {
        await page.evaluate(() => goHome());
        await page.locator('#btn-scores').focus();
        await page.keyboard.press('Space');
        expect(await page.evaluate(() => state)).toBe('idle');
        await expect(page.locator('#overlay-title')).toHaveText('High Scores');
    });

    test('browser shortcuts are left alone', async ({ page }) => {
        const r = await page.evaluate(() => {
            spindle.now = 0; spindle.next = 1;
            const free = ['s', 'p'].map((key) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true, cancelable: true })));
            return [free, spindle.now, state];
        });
        expect(r).toEqual([[true, true], 0, 'running']);
    });
});

test.describe('window sizes', () => {
    for (const [w, h] of [[1920, 1080], [1280, 720], [1024, 600], [800, 480], [640, 480], [600, 400], [600, 900], [320, 568]]) {
        test(`everything fits at ${w}×${h}`, async ({ page }) => {
            await page.setViewportSize({ width: w, height: h });
            await open(page);
            await start(page);
            await page.waitForTimeout(100);
            const m = await page.evaluate(() => ({
                over: [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight],
                r: canvas.getBoundingClientRect().toJSON(),
                hud: [...document.querySelectorAll('.stat')].map((el) => el.getBoundingClientRect().toJSON()),
            }));
            for (const stat of m.hud) {
                expect(stat.left).toBeGreaterThanOrEqual(0);
                expect(stat.right).toBeLessThanOrEqual(w);
                expect(stat.bottom).toBeLessThanOrEqual(m.r.top);
            }
            expect(Math.max(...m.over)).toBeLessThanOrEqual(0);
            expect(m.r.top).toBeGreaterThanOrEqual(0);
            expect(m.r.bottom).toBeLessThanOrEqual(h);
            expect(w >= h ? m.r.width / m.r.height : m.r.height / m.r.width).toBeCloseTo(5 / 4, 1);
            // It fills the window one way or the other.
            expect(Math.max(m.r.width / w, m.r.height / h)).toBeGreaterThan(0.75);
        });
    }

    test('every card fits a short window or scrolls to its buttons', async ({ page }) => {
        await page.setViewportSize({ width: 640, height: 320 });
        await open(page, { 'marble-spiral-scores': list(5, 4, 3, 2, 1), 'marble-spiral-reached': '5' });
        for (const id of ['#btn-start', '#btn-scores', '#btn-home']) {
            if (id === '#btn-home') await page.locator('#btn-scores').click();
            await page.locator(id).scrollIntoViewIfNeeded();
            await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
        }
    });
});
