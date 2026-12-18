import type { SiteLinkDoc } from '../types';

export const SITE_LINK_PAGES = [
  'Planning & Observation',
  'Home',
  'About & Plan',
  '6-Month Roadmap',
  'Meetings',
  'Resource Library',
  'Training',
  'Lesson Plans & Tools',
  'Good Practice',
  'How to Use Website',
] as const;

export type SiteLinkPageName = (typeof SITE_LINK_PAGES)[number];

export interface DefaultSiteLinkSeed {
  id: string;
  label: string;
  url: string;
  page: SiteLinkPageName;
  description: string;
}

/**
 * Canonical default documents for the Firestore `siteLinks` collection.
 * All URLs start empty ("") until the admin adds a verified https:// link.
 */
export const DEFAULT_SITE_LINKS: DefaultSiteLinkSeed[] = [
  {
    id: 'plan-template',
    label: 'Get the template (make your copy)',
    url: '',
    page: 'Planning & Observation',
    description: 'Make your own copy, fill it in, then send it to Tr Hein.',
  },
  {
    id: 'plan-empower-lesson-plans',
    label: 'Open the full Empower lesson plans (Google Sheet)',
    url: '',
    page: 'Planning & Observation',
    description: 'Full Empower lesson plans spreadsheet for YAO teachers.',
  },
  {
    id: 'plan-sample-a2-1a',
    label: 'Sample lesson plan, A2 1A (PPP)',
    url: '',
    page: 'Planning & Observation',
    description: '90-minute Zoom lesson plan in PPP format.',
  },
  {
    id: 'plan-sample-b1-1c',
    label: 'Sample lesson plan, B1 1C (TBL speaking)',
    url: '',
    page: 'Planning & Observation',
    description: '90-minute Zoom lesson plan in TBL speaking format.',
  },
  {
    id: 'plan-blank-observation-form',
    label: 'Blank observation form (CELTA style)',
    url: '',
    page: 'Planning & Observation',
    description: 'CELTA-style observation form for a Zoom class.',
  },
  {
    id: 'plan-sample-completed-observation',
    label: 'Sample completed observation (fictional)',
    url: '',
    page: 'Planning & Observation',
    description: 'Sample completed observation for a Zoom class.',
  },
  {
    id: 'plan-teacher-self-reflection',
    label: 'Teacher self-reflection form',
    url: '',
    page: 'Planning & Observation',
    description: 'Complete before the 15 to 20 minute meeting.',
  },
  {
    id: 'plan-observer-feedback-action-plan',
    label: 'Observer feedback and action-plan form',
    url: '',
    page: 'Planning & Observation',
    description: 'Two strengths, two development points and one action.',
  },
];

export const BUILTIN_PLANNING_LINK_IDS = new Set(DEFAULT_SITE_LINKS.map((l) => l.id));

export function slugifyLinkId(label: string): string {
  const base = label
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return base || `link-${Date.now()}`;
}

export function mergeWithDefaultSiteLinks(liveLinks: SiteLinkDoc[]): SiteLinkDoc[] {
  const byId = new Map<string, SiteLinkDoc>();
  DEFAULT_SITE_LINKS.forEach((seed) => {
    byId.set(seed.id, {
      id: seed.id,
      label: seed.label,
      url: seed.url,
      page: seed.page,
      description: seed.description,
      updatedBy: '',
      updatedAt: null,
    });
  });
  liveLinks.forEach((docItem) => {
    byId.set(docItem.id, docItem);
  });
  return Array.from(byId.values());
}
