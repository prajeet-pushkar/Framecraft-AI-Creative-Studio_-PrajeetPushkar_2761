import React, { useEffect, useRef, useState } from 'react';
import { Download, Check, Loader2 } from 'lucide-react';
import type { ActiveView, StudioProject } from '../types/studio';

interface TopBarProps {
  activeView: ActiveView;
  onChangeView: (view: ActiveView) => void;
  project: StudioProject;
  onExport: (options: { format: 'png' | 'jpeg'; quality: number; scale: number }) => Promise<void>;
  isExporting: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeView,
  onChangeView,
  project,
  onExport,
  isExporting,
}) => {
  const [exportOpen, setExportOpen] = useState(false);
  const [format, setFormat] = useState<'png' | 'jpeg'>('png');
  const [scale, setScale] = useState<number>(1);
  const [quality, setQuality] = useState<number>(0.92);
  const [justDownloaded, setJustDownloaded] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!exportOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [exportOpen]);

  const handleDownload = async () => {
    await onExport({ format, quality, scale });
    setJustDownloaded(true);
    setTimeout(() => {
      setJustDownloaded(false);
      setExportOpen(false);
    }, 900);
  };

  const navItems: Array<{ id: ActiveView; label: string }> = [
    { id: 'studio', label: 'Studio' },
    { id: 'templates', label: 'Templates' },
    { id: 'projects', label: 'Projects' },
  ];

  return (
    <header className="h-14 shrink-0 bg-white border-b border-[#E2E6EC] px-6 flex items-center justify-between gap-8 relative z-30">
      {/* Zone 1: Single-element brand wordmark */}
      <button
        type="button"
        onClick={() => onChangeView('studio')}
        className="font-display text-lg font-bold tracking-tight text-[#11141A] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
      >
        Framecraft
      </button>

      {/* Zone 2: Clean single-line text navigation */}
      <nav aria-label="Workspace navigation" className="flex items-center gap-7">
        {navItems.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeView(item.id)}
              className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2563EB] ${
                isActive ? 'text-[#11141A]' : 'text-[#5E6673] hover:text-[#11141A]'
              }`}
            >
              {item.label}
              {isActive && (
                <span className="absolute left-0 right-0 -bottom-[15px] h-[2px] bg-[#FF4D2E]" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Single primary Export CTA + Export Popover */}
      <div className="relative shrink-0" ref={popoverRef}>
        <button
          type="button"
          onClick={() => setExportOpen((prev) => !prev)}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#FF4D2E] hover:bg-[#E53E20] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
        >
          <Download className="w-4 h-4" />
          Export
        </button>

        {exportOpen && (
          <div className="absolute right-0 top-12 w-80 bg-white border border-[#E2E6EC] rounded-xl shadow-xl p-5 z-50">
            <div className="flex items-baseline justify-between mb-4">
              <h3 className="font-display text-base font-semibold text-[#11141A]">
                Download Image
              </h3>
              <span className="font-mono-num text-xs text-[#5E6673]">
                {project.width * scale} × {project.height * scale} px
              </span>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#5E6673] mb-1.5">
                  File Format
                </label>
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F4F5F7] rounded-lg">
                  <button
                    type="button"
                    onClick={() => setFormat('png')}
                    className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      format === 'png'
                        ? 'bg-white text-[#11141A] shadow-xs'
                        : 'text-[#5E6673] hover:text-[#11141A]'
                    }`}
                  >
                    PNG · Lossless
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormat('jpeg')}
                    className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      format === 'jpeg'
                        ? 'bg-white text-[#11141A] shadow-xs'
                        : 'text-[#5E6673] hover:text-[#11141A]'
                    }`}
                  >
                    JPG · Compact
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#5E6673] mb-1.5">
                  Resolution Scale
                </label>
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F4F5F7] rounded-lg">
                  <button
                    type="button"
                    onClick={() => setScale(1)}
                    className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      scale === 1
                        ? 'bg-white text-[#11141A] shadow-xs'
                        : 'text-[#5E6673] hover:text-[#11141A]'
                    }`}
                  >
                    1x Standard
                  </button>
                  <button
                    type="button"
                    onClick={() => setScale(2)}
                    className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      scale === 2
                        ? 'bg-white text-[#11141A] shadow-xs'
                        : 'text-[#5E6673] hover:text-[#11141A]'
                    }`}
                  >
                    2x Ultra HD
                  </button>
                </div>
              </div>

              {format === 'jpeg' && (
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-[#5E6673]">JPG Quality</span>
                    <span className="font-mono-num text-[#11141A] font-medium">
                      {Math.round(quality * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={60}
                    max={100}
                    value={Math.round(quality * 100)}
                    onChange={(e) => setQuality(Number(e.target.value) / 100)}
                    className="w-full accent-[#FF4D2E] cursor-pointer"
                  />
                </div>
              )}

              <button
                type="button"
                disabled={isExporting}
                onClick={handleDownload}
                className="w-full py-2.5 px-4 rounded-lg bg-[#11141A] hover:bg-[#232833] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {isExporting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Rendering File...
                  </>
                ) : justDownloaded ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-400" />
                    Saved to Device
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    Download {format.toUpperCase()}
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  );
};
