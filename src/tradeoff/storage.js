// TRADEOFF · Local Progress & Serial Architecture Snapshot Storage

const STORAGE_KEY = 'tradeoff:progress:v1';

const RATING_RANK = {
  FAIL: 0,
  PASS: 1,
  ENTRY: 2,
  SENIOR: 3,
  EXTREME: 4,
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return { cleared: {}, firstRunDone: {}, codeCleared: {}, codeDrafts: {} };
}

function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function getProgress() {
  return loadState();
}

export function markFirstRunDone(levelId) {
  const state = loadState();
  state.firstRunDone[levelId] = true;
  saveState(state);
}

export function isFirstRunDone(levelId) {
  return !!loadState().firstRunDone[levelId];
}

export function saveClearResult(levelId, judgeResult, design) {
  const state = loadState();
  const prev = state.cleared[levelId];
  const betterRating = !prev || (RATING_RANK[judgeResult.rating] || 0) >= (RATING_RANK[prev.rating] || 0);
  const betterCost = !prev || judgeResult.costUsd < prev.bestCostUsd;

  state.cleared[levelId] = {
    rating: betterRating ? judgeResult.rating : prev.rating,
    ratingLabel: betterRating ? judgeResult.ratingLabel : prev.ratingLabel,
    bestCostUsd: betterCost ? judgeResult.costUsd : prev.bestCostUsd,
    lastDesign: JSON.parse(JSON.stringify(design)),
    clearedAt: Date.now(),
  };
  saveState(state);
}

export function isLevelUnlocked(level, progress = loadState()) {
  if (!level.prereqs || level.prereqs.length === 0) return true;
  return level.prereqs.every((reqId) => !!progress.cleared[reqId]);
}

export function getInheritedDesign(level, progress = loadState()) {
  if (!level.serialParent) return null;
  const parent = progress.cleared[level.serialParent];
  if (!parent?.lastDesign) return null;
  return JSON.parse(JSON.stringify(parent.lastDesign));
}

export function saveCodeDraft(questId, source) {
  const state = loadState();
  if (!state.codeDrafts) state.codeDrafts = {};
  state.codeDrafts[questId] = source;
  saveState(state);
}

export function getSavedCodeDraft(questId) {
  return loadState().codeDrafts?.[questId] || null;
}

export function saveCodeClear(questId, source, metrics) {
  const state = loadState();
  if (!state.codeCleared) state.codeCleared = {};
  if (!state.codeDrafts) state.codeDrafts = {};
  state.codeDrafts[questId] = source;
  state.codeCleared[questId] = {
    complexity: metrics.complexity,
    avgSteps: metrics.avgSteps,
    simP99Ms: metrics.simP99Ms,
    clearedAt: Date.now(),
  };
  saveState(state);
}

export function isCodeCleared(questId, progress = loadState()) {
  return !!progress.codeCleared?.[questId];
}
