// Cedars to Joppa: the twelve works, one for each part of the house.

const NAMES = [
    ['The Floor', 'he covered them on the inside with wood, and covered the floor of the house with planks of fir', '1 Kings 6:15'],
    ['The Walls', 'And he built the walls of the house within with boards of cedar', '1 Kings 6:15'],
    ['The Side Chambers', 'And then he built chambers against all the house, five cubits high: and they rested on the house with timber of cedar', '1 Kings 6:10'],
    ['The Roof', 'So he built the house, and finished it; and covered the house with beams and boards of cedar', '1 Kings 6:9'],
    ['The Greater House', 'And the greater house he cieled with fir tree, which he overlaid with fine gold', '2 Chronicles 3:5'],
    ['The Oracle', 'And he built twenty cubits on the sides of the house, both the floor and the walls with boards of cedar', '1 Kings 6:16'],
    ['The Carved Cedar', 'And the cedar of the house within was carved with knops and open flowers: all was cedar; there was no stone seen', '1 Kings 6:18'],
    ['The Altar', 'and he overlaid it with pure gold; and so covered the altar which was of cedar', '1 Kings 6:20'],
    ['The Folding Doors', 'And the two doors were of fir tree: the two leaves of the one door were folding, and the two leaves of the other door were folding', '1 Kings 6:34'],
    ['The Inner Court', 'And he built the inner court with three rows of hewed stone, and a row of cedar beams', '1 Kings 6:36'],
    ['The Porch', 'a row of cedar beams, both for the inner court of the house of the LORD, and for the porch of the house', '1 Kings 7:12'],
    ['The Finished House', 'And in the eleventh year, in the month Bul, which is the eighth month, was the house finished throughout all the parts thereof', '1 Kings 6:38'],
];

const STAGE = 4; // something new, and a life with it, every four works

/**
 * need   timbers to bring ashore
 * day    seconds of daylight
 * speed  of the slowest row, in units a second
 * width  of a float, with `gap` of water after it
 * swell  ms from one swell to the next, or 0
 * tide   ms from one turn of the tide to the next, or 0
 */
const WORKS = NAMES.map(([name, verse, ref], i) => {
    const stage = Math.floor(i / STAGE);
    return {
        name,
        verse,
        ref,
        need: [16, 20, 24][stage],
        day: [50, 60, 75][stage] - 2 * (i % STAGE),
        speed: 24 + 3 * i,
        width: 104 - 2.5 * i,
        gap: 44 + 2 * i,
        swell: stage ? 9000 - 300 * i : 0,
        tide: stage > 1 ? 15000 - 400 * i : 0,
    };
});
