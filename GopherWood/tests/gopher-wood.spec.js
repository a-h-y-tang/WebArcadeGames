const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const GAME_URL = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

test.describe('Gopher Wood', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto(GAME_URL);
    });

    // -----------------------------------------------------------------------
    // Initial state
    // -----------------------------------------------------------------------
    test.describe('initial state', () => {
        test('page title is Gopher Wood', async ({ page }) => {
            await expect(page).toHaveTitle('Gopher Wood');
        });

        test('start overlay is visible', async ({ page }) => {
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
        });

        test('overlay prompts how to play', async ({ page }) => {
            await expect(page.locator('#overlay-sub')).toContainText('chop');
        });

        test('score starts at 0', async ({ page }) => {
            await expect(page.locator('#score')).toHaveText('0');
        });

        test('best score starts at 0 when localStorage is empty', async ({ page }) => {
            await expect(page.locator('#best')).toHaveText('0');
        });

        test('canvas is 400×600', async ({ page }) => {
            const canvas = page.locator('#canvas');
            await expect(canvas).toHaveAttribute('width', '400');
            await expect(canvas).toHaveAttribute('height', '600');
        });

        test('game starts in the idle state', async ({ page }) => {
            const s = await page.evaluate(() => state);
            expect(s).toBe('idle');
        });
    });

    // -----------------------------------------------------------------------
    // Starting the game
    // -----------------------------------------------------------------------
    test.describe('starting the game', () => {
        test('Left arrow starts the game and hides the overlay', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
            const s = await page.evaluate(() => state);
            expect(s).toBe('running');
        });

        test('Space starts the game', async ({ page }) => {
            await page.keyboard.press('Space');
            const s = await page.evaluate(() => state);
            expect(s).toBe('running');
        });

        test('Start button starts the game', async ({ page }) => {
            await page.locator('#btn-start').click();
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
            const s = await page.evaluate(() => state);
            expect(s).toBe('running');
        });

        test('the trunk is fully populated once running', async ({ page }) => {
            await page.keyboard.press('Space');
            const info = await page.evaluate(() => ({ len: trunk.length, visible: VISIBLE }));
            expect(info.len).toBe(info.visible);
        });

        test('the first input starts without chopping (score stays 0)', async ({ page }) => {
            await page.keyboard.press('ArrowLeft');
            await expect(page.locator('#score')).toHaveText('0');
        });
    });

    // -----------------------------------------------------------------------
    // Chopping
    // -----------------------------------------------------------------------
    test.describe('chopping', () => {
        test('chopping left puts the lumberjack on the left', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => { trunk[1].branch = 'none'; chop('left'); });
            const side = await page.evaluate(() => player.side);
            expect(side).toBe('left');
        });

        test('chopping right puts the lumberjack on the right', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => { trunk[1].branch = 'none'; chop('right'); });
            const side = await page.evaluate(() => player.side);
            expect(side).toBe('right');
        });

        test('a safe chop increments the score', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => { trunk[1].branch = 'none'; chop('left'); });
            const score = parseInt(await page.locator('#score').textContent());
            expect(score).toBe(1);
        });

        test('the trunk length stays constant after a chop', async ({ page }) => {
            await page.keyboard.press('Space');
            const before = await page.evaluate(() => trunk.length);
            await page.evaluate(() => { trunk[1].branch = 'none'; chop('right'); });
            const after = await page.evaluate(() => trunk.length);
            expect(after).toBe(before);
        });

        test('chopping into a branch on your side ends the game', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => { trunk[1].branch = 'left'; chop('left'); });
            const s = await page.evaluate(() => state);
            expect(s).toBe('over');
        });

        test('chopping the safe side when a branch is present survives', async ({ page }) => {
            await page.keyboard.press('Space');
            const result = await page.evaluate(() => {
                trunk[1].branch = 'left';
                chop('right');
                return { state, score };
            });
            expect(result.state).toBe('running');
            expect(result.score).toBe(1);
        });

        test('a chop while running can be driven from the keyboard', async ({ page }) => {
            await page.keyboard.press('Space'); // start
            // Make the incoming segment safe on the left, then chop left.
            await page.evaluate(() => { trunk[1].branch = 'right'; });
            await page.keyboard.press('ArrowLeft');
            const score = parseInt(await page.locator('#score').textContent());
            expect(score).toBe(1);
        });
    });

    // -----------------------------------------------------------------------
    // Timer
    // -----------------------------------------------------------------------
    test.describe('timer', () => {
        test('the timer drains over time while running', async ({ page }) => {
            await page.keyboard.press('Space');
            const before = await page.evaluate(() => timer);
            await page.waitForTimeout(250);
            const after = await page.evaluate(() => timer);
            expect(after).toBeLessThan(before);
        });

        test('a chop tops the timer back up', async ({ page }) => {
            await page.keyboard.press('Space');
            const after = await page.evaluate(() => {
                timer = 0.3;
                trunk[1].branch = 'none';
                chop('left');
                return timer;
            });
            expect(after).toBeGreaterThan(0.3);
        });

        test('the timer is capped at 1', async ({ page }) => {
            await page.keyboard.press('Space');
            const after = await page.evaluate(() => {
                timer = 0.98;
                trunk[1].branch = 'none';
                chop('left');
                return timer;
            });
            expect(after).toBeLessThanOrEqual(1);
        });

        test('the game ends when the timer runs out', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => { timer = 0.03; });
            await expect.poll(() => page.evaluate(() => state), { timeout: 3000 }).toBe('over');
        });
    });

    // -----------------------------------------------------------------------
    // Game over
    // -----------------------------------------------------------------------
    test.describe('game over', () => {
        test('game over overlay is shown with a Game Over title', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => endGame());
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText('Game Over');
        });

        test('Play Again button appears after game over', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => endGame());
            await expect(page.locator('#btn-start')).toHaveText('Play Again');
        });

        test('the game over overlay reports the score', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => { trunk[1].branch = 'none'; chop('left'); endGame(); });
            await expect(page.locator('#overlay-score')).toContainText('pts');
        });

        test('best score updates and persists to localStorage', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                for (let i = 0; i < 3; i++) { trunk[1].branch = 'none'; chop('left'); }
                endGame();
            });
            const best = parseInt(await page.locator('#best').textContent());
            expect(best).toBeGreaterThanOrEqual(3);
            const stored = await page.evaluate(() => localStorage.getItem('lumberjack-best'));
            expect(parseInt(stored)).toBeGreaterThanOrEqual(3);
        });

        test('a chop after game over does nothing', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => endGame());
            const before = await page.evaluate(() => score);
            await page.evaluate(() => { trunk[1].branch = 'none'; chop('left'); });
            const after = await page.evaluate(() => score);
            expect(after).toBe(before);
        });

        test('restarting resets the score, trunk and timer', async ({ page }) => {
            await page.keyboard.press('Space');
            await page.evaluate(() => {
                for (let i = 0; i < 2; i++) { trunk[1].branch = 'none'; chop('left'); }
                endGame();
            });
            await page.keyboard.press('Space'); // restart
            await expect(page.locator('#overlay')).not.toHaveClass(/visible/);
            await expect(page.locator('#score')).toHaveText('0');
            const info = await page.evaluate(() => ({ len: trunk.length, visible: VISIBLE, timer, state }));
            expect(info.len).toBe(info.visible);
            expect(info.timer).toBeGreaterThan(0.9);
            expect(info.state).toBe('running');
        });
    });
});

// ===========================================================================
// The twelve stages of building the ark.
//
// Gopher Wood used to be one endless run with a difficulty curve bolted to the
// score. It is now twelve named stages from Genesis 6-7: each asks for a
// number of planks, and the timer drains faster the further up the ark you get.
// ===========================================================================
test.describe('Gopher Wood stages', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto(GAME_URL);
    });

    /** Lands exactly the planks still owed on the current stage, always on the safe side. */
    const clearStage = (page) => page.evaluate(() => {
        const need = LEVELS[level - 1].planks;
        for (let i = planks; i < need; i++) {
            trunk[1].branch = 'none';
            chop('left');
        }
    });

    /** Lands `n` safe chops without finishing the stage. */
    const chopSafely = (page, n) => page.evaluate((count) => {
        for (let i = 0; i < count; i++) {
            trunk[1].branch = 'none';
            chop('left');
        }
    }, n);

    // -----------------------------------------------------------------------
    // The stage table
    // -----------------------------------------------------------------------
    test.describe('the stage table', () => {
        test('there are twelve stages', async ({ page }) => {
            expect(await page.evaluate(() => LEVELS.length)).toBe(12);
        });

        test('every stage is named, referenced and sized', async ({ page }) => {
            const stages = await page.evaluate(() => LEVELS);
            for (const s of stages) {
                expect(s.name, 'stage name').toBeTruthy();
                expect(s.ref, 'Bible reference').toMatch(/^Genesis \d+:\d+$/);
                expect(s.note, 'stage note').toBeTruthy();
                expect(s.planks).toBeGreaterThan(0);
                expect(s.branchChance).toBeGreaterThan(0);
                expect(s.branchChance).toBeLessThanOrEqual(0.8);
                expect(s.drain).toBeGreaterThan(0);
            }
        });

        test('stage names are all different', async ({ page }) => {
            const names = await page.evaluate(() => LEVELS.map(l => l.name));
            expect(new Set(names).size).toBe(names.length);
        });

        test('the ark gets harder: planks, branches and drain never let up', async ({ page }) => {
            const stages = await page.evaluate(() => LEVELS);
            for (let i = 1; i < stages.length; i++) {
                expect(stages[i].planks, `stage ${i + 1} planks`).toBeGreaterThanOrEqual(stages[i - 1].planks);
                expect(stages[i].branchChance, `stage ${i + 1} branches`).toBeGreaterThanOrEqual(stages[i - 1].branchChance);
                expect(stages[i].drain, `stage ${i + 1} drain`).toBeGreaterThanOrEqual(stages[i - 1].drain);
            }
            expect(stages[11].planks).toBeGreaterThan(stages[0].planks);
            expect(stages[11].branchChance).toBeGreaterThan(stages[0].branchChance);
            expect(stages[11].drain).toBeGreaterThan(stages[0].drain);
        });

        test('no stage asks for a faster chop than a person can manage', async ({ page }) => {
            // Each chop tops the timer up by CHOP_GAIN while the stage drains at
            // `drain` a second, so the stage demands drain / CHOP_GAIN chops a
            // second. Three a second is about the limit with two thumbs.
            const rates = await page.evaluate(() => LEVELS.map(l => l.drain / CHOP_GAIN));
            for (const r of rates) expect(r).toBeLessThanOrEqual(3);
        });
    });

    // -----------------------------------------------------------------------
    // The stage read-out
    // -----------------------------------------------------------------------
    test.describe('the stage read-out', () => {
        test('the game opens on stage 1 of 12', async ({ page }) => {
            await expect(page.locator('#level')).toHaveText('1');
            await expect(page.locator('#level-count')).toHaveText('Stage 1 of 12');
        });

        test('the first stage is named and referenced on the page', async ({ page }) => {
            const first = await page.evaluate(() => LEVELS[0]);
            await expect(page.locator('#level-name')).toHaveText(first.name);
            await expect(page.locator('#level-ref')).toHaveText(first.ref);
            await expect(page.locator('#level-note')).toHaveText(first.note);
        });

        test('the planks read-out counts up towards the quota', async ({ page }) => {
            const need = await page.evaluate(() => LEVELS[0].planks);
            await page.keyboard.press('Space');
            await expect(page.locator('#planks')).toHaveText(`0 / ${need}`);
            await chopSafely(page, 2);
            await expect(page.locator('#planks')).toHaveText(`2 / ${need}`);
        });
    });

    // -----------------------------------------------------------------------
    // Clearing a stage
    // -----------------------------------------------------------------------
    test.describe('clearing a stage', () => {
        test('landing the quota clears the stage and holds the game', async ({ page }) => {
            await page.keyboard.press('Space');
            await clearStage(page);
            expect(await page.evaluate(() => state)).toBe('cleared');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText(/stage|cleared/i);
        });

        test('a cleared stage does not end the game', async ({ page }) => {
            await page.keyboard.press('Space');
            await clearStage(page);
            expect(await page.evaluate(() => state)).not.toBe('over');
        });

        test('the timer stops draining while the stage is held', async ({ page }) => {
            await page.keyboard.press('Space');
            await clearStage(page);
            const held = await page.evaluate(() => timer);
            await page.waitForTimeout(400);
            expect(await page.evaluate(() => timer)).toBe(held);
        });

        test('the next input carries on to stage 2', async ({ page }) => {
            await page.keyboard.press('Space');
            await clearStage(page);
            await page.keyboard.press('Space');
            const now = await page.evaluate(() => ({ level, planks, state, timer }));
            expect(now.level).toBe(2);
            expect(now.planks).toBe(0);
            expect(now.state).toBe('running');
            expect(now.timer).toBeGreaterThan(0.9);
            await expect(page.locator('#level')).toHaveText('2');
            await expect(page.locator('#level-count')).toHaveText('Stage 2 of 12');
        });

        test('stage 2 is named and referenced on the page', async ({ page }) => {
            const second = await page.evaluate(() => LEVELS[1]);
            await page.keyboard.press('Space');
            await clearStage(page);
            await page.keyboard.press('Space');
            await expect(page.locator('#level-name')).toHaveText(second.name);
            await expect(page.locator('#level-ref')).toHaveText(second.ref);
        });

        test('the score carries over from stage to stage', async ({ page }) => {
            await page.keyboard.press('Space');
            await clearStage(page);
            const before = await page.evaluate(() => score);
            await page.keyboard.press('Space');
            await chopSafely(page, 1);
            expect(await page.evaluate(() => score)).toBe(before + 1);
        });

        test('a fresh stage starts with the bottom two segments clear', async ({ page }) => {
            await page.keyboard.press('Space');
            await clearStage(page);
            await page.keyboard.press('Space');
            const bottom = await page.evaluate(() => [trunk[0].branch, trunk[1].branch]);
            expect(bottom).toEqual(['none', 'none']);
        });

        test('a chop cannot be landed while the stage is held', async ({ page }) => {
            await page.keyboard.press('Space');
            await clearStage(page);
            const before = await page.evaluate(() => score);
            await page.evaluate(() => { trunk[1].branch = 'none'; chop('left'); });
            expect(await page.evaluate(() => score)).toBe(before);
        });
    });

    // -----------------------------------------------------------------------
    // Finishing the ark
    // -----------------------------------------------------------------------
    test.describe('finishing the ark', () => {
        /** Walks the whole ark, clearing every stage in turn. */
        const buildTheArk = (page) => page.evaluate(() => {
            startGame();
            for (let n = 0; n < LEVELS.length; n++) {
                const need = LEVELS[level - 1].planks;
                for (let i = planks; i < need; i++) {
                    trunk[1].branch = 'none';
                    chop('left');
                }
                if (state === 'cleared') nextLevel();
            }
        });

        test('clearing all twelve stages finishes the ark', async ({ page }) => {
            await buildTheArk(page);
            expect(await page.evaluate(() => state)).toBe('won');
            await expect(page.locator('#overlay')).toHaveClass(/visible/);
            await expect(page.locator('#overlay-title')).toContainText(/ark/i);
        });

        test('the finished ark is worth every plank cut', async ({ page }) => {
            await buildTheArk(page);
            const total = await page.evaluate(() => LEVELS.reduce((a, l) => a + l.planks, 0));
            expect(await page.evaluate(() => score)).toBe(total);
        });

        test('the timer stops once the ark is finished', async ({ page }) => {
            await buildTheArk(page);
            const held = await page.evaluate(() => timer);
            await page.waitForTimeout(400);
            expect(await page.evaluate(() => timer)).toBe(held);
            expect(await page.evaluate(() => state)).toBe('won');
        });

        test('playing again after the ark starts back at stage 1', async ({ page }) => {
            await buildTheArk(page);
            await page.keyboard.press('Space');
            const now = await page.evaluate(() => ({ level, planks, score, state }));
            expect(now).toEqual({ level: 1, planks: 0, score: 0, state: 'running' });
        });
    });

    // -----------------------------------------------------------------------
    // Losing a stage
    // -----------------------------------------------------------------------
    test.describe('losing a stage', () => {
        test('a lost stage is replayed from the first plank, not the next stage', async ({ page }) => {
            await page.keyboard.press('Space');
            await clearStage(page);
            await page.keyboard.press('Space');            // stage 2
            await chopSafely(page, 1);
            await page.evaluate(() => { trunk[1].branch = 'left'; chop('left'); });
            expect(await page.evaluate(() => state)).toBe('over');
            await page.keyboard.press('Space');            // play again
            expect(await page.evaluate(() => level)).toBe(1);
        });

        test('the game over overlay says which stage the ark reached', async ({ page }) => {
            await page.keyboard.press('Space');
            await clearStage(page);
            await page.keyboard.press('Space');
            await page.evaluate(() => endGame());
            await expect(page.locator('#overlay-sub')).toContainText('Stage 2');
        });
    });

    // -----------------------------------------------------------------------
    // Branch generation honours the stage
    // -----------------------------------------------------------------------
    test.describe('branches follow the stage', () => {
        test('a segment never carries branches on both sides', async ({ page }) => {
            const sides = await page.evaluate(() => {
                const seen = new Set();
                for (let i = 0; i < 400; i++) seen.add(randomSegment(false).branch);
                return [...seen];
            });
            for (const s of sides) expect(['none', 'left', 'right']).toContain(s);
        });

        test('a late stage grows more branches than the first', async ({ page }) => {
            const counts = await page.evaluate(() => {
                const count = (n) => {
                    level = n;
                    let branched = 0;
                    for (let i = 0; i < 4000; i++) if (randomSegment(false).branch !== 'none') branched++;
                    return branched;
                };
                return { first: count(1), last: count(LEVELS.length) };
            });
            expect(counts.last).toBeGreaterThan(counts.first);
        });
    });

    // -----------------------------------------------------------------------
    // A layout that fits the browser window
    // -----------------------------------------------------------------------
    test.describe('fitting the window', () => {
        const fits = async (page) => page.evaluate(() => {
            const c = document.getElementById('canvas');
            const r = c.getBoundingClientRect();
            return {
                scrollHeight: document.documentElement.scrollHeight,
                scrollWidth: document.documentElement.scrollWidth,
                innerHeight: window.innerHeight,
                innerWidth: window.innerWidth,
                bottom: r.bottom,
                right: r.right,
                width: r.width,
                height: r.height,
            };
        });

        test('the whole page fits a short laptop window', async ({ page }) => {
            await page.setViewportSize({ width: 1024, height: 620 });
            await page.waitForTimeout(100);
            const m = await fits(page);
            expect(m.scrollHeight, 'no vertical scrolling').toBeLessThanOrEqual(m.innerHeight + 1);
            expect(m.bottom).toBeLessThanOrEqual(m.innerHeight + 1);
            expect(m.height, 'the trunk is still worth looking at').toBeGreaterThan(200);
        });

        test('the whole page fits a narrow window', async ({ page }) => {
            await page.setViewportSize({ width: 360, height: 780 });
            await page.waitForTimeout(100);
            const m = await fits(page);
            expect(m.scrollWidth, 'no sideways scrolling').toBeLessThanOrEqual(m.innerWidth + 1);
            expect(m.right).toBeLessThanOrEqual(m.innerWidth + 1);
            expect(m.width).toBeGreaterThan(150);
        });

        test('the canvas keeps its 2:3 shape however the window is sized', async ({ page }) => {
            for (const size of [{ width: 1280, height: 900 }, { width: 1024, height: 620 }, { width: 360, height: 780 }]) {
                await page.setViewportSize(size);
                await page.waitForTimeout(100);
                const m = await fits(page);
                expect(m.width / m.height, `${size.width}x${size.height}`).toBeCloseTo(400 / 600, 1);
            }
        });

        test('the overlay still covers the trunk when the canvas is scaled down', async ({ page }) => {
            await page.setViewportSize({ width: 1024, height: 620 });
            await page.waitForTimeout(100);
            const m = await page.evaluate(() => {
                const c = document.getElementById('canvas').getBoundingClientRect();
                const o = document.getElementById('overlay').getBoundingClientRect();
                return { c: { w: c.width, h: c.height }, o: { w: o.width, h: o.height } };
            });
            expect(m.o.w).toBeCloseTo(m.c.w, 0);
            expect(m.o.h).toBeCloseTo(m.c.h, 0);
        });

        test('a click on the right half of a scaled canvas still chops right', async ({ page }) => {
            await page.setViewportSize({ width: 1024, height: 620 });
            await page.waitForTimeout(100);
            await page.locator('#btn-start').click();
            await page.evaluate(() => { trunk[1].branch = 'left'; });
            const box = await page.locator('#canvas').boundingBox();
            await page.mouse.click(box.x + box.width * 0.8, box.y + box.height * 0.7);
            expect(await page.evaluate(() => player.side)).toBe('right');
        });
    });
});
