'use strict';

// ---------- AlifGunadi and the other characters: the social actions, what they answer, when somebody glances up (pure, no DOM) ----------
// Everything here is for fun and local to the page: nothing changes a desk, a status or the server. The runtime (walking up to the
// character, the bubbles, the buttons in the agent card) is in interact.js; this file only decides what is said and when.

const INTERACT_COOLDOWN_MS = 1500;   // between two actions on the same character
const INTERACT_NEAR = 110;           // he is "there" when he stands this close to it (world units)
const REACT_RADIUS = 80;             // somebody glances up when he comes this close...
const REACT_COOLDOWN_MS = 45000;     // ...but at most once in this time
const EMOTE_MS = 3600;               // how long an answer stays above a character
const GLANCE_MS = 1800;              // how long a glance (a wave and the eyes turned to him) lasts
const BOW_RADIUS = 100;              // somebody who stands this close to him bows to him (once per approach)...
const BOW_REARM = 150;               // ...and bows again only after it has been this far away
const WAKE_RADIUS = 130;             // somebody asleep at the desk wakes up when he passes this close...
const WAKE_MS = 120000;              // ...and stays awake (no sleepy face, no z) for two minutes after the last time he was that close
const BOW_MS = 2200;                 // how long one bow lasts: stand up from the desk, bow (down in two steps, held, up), stand a moment, sit down again

const INTERACT_EMOTES = [
  { id: 'wave', label: 'Wave', icon: '👋' },
  { id: 'highfive', label: 'High-five', icon: '✋' },
  { id: 'coffee', label: 'Give coffee', icon: '☕' },
  { id: 'cheer', label: 'Cheer on', icon: '💪' },
  { id: 'hug', label: 'Hug', icon: '🤗' },
  { id: 'holdhands', label: 'Hold hands', icon: '🤝' },
  { id: 'coffeetogether', label: 'Coffee together', icon: '☕' },
  { id: 'flower', label: 'Give a flower', icon: '🌸' },
];
const INTERACT_TOPICS = [
  { id: 'ask-work', label: 'What are you up to?', icon: '💬' },
  { id: 'ask-tired', label: 'Tired?', icon: '😅' },
  { id: 'ask-lunch', label: "Let's eat", icon: '🍜' },
];

// What each role is busy with when it is asked (a role that is not listed, a guest, uses "default").
const INTERACT_WORK = {
  'product-manager': 'Tidying up requirements',
  'lead-business-analyst': 'Dissecting business rules',
  'lead-solution-engineer': 'Thinking up a solution design',
  'lead-ux': 'Smoothing out user flows',
  'lead-system-analyst': 'Writing the system spec',
  'lead-software-engineer': 'Coding a feature',
  'lead-ui': 'Building UI components',
  'lead-qa': 'Hunting bugs in edge cases',
  'lead-security': 'Checking for security holes',
  'lead-dba': 'Optimizing queries',
  'lead-devops': 'Looking after the pipeline',
  default: 'Working on a task',
};

// Answers per action and per state of the desk (working, waiting, done; anything else counts as idle). Every line fits a bubble (32 characters).
const INTERACT_REPLIES = {
  wave: {
    working: ['Hi! Deep in focus here', 'Hey, one sec', 'Yo! Bit busy'],
    waiting: ['Hi! Waiting for input', 'Hey, waiting on you'],
    idle: ['Hey boss!', 'Hi! Just chilling', 'Yo, come on over'],
    done: ['Hi! Just wrapped up', 'Hey, task done'],
  },
  highfive: {
    working: ['High-five! Back to work', 'High-five! Full speed'],
    waiting: ['High-five! While I wait'],
    idle: ['High-five!', 'Yay, high-five!', 'Nice, high-five!'],
    done: ['High-five! All done'],
  },
  coffee: {
    working: ['Oh thanks, perfect timing', 'Coffee! Speeding up'],
    waiting: ['Thanks! While I wait'],
    idle: ['Sweet, free coffee', 'Thanks boss!'],
    done: ['Just finished, thanks'],
  },
  cheer: {
    working: ["On it, let's go!", 'Full steam ahead!'],
    waiting: ['Thanks, waiting patiently'],
    idle: ['Ready, going hard next', 'Thanks, ready!'],
    done: ['Thanks, already done!'],
  },
  hug: {
    working: ['Aww, thanks! Back to it', 'Hehe, quick hug first'],
    waiting: ['Aww, thanks boss'],
    idle: ['Aww, thanks!', 'Hugging back, hehe'],
    done: ['Aww, a hug after finishing'],
  },
  holdhands: {
    working: ['Hehe, one sec, work first', "Let's walk together later"],
    waiting: ['Sure, while I wait'],
    idle: ["Let's walk together!", "Hehe, let's go hand in hand"],
    done: ["Sure, I'm done anyway"],
  },
  coffeetogether: {
    working: ['Quick coffee, then back to it', 'Sure, coffee first'],
    waiting: ['Coffee while I wait? Sure'],
    idle: ["Let's grab a coffee!", 'Yes, a chill coffee'],
    done: ["Coffee time, I'm done"],
  },
  flower: {
    working: ['Flowers! Thank you', 'So pretty, thanks'],
    waiting: ['Flowers! Thanks a lot'],
    idle: ['Oh flowers, thanks!', 'Aww, I love them'],
    done: ['Flowers for finishing!'],
  },
  'ask-work': {
    waiting: ['Waiting on your input'],
    idle: ['Just chilling, no tasks yet', 'Nothing to do yet'],
    done: ['Just finished a task'],
  },
  'ask-tired': {
    working: ['A bit, but still going', 'Little tired, pushing on'],
    waiting: ['Nope, just waiting'],
    idle: ['All good, not tired', 'Fresh after a break'],
    done: ['Tired but happy, all done'],
  },
  'ask-lunch': {
    working: ["Later, I'm mid-task", 'After this one'],
    waiting: ['Sure, while I wait!'],
    idle: ["Let's go! I'm in", "Yes, I'm starving"],
    done: ['Sure, food after a job done'],
  },
};

// Warmer lines from somebody who knows him (relation-logic.js tier 1 Acquaintance, 2 Close, 3 Best friend); used for the social emotes, every other answer. Every line fits a bubble (32 characters).
const INTERACT_WARM = [
  [],
  ['Hi again, good to see you', 'Hey again, boss!'],
  ['Oh, I missed you!', 'So glad to see you', 'Drop by more often, hehe'],
  ['Best friends, thank you!', "You're the best", 'You made my day, boss'],
];

// His pantry break (stage-menu.js): what he and the person nearest to him in the lounge say to each other (updatePantryTalk in interact.js). The first
// exchange of a break is a greeting, then small talk in turn. Every line fits a bubble (32 characters).
const PANTRY_TALK_FIRST_MS = 1500;   // the greeting comes this long after he sits down...
const PANTRY_TALK_GAP_MS = 14000;    // ...then one exchange every this long...
const PANTRY_TALK_MAX = 6;           // ...at most this many in one break
const PANTRY_TALK_REPLY_MS = 1200;   // the answer shows this long after his line
const PANTRY_TALK_RADIUS = 200;      // he talks with somebody in the lounge this close to him (world units)
const PANTRY_GREETINGS = [
  ['Mind if I join you?', 'Sure, boss! Have a seat'],
  ['Room for one more?', 'Always! Come sit with us'],
  ['Break time, huh?', 'Yes! Join us, boss'],
];
const PANTRY_SMALL_TALK = [
  ['How is the coffee today?', 'Strong, just how you like it'],
  ['Any plans for the weekend?', 'Hiking, if it does not rain'],
  ['Seen a good film lately?', 'A sci-fi one, loved it'],
  ['I really needed this break', 'Same here, busy week'],
  ['Who stocked the fridge?', 'The devops crew, as always'],
  ['Tea or coffee for you?', 'Coffee, always coffee'],
  ['How is the team doing?', 'Good vibes all around'],
];

// The n-th exchange of a break (n from 1) as [his line, the answer]; seed varies the lines from one break to the next.
function pantryTalk(n, seed) {
  const k = Math.max(1, Math.floor(Number(n) || 1)), s = Math.abs(Math.floor(Number(seed) || 0));
  if (k === 1) return PANTRY_GREETINGS[s % PANTRY_GREETINGS.length];
  return PANTRY_SMALL_TALK[(s + k - 2) % PANTRY_SMALL_TALK.length];
}

function interactActionById(id) {
  return INTERACT_EMOTES.concat(INTERACT_TOPICS).find((a) => a.id === id) || null;
}

function interactGroup(status) {
  return status === 'working' || status === 'waiting' || status === 'done' ? status : 'idle';
}

// The answer of a character (roleId, in the state `status`) to an action. n picks one of several lines in turn. '' for an unknown action.
// tierIdx (optional, 0 = a stranger): from tier 1 on, a social emote gets a warmer line every other time.
function interactReply(actionId, roleId, status, n, tierIdx) {
  if (!interactActionById(actionId)) return '';
  const warm = INTERACT_WARM[tierIdx >= 0 && tierIdx < INTERACT_WARM.length ? Math.floor(tierIdx) : 0];
  const k = Math.abs(Math.floor(Number(n) || 0));
  if (warm.length && k % 2 === 1 && INTERACT_EMOTES.some((x) => x.id === actionId)) return warm[k % warm.length];
  const g = interactGroup(status);
  if (actionId === 'ask-work' && g === 'working') return INTERACT_WORK[roleId] || INTERACT_WORK.default;
  const by = INTERACT_REPLIES[actionId] || {};
  const pool = by[g] || by.idle || [];
  if (!pool.length) return '';
  return pool[Math.abs(Math.floor(Number(n) || 0)) % pool.length];
}

// May an action be done now? `last` is when the last one was (undefined / 0: never).
function interactReady(last, now) {
  return !(last > 0) || now - last >= INTERACT_COOLDOWN_MS;
}

// Does somebody glance up now? dist = distance to him, last = when it last did (undefined / 0: never). radiusK and cooldownK (default 1) scale the
// radius and the cooldown for somebody close to him (relationGreetScale in relation-logic.js).
function reactionDue(dist, last, now, radiusK, cooldownK) {
  const rk = radiusK > 0 ? radiusK : 1, ck = cooldownK > 0 ? cooldownK : 1;
  return dist <= REACT_RADIUS * rk && (!(last > 0) || now - last >= REACT_COOLDOWN_MS * ck);
}

// Which way the eyes turn: dx = where he is, on the screen, from the one who looks (> 0: to the right).
function reactionLook(dx) {
  return dx > 1 ? 1 : dx < -1 ? -1 : 0;
}

// A bow, in 0 (upright), 1 (half) or 2 (deep) by the time since it started. The person is on their feet for the whole BOW_MS (bowActive): upright for the
// first 300 ms, a half bow, the deep bow held, a half bow up, upright again (like the walk, a few steps, not a smooth curve).
function bowLevel(age) {
  if (!(age >= 0) || age >= BOW_MS) return 0;
  return age < 300 ? 0 : age < 430 ? 1 : age < 1700 ? 2 : age < 1830 ? 1 : 0;
}

// Is a bow that started at `startedAt` (undefined / 0: never) still going on at `now`?
function bowActive(startedAt, now) {
  return startedAt > 0 && now - startedAt < BOW_MS;
}

// Does somebody start a bow now? dist = distance to him, armed = false right after a bow until it has been away (BOW_REARM).
function bowDue(dist, armed) {
  return armed !== false && dist <= BOW_RADIUS;
}
function bowRearm(dist) {
  return dist > BOW_REARM;
}

// Is a character kept awake (until the time `until`, undefined / 0: not) at `now`?
function awakeActive(until, now) {
  return until > 0 && now < until;
}
// Is he close enough to wake somebody up?
function wakeDue(dist) {
  return dist <= WAKE_RADIUS;
}

// ---- the hands act out a social emote (drawn by chibi.js; the runtime is in interact.js)
const ACT_MS = 2600;           // how long both of them act it out
const ACT_EASE_MS = 260;       // a hand goes out to the gesture, and back to rest, in this time
const ACT_HANDOFF_MS = 1100;   // a gift (coffee, a flower) goes from his hand to the other's at this time
const ACT_SIP_MS = 600;        // the mug (or the flower) goes up to the face and down again in this time, then rests as long

// The gesture of each side per emote: [his, the other's]. 'give' holds the gift out until ACT_HANDOFF_MS; 'take' reaches out for it then and
// afterwards sips the coffee ('sip') or smells the flower ('smell'). The questions have no gesture.
const ACT_GESTURES = {
  wave: ['wave', 'wave'],
  highfive: ['five', 'five'],
  coffee: ['give', 'take'],
  cheer: ['cheer', 'cheer'],
  hug: ['hug', 'hug'],
  holdhands: ['hold', 'hold'],
  coffeetogether: ['sip', 'sip'],
  flower: ['give', 'take'],
};
const ACT_PROPS = { coffee: 'mug', coffeetogether: 'mug', flower: 'flower' };

const actEase = (x) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); };

// The pose at `age` ms after the start, for him (who 'giver') or the other one ('taker'); null for a question, an unknown action or outside
// 0..ACT_MS. kind: the gesture; u 0..1: how far the hands are from rest toward it; w: the repeating part (-1..1 for a wave, 0..1 for a cheer,
// a sip or a smell); prop: what the hand holds ('mug', 'flower' or null).
function actPose(actionId, who, age) {
  const g = Object.prototype.hasOwnProperty.call(ACT_GESTURES, actionId) ? ACT_GESTURES[actionId] : null;
  if (!g || !(age >= 0) || age >= ACT_MS) return null;
  const kind = g[who === 'giver' ? 0 : 1], prop = ACT_PROPS[actionId] || null;
  const env = actEase(Math.min(age, ACT_MS - age) / ACT_EASE_MS); // out at the start, back at the end
  const sip = (from) => (age < from ? 0 : Math.max(0, Math.sin((age - from) / ACT_SIP_MS * Math.PI)));
  if (kind === 'give') { // holds it out; once the other has it the empty hand comes back
    const held = age < ACT_HANDOFF_MS;
    return { kind, u: held ? env : actEase((ACT_HANDOFF_MS + ACT_EASE_MS - age) / ACT_EASE_MS), w: 0, prop: held ? prop : null };
  }
  if (kind === 'take') { // waits, reaches out as the gift comes, then has it
    if (age < ACT_HANDOFF_MS) return { kind, u: actEase((age - ACT_HANDOFF_MS + ACT_EASE_MS) / ACT_EASE_MS), w: 0, prop: null };
    return { kind: prop === 'mug' ? 'sip' : 'smell', u: env, w: sip(ACT_HANDOFF_MS + 250), prop };
  }
  const w = kind === 'wave' ? Math.sin(age / 110) : kind === 'cheer' ? Math.abs(Math.sin(age / 170)) : kind === 'sip' ? sip(300) : 0;
  return { kind, u: env, w, prop: kind === 'sip' ? prop : null };
}

// Is a pose { t0 } (undefined: none) going on at `now`?
function actActive(act, now) {
  return !!act && now >= act.t0 && now - act.t0 < ACT_MS;
}

// How long after the start the other one answers: a gift is thanked for once it is in the hand, anything else after `base`.
function actAnswerDelay(actionId, base) {
  const g = Object.prototype.hasOwnProperty.call(ACT_GESTURES, actionId) ? ACT_GESTURES[actionId] : null;
  return g && g[0] === 'give' ? ACT_HANDOFF_MS : base;
}
