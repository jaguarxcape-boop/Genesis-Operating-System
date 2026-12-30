import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  GraduationCap,
  KeyRound,
  Laptop,
  LogOut,
  Mail,
  Monitor,
  Moon,
  Music2,
  Plus,
  RefreshCw,
  Share2,
  ShieldCheck,
  Sliders,
  Smartphone,
  Sparkles,
  Star,
  Sun,
  Trash2,
  UserRound,
  UsersRound,
  Vibrate,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useThemeStore } from '../../store/themeStore';
import { useSound } from '../../hooks/useSound';
import {
  LESSON_PLAN_TEMPLATES,
  getStoredTemplateId,
  setStoredTemplateId,
} from '../Staff/LessonPlanner/templates/templateRegistry';
import {
  createLearnProfile,
  createLearnShare,
  deleteLearnAccount,
  deleteLearnProfile,
  listLearnArtifacts,
  listLearnProfiles,
  listLearnSessions,
  logoutAllLearn,
  logoutLearn,
  revokeLearnSession,
  revokeLearnShare,
  setLearnPin,
  setLearnRecoveryEmail,
  switchLearnProfile,
} from './learnAuthApi';
import { useLearnAuthStore } from './learnAuthStore';
import {
  GHANAIAN_DIALECTS,
  LESSON_TERMS,
  NACCA_GRADE_GROUPS,
  NACCA_SUBJECTS,
  PREFERENCE_STORAGE_KEYS,
  VOICE_TUTOR_RATES,
  VOICE_TUTOR_VOICES,
  formatSessionCountdown,
  resolveEffectiveTheme,
  syncPreferencePatch,
} from './learnPreferencesSync';
import { getDefaultHomePathForViewMode } from './learnProfileMode';
import './LearnProfilePage.css';

const TABS = [
  { id: 'profile', label: 'Profile & Academic', icon: UserRound },
  { id: 'preferences', label: 'App Preferences', icon: Sliders },
  { id: 'household', label: 'Profiles & Links', icon: UsersRound },
  { id: 'security', label: 'Session & Security', icon: ShieldCheck },
];

const SOUND_CATEGORY_LABELS = [
  { id: 'ui', label: 'Navigation & taps' },
  { id: 'feedback', label: 'Success & error cues' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'learning', label: 'Practice & quiz sounds' },
];

function getInitials(name) {
  if (!name || typeof name !== 'string') return 'GL';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'GL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function readJsonKey(key, fallback = {}) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonKey(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota / private mode errors.
  }
}

function formatDateTime(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

function describeUserAgent(ua) {
  const raw = String(ua || '');
  if (!raw) return 'Browser session';
  let browser = 'Browser';
  if (/Edg\//i.test(raw)) browser = 'Microsoft Edge';
  else if (/Chrome\//i.test(raw)) browser = 'Chrome';
  else if (/Firefox\//i.test(raw)) browser = 'Firefox';
  else if (/Safari\//i.test(raw) && !/Chrome\//i.test(raw)) browser = 'Safari';

  let os = '';
  if (/Android/i.test(raw)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(raw)) os = 'iOS';
  else if (/Windows/i.test(raw)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(raw)) os = 'macOS';
  else if (/Linux/i.test(raw)) os = 'Linux';

  return os ? `${browser} on ${os}` : browser;
}

export default function LearnProfilePage({ onOpenAuthModal }) {
  const session = useLearnAuthStore((state) => state.session);
  const activeViewMode = useLearnAuthStore((state) => state.activeViewMode);
  const setLearnAuthenticated = useLearnAuthStore((state) => state.setAuthenticated);
  const updateProfile = useLearnAuthStore((state) => state.updateProfile);
  const updateAccountMeta = useLearnAuthStore((state) => state.updateAccountMeta);
  const setViewMode = useLearnAuthStore((state) => state.setViewMode);
  const logoutStore = useLearnAuthStore((state) => state.logout);
  const logoutAllStore = useLearnAuthStore((state) => state.logoutAll);

  const { theme, setTheme } = useThemeStore();
  const {
    isMuted,
    volume,
    categories,
    setMuted,
    setVolume,
    setCategoryEnabled,
    playClick,
    playSuccess,
    playError,
    playToggle,
  } = useSound();

  const isAuthenticated = Boolean(session?.authenticated && session?.profile && !session?.onboarding_required);
  const backPath = getDefaultHomePathForViewMode(activeViewMode);

  const [activeTab, setActiveTab] = useState('profile');
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Tab 1: Profile & Academic Defaults
  const [displayName, setDisplayName] = useState('');
  const [profileKind, setProfileKind] = useState('learner');
  const [gradeLevel, setGradeLevel] = useState('');
  const [subjects, setSubjects] = useState([]);
  const [schoolName, setSchoolName] = useState('');
  const [preferredDialect, setPreferredDialect] = useState('');
  const [lessonTerm, setLessonTerm] = useState('');
  const [lessonClassStream, setLessonClassStream] = useState('');
  const [lessonTemplate, setLessonTemplate] = useState(() => getStoredTemplateId());
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSavedMsg, setProfileSavedMsg] = useState('');
  const [profileError, setProfileError] = useState('');

  // Tab 2: App & Experience Preferences
  const [themeChoice, setThemeChoice] = useState(() => theme || 'dark');
  const [musicEnabled, setMusicEnabled] = useState(() => {
    try {
      const raw = window.localStorage.getItem(PREFERENCE_STORAGE_KEYS.MUSIC_ENABLED);
      return raw === null ? !isMuted : raw === 'true';
    } catch {
      return true;
    }
  });
  const [vibrationEnabled, setVibrationEnabled] = useState(() => {
    try {
      return window.localStorage.getItem(PREFERENCE_STORAGE_KEYS.VIBRATION_ENABLED) !== 'false';
    } catch {
      return true;
    }
  });
  const [voiceSettings, setVoiceSettings] = useState(() => {
    const saved = readJsonKey(PREFERENCE_STORAGE_KEYS.VOICE_TUTOR_AUDIO);
    return {
      aiVoice: VOICE_TUTOR_VOICES.includes(saved.aiVoice) ? saved.aiVoice : 'Kore',
      rate: VOICE_TUTOR_RATES.includes(Number(saved.rate)) ? Number(saved.rate) : 1,
    };
  });
  const [projectionSettings, setProjectionSettings] = useState(() => {
    const saved = readJsonKey(PREFERENCE_STORAGE_KEYS.QUESTION_PROJECTION);
    return {
      defaultMode: ['interactive', 'test', 'timed'].includes(saved.defaultMode) ? saved.defaultMode : 'interactive',
      autoReadOnNext: typeof saved.autoReadOnNext === 'boolean' ? saved.autoReadOnNext : true,
      defaultExpandExplanation: typeof saved.defaultExpandExplanation === 'boolean' ? saved.defaultExpandExplanation : true,
      textSize: typeof saved.textSize === 'number' ? Math.min(2, Math.max(1, saved.textSize)) : 1.5,
      contrastMode: ['low', 'medium', 'high'].includes(saved.contrastMode) ? saved.contrastMode : 'medium',
    };
  });
  const [prefNotice, setPrefNotice] = useState('');

  // Tab 3: Profiles & Household + Teacher Shared Links
  const [profiles, setProfiles] = useState([]);
  const [profilesLoading, setProfilesLoading] = useState(false);
  const [showAddProfile, setShowAddProfile] = useState(false);
  const [newProfileKind, setNewProfileKind] = useState('learner');
  const [newProfileName, setNewProfileName] = useState('');
  const [newProfileGrade, setNewProfileGrade] = useState('');
  const [newProfileIsChild, setNewProfileIsChild] = useState(true);
  const [teacherResources, setTeacherResources] = useState([]);
  const [shareResult, setShareResult] = useState(null);
  const [householdError, setHouseholdError] = useState('');
  const [householdNotice, setHouseholdNotice] = useState('');
  const [householdPending, setHouseholdPending] = useState(false);

  // Tab 4: Session & Security
  const [activeSessions, setActiveSessions] = useState([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [pin, setPin] = useState('');
  const [pinSaved, setPinSaved] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoverySaved, setRecoverySaved] = useState(false);
  const [securityError, setSecurityError] = useState('');
  const [securityNotice, setSecurityNotice] = useState('');
  const [securityPending, setSecurityPending] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 60000);
    return () => window.clearInterval(id);
  }, []);

  // Hydrate form state whenever the active profile changes
  useEffect(() => {
    const profile = session?.profile;
    if (!profile) return;
    const prefs = profile.preferences && typeof profile.preferences === 'object' ? profile.preferences : {};
    setDisplayName(profile.display_name || '');
    setProfileKind(profile.kind === 'teacher' ? 'teacher' : 'learner');
    setGradeLevel(profile.grade_level || '');
    setSubjects(Array.isArray(profile.subjects) ? profile.subjects : []);
    setSchoolName(profile.school_name || '');
    setPreferredDialect(profile.preferred_dialect || '');
    setLessonTerm(typeof prefs.lesson_term === 'string' ? prefs.lesson_term : '');
    setLessonClassStream(typeof prefs.lesson_class_stream === 'string' ? prefs.lesson_class_stream : '');
    setLessonTemplate(typeof prefs.lesson_template === 'string' && prefs.lesson_template ? prefs.lesson_template : getStoredTemplateId());
    if (typeof prefs.theme === 'string' && ['light', 'dark', 'system'].includes(prefs.theme)) {
      setThemeChoice(prefs.theme);
    } else {
      setThemeChoice(theme || 'dark');
    }
    if (typeof prefs.music_enabled === 'boolean') setMusicEnabled(prefs.music_enabled);
    if (typeof prefs.vibration_enabled === 'boolean') setVibrationEnabled(prefs.vibration_enabled);
    if (prefs.voice_tutor_audio && typeof prefs.voice_tutor_audio === 'object') {
      setVoiceSettings((prev) => ({
        aiVoice: VOICE_TUTOR_VOICES.includes(prefs.voice_tutor_audio.aiVoice)
          ? prefs.voice_tutor_audio.aiVoice
          : prev.aiVoice,
        rate: VOICE_TUTOR_RATES.includes(Number(prefs.voice_tutor_audio.rate))
          ? Number(prefs.voice_tutor_audio.rate)
          : prev.rate,
      }));
    }
    if (prefs.question_projection && typeof prefs.question_projection === 'object') {
      setProjectionSettings((prev) => ({
        ...prev,
        ...prefs.question_projection,
      }));
    }
  }, [session?.profile?.id, session?.profile?.updated_at]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadProfilesAndResources = useCallback(async () => {
    if (!isAuthenticated) return;
    setProfilesLoading(true);
    try {
      const data = await listLearnProfiles();
      setProfiles(data.profiles || []);
    } catch {
      setProfiles([]);
    } finally {
      setProfilesLoading(false);
    }

    if (session?.profile?.kind === 'teacher') {
      listLearnArtifacts('teacher_resource')
        .then((data) => setTeacherResources(data.artifacts || []))
        .catch(() => setTeacherResources([]));
    } else {
      setTeacherResources([]);
    }
  }, [isAuthenticated, session?.profile?.kind]);

  const loadSessions = useCallback(async () => {
    if (!isAuthenticated) return;
    setSessionsLoading(true);
    try {
      const data = await listLearnSessions();
      setActiveSessions(data.sessions || []);
    } catch (err) {
      setSecurityError(err.message || 'Could not load active sessions.');
    } finally {
      setSessionsLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;
    if (activeTab === 'household') {
      loadProfilesAndResources();
    } else if (activeTab === 'security') {
      loadSessions();
    }
  }, [isAuthenticated, activeTab, loadProfilesAndResources, loadSessions]);

  const sessionCountdown = useMemo(
    () => formatSessionCountdown(session?.session?.expires_at, nowTick),
    [session?.session?.expires_at, nowTick],
  );

  const flashPrefNotice = (msg) => {
    setPrefNotice(msg);
    window.setTimeout(() => {
      setPrefNotice((current) => (current === msg ? '' : current));
    }, 2400);
  };

  const handleToggleSubject = (subject) => {
    playClick();
    setSubjects((current) => {
      if (current.includes(subject)) return current.filter((item) => item !== subject);
      if (current.length >= 20) return current;
      return [...current, subject];
    });
  };

  const handleSaveProfile = async (event) => {
    event.preventDefault();
    if (!displayName.trim()) {
      setProfileError('Enter a display name.');
      return;
    }
    setProfileSaving(true);
    setProfileError('');
    setProfileSavedMsg('');
    try {
      await updateProfile({
        display_name: displayName.trim(),
        kind: profileKind,
        grade_level: gradeLevel,
        subjects,
        school_name: schoolName.trim(),
        preferred_dialect: preferredDialect,
        preferences: {
          lesson_term: lessonTerm,
          lesson_class_stream: lessonClassStream.trim(),
          lesson_template: lessonTemplate,
        },
      });
      if (lessonTemplate) setStoredTemplateId(lessonTemplate);
      playSuccess();
      setProfileSavedMsg('Profile & academic defaults saved.');
    } catch (err) {
      playError();
      setProfileError(err.message || 'Could not save profile.');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleThemeSelect = (choice) => {
    playToggle();
    setThemeChoice(choice);
    const effective = resolveEffectiveTheme(choice) || 'dark';
    setTheme(effective);
    if (isAuthenticated) {
      syncPreferencePatch({ theme: choice }, { immediate: true });
      flashPrefNotice('Theme synced to your profile.');
    } else {
      flashPrefNotice('Theme updated locally.');
    }
  };

  const handleWorkspaceModeSelect = (mode) => {
    playToggle();
    setViewMode(mode);
    flashPrefNotice(`Default workspace set to ${mode === 'teacher' ? 'Teacher' : 'Learner'}.`);
  };

  const handleMuteToggle = () => {
    const nextMuted = !isMuted;
    setMuted(nextMuted);
    if (isAuthenticated) {
      syncPreferencePatch({ sound_muted: nextMuted });
      flashPrefNotice('Sound setting synced.');
    }
  };

  const handleVolumeChange = (nextVal) => {
    const clamped = Math.min(1, Math.max(0, Number(nextVal)));
    setVolume(clamped);
    if (isAuthenticated) {
      syncPreferencePatch({ sound_volume: clamped });
    }
  };

  const handleCategoryToggle = (categoryId) => {
    const nextEnabled = categories[categoryId] === false;
    setCategoryEnabled(categoryId, nextEnabled);
    playClick();
    if (isAuthenticated) {
      syncPreferencePatch({ sound_categories: { [categoryId]: nextEnabled } });
    }
  };

  const handleMusicToggle = () => {
    playToggle();
    const next = !musicEnabled;
    setMusicEnabled(next);
    try {
      window.localStorage.setItem(PREFERENCE_STORAGE_KEYS.MUSIC_ENABLED, String(next));
      if (typeof window.StorageEvent === 'function') {
        window.dispatchEvent(new window.StorageEvent('storage', {
          key: PREFERENCE_STORAGE_KEYS.MUSIC_ENABLED,
          newValue: String(next),
        }));
      }
    } catch {
      // Ignore storage errors.
    }
    if (isAuthenticated) {
      syncPreferencePatch({ music_enabled: next });
      flashPrefNotice('Music preference synced.');
    }
  };

  const handleVibrationToggle = () => {
    playToggle();
    const next = !vibrationEnabled;
    setVibrationEnabled(next);
    try {
      window.localStorage.setItem(PREFERENCE_STORAGE_KEYS.VIBRATION_ENABLED, String(next));
      if (typeof window.StorageEvent === 'function') {
        window.dispatchEvent(new window.StorageEvent('storage', {
          key: PREFERENCE_STORAGE_KEYS.VIBRATION_ENABLED,
          newValue: String(next),
        }));
      }
    } catch {
      // Ignore storage errors.
    }
    if (isAuthenticated) {
      syncPreferencePatch({ vibration_enabled: next });
      flashPrefNotice('Haptic feedback synced.');
    }
  };

  const handleVoiceSettingChange = (patch) => {
    const next = { ...voiceSettings, ...patch };
    setVoiceSettings(next);
    const existing = readJsonKey(PREFERENCE_STORAGE_KEYS.VOICE_TUTOR_AUDIO);
    writeJsonKey(PREFERENCE_STORAGE_KEYS.VOICE_TUTOR_AUDIO, { ...existing, ...patch });
    if (isAuthenticated) {
      syncPreferencePatch({ voice_tutor_audio: next });
      flashPrefNotice('Voice Tutor defaults synced.');
    }
  };

  const handleProjectionSettingChange = (patch) => {
    const next = { ...projectionSettings, ...patch };
    setProjectionSettings(next);
    const existing = readJsonKey(PREFERENCE_STORAGE_KEYS.QUESTION_PROJECTION);
    writeJsonKey(PREFERENCE_STORAGE_KEYS.QUESTION_PROJECTION, { ...existing, ...patch });
    if (isAuthenticated) {
      syncPreferencePatch({ question_projection: next });
      flashPrefNotice('Projection preferences synced.');
    }
  };

  const handleSwitchProfile = async (profileId) => {
    setHouseholdPending(true);
    setHouseholdError('');
    setHouseholdNotice('');
    try {
      const result = await switchLearnProfile(profileId);
      setLearnAuthenticated({ authenticated: true, ...result }, { resetViewMode: true });
      await loadProfilesAndResources();
      playSuccess();
      setHouseholdNotice('Active profile switched.');
    } catch (err) {
      playError();
      setHouseholdError(err.message || 'Could not switch profile.');
    } finally {
      setHouseholdPending(false);
    }
  };

  const handleSetDefaultProfile = async (profileId) => {
    setHouseholdPending(true);
    setHouseholdError('');
    setHouseholdNotice('');
    try {
      const data = await updateProfile({ profile_id: profileId, is_default: true });
      if (Array.isArray(data.profiles)) setProfiles(data.profiles);
      else await loadProfilesAndResources();
      playSuccess();
      setHouseholdNotice('Default profile updated.');
    } catch (err) {
      playError();
      setHouseholdError(err.message || 'Could not set default profile.');
    } finally {
      setHouseholdPending(false);
    }
  };

  const handleCreateProfile = async (event) => {
    event.preventDefault();
    if (!newProfileName.trim()) return;
    setHouseholdPending(true);
    setHouseholdError('');
    setHouseholdNotice('');
    try {
      await createLearnProfile({
        kind: newProfileKind,
        display_name: newProfileName.trim(),
        grade_level: newProfileGrade,
        is_household_child: newProfileKind === 'learner' ? newProfileIsChild : false,
      });
      await loadProfilesAndResources();
      setNewProfileName('');
      setNewProfileGrade('');
      setNewProfileKind('learner');
      setShowAddProfile(false);
      playSuccess();
      setHouseholdNotice('Household profile created.');
    } catch (err) {
      playError();
      setHouseholdError(err.message || 'Could not create profile.');
    } finally {
      setHouseholdPending(false);
    }
  };

  const handleDeleteProfile = async (profileId) => {
    setHouseholdPending(true);
    setHouseholdError('');
    setHouseholdNotice('');
    try {
      const result = await deleteLearnProfile(profileId);
      setLearnAuthenticated({ authenticated: true, ...result }, { resetViewMode: true });
      await loadProfilesAndResources();
      playClick();
      setHouseholdNotice('Profile removed.');
    } catch (err) {
      playError();
      setHouseholdError(err.message || 'Could not remove profile.');
    } finally {
      setHouseholdPending(false);
    }
  };

  const handleCreateShare = async (artifactId) => {
    setHouseholdPending(true);
    setHouseholdError('');
    setHouseholdNotice('');
    try {
      const result = await createLearnShare(artifactId);
      const shareUrl = `${window.location.origin}/share/${encodeURIComponent(result.token)}`;
      setShareResult({ shareId: result.share_id, url: shareUrl });
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl).catch(() => undefined);
      }
      playSuccess();
      setHouseholdNotice('Unlisted share link created and copied.');
    } catch (err) {
      playError();
      setHouseholdError(err.message || 'Could not create share link.');
    } finally {
      setHouseholdPending(false);
    }
  };

  const handleRevokeShare = async () => {
    if (!shareResult?.shareId) return;
    setHouseholdPending(true);
    setHouseholdError('');
    try {
      await revokeLearnShare(shareResult.shareId);
      setShareResult(null);
      playClick();
      setHouseholdNotice('Share link revoked.');
    } catch (err) {
      playError();
      setHouseholdError(err.message || 'Could not revoke share link.');
    } finally {
      setHouseholdPending(false);
    }
  };

  const handleRevokeSession = async (sessionId, isCurrent) => {
    setSecurityPending(true);
    setSecurityError('');
    setSecurityNotice('');
    try {
      await revokeLearnSession(sessionId);
      if (isCurrent) {
        logoutStore();
        return;
      }
      setActiveSessions((current) => current.filter((item) => item.id !== sessionId));
      playSuccess();
      setSecurityNotice('Session revoked.');
    } catch (err) {
      playError();
      setSecurityError(err.message || 'Could not revoke session.');
    } finally {
      setSecurityPending(false);
    }
  };

  const handleLogout = async () => {
    setSecurityPending(true);
    try {
      await logoutLearn();
      logoutStore();
    } catch (err) {
      playError();
      setSecurityError(err.message || 'Could not sign out.');
    } finally {
      setSecurityPending(false);
    }
  };

  const handleLogoutAll = async () => {
    setSecurityPending(true);
    setSecurityError('');
    try {
      await logoutAllLearn();
      logoutAllStore();
    } catch (err) {
      playError();
      setSecurityError(err.message || 'Could not sign out all devices.');
    } finally {
      setSecurityPending(false);
    }
  };

  const handleSavePin = async (event) => {
    event.preventDefault();
    setSecurityPending(true);
    setSecurityError('');
    setPinSaved(false);
    try {
      await setLearnPin(pin);
      setPin('');
      setPinSaved(true);
      updateAccountMeta({ has_pin: true });
      playSuccess();
    } catch (err) {
      playError();
      setSecurityError(err.message || 'Could not save PIN.');
    } finally {
      setSecurityPending(false);
    }
  };

  const handleSaveRecoveryEmail = async (event) => {
    event.preventDefault();
    setSecurityPending(true);
    setSecurityError('');
    setRecoverySaved(false);
    try {
      const result = await setLearnRecoveryEmail(recoveryEmail.trim());
      setRecoveryEmail('');
      setRecoverySaved(true);
      updateAccountMeta({
        recovery_email_saved: true,
        recovery_email_verified: false,
        recovery_email_masked: result.recovery_email_masked || '',
      });
      playSuccess();
    } catch (err) {
      playError();
      setSecurityError(err.message || 'Could not save recovery email.');
    } finally {
      setSecurityPending(false);
    }
  };

  const handleDeleteAccount = async (event) => {
    event.preventDefault();
    const confirmation = deleteConfirmText.trim().toUpperCase();
    if (confirmation !== 'DELETE') return;
    setSecurityPending(true);
    setSecurityError('');
    try {
      await deleteLearnAccount(confirmation);
      logoutAllStore();
    } catch (err) {
      playError();
      setSecurityError(err.message || 'Could not delete account.');
    } finally {
      setSecurityPending(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <section className="learn-page learn-profile-page" aria-labelledby="learn-profile-guest-title">
        <Link className="learn-profile-back" to={backPath} onClick={() => playClick()}>
          <ArrowLeft size={17} aria-hidden="true" /> Back to AI Coach
        </Link>

        <div className="learn-profile-guest-card">
          <div className="learn-profile-guest-icon" aria-hidden="true">
            <UserRound size={28} />
          </div>
          <span className="learn-eyebrow">PROFILE &amp; SETTINGS</span>
          <h1 id="learn-profile-guest-title">Keep your defaults synced across devices</h1>
          <p>
            Sign in with your Ghana mobile number to save your class level, subjects, lesson defaults, and preferences. Sessions stay signed in for up to 7 days on each device.
          </p>
          <div className="learn-profile-guest-actions">
            <button
              type="button"
              className="learn-profile-btn is-primary"
              onClick={() => {
                playClick();
                onOpenAuthModal?.();
              }}
            >
              <Smartphone size={17} aria-hidden="true" />
              Sign in with Phone
            </button>
          </div>
        </div>

        <section className="learn-profile-card" aria-labelledby="guest-prefs-heading">
          <header className="learn-profile-card-head">
            <Sliders size={18} aria-hidden="true" />
            <div>
              <h2 id="guest-prefs-heading">Local device preferences</h2>
              <p>These settings apply to this browser right away.</p>
            </div>
          </header>

          <div className="learn-profile-setting-row">
            <div>
              <strong>Theme</strong>
              <p>Choose dark, light, or match your device.</p>
            </div>
            <div className="learn-profile-segmented" role="group" aria-label="Theme">
              {[
                { id: 'dark', label: 'Dark', icon: Moon },
                { id: 'light', label: 'Light', icon: Sun },
                { id: 'system', label: 'System', icon: Monitor },
              ].map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  className={`learn-profile-seg-btn${themeChoice === id ? ' is-active' : ''}`}
                  aria-pressed={themeChoice === id}
                  onClick={() => handleThemeSelect(id)}
                >
                  <Icon size={15} aria-hidden="true" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="learn-profile-setting-row">
            <div>
              <strong>Sound effects</strong>
              <p>Subtle feedback chimes for taps and quizzes.</p>
            </div>
            <button
              type="button"
              className={`learn-profile-toggle-btn${!isMuted ? ' is-on' : ''}`}
              aria-pressed={!isMuted}
              onClick={handleMuteToggle}
            >
              {isMuted ? <VolumeX size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}
              <span>{isMuted ? 'Muted' : 'On'}</span>
            </button>
          </div>

          {!isMuted && (
            <div className="learn-profile-setting-row">
              <label htmlFor="guest-sound-volume">
                <strong>Volume</strong>
                <p>{Math.round(volume * 100)}%</p>
              </label>
              <input
                id="guest-sound-volume"
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={volume}
                onChange={(event) => handleVolumeChange(event.target.value)}
                className="learn-profile-range"
              />
            </div>
          )}

          {prefNotice && <p className="learn-profile-status" role="status"><CheckCircle2 size={15} aria-hidden="true" /> {prefNotice}</p>}
        </section>
      </section>
    );
  }

  return (
    <section className="learn-page learn-profile-page" aria-labelledby="learn-profile-title">
      <Link className="learn-profile-back" to={backPath} onClick={() => playClick()}>
        <ArrowLeft size={17} aria-hidden="true" /> Back to AI Coach
      </Link>

      {/* Top Profile Summary Hero */}
      <header className="learn-profile-hero">
        <div className="learn-profile-hero-main">
          <div className="learn-profile-avatar" aria-hidden="true">
            {getInitials(session.profile?.display_name)}
            <span className="learn-profile-avatar-dot" />
          </div>
          <div className="learn-profile-hero-copy">
            <span className="learn-eyebrow">PROFILE &amp; SETTINGS</span>
            <h1 id="learn-profile-title">{session.profile?.display_name || 'Your Learn Profile'}</h1>
            <div className="learn-profile-hero-meta">
              <span className="learn-profile-badge">
                <GraduationCap size={14} aria-hidden="true" />
                {session.profile?.kind === 'teacher' ? 'Teacher' : 'Learner'}
              </span>
              {session.profile?.grade_level && (
                <span className="learn-profile-badge is-soft">{session.profile.grade_level}</span>
              )}
              <span className="learn-profile-phone">{session.account?.phone}</span>
            </div>
          </div>
        </div>

        <div className={`learn-profile-session-pill${sessionCountdown.isSoon ? ' is-soon' : ''}`}>
          <Clock size={16} aria-hidden="true" />
          <div>
            <strong>{sessionCountdown.label}</strong>
            <span>{sessionCountdown.formattedDate ? `Until ${sessionCountdown.formattedDate}` : 'Strict 7-day limit'}</span>
          </div>
        </div>
      </header>

      {/* Navigation Tabs */}
      <div className="learn-profile-tabs" role="tablist" aria-label="Profile and settings sections">
        {TABS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              id={`profile-tab-${id}`}
              aria-selected={isActive}
              aria-controls={`profile-panel-${id}`}
              className={`learn-profile-tab${isActive ? ' is-active' : ''}`}
              onClick={() => {
                playClick();
                setActiveTab(id);
              }}
            >
              <Icon size={16} aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <AnimatePresence mode="wait">
        {activeTab === 'profile' && (
          <motion.form
            key="tab-profile"
            role="tabpanel"
            id="profile-panel-profile"
            aria-labelledby="profile-tab-profile"
            className="learn-profile-panel"
            onSubmit={handleSaveProfile}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
          >
            <div className="learn-profile-card">
              <header className="learn-profile-card-head">
                <UserRound size={18} aria-hidden="true" />
                <div>
                  <h2>Identity &amp; Academic Defaults</h2>
                  <p>Used to prefill Learner Practice, Assessment Tools, Study Notes, and Lesson Planner.</p>
                </div>
              </header>

              <div className="learn-profile-form-grid">
                <div className="learn-profile-field">
                  <label htmlFor="profile-display-name">Display name</label>
                  <input
                    id="profile-display-name"
                    type="text"
                    maxLength={80}
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    placeholder="e.g. Mr. Mensah or Ama"
                    required
                  />
                </div>

                <div className="learn-profile-field">
                  <span className="learn-profile-label">Primary role</span>
                  <div className="learn-profile-segmented" role="group" aria-label="Primary role">
                    <button
                      type="button"
                      className={`learn-profile-seg-btn${profileKind === 'teacher' ? ' is-active' : ''}`}
                      aria-pressed={profileKind === 'teacher'}
                      onClick={() => {
                        playClick();
                        setProfileKind('teacher');
                      }}
                    >
                      Teacher
                    </button>
                    <button
                      type="button"
                      className={`learn-profile-seg-btn${profileKind === 'learner' ? ' is-active' : ''}`}
                      aria-pressed={profileKind === 'learner'}
                      onClick={() => {
                        playClick();
                        setProfileKind('learner');
                      }}
                    >
                      Learner
                    </button>
                  </div>
                </div>

                <div className="learn-profile-field">
                  <label htmlFor="profile-grade-level">Default class / grade level</label>
                  <select
                    id="profile-grade-level"
                    value={gradeLevel}
                    onChange={(event) => setGradeLevel(event.target.value)}
                  >
                    <option value="">Not set</option>
                    {NACCA_GRADE_GROUPS.map((group) => (
                      <optgroup key={group.label} label={group.label}>
                        {group.levels.map((lvl) => (
                          <option key={lvl} value={lvl}>{lvl}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

                <div className="learn-profile-field">
                  <label htmlFor="profile-school-name">School name <span>(optional)</span></label>
                  <input
                    id="profile-school-name"
                    type="text"
                    maxLength={120}
                    value={schoolName}
                    onChange={(event) => setSchoolName(event.target.value)}
                    placeholder="e.g. Achimota Basic School"
                  />
                </div>

                <div className="learn-profile-field">
                  <label htmlFor="profile-dialect">Preferred Ghanaian Language dialect</label>
                  <select
                    id="profile-dialect"
                    value={preferredDialect}
                    onChange={(event) => setPreferredDialect(event.target.value)}
                  >
                    <option value="">Not set</option>
                    {GHANAIAN_DIALECTS.map((dialect) => (
                      <option key={dialect} value={dialect}>{dialect}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="learn-profile-field">
                <span className="learn-profile-label">
                  Subjects <span>({subjects.length}/20 selected)</span>
                </span>
                <div className="learn-profile-chip-grid" role="group" aria-label="NaCCA subjects">
                  {NACCA_SUBJECTS.map((subject) => {
                    const isSelected = subjects.includes(subject);
                    return (
                      <button
                        key={subject}
                        type="button"
                        className={`learn-profile-chip${isSelected ? ' is-selected' : ''}`}
                        aria-pressed={isSelected}
                        onClick={() => handleToggleSubject(subject)}
                      >
                        {isSelected && <Check size={13} aria-hidden="true" />}
                        <span>{subject}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="learn-profile-card">
              <header className="learn-profile-card-head">
                <Sparkles size={18} aria-hidden="true" />
                <div>
                  <h2>Teacher Lesson Defaults</h2>
                  <p>Prefill term, class stream, and sheet layout when generating lesson plans.</p>
                </div>
              </header>

              <div className="learn-profile-form-grid is-three-col">
                <div className="learn-profile-field">
                  <label htmlFor="profile-lesson-term">Default term</label>
                  <select
                    id="profile-lesson-term"
                    value={lessonTerm}
                    onChange={(event) => setLessonTerm(event.target.value)}
                  >
                    <option value="">Not set</option>
                    {LESSON_TERMS.map((term) => (
                      <option key={term} value={term}>{term}</option>
                    ))}
                  </select>
                </div>

                <div className="learn-profile-field">
                  <label htmlFor="profile-lesson-stream">Class stream <span>(optional)</span></label>
                  <input
                    id="profile-lesson-stream"
                    type="text"
                    maxLength={40}
                    value={lessonClassStream}
                    onChange={(event) => setLessonClassStream(event.target.value)}
                    placeholder="e.g. A, Gold, North"
                  />
                </div>

                <div className="learn-profile-field">
                  <label htmlFor="profile-lesson-template">Preferred template</label>
                  <select
                    id="profile-lesson-template"
                    value={lessonTemplate}
                    onChange={(event) => setLessonTemplate(event.target.value)}
                  >
                    {LESSON_PLAN_TEMPLATES.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>{tpl.shortName}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {profileError && <p className="learn-profile-error" role="alert">{profileError}</p>}
            {profileSavedMsg && (
              <p className="learn-profile-status" role="status">
                <CheckCircle2 size={16} aria-hidden="true" /> {profileSavedMsg}
              </p>
            )}

            <div className="learn-profile-save-bar">
              <button type="submit" className="learn-profile-btn is-primary" disabled={profileSaving}>
                <Check size={17} aria-hidden="true" />
                {profileSaving ? 'Saving...' : 'Save profile & defaults'}
              </button>
            </div>
          </motion.form>
        )}

        {activeTab === 'preferences' && (
          <motion.div
            key="tab-preferences"
            role="tabpanel"
            id="profile-panel-preferences"
            aria-labelledby="profile-tab-preferences"
            className="learn-profile-panel"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
          >
            <div className="learn-profile-card">
              <header className="learn-profile-card-head">
                <Sliders size={18} aria-hidden="true" />
                <div>
                  <h2>Appearance &amp; Workspace</h2>
                  <p>Changes apply immediately and sync automatically to your profile.</p>
                </div>
              </header>

              <div className="learn-profile-setting-row">
                <div>
                  <strong>Theme</strong>
                  <p>Switch between Dark, Light, or System preference.</p>
                </div>
                <div className="learn-profile-segmented" role="group" aria-label="Theme preference">
                  {[
                    { id: 'dark', label: 'Dark', icon: Moon },
                    { id: 'light', label: 'Light', icon: Sun },
                    { id: 'system', label: 'System', icon: Monitor },
                  ].map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      className={`learn-profile-seg-btn${themeChoice === id ? ' is-active' : ''}`}
                      aria-pressed={themeChoice === id}
                      onClick={() => handleThemeSelect(id)}
                    >
                      <Icon size={15} aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="learn-profile-setting-row">
                <div>
                  <strong>Default workspace mode</strong>
                  <p>Choose which workspace opens after you sign in.</p>
                </div>
                <div className="learn-profile-segmented" role="group" aria-label="Default workspace mode">
                  <button
                    type="button"
                    className={`learn-profile-seg-btn${(activeViewMode || session.profile?.kind) === 'teacher' ? ' is-active' : ''}`}
                    aria-pressed={(activeViewMode || session.profile?.kind) === 'teacher'}
                    onClick={() => handleWorkspaceModeSelect('teacher')}
                  >
                    Teacher
                  </button>
                  <button
                    type="button"
                    className={`learn-profile-seg-btn${(activeViewMode || session.profile?.kind) === 'learner' ? ' is-active' : ''}`}
                    aria-pressed={(activeViewMode || session.profile?.kind) === 'learner'}
                    onClick={() => handleWorkspaceModeSelect('learner')}
                  >
                    Learner
                  </button>
                </div>
              </div>
            </div>

            <div className="learn-profile-card">
              <header className="learn-profile-card-head">
                <Bell size={18} aria-hidden="true" />
                <div>
                  <h2>Sound, Music &amp; Haptics</h2>
                  <p>Fine-tune audio feedback for classroom or quiet study use.</p>
                </div>
              </header>

              <div className="learn-profile-setting-row">
                <div>
                  <strong>Sound effects</strong>
                  <p>Subtle audio cues for clicks, navigation, and answers.</p>
                </div>
                <button
                  type="button"
                  className={`learn-profile-toggle-btn${!isMuted ? ' is-on' : ''}`}
                  aria-pressed={!isMuted}
                  onClick={handleMuteToggle}
                >
                  {isMuted ? <VolumeX size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}
                  <span>{isMuted ? 'Muted' : 'On'}</span>
                </button>
              </div>

              <div className="learn-profile-setting-row">
                <label htmlFor="profile-sound-volume">
                  <strong>Master volume</strong>
                  <p>{Math.round(volume * 100)}%</p>
                </label>
                <input
                  id="profile-sound-volume"
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={volume}
                  disabled={isMuted}
                  onChange={(event) => handleVolumeChange(event.target.value)}
                  className="learn-profile-range"
                />
              </div>

              <div className="learn-profile-chip-grid" role="group" aria-label="Sound categories">
                {SOUND_CATEGORY_LABELS.map(({ id, label }) => {
                  const enabled = categories[id] !== false;
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`learn-profile-chip${enabled ? ' is-selected' : ''}`}
                      aria-pressed={enabled}
                      onClick={() => handleCategoryToggle(id)}
                    >
                      {enabled && <Check size={13} aria-hidden="true" />}
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="learn-profile-setting-row">
                <div>
                  <strong>Background study music</strong>
                  <p>Soft ambient loop during Learner Practice.</p>
                </div>
                <button
                  type="button"
                  className={`learn-profile-toggle-btn${musicEnabled ? ' is-on' : ''}`}
                  aria-pressed={musicEnabled}
                  onClick={handleMusicToggle}
                >
                  <Music2 size={16} aria-hidden="true" />
                  <span>{musicEnabled ? 'On' : 'Off'}</span>
                </button>
              </div>

              <div className="learn-profile-setting-row">
                <div>
                  <strong>Haptic vibration</strong>
                  <p>Gentle tap feedback on supported mobile devices.</p>
                </div>
                <button
                  type="button"
                  className={`learn-profile-toggle-btn${vibrationEnabled ? ' is-on' : ''}`}
                  aria-pressed={vibrationEnabled}
                  onClick={handleVibrationToggle}
                >
                  <Vibrate size={16} aria-hidden="true" />
                  <span>{vibrationEnabled ? 'On' : 'Off'}</span>
                </button>
              </div>
            </div>

            <div className="learn-profile-card">
              <header className="learn-profile-card-head">
                <Sparkles size={18} aria-hidden="true" />
                <div>
                  <h2>Voice Tutor &amp; Question Projection</h2>
                  <p>Defaults for read-aloud coaching and classroom projection mode.</p>
                </div>
              </header>

              <div className="learn-profile-form-grid">
                <div className="learn-profile-field">
                  <label htmlFor="profile-voice-name">AI Voice Tutor voice</label>
                  <select
                    id="profile-voice-name"
                    value={voiceSettings.aiVoice}
                    onChange={(event) => handleVoiceSettingChange({ aiVoice: event.target.value })}
                  >
                    {VOICE_TUTOR_VOICES.map((voice) => (
                      <option key={voice} value={voice}>{voice}</option>
                    ))}
                  </select>
                </div>

                <div className="learn-profile-field">
                  <label htmlFor="profile-voice-rate">Speech speed</label>
                  <select
                    id="profile-voice-rate"
                    value={String(voiceSettings.rate)}
                    onChange={(event) => handleVoiceSettingChange({ rate: Number(event.target.value) })}
                  >
                    <option value="0.9">Slower (0.9×)</option>
                    <option value="1">Normal (1.0×)</option>
                    <option value="1.1">Faster (1.1×)</option>
                  </select>
                </div>

                <div className="learn-profile-field">
                  <label htmlFor="profile-proj-mode">Default projection mode</label>
                  <select
                    id="profile-proj-mode"
                    value={projectionSettings.defaultMode}
                    onChange={(event) => handleProjectionSettingChange({ defaultMode: event.target.value })}
                  >
                    <option value="interactive">Interactive</option>
                    <option value="test">Test mode</option>
                    <option value="timed">Timed quiz</option>
                  </select>
                </div>

                <div className="learn-profile-field">
                  <label htmlFor="profile-proj-contrast">Projection contrast</label>
                  <select
                    id="profile-proj-contrast"
                    value={projectionSettings.contrastMode}
                    onChange={(event) => handleProjectionSettingChange({ contrastMode: event.target.value })}
                  >
                    <option value="low">Soft</option>
                    <option value="medium">Standard</option>
                    <option value="high">High contrast</option>
                  </select>
                </div>
              </div>

              <div className="learn-profile-setting-row">
                <label htmlFor="profile-proj-size">
                  <strong>Projection text scale</strong>
                  <p>{Number(projectionSettings.textSize).toFixed(2)}×</p>
                </label>
                <input
                  id="profile-proj-size"
                  type="range"
                  min="1"
                  max="2"
                  step="0.05"
                  value={projectionSettings.textSize}
                  onChange={(event) => handleProjectionSettingChange({ textSize: Number(event.target.value) })}
                  className="learn-profile-range"
                />
              </div>

              <div className="learn-profile-setting-row">
                <div>
                  <strong>Auto-read next question</strong>
                  <p>Automatically read each question aloud when advancing.</p>
                </div>
                <button
                  type="button"
                  className={`learn-profile-toggle-btn${projectionSettings.autoReadOnNext ? ' is-on' : ''}`}
                  aria-pressed={projectionSettings.autoReadOnNext}
                  onClick={() => handleProjectionSettingChange({ autoReadOnNext: !projectionSettings.autoReadOnNext })}
                >
                  <span>{projectionSettings.autoReadOnNext ? 'On' : 'Off'}</span>
                </button>
              </div>

              <div className="learn-profile-setting-row">
                <div>
                  <strong>Expand explanations by default</strong>
                  <p>Show worked explanations immediately after revealing answers.</p>
                </div>
                <button
                  type="button"
                  className={`learn-profile-toggle-btn${projectionSettings.defaultExpandExplanation ? ' is-on' : ''}`}
                  aria-pressed={projectionSettings.defaultExpandExplanation}
                  onClick={() => handleProjectionSettingChange({
                    defaultExpandExplanation: !projectionSettings.defaultExpandExplanation,
                  })}
                >
                  <span>{projectionSettings.defaultExpandExplanation ? 'On' : 'Off'}</span>
                </button>
              </div>
            </div>

            {prefNotice && (
              <p className="learn-profile-status" role="status">
                <CheckCircle2 size={16} aria-hidden="true" /> {prefNotice}
              </p>
            )}
          </motion.div>
        )}

        {activeTab === 'household' && (
          <motion.div
            key="tab-household"
            role="tabpanel"
            id="profile-panel-household"
            aria-labelledby="profile-tab-household"
            className="learn-profile-panel"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
          >
            <div className="learn-profile-card">
              <header className="learn-profile-card-head">
                <UsersRound size={18} aria-hidden="true" />
                <div>
                  <h2>Profiles &amp; Household</h2>
                  <p>Switch between up to 8 Teacher, Learner, or child profiles under this phone number.</p>
                </div>
                <span className="learn-profile-count-pill">{profiles.length || 1}/8</span>
              </header>

              {profilesLoading ? (
                <p className="learn-profile-muted">Loading profiles...</p>
              ) : (
                <div className="learn-profile-list">
                  {profiles.map((item) => {
                    const isActive = session.profile?.id === item.id;
                    return (
                      <div key={item.id} className={`learn-profile-list-item${isActive ? ' is-active' : ''}`}>
                        <div className="learn-profile-list-main">
                          <span className="learn-profile-mini-avatar" aria-hidden="true">
                            {getInitials(item.display_name)}
                          </span>
                          <div className="learn-profile-list-copy">
                            <div className="learn-profile-list-title">
                              <strong>{item.display_name}</strong>
                              {isActive && <span className="learn-profile-badge is-success">Active</span>}
                              {item.is_default && (
                                <span className="learn-profile-badge is-soft">
                                  <Star size={11} aria-hidden="true" /> Default
                                </span>
                              )}
                            </div>
                            <span className="learn-profile-muted">
                              {item.kind === 'teacher' ? 'Teacher' : 'Learner'}
                              {item.grade_level ? ` · ${item.grade_level}` : ''}
                              {item.is_household_child ? ' · Household child' : ''}
                            </span>
                          </div>
                        </div>

                        <div className="learn-profile-list-actions">
                          {!isActive && (
                            <button
                              type="button"
                              className="learn-profile-btn is-secondary"
                              disabled={householdPending}
                              onClick={() => handleSwitchProfile(item.id)}
                            >
                              Switch
                            </button>
                          )}
                          {!item.is_default && (
                            <button
                              type="button"
                              className="learn-profile-btn is-secondary"
                              disabled={householdPending}
                              onClick={() => handleSetDefaultProfile(item.id)}
                            >
                              Set default
                            </button>
                          )}
                          {profiles.length > 1 && !isActive && (
                            <button
                              type="button"
                              className="learn-profile-btn is-danger-outline"
                              disabled={householdPending}
                              onClick={() => handleDeleteProfile(item.id)}
                            >
                              <Trash2 size={15} aria-hidden="true" />
                              <span>Remove</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {profiles.length < 8 && (
                <button
                  type="button"
                  className="learn-profile-btn is-secondary"
                  onClick={() => {
                    playClick();
                    setShowAddProfile((open) => !open);
                  }}
                >
                  <Plus size={16} aria-hidden="true" />
                  {showAddProfile ? 'Cancel new profile' : 'Add household profile'}
                </button>
              )}

              {showAddProfile && (
                <form className="learn-profile-subpanel" onSubmit={handleCreateProfile}>
                  <div className="learn-profile-form-grid">
                    <div className="learn-profile-field">
                      <label htmlFor="new-profile-name">Profile name</label>
                      <input
                        id="new-profile-name"
                        type="text"
                        maxLength={80}
                        value={newProfileName}
                        onChange={(event) => setNewProfileName(event.target.value)}
                        placeholder="e.g. Ama or Mr. Mensah"
                        required
                      />
                    </div>
                    <div className="learn-profile-field">
                      <label htmlFor="new-profile-kind">Role</label>
                      <select
                        id="new-profile-kind"
                        value={newProfileKind}
                        onChange={(event) => setNewProfileKind(event.target.value)}
                      >
                        <option value="learner">Learner</option>
                        <option value="teacher">Teacher</option>
                      </select>
                    </div>
                    <div className="learn-profile-field">
                      <label htmlFor="new-profile-grade">Class level <span>(optional)</span></label>
                      <select
                        id="new-profile-grade"
                        value={newProfileGrade}
                        onChange={(event) => setNewProfileGrade(event.target.value)}
                      >
                        <option value="">Not set</option>
                        {NACCA_GRADE_GROUPS.map((group) => (
                          <optgroup key={group.label} label={group.label}>
                            {group.levels.map((lvl) => (
                              <option key={lvl} value={lvl}>{lvl}</option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    </div>
                  </div>
                  {newProfileKind === 'learner' && (
                    <label className="learn-profile-checkbox">
                      <input
                        type="checkbox"
                        checked={newProfileIsChild}
                        onChange={(event) => setNewProfileIsChild(event.target.checked)}
                      />
                      <span>Mark as household child profile</span>
                    </label>
                  )}
                  <button
                    type="submit"
                    className="learn-profile-btn is-primary"
                    disabled={householdPending || !newProfileName.trim()}
                  >
                    <Check size={16} aria-hidden="true" />
                    Create profile
                  </button>
                </form>
              )}
            </div>

            {session.profile?.kind === 'teacher' && (
              <div className="learn-profile-card">
                <header className="learn-profile-card-head">
                  <Share2 size={18} aria-hidden="true" />
                  <div>
                    <h2>Teacher Shared Links</h2>
                    <p>Create unlisted share links for your saved question sets or revoke active ones.</p>
                  </div>
                  <span className="learn-profile-count-pill">{teacherResources.length}</span>
                </header>

                {teacherResources.length === 0 ? (
                  <p className="learn-profile-muted">No saved question sets yet. Create one in Assessment Tools to share it with an unlisted link.</p>
                ) : (
                  <div className="learn-profile-list">
                    {teacherResources.slice(0, 20).map((resource) => (
                      <div key={resource.id} className="learn-profile-list-item">
                        <div className="learn-profile-list-copy">
                          <strong>{resource.payload?.history_title || resource.payload?.title || 'Question set'}</strong>
                          <span className="learn-profile-muted">Updated {formatDateTime(resource.updated_at)}</span>
                        </div>
                        <button
                          type="button"
                          className="learn-profile-btn is-secondary"
                          disabled={householdPending}
                          onClick={() => handleCreateShare(resource.id)}
                        >
                          <Share2 size={15} aria-hidden="true" />
                          Create share link
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {shareResult && (
                  <div className="learn-profile-share-box">
                    <a href={shareResult.url} className="learn-profile-share-link">{shareResult.url}</a>
                    <button
                      type="button"
                      className="learn-profile-btn is-danger-outline"
                      disabled={householdPending}
                      onClick={handleRevokeShare}
                    >
                      Revoke link
                    </button>
                  </div>
                )}
              </div>
            )}

            {householdError && <p className="learn-profile-error" role="alert">{householdError}</p>}
            {householdNotice && (
              <p className="learn-profile-status" role="status">
                <CheckCircle2 size={16} aria-hidden="true" /> {householdNotice}
              </p>
            )}
          </motion.div>
        )}

        {activeTab === 'security' && (
          <motion.div
            key="tab-security"
            role="tabpanel"
            id="profile-panel-security"
            aria-labelledby="profile-tab-security"
            className="learn-profile-panel"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
          >
            <div className="learn-profile-info-ribbon">
              <ShieldCheck size={20} aria-hidden="true" />
              <div>
                <strong>Strict 7-day device session policy</strong>
                <p>
                  For shared-school and family device safety, every sign-in strictly expires 7 days after login and never extends automatically. Your saved profile, defaults, and work stay safely in your account when you sign back in.
                </p>
              </div>
            </div>

            <div className="learn-profile-card">
              <header className="learn-profile-card-head">
                <Laptop size={18} aria-hidden="true" />
                <div>
                  <h2>Active Sessions</h2>
                  <p>Review devices currently signed in to your account and revoke any you do not recognize.</p>
                </div>
                <button
                  type="button"
                  className="learn-profile-icon-btn"
                  aria-label="Refresh active sessions"
                  onClick={() => {
                    playClick();
                    loadSessions();
                  }}
                >
                  <RefreshCw size={16} aria-hidden="true" />
                </button>
              </header>

              {sessionsLoading ? (
                <p className="learn-profile-muted">Loading active sessions...</p>
              ) : activeSessions.length === 0 ? (
                <p className="learn-profile-muted">No active sessions found.</p>
              ) : (
                <div className="learn-profile-list">
                  {activeSessions.map((item) => (
                    <div key={item.id} className={`learn-profile-list-item${item.is_current ? ' is-active' : ''}`}>
                      <div className="learn-profile-list-main">
                        <span className="learn-profile-mini-avatar is-icon" aria-hidden="true">
                          <Laptop size={16} />
                        </span>
                        <div className="learn-profile-list-copy">
                          <div className="learn-profile-list-title">
                            <strong>{describeUserAgent(item.user_agent)}</strong>
                            {item.is_current && <span className="learn-profile-badge is-success">This device</span>}
                          </div>
                          <span className="learn-profile-muted">
                            Signed in {formatDateTime(item.created_at)}
                            {item.ip_prefix ? ` · IP ${item.ip_prefix}` : ''}
                          </span>
                          <span className="learn-profile-muted">
                            Expires {formatDateTime(item.expires_at)}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="learn-profile-btn is-danger-outline"
                        disabled={securityPending}
                        onClick={() => handleRevokeSession(item.id, item.is_current)}
                      >
                        {item.is_current ? 'Sign out' : 'Revoke'}
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="learn-profile-action-row">
                <button
                  type="button"
                  className="learn-profile-btn is-secondary"
                  disabled={securityPending}
                  onClick={handleLogout}
                >
                  <LogOut size={16} aria-hidden="true" />
                  Sign out this device
                </button>
                <button
                  type="button"
                  className="learn-profile-btn is-secondary"
                  disabled={securityPending}
                  onClick={handleLogoutAll}
                >
                  <LogOut size={16} aria-hidden="true" />
                  Sign out all devices
                </button>
              </div>
            </div>

            <div className="learn-profile-card">
              <header className="learn-profile-card-head">
                <KeyRound size={18} aria-hidden="true" />
                <div>
                  <h2>Recovery Email &amp; Optional PIN</h2>
                  <p>SMS OTP remains your primary sign-in method.</p>
                </div>
              </header>

              <form className="learn-profile-field" onSubmit={handleSaveRecoveryEmail}>
                <label htmlFor="profile-recovery-email">
                  <Mail size={14} aria-hidden="true" /> Recovery email
                </label>
                <div className="learn-profile-inline-row">
                  <input
                    id="profile-recovery-email"
                    type="email"
                    autoComplete="email"
                    value={recoveryEmail}
                    onChange={(event) => setRecoveryEmail(event.target.value)}
                    placeholder="you@example.com"
                  />
                  <button
                    type="submit"
                    className="learn-profile-btn is-secondary"
                    disabled={securityPending || !recoveryEmail.includes('@')}
                  >
                    Save email
                  </button>
                </div>
                {(recoverySaved || session.account?.recovery_email_saved) && (
                  <p className="learn-profile-muted">
                    Saved: <strong>{session.account?.recovery_email_masked || 'On file'}</strong> ({session.account?.recovery_email_verified ? 'verified' : 'unverified'}).
                  </p>
                )}
              </form>

              <form className="learn-profile-field" onSubmit={handleSavePin}>
                <label htmlFor="profile-pin">
                  <KeyRound size={14} aria-hidden="true" /> Optional account PIN
                </label>
                <div className="learn-profile-inline-row">
                  <input
                    id="profile-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={pin}
                    onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="4 or 6 digits"
                  />
                  <button
                    type="submit"
                    className="learn-profile-btn is-secondary"
                    disabled={securityPending || ![4, 6].includes(pin.length)}
                  >
                    Save PIN
                  </button>
                </div>
                {(pinSaved || session.account?.has_pin) && (
                  <p className="learn-profile-muted">{pinSaved ? 'PIN saved.' : 'PIN is configured on this account.'}</p>
                )}
              </form>
            </div>

            <div className="learn-profile-card is-danger">
              <header className="learn-profile-card-head">
                <Trash2 size={18} aria-hidden="true" />
                <div>
                  <h2>Danger Zone</h2>
                  <p>Permanently remove your GenesisOs AI Coach account, all profiles, synced items, and shared links.</p>
                </div>
              </header>

              {!showDeleteConfirm ? (
                <button
                  type="button"
                  className="learn-profile-btn is-danger-outline"
                  onClick={() => {
                    playClick();
                    setShowDeleteConfirm(true);
                  }}
                >
                  <Trash2 size={16} aria-hidden="true" />
                  Delete my account
                </button>
              ) : (
                <form className="learn-profile-subpanel is-danger" onSubmit={handleDeleteAccount}>
                  <label htmlFor="profile-delete-confirm">
                    Type <strong>DELETE</strong> to permanently delete your account.
                  </label>
                  <div className="learn-profile-inline-row">
                    <input
                      id="profile-delete-confirm"
                      type="text"
                      autoComplete="off"
                      value={deleteConfirmText}
                      onChange={(event) => setDeleteConfirmText(event.target.value)}
                      placeholder="DELETE"
                    />
                    <button
                      type="submit"
                      className="learn-profile-btn is-danger"
                      disabled={securityPending || deleteConfirmText.trim().toUpperCase() !== 'DELETE'}
                    >
                      Permanently delete
                    </button>
                  </div>
                  <button
                    type="button"
                    className="learn-profile-btn is-secondary"
                    onClick={() => {
                      playClick();
                      setShowDeleteConfirm(false);
                      setDeleteConfirmText('');
                    }}
                  >
                    Cancel
                  </button>
                </form>
              )}
            </div>

            {securityError && <p className="learn-profile-error" role="alert">{securityError}</p>}
            {securityNotice && (
              <p className="learn-profile-status" role="status">
                <CheckCircle2 size={16} aria-hidden="true" /> {securityNotice}
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
