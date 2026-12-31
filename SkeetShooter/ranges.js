// A Hair's Breadth: the twelve ranges, following David from the sheepfold to Hebron.
//
//   clays     how many of each go up (see CLAYS in game.js)
//   sparrows  how many fly by
//   pairs     how many times two clays go up together
//   every     seconds between throws, give or take a little
//   pace      how fast everything flies
//   wind      sideways push, to the right if above zero
//   light     the time of day, one of LIGHTS in draw.js
//   note      what is new here
//
// Verses are from the King James Version; an ellipsis marks one cut short.

const RANGES = [
    {
        name: 'Bethlehem', light: 'dawn', clays: { plate: 12 }, sparrows: 0, pairs: 0, every: 1.7, pace: 0.85, wind: 0,
        note: 'Plates, one at a time.',
        verse: 'But David went and returned from Saul to feed his father’s sheep at Bethlehem.', ref: '1 Samuel 17:15',
    },
    {
        name: 'Elah', light: 'day', clays: { plate: 16 }, sparrows: 0, pairs: 2, every: 1.6, pace: 0.88, wind: 0,
        note: 'Now and then two go up together.',
        verse: 'And he took his staff in his hand, and chose him five smooth stones out of the brook …', ref: '1 Samuel 17:40',
    },
    {
        name: 'Ramah', light: 'noon', clays: { plate: 13, cup: 5 }, sparrows: 0, pairs: 1, every: 1.5, pace: 0.9, wind: 0,
        note: 'Cups are smaller, and worth more.',
        verse: 'So David fled, and escaped, and came to Samuel to Ramah …', ref: '1 Samuel 19:18',
    },
    {
        name: 'Adullam', light: 'gold', clays: { plate: 15, cup: 4 }, sparrows: 4, pairs: 2, every: 1.4, pace: 0.92, wind: 0,
        note: 'Sparrows are not clay. Let them by.',
        verse: 'David therefore departed thence, and escaped to the cave Adullam …', ref: '1 Samuel 22:1',
    },
    {
        name: 'Mizpeh', light: 'day', clays: { plate: 14, jar: 5 }, sparrows: 0, pairs: 1, every: 1.55, pace: 0.94, wind: 0,
        note: 'A jar takes two stones.',
        verse: 'And David went thence to Mizpeh of Moab …', ref: '1 Samuel 22:3',
    },
    {
        name: 'Hareth', light: 'storm', clays: { plate: 16, cup: 5 }, sparrows: 0, pairs: 2, every: 1.4, pace: 0.96, wind: 30,
        note: 'A wind from the left.',
        verse: 'Then David departed, and came into the forest of Hareth.', ref: '1 Samuel 22:5',
    },
    {
        name: 'Keilah', light: 'gold', clays: { plate: 14, cup: 4, jar: 4 }, sparrows: 3, pairs: 2, every: 1.45, pace: 0.98, wind: 0,
        note: 'Everything so far, all at once.',
        verse: '… So David saved the inhabitants of Keilah.', ref: '1 Samuel 23:5',
    },
    {
        name: 'Ziph', light: 'dawn', clays: { plate: 20, cup: 4 }, sparrows: 0, pairs: 6, every: 1.6, pace: 1, wind: 0,
        note: 'Many pairs. Take the lower one first.',
        verse: 'And Jonathan Saul’s son arose, and went to David into the wood, and strengthened his hand in God.', ref: '1 Samuel 23:16',
    },
    {
        name: 'Maon', light: 'noon', clays: { plate: 13, cup: 11 }, sparrows: 0, pairs: 2, every: 1.4, pace: 1.02, wind: -30,
        note: 'Many cups, and a wind from the right.',
        verse: '… but David and his men were in the wilderness of Maon …', ref: '1 Samuel 23:24',
    },
    {
        name: 'En-gedi', light: 'dusk', clays: { plate: 16, cup: 4, jar: 5 }, sparrows: 7, pairs: 3, every: 1.4, pace: 1.04, wind: 0,
        note: 'A sky full of sparrows.',
        verse: 'And David went up from thence, and dwelt in strong holds at En-gedi.', ref: '1 Samuel 23:29',
    },
    {
        name: 'Ziklag', light: 'storm', clays: { plate: 18, cup: 9 }, sparrows: 3, pairs: 4, every: 1.3, pace: 1.1, wind: 35,
        note: 'Quicker, and the wind is up.',
        verse: 'They were armed with bows, and could use both the right hand and the left in hurling stones …', ref: '1 Chronicles 12:2',
    },
    {
        name: 'Hebron', light: 'gold', clays: { plate: 17, cup: 8, jar: 5 }, sparrows: 4, pairs: 6, every: 1.5, pace: 1.12, wind: 0,
        note: 'The last range. Hold steady.',
        verse: 'And the men of Judah came, and there they anointed David king over the house of Judah.', ref: '2 Samuel 2:4',
    },
];
