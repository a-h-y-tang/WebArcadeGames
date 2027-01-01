// The twelve stages of the ark, in the order Genesis 6 and 7 tell of it.
// The verses are from the King James Version.
//
// planks:   how many to cut
// branches: how often a new piece of trunk has a branch, from 0 to 1
// drain:    how much of the light a second takes, from 0 to 1
//
// Staying in the light takes drain / CHOP_GAIN chops a second: 1.5 at first
// and 2.9 at the end. Three is about the limit for two thumbs.

const STAGES = [
    {
        name: 'Gopher Wood', ref: 'Genesis 6:14', planks: 10, branches: 0.35, drain: 0.24,
        verse: 'Make thee an ark of gopher wood.',
        note: 'The first timber for the ark.',
    },
    {
        name: 'Rooms in the Ark', ref: 'Genesis 6:14', planks: 12, branches: 0.38, drain: 0.26,
        verse: 'Rooms shalt thou make in the ark.',
        note: 'Planks for the stalls inside.',
    },
    {
        name: 'Pitch Within and Without', ref: 'Genesis 6:14', planks: 14, branches: 0.42, drain: 0.28,
        verse: 'And shalt pitch it within and without with pitch.',
        note: 'Boards to seal, inside and out.',
    },
    {
        name: 'Three Hundred Cubits', ref: 'Genesis 6:15', planks: 16, branches: 0.45, drain: 0.30,
        verse: 'The length of the ark shall be three hundred cubits.',
        note: 'The long timbers of the keel.',
    },
    {
        name: 'Fifty Cubits Broad', ref: 'Genesis 6:15', planks: 18, branches: 0.48, drain: 0.32,
        verse: 'The breadth of it fifty cubits, and the height of it thirty cubits.',
        note: 'Cross beams for the hull.',
    },
    {
        name: 'A Window Above', ref: 'Genesis 6:16', planks: 20, branches: 0.51, drain: 0.34,
        verse: 'A window shalt thou make to the ark, and in a cubit shalt thou finish it above.',
        note: 'Light for the ark, and thicker branches.',
    },
    {
        name: 'The Door in the Side', ref: 'Genesis 6:16', planks: 22, branches: 0.54, drain: 0.36,
        verse: 'And the door of the ark shalt thou set in the side thereof.',
        note: 'Heavy boards for the doorway.',
    },
    {
        name: 'Lower, Second and Third', ref: 'Genesis 6:16', planks: 24, branches: 0.57, drain: 0.38,
        verse: 'With lower, second, and third stories shalt thou make it.',
        note: 'Three decks to floor.',
    },
    {
        name: 'Two of Every Sort', ref: 'Genesis 6:19', planks: 26, branches: 0.60, drain: 0.40,
        verse: 'Two of every sort shalt thou bring into the ark, to keep them alive with thee.',
        note: 'Pens for every creature coming aboard.',
    },
    {
        name: 'Food for the Voyage', ref: 'Genesis 6:21', planks: 28, branches: 0.63, drain: 0.42,
        verse: 'And take thou unto thee of all food that is eaten, and thou shalt gather it to thee.',
        note: 'Bins for all the food.',
    },
    {
        name: 'Thus Did Noah', ref: 'Genesis 6:22', planks: 30, branches: 0.66, drain: 0.44,
        verse: 'Thus did Noah; according to all that God commanded him, so did he.',
        note: 'Nearly done, and clouds are gathering.',
    },
    {
        name: 'The Lord Shut Him In', ref: 'Genesis 7:16', planks: 32, branches: 0.68, drain: 0.46,
        verse: 'And the LORD shut him in.',
        note: 'The last planks before the rain.',
    },
];
