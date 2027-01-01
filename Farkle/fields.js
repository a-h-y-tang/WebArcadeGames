// Handfuls of Purpose: the twelve fields, and the long race. `goal` is the
// points to carry home in so many `days`; `least` is the smallest load worth
// carrying. The verses follow Ruth 1 and 2 in the King James Version.

const FIELDS = [
    {
        name: 'The Road to Bethlehem', goal: 1000, days: 5, least: 0,
        verse: 'They came to Bethlehem in the beginning of barley harvest.', ref: 'Ruth 1:22',
        tip: 'Roll the dice, then pick the ones that score.',
    },
    {
        name: 'The Edge of the Field', goal: 1500, days: 6, least: 0,
        verse: 'Let me now go to the field, and glean ears of corn.', ref: 'Ruth 2:2',
        tip: 'A 1 is 100 and a 5 is 50. Other faces need three alike.',
    },
    {
        name: 'After the Reapers', goal: 2000, days: 7, least: 0,
        verse: 'And she went, and came, and gleaned in the field after the reapers.', ref: 'Ruth 2:3',
        tip: 'You need not pick every die that scores. More dice are safer to roll.',
    },
    {
        name: 'The Greeting', goal: 2000, days: 7, least: 300,
        verse: 'And they answered him, The LORD bless thee.', ref: 'Ruth 2:4',
        tip: 'Too far to walk for a little: carry 300 or more at a time.',
    },
    {
        name: 'Since the Morning', goal: 2500, days: 7, least: 0,
        verse: 'So she came, and hath continued even from the morning until now.', ref: 'Ruth 2:7',
        tip: 'Each day left over when you finish is worth 200 points.',
    },
    {
        name: 'Beside the Maidens', goal: 3000, days: 8, least: 0,
        verse: 'Let thine eyes be on the field that they do reap, and go thou after them.', ref: 'Ruth 2:9',
        tip: 'When all six dice count, you may roll all six again.',
    },
    {
        name: 'Under His Wings', goal: 2500, days: 7, least: 400,
        verse: 'The LORD recompense thy work, and a full reward be given thee.', ref: 'Ruth 2:12',
        tip: 'Carry 400 or more at a time here.',
    },
    {
        name: 'Mealtime', goal: 3000, days: 7, least: 0,
        verse: 'And she did eat, and was sufficed, and left.', ref: 'Ruth 2:14',
        tip: 'Two dice find nothing nearly half the time. Know when to stop.',
    },
    {
        name: 'Among the Sheaves', goal: 3500, days: 8, least: 0,
        verse: 'Let her glean even among the sheaves, and reproach her not.', ref: 'Ruth 2:15',
        tip: 'Behind? Roll a little longer. Ahead? Carry a little sooner.',
    },
    {
        name: 'Handfuls of Purpose', goal: 4000, days: 9, least: 500,
        verse: 'And let fall also some of the handfuls of purpose for her.', ref: 'Ruth 2:16',
        tip: 'Carry 500 or more at a time here.',
    },
    {
        name: 'Until the Evening', goal: 4000, days: 8, least: 0,
        verse: 'So she gleaned in the field until even, and beat out that she had gleaned.', ref: 'Ruth 2:17',
        tip: 'Aim for 500 points each day.',
    },
    {
        name: 'The End of Harvest', goal: 5000, days: 10, least: 0,
        verse: 'So she kept fast by the maidens of Boaz to glean unto the end of barley harvest.', ref: 'Ruth 2:23',
        tip: 'The last field. Gather it all in!',
    },
];

/** The classic game: one long field, and as many days as it takes. */
const RACE = {
    name: 'Race to 10,000', goal: 10000, days: Infinity, least: 0,
    verse: 'He that gathereth by labour shall increase.', ref: 'Proverbs 13:11',
    tip: 'Carry home 10,000 points in as few days as you can.',
};
