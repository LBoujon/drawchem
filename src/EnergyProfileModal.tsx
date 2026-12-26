import { useState } from 'react';
import { ColorPickerRow } from './ColorPickerRow';
import { EditableNumber } from './EditableNumber';
import { type AppLang, bi } from './i18n';

export type EnergyStatePoint = {
  id: string;
  label: string;
  energy: number;
  isTS?: boolean;
};

type Props = {
  lang?: AppLang;
  swatches: Array<{ label: string; value: string }>;
  onInsert: (states: EnergyStatePoint[], unit: string, color: string) => void;
  onClose: () => void;
};

function makeDefaultStates(lang: AppLang): EnergyStatePoint[] {
  return [
    { id: 's1', label: bi(lang, 'Reactivos', 'Reactants'), energy: 0.0, isTS: false },
    { id: 's2', label: 'TS1‡', energy: 18.4, isTS: true },
    { id: 's3', label: 'Int', energy: -3.2, isTS: false },
    { id: 's4', label: 'TS2‡', energy: 9.6, isTS: true },
    { id: 's5', label: bi(lang, 'Productos', 'Products'), energy: -14.8, isTS: false },
  ];
}

export function EnergyProfileModal({ lang = 'es', swatches, onInsert, onClose }: Props) {
  const [states, setStates] = useState<EnergyStatePoint[]>(() => makeDefaultStates(lang));
  const [unit, setUnit] = useState<'kcal/mol' | 'kJ/mol' | 'eV'>('kcal/mol');
  const [color, setColor] = useState('#4f46e5');

  const addState = () => {
    setStates((prev) => [
      ...prev,
      { id: `s${Date.now()}`, label: bi(lang, `Estado ${prev.length + 1}`, `State ${prev.length + 1}`), energy: 0, isTS: false },
    ]);
  };

  const updateState = (idx: number, patch: Partial<EnergyStatePoint>) => {
    setStates((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const removeState = (idx: number) => {
    setStates((prev) => (prev.length > 2 ? prev.filter((_, i) => i !== idx) : prev));
  };

  // Live SVG preview geometry
  const W = 480;
  const H = 170;
  const padX = 44;
  const padY = 30;
  const energies = states.map((s) => s.energy);
  const minE = Math.min(...energies, 0);
  const maxE = Math.max(...energies, 1);
  const spanE = Math.max(1, maxE - minE);
  const mapY = (e: number) => H - padY - ((e - minE) / spanE) * (H - padY * 2);
  const stepX = (W - padX * 2) / Math.max(1, states.length - 1);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="dialog energy-profile-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-head">
          <div>
            <span className="eyebrow">{bi(lang, 'COORDENADA DE REACCIÓN · VECTORIAL', 'REACTION COORDINATE · VECTOR')}</span>
            <h2>{bi(lang, 'Generador de Perfil de Energía', 'Energy Profile Generator')}</h2>
          </div>
          <button onClick={onClose} title={bi(lang, 'Cerrar', 'Close')}>×</button>
        </div>

        <div className="ep-preview">
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="170">
            <line x1="22" y1={H - 18} x2={W - 14} y2={H - 18} stroke="currentColor" strokeOpacity="0.25" strokeWidth="1.2" />
            <line x1="22" y1="14" x2="22" y2={H - 18} stroke="currentColor" strokeOpacity="0.25" strokeWidth="1.2" />
            <text x="12" y={H / 2} transform={`rotate(-90 12 ${H / 2})`} textAnchor="middle" fontSize="9" fill="currentColor" opacity="0.6">ΔG ({unit})</text>
            {states.map((st, idx) => {
              const cx = padX + idx * stepX;
              const cy = mapY(st.energy);
              const next = states[idx + 1];
              const barHalf = 18;
              return (
                <g key={st.id}>
                  {next && (() => {
                    const nx = padX + (idx + 1) * stepX;
                    const ny = mapY(next.energy);
                    const x1 = cx + barHalf;
                    const x2 = nx - barHalf;
                    const mx = (x1 + x2) / 2;
                    return (
                      <path
                        d={`M${x1} ${cy} C${mx} ${cy} ${mx} ${ny} ${x2} ${ny}`}
                        fill="none"
                        stroke={color || '#4f46e5'}
                        strokeWidth="1.5"
                        strokeDasharray="4 3"
                        opacity="0.7"
                      />
                    );
                  })()}
                  <line
                    x1={cx - barHalf}
                    y1={cy}
                    x2={cx + barHalf}
                    y2={cy}
                    stroke={color || '#4f46e5'}
                    strokeWidth={st.isTS ? '2.4' : '3.2'}
                    strokeDasharray={st.isTS ? '4 2' : undefined}
                    strokeLinecap="round"
                  />
                  <text x={cx} y={cy - 8} textAnchor="middle" fontSize="9.5" fontWeight="700" fill={color || '#4f46e5'}>
                    {st.energy > 0 ? `+${st.energy.toFixed(1)}` : st.energy.toFixed(1)}
                  </text>
                  <text x={cx} y={cy + 14} textAnchor="middle" fontSize="9.5" fontWeight="600" fill="currentColor">
                    {st.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="ep-controls">
          <div className="settings-row-between">
            <span>{bi(lang, 'Unidad de energía', 'Energy unit')}</span>
            <div className="gp-chips">
              {(['kcal/mol', 'kJ/mol', 'eV'] as const).map((u) => (
                <button key={u} type="button" className={unit === u ? 'active' : ''} onClick={() => setUnit(u)}>{u}</button>
              ))}
            </div>
          </div>

          <div className="ep-rows">
            {states.map((st, idx) => (
              <div key={st.id} className="ep-row">
                <input
                  className="text-input"
                  value={st.label}
                  onChange={(e) => updateState(idx, { label: e.target.value })}
                  placeholder={bi(lang, 'Etiqueta (ej. TS1‡)', 'Label (e.g. TS1‡)')}
                />
                <EditableNumber
                  lang={lang}
                  value={st.energy}
                  min={-500}
                  max={500}
                  step={0.1}
                  decimals={1}
                  suffix={` ${unit}`}
                  onChange={(v) => updateState(idx, { energy: v })}
                />
                <label className="ep-ts-check" title={bi(lang, 'Marcar como estado de transición (TS‡)', 'Mark as transition state (TS‡)')}>
                  <input type="checkbox" checked={Boolean(st.isTS)} onChange={(e) => updateState(idx, { isTS: e.target.checked })} />
                  TS‡
                </label>
                <button type="button" className="ep-del" onClick={() => removeState(idx)} disabled={states.length <= 2} title={bi(lang, 'Eliminar estado', 'Remove state')}>×</button>
              </div>
            ))}
          </div>

          <button type="button" className="outline-btn" style={{ height: 30 }} onClick={addState}>{bi(lang, '+ Añadir estado / barrera', '+ Add state / barrier')}</button>
          <ColorPickerRow lang={lang} label={bi(lang, 'Color del perfil', 'Profile color')} swatches={swatches} value={color} onChange={(c) => setColor(c || '#4f46e5')} />
        </div>

        <div className="dialog-actions">
          <button type="button" className="outline-btn" onClick={onClose}>{bi(lang, 'Cancelar', 'Cancel')}</button>
          <button type="button" className="primary-btn" onClick={() => onInsert(states, unit, color)}>{bi(lang, 'Insertar perfil en el lienzo', 'Insert profile on canvas')}</button>
        </div>
      </div>
    </div>
  );
}
