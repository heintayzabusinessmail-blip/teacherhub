import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  FolderOpen,
  Link2,
  Lock,
  MessageSquare,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useHub } from '../context/HubContext';
import { PageHeader } from '../components/PageHeader';
import {
  LessonPlanFormFields,
  planToFormValues,
  validateLessonPlanForm,
  type LessonPlanFormValues,
} from '../components/SendLessonPlanSection';
import { formatLocalDateTime, toSafeHttpsUrl } from '../utils/helpers';
import type { NavTab, TeacherFolderPlanDoc } from '../types';

interface MyFolderPageProps {
  onNavigate: (tab: NavTab) => void;
}

export function MyFolderPage({ onNavigate }: MyFolderPageProps) {
  const {
    user,
    isTeacher,
    myProfile,
    myTeacherFolderPlans,
    seenFolderFeedbackMap,
    markFolderPlanFeedbackSeen,
  } = useHub();

  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [editValues, setEditValues] = useState<LessonPlanFormValues | null>(null);
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [replyDraft, setReplyDraft] = useState('');
  const [savingReply, setSavingReply] = useState(false);
  const [replySavedMsg, setReplySavedMsg] = useState('');
  const [replyError, setReplyError] = useState('');

  const selectedPlan: TeacherFolderPlanDoc | null =
    myTeacherFolderPlans.find((p) => p.id === selectedPlanId) || null;

  // Sync reply box & mark feedback as seen whenever a teacher opens a plan
  useEffect(() => {
    if (!selectedPlan) return;
    setReplyDraft(selectedPlan.teacherReply || '');
    setReplySavedMsg('');
    setReplyError('');
    if (selectedPlan.status === 'feedback_sent') {
      const feedbackMs =
        selectedPlan.feedbackAt?.toMillis?.() ??
        selectedPlan.updatedAt?.toMillis?.() ??
        Date.now();
      markFolderPlanFeedbackSeen(selectedPlan.id, feedbackMs);
    }
  }, [
    selectedPlan?.id,
    selectedPlan?.status,
    selectedPlan?.teacherReply,
    selectedPlan?.feedbackAt,
    selectedPlan?.updatedAt,
    markFolderPlanFeedbackSeen,
  ]);

  // Reset edit mode if plan status changes to feedback_sent while open
  useEffect(() => {
    if (selectedPlan && selectedPlan.status !== 'submitted' && editingPlanId === selectedPlan.id) {
      setEditingPlanId(null);
      setEditValues(null);
    }
  }, [selectedPlan, editingPlanId]);

  if (!isTeacher || !user) {
    return (
      <div className="bg-white dark:bg-[#1F1629] rounded-2xl border border-[#E5D9EC] dark:border-[#332442] p-8 text-center space-y-2">
        <Lock className="w-8 h-8 text-[#A8567F] mx-auto" />
        <h1 className="text-lg font-bold text-[#1F122B] dark:text-[#F5EEF9]">
          Teachers Only
        </h1>
        <p className="text-sm text-[#5A4A66] dark:text-[#BBAAC9]">
          Only teachers can send plans and open My lesson plan folder.
        </p>
      </div>
    );
  }

  const startEditing = (plan: TeacherFolderPlanDoc) => {
    if (plan.status !== 'submitted') return;
    setEditingPlanId(plan.id);
    setEditValues(planToFormValues(plan));
    setEditError('');
    setConfirmDeleteId(null);
  };

  const cancelEditing = () => {
    setEditingPlanId(null);
    setEditValues(null);
    setEditError('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan || !editValues || selectedPlan.status !== 'submitted') return;

    setEditError('');
    const validationErr = validateLessonPlanForm(editValues);
    if (validationErr) {
      setEditError(validationErr);
      return;
    }

    const safeFileUrl = editValues.fileUrl.trim()
      ? toSafeHttpsUrl(editValues.fileUrl.trim()) || ''
      : '';
    const teacherName = (
      myProfile?.displayName ||
      user.displayName ||
      selectedPlan.teacherName ||
      'YAO Teacher'
    ).slice(0, 120);

    setSavingEdit(true);
    try {
      await updateDoc(doc(db, 'teacherFolders', user.uid, 'plans', selectedPlan.id), {
        teacherName,
        level: editValues.level,
        lesson: editValues.lesson.trim().slice(0, 60),
        classDate: editValues.classDate.trim().slice(0, 60),
        framework: editValues.framework,
        mainAim: editValues.mainAim.trim().slice(0, 1000),
        smallerAims: editValues.smallerAims.trim().slice(0, 1000),
        targetLanguage: editValues.targetLanguage.trim().slice(0, 1000),
        stages: editValues.stages.trim().slice(0, 8000),
        anticipatedProblems: editValues.anticipatedProblems.trim().slice(0, 2500),
        homework: editValues.homework.trim().slice(0, 800),
        question: editValues.question.trim().slice(0, 1000),
        fileUrl: safeFileUrl.slice(0, 800),
        fileName: editValues.fileName.trim().slice(0, 200),
        updatedAt: serverTimestamp(),
      });
      setEditingPlanId(null);
      setEditValues(null);
    } catch (err) {
      setEditError('Could not save your changes. Plans can only be edited while waiting for feedback.');
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `teacherFolders/${user.uid}/plans/${selectedPlan.id}`
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeletePlan = async (plan: TeacherFolderPlanDoc) => {
    if (plan.status !== 'submitted') return;
    setDeleting(true);
    try {
      await deleteDoc(doc(db, 'teacherFolders', user.uid, 'plans', plan.id));
      setConfirmDeleteId(null);
      if (selectedPlanId === plan.id) {
        setSelectedPlanId(null);
      }
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `teacherFolders/${user.uid}/plans/${plan.id}`
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleSaveReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan || selectedPlan.status !== 'feedback_sent') return;
    const trimmed = replyDraft.trim();
    if (!trimmed) {
      setReplyError('Please write a short reply before saving.');
      return;
    }

    setSavingReply(true);
    setReplyError('');
    setReplySavedMsg('');
    try {
      await updateDoc(doc(db, 'teacherFolders', user.uid, 'plans', selectedPlan.id), {
        teacherReply: trimmed.slice(0, 2000),
        repliedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setReplySavedMsg('Your reply has been saved.');
    } catch (err) {
      setReplyError('Could not save your reply right now. Please try again.');
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `teacherFolders/${user.uid}/plans/${selectedPlan.id}`
      );
    } finally {
      setSavingReply(false);
    }
  };

  const isUnreadFeedback = (plan: TeacherFolderPlanDoc) => {
    if (plan.status !== 'feedback_sent') return false;
    const feedbackMs = plan.feedbackAt?.toMillis?.() ?? plan.updatedAt?.toMillis?.() ?? 1;
    const seenMs = seenFolderFeedbackMap[plan.id] ?? 0;
    return seenMs < feedbackMs;
  };

  const openSendNewPlan = () => {
    onNavigate('lesson-obs-hub');
    window.setTimeout(() => {
      const el = document.getElementById('Send a lesson plan');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 150);
  };

  // Detail View for an opened plan
  if (selectedPlan) {
    const safeFileUrl = toSafeHttpsUrl(selectedPlan.fileUrl);
    const isSubmitted = selectedPlan.status === 'submitted';
    const isEditing = editingPlanId === selectedPlan.id && editValues !== null;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setSelectedPlanId(null);
              cancelEditing();
              setConfirmDeleteId(null);
            }}
            className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-[#1F1629] border border-[#E5D9EC] dark:border-[#332442] text-sm font-semibold text-[#3B1050] dark:text-[#E8D5F5] hover:bg-[#F4EEF7] dark:hover:bg-[#2A1D38] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to My lesson plan folder
          </button>

          <span
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold ${
              isSubmitted
                ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border border-amber-200 dark:border-amber-800'
                : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800'
            }`}
          >
            {isSubmitted ? (
              <>
                <Clock className="w-3.5 h-3.5" />
                Waiting for feedback
              </>
            ) : (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                Feedback received
              </>
            )}
          </span>
        </div>

        {/* Main Plan Card */}
        <section className="bg-white dark:bg-[#1F1629] rounded-2xl border border-[#E5D9EC] dark:border-[#332442] p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#F0E6F5] dark:border-[#2E203D] pb-5">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                {selectedPlan.level && (
                  <span className="px-2.5 py-1 rounded-lg bg-[#350948] text-white text-xs font-bold">
                    {selectedPlan.level}
                  </span>
                )}
                {selectedPlan.framework && (
                  <span className="px-2.5 py-1 rounded-lg bg-[#F3EDF6] dark:bg-[#2A1D38] text-[#350948] dark:text-[#E8D5F5] text-xs font-semibold">
                    {selectedPlan.framework}
                  </span>
                )}
                {selectedPlan.classDate && (
                  <span className="inline-flex items-center gap-1 text-xs text-[#5A4A66] dark:text-[#BBAAC9]">
                    <Calendar className="w-3.5 h-3.5 text-[#9E5874]" />
                    Class date: {selectedPlan.classDate}
                  </span>
                )}
              </div>
              <h1 className="text-2xl font-extrabold text-[#350948] dark:text-[#F5EEF9]">
                {selectedPlan.lesson ? `Lesson ${selectedPlan.lesson}` : selectedPlan.fileName || 'Lesson plan'}
              </h1>
              {selectedPlan.createdAt && (
                <p className="text-xs text-[#5A4A66] dark:text-[#BBAAC9]">
                  Sent {formatLocalDateTime(selectedPlan.createdAt.toDate().toISOString())}
                </p>
              )}
            </div>

            {isSubmitted && !isEditing && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => startEditing(selectedPlan)}
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F3EDF6] hover:bg-[#E7DCEF] dark:bg-[#2A1D38] dark:hover:bg-[#38254D] text-[#350948] dark:text-[#F5EEF9] text-sm font-semibold cursor-pointer"
                >
                  <Pencil className="w-4 h-4" />
                  Edit plan
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(selectedPlan.id)}
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-red-300 dark:border-red-900 bg-white dark:bg-[#170F20] text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 text-sm font-semibold cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete
                </button>
              </div>
            )}
          </div>

          {/* Inline Delete Confirmation (no window.confirm) */}
          {confirmDeleteId === selectedPlan.id && isSubmitted && (
            <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-sm font-semibold text-red-900 dark:text-red-200">
                Delete this lesson plan permanently? This cannot be undone.
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setConfirmDeleteId(null)}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#1F1629] border border-[#E5D9EC] dark:border-[#332442] text-xs font-semibold text-[#3A2847] dark:text-[#DFD0EC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => handleDeletePlan(selectedPlan)}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
                >
                  {deleting ? 'Deleting...' : 'Yes, delete plan'}
                </button>
              </div>
            </div>
          )}

          {isEditing && editValues ? (
            <form onSubmit={handleSaveEdit} className="space-y-6">
              {editError && (
                <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 flex items-start gap-2 text-sm text-red-800 dark:text-red-200">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{editError}</span>
                </div>
              )}

              <LessonPlanFormFields
                values={editValues}
                onChange={setEditValues}
                disabled={savingEdit}
                idPrefix="edit-plan"
              />

              <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={cancelEditing}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#D8C5E4] dark:border-[#4A3361] bg-white dark:bg-[#170F20] text-sm font-semibold text-[#350948] dark:text-[#E8D5F5] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#350948] hover:bg-[#4B1266] text-white text-sm font-bold disabled:opacity-60 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {savingEdit ? 'Saving...' : 'Save changes'}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-5 text-[16px] leading-relaxed">
              {/* Attached File Link */}
              {safeFileUrl && (
                <div className="rounded-xl bg-[#F3EDF6] dark:bg-[#221630] border border-[#E3D5EB] dark:border-[#352445] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#170F20] border border-[#E3D5EB] dark:border-[#352445] text-[#9E5874] flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#5A4A66] dark:text-[#BBAAC9]">
                        Attached file
                      </p>
                      <p className="text-sm font-bold text-[#350948] dark:text-[#F5EEF9] truncate">
                        {selectedPlan.fileName || safeFileUrl}
                      </p>
                    </div>
                  </div>
                  <a
                    href={safeFileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#350948] hover:bg-[#4B1266] text-white text-sm font-bold shrink-0"
                  >
                    Open file
                    <ExternalLink className="w-4 h-4" />
                  </a>
                </div>
              )}

              {(selectedPlan.mainAim || selectedPlan.smallerAims) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {selectedPlan.mainAim && (
                    <div className="p-4 rounded-xl bg-[#FAF7FC] dark:bg-[#160F1F] border border-[#E5D9EC] dark:border-[#332442] space-y-1">
                      <h2 className="text-xs font-bold uppercase tracking-wide text-[#9E5874] dark:text-[#E2A5BE]">
                        Main aim
                      </h2>
                      <p className="whitespace-pre-wrap text-[#1F1A24] dark:text-[#F5EEF9]">
                        {selectedPlan.mainAim}
                      </p>
                    </div>
                  )}

                  {selectedPlan.smallerAims && (
                    <div className="p-4 rounded-xl bg-[#FAF7FC] dark:bg-[#160F1F] border border-[#E5D9EC] dark:border-[#332442] space-y-1">
                      <h2 className="text-xs font-bold uppercase tracking-wide text-[#9E5874] dark:text-[#E2A5BE]">
                        Smaller aims
                      </h2>
                      <p className="whitespace-pre-wrap text-[#1F1A24] dark:text-[#F5EEF9]">
                        {selectedPlan.smallerAims}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {selectedPlan.targetLanguage && (
                <div className="p-4 rounded-xl bg-[#FAF7FC] dark:bg-[#160F1F] border border-[#E5D9EC] dark:border-[#332442] space-y-1">
                  <h2 className="text-xs font-bold uppercase tracking-wide text-[#9E5874] dark:text-[#E2A5BE]">
                    Target language
                  </h2>
                  <p className="whitespace-pre-wrap text-[#1F1A24] dark:text-[#F5EEF9]">
                    {selectedPlan.targetLanguage}
                  </p>
                </div>
              )}

              {selectedPlan.stages && (
                <div className="p-4 rounded-xl bg-[#FAF7FC] dark:bg-[#160F1F] border border-[#E5D9EC] dark:border-[#332442] space-y-1">
                  <h2 className="text-xs font-bold uppercase tracking-wide text-[#9E5874] dark:text-[#E2A5BE]">
                    Stages
                  </h2>
                  <p className="whitespace-pre-wrap text-[#1F1A24] dark:text-[#F5EEF9]">
                    {selectedPlan.stages}
                  </p>
                </div>
              )}

              {(selectedPlan.anticipatedProblems || selectedPlan.homework) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {selectedPlan.anticipatedProblems && (
                    <div className="p-4 rounded-xl bg-[#FAF7FC] dark:bg-[#160F1F] border border-[#E5D9EC] dark:border-[#332442] space-y-1">
                      <h2 className="text-xs font-bold uppercase tracking-wide text-[#9E5874] dark:text-[#E2A5BE]">
                        Anticipated problems and solutions
                      </h2>
                      <p className="whitespace-pre-wrap text-[#1F1A24] dark:text-[#F5EEF9]">
                        {selectedPlan.anticipatedProblems}
                      </p>
                    </div>
                  )}
                  {selectedPlan.homework && (
                    <div className="p-4 rounded-xl bg-[#FAF7FC] dark:bg-[#160F1F] border border-[#E5D9EC] dark:border-[#332442] space-y-1">
                      <h2 className="text-xs font-bold uppercase tracking-wide text-[#9E5874] dark:text-[#E2A5BE]">
                        Homework
                      </h2>
                      <p className="whitespace-pre-wrap text-[#1F1A24] dark:text-[#F5EEF9]">
                        {selectedPlan.homework}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {selectedPlan.question && (
                <div className="p-4 rounded-xl bg-[#FAF7FC] dark:bg-[#160F1F] border border-[#E5D9EC] dark:border-[#332442] space-y-1">
                  <h2 className="text-xs font-bold uppercase tracking-wide text-[#9E5874] dark:text-[#E2A5BE]">
                    My question for the coordinator
                  </h2>
                  <p className="whitespace-pre-wrap text-[#1F1A24] dark:text-[#F5EEF9]">
                    {selectedPlan.question}
                  </p>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Coordinator Feedback & My Reply Section (visible once feedback_sent) */}
        {selectedPlan.status === 'feedback_sent' ? (
          <section className="bg-white dark:bg-[#1F1629] rounded-2xl border-2 border-[#9E5874]/50 dark:border-[#9E5874]/40 p-6 sm:p-8 space-y-6">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl font-extrabold text-[#350948] dark:text-[#F5EEF9] flex items-center gap-2">
                  <MessageSquare className="w-5 h-5 text-[#9E5874]" />
                  Coordinator feedback
                </h2>
                {selectedPlan.feedbackAt && (
                  <span className="text-xs text-[#5A4A66] dark:text-[#BBAAC9]">
                    Sent {formatLocalDateTime(selectedPlan.feedbackAt.toDate().toISOString())}
                  </span>
                )}
              </div>
              {selectedPlan.feedbackBy && (
                <p className="text-xs font-semibold text-[#9E5874] dark:text-[#E2A5BE]">
                  From {selectedPlan.feedbackBy}
                </p>
              )}
              {selectedPlan.feedback && (
                <div className="p-4 sm:p-5 rounded-xl bg-[#F3EDF6] dark:bg-[#221630] border border-[#E3D5EB] dark:border-[#352445]">
                  <p className="text-[16px] leading-relaxed whitespace-pre-wrap text-[#1F1A24] dark:text-[#F5EEF9]">
                    {selectedPlan.feedback}
                  </p>
                </div>
              )}

              {toSafeHttpsUrl(selectedPlan.feedbackLink) && (
                <div className="rounded-xl bg-[#F3EDF6] dark:bg-[#221630] border border-[#E3D5EB] dark:border-[#352445] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#170F20] border border-[#E3D5EB] dark:border-[#352445] text-[#9E5874] flex items-center justify-center shrink-0">
                      <Link2 className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#5A4A66] dark:text-[#BBAAC9]">
                        Coordinator feedback link
                      </p>
                      <p className="text-sm font-bold text-[#350948] dark:text-[#F5EEF9] truncate">
                        {selectedPlan.feedbackLinkLabel || toSafeHttpsUrl(selectedPlan.feedbackLink)}
                      </p>
                    </div>
                  </div>
                  <a
                    href={toSafeHttpsUrl(selectedPlan.feedbackLink) || '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#350948] hover:bg-[#4B1266] text-white text-sm font-bold shrink-0"
                  >
                    Open feedback link
                    <ExternalLink className="w-4 h-4" />
                  </a>
                </div>
              )}

              {!selectedPlan.feedback && !toSafeHttpsUrl(selectedPlan.feedbackLink) && (
                <div className="p-4 sm:p-5 rounded-xl bg-[#F3EDF6] dark:bg-[#221630] border border-[#E3D5EB] dark:border-[#352445]">
                  <p className="text-[16px] leading-relaxed text-[#1F1A24] dark:text-[#F5EEF9]">
                    Feedback marked as sent.
                  </p>
                </div>
              )}
            </div>

            {/* Teacher My Reply Box */}
            <form onSubmit={handleSaveReply} className="space-y-3 pt-2 border-t border-[#F0E6F5] dark:border-[#2E203D]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="my-folder-teacher-reply"
                  className="text-base font-bold text-[#350948] dark:text-[#F5EEF9]"
                >
                  My reply
                </label>
                {selectedPlan.repliedAt && (
                  <span className="text-xs text-[#5A4A66] dark:text-[#BBAAC9]">
                    Last saved {formatLocalDateTime(selectedPlan.repliedAt.toDate().toISOString())}
                  </span>
                )}
              </div>

              <textarea
                id="my-folder-teacher-reply"
                rows={4}
                maxLength={2000}
                disabled={savingReply}
                value={replyDraft}
                onChange={(e) => setReplyDraft(e.target.value)}
                placeholder="Write a quick reply, reflection, or follow-up question..."
                className="w-full px-4 py-3 rounded-xl bg-[#FAF7FC] dark:bg-[#160F1F] border border-[#D8C5E4] dark:border-[#4A3361] text-[16px] text-[#1F1A24] dark:text-[#F5EEF9] focus:border-[#9E5874] focus:outline-none resize-y"
              />

              {replyError && (
                <p className="text-sm text-red-700 dark:text-red-300 font-medium">{replyError}</p>
              )}
              {replySavedMsg && (
                <p className="text-sm text-emerald-700 dark:text-emerald-300 font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  {replySavedMsg}
                </p>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingReply}
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#350948] hover:bg-[#4B1266] text-white text-sm font-bold disabled:opacity-60 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {savingReply ? 'Saving reply...' : 'Save reply'}
                </button>
              </div>
            </form>
          </section>
        ) : (
          <section className="rounded-2xl bg-[#F3EDF6] dark:bg-[#221630] border border-[#E3D5EB] dark:border-[#352445] p-5 flex items-center gap-3 text-sm text-[#350948] dark:text-[#E8D5F5]">
            <Clock className="w-5 h-5 text-[#9E5874] shrink-0" />
            <span>
              This plan is waiting for coordinator feedback. You can still edit or delete it until feedback is sent.
            </span>
          </section>
        )}
      </div>
    );
  }

  // List View of Teacher's Own Plans (Newest First)
  return (
    <div className="space-y-6">
      <PageHeader
        title="My lesson plan folder"
        inShort="Your private lesson plans, attached file links, and coordinator feedback — newest first."
        action={
          <button
            type="button"
            onClick={openSendNewPlan}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#350948] hover:bg-[#4B1266] text-white text-sm font-bold cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Send a lesson plan
          </button>
        }
      />

      {myTeacherFolderPlans.length === 0 ? (
        <section className="bg-white dark:bg-[#1F1629] rounded-2xl border border-[#E5D9EC] dark:border-[#332442] p-8 sm:p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#F3EDF6] dark:bg-[#2A1D38] text-[#9E5874] flex items-center justify-center mx-auto">
            <FolderOpen className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-lg font-bold text-[#350948] dark:text-[#F5EEF9]">
              Your folder is empty
            </h2>
            <p className="text-sm text-[#5A4A66] dark:text-[#BBAAC9]">
              Send your first 90-minute lesson plan from the Planning &amp; Observation page. It will appear right here.
            </p>
          </div>
          <button
            type="button"
            onClick={openSendNewPlan}
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#350948] hover:bg-[#4B1266] text-white text-sm font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Send a lesson plan
          </button>
        </section>
      ) : (
        <div className="space-y-3">
          {myTeacherFolderPlans.map((plan) => {
            const isSubmitted = plan.status === 'submitted';
            const unread = isUnreadFeedback(plan);
            return (
              <button
                key={plan.id}
                type="button"
                onClick={() => setSelectedPlanId(plan.id)}
                className={`w-full text-left bg-white dark:bg-[#1F1629] rounded-2xl border p-5 sm:p-6 transition-colors hover:border-[#9E5874] cursor-pointer space-y-3 ${
                  unread
                    ? 'border-[#9E5874] ring-1 ring-[#9E5874]/30'
                    : 'border-[#E5D9EC] dark:border-[#332442]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {plan.level && (
                        <span className="px-2.5 py-0.5 rounded-lg bg-[#350948] text-white text-xs font-bold">
                          {plan.level}
                        </span>
                      )}
                      <span className="text-base font-extrabold text-[#1F122B] dark:text-[#F5EEF9]">
                        {plan.lesson ? `Lesson ${plan.lesson}` : plan.fileName || 'Lesson plan'}
                      </span>
                      {plan.framework && (
                        <span className="px-2 py-0.5 rounded-md bg-[#F3EDF6] dark:bg-[#2A1D38] text-[#5A4A66] dark:text-[#C5B4D4] text-xs font-semibold">
                          {plan.framework}
                        </span>
                      )}
                      {unread && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#9E5874] text-white text-[11px] font-bold">
                          New feedback
                        </span>
                      )}
                    </div>

                    {plan.mainAim && (
                      <p className="text-sm text-[#3A2847] dark:text-[#DFD0EC] line-clamp-2">
                        {plan.mainAim}
                      </p>
                    )}
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold shrink-0 ${
                      isSubmitted
                        ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border border-amber-200 dark:border-amber-800'
                        : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800'
                    }`}
                  >
                    {isSubmitted ? (
                      <>
                        <Clock className="w-3.5 h-3.5" />
                        Waiting for feedback
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Feedback received
                      </>
                    )}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs text-[#5A4A66] dark:text-[#BBAAC9]">
                  {plan.classDate && (
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-[#9E5874]" />
                      Class: {plan.classDate}
                    </span>
                  )}
                  {plan.createdAt && (
                    <span>
                      Sent {formatLocalDateTime(plan.createdAt.toDate().toISOString())}
                    </span>
                  )}
                  {plan.fileUrl && (
                    <span className="inline-flex items-center gap-1 text-[#350948] dark:text-[#E2B8D0] font-medium">
                      <FileText className="w-3.5 h-3.5" />
                      {plan.fileName || 'File attached'}
                    </span>
                  )}
                  {toSafeHttpsUrl(plan.feedbackLink) && (
                    <span className="inline-flex items-center gap-1 text-[#9E5874] dark:text-[#E2A5BE] font-semibold">
                      <Link2 className="w-3.5 h-3.5" />
                      {plan.feedbackLinkLabel || 'Feedback link'}
                    </span>
                  )}
                  {plan.teacherReply && (
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                      <MessageSquare className="w-3.5 h-3.5" />
                      Reply saved
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
