// The game on a computer: menus, controls, the journey, scores and saves.
const { test, expect } = require('@playwright/test');
const { GAME_URL, KEYS, open, play, settle, lay, potShot, startDuo, begin, spot, five } = require('./helpers');

test.afterEach(({ page }) => expect(page.gameErrors || []).toEqual([]));

const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
const get = (page, source) => page.evaluate(source);

/** You clear the table in the room you are in, with two of the other side's balls left. */
const win = async (page) => {
    await potShot(page, 8, { others: { 9: [60, 60], 10: [60, 90] } });
    await play(page, 3);
};
const lose = async (page) => {
    await potShot(page, 8, { others: { 1: [60, 60], 2: [60, 90], 9: [300, 60] } });
    await play(page, 3);
};

test.describe('menu', () => {
    test('opens on the title, with the high scores a click away', async ({ page }) => {
        await open(page, { [KEYS.scores]: five });
        await expect(page).toHaveTitle('8-Ball Pool');
        await expect(page.locator('#overlay-title')).toHaveText('8-Ball Pool');
        await page.locator('#btn-scores').click();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        await expect(page.locator('#scores tbody tr').first()).toContainText('Player 1');
        await page.locator('#btn-home').click();
        await expect(page.locator('#btn-start')).toHaveText('Begin');
    });

    test('says so when there are no scores, and explains the game', async ({ page }) => {
        await open(page);
        await page.locator('#btn-scores').click();
        await expect(page.locator('#overlay-text')).toContainText('No scores yet');
        await page.keyboard.press('Escape');
        await page.locator('#btn-help').click();
        await expect(page.locator('#overlay-text')).toContainText('8 ball');
    });

    test('there are twelve rooms, each harder than the last', async ({ page }) => {
        await open(page);
        const rooms = await get(page, () => ROOMS.map((r) => ({ ...r, error: r.skill.error })));
        expect(rooms).toHaveLength(12);
        expect(new Set(rooms.map((r) => r.name)).size).toBe(12);
        for (const r of rooms) for (const k of ['rival', 'verse', 'ref', 'cloth']) expect(r[k]).toBeTruthy();
        rooms.reduce((a, b) => {
            expect(b.error).toBeLessThan(a.error);
            expect(b.pocket).toBeLessThanOrEqual(a.pocket);
            return b;
        });
    });

    test('a room you have reached can be chosen', async ({ page }) => {
        await open(page, { [KEYS.reached]: '4' });
        await expect(page.locator('#pick-name')).toContainText('4.');
        await expect(page.locator('#btn-next')).toHaveAttribute('aria-disabled', 'true');
        await page.locator('#btn-prev').click();
        await begin(page);
        await expect(page.locator('#room')).toHaveText('3/12');
    });
});

test.describe('controls', () => {
    test.beforeEach(async ({ page }) => {
        await open(page);
        await startDuo(page);
    });

    test('the mouse aims, and holding the button charges the shot', async ({ page }) => {
        const p = await spot(page, 300, 380);
        await page.mouse.move(p.x, p.y);
        expect(await get(page, () => game.aim)).toBeCloseTo(Math.atan2(160, 80), 1);
        await page.mouse.down();
        await play(page, 0.5);
        expect(await get(page, () => game.power)).toBeCloseTo(0.55, 1);
        await page.mouse.up();
        expect(await get(page, () => game.state)).toBe('rolling');
    });

    test('a stray click, a right click and Escape do not take the shot', async ({ page }) => {
        const p = await spot(page, 500, 220);
        await page.mouse.click(p.x, p.y);
        await expect(page.locator('#message')).toContainText('Hold');
        await page.mouse.move(p.x, p.y);
        await page.mouse.down({ button: 'right' });
        expect(await get(page, () => game.charging)).toBe(false);
        await page.mouse.up({ button: 'right' });
        await page.mouse.down();
        await play(page, 0.5);
        await page.keyboard.press('Escape');
        await page.mouse.up();
        expect(await get(page, () => [game.state, game.charging])).toEqual(['aiming', false]);
        await expect(page.locator('#overlay')).toBeHidden();
    });

    test('a charge ends with its own button, whatever the other one does', async ({ page }) => {
        const p = await spot(page, 500, 220);
        await page.mouse.move(p.x, p.y);
        await page.mouse.down();
        await play(page, 0.5);
        await page.mouse.down({ button: 'right' }); // changes your mind
        expect(await get(page, () => [game.state, game.charging])).toEqual(['aiming', false]);
        await page.mouse.up();
        await page.mouse.up({ button: 'right' });
        await play(page, 0.5);
        expect(await get(page, () => [game.state, game.charging, game.power])).toEqual(['aiming', false, 0.5]);
    });

    test('a dropped charge leaves the power as it was set', async ({ page }) => {
        for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowUp');
        const p = await spot(page, 500, 220);
        await page.mouse.click(p.x, p.y);
        expect(await get(page, () => game.power)).toBe(0.8);
    });

    test('a finger on a laptop screen brings out the touch buttons', async ({ page }) => {
        await expect(page.locator('#btn-shoot')).toBeHidden();
        await page.locator('#canvas').dispatchEvent('pointerdown', { pointerType: 'touch', pointerId: 7, button: 1, bubbles: true });
        await expect(page.locator('#btn-shoot')).toBeVisible();
    });

    test('a charge is dropped if the window loses the keyboard', async ({ page }) => {
        await page.keyboard.down('Space');
        await play(page, 0.5);
        await page.evaluate(() => window.dispatchEvent(new Event('blur')));
        await page.keyboard.up('Space');
        expect(await get(page, () => [game.state, game.charging])).toEqual(['aiming', false]);
    });

    test('holding Space charges the shot', async ({ page }) => {
        await page.keyboard.down('Space');
        await play(page, 0.5);
        await page.keyboard.up('Space');
        expect(await get(page, () => game.state)).toBe('rolling');
    });

    test('the arrows turn the cue finely, and faster when held', async ({ page }) => {
        const from = await get(page, () => game.aim);
        await page.keyboard.press('ArrowRight');
        const tapped = await get(page, () => game.aim) - from;
        expect(tapped).toBeGreaterThan(0);
        expect(tapped).toBeLessThan(0.006);
        await page.keyboard.down('ArrowLeft');
        await play(page, 1);
        await page.keyboard.up('ArrowLeft');
        const held = await get(page, () => game.aim);
        expect(held).toBeLessThan(from - 0.2);
        await play(page, 1);
        expect(await get(page, () => game.aim)).toBe(held);
    });

    test('up and down set the power, and Enter shoots with it', async ({ page }) => {
        const from = await get(page, () => game.power);
        await page.keyboard.press('ArrowUp');
        await page.clock.runFor(50);
        await expect(page.locator('#power')).toHaveValue(String(Math.round(from * 100) + 5));
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('ArrowDown');
        expect(await get(page, () => game.power)).toBeCloseTo(from - 0.05, 5);
        await page.keyboard.press('Enter');
        const speed = await get(page, () => Math.hypot(game.world.balls[0].vx, game.world.balls[0].vy) / MAX_SPEED);
        expect(speed).toBeCloseTo(from - 0.05, 2);
    });

    test('nothing can be struck while the balls roll', async ({ page }) => {
        await page.keyboard.press('Enter');
        const before = await get(page, () => game.world.balls[0].vx);
        expect(await get(page, () => shoot(Math.PI, 1))).toBe(false);
        expect(await get(page, () => game.world.balls[0].vx)).toBe(before);
    });

    test('the menu stops the balls and Continue sets them going again', async ({ page }) => {
        await page.keyboard.press('Enter');
        await play(page, 0.1);
        await page.keyboard.press('m');
        const at = await get(page, () => game.world.balls[0].x);
        await play(page, 1);
        expect(await get(page, () => game.world.balls[0].x)).toBe(at);
        await page.locator('#btn-duo').click();
        await play(page, 0.1);
        expect(await get(page, () => game.world.balls[0].x)).not.toBe(at);
    });
});

test.describe('two players', () => {
    test.beforeEach(async ({ page }) => {
        await open(page);
        await startDuo(page);
    });

    test('shows whose turn it is, the groups and how many are left', async ({ page }) => {
        await expect(page.locator('#p1')).toHaveClass(/active/);
        await expect(page.locator('#p1-group')).toHaveText('Open table');
        await lay(page, { 0: [200, 220], 1: [60, 60], 2: [60, 90], 9: [300, 60] }, { turn: 1 });
        await expect(page.locator('#p2')).toHaveClass(/active/);
        await expect(page.locator('#p1-group')).toHaveText('Solids, 2 left');
        await expect(page.locator('#p2-group')).toHaveText('Stripes, 1 left');
        await expect(page.locator('.solo').first()).toBeHidden();
    });

    test('names the winner and offers a rematch', async ({ page }) => {
        await potShot(page, 8, { turn: 1, others: { 1: [60, 60] } });
        await play(page, 3);
        await expect(page.locator('#overlay-title')).toHaveText('Player 2 wins');
        await begin(page);
        expect(await get(page, () => [game.state, game.world.live.length, game.winner])).toEqual(['aiming', 16, null]);
        expect(await get(page, () => localStorage.getItem('pool.scores'))).toBeNull();
    });

    test('leaves no trace on the menu once it is over', async ({ page }) => {
        await potShot(page, 8, { others: { 9: [60, 60] } });
        await play(page, 3);
        await page.locator('#btn-home').click();
        await expect(page.locator('#p2-name')).toHaveText('Toby');
        await expect(page.locator('#message')).toBeEmpty();
    });

    test('R racks up again, but only when pressed twice', async ({ page }) => {
        await lay(page, { 0: [200, 220], 1: [60, 60] });
        await page.keyboard.press('r');
        await expect(page.locator('#message')).toContainText('again');
        expect(await get(page, () => game.world.live.length)).toBe(3);
        await page.keyboard.press('r');
        expect(await get(page, () => game.world.live.length)).toBe(16);
    });

    test('is saved, apart from the journey', async ({ page }) => {
        await lay(page, { 0: [200, 220], 1: [60, 60] }, { turn: 1 });
        await page.reload();
        await expect(page.locator('#btn-duo')).toHaveText('Two players: continue');
        await expect(page.locator('#btn-start')).toHaveText('Begin');
        await page.locator('#btn-duo').click();
        expect(await get(page, () => [game.world.live.length, game.match.turn])).toEqual([3, 1]);
    });
});

test.describe('the journey', () => {
    test('you break in the first room, and your rival breaks in the second', async ({ page }) => {
        await open(page, { [KEYS.reached]: '2' });
        await page.locator('#btn-prev').click();
        await begin(page);
        expect(await get(page, () => game.match.turn)).toBe(0);
        await win(page);
        await begin(page);
        await expect(page.locator('#room')).toHaveText('2/12');
        expect(await get(page, () => game.match.turn)).toBe(1);
        await play(page, 1.6); // looks, turns the cue, shoots
        expect(await get(page, () => game.state)).toBe('rolling');
    });

    test('your rival plays alone, and you cannot play for them', async ({ page }) => {
        await open(page);
        await begin(page);
        await lay(page, { 0: [500, 300], 9: [680, 330], 10: [200, 100], 1: [300, 100] }, { turn: 1 });
        await expect(page.locator('#message')).toContainText('Toby');
        const aim = await get(page, () => game.aim);
        await page.keyboard.press('Enter');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.down('Space');
        expect(await get(page, () => [game.state, game.charging, game.aim])).toEqual(['aiming', false, aim]);
        await page.keyboard.up('Space');
        await play(page, 3);
        expect(await get(page, () => [game.world.balls[0].x, game.world.balls[0].y])).not.toEqual([500, 300]); // struck, if not well
    });

    test('a win pays for the room, your balls and those left to your rival', async ({ page }) => {
        await open(page);
        await begin(page);
        await win(page);
        await expect(page.locator('#overlay-title')).toHaveText('You win');
        await expect(page.locator('#score')).toHaveText('220'); // 100 + 20 + 7 x 10 + 2 x 15
        await begin(page);
        expect(await stored(page, KEYS.journey)).toMatchObject({ room: 2, score: 220, tries: 3 });
        expect(await stored(page, KEYS.reached)).toBe(2);
    });

    test('each foul takes off 5', async ({ page }) => {
        await open(page);
        await begin(page);
        await lay(page, { 0: [200, 350], 1: [400, 100] });
        await page.evaluate(() => shoot(0, 0.15));
        await settle(page);
        await win(page);
        await expect(page.locator('#score')).toHaveText('215');
    });

    test('a loss takes a try but keeps points for your balls, and the third ends it', async ({ page }) => {
        await open(page);
        await begin(page);
        await lose(page);
        await expect(page.locator('#overlay-title')).toHaveText('Toby wins');
        await expect(page.locator('#tries')).toHaveText('2');
        await expect(page.locator('#score')).toHaveText('50');
        await begin(page);
        await lose(page);
        await begin(page);
        await lose(page);
        await expect(page.locator('#overlay-title')).toHaveText('The journey ends');
        await expect(page.locator('#name-form')).toBeVisible();
        await page.locator('#name-input').fill('  Ruth ');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toContainText('Ruth');
        expect(await stored(page, KEYS.scores)).toEqual([{ name: 'Ruth', score: 150, room: 1 }]);
        expect(await stored(page, KEYS.journey)).toBeNull();
    });

    test('winning the twelfth room finishes the journey', async ({ page }) => {
        await open(page, { [KEYS.reached]: '12' });
        await begin(page);
        await win(page);
        await expect(page.locator('#overlay-title')).toHaveText('All twelve rooms');
        await expect(page.locator('#name-form')).toBeVisible();
    });

    test('ending it takes two presses', async ({ page }) => {
        await open(page);
        await begin(page);
        await page.locator('#btn-menu').click();
        await page.locator('#btn-end').click();
        await expect(page.locator('#btn-end')).toHaveText('Press again to end');
        await page.keyboard.press('Escape');
        expect(await get(page, () => game.state)).toBe('aiming');
    });

    test('can be ended by choice, which signs the score', async ({ page }) => {
        await open(page);
        await begin(page);
        await win(page);
        await page.locator('#btn-home').click();
        await page.locator('#btn-end').dblclick();
        await expect(page.locator('#name-input')).toBeFocused();
        await page.keyboard.type('Ana');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toContainText('220');
    });
});

test.describe('the top five', () => {
    const ended = (score) => ({ [KEYS.scores]: five, [KEYS.reached]: '3', [KEYS.journey]: { room: 3, score, tries: 1, fouls: 0, table: null } });
    const end = async (page) => {
        await page.locator('#btn-end').dblclick();
    };

    test('a better score pushes the lowest out', async ({ page }) => {
        await open(page, ended(600));
        await end(page);
        await page.locator('#name-input').fill('Naomi');
        await page.keyboard.press('Enter');
        const list = await stored(page, KEYS.scores);
        expect(list.map((s) => s.score)).toEqual([900, 700, 600, 500, 300]);
        expect(list[2]).toEqual({ name: 'Naomi', score: 600, room: 3 });
    });

    test('a score too low is not asked for a name', async ({ page }) => {
        await open(page, ended(100)); // equal to the fifth, which was there first
        await end(page);
        await expect(page.locator('#name-form')).toBeHidden();
        await expect(page.locator('#scores tbody tr')).toHaveCount(5);
        expect(await stored(page, KEYS.scores)).toEqual(five);
    });

    test('a name is remembered, kept short and shown as plain text', async ({ page }) => {
        await open(page, { ...ended(600), [KEYS.name]: '<b>Bo</b>' });
        await end(page);
        await expect(page.locator('#name-input')).toHaveValue('<b>Bo</b>');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toContainText('<b>Bo</b>');
    });

    test('a score left unsigned is kept under the last name', async ({ page }) => {
        await open(page, { ...ended(600), [KEYS.name]: 'Boaz' });
        await end(page);
        await page.reload();
        expect((await stored(page, KEYS.scores))[2]).toEqual({ name: 'Boaz', score: 600, room: 3 });
        await expect(page.locator('#btn-start')).toHaveText('Begin');
    });

    test('works for as long as the page is open when storage is blocked', async ({ page }) => {
        await page.addInitScript(() => {
            for (const m of ['getItem', 'setItem', 'removeItem']) Storage.prototype[m] = () => { throw new Error('blocked'); };
        });
        page.gameErrors = [];
        await page.goto(GAME_URL);
        await begin(page);
        await win(page);
        await page.locator('#btn-home').click();
        await page.locator('#btn-end').dblclick();
        await page.locator('#name-input').fill('Ruth');
        await page.keyboard.press('Enter');
        await expect(page.locator('#scores .mine')).toContainText('Ruth');
    });
});

test.describe('saving', () => {
    test('a table goes on where it was left', async ({ page }) => {
        await open(page);
        await begin(page);
        await lay(page, { 0: [200, 220], 1: [333, 99], 9: [60, 60] });
        await page.reload();
        await page.locator('#btn-start').click();
        expect(await get(page, () => [game.world.balls[1].x, game.world.live.length, game.match.groups[0]])).toEqual([333, 4, 'solid']);
    });

    test('closing the page does not take back a shot: it ends the same', async ({ page }) => {
        await open(page);
        await startDuo(page);
        await page.evaluate(() => { shoot(0.02, 0.9); });
        const ending = await get(page, () => {
            const world = game.world.copy();
            world.run();
            return JSON.stringify(world.save());
        });
        await play(page, 0.3);
        await page.reload();
        await page.locator('#btn-duo').click();
        expect(await get(page, () => game.state)).toBe('rolling');
        expect(await get(page, () => {
            const world = game.world.copy();
            world.run();
            return JSON.stringify(world.save());
        })).toBe(ending);
    });

    const spoilt = [
        'nonsense', '[]', '{"room":99}', '{"room":1,"score":-4,"tries":3,"fouls":0}', '{"room":1,"score":0,"tries":0,"fouls":0}',
        '{"room":1,"score":0,"tries":3,"fouls":0,"table":{"balls":[[1,2]]}}',
        JSON.stringify({ room: 1, score: 0, tries: 3, fouls: 0, table: { balls: Array(16).fill([300, 200]), groups: [null, null], turn: 0, broken: true, shot: null } }),
    ];
    for (const [i, text] of spoilt.entries()) {
        test(`a spoilt save is passed over (${i + 1})`, async ({ page }) => {
            await open(page, { [KEYS.journey]: text, [KEYS.duo]: text, [KEYS.scores]: text, [KEYS.reached]: 'x' });
            await expect(page.locator('#btn-start')).toHaveText('Begin');
            await begin(page);
            expect(await get(page, () => game.world.live.length)).toBe(16);
        });
    }
});

test.describe('fitting the window', () => {
    for (const [width, height] of [[1280, 720], [1920, 1080], [800, 600], [600, 900], [700, 340], [320, 568], [568, 320]]) {
        test(`everything shows at ${width} by ${height}`, async ({ page }) => {
            await page.setViewportSize({ width, height });
            await open(page);
            await begin(page);
            await page.clock.runFor(500);
            const r = await get(page, () => {
                const inside = [...document.querySelectorAll('#canvas, .hud, .panels, #message, .controls')].every((el) => {
                    const b = el.getBoundingClientRect();
                    return b.left >= -0.5 && b.top >= -0.5 && b.right <= innerWidth + 0.5 && b.bottom <= innerHeight + 0.5;
                });
                return { inside, scroll: document.documentElement.scrollHeight <= innerHeight, ball: R * view.scale * 2 };
            });
            expect(r.inside).toBe(true);
            expect(r.scroll).toBe(true);
            expect(r.ball).toBeGreaterThan(7);
        });
    }

    test('the table stands on end in a tall window, and the mouse still aims true', async ({ page }) => {
        await page.setViewportSize({ width: 600, height: 900 });
        await open(page);
        await startDuo(page);
        await page.clock.runFor(500);
        expect(await get(page, () => view.h > view.w)).toBe(true);
        const box = await page.locator('#canvas').boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + 5); // straight up the table, at the rack
        expect(Math.abs(await get(page, () => game.aim))).toBeLessThan(0.02);
    });
});

test('the game browser lists the game', async () => {
    const games = require('../../game-browser/src/assets/games.json');
    expect(games.find((g) => g.dir === 'Pool').description).toMatch(/twelve/i);
});
