// Noah's Ark Pairs: the boards and the rules. Nothing here touches the page.

/** Every picture that can be on a card, by its id. */
const KINDS = {
    // beasts
    lion: { face: '🦁', name: 'lion', group: 'beasts' },
    elephant: { face: '🐘', name: 'elephant', group: 'beasts' },
    giraffe: { face: '🦒', name: 'giraffe', group: 'beasts' },
    bear: { face: '🐻', name: 'bear', group: 'beasts' },
    zebra: { face: '🦓', name: 'zebra', group: 'beasts' },
    tiger: { face: '🐅', name: 'tiger', group: 'beasts' },
    leopard: { face: '🐆', name: 'leopard', group: 'beasts' },
    wolf: { face: '🐺', name: 'wolf', group: 'beasts' },
    fox: { face: '🦊', name: 'fox', group: 'beasts' },
    rhino: { face: '🦏', name: 'rhino', group: 'beasts' },
    hippo: { face: '🦛', name: 'hippo', group: 'beasts' },
    gorilla: { face: '🦍', name: 'gorilla', group: 'beasts' },
    monkey: { face: '🐒', name: 'monkey', group: 'beasts' },
    kangaroo: { face: '🦘', name: 'kangaroo', group: 'beasts' },
    panda: { face: '🐼', name: 'panda', group: 'beasts' },
    koala: { face: '🐨', name: 'koala', group: 'beasts' },
    hedgehog: { face: '🦔', name: 'hedgehog', group: 'beasts' },
    rabbit: { face: '🐇', name: 'rabbit', group: 'beasts' },
    otter: { face: '🦦', name: 'otter', group: 'beasts' },
    boar: { face: '🐗', name: 'boar', group: 'beasts' },
    // cattle, and the other animals of the farm
    sheep: { face: '🐑', name: 'sheep', group: 'cattle' },
    ram: { face: '🐏', name: 'ram', group: 'cattle' },
    goat: { face: '🐐', name: 'goat', group: 'cattle' },
    cow: { face: '🐄', name: 'cow', group: 'cattle' },
    ox: { face: '🐂', name: 'ox', group: 'cattle' },
    buffalo: { face: '🐃', name: 'buffalo', group: 'cattle' },
    camel: { face: '🐫', name: 'camel', group: 'cattle' },
    dromedary: { face: '🐪', name: 'dromedary', group: 'cattle' },
    llama: { face: '🦙', name: 'llama', group: 'cattle' },
    horse: { face: '🐎', name: 'horse', group: 'cattle' },
    deer: { face: '🦌', name: 'deer', group: 'cattle' },
    pig: { face: '🐖', name: 'pig', group: 'cattle' },
    dog: { face: '🐕', name: 'dog', group: 'cattle' },
    cat: { face: '🐈', name: 'cat', group: 'cattle' },
    // birds
    dove: { face: '🕊️', name: 'dove', group: 'birds' },
    eagle: { face: '🦅', name: 'eagle', group: 'birds' },
    owl: { face: '🦉', name: 'owl', group: 'birds' },
    duck: { face: '🦆', name: 'duck', group: 'birds' },
    swan: { face: '🦢', name: 'swan', group: 'birds' },
    peacock: { face: '🦚', name: 'peacock', group: 'birds' },
    parrot: { face: '🦜', name: 'parrot', group: 'birds' },
    rooster: { face: '🐓', name: 'rooster', group: 'birds' },
    turkey: { face: '🦃', name: 'turkey', group: 'birds' },
    penguin: { face: '🐧', name: 'penguin', group: 'birds' },
    flamingo: { face: '🦩', name: 'flamingo', group: 'birds' },
    // things that creep, hop and crawl
    tortoise: { face: '🐢', name: 'tortoise', group: 'creeping' },
    snake: { face: '🐍', name: 'snake', group: 'creeping' },
    lizard: { face: '🦎', name: 'lizard', group: 'creeping' },
    crocodile: { face: '🐊', name: 'crocodile', group: 'creeping' },
    frog: { face: '🐸', name: 'frog', group: 'creeping' },
    snail: { face: '🐌', name: 'snail', group: 'creeping' },
    caterpillar: { face: '🐛', name: 'caterpillar', group: 'creeping' },
    ant: { face: '🐜', name: 'ant', group: 'creeping' },
    bee: { face: '🐝', name: 'bee', group: 'creeping' },
    ladybird: { face: '🐞', name: 'ladybird', group: 'creeping' },
    butterfly: { face: '🦋', name: 'butterfly', group: 'creeping' },
    cricket: { face: '🦗', name: 'cricket', group: 'creeping' },
    spider: { face: '🕷️', name: 'spider', group: 'creeping' },
    scorpion: { face: '🦂', name: 'scorpion', group: 'creeping' },
    // food for the voyage
    grain: { face: '🌾', name: 'grain', group: 'food' },
    bread: { face: '🍞', name: 'bread', group: 'food' },
    grapes: { face: '🍇', name: 'grapes', group: 'food' },
    melon: { face: '🍈', name: 'melon', group: 'food' },
    apple: { face: '🍎', name: 'apple', group: 'food' },
    pear: { face: '🍐', name: 'pear', group: 'food' },
    cherries: { face: '🍒', name: 'cherries', group: 'food' },
    lemon: { face: '🍋', name: 'lemon', group: 'food' },
    cucumber: { face: '🥒', name: 'cucumber', group: 'food' },
    carrot: { face: '🥕', name: 'carrot', group: 'food' },
    onion: { face: '🧅', name: 'onion', group: 'food' },
    garlic: { face: '🧄', name: 'garlic', group: 'food' },
    honey: { face: '🍯', name: 'honey', group: 'food' },
    chestnut: { face: '🌰', name: 'chestnut', group: 'food' },
};

const ANIMALS = ['beasts', 'cattle', 'birds', 'creeping'];

// short x long is the shape of the grid: upright on a tall screen, on its side
// on a wide one. The pictures are drawn at random from `from`, so a small group
// (all cattle, say) is harder than its size suggests. Verses: King James Version.
const BOARDS = [
    { name: 'Two and Two', pairs: 4, short: 2, long: 4, from: ['beasts'], sky: 'clear', ref: 'Genesis 7:9',
        verse: 'There went in two and two unto Noah into the ark, the male and the female, as God had commanded Noah.' },
    { name: 'Cattle after Their Kind', pairs: 6, short: 3, long: 4, from: ['cattle'], sky: 'clear', ref: 'Genesis 6:20',
        verse: 'Of fowls after their kind, and of cattle after their kind, of every creeping thing of the earth after his kind, two of every sort shall come unto thee, to keep them alive.' },
    { name: 'Every Beast', pairs: 8, short: 4, long: 4, from: ['beasts'], sky: 'clear', ref: 'Genesis 7:14',
        verse: 'They, and every beast after his kind, and all the cattle after their kind, and every creeping thing that creepeth upon the earth after his kind, and every fowl after his kind, every bird of every sort.' },
    { name: 'Fowls of the Air', pairs: 8, short: 4, long: 4, from: ['birds'], sky: 'clear', ref: 'Genesis 7:3',
        verse: 'Of fowls also of the air by sevens, the male and the female; to keep seed alive upon the face of all the earth.' },
    { name: 'Every Thing That Creepeth', pairs: 10, short: 4, long: 5, from: ['creeping'], sky: 'cloud', ref: 'Genesis 7:8',
        verse: 'Of clean beasts, and of beasts that are not clean, and of fowls, and of every thing that creepeth upon the earth…' },
    { name: 'Food for the Voyage', pairs: 10, short: 4, long: 5, from: ['food'], sky: 'cloud', ref: 'Genesis 6:21',
        verse: 'And take thou unto thee of all food that is eaten, and thou shalt gather it to thee; and it shall be for food for thee, and for them.' },
    { name: 'The Lord Shut Him In', pairs: 12, short: 4, long: 6, from: ['beasts'], sky: 'cloud', ref: 'Genesis 7:16',
        verse: 'And they that went in, went in male and female of all flesh, as God had commanded him: and the LORD shut him in.' },
    { name: 'Forty Days and Forty Nights', pairs: 12, short: 4, long: 6, from: ['cattle'], sky: 'rain', ref: 'Genesis 7:12',
        verse: 'And the rain was upon the earth forty days and forty nights.' },
    { name: 'Upon the Face of the Waters', pairs: 14, short: 4, long: 7, from: ANIMALS, sky: 'rain', ref: 'Genesis 7:18',
        verse: 'And the waters prevailed, and were increased greatly upon the earth; and the ark went upon the face of the waters.' },
    { name: 'God Remembered Noah', pairs: 15, short: 5, long: 6, from: ANIMALS, sky: 'dawn', ref: 'Genesis 8:1',
        verse: 'And God remembered Noah, and every living thing, and all the cattle that was with him in the ark: and God made a wind to pass over the earth, and the waters asswaged;' },
    { name: 'An Olive Leaf', pairs: 18, short: 4, long: 9, from: ['birds', 'creeping'], sky: 'dawn', ref: 'Genesis 8:11',
        verse: 'And the dove came in to him in the evening; and, lo, in her mouth was an olive leaf pluckt off: so Noah knew that the waters were abated from off the earth.' },
    { name: 'The Bow in the Cloud', pairs: 20, short: 5, long: 8, from: ANIMALS, sky: 'bow', ref: 'Genesis 9:13',
        verse: 'I do set my bow in the cloud, and it shall be for a token of a covenant between me and the earth.' },
];

const PAIR_POINTS = 100;
const SLIP_COST = 25;
const LEAST_PAIR_POINTS = 20;

/** Fisher-Yates, in place. */
function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
}

/** A fresh board. `found` and `seen` hold the positions of cards. */
function deal(level) {
    const { pairs, from } = BOARDS[level];
    const pool = Object.keys(KINDS).filter((id) => from.includes(KINDS[id].group));
    const ids = shuffle(pool).slice(0, pairs);
    return { level, deck: shuffle([...ids, ...ids]), found: [], seen: [], first: null, moves: 0, slips: 0 };
}

/**
 * Turns card `i` up, changing `b`. Returns null if it cannot be turned, or
 * { kind: 'first' }, { kind: 'pair', cards } or { kind: 'miss', cards, slip }.
 *
 * A slip is a miss that memory could have avoided: the first card's partner had
 * been seen, or the second card had been, so the player could have known.
 * Missing with cards nobody had seen is only luck, and costs nothing.
 */
function turnOver(b, i) {
    if (!(i in b.deck) || i === b.first || b.found.includes(i)) return null;
    const known = b.seen.includes(i);
    if (!known) b.seen.push(i);
    if (b.first === null) {
        b.first = i;
        return { kind: 'first' };
    }
    const cards = [b.first, i];
    b.first = null;
    b.moves++;
    if (b.deck[cards[0]] === b.deck[i]) {
        b.found.push(...cards);
        return { kind: 'pair', cards };
    }
    const partner = b.deck.findIndex((id, at) => id === b.deck[cards[0]] && at !== cards[0]);
    const slip = known || b.seen.includes(partner);
    if (slip) b.slips++;
    return { kind: 'miss', cards, slip };
}

const isCleared = (b) => b.found.length === b.deck.length;

const boardPoints = (level, slips) => {
    const { pairs } = BOARDS[level];
    return Math.max(pairs * LEAST_PAIR_POINTS, pairs * PAIR_POINTS - slips * SLIP_COST);
};
