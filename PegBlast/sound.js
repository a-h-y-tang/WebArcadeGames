// Peg Blast: the sounds, made as they are needed. Silent where the browser has
// no sound, or the player has turned it off.

const AudioMaker = window.AudioContext || window.webkitAudioContext;
const SCALE = [0, 2, 4, 7, 9]; // steps of a scale in which any two notes agree
let audio = null;

/** The sound system, or null. Browsers allow it only once the player has pressed something. */
function speaker() {
    if (!AudioMaker || !loadSound()) return null;
    audio ||= new AudioMaker();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    return audio;
}

/** One note: `start` and `length` in seconds from now, swelling for `swell` of them. */
function note(out, { type, pitch, start = 0, length, loudness, swell = 0.005, muffle = 8000 }) {
    const from = out.currentTime + start;
    const voice = out.createOscillator();
    const filter = out.createBiquadFilter();
    const volume = out.createGain();
    voice.type = type;
    voice.frequency.value = pitch;
    filter.frequency.value = muffle;
    volume.gain.setValueAtTime(0.0001, from);
    volume.gain.exponentialRampToValueAtTime(loudness, from + swell);
    volume.gain.exponentialRampToValueAtTime(0.0001, from + length);
    voice.connect(filter).connect(volume).connect(out.destination);
    voice.start(from);
    voice.stop(from + length);
}

/** The horn: a short, low call. */
function playBlast() {
    const out = speaker();
    if (out) note(out, { type: 'sawtooth', pitch: 196, length: 0.4, loudness: 0.12, swell: 0.06, muffle: 900 });
}

/** A peg: the `n`-th of a shot, from 0, rings higher than the one before, and gold longer than silver. */
function playRing(n, type) {
    const out = speaker();
    if (!out) return;
    const step = Math.min(n, 14);
    const pitch = 392 * 2 ** ((SCALE[step % 5] + 12 * Math.floor(step / 5)) / 12);
    const gold = type === 'gold';
    note(out, { type: 'sine', pitch, length: gold ? 0.9 : 0.25, loudness: 0.14 });
    if (gold) note(out, { type: 'sine', pitch: pitch * 2.76, length: 0.5, loudness: 0.05 }); // what makes a bell a bell
}

/** Trumpets, at the end of a call. */
function playFanfare() {
    const out = speaker();
    if (!out) return;
    [[392, 0, 0.16], [392, 0.18, 0.16], [523, 0.36, 0.2], [659, 0.58, 0.7]].forEach(([pitch, start, length]) => {
        note(out, { type: 'sawtooth', pitch, start, length, loudness: 0.1, swell: 0.03, muffle: 1800 });
    });
}
