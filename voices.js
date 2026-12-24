// Lets the cars speak: with the phone's own voice, or with recordings that
// somebody made in Settings. Recordings stay on this phone, in IndexedDB.
//
// A recording is played faster and higher for a small car, slower and lower for
// a truck, so 14 sentences are enough for all of them.

import { SENTENCES, textOf } from "./lines.js";

const LONGEST = 5000; // milliseconds of one recording
const QUIET = 0.02; // loudness of silence, out of 1

// --------------------------------------------------- recordings on the phone

let database = null;
function openDatabase() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("car-puzzle", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("voices");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  database.catch(() => { database = null; });
  return database;
}

async function inStore(mode, work) {
  const store = (await openDatabase()).transaction("voices", mode).objectStore("voices");
  return new Promise((resolve, reject) => {
    const request = work(store);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Cuts off the silence before and after somebody speaks: [start, length]. */
export function spokenPart(samples, rate) {
  const step = Math.round(rate / 100);
  const loud = [];
  for (let i = 0; i + step <= samples.length; i += step) {
    let sum = 0;
    for (let k = i; k < i + step; k++) sum += samples[k] * samples[k];
    loud.push(Math.sqrt(sum / step));
  }
  const limit = Math.max(QUIET / 2, Math.min(QUIET, Math.max(0, ...loud) * 0.12));
  const first = loud.findIndex((v) => v > limit);
  if (first < 0) return [0, samples.length / rate];
  const last = loud.findLastIndex((v) => v > limit);
  const from = Math.max(0, first - 5);
  return [from / 100, (Math.min(loud.length, last + 13) - from) / 100];
}

// ------------------------------------------------------------------ speaking

export function createVoices(settings) {
  let audio = null; // AudioContext, made in the first tap
  let playing = []; // sounds that were started
  let utterance = null; // kept, or some browsers forget it halfway
  let said = 0; // changes with every sentence, so late ones are dropped
  let unlocked = false;
  const buffers = new Map(); // key -> { buffer, from, length }
  let recorded = new Set();

  const speech = window.speechSynthesis ?? null;
  speech?.getVoices(); // some browsers only start loading them now

  const ready = (async () => {
    try {
      recorded = new Set(await inStore("readonly", (store) => store.getAllKeys()));
    } catch {
      // No storage here, so there are no recordings either.
    }
  })();

  /** An English voice, best one that works without internet. */
  function phoneVoice() {
    const english = (speech?.getVoices() ?? []).filter((voice) => /^en\b/i.test(voice.lang));
    const local = english.filter((voice) => voice.localService);
    const list = local.length ? local : navigator.onLine ? english : [];
    return list.find((voice) => voice.default) ??
      list.find((voice) => voice.lang.replace("_", "-") === navigator.language) ?? list[0] ?? null;
  }

  // Phones only allow sound that starts in a tap. After the first one the cars
  // may also speak by themselves.
  function unlock() {
    if (unlocked) return;
    unlocked = true;
    try {
      const Context = window.AudioContext ?? window.webkitAudioContext;
      if (Context) {
        audio ??= new Context();
        audio.resume().catch(() => {});
      }
      if (speech && !speech.speaking) {
        const silent = new SpeechSynthesisUtterance(" ");
        silent.volume = 0;
        speech.speak(silent);
      }
    } catch {
      // Then the bubbles must do.
    }
  }
  for (const type of ["pointerup", "keydown"]) {
    document.addEventListener(type, unlock, { once: true, capture: true });
  }

  /** Returns whether the phone voice was interrupted. */
  function stop() {
    said++;
    const interrupted = Boolean(speech && (speech.speaking || speech.pending));
    if (interrupted) speech.cancel();
    for (const sound of playing) {
      try {
        sound.stop();
      } catch {
        // It had ended already.
      }
    }
    playing = [];
    return interrupted;
  }

  async function bufferOf(key) {
    if (buffers.has(key)) return buffers.get(key);
    const saved = await inStore("readonly", (store) => store.get(key));
    if (!saved) return null;
    const buffer = await audio.decodeAudioData(saved.data.slice(0));
    const [from, length] = spokenPart(buffer.getChannelData(0), buffer.sampleRate);
    const entry = { buffer, from, length };
    buffers.set(key, entry);
    return entry;
  }

  async function playRecordings(keys, speed) {
    const mine = said;
    if (audio.state !== "running") await audio.resume();
    const entries = await Promise.all(keys.map(bufferOf));
    if (mine !== said || entries.includes(null)) return;
    let at = audio.currentTime + 0.02;
    for (const { buffer, from, length } of entries) {
      const sound = audio.createBufferSource();
      sound.buffer = buffer;
      sound.playbackRate.value = speed;
      sound.connect(audio.destination);
      sound.start(at, from, length);
      playing.push(sound);
      at += length / speed + 0.12;
    }
  }

  function speak(text, { pitch, rate }) {
    const voice = phoneVoice();
    if (!speech || (!voice && speech.getVoices().length > 0)) return; // no English voice
    utterance = new SpeechSynthesisUtterance(text.replace("…", "."));
    if (voice) utterance.voice = voice;
    Object.assign(utterance, { lang: voice?.lang ?? "en-GB", pitch, rate });
    speech.speak(utterance);
  }

  return {
    /**
     * Says some sentences, see lines.js, as this character. Whoever was
     * speaking stops. Does nothing when the sound is off.
     */
    say(parts, character, { always = false } = {}) {
      const interrupted = stop();
      const { talk } = settings.get();
      if (!always && (!talk.on || !talk.sound)) return;
      const mine = said;
      const phone = () => mine === said && speak(textOf(parts), character);
      const keys = parts.map((part) => part.key);
      if (talk.voice === "mine" && audio && keys.every((key) => recorded.has(key))) {
        playRecordings(keys, character.speed).catch(phone);
      } else if (interrupted) {
        setTimeout(phone, 60); // right after cancel(), Safari can lose it
      } else {
        phone();
      }
    },
    stop,
    ready,
    recorded: () => recorded,
    canSpeak: () => speech !== null,

    /** Plays one recording as it was spoken. */
    playBack(key) {
      stop();
      return playRecordings([key], 1);
    },

    /**
     * Records one sentence. Resolves when recording has started, with
     * { finish(), done }: `done` resolves with whether something was kept.
     */
    async record(key) {
      stop();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true },
      });
      const recorder = new MediaRecorder(stream);
      const pieces = [];
      recorder.ondataavailable = ({ data }) => data.size && pieces.push(data);
      const ended = new Promise((resolve) => { recorder.onstop = resolve; });
      recorder.start();
      const finish = () => recorder.state !== "inactive" && recorder.stop();
      const timer = setTimeout(finish, LONGEST);
      const done = ended.then(async () => {
        clearTimeout(timer);
        for (const track of stream.getTracks()) track.stop(); // microphone off
        const data = await new Blob(pieces).arrayBuffer();
        // Check that it can be played before it replaces an older one.
        const buffer = await audio.decodeAudioData(data.slice(0));
        const samples = buffer.getChannelData(0);
        if (!samples.some((v) => Math.abs(v) > QUIET)) return false;
        await inStore("readwrite", (store) => store.put({ data }, key));
        buffers.delete(key);
        recorded.add(key);
        return true;
      });
      return { finish, done };
    },

    async removeAll() {
      await inStore("readwrite", (store) => store.clear());
      buffers.clear();
      recorded = new Set();
    },
  };
}

export const TO_RECORD = Object.entries(SENTENCES).map(([key, text]) => ({ key, text }));
