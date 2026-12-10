'use strict';

// ---------- the mood of a person or of the dragon (pure, no DOM) ----------
// A mood is only a face: it is worked out on the page from what is already known (desk status, where the person is, a chat laugh, a glance up) and
// nothing is sent to the server. The drawing is drawFace in characters.js; the sprite keys carry emotionIndex. SAD is in the enum but nothing sets it
// yet (there is no failure source on the page): `recentFail` in the context is the hook for it.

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

// The dragon: lying down beats a happy hop; nothing else shows on its face.
function petEmotion(p) {
  try {
    if (p && p.rest) return Emotion.SLEEPY;
    if (p && p.joyOn) return Emotion.HAPPY;
  } catch (err) { /* neutral */ }
  return Emotion.NEUTRAL;
}
