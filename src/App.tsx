import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent as ReactDragEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import * as OCL from 'openchemlib';
import {
  type Atom, type Atom3D, type Bond, type CompChemOutputAnalysis, type DocumentStyle, type Drawing, type Note, type NoteKind,
  GROUP_DEFINITIONS, RING_LIBRARY, buildExpandedGroupSubstructure, buildTemplateFromSmiles, calcElementalAnalysis, calcMsAdducts, calcPhysChemProperties,
  coords3DToMolfile, detectImportKind, expandSuperatomsForEngine, exportCdxml, findBondRingCentroid,
  generateVectorPdf, getAtomDisplayInfo, getDecoratorOffset, normalizeGroupKey, parseCdxml, parseCifToMolfile,
  parseCompChemOutputAnalysis, parseCompChemOutputTo3D, parsePdbToMolfile, parseSdfMulti, parseXyzToMolfile, validateDrawingStructure,
} from './chemUtils';
import { Viewer3DModal } from './Viewer3DModal';
import { CompChemModal } from './CompChemModal';
import { CompChemResultsModal } from './CompChemResultsModal';
import { EnergyProfileModal, type EnergyStatePoint } from './EnergyProfileModal';
import { QuickImportModal } from './QuickImportModal';
import { ColorPickerRow } from './ColorPickerRow';
import { LatexModal } from './LatexModal';
import { TextModal, renderRichTextSpans } from './TextModal';
import { EditableNumber } from './EditableNumber';
import { SettingsModal, type CustomThemes, type ThemeMode } from './SettingsModal';
import { type AppLang, type I18nKey, bi, tr, trCategory, trOrbitalShort, trOrbitalTitle, trPresetName, trRingName, trSwatches } from './i18n';
import { getCachedLatexSvg, renderLatexToSvgAsync } from './latexSvg';
import { detectIsomerRelation } from './isomerDetector';
import { ORBITAL_KIND_SET, ORBITAL_TOOLS, renderOrbitalSvg, renderOrbitalToolIcon } from './orbitalRenderer';

type Tool =
  | 'select' | 'lasso' | 'pan' | 'bond' | 'double' | 'triple' | 'wedge' | 'hash' | 'wavy' | 'aromatic' | 'dative' | 'hbond'
  | 'ring' | 'atom' | 'chain' | 'text' | 'latex' | 'arrow' | 'equilibrium' | 'retro'
  | 'hv_arrow' | 'nonrad_arrow' | 'dashed_arrow' | 'energy_level' | 'highlight_box'
  | 'curved' | 'fishhook' | 'arc_arrow' | 'arc_converge' | 'arc_inout' | 'catalytic_cycle' | 'plus' | 'bracket' | 'polymer' | 'erase' | 'cip'
  | 'mirror'
  | 'lone_pair' | 'radical'
  | 'orbital_s' | 'orbital_s_empty'
  | 'orbital_p' | 'orbital_p_shaded' | 'orbital_p_empty'
  | 'orbital_sp3' | 'orbital_sp3_inv'
  | 'orbital_lobe' | 'orbital_lobe_empty' | 'orbital_pi'
  | 'orbital_dz2' | 'orbital_dx2y2' | 'orbital_dxy'
  | 'orbital_fz3' | 'orbital_fxyz';
type CustomTemplateData = {
  id: string;
  name: string;
  atoms: Array<{ dx: number; dy: number; element: string; charge?: number }>;
  bonds: Array<[number, number, string]>;
};
type RingTemplate = { name: string; n: number; el: string; aromatic?: boolean; fused?: boolean; special?: 'chair' | 'indole' | 'biphenyl' | 'anthracene' | 'quinoline' | 'coumarin'; smiles?: string; custom?: CustomTemplateData };
type DocTab = { id: string; name: string; drawing: Drawing };

const initialDrawing: Drawing = {
  atoms: [
    { id: 'a1', x: 340, y: 235, element: 'C' }, { id: 'a2', x: 387, y: 208, element: 'C' },
    { id: 'a3', x: 434, y: 235, element: 'C' }, { id: 'a4', x: 434, y: 289, element: 'C' },
    { id: 'a5', x: 387, y: 316, element: 'C' }, { id: 'a6', x: 340, y: 289, element: 'C' },
    { id: 'a7', x: 481, y: 208, element: 'O' }, { id: 'a8', x: 528, y: 235, element: 'C' },
  ],
  bonds: [
    { id: 'b1', a: 'a1', b: 'a2', kind: 'double' }, { id: 'b2', a: 'a2', b: 'a3', kind: 'single' },
    { id: 'b3', a: 'a3', b: 'a4', kind: 'double' }, { id: 'b4', a: 'a4', b: 'a5', kind: 'single' },
    { id: 'b5', a: 'a5', b: 'a6', kind: 'double' }, { id: 'b6', a: 'a6', b: 'a1', kind: 'single' },
    { id: 'b7', a: 'a3', b: 'a7', kind: 'single' }, { id: 'b8', a: 'a7', b: 'a8', kind: 'single' },
  ], notes: [],
};

const elements = ['C', 'H', 'N', 'O', 'F', 'Cl', 'Br', 'I', 'S', 'P', 'B', 'Si'];
const customLabels = ['OH', 'NH₂', 'NMe₂', 'NO₂', 'COOH', 'CO₂Et', 'CF₃', 'OMe', 'CN', 'Ph', 'Ac', 'Boc', 'tBu', 'Ts', 'TMS', 'Bpin'];
const photochemChips = ['hν', 'S₀', 'S₁', 'T₁', 'M*', '¹(π,π*)', '³(n,π*)', 'ICT', 'ISC', 'IC', '↑↓', '↑↑', 'Δ'];
const colorSwatches = [
  { label: 'Por defecto', value: '' },
  { label: 'Rojo', value: '#dc2626' },
  { label: 'Azul', value: '#2563eb' },
  { label: 'Verde', value: '#16a34a' },
  { label: 'Naranja', value: '#ea580c' },
  { label: 'Morado', value: '#7c3aed' },
];
const highlightSwatches = [
  { label: 'Sin halo', value: '' },
  { label: 'Rojo (Aceptor)', value: '#ef4444' },
  { label: 'Azul (Donador)', value: '#3b82f6' },
  { label: 'Ámbar', value: '#f59e0b' },
  { label: 'Verde', value: '#22c55e' },
  { label: 'Violeta', value: '#8b5cf6' },
];
const ringTemplates: RingTemplate[] = [
  { name: 'Benceno', n: 6, el: '', aromatic: true },
  { name: 'Ciclohexano', n: 6, el: 'cyclo', aromatic: false },
  { name: 'Ciclohexano (silla)', n: 6, el: 'cyclo', aromatic: false, special: 'chair' },
  { name: 'Ciclopentano', n: 5, el: 'cyclo', aromatic: false },
  { name: 'Ciclobutano', n: 4, el: 'cyclo', aromatic: false },
  { name: 'Ciclopropano', n: 3, el: 'cyclo', aromatic: false },
  { name: 'Cicloheptano', n: 7, el: 'cyclo', aromatic: false },
  { name: 'Ciclooctano', n: 8, el: 'cyclo', aromatic: false },
  { name: 'Naftaleno', n: 6, el: '', aromatic: true, fused: true },
  { name: 'Antraceno', n: 6, el: '', aromatic: true, special: 'anthracene' },
  { name: 'Bifenilo', n: 6, el: '', aromatic: true, special: 'biphenyl' },
  { name: 'Piridina', n: 6, el: 'N', aromatic: true },
  { name: 'Quinolina', n: 6, el: 'N', aromatic: true, special: 'quinoline' },
  { name: 'Pirrol', n: 5, el: 'NH', aromatic: true },
  { name: 'Furano', n: 5, el: 'O', aromatic: true },
  { name: 'Tiofeno', n: 5, el: 'S', aromatic: true },
  { name: 'Imidazol', n: 5, el: 'imid', aromatic: true },
  { name: 'Indol', n: 6, el: 'N', aromatic: true, special: 'indole' },
];
const toolGroups: { title: string; tools: { id: Tool; label: string; icon: string }[] }[] = [
  { title: 'SELECCIÓN', tools: [{ id: 'select', label: 'Seleccionar', icon: 'cursor' }, { id: 'erase', label: 'Borrar', icon: 'eraser' }] },
  { title: 'ENLACES', tools: [{ id: 'bond', label: 'Enlace sencillo', icon: 'bond' }, { id: 'double', label: 'Enlace doble', icon: 'double' }, { id: 'triple', label: 'Enlace triple', icon: 'triple' }, { id: 'wedge', label: 'Cuña sólida', icon: 'wedge' }, { id: 'hash', label: 'Cuña discontinua', icon: 'hash' }, { id: 'wavy', label: 'Enlace ondulado', icon: 'wavy' }, { id: 'aromatic', label: 'Aromático', icon: 'aromatic' }, { id: 'dative', label: 'Enlace coordinado / dativo (→)', icon: 'dative' }, { id: 'hbond', label: 'Puente de H / interacción no covalente (⋯)', icon: 'hbond' }] },
];
const atomicMass: Record<string, number> = { C: 12, H: 1.007825, N: 14.003074, O: 15.994915, F: 18.998403, Cl: 34.968853, Br: 78.918338, I: 126.904468, S: 31.972071, P: 30.973762, B: 11.009305, Si: 27.976927 };
const valence: Record<string, number> = { C: 4, N: 3, O: 2, F: 1, Cl: 1, Br: 1, I: 1, S: 2, P: 3, B: 3, Si: 4, H: 1 };
const CANVAS_BG_SWATCHES = [
  { label: 'Blanco puro', value: '#ffffff' },
  { label: 'Papel suave', value: '#f6f6f2' },
  { label: 'Crema cálido', value: '#f7f3e8' },
  { label: 'Gris claro', value: '#e9ecf1' },
  { label: 'Pizarra', value: '#3b4252' },
  { label: 'Gris oscuro', value: '#20222c' },
  { label: 'Negro', value: '#0d0f14' },
];
function isHexDark(hex: string): boolean {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (full.length !== 6) return false;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.45;
}
const ARROW_TOOL_SET = new Set<string>(['arrow', 'equilibrium', 'retro', 'hv_arrow', 'nonrad_arrow', 'dashed_arrow', 'curved', 'fishhook', 'arc_arrow', 'arc_converge', 'arc_inout']);
const getArcInOutGeometry = (len: number, flip: boolean) => {
  const fl = flip ? -1 : 1; // 1 = curves outward away from cycle (-Y), -1 = curves inward (+Y)
  const r = Math.max(20, len * 0.52);
  const h = (62 * Math.PI) / 180; // 124° total sweep
  const x1 = -r * Math.sin(h);
  const y1 = -r * (1 - Math.cos(h)) * fl;
  const x2 = r * Math.sin(h);
  const y2 = y1;
  const tx = Math.cos(h);
  const ty = -Math.sin(h) * fl;
  const nx = -ty;
  const ny = tx;
  const sweepFlag = fl > 0 ? 0 : 1;
  const arcD = `M${x1.toFixed(1)} ${y1.toFixed(1)} A${r.toFixed(1)} ${r.toFixed(1)} 0 0 ${sweepFlag} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  const headD = `M${(x2 - tx * 9 - nx * 5).toFixed(1)} ${(y2 - ty * 9 - ny * 5).toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)} L${(x2 - tx * 9 + nx * 5).toFixed(1)} ${(y2 - ty * 9 + ny * 5).toFixed(1)}`;
  return { r, x1, y1, x2, y2, arcD, headD };
};
const documentPresets: DocumentStyle[] = [
  { id: 'acs', name: 'ACS Document 1996', font: 'Arial, Helvetica, sans-serif', labelSize: 18, bondWidth: 1.6, doubleGap: 18, cpk: true, darkCanvas: false, transparent: true, pngResolution: 600, showMethyl: false },
  { id: 'rsc', name: 'RSC / CrystEngComm', font: 'Arial, Helvetica, sans-serif', labelSize: 16, bondWidth: 1.4, doubleGap: 16, cpk: false, darkCanvas: false, transparent: true, pngResolution: 600, showMethyl: false },
  { id: 'wiley', name: 'Wiley / Angewandte', font: 'Helvetica, Arial, sans-serif', labelSize: 19, bondWidth: 1.8, doubleGap: 20, cpk: false, darkCanvas: false, transparent: true, pngResolution: 600, showMethyl: false },
  { id: 'presentation', name: 'Presentación / Diapositivas', font: 'Arial, Helvetica, sans-serif', labelSize: 22, bondWidth: 2.6, doubleGap: 20, cpk: true, darkCanvas: false, transparent: true, pngResolution: 600, showMethyl: true },
  { id: 'dark', name: 'Presentación Oscura', font: 'Arial, Helvetica, sans-serif', labelSize: 22, bondWidth: 2.4, doubleGap: 20, cpk: true, darkCanvas: true, transparent: false, pngResolution: 600, showMethyl: true },
  { id: 'textbook', name: 'Libro de texto clásico', font: 'Times New Roman, Georgia, serif', labelSize: 20, bondWidth: 1.7, doubleGap: 18, cpk: false, darkCanvas: false, transparent: true, pngResolution: 600, showMethyl: true },
];
const id = () => `n${Math.random().toString(36).slice(2, 9)}`;
const snapAngle = (angle: number) => Math.round(angle / (Math.PI / 6)) * (Math.PI / 6);
const BOND_LENGTH = 54;

function polygon(cx: number, cy: number, count: number, r: number, offset = -Math.PI / 2) {
  return Array.from({ length: count }, (_, i) => ({ x: cx + Math.cos(offset + i * Math.PI * 2 / count) * r, y: cy + Math.sin(offset + i * Math.PI * 2 / count) * r }));
}
const subscriptDigits: Record<string, string> = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉' };
function withChemicalSubscripts(text: string) {
  return text.replace(/(\d+)/g, (digits) => [...digits].map((digit) => subscriptDigits[digit] ?? digit).join(''));
}
function formulaWithSubscripts(formula: string) {
  return formula.replace(/([A-Z][a-z]?)(\d+)/g, (_, element: string, count: string) => `${element}${[...count].map((digit) => subscriptDigits[digit] ?? digit).join('')}`);
}
function renderColoredChemicalLabel(raw: string, useCpk: boolean, defaultFill: string): ReactNode {
  const formatted = withChemicalSubscripts(raw);
  if (!useCpk) return formatted;
  const cpkMap: Record<string, string> = {
    O: '#d94f4f', N: '#4167d8', S: '#c6a63e', Cl: '#2d9b63', F: '#4fb85e',
    P: '#c58a38', Br: '#9e4c32', I: '#7653a8', B: '#d97878', Si: '#b58d67',
  };
  const tokenRegex = /(Boc|tBu|iPr|Me|Et|Ph|Ac|Cl|Br|Si|[A-Z][a-z]?)([₀-₉]*)/g;
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;
  while ((match = tokenRegex.exec(formatted)) !== null) {
    if (match[0].length === 0) { tokenRegex.lastIndex += 1; continue; }
    if (match.index > lastIndex) {
      nodes.push(<tspan key={keyIdx++} fill={defaultFill}>{formatted.slice(lastIndex, match.index)}</tspan>);
    }
    const sym = match[1];
    const sub = match[2] ?? '';
    const fill = cpkMap[sym] ?? defaultFill;
    nodes.push(<tspan key={keyIdx++} fill={fill}>{sym}{sub}</tspan>);
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < formatted.length) {
    nodes.push(<tspan key={keyIdx++} fill={defaultFill}>{formatted.slice(lastIndex)}</tspan>);
  }
  return nodes.length ? nodes : formatted;
}
function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const paths: Record<string, ReactNode> = {
    cursor: <><path d="m5 3 13 10-6 1-3 6z"/><path d="m12 14 4 5"/></>,
    lasso: <><path d="M7 14c-3-1.5-4.5-4.5-3-7.5C5.5 3.5 10.5 3 15 4.5s6.5 5 5 8c-1.3 2.5-5.5 3.5-9.5 2.5" strokeDasharray="2.5 2"/><circle cx="7.5" cy="15.5" r="2"/><path d="M8.5 17.3c1 1.5 2.5 2.7 4.5 2.7"/></>,
    hand: <><path d="M18 11V6a2 2 0 0 0-4 0v4"/><path d="M14 10V4a2 2 0 0 0-4 0v6"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2a8 8 0 0 1-7-4l-2.2-4.4a2 2 0 0 1 3.4-2L8 14"/></>,
    eraser: <><path d="m7 4 12 12-5 5H6l-4-4z"/><path d="m11 8 6 6M8 20h13"/></>,
    bond: <path d="m5 17 14-10"/>, double: <><path d="m4 14 14-9M6 19l14-9"/></>, triple: <><path d="m4 12 14-9M5 17l15-9M7 21l14-9"/></>,
    wedge: <path d="m5 17 14-10" strokeWidth="6"/>, hash: <><path d="m5 17 14-10"/>{[0, 1, 2, 3].map((n) => <path key={n} d={`M${8 + n * 2} ${15 - n * 1.43}l1.2 1.5`}/>)}</>,
    wavy: <path d="M4 16c3-8 5 8 8 0s5 8 8-1"/>, aromatic: <><path d="m5 17 14-10"/><circle cx="12" cy="12" r="7" strokeDasharray="2 2"/></>,
    dative: <><path d="m4 17 15-10"/><path d="m14 6 5 1-2 5"/></>,
    hbond: <path d="m4 17 16-10" strokeDasharray="2.2 3.2" strokeLinecap="round"/>,
    ring: <><path d="m12 3 8 5v8l-8 5-8-5V8z"/><path d="m12 3v18" opacity=".35"/></>, atom: <><circle cx="12" cy="12" r="8"/><path d="M12 8v8m-4-4h8"/></>, text: <><path d="M4 6V4h16v2M12 4v16m-4 0h8"/></>,
    arrow: <><path d="M3 12h18M16 7l5 5-5 5"/></>,
    hv_arrow: <><path d="M3 15h18M16 10l5 5-5 5"/><text x="11" y="9" textAnchor="middle" fontSize="8" fill="currentColor" stroke="none" fontWeight="700">hν</text></>,
    nonrad_arrow: <><path d="M3 12c2-4 4 4 6 0s4 4 6 0 3 2 5 0"/><path d="m16 8 5 4-5 4"/></>,
    dashed_arrow: <><path d="M3 12h16" strokeDasharray="3 3"/><path d="m16 7 5 5-5 5"/></>,
    energy_level: <><path d="M4 16h16M4 8h16" strokeWidth="2.2"/><path d="M12 16V9m-2 2 2-2 2 2" strokeWidth="1.4"/></>,
    highlight_box: <><rect x="4" y="6" width="16" height="12" rx="3" strokeDasharray="3 2"/></>,
    mirror: <><line x1="12" y1="3" x2="12" y2="21" strokeDasharray="3 2.5"/><path d="M9 8 4 12l5 4z"/><path d="M15 8l5 4-5 4z" opacity=".55"/></>,
    lone_pair: <><circle cx="8" cy="12" r="2.2" fill="currentColor" stroke="none"/><circle cx="16" cy="12" r="2.2" fill="currentColor" stroke="none"/></>,
    radical: <circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none"/>,
    orbital_p: <><path d="M12 12c-4.5-3.5-4.5-9 0-9s4.5 5.5 0 9z" fill="currentColor" fillOpacity=".3"/><path d="M12 12c-4.5 3.5-4.5 9 0 9s4.5-5.5 0-9z" fill="none"/></>,
    orbital_sp3: <><path d="M12 16c-5-4-5-11 0-11s5 7 0 11z" fill="currentColor" fillOpacity=".2"/><path d="M12 16c-2 2-2 4 0 4s2-2 0-4z" fill="none"/></>,
    orbital_s: <circle cx="12" cy="12" r="7" fill="currentColor" fillOpacity=".15"/>,
    equilibrium: <><path d="M3 8h18l-5-4M21 16H3l5 4"/><path d="m16 12 5 4-5 4M8 12 3 8l5-4"/></>,
    retro: <><path d="M21 12H3m6-6-6 6 6 6"/><path d="M13 7h7M13 17h7"/></>,
    resonance: <><path d="M3 12h18M16 7l5 5-5 5M8 17l-5-5 5-5"/></>,
    curved: <><path d="M3 18C8 5 16 5 21 12"/><path d="m16 10 5 2-3 4"/></>,
    fishhook: <><path d="M3 18C8 5 16 5 21 12"/><path d="m16 10 5 2-3 4"/><circle cx="21" cy="12" r="1.4" fill="currentColor"/></>,
    arc_arrow: <><path d="M5 17A10 10 0 0 1 19 8"/><path d="m15 5 4 3-3.5 3.5"/></>,
    arc_converge: <><path d="M4 18A11 11 0 0 1 20 12" opacity=".4" strokeDasharray="2 2"/><path d="M5 6C7 11 11 13 20 13"/><path d="m16 9.5 4 3.5-4 3.5"/></>,
    arc_inout: <><path d="M3 19Q12 13 21 19" opacity=".4" strokeDasharray="2 2"/><path d="M5 7A8.5 8.5 0 0 0 19 7"/><path d="m15.2 8.2 3.8-1.2.6 4"/></>,
    plus: <><path d="M12 5v14M5 12h14"/></>, bracket: <><path d="M9 4H5v16h4m6-16h4v16h-4"/></>,
    undo: <><path d="M9 14 4 9l5-5"/><path d="M4 9h9a6 6 0 0 1 0 12h-2"/></>, redo: <><path d="m15 14 5-5-5-5"/><path d="M20 9h-9a6 6 0 0 0 0 12h2"/></>,
    download: <><path d="M12 3v12m-5-5 5 5 5-5M4 19v2h16v-2"/></>, moon: <path d="M20 15.5A8 8 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5z"/>,
    sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41"/></>,
    settings: <><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></>,
    save: <><path d="M5 3h12l4 4v14H3V3z"/><path d="M7 3v6h10V3M7 21v-8h10v8"/></>,
    zoomIn: <><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5M10.5 7v7m-3.5-3.5h7"/></>,
    zoomOut: <><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5M7 10.5h7"/></>,
    rotate: <><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.5 9A7 7 0 0 1 18 6l2 6M4 12l2 6a7 7 0 0 0 12-3"/></>,
    flip: <><path d="M12 3v18M5 7l4 5-4 5M19 7l-4 5 4 5"/></>,
    clean: <><path d="m12 3 1.5 5.5L19 10l-5.5 1.5L12 17l-1.5-5.5L5 10l5.5-1.5z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></>,
    import: <><path d="M12 16V4m-5 5 5-5 5 5M4 17v4h16v-4"/></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] ?? paths.atom}</svg>;
}

function calcFormula(atoms: Atom[], bonds: Bond[]) {
  const counts: Record<string, number> = {};
  atoms.forEach((atom) => {
    if (atom.element in atomicMass) {
      counts[atom.element] = (counts[atom.element] ?? 0) + 1;
    } else {
      const gKey = normalizeGroupKey(atom.element);
      const grp = GROUP_DEFINITIONS[gKey];
      if (grp) {
        Object.entries(grp.formulaDelta).forEach(([el, n]) => {
          counts[el] = (counts[el] ?? 0) + n;
        });
      }
    }
  });
  atoms.filter((a) => a.element !== 'H' && a.element in atomicMass).forEach((atom) => {
    const order = bonds.filter((b) => b.a === atom.id || b.b === atom.id).reduce((sum, b) => sum + (b.kind === 'double' ? 2 : b.kind === 'aromatic' ? 1.5 : b.kind === 'triple' ? 3 : 1), 0);
    const h = Math.max(0, (valence[atom.element] ?? 0) - order + (atom.charge ? atom.charge : 0));
    if (Number.isFinite(h)) counts.H = (counts.H ?? 0) + Math.floor(h);
  });
  const order = ['C', 'H', ...Object.keys(counts).filter((e) => e !== 'C' && e !== 'H').sort()];
  const formula = formulaWithSubscripts(order.filter((e) => counts[e]).map((e) => `${e}${counts[e] > 1 ? counts[e] : ''}`).join('') || '—');
  const mass = Object.entries(counts).reduce((sum, [el, n]) => sum + (atomicMass[el] ?? 0) * n, 0);
  const invalid = atoms.filter((atom) => {
    if (!(atom.element in valence)) return false;
    const order = bonds.filter((b) => b.a === atom.id || b.b === atom.id).reduce((sum, b) => sum + (b.kind === 'double' ? 2 : b.kind === 'aromatic' ? 1.5 : b.kind === 'triple' ? 3 : 1), 0);
    return order > (valence[atom.element] ?? 0) + (atom.charge ?? 0);
  }).map((atom) => atom.id);
  return { formula, mass, counts, invalid };
}
function readMember(target: unknown, key: string): unknown {
  if ((typeof target !== 'object' && typeof target !== 'function') || target === null) return undefined;
  return Reflect.get(target, key);
}
function readCall(target: unknown, name: string, args: unknown[] = []): unknown {
  const method = readMember(target, name);
  return typeof method === 'function' ? Reflect.apply(method, target, args) : undefined;
}
function isGeneratorConstructor(value: unknown): value is new (...args: unknown[]) => object {
  return typeof value === 'function';
}
function readText(target: unknown, key: string, method: string): string | undefined {
  const value = readMember(target, key) ?? readCall(target, method);
  return typeof value === 'string' && value.length ? value : undefined;
}
function readNumber(target: unknown, key: string, method: string): number | undefined {
  const value = readMember(target, key) ?? readCall(target, method);
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}
function engineMetrics(molecule: object) {
  const formula = readCall(molecule, 'getMolecularFormula');
  return {
    formula: readText(formula, 'formula', 'getFormula'),
    exactMass: readNumber(formula, 'absoluteWeight', 'getAbsoluteWeight'),
    molecularWeight: readNumber(formula, 'relativeWeight', 'getRelativeWeight'),
  };
}
function drawingFromMolecule(molecule: object): Drawing {
  const count = readCall(molecule, 'getAllAtoms');
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 1) throw new Error('La molécula no contiene átomos.');
  const raw = Array.from({ length: count }, (_, i) => ({
    element: readCall(molecule, 'getAtomLabel', [i]),
    x: readCall(molecule, 'getAtomX', [i]),
    y: readCall(molecule, 'getAtomY', [i]),
    charge: readCall(molecule, 'getAtomCharge', [i]),
  }));
  const hasCoordinates = raw.some((atom) => typeof atom.x === 'number' && typeof atom.y === 'number' && (atom.x !== 0 || atom.y !== 0));
  const generated = polygon(450, 270, count, Math.min(110, Math.max(42, count * 13)));
  const atomScale = 54;
  const usableX = raw.map((atom) => typeof atom.x === 'number' ? atom.x : 0);
  const usableY = raw.map((atom) => typeof atom.y === 'number' ? atom.y : 0);
  const centerX = (Math.min(...usableX) + Math.max(...usableX)) / 2;
  const centerY = (Math.min(...usableY) + Math.max(...usableY)) / 2;
  const atoms: Atom[] = raw.map((atom, i) => ({
    id: id(),
    x: hasCoordinates ? 450 + (usableX[i] - centerX) * atomScale : generated[i].x,
    y: hasCoordinates ? 270 - (usableY[i] - centerY) * atomScale : generated[i].y,
    element: typeof atom.element === 'string' && atom.element ? atom.element : 'C',
    ...(typeof atom.charge === 'number' && atom.charge !== 0 ? { charge: atom.charge } : {}),
  }));
  const bondCount = readCall(molecule, 'getAllBonds');
  if (typeof bondCount !== 'number' || !Number.isInteger(bondCount) || bondCount < 0) throw new Error('No se pudieron leer los enlaces.');
  const kinds: Record<number, string> = { 1: 'single', 2: 'double', 3: 'triple', 4: 'aromatic' };
  const bonds: Bond[] = Array.from({ length: bondCount }, (_, i) => {
    const a = readCall(molecule, 'getBondAtom', [0, i]), b = readCall(molecule, 'getBondAtom', [1, i]);
    if (typeof a !== 'number' || typeof b !== 'number' || !atoms[a] || !atoms[b]) throw new Error('Enlace inválido en la molécula.');
    const order = readCall(molecule, 'getBondOrder', [i]);
    return { id: id(), a: atoms[a].id, b: atoms[b].id, kind: typeof order === 'number' ? kinds[order] ?? 'single' : 'single' };
  });
  const aromaticEdges = bonds.filter((bond) => bond.kind === 'aromatic');
  const used = new Set<string>();
  aromaticEdges.forEach((bond) => {
    const a = atoms.find((atom) => atom.id === bond.a), b = atoms.find((atom) => atom.id === bond.b);
    if (!a || !b) return;
    if (!used.has(a.id) && !used.has(b.id)) {
      bond.kind = 'double';
      used.add(a.id); used.add(b.id);
    } else if (!used.has(a.id) || !used.has(b.id)) {
      bond.kind = 'double';
      used.add(a.id); used.add(b.id);
    }
  });
  bonds.filter((bond) => bond.kind === 'aromatic').forEach((bond) => { bond.kind = 'single'; });
  return { atoms, bonds, notes: [] };
}
function applyCipLabels(molecule: object, atoms: Atom[]) {
  return atoms.map((atom, i) => {
    const descriptor = readCall(molecule, 'getCIPDescriptor', [i]);
    if (typeof descriptor === 'string' && /^(R|S|E|Z)$/i.test(descriptor)) return { ...atom, cip: descriptor.toUpperCase() };
    const symmetry = readCall(molecule, 'getSymmetry', [i]);
    return typeof symmetry === 'string' && /^(R|S|E|Z)$/i.test(symmetry) ? { ...atom, cip: symmetry.toUpperCase() } : atom;
  });
}
function kekulizeAromatic(drawing: Drawing): Drawing {
  const aromaticEdges = drawing.bonds.filter((bond) => bond.kind === 'aromatic');
  if (!aromaticEdges.length) return drawing;
  const used = new Set<string>();
  const bonds = drawing.bonds.map((bond) => {
    if (bond.kind !== 'aromatic') return bond;
    if (!used.has(bond.a) && !used.has(bond.b)) {
      used.add(bond.a); used.add(bond.b);
      return { ...bond, kind: 'double' };
    }
    return { ...bond, kind: 'single' };
  });
  return { ...drawing, bonds };
}
function molfileOf(drawing: Drawing, includeAtomMap = false) {
  const atomIndex = new Map(drawing.atoms.map((atom, i) => [atom.id, i + 1]));
  const lines = ['Radicraft', '  Radicraft Open-Source', '', `${drawing.atoms.length.toString().padStart(3)}${drawing.bonds.length.toString().padStart(3)}  0  0  0  0            999 V2000`];
  drawing.atoms.forEach((a, idx) => {
    const safeEl = includeAtomMap && !(a.element in atomicMass) ? 'C' : a.element.slice(0, 3);
    const mapCol = includeAtomMap ? String(idx + 1).padStart(3) : '  0';
    lines.push(`${(a.x / 40).toFixed(4).padStart(10)}${(-a.y / 40).toFixed(4).padStart(10)}${'0.0000'.padStart(10)} ${safeEl.padEnd(3)} 0  0  0  0  0  0  0  0  0${mapCol}  0  0`);
  });
  const orders: Record<string, number> = { single: 1, double: 2, triple: 3, aromatic: 4, wedge: 1, hash: 1, wavy: 1, dative: 1, hbond: 1 };
  drawing.bonds.forEach((b) => lines.push(`${String(atomIndex.get(b.a) ?? 1).padStart(3)}${String(atomIndex.get(b.b) ?? 1).padStart(3)}${String(orders[b.kind] ?? 1).padStart(3)}  0  0  0  0`));
  const charged = drawing.atoms.filter((a) => a.charge && a.charge !== 0);
  for (let i = 0; i < charged.length; i += 8) {
    const chunk = charged.slice(i, i + 8);
    const pairs = chunk.map((a) => `${String(atomIndex.get(a.id) ?? 1).padStart(4)}${String(a.charge).padStart(4)}`).join('');
    lines.push(`M  CHG${String(chunk.length).padStart(3)}${pairs}`);
  }
  return `${lines.join('\n')}\nM  END\n`;
}
function download(name: string, data: BlobPart, type: string) {
  const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([data], { type })); link.download = name; link.click(); window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

let oclResourcesPromise: Promise<void> | null = null;
function ensureOclResources(): Promise<void> {
  if (!oclResourcesPromise) {
    const res = readMember(OCL, 'Resources');
    const regUrl = readMember(res, 'registerFromUrl');
    if (typeof regUrl === 'function') {
      oclResourcesPromise = Promise.resolve(Reflect.apply(regUrl, res, []) as Promise<void>).catch((err) => {
        oclResourcesPromise = null;
        throw err;
      });
    } else {
      oclResourcesPromise = Promise.resolve();
    }
  }
  return oclResourcesPromise;
}

const STORAGE_KEY = 'molecula-studio-tabs-v1';
const USER_PREFS_KEY = 'radicraft-user-prefs-v1';
const CUSTOM_TEMPLATES_KEY = 'radicraft-custom-templates-v1';

const DEFAULT_OPEN_SECTIONS = {
  select: true,
  bonds: true,
  bondsMore: false,
  rings: true,
  ringsMore: false,
  tools: true,
  atoms: true,
  groupsMore: false,
  reaction: false,
  excited: false,
  stereo: false,
  orbitals: false,
};

type StoredUserPrefs = {
  lang: AppLang;
  themeMode: ThemeMode;
  customThemes: CustomThemes;
  uiScale: number;
  panelOpen: boolean;
  cipEnabled: boolean;
  documentStyle: DocumentStyle;
  openSections: typeof DEFAULT_OPEN_SECTIONS;
  gridMode: 'dots' | 'hex' | 'none';
  gridSnap: boolean;
  gridScale: number;
  gridAngle: number;
  smartGuidesEnabled: boolean;
  restoreSession: boolean;
  autoLookupIupac: boolean;
};

function loadUserPrefs(): StoredUserPrefs {
  const legacyScale = (() => {
    try {
      const v = Number(localStorage.getItem('chemraw-ui-scale-v2'));
      return Number.isFinite(v) && v >= 80 && v <= 150 ? v : 100;
    } catch {
      return 100;
    }
  })();
  const defaults: StoredUserPrefs = {
    lang: 'es',
    themeMode: 'system',
    customThemes: { dark: {}, light: {} },
    uiScale: legacyScale,
    panelOpen: true,
    cipEnabled: false,
    documentStyle: documentPresets[0],
    openSections: DEFAULT_OPEN_SECTIONS,
    gridMode: 'dots',
    gridSnap: true,
    gridScale: 100,
    gridAngle: 0,
    smartGuidesEnabled: true,
    restoreSession: true,
    autoLookupIupac: true,
  };
  try {
    const raw = localStorage.getItem(USER_PREFS_KEY) ?? localStorage.getItem('chemraw-user-prefs-v1');
    if (!raw) return defaults;
    const p = JSON.parse(raw) as Partial<StoredUserPrefs>;
    return {
      lang: p.lang === 'en' || p.lang === 'es' ? p.lang : defaults.lang,
      themeMode: p.themeMode === 'dark' || p.themeMode === 'light' || p.themeMode === 'system' ? p.themeMode : defaults.themeMode,
      customThemes: p.customThemes && typeof p.customThemes === 'object'
        ? { dark: { ...(p.customThemes.dark ?? {}) }, light: { ...(p.customThemes.light ?? {}) } }
        : { dark: {}, light: {} },
      uiScale: typeof p.uiScale === 'number' && p.uiScale >= 80 && p.uiScale <= 150 ? p.uiScale : defaults.uiScale,
      panelOpen: typeof p.panelOpen === 'boolean' ? p.panelOpen : defaults.panelOpen,
      cipEnabled: typeof p.cipEnabled === 'boolean' ? p.cipEnabled : defaults.cipEnabled,
      documentStyle: p.documentStyle && typeof p.documentStyle === 'object' ? { ...defaults.documentStyle, ...p.documentStyle } : defaults.documentStyle,
      openSections: p.openSections && typeof p.openSections === 'object' ? { ...DEFAULT_OPEN_SECTIONS, ...p.openSections } : DEFAULT_OPEN_SECTIONS,
      gridMode: p.gridMode === 'dots' || p.gridMode === 'hex' || p.gridMode === 'none' ? p.gridMode : defaults.gridMode,
      gridSnap: typeof p.gridSnap === 'boolean' ? p.gridSnap : defaults.gridSnap,
      gridScale: typeof p.gridScale === 'number' && p.gridScale >= 25 && p.gridScale <= 400 ? p.gridScale : defaults.gridScale,
      gridAngle: typeof p.gridAngle === 'number' ? p.gridAngle : defaults.gridAngle,
      smartGuidesEnabled: typeof p.smartGuidesEnabled === 'boolean' ? p.smartGuidesEnabled : defaults.smartGuidesEnabled,
      restoreSession: typeof p.restoreSession === 'boolean' ? p.restoreSession : defaults.restoreSession,
      autoLookupIupac: typeof p.autoLookupIupac === 'boolean' ? p.autoLookupIupac : defaults.autoLookupIupac,
    };
  } catch {
    return defaults;
  }
}

function loadInitialTabs(restore = true): DocTab[] {
  if (restore) {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DocTab[];
        if (Array.isArray(parsed) && parsed.length > 0 && parsed[0].drawing?.atoms) return parsed;
      }
    } catch { /* ignore */ }
  }
  return [{ id: 'tab-1', name: 'Molécula 1', drawing: initialDrawing }];
}

export default function App() {
  const initialPrefs = useMemo(loadUserPrefs, []);
  const [tabs, setTabs] = useState<DocTab[]>(() => loadInitialTabs(initialPrefs.restoreSession));
  const [activeTabId, setActiveTabId] = useState<string>(() => tabs[0]?.id ?? 'tab-1');
  const activeTab = useMemo(() => tabs.find((t) => t.id === activeTabId) ?? tabs[0], [tabs, activeTabId]);
  const drawing = activeTab.drawing;
  const setDrawing = useCallback((updater: Drawing | ((prev: Drawing) => Drawing)) => {
    setTabs((prevTabs) => prevTabs.map((t) => {
      if (t.id !== activeTabId) return t;
      const nextDrawing = typeof updater === 'function' ? updater(t.drawing) : updater;
      return { ...t, drawing: nextDrawing };
    }));
  }, [activeTabId]);
  const [restoreSession, setRestoreSession] = useState(initialPrefs.restoreSession);
  const [autoLookupIupac, setAutoLookupIupac] = useState(initialPrefs.autoLookupIupac);
  const [settingsOpen, setSettingsOpen] = useState(false);
  useEffect(() => {
    if (!restoreSession) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(tabs)); } catch { /* ignore */ }
  }, [tabs, restoreSession]);
  const [tool, setTool] = useState<Tool>('select');
  const [selected, setSelected] = useState<string[]>([]);
  const [hovered, setHovered] = useState<string | null>(null);
  const [element, setElement] = useState('C');
  const [zoom, setZoom] = useState(100);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [lang, setLang] = useState<AppLang>(initialPrefs.lang);
  const t = useCallback((key: I18nKey) => tr(lang, key), [lang]);
  const L = useCallback((es: string, en: string) => bi(lang, es, en), [lang]);
  const locColorSwatches = useMemo(() => trSwatches(lang, colorSwatches), [lang]);
  const locHaloSwatches = useMemo(() => trSwatches(lang, highlightSwatches), [lang]);
  const locCanvasBgSwatches = useMemo(() => trSwatches(lang, CANVAS_BG_SWATCHES), [lang]);
  const [themeMode, setThemeMode] = useState<ThemeMode>(initialPrefs.themeMode);
  const [customThemes, setCustomThemes] = useState<CustomThemes>(initialPrefs.customThemes);
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches),
  );
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);
  const dark = themeMode === 'dark' || (themeMode === 'system' && systemDark);
  const [uiScale, setUiScale] = useState<number>(initialPrefs.uiScale);
  const [uiScaleOpen, setUiScaleOpen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(initialPrefs.panelOpen);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [ringMenuOpen, setRingMenuOpen] = useState(false);
  const [ringTemplate, setRingTemplate] = useState<RingTemplate>(ringTemplates[0]);
  const [ringAngle, setRingAngle] = useState(0);
  const [ringCursor, setRingCursor] = useState<{ x: number; y: number } | null>(null);
  const [ringFreeDrag, setRingFreeDrag] = useState(false);
  const ringPressRef = useRef<{ x: number; y: number } | null>(null);
  const [cipEnabled, setCipEnabled] = useState(initialPrefs.cipEnabled);
  const [documentStyle, setDocumentStyle] = useState<DocumentStyle>(initialPrefs.documentStyle);
  const cpkMode = documentStyle.cpk;
  const setCpkMode = useCallback((updater: boolean | ((prev: boolean) => boolean)) => {
    setDocumentStyle((prev) => ({ ...prev, cpk: typeof updater === 'function' ? updater(prev.cpk) : updater }));
  }, []);
  const [styleMenuOpen, setStyleMenuOpen] = useState(false);
  const [stylePanelOpen, setStylePanelOpen] = useState(false);
  const [canvasHeaderOpen, setCanvasHeaderOpen] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem('radicraft-canvas-header-open') ?? localStorage.getItem('chemraw-canvas-header-open');
      return v !== '0';
    } catch { return true; }
  });
  useEffect(() => {
    try { localStorage.setItem('radicraft-canvas-header-open', canvasHeaderOpen ? '1' : '0'); } catch { /* ignore */ }
  }, [canvasHeaderOpen]);
  const styleSnapshotRef = useRef<DocumentStyle | null>(null);
  const styleSelectorRef = useRef<HTMLDivElement>(null);
  const openStylePanel = () => {
    styleSnapshotRef.current = { ...documentStyle };
    setStylePanelOpen(true);
  };
  const applyStylePanel = () => {
    styleSnapshotRef.current = null;
    setStylePanelOpen(false);
  };
  const cancelStylePanel = () => {
    if (styleSnapshotRef.current) {
      const snap = styleSnapshotRef.current;
      setDocumentStyle(snap);
      styleSnapshotRef.current = null;
    }
    setStylePanelOpen(false);
  };
  useEffect(() => {
    if (!stylePanelOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        cancelStylePanel();
      } else if (e.key === 'Enter') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'SELECT' || tag === 'BUTTON') return;
        if (tag === 'INPUT' && (e.target as HTMLInputElement).classList.contains('editable-num-input')) return;
        if (tag === 'INPUT' && (e.target as HTMLInputElement).classList.contains('hex-input')) return;
        e.preventDefault();
        applyStylePanel();
      }
    };
    const onOutside = (e: MouseEvent) => {
      if (styleSelectorRef.current && !styleSelectorRef.current.contains(e.target as Node)) {
        applyStylePanel();
      }
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('mousedown', onOutside);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('mousedown', onOutside);
    };
  }, [stylePanelOpen]);
  const [inlineLabel, setInlineLabel] = useState<{ atomId: string; value: string } | null>(null);
  const [chainStart, setChainStart] = useState<{ x: number; y: number } | null>(null);
  const [chainEnd, setChainEnd] = useState<{ x: number; y: number } | null>(null);
  const [mirrorAngle, setMirrorAngle] = useState<number>(90); // 90° = vertical mirror plane by default
  const [mirrorCursor, setMirrorCursor] = useState<{ x: number; y: number } | null>(null);
  const [orbitalAngle, setOrbitalAngle] = useState<number>(0);
  const [orbitalSize, setOrbitalSize] = useState<number>(28);
  const [orbitalShowSigns, setOrbitalShowSigns] = useState<boolean>(false);
  const [orbitalCursor, setOrbitalCursor] = useState<{ x: number; y: number; alt?: boolean } | null>(null);
  const [arrowLength, setArrowLength] = useState<number>(92);
  const [arrowWidth, setArrowWidth] = useState<number>(1.8);
  const [arrowAngle, setArrowAngle] = useState<number>(0);
  const [arrowFlip, setArrowFlip] = useState<boolean>(false);
  const [arrowCursor, setArrowCursor] = useState<{ x: number; y: number; alt?: boolean } | null>(null);
  const [cycleConfig, setCycleConfig] = useState<{ steps: 3 | 4 | 5 | 6; radius: number; preset?: 'suzuki' | 'heck'; angle: number }>({ steps: 3, radius: 115, angle: 0 });
  const [cycleCursor, setCycleCursor] = useState<{ x: number; y: number } | null>(null);
  const [chainCisIndices, setChainCisIndices] = useState<number[]>([]);
  const [chainLockedBaseAngle, setChainLockedBaseAngle] = useState<number | null>(null);
  const [chainFlip, setChainFlip] = useState<1 | -1>(1);
  const [dialog, setDialog] = useState<'smiles' | 'text' | 'name' | null>(null);
  const [dialogText, setDialogText] = useState('');
  const [textPosition, setTextPosition] = useState({ x: 460, y: 330 });
  const [notice, setNotice] = useState('');
  const [viewer3D, setViewer3D] = useState<{ atoms: Atom3D[]; xyzText: string; totalCharge: number } | null>(null);
  const [compChemData, setCompChemData] = useState<{ atoms: Atom3D[]; totalCharge: number } | null>(null);
  const [compChemResults, setCompChemResults] = useState<{ filename: string; analysis: CompChemOutputAnalysis } | null>(null);
  const [energyProfileOpen, setEnergyProfileOpen] = useState(false);
  const [customTemplates, setCustomTemplates] = useState<CustomTemplateData[]>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_TEMPLATES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CustomTemplateData[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch { /* ignore */ }
    return [];
  });
  useEffect(() => {
    try { localStorage.setItem(CUSTOM_TEMPLATES_KEY, JSON.stringify(customTemplates)); } catch { /* ignore */ }
  }, [customTemplates]);
  const [iupacName, setIupacName] = useState<{ smiles: string; value: string; inchiKey: string; loading: boolean }>({ smiles: '', value: '', inchiKey: '', loading: false });
  const iupacCacheRef = useRef<Map<string, { name: string; inchiKey: string }>>(new Map());
  const [calcBusy, setCalcBusy] = useState<{ label: string } | null>(null);
  const conformerWorkerRef = useRef<Worker | null>(null);
  const cancelConformerCalc = useCallback(() => {
    if (conformerWorkerRef.current) {
      conformerWorkerRef.current.terminate();
      conformerWorkerRef.current = null;
    }
    setCalcBusy(null);
    setNotice('Cálculo 3D cancelado');
  }, []);
  useEffect(() => {
    if (!calcBusy) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey)) {
        e.preventDefault();
        e.stopPropagation();
        cancelConformerCalc();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [calcBusy, cancelConformerCalc]);
  const [quickImportOpen, setQuickImportOpen] = useState(false);
  const [cheatsheetOpen, setCheatsheetOpen] = useState(false);
  const [rotationDialog, setRotationDialog] = useState<'ring' | 'selection' | 'mirror' | 'orbital' | 'arrow' | null>(null);
  const [rotationInput, setRotationInput] = useState('30');
  const [scaleDialogOpen, setScaleDialogOpen] = useState(false);
  const [scaleInput, setScaleInput] = useState('125');
  const [activeColor, setActiveColor] = useState('');
  const [activeHalo, setActiveHalo] = useState('');
  const [openSections, setOpenSections] = useState(initialPrefs.openSections);
  const [ringSearch, setRingSearch] = useState('');
  const [openRingCats, setOpenRingCats] = useState<Record<string, boolean>>({});
  const toggleRingCat = (cat: string) => setOpenRingCats((prev) => ({ ...prev, [cat]: !prev[cat] }));
  const toggleSection = (key: keyof typeof openSections) => setOpenSections((s) => ({ ...s, [key]: !s[key] }));
  const [editingNote, setEditingNote] = useState<Note | null>(null);
  const [latexModal, setLatexModal] = useState<{ noteId?: string; x: number; y: number; tex: string; fontSize: number; color: string } | null>(null);
  const [textModal, setTextModal] = useState<{ noteId?: string; x: number; y: number; text: string; fontFamily: string; fontSize: number; bold: boolean; italic: boolean; underline: boolean; textAlign: 'start' | 'middle' | 'end'; color: string } | null>(null);
  const [, setLatexTick] = useState(0);
  useEffect(() => {
    const missing = drawing.notes.filter((n) => n.kind === 'latex' && n.text && !getCachedLatexSvg(n.text));
    if (!missing.length) return;
    let cancelled = false;
    void Promise.all(missing.map((n) => renderLatexToSvgAsync(n.text ?? ''))).then(() => {
      if (!cancelled) setLatexTick((t) => t + 1);
    });
    return () => { cancelled = true; };
  }, [drawing.notes]);
  const [renamingTab, setRenamingTab] = useState<{ id: string; value: string } | null>(null);
  const [tracingImage, setTracingImage] = useState<{ url: string; opacity: number } | null>(null);
  const [internalClipboard, setInternalClipboard] = useState<{ atoms: Atom[]; bonds: Bond[]; notes: Note[] } | null>(null);
  const [spacePanning, setSpacePanning] = useState(false);
  const panDragRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const pinchRef = useRef<{ dist: number; cx: number; cy: number; startZoom: number; startPan: { x: number; y: number } } | null>(null);
  const rotDragRef = useRef<{ cx: number; cy: number; startAngle: number; origAtoms: Map<string, { x: number; y: number }>; origNotes: Map<string, { x: number; y: number; angle: number }> } | null>(null);
  const scaleDragRef = useRef<{ cx: number; cy: number; startDist: number; origAtoms: Map<string, { x: number; y: number }>; origNotes: Map<string, { x: number; y: number; size?: number; length?: number; radius?: number; width?: number; height?: number; fontSize?: number }> } | null>(null);
  const [draggingFile, setDraggingFile] = useState(false);
  const [gridMode, setGridMode] = useState<'dots' | 'hex' | 'none'>(initialPrefs.gridMode);
  const [gridSnap, setGridSnap] = useState(initialPrefs.gridSnap);
  const [gridScale, setGridScale] = useState(initialPrefs.gridScale);
  const [gridAngle, setGridAngle] = useState(initialPrefs.gridAngle);
  const [gridPopoverOpen, setGridPopoverOpen] = useState(false);
  const [smartGuidesEnabled, setSmartGuidesEnabled] = useState(initialPrefs.smartGuidesEnabled);
  useEffect(() => {
    const prefs: StoredUserPrefs = {
      lang,
      themeMode,
      customThemes,
      uiScale,
      panelOpen,
      cipEnabled,
      documentStyle,
      openSections,
      gridMode,
      gridSnap,
      gridScale,
      gridAngle,
      smartGuidesEnabled,
      restoreSession,
      autoLookupIupac,
    };
    try {
      localStorage.setItem(USER_PREFS_KEY, JSON.stringify(prefs));
      localStorage.setItem('chemraw-ui-scale-v2', String(uiScale));
    } catch { /* ignore */ }
  }, [lang, themeMode, customThemes, uiScale, panelOpen, cipEnabled, documentStyle, openSections, gridMode, gridSnap, gridScale, gridAngle, smartGuidesEnabled, restoreSession, autoLookupIupac]);
  const [activeGuides, setActiveGuides] = useState<{ x?: number; y?: number }>({});
  const [history, setHistory] = useState<Drawing[]>([]);
  const [future, setFuture] = useState<Drawing[]>([]);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const [marquee, setMarquee] = useState<{ x: number; y: number; ex: number; ey: number } | null>(null);
  const [lassoPoints, setLassoPoints] = useState<Array<{ x: number; y: number }> | null>(null);
  const [eraseCursor, setEraseCursor] = useState<{ x: number; y: number } | null>(null);
  const erasingRef = useRef(false);
  const erasedAnyRef = useRef(false);
  const [bondStart, setBondStart] = useState<string | null>(null);
  const [bondPreview, setBondPreview] = useState<{ x1: number; y1: number; x2: number; y2: number; targetId?: string } | null>(null);
  const bondDrag = useRef<{ startId: string | null; start: { x: number; y: number }; intent: 'bond' | 'atom'; endpointElement: string; shiftKey: boolean } | null>(null);
  const dragSnapshot = useRef<Drawing | null>(null);
  const movedPointer = useRef(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const atomMap = useMemo(() => new Map(drawing.atoms.map((a) => [a.id, a])), [drawing.atoms]);
  const fallbackProperties = useMemo(() => calcFormula(drawing.atoms, drawing.bonds), [drawing.atoms, drawing.bonds]);
  const engineMolecule = useMemo(() => {
    if (!drawing.atoms.length) return null;
    try { return OCL.Molecule.fromMolfile(molfileOf(expandSuperatomsForEngine(drawing))); } catch { return null; }
  }, [drawing]);
  const properties = useMemo(() => engineMolecule ? engineMetrics(engineMolecule) : { formula: undefined, exactMass: undefined, molecularWeight: undefined }, [engineMolecule]);
  const formula = properties.formula ? formulaWithSubscripts(properties.formula) : fallbackProperties.formula;
  const exactMass = properties.exactMass ?? fallbackProperties.mass;
  const molecularWeight = properties.molecularWeight ?? fallbackProperties.mass;
  const canonicalSmiles = useMemo(() => {
    const value = engineMolecule ? readCall(engineMolecule, 'toSmiles') : undefined;
    return typeof value === 'string' ? value : '';
  }, [engineMolecule]);
  const selectionAtoms = useMemo(() => {
    const ids = new Set<string>();
    selected.forEach((id) => {
      if (drawing.atoms.some((atom) => atom.id === id)) ids.add(id);
    });
    drawing.bonds.forEach((bond) => {
      if (selected.includes(bond.id)) { ids.add(bond.a); ids.add(bond.b); }
    });
    return drawing.atoms.filter((atom) => ids.has(atom.id));
  }, [drawing, selected]);
  const selectionDrawing = useMemo<Drawing>(() => {
    const ids = new Set(selectionAtoms.map((atom) => atom.id));
    return { atoms: selectionAtoms, bonds: drawing.bonds.filter((bond) => ids.has(bond.a) && ids.has(bond.b)), notes: [] };
  }, [drawing.bonds, selectionAtoms]);
  const selectionEngine = useMemo(() => {
    if (!selectionAtoms.length) return null;
    try { return OCL.Molecule.fromMolfile(molfileOf(expandSuperatomsForEngine(selectionDrawing))); } catch { return null; }
  }, [selectionAtoms.length, selectionDrawing]);
  const selectionMetrics = useMemo(() => selectionEngine ? engineMetrics(selectionEngine) : null, [selectionEngine]);
  const selectionCanonical = useMemo(() => selectionEngine ? readCall(selectionEngine, 'toSmiles') : undefined, [selectionEngine]);
  const activeFormula = selectionAtoms.length ? (selectionMetrics?.formula ? formulaWithSubscripts(selectionMetrics.formula) : calcFormula(selectionDrawing.atoms, selectionDrawing.bonds).formula) : formula;
  const activeExactMass = selectionAtoms.length ? (selectionMetrics?.exactMass ?? calcFormula(selectionDrawing.atoms, selectionDrawing.bonds).mass) : exactMass;
  const activeMolecularWeight = selectionAtoms.length ? (selectionMetrics?.molecularWeight ?? calcFormula(selectionDrawing.atoms, selectionDrawing.bonds).mass) : molecularWeight;
  const activeCanonicalSmiles = selectionAtoms.length ? (typeof selectionCanonical === 'string' ? selectionCanonical : '') : canonicalSmiles;
  const propertyScope = selectionAtoms.length ? L('Selección', 'Selection') : L('Documento completo', 'Full document');
  const moleculeComponentCount = useMemo(() => {
    if (!drawing.atoms.length) return 0;
    const adj = new Map<string, string[]>(drawing.atoms.map((a) => [a.id, []]));
    drawing.bonds.forEach((b) => {
      adj.get(b.a)?.push(b.b);
      adj.get(b.b)?.push(b.a);
    });
    const visited = new Set<string>();
    let count = 0;
    for (const atom of drawing.atoms) {
      if (visited.has(atom.id)) continue;
      count += 1;
      const queue = [atom.id];
      while (queue.length) {
        const cur = queue.pop()!;
        if (visited.has(cur)) continue;
        visited.add(cur);
        for (const nb of adj.get(cur) ?? []) {
          if (!visited.has(nb)) queue.push(nb);
        }
      }
    }
    return count;
  }, [drawing.atoms, drawing.bonds]);
  const showMolecularAnalysis = selectionAtoms.length > 0 || moleculeComponentCount === 1;

  // Automatic stereochemical isomer detector when 2 molecules are selected (or 2 exist on canvas)
  const isomerRelation = useMemo(() => {
    const scopeAtoms = selectionAtoms.length > 0 ? selectionAtoms : drawing.atoms;
    if (scopeAtoms.length < 2) return null;
    const scopeIds = new Set(scopeAtoms.map((a) => a.id));
    const scopeBonds = drawing.bonds.filter((b) => scopeIds.has(b.a) && scopeIds.has(b.b));
    const adj = new Map<string, string[]>();
    scopeAtoms.forEach((a) => adj.set(a.id, []));
    scopeBonds.forEach((b) => {
      adj.get(b.a)?.push(b.b);
      adj.get(b.b)?.push(b.a);
    });
    const visited = new Set<string>();
    const comps: Drawing[] = [];
    for (const a of scopeAtoms) {
      if (visited.has(a.id)) continue;
      const queue = [a.id];
      visited.add(a.id);
      const compIds = new Set<string>([a.id]);
      while (queue.length) {
        const cur = queue.pop()!;
        for (const nb of adj.get(cur) ?? []) {
          if (!visited.has(nb)) { visited.add(nb); compIds.add(nb); queue.push(nb); }
        }
      }
      comps.push({
        atoms: scopeAtoms.filter((at) => compIds.has(at.id)),
        bonds: scopeBonds.filter((bn) => compIds.has(bn.a) && compIds.has(bn.b)),
        notes: [],
      });
    }
    if (comps.length !== 2) return null;
    return detectIsomerRelation(comps[0], comps[1], lang);
  }, [selectionAtoms, drawing.atoms, drawing.bonds, lang]);

  // Automatic IUPAC name + InChIKey lookup (PubChem -> NCI Cactus fallback) with debounce & in-memory cache
  useEffect(() => {
    const smi = autoLookupIupac && showMolecularAnalysis ? activeCanonicalSmiles.trim() : '';
    if (!smi) {
      setIupacName({ smiles: '', value: '', inchiKey: '', loading: false });
      return;
    }
    const cached = iupacCacheRef.current.get(smi);
    if (cached !== undefined) {
      setIupacName({ smiles: smi, value: cached.name, inchiKey: cached.inchiKey, loading: false });
      return;
    }
    const controller = new AbortController();
    setIupacName({ smiles: smi, value: '', inchiKey: '', loading: true });
    const timer = window.setTimeout(async () => {
      let found = '';
      let foundKey = '';
      try {
        const resp = await fetch(
          `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/smiles/${encodeURIComponent(smi)}/property/IUPACName,InChIKey/JSON`,
          { signal: controller.signal },
        );
        if (resp.ok) {
          const data = await resp.json() as { PropertyTable?: { Properties?: Array<{ IUPACName?: string; InChIKey?: string }> } };
          found = data.PropertyTable?.Properties?.[0]?.IUPACName?.trim() ?? '';
          foundKey = data.PropertyTable?.Properties?.[0]?.InChIKey?.trim() ?? '';
        }
      } catch { /* fallback below */ }
      if (!found && !controller.signal.aborted) {
        try {
          const cactus = await fetch(
            `https://cactus.nci.nih.gov/chemical/structure/${encodeURIComponent(smi)}/iupac_name`,
            { signal: controller.signal },
          );
          if (cactus.ok) {
            const txt = (await cactus.text()).trim().split(/\r?\n/)[0]?.trim() ?? '';
            if (txt && !txt.startsWith('<')) found = txt;
          }
        } catch { /* ignore */ }
      }
      if (!controller.signal.aborted) {
        iupacCacheRef.current.set(smi, { name: found, inchiKey: foundKey });
        setIupacName({ smiles: smi, value: found, inchiKey: foundKey, loading: false });
      }
    }, 450);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [autoLookupIupac, showMolecularAnalysis, activeCanonicalSmiles]);
  const activeCalc = useMemo(() => selectionAtoms.length ? calcFormula(selectionDrawing.atoms, selectionDrawing.bonds) : fallbackProperties, [selectionAtoms.length, selectionDrawing, fallbackProperties]);
  const elementalAnalysis = useMemo(() => calcElementalAnalysis(activeCalc.counts), [activeCalc.counts]);
  const physChem = useMemo(() => calcPhysChemProperties(selectionAtoms.length ? selectionEngine : engineMolecule), [selectionAtoms.length, selectionEngine, engineMolecule]);
  const msAdducts = useMemo(() => calcMsAdducts(activeExactMass), [activeExactMass]);
  const structureWarnings = useMemo(() => validateDrawingStructure(drawing, fallbackProperties.invalid, lang), [drawing, fallbackProperties.invalid, lang]);
  const selectedExpandableAtom = useMemo(() => {
    if (selected.length !== 1) return null;
    const atom = atomMap.get(selected[0]);
    if (!atom) return null;
    const gKey = normalizeGroupKey(atom.element);
    return GROUP_DEFINITIONS[gKey] ? { atom, group: GROUP_DEFINITIONS[gKey] } : null;
  }, [selected, atomMap]);

  const commit = useCallback((next: Drawing) => {
    setHistory((h) => [...h.slice(-49), drawing]); setFuture([]); setDrawing(next);
  }, [drawing]);
  const undo = useCallback(() => { setHistory((h) => { const previous = h[h.length - 1]; if (previous) { setFuture((f) => [drawing, ...f]); setDrawing(previous); return h.slice(0, -1); } return h; }); }, [drawing]);
  const redo = useCallback(() => { setFuture((f) => { const next = f[0]; if (next) { setHistory((h) => [...h, drawing]); setDrawing(next); return f.slice(1); } return f; }); }, [drawing]);
  const point = (event: { clientX: number; clientY: number }) => {
    const rect = svgRef.current?.getBoundingClientRect(); if (!rect) return { x: 0, y: 0 };
    return { x: (event.clientX - rect.left - pan.x) * 100 / zoom, y: (event.clientY - rect.top - pan.y) * 100 / zoom };
  };
  const nearestAtom = (p: { x: number; y: number }) => drawing.atoms.find((a) => Math.hypot(a.x - p.x, a.y - p.y) < 15);
  const nearestBond = (p: { x: number; y: number }): Bond | null => {
    let found: Bond | null = null, best = 14;
    drawing.bonds.forEach((bond) => {
      const a = atomMap.get(bond.a), b = atomMap.get(bond.b); if (!a || !b) return;
      const dx = b.x - a.x, dy = b.y - a.y, lengthSq = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq));
      const distance = Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
      if (distance < best) { best = distance; found = bond; }
    });
    return found;
  };
  const smartSproutAngle = (atom: Atom) => {
    const connected = drawing.bonds.flatMap((bond) => {
      if (bond.a === atom.id) { const target = atomMap.get(bond.b); return target ? [Math.atan2(target.y - atom.y, target.x - atom.x)] : []; }
      if (bond.b === atom.id) { const target = atomMap.get(bond.a); return target ? [Math.atan2(target.y - atom.y, target.x - atom.x)] : []; }
      return [];
    });
    if (connected.length === 0) return -Math.PI / 6;
    if (connected.length === 1) {
      const base = connected[0];
      const candidates = [base + 2 * Math.PI / 3, base - 2 * Math.PI / 3];
      const score = (angle: number) => {
        const p = { x: atom.x + Math.cos(angle) * BOND_LENGTH, y: atom.y + Math.sin(angle) * BOND_LENGTH };
        const crowd = drawing.atoms.reduce((sum, other) => sum + 1 / (1 + Math.hypot(other.x - p.x, other.y - p.y)), 0);
        return crowd + (Math.sin(angle) > 0 ? 0.15 : 0);
      };
      return candidates.sort((a, b) => score(a) - score(b))[0];
    }
    if (connected.length === 2) {
      const first = connected[0], second = connected[1];
      const outward = first + Math.PI + second;
      const sumX = Math.cos(first) + Math.cos(second), sumY = Math.sin(first) + Math.sin(second);
      let angle = Math.atan2(-sumY, -sumX);
      if (Math.hypot(sumX, sumY) < 0.001) angle = outward / 2;
      const clockwise = { x: atom.x + Math.cos(angle) * BOND_LENGTH, y: atom.y + Math.sin(angle) * BOND_LENGTH };
      const reverse = { x: atom.x + Math.cos(angle + Math.PI) * BOND_LENGTH, y: atom.y + Math.sin(angle + Math.PI) * BOND_LENGTH };
      const crowd = (p: { x: number; y: number }) => drawing.atoms.reduce((n, other) => n + 1 / (1 + Math.hypot(other.x - p.x, other.y - p.y)), 0);
      return crowd(clockwise) <= crowd(reverse) ? angle : angle + Math.PI;
    }
    const sorted = connected.map((angle) => ((angle % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)).sort((a, b) => a - b);
    let largestGap = -1, gapStart = sorted[0];
    for (let i = 0; i < sorted.length; i += 1) {
      const start = sorted[i], end = i === sorted.length - 1 ? sorted[0] + 2 * Math.PI : sorted[i + 1];
      const gap = end - start;
      if (gap > largestGap) { largestGap = gap; gapStart = start; }
    }
    return gapStart + largestGap / 2;
  };
  const sproutFromAtom = (atom: Atom, kind: string, endpointElement = 'C') => {
    const angle = smartSproutAngle(atom);
    let endpoint = { x: atom.x + Math.cos(angle) * BOND_LENGTH, y: atom.y + Math.sin(angle) * BOND_LENGTH };
    const target = nearestAtom(endpoint);
    if (target && target.id !== atom.id) endpoint = { x: target.x, y: target.y };
    const targetId = target?.id;
    const newId = id();
    const endpointId = targetId ?? newId;
    if (targetId && drawing.bonds.some((bond) => (bond.a === atom.id && bond.b === targetId) || (bond.b === atom.id && bond.a === targetId))) return;
    commit({ ...drawing, atoms: targetId ? drawing.atoms : [...drawing.atoms, { id: newId, ...endpoint, element: endpointElement }], bonds: [...drawing.bonds, { id: id(), a: atom.id, b: endpointId, kind }] });
  };
  const regularRingOnEdge = (a: Atom, b: Atom, size: number, toward: { x: number; y: number }) => {
    const dx = b.x - a.x, dy = b.y - a.y;
    const edgeLen = Math.hypot(dx, dy) || BOND_LENGTH;
    const cross = dx * (toward.y - (a.y + b.y) / 2) - dy * (toward.x - (a.x + b.x) / 2);
    const turn = (cross >= 0 ? 1 : -1) * Math.PI * 2 / size;
    const points = [{ x: a.x, y: a.y }];
    let x = a.x, y = a.y, angle = Math.atan2(dy, dx);
    for (let i = 1; i < size; i += 1) {
      x += edgeLen * Math.cos(angle); y += edgeLen * Math.sin(angle);
      points.push({ x, y }); angle += turn;
    }
    return points;
  };
  const HEX_W = BOND_LENGTH * Math.sqrt(3);
  const HEX_H = BOND_LENGTH * 3;
  const snapToHexPoint = (p: { x: number; y: number }, mode: 'vertex' | 'center', threshold = 22) => {
    if (gridMode !== 'hex' || !gridSnap) return p;
    const gScale = gridScale / 100;
    const sBond = BOND_LENGTH * gScale;
    const sW = sBond * Math.sqrt(3);
    const sH = sBond * 3;
    const rad = (gridAngle * Math.PI) / 180;
    const cos = Math.cos(rad), sin = Math.sin(rad);
    const u = p.x * cos + p.y * sin;
    const v = -p.x * sin + p.y * cos;
    const tx = Math.floor(u / sW);
    const ty = Math.floor(v / sH);
    const localPts: Array<[number, number]> = mode === 'center'
      ? [[sW / 2, sBond * 1.5], [0, 0]]
      : [[sW / 2, sBond * 0.5], [0, sBond], [0, sBond * 2], [sW / 2, sBond * 2.5]];
    let best = p;
    let bestD = threshold * Math.max(0.8, gScale);
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        const bx = (tx + dx) * sW;
        const by = (ty + dy) * sH;
        for (const [lx, ly] of localPts) {
          const cu = bx + lx;
          const cv = by + ly;
          const cx = cu * cos - cv * sin;
          const cy = cu * sin + cv * cos;
          const d = Math.hypot(cx - p.x, cy - p.y);
          if (d < bestD) { bestD = d; best = { x: cx, y: cy }; }
        }
      }
    }
    return best;
  };
  const rotatePointsAround = (atoms: Atom[], cx: number, cy: number, deg: number) => {
    if (!deg) return atoms;
    const rad = (deg * Math.PI) / 180;
    const cos = Math.cos(rad), sin = Math.sin(rad);
    return atoms.map((a) => {
      const dx = a.x - cx, dy = a.y - cy;
      return { ...a, x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
    });
  };
  const findSnapBond = (p: { x: number; y: number }, maxDist = 28): Bond | null => {
    let best: Bond | null = null;
    let bestD = maxDist;
    for (const bond of drawing.bonds) {
      const a = atomMap.get(bond.a), b = atomMap.get(bond.b);
      if (!a || !b) continue;
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const dMid = Math.hypot(p.x - mx, p.y - my);
      if (dMid < bestD) { bestD = dMid; best = bond; }
    }
    return best;
  };
  const snapGeomToExistingAtoms = (geom: { atoms: Atom[]; bonds: Bond[] }, threshold = 24) => {
    if (!drawing.atoms.length || !geom.atoms.length) return geom;
    let bestDx = 0, bestDy = 0, bestScore = -1, bestDist = threshold;
    for (const ga of geom.atoms) {
      for (const ea of drawing.atoms) {
        const d = Math.hypot(ea.x - ga.x, ea.y - ga.y);
        if (d > threshold) continue;
        const dx = ea.x - ga.x, dy = ea.y - ga.y;
        let matches = 0;
        for (const ga2 of geom.atoms) {
          const sx = ga2.x + dx, sy = ga2.y + dy;
          if (drawing.atoms.some((ea2) => Math.hypot(ea2.x - sx, ea2.y - sy) <= 10)) matches += 1;
        }
        if (matches > bestScore || (matches === bestScore && d < bestDist)) {
          bestScore = matches;
          bestDist = d;
          bestDx = dx;
          bestDy = dy;
        }
      }
    }
    if (bestScore < 1) return geom;
    return {
      atoms: geom.atoms.map((a) => ({ ...a, x: a.x + bestDx, y: a.y + bestDy })),
      bonds: geom.bonds,
    };
  };
  const makeRingGeometry = (template: RingTemplate, p: { x: number; y: number }, freePlace = false) => {
    if (template.custom) {
      const centerPt = (!freePlace && gridMode === 'hex') ? snapToHexPoint(p, 'center', 30) : p;
      const totalAngle = ringAngle + (gridMode === 'hex' && !freePlace ? gridAngle : 0);
      const rad = (totalAngle * Math.PI) / 180;
      const cos = Math.cos(rad), sin = Math.sin(rad);
      const atoms: Atom[] = template.custom.atoms.map((a) => ({
        id: id(),
        x: centerPt.x + a.dx * cos - a.dy * sin,
        y: centerPt.y + a.dx * sin + a.dy * cos,
        element: a.element,
        ...(a.charge ? { charge: a.charge } : {}),
      }));
      const bonds: Bond[] = template.custom.bonds
        .filter(([i, j]) => atoms[i] && atoms[j])
        .map(([i, j, kind]) => ({ id: id(), a: atoms[i].id, b: atoms[j].id, kind }));
      return freePlace ? { atoms, bonds } : snapGeomToExistingAtoms({ atoms, bonds }, 24);
    }
    // Magnetic edge fusion for simple polygons when hovering near an existing bond
    if (!freePlace && !template.smiles && !template.special && !template.fused && drawing.bonds.length > 0) {
      const snapBond = findSnapBond(p, 30);
      if (snapBond) {
        const a = atomMap.get(snapBond.a), b = atomMap.get(snapBond.b);
        if (a && b) {
          const pts = regularRingOnEdge(a, b, template.n, p);
          const ringAtoms: Atom[] = pts.map((pt, i) => {
            let el = 'C';
            if (i >= 2) {
              if (template.el === 'N' || template.el === 'O' || template.el === 'S') el = i === 2 ? template.el : 'C';
              if (template.el === 'NH') el = i === 2 ? 'N' : 'C';
              if (template.el === 'imid' && (i === 2 || i === 4)) el = 'N';
            }
            return { id: id(), ...pt, element: el };
          });
          const sharedIsDouble = snapBond.kind === 'double';
          const ringBonds: Bond[] = ringAtoms.map((atom, i) => {
            const next = ringAtoms[(i + 1) % ringAtoms.length];
            let kind = 'single';
            if (template.aromatic && i > 0) {
              if (template.n === 6) {
                kind = sharedIsDouble ? (i === 2 || i === 4 ? 'double' : 'single') : (i === 1 || i === 3 || i === 5 ? 'double' : 'single');
              } else if (template.n === 5) {
                kind = (i === 2 || i === 4) ? 'double' : 'single';
              }
            }
            return { id: id(), a: atom.id, b: next.id, kind };
          });
          return { atoms: ringAtoms, bonds: ringBonds };
        }
      }
    }
    if (template.smiles) {
      const centerPt = (!freePlace && gridMode === 'hex') ? snapToHexPoint(p, 'center', 30) : p;
      const effLen = (!freePlace && gridMode === 'hex') ? BOND_LENGTH * (gridScale / 100) : BOND_LENGTH;
      const totalAngle = ringAngle + (gridMode === 'hex' && !freePlace ? gridAngle : 0);
      const built = buildTemplateFromSmiles(template.smiles, centerPt, effLen, totalAngle) ?? { atoms: [], bonds: [] };
      return freePlace ? built : snapGeomToExistingAtoms(built, 24);
    }
    if (template.special === 'chair') {
      const chairPts = [
        { x: p.x - 58, y: p.y + 8 },
        { x: p.x - 18, y: p.y - 16 },
        { x: p.x + 32, y: p.y - 3 },
        { x: p.x + 58, y: p.y - 24 },
        { x: p.x + 18, y: p.y + 19 },
        { x: p.x - 32, y: p.y + 5 },
      ];
      const atoms = rotatePointsAround(chairPts.map((pt) => ({ id: id(), ...pt, element: 'C' })), p.x, p.y, ringAngle);
      const bonds = atoms.map((a, i) => ({ id: id(), a: a.id, b: atoms[(i + 1) % 6].id, kind: 'single' }));
      return { atoms, bonds };
    }
    if (template.special === 'anthracene' || template.special === 'quinoline') {
      const r = BOND_LENGTH / (2 * Math.sin(Math.PI / 6));
      const dx = r * Math.sqrt(3);
      const count = template.special === 'anthracene' ? 3 : 2;
      const startX = p.x - ((count - 1) * dx) / 2;
      const atoms: Atom[] = [];
      const bonds: Bond[] = [];
      const findOrAdd = (pt: { x: number; y: number }, el = 'C') => {
        const hit = atoms.find((a) => Math.hypot(a.x - pt.x, a.y - pt.y) < 6);
        if (hit) return hit;
        const created = { id: id(), ...pt, element: el };
        atoms.push(created);
        return created;
      };
      const edgeSet = new Set<string>();
      for (let k = 0; k < count; k += 1) {
        const pts = polygon(startX + k * dx, p.y, 6, r, -Math.PI / 2);
        const ringAtoms = pts.map((pt, i) => findOrAdd(pt, template.special === 'quinoline' && k === 1 && i === 2 ? 'N' : 'C'));
        ringAtoms.forEach((a, i) => {
          const b = ringAtoms[(i + 1) % 6];
          const key = [a.id, b.id].sort().join(':');
          if (edgeSet.has(key)) return;
          edgeSet.add(key);
          const isDouble = k === 0 ? i % 2 === 0 : (i === 0 || i === 2 || (k === count - 1 && i === 4));
          bonds.push({ id: id(), a: a.id, b: b.id, kind: isDouble ? 'double' : 'single' });
        });
      }
      return { atoms: rotatePointsAround(atoms, p.x, p.y, ringAngle), bonds };
    }
    if (template.special === 'biphenyl') {
      const r = BOND_LENGTH / (2 * Math.sin(Math.PI / 6));
      const leftPts = polygon(p.x - r - BOND_LENGTH * 0.5, p.y, 6, r, 0);
      const rightPts = polygon(p.x + r + BOND_LENGTH * 0.5, p.y, 6, r, 0);
      const leftAtoms = leftPts.map((pt) => ({ id: id(), ...pt, element: 'C' }));
      const rightAtoms = rightPts.map((pt) => ({ id: id(), ...pt, element: 'C' }));
      const bonds: Bond[] = [
        ...leftAtoms.map((a, i) => ({ id: id(), a: a.id, b: leftAtoms[(i + 1) % 6].id, kind: i % 2 === 0 ? 'double' : 'single' })),
        ...rightAtoms.map((a, i) => ({ id: id(), a: a.id, b: rightAtoms[(i + 1) % 6].id, kind: i % 2 === 0 ? 'double' : 'single' })),
        { id: id(), a: leftAtoms[0].id, b: rightAtoms[3].id, kind: 'single' },
      ];
      return { atoms: rotatePointsAround([...leftAtoms, ...rightAtoms], p.x, p.y, ringAngle), bonds };
    }
    const anchor = freePlace ? undefined : nearestAtom(p);
    const edge = freePlace || anchor ? null : nearestBond(p);
    const edgeAtoms = edge ? [atomMap.get(edge.a), atomMap.get(edge.b)] : [];
    const edgeA = edgeAtoms[0], edgeB = edgeAtoms[1];
    const radius = BOND_LENGTH / (2 * Math.sin(Math.PI / template.n));
    let points: { x: number; y: number }[];
    if (edgeA && edgeB) points = regularRingOnEdge(edgeA, edgeB, template.n, p);
    else if (anchor) {
      const direction = smartSproutAngle(anchor);
      const center = { x: anchor.x + Math.cos(direction) * radius, y: anchor.y + Math.sin(direction) * radius };
      points = polygon(center.x, center.y, template.n, radius, direction + Math.PI);
    } else {
      const centerPt = (!freePlace && gridMode === 'hex' && gridSnap) ? snapToHexPoint(p, 'center', 30) : p;
      const isFlatGrid = gridMode === 'hex' && gridSnap && (Math.abs((gridAngle % 60) - 30) < 2);
      const baseOffset = isFlatGrid
        ? (template.n === 6 ? 0 : Math.PI / 2 - Math.PI / template.n)
        : -Math.PI / 2 + (gridMode === 'hex' && gridSnap ? (gridAngle * Math.PI) / 180 : 0);
      const effRadius = gridMode === 'hex' && gridSnap && !freePlace ? (BOND_LENGTH * (gridScale / 100)) / (2 * Math.sin(Math.PI / template.n)) : radius;
      points = polygon(centerPt.x, centerPt.y, template.n, effRadius, baseOffset + (ringAngle * Math.PI) / 180);
    }
    const center = points.reduce((sum, pt) => ({ x: sum.x + pt.x / points.length, y: sum.y + pt.y / points.length }), { x: 0, y: 0 });
    const ringSpecs: Array<{ pts: { x: number; y: number }[]; isSecond?: boolean; ringSize: number }> = [{ pts: points, ringSize: template.n }];
    if ((template.fused && template.n === 6) || template.special === 'indole') {
      let outerEdge = 0, farthest = -Infinity;
      points.forEach((pt, i) => {
        const next = points[(i + 1) % points.length];
        const distance = Math.hypot((pt.x + next.x) / 2 - center.x, (pt.y + next.y) / 2 - center.y);
        if (distance > farthest) { farthest = distance; outerEdge = i; }
      });
      const a = { id: id(), ...points[outerEdge], element: 'C' };
      const b = { id: id(), ...points[(outerEdge + 1) % points.length], element: 'C' };
      const midpoint = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const outside = { x: midpoint.x + midpoint.x - center.x, y: midpoint.y + midpoint.y - center.y };
      const secondSize = template.special === 'indole' ? 5 : 6;
      ringSpecs.push({ pts: regularRingOnEdge(a, b, secondSize, outside), isSecond: true, ringSize: secondSize });
    }
    const atoms: Atom[] = [], bonds: Bond[] = [];
    ringSpecs.forEach(({ pts, isSecond, ringSize }) => {
      const ringAtoms = pts.map((pt, i) => {
        let el = 'C';
        if (!isSecond && !template.special) {
          if (template.el === 'N' || template.el === 'O' || template.el === 'S') el = i === 0 ? template.el : 'C';
          if (template.el === 'NH') el = i === 0 ? 'N' : 'C';
          if (template.el === 'imid' && (i === 0 || i === 2)) el = 'N';
        }
        if (isSecond && template.special === 'indole' && i === 4) el = 'N';
        const atom = { id: id(), ...pt, element: el };
        atoms.push(atom);
        return atom;
      });
      ringAtoms.forEach((atom, i) => {
        const next = ringAtoms[(i + 1) % ringAtoms.length];
        let kind = 'single';
        if (template.aromatic) {
          if (ringSize === 6) {
            if (!isSecond) kind = i % 2 === 0 ? 'double' : 'single';
            else kind = (i === 2 || i === 4) ? 'double' : 'single';
          } else if (ringSize === 5) {
            if (template.special === 'indole') kind = i === 2 ? 'double' : 'single';
            else if (template.el === 'imid') kind = (i === 1 || i === 3) ? 'double' : 'single';
            else kind = (i === 1 || i === 3) ? 'double' : 'single';
          }
        }
        bonds.push({ id: id(), a: atom.id, b: next.id, kind });
      });
    });
    return freePlace ? { atoms, bonds } : snapGeomToExistingAtoms({ atoms, bonds }, 22);
  };
  const placeRing = (p: { x: number; y: number }, freePlace = false) => {
    const geometry = makeRingGeometry(ringTemplate, p, freePlace);
    const atomIds = new Map<string, string>();
    const addedAtoms: Atom[] = [];
    geometry.atoms.forEach((atom) => {
      const existing = drawing.atoms.find((candidate) => Math.hypot(candidate.x - atom.x, candidate.y - atom.y) <= 12);
      if (existing) atomIds.set(atom.id, existing.id);
      else { const created = { ...atom, id: id() }; atomIds.set(atom.id, created.id); addedAtoms.push(created); }
    });
    const existingEdges = new Set(drawing.bonds.map((bond) => [bond.a, bond.b].sort().join(':')));
    const addedBonds: Bond[] = [];
    geometry.bonds.forEach((bond) => {
      const a = atomIds.get(bond.a), b = atomIds.get(bond.b);
      if (!a || !b || a === b) return;
      const key = [a, b].sort().join(':');
      if (!existingEdges.has(key)) { existingEdges.add(key); addedBonds.push({ ...bond, id: id(), a, b }); }
    });
    if (addedAtoms.length || addedBonds.length) commit({ ...drawing, atoms: [...drawing.atoms, ...addedAtoms], bonds: [...drawing.bonds, ...addedBonds] });
    setSelected([]);
  };
  const addBond = (a: Atom, p: { x: number; y: number }, kind: string, endpoint?: Atom) => {
    const theta = snapAngle(Math.atan2(p.y - a.y, p.x - a.x));
    const snapped = { x: a.x + Math.cos(theta) * 42, y: a.y + Math.sin(theta) * 42 };
    const target = endpoint ?? nearestAtom(snapped);
    const atom = target ?? { id: id(), ...snapped, element };
    if (atom.id === a.id || drawing.bonds.some((b) => (b.a === atom.id && b.b === a.id) || (b.b === atom.id && b.a === a.id))) { setBondStart(null); return; }
    commit({ ...drawing, atoms: target ? drawing.atoms : [...drawing.atoms, atom], bonds: [...drawing.bonds, { id: id(), a: a.id, b: atom.id, kind }] });
    setSelected([atom.id]); setBondStart(null);
  };
  const computeCatalyticSnap = (
    kind: NoteKind,
    p: { x: number; y: number },
    baseAngle: number,
    excludeNoteId?: string,
    bypass = false,
    arcRadiusOverride?: number,
    arcSweepDeg = 72,
  ): {
    x: number;
    y: number;
    angle: number;
    radius?: number;
    flip?: boolean;
    snapped: boolean;
    snapKind?: 'center' | 'circle';
    snapPoint?: { x: number; y: number };
    circleCenter?: { x: number; y: number; r: number };
  } => {
    if (bypass || (kind !== 'arc_converge' && kind !== 'arc_inout' && kind !== 'arc_arrow')) {
      return { x: p.x, y: p.y, angle: baseAngle, snapped: false };
    }
    const arcs = drawing.notes.filter((n) => n.kind === 'arc_arrow' && !n.flip && n.id !== excludeNoteId);
    if (!arcs.length) return { x: p.x, y: p.y, angle: baseAngle, snapped: false };

    let best: {
      distErr: number;
      sx: number;
      sy: number;
      tangentDeg: number;
      radius: number;
      snapKind: 'center' | 'circle';
      circleCenter: { x: number; y: number; r: number };
    } | null = null;

    for (const arc of arcs) {
      const R = arc.radius ?? 115;
      const theta = ((arc.angle ?? 0) * Math.PI) / 180;
      const cx = arc.x - R * Math.sin(theta);
      const cy = arc.y + R * Math.cos(theta);

      // Priority 1: dead-center snap on an arc_arrow's midpoint
      const dMid = Math.hypot(p.x - arc.x, p.y - arc.y);
      if (dMid <= 24) {
        if (!best || dMid - 100 < best.distErr) {
          best = {
            distErr: dMid - 100,
            sx: arc.x,
            sy: arc.y,
            tangentDeg: ((arc.angle ?? 0) % 360 + 360) % 360,
            radius: R,
            snapKind: 'center',
            circleCenter: { x: cx, y: cy, r: R },
          };
        }
        continue;
      }

      // Priority 2: concentric circle snap with automatic clockwise tangent alignment
      const vx = p.x - cx;
      const vy = p.y - cy;
      const dCenter = Math.hypot(vx, vy);
      const radialErr = Math.abs(dCenter - R);
      if (radialErr <= 36 && dCenter > 8) {
        const phi = Math.atan2(vy, vx);
        const sx = cx + R * Math.cos(phi);
        const sy = cy + R * Math.sin(phi);
        const tangentDeg = Math.round((((phi * 180) / Math.PI + 90) % 360 + 360) % 360);
        if (!best || radialErr < best.distErr) {
          best = {
            distErr: radialErr,
            sx,
            sy,
            tangentDeg,
            radius: R,
            snapKind: 'circle',
            circleCenter: { x: cx, y: cy, r: R },
          };
        }
      }
    }

    if (!best) return { x: p.x, y: p.y, angle: baseAngle, snapped: false };

    // For arc_arrow snapped to a cycle: curve OUTWARD (divergent exit) starting tangentially at (sx, sy) in the cycle's direction
    if (kind === 'arc_arrow') {
      const r = Math.max(40, arcRadiusOverride ?? arrowLength);
      const h = ((arcSweepDeg / 2) * Math.PI) / 180;
      const x1 = -r * Math.sin(h);
      const y1 = -r * (1 - Math.cos(h));
      const rotDeg = ((best.tangentDeg - arcSweepDeg / 2) % 360 + 360) % 360;
      const rot = (rotDeg * Math.PI) / 180;
      const offX = x1 * Math.cos(rot) - y1 * Math.sin(rot);
      const offY = x1 * Math.sin(rot) + y1 * Math.cos(rot);
      return {
        x: best.sx - offX,
        y: best.sy - offY,
        angle: rotDeg,
        radius: r,
        flip: true,
        snapped: true,
        snapKind: best.snapKind,
        snapPoint: { x: best.sx, y: best.sy },
        circleCenter: best.circleCenter,
      };
    }

    return {
      x: best.sx,
      y: best.sy,
      angle: best.tangentDeg,
      radius: best.radius,
      snapped: true,
      snapKind: best.snapKind,
      snapPoint: { x: best.sx, y: best.sy },
      circleCenter: best.circleCenter,
    };
  };

  const computeOrbitalSnap = (
    kind: NoteKind,
    p: { x: number; y: number },
    baseAngle: number,
    bypass = false,
  ): { x: number; y: number; angle: number; snapTarget?: { x: number; y: number } } => {
    if (bypass) return { x: p.x, y: p.y, angle: baseAngle };

    if (kind === 'orbital_pi') {
      const sb = findSnapBond(p, 26);
      if (sb) {
        const a = atomMap.get(sb.a), b = atomMap.get(sb.b);
        if (a && b) {
          const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
          const bondDeg = Math.round((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI);
          return { x: mx, y: my, angle: (bondDeg + baseAngle + 360) % 360, snapTarget: { x: mx, y: my } };
        }
      }
    }

    let nearest: Atom | null = null;
    let bestD = kind === 'lone_pair' || kind === 'radical' ? 30 : 26;
    for (const a of drawing.atoms) {
      const d = Math.hypot(p.x - a.x, p.y - a.y);
      if (d < bestD) { bestD = d; nearest = a; }
    }

    if (nearest) {
      if (kind === 'lone_pair' || kind === 'radical') {
        const radius = 17;
        let radialRad: number;
        if (bestD < 8) {
          const disp = getAtomDisplayInfo(nearest, drawing.bonds, atomMap, documentStyle.showMethyl);
          const off = getDecoratorOffset(nearest, drawing.bonds, atomMap, disp.hidden ? '' : disp.text);
          radialRad = Math.atan2(off.y, off.x);
        } else {
          const raw = Math.atan2(p.y - nearest.y, p.x - nearest.x);
          const step = Math.PI / 12; // 15° snap around atom
          radialRad = Math.round(raw / step) * step;
        }
        const sx = nearest.x + Math.cos(radialRad) * radius;
        const sy = nearest.y + Math.sin(radialRad) * radius;
        const radialDeg = Math.round((radialRad * 180) / Math.PI);
        const autoAng = kind === 'lone_pair' ? (radialDeg + 90 + baseAngle + 360) % 360 : baseAngle;
        return { x: sx, y: sy, angle: autoAng, snapTarget: { x: nearest.x, y: nearest.y } };
      }

      // Directional single-lobe / hybrid orbitals: center on nucleus & aim outward if cursor is around atom
      if (
        (kind === 'orbital_sp3' || kind === 'orbital_sp3_inv' || kind === 'orbital_lobe' || kind === 'orbital_lobe_empty') &&
        bestD >= 8
      ) {
        const raw = Math.atan2(p.y - nearest.y, p.x - nearest.x);
        const step = Math.PI / 12; // 15°
        const snappedRad = Math.round(raw / step) * step;
        // Lobe points along -Y (up) at 0°, so +90° points along radialRad
        const aimDeg = Math.round((snappedRad * 180) / Math.PI) + 90;
        return {
          x: nearest.x,
          y: nearest.y,
          angle: ((aimDeg + baseAngle) % 360 + 360) % 360,
          snapTarget: { x: nearest.x, y: nearest.y },
        };
      }

      return { x: nearest.x, y: nearest.y, angle: baseAngle, snapTarget: { x: nearest.x, y: nearest.y } };
    }

    // Fallback: snap to bond midpoint if hovering near a bond
    const sb = findSnapBond(p, 20);
    if (sb) {
      const a = atomMap.get(sb.a), b = atomMap.get(sb.b);
      if (a && b) {
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        return { x: mx, y: my, angle: baseAngle, snapTarget: { x: mx, y: my } };
      }
    }

    return { x: p.x, y: p.y, angle: baseAngle };
  };

  const reflectPointAcrossAngle = (pt: { x: number; y: number }, origin: { x: number; y: number }, deg: number) => {
    const rad = (deg * Math.PI) / 180;
    const ux = Math.cos(rad), uy = Math.sin(rad);
    const dx = pt.x - origin.x, dy = pt.y - origin.y;
    const dot = dx * ux + dy * uy;
    const px = origin.x + dot * ux, py = origin.y + dot * uy;
    return { x: 2 * px - pt.x, y: 2 * py - pt.y };
  };
  const onCanvasClick = (event: ReactMouseEvent<SVGSVGElement>) => {
    if (movedPointer.current) { movedPointer.current = false; return; }
    if (drag || marquee) return;
    const p = point(event); const hit = nearestAtom(p);
    if (tool === 'select' || tool === 'lasso') { if (!hit) setSelected([]); return; }
    if (tool === 'mirror') {
      const srcAtoms = selected.some((sid) => atomMap.has(sid))
        ? drawing.atoms.filter((a) => selected.includes(a.id))
        : drawing.atoms;
      if (!srcAtoms.length) {
        setNotice('Dibuja o selecciona primero una molécula para reflejarla');
        return;
      }
      const srcIds = new Set(srcAtoms.map((a) => a.id));
      const srcBonds = drawing.bonds.filter((b) => srcIds.has(b.a) && srcIds.has(b.b));
      const idMap = new Map<string, string>();
      // Reflect (x, y) across the mirror plane at `mirrorAngle` through `p`; KEEP wedge/hash => true 3D enantiomer!
      const newAtoms: Atom[] = srcAtoms.map((a) => {
        const nid = id();
        idMap.set(a.id, nid);
        const rp = reflectPointAcrossAngle(a, p, mirrorAngle);
        return { ...a, id: nid, x: rp.x, y: rp.y };
      });
      const newBonds: Bond[] = srcBonds.map((b) => ({ ...b, id: id(), a: idMap.get(b.a)!, b: idMap.get(b.b)! }));
      commit({ ...drawing, atoms: [...drawing.atoms, ...newAtoms], bonds: [...drawing.bonds, ...newBonds] });
      setSelected(newAtoms.map((a) => a.id));
      setNotice(`Imagen especular creada (plano a ${mirrorAngle}°)`);
      return;
    }
    if (ORBITAL_KIND_SET.has(tool)) {
      const kind = tool as NoteKind;
      const snapped = computeOrbitalSnap(kind, p, orbitalAngle, event.altKey);
      const newNote: Note = {
        id: id(),
        x: snapped.x,
        y: snapped.y,
        kind,
        angle: snapped.angle,
        size: kind === 'lone_pair' ? 10 : kind === 'radical' ? 4 : orbitalSize,
        showSigns: orbitalShowSigns,
        ...(activeColor ? { color: activeColor } : {}),
      };
      commit({ ...drawing, notes: [...drawing.notes, newNote] });
      setSelected([newNote.id]);
      return;
    }
    if (tool === 'chain') return;
    if (tool === 'erase') return;
    if (tool === 'ring') return;
    if (tool === 'atom') { const targetPt = snapToHexPoint(p, 'vertex', 18); if (hit) commit({ ...drawing, atoms: drawing.atoms.map((a) => a.id === hit.id ? { ...a, element } : a) }); else commit({ ...drawing, atoms: [...drawing.atoms, { id: id(), ...targetPt, element }] }); return; }
    if (tool === 'text') { setTextModal({ x: p.x, y: p.y, text: '', fontFamily: documentStyle.font, fontSize: 16, bold: false, italic: false, underline: false, textAlign: 'start', color: '' }); return; }
    if (tool === 'latex') { setLatexModal({ x: p.x, y: p.y, tex: '', fontSize: 18, color: '' }); return; }
    if (tool === 'catalytic_cycle') {
      placeCatalyticCycleAt(p);
      return;
    }
    if (['arrow', 'equilibrium', 'retro', 'hv_arrow', 'nonrad_arrow', 'dashed_arrow', 'energy_level', 'highlight_box', 'curved', 'fishhook', 'arc_arrow', 'arc_converge', 'arc_inout', 'plus', 'bracket', 'polymer'].includes(tool)) {
      const kind = tool as NoteKind;
      const isArrow = ARROW_TOOL_SET.has(kind);
      const catSnap = (kind === 'arc_converge' || kind === 'arc_inout' || kind === 'arc_arrow')
        ? computeCatalyticSnap(kind, p, arrowAngle, undefined, event.altKey)
        : null;
      const placeX = catSnap?.snapped ? catSnap.x : p.x;
      const placeY = catSnap?.snapped ? catSnap.y : p.y;
      const placeAngle = catSnap?.snapped ? catSnap.angle : (isArrow ? arrowAngle : 0);
      const newNote: Note = {
        id: id(),
        x: placeX,
        y: placeY,
        kind,
        cx: placeX + 8,
        cy: placeY - 40,
        length: isArrow ? arrowLength : 92,
        ...(isArrow ? { strokeWidth: arrowWidth } : {}),
        ...(kind === 'arc_arrow' ? { radius: catSnap?.radius ?? Math.max(40, arrowLength), sweepDeg: 72, flip: catSnap?.snapped ? Boolean(catSnap.flip) : arrowFlip } : {}),
        ...(kind === 'arc_converge' || kind === 'arc_inout' ? { flip: arrowFlip } : {}),
        angle: placeAngle,
        ...(kind === 'polymer' ? { subscript: 'n' } : {}),
        ...(kind === 'hv_arrow' ? { topText: 'hν' } : {}),
        ...(kind === 'nonrad_arrow' ? { topText: 'ISC / IC', angle: arrowAngle || 90, length: arrowLength } : {}),
        ...(kind === 'dashed_arrow' ? { topText: 'CT / FRET' } : {}),
        ...(kind === 'energy_level' ? { text: 'S₁', length: 68 } : {}),
        ...(kind === 'highlight_box' ? { width: 110, height: 76, color: '#3b82f6', text: 'Donador (D)' } : {}),
      };
      commit({ ...drawing, notes: [...drawing.notes, newNote] });
      setSelected([newNote.id]);
    }
  };
  const pointInPolygon = (pt: { x: number; y: number }, poly: Array<{ x: number; y: number }>) => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].x, yi = poly[i].y;
      const xj = poly[j].x, yj = poly[j].y;
      const intersect = ((yi > pt.y) !== (yj > pt.y)) && (pt.x < ((xj - xi) * (pt.y - yi)) / ((yj - yi) || 1e-9) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  };
  const eraseAtPoint = (p: { x: number; y: number }) => {
    setDrawing((d) => {
      const hitAtom = d.atoms.find((a) => Math.hypot(a.x - p.x, a.y - p.y) < 15);
      if (hitAtom) {
        erasedAnyRef.current = true;
        return {
          ...d,
          atoms: d.atoms.filter((a) => a.id !== hitAtom.id),
          bonds: d.bonds.filter((b) => b.a !== hitAtom.id && b.b !== hitAtom.id),
        };
      }
      const dMap = new Map(d.atoms.map((a) => [a.id, a]));
      const hitBond = d.bonds.find((b) => {
        const a = dMap.get(b.a), end = dMap.get(b.b);
        if (!a || !end) return false;
        const dx = end.x - a.x, dy = end.y - a.y, lenSq = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
        return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)) < 11;
      });
      if (hitBond) {
        erasedAnyRef.current = true;
        return { ...d, bonds: d.bonds.filter((b) => b.id !== hitBond.id) };
      }
      const hitNote = d.notes.find((n) => {
        if (n.kind === 'highlight_box') {
          const hw = (n.width ?? 110) / 2, hh = (n.height ?? 76) / 2;
          return Math.abs(p.x - n.x) <= hw && Math.abs(p.y - n.y) <= hh;
        }
        return Math.hypot(n.x - p.x, n.y - p.y) < 20;
      });
      if (hitNote) {
        erasedAnyRef.current = true;
        return { ...d, notes: d.notes.filter((n) => n.id !== hitNote.id) };
      }
      return d;
    });
  };
  const handlePointerDown = (event: ReactPointerEvent<SVGElement>, atom?: Atom, note?: Note) => {
    if (spacePanning || tool === 'pan' || event.button === 1) {
      event.stopPropagation();
      panDragRef.current = { x: event.clientX, y: event.clientY, px: pan.x, py: pan.y };
      (event.currentTarget as SVGElement).setPointerCapture?.(event.pointerId);
      return;
    }
    if (tool === 'ring') {
      event.stopPropagation();
      const p = point(event);
      ringPressRef.current = p;
      setRingFreeDrag(false);
      setRingCursor(p);
      (event.currentTarget as SVGElement).setPointerCapture?.(event.pointerId);
      return;
    }
    if (tool === 'erase') {
      event.stopPropagation();
      const p = point(event);
      dragSnapshot.current = drawing;
      erasingRef.current = true;
      erasedAnyRef.current = false;
      movedPointer.current = true;
      setEraseCursor(p);
      eraseAtPoint(p);
      (event.currentTarget as SVGElement).setPointerCapture?.(event.pointerId);
      return;
    }
    const bondTools = ['bond', 'double', 'triple', 'wedge', 'hash', 'wavy', 'aromatic', 'dative', 'hbond'];
    if (tool === 'atom' && atom) {
      event.stopPropagation();
      bondDrag.current = { startId: atom.id, start: { x: atom.x, y: atom.y }, intent: 'atom', endpointElement: element, shiftKey: event.shiftKey };
      movedPointer.current = false;
      setBondPreview({ x1: atom.x, y1: atom.y, x2: atom.x, y2: atom.y });
      (event.currentTarget as SVGElement).setPointerCapture?.(event.pointerId);
      return;
    }
    if (bondTools.includes(tool)) {
      event.stopPropagation();
      const p = point(event);
      const snappedStart = atom ? { x: atom.x, y: atom.y } : (event.altKey ? p : snapToHexPoint(p, 'vertex', 20));
      const start = atom ?? { id: '', x: snappedStart.x, y: snappedStart.y, element: 'C' };
      bondDrag.current = { startId: atom?.id ?? null, start: { x: start.x, y: start.y }, intent: 'bond', endpointElement: 'C', shiftKey: false };
      movedPointer.current = false;
      setBondPreview({ x1: start.x, y1: start.y, x2: start.x, y2: start.y });
      (event.currentTarget as SVGElement).setPointerCapture?.(event.pointerId);
      return;
    }
    if (tool === 'chain') {
      event.stopPropagation();
      const p = point(event);
      if (!chainStart) {
        const anchor = atom ?? nearestAtom(p);
        const startPt = anchor ? { x: anchor.x, y: anchor.y } : (event.altKey ? p : snapToHexPoint(p, 'vertex', 24));
        setChainStart(startPt);
        setChainEnd(startPt);
        setChainCisIndices([]);
        setChainLockedBaseAngle(null);
        return;
      }
      // Second click commits the chain
      const distance = Math.hypot(p.x - chainStart.x, p.y - chainStart.y);
      if (distance > 18) {
        const pts = buildZigzagChainPoints(chainStart, p, chainCisIndices, chainFlip, chainLockedBaseAngle);
        const startAnchor = nearestAtom(chainStart);
        const addedAtoms: Atom[] = [];
        const chainIds: string[] = pts.map((pt, i) => {
          if (i === 0 && startAnchor) return startAnchor.id;
          const existing = drawing.atoms.find((a) => Math.hypot(a.x - pt.x, a.y - pt.y) < 10);
          if (existing) return existing.id;
          const created: Atom = { id: id(), x: pt.x, y: pt.y, element: 'C' };
          addedAtoms.push(created);
          return created.id;
        });
        const existingEdges = new Set(drawing.bonds.map((b) => [b.a, b.b].sort().join(':')));
        const bonds: Bond[] = [];
        for (let i = 0; i < chainIds.length - 1; i += 1) {
          const aId = chainIds[i], bId = chainIds[i + 1];
          if (aId === bId) continue;
          const key = [aId, bId].sort().join(':');
          if (!existingEdges.has(key)) {
            existingEdges.add(key);
            bonds.push({ id: id(), a: aId, b: bId, kind: 'single' });
          }
        }
        if (addedAtoms.length || bonds.length) {
          commit({ ...drawing, atoms: [...drawing.atoms, ...addedAtoms], bonds: [...drawing.bonds, ...bonds] });
        }
      }
      setChainStart(null);
      setChainEnd(null);
      setChainCisIndices([]);
      setChainLockedBaseAngle(null);
      return;
    }
    if (tool === 'lasso') {
      event.stopPropagation();
      const p = point(event);
      dragSnapshot.current = drawing;
      movedPointer.current = false;
      if (atom && selected.includes(atom.id)) {
        setDrag({ id: atom.id, x: p.x, y: p.y });
      } else if (note && selected.includes(note.id)) {
        setDrag({ id: note.id, x: p.x, y: p.y });
      } else {
        setLassoPoints([p]);
      }
      (event.currentTarget as SVGElement).setPointerCapture?.(event.pointerId);
      return;
    }
    if (tool !== 'select') return;
    event.stopPropagation();
    const p = point(event);
    dragSnapshot.current = drawing;
    movedPointer.current = false;
    if (atom) {
      if (event.shiftKey) setSelected((s) => s.includes(atom.id) ? s.filter((x) => x !== atom.id) : [...s, atom.id]);
      else setSelected((s) => s.includes(atom.id) ? s : [atom.id]);
      setDrag({ id: atom.id, x: p.x, y: p.y });
    } else if (note) {
      if (event.shiftKey) setSelected((s) => s.includes(note.id) ? s.filter((x) => x !== note.id) : [...s, note.id]);
      else setSelected((s) => s.includes(note.id) ? s : [note.id]);
      setDrag({ id: note.id, x: p.x, y: p.y });
    } else setMarquee({ x: p.x, y: p.y, ex: p.x, ey: p.y });
    (event.currentTarget as SVGElement).setPointerCapture?.(event.pointerId);
  };
  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (panDragRef.current) {
      const pd = panDragRef.current;
      setPan({ x: pd.px + (event.clientX - pd.x), y: pd.py + (event.clientY - pd.y) });
      return;
    }
    const p = point(event);
    if (tool === 'mirror') {
      setMirrorCursor(p);
      return;
    }
    if (ORBITAL_KIND_SET.has(tool)) {
      setOrbitalCursor({ x: p.x, y: p.y, alt: event.altKey });
      return;
    }
    if (ARROW_TOOL_SET.has(tool)) {
      setArrowCursor({ x: p.x, y: p.y, alt: event.altKey });
      return;
    }
    if (tool === 'catalytic_cycle') {
      setCycleCursor(p);
      return;
    }
    if (scaleDragRef.current) {
      const sd = scaleDragRef.current;
      const curDist = Math.max(8, Math.hypot(p.x - sd.cx, p.y - sd.cy));
      let factor = curDist / Math.max(8, sd.startDist);
      factor = Math.max(0.25, Math.min(4, factor));
      if (event.shiftKey) factor = Math.round(factor * 20) / 20;
      movedPointer.current = true;
      setDrawing((d) => ({
        ...d,
        atoms: d.atoms.map((a) => {
          const orig = sd.origAtoms.get(a.id);
          if (!orig) return a;
          return { ...a, x: sd.cx + (orig.x - sd.cx) * factor, y: sd.cy + (orig.y - sd.cy) * factor };
        }),
        notes: d.notes.map((n) => {
          const orig = sd.origNotes.get(n.id);
          if (!orig) return n;
          return {
            ...n,
            x: sd.cx + (orig.x - sd.cx) * factor,
            y: sd.cy + (orig.y - sd.cy) * factor,
            ...(orig.size !== undefined ? { size: Math.max(3, Math.round(orig.size * factor * 10) / 10) } : {}),
            ...(orig.length !== undefined ? { length: Math.max(20, Math.round(orig.length * factor)) } : {}),
            ...(orig.radius !== undefined ? { radius: Math.max(24, Math.round(orig.radius * factor)) } : {}),
            ...(orig.width !== undefined ? { width: Math.max(24, Math.round(orig.width * factor)) } : {}),
            ...(orig.height !== undefined ? { height: Math.max(20, Math.round(orig.height * factor)) } : {}),
            ...(orig.fontSize !== undefined ? { fontSize: Math.max(8, Math.round(orig.fontSize * factor)) } : {}),
          };
        }),
      }));
      return;
    }
    if (rotDragRef.current) {
      const rd = rotDragRef.current;
      let delta = Math.atan2(p.y - rd.cy, p.x - rd.cx) - rd.startAngle;
      if (event.shiftKey) {
        const step = Math.PI / 12; // 15° snap
        delta = Math.round(delta / step) * step;
      }
      const deltaDeg = Math.round((delta * 180) / Math.PI);
      const cos = Math.cos(delta), sin = Math.sin(delta);
      movedPointer.current = true;
      setDrawing((d) => ({
        ...d,
        atoms: d.atoms.map((a) => {
          const orig = rd.origAtoms.get(a.id);
          if (!orig) return a;
          const dx = orig.x - rd.cx, dy = orig.y - rd.cy;
          return { ...a, x: rd.cx + dx * cos - dy * sin, y: rd.cy + dx * sin + dy * cos };
        }),
        notes: d.notes.map((n) => {
          const orig = rd.origNotes.get(n.id);
          if (!orig) return n;
          const dx = orig.x - rd.cx, dy = orig.y - rd.cy;
          return {
            ...n,
            x: rd.cx + dx * cos - dy * sin,
            y: rd.cy + dx * sin + dy * cos,
            angle: ((orig.angle + deltaDeg) % 360 + 360) % 360,
          };
        }),
      }));
      return;
    }
    if (tool === 'erase') {
      setEraseCursor(p);
      if (erasingRef.current) eraseAtPoint(p);
      return;
    }
    if (lassoPoints) {
      const last = lassoPoints[lassoPoints.length - 1];
      if (!last || Math.hypot(p.x - last.x, p.y - last.y) >= 4) {
        movedPointer.current = true;
        setLassoPoints((prev) => prev ? [...prev, p] : [p]);
      }
      return;
    }
    if (tool === 'ring') {
      setRingCursor(p);
      if (ringPressRef.current && Math.hypot(p.x - ringPressRef.current.x, p.y - ringPressRef.current.y) >= 4) {
        setRingFreeDrag(true);
      }
    }
    if (bondDrag.current) {
      const dragInfo = bondDrag.current;
      const target = nearestAtom(p);
      if (target && target.id !== dragInfo.startId) {
        setBondPreview({ x1: dragInfo.start.x, y1: dragInfo.start.y, x2: target.x, y2: target.y, targetId: target.id });
      } else if (event.altKey) {
        setBondPreview({ x1: dragInfo.start.x, y1: dragInfo.start.y, x2: p.x, y2: p.y });
      } else {
        const rawAngle = Math.atan2(p.y - dragInfo.start.y, p.x - dragInfo.start.x);
        const angle = snapAngle(rawAngle);
        const stdEnd = { x: dragInfo.start.x + Math.cos(angle) * BOND_LENGTH, y: dragInfo.start.y + Math.sin(angle) * BOND_LENGTH };
        const endPt = gridMode === 'hex' ? snapToHexPoint(stdEnd, 'vertex', 16) : stdEnd;
        setBondPreview({ x1: dragInfo.start.x, y1: dragInfo.start.y, x2: endPt.x, y2: endPt.y });
      }
      movedPointer.current = Math.hypot(p.x - dragInfo.start.x, p.y - dragInfo.start.y) >= 4;
    }
    if (tool === 'chain' && chainStart) setChainEnd(p);
    if (drag) {
      let dx = p.x - drag.x, dy = p.y - drag.y;
      if (Math.hypot(dx, dy) > 2) movedPointer.current = true;
      let guideX: number | undefined;
      let guideY: number | undefined;
      setDrawing((d) => {
        const movedAtoms = d.atoms.filter((a) => selected.includes(a.id));
        const movedNotes = d.notes.filter((n) => selected.includes(n.id));
        // Magnetic snap when dragging a single catalytic side arrow (arc_converge, arc_inout, or divergent arc_arrow) near a cycle arc
        if (!movedAtoms.length && movedNotes.length === 1 && (movedNotes[0].kind === 'arc_converge' || movedNotes[0].kind === 'arc_inout' || (movedNotes[0].kind === 'arc_arrow' && Boolean(movedNotes[0].flip))) && !event.altKey) {
          const catNote = movedNotes[0];
          const snapped = computeCatalyticSnap(catNote.kind, p, catNote.angle ?? 0, catNote.id, false, catNote.radius, catNote.sweepDeg ?? 72);
          if (snapped.snapped) {
            dx = snapped.x - catNote.x;
            dy = snapped.y - catNote.y;
            return {
              ...d,
              notes: d.notes.map((n) => n.id === catNote.id ? { ...n, x: snapped.x, y: snapped.y, angle: snapped.angle } : n),
            };
          }
        }
        // Magnetic atom/bond snap when dragging a single orbital or lone pair
        if (!movedAtoms.length && movedNotes.length === 1 && ORBITAL_KIND_SET.has(movedNotes[0].kind) && !event.altKey) {
          const orb = movedNotes[0];
          const targetPt = { x: p.x, y: p.y };
          const snapped = computeOrbitalSnap(orb.kind, targetPt, orb.angle ?? 0, false);
          if (snapped.snapTarget) {
            dx = snapped.x - orb.x;
            dy = snapped.y - orb.y;
            return {
              ...d,
              notes: d.notes.map((n) => n.id === orb.id ? { ...n, x: snapped.x, y: snapped.y, ...(orb.kind === 'lone_pair' ? { angle: snapped.angle } : {}) } : n),
            };
          }
        }
        const movedPts = [...movedAtoms, ...movedNotes];
        if (smartGuidesEnabled && movedPts.length > 0 && !event.altKey) {
          const mMinX = Math.min(...movedPts.map((pt) => pt.x)) + dx;
          const mMaxX = Math.max(...movedPts.map((pt) => pt.x)) + dx;
          const mMinY = Math.min(...movedPts.map((pt) => pt.y)) + dy;
          const mMaxY = Math.max(...movedPts.map((pt) => pt.y)) + dy;
          const mCx = (mMinX + mMaxX) / 2;
          const mCy = (mMinY + mMaxY) / 2;

          // Collect centers of other connected molecular components & other notes
          const otherAtoms = d.atoms.filter((a) => !selected.includes(a.id));
          const otherAdj = new Map<string, string[]>(otherAtoms.map((a) => [a.id, []]));
          d.bonds.forEach((b) => {
            if (otherAdj.has(b.a) && otherAdj.has(b.b)) {
              otherAdj.get(b.a)!.push(b.b);
              otherAdj.get(b.b)!.push(b.a);
            }
          });
          const seen = new Set<string>();
          const targetCenters: Array<{ cx: number; cy: number }> = [];
          for (const oa of otherAtoms) {
            if (seen.has(oa.id)) continue;
            const comp: Atom[] = [];
            const q = [oa.id];
            while (q.length) {
              const cur = q.pop()!;
              if (seen.has(cur)) continue;
              seen.add(cur);
              const found = otherAtoms.find((a) => a.id === cur);
              if (found) comp.push(found);
              otherAdj.get(cur)?.forEach((nb) => { if (!seen.has(nb)) q.push(nb); });
            }
            if (comp.length) {
              const cMinX = Math.min(...comp.map((a) => a.x)), cMaxX = Math.max(...comp.map((a) => a.x));
              const cMinY = Math.min(...comp.map((a) => a.y)), cMaxY = Math.max(...comp.map((a) => a.y));
              targetCenters.push({ cx: (cMinX + cMaxX) / 2, cy: (cMinY + cMaxY) / 2 });
            }
          }
          d.notes.filter((n) => !selected.includes(n.id)).forEach((n) => targetCenters.push({ cx: n.x, cy: n.y }));

          let bestDx = 7, bestDy = 7;
          for (const t of targetCenters) {
            if (Math.abs(t.cx - mCx) < bestDx) { bestDx = Math.abs(t.cx - mCx); guideX = t.cx; }
            if (Math.abs(t.cy - mCy) < bestDy) { bestDy = Math.abs(t.cy - mCy); guideY = t.cy; }
          }
          if (guideX !== undefined) dx += guideX - mCx;
          if (guideY !== undefined) dy += guideY - mCy;
        }
        return {
          ...d,
          atoms: d.atoms.map((a) => selected.includes(a.id) ? { ...a, x: a.x + dx, y: a.y + dy } : a),
          notes: d.notes.map((n) => selected.includes(n.id) ? { ...n, x: n.x + dx, y: n.y + dy } : n),
        };
      });
      setActiveGuides(guideX !== undefined || guideY !== undefined ? { x: guideX, y: guideY } : {});
      setDrag({ ...drag, x: drag.x + dx, y: drag.y + dy });
    } else if (marquee) { if (Math.hypot(p.x - marquee.x, p.y - marquee.y) > 2) movedPointer.current = true; setMarquee({ ...marquee, ex: p.x, ey: p.y }); }
  };
  const computeChainBaseAngle = (start: { x: number; y: number }, end: { x: number; y: number }) => {
    const snapHex = gridMode === 'hex' && gridSnap;
    const rawAngle = Math.atan2(end.y - start.y, end.x - start.x);
    const gridRad = (gridAngle * Math.PI) / 180;
    return snapHex
      ? gridRad + Math.round((rawAngle - gridRad) / (Math.PI / 3)) * (Math.PI / 3)
      : rawAngle;
  };
  const buildZigzagChainPoints = (
    start: { x: number; y: number },
    end: { x: number; y: number },
    cisIndices: number[] = [],
    flip: 1 | -1 = 1,
    lockedBaseAngle: number | null = null,
  ) => {
    const dx = end.x - start.x, dy = end.y - start.y;
    const dist = Math.hypot(dx, dy);
    const snapHex = gridMode === 'hex' && gridSnap;
    const segLen = snapHex ? BOND_LENGTH * (gridScale / 100) : BOND_LENGTH;
    const stepForward = segLen * Math.cos(Math.PI / 6);
    const count = Math.max(1, Math.min(24, Math.round(dist / stepForward)));
    const baseAngle = lockedBaseAngle ?? computeChainBaseAngle(start, end);
    const cisSet = new Set(cisIndices);
    const pts: Array<{ x: number; y: number }> = [{ x: start.x, y: start.y }];
    let cx = start.x, cy = start.y;
    let prevAng = baseAngle - flip * (Math.PI / 6);
    let lastTurn: 1 | -1 = flip === 1 ? -1 : 1;
    for (let i = 0; i < count; i += 1) {
      let ang: number;
      if (i === 0) {
        ang = prevAng;
      } else if (cisSet.has(i)) {
        // Cis bend: turn 60° in the SAME direction as previous turn (exact hex edge)
        ang = prevAng + lastTurn * (Math.PI / 3);
      } else {
        // Trans continuation (default): alternate 60° opposite to previous turn
        lastTurn = lastTurn === 1 ? -1 : 1;
        ang = prevAng + lastTurn * (Math.PI / 3);
      }
      prevAng = ang;
      cx += Math.cos(ang) * segLen;
      cy += Math.sin(ang) * segLen;
      pts.push({ x: cx, y: cy });
    }
    return pts;
  };
  const handlePointerUp = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (erasingRef.current) {
      const snapshot = dragSnapshot.current;
      if (erasedAnyRef.current && snapshot) {
        setHistory((h) => [...h.slice(-49), snapshot]);
        setFuture([]);
      }
      erasingRef.current = false;
      erasedAnyRef.current = false;
      dragSnapshot.current = null;
      return;
    }
    if (lassoPoints) {
      if (lassoPoints.length >= 3) {
        const selAtoms = drawing.atoms.filter((a) => pointInPolygon(a, lassoPoints)).map((a) => a.id);
        const selNotes = drawing.notes.filter((n) => pointInPolygon(n, lassoPoints)).map((n) => n.id);
        const nextSel = [...selAtoms, ...selNotes];
        setSelected((prev) => event.shiftKey ? Array.from(new Set([...prev, ...nextSel])) : nextSel);
      } else {
        const hit = nearestAtom(point(event));
        setSelected(hit ? [hit.id] : []);
      }
      setLassoPoints(null);
      dragSnapshot.current = null;
      return;
    }
    if (panDragRef.current) {
      panDragRef.current = null;
      return;
    }
    if (scaleDragRef.current) {
      const snapshot = dragSnapshot.current;
      if (movedPointer.current && snapshot) { setHistory((h) => [...h.slice(-49), snapshot]); setFuture([]); }
      scaleDragRef.current = null;
      dragSnapshot.current = null;
      return;
    }
    if (rotDragRef.current) {
      const snapshot = dragSnapshot.current;
      if (movedPointer.current && snapshot) { setHistory((h) => [...h.slice(-49), snapshot]); setFuture([]); }
      rotDragRef.current = null;
      dragSnapshot.current = null;
      return;
    }
    if (tool === 'ring') {
      const p = point(event);
      setRingCursor(p);
      placeRing(p, ringFreeDrag);
      ringPressRef.current = null;
      setRingFreeDrag(false);
      movedPointer.current = false;
      return;
    }
    if (bondDrag.current) {
      const dragInfo = bondDrag.current;
      const pointer = point(event);
      const didDrag = Math.hypot(pointer.x - dragInfo.start.x, pointer.y - dragInfo.start.y) >= 4;
      const start = dragInfo.startId ? atomMap.get(dragInfo.startId) : null;
      const bondKind = dragInfo.intent === 'atom' ? 'single' : tool;
      const endpointElement = dragInfo.intent === 'atom' ? dragInfo.endpointElement : 'C';
      if (dragInfo.intent === 'atom' && start && !didDrag && !dragInfo.shiftKey && elements.includes(endpointElement)) {
        commit({ ...drawing, atoms: drawing.atoms.map((atom) => atom.id === start.id ? { ...atom, element: endpointElement } : atom) });
        setSelected([start.id]);
        movedPointer.current = true;
      } else if (!didDrag) {
        const startAtom = start;
        if (startAtom) {
          sproutFromAtom(startAtom, bondKind, endpointElement);
          movedPointer.current = dragInfo.intent === 'atom';
        } else {
          const angle = -Math.PI / 6;
          const startPoint = { id: id(), x: dragInfo.start.x, y: dragInfo.start.y, element: 'C' };
          const endPoint = { id: id(), x: dragInfo.start.x + Math.cos(angle) * BOND_LENGTH, y: dragInfo.start.y + Math.sin(angle) * BOND_LENGTH, element: 'C' };
          commit({ ...drawing, atoms: [...drawing.atoms, startPoint, endPoint], bonds: [...drawing.bonds, { id: id(), a: startPoint.id, b: endPoint.id, kind: bondKind }] });
          movedPointer.current = false;
        }
      } else {
        movedPointer.current = true;
        const cursorTarget = nearestAtom(pointer);
        const targetUnderCursor = cursorTarget && cursorTarget.id !== dragInfo.startId ? cursorTarget : undefined;
        const rawAngle = Math.atan2(pointer.y - dragInfo.start.y, pointer.x - dragInfo.start.x);
        const angle = snapAngle(rawAngle);
        const stdEnd = { x: dragInfo.start.x + Math.cos(angle) * BOND_LENGTH, y: dragInfo.start.y + Math.sin(angle) * BOND_LENGTH };
        const endpoint = targetUnderCursor
          ? { x: targetUnderCursor.x, y: targetUnderCursor.y }
          : event.altKey
            ? pointer
            : (gridMode === 'hex' ? snapToHexPoint(stdEnd, 'vertex', 16) : stdEnd);
        const nearbyTarget = targetUnderCursor ?? nearestAtom(endpoint);
        const target = nearbyTarget && nearbyTarget.id !== (start?.id ?? '') ? nearbyTarget : undefined;
        const startAtom = start ?? { id: id(), ...dragInfo.start, element: 'C' };
        const endAtom = target ?? { id: id(), ...endpoint, element: endpointElement };
        const alreadyConnected = drawing.bonds.some((bond) => (bond.a === startAtom.id && bond.b === endAtom.id) || (bond.b === startAtom.id && bond.a === endAtom.id));
        if (endAtom.id !== startAtom.id && !alreadyConnected) {
          commit({
            ...drawing,
            atoms: [...drawing.atoms, ...(start ? [] : [startAtom]), ...(target ? [] : [endAtom])],
            bonds: [...drawing.bonds, { id: id(), a: startAtom.id, b: endAtom.id, kind: bondKind }],
          });
        }
      }
      bondDrag.current = null; setBondPreview(null);
      setBondStart(null); if (dragInfo.intent === 'bond') setSelected([]);
    }
    const snapshot = dragSnapshot.current;
    if (drag && movedPointer.current && snapshot) { setHistory((h) => [...h.slice(-49), snapshot]); setFuture([]); }
    if (marquee) {
      const box = { x1: Math.min(marquee.x, marquee.ex), x2: Math.max(marquee.x, marquee.ex), y1: Math.min(marquee.y, marquee.ey), y2: Math.max(marquee.y, marquee.ey) };
      const selAtoms = drawing.atoms.filter((a) => a.x >= box.x1 && a.x <= box.x2 && a.y >= box.y1 && a.y <= box.y2).map((a) => a.id);
      const selNotes = drawing.notes.filter((n) => n.x >= box.x1 && n.x <= box.x2 && n.y >= box.y1 && n.y <= box.y2).map((n) => n.id);
      setSelected([...selAtoms, ...selNotes]);
    }
    if (drag) {
      setDrawing((d) => {
        const moved = d.atoms.find((a) => a.id === drag.id); if (!moved) return d;
        const target = d.atoms.find((a) => a.id !== moved.id && Math.hypot(a.x - moved.x, a.y - moved.y) < 16);
        if (!target) return d;
        return { atoms: d.atoms.filter((a) => a.id !== moved.id).map((a) => a.id === target.id ? { ...a, element: target.element === 'C' && moved.element !== 'C' ? moved.element : target.element } : a), bonds: d.bonds.filter((b) => b.a !== moved.id && b.b !== moved.id).map((b) => ({ ...b, a: b.a === moved.id ? target.id : b.a, b: b.b === moved.id ? target.id : b.b })), notes: d.notes };
      });
    }
    setDrag(null); setMarquee(null); setActiveGuides({}); dragSnapshot.current = null;
  };
  const rotateSelection = (flipX = false, flipY = false) => {
    const chosenAtoms = drawing.atoms.filter((a) => selected.includes(a.id));
    const chosenNotes = drawing.notes.filter((n) => selected.includes(n.id));
    const pts = [...chosenAtoms, ...chosenNotes];
    if (!pts.length) return;
    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length, cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
    commit({
      ...drawing,
      atoms: drawing.atoms.map((a) => selected.includes(a.id) ? { ...a, x: cx + (flipX ? -1 : 1) * (a.x - cx), y: cy + (flipY ? -1 : 1) * (a.y - cy) } : a),
      notes: drawing.notes.map((n) => {
        if (!selected.includes(n.id)) return n;
        const ang = n.angle ?? 0;
        const nextAng = flipX ? (360 - ang) % 360 : flipY ? (180 - ang + 360) % 360 : ang;
        return { ...n, x: cx + (flipX ? -1 : 1) * (n.x - cx), y: cy + (flipY ? -1 : 1) * (n.y - cy), angle: nextAng };
      }),
    });
  };
  const rotateSelectionByDegrees = useCallback((deg: number) => {
    const chosenAtoms = drawing.atoms.filter((a) => selected.includes(a.id));
    const chosenNotes = drawing.notes.filter((n) => selected.includes(n.id));
    const pts = [...chosenAtoms, ...chosenNotes];
    if (!pts.length || !Number.isFinite(deg)) return;
    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
    const rad = (deg * Math.PI) / 180;
    const cos = Math.cos(rad), sin = Math.sin(rad);
    commit({
      ...drawing,
      atoms: drawing.atoms.map((a) => {
        if (!selected.includes(a.id)) return a;
        const dx = a.x - cx, dy = a.y - cy;
        return { ...a, x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
      }),
      notes: drawing.notes.map((n) => {
        if (!selected.includes(n.id)) return n;
        const dx = n.x - cx, dy = n.y - cy;
        return {
          ...n,
          x: cx + dx * cos - dy * sin,
          y: cy + dx * sin + dy * cos,
          angle: (((n.angle ?? 0) + deg) % 360 + 360) % 360,
        };
      }),
    });
    setNotice(`Selección rotada ${deg}°`);
  }, [commit, drawing, selected]);
  const scaleSelectionByPercent = (pct: number) => {
    const chosenAtoms = drawing.atoms.filter((a) => selected.includes(a.id));
    const chosenNotes = drawing.notes.filter((n) => selected.includes(n.id));
    const factor = pct / 100;
    if ((!chosenAtoms.length && !chosenNotes.length) || !Number.isFinite(factor) || factor <= 0.05 || factor > 10) return;
    const pts = [...chosenAtoms, ...chosenNotes];
    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
    commit({
      ...drawing,
      atoms: drawing.atoms.map((a) => selected.includes(a.id) ? { ...a, x: cx + (a.x - cx) * factor, y: cy + (a.y - cy) * factor } : a),
      notes: drawing.notes.map((n) => {
        if (!selected.includes(n.id)) return n;
        const baseSize = n.size ?? (ORBITAL_KIND_SET.has(n.kind) ? (n.kind === 'lone_pair' ? 10 : n.kind === 'radical' ? 4 : 28) : undefined);
        return {
          ...n,
          x: cx + (n.x - cx) * factor,
          y: cy + (n.y - cy) * factor,
          ...(baseSize !== undefined ? { size: Math.max(3, Math.round(baseSize * factor * 10) / 10) } : {}),
          ...(n.length !== undefined ? { length: Math.max(20, Math.round(n.length * factor)) } : {}),
          ...(n.radius !== undefined ? { radius: Math.max(24, Math.round(n.radius * factor)) } : {}),
          ...(n.width !== undefined ? { width: Math.max(24, Math.round(n.width * factor)) } : {}),
          ...(n.height !== undefined ? { height: Math.max(20, Math.round(n.height * factor)) } : {}),
          ...(n.fontSize !== undefined ? { fontSize: Math.max(8, Math.round(n.fontSize * factor)) } : {}),
        };
      }),
    });
    setNotice(`Selección escalada al ${pct}%`);
  };
  const rotate = () => rotateSelectionByDegrees(90);
  const alignSelection = (axis: 'h' | 'v') => {
    const chosenAtoms = drawing.atoms.filter((a) => selected.includes(a.id));
    const chosenNotes = drawing.notes.filter((n) => selected.includes(n.id));
    // Group selected atoms into separate connected molecules so each molecule aligns independently!
    const adj = new Map<string, string[]>(chosenAtoms.map((a) => [a.id, []]));
    drawing.bonds.forEach((b) => {
      if (adj.has(b.a) && adj.has(b.b)) { adj.get(b.a)!.push(b.b); adj.get(b.b)!.push(b.a); }
    });
    const seen = new Set<string>();
    const atomComps: Atom[][] = [];
    for (const a of chosenAtoms) {
      if (seen.has(a.id)) continue;
      const comp: Atom[] = [];
      const q = [a.id];
      while (q.length) {
        const cur = q.pop()!;
        if (seen.has(cur)) continue;
        seen.add(cur);
        const found = chosenAtoms.find((x) => x.id === cur);
        if (found) comp.push(found);
        adj.get(cur)?.forEach((nb) => { if (!seen.has(nb)) q.push(nb); });
      }
      if (comp.length) atomComps.push(comp);
    }
    const items = [
      ...atomComps.map((comp) => ({
        kind: 'comp' as const,
        ids: new Set(comp.map((a) => a.id)),
        cx: (Math.min(...comp.map((a) => a.x)) + Math.max(...comp.map((a) => a.x))) / 2,
        cy: (Math.min(...comp.map((a) => a.y)) + Math.max(...comp.map((a) => a.y))) / 2,
      })),
      ...chosenNotes.map((n) => ({ kind: 'note' as const, id: n.id, cx: n.x, cy: n.y })),
    ];
    if (items.length < 2) {
      setNotice('Selecciona al menos 2 moléculas o anotaciones para alinear');
      return;
    }
    const avgX = items.reduce((s, it) => s + it.cx, 0) / items.length;
    const avgY = items.reduce((s, it) => s + it.cy, 0) / items.length;
    const atomShift = new Map<string, { dx: number; dy: number }>();
    items.forEach((it) => {
      if (it.kind === 'comp') {
        const dx = axis === 'v' ? avgX - it.cx : 0;
        const dy = axis === 'h' ? avgY - it.cy : 0;
        it.ids.forEach((aid) => atomShift.set(aid, { dx, dy }));
      }
    });
    commit({
      ...drawing,
      atoms: drawing.atoms.map((a) => {
        const sh = atomShift.get(a.id);
        return sh ? { ...a, x: a.x + sh.dx, y: a.y + sh.dy } : a;
      }),
      notes: drawing.notes.map((n) => selected.includes(n.id) ? { ...n, x: axis === 'v' ? avgX : n.x, y: axis === 'h' ? avgY : n.y } : n),
    });
    setNotice(axis === 'h' ? 'Elementos centrados horizontalmente' : 'Elementos centrados verticalmente');
  };
  const duplicateSelection = useCallback(() => {
    const originals = drawing.atoms.filter((a) => selected.includes(a.id));
    const origNotes = drawing.notes.filter((n) => selected.includes(n.id));
    if (!originals.length && !origNotes.length) return;
    const copies = originals.map((a) => ({ ...a, id: id(), x: a.x + 28, y: a.y + 28 }));
    const map = new Map(originals.map((a, i) => [a.id, copies[i].id]));
    const bonds = drawing.bonds
      .filter((b) => selected.includes(b.a) && selected.includes(b.b))
      .map((b) => ({ ...b, id: id(), a: map.get(b.a)!, b: map.get(b.b)! }));
    const noteCopies = origNotes.map((n) => ({ ...n, id: id(), x: n.x + 28, y: n.y + 28 }));
    commit({
      ...drawing,
      atoms: [...drawing.atoms, ...copies],
      bonds: [...drawing.bonds, ...bonds],
      notes: [...drawing.notes, ...noteCopies],
    });
    setSelected([...copies.map((a) => a.id), ...noteCopies.map((n) => n.id)]);
  }, [commit, drawing, selected]);
  const saveSelectionAsCustomTemplate = () => {
    const srcAtoms = selected.some((sid) => atomMap.has(sid))
      ? drawing.atoms.filter((a) => selected.includes(a.id))
      : drawing.atoms;
    if (!srcAtoms.length) { setNotice(L('Dibuja o selecciona una estructura para guardarla como plantilla', 'Draw or select a structure to save as a template')); return; }
    const name = window.prompt(L('Nombre para tu plantilla personalizada:', 'Name for your custom template:'), activeTab.name || L('Mi plantilla', 'My template'))?.trim();
    if (!name) return;
    const srcIds = new Set(srcAtoms.map((a) => a.id));
    const idxMap = new Map(srcAtoms.map((a, i) => [a.id, i]));
    const cx = srcAtoms.reduce((s, a) => s + a.x, 0) / srcAtoms.length;
    const cy = srcAtoms.reduce((s, a) => s + a.y, 0) / srcAtoms.length;
    const tpl: CustomTemplateData = {
      id: id(),
      name,
      atoms: srcAtoms.map((a) => ({ dx: a.x - cx, dy: a.y - cy, element: a.element, ...(a.charge ? { charge: a.charge } : {}) })),
      bonds: drawing.bonds
        .filter((b) => srcIds.has(b.a) && srcIds.has(b.b))
        .map((b) => [idxMap.get(b.a)!, idxMap.get(b.b)!, b.kind]),
    };
    setCustomTemplates((prev) => [...prev, tpl]);
    setNotice(`Plantilla "${name}" guardada en Mis plantillas`);
  };
  const autoNumberCompounds = () => {
    if (!drawing.atoms.length) return;
    const adj = new Map<string, string[]>(drawing.atoms.map((a) => [a.id, []]));
    drawing.bonds.forEach((b) => { adj.get(b.a)?.push(b.b); adj.get(b.b)?.push(b.a); });
    const seen = new Set<string>();
    const comps: Array<{ cx: number; maxY: number; minY: number }> = [];
    for (const a of drawing.atoms) {
      if (seen.has(a.id)) continue;
      const comp: Atom[] = [];
      const q = [a.id];
      seen.add(a.id);
      while (q.length) {
        const cur = q.pop()!;
        const found = atomMap.get(cur);
        if (found) comp.push(found);
        for (const nb of adj.get(cur) ?? []) {
          if (!seen.has(nb)) { seen.add(nb); q.push(nb); }
        }
      }
      if (comp.length) {
        comps.push({
          cx: (Math.min(...comp.map((at) => at.x)) + Math.max(...comp.map((at) => at.x))) / 2,
          minY: Math.min(...comp.map((at) => at.y)),
          maxY: Math.max(...comp.map((at) => at.y)),
        });
      }
    }
    comps.sort((a, b) => (Math.abs(a.minY - b.minY) > 90 ? a.minY - b.minY : a.cx - b.cx));
    const numNotes: Note[] = comps.map((c, idx) => ({
      id: id(),
      x: c.cx,
      y: c.maxY + 34,
      kind: 'text',
      text: String(idx + 1),
      fontSize: 15,
      bold: true,
      textAlign: 'middle',
    }));
    commit({ ...drawing, notes: [...drawing.notes, ...numNotes] });
    setNotice(`Numerados ${comps.length} compuesto(s) automáticamente`);
  };
  const insertEnergyProfile = (states: EnergyStatePoint[], unit: string, color: string) => {
    if (states.length < 2) return;
    const baseX = 180;
    const baseY = 390;
    const spanX = 120;
    const energies = states.map((s) => s.energy);
    const minE = Math.min(...energies, 0);
    const maxE = Math.max(...energies, 1);
    const spanE = Math.max(1, maxE - minE);
    const mapY = (e: number) => baseY - ((e - minE) / spanE) * 210;
    const newNotes: Note[] = [];
    states.forEach((st, idx) => {
      const cx = baseX + idx * spanX;
      const cy = mapY(st.energy);
      newNotes.push({
        id: id(),
        x: cx,
        y: cy,
        kind: 'energy_level',
        length: 58,
        color,
        text: '',
      });
      newNotes.push({
        id: id(),
        x: cx,
        y: cy - 14,
        kind: 'text',
        text: `${st.energy > 0 ? `+${st.energy.toFixed(1)}` : st.energy.toFixed(1)} ${unit}`,
        fontSize: 12,
        bold: true,
        textAlign: 'middle',
        color,
      });
      newNotes.push({
        id: id(),
        x: cx,
        y: cy + 20,
        kind: 'text',
        text: st.label,
        fontSize: 13,
        bold: Boolean(st.isTS),
        textAlign: 'middle',
      });
      if (idx < states.length - 1) {
        const nx = baseX + (idx + 1) * spanX;
        const ny = mapY(states[idx + 1].energy);
        const mx = (cx + nx) / 2;
        const my = (cy + ny) / 2;
        const dist = Math.max(24, Math.hypot(nx - cx - 58, ny - cy));
        const ang = Math.round((Math.atan2(ny - cy, nx - cx - 58) * 180) / Math.PI);
        newNotes.push({
          id: id(),
          x: mx,
          y: my,
          kind: 'dashed_arrow',
          length: dist,
          angle: ang,
          color,
        });
      }
    });
    commit({ ...drawing, notes: [...drawing.notes, ...newNotes] });
    setEnergyProfileOpen(false);
    setNotice(`Perfil de energía (${states.length} estados) insertado en el lienzo`);
  };
  const buildCatalyticCycleNotes = (cx: number, cy: number, cfg = cycleConfig): Note[] => {
    const { steps, radius: R, preset, angle: rotOffset } = cfg;
    const color = activeColor || '#4f46e5';
    const sideColor = '#0ea5e9';
    const gapDeg = steps <= 3 ? 34 : steps === 4 ? 28 : 22;
    const sweepDeg = Math.max(24, 360 / steps - gapDeg);
    const titleText = preset === 'suzuki'
      ? 'Suzuki–Miyaura'
      : preset === 'heck'
        ? 'Mizoroki–Heck'
        : L(`Ciclo (${steps})`, `Cycle (${steps})`);
    const newNotes: Note[] = [
      {
        id: id(),
        x: cx,
        y: cy,
        kind: 'text',
        text: titleText,
        fontSize: 13,
        bold: true,
        textAlign: 'middle',
        color,
      },
    ];
    const nodeLabels = preset === 'suzuki'
      ? ['Pd(0)L₂', 'Ar–Pd(II)–X', 'Ar–Pd(II)–R']
      : preset === 'heck'
        ? ['Pd(0)L₂', 'Ar–Pd(II)–X', 'ArCH₂–CH(R)PdX', 'H–Pd(II)–X']
        : Array.from({ length: steps }, (_, i) => (i === 0 ? 'Cat' : `Int ${i}`));

    type StepSpec = {
      name: string;
      arrowKind: 'converge' | 'inout' | 'diverge';
      inLabel?: string;
      outLabel?: string;
    };
    const stepSpecs: StepSpec[] = preset === 'suzuki'
      ? [
          { name: L('Adición oxidativa', 'Oxidative addition'), arrowKind: 'converge', inLabel: 'Ar–X' },
          { name: L('Transmetalación', 'Transmetallation'), arrowKind: 'inout', inLabel: 'R–B(OH)₂ + base', outLabel: '[X–B(OH)₂]' },
          { name: L('Elim. reductora', 'Reductive elim.'), arrowKind: 'diverge', outLabel: 'Ar–R' },
        ]
      : preset === 'heck'
        ? [
            { name: L('Adición oxidativa', 'Oxidative addition'), arrowKind: 'converge', inLabel: 'Ar–X' },
            { name: L('Inserción migratoria', 'Migratory insertion'), arrowKind: 'converge', inLabel: 'R–CH=CH₂' },
            { name: L('β-Eliminación', 'β-Elimination'), arrowKind: 'diverge', outLabel: '(E)-Ar–CH=CH–R' },
            { name: L('Elim. reductora', 'Reductive elim.'), arrowKind: 'inout', inLabel: 'Base', outLabel: '[Base–H]⁺ X⁻' },
          ]
        : [];

    const alignForX = (dx: number): 'start' | 'middle' | 'end' => (dx > 18 ? 'start' : dx < -18 ? 'end' : 'middle');
    const smartAlign = (lx: number, refX: number): 'start' | 'middle' | 'end' =>
      Math.abs(lx - refX) > 22 ? alignForX(lx - refX) : alignForX(lx - cx);

    for (let i = 0; i < steps; i += 1) {
      const aNodeDeg = -90 + rotOffset + (360 / steps) * i;
      const aNode = (aNodeDeg * Math.PI) / 180;
      const cosN = Math.cos(aNode), sinN = Math.sin(aNode);
      const nodePad = preset ? (Math.abs(cosN) < 0.35 ? (sinN > 0 ? 22 : 18) : 14) : 6;
      const nx = cx + cosN * (R + nodePad);
      const ny = cy + sinN * (R + nodePad) + (Math.abs(cosN) >= 0.35 ? 4 : 0);
      newNotes.push({
        id: id(),
        x: nx,
        y: ny,
        kind: 'text',
        text: nodeLabels[i],
        fontSize: 13,
        bold: true,
        textAlign: preset ? alignForX(cosN * 100) : 'middle',
      });

      const aMidDeg = -90 + rotOffset + (360 / steps) * (i + 0.5);
      const aMid = (aMidDeg * Math.PI) / 180;
      const ox = Math.cos(aMid), oy = Math.sin(aMid);
      const mx = cx + ox * R;
      const my = cy + oy * R;
      const tangentDeg = ((aMidDeg + 90) % 360 + 360) % 360;
      const tRad = (tangentDeg * Math.PI) / 180;
      const tx = Math.cos(tRad), ty = Math.sin(tRad);

      newNotes.push({
        id: id(),
        x: mx,
        y: my,
        kind: 'arc_arrow',
        radius: R,
        sweepDeg,
        strokeWidth: arrowWidth,
        angle: tangentDeg,
        color,
      });

      const spec = stepSpecs[i];
      if (spec) {
        // Step name neatly inside the cycle arc
        const innerR = Math.max(46, R - 34);
        newNotes.push({
          id: id(),
          x: cx + ox * innerR,
          y: cy + oy * innerR,
          kind: 'text',
          text: spec.name,
          fontSize: 10.5,
          textAlign: 'middle',
          color: '#64748b',
        });

        if (spec.arrowKind === 'converge') {
          const len = 68;
          newNotes.push({
            id: id(),
            x: mx,
            y: my,
            kind: 'arc_converge',
            length: len,
            strokeWidth: arrowWidth,
            angle: tangentDeg,
            flip: false,
            color: sideColor,
          });
          if (spec.inLabel) {
            const tailX = mx - len * 0.82 * tx + len * 0.56 * ox;
            const tailY = my - len * 0.82 * ty + len * 0.56 * oy;
            const lx = tailX + ox * 14 - tx * 10;
            const ly = tailY + oy * 14 - ty * 10;
            newNotes.push({
              id: id(),
              x: lx,
              y: ly,
              kind: 'text',
              text: spec.inLabel,
              fontSize: 12,
              bold: true,
              textAlign: alignForX(lx - cx),
              color: sideColor,
            });
          }
        } else if (spec.arrowKind === 'inout') {
          const len = 84;
          const g = getArcInOutGeometry(len, false);
          newNotes.push({
            id: id(),
            x: mx,
            y: my,
            kind: 'arc_inout',
            length: len,
            strokeWidth: arrowWidth,
            angle: tangentDeg,
            flip: false,
            color: sideColor,
          });
          const outDist = Math.abs(g.y1);
          const span = Math.abs(g.x1);
          if (spec.inLabel) {
            const lx = mx - (span + 10) * tx + (outDist + 14) * ox;
            const ly = my - (span + 10) * ty + (outDist + 14) * oy;
            newNotes.push({
              id: id(),
              x: lx,
              y: ly,
              kind: 'text',
              text: spec.inLabel,
              fontSize: 11.5,
              bold: true,
              textAlign: smartAlign(lx, mx),
              color: sideColor,
            });
          }
          if (spec.outLabel) {
            const lx = mx + (span + 10) * tx + (outDist + 14) * ox;
            const ly = my + (span + 10) * ty + (outDist + 14) * oy;
            newNotes.push({
              id: id(),
              x: lx,
              y: ly,
              kind: 'text',
              text: spec.outLabel,
              fontSize: 11.5,
              bold: true,
              textAlign: smartAlign(lx, mx),
              color: '#10b981',
            });
          }
        } else if (spec.arrowKind === 'diverge') {
          const rDiv = 66;
          const sDiv = 68;
          const hDiv = ((sDiv / 2) * Math.PI) / 180;
          const x1 = -rDiv * Math.sin(hDiv);
          const y1 = -rDiv * (1 - Math.cos(hDiv));
          const rotDeg = ((tangentDeg - sDiv / 2) % 360 + 360) % 360;
          const rot = (rotDeg * Math.PI) / 180;
          const offX = x1 * Math.cos(rot) - y1 * Math.sin(rot);
          const offY = x1 * Math.sin(rot) + y1 * Math.cos(rot);
          const px = mx - offX;
          const py = my - offY;
          newNotes.push({
            id: id(),
            x: px,
            y: py,
            kind: 'arc_arrow',
            radius: rDiv,
            sweepDeg: sDiv,
            strokeWidth: arrowWidth,
            angle: rotDeg,
            flip: true,
            color: '#10b981',
          });
          if (spec.outLabel) {
            const tipX = px + (-x1 * Math.cos(rot) - y1 * Math.sin(rot));
            const tipY = py + (-x1 * Math.sin(rot) + y1 * Math.cos(rot));
            const lx = tipX + ox * 14 + tx * 10;
            const ly = tipY + oy * 14 + ty * 10;
            newNotes.push({
              id: id(),
              x: lx,
              y: ly,
              kind: 'text',
              text: spec.outLabel,
              fontSize: 12,
              bold: true,
              textAlign: alignForX(lx - cx),
              color: '#10b981',
            });
          }
        }
      }
    }
    return newNotes;
  };
  const placeCatalyticCycleAt = (p: { x: number; y: number }) => {
    const newNotes = buildCatalyticCycleNotes(p.x, p.y, cycleConfig);
    commit({ ...drawing, notes: [...drawing.notes, ...newNotes] });
    setSelected(newNotes.map((n) => n.id));
    setCycleCursor(null);
    setTool('select');
    setNotice(
      cycleConfig.preset === 'suzuki'
        ? L('Ciclo circular de Suzuki–Miyaura colocado', 'Suzuki–Miyaura catalytic cycle placed')
        : cycleConfig.preset === 'heck'
          ? L('Ciclo circular de Mizoroki–Heck colocado', 'Mizoroki–Heck catalytic cycle placed')
          : L(`Ciclo circular de ${cycleConfig.steps} etapas colocado`, `${cycleConfig.steps}-step circular cycle placed`),
    );
  };
  const activateCatalyticCycle = (steps: 3 | 4 | 5 | 6, preset?: 'suzuki' | 'heck') => {
    setCycleConfig((prev) => ({
      ...prev,
      steps,
      preset,
      radius: preset === 'heck' ? Math.max(135, prev.radius) : preset === 'suzuki' ? Math.max(125, prev.radius) : prev.radius,
    }));
    setTool('catalytic_cycle');
    setNotice(L('Mueve el ratón donde quieras colocar el ciclo y haz 1 clic (R para girar)', 'Move the cursor where you want to place the cycle and click once (R to rotate)'));
  };
  const insertJablonskiDiagram = () => {
    const baseX = drawing.atoms.length ? Math.max(...drawing.atoms.map((a) => a.x)) + 170 : 420;
    const baseY = 330;
    const jablonskiNotes: Note[] = [
      { id: id(), x: baseX, y: baseY, kind: 'energy_level', text: 'S₀', length: 90, color: '#1e293b' },
      { id: id(), x: baseX, y: baseY - 120, kind: 'energy_level', text: 'S₁', length: 90, color: '#2563eb' },
      { id: id(), x: baseX + 135, y: baseY - 82, kind: 'energy_level', text: 'T₁', length: 84, color: '#dc2626' },
      { id: id(), x: baseX - 18, y: baseY - 60, kind: 'hv_arrow', topText: 'Abs (hν)', length: 112, angle: -90, color: '#2563eb' },
      { id: id(), x: baseX + 18, y: baseY - 60, kind: 'arrow', topText: 'Fluo', length: 112, angle: 90, color: '#16a34a' },
      { id: id(), x: baseX + 68, y: baseY - 102, kind: 'nonrad_arrow', topText: 'ISC', length: 76, angle: 26, color: '#ea580c' },
      { id: id(), x: baseX + 135, y: baseY - 41, kind: 'dashed_arrow', topText: 'Phos', length: 76, angle: 90, color: '#dc2626' },
    ];
    commit({ ...drawing, notes: [...drawing.notes, ...jablonskiNotes] });
    setSelected(jablonskiNotes.map((n) => n.id));
    setNotice('Diagrama de Jablonski insertado (doble clic en cualquier flecha/nivel para editar)');
  };
  const applyColorToSelection = (color: string) => {
    if (!selected.length) return;
    commit({
      ...drawing,
      atoms: drawing.atoms.map((a) => selected.includes(a.id) ? { ...a, color: color || undefined } : a),
      bonds: drawing.bonds.map((b) => (selected.includes(b.id) || (selected.includes(b.a) && selected.includes(b.b))) ? { ...b, color: color || undefined } : b),
      notes: drawing.notes.map((n) => selected.includes(n.id) ? { ...n, color: color || undefined } : n),
    });
  };
  const applyHighlightToSelection = (highlight: string) => {
    if (!selected.length) return;
    commit({
      ...drawing,
      atoms: drawing.atoms.map((a) => selected.includes(a.id) ? { ...a, highlight: highlight || undefined } : a),
    });
  };
  const togglePartialCharge = (val: 'δ+' | 'δ−') => {
    if (!selected.length) return;
    commit({
      ...drawing,
      atoms: drawing.atoms.map((a) => selected.includes(a.id) ? { ...a, partialCharge: a.partialCharge === val ? undefined : val } : a),
    });
  };
  const toggleExcitedState = () => {
    if (!selected.length) return;
    commit({
      ...drawing,
      atoms: drawing.atoms.map((a) => selected.includes(a.id) ? { ...a, excited: !a.excited } : a),
    });
  };
  const removeSelection = () => { if (selected.length) { commit({ ...drawing, atoms: drawing.atoms.filter((a) => !selected.includes(a.id)), bonds: drawing.bonds.filter((b) => !selected.includes(b.id) && !selected.includes(b.a) && !selected.includes(b.b)), notes: drawing.notes.filter((n) => !selected.includes(n.id)) }); setSelected([]); } };
  const clean = () => {
    if (!drawing.atoms.length) return;
    const selectedSet = new Set(selected);
    let workAtoms = drawing.atoms;
    let workBonds = drawing.bonds;
    if (selectedSet.size) {
      const included = new Set<string>();
      const queue = drawing.atoms.filter((atom) => selectedSet.has(atom.id)).map((atom) => atom.id);
      while (queue.length) {
        const atomId = queue.shift()!; if (included.has(atomId)) continue;
        included.add(atomId);
        drawing.bonds.forEach((bond) => {
          if (bond.a === atomId && !included.has(bond.b)) queue.push(bond.b);
          if (bond.b === atomId && !included.has(bond.a)) queue.push(bond.a);
        });
      }
      workAtoms = drawing.atoms.filter((atom) => included.has(atom.id));
      workBonds = drawing.bonds.filter((bond) => included.has(bond.a) && included.has(bond.b));
    }
    const adjacency = new Map(workAtoms.map((atom) => [atom.id, [] as string[]]));
    workBonds.forEach((bond) => {
      adjacency.get(bond.a)?.push(bond.b);
      adjacency.get(bond.b)?.push(bond.a);
    });
    const components: Array<{ atoms: Atom[]; originals: Map<string, { x: number; y: number }> }> = [];
    const visited = new Set<string>();
    workAtoms.forEach((atom) => {
      if (visited.has(atom.id)) return;
      const component: Atom[] = [], queue = [atom.id];
      while (queue.length) {
        const atomId = queue.pop()!;
        if (visited.has(atomId)) continue;
        visited.add(atomId);
        const member = workAtoms.find((candidate) => candidate.id === atomId);
        if (member) component.push(member);
        adjacency.get(atomId)?.forEach((neighbor) => { if (!visited.has(neighbor)) queue.push(neighbor); });
      }
      components.push({ atoms: component, originals: new Map(component.map((member) => [member.id, { x: member.x, y: member.y }])) });
    });
    try {
      const remapped = new Map<string, { x: number; y: number }>();
      components.forEach(({ atoms: component, originals }) => {
        const componentIds = new Set(component.map((atom) => atom.id));
        const componentBonds = workBonds.filter((bond) => componentIds.has(bond.a) && componentIds.has(bond.b));
        const molecule = OCL.Molecule.fromMolfile(molfileOf({ atoms: component, bonds: componentBonds, notes: [] }, true));
        readCall(molecule, 'inventCoordinates', [{ keepHydrogens: true, seed: 1 }]);
        const count = readCall(molecule, 'getAllAtoms');
        if (typeof count !== 'number' || count !== component.length) throw new Error('OpenChemLib no pudo recalcular los átomos.');
        // Map coordinates back using V2000 atomMapNo so OCL atom reordering (e.g. explicit H) never swaps atoms
        const cleanById = new Map<string, { id: string; x: number; y: number }>();
        for (let i = 0; i < count; i += 1) {
          const x = readCall(molecule, 'getAtomX', [i]), y = readCall(molecule, 'getAtomY', [i]);
          const mapNo = readCall(molecule, 'getAtomMapNo', [i]);
          if (typeof x !== 'number' || typeof y !== 'number') throw new Error('Coordenadas 2D no disponibles.');
          const origAtom = (typeof mapNo === 'number' && mapNo >= 1 && mapNo <= component.length) ? component[mapNo - 1] : component[i];
          cleanById.set(origAtom.id, { id: origAtom.id, x, y });
        }
        const points = component.map((atom) => cleanById.get(atom.id)!);
        const originalCenter = component.reduce((center, atom) => {
          const original = originals.get(atom.id)!;
          return { x: center.x + original.x / component.length, y: center.y + original.y / component.length };
        }, { x: 0, y: 0 });
        const cleanCenter = points.reduce((center, point) => ({ x: center.x + point.x / points.length, y: center.y + point.y / points.length }), { x: 0, y: 0 });
        const lengths = componentBonds.map((bond) => {
          const a = cleanById.get(bond.a)!, b = cleanById.get(bond.b)!;
          return Math.hypot(b.x - a.x, b.y - a.y);
        }).filter((length) => length > 0.001);
        const meanLength = lengths.length ? lengths.reduce((sum, length) => sum + length, 0) / lengths.length : BOND_LENGTH;
        const scale = BOND_LENGTH / meanLength;
        let cross = 0, dot = 0;
        component.forEach((atom, i) => {
          const original = originals.get(atom.id)!;
          const pX = original.x - originalCenter.x, pY = original.y - originalCenter.y;
          const qX = (points[i].x - cleanCenter.x) * scale;
          const qY = -(points[i].y - cleanCenter.y) * scale;
          cross += qX * pY - qY * pX;
          dot += qX * pX + qY * pY;
        });
        const rotation = Math.hypot(cross, dot) > 1e-8 ? Math.atan2(cross, dot) : 0;
        const cos = Math.cos(rotation), sin = Math.sin(rotation);
        component.forEach((atom, i) => {
          const qX = (points[i].x - cleanCenter.x) * scale;
          const qY = -(points[i].y - cleanCenter.y) * scale;
          remapped.set(atom.id, {
            x: qX * cos - qY * sin + originalCenter.x,
            y: qX * sin + qY * cos + originalCenter.y,
          });
        });
      });

      const nextAtoms = drawing.atoms.map((atom) => remapped.has(atom.id) ? { ...atom, ...remapped.get(atom.id)! } : atom);
      commit(kekulizeAromatic({ ...drawing, atoms: nextAtoms }));
      setNotice(selectedSet.size ? 'Fragmento optimizado con OpenChemLib' : 'Estructura optimizada con OpenChemLib');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'OpenChemLib no pudo optimizar la estructura.');
    }
  };
  const importFromName = async () => {
    const raw = dialogText.trim(); if (!raw) return;
    const spanishAliases: Record<string, string> = {
      nifedipina: 'nifedipine', cafeina: 'caffeine', 'cafeína': 'caffeine', aspirina: 'aspirin',
      benceno: 'benzene', tolueno: 'toluene', fenol: 'phenol', anilina: 'aniline', anisol: 'anisole',
      etanol: 'ethanol', metanol: 'methanol', acetona: 'acetone', cloroformo: 'chloroform',
      estilbeno: 'stilbene', flavona: 'flavone', fluoresceina: 'fluorescein', 'fluoresceína': 'fluorescein',
      ibuprofeno: 'ibuprofen', paracetamol: 'acetaminophen', naftaleno: 'naphthalene', piridina: 'pyridine',
      'acido benzoico': 'benzoic acid', 'ácido benzoico': 'benzoic acid',
      'acido acetico': 'acetic acid', 'ácido acético': 'acetic acid',
      'acido acetilsalicilico': 'aspirin', 'ácido acetilsalicílico': 'aspirin',
      'acido niflumico': 'niflumic acid', 'ácido niflúmico': 'niflumic acid',
      rufinamida: 'rufinamide', nilutamida: 'nilutamide',
    };
    const directSmiles: Record<string, string> = {
      dmf: 'CN(C)C=O', dmso: 'CS(=O)C', thf: 'C1CCOC1', dcm: 'ClCCl', mecn: 'CC#N', etoac: 'CCOC(=O)C',
    };
    const key = raw.toLowerCase();
    const query = spanishAliases[key] ?? raw;
    try {
      let smiles: string | undefined = directSmiles[key];
      let source = 'diccionario local';
      if (!smiles) {
        setNotice(`Buscando "${query}" en PubChem…`);
        const response = await fetch(`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(query)}/property/IsomericSMILES,CanonicalSMILES/JSON`);
        if (response.ok) {
          const data = await response.json() as {
            PropertyTable?: { Properties?: Array<{ SMILES?: string; ConnectivitySMILES?: string; IsomericSMILES?: string; CanonicalSMILES?: string }> };
          };
          const prop = data.PropertyTable?.Properties?.[0];
          smiles = prop?.SMILES ?? prop?.IsomericSMILES ?? prop?.CanonicalSMILES ?? prop?.ConnectivitySMILES;
          if (smiles) source = 'PubChem';
        }
      }
      if (!smiles) {
        setNotice(`Probando OPSIN (IUPAC) para "${query}"…`);
        try {
          const opsinResp = await fetch(`https://opsin.ch.cam.ac.uk/opsin/${encodeURIComponent(query)}.json`);
          if (opsinResp.ok) {
            const opsinData = await opsinResp.json() as { smiles?: string };
            if (opsinData.smiles) { smiles = opsinData.smiles; source = 'OPSIN'; }
          }
        } catch { /* fallback below */ }
      }
      if (!smiles) {
        setNotice(`Probando NCI Cactus para "${query}"…`);
        try {
          const cactusResp = await fetch(`https://cactus.nci.nih.gov/chemical/structure/${encodeURIComponent(query)}/smiles`);
          if (cactusResp.ok) {
            const txt = (await cactusResp.text()).trim().split(/\r?\n/)[0]?.trim();
            if (txt && !txt.startsWith('<')) { smiles = txt; source = 'NCI Cactus'; }
          }
        } catch { /* handled below */ }
      }
      if (!smiles) throw new Error(`No se encontró estructura para "${raw}" en PubChem, OPSIN ni Cactus.`);
      const mol = OCL.Molecule.fromSmiles(smiles);
      readCall(mol, 'inventCoordinates', [{ keepHydrogens: false, seed: 1 }]);
      const imported = kekulizeAromatic(drawingFromMolecule(mol));
      setHistory((h) => [...h.slice(-49), drawing]); setFuture([]); setDrawing(imported); setSelected([]); setDialog(null);
      setNotice(`Importada desde ${source}: ${raw}`);
    } catch (error) { setNotice(error instanceof Error ? error.message : 'No se pudo importar el compuesto.'); }
  };
  const parseSmiles = () => {
    try {
      const imported = drawingFromMolecule(OCL.Molecule.fromSmiles(dialogText.trim()));
      setHistory((h) => [...h, drawing]); setFuture([]); setDrawing(imported); setSelected([]); setDialog(null); setNotice(`Se importaron ${imported.atoms.length} átomos.`);
    } catch (error) { setNotice(error instanceof Error ? `SMILES no válido: ${error.message}` : 'No se pudo leer la estructura SMILES.'); }
  };
  const exportSmiles = () => {
    try {
      const molecule = engineMolecule ?? OCL.Molecule.fromMolfile(molfileOf(drawing));
      const smiles = readCall(molecule, 'toSmiles');
      if (typeof smiles !== 'string') throw new Error('SMILES no disponible');
      download('molecula.smi', `${smiles}\n`, 'chemical/x-daylight-smiles');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'No se pudo generar SMILES para esta estructura.'); }
  };
  const exportMol = (sdf = false) => {
    try {
      const molecule = engineMolecule ?? OCL.Molecule.fromMolfile(molfileOf(drawing));
      const molfile = readCall(molecule, 'toMolfile');
      if (typeof molfile !== 'string') throw new Error('MOL no disponible');
      download(sdf ? 'molecula.sdf' : 'molecula.mol', molfile + (sdf ? '$$$$\n' : ''), 'chemical/x-mdl-molfile');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'No se pudo exportar la molécula.'); }
  };
  const appendOrReplaceDrawing = useCallback((imported: Drawing, mode: 'append' | 'replace') => {
    if (mode === 'replace' || (!drawing.atoms.length && !drawing.notes.length)) {
      commit(imported);
      setSelected(imported.atoms.map((a) => a.id));
      return;
    }
    const existingMaxX = Math.max(
      ...drawing.atoms.map((a) => a.x),
      ...drawing.notes.map((n) => n.x + (n.length ?? 40) / 2),
      260,
    );
    const existingCenterY = drawing.atoms.length
      ? drawing.atoms.reduce((s, a) => s + a.y, 0) / drawing.atoms.length
      : 270;
    const impMinX = imported.atoms.length ? Math.min(...imported.atoms.map((a) => a.x)) : 0;
    const impCenterY = imported.atoms.length
      ? imported.atoms.reduce((s, a) => s + a.y, 0) / imported.atoms.length
      : 270;
    const dx = existingMaxX + 95 - impMinX;
    const dy = existingCenterY - impCenterY;
    const shiftedAtoms = imported.atoms.map((a) => ({ ...a, x: a.x + dx, y: a.y + dy }));
    const shiftedNotes = imported.notes.map((n) => ({ ...n, x: n.x + dx, y: n.y + dy }));
    commit({
      atoms: [...drawing.atoms, ...shiftedAtoms],
      bonds: [...drawing.bonds, ...imported.bonds],
      notes: [...drawing.notes, ...shiftedNotes],
    });
    setSelected([...shiftedAtoms.map((a) => a.id), ...shiftedNotes.map((n) => n.id)]);
  }, [commit, drawing]);

  const handleSmartImportQuery = async (rawInput: string, mode: 'append' | 'replace') => {
    const raw = rawInput.trim();
    if (!raw) return;
    const kind = detectImportKind(raw);
    const spanishAliases: Record<string, string> = {
      nifedipina: 'nifedipine', cafeina: 'caffeine', 'cafeína': 'caffeine', aspirina: 'aspirin',
      benceno: 'benzene', tolueno: 'toluene', fenol: 'phenol', anilina: 'aniline', anisol: 'anisole',
      etanol: 'ethanol', metanol: 'methanol', acetona: 'acetone', cloroformo: 'chloroform',
      estilbeno: 'stilbene', flavona: 'flavone', fluoresceina: 'fluorescein', 'fluoresceína': 'fluorescein',
      cumarina: 'coumarin', pireno: 'pyrene', antraceno: 'anthracene', rodamina: 'rhodamine',
      ibuprofeno: 'ibuprofen', paracetamol: 'acetaminophen', naftaleno: 'naphthalene', piridina: 'pyridine',
      'acido benzoico': 'benzoic acid', 'ácido benzoico': 'benzoic acid',
      'acido acetico': 'acetic acid', 'ácido acético': 'acetic acid',
      'acido acetilsalicilico': 'aspirin', 'ácido acetilsalicílico': 'aspirin',
      'acido niflumico': 'niflumic acid', 'ácido niflúmico': 'niflumic acid',
      rufinamida: 'rufinamide', nilutamida: 'nilutamide',
    };
    const directSmiles: Record<string, string> = {
      dmf: 'CN(C)C=O', dmso: 'CS(=O)C', thf: 'C1CCOC1', dcm: 'ClCCl', mecn: 'CC#N', etoac: 'CCOC(=O)C',
      bodipy: 'F[B-]1(F)n2cccc2c(c3ccc[n+]13)',
    };
    try {
      if (kind === 'mol') {
        const imported = kekulizeAromatic(drawingFromMolecule(OCL.Molecule.fromMolfile(raw)));
        appendOrReplaceDrawing(imported, mode);
        setQuickImportOpen(false);
        setNotice(`MOL importado (${imported.atoms.length} átomos)`);
        return;
      }
      if (kind === 'smiles') {
        const mol = OCL.Molecule.fromSmiles(raw);
        readCall(mol, 'inventCoordinates', [{ keepHydrogens: false, seed: 1 }]);
        const imported = kekulizeAromatic(drawingFromMolecule(mol));
        appendOrReplaceDrawing(imported, mode);
        setQuickImportOpen(false);
        setNotice(`SMILES importado (${imported.atoms.length} átomos)`);
        return;
      }
      let smiles: string | undefined;
      let source = 'PubChem';
      const key = raw.toLowerCase();
      if (directSmiles[key]) {
        smiles = directSmiles[key];
        source = 'diccionario local';
      } else if (kind === 'cid') {
        const cid = raw.replace(/[^0-9]/g, '');
        setNotice(`Buscando CID ${cid} en PubChem…`);
        const resp = await fetch(`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cid}/property/IsomericSMILES,CanonicalSMILES/JSON`);
        if (resp.ok) {
          const data = await resp.json() as { PropertyTable?: { Properties?: Array<{ SMILES?: string; IsomericSMILES?: string; CanonicalSMILES?: string }> } };
          const p = data.PropertyTable?.Properties?.[0];
          smiles = p?.IsomericSMILES ?? p?.CanonicalSMILES ?? p?.SMILES;
        }
      } else if (kind === 'inchikey') {
        setNotice(`Buscando InChIKey en PubChem…`);
        const resp = await fetch(`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/inchikey/${encodeURIComponent(raw)}/property/IsomericSMILES,CanonicalSMILES/JSON`);
        if (resp.ok) {
          const data = await resp.json() as { PropertyTable?: { Properties?: Array<{ SMILES?: string; IsomericSMILES?: string; CanonicalSMILES?: string }> } };
          const p = data.PropertyTable?.Properties?.[0];
          smiles = p?.IsomericSMILES ?? p?.CanonicalSMILES ?? p?.SMILES;
        }
      } else if (kind === 'inchi') {
        setNotice(`Resolviendo InChI en NCI Cactus / PubChem…`);
        try {
          const cactus = await fetch(`https://cactus.nci.nih.gov/chemical/structure/${encodeURIComponent(raw)}/smiles`);
          if (cactus.ok) {
            const txt = (await cactus.text()).trim().split(/\r?\n/)[0]?.trim();
            if (txt && !txt.startsWith('<')) { smiles = txt; source = 'NCI Cactus'; }
          }
        } catch { /* fallback */ }
        if (!smiles) {
          const resp = await fetch('https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/inchi/property/IsomericSMILES,CanonicalSMILES/JSON', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: `inchi=${encodeURIComponent(raw)}`,
          });
          if (resp.ok) {
            const data = await resp.json() as { PropertyTable?: { Properties?: Array<{ SMILES?: string; IsomericSMILES?: string; CanonicalSMILES?: string }> } };
            const p = data.PropertyTable?.Properties?.[0];
            smiles = p?.IsomericSMILES ?? p?.CanonicalSMILES ?? p?.SMILES;
          }
        }
      } else {
        const query = spanishAliases[key] ?? raw;
        setNotice(`Buscando "${query}" en PubChem…`);
        const response = await fetch(`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(query)}/property/IsomericSMILES,CanonicalSMILES/JSON`);
        if (response.ok) {
          const data = await response.json() as { PropertyTable?: { Properties?: Array<{ SMILES?: string; ConnectivitySMILES?: string; IsomericSMILES?: string; CanonicalSMILES?: string }> } };
          const prop = data.PropertyTable?.Properties?.[0];
          smiles = prop?.IsomericSMILES ?? prop?.CanonicalSMILES ?? prop?.SMILES ?? prop?.ConnectivitySMILES;
        }
        if (!smiles) {
          setNotice(`Probando OPSIN (IUPAC) para "${query}"…`);
          try {
            const opsinResp = await fetch(`https://opsin.ch.cam.ac.uk/opsin/${encodeURIComponent(query)}.json`);
            if (opsinResp.ok) {
              const opsinData = await opsinResp.json() as { smiles?: string };
              if (opsinData.smiles) { smiles = opsinData.smiles; source = 'OPSIN'; }
            }
          } catch { /* fallback */ }
        }
        if (!smiles) {
          setNotice(`Probando NCI Cactus para "${query}"…`);
          try {
            const cactusResp = await fetch(`https://cactus.nci.nih.gov/chemical/structure/${encodeURIComponent(query)}/smiles`);
            if (cactusResp.ok) {
              const txt = (await cactusResp.text()).trim().split(/\r?\n/)[0]?.trim();
              if (txt && !txt.startsWith('<')) { smiles = txt; source = 'NCI Cactus'; }
            }
          } catch { /* handled below */ }
        }
      }
      if (!smiles) throw new Error(`No se encontró estructura para "${raw}".`);
      const mol = OCL.Molecule.fromSmiles(smiles);
      readCall(mol, 'inventCoordinates', [{ keepHydrogens: false, seed: 1 }]);
      const imported = kekulizeAromatic(drawingFromMolecule(mol));
      appendOrReplaceDrawing(imported, mode);
      setQuickImportOpen(false);
      setNotice(`Importada desde ${source}: ${raw}`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'No se pudo importar el compuesto.');
    }
  };

  const generate3DConformer = async (busyLabel = 'Generando geometría 3D (MMFF94)…'): Promise<{ atoms: Atom3D[]; xyzText: string; totalCharge: number } | null> => {
    const selAtomIds = new Set(drawing.atoms.filter((a) => selected.includes(a.id)).map((a) => a.id));
    const targetDrawing: Drawing = selAtomIds.size > 0
      ? {
          atoms: drawing.atoms.filter((a) => selAtomIds.has(a.id)),
          bonds: drawing.bonds.filter((b) => selAtomIds.has(b.a) && selAtomIds.has(b.b)),
          notes: [],
        }
      : drawing;
    if (!targetDrawing.atoms.length) throw new Error('Dibuja o importa una estructura primero.');
    if (conformerWorkerRef.current) {
      conformerWorkerRef.current.terminate();
      conformerWorkerRef.current = null;
    }
    const expanded = expandSuperatomsForEngine(targetDrawing);
    const molfile = molfileOf(expanded);
    const totalCharge = targetDrawing.atoms.reduce((sum, a) => sum + (a.charge ?? 0), 0);
    setCalcBusy({ label: selAtomIds.size > 0 ? `${busyLabel} (selección)` : busyLabel });
    return new Promise((resolve, reject) => {
      let worker: Worker;
      try {
        worker = new Worker(new URL('./conformerWorker.ts', import.meta.url), { type: 'module' });
      } catch (err) {
        setCalcBusy(null);
        reject(err instanceof Error ? err : new Error('No se pudo iniciar el hilo de cálculo 3D.'));
        return;
      }
      conformerWorkerRef.current = worker;
      worker.onmessage = (event: MessageEvent<{ ok: true; atoms: Atom3D[]; xyzText: string; totalCharge: number } | { ok: false; error: string }>) => {
        if (conformerWorkerRef.current === worker) conformerWorkerRef.current = null;
        worker.terminate();
        setCalcBusy(null);
        if (event.data.ok) resolve({ atoms: event.data.atoms, xyzText: event.data.xyzText, totalCharge: event.data.totalCharge });
        else reject(new Error(event.data.error));
      };
      worker.onerror = (err) => {
        if (conformerWorkerRef.current === worker) conformerWorkerRef.current = null;
        worker.terminate();
        setCalcBusy(null);
        reject(new Error(err.message || 'Error en el cálculo 3D.'));
      };
      worker.postMessage({ molfile, totalCharge });
    });
  };
  const exportXyz = async () => {
    try {
      const conf = await generate3DConformer('Generando conformero 3D (MMFF94)…');
      if (conf) { setViewer3D(conf); setNotice(''); }
    } catch (error) { setNotice(error instanceof Error ? error.message : 'No se pudo generar el conformero 3D.'); }
  };
  const openCompChemBuilder = async () => {
    try {
      const conf = await generate3DConformer('Calculando geometría 3D para input…');
      if (conf) { setCompChemData({ atoms: conf.atoms, totalCharge: conf.totalCharge }); setNotice(''); }
    } catch (error) { setNotice(error instanceof Error ? error.message : 'No se pudo preparar la geometría 3D.'); }
  };
  const exportPdf = () => {
    try {
      const pdfBytes = generateVectorPdf(drawing, documentStyle, cpkMode);
      download(`${activeTab.name.toLowerCase().replace(/\s+/g, '_')}.pdf`, pdfBytes, 'application/pdf');
      setNotice('PDF vectorial exportado');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'No se pudo exportar PDF.'); }
  };
  const exportCdxmlFile = () => {
    try {
      download(`${activeTab.name.toLowerCase().replace(/\s+/g, '_')}.cdxml`, exportCdxml(drawing), 'chemical/x-cdxml');
      setNotice('Archivo CDXML exportado');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'No se pudo exportar CDXML.'); }
  };
  const makeExportSvg = () => {
    const source = svgRef.current;
    if (!source) throw new Error('El lienzo no está disponible para exportar.');
    const xs = [...drawing.atoms.map((a) => a.x), ...drawing.notes.map((n) => n.x - 45), ...drawing.notes.map((n) => n.x + 45)];
    const ys = [...drawing.atoms.map((a) => a.y), ...drawing.notes.map((n) => n.y - 24), ...drawing.notes.map((n) => n.y + 24)];
    const pad = 28;
    const minX = xs.length ? Math.min(...xs) - pad : 0;
    const maxX = xs.length ? Math.max(...xs) + pad : 300;
    const minY = ys.length ? Math.min(...ys) - pad : 0;
    const maxY = ys.length ? Math.max(...ys) + pad : 200;
    const width = Math.max(60, Math.ceil(maxX - minX));
    const height = Math.max(60, Math.ceil(maxY - minY));
    const clone = source.cloneNode(true) as SVGSVGElement;
    clone.removeAttribute('class');
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(width));
    clone.setAttribute('height', String(height));
    clone.setAttribute('viewBox', `${minX.toFixed(1)} ${minY.toFixed(1)} ${width} ${height}`);
    clone.style.width = `${width}px`;
    clone.style.height = `${height}px`;

    const styleProperties = [
      'color', 'fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray',
      'stroke-dashoffset', 'stroke-linecap', 'stroke-linejoin', 'opacity', 'font-family', 'font-size',
      'font-weight', 'text-anchor', 'dominant-baseline', 'visibility', 'display', 'paint-order',
      'shape-rendering',
    ];
    const sourceElements = Array.from(source.querySelectorAll('*'));
    const cloneElements = Array.from(clone.querySelectorAll('*'));
    sourceElements.forEach((el, index) => {
      const computed = window.getComputedStyle(el);
      styleProperties.forEach((property) => {
        const value = computed.getPropertyValue(property);
        if (value) (cloneElements[index] as SVGElement).style.setProperty(property, value);
      });
    });

    // Reset pan/zoom group transform so export uses exact molecule coordinates
    const mainGroup = clone.querySelector('g[transform]');
    if (mainGroup) mainGroup.removeAttribute('transform');

    clone.querySelectorAll('.atom-hit, .atom-focus, .ring-ghost, .bond-preview, .chain-preview, .selection-rot-handle, .tracing-underlay, .lasso-preview, .erase-preview, .align-guide').forEach((el) => el.remove());
    clone.querySelectorAll('foreignObject').forEach((el) => el.remove());
    clone.querySelectorAll('defs, rect').forEach((el) => {
      if (el.tagName === 'defs' || el.getAttribute('fill')?.includes('dots') || el.getAttribute('width') === '100%') el.remove();
    });
    if (!documentStyle.transparent) {
      const background = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      background.setAttribute('x', minX.toFixed(1));
      background.setAttribute('y', minY.toFixed(1));
      background.setAttribute('width', String(width));
      background.setAttribute('height', String(height));
      background.setAttribute('fill', documentStyle.canvasBg || (documentStyle.darkCanvas ? '#20222c' : '#ffffff'));
      clone.insertBefore(background, clone.firstChild);
    }
    return { svg: clone, width, height };
  };
  const rasterizeCanvas = async () => {
    const { svg, width, height } = makeExportSvg();
    const imageUrl = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml;charset=utf-8' }));
    try {
      const image = new Image();
      image.src = imageUrl;
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error('No se pudo rasterizar el lienzo SVG.'));
      });
      const baseScale = documentStyle.pngResolution === 1 ? 1 : documentStyle.pngResolution === 600 ? 4 : 2;
      const scale = Math.round(baseScale * (documentStyle.exportScale ?? 1));
      const canvas = document.createElement('canvas');
      canvas.width = width * scale;
      canvas.height = height * scale;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('No se pudo crear el lienzo PNG.');
      if (!documentStyle.transparent) {
        context.fillStyle = documentStyle.canvasBg || (documentStyle.darkCanvas ? '#20222c' : '#ffffff');
        context.fillRect(0, 0, canvas.width, canvas.height);
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas;
    } finally {
      URL.revokeObjectURL(imageUrl);
    }
  };
  const canvasToPngBlob = (canvas: HTMLCanvasElement) => new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('No se pudo crear el archivo PNG.')), 'image/png');
  });
  const exportSvg = () => {
    try {
      const { svg } = makeExportSvg();
      download('molecula.svg', new XMLSerializer().serializeToString(svg), 'image/svg+xml');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'No se pudo exportar SVG.');
    }
  };
  const exportPng = async () => {
    try {
      const canvas = await rasterizeCanvas();
      download('molecula.png', await canvasToPngBlob(canvas), 'image/png');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'No se pudo exportar PNG.');
    }
  };
  const copySvgToClipboard = async () => {
    try {
      const { svg } = makeExportSvg();
      await navigator.clipboard.writeText(new XMLSerializer().serializeToString(svg));
      setNotice('SVG copiado al portapapeles');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'No se pudo copiar el SVG.'); }
  };
  const copyPngToClipboard = async () => {
    try {
      const canvas = await rasterizeCanvas();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': await canvasToPngBlob(canvas) })]);
      setNotice('PNG copiado al portapapeles');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'No se pudo copiar el PNG.'); }
  };
  const fitToContent = () => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || (!drawing.atoms.length && !drawing.notes.length)) {
      setPan({ x: 0, y: 0 });
      setZoom(100);
      return;
    }
    const xs = [...drawing.atoms.map((a) => a.x), ...drawing.notes.map((n) => n.x)];
    const ys = [...drawing.atoms.map((a) => a.y), ...drawing.notes.map((n) => n.y)];
    const minX = Math.min(...xs) - 60, maxX = Math.max(...xs) + 60;
    const minY = Math.min(...ys) - 60, maxY = Math.max(...ys) + 60;
    const bw = Math.max(120, maxX - minX), bh = Math.max(120, maxY - minY);
    const nextZoom = Math.max(50, Math.min(160, Math.round(Math.min(rect.width / bw, rect.height / bh) * 85)));
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    setZoom(nextZoom);
    setPan({
      x: Math.round(rect.width / 2 - cx * (nextZoom / 100)),
      y: Math.round(rect.height / 2 - cy * (nextZoom / 100)),
    });
  };
  const newProject = () => {
    setHistory((h) => [...h.slice(-49), drawing]); setFuture([]); setDrawing({ atoms: [], bonds: [], notes: [] }); setSelected([]); setTool('select');
  };
  const saveProject = () => download('proyecto-molecula.json', JSON.stringify({ version: 1, drawing, documentStyle }, null, 2), 'application/json');
  const openProject = async (file?: File) => {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text()) as { drawing?: Drawing; documentStyle?: DocumentStyle };
      if (!data.drawing || !Array.isArray(data.drawing.atoms) || !Array.isArray(data.drawing.bonds)) throw new Error('Formato no reconocido');
      setHistory((h) => [...h.slice(-49), drawing]); setFuture([]); setDrawing({ atoms: data.drawing.atoms, bonds: data.drawing.bonds, notes: data.drawing.notes ?? [] });
      if (data.documentStyle) { setDocumentStyle(data.documentStyle); setCpkMode(data.documentStyle.cpk); }
      setSelected([]); setNotice('Proyecto abierto correctamente');
    } catch (error) { setNotice(error instanceof Error ? `No se pudo abrir: ${error.message}` : 'No se pudo abrir el proyecto'); }
  };
  const openMolFile = async (file?: File, mode: 'append' | 'replace' = 'replace') => {
    if (!file) return;
    try {
      const name = file.name.toLowerCase();
      const text = await file.text();
      if (name.endsWith('.json')) { await openProject(file); setDialog(null); setQuickImportOpen(false); return; }
      if (name.endsWith('.sdf')) {
        const blocks = parseSdfMulti(text);
        if (blocks.length > 1) {
          const cols = Math.min(4, Math.ceil(Math.sqrt(blocks.length)));
          const allAtoms: Atom[] = [];
          const allBonds: Bond[] = [];
          blocks.forEach((blk, idx) => {
            try {
              const d = kekulizeAromatic(drawingFromMolecule(OCL.Molecule.fromMolfile(blk)));
              const col = idx % cols, row = Math.floor(idx / cols);
              const ox = 220 + col * 240, oy = 180 + row * 210;
              const cx = d.atoms.reduce((s, a) => s + a.x, 0) / (d.atoms.length || 1);
              const cy = d.atoms.reduce((s, a) => s + a.y, 0) / (d.atoms.length || 1);
              allAtoms.push(...d.atoms.map((a) => ({ ...a, x: a.x - cx + ox, y: a.y - cy + oy })));
              allBonds.push(...d.bonds);
            } catch { /* skip bad entry */ }
          });
          appendOrReplaceDrawing({ atoms: allAtoms, bonds: allBonds, notes: [] }, mode);
          setDialog(null); setQuickImportOpen(false);
          setNotice(`Importadas ${blocks.length} moléculas desde ${file.name} en cuadrícula`);
          return;
        }
      }
      let imported: Drawing;
      if (name.endsWith('.cdxml')) {
        imported = kekulizeAromatic(parseCdxml(text));
      } else if (name.endsWith('.xyz')) {
        const mol = OCL.Molecule.fromMolfile(parseXyzToMolfile(text));
        readCall(mol, 'inventCoordinates', [{ keepHydrogens: false, seed: 1 }]);
        imported = kekulizeAromatic(drawingFromMolecule(mol));
      } else if (name.endsWith('.cif')) {
        const mol = OCL.Molecule.fromMolfile(parseCifToMolfile(text));
        readCall(mol, 'inventCoordinates', [{ keepHydrogens: false, seed: 1 }]);
        imported = kekulizeAromatic(drawingFromMolecule(mol));
      } else if (name.endsWith('.pdb')) {
        const mol = OCL.Molecule.fromMolfile(parsePdbToMolfile(text));
        readCall(mol, 'inventCoordinates', [{ keepHydrogens: false, seed: 1 }]);
        imported = kekulizeAromatic(drawingFromMolecule(mol));
      } else if (name.endsWith('.log') || name.endsWith('.out') || name.endsWith('.com') || name.endsWith('.gjf') || name.endsWith('.inp')) {
        const atoms3D = parseCompChemOutputTo3D(text);
        const mol = OCL.Molecule.fromMolfile(coords3DToMolfile(atoms3D));
        readCall(mol, 'inventCoordinates', [{ keepHydrogens: false, seed: 1 }]);
        imported = kekulizeAromatic(drawingFromMolecule(mol));
        if (name.endsWith('.log') || name.endsWith('.out')) {
          const analysis = parseCompChemOutputAnalysis(text);
          if (analysis.scfEnergyHartree !== undefined || analysis.frequencies.length > 0 || analysis.tddftStates.length > 0) {
            setCompChemResults({ filename: file.name, analysis });
          }
        }
      } else {
        imported = kekulizeAromatic(drawingFromMolecule(OCL.Molecule.fromMolfile(text)));
      }
      appendOrReplaceDrawing(imported, mode);
      setDialog(null); setQuickImportOpen(false);
      setNotice(`Importados ${imported.atoms.length} átomos desde ${file.name}`);
    } catch (error) { setNotice(error instanceof Error ? `No se pudo importar: ${error.message}` : 'No se pudo leer el archivo.'); }
  };
  const handleDropFile = (event: ReactDragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDraggingFile(false);
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    if (file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      setTracingImage({ url, opacity: 0.35 });
      setNotice('Imagen cargada como calco de fondo (no se incluirá al exportar)');
      return;
    }
    void openMolFile(file, drawing.atoms.length ? 'append' : 'replace');
  };
  const expandSelectedGroup = () => {
    if (!selectedExpandableAtom) return;
    const { atom, group } = selectedExpandableAtom;
    const key = normalizeGroupKey(atom.element);
    const parentBond = drawing.bonds.find((b) => b.a === atom.id || b.b === atom.id);
    const parentId = parentBond ? (parentBond.a === atom.id ? parentBond.b : parentBond.a) : null;
    const parentAtom = parentId ? atomMap.get(parentId) ?? null : null;
    const sub = buildExpandedGroupSubstructure(key, atom, parentAtom, BOND_LENGTH, 'grp');
    if (!sub) { setNotice('No se pudo expandir el grupo'); return; }
    const rewiredBonds = drawing.bonds.map((b) => ({
      ...b,
      a: b.a === atom.id ? sub.rootId : b.a,
      b: b.b === atom.id ? sub.rootId : b.b,
    }));
    commit({
      ...drawing,
      atoms: [...drawing.atoms.filter((a) => a.id !== atom.id), ...sub.atoms],
      bonds: [...rewiredBonds, ...sub.bonds],
    });
    setSelected(sub.atoms.map((a) => a.id));
    setNotice(`Grupo ${group.label} expandido con conectividad exacta`);
  };
  const insertAnalysisBox = () => {
    if (!drawing.atoms.length) return;
    const maxY = Math.max(...drawing.atoms.map((a) => a.y));
    const cx = drawing.atoms.reduce((s, a) => s + a.x, 0) / drawing.atoms.length;
    const summary = `${activeFormula} · Masa exacta: ${activeExactMass.toFixed(4)} · MW: ${activeMolecularWeight.toFixed(2)} · ${elementalAnalysis.text}`;
    commit({ ...drawing, notes: [...drawing.notes, { id: id(), x: cx - 120, y: maxY + 46, kind: 'text', text: summary }] });
    setNotice('Análisis elemental insertado en el lienzo');
  };
  const addTab = () => {
    const nextNum = tabs.length + 1;
    const nextTab: DocTab = { id: id(), name: `Molécula ${nextNum}`, drawing: { atoms: [], bonds: [], notes: [] } };
    setTabs((prev) => [...prev, nextTab]);
    setActiveTabId(nextTab.id);
    setSelected([]);
  };
  const closeTab = (tabId: string) => {
    if (tabs.length <= 1) return;
    const remaining = tabs.filter((t) => t.id !== tabId);
    setTabs(remaining);
    if (activeTabId === tabId) setActiveTabId(remaining[0].id);
    setSelected([]);
  };
  const addTextNote = () => { if (dialogText.trim()) commit({ ...drawing, notes: [...drawing.notes, { id: id(), ...textPosition, kind: 'text', text: dialogText.trim() }] }); setDialog(null); };
  const addCharge = (delta: number) => { const target = selected[0]; if (!target) return; commit({ ...drawing, atoms: drawing.atoms.map((a) => a.id === target ? { ...a, charge: (a.charge ?? 0) + delta } : a) }); };
  const handleKey = useCallback((event: KeyboardEvent) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    if (event.code === 'Space') { setSpacePanning(true); return; }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !event.shiftKey) {
      event.preventDefault(); setQuickImportOpen(true); return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); event.shiftKey ? redo() : undo(); return; }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') { event.preventDefault(); redo(); return; }
    if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'k') { event.preventDefault(); clean(); return; }
    if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'c') { event.preventDefault(); void copyPngToClipboard(); return; }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
      event.preventDefault();
      setSelected([...drawing.atoms.map((a) => a.id), ...drawing.notes.map((n) => n.id)]);
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'd') {
      event.preventDefault(); duplicateSelection(); return;
    }
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === 'c') {
      if (selected.length) {
        event.preventDefault();
        const atoms = drawing.atoms.filter((a) => selected.includes(a.id));
        const bonds = drawing.bonds.filter((b) => selected.includes(b.a) && selected.includes(b.b));
        const notes = drawing.notes.filter((n) => selected.includes(n.id));
        setInternalClipboard({ atoms, bonds, notes });
        if (activeCanonicalSmiles) navigator.clipboard?.writeText(activeCanonicalSmiles).catch(() => {});
        setNotice('Selección copiada');
      }
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'v') {
      event.preventDefault();
      navigator.clipboard.readText().then((text) => {
        const value = text.trim();
        if (value && value !== activeCanonicalSmiles) {
          try {
            const imported = value.includes('V2000') || value.includes('M  END')
              ? drawingFromMolecule(OCL.Molecule.fromMolfile(value))
              : drawingFromMolecule(OCL.Molecule.fromSmiles(value));
            appendOrReplaceDrawing(kekulizeAromatic(imported), drawing.atoms.length ? 'append' : 'replace');
            setNotice('Estructura añadida desde el portapapeles');
            return;
          } catch { /* fall through to internal clipboard */ }
        }
        if (internalClipboard && (internalClipboard.atoms.length || internalClipboard.notes.length)) {
          const copies = internalClipboard.atoms.map((a) => ({ ...a, id: id(), x: a.x + 32, y: a.y + 32 }));
          const map = new Map(internalClipboard.atoms.map((a, i) => [a.id, copies[i].id]));
          const bonds = internalClipboard.bonds.map((b) => ({ ...b, id: id(), a: map.get(b.a)!, b: map.get(b.b)! }));
          const notes = internalClipboard.notes.map((n) => ({ ...n, id: id(), x: n.x + 32, y: n.y + 32 }));
          commit({ ...drawing, atoms: [...drawing.atoms, ...copies], bonds: [...drawing.bonds, ...bonds], notes: [...drawing.notes, ...notes] });
          setSelected([...copies.map((a) => a.id), ...notes.map((n) => n.id)]);
          setNotice('Fragmento pegado');
        } else {
          setNotice('El portapapeles no contiene un SMILES o MOL válido');
        }
      }).catch(() => setNotice('No se pudo leer el portapapeles'));
      return;
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      if (hovered && atomMap.has(hovered)) {
        commit({ ...drawing, atoms: drawing.atoms.filter((atom) => atom.id !== hovered), bonds: drawing.bonds.filter((bond) => bond.a !== hovered && bond.b !== hovered) });
      } else if (hovered) {
        commit({ ...drawing, bonds: drawing.bonds.filter((bond) => bond.id !== hovered), notes: drawing.notes.filter((note) => note.id !== hovered) });
      } else removeSelection();
      setHovered(null);
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key === ',') {
      event.preventDefault(); setSettingsOpen((o) => !o); return;
    }
    if (event.key === 'F1' || (event.key === '?' && !event.ctrlKey && !event.metaKey)) {
      event.preventDefault(); setCheatsheetOpen((o) => !o); return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key === '0') {
      event.preventDefault(); setPan({ x: 0, y: 0 }); setZoom(100); return;
    }
    if (event.key === 'Escape') { setSelected([]); setTool('select'); setRingMenuOpen(false); setInlineLabel(null); setEditingNote(null); setQuickImportOpen(false); setCheatsheetOpen(false); setRotationDialog(null); setScaleDialogOpen(false); setLatexModal(null); setTextModal(null); setChainStart(null); setChainEnd(null); setChainCisIndices([]); setChainLockedBaseAngle(null); setMirrorCursor(null); setOrbitalCursor(null); setArrowCursor(null); setCycleCursor(null); return; }
    if (event.key === 'Enter' && hovered) {
      const atom = atomMap.get(hovered);
      if (atom) { setInlineLabel({ atomId: atom.id, value: atom.element === 'C' ? '' : atom.element }); return; }
    }
    const key = event.key.toLowerCase();
    const atom = hovered ? atomMap.get(hovered) : undefined;
    const hoveredBond = hovered ? drawing.bonds.find((b) => b.id === hovered) : undefined;

    // Hover on bond: 1/2/3 bond order, w/d/u stereochemistry (with Undo support)
    if (hoveredBond && ['1', '2', '3', 'w', 'd', 'u'].includes(key)) {
      const kindMap: Record<string, string> = { '1': 'single', '2': 'double', '3': 'triple', w: 'wedge', d: 'hash', u: 'wavy' };
      commit({ ...drawing, bonds: drawing.bonds.map((b) => b.id === hoveredBond.id ? { ...b, kind: kindMap[key] } : b) });
      return;
    }

    // Hover on atom: ChemDraw-style quick edits WITHOUT leaving current tool
    const shortcutElement: Record<string, string> = { c: 'C', h: 'H', n: 'N', o: 'O', f: 'F', s: 'S', p: 'P', b: 'B', i: 'I', l: 'Cl', r: 'Br' };
    const chosenElement = shortcutElement[key];
    if (atom) {
      if (event.key === '+' || event.key === '=') {
        commit({ ...drawing, atoms: drawing.atoms.map((a) => a.id === atom.id ? { ...a, charge: (a.charge ?? 0) + 1 } : a) });
        return;
      }
      if (event.key === '-') {
        commit({ ...drawing, atoms: drawing.atoms.map((a) => a.id === atom.id ? { ...a, charge: (a.charge ?? 0) - 1 } : a) });
        return;
      }
      if (key === 'k') { sproutFromAtom(atom, 'double', 'O'); return; }
      if (chosenElement) {
        commit({ ...drawing, atoms: drawing.atoms.map((a) => a.id === atom.id ? { ...a, element: chosenElement } : a) });
        return;
      }
    }

    // Live cis/trans toggle on the CURRENT bond index while placing a 2-click aliphatic chain
    if (tool === 'chain' && chainStart && chainEnd) {
      if (key === 'r' || key === 'f') {
        event.preventDefault();
        const snapHex = gridMode === 'hex' && gridSnap;
        const segLen = snapHex ? BOND_LENGTH * (gridScale / 100) : BOND_LENGTH;
        const stepForward = segLen * Math.cos(Math.PI / 6);
        const curCount = Math.max(1, Math.min(24, Math.round(Math.hypot(chainEnd.x - chainStart.x, chainEnd.y - chainStart.y) / stepForward)));
        const lastBondIdx = curCount - 1;
        if (lastBondIdx >= 1) {
          setChainCisIndices((prev) => {
            const exists = prev.includes(lastBondIdx);
            const next = exists ? prev.filter((idx) => idx !== lastBondIdx) : [...prev.filter((idx) => idx < curCount), lastBondIdx];
            if (next.length > 0 && chainLockedBaseAngle === null) {
              setChainLockedBaseAngle(computeChainBaseAngle(chainStart, chainEnd));
            } else if (next.length === 0) {
              setChainLockedBaseAngle(null);
            }
            return next;
          });
        }
        return;
      }
      if (event.key === 'Tab') {
        event.preventDefault();
        setChainFlip((v) => (v === 1 ? -1 : 1));
        return;
      }
    }

    // Tab opens custom rotation dialog (for ring template or active selection)
    if (event.key === 'Tab') {
      if (tool === 'ring') {
        event.preventDefault();
        setRotationInput(String(ringAngle));
        setRotationDialog('ring');
        return;
      }
      if (tool === 'mirror') {
        event.preventDefault();
        setRotationInput(String(mirrorAngle));
        setRotationDialog('mirror');
        return;
      }
      if (ORBITAL_KIND_SET.has(tool)) {
        event.preventDefault();
        setRotationInput(String(orbitalAngle));
        setRotationDialog('orbital');
        return;
      }
      if (ARROW_TOOL_SET.has(tool)) {
        event.preventDefault();
        setRotationInput(String(arrowAngle));
        setRotationDialog('arrow');
        return;
      }
      if (selected.some((sid) => atomMap.has(sid) || drawing.notes.some((n) => n.id === sid))) {
        event.preventDefault();
        setRotationInput('30');
        setRotationDialog('selection');
        return;
      }
    }

    // Rotate selected orbitals/notes/atoms in select/lasso mode with R, [, ]
    if ((tool === 'select' || tool === 'lasso') && !atom && selected.length > 0 && (key === 'r' || event.key === ']' || event.key === '[')) {
      const hasNotesOrMulti = drawing.notes.some((n) => selected.includes(n.id)) || selected.filter((sid) => atomMap.has(sid)).length >= 2;
      if (hasNotesOrMulti) {
        event.preventDefault();
        const step = event.shiftKey ? 15 : 30;
        const dir = event.key === '[' ? -1 : 1;
        rotateSelectionByDegrees(dir * step);
        return;
      }
    }

    // Flip catalytic arrow curvature (convergent / entry-exit / arc) before placing (F)
    if ((tool === 'arc_converge' || tool === 'arc_inout' || tool === 'arc_arrow') && !atom && key === 'f') {
      event.preventDefault();
      setArrowFlip((f) => !f);
      return;
    }

    // Rotate ring template, mirror plane, orbital, arrow, or catalytic cycle preview before placing (R, [, ])
    if ((tool === 'ring' || tool === 'mirror' || tool === 'catalytic_cycle' || ORBITAL_KIND_SET.has(tool) || ARROW_TOOL_SET.has(tool)) && !atom && (key === 'r' || event.key === ']' || event.key === '[')) {
      event.preventDefault();
      const step = event.shiftKey ? 15 : (tool === 'mirror' ? 15 : 30);
      const dir = event.key === '[' ? -1 : 1;
      if (tool === 'ring') setRingAngle((a) => (a + dir * step + 360) % 360);
      else if (tool === 'mirror') setMirrorAngle((a) => (a + dir * step + 360) % 180);
      else if (tool === 'catalytic_cycle') setCycleConfig((c) => ({ ...c, angle: (c.angle + dir * step + 360) % 360 }));
      else if (ARROW_TOOL_SET.has(tool)) setArrowAngle((a) => (a + dir * step + 360) % 360);
      else setOrbitalAngle((a) => (a + dir * step + 360) % 360);
      return;
    }

    // Global ChemDraw-style tool hotkeys (no modifier)
    if (!event.ctrlKey && !event.metaKey && !event.altKey) {
      if (key === 'v') { setTool('select'); return; }
      if (key === 'q') { setTool('lasso'); return; }
      if (key === 'm') { setTool('pan'); return; }
      if (key === 'e') { setTool('erase'); return; }
      if (key === 'w') { setTool('wedge'); return; }
      if (key === 'd') { setTool('hash'); return; }
      if (key === 'u') { setTool('wavy'); return; }
      if (key === 'g') { setTool('chain'); return; }
      if (key === 't') { setTool('text'); return; }
      if (key === '1' || event.key === '-') { setTool('bond'); return; }
      if (key === '2' || event.key === '=') { setTool('double'); return; }
      if (key === '3') { setTool('triple'); return; }
      if (key === 'a') { setRingTemplate(ringTemplates[0]); setTool('ring'); return; }
      if (key === '6') { setRingTemplate(ringTemplates[1]); setTool('ring'); return; }
      if (key === '5') { setRingTemplate(ringTemplates[3]); setTool('ring'); return; }
      if (key === '4') { setRingTemplate(ringTemplates[4]); setTool('ring'); return; }
      if (chosenElement) { setElement(chosenElement); setTool('atom'); }
    }
  }, [activeCanonicalSmiles, appendOrReplaceDrawing, arrowAngle, atomMap, commit, drawing, duplicateSelection, hovered, internalClipboard, mirrorAngle, orbitalAngle, redo, removeSelection, ringAngle, rotateSelectionByDegrees, selected, tool, undo]);
  useEffect(() => {
    const onKeyUp = (e: KeyboardEvent) => { if (e.code === 'Space') setSpacePanning(false); };
    window.addEventListener('keydown', handleKey);
    window.addEventListener('keyup', onKeyUp);
    return () => { window.removeEventListener('keydown', handleKey); window.removeEventListener('keyup', onKeyUp); };
  }, [handleKey]);
  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(''), 3500); return () => window.clearTimeout(timer); }, [notice]);


  const atomDisplayMap = useMemo(() => new Map(
    drawing.atoms.map((a) => [a.id, getAtomDisplayInfo(a, drawing.bonds, atomMap, documentStyle.showMethyl)]),
  ), [drawing.atoms, drawing.bonds, atomMap, documentStyle.showMethyl]);

  const selectionBounds = useMemo(() => {
    const selAtoms = drawing.atoms.filter((a) => selected.includes(a.id));
    const selNotes = drawing.notes.filter((n) => selected.includes(n.id));
    if (selAtoms.length + selNotes.length === 0) return null;
    if (selAtoms.length === 1 && selNotes.length === 0) return null;
    const minXs: number[] = selAtoms.map((a) => a.x);
    const maxXs: number[] = selAtoms.map((a) => a.x);
    const minYs: number[] = selAtoms.map((a) => a.y);
    const maxYs: number[] = selAtoms.map((a) => a.y);
    for (const n of selNotes) {
      let rx = 24, ry = 24;
      if (ORBITAL_KIND_SET.has(n.kind)) {
        const s = n.size ?? (n.kind === 'lone_pair' ? 10 : n.kind === 'radical' ? 4 : 28);
        rx = Math.max(12, s * 1.05);
        ry = Math.max(12, s * 1.05);
      } else if (n.kind === 'highlight_box') {
        rx = (n.width ?? 110) / 2;
        ry = (n.height ?? 76) / 2;
      } else if (n.kind === 'arc_arrow') {
        const R = n.radius ?? 115;
        const h = ((Math.max(12, Math.min(320, n.sweepDeg ?? 75)) / 2) * Math.PI) / 180;
        const fl = n.flip ? -1 : 1;
        const x1 = -R * Math.sin(h), y1 = R * (1 - Math.cos(h)) * fl;
        const x2 = R * Math.sin(h), y2 = y1;
        const rad = ((n.angle ?? 0) * Math.PI) / 180;
        const c = Math.cos(rad), s = Math.sin(rad);
        const pts: [number, number][] = [[0, 0], [x1, y1], [x2, y2]];
        for (const [px, py] of pts) {
          const wx = n.x + px * c - py * s;
          const wy = n.y + px * s + py * c;
          minXs.push(wx - 10); maxXs.push(wx + 10);
          minYs.push(wy - 10); maxYs.push(wy + 10);
        }
        continue;
      } else if (n.kind === 'arc_converge') {
        const L = n.length ?? 86;
        const fl = n.flip ? -1 : 1;
        const rad = ((n.angle ?? 0) * Math.PI) / 180;
        const c = Math.cos(rad), s = Math.sin(rad);
        const pts: [number, number][] = [[-L * 0.82, -L * 0.56 * fl], [0, 0], [L * 0.34, 0]];
        for (const [px, py] of pts) {
          const wx = n.x + px * c - py * s;
          const wy = n.y + px * s + py * c;
          minXs.push(wx - 10); maxXs.push(wx + 10);
          minYs.push(wy - 10); maxYs.push(wy + 10);
        }
        continue;
      } else if (n.kind === 'arc_inout') {
        const g = getArcInOutGeometry(n.length ?? 92, Boolean(n.flip));
        const rad = ((n.angle ?? 0) * Math.PI) / 180;
        const c = Math.cos(rad), s = Math.sin(rad);
        const pts: [number, number][] = [[g.x1, g.y1], [0, 0], [g.x2, g.y2]];
        for (const [px, py] of pts) {
          const wx = n.x + px * c - py * s;
          const wy = n.y + px * s + py * c;
          minXs.push(wx - 10); maxXs.push(wx + 10);
          minYs.push(wy - 10); maxYs.push(wy + 10);
        }
        continue;
      } else if (['arrow', 'equilibrium', 'retro', 'hv_arrow', 'nonrad_arrow', 'dashed_arrow', 'energy_level'].includes(n.kind)) {
        const half = (n.length ?? 92) / 2;
        rx = half;
        ry = 16;
      }
      minXs.push(n.x - rx); maxXs.push(n.x + rx);
      minYs.push(n.y - ry); maxYs.push(n.y + ry);
    }
    const minX = Math.min(...minXs), maxX = Math.max(...maxXs), minY = Math.min(...minYs), maxY = Math.max(...maxYs);
    const cx = selAtoms.length + selNotes.length === 1 && selNotes.length === 1 ? selNotes[0].x : (minX + maxX) / 2;
    const cy = selAtoms.length + selNotes.length === 1 && selNotes.length === 1 ? selNotes[0].y : (minY + maxY) / 2;
    return { minX, maxX, minY, maxY, cx, cy };
  }, [drawing.atoms, drawing.notes, selected]);

  const renderBond = (bond: Bond) => {
    const a = atomMap.get(bond.a), b = atomMap.get(bond.b); if (!a || !b) return null;
    const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy) || 1;
    const gapOffset = Math.max(2.6, length * documentStyle.doubleGap * 0.0042);
    const ox = -dy / length * gapOffset, oy = dx / length * gapOffset;
    const active = hovered === bond.id || selected.includes(bond.id) || (selected.includes(a.id) && selected.includes(b.id));
    const baseColor = bond.color ?? (cpkMode ? (documentStyle.darkCanvas ? '#e8edf5' : '#273142') : (documentStyle.darkCanvas ? '#e8edf5' : '#000000'));
    const color = active ? '#576ee9' : baseColor;
    const labelPad = (atom: Atom) => {
      const info = atomDisplayMap.get(atom.id);
      if (!info || info.hidden) return 0;
      return Math.max(9, documentStyle.labelSize * 0.62);
    };
    const tux = dx / length, tuy = dy / length;
    const ax = a.x + tux * labelPad(a), ay = a.y + tuy * labelPad(a);
    const bx = b.x - tux * labelPad(b), by = b.y - tuy * labelPad(b);
    const clickBond = (event: ReactMouseEvent<SVGGElement>) => {
      event.stopPropagation();
      if (tool === 'erase') { commit({ ...drawing, bonds: drawing.bonds.filter((b) => b.id !== bond.id) }); return; }
      if (tool === 'bond' || tool === 'double' || tool === 'triple') {
        const next = tool === 'triple' ? 'triple' : tool === 'double' ? 'double' : bond.kind === 'single' ? 'double' : bond.kind === 'double' ? 'triple' : 'single';
        commit({ ...drawing, bonds: drawing.bonds.map((b) => b.id === bond.id ? { ...b, kind: next } : b) }); setSelected([bond.id]); return;
      }
      if (['wedge', 'hash', 'wavy', 'aromatic', 'dative', 'hbond'].includes(tool)) {
        if (tool === 'dative' && bond.kind === 'dative') {
          commit({ ...drawing, bonds: drawing.bonds.map((b) => b.id === bond.id ? { ...b, a: b.b, b: b.a } : b) });
          setSelected([bond.id]);
          return;
        }
        const kind = bond.kind === tool && (tool === 'wedge' || tool === 'hash') ? (tool === 'wedge' ? 'hash' : 'wedge') : tool;
        commit({ ...drawing, bonds: drawing.bonds.map((b) => b.id === bond.id ? { ...b, kind } : b) }); setSelected([bond.id]); return;
      }
      setSelected([bond.id]);
    };
    if (bond.kind === 'wedge') {
      return (
        <g key={bond.id} onClick={clickBond} onMouseEnter={() => setHovered(bond.id)} onMouseLeave={() => setHovered(null)}>
          <path d={`M${ax} ${ay} L${bx + ox * 1.45} ${by + oy * 1.45} L${bx - ox * 1.45} ${by - oy * 1.45} Z`} fill={color} stroke={color} strokeWidth="0.6" strokeLinejoin="round"/>
        </g>
      );
    }
    if (bond.kind === 'hash') {
      const steps = 6;
      return (
        <g key={bond.id} onClick={clickBond} onMouseEnter={() => setHovered(bond.id)} onMouseLeave={() => setHovered(null)} stroke={color} strokeWidth={Math.max(1, documentStyle.bondWidth * 0.9)} strokeLinecap="round">
          <line x1={ax} y1={ay} x2={bx} y2={by} stroke="transparent" strokeWidth="10"/>
          {Array.from({ length: steps }, (_, idx) => {
            const f = (idx + 1) / steps;
            const mx = ax + (bx - ax) * f, my = ay + (by - ay) * f;
            return <line key={idx} x1={mx + ox * 1.45 * f} y1={my + oy * 1.45 * f} x2={mx - ox * 1.45 * f} y2={my - oy * 1.45 * f}/>;
          })}
        </g>
      );
    }
    if (bond.kind === 'dative') {
      const hLen = 9, hW = 4.6;
      const hx = bx - tux * hLen, hy = by - tuy * hLen;
      return (
        <g key={bond.id} onClick={clickBond} onMouseEnter={() => setHovered(bond.id)} onMouseLeave={() => setHovered(null)} stroke={color} strokeWidth={active ? documentStyle.bondWidth + 0.6 : documentStyle.bondWidth} strokeLinecap="round">
          <line x1={ax} y1={ay} x2={bx} y2={by} stroke="transparent" strokeWidth="10"/>
          <line x1={ax} y1={ay} x2={hx} y2={hy}/>
          <path d={`M${bx} ${by} L${hx - tuy * hW} ${hy + tux * hW} L${hx + tuy * hW} ${hy - tux * hW} Z`} fill={color} stroke="none"/>
        </g>
      );
    }
    if (bond.kind === 'hbond') {
      return (
        <g key={bond.id} onClick={clickBond} onMouseEnter={() => setHovered(bond.id)} onMouseLeave={() => setHovered(null)} stroke={color} strokeWidth={active ? documentStyle.bondWidth + 0.6 : documentStyle.bondWidth} strokeLinecap="round">
          <line x1={ax} y1={ay} x2={bx} y2={by} stroke="transparent" strokeWidth="10"/>
          <line x1={ax} y1={ay} x2={bx} y2={by} strokeDasharray="3.2 4.2"/>
        </g>
      );
    }
    const ringCenter = findBondRingCentroid(bond, drawing.atoms, drawing.bonds);
    const midpoint = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const n1x = -dy / length, n1y = dx / length;
    const inwardDot = ringCenter ? (ringCenter.x - midpoint.x) * n1x + (ringCenter.y - midpoint.y) * n1y : 1;
    const nx = inwardDot >= 0 ? n1x : -n1x;
    const ny = inwardDot >= 0 ? n1y : -n1y;
    const inset = length * 0.14;
    const p1 = { x: ax + nx * gapOffset + tux * inset, y: ay + ny * gapOffset + tuy * inset };
    const p2 = { x: bx + nx * gapOffset - tux * inset, y: by + ny * gapOffset - tuy * inset };
    return (
      <g key={bond.id} onClick={clickBond} onMouseEnter={() => setHovered(bond.id)} onMouseLeave={() => setHovered(null)} stroke={color} strokeWidth={active ? documentStyle.bondWidth + 0.6 : documentStyle.bondWidth} strokeLinecap="round">
        <line x1={ax} y1={ay} x2={bx} y2={by} stroke="transparent" strokeWidth="10"/>
        {bond.kind === 'double' && !ringCenter ? (
          <>
            <line x1={ax + ox * 0.55} y1={ay + oy * 0.55} x2={bx + ox * 0.55} y2={by + oy * 0.55}/>
            <line x1={ax - ox * 0.55} y1={ay - oy * 0.55} x2={bx - ox * 0.55} y2={by - oy * 0.55}/>
          </>
        ) : (
          <>
            <line x1={ax} y1={ay} x2={bx} y2={by}/>
            {bond.kind === 'double' && <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y}/>}
          </>
        )}
        {bond.kind === 'triple' && <><line x1={ax + ox} y1={ay + oy} x2={bx + ox} y2={by + oy}/><line x1={ax - ox} y1={ay - oy} x2={bx - ox} y2={by - oy}/></>}
        {bond.kind === 'aromatic' && <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} strokeDasharray="2 3"/>}
        {bond.kind === 'wavy' && <path d={`M${ax} ${ay} Q${ax + (bx - ax) * .25 + ox * 1.8} ${ay + (by - ay) * .25 + oy * 1.8} ${ax + (bx - ax) * .5} ${ay + (by - ay) * .5} T${bx} ${by}`} fill="none"/>}
      </g>
    );
  };
  const templates = ringTemplates;
  const ringPreviewGeometry = tool === 'ring' && ringCursor ? makeRingGeometry(ringTemplate, ringCursor, ringFreeDrag) : null;
  const renderTemplate = (item: typeof templates[number]) => <button className="template" key={item.name} title={item.name} onClick={() => {
    const pts = polygon(44, 32, item.n, item.n === 6 ? 20 : 17); const atoms = pts.map((p, i) => ({ id: `t${i}`, ...p, element: (item.el === 'N' || item.el === 'NH') && i === 0 || item.el === 'O' && i === 0 || item.el === 'S' && i === 0 ? item.el === 'NH' ? 'N' : item.el : 'C' }));
    if (item.el === 'imid') { atoms[0].element = 'N'; atoms[2].element = 'N'; }
    const bs = atoms.map((a, i) => ({ id: `tb${i}`, a: a.id, b: atoms[(i + 1) % atoms.length].id, kind: item.el === 'cyclo' ? 'single' : i % 2 ? 'single' : 'double' }));
    if (item.el === 'naph') {
      const ring = polygon(430, 260, 6, 42, -Math.PI / 6);
      const first = ring.map((p) => ({ id: id(), ...p, element: 'C' }));
      const secondPoints = polygon(430 + 42 * Math.sqrt(3), 260, 6, 42, -Math.PI / 6);
      const secondMap = new Map<number, string>([[3, first[1].id], [4, first[0].id]]);
      const second = secondPoints.map((p, i) => secondMap.has(i) ? first.find((a) => a.id === secondMap.get(i))! : { id: id(), ...p, element: 'C' });
      const all = [...first, ...second.filter((a) => !first.some((f) => f.id === a.id))];
      const bonds = [
        ...first.map((a, i) => ({ id: id(), a: a.id, b: first[(i + 1) % first.length].id, kind: i % 2 ? 'single' : 'double' })),
        ...second.map((a, i) => ({ id: id(), a: a.id, b: second[(i + 1) % second.length].id, kind: i % 2 ? 'single' : 'double' })).filter((b) => !(b.a === first[1].id && b.b === first[0].id) && !(b.a === first[0].id && b.b === first[1].id)),
      ];
      commit({ ...drawing, atoms: [...drawing.atoms, ...all], bonds: [...drawing.bonds, ...bonds] }); return;
    }
    const cx = 430, cy = 260; const newAtoms = atoms.map((a) => ({ ...a, id: id(), x: a.x + cx - 44, y: a.y + cy - 32 })); const map = new Map(atoms.map((a, i) => [a.id, newAtoms[i].id]));
    commit({ ...drawing, atoms: [...drawing.atoms, ...newAtoms], bonds: [...drawing.bonds, ...bs.map((b) => ({ ...b, id: id(), a: map.get(b.a)!, b: map.get(b.b)! }))] });
  }}>{item.name === 'naph' ? <svg viewBox="0 0 90 60"><path d="m8 30 12-20h22l12 20-12 20H20z m44 0 12-20h15l12 20-12 20H66z" fill="none" stroke="currentColor" strokeWidth="1.4"/><circle cx="31" cy="30" r="11" fill="none" stroke="currentColor" strokeDasharray="2 2"/><circle cx="76" cy="30" r="11" fill="none" stroke="currentColor" strokeDasharray="2 2"/></svg> : <svg viewBox="0 0 90 60">{polygon(45, 30, item.n, 23).map((p, i, ps) => <line key={i} x1={p.x} y1={p.y} x2={ps[(i + 1) % ps.length].x} y2={ps[(i + 1) % ps.length].y} stroke="currentColor" strokeWidth="1.5"/>)}{item.el && item.el !== 'cyclo' && <text x="45" y="10" textAnchor="middle" fontSize="10" fill="#5368d8">{item.el === 'imid' ? 'N  N' : item.el}</text>}</svg>}<span>{item.name}</span></button>;

  const activeThemePal = dark ? customThemes.dark : customThemes.light;
  const customThemeStyle: Record<string, string | number> = {
    '--ui-scale': (uiScale / 100) * 1.15,
    ...(activeThemePal.accent && /^#[0-9a-fA-F]{6}$/.test(activeThemePal.accent)
      ? { '--indigo': activeThemePal.accent, '--indigo-soft': `${activeThemePal.accent}24` }
      : {}),
    ...(activeThemePal.side && /^#[0-9a-fA-F]{6}$/.test(activeThemePal.side)
      ? { '--side': activeThemePal.side, '--paper': activeThemePal.side }
      : {}),
    ...(activeThemePal.soft && /^#[0-9a-fA-F]{6}$/.test(activeThemePal.soft)
      ? { '--soft': activeThemePal.soft }
      : {}),
    ...(activeThemePal.ink && /^#[0-9a-fA-F]{6}$/.test(activeThemePal.ink)
      ? { '--ink': activeThemePal.ink }
      : {}),
    ...(activeThemePal.line && /^#[0-9a-fA-F]{6}$/.test(activeThemePal.line)
      ? { '--line': activeThemePal.line }
      : {}),
  };

  return <main className={`${dark ? 'app dark' : 'app'} ${documentStyle.darkCanvas ? 'dark-document-style' : ''}`} style={customThemeStyle as React.CSSProperties}>
    <header className="topbar">
      <div className="brand"><div className="brand-mark"><svg viewBox="0 0 40 40" fill="none"><path d="M21.9 20.5 L23.5 20.7 M21.9 17.4 L24.5 17.8 M21.9 14.3 L25.5 14.9 M21.9 11.3 L26.5 12.1" stroke={dark ? '#94a3b8' : '#64748b'} strokeWidth="1.3" strokeLinecap="round" opacity=".5"/><path d="M22 25 L30.42 13.51 L34.05 17.4 Z" fill={dark ? '#818cf8' : '#4f46e5'}/><path d="M31.03 12.69 L32.05 11.29 L36.38 15.93 L34.91 16.85 Z" fill={dark ? '#cbd5e1' : '#94a3b8'} opacity=".92"/><path d="M32.59 10.55 L33.79 8.91 C36.04 8.24 39.7 12.16 38.87 14.36 L37.15 15.44 Z" fill={dark ? '#fb7185' : '#f43f5e'}/><path d="M4.5 33 L11 25 L22 25 L28.5 33" stroke={dark ? '#e2e8f0' : '#1e293b'} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"/><path d="M8 34.4 L13.1 28.1" stroke={dark ? '#e2e8f0' : '#1e293b'} strokeWidth="2" strokeLinecap="round"/><circle cx="9.6" cy="20.4" r="2.0" fill={dark ? '#fb7185' : '#f43f5e'}/></svg></div><div><strong>Radicraft</strong><small>{t('tagline')}</small></div></div>
      <div className="doc-title"><span className="live-dot"/> <span>{activeTab.name}</span><span className="saved">{t('savedLocally')}</span></div>
      <div className="top-actions"><button className="top-command" onClick={newProject}>{t('newDoc')}</button><label className="top-command file-command">{t('open')}<input type="file" accept=".json,.mol,.sdf,.cdxml,.xyz,.cif,.pdb,.log,.out,.com,.gjf,.inp" onChange={(e) => openMolFile(e.target.files?.[0], drawing.atoms.length ? 'append' : 'replace')}/></label><button className="top-command" onClick={() => setQuickImportOpen(true)} title={L('Buscar por nombre, CAS, SMILES, InChI o archivo (Ctrl+K)', 'Search by name, CAS, SMILES, InChI, or file (Ctrl+K)')}>{t('importBtn')}</button><button className="top-command" onClick={openCompChemBuilder} title={L('Generar input para Gaussian 16 u ORCA 5/6', 'Generate input for Gaussian 16 or ORCA 5/6')}>Gaussian / ORCA</button><div className="export-wrap"><button className="top-command export-trigger" onClick={() => setExportMenuOpen((open) => !open)}>{t('exportBtn')} <span>⌄</span></button>{exportMenuOpen && <div className="export-menu"><button onClick={() => { exportSvg(); setExportMenuOpen(false); }}>{L('SVG (vectorial)', 'SVG (vector)')}</button><button onClick={() => { exportPdf(); setExportMenuOpen(false); }}>{L('PDF (vectorial)', 'PDF (vector)')}</button><button onClick={() => { exportPng(); setExportMenuOpen(false); }}>PNG ({documentStyle.pngResolution} DPI)</button><button onClick={() => { exportCdxmlFile(); setExportMenuOpen(false); }}>CDXML (ChemDraw)</button><button onClick={() => { exportMol(); setExportMenuOpen(false); }}>MOL / SDF</button><button onClick={() => { exportXyz(); setExportMenuOpen(false); }}>{L('Vista 3D / XYZ / Z-Matrix', '3D View / XYZ / Z-Matrix')}</button><button onClick={() => { copyPngToClipboard(); setExportMenuOpen(false); }}>{L('Copiar PNG (Ctrl+⇧+C)', 'Copy PNG (Ctrl+⇧+C)')}</button><button onClick={() => { copySvgToClipboard(); setExportMenuOpen(false); }}>{L('Copiar SVG', 'Copy SVG')}</button></div>}</div><span className="separator"/><button className="icon-btn" title={`${L('Deshacer (Ctrl+Z)', 'Undo (Ctrl+Z)')}${history.length ? ` · ${history.length}` : ''}`} onClick={undo} disabled={!history.length}><Icon name="undo"/></button><button className="icon-btn" title={`${L('Rehacer (Ctrl+Y)', 'Redo (Ctrl+Y)')}${future.length ? ` · ${future.length}` : ''}`} onClick={redo} disabled={!future.length}><Icon name="redo"/></button><button className="outline-btn" onClick={saveProject}><Icon name="save"/> {t('saveJson')}</button><div className="export-wrap"><button className="icon-btn ui-scale-btn" title={L(`Tamaño de interfaz (${uiScale}%)`, `Interface scale (${uiScale}%)`)} onClick={() => setUiScaleOpen((o) => !o)}>Aa</button>{uiScaleOpen && <div className="export-menu ui-scale-menu">{[85, 100, 115, 130].map((pct) => <button key={pct} className={uiScale === pct ? 'active-scale' : ''} onClick={() => { setUiScale(pct); setUiScaleOpen(false); }}>{L(`Interfaz ${pct}%`, `UI Scale ${pct}%`)}</button>)}</div>}</div><button className="icon-btn" title={L('Tema claro / oscuro', 'Light / Dark theme')} onClick={() => setThemeMode(dark ? 'light' : 'dark')}><Icon name={dark ? 'sun' : 'moon'}/></button><button className="icon-btn" title={L('Opciones y preferencias de usuario (Ctrl+,)', 'User settings & preferences (Ctrl+,)')} onClick={() => setSettingsOpen(true)}><Icon name="settings"/></button></div>
    </header>
    <div className="workspace">
      <aside className="leftbar">
        <div className="tool-scroll">
          <div className="tool-group">
            <button className="group-toggle" onClick={() => toggleSection('select')}><span>{t('secSelect')}</span><span className="chev">{openSections.select ? '▾' : '▸'}</span></button>
            {openSections.select && <div className="tool-grid"><button className={`tool-button ${tool === 'select' ? 'active' : ''}`} title={L('Seleccionar rectangular (V)', 'Box select (V)')} onClick={() => setTool('select')}><Icon name="cursor"/></button><button className={`tool-button ${tool === 'lasso' ? 'active' : ''}`} title={L('Selector de lazo libre (Q)', 'Freehand lasso select (Q)')} onClick={() => setTool('lasso')}><Icon name="lasso"/></button><button className={`tool-button ${tool === 'pan' ? 'active' : ''}`} title={L('Mover lienzo / Mano (M o Space)', 'Pan canvas / Hand (M or Space)')} onClick={() => setTool('pan')}><Icon name="hand"/></button><button className={`tool-button ${tool === 'erase' ? 'active' : ''}`} title={L('Borrador continuo (E)', 'Continuous eraser (E)')} onClick={() => setTool('erase')}><Icon name="eraser"/></button></div>}
          </div>
          <div className="tool-group">
            <button className="group-toggle" onClick={() => toggleSection('bonds')}><span>{t('secBonds')}</span><span className="chev">{openSections.bonds ? '▾' : '▸'}</span></button>
            {openSections.bonds && <>
              <div className="tool-grid">{toolGroups[1].tools.slice(0, 4).map((bt) => <button key={bt.id} title={({ bond: L('Enlace sencillo', 'Single bond'), double: L('Enlace doble', 'Double bond'), triple: L('Enlace triple', 'Triple bond'), wedge: L('Cuña sólida', 'Solid wedge') } as Partial<Record<Tool, string>>)[bt.id] ?? bt.label} className={`tool-button ${tool === bt.id ? 'active' : ''}`} onClick={() => setTool(bt.id)}><Icon name={bt.icon}/></button>)}</div>
              {openSections.bondsMore && <div className="tool-grid" style={{ marginTop: 5 }}>{toolGroups[1].tools.slice(4).map((bt) => <button key={bt.id} title={({ hash: L('Cuña discontinua', 'Hashed wedge'), wavy: L('Enlace ondulado', 'Wavy bond'), aromatic: L('Aromático', 'Aromatic bond'), dative: L('Enlace coordinado / dativo (→)', 'Dative / coordination bond (→)'), hbond: L('Puente de H / interacción no covalente (⋯)', 'H-bond / non-covalent interaction (⋯)') } as Partial<Record<Tool, string>>)[bt.id] ?? bt.label} className={`tool-button ${tool === bt.id ? 'active' : ''}`} onClick={() => setTool(bt.id)}><Icon name={bt.icon}/></button>)}</div>}
              <button className="section-more-btn" onClick={() => toggleSection('bondsMore')}>{openSections.bondsMore ? t('lessBonds') : t('moreBonds')}</button>
            </>}
          </div>
          <div className="tool-group ring-group">
            <button className="group-toggle" onClick={() => toggleSection('rings')}><span>{t('secRings')}</span><span className="chev">{openSections.rings ? '▾' : '▸'}</span></button>
            {openSections.rings && <>
              <div className="ring-grid"><button className={`ring-tool ${tool === 'ring' && ringTemplate.name === 'Benceno' ? 'active' : ''}`} title={L('Benceno y plantillas (A)', 'Benzene & templates (A)')} onClick={() => { setRingTemplate(ringTemplates[0]); setTool('ring'); setRingMenuOpen((open) => !open); }}><Icon name="ring"/><span>⌄</span></button><button className={`ring-tool ${tool === 'ring' && ringTemplate.name === 'Ciclohexano' ? 'active' : ''}`} title={L('Ciclohexano (6)', 'Cyclohexane (6)')} onClick={() => { setRingTemplate(ringTemplates[1]); setTool('ring'); setRingMenuOpen(false); }}><svg viewBox="0 0 30 30">{polygon(15, 15, 6, 11).map((p, i, arr) => <line key={i} x1={p.x} y1={p.y} x2={arr[(i + 1) % arr.length].x} y2={arr[(i + 1) % arr.length].y} stroke="currentColor" strokeWidth="1.5"/>)}</svg><span>6</span></button>{[5, 4, 3].map((n) => <button className={`ring-tool ${tool === 'ring' && ringTemplate.n === n && !ringTemplate.aromatic && !ringTemplate.fused && !ringTemplate.smiles ? 'active' : ''}`} key={n} title={L(`Cicloalcano de ${n} miembros`, `${n}-membered cycloalkane`)} onClick={() => { setRingTemplate({ name: `Ciclo ${n}`, n, el: 'cyclo', aromatic: false }); setTool('ring'); setRingMenuOpen(false); }}><svg viewBox="0 0 30 30">{polygon(15, 15, n, 11).map((p, i, arr) => <line key={i} x1={p.x} y1={p.y} x2={arr[(i + 1) % arr.length].x} y2={arr[(i + 1) % arr.length].y} stroke="currentColor" strokeWidth="1.5"/>)}</svg><span>{n}</span></button>)}</div>
              {ringMenuOpen && <div className="ring-popover">{templates.map((item) => <button className={tool === 'ring' && ringTemplate.name === item.name ? 'active' : ''} key={item.name} onClick={() => { setRingTemplate(item); setTool('ring'); setRingMenuOpen(false); }}>{trRingName(lang, item.name)}</button>)}</div>}
              {openSections.ringsMore && <div className="ring-library-box">
                <div className="custom-tpl-bar">
                  <button type="button" className="save-tpl-btn" onClick={saveSelectionAsCustomTemplate} title={L('Guardar la molécula o selección actual en Mis plantillas', 'Save current molecule or selection to My Templates')}>{t('saveCustomTpl')}</button>
                  {customTemplates.length > 0 && (
                    <div className="custom-labels" style={{ marginTop: 4 }}>
                      {customTemplates.map((ct) => (
                        <span key={ct.id} className="custom-tpl-chip">
                          <button type="button" className={tool === 'ring' && ringTemplate.name === ct.name ? 'active-chip' : ''} onClick={() => { setRingTemplate({ name: ct.name, n: 6, el: '', custom: ct }); setTool('ring'); setRingMenuOpen(false); }}>{ct.name}</button>
                          <button type="button" className="tpl-del-x" title={L('Eliminar plantilla', 'Delete template')} onClick={() => setCustomTemplates((prev) => prev.filter((x) => x.id !== ct.id))}>×</button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <input className="ring-search-input" value={ringSearch} onChange={(e) => setRingSearch(e.target.value)} placeholder={L('Filtrar: DMSO, THF, hexano, oleico, PPh3…', 'Filter: DMSO, THF, hexane, oleic, PPh3…')}/>
                {(['Aromáticos / PAH', 'Heterociclos', 'Fusionados', 'Azúcares y Ciclos', 'Ácidos grasos', 'Inorgánicas', 'Organometálica', 'Disolventes · Polares próticos', 'Disolventes · Polares apróticos', 'Disolventes · Apolares'] as const).map((cat) => {
                  const q = ringSearch.trim().toLowerCase();
                  const items = [
                    ...(cat === 'Azúcares y Ciclos' ? [{ name: 'Ciclohexano (silla)', category: cat, smiles: '', meta: undefined }] : []),
                    ...RING_LIBRARY.filter((r) => r.category === cat),
                  ].filter((r) => !q || r.name.toLowerCase().includes(q) || trRingName(lang, r.name).toLowerCase().includes(q) || (r.meta?.toLowerCase().includes(q) ?? false));
                  if (!items.length) return null;
                  const isCatOpen = Boolean(q) || Boolean(openRingCats[cat]);
                  return (
                    <div key={cat} className="ring-cat">
                      <button type="button" className="ring-cat-toggle" onClick={() => toggleRingCat(cat)}>
                        <span>{trCategory(lang, cat)} <small>({items.length})</small></span>
                        <span>{isCatOpen ? '▾' : '▸'}</span>
                      </button>
                      {isCatOpen && (
                        <div className="custom-labels">
                          {items.map((item) => {
                            const dispName = trRingName(lang, item.name);
                            return (
                              <button key={item.name} title={item.meta ? `${dispName} — ${item.meta}` : dispName} className={tool === 'ring' && ringTemplate.name === item.name ? 'active-chip' : ''} onClick={() => {
                                if (item.name === 'Ciclohexano (silla)') setRingTemplate(ringTemplates[2]);
                                else setRingTemplate({ name: item.name, n: 6, el: '', smiles: item.smiles });
                                setTool('ring');
                                setRingMenuOpen(false);
                              }}>{dispName}</button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>}
              <button className="section-more-btn" onClick={() => toggleSection('ringsMore')}>{openSections.ringsMore ? t('lessTemplates') : `${t('fullLibrary')} (${RING_LIBRARY.length + 1})`}</button>
            </>}
          </div>
          <div className="tool-group">
            <button className="group-toggle" onClick={() => toggleSection('tools')}><span>{t('secTools')}</span><span className="chev">{openSections.tools ? '▾' : '▸'}</span></button>
            {openSections.tools && <div className="tool-grid"><button className={`tool-button ${tool === 'chain' ? 'active' : ''}`} title={L('Cadena acíclica (G)', 'Acyclic chain (G)')} onClick={() => setTool('chain')}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M3 17 8 7l5 10 8-10"/><circle cx="3" cy="17" r="1"/><circle cx="8" cy="7" r="1"/><circle cx="13" cy="17" r="1"/><circle cx="21" cy="7" r="1"/></svg></button><button className={`tool-button ${tool === 'text' ? 'active' : ''}`} title={L('Texto enriquecido (T)', 'Rich text (T)')} onClick={() => { setTool('text'); setTextModal({ x: 460, y: 330, text: '', fontFamily: documentStyle.font, fontSize: 16, bold: false, italic: false, underline: false, textAlign: 'start', color: '' }); }}>T₂</button><button className={`tool-button ${tool === 'latex' ? 'active' : ''}`} title={L('Ecuación LaTeX vectorial (soporta \\ce{})', 'Vector LaTeX equation (supports \\ce{})')} onClick={() => { setTool('latex'); setLatexModal({ x: 460, y: 330, tex: '', fontSize: 18, color: '' }); }} style={{ fontWeight: 700, fontSize: 15 }}>Σ</button><button className={`tool-button ${tool === 'polymer' ? 'active' : ''}`} title={L('Corchete de polímero', 'Polymer bracket')} onClick={() => setTool('polymer')}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M8 4H5v16h3m8-16h3v16h-3"/><text x="12" y="15" textAnchor="middle" fontSize="9" fill="currentColor" stroke="none">n</text></svg></button></div>}
          </div>
          <div className="tool-group">
            <button className="group-toggle" onClick={() => toggleSection('atoms')}><span>{t('secAtoms')}</span><span className="chev">{openSections.atoms ? '▾' : '▸'}</span></button>
            {openSections.atoms && <>
              <div className="element-grid">{elements.map((e) => <button key={e} className={`element-button ${element === e ? 'chosen' : ''}`} onClick={() => { setElement(e); setTool('atom'); }} title={L(`Átomo ${e}`, `Atom ${e}`)}>{e}</button>)}</div>
              <div className="custom-labels">
                {['OH', 'NH₂', 'OMe', 'COOH', 'NO₂'].map((s) => <button key={s} onClick={() => { setElement(s); setTool('atom'); }}>{s}</button>)}
                {openSections.groupsMore && customLabels.filter((s) => !['OH', 'NH₂', 'OMe', 'COOH', 'NO₂'].includes(s)).map((s) => <button key={s} onClick={() => { setElement(s); setTool('atom'); }}>{s}</button>)}
              </div>
              <button className="section-more-btn" onClick={() => toggleSection('groupsMore')}>{openSections.groupsMore ? t('lessGroups') : t('moreGroups')}</button>
            </>}
          </div>
          <div className="tool-group">
            <button className="group-toggle" onClick={() => toggleSection('reaction')}><span>{t('secReaction')}</span><span className="chev">{openSections.reaction ? '▾' : '▸'}</span></button>
            {openSections.reaction && <>
              <div className="tool-grid">{(['arrow', 'arc_arrow', 'arc_converge', 'arc_inout', 'curved', 'fishhook', 'equilibrium', 'retro', 'plus', 'bracket'] as Tool[]).map((rt) => <button key={rt} title={({ arrow: L('Flecha (doble clic para condiciones)', 'Reaction arrow (double-click for conditions)'), arc_arrow: L('Flecha en arco circular / divergente (al acercarla a un ciclo sale hacia fuera tangencialmente · F invertir)', 'Circular / divergent arc arrow (snaps tangentially outward from catalytic cycles · F flip)'), arc_converge: L('Flecha convergente de ciclo (se imanta al ciclo en el mismo sentido · F invertir)', 'Convergent cycle arrow (snaps tangentially in cycle direction · F flip)'), arc_inout: L('Flecha de entrada/salida de ciclo (se une tangencialmente por el medio para reactivo → producto · F invertir)', 'Cycle entry/exit arrow (snaps tangentially at midpoint for reagent → product · F flip)'), equilibrium: L('Equilibrio', 'Equilibrium'), retro: L('Retrosíntesis', 'Retrosynthesis'), curved: L('Flecha curva (2 e⁻)', 'Curved arrow (2 e⁻)'), fishhook: L('Flecha radical (1 e⁻)', 'Fishhook radical arrow (1 e⁻)'), plus: L('Signo más', 'Plus sign'), bracket: L('Corchetes', 'Brackets') } as Partial<Record<Tool, string>>)[rt] ?? rt} className={`tool-button ${tool === rt ? 'active' : ''}`} onClick={() => setTool(rt)}><Icon name={rt}/></button>)}</div>
              <div className="subtool-config">
                <div className="sp-label-row">
                  <span>{L('Largo flecha', 'Arrow length')}</span>
                  <EditableNumber lang={lang} value={arrowLength} min={30} max={360} suffix=" px" onChange={setArrowLength} />
                </div>
                <input type="range" min={36} max={260} step={4} value={Math.min(260, Math.max(36, arrowLength))} onChange={(e) => setArrowLength(Number(e.target.value))} />
                <div className="sp-label-row">
                  <span>{L('Grosor (ancho)', 'Thickness (width)')}</span>
                  <EditableNumber lang={lang} value={arrowWidth} min={0.8} max={6} step={0.2} decimals={1} suffix=" px" onChange={setArrowWidth} />
                </div>
                <input type="range" min={1} max={5} step={0.2} value={Math.min(5, Math.max(1, arrowWidth))} onChange={(e) => setArrowWidth(Number(e.target.value))} />
                <div className="sp-label-row">
                  <span>{L('Ángulo', 'Angle')}</span>
                  <EditableNumber lang={lang} value={arrowAngle} min={-180} max={360} suffix="°" onChange={(v) => setArrowAngle(((v % 360) + 360) % 360)} />
                </div>
                <div className="gp-chips">
                  {[0, 45, 90, 180, 270].map((deg) => (
                    <button key={deg} type="button" className={arrowAngle === deg ? 'active' : ''} onClick={() => setArrowAngle(deg)}>{deg === 270 ? '−90°' : `${deg}°`}</button>
                  ))}
                </div>
              </div>
              <div className="orbital-subhead" style={{ marginTop: 8 }}>{L('Ciclos catalíticos circulares (1 clic)', 'Circular catalytic cycles (1 click)')}</div>
              <div className="gp-chips">
                <button type="button" className={tool === 'catalytic_cycle' && !cycleConfig.preset && cycleConfig.steps === 3 ? 'active' : ''} onClick={() => activateCatalyticCycle(3)} title={L('Colocar ciclo circular de 3 arcos donde hagas clic', 'Place 3-arc circular cycle where you click')}>{L('↻ 3 arcos', '↻ 3 arcs')}</button>
                <button type="button" className={tool === 'catalytic_cycle' && !cycleConfig.preset && cycleConfig.steps === 4 ? 'active' : ''} onClick={() => activateCatalyticCycle(4)} title={L('Colocar ciclo circular de 4 arcos donde hagas clic', 'Place 4-arc circular cycle where you click')}>{L('↻ 4 arcos', '↻ 4 arcs')}</button>
                <button type="button" className={tool === 'catalytic_cycle' && !cycleConfig.preset && cycleConfig.steps === 5 ? 'active' : ''} onClick={() => activateCatalyticCycle(5)} title={L('Colocar ciclo circular de 5 arcos donde hagas clic', 'Place 5-arc circular cycle where you click')}>{L('↻ 5 arcos', '↻ 5 arcs')}</button>
                <button type="button" className={tool === 'catalytic_cycle' && !cycleConfig.preset && cycleConfig.steps === 6 ? 'active' : ''} onClick={() => activateCatalyticCycle(6)} title={L('Colocar ciclo circular de 6 arcos donde hagas clic', 'Place 6-arc circular cycle where you click')}>{L('↻ 6 arcos', '↻ 6 arcs')}</button>
                <button type="button" className={tool === 'catalytic_cycle' && cycleConfig.preset === 'suzuki' ? 'active' : ''} onClick={() => activateCatalyticCycle(3, 'suzuki')} title={L('Colocar ciclo circular Suzuki–Miyaura (Pd(0)/Pd(II)) con flechas de entrada, entrada/salida y salida', 'Place Suzuki–Miyaura circular cycle (Pd(0)/Pd(II)) with convergent, entry/exit & divergent arrows')}>↻ Suzuki</button>
                <button type="button" className={tool === 'catalytic_cycle' && cycleConfig.preset === 'heck' ? 'active' : ''} onClick={() => activateCatalyticCycle(4, 'heck')} title={L('Colocar ciclo circular Mizoroki–Heck (4 etapas, Pd(0)/Pd(II)) con flechas catalíticas completas', 'Place Mizoroki–Heck circular cycle (4-step, Pd(0)/Pd(II)) with full catalytic side arrows')}>↻ Heck</button>
              </div>
              {tool === 'catalytic_cycle' && (
                <div className="subtool-config" style={{ marginTop: 6 }}>
                  <div className="sp-label-row">
                    <span>{L('Radio del ciclo', 'Cycle radius')}</span>
                    <EditableNumber lang={lang} value={cycleConfig.radius} min={60} max={260} suffix=" px" onChange={(v) => setCycleConfig((c) => ({ ...c, radius: v }))} />
                  </div>
                  <input type="range" min={70} max={220} step={5} value={Math.min(220, Math.max(70, cycleConfig.radius))} onChange={(e) => setCycleConfig((c) => ({ ...c, radius: Number(e.target.value) }))} />
                </div>
              )}
            </>}
          </div>
          <div className="tool-group">
            <button className="group-toggle" onClick={() => toggleSection('excited')}><span>{t('secExcited')}</span><span className="chev">{openSections.excited ? '▾' : '▸'}</span></button>
            {openSections.excited && <><div className="tool-grid">{(['hv_arrow', 'nonrad_arrow', 'dashed_arrow', 'energy_level', 'highlight_box'] as Tool[]).map((et) => <button key={et} title={({ hv_arrow: L('Fotoexcitación (hν)', 'Photoexcitation (hν)'), nonrad_arrow: L('Decaimiento no radiativo (IC / ISC)', 'Non-radiative decay (IC / ISC)'), dashed_arrow: L('Transferencia de carga (CT / FRET)', 'Charge transfer (CT / FRET)'), energy_level: L('Nivel de energía (S₀ / S₁ / T₁)', 'Energy level (S₀ / S₁ / T₁)'), highlight_box: L('Recuadro de resaltado (Donador/Aceptor)', 'Highlight box (Donor/Acceptor)') } as Partial<Record<Tool, string>>)[et] ?? et} className={`tool-button ${tool === et ? 'active' : ''}`} onClick={() => setTool(et)}><Icon name={et}/></button>)}</div><button className="jablonski-btn" onClick={insertJablonskiDiagram} title={L('Insertar diagrama de Jablonski editable (S₀, S₁, T₁)', 'Insert editable Jablonski diagram (S₀, S₁, T₁)')}>{t('jablonskiBtn')}</button><button className="jablonski-btn" style={{ marginTop: 4 }} onClick={() => setEnergyProfileOpen(true)} title={L('Generar diagrama de coordenada de reacción (ΔG / TS‡)', 'Generate reaction coordinate diagram (ΔG / TS‡)')}>{t('energyProfileBtn')}</button><div className="custom-labels">{photochemChips.map((chip) => <button key={chip} title={L(`Insertar etiqueta ${chip}`, `Insert label ${chip}`)} onClick={() => { const baseX = drawing.atoms.length ? Math.max(...drawing.atoms.map((a) => a.x)) + 28 : 440; const baseY = drawing.atoms.length ? Math.min(...drawing.atoms.map((a) => a.y)) - 10 : 240; const note: Note = { id: id(), x: baseX, y: baseY, kind: 'text', text: chip }; commit({ ...drawing, notes: [...drawing.notes, note] }); setSelected([note.id]); setTool('select'); }}>{chip}</button>)}</div></>}
          </div>
          <div className="tool-group">
            <button className="group-toggle" onClick={() => toggleSection('stereo')}><span>{t('secStereo')}</span><span className="chev">{openSections.stereo ? '▾' : '▸'}</span></button>
            {openSections.stereo && (
              <>
                <div className="tool-grid">
                  <button className={`tool-button ${tool === 'mirror' ? 'active' : ''}`} title={L('Espejo en 1 clic (vertical por defecto, ángulo personalizable)', '1-click mirror plane (vertical by default, custom angle)')} onClick={() => setTool('mirror')}><Icon name="mirror"/></button>
                  <button className={`tool-button ${cipEnabled ? 'active' : ''}`} title={L('Mostrar/ocultar descriptores CIP (R/S, E/Z)', 'Show/hide CIP descriptors (R/S, E/Z)')} onClick={() => setCipEnabled((v) => !v)} style={{ fontSize: 11, fontWeight: 700 }}>R/S</button>
                </div>
                <div className="subtool-config">
                  <div className="sp-label-row">
                    <span>{L('Plano espejo', 'Mirror plane')}</span>
                    <EditableNumber lang={lang} value={mirrorAngle} min={-180} max={180} suffix="°" onChange={(v) => setMirrorAngle(((v % 180) + 180) % 180)} />
                  </div>
                  <input type="range" min={0} max={180} step={5} value={((mirrorAngle % 180) + 180) % 180} onChange={(e) => { setMirrorAngle(Number(e.target.value)); setTool('mirror'); }} />
                  <div className="gp-chips">
                    {[
                      { l: '| Vertical', v: 90 },
                      { l: '— Horiz.', v: 0 },
                      { l: '╲ 45°', v: 45 },
                      { l: '╱ 135°', v: 135 },
                      { l: '30°', v: 30 },
                      { l: '60°', v: 60 },
                    ].map((pr) => (
                      <button key={pr.l} type="button" className={mirrorAngle === pr.v ? 'active' : ''} onClick={() => { setMirrorAngle(pr.v); setTool('mirror'); }}>{pr.l}</button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
          <div className="tool-group">
            <button className="group-toggle" onClick={() => toggleSection('orbitals')}><span>{t('secOrbitals')}</span><span className="chev">{openSections.orbitals ? '▾' : '▸'}</span></button>
            {openSections.orbitals && (
              <>
                <div className="orbital-subhead">{L('s · p · Híbridos · Pares', 's · p · Hybrids · Lone Pairs')}</div>
                <div className="orbital-grid">
                  {ORBITAL_TOOLS.filter((o) => o.group !== 'df').map((o) => (
                    <button key={o.id} type="button" className={`orbital-btn ${tool === o.id ? 'active' : ''}`} title={trOrbitalTitle(lang, o.id, o.title)} onClick={() => setTool(o.id as Tool)}>
                      {renderOrbitalToolIcon(o.id)}
                      <span>{trOrbitalShort(lang, o.short)}</span>
                    </button>
                  ))}
                </div>
                <div className="orbital-subhead" style={{ marginTop: 8 }}>{L('Orbitales d y f', 'd & f Orbitals')}</div>
                <div className="orbital-grid">
                  {ORBITAL_TOOLS.filter((o) => o.group === 'df').map((o) => (
                    <button key={o.id} type="button" className={`orbital-btn ${tool === o.id ? 'active' : ''}`} title={trOrbitalTitle(lang, o.id, o.title)} onClick={() => setTool(o.id as Tool)}>
                      {renderOrbitalToolIcon(o.id)}
                      <span>{trOrbitalShort(lang, o.short)}</span>
                    </button>
                  ))}
                </div>
                <div className="subtool-config">
                  <div className="sp-label-row">
                    <span>{L('Ángulo orbital', 'Orbital angle')}</span>
                    <EditableNumber lang={lang} value={orbitalAngle} min={-180} max={360} suffix="°" onChange={(v) => setOrbitalAngle(((v % 360) + 360) % 360)} />
                  </div>
                  <div className="gp-chips">
                    {[0, 30, 45, 60, 90, 180].map((deg) => (
                      <button key={deg} type="button" className={orbitalAngle === deg ? 'active' : ''} onClick={() => setOrbitalAngle(deg)}>{deg}°</button>
                    ))}
                  </div>
                  <div className="sp-label-row" style={{ marginTop: 4 }}>
                    <span>{L('Tamaño', 'Size')}</span>
                    <EditableNumber lang={lang} value={orbitalSize} min={10} max={80} suffix=" px" onChange={setOrbitalSize} />
                  </div>
                  <label className="check-row" style={{ fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input type="checkbox" checked={orbitalShowSigns} onChange={(e) => setOrbitalShowSigns(e.target.checked)} />
                    {L('Mostrar signos de fase (+ / −)', 'Show phase signs (+ / −)')}
                  </label>
                </div>
              </>
            )}
          </div>
        </div><div className="toolbar-foot"><span className="kbd-tip"><kbd>Ctrl</kbd><kbd>K</kbd> {L('Importar', 'Import')} · <kbd>?</kbd> {L('Atajos', 'Shortcuts')}</span><div className="online"><span/> {t('openSourceFoot')}</div></div>
      </aside>
      <section className="center-column">
        <div className="canvas-toolbar"><div className="doc-tabs">{tabs.map((tab) => <button key={tab.id} className={`doc-tab ${tab.id === activeTab.id ? 'active' : ''}`} onClick={() => { setActiveTabId(tab.id); setSelected([]); }} onDoubleClick={() => setRenamingTab({ id: tab.id, value: tab.name })}>{renamingTab?.id === tab.id ? <input className="tab-rename-input" value={renamingTab.value} autoFocus onClick={(e) => e.stopPropagation()} onChange={(e) => setRenamingTab({ id: tab.id, value: e.target.value })} onBlur={() => { const v = renamingTab.value.trim(); if (v) setTabs((prev) => prev.map((t) => t.id === tab.id ? { ...t, name: v } : t)); setRenamingTab(null); }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur(); }}/> : <span>{tab.name}</span>}{tabs.length > 1 && <span className="tab-x" onClick={(e) => { e.stopPropagation(); closeTab(tab.id); }}>×</span>}</button>)}<button className="doc-tab-add" title={L('Nueva pestaña de molécula', 'New molecule tab')} onClick={addTab}>+</button></div><div className="canvas-actions"><button className="subtle-btn cpk-toggle" onClick={() => setCpkMode((mode) => !mode)} title={L('Alternar color CPK / blanco y negro', 'Toggle CPK color / black & white')}><span>{cpkMode ? t('colorCpk') : t('bwAcs')}</span></button><button className="subtle-btn" onClick={clean} title={L('Optimizar estructura 2D (Ctrl+Shift+K)', 'Clean 2D structure (Ctrl+Shift+K)')}><Icon name="clean"/> {t('optimize2d')}</button><span className="vsep"/><button className="subtle-btn" onClick={rotate} title={L('Girar 90° (Tab para ángulo exacto)', 'Rotate 90° (Tab for exact angle)')}><Icon name="rotate"/></button><button className="subtle-btn" title={L('Escalar selección (porcentaje personalizado)', 'Scale selection (custom percentage)')} disabled={!selected.length} onClick={() => { setScaleInput('125'); setScaleDialogOpen(true); }}>⤢</button><button className="subtle-btn" title={L('Voltear horizontalmente', 'Flip horizontally')} onClick={() => rotateSelection(true, false)}><Icon name="flip"/></button><button className="subtle-btn" title={L('Alinear horizontalmente', 'Align horizontally')} onClick={() => alignSelection('h')}>⬌</button><button className="subtle-btn" title={L('Alinear verticalmente', 'Align vertically')} onClick={() => alignSelection('v')}>⬍</button><button className="subtle-btn" title={L('Duplicar selección (Ctrl+D)', 'Duplicate selection (Ctrl+D)')} onClick={duplicateSelection}><span className="duplicate-icon">▢</span></button><button className="subtle-btn" title={L('Numerar automáticamente todos los compuestos del lienzo (1, 2, 3…)', 'Auto-number all compounds on canvas (1, 2, 3…)')} onClick={autoNumberCompounds} disabled={!drawing.atoms.length}>#1</button><label className="subtle-btn file-command" title={L('Cargar imagen de fondo para calcar (oculta al exportar)', 'Load background tracing image (hidden on export)')}>{t('trace')}<input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setTracingImage({ url: URL.createObjectURL(f), opacity: 0.35 }); setNotice(L('Imagen de calco cargada', 'Tracing image loaded')); } }}/></label>{tracingImage && <span className="tracing-controls"><EditableNumber lang={lang} value={Math.round(tracingImage.opacity * 100)} min={5} max={100} suffix="%" onChange={(pct) => setTracingImage({ ...tracingImage, opacity: pct / 100 })} /><input type="range" min="0.1" max="0.85" step="0.05" value={tracingImage.opacity} onChange={(e) => setTracingImage({ ...tracingImage, opacity: Number(e.target.value) })} title={L('Opacidad del calco', 'Tracing opacity')}/><button className="subtle-btn" onClick={() => setTracingImage(null)} title={L('Quitar imagen de calco', 'Remove tracing image')}>×</button></span>}</div></div>
        <div className="canvas-stage" style={documentStyle.canvasBg ? ({ background: documentStyle.canvasBg, '--canvas': documentStyle.canvasBg } as React.CSSProperties) : undefined} onDragOver={(e) => { e.preventDefault(); setDraggingFile(true); }} onDragLeave={() => setDraggingFile(false)} onDrop={handleDropFile}>{draggingFile && <div className="drop-overlay">{L('Suelta aquí un archivo químico (.mol, .sdf, .cdxml, .xyz, .cif, .pdb, .log/.out) o una imagen para calcar', 'Drop a chemistry file (.mol, .sdf, .cdxml, .xyz, .cif, .pdb, .log/.out) or tracing image here')}</div>}<div className={`paper-label ${canvasHeaderOpen ? '' : 'collapsed'}`}>{!canvasHeaderOpen ? <button type="button" className="paper-expand-btn" title={L('Mostrar opciones del lienzo', 'Show canvas options')} onClick={() => setCanvasHeaderOpen(true)}><span className="paper-icon">◈</span><span>{t('styleBtnShort')}</span><span className="paper-chev">▸</span></button> : <><span className="paper-icon">◈</span> {t('canvasTitle')} <span className="paper-dot"/><div className="style-selector" ref={styleSelectorRef}><button onClick={() => setStyleMenuOpen((open) => !open)}>{trPresetName(lang, documentStyle.name)} <span>⌄</span></button>{styleMenuOpen && <div className="style-menu">{documentPresets.map((preset) => <button key={preset.id} className={documentStyle.id === preset.id ? 'active' : ''} onClick={() => { setDocumentStyle(preset); setCpkMode(preset.cpk); setStyleMenuOpen(false); styleSnapshotRef.current = { ...preset }; setStylePanelOpen(true); }}><strong>{trPresetName(lang, preset.name)}</strong><small>{preset.bondWidth.toFixed(1)} px · {L('doble', 'double')} {preset.doubleGap}%</small></button>)}</div>}<button className="style-customize" onClick={() => (stylePanelOpen ? applyStylePanel() : openStylePanel())}>{t('customizeStyle')}</button>{stylePanelOpen && <div className="style-panel"><div className="sp-head"><span>{L('ESTILO DEL LIENZO', 'CANVAS STYLE')}</span><button type="button" title={L('Cancelar (Esc)', 'Cancel (Esc)')} onClick={cancelStylePanel}>×</button></div><label><span className="sp-label-row">{L('Grosor de enlace', 'Bond width')} <EditableNumber lang={lang} value={documentStyle.bondWidth} min={0.5} max={5} step={0.1} decimals={1} suffix=" px" onChange={(v) => setDocumentStyle({ ...documentStyle, bondWidth: v })} /></span><input type="range" min="0.7" max="3.2" step="0.1" value={Math.min(3.2, Math.max(0.7, documentStyle.bondWidth))} onChange={(e) => setDocumentStyle({ ...documentStyle, bondWidth: Number(e.target.value) })}/></label><label><span className="sp-label-row">{L('Separación doble/triple', 'Double/triple gap')} <EditableNumber lang={lang} value={documentStyle.doubleGap} min={8} max={36} suffix="%" onChange={(v) => setDocumentStyle({ ...documentStyle, doubleGap: v })} /></span><input type="range" min="10" max="24" step="1" value={Math.min(24, Math.max(10, documentStyle.doubleGap))} onChange={(e) => setDocumentStyle({ ...documentStyle, doubleGap: Number(e.target.value) })}/></label><label>{L('Tipografía', 'Font')} <select value={documentStyle.font} onChange={(e) => setDocumentStyle({ ...documentStyle, font: e.target.value })}><option value="Arial, Helvetica, sans-serif">Arial / Helvetica</option><option value="Inter, Arial, sans-serif">Inter</option><option value="Times New Roman, Georgia, serif">Times / Serif</option></select></label><label><span className="sp-label-row">{L('Tamaño de etiqueta', 'Label size')} <EditableNumber lang={lang} value={documentStyle.labelSize} min={8} max={40} suffix=" px" onChange={(v) => setDocumentStyle({ ...documentStyle, labelSize: v })} /></span><input type="range" min="12" max="24" step="1" value={Math.min(24, Math.max(12, documentStyle.labelSize))} onChange={(e) => setDocumentStyle({ ...documentStyle, labelSize: Number(e.target.value) })}/></label><label><span>{L('Heteroátomos', 'Heteroatoms')}</span><select value={documentStyle.cpk ? 'cpk' : 'bw'} onChange={(e) => { const cpk = e.target.value === 'cpk'; setDocumentStyle({ ...documentStyle, cpk }); setCpkMode(cpk); }}><option value="bw">{L('Blanco y negro', 'Black & white')}</option><option value="cpk">{L('Colores CPK', 'CPK colors')}</option></select></label><div className="sp-section"><ColorPickerRow lang={lang} label={L('Fondo del lienzo', 'Canvas background')} swatches={locCanvasBgSwatches} value={documentStyle.canvasBg || (documentStyle.darkCanvas ? '#20222c' : '#fafbfc')} onChange={(hex) => setDocumentStyle({ ...documentStyle, canvasBg: hex, darkCanvas: isHexDark(hex) })} /></div><label className="check-row"><input type="checkbox" checked={documentStyle.showMethyl} onChange={(e) => setDocumentStyle({ ...documentStyle, showMethyl: e.target.checked })}/> {L('Mostrar CH₃ explícitos', 'Show explicit CH₃')}</label><label className="check-row"><input type="checkbox" checked={documentStyle.transparent} onChange={(e) => setDocumentStyle({ ...documentStyle, transparent: e.target.checked })}/> {L('Fondo transparente al exportar', 'Transparent background on export')}</label><label>{L('Resolución PNG', 'PNG Resolution')} <select value={documentStyle.pngResolution} onChange={(e) => setDocumentStyle({ ...documentStyle, pngResolution: Number(e.target.value) as 1 | 300 | 600 })}><option value="1">{L('1× / pantalla', '1× / screen')}</option><option value="300">300 DPI</option><option value="600">600 DPI</option></select></label><label>{L('Escala de publicación', 'Publication scale')} <select value={documentStyle.exportScale ?? 1} onChange={(e) => setDocumentStyle({ ...documentStyle, exportScale: Number(e.target.value) })}><option value="1">100% (ACS 1996)</option><option value="1.5">{L('150% (Diapositiva)', '150% (Slide)')}</option><option value="2">{L('200% (Póster)', '200% (Poster)')}</option></select></label><div className="sp-actions"><button type="button" className="outline-btn" onClick={cancelStylePanel}>{L('Cancelar (Esc)', 'Cancel (Esc)')}</button><button type="button" className="primary-btn" onClick={applyStylePanel}>{L('Aplicar (Enter)', 'Apply (Enter)')}</button></div></div>}</div><button type="button" className="paper-collapse-btn" title={L('Minimizar opciones del lienzo', 'Collapse canvas options')} onClick={() => { setStyleMenuOpen(false); applyStylePanel(); setCanvasHeaderOpen(false); }}>◂</button></>}</div><svg ref={svgRef} className={`canvas ${tool !== 'select' && tool !== 'pan' ? 'drawing' : ''} ${spacePanning || tool === 'pan' ? 'panning' : ''}`} onClick={onCanvasClick} onPointerDown={(e) => { if (e.target === e.currentTarget || tool === 'erase' || tool === 'lasso' || tool === 'ring' || tool === 'pan' || tool === 'chain') handlePointerDown(e); }} onPointerMove={handlePointerMove} onPointerUp={handlePointerUp} onPointerLeave={() => { setRingCursor(null); setEraseCursor(null); setMirrorCursor(null); setOrbitalCursor(null); setArrowCursor(null); setCycleCursor(null); }} onWheel={(e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); setZoom((z) => Math.max(40, Math.min(200, z + (e.deltaY < 0 ? 10 : -10)))); } else setPan((p) => ({ x: p.x - e.deltaX, y: p.y - e.deltaY })); }} onTouchStart={(e) => { if (e.touches.length === 2) { const [t1, t2] = [e.touches[0], e.touches[1]]; pinchRef.current = { dist: Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY) || 1, cx: (t1.clientX + t2.clientX) / 2, cy: (t1.clientY + t2.clientY) / 2, startZoom: zoom, startPan: { ...pan } }; } }} onTouchMove={(e) => { if (e.touches.length === 2 && pinchRef.current) { e.preventDefault(); const [t1, t2] = [e.touches[0], e.touches[1]]; const d = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY) || 1; const cx = (t1.clientX + t2.clientX) / 2, cy = (t1.clientY + t2.clientY) / 2; const nextZoom = Math.round(Math.max(30, Math.min(250, pinchRef.current.startZoom * (d / pinchRef.current.dist)))); setZoom(nextZoom); setPan({ x: pinchRef.current.startPan.x + (cx - pinchRef.current.cx), y: pinchRef.current.startPan.y + (cy - pinchRef.current.cy) }); } }} onTouchEnd={(e) => { if (e.touches.length < 2) pinchRef.current = null; }} onContextMenu={(e) => e.preventDefault()}>
          {gridMode === 'dots' && <><defs><pattern id="dots" width={28 * (gridScale / 100)} height={28 * (gridScale / 100)} patternUnits="userSpaceOnUse"><circle cx="1.2" cy="1.2" r=".8" fill={documentStyle.darkCanvas ? '#3b4254' : '#dfe3e8'}/></pattern></defs><rect width="100%" height="100%" fill="url(#dots)" pointerEvents="none"/></>}
          {gridMode === 'hex' && <><defs><pattern id="hexgrid" width={HEX_W.toFixed(3)} height={HEX_H} patternUnits="userSpaceOnUse" patternTransform={`translate(${pan.x} ${pan.y}) scale(${(zoom / 100) * (gridScale / 100)}) rotate(${gridAngle})`}><path d={`M${(HEX_W / 2).toFixed(3)} 0 V${BOND_LENGTH * 0.5} L${HEX_W.toFixed(3)} ${BOND_LENGTH} V${BOND_LENGTH * 2} L${(HEX_W / 2).toFixed(3)} ${BOND_LENGTH * 2.5} V${HEX_H} M${(HEX_W / 2).toFixed(3)} ${BOND_LENGTH * 0.5} L0 ${BOND_LENGTH} V${BOND_LENGTH * 2} L${(HEX_W / 2).toFixed(3)} ${BOND_LENGTH * 2.5}`} fill="none" stroke={documentStyle.darkCanvas ? '#363d52' : '#e4e8f0'} strokeWidth="1"/></pattern></defs><rect width="100%" height="100%" fill="url(#hexgrid)" pointerEvents="none"/></>}
          <g transform={`translate(${pan.x} ${pan.y}) scale(${zoom / 100})`}>
            {tracingImage && <image className="tracing-underlay" href={tracingImage.url} x="160" y="90" width="580" height="380" opacity={tracingImage.opacity} preserveAspectRatio="xMidYMid meet" pointerEvents="none"/>}
            {drawing.notes.filter((n) => n.kind === 'highlight_box').map((note) => {
              const w = note.width ?? 110, h = note.height ?? 76;
              const col = note.color ?? '#3b82f6';
              const sel = selected.includes(note.id);
              return (
                <g key={note.id} transform={`translate(${note.x} ${note.y})`} className={`note-mark ${sel ? 'selected-note' : ''}`} onPointerDown={(e) => handlePointerDown(e, undefined, note)} onDoubleClick={(e) => { e.stopPropagation(); setEditingNote(note); }} onClick={(e) => { e.stopPropagation(); if (tool === 'erase') commit({ ...drawing, notes: drawing.notes.filter((n) => n.id !== note.id) }); else setSelected([note.id]); }}>
                  <rect x={-w / 2} y={-h / 2} width={w} height={h} rx="10" fill={col} fillOpacity="0.14" stroke={sel ? '#5d6ee5' : col} strokeWidth={sel ? 2 : 1.3} strokeDasharray="5 3"/>
                  {note.text && <text x="0" y={-h / 2 - 6} textAnchor="middle" style={{ fill: col, fontSize: 11, fontWeight: 700, stroke: 'none' }}>{withChemicalSubscripts(note.text)}</text>}
                </g>
              );
            })}
            {drawing.bonds.map(renderBond)}
            {drawing.notes.filter((n) => n.kind !== 'highlight_box').map((note) => {
              const len = note.length ?? 92;
              const half = len / 2;
              const sw = note.strokeWidth ?? 1.8;
              const ang = note.angle ?? 0;
              const sel = selected.includes(note.id);
              const strokeCol = sel ? '#5d6ee5' : (note.color ?? (documentStyle.darkCanvas ? '#e8edf5' : '#252d3b'));
              const wavyPath = () => {
                const segs = 8;
                let d = `M${-half} 0`;
                for (let i = 1; i <= segs; i += 1) {
                  const x1 = -half + (len * (i - 0.5)) / segs;
                  const x2 = -half + (len * i) / segs;
                  const y1 = i % 2 === 0 ? -5 : 5;
                  d += ` Q${x1.toFixed(1)} ${y1} ${x2.toFixed(1)} 0`;
                }
                return d;
              };
              return (
                <g key={note.id} transform={`translate(${note.x} ${note.y})`} className={`note-mark ${sel ? 'selected-note' : ''}`} style={{ stroke: strokeCol, color: strokeCol, cursor: tool === 'select' ? 'grab' : undefined }} onPointerDown={(e) => handlePointerDown(e, undefined, note)} onDoubleClick={(e) => { e.stopPropagation(); if (note.kind === 'latex') setLatexModal({ noteId: note.id, x: note.x, y: note.y, tex: note.text ?? '', fontSize: note.fontSize ?? 18, color: note.color ?? '' }); else if (note.kind === 'text') setTextModal({ noteId: note.id, x: note.x, y: note.y, text: note.text ?? '', fontFamily: note.fontFamily ?? documentStyle.font, fontSize: note.fontSize ?? 16, bold: Boolean(note.bold), italic: Boolean(note.italic), underline: Boolean(note.underline), textAlign: note.textAlign ?? 'start', color: note.color ?? '' }); else setEditingNote(note); }} onClick={(e) => { e.stopPropagation(); if (tool === 'erase') commit({ ...drawing, notes: drawing.notes.filter((n) => n.id !== note.id) }); else setSelected([note.id]); }}>
                  <g transform={ang ? `rotate(${ang})` : undefined} strokeWidth={ARROW_TOOL_SET.has(note.kind) ? sw : undefined}>
                    {note.kind === 'arrow' && <><line x1={-half} y1="0" x2={half} y2="0" stroke="transparent" strokeWidth="14"/><line x1={-half} y1="0" x2={half} y2="0"/><path d={`M${half - 8} -5 L${half} 0 L${half - 8} 5`}/></>}
                    {note.kind === 'hv_arrow' && <><line x1={-half} y1="0" x2={half} y2="0" stroke="transparent" strokeWidth="14"/><line x1={-half} y1="0" x2={half} y2="0"/><path d={`M${half - 8} -5 L${half} 0 L${half - 8} 5`}/></>}
                    {note.kind === 'dashed_arrow' && <><line x1={-half} y1="0" x2={half} y2="0" stroke="transparent" strokeWidth="14"/><line x1={-half} y1="0" x2={half} y2="0" strokeDasharray="5 4"/><path d={`M${half - 8} -5 L${half} 0 L${half - 8} 5`}/></>}
                    {note.kind === 'nonrad_arrow' && <><line x1={-half} y1="0" x2={half} y2="0" stroke="transparent" strokeWidth="14"/><path d={wavyPath()}/><path d={`M${half - 7} -5 L${half} 0 L${half - 7} 5`}/></>}
                    {note.kind === 'equilibrium' && <><line x1={-half} y1="0" x2={half} y2="0" stroke="transparent" strokeWidth="16"/><path d={`M${-half} -4 H${half} l-8 -5 M${half} 4 H${-half} l8 5`}/></>}
                    {note.kind === 'retro' && <><line x1={-half} y1="0" x2={half} y2="0" stroke="transparent" strokeWidth="16"/><line x1={half} y1="-3" x2={-half + 6} y2="-3"/><line x1={half} y1="3" x2={-half + 6} y2="3"/><path d={`M${-half + 10} -7 L${-half} 0 L${-half + 10} 7`}/></>}
                    {note.kind === 'energy_level' && <><line x1={-half} y1="0" x2={half} y2="0" stroke="transparent" strokeWidth="14"/><line x1={-half} y1="0" x2={half} y2="0" strokeWidth="2.8"/></>}
                    {note.kind === 'plus' && <><circle r="11" fill="transparent" stroke="none"/><path d="M-9 0h18M0-9V9"/></>}
                    {note.kind === 'bracket' && <><rect x="-24" y="-26" width="48" height="52" fill="transparent" stroke="none"/><path d="M-12-24h-8v48h8m32-48h8v48h-8"/></>}
                    {note.kind === 'polymer' && <><rect x="-30" y="-30" width="60" height="60" fill="transparent" stroke="none"/><path d="M-18-28h-9v56h9m36-56h9v56h-9"/><text x="32" y="26" textAnchor="start" className="polymer-subscript" style={{ fill: strokeCol }}>{note.subscript ?? 'n'}</text></>}
                    {note.kind === 'curved' && <><path d={`M-42 18 Q${note.cx ?? 8} ${note.cy ?? -22} 42 -18`}/><path d="m34-24 8 6-10 4"/></>}
                    {note.kind === 'fishhook' && <><path d={`M-42 18 Q${note.cx ?? 8} ${note.cy ?? -22} 42 -18`}/><path d="m34-24 8 6-10 4"/><circle cx="42" cy="-18" r="1.7" fill="currentColor"/></>}
                    {note.kind === 'arc_arrow' && (() => {
                      const R = note.radius ?? 115;
                      const S = Math.max(12, Math.min(320, note.sweepDeg ?? 75));
                      const h = ((S / 2) * Math.PI) / 180;
                      const fl = note.flip ? -1 : 1;
                      const x1 = -R * Math.sin(h), y1 = R * (1 - Math.cos(h)) * fl;
                      const x2 = R * Math.sin(h), y2 = y1;
                      const tx = Math.cos(h), ty = Math.sin(h) * fl;
                      const nx = -ty, ny = tx;
                      const sweepFlag = fl > 0 ? 1 : 0;
                      const arcD = `M${x1.toFixed(1)} ${y1.toFixed(1)} A${R} ${R} 0 ${S > 180 ? 1 : 0} ${sweepFlag} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
                      const headD = `M${(x2 - tx * 9 - nx * 5).toFixed(1)} ${(y2 - ty * 9 - ny * 5).toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)} L${(x2 - tx * 9 + nx * 5).toFixed(1)} ${(y2 - ty * 9 + ny * 5).toFixed(1)}`;
                      return <><path d={arcD} fill="none" stroke="transparent" strokeWidth="14"/><path d={arcD} fill="none"/><path d={headD} fill="none"/></>;
                    })()}
                    {note.kind === 'arc_converge' && (() => {
                      const fl = note.flip ? -1 : 1;
                      const x0 = -len * 0.82, y0 = -len * 0.56 * fl;
                      const x2 = len * 0.34;
                      const pathD = `M${x0.toFixed(1)} ${y0.toFixed(1)} C${(-len * 0.58).toFixed(1)} ${(-len * 0.08 * fl).toFixed(1)} ${(-len * 0.22).toFixed(1)} 0 ${x2.toFixed(1)} 0`;
                      const headD = `M${(x2 - 8).toFixed(1)} -5 L${x2.toFixed(1)} 0 L${(x2 - 8).toFixed(1)} 5`;
                      return <><path d={pathD} fill="none" stroke="transparent" strokeWidth="14"/><path d={pathD} fill="none"/><path d={headD} fill="none"/></>;
                    })()}
                    {note.kind === 'arc_inout' && (() => {
                      const g = getArcInOutGeometry(len, Boolean(note.flip));
                      return <><path d={g.arcD} fill="none" stroke="transparent" strokeWidth="14"/><path d={g.arcD} fill="none"/><path d={g.headD} fill="none"/></>;
                    })()}
                    {ORBITAL_KIND_SET.has(note.kind) && renderOrbitalSvg(note.kind, strokeCol, note.size ?? 28, Boolean(note.showSigns))}
                  </g>
                  {note.kind === 'energy_level' && note.text && <text x={half + 8} y="4" textAnchor="start" style={{ fill: strokeCol, fontSize: 13, fontWeight: 700, stroke: 'none' }}>{withChemicalSubscripts(note.text)}</text>}
                  {note.topText && <text x={ang === 90 ? 14 : ang === -90 ? -14 : 0} y={Math.abs(ang) === 90 ? 4 : -12} textAnchor={ang === 90 ? 'start' : ang === -90 ? 'end' : 'middle'} style={{ fill: strokeCol, fontSize: 12, fontWeight: 600, stroke: 'none' }}>{withChemicalSubscripts(note.topText)}</text>}
                  {note.bottomText && <text x="0" y="19" textAnchor="middle" style={{ fill: strokeCol, fontSize: 11, stroke: 'none' }}>{withChemicalSubscripts(note.bottomText)}</text>}
                  {note.kind === 'text' && (() => {
                    const fs = note.fontSize ?? 16;
                    const lines = (note.text ?? '').split('\n');
                    return (
                      <text x="0" y="0" textAnchor={note.textAlign ?? 'start'} style={{ fill: strokeCol, fontFamily: note.fontFamily ?? documentStyle.font, fontSize: fs, fontWeight: note.bold ? 700 : 500, fontStyle: note.italic ? 'italic' : 'normal', textDecoration: note.underline ? 'underline' : 'none', stroke: 'none' }}>
                        {lines.map((line, idx) => (
                          <tspan key={idx} x="0" dy={idx === 0 ? 0 : fs * 1.35}>
                            {renderRichTextSpans(line)}
                          </tspan>
                        ))}
                      </text>
                    );
                  })()}
                  {note.kind === 'latex' && (() => {
                    const res = getCachedLatexSvg(note.text ?? '');
                    if (!res || !res.innerSvg) {
                      return <text x="0" y="0" textAnchor="middle" style={{ fill: strokeCol, fontSize: 12, stroke: 'none' }}>{note.text ?? 'LaTeX…'}</text>;
                    }
                    const exPx = (note.fontSize ?? 18) * 0.52;
                    const w = Math.max(20, res.widthEx * exPx);
                    const h = Math.max(14, res.heightEx * exPx);
                    return (
                      <g stroke="none">
                        <rect x={-w / 2 - 4} y={-h / 2 - 4} width={w + 8} height={h + 8} rx="4" fill="transparent" stroke={sel ? '#5d6ee5' : 'none'} strokeWidth="1.1" strokeDasharray="4 3"/>
                        <svg x={-w / 2} y={-h / 2} width={w} height={h} viewBox={res.viewBox} style={{ color: strokeCol, overflow: 'visible' }} dangerouslySetInnerHTML={{ __html: res.innerSvg }}/>
                      </g>
                    );
                  })()}
                </g>
              );
            })}
            {drawing.atoms.map((atom) => {
              const invalid = fallbackProperties.invalid.includes(atom.id);
              const disp = atomDisplayMap.get(atom.id);
              const defaultAtomFill = atom.color ?? (documentStyle.darkCanvas ? '#e8edf5' : (cpkMode ? '#273142' : '#000000'));
              const dec = (atom.charge || atom.excited || atom.partialCharge || atom.radical || atom.lonePair)
                ? getDecoratorOffset(atom, drawing.bonds, atomMap, disp?.hidden ? '' : (disp?.text ?? ''))
                : { x: 10, y: -10 };
              const isMultiChar = Boolean(disp && !disp.hidden && disp.text.length > 1);
              const labelAnchor = !isMultiChar ? 'middle' : disp?.hOnLeft ? 'end' : 'start';
              const labelShiftX = !isMultiChar ? 0 : (disp?.hOnLeft ? 1 : -1) * (documentStyle.labelSize * 0.35);
              return <g key={atom.id} className={`atom ${selected.includes(atom.id) ? 'selected' : ''}`} transform={`translate(${atom.x} ${atom.y})`} onPointerDown={(e) => handlePointerDown(e, atom)} onDoubleClick={(e) => { e.stopPropagation(); setInlineLabel({ atomId: atom.id, value: atom.element === 'C' ? '' : atom.element }); }} onMouseEnter={() => setHovered(atom.id)} onMouseLeave={() => setHovered(null)}>
              {atom.highlight && <circle r="17" fill={atom.highlight} fillOpacity="0.26" pointerEvents="none"/>}
              {invalid && <rect x="-11" y="-11" width="22" height="22" rx="4" fill="none" stroke="#dc5a5a" strokeWidth="1.3"/>}
              <circle className="atom-hit" r="13" fill="transparent"/><circle className="atom-focus" r="14" fill="none" stroke={selected.includes(atom.id) ? '#6879e8' : hovered === atom.id ? '#aab4f5' : 'transparent'} strokeWidth="1.5"/>
              {disp && !disp.hidden && <text x={labelShiftX} className="element-label" style={{ fill: defaultAtomFill, fontFamily: documentStyle.font, fontSize: documentStyle.labelSize, fontWeight: documentStyle.id === 'presentation' || documentStyle.id === 'dark' ? 700 : 600 }} textAnchor={labelAnchor} dominantBaseline="central">{renderColoredChemicalLabel(disp.text, cpkMode && !atom.color, defaultAtomFill)}</text>}
              {cipEnabled && atom.cip && <text x="12" y="12" className="cip-label">({atom.cip})</text>}
              {atom.charge && <text x={dec.x} y={dec.y} textAnchor="middle" dominantBaseline="central" className="charge-label" style={atom.color ? { fill: atom.color } : undefined}>{Math.abs(atom.charge) > 1 ? Math.abs(atom.charge) : ''}{atom.charge > 0 ? '+' : '−'}</text>}
              {atom.excited && <text x={dec.x} y={dec.y} textAnchor="middle" dominantBaseline="central" className="excited-star">*</text>}
              {atom.partialCharge && <text x={dec.x} y={dec.y} textAnchor="middle" dominantBaseline="central" className={`partial-charge ${atom.partialCharge === 'δ+' ? 'pos' : 'neg'}`}>{atom.partialCharge}</text>}
              {atom.radical && <circle cx={dec.x} cy={dec.y} r="2.6" fill={defaultAtomFill}/>}{atom.lonePair && <><circle cx={dec.x - 2.8} cy={dec.y} r="2" fill={defaultAtomFill}/><circle cx={dec.x + 2.8} cy={dec.y} r="2" fill={defaultAtomFill}/></>}
              {inlineLabel?.atomId === atom.id && <foreignObject x="-48" y="-14" width="96" height="28"><input className="inline-atom-label" value={inlineLabel.value} autoFocus onChange={(e) => setInlineLabel({ atomId: atom.id, value: e.target.value })} onBlur={() => { const value = inlineLabel.value.trim(); if (value) commit({ ...drawing, atoms: drawing.atoms.map((a) => a.id === atom.id ? { ...a, element: value } : a) }); setInlineLabel(null); }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur(); }}/></foreignObject>}
            </g>;
            })}
            {selectionBounds && (tool === 'select' || tool === 'lasso') && (
              <g className="selection-rot-handle">
                <rect
                  x={selectionBounds.minX - 16}
                  y={selectionBounds.minY - 16}
                  width={selectionBounds.maxX - selectionBounds.minX + 32}
                  height={selectionBounds.maxY - selectionBounds.minY + 32}
                  rx="6"
                  fill="rgba(93, 110, 229, 0.045)"
                  stroke="#6678e8"
                  strokeWidth="1.2"
                  strokeDasharray="4 3"
                  style={{ cursor: 'move' }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    const p = point(e);
                    dragSnapshot.current = drawing;
                    movedPointer.current = false;
                    setDrag({ id: selected[0] ?? 'sel-box', x: p.x, y: p.y });
                    (e.currentTarget as SVGElement).setPointerCapture?.(e.pointerId);
                  }}
                />
                <line x1={selectionBounds.cx} y1={selectionBounds.minY - 16} x2={selectionBounds.cx} y2={selectionBounds.minY - 36} stroke="#6678e8" strokeWidth="1.2" pointerEvents="none"/>
                <circle cx={selectionBounds.cx} cy={selectionBounds.minY - 40} r="6.5" fill="#fff" stroke="#5d6ee5" strokeWidth="1.8" style={{ cursor: 'grab' }} onPointerDown={(e) => {
                  e.stopPropagation();
                  const p = point(e);
                  dragSnapshot.current = drawing;
                  movedPointer.current = false;
                  const origAtoms = new Map(drawing.atoms.filter((a) => selected.includes(a.id)).map((a) => [a.id, { x: a.x, y: a.y }]));
                  const origNotes = new Map(drawing.notes.filter((n) => selected.includes(n.id)).map((n) => [n.id, { x: n.x, y: n.y, angle: n.angle ?? 0 }]));
                  rotDragRef.current = { cx: selectionBounds.cx, cy: selectionBounds.cy, startAngle: Math.atan2(p.y - selectionBounds.cy, p.x - selectionBounds.cx), origAtoms, origNotes };
                  (e.currentTarget as SVGElement).setPointerCapture?.(e.pointerId);
                }}/>
                {[
                  { x: selectionBounds.minX - 16, y: selectionBounds.minY - 16, cur: 'nwse-resize' },
                  { x: selectionBounds.maxX + 16, y: selectionBounds.minY - 16, cur: 'nesw-resize' },
                  { x: selectionBounds.minX - 16, y: selectionBounds.maxY + 16, cur: 'nesw-resize' },
                  { x: selectionBounds.maxX + 16, y: selectionBounds.maxY + 16, cur: 'nwse-resize' },
                ].map((corner, idx) => (
                  <rect key={idx} x={corner.x - 4.5} y={corner.y - 4.5} width="9" height="9" rx="2" fill="#fff" stroke="#5d6ee5" strokeWidth="1.6" style={{ cursor: corner.cur }} onPointerDown={(e) => {
                    e.stopPropagation();
                    const p = point(e);
                    dragSnapshot.current = drawing;
                    movedPointer.current = false;
                    const origAtoms = new Map(drawing.atoms.filter((a) => selected.includes(a.id)).map((a) => [a.id, { x: a.x, y: a.y }]));
                    const origNotes = new Map(drawing.notes.filter((n) => selected.includes(n.id)).map((n) => [
                      n.id,
                      {
                        x: n.x,
                        y: n.y,
                        size: n.size ?? (ORBITAL_KIND_SET.has(n.kind) ? (n.kind === 'lone_pair' ? 10 : n.kind === 'radical' ? 4 : 28) : undefined),
                        length: n.length,
                        radius: n.radius,
                        width: n.width,
                        height: n.height,
                        fontSize: n.fontSize,
                      },
                    ]));
                    scaleDragRef.current = { cx: selectionBounds.cx, cy: selectionBounds.cy, startDist: Math.max(8, Math.hypot(p.x - selectionBounds.cx, p.y - selectionBounds.cy)), origAtoms, origNotes };
                    (e.currentTarget as SVGElement).setPointerCapture?.(e.pointerId);
                  }}/>
                ))}
              </g>
            )}
            {tool === 'mirror' && mirrorCursor && (() => {
              const srcAtoms = selected.some((sid) => atomMap.has(sid))
                ? drawing.atoms.filter((a) => selected.includes(a.id))
                : drawing.atoms;
              const srcIds = new Set(srcAtoms.map((a) => a.id));
              const reflMap = new Map(srcAtoms.map((a) => [a.id, reflectPointAcrossAngle(a, mirrorCursor, mirrorAngle)]));
              const rad = (mirrorAngle * Math.PI) / 180;
              const ux = Math.cos(rad) * 900, uy = Math.sin(rad) * 900;
              return (
                <g pointerEvents="none">
                  <line x1={mirrorCursor.x - ux} y1={mirrorCursor.y - uy} x2={mirrorCursor.x + ux} y2={mirrorCursor.y + uy} stroke="#6366f1" strokeWidth="1.9" strokeDasharray="8 5" opacity="0.9"/>
                  <circle cx={mirrorCursor.x} cy={mirrorCursor.y} r="4.5" fill="#fff" stroke="#6366f1" strokeWidth="2"/>
                  <rect x={mirrorCursor.x + 10} y={mirrorCursor.y - 26} width={66} height={20} rx="6" fill="#4f46e5" opacity="0.92"/>
                  <text x={mirrorCursor.x + 43} y={mirrorCursor.y - 12.5} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#fff">🪞 {mirrorAngle}°</text>
                  {drawing.bonds.filter((b) => srcIds.has(b.a) && srcIds.has(b.b)).map((b) => {
                    const ra = reflMap.get(b.a), rb = reflMap.get(b.b);
                    return ra && rb ? <line key={b.id} x1={ra.x} y1={ra.y} x2={rb.x} y2={rb.y} stroke="#6366f1" strokeWidth={b.kind === 'wedge' ? 4 : 2} strokeDasharray={b.kind === 'hash' ? '3 3' : '5 3'} opacity="0.58"/> : null;
                  })}
                  {srcAtoms.filter((a) => a.element !== 'C').map((a) => {
                    const rp = reflMap.get(a.id);
                    return rp ? <text key={a.id} x={rp.x} y={rp.y} textAnchor="middle" dominantBaseline="central" fontSize="14" fontWeight="700" fill="#4f46e5" opacity="0.72">{a.element}</text> : null;
                  })}
                </g>
              );
            })()}
            {ORBITAL_KIND_SET.has(tool) && orbitalCursor && (() => {
              const snapped = computeOrbitalSnap(tool as NoteKind, orbitalCursor, orbitalAngle, Boolean(orbitalCursor.alt));
              return (
                <g pointerEvents="none">
                  {snapped.snapTarget && (
                    <circle cx={snapped.snapTarget.x} cy={snapped.snapTarget.y} r="8" fill="none" stroke="#10b981" strokeWidth="1.6" strokeDasharray="3 2" opacity="0.85" />
                  )}
                  <g transform={`translate(${snapped.x} ${snapped.y}) rotate(${snapped.angle})`} opacity="0.62">
                    {renderOrbitalSvg(tool as NoteKind, activeColor || '#5d6ee5', tool === 'lone_pair' ? 10 : tool === 'radical' ? 4 : orbitalSize, orbitalShowSigns)}
                  </g>
                </g>
              );
            })()}
            {tool === 'catalytic_cycle' && cycleCursor && (() => {
              const R = cycleConfig.radius;
              const steps = cycleConfig.steps;
              const gapDeg = steps <= 3 ? 34 : steps === 4 ? 28 : 22;
              const S = Math.max(24, 360 / steps - gapDeg);
              const h = ((S / 2) * Math.PI) / 180;
              const x1 = -R * Math.sin(h), y1 = R * (1 - Math.cos(h));
              const x2 = R * Math.sin(h), y2 = y1;
              const tx = Math.cos(h), ty = Math.sin(h);
              const nx = -ty, ny = tx;
              const arcD = `M${x1.toFixed(1)} ${y1.toFixed(1)} A${R} ${R} 0 ${S > 180 ? 1 : 0} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
              const headD = `M${(x2 - tx * 9 - nx * 5).toFixed(1)} ${(y2 - ty * 9 - ny * 5).toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)} L${(x2 - tx * 9 + nx * 5).toFixed(1)} ${(y2 - ty * 9 + ny * 5).toFixed(1)}`;
              return (
                <g pointerEvents="none" opacity="0.62">
                  <circle cx={cycleCursor.x} cy={cycleCursor.y} r={R} fill="none" stroke="#6366f1" strokeWidth="1" strokeDasharray="4 4" opacity="0.35"/>
                  {Array.from({ length: steps }, (_, i) => {
                    const aMidDeg = -90 + cycleConfig.angle + (360 / steps) * (i + 0.5);
                    const aMid = (aMidDeg * Math.PI) / 180;
                    const ax = cycleCursor.x + Math.cos(aMid) * R;
                    const ay = cycleCursor.y + Math.sin(aMid) * R;
                    return (
                      <g key={i} transform={`translate(${ax} ${ay}) rotate(${aMidDeg + 90})`} stroke="#5d6ee5" strokeWidth={arrowWidth} strokeLinecap="round" strokeLinejoin="round" fill="none">
                        <path d={arcD}/>
                        <path d={headD}/>
                      </g>
                    );
                  })}
                  <text x={cycleCursor.x} y={cycleCursor.y} textAnchor="middle" dominantBaseline="central" fontSize="12" fontWeight="700" fill="#5d6ee5">{cycleConfig.preset === 'suzuki' ? 'Suzuki–Miyaura' : cycleConfig.preset === 'heck' ? 'Mizoroki–Heck' : L(`Ciclo (${steps} arcos)`, `Cycle (${steps} arcs)`)}</text>
                </g>
              );
            })()}
            {ARROW_TOOL_SET.has(tool) && arrowCursor && (() => {
              const half = arrowLength / 2;
              const isCurved = tool === 'curved' || tool === 'fishhook';
              const isArc = tool === 'arc_arrow';
              const isConverge = tool === 'arc_converge';
              const isInOut = tool === 'arc_inout';
              const catSnap = (isArc || isConverge || isInOut)
                ? computeCatalyticSnap(tool as NoteKind, arrowCursor, arrowAngle, undefined, Boolean(arrowCursor.alt))
                : null;
              const px = catSnap?.snapped ? catSnap.x : arrowCursor.x;
              const py = catSnap?.snapped ? catSnap.y : arrowCursor.y;
              const ang = catSnap?.snapped ? catSnap.angle : arrowAngle;
              const arcR = catSnap?.radius ?? Math.max(40, arrowLength);
              const arcH = (36 * Math.PI) / 180;
              const arcFl = (catSnap?.snapped && isArc ? Boolean(catSnap.flip) : arrowFlip) ? -1 : 1;
              const ax1 = -arcR * Math.sin(arcH), ay1 = arcR * (1 - Math.cos(arcH)) * arcFl;
              const ax2 = arcR * Math.sin(arcH), ay2 = ay1;
              const atx = Math.cos(arcH), aty = Math.sin(arcH) * arcFl;
              const anx = -aty, any = atx;
              const arcSweepFlag = arcFl > 0 ? 1 : 0;
              const fl = arrowFlip ? -1 : 1;
              const cx0 = -arrowLength * 0.82, cy0 = -arrowLength * 0.56 * fl;
              const cx2 = arrowLength * 0.34;
              const inOutGeo = isInOut ? getArcInOutGeometry(arrowLength, arrowFlip) : null;
              const snapDotX = catSnap?.snapPoint?.x ?? px;
              const snapDotY = catSnap?.snapPoint?.y ?? py;
              return (
                <g pointerEvents="none">
                  {catSnap?.snapped && catSnap.circleCenter && (
                    <>
                      <circle cx={catSnap.circleCenter.x} cy={catSnap.circleCenter.y} r={catSnap.circleCenter.r} fill="none" stroke="#10b981" strokeWidth="1.1" strokeDasharray="4 4" opacity="0.45"/>
                      <circle cx={snapDotX} cy={snapDotY} r={catSnap.snapKind === 'center' ? 5.5 : 4} fill="#10b981" fillOpacity="0.85" stroke="#ffffff" strokeWidth="1.5"/>
                    </>
                  )}
                  <g transform={`translate(${px} ${py}) rotate(${ang})`} stroke={catSnap?.snapped ? '#10b981' : '#5d6ee5'} strokeWidth={arrowWidth} strokeLinecap="round" strokeLinejoin="round" fill="none" opacity="0.72">
                    {isArc ? (
                      <>
                        <path d={`M${ax1.toFixed(1)} ${ay1.toFixed(1)} A${arcR} ${arcR} 0 0 ${arcSweepFlag} ${ax2.toFixed(1)} ${ay2.toFixed(1)}`}/>
                        <path d={`M${(ax2 - atx * 9 - anx * 5).toFixed(1)} ${(ay2 - aty * 9 - any * 5).toFixed(1)} L${ax2.toFixed(1)} ${ay2.toFixed(1)} L${(ax2 - atx * 9 + anx * 5).toFixed(1)} ${(ay2 - aty * 9 + any * 5).toFixed(1)}`}/>
                      </>
                    ) : isConverge ? (
                      <>
                        <path d={`M${cx0.toFixed(1)} ${cy0.toFixed(1)} C${(-arrowLength * 0.58).toFixed(1)} ${(-arrowLength * 0.08 * fl).toFixed(1)} ${(-arrowLength * 0.22).toFixed(1)} 0 ${cx2.toFixed(1)} 0`}/>
                        <path d={`M${(cx2 - 8).toFixed(1)} -5 L${cx2.toFixed(1)} 0 L${(cx2 - 8).toFixed(1)} 5`}/>
                      </>
                    ) : isInOut && inOutGeo ? (
                      <>
                        <path d={inOutGeo.arcD}/>
                        <path d={inOutGeo.headD}/>
                      </>
                    ) : isCurved ? (
                      <>
                        <path d={`M${-half} 16 Q0 -22 ${half} -16`}/>
                        <path d={`M${half - 8} -22 L${half} -16 L${half - 10} -12`}/>
                      </>
                    ) : tool === 'equilibrium' ? (
                      <path d={`M${-half} -4 H${half} l-8 -5 M${half} 4 H${-half} l8 5`}/>
                    ) : tool === 'retro' ? (
                      <><line x1={half} y1="-3" x2={-half + 6} y2="-3"/><line x1={half} y1="3" x2={-half + 6} y2="3"/><path d={`M${-half + 10} -7 L${-half} 0 L${-half + 10} 7`}/></>
                    ) : (
                      <>
                        <line x1={-half} y1="0" x2={half} y2="0" strokeDasharray={tool === 'dashed_arrow' ? '5 4' : undefined}/>
                        <path d={`M${half - 8} -5 L${half} 0 L${half - 8} 5`}/>
                      </>
                    )}
                  </g>
                </g>
              );
            })()}
            {ringPreviewGeometry && <g className="ring-ghost" pointerEvents="none" opacity=".48">{ringPreviewGeometry.bonds.map((bond) => { const a = ringPreviewGeometry.atoms.find((atom) => atom.id === bond.a), b = ringPreviewGeometry.atoms.find((atom) => atom.id === bond.b); return a && b ? <line key={bond.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#5d72e8" strokeWidth="2" strokeDasharray="5 3"/> : null; })}{ringPreviewGeometry.atoms.filter((atom) => atom.element !== 'C').map((atom) => <text key={atom.id} x={atom.x} y={atom.y} textAnchor="middle" dominantBaseline="central" fill="#5368d8" fontSize="14" fontWeight="600">{atom.element === 'NH' ? 'N' : atom.element}</text>)}</g>}
            {bondPreview && <g className="bond-preview"><line x1={bondPreview.x1} y1={bondPreview.y1} x2={bondPreview.x2} y2={bondPreview.y2} stroke="#6678e8" strokeWidth="2.2" strokeLinecap="round"/><circle cx={bondPreview.x2} cy={bondPreview.y2} r="6" fill="#fff" fillOpacity=".9" stroke="#6678e8" strokeWidth="1.5"/></g>}
            {chainStart && chainEnd && (() => {
              const pts = buildZigzagChainPoints(chainStart, chainEnd, chainCisIndices, chainFlip, chainLockedBaseAngle);
              const last = pts[pts.length - 1];
              const lastBondIsCis = chainCisIndices.includes(pts.length - 2);
              return <g className="chain-preview" pointerEvents="none"><polyline points={pts.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#6d7ae8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/><circle cx={chainStart.x} cy={chainStart.y} r="4.5" fill="#fff" stroke="#6d7ae8" strokeWidth="1.6"/><rect x={last.x - 28} y={last.y - 32} width="56" height="19" rx="9" fill={lastBondIsCis ? '#f43f5e' : '#5f70df'}/><text x={last.x} y={last.y - 19} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#fff">{pts.length} C{lastBondIsCis ? ' · cis' : ''}</text></g>;
            })()}
            {activeGuides.x !== undefined && <line className="align-guide" x1={activeGuides.x} y1={-4000} x2={activeGuides.x} y2={4000} stroke="#f43f5e" strokeWidth="1" strokeDasharray="5 4" pointerEvents="none"/>}
            {activeGuides.y !== undefined && <line className="align-guide" x1={-4000} y1={activeGuides.y} x2={4000} y2={activeGuides.y} stroke="#f43f5e" strokeWidth="1" strokeDasharray="5 4" pointerEvents="none"/>}
            {marquee && <rect x={Math.min(marquee.x, marquee.ex)} y={Math.min(marquee.y, marquee.ey)} width={Math.abs(marquee.ex - marquee.x)} height={Math.abs(marquee.ey - marquee.y)} fill="#6678e8" fillOpacity=".08" stroke="#6678e8" strokeDasharray="4 3"/>}
            {lassoPoints && lassoPoints.length > 1 && <polygon className="lasso-preview" points={lassoPoints.map((pt) => `${pt.x},${pt.y}`).join(' ')} fill="#6678e8" fillOpacity=".10" stroke="#5d6ee5" strokeWidth="1.5" strokeDasharray="4 3" pointerEvents="none"/>}
            {tool === 'erase' && eraseCursor && <circle className="erase-preview" cx={eraseCursor.x} cy={eraseCursor.y} r="13" fill="#ef4444" fillOpacity={erasingRef.current ? '.18' : '.07'} stroke="#ef4444" strokeWidth="1.3" strokeDasharray="3 2" pointerEvents="none"/>}
          </g>
        </svg><div className="canvas-quickbar"><button onClick={undo} disabled={!history.length} title={`${L('Paso anterior / Deshacer (Ctrl+Z)', 'Undo (Ctrl+Z)')}${history.length ? ` · ${history.length}` : ''}`}><Icon name="undo" size={18}/></button><button onClick={redo} disabled={!future.length} title={`${L('Paso siguiente / Rehacer (Ctrl+Y)', 'Redo (Ctrl+Y)')}${future.length ? ` · ${future.length}` : ''}`}><Icon name="redo" size={18}/></button><span className="qb-sep"/><button onClick={() => rotateSelection(false, true)} disabled={!selected.length} title={L('Voltear verticalmente la selección', 'Flip selection vertically')}>⇅</button><button onClick={() => setGridMode((m) => m === 'dots' ? 'hex' : m === 'hex' ? 'none' : 'dots')} className={gridMode !== 'none' ? 'active' : ''} title={`${L('Cuadrícula', 'Grid')}: ${gridMode === 'dots' ? L('Puntos (clic para Hexagonal)', 'Dots (click for Hexagonal)') : gridMode === 'hex' ? L(`Hexagonal ${gridScale}% · ${gridAngle}° (clic para ocultar)`, `Hexagonal ${gridScale}% · ${gridAngle}° (click to hide)`) : L('Oculta (clic para Puntos)', 'Hidden (click for Dots)')}`}>{gridMode === 'hex' ? '⬡' : '▦'}</button><button onClick={() => setGridPopoverOpen((o) => !o)} className={gridPopoverOpen ? 'active' : ''} title={L('Configurar escala y ángulo de la cuadrícula', 'Configure grid scale & angle')} style={{ width: 24, fontSize: 12 }}>▴</button><button onClick={() => setSmartGuidesEnabled((g) => !g)} className={smartGuidesEnabled ? 'active' : ''} title={smartGuidesEnabled ? L('Guías magnéticas de alineación: ACTIVADAS (centra moléculas, flechas y ecuaciones al arrastrar)', 'Smart alignment guides: ON (centers molecules, arrows & equations while dragging)') : L('Guías magnéticas de alineación: DESACTIVADAS', 'Smart alignment guides: OFF')}>⫯</button>
        {gridPopoverOpen && <div className="grid-popover" onClick={(e) => e.stopPropagation()}>
          <div className="gp-head"><span>{L('CUADRÍCULA', 'GRID')}</span><button onClick={() => setGridPopoverOpen(false)}>×</button></div>
          <div className="gp-modes">
            <button className={gridMode === 'dots' ? 'active' : ''} onClick={() => setGridMode('dots')}>{L('Puntos', 'Dots')}</button>
            <button className={gridMode === 'hex' ? 'active' : ''} onClick={() => setGridMode('hex')}>Hexagonal</button>
            <button className={gridMode === 'none' ? 'active' : ''} onClick={() => setGridMode('none')}>{L('Oculta', 'Hidden')}</button>
          </div>
          {gridMode === 'hex' && (
            <div className="gp-snap-row">
              <span>{L('Ajustar al grid', 'Snap to grid')}</span>
              <button type="button" className={`gp-switch ${gridSnap ? 'on' : ''}`} onClick={() => setGridSnap((s) => !s)}>{gridSnap ? 'ON' : 'OFF'}</button>
            </div>
          )}
          <label className="gp-field">
            <span>{L('Escala:', 'Scale:')} <EditableNumber lang={lang} value={gridScale} min={25} max={400} suffix="%" onChange={setGridScale} /></span>
            <input type="range" min={50} max={250} step={5} value={Math.min(250, Math.max(50, gridScale))} onChange={(e) => setGridScale(Number(e.target.value))}/>
            <div className="gp-chips">{[75, 100, 125, 150, 200].map((s) => <button key={s} className={gridScale === s ? 'active' : ''} onClick={() => setGridScale(s)}>{s}%</button>)}</div>
          </label>
          <label className="gp-field">
            <span>{L('Ángulo:', 'Angle:')} <EditableNumber lang={lang} value={gridAngle} min={-180} max={180} suffix="°" onChange={(v) => setGridAngle(((v % 180) + 180) % 180)} /></span>
            <input type="range" min={0} max={180} step={1} value={gridAngle} onChange={(e) => setGridAngle(Number(e.target.value))}/>
            <div className="gp-chips">{[{ l: '0°', v: 0 }, { l: L('30° Base', '30° Flat'), v: 30 }, { l: '45°', v: 45 }, { l: '60°', v: 60 }, { l: L('90° Base', '90° Flat'), v: 90 }].map((a) => <button key={a.v} className={gridAngle === a.v ? 'active' : ''} onClick={() => setGridAngle(a.v)}>{a.l}</button>)}</div>
          </label>
        </div>}{tool === 'ring' && <button onClick={() => { setRotationInput(String(ringAngle)); setRotationDialog('ring'); }} className={ringAngle !== 0 ? 'active' : ''} title={L(`Ángulo de anillo: ${ringAngle}° (R para +30° · Tab o clic para ángulo personalizado)`, `Ring angle: ${ringAngle}° (R for +30° · Tab or click for custom angle)`)} style={{ width: 'auto', padding: '0 8px', fontSize: 12, fontWeight: 700 }}>↻ {ringAngle}°</button>}{tool === 'mirror' && <button onClick={() => { setRotationInput(String(mirrorAngle)); setRotationDialog('mirror'); }} className="active" title={L(`Ángulo del plano espejo: ${mirrorAngle}° (90° = vertical, 0° = horizontal · R o Tab para cambiar)`, `Mirror plane angle: ${mirrorAngle}° (90° = vertical, 0° = horizontal · R or Tab to change)`)} style={{ width: 'auto', padding: '0 8px', fontSize: 12, fontWeight: 700 }}>🪞 {mirrorAngle}°</button>}{ORBITAL_KIND_SET.has(tool) && <button onClick={() => { setRotationInput(String(orbitalAngle)); setRotationDialog('orbital'); }} className={orbitalAngle !== 0 ? 'active' : ''} title={L(`Ángulo del orbital: ${orbitalAngle}° (R para +30° · Tab o clic para ángulo personalizado)`, `Orbital angle: ${orbitalAngle}° (R for +30° · Tab or click for custom angle)`)} style={{ width: 'auto', padding: '0 8px', fontSize: 12, fontWeight: 700 }}>↻ {orbitalAngle}°</button>}{ARROW_TOOL_SET.has(tool) && <button onClick={() => { setRotationInput(String(arrowAngle)); setRotationDialog('arrow'); }} className={arrowAngle !== 0 ? 'active' : ''} title={L(`Ángulo de flecha: ${arrowAngle}° (R para +30° · Tab o clic para ángulo personalizado)`, `Arrow angle: ${arrowAngle}° (R for +30° · Tab or click for custom angle)`)} style={{ width: 'auto', padding: '0 8px', fontSize: 12, fontWeight: 700 }}>↻ {arrowAngle}°</button>}<button onClick={fitToContent} title={L('Encuadrar molécula en pantalla', 'Fit molecule to view')}>⊞</button><span className="qb-sep"/><button onClick={newProject} disabled={!drawing.atoms.length && !drawing.notes.length} title={L('Vaciar lienzo (se puede deshacer con Ctrl+Z)', 'Clear canvas (undoable with Ctrl+Z)')}>⌫</button></div><div className="canvas-hint">{tool === 'select' ? L('Arrastra para seleccionar · Doble clic en átomo/flecha para editar · Ctrl+K importar', 'Drag to select · Double-click atom/arrow to edit · Ctrl+K import') : tool === 'lasso' ? L('Arrastra a mano alzada para rodear átomos/notas · Shift para sumar', 'Freehand drag around atoms/notes · Shift to add') : tool === 'erase' ? L('Haz clic o mantén pulsado y arrastra para borrar continuamente', 'Click or hold and drag to erase continuously') : tool === 'mirror' ? L(`Mueve el cursor para situar el plano espejo (${mirrorAngle}°) y haz 1 clic para crear el enantiómero · Pulsa R / [ ] o Tab para cambiar ángulo`, `Move cursor to place mirror plane (${mirrorAngle}°) and click once to generate enantiomer · Press R / [ ] or Tab to rotate`) : ORBITAL_KIND_SET.has(tool) ? L(`Haz clic para colocar orbital (${orbitalAngle}°) · Pulsa R / [ ] o Tab para rotar · Doble clic para editar`, `Click to place orbital (${orbitalAngle}°) · Press R / [ ] or Tab to rotate · Double-click to edit`) : tool === 'arc_converge' ? L('Acerca el cursor a cualquier flecha catalítica para imantarla y centrarla en su sentido · F invertir lado · R rotar · Alt libre', 'Hover near any catalytic arc arrow to snap & align in its direction · F flip side · R rotate · Alt free') : tool === 'arc_inout' ? L('Acerca el cursor a cualquier arco catalítico: se une por el medio en el mismo sentido (reactivo → producto) · F invertir · R rotar · Alt libre', 'Hover near any catalytic arc: snaps tangentially at midpoint in cycle direction (reagent → product) · F flip · R rotate · Alt free') : tool === 'catalytic_cycle' ? L(`Haz clic donde quieras colocar el ciclo circular · Pulsa R / [ ] para rotar · Esc para cancelar`, `Click where you want to place the circular cycle · Press R / [ ] to rotate · Esc to cancel`) : tool === 'chain' ? (chainStart ? L('2º clic para fijar cadena · Pulsa F / R para alternar cis/trans en el enlace actual · Tab invertir · Esc cancelar', '2nd click to place chain · Press F / R to toggle cis/trans on current bond · Tab flip · Esc cancel') : L('Haz 1er clic para iniciar la cadena alifática (sin mantener pulsado)', '1st click to start aliphatic chain (no need to hold mouse)')) : tool === 'ring' ? L(`Clic para colocar ${trRingName(lang, ringTemplate.name)} (${ringAngle}°) · Pulsa R / Tab o [ ] para rotar`, `Click to place ${trRingName(lang, ringTemplate.name)} (${ringAngle}°) · Press R / Tab or [ ] to rotate`) : L('Haz clic o arrastra en el lienzo para dibujar', 'Click or drag on the canvas to draw')}</div><div className="zoom-controls"><button onClick={() => setZoom((z) => Math.max(25, z - 10))}><Icon name="zoomOut" size={16}/></button><span><EditableNumber lang={lang} value={zoom} min={25} max={300} suffix="%" onChange={setZoom} /></span><button onClick={() => setZoom((z) => Math.min(300, z + 10))}><Icon name="zoomIn" size={16}/></button><button className="fit-btn" title={L('Encuadrar molécula en pantalla', 'Fit molecule to view')} onClick={fitToContent}>↗</button></div></div>
        <div className="bottom-strip"><div className="bottom-status"><span className="status-dot"/> {t('allChangesSaved')} <span className="status-sep">·</span> {drawing.atoms.length} {t('atomsWord')} <span className="status-sep">·</span> {drawing.bonds.length} {t('bondsWord')}</div><div className="bottom-keys"><kbd>V</kbd> {L('Selección', 'Select')} <kbd>Q</kbd> {L('Lazo', 'Lasso')} <kbd>E</kbd> {L('Borrar', 'Erase')} <kbd>Ctrl+K</kbd> {L('Importar', 'Import')} <button className="cheatsheet-trigger" onClick={() => setCheatsheetOpen(true)} title={L('Abrir guía rápida de atajos (? o F1)', 'Open keyboard shortcuts guide (? or F1)')}>{t('shortcutsBtn')}</button></div></div>
      </section>
      <aside className={`rightbar ${panelOpen ? '' : 'panel-collapsed'}`}><div className="panel-heading"><div><span className="eyebrow">{t('molecularAnalysis')}</span><h2>{t('properties')}</h2></div><button className="dots-btn" aria-label={panelOpen ? L('Contraer propiedades', 'Collapse properties') : L('Expandir propiedades', 'Expand properties')} title={panelOpen ? L('Contraer panel', 'Collapse panel') : L('Expandir panel', 'Expand panel')} onClick={() => setPanelOpen((open) => !open)}>{panelOpen ? '›' : '‹'}</button></div>
        {isomerRelation && (
          <div className="isomer-card" style={{ borderColor: isomerRelation.badgeColor }}>
            <span className="eyebrow">{t('stereoRelation')}</span>
            <strong style={{ color: isomerRelation.badgeColor }}>{isomerRelation.label}</strong>
            <p>{isomerRelation.detail}</p>
          </div>
        )}
        {structureWarnings.length > 0 && (
          <div className="struct-warn-box" title={L('Advertencias no intrusivas de validación química', 'Non-intrusive chemical validation warnings')}>
            <strong>{t('reviewStructure')}</strong>
            <span>{structureWarnings.join(' · ')}</span>
          </div>
        )}
        {showMolecularAnalysis ? <>
          <div className="molecule-card"><div className="molecule-card-top"><div className="molecule-glyph"><svg viewBox="0 0 40 40" fill="none"><path d="M21.9 20.5 L23.5 20.7 M21.9 17.4 L24.5 17.8 M21.9 14.3 L25.5 14.9 M21.9 11.3 L26.5 12.1" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" opacity=".45"/><path d="M22 25 L30.42 13.51 L34.05 17.4 Z" fill="currentColor"/><path d="M31.03 12.69 L32.05 11.29 L36.38 15.93 L34.91 16.85 Z" fill="currentColor" opacity=".6"/><path d="M32.59 10.55 L33.79 8.91 C36.04 8.24 39.7 12.16 38.87 14.36 L37.15 15.44 Z" fill="#f43f5e"/><path d="M4.5 33 L11 25 L22 25 L28.5 33" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"/><path d="M8 34.4 L13.1 28.1" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/><circle cx="9.6" cy="20.4" r="2.0" fill="#f43f5e"/></svg></div><div><strong>{activeTab.name}</strong><span>{selectionAtoms.length ? t('activeSelection') : t('singleCompound')}</span></div><button className="card-menu" title={L('Insertar análisis en el lienzo', 'Insert analysis on canvas')} onClick={insertAnalysisBox}>+T</button></div><div className="formula">{activeFormula}</div><div className="formula-caption">{propertyScope.toUpperCase()} · {t('molecularFormula')}</div></div>
          <div className="stats-grid"><div className="stat-card"><span>{t('exactMass')}</span><strong>{activeExactMass.toFixed(4)} <small>Da</small></strong></div><div className="stat-card"><span>{t('molWeight')}</span><strong>{activeMolecularWeight.toFixed(2)} <small>g/mol</small></strong></div></div>
          {msAdducts && (
            <div className="identifier" style={{ marginTop: 8 }}>
              <div className="field-label">{t('msAdducts')}</div>
              <div className="ms-adducts-row" title={L('Iones frecuentes en espectrometría de masas ESI (m/z)', 'Common ESI mass spectrometry ions (m/z)')}>
                <span><b>[M+H]⁺</b> {msAdducts.mhPlus.toFixed(4)}</span>
                <span><b>[M+Na]⁺</b> {msAdducts.mNaPlus.toFixed(4)}</span>
                <span><b>[M−H]⁻</b> {msAdducts.mhMinus.toFixed(4)}</span>
              </div>
            </div>
          )}
          <div className="identifier"><div className="field-label">{t('iupacName')} <span className="iupac-actions">{iupacName.value && <span className="copy" onClick={() => { const maxY = Math.max(...drawing.atoms.map((a) => a.y)); const cx = drawing.atoms.reduce((s, a) => s + a.x, 0) / (drawing.atoms.length || 1); commit({ ...drawing, notes: [...drawing.notes, { id: id(), x: cx - 70, y: maxY + 38, kind: 'text', text: iupacName.value }] }); setNotice(L('Nombre IUPAC insertado en el lienzo', 'IUPAC name inserted on canvas')); }}>{t('toCanvas')}</span>}{iupacName.value && <span className="copy" onClick={() => { navigator.clipboard?.writeText(iupacName.value); setNotice(L('Nombre IUPAC copiado', 'IUPAC name copied')); }}>{t('copy')}</span>}</span></div><div className={`code-box ${!iupacName.value ? 'muted' : ''}`}>{iupacName.loading ? t('calculatingIupac') : (iupacName.value || t('notAvailable'))}</div></div>
          {iupacName.inchiKey && <div className="identifier"><div className="field-label">INCHIKEY <span className="copy" onClick={() => { navigator.clipboard?.writeText(iupacName.inchiKey); setNotice(L('InChIKey copiado', 'InChIKey copied')); }}>{t('copy')}</span></div><div className="code-box">{iupacName.inchiKey}</div></div>}
          <div className="identifier"><div className="field-label">{t('canonicalSmiles')} <span className="copy" onClick={() => { if (activeCanonicalSmiles) { navigator.clipboard?.writeText(activeCanonicalSmiles); setNotice(L('SMILES copiado', 'SMILES copied')); } }}>{t('copy')}</span></div><div className="code-box">{activeCanonicalSmiles || t('notAvailable')}</div></div>
          <div className="identifier"><div className="field-label">{t('elementalAnalysis')} <span className="copy" onClick={insertAnalysisBox}>{t('insertOnCanvas')}</span></div><div className="code-box">{elementalAnalysis.text}</div></div>
          {(physChem.cLogP !== undefined || physChem.tpsa !== undefined) && <div className="physchem-grid"><div className="physchem-pill"><span>cLogP</span><strong>{physChem.cLogP?.toFixed(2) ?? '—'}</strong></div><div className="physchem-pill"><span>TPSA (Å²)</span><strong>{physChem.tpsa?.toFixed(1) ?? '—'}</strong></div><div className="physchem-pill"><span>HBD / HBA</span><strong>{physChem.hbd ?? 0} / {physChem.hba ?? 0}</strong></div></div>}
        </> : (
          <div className="analysis-empty">
            <strong>{moleculeComponentCount > 1 ? `${moleculeComponentCount} ${t('molsOnCanvas')}` : t('noActiveMol')}</strong>
            <p>{moleculeComponentCount > 1 ? t('selectToAnalyze') : t('drawToAnalyze')}</p>
          </div>
        )}
        <div className="panel-divider"/>
        <div className="export-section"><div className="field-label">{t('quickExport')}</div><div className="export-grid"><button onClick={exportSvg}>SVG</button><button onClick={exportPdf}>PDF</button><button onClick={exportPng}>PNG</button><button onClick={exportCdxmlFile}>CDXML</button><button onClick={() => exportMol()}>MOL</button><button onClick={() => exportMol(true)}>SDF</button><button onClick={exportSmiles}>SMILES</button><button onClick={exportXyz} title={L('Abrir visor 3D interactivo y exportar .xyz / Z-Matrix', 'Open interactive 3D viewer and export .xyz / Z-Matrix')}>3D / XYZ / Z-Mat</button><button onClick={() => void copyPngToClipboard()} title={L('Copiar PNG transparente al portapapeles (Ctrl+Shift+C)', 'Copy transparent PNG to clipboard (Ctrl+Shift+C)')}>{t('copyPng')}</button></div></div>
        <div className="panel-divider"/><div className="selected-tools"><div className="field-label">{t('quickEditTitle')}</div><div className="quick-buttons"><button onClick={() => addCharge(1)} title={L('Añadir carga positiva', 'Add positive charge')}>{L('+ Carga', '+ Charge')}</button><button onClick={() => addCharge(-1)} title={L('Añadir carga negativa', 'Add negative charge')}>{L('− Carga', '− Charge')}</button><button onClick={() => togglePartialCharge('δ+')} title={L('Carga parcial positiva (ICT / Donador)', 'Partial positive charge (ICT / Donor)')}>{L('δ+ (Donador)', 'δ+ (Donor)')}</button><button onClick={() => togglePartialCharge('δ−')} title={L('Carga parcial negativa (ICT / Aceptor)', 'Partial negative charge (ICT / Acceptor)')}>{L('δ− (Aceptor)', 'δ− (Acceptor)')}</button><button onClick={toggleExcitedState} title={L('Marcar átomo/grupo en estado excitado (*)', 'Mark atom/group as excited state (*)')}>{L('M* Excitado', 'M* Excited')}</button><button onClick={() => { const atom = selected[0]; if (atom) commit({ ...drawing, atoms: drawing.atoms.map((a) => a.id === atom ? { ...a, radical: !a.radical } : a) }); }}>Radical •</button><button onClick={() => { const atom = selected[0]; if (atom) commit({ ...drawing, atoms: drawing.atoms.map((a) => a.id === atom ? { ...a, lonePair: !a.lonePair } : a) }); }}>{L('Par libre', 'Lone pair')}</button><button className={cipEnabled ? 'chosen' : ''} onClick={() => { const next = !cipEnabled; setCipEnabled(next); if (next && engineMolecule) setDrawing((d) => ({ ...d, atoms: applyCipLabels(engineMolecule, d.atoms) })); else if (!next) setDrawing((d) => ({ ...d, atoms: d.atoms.map((a) => ({ ...a, cip: undefined })) })); }}>CIP R/S</button></div>
        <ColorPickerRow lang={lang} label="Color" swatches={locColorSwatches} value={activeColor} onChange={(c) => { setActiveColor(c); applyColorToSelection(c); }} />
        <ColorPickerRow lang={lang} label="Halo D/A" swatches={locHaloSwatches} value={activeHalo} isHalo onChange={(h) => { setActiveHalo(h); applyHighlightToSelection(h); }} />
        {selectedExpandableAtom && <button className="expand-btn" onClick={expandSelectedGroup}>{L(`Expandir grupo ${selectedExpandableAtom.group.label}`, `Expand group ${selectedExpandableAtom.group.label}`)}</button>}<button className="delete-selected" onClick={removeSelection} disabled={!selected.length}>{t('deleteSelection')}</button></div>
        <div className="engine-note"><span className="engine-dot"/> {t('engineFoot')}</div>
      </aside>
    </div>
    {notice && <div className="toast"><span>✓</span> {notice}</div>}
    {textModal && <TextModal lang={lang} initial={textModal} swatches={locColorSwatches} isEdit={Boolean(textModal.noteId)} onClose={() => setTextModal(null)} onSave={(val) => {
      if (textModal.noteId) {
        commit({ ...drawing, notes: drawing.notes.map((n) => n.id === textModal.noteId ? { ...n, text: val.text, fontFamily: val.fontFamily, fontSize: val.fontSize, bold: val.bold, italic: val.italic, underline: val.underline, textAlign: val.textAlign, color: val.color || undefined } : n) });
        setNotice(L('Texto actualizado', 'Text updated'));
      } else {
        const created: Note = { id: id(), x: textModal.x, y: textModal.y, kind: 'text', text: val.text, fontFamily: val.fontFamily, fontSize: val.fontSize, bold: val.bold, italic: val.italic, underline: val.underline, textAlign: val.textAlign, color: val.color || undefined };
        commit({ ...drawing, notes: [...drawing.notes, created] });
        setSelected([created.id]);
        setTool('select');
      }
      setTextModal(null);
    }} />}
    {latexModal && <LatexModal lang={lang} initialTex={latexModal.tex} initialSize={latexModal.fontSize} initialColor={latexModal.color} swatches={locColorSwatches} isEdit={Boolean(latexModal.noteId)} onClose={() => setLatexModal(null)} onSave={(tex, fontSize, color) => {
      if (latexModal.noteId) {
        commit({ ...drawing, notes: drawing.notes.map((n) => n.id === latexModal.noteId ? { ...n, text: tex, fontSize, color: color || undefined } : n) });
        setNotice(L('Ecuación LaTeX actualizada', 'LaTeX equation updated'));
      } else {
        const created: Note = { id: id(), x: latexModal.x, y: latexModal.y, kind: 'latex', text: tex, fontSize, color: color || undefined };
        commit({ ...drawing, notes: [...drawing.notes, created] });
        setSelected([created.id]);
        setTool('select');
        setNotice(L('Ecuación LaTeX insertada (doble clic para editar)', 'LaTeX equation inserted (double-click to edit)'));
      }
      setLatexModal(null);
    }} />}
    {scaleDialogOpen && <div className="modal-backdrop" onClick={() => setScaleDialogOpen(false)}><div className="dialog" style={{ width: 'min(360px, 94vw)' }} onClick={(e) => e.stopPropagation()}><div className="dialog-head"><div><span className="eyebrow">{L('ESCALAR SELECCIÓN', 'SCALE SELECTION')}</span><h2>{L('Escala personalizada (%)', 'Custom scale (%)')}</h2></div><button onClick={() => setScaleDialogOpen(false)}>×</button></div>
      <label className="dialog-label">{L('Porcentaje de escala (ej. 50, 75, 125, 150, 200)', 'Scale percentage (e.g. 50, 75, 125, 150, 200)')}</label>
      <input className="text-input" type="number" min={10} max={500} step={5} value={scaleInput} onChange={(e) => setScaleInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { scaleSelectionByPercent(Number(scaleInput)); setScaleDialogOpen(false); } }} autoFocus/>
      <div className="custom-labels" style={{ marginTop: 10 }}>{[50, 75, 85, 115, 125, 150, 200].map((pct) => <button key={pct} onClick={() => { scaleSelectionByPercent(pct); setScaleDialogOpen(false); }}>{pct}%</button>)}</div>
      <div className="dialog-actions"><button className="outline-btn" onClick={() => setScaleDialogOpen(false)}>{L('Cancelar', 'Cancel')}</button><button className="primary-btn" onClick={() => { scaleSelectionByPercent(Number(scaleInput)); setScaleDialogOpen(false); }}>{L('Aplicar', 'Apply')}</button></div>
    </div></div>}
    {rotationDialog && <div className="modal-backdrop" onClick={() => setRotationDialog(null)}><div className="dialog" style={{ width: 'min(370px, 94vw)' }} onClick={(e) => e.stopPropagation()}><div className="dialog-head"><div><span className="eyebrow">{L('ÁNGULO PERSONALIZADO · TAB', 'CUSTOM ANGLE · TAB')}</span><h2>{rotationDialog === 'ring' ? L(`Ángulo de ${ringTemplate.name}`, `${trRingName(lang, ringTemplate.name)} angle`) : rotationDialog === 'mirror' ? L('Ángulo del plano espejo', 'Mirror plane angle') : rotationDialog === 'orbital' ? L('Ángulo del orbital', 'Orbital angle') : rotationDialog === 'arrow' ? L('Ángulo de la flecha', 'Arrow angle') : L('Rotar selección', 'Rotate selection')}</h2></div><button onClick={() => setRotationDialog(null)}>×</button></div>
      <label className="dialog-label">{rotationDialog === 'mirror' ? L('Ángulo en grados (90° = vertical, 0° = horizontal)', 'Angle in degrees (90° = vertical, 0° = horizontal)') : L('Ángulo en grados (ej. 15, 30, 45, −30, 90, 180)', 'Angle in degrees (e.g. 15, 30, 45, −30, 90, 180)')}</label>
      <input className="text-input" type="number" step="1" value={rotationInput} onChange={(e) => setRotationInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { const val = Number(rotationInput); if (Number.isFinite(val)) { if (rotationDialog === 'ring') setRingAngle(((val % 360) + 360) % 360); else if (rotationDialog === 'mirror') setMirrorAngle(((val % 180) + 180) % 180); else if (rotationDialog === 'orbital') setOrbitalAngle(((val % 360) + 360) % 360); else if (rotationDialog === 'arrow') setArrowAngle(((val % 360) + 360) % 360); else rotateSelectionByDegrees(val); } setRotationDialog(null); } }} autoFocus/>
      <div className="custom-labels" style={{ marginTop: 10 }}>{[0, 15, 30, 45, 60, 90, 120, 135, 180].map((deg) => <button key={deg} onClick={() => { if (rotationDialog === 'ring') setRingAngle(deg); else if (rotationDialog === 'mirror') setMirrorAngle(deg % 180); else if (rotationDialog === 'orbital') setOrbitalAngle(deg); else if (rotationDialog === 'arrow') setArrowAngle(deg); else rotateSelectionByDegrees(deg); setRotationDialog(null); }}>{rotationDialog === 'mirror' && deg === 90 ? '90° (Vertical)' : rotationDialog === 'mirror' && deg === 0 ? '0° (Horiz.)' : `${deg}°`}</button>)}</div>
      <div className="dialog-actions"><button className="outline-btn" onClick={() => setRotationDialog(null)}>{L('Cancelar', 'Cancel')}</button><button className="primary-btn" onClick={() => { const val = Number(rotationInput); if (Number.isFinite(val)) { if (rotationDialog === 'ring') setRingAngle(((val % 360) + 360) % 360); else if (rotationDialog === 'mirror') setMirrorAngle(((val % 180) + 180) % 180); else if (rotationDialog === 'orbital') setOrbitalAngle(((val % 360) + 360) % 360); else if (rotationDialog === 'arrow') setArrowAngle(((val % 360) + 360) % 360); else rotateSelectionByDegrees(val); } setRotationDialog(null); }}>{L('Aplicar', 'Apply')}</button></div>
    </div></div>}
    {quickImportOpen && <QuickImportModal lang={lang} hasExistingContent={drawing.atoms.length > 0 || drawing.notes.length > 0} onClose={() => setQuickImportOpen(false)} onImportQuery={handleSmartImportQuery} onImportFile={(f, mode) => openMolFile(f, mode)} />}
    {cheatsheetOpen && <div className="modal-backdrop" onClick={() => setCheatsheetOpen(false)}><div className="dialog cheatsheet-dialog" onClick={(e) => e.stopPropagation()}><div className="dialog-head"><div><span className="eyebrow">{L('MANUAL RÁPIDO · RADICRAFT', 'QUICK REFERENCE · RADICRAFT')}</span><h2>{L('Atajos de teclado y trucos', 'Keyboard shortcuts & tips')}</h2></div><button onClick={() => setCheatsheetOpen(false)}>×</button></div>
      <div className="cheatsheet-grid">
        <div className="cs-section">
          <h3>{L('Herramientas y dibujo', 'Tools & drawing')}</h3>
          <div className="cs-row"><span><kbd>V</kbd> / <kbd>Q</kbd> / <kbd>E</kbd></span><span>{L('Selección / Lazo / Borrador continuo', 'Select / Lasso / Continuous eraser')}</span></div>
          <div className="cs-row"><span><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd></span><span>{L('Enlace sencillo / doble / triple', 'Single / double / triple bond')}</span></div>
          <div className="cs-row"><span><kbd>W</kbd> / <kbd>D</kbd> / <kbd>U</kbd></span><span>{L('Cuña sólida / discontinua / ondulada', 'Solid / hashed / wavy wedge')}</span></div>
          <div className="cs-row"><span><kbd>A</kbd> · <kbd>6</kbd> <kbd>5</kbd> <kbd>4</kbd></span><span>{L('Benceno · Ciclohexano / 5 / 4', 'Benzene · Cyclohexane / 5 / 4')}</span></div>
          <div className="cs-row"><span><kbd>G</kbd> / <kbd>T</kbd></span><span>{L('Cadena 2 clics (F/R cis/trans) / Texto', '2-click chain (F/R cis/trans) / Text')}</span></div>
          <div className="cs-row"><span><kbd>R</kbd> / <kbd>[</kbd> <kbd>]</kbd></span><span>{L('Rotar anillo, flecha, ciclo, orbital o espejo (+30° · Shift 15°)', 'Rotate ring, arrow, cycle, orbital or mirror (+30° · Shift 15°)')}</span></div>
          <div className="cs-row"><span><kbd>F</kbd></span><span>{L('Invertir flecha catalítica (lado/curvatura) o cis/trans', 'Flip catalytic arrow side/curvature or chain cis/trans')}</span></div>
          <div className="cs-row"><span><kbd>Tab</kbd></span><span>{L('Ángulo personalizado (anillo, flecha, orbital, espejo o selección)', 'Custom angle dialog (ring, arrow, orbital, mirror or selection)')}</span></div>
        </div>
        <div className="cs-section">
          <h3>{L('Sobre átomo o enlace (Hover)', 'Hover atom or bond')}</h3>
          <div className="cs-row"><span><kbd>C</kbd> <kbd>N</kbd> <kbd>O</kbd> <kbd>F</kbd> <kbd>S</kbd> <kbd>P</kbd> <kbd>B</kbd> <kbd>I</kbd> <kbd>H</kbd></span><span>{L('Cambiar elemento sin salir de herramienta', 'Change element without switching tools')}</span></div>
          <div className="cs-row"><span><kbd>L</kbd> / <kbd>R</kbd></span><span>{L('Cloro (Cl) / Bromo (Br)', 'Chlorine (Cl) / Bromine (Br)')}</span></div>
          <div className="cs-row"><span><kbd>K</kbd></span><span>{L('Añadir carbonilo (=O)', 'Add carbonyl (=O)')}</span></div>
          <div className="cs-row"><span><kbd>+</kbd> / <kbd>-</kbd></span><span>{L('Carga +1 / −1', 'Charge +1 / −1')}</span></div>
          <div className="cs-row"><span><kbd>Enter</kbd> / {L('Doble clic', 'Double-click')}</span><span>{L('Escribir grupo libre (COOH, Boc, Ph…)', 'Type custom group (COOH, Boc, Ph…)')}</span></div>
          <div className="cs-row"><span><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> · <kbd>W</kbd> <kbd>D</kbd> <kbd>U</kbd></span><span>{L('Cambiar orden o cuña del enlace', 'Change bond order or stereo wedge')}</span></div>
          <div className="cs-row"><span><kbd>{L('Supr', 'Del')}</kbd></span><span>{L('Borrar elemento bajo el cursor', 'Delete element under cursor')}</span></div>
        </div>
        <div className="cs-section">
          <h3>{L('Edición, imanes y navegación', 'Editing, magnets & navigation')}</h3>
          <div className="cs-row"><span><kbd>Ctrl+Z</kbd> / <kbd>Ctrl+Y</kbd></span><span>{L('Deshacer / Rehacer', 'Undo / Redo')}</span></div>
          <div className="cs-row"><span><kbd>Ctrl+C</kbd> / <kbd>Ctrl+V</kbd></span><span>{L('Copiar / Pegar (o añadir SMILES/MOL)', 'Copy / Paste (or append SMILES/MOL)')}</span></div>
          <div className="cs-row"><span><kbd>Ctrl+D</kbd> / <kbd>Ctrl+A</kbd></span><span>{L('Duplicar / Seleccionar todo', 'Duplicate / Select all')}</span></div>
          <div className="cs-row"><span><kbd>Ctrl+Shift+K</kbd></span><span>{L('Limpiar / optimizar estructura 2D', 'Clean / optimize 2D structure')}</span></div>
          <div className="cs-row"><span><kbd>Alt</kbd> + {L('mover', 'move')}</span><span>{L('Desactivar imán (ciclos, orbitales, fusión)', 'Bypass magnetic snap (cycles, orbitals, fusion)')}</span></div>
          <div className="cs-row"><span><kbd>Space</kbd> + {L('arrastrar', 'drag')}</span><span>{L('Mover el lienzo (Pan) · Ctrl+0 centrar 100%', 'Pan canvas · Ctrl+0 reset 100%')}</span></div>
          <div className="cs-row"><span><kbd>Ctrl+,</kbd> / <kbd>Esc</kbd></span><span>{L('Opciones (temas/idioma) / Cancelar herramienta o 3D', 'Settings (themes/language) / Cancel tool or 3D')}</span></div>
          <div className="cs-row"><span>{L('Clic en número', 'Click any number')}</span><span>{L('Teclear valor exacto (px, %, °) · Esquinas escalan', 'Type exact value (px, %, °) · Corners resize')}</span></div>
        </div>
        <div className="cs-section">
          <h3>{L('Química computacional y flujo pro', 'Comp-chem & pro workflow')}</h3>
          <div className="cs-row"><span><kbd>Ctrl+K</kbd></span><span>{L('Importar Nombre, CAS, SMILES, InChI, PDB, CIF, CDXML', 'Import Name, CAS, SMILES, InChI, PDB, CIF, CDXML')}</span></div>
          <div className="cs-row"><span>{L('Arrastrar .log/.out', 'Drop .log/.out')}</span><span>{L('Analizar Gaussian/ORCA + espectros IR y UV-Vis SVG', 'Analyze Gaussian/ORCA + vector IR & UV-Vis spectra')}</span></div>
          <div className="cs-row"><span>{L('Ciclos catalíticos', 'Catalytic cycles')}</span><span>{L('Presets Suzuki y Heck + flechas divergente, convergente y E/S', 'Suzuki & Heck presets + divergent, convergent & in/out arrows')}</span></div>
          <div className="cs-row"><span>{L('Estereoquímica', 'Stereochemistry')}</span><span>{L('Espejo en 1 clic, CIP R/S y detector de isómeros (2 mol.)', '1-click mirror, CIP R/S & isomer detector (2 mols)')}</span></div>
          <div className="cs-row"><span>{L('Doble clic nota', 'Double-click note')}</span><span>{L('Editar flecha, orbital, texto enriquecido o LaTeX (\\ce{})', 'Edit arrow, orbital, rich text or LaTeX (\\ce{})')}</span></div>
          <div className="cs-row"><span><kbd>Ctrl+Shift+C</kbd></span><span>{L('Copiar PNG 600 DPI transparente', 'Copy transparent 600 DPI PNG')}</span></div>
          <div className="cs-row"><span>{L('Arrastrar imagen', 'Drop image')}</span><span>{L('Calco de fondo (no se exporta) · Doble clic pestaña renombra', 'Tracing overlay (not exported) · Double-click tab renames')}</span></div>
          <div className="cs-row"><span><kbd>?</kbd> / <kbd>F1</kbd></span><span>{L('Abrir / cerrar este manual', 'Toggle this guide')}</span></div>
        </div>
      </div>
      <div className="dialog-actions"><button className="primary-btn" onClick={() => setCheatsheetOpen(false)}>{L('Entendido', 'Got it')}</button></div>
    </div></div>}
    {compChemData && <CompChemModal lang={lang} atoms={compChemData.atoms} defaultCharge={compChemData.totalCharge} title={activeTab.name} onClose={() => setCompChemData(null)} onDownload={(filename, content) => { download(filename, content, 'text/plain'); setNotice(L(`Archivo ${filename} descargado`, `Downloaded ${filename}`)); }} onCopy={(content) => { navigator.clipboard?.writeText(content); setNotice(L('Input copiado al portapapeles', 'Input copied to clipboard')); }} />}
    {editingNote && <div className="modal-backdrop" onClick={() => setEditingNote(null)}><div className="dialog" onClick={(e) => e.stopPropagation()}><div className="dialog-head"><div><span className="eyebrow">{L('EDITAR ANOTACIÓN / FLECHA', 'EDIT ANNOTATION / ARROW')}</span><h2>{L('Propiedades del elemento', 'Element properties')}</h2></div><button onClick={() => setEditingNote(null)}>×</button></div>
      {['arrow', 'equilibrium', 'retro', 'hv_arrow', 'nonrad_arrow', 'dashed_arrow', 'curved', 'fishhook', 'arc_arrow', 'arc_converge', 'arc_inout'].includes(editingNote.kind) ? (
        <div className="note-edit-grid">
          <label>{L('Texto superior (reactivos / hν / ISC)', 'Top text (reagents / hν / ISC)')}<input className="text-input" value={editingNote.topText ?? ''} onChange={(e) => setEditingNote({ ...editingNote, topText: e.target.value })} placeholder={L('Ej. Pd(PPh3)4, K2CO3 o hν (365 nm)', 'e.g. Pd(PPh3)4, K2CO3 or hν (365 nm)')} autoFocus/></label>
          <label>{L('Texto inferior (disolvente / T / rendimiento)', 'Bottom text (solvent / T / yield)')}<input className="text-input" value={editingNote.bottomText ?? ''} onChange={(e) => setEditingNote({ ...editingNote, bottomText: e.target.value })} placeholder={L('Ej. THF/H2O, 80 °C, 12 h (92%)', 'e.g. THF/H2O, 80 °C, 12 h (92%)')}/></label>
          {editingNote.kind === 'arc_arrow' ? (
            <>
              <label>
                <span className="sp-label-row">{L('Radio del arco', 'Arc radius')} <EditableNumber lang={lang} value={editingNote.radius ?? 115} min={40} max={320} suffix=" px" onChange={(v) => setEditingNote({ ...editingNote, radius: v })} /></span>
                <input type="range" min={50} max={240} step={5} value={Math.min(240, Math.max(50, editingNote.radius ?? 115))} onChange={(e) => setEditingNote({ ...editingNote, radius: Number(e.target.value) })} />
              </label>
              <label>
                <span className="sp-label-row">{L('Amplitud del arco', 'Arc sweep')} <EditableNumber lang={lang} value={editingNote.sweepDeg ?? 75} min={15} max={300} suffix="°" onChange={(v) => setEditingNote({ ...editingNote, sweepDeg: v })} /></span>
                <input type="range" min={20} max={180} step={5} value={Math.min(180, Math.max(20, editingNote.sweepDeg ?? 75))} onChange={(e) => setEditingNote({ ...editingNote, sweepDeg: Number(e.target.value) })} />
              </label>
            </>
          ) : (
            <label>
              <span className="sp-label-row">{L('Largo', 'Length')} <EditableNumber lang={lang} value={editingNote.length ?? 92} min={30} max={360} suffix=" px" onChange={(v) => setEditingNote({ ...editingNote, length: v })} /></span>
              <input type="range" min={36} max={260} step={4} value={Math.min(260, Math.max(36, editingNote.length ?? 92))} onChange={(e) => setEditingNote({ ...editingNote, length: Number(e.target.value) })} />
            </label>
          )}
          {(editingNote.kind === 'arc_converge' || editingNote.kind === 'arc_inout' || editingNote.kind === 'arc_arrow') && (
            <label className="check-row" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
              <input type="checkbox" checked={Boolean(editingNote.flip)} onChange={(e) => setEditingNote({ ...editingNote, flip: e.target.checked })} />
              {L('Invertir lado (interior / exterior del ciclo)', 'Flip side (inner / outer side of cycle)')}
            </label>
          )}
          <label>
            <span className="sp-label-row">{L('Grosor (ancho)', 'Thickness (width)')} <EditableNumber lang={lang} value={editingNote.strokeWidth ?? 1.8} min={0.8} max={6} step={0.2} decimals={1} suffix=" px" onChange={(v) => setEditingNote({ ...editingNote, strokeWidth: v })} /></span>
            <input type="range" min={1} max={5} step={0.2} value={Math.min(5, Math.max(1, editingNote.strokeWidth ?? 1.8))} onChange={(e) => setEditingNote({ ...editingNote, strokeWidth: Number(e.target.value) })} />
          </label>
          <label>
            <span className="sp-label-row">{L('Ángulo', 'Angle')} <EditableNumber lang={lang} value={editingNote.angle ?? 0} min={-180} max={360} suffix="°" onChange={(v) => setEditingNote({ ...editingNote, angle: v })} /></span>
            <input type="range" min={-180} max={180} step={5} value={editingNote.angle ?? 0} onChange={(e) => setEditingNote({ ...editingNote, angle: Number(e.target.value) })} />
            <div className="gp-chips">{[0, 30, 45, 60, 90, 120, 180, -45, -90].map((deg) => <button key={deg} type="button" className={(editingNote.angle ?? 0) === deg ? 'active' : ''} onClick={() => setEditingNote({ ...editingNote, angle: deg })}>{deg}°</button>)}</div>
          </label>
        </div>
      ) : ORBITAL_KIND_SET.has(editingNote.kind) ? (
        <div className="note-edit-grid">
          <label>
            <span className="sp-label-row">{L('Tamaño', 'Size')} <EditableNumber lang={lang} value={editingNote.size ?? 28} min={3} max={120} suffix=" px" onChange={(v) => setEditingNote({ ...editingNote, size: v })} /></span>
            <input type="range" min={3} max={90} step={1} value={editingNote.size ?? 28} onChange={(e) => setEditingNote({ ...editingNote, size: Number(e.target.value) })} />
          </label>
          <label>
            <span className="sp-label-row">{L('Ángulo', 'Angle')} <EditableNumber lang={lang} value={editingNote.angle ?? 0} min={-180} max={360} suffix="°" onChange={(v) => setEditingNote({ ...editingNote, angle: v })} /></span>
            <input type="range" min={-180} max={180} step={5} value={editingNote.angle ?? 0} onChange={(e) => setEditingNote({ ...editingNote, angle: Number(e.target.value) })} />
            <div className="gp-chips">{[0, 30, 45, 60, 90, 120, 180, -45, -90].map((deg) => <button key={deg} type="button" className={(editingNote.angle ?? 0) === deg ? 'active' : ''} onClick={() => setEditingNote({ ...editingNote, angle: deg })}>{deg}°</button>)}</div>
          </label>
          {editingNote.kind !== 'lone_pair' && editingNote.kind !== 'radical' && (
            <label className="check-row" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
              <input type="checkbox" checked={Boolean(editingNote.showSigns)} onChange={(e) => setEditingNote({ ...editingNote, showSigns: e.target.checked })} />
              {L('Mostrar signos de fase (+ / −)', 'Show phase signs (+ / −)')}
            </label>
          )}
        </div>
      ) : editingNote.kind === 'highlight_box' ? (
        <div className="note-edit-grid">
          <label>{L('Etiqueta (p. ej. Donador / Aceptor / Cromóforo)', 'Label (e.g. Donor / Acceptor / Chromophore)')}<input className="text-input" value={editingNote.text ?? ''} onChange={(e) => setEditingNote({ ...editingNote, text: e.target.value })} autoFocus/></label>
          <div className="cc-inline-pair">
            <label>{L('Ancho (px)', 'Width (px)')}<input type="number" min={40} max={400} value={editingNote.width ?? 110} onChange={(e) => setEditingNote({ ...editingNote, width: Number(e.target.value) || 110 })}/></label>
            <label>{L('Alto (px)', 'Height (px)')}<input type="number" min={30} max={300} value={editingNote.height ?? 76} onChange={(e) => setEditingNote({ ...editingNote, height: Number(e.target.value) || 76 })}/></label>
          </div>
        </div>
      ) : (
        <div className="note-edit-grid">
          <label>{L('Texto', 'Text')}<input className="text-input" value={editingNote.text ?? ''} onChange={(e) => setEditingNote({ ...editingNote, text: e.target.value })} autoFocus/></label>
          <label>{L('Tamaño de fuente', 'Font size')}<input type="number" min={9} max={32} value={editingNote.fontSize ?? 14} onChange={(e) => setEditingNote({ ...editingNote, fontSize: Number(e.target.value) || 14 })}/></label>
        </div>
      )}
      <div style={{ marginTop: 10 }}><ColorPickerRow lang={lang} label="Color" swatches={locColorSwatches} value={editingNote.color ?? ''} onChange={(c) => setEditingNote({ ...editingNote, color: c || undefined })} /></div>
      <div className="dialog-actions"><button className="outline-btn" onClick={() => setEditingNote(null)}>{L('Cancelar', 'Cancel')}</button><button className="primary-btn" onClick={() => { commit({ ...drawing, notes: drawing.notes.map((n) => n.id === editingNote.id ? editingNote : n) }); setEditingNote(null); }}>{L('Guardar cambios', 'Save changes')}</button></div>
    </div></div>}
    {dialog && <div className="modal-backdrop" onClick={() => setDialog(null)}><div className="dialog" onClick={(e) => e.stopPropagation()}><div className="dialog-head"><div><span className="eyebrow">{dialog === 'name' ? 'PUBCHEM' : dialog === 'smiles' ? L('IMPORTAR ESTRUCTURA', 'IMPORT STRUCTURE') : L('ANOTACIÓN', 'ANNOTATION')}</span><h2>{dialog === 'name' ? L('Estructura desde nombre', 'Structure from name') : dialog === 'smiles' ? L('Añadir una molécula', 'Add a molecule') : L('Añadir texto', 'Add text')}</h2></div><button onClick={() => setDialog(null)}>×</button></div>{dialog === 'name' ? <><label className="dialog-label">{L('Nombre químico, IUPAC, español o común', 'Chemical, IUPAC, or common name')}</label><input className="text-input" value={dialogText} onChange={(e) => setDialogText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void importFromName(); }} placeholder="e.g. nifedipine, caffeine, aspirin, DMF, 2-methylphenol" autoFocus/></> : dialog === 'smiles' ? <><label className="dialog-label">{L('Pega una cadena SMILES o elige un archivo (.mol, .sdf, .cdxml, .xyz, .cif)', 'Paste a SMILES string or choose a file (.mol, .sdf, .cdxml, .xyz, .cif)')}</label><textarea rows={4} value={dialogText} onChange={(e) => setDialogText(e.target.value)} placeholder="c1ccccc1" autoFocus/><label className="file-drop"><Icon name="import"/> {L('Seleccionar archivo MOL / SDF / CDXML / XYZ / CIF', 'Select MOL / SDF / CDXML / XYZ / CIF file')}<input type="file" accept=".mol,.sdf,.cdxml,.xyz,.cif,.json" onChange={(e) => openMolFile(e.target.files?.[0])}/></label></> : <><label className="dialog-label">{L('Texto que aparecerá en el lienzo', 'Text to display on canvas')}</label><input className="text-input" value={dialogText} onChange={(e) => setDialogText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addTextNote(); }} placeholder={L('p. ej. disolvente, temperatura, hν, S₁…', 'e.g. solvent, temperature, hν, S₁…')} autoFocus/></>}<div className="dialog-actions"><button className="outline-btn" onClick={() => setDialog(null)}>{L('Cancelar', 'Cancel')}</button><button className="primary-btn" onClick={dialog === 'name' ? importFromName : dialog === 'smiles' ? parseSmiles : addTextNote}>{dialog === 'name' ? L('Buscar en PubChem', 'Search PubChem') : dialog === 'smiles' ? L('Importar estructura', 'Import structure') : L('Añadir texto', 'Add text')}</button></div></div></div>}
    {settingsOpen && (
      <SettingsModal
        lang={lang}
        onChangeLang={setLang}
        themeMode={themeMode}
        isDarkActive={dark}
        onChangeThemeMode={setThemeMode}
        customThemes={customThemes}
        onChangeCustomThemes={setCustomThemes}
        uiScale={uiScale}
        onChangeUiScale={setUiScale}
        panelOpen={panelOpen}
        onChangePanelOpen={setPanelOpen}
        documentStyle={documentStyle}
        documentPresets={documentPresets}
        canvasBgSwatches={locCanvasBgSwatches}
        isHexDark={isHexDark}
        onChangeDocumentStyle={(s) => setDocumentStyle(s)}
        gridMode={gridMode}
        onChangeGridMode={setGridMode}
        gridSnap={gridSnap}
        onChangeGridSnap={setGridSnap}
        gridScale={gridScale}
        onChangeGridScale={setGridScale}
        gridAngle={gridAngle}
        onChangeGridAngle={setGridAngle}
        smartGuidesEnabled={smartGuidesEnabled}
        onChangeSmartGuides={setSmartGuidesEnabled}
        cipEnabled={cipEnabled}
        onChangeCipEnabled={setCipEnabled}
        restoreSession={restoreSession}
        onChangeRestoreSession={setRestoreSession}
        autoLookupIupac={autoLookupIupac}
        onChangeAutoLookupIupac={setAutoLookupIupac}
        onExportSettings={() => {
          const payload = localStorage.getItem(USER_PREFS_KEY) ?? '{}';
          download('radicraft-opciones.json', payload, 'application/json');
          setNotice('Opciones exportadas a radicraft-opciones.json');
        }}
        onImportSettings={async (file) => {
          try {
            const p = JSON.parse(await file.text()) as Partial<StoredUserPrefs>;
            if (p.lang === 'es' || p.lang === 'en') setLang(p.lang);
            if (p.themeMode) setThemeMode(p.themeMode);
            if (p.customThemes) setCustomThemes({ dark: { ...(p.customThemes.dark ?? {}) }, light: { ...(p.customThemes.light ?? {}) } });
            if (typeof p.uiScale === 'number') setUiScale(p.uiScale);
            if (typeof p.panelOpen === 'boolean') setPanelOpen(p.panelOpen);
            if (typeof p.cipEnabled === 'boolean') setCipEnabled(p.cipEnabled);
            if (p.documentStyle) setDocumentStyle({ ...documentPresets[0], ...p.documentStyle });
            if (p.openSections) setOpenSections({ ...DEFAULT_OPEN_SECTIONS, ...p.openSections });
            if (p.gridMode) setGridMode(p.gridMode);
            if (typeof p.gridSnap === 'boolean') setGridSnap(p.gridSnap);
            if (typeof p.gridScale === 'number') setGridScale(p.gridScale);
            if (typeof p.gridAngle === 'number') setGridAngle(p.gridAngle);
            if (typeof p.smartGuidesEnabled === 'boolean') setSmartGuidesEnabled(p.smartGuidesEnabled);
            if (typeof p.restoreSession === 'boolean') setRestoreSession(p.restoreSession);
            if (typeof p.autoLookupIupac === 'boolean') setAutoLookupIupac(p.autoLookupIupac);
            setNotice('Preferencias importadas correctamente');
          } catch {
            setNotice('Archivo de opciones no válido');
          }
        }}
        onResetDefaults={() => {
          setLang('es');
          setThemeMode('system');
          setCustomThemes({ dark: {}, light: {} });
          setUiScale(100);
          setPanelOpen(true);
          setCipEnabled(false);
          setDocumentStyle(documentPresets[0]);
          setOpenSections(DEFAULT_OPEN_SECTIONS);
          setGridMode('dots');
          setGridSnap(true);
          setGridScale(100);
          setGridAngle(0);
          setSmartGuidesEnabled(true);
          setRestoreSession(true);
          setAutoLookupIupac(true);
          setNotice('Opciones restablecidas a valores de fábrica');
        }}
        onClose={() => setSettingsOpen(false)}
      />
    )}
    {calcBusy && (
      <div className="calc-busy-bar" role="status">
        <span className="calc-spinner" />
        <span>{calcBusy.label}</span>
        <button type="button" onClick={cancelConformerCalc} title={L('Cancelar cálculo (Esc o Ctrl+Z)', 'Cancel calculation (Esc or Ctrl+Z)')}>{L('Cancelar (Esc)', 'Cancel (Esc)')}</button>
      </div>
    )}
    {energyProfileOpen && (
      <EnergyProfileModal
        lang={lang}
        swatches={locColorSwatches}
        onInsert={insertEnergyProfile}
        onClose={() => setEnergyProfileOpen(false)}
      />
    )}
    {compChemResults && (
      <CompChemResultsModal
        lang={lang}
        analysis={compChemResults.analysis}
        filename={compChemResults.filename}
        onDownloadSvg={(fname, svgText) => { download(fname, svgText, 'image/svg+xml'); setNotice(L(`Espectro ${fname} descargado`, `Downloaded spectrum ${fname}`)); }}
        onCreateJablonski={(states) => {
          const baseX = 280, baseY = 380;
          const notes: Note[] = [
            { id: id(), x: baseX, y: baseY, kind: 'energy_level', length: 90, text: 'S₀ (0.00 eV)', color: '#334155' },
          ];
          const maxEv = Math.max(...states.map((s) => s.energyEv), 3);
          states.forEach((s, idx) => {
            const y = baseY - (s.energyEv / maxEv) * 190 - 30;
            notes.push({
              id: id(),
              x: baseX + (idx % 2 === 0 ? 0 : 120),
              y,
              kind: 'energy_level',
              length: 84,
              text: `${s.label} (${s.energyEv.toFixed(2)} eV · ${Math.round(s.nm)} nm)`,
              color: idx === 0 ? '#4f46e5' : '#ec4899',
            });
          });
          commit({ ...drawing, notes: [...drawing.notes, ...notes] });
          setCompChemResults(null);
          setNotice(L('Diagrama Jablonski generado desde TD-DFT', 'Jablonski diagram generated from TD-DFT'));
        }}
        onClose={() => setCompChemResults(null)}
      />
    )}
    {viewer3D && <Viewer3DModal lang={lang} atoms={viewer3D.atoms} totalCharge={viewer3D.totalCharge} title={activeTab.name} onClose={() => setViewer3D(null)} onOpenCompChem={() => { setCompChemData({ atoms: viewer3D.atoms, totalCharge: viewer3D.totalCharge }); setViewer3D(null); }} onDownloadXyz={() => { download(`${activeTab.name.toLowerCase().replace(/\s+/g, '_')}.xyz`, viewer3D.xyzText, 'chemical/x-xyz'); setNotice(L('Archivo .xyz descargado', 'Downloaded .xyz file')); }} onDownloadZmat={(zmatText) => { download(`${activeTab.name.toLowerCase().replace(/\s+/g, '_')}.zmat`, zmatText, 'text/plain'); setNotice(L('Archivo .zmat descargado', 'Downloaded .zmat file')); }} onCopyZmat={(zmatText) => { navigator.clipboard?.writeText(zmatText); setNotice(L('Z-Matrix copiada al portapapeles', 'Z-Matrix copied to clipboard')); }} onDownloadGaussian={(comText) => { download(`${activeTab.name.toLowerCase().replace(/\s+/g, '_')}.com`, comText, 'text/plain'); setNotice(L('Archivo Gaussian .com descargado', 'Downloaded Gaussian .com file')); }} />}
  </main>;
}
