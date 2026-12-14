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
