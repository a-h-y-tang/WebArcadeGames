// The twelve fields, in the order their verses come in the Bible (King James
// Version, some shortened).
//
//   furrows      what is in each furrow at the start, the same for both sides
//   first        who sows first: 1 you, 2 the neighbour
//   depth, slip  how many sowings the neighbour looks ahead, and the share of
//                turns on which they sow any furrow at all
//   soil, land   the colours of the field
const FIELDS = [
    { name: 'Seedtime', ref: 'Genesis 8:22', verse: 'While the earth remaineth, seedtime and harvest… shall not cease.',
        furrows: [4, 4, 4, 4, 4, 4], first: 1, depth: 1, slip: 0.6, soil: '#6b4326', land: '#5f8a3c' },
    { name: 'Isaac in Gerar', ref: 'Genesis 26:12', verse: 'Then Isaac sowed in that land, and received in the same year an hundredfold: and the LORD blessed him.',
        furrows: [3, 3, 3, 3, 3, 3], first: 2, depth: 1, slip: 0.6, soil: '#7d5530', land: '#8b8f45' },
    { name: 'Joseph’s Plenty', ref: 'Genesis 41:49', verse: 'And Joseph gathered corn as the sand of the sea, very much.',
        furrows: [5, 5, 5, 5, 5, 5], first: 1, depth: 1, slip: 0.3, soil: '#4b3222', land: '#3f8a5a' },
    { name: 'Hills and Valleys', ref: 'Deuteronomy 11:11', verse: 'A land of hills and valleys, and drinketh water of the rain of heaven.',
        furrows: [2, 4, 6, 6, 4, 2], first: 1, depth: 1, slip: 0.3, soil: '#5e4030', land: '#4d8069' },
    { name: 'Gideon’s Wheat', ref: 'Judges 6:11', verse: 'Gideon threshed wheat by the winepress, to hide it from the Midianites.',
        furrows: [8, 0, 0, 0, 0, 8], first: 1, depth: 1, slip: 0.3, soil: '#6a3d35', land: '#7a7f4a' },
    { name: 'Barley at Bethlehem', ref: 'Ruth 1:22', verse: 'And they came to Bethlehem in the beginning of barley harvest.',
        furrows: [1, 2, 3, 4, 5, 6], first: 1, depth: 2, slip: 0.2, soil: '#74502c', land: '#a08c3e' },
    { name: 'The Valley of Beth-shemesh', ref: '1 Samuel 6:13', verse: 'And they of Beth-shemesh were reaping their wheat harvest in the valley.',
        furrows: [6, 4, 2, 2, 4, 6], first: 1, depth: 2, slip: 0.2, soil: '#583a26', land: '#578052' },
    { name: 'Ornan’s Threshingfloor', ref: '1 Chronicles 21:20', verse: 'Now Ornan was threshing wheat.',
        furrows: [0, 6, 0, 6, 0, 6], first: 1, depth: 2, slip: 0.2, soil: '#7a5a3c', land: '#9a8450' },
    { name: 'Sown in Tears', ref: 'Psalm 126:5', verse: 'They that sow in tears shall reap in joy.',
        furrows: [4, 4, 4, 4, 4, 4], first: 1, depth: 3, slip: 0.1, soil: '#3f3530', land: '#4a6f7c' },
    { name: 'Fallow Ground', ref: 'Hosea 10:12', verse: 'Sow to yourselves in righteousness, reap in mercy; break up your fallow ground.',
        furrows: [0, 0, 9, 9, 0, 0], first: 1, depth: 3, slip: 0.1, soil: '#6f4b3a', land: '#8a7452' },
    { name: 'White Already to Harvest', ref: 'John 4:35', verse: 'Lift up your eyes, and look on the fields; for they are white already to harvest.',
        furrows: [5, 5, 5, 5, 5, 5], first: 1, depth: 4, slip: 0.1, soil: '#5b442c', land: '#b09a55' },
    { name: 'Sown Bountifully', ref: '2 Corinthians 9:6', verse: 'He which soweth bountifully shall reap also bountifully.',
        furrows: [6, 6, 6, 6, 6, 6], first: 1, depth: 5, slip: 0.1, soil: '#4a2f1d', land: '#4f8f3f' },
];
