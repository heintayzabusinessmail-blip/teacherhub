import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Check,
  CheckSquare,
  ClipboardList,
  Clock,
  ExternalLink,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Info,
  Layers,
  ListChecks,
  MessageSquare,
  PenTool,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Target,
  Users,
  Video,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useHub } from '../context/HubContext';
import { BRAND } from '../content/planContent';
import { BUILTIN_PLANNING_LINK_IDS } from '../content/siteLinksDefaults';
import { toSafeHttpsUrl } from '../utils/helpers';
import { SiteLinkEditorModal } from '../components/SiteLinkEditorModal';
import { PageAttachedLinks } from '../components/PageAttachedLinks';
import { SendLessonPlanSection } from '../components/SendLessonPlanSection';
import type { NavTab, SiteLinkDoc } from '../types';

interface StickyNavItem {
  id: string;
  label: string;
}

const STICKY_NAV_ITEMS: StickyNavItem[] = [
  { id: 'Plan', label: 'Plan' },
  { id: 'Observe', label: 'Observe' },
  { id: 'Sample files', label: 'Sample files' },
  { id: 'Sample observation', label: 'Sample observation' },
  { id: 'Checklist', label: 'Checklist' },
];

const FIVE_PLANNING_STEPS: string[] = [
  "Read the Teacher's Book page for the lesson.",
  'Write the main aim ("By the end, students can ...") and two smaller aims.',
  'Choose the framework.',
  'Write each stage with its aim, interaction (T-Ss, S-S, alone) and minutes.',
  'Prepare Zoom steps, instruction-checking questions (ICQs), concept-checking questions (CCQs), answers and likely problems with fixes.',
];

interface FrameworkCardData {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  stages: Array<{ name: string; minutes: number }>;
}

const FRAMEWORK_CARDS: FrameworkCardData[] = [
  {
    title: 'PPP, text-based (Lessons A and B)',
    icon: BookOpen,
    stages: [
      { name: 'Lead-in', minutes: 8 },
      { name: 'Presentation', minutes: 15 },
      { name: 'Lexis clarification', minutes: 12 },
      { name: 'Highlight target language', minutes: 10 },
      { name: 'Meaning, form, pronunciation', minutes: 8 },
      { name: 'Restricted practice', minutes: 12 },
      { name: 'Pronunciation', minutes: 5 },
      { name: 'Free practice', minutes: 15 },
      { name: 'Delayed feedback', minutes: 5 },
    ],
  },
  {
    title: 'TBL speaking (Lesson C)',
    icon: MessageSquare,
    stages: [
      { name: 'Lead-in', minutes: 5 },
      { name: 'Noticing 1', minutes: 15 },
      { name: 'Noticing 2', minutes: 15 },
      { name: 'Pronunciation', minutes: 10 },
      { name: 'Task preparation', minutes: 10 },
      { name: 'Task performance', minutes: 15 },
      { name: 'Language focus', minutes: 10 },
      { name: 'Task repetition', minutes: 10 },
    ],
  },
  {
    title: 'TBL writing (Lesson D)',
    icon: PenTool,
    stages: [
      { name: 'Lead-in', minutes: 5 },
      { name: 'Noticing 1', minutes: 15 },
      { name: 'Noticing 2', minutes: 15 },
      { name: 'Task preparation', minutes: 15 },
      { name: 'Task performance', minutes: 20 },
      { name: 'Interim review', minutes: 10 },
      { name: 'Final review', minutes: 10 },
    ],
  },
];

const OBSERVE_FLOW_STEPS: Array<{
  step: number;
  label: string;
  detail: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    step: 1,
    label: 'Before',
    detail: 'send your lesson plan to the observer 24 hours before the class.',
    icon: Send,
  },
  {
    step: 2,
    label: 'During',
    detail: 'the observer watches the Zoom class and writes notes on the form.',
    icon: Video,
  },
  {
    step: 3,
    label: 'After',
    detail: 'you complete the self-reflection first, then meet for 15 to 20 minutes.',
    icon: MessageSquare,
  },
  {
    step: 4,
    label: 'Next',
    detail: 'agree two strengths, two development points and one action for next month.',
    icon: Target,
  },
];

const CELTA_AREAS: Array<{ area: string; question: string }> = [
  {
    area: 'Learners and context',
    question: 'Does the lesson suit the level and the online class?',
  },
  {
    area: 'Language awareness',
    question: 'Is the target language clear in meaning, form and pronunciation?',
  },
  {
    area: 'Language skills',
    question: 'Do students really read, listen, speak or write, with clear tasks?',
  },
  {
    area: 'Planning and resources',
    question: 'Do the aims, stages, timing and materials match?',
  },
  {
    area: 'Teaching skills and professionalism',
    question: 'Instructions, checking understanding, feedback, student talk time, reflection.',
  },
];

interface SampleFileCardDef {
  number: number;
  linkId: string;
  defaultTitle: string;
  defaultOneLine: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PLAN_TEMPLATE_LINK_ID = 'plan-template';
const EMPOWER_LINK_ID = 'plan-empower-lesson-plans';

const SAMPLE_FILE_CARDS: SampleFileCardDef[] = [
  {
    number: 1,
    linkId: 'plan-sample-a2-1a',
    defaultTitle: 'Sample lesson plan, A2 1A (PPP)',
    defaultOneLine: '90-minute Zoom lesson plan in PPP format.',
    icon: BookOpen,
  },
  {
    number: 2,
    linkId: 'plan-sample-b1-1c',
    defaultTitle: 'Sample lesson plan, B1 1C (TBL speaking)',
    defaultOneLine: '90-minute Zoom lesson plan in TBL speaking format.',
    icon: MessageSquare,
  },
  {
    number: 3,
    linkId: 'plan-blank-observation-form',
    defaultTitle: 'Blank observation form (CELTA style)',
    defaultOneLine: 'CELTA-style observation form for a Zoom class.',
    icon: ClipboardList,
  },
  {
    number: 4,
    linkId: 'plan-sample-completed-observation',
    defaultTitle: 'Sample completed observation (fictional)',
    defaultOneLine: 'Sample completed observation for a Zoom class.',
    icon: FileCheck2,
  },
  {
    number: 5,
    linkId: 'plan-teacher-self-reflection',
    defaultTitle: 'Teacher self-reflection form',
    defaultOneLine: 'Complete before the 15 to 20 minute meeting.',
    icon: FileText,
  },
  {
    number: 6,
    linkId: 'plan-observer-feedback-action-plan',
    defaultTitle: 'Observer feedback and action-plan form',
    defaultOneLine: 'Two strengths, two development points and one action.',
    icon: Target,
  },
];

interface SampleObsState {
  headerLine: string;
  mainAim: string;
  strength1: string;
  strength2: string;
  devPoint1: string;
  devPoint2: string;
  actionNextMonth: string;
  selfReflection: string;
}

const DEFAULT_SAMPLE_OBS: SampleObsState = {
  headerLine:
    'Teacher: Teacher A | Observer: Tr Hein | Class: A2 Elementary, Lesson 1A "Talk about where you\'re from" | 8 students, 90 minutes on Zoom',
  mainAim:
    'Students can say where they are from. Did the lesson reach the aim? Mostly yes. 6 of 8 students produced "I\'m from ... and I\'m not ..." in the free practice.',
  strength1:
    'The teacher used pictures and CCQs to show the difference between "country" and "nationality" (for example "Is \'Thai\' a country?"), and drilled word stress before pairwork.',
  strength2:
    'Instructions were short, were checked with two ICQs, and breakout rooms opened with a clear timer.',
  devPoint1:
    'In free practice, students spoke for only 4 minutes. Next time, extend the task and add a second round with a new partner.',
  devPoint2:
    'Feedback came only at the end. Next time, write 3 or 4 student sentences in the chat while monitoring, and correct them together.',
  actionNextMonth:
    'Plan a second round for every speaking task and note the exact minutes of student talk.',
  selfReflection:
    '"I thought pairwork was longer than it was. I will use a visible timer."',
};

const MY_PLAN_CHECKLIST: string[] = [
  'aims written',
  'stages add up to 90 minutes',
  'ICQs and CCQs ready',
  "answers checked against the Teacher's Book",
  'Zoom steps ready',
  'homework set',
];

const ON_THE_DAY_CHECKLIST: string[] = [
  'waiting-room slide ready',
  'breakout rooms enabled',
  'timer visible',
  'notes for delayed feedback ready',
];

function SectionLogoTopLeft() {
  return (
    <div className="mb-5 flex items-center">
      <div className="bg-white px-2.5 py-1.5 rounded-xl border border-[#E3D5EB] inline-flex items-center">
        <img
          src={BRAND.logoPath}
          alt="YAO English logo"
          className="h-9 w-auto object-contain"
          referrerPolicy="no-referrer"
        />
      </div>
    </div>
  );
}

interface LessonObsHubPageProps {
  onNavigate?: (tab: NavTab) => void;
}

export function LessonObsHubPage({ onNavigate }: LessonObsHubPageProps) {
  const { user, role, isAdmin, myProfile, lessonObsHub, siteLinks } = useHub();

  const storagePrefix = `yao_lesson_obs_hub_${user?.uid || 'guest'}_v1`;

  // Admin-only editable Sample Observation table (non-admins see read-only plain text)
  const [sampleObs, setSampleObs] = useState<SampleObsState>(DEFAULT_SAMPLE_OBS);

  // Pre-class personal checklist state (local to browser)
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>(() => {
    try {
      const raw = window.localStorage.getItem(`${storagePrefix}_checklist`);
      if (raw) return JSON.parse(raw) as Record<string, boolean>;
    } catch {
      // ignore storage read errors
    }
    return {};
  });

  // Admin-only siteLinks modal state
  const [editingLink, setEditingLink] = useState<SiteLinkDoc | null>(null);

  // Footer last-updated date (admin-editable only)
  const [lastUpdatedDate, setLastUpdatedDate] = useState('');
  const [savingDate, setSavingDate] = useState(false);
  const [dateSavedToast, setDateSavedToast] = useState(false);

  const siteLinksById = useMemo(() => {
    const map = new Map<string, SiteLinkDoc>();
    siteLinks.forEach((item) => map.set(item.id, item));
    return map;
  }, [siteLinks]);

  useEffect(() => {
    if (lessonObsHub?.lastUpdatedDate !== undefined) {
      setLastUpdatedDate(lessonObsHub.lastUpdatedDate);
    }
  }, [lessonObsHub?.lastUpdatedDate]);

  useEffect(() => {
    try {
      window.localStorage.setItem(`${storagePrefix}_checklist`, JSON.stringify(checkedItems));
    } catch {
      // ignore
    }
  }, [storagePrefix, checkedItems]);

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSaveLastUpdatedDate = async () => {
    if (!isAdmin || !user) return;
    setSavingDate(true);
    setDateSavedToast(false);
    try {
      await setDoc(doc(db, 'lessonObsHub', 'current'), {
        link1: '',
        link2: '',
        link3: '',
        link4: '',
        link5: '',
        link6: '',
        link7: '',
        lastUpdatedDate: lastUpdatedDate.trim().slice(0, 120),
        updatedBy: (myProfile?.displayName || user.displayName || 'Tr Hein').slice(0, 120),
        updatedAt: serverTimestamp(),
      });
      setDateSavedToast(true);
      window.setTimeout(() => setDateSavedToast(false), 2500);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'lessonObsHub/current');
    } finally {
      setSavingDate(false);
    }
  };

  const toggleChecklistItem = (key: string) => {
    setCheckedItems((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const planTemplateLinkDoc: SiteLinkDoc = siteLinksById.get(PLAN_TEMPLATE_LINK_ID) || {
    id: PLAN_TEMPLATE_LINK_ID,
    label: 'Get the template (make your copy)',
    url: '',
    page: 'Planning & Observation',
    description: 'Make your own copy, fill it in, then send it to Tr Hein.',
    updatedBy: '',
  };
  const planTemplateSafeUrl = toSafeHttpsUrl(planTemplateLinkDoc.url);

  const empowerLinkDoc: SiteLinkDoc = siteLinksById.get(EMPOWER_LINK_ID) || {
    id: EMPOWER_LINK_ID,
    label: 'Open the full Empower lesson plans (Google Sheet)',
    url: '',
    page: 'Planning & Observation',
    description: 'Full Empower lesson plans spreadsheet for YAO teachers.',
    updatedBy: '',
  };
  const empowerSafeUrl = toSafeHttpsUrl(empowerLinkDoc.url);

  return (
    <div className="space-y-8 text-[#1F1A24] dark:text-[#F5EEF9] text-[18px] leading-[1.6]">
      {/* Sticky Menu: Plan, Observe, Sample files, Sample observation, Checklist */}
      <nav
        aria-label="YAO Lesson Planning and Observation Hub sections"
        className="sticky top-14 lg:top-0 z-20 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 py-3 bg-white/95 dark:bg-[#1B1224]/95 backdrop-blur-md border-b border-[#E3D5EB] dark:border-[#352445]"
      >
        <div className="flex items-center justify-between gap-4 overflow-x-auto">
          <div className="flex items-center gap-2 sm:gap-3">
            {STICKY_NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className="min-h-[42px] px-3.5 py-2 rounded-xl text-[15px] sm:text-[16px] font-semibold text-[#350948] dark:text-[#E8D5F5] hover:bg-[#F3EDF6] dark:hover:bg-[#2A1C3A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {item.label}
              </button>
            ))}
            {role === 'teacher' && (
              <button
                type="button"
                onClick={() => scrollToSection('Send a lesson plan')}
                className="min-h-[42px] px-3.5 py-2 rounded-xl text-[15px] sm:text-[16px] font-bold bg-[#350948] text-white hover:bg-[#4B1266] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Send a plan
              </button>
            )}
          </div>
        </div>
      </nav>

      {/* SECTION 1: HOME */}
      <section className="bg-white dark:bg-[#170F20] rounded-2xl border border-[#E3D5EB] dark:border-[#352445] p-6 sm:p-8 lg:p-10 space-y-6">
        <SectionLogoTopLeft />

        <div className="space-y-4 max-w-3xl">
          <p className="text-[16px] font-semibold text-[#9E5874] dark:text-[#E2A5BE]">
            Prepared by Tr Hein, Academic Coordinator
          </p>
          <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold text-[#350948] dark:text-[#F5EEF9] leading-tight">
            YAO Lesson Planning and Observation Hub
          </h1>
          <p className="text-[20px] sm:text-[22px] text-[#1F1A24] dark:text-[#E8DCF0] font-medium">
            Plan clearly. Be observed fairly. Learn from each other.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => scrollToSection('Plan')}
            className="min-h-[48px] inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#350948] hover:bg-[#4B1266] text-white text-[17px] font-bold transition-colors whitespace-nowrap cursor-pointer"
          >
            <ClipboardList className="w-5 h-5 shrink-0" />
            Plan
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('Observe')}
            className="min-h-[48px] inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#9E5874] hover:bg-[#84455F] text-white text-[17px] font-bold transition-colors whitespace-nowrap cursor-pointer"
          >
            <Eye className="w-5 h-5 shrink-0" />
            Observe
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('Sample files')}
            className="min-h-[48px] inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#F3EDF6] hover:bg-[#E7DCEF] dark:bg-[#2A1C3A] dark:hover:bg-[#38254D] text-[#350948] dark:text-[#F5EEF9] border border-[#D8C5E4] dark:border-[#4A3361] text-[17px] font-bold transition-colors whitespace-nowrap cursor-pointer"
          >
            <FileText className="w-5 h-5 shrink-0" />
            Sample files
          </button>
        </div>
      </section>

      {/* SECTION 2: PLAN */}
      <section
        id="Plan"
        className="scroll-mt-28 lg:scroll-mt-20 bg-white dark:bg-[#170F20] rounded-2xl border border-[#E3D5EB] dark:border-[#352445] p-6 sm:p-8 lg:p-10 space-y-8"
      >
        <div>
          <SectionLogoTopLeft />
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#350948] dark:text-[#F5EEF9] leading-snug">
            Plan a 90-minute online lesson in 5 steps
          </h2>
        </div>

        {/* 5 Planning Steps */}
        <ol className="space-y-4">
          {FIVE_PLANNING_STEPS.map((stepText, idx) => (
            <li
              key={idx}
              className="flex items-start gap-4 p-4 sm:p-5 rounded-2xl bg-[#F3EDF6] dark:bg-[#221630]"
            >
              <span className="w-9 h-9 rounded-xl bg-[#350948] text-white font-bold text-[18px] flex items-center justify-center shrink-0 tabular-nums">
                {idx + 1}
              </span>
              <p className="text-[18px] text-[#1F1A24] dark:text-[#F5EEF9] pt-0.5">{stepText}</p>
            </li>
          ))}
        </ol>

        {/* Three Framework Cards (90 minutes each) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {FRAMEWORK_CARDS.map((fw) => {
            const Icon = fw.icon;
            const totalMinutes = fw.stages.reduce((acc, s) => acc + s.minutes, 0);
            return (
              <div
                key={fw.title}
                className="rounded-2xl bg-[#F3EDF6] dark:bg-[#221630] border border-[#E3D5EB] dark:border-[#352445] p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-white dark:bg-[#170F20] border border-[#E3D5EB] dark:border-[#352445] text-[#9E5874] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-[20px] font-bold text-[#350948] dark:text-[#F5EEF9] leading-snug">
                      {fw.title}
                    </h3>
                  </div>

                  <ul className="divide-y divide-[#E3D5EB] dark:divide-[#352445]">
                    {fw.stages.map((st) => (
                      <li
                        key={st.name}
                        className="py-2.5 flex items-center justify-between gap-3 text-[17px]"
                      >
                        <span className="text-[#1F1A24] dark:text-[#F5EEF9]">{st.name}</span>
                        <span className="font-bold text-[#350948] dark:text-[#E2A5BE] tabular-nums shrink-0">
                          {st.minutes}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-3 border-t border-[#D8C5E4] dark:border-[#4A3361] flex items-center justify-between text-[17px] font-bold text-[#350948] dark:text-[#F5EEF9]">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-[#9E5874]" />
                    Total
                  </span>
                  <span className="tabular-nums">{totalMinutes} minutes</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Lesson Plan Template Card */}
        <div className="rounded-2xl bg-[#F3EDF6] dark:bg-[#221630] border border-[#E3D5EB] dark:border-[#352445] p-5 sm:p-6 space-y-4">
          <div className="space-y-1">
            <h3 className="text-[21px] font-bold text-[#350948] dark:text-[#F5EEF9] flex items-center gap-2">
              <Layers className="w-5 h-5 text-[#9E5874] shrink-0" />
              Lesson plan template
            </h3>
            <p className="text-[17px] text-[#1F1A24] dark:text-[#E8DCF0]">
              Make your own copy, fill it in, then send it to Tr Hein.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {planTemplateSafeUrl ? (
              <a
                href={planTemplateSafeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[46px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#350948] hover:bg-[#4B1266] text-white text-[16px] font-bold transition-colors"
              >
                <FileText className="w-4 h-4 shrink-0" />
                {planTemplateLinkDoc.label || 'Get the template (make your copy)'}
                <ExternalLink className="w-4 h-4 shrink-0" />
              </a>
            ) : (
              <button
                type="button"
                disabled
                title="Get the template (make your copy)"
                className="min-h-[46px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#E9E0EF] dark:bg-[#2A1D38] text-[#6E5C7D] dark:text-[#9D8AAD] text-[16px] font-semibold cursor-not-allowed opacity-85"
              >
                <FileText className="w-4 h-4 shrink-0" />
                Coming soon
              </button>
            )}

            {role === 'teacher' && (
              <button
                type="button"
                onClick={() => scrollToSection('Send a lesson plan')}
                className="min-h-[46px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#9E5874] hover:bg-[#84455F] text-white text-[16px] font-bold transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4 shrink-0" />
                Send my plan to Tr Hein
              </button>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={() => setEditingLink(planTemplateLinkDoc)}
                className="min-h-[44px] inline-flex items-center justify-center px-3.5 py-2 rounded-xl bg-white dark:bg-[#170F20] border border-[#9E5874] text-[#350948] dark:text-[#F5EEF9] text-[14px] font-semibold hover:bg-[#FAF7FC] dark:hover:bg-[#2A1C3A] cursor-pointer"
              >
                Edit link
              </button>
            )}
          </div>
        </div>

        {/* Empower Lesson Plans Link (reads from Firestore siteLinks) */}
        <div className="rounded-2xl bg-[#F3EDF6] dark:bg-[#221630] border border-[#E3D5EB] dark:border-[#352445] p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-[18px] font-bold text-[#350948] dark:text-[#F5EEF9]">
                {empowerLinkDoc.label}
              </p>
              {empowerLinkDoc.description && (
                <p className="text-[16px] text-[#5A4A66] dark:text-[#C5B4D4]">
                  {empowerLinkDoc.description}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {empowerSafeUrl ? (
                <a
                  href={empowerSafeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[48px] inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#350948] hover:bg-[#4B1266] text-white text-[17px] font-bold transition-colors"
                >
                  <FileSpreadsheet className="w-5 h-5 shrink-0" />
                  Open Google Sheet
                  <ExternalLink className="w-4 h-4 shrink-0" />
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="min-h-[48px] inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#E9E0EF] dark:bg-[#2A1D38] text-[#6E5C7D] dark:text-[#9D8AAD] text-[17px] font-semibold cursor-not-allowed opacity-85"
                >
                  <FileSpreadsheet className="w-5 h-5 shrink-0" />
                  Coming soon
                </button>
              )}

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setEditingLink(empowerLinkDoc)}
                  className="min-h-[44px] inline-flex items-center justify-center px-3.5 py-2 rounded-xl bg-white dark:bg-[#170F20] border border-[#9E5874] text-[#350948] dark:text-[#F5EEF9] text-[14px] font-semibold hover:bg-[#FAF7FC] dark:hover:bg-[#2A1C3A] cursor-pointer"
                >
                  Edit link
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* SEND A LESSON PLAN (Teachers see the form; Viewers see "Only teachers can send plans"; Admin & Founder do not see it) */}
      <SendLessonPlanSection onNavigate={onNavigate} />

      {/* SECTION 3: OBSERVE */}
      <section
        id="Observe"
        className="scroll-mt-28 lg:scroll-mt-20 bg-white dark:bg-[#170F20] rounded-2xl border border-[#E3D5EB] dark:border-[#352445] p-6 sm:p-8 lg:p-10 space-y-8"
      >
        <div>
          <SectionLogoTopLeft />
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#350948] dark:text-[#F5EEF9] leading-snug">
            How observation works (two visits per teacher each month — two observations each month)
          </h2>
        </div>

        {/* 4-Step Horizontal Flow */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {OBSERVE_FLOW_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="rounded-2xl bg-[#F3EDF6] dark:bg-[#221630] border border-[#E3D5EB] dark:border-[#352445] p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="w-9 h-9 rounded-xl bg-[#350948] text-white font-bold text-[18px] flex items-center justify-center tabular-nums">
                    {item.step}
                  </span>
                  <Icon className="w-5 h-5 text-[#9E5874]" />
                </div>
                <h3 className="text-[20px] font-bold text-[#350948] dark:text-[#F5EEF9]">
                  {item.label}
                </h3>
                <p className="text-[18px] text-[#1F1A24] dark:text-[#E8DCF0]">{item.detail}</p>
              </div>
            );
          })}
        </div>

        {/* Card: What the observer looks at */}
        <div className="rounded-2xl bg-[#F3EDF6] dark:bg-[#221630] border border-[#E3D5EB] dark:border-[#352445] p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-white dark:bg-[#170F20] border border-[#E3D5EB] dark:border-[#352445] text-[#9E5874] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <h3 className="text-xl sm:text-2xl font-bold text-[#350948] dark:text-[#F5EEF9]">
              What the observer looks at
            </h3>
          </div>

          <div className="divide-y divide-[#DFD0E9] dark:divide-[#352445]">
            {CELTA_AREAS.map((item) => (
              <div
                key={item.area}
                className="py-4 first:pt-1 last:pb-0 grid grid-cols-1 md:grid-cols-12 gap-2 md:gap-6 items-start"
              >
                <p className="md:col-span-4 text-[18px] font-bold text-[#350948] dark:text-[#E2A5BE]">
                  {item.area}
                </p>
                <p className="md:col-span-8 text-[18px] text-[#1F1A24] dark:text-[#F5EEF9]">
                  {item.question}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Supportive Note */}
        <div className="rounded-2xl bg-[#350948] text-white p-6 sm:p-7 flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <p className="text-[19px] sm:text-[20px] font-semibold leading-snug">
            Observation is not a test. We look at the lesson, not at you.
          </p>
        </div>
      </section>

      {/* SECTION 4: SAMPLE FILES */}
      <section
        id="Sample files"
        className="scroll-mt-28 lg:scroll-mt-20 bg-white dark:bg-[#170F20] rounded-2xl border border-[#E3D5EB] dark:border-[#352445] p-6 sm:p-8 lg:p-10 space-y-8"
      >
        <div>
          <SectionLogoTopLeft />
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#350948] dark:text-[#F5EEF9] leading-snug">
            Open a sample and learn how other teachers do it
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {SAMPLE_FILE_CARDS.map((card) => {
            const Icon = card.icon;
            const linkDoc: SiteLinkDoc = siteLinksById.get(card.linkId) || {
              id: card.linkId,
              label: card.defaultTitle,
              url: '',
              page: 'Planning & Observation',
              description: card.defaultOneLine,
              updatedBy: '',
            };
            const safeUrl = toSafeHttpsUrl(linkDoc.url);

            return (
              <div
                key={card.linkId}
                className="rounded-2xl bg-[#F3EDF6] dark:bg-[#221630] border border-[#E3D5EB] dark:border-[#352445] p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-11 h-11 rounded-xl bg-white dark:bg-[#170F20] border border-[#E3D5EB] dark:border-[#352445] text-[#9E5874] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                  </div>

                  <h3 className="text-[19px] font-bold text-[#350948] dark:text-[#F5EEF9] leading-snug">
                    {card.number}. {linkDoc.label || card.defaultTitle}
                  </h3>
                  <p className="text-[17px] text-[#1F1A24] dark:text-[#E8DCF0]">
                    {linkDoc.description || card.defaultOneLine}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {safeUrl ? (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#350948] hover:bg-[#4B1266] text-white text-[16px] font-bold transition-colors"
                    >
                      Open file
                      <ExternalLink className="w-4 h-4 shrink-0" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="flex-1 min-h-[46px] inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-[#E9E0EF] dark:bg-[#2A1D38] text-[#6E5C7D] dark:text-[#9D8AAD] text-[16px] font-semibold cursor-not-allowed opacity-85"
                    >
                      Coming soon
                    </button>
                  )}

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setEditingLink(linkDoc)}
                      className="min-h-[46px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#170F20] border border-[#9E5874] text-[#350948] dark:text-[#F5EEF9] text-[14px] font-semibold hover:bg-[#FAF7FC] dark:hover:bg-[#2A1C3A] cursor-pointer whitespace-nowrap"
                    >
                      Edit link
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-[18px] font-semibold text-[#350948] dark:text-[#E8D5F5]">
          Tip: open a sample, then compare it with your own plan.
        </p>
      </section>

      {/* Any extra custom links attached to Planning & Observation via Admin portal > Links */}
      <PageAttachedLinks page="Planning & Observation" excludeIds={BUILTIN_PLANNING_LINK_IDS} />

      {/* SECTION 5: SAMPLE OBSERVATION */}
      <section
        id="Sample observation"
        className="scroll-mt-28 lg:scroll-mt-20 bg-white dark:bg-[#170F20] rounded-2xl border border-[#E3D5EB] dark:border-[#352445] p-6 sm:p-8 lg:p-10 space-y-6"
      >
        <div>
          <SectionLogoTopLeft />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#350948] dark:text-[#F5EEF9] leading-snug">
              Sample: a completed observation (FICTIONAL)
            </h2>
            <span className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#9E5874] text-white text-[15px] font-bold whitespace-nowrap">
              <Info className="w-4 h-4 shrink-0" />
              SAMPLE, not a real teacher
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Sample Observation Table (Admin-editable; plain text read-only for founder, teacher, viewer) */}
          <div className="lg:col-span-8 overflow-x-auto rounded-2xl border border-[#D8C5E4] dark:border-[#352445]">
            <table className="w-full border-collapse text-left bg-white dark:bg-[#170F20]">
              <thead>
                <tr className="bg-[#350948] text-white">
                  <th colSpan={2} className="p-4">
                    {isAdmin ? (
                      <textarea
                        rows={2}
                        aria-label="Sample observation class header"
                        value={sampleObs.headerLine}
                        onChange={(e) =>
                          setSampleObs((prev) => ({ ...prev, headerLine: e.target.value }))
                        }
                        className="w-full bg-transparent text-white text-[17px] font-semibold leading-snug focus:outline-none focus:ring-2 focus:ring-white/40 rounded-lg px-2 py-1 resize-y"
                      />
                    ) : (
                      <p className="text-[17px] font-semibold leading-snug">{sampleObs.headerLine}</p>
                    )}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3D5EB] dark:divide-[#352445]">
                {(
                  [
                    { label: 'Main aim', key: 'mainAim' },
                    { label: 'Strength 1 (Language awareness)', key: 'strength1' },
                    { label: 'Strength 2 (Teaching skills)', key: 'strength2' },
                    { label: 'Development point 1 (Language skills)', key: 'devPoint1' },
                    { label: 'Development point 2 (Teaching skills)', key: 'devPoint2' },
                    { label: 'Action for next month', key: 'actionNextMonth' },
                    { label: 'Teacher self-reflection', key: 'selfReflection' },
                  ] as const
                ).map((row) => (
                  <tr key={row.key}>
                    <th
                      scope="row"
                      className="w-52 sm:w-64 align-top px-4 py-4 bg-[#F3EDF6] dark:bg-[#221630] text-[17px] font-bold text-[#350948] dark:text-[#F5EEF9] border-r border-[#E3D5EB] dark:border-[#352445]"
                    >
                      {row.label}
                    </th>
                    <td className="p-3.5 align-top">
                      {isAdmin ? (
                        <textarea
                          rows={3}
                          aria-label={row.label}
                          value={sampleObs[row.key]}
                          onChange={(e) =>
                            setSampleObs((prev) => ({ ...prev, [row.key]: e.target.value }))
                          }
                          className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#170F20] text-[17px] text-[#1F1A24] dark:text-[#F5EEF9] leading-relaxed border border-transparent focus:border-[#9E5874] focus:outline-none resize-y"
                        />
                      ) : (
                        <p className="text-[17px] text-[#1F1A24] dark:text-[#F5EEF9] leading-relaxed whitespace-pre-line">
                          {sampleObs[row.key]}
                        </p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Box next to table: How to read this */}
          <aside className="lg:col-span-4 rounded-2xl bg-[#F3EDF6] dark:bg-[#221630] border border-[#E3D5EB] dark:border-[#352445] p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#170F20] border border-[#E3D5EB] dark:border-[#352445] text-[#9E5874] flex items-center justify-center shrink-0">
                <BookOpen className="w-5 h-5" />
              </div>
              <h3 className="text-[20px] font-bold text-[#350948] dark:text-[#F5EEF9]">
                How to read this
              </h3>
            </div>
            <p className="text-[18px] text-[#1F1A24] dark:text-[#F5EEF9]">
              2 strengths, 2 development points, 1 action. Notes are about the lesson, with an
              example, and are never about the person.
            </p>
          </aside>
        </div>
      </section>

      {/* SECTION 6: CHECKLIST */}
      <section
        id="Checklist"
        className="scroll-mt-28 lg:scroll-mt-20 bg-white dark:bg-[#170F20] rounded-2xl border border-[#E3D5EB] dark:border-[#352445] p-6 sm:p-8 lg:p-10 space-y-8"
      >
        <div>
          <SectionLogoTopLeft />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#350948] dark:text-[#F5EEF9] flex items-center gap-2.5">
              <ListChecks className="w-7 h-7 text-[#9E5874]" />
              Checklist
            </h2>
            <button
              type="button"
              onClick={() => setCheckedItems({})}
              className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#D8C5E4] dark:border-[#4A3361] bg-[#F3EDF6] dark:bg-[#221630] text-[15px] font-semibold text-[#350948] dark:text-[#F5EEF9] hover:bg-[#E7DCEF] dark:hover:bg-[#312046] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reset ticks
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Column 1: My plan */}
          <div className="rounded-2xl bg-[#F3EDF6] dark:bg-[#221630] border border-[#E3D5EB] dark:border-[#352445] p-6 space-y-4">
            <h3 className="text-[21px] font-bold text-[#350948] dark:text-[#F5EEF9] flex items-center gap-2">
              <CheckSquare className="w-5 h-5 text-[#9E5874]" />
              My plan
            </h3>
            <ul className="space-y-3">
              {MY_PLAN_CHECKLIST.map((item) => {
                const key = `plan_${item}`;
                const checked = Boolean(checkedItems[key]);
                return (
                  <li key={key}>
                    <label className="flex items-center gap-3.5 min-h-[48px] px-4 py-3 rounded-xl bg-white dark:bg-[#170F20] border border-[#E3D5EB] dark:border-[#352445] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleChecklistItem(key)}
                        className="w-5 h-5 accent-[#350948] shrink-0 cursor-pointer"
                      />
                      <span
                        className={`text-[18px] ${
                          checked
                            ? 'line-through text-[#7A6B85] dark:text-[#9D8AAD]'
                            : 'text-[#1F1A24] dark:text-[#F5EEF9]'
                        }`}
                      >
                        {item}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Column 2: On the day */}
          <div className="rounded-2xl bg-[#F3EDF6] dark:bg-[#221630] border border-[#E3D5EB] dark:border-[#352445] p-6 space-y-4">
            <h3 className="text-[21px] font-bold text-[#350948] dark:text-[#F5EEF9] flex items-center gap-2">
              <Video className="w-5 h-5 text-[#9E5874]" />
              On the day
            </h3>
            <ul className="space-y-3">
              {ON_THE_DAY_CHECKLIST.map((item) => {
                const key = `day_${item}`;
                const checked = Boolean(checkedItems[key]);
                return (
                  <li key={key}>
                    <label className="flex items-center gap-3.5 min-h-[48px] px-4 py-3 rounded-xl bg-white dark:bg-[#170F20] border border-[#E3D5EB] dark:border-[#352445] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleChecklistItem(key)}
                        className="w-5 h-5 accent-[#350948] shrink-0 cursor-pointer"
                      />
                      <span
                        className={`text-[18px] ${
                          checked
                            ? 'line-through text-[#7A6B85] dark:text-[#9D8AAD]'
                            : 'text-[#1F1A24] dark:text-[#F5EEF9]'
                        }`}
                      >
                        {item}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </section>

      {/* PAGE FOOTER */}
      <footer className="rounded-2xl bg-[#F3EDF6] dark:bg-[#221630] border border-[#E3D5EB] dark:border-[#352445] p-6 sm:p-8 space-y-4">
        <p className="text-[18px] font-bold text-[#350948] dark:text-[#F5EEF9]">
          YAO English · Prepared by Tr Hein, Academic Coordinator · Version 1
        </p>

        {isAdmin ? (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <label
              htmlFor="yao-hub-last-updated"
              className="text-[17px] font-semibold text-[#1F1A24] dark:text-[#E8DCF0] inline-flex items-center gap-2 shrink-0"
            >
              <Calendar className="w-4 h-4 text-[#9E5874]" />
              Last updated:
            </label>
            <input
              id="yao-hub-last-updated"
              type="text"
              maxLength={120}
              value={lastUpdatedDate}
              onChange={(e) => setLastUpdatedDate(e.target.value)}
              placeholder="Add date of last update"
              className="flex-1 max-w-sm min-h-[44px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#170F20] border border-[#D8C5E4] dark:border-[#4A3361] text-[17px] text-[#1F1A24] dark:text-[#F5EEF9]"
            />
            <button
              type="button"
              disabled={savingDate}
              onClick={handleSaveLastUpdatedDate}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#350948] hover:bg-[#4B1266] text-white text-[16px] font-bold disabled:opacity-50 cursor-pointer"
            >
              {dateSavedToast ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
              {savingDate ? 'Saving...' : dateSavedToast ? 'Saved' : 'Save date'}
            </button>
          </div>
        ) : (
          lastUpdatedDate && (
            <p className="text-[17px] text-[#1F1A24] dark:text-[#E8DCF0] inline-flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#9E5874]" />
              Last updated: {lastUpdatedDate}
            </p>
          )
        )}
      </footer>

      {/* Admin-only Edit Link Modal */}
      {isAdmin && (
        <SiteLinkEditorModal
          link={editingLink}
          open={Boolean(editingLink)}
          defaultPage="Planning & Observation"
          onClose={() => setEditingLink(null)}
        />
      )}
    </div>
  );
}
