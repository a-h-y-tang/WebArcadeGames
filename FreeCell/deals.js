// FreeCell: the twelve numbered deals, from the gentlest to the hardest. How they were
// chosen is in DESIGN.md. The verses are from the King James Version.

const DEALS = [
    { number: 1150, name: 'Small Things', ref: 'Zechariah 4:10', verse: 'For who hath despised the day of small things?' },
    { number: 1529, name: 'In Order', ref: '1 Corinthians 14:40', verse: 'Let all things be done decently and in order.' },
    { number: 1839, name: 'A Season', ref: 'Ecclesiastes 3:1', verse: 'To every thing there is a season, and a time to every purpose under the heaven.' },
    { number: 1187, name: 'Ponder the Path', ref: 'Proverbs 4:26', verse: 'Ponder the path of thy feet, and let all thy ways be established.' },
    { number: 2526, name: 'Line upon Line', ref: 'Isaiah 28:10', verse: 'Line upon line, line upon line; here a little, and there a little.' },
    { number: 2177, name: 'Good Counsel', ref: 'Proverbs 20:18', verse: 'Every purpose is established by counsel.' },
    { number: 1977, name: 'The Diligent', ref: 'Proverbs 21:5', verse: 'The thoughts of the diligent tend only to plenteousness.' },
    { number: 2291, name: 'Direct Thy Paths', ref: 'Proverbs 3:6', verse: 'In all thy ways acknowledge him, and he shall direct thy paths.' },
    { number: 1930, name: 'Not Weary', ref: 'Galatians 6:9', verse: 'And let us not be weary in well doing: for in due season we shall reap, if we faint not.' },
    { number: 2254, name: 'Long Patience', ref: 'James 5:7', verse: 'Behold, the husbandman waiteth for the precious fruit of the earth, and hath long patience for it.' },
    { number: 2563, name: 'Patient in Spirit', ref: 'Ecclesiastes 7:8', verse: 'Better is the end of a thing than the beginning thereof: and the patient in spirit is better than the proud in spirit.' },
    { number: 1443, name: 'The Course Finished', ref: '2 Timothy 4:7', verse: 'I have fought a good fight, I have finished my course, I have kept the faith.' },
];

// Any other game is dealt by its number, and is deal 0.
const RANDOM = { name: 'Random deal', ref: 'Proverbs 16:9', verse: 'A man’s heart deviseth his way: but the LORD directeth his steps.' };
const LAST_NUMBER = 1000000;

// The only games up to LAST_NUMBER that cannot be won.
const UNWINNABLE = [11982, 146692, 186216, 455889, 495505, 512118, 517776, 781948];

const dealInfo = (deal) => (deal ? DEALS[deal - 1] : RANDOM);

function randomNumber() {
    let number;
    do number = 1 + Math.floor(Math.random() * LAST_NUMBER); while (UNWINNABLE.includes(number));
    return number;
}
