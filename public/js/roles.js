'use strict';

// g: 'f' | 'm'. hs: hairstyle (women: long wavy bob lob (the longer bob of Lead UI in the design; pony and bun are still drawn but no role uses them); men: side quiff undercut wave). outfit: tie polo blazer blouse dress.
const ROLES = {
  'main': { label: 'Alif Gunadi', color: '#e5e7eb', hair: '#3f2a1d', skin: '#ffe3cc', g: 'm', hs: 'side', outfit: 'blazer', glasses: true },
  'product-manager': { label: 'Product Manager', color: '#f59e0b', hair: '#111827', skin: '#e0ac69', g: 'f', hs: 'wavy', outfit: 'blouse' },
  'lead-business-analyst': { label: 'Business Analyst', color: '#14b8a6', hair: '#7c2d12', skin: '#ffdbac', g: 'm', hs: 'side', outfit: 'tie', glasses: true },
  'lead-solution-engineer': { label: 'Solution Eng', color: '#6366f1', hair: '#1f2937', skin: '#c68642', g: 'm', hs: 'quiff', outfit: 'polo', stubble: true },
  'lead-ux': { label: 'Lead UX', color: '#84cc16', hair: '#78350f', skin: '#f1c27d', g: 'f', hs: 'bob', outfit: 'blouse' },
  'lead-system-analyst': { label: 'System Analyst', color: '#f97316', hair: '#374151', skin: '#d9a066', g: 'm', hs: 'undercut', outfit: 'tie' },
  'lead-software-engineer': { label: 'Lead SWE', color: '#3b82f6', hair: '#1f1913', skin: '#f8dcb8', g: 'm', hs: 'undercut', outfit: 'polo', pants: '#1f2937' },
  'lead-ui': { label: 'Lead UI', color: '#ec4899', hair: '#a16207', skin: '#ffdbac', g: 'f', hs: 'lob', outfit: 'dress' },
  'lead-qa': { label: 'Lead QA', color: '#22c55e', hair: '#451a03', skin: '#f7d6b8', g: 'f', hs: 'bob', outfit: 'blouse' },
  'lead-security': { label: 'Lead Security', color: '#ef4444', hair: '#1b1226', skin: '#ffe3cc', g: 'f', hs: 'long', outfit: 'blazer' },
  'lead-dba': { label: 'Lead DBA', color: '#a855f7', hair: '#57534e', skin: '#c68642', g: 'm', hs: 'wave', outfit: 'blazer', glasses: true, pants: '#44403c' },
  'lead-devops': { label: 'Lead DevOps', color: '#0ea5e9', hair: '#292524', skin: '#f1c27d', g: 'm', hs: 'side', outfit: 'polo', stubble: true },
};
const PLAQUE_LABEL = { 'main': 'CEO', 'product-manager': 'Product Mgr', 'lead-business-analyst': 'Biz Analyst', 'lead-solution-engineer': 'Solution Eng', 'lead-system-analyst': 'Sys Analyst' };
const plaqueText = (id, label) => {
  if (hasOwn(PLAQUE_LABEL, id)) return PLAQUE_LABEL[id];
  const c = Array.from(label);
  return c.length > 14 ? c.slice(0, 13).join('') + '…' : label;
};
// The receptionist of the Lobby: a person of the office, not an agent (reception.js). It has no desk status and no events.
const RECEPTIONIST = { label: 'Receptionist', color: '#9f1239', hair: '#3b1d0e', skin: '#f6d3b3', g: 'f', hs: 'long', outfit: 'blazer' };
const GUEST = { color: '#9ca3af', hair: '#4b5563', skin: '#d6b38a' };
const STATUS_COLOR = { working: '#3b82f6', waiting: '#f5b301', done: '#22c55e', idle: '#8b93a1' };

// Zones by role id (shared with the server, see roles-shared.js). Any id not listed here goes to the guest area.
const ZONE_IDS = OfficeRoles.ZONE_IDS;
const ZONE_OF = Object.create(null);
for (const [zone, ids] of Object.entries(ZONE_IDS)) for (const id of ids) ZONE_OF[id] = zone;

// Rooms: floor colour, accent colour (legend, minimap, stacked walls) and the outline of the floor plan. Doors are placed by buildLayout
// (layout.js): the wide floor plan puts them in the walls between rooms, the stacked layouts use a side gutter.
const ZONES = {
  trainer: { label: 'CEO Office', floor: '#e6c58f', stroke: '#b98f55', wall: '#d9a441', glass: true },
  product: { label: 'Product', floor: '#c9d3e6', stroke: '#8d9ab5', wall: '#6b9bd6' },
  eng: { label: 'Engineering', floor: '#cfe3bf', stroke: '#8fae7a', wall: '#6cb58a' },
  qa: { label: 'Quality & Security', floor: '#efc3b2', stroke: '#c98d78', wall: '#e0848f', glass: true },
  lounge: { label: 'Lounge & Pantry', floor: '#ead9b8', stroke: '#bda57a', wall: '#9b8bd0' },
  lobby: { label: 'Lobby', floor: '#f0e4d2', stroke: '#c4ad8a', wall: '#b5835a' },
  guest: { label: 'Guests', floor: '#d8d2c4', stroke: '#aaa291', wall: '#a3acba' },
};

