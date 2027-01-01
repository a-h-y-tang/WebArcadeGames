// Shared by the desktop and phone tests of Hearts.
//
// The rules are functions over plain data, so most tests install an exact deal
// with setupHands() and then ask a question about it. Cards are written as two
// characters: rank (2-9, T, J, Q, K, A) then suit.
const { gameUrl } = require('../../shared/test-helpers/touch');

const URL = gameUrl('Hearts');

/** Opens the game with this much in localStorage, and nobody stopping to think. */
async function open(page, saved = {}) {
    await page.goto(URL);
    if (Object.keys(saved).length) {
        await page.evaluate((s) => {
            for (const [k, v] of Object.entries(s)) {
                localStorage.setItem(`hearts-${k}`, typeof v === 'string' ? v : JSON.stringify(v));
            }
        }, saved);
        await page.reload();
    }
    await page.evaluate(() => { Object.assign(pace, { play: 0, trick: 0 }); });
}

/** Deals exact hands, with the computer players stopped so the test makes every play. */
async function setupHands(page, hands, options = {}) {
    await page.evaluate(
        ([hands, options]) => {
            startGame();
            aiEnabled = false;
            setupHands(hands, options);
        },
        [hands, options]
    );
}

const legalPlays = (page, player) => page.evaluate((p) => legalPlays(p).map(cardName).sort(), player);

const handOf = (page, player) => page.evaluate((p) => hands[p].map(cardName), player);

const play = (page, player, code) => page.evaluate(
    ([p, c]) => playCard(p, hands[p].find((card) => cardName(card) === c)),
    [player, code]
);

/** Where on the page one of your own cards is. */
async function cardSpot(page, code) {
    const spot = await page.evaluate((c) => {
        const at = handCardCentre(c);
        const box = canvas.getBoundingClientRect();
        return at && { x: box.left + at.x, y: box.top + at.y };
    }, code);
    if (!spot) throw new Error(`card ${code} is not in your hand`);
    return spot;
}

async function clickCard(page, code) {
    const spot = await cardSpot(page, code);
    await page.mouse.click(spot.x, spot.y);
}

/** Ends the game under way with these scores and shows the result. */
const finish = (page, final, table = 1) => page.evaluate(([s, t]) => {
    startGame(t);
    aiEnabled = false;
    scores = s;
    finishHand([0, 0, 0, 0]);
    settle();
}, [final, table]);

module.exports = { URL, open, setupHands, legalPlays, handOf, play, cardSpot, clickCard, finish };
