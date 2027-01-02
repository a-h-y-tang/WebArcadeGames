// Klondike: the twelve numbered deals, from the gentlest to the hardest. How they were
// chosen is in DESIGN.md. The verses are from the King James Version.

const DEALS = [
    { number: 264, name: 'Seek and Find', ref: 'Matthew 7:7', verse: 'Ask, and it shall be given you; seek, and ye shall find; knock, and it shall be opened unto you.' },
    { number: 184, name: 'Hid Treasure', ref: 'Matthew 13:44', verse: 'The kingdom of heaven is like unto treasure hid in a field.' },
    { number: 992, name: 'The Lighted Candle', ref: 'Luke 15:8', verse: 'Doth not light a candle, and sweep the house, and seek diligently till she find it?' },
    { number: 1115, name: 'Hid Three Months', ref: 'Hebrews 11:23', verse: 'By faith Moses, when he was born, was hid three months of his parents.' },
    { number: 218, name: 'Stalks of Flax', ref: 'Joshua 2:6', verse: 'She had brought them up to the roof of the house, and hid them with the stalks of flax.' },
    { number: 297, name: 'The Wells of Water', ref: 'Genesis 26:18', verse: 'And Isaac digged again the wells of water, which they had digged in the days of Abraham his father.' },
    { number: 544, name: 'The Book Found', ref: '2 Kings 22:8', verse: 'I have found the book of the law in the house of the LORD.' },
    { number: 1008, name: 'By Fifty in a Cave', ref: '1 Kings 18:4', verse: 'Obadiah took an hundred prophets, and hid them by fifty in a cave, and fed them with bread and water.' },
    { number: 42, name: 'As for Hid Treasures', ref: 'Proverbs 2:4-5', verse: 'If thou seekest her as silver, and searchest for her as for hid treasures; then shalt thou understand the fear of the LORD.' },
    { number: 226, name: 'The Honour of Kings', ref: 'Proverbs 25:2', verse: 'It is the glory of God to conceal a thing: but the honour of kings is to search out a matter.' },
    { number: 630, name: 'Deep and Secret Things', ref: 'Daniel 2:22', verse: 'He revealeth the deep and secret things: he knoweth what is in the darkness, and the light dwelleth with him.' },
    { number: 790, name: 'Face to Face', ref: '1 Corinthians 13:12', verse: 'For now we see through a glass, darkly; but then face to face.' },
];

// Any other game is dealt by its number, and is deal 0.
const RANDOM = { name: 'Random deal', ref: 'Psalm 139:12', verse: 'Yea, the darkness hideth not from thee; but the night shineth as the day.' };
const LAST_NUMBER = 1000000;

const dealInfo = (deal) => (deal ? DEALS[deal - 1] : RANDOM);

/** The number of a game that can be won. About three in four are found to be, at 20 ms each. */
function randomNumber() {
    let number;
    do number = 1 + Math.floor(Math.random() * LAST_NUMBER); while (!findWay(dealCards(number), QUICK_SEARCH));
    return number;
}
