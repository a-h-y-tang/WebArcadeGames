// Honey out of the Rock: the foes and the twelve meadows.

/** What each kind of foe is worth when it is sent away. */
const FOES = {
    wasp: { points: 100 },
    hornet: { points: 200 },
    robberfly: { points: 300 },
    dragonfly: { points: 400 },
    beeeater: { points: 500 },
};

/**
 * speed: of the foes, in units a second; the bee flies at 150, so it can
 *   always get away.
 * most: how many foes are about at once.
 * gustGap: seconds between one foe's gusts, more or less.
 * quota: how many to send away before the bees move on.
 * look: how draw.js paints the ground. `plants` is what grows there.
 */
const MEADOWS = [
    { name: 'Lilies of Galilee', verse: 'Consider the lilies of the field, how they grow.', ref: 'Matthew 6:28',
        foe: 'wasp', speed: 95, most: 3, gustGap: 2.6, quota: 8,
        look: { ground: '#4b7340', patch: '#557f48', plants: 'flowers', colours: ['#f4efe4', '#e9dff2', '#f3d9e4'] } },
    { name: 'Roses of Sharon', verse: 'I am the rose of Sharon, and the lily of the valleys.', ref: 'Song of Solomon 2:1',
        foe: 'wasp', speed: 100, most: 3, gustGap: 2.5, quota: 9,
        look: { ground: '#466b41', patch: '#3e613b', plants: 'flowers', colours: ['#d9577a', '#e88aa2', '#f3e3e6'] } },
    { name: 'Barley of Bethlehem', verse: 'A land of wheat, and barley, and vines.', ref: 'Deuteronomy 8:8',
        foe: 'hornet', speed: 106, most: 4, gustGap: 2.3, quota: 10,
        look: { ground: '#917a3c', patch: '#84703a', plants: 'rows', colours: ['#c0a252', '#b39548', '#cf5a42'] } },
    { name: 'Vines of Eshcol', verse: 'Surely it floweth with milk and honey.', ref: 'Numbers 13:27',
        foe: 'hornet', speed: 112, most: 4, gustGap: 2.2, quota: 11,
        look: { ground: '#7d6247', patch: '#735a42', plants: 'rows', colours: ['#4f7a3a', '#5d8a42', '#70437c'] } },
    { name: 'Jonathan’s Wood', verse: 'Behold, the honey dropped.', ref: '1 Samuel 14:26',
        foe: 'robberfly', speed: 117, most: 4, gustGap: 2.1, quota: 12,
        look: { ground: '#3f5d39', patch: '#385434', plants: 'trees', colours: ['#2f5230', '#3a6138', '#c9a94e'] } },
    { name: 'Balm of Gilead', verse: 'Carry down the man a present, a little balm, and a little honey.', ref: 'Genesis 43:11',
        foe: 'robberfly', speed: 122, most: 4, gustGap: 2, quota: 12,
        look: { ground: '#6a7445', patch: '#5f693f', plants: 'trees', colours: ['#4c6a37', '#5a7a40', '#c8503c'] } },
    { name: 'Fig Trees in Spring', verse: 'The flowers appear on the earth; the time of the singing of birds is come.', ref: 'Song of Solomon 2:12',
        foe: 'robberfly', speed: 126, most: 4, gustGap: 1.9, quota: 13,
        look: { ground: '#537a47', patch: '#5f8750', plants: 'trees', colours: ['#3f6d38', '#528347', '#efc7d3'] } },
    { name: 'Banks of Jordan', verse: 'His meat was locusts and wild honey.', ref: 'Matthew 3:4',
        foe: 'dragonfly', speed: 130, most: 4, gustGap: 1.8, quota: 13,
        look: { ground: '#64753f', patch: '#58693a', plants: 'river', colours: ['#3f7f92', '#7f9a4a', '#e6e0c6'] } },
    { name: 'Cool of En-gedi', verse: 'As a cluster of camphire in the vineyards of En-gedi.', ref: 'Song of Solomon 1:14',
        foe: 'dragonfly', speed: 134, most: 5, gustGap: 1.8, quota: 14,
        look: { ground: '#8a7350', patch: '#7d6848', plants: 'river', colours: ['#3c8a8a', '#57803f', '#f2ead0'] } },
    { name: 'The Desert in Bloom', verse: 'The desert shall rejoice, and blossom as the rose.', ref: 'Isaiah 35:1',
        foe: 'beeeater', speed: 138, most: 5, gustGap: 1.8, quota: 14,
        look: { ground: '#a07a4c', patch: '#946f45', plants: 'flowers', colours: ['#d84f5e', '#ecb34a', '#b86aa6'] } },
    { name: 'The Lion’s Path', verse: 'There was a swarm of bees and honey in the carcase of the lion.', ref: 'Judges 14:8',
        foe: 'beeeater', speed: 142, most: 5, gustGap: 1.8, quota: 15,
        look: { ground: '#7a6a42', patch: '#6e5f3c', plants: 'stones', colours: ['#a89878', '#8f8164', '#e2b53f'] } },
    { name: 'The Rock', verse: 'With honey out of the rock should I have satisfied thee.', ref: 'Psalm 81:16',
        foe: 'beeeater', speed: 146, most: 5, gustGap: 1.7, quota: 16,
        look: { ground: '#756a5c', patch: '#6a6054', plants: 'stones', colours: ['#a59784', '#90836f', '#dfa23a'] } },
];
