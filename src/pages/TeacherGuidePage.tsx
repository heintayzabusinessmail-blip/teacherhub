import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardList,
  FolderOpen,
  GraduationCap,
  HelpCircle,
  Lightbulb,
  MessageSquare,
  RotateCcw,
  Sparkles,
  Users,
} from 'lucide-react';
import { useHub } from '../context/HubContext';
import { PAGE_SUMMARIES } from '../content/planContent';
import { PageHeader } from '../components/PageHeader';
import { PageAttachedLinks } from '../components/PageAttachedLinks';
import type { NavTab } from '../types';

interface TeacherGuidePageProps {
  onNavigate: (tab: NavTab) => void;
}

interface GuideStep {
  id: string;
  stepNumber: number;
  shortTitle: string;
  title: string;
  durationLabel: string;
  summary: string;
  icon: React.ComponentType<{ className?: string }>;
  accentBg: string;
  accentText: string;
  targetTab: NavTab;
  ctaLabel: string;
  quickSteps: Array<{ heading: string; detail: string }>;
  proTip: string;
}

const GUIDE_STEPS: GuideStep[] = [
  {
    id: 'profile',
    stepNumber: 1,
    shortTitle: 'Meet Team',
    title: 'Introduce Yourself on the Team Wall',
    durationLabel: '~1 min',
    summary:
      'Your profile card helps fellow YAO teachers know which levels you teach (including IELTS) and what classroom ideas you love sharing.',
    icon: Users,
    accentBg: 'bg-purple-100 dark:bg-purple-950/60',
    accentText: 'text-[#3B1050] dark:text-[#E2B8D0]',
    targetTab: 'team',
    ctaLabel: 'Open Meet the Team',
    quickSteps: [
      {
        heading: 'Check your teacher card',
        detail: 'Open Meet the Team to see your levels, classes, strengths, and fun fact.',
      },
      {
        heading: 'Update anytime',
        detail: 'Click "Edit my card" if your class schedule or teaching level changes.',
      },
      {
        heading: 'Say hello!',
        detail: 'Tap "Say hello" on a colleague’s card to welcome new teammates.',
      },
    ],
    proTip:
      'Filter the team by level (A2, B1, B2, IELTS, or One-to-One) whenever you want to swap ideas with another teacher running the same level.',
  },
  {
    id: 'meetings',
    stepNumber: 2,
    shortTitle: 'Meetings',
    title: 'Check Your Calendar & Join Monday’s Meeting',
    durationLabel: '~2 mins',
    summary:
      'Everything for our Monday Academic Meeting (4:30 PM MMT) and 1-to-1 chats lives in one place — all synced to Myanmar Time (MMT).',
    icon: CalendarClock,
    accentBg: 'bg-rose-100 dark:bg-rose-950/60',
    accentText: 'text-[#A8567F] dark:text-[#F0A8CB]',
    targetTab: 'meetings',
    ctaLabel: 'Open Meetings & Calendar',
    quickSteps: [
      {
        heading: 'Explore the Monthly Calendar',
        detail: 'Click any date or use the search bar to filter sessions by name, class, or topic.',
      },
      {
        heading: 'Monday Academic Meeting at 4:30 PM (MMT)',
        detail: 'Held every Monday at 4:30 PM Myanmar Time — add it to your calendar or check latest takeaways.',
      },
      {
        heading: 'Join Zoom & add Monday agenda topics',
        detail: 'Click the green "Join Monday Zoom" button or drop a 1-line agenda topic ahead of Monday’s meeting.',
      },
    ],
    proTip:
      'You will automatically get a popup alert with a gentle chime 10 minutes before your scheduled sessions in Myanmar Time!',
  },
  {
    id: 'resources',
    stepNumber: 3,
    shortTitle: 'Library',
    title: 'Grab Ready-to-Use Slides & Worksheets',
    durationLabel: '~2 mins',
    summary:
      'Save prep time before class — search YAO’s curated coursebooks, slide decks, speaking games, and IELTS materials in seconds.',
    icon: FolderOpen,
    accentBg: 'bg-indigo-100 dark:bg-indigo-950/60',
    accentText: 'text-indigo-700 dark:text-indigo-300',
    targetTab: 'resources',
    ctaLabel: 'Open Resource Library',
    quickSteps: [
      {
        heading: 'Filter by level & skill',
        detail: 'Pick A2, B1, B2, IELTS, Speaking, Grammar, or type a keyword in search.',
      },
      {
        heading: 'Preview right inside the hub',
        detail: 'Click Preview on slides, PDFs, or Docs without opening ten browser tabs.',
      },
      {
        heading: 'Bookmark your favourites',
        detail: 'Save resources you use every week and jot private personal teaching notes on them.',
      },
    ],
    proTip:
      'Have a great activity that worked brilliantly in class? Click "Suggest a resource" to share it with the whole YAO team!',
  },
  {
    id: 'voice',
    stepNumber: 4,
    shortTitle: 'Voice & FAQ',
    title: 'Share Your Needs & Search Hard Student FAQs',
    durationLabel: '~2 mins',
    summary:
      'Tell Tr Hein what workshops will help you most, look up clear explanations for tricky student questions, or send an anonymous idea.',
    icon: MessageSquare,
    accentBg: 'bg-amber-100 dark:bg-amber-950/60',
    accentText: 'text-amber-800 dark:text-amber-300',
    targetTab: 'voice',
    ctaLabel: 'Open Teacher Voice & FAQ',
    quickSteps: [
      {
        heading: 'Complete the Needs Survey',
        detail: 'Tick the classroom topics where you want practical support — takes under 2 minutes.',
      },
      {
        heading: 'Search or ask an FAQ',
        detail: 'Got stumped by a student grammar or IELTS question? Search answers or submit it.',
      },
      {
        heading: 'Drop an anonymous suggestion',
        detail: 'Share honest feedback or ideas privately anytime — zero names attached.',
      },
    ],
    proTip:
      'Every FAQ answer includes a simple explanation, a ready example sentence, and a quick Concept Checking Question (CCQ) you can use in class.',
  },
  {
    id: 'lesson-obs-hub',
    stepNumber: 5,
    shortTitle: 'Planning & Obs',
    title: 'Plan 90-Minute Lessons & Send Plans to Tr Hein',
    durationLabel: '~2 mins',
    summary:
      'Follow the 5-step CELTA planning guide, grab the Lesson Plan Template, see how observations work, and send your lesson plan directly to Tr Hein.',
    icon: ClipboardList,
    accentBg: 'bg-emerald-100 dark:bg-emerald-950/60',
    accentText: 'text-emerald-800 dark:text-emerald-300',
    targetTab: 'lesson-obs-hub',
    ctaLabel: 'Open Planning & Observation',
    quickSteps: [
      {
        heading: 'Make your copy of the template',
        detail: 'Open the Lesson Plan Template card to make your own copy and check the 90-minute framework timings.',
      },
      {
        heading: 'Send your plan to Tr Hein',
        detail: 'Fill in the Send a lesson plan form with your level, lesson, aim, stages, and file link.',
      },
      {
        heading: 'Check feedback in My lesson plan folder',
        detail: 'Your plans and Tr Hein’s supportive notes stay private in your My lesson plan folder tab.',
      },
    ],
    proTip:
      'You do not need a long essay — clear aims, timed stages adding up to 90 minutes, and ICQs/CCQs are more than enough!',
  },
  {
    id: 'training',
    stepNumber: 6,
    shortTitle: 'Training',
    title: 'Join Short Workshops & Weekly Tips',
    durationLabel: '~1 min',
    summary:
      'Our twice-monthly workshops are practical, short, and immediately usable in Zoom classes — RSVP in one click and share a 1-line takeaway.',
    icon: GraduationCap,
    accentBg: 'bg-sky-100 dark:bg-sky-950/60',
    accentText: 'text-sky-800 dark:text-sky-300',
    targetTab: 'training',
    ctaLabel: 'Open Training',
    quickSteps: [
      {
        heading: 'RSVP in one tap',
        detail: 'Let Tr Hein know if you can join live or will catch the recording later.',
      },
      {
        heading: 'Grab the "Try This Week" idea',
        detail: 'Every workshop includes one tiny classroom technique you can test in your very next class.',
      },
      {
        heading: 'Watch recordings anytime',
        detail: 'Missed a live session? Replay the video and grab the workshop slides right on the card.',
      },
    ],
    proTip:
      'Check the bell icon at the top of the hub anytime for important announcements from Tr Hein — and switch between Light & Dark mode in the sidebar!',
  },
];

const QUICK_CHEAT_SHEET: Array<{
  scenario: string;
  destination: string;
  tab: NavTab;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    scenario: '“I need Monday’s 4:30 PM Zoom link or want to book a 1-to-1 chat”',
    destination: 'Meetings',
    tab: 'meetings',
    icon: CalendarClock,
  },
  {
    scenario: '“I need a B1 or IELTS speaking worksheet before class”',
    destination: 'Resource Library',
    tab: 'resources',
    icon: FolderOpen,
  },
  {
    scenario: '“I want to get the lesson plan template or send my plan to Tr Hein”',
    destination: 'Planning & Observation',
    tab: 'lesson-obs-hub',
    icon: ClipboardList,
  },
  {
    scenario: '“A student asked a tricky grammar question today”',
    destination: 'Teacher Voice & FAQ',
    tab: 'voice',
    icon: HelpCircle,
  },
  {
    scenario: '“I want to check the next live workshop or replay”',
    destination: 'Training',
    tab: 'training',
    icon: GraduationCap,
  },
  {
    scenario: '“I want to read YAO’s 6-month plan (Dec–May) & good teaching ideas”',
    destination: '6-Month Roadmap (Dec–May)',
    tab: 'roadmap',
    icon: BookOpen,
  },
];

export function TeacherGuidePage({ onNavigate }: TeacherGuidePageProps) {
  const { user } = useHub();
  const storageKey = user ? `yao_guide_steps_${user.uid}` : 'yao_guide_steps_guest';

  const [activeIndex, setActiveIndex] = useState(0);
  const [completedIds, setCompletedIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      setCompletedIds(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
      setCompletedIds([]);
    }
  }, [storageKey]);

  const persistCompleted = (next: string[]) => {
    setCompletedIds(next);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const toggleStepCompleted = (id: string) => {
    if (completedIds.includes(id)) {
      persistCompleted(completedIds.filter((item) => item !== id));
    } else {
      persistCompleted([...completedIds, id]);
    }
  };

  const handleMarkAndNext = () => {
    const step = GUIDE_STEPS[activeIndex];
    if (!completedIds.includes(step.id)) {
      persistCompleted([...completedIds, step.id]);
    }
    if (activeIndex < GUIDE_STEPS.length - 1) {
      setActiveIndex((prev) => prev + 1);
    }
  };

  const handleResetProgress = () => {
    persistCompleted([]);
    setActiveIndex(0);
  };

  const currentStep = GUIDE_STEPS[activeIndex];
  const StepIcon = currentStep.icon;
  const isCurrentDone = completedIds.includes(currentStep.id);
  const progressPercent = useMemo(
    () => Math.round((completedIds.length / GUIDE_STEPS.length) * 100),
    [completedIds.length]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="How to Use YAO Teacher Hub"
        inShort={PAGE_SUMMARIES.guide}
        action={
          completedIds.length > 0 ? (
            <button
              type="button"
              onClick={handleResetProgress}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E5D9EC] dark:border-[#332442] bg-white dark:bg-[#1F1629] text-xs font-semibold text-[#5A4A66] dark:text-[#BBAAC9] hover:text-[#3B1050] dark:hover:text-[#F5EEF9]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restart guide
            </button>
          ) : undefined
        }
      />

      {/* INTERACTIVE STEP-BY-STEP GUIDE BAR */}
      <section className="bg-white dark:bg-[#1F1629] rounded-2xl border-2 border-[#3B1050]/20 dark:border-[#6D3A58] p-5 sm:p-6 shadow-sm space-y-5">
        {/* Progress Top Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#A8567F] dark:text-[#D98EB3] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              Interactive Teacher Walkthrough
            </p>
            <h2 className="text-lg font-bold text-[#1F122B] dark:text-[#F5EEF9]">
              6 Easy Steps to Master the Hub
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-xs font-bold text-[#3B1050] dark:text-[#E8D5F5] tabular-nums">
                {completedIds.length} of {GUIDE_STEPS.length} completed ({progressPercent}%)
              </p>
              <p className="text-[11px] text-[#5A4A66] dark:text-[#BBAAC9]">
                Tap any step below to jump straight there
              </p>
            </div>
          </div>
        </div>

        {/* Smooth Progress Bar */}
        <div className="h-2.5 rounded-full bg-[#EFE4F5] dark:bg-[#2A1D38] overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#3B1050] via-[#7A2D6B] to-[#A8567F] transition-all duration-500"
            style={{ width: `${Math.max(8, progressPercent)}%` }}
          />
        </div>

        {/* Horizontal Clickable Step Guide Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {GUIDE_STEPS.map((step, idx) => {
            const isActive = idx === activeIndex;
            const isDone = completedIds.includes(step.id);
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={`p-3 rounded-xl border text-left transition-all flex items-center gap-2.5 ${
                  isActive
                    ? 'bg-[#3B1050] text-white border-[#3B1050] shadow-sm scale-[1.01]'
                    : isDone
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-300/70 dark:border-emerald-800/70 text-[#1F122B] dark:text-[#F5EEF9] hover:border-emerald-500'
                      : 'bg-[#FAF7FC] dark:bg-[#160F1F] border-[#E5D9EC] dark:border-[#332442] text-[#3A2847] dark:text-[#DFD0EC] hover:border-[#A8567F]'
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                    isActive
                      ? 'bg-white text-[#3B1050]'
                      : isDone
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white dark:bg-[#2A1D38] text-[#3B1050] dark:text-[#E8D5F5] border border-[#E5D9EC] dark:border-[#3E2D52]'
                  }`}
                >
                  {isDone ? <Check className="w-3.5 h-3.5" /> : step.stepNumber}
                </span>
                <div className="min-w-0">
                  <p
                    className={`text-[10px] font-semibold uppercase tracking-wide ${
                      isActive
                        ? 'text-purple-200'
                        : isDone
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-[#7A6888] dark:text-[#9D8AAD]'
                    }`}
                  >
                    Step {step.stepNumber}
                  </p>
                  <p className="text-xs font-bold truncate">{step.shortTitle}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* All Completed Celebration Banner */}
        {completedIds.length === GUIDE_STEPS.length && (
          <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-300 dark:border-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                Awesome! You’ve completed the entire YAO Teacher Hub walkthrough and you’re ready to
                teach smoothly!
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="min-h-[38px] px-4 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold whitespace-nowrap"
            >
              Back to Home
            </button>
          </div>
        )}

        {/* ACTIVE STEP SPOTLIGHT CARD */}
        <div className="rounded-2xl bg-[#FAF7FC] dark:bg-[#160F1F] border border-[#E5D9EC] dark:border-[#332442] p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${currentStep.accentBg} ${currentStep.accentText}`}
              >
                <StepIcon className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-md bg-[#3B1050] text-white text-[11px] font-bold">
                    Step {currentStep.stepNumber} of {GUIDE_STEPS.length}
                  </span>
                  <span className="text-xs font-semibold text-[#A8567F] dark:text-[#D98EB3]">
                    {currentStep.durationLabel}
                  </span>
                  {isCurrentDone && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold">
                      <Check className="w-3 h-3" />
                      Got it!
                    </span>
                  )}
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-[#1F122B] dark:text-[#F5EEF9]">
                  {currentStep.title}
                </h3>
                <p className="text-sm text-[#5A4A66] dark:text-[#BBAAC9] leading-relaxed">
                  {currentStep.summary}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate(currentStep.targetTab)}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#A8567F] hover:bg-[#91446A] text-white text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-colors"
            >
              {currentStep.ctaLabel}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* 3 Easy Mini-Steps */}
          <div className="grid md:grid-cols-3 gap-3">
            {currentStep.quickSteps.map((mini, i) => (
              <div
                key={mini.heading}
                className="p-4 rounded-xl bg-white dark:bg-[#1F1629] border border-[#E5D9EC] dark:border-[#332442] space-y-1.5"
              >
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-lg bg-[#F4EEF7] dark:bg-[#2A1D38] text-[#3B1050] dark:text-[#E8D5F5] text-xs font-bold flex items-center justify-center shrink-0">
                    {i + 1}
                  </span>
                  <p className="text-sm font-bold text-[#1F122B] dark:text-[#F5EEF9]">
                    {mini.heading}
                  </p>
                </div>
                <p className="text-xs text-[#5A4A66] dark:text-[#BBAAC9] leading-relaxed">
                  {mini.detail}
                </p>
              </div>
            ))}
          </div>

          {/* Pro Tip Box */}
          <div className="p-4 rounded-xl bg-[#FCEEF5]/70 dark:bg-[#2D1729] border border-[#A8567F]/30 flex items-start gap-3">
            <Lightbulb className="w-5 h-5 text-[#A8567F] dark:text-[#E08BB5] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#8B2C5C] dark:text-[#F0A8CB]">
                Quick Tip from Tr Hein
              </p>
              <p className="text-xs sm:text-sm text-[#3A2847] dark:text-[#F5EEF9] leading-relaxed">
                {currentStep.proTip}
              </p>
            </div>
          </div>

          {/* Stepper Footer Navigation */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E5D9EC] dark:border-[#332442]">
            <button
              type="button"
              disabled={activeIndex === 0}
              onClick={() => setActiveIndex((prev) => Math.max(0, prev - 1))}
              className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E5D9EC] dark:border-[#332442] bg-white dark:bg-[#1F1629] text-xs font-bold text-[#3B1050] dark:text-[#E8D5F5] disabled:opacity-40"
            >
              <ArrowLeft className="w-4 h-4" />
              Previous Step
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => toggleStepCompleted(currentStep.id)}
                className={`min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border text-xs font-bold transition-colors ${
                  isCurrentDone
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
                    : 'bg-white dark:bg-[#1F1629] border-[#E5D9EC] dark:border-[#332442] text-[#3B1050] dark:text-[#E8D5F5] hover:bg-[#F4EEF7] dark:hover:bg-[#2A1D38]'
                }`}
              >
                <Check className="w-4 h-4" />
                {isCurrentDone ? 'Marked as Done' : 'Mark Step Done'}
              </button>

              {activeIndex < GUIDE_STEPS.length - 1 ? (
                <button
                  type="button"
                  onClick={handleMarkAndNext}
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#3B1050] hover:bg-[#4E1869] text-white text-xs font-bold transition-colors"
                >
                  Done &amp; Next Step
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (!isCurrentDone) toggleStepCompleted(currentStep.id);
                  }}
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Finish Walkthrough
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* QUICK CHEAT SHEET: WHERE DO I GO WHEN...? */}
      <section className="bg-white dark:bg-[#1F1629] rounded-2xl border border-[#E5D9EC] dark:border-[#332442] p-5 sm:p-6 shadow-sm space-y-4">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-[#1F122B] dark:text-[#F5EEF9]">
            Quick Cheat Sheet: Where Do I Go When...?
          </h2>
          <p className="text-xs text-[#5A4A66] dark:text-[#BBAAC9]">
            Tap any common teaching situation below to jump straight to the right page.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {QUICK_CHEAT_SHEET.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.scenario}
                type="button"
                onClick={() => onNavigate(item.tab)}
                className="p-4 rounded-xl bg-[#FAF7FC] dark:bg-[#160F1F] border border-[#E5D9EC] dark:border-[#332442] hover:border-[#A8567F] hover:bg-white dark:hover:bg-[#221730] text-left flex flex-col justify-between gap-3 transition-all group"
              >
                <p className="text-sm font-semibold text-[#1F122B] dark:text-[#F5EEF9] leading-snug">
                  {item.scenario}
                </p>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#EFE4F5] dark:border-[#2D1F3C]">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#3B1050] dark:text-[#E2B8D0]">
                    <Icon className="w-3.5 h-3.5 text-[#A8567F]" />
                    Go to {item.destination}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#A8567F] group-hover:translate-x-0.5 transition-transform" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <PageAttachedLinks page="How to Use Website" />
    </div>
  );
}
