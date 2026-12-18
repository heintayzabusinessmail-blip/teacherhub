import React, { useState } from 'react';
import { ExternalLink, Link2 } from 'lucide-react';
import { useHub } from '../context/HubContext';
import { toSafeHttpsUrl } from '../utils/helpers';
import { SiteLinkEditorModal } from './SiteLinkEditorModal';
import type { SiteLinkDoc } from '../types';

interface PageAttachedLinksProps {
  page: string;
  excludeIds?: Set<string>;
}

/**
 * Renders any extra admin-attached links from Firestore `siteLinks` for the given page.
 * - Non-admins see a disabled "Coming soon" button if url is empty, or an https:// link opening in a new tab.
 * - Admin sees a small "Edit link" control next to each button.
 */
export function PageAttachedLinks({ page, excludeIds }: PageAttachedLinksProps) {
  const { isAdmin, siteLinks } = useHub();
  const [editingLink, setEditingLink] = useState<SiteLinkDoc | null>(null);

  const links = siteLinks.filter(
    (l) => l.page === page && (!excludeIds || !excludeIds.has(l.id))
  );

  if (links.length === 0) return null;

  return (
    <section className="bg-white dark:bg-[#1F1629] rounded-2xl border border-[#E5D9EC] dark:border-[#332442] p-5 sm:p-6 shadow-sm space-y-4">
      <h2 className="text-base font-bold text-[#350948] dark:text-[#F5EEF9] flex items-center gap-2">
        <Link2 className="w-4 h-4 text-[#9E5874]" />
        Useful Links
      </h2>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {links.map((item) => {
          const safeUrl = toSafeHttpsUrl(item.url);
          return (
            <div
              key={item.id}
              className="rounded-xl bg-[#F3EDF6] dark:bg-[#221630] border border-[#E3D5EB] dark:border-[#352445] p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1">
                <p className="text-sm font-bold text-[#350948] dark:text-[#F5EEF9]">{item.label}</p>
                {item.description && (
                  <p className="text-xs text-[#5A4A66] dark:text-[#C5B4D4]">{item.description}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {safeUrl ? (
                  <a
                    href={safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#350948] hover:bg-[#4B1266] text-white text-xs font-bold transition-colors"
                  >
                    Open link
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="min-h-[40px] inline-flex items-center justify-center px-4 py-2 rounded-xl bg-[#E9E0EF] dark:bg-[#2A1D38] text-[#6E5C7D] dark:text-[#9D8AAD] text-xs font-semibold cursor-not-allowed opacity-80"
                  >
                    Coming soon
                  </button>
                )}

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setEditingLink(item)}
                    className="min-h-[40px] inline-flex items-center justify-center px-3 py-1.5 rounded-xl bg-white dark:bg-[#170F20] border border-[#9E5874] text-[#350948] dark:text-[#F5EEF9] text-xs font-semibold hover:bg-[#FAF7FC] dark:hover:bg-[#2A1C3A] cursor-pointer"
                  >
                    Edit link
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {isAdmin && (
        <SiteLinkEditorModal
          link={editingLink}
          open={Boolean(editingLink)}
          allowPageSelect
          defaultPage={page}
          onClose={() => setEditingLink(null)}
        />
      )}
    </section>
  );
}
