// Words of Life: the twelve verses, shortest first, from the King James Version.

const VERSES = [
    {
        name: 'Let There Be Light',
        ref: 'Genesis 1:3',
        text: 'And God said, Let there be light: and there was light.',
    },
    {
        name: 'A Lamp unto My Feet',
        ref: 'Psalm 119:105',
        text: 'Thy word is a lamp unto my feet, and a light unto my path.',
    },
    {
        name: 'The Way',
        ref: 'John 14:6',
        text: 'I am the way, the truth, and the life: no man cometh unto the Father, but by me.',
    },
    {
        name: 'The Greatest of These',
        ref: '1 Corinthians 13:13',
        text: 'And now abideth faith, hope, charity, these three; but the greatest of these is charity.',
    },
    {
        name: 'Come unto Me',
        ref: 'Matthew 11:28',
        text: 'Come unto me, all ye that labour and are heavy laden, and I will give you rest.',
    },
    {
        name: 'The Lord Is My Shepherd',
        ref: 'Psalm 23:1-2',
        text: 'The LORD is my shepherd; I shall not want. He maketh me to lie down in green pastures: he leadeth me beside the still waters.',
    },
    {
        name: 'The Fruit of the Spirit',
        ref: 'Galatians 5:22-23',
        text: 'But the fruit of the Spirit is love, joy, peace, longsuffering, gentleness, goodness, faith, Meekness, temperance: against such there is no law.',
    },
    {
        name: 'He Shall Direct Thy Paths',
        ref: 'Proverbs 3:5-6',
        text: 'Trust in the LORD with all thine heart; and lean not unto thine own understanding. In all thy ways acknowledge him, and he shall direct thy paths.',
    },
    {
        name: 'God So Loved the World',
        ref: 'John 3:16',
        text: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.',
    },
    {
        name: 'Be Strong',
        ref: 'Joshua 1:9',
        text: 'Have not I commanded thee? Be strong and of a good courage; be not afraid, neither be thou dismayed: for the LORD thy God is with thee whithersoever thou goest.',
    },
    {
        name: 'Wings as Eagles',
        ref: 'Isaiah 40:31',
        text: 'But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not faint.',
    },
    {
        name: 'No More Tears',
        ref: 'Revelation 21:4',
        text: 'And God shall wipe away all tears from their eyes; and there shall be no more death, neither sorrow, nor crying, neither shall there be any more pain: for the former things are passed away.',
    },
];

// Short words, and these two, are in the verse from the start.
const MIN_LETTERS = 3;
const GIVEN = new Set(['the', 'and']);

/**
 * The words of a verse that fall, in order: { text, at }, where text is what is
 * typed and `at` is the word's place among all the words of the verse.
 */
function fallingWords(verseText) {
    return verseText.split(' ')
        .map((word, at) => ({ text: word.toLowerCase().replace(/[^a-z]/g, ''), at }))
        .filter(({ text }) => text.length >= MIN_LETTERS && !GIVEN.has(text));
}
