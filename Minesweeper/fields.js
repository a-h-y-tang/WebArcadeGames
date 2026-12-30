// Wheat and Tares: the twelve fields, and what clearing one is worth. Fields are
// written upright, `w` wide and `h` high; the screen may show them on their side.
// Verses are from the King James Version.

const FIELDS = [
    { name: 'Gerar', w: 7, h: 7, tares: 6, ref: 'Genesis 26:12',
        verse: 'Then Isaac sowed in that land, and received in the same year an hundredfold: and the LORD blessed him.' },
    { name: 'The Storehouse Fields', w: 8, h: 8, tares: 8, ref: 'Genesis 41:49',
        verse: 'And Joseph gathered corn as the sand of the sea, very much.' },
    { name: 'The Winepress of Ophrah', w: 8, h: 9, tares: 10, ref: 'Judges 6:11',
        verse: 'His son Gideon threshed wheat by the winepress, to hide it from the Midianites.' },
    { name: 'The Fields of Boaz', w: 9, h: 9, tares: 10, ref: 'Ruth 2:23',
        verse: 'So she kept fast by the maidens of Boaz to glean unto the end of barley harvest and of wheat harvest.' },
    { name: 'Beth-shemesh', w: 9, h: 10, tares: 13, ref: '1 Samuel 6:13',
        verse: 'And they of Beth-shemesh were reaping their wheat harvest in the valley.' },
    { name: 'Ornan’s Threshingfloor', w: 9, h: 11, tares: 15, ref: '1 Chronicles 21:20',
        verse: 'Now Ornan was threshing wheat.' },
    { name: 'Baal-shalisha', w: 9, h: 12, tares: 18, ref: '2 Kings 4:42',
        verse: 'And brought the man of God bread of the firstfruits, twenty loaves of barley, and full ears of corn in the husk thereof.' },
    { name: 'The Singing Valleys', w: 9, h: 12, tares: 20, ref: 'Psalm 65:13',
        verse: 'The valleys also are covered over with corn; they shout for joy, they also sing.' },
    { name: 'Minnith', w: 10, h: 12, tares: 22, ref: 'Ezekiel 27:17',
        verse: 'They traded in thy market wheat of Minnith, and Pannag, and honey, and oil, and balm.' },
    { name: 'The Sabbath Cornfields', w: 10, h: 13, tares: 25, ref: 'Mark 2:23',
        verse: 'And his disciples began, as they went, to pluck the ears of corn.' },
    { name: 'Sychar', w: 10, h: 13, tares: 27, ref: 'John 4:35',
        verse: 'Lift up your eyes, and look on the fields; for they are white already to harvest.' },
    { name: 'The Householder’s Field', w: 10, h: 14, tares: 30, ref: 'Matthew 13:30',
        verse: 'Gather ye together first the tares, and bind them in bundles to burn them: but gather the wheat into my barn.' },
];

const HINT_COST = 25;
const TRY_BONUS = 250; // for each try left at the end of the last field

/** Points for clearing a field: more for later ones, one more for each second under three a square, less for hints. */
function pointsFor(field, secs, hints) {
    const { w, h, tares } = FIELDS[field - 1];
    const spare = Math.max(0, 3 * (w * h - tares) - secs);
    return Math.max(10, 100 * field + spare - HINT_COST * hints);
}
