// Shepherd's Sling: the twelve folds, as data.
//
// count:  beasts to turn back before the fold is safe.
// speed:  units a second a wolf drifts; bears are slower and lions faster.
// every:  seconds between one beast and the next, give or take a fifth.
// throws: the shortest and longest wait, in seconds, between a beast's rocks.
// bears, lions: their share of the beasts. The rest are wolves.
// sway:   how far the wind carries a beast up and down.
// look:   the sky from top to bottom, hills, grass, what grows there, and stars or not.

const FOLDS = [
    {
        name: 'Bethlehem', ref: '1 Samuel 16:11',
        verse: 'There remaineth yet the youngest, and, behold, he keepeth the sheep.',
        count: 10, speed: 36, every: 2.4, throws: [2.8, 4.8], bears: 0, lions: 0, sway: 0,
        look: { sky: ['#4f9fd0', '#d8ecd9'], hill: '#86ab6b', ground: '#5d8a48', tree: 'olive', night: false },
    },
    {
        name: 'Elah', ref: '1 Samuel 17:40',
        verse: 'He took his staff in his hand, and chose him five smooth stones out of the brook.',
        count: 12, speed: 40, every: 2.27, throws: [2.72, 4.68], bears: 0, lions: 0, sway: 0,
        look: { sky: ['#5aa6c8', '#f2e6bd'], hill: '#a3a765', ground: '#7c8f45', tree: 'oak', night: false },
    },
    {
        name: 'Gibeah', ref: '1 Samuel 16:23',
        verse: 'David took an harp, and played with his hand: so Saul was refreshed, and was well.',
        count: 13, speed: 44, every: 2.15, throws: [2.64, 4.56], bears: 0.2, lions: 0, sway: 0,
        look: { sky: ['#6d7fc0', '#f6c9a0'], hill: '#8d7f78', ground: '#6b7a4c', tree: 'cypress', night: false },
    },
    {
        name: 'Ramah', ref: '1 Samuel 19:18',
        verse: 'So David fled, and escaped, and came to Samuel to Ramah.',
        count: 15, speed: 49, every: 2.02, throws: [2.56, 4.44], bears: 0.15, lions: 0, sway: 14,
        look: { sky: ['#3f5f9a', '#f0a884'], hill: '#7b6a80', ground: '#56704f', tree: 'olive', night: false },
    },
    {
        name: 'Adullam', ref: '1 Samuel 22:1',
        verse: 'David therefore departed thence, and escaped to the cave Adullam.',
        count: 16, speed: 53, every: 1.89, throws: [2.48, 4.32], bears: 0.15, lions: 0.15, sway: 0,
        look: { sky: ['#131c42', '#43538c'], hill: '#2c3a55', ground: '#2f4a42', tree: 'rock', night: true },
    },
    {
        name: 'Keilah', ref: '1 Samuel 23:5',
        verse: 'So David saved the inhabitants of Keilah.',
        count: 18, speed: 57, every: 1.76, throws: [2.4, 4.2], bears: 0.2, lions: 0.15, sway: 0,
        look: { sky: ['#6fb3cf', '#fbeeb8'], hill: '#c9ab5c', ground: '#b08f3e', tree: 'oak', night: false },
    },
    {
        name: 'Ziph', ref: '1 Samuel 23:14',
        verse: 'Saul sought him every day, but God delivered him not into his hand.',
        count: 19, speed: 61, every: 1.64, throws: [2.32, 4.08], bears: 0.2, lions: 0.15, sway: 16,
        look: { sky: ['#7aa7bd', '#f3d9a8'], hill: '#c08f5c', ground: '#a87a48', tree: 'cypress', night: false },
    },
    {
        name: 'Maon', ref: '1 Samuel 23:26',
        verse: 'Saul went on this side of the mountain, and David and his men on that side of the mountain.',
        count: 21, speed: 65, every: 1.51, throws: [2.24, 3.96], bears: 0.25, lions: 0.18, sway: 0,
        look: { sky: ['#8a5f8c', '#f7b77e'], hill: '#84555a', ground: '#74603f', tree: 'rock', night: false },
    },
    {
        name: 'Engedi', ref: '1 Samuel 24:1',
        verse: 'Behold, David is in the wilderness of Engedi.',
        count: 22, speed: 69, every: 1.38, throws: [2.16, 3.84], bears: 0.2, lions: 0.22, sway: 18,
        look: { sky: ['#3d9db0', '#e6f0cf'], hill: '#b98d63', ground: '#4f8f5c', tree: 'palm', night: false },
    },
    {
        name: 'Carmel', ref: '1 Samuel 25:16',
        verse: 'They were a wall unto us both by night and day, all the while we were with them keeping the sheep.',
        count: 24, speed: 74, every: 1.25, throws: [2.08, 3.72], bears: 0.25, lions: 0.22, sway: 0,
        look: { sky: ['#0e1a38', '#2f5c74'], hill: '#1f3d47', ground: '#28503f', tree: 'oak', night: true },
    },
    {
        name: 'Ziklag', ref: '1 Samuel 30:19',
        verse: 'David recovered all.',
        count: 25, speed: 78, every: 1.13, throws: [2, 3.6], bears: 0.22, lions: 0.25, sway: 20,
        look: { sky: ['#a04f4a', '#f9cf85'], hill: '#8a4c3c', ground: '#7d6a3c', tree: 'palm', night: false },
    },
    {
        name: 'Hebron', ref: '2 Samuel 5:2',
        verse: 'Thou shalt feed my people Israel, and thou shalt be a captain over Israel.',
        count: 27, speed: 82, every: 1, throws: [1.92, 3.48], bears: 0.25, lions: 0.25, sway: 20,
        look: { sky: ['#4a86c8', '#ffe9a6'], hill: '#7fa05a', ground: '#4f8a44', tree: 'olive', night: false },
    },
];
