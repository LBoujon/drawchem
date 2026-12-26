import { useState } from 'react';
import type { AppLang } from './i18n';

type Props = {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  decimals?: number;
  lang?: AppLang;
  onChange: (next: number) => void;
};

export function EditableNumber({ value, min = 0, max = 999, step = 1, suffix = '', decimals = 0, lang = 'es', onChange }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const start = () => {
    setDraft(decimals > 0 ? value.toFixed(decimals) : String(Math.round(value)));
    setEditing(true);
  };

  const commit = () => {
    const parsed = parseFloat(draft.replace(',', '.'));
    if (Number.isFinite(parsed)) {
      const clamped = Math.max(min, Math.min(max, parsed));
      onChange(decimals > 0 ? Number(clamped.toFixed(decimals)) : Math.round(clamped));
    }
    setEditing(false);
  };

  if (editing) {
    return (
      <input
        type="number"
        className="editable-num-input"
        value={draft}
        min={min}
        max={max}
        step={step}
        autoFocus
        onFocus={(e) => e.currentTarget.select()}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); commit(); }
          if (e.key === 'Escape') { e.preventDefault(); setEditing(false); }
        }}
      />
    );
  }

  return (
    <button
      type="button"
      className="editable-num-btn"
      title={lang === 'en' ? 'Click to type an exact value' : 'Clic para teclear un valor exacto'}
      onClick={(e) => { e.stopPropagation(); start(); }}
    >
      {decimals > 0 ? value.toFixed(decimals) : Math.round(value)}{suffix}
    </button>
  );
}
