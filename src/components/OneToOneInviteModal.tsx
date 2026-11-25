import React, { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Link2,
  Mail,
  Save,
  Send,
  Video,
  X,
} from 'lucide-react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useHub } from '../context/HubContext';
import {
  formatLocalDateTime,
  getGmailComposeUrl,
  normalizeExternalUrl,
} from '../utils/helpers';
import { sendDirectMeetingReminder } from '../utils/notifications';
import type { OneToOneSlot } from '../types';

interface OneToOneInviteModalProps {
  slot: OneToOneSlot | null;
  onClose: () => void;
}

export function OneToOneInviteModal({ slot, onClose }: OneToOneInviteModalProps) {
  const { user, isAdmin, myProfile, allowlist, userPresences } = useHub();

  const [zoomLink, setZoomLink] = useState('');
  const [inviteMessage, setInviteMessage] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [savingLink, setSavingLink] = useState(false);
  const [sendingReminder, setSendingReminder] = useState(false);
  const [statusBanner, setStatusBanner] = useState('');
  const [copied, setCopied] = useState(false);

  // Auto-resolve the booked teacher's email from registered presence or allowlist
  const detectedEmail = useMemo(() => {
    if (!slot?.bookedByUid) return '';
    const byPresence = userPresences.find((u) => u.uid === slot.bookedByUid);
    if (byPresence?.email) return byPresence.email;
    const lowerName = (slot.bookedByName || '').trim().toLowerCase();
    if (lowerName) {
      const byAllow = allowlist.find(
        (a) => !a.isSample && a.displayName.trim().toLowerCase() === lowerName
      );
      if (byAllow?.email) return byAllow.email;
    }
    return '';
  }, [slot, userPresences, allowlist]);

  useEffect(() => {
    if (!slot) return;
    setZoomLink(slot.zoomLink || '');
    const whenText = formatLocalDateTime(slot.dateTimeIso);
    const defaultMsg =
      slot.inviteMessage?.trim() ||
      (slot.bookedByName
        ? `Hi ${slot.bookedByName}, friendly reminder for our 1-to-1 session (${slot.label}) on ${whenText} (${slot.durationMins} mins). Please join using the Zoom link below — looking forward to chatting!`
        : `Looking forward to our ${slot.durationMins}-minute 1-to-1 welcome chat!`);
    setInviteMessage(defaultMsg);
    setRecipientEmail(detectedEmail);
    setStatusBanner('');
    setCopied(false);
  }, [slot, detectedEmail]);

  if (!slot || !isAdmin) return null;

  const whenText = formatLocalDateTime(slot.dateTimeIso);
  const normalizedZoom = normalizeExternalUrl(zoomLink) || '';
  const senderName = myProfile?.displayName || user?.displayName || 'Tr Hein Tay Za';
  const emailSubject = `[YAO English] 1-to-1 Zoom Link & Reminder: ${slot.label} (${whenText})`;
  const fullEmailBody = [
    inviteMessage.trim() ||
      `Hi ${slot.bookedByName || 'Teacher'}, here are the details for our upcoming 1-to-1 session:`,
    '',
    `Session: ${slot.label}`,
    `Time: ${whenText} (${slot.durationMins} mins)`,
    normalizedZoom ? `Zoom Link: ${normalizedZoom}` : 'Zoom Link: (Will be shared shortly on YAO Teacher Hub)',
    '',
    `You can also join anytime directly from the Meetings tab on YAO English Teacher Hub.`,
    '',
    `Warm regards,`,
    senderName,
  ].join('\n');

  const trimmedEmail = recipientEmail.trim();
  const gmailHref = getGmailComposeUrl({
    to: trimmedEmail ? [trimmedEmail] : [],
    subject: emailSubject,
    body: fullEmailBody,
  });
  const mailtoHref = `mailto:${encodeURIComponent(trimmedEmail)}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(fullEmailBody)}`;

  const saveSlotDetails = async (): Promise<string> => {
    const cleanZoom = (normalizeExternalUrl(zoomLink) || '').slice(0, 500);
    const cleanMsg = inviteMessage.trim().slice(0, 600);
    await updateDoc(doc(db, 'oneToOneSlots', slot.id), {
      zoomLink: cleanZoom,
      inviteMessage: cleanMsg,
      updatedAt: serverTimestamp(),
    });
    return cleanZoom;
  };

  const handleSaveZoomOnly = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingLink(true);
    setStatusBanner('');
    try {
      await saveSlotDetails();
      setStatusBanner(
        slot.bookedByUid
          ? `Saved! ${slot.bookedByName} can now click "Join Zoom Link" directly from their calendar & Meetings page.`
          : 'Zoom link saved to this 1-to-1 slot.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `oneToOneSlots/${slot.id}`);
    } finally {
      setSavingLink(false);
    }
  };

  const handleSendWebsiteReminder = async () => {
    if (!user || !slot.bookedByUid) return;
    setSendingReminder(true);
    setStatusBanner('');
    try {
      const savedZoom = await saveSlotDetails();
      const shortMsg = `${inviteMessage.trim() || `Friendly reminder for your 1-to-1 session on ${whenText}.`}${
        savedZoom ? '' : ` (${whenText})`
      }`.slice(0, 600);

      await sendDirectMeetingReminder({
        actorUid: user.uid,
        actorName: senderName,
        targetUid: slot.bookedByUid,
        title: `1-to-1 Reminder (${whenText}): ${slot.label}`.slice(0, 160),
        message: shortMsg,
        actionUrl: savedZoom || undefined,
        targetTab: 'meetings',
      });

      setStatusBanner(
        `Sent! A live chime alert & Zoom button just popped up on ${slot.bookedByName}'s website account.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'notifications/meeting_reminder');
    } finally {
      setSendingReminder(false);
    }
  };

  const handleCopyInvite = () => {
    const text = trimmedEmail
      ? `To: ${trimmedEmail}\nSubject: ${emailSubject}\n\n${fullEmailBody}`
      : `${emailSubject}\n\n${fullEmailBody}`;
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-[65] bg-black/55 backdrop-blur-xs flex items-center justify-center p-4 no-print"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-w-xl w-full bg-white dark:bg-[#1F1629] rounded-2xl border border-[#E5D9EC] dark:border-[#332442] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E5D9EC] dark:border-[#332442] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#F4EEF7] dark:bg-[#2A1D38] text-[#A8567F] flex items-center justify-center shrink-0">
              <Video className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-[#1F122B] dark:text-[#F5EEF9] truncate">
                {slot.bookedByName
                  ? `Zoom Link, Invite & Reminder · ${slot.bookedByName}`
                  : `Set 1-to-1 Zoom Link · ${slot.label}`}
              </h3>
              <p className="text-xs text-[#5A4A66] dark:text-[#BBAAC9] tabular-nums">
                {slot.label} · {whenText} ({slot.durationMins} mins)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-xl text-[#5A4A66] hover:bg-[#F4EEF7] dark:hover:bg-[#2A1D38] shrink-0"
            aria-label="Close 1-to-1 invite dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSaveZoomOnly} className="p-5 overflow-y-auto space-y-4">
          {statusBanner && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 flex items-start gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{statusBanner}</span>
            </div>
          )}

          {/* Zoom Link Field */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#1F122B] dark:text-[#F5EEF9] flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5 text-[#A8567F]" />
              1-to-1 Zoom / Meeting Link
            </label>
            <input
              type="text"
              maxLength={500}
              value={zoomLink}
              onChange={(e) => setZoomLink(e.target.value)}
              placeholder="https://zoom.us/j/... or meet.google.com/..."
              className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#E5D9EC] dark:border-[#332442] bg-[#FAF7FC] dark:bg-[#140D1A] text-sm text-[#1F122B] dark:text-[#F5EEF9]"
            />
            <p className="text-[11px] text-[#5A4A66] dark:text-[#BBAAC9]">
              Once saved, the green <strong>Join Zoom Link</strong> button appears immediately on the
              booked teacher&apos;s Calendar, Meetings page, Home card, and 10-minute alert.
            </p>
          </div>

          {/* Personal Invite / Reminder Message */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[#1F122B] dark:text-[#F5EEF9]">
              Message for the teacher (shown on Hub &amp; included in reminders)
            </label>
            <textarea
              rows={3}
              maxLength={600}
              value={inviteMessage}
              onChange={(e) => setInviteMessage(e.target.value)}
              placeholder="Write a warm note, topic to prepare, or reminder..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5D9EC] dark:border-[#332442] bg-[#FAF7FC] dark:bg-[#140D1A] text-sm text-[#1F122B] dark:text-[#F5EEF9]"
            />
          </div>

          {/* Save Link & Instant Website Reminder Actions */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={savingLink}
              className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#3B1050] hover:bg-[#4E1869] text-white text-xs font-bold disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {savingLink ? 'Saving...' : 'Save Zoom Link & Message'}
            </button>

            {slot.bookedByUid && (
              <button
                type="button"
                disabled={sendingReminder}
                onClick={handleSendWebsiteReminder}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#A8567F] hover:bg-[#91446A] text-white text-xs font-bold disabled:opacity-50"
              >
                <BellRing className="w-3.5 h-3.5" />
                {sendingReminder ? 'Sending alert...' : 'Send Live Reminder on Website'}
              </button>
            )}
          </div>

          {/* Optional Direct Email / Copy Section */}
          {slot.bookedByUid && (
            <div className="rounded-xl bg-[#FAF7FC] dark:bg-[#160F1F] border border-[#E5D9EC] dark:border-[#332442] p-4 space-y-3">
              <div className="space-y-1">
                <p className="text-xs font-bold text-[#3B1050] dark:text-[#E8D5F5] flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-[#A8567F]" />
                  Optional: Send Invite &amp; Reminder to Teacher&apos;s Email
                </p>
                <p className="text-[11px] text-[#5A4A66] dark:text-[#BBAAC9]">
                  Opens Gmail or your email app with the teacher&apos;s email, Zoom link, and message
                  already filled in — or copy to send via Viber / Messenger.
                </p>
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-[#5A4A66] dark:text-[#BBAAC9]">
                  Teacher Email {detectedEmail ? '(auto-detected from registered users)' : '(optional — enter email)'}
                </label>
                <input
                  type="email"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="teacher.email@gmail.com"
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-[#E5D9EC] dark:border-[#332442] bg-white dark:bg-[#1F1629] text-xs text-[#1F122B] dark:text-[#F5EEF9]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={gmailHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                >
                  <Send className="w-3.5 h-3.5" />
                  Open in Gmail
                  <ExternalLink className="w-3 h-3" />
                </a>
                <a
                  href={mailtoHref}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E5D9EC] dark:border-[#332442] bg-white dark:bg-[#1F1629] text-xs font-semibold text-[#3B1050] dark:text-[#E8D5F5]"
                >
                  <Mail className="w-3.5 h-3.5 text-[#A8567F]" />
                  Email App
                </a>
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E5D9EC] dark:border-[#332442] bg-white dark:bg-[#1F1629] text-xs font-semibold text-[#3B1050] dark:text-[#E8D5F5]"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-[#A8567F]" />
                  )}
                  {copied ? 'Copied invite!' : 'Copy Invite & Link'}
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
