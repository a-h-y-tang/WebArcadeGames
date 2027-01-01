// Leaped over a Wall: the levels. A hundred of them walk through Psalm 18 in verse order, each
// named with words of the King James text; ten hidden ones are named from Habakkuk 3.

/** What a press does changes with the mode. The words for them are all in Psalm 18. */
const MODES = {
    run: { label: 'RUN' },                               // v. 29: jump, from the ground
    wind: { label: 'WIND', color: '#ff00bb' },           // v. 10: rise while held
    lightning: { label: 'LIGHTNING', color: '#00ff66' }, // v. 14: slant up while held, down when not
    hail: { label: 'HAIL', color: '#ff5555' },           // v. 12: fall the other way
    cloud: { label: 'CLOUD', color: '#ffaa00' },         // v. 12: puff up, in the air too
};
const MODE_ORDER = ['run', 'wind', 'lightning', 'hail', 'cloud'];

const PSALM_18 = [
    [1, 'I will love thee'], [1, 'O LORD, my strength'],
    [2, 'The LORD is my rock'], [2, 'My fortress'], [2, 'My deliverer'], [2, 'In whom I will trust'],
    [2, 'The horn of my salvation'], [2, 'My high tower'],
    [3, 'I will call upon the LORD'], [3, 'Worthy to be praised'], [3, 'So shall I be saved'],
    [6, 'In my distress'], [6, 'He heard my voice'], [6, 'Out of his temple'], [6, 'My cry came before him'],
    [7, 'The earth shook and trembled'], [7, 'The foundations also of the hills'],
    [9, 'He bowed the heavens'], [9, 'And came down'], [9, 'Under his feet'],
    [10, 'He rode upon a cherub'], [10, 'And did fly'], [10, 'The wings of the wind'],
    [11, 'His secret place'], [11, 'His pavilion round about him'], [11, 'Dark waters'], [11, 'Thick clouds of the skies'],
    [12, 'At the brightness'], [12, 'His thick clouds passed'], [12, 'Hail stones and coals of fire'],
    [13, 'Thundered in the heavens'], [13, 'The Highest gave his voice'],
    [14, 'He sent out his arrows'], [14, 'He shot out lightnings'],
    [15, 'The channels of waters'], [15, 'The foundations of the world'],
    [16, 'He sent from above'], [16, 'He took me'], [16, 'Out of many waters'],
    [17, 'He delivered me'], [17, 'Too strong for me'],
    [18, 'The day of my calamity'], [18, 'The LORD was my stay'],
    [19, 'He brought me forth'], [19, 'Into a large place'], [19, 'He delighted in me'],
    [20, 'The cleanness of my hands'], [21, 'The ways of the LORD'],
    [22, 'His statutes'], [23, 'Upright before him'],
    [25, 'With the merciful'], [25, 'With an upright man'], [26, 'With the pure'],
    [27, 'The afflicted people'],
    [28, 'Thou wilt light my candle'], [28, 'Enlighten my darkness'],
    [29, 'Run through a troop'], [29, 'Leaped over a wall'],
    [30, 'His way is perfect'], [30, 'The word of the LORD'], [30, 'Those that trust in him'],
    [31, 'Who is a rock'], [31, 'Save our God'],
    [32, 'God that girdeth me'], [32, 'My way perfect'],
    [33, "Feet like hinds' feet"], [33, 'Upon my high places'],
    [34, 'He teacheth my hands'], [34, 'A bow of steel'],
    [35, 'The shield of thy salvation'], [35, 'Thy right hand'], [35, 'Hath holden me up'],
    [35, 'Thy gentleness'], [35, 'Hath made me great'],
    [36, 'Thou hast enlarged my steps'], [36, 'My feet did not slip'],
    [39, 'Girded me with strength'], [42, 'Dust before the wind'],
    [43, 'The strivings of the people'], [43, 'Whom I have not known'],
    [44, 'As soon as they hear'], [45, 'Out of their close places'],
    [46, 'The LORD liveth'], [46, 'Blessed be my rock'], [46, 'The God of my salvation'], [46, 'Be exalted'],
    [48, 'From mine enemies'], [48, 'Thou liftest me up'], [48, 'Thou hast delivered me'],
    [49, 'Will I give thanks'], [49, 'Unto thee, O LORD'], [49, 'Sing praises'], [49, 'Unto thy name'],
    [50, 'Great deliverance'], [50, 'Giveth he to his king'], [50, 'Sheweth mercy'], [50, 'His anointed'],
    [50, 'To David'], [50, 'And to his seed'], [50, 'For evermore'],
];

/** Each level's course is built from a seed, so it is the same course every time. tests/find-seeds.js chose these. */
const SEEDS = [
    100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1100, 1200, 1300, 1400, 1500,
    1600, 1700, 1800, 1900, 2000, 2100, 2200, 2300, 2400, 2500, 2601, 2701, 2800, 2900, 3000,
    3100, 3200, 3300, 3400, 3500, 3600, 3704, 3800, 3900, 4000, 4100, 4202, 4302, 4400, 4501,
    4600, 4700, 4809, 4902, 5000, 5100, 5204, 5300, 5406, 5500, 5600, 5701, 5800, 5900, 6000,
    6100, 6200, 6300, 6400, 6500, 6600, 6700, 6808, 6905, 7001, 7100, 7200, 7300, 7400, 7500,
    7601, 7700, 7804, 7901, 8009, 8101, 8200, 8302, 8401, 8509, 8600, 8700, 8800, 8900, 9004,
    9107, 9200, 9302, 9400, 9501, 9600, 9701, 9800, 9900, 10005, 10100, 10200, 10302, 10400, 10500,
    10600, 10700, 10801, 10901, 11000,
];

const STANDARD = PSALM_18.map(([verse, name], i) => {
    const progress = i / 99;
    const curve = Math.pow(progress, 1.5);
    const last = i === 99;
    const hue = 180 - progress * 180;
    return {
        name, ref: `Psalm 18:${verse}`, secret: false,
        difficulty: progress,
        color: last ? '#ffffff' : `hsl(${hue}, 100%, 55%)`,
        bg: last ? '#000000' : `hsl(${hue}, 40%, 4%)`,
        speed: 380 + curve * 750, grav: 2500 + curve * 4000, jump: -880 - curve * 500,
        seq: last ? ['run', 'wind', 'hail', 'cloud', 'lightning', 'wind', 'hail', 'run']
            : ['run', ...[1, 2, 3].map((n) => MODE_ORDER[(i + n) % 5])],
    };
});

// lock: { coins: n } opens with n coins in the bank; { clear: n } once level n is cleared.
const HIDDEN = [
    { verse: 2, name: 'Revive thy work', color: '#ff00ff', bg: '#12001a', speed: 650, grav: 3600, jump: -960, seq: ['lightning', 'cloud', 'wind', 'lightning'], lock: { coins: 15 } },
    { verse: 3, name: 'The earth was full of his praise', color: '#ff3300', bg: '#1a0500', speed: 720, grav: 4000, jump: -1050, seq: ['run', 'lightning', 'hail', 'run'], lock: { coins: 40 } },
    { verse: 4, name: 'His brightness was as the light', color: '#00ffcc', bg: '#001a14', speed: 800, grav: 4500, jump: -1150, seq: ['lightning', 'wind', 'cloud', 'hail'], lock: { clear: 1 } },
    { verse: 6, name: 'The everlasting mountains', color: '#cc00ff', bg: '#1a000d', speed: 750, grav: 3800, jump: -980, seq: ['cloud', 'wind', 'lightning', 'wind'], lock: { clear: 10 } },
    { verse: 10, name: 'The deep uttered his voice', color: '#ffffff', bg: '#05051a', speed: 600, grav: 5500, jump: -1200, seq: ['run', 'hail', 'run', 'hail'], lock: { coins: 60 } },
    { verse: 11, name: 'The sun and moon stood still', color: '#ffff00', bg: '#1a1a00', speed: 850, grav: 2500, jump: -800, seq: ['wind', 'cloud', 'wind', 'cloud'], lock: { coins: 75 } },
    { verse: 15, name: 'The heap of great waters', color: '#7f93ad', bg: '#000000', speed: 900, grav: 1800, jump: -700, seq: ['run', 'run', 'run', 'run'], lock: { clear: 50 } },
    { verse: 17, name: 'Although the fig tree shall not blossom', color: '#00ff66', bg: '#001a05', speed: 700, grav: 3200, jump: -900, seq: ['cloud', 'lightning', 'hail', 'lightning'], lock: { coins: 90 } },
    { verse: 18, name: 'Yet I will rejoice in the LORD', color: '#ff5500', bg: '#1a0505', speed: 1000, grav: 4000, jump: -1000, seq: ['run', 'wind', 'cloud', 'lightning'], lock: { clear: 90 } },
    { verse: 19, name: 'Mine high places', color: '#ff4444', bg: '#220000', speed: 1100, grav: 5000, jump: -1200, seq: ['lightning', 'cloud', 'wind', 'run'], lock: { coins: 100 } },
].map(({ verse, ...level }) => ({ ...level, ref: `Habakkuk 3:${verse}`, secret: true, difficulty: 1 }));

const LEVELS = [...STANDARD, ...HIDDEN];
LEVELS.forEach((level, i) => { level.index = i; level.seed = SEEDS[i] ?? i + 1; });
