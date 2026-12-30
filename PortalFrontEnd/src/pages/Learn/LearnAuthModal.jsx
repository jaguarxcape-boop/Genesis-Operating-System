import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  ExternalLink,
  GraduationCap,
  LogOut,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { backdropFade, modalPanel } from '../../motion/presets';
import { useSound } from '../../hooks/useSound';
import {
  completeLearnOnboarding,
  logoutLearn,
  requestLearnOtp,
  verifyLearnOtp,
} from './learnAuthApi';
import {
  NACCA_GRADE_GROUPS,
  NACCA_SUBJECTS,
  extractGhanaLocalDigits,
  formatGhanaLocalDigits,
  formatSessionCountdown,
  toGhanaE164,
} from './learnPreferencesSync';
import { LEARN_PATHS } from './learnRoutes';
import './LearnAuthModal.css';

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

const RETURNING_STEPS = [
  { id: 'phone', label: 'Phone' },
  { id: 'code', label: 'Code' },
];

const ONBOARDING_STEPS = [
  { id: 'phone', label: 'Phone' },
  { id: 'code', label: 'Code' },
  { id: 'onboarding', label: 'Profile' },
];

export default function LearnAuthModal({
  open,
  onClose,
  onAuthenticated,
  onLogout,
  session,
  activeViewMode,
  onSwitchViewMode,
  sessionExpiredNotice = '',
}) {
  const navigate = useNavigate();
  const { playPanelOpen, playPanelClose, playSuccess, playError, playClick } = useSound();
  const [step, setStep] = useState('phone');
  const [onboardingStage, setOnboardingStage] = useState('choose');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [kind, setKind] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [gradeLevel, setGradeLevel] = useState('');
  const [selectedSubjects, setSelectedSubjects] = useState([]);
  const [schoolName, setSchoolName] = useState('');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  const needsOnboarding = Boolean(session?.authenticated && (session?.onboarding_required || !session?.profile));
  const isAccountView = Boolean(session?.authenticated && !needsOnboarding);
  const isTempPreview = Boolean(
    isAccountView
    && session?.profile?.kind
    && activeViewMode
    && activeViewMode !== session.profile.kind,
  );
  const showOnboardingStep = needsOnboarding || step === 'onboarding';
  const stepperItems = showOnboardingStep ? ONBOARDING_STEPS : RETURNING_STEPS;
  const activeStepId = showOnboardingStep ? 'onboarding' : step;
  const activeStepIndex = stepperItems.findIndex((item) => item.id === activeStepId);
  const sessionCountdown = formatSessionCountdown(session?.session?.expires_at);

  useEffect(() => {
    if (!open) {
      setStep('phone');
      setOnboardingStage('choose');
      setCode('');
      setError('');
      setPending(false);
      if (!session?.authenticated) {
        setPhone('');
        setKind('');
        setDisplayName('');
        setGradeLevel('');
        setSelectedSubjects([]);
        setSchoolName('');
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

  const toggleSubject = (subject) => {
    playClick();
    setSelectedSubjects((current) => {
      if (current.includes(subject)) {
        return current.filter((item) => item !== subject);
      }
      if (current.length >= 20) return current;
      return [...current, subject];
    });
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
        subjects: selectedSubjects,
        schoolName: schoolName.trim(),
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

  const handleOpenProfilePage = () => {
    playClick();
    onClose();
    navigate(LEARN_PATHS.PROFILE);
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

                <div className="learn-auth-summary-grid">
                  {session.profile?.grade_level && (
                    <div className="learn-auth-summary-item">
                      <span>Class level</span>
                      <strong>{session.profile.grade_level}</strong>
                    </div>
                  )}
                  <div className="learn-auth-summary-item">
                    <span>7-day session</span>
                    <strong>{sessionCountdown.label}</strong>
                  </div>
                </div>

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

                {error && <p className="learn-auth-error" role="alert">{error}</p>}

                <button
                  type="button"
                  className="learn-auth-primary learn-auth-full-btn"
                  onClick={handleOpenProfilePage}
                >
                  <UserRound size={17} aria-hidden="true" />
                  Open Profile &amp; Settings
                  <ExternalLink size={15} aria-hidden="true" />
                </button>

                <button type="button" className="learn-auth-secondary learn-auth-full-btn" onClick={handleLogout} disabled={pending}>
                  <LogOut size={16} aria-hidden="true" /> {pending ? 'Signing out...' : 'Sign out'}
                </button>
              </div>
            ) : (
              <div className="learn-auth-guest">
                {sessionExpiredNotice && (
                  <div className="learn-auth-expired-banner" role="alert">
                    <AlertTriangle size={18} aria-hidden="true" />
                    <span>
                      Your 7-day session expired. Sign in again to continue — your work on this page is still here.
                    </span>
                  </div>
                )}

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

                <ol
                  className={`learn-auth-stepper${stepperItems.length === 2 ? ' is-two-step' : ''}`}
                  aria-label="Sign-in steps"
                >
                  {stepperItems.map((item, index) => {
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
                        <div className="learn-auth-field">
                          <label htmlFor="learn-grade">Default class level <span>(optional)</span></label>
                          <select
                            id="learn-grade"
                            name="gradeLevel"
                            value={gradeLevel}
                            onChange={(event) => setGradeLevel(event.target.value)}
                          >
                            <option value="">Choose class level…</option>
                            {NACCA_GRADE_GROUPS.map((group) => (
                              <optgroup key={group.label} label={group.label}>
                                {group.levels.map((level) => (
                                  <option key={level} value={level}>{level}</option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                        </div>
                        <div className="learn-auth-field">
                          <label htmlFor="learn-school">School name <span>(optional)</span></label>
                          <input
                            id="learn-school"
                            type="text"
                            name="schoolName"
                            maxLength={120}
                            placeholder="e.g. Achimota Basic School"
                            value={schoolName}
                            onChange={(event) => setSchoolName(event.target.value)}
                          />
                        </div>
                        <div className="learn-auth-field">
                          <span className="learn-auth-field-label">Subjects <span>(optional)</span></span>
                          <div className="learn-auth-chip-grid" role="group" aria-label="Optional subjects">
                            {NACCA_SUBJECTS.slice(0, 12).map((subject) => {
                              const isSelected = selectedSubjects.includes(subject);
                              return (
                                <button
                                  type="button"
                                  key={subject}
                                  className={`learn-auth-chip${isSelected ? ' is-selected' : ''}`}
                                  aria-pressed={isSelected}
                                  onClick={() => toggleSubject(subject)}
                                >
                                  {subject}
                                </button>
                              );
                            })}
                          </div>
                        </div>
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
