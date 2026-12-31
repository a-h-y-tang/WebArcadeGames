// Ravens of Cherith: the twelve flights, from first to last.
//
//   cols             how long the ravine is, in columns of 20 units
//   speed, burn      units flown and strength used in a second
//   floor, roof      least and most height of the ground, and depth of the rock above
//   gap              the rock never comes closer together than this
//   figs, partridges, hawks   how likely each is at each place something could be
//   brook            how full the brook still is, from 1 to 0
//   sky              top and bottom of the sky; rock: far cliffs, near cliffs, edge

const DAWN = { sky: ['#5f8fc0', '#f6d3a0'], rock: ['#d3a27c', '#7d4f38', '#d9a066'] };
const DAY = { sky: ['#4a90c8', '#cfe6ea'], rock: ['#cfae86', '#85603f', '#e0b878'] };
const EVENING = { sky: ['#3b3a6e', '#f0915a'], rock: ['#a8674f', '#5a3434', '#d98a5a'] };
const DUSK = { sky: ['#1a2148', '#7a5a86'], rock: ['#5b4a6c', '#33283f', '#9a7f9c'] };

const FLIGHTS = [
    { name: 'The First Morning', ref: '1 Kings 17:3', verse: 'Get thee hence, and turn thee eastward, and hide thyself by the brook Cherith.', cols: 200, speed: 84, burn: 2.6, floor: [40, 95], roof: [0, 10], gap: 220, figs: 0.2, partridges: 0.07, hawks: 0, brook: 1, seed: 1703, ...DAWN },
    { name: 'The First Evening', ref: '1 Kings 17:4', verse: 'Thou shalt drink of the brook; and I have commanded the ravens to feed thee there.', cols: 220, speed: 86, burn: 2.8, floor: [40, 110], roof: [0, 25], gap: 205, figs: 0.19, partridges: 0.1, hawks: 0.03, brook: 0.95, seed: 1704, ...EVENING },
    { name: 'The Fig Terraces', ref: 'Luke 12:24', verse: 'Consider the ravens: for they neither sow nor reap; which neither have storehouse nor barn; and God feedeth them.', cols: 240, speed: 88, burn: 3, floor: [50, 130], roof: [0, 25], gap: 195, figs: 0.26, partridges: 0.1, hawks: 0.04, brook: 0.88, seed: 1224, ...DAY },
    { name: 'The Partridge Slopes', ref: 'Psalm 104:10', verse: 'He sendeth the springs into the valleys, which run among the hills.', cols: 250, speed: 90, burn: 3, floor: [60, 160], roof: [0, 30], gap: 185, figs: 0.17, partridges: 0.18, hawks: 0.03, brook: 0.8, seed: 10410, ...DUSK },
    { name: 'The Overhanging Rock', ref: '1 Kings 17:5', verse: 'So he went and did according unto the word of the LORD: for he went and dwelt by the brook Cherith.', cols: 260, speed: 92, burn: 3.2, floor: [45, 115], roof: [40, 110], gap: 178, figs: 0.17, partridges: 0.13, hawks: 0.05, brook: 0.72, seed: 1705, ...DAWN },
    { name: 'The Hawks’ Cliffs', ref: 'Job 38:41', verse: 'Who provideth for the raven his food? when his young ones cry unto God, they wander for lack of meat.', cols: 270, speed: 94, burn: 3.3, floor: [60, 150], roof: [0, 45], gap: 172, figs: 0.17, partridges: 0.1, hawks: 0.12, brook: 0.64, seed: 3841, ...EVENING },
    { name: 'The Bread and the Flesh', ref: '1 Kings 17:6', verse: 'And the ravens brought him bread and flesh in the morning, and bread and flesh in the evening; and he drank of the brook.', cols: 280, speed: 96, burn: 3.5, floor: [60, 170], roof: [10, 60], gap: 165, figs: 0.17, partridges: 0.15, hawks: 0.07, brook: 0.55, seed: 1706, ...DAY },
    { name: 'The Winding Gorge', ref: 'Psalm 104:12', verse: 'By them shall the fowls of the heaven have their habitation, which sing among the branches.', cols: 290, speed: 98, burn: 3.6, floor: [40, 185], roof: [20, 110], gap: 158, figs: 0.17, partridges: 0.14, hawks: 0.07, brook: 0.46, seed: 10412, ...DUSK },
    { name: 'The Broken Crags', ref: 'Psalm 147:9', verse: 'He giveth to the beast his food, and to the young ravens which cry.', cols: 300, speed: 101, burn: 3.8, floor: [40, 200], roof: [0, 80], gap: 152, figs: 0.17, partridges: 0.17, hawks: 0.07, brook: 0.36, seed: 1479, ...DAWN },
    { name: 'The Deep Shade', ref: 'Psalm 145:15', verse: 'The eyes of all wait upon thee; and thou givest them their meat in due season.', cols: 310, speed: 104, burn: 3.9, floor: [70, 170], roof: [50, 130], gap: 146, figs: 0.17, partridges: 0.15, hawks: 0.09, brook: 0.26, seed: 14515, ...EVENING },
    { name: 'The Thirsty Valley', ref: '1 Kings 17:1', verse: 'There shall not be dew nor rain these years, but according to my word.', cols: 320, speed: 107, burn: 4.1, floor: [50, 200], roof: [20, 120], gap: 140, figs: 0.16, partridges: 0.15, hawks: 0.08, brook: 0.14, seed: 1701, ...DAY },
    { name: 'The Last of the Brook', ref: '1 Kings 17:7', verse: 'And it came to pass after a while, that the brook dried up, because there had been no rain in the land.', cols: 340, speed: 110, burn: 4.3, floor: [50, 200], roof: [30, 140], gap: 134, figs: 0.16, partridges: 0.19, hawks: 0.11, brook: 0.05, seed: 1707, ...DUSK },
];
