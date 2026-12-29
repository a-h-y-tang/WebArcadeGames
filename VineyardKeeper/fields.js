// Vineyard Keeper: the twelve vineyards. Verses are from the King James Version,
// some cut short.
//
// pace          ms a caterpillar takes to crawl one cell
// caterpillars  the length of each
// hopperEvery   ms between grasshoppers, if any come
// snailEvery    ms between snails, if any come
// planted       whether a cluster grows at a cell, for rows PLANT_TOP to PLANT_END
// soil          the ground, from the far end to the near one

const PLANT_TOP = 2;
const PLANT_END = 22;

const FIELDS = [
    {
        name: 'Brook of Eshcol', soil: ['#3d4a2a', '#33261a'],
        verse: 'And they came unto the brook of Eshcol, and cut down from thence a branch with one cluster of grapes.', ref: 'Numbers 13:23',
        pace: 165, caterpillars: [10],
        planted: (x, y) => y % 4 === 3 && x % 6 === (y % 8 === 3 ? 3 : 0),
    },
    {
        name: 'Planted Vine', soil: ['#4a3f24', '#38271a'],
        verse: 'Thou preparedst room before it, and didst cause it to take deep root, and it filled the land.', ref: 'Psalm 80:9',
        pace: 154, caterpillars: [12],
        planted: (x, y) => x % 5 === 2 && y % 4 < 2,
    },
    {
        name: 'Vineyard in Jezreel', soil: ['#57402a', '#3a2519'],
        verse: 'Naboth the Jezreelite had a vineyard, which was in Jezreel.', ref: '1 Kings 21:1',
        pace: 144, caterpillars: [14], hopperEvery: 8000,
        planted: (x, y) => y % 4 === 0 && x % 3 === (y / 4) % 3,
    },
    {
        name: 'Fenced Vineyard', soil: ['#4b4636', '#352a20'],
        verse: 'And he fenced it, and gathered out the stones thereof, and planted it with the choicest vine.', ref: 'Isaiah 5:2',
        pace: 134, caterpillars: [15], hopperEvery: 7600,
        planted: (x, y) => {
            const ring = Math.max(Math.abs(x - 12), Math.abs(y - 12));
            return (ring === 9 || ring === 4) && (x + y) % 2 === 0;
        },
    },
    {
        name: 'Great Waters', soil: ['#28505a', '#2c2f24'],
        verse: 'It was planted in a good soil by great waters, that it might bring forth branches.', ref: 'Ezekiel 17:8',
        pace: 125, caterpillars: [16], hopperEvery: 7200,
        planted: (x, y) => x % 2 === 0 && (y - 4 - Math.round(1.6 * Math.sin(x * 0.6))) % 5 === 0,
    },
    {
        name: 'Broken Wall', soil: ['#4c4a3c', '#332a20'],
        verse: 'And, lo, it was all grown over with thorns, and nettles had covered the face thereof, and the stone wall thereof was broken down.', ref: 'Proverbs 24:31',
        pace: 116, caterpillars: [18], hopperEvery: 6800, snailEvery: 7000,
        planted: (x, y) => (x * 7 + y * 13) % 11 === 0,
    },
    {
        name: 'Gleaners’ Vineyard', soil: ['#5a4a22', '#3b2918'],
        verse: 'And thou shalt not glean thy vineyard, neither shalt thou gather every grape of thy vineyard.', ref: 'Leviticus 19:10',
        pace: 108, caterpillars: [19], hopperEvery: 6400, snailEvery: 6700,
        planted: (x, y) => Math.abs(x - 12) + Math.abs(y - 12) <= 13 && (x + y) % 3 === 0 && (x - y + 24) % 4 === 0,
    },
    {
        name: 'Labourers’ Vineyard', soil: ['#6b4a2a', '#3d2517'],
        verse: 'The kingdom of heaven is like unto a man that is an householder, which went out early in the morning to hire labourers into his vineyard.', ref: 'Matthew 20:1',
        pace: 100, caterpillars: [20], hopperEvery: 6000, snailEvery: 6400,
        planted: (x, y) => y % 4 !== 3 && x % 6 === (Math.floor(y / 4) % 2 ? 1 : 4),
    },
    {
        name: 'Mountains of Samaria', soil: ['#3f4f5c', '#33291f'],
        verse: 'Thou shalt yet plant vines upon the mountains of Samaria.', ref: 'Jeremiah 31:5',
        pace: 93, caterpillars: [11, 11], hopperEvery: 5600, snailEvery: 6100,
        planted: (x, y) => x % 2 === 0 && (y - Math.abs((x % 12) - 6)) % 6 === 0,
    },
    {
        name: 'Dew of Heaven', soil: ['#2f4a63', '#2d2a22'],
        verse: 'The vine shall give her fruit, and the ground shall give her increase, and the heavens shall give their dew.', ref: 'Zechariah 8:12',
        pace: 86, caterpillars: [12, 12], hopperEvery: 5200, snailEvery: 5800,
        planted: (x, y) => (x % 4 === 0 && y % 4 === 2) || (x % 4 === 2 && y % 8 === 4),
    },
    {
        name: 'Night and Day', soil: ['#232c52', '#2b2320'],
        verse: 'I the LORD do keep it; I will water it every moment: lest any hurt it, I will keep it night and day.', ref: 'Isaiah 27:3',
        pace: 80, caterpillars: [14, 14], hopperEvery: 4800, snailEvery: 5500,
        planted: (x, y) => [3, 7, 11].includes(Math.abs(x - 12) + Math.abs(y - 12)) && x % 2 === 0,
    },
    {
        name: 'Vine and Fig Tree', soil: ['#6a5330', '#3a2a18'],
        verse: 'But they shall sit every man under his vine and under his fig tree; and none shall make them afraid.', ref: 'Micah 4:4',
        pace: 74, caterpillars: [15, 15], hopperEvery: 4500, snailEvery: 5200,
        planted: (x, y) => {
            const crown = (x - 12) ** 2 + (y - 9) ** 2;
            if (y > 15) return Math.abs(x - 12) === 1 && y % 2 === 0;
            if (Math.abs(x - 12) > 8) return y % 3 === 0 && x % 3 === 0;
            return crown <= 40 && (x + y) % 3 === 0;
        },
    },
];

// On the menu, and at the end.
const PROMISE = {
    verse: 'And I will rebuke the devourer for your sakes, and he shall not destroy the fruits of your ground.',
    ref: 'Malachi 3:11',
};
