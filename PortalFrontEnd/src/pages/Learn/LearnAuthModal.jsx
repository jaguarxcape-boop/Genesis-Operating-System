import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  GraduationCap,
  KeyRound,
  LogOut,
  Mail,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  UserPlus,
  UsersRound,
  X,
} from 'lucide-react';
import { backdropFade, modalPanel } from '../../motion/presets';
import { useSound } from '../../hooks/useSound';
import {
  completeLearnOnboarding,
  createLearnProfile,
  createLearnShare,
  deleteLearnAccount,
  deleteLearnProfile,
  listLearnArtifacts,
  listLearnProfiles,
  logoutAllLearn,
  logoutLearn,
  requestLearnOtp,
  revokeLearnShare,
  setLearnPin,
  setLearnRecoveryEmail,
  switchLearnProfile,
  verifyLearnOtp,
} from './learnAuthApi';
import './LearnAuthModal.css';

function extractGhanaLocalDigits(value) {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.startsWith('233') && digits.length > 3) {
    digits = digits.slice(3);
  }
  digits = digits.replace(/^0+/, '');
  return digits.slice(0, 9);
}

function formatGhanaLocalDigits(digits) {
  if (!digits) return '';
  if (digits.length <= 2) return digits;
  if (digits.length <= 5) return `${digits.slice(0, 2)} ${digits.slice(2)}`;
  return `${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5, 9)}`;
}

function toGhanaE164(digits) {
  return digits ? `+233${digits}` : '';
}

function getInitials(name) {
  if (!name || typeof name !== 'string') return 'GL';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'GL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const STEP_MOTION = {
  initial: { opacity: 0, x: 14 },
  animate: { opacity: 1, x: 0, transition: { duration: 0.2, ease: [0.16, 1, 0.3, 1] } },
  exit: { opacity: 0, x: -14, transition: { duration: 0.14, ease: [0.4, 0, 1, 1] } },
};

const GUEST_STEPS = [
  { id: 'phone', label: 'Phone' },
  { id: 'code', label: 'Code' },
  { id: 'onboarding', label: 'Profile' },
];

export default function LearnAuthModal({ open, onClose, onAuthenticated, onLogout, session, activeViewMode, onSwitchViewMode }) {
  const { playPanelOpen, playPanelClose, playSuccess, playError, playClick } = useSound();
  const [step, setStep] = useState('phone');
  const [onboardingStage, setOnboardingStage] = useState('choose');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [kind, setKind] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [gradeLevel, setGradeLevel] = useState('');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [profiles, setProfiles] = useState([]);
  const [pin, setPin] = useState('');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [showProfileForm, setShowProfileForm] = useState(false);
  const [newProfileKind, setNewProfileKind] = useState('learner');
  const [householdName, setHouseholdName] = useState('');
  const [teacherResources, setTeacherResources] = useState([]);
  const [shareResult, setShareResult] = useState(null);
  const [shareNotice, setShareNotice] = useState('');
  const [pinSaved, setPinSaved] = useState(false);
  const [recoverySaved, setRecoverySaved] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const needsOnboarding = Boolean(session?.authenticated && (session?.onboarding_required || !session?.profile));
  const isAccountView = Boolean(session?.authenticated && !needsOnboarding);
  const isTempPreview = Boolean(
    isAccountView
    && session?.profile?.kind
    && activeViewMode
    && activeViewMode !== session.profile.kind,
  );
  const activeStepId = needsOnboarding || step === 'onboarding' ? 'onboarding' : step;
  const activeStepIndex = GUEST_STEPS.findIndex((item) => item.id === activeStepId);

  useEffect(() => {
    if (!open) {
      setStep('phone');
      setOnboardingStage('choose');
      setCode('');
      setError('');
      setPending(false);
      setPinSaved(false);
      setRecoverySaved(false);
      setShareResult(null);
      setShareNotice('');
      setShowProfileForm(false);
      setNewProfileKind('learner');
      setHouseholdName('');
      setShowDeleteConfirm(false);
      setDeleteConfirmText('');
      if (!session?.authenticated) {
        setPhone('');
        setKind('');
        setDisplayName('');
        setGradeLevel('');
        setConsent(false);
      }
      return undefined;
    }
    const handleKey = (event) => {
      if (event.key === 'Escape' && !needsOnboarding) {
        playPanelClose();
        onClose();
      }
    };
    playPanelOpen();
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onClose, session?.authenticated, needsOnboarding, playPanelOpen, playPanelClose]);

  useEffect(() => {
    if (open && needsOnboarding) {
      setOnboardingStage('choose');
    }
  }, [open, needsOnboarding]);

  useEffect(() => {
    if (!open || !session?.authenticated) return;
    listLearnProfiles()
      .then((data) => setProfiles(data.profiles || []))
      .catch(() => setProfiles([]));
    if (session.profile?.kind === 'teacher') {
      listLearnArtifacts('teacher_resource')
        .then((data) => setTeacherResources(data.artifacts || []))
        .catch(() => setTeacherResources([]));
    } else {
      setTeacherResources([]);
    }
  }, [open, session?.authenticated, session?.profile?.id, session?.profile?.kind]);

  const handleRequest = async (event) => {
    event.preventDefault();
    setError('');
    setPending(true);
    try {
      await requestLearnOtp(toGhanaE164(phone));
      playSuccess();
      setStep('code');
    } catch (requestError) {
      playError();
      setError(requestError.message);
    } finally {
      setPending(false);
    }
  };

  const handleVerify = async (event) => {
    event.preventDefault();
    setError('');
    setPending(true);
    try {
      const result = await verifyLearnOtp({
        phone: toGhanaE164(phone),
        code,
      });
      playSuccess();
      if (result.onboarding_required) {
        onAuthenticated(result, false, { resetViewMode: true });
        setOnboardingStage('choose');
        setStep('onboarding');
        return;
      }
      onAuthenticated(result, true, { resetViewMode: true });
      onClose();
    } catch (verifyError) {
      playError();
      setError(verifyError.message);
    } finally {
      setPending(false);
    }
  };

  const handleOnboarding = async (event) => {
    event.preventDefault();
    setError('');
    setPending(true);
    try {
      const result = await completeLearnOnboarding({
        kind,
        displayName,
        gradeLevel,
        subjects: [],
        consent,
      });
      playSuccess();
      onAuthenticated(result, true, { resetViewMode: true });
      onClose();
    } catch (onboardingError) {
      playError();
      setError(onboardingError.message);
    } finally {
      setPending(false);
    }
  };

  const handleLogout = async () => {
    setPending(true);
    try {
      await logoutLearn();
      onLogout();
      onClose();
    } catch (logoutError) {
      playError();
      setError(logoutError.message);
    } finally {
      setPending(false);
    }
  };

  const handleLogoutAll = async () => {
    setPending(true);
    setError('');
    try {
      await logoutAllLearn();
      onLogout();
      onClose();
    } catch (logoutError) {
      playError();
      setError(logoutError.message);
    } finally {
      setPending(false);
    }
  };

  const handleSetPin = async () => {
    setError('');
    setPending(true);
    try {
      await setLearnPin(pin);
      setPin('');
      setPinSaved(true);
      playSuccess();
    } catch (pinError) {
      playError();
      setError(pinError.message);
    } finally {
      setPending(false);
    }
  };

  const handleSetRecoveryEmail = async () => {
    setError('');
    setPending(true);
    try {
      await setLearnRecoveryEmail(recoveryEmail);
      setRecoveryEmail('');
      setRecoverySaved(true);
      playSuccess();
    } catch (emailError) {
      playError();
      setError(emailError.message);
    } finally {
      setPending(false);
    }
  };

  const handleCreateProfile = async () => {
    setError('');
    setPending(true);
    try {
      await createLearnProfile({
        kind: newProfileKind,
        display_name: householdName,
        grade_level: newProfileKind === 'learner' ? gradeLevel : '',
        is_household_child: newProfileKind === 'learner',
      });
      const data = await listLearnProfiles();
      setProfiles(data.profiles || []);
      setHouseholdName('');
      setGradeLevel('');
      setNewProfileKind('learner');
      setShowProfileForm(false);
      playSuccess();
    } catch (profileError) {
      playError();
      setError(profileError.message);
    } finally {
      setPending(false);
    }
  };

  const handleDeleteProfile = async (profileId) => {
    setPending(true);
    setError('');
    try {
      const result = await deleteLearnProfile(profileId);
      onAuthenticated({ authenticated: true, ...result }, false, { resetViewMode: true });
      const data = await listLearnProfiles();
      setProfiles(data.profiles || []);
      playClick();
    } catch (profileError) {
      playError();
      setError(profileError.message);
    } finally {
      setPending(false);
    }
  };

  const handleSwitchProfile = async (profileId) => {
    setPending(true);
    setError('');
    try {
      const result = await switchLearnProfile(profileId);
      onAuthenticated(result, false, { resetViewMode: true });
      await listLearnProfiles().then((data) => setProfiles(data.profiles || []));
      playSuccess();
    } catch (profileError) {
      playError();
      setError(profileError.message);
    } finally {
      setPending(false);
    }
  };

  const handleCreateShare = async (artifactId) => {
    setPending(true);
    setError('');
    setShareNotice('');
    try {
      const result = await createLearnShare(artifactId);
      const shareUrl = `${window.location.origin}/share/${encodeURIComponent(result.token)}`;
      setShareResult({ shareId: result.share_id, url: shareUrl });
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl).catch(() => undefined);
      }
      setShareNotice('Unlisted share link created and copied.');
      playSuccess();
    } catch (shareError) {
      playError();
      setError(shareError.message);
    } finally {
      setPending(false);
    }
  };

  const handleRevokeShare = async () => {
    if (!shareResult?.shareId) return;
    setPending(true);
    setError('');
    try {
      await revokeLearnShare(shareResult.shareId);
      setShareResult(null);
      setShareNotice('Share link revoked.');
      playClick();
    } catch (revokeError) {
      playError();
      setError(revokeError.message);
    } finally {
      setPending(false);
    }
  };

  const handleDeleteAccount = async (event) => {
    event?.preventDefault();
    const confirmation = deleteConfirmText.trim().toUpperCase();
    if (confirmation !== 'DELETE') return;
    setPending(true);
    setError('');
    try {
      await deleteLearnAccount(confirmation);
      onLogout();
      onClose();
    } catch (deleteError) {
      playError();
      setError(deleteError.message);
    } finally {
      setPending(false);
    }
  };

  const StepIcon = activeStepId === 'onboarding'
    ? Sparkles
    : activeStepId === 'code'
      ? ShieldCheck
      : Smartphone;

  const guestTitle = activeStepId === 'onboarding'
    ? (onboardingStage === 'choose'
      ? 'Choose your profile'
      : `Set up your ${kind === 'teacher' ? 'Teacher' : 'Learner'} profile`)
    : activeStepId === 'code'
      ? 'Enter your verification code'
      : 'Welcome to GenesisOs AI Coach';

  const guestSubtitle = activeStepId === 'onboarding'
    ? (onboardingStage === 'choose'
      ? 'Pick the workspace that fits how you’ll mostly use GenesisOs AI Coach. You can temporarily switch views anytime.'
      : `Add a name to finish creating your ${kind === 'teacher' ? 'Teacher' : 'Learner'} profile.`)
    : activeStepId === 'code'
      ? `Enter the 6-digit code we texted to ${phone ? `+233 ${formatGhanaLocalDigits(phone)}` : 'your phone'}.`
      : 'Save your lessons, practice streaks, and question sets across devices — takes 30 seconds.';

  const renderRoleCards = (name, selectedValue, onSelect) => (
    <fieldset className="learn-auth-mode">
      <legend>{name === 'kind' ? 'I am a' : 'Profile type'}</legend>
      <label>
        <input
          type="radio"
          name={name}
          value="learner"
          checked={selectedValue === 'learner'}
          onChange={() => {
            playClick();
            onSelect('learner');
          }}
        />
        <span>
          <span className="learn-auth-role-top">
            <em className="learn-auth-role-icon" aria-hidden="true">
              <BookOpen size={16} strokeWidth={2} />
            </em>
            <em className="learn-auth-role-check" aria-hidden="true">
              <Check size={12} strokeWidth={3} />
            </em>
          </span>
          <strong>Learner</strong>
          <small>Practice and study</small>
        </span>
      </label>
      <label>
        <input
          type="radio"
          name={name}
          value="teacher"
          checked={selectedValue === 'teacher'}
          onChange={() => {
            playClick();
            onSelect('teacher');
          }}
        />
        <span>
          <span className="learn-auth-role-top">
            <em className="learn-auth-role-icon" aria-hidden="true">
              <GraduationCap size={16} strokeWidth={2} />
            </em>
            <em className="learn-auth-role-check" aria-hidden="true">
              <Check size={12} strokeWidth={3} />
            </em>
          </span>
          <strong>Teacher</strong>
          <small>Create materials</small>
        </span>
      </label>
    </fieldset>
  );

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="learn-auth-backdrop"
          role="presentation"
          variants={backdropFade}
          initial="initial"
          animate="animate"
          exit="exit"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !needsOnboarding) {
              playPanelClose();
              onClose();
            }
          }}
        >
          <motion.section
            className={`learn-auth-modal${isAccountView ? ' is-account-view' : ''}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="learn-auth-title"
            variants={modalPanel}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            <span className="learn-auth-sheet-handle" aria-hidden="true" />
            {!needsOnboarding && (
              <button
                type="button"
                className="learn-auth-close"
                aria-label="Close"
                onClick={() => {
                  playPanelClose();
                  onClose();
                }}
              >
                <X size={19} aria-hidden="true" />
              </button>
            )}

            {isAccountView ? (
              <div className="learn-auth-account">
                <header className="learn-auth-identity-card">
                  <div className="learn-auth-avatar" aria-hidden="true">
                    {getInitials(session.profile?.display_name)}
                    <span className="learn-auth-avatar-dot" />
                  </div>
                  <div className="learn-auth-identity-copy">
                    <p className="learn-auth-eyebrow">SIGNED IN</p>
                    <h2 id="learn-auth-title">{session.profile?.display_name || 'Your Learn account'}</h2>
                    <div className="learn-auth-identity-meta">
                      <span className="learn-auth-role-badge">
                        {session.profile?.kind === 'teacher' ? 'Teacher workspace' : 'Learner workspace'}
                      </span>
                      <span className="learn-auth-phone-meta">{session.account.phone}</span>
                    </div>
                  </div>
                </header>

                {isTempPreview && (
                  <div className="learn-auth-temp-banner" role="status">
                    <span>
                      Viewing <strong>{activeViewMode === 'teacher' ? 'Teacher' : 'Learner'}</strong> workspace temporarily. Your saved profile is <strong>{session.profile.kind === 'teacher' ? 'Teacher' : 'Learner'}</strong>.
                    </span>
                    {onSwitchViewMode && (
                      <button
                        type="button"
                        className="learn-auth-text-button"
                        onClick={() => {
                          playClick();
                          onSwitchViewMode(session.profile.kind);
                          onClose();
                        }}
                      >
                        Return to {session.profile.kind === 'teacher' ? 'Teacher' : 'Learner'} view
                      </button>
                    )}
                  </div>
                )}

                <section className="learn-auth-section" aria-label="Profiles">
                  <div className="learn-auth-section-head">
                    <span className="learn-auth-section-title">
                      <UsersRound size={15} aria-hidden="true" /> Profiles
                    </span>
                    <span className="learn-auth-count-pill">{profiles.length || 1}</span>
                  </div>

                  {profiles.length > 0 && (
                    <div className="learn-auth-profiles">
                      {profiles.map((profile) => {
                        const isActive = session.profile?.id === profile.id;
                        return (
                          <div className={`learn-auth-profile-row${isActive ? ' is-active' : ''}`} key={profile.id}>
                            <button
                              type="button"
                              className="learn-auth-profile-select"
                              disabled={pending || isActive}
                              onClick={() => handleSwitchProfile(profile.id)}
                            >
                              <span className="learn-auth-profile-mini" aria-hidden="true">
                                {getInitials(profile.display_name)}
                              </span>
                              <span className="learn-auth-profile-copy">
                                <strong>{profile.display_name}</strong>
                                <small>{profile.kind}</small>
                              </span>
                              {isActive && <span className="learn-auth-active-badge">Active</span>}
                            </button>
                            {profiles.length > 1 && !isActive && (
                              <button
                                type="button"
                                className="learn-auth-remove-btn"
                                disabled={pending}
                                onClick={() => handleDeleteProfile(profile.id)}
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <button
                    type="button"
                    className="learn-auth-secondary learn-auth-full-btn"
                    onClick={() => {
                      playClick();
                      setShowProfileForm((value) => !value);
                    }}
                  >
                    <UserPlus size={16} aria-hidden="true" />
                    {showProfileForm ? 'Hide profile form' : 'Add household profile'}
                  </button>

                  {showProfileForm && (
                    <div className="learn-auth-subpanel">
                      {renderRoleCards('newProfileKind', newProfileKind, setNewProfileKind)}
                      <div className="learn-auth-field">
                        <label htmlFor="household-name">Profile name</label>
                        <input
                          id="household-name"
                          type="text"
                          placeholder="e.g. Ama or Mr. Mensah"
                          value={householdName}
                          onChange={(event) => setHouseholdName(event.target.value)}
                        />
                      </div>
                      {newProfileKind === 'learner' && (
                        <div className="learn-auth-field">
                          <label htmlFor="household-grade">Class or level <span>(optional)</span></label>
                          <input
                            id="household-grade"
                            type="text"
                            placeholder="For example: Basic 6"
                            value={gradeLevel}
                            onChange={(event) => setGradeLevel(event.target.value)}
                          />
                        </div>
                      )}
                      <button
                        type="button"
                        className="learn-auth-primary learn-auth-full-btn"
                        disabled={pending || !householdName.trim()}
                        onClick={handleCreateProfile}
                      >
                        Create profile <Check size={16} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </section>

                {session.profile?.kind === 'teacher' && (
                  <section className="learn-auth-section" aria-label="Teacher resources">
                    <div className="learn-auth-section-head">
                      <span className="learn-auth-section-title">
                        <Share2 size={15} aria-hidden="true" /> Teacher resources
                      </span>
                      <span className="learn-auth-count-pill">{teacherResources.length}</span>
                    </div>
                    {teacherResources.length === 0 ? (
                      <p className="learn-auth-muted-note">No saved question sets yet. Create one to share it with an unlisted link.</p>
                    ) : (
                      <div className="learn-auth-resource-list">
                        {teacherResources.slice(0, 20).map((resource) => (
                          <button
                            type="button"
                            className="learn-auth-secondary learn-auth-resource-btn"
                            key={resource.id}
                            disabled={pending}
                            onClick={() => handleCreateShare(resource.id)}
                          >
                            <Share2 size={14} aria-hidden="true" />
                            <span>Share: {resource.payload?.history_title || resource.payload?.title || 'Question set'}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {shareResult && (
                      <div className="learn-auth-share-box">
                        <a className="learn-auth-share-link" href={shareResult.url}>{shareResult.url}</a>
                        <button type="button" className="learn-auth-secondary" disabled={pending} onClick={handleRevokeShare}>
                          Revoke share link
                        </button>
                      </div>
                    )}
                    {shareNotice && <p className="learn-auth-status" role="status">{shareNotice}</p>}
                  </section>
                )}

                <section className="learn-auth-section" aria-label="Account safety">
                  <div className="learn-auth-section-head">
                    <span className="learn-auth-section-title">
                      <ShieldCheck size={15} aria-hidden="true" /> Account safety
                    </span>
                  </div>

                  <div className="learn-auth-field">
                    <label htmlFor="learn-pin">
                      <KeyRound size={13} aria-hidden="true" /> Optional account PIN
                    </label>
                    <div className="learn-auth-inline-row">
                      <input
                        id="learn-pin"
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={pin}
                        onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="4 or 6 digits"
                      />
                      <button
                        type="button"
                        className="learn-auth-secondary"
                        disabled={pending || ![4, 6].includes(pin.length)}
                        onClick={handleSetPin}
                      >
                        Save PIN
                      </button>
                    </div>
                    {(pinSaved || session.account?.has_pin) && (
                      <p className="learn-auth-status" role="status">
                        {pinSaved ? 'PIN saved.' : 'PIN is set.'} OTP remains your primary login method.
                      </p>
                    )}
                  </div>

                  <div className="learn-auth-field">
                    <label htmlFor="learn-recovery-email">
                      <Mail size={13} aria-hidden="true" /> Recovery email <span>(optional)</span>
                    </label>
                    <div className="learn-auth-inline-row">
                      <input
                        id="learn-recovery-email"
                        type="email"
                        autoComplete="email"
                        value={recoveryEmail}
                        onChange={(event) => setRecoveryEmail(event.target.value)}
                        placeholder="you@example.com"
                      />
                      <button
                        type="button"
                        className="learn-auth-secondary"
                        disabled={pending || !recoveryEmail.includes('@')}
                        onClick={handleSetRecoveryEmail}
                      >
                        Save email
                      </button>
                    </div>
                    {(recoverySaved || session.account?.recovery_email_saved) && (
                      <p className="learn-auth-status" role="status">
                        Recovery email saved ({session.account?.recovery_email_verified ? 'verified' : 'unverified'}).
                      </p>
                    )}
                  </div>
                </section>

                {error && <p className="learn-auth-error" role="alert">{error}</p>}

                <div className="learn-auth-session-actions">
                  <button type="button" className="learn-auth-secondary" onClick={handleLogout} disabled={pending}>
                    <LogOut size={16} aria-hidden="true" /> {pending ? 'Signing out...' : 'Sign out'}
                  </button>
                  <button type="button" className="learn-auth-secondary" onClick={handleLogoutAll} disabled={pending}>
                    <LogOut size={16} aria-hidden="true" /> Sign out all devices
                  </button>
                </div>

                {!showDeleteConfirm ? (
                  <button
                    type="button"
                    className="learn-auth-text-button learn-auth-danger-link"
                    onClick={() => {
                      playClick();
                      setShowDeleteConfirm(true);
                    }}
                    disabled={pending}
                  >
                    <Trash2 size={14} aria-hidden="true" /> Delete my GenesisOs AI Coach account
                  </button>
                ) : (
                  <form className="learn-auth-danger" onSubmit={handleDeleteAccount}>
                    <label htmlFor="learn-delete-confirm">
                      <Trash2 size={14} aria-hidden="true" /> Type <strong>DELETE</strong> to permanently remove your GenesisOs AI Coach account and shared links.
                    </label>
                    <input
                      id="learn-delete-confirm"
                      type="text"
                      autoComplete="off"
                      value={deleteConfirmText}
                      onChange={(event) => setDeleteConfirmText(event.target.value)}
                      placeholder="DELETE"
                    />
                    <div className="learn-auth-danger-actions">
                      <button
                        type="submit"
                        className="learn-auth-danger-button"
                        disabled={pending || deleteConfirmText.trim().toUpperCase() !== 'DELETE'}
                      >
                        Permanently delete account
                      </button>
                      <button
                        type="button"
                        className="learn-auth-secondary"
                        onClick={() => {
                          playClick();
                          setShowDeleteConfirm(false);
                          setDeleteConfirmText('');
                        }}
                        disabled={pending}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ) : (
              <div className="learn-auth-guest">
                <header className="learn-auth-header">
                  <span className="learn-auth-icon" aria-hidden="true">
                    <StepIcon size={24} strokeWidth={2} />
                  </span>
                  <p className="learn-auth-eyebrow">
                    {activeStepId === 'onboarding'
                      ? (onboardingStage === 'choose'
                        ? 'STEP 1 OF 2 · WELCOME TO GENESISOS AI COACH'
                        : `STEP 2 OF 2 · ${kind === 'teacher' ? 'TEACHER PROFILE' : 'LEARNER PROFILE'}`)
                      : 'SAVE YOUR PROGRESS'}
                  </p>
                  <h2 id="learn-auth-title">{guestTitle}</h2>
                  <p className="learn-auth-subtitle">{guestSubtitle}</p>
                </header>

                <ol className="learn-auth-stepper" aria-label="Sign-in steps">
                  {GUEST_STEPS.map((item, index) => {
                    const isActive = item.id === activeStepId;
                    const isDone = index < activeStepIndex;
                    return (
                      <li
                        key={item.id}
                        className={`learn-auth-step${isActive ? ' is-active' : ''}${isDone ? ' is-done' : ''}`}
                        aria-current={isActive ? 'step' : undefined}
                      >
                        <span className="learn-auth-step-dot" aria-hidden="true">
                          {isDone ? <Check size={11} strokeWidth={3} /> : index + 1}
                        </span>
                        <span>{item.label}</span>
                      </li>
                    );
                  })}
                </ol>

                <AnimatePresence mode="wait">
                  {activeStepId === 'onboarding' ? (
                    onboardingStage === 'choose' ? (
                      <motion.div
                        key="onboarding-choose"
                        className="learn-auth-form"
                        variants={STEP_MOTION}
                        initial="initial"
                        animate="animate"
                        exit="exit"
                      >
                        {renderRoleCards('kind', kind, setKind)}
                        <button
                          type="button"
                          className="learn-auth-primary learn-auth-full-btn"
                          disabled={!kind}
                          onClick={() => {
                            playClick();
                            setError('');
                            setOnboardingStage('details');
                          }}
                        >
                          Continue <ArrowRight size={18} aria-hidden="true" />
                        </button>
                        <button type="button" className="learn-auth-text-button" onClick={handleLogout} disabled={pending}>
                          Sign out
                        </button>
                      </motion.div>
                    ) : (
                      <motion.form
                        key="onboarding-details"
                        onSubmit={handleOnboarding}
                        className="learn-auth-form"
                        variants={STEP_MOTION}
                        initial="initial"
                        animate="animate"
                        exit="exit"
                      >
                        <div className="learn-auth-field">
                          <label htmlFor="learn-name">First name or nickname</label>
                          <input
                            id="learn-name"
                            type="text"
                            name="displayName"
                            autoComplete="nickname"
                            maxLength={80}
                            placeholder={kind === 'teacher' ? 'e.g. Miss Abena or Mr. Mensah' : 'e.g. Kwame or Ama'}
                            value={displayName}
                            onChange={(event) => setDisplayName(event.target.value)}
                          />
                        </div>
                        {kind === 'learner' && (
                          <div className="learn-auth-field">
                            <label htmlFor="learn-grade">Class or level <span>(optional)</span></label>
                            <input
                              id="learn-grade"
                              type="text"
                              name="gradeLevel"
                              placeholder="For example: Basic 6"
                              value={gradeLevel}
                              onChange={(event) => setGradeLevel(event.target.value)}
                            />
                          </div>
                        )}
                        <label className="learn-auth-consent">
                          <input
                            type="checkbox"
                            checked={consent}
                            onChange={(event) => setConsent(event.target.checked)}
                          />
                          <span>I have read and accept the privacy notice. If I am a learner, a parent or guardian knows I am using GenesisOs AI Coach.</span>
                        </label>
                        {error && <p className="learn-auth-error" role="alert">{error}</p>}
                        <button
                          type="submit"
                          className="learn-auth-primary learn-auth-full-btn"
                          disabled={pending || !kind || !displayName.trim() || !consent}
                        >
                          {pending ? 'Saving...' : `Create ${kind === 'teacher' ? 'Teacher' : 'Learner'} profile`} <Check size={18} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="learn-auth-back-button"
                          onClick={() => {
                            playClick();
                            setError('');
                            setOnboardingStage('choose');
                          }}
                          disabled={pending}
                        >
                          <ChevronLeft size={16} aria-hidden="true" /> Back to profile choice
                        </button>
                        <button type="button" className="learn-auth-text-button" onClick={handleLogout} disabled={pending}>
                          Sign out
                        </button>
                      </motion.form>
                    )
                  ) : activeStepId === 'phone' ? (
                    <motion.form
                      key="phone"
                      onSubmit={handleRequest}
                      className="learn-auth-form"
                      variants={STEP_MOTION}
                      initial="initial"
                      animate="animate"
                      exit="exit"
                    >
                      <div className="learn-auth-field">
                        <label htmlFor="learn-phone">Ghana mobile number</label>
                        <div className={`learn-auth-phone-field${phone.length === 9 ? ' is-complete' : ''}`}>
                          <span className="learn-auth-phone-prefix" aria-hidden="true">
                            <span className="learn-auth-gh-flag" />
                            +233
                          </span>
                          <input
                            id="learn-phone"
                            type="tel"
                            name="phone"
                            inputMode="numeric"
                            autoComplete="tel-national"
                            maxLength={20}
                            placeholder="24 123 4567"
                            value={formatGhanaLocalDigits(phone)}
                            onChange={(event) => setPhone(extractGhanaLocalDigits(event.target.value))}
                          />
                          <span className="learn-auth-phone-meter" aria-hidden="true">
                            {phone.length === 9 ? (
                              <span className="learn-auth-phone-check">
                                <Check size={13} strokeWidth={3} />
                              </span>
                            ) : (
                              `${phone.length}/9`
                            )}
                          </span>
                        </div>
                      </div>
                      <p className="learn-auth-helper">
                        <ShieldCheck size={14} aria-hidden="true" />
                        We will send a 6-digit SMS code — no password to remember.
                      </p>
                      {error && <p className="learn-auth-error" role="alert">{error}</p>}
                      <button type="submit" className="learn-auth-primary learn-auth-full-btn" disabled={pending || phone.length < 9}>
                        {pending ? 'Sending...' : 'Send code'} <ArrowRight size={18} aria-hidden="true" />
                      </button>
                      <p className="learn-auth-trust-note">
                        Guest mode still works — sign in anytime to sync across devices.
                      </p>
                    </motion.form>
                  ) : (
                    <motion.form
                      key="code"
                      onSubmit={handleVerify}
                      className="learn-auth-form"
                      variants={STEP_MOTION}
                      initial="initial"
                      animate="animate"
                      exit="exit"
                    >
                      <div className="learn-auth-field">
                        <label htmlFor="learn-code">6-digit verification code</label>
                        <input
                          id="learn-code"
                          type="text"
                          name="code"
                          className="learn-auth-otp-input"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                          placeholder="••••••"
                          value={code}
                          onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                        />
                      </div>
                      {error && <p className="learn-auth-error" role="alert">{error}</p>}
                      <button type="submit" className="learn-auth-primary learn-auth-full-btn" disabled={pending || code.length !== 6}>
                        {pending ? 'Signing in...' : 'Verify & continue'} <Check size={18} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="learn-auth-back-button"
                        onClick={() => {
                          playClick();
                          setError('');
                          setStep('phone');
                        }}
                        disabled={pending}
                      >
                        <ChevronLeft size={16} aria-hidden="true" /> Use a different phone number
                      </button>
                    </motion.form>
                  )}
                </AnimatePresence>
              </div>
            )}
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
