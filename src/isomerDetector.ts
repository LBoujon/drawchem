import * as OCL from 'openchemlib';
import { type Drawing, expandSuperatomsForEngine } from './chemUtils';

export type IsomerRelation = {
  kind: 'identical' | 'enantiomers' | 'diastereomers' | 'constitutional' | 'different';
  label: string;
  detail: string;
  badgeColor: string;
};

function drawingToMolfile(d: Drawing): string {
  const expanded = expandSuperatomsForEngine(d);
  const atomIndex = new Map(expanded.atoms.map((a, i) => [a.id, i + 1]));
  const lines = [
    'Radicraft',
    '  Radicraft Isomer Detector',
    '',
    `${String(expanded.atoms.length).padStart(3)}${String(expanded.bonds.length).padStart(3)}  0  0  0  0            999 V2000`,
  ];
  expanded.atoms.forEach((a) => {
    const safeEl = a.element.slice(0, 3);
    lines.push(`${(a.x / 40).toFixed(4).padStart(10)}${(-a.y / 40).toFixed(4).padStart(10)}${'0.0000'.padStart(10)} ${safeEl.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`);
  });
  const orders: Record<string, number> = { single: 1, double: 2, triple: 3, aromatic: 4, wedge: 1, hash: 1, wavy: 1 };
  const stereoMap: Record<string, number> = { wedge: 1, hash: 6, wavy: 4 };
  expanded.bonds.forEach((b) => {
    const ord = orders[b.kind] ?? 1;
    const stereo = stereoMap[b.kind] ?? 0;
    lines.push(
      `${String(atomIndex.get(b.a) ?? 1).padStart(3)}${String(atomIndex.get(b.b) ?? 1).padStart(3)}${String(ord).padStart(3)}${String(stereo).padStart(3)}  0  0  0`,
    );
  });
  const charged = expanded.atoms.filter((a) => a.charge && a.charge !== 0);
  for (let i = 0; i < charged.length; i += 8) {
    const chunk = charged.slice(i, i + 8);
    const pairs = chunk.map((a) => `${String(atomIndex.get(a.id) ?? 1).padStart(4)}${String(a.charge).padStart(4)}`).join('');
    lines.push(`M  CHG${String(chunk.length).padStart(3)}${pairs}`);
  }
  return `${lines.join('\n')}\nM  END\n`;
}

function mirrorDrawingInPlane(d: Drawing): Drawing {
  // Reflect X coordinates while preserving wedge/hash => true 3D mirror image (enantiomer)
  return {
    ...d,
    atoms: d.atoms.map((a) => ({ ...a, x: -a.x })),
  };
}

function stripStereo(mol: any): string {
  try {
    const copy = mol.getCompactCopy ? mol.getCompactCopy() : mol;
    if (typeof copy.stripStereoInformation === 'function') copy.stripStereoInformation();
    return copy.getIDCode?.() ?? '';
  } catch {
    return '';
  }
}

export function detectIsomerRelation(molA: Drawing, molB: Drawing, lang: 'es' | 'en' = 'es'): IsomerRelation | null {
  if (!molA.atoms.length || !molB.atoms.length) return null;
  const en = lang === 'en';
  try {
    const oclAny = OCL as unknown as { Molecule: { fromMolfile: (m: string) => any } };
    const mA = oclAny.Molecule.fromMolfile(drawingToMolfile(molA));
    const mB = oclAny.Molecule.fromMolfile(drawingToMolfile(molB));
    const mAMirror = oclAny.Molecule.fromMolfile(drawingToMolfile(mirrorDrawingInPlane(molA)));

    const fA = String(mA.getMolecularFormula?.()?.formula ?? '');
    const fB = String(mB.getMolecularFormula?.()?.formula ?? '');
    if (fA && fB && fA !== fB) {
      return {
        kind: 'different',
        label: en ? 'Different compounds' : 'Compuestos diferentes',
        detail: en ? `Different molecular formula (${fA} vs ${fB}).` : `Distinta fórmula molecular (${fA} vs ${fB}).`,
        badgeColor: '#64748b',
      };
    }

    const idA = mA.getIDCode?.() ?? '';
    const idB = mB.getIDCode?.() ?? '';
    const idAMirror = mAMirror.getIDCode?.() ?? '';

    if (idA && idB && idA === idB) {
      return {
        kind: 'identical',
        label: en ? 'Identical (Homomers)' : 'Idénticas (Homómeros)',
        detail: en ? 'Same connectivity and spatial configuration (superimposable).' : 'Misma conectividad y misma configuración espacial (superponibles).',
        badgeColor: '#10b981',
      };
    }

    const flatA = stripStereo(mA);
    const flatB = stripStereo(mB);
    if (flatA && flatB && flatA !== flatB) {
      return {
        kind: 'constitutional',
        label: en ? 'Constitutional isomers' : 'Isómeros constitucionales',
        detail: en ? `Same formula (${fA}) with different atom connectivity.` : `Misma fórmula (${fA}) pero distinta conectividad entre átomos.`,
        badgeColor: '#f59e0b',
      };
    }

    if (idAMirror && idB && idAMirror === idB) {
      return {
        kind: 'enantiomers',
        label: en ? 'Enantiomers' : 'Enantiómeros',
        detail: en ? 'Non-superimposable mirror images (all stereocenters inverted).' : 'Imágenes especulares no superponibles (todos los centros quirales invertidos).',
        badgeColor: '#6366f1',
      };
    }

    return {
      kind: 'diastereomers',
      label: en ? 'Diastereomers' : 'Diastereómeros',
      detail: en ? 'Same connectivity; stereoisomers that are NOT mirror images.' : 'Misma conectividad, estereoisómeros que NO son imágenes especulares entre sí.',
      badgeColor: '#ec4899',
    };
  } catch {
    return null;
  }
}
