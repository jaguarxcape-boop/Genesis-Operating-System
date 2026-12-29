import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useThemeStore } from '../../store/themeStore';
import {
  BookOpen,
  HelpCircle,
  Trophy,
  Wrench,
  Cpu,
  Palette,
  BookText,
  Landmark,
  Calculator,
  HeartHandshake,
  FlaskConical,
  Volume2,
  VolumeX,
  Sparkles,
  ArrowLeft,
  ArrowRight,
  Search,
  Map,
  X,
  CheckCircle2,
  Mic,
  MicOff,
  MessageCircle,
  Sun,
  Moon,
  Smartphone,
  Monitor,
  Play,
  Square,
  RotateCcw,
  Flame,
  Zap,
  ChevronRight,
  HardDrive,
  Layers,
  Send
} from 'lucide-react';

// ==========================================
// 1. WEB AUDIO API HOOK (Zero External Files)
// ==========================================
function useSound(enabled) {
  const ctxRef = useRef(null);

  const getCtx = useCallback(() => {
    if (!enabled) return null;
    try {
      if (!ctxRef.current) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) ctxRef.current = new AudioCtx();
      }
      if (ctxRef.current && ctxRef.current.state === 'suspended') {
        ctxRef.current.resume();
      }
      return ctxRef.current;
    } catch (e) {
      return null;
    }
  }, [enabled]);

  const playTone = useCallback((freq, duration = 0.12, type = 'sine', gainVal = 0.12, delay = 0) => {
    const ctx = getCtx();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);
      gain.gain.setValueAtTime(0.001, ctx.currentTime + delay);
      gain.gain.linearRampToValueAtTime(gainVal, ctx.currentTime + delay + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + delay);
      osc.stop(ctx.currentTime + delay + duration + 0.02);
    } catch (e) {
      // Ignore audio errors on restricted devices
    }
  }, [getCtx]);

  const playPop = useCallback(() => {
    playTone(520, 0.07, 'triangle', 0.1);
  }, [playTone]);

  // Ascending musical streak chimes: C5 -> D5 -> E5 -> G5 -> C6
  const playStreak = useCallback((streakCount = 1) => {
    const notes = [523.25, 587.33, 659.25, 783.99, 1046.5];
    const idx = Math.min(Math.max(streakCount - 1, 0), notes.length - 1);
    playTone(notes[idx], 0.22, 'sine', 0.16, 0);
    if (idx > 0) {
      playTone(notes[idx] * 1.25, 0.28, 'triangle', 0.08, 0.06);
    }
  }, [playTone]);

  // Gentle soft boop for wrong answer (never harsh)
  const playGentleBoop = useCallback(() => {
    playTone(260, 0.16, 'sine', 0.12, 0);
    playTone(210, 0.22, 'sine', 0.09, 0.09);
  }, [playTone]);

  // Celebratory fanfare on completion
  const playFanfare = useCallback(() => {
    const seq = [
      { f: 523.25, d: 0.12, t: 0 },
      { f: 659.25, d: 0.12, t: 0.11 },
      { f: 783.99, d: 0.12, t: 0.22 },
      { f: 1046.5, d: 0.42, t: 0.34 }
    ];
    seq.forEach((n) => playTone(n.f, n.d, 'triangle', 0.15, n.t));
  }, [playTone]);

  return { playPop, playStreak, playGentleBoop, playFanfare };
}

// ==========================================
// 2. LIVING SVG MASCOT: "KOFI STAR"
// ==========================================
function KofiStar({ mood = 'idle', size = 56, reducedMotion = false }) {
  // moods: 'idle' | 'cheer' | 'encourage' | 'thinking'
  const isCheer = mood === 'cheer';
  const isEncourage = mood === 'encourage';

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${
        !reducedMotion && isCheer ? 'animate-bounce' : !reducedMotion ? 'kofi-float' : ''
      }`}
      style={{ width: size, height: size }}
      aria-label="Kofi Star mascot"
    >
      <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-md overflow-visible">
        {/* Glow */}
        {isCheer && (
          <circle cx="50" cy="52" r="40" fill="#fbbf24" opacity="0.28" />
        )}
        {/* Arms */}
        {isCheer ? (
          <>
            <path d="M26 52 Q12 34 18 22" stroke="#f59e0b" strokeWidth="6" strokeLinecap="round" fill="none" />
            <path d="M74 52 Q88 34 82 22" stroke="#f59e0b" strokeWidth="6" strokeLinecap="round" fill="none" />
          </>
        ) : (
          <>
            <path d="M26 58 Q16 62 14 54" stroke="#f59e0b" strokeWidth="5.5" strokeLinecap="round" fill="none" />
            <path d="M74 58 Q84 62 86 54" stroke="#f59e0b" strokeWidth="5.5" strokeLinecap="round" fill="none" />
          </>
        )}
        {/* Star Body */}
        <path
          d="M50 8 L61.8 32.5 L89 36.2 L69.2 55.2 L74.1 82.2 L50 69.3 L25.9 82.2 L30.8 55.2 L11 36.2 L38.2 32.5 Z"
          fill="#fbbf24"
          stroke="#d97706"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        {/* Inner shine */}
        <path
          d="M50 18 L57 33 L73 35.5"
          stroke="#fef3c7"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
          opacity="0.8"
        />
        {/* Rosy cheeks */}
        <ellipse cx="35" cy="55" rx="4.5" ry="2.8" fill="#fb7185" opacity="0.55" />
        <ellipse cx="65" cy="55" rx="4.5" ry="2.8" fill="#fb7185" opacity="0.55" />
        {/* Eyes */}
        {isCheer ? (
          <>
            <path d="M36 47 Q40 42 44 47" stroke="#1e293b" strokeWidth="3.2" strokeLinecap="round" fill="none" />
            <path d="M56 47 Q60 42 64 47" stroke="#1e293b" strokeWidth="3.2" strokeLinecap="round" fill="none" />
          </>
        ) : (
          <g className={!reducedMotion ? 'kofi-blink' : ''}>
            <circle cx="40" cy="46" r="3.8" fill="#1e293b" />
            <circle cx="60" cy="46" r="3.8" fill="#1e293b" />
            <circle cx="41.2" cy="44.8" r="1.2" fill="#ffffff" />
            <circle cx="61.2" cy="44.8" r="1.2" fill="#ffffff" />
          </g>
        )}
        {/* Mouth */}
        {isCheer ? (
          <path d="M41 55 Q50 67 59 55 Z" fill="#9a3412" stroke="#1e293b" strokeWidth="2.5" strokeLinejoin="round" />
        ) : isEncourage ? (
          <path d="M43 58 Q50 63 57 58" stroke="#1e293b" strokeWidth="3" strokeLinecap="round" fill="none" />
        ) : (
          <path d="M42 56 Q50 63 58 56" stroke="#1e293b" strokeWidth="3" strokeLinecap="round" fill="none" />
        )}
      </svg>
    </div>
  );
}

// ==========================================
// 3. MOCK CURRICULUM DATA (Kid-Friendly)
// ==========================================
const GOALS = [
  { id: 'learn', title: 'Learn a new idea', sub: 'Easy visual story-beats', icon: BookOpen, color: 'bg-sky-500', border: 'border-sky-700', lightBg: 'bg-sky-50 text-sky-700' },
  { id: 'quiz', title: 'Try quiz questions', sub: 'Quick 3-question streak', icon: HelpCircle, color: 'bg-emerald-500', border: 'border-emerald-700', lightBg: 'bg-emerald-50 text-emerald-700' },
  { id: 'test', title: 'Test myself', sub: 'See how ready I am', icon: Trophy, color: 'bg-amber-500', border: 'border-amber-700', lightBg: 'bg-amber-50 text-amber-700' },
  { id: 'fix', title: 'Fix tricky spots', sub: 'Practice hard parts', icon: Wrench, color: 'bg-purple-500', border: 'border-purple-700', lightBg: 'bg-purple-50 text-purple-700' },
];

const CLASSES = [
  'Basic 1', 'Basic 2', 'Basic 3',
  'Basic 4', 'Basic 5', 'Basic 6',
  'JHS 1', 'JHS 2', 'JHS 3'
];

const SUBJECTS = [
  { id: 'computing', name: 'Computing', icon: Cpu, badge: 'bg-sky-500' },
  { id: 'arts', name: 'Creative Arts', icon: Palette, badge: 'bg-pink-500' },
  { id: 'english', name: 'English Language', icon: BookText, badge: 'bg-indigo-500' },
  { id: 'history', name: 'History', icon: Landmark, badge: 'bg-amber-600' },
  { id: 'maths', name: 'Mathematics', icon: Calculator, badge: 'bg-emerald-500' },
  { id: 'rme', name: 'RME', icon: HeartHandshake, badge: 'bg-teal-500' },
  { id: 'science', name: 'Science', icon: FlaskConical, badge: 'bg-orange-500' },
];

const SAMPLE_TOPICS = [
  { id: 'cpu', title: 'Inside the Computer (CPU, RAM, Storage)', subject: 'Computing' },
  { id: 'files', title: 'Creating and naming folders safely', subject: 'Computing' },
  { id: 'fractions', title: 'Comparing simple fractions', subject: 'Mathematics' },
  { id: 'shapes', title: 'Counting faces, edges, and corners', subject: 'Mathematics' },
  { id: 'safety', title: 'Staying safe online', subject: 'Computing' },
];

const FAMILIARITY = [
  { id: 'new', label: "I'm new to this", sub: 'Start from step 1' },
  { id: 'little', label: 'I know a little', sub: 'Quick warm-up' },
  { id: 'lot', label: 'I know a lot', sub: 'Challenge me' },
  { id: 'unsure', label: "I'm not sure", sub: 'Help me find out' },
];

const QUIZ_QUESTIONS = [
  {
    id: 1,
    subject: 'Basic 5 Computing',
    question: 'Which part of a computer acts like its "brain" to think and follow instructions?',
    options: [
      { id: 'a', text: 'CPU (Central Processing Unit)', correct: true },
      { id: 'b', text: 'The keyboard cable', correct: false },
      { id: 'c', text: 'The monitor screen', correct: false },
      { id: 'd', text: 'The mouse pad', correct: false },
    ],
    hint: 'Good try! Think of the tiny chip inside the system unit that does all the thinking and maths.',
    praise: 'Spot on! The CPU is the brain that makes decisions super fast.'
  },
  {
    id: 2,
    subject: 'Basic 5 Computing',
    question: 'Where does your computer keep homework files safe even after you switch it off?',
    options: [
      { id: 'a', text: 'Inside the speakers', correct: false },
      { id: 'b', text: 'Storage drive (like a Hard Disk)', correct: true },
      { id: 'c', text: 'RAM (temporary desk)', correct: false },
      { id: 'd', text: 'The power button', correct: false },
    ],
    hint: 'Almost! RAM clears when the power goes off, just like wiping a desk. Which part is like a backpack?',
    praise: 'Awesome! Storage keeps your files safe like a school backpack.'
  },
  {
    id: 3,
    subject: 'Basic 5 Mathematics',
    question: 'If you share 1 bar of chocolate equally with 3 friends (4 people total), what fraction do you get?',
    options: [
      { id: 'a', text: '1/2 (one half)', correct: false },
      { id: 'b', text: '1/3 (one third)', correct: false },
      { id: 'c', text: '1/4 (one quarter)', correct: true },
      { id: 'd', text: '4/1 (four whole bars)', correct: false },
    ],
    hint: 'Count everyone sharing: you plus 3 friends makes 4 equal pieces.',
    praise: 'Brilliant! 1 out of 4 equal pieces is one quarter (1/4).'
  }
];

const STORY_BEATS = [
  {
    id: 'cpu',
    title: 'Beat 1: The Brain (CPU)',
    badge: 'Think & Solve',
    color: 'sky',
    sentences: [
      'The CPU is the tiny brain inside your computer that solves problems super fast.',
      'Whenever you tap a key or open a game, the CPU reads your order and makes it happen.'
    ],
    icon: Cpu,
    tip: 'Fun fact: A modern CPU can do millions of maths sums in one blink!'
  },
  {
    id: 'ram',
    title: 'Beat 2: The Desk (RAM)',
    badge: 'Active Space',
    color: 'amber',
    sentences: [
      'RAM is like your school desk where you spread out the books you are using right now.',
      'When you turn the computer off, the desk gets wiped clean until tomorrow.'
    ],
    icon: Layers,
    tip: 'More RAM means a bigger desk, so you can keep more apps open smoothly.'
  },
  {
    id: 'storage',
    title: 'Beat 3: The Backpack (Storage)',
    badge: 'Keep It Safe',
    color: 'emerald',
    sentences: [
      'Storage is like your sturdy school backpack that keeps all your notebooks safe inside.',
      'Even when the power goes out in Kumasi, your saved drawings stay right there!'
    ],
    icon: HardDrive,
    tip: 'Hard drives, SSDs, and flash drives are all types of storage.'
  }
];

// ==========================================
// 4. SVG DIAGRAMS FOR STORY-BEATS
// ==========================================
function StoryDiagram({ beatId, dark, reducedMotion }) {
  if (beatId === 'cpu') {
    return (
      <svg viewBox="0 0 260 110" className="w-full h-28 mx-auto">
        <rect x="0" y="0" width="260" height="110" rx="16" fill={dark ? '#0f1f38' : '#e0f2fe'} />
        {/* Circuit lines */}
        <path d="M25 55 H85 M175 55 H235 M130 12 V28 M130 82 V98" stroke="#38bdf8" strokeWidth="4" strokeLinecap="round" strokeDasharray="8 6" className={!reducedMotion ? 'animate-pulse' : ''} />
        {/* Pins */}
        {[38, 55, 72].map((y) => (
          <g key={y}>
            <line x1="86" y1={y} x2="96" y2={y} stroke="#0284c7" strokeWidth="5" strokeLinecap="round" />
            <line x1="164" y1={y} x2="174" y2={y} stroke="#0284c7" strokeWidth="5" strokeLinecap="round" />
          </g>
        ))}
        {/* CPU Chip */}
        <rect x="96" y="25" width="68" height="60" rx="12" fill="#0ea5e9" stroke="#0369a1" strokeWidth="4" className={!reducedMotion ? 'animate-pulse' : ''} />
        <rect x="110" y="39" width="40" height="32" rx="6" fill="#e0f2fe" />
        <text x="130" y="60" textAnchor="middle" fill="#0369a1" fontSize="14" fontWeight="800" fontFamily="sans-serif">CPU</text>
      </svg>
    );
  }
  if (beatId === 'ram') {
    return (
      <svg viewBox="0 0 260 110" className="w-full h-28 mx-auto">
        <rect x="0" y="0" width="260" height="110" rx="16" fill={dark ? '#0f1f38' : '#fef3c7'} />
        {/* Desk surface */}
        <rect x="30" y="76" width="200" height="14" rx="7" fill="#d97706" />
        <rect x="52" y="90" width="12" height="12" rx="2" fill="#b45309" />
        <rect x="196" y="90" width="12" height="12" rx="2" fill="#b45309" />
        {/* Memory blocks on desk */}
        <rect x="55" y="42" width="42" height="34" rx="8" fill="#fbbf24" stroke="#b45309" strokeWidth="3" className={!reducedMotion ? 'animate-bounce' : ''} style={{ animationDuration: '2.2s' }} />
        <rect x="109" y="32" width="42" height="44" rx="8" fill="#f59e0b" stroke="#b45309" strokeWidth="3" className={!reducedMotion ? 'animate-bounce' : ''} style={{ animationDuration: '2.6s' }} />
        <rect x="163" y="48" width="42" height="28" rx="8" fill="#fcd34d" stroke="#b45309" strokeWidth="3" className={!reducedMotion ? 'animate-bounce' : ''} style={{ animationDuration: '2s' }} />
        <text x="130" y="59" textAnchor="middle" fill="#78350f" fontSize="11" fontWeight="800" fontFamily="sans-serif">RAM</text>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 260 110" className="w-full h-28 mx-auto">
      <rect x="0" y="0" width="260" height="110" rx="16" fill={dark ? '#0f1f38' : '#d1fae5'} />
      {/* Backpack / Drive */}
      <rect x="85" y="18" width="90" height="74" rx="18" fill="#10b981" stroke="#047857" strokeWidth="4" />
      <path d="M108 18 C108 6, 152 6, 152 18" stroke="#047857" strokeWidth="5" fill="none" strokeLinecap="round" />
      <rect x="102" y="48" width="56" height="28" rx="8" fill="#a7f3d0" stroke="#047857" strokeWidth="2.5" />
      <circle cx="130" cy="62" r="5" fill="#047857" className={!reducedMotion ? 'animate-ping' : ''} />
      <circle cx="130" cy="62" r="4" fill="#047857" />
      <text x="130" y="38" textAnchor="middle" fill="#ffffff" fontSize="11" fontWeight="800" fontFamily="sans-serif">SAFE FILES</text>
    </svg>
  );
}

// ==========================================
// 5. MAIN APP COMPONENT
// ==========================================
export default function App() {
  const globalTheme = useThemeStore((s) => s.theme);
  // Top Reviewer Controls
  const [device, setDevice] = useState('mobile'); // 'mobile' | 'desktop'
  const [dark, setDark] = useState(() => globalTheme !== 'light');

  useEffect(() => {
    setDark(globalTheme !== 'light');
  }, [globalTheme]);
  const [screen, setScreen] = useState('setup'); // 'setup' | 'quiz' | 'lesson'
  const [soundOn, setSoundOn] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);

  const { playPop, playStreak, playGentleBoop, playFanfare } = useSound(soundOn);

  // Setup Flow State (Steps 1–4)
  const [step, setStep] = useState(1);
  const [selectedGoal, setSelectedGoal] = useState('learn');
  const [selectedClass, setSelectedClass] = useState('Basic 5');
  const [selectedSubject, setSelectedSubject] = useState('computing');
  const [topicQuery, setTopicQuery] = useState('');
  const [selectedTopic, setSelectedTopic] = useState(SAMPLE_TOPICS[0].title);
  const [familiarity, setFamiliarity] = useState('little');
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Quiz State
  const [qIndex, setQIndex] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState(null);
  const [isCorrect, setIsCorrect] = useState(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [quizDone, setQuizDone] = useState(false);

  // Story-Beat Lesson & AI Tutor State
  const [beatIdx, setBeatIdx] = useState(0);
  const [readingAloud, setReadingAloud] = useState(false);
  const [highlightWordIdx, setHighlightWordIdx] = useState(-1);
  const [isRecording, setIsRecording] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [voiceMode, setVoiceMode] = useState(true);
  const [chatInput, setChatInput] = useState('');
  const [chatReply, setChatReply] = useState("Hi! I'm your AI Tutor. Ask me anything about the CPU, RAM, or Storage!");

  // Check if query matches any sample topic
  const filteredTopics = SAMPLE_TOPICS.filter((t) =>
    t.title.toLowerCase().includes(topicQuery.trim().toLowerCase()) ||
    t.subject.toLowerCase().includes(topicQuery.trim().toLowerCase())
  );
  const topicUnavailable = topicQuery.trim().length > 0 && filteredTopics.length === 0;

  // Read-aloud word-by-word highlight simulator
  useEffect(() => {
    if (!readingAloud || screen !== 'lesson') {
      setHighlightWordIdx(-1);
      return;
    }
    const words = STORY_BEATS[beatIdx].sentences.join(' ').split(' ');
    let idx = 0;
    setHighlightWordIdx(0);
    const timer = setInterval(() => {
      idx += 1;
      if (idx >= words.length) {
        clearInterval(timer);
        setReadingAloud(false);
        setHighlightWordIdx(-1);
      } else {
        setHighlightWordIdx(idx);
      }
    }, 260);
    return () => clearInterval(timer);
  }, [readingAloud, beatIdx, screen]);

  const handleGoalSelect = (id) => {
    playPop();
    setSelectedGoal(id);
    setStep(2);
  };

  const handleClassSelect = (cls) => {
    playPop();
    setSelectedClass(cls);
    setStep(3);
  };

  const handleSubjectSelect = (id) => {
    playPop();
    setSelectedSubject(id);
    setStep(4);
  };

  const handleAnswer = (opt) => {
    if (selectedOpt !== null) return;
    setSelectedOpt(opt.id);
    if (opt.correct) {
      const nextStreak = streak + 1;
      setIsCorrect(true);
      setScore((s) => s + 1);
      setStreak(nextStreak);
      playStreak(nextStreak);
    } else {
      setIsCorrect(false);
      setStreak(0);
      playGentleBoop();
    }
  };

  const handleNextQuestion = () => {
    playPop();
    if (qIndex + 1 >= QUIZ_QUESTIONS.length) {
      setQuizDone(true);
      playFanfare();
    } else {
      setQIndex((i) => i + 1);
      setSelectedOpt(null);
      setIsCorrect(null);
    }
  };

  const resetQuiz = () => {
    playPop();
    setQIndex(0);
    setSelectedOpt(null);
    setIsCorrect(null);
    setScore(0);
    setStreak(0);
    setQuizDone(false);
  };

  // Theme helper tokens
  const appBg = dark ? 'bg-[#0b1628] text-slate-100' : 'bg-[#f4f8ff] text-slate-900';
  const cardBg = dark ? 'bg-[#112240] border-slate-700/80' : 'bg-white border-slate-200';
  const subtleBg = dark ? 'bg-[#0f1d35] border-slate-700/60' : 'bg-slate-50 border-slate-200';
  const mutedText = dark ? 'text-slate-300' : 'text-slate-600';
  const isDesktop = device === 'desktop';

  const learningPathSteps = [
    { label: 'Choose a goal', done: step > 1, active: step === 1 },
    { label: `Class (${selectedClass})`, done: step > 2, active: step === 2 },
    { label: 'Pick a subject', done: step > 3, active: step === 3 },
    { label: 'Topic & level', done: false, active: step === 4 },
  ];

  const accuracyPct = Math.round((score / QUIZ_QUESTIONS.length) * 100);
  const currentQ = QUIZ_QUESTIONS[qIndex];
  const currentBeat = STORY_BEATS[beatIdx];
  const beatWords = currentBeat.sentences.join(' ').split(' ');

  return (
    <div className={`min-h-screen w-full flex flex-col items-center p-3 sm:p-5 font-sans transition-colors duration-200 ${
      dark ? 'bg-slate-950 text-slate-100' : 'bg-[#e8eef5] text-[#0f1d30]'
    }`}>
      <style>{`
        @keyframes kofiFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-5px); }
        }
        @keyframes kofiBlink {
          0%, 92%, 100% { transform: scaleY(1); }
          95% { transform: scaleY(0.15); }
        }
        @keyframes toyBlockIn {
          from { opacity: 0; transform: translateY(12px) scale(0.97); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .kofi-float { animation: kofiFloat 3.2s ease-in-out infinite; }
        .kofi-blink { transform-origin: 50% 46%; animation: kofiBlink 4s infinite; }
        .toy-in { animation: toyBlockIn 0.28s cubic-bezier(0.22, 1, 0.36, 1) both; }
        .keycap-press {
          transition: transform 0.08s ease, border-bottom-width 0.08s ease;
        }
        .keycap-press:active {
          transform: translateY(2px);
          border-bottom-width: 2px;
        }
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>

      {/* ==========================================
          TOP REVIEWER CONTROLS BAR (Outside Frame)
          ========================================== */}
      <header className={`w-full max-w-[1320px] mb-4 border rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2.5 transition-colors ${
        dark
          ? 'bg-slate-900/95 border-slate-700/80 shadow-xl'
          : 'bg-white/95 border-slate-200/90 shadow-md'
      }`}>
        <div className="flex items-center gap-2">
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-black text-white text-sm ${
            dark ? 'bg-sky-500' : 'bg-[#036094]'
          }`}>G</div>
          <div>
            <h1 className={`text-sm font-bold leading-tight ${dark ? 'text-white' : 'text-[#0f1d30]'}`}>Genesis OS Learner Practice</h1>
            <p className={`text-[11px] ${dark ? 'text-slate-400' : 'text-[#52677f]'}`}>Interactive UX Mockup · Basic 1–JHS 3</p>
          </div>
        </div>

        {/* Screen Quick-Jump Tabs */}
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'setup', label: '1. Setup (Steps 1–4)' },
            { id: 'quiz', label: '2. Quiz & Celebration' },
            { id: 'lesson', label: '3. Story-Beat + AI Tutor' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                playPop();
                setScreen(tab.id);
              }}
              className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold border-b-2 transition cursor-pointer ${
                screen === tab.id
                  ? dark
                    ? 'bg-sky-500 text-white border-sky-700'
                    : 'bg-[#036094] text-white border-[#024d78]'
                  : dark
                    ? 'bg-slate-800 text-slate-300 border-slate-950 hover:bg-slate-700'
                    : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Device / Theme / Sound / Motion Toggles */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => { playPop(); setDevice(device === 'mobile' ? 'desktop' : 'mobile'); }}
            className={`min-h-[44px] inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
              dark
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
            }`}
            title="Switch Viewport"
          >
            {device === 'mobile' ? <Smartphone className={`w-3.5 h-3.5 pointer-events-none ${dark ? 'text-sky-400' : 'text-[#036094]'}`} aria-hidden="true" /> : <Monitor className={`w-3.5 h-3.5 pointer-events-none ${dark ? 'text-sky-400' : 'text-[#036094]'}`} aria-hidden="true" />}
            <span>{device === 'mobile' ? 'Mobile (375×667)' : 'Desktop (1280×800)'}</span>
          </button>

          <button
            onClick={() => { playPop(); setDark(!dark); }}
            className={`min-h-[44px] inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
              dark
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
            }`}
          >
            {dark ? <Sun className="w-3.5 h-3.5 text-amber-400 pointer-events-none" aria-hidden="true" /> : <Moon className="w-3.5 h-3.5 text-[#036094] pointer-events-none" aria-hidden="true" />}
            <span>{dark ? 'Light' : 'Dark'}</span>
          </button>

          <button
            onClick={() => setSoundOn(!soundOn)}
            className={`min-h-[44px] inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
              soundOn
                ? dark
                  ? 'bg-emerald-600/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-300'
                : dark
                  ? 'bg-slate-800 text-slate-400 border-slate-700'
                  : 'bg-slate-100 text-slate-600 border-slate-300'
            }`}
          >
            {soundOn ? <Volume2 className="w-3.5 h-3.5 pointer-events-none" aria-hidden="true" /> : <VolumeX className="w-3.5 h-3.5 pointer-events-none" aria-hidden="true" />}
            <span>Sound {soundOn ? 'ON' : 'OFF'}</span>
          </button>

          <button
            onClick={() => { playPop(); setReducedMotion(!reducedMotion); }}
            className={`min-h-[44px] inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
              reducedMotion
                ? dark
                  ? 'bg-amber-600/20 text-amber-300 border-amber-500/40'
                  : 'bg-amber-50 text-amber-800 border-amber-300'
                : dark
                  ? 'bg-slate-800 text-slate-400 border-slate-700'
                  : 'bg-slate-100 text-slate-600 border-slate-300'
            }`}
          >
            <Zap className="w-3.5 h-3.5 pointer-events-none" aria-hidden="true" />
            <span>{reducedMotion ? 'Motion Reduced' : 'Full Motion'}</span>
          </button>
        </div>
      </header>

      {/* ==========================================
          AUTHENTIC DEVICE FRAME VIEWPORT
          ========================================== */}
      <div className="w-full flex justify-center overflow-x-auto pb-24 sm:pb-6">
        <div
          className={`relative rounded-[28px] border-[6px] shadow-2xl overflow-hidden flex flex-col transition-all duration-300 ${
            dark ? 'border-slate-700' : 'border-slate-300'
          } ${appBg}`}
          style={{
            width: isDesktop ? '1280px' : '375px',
            height: isDesktop ? '800px' : '667px',
            minWidth: isDesktop ? '1280px' : '375px',
          }}
        >
          {/* Compact Top App Header inside device */}
          <div className={`px-4 py-2.5 border-b flex items-center justify-between shrink-0 ${dark ? 'bg-[#0d1b31] border-slate-800' : 'bg-white border-slate-200'}`}>
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-sky-400 to-emerald-400 flex items-center justify-center text-slate-950 font-black text-xs shadow-sm">
                <Sparkles className="w-4 h-4" />
              </div>
              <span className="font-extrabold text-sm tracking-tight">Genesis OS</span>
              <span className={`hidden sm:inline-block text-[11px] font-bold px-2 py-0.5 rounded-full ${dark ? 'bg-sky-500/20 text-sky-300' : 'bg-sky-100 text-sky-700'}`}>
                {selectedClass}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {screen === 'quiz' && (
                <div className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold ${dark ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-100 text-amber-800'}`}>
                  <Flame className="w-3.5 h-3.5 text-amber-500" />
                  <span>{streak} streak</span>
                </div>
              )}
              <button
                onClick={() => { playPop(); setScreen('setup'); setStep(1); }}
                className={`min-h-[44px] px-3 rounded-xl text-xs font-bold border-b-2 keycap-press cursor-pointer ${
                  dark ? 'bg-slate-800 border-slate-950 text-slate-200' : 'bg-slate-100 border-slate-300 text-slate-700'
                }`}
              >
                Home
              </button>
            </div>
          </div>

          {/* MAIN SCROLL-SAFE CONTENT AREA */}
          <main className="flex-1 overflow-y-auto no-scrollbar p-3.5 sm:p-5 flex flex-col">

            {/* =====================================================
                SCREEN 1: GOAL & SETUP FLOW (STEPS 1–4)
                ===================================================== */}
            {screen === 'setup' && (
              <div className={`flex-1 flex gap-4 ${isDesktop ? 'flex-row items-start max-w-[1160px] mx-auto w-full' : 'flex-col'}`}>
                {/* Main Setup Column */}
                <div className="flex-1 flex flex-col gap-3">
                  {/* Compact Greeting Banner */}
                  <div className={`rounded-2xl border p-3 flex items-center gap-3 ${dark ? 'bg-gradient-to-r from-sky-900/50 to-emerald-900/30 border-sky-800/60' : 'bg-gradient-to-r from-sky-50 to-emerald-50 border-sky-200'}`}>
                    <KofiStar mood={step === 4 && !topicUnavailable ? 'cheer' : 'idle'} size={isDesktop ? 56 : 46} reducedMotion={reducedMotion} />
                    <div className="min-w-0">
                      <p className={`text-[10px] font-extrabold uppercase tracking-wider ${dark ? 'text-sky-300' : 'text-sky-700'}`}>
                        Your Learning Space
                      </p>
                      <h2 className="text-base sm:text-xl font-black leading-tight truncate">
                        Small steps. <span className="text-sky-500">Big discoveries.</span>
                      </h2>
                    </div>
                  </div>

                  {/* Single-Card Setup Container */}
                  <div className={`rounded-2xl border-2 p-3.5 sm:p-5 shadow-lg flex-1 flex flex-col ${cardBg}`}>
                    {/* Single-Row Card Header */}
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-2">
                        {step > 1 && (
                          <button
                            onClick={() => { playPop(); setStep(step - 1); }}
                            className={`min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border-b-4 keycap-press cursor-pointer ${
                              dark ? 'bg-slate-800 border-slate-950 text-white' : 'bg-slate-100 border-slate-300 text-slate-800'
                            }`}
                            aria-label="Go back"
                          >
                            <ArrowLeft className="w-4 h-4" />
                          </button>
                        )}
                        {/* Step Dots */}
                        <div className="flex items-center gap-1.5">
                          {[1, 2, 3, 4].map((s) => (
                            <div
                              key={s}
                              className={`h-2.5 rounded-full transition-all ${
                                s === step ? 'w-7 bg-sky-500' : s < step ? 'w-2.5 bg-emerald-500' : dark ? 'w-2.5 bg-slate-700' : 'w-2.5 bg-slate-200'
                              }`}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label="Read it to me"
                          onClick={playPop}
                          className={`min-h-[44px] min-w-[44px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 border-b-4 keycap-press cursor-pointer ${
                            dark ? 'bg-slate-800 border-slate-950 text-sky-300' : 'bg-sky-50 border-sky-200 text-sky-700'
                          }`}
                        >
                          <Volume2 className="w-3.5 h-3.5 pointer-events-none" aria-hidden="true" />
                          <span className={isDesktop ? '' : 'hidden'}>Read it to me</span>
                        </button>
                        {!isDesktop && (
                          <button
                            type="button"
                            onClick={() => { playPop(); setDrawerOpen(true); }}
                            className={`min-h-[44px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border-b-4 keycap-press cursor-pointer ${
                              dark ? 'bg-slate-800 border-slate-950 text-amber-300' : 'bg-amber-50 border-amber-200 text-amber-800'
                            }`}
                          >
                            <Map className="w-3.5 h-3.5 pointer-events-none" aria-hidden="true" />
                            <span>My path</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* STEP 1: 2x2 Goal Grid */}
                    {step === 1 && (
                      <div className="flex-1 flex flex-col">
                        <h3 className="text-lg font-black mb-1">What do you want to do?</h3>
                        <p className={`text-xs mb-3 ${mutedText}`}>Pick one quick choice to start.</p>
                        <div className="grid grid-cols-2 gap-2.5">
                          {GOALS.map((g, i) => {
                            const Icon = g.icon;
                            const active = selectedGoal === g.id;
                            return (
                              <button
                                key={g.id}
                                onClick={() => handleGoalSelect(g.id)}
                                style={{ animationDelay: reducedMotion ? '0ms' : `${i * 40}ms` }}
                                className={`toy-in text-left p-3 rounded-2xl border-2 border-b-4 keycap-press flex flex-col gap-2 min-h-[112px] cursor-pointer ${
                                  active
                                    ? `${g.color} border-white/20 text-white shadow-md`
                                    : dark
                                    ? 'bg-[#0f1d35] border-slate-700 border-b-slate-950 hover:border-sky-500/70'
                                    : 'bg-slate-50 border-slate-200 border-b-slate-300 hover:border-sky-400'
                                }`}
                              >
                                <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${active ? 'bg-white/25 text-white' : g.lightBg}`}>
                                  <Icon className="w-5 h-5" />
                                </div>
                                <div>
                                  <div className="font-extrabold text-sm leading-tight">{g.title}</div>
                                  <div className={`text-[11px] mt-0.5 leading-tight ${active ? 'text-white/90' : mutedText}`}>{g.sub}</div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* STEP 2: Class Selector */}
                    {step === 2 && (
                      <div className="flex-1 flex flex-col">
                        <h3 className="text-lg font-black mb-1">Which class are you in?</h3>
                        <p className={`text-xs mb-3 ${mutedText}`}>Tap your class below.</p>
                        <div className="grid grid-cols-3 gap-2.5">
                          {CLASSES.map((cls, i) => {
                            const active = selectedClass === cls;
                            return (
                              <button
                                key={cls}
                                onClick={() => handleClassSelect(cls)}
                                style={{ animationDelay: reducedMotion ? '0ms' : `${i * 35}ms` }}
                                className={`toy-in min-h-[54px] px-2 rounded-2xl font-extrabold text-sm border-2 border-b-4 keycap-press cursor-pointer ${
                                  active
                                    ? 'bg-sky-500 border-sky-700 text-white shadow-md'
                                    : dark
                                    ? 'bg-[#0f1d35] border-slate-700 border-b-slate-950 text-slate-200 hover:border-sky-500'
                                    : 'bg-slate-50 border-slate-200 border-b-slate-300 text-slate-800 hover:border-sky-400'
                                }`}
                              >
                                {cls}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* STEP 3: Subject Grid */}
                    {step === 3 && (
                      <div className="flex-1 flex flex-col">
                        <h3 className="text-lg font-black mb-1">Which subject do you want?</h3>
                        <p className={`text-xs mb-3 ${mutedText}`}>{selectedClass} · Pick a subject</p>
                        <div className="grid grid-cols-2 gap-2">
                          {SUBJECTS.map((subj, i) => {
                            const Icon = subj.icon;
                            const active = selectedSubject === subj.id;
                            return (
                              <button
                                key={subj.id}
                                onClick={() => handleSubjectSelect(subj.id)}
                                style={{ animationDelay: reducedMotion ? '0ms' : `${i * 35}ms` }}
                                className={`toy-in min-h-[52px] px-2.5 py-2 rounded-2xl border-2 border-b-4 keycap-press flex items-center gap-2.5 text-left cursor-pointer ${
                                  active
                                    ? 'bg-sky-500/20 border-sky-500 border-b-sky-700'
                                    : dark
                                    ? 'bg-[#0f1d35] border-slate-700 border-b-slate-950 hover:border-sky-500'
                                    : 'bg-slate-50 border-slate-200 border-b-slate-300 hover:border-sky-400'
                                }`}
                              >
                                <div className={`w-9 h-9 rounded-xl ${subj.badge} text-white flex items-center justify-center shrink-0`}>
                                  <Icon className="w-4 h-4" />
                                </div>
                                <span className="font-extrabold text-xs leading-tight">{subj.name}</span>
                              </button>
                            );
                          })}
                        </div>
                        <button
                          onClick={() => { playPop(); setStep(4); }}
                          className={`mt-2.5 min-h-[44px] w-full rounded-xl border-2 border-dashed text-xs font-bold cursor-pointer ${
                            dark ? 'border-slate-600 text-slate-300 hover:bg-slate-800' : 'border-slate-300 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          Can&apos;t find it? Type your own.
                        </button>
                      </div>
                    )}

                    {/* STEP 4: Topic Search + Friendly Empty State + Familiarity */}
                    {step === 4 && (
                      <div className="flex-1 flex flex-col gap-2.5">
                        <div>
                          <h3 className="text-lg font-black leading-tight">Pick a topic</h3>
                          <p className={`text-xs ${mutedText}`}>Try searching &quot;Irrational&quot; to see the friendly fallback!</p>
                        </div>

                        <div className="relative">
                          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={topicQuery}
                            onChange={(e) => setTopicQuery(e.target.value)}
                            placeholder="Search a topic (e.g. CPU, Fractions, Irrational)"
                            className={`w-full min-h-[44px] pl-9 pr-9 rounded-xl border-2 text-sm font-semibold focus:outline-none focus:border-sky-500 ${
                              dark ? 'bg-[#0b1628] border-slate-700 text-white placeholder-slate-500' : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400'
                            }`}
                          />
                          {topicQuery && (
                            <button
                              onClick={() => setTopicQuery('')}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        {topicUnavailable ? (
                          <div className={`rounded-2xl border-2 p-3.5 text-center toy-in ${dark ? 'bg-amber-500/10 border-amber-500/40' : 'bg-amber-50 border-amber-300'}`}>
                            <p className="text-xs font-bold leading-snug mb-2.5">
                              We didn&apos;t spot &quot;{topicQuery}&quot; in {selectedClass} yet, and that&apos;s totally okay — you can still learn it!
                            </p>
                            <button
                              onClick={() => { playPop(); setScreen('lesson'); }}
                              className="min-h-[44px] w-full rounded-xl bg-emerald-500 border-b-4 border-emerald-700 text-white font-black text-sm keycap-press inline-flex items-center justify-center gap-2 cursor-pointer"
                            >
                              <span>Continue</span>
                              <ArrowRight className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-1.5 max-h-[120px] overflow-y-auto no-scrollbar">
                            {filteredTopics.slice(0, 3).map((t) => (
                              <button
                                key={t.id}
                                onClick={() => { playPop(); setSelectedTopic(t.title); }}
                                className={`w-full min-h-[44px] px-3 py-2 rounded-xl border text-left text-xs font-bold flex items-center justify-between cursor-pointer ${
                                  selectedTopic === t.title
                                    ? 'bg-sky-500/20 border-sky-500 text-sky-400'
                                    : subtleBg
                                }`}
                              >
                                <span className="truncate pr-2">{t.title}</span>
                                <ChevronRight className="w-4 h-4 shrink-0" />
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Familiarity Quick Choices */}
                        <div>
                          <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">How familiar are you?</p>
                          <div className="grid grid-cols-2 gap-1.5">
                            {FAMILIARITY.map((f) => (
                              <button
                                key={f.id}
                                onClick={() => { playPop(); setFamiliarity(f.id); }}
                                className={`min-h-[44px] px-2.5 py-1.5 rounded-xl border-2 text-left text-xs font-bold cursor-pointer ${
                                  familiarity === f.id
                                    ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400'
                                    : subtleBg
                                }`}
                              >
                                {f.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="mt-auto pt-1 flex gap-2">
                          <button
                            onClick={() => { playPop(); setScreen('lesson'); }}
                            className="flex-1 min-h-[46px] rounded-xl bg-sky-500 border-b-4 border-sky-700 text-white font-black text-sm keycap-press cursor-pointer"
                          >
                            Listen &amp; learn
                          </button>
                          <button
                            onClick={() => { playPop(); resetQuiz(); setScreen('quiz'); }}
                            className="flex-1 min-h-[46px] rounded-xl bg-emerald-500 border-b-4 border-emerald-700 text-white font-black text-sm keycap-press cursor-pointer"
                          >
                            Start quiz
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Desktop Right Sidebar: "Your learning path" */}
                {isDesktop && (
                  <aside className={`w-[280px] shrink-0 rounded-2xl border-2 p-4 shadow-lg ${cardBg}`}>
                    <div className="flex items-center gap-2 mb-3">
                      <Map className="w-5 h-5 text-sky-400" />
                      <h3 className="font-black text-base">Your learning path</h3>
                    </div>
                    <div className="space-y-2.5">
                      {learningPathSteps.map((st, idx) => (
                        <div
                          key={st.label}
                          className={`p-3 rounded-xl border flex items-center justify-between ${
                            st.active
                              ? dark ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300' : 'bg-emerald-50 border-emerald-400 text-emerald-800'
                              : subtleBg
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <span className={`w-6 h-6 rounded-full text-xs font-black flex items-center justify-center ${
                              st.done ? 'bg-emerald-500 text-white' : st.active ? 'bg-sky-500 text-white' : 'bg-slate-700 text-slate-300'
                            }`}>
                              {st.done ? '✓' : idx + 1}
                            </span>
                            <span className="text-xs font-bold">{st.label}</span>
                          </div>
                          {st.active && <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-emerald-500 text-white">Here</span>}
                        </div>
                      ))}
                    </div>
                  </aside>
                )}

                {/* Mobile Slide-Over Drawer for "My path" */}
                {!isDesktop && drawerOpen && (
                  <div className="absolute inset-0 z-40 bg-black/60 flex justify-end">
                    <div className={`w-[80%] h-full p-4 flex flex-col border-l shadow-2xl ${cardBg}`}>
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="font-black text-base">Your learning path</h3>
                        <button
                          onClick={() => setDrawerOpen(false)}
                          className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-800 text-white flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>
                      <div className="space-y-2.5">
                        {learningPathSteps.map((st, idx) => (
                          <div key={st.label} className={`p-3 rounded-xl border flex items-center justify-between ${st.active ? 'border-emerald-500 bg-emerald-500/10' : subtleBg}`}>
                            <span className="text-xs font-bold">{idx + 1}. {st.label}</span>
                            {st.active && <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-emerald-500 text-white">You&apos;re here</span>}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* =====================================================
                SCREEN 2: ACTIVE QUIZ & CELEBRATION
                ===================================================== */}
            {screen === 'quiz' && (
              <div className={`flex-1 flex flex-col justify-center ${isDesktop ? 'max-w-[720px] mx-auto w-full' : 'w-full'}`}>
                {!quizDone ? (
                  <div className={`rounded-2xl border-2 p-4 sm:p-6 shadow-lg flex flex-col gap-3.5 ${cardBg}`}>
                    {/* Progress + Mascot */}
                    <div className="flex items-center gap-3">
                      <KofiStar
                        mood={isCorrect === true ? 'cheer' : isCorrect === false ? 'encourage' : 'idle'}
                        size={48}
                        reducedMotion={reducedMotion}
                      />
                      <div className="flex-1">
                        <div className="flex items-center justify-between text-xs font-bold mb-1">
                          <span className="text-sky-400">{currentQ.subject}</span>
                          <span className={mutedText}>Question {qIndex + 1} of {QUIZ_QUESTIONS.length}</span>
                        </div>
                        <div className={`w-full h-3 rounded-full overflow-hidden ${dark ? 'bg-slate-800' : 'bg-slate-200'}`}>
                          <div
                            className="h-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-300"
                            style={{ width: `${((qIndex + (selectedOpt ? 1 : 0)) / QUIZ_QUESTIONS.length) * 100}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <h2 className="text-base sm:text-xl font-black leading-snug">{currentQ.question}</h2>

                    {/* 3D Keycap Options */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {currentQ.options.map((opt, idx) => {
                        const isPicked = selectedOpt === opt.id;
                        let style = dark
                          ? 'bg-[#0f1d35] border-slate-700 border-b-slate-950 text-slate-100 hover:border-sky-500'
                          : 'bg-slate-50 border-slate-200 border-b-slate-300 text-slate-800 hover:border-sky-400';

                        if (selectedOpt !== null) {
                          if (opt.correct) {
                            style = 'bg-emerald-500 border-emerald-700 text-white';
                          } else if (isPicked && !opt.correct) {
                            style = 'bg-rose-500 border-rose-700 text-white';
                          }
                        }

                        return (
                          <button
                            key={opt.id}
                            onClick={() => handleAnswer(opt)}
                            style={{ animationDelay: reducedMotion ? '0ms' : `${idx * 40}ms` }}
                            className={`toy-in min-h-[54px] px-3.5 py-2.5 rounded-2xl border-2 border-b-4 keycap-press text-left font-bold text-sm flex items-center gap-2.5 cursor-pointer ${style}`}
                          >
                            <span className="w-7 h-7 rounded-lg bg-black/15 flex items-center justify-center text-xs font-black uppercase shrink-0">
                              {opt.id}
                            </span>
                            <span>{opt.text}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Encouraging Feedback Banner */}
                    {selectedOpt !== null && (
                      <div className={`rounded-2xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 toy-in ${
                        isCorrect
                          ? dark ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-200' : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                          : dark ? 'bg-amber-500/15 border-amber-500/50 text-amber-200' : 'bg-amber-50 border-amber-300 text-amber-900'
                      }`}>
                        <p className="text-xs font-bold leading-snug">
                          {isCorrect ? currentQ.praise : currentQ.hint}
                        </p>
                        <button
                          onClick={handleNextQuestion}
                          className="min-h-[44px] px-4 rounded-xl bg-sky-500 border-b-4 border-sky-700 text-white font-black text-sm keycap-press shrink-0 cursor-pointer"
                        >
                          {qIndex + 1 === QUIZ_QUESTIONS.length ? 'See results →' : 'Next →'}
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  /* CELEBRATION SCREEN */
                  <div className={`relative rounded-2xl border-2 p-6 text-center shadow-xl overflow-hidden flex flex-col items-center gap-3 toy-in ${cardBg}`}>
                    {/* Lightweight SVG Confetti Burst */}
                    {!reducedMotion && (
                      <svg viewBox="0 0 300 80" className="w-full h-14 -mt-4 pointer-events-none">
                        <circle cx="40" cy="24" r="5" fill="#fbbf24" className="animate-bounce" />
                        <rect x="90" y="14" width="8" height="8" rx="2" fill="#38bdf8" className="animate-ping" />
                        <circle cx="150" cy="18" r="6" fill="#10b981" className="animate-bounce" />
                        <rect x="210" y="20" width="8" height="8" rx="2" fill="#f472b6" className="animate-pulse" />
                        <circle cx="260" cy="30" r="5" fill="#a78bfa" className="animate-bounce" />
                      </svg>
                    )}

                    <KofiStar mood="cheer" size={88} reducedMotion={reducedMotion} />

                    <h2 className="text-2xl font-black">
                      {score === QUIZ_QUESTIONS.length ? 'Clean sweep! Awesome!' : 'Great effort! Keep going!'}
                    </h2>

                    <div className="flex items-center gap-3 my-1">
                      <div className={`px-4 py-2.5 rounded-2xl border ${subtleBg}`}>
                        <div className="text-xl font-black text-emerald-500">{score}/{QUIZ_QUESTIONS.length}</div>
                        <div className={`text-[10px] font-bold uppercase ${mutedText}`}>Score</div>
                      </div>
                      <div className={`px-4 py-2.5 rounded-2xl border ${subtleBg}`}>
                        <div className="text-xl font-black text-sky-500">{accuracyPct}%</div>
                        <div className={`text-[10px] font-bold uppercase ${mutedText}`}>Readiness</div>
                      </div>
                    </div>

                    <div className="w-full max-w-sm flex flex-col sm:flex-row gap-2.5 mt-2">
                      <button
                        onClick={resetQuiz}
                        className="flex-1 min-h-[46px] rounded-xl bg-emerald-500 border-b-4 border-emerald-700 text-white font-black text-sm keycap-press inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>Try another quiz</span>
                      </button>
                      <button
                        onClick={() => { playPop(); setScreen('setup'); setStep(1); }}
                        className={`flex-1 min-h-[46px] rounded-xl border-b-4 font-black text-sm keycap-press cursor-pointer ${
                          dark ? 'bg-slate-800 border-slate-950 text-white' : 'bg-slate-200 border-slate-400 text-slate-800'
                        }`}
                      >
                        Back to setup
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* =====================================================
                SCREEN 3: STORY-BEAT LESSON + AI VOICE TUTOR DOCK
                ===================================================== */}
            {screen === 'lesson' && (
              <div className={`flex-1 flex flex-col justify-between gap-3 ${isDesktop ? 'max-w-[760px] mx-auto w-full' : 'w-full'}`}>
                <div className={`rounded-2xl border-2 p-4 sm:p-5 shadow-lg flex flex-col gap-3 ${cardBg}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-sky-500">
                        Basic 5 Computing · Inside the Computer
                      </span>
                      <h2 className="text-lg font-black leading-tight">{currentBeat.title}</h2>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {STORY_BEATS.map((b, i) => (
                        <div
                          key={b.id}
                          className={`h-2.5 rounded-full transition-all ${
                            i === beatIdx ? 'w-6 bg-sky-500' : dark ? 'w-2.5 bg-slate-700' : 'w-2.5 bg-slate-300'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Animated SVG Story Diagram */}
                  <StoryDiagram beatId={currentBeat.id} dark={dark} reducedMotion={reducedMotion} />

                  {/* Bite-sized Story Text with Synchronized Read-Aloud Highlight */}
                  <div className={`rounded-xl p-3 text-sm leading-relaxed font-semibold ${subtleBg}`}>
                    {beatWords.map((word, idx) => (
                      <span
                        key={`${word}-${idx}`}
                        className={`inline-block mr-1 px-0.5 rounded transition-colors ${
                          highlightWordIdx === idx ? 'bg-amber-400 text-slate-950 font-black' : ''
                        }`}
                      >
                        {word}
                      </span>
                    ))}
                  </div>

                  <p className={`text-xs font-bold ${dark ? 'text-emerald-300' : 'text-emerald-700'}`}>
                    Tip: {currentBeat.tip}
                  </p>

                  {/* Prev / Next Beat Controls */}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      onClick={() => {
                        playPop();
                        setReadingAloud(false);
                        setBeatIdx((b) => Math.max(0, b - 1));
                      }}
                      disabled={beatIdx === 0}
                      className={`min-h-[44px] px-4 rounded-xl border-b-4 font-bold text-xs keycap-press inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 ${
                        dark ? 'bg-slate-800 border-slate-950 text-white' : 'bg-slate-100 border-slate-300 text-slate-800'
                      }`}
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Previous</span>
                    </button>

                    <button
                      onClick={() => {
                        playPop();
                        setReadingAloud(!readingAloud);
                      }}
                      className="min-h-[44px] px-3 rounded-xl bg-amber-500 border-b-4 border-amber-700 text-slate-950 font-black text-xs keycap-press inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {readingAloud ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                      <span>{readingAloud ? 'Stop' : 'Read along'}</span>
                    </button>

                    <button
                      onClick={() => {
                        playPop();
                        setReadingAloud(false);
                        if (beatIdx + 1 < STORY_BEATS.length) {
                          setBeatIdx(beatIdx + 1);
                        } else {
                          resetQuiz();
                          setScreen('quiz');
                        }
                      }}
                      className="min-h-[44px] px-4 rounded-xl bg-emerald-500 border-b-4 border-emerald-700 text-white font-black text-xs keycap-press inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>{beatIdx + 1 < STORY_BEATS.length ? 'Next beat' : 'Take quiz'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Inline AI Tutor Chat Bubble (when Chat toggled) */}
                {chatOpen && (
                  <div className={`rounded-2xl border-2 p-3 flex flex-col gap-2 toy-in ${cardBg}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2">
                        <KofiStar mood="idle" size={32} reducedMotion={reducedMotion} />
                        <p className="text-xs font-semibold leading-snug pt-1">{chatReply}</p>
                      </div>
                      <button onClick={() => setChatOpen(false)} className="text-slate-400 hover:text-slate-200 cursor-pointer">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!chatInput.trim()) return;
                        playPop();
                        setChatReply(`Great question about "${chatInput.trim()}"! Think of the CPU as the brain, RAM as your desk, and Storage as your school backpack.`);
                        setChatInput('');
                      }}
                      className="flex gap-1.5"
                    >
                      <input
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        placeholder="Ask AI Tutor a question..."
                        className={`flex-1 min-h-[44px] px-3 rounded-xl border text-xs font-semibold focus:outline-none focus:border-sky-500 ${
                          dark ? 'bg-[#0b1628] border-slate-700 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                        }`}
                      />
                      <button
                        type="submit"
                        className="min-w-[44px] min-h-[44px] rounded-xl bg-sky-500 border-b-4 border-sky-700 text-white flex items-center justify-center keycap-press cursor-pointer"
                        aria-label="Send"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </form>
                  </div>
                )}

                {/* CLEANLY DOCKED AI VOICE TUTOR BAR (>= 44x44px touch targets) */}
                <div className={`rounded-2xl border-2 p-2 shadow-lg flex flex-col gap-1.5 ${dark ? 'bg-[#0d1d36] border-sky-800/80' : 'bg-white border-sky-200'}`}>
                  {isRecording && (
                    <div className="px-2 py-1 rounded-lg bg-rose-500/15 text-rose-400 text-[11px] font-bold flex items-center justify-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
                      <span>Listening... tap Record to stop</span>
                    </div>
                  )}
                  <div className="grid grid-cols-4 gap-1.5">
                    <button
                      onClick={() => { playPop(); setIsRecording(!isRecording); }}
                      className={`min-h-[48px] rounded-xl border-b-4 keycap-press flex flex-col items-center justify-center gap-0.5 text-[10px] font-black cursor-pointer ${
                        isRecording
                          ? 'bg-rose-500 border-rose-700 text-white'
                          : dark ? 'bg-slate-800 border-slate-950 text-slate-200' : 'bg-slate-100 border-slate-300 text-slate-800'
                      }`}
                    >
                      {isRecording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-rose-400" />}
                      <span>Record</span>
                    </button>

                    <button
                      onClick={() => { playPop(); setReadingAloud(!readingAloud); }}
                      className={`min-h-[48px] rounded-xl border-b-4 keycap-press flex flex-col items-center justify-center gap-0.5 text-[10px] font-black cursor-pointer ${
                        readingAloud
                          ? 'bg-sky-500 border-sky-700 text-white'
                          : dark ? 'bg-slate-800 border-slate-950 text-slate-200' : 'bg-slate-100 border-slate-300 text-slate-800'
                      }`}
                    >
                      <Volume2 className="w-4 h-4 text-sky-400" />
                      <span className="leading-none">Read</span>
                    </button>

                    <button
                      onClick={() => { playPop(); setVoiceMode(!voiceMode); }}
                      className={`min-h-[48px] rounded-xl border-b-4 keycap-press flex flex-col items-center justify-center gap-0.5 text-[10px] font-black cursor-pointer ${
                        voiceMode
                          ? dark ? 'bg-emerald-500/20 border-emerald-700 text-emerald-300' : 'bg-emerald-50 border-emerald-300 text-emerald-800'
                          : dark ? 'bg-slate-800 border-slate-950 text-slate-400' : 'bg-slate-100 border-slate-300 text-slate-500'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Voice</span>
                    </button>

                    <button
                      onClick={() => { playPop(); setChatOpen(!chatOpen); }}
                      className={`min-h-[48px] rounded-xl border-b-4 keycap-press flex flex-col items-center justify-center gap-0.5 text-[10px] font-black cursor-pointer ${
                        chatOpen
                          ? 'bg-purple-500 border-purple-700 text-white'
                          : dark ? 'bg-slate-800 border-slate-950 text-slate-200' : 'bg-slate-100 border-slate-300 text-slate-800'
                      }`}
                    >
                      <MessageCircle className="w-4 h-4 text-purple-400" />
                      <span>Chat</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>

      {/* ==========================================
          DESIGN & ENGINEERING NOTES
          ========================================== */}
      <section className={`w-full max-w-[1280px] grid grid-cols-1 md:grid-cols-4 gap-3 text-xs ${dark ? 'text-slate-300' : 'text-slate-700'}`}>
        <div className={`border rounded-2xl p-3.5 ${dark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
          <h4 className={`font-black mb-1 ${dark ? 'text-sky-400' : 'text-[#036094]'}`}>Motion Choreography</h4>
          <p className={`leading-relaxed ${dark ? 'text-slate-400' : 'text-slate-600'}`}>
            Staggered toy-block entrances (<code className={dark ? 'text-slate-200' : 'text-slate-900 bg-slate-100 px-1 rounded'}>35ms–40ms</code>), floating/blinking Kofi Star SVG, and tactile 3D keycap compression (<code className={dark ? 'text-slate-200' : 'text-slate-900 bg-slate-100 px-1 rounded'}>border-b-4 → border-b-2</code>). Respects the Reduced Motion toggle.
          </p>
        </div>
        <div className={`border rounded-2xl p-3.5 ${dark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
          <h4 className={`font-black mb-1 ${dark ? 'text-emerald-400' : 'text-emerald-700'}`}>Web Audio Sound Triggers</h4>
          <p className={`leading-relaxed ${dark ? 'text-slate-400' : 'text-slate-600'}`}>
            Zero external audio downloads (ideal for 3G/4G). Uses Web Audio API for tap pops, ascending streak chimes (<code className={dark ? 'text-slate-200' : 'text-slate-900 bg-slate-100 px-1 rounded'}>C5→D5→E5→G5→C6</code>), gentle boops on mistakes, and a completion fanfare.
          </p>
        </div>
        <div className={`border rounded-2xl p-3.5 ${dark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
          <h4 className={`font-black mb-1 ${dark ? 'text-amber-400' : 'text-amber-700'}`}>Touch Targets (≥ 44×44px)</h4>
          <p className={`leading-relaxed ${dark ? 'text-slate-400' : 'text-slate-600'}`}>
            Every goal tile, class button, quiz option, Back button, and AI Tutor dock control (<code className={dark ? 'text-slate-200' : 'text-slate-900 bg-slate-100 px-1 rounded'}>Record</code>, <code className={dark ? 'text-slate-200' : 'text-slate-900 bg-slate-100 px-1 rounded'}>Read</code>, <code className={dark ? 'text-slate-200' : 'text-slate-900 bg-slate-100 px-1 rounded'}>Voice</code>, <code className={dark ? 'text-slate-200' : 'text-slate-900 bg-slate-100 px-1 rounded'}>Chat</code>) enforces a minimum height of <code className={dark ? 'text-slate-200' : 'text-slate-900 bg-slate-100 px-1 rounded'}>44px–54px</code>.
          </p>
        </div>
        <div className={`border rounded-2xl p-3.5 ${dark ? 'bg-slate-900/90 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
          <h4 className={`font-black mb-1 ${dark ? 'text-purple-400' : 'text-indigo-700'}`}>Minimized Scrolling</h4>
          <p className={`leading-relaxed ${dark ? 'text-slate-400' : 'text-slate-600'}`}>
            On <code className={dark ? 'text-slate-200' : 'text-slate-900 bg-slate-100 px-1 rounded'}>375×667</code> mobile, the greeting banner is compact, the learning path moves into a slide-over drawer, and the 2×2 goal grid fits cleanly above the fold.
          </p>
        </div>
      </section>
    </div>
  );
}
