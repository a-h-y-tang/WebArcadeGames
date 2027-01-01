// Barrel Climb: the twelve towers, in order.
//
// The board is 600 wide. `floors` lists the five floors from the ground up, each
// as its solid stretches [from, to]: a floor can stop short of a wall or have a
// hole in it. `ladders` are [x, floor], from that floor to the next. Barrels come
// out at `hatch`; the trumpet hangs at `goal`; he begins at `start`.
// `sky` and `stone` are colours. Verses are from the King James Version.

const GROUND = [[0, 600]];
const LEFT = [[0, 540]];      // open on the right
const RIGHT = [[60, 600]];    // open on the left
const MIDDLE = [[60, 540]];   // open on both sides

const TOWERS = [
    {
        name: 'Tower in the Vineyard',
        verse: 'And built a tower in the midst of it.', ref: 'Isaiah 5:2',
        floors: [GROUND, RIGHT, LEFT, RIGHT, LEFT],
        ladders: [[520, 0], [100, 1], [480, 2], [120, 3]],
        hatch: 40, goal: 500, start: 40,
        sky: ['#6fb3d9', '#d8ecc4'], stone: '#5b4a3a',
    },
    {
        name: 'Tower of Edar',
        verse: 'And Israel journeyed, and spread his tent beyond the tower of Edar.', ref: 'Genesis 35:21',
        floors: [GROUND, RIGHT, LEFT, RIGHT, LEFT],
        ladders: [[520, 0], [330, 0], [100, 1], [240, 1], [480, 2], [400, 2], [120, 3], [260, 3]],
        hatch: 40, goal: 510, start: 40,
        sky: ['#e9a15e', '#f6dfa6'], stone: '#5e4636',
    },
    {
        name: 'Asa’s Tower',
        verse: 'Let us build these cities, and make about them walls, and towers, gates, and bars.', ref: '2 Chronicles 14:7',
        floors: [GROUND, LEFT, RIGHT, LEFT, RIGHT],
        ladders: [[80, 0], [500, 1], [260, 1], [110, 2], [480, 3]],
        hatch: 560, goal: 100, start: 560,
        sky: ['#7fa8d6', '#e6e9f2'], stone: '#4c4a4f',
    },
    {
        name: 'Tower in Jezreel',
        verse: 'And there stood a watchman on the tower in Jezreel.', ref: '2 Kings 9:17',
        floors: [GROUND, RIGHT, [[0, 270], [315, 540]], RIGHT, LEFT],
        ladders: [[530, 0], [120, 1], [460, 2], [110, 3]],
        hatch: 40, goal: 500, start: 40,
        sky: ['#4f7fb5', '#f3c98b'], stone: '#54483f',
    },
    {
        name: 'Tower in the Desert',
        verse: 'Also he built towers in the desert, and digged many wells.', ref: '2 Chronicles 26:10',
        floors: [GROUND, [[0, 300], [345, 540]], RIGHT, [[0, 240], [285, 540]], RIGHT],
        ladders: [[90, 0], [490, 1], [180, 1], [100, 2], [480, 3]],
        hatch: 560, goal: 100, start: 560,
        sky: ['#e8b25a', '#f9e7b8'], stone: '#6a4d33',
    },
    {
        name: 'Tower at the Corner Gate',
        verse: 'Moreover Uzziah built towers in Jerusalem at the corner gate.', ref: '2 Chronicles 26:9',
        floors: [GROUND, RIGHT, RIGHT, LEFT, LEFT],
        ladders: [[480, 0], [200, 1], [430, 2], [150, 3], [330, 3]],
        hatch: 40, goal: 500, start: 40,
        sky: ['#8c9fc4', '#f0d6c0'], stone: '#4a4653',
    },
    {
        name: 'Tower in the Forest',
        verse: 'And in the forests he built castles and towers.', ref: '2 Chronicles 27:4',
        floors: [GROUND, LEFT, RIGHT, LEFT, RIGHT],
        ladders: [[500, 0], [360, 0], [110, 1], [210, 1], [500, 2], [420, 2], [240, 3], [360, 3]],
        hatch: 560, goal: 100, start: 40,
        sky: ['#4f8f6b', '#cfe3a4'], stone: '#3f4a38',
    },
    {
        name: 'Tower of the Furnaces',
        verse: 'Repaired the other piece, and the tower of the furnaces.', ref: 'Nehemiah 3:11',
        floors: [GROUND, RIGHT, [[0, 180], [225, 380], [425, 540]], RIGHT, LEFT],
        ladders: [[520, 0], [110, 1], [490, 2], [120, 3], [300, 3]],
        hatch: 40, goal: 505, start: 40,
        sky: ['#b5533c', '#f2b06b'], stone: '#553a34',
    },
    {
        name: 'Tower of Meah',
        verse: 'Even unto the tower of Meah they sanctified it.', ref: 'Nehemiah 3:1',
        floors: [GROUND, [[0, 275], [325, 600]], MIDDLE, [[0, 275], [325, 600]], MIDDLE],
        ladders: [[460, 0], [220, 1], [490, 2], [200, 3]],
        hatch: 300, goal: 100, start: 40,
        sky: ['#5d7fbf', '#e8c7d6'], stone: '#4b4252',
    },
    {
        name: 'Tower of Hananeel',
        verse: 'The city shall be built to the LORD from the tower of Hananeel unto the gate of the corner.', ref: 'Jeremiah 31:38',
        floors: [GROUND, MIDDLE, RIGHT, MIDDLE, LEFT],
        ladders: [[490, 0], [150, 0], [320, 1], [500, 2], [130, 2], [230, 3]],
        hatch: 40, goal: 500, start: 40,
        sky: ['#35588f', '#dfa77f'], stone: '#46414f',
    },
    {
        name: 'The Watchtower',
        verse: 'I will stand upon my watch, and set me upon the tower.', ref: 'Habakkuk 2:1',
        floors: [GROUND, [[0, 210], [255, 540]], [[60, 330], [375, 600]], [[0, 210], [255, 540]], RIGHT],
        ladders: [[110, 0], [480, 1], [290, 1], [120, 2], [470, 3]],
        hatch: 560, goal: 100, start: 560,
        sky: ['#23366b', '#8d6f9e'], stone: '#3a3850',
    },
    {
        name: 'The Strong Tower',
        verse: 'The name of the LORD is a strong tower: the righteous runneth into it, and is safe.', ref: 'Proverbs 18:10',
        floors: [GROUND, [[60, 275], [325, 540]], [[0, 160], [205, 395], [440, 600]], [[60, 275], [325, 540]], MIDDLE],
        ladders: [[480, 0], [120, 1], [235, 1], [480, 2], [230, 3]],
        hatch: 300, goal: 100, start: 40,
        sky: ['#f0b24a', '#fff0c2'], stone: '#5f4c3c',
    },
];
