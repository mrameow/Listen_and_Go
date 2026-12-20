// Player progress, saved in this browser (localStorage). Wrapped in try/catch
// because some school browsers block storage.
const SAVE_KEY = 'listenAndGo_v2';

export function freshState() {
  return {
    name: '', cls: '', coins: 0,
    heard: [], l1Done: false, l1Stars: 0,
    l2Done: false, l2Score: 0, l2Stars: 0, l2Best: 0, l2BestStars: 0, l2Tries: 0, l2Answers: [],
    l3Done: false, l3: null, l3Names: ['', ''],
    muted: false, lastStop: 0,
    roamFound: []          // Free roam: vehicles the player has tapped
  };
}

function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) return Object.assign(freshState(), JSON.parse(raw));
  } catch (e) { /* storage blocked or damaged */ }
  return freshState();
}

export const S = load();

export function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* storage full or blocked */ }
}

export function resetState() {
  const muted = S.muted;
  Object.keys(S).forEach(k => delete S[k]);
  Object.assign(S, freshState(), { muted });
  save();
}

export const totalStars = () => S.l1Stars + S.l2BestStars + (S.l3Done ? 3 : 0);
