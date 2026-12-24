// How the companion looks on this device. Looks only.
export const companionLooks = Object.freeze(['ember', 'aurora', 'moss']);
export function normalizeCompanionLook(value) { return companionLooks.includes(value) ? value : 'ember'; }
// The three older colour choices, as palettes of the new companions.
const PALETTE_FOR = Object.freeze({ ember: 'own', aurora: 'aurora', moss: 'mint' });
export const paletteForLook = (value) => PALETTE_FOR[normalizeCompanionLook(value)];
export const lookForPalette = (palette) => companionLooks.find((look) => PALETTE_FOR[look] === palette) || null;
export function applyCompanionLook(root, value) {
  const look = normalizeCompanionLook(value);
  root.dataset.companionLook = look;
  return look;
}
