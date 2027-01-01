// Hearts: the twelve tables. Each sets how West, North and East play and how
// many points end the game. Every name comes from its King James verse.

const TABLES = [
    { name: 'A Merry Heart', seats: ['gentle', 'gentle', 'gentle'], target: 50, ref: 'Proverbs 17:22', verse: 'A merry heart doeth good like a medicine.' },
    { name: 'A Willing Heart', seats: ['gentle', 'club', 'gentle'], target: 50, ref: 'Exodus 35:5', verse: 'Whosoever is of a willing heart, let him bring it, an offering of the LORD.' },
    { name: 'A Tender Heart', seats: ['gentle', 'gentle', 'gentle'], target: 100, ref: '2 Chronicles 34:27', verse: 'Because thine heart was tender, and thou didst humble thyself before God.' },
    { name: 'A Glad Heart', seats: ['club', 'gentle', 'club'], target: 75, ref: 'Psalm 4:7', verse: 'Thou hast put gladness in my heart.' },
    { name: 'A Clean Heart', seats: ['club', 'club', 'club'], target: 50, ref: 'Psalm 51:10', verse: 'Create in me a clean heart, O God; and renew a right spirit within me.' },
    { name: 'A Fixed Heart', seats: ['club', 'club', 'club'], target: 75, ref: 'Psalm 57:7', verse: 'My heart is fixed, O God, my heart is fixed: I will sing and give praise.' },
    { name: 'A Pure Heart', seats: ['club', 'club', 'club'], target: 100, ref: 'Matthew 5:8', verse: 'Blessed are the pure in heart: for they shall see God.' },
    { name: 'A Strong Heart', seats: ['club', 'sharp', 'club'], target: 75, ref: 'Psalm 31:24', verse: 'Be of good courage, and he shall strengthen your heart, all ye that hope in the LORD.' },
    { name: 'A Wise Heart', seats: ['sharp', 'club', 'sharp'], target: 75, ref: 'Psalm 90:12', verse: 'So teach us to number our days, that we may apply our hearts unto wisdom.' },
    { name: 'An Understanding Heart', seats: ['sharp', 'sharp', 'sharp'], target: 50, ref: '1 Kings 3:9', verse: 'Give therefore thy servant an understanding heart.' },
    { name: 'A Perfect Heart', seats: ['sharp', 'sharp', 'sharp'], target: 75, ref: '1 Kings 8:61', verse: 'Let your heart therefore be perfect with the LORD our God.' },
    { name: 'A Whole Heart', seats: ['sharp', 'sharp', 'sharp'], target: 100, ref: 'Deuteronomy 6:5', verse: 'Thou shalt love the LORD thy God with all thine heart.' },
];
