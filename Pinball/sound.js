// Pinball: the bells. Every note is made here; there are no sound files.

const SCALE = [0, 2, 4, 7, 9];  // five notes that sound well in any order
let audio = null;
let muted = loadMute();

const pitch = (n) => 392 * 2 ** ((SCALE[n % 5] + 12 * Math.floor(n / 5)) / 12);

/** Browsers only let sound start from a press, so this is called from one. */
function wakeSound() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (muted || !Context) return;
    try {
        audio = audio || new Context();
        if (audio.state !== 'running') audio.resume().catch(() => {});
    } catch (_) { /* play on in silence */ }
}

function ring(frequency, { volume = 0.12, seconds = 0.6, after = 0, type = 'sine' } = {}) {
    if (muted || !audio || audio.state !== 'running') return;
    const at = audio.currentTime + after;
    // A bell is its note with a fainter one above it that dies away sooner.
    for (const [times, share, length] of [[1, 1, 1], [2.76, 0.3, 0.5]]) {
        const note = audio.createOscillator();
        const level = audio.createGain();
        note.type = type;
        note.frequency.value = frequency * times;
        level.gain.setValueAtTime(volume * share, at);
        level.gain.exponentialRampToValueAtTime(0.0001, at + seconds * length);
        note.connect(level).connect(audio.destination);
        note.start(at);
        note.stop(at + seconds * length);
    }
}

const sounds = {
    bumper: (i) => ring(pitch(i), { volume: 0.09, seconds: 0.35 }),
    sling: () => ring(196, { volume: 0.06, seconds: 0.12, type: 'triangle' }),
    flipper: () => ring(110, { volume: 0.05, seconds: 0.06, type: 'triangle' }),
    launch: () => ring(147, { volume: 0.08, seconds: 0.25, type: 'triangle' }),
    lamp: (count) => ring(pitch(5 + count), { seconds: 0.9 }),
    cleared: () => [0, 2, 3, 5, 7].forEach((n, i) => ring(pitch(5 + n), { seconds: 1.2, after: i * 0.11 })),
    lost: () => [3, 1, 0].forEach((n, i) => ring(pitch(n) / 2, { volume: 0.08, seconds: 0.5, after: i * 0.14 })),
};
