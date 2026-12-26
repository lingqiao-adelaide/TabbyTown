export type Marking = 'bib' | 'points' | 'patches';

/** How a cat looks. Colours replace those of the model; its own stripes decide where each goes. */
export interface Coat {
  name: string;
  /** Stripes, the fur between them, and the pale parts. Null keeps the model's own colours. */
  fur: [stripe: string, base: string, pale: string] | null;
  marking?: Marking;
  /** Colours of the marking: a bib, the points, or two kinds of patches. */
  marks?: string[];
  eyes: string;
  nose: string;
  lids: string;
}

export const COATS: Record<string, Coat> = {
  orange: { name: 'Orange tabby', fur: null, eyes: '#e0a92a', nose: '#d08a8c', lids: '#a8622a' },
  silver: { name: 'Silver tabby', fur: ['#34363a', '#85888c', '#dcdcda'], eyes: '#a5bd5a', nose: '#b9787a', lids: '#77797c' },
  brown: { name: 'Brown tabby', fur: ['#2a1c12', '#7d5f42', '#cdb492'], eyes: '#b9ad45', nose: '#a8635a', lids: '#6d5239' },
  black: { name: 'Black', fur: ['#0d0c0d', '#171517', '#272326'], eyes: '#e2b53a', nose: '#2a2223', lids: '#1a1819' },
  white: { name: 'White', fur: ['#dcd6cc', '#efebe4', '#fbf9f5'], eyes: '#5fa5d8', nose: '#e2a0a2', lids: '#e4ded5' },
  tuxedo: { name: 'Tuxedo', fur: ['#0f0e10', '#1a181b', '#2a272a'], marking: 'bib', marks: ['#f3efe8'], eyes: '#a9c04c', nose: '#6b4a4c', lids: '#1c1a1c' },
  calico: { name: 'Calico', fur: ['#e6e0d5', '#f1ede5', '#faf7f1'], marking: 'patches', marks: ['#c06a22', '#1d191a'], eyes: '#c9a13a', nose: '#dc9a9a', lids: '#d9b58c' },
  siamese: { name: 'Siamese', fur: ['#cdb898', '#e3d4ba', '#f1e8d8'], marking: 'points', marks: ['#33241d'], eyes: '#4f97dc', nose: '#3a2a26', lids: '#4a372c' },
};
export const DEFAULT_COAT = 'orange';

/** The coat with this id, or the default one. */
export const coatOf = (id: string | null | undefined): Coat =>
  (id && Object.hasOwn(COATS, id) ? COATS[id] : COATS[DEFAULT_COAT])!;
