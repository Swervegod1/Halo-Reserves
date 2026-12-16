import React from 'react';
import DOMPurify from 'dompurify';
import {
  Palette,
  FolderOpen,
  FileSpreadsheet,
  Layers,
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
  Download,
  Sparkles,
  RefreshCw,
  ExternalLink,
  Check,
  Copy,
  AlertCircle,
  ShieldCheck,
  UploadCloud,
  Plus,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AppThemePreset,
  BankFormRecord,
  DriveVaultRecord,
  HaloAppState,
  XpBreakdown,
} from '../types/halo';
import {
  createBankGoogleForm,
  listGoogleDriveFiles,
  openGoogleDrivePicker,
  saveBackupToGoogleDrive,
  syncGoogleFormResponses,
  type DriveFileSummary,
} from '../lib/workspaceApi';

export const BUILTIN_THEMES: AppThemePreset[] = [
  {
    id: 'halo-obsidian',
    name: 'Halo Obsidian',
    accentHex: '#0052FF',
    secondaryHex: '#38BDF8',
    canvasHex: '#05070B',
    surfaceHex: '#0E1117',
    layoutDensity: 'balanced',
    notes: 'Coinbase-inspired obsidian canvas with electric cobalt and sovereign gold.',
  },
  {
    id: 'huawei-titanium',
    name: 'Huawei Titanium',
    accentHex: '#E5C07B',
    secondaryHex: '#38BDF8',
    canvasHex: '#07090E',
    surfaceHex: '#11151F',
    layoutDensity: 'minimal',
    notes: 'Brushed metallic champagne gold highlights with airy negative space.',
  },
  {
    id: 'quantum-emerald',
    name: 'Quantum Emerald',
    accentHex: '#10B981',
    secondaryHex: '#22D3EE',
    canvasHex: '#04090A',
    surfaceHex: '#0B1416',
    layoutDensity: 'balanced',
    notes: 'High-trust sovereign emerald inspired by private wealth terminals.',
  },
  {
    id: 'cobalt-compact',
    name: 'Cobalt Terminal',
    accentHex: '#3B82F6',
    secondaryHex: '#A855F7',
    canvasHex: '#06070F',
    surfaceHex: '#0F1322',
    layoutDensity: 'compact',
    notes: 'High-density cobalt workspace for power lenders and active gig earners.',
  },
];

function createDefaultLayeredSvg(handle: string, xpScore: number, accentHex: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 380" width="640" height="380">
  <defs>
    <linearGradient id="haloCardBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0B101C" />
      <stop offset="55%" stop-color="#111A2E" />
      <stop offset="100%" stop-color="#070A12" />
    </linearGradient>
    <linearGradient id="haloGold" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#F6D992" />
      <stop offset="100%" stop-color="#C89B4F" />
    </linearGradient>
  </defs>
  <g id="layer-backdrop" data-layer-name="Card Backdrop">
    <rect x="12" y="12" width="616" height="356" rx="28" fill="url(#haloCardBg)" stroke="${accentHex}" stroke-opacity="0.45" stroke-width="2" />
  </g>
  <g id="layer-pattern" data-layer-name="Geometric Lattice">
    <circle cx="520" cy="86" r="130" fill="${accentHex}" fill-opacity="0.14" />
    <circle cx="110" cy="315" r="110" fill="#E5C07B" fill-opacity="0.09" />
    <path d="M40 270 Q210 210 380 275 T600 245" fill="none" stroke="${accentHex}" stroke-opacity="0.35" stroke-width="2" />
    <path d="M40 295 Q220 240 400 295 T600 272" fill="none" stroke="#E5C07B" stroke-opacity="0.22" stroke-width="1.5" />
  </g>
  <g id="layer-emblem" data-layer-name="Halo Crest Emblem">
    <ellipse cx="92" cy="74" rx="34" ry="11" fill="none" stroke="url(#haloGold)" stroke-width="3.5" />
    <rect x="66" y="96" width="52" height="36" rx="8" fill="#172033" stroke="#E5C07B" stroke-opacity="0.55" stroke-width="1.5" />
    <line x1="66" y1="114" x2="118" y2="114" stroke="#E5C07B" stroke-opacity="0.45" stroke-width="1.2" />
    <line x1="92" y1="96" x2="92" y2="132" stroke="#E5C07B" stroke-opacity="0.45" stroke-width="1.2" />
  </g>
  <g id="layer-typography" data-layer-name="Member Typography">
    <text id="svg-title" x="148" y="84" fill="#E5C07B" font-family="system-ui, sans-serif" font-size="18" font-weight="700" letter-spacing="4">HALO RESERVE</text>
    <text id="svg-subtitle" x="148" y="108" fill="#94A3B8" font-family="system-ui, sans-serif" font-size="12" font-weight="600" letter-spacing="1.5">QUANTUM SOCIAL TRUST CARD</text>
    <text id="svg-handle" x="66" y="218" fill="#FFFFFF" font-family="ui-monospace, monospace" font-size="30" font-weight="700">${handle}</text>
    <text id="svg-xp" x="66" y="256" fill="${accentHex}" font-family="ui-monospace, monospace" font-size="22" font-weight="700">${xpScore.toLocaleString()} XP · VERIFIED</text>
    <text id="svg-footer" x="66" y="326" fill="#94A3B8" font-family="ui-monospace, monospace" font-size="12">BALANCE HIDDEN · ML-KEM-1024 + ML-DSA-87</text>
  </g>
  <g id="layer-accents" data-layer-name="Metallic Highlights">
    <rect x="466" y="288" width="114" height="44" rx="22" fill="${accentHex}" fill-opacity="0.2" stroke="${accentHex}" stroke-width="1.5" />
    <text x="523" y="315" text-anchor="middle" fill="#FFFFFF" font-family="system-ui, sans-serif" font-size="13" font-weight="700">PRIME TIER</text>
  </g>
</svg>`;
}

interface LayerInfo {
  id: string;
  label: string;
  visible: boolean;
}

interface WorkspaceStudioViewProps {
  state: HaloAppState;
  breakdown: XpBreakdown;
  user: User | null;
  workspaceToken: string | null;
  savedThemes: AppThemePreset[];
  activeTheme: AppThemePreset;
  bankForms: BankFormRecord[];
  driveItems: DriveVaultRecord[];
  onSignInGoogle: () => Promise<void>;
  onSelectTheme: (theme: AppThemePreset) => void;
  onSaveCustomTheme: (theme: AppThemePreset) => Promise<void>;
  onChangeDensity: (density: HaloAppState['layoutDensity']) => void;
  onAddBankForm: (form: BankFormRecord) => Promise<void>;
  onUpdateBankFormCount: (formId: string, count: number) => Promise<void>;
  onAddDriveItem: (item: DriveVaultRecord) => Promise<void>;
}

export const WorkspaceStudioView: React.FC<WorkspaceStudioViewProps> = ({
  state,
  breakdown,
  user,
  workspaceToken,
  savedThemes,
  activeTheme,
  bankForms,
  driveItems,
  onSignInGoogle,
  onSelectTheme,
  onSaveCustomTheme,
  onChangeDensity,
  onAddBankForm,
  onUpdateBankFormCount,
  onAddDriveItem,
}) => {
  const [studioTab, setStudioTab] = React.useState<'themes' | 'svg' | 'forms'>('themes');

  // Google Drive state
  const [driveSearch, setDriveSearch] = React.useState('');
  const [driveFiles, setDriveFiles] = React.useState<DriveFileSummary[]>([]);
  const [driveLoading, setDriveLoading] = React.useState(false);
  const [driveError, setDriveError] = React.useState<string | null>(null);
  const [driveMessage, setDriveMessage] = React.useState<string | null>(null);
  const [aiThemeLoading, setAiThemeLoading] = React.useState(false);
  const [aiDesignPrompt, setAiDesignPrompt] = React.useState(
    'Luxury obsidian banking card, brushed titanium gold, clean electric blue accents',
  );

  // Explicit confirmation modal for any Drive/Forms mutation
  const [pendingAction, setPendingAction] = React.useState<{
    title: string;
    description: string;
    confirmLabel: string;
    run: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = React.useState(false);

  // Editable SVG Studio state
  const [svgPrompt, setSvgPrompt] = React.useState(
    'Brushed obsidian titanium card with luminous cobalt lattice and sovereign gold halo ring',
  );
  const [rawSvg, setRawSvg] = React.useState<string>(() =>
    createDefaultLayeredSvg(state.handle, breakdown.finalXp, activeTheme.accentHex),
  );
  const [svgTitle, setSvgTitle] = React.useState('Halo Sovereign Social Card');
  const [svgGenerating, setSvgGenerating] = React.useState(false);
  const [svgError, setSvgError] = React.useState<string | null>(null);
  const [layerOrder, setLayerOrder] = React.useState<LayerInfo[]>([
    { id: 'layer-backdrop', label: 'Card Backdrop', visible: true },
    { id: 'layer-pattern', label: 'Geometric Lattice', visible: true },
    { id: 'layer-emblem', label: 'Halo Crest Emblem', visible: true },
    { id: 'layer-typography', label: 'Member Typography', visible: true },
    { id: 'layer-accents', label: 'Metallic Highlights', visible: true },
  ]);
  const [svgCardTitle, setSvgCardTitle] = React.useState('HALO RESERVE');
  const [svgCardHandle, setSvgCardHandle] = React.useState(state.handle);
  const [svgCardXpText, setSvgCardXpText] = React.useState(
    `${breakdown.finalXp.toLocaleString()} XP · VERIFIED`,
  );
  const [svgAccentHex, setSvgAccentHex] = React.useState(activeTheme.accentHex);

  // Google Forms state
  const [selectedWorkflow, setSelectedWorkflow] =
    React.useState<BankFormRecord['workflowType']>('XP_VOUCH');
  const [formsError, setFormsError] = React.useState<string | null>(null);
  const [formsMessage, setFormsMessage] = React.useState<string | null>(null);
  const [syncingFormId, setSyncingFormId] = React.useState<string | null>(null);
  const [formSnippets, setFormSnippets] = React.useState<Record<string, string[]>>({});
  const [copiedFormId, setCopiedFormId] = React.useState<string | null>(null);

  const allThemes = React.useMemo(() => {
    const map = new Map<string, AppThemePreset>();
    for (const t of BUILTIN_THEMES) map.set(t.id, t);
    for (const t of savedThemes) map.set(t.id, t);
    return Array.from(map.values());
  }, [savedThemes]);

  // Transform sanitized SVG cleanly with layer visibility, ordering, text copy, and accent restyling
  const renderedSafeSvg = React.useMemo(() => {
    try {
      const sanitized = DOMPurify.sanitize(rawSvg, { USE_PROFILES: { svg: true } });
      const parser = new DOMParser();
      const doc = parser.parseFromString(sanitized, 'image/svg+xml');
      const svgEl = doc.querySelector('svg');
      if (!svgEl) return sanitized;

      svgEl.setAttribute('class', 'w-full h-auto rounded-2xl block');

      // Reorder and toggle <g> layers cleanly
      const existingGroups = new Map<string, Element>();
      svgEl.querySelectorAll(':scope > g[id]').forEach((g) => {
        existingGroups.set(g.id, g);
      });

      for (const layer of layerOrder) {
        const g = existingGroups.get(layer.id);
        if (g) {
          g.setAttribute('display', layer.visible ? 'inline' : 'none');
          svgEl.appendChild(g);
        }
      }

      // Live <text> edits
      const titleEl = svgEl.querySelector('#svg-title');
      if (titleEl) titleEl.textContent = svgCardTitle;
      const handleEl = svgEl.querySelector('#svg-handle');
      if (handleEl) handleEl.textContent = svgCardHandle;
      const xpEl = svgEl.querySelector('#svg-xp');
      if (xpEl) {
        xpEl.textContent = svgCardXpText;
        xpEl.setAttribute('fill', svgAccentHex);
      }

      // Restyle primary accent strokes/fills if using default accent
      svgEl.querySelectorAll('[stroke="#0052FF"], [stroke="#3B82F6"], [stroke="#10B981"], [stroke="#E5C07B"]').forEach((el) => {
        if (el.closest('#layer-backdrop') || el.closest('#layer-accents')) {
          el.setAttribute('stroke', svgAccentHex);
        }
      });

      const serialized = new XMLSerializer().serializeToString(svgEl);
      return DOMPurify.sanitize(serialized, { USE_PROFILES: { svg: true } });
    } catch {
      return DOMPurify.sanitize(rawSvg, { USE_PROFILES: { svg: true } });
    }
  }, [rawSvg, layerOrder, svgCardTitle, svgCardHandle, svgCardXpText, svgAccentHex]);

  const handleLoadDriveFiles = async () => {
    if (!workspaceToken) {
      setDriveError('Sign in with Google above to browse your Google Drive.');
      return;
    }
    setDriveLoading(true);
    setDriveError(null);
    setDriveMessage(null);
    try {
      const files = await listGoogleDriveFiles(workspaceToken, driveSearch);
      setDriveFiles(files);
      setDriveMessage(`Loaded ${files.length} recent file${files.length === 1 ? '' : 's'} from Google Drive.`);
    } catch (err) {
      setDriveError(err instanceof Error ? err.message : 'Unable to read Google Drive.');
    } finally {
      setDriveLoading(false);
    }
  };

  const handleOpenPicker = async (category: DriveVaultRecord['category']) => {
    if (!workspaceToken) {
      setDriveError('Sign in with Google first to open Google Picker.');
      return;
    }
    setDriveError(null);
    try {
      const picked = await openGoogleDrivePicker(workspaceToken, category);
      if (picked) {
        await onAddDriveItem(picked);
        setDriveMessage(`Attached "${picked.name}" via Google Picker.`);
      }
    } catch (err) {
      setDriveError(err instanceof Error ? err.message : 'Google Picker failed to open.');
    }
  };

  const requestDriveBackup = () => {
    if (!workspaceToken) {
      setDriveError('Sign in with Google first to save a backup to Google Drive.');
      return;
    }
    setPendingAction({
      title: 'Save Backup File to Google Drive',
      description: `This will create a new JSON file ("halo-reserve-snapshot-${state.handle.replace('@', '')}.json") inside your Google Drive containing your current theme and XP summary.`,
      confirmLabel: 'Create Drive File',
      run: async () => {
        const payload = JSON.stringify(
          {
            handle: state.handle,
            xpScore: breakdown.finalXp,
            tier: breakdown.tierName,
            activeTheme,
            exportedAtIso: new Date().toISOString(),
          },
          null,
          2,
        );
        const created = await saveBackupToGoogleDrive(
          workspaceToken,
          `halo-reserve-snapshot-${state.handle.replace('@', '')}.json`,
          payload,
        );
        await onAddDriveItem({
          id: `drv_${created.id.slice(0, 20)}`,
          driveFileId: created.id,
          name: created.name,
          mimeType: created.mimeType,
          webViewLink: created.webViewLink,
          category: 'BANK_EXPORT',
          createdAtIso: new Date().toISOString(),
        });
        setDriveMessage(`Saved "${created.name}" to Google Drive.`);
      },
    });
  };

  const handleGenerateAiThemes = async () => {
    setAiThemeLoading(true);
    setDriveError(null);
    try {
      const driveContext =
        driveFiles.length > 0
          ? `Drive files: ${driveFiles.slice(0, 5).map((f) => f.name).join(', ')}. Notes: ${aiDesignPrompt}`
          : aiDesignPrompt;
      const resp = await fetch('/api/ai/design-ideas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileContext: driveContext }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || `Design Advisor returned ${resp.status}`);
      }
      const generated = Array.isArray(data.themes) ? data.themes : [];
      if (generated.length === 0) {
        throw new Error('No theme suggestions were returned.');
      }
      for (const item of generated) {
        const preset: AppThemePreset = {
          id: `theme_${item.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 24)}_${Math.floor(Math.random() * 900 + 100)}`,
          name: String(item.name || 'AI Palette'),
          accentHex: /^#[0-9a-fA-F]{6}$/.test(item.accentHex) ? item.accentHex : '#0052FF',
          secondaryHex: /^#[0-9a-fA-F]{6}$/.test(item.secondaryHex) ? item.secondaryHex : '#38BDF8',
          canvasHex: /^#[0-9a-fA-F]{6}$/.test(item.canvasHex) ? item.canvasHex : '#05070B',
          surfaceHex: /^#[0-9a-fA-F]{6}$/.test(item.surfaceHex) ? item.surfaceHex : '#0E1117',
          layoutDensity:
            item.layoutDensity === 'minimal' || item.layoutDensity === 'compact'
              ? item.layoutDensity
              : 'balanced',
          notes: item.notes ? String(item.notes) : undefined,
        };
        await onSaveCustomTheme(preset);
      }
      setDriveMessage(`Generated ${generated.length} custom Halo Reserve themes. Click any preset to apply live.`);
    } catch (err) {
      setDriveError(err instanceof Error ? err.message : 'Unable to generate AI design themes.');
    } finally {
      setAiThemeLoading(false);
    }
  };

  const handleGenerateLayeredSvg = async (e: React.FormEvent) => {
    e.preventDefault();
    setSvgGenerating(true);
    setSvgError(null);
    try {
      const resp = await fetch('/api/ai/svg-layers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: svgPrompt,
          handle: svgCardHandle,
          xpScore: breakdown.finalXp,
          accentHex: svgAccentHex,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || `SVG Studio returned ${resp.status}`);
      }
      setRawSvg(data.svg);
      setSvgTitle(data.title || 'AI Layered Halo Card');
      // Parse discovered <g id="..."> layers cleanly
      const clean = DOMPurify.sanitize(data.svg, { USE_PROFILES: { svg: true } });
      const parser = new DOMParser();
      const doc = parser.parseFromString(clean, 'image/svg+xml');
      const groups = Array.from(doc.querySelectorAll('svg > g[id]')).map((g) => ({
        id: g.id,
        label: g.getAttribute('data-layer-name') || g.id.replace(/^layer-/, ''),
        visible: true,
      }));
      if (groups.length > 0) {
        setLayerOrder(groups);
      }
    } catch (err) {
      setSvgError(err instanceof Error ? err.message : 'Failed to generate layered SVG.');
    } finally {
      setSvgGenerating(false);
    }
  };

  const handleMoveLayer = (idx: number, dir: -1 | 1) => {
    setLayerOrder((prev) => {
      const nextIdx = idx + dir;
      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
  };

  const handleExportSvg = () => {
    const blob = new Blob([renderedSafeSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${svgTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.svg`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const requestCreateGoogleForm = () => {
    if (!workspaceToken) {
      setFormsError('Sign in with Google first to create a live Google Form.');
      return;
    }
    setPendingAction({
      title: 'Create New Google Form in Your Account',
      description: `This will create a live Google Form for "${selectedWorkflow.replace('_', ' ')}" under your Google account and save its link to your private Halo Reserve workspace.`,
      confirmLabel: 'Create Google Form',
      run: async () => {
        const created = await createBankGoogleForm(workspaceToken, selectedWorkflow, state.handle);
        await onAddBankForm(created);
        setFormsMessage(`Created Google Form "${created.title}". Share the link to collect live responses.`);
      },
    });
  };

  const handleSyncForm = async (form: BankFormRecord) => {
    if (!workspaceToken) {
      setFormsError('Sign in with Google to sync live Google Form responses.');
      return;
    }
    setSyncingFormId(form.formId);
    setFormsError(null);
    try {
      const res = await syncGoogleFormResponses(workspaceToken, form.formId);
      await onUpdateBankFormCount(form.formId, res.count);
      setFormSnippets((prev) => ({ ...prev, [form.formId]: res.latestSnippets }));
      setFormsMessage(`Synced ${res.count} live response${res.count === 1 ? '' : 's'} from "${form.title}".`);
    } catch (err) {
      setFormsError(err instanceof Error ? err.message : 'Unable to sync Google Form responses.');
    } finally {
      setSyncingFormId(null);
    }
  };

  const executeConfirmedAction = async () => {
    if (!pendingAction) return;
    setConfirmBusy(true);
    setDriveError(null);
    setFormsError(null);
    try {
      await pendingAction.run();
      setPendingAction(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Action failed.';
      setDriveError(msg);
      setFormsError(msg);
      setPendingAction(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Segmented Studio Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Workspace Studio Tabs"
          className="inline-flex flex-wrap items-center gap-1 p-1.5 sm:p-1 rounded-2xl sm:rounded-full bg-[#0E1117] border border-[#222938]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={studioTab === 'themes'}
            onClick={() => setStudioTab('themes')}
            className={`min-h-[40px] px-4 py-2 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
              studioTab === 'themes'
                ? 'bg-[#0052FF] text-white'
                : 'text-[#8B95A7] hover:text-white'
            }`}
          >
            <Palette className="w-4 h-4" />
            Themes & Drive
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={studioTab === 'svg'}
            onClick={() => setStudioTab('svg')}
            className={`min-h-[40px] px-4 py-2 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
              studioTab === 'svg'
                ? 'bg-[#0052FF] text-white'
                : 'text-[#8B95A7] hover:text-white'
            }`}
          >
            <Layers className="w-4 h-4" />
            Editable SVG Studio
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={studioTab === 'forms'}
            onClick={() => setStudioTab('forms')}
            className={`min-h-[40px] px-4 py-2 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
              studioTab === 'forms'
                ? 'bg-[#0052FF] text-white'
                : 'text-[#8B95A7] hover:text-white'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            Google Forms Engine
          </button>
        </div>

        {!user && (
          <button
            type="button"
            onClick={onSignInGoogle}
            className="min-h-[42px] px-4 py-2 rounded-full bg-white hover:bg-white/90 text-[#1F1F1F] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors shrink-0"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
              />
            </svg>
            Sign in with Google for Drive & Forms
          </button>
        )}
      </div>

      {/* TAB 1: THEMES, GOOGLE DRIVE & GOOGLE PICKER */}
      {studioTab === 'themes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Live Theme & Layout Density Controls */}
          <section className="lg:col-span-6 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-5">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                App Color Schemes & Layout Density
              </h2>
              <p className="text-xs text-[#8B95A7] mt-1">
                Switch palettes instantaneously or generate custom themes inspired by your Google Drive moodboards.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {allThemes.map((theme) => {
                const isActive = activeTheme.id === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => onSelectTheme(theme)}
                    className={`p-4 rounded-2xl text-left border transition-colors ${
                      isActive
                        ? 'bg-[#161B26] border-white/40'
                        : 'bg-[#05070B] border-[#222938] hover:border-[#334155]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white">{theme.name}</span>
                      {isActive && <Check className="w-4 h-4 text-[#22C55E]" />}
                    </div>
                    <div className="flex items-center gap-2 mt-2.5">
                      <span
                        className="w-5 h-5 rounded-full border border-white/20"
                        style={{ backgroundColor: theme.canvasHex }}
                      />
                      <span
                        className="w-5 h-5 rounded-full border border-white/20"
                        style={{ backgroundColor: theme.surfaceHex }}
                      />
                      <span
                        className="w-5 h-5 rounded-full border border-white/20"
                        style={{ backgroundColor: theme.accentHex }}
                      />
                      <span
                        className="w-5 h-5 rounded-full border border-white/20"
                        style={{ backgroundColor: theme.secondaryHex }}
                      />
                    </div>
                    {theme.notes && (
                      <p className="text-[11px] text-[#8B95A7] mt-2 line-clamp-2">{theme.notes}</p>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="space-y-2 pt-2 border-t border-[#1B202C]">
              <span className="block text-xs text-[#8B95A7]">Layout Density</span>
              <div className="grid grid-cols-3 gap-2">
                {(['balanced', 'minimal', 'compact'] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => onChangeDensity(d)}
                    className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold capitalize transition-colors ${
                      state.layoutDensity === d
                        ? 'bg-[#0052FF]/20 border-[#0052FF] text-white'
                        : 'bg-[#05070B] border-[#222938] text-[#8B95A7] hover:text-white'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-[#1B202C]">
              <label htmlFor="ai-design-prompt" className="block text-xs font-semibold text-white">
                AI Design & Color Scheme Generator (Gemini 4 Hydrogen)
              </label>
              <textarea
                id="ai-design-prompt"
                rows={2}
                value={aiDesignPrompt}
                onChange={(e) => setAiDesignPrompt(e.target.value)}
                className="w-full p-3 rounded-xl bg-[#05070B] border border-[#222938] text-xs text-white focus:outline-none focus:border-[#0052FF]"
              />
              <button
                type="button"
                disabled={aiThemeLoading}
                onClick={handleGenerateAiThemes}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-full bg-white hover:bg-white/90 disabled:opacity-50 text-[#05070B] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                {aiThemeLoading ? 'Generating Palettes...' : 'Generate 3 AI Themes from Moodboard'}
              </button>
            </div>
          </section>

          {/* Right: Google Drive + Google Picker Vault */}
          <section className="lg:col-span-6 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  Google Drive & Google Picker
                </h2>
                <p className="text-xs text-[#8B95A7] mt-1">
                  Pick moodboards, diplomas, or asset deeds directly from Drive, or back up your Halo Reserve snapshot.
                </p>
              </div>
              <FolderOpen className="w-5 h-5 text-[#38BDF8] shrink-0" />
            </div>

            {driveError && (
              <div
                role="alert"
                className="p-3 rounded-2xl bg-[#F43F5E]/10 border border-[#F43F5E]/30 text-xs text-[#F43F5E] flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{driveError}</span>
              </div>
            )}
            {driveMessage && (
              <div className="p-3 rounded-2xl bg-[#22C55E]/10 border border-[#22C55E]/30 text-xs text-[#22C55E]">
                {driveMessage}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleOpenPicker('DESIGN_MOODBOARD')}
                className="min-h-[44px] px-4 py-2.5 rounded-full bg-[#0052FF] hover:bg-[#1A66FF] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <FolderOpen className="w-4 h-4" />
                Open Google Picker
              </button>
              <button
                type="button"
                onClick={requestDriveBackup}
                className="min-h-[44px] px-4 py-2.5 rounded-full bg-[#161B26] hover:bg-[#222938] border border-[#222938] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <UploadCloud className="w-4 h-4" />
                Backup Snapshot to Drive
              </button>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                aria-label="Search Google Drive files"
                value={driveSearch}
                onChange={(e) => setDriveSearch(e.target.value)}
                placeholder="Search Drive files (e.g. brand, logo, deed, diploma)..."
                className="flex-1 h-11 px-3.5 rounded-xl bg-[#05070B] border border-[#222938] text-xs text-white focus:outline-none focus:border-[#0052FF]"
              />
              <button
                type="button"
                disabled={driveLoading}
                onClick={handleLoadDriveFiles}
                className="min-h-[44px] px-4 rounded-xl bg-[#161B26] hover:bg-[#222938] border border-[#222938] text-xs font-semibold text-white shrink-0"
              >
                {driveLoading ? 'Loading...' : 'Browse Drive'}
              </button>
            </div>

            {driveFiles.length > 0 && (
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                <div className="text-[11px] font-semibold text-[#8B95A7] uppercase tracking-wider">
                  Recent Google Drive Files
                </div>
                {driveFiles.map((file) => (
                  <div
                    key={file.id}
                    className="p-3 rounded-xl bg-[#05070B] border border-[#222938] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-white truncate">{file.name}</div>
                      <div className="text-[11px] text-[#8B95A7] truncate">{file.mimeType}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onAddDriveItem({
                          id: `drv_${file.id.slice(0, 20)}`,
                          driveFileId: file.id,
                          name: file.name,
                          mimeType: file.mimeType,
                          webViewLink: file.webViewLink,
                          category: 'DESIGN_MOODBOARD',
                          createdAtIso: new Date().toISOString(),
                        })
                      }
                      className="px-3 py-1.5 rounded-full bg-[#0052FF]/15 text-[#38BDF8] font-semibold shrink-0 hover:bg-[#0052FF]/25"
                    >
                      Pin
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2 pt-2 border-t border-[#1B202C]">
              <div className="text-xs font-semibold text-white">
                Pinned Drive Vault Items ({driveItems.length})
              </div>
              {driveItems.length === 0 ? (
                <p className="text-xs text-[#8B95A7]">
                  No Drive files pinned yet. Use Google Picker above to attach moodboards or credential docs.
                </p>
              ) : (
                <div className="space-y-2">
                  {driveItems.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 rounded-xl bg-[#05070B] border border-[#222938] flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">{item.name}</div>
                        <div className="text-[11px] text-[#8B95A7] font-mono">{item.category}</div>
                      </div>
                      {item.webViewLink && (
                        <a
                          href={item.webViewLink}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#38BDF8] hover:underline inline-flex items-center gap-1 shrink-0"
                        >
                          Open <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: EDITABLE LAYERED SVG STUDIO */}
      {studioTab === 'svg' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Live SVG Canvas + Prompt Generator */}
          <div className="lg:col-span-7 space-y-5">
            <section className="rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-white">{svgTitle}</h2>
                  <p className="text-xs text-[#8B95A7] mt-0.5">
                    Sanitized multi-layer vector card. Toggle layers, reorder depth, edit text copy, and export .SVG.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportSvg}
                  className="min-h-[40px] px-4 py-2 rounded-full bg-white hover:bg-white/90 text-[#05070B] text-xs font-bold inline-flex items-center gap-2 shrink-0 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export .SVG
                </button>
              </div>

              <div
                data-testid="editable-svg-preview"
                className="p-4 rounded-2xl bg-[#05070B] border border-[#222938]"
                dangerouslySetInnerHTML={{ __html: renderedSafeSvg }}
              />

              <form onSubmit={handleGenerateLayeredSvg} className="space-y-3 pt-2 border-t border-[#1B202C]">
                <label htmlFor="svg-prompt" className="block text-xs font-semibold text-white">
                  Generate New Editable Layered SVG with AI
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="svg-prompt"
                    type="text"
                    value={svgPrompt}
                    onChange={(e) => setSvgPrompt(e.target.value)}
                    placeholder="Describe your custom Halo Reserve Social Score card..."
                    className="flex-1 h-11 px-3.5 rounded-xl bg-[#05070B] border border-[#222938] text-xs text-white focus:outline-none focus:border-[#0052FF]"
                  />
                  <button
                    type="submit"
                    disabled={svgGenerating}
                    className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#0052FF] hover:bg-[#1A66FF] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shrink-0"
                  >
                    <Sparkles className="w-4 h-4" />
                    {svgGenerating ? 'Generating Layers...' : 'Generate SVG'}
                  </button>
                </div>
                {svgError && (
                  <div role="alert" className="text-xs text-[#F43F5E] flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{svgError}</span>
                  </div>
                )}
              </form>
            </section>
          </div>

          {/* Right: Layer Toggles, Reordering & Live Text/Color Controls */}
          <section className="lg:col-span-5 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-5">
            <div>
              <h3 className="font-display text-base font-bold text-white">
                Vector Layers ({layerOrder.length})
              </h3>
              <p className="text-xs text-[#8B95A7] mt-0.5">
                Toggle visibility or rearrange &lt;g&gt; stacking order live.
              </p>
            </div>

            <div className="space-y-2">
              {layerOrder.map((layer, idx) => (
                <div
                  key={layer.id}
                  className="p-3 rounded-xl bg-[#05070B] border border-[#222938] flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      aria-label={`${layer.visible ? 'Hide' : 'Show'} ${layer.label}`}
                      onClick={() =>
                        setLayerOrder((prev) =>
                          prev.map((l) =>
                            l.id === layer.id ? { ...l, visible: !l.visible } : l,
                          ),
                        )
                      }
                      className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                        layer.visible
                          ? 'bg-[#0052FF]/20 text-[#38BDF8]'
                          : 'bg-[#161B26] text-[#8B95A7]'
                      }`}
                    >
                      {layer.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                    </button>
                    <span
                      className={`text-xs font-semibold truncate ${
                        layer.visible ? 'text-white' : 'text-[#8B95A7] line-through'
                      }`}
                    >
                      {layer.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label={`Move ${layer.label} up`}
                      disabled={idx === 0}
                      onClick={() => handleMoveLayer(idx, -1)}
                      className="w-8 h-8 rounded-lg bg-[#161B26] hover:bg-[#222938] disabled:opacity-30 text-white flex items-center justify-center"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${layer.label} down`}
                      disabled={idx === layerOrder.length - 1}
                      onClick={() => handleMoveLayer(idx, 1)}
                      className="w-8 h-8 rounded-lg bg-[#161B26] hover:bg-[#222938] disabled:opacity-30 text-white flex items-center justify-center"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-3 pt-3 border-t border-[#1B202C]">
              <h4 className="text-xs font-semibold text-white">Live Text & Accent Editor</h4>
              <div className="space-y-1.5">
                <label htmlFor="svg-edit-title" className="block text-[11px] text-[#8B95A7]">
                  Card Header Text
                </label>
                <input
                  id="svg-edit-title"
                  type="text"
                  value={svgCardTitle}
                  onChange={(e) => setSvgCardTitle(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#05070B] border border-[#222938] text-xs font-mono text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <label htmlFor="svg-edit-handle" className="block text-[11px] text-[#8B95A7]">
                    Member Handle
                  </label>
                  <input
                    id="svg-edit-handle"
                    type="text"
                    value={svgCardHandle}
                    onChange={(e) => setSvgCardHandle(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-[#05070B] border border-[#222938] text-xs font-mono text-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="svg-edit-color" className="block text-[11px] text-[#8B95A7]">
                    Accent Color
                  </label>
                  <div className="flex items-center gap-2 h-10 px-2.5 rounded-xl bg-[#05070B] border border-[#222938]">
                    <input
                      id="svg-edit-color"
                      type="color"
                      value={svgAccentHex}
                      onChange={(e) => setSvgAccentHex(e.target.value)}
                      className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                    />
                    <span className="text-xs font-mono text-white">{svgAccentHex}</span>
                  </div>
                </div>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="svg-edit-xp" className="block text-[11px] text-[#8B95A7]">
                  XP Badge Copy
                </label>
                <input
                  id="svg-edit-xp"
                  type="text"
                  value={svgCardXpText}
                  onChange={(e) => setSvgCardXpText(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#05070B] border border-[#222938] text-xs font-mono text-white"
                />
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: GOOGLE FORMS BANK ENGINE */}
      {studioTab === 'forms' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Form Builder Launcher */}
          <section className="lg:col-span-5 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-4">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Google Forms Bank Workflows
              </h2>
              <p className="text-xs text-[#8B95A7] mt-1">
                Launch real, shareable Google Forms directly from Halo Reserve to collect +1 XP vouches, friend loan requests, or private asset appraisals.
              </p>
            </div>

            <div className="space-y-2">
              {(
                [
                  {
                    id: 'XP_VOUCH',
                    title: '+1 XP Friend Vouch Collector',
                    desc: 'Let friends & clients submit structured testimonials that feed your Social Score.',
                  },
                  {
                    id: 'LOAN_INTAKE',
                    title: 'P2P Friend Loan Application',
                    desc: 'Collect amount, repayment term, and gig payout stream details.',
                  },
                  {
                    id: 'ASSET_VERIFY',
                    title: 'Private Asset Appraisal Intake',
                    desc: 'Gather home equity, 401(k), or vehicle deed references privately.',
                  },
                  {
                    id: 'DISPUTE_EVIDENCE',
                    title: 'Fair Dispute Evidence Packet',
                    desc: 'Standardize receipt IDs and timelines for staked arbitration.',
                  },
                ] as const
              ).map((wf) => (
                <button
                  key={wf.id}
                  type="button"
                  onClick={() => setSelectedWorkflow(wf.id)}
                  className={`w-full p-3.5 rounded-2xl text-left border transition-colors ${
                    selectedWorkflow === wf.id
                      ? 'bg-[#0052FF]/15 border-[#0052FF] text-white'
                      : 'bg-[#05070B] border-[#222938] text-[#8B95A7] hover:text-white'
                  }`}
                >
                  <div className="text-xs font-bold text-white">{wf.title}</div>
                  <div className="text-[11px] text-[#8B95A7] mt-0.5">{wf.desc}</div>
                </button>
              ))}
            </div>

            {formsError && (
              <div
                role="alert"
                className="p-3 rounded-2xl bg-[#F43F5E]/10 border border-[#F43F5E]/30 text-xs text-[#F43F5E] flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formsError}</span>
              </div>
            )}
            {formsMessage && (
              <div className="p-3 rounded-2xl bg-[#22C55E]/10 border border-[#22C55E]/30 text-xs text-[#22C55E]">
                {formsMessage}
              </div>
            )}

            <button
              type="button"
              onClick={requestCreateGoogleForm}
              className="w-full min-h-[46px] px-4 py-2.5 rounded-full bg-[#0052FF] hover:bg-[#1A66FF] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Create Live Google Form
            </button>
          </section>

          {/* Right: Linked Forms & Response Sync */}
          <section className="lg:col-span-7 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">
                Your Linked Halo Bank Forms ({bankForms.length})
              </h3>
              <span className="text-xs text-[#8B95A7]">Live Google Forms API</span>
            </div>

            {bankForms.length === 0 ? (
              <div className="p-6 rounded-2xl bg-[#05070B] border border-[#222938] text-center space-y-2">
                <FileSpreadsheet className="w-8 h-8 text-[#38BDF8] mx-auto" />
                <div className="text-sm font-semibold text-white">No Google Forms Created Yet</div>
                <p className="text-xs text-[#8B95A7] max-w-sm mx-auto">
                  Choose a workflow on the left and click Create Live Google Form to generate a real form in your Google account.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {bankForms.map((form) => (
                  <div
                    key={form.id}
                    className="p-4 rounded-2xl bg-[#05070B] border border-[#222938] space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-white">{form.title}</div>
                        <div className="text-[11px] font-mono text-[#8B95A7] mt-0.5">
                          {form.workflowType} · {form.responseCount} responses synced
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(form.responderUri).catch(() => undefined);
                            setCopiedFormId(form.id);
                            setTimeout(() => setCopiedFormId(null), 2000);
                          }}
                          className="min-h-[36px] px-3 py-1.5 rounded-full bg-[#161B26] hover:bg-[#222938] text-xs font-semibold text-white inline-flex items-center gap-1.5"
                        >
                          {copiedFormId === form.id ? (
                            <Check className="w-3.5 h-3.5 text-[#22C55E]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          {copiedFormId === form.id ? 'Copied' : 'Share Link'}
                        </button>
                        <button
                          type="button"
                          disabled={syncingFormId === form.formId}
                          onClick={() => handleSyncForm(form)}
                          className="min-h-[36px] px-3 py-1.5 rounded-full bg-[#0052FF]/20 hover:bg-[#0052FF]/30 text-xs font-semibold text-[#38BDF8] inline-flex items-center gap-1.5"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${syncingFormId === form.formId ? 'animate-spin' : ''}`}
                          />
                          Sync Responses
                        </button>
                      </div>
                    </div>

                    {formSnippets[form.formId] && formSnippets[form.formId].length > 0 && (
                      <div className="space-y-1.5 pt-2 border-t border-[#1B202C]">
                        <div className="text-[11px] font-semibold text-[#8B95A7]">
                          Latest Submitted Responses
                        </div>
                        {formSnippets[form.formId].map((snip, i) => (
                          <div key={i} className="text-xs text-white/85 bg-[#0E1117] px-3 py-2 rounded-xl">
                            {snip}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Explicit Confirmation Modal Before Any Drive / Forms Mutation */}
      {pendingAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-workspace-title"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="max-w-md w-full rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-[#38BDF8]">
              <ShieldCheck className="w-5 h-5 shrink-0" />
              <h3 id="confirm-workspace-title" className="font-display text-base font-bold text-white">
                {pendingAction.title}
              </h3>
            </div>
            <p className="text-sm text-[#8B95A7] leading-relaxed">{pendingAction.description}</p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setPendingAction(null)}
                className="min-h-[42px] px-4 py-2 rounded-full bg-[#161B26] hover:bg-[#222938] text-xs font-semibold text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={executeConfirmedAction}
                className="min-h-[42px] px-5 py-2 rounded-full bg-[#0052FF] hover:bg-[#1A66FF] disabled:opacity-50 text-xs font-bold text-white"
              >
                {confirmBusy ? 'Working...' : pendingAction.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
