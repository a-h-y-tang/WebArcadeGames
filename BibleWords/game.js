// Bible Words: the rules. Nothing here touches the page; ui.js shows `game`.

const WORD_LEN = 5;
const MAX_ROWS = 6;
const WORDS_PER_SCROLL = 3;
const MAX_LAMPS = 3;
const STEP = 100; // points for each try left, and for each lamp at a scroll's end

// phase: 'menu'  no game in hand
//        'guess' a word is being looked for
//        'told'  the word was found or missed, and its verse is shown
//        'over'  the lamps are out, or the twelfth scroll is finished
let game = blank();

function blank() {
    return {
        phase: 'menu',
        won: false,
        scroll: 0,   // from 0
        index: 0,    // which of the scroll's three words, from 0
        words: [],
        guesses: [], // { word, marks }
        current: '', // the row being typed
        hinted: false,
        missed: false, // has a word of this scroll been missed?
        lamps: MAX_LAMPS,
        score: 0,
        gained: null, // what the last word brought: { word, lamps, relit }
    };
}

const answer = () => game.words[game.index];
const answerEntry = () => SCROLLS[game.scroll].words.find((w) => w.word === answer());
const wordFound = () => game.guesses.some((g) => g.word === answer());

// ---------------------------------------------------------------------
// Words, marks and verses
// ---------------------------------------------------------------------

/** 'correct', 'present' or 'absent' for each letter. Doubled letters count only as often as the answer has them. */
function evaluate(guess, target) {
    const marks = new Array(guess.length).fill('absent');
    const left = {};
    [...target].forEach((letter, i) => {
        if (guess[i] === letter) marks[i] = 'correct';
        else left[letter] = (left[letter] || 0) + 1;
    });
    [...guess].forEach((letter, i) => {
        if (marks[i] !== 'correct' && left[letter] > 0) {
            marks[i] = 'present';
            left[letter]--;
        }
    });
    return marks;
}

/** The best that is known of a letter in this word, or ''. */
function keyState(letter) {
    const seen = game.guesses.flatMap((g) => g.marks.filter((_, i) => g.word[i] === letter));
    return ['correct', 'present', 'absent'].find((mark) => seen.includes(mark)) || '';
}

/** A verse in pieces, { text, hidden }, where hidden pieces are the word itself. */
function verseParts(entry) {
    return entry.verse.split(new RegExp(`\\b(${entry.word})\\b`, 'i'))
        .map((text, i) => ({ text, hidden: i % 2 === 1 }))
        .filter((part) => part.text);
}

/** Three words of a scroll. Those of the last visit are only used once the others run out. */
function drawWords(scroll) {
    const saved = store.getJSON(LAST_KEY);
    const last = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
    const before = Array.isArray(last[scroll]) ? last[scroll] : [];
    const words = SCROLLS[scroll].words
        .map(({ word }) => ({ word, order: Math.random() + (before.includes(word) ? 1 : 0) }))
        .sort((a, b) => a.order - b.order)
        .slice(0, WORDS_PER_SCROLL)
        .map(({ word }) => word);
    store.set(LAST_KEY, JSON.stringify({ ...last, [scroll]: words }));
    return words;
}

// ---------------------------------------------------------------------
// Play
// ---------------------------------------------------------------------

/** Starts at a scroll (from 0). `words` sets the hidden words, for tests. */
function newGame(scroll, words) {
    if (game.phase === 'guess' && game.guesses.length) saveStreak(0); // a word was left half guessed
    game = { ...blank(), phase: 'guess', scroll, words: words || drawWords(scroll) };
    saveGame();
}

function typeLetter(letter) {
    if (game.phase !== 'guess' || game.current.length >= WORD_LEN || !/^[a-z]$/i.test(letter)) return false;
    game.current += letter.toLowerCase();
    saveGame();
    return true;
}

function backspace() {
    if (game.phase !== 'guess') return;
    game.current = game.current.slice(0, -1);
    saveGame();
}

/** Shows the verse, for half the word's points. False if it cannot be asked for now. */
function askHint() {
    if (game.phase !== 'guess' || game.hinted) return false;
    game.hinted = true;
    saveGame();
    return true;
}

/** Tries the typed row. Returns { ok, reason, marks }; reason is 'short', 'unknown' or 'closed'. */
function submitGuess() {
    if (game.phase !== 'guess') return { ok: false, reason: 'closed' };
    if (game.current.length < WORD_LEN) return { ok: false, reason: 'short' };
    if (!WORDS.has(game.current)) return { ok: false, reason: 'unknown' };

    const marks = evaluate(game.current, answer());
    game.guesses.push({ word: game.current, marks });
    game.current = '';
    if (wordFound() || game.guesses.length === MAX_ROWS) finishWord();
    saveGame();
    return { ok: true, marks };
}

/** Types and tries a whole word at once. */
function guessWord(word) {
    game.current = word;
    return submitGuess();
}

function finishWord() {
    const found = wordFound();
    const full = STEP * (MAX_ROWS + 1 - game.guesses.length);
    const gained = { word: found ? full / (game.hinted ? 2 : 1) : 0, lamps: 0, relit: false };
    if (!found) {
        game.lamps--;
        game.missed = true;
    }
    saveStreak(found ? loadStreak() + 1 : 0);

    if (game.index === WORDS_PER_SCROLL - 1 && game.lamps > 0) {
        gained.lamps = STEP * game.lamps;
        gained.relit = !game.missed && game.lamps < MAX_LAMPS;
        if (gained.relit) game.lamps++;
        saveReached(game.scroll + 2);
    }
    game.score += gained.word + gained.lamps;
    game.gained = gained;
    game.phase = 'told';
}

/** Leaves the verse for the next word, the next scroll or the end. */
function nextWord() {
    if (game.phase !== 'told') return;
    const lastWord = game.index === WORDS_PER_SCROLL - 1;
    if (game.lamps === 0 || (lastWord && game.scroll === SCROLLS.length - 1)) {
        // Not saved: until the score is dealt with, a reload comes back to the verse.
        game.won = game.lamps > 0;
        game.phase = 'over';
        return;
    }
    if (lastWord) {
        game.scroll++;
        game.index = 0;
        game.words = drawWords(game.scroll);
        game.missed = false;
    } else {
        game.index++;
    }
    Object.assign(game, { phase: 'guess', guesses: [], current: '', hinted: false, gained: null });
    saveGame();
}

// ---------------------------------------------------------------------
// The game in hand, kept over a reload
// ---------------------------------------------------------------------

function saveGame() {
    store.set(SAVE_KEY, JSON.stringify({ ...game, guesses: game.guesses.map((g) => g.word) }));
}

/** Ends the game in hand and forgets it. */
function closeGame() {
    game = blank();
    store.set(SAVE_KEY, '');
}

/** Takes up the saved game. False if there is none, or it does not make sense. */
function restoreGame() {
    const s = store.getJSON(SAVE_KEY);
    if (!s || !['guess', 'told'].includes(s.phase) || !isCount(s.scroll) || s.scroll >= SCROLLS.length) return false;
    const pool = SCROLLS[s.scroll].words.map((w) => w.word);
    const { words, guesses, gained } = s;
    const sound = Array.isArray(words) && new Set(words).size === WORDS_PER_SCROLL && words.length === WORDS_PER_SCROLL
        && words.every((w) => pool.includes(w))
        && isCount(s.index) && s.index < WORDS_PER_SCROLL
        && Array.isArray(guesses) && guesses.length <= MAX_ROWS && guesses.every((w) => WORDS.has(w))
        && isCount(s.lamps) && s.lamps <= MAX_LAMPS && isCount(s.score);
    if (!sound) return false;
    const finished = guesses.length === MAX_ROWS || guesses.includes(words[s.index]);
    if (finished !== (s.phase === 'told')) return false;
    if (finished ? !(gained && isCount(gained.word) && isCount(gained.lamps)) : s.lamps === 0) return false;

    game = {
        ...blank(),
        phase: s.phase,
        scroll: s.scroll,
        index: s.index,
        words,
        guesses: guesses.map((word) => ({ word, marks: evaluate(word, words[s.index]) })),
        current: typeof s.current === 'string' && /^[a-z]{0,5}$/.test(s.current) ? s.current : '',
        hinted: s.hinted === true,
        missed: s.missed === true,
        lamps: s.lamps,
        score: s.score,
        gained: finished ? { word: gained.word, lamps: gained.lamps, relit: gained.relit === true } : null,
    };
    return true;
}
