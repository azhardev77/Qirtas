'use client';

import { useEffect, useRef, useState } from 'react';

type LinkOverlay = {
  id: string;
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
  targetPage?: number;
  externalUrl?: string;
  label: string;
};

type InlinePdfViewerProps = {
  inlineUrl: string;
  downloadUrl: string;
  filename: string;
  initialPageCount?: number | null;
};

type PdfDocHandle = {
  numPages: number;
  getPage: (n: number) => Promise<PdfPageHandle>;
  getDestination: (id: string) => Promise<Array<unknown> | null>;
  getPageIndex: (ref: unknown) => Promise<number>;
  destroy: () => Promise<void>;
};

type PdfViewport = {
  width: number;
  height: number;
  convertToViewportPoint: (x: number, y: number) => number[];
};

type PdfRenderTask = {
  promise: Promise<void>;
  cancel: () => void;
};

type PdfAnnotation = {
  id?: string;
  subtype?: string;
  rect?: number[];
  dest?: string | Array<unknown>;
  url?: string;
};

type PdfPageHandle = {
  getViewport: (opts: { scale: number }) => PdfViewport;
  render: (opts: {
    canvas: HTMLCanvasElement;
    viewport: PdfViewport;
  }) => PdfRenderTask;
  getAnnotations: () => Promise<PdfAnnotation[]>;
};

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function InlinePdfViewer({
  inlineUrl,
  downloadUrl,
  filename,
  initialPageCount,
}: InlinePdfViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const docRef = useRef<PdfDocHandle | null>(null);
  const renderTaskRef = useRef<PdfRenderTask | null>(null);
  const renderGenRef = useRef(0);

  const [pageNumber, setPageNumber] = useState(1);
  const [numPages, setNumPages] = useState(initialPageCount ?? 0);
  const [zoom, setZoom] = useState(1);
  const [loading, setLoading] = useState(true);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState('');
  const [links, setLinks] = useState<LinkOverlay[]>([]);
  const [containerWidth, setContainerWidth] = useState(720);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateWidth = () => {
      const next = Math.max(280, Math.min(920, el.clientWidth - 24));
      setContainerWidth(next);
    };
    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    setPageNumber(1);
    setLinks([]);

    async function loadPdf() {
      try {
        const pdfjsLib = await import('pdfjs-dist');
        pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

        const loadingTask = pdfjsLib.getDocument({
          url: inlineUrl,
          rangeChunkSize: 65_536,
        });

        const pdf = (await loadingTask.promise) as unknown as PdfDocHandle;
        if (cancelled) {
          await pdf.destroy();
          return;
        }
        docRef.current = pdf;
        setNumPages(pdf.numPages);
        setLoading(false);
      } catch {
        if (!cancelled) {
          setError(
            'Could not render this PDF inline in your browser. You can open or download the free PDF directly below.',
          );
          setLoading(false);
        }
      }
    }

    void loadPdf();

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
      }
      if (docRef.current) {
        void docRef.current.destroy();
        docRef.current = null;
      }
    };
  }, [inlineUrl]);

  useEffect(() => {
    const pdf = docRef.current;
    const canvas = canvasRef.current;
    if (!pdf || !canvas || loading || error) return;

    let cancelled = false;
    const myGen = ++renderGenRef.current;
    setRendering(true);

    async function renderPage() {
      const prevTask = renderTaskRef.current;
      if (prevTask) {
        try {
          prevTask.cancel();
        } catch {
          // ignore
        }
        await prevTask.promise.catch(() => {});
        if (cancelled || myGen !== renderGenRef.current) return;
      }

      try {
        const page = await pdf!.getPage(pageNumber);
        if (cancelled || myGen !== renderGenRef.current) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const fitScale = containerWidth / baseViewport.width;
        const cssScale = Math.max(0.4, Math.min(2.5, fitScale * zoom));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        const viewport = page.getViewport({ scale: cssScale });
        const renderViewport = page.getViewport({ scale: cssScale * dpr });
        const targetW = Math.max(1, Math.floor(renderViewport.width));
        const targetH = Math.max(1, Math.floor(renderViewport.height));

        // Render onto a fresh scratch canvas so pdfjs-dist never collides in #canvasInUse
        // and the visible canvas stays flicker-free until the frame is complete.
        const scratchCanvas = document.createElement('canvas');
        scratchCanvas.width = targetW;
        scratchCanvas.height = targetH;

        const task = page.render({
          canvas: scratchCanvas,
          viewport: renderViewport,
        });
        renderTaskRef.current = task;
        await task.promise;
        if (renderTaskRef.current === task) renderTaskRef.current = null;
        if (cancelled || myGen !== renderGenRef.current) {
          scratchCanvas.width = 0;
          scratchCanvas.height = 0;
          return;
        }

        const visibleCanvas = canvasRef.current;
        if (!visibleCanvas) {
          scratchCanvas.width = 0;
          scratchCanvas.height = 0;
          return;
        }
        visibleCanvas.width = targetW;
        visibleCanvas.height = targetH;
        visibleCanvas.style.width = `${Math.floor(viewport.width)}px`;
        visibleCanvas.style.height = `${Math.floor(viewport.height)}px`;
        const visCtx = visibleCanvas.getContext('2d');
        if (visCtx) {
          visCtx.drawImage(scratchCanvas, 0, 0);
        }
        scratchCanvas.width = 0;
        scratchCanvas.height = 0;

        const nextLinks: LinkOverlay[] = [];
        try {
          const annotations = await page.getAnnotations();
          if (cancelled || myGen !== renderGenRef.current) return;

          for (const ann of annotations) {
            if (ann.subtype !== 'Link' || !ann.rect || ann.rect.length !== 4) {
              continue;
            }
            const [x1, y1] = viewport.convertToViewportPoint(
              ann.rect[0],
              ann.rect[1],
            );
            const [x2, y2] = viewport.convertToViewportPoint(
              ann.rect[2],
              ann.rect[3],
            );
            const left = Math.min(x1, x2);
            const top = Math.min(y1, y2);
            const width = Math.abs(x2 - x1);
            const height = Math.abs(y2 - y1);
            if (width < 2 || height < 2) continue;

            const coords = {
              id: ann.id ?? `${left}-${top}-${width}-${height}`,
              leftPct: (left / viewport.width) * 100,
              topPct: (top / viewport.height) * 100,
              widthPct: (width / viewport.width) * 100,
              heightPct: (height / viewport.height) * 100,
            };

            if (ann.dest) {
              const explicit =
                typeof ann.dest === 'string'
                  ? await pdf!.getDestination(ann.dest)
                  : ann.dest;
              if (Array.isArray(explicit) && explicit[0]) {
                const targetIdx = await pdf!.getPageIndex(explicit[0]);
                if (Number.isInteger(targetIdx) && targetIdx >= 0) {
                  nextLinks.push({
                    ...coords,
                    targetPage: targetIdx + 1,
                    label: `Jump to page ${targetIdx + 1}`,
                  });
                }
              }
            } else if (ann.url && isSafeHttpUrl(ann.url)) {
              nextLinks.push({
                ...coords,
                externalUrl: ann.url,
                label: `Open external link ${ann.url}`,
              });
            }
          }
        } catch {
          // Annotation metadata failure must not hide a successfully rendered PDF page.
        }

        if (!cancelled && myGen === renderGenRef.current) {
          setLinks(nextLinks);
          setRendering(false);
        }
      } catch (err) {
        if (
          cancelled ||
          myGen !== renderGenRef.current ||
          (err &&
            typeof err === 'object' &&
            'name' in err &&
            ((err as { name: string }).name === 'RenderingCancelledException' ||
              (err as { name: string }).name === 'AbortException'))
        ) {
          return;
        }
        setRendering(false);
        setError(
          'Unable to render this page inline. Please open or download the PDF file directly.',
        );
      }
    }

    void renderPage();

    return () => {
      cancelled = true;
    };
  }, [pageNumber, zoom, containerWidth, loading, error]);

  function handleFullscreen() {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else if (el.requestFullscreen) {
      void el.requestFullscreen();
    }
  }

  return (
    <div
      ref={containerRef}
      className="glass-card overflow-hidden rounded-[24px] p-3 sm:p-4"
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
            disabled={pageNumber <= 1 || loading}
            className="min-h-[40px] rounded-full border border-white/15 bg-black/30 px-3.5 text-xs font-medium text-ink hover:border-amberBright/60 disabled:opacity-40"
          >
            Previous
          </button>
          <span
            data-testid="pdf-page-indicator"
            className="min-w-[78px] text-center text-xs font-semibold tabular-nums text-ink"
          >
            {numPages > 0 ? `${pageNumber} / ${numPages}` : '—'}
          </span>
          <button
            type="button"
            onClick={() => setPageNumber((p) => Math.min(numPages || p, p + 1))}
            disabled={numPages === 0 || pageNumber >= numPages || loading}
            className="min-h-[40px] rounded-full border border-white/15 bg-black/30 px-3.5 text-xs font-medium text-ink hover:border-amberBright/60 disabled:opacity-40"
          >
            Next
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              setZoom((z) => Math.max(0.6, +(z - 0.15).toFixed(2)))
            }
            aria-label="Zoom out"
            className="min-h-[40px] min-w-[40px] rounded-full border border-white/15 bg-black/30 px-2.5 text-xs font-semibold text-ink hover:border-amberBright/60"
          >
            −
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="min-h-[40px] rounded-full border border-white/15 bg-black/30 px-3 text-xs tabular-nums text-muted hover:text-ink"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2, +(z + 0.15).toFixed(2)))}
            aria-label="Zoom in"
            className="min-h-[40px] min-w-[40px] rounded-full border border-white/15 bg-black/30 px-2.5 text-xs font-semibold text-ink hover:border-amberBright/60"
          >
            +
          </button>
          <button
            type="button"
            onClick={handleFullscreen}
            className="min-h-[40px] rounded-full border border-white/15 bg-black/30 px-3 text-xs font-medium text-ink hover:border-amberBright/60"
          >
            Fullscreen
          </button>
          <a
            href={downloadUrl}
            download={filename}
            className="inline-flex min-h-[40px] items-center rounded-full bg-amberBright px-4 text-xs font-semibold text-amberInk hover:bg-amberGlow"
          >
            Download Free PDF
          </a>
        </div>
      </div>

      {/* Viewer Surface */}
      <div className="mt-3 flex min-h-[420px] items-start justify-center overflow-auto rounded-2xl bg-black/35 p-3">
        {error ? (
          <div className="my-auto max-w-md space-y-4 py-12 text-center">
            <p className="text-sm text-amberBright">{error}</p>
            <div className="flex flex-wrap justify-center gap-3">
              <a
                href={inlineUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center rounded-full border border-white/20 px-5 text-xs font-semibold text-ink"
              >
                Open Raw PDF
              </a>
              <a
                href={downloadUrl}
                download={filename}
                className="inline-flex min-h-[44px] items-center rounded-full bg-amberBright px-5 text-xs font-semibold text-amberInk"
              >
                Download Free PDF
              </a>
            </div>
          </div>
        ) : (
          <div className="relative inline-block">
            {loading ? (
              <p className="py-20 text-center text-sm text-muted">
                Loading clickable PDF pages...
              </p>
            ) : null}
            <canvas
              ref={canvasRef}
              aria-label={`PDF page ${pageNumber}`}
              className={`block rounded-lg shadow-2xl transition-opacity ${
                loading ? 'hidden' : rendering ? 'opacity-80' : 'opacity-100'
              }`}
            />
            {!loading ? (
              <div
                role="group"
                className="pointer-events-none absolute inset-0"
                aria-label="PDF internal links"
              >
                {links.map((lnk) =>
                  lnk.targetPage ? (
                    <button
                      key={lnk.id}
                      type="button"
                      aria-label={lnk.label}
                      onClick={() => setPageNumber(lnk.targetPage!)}
                      className="pointer-events-auto absolute rounded-sm bg-transparent transition-colors hover:bg-amberBright/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amberBright"
                      style={{
                        left: `${lnk.leftPct}%`,
                        top: `${lnk.topPct}%`,
                        width: `${lnk.widthPct}%`,
                        height: `${lnk.heightPct}%`,
                      }}
                    />
                  ) : lnk.externalUrl ? (
                    <a
                      key={lnk.id}
                      href={lnk.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={lnk.label}
                      className="pointer-events-auto absolute rounded-sm bg-transparent transition-colors hover:bg-amberBright/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amberBright"
                      style={{
                        left: `${lnk.leftPct}%`,
                        top: `${lnk.topPct}%`,
                        width: `${lnk.widthPct}%`,
                        height: `${lnk.heightPct}%`,
                      }}
                    />
                  ) : null,
                )}
              </div>
            ) : null}
          </div>
        )}
      </div>

      <p className="mt-2 text-center text-[11px] text-muted">
        Internal planner tabs and navigation links are clickable directly inside
        this viewer.
      </p>
    </div>
  );
}
