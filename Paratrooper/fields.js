// Good Ground: the twelve fields, in the order the Bible comes to them.
//
//   flock  how many of each bird cross the field
//   every  seconds between birds, give or take a little
//   speed  how fast a crow flies; the others are quicker or slower than that
//   wind   how fast thistledown drifts sideways, to the right if above zero
//   light  the time of day, one of LIGHTS in draw.js
//   note   what is new here
//
// Verses are from the King James Version.

const FIELDS = [
    {
        name: 'Gerar', light: 'dawn', flock: { crow: 8 }, every: 3.2, speed: 74, wind: 0,
        note: 'Crows carry two thistles each.',
        verse: 'Then Isaac sowed in that land, and received in the same year an hundredfold.', ref: 'Genesis 26:12',
    },
    {
        name: 'Shechem', light: 'day', flock: { crow: 10, dove: 3 }, every: 2.9, speed: 78, wind: 0,
        note: 'Doves carry nothing. Let them by.',
        verse: 'And he bought a parcel of a field, where he had spread his tent.', ref: 'Genesis 33:19',
    },
    {
        name: 'Goshen', light: 'noon', flock: { crow: 10, swift: 4 }, every: 2.8, speed: 82, wind: 0,
        note: 'Swifts are quick and fly low.',
        verse: 'And Joseph gathered corn as the sand of the sea, very much.', ref: 'Genesis 41:49',
    },
    {
        name: 'Bethlehem', light: 'gold', flock: { crow: 13, swift: 4, dove: 3 }, every: 2.75, speed: 84, wind: 0,
        note: 'One more sowing if you keep this field.',
        verse: 'And, behold, Boaz came from Bethlehem, and said unto the reapers, The LORD be with you.', ref: 'Ruth 2:4',
    },
    {
        name: 'Beth-shemesh', light: 'day', flock: { crow: 12, raven: 4 }, every: 2.7, speed: 86, wind: 0,
        note: 'Ravens carry three and take two stones.',
        verse: 'And they of Beth-shemesh were reaping their wheat harvest in the valley.', ref: '1 Samuel 6:13',
    },
    {
        name: 'Gilgal', light: 'storm', flock: { crow: 15, swift: 4, dove: 3 }, every: 2.5, speed: 88, wind: 14,
        note: 'A wind from the west. Aim where they will be.',
        verse: 'Is it not wheat harvest to day?', ref: '1 Samuel 12:17',
    },
    {
        name: 'Lehi', light: 'dusk', flock: { crow: 14, swift: 5, raven: 4 }, every: 2.5, speed: 90, wind: 0,
        note: 'Shammah kept a field of lentils here, alone.',
        verse: 'But he stood in the midst of the ground, and defended it.', ref: '2 Samuel 23:12',
    },
    {
        name: 'Ornan’s floor', light: 'gold', flock: { crow: 17, swift: 5, dove: 6 }, every: 2.1, speed: 92, wind: -18,
        note: 'Many doves, and one more sowing at the end.',
        verse: 'Now Ornan was threshing wheat.', ref: '1 Chronicles 21:20',
    },
    {
        name: 'Abel-meholah', light: 'dawn', flock: { crow: 16, swift: 5, raven: 6 }, every: 2.55, speed: 94, wind: 0,
        note: 'More ravens. Meet them early.',
        verse: '… Elisha the son of Shaphat, who was plowing with twelve yoke of oxen before him.', ref: '1 Kings 19:19',
    },
    {
        name: 'Shunem', light: 'noon', flock: { crow: 13, swift: 14, dove: 4 }, every: 2.35, speed: 96, wind: 0,
        note: 'A sky full of swifts.',
        verse: '… he went out to his father to the reapers.', ref: '2 Kings 4:18',
    },
    {
        name: 'Anathoth', light: 'storm', flock: { crow: 15, swift: 6, raven: 8 }, every: 2.2, speed: 98, wind: 22,
        note: 'Ravens, and a strong wind.',
        verse: 'Houses and fields and vineyards shall be possessed again in this land.', ref: 'Jeremiah 32:15',
    },
    {
        name: 'Galilee', light: 'gold', flock: { crow: 18, swift: 9, raven: 7, dove: 5 }, every: 2.2, speed: 100, wind: -14,
        note: 'The last field, and every bird there is.',
        verse: 'But other fell into good ground, and brought forth fruit, some an hundredfold, some sixtyfold, some thirtyfold.', ref: 'Matthew 13:8',
    },
];
