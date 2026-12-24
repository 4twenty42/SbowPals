// Per-device presentation policy. A device that asks for less motion gets less, until Full is picked on that device
// while it asks ('always'): a choice made knowing it.
export const motionChoice = (picked, systemReduced) => (picked === 'full' && systemReduced ? 'always' : picked);
export function effectiveMotion(preference, systemReduced) {
  if (preference === 'off') return 'off';
  if (preference === 'always') return 'full';
  return preference === 'reduced' || systemReduced ? 'reduced' : 'full';
}
const PET_KEY = 'pals.petMotion';
/** This device's choice to let the companion move even though the device, or the Reduced choice, asks for less. Off still wins. */
export function setPetMotion(always, { doc = document, storage = localStorage } = {}) {
  try { storage.setItem(PET_KEY, always ? 'always' : 'device'); } catch { /* private mode: applied, not remembered */ }
  doc.documentElement.dataset.petMotion = always ? 'always' : 'device';
}
/** Animations was just picked here: the companion follows it from now on, and Full lets the Apps pictures move again. */
export function animationsPicked(picked, { doc = document, storage = localStorage } = {}) {
  try {
    storage.removeItem(PET_KEY);
    if (picked === 'full') storage.removeItem('pals.appsStill');
  } catch { /* private mode: nothing was remembered */ }
  doc.documentElement.dataset.petMotion = 'device';
}
export function installMotion({ doc = document, media = matchMedia('(prefers-reduced-motion: reduce)'), storage = localStorage } = {}) {
  const apply = () => {
    let preference = 'full';
    try { preference = storage.getItem('pals.motion') || 'full'; } catch { /* storage unavailable */ }
    doc.documentElement.dataset.motion = effectiveMotion(preference, media.matches);
    doc.documentElement.dataset.motionHidden = String(doc.hidden);
    // On a device that asks for less motion everything keeps still, the companion and the menu icons too.
    // Only a choice made on that device moves them: Full for Animations, or the companion's own "Always move".
    let pet = null;
    try { pet = storage.getItem(PET_KEY); } catch { /* storage unavailable */ }
    doc.documentElement.dataset.petMotion = (pet || preference) === 'always' ? 'always' : 'device';
  };
  media.addEventListener('change', apply);
  doc.addEventListener('visibilitychange', apply);
  apply();
  return apply;
}
