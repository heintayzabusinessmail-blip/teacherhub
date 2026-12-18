import React, { useEffect, useState } from 'react';
import { Link2, Save, X } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useHub } from '../context/HubContext';
import { SITE_LINK_PAGES, slugifyLinkId } from '../content/siteLinksDefaults';
import { isValidHttpsUrl } from '../utils/helpers';
import type { SiteLinkDoc } from '../types';

interface SiteLinkEditorModalProps {
  /** Existing link to edit, or null when creating a brand-new link */
  link: SiteLinkDoc | null;
  /** Whether the modal is open */
  open: boolean;
  /** Whether to show the Page selector (e.g. from Admin portal > Links) */
  allowPageSelect?: boolean;
  /** Default page when creating a new link */
  defaultPage?: string;
  onClose: () => void;
  onSaved?: (saved: SiteLinkDoc) => void;
}

export function SiteLinkEditorModal({
  link,
  open,
  allowPageSelect = false,
  defaultPage = 'Planning & Observation',
  onClose,
  onSaved,
}: SiteLinkEditorModalProps) {
  const { user, isAdmin, myProfile } = useHub();

  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');
  const [page, setPage] = useState<string>(defaultPage);
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLabel(link?.label ?? '');
    setUrl(link?.url ?? '');
    setDescription(link?.description ?? '');
    setPage(link?.page ?? defaultPage);
    setErrorMsg('');
  }, [open, link, defaultPage]);

  if (!open || !isAdmin || !user) return null;

  const isCreating = !link;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanLabel = label.trim().slice(0, 180);
    const cleanUrl = url.trim().slice(0, 600);
    const cleanDescription = description.trim().slice(0, 400);
    const cleanPage = (page.trim() || defaultPage).slice(0, 80);

    if (!cleanLabel) {
      setErrorMsg('Please enter a label for this link.');
      return;
    }

    if (cleanUrl && !isValidHttpsUrl(cleanUrl)) {
      setErrorMsg('URL must start with https:// and be a valid web address.');
      return;
    }

    const docId = link?.id || slugifyLinkId(`${cleanPage.split(' ')[0]}-${cleanLabel}`);
    const updatedBy = (myProfile?.displayName || user.displayName || user.email || 'Admin').slice(
      0,
      120
    );

    setSaving(true);
    try {
      await setDoc(doc(db, 'siteLinks', docId), {
        id: docId,
        label: cleanLabel,
        url: cleanUrl,
        page: cleanPage,
        description: cleanDescription,
        updatedBy,
        updatedAt: serverTimestamp(),
      });
      onSaved?.({
        id: docId,
        label: cleanLabel,
        url: cleanUrl,
        page: cleanPage,
        description: cleanDescription,
        updatedBy,
      });
      onClose();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `siteLinks/${docId}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="site-link-modal-title"
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#1F1629] border border-[#E5D9EC] dark:border-[#332442] shadow-xl p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h2
            id="site-link-modal-title"
            className="text-lg font-bold text-[#350948] dark:text-[#F5EEF9] flex items-center gap-2"
          >
            <Link2 className="w-5 h-5 text-[#9E5874]" />
            {isCreating ? 'Add new link' : 'Edit link'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl text-[#5A4A66] dark:text-[#BBAAC9] hover:bg-[#F3EDF6] dark:hover:bg-[#2A1D38] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {allowPageSelect && (
            <div className="space-y-1.5">
              <label
                htmlFor="sitelink-page"
                className="block text-sm font-semibold text-[#1F1A24] dark:text-[#F5EEF9]"
              >
                Page
              </label>
              <select
                id="sitelink-page"
                value={page}
                onChange={(e) => setPage(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#D8C5E4] dark:border-[#332442] bg-[#FAF7FC] dark:bg-[#140D1A] text-sm text-[#1F1A24] dark:text-[#F5EEF9]"
              >
                {SITE_LINK_PAGES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="sitelink-label"
              className="block text-sm font-semibold text-[#1F1A24] dark:text-[#F5EEF9]"
            >
              Label
            </label>
            <input
              id="sitelink-label"
              type="text"
              required
              maxLength={180}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g., Sample lesson plan, A2 1A (PPP)"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#D8C5E4] dark:border-[#332442] bg-[#FAF7FC] dark:bg-[#140D1A] text-sm text-[#1F1A24] dark:text-[#F5EEF9]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="sitelink-url"
              className="block text-sm font-semibold text-[#1F1A24] dark:text-[#F5EEF9]"
            >
              URL (https:// only)
            </label>
            <input
              id="sitelink-url"
              type="text"
              maxLength={600}
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                if (errorMsg) setErrorMsg('');
              }}
              placeholder="https://docs.google.com/..."
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#D8C5E4] dark:border-[#332442] bg-[#FAF7FC] dark:bg-[#140D1A] text-sm text-[#1F1A24] dark:text-[#F5EEF9] font-mono"
            />
            <p className="text-xs text-[#5A4A66] dark:text-[#BBAAC9]">
              Must start with <strong>https://</strong>. Leave blank to show &ldquo;Coming soon&rdquo; to
              teachers, founder and viewers.
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="sitelink-description"
              className="block text-sm font-semibold text-[#1F1A24] dark:text-[#F5EEF9]"
            >
              Description
            </label>
            <textarea
              id="sitelink-description"
              rows={2}
              maxLength={400}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short note describing what opens when clicked"
              className="w-full px-3.5 py-2 rounded-xl border border-[#D8C5E4] dark:border-[#332442] bg-[#FAF7FC] dark:bg-[#140D1A] text-sm text-[#1F1A24] dark:text-[#F5EEF9]"
            />
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-semibold text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-[#D8C5E4] dark:border-[#332442] text-sm font-semibold text-[#5A4A66] dark:text-[#C5B4D4] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#350948] hover:bg-[#4B1266] text-white text-sm font-bold disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save link'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
