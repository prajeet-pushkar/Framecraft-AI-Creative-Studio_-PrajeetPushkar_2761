import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { FormatKey, StarterTemplate } from '../types/studio';
import { STARTER_TEMPLATES } from '../data/templates';

interface TemplatesViewProps {
  onSelectTemplate: (template: StarterTemplate) => void;
}

export const TemplatesView: React.FC<TemplatesViewProps> = ({ onSelectTemplate }) => {
  const [filter, setFilter] = useState<'all' | FormatKey>('all');

  const tabs: Array<{ id: 'all' | FormatKey; label: string }> = [
    { id: 'all', label: 'All Templates' },
    { id: 'youtube', label: 'YouTube Thumbnails' },
    { id: 'poster', label: 'Posters' },
    { id: 'ad-square', label: 'Square Ads' },
    { id: 'ad-story', label: 'Story Ads' },
    { id: 'blank', label: 'Blank Canvas' },
  ];

  const items =
    filter === 'all'
      ? STARTER_TEMPLATES
      : STARTER_TEMPLATES.filter((t) => t.category === filter);

  return (
    <div className="flex-1 overflow-y-auto studio-scrollbar bg-[#F4F5F7]">
      <div className="max-w-6xl mx-auto px-8 py-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[#E2E6EC]">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#11141A]">
              Format-Ready Templates
            </h1>
            <p className="text-sm text-[#5E6673] mt-1.5 max-w-xl">
              Every template opens with editable typography, balanced negative space, and optional photo drop slots for your own face or product shots.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-white border border-[#E2E6EC] rounded-lg overflow-x-auto">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  filter === tab.id
                    ? 'bg-[#11141A] text-white'
                    : 'text-[#5E6673] hover:text-[#11141A]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pt-8">
          {items.map((tmpl) => (
            <div
              key={tmpl.id}
              onClick={() => onSelectTemplate(tmpl)}
              className="group bg-white border border-[#E2E6EC] hover:border-[#11141A] rounded-xl overflow-hidden flex flex-col cursor-pointer transition-all"
            >
              <div
                className="h-56 relative overflow-hidden"
                style={{ backgroundColor: tmpl.backgroundColor }}
              >
                {tmpl.baseImage ? (
                  <img
                    src={tmpl.baseImage}
                    alt={tmpl.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-white/75 px-6 text-center">
                    <span className="font-display text-lg font-semibold">Blank Studio Canvas</span>
                    <span className="text-xs text-white/55 mt-1">
                      Clean slate with any aspect ratio
                    </span>
                  </div>
                )}
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div>
                  <div className="text-xs text-[#5E6673]">
                    {tmpl.categoryLabel}
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span className="font-mono-num">
                      {tmpl.aspectRatio} ({tmpl.width}×{tmpl.height})
                    </span>
                    {tmpl.hasPhotoSlot && (
                      <>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span className="text-[#FF4D2E] font-semibold">Photo Upload Slot</span>
                      </>
                    )}
                  </div>
                  <h2 className="font-display text-lg font-bold text-[#11141A] mt-1">
                    {tmpl.title}
                  </h2>
                  <p className="text-xs text-[#5E6673] mt-1 leading-relaxed">{tmpl.description}</p>
                </div>

                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#11141A] group-hover:text-[#FF4D2E] transition-colors">
                  Customize in Studio
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
