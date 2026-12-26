import { useRef, useState, type ReactNode } from 'react';
import { ColorPickerRow } from './ColorPickerRow';
import { EditableNumber } from './EditableNumber';
import { type AppLang, bi } from './i18n';

export type RichTextStyle = {
  text: string;
  fontFamily: string;
  fontSize: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  textAlign: 'start' | 'middle' | 'end';
  color: string;
};

type Swatch = { label: string; value: string };

type Props = {
  lang?: AppLang;
  initial: RichTextStyle;
  swatches: Swatch[];
  isEdit: boolean;
  onClose: () => void;
  onSave: (value: RichTextStyle) => void;
};

const FONT_OPTIONS = [
  { labelEs: 'Arial / Helvetica (ACS)', labelEn: 'Arial / Helvetica (ACS)', value: 'Arial, Helvetica, sans-serif' },
  { labelEs: 'Times New Roman (Serif)', labelEn: 'Times New Roman (Serif)', value: 'Times New Roman, Georgia, serif' },
  { labelEs: 'DM Sans (Moderna)', labelEn: 'DM Sans (Modern)', value: "'DM Sans', Inter, sans-serif" },
  { labelEs: 'Inter', labelEn: 'Inter', value: 'Inter, Arial, sans-serif' },
  { labelEs: 'Monoespaciada (Código)', labelEn: 'Monospace (Code)', value: 'ui-monospace, SFMono-Regular, Consolas, monospace' },
];

const QUICK_SYMBOLS = ['°C', 'Δ', 'hν', '→', '⇄', '±', 'μ', 'λ', '‡', '·', 'α', 'β'];

/**
 * Parses text supporting `_{sub}`, `^{sup}`, `_x`, `^x` (and preserves Unicode
 * subscripts/superscripts) into SVG <tspan> segments for crisp vector rendering.
 */
export function renderRichTextSpans(raw: string): ReactNode {
  if (!raw) return null;
  const tokens: Array<{ kind: 'normal' | 'sub' | 'sup'; text: string }> = [];
  const regex = /_\{([^}]+)\}|\^\{([^}]+)\}|_([A-Za-z0-9+\-−])|\^([A-Za-z0-9+\-−‡*°])/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(raw)) !== null) {
    if (m.index > last) tokens.push({ kind: 'normal', text: raw.slice(last, m.index) });
    if (m[1] !== undefined) tokens.push({ kind: 'sub', text: m[1] });
    else if (m[2] !== undefined) tokens.push({ kind: 'sup', text: m[2] });
    else if (m[3] !== undefined) tokens.push({ kind: 'sub', text: m[3] });
    else if (m[4] !== undefined) tokens.push({ kind: 'sup', text: m[4] });
    last = m.index + m[0].length;
  }
  if (last < raw.length) tokens.push({ kind: 'normal', text: raw.slice(last) });
  if (!tokens.length) return raw;

  return tokens.map((tok, i) => {
    if (tok.kind === 'sub') {
      return <tspan key={i} fontSize="0.72em" baselineShift="sub">{tok.text}</tspan>;
    }
    if (tok.kind === 'sup') {
      return <tspan key={i} fontSize="0.72em" baselineShift="super">{tok.text}</tspan>;
    }
    return <tspan key={i}>{tok.text}</tspan>;
  });
}

export function TextModal({ lang = 'es', initial, swatches, isEdit, onClose, onSave }: Props) {
  const [text, setText] = useState(initial.text);
  const [fontFamily, setFontFamily] = useState(initial.fontFamily || 'Arial, Helvetica, sans-serif');
  const [fontSize, setFontSize] = useState(initial.fontSize || 16);
  const [bold, setBold] = useState(initial.bold);
  const [italic, setItalic] = useState(initial.italic);
  const [underline, setUnderline] = useState(initial.underline);
  const [textAlign, setTextAlign] = useState<'start' | 'middle' | 'end'>(initial.textAlign || 'start');
  const [color, setColor] = useState(initial.color || '');
  const taRef = useRef<HTMLTextAreaElement>(null);

  const wrapSelection = (prefix: string, suffix: string, placeholder: string) => {
    const el = taRef.current;
    if (!el) {
      setText((prev) => `${prev}${prefix}${placeholder}${suffix}`);
      return;
    }
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const selected = text.slice(start, end) || placeholder;
    const next = text.slice(0, start) + prefix + selected + suffix + text.slice(end);
    setText(next);
    window.setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
    }, 0);
  };

  const insertSymbol = (sym: string) => {
    const el = taRef.current;
    if (!el) { setText((prev) => prev + sym); return; }
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const next = text.slice(0, start) + sym + text.slice(end);
    setText(next);
    window.setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + sym.length, start + sym.length);
    }, 0);
  };

  const submit = () => {
    if (!text.trim()) return;
    onSave({ text: text.trim(), fontFamily, fontSize, bold, italic, underline, textAlign, color });
  };

  const lines = text.split('\n');

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="dialog latex-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-head">
          <div>
            <span className="eyebrow">{bi(lang, 'TEXTO ENRIQUECIDO · SUBÍNDICES Y SUPERÍNDICES', 'RICH TEXT · SUBSCRIPTS & SUPERSCRIPTS')}</span>
            <h2>{isEdit ? bi(lang, 'Editar texto', 'Edit text') : bi(lang, 'Añadir texto al lienzo', 'Add text to canvas')}</h2>
          </div>
          <button onClick={onClose}>×</button>
        </div>

        <div className="latex-preview-box" style={{ minHeight: 68 }}>
          {text.trim() ? (
            <svg width="100%" height={Math.max(36, lines.length * fontSize * 1.45 + 12)} style={{ overflow: 'visible' }}>
              <text
                x={textAlign === 'middle' ? '50%' : textAlign === 'end' ? '96%' : '4%'}
                y={fontSize + 6}
                textAnchor={textAlign}
                style={{
                  fill: color || 'var(--ink)',
                  fontFamily,
                  fontSize,
                  fontWeight: bold ? 700 : 400,
                  fontStyle: italic ? 'italic' : 'normal',
                  textDecoration: underline ? 'underline' : 'none',
                }}
              >
                {lines.map((line, idx) => (
                  <tspan key={idx} x={textAlign === 'middle' ? '50%' : textAlign === 'end' ? '96%' : '4%'} dy={idx === 0 ? 0 : fontSize * 1.35}>
                    {renderRichTextSpans(line)}
                  </tspan>
                ))}
              </text>
            </svg>
          ) : (
            <span className="latex-placeholder">{bi(lang, 'Vista previa del texto… (usa _{2} o ^{+})', 'Text preview… (use _{2} or ^{+})')}</span>
          )}
        </div>

        <div className="rich-toolbar">
          <button type="button" className={bold ? 'active' : ''} title={bi(lang, 'Negrita', 'Bold')} onClick={() => setBold((v) => !v)}><strong>B</strong></button>
          <button type="button" className={italic ? 'active' : ''} title={bi(lang, 'Cursiva', 'Italic')} onClick={() => setItalic((v) => !v)}><em>I</em></button>
          <button type="button" className={underline ? 'active' : ''} title={bi(lang, 'Subrayado', 'Underline')} onClick={() => setUnderline((v) => !v)}><u>U</u></button>
          <span className="rt-sep" />
          <button type="button" title={bi(lang, 'Subíndice (envuelve selección en _{...})', 'Subscript (wraps selection in _{...})')} onClick={() => wrapSelection('_{', '}', '2')}>X<sub>2</sub></button>
          <button type="button" title={bi(lang, 'Superíndice (envuelve selección en ^{...})', 'Superscript (wraps selection in ^{...})')} onClick={() => wrapSelection('^{', '}', '+')}>X<sup>2</sup></button>
          <span className="rt-sep" />
          <button type="button" className={textAlign === 'start' ? 'active' : ''} title={bi(lang, 'Alinear izquierda', 'Align left')} onClick={() => setTextAlign('start')}>⫷</button>
          <button type="button" className={textAlign === 'middle' ? 'active' : ''} title={bi(lang, 'Centrar', 'Center')} onClick={() => setTextAlign('middle')}>≡</button>
          <button type="button" className={textAlign === 'end' ? 'active' : ''} title={bi(lang, 'Alinear derecha', 'Align right')} onClick={() => setTextAlign('end')}>⫸</button>
        </div>

        <textarea
          ref={taRef}
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); submit(); }
          }}
          placeholder={bi(lang, 'Ej: Pd(PPh_{3})_{4}, K_{2}CO_{3} · THF/H_{2}O, 80 °C (92%) · Fe^{2+}', 'e.g. Pd(PPh_{3})_{4}, K_{2}CO_{3} · THF/H_{2}O, 80 °C (92%) · Fe^{2+}')}
          autoFocus
        />

        <div className="custom-labels" style={{ marginTop: 8 }}>
          {QUICK_SYMBOLS.map((sym) => (
            <button key={sym} type="button" onClick={() => insertSymbol(sym)}>{sym}</button>
          ))}
        </div>

        <div className="cc-grid" style={{ marginTop: 10 }}>
          <label>
            {bi(lang, 'Tipografía', 'Font')}
            <select value={fontFamily} onChange={(e) => setFontFamily(e.target.value)}>
              {FONT_OPTIONS.map((f) => <option key={f.value} value={f.value}>{bi(lang, f.labelEs, f.labelEn)}</option>)}
            </select>
          </label>
          <label className="gp-field">
            <span>{bi(lang, 'Tamaño:', 'Size:')} <EditableNumber lang={lang} value={fontSize} min={8} max={64} suffix=" px" onChange={setFontSize} /></span>
            <input type="range" min={10} max={36} step={1} value={Math.min(36, Math.max(10, fontSize))} onChange={(e) => setFontSize(Number(e.target.value))} />
          </label>
        </div>

        <ColorPickerRow lang={lang} label="Color" swatches={swatches} value={color} onChange={setColor} />

        <div className="dialog-actions">
          <button className="outline-btn" onClick={onClose}>{bi(lang, 'Cancelar', 'Cancel')}</button>
          <button className="primary-btn" disabled={!text.trim()} onClick={submit}>
            {isEdit ? bi(lang, 'Guardar texto', 'Save text') : bi(lang, 'Añadir texto (Ctrl+Enter)', 'Add text (Ctrl+Enter)')}
          </button>
        </div>
      </div>
    </div>
  );
}
