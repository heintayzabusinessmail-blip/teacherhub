import React, { useEffect, useMemo, useState } from 'react';
import {
  AlarmClock,
  BellRing,
  CalendarCheck,
  CalendarClock,
  CalendarPlus,
  Check,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Link2,
  ListTodo,
  Plus,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import { useHub } from '../context/HubContext';
import { PAGE_SUMMARIES } from '../content/planContent';
import { PageHeader } from '../components/PageHeader';
import {
  downloadIcsEvent,
  formatLocalDateTime,
  formatMyanmarClock,
  getGoogleCalendarUrl,
  getMondayMeetingDateLabel,
  getNextMyanmarMondaySlotIso,
  getViewerTimeZone,
  MONDAY_ACADEMIC_DEFAULT_SCHEDULE,
  MONDAY_ACADEMIC_TIME_LABEL,
  MYANMAR_TIME_LABEL,
  normalizeExternalUrl,
} from '../utils/helpers';
import { notifyAdminOfTeacherAction } from '../utils/notifications';
import { dispatchPreviewMeetingToast } from '../components/MeetingReminderToast';
import { MeetingsCalendar } from '../components/MeetingsCalendar';
import { OneToOneInviteModal } from '../components/OneToOneInviteModal';
import type { MeetingAgendaItem, NavTab } from '../types';

interface MeetingsPageProps {
  onNavigate?: (tab: NavTab) => void;
}

export function MeetingsPage({ onNavigate }: MeetingsPageProps) {
  const {
    user,
    isAdmin,
    canInteract,
    myProfile,
    oneToOneSlots,
    trainingSessions,
    observations,
    weeklyMeetingInfo,
    meetingAgendaItems,
    queueEmailConfirmation,
  } = useHub();

  const [mmtClockText, setMmtClockText] = useState(() => formatMyanmarClock());

  // Monday Academic Meeting Zoom Link & Action Notes (Admin editor)
  const [editingInfo, setEditingInfo] = useState(false);
  const [infoZoomLink, setInfoZoomLink] = useState('');
  const [infoDateLabel, setInfoDateLabel] = useState(MONDAY_ACADEMIC_DEFAULT_SCHEDULE);
  const [infoNotes, setInfoNotes] = useState('');
  const [savingInfo, setSavingInfo] = useState(false);

  // Monday Academic Meeting Agenda form
  const [agendaTopic, setAgendaTopic] = useState('');
  const [agendaDetails, setAgendaDetails] = useState('');
  const [savingAgenda, setSavingAgenda] = useState(false);

  // 1-to-1 Booking & Admin Invite/Zoom Modal state
  const [bookingNotes, setBookingNotes] = useState('');
  const [busySlotId, setBusySlotId] = useState<string | null>(null);
  const [activeInviteSlotId, setActiveInviteSlotId] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setMmtClockText(formatMyanmarClock()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const mySlot = useMemo(
    () => (user ? oneToOneSlots.find((s) => s.bookedByUid === user.uid) || null : null),
    [oneToOneSlots, user]
  );

  const availableSlots = useMemo(
    () => oneToOneSlots.filter((s) => !s.bookedByUid),
    [oneToOneSlots]
  );

  const otherBookedSlots = useMemo(
    () => oneToOneSlots.filter((s) => Boolean(s.bookedByUid) && s.bookedByUid !== user?.uid),
    [oneToOneSlots, user?.uid]
  );

  const activeInviteSlot = useMemo(
    () => oneToOneSlots.find((s) => s.id === activeInviteSlotId) || null,
    [oneToOneSlots, activeInviteSlotId]
  );

  const openAgendaCount = useMemo(
    () => meetingAgendaItems.filter((a) => a.status === 'open').length,
    [meetingAgendaItems]
  );

  const nextMondayStartIso = useMemo(() => getNextMyanmarMondaySlotIso(16, 30), []);
  const mondayScheduleLabel = useMemo(
    () => getMondayMeetingDateLabel(weeklyMeetingInfo?.meetingDateLabel),
    [weeklyMeetingInfo?.meetingDateLabel]
  );
  const normalizedMondayZoom = normalizeExternalUrl(weeklyMeetingInfo?.zoomLink);

  const openInfoEditor = () => {
    setInfoZoomLink(weeklyMeetingInfo?.zoomLink || '');
    setInfoDateLabel(getMondayMeetingDateLabel(weeklyMeetingInfo?.meetingDateLabel));
    setInfoNotes(weeklyMeetingInfo?.latestNotes || '');
    setEditingInfo(true);
  };

  const handleSaveMeetingInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isAdmin) return;
    setSavingInfo(true);
    try {
      const rawZoom = infoZoomLink.trim();
      const normalizedZoom =
        rawZoom && !/^https?:\/\//i.test(rawZoom) ? `https://${rawZoom}` : rawZoom;
      await setDoc(doc(db, 'weeklyMeetingInfo', 'current'), {
        confirmedSlot: 'custom',
        customTimeLabel: MONDAY_ACADEMIC_TIME_LABEL,
        zoomLink: normalizedZoom.slice(0, 500),
        meetingDateLabel: (infoDateLabel.trim() || MONDAY_ACADEMIC_DEFAULT_SCHEDULE).slice(0, 120),
        latestNotes: infoNotes.trim().slice(0, 2500),
        updatedBy: (myProfile?.displayName || user.displayName || 'Tr Hein Tay Za').slice(0, 120),
        updatedAt: serverTimestamp(),
      });
      setEditingInfo(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'weeklyMeetingInfo/current');
    } finally {
      setSavingInfo(false);
    }
  };

  const handleAddAgendaItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !canInteract) return;
    const trimmedTopic = agendaTopic.trim().slice(0, 300);
    if (trimmedTopic.length < 3) return;
    const trimmedDetails = agendaDetails.trim().slice(0, 600);
    const authorName = (
      myProfile?.displayName ||
      user.displayName ||
      user.email?.split('@')[0] ||
      'YAO Teacher'
    ).slice(0, 120);

    setSavingAgenda(true);
    try {
      await addDoc(collection(db, 'meetingAgendaItems'), {
        authorUid: user.uid,
        authorName,
        topic: trimmedTopic,
        details: trimmedDetails,
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await notifyAdminOfTeacherAction({
        actorUid: user.uid,
        actorName: authorName,
        category: 'meeting_agenda',
        title: `${authorName} added an agenda topic for Monday’s Academic Meeting`,
        message: `${trimmedTopic}${trimmedDetails ? ` — ${trimmedDetails}` : ''}`.slice(0, 600),
        targetTab: 'meetings',
        priority: 'normal',
      });
      setAgendaTopic('');
      setAgendaDetails('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'meetingAgendaItems');
    } finally {
      setSavingAgenda(false);
    }
  };

  const handleToggleAgendaStatus = async (item: MeetingAgendaItem) => {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'meetingAgendaItems', item.id), {
        status: item.status === 'open' ? 'discussed' : 'open',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `meetingAgendaItems/${item.id}`);
    }
  };

  const handleDeleteAgendaItem = async (id: string) => {
    if (!canInteract) return;
    try {
      await deleteDoc(doc(db, 'meetingAgendaItems', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `meetingAgendaItems/${id}`);
    }
  };

  const handleBookSlot = async (slotId: string) => {
    if (!user || !myProfile || !canInteract) return;
    setBusySlotId(slotId);
    const slot = oneToOneSlots.find((s) => s.id === slotId);
    const trimmedNotes = bookingNotes.trim().slice(0, 300);
    try {
      await updateDoc(doc(db, 'oneToOneSlots', slotId), {
        bookedByUid: user.uid,
        bookedByName: myProfile.displayName.slice(0, 120),
        notes: trimmedNotes,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'teachers', user.uid), {
        checklist: { ...myProfile.checklist, oneToOneBooked: true },
        updatedAt: serverTimestamp(),
      });
      const whenLabel = slot ? formatLocalDateTime(slot.dateTimeIso) : 'a 1-to-1 slot';
      const bookTitle = `${myProfile.displayName} booked a 1-to-1 meeting`;
      const bookMsg = `${slot?.label || '1-to-1 Chat'} on ${whenLabel}${
        trimmedNotes ? `\nNote: "${trimmedNotes}"` : ''
      }`;
      await notifyAdminOfTeacherAction({
        actorUid: user.uid,
        actorName: myProfile.displayName,
        category: 'meeting_booked',
        title: bookTitle,
        message: bookMsg.slice(0, 600),
        targetTab: 'admin',
        priority: 'important',
      });
      if (user.email?.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL) {
        queueEmailConfirmation({
          heading: 'Send 1-to-1 booking email to Tr Hein',
          recipients: [BOOTSTRAPPED_ADMIN_EMAIL],
          subject: `[YAO Hub] ${bookTitle} (${whenLabel})`,
          bodyText: `${bookTitle}\n\nSession: ${bookMsg}\n\nView all bookings in Admin Dashboard.`,
          senderLabel: `Booked by ${myProfile.displayName}`,
        });
      }
      setBookingNotes('');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `oneToOneSlots/${slotId}`);
    } finally {
      setBusySlotId(null);
    }
  };

  const handleCancelSlot = async (slotId: string) => {
    if (!user || !myProfile || !canInteract) return;
    setBusySlotId(slotId);
    const slot = oneToOneSlots.find((s) => s.id === slotId);
    try {
      await updateDoc(doc(db, 'oneToOneSlots', slotId), {
        bookedByUid: '',
        bookedByName: '',
        notes: '',
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'teachers', user.uid), {
        checklist: { ...myProfile.checklist, oneToOneBooked: false },
        updatedAt: serverTimestamp(),
      });
      const whenLabel = slot ? formatLocalDateTime(slot.dateTimeIso) : 'their 1-to-1 slot';
      const cancelTitle = `${myProfile.displayName} cancelled a 1-to-1 booking`;
      const cancelMsg = `Freed up ${slot?.label || '1-to-1 slot'} on ${whenLabel}.`;
      await notifyAdminOfTeacherAction({
        actorUid: user.uid,
        actorName: myProfile.displayName,
        category: 'meeting_cancelled',
        title: cancelTitle,
        message: cancelMsg,
        targetTab: 'admin',
        priority: 'normal',
      });
      if (user.email?.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL) {
        queueEmailConfirmation({
          heading: 'Email booking cancellation to Tr Hein',
          recipients: [BOOTSTRAPPED_ADMIN_EMAIL],
          subject: `[YAO Hub] ${cancelTitle}`,
          bodyText: `${cancelTitle}\n\n${cancelMsg}`,
          senderLabel: `Sent by ${myProfile.displayName}`,
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `oneToOneSlots/${slotId}`);
    } finally {
      setBusySlotId(null);
    }
  };

  const handlePreviewAlert = () => {
    if (mySlot) {
      dispatchPreviewMeetingToast({
        kind: 'one_to_one',
        badge: '10-Min Reminder Preview · 1-to-1',
        title: mySlot.label || '1-to-1 Welcome Meeting',
        subtitle: `With Tr Hein · ${mySlot.durationMins} mins`,
        startIso: mySlot.dateTimeIso,
        targetTab: 'meetings',
        zoomLink: normalizeExternalUrl(mySlot.zoomLink),
      });
      return;
    }
    dispatchPreviewMeetingToast({
      kind: 'weekly_team',
      badge: '10-Min Reminder Preview · Monday Academic',
      title: 'Monday Academic Meeting',
      subtitle: `Every ${MONDAY_ACADEMIC_TIME_LABEL}`,
      startIso: getNextMyanmarMondaySlotIso(16, 30),
      targetTab: 'meetings',
      zoomLink: normalizedMondayZoom,
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Meetings" inShort={PAGE_SUMMARIES.meetings} />

      {/* Live 10-Minute Myanmar Time Reminder Status Strip */}
      <div className="rounded-2xl bg-white dark:bg-[#1F1629] border border-[#E5D9EC] dark:border-[#332442] px-4 py-3.5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#F4EEF7] dark:bg-[#2A1D38] text-[#A8567F] flex items-center justify-center shrink-0">
            <AlarmClock className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-bold text-[#1F122B] dark:text-[#F5EEF9]">
              Automatic 10-minute meeting alerts active ({MYANMAR_TIME_LABEL})
            </p>
            <p className="text-xs text-[#5A4A66] dark:text-[#BBAAC9] tabular-nums">
              Current Myanmar Time:{' '}
              <strong className="text-[#3B1050] dark:text-[#E8D5F5]">{mmtClockText}</strong> ·
              Alerts pop up with a chime 10 mins before our Monday Academic Meeting (4:30 PM),
              1-to-1s, workshops &amp; observations.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handlePreviewAlert}
          className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#F4EEF7] hover:bg-[#E8DCF0] dark:bg-[#2A1D38] dark:hover:bg-[#3A274A] text-xs font-bold text-[#3B1050] dark:text-[#E8D5F5] whitespace-nowrap shrink-0 transition-colors"
        >
          <AlarmClock className="w-3.5 h-3.5 text-[#A8567F]" />
          Preview 10-min alert
        </button>
      </div>

      {/* 0. MONTHLY SESSIONS CALENDAR VIEW (Myanmar Time · MMT) */}
      <MeetingsCalendar
        oneToOneSlots={oneToOneSlots}
        trainingSessions={trainingSessions}
        observations={observations}
        weeklyMeetingInfo={weeklyMeetingInfo}
        meetingAgendaItems={meetingAgendaItems}
        myUid={user?.uid || ''}
        isAdmin={isAdmin}
        canInteract={canInteract}
        hasMyBookedSlot={Boolean(mySlot)}
        busySlotId={busySlotId}
        onBookSlot={handleBookSlot}
        onCancelSlot={handleCancelSlot}
        onManageSlot={isAdmin ? (slotId) => setActiveInviteSlotId(slotId) : undefined}
        onOpenWeeklyRoom={(openEditor) => {
          if (openEditor && isAdmin) {
            openInfoEditor();
          }
          window.setTimeout(() => {
            document
              .getElementById('weekly-meeting-room')
              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 40);
        }}
        onOpenOneToOne={() => {
          document
            .getElementById('one-to-one-section')
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }}
        onNavigate={onNavigate}
      />

      {/* 1. MONDAY ACADEMIC MEETING — FIXED SCHEDULE, ZOOM LINK, AGENDA TOPICS & TAKEAWAYS */}
      <section
        id="weekly-meeting-room"
        className="scroll-mt-20 bg-white dark:bg-[#1F1629] rounded-2xl border-2 border-[#A8567F]/40 dark:border-[#6D3A58] p-5 sm:p-6 shadow-sm space-y-5"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#F0E6F5] dark:border-[#2E203D] pb-4">
          <div className="space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#A8567F] dark:text-[#D98EB3] flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              Fixed Weekly Academic Meeting · With Tr YAO
            </p>
            <h2 className="text-xl font-bold text-[#1F122B] dark:text-[#F5EEF9] flex items-center gap-2">
              <Video className="w-5 h-5 text-[#A8567F]" />
              Monday Academic Meeting
            </h2>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#F4EEF7] dark:bg-[#2A1D38] text-xs font-bold text-[#3B1050] dark:text-[#E8D5F5]">
                <Clock className="w-3.5 h-3.5 text-[#A8567F]" />
                {MONDAY_ACADEMIC_TIME_LABEL}
              </span>
              {mondayScheduleLabel !== MONDAY_ACADEMIC_DEFAULT_SCHEDULE && (
                <span className="text-xs text-[#5A4A66] dark:text-[#BBAAC9]">
                  {mondayScheduleLabel}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {normalizedMondayZoom && (
              <a
                href={normalizedMondayZoom}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap"
              >
                <Video className="w-4 h-4" />
                Join Monday Zoom
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            <a
              href={getGoogleCalendarUrl({
                title: 'YAO English: Monday Academic Meeting',
                startIso: nextMondayStartIso,
                durationMins: 60,
                description: `Weekly Monday Academic Meeting (${MONDAY_ACADEMIC_TIME_LABEL})`,
                location: normalizedMondayZoom || 'Zoom / Online',
              })}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E5D9EC] dark:border-[#332442] bg-[#FAF7FC] dark:bg-[#160F1F] text-xs font-semibold text-[#3B1050] dark:text-[#E8D5F5] whitespace-nowrap"
            >
              <CalendarPlus className="w-3.5 h-3.5 text-[#A8567F]" />
              Google Calendar
            </a>
            <button
              type="button"
              onClick={() =>
                downloadIcsEvent({
                  title: 'YAO English: Monday Academic Meeting',
                  startIso: nextMondayStartIso,
                  durationMins: 60,
                  description: `Weekly Monday Academic Meeting (${MONDAY_ACADEMIC_TIME_LABEL})`,
                  location: normalizedMondayZoom || 'Zoom / Online',
                })
              }
              className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E5D9EC] dark:border-[#332442] bg-[#FAF7FC] dark:bg-[#160F1F] text-xs font-semibold text-[#3B1050] dark:text-[#E8D5F5] whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[#A8567F]" />
              .ics
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => (editingInfo ? setEditingInfo(false) : openInfoEditor())}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F4EEF7] dark:bg-[#2A1D38] text-[#3B1050] dark:text-[#E8D5F5] text-xs font-bold whitespace-nowrap"
              >
                {editingInfo ? <X className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
                {editingInfo ? 'Close editor' : 'Edit Zoom link & notes'}
              </button>
            )}
          </div>
        </div>

        {/* Admin Zoom Link & Action Notes Editor */}
        {isAdmin && editingInfo && (
          <form
            onSubmit={handleSaveMeetingInfo}
            className="rounded-2xl bg-[#FAF7FC] dark:bg-[#160F1F] border border-[#A8567F]/40 p-4 space-y-3"
          >
            <p className="text-xs font-bold text-[#3B1050] dark:text-[#E8D5F5]">
              Update Monday Academic Meeting Details (Zoom link automatically appears inside the
              10-minute reminder toast every Monday at 4:20 PM MMT!)
            </p>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Fixed Weekly Time</label>
                <div className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#E5D9EC] dark:border-[#332442] bg-[#F4EEF7] dark:bg-[#2A1D38] text-sm font-bold text-[#3B1050] dark:text-[#E8D5F5] flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#A8567F] shrink-0" />
                  {MONDAY_ACADEMIC_TIME_LABEL}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Optional Next Date / Note Label
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={infoDateLabel}
                  onChange={(e) => setInfoDateLabel(e.target.value)}
                  placeholder={MONDAY_ACADEMIC_DEFAULT_SCHEDULE}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#E5D9EC] dark:border-[#332442] bg-white dark:bg-[#1F1629] text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Monday Academic Meeting Zoom Link
              </label>
              <input
                type="text"
                maxLength={500}
                value={infoZoomLink}
                onChange={(e) => setInfoZoomLink(e.target.value)}
                placeholder="https://zoom.us/j/..."
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#E5D9EC] dark:border-[#332442] bg-white dark:bg-[#1F1629] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Latest Monday Meeting Takeaways &amp; Action Notes
              </label>
              <textarea
                rows={4}
                maxLength={2500}
                value={infoNotes}
                onChange={(e) => setInfoNotes(e.target.value)}
                placeholder="Summarize key decisions, action items, and next steps from our latest Monday Academic Meeting..."
                className="w-full px-3 py-2 rounded-xl border border-[#E5D9EC] dark:border-[#332442] bg-white dark:bg-[#1F1629] text-sm"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingInfo(false)}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#E5D9EC] text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingInfo}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#3B1050] hover:bg-[#4E1869] text-white text-xs font-semibold disabled:opacity-50"
              >
                {savingInfo ? 'Saving...' : 'Save meeting details'}
              </button>
            </div>
          </form>
        )}

        <div className="grid lg:grid-cols-12 gap-5 items-start">
          {/* Left: 1-Line Monday Agenda Topics */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#1F122B] dark:text-[#F5EEF9] flex items-center gap-1.5">
                <ListTodo className="w-4 h-4 text-[#A8567F]" />
                Monday Meeting Agenda Topics ({openAgendaCount} open)
              </h3>
            </div>

            {canInteract && (
              <form
                onSubmit={handleAddAgendaItem}
                className="p-3.5 rounded-xl bg-[#FAF7FC] dark:bg-[#160F1F] border border-[#E5D9EC] dark:border-[#332442] space-y-2.5"
              >
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={300}
                    value={agendaTopic}
                    onChange={(e) => setAgendaTopic(e.target.value)}
                    placeholder="Add a 1-line agenda topic before Monday's meeting..."
                    className="flex-1 min-h-[42px] px-3 py-2 rounded-xl border border-[#E5D9EC] dark:border-[#332442] bg-white dark:bg-[#1F1629] text-sm"
                  />
                  <button
                    type="submit"
                    disabled={savingAgenda || agendaTopic.trim().length < 3}
                    className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#3B1050] hover:bg-[#4E1869] text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                  >
                    <Plus className="w-4 h-4" />
                    {savingAgenda ? 'Adding...' : 'Add topic'}
                  </button>
                </div>
                <input
                  type="text"
                  maxLength={600}
                  value={agendaDetails}
                  onChange={(e) => setAgendaDetails(e.target.value)}
                  placeholder="Optional short detail (e.g., level or class context)"
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[#E5D9EC] dark:border-[#332442] bg-white dark:bg-[#1F1629] text-xs"
                />
              </form>
            )}

            {meetingAgendaItems.length === 0 ? (
              <p className="text-xs text-[#5A4A66] dark:text-[#BBAAC9] py-2">
                No Monday agenda topics added yet. Drop any question, pacing issue, or idea you want
                to discuss with Tr YAO and the team on Monday at 4:30 PM MMT!
              </p>
            ) : (
              <ul className="space-y-2">
                {meetingAgendaItems.map((item) => {
                  const isMine = item.authorUid === user?.uid;
                  return (
                    <li
                      key={item.id}
                      className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 ${
                        item.status === 'discussed'
                          ? 'bg-[#FAF7FC]/60 dark:bg-[#160F1F]/60 border-[#E5D9EC] dark:border-[#2E203D] opacity-75'
                          : 'bg-[#FAF7FC] dark:bg-[#160F1F] border-[#E5D9EC] dark:border-[#332442]'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span
                            className={`px-2 py-0.5 rounded-md font-bold ${
                              item.status === 'discussed'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                                : 'bg-[#3B1050] text-white'
                            }`}
                          >
                            {item.status === 'discussed' ? 'Discussed' : 'Open'}
                          </span>
                          <span className="font-semibold text-[#3B1050] dark:text-[#E2B8D0]">
                            {item.authorName}
                          </span>
                        </div>
                        <p
                          className={`text-sm font-semibold ${
                            item.status === 'discussed'
                              ? 'line-through text-[#5A4A66] dark:text-[#9D8AAD]'
                              : 'text-[#1F122B] dark:text-[#F5EEF9]'
                          }`}
                        >
                          {item.topic}
                        </p>
                        {item.details && (
                          <p className="text-xs text-[#5A4A66] dark:text-[#BBAAC9]">
                            {item.details}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => handleToggleAgendaStatus(item)}
                            className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E5D9EC] dark:border-[#332442] bg-white dark:bg-[#1F1629] text-[11px] font-semibold text-[#3B1050] dark:text-[#E8D5F5]"
                          >
                            <Check className="w-3 h-3" />
                            {item.status === 'open' ? 'Done' : 'Reopen'}
                          </button>
                        )}
                        {(isAdmin || isMine) && (
                          <button
                            type="button"
                            onClick={() => handleDeleteAgendaItem(item.id)}
                            className="p-1.5 rounded-lg text-[#7A6888] hover:text-red-600 dark:hover:text-red-400"
                            aria-label="Delete agenda item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Right: Latest Meeting Takeaways & Action Notes */}
          <div className="lg:col-span-5 rounded-2xl bg-[#FAF7FC] dark:bg-[#160F1F] border border-[#E5D9EC] dark:border-[#332442] p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#1F122B] dark:text-[#F5EEF9] flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-[#A8567F]" />
              Latest Meeting Takeaways &amp; Action Notes
            </h3>
            {weeklyMeetingInfo?.latestNotes ? (
              <div className="space-y-2">
                <p className="text-xs sm:text-sm text-[#3A2847] dark:text-[#DFD0EC] leading-relaxed whitespace-pre-line">
                  {weeklyMeetingInfo.latestNotes}
                </p>
                <p className="text-[11px] text-[#7A6888] dark:text-[#9D8AAD]">
                  Updated by {weeklyMeetingInfo.updatedBy}
                  {weeklyMeetingInfo.updatedAt?.toDate?.()
                    ? ` · ${formatLocalDateTime(weeklyMeetingInfo.updatedAt.toDate().toISOString())}`
                    : ''}
                </p>
              </div>
            ) : (
              <p className="text-xs text-[#5A4A66] dark:text-[#BBAAC9] leading-relaxed">
                {isAdmin
                  ? 'Click "Edit Zoom link & notes" above after Monday’s meeting to share key takeaways and next steps here.'
                  : 'Key takeaways and action items from our latest Monday Academic Meeting will appear here.'}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* 3. BOOK YOUR 1-TO-1 WELCOME MEETING (WITH TR HEIN) */}
      <section
        id="one-to-one-section"
        className="scroll-mt-20 bg-white dark:bg-[#1F1629] rounded-2xl border border-[#E5D9EC] dark:border-[#332442] p-5 sm:p-6 shadow-sm space-y-4"
      >
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-[#1F122B] dark:text-[#F5EEF9] flex items-center gap-2">
            <CalendarClock className="w-5 h-5 text-[#A8567F]" />
            Book Your 1-to-1 Welcome Meeting
          </h2>
          <p className="text-xs text-[#5A4A66] dark:text-[#BBAAC9]">
            A relaxed 15–20 minute chat with Tr Hein (and the Founder where possible) to hear your
            goals and questions. Times shown in <strong>{getViewerTimeZone()}</strong>.
          </p>
        </div>

        {mySlot ? (
          <div className="rounded-2xl bg-[#F4EEF7] dark:bg-[#2A1D38] border border-[#E5D9EC] dark:border-[#3E2D52] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <CalendarCheck className="w-4 h-4" />
                Your booked 1-to-1 slot (also shown on Home &amp; Calendar)
              </p>
              <h3 className="text-base font-bold text-[#1F122B] dark:text-[#F5EEF9]">
                {mySlot.label}
              </h3>
              <p className="text-sm text-[#3B1050] dark:text-[#E8D5F5] tabular-nums">
                {formatLocalDateTime(mySlot.dateTimeIso)} · {mySlot.durationMins} mins
              </p>
              {mySlot.notes && (
                <p className="text-xs text-[#5A4A66] dark:text-[#BBAAC9]">
                  Your note: {mySlot.notes}
                </p>
              )}
              {mySlot.inviteMessage && (
                <p className="text-xs text-[#3B1050] dark:text-[#E8D5F5] bg-white/80 dark:bg-[#1F1629] border border-[#E5D9EC] dark:border-[#332442] rounded-xl px-3 py-2 leading-relaxed">
                  <strong>Note from Tr Hein:</strong> {mySlot.inviteMessage}
                </p>
              )}
              {!normalizeExternalUrl(mySlot.zoomLink) && (
                <p className="text-[11px] text-[#7A6888] dark:text-[#9D8AAD]">
                  Your Zoom link will appear right here and in your Calendar as soon as Tr Hein adds it.
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {normalizeExternalUrl(mySlot.zoomLink) && (
                <a
                  href={normalizeExternalUrl(mySlot.zoomLink)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap"
                >
                  <Video className="w-4 h-4" />
                  Join Zoom Link
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setActiveInviteSlotId(mySlot.id)}
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#A8567F] hover:bg-[#91446A] text-white text-xs font-bold whitespace-nowrap"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  Zoom &amp; Invite
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  downloadIcsEvent({
                    title: `YAO 1-to-1: ${mySlot.label}`,
                    startIso: mySlot.dateTimeIso,
                    durationMins: mySlot.durationMins,
                    description: mySlot.notes
                      ? `1-to-1 welcome chat with Tr Hein.\nYour note: ${mySlot.notes}`
                      : '1-to-1 welcome chat with Tr Hein (YAO English Teacher Hub).',
                    location: normalizeExternalUrl(mySlot.zoomLink) || 'Zoom / Online',
                  })
                }
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#1F1629] border border-[#E5D9EC] dark:border-[#332442] text-xs font-semibold text-[#3B1050] dark:text-[#E8D5F5] whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-[#A8567F]" />
                Download .ics
              </button>
              <a
                href={getGoogleCalendarUrl({
                  title: `YAO 1-to-1: ${mySlot.label}`,
                  startIso: mySlot.dateTimeIso,
                  durationMins: mySlot.durationMins,
                  description: mySlot.notes
                    ? `1-to-1 welcome chat with Tr Hein.\nYour note: ${mySlot.notes}`
                    : '1-to-1 welcome chat with Tr Hein (YAO English Teacher Hub).',
                  location: normalizeExternalUrl(mySlot.zoomLink) || 'Zoom / Online',
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#1F1629] border border-[#E5D9EC] dark:border-[#332442] text-xs font-semibold text-[#3B1050] dark:text-[#E8D5F5] whitespace-nowrap"
              >
                <CalendarPlus className="w-3.5 h-3.5 text-[#A8567F]" />
                Google Calendar
              </a>
              <button
                type="button"
                disabled={busySlotId === mySlot.id}
                onClick={() => handleCancelSlot(mySlot.id)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-white dark:bg-[#1F1629] border border-[#E5D9EC] dark:border-[#332442] text-xs font-semibold text-red-600 dark:text-red-400 whitespace-nowrap"
              >
                {busySlotId === mySlot.id ? 'Updating...' : 'Cancel / change slot'}
              </button>
            </div>
          </div>
        ) : availableSlots.length === 0 ? (
          <p className="text-sm text-[#5A4A66] dark:text-[#BBAAC9] py-4">
            No open 1-to-1 slots right now — Tr Hein will post new slots soon.
          </p>
        ) : (
          <div className="space-y-4">
            {canInteract && (
              <div>
                <label className="block text-xs font-semibold text-[#5A4A66] dark:text-[#BBAAC9] mb-1">
                  Optional topic you want to mention (before clicking a slot)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={bookingNotes}
                  onChange={(e) => setBookingNotes(e.target.value)}
                  placeholder="e.g., Ideas for my B1 or IELTS group, or a question about materials"
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#E5D9EC] dark:border-[#332442] bg-[#FAF7FC] dark:bg-[#140D1A] text-sm"
                />
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-3">
              {availableSlots.map((slot) => (
                <div
                  key={slot.id}
                  className="p-4 rounded-xl border border-[#E5D9EC] dark:border-[#332442] bg-[#FAF7FC] dark:bg-[#160F1F] flex flex-col justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-bold text-[#1F122B] dark:text-[#F5EEF9]">
                      {slot.label}
                    </p>
                    <p className="text-xs text-[#5A4A66] dark:text-[#BBAAC9] mt-0.5 tabular-nums">
                      {formatLocalDateTime(slot.dateTimeIso)} · {slot.durationMins} mins
                    </p>
                    {normalizeExternalUrl(slot.zoomLink) && (
                      <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 mt-1 flex items-center gap-1">
                        <Video className="w-3 h-3" />
                        Zoom link ready after booking
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {canInteract && (
                      <button
                        type="button"
                        disabled={busySlotId === slot.id}
                        onClick={() => handleBookSlot(slot.id)}
                        className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-[#3B1050] hover:bg-[#4E1869] text-white text-xs font-semibold transition-colors disabled:opacity-50"
                      >
                        {busySlotId === slot.id ? 'Booking...' : 'Pick this slot'}
                      </button>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setActiveInviteSlotId(slot.id)}
                        className="min-h-[42px] inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#E5D9EC] dark:border-[#332442] bg-white dark:bg-[#1F1629] text-[#3B1050] dark:text-[#E8D5F5] text-xs font-semibold"
                      >
                        <Link2 className="w-3.5 h-3.5 text-[#A8567F]" />
                        {slot.zoomLink ? 'Edit Zoom' : 'Set Zoom'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Already Booked 1-to-1 Sessions (visible across all teacher accounts so everyone sees taken slots) */}
        {otherBookedSlots.length > 0 && (
          <div className="pt-4 border-t border-[#F0E6F5] dark:border-[#2E203D] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#1F122B] dark:text-[#F5EEF9] flex items-center gap-1.5">
                <CalendarCheck className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                Already Booked 1-to-1 Sessions ({otherBookedSlots.length})
              </h3>
              <span className="text-[11px] text-[#7A6888] dark:text-[#9D8AAD]">
                {isAdmin
                  ? 'Click "Zoom & Remind" to attach a Zoom link and alert the teacher on their Hub'
                  : 'Shown so you can see which times are already reserved by teammates'}
              </span>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              {otherBookedSlots.map((slot) => {
                const slotZoom = isAdmin ? normalizeExternalUrl(slot.zoomLink) : undefined;
                return (
                  <div
                    key={slot.id}
                    className="p-4 rounded-xl border border-sky-200/80 dark:border-sky-900/60 bg-sky-50/50 dark:bg-sky-950/20 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-100 dark:bg-sky-950/70 text-sky-900 dark:text-sky-200 border border-sky-300/60 dark:border-sky-800 text-[11px] font-bold">
                          Booked · {slot.bookedByName}
                        </span>
                        <span className="text-[11px] font-semibold text-[#5A4A66] dark:text-[#BBAAC9] tabular-nums">
                          {slot.durationMins} mins
                        </span>
                      </div>
                      <p className="text-sm font-bold text-[#1F122B] dark:text-[#F5EEF9]">
                        {slot.label}
                      </p>
                      <p className="text-xs text-[#5A4A66] dark:text-[#BBAAC9] tabular-nums">
                        {formatLocalDateTime(slot.dateTimeIso)}
                      </p>
                      {isAdmin && slot.notes && (
                        <p className="text-xs text-[#3B1050] dark:text-[#DFD0EC]">
                          Teacher note: &ldquo;{slot.notes}&rdquo;
                        </p>
                      )}
                    </div>

                    {isAdmin && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {slotZoom && (
                          <a
                            href={slotZoom}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                          >
                            <Video className="w-3.5 h-3.5" />
                            Join Zoom
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => setActiveInviteSlotId(slot.id)}
                          className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#A8567F] hover:bg-[#91446A] text-white text-xs font-bold"
                        >
                          <BellRing className="w-3.5 h-3.5" />
                          {slotZoom ? 'Remind & Invite' : 'Add Zoom & Remind'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      <OneToOneInviteModal
        slot={activeInviteSlot}
        onClose={() => setActiveInviteSlotId(null)}
      />
    </div>
  );
}
