'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Laptop,
  Monitor,
  Smartphone,
  Tablet,
  X,
} from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { WEBSTUDIO_BREAKPOINTS, type BreakpointId } from '@/lib/types/webstudio';
import {
  exportWebsiteBundle,
  getPageFileName,
  type ExportedWebsiteBundle,
} from '@/lib/webstudio/website-exporter';
import { useWebStudio } from './WebStudioContext';

export function PreviewModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { snapshot, projectName, activePage, assets, breakpoint } = useWebStudio();
  const [previewBp, setPreviewBp] = useState<BreakpointId>(breakpoint);
  const [previewPageId, setPreviewPageId] = useState<string>(activePage.id);
  const [bundle, setBundle] = useState<ExportedWebsiteBundle | null>(null);

  useEffect(() => {
    if (!open) return;
    let mounted = true;
    exportWebsiteBundle(snapshot, projectName, assets).then((res) => {
      if (mounted) setBundle(res);
    });
    return () => {
      mounted = false;
    };
  }, [open, snapshot, projectName, assets]);

  // Listen to internal relative HTML navigation inside preview iframe
  useEffect(() => {
    if (!open || !bundle) return;
    function onMsg(e: MessageEvent) {
      const data = e.data as { type?: string; href?: string } | null;
      if (data?.type !== 'ws-preview-nav' || !data.href) return;
      const cleanHref = data.href.replace(/^\.\//, '');
      const matched = bundle?.htmlFiles.find((h) => h.fileName === cleanHref);
      if (matched) setPreviewPageId(matched.pageId);
    }
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [open, bundle]);

  const currentFile = useMemo(() => {
    if (!bundle) return null;
    return (
      bundle.htmlFiles.find((h) => h.pageId === previewPageId) ??
      bundle.htmlFiles[0] ??
      null
    );
  }, [bundle, previewPageId]);

  const srcDocHtml = useMemo(() => {
    if (!bundle || !currentFile) return '';
    // Inline styles.css + script.js + extracted data URLs for isolated iframe live preview
    const previewNavScript = `
<script>
document.addEventListener('click', function(ev) {
  var a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
  if (!a) return;
  var href = a.getAttribute('href') || '';
  if (href.endsWith('.html')) {
    ev.preventDefault();
    window.parent.postMessage({ type: 'ws-preview-nav', href: href }, '*');
  }
});
</script>`;
    let docHtml = currentFile.html
      .replace('<link rel="stylesheet" href="./styles.css" />', `<style>${bundle.css}</style>`)
      .replace('<script src="./script.js"></script>', `<script>${bundle.js}</script>${previewNavScript}`);

    // Rehydrate extracted ./assets/* back to data URLs/original assets for sandboxed srcDoc rendering
    for (const file of bundle.files) {
      if (file.path.startsWith('assets/') && file.content instanceof Uint8Array) {
        const ext = file.path.split('.').pop() || 'png';
        const mime =
          ext === 'svg'
            ? 'image/svg+xml'
            : ext === 'woff2'
              ? 'font/woff2'
              : ext === 'ttf'
                ? 'font/ttf'
                : ext === 'jpg' || ext === 'jpeg'
                  ? 'image/jpeg'
                  : 'image/png';
        let bin = '';
        for (let i = 0; i < file.content.length; i++) {
          bin += String.fromCharCode(file.content[i]);
        }
        const b64 = typeof window !== 'undefined' ? window.btoa(bin) : '';
        if (b64) {
          docHtml = docHtml.split(`./${file.path}`).join(`data:${mime};base64,${b64}`);
        }
      }
    }
    return docHtml;
  }, [bundle, currentFile]);

  if (!open) return null;

  const bpWidth =
    WEBSTUDIO_BREAKPOINTS.find((b) => b.id === previewBp)?.width ?? 1280;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Website Live Preview"
      className="fixed inset-0 z-50 bg-[#050315]/85 backdrop-blur-sm flex flex-col"
    >
      <div className="h-12 shrink-0 bg-cl-surface border-b border-cl-border px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-cl-text-primary">
            Preview — {projectName}
          </span>
          <div className="flex items-center gap-1 ml-2">
            {snapshot.pages.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPreviewPageId(p.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  (currentFile?.pageId ?? previewPageId) === p.id
                    ? 'bg-cl-primary-solid text-white'
                    : 'bg-cl-bg text-cl-text-secondary hover:text-cl-text-primary'
                }`}
              >
                {p.name} ({getPageFileName(p)})
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-cl-border bg-cl-bg p-0.5">
          {WEBSTUDIO_BREAKPOINTS.map((b) => {
            const Icon =
              b.id === 'desktop'
                ? Monitor
                : b.id === 'laptop'
                  ? Laptop
                  : b.id === 'tablet'
                    ? Tablet
                    : Smartphone;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => setPreviewBp(b.id)}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium cursor-pointer ${
                  previewBp === b.id ? 'bg-cl-primary-solid text-white' : 'text-cl-text-secondary'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {b.shortLabel} ({b.width}px)
              </button>
            );
          })}
        </div>

        <Button
          size="sm"
          variant="outline"
          icon={<X className="h-3.5 w-3.5" />}
          onClick={onClose}
        >
          Close Preview
        </Button>
      </div>

      <div className="flex-1 overflow-auto p-6 flex justify-center items-start">
        <div
          className="bg-white rounded-xl shadow-2xl overflow-hidden border border-white/15 transition-all"
          style={{ width: `${bpWidth}px`, maxWidth: '100%', height: 'calc(100vh - 96px)' }}
        >
          {srcDocHtml ? (
            <iframe
              title="WebStudio Preview Frame"
              srcDoc={srcDocHtml}
              sandbox="allow-scripts allow-forms"
              className="w-full h-full border-0 bg-white"
            />
          ) : (
            <div className="h-full flex items-center justify-center text-sm text-slate-500">
              Generating preview bundle…
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function ExportModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { snapshot, projectName, assets } = useWebStudio();
  const [bundle, setBundle] = useState<(ExportedWebsiteBundle & { zipBytes: Uint8Array }) | null>(null);
  const [selectedPath, setSelectedPath] = useState<string>('index.html');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    exportWebsiteBundle(snapshot, projectName, assets).then((res) => {
      if (!active) return;
      setBundle(res);
      setSelectedPath(res.htmlFiles[0]?.fileName ?? 'index.html');
    });
    return () => {
      active = false;
    };
  }, [open, snapshot, projectName, assets]);

  const textFiles = useMemo(
    () => (bundle ? bundle.files.filter((f) => typeof f.content === 'string') : []),
    [bundle]
  );

  const selectedFile = textFiles.find((f) => f.path === selectedPath) ?? textFiles[0];

  function handleDownloadZip() {
    if (!bundle) return;
    const copyBytes = new Uint8Array(bundle.zipBytes.length);
    copyBytes.set(bundle.zipBytes);
    const blob = new Blob([copyBytes.buffer], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'website';
    a.href = url;
    a.download = `${slug}-webstudio-export.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Export Clean Website Bundle"
      description="Download standalone multi-page HTML, responsive CSS, interactive JS, assets, and project.json source."
      maxWidth="lg"
    >
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cl-border bg-cl-bg p-3">
          <div>
            <p className="font-semibold text-cl-text-primary">
              {bundle ? `${bundle.files.length} files packaged` : 'Building website package…'}
            </p>
            <p className="text-[11px] text-cl-text-secondary">
              Includes {snapshot.pages.length} HTML page(s), responsive media queries, interactions & assets.
            </p>
          </div>
          <Button
            size="sm"
            variant="primary"
            disabled={!bundle}
            icon={<Download className="h-3.5 w-3.5" />}
            onClick={handleDownloadZip}
          >
            Download Website (.ZIP)
          </Button>
        </div>

        {/* File Inspector */}
        {bundle && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 overflow-x-auto pb-1">
                {textFiles.map((f) => (
                  <button
                    key={f.path}
                    type="button"
                    onClick={() => setSelectedPath(f.path)}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-mono whitespace-nowrap cursor-pointer ${
                      selectedFile?.path === f.path
                        ? 'bg-cl-primary-solid text-white'
                        : 'border border-cl-border bg-cl-bg text-cl-text-secondary'
                    }`}
                  >
                    <Code2 className="h-3 w-3" />
                    {f.path}
                  </button>
                ))}
              </div>
              {selectedFile && (
                <button
                  type="button"
                  onClick={() => {
                    if (typeof selectedFile.content === 'string') {
                      void navigator.clipboard.writeText(selectedFile.content);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded border border-cl-border px-2 py-1 text-[11px] cursor-pointer shrink-0"
                >
                  {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              )}
            </div>

            <pre className="h-64 overflow-auto rounded-xl border border-cl-border bg-[#050315] p-3 text-[11px] font-mono text-indigo-100">
              {typeof selectedFile?.content === 'string' ? selectedFile.content : ''}
            </pre>
          </div>
        )}
      </div>
    </Dialog>
  );
}
