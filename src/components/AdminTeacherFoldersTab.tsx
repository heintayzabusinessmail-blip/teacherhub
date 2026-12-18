import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  FolderOpen,
  Link2,
  MessageSquare,
  Send,
} from 'lucide-react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useHub } from '../context/HubContext';
import { formatLocalDateTime, toSafeHttpsUrl } from '../utils/helpers';
import type { TeacherFolderPlanDoc } from '../types';

export function AdminTeacherFoldersTab() {
  const { user, isAdmin, myProfile, allTeacherFolders, allTeacherFolderPlans } = useHub();

  const [selectedTeacherUid, setSelectedTeacherUid] = useState<string>('all');
  const [selectedPlanKey, setSelectedPlanKey] = useState<string | null>(null);
  const [feedbackDraft, setFeedbackDraft] = useState('');
  const [feedbackLinkDraft, setFeedbackLinkDraft] = useState('');
  const [feedbackLinkLabelDraft, setFeedbackLinkLabelDraft] = useState('');
  const [feedbackError, setFeedbackError] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState('');

  const filteredPlans = useMemo(() => {
    if (selectedTeacherUid === 'all') return allTeacherFolderPlans;
    return allTeacherFolderPlans.filter((p) => p.teacherUid === selectedTeacherUid);
  }, [allTeacherFolderPlans, selectedTeacherUid]);

  const selectedPlan: TeacherFolderPlanDoc | null = useMemo(() => {
    if (!selectedPlanKey) return null;
    return (
      allTeacherFolderPlans.find((p) => `${p.teacherUid}/${p.id}` === selectedPlanKey) || null
    );
  }, [allTeacherFolderPlans, selectedPlanKey]);

  if (!isAdmin || !user) return null;

  const openPlan = (plan: TeacherFolderPlanDoc) => {
    setSelectedPlanKey(`${plan.teacherUid}/${plan.id}`);
    setFeedbackDraft(plan.feedback || '');
    setFeedbackLinkDraft(plan.feedbackLink || '');
    setFeedbackLinkLabelDraft(plan.feedbackLinkLabel || '');
    setFeedbackError('');
    setSavedToast('');
  };

  const handleSendFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan) return;

    const trimmedFeedback = feedbackDraft.trim();
    const trimmedLink = feedbackLinkDraft.trim();
    const trimmedLinkLabel = feedbackLinkLabelDraft.trim();

    setFeedbackError('');
    setSavedToast('');

    if (!trimmedFeedback && !trimmedLink) {
      setFeedbackError('Please write feedback notes or attach an HTTPS feedback link.');
      return;
    }

    let safeFeedbackLink = '';
    if (trimmedLink) {
      const validated = toSafeHttpsUrl(trimmedLink);
      if (!validated) {
        setFeedbackError('The feedback link must start with https:// (for example a shared Google Doc or Drive link).');
        return;
      }
      safeFeedbackLink = validated;
    }

    setSaving(true);
    try {
      const reviewerName = (
        myProfile?.displayName ||
        user.displayName ||
        'Tr Hein'
      ).slice(0, 120);
      await updateDoc(
        doc(db, 'teacherFolders', selectedPlan.teacherUid, 'plans', selectedPlan.id),
        {
          status: 'feedback_sent',
          feedback: trimmedFeedback.slice(0, 4000),
          feedbackLink: safeFeedbackLink.slice(0, 800),
          feedbackLinkLabel: trimmedLinkLabel.slice(0, 180),
          feedbackBy: reviewerName,
          feedbackAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }
      );
      setSavedToast('Feedback sent. The teacher will now see "Feedback received" and a notification dot on My lesson plan folder.');
    } catch (err) {
      setFeedbackError('Could not save feedback right now. Please try again.');
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `teacherFolders/${selectedPlan.teacherUid}/plans/${selectedPlan.id}`
      );
    } finally {
      setSaving(false);
    }
  };

  const waitingCount = allTeacherFolderPlans.filter((p) => p.status === 'submitted').length;

  return (
    <section className="bg-white dark:bg-[#1F1629] rounded-2xl border border-[#E5D9EC] dark:border-[#332442] p-5 sm:p-6 shadow-sm space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#F0E6F5] dark:border-[#2E203D] pb-4">
        <div>
          <h2 className="text-lg font-bold text-[#1F122B] dark:text-[#F5EEF9] flex items-center gap-2">
            <FolderOpen className="w-5 h-5 text-[#A8567F]" />
            Teacher Lesson Plan Folders ({allTeacherFolderPlans.length})
          </h2>
          <p className="text-xs text-[#5A4A66] dark:text-[#BBAAC9] mt-1">
            Private teacher folders submitted from Planning &amp; Observation. {waitingCount} waiting for feedback.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="admin-folder-filter" className="text-xs font-semibold text-[#5A4A66] dark:text-[#BBAAC9]">
            Teacher:
          </label>
          <select
            id="admin-folder-filter"
            value={selectedTeacherUid}
            onChange={(e) => {
              setSelectedTeacherUid(e.target.value);
              setSelectedPlanKey(null);
            }}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FAF7FC] dark:bg-[#160F1F] border border-[#E5D9EC] dark:border-[#332442] text-xs font-semibold text-[#1F122B] dark:text-[#F5EEF9]"
          >
            <option value="all">All teachers ({allTeacherFolders.length})</option>
            {allTeacherFolders.map((folder) => (
              <option key={folder.uid} value={folder.uid}>
                {folder.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filteredPlans.length === 0 ? (
        <p className="text-sm text-[#5A4A66] dark:text-[#BBAAC9] py-6 text-center">
          No lesson plans submitted to teacher folders yet.
        </p>
      ) : (
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          {/* Plans List */}
          <div className="lg:col-span-5 space-y-2.5 max-h-[680px] overflow-y-auto pr-1">
            {filteredPlans.map((plan) => {
              const key = `${plan.teacherUid}/${plan.id}`;
              const active = selectedPlanKey === key;
              const isWaiting = plan.status === 'submitted';
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => openPlan(plan)}
                  className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer space-y-2 ${
                    active
                      ? 'bg-[#F3EDF6] dark:bg-[#2A1D38] border-[#350948] dark:border-[#D98EB3]'
                      : 'bg-[#FAF7FC] dark:bg-[#160F1F] border-[#E5D9EC] dark:border-[#332442] hover:border-[#9E5874]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#9E5874] dark:text-[#E2A5BE] truncate">
                        {plan.teacherName}
                      </p>
                      <p className="text-sm font-extrabold text-[#1F122B] dark:text-[#F5EEF9]">
                        {[plan.level, plan.lesson ? `Lesson ${plan.lesson}` : '']
                          .filter(Boolean)
                          .join(' · ') || plan.fileName || 'Lesson plan'}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                        isWaiting
                          ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200'
                          : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200'
                      }`}
                    >
                      {isWaiting ? (
                        <>
                          <Clock className="w-3 h-3" />
                          Waiting
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3 h-3" />
                          Feedback sent
                        </>
                      )}
                    </span>
                  </div>
                  {plan.mainAim && (
                    <p className="text-xs text-[#3A2847] dark:text-[#DFD0EC] line-clamp-2">
                      {plan.mainAim}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#5A4A66] dark:text-[#BBAAC9]">
                    {plan.framework && <span>{plan.framework}</span>}
                    {plan.classDate && <span>Class: {plan.classDate}</span>}
                    {plan.fileUrl && (
                      <span className="text-[#350948] dark:text-[#E2B8D0] font-semibold">
                        File link
                      </span>
                    )}
                    {plan.teacherReply && (
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                        Has reply
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Plan Detail & Feedback Form */}
          <div className="lg:col-span-7">
            {!selectedPlan ? (
              <div className="p-8 rounded-2xl bg-[#FAF7FC] dark:bg-[#160F1F] border border-[#E5D9EC] dark:border-[#332442] text-center text-sm text-[#5A4A66] dark:text-[#BBAAC9]">
                Select a teacher&apos;s lesson plan on the left to review it and send feedback.
              </div>
            ) : (
              <div className="p-5 sm:p-6 rounded-2xl bg-[#FAF7FC] dark:bg-[#160F1F] border border-[#E5D9EC] dark:border-[#332442] space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5D9EC] dark:border-[#332442] pb-4">
                  <div>
                    <p className="text-xs font-bold text-[#9E5874] dark:text-[#E2A5BE]">
                      {[selectedPlan.teacherName, selectedPlan.framework].filter(Boolean).join(' · ')}
                    </p>
                    <h3 className="text-lg font-extrabold text-[#350948] dark:text-[#F5EEF9]">
                      {[selectedPlan.level, selectedPlan.lesson ? `Lesson ${selectedPlan.lesson}` : '']
                        .filter(Boolean)
                        .join(' · ') || selectedPlan.fileName || 'Lesson plan'}
                    </h3>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-[#5A4A66] dark:text-[#BBAAC9] mt-1">
                      {selectedPlan.classDate && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          {selectedPlan.classDate}
                        </span>
                      )}
                      {selectedPlan.createdAt && (
                        <span>
                          Sent {formatLocalDateTime(selectedPlan.createdAt.toDate().toISOString())}
                        </span>
                      )}
                    </div>
                  </div>
                  {toSafeHttpsUrl(selectedPlan.fileUrl) && (
                    <a
                      href={toSafeHttpsUrl(selectedPlan.fileUrl) || '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#350948] hover:bg-[#4B1266] text-white text-xs font-bold"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      {selectedPlan.fileName || 'Open file'}
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>

                <div className="space-y-3 text-sm">
                  {selectedPlan.mainAim && (
                    <div>
                      <p className="text-[11px] font-bold uppercase text-[#9E5874]">Main aim</p>
                      <p className="whitespace-pre-wrap text-[#1F1A24] dark:text-[#F5EEF9]">{selectedPlan.mainAim}</p>
                    </div>
                  )}
                  {selectedPlan.smallerAims && (
                    <div>
                      <p className="text-[11px] font-bold uppercase text-[#9E5874]">Smaller aims</p>
                      <p className="whitespace-pre-wrap text-[#1F1A24] dark:text-[#F5EEF9]">{selectedPlan.smallerAims}</p>
                    </div>
                  )}
                  {selectedPlan.targetLanguage && (
                    <div>
                      <p className="text-[11px] font-bold uppercase text-[#9E5874]">Target language</p>
                      <p className="whitespace-pre-wrap text-[#1F1A24] dark:text-[#F5EEF9]">{selectedPlan.targetLanguage}</p>
                    </div>
                  )}
                  {selectedPlan.stages && (
                    <div>
                      <p className="text-[11px] font-bold uppercase text-[#9E5874]">Stages</p>
                      <p className="whitespace-pre-wrap text-[#1F1A24] dark:text-[#F5EEF9]">{selectedPlan.stages}</p>
                    </div>
                  )}
                  {selectedPlan.anticipatedProblems && (
                    <div>
                      <p className="text-[11px] font-bold uppercase text-[#9E5874]">Anticipated problems</p>
                      <p className="whitespace-pre-wrap text-[#1F1A24] dark:text-[#F5EEF9]">{selectedPlan.anticipatedProblems}</p>
                    </div>
                  )}
                  {selectedPlan.homework && (
                    <div>
                      <p className="text-[11px] font-bold uppercase text-[#9E5874]">Homework</p>
                      <p className="whitespace-pre-wrap text-[#1F1A24] dark:text-[#F5EEF9]">{selectedPlan.homework}</p>
                    </div>
                  )}
                  {selectedPlan.question && (
                    <div className="p-3 rounded-xl bg-white dark:bg-[#1F1629] border border-[#E5D9EC] dark:border-[#332442]">
                      <p className="text-[11px] font-bold uppercase text-[#9E5874]">Teacher&apos;s question</p>
                      <p className="whitespace-pre-wrap text-[#1F1A24] dark:text-[#F5EEF9]">{selectedPlan.question}</p>
                    </div>
                  )}
                </div>

                {selectedPlan.teacherReply && (
                  <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 space-y-1">
                    <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5" />
                      Teacher&apos;s reply
                    </p>
                    <p className="text-sm whitespace-pre-wrap text-[#1F1A24] dark:text-[#F5EEF9]">
                      {selectedPlan.teacherReply}
                    </p>
                  </div>
                )}

                <form onSubmit={handleSendFeedback} className="space-y-4 pt-3 border-t border-[#E5D9EC] dark:border-[#332442]">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="admin-plan-feedback"
                      className="block text-sm font-bold text-[#350948] dark:text-[#F5EEF9]"
                    >
                      Coordinator feedback
                    </label>
                    <textarea
                      id="admin-plan-feedback"
                      rows={4}
                      maxLength={4000}
                      disabled={saving}
                      value={feedbackDraft}
                      onChange={(e) => setFeedbackDraft(e.target.value)}
                      placeholder="Write supportive strengths, suggestions, or timing tips..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#1F1629] border border-[#D8C5E4] dark:border-[#4A3361] text-sm text-[#1F1A24] dark:text-[#F5EEF9] focus:border-[#9E5874] focus:outline-none resize-y"
                    />
                  </div>

                  {/* Attach feedback link (HTTPS) */}
                  <div className="rounded-xl bg-white dark:bg-[#1F1629] border border-[#E5D9EC] dark:border-[#332442] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#350948] dark:text-[#F5EEF9]">
                        <Link2 className="w-3.5 h-3.5 text-[#9E5874]" />
                        Attach feedback link (https, optional)
                      </span>
                      {toSafeHttpsUrl(feedbackLinkDraft) && (
                        <a
                          href={toSafeHttpsUrl(feedbackLinkDraft) || '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#9E5874] hover:underline"
                        >
                          Test link
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="sm:col-span-2">
                        <label htmlFor="admin-plan-feedback-link" className="sr-only">
                          Feedback link (https://)
                        </label>
                        <input
                          id="admin-plan-feedback-link"
                          type="url"
                          maxLength={800}
                          disabled={saving}
                          value={feedbackLinkDraft}
                          onChange={(e) => setFeedbackLinkDraft(e.target.value)}
                          placeholder="https://docs.google.com/... (annotated plan or feedback form)"
                          className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#FAF7FC] dark:bg-[#160F1F] border border-[#D8C5E4] dark:border-[#4A3361] text-xs text-[#1F1A24] dark:text-[#F5EEF9] focus:border-[#9E5874] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="admin-plan-feedback-link-label" className="sr-only">
                          Link label (optional)
                        </label>
                        <input
                          id="admin-plan-feedback-link-label"
                          type="text"
                          maxLength={180}
                          disabled={saving}
                          value={feedbackLinkLabelDraft}
                          onChange={(e) => setFeedbackLinkLabelDraft(e.target.value)}
                          placeholder="Label (e.g. Feedback doc)"
                          className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#FAF7FC] dark:bg-[#160F1F] border border-[#D8C5E4] dark:border-[#4A3361] text-xs text-[#1F1A24] dark:text-[#F5EEF9] focus:border-[#9E5874] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {feedbackError && (
                    <p className="text-xs font-semibold text-red-700 dark:text-red-300 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      {feedbackError}
                    </p>
                  )}
                  {savedToast && (
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      {savedToast}
                    </p>
                  )}
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={saving}
                      className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#350948] hover:bg-[#4B1266] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {saving
                        ? 'Sending feedback...'
                        : selectedPlan.status === 'feedback_sent'
                          ? 'Update feedback'
                          : 'Send feedback'}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
