// Twelve Baskets: the twelve places, and the full card. Each place opens some
// of the rows, one turn for each, and asks for `goal` points in all. The verses
// are from the King James Version.

const PLACES = [
    {
        name: 'The Tent at Mamre', goal: 45, rows: ['fours', 'fives', 'sixes', 'fragments'],
        verse: 'Make ready quickly three measures of fine meal, knead it, and make cakes upon the hearth.', ref: 'Genesis 18:6',
        tip: 'Roll, then hold the dice you want to keep.',
    },
    {
        name: 'The Palms of Elim', goal: 65, rows: ['threes', 'fives', 'sixes', 'threeAlike', 'fragments'],
        verse: 'And they came to Elim, where were twelve wells of water, and threescore and ten palm trees.', ref: 'Exodus 15:27',
        tip: 'You have three rolls in a turn, but you may write sooner.',
    },
    {
        name: 'The Wilderness of Sin', goal: 70, rows: ['twos', 'fours', 'sixes', 'fourInOrder', 'fragments'],
        verse: 'This is the bread which the LORD hath given you to eat.', ref: 'Exodus 16:15',
        tip: 'Four in order is 1 2 3 4, 2 3 4 5 or 3 4 5 6.',
    },
    {
        name: 'Mealtime at Bethlehem', goal: 70, rows: ['fives', 'sixes', 'threeAlike', 'threeTwo', 'fragments'],
        verse: 'At mealtime come thou hither, and eat of the bread.', ref: 'Ruth 2:14',
        tip: 'Keep Fragments for a turn that goes wrong: any dice score there.',
    },
    {
        name: 'The Table at Nob', goal: 80, rows: ['threes', 'fours', 'fives', 'fourInOrder', 'fiveInOrder', 'fragments'],
        verse: 'So the priest gave him hallowed bread.', ref: '1 Samuel 21:6',
        tip: '2 3 4 5 may grow at either end. 1 2 3 4 grows only at one.',
    },
    {
        name: 'The Brook Cherith', goal: 45, rows: ['ones', 'twos', 'threes', 'fours', 'fives', 'sixes'],
        verse: 'And the ravens brought him bread and flesh in the morning.', ref: '1 Kings 17:6',
        tip: 'Three of each face makes 63, and the two fishes add 35.',
    },
    {
        name: 'The Widow of Zarephath', goal: 90, rows: ['fives', 'sixes', 'threeAlike', 'fourAlike', 'threeTwo', 'fragments'],
        verse: 'And the barrel of meal wasted not, neither did the cruse of oil fail.', ref: '1 Kings 17:16',
        tip: 'A high face is worth more in the rows that add all five dice.',
    },
    {
        name: 'Twenty Loaves at Gilgal', goal: 110, rows: ['twos', 'fours', 'sixes', 'threeTwo', 'fourInOrder', 'fiveInOrder', 'fragments'],
        verse: 'They shall eat, and shall leave thereof.', ref: '2 Kings 4:43',
        tip: 'When a turn goes wrong, lose the row that is worth least.',
    },
    {
        name: 'The Green Grass', goal: 90, rows: ['threes', 'fives', 'sixes', 'threeAlike', 'fourAlike', 'fiveLoaves', 'fragments'],
        verse: 'There is a lad here, which hath five barley loaves, and two small fishes.', ref: 'John 6:9',
        tip: 'Five dice alike are the five loaves, worth 50.',
    },
    {
        name: 'The Coasts of Decapolis', goal: 115, rows: ['threeAlike', 'fourAlike', 'threeTwo', 'fourInOrder', 'fiveInOrder', 'fiveLoaves', 'fragments'],
        verse: 'So they did eat, and were filled.', ref: 'Mark 8:8',
        tip: 'Two pairs already? One die more makes three and two.',
    },
    {
        name: 'The Inn at Emmaus', goal: 135, rows: ['ones', 'twos', 'threes', 'fours', 'fives', 'sixes', 'threeAlike', 'fourAlike', 'threeTwo', 'fragments'],
        verse: 'He took bread, and blessed it, and brake, and gave to them.', ref: 'Luke 24:30',
        tip: 'The two fishes are back: 63 from the first six rows.',
    },
    {
        name: 'The Shore of Tiberias', goal: 210, rows: ALL_ROWS,
        verse: 'Jesus saith unto them, Come and dine.', ref: 'John 21:12',
        tip: 'The last place, and the whole card. Gather up every basket!',
    },
];

/** The classic game: the whole card once, for as many points as you can. */
const CARD = {
    name: 'One full card', goal: 0, rows: ALL_ROWS,
    verse: 'Gather up the fragments that remain, that nothing be lost.', ref: 'John 6:12',
    tip: 'Thirteen rows, thirteen turns. Write in every row once.',
};
