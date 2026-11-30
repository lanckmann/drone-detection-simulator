// Générateur pseudo-aléatoire à graine (mulberry32).
// Tout le moteur tire ses nombres ici plutôt que dans Math.random, pour qu'une même
// graine redonne exactement la même simulation : c'est ce qui rend les tests possibles.

let state = (Date.now() ^ 0x9e3779b9) >>> 0;

export function setSeed(seed: number): void {
  state = seed >>> 0;
}

export function random(): number {
  state = (state + 0x6d2b79f5) >>> 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
