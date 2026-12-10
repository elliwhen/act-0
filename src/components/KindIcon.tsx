import type { PropKind } from '../stage/props';

// Kinds drawn with the same small picture (and color) in the On stage list.
type Family = 'person' | 'camera' | 'booth' | 'furniture' | 'levels' | 'scenery' | 'lamp' | 'box' | 'garden';

const FAMILY: Record<PropKind, Family> = {
  table: 'furniture',
  chair: 'furniture',
  stool: 'furniture',
  bench: 'furniture',
  couch: 'furniture',
  desk: 'furniture',
  bed: 'furniture',
  platform: 'levels',
  stairs: 'levels',
  flat: 'scenery',
  door: 'scenery',
  cutout: 'scenery',
  pillar: 'scenery',
  lamp: 'lamp',
  box: 'box',
  person: 'person',
  booth: 'booth',
  camera: 'camera',
  mushroom: 'garden',
  rose: 'garden',
  daisy: 'garden',
  tree: 'garden',
  hedge: 'garden',
  teatable: 'furniture',
  rabbit: 'person',
  lawn: 'garden',
  card: 'scenery',
  throne: 'furniture',
  checkerboard: 'scenery',
};

// Line drawings on a 16-pixel grid.
const DRAWINGS: Record<Family, string> = {
  person: 'M8 7.2a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8ZM3.2 13.6c.5-2.7 2.4-4.2 4.8-4.2s4.3 1.5 4.8 4.2',
  camera: 'M2 5h8.2v6.4H2ZM10.2 7.4 14 5.4v5.6l-3.8-2',
  booth: 'M2.2 6.2 3.4 2.8h9.2l1.2 3.4ZM3 6.2v7h10v-7M6.4 13.2V9.4h3.2v3.8',
  furniture: 'M4.4 2.6v10.8M4.4 8.4h7.2v5M11.6 8.4V6',
  levels: 'M2 13.4h12M2 13.4v-3.2h4v-3.2h4V3.8h4v9.6',
  scenery: 'M3.4 13.6V2.4h9.2v11.2M5.8 13.6V5.2h4.4v8.4',
  lamp: 'M5.4 7.4 6.6 2.6h2.8l1.2 4.8ZM8 7.4v6M5.6 13.4h4.8',
  box: 'M8 2.2 13.4 5v6L8 13.8 2.6 11V5ZM2.6 5 8 7.8 13.4 5M8 7.8v6',
  garden: 'M8 13.6V7.4M8 7.4C8 4.6 10 2.6 13 2.6c0 3-2 5-5 4.8ZM8 10c0-2.2-1.6-3.8-4.6-3.8 0 2.4 1.6 4 4.6 3.8Z',
};

// A small picture of what kind of piece something is, colored by family.
export function KindIcon({ kind }: { kind: PropKind }) {
  const family = FAMILY[kind];
  return (
    <svg className={`kind-icon kind-${family}`} width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path d={DRAWINGS[family]} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
