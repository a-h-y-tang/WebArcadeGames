// Praise Echo: the rules. Nothing here touches the page, or knows about time.

const MAX_CHANCES = 3;
const NOTE_POINTS = 10;  // for each note of a melody echoed whole; half if it was heard again
const SONG_POINTS = 100; // times the number of the song, when it is finished

// phase:  'menu' | 'play' | 'told' (the song is done and its verse shown) | 'over'
// turn:   'listen' while the melody plays, 'echo' when it is the player's turn
// at:     the notes echoed so far.   heard: has this melody been played over on request?
const game = { phase: 'menu', turn: 'listen', song: 0, melody: [], at: 0, heard: false, chances: MAX_CHANCES, score: 0, longest: 0 };

const rules = () => SONGS[game.song];
const songPoints = () => SONG_POINTS * (game.song + 1);
const inHand = () => game.phase === 'play' || game.phase === 'told';

/** A note at random, but never the same one three times running. */
function nextNote() {
    const [a, b] = game.melody.slice(-2);
    let note;
    do note = Math.floor(Math.random() * rules().pads); while (note === a && note === b);
    return note;
}

function beginSong(song, melody = []) {
    Object.assign(game, { phase: 'play', turn: 'listen', song, melody: [...melody], at: 0, heard: false });
    while (game.melody.length < rules().from) game.melody.push(nextNote());
    saveGame();
}

/** A new game from a song, counted from 0. `melody` sets its first notes, for tests. */
function newGame(song = 0, melody) {
    Object.assign(game, { chances: MAX_CHANCES, score: 0, longest: 0 });
    beginSong(song, melody);
}

/** The melody has been played: now the player echoes it. */
function startEcho() {
    game.turn = 'echo';
    saveGame();
}

/** Plays the melody over from the start, which halves its points. */
function hearAgain() {
    if (game.phase !== 'play' || game.turn !== 'echo') return false;
    Object.assign(game, { turn: 'listen', at: 0, heard: true });
    saveGame();
    return true;
}

/**
 * The player strikes a pad. Returns null if that means nothing now, or
 * { kind: 'right' | 'melody' | 'song' | 'wrong', wanted, points }.
 */
function playNote(note) {
    if (game.phase !== 'play' || game.turn !== 'echo') return null;
    if (!Number.isInteger(note) || note < 0 || note >= rules().pads) return null;
    const wanted = game.melody[game.at];

    if (note !== wanted) {
        game.chances -= 1;
        Object.assign(game, { at: 0, turn: 'listen' });
        if (game.chances === 0) game.phase = 'over';
        saveGame();
        return { kind: 'wrong', wanted, points: 0 };
    }

    game.at += 1;
    const length = game.melody.length;
    if (game.at < length) return { kind: 'right', wanted, points: 0 };

    const points = (NOTE_POINTS * length) / (game.heard ? 2 : 1);
    game.score += points;
    game.longest = Math.max(game.longest, length);
    Object.assign(game, { at: 0, turn: 'listen', heard: false });
    const done = length >= rules().goal;
    if (done) {
        game.phase = 'told';
        game.score += songPoints();
    } else {
        game.melody.push(nextNote());
    }
    saveGame();
    return { kind: done ? 'song' : 'melody', wanted, points };
}

function nextSong() {
    if (game.phase === 'told') beginSong(game.song + 1);
}

/** Forgets the game: back to the menu, with nothing to continue. */
function closeGame() {
    game.phase = 'menu';
    saveGame();
}

// ---------------------------------------------------------------------
// Saving
// ---------------------------------------------------------------------

function saveGame() {
    const { at, ...kept } = game; // the melody plays again on coming back, so `at` does not matter
    store.set(SAVE_KEY, JSON.stringify(kept));
}

function isGoodSave(s) {
    if (!s || !['play', 'told', 'over'].includes(s.phase) || !['listen', 'echo'].includes(s.turn)) return false;
    const song = isCount(s.song) && SONGS[s.song];
    if (!song || !Array.isArray(s.melody) || typeof s.heard !== 'boolean') return false;
    const { length } = s.melody;
    return s.melody.every((n) => isCount(n) && n < song.pads)
        && length >= song.from && length <= song.goal
        && (s.phase !== 'told' || length === song.goal)
        && isCount(s.chances) && s.chances <= MAX_CHANCES
        && (s.chances === 0) === (s.phase === 'over')
        && isCount(s.score) && isCount(s.longest);
}

/** Takes up the saved game, if there is one that makes sense. */
function restoreGame() {
    const s = store.getJSON(SAVE_KEY);
    if (!isGoodSave(s)) return;
    const { phase, turn, song, melody, heard, chances, score, longest } = s;
    Object.assign(game, { phase, turn, song, melody, heard, chances, score, longest, at: 0 });
}
