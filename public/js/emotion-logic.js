'use strict';

// ---------- the mood of a person or of the dragon (pure, no DOM) ----------
// A mood is only a face: it is worked out on the page from what is already known (desk status, where the person is, a chat laugh, a glance up, the
// log the server sends) and nothing is sent to the server. The drawing is chibiFace in chibi.js (drawFace in characters.js for the old look).
// SAD: a desk whose work ended on a failure (failEndOf) looks sad for FAIL_SAD_MS while it is done or idle (`recentFail`, set by scene.js).

const Emotion = Object.freeze({
  NEUTRAL: 'neutral', FOCUSED: 'focused', WAITING: 'waiting', HAPPY: 'happy',
  SLEEPY: 'sleepy', EXCITED: 'excited', SURPRISED: 'surprised', SAD: 'sad',
});

const EMOTION_ORDER = Object.freeze([
  Emotion.NEUTRAL, Emotion.FOCUSED, Emotion.WAITING, Emotion.HAPPY,
  Emotion.SLEEPY, Emotion.EXCITED, Emotion.SURPRISED, Emotion.SAD,
]);

// 0..7 for a sprite key; anything unknown is 0 (neutral).
function emotionIndex(e) {
  const i = EMOTION_ORDER.indexOf(e);
  return i < 0 ? 0 : i;
}

// ctx: { status, atDesk, inLounge, slotAnim, chatLaugh, reacting, reduced, recentFail }. The desk status comes first, so the picture never lies about it.
function emotionOf(a, ctx) {
  try {
    const c = ctx && typeof ctx === 'object' ? ctx : {};
    const st = c.status;
    if (st === 'waiting') return Emotion.WAITING;
    if (st === 'working') return Emotion.FOCUSED;
    if (c.recentFail && (st === 'idle' || st === 'done')) return Emotion.SAD;
    if (c.reacting) return Emotion.SURPRISED;
    if (c.inLounge && c.chatLaugh && !c.reduced) return Emotion.HAPPY;
    if (c.inLounge && (c.slotAnim === 'game' || c.slotAnim === 'watch')) return Emotion.EXCITED;
    if (c.atDesk && st === 'idle') return Emotion.SLEEPY;
  } catch (err) { /* a hostile getter: fall through to neutral */ }
  return Emotion.NEUTRAL;
}

const FAIL_SAD_MS = 2 * 60 * 1000; // how long a desk whose work ended on a failure looks sad
const FAILED_TEXT = /failed$/i;     // the failure activities of the server: "<tool> failed", "turn failed" (lib/office.js)

// When the work of desk `id` ended on a failure: the log time of that ending, else 0. It did when the newest entry of the desk is a failure (a
// failed turn, or a failed tool after which nothing else was logged), or is the end of the work (done or idle) right after a failed tool.
// log: the log of the server, oldest first ({ t, desk, status, text }).
function failEndOf(log, id) {
  try {
    if (!Array.isArray(log)) return 0;
    let last = null, prev = null;
    for (let i = log.length - 1; i >= 0 && !prev; i--) {
      const e = log[i];
      if (!e || e.desk !== id) continue;
      if (last) prev = e; else last = e;
    }
    if (!last || typeof last.t !== 'number' || !isFinite(last.t)) return 0;
    const failed = (e) => !!e && FAILED_TEXT.test(String(e.text ?? ''));
    if (failed(last)) return last.t;
    if ((last.status === 'done' || last.status === 'idle') && failed(prev)) return last.t;
  } catch (err) { /* a hostile entry: no failure */ }
  return 0;
}

// The dragon: lying down beats a happy hop; nothing else shows on its face.
function petEmotion(p) {
  try {
    if (p && p.rest) return Emotion.SLEEPY;
    if (p && p.joyOn) return Emotion.HAPPY;
  } catch (err) { /* neutral */ }
  return Emotion.NEUTRAL;
}
