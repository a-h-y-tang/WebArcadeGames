// The twelve places of David's flight, in the order 1 Samuel tells it. Verses are
// from the King James Version; a leading or trailing ellipsis marks a part verse.
//
//   seed       the maze, always the same for a place
//   loops      how many of the spare walls are opened: more ways round is easier
//   friends    how many wait to be gathered
//   searchers  how many search parties, and how many of those are scouts
//   speed      theirs, in units a second; the runner's is RUNNER_SPEED
//   caves      pairs of joined caves
//   bread      whether a basket of bread is left out
//   look       'rock' | 'wood' | 'town': what the walls are drawn as

const PLACES = [
    {
        name: 'The Stone Ezel', ref: '1 Samuel 20:42', verse: 'And Jonathan said to David, Go in peace…',
        seed: 11, loops: 0.34, friends: 6, searchers: 2, scouts: 0, speed: 84, caves: 0, bread: false,
        look: 'rock', ground: '#b9b27a', wall: '#6d6a45', top: '#8f8b5c', tip: 'Gather every friend. The map shows where they wait.',
    },
    {
        name: 'Nob', ref: '1 Samuel 21:1', verse: 'Then came David to Nob to Ahimelech the priest…',
        seed: 22, loops: 0.32, friends: 7, searchers: 2, scouts: 0, speed: 88, caves: 0, bread: true,
        look: 'town', ground: '#d9c39a', wall: '#8a6a48', top: '#e9dcc0', tip: 'Bread from the priest fills the bag again.',
    },
    {
        name: 'Gath', ref: '1 Samuel 21:10', verse: 'And David arose, and fled that day for fear of Saul, and went to Achish the king of Gath.',
        seed: 33, loops: 0.3, friends: 8, searchers: 3, scouts: 0, speed: 91, caves: 0, bread: true,
        look: 'town', ground: '#c9a98a', wall: '#6b4a3c', top: '#c98f6c', tip: 'A singer lifts every heart: friends after him count double.',
    },
    {
        name: 'Adullam', ref: '1 Samuel 22:1', verse: 'David therefore departed thence, and escaped to the cave Adullam…',
        seed: 44, loops: 0.28, friends: 8, searchers: 3, scouts: 0, speed: 94, caves: 1, bread: true,
        look: 'rock', ground: '#d6b884', wall: '#85603c', top: '#b98a58', tip: 'Caves are joined. Searchers do not know the way.',
    },
    {
        name: 'Mizpeh of Moab', ref: '1 Samuel 22:3', verse: 'And David went thence to Mizpeh of Moab…',
        seed: 55, loops: 0.27, friends: 8, searchers: 3, scouts: 1, speed: 96, caves: 1, bread: true,
        look: 'rock', ground: '#dba98a', wall: '#7c4338', top: '#ad6551', tip: 'Scouts, in black, run to where you are going.',
    },
    {
        name: 'The Forest of Hareth', ref: '1 Samuel 22:5', verse: 'Then David departed, and came into the forest of Hareth.',
        seed: 66, loops: 0.26, friends: 9, searchers: 3, scouts: 1, speed: 98, caves: 0, bread: true,
        look: 'wood', ground: '#8f9a5c', wall: '#3d5230', top: '#4f7040', tip: 'No caves among the trees. Keep some grain back.',
    },
    {
        name: 'Keilah', ref: '1 Samuel 23:5', verse: '…So David saved the inhabitants of Keilah.',
        seed: 77, loops: 0.24, friends: 9, searchers: 4, scouts: 1, speed: 100, caves: 0, bread: true,
        look: 'town', ground: '#cdb9a6', wall: '#5f5a63', top: '#a7a0a8', tip: 'A town of gates and bars. Look before you turn.',
    },
    {
        name: 'The Wilderness of Ziph', ref: '1 Samuel 23:16', verse: 'And Jonathan Saul’s son arose, and went to David into the wood, and strengthened his hand in God.',
        seed: 88, loops: 0.23, friends: 9, searchers: 4, scouts: 1, speed: 102, caves: 1, bread: true,
        look: 'wood', ground: '#bfa76a', wall: '#5a5a2c', top: '#7c7c3e', tip: 'Goats hold a searcher for three seconds.',
    },
    {
        name: 'Maon', ref: '1 Samuel 23:26', verse: 'And Saul went on this side of the mountain, and David and his men on that side of the mountain…',
        seed: 99, loops: 0.22, friends: 10, searchers: 4, scouts: 2, speed: 104, caves: 2, bread: true,
        look: 'rock', ground: '#cbb7a0', wall: '#6a5a6e', top: '#94829a', tip: 'Two pairs of caves: match the colours.',
    },
    {
        name: 'Engedi', ref: '1 Samuel 23:29', verse: 'And David went up from thence, and dwelt in strong holds at Engedi.',
        seed: 110, loops: 0.2, friends: 10, searchers: 4, scouts: 2, speed: 106, caves: 2, bread: true,
        look: 'rock', ground: '#e3cda0', wall: '#9a6236', top: '#d09a5c', tip: 'The rocks of the wild goats.',
    },
    {
        name: 'Carmel', ref: '1 Samuel 25:32', verse: 'And David said to Abigail, Blessed be the LORD God of Israel, which sent thee this day to meet me.',
        seed: 121, loops: 0.19, friends: 10, searchers: 5, scouts: 2, speed: 108, caves: 1, bread: true,
        look: 'wood', ground: '#a9b56e', wall: '#4d6a52', top: '#6f9470', tip: 'Abigail has sent bread. Do not pass it by.',
    },
    {
        name: 'The Hill of Hachilah', ref: '1 Samuel 26:3', verse: 'And Saul pitched in the hill of Hachilah, which is before Jeshimon, by the way…',
        seed: 132, loops: 0.18, friends: 10, searchers: 5, scouts: 3, speed: 110, caves: 2, bread: true,
        look: 'rock', ground: '#8d8fb0', wall: '#33365a', top: '#51557f', tip: 'Night. Saul’s whole camp is out.',
    },
];

const THE_END = {
    ref: '1 Samuel 27:4', verse: 'And it was told Saul that David was fled to Gath: and he sought no more again for him.',
};
