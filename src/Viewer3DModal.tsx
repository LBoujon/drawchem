import { useEffect, useMemo, useRef, useState } from 'react';
import { Atom3D, COVALENT_RADII, CPK_COLORS, buildGaussianCom, buildZMatrix } from './chemUtils';
import { type AppLang, bi } from './i18n';

type Props = {
  lang?: AppLang;
  atoms: Atom3D[];
  totalCharge: number;
  title: string;
  onClose: () => void;
  onDownloadXyz: () => void;
  onDownloadZmat?: (zmatText: string) => void;
  onCopyZmat?: (zmatText: string) => void;
  onDownloadGaussian: (comText: string) => void;
  onOpenCompChem?: () => void;
};

export function Viewer3DModal({ lang = 'es', atoms, totalCharge, title, onClose, onDownloadXyz, onDownloadZmat, onCopyZmat, onDownloadGaussian, onOpenCompChem }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [viewMode, setViewMode] = useState<'3d' | 'zmat'>('3d');
  const [rot, setRot] = useState({ x: 0.35, y: 0.55 });
  const [zoom, setZoom] = useState(1);
  const [picked, setPicked] = useState<number[]>([]);
  const dragging = useRef<{ x: number; y: number } | null>(null);
  const moved = useRef(false);
  const zmatText = useMemo(() => buildZMatrix(atoms), [atoms]);

  const centered = useMemo(() => {
    if (!atoms.length) return [];
    const cx = atoms.reduce((s, a) => s + a.x, 0) / atoms.length;
    const cy = atoms.reduce((s, a) => s + a.y, 0) / atoms.length;
    const cz = atoms.reduce((s, a) => s + a.z, 0) / atoms.length;
    return atoms.map((a) => ({ ...a, x: a.x - cx, y: a.y - cy, z: a.z - cz }));
  }, [atoms]);

  const bonds = useMemo(() => {
    const list: Array<[number, number]> = [];
    for (let i = 0; i < centered.length; i += 1) {
      for (let j = i + 1; j < centered.length; j += 1) {
        const a = centered[i], b = centered[j];
        const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
        const rSum = (COVALENT_RADII[a.element] ?? 0.77) + (COVALENT_RADII[b.element] ?? 0.77);
        if (d > 0.35 && d <= rSum + 0.42) list.push([i, j]);
      }
    }
    return list;
  }, [centered]);

  const projected = useMemo(() => {
    const W = 540, H = 360;
    const maxR = Math.max(2.2, ...centered.map((a) => Math.hypot(a.x, a.y, a.z)));
    const scale = ((Math.min(W, H) * 0.36) / maxR) * zoom;
    const cosX = Math.cos(rot.x), sinX = Math.sin(rot.x);
    const cosY = Math.cos(rot.y), sinY = Math.sin(rot.y);
    return centered.map((a, idx) => {
      const x1 = a.x * cosY + a.z * sinY;
      const z1 = -a.x * sinY + a.z * cosY;
      const y2 = a.y * cosX - z1 * sinX;
      const z2 = a.y * sinX + z1 * cosX;
      const persp = 14 / (14 - z2 * 0.45);
      return {
        idx,
        element: a.element,
        sx: W / 2 + x1 * scale * persp,
        sy: H / 2 - y2 * scale * persp,
        z: z2,
        r: Math.max(5, (a.element === 'H' ? 7 : 12) * Math.sqrt(zoom) * persp),
      };
    });
  }, [centered, rot, zoom]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#141720';
    ctx.fillRect(0, 0, W, H);

    const byIdx = new Map(projected.map((p) => [p.idx, p]));
    type DrawItem = { z: number; draw: () => void };
    const queue: DrawItem[] = [];

    for (const [i, j] of bonds) {
      const a = byIdx.get(i), b = byIdx.get(j);
      if (!a || !b) continue;
      queue.push({
        z: (a.z + b.z) / 2 - 0.05,
        draw: () => {
          ctx.beginPath();
          ctx.moveTo(a.sx, a.sy);
          ctx.lineTo(b.sx, b.sy);
          ctx.strokeStyle = '#9aa4b8';
          ctx.lineWidth = Math.max(2, 3.6 * Math.sqrt(zoom));
          ctx.lineCap = 'round';
          ctx.stroke();
        },
      });
    }

    for (const p of projected) {
      queue.push({
        z: p.z,
        draw: () => {
          const base = CPK_COLORS[p.element] ?? '#8b95a5';
          const grad = ctx.createRadialGradient(p.sx - p.r * 0.3, p.sy - p.r * 0.35, p.r * 0.1, p.sx, p.sy, p.r);
          grad.addColorStop(0, '#ffffff');
          grad.addColorStop(0.35, base);
          grad.addColorStop(1, '#0c0e14');
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, p.r, 0, Math.PI * 2);
          ctx.fillStyle = grad;
          ctx.fill();
          if (picked.includes(p.idx)) {
            ctx.strokeStyle = '#ffd166';
            ctx.lineWidth = 2.5;
            ctx.stroke();
          }
        },
      });
    }

    queue.sort((a, b) => a.z - b.z);
    queue.forEach((item) => item.draw());
  }, [projected, bonds, zoom, picked]);

  const measurement = useMemo(() => {
    if (picked.length === 2) {
      const a = atoms[picked[0]], b = atoms[picked[1]];
      if (!a || !b) return '';
      const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      return `${bi(lang, 'Distancia', 'Distance')} ${a.element}${picked[0] + 1}–${b.element}${picked[1] + 1}: ${d.toFixed(3)} Å`;
    }
    if (picked.length === 3) {
      const a = atoms[picked[0]], b = atoms[picked[1]], c = atoms[picked[2]];
      if (!a || !b || !c) return '';
      const v1 = [a.x - b.x, a.y - b.y, a.z - b.z];
      const v2 = [c.x - b.x, c.y - b.y, c.z - b.z];
      const dot = v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2];
      const n1 = Math.hypot(...v1) || 1, n2 = Math.hypot(...v2) || 1;
      const ang = (Math.acos(Math.max(-1, Math.min(1, dot / (n1 * n2)))) * 180) / Math.PI;
      return `${bi(lang, 'Ángulo', 'Angle')} ${a.element}${picked[0] + 1}–${b.element}${picked[1] + 1}–${c.element}${picked[2] + 1}: ${ang.toFixed(1)}°`;
    }
    return bi(lang, 'Arrastra para rotar · Rueda para zoom · Clic en 2–3 átomos para medir', 'Drag to rotate · Scroll to zoom · Click 2–3 atoms to measure');
  }, [picked, atoms, lang]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="dialog viewer-3d-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-head">
          <div>
            <span className="eyebrow">{bi(lang, 'CONFORMERO 3D · MMFF94', '3D CONFORMER · MMFF94')}</span>
            <h2>{bi(lang, `Vista previa 3D (${atoms.length} átomos)`, `3D Preview (${atoms.length} atoms)`)}</h2>
          </div>
          <button onClick={onClose}>×</button>
        </div>
        <div className="cc-tabs" style={{ marginBottom: 10 }}>
          <button className={viewMode === '3d' ? 'active' : ''} onClick={() => setViewMode('3d')}>{bi(lang, 'Vista 3D interactiva', 'Interactive 3D view')}</button>
          <button className={viewMode === 'zmat' ? 'active' : ''} onClick={() => setViewMode('zmat')}>{bi(lang, 'Z-Matrix (coordenadas internas)', 'Z-Matrix (internal coordinates)')}</button>
        </div>
        {viewMode === '3d' ? (
          <>
            <canvas
              ref={canvasRef}
              width={540}
              height={360}
              className="viewer-3d-canvas"
              onPointerDown={(e) => {
                dragging.current = { x: e.clientX, y: e.clientY };
                moved.current = false;
                e.currentTarget.setPointerCapture?.(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (!dragging.current) return;
                const dx = e.clientX - dragging.current.x;
                const dy = e.clientY - dragging.current.y;
                if (Math.hypot(dx, dy) > 3) moved.current = true;
                setRot((r) => ({ x: r.x + dy * 0.01, y: r.y + dx * 0.01 }));
                dragging.current = { x: e.clientX, y: e.clientY };
              }}
              onPointerUp={(e) => {
                const wasClick = !moved.current;
                dragging.current = null;
                if (wasClick) {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const x = ((e.clientX - rect.left) / rect.width) * 540;
                  const y = ((e.clientY - rect.top) / rect.height) * 360;
                  const hit = [...projected].sort((a, b) => b.z - a.z).find((p) => Math.hypot(p.sx - x, p.sy - y) <= p.r + 4);
                  if (hit) setPicked((prev) => prev.length >= 3 ? [hit.idx] : [...prev, hit.idx]);
                  else setPicked([]);
                }
              }}
              onWheel={(e) => {
                e.preventDefault();
                setZoom((z) => Math.max(0.4, Math.min(2.6, z + (e.deltaY < 0 ? 0.12 : -0.12))));
              }}
            />
            <div className="viewer-3d-measure">{measurement}</div>
          </>
        ) : (
          <textarea className="cc-preview" rows={14} value={zmatText} readOnly spellCheck={false} />
        )}
        <div className="dialog-actions">
          {viewMode === '3d' ? (
            <button className="outline-btn" onClick={() => { setRot({ x: 0.35, y: 0.55 }); setZoom(1); setPicked([]); }}>{bi(lang, 'Reset vista', 'Reset view')}</button>
          ) : (
            onCopyZmat && <button className="outline-btn" onClick={() => onCopyZmat(zmatText)}>{bi(lang, 'Copiar Z-Matrix', 'Copy Z-Matrix')}</button>
          )}
          {onOpenCompChem ? (
            <button className="outline-btn" onClick={onOpenCompChem}>Gaussian / ORCA…</button>
          ) : (
            <button className="outline-btn" onClick={() => onDownloadGaussian(buildGaussianCom(atoms, totalCharge, title))}>{bi(lang, 'Descargar .com', 'Download .com')}</button>
          )}
          {onDownloadZmat && <button className="outline-btn" onClick={() => onDownloadZmat(zmatText)}>{bi(lang, 'Descargar .zmat', 'Download .zmat')}</button>}
          <button className="primary-btn" onClick={onDownloadXyz}>{bi(lang, 'Descargar .xyz', 'Download .xyz')}</button>
        </div>
      </div>
    </div>
  );
}
