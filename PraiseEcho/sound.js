// Praise Echo: the sound of the instruments, made with Web Audio. Without it, or
// with the sound off, the game is played by the lights alone.

// parts:  [wave, times the pitch, loudness] for each tone of the voice
// decay:  seconds until it has died away.   attack: seconds to its loudest
// noise:  [filter frequency, loudness, seconds] of a burst of noise
const VOICES = {
    brass: { parts: [['sawtooth', 1, 0.3], ['square', 1, 0.08]], attack: 0.03, decay: 0.45, lowpass: 1800 },
    string: { parts: [['triangle', 1, 0.6], ['sine', 2, 0.15]], attack: 0.004, decay: 0.7 },
    drum: { parts: [['sine', 1, 0.7]], attack: 0.003, decay: 0.22, noise: [5000, 0.3, 0.16] },
    bell: { parts: [['sine', 1, 0.45], ['sine', 2.76, 0.16], ['sine', 5.4, 0.06]], attack: 0.003, decay: 1 },
    pipe: { parts: [['sine', 1, 0.5], ['sine', 2, 0.07]], attack: 0.05, decay: 0.5 },
    cymbal: { parts: [['sine', 1, 0.2]], attack: 0.003, decay: 0.5, noise: [7500, 0.35, 0.5] },
    wrong: { parts: [['triangle', 1, 0.6]], attack: 0.01, decay: 0.45 },
};
const LOUDNESS = 0.5;
const LATE = 100; // ms after which a note is better left out

let audio = null; // made at the first press, since a browser allows no sound before one
let muted = store.get(MUTED_KEY) === 'true';

function setMuted(off) {
    muted = off;
    store.set(MUTED_KEY, String(off));
}

function wakeAudio() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context || muted) return null;
    try {
        if (!audio) {
            const context = new Context();
            const out = context.createGain();
            out.gain.value = LOUDNESS;
            out.connect(context.destination);
            const hiss = context.createBuffer(1, context.sampleRate, context.sampleRate);
            const data = hiss.getChannelData(0);
            for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
            audio = { context, out, hiss };
        }
        if (audio.context.state !== 'running') audio.context.resume().catch(() => {});
        return audio;
    } catch (_) {
        return null; // no sound card, or too many pages with sound open
    }
}

/** A gain that rises to `loudness` and dies away, joined to the way out. */
function envelope({ context, out }, loudness, attack, decay) {
    const gain = context.createGain();
    const now = context.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(loudness, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + attack + decay);
    gain.connect(out);
    return gain;
}

/**
 * Sounds a voice now, or not at all. While a browser holds the sound back its
 * clock stands still, and notes given to it would all sound at once afterwards.
 */
function ring(voice, pitch) {
    const awake = wakeAudio();
    if (!awake) return;
    if (awake.context.state === 'running') return playVoice(awake, voice, pitch);
    const asked = performance.now();
    awake.context.resume().then(() => {
        if (performance.now() - asked < LATE) playVoice(awake, voice, pitch);
    }, () => {});
}

function playVoice(awake, voice, pitch) {
    const { context, hiss } = awake;
    const { parts, attack, decay, lowpass, noise } = VOICES[voice];
    const send = (source, seconds, ...chain) => {
        chain.reduce((from, to) => (from.connect(to), to), source);
        source.start();
        source.stop(context.currentTime + seconds + 0.05);
    };
    const filter = (type, frequency) => {
        const node = context.createBiquadFilter();
        node.type = type;
        node.frequency.value = frequency;
        return node;
    };
    for (const [wave, times, loudness] of parts) {
        const tone = context.createOscillator();
        tone.type = wave;
        tone.frequency.value = pitch * times;
        const gain = envelope(awake, loudness, attack, decay);
        send(tone, attack + decay, ...(lowpass ? [filter('lowpass', lowpass)] : []), gain);
    }
    if (noise) {
        const burst = context.createBufferSource();
        burst.buffer = hiss;
        send(burst, noise[2], filter('highpass', noise[0]), envelope(awake, noise[1], attack, noise[2]));
    }
}

/** Sounds an instrument, by its place in INSTRUMENTS. */
const sound = (i) => ring(INSTRUMENTS[i].voice, INSTRUMENTS[i].pitch);
const soundWrong = () => ring('wrong', 98);
