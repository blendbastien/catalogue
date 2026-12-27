import { MOD, db, esc } from "./shop-data.js";
import { worldNames, epochNames, epoIdx as weEpoIdx, worldPass } from "./worlds.js";
const LS = (k) => `${MOD}.ui.${k}`;

const epoIdx = (n) => weEpoIdx(n, db());
// Évite deux parcours complets du catalogue à chaque clic dans les filtres.
let reference, worlds, epochs;
for (const hook of ["manhwaPlaces", "manhwaWorlds", "manhwaEpochs"])
  Hooks.on(hook, () => {
    reference = null;
  });
function options() {
  const source = db();
  if (reference !== source) {
    reference = source;
    worlds = worldNames(source);
    epochs = epochNames(source);
  }
}
const worldList = () => {
  options();
  return worlds;
};
const epochList = () => {
  options();
  return epochs;
};
const byWorld = (x, y) =>
  (x.origin ? 0 : 1) - (y.origin ? 0 : 1) || String(x.origin || "").localeCompare(String(y.origin || ""), "fr");
let epochCache;
const epochIndex = (n) => {
  if (!epochCache) {
    epochCache = new Map();
    queueMicrotask(() => {
      epochCache = null;
    });
  }
  if (!epochCache.has(n)) epochCache.set(n, epoIdx(n));
  return epochCache.get(n);
};
const byEpoch = (x, y) => epochIndex(x.epoch) - epochIndex(y.epoch);
const passWE = (e, w, ep) => worldPass(e.origin, w) && (!ep || (ep === "__none" ? !e.epoch : e.epoch === ep));
const weOpts = (cur, all, none, list) =>
  `<option value="">${all}</option>${list.map((n) => `<option value="${esc(n)}"${cur === n ? " selected" : ""}>${esc(n)}</option>`).join("")}<option value="__none"${cur === "__none" ? " selected" : ""}>${none}</option>`;
const lsGet = (k, d) => {
  try {
    const v = localStorage.getItem(LS(k));
    return v == null ? d : JSON.parse(v);
  } catch {
    return d;
  }
};
const lsSet = (k, v) => {
  try {
    localStorage.setItem(LS(k), JSON.stringify(v));
  } catch (e) {
    console.debug("last-horizon-catalogue", e);
  }
};
export { byWorld, byEpoch, epoIdx, lsGet, lsSet, weOpts, worldList, epochList, passWE };
