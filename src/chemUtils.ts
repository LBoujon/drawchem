import * as OCL from 'openchemlib';

export type Atom = {
  id: string;
  x: number;
  y: number;
  element: string;
  charge?: number;
  radical?: boolean;
  lonePair?: boolean;
  cip?: string;
  color?: string;
  highlight?: string;
  partialCharge?: 'δ+' | 'δ−';
  excited?: boolean;
};

export type Bond = {
  id: string;
  a: string;
  b: string;
  kind: string;
  color?: string;
};

export type NoteKind =
  | 'arrow'
  | 'equilibrium'
  | 'retro'
  | 'hv_arrow'
  | 'nonrad_arrow'
  | 'dashed_arrow'
  | 'plus'
  | 'bracket'
  | 'polymer'
  | 'text'
  | 'latex'
  | 'curved'
  | 'fishhook'
  | 'arc_arrow'
  | 'arc_converge'
  | 'arc_inout'
  | 'highlight_box'
  | 'energy_level'
  | 'lone_pair'
  | 'radical'
  | 'orbital_s'
  | 'orbital_s_empty'
  | 'orbital_p'
  | 'orbital_p_shaded'
  | 'orbital_p_empty'
  | 'orbital_sp3'
  | 'orbital_sp3_inv'
  | 'orbital_lobe'
  | 'orbital_lobe_empty'
  | 'orbital_pi'
  | 'orbital_dz2'
  | 'orbital_dx2y2'
  | 'orbital_dxy'
  | 'orbital_fz3'
  | 'orbital_fxyz';

export type Note = {
  id: string;
  x: number;
  y: number;
  kind: NoteKind;
  text?: string;
  topText?: string;
  bottomText?: string;
  subscript?: string;
  cx?: number;
  cy?: number;
  length?: number;
  strokeWidth?: number; // arrow / line thickness in px
  radius?: number; // circular arc arrow radius in px
  sweepDeg?: number; // circular arc arrow angular span in degrees
  flip?: boolean; // mirror convergent/curved arrow across its tangent axis
  angle?: number; // degrees
  size?: number; // orbital / lone pair size in px
  showSigns?: boolean; // show +/- orbital wave-function phase signs
  width?: number;
  height?: number;
  color?: string;
  fontSize?: number;
  fontFamily?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  textAlign?: 'start' | 'middle' | 'end';
};

export type Drawing = {
  atoms: Atom[];
  bonds: Bond[];
  notes: Note[];
};

export type DocumentStyle = {
  id: string;
  name: string;
  font: string;
  labelSize: number;
  bondWidth: number;
  doubleGap: number;
  cpk: boolean;
  darkCanvas: boolean;
  canvasBg?: string;
  transparent: boolean;
  pngResolution: 1 | 300 | 600;
  showMethyl: boolean;
  exportScale?: number; // 1 = ACS 100% (14.4pt bond), 1.5 = slide, 2 = poster
};

export type Atom3D = {
  element: string;
  x: number;
  y: number;
  z: number;
};

export const ATOMIC_NUMBERS: Record<string, number> = {
  H: 1, He: 2, Li: 3, Be: 4, B: 5, C: 6, N: 7, O: 8, F: 9, Ne: 10,
  Na: 11, Mg: 12, Al: 13, Si: 14, P: 15, S: 16, Cl: 17, Ar: 18,
  K: 19, Ca: 20, Ti: 22, Cr: 24, Mn: 25, Fe: 26, Co: 27, Ni: 28, Cu: 29, Zn: 30,
  Se: 34, Br: 35, Ru: 44, Rh: 45, Pd: 46, Ag: 47, Sn: 50, I: 53, Ir: 77, Pt: 78, Au: 79,
};

export const Z_TO_ELEMENT: Record<number, string> = Object.fromEntries(
  Object.entries(ATOMIC_NUMBERS).map(([el, z]) => [z, el]),
);

export const STANDARD_ATOMIC_WEIGHT: Record<string, number> = {
  H: 1.008, Li: 6.94, B: 10.81, C: 12.011, N: 14.007, O: 15.999, F: 18.998,
  Na: 22.99, Mg: 24.305, Al: 26.982, Si: 28.085, P: 30.974, S: 32.06, Cl: 35.45,
  K: 39.098, Fe: 55.845, Co: 58.933, Ni: 58.693, Cu: 63.546, Zn: 65.38,
  Se: 78.971, Br: 79.904, Ru: 101.07, Pd: 106.42, Sn: 118.71, I: 126.904, Ir: 192.22, Pt: 195.08, Au: 196.97,
};

// Cordero et al. (Dalton Trans., 2008, 2832) covalent radii in Angstroms
export const COVALENT_RADII: Record<string, number> = {
  H: 0.31, B: 0.84, C: 0.76, N: 0.71, O: 0.66, F: 0.57,
  Si: 1.11, P: 1.07, S: 1.05, Cl: 1.02, Se: 1.20, Br: 1.20, I: 1.39,
  Fe: 1.32, Ru: 1.46, Pd: 1.39, Ir: 1.41, Pt: 1.36, Au: 1.36, Cu: 1.32, Zn: 1.22,
};

export const CPK_COLORS: Record<string, string> = {
  C: '#333b48', H: '#d8dee9', N: '#3b66d4', O: '#d94848', F: '#4fb85e',
  Cl: '#2d9b63', Br: '#9e4c32', I: '#7653a8', S: '#d4b235', P: '#d4822a',
  B: '#e08989', Si: '#c29c78', Se: '#e09030', Fe: '#c86030', Ru: '#248f8f',
  Pd: '#006985', Ir: '#175487', Pt: '#8e96a8', Au: '#d4af37', Cu: '#c88033',
};

export const IMPLICIT_H_VALENCE: Record<string, number> = {
  C: 4, N: 3, O: 2, S: 2, P: 3, B: 3, Si: 4, F: 1, Cl: 1, Br: 1, I: 1, Se: 2,
};

const SUB_DIGITS = ['₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉'];
export function toSubscriptNum(n: number): string {
  return String(n).split('').map((c) => SUB_DIGITS[Number(c)] ?? c).join('');
}

export function bondNumericOrder(kind: string): number {
  return kind === 'double' ? 2 : kind === 'triple' ? 3 : kind === 'aromatic' ? 1.5 : 1;
}

/**
 * Computes publication-standard display text for an atom, including automatic
 * implicit hydrogens on heteroatoms oriented away from incoming bonds
 * (e.g. "HO" when bonded on the right, "OH" when bonded on the left).
 */
/**
 * Computes the clearest (x, y) offset around an atom for charges (+/−),
 * partial charges (δ+/δ−), excited star (*), radicals, or lone pairs,
 * automatically avoiding all attached bonds so symbols never sit on a bond.
 */
export function getDecoratorOffset(
  atom: Atom,
  bonds: Bond[],
  atomMap: Map<string, Atom>,
  labelText = '',
): { x: number; y: number } {
  const bondAngles: number[] = [];
  for (const b of bonds) {
    if (b.a !== atom.id && b.b !== atom.id) continue;
    const other = atomMap.get(b.a === atom.id ? b.b : b.a);
    if (!other) continue;
    bondAngles.push(Math.atan2(other.y - atom.y, other.x - atom.x));
  }

  // Candidate directions in order of chemical convention preference (radians, SVG y-down)
  const candidates = [
    -Math.PI / 4,        // top-right (classic superscript)
    -Math.PI / 2,        // top
    (-3 * Math.PI) / 4,  // top-left
    Math.PI / 4,         // bottom-right
    Math.PI / 2,         // bottom
    (3 * Math.PI) / 4,   // bottom-left
    0,                   // right
    Math.PI,             // left
  ];

  const angleDist = (a: number, b: number) => {
    let d = Math.abs(a - b) % (2 * Math.PI);
    if (d > Math.PI) d = 2 * Math.PI - d;
    return d;
  };

  let bestAngle = candidates[0];
  let bestScore = -1;
  candidates.forEach((cand, idx) => {
    const minClearance = bondAngles.length
      ? Math.min(...bondAngles.map((ba) => angleDist(cand, ba)))
      : Math.PI;
    // Slight preference bonus for classic top-right / top when clearance is already ample (>= 55 deg)
    const prefBonus = minClearance >= 0.96 ? (candidates.length - idx) * 0.04 : 0;
    const score = minClearance + prefBonus;
    if (score > bestScore) {
      bestScore = score;
      bestAngle = cand;
    }
  });

  const extraX = Math.max(0, (labelText.length - 1) * 4.0);
  const rx = 15 + extraX;
  const ry = 15;
  return {
    x: Math.cos(bestAngle) * rx,
    y: Math.sin(bestAngle) * ry,
  };
}

export function getAtomDisplayInfo(
  atom: Atom,
  bonds: Bond[],
  atomMap: Map<string, Atom>,
  showMethyl: boolean,
): { text: string; hidden: boolean; implicitH: number; hOnLeft: boolean } {
  const connected = bonds.filter((b) => b.a === atom.id || b.b === atom.id);
  const degree = connected.length;
  const orderSum = connected.reduce((sum, b) => sum + bondNumericOrder(b.kind), 0);

  // Average vector from this atom toward its neighbors
  let avgDx = 0;
  let avgDy = 0;
  for (const b of connected) {
    const other = atomMap.get(b.a === atom.id ? b.b : b.a);
    if (!other) continue;
    const dx = other.x - atom.x;
    const dy = other.y - atom.y;
    const len = Math.hypot(dx, dy) || 1;
    avgDx += dx / len;
    avgDy += dy / len;
  }
  const hOnLeft = degree > 0 && avgDx > 0.25 && Math.abs(avgDx) >= Math.abs(avgDy) * 0.45;

  // Custom group label (e.g. NO2, COOH, Boc, Ph...) with directional left/right formula
  if (!(atom.element in IMPLICIT_H_VALENCE) && atom.element !== 'H') {
    const gKey = normalizeGroupKey(atom.element);
    const grp = GROUP_DEFINITIONS[gKey];
    if (grp) {
      return { text: hOnLeft && grp.leftLabel ? grp.leftLabel : grp.label, hidden: false, implicitH: 0, hOnLeft };
    }
    return { text: atom.element, hidden: false, implicitH: 0, hOnLeft };
  }

  // Standard valence calculation
  let baseVal = IMPLICIT_H_VALENCE[atom.element] ?? 0;
  // Handle hypervalent S (4, 6), P (5), and anionic B/Al (BH4-, AlH4-)
  if (atom.element === 'S' && orderSum > 2) baseVal = orderSum <= 4 ? 4 : 6;
  if (atom.element === 'P' && orderSum > 3) baseVal = 5;
  let effVal = Math.max(0, baseVal + (atom.charge ?? 0) - (atom.radical ? 1 : 0));
  if (atom.element === 'B' && (atom.charge ?? 0) < 0) effVal = 4;
  const implicitH = atom.element === 'H' ? 0 : Math.max(0, Math.floor(effVal - orderSum));

  // Carbon visibility rules (ACS 1996)
  if (atom.element === 'C') {
    const isTerminalMethyl = showMethyl && degree === 1 && implicitH === 3;
    const isIsolated = degree === 0;
    const hasDecor = Boolean(atom.charge || atom.radical || atom.lonePair || atom.partialCharge || atom.excited);
    if (!isTerminalMethyl && !isIsolated && !hasDecor) {
      return { text: '', hidden: true, implicitH, hOnLeft };
    }
    if (implicitH === 0) return { text: 'C', hidden: false, implicitH: 0, hOnLeft };
    const hPart = implicitH === 1 ? 'H' : `H${toSubscriptNum(implicitH)}`;
    return { text: hOnLeft ? `${hPart}C` : `C${hPart}`, hidden: false, implicitH, hOnLeft };
  }

  // Heteroatoms: always show element + automatic implicit H
  if (implicitH <= 0) {
    return { text: atom.element, hidden: false, implicitH: 0, hOnLeft };
  }
  const hPart = implicitH === 1 ? 'H' : `H${toSubscriptNum(implicitH)}`;
  // Standalone molecules like H2O, HCl, HBr, HI, HF, H2S put H first by convention
  if (degree === 0 && ['O', 'S', 'F', 'Cl', 'Br', 'I', 'Se'].includes(atom.element)) {
    return { text: `${hPart}${atom.element}`, hidden: false, implicitH, hOnLeft: true };
  }
  return {
    text: hOnLeft ? `${hPart}${atom.element}` : `${atom.element}${hPart}`,
    hidden: false,
    implicitH,
    hOnLeft,
  };
}

// Expanded abbreviation / superatom templates
// Every `smiles` is prefixed with `[Xe]` during expansion so the attachment atom
// is unambiguously the unique neighbor of Xe (e.g. C for COOH, O for OMe, N for NO2, S for Ts).
export const GROUP_DEFINITIONS: Record<string, {
  label: string;
  leftLabel?: string;
  formulaDelta: Record<string, number>;
  smiles: string;
}> = {
  'OH': { label: 'OH', leftLabel: 'HO', formulaDelta: { O: 1, H: 1 }, smiles: 'O' },
  'NH2': { label: 'NH₂', leftLabel: 'H₂N', formulaDelta: { N: 1, H: 2 }, smiles: 'N' },
  'NMe2': { label: 'NMe₂', leftLabel: 'Me₂N', formulaDelta: { N: 1, C: 2, H: 6 }, smiles: 'N(C)C' },
  'NHAc': { label: 'NHAc', leftLabel: 'AcHN', formulaDelta: { N: 1, C: 2, H: 4, O: 1 }, smiles: 'NC(=O)C' },
  'OMe': { label: 'OMe', leftLabel: 'MeO', formulaDelta: { C: 1, H: 3, O: 1 }, smiles: 'OC' },
  'OEt': { label: 'OEt', leftLabel: 'EtO', formulaDelta: { C: 2, H: 5, O: 1 }, smiles: 'OCC' },
  'OPh': { label: 'OPh', leftLabel: 'PhO', formulaDelta: { C: 6, H: 5, O: 1 }, smiles: 'Oc1ccccc1' },
  'OAc': { label: 'OAc', leftLabel: 'AcO', formulaDelta: { C: 2, H: 3, O: 2 }, smiles: 'OC(=O)C' },
  'OTf': { label: 'OTf', leftLabel: 'TfO', formulaDelta: { C: 1, F: 3, O: 3, S: 1 }, smiles: 'OS(=O)(=O)C(F)(F)F' },
  'NO2': { label: 'NO₂', leftLabel: 'O₂N', formulaDelta: { N: 1, O: 2 }, smiles: '[N+](=O)[O-]' },
  'NO': { label: 'NO', leftLabel: 'ON', formulaDelta: { N: 1, O: 1 }, smiles: 'N=O' },
  'N3': { label: 'N₃', leftLabel: 'N₃', formulaDelta: { N: 3 }, smiles: 'N=[N+]=[N-]' },
  'CHO': { label: 'CHO', leftLabel: 'OHC', formulaDelta: { C: 1, H: 1, O: 1 }, smiles: 'C=O' },
  'COOH': { label: 'COOH', leftLabel: 'HOOC', formulaDelta: { C: 1, H: 1, O: 2 }, smiles: 'C(=O)O' },
  'CO2H': { label: 'CO₂H', leftLabel: 'HO₂C', formulaDelta: { C: 1, H: 1, O: 2 }, smiles: 'C(=O)O' },
  'COOMe': { label: 'COOMe', leftLabel: 'MeOOC', formulaDelta: { C: 2, H: 3, O: 2 }, smiles: 'C(=O)OC' },
  'CO2Me': { label: 'CO₂Me', leftLabel: 'MeO₂C', formulaDelta: { C: 2, H: 3, O: 2 }, smiles: 'C(=O)OC' },
  'COOEt': { label: 'COOEt', leftLabel: 'EtOOC', formulaDelta: { C: 3, H: 5, O: 2 }, smiles: 'C(=O)OCC' },
  'CO2Et': { label: 'CO₂Et', leftLabel: 'EtO₂C', formulaDelta: { C: 3, H: 5, O: 2 }, smiles: 'C(=O)OCC' },
  'CONH2': { label: 'CONH₂', leftLabel: 'H₂NOC', formulaDelta: { C: 1, H: 2, N: 1, O: 1 }, smiles: 'C(=O)N' },
  'CF3': { label: 'CF₃', leftLabel: 'F₃C', formulaDelta: { C: 1, F: 3 }, smiles: 'C(F)(F)F' },
  'CN': { label: 'CN', leftLabel: 'NC', formulaDelta: { C: 1, N: 1 }, smiles: 'C#N' },
  'Ph': { label: 'Ph', leftLabel: 'Ph', formulaDelta: { C: 6, H: 5 }, smiles: 'c1ccccc1' },
  'Bn': { label: 'Bn', leftLabel: 'Bn', formulaDelta: { C: 7, H: 7 }, smiles: 'Cc1ccccc1' },
  'Bz': { label: 'Bz', leftLabel: 'Bz', formulaDelta: { C: 7, H: 5, O: 1 }, smiles: 'C(=O)c1ccccc1' },
  'Ac': { label: 'Ac', leftLabel: 'Ac', formulaDelta: { C: 2, H: 3, O: 1 }, smiles: 'C(=O)C' },
  'Me': { label: 'Me', leftLabel: 'Me', formulaDelta: { C: 1, H: 3 }, smiles: 'C' },
  'Et': { label: 'Et', leftLabel: 'Et', formulaDelta: { C: 2, H: 5 }, smiles: 'CC' },
  'iPr': { label: 'iPr', leftLabel: 'iPr', formulaDelta: { C: 3, H: 7 }, smiles: 'C(C)C' },
  'tBu': { label: 'tBu', leftLabel: 'tBu', formulaDelta: { C: 4, H: 9 }, smiles: 'C(C)(C)C' },
  'Boc': { label: 'Boc', leftLabel: 'Boc', formulaDelta: { C: 5, H: 9, O: 2 }, smiles: 'C(=O)OC(C)(C)C' },
  'Cbz': { label: 'Cbz', leftLabel: 'Cbz', formulaDelta: { C: 8, H: 7, O: 2 }, smiles: 'C(=O)OCc1ccccc1' },
  'Ts': { label: 'Ts', leftLabel: 'Ts', formulaDelta: { C: 7, H: 7, O: 2, S: 1 }, smiles: 'S(=O)(=O)c1ccc(C)cc1' },
  'Ms': { label: 'Ms', leftLabel: 'Ms', formulaDelta: { C: 1, H: 3, O: 2, S: 1 }, smiles: 'S(=O)(=O)C' },
  'Tf': { label: 'Tf', leftLabel: 'Tf', formulaDelta: { C: 1, F: 3, O: 2, S: 1 }, smiles: 'S(=O)(=O)C(F)(F)F' },
  'SO2Me': { label: 'SO₂Me', leftLabel: 'MeO₂S', formulaDelta: { S: 1, O: 2, C: 1, H: 3 }, smiles: 'S(=O)(=O)C' },
  'SO3H': { label: 'SO₃H', leftLabel: 'HO₃S', formulaDelta: { S: 1, O: 3, H: 1 }, smiles: 'S(=O)(=O)O' },
  'SMe': { label: 'SMe', leftLabel: 'MeS', formulaDelta: { S: 1, C: 1, H: 3 }, smiles: 'SC' },
  'TMS': { label: 'TMS', leftLabel: 'TMS', formulaDelta: { Si: 1, C: 3, H: 9 }, smiles: '[Si](C)(C)C' },
  'TBS': { label: 'TBS', leftLabel: 'TBS', formulaDelta: { Si: 1, C: 6, H: 15 }, smiles: '[Si](C)(C)C(C)(C)C' },
  'Bpin': { label: 'Bpin', leftLabel: 'Bpin', formulaDelta: { B: 1, C: 6, H: 12, O: 2 }, smiles: 'B1OC(C)(C)C(C)(C)O1' },
};

export type RingLibraryItem = {
  name: string;
  category:
    | 'Aromáticos / PAH'
    | 'Heterociclos'
    | 'Fusionados'
    | 'Azúcares y Ciclos'
    | 'Ácidos grasos'
    | 'Inorgánicas'
    | 'Organometálica'
    | 'Disolventes · Polares próticos'
    | 'Disolventes · Polares apróticos'
    | 'Disolventes · Apolares';
  smiles: string;
  meta?: string;
};

export const RING_LIBRARY: RingLibraryItem[] = [
  // Aromáticos / PAH / Fotoquímica
  { name: 'Naftaleno', category: 'Aromáticos / PAH', smiles: 'c1ccc2ccccc2c1' },
  { name: 'Antraceno', category: 'Aromáticos / PAH', smiles: 'c1ccc2cc3ccccc3cc2c1' },
  { name: 'Fenantreno', category: 'Aromáticos / PAH', smiles: 'c1ccc2c(c1)ccc3ccccc23' },
  { name: 'Pireno', category: 'Aromáticos / PAH', smiles: 'c1cc2ccc3cccc4ccc(c1)c2c34' },
  { name: 'Bifenilo', category: 'Aromáticos / PAH', smiles: 'c1ccc(cc1)c2ccccc2' },
  { name: 'Fluoreno', category: 'Aromáticos / PAH', smiles: 'c1ccc2c(c1)Cc3ccccc23' },
  { name: 'Carbazol', category: 'Aromáticos / PAH', smiles: 'c1ccc2c(c1)[nH]c3ccccc23' },
  { name: 'E-Estilbeno', category: 'Aromáticos / PAH', smiles: 'c1ccc(/C=C/c2ccccc2)cc1' },
  { name: 'Z-Estilbeno', category: 'Aromáticos / PAH', smiles: 'c1ccc(/C=C\\c2ccccc2)cc1' },
  { name: 'BODIPY', category: 'Aromáticos / PAH', smiles: 'F[B-]1(F)n2cccc2c(c3ccc[n+]13)' },
  // Heterociclos 5/6
  { name: 'Piridina', category: 'Heterociclos', smiles: 'c1ccncc1' },
  { name: 'Pirimidina', category: 'Heterociclos', smiles: 'c1cncnc1' },
  { name: 'Pirazina', category: 'Heterociclos', smiles: 'c1cnccn1' },
  { name: 'Pirrol', category: 'Heterociclos', smiles: 'c1cc[nH]c1' },
  { name: 'Furano', category: 'Heterociclos', smiles: 'c1ccoc1' },
  { name: 'Tiofeno', category: 'Heterociclos', smiles: 'c1ccsc1' },
  { name: 'Imidazol', category: 'Heterociclos', smiles: 'c1c[nH]cn1' },
  { name: 'Oxazol', category: 'Heterociclos', smiles: 'c1cocn1' },
  { name: 'Tiazol', category: 'Heterociclos', smiles: 'c1cscn1' },
  { name: '1,2,3-Triazol', category: 'Heterociclos', smiles: 'c1cn[nH]n1' },
  { name: '4H-Pirano', category: 'Heterociclos', smiles: 'C1C=COC=C1' },
  { name: '2H-Pirano', category: 'Heterociclos', smiles: 'C1=CC=COC1' },
  { name: 'THF', category: 'Heterociclos', smiles: 'C1CCOC1' },
  { name: 'Piperidina', category: 'Heterociclos', smiles: 'C1CCNCC1' },
  { name: 'Morfolina', category: 'Heterociclos', smiles: 'C1COCCN1' },
  // Fusionados / Fotoquímica
  { name: 'Indol', category: 'Fusionados', smiles: 'c1ccc2[nH]ccc2c1' },
  { name: 'Benzofurano', category: 'Fusionados', smiles: 'c1ccc2occc2c1' },
  { name: 'Benzotiofeno', category: 'Fusionados', smiles: 'c1ccc2sccc2c1' },
  { name: 'Benzimidazol', category: 'Fusionados', smiles: 'c1ccc2[nH]cnc2c1' },
  { name: 'Quinolina', category: 'Fusionados', smiles: 'c1ccc2ncccc2c1' },
  { name: 'Isoquinolina', category: 'Fusionados', smiles: 'c1ccc2cnccc2c1' },
  { name: 'Purina', category: 'Fusionados', smiles: 'c1ncc2[nH]cnc2n1' },
  { name: 'Cumarina', category: 'Fusionados', smiles: 'O=c1ccc2ccccc2o1' },
  { name: 'Cromona', category: 'Fusionados', smiles: 'O=c1ccoc2ccccc12' },
  { name: 'Flavona', category: 'Fusionados', smiles: 'O=c1cc(oc2ccccc12)c3ccccc3' },
  { name: 'Xantona', category: 'Fusionados', smiles: 'O=c1c2ccccc2oc3ccccc13' },
  { name: 'Acridina', category: 'Fusionados', smiles: 'c1ccc2nc3ccccc3cc2c1' },
  // Azúcares y Ciclos saturados
  { name: 'Cicloheptano', category: 'Azúcares y Ciclos', smiles: 'C1CCCCCC1' },
  { name: 'Ciclooctano', category: 'Azúcares y Ciclos', smiles: 'C1CCCCCCC1' },
  { name: 'Decalina', category: 'Azúcares y Ciclos', smiles: 'C1CCC2CCCCC2C1' },
  { name: 'Norbornano', category: 'Azúcares y Ciclos', smiles: 'C1CC2CCC1C2' },
  { name: 'Adamantano', category: 'Azúcares y Ciclos', smiles: 'C1C2CC3CC1CC(C2)C3' },
  { name: 'D-Glucopiranosa', category: 'Azúcares y Ciclos', smiles: 'OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O' },
  { name: 'D-Ribofuranosa', category: 'Azúcares y Ciclos', smiles: 'OC[C@H]1O[C@@H](O)[C@H](O)[C@@H]1O' },
  { name: 'Núcleo Esteroide', category: 'Azúcares y Ciclos', smiles: 'C1CCC2C(C1)CCC3C2CCC4CCCC34' },
  // Ácidos grasos
  { name: 'Ác. Láurico (C12:0)', category: 'Ácidos grasos', smiles: 'CCCCCCCCCCCC(=O)O' },
  { name: 'Ác. Mirístico (C14:0)', category: 'Ácidos grasos', smiles: 'CCCCCCCCCCCCCC(=O)O' },
  { name: 'Ác. Palmítico (C16:0)', category: 'Ácidos grasos', smiles: 'CCCCCCCCCCCCCCCC(=O)O' },
  { name: 'Ác. Esteárico (C18:0)', category: 'Ácidos grasos', smiles: 'CCCCCCCCCCCCCCCCCC(=O)O' },
  { name: 'Ác. Oleico (C18:1 cis)', category: 'Ácidos grasos', smiles: 'CCCCCCCC/C=C\\CCCCCCCC(=O)O' },
  { name: 'Ác. Linoleico (C18:2)', category: 'Ácidos grasos', smiles: 'CCCCC/C=C\\C/C=C\\CCCCCCCC(=O)O' },
  { name: 'Ác. α-Linolénico (C18:3)', category: 'Ácidos grasos', smiles: 'CC/C=C\\C/C=C\\C/C=C\\CCCCCCCC(=O)O' },
  { name: 'Ác. Araquidónico (C20:4)', category: 'Ácidos grasos', smiles: 'CCCCC/C=C\\C/C=C\\C/C=C\\C/C=C\\CCCC(=O)O' },
  // Inorgánicas y reactivos comunes
  { name: 'H₂O (Agua)', category: 'Inorgánicas', smiles: 'O' },
  { name: 'H₃O⁺ (Hidronio)', category: 'Inorgánicas', smiles: '[OH3+]' },
  { name: 'OH⁻ (Hidróxido)', category: 'Inorgánicas', smiles: '[OH-]' },
  { name: 'CO₂', category: 'Inorgánicas', smiles: 'O=C=O' },
  { name: 'CO', category: 'Inorgánicas', smiles: '[C-]#[O+]' },
  { name: 'NH₃', category: 'Inorgánicas', smiles: 'N' },
  { name: 'HCl', category: 'Inorgánicas', smiles: 'Cl' },
  { name: 'HBr', category: 'Inorgánicas', smiles: 'Br' },
  { name: 'NaCl', category: 'Inorgánicas', smiles: '[Na+].[Cl-]' },
  { name: 'NaOH', category: 'Inorgánicas', smiles: '[Na+].[OH-]' },
  { name: 'K₂CO₃', category: 'Inorgánicas', smiles: '[K+].[K+].[O-]C(=O)[O-]' },
  { name: 'NaBH₄', category: 'Inorgánicas', smiles: '[Na+].[BH4-]' },
  { name: 'H₂SO₄', category: 'Inorgánicas', smiles: 'OS(=O)(=O)O' },
  { name: 'HNO₃', category: 'Inorgánicas', smiles: 'O[N+](=O)[O-]' },
  { name: 'H₃PO₄', category: 'Inorgánicas', smiles: 'OP(=O)(O)O' },
  { name: 'SOCl₂', category: 'Inorgánicas', smiles: 'O=S(Cl)Cl' },
  { name: 'H₂O₂', category: 'Inorgánicas', smiles: 'OO' },
  { name: 'O₃ (Ozono)', category: 'Inorgánicas', smiles: '[O-][O+]=O' },
  // Organometálica y ligandos
  { name: 'PPh₃', category: 'Organometálica', smiles: 'c1ccc(cc1)P(c2ccccc2)c3ccccc3' },
  { name: 'PhMgBr (Grignard)', category: 'Organometálica', smiles: 'c1ccc(cc1)[Mg]Br' },
  { name: 'MeMgBr', category: 'Organometálica', smiles: 'C[Mg]Br' },
  { name: 'n-BuLi', category: 'Organometálica', smiles: 'CCCC[Li]' },
  { name: 'PhB(OH)₂ (Suzuki)', category: 'Organometálica', smiles: 'OB(O)c1ccccc1' },
  { name: 'Pd(OAc)₂', category: 'Organometálica', smiles: 'CC(=O)O[Pd]OC(=O)C' },
  { name: 'PdCl₂', category: 'Organometálica', smiles: 'Cl[Pd]Cl' },
  { name: 'Cisplatino', category: 'Organometálica', smiles: 'N[Pt](N)(Cl)Cl' },
  { name: '2,2′-Bipiridina (bpy)', category: 'Organometálica', smiles: 'c1ccnc(c1)c2ccccn2' },
  { name: '1,10-Fenantrolina', category: 'Organometálica', smiles: 'c1cnc2c(c1)ccc3cccnc23' },
  { name: 'Salen', category: 'Organometálica', smiles: 'Oc1ccccc1/C=N/CC/N=C/c2ccccc2O' },
  { name: 'dppe', category: 'Organometálica', smiles: 'c1ccc(cc1)P(CCP(c2ccccc2)c3ccccc3)c4ccccc4' },
  { name: 'BINAP', category: 'Organometálica', smiles: 'c1ccc(cc1)P(c2ccccc2)c3ccc4ccccc4c3-c5c(ccc6ccccc56)P(c7ccccc7)c8ccccc8' },

  // Disolventes · Polares próticos
  { name: 'Agua (H₂O)', category: 'Disolventes · Polares próticos', smiles: 'O', meta: 'b.p. 100 °C · ε 80.1' },
  { name: 'Metanol (MeOH)', category: 'Disolventes · Polares próticos', smiles: 'CO', meta: 'b.p. 65 °C · ε 32.7' },
  { name: 'Etanol (EtOH)', category: 'Disolventes · Polares próticos', smiles: 'CCO', meta: 'b.p. 78 °C · ε 24.5' },
  { name: 'Isopropanol (i-PrOH)', category: 'Disolventes · Polares próticos', smiles: 'CC(C)O', meta: 'b.p. 82 °C · ε 19.9' },
  { name: 'tert-Butanol (t-BuOH)', category: 'Disolventes · Polares próticos', smiles: 'CC(C)(C)O', meta: 'b.p. 82 °C · ε 12.5' },
  { name: 'Ác. acético (AcOH)', category: 'Disolventes · Polares próticos', smiles: 'CC(=O)O', meta: 'b.p. 118 °C · ε 6.2' },
  { name: 'Ác. fórmico (HCOOH)', category: 'Disolventes · Polares próticos', smiles: 'O=CO', meta: 'b.p. 101 °C · ε 58.5' },
  { name: 'Etilenglicol', category: 'Disolventes · Polares próticos', smiles: 'OCCO', meta: 'b.p. 197 °C · ε 37.7' },
  { name: 'Glicerol', category: 'Disolventes · Polares próticos', smiles: 'OCC(O)CO', meta: 'b.p. 290 °C · ε 42.5' },
  { name: 'TFE (CF₃CH₂OH)', category: 'Disolventes · Polares próticos', smiles: 'OCC(F)(F)F', meta: 'b.p. 74 °C · ε 27.7' },
  { name: 'HFIP', category: 'Disolventes · Polares próticos', smiles: 'OC(C(F)(F)F)C(F)(F)F', meta: 'b.p. 59 °C · ε 16.7' },

  // Disolventes · Polares apróticos
  { name: 'DMSO', category: 'Disolventes · Polares apróticos', smiles: 'CS(=O)C', meta: 'b.p. 189 °C · ε 46.7' },
  { name: 'DMF', category: 'Disolventes · Polares apróticos', smiles: 'CN(C)C=O', meta: 'b.p. 153 °C · ε 36.7' },
  { name: 'DMAc', category: 'Disolventes · Polares apróticos', smiles: 'CC(=O)N(C)C', meta: 'b.p. 165 °C · ε 37.8' },
  { name: 'Acetonitrilo (MeCN)', category: 'Disolventes · Polares apróticos', smiles: 'CC#N', meta: 'b.p. 82 °C · ε 37.5' },
  { name: 'Acetona', category: 'Disolventes · Polares apróticos', smiles: 'CC(=O)C', meta: 'b.p. 56 °C · ε 20.7' },
  { name: 'THF', category: 'Disolventes · Polares apróticos', smiles: 'C1CCOC1', meta: 'b.p. 66 °C · ε 7.6' },
  { name: '2-MeTHF', category: 'Disolventes · Polares apróticos', smiles: 'CC1CCCO1', meta: 'b.p. 80 °C · ε 7.0' },
  { name: 'EtOAc', category: 'Disolventes · Polares apróticos', smiles: 'CCOC(=O)C', meta: 'b.p. 77 °C · ε 6.0' },
  { name: 'DCM (CH₂Cl₂)', category: 'Disolventes · Polares apróticos', smiles: 'ClCCl', meta: 'b.p. 40 °C · ε 8.9' },
  { name: 'CHCl₃', category: 'Disolventes · Polares apróticos', smiles: 'ClC(Cl)Cl', meta: 'b.p. 61 °C · ε 4.8' },
  { name: 'Piridina', category: 'Disolventes · Polares apróticos', smiles: 'c1ccncc1', meta: 'b.p. 115 °C · ε 12.4' },
  { name: '1,4-Dioxano', category: 'Disolventes · Polares apróticos', smiles: 'C1COCCO1', meta: 'b.p. 101 °C · ε 2.2' },
  { name: 'NMP', category: 'Disolventes · Polares apróticos', smiles: 'CN1CCCC1=O', meta: 'b.p. 202 °C · ε 32.2' },
  { name: 'Sulfolano', category: 'Disolventes · Polares apróticos', smiles: 'O=S1(=O)CCCC1', meta: 'b.p. 285 °C · ε 43.3' },
  { name: 'Nitrometano (MeNO₂)', category: 'Disolventes · Polares apróticos', smiles: 'C[N+](=O)[O-]', meta: 'b.p. 101 °C · ε 35.9' },
  { name: 'Et₂O', category: 'Disolventes · Polares apróticos', smiles: 'CCOCC', meta: 'b.p. 35 °C · ε 4.3' },
  { name: 'MTBE', category: 'Disolventes · Polares apróticos', smiles: 'COC(C)(C)C', meta: 'b.p. 55 °C · ε 2.6' },
  { name: 'DME', category: 'Disolventes · Polares apróticos', smiles: 'COCCOC', meta: 'b.p. 85 °C · ε 7.2' },

  // Disolventes · Apolares
  { name: 'Pentano', category: 'Disolventes · Apolares', smiles: 'CCCCC', meta: 'b.p. 36 °C · ε 1.8' },
  { name: 'Hexano', category: 'Disolventes · Apolares', smiles: 'CCCCCC', meta: 'b.p. 69 °C · ε 1.9' },
  { name: 'Heptano', category: 'Disolventes · Apolares', smiles: 'CCCCCCC', meta: 'b.p. 98 °C · ε 1.9' },
  { name: 'Ciclohexano', category: 'Disolventes · Apolares', smiles: 'C1CCCCC1', meta: 'b.p. 81 °C · ε 2.0' },
  { name: 'Benceno', category: 'Disolventes · Apolares', smiles: 'c1ccccc1', meta: 'b.p. 80 °C · ε 2.3' },
  { name: 'Tolueno', category: 'Disolventes · Apolares', smiles: 'Cc1ccccc1', meta: 'b.p. 111 °C · ε 2.4' },
  { name: 'p-Xileno', category: 'Disolventes · Apolares', smiles: 'Cc1ccc(C)cc1', meta: 'b.p. 138 °C · ε 2.3' },
  { name: 'CCl₄', category: 'Disolventes · Apolares', smiles: 'ClC(Cl)(Cl)Cl', meta: 'b.p. 77 °C · ε 2.2' },
  { name: 'CS₂', category: 'Disolventes · Apolares', smiles: 'S=C=S', meta: 'b.p. 46 °C · ε 2.6' },
];

const smilesTemplateCache = new Map<string, {
  atoms: Array<{ dx: number; dy: number; element: string; charge?: number }>;
  bonds: Array<[number, number, string]>;
}>();

/**
 * Generates oriented, bond-length-normalized 2D atoms & bonds for any SMILES
 * ring/scaffold template, centered at `center` and rotated by `angleDeg`.
 */
export function buildTemplateFromSmiles(
  smiles: string,
  center: { x: number; y: number },
  bondLength = 54,
  angleDeg = 0,
): { atoms: Atom[]; bonds: Bond[] } | null {
  try {
    let cached = smilesTemplateCache.get(smiles);
    if (!cached) {
      const mol = OCL.Molecule.fromSmiles(smiles) as unknown as OclMolLike;
      mol.inventCoordinates({ keepHydrogens: false, seed: 1 });
      const count = mol.getAllAtoms();
      const bCount = mol.getAllBonds();
      if (count < 1) return null;

      const rawPts = Array.from({ length: count }, (_, i) => ({
        x: mol.getAtomX(i),
        y: -mol.getAtomY(i),
      }));
      const rawBonds: Array<[number, number, number]> = [];
      const lens: number[] = [];
      for (let i = 0; i < bCount; i += 1) {
        const a = mol.getBondAtom(0, i);
        const b = mol.getBondAtom(1, i);
        const order = mol.getBondOrder(i);
        rawBonds.push([a, b, order]);
        const d = Math.hypot(rawPts[b].x - rawPts[a].x, rawPts[b].y - rawPts[a].y);
        if (d > 1e-4) lens.push(d);
      }
      const meanLen = lens.length ? lens.reduce((s, l) => s + l, 0) / lens.length : 1;
      const cx = rawPts.reduce((s, p) => s + p.x, 0) / count;
      const cy = rawPts.reduce((s, p) => s + p.y, 0) / count;
      const kinds: Record<number, string> = { 1: 'single', 2: 'double', 3: 'triple', 4: 'aromatic' };
      const used = new Set<number>();
      const normBonds: Array<[number, number, string]> = rawBonds.map(([a, b, order]) => {
        let kind = kinds[order] ?? 'single';
        if (kind === 'aromatic') {
          if (!used.has(a) && !used.has(b)) { kind = 'double'; used.add(a); used.add(b); }
          else kind = 'single';
        }
        return [a, b, kind];
      });
      cached = {
        atoms: rawPts.map((pt, i) => {
          const charge = mol.getAtomCharge(i);
          return {
            dx: (pt.x - cx) / meanLen,
            dy: (pt.y - cy) / meanLen,
            element: mol.getAtomLabel(i) || 'C',
            ...(charge ? { charge } : {}),
          };
        }),
        bonds: normBonds,
      };
      smilesTemplateCache.set(smiles, cached);
    }

    const rad = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(rad), sin = Math.sin(rad);
    const atoms: Atom[] = cached.atoms.map((a, i) => {
      const sx = a.dx * bondLength;
      const sy = a.dy * bondLength;
      return {
        id: `tpl_${i}_${Math.random().toString(36).slice(2, 6)}`,
        x: center.x + sx * cos - sy * sin,
        y: center.y + sx * sin + sy * cos,
        element: a.element,
        ...(a.charge ? { charge: a.charge } : {}),
      };
    });
    const bonds: Bond[] = cached.bonds.map(([a, b, kind], i) => ({
      id: `tplb_${i}_${Math.random().toString(36).slice(2, 6)}`,
      a: atoms[a].id,
      b: atoms[b].id,
      kind,
    }));
    return { atoms, bonds };
  } catch {
    return null;
  }
}

export function normalizeGroupKey(raw: string): string {
  const subToAscii: Record<string, string> = {
    '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4',
    '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
  };
  return raw.replace(/^[–—-]\s*/, '').replace(/[₀-₉]/g, (c) => subToAscii[c] ?? c).trim();
}

type OclMolLike = {
  inventCoordinates(opts?: object): void;
  getAllAtoms(): number;
  getAtomX(i: number): number;
  getAtomY(i: number): number;
  getAtomLabel(i: number): string;
  getAtomCharge(i: number): number;
  getAllBonds(): number;
  getBondAtom(idx: number, bond: number): number;
  getBondOrder(bond: number): number;
};

/**
 * Builds an oriented 2D substructure for a functional group using `[Xe]` as an
 * unambiguous attachment-point marker so the bond always connects to the exact
 * right atom (C for COOH, O for OMe, N for NO2, S for Ts, B for Bpin, etc.)
 * and rotates the expanded group cleanly away from the parent atom.
 */
export function buildExpandedGroupSubstructure(
  groupKey: string,
  anchor: { x: number; y: number },
  parentPos: { x: number; y: number } | null,
  bondLength = 54,
  idPrefix = 'exp',
): { atoms: Atom[]; bonds: Bond[]; rootId: string } | null {
  const grp = GROUP_DEFINITIONS[groupKey];
  if (!grp) return null;
  try {
    const mol = OCL.Molecule.fromSmiles(`[Xe]${grp.smiles}`) as unknown as OclMolLike;
    mol.inventCoordinates({ keepHydrogens: false, seed: 1 });
    const count = mol.getAllAtoms();
    const bCount = mol.getAllBonds();
    if (count < 2) return null;

    // Locate the Xe dummy atom and its unique neighbor (the true attachment atom)
    let xeIdx = -1;
    for (let i = 0; i < count; i += 1) {
      if (mol.getAtomLabel(i) === 'Xe') { xeIdx = i; break; }
    }
    if (xeIdx === -1) return null;

    let attachIdx = -1;
    for (let i = 0; i < bCount; i += 1) {
      const a = mol.getBondAtom(0, i);
      const b = mol.getBondAtom(1, i);
      if (a === xeIdx) { attachIdx = b; break; }
      if (b === xeIdx) { attachIdx = a; break; }
    }
    if (attachIdx === -1) return null;

    // Raw OCL coordinates (invert Y for SVG canvas)
    const rawPts = Array.from({ length: count }, (_, i) => ({
      x: mol.getAtomX(i),
      y: -mol.getAtomY(i),
    }));

    // Scale to match canvas bondLength
    const xeToAttach = Math.hypot(
      rawPts[attachIdx].x - rawPts[xeIdx].x,
      rawPts[attachIdx].y - rawPts[xeIdx].y,
    ) || 1;
    const scale = bondLength / xeToAttach;

    // Compute rotation so (xe -> attach) aligns with (parentPos -> anchor)
    const srcAngle = Math.atan2(
      rawPts[attachIdx].y - rawPts[xeIdx].y,
      rawPts[attachIdx].x - rawPts[xeIdx].x,
    );
    const dstAngle = parentPos
      ? Math.atan2(anchor.y - parentPos.y, anchor.x - parentPos.x)
      : 0;
    const rot = dstAngle - srcAngle;
    const cos = Math.cos(rot), sin = Math.sin(rot);

    const idxToId = new Map<number, string>();
    const atoms: Atom[] = [];
    for (let i = 0; i < count; i += 1) {
      if (i === xeIdx) continue;
      const nid = `${idPrefix}_${i}_${Math.random().toString(36).slice(2, 6)}`;
      idxToId.set(i, nid);
      const dx = (rawPts[i].x - rawPts[attachIdx].x) * scale;
      const dy = (rawPts[i].y - rawPts[attachIdx].y) * scale;
      const charge = mol.getAtomCharge(i);
      atoms.push({
        id: nid,
        x: anchor.x + dx * cos - dy * sin,
        y: anchor.y + dx * sin + dy * cos,
        element: mol.getAtomLabel(i) || 'C',
        ...(charge ? { charge } : {}),
      });
    }

    const kinds: Record<number, string> = { 1: 'single', 2: 'double', 3: 'triple', 4: 'aromatic' };
    const bonds: Bond[] = [];
    for (let i = 0; i < bCount; i += 1) {
      const a = mol.getBondAtom(0, i);
      const b = mol.getBondAtom(1, i);
      if (a === xeIdx || b === xeIdx) continue;
      const idA = idxToId.get(a);
      const idB = idxToId.get(b);
      if (!idA || !idB) continue;
      bonds.push({
        id: `${idPrefix}b_${i}_${Math.random().toString(36).slice(2, 6)}`,
        a: idA,
        b: idB,
        kind: kinds[mol.getBondOrder(i)] ?? 'single',
      });
    }

    // Kekulize any aromatic bonds in the expanded substructure (e.g. Ph, Ts, Bz)
    const used = new Set<string>();
    bonds.forEach((bond) => {
      if (bond.kind !== 'aromatic') return;
      if (!used.has(bond.a) && !used.has(bond.b)) {
        bond.kind = 'double';
        used.add(bond.a);
        used.add(bond.b);
      } else {
        bond.kind = 'single';
      }
    });

    const rootId = idxToId.get(attachIdx);
    if (!rootId) return null;
    return { atoms, bonds, rootId };
  } catch {
    return null;
  }
}

/**
 * Expands superatom/abbreviated group labels (NO2, Boc, Ph, CF3, COOH, OMe...)
 * into real atoms & bonds with exact attachment connectivity so OpenChemLib
 * computes accurate SMILES, MW, 3D conformers, and Gaussian/ORCA inputs.
 */
export function expandSuperatomsForEngine(drawing: Drawing): Drawing {
  let atoms = [...drawing.atoms];
  let bonds = [...drawing.bonds];
  let changed = false;

  for (const atom of drawing.atoms) {
    if (atom.element in ATOMIC_NUMBERS) continue;
    const key = normalizeGroupKey(atom.element);
    if (!GROUP_DEFINITIONS[key]) continue;
    const parentBond = bonds.find((b) => b.a === atom.id || b.b === atom.id);
    const parentId = parentBond ? (parentBond.a === atom.id ? parentBond.b : parentBond.a) : null;
    const parentAtom = parentId ? atoms.find((a) => a.id === parentId) ?? null : null;
    const sub = buildExpandedGroupSubstructure(key, atom, parentAtom, 54, `exp_${atom.id}`);
    if (!sub) continue;
    changed = true;
    atoms = [...atoms.filter((a) => a.id !== atom.id), ...sub.atoms];
    bonds = [
      ...bonds.map((b) => ({
        ...b,
        a: b.a === atom.id ? sub.rootId : b.a,
        b: b.b === atom.id ? sub.rootId : b.b,
      })),
      ...sub.bonds,
    ];
  }
  return changed ? { atoms, bonds, notes: drawing.notes } : drawing;
}

export function calcElementalAnalysis(counts: Record<string, number>): {
  text: string;
  entries: Array<{ element: string; percent: number }>;
} {
  let total = 0;
  for (const [el, n] of Object.entries(counts)) {
    if (n > 0) total += (STANDARD_ATOMIC_WEIGHT[el] ?? 0) * n;
  }
  if (total <= 0) return { text: '—', entries: [] };
  const order = ['C', 'H', ...Object.keys(counts).filter((e) => e !== 'C' && e !== 'H').sort()];
  const entries = order
    .filter((el) => (counts[el] ?? 0) > 0 && STANDARD_ATOMIC_WEIGHT[el])
    .map((el) => ({
      element: el,
      percent: ((STANDARD_ATOMIC_WEIGHT[el] * counts[el]) / total) * 100,
    }));
  const text = entries.map((e) => `${e.element}, ${e.percent.toFixed(2)}%`).join('; ');
  return { text, entries };
}

export function calcPhysChemProperties(molecule: object | null): {
  cLogP?: number;
  tpsa?: number;
  hbd?: number;
  hba?: number;
  rotatableBonds?: number;
} {
  if (!molecule) return {};
  try {
    const MP = Reflect.get(OCL, 'MoleculeProperties');
    if (typeof MP !== 'function') return {};
    const props = new (MP as new (m: object) => Record<string, unknown>)(molecule);
    const num = (key: string) => {
      const v = Reflect.get(props, key);
      return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
    };
    return {
      cLogP: num('logP'),
      tpsa: num('polarSurfaceArea'),
      hbd: num('donorCount'),
      hba: num('acceptorCount'),
      rotatableBonds: num('rotatableBondCount'),
    };
  } catch {
    return {};
  }
}

export function calcDefaultMultiplicity(atoms3D: Atom3D[], totalCharge = 0): number {
  const totalElectrons = atoms3D.reduce((sum, a) => sum + (ATOMIC_NUMBERS[a.element] ?? 6), 0) - totalCharge;
  return totalElectrons % 2 === 0 ? 1 : 2;
}

/**
 * Converts 3D Cartesian coordinates into a chemically-connected Internal
 * Coordinates Z-Matrix (bond length Å, bond angle °, signed dihedral °)
 * using BFS over inferred covalent bonds to keep reference atoms bonded.
 */
export function buildZMatrix(atoms3D: Atom3D[]): string {
  const n = atoms3D.length;
  if (n === 0) return '';

  // Infer covalent adjacency
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const a = atoms3D[i], b = atoms3D[j];
      const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      const rSum = (COVALENT_RADII[a.element] ?? 0.77) + (COVALENT_RADII[b.element] ?? 0.77);
      if (d > 0.35 && d <= rSum + 0.42) {
        adj[i].push(j);
        adj[j].push(i);
      }
    }
  }

  // BFS ordering starting from first heavy atom
  const visited = new Set<number>();
  const order: number[] = [];
  const parentOf = new Map<number, number>();
  const startCandidates = [
    ...atoms3D.map((a, i) => ({ a, i })).filter((x) => x.a.element !== 'H').map((x) => x.i),
    ...atoms3D.map((_, i) => i),
  ];
  for (const start of startCandidates) {
    if (visited.has(start)) continue;
    const queue = [start];
    visited.add(start);
    while (queue.length) {
      const cur = queue.shift()!;
      order.push(cur);
      // Visit heavy neighbors before H for cleaner Z-matrix backbone
      const neighbors = [...adj[cur]].sort((u, v) => (atoms3D[u].element === 'H' ? 1 : 0) - (atoms3D[v].element === 'H' ? 1 : 0));
      for (const nb of neighbors) {
        if (!visited.has(nb)) {
          visited.add(nb);
          parentOf.set(nb, cur);
          queue.push(nb);
        }
      }
    }
  }

  const posInOrder = new Map<number, number>();
  order.forEach((origIdx, zIdx) => posInOrder.set(origIdx, zIdx));

  const sub = (a: Atom3D, b: Atom3D): [number, number, number] => [a.x - b.x, a.y - b.y, a.z - b.z];
  const dot = (u: [number, number, number], v: [number, number, number]) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const cross = (u: [number, number, number], v: [number, number, number]): [number, number, number] => [
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0],
  ];
  const norm = (u: [number, number, number]) => Math.hypot(u[0], u[1], u[2]) || 1e-12;

  const dist = (i: number, j: number) => norm(sub(atoms3D[i], atoms3D[j]));
  const angleDeg = (i: number, j: number, k: number) => {
    const v1 = sub(atoms3D[i], atoms3D[j]);
    const v2 = sub(atoms3D[k], atoms3D[j]);
    const cos = Math.max(-1, Math.min(1, dot(v1, v2) / (norm(v1) * norm(v2))));
    return (Math.acos(cos) * 180) / Math.PI;
  };
  const dihedralDeg = (i: number, j: number, k: number, l: number) => {
    const b0 = sub(atoms3D[i], atoms3D[j]);
    const b1 = sub(atoms3D[k], atoms3D[j]);
    const b2 = sub(atoms3D[l], atoms3D[k]);
    const b1n = norm(b1);
    const b1u: [number, number, number] = [b1[0] / b1n, b1[1] / b1n, b1[2] / b1n];
    const v: [number, number, number] = [
      b0[0] - dot(b0, b1u) * b1u[0],
      b0[1] - dot(b0, b1u) * b1u[1],
      b0[2] - dot(b0, b1u) * b1u[2],
    ];
    const w: [number, number, number] = [
      b2[0] - dot(b2, b1u) * b1u[0],
      b2[1] - dot(b2, b1u) * b1u[1],
      b2[2] - dot(b2, b1u) * b1u[2],
    ];
    const x = dot(v, w);
    const y = dot(cross(b1u, v), w);
    return (Math.atan2(y, x) * 180) / Math.PI;
  };

  const lines: string[] = [];
  for (let zi = 0; zi < order.length; zi += 1) {
    const cur = order[zi];
    const el = atoms3D[cur].element.padEnd(2);
    if (zi === 0) {
      lines.push(el.trim());
      continue;
    }

    // Reference atom 1: bonded parent if already placed, else nearest previous atom
    let rOrig = parentOf.get(cur);
    if (rOrig === undefined || (posInOrder.get(rOrig) ?? Infinity) >= zi) {
      rOrig = order.slice(0, zi).sort((a, b) => dist(cur, a) - dist(cur, b))[0];
    }
    const rIdx = posInOrder.get(rOrig)! + 1;
    const rVal = dist(cur, rOrig).toFixed(6).padStart(10);
    if (zi === 1) {
      lines.push(`${el} ${String(rIdx).padStart(3)} ${rVal}`);
      continue;
    }

    // Reference atom 2: previous neighbor of rOrig, else any previous != rOrig
    const prevList = order.slice(0, zi).filter((x) => x !== rOrig);
    const rNeighbors = adj[rOrig].filter((x) => x !== cur && (posInOrder.get(x) ?? Infinity) < zi);
    const aOrig = rNeighbors[0] ?? prevList[prevList.length - 1];
    const aIdx = posInOrder.get(aOrig)! + 1;
    const aVal = angleDeg(cur, rOrig, aOrig).toFixed(2).padStart(8);
    if (zi === 2) {
      lines.push(`${el} ${String(rIdx).padStart(3)} ${rVal} ${String(aIdx).padStart(3)} ${aVal}`);
      continue;
    }

    // Reference atom 3: previous neighbor of aOrig or rOrig (prefer non-collinear)
    const dCandidates = [
      ...adj[aOrig].filter((x) => x !== cur && x !== rOrig && (posInOrder.get(x) ?? Infinity) < zi),
      ...adj[rOrig].filter((x) => x !== cur && x !== aOrig && (posInOrder.get(x) ?? Infinity) < zi),
      ...prevList.filter((x) => x !== aOrig),
    ];
    const dOrig = dCandidates.find((x) => {
      const ang = angleDeg(rOrig!, aOrig, x);
      return ang > 5 && ang < 175;
    }) ?? dCandidates[0];
    const dIdx = posInOrder.get(dOrig)! + 1;
    const dVal = dihedralDeg(cur, rOrig, aOrig, dOrig).toFixed(2).padStart(8);
    lines.push(`${el} ${String(rIdx).padStart(3)} ${rVal} ${String(aIdx).padStart(3)} ${aVal} ${String(dIdx).padStart(3)} ${dVal}`);
  }
  return `${lines.join('\n')}\n`;
}

export function buildGaussianCom(atoms3D: Atom3D[], totalCharge = 0, title = 'Radicraft 3D'): string {
  const multiplicity = calcDefaultMultiplicity(atoms3D, totalCharge);
  const coords = atoms3D
    .map((a) => ` ${a.element.padEnd(2)}  ${a.x.toFixed(6).padStart(12)}  ${a.y.toFixed(6).padStart(12)}  ${a.z.toFixed(6).padStart(12)}`)
    .join('\n');
  return `%nprocshared=8\n%mem=16GB\n#p B3LYP/6-311G(d,p) EmpiricalDispersion=GD3BJ Opt Freq\n\n${title}\n\n${totalCharge} ${multiplicity}\n${coords}\n\n`;
}

// Convert 3D coordinates + elements to a MOL V2000 string by inferring covalent bonds
export function coords3DToMolfile(atoms3D: Atom3D[]): string {
  const heavyIndices: number[] = [];
  atoms3D.forEach((a, idx) => {
    if (a.element !== 'H') heavyIndices.push(idx);
  });
  const keepIndices = heavyIndices.length > 0 ? heavyIndices : atoms3D.map((_, i) => i);
  const kept = keepIndices.map((i) => atoms3D[i]);
  const bonds: Array<[number, number, number]> = [];
  for (let i = 0; i < kept.length; i += 1) {
    for (let j = i + 1; j < kept.length; j += 1) {
      const a = kept[i], b = kept[j];
      const dist = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      const rSum = (COVALENT_RADII[a.element] ?? 0.77) + (COVALENT_RADII[b.element] ?? 0.77);
      if (dist > 0.4 && dist <= rSum + 0.42) {
        let order = 1;
        const pair = [a.element, b.element].sort().join('-');
        if (pair === 'C-C' && dist < 1.24) order = 3;
        else if (pair === 'C-N' && dist < 1.20) order = 3;
        else if (pair === 'C-O' && dist < 1.27) order = 2;
        else if (pair === 'C-C' && dist < 1.38) order = 2;
        else if (pair === 'C-N' && dist < 1.34) order = 2;
        else if (pair === 'N-O' && dist < 1.28) order = 2;
        else if (pair === 'O-S' && dist < 1.50) order = 2;
        bonds.push([i + 1, j + 1, order]);
      }
    }
  }
  const lines = [
    'Imported 3D',
    '  Radicraft Open-Source',
    '',
    `${String(kept.length).padStart(3)}${String(bonds.length).padStart(3)}  0  0  0  0            999 V2000`,
  ];
  kept.forEach((a) => {
    lines.push(
      `${a.x.toFixed(4).padStart(10)}${a.y.toFixed(4).padStart(10)}${a.z.toFixed(4).padStart(10)} ${a.element.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`,
    );
  });
  bonds.forEach(([i, j, order]) => {
    lines.push(`${String(i).padStart(3)}${String(j).padStart(3)}${String(order).padStart(3)}  0  0  0  0`);
  });
  return `${lines.join('\n')}\nM  END\n`;
}

export function parseXyzTo3D(xyzText: string): Atom3D[] {
  const lines = xyzText.trim().split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 3) throw new Error('Archivo XYZ demasiado corto.');
  const declared = parseInt(lines[0], 10);
  const startIdx = Number.isInteger(declared) ? 2 : 0;
  const atoms3D: Atom3D[] = [];
  for (let i = startIdx; i < lines.length; i += 1) {
    const parts = lines[i].split(/\s+/);
    if (parts.length < 4) continue;
    const el = parts[0].replace(/[^A-Za-z]/g, '');
    const x = parseFloat(parts[1]), y = parseFloat(parts[2]), z = parseFloat(parts[3]);
    if (el && Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
      atoms3D.push({ element: el.charAt(0).toUpperCase() + el.slice(1).toLowerCase(), x, y, z });
    }
  }
  if (!atoms3D.length) throw new Error('No se encontraron coordenadas atómicas en el XYZ.');
  return atoms3D;
}

export function parseXyzToMolfile(xyzText: string): string {
  return coords3DToMolfile(parseXyzTo3D(xyzText));
}

/**
 * Extracts the final Cartesian geometry from a Gaussian (.log/.out/.com/.gjf)
 * or ORCA (.out/.inp) file.
 */
export function parseCompChemOutputTo3D(text: string): Atom3D[] {
  const lines = text.split(/\r?\n/);

  // 1. Try ORCA output: last "CARTESIAN COORDINATES (ANGSTROEM)" block
  let lastOrcaBlock: Atom3D[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].includes('CARTESIAN COORDINATES (ANGSTROEM)')) {
      const block: Atom3D[] = [];
      let j = i + 2;
      while (j < lines.length) {
        const row = lines[j].trim();
        if (!row || row.startsWith('-')) break;
        const parts = row.split(/\s+/);
        if (parts.length >= 4) {
          const el = parts[0].replace(/[^A-Za-z]/g, '');
          const x = parseFloat(parts[1]), y = parseFloat(parts[2]), z = parseFloat(parts[3]);
          if (el && Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
            block.push({ element: el, x, y, z });
          }
        }
        j += 1;
      }
      if (block.length) lastOrcaBlock = block;
    }
  }
  if (lastOrcaBlock.length) return lastOrcaBlock;

  // 2. Try Gaussian output: last "Standard orientation:" or "Input orientation:"
  let lastGaussBlock: Atom3D[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].includes('Standard orientation:') || lines[i].includes('Input orientation:')) {
      const block: Atom3D[] = [];
      let j = i + 5;
      while (j < lines.length) {
        const row = lines[j].trim();
        if (!row || row.startsWith('---')) break;
        const parts = row.split(/\s+/);
        if (parts.length >= 6) {
          const zNum = parseInt(parts[1], 10);
          const x = parseFloat(parts[3]), y = parseFloat(parts[4]), z = parseFloat(parts[5]);
          const el = Z_TO_ELEMENT[zNum];
          if (el && Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
            block.push({ element: el, x, y, z });
          }
        }
        j += 1;
      }
      if (block.length) lastGaussBlock = block;
    }
  }
  if (lastGaussBlock.length) return lastGaussBlock;

  // 3. Fallback: Gaussian .com/.gjf or ORCA .inp coordinate lines
  const fallback: Atom3D[] = [];
  for (const raw of lines) {
    const parts = raw.trim().split(/\s+/);
    if (parts.length === 4 && /^[A-Z][a-z]?$/.test(parts[0])) {
      const x = parseFloat(parts[1]), y = parseFloat(parts[2]), z = parseFloat(parts[3]);
      if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
        fallback.push({ element: parts[0], x, y, z });
      }
    }
  }
  if (fallback.length) return fallback;
  throw new Error('No se encontraron coordenadas 3D en el archivo de Gaussian/ORCA.');
}

export function parsePdbToMolfile(pdbText: string): string {
  const atoms3D: Atom3D[] = [];
  for (const line of pdbText.split(/\r?\n/)) {
    if (!line.startsWith('ATOM  ') && !line.startsWith('HETATM')) continue;
    const x = parseFloat(line.slice(30, 38).trim());
    const y = parseFloat(line.slice(38, 46).trim());
    const z = parseFloat(line.slice(46, 54).trim());
    const rawEl = (line.slice(76, 78).trim() || line.slice(12, 16).trim()).replace(/[^A-Za-z]/g, '');
    const el = rawEl ? rawEl.charAt(0).toUpperCase() + rawEl.slice(1, 2).toLowerCase() : 'C';
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
      atoms3D.push({ element: el in ATOMIC_NUMBERS ? el : el.charAt(0), x, y, z });
    }
  }
  if (!atoms3D.length) throw new Error('No se encontraron átomos en el archivo PDB.');
  return coords3DToMolfile(atoms3D);
}

export function parseSdfMulti(sdfText: string): string[] {
  return sdfText
    .split(/\$\$\$\$/)
    .map((block) => block.trim())
    .filter((block) => block.includes('V2000') || block.includes('M  END'));
}

export type ImportKind = 'mol' | 'inchi' | 'inchikey' | 'cas' | 'cid' | 'smiles' | 'name';

export function detectImportKind(raw: string): ImportKind {
  const text = raw.trim();
  if (text.includes('V2000') || text.includes('M  END')) return 'mol';
  if (/^InChI=/i.test(text)) return 'inchi';
  if (/^[A-Z]{14}-[A-Z]{10}-[A-Z]$/.test(text)) return 'inchikey';
  if (/^\d{2,7}-\d{2}-\d$/.test(text)) return 'cas';
  if (/^(?:CID[:\s]*)?\d{1,10}$/i.test(text)) return 'cid';
  // Heuristic for SMILES vs compound name: no spaces and contains SMILES syntax or valid OCL SMILES
  if (!/\s/.test(text) && /[=#()\[\]1-9@\\/]/.test(text)) {
    try {
      const m = OCL.Molecule.fromSmiles(text) as unknown as OclMolLike;
      if (m.getAllAtoms() > 0) return 'smiles';
    } catch { /* fall through to name */ }
  }
  return 'name';
}

function cleanCifNumber(token: string): number {
  return parseFloat(token.replace(/\([^)]*\)/g, ''));
}

export function parseCifToMolfile(cifText: string): string {
  const lines = cifText.split(/\r?\n/);
  let a = 10, b = 10, c = 10, alpha = 90, beta = 90, gamma = 90;
  for (const raw of lines) {
    const line = raw.trim();
    const m = line.match(/^(_cell_length_[abc]|_cell_angle_(?:alpha|beta|gamma))\s+(\S+)/);
    if (m) {
      const val = cleanCifNumber(m[2]);
      if (Number.isFinite(val)) {
        if (m[1] === '_cell_length_a') a = val;
        if (m[1] === '_cell_length_b') b = val;
        if (m[1] === '_cell_length_c') c = val;
        if (m[1] === '_cell_angle_alpha') alpha = val;
        if (m[1] === '_cell_angle_beta') beta = val;
        if (m[1] === '_cell_angle_gamma') gamma = val;
      }
    }
  }
  const ar = (alpha * Math.PI) / 180, br = (beta * Math.PI) / 180, gr = (gamma * Math.PI) / 180;
  const cosA = Math.cos(ar), cosB = Math.cos(br), cosG = Math.cos(gr), sinG = Math.sin(gr) || 1;
  const volFactor = Math.sqrt(Math.max(1e-6, 1 - cosA * cosA - cosB * cosB - cosG * cosG + 2 * cosA * cosB * cosG));

  const atoms3D: Atom3D[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].trim() !== 'loop_') continue;
    const cols: string[] = [];
    let j = i + 1;
    while (j < lines.length && lines[j].trim().startsWith('_')) {
      cols.push(lines[j].trim());
      j += 1;
    }
    const ix = cols.indexOf('_atom_site_fract_x');
    const iy = cols.indexOf('_atom_site_fract_y');
    const iz = cols.indexOf('_atom_site_fract_z');
    if (ix === -1 || iy === -1 || iz === -1) continue;
    const itype = cols.indexOf('_atom_site_type_symbol');
    const ilabel = cols.indexOf('_atom_site_label');
    while (j < lines.length) {
      const row = lines[j].trim();
      if (!row || row.startsWith('loop_') || row.startsWith('_') || row.startsWith('data_') || row.startsWith('#')) break;
      const parts = row.split(/\s+/);
      if (parts.length > Math.max(ix, iy, iz)) {
        const rawEl = parts[itype !== -1 ? itype : ilabel] ?? 'C';
        const elMatch = rawEl.match(/^([A-Z][a-z]?)/);
        const fx = cleanCifNumber(parts[ix]), fy = cleanCifNumber(parts[iy]), fz = cleanCifNumber(parts[iz]);
        if (elMatch && Number.isFinite(fx) && Number.isFinite(fy) && Number.isFinite(fz)) {
          const x = a * fx + b * cosG * fy + c * cosB * fz;
          const y = b * sinG * fy + (c * (cosA - cosB * cosG) / sinG) * fz;
          const z = (c * volFactor / sinG) * fz;
          atoms3D.push({ element: elMatch[1], x, y, z });
        }
      }
      j += 1;
    }
    if (atoms3D.length) break;
  }
  if (!atoms3D.length) throw new Error('No se encontraron sitios atómicos fraccionarios en el CIF.');
  return coords3DToMolfile(atoms3D);
}

// ChemDraw CDXML export and import
export function exportCdxml(drawing: Drawing): string {
  const idMap = new Map<string, number>();
  let nextId = 10;
  drawing.atoms.forEach((a) => { idMap.set(a.id, nextId); nextId += 1; });
  const scale = 14.4 / 54; // ACS 1996 14.4 pt bond length
  const nodesXml = drawing.atoms.map((a) => {
    const cid = idMap.get(a.id)!;
    const x = (a.x * scale).toFixed(2), y = (a.y * scale).toFixed(2);
    const z = ATOMIC_NUMBERS[a.element];
    const elAttr = a.element !== 'C' && z ? ` Element="${z}"` : '';
    const chargeAttr = a.charge ? ` Charge="${a.charge}"` : '';
    const labelXml = a.element !== 'C'
      ? `<t p="${x} ${y}" Justification="Center"><s font="3" size="10" face="96">${a.element.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</s></t>`
      : '';
    return `      <n id="${cid}" p="${x} ${y}"${elAttr}${chargeAttr}>${labelXml}</n>`;
  }).join('\n');
  const bondsXml = drawing.bonds.map((b) => {
    const bid = nextId; nextId += 1;
    const begin = idMap.get(b.a), end = idMap.get(b.b);
    if (!begin || !end) return '';
    const orderAttr = b.kind === 'double' ? ' Order="2"' : b.kind === 'triple' ? ' Order="3"' : b.kind === 'aromatic' ? ' Order="1.5"' : '';
    const dispAttr = b.kind === 'wedge' ? ' Display="WedgeBegin"' : b.kind === 'hash' ? ' Display="WedgedHashBegin"' : b.kind === 'wavy' ? ' Display="Wavy"' : '';
    return `      <b id="${bid}" B="${begin}" E="${end}"${orderAttr}${dispAttr}/>`;
  }).filter(Boolean).join('\n');
  const textsXml = drawing.notes
    .filter((n) => n.kind === 'text' && n.text)
    .map((n) => {
      const tid = nextId; nextId += 1;
      const x = (n.x * scale).toFixed(2), y = (n.y * scale).toFixed(2);
      const safe = (n.text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
      return `    <t id="${tid}" p="${x} ${y}"><s font="3" size="10">${safe}</s></t>`;
    }).join('\n');

  return `<?xml version="1.0" encoding="UTF-8" ?>
<!DOCTYPE CDXML SYSTEM "http://www.cambridgesoft.com/xml/cdxml.dtd" >
<CDXML CreationProgram="Radicraft" BondLength="14.40" LineWidth="0.60">
  <page id="1" BoundingBox="0 0 540 720">
    <fragment id="2">
${nodesXml}
${bondsXml}
    </fragment>
${textsXml}
  </page>
</CDXML>
`;
}

export function parseCdxml(xmlText: string): Drawing {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('Archivo CDXML inválido.');
  const scale = 54 / 14.4;
  const rawNodes = Array.from(doc.querySelectorAll('n'));
  if (!rawNodes.length) throw new Error('No se encontraron átomos en el archivo CDXML.');
  const idMap = new Map<string, string>();
  const coords = rawNodes.map((n) => {
    const [xs, ys] = (n.getAttribute('p') ?? '0 0').trim().split(/\s+/);
    return { x: parseFloat(xs) || 0, y: parseFloat(ys) || 0 };
  });
  const cx = coords.reduce((s, p) => s + p.x, 0) / coords.length;
  const cy = coords.reduce((s, p) => s + p.y, 0) / coords.length;
  const atoms: Atom[] = rawNodes.map((n, i) => {
    const cid = n.getAttribute('id') ?? String(i);
    const nid = `cdx_${i}_${Math.random().toString(36).slice(2, 6)}`;
    idMap.set(cid, nid);
    const z = parseInt(n.getAttribute('Element') ?? '', 10);
    const textEl = n.querySelector('t')?.textContent?.trim();
    const element = Number.isInteger(z) && Z_TO_ELEMENT[z] ? Z_TO_ELEMENT[z] : textEl || 'C';
    const charge = parseInt(n.getAttribute('Charge') ?? '0', 10) || undefined;
    return {
      id: nid,
      x: 450 + (coords[i].x - cx) * scale,
      y: 270 + (coords[i].y - cy) * scale,
      element,
      ...(charge ? { charge } : {}),
    };
  });
  const bonds: Bond[] = Array.from(doc.querySelectorAll('b')).flatMap((b, i) => {
    const a = idMap.get(b.getAttribute('B') ?? '');
    const end = idMap.get(b.getAttribute('E') ?? '');
    if (!a || !end) return [];
    const order = b.getAttribute('Order');
    const disp = b.getAttribute('Display') ?? '';
    let kind = 'single';
    if (disp.includes('Wedge') && disp.includes('Hash')) kind = 'hash';
    else if (disp.includes('Wedge')) kind = 'wedge';
    else if (disp.includes('Wavy')) kind = 'wavy';
    else if (order === '2') kind = 'double';
    else if (order === '3') kind = 'triple';
    else if (order === '1.5') kind = 'aromatic';
    return [{ id: `cdxb_${i}_${Math.random().toString(36).slice(2, 6)}`, a, b: end, kind }];
  });
  // Import top-level text notes (outside <n>)
  const notes: Note[] = [];
  Array.from(doc.querySelectorAll('page > t')).forEach((t, i) => {
    const txt = t.textContent?.trim();
    const pAttr = t.getAttribute('p');
    if (!txt || !pAttr) return;
    const [xs, ys] = pAttr.trim().split(/\s+/);
    const tx = parseFloat(xs), ty = parseFloat(ys);
    if (Number.isFinite(tx) && Number.isFinite(ty)) {
      notes.push({
        id: `cdxt_${i}_${Math.random().toString(36).slice(2, 6)}`,
        x: 450 + (tx - cx) * scale,
        y: 270 + (ty - cy) * scale,
        kind: 'text',
        text: txt,
      });
    }
  });
  return { atoms, bonds, notes };
}

function hexToRgbPdf(hex: string): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)}`;
}

// Helper to detect whether a bond is part of a ring and return its centroid
export function findBondRingCentroid(
  bond: Bond,
  atoms: Atom[],
  bonds: Bond[],
): { x: number; y: number } | null {
  const adj = new Map<string, string[]>();
  for (const b of bonds) {
    if (b.id === bond.id) continue;
    if (!adj.has(b.a)) adj.set(b.a, []);
    if (!adj.has(b.b)) adj.set(b.b, []);
    adj.get(b.a)!.push(b.b);
    adj.get(b.b)!.push(b.a);
  }
  const visited = new Set<string>([bond.a]);
  const queue: Array<{ node: string; path: string[] }> = [{ node: bond.a, path: [bond.a] }];
  while (queue.length) {
    const cur = queue.shift()!;
    if (cur.path.length > 8) continue;
    if (cur.node === bond.b && cur.path.length >= 3) {
      const ringAtoms = atoms.filter((at) => cur.path.includes(at.id));
      if (ringAtoms.length >= 3) {
        return ringAtoms.reduce(
          (c, at) => ({ x: c.x + at.x / ringAtoms.length, y: c.y + at.y / ringAtoms.length }),
          { x: 0, y: 0 },
        );
      }
    }
    for (const next of adj.get(cur.node) ?? []) {
      if (!visited.has(next) || (next === bond.b && cur.path.length >= 2)) {
        if (next !== bond.b) visited.add(next);
        queue.push({ node: next, path: [...cur.path, next] });
      }
    }
  }
  return null;
}

// Pure-TypeScript Publication-Grade Vector PDF 1.4 generator
export function generateVectorPdf(drawing: Drawing, style: DocumentStyle, cpkMode: boolean): Uint8Array {
  const atomMap = new Map(drawing.atoms.map((a) => [a.id, a]));
  const xs = [
    ...drawing.atoms.map((a) => a.x),
    ...drawing.notes.map((n) => n.x - (n.length ?? 60) * 0.6),
    ...drawing.notes.map((n) => n.x + (n.length ?? 60) * 0.6),
  ];
  const ys = [
    ...drawing.atoms.map((a) => a.y),
    ...drawing.notes.map((n) => n.y - 34),
    ...drawing.notes.map((n) => n.y + 34),
  ];
  const pad = 38;
  const minX = (xs.length ? Math.min(...xs) : 0) - pad;
  const maxX = (xs.length ? Math.max(...xs) : 200) + pad;
  const minY = (ys.length ? Math.min(...ys) : 0) - pad;
  const maxY = (ys.length ? Math.max(...ys) : 120) + pad;
  // ACS 1996 standard scaled cleanly for 54 px canvas bond length
  const scale = 0.42 * (style.exportScale ?? 1);
  const W = Math.max(60, (maxX - minX) * scale);
  const H = Math.max(60, (maxY - minY) * scale);
  const tx = (x: number) => ((x - minX) * scale).toFixed(2);
  const ty = (y: number) => (H - (y - minY) * scale).toFixed(2);

  const ops: string[] = [];
  if (!style.transparent && (style.canvasBg || style.darkCanvas)) {
    const bgHex = style.canvasBg || '#20222c';
    ops.push(`${hexToRgbPdf(bgHex)} rg 0 0 ${W.toFixed(2)} ${H.toFixed(2)} re f`);
  }
  const strokeHex = style.darkCanvas ? '#e8edf5' : '#000000';
  const defaultWidth = (style.bondWidth * scale).toFixed(2);
  ops.push(`1 J 1 j ${defaultWidth} w ${hexToRgbPdf(strokeHex)} RG ${hexToRgbPdf(strokeHex)} rg`);

  const displayCache = new Map(
    drawing.atoms.map((a) => [a.id, getAtomDisplayInfo(a, drawing.bonds, atomMap, style.showMethyl)]),
  );
  const labelPad = (atom: Atom) => {
    const info = displayCache.get(atom.id);
    if (!info || info.hidden) return 0;
    return Math.max(9, style.labelSize * 0.62);
  };

  // 1. Highlight halos behind atoms
  for (const atom of drawing.atoms) {
    if (!atom.highlight) continue;
    const cx = (atom.x - minX) * scale;
    const cy = H - (atom.y - minY) * scale;
    const r = 16 * scale;
    const k = r * 0.5523;
    ops.push(
      `q ${hexToRgbPdf(atom.highlight)} rg ` +
      `${(cx + r).toFixed(2)} ${cy.toFixed(2)} m ` +
      `${(cx + r).toFixed(2)} ${(cy + k).toFixed(2)} ${(cx + k).toFixed(2)} ${(cy + r).toFixed(2)} ${cx.toFixed(2)} ${(cy + r).toFixed(2)} c ` +
      `${(cx - k).toFixed(2)} ${(cy + r).toFixed(2)} ${(cx - r).toFixed(2)} ${(cy + k).toFixed(2)} ${(cx - r).toFixed(2)} ${cy.toFixed(2)} c ` +
      `${(cx - r).toFixed(2)} ${(cy - k).toFixed(2)} ${(cx - k).toFixed(2)} ${(cy - r).toFixed(2)} ${cx.toFixed(2)} ${(cy - r).toFixed(2)} c ` +
      `${(cx + k).toFixed(2)} ${(cy - r).toFixed(2)} ${(cx + r).toFixed(2)} ${(cy - k).toFixed(2)} ${(cx + r).toFixed(2)} ${cy.toFixed(2)} c f Q`,
    );
  }

  // 2. Bonds
  for (const bond of drawing.bonds) {
    const a = atomMap.get(bond.a), b = atomMap.get(bond.b);
    if (!a || !b) continue;
    const bHex = bond.color ?? strokeHex;
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    const ax = a.x + ux * labelPad(a), ay = a.y + uy * labelPad(a);
    const bx = b.x - ux * labelPad(b), by = b.y - uy * labelPad(b);
    const gap = Math.max(2.6, len * style.doubleGap * 0.0042);
    const ox = -uy * gap, oy = ux * gap;
    ops.push(`${hexToRgbPdf(bHex)} RG ${hexToRgbPdf(bHex)} rg ${defaultWidth} w`);

    if (bond.kind === 'wedge') {
      ops.push(`${tx(ax)} ${ty(ay)} m ${tx(bx + ox * 1.45)} ${ty(by + oy * 1.45)} l ${tx(bx - ox * 1.45)} ${ty(by - oy * 1.45)} l h f`);
    } else if (bond.kind === 'hash') {
      const steps = 6;
      for (let k = 1; k <= steps; k += 1) {
        const f = k / steps;
        const mx = ax + (bx - ax) * f, my = ay + (by - ay) * f;
        ops.push(`${tx(mx + ox * 1.4 * f)} ${ty(my + oy * 1.4 * f)} m ${tx(mx - ox * 1.4 * f)} ${ty(my - oy * 1.4 * f)} l S`);
      }
    } else if (bond.kind === 'double') {
      const ringCenter = findBondRingCentroid(bond, drawing.atoms, drawing.bonds);
      if (ringCenter) {
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const dot = (ringCenter.x - mid.x) * (-uy) + (ringCenter.y - mid.y) * ux;
        const sign = dot >= 0 ? 1 : -1;
        const inset = len * 0.14;
        ops.push(`${tx(ax)} ${ty(ay)} m ${tx(bx)} ${ty(by)} l S`);
        ops.push(`${tx(ax + ox * sign + ux * inset)} ${ty(ay + oy * sign + uy * inset)} m ${tx(bx + ox * sign - ux * inset)} ${ty(by + oy * sign - uy * inset)} l S`);
      } else {
        ops.push(`${tx(ax + ox * 0.55)} ${ty(ay + oy * 0.55)} m ${tx(bx + ox * 0.55)} ${ty(by + oy * 0.55)} l S`);
        ops.push(`${tx(ax - ox * 0.55)} ${ty(ay - oy * 0.55)} m ${tx(bx - ox * 0.55)} ${ty(by - oy * 0.55)} l S`);
      }
    } else if (bond.kind === 'triple') {
      ops.push(`${tx(ax)} ${ty(ay)} m ${tx(bx)} ${ty(by)} l S`);
      ops.push(`${tx(ax + ox)} ${ty(ay + oy)} m ${tx(bx + ox)} ${ty(by + oy)} l S`);
      ops.push(`${tx(ax - ox)} ${ty(ay - oy)} m ${tx(bx - ox)} ${ty(by - oy)} l S`);
    } else if (bond.kind === 'dative') {
      ops.push(`${tx(ax)} ${ty(ay)} m ${tx(bx)} ${ty(by)} l S`);
      const hLen = 8, hW = 4.2;
      const hx = bx - ux * hLen, hy = by - uy * hLen;
      ops.push(`${tx(bx)} ${ty(by)} m ${tx(hx - uy * hW)} ${ty(hy + ux * hW)} l ${tx(hx + uy * hW)} ${ty(hy - ux * hW)} l h f`);
    } else if (bond.kind === 'hbond') {
      ops.push(`q [2.5 2.5] 0 d ${tx(ax)} ${ty(ay)} m ${tx(bx)} ${ty(by)} l S Q`);
    } else {
      ops.push(`${tx(ax)} ${ty(ay)} m ${tx(bx)} ${ty(by)} l S`);
    }
  }

  // Helper to render text with real subscripts in PDF
  const fontSize = Math.max(7, style.labelSize * scale);
  const subFontSize = fontSize * 0.72;
  const pdfEscape = (s: string) => s
    .replace(/[–—−]/g, '-')
    .replace(/δ/g, 'd')
    .replace(/ν/g, 'v')
    .replace(/°/g, ' deg ')
    .replace(/[()\\]/g, (c) => `\\${c}`)
    .replace(/[^\x20-\x7E]/g, '');

  const pushFormattedText = (raw: string, cxPx: number, cyPx: number, sizePt: number, fillHex: string, align: 'center' | 'left' | 'right' = 'center') => {
    const subMap: Record<string, string> = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9' };
    const segments: Array<{ txt: string; sub: boolean }> = [];
    let cur = '';
    let curSub = false;
    for (const ch of raw) {
      const isSub = ch in subMap;
      const mapped = isSub ? subMap[ch] : ch;
      if (isSub !== curSub && cur) {
        segments.push({ txt: cur, sub: curSub });
        cur = '';
      }
      curSub = isSub;
      cur += mapped;
    }
    if (cur) segments.push({ txt: cur, sub: curSub });

    const totalW = segments.reduce((sum, s) => sum + pdfEscape(s.txt).length * (s.sub ? sizePt * 0.42 : sizePt * 0.56), 0);
    const anchorShift = sizePt * 0.32;
    let xPt = (cxPx - minX) * scale - (align === 'center' ? totalW / 2 : align === 'right' ? totalW - anchorShift : anchorShift);
    const baseY = H - (cyPx - minY) * scale - sizePt * 0.34;

    for (const seg of segments) {
      const safe = pdfEscape(seg.txt);
      if (!safe) continue;
      const fs = seg.sub ? sizePt * 0.72 : sizePt;
      const yPt = seg.sub ? baseY - sizePt * 0.22 : baseY;
      ops.push(`BT /F1 ${fs.toFixed(1)} Tf ${hexToRgbPdf(fillHex)} rg ${xPt.toFixed(2)} ${yPt.toFixed(2)} Td (${safe}) Tj ET`);
      xPt += safe.length * (seg.sub ? sizePt * 0.42 : sizePt * 0.56);
    }
  };

  // 3. Atoms & decorators
  for (const atom of drawing.atoms) {
    const info = displayCache.get(atom.id);
    if (info && !info.hidden) {
      const fillHex = atom.color ?? ((style.cpk || cpkMode) ? (CPK_COLORS[atom.element] ?? strokeHex) : strokeHex);
      const atomAlign = info.text.length <= 1 ? 'center' : info.hOnLeft ? 'right' : 'left';
      pushFormattedText(info.text, atom.x, atom.y, fontSize, fillHex, atomAlign);
    }
    const dec = getDecoratorOffset(atom, drawing.bonds, atomMap, info?.text ?? '');
    if (atom.charge) {
      const chTxt = `${Math.abs(atom.charge) > 1 ? Math.abs(atom.charge) : ''}${atom.charge > 0 ? '+' : '-'}`;
      pushFormattedText(chTxt, atom.x + dec.x, atom.y + dec.y, subFontSize, atom.color ?? strokeHex, 'center');
    }
    if (atom.excited) {
      pushFormattedText('*', atom.x + dec.x, atom.y + dec.y, fontSize * 0.9, '#e04f5f', 'center');
    }
    if (atom.partialCharge) {
      pushFormattedText(atom.partialCharge, atom.x + dec.x, atom.y + dec.y, subFontSize, atom.partialCharge === 'δ+' ? '#2563eb' : '#dc2626', 'center');
    }
  }

  // 4. Notes (arrows, conditions, energy levels, text, brackets)
  for (const note of drawing.notes) {
    const nHex = note.color ?? strokeHex;
    const len = note.length ?? 84;
    const half = len / 2;
    const rad = ((note.angle ?? 0) * Math.PI) / 180;
    const cos = Math.cos(rad), sin = Math.sin(rad);
    const rx = (lx: number, ly: number) => note.x + lx * cos - ly * sin;
    const ry = (lx: number, ly: number) => note.y + lx * sin + ly * cos;

    ops.push(`${hexToRgbPdf(nHex)} RG ${hexToRgbPdf(nHex)} rg ${defaultWidth} w`);
    if (note.kind === 'arrow' || note.kind === 'hv_arrow' || note.kind === 'dashed_arrow') {
      if (note.kind === 'dashed_arrow') ops.push('[4 3] 0 d');
      ops.push(`${tx(rx(-half, 0))} ${ty(ry(-half, 0))} m ${tx(rx(half, 0))} ${ty(ry(half, 0))} l S`);
      ops.push('[] 0 d');
      ops.push(`${tx(rx(half - 8, -5))} ${ty(ry(half - 8, -5))} m ${tx(rx(half, 0))} ${ty(ry(half, 0))} l ${tx(rx(half - 8, 5))} ${ty(ry(half - 8, 5))} l S`);
      const top = note.topText ?? (note.kind === 'hv_arrow' ? 'hv' : '');
      if (top) pushFormattedText(top, rx(0, -14), ry(0, -14), fontSize * 0.85, nHex, 'center');
      if (note.bottomText) pushFormattedText(note.bottomText, rx(0, 16), ry(0, 16), fontSize * 0.85, nHex, 'center');
    } else if (note.kind === 'nonrad_arrow') {
      const segs = 8;
      let pathOp = `${tx(rx(-half, 0))} ${ty(ry(-half, 0))} m`;
      for (let i = 1; i <= segs; i += 1) {
        const lx = -half + (len * i) / segs;
        const ly = i === segs ? 0 : (i % 2 === 0 ? -4 : 4);
        pathOp += ` ${tx(rx(lx, ly))} ${ty(ry(lx, ly))} l`;
      }
      ops.push(`${pathOp} S`);
      ops.push(`${tx(rx(half - 7, -5))} ${ty(ry(half - 7, -5))} m ${tx(rx(half, 0))} ${ty(ry(half, 0))} l ${tx(rx(half - 7, 5))} ${ty(ry(half - 7, 5))} l S`);
      if (note.topText) pushFormattedText(note.topText, rx(0, -14), ry(0, -14), fontSize * 0.82, nHex, 'center');
    } else if (note.kind === 'equilibrium') {
      ops.push(`${tx(rx(-half, -4))} ${ty(ry(-half, -4))} m ${tx(rx(half, -4))} ${ty(ry(half, -4))} l ${tx(rx(half - 8, -9))} ${ty(ry(half - 8, -9))} l S`);
      ops.push(`${tx(rx(half, 4))} ${ty(ry(half, 4))} m ${tx(rx(-half, 4))} ${ty(ry(-half, 4))} l ${tx(rx(-half + 8, 9))} ${ty(ry(-half + 8, 9))} l S`);
      if (note.topText) pushFormattedText(note.topText, rx(0, -16), ry(0, -16), fontSize * 0.82, nHex, 'center');
      if (note.bottomText) pushFormattedText(note.bottomText, rx(0, 18), ry(0, 18), fontSize * 0.82, nHex, 'center');
    } else if (note.kind === 'energy_level') {
      ops.push(`${(style.bondWidth * scale * 1.8).toFixed(2)} w ${tx(note.x - 32)} ${ty(note.y)} m ${tx(note.x + 32)} ${ty(note.y)} l S`);
      if (note.text) pushFormattedText(note.text, note.x + 42, note.y, fontSize * 0.85, nHex, 'left');
    } else if (note.kind === 'plus') {
      ops.push(`${tx(note.x - 8)} ${ty(note.y)} m ${tx(note.x + 8)} ${ty(note.y)} l S`);
      ops.push(`${tx(note.x)} ${ty(note.y - 8)} m ${tx(note.x)} ${ty(note.y + 8)} l S`);
    } else if (note.kind === 'text' && note.text) {
      pushFormattedText(note.text, note.x, note.y, (note.fontSize ?? style.labelSize * 0.92) * scale, nHex, 'left');
    }
  }

  const stream = ops.join('\n');
  const fontName = style.font.includes('Times') ? 'Times-Bold' : 'Helvetica-Bold';
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W.toFixed(2)} ${H.toFixed(2)}] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`,
    `4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /${fontName} >>\nendobj\n`,
    `5 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) {
    pdf += `${String(off).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}

export type CompChemOutputAnalysis = {
  program: 'Gaussian' | 'ORCA' | 'CompChem';
  converged?: boolean;
  scfEnergyHartree?: number;
  zpeHartree?: number;
  gibbsHartree?: number;
  homoLumoGapEv?: number;
  imaginaryCount: number;
  frequencies: Array<{ freq: number; intensity: number }>;
  tddftStates: Array<{ label: string; energyEv: number; nm: number; osc: number }>;
};

export function parseCompChemOutputAnalysis(content: string): CompChemOutputAnalysis {
  const isOrca = /\* O   R   C   A \*|ORCA TERMINATED NORMALLY|FINAL SINGLE POINT ENERGY/i.test(content);
  const isGaussian = /Gaussian,\s*Inc|SCF Done:|Normal termination of Gaussian/i.test(content);
  const program: CompChemOutputAnalysis['program'] = isOrca ? 'ORCA' : isGaussian ? 'Gaussian' : 'CompChem';

  let converged: boolean | undefined;
  if (/Normal termination of Gaussian|ORCA TERMINATED NORMALLY/i.test(content)) converged = true;
  else if (/Error termination|ORCA finished by error/i.test(content)) converged = false;

  let scfEnergyHartree: number | undefined;
  if (isOrca) {
    const matches = [...content.matchAll(/FINAL SINGLE POINT ENERGY\s+(-?\d+\.\d+)/g)];
    if (matches.length) scfEnergyHartree = Number(matches[matches.length - 1][1]);
  }
  if (scfEnergyHartree === undefined) {
    const matches = [...content.matchAll(/SCF Done:\s+E\([^)]+\)\s*=\s*(-?\d+\.\d+)/g)];
    if (matches.length) scfEnergyHartree = Number(matches[matches.length - 1][1]);
  }

  let zpeHartree: number | undefined;
  let gibbsHartree: number | undefined;
  const gGibbs = content.match(/Sum of electronic and thermal Free Energies=\s*(-?\d+\.\d+)/);
  if (gGibbs) gibbsHartree = Number(gGibbs[1]);
  const oGibbs = content.match(/Final Gibbs free energy\s*\.+\s*(-?\d+\.\d+)/i);
  if (oGibbs) gibbsHartree = Number(oGibbs[1]);
  const gZpe = content.match(/Sum of electronic and zero-point Energies=\s*(-?\d+\.\d+)/);
  if (gZpe) zpeHartree = Number(gZpe[1]);
  const oZpe = content.match(/Zero point energy\s*\.+\s*(-?\d+\.\d+)/i);
  if (oZpe) zpeHartree = Number(oZpe[1]);

  // HOMO-LUMO gap (Gaussian Alpha occ / virt)
  let homoLumoGapEv: number | undefined;
  const occMatches = [...content.matchAll(/Alpha\s+occ\.\s+eigenvalues\s+--\s+([^\n]+)/g)];
  const virtMatches = [...content.matchAll(/Alpha\s+virt\.\s+eigenvalues\s+--\s+([^\n]+)/g)];
  if (occMatches.length && virtMatches.length) {
    const lastOccNums = occMatches[occMatches.length - 1][1].trim().split(/\s+/).map(Number).filter(Number.isFinite);
    const firstVirtNums = virtMatches[0][1].trim().split(/\s+/).map(Number).filter(Number.isFinite);
    if (lastOccNums.length && firstVirtNums.length) {
      const gapEh = firstVirtNums[0] - lastOccNums[lastOccNums.length - 1];
      if (gapEh > 0 && gapEh < 2) homoLumoGapEv = gapEh * 27.211386;
    }
  }

  // Frequencies + IR intensities
  const frequencies: Array<{ freq: number; intensity: number }> = [];
  if (isGaussian) {
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      if (/^\s*Frequencies --/.test(lines[i])) {
        const fs = lines[i].replace(/^\s*Frequencies --/, '').trim().split(/\s+/).map(Number).filter(Number.isFinite);
        let ints: number[] = [];
        for (let k = i + 1; k < Math.min(lines.length, i + 6); k += 1) {
          if (/^\s*IR Inten\s+--/.test(lines[k])) {
            ints = lines[k].replace(/^\s*IR Inten\s+--/, '').trim().split(/\s+/).map(Number).filter(Number.isFinite);
            break;
          }
        }
        fs.forEach((f, idx) => frequencies.push({ freq: f, intensity: ints[idx] ?? 10 }));
      }
    }
  } else if (isOrca) {
    const irBlock = content.match(/IR SPECTRUM[\s\S]*?-+\s*\n([\s\S]*?)(?:\n\s*\n|The first frequency)/);
    if (irBlock) {
      for (const line of irBlock[1].split(/\r?\n/)) {
        const m = line.match(/^\s*\d+:\s+(-?\d+\.\d+)\s+\d+\.\d+\s+(\d+\.\d+)/);
        if (m) frequencies.push({ freq: Number(m[1]), intensity: Number(m[2]) });
      }
    }
    if (!frequencies.length) {
      const vibBlock = content.match(/VIBRATIONAL FREQUENCIES[\s\S]*?-+\s*\n([\s\S]*?)\n\s*\n/);
      if (vibBlock) {
        for (const line of vibBlock[1].split(/\r?\n/)) {
          const m = line.match(/^\s*\d+:\s+(-?\d+\.\d+)\s+cm\*\*-1/);
          if (m && Math.abs(Number(m[1])) > 0.5) frequencies.push({ freq: Number(m[1]), intensity: 10 });
        }
      }
    }
  }
  const imaginaryCount = frequencies.filter((f) => f.freq < -5).length;

  // TD-DFT Excited states
  const tddftStates: Array<{ label: string; energyEv: number; nm: number; osc: number }> = [];
  if (isGaussian) {
    for (const m of content.matchAll(/Excited State\s+(\d+):\s+([^\s]+)\s+(\d+\.\d+)\s+eV\s+(\d+\.\d+)\s+nm\s+f=(\d+\.\d+)/g)) {
      tddftStates.push({
        label: `S${m[1]} (${m[2].split('-')[0]})`,
        energyEv: Number(m[3]),
        nm: Number(m[4]),
        osc: Number(m[5]),
      });
    }
  } else if (isOrca) {
    const absBlock = content.match(/ABSORPTION SPECTRUM VIA TRANSITION ELECTRIC DIPOLE MOMENTS[\s\S]*?-+\s*\n([\s\S]*?)\n\s*\n/);
    if (absBlock) {
      for (const line of absBlock[1].split(/\r?\n/)) {
        // ORCA 5/6 formats: state  energy(cm-1)  wavelength(nm)  fosc ... OR state energy(eV) ...
        const m = line.match(/^\s*(\d+(?:-\d+[A-Z])?)\s+(\d+\.\d+)\s+(\d+\.\d+)\s+(\d+\.\d+)/);
        if (m) {
          const v1 = Number(m[2]);
          const v2 = Number(m[3]);
          const osc = Number(m[4]);
          // v1 > 100 => cm-1 & v2 = nm; else v1 = eV & v2 = nm
          const nm = v1 > 100 ? v2 : v2 > 50 ? v2 : 1239.8419 / Math.max(0.01, v1);
          const energyEv = 1239.8419 / Math.max(1, nm);
          tddftStates.push({ label: `S${tddftStates.length + 1}`, energyEv, nm, osc });
        }
      }
    }
  }

  return {
    program,
    converged,
    scfEnergyHartree,
    zpeHartree,
    gibbsHartree,
    homoLumoGapEv,
    imaginaryCount,
    frequencies,
    tddftStates,
  };
}

export function calcMsAdducts(exactMass: number) {
  if (!Number.isFinite(exactMass) || exactMass <= 0) return null;
  const PROTON = 1.007276;
  const NA = 22.989218;
  return {
    mhPlus: exactMass + PROTON,
    mNaPlus: exactMass + NA,
    mhMinus: Math.max(0, exactMass - PROTON),
  };
}

export function validateDrawingStructure(drawing: Drawing, invalidValenceIds: string[], lang: 'es' | 'en' = 'es'): string[] {
  const warnings: string[] = [];
  if (invalidValenceIds.length > 0) {
    warnings.push(
      lang === 'en'
        ? `${invalidValenceIds.length} atom(s) with unusual valence`
        : `${invalidValenceIds.length} átomo(s) con valencia inusual`,
    );
  }
  let overlaps = 0;
  for (let i = 0; i < drawing.atoms.length; i += 1) {
    for (let j = i + 1; j < drawing.atoms.length; j += 1) {
      if (Math.hypot(drawing.atoms[i].x - drawing.atoms[j].x, drawing.atoms[i].y - drawing.atoms[j].y) < 11) {
        overlaps += 1;
      }
    }
  }
  if (overlaps > 0) {
    warnings.push(
      lang === 'en'
        ? `${overlaps} overlapping atom pair(s)`
        : `${overlaps} par(es) de átomos superpuestos`,
    );
  }
  const seenEdges = new Set<string>();
  let dupBonds = 0;
  for (const b of drawing.bonds) {
    const key = [b.a, b.b].sort().join(':');
    if (seenEdges.has(key)) dupBonds += 1;
    else seenEdges.add(key);
  }
  if (dupBonds > 0) {
    warnings.push(
      lang === 'en'
        ? `${dupBonds} duplicate bond(s)`
        : `${dupBonds} enlace(s) duplicado(s)`,
    );
  }
  return warnings;
}
