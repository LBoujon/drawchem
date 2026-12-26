import { useEffect, useRef, useState } from 'react';
import { getCachedLatexSvg, renderLatexToSvgAsync, type LatexSvgResult } from './latexSvg';
import { ColorPickerRow } from './ColorPickerRow';
import { EditableNumber } from './EditableNumber';
import { type AppLang, bi } from './i18n';

type Swatch = { label: string; value: string };

type Props = {
  lang?: AppLang;
  initialTex: string;
  initialSize: number;
  initialColor: string;
  swatches: Swatch[];
  isEdit: boolean;
  onClose: () => void;
  onSave: (tex: string, fontSize: number, color: string) => void;
};

const QUICK_SNIPPETS: Array<{ label: string; insert: string }> = [
  { label: 'ΔG‡', insert: '\\Delta G^\\ddagger = -RT \\ln K' },
  { label: 'hν', insert: 'h\\nu' },
  { label: 'λ_max', insert: '\\lambda_{\\max}' },
  { label: 'Φ_F', insert: '\\Phi_F' },
  { label: 'k_ISC', insert: 'k_{\\text{ISC}}' },
  { label: 'τ_F', insert: '\\tau_F' },
  { label: 'E(S₁)−E(T₁)', insert: '\\Delta E_{ST} = E(S_1) - E(T_1)' },
  { label: 'a/b', insert: '\\frac{a}{b}' },
  { label: '\\ce{}', insert: '\\ce{A + B ->[h\\nu] C^*}' },
  { label: '⇄', insert: '\\rightleftharpoons' },
  { label: '→', insert: '\\xrightarrow{\\Delta}' },
  { label: '°C', insert: '^\\circ\\text{C}' },
];

export function LatexModal({ lang = 'es', initialTex, initialSize, initialColor, swatches, isEdit, onClose, onSave }: Props) {
  const [tex, setTex] = useState(initialTex);
  const [fontSize, setFontSize] = useState(initialSize || 18);
  const [color, setColor] = useState(initialColor);
  const taRef = useRef<HTMLTextAreaElement>(null);

  const [rendered, setRendered] = useState<LatexSvgResult>(() => getCachedLatexSvg(initialTex) ?? { viewBox: '0 0 100 40', widthEx: 4, heightEx: 1.5, innerSvg: '' });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const trimmed = tex.trim();
    if (!trimmed) {
      setRendered({ viewBox: '0 0 100 40', widthEx: 2, heightEx: 1, innerSvg: '' });
      setLoading(false);
      return;
    }
    const cached = getCachedLatexSvg(trimmed);
    if (cached) {
      setRendered(cached);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void renderLatexToSvgAsync(trimmed).then((res) => {
      if (!cancelled) {
        setRendered(res);
        setLoading(false);
      }
    });
    return () => { cancelled = true; };
  }, [tex]);

  const exPx = fontSize * 0.52;
  const previewW = Math.max(24, rendered.widthEx * exPx);
  const previewH = Math.max(18, rendered.heightEx * exPx);

  const insertSnippet = (snippet: string) => {
    const el = taRef.current;
    if (!el) {
      setTex((prev) => (prev ? `${prev} ${snippet}` : snippet));
      return;
    }
    const start = el.selectionStart ?? tex.length;
    const end = el.selectionEnd ?? tex.length;
    const next = tex.slice(0, start) + snippet + tex.slice(end);
    setTex(next);
    window.setTimeout(() => {
      el.focus();
      const pos = start + snippet.length;
      el.setSelectionRange(pos, pos);
    }, 0);
  };

  const submit = () => {
    const clean = tex.trim();
    if (!clean) return;
    onSave(clean, fontSize, color);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="dialog latex-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-head">
          <div>
            <span className="eyebrow">{bi(lang, 'MODO ECUACIÓN LATEX · VECTORIAL SVG (SOPORTA \\ce{})', 'LATEX EQUATION MODE · VECTOR SVG (SUPPORTS \\ce{})')}</span>
            <h2>{isEdit ? bi(lang, 'Editar ecuación LaTeX', 'Edit LaTeX equation') : bi(lang, 'Insertar ecuación LaTeX', 'Insert LaTeX equation')}</h2>
          </div>
          <button onClick={onClose}>×</button>
        </div>

        <div className="latex-preview-box" style={{ color: color || 'var(--ink)' }}>
          {tex.trim() ? (
            loading && !rendered.innerSvg ? (
              <span className="latex-placeholder">{bi(lang, 'Cargando motor LaTeX…', 'Loading LaTeX engine…')}</span>
            ) : rendered.error ? (
              <span className="latex-error">{rendered.error}</span>
            ) : (
              <svg
                width={previewW}
                height={previewH}
                viewBox={rendered.viewBox}
                style={{ overflow: 'visible', maxWidth: '100%', height: 'auto' }}
                dangerouslySetInnerHTML={{ __html: rendered.innerSvg }}
              />
            )
          ) : (
            <span className="latex-placeholder">{bi(lang, 'Vista previa en tiempo real…', 'Live preview…')}</span>
          )}
        </div>

        <label className="dialog-label">{bi(lang, 'Código LaTeX (soporta AMS y química', 'LaTeX code (supports AMS & chemistry')} <code>\ce{'{H2O -> H+ + OH-}'}</code>)</label>
        <textarea
          ref={taRef}
          rows={3}
          value={tex}
          onChange={(e) => setTex(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              e.preventDefault();
              submit();
            }
          }}
          placeholder={bi(lang, 'Ej: \\Delta G^\\ddagger = -RT \\ln K  o  \\ce{S0 ->[h\\nu] S1 ->[\\text{ISC}] T1}', 'e.g. \\Delta G^\\ddagger = -RT \\ln K  or  \\ce{S0 ->[h\\nu] S1 ->[\\text{ISC}] T1}')}
          autoFocus
          spellCheck={false}
        />

        <div className="custom-labels" style={{ marginTop: 8 }}>
          {QUICK_SNIPPETS.map((s) => (
            <button key={s.label} type="button" onClick={() => insertSnippet(s.insert)}>
              {s.label}
            </button>
          ))}
        </div>

        <div className="latex-controls">
          <label className="gp-field" style={{ marginTop: 10 }}>
            <span>{bi(lang, 'Tamaño:', 'Size:')} <EditableNumber lang={lang} value={fontSize} min={8} max={72} suffix=" px" onChange={setFontSize} /></span>
            <input type="range" min={12} max={40} step={1} value={Math.min(40, Math.max(12, fontSize))} onChange={(e) => setFontSize(Number(e.target.value))} />
          </label>
          <ColorPickerRow lang={lang} label={bi(lang, 'Color', 'Color')} swatches={swatches} value={color} onChange={setColor} />
        </div>

        <div className="dialog-actions">
          <button className="outline-btn" onClick={onClose}>{bi(lang, 'Cancelar', 'Cancel')}</button>
          <button className="primary-btn" disabled={!tex.trim() || Boolean(rendered.error)} onClick={submit}>
            {isEdit ? bi(lang, 'Guardar ecuación', 'Save equation') : bi(lang, 'Insertar en lienzo (Ctrl+Enter)', 'Insert on canvas (Ctrl+Enter)')}
          </button>
        </div>
      </div>
    </div>
  );
}
