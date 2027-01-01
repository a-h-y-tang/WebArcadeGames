// Bringing in the Sheaves: the twelve fields, from first to last.
//
//   winds   how many whirlwinds come down on it in all
//   first   how many of them are there at the start
//   every   seconds from one of the others to the next
//   pace    how fast they move, and how often they throw hail, against 1 as the usual
//   sky     top and bottom of the sky
//   land    far hills, near hills, stubble
//   seed    the shape of its hills

const MORNING = { sky: ['#6fa8d6', '#fbe3b5'], land: ['#a9b893', '#8a9a5f', '#d9ae55'] };
const NOON = { sky: ['#3f8fcf', '#d4ecf0'], land: ['#9db58a', '#6f9150', '#e0b94f'] };
const EVENING = { sky: ['#5a4b86', '#f5a765'], land: ['#96708a', '#70554f', '#c98d42'] };
const DUSK = { sky: ['#232a57', '#a77494'], land: ['#57507a', '#3f3d55', '#a2783f'] };

const FIELDS = [
    { name: 'Gerar', ref: 'Genesis 26:12', verse: 'Then Isaac sowed in that land, and received in the same year an hundredfold: and the LORD blessed him.', winds: 8, first: 3, every: 3.4, pace: 0.8, seed: 2612, ...MORNING },
    { name: 'The Vale of Hebron', ref: 'Genesis 37:7', verse: 'For, behold, we were binding sheaves in the field, and, lo, my sheaf arose, and also stood upright.', winds: 9, first: 3, every: 3.2, pace: 0.86, seed: 3707, ...NOON },
    { name: 'The Plenteous Years', ref: 'Genesis 41:47', verse: 'And in the seven plenteous years the earth brought forth by handfuls.', winds: 11, first: 4, every: 3, pace: 0.92, seed: 4147, ...EVENING },
    { name: 'The Firstfruits', ref: 'Leviticus 23:10', verse: 'Ye shall bring a sheaf of the firstfruits of your harvest unto the priest.', winds: 12, first: 4, every: 2.8, pace: 0.96, seed: 2310, ...DUSK },
    { name: 'Ophrah', ref: 'Judges 6:11', verse: 'And his son Gideon threshed wheat by the winepress, to hide it from the Midianites.', winds: 14, first: 5, every: 2.7, pace: 1, seed: 611, ...MORNING },
    { name: 'The Field of Boaz', ref: 'Ruth 2:7', verse: 'I pray you, let me glean and gather after the reapers among the sheaves.', winds: 15, first: 5, every: 2.6, pace: 1.04, seed: 207, ...NOON },
    { name: 'Beth-shemesh', ref: '1 Samuel 6:13', verse: 'And they of Beth-shemesh were reaping their wheat harvest in the valley.', winds: 17, first: 5, every: 2.5, pace: 1.08, seed: 613, ...EVENING },
    { name: 'Pas-dammim', ref: '1 Chronicles 11:14', verse: 'And they set themselves in the midst of that parcel, and delivered it.', winds: 18, first: 6, every: 2.4, pace: 1.12, seed: 1114, ...DUSK },
    { name: 'The Floor of Ornan', ref: '1 Chronicles 21:20', verse: 'Now Ornan was threshing wheat.', winds: 20, first: 6, every: 2.3, pace: 1.16, seed: 2120, ...MORNING },
    { name: 'The Top of the Mountains', ref: 'Psalm 72:16', verse: 'There shall be an handful of corn in the earth upon the top of the mountains.', winds: 21, first: 6, every: 2.2, pace: 1.2, seed: 7216, ...NOON },
    { name: 'Sychar', ref: 'John 4:35', verse: 'Lift up your eyes, and look on the fields; for they are white already to harvest.', winds: 23, first: 7, every: 2.1, pace: 1.25, seed: 435, ...EVENING },
    { name: 'Zion', ref: 'Psalm 126:6', verse: 'He that goeth forth and weepeth, bearing precious seed, shall doubtless come again with rejoicing, bringing his sheaves with him.', winds: 24, first: 7, every: 2, pace: 1.3, seed: 1266, ...MORNING },
];
