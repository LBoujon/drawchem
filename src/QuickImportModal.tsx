import { useEffect, useState } from 'react';
import { detectImportKind, type ImportKind } from './chemUtils';
import { type AppLang, bi } from './i18n';

type Props = {
  lang?: AppLang;
  hasExistingContent: boolean;
  onClose: () => void;
  onImportQuery: (query: string, mode: 'append' | 'replace') => Promise<void>;
  onImportFile: (file: File, mode: 'append' | 'replace') => Promise<void>;
};

const KIND_LABELS_ES: Record<ImportKind, string> = {
  mol: 'Bloque MOL V2000',
  inchi: 'InChI',
  inchikey: 'InChIKey (PubChem)',
  cas: 'Número CAS (PubChem)',
  cid: 'PubChem CID',
  smiles: 'SMILES',
  name: 'Nombre (PubChem / OPSIN / Cactus)',
};

const KIND_LABELS_EN: Record<ImportKind, string> = {
  mol: 'MOL V2000 Block',
  inchi: 'InChI',
  inchikey: 'InChIKey (PubChem)',
  cas: 'CAS Number (PubChem)',
  cid: 'PubChem CID',
  smiles: 'SMILES',
  name: 'Name (PubChem / OPSIN / Cactus)',
};

export function QuickImportModal({ lang = 'es', hasExistingContent, onClose, onImportQuery, onImportFile }: Props) {
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<'append' | 'replace'>(hasExistingContent ? 'append' : 'replace');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const detected: ImportKind | null = query.trim() ? detectImportKind(query) : null;

  // Live PubChem autocomplete for compound names
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 3 || detected !== 'name') {
      setSuggestions([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const resp = await fetch(
          `https://pubchem.ncbi.nlm.nih.gov/rest/autocomplete/compound/${encodeURIComponent(trimmed)}/json?limit=6`,
          { signal: controller.signal },
        );
        if (!resp.ok) return;
        const data = await resp.json() as { dictionary_terms?: { compound?: string[] } };
        setSuggestions(data.dictionary_terms?.compound ?? []);
      } catch {
        // ignore abort/offline errors
      }
    }, 240);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, detected]);

  const submit = async (overrideQuery?: string) => {
    const val = (overrideQuery ?? query).trim();
    if (!val || loading) return;
    setLoading(true);
    try {
      await onImportQuery(val, mode);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="dialog quick-import-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-head">
          <div>
            <span className="eyebrow">{bi(lang, 'IMPORTACIÓN INTELIGENTE · CTRL+K', 'SMART IMPORT · CTRL+K')}</span>
            <h2>{bi(lang, 'Añadir molécula o archivo', 'Add molecule or file')}</h2>
          </div>
          <button onClick={onClose}>×</button>
        </div>

        <div className="import-mode-row">
          <button className={mode === 'append' ? 'active' : ''} onClick={() => setMode('append')}>
            {bi(lang, '+ Añadir al lienzo', '+ Append to canvas')}
          </button>
          <button className={mode === 'replace' ? 'active' : ''} onClick={() => setMode('replace')}>
            {bi(lang, 'Reemplazar lienzo', 'Replace canvas')}
          </button>
        </div>

        <label className="dialog-label">
          {bi(lang, 'Escribe un nombre, número CAS, SMILES, InChI, InChIKey o PubChem CID', 'Type a name, CAS number, SMILES, InChI, InChIKey, or PubChem CID')}
          {detected && <span className="detected-pill">{(lang === 'en' ? KIND_LABELS_EN : KIND_LABELS_ES)[detected]}</span>}
        </label>

        <textarea
          rows={3}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !query.includes('\n')) {
              e.preventDefault();
              void submit();
            }
          }}
          placeholder={bi(lang, 'Ej: 50-78-2 · aspirina · coumarin 153 · c1ccccc1O · InChI=1S/... · CID 2244', 'e.g. 50-78-2 · aspirin · coumarin 153 · c1ccccc1O · InChI=1S/... · CID 2244')}
          autoFocus
        />

        {suggestions.length > 0 && (
          <div className="autocomplete-list">
            {suggestions.map((item) => (
              <button key={item} onClick={() => { setQuery(item); void submit(item); }}>
                <span>{item}</span>
                <small>PubChem</small>
              </button>
            ))}
          </div>
        )}

        <label className="file-drop">
          {bi(lang, 'Abrir archivo (.mol, .sdf multi-mol, .cdxml, .xyz, .cif, .pdb, .log/.out Gaussian/ORCA, .json)', 'Open file (.mol, multi-mol .sdf, .cdxml, .xyz, .cif, .pdb, Gaussian/ORCA .log/.out, .json)')}
          <input
            type="file"
            accept=".mol,.sdf,.cdxml,.xyz,.cif,.pdb,.log,.out,.com,.gjf,.inp,.json"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void onImportFile(f, mode);
            }}
          />
        </label>

        <div className="dialog-actions">
          <button className="outline-btn" onClick={onClose}>{bi(lang, 'Cancelar', 'Cancel')}</button>
          <button className="primary-btn" disabled={!query.trim() || loading} onClick={() => void submit()}>
            {loading ? bi(lang, 'Importando…', 'Importing…') : mode === 'append' ? bi(lang, 'Añadir al lienzo', 'Add to canvas') : bi(lang, 'Importar', 'Import')}
          </button>
        </div>
      </div>
    </div>
  );
}
