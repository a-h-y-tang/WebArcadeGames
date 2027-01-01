// On Eagles' Wings: the twelve camps, as data. The road is the one in Numbers
// 33:5-15, from Rameses to Sinai.
//
// flocks:      how many times birds come for the lambs, one flock after another
// kites:       how many are in each flock; strong of them are great kites
// pace:        how fast every bird is, against the first camp
// falconAfter: seconds before falcons begin to come
// wind:        an east wind, in units a second; it blows to the left
// night, scene: only for the picture; see draw.js

const CAMPS = [
    {
        name: 'Rameses', ref: 'Exodus 12:38',
        verse: 'And a mixed multitude went up also with them; and flocks, and herds, even very much cattle.',
        flocks: 1, kites: 5, strong: 0, pace: 0.8, falconAfter: 32, wind: 0,
        night: false, scene: ['river', 'palms'], sky: ['#3f8fc4', '#f4dfae'], hills: '#b9a06c', land: '#8a9a4e',
    },
    {
        name: 'Succoth', ref: 'Numbers 33:5',
        verse: 'And the children of Israel removed from Rameses, and pitched in Succoth.',
        flocks: 1, kites: 6, strong: 0, pace: 0.83, falconAfter: 32, wind: 0,
        night: false, scene: ['palms'], sky: ['#4b86bd', '#f6cf9a'], hills: '#b58d5e', land: '#a58a4c',
    },
    {
        name: 'Etham', ref: 'Exodus 13:21',
        verse: 'And the LORD went before them by day in a pillar of a cloud, to lead them the way; and by night in a pillar of fire, to give them light.',
        flocks: 2, kites: 5, strong: 0, pace: 0.86, falconAfter: 30, wind: 0,
        night: true, scene: ['fire'], sky: ['#0d1336', '#5a4668'], hills: '#33304f', land: '#5b4a4c',
    },
    {
        name: 'Pi-hahiroth', ref: 'Exodus 14:21',
        verse: 'And the LORD caused the sea to go back by a strong east wind all that night.',
        flocks: 2, kites: 5, strong: 0, pace: 0.89, falconAfter: 30, wind: -60,
        night: true, scene: ['sea', 'fire'], sky: ['#0b1c3a', '#3f6a80'], hills: '#27405a', land: '#6a6152',
    },
    {
        name: 'Marah', ref: 'Exodus 15:25',
        verse: 'The LORD shewed him a tree, which when he had cast into the waters, the waters were made sweet.',
        flocks: 2, kites: 5, strong: 1, pace: 0.92, falconAfter: 28, wind: 0,
        night: false, scene: ['pool'], sky: ['#6aa3b8', '#f1e2c0'], hills: '#bfa27a', land: '#b0905a',
    },
    {
        name: 'Elim', ref: 'Exodus 15:27',
        verse: 'And they came to Elim, where were twelve wells of water, and threescore and ten palm trees: and they encamped there by the waters.',
        flocks: 2, kites: 6, strong: 1, pace: 0.94, falconAfter: 28, wind: 0,
        night: false, scene: ['pool', 'palms', 'grove'], sky: ['#2f8fb0', '#d9efc4'], hills: '#8fa36c', land: '#6f9a4e',
    },
    {
        name: 'The Red Sea', ref: 'Numbers 33:10',
        verse: 'And they removed from Elim, and encamped by the Red sea.',
        flocks: 2, kites: 6, strong: 1, pace: 0.96, falconAfter: 26, wind: -70,
        night: false, scene: ['sea'], sky: ['#c2596a', '#ffd28f'], hills: '#8a5a6a', land: '#b98a5c',
    },
    {
        name: 'Wilderness of Sin', ref: 'Exodus 16:12',
        verse: 'At even ye shall eat flesh, and in the morning ye shall be filled with bread.',
        flocks: 3, kites: 5, strong: 1, pace: 0.98, falconAfter: 26, wind: 0,
        night: false, scene: [], sky: ['#7a6db0', '#ffd9b0'], hills: '#a97f78', land: '#c29a68',
    },
    {
        name: 'Dophkah', ref: 'Numbers 33:12',
        verse: 'And they took their journey out of the wilderness of Sin, and encamped in Dophkah.',
        flocks: 3, kites: 5, strong: 1, pace: 1, falconAfter: 24, wind: 0,
        night: true, scene: ['fire', 'mountains'], sky: ['#131033', '#6a3f5c'], hills: '#3b2a48', land: '#5f4448',
    },
    {
        name: 'Alush', ref: 'Numbers 33:13',
        verse: 'And they departed from Dophkah, and encamped in Alush.',
        flocks: 3, kites: 5, strong: 2, pace: 1.02, falconAfter: 24, wind: -80,
        night: false, scene: ['mountains'], sky: ['#8a7a68', '#ecd09a'], hills: '#a67c52', land: '#b98d56',
    },
    {
        name: 'Rephidim', ref: 'Exodus 17:6',
        verse: 'Thou shalt smite the rock, and there shall come water out of it, that the people may drink.',
        flocks: 3, kites: 6, strong: 2, pace: 1.04, falconAfter: 22, wind: 0,
        night: false, scene: ['mountains', 'pool'], sky: ['#3f7fb5', '#ffe0b0'], hills: '#a5684a', land: '#c08a54',
    },
    {
        name: 'Sinai', ref: 'Exodus 19:4',
        verse: 'Ye have seen what I did unto the Egyptians, and how I bare you on eagles’ wings, and brought you unto myself.',
        flocks: 3, kites: 6, strong: 2, pace: 1.06, falconAfter: 22, wind: 0,
        night: false, scene: ['mountains', 'sinai'], sky: ['#3a3560', '#ffb978'], hills: '#7a4a48', land: '#a8744c',
    },
];
