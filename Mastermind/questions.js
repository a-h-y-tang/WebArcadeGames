// Hard Questions: the stones and the twelve questions. Verses are from the
// King James Version, some shortened, with '…' wherever words were left out
// of the middle, or where a verse is taken up or left in mid-sentence.

const around = (n, r, turn = 0) => Array.from({ length: n }, (_, i) => {
    const a = ((i + turn) / n) * 2 * Math.PI - Math.PI / 2;
    return [Math.round(200 + 10 * r * Math.cos(a)) / 10, Math.round(200 + 10 * r * Math.sin(a)) / 10];
});

// Named after stones in the breastplate (Exodus 28:17-20). Each has its own
// shape too, cut from a 40 × 40 square, so nobody has to go by colour alone.
const STONES = [
    { name: 'Sardius', colour: 'red', fill: '#e23b3b', points: around(16, 16) },
    { name: 'Ligure', colour: 'orange', fill: '#f58a1f', points: [[20, 3], [38, 34], [2, 34]] },
    { name: 'Topaz', colour: 'yellow', fill: '#f5d327', points: around(4, 18.5) },
    { name: 'Emerald', colour: 'green', fill: '#1fae5b', points: [[13, 2], [27, 2], [32, 7], [32, 33], [27, 38], [13, 38], [8, 33], [8, 7]] },
    { name: 'Sapphire', colour: 'blue', fill: '#2f7bf0', points: around(6, 18) },
    { name: 'Amethyst', colour: 'purple', fill: '#a452e8', points: [[20, 1], [31, 17], [34, 26], [30, 34], [20, 38], [10, 34], [6, 26], [9, 17]] },
    { name: 'Diamond', colour: 'white', fill: '#e4f1f7', points: [[10, 5], [30, 5], [38, 15], [20, 37], [2, 15]] },
    { name: 'Onyx', colour: 'black', fill: '#26222e', points: around(4, 21, 0.5) },
];

const QUESTIONS = [
    {
        name: 'The Fame of Solomon', places: 3, stones: 5, repeats: false, guesses: 8, ref: '1 Kings 10:1',
        verse: 'And when the queen of Sheba heard of the fame of Solomon… she came to prove him with hard questions.',
    },
    {
        name: 'A Very Great Train', places: 4, stones: 5, repeats: false, guesses: 9, ref: '1 Kings 10:2',
        verse: 'And she came to Jerusalem with a very great train, with camels that bare spices, and very much gold, and precious stones…',
    },
    {
        name: 'Not Any Thing Hid', places: 4, stones: 6, repeats: false, guesses: 9, ref: '1 Kings 10:3',
        verse: 'And Solomon told her all her questions: there was not any thing hid from the king, which he told her not.',
    },
    {
        name: 'The House He Had Built', places: 4, stones: 6, repeats: true, guesses: 10, ref: '1 Kings 10:4',
        verse: '…the queen of Sheba had seen all Solomon’s wisdom, and the house that he had built…',
    },
    {
        name: 'His Ascent', places: 4, stones: 6, repeats: true, guesses: 8, ref: '1 Kings 10:5',
        verse: '…and his ascent by which he went up unto the house of the LORD; there was no more spirit in her.',
    },
    {
        name: 'A True Report', places: 4, stones: 7, repeats: true, guesses: 9, ref: '1 Kings 10:6',
        verse: 'And she said to the king, It was a true report that I heard in mine own land of thy acts and of thy wisdom.',
    },
    {
        name: 'The Half Was Not Told', places: 4, stones: 8, repeats: true, guesses: 9, ref: '1 Kings 10:7',
        verse: '…and, behold, the half was not told me: thy wisdom and prosperity exceedeth the fame which I heard.',
    },
    {
        name: 'The Throne of Israel', places: 5, stones: 6, repeats: false, guesses: 9, ref: '1 Kings 10:9',
        verse: 'Blessed be the LORD thy God, which delighted in thee, to set thee on the throne of Israel…',
    },
    {
        name: 'Harps and Psalteries', places: 5, stones: 7, repeats: false, guesses: 9, ref: '1 Kings 10:12',
        verse: 'And the king made of the almug trees pillars for the house of the LORD… harps also and psalteries for singers…',
    },
    {
        name: 'The Throne of Ivory', places: 5, stones: 8, repeats: false, guesses: 10, ref: '1 Kings 10:18',
        verse: 'Moreover the king made a great throne of ivory, and overlaid it with the best gold.',
    },
    {
        name: 'Twelve Lions', places: 5, stones: 7, repeats: true, guesses: 10, ref: '1 Kings 10:20',
        verse: 'And twelve lions stood there on the one side and on the other upon the six steps…',
    },
    {
        name: 'Wisdom in His Heart', places: 5, stones: 8, repeats: true, guesses: 10, ref: '1 Kings 10:24',
        verse: 'And all the earth sought to Solomon, to hear his wisdom, which God had put in his heart.',
    },
];
