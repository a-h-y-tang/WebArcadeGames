// Handfuls of Purpose: the rules of the dice. Nothing here touches the page.

const DICE = 6;
const FACES = [1, 2, 3, 4, 5, 6];

/** How many of each face there are, by face: index 0 is not used. */
function countFaces(dice) {
    const counts = [0, 0, 0, 0, 0, 0, 0];
    for (const face of dice) counts[face]++;
    return counts;
}

/** A straight or three pairs, which score only with all six dice. */
function isWholeSet(dice) {
    const counts = countFaces(dice);
    return dice.length === DICE
        && (FACES.every((f) => counts[f] === 1) || FACES.filter((f) => counts[f] === 2).length === 3);
}

/** What these dice are worth together, and whether every one of them counts. */
function scoreDice(dice) {
    if (isWholeSet(dice)) return { score: 1500, allUsed: true };
    const counts = countFaces(dice);
    let score = 0;
    let used = 0;
    for (const face of FACES) {
        const n = counts[face];
        if (n >= 3) score += n === 3 ? (face === 1 ? 1000 : face * 100) : (n - 3) * 1000;
        else if (face === 1) score += n * 100;
        else if (face === 5) score += n * 50;
        else continue;
        used += n;
    }
    return { score, allUsed: dice.length > 0 && used === dice.length };
}

const hasScore = (dice) => scoreDice(dice).score > 0;

/** For each die of a throw, whether it can be part of anything that scores. */
function scorers(dice) {
    if (isWholeSet(dice)) return dice.map(() => true);
    const counts = countFaces(dice);
    return dice.map((face) => face === 1 || face === 5 || counts[face] >= 3);
}

/** How often a throw of n dice scores nothing, in percent, from trying every throw. */
function emptyPercent(n) {
    const throws = 6 ** n;
    let empty = 0;
    for (let t = 0; t < throws; t++) {
        const dice = [];
        for (let i = 0, rest = t; i < n; i++, rest = Math.floor(rest / 6)) dice.push(1 + (rest % 6));
        if (!hasScore(dice)) empty++;
    }
    return Math.round((empty * 100) / throws);
}

/** For a throw of 1 to 6 dice: EMPTY_PERCENT[n]. */
const EMPTY_PERCENT = [0, ...FACES.map(emptyPercent)];
