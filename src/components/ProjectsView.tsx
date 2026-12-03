import React from 'react';
import { Plus, Download, Trash2, Copy, FolderOpen } from 'lucide-react';
import type { FormatKey, StudioProject } from '../types/studio';
import { FORMAT_PRESETS, getFormatPreset } from '../data/templates';

interface ProjectsViewProps {
  projects: StudioProject[];
  currentProjectId: string;
  onOpenProject: (project: StudioProject) => void;
  onCreateBlankProject: (format: FormatKey) => void;
  onDuplicateProject: (project: StudioProject) => void;
  onDeleteProject: (id: string) => void;
  onDownloadProject: (project: StudioProject) => void;
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  projects,
  currentProjectId,
  onOpenProject,
  onCreateBlankProject,
  onDuplicateProject,
  onDeleteProject,
  onDownloadProject,
}) => {
  return (
    <div className="flex-1 overflow-y-auto studio-scrollbar bg-[#F4F5F7]">
      <div className="max-w-6xl mx-auto px-8 py-10 space-y-8">
        {/* Header + Quick New Format Bar */}
        <div className="pb-8 border-b border-[#E2E6EC] space-y-5">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#11141A]">
              Saved Projects
            </h1>
            <p className="text-sm text-[#5E6673] mt-1">
              Your designs auto-save locally in your browser. Reopen any canvas or download straight to your device.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {FORMAT_PRESETS.map((preset) => (
              <button
                key={preset.key}
                type="button"
                onClick={() => onCreateBlankProject(preset.key)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-[#E2E6EC] hover:border-[#11141A] text-xs font-semibold text-[#11141A] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#FF4D2E]" />
                New {preset.label}
                <span className="font-mono-num text-[#5E6673] font-normal">
                  {preset.aspectRatio}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Saved Projects Grid */}
        {projects.length === 0 ? (
          <div className="bg-white border border-[#E2E6EC] rounded-xl p-14 text-center">
            <FolderOpen className="w-10 h-10 text-[#9CA3AF] mx-auto mb-3" />
            <h2 className="font-display text-lg font-bold text-[#11141A]">No saved projects yet</h2>
            <p className="text-xs text-[#5E6673] mt-1 mb-5">
              Start a new YouTube thumbnail, poster, or ad above — your progress saves automatically.
            </p>
            <button
              type="button"
              onClick={() => onCreateBlankProject('youtube')}
              className="px-4 py-2 rounded-lg bg-[#FF4D2E] hover:bg-[#E53E20] text-white text-xs font-semibold cursor-pointer"
            >
              Create First YouTube Thumbnail
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {projects.map((proj) => {
              const preset = getFormatPreset(proj.format);
              const isCurrent = proj.id === currentProjectId;
              const dateLabel = new Date(proj.updatedAt).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              });

              return (
                <div
                  key={proj.id}
                  className={`bg-white rounded-xl border overflow-hidden flex flex-col transition-all ${
                    isCurrent
                      ? 'border-[#11141A] ring-2 ring-[#11141A]/10'
                      : 'border-[#E2E6EC] hover:border-[#9CA3AF]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onOpenProject(proj)}
                    className="h-48 w-full relative overflow-hidden text-left cursor-pointer"
                    style={{ backgroundColor: proj.backgroundColor }}
                  >
                    {proj.previewUrl || proj.baseImage ? (
                      <img
                        src={proj.previewUrl || proj.baseImage || ''}
                        alt={proj.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-white/60 text-xs">
                        {proj.layers.length} layer{proj.layers.length === 1 ? '' : 's'}
                      </div>
                    )}
                  </button>

                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <div className="text-[11px] text-[#5E6673]">
                        {preset.label}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span className="font-mono-num">{proj.aspectRatio}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{dateLabel}</span>
                      </div>
                      <h3 className="font-display text-base font-bold text-[#11141A] mt-0.5 truncate">
                        {proj.title}
                      </h3>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2E6EC]">
                      <button
                        type="button"
                        onClick={() => onOpenProject(proj)}
                        className="text-xs font-semibold text-[#11141A] hover:text-[#FF4D2E] cursor-pointer"
                      >
                        {isCurrent ? 'Continue Editing' : 'Open Canvas'}
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          title="Download PNG"
                          onClick={() => onDownloadProject(proj)}
                          className="p-1.5 rounded-md text-[#5E6673] hover:text-[#11141A] hover:bg-[#F4F5F7] cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Duplicate project"
                          onClick={() => onDuplicateProject(proj)}
                          className="p-1.5 rounded-md text-[#5E6673] hover:text-[#11141A] hover:bg-[#F4F5F7] cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Delete project"
                          onClick={() => onDeleteProject(proj.id)}
                          className="p-1.5 rounded-md text-[#5E6673] hover:text-[#DC2626] hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
