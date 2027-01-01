// On His Way Rejoicing: the twelve stretches of the road home, and how each looks.
//
//   dist        how long it is, in units of road
//   from, to    how fast the road goes by at its start and its end, in units a
//               millisecond. Each stretch starts at the speed the last one ended at.
//   every       milliseconds between two travellers, at the starting speed
//   ground, road, rut   colours
//   river       the Nile runs along the right of the road
//   sides       what stands beside the road: see SCENERY in draw.js

const PLACES = [
    {
        name: 'The Desert Way', ref: 'Acts 8:26',
        verse: 'Arise, and go toward the south unto the way that goeth down from Jerusalem unto Gaza, which is desert.',
        dist: 2200, from: 0.22, to: 0.28, every: 1000,
        ground: '#d9b36c', road: '#efd9a8', rut: '#dcc28a', sides: ['stone', 'scrub', 'stone', 'pool'],
    },
    {
        name: 'The River of Egypt', ref: '1 Kings 8:65',
        verse: 'a great congregation, from the entering in of Hamath unto the river of Egypt',
        dist: 2600, from: 0.28, to: 0.33, every: 960,
        ground: '#b9a862', road: '#ead6a6', rut: '#d5bd88', sides: ['reeds', 'scrub', 'pool', 'stone'],
    },
    {
        name: 'The Way to Shur', ref: 'Genesis 16:7',
        verse: 'by a fountain of water in the wilderness, by the fountain in the way to Shur.',
        dist: 3000, from: 0.33, to: 0.38, every: 920,
        ground: '#cf9a5b', road: '#ecc894', rut: '#d6ad74', sides: ['stone', 'pool', 'tent', 'scrub'],
    },
    {
        name: 'Tahpanhes', ref: 'Jeremiah 43:7',
        verse: 'So they came into the land of Egypt',
        dist: 3400, from: 0.38, to: 0.42, every: 880,
        ground: '#c3a468', road: '#e6d2a8', rut: '#cdb585', sides: ['house', 'palm', 'house', 'jars'],
    },
    {
        name: 'The Land of Goshen', ref: 'Genesis 47:6',
        verse: 'in the best of the land make thy father and brethren to dwell; in the land of Goshen let them dwell',
        dist: 3800, from: 0.42, to: 0.46, every: 840,
        ground: '#7fa34e', road: '#dfca97', rut: '#c6ae77', sides: ['field', 'sheep', 'palm', 'tent'],
    },
    {
        name: 'On', ref: 'Genesis 41:45',
        verse: 'And Joseph went out over all the land of Egypt.',
        dist: 4200, from: 0.46, to: 0.50, every: 800,
        ground: '#a7a65a', road: '#e9dcbc', rut: '#d0c199', sides: ['pillar', 'palm', 'house', 'field'],
    },
    {
        name: 'Noph', ref: 'Jeremiah 46:14',
        verse: 'Declare ye in Egypt, and publish in Migdol, and publish in Noph and in Tahpanhes',
        dist: 4600, from: 0.50, to: 0.54, every: 760,
        ground: '#d3b071', road: '#eedfb9', rut: '#d8c494', sides: ['pyramid', 'stone', 'pyramid', 'palm'],
    },
    {
        name: 'Pathros', ref: 'Isaiah 11:11',
        verse: 'the Lord shall set his hand again the second time to recover the remnant of his people, which shall be left, from Assyria, and from Egypt, and from Pathros, and from Cush',
        dist: 5000, from: 0.54, to: 0.58, every: 720,
        ground: '#8fa552', road: '#e3cf9c', rut: '#cab47b', river: true, sides: ['field', 'palm', 'field', 'reeds'],
    },
    {
        name: 'Populous No', ref: 'Nahum 3:8',
        verse: 'populous No, that was situate among the rivers',
        dist: 5400, from: 0.58, to: 0.62, every: 680,
        ground: '#bfa066', road: '#ead9b4', rut: '#d0bc8d', river: true, sides: ['pillar', 'house', 'pillar', 'palm'],
    },
    {
        name: 'The Tower of Syene', ref: 'Ezekiel 29:10',
        verse: 'from the tower of Syene even unto the border of Ethiopia.',
        dist: 5800, from: 0.62, to: 0.65, every: 640,
        ground: '#b87f56', road: '#e2bb92', rut: '#c99f74', river: true, sides: ['stone', 'tower', 'stone', 'palm'],
    },
    {
        name: 'The Rivers of Ethiopia', ref: 'Zephaniah 3:10',
        verse: 'From beyond the rivers of Ethiopia my suppliants, even the daughter of my dispersed, shall bring mine offering.',
        dist: 6200, from: 0.65, to: 0.68, every: 600,
        ground: '#6f9a55', road: '#d8b184', rut: '#bd9566', river: true, sides: ['reeds', 'palm', 'field', 'scrub'],
    },
    {
        name: 'Home', ref: 'Psalm 68:31',
        verse: 'Ethiopia shall soon stretch out her hands unto God.',
        dist: 6600, from: 0.68, to: 0.70, every: 560,
        ground: '#86a04c', road: '#e6c390', rut: '#cba56f', sides: ['house', 'field', 'hut', 'palm'],
    },
];
