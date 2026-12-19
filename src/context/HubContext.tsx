import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  completeEmailLinkSignInIfPresent,
  db,
  emailToKey,
  handleFirestoreError,
  OperationType,
  testConnection,
} from '../firebase';
import type { PendingEmailDraft } from '../components/EmailConfirmModal';
import type {
  AllowlistEntry,
  AnonymousSuggestion,
  CurriculumMapDoc,
  FaqItem,
  GalleryItem,
  HelloPost,
  HubConfigDoc,
  HubNotification,
  LessonObsHubDoc,
  LessonPlanSubmission,
  MeetingAgendaItem,
  NeedsSurveyDoc,
  ObservationDoc,
  OneToOneSlot,
  ResourceItem,
  RevokedUserDoc,
  SiteLinkDoc,
  SyllabusEntry,
  TeacherFolderDoc,
  TeacherFolderPlanDoc,
  TeacherProfile,
  TeacherResourceState,
  TeacherWeeklyCheckin,
  TrainingResponse,
  TrainingSession,
  UserAccountDoc,
  UserPresenceDoc,
  UserRole,
  WeeklyMeetingInfo,
  WelcomePackItem,
  WelcomeProgressDoc,
} from '../types';
import { DEFAULT_SITE_LINKS, mergeWithDefaultSiteLinks } from '../content/siteLinksDefaults';

interface HubContextValue {
  user: User | null;
  authLoading: boolean;
  needsEmailLinkConfirm: boolean;
  setNeedsEmailLinkConfirm: (v: boolean) => void;
  isAllowed: boolean;
  isRevoked: boolean;
  isUnapproved: boolean;
  role: UserRole;
  isPrimaryOwner: boolean;
  isAdmin: boolean;
  isFounder: boolean;
  isTeacher: boolean;
  isViewer: boolean;
  canInteract: boolean;
  myProfile: TeacherProfile | null;
  profileLoaded: boolean;
  syncError: Error | null;
  darkMode: boolean;
  toggleDarkMode: () => void;
  pendingEmailDraft: PendingEmailDraft | null;
  queueEmailConfirmation: (draft: PendingEmailDraft) => void;
  clearPendingEmailDraft: () => void;

  // Live collections
  allowlist: AllowlistEntry[];
  teachers: TeacherProfile[];
  hubConfig: Record<string, HubConfigDoc>;
  helloFeed: HelloPost[];
  curriculumMaps: CurriculumMapDoc[];
  galleryItems: GalleryItem[];
  resources: ResourceItem[];
  myResourceStates: Record<string, TeacherResourceState>;
  allResourceStates: TeacherResourceState[];
  trainingSessions: TrainingSession[];
  trainingResponses: TrainingResponse[];
  oneToOneSlots: OneToOneSlot[];
  observations: ObservationDoc[];
  mySurvey: NeedsSurveyDoc | null;
  allSurveys: NeedsSurveyDoc[];
  faqs: FaqItem[];
  suggestions: AnonymousSuggestion[];
  syllabusEntries: SyllabusEntry[];
  notifications: HubNotification[];
  myWeeklyCheckins: TeacherWeeklyCheckin[];
  allWeeklyCheckins: TeacherWeeklyCheckin[];
  weeklyMeetingInfo: WeeklyMeetingInfo | null;
  meetingAgendaItems: MeetingAgendaItem[];
  welcomePackItems: WelcomePackItem[];
  myWelcomeProgress: WelcomeProgressDoc | null;
  lessonPlans: LessonPlanSubmission[];
  lessonObsHub: LessonObsHubDoc | null;
  siteLinks: SiteLinkDoc[];
  users: UserAccountDoc[];
  userPresences: UserPresenceDoc[];
  revokedUsers: RevokedUserDoc[];
  myTeacherFolder: TeacherFolderDoc | null;
  myTeacherFolderPlans: TeacherFolderPlanDoc[];
  allTeacherFolders: TeacherFolderDoc[];
  allTeacherFolderPlans: TeacherFolderPlanDoc[];
  unseenFolderFeedbackCount: number;
  seenFolderFeedbackMap: Record<string, number>;
  markFolderPlanFeedbackSeen: (planId: string, feedbackMillis: number) => void;
  reportActiveTab: (tab: string) => void;
  hasSampleData: boolean;
}

const HubContext = createContext<HubContextValue | null>(null);

export function HubProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [needsEmailLinkConfirm, setNeedsEmailLinkConfirm] = useState(false);
  const [isAllowed, setIsAllowed] = useState(false);
  const [isRevoked, setIsRevoked] = useState(false);
  const [isUnapproved, setIsUnapproved] = useState(false);
  const [role, setRole] = useState<UserRole>('viewer');
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [syncError, setSyncError] = useState<Error | null>(null);
  const [pendingEmailDraft, setPendingEmailDraft] = useState<PendingEmailDraft | null>(null);

  const queueEmailConfirmation = (draft: PendingEmailDraft) => setPendingEmailDraft(draft);
  const clearPendingEmailDraft = () => setPendingEmailDraft(null);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('yao_hub_theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  // Live Firestore states
  const [allowlist, setAllowlist] = useState<AllowlistEntry[]>([]);
  const [teachers, setTeachers] = useState<TeacherProfile[]>([]);
  const [hubConfig, setHubConfig] = useState<Record<string, HubConfigDoc>>({});
  const [helloFeed, setHelloFeed] = useState<HelloPost[]>([]);
  const [curriculumMaps, setCurriculumMaps] = useState<CurriculumMapDoc[]>([]);
  const [galleryItems, setGalleryItems] = useState<GalleryItem[]>([]);
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [myResourceStates, setMyResourceStates] = useState<Record<string, TeacherResourceState>>({});
  const [allResourceStates, setAllResourceStates] = useState<TeacherResourceState[]>([]);
  const [trainingSessions, setTrainingSessions] = useState<TrainingSession[]>([]);
  const [trainingResponses, setTrainingResponses] = useState<TrainingResponse[]>([]);
  const [oneToOneSlots, setOneToOneSlots] = useState<OneToOneSlot[]>([]);
  const [observations, setObservations] = useState<ObservationDoc[]>([]);
  const [mySurvey, setMySurvey] = useState<NeedsSurveyDoc | null>(null);
  const [allSurveys, setAllSurveys] = useState<NeedsSurveyDoc[]>([]);
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [suggestions, setSuggestions] = useState<AnonymousSuggestion[]>([]);
  const [syllabusEntries, setSyllabusEntries] = useState<SyllabusEntry[]>([]);
  const [notifications, setNotifications] = useState<HubNotification[]>([]);
  const [myWeeklyCheckins, setMyWeeklyCheckins] = useState<TeacherWeeklyCheckin[]>([]);
  const [allWeeklyCheckins, setAllWeeklyCheckins] = useState<TeacherWeeklyCheckin[]>([]);
  const [weeklyMeetingInfo, setWeeklyMeetingInfo] = useState<WeeklyMeetingInfo | null>(null);
  const [meetingAgendaItems, setMeetingAgendaItems] = useState<MeetingAgendaItem[]>([]);
  const [welcomePackItems, setWelcomePackItems] = useState<WelcomePackItem[]>([]);
  const [myWelcomeProgress, setMyWelcomeProgress] = useState<WelcomeProgressDoc | null>(null);
  const [lessonPlans, setLessonPlans] = useState<LessonPlanSubmission[]>([]);
  const [lessonObsHub, setLessonObsHub] = useState<LessonObsHubDoc | null>(null);
  const [rawSiteLinks, setRawSiteLinks] = useState<SiteLinkDoc[]>([]);
  const [users, setUsers] = useState<UserAccountDoc[]>([]);
  const [userPresences, setUserPresences] = useState<UserPresenceDoc[]>([]);
  const [revokedUsers, setRevokedUsers] = useState<RevokedUserDoc[]>([]);
  const [myTeacherFolder, setMyTeacherFolder] = useState<TeacherFolderDoc | null>(null);
  const [myTeacherFolderPlans, setMyTeacherFolderPlans] = useState<TeacherFolderPlanDoc[]>([]);
  const [allTeacherFolders, setAllTeacherFolders] = useState<TeacherFolderDoc[]>([]);
  const [allTeacherFolderPlans, setAllTeacherFolderPlans] = useState<TeacherFolderPlanDoc[]>([]);
  const [seenFolderFeedbackMap, setSeenFolderFeedbackMap] = useState<Record<string, number>>({});
  const activeTabRef = useRef<string>('home');
  const presenceDocExistsRef = useRef<boolean>(false);
  const siteLinksSeededRef = useRef<boolean>(false);

  // Apply dark mode class to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('yao_hub_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  const toggleDarkMode = () => setDarkMode((prev) => !prev);

  // Startup connection check & Email Link completion
  useEffect(() => {
    testConnection();
    completeEmailLinkSignInIfPresent()
      .then((res) => {
        if (res.needsEmailPrompt) {
          setNeedsEmailLinkConfirm(true);
        }
      })
      .catch((err) => {
        console.error('Email link sign-in completion failed:', err);
      });
  }, []);

  // Auth listener + revocation check + invite-only approval + authoritative users/{uid}.role sync
  useEffect(() => {
    let unsubUserDoc: (() => void) | null = null;
    let unsubRevokedDoc: (() => void) | null = null;
    let unsubAllowDoc: (() => void) | null = null;

    const normalizeRole = (raw: unknown): UserRole => {
      if (raw === 'admin' || raw === 'founder' || raw === 'teacher' || raw === 'viewer') {
        return raw;
      }
      return 'viewer';
    };

    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (unsubUserDoc) {
        unsubUserDoc();
        unsubUserDoc = null;
      }
      if (unsubRevokedDoc) {
        unsubRevokedDoc();
        unsubRevokedDoc = null;
      }
      if (unsubAllowDoc) {
        unsubAllowDoc();
        unsubAllowDoc = null;
      }

      setUser(firebaseUser);
      if (!firebaseUser || !firebaseUser.email) {
        setIsRevoked(false);
        setIsUnapproved(false);
        setIsAllowed(false);
        setRole('viewer');
        setProfileLoaded(false);
        setAuthLoading(false);
        return;
      }

      const lowerEmail = firebaseUser.email.toLowerCase();
      const isBootstrapOwner = lowerEmail === BOOTSTRAPPED_ADMIN_EMAIL;
      const myKey = emailToKey(lowerEmail);
      const revokedRef = doc(db, 'revokedUsers', myKey);
      const allowRef = doc(db, 'allowlist', myKey);
      const userRef = doc(db, 'users', firebaseUser.uid);

      const initializeUserAccount = async () => {
        let allowSnapExists = false;
        let allowPreRole: UserRole = 'viewer';

        if (!isBootstrapOwner) {
          try {
            const allowSnap = await getDoc(allowRef);
            if (allowSnap.exists()) {
              allowSnapExists = true;
              allowPreRole = normalizeRole(allowSnap.data().role);
            }
          } catch {
            allowSnapExists = false;
          }
        }

        const userSnap = await getDoc(userRef);
        const existingRole = userSnap.exists() ? normalizeRole(userSnap.data().role) : null;
        const isExistingApprovedRole =
          existingRole === 'admin' || existingRole === 'founder' || existingRole === 'teacher';
        const isApproved = isBootstrapOwner || allowSnapExists || isExistingApprovedRole;

        if (!isApproved) {
          if (unsubUserDoc) {
            unsubUserDoc();
            unsubUserDoc = null;
          }
          setSyncError(null);
          setIsRevoked(false);
          setIsUnapproved(true);
          setIsAllowed(false);
          setRole('viewer');

          // Watch allowlist/{myKey}: if Tr Hein adds this email, admit them automatically
          if (!unsubAllowDoc) {
            unsubAllowDoc = onSnapshot(
              allowRef,
              (snap) => {
                if (snap.exists()) {
                  if (unsubAllowDoc) {
                    unsubAllowDoc();
                    unsubAllowDoc = null;
                  }
                  void initializeUserAccount().catch((admitErr) => {
                    console.error('Auto-admit verification error:', admitErr);
                  });
                }
              },
              (err) => {
                console.warn('Allowlist listener warning:', err);
              }
            );
          }
          return;
        }

        if (!userSnap.exists()) {
          let initialRole: UserRole = isBootstrapOwner ? 'admin' : 'viewer';
          if (!isBootstrapOwner && allowSnapExists) {
            if (
              allowPreRole === 'founder' ||
              allowPreRole === 'teacher' ||
              allowPreRole === 'viewer'
            ) {
              initialRole = allowPreRole;
            }
          }

          await setDoc(userRef, {
            uid: firebaseUser.uid,
            email: lowerEmail.slice(0, 200),
            displayName: (
              firebaseUser.displayName ||
              lowerEmail.split('@')[0] ||
              'YAO User'
            ).slice(0, 120),
            role: initialRole,
            photoUrl: (firebaseUser.photoURL || '').slice(0, 150000),
            updatedBy: isBootstrapOwner ? 'system' : '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setRole(initialRole);
        } else {
          const data = userSnap.data();
          const savedRole = isBootstrapOwner ? 'admin' : normalizeRole(data.role);
          setRole(savedRole);
          if (isBootstrapOwner && data.role !== 'admin') {
            await updateDoc(userRef, {
              role: 'admin',
              updatedBy: 'system',
              updatedAt: serverTimestamp(),
            });
          }
        }

        setIsRevoked(false);
        setIsUnapproved(false);
        setIsAllowed(true);

        if (unsubUserDoc) {
          unsubUserDoc();
          unsubUserDoc = null;
        }
        // Live listener so admin role changes in Admin portal > Users reflect immediately
        unsubUserDoc = onSnapshot(
          userRef,
          (snap) => {
            if (snap.exists()) {
              const nextRole = isBootstrapOwner ? 'admin' : normalizeRole(snap.data().role);
              setRole(nextRole);
            }
          },
          (err) => {
            console.warn('User role listener warning:', err);
          }
        );
      };

      try {
        if (!isBootstrapOwner) {
          const revSnap = await getDoc(revokedRef);
          let currentlyBlocked = revSnap.exists();

          // Live revocation listener: kicks user out immediately if admin blocks them while online
          unsubRevokedDoc = onSnapshot(
            revokedRef,
            (snap) => {
              if (snap.exists()) {
                currentlyBlocked = true;
                if (unsubUserDoc) {
                  unsubUserDoc();
                  unsubUserDoc = null;
                }
                if (unsubAllowDoc) {
                  unsubAllowDoc();
                  unsubAllowDoc = null;
                }
                setSyncError(null);
                setIsRevoked(true);
                setIsUnapproved(false);
                setIsAllowed(false);
                setRole('viewer');
              } else if (currentlyBlocked) {
                currentlyBlocked = false;
                setIsRevoked(false);
                void initializeUserAccount().catch((restoreErr) => {
                  console.error('Restore access verification error:', restoreErr);
                });
              }
            },
            (err) => {
              console.warn('Revocation listener warning:', err);
            }
          );

          if (currentlyBlocked) {
            setSyncError(null);
            setIsRevoked(true);
            setIsUnapproved(false);
            setIsAllowed(false);
            setRole('viewer');
            return;
          }
        } else {
          setIsRevoked(false);
          setIsUnapproved(false);
        }

        await initializeUserAccount();
      } catch (err) {
        console.error('User account verification error:', err);
        if (isBootstrapOwner) {
          setIsRevoked(false);
          setIsUnapproved(false);
          setIsAllowed(true);
          setRole('admin');
        } else {
          setIsAllowed(false);
          setRole('viewer');
        }
      } finally {
        setAuthLoading(false);
      }
    });

    return () => {
      if (unsubUserDoc) unsubUserDoc();
      if (unsubRevokedDoc) unsubRevokedDoc();
      if (unsubAllowDoc) unsubAllowDoc();
      unsubAuth();
    };
  }, []);

  const isPrimaryOwner = user?.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
  const isAdmin = role === 'admin';
  const isFounder = role === 'founder';
  const isTeacher = role === 'teacher';
  const isViewer = role === 'viewer';
  const canInteract = role === 'admin' || role === 'teacher';

  // Load teacher's seen feedback timestamps from localStorage
  useEffect(() => {
    if (!user?.uid) {
      setSeenFolderFeedbackMap({});
      return;
    }
    try {
      const raw = window.localStorage.getItem(`yao_seen_folder_feedback_${user.uid}`);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, number>;
        if (parsed && typeof parsed === 'object') {
          setSeenFolderFeedbackMap(parsed);
          return;
        }
      }
    } catch {
      // ignore storage errors
    }
    setSeenFolderFeedbackMap({});
  }, [user?.uid]);

  const markFolderPlanFeedbackSeen = useCallback(
    (planId: string, feedbackMillis: number) => {
      if (!user?.uid || !planId) return;
      const stamped = Math.max(feedbackMillis || 0, Date.now());
      setSeenFolderFeedbackMap((prev) => {
        if ((prev[planId] ?? 0) >= feedbackMillis && feedbackMillis > 0) return prev;
        const next = { ...prev, [planId]: stamped };
        try {
          window.localStorage.setItem(
            `yao_seen_folder_feedback_${user.uid}`,
            JSON.stringify(next)
          );
        } catch {
          // ignore storage errors
        }
        return next;
      });
    },
    [user?.uid]
  );

  // Live Firestore subscriptions (only when authenticated AND allowlisted!)
  useEffect(() => {
    if (!user || !user.email || !isAllowed) {
      setTeachers([]);
      setAllowlist([]);
      setHubConfig({});
      setHelloFeed([]);
      setCurriculumMaps([]);
      setGalleryItems([]);
      setResources([]);
      setMyResourceStates({});
      setAllResourceStates([]);
      setTrainingSessions([]);
      setTrainingResponses([]);
      setOneToOneSlots([]);
      setObservations([]);
      setMySurvey(null);
      setAllSurveys([]);
      setFaqs([]);
      setSuggestions([]);
      setSyllabusEntries([]);
      setNotifications([]);
      setMyWeeklyCheckins([]);
      setAllWeeklyCheckins([]);
      setWeeklyMeetingInfo(null);
      setMeetingAgendaItems([]);
      setWelcomePackItems([]);
      setMyWelcomeProgress(null);
      setLessonPlans([]);
      setLessonObsHub(null);
      setRawSiteLinks([]);
      setUsers([]);
      setUserPresences([]);
      setRevokedUsers([]);
      setMyTeacherFolder(null);
      setMyTeacherFolderPlans([]);
      setAllTeacherFolders([]);
      setAllTeacherFolderPlans([]);
      presenceDocExistsRef.current = false;
      siteLinksSeededRef.current = false;
      setProfileLoaded(false);
      setSyncError(null);
      return;
    }

    setSyncError(null);
    const uid = user.uid;
    const myEmailKey = emailToKey(user.email);
    const unsubs: Array<() => void> = [];

    const reportSnapshotError = (err: unknown, op: OperationType, path: string) => {
      try {
        handleFirestoreError(err, op, path);
      } catch (wrapped) {
        setSyncError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    };

    // 1. Teachers directory
    unsubs.push(
      onSnapshot(
        collection(db, 'teachers'),
        (snap) => {
          const list = snap.docs.map((d) => ({ ...(d.data() as TeacherProfile), uid: d.id }));
          list.sort((a, b) => a.displayName.localeCompare(b.displayName));
          setTeachers(list);
          setProfileLoaded(true);
        },
        (err) => reportSnapshotError(err, OperationType.LIST, 'teachers')
      )
    );

    // 2. Hub Config
    unsubs.push(
      onSnapshot(
        collection(db, 'hubConfig'),
        (snap) => {
          const map: Record<string, HubConfigDoc> = {};
          snap.docs.forEach((d) => {
            map[d.id] = { ...(d.data() as HubConfigDoc), id: d.id };
          });
          setHubConfig(map);
        },
        (err) => reportSnapshotError(err, OperationType.LIST, 'hubConfig')
      )
    );

    // 3. Hello Feed
    unsubs.push(
      onSnapshot(
        collection(db, 'helloFeed'),
        (snap) => {
          const list = snap.docs.map((d) => ({ ...(d.data() as HelloPost), id: d.id }));
          list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
          setHelloFeed(list);
        },
        (err) => reportSnapshotError(err, OperationType.LIST, 'helloFeed')
      )
    );

    // 4. Curriculum Maps
    unsubs.push(
      onSnapshot(
        collection(db, 'curriculumMaps'),
        (snap) => {
          const list = snap.docs.map((d) => ({ ...(d.data() as CurriculumMapDoc), id: d.id }));
          list.sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
          setCurriculumMaps(list);
        },
        (err) => reportSnapshotError(err, OperationType.LIST, 'curriculumMaps')
      )
    );

    // 5. Gallery Items
    unsubs.push(
      onSnapshot(
        collection(db, 'galleryItems'),
        (snap) => {
          const list = snap.docs.map((d) => ({ ...(d.data() as GalleryItem), id: d.id }));
          list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
          setGalleryItems(list);
        },
        (err) => reportSnapshotError(err, OperationType.LIST, 'galleryItems')
      )
    );

    // 6. Resources (admin gets all; teacher gets approved + own suggestions)
    if (isAdmin) {
      unsubs.push(
        onSnapshot(
          collection(db, 'resources'),
          (snap) => {
            const list = snap.docs.map((d) => ({ ...(d.data() as ResourceItem), id: d.id }));
            list.sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
            setResources(list);
          },
          (err) => reportSnapshotError(err, OperationType.LIST, 'resources')
        )
      );
    } else {
      let approvedList: ResourceItem[] = [];
      let mySuggestedList: ResourceItem[] = [];
      const mergeResources = () => {
        const merged = new Map<string, ResourceItem>();
        approvedList.forEach((r) => merged.set(r.id, r));
        mySuggestedList.forEach((r) => merged.set(r.id, r));
        const arr = Array.from(merged.values());
        arr.sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
        setResources(arr);
      };
      unsubs.push(
        onSnapshot(
          query(collection(db, 'resources'), where('approved', '==', true)),
          (snap) => {
            approvedList = snap.docs.map((d) => ({ ...(d.data() as ResourceItem), id: d.id }));
            mergeResources();
          },
          (err) => reportSnapshotError(err, OperationType.LIST, 'resources/approved')
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'resources'), where('addedByUid', '==', uid)),
          (snap) => {
            mySuggestedList = snap.docs.map((d) => ({ ...(d.data() as ResourceItem), id: d.id }));
            mergeResources();
          },
          (err) => reportSnapshotError(err, OperationType.LIST, 'resources/mine')
        )
      );
    }

    // 7. Personal resource states (interactive users only)
    if (canInteract) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'teacherResourceStates'), where('uid', '==', uid)),
          (snap) => {
            const map: Record<string, TeacherResourceState> = {};
            snap.docs.forEach((d) => {
              const item = { ...(d.data() as TeacherResourceState), id: d.id };
              map[item.resourceId] = item;
            });
            setMyResourceStates(map);
          },
          (err) => reportSnapshotError(err, OperationType.LIST, 'teacherResourceStates/mine')
        )
      );
    } else {
      setMyResourceStates({});
    }

    // 8. Training Sessions & Responses
    unsubs.push(
      onSnapshot(
        collection(db, 'trainingSessions'),
        (snap) => {
          const list = snap.docs.map((d) => ({ ...(d.data() as TrainingSession), id: d.id }));
          list.sort((a, b) => a.dateTimeIso.localeCompare(b.dateTimeIso));
          setTrainingSessions(list);
        },
        (err) => reportSnapshotError(err, OperationType.LIST, 'trainingSessions')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'trainingResponses'),
        (snap) => {
          const list = snap.docs.map((d) => ({ ...(d.data() as TrainingResponse), id: d.id }));
          setTrainingResponses(list);
        },
        (err) => reportSnapshotError(err, OperationType.LIST, 'trainingResponses')
      )
    );

    // 9. One-to-One Slots
    unsubs.push(
      onSnapshot(
        collection(db, 'oneToOneSlots'),
        (snap) => {
          const list = snap.docs.map((d) => ({ ...(d.data() as OneToOneSlot), id: d.id }));
          list.sort((a, b) => a.dateTimeIso.localeCompare(b.dateTimeIso));
          setOneToOneSlots(list);
        },
        (err) => reportSnapshotError(err, OperationType.LIST, 'oneToOneSlots')
      )
    );

    // 10. Private Observations (Admin sees all; allowlisted teacher sees ONLY own; viewers see none)
    if (isAdmin) {
      unsubs.push(
        onSnapshot(
          collection(db, 'observations'),
          (snap) => {
            const list = snap.docs.map((d) => ({ ...(d.data() as ObservationDoc), id: d.id }));
            list.sort((a, b) => a.plannedDateIso.localeCompare(b.plannedDateIso));
            setObservations(list);
          },
          (err) => reportSnapshotError(err, OperationType.LIST, 'observations')
        )
      );
    } else if (canInteract) {
      let byUid: ObservationDoc[] = [];
      let byEmail: ObservationDoc[] = [];
      const mergeObs = () => {
        const merged = new Map<string, ObservationDoc>();
        byUid.forEach((o) => merged.set(o.id, o));
        byEmail.forEach((o) => merged.set(o.id, o));
        const arr = Array.from(merged.values());
        arr.sort((a, b) => a.plannedDateIso.localeCompare(b.plannedDateIso));
        setObservations(arr);
      };
      unsubs.push(
        onSnapshot(
          query(collection(db, 'observations'), where('teacherUid', '==', uid)),
          (snap) => {
            byUid = snap.docs.map((d) => ({ ...(d.data() as ObservationDoc), id: d.id }));
            mergeObs();
          },
          (err) => reportSnapshotError(err, OperationType.LIST, 'observations/byUid')
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'observations'), where('teacherEmailKey', '==', myEmailKey)),
          (snap) => {
            byEmail = snap.docs.map((d) => ({ ...(d.data() as ObservationDoc), id: d.id }));
            mergeObs();
          },
          (err) => reportSnapshotError(err, OperationType.LIST, 'observations/byEmail')
        )
      );
    } else {
      setObservations([]);
    }

    // 11. Own Needs Survey (interactive users only)
    if (canInteract) {
      unsubs.push(
        onSnapshot(
          doc(db, 'needsSurveys', uid),
          (snap) => {
            setMySurvey(snap.exists() ? ({ ...(snap.data() as NeedsSurveyDoc), uid: snap.id }) : null);
          },
          (err) => reportSnapshotError(err, OperationType.GET, `needsSurveys/${uid}`)
        )
      );
    } else {
      setMySurvey(null);
    }

    // 12. Shared FAQs
    unsubs.push(
      onSnapshot(
        collection(db, 'faqs'),
        (snap) => {
          const list = snap.docs.map((d) => ({ ...(d.data() as FaqItem), id: d.id }));
          list.sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
          setFaqs(list);
        },
        (err) => reportSnapshotError(err, OperationType.LIST, 'faqs')
      )
    );

    // 12b. Live Weekly Syllabus Tracker
    unsubs.push(
      onSnapshot(
        collection(db, 'syllabusEntries'),
        (snap) => {
          const list = snap.docs.map((d) => ({ ...(d.data() as SyllabusEntry), id: d.id }));
          list.sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
          setSyllabusEntries(list);
        },
        (err) => reportSnapshotError(err, OperationType.LIST, 'syllabusEntries')
      )
    );

    // 12c. Live Notifications (role-scoped to satisfy Firestore rules)
    if (isAdmin) {
      unsubs.push(
        onSnapshot(
          collection(db, 'notifications'),
          (snap) => {
            const list = snap.docs.map((d) => ({ ...(d.data() as HubNotification), id: d.id }));
            list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
            setNotifications(list);
          },
          (err) => reportSnapshotError(err, OperationType.LIST, 'notifications/admin')
        )
      );
    } else if (canInteract) {
      let allAudience: HubNotification[] = [];
      let teachersAudience: HubNotification[] = [];
      let personalAudience: HubNotification[] = [];
      const mergeNotifs = () => {
        const map = new Map<string, HubNotification>();
        [...allAudience, ...teachersAudience, ...personalAudience].forEach((n) => map.set(n.id, n));
        const list = Array.from(map.values());
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setNotifications(list);
      };
      unsubs.push(
        onSnapshot(
          query(collection(db, 'notifications'), where('audience', '==', 'all')),
          (snap) => {
            allAudience = snap.docs.map((d) => ({ ...(d.data() as HubNotification), id: d.id }));
            mergeNotifs();
          },
          (err) => reportSnapshotError(err, OperationType.LIST, 'notifications/all')
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'notifications'), where('audience', '==', 'teachers')),
          (snap) => {
            teachersAudience = snap.docs.map((d) => ({ ...(d.data() as HubNotification), id: d.id }));
            mergeNotifs();
          },
          (err) => reportSnapshotError(err, OperationType.LIST, 'notifications/teachers')
        )
      );
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'notifications'),
            where('audience', '==', 'user'),
            where('targetUid', '==', uid)
          ),
          (snap) => {
            personalAudience = snap.docs.map((d) => ({ ...(d.data() as HubNotification), id: d.id }));
            mergeNotifs();
          },
          (err) => reportSnapshotError(err, OperationType.LIST, 'notifications/personal')
        )
      );
    } else {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'notifications'), where('audience', '==', 'all')),
          (snap) => {
            const list = snap.docs.map((d) => ({ ...(d.data() as HubNotification), id: d.id }));
            list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
            setNotifications(list);
          },
          (err) => reportSnapshotError(err, OperationType.LIST, 'notifications/viewer')
        )
      );
    }

    // 13. Admin-only collections
    if (isAdmin) {
      unsubs.push(
        onSnapshot(
          collection(db, 'allowlist'),
          (snap) => {
            const list = snap.docs.map((d) => ({ ...(d.data() as AllowlistEntry), id: d.id }));
            list.sort((a, b) => a.email.localeCompare(b.email));
            setAllowlist(list);
          },
          (err) => reportSnapshotError(err, OperationType.LIST, 'allowlist')
        )
      );
      unsubs.push(
        onSnapshot(
          collection(db, 'needsSurveys'),
          (snap) => {
            setAllSurveys(snap.docs.map((d) => ({ ...(d.data() as NeedsSurveyDoc), uid: d.id })));
          },
          (err) => reportSnapshotError(err, OperationType.LIST, 'needsSurveys')
        )
      );
      unsubs.push(
        onSnapshot(
          collection(db, 'suggestions'),
          (snap) => {
            const list = snap.docs.map((d) => ({ ...(d.data() as AnonymousSuggestion), id: d.id }));
            list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
            setSuggestions(list);
          },
          (err) => reportSnapshotError(err, OperationType.LIST, 'suggestions')
        )
      );
      unsubs.push(
        onSnapshot(
          collection(db, 'teacherResourceStates'),
          (snap) => {
            setAllResourceStates(
              snap.docs.map((d) => ({ ...(d.data() as TeacherResourceState), id: d.id }))
            );
          },
          (err) => reportSnapshotError(err, OperationType.LIST, 'teacherResourceStates/all')
        )
      );
      unsubs.push(
        onSnapshot(
          collectionGroup(db, 'weeklyCheckins'),
          (snap) => {
            const list = snap.docs.map((d) => ({
              ...(d.data() as TeacherWeeklyCheckin),
              id: d.id,
            }));
            list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
            setAllWeeklyCheckins(list);
          },
          (err) => reportSnapshotError(err, OperationType.LIST, 'weeklyCheckins/all')
        )
      );
      unsubs.push(
        onSnapshot(
          collection(db, 'users'),
          (snap) => {
            const list = snap.docs.map((d) => ({
              ...(d.data() as UserAccountDoc),
              uid: d.id,
            }));
            list.sort((a, b) => a.email.localeCompare(b.email));
            setUsers(list);
          },
          (err) => reportSnapshotError(err, OperationType.LIST, 'users')
        )
      );
      unsubs.push(
        onSnapshot(
          collection(db, 'userPresence'),
          (snap) => {
            const list = snap.docs.map((d) => ({
              ...(d.data() as UserPresenceDoc),
              uid: d.id,
            }));
            list.sort((a, b) => (b.lastSeenAt?.toMillis?.() ?? 0) - (a.lastSeenAt?.toMillis?.() ?? 0));
            setUserPresences(list);
          },
          (err) => reportSnapshotError(err, OperationType.LIST, 'userPresence')
        )
      );
      unsubs.push(
        onSnapshot(
          collection(db, 'revokedUsers'),
          (snap) => {
            const list = snap.docs.map((d) => ({
              ...(d.data() as RevokedUserDoc),
              id: d.id,
            }));
            list.sort((a, b) => (b.revokedAt?.toMillis?.() ?? 0) - (a.revokedAt?.toMillis?.() ?? 0));
            setRevokedUsers(list);
          },
          (err) => reportSnapshotError(err, OperationType.LIST, 'revokedUsers')
        )
      );
    } else {
      setAllWeeklyCheckins([]);
      setUsers([]);
      setUserPresences([]);
      setRevokedUsers([]);
    }

    // 14. Teacher's own Weekly Feedback & Challenges (stored under /teachers/{uid}/weeklyCheckins)
    if (canInteract) {
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'teachers', uid, 'weeklyCheckins'),
            where('uid', '==', uid)
          ),
          (snap) => {
            const list = snap.docs.map((d) => ({
              ...(d.data() as TeacherWeeklyCheckin),
              id: d.id,
            }));
            list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
            setMyWeeklyCheckins(list);
          },
          (err) => reportSnapshotError(err, OperationType.LIST, `teachers/${uid}/weeklyCheckins`)
        )
      );
    } else {
      setMyWeeklyCheckins([]);
    }

    // 15. Monday Academic Meeting Zoom Link & Action Notes
    unsubs.push(
      onSnapshot(
        doc(db, 'weeklyMeetingInfo', 'current'),
        (snap) => {
          setWeeklyMeetingInfo(
            snap.exists() ? ({ ...(snap.data() as WeeklyMeetingInfo), id: snap.id }) : null
          );
        },
        (err) => reportSnapshotError(err, OperationType.GET, 'weeklyMeetingInfo/current')
      )
    );

    // 15b. YAO Lesson Planning and Observation Hub Shared Date
    unsubs.push(
      onSnapshot(
        doc(db, 'lessonObsHub', 'current'),
        (snap) => {
          setLessonObsHub(
            snap.exists() ? ({ ...(snap.data() as LessonObsHubDoc), id: snap.id }) : null
          );
        },
        (err) => reportSnapshotError(err, OperationType.GET, 'lessonObsHub/current')
      )
    );

    // 15c. Admin-Managed Site Links (readable by all signed-in users)
    unsubs.push(
      onSnapshot(
        collection(db, 'siteLinks'),
        (snap) => {
          const list = snap.docs.map((d) => ({
            ...(d.data() as SiteLinkDoc),
            id: d.id,
          }));
          setRawSiteLinks(list);
        },
        (err) => reportSnapshotError(err, OperationType.LIST, 'siteLinks')
      )
    );

    // 16. Monday Academic Meeting Agenda Items
    unsubs.push(
      onSnapshot(
        collection(db, 'meetingAgendaItems'),
        (snap) => {
          const list = snap.docs.map((d) => ({
            ...(d.data() as MeetingAgendaItem),
            id: d.id,
          }));
          list.sort((a, b) => {
            if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
            return (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0);
          });
          setMeetingAgendaItems(list);
        },
        (err) => reportSnapshotError(err, OperationType.LIST, 'meetingAgendaItems')
      )
    );

    // 18. New Teacher Welcome Pack Items (Orientation Videos & Guides)
    unsubs.push(
      onSnapshot(
        collection(db, 'welcomePackItems'),
        (snap) => {
          const list = snap.docs.map((d) => ({
            ...(d.data() as WelcomePackItem),
            id: d.id,
          }));
          list.sort((a, b) => {
            if ((a.order ?? 99) !== (b.order ?? 99)) return (a.order ?? 99) - (b.order ?? 99);
            return (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0);
          });
          setWelcomePackItems(list);
        },
        (err) => reportSnapshotError(err, OperationType.LIST, 'welcomePackItems')
      )
    );

    // 19. Teacher's Own Welcome Pack & Zoom Readiness Progress
    if (canInteract) {
      unsubs.push(
        onSnapshot(
          doc(db, 'teachers', uid, 'welcomeProgress', 'current'),
          (snap) => {
            setMyWelcomeProgress(
              snap.exists() ? ({ ...(snap.data() as WelcomeProgressDoc), uid }) : null
            );
          },
          (err) =>
            reportSnapshotError(err, OperationType.GET, `teachers/${uid}/welcomeProgress/current`)
        )
      );
    } else {
      setMyWelcomeProgress(null);
    }

    // 20. Weekly Lesson Plan Submissions (Admin sees all; Teacher sees own; Viewers see none)
    if (isAdmin) {
      unsubs.push(
        onSnapshot(
          collection(db, 'lessonPlans'),
          (snap) => {
            const list = snap.docs.map((d) => ({
              ...(d.data() as LessonPlanSubmission),
              id: d.id,
            }));
            list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
            setLessonPlans(list);
          },
          (err) => reportSnapshotError(err, OperationType.LIST, 'lessonPlans/all')
        )
      );
    } else if (canInteract) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'lessonPlans'), where('teacherUid', '==', uid)),
          (snap) => {
            const list = snap.docs.map((d) => ({
              ...(d.data() as LessonPlanSubmission),
              id: d.id,
            }));
            list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
            setLessonPlans(list);
          },
          (err) => reportSnapshotError(err, OperationType.LIST, 'lessonPlans/mine')
        )
      );
    } else {
      setLessonPlans([]);
    }

    // 21. Private Teacher Lesson Plan Folders (teacherFolders/{uid} and plans)
    // Strictly role-scoped: teacher reads ONLY own folder; admin & founder read all; viewers never subscribe.
    if (isTeacher) {
      unsubs.push(
        onSnapshot(
          doc(db, 'teacherFolders', uid),
          (snap) => {
            setMyTeacherFolder(
              snap.exists() ? ({ ...(snap.data() as TeacherFolderDoc), uid: snap.id }) : null
            );
          },
          (err) => reportSnapshotError(err, OperationType.GET, `teacherFolders/${uid}`)
        )
      );
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'teacherFolders', uid, 'plans'),
            where('teacherUid', '==', uid)
          ),
          (snap) => {
            const list = snap.docs.map((d) => ({
              ...(d.data() as TeacherFolderPlanDoc),
              id: d.id,
            }));
            list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
            setMyTeacherFolderPlans(list);
          },
          (err) => reportSnapshotError(err, OperationType.LIST, `teacherFolders/${uid}/plans`)
        )
      );
      setAllTeacherFolders([]);
      setAllTeacherFolderPlans([]);
    } else if (isAdmin || isFounder) {
      setMyTeacherFolder(null);
      setMyTeacherFolderPlans([]);
      unsubs.push(
        onSnapshot(
          collection(db, 'teacherFolders'),
          (snap) => {
            const list = snap.docs.map((d) => ({
              ...(d.data() as TeacherFolderDoc),
              uid: d.id,
            }));
            list.sort((a, b) => a.name.localeCompare(b.name));
            setAllTeacherFolders(list);
          },
          (err) => reportSnapshotError(err, OperationType.LIST, 'teacherFolders/all')
        )
      );
      unsubs.push(
        onSnapshot(
          collectionGroup(db, 'plans'),
          (snap) => {
            const list = snap.docs.map((d) => ({
              ...(d.data() as TeacherFolderPlanDoc),
              id: d.id,
            }));
            list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
            setAllTeacherFolderPlans(list);
          },
          (err) => reportSnapshotError(err, OperationType.LIST, 'teacherFolders/plans/all')
        )
      );
    } else {
      setMyTeacherFolder(null);
      setMyTeacherFolderPlans([]);
      setAllTeacherFolders([]);
      setAllTeacherFolderPlans([]);
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [user, isAllowed, isAdmin, isFounder, isTeacher, canInteract]);

  const myProfile = useMemo(() => {
    if (!user) return null;
    return teachers.find((t) => t.uid === user.uid) || null;
  }, [teachers, user]);

  const siteLinks = useMemo(() => mergeWithDefaultSiteLinks(rawSiteLinks), [rawSiteLinks]);

  // One-time admin initialization: ensure the default `siteLinks` documents exist in Firestore with empty URLs
  useEffect(() => {
    if (!user || !isAdmin || siteLinksSeededRef.current) return;
    siteLinksSeededRef.current = true;

    const ensureDefaultLinks = async () => {
      try {
        const snap = await getDocs(collection(db, 'siteLinks'));
        const existingIds = new Set(snap.docs.map((d) => d.id));
        const missing = DEFAULT_SITE_LINKS.filter((seed) => !existingIds.has(seed.id));
        if (missing.length === 0) return;
        const actorName = (user.displayName || user.email || 'Admin').slice(0, 120);
        await Promise.all(
          missing.map((seed) =>
            setDoc(doc(db, 'siteLinks', seed.id), {
              id: seed.id,
              label: seed.label,
              url: '',
              page: seed.page,
              description: seed.description,
              updatedBy: actorName,
              updatedAt: serverTimestamp(),
            })
          )
        );
      } catch (err) {
        console.warn('Default siteLinks initialization skipped:', err);
      }
    };

    void ensureDefaultLinks();
  }, [user, isAdmin]);

  // Live Presence & Registered Signed-In User Heartbeat (tracks EVERY signed-in email for Admin Dashboard)
  const writePresenceHeartbeat = useCallback(
    async (online: boolean, tabOverride?: string) => {
      if (!user || !user.email || !isAllowed || authLoading) return;
      const ref = doc(db, 'userPresence', user.uid);
      const cleanEmail = user.email.toLowerCase().slice(0, 200);
      const displayName = (
        myProfile?.displayName ||
        user.displayName ||
        cleanEmail.split('@')[0] ||
        'YAO User'
      ).slice(0, 120);
      const photoUrl = (myProfile?.photoUrl || user.photoURL || '').slice(0, 150000);
      const currentTab = (tabOverride ?? activeTabRef.current ?? 'home').slice(0, 40);

      try {
        if (!presenceDocExistsRef.current) {
          const existingSnap = await getDoc(ref);
          if (existingSnap.exists()) {
            presenceDocExistsRef.current = true;
          } else {
            await setDoc(ref, {
              uid: user.uid,
              email: cleanEmail,
              displayName,
              role: isAdmin ? 'admin' : 'viewer',
              photoUrl,
              isOnline: online,
              currentTab,
              firstSignedInAt: serverTimestamp(),
              lastSeenAt: serverTimestamp(),
            });
            presenceDocExistsRef.current = true;
            return;
          }
        }
        await updateDoc(ref, {
          displayName,
          photoUrl,
          isOnline: online,
          currentTab,
          lastSeenAt: serverTimestamp(),
        });
      } catch (err) {
        // Non-fatal: never crash a user's workspace if a background presence ping fails
        console.warn('Presence heartbeat skipped:', err);
      }
    },
    [user, isAllowed, authLoading, isAdmin, myProfile?.displayName, myProfile?.photoUrl]
  );

  const reportActiveTab = useCallback(
    (tab: string) => {
      activeTabRef.current = tab;
      void writePresenceHeartbeat(true, tab);
    },
    [writePresenceHeartbeat]
  );

  useEffect(() => {
    if (!user || !user.email || !isAllowed || authLoading) return;

    void writePresenceHeartbeat(document.visibilityState !== 'hidden');

    const heartbeatId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void writePresenceHeartbeat(true);
      }
    }, 45_000);

    const handleVisibility = () => {
      void writePresenceHeartbeat(document.visibilityState === 'visible');
    };

    const handlePageHide = () => {
      void writePresenceHeartbeat(false);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.clearInterval(heartbeatId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [user, isAllowed, authLoading, writePresenceHeartbeat]);

  const hasSampleData = useMemo(() => {
    return (
      teachers.some((t) => t.isSample) ||
      resources.some((r) => r.isSample) ||
      trainingSessions.some((s) => s.isSample) ||
      curriculumMaps.some((m) => m.isSample) ||
      faqs.some((f) => f.isSample) ||
      syllabusEntries.some((s) => s.isSample)
    );
  }, [teachers, resources, trainingSessions, curriculumMaps, faqs, syllabusEntries]);

  const unseenFolderFeedbackCount = useMemo(() => {
    if (!isTeacher) return 0;
    return myTeacherFolderPlans.filter((plan) => {
      if (plan.status !== 'feedback_sent') return false;
      const feedbackMs =
        plan.feedbackAt?.toMillis?.() ?? plan.updatedAt?.toMillis?.() ?? 1;
      const seenMs = seenFolderFeedbackMap[plan.id] ?? 0;
      return seenMs < feedbackMs;
    }).length;
  }, [isTeacher, myTeacherFolderPlans, seenFolderFeedbackMap]);

  const value: HubContextValue = {
    user,
    authLoading,
    needsEmailLinkConfirm,
    setNeedsEmailLinkConfirm,
    isAllowed,
    isRevoked,
    isUnapproved,
    role,
    isPrimaryOwner,
    isAdmin,
    isFounder,
    isTeacher,
    isViewer,
    canInteract,
    myProfile,
    profileLoaded,
    syncError,
    darkMode,
    toggleDarkMode,
    pendingEmailDraft,
    queueEmailConfirmation,
    clearPendingEmailDraft,
    allowlist,
    teachers,
    hubConfig,
    helloFeed,
    curriculumMaps,
    galleryItems,
    resources,
    myResourceStates,
    allResourceStates,
    trainingSessions,
    trainingResponses,
    oneToOneSlots,
    observations,
    mySurvey,
    allSurveys,
    faqs,
    suggestions,
    syllabusEntries,
    notifications,
    myWeeklyCheckins,
    allWeeklyCheckins,
    weeklyMeetingInfo,
    meetingAgendaItems,
    welcomePackItems,
    myWelcomeProgress,
    lessonPlans,
    lessonObsHub,
    siteLinks,
    users,
    userPresences,
    revokedUsers,
    myTeacherFolder,
    myTeacherFolderPlans,
    allTeacherFolders,
    allTeacherFolderPlans,
    unseenFolderFeedbackCount,
    seenFolderFeedbackMap,
    markFolderPlanFeedbackSeen,
    reportActiveTab,
    hasSampleData,
  };

  return <HubContext.Provider value={value}>{children}</HubContext.Provider>;
}

export function useHub() {
  const ctx = useContext(HubContext);
  if (!ctx) throw new Error('useHub must be used within HubProvider');
  return ctx;
}
