// Ark Builder: the twelve stages. `target` is how many timbers to lay, `width`
// the width of the first one, `speed` in yard units a second for the first
// timber, and `wind` how much the speed rises and falls around that (0 to 1).
// Verses are from the King James Version.

const STAGES = [
    { name: 'The Keel', target: 8, width: 120, speed: 140, wind: 0,
        verse: 'Make thee an ark of gopher wood.', ref: 'Genesis 6:14' },
    { name: 'The Rooms', target: 10, width: 120, speed: 150, wind: 0,
        verse: 'Rooms shalt thou make in the ark.', ref: 'Genesis 6:14' },
    { name: 'The Pitch', target: 10, width: 120, speed: 170, wind: 0,
        verse: 'And shalt pitch it within and without with pitch.', ref: 'Genesis 6:14' },
    { name: 'Three Hundred Cubits', target: 16, width: 160, speed: 160, wind: 0,
        verse: 'The length of the ark shall be three hundred cubits.', ref: 'Genesis 6:15' },
    { name: 'The Window', target: 10, width: 120, speed: 150, wind: 0.3,
        verse: 'A window shalt thou make to the ark, and in a cubit shalt thou finish it above.', ref: 'Genesis 6:16' },
    { name: 'The Door', target: 12, width: 110, speed: 160, wind: 0.3,
        verse: 'And the door of the ark shalt thou set in the side thereof.', ref: 'Genesis 6:16' },
    { name: 'Three Stories', target: 15, width: 120, speed: 160, wind: 0.3,
        verse: 'With lower, second, and third stories shalt thou make it.', ref: 'Genesis 6:16' },
    { name: 'All Food That Is Eaten', target: 12, width: 100, speed: 180, wind: 0.35,
        verse: 'And take thou unto thee of all food that is eaten, and thou shalt gather it to thee.', ref: 'Genesis 6:21' },
    { name: 'So Did He', target: 14, width: 100, speed: 175, wind: 0.35,
        verse: 'Thus did Noah; according to all that God commanded him, so did he.', ref: 'Genesis 6:22' },
    { name: 'Yet Seven Days', target: 7, width: 90, speed: 310, wind: 0.2,
        verse: 'For yet seven days, and I will cause it to rain upon the earth forty days and forty nights.', ref: 'Genesis 7:4' },
    { name: 'Two and Two', target: 14, width: 90, speed: 190, wind: 0.4,
        verse: 'There went in two and two unto Noah into the ark, the male and the female, as God had commanded Noah.', ref: 'Genesis 7:9' },
    { name: 'Shut In', target: 16, width: 90, speed: 200, wind: 0.4,
        verse: 'And the LORD shut him in.', ref: 'Genesis 7:16' },
];
