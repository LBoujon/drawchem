import { useEffect, useState } from 'react';
import type { DocumentStyle } from './chemUtils';
import { ColorPickerRow } from './ColorPickerRow';
import { EditableNumber } from './EditableNumber';
import { type AppLang, tr, bi, trPresetName } from './i18n';

export type ThemeMode = 'dark' | 'light' | 'system';

export type ThemePalette = {
  accent?: string;
  side?: string;
  soft?: string;
  ink?: string;
  line?: string;
};

export type CustomThemes = {
  dark: ThemePalette;
  light: ThemePalette;
};

const DARK_THEME_PRESETS: Array<{ nameEs: string; nameEn: string; palette: ThemePalette }> = [
  { nameEs: 'Radicraft Índigo', nameEn: 'Radicraft Indigo', palette: {} },
  { nameEs: 'Negro OLED', nameEn: 'OLED Black', palette: { side: '#0b0d12', soft: '#141720', ink: '#f1f5f9', line: '#232836', accent: '#818cf8' } },
  { nameEs: 'Nord Ártico', nameEn: 'Arctic Nord', palette: { side: '#2e3440', soft: '#3b4252', ink: '#eceff4', line: '#4c566a', accent: '#88c0d0' } },
  { nameEs: 'Esmeralda Lab', nameEn: 'Emerald Lab', palette: { side: '#111917', soft: '#1a2623', ink: '#ecfdf5', line: '#293c36', accent: '#34d399' } },
  { nameEs: 'Ámbar Radical', nameEn: 'Radical Amber', palette: { side: '#1a1512', soft: '#261f1a', ink: '#fef3c7', line: '#3b3028', accent: '#f59e0b' } },
];

const LIGHT_THEME_PRESETS: Array<{ nameEs: string; nameEn: string; palette: ThemePalette }> = [
  { nameEs: 'Radicraft Claro', nameEn: 'Radicraft Light', palette: {} },
  { nameEs: 'Papel Cálido', nameEn: 'Warm Paper', palette: { side: '#fbf9f5', soft: '#f3efe6', ink: '#292524', line: '#e4ddd0', accent: '#c2410c' } },
  { nameEs: 'Menta Lab', nameEn: 'Mint Lab', palette: { side: '#ffffff', soft: '#f0f7f4', ink: '#162c25', line: '#d4e6de', accent: '#0d9488' } },
  { nameEs: 'Pizarra Azul', nameEn: 'Slate Blue', palette: { side: '#f8fafc', soft: '#eef2f7', ink: '#0f172a', line: '#cbd5e1', accent: '#2563eb' } },
];

const DARK_DEFAULTS: Required<ThemePalette> = {
  accent: '#818cf8',
  side: '#171b24',
  soft: '#212735',
  ink: '#e7e9f1',
  line: '#343746',
};

const LIGHT_DEFAULTS: Required<ThemePalette> = {
  accent: '#5d6ee5',
  side: '#ffffff',
  soft: '#f7f8fa',
  ink: '#252d3b',
  line: '#e7e9ee',
};

type DesktopWindowState = {
  width: number;
  height: number;
  maximized: boolean;
  fullScreen: boolean;
  alwaysOnTop: boolean;
};

type DesktopBridge = {
  isDesktop?: boolean;
  getWindowState: () => Promise<DesktopWindowState | null>;
  setWindowSize: (width: number, height: number) => Promise<DesktopWindowState | null>;
  setWindowMode: (mode: 'normal' | 'maximized' | 'fullscreen') => Promise<DesktopWindowState | null>;
  setAlwaysOnTop: (flag: boolean) => Promise<DesktopWindowState | null>;
};

declare global {
  interface Window {
    radicraftDesktop?: DesktopBridge;
    chemrawDesktop?: DesktopBridge;
  }
}

type Props = {
  lang: AppLang;
  onChangeLang: (lang: AppLang) => void;
  themeMode: ThemeMode;
  isDarkActive: boolean;
  onChangeThemeMode: (mode: ThemeMode) => void;
  customThemes: CustomThemes;
  onChangeCustomThemes: (themes: CustomThemes) => void;
  uiScale: number;
  onChangeUiScale: (pct: number) => void;
  panelOpen: boolean;
  onChangePanelOpen: (open: boolean) => void;
  documentStyle: DocumentStyle;
  documentPresets: DocumentStyle[];
  canvasBgSwatches: Array<{ label: string; value: string }>;
  isHexDark: (hex: string) => boolean;
  onChangeDocumentStyle: (style: DocumentStyle) => void;
  gridMode: 'dots' | 'hex' | 'none';
  onChangeGridMode: (mode: 'dots' | 'hex' | 'none') => void;
  gridSnap: boolean;
  onChangeGridSnap: (snap: boolean) => void;
  gridScale: number;
  onChangeGridScale: (scale: number) => void;
  gridAngle: number;
  onChangeGridAngle: (angle: number) => void;
  smartGuidesEnabled: boolean;
  onChangeSmartGuides: (enabled: boolean) => void;
  cipEnabled: boolean;
  onChangeCipEnabled: (enabled: boolean) => void;
  restoreSession: boolean;
  onChangeRestoreSession: (enabled: boolean) => void;
  autoLookupIupac: boolean;
  onChangeAutoLookupIupac: (enabled: boolean) => void;
  onExportSettings: () => void;
  onImportSettings: (file: File) => void;
  onResetDefaults: () => void;
  onClose: () => void;
};

type SectionTab = 'appearance' | 'canvas' | 'window' | 'workflow';

const WINDOW_PRESETS = [
  { labelEs: 'Compacta (1280×800)', labelEn: 'Compact (1280×800)', w: 1280, h: 800 },
  { labelEs: 'Estándar (1440×920)', labelEn: 'Standard (1440×920)', w: 1440, h: 920 },
  { labelEs: 'Amplia (1680×1020)', labelEn: 'Wide (1680×1020)', w: 1680, h: 1020 },
  { labelEs: 'Full HD (1920×1080)', labelEn: 'Full HD (1920×1080)', w: 1920, h: 1080 },
];

export function SettingsModal(props: Props) {
  const {
    lang, onChangeLang,
    themeMode, isDarkActive, onChangeThemeMode,
    customThemes, onChangeCustomThemes,
    uiScale, onChangeUiScale,
    panelOpen, onChangePanelOpen,
    documentStyle, documentPresets, canvasBgSwatches, isHexDark, onChangeDocumentStyle,
    gridMode, onChangeGridMode,
    gridSnap, onChangeGridSnap,
    gridScale, onChangeGridScale,
    gridAngle, onChangeGridAngle,
    smartGuidesEnabled, onChangeSmartGuides,
    cipEnabled, onChangeCipEnabled,
    restoreSession, onChangeRestoreSession,
    autoLookupIupac, onChangeAutoLookupIupac,
    onExportSettings, onImportSettings, onResetDefaults,
    onClose,
  } = props;

  const [tab, setTab] = useState<SectionTab>('appearance');
  const bridge = typeof window !== 'undefined' ? (window.radicraftDesktop ?? window.chemrawDesktop) : undefined;
  const [winState, setWinState] = useState<DesktopWindowState>({
    width: typeof window !== 'undefined' ? window.innerWidth : 1440,
    height: typeof window !== 'undefined' ? window.innerHeight : 920,
    maximized: false,
    fullScreen: false,
    alwaysOnTop: false,
  });
  const [customW, setCustomW] = useState(winState.width);
  const [customH, setCustomH] = useState(winState.height);

  useEffect(() => {
    if (!bridge) return;
    void bridge.getWindowState().then((st) => {
      if (st) {
        setWinState(st);
        setCustomW(st.width);
        setCustomH(st.height);
      }
    });
  }, [bridge]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.key === 'Enter') {
        const el = e.target as HTMLElement | null;
        const tag = el?.tagName;
        if (tag === 'INPUT' || tag === 'SELECT' || tag === 'BUTTON' || tag === 'LABEL') return;
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const applyWinSize = async (w: number, h: number) => {
    setCustomW(w);
    setCustomH(h);
    if (bridge) {
      const st = await bridge.setWindowSize(w, h);
      if (st) setWinState(st);
    }
  };

  const applyWinMode = async (mode: 'normal' | 'maximized' | 'fullscreen') => {
    if (bridge) {
      const st = await bridge.setWindowMode(mode);
      if (st) {
        setWinState(st);
        setCustomW(st.width);
        setCustomH(st.height);
      }
    }
  };

  const toggleAlwaysOnTop = async (flag: boolean) => {
    if (bridge) {
      const st = await bridge.setAlwaysOnTop(flag);
      if (st) setWinState(st);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="dialog settings-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-head">
          <div>
            <span className="eyebrow">{tr(lang, 'settingsEyebrow')}</span>
            <h2>{tr(lang, 'settingsTitle')}</h2>
          </div>
          <button onClick={onClose} title="Esc">×</button>
        </div>

        <div className="settings-tabs">
          <button type="button" className={tab === 'appearance' ? 'active' : ''} onClick={() => setTab('appearance')}>{tr(lang, 'tabAppearance')}</button>
          <button type="button" className={tab === 'canvas' ? 'active' : ''} onClick={() => setTab('canvas')}>{tr(lang, 'tabCanvas')}</button>
          <button type="button" className={tab === 'window' ? 'active' : ''} onClick={() => setTab('window')}>{tr(lang, 'tabWindow')}</button>
          <button type="button" className={tab === 'workflow' ? 'active' : ''} onClick={() => setTab('workflow')}>{tr(lang, 'tabWorkflow')}</button>
        </div>

        <div className="settings-body">
          {tab === 'appearance' && (
            <div className="settings-grid">
              <div className="settings-card">
                <div className="settings-card-title">{tr(lang, 'languageTitle')}</div>
                <p className="settings-hint">{tr(lang, 'languageHint')}</p>
                <div className="settings-seg" style={{ gridTemplateColumns: '1fr 1fr' }}>
                  <button type="button" className={lang === 'es' ? 'active' : ''} onClick={() => onChangeLang('es')}>🇪🇸 Español</button>
                  <button type="button" className={lang === 'en' ? 'active' : ''} onClick={() => onChangeLang('en')}>🇬🇧 English</button>
                </div>
              </div>

              <div className="settings-card">
                <div className="settings-card-title">{tr(lang, 'themeTitle')}</div>
                <p className="settings-hint">{tr(lang, 'themeHint')}</p>
                <div className="settings-seg">
                  <button type="button" className={themeMode === 'dark' ? 'active' : ''} onClick={() => onChangeThemeMode('dark')}>{tr(lang, 'themeDark')}</button>
                  <button type="button" className={themeMode === 'light' ? 'active' : ''} onClick={() => onChangeThemeMode('light')}>{tr(lang, 'themeLight')}</button>
                  <button type="button" className={themeMode === 'system' ? 'active' : ''} onClick={() => onChangeThemeMode('system')}>{tr(lang, 'themeSystem')}</button>
                </div>
              </div>

              {(() => {
                const activeKey: 'dark' | 'light' = isDarkActive ? 'dark' : 'light';
                const activePal = customThemes[activeKey];
                const defs = isDarkActive ? DARK_DEFAULTS : LIGHT_DEFAULTS;
                const presets = isDarkActive ? DARK_THEME_PRESETS : LIGHT_THEME_PRESETS;
                const hasCustom = Object.values(activePal).some(Boolean);
                const updateToken = (k: keyof ThemePalette, val: string) => {
                  onChangeCustomThemes({
                    ...customThemes,
                    [activeKey]: { ...activePal, [k]: val },
                  });
                };
                const tokenFields: Array<{ key: keyof ThemePalette; label: string }> = [
                  { key: 'accent', label: lang === 'en' ? 'Accent color' : 'Color de acento' },
                  { key: 'side', label: lang === 'en' ? 'Panels & bars' : 'Fondos y paneles' },
                  { key: 'soft', label: lang === 'en' ? 'Cards & controls' : 'Tarjetas y controles' },
                  { key: 'ink', label: lang === 'en' ? 'Primary text' : 'Texto principal' },
                  { key: 'line', label: lang === 'en' ? 'Borders' : 'Bordes y divisores' },
                ];
                return (
                  <div className="settings-card">
                    <div className="settings-row-between">
                      <span className="settings-card-title">
                        {lang === 'en'
                          ? `Customize ${isDarkActive ? 'Dark' : 'Light'} theme colors`
                          : `Personalizar colores del tema ${isDarkActive ? 'Oscuro' : 'Claro'}`}
                      </span>
                      {hasCustom && (
                        <button
                          type="button"
                          className="theme-reset-link"
                          onClick={() => onChangeCustomThemes({ ...customThemes, [activeKey]: {} })}
                        >
                          {lang === 'en' ? 'Reset defaults' : 'Restaurar predeterminados'}
                        </button>
                      )}
                    </div>
                    <div className="gp-chips" style={{ marginTop: 2 }}>
                      {presets.map((pr) => (
                        <button
                          key={pr.nameEs}
                          type="button"
                          className={JSON.stringify(activePal) === JSON.stringify(pr.palette) ? 'active' : ''}
                          onClick={() => onChangeCustomThemes({ ...customThemes, [activeKey]: { ...pr.palette } })}
                        >
                          {bi(lang, pr.nameEs, pr.nameEn)}
                        </button>
                      ))}
                    </div>
                    <div className="theme-token-grid">
                      {tokenFields.map(({ key, label }) => {
                        const val = activePal[key] || defs[key];
                        return (
                          <div key={key} className="theme-token-row">
                            <span>{label}</span>
                            <div className="theme-token-inputs">
                              <input
                                type="color"
                                value={/^#[0-9a-fA-F]{6}$/.test(val) ? val : defs[key]}
                                onChange={(e) => updateToken(key, e.target.value)}
                                title={label}
                              />
                              <input
                                type="text"
                                className="hex-input"
                                value={val}
                                maxLength={7}
                                onChange={(e) => {
                                  const raw = e.target.value.trim();
                                  const norm = raw && !raw.startsWith('#') ? `#${raw}` : raw;
                                  if (/^#[0-9a-fA-F]{0,6}$/.test(norm)) updateToken(key, norm);
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              <div className="settings-card">
                <div className="settings-row-between">
                  <span className="settings-card-title">{tr(lang, 'uiScaleTitle')}</span>
                  <EditableNumber value={uiScale} min={80} max={150} suffix="%" onChange={onChangeUiScale} />
                </div>
                <p className="settings-hint">{tr(lang, 'uiScaleHint')}</p>
                <input type="range" min={80} max={150} step={5} value={uiScale} onChange={(e) => onChangeUiScale(Number(e.target.value))} />
                <div className="gp-chips" style={{ marginTop: 6 }}>
                  {[85, 95, 100, 110, 115, 125, 135].map((pct) => (
                    <button key={pct} type="button" className={uiScale === pct ? 'active' : ''} onClick={() => onChangeUiScale(pct)}>{pct}%</button>
                  ))}
                </div>
              </div>

              <div className="settings-card">
                <label className="settings-toggle-row">
                  <div>
                    <strong>{tr(lang, 'rightPanelTitle')}</strong>
                    <span>{tr(lang, 'rightPanelHint')}</span>
                  </div>
                  <input type="checkbox" checked={panelOpen} onChange={(e) => onChangePanelOpen(e.target.checked)} />
                </label>
              </div>
            </div>
          )}

          {tab === 'canvas' && (
            <div className="settings-grid">
              <div className="settings-card">
                <div className="settings-row-between">
                  <span className="settings-card-title">{bi(lang, 'Plantilla de estilo editorial', 'Publication style preset')}</span>
                  <select className="settings-select" value={documentStyle.id} onChange={(e) => {
                    const found = documentPresets.find((p) => p.id === e.target.value);
                    if (found) onChangeDocumentStyle(found);
                  }}>
                    {documentPresets.map((p) => <option key={p.id} value={p.id}>{trPresetName(lang, p.name)}</option>)}
                  </select>
                </div>
                <div style={{ marginTop: 10 }}>
                  <ColorPickerRow
                    label={bi(lang, 'Color de fondo del lienzo', 'Canvas background color')}
                    swatches={canvasBgSwatches}
                    lang={lang}
                    value={documentStyle.canvasBg || (documentStyle.darkCanvas ? '#20222c' : '#fafbfc')}
                    onChange={(hex) => onChangeDocumentStyle({ ...documentStyle, canvasBg: hex, darkCanvas: isHexDark(hex) })}
                  />
                </div>
                <div className="settings-two-col" style={{ marginTop: 10 }}>
                  <label className="check-row"><input type="checkbox" checked={documentStyle.cpk} onChange={(e) => onChangeDocumentStyle({ ...documentStyle, cpk: e.target.checked })} /> {bi(lang, 'Colores CPK en heteroátomos', 'CPK colors on heteroatoms')}</label>
                  <label className="check-row"><input type="checkbox" checked={documentStyle.showMethyl} onChange={(e) => onChangeDocumentStyle({ ...documentStyle, showMethyl: e.target.checked })} /> {bi(lang, 'Mostrar CH₃ terminales', 'Show terminal CH₃ groups')}</label>
                  <label className="check-row"><input type="checkbox" checked={documentStyle.transparent} onChange={(e) => onChangeDocumentStyle({ ...documentStyle, transparent: e.target.checked })} /> {bi(lang, 'Fondo transparente al exportar', 'Transparent background on export')}</label>
                  <label className="check-row"><input type="checkbox" checked={cipEnabled} onChange={(e) => onChangeCipEnabled(e.target.checked)} /> {bi(lang, 'Descriptores CIP (R/S, E/Z)', 'CIP descriptors (R/S, E/Z)')}</label>
                </div>
              </div>

              <div className="settings-card">
                <div className="settings-card-title">{bi(lang, 'Cuadrícula y alineación predeterminadas', 'Default grid & alignment')}</div>
                <div className="settings-seg" style={{ marginTop: 6 }}>
                  <button type="button" className={gridMode === 'dots' ? 'active' : ''} onClick={() => onChangeGridMode('dots')}>{bi(lang, '▦ Puntos', '▦ Dots')}</button>
                  <button type="button" className={gridMode === 'hex' ? 'active' : ''} onClick={() => onChangeGridMode('hex')}>⬡ Hexagonal</button>
                  <button type="button" className={gridMode === 'none' ? 'active' : ''} onClick={() => onChangeGridMode('none')}>{bi(lang, 'Oculta', 'Hidden')}</button>
                </div>
                <div className="settings-two-col" style={{ marginTop: 10 }}>
                  <div>
                    <div className="settings-row-between"><span>{bi(lang, 'Escala grid', 'Grid scale')}</span><EditableNumber lang={lang} value={gridScale} min={25} max={400} suffix="%" onChange={onChangeGridScale} /></div>
                    <input type="range" min={50} max={250} step={5} value={Math.min(250, Math.max(50, gridScale))} onChange={(e) => onChangeGridScale(Number(e.target.value))} style={{ width: '100%' }} />
                  </div>
                  <div>
                    <div className="settings-row-between"><span>{bi(lang, 'Ángulo grid', 'Grid angle')}</span><EditableNumber lang={lang} value={gridAngle} min={0} max={180} suffix="°" onChange={(v) => onChangeGridAngle(((v % 180) + 180) % 180)} /></div>
                    <input type="range" min={0} max={180} step={5} value={gridAngle} onChange={(e) => onChangeGridAngle(Number(e.target.value))} style={{ width: '100%' }} />
                  </div>
                </div>
                <div className="settings-two-col" style={{ marginTop: 8 }}>
                  <label className="check-row"><input type="checkbox" checked={gridSnap} onChange={(e) => onChangeGridSnap(e.target.checked)} /> {bi(lang, '🧲 Ajustar al grid hexagonal', '🧲 Snap to hexagonal grid')}</label>
                  <label className="check-row"><input type="checkbox" checked={smartGuidesEnabled} onChange={(e) => onChangeSmartGuides(e.target.checked)} /> {bi(lang, '⫯ Guías magnéticas de alineación', '⫯ Smart alignment guides')}</label>
                </div>
              </div>
            </div>
          )}

          {tab === 'window' && (
            <div className="settings-grid">
              {bridge ? (
                <>
                  <div className="settings-card">
                    <div className="settings-card-title">{bi(lang, 'Modo de ventana (App de Escritorio)', 'Window mode (Desktop App)')}</div>
                    <p className="settings-hint">{bi(lang, 'El tamaño, posición y modo de ventana se guardan automáticamente al redimensionar o cerrar Radicraft.', 'Window size, position, and mode are automatically saved when resizing or closing Radicraft.')}</p>
                    <div className="settings-seg">
                      <button type="button" className={!winState.maximized && !winState.fullScreen ? 'active' : ''} onClick={() => void applyWinMode('normal')}>{bi(lang, '🗔 Ventana normal', '🗔 Normal window')}</button>
                      <button type="button" className={winState.maximized && !winState.fullScreen ? 'active' : ''} onClick={() => void applyWinMode('maximized')}>{bi(lang, '🗖 Maximizada', '🗖 Maximized')}</button>
                      <button type="button" className={winState.fullScreen ? 'active' : ''} onClick={() => void applyWinMode('fullscreen')}>{bi(lang, '⛶ Pantalla completa (F11)', '⛶ Full screen (F11)')}</button>
                    </div>
                  </div>

                  <div className="settings-card">
                    <div className="settings-card-title">{bi(lang, 'Dimensiones de ventana', 'Window dimensions')}</div>
                    <div className="gp-chips" style={{ marginTop: 6 }}>
                      {WINDOW_PRESETS.map((preset) => (
                        <button
                          key={preset.labelEs}
                          type="button"
                          className={!winState.maximized && !winState.fullScreen && Math.abs(winState.width - preset.w) < 12 && Math.abs(winState.height - preset.h) < 12 ? 'active' : ''}
                          onClick={() => void applyWinSize(preset.w, preset.h)}
                        >
                          {bi(lang, preset.labelEs, preset.labelEn)}
                        </button>
                      ))}
                    </div>
                    <div className="settings-win-custom">
                      <span>{bi(lang, 'Personalizado:', 'Custom:')}</span>
                      <EditableNumber lang={lang} value={customW} min={960} max={3840} suffix=" px" onChange={setCustomW} />
                      <span>×</span>
                      <EditableNumber lang={lang} value={customH} min={640} max={2400} suffix=" px" onChange={setCustomH} />
                      <button type="button" className="outline-btn" style={{ height: 30, padding: '0 12px' }} onClick={() => void applyWinSize(customW, customH)}>{bi(lang, 'Redimensionar', 'Resize')}</button>
                    </div>
                  </div>

                  <div className="settings-card">
                    <label className="settings-toggle-row">
                      <div>
                        <strong>{bi(lang, 'Mantener ventana siempre encima (Always on top)', 'Keep window always on top')}</strong>
                        <span>{bi(lang, 'Muy útil para dibujar estructuras mientras consultas un artículo PDF o navegador al lado.', 'Useful for sketching structures while reading a paper PDF or browser side-by-side.')}</span>
                      </div>
                      <input type="checkbox" checked={winState.alwaysOnTop} onChange={(e) => void toggleAlwaysOnTop(e.target.checked)} />
                    </label>
                  </div>
                </>
              ) : (
                <div className="settings-card">
                  <div className="settings-card-title">{bi(lang, 'Ejecutando en navegador web', 'Running in web browser')}</div>
                  <p className="settings-hint">{bi(lang, 'Los controles de tamaño de ventana nativa, maximizado y «siempre encima» están activos automáticamente al abrir Radicraft como aplicación de escritorio en Linux o Windows (radicraft). También puedes pulsar F11 en tu navegador para pantalla completa.', 'Native window sizing, maximize, and always-on-top controls are automatically enabled when running Radicraft as a Linux or Windows desktop app (radicraft). You can also press F11 in your browser for full screen.')}</p>
                </div>
              )}
            </div>
          )}

          {tab === 'workflow' && (
            <div className="settings-grid">
              <div className="settings-card">
                <label className="settings-toggle-row">
                  <div>
                    <strong>{bi(lang, 'Restaurar sesión anterior al iniciar', 'Restore previous session on startup')}</strong>
                    <span>{bi(lang, 'Reabre automáticamente las pestañas y moléculas en las que estabas trabajando al cerrar Radicraft.', 'Automatically reopens the tabs and molecules you were working on when Radicraft was closed.')}</span>
                  </div>
                  <input type="checkbox" checked={restoreSession} onChange={(e) => onChangeRestoreSession(e.target.checked)} />
                </label>
              </div>

              <div className="settings-card">
                <label className="settings-toggle-row">
                  <div>
                    <strong>{bi(lang, 'Consulta automática de nombre IUPAC online', 'Automatic online IUPAC name lookup')}</strong>
                    <span>{bi(lang, 'Consulta PubChem / NCI Cactus para mostrar el nombre IUPAC en el panel derecho. Desactívalo si trabajas 100% offline o con estructuras confidenciales.', 'Queries PubChem / NCI Cactus to display the IUPAC name in the right panel. Disable if working 100% offline or with confidential structures.')}</span>
                  </div>
                  <input type="checkbox" checked={autoLookupIupac} onChange={(e) => onChangeAutoLookupIupac(e.target.checked)} />
                </label>
              </div>

              <div className="settings-card">
                <div className="settings-card-title">{bi(lang, 'Copia de seguridad y restablecimiento', 'Backup & reset')}</div>
                <p className="settings-hint">{bi(lang, 'Guarda tus preferencias en un archivo JSON para llevarlas a otro equipo o vuelve a los ajustes originales.', 'Save your preferences as a JSON file to transfer them to another machine, or restore factory defaults.')}</p>
                <div className="settings-backup-actions">
                  <button type="button" className="outline-btn" onClick={onExportSettings}>{bi(lang, 'Exportar ajustes (.json)', 'Export settings (.json)')}</button>
                  <label className="outline-btn file-command" style={{ cursor: 'pointer' }}>
                    {bi(lang, 'Importar ajustes', 'Import settings')}
                    <input type="file" accept=".json" onChange={(e) => { const f = e.target.files?.[0]; if (f) onImportSettings(f); e.target.value = ''; }} />
                  </label>
                  <button type="button" className="outline-btn settings-danger-btn" onClick={onResetDefaults}>{bi(lang, 'Restablecer fábrica', 'Reset to defaults')}</button>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="dialog-actions">
          <span className="settings-footer-note">{tr(lang, 'quickShortcut')} <kbd>Ctrl+,</kbd></span>
          <button type="button" className="primary-btn" onClick={onClose}>{tr(lang, 'done')}</button>
        </div>
      </div>
    </div>
  );
}
