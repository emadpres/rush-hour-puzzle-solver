// Lets the cars speak: with the phone's own voice, or with recordings that
// somebody made in Settings. Recordings stay on this phone, in IndexedDB.
//
// A recording is played faster and higher for a small car, slower and lower for
// a truck, so 14 sentences are enough for all of them.

import { SENTENCES, textOf } from "./lines.js";
import { language } from "./i18n.js";

const LONGEST = 5000; // milliseconds of one recording
const QUIET = 0.02; // loudness of silence, out of 1
const NOTHING = 0.004; // a recording that is never louder than this is empty
const LOUD = 0.8; // how loud the loudest part of a recording is made
const PATIENCE = 700; // milliseconds that the phone gets to start its sound

const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * What the sound is for. Without it, iPhones play recordings only while the
 * switch on the side isn't on silent, although the phone voice always speaks.
 */
function purpose(type) {
  try {
    if (navigator.audioSession && navigator.audioSession.type !== type) navigator.audioSession.type = type;
  } catch {
    // Not on this phone.
  }
}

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
  const most = Math.max(0, ...loud);
  // Louder than the noise in the quietest moments, but never cut a soft voice.
  const noise = [...loud].sort((a, b) => a - b)[Math.floor(loud.length / 10)] ?? 0;
  const limit = Math.max(QUIET / 2, Math.min(QUIET, most * 0.12), Math.min(noise * 2.5, most * 0.2));
  const first = loud.findIndex((v) => v > limit);
  if (first < 0) return [0, samples.length / rate];
  const last = loud.findLastIndex((v) => v > limit);
  const from = Math.max(0, first - 5);
  return [from / 100, (Math.min(loud.length, last + 13) - from) / 100];
}

/**
 * Makes a recording ready to keep: only the spoken part, and loud enough, as
 * whole numbers. Returns null when nobody said anything.
 */
export function tidy({ samples, rate }) {
  let most = 0;
  for (const v of samples) most = Math.max(most, Math.abs(v));
  if (most < NOTHING) return null;
  const louder = samples.map((v) => (v / most) * LOUD);
  const [from, length] = spokenPart(louder, rate);
  const spoken = louder.subarray(Math.floor(from * rate), Math.ceil((from + length) * rate));
  return { samples: Int16Array.from(spoken, (v) => Math.round(v * 32767)), rate };
}

/**
 * Listens to the microphone in two ways at once, because neither works on every
 * phone: it collects the sound itself, and it lets the browser record a file.
 * Returns { finish(), ended, result() }, where result() is { samples, rate } or
 * null, and switches the microphone off.
 */
async function listen(stream, hears) {
  let finished;
  const ended = new Promise((resolve) => { finished = resolve; });

  // The sound itself. Made only now, so that it has the microphone's own rate.
  // A ScriptProcessor is old, but it needs no file of its own and all phones
  // have it.
  const pieces = [];
  let context = null;
  try {
    context = new Context();
    const tap = context.createScriptProcessor(2048, 1, 1);
    tap.onaudioprocess = ({ inputBuffer }) => {
      const piece = inputBuffer.getChannelData(0).slice();
      pieces.push(piece);
      let most = 0;
      for (const v of piece) most = Math.max(most, Math.abs(v));
      hears(Math.min(1, most * 3));
    };
    context.createMediaStreamSource(stream).connect(tap);
    tap.connect(context.destination); // it stays silent, but needs an end
    if (context.state !== "running") await Promise.race([context.resume(), pause(PATIENCE)]);
  } catch {
    // Then the file must do.
  }

  // The file.
  const file = [];
  let recorder = null;
  let written = Promise.resolve();
  try {
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = ({ data }) => data.size && file.push(data);
    written = new Promise((resolve) => { recorder.onstop = recorder.onerror = resolve; });
    recorder.start();
  } catch {
    recorder = null;
  }
  if (!context && !recorder) {
    for (const track of stream.getTracks()) track.stop();
    throw new Error("There is no way to record here.");
  }

  return {
    finish: () => finished(),
    ended,
    async result() {
      const rate = context?.sampleRate ?? 0;
      if (recorder && recorder.state !== "inactive") {
        recorder.stop();
        await Promise.race([written, pause(2000)]);
      }
      for (const track of stream.getTracks()) track.stop(); // microphone off
      hears(0);
      const samples = new Float32Array(pieces.reduce((sum, piece) => sum + piece.length, 0));
      let at = 0;
      for (const piece of pieces) {
        samples.set(piece, at);
        at += piece.length;
      }
      try {
        if (samples.length > rate * 0.15 && samples.some((v) => Math.abs(v) > NOTHING)) return { samples, rate };
        if (!file.length) return null;
        const data = await new Blob(file).arrayBuffer();
        const buffer = await (context ?? new Context()).decodeAudioData(data);
        return { samples: buffer.getChannelData(0).slice(), rate: buffer.sampleRate };
      } catch (error) {
        if (samples.length > 0) return null; // it did listen, but it was silent
        throw error;
      } finally {
        context?.close().catch(() => {});
      }
    },
  };
}

// ------------------------------------------------------------------ speaking

export function createVoices(settings) {
  let audio = null; // AudioContext, made in the first tap
  let playing = []; // sounds that were started
  let utterance = null; // kept, or some browsers forget it halfway
  let said = 0; // changes with every sentence, so late ones are dropped
  let unlocked = false;
  const buffers = new Map(); // key -> { buffer, from, length }
  let recorded = new Set(); // keys in the chosen language

  // Every language has its own recordings. English ones came first.
  const PREFIX = language === "en" ? "" : `${language}:`;
  const isOwn = (name) => (PREFIX ? name.startsWith(PREFIX) : !name.includes(":"));

  const speech = window.speechSynthesis ?? null;
  speech?.getVoices(); // some browsers only start loading them now

  const ready = (async () => {
    try {
      const names = await inStore("readonly", (store) => store.getAllKeys());
      recorded = new Set(names.filter(isOwn).map((name) => name.slice(PREFIX.length)));
    } catch {
      // No storage here, so there are no recordings either.
    }
  })();

  /** A voice in the app's language, best one that works without internet. */
  function phoneVoice() {
    const fitting = (speech?.getVoices() ?? []).filter((voice) => voice.lang.toLowerCase().split(/[-_]/)[0] === language);
    const local = fitting.filter((voice) => voice.localService);
    const list = local.length ? local : navigator.onLine ? fitting : [];
    return list.find((voice) => voice.default) ??
      list.find((voice) => voice.lang.replace("_", "-") === navigator.language) ?? list[0] ?? null;
  }

  // Phones only allow sound that starts in a tap. After the first one the cars
  // may also speak by themselves. But a phone call, another app or the
  // microphone can stop the sound, so every tap makes sure that it's on.
  let stale = true; // there is no AudioContext yet, or it doesn't work any more
  function renew() {
    audio?.close?.().catch(() => {});
    audio = new Context();
    stale = false;
  }
  function unlock() {
    try {
      if (Context) {
        if (stale) renew();
        if (audio.state !== "running") audio.resume().catch(() => {});
      }
      if (!unlocked && speech && !speech.speaking) {
        const silent = new SpeechSynthesisUtterance(" ");
        silent.volume = 0;
        speech.speak(silent);
      }
      unlocked = true;
    } catch {
      // Then the bubbles must do.
    }
  }
  for (const type of ["pointerup", "keydown"]) {
    document.addEventListener(type, unlock, { capture: true });
  }

  /** Makes sure that sounds can be heard, or fails. */
  async function wake() {
    purpose("playback");
    if (stale) renew();
    if (audio.state === "running") return;
    // Some iPhones never answer this, so don't wait for ever.
    await Promise.race([audio.resume(), pause(PATIENCE)]);
    if (audio.state !== "running") {
      stale = true;
      throw new Error("The sound doesn't start.");
    }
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
    const saved = await inStore("readonly", (store) => store.get(PREFIX + key));
    if (!saved) return null;
    let entry;
    if (saved.samples) {
      const buffer = audio.createBuffer(1, saved.samples.length, saved.rate);
      buffer.getChannelData(0).set(Float32Array.from(saved.samples, (v) => v / 32767));
      entry = { buffer, from: 0, length: buffer.duration };
    } else {
      // Made with version 0.10.0 or older.
      const buffer = await audio.decodeAudioData(saved.data.slice(0));
      const [from, length] = spokenPart(buffer.getChannelData(0), buffer.sampleRate);
      entry = { buffer, from, length };
    }
    buffers.set(key, entry);
    return entry;
  }

  async function playRecordings(keys, speed) {
    const mine = said;
    await wake();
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
    if (!speech || (!voice && speech.getVoices().length > 0)) return; // no such voice
    utterance = new SpeechSynthesisUtterance(text.replace("…", "."));
    if (voice) utterance.voice = voice;
    Object.assign(utterance, { lang: voice?.lang ?? (language === "fa" ? "fa-IR" : "en-GB"), pitch, rate });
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
      if (talk.voice === "mine" && Context && keys.every((key) => recorded.has(key))) {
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
    /** False when the phone surely has no voice for the app's language. */
    canSpeak: () => speech !== null && (phoneVoice() !== null || speech.getVoices().length === 0),

    /** Plays one recording as it was spoken. */
    playBack(key) {
      stop();
      return playRecordings([key], 1);
    },

    /**
     * Records one sentence. Resolves when recording has started, with
     * { finish(), done }: `done` resolves with whether something was kept.
     * hears(level) is called all the time, with 0 for silence and 1 for loud.
     */
    async record(key, hears = () => {}) {
      stop();
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("There is no microphone here.");
      purpose("play-and-record");
      let tape = null;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true },
        });
        tape = await listen(stream, hears);
      } catch (error) {
        purpose("playback");
        throw error;
      }
      const timer = setTimeout(tape.finish, LONGEST);
      const done = tape.ended.then(async () => {
        clearTimeout(timer);
        const heard = await tape.result();
        purpose("playback");
        stale = true; // iPhones often go on without a sound after the microphone
        const sound = heard && tidy(heard);
        if (!sound) return false;
        await inStore("readwrite", (store) => store.put(sound, PREFIX + key));
        buffers.delete(key);
        recorded.add(key);
        return true;
      });
      return { finish: tape.finish, done };
    },

    async removeAll() {
      for (const key of recorded) await inStore("readwrite", (store) => store.delete(PREFIX + key));
      buffers.clear();
      recorded = new Set();
    },
  };
}

export const TO_RECORD = Object.entries(SENTENCES).map(([key, text]) => ({ key, text }));
