// Dan's Rearguard: sizes, the kinds of beast and the twelve places on the march.

const WIDTH = 640;
const HEIGHT = 480;
const EDGE = 16;                // the rocks round the field, which nothing crosses

/**
 * speed: in pixels a second, at the first place. gain: how much faster at each place after.
 * r: its radius. hits: how many stones drive it off.
 */
const KINDS = {
    scorpion: { speed: 62, gain: 5, r: 11, hits: 1, points: 100 },
    adder: { speed: 38, gain: 2, r: 13, hits: 2, points: 150 },
    ostrich: { speed: 168, gain: 5, r: 12, hits: 1, points: 125 },
    wolf: { speed: 128, gain: 4, r: 11, hits: 1, points: 200 },
};

/**
 * Twelve of the camps in Numbers 33, in its order. `note` is shown as the place begins.
 * At `night` only the ground around the watchman is lit. `wind` pushes stones to the
 * right, in pixels a second each second. `sand` and `rock` are the colours of the ground.
 */
const PLACES = [
    { name: 'Mount Sinai', beasts: { scorpion: 7 }, stragglers: 5, sand: '#d9b477', rock: '#8f6a45',
        note: 'Drive off the scorpions',
        verse: 'The LORD went before them by day in a pillar of a cloud, to lead them the way.', ref: 'Exodus 13:21' },
    { name: 'Kibroth-hattaavah', beasts: { scorpion: 6, ostrich: 2, adder: 1 }, stragglers: 5, sand: '#dcae6c', rock: '#96643a',
        note: 'Ostriches run straight on. Adders spit',
        verse: 'Is the LORD’s hand waxed short?', ref: 'Numbers 11:23' },
    { name: 'Hazeroth', beasts: { scorpion: 7, ostrich: 2, adder: 1, wolf: 1 }, stragglers: 4, sand: '#cfb283', rock: '#7d6a50',
        note: 'A wolf is about',
        verse: 'Now the man Moses was very meek.', ref: 'Numbers 12:3' },
    { name: 'Rithmah', beasts: { scorpion: 6, adder: 4, ostrich: 1, wolf: 2 }, stragglers: 4, sand: '#c9b27c', rock: '#70694a',
        note: 'Adders under the broom bushes',
        verse: 'The LORD is with us: fear them not.', ref: 'Numbers 14:9' },
    { name: 'Rimmon-parez', beasts: { scorpion: 4, ostrich: 9 }, stragglers: 4, sand: '#dba878', rock: '#94553c',
        note: 'The ostriches are running',
        verse: 'The LORD thy God bare thee, as a man doth bear his son.', ref: 'Deuteronomy 1:31' },
    { name: 'Libnah', beasts: { scorpion: 8, adder: 2, wolf: 3 }, stragglers: 4, sand: '#c3b49a', rock: '#6f6a72', night: true,
        note: 'Night has come. The stragglers carry lamps',
        verse: 'He that keepeth Israel shall neither slumber nor sleep.', ref: 'Psalm 121:4' },
    { name: 'Rissah', beasts: { scorpion: 8, adder: 3, ostrich: 3, wolf: 3 }, stragglers: 4, sand: '#d3a55f', rock: '#86562f',
        note: 'Beasts on every side',
        verse: 'Neither did thy foot swell, these forty years.', ref: 'Deuteronomy 8:4' },
    { name: 'Mount Shapher', beasts: { scorpion: 8, adder: 3, ostrich: 4, wolf: 2 }, stragglers: 4, sand: '#cfbd97', rock: '#80745f', wind: 220,
        note: 'The wind carries stones to the right',
        verse: 'A place of refuge, and for a covert from storm and from rain.', ref: 'Isaiah 4:6' },
    { name: 'Ezion-gaber', beasts: { scorpion: 8, wolf: 8 }, stragglers: 4, sand: '#dcc08a', rock: '#8a5f4d',
        note: 'The wolves hunt together',
        verse: 'The LORD thy God hath been with thee; thou hast lacked nothing.', ref: 'Deuteronomy 2:7' },
    { name: 'Kadesh', beasts: { scorpion: 8, adder: 5, ostrich: 2, wolf: 3 }, stragglers: 4, sand: '#c0ab8a', rock: '#665d68', night: true,
        note: 'A dark night, and adders in it',
        verse: 'The water came out abundantly, and the congregation drank.', ref: 'Numbers 20:11' },
    { name: 'Mount Hor', beasts: { scorpion: 6, adder: 8, ostrich: 4 }, stragglers: 5, sand: '#d29b72', rock: '#7c4636', wind: 220,
        note: 'Adders, and the wind again',
        verse: 'He kept him as the apple of his eye.', ref: 'Deuteronomy 32:10' },
    { name: 'The Plains of Moab', beasts: { scorpion: 10, adder: 4, ostrich: 5, wolf: 5 }, stragglers: 6, sand: '#c2b36e', rock: '#66683f',
        note: 'Jordan is in sight. Bring them all in',
        verse: 'The eternal God is thy refuge, and underneath are the everlasting arms.', ref: 'Deuteronomy 33:27' },
];
