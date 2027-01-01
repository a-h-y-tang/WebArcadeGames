// Hearts: the computer players. They see their own cards and the cards
// already played, never anybody else's hand.

// aimsPoints: passes the queen of spades on, and throws points at others.
// counts: remembers what has gone (see sharpPass and sharpPlay).
const LEVELS = {
    gentle: { label: 'Gentle', aimsPoints: false, counts: false },
    club: { label: 'Club', aimsPoints: true, counts: false },
    sharp: { label: 'Sharp', aimsPoints: true, counts: true },
};

/** The level a seat plays at. Your own seat has none, and would play as Club. */
const levelOf = (player) => TABLES[table - 1].seats[player - 1] || 'club';

function cardsOfSuit(hand, suit) {
    return hand.filter((c) => c.suit === suit);
}

function highest(cards) {
    return cards.reduce((best, c) => (c.rank > best.rank ? c : best), cards[0]);
}

function lowest(cards) {
    return cards.reduce((best, c) => (c.rank < best.rank ? c : best), cards[0]);
}

/** Every card already played this hand. */
function cardsSeen() {
    return [...taken.flat(), ...trick.map((t) => t.card)];
}

// Pass the queen if she is thinly guarded, then the high spades, then the
// highest cards from the shortest non-heart suit. Gentle never passes the
// queen on: it would rather carry her itself than hand her to somebody.
function aiChoosePass(player, levelName = levelOf(player)) {
    const level = LEVELS[levelName];
    if (level.counts) return sharpPass(player);
    const hand = hands[player].slice();
    const spades = cardsOfSuit(hand, 'S');
    const chosen = [];

    const take = (card) => {
        if (!card || chosen.length >= 3 || chosen.some((c) => sameCard(c, card))) return;
        chosen.push(card);
    };

    const queen = spades.find(isQueenOfSpades);
    if (level.aimsPoints && queen && spades.length < 4) take(queen);
    for (const rank of [14, 13]) {
        const big = spades.find((c) => c.rank === rank);
        if (big && chosen.length < 3) take(big);
    }

    const rest = hand
        .filter((c) => !chosen.some((x) => sameCard(x, c)))
        // Gentle keeps the queen rather than passing her to anyone.
        .filter((c) => level.aimsPoints || !isQueenOfSpades(c) || hand.length <= 3)
        .sort((a, b) => {
            const suitSize = (card) => cardsOfSuit(hand, card.suit).length;
            if (b.rank !== a.rank) return b.rank - a.rank;
            return suitSize(a) - suitSize(b);
        });
    for (const card of rest) take(card);
    return chosen.slice(0, 3);
}

function aiChoosePlay(player, levelName = levelOf(player)) {
    const level = LEVELS[levelName];
    const options = legalPlays(player);
    if (!options.length) return null;
    if (options.length === 1) return options[0];
    if (level.counts) return sharpPlay(player, options);

    const leading = trick.length === 0;
    if (leading) {
        // Get out of the lead cheaply, and keep off spades while the queen is
        // still about and we hold something she could catch.
        const queenGone = cardsSeen().some(isQueenOfSpades);
        const risky = (card) =>
            card.suit === 'S' && !queenGone && card.rank > 12;
        const safe = options.filter((c) => !risky(c) && c.suit !== 'H');
        const pool = safe.length ? safe : options;
        const bySuitSize = (card) => cardsOfSuit(hands[player], card.suit).length;
        return pool
            .slice()
            .sort((a, b) => a.rank - b.rank || bySuitSize(a) - bySuitSize(b))[0];
    }

    const led = trick[0].card.suit;
    const following = options.filter((c) => c.suit === led);

    if (following.length) {
        const highestSoFar = Math.max(
            ...trick.filter((t) => t.card.suit === led).map((t) => t.card.rank)
        );
        const under = following.filter((c) => c.rank < highestSoFar);
        // Shed the biggest card that still loses the trick.
        if (under.length) return highest(under);
        // Forced to win it: do so as cheaply as possible.
        return lowest(following);
    }

    // Void in the suit led: throw the most dangerous card away.
    if (!level.aimsPoints) {
        // Gentle sheds its own risk but will not put points on the table: the
        // queen and the high hearts stay in its hand while it holds anything
        // else, so nobody is handed thirteen points by a discard.
        const harmless = options.filter((c) => pointsOf(c) === 0);
        if (harmless.length) {
            const bigSpade = harmless.filter((c) => c.suit === 'S' && c.rank > 12);
            return highest(bigSpade.length ? bigSpade : harmless);
        }
        const onlyHearts = options.filter((c) => c.suit === 'H');
        if (onlyHearts.length) return lowest(onlyHearts);
        return options.find(isQueenOfSpades) || highest(options);
    }

    const queen = options.find(isQueenOfSpades);
    if (queen) return queen;
    const bigSpade = options.filter((c) => c.suit === 'S' && c.rank > 12);
    if (bigSpade.length) return highest(bigSpade);
    const hearts = options.filter((c) => c.suit === 'H');
    if (hearts.length) return highest(hearts);
    return highest(options);
}

// ---------------------------------------------------------------------------
// Sharp
// ---------------------------------------------------------------------------

/** The card with the highest `danger`. Between equals, the first. */
function worst(cards, danger) {
    return cards.reduce((a, b) => (danger(b) > danger(a) ? b : a));
}

/**
 * How likely a card is to win a trick in its suit, from 0 to 1: the share of
 * the cards the others still hold in that suit that are lower. If they hold
 * none it is bound to win.
 */
function winningChance(player, card) {
    const known = [...cardsSeen(), ...hands[player]].filter((c) => c.suit === card.suit);
    const out = newDeck().filter((c) => c.suit === card.suit && !known.some((k) => sameCard(k, c)));
    return out.length ? out.filter((c) => c.rank < card.rank).length / out.length : 1;
}

/** Sends the most dangerous cards, emptying a short suit if it can. */
function sharpPass(player) {
    const hand = hands[player];
    const danger = (card) => {
        const length = cardsOfSuit(hand, card.suit).length;
        if (card.suit === 'H') return card.rank;
        if (card.suit !== 'S') return card.rank + 3 * (4 - length);
        if (card.rank < 12) return -10; // small spades guard the queen
        if (length >= 5) return 0;
        return isQueenOfSpades(card) ? 30 : 28;
    };
    return hand.slice().sort((a, b) => danger(b) - danger(a)).slice(0, 3);
}

function sharpPlay(player, options) {
    if (!trick.length) return sharpLead(player, options);
    const following = options.filter((c) => c.suit === trick[0].card.suit);
    return following.length ? sharpFollow(player, following) : sharpDiscard(player, options);
}

/** Leads the card least likely to win the trick. */
function sharpLead(player, options) {
    const queenOut = !cardsSeen().some(isQueenOfSpades);
    const holdsQueen = hands[player].some(isQueenOfSpades);
    const danger = (card) => {
        const chance = winningChance(player, card);
        if (card.suit === 'S' && holdsQueen) return isQueenOfSpades(card) ? 60 : chance + 0.6;
        // Small spades draw the queen out; the king and ace would catch her.
        if (card.suit === 'S' && queenOut) return card.rank > 12 ? 50 : chance / 10 - 0.5;
        const length = cardsOfSuit(hands[player], card.suit).length;
        // Hearts cost something even when they probably lose. Otherwise get
        // rid of high cards and short suits first.
        return chance * (card.suit === 'H' ? 1.25 : 1) + 0.02 * length - 0.01 * card.rank;
    };
    return worst(options, (c) => -danger(c));
}

function sharpFollow(player, following) {
    const top = Math.max(...trick.filter((t) => t.card.suit === trick[0].card.suit).map((t) => t.card.rank));
    const queen = following.find(isQueenOfSpades);
    if (queen && top > 12) return queen;

    const others = following.filter((c) => c !== queen);
    const pool = others.length ? others : following;
    const under = pool.filter((c) => c.rank < top);
    const over = pool.filter((c) => c.rank > top);
    const points = handPoints(trick.map((t) => t.card));
    const last = trick.length === 3;

    if (last && over.length && points > 0 && points < 5 && mightShootMoon(player)) return lowest(over);
    // A trick with nothing in it is a free way to be rid of a high card.
    if ((last && points === 0) || trickNumber === 1) return highest(pool);
    if (under.length) return highest(under);
    return last ? highest(pool) : lowest(pool);
}

/** Has one other player taken every point so far, and a good many of them? */
function mightShootMoon(player) {
    const points = taken.map(handPoints);
    const most = Math.max(...points);
    return most >= 14 && most === points.reduce((a, b) => a + b) && points[player] === 0;
}

/** Throws away the queen, or else the card most likely to win a trick later. */
function sharpDiscard(player, options) {
    const queen = options.find(isQueenOfSpades);
    if (queen) return queen;
    const catchers = options.filter((c) => c.suit === 'S' && c.rank > 12);
    if (catchers.length && !cardsSeen().some(isQueenOfSpades)) return highest(catchers);
    return worst(options, (card) => 10 * winningChance(player, card) + (card.suit === 'H' ? 3 : 0)
        + 0.1 * card.rank - 0.3 * cardsOfSuit(hands[player], card.suit).length);
}
