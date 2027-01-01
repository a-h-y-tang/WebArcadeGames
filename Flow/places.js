// Streams in the Desert: the twelve places. Each board is written as its answer:
// a capital letter is a spring, and the small letters are the stream between the
// two springs of that letter. Only the springs are shown to the player.
//
// Every board has exactly one answer; places.spec.js counts them. Verses are from
// the King James Version.

const PLACES = [
    {
        name: 'Beersheba',
        verse: 'And God opened her eyes, and she saw a well of water.',
        ref: 'Genesis 21:19',
        rows: 'rrrrR RGbbB YgbGP ygBgp YgggP',
    },
    {
        name: 'Rehoboth',
        verse: 'For now the LORD hath made room for us, and we shall be fruitful in the land.',
        ref: 'Genesis 26:22',
        rows: 'RGgBY rRgby gggBy gPpPy gggGY',
    },
    {
        name: 'Haran',
        verse: 'And he looked, and behold a well in the field.',
        ref: 'Genesis 29:2',
        rows: 'RGByyy rgbYRy rGBPry rPppry rCcCry rrrrrY',
    },
    {
        name: 'Midian',
        verse: 'Moses stood up and helped them, and watered their flock.',
        ref: 'Exodus 2:17',
        rows: 'RrGggg BrrrYg bbBryg gggRYg gPgggg GppppP',
    },
    {
        name: 'Marah',
        verse: 'The waters were made sweet.',
        ref: 'Exodus 15:25',
        rows: 'RggggG rgBbbB rggyyy rrgYPy PRGppy ppppYy',
    },
    {
        name: 'Elim',
        verse: 'And they came to Elim, where were twelve wells of water, and threescore and ten palm trees.',
        ref: 'Exodus 15:27',
        rows: 'gggRrrr GBgggGr bbYrrrr BPyrCcc Ppyrrrc oOyyYrc ORrrrrC',
    },
    {
        name: 'Horeb',
        verse: 'He opened the rock, and the waters gushed out; they ran in the dry places like a river.',
        ref: 'Psalm 105:41',
        rows: 'rRggggg rGgBYyg rrrbByg PYryyyg pyRycCg pyyyCPg ppppppG',
    },
    {
        name: 'Beer',
        verse: 'Spring up, O well; sing ye unto it.',
        ref: 'Numbers 21:17',
        rows: 'bbbrrrR bGbrppp BgbrpYP ggbRpyy gbbppCY gBGpCcP gggpppp',
    },
    {
        name: 'Jericho',
        verse: 'So the waters were healed unto this day.',
        ref: '2 Kings 2:22',
        rows: 'RrrrGggG bbbrrrrr BYbpppPr yybpCccr YBbpppcr oooOKpcr oKkkkpcR ooOPppcC',
    },
    {
        name: 'The Valley of Baca',
        verse: 'Who passing through the valley of Baca make it a well; the rain also filleth the pools.',
        ref: 'Psalm 84:6',
        rows: 'ppppRGgg pbBpryYg pbppRYgg PbpcCggO bbpCPgoo bOpppGoB boooooob bbbbbbbb',
    },
    {
        name: 'The South',
        verse: 'Turn again our captivity, O LORD, as the streams in the south.',
        ref: 'Psalm 126:4',
        rows: 'RGcccccBb rgcrRYcPb rGCryycpb rrrrYccpb ccccccPpb cttttBbbb ctOottKTt ctToOtkKt ccccCtttt',
    },
    {
        name: 'The Desert',
        verse: 'For in the wilderness shall waters break out, and streams in the desert.',
        ref: 'Isaiah 35:6',
        rows: 'yyyyyyRGg ybbbByrRg YbgggYggg bbgPgggcC bOgpppccK bogggpckk boOBgpcKC bbbbgpccc GggggpppP',
    },
];

/** Reads a board: its size, and each colour's stream from spring to spring as [row, column] squares. */
function readPlace({ rows }) {
    const grid = rows.split(' ');
    const streams = {};
    grid.forEach((line, r) => [...line].forEach((letter, c) => {
        const color = letter.toUpperCase();
        if (letter !== color || streams[color]) return;
        const stream = [[r, c]];
        const seen = (y, x) => stream.some(([a, b]) => a === y && b === x);
        for (let [y, x] = [r, c]; ;) {
            const next = [[y, x + 1], [y + 1, x], [y, x - 1], [y - 1, x]]
                .find(([a, b]) => grid[a]?.[b]?.toUpperCase() === color && !seen(a, b));
            if (!next) break;
            stream.push(next);
            [y, x] = next;
        }
        streams[color] = stream;
    }));
    return { size: grid.length, streams };
}
