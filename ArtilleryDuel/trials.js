// Uzziah's Engines: the board's measures and the twelve trials.

const W = 500;
const H = 440;
const BASE = 400;      // heights are measured up from here
const YOU_X = 60;      // where the two engines stand
const RIVAL_X = W - YOU_X;

/**
 * ground: [x, height] corners from left to right. Below 0 is water.
 * marks:  the rival's three, [x, height above the ground]. Yours mirror them.
 * size:   how near its middle a stone must come to take a mark down.
 * wind:   the strongest it blows, 0 to 9. gusts: it changes during the trial.
 * err:    how far the rival's hand strays: up to half this in degrees, all of it in power.
 */
const TRIALS = [
    {
        name: 'The Corner Gate',
        verse: 'Uzziah built towers in Jerusalem at the corner gate',
        ref: '2 Chronicles 26:9',
        ground: [[0, 0], [W, 0]],
        marks: [[330, 40], [390, 95], [474, 60]],
        size: 19, wind: 0, err: 36,
    },
    {
        name: 'The Valley Gate',
        verse: 'Uzziah built towers in Jerusalem … at the valley gate',
        ref: '2 Chronicles 26:9',
        ground: [[0, 50], [130, 50], [180, 10], [320, 10], [370, 50], [W, 50]],
        marks: [[345, 60], [395, 80], [474, 40]],
        size: 19, wind: 2, err: 36,
    },
    {
        name: 'The Turning of the Wall',
        verse: 'Uzziah built towers in Jerusalem … at the turning of the wall, and fortified them',
        ref: '2 Chronicles 26:9',
        ground: [[0, 0], [320, 0], [324, 80], [W, 80]],
        marks: [[290, 50], [385, 60], [474, 90]],
        size: 18, wind: 3, err: 34,
    },
    {
        name: 'The Towers in the Desert',
        verse: 'Also he built towers in the desert, and digged many wells: for he had much cattle',
        ref: '2 Chronicles 26:10',
        ground: [[0, 95], [100, 95], [104, 10], [200, 30], [300, 12], [370, 25], [W, 25]],
        marks: [[330, 45], [390, 110], [474, 60]],
        size: 18, wind: 5, err: 46,
    },
    {
        name: 'The Low Country',
        verse: 'he had much cattle, both in the low country, and in the plains',
        ref: '2 Chronicles 26:10',
        ground: [[0, 10], [242, 10], [244, 120], [256, 120], [258, 10], [W, 10]],
        marks: [[330, 40], [385, 90], [474, 55]],
        size: 17, wind: 3, err: 19,
    },
    {
        name: 'The Plains',
        verse: 'both in the low country, and in the plains: husbandmen also',
        ref: '2 Chronicles 26:10',
        ground: [[0, 10], [292, 10], [294, 130], [306, 130], [308, 10], [W, 10]],
        marks: [[350, 45], [395, 120], [474, 35]],
        size: 17, wind: 5, err: 20,
    },
    {
        name: 'The Mountains',
        verse: 'husbandmen also, and vine dressers in the mountains',
        ref: '2 Chronicles 26:10',
        ground: [[0, 40], [110, 40], [180, 90], [250, 175], [310, 100], [390, 40], [W, 40]],
        marks: [[345, 40], [392, 75], [474, 95]],
        size: 16, wind: 5, err: 17,
    },
    {
        name: 'Carmel',
        verse: 'and in Carmel: for he loved husbandry',
        ref: '2 Chronicles 26:10',
        ground: [[0, 10], [180, 10], [260, 60], [320, 70], [335, 140], [W, 140]],
        marks: [[295, 45], [385, 60], [474, 35]],
        size: 16, wind: 7, err: 26,
    },
    {
        name: 'Eloth',
        verse: 'He built Eloth, and restored it to Judah',
        ref: '2 Chronicles 26:2',
        ground: [[0, 30], [140, 30], [165, -25], [335, -25], [360, 30], [W, 30]],
        marks: [[375, 40], [400, 130], [474, 70]],
        size: 15, wind: 6, gusts: true, err: 18,
    },
    {
        name: 'The Entering In of Egypt',
        verse: 'and his name spread abroad even to the entering in of Egypt',
        ref: '2 Chronicles 26:8',
        ground: [[0, 15], [120, 15], [180, 45], [232, 20], [234, 150], [266, 150], [268, 20], [330, 50], [380, 15], [W, 15]],
        marks: [[335, 45], [390, 100], [474, 50]],
        size: 15, wind: 7, gusts: true, err: 13,
    },
    {
        name: 'The Armoury',
        verse: 'And Uzziah prepared for them throughout all the host shields, and spears, and helmets',
        ref: '2 Chronicles 26:14',
        ground: [[0, 20], [186, 20], [188, 110], [200, 110], [202, 20], [298, 20], [300, 110], [312, 110], [314, 20], [W, 20]],
        marks: [[250, 60], [380, 40], [474, 100]],
        size: 15, wind: 8, gusts: true, err: 15,
    },
    {
        name: 'The Bulwarks',
        verse: 'And he made in Jerusalem engines, invented by cunning men, to be on the towers and upon the bulwarks',
        ref: '2 Chronicles 26:15',
        ground: [[0, 90], [110, 90], [112, 15], [236, 15], [238, 170], [262, 170], [264, 15], [388, 15], [390, 90], [W, 90]],
        marks: [[345, 85], [405, 95], [474, 45]],
        size: 14, wind: 9, gusts: true, err: 11,
    },
];
