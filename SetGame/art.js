// Blue, Purple and Scarlet: the pieces as SVG. The three stitches are a full fill,
// a striped one, and none.

const INKS = ['#1583dc', '#5f1a91', '#dd2c1c'];

// Each is drawn about (0, 0), some 36 wide and 60 high.
const OUTLINES = [
    // pomegranate, with its crown
    'M-5 -18L-10 -31L-4 -26L0 -33L4 -26L10 -31L5 -18C14 -16 18 -7 18 4C18 18 9 27 0 27C-9 27 -18 18 -18 4C-18 -7 -14 -16 -5 -18Z',
    // bell, with its clapper
    'M0 -31C4 -31 5 -28 4 -25C12 -22 12 -12 12 -4C12 8 14 13 18 18L7 18A7 8 0 0 1 -7 18L-18 18C-14 13 -12 8 -12 -4C-12 -12 -12 -22 -4 -25C-5 -28 -4 -31 0 -31Z',
    // almond
    'M0 -34C17 -17 19 13 0 32C-19 13 -17 -17 0 -34Z',
];

const PLACES = [[60], [40, 80], [22, 60, 98]];
const SCALE = 0.86; // so that three stand apart

/** The striped fills, which every piece on the page shares. */
const stripePatterns = () => INKS.map((ink, colour) => `<pattern id="stripes-${colour}" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 4H8" stroke="${ink}"/></pattern>`).join('');

function shapeAt(x, y, { colour, shape, stitch }) {
    const fill = [INKS[colour], `url(#stripes-${colour})`, 'none'][stitch];
    return `<path transform="translate(${x} ${y}) scale(${SCALE})" d="${OUTLINES[shape]}" fill="${fill}" stroke="${INKS[colour]}"/>`;
}

/** The face of a piece. */
function pieceArt(id) {
    const f = featuresOf(id);
    const shapes = PLACES[f.count].map((x) => shapeAt(x, 43, f)).join('');
    return `<svg viewBox="0 0 120 84" aria-hidden="true">${shapes}<text class="letter" x="5" y="17">${COLOURS[f.colour][0].toUpperCase()}</text></svg>`;
}

/** A trio in small, one shape for each piece. */
const patchArt = (ids) => `<svg viewBox="0 0 120 72" aria-hidden="true">${ids.map((id, i) => shapeAt(PLACES[2][i], 37, featuresOf(id))).join('')}</svg>`;
