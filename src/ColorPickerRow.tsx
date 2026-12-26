import { useEffect, useState } from 'react';
import type { AppLang } from './i18n';

type Swatch = { label: string; value: string };

type Props = {
  label: string;
  swatches: Swatch[];
  value: string;
  isHalo?: boolean;
  lang?: AppLang;
  onChange: (hex: string) => void;
};

const HEX_RE = /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/;

export function ColorPickerRow({ label, swatches, value, isHalo, lang = 'es', onChange }: Props) {
  const [hexDraft, setHexDraft] = useState(value || '#4f46e5');

  useEffect(() => {
    if (value) setHexDraft(value);
  }, [value]);

  const pickerVal = HEX_RE.test(value) ? (value.length === 4 ? `#${value[1]}${value[1]}${value[2]}${value[2]}${value[3]}${value[3]}` : value) : '#4f46e5';

  return (
    <div className="color-picker-block">
      <div className="swatch-row">
        <span>{label}</span>
        <div className="swatches">
          {swatches.map((sw) => (
            <button
              key={sw.label}
              type="button"
              title={sw.label}
              className={`swatch-dot ${isHalo ? 'halo-dot' : ''} ${!sw.value ? 'empty-swatch' : ''}`}
              style={{
                background: sw.value || 'transparent',
                outline: value === sw.value && sw.value ? '2px solid #5d6ee5' : 'none',
              }}
              onClick={() => onChange(sw.value)}
            >
              {!sw.value && '×'}
            </button>
          ))}
          <label className="spectrum-trigger" title={lang === 'en' ? 'Pick color from spectrum' : 'Elegir color en espectro'}>
            <input
              type="color"
              value={pickerVal}
              onChange={(e) => {
                setHexDraft(e.target.value);
                onChange(e.target.value);
              }}
            />
          </label>
        </div>
      </div>
      <div className="hex-row">
        <span>Hex</span>
        <input
          type="text"
          className="hex-input"
          value={hexDraft}
          maxLength={7}
          placeholder="#4f46e5"
          onChange={(e) => {
            const raw = e.target.value.trim();
            const normalized = raw && !raw.startsWith('#') ? `#${raw}` : raw;
            setHexDraft(normalized);
            if (HEX_RE.test(normalized)) onChange(normalized);
          }}
        />
        <button
          type="button"
          className="hex-apply"
          onClick={() => {
            const normalized = hexDraft.startsWith('#') ? hexDraft : `#${hexDraft}`;
            if (HEX_RE.test(normalized)) onChange(normalized);
          }}
        >
          {lang === 'en' ? 'Apply' : 'Aplicar'}
        </button>
      </div>
    </div>
  );
}
