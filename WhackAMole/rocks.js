// Conies in the Rocks: the twelve rocks, as data.

/**
 * clefts: the open ones, numbered as on the keys: 1 at the top left, 9 at the bottom right.
 * goal: conies to feed. stay: seconds that one waits. every: seconds between two comings.
 * comes: how they may come, a name of COMINGS in game.js; one named twice is twice as likely.
 * look, grows, snow: for the picture only.
 */
const ROCKS = [
    { name: 'Mount Carmel', ref: '1 Kings 18:42', verse: 'And Elijah went up to the top of Carmel.',
        clefts: [2, 4, 5, 6, 8], goal: 16, stay: 1.6, every: 1.0, comes: ['one'],
        look: 'meadow', grows: 'oak' },
    { name: 'The Cave Adullam', ref: '1 Samuel 22:1', verse: 'David therefore departed thence, and escaped to the cave Adullam.',
        clefts: [1, 3, 5, 7, 9], goal: 18, stay: 1.55, every: 0.98, comes: ['one'],
        look: 'dusk', grows: 'bush' },
    { name: 'The Rock Etam', ref: 'Judges 15:8', verse: 'He went down and dwelt in the top of the rock Etam.',
        clefts: [1, 3, 4, 5, 6, 7, 9], goal: 21, stay: 1.55, every: 0.96, comes: ['one', 'one', 'pair'],
        look: 'morning', grows: 'bush' },
    { name: 'The Rock Rimmon', ref: 'Judges 20:47', verse: '… and abode in the rock Rimmon four months.',
        clefts: [1, 2, 3, 5, 7, 8, 9], goal: 23, stay: 1.5, every: 0.95, comes: ['one', 'pair'],
        look: 'red', grows: 'oak' },
    { name: 'Bozez and Seneh', ref: '1 Samuel 14:4', verse: 'There was a sharp rock on the one side, and a sharp rock on the other side.',
        clefts: [1, 3, 4, 6, 7, 9], goal: 24, stay: 1.5, every: 0.94, comes: ['one', 'trail'],
        look: 'chalk', grows: null },
    { name: 'The Rock of Maon', ref: '1 Samuel 23:25', verse: 'He came down into a rock, and abode in the wilderness of Maon.',
        clefts: [1, 2, 3, 4, 6, 7, 8, 9], goal: 25, stay: 1.45, every: 0.92, comes: ['one', 'pair', 'trail'],
        look: 'desert', grows: null },
    { name: 'En-gedi', ref: '1 Samuel 24:2', verse: '… to seek David and his men upon the rocks of the wild goats.',
        clefts: [1, 2, 3, 4, 5, 6, 7, 8, 9], goal: 26, stay: 1.45, every: 0.92, comes: ['one', 'family'],
        look: 'morning', grows: 'palm' },
    { name: 'The Rock in Horeb', ref: 'Exodus 17:6', verse: 'Behold, I will stand before thee there upon the rock in Horeb.',
        clefts: [1, 2, 3, 4, 5, 6, 7, 8, 9], goal: 27, stay: 1.4, every: 0.9, comes: ['pair', 'trail'],
        look: 'red', grows: null },
    { name: 'Mount Sinai', ref: 'Exodus 33:22', verse: 'I will put thee in a clift of the rock, and will cover thee with my hand.',
        clefts: [1, 2, 3, 4, 5, 6, 7, 8, 9], goal: 28, stay: 1.4, every: 0.9, comes: ['one', 'pair', 'family', 'trail'],
        look: 'dusk', grows: null },
    { name: 'The Clefts of Edom', ref: 'Jeremiah 49:16', verse: 'O thou that dwellest in the clefts of the rock, that holdest the height of the hill.',
        clefts: [1, 2, 3, 4, 5, 6, 7, 8, 9], goal: 29, stay: 1.35, every: 0.88, comes: ['pair', 'family', 'trail'],
        look: 'rose', grows: 'bush' },
    { name: 'The Top of Pisgah', ref: 'Deuteronomy 3:27', verse: 'Get thee up into the top of Pisgah, and lift up thine eyes.',
        clefts: [1, 2, 3, 4, 5, 6, 7, 8, 9], goal: 30, stay: 1.35, every: 0.86, comes: ['pair', 'family', 'trail'],
        look: 'desert', grows: 'bush' },
    { name: 'The Snow of Lebanon', ref: 'Jeremiah 18:14', verse: 'Will a man leave the snow of Lebanon which cometh from the rock of the field?',
        clefts: [1, 2, 3, 4, 5, 6, 7, 8, 9], goal: 31, stay: 1.3, every: 0.84, comes: ['pair', 'family', 'family', 'trail'],
        look: 'snow', grows: 'cedar', snow: true },
];
