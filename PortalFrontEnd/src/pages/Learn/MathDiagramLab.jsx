import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Flag,
  FlaskConical,
  GitCompare,
  Layers,
  Loader2,
  Play,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { API_BASE_URL } from '../../api/config';
import { fetchCurriculumCatalog, fetchCurriculumTree } from '../../api/staff/lessons';
import { getGeometryDiagramAudit } from './geometryDiagramAudit';
import QuestionVisual from './QuestionVisual';
import { isValidQuestionVisual } from './questionVisual';
import MathContent from './MathContent';
import './MathDiagramLab.css';

const MATH_DIAGRAM_API = `${API_BASE_URL}/ai-coach/question-generator/public/math-diagrams/generate/`;
const PRODUCTION_API = `${API_BASE_URL}/ai-coach/question-generator/public/generate/`;

const TOPIC_PRESETS = [
  {
    id: 'b2-2d-3d',
    label: 'Basic 2: Identify 2D & 3D Shapes',
    topic: 'Identify 2D and 3D shapes and count faces, edges, and vertices',
    classLevel: 'Basic 2',
    diagramType: 'mensuration_shape',
  },
  {
    id: '2d-3d',
    label: '2D & 3D Shapes',
    topic: '2D and 3D shapes',
    classLevel: 'Basic 5',
    diagramType: 'mensuration_shape',
  },
  {
    id: 'mensuration',
    label: 'Area & Volume (Cuboids/Cylinders)',
    topic: 'Area and volume of cuboids and cylinders',
    classLevel: 'JHS 2',
    diagramType: 'mensuration_shape',
  },
  {
    id: 'pythagoras',
    label: "Pythagoras' Theorem",
    topic: "Pythagoras' theorem and right-angled triangles",
    classLevel: 'JHS 2',
    diagramType: 'triangle_diagram',
  },
  {
    id: 'angles',
    label: 'Parallel Lines & Angles',
    topic: 'Angles on parallel lines and transversals',
    classLevel: 'JHS 1',
    diagramType: 'angle_diagram',
  },
  {
    id: 'venn',
    label: 'Two-Set Venn Diagrams',
    topic: 'Two-set Venn diagrams and intersections',
    classLevel: 'JHS 1',
    diagramType: 'venn_diagram',
  },
  {
    id: 'gradient',
    label: 'Gradient of a Line',
    topic: 'Gradient of a straight line on a coordinate plane',
    classLevel: 'JHS 3',
    diagramType: 'coordinate_graph',
  },
  {
    id: 'trig-graphs',
    label: 'SHS 3: Trig Graphs (sin/cos/tan)',
    topic: 'Sketch basic trigonometric graphs sin, cos, tan and analyse amplitude, period, and asymptotes',
    classLevel: 'SHS 3',
    diagramType: 'function_graph',
  },
  {
    id: 'data-charts',
    label: 'Basic 6: Bar & Line Graphs',
    topic: 'Interpret and compare bar charts and line graphs from survey data',
    classLevel: 'Basic 6',
    diagramType: 'bar_chart',
  },
  {
    id: 'number-fractions',
    label: 'Basic 4: Shaded Fractions & Decimals',
    topic: 'Represent fractions, tenths, and hundredths using shaded grid models',
    classLevel: 'Basic 4',
    diagramType: 'shaded_grid',
  },
  {
    id: 'algebra-quadratics',
    label: 'SHS 3: Quadratic Graphs & Turning Points',
    topic: 'Solve quadratic equations graphically and find turning points and axis of symmetry',
    classLevel: 'SHS 3',
    diagramType: 'function_graph',
  },
];

const DIAGRAM_TYPES = [
  { value: 'any', label: 'Any math visual' },
  { value: 'function_graph', label: 'function_graph (trig / parabola)' },
  { value: 'mensuration_shape', label: 'mensuration_shape (2D/3D)' },
  { value: 'triangle_diagram', label: 'triangle_diagram' },
  { value: 'angle_diagram', label: 'angle_diagram' },
  { value: 'coordinate_graph', label: 'coordinate_graph' },
  { value: 'venn_diagram', label: 'venn_diagram' },
  { value: 'pie_chart', label: 'pie_chart' },
  { value: 'line_graph', label: 'line_graph' },
  { value: 'shaded_grid', label: 'shaded_grid' },
  { value: 'number_line', label: 'number_line' },
  { value: 'bar_chart', label: 'bar_chart' },
  { value: 'table', label: 'table' },
  { value: 'sequence', label: 'sequence' },
];

const VISUAL_TYPE_LABELS = {
  table: 'Table',
  bar_chart: 'Bar chart',
  pie_chart: 'Pie chart',
  line_graph: 'Line graph',
  coordinate_graph: 'Coord graph',
  function_graph: 'Function graph',
  mensuration_shape: '2D/3D shape',
  triangle_diagram: 'Triangle',
  angle_diagram: 'Angles',
  venn_diagram: 'Venn',
  shaded_grid: 'Shaded grid',
  number_line: 'Number line',
  sequence: 'Sequence',
};

const CLASS_LEVELS = [
  'Basic 1', 'Basic 2', 'Basic 3',
  'Basic 4', 'Basic 5', 'Basic 6',
  'JHS 1', 'JHS 2', 'JHS 3',
  'SHS 1', 'SHS 2', 'SHS 3',
];

const BLOOM_OPTIONS = [
  { value: 3, label: '3 — Apply' },
  { value: 4, label: '4 — Analyze' },
  { value: 5, label: '5 — Evaluate' },
  { value: 6, label: '6 — Create' },
];

const DIFFICULTY_OPTIONS = [
  { value: 'foundation', label: 'Foundation' },
  { value: 'core', label: 'Core' },
  { value: 'extended', label: 'Extended' },
];

const PROVIDER_OPTIONS = [
  { value: 'auto', label: 'auto (default failover)' },
  { value: 'openrouter', label: 'openrouter' },
  { value: 'gemini', label: 'gemini' },
  { value: 'groq', label: 'groq' },
  { value: 'nvidia', label: 'nvidia' },
];

function isMathSubject(subject) {
  return String(subject || '').toLowerCase().includes('math');
}

function getClassSortRank(levelName) {
  const normalized = String(levelName || '').trim().toLowerCase();
  const numMatch = normalized.match(/(\d+)/);
  const grade = numMatch ? Number(numMatch[1]) : 0;
  if (/^(?:kg|kindergarten)/.test(normalized)) return grade;
  if (/^(?:basic|primary|class|b\s*\d)/.test(normalized)) return 10 + grade;
  if (/^jhs/.test(normalized)) return 30 + grade;
  if (/^shs/.test(normalized)) return 40 + grade;
  return 90;
}

function getSubjectPriority(subjectName) {
  const normalized = String(subjectName || '').trim().toLowerCase();
  if (normalized === 'mathematics' || normalized === 'maths' || normalized === 'math') return 0;
  return 1;
}

function classKeyOf(cls) {
  return `${cls.subject}::${cls.level}`;
}

function getItemStatus(item) {
  if (item.raw_visual == null) {
    return { key: 'omitted', label: 'AI Omitted Visual', tone: 'danger' };
  }
  if (item.visual_status === 'invalid') {
    return { key: 'backend-rejected', label: 'Backend Rejected', tone: 'danger' };
  }
  const candidate = item.visual || item.raw_visual;
  if (isValidQuestionVisual(candidate)) {
    return { key: 'rendered', label: 'Rendered', tone: 'success' };
  }
  return { key: 'frontend-rejected', label: 'Frontend Rejected', tone: 'warning' };
}

function getLabIndicatorAudit(indicator) {
  if (typeof indicator?.needs_diagram === 'boolean') {
    return {
      needsDiagram: indicator.needs_diagram,
      reason: indicator.diagram_note || '',
      diagramTypes: Array.isArray(indicator.diagram_types) ? indicator.diagram_types : [],
    };
  }
  return getGeometryDiagramAudit(indicator);
}

const SMALL_TITLE_WORDS = new Set(['and', 'with', 'of', 'the', 'in', 'to', 'for', 'on']);

function getStrandBucket(strandName) {
  const name = String(strandName || '').trim();
  if (/calcul/i.test(name)) return 'calculus';
  if (/data|stat|prob/i.test(name)) return 'data';
  if (/geometr|measur|trig/i.test(name)) return 'geometry';
  if (/algebr|pattern|relation/i.test(name)) return 'algebra';
  if (/number/i.test(name)) return 'number';
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'other';
}

function formatStrandLabel(strandName) {
  const raw = String(strandName || '').trim();
  if (!raw) return 'Strand';
  const collapsed = raw.replace(/\s+and\s+/gi, ' & ');
  return collapsed
    .toLowerCase()
    .split(/\s+/)
    .map((word, idx) => {
      if (word === '&') return '&';
      if (idx > 0 && SMALL_TITLE_WORDS.has(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

function extractStrandData(tree, cls) {
  const rawStrands = Array.isArray(tree?.strands) ? tree.strands : [];
  const strands = [];
  const allGroups = [];
  let totalCount = 0;
  let diagramCount = 0;
  let noDiagramCount = 0;

  for (const strand of rawStrands) {
    const groups = [];
    let strandTotal = 0;
    let strandDiagram = 0;
    let strandNoDiagram = 0;
    const strandLabel = formatStrandLabel(strand.name);
    const bucket = getStrandBucket(strand.name);

    for (const sub of strand.sub_strands || []) {
      for (const cs of sub.content_standards || []) {
        const indicators = (cs.indicators || []).map((ind) => {
          const item = {
            id: ind.id,
            code: ind.code,
            description: ind.description,
            strand: strand.name,
            strand_label: strandLabel,
            strand_code: strand.code,
            sub_strand: sub.name,
            sub_strand_code: sub.code,
            standard: cs.code,
            standard_description: cs.description,
            level: cls.level,
            subject: cls.subject,
            needs_diagram: ind.needs_diagram ?? null,
            diagram_types: Array.isArray(ind.diagram_types) ? ind.diagram_types : [],
            allow_diagram_labels: ind.allow_diagram_labels ?? null,
            diagram_note: ind.diagram_note || '',
          };
          strandTotal += 1;
          if (getLabIndicatorAudit(item).needsDiagram) {
            strandDiagram += 1;
          } else {
            strandNoDiagram += 1;
          }
          return item;
        });

        const group = {
          key: `${strand.id ?? strand.code ?? strand.name}-${sub.id ?? sub.code}-${cs.id ?? cs.code}`,
          strandName: strand.name,
          strandLabel,
          strandCode: strand.code,
          strandBucket: bucket,
          subStrandCode: sub.code,
          subStrandName: sub.name,
          standardId: cs.id,
          standardCode: cs.code,
          standardDescription: cs.description,
          indicators,
        };
        groups.push(group);
        allGroups.push(group);
      }
    }

    totalCount += strandTotal;
    diagramCount += strandDiagram;
    noDiagramCount += strandNoDiagram;
    strands.push({
      key: String(strand.id ?? strand.code ?? strand.name),
      bucket,
      name: strand.name,
      label: strandLabel,
      code: strand.code,
      groups,
      totalCount: strandTotal,
      diagramCount: strandDiagram,
      noDiagramCount: strandNoDiagram,
    });
  }

  return {
    strands,
    allGroups,
    totals: { totalCount, diagramCount, noDiagramCount },
  };
}

function renderVisualTypePills(indicator, audit) {
  if (!audit?.needsDiagram) return null;
  const types = Array.isArray(audit.diagramTypes) ? audit.diagramTypes : [];
  const isUnlabeled = indicator?.allow_diagram_labels === false;
  if (types.length === 0 && !isUnlabeled) return null;
  return (
    <div className="mdl-type-pills" aria-label="Expected visual types">
      {types.map((type) => (
        <span
          key={type}
          className={`mdl-type-pill${type === 'table' ? ' mdl-type-pill--table' : ''}`}
        >
          {VISUAL_TYPE_LABELS[type] || type}
        </span>
      ))}
      {isUnlabeled && (
        <span className="mdl-type-pill mdl-type-pill--unlabeled">Unlabeled</span>
      )}
    </div>
  );
}

export default function MathDiagramLab() {
  const [sourceMode, setSourceMode] = useState('classes'); // 'classes' | 'preset'
  const [topic, setTopic] = useState(TOPIC_PRESETS[0].topic);
  const [classLevel, setClassLevel] = useState(TOPIC_PRESETS[0].classLevel);
  const [diagramType, setDiagramType] = useState('any');
  const [quantity, setQuantity] = useState(5);
  const [difficulty, setDifficulty] = useState('core');
  const [bloomLevel, setBloomLevel] = useState(3);
  const [providerOverride, setProviderOverride] = useState('auto');

  const [mathClasses, setMathClasses] = useState([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [selectedClassKey, setSelectedClassKey] = useState('');

  const [treeCache, setTreeCache] = useState({});
  const [treeLoadingKey, setTreeLoadingKey] = useState('');
  const [treeError, setTreeError] = useState('');
  const [selectedStrandBucket, setSelectedStrandBucket] = useState('all');
  const [diagramFilter, setDiagramFilter] = useState('all'); // 'all' | 'diagram' | 'no-diagram'

  const [selectedIndicator, setSelectedIndicator] = useState(null);
  const [testedResults, setTestedResults] = useState({}); // indicatorId -> { rendered, total, policyMode, classKey }

  const [labLoading, setLabLoading] = useState(false);
  const [labError, setLabError] = useState('');
  const [labResponse, setLabResponse] = useState(null);
  const [lastTestedLabel, setLastTestedLabel] = useState('');

  const [prodLoading, setProdLoading] = useState(false);
  const [prodError, setProdError] = useState('');
  const [prodComparison, setProdComparison] = useState(null);

  const [copied, setCopied] = useState(false);
  const resultsRef = useRef(null);

  // Load all seeded Mathematics classes from catalog.
  useEffect(() => {
    let cancelled = false;
    setCatalogLoading(true);
    setCatalogError('');
    fetchCurriculumCatalog()
      .then((catalog) => {
        if (cancelled) return;
        const pairs = Array.isArray(catalog?.pairs) ? catalog.pairs : [];
        const seen = new Set();
        const classes = [];
        for (const pair of pairs) {
          if (!isMathSubject(pair.subject) || !pair.level) continue;
          const key = classKeyOf(pair);
          if (seen.has(key)) continue;
          seen.add(key);
          classes.push({
            key,
            level: pair.level,
            subject: pair.subject,
            indicatorsCount: pair.indicators_count || 0,
          });
        }
        classes.sort((a, b) => {
          const rankDiff = getClassSortRank(a.level) - getClassSortRank(b.level);
          if (rankDiff !== 0) return rankDiff;
          const levelDiff = a.level.localeCompare(b.level, undefined, { numeric: true });
          if (levelDiff !== 0) return levelDiff;
          const subjDiff = getSubjectPriority(a.subject) - getSubjectPriority(b.subject);
          if (subjDiff !== 0) return subjDiff;
          return a.subject.localeCompare(b.subject);
        });
        setMathClasses(classes);
        if (classes.length > 0) {
          const basic1 = classes.find(
            (c) => c.level.toLowerCase() === 'basic 1' && getSubjectPriority(c.subject) === 0
          );
          setSelectedClassKey((basic1 || classes[0]).key);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setCatalogError(err.message || 'Could not load Mathematics classes.');
      })
      .finally(() => {
        if (!cancelled) setCatalogLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedClass = useMemo(
    () => mathClasses.find((c) => c.key === selectedClassKey) || null,
    [mathClasses, selectedClassKey]
  );

  // Fetch and cache the curriculum tree when a class is selected.
  useEffect(() => {
    if (!selectedClass) return undefined;
    if (treeCache[selectedClass.key]) {
      setTreeError('');
      return undefined;
    }
    let cancelled = false;
    setTreeLoadingKey(selectedClass.key);
    setTreeError('');
    fetchCurriculumTree({ subject: selectedClass.subject, level: selectedClass.level })
      .then((data) => {
        if (cancelled) return;
        setTreeCache((prev) => ({ ...prev, [selectedClass.key]: data }));
      })
      .catch((err) => {
        if (cancelled) return;
        setTreeError(err.message || `Could not load curriculum for ${selectedClass.level}.`);
      })
      .finally(() => {
        if (!cancelled) {
          setTreeLoadingKey((current) => (current === selectedClass.key ? '' : current));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedClass, treeCache]);

  const activeTree = selectedClass ? treeCache[selectedClass.key] : null;
  const strandData = useMemo(() => {
    if (!activeTree || !selectedClass) {
      return {
        strands: [],
        allGroups: [],
        totals: { totalCount: 0, diagramCount: 0, noDiagramCount: 0 },
      };
    }
    return extractStrandData(activeTree, selectedClass);
  }, [activeTree, selectedClass]);

  const matchingStrands = useMemo(() => {
    if (selectedStrandBucket === 'all') return [];
    return strandData.strands.filter((s) => s.bucket === selectedStrandBucket);
  }, [strandData.strands, selectedStrandBucket]);

  const effectiveStrandBucket =
    selectedStrandBucket === 'all' || matchingStrands.length === 0
      ? 'all'
      : selectedStrandBucket;

  const contentStandards = useMemo(() => {
    if (effectiveStrandBucket === 'all') return strandData.allGroups;
    return matchingStrands.flatMap((s) => s.groups);
  }, [effectiveStrandBucket, strandData.allGroups, matchingStrands]);

  const activeStrandHeading =
    effectiveStrandBucket === 'all'
      ? 'All Strands'
      : matchingStrands.map((s) => s.label).join(' / ');

  const totalVisibleIndicators = useMemo(
    () => contentStandards.reduce((sum, group) => sum + group.indicators.length, 0),
    [contentStandards]
  );

  const auditCounts = useMemo(() => {
    let diagramNeeded = 0;
    let noDiagramNeeded = 0;
    for (const group of contentStandards) {
      for (const ind of group.indicators) {
        if (getLabIndicatorAudit(ind).needsDiagram) {
          diagramNeeded += 1;
        } else {
          noDiagramNeeded += 1;
        }
      }
    }
    return { total: diagramNeeded + noDiagramNeeded, diagramNeeded, noDiagramNeeded };
  }, [contentStandards]);

  const filteredContentStandards = useMemo(() => {
    if (diagramFilter === 'all') return contentStandards;
    return contentStandards
      .map((group) => ({
        ...group,
        indicators: group.indicators.filter((ind) => {
          const audit = getLabIndicatorAudit(ind);
          return diagramFilter === 'diagram' ? audit.needsDiagram : !audit.needsDiagram;
        }),
      }))
      .filter((group) => group.indicators.length > 0);
  }, [contentStandards, diagramFilter]);

  const selectedAudit = useMemo(
    () => (selectedIndicator ? getLabIndicatorAudit(selectedIndicator) : null),
    [selectedIndicator]
  );

  // Keep selected indicator aligned with the currently selected class and strand.
  useEffect(() => {
    if (sourceMode !== 'classes' || !selectedClass || !activeTree) return;
    const filteredList = filteredContentStandards.flatMap((g) => g.indicators);
    const pool = filteredList.length > 0 ? filteredList : contentStandards.flatMap((g) => g.indicators);
    setSelectedIndicator((prev) => {
      if (prev && pool.some((ind) => ind.id === prev.id)) return prev;
      return pool[0] || null;
    });
  }, [sourceMode, selectedClass, activeTree, contentStandards, filteredContentStandards]);

  const testedCountByClass = useMemo(() => {
    const counts = {};
    for (const entry of Object.values(testedResults)) {
      counts[entry.classKey] = (counts[entry.classKey] || 0) + 1;
    }
    return counts;
  }, [testedResults]);

  const handleSelectClass = useCallback((cls) => {
    setSourceMode('classes');
    setSelectedClassKey(cls.key);
    setSelectedIndicator(null);
    setLabError('');
    setProdError('');
    setProdComparison(null);
  }, []);

  function applyPreset(preset) {
    setSourceMode('preset');
    setTopic(preset.topic);
    setClassLevel(preset.classLevel);
    setDiagramType(preset.diagramType);
    setLabError('');
  }

  const handleGenerateLab = useCallback(
    async (indicatorOverride = null) => {
      const targetIndicator = indicatorOverride || selectedIndicator;
      setLabLoading(true);
      setLabError('');
      setLabResponse(null);
      setCopied(false);

      try {
        const payload = {
          quantity: Number(quantity),
          difficulty_level: difficulty,
          bloom_level: Number(bloomLevel),
          diagram_type: diagramType,
          provider_override: providerOverride,
        };

        if (sourceMode === 'classes' || indicatorOverride) {
          if (!targetIndicator) {
            throw new Error('Select a Mathematics curriculum indicator first.');
          }
          payload.indicator = targetIndicator.id;
          setLastTestedLabel(`${targetIndicator.level} · ${targetIndicator.code}`);
        } else {
          const trimmed = topic.trim();
          if (trimmed.length < 3) {
            throw new Error('Enter a topic with at least 3 characters.');
          }
          payload.topic = trimmed;
          payload.class_level = classLevel;
          setLastTestedLabel(`${classLevel} · ${trimmed}`);
        }

        const res = await fetch(MATH_DIAGRAM_API, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const msg =
            data.error ||
            data.detail ||
            Object.values(data).flat().join(' ') ||
            `Request failed (${res.status}).`;
          throw new Error(msg);
        }
        setLabResponse(data);

        if (targetIndicator && (sourceMode === 'classes' || indicatorOverride)) {
          const items = Array.isArray(data.diagnostics?.raw_items) ? data.diagnostics.raw_items : [];
          const rendered = items.filter(
            (item) =>
              item.visual_status === 'valid' &&
              isValidQuestionVisual(item.visual || item.raw_visual)
          ).length;
          const clsKey = selectedClass?.key || `${targetIndicator.subject}::${targetIndicator.level}`;
          setTestedResults((prev) => ({
            ...prev,
            [targetIndicator.id]: {
              rendered,
              total: items.length,
              policyMode: data.diagnostics?.labeling_policy?.mode || '',
              classKey: clsKey,
            },
          }));
        }

        window.requestAnimationFrame(() => {
          resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      } catch (err) {
        setLabError(err.message || 'Failed to generate math diagram questions.');
      } finally {
        setLabLoading(false);
      }
    },
    [
      selectedIndicator,
      quantity,
      difficulty,
      bloomLevel,
      diagramType,
      providerOverride,
      sourceMode,
      topic,
      classLevel,
      selectedClass,
    ]
  );

  async function handleCompareProduction() {
    if (!selectedIndicator) return;
    setProdLoading(true);
    setProdError('');
    setProdComparison(null);

    const startedAt = performance.now();
    try {
      const payload = {
        indicator: selectedIndicator.id,
        quantity: Number(quantity),
        bloom_level: Number(bloomLevel),
        bloom_levels: [Number(bloomLevel)],
        difficulty_level: difficulty,
        question_format: 'multiple_choice',
        visual_mode: 'more',
        learner_visuals: true,
      };
      const res = await fetch(PRODUCTION_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      const durationMs = Math.round(performance.now() - startedAt);
      if (!res.ok) {
        throw new Error(
          data.error || data.detail || `Production endpoint failed (${res.status}).`
        );
      }
      const questions = Array.isArray(data.questions) ? data.questions : [];
      const withVisual = questions.filter((q) => q && q.visual != null);
      const renderedCount = withVisual.filter((q) => isValidQuestionVisual(q.visual)).length;
      setProdComparison({
        provider: data.provider || 'unknown',
        durationMs,
        returnedCount: questions.length,
        withVisualCount: withVisual.length,
        renderedCount,
      });
    } catch (err) {
      setProdError(err.message || 'Failed to compare with production endpoint.');
    } finally {
      setProdLoading(false);
    }
  }

  async function handleCopyDiagnostics() {
    if (!labResponse?.diagnostics) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(labResponse, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API may be unavailable in restricted contexts.
    }
  }

  const diagnostics = labResponse?.diagnostics || null;
  const rawItems = Array.isArray(diagnostics?.raw_items) ? diagnostics.raw_items : [];
  const frontendRenderedCount = rawItems.filter(
    (item) => item.visual_status === 'valid' && isValidQuestionVisual(item.visual || item.raw_visual)
  ).length;
  const isTreeLoading = Boolean(selectedClass && treeLoadingKey === selectedClass.key);

  return (
    <section className="learn-page mdl-page" aria-labelledby="mdl-title">
      <header className="mdl-header">
        <div className="mdl-header-row">
          <div className="mdl-header-copy">
            <div className="mdl-badge">
              <FlaskConical size={15} aria-hidden="true" />
              <span>Tentative Diagnostic Lab · Mathematics Only</span>
            </div>
            <h1 id="mdl-title">Math Diagram Lab</h1>
            <p>
              Select any class on the left to inspect every Mathematics strand (Number, Algebra,
              Geometry &amp; Measurement, Data, and Calculus), audit visual-type tags, and test
              diagram generation and labeling policy indicator by indicator.
            </p>
          </div>
          <div className="mdl-tabs" role="tablist" aria-label="Question source">
            <button
              type="button"
              role="tab"
              aria-selected={sourceMode === 'classes'}
              className={`mdl-tab${sourceMode === 'classes' ? ' is-active' : ''}`}
              onClick={() => setSourceMode('classes')}
            >
              Classes &amp; Indicators
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sourceMode === 'preset'}
              className={`mdl-tab${sourceMode === 'preset' ? ' is-active' : ''}`}
              onClick={() => setSourceMode('preset')}
            >
              Quick Topic Presets
            </button>
          </div>
        </div>
      </header>

      <div className="mdl-layout">
        <aside className="mdl-card mdl-sidebar" aria-label="Mathematics classes">
          <div className="mdl-sidebar-head">
            <h2>Classes</h2>
            <span className="mdl-pill">{mathClasses.length}</span>
          </div>

          {catalogLoading && (
            <p className="mdl-muted mdl-inline-status">
              <Loader2 size={15} className="mdl-spin" aria-hidden="true" />
              <span>Loading classes…</span>
            </p>
          )}
          {catalogError && (
            <p className="mdl-alert mdl-alert--error" role="alert">
              <AlertCircle size={15} aria-hidden="true" />
              <span>{catalogError}</span>
            </p>
          )}

          {!catalogLoading && !catalogError && (
            <nav className="mdl-class-list" aria-label="Select Mathematics class">
              {mathClasses.map((cls) => {
                const isActive = cls.key === selectedClassKey && sourceMode === 'classes';
                const testedInClass = testedCountByClass[cls.key] || 0;
                const isCoreMath = getSubjectPriority(cls.subject) === 0;
                return (
                  <button
                    key={cls.key}
                    type="button"
                    aria-current={isActive ? 'true' : undefined}
                    className={`mdl-class-btn${isActive ? ' is-active' : ''}`}
                    onClick={() => handleSelectClass(cls)}
                  >
                    <span className="mdl-class-btn-main">
                      <strong>{cls.level}</strong>
                      {!isCoreMath && <small>{cls.subject}</small>}
                    </span>
                    {testedInClass > 0 && (
                      <span className="mdl-class-count">{testedInClass} tested</span>
                    )}
                  </button>
                );
              })}
            </nav>
          )}
        </aside>

        <div className="mdl-main">
          {sourceMode === 'classes' ? (
            <div className="mdl-card mdl-standards-panel">
              <div className="mdl-standards-top">
                <div>
                  <div className="mdl-strand-kicker">
                    <Layers size={15} aria-hidden="true" />
                    <span>
                      {selectedClass
                        ? `${selectedClass.level} · ${selectedClass.subject}`
                        : 'Select a class'}
                    </span>
                  </div>
                  <h2>{activeStrandHeading}</h2>
                  {activeTree && (
                    <p className="mdl-muted">
                      {contentStandards.length} content standard
                      {contentStandards.length === 1 ? '' : 's'} · {totalVisibleIndicators} indicator
                      {totalVisibleIndicators === 1 ? '' : 's'}
                    </p>
                  )}
                </div>

                {strandData.strands.length > 0 && auditCounts.total > 0 && (
                  <div className="mdl-standards-actions">
                    <div className="mdl-filter-bar" role="group" aria-label="Filter by diagram need">
                      <button
                        type="button"
                        className={`mdl-filter-pill${diagramFilter === 'all' ? ' is-active' : ''}`}
                        onClick={() => setDiagramFilter('all')}
                      >
                        All ({auditCounts.total})
                      </button>
                      <button
                        type="button"
                        className={`mdl-filter-pill${diagramFilter === 'diagram' ? ' is-active' : ''}`}
                        onClick={() => setDiagramFilter('diagram')}
                      >
                        Diagram needed ({auditCounts.diagramNeeded})
                      </button>
                      <button
                        type="button"
                        className={`mdl-filter-pill mdl-filter-pill--flagged${diagramFilter === 'no-diagram' ? ' is-active' : ''}`}
                        onClick={() => setDiagramFilter('no-diagram')}
                      >
                        No diagram needed ({auditCounts.noDiagramNeeded})
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {!isTreeLoading && !treeError && strandData.strands.length > 0 && (
                <div className="mdl-strand-tabs" role="tablist" aria-label="Mathematics strands">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={effectiveStrandBucket === 'all'}
                    className={`mdl-strand-tab${effectiveStrandBucket === 'all' ? ' is-active' : ''}`}
                    onClick={() => setSelectedStrandBucket('all')}
                  >
                    <span>All Strands</span>
                    <span className="mdl-strand-tab-count">
                      {strandData.totals.diagramCount}/{strandData.totals.totalCount}
                    </span>
                  </button>
                  {strandData.strands.map((strand) => {
                    const isActive = effectiveStrandBucket === strand.bucket;
                    return (
                      <button
                        key={strand.key}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        className={`mdl-strand-tab${isActive ? ' is-active' : ''}`}
                        onClick={() => setSelectedStrandBucket(strand.bucket)}
                      >
                        <span>{strand.label}</span>
                        <span className="mdl-strand-tab-count">
                          {strand.diagramCount}/{strand.totalCount}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {isTreeLoading && (
                <p className="mdl-muted mdl-inline-status">
                  <Loader2 size={16} className="mdl-spin" aria-hidden="true" />
                  <span>Loading indicators for {selectedClass?.level}…</span>
                </p>
              )}

              {treeError && (
                <p className="mdl-alert mdl-alert--error" role="alert">
                  <AlertCircle size={16} aria-hidden="true" />
                  <span>{treeError}</span>
                </p>
              )}

              {!isTreeLoading && !treeError && activeTree && contentStandards.length === 0 && (
                <div className="mdl-empty-state">
                  <p className="mdl-muted">
                    No indicators were found for <strong>{selectedClass?.level}</strong> (
                    {selectedClass?.subject}).
                  </p>
                  {effectiveStrandBucket !== 'all' && (
                    <button
                      type="button"
                      className="mdl-btn mdl-btn--secondary"
                      onClick={() => setSelectedStrandBucket('all')}
                    >
                      Show all strands
                    </button>
                  )}
                </div>
              )}

              {!isTreeLoading && !treeError && contentStandards.length > 0 && filteredContentStandards.length === 0 && (
                <p className="mdl-muted">
                  No indicators in this class match the current filter.
                </p>
              )}

              {!isTreeLoading && !treeError && filteredContentStandards.length > 0 && (
                <div className="mdl-standards-list">
                  {filteredContentStandards.map((group) => (
                    <section key={group.key} className="mdl-standard-group">
                      <header className="mdl-standard-head">
                        <div className="mdl-standard-meta">
                          {effectiveStrandBucket === 'all' && (
                            <span className="mdl-pill">
                              {group.strandCode} · {group.strandLabel}
                            </span>
                          )}
                          <span className="mdl-substrand-tag">
                            {group.subStrandCode} · {group.subStrandName}
                          </span>
                          <span className="mdl-code">{group.standardCode}</span>
                        </div>
                        <p className="mdl-standard-desc">{group.standardDescription}</p>
                      </header>

                      <div className="mdl-ind-list" role="listbox" aria-label={`Indicators for ${group.standardCode}`}>
                        {group.indicators.map((ind) => {
                          const isSelected = selectedIndicator?.id === ind.id;
                          const result = testedResults[ind.id];
                          const audit = getLabIndicatorAudit(ind);
                          return (
                            <div
                              key={ind.id}
                              className={`mdl-ind-row${isSelected ? ' is-selected' : ''}${
                                !audit.needsDiagram ? ' is-no-diagram' : ''
                              }`}
                            >
                              <button
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                className="mdl-ind-select"
                                onClick={() => setSelectedIndicator(ind)}
                              >
                                <div className="mdl-ind-head">
                                  <span className="mdl-code">{ind.code}</span>
                                  {renderVisualTypePills(ind, audit)}
                                  {result && (
                                    <span
                                      className={`mdl-tested-pill${
                                        result.total > 0 && result.rendered === result.total
                                          ? ' is-ok'
                                          : ' is-warn'
                                      }`}
                                    >
                                      {result.rendered}/{result.total} SVG
                                      {result.policyMode === 'unlabeled' ? ' · unlabeled' : ''}
                                    </span>
                                  )}
                                </div>
                                <span className="mdl-ind-desc">{ind.description}</span>
                                {audit.reason && (
                                  <span className="mdl-ind-reason">{audit.reason}</span>
                                )}
                              </button>
                              <div className="mdl-ind-right">
                                {!audit.needsDiagram && (
                                  <span
                                    className="mdl-no-diagram-flag"
                                    title={audit.reason}
                                  >
                                    <Flag size={12} aria-hidden="true" />
                                    <span>No diagram needed</span>
                                  </span>
                                )}
                                <button
                                  type="button"
                                  className="mdl-btn mdl-btn--secondary mdl-ind-test-btn"
                                  disabled={labLoading}
                                  onClick={() => {
                                    setSelectedIndicator(ind);
                                    handleGenerateLab(ind);
                                  }}
                                  aria-label={`Test ${ind.code}`}
                                >
                                  {labLoading && isSelected ? (
                                    <Loader2 size={14} className="mdl-spin" aria-hidden="true" />
                                  ) : (
                                    <Play size={14} aria-hidden="true" />
                                  )}
                                  <span>Test</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="mdl-card mdl-source-panel">
              <div className="mdl-preset-row" role="group" aria-label="Topic presets">
                {TOPIC_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`mdl-chip${topic === preset.topic && classLevel === preset.classLevel ? ' is-selected' : ''}`}
                    onClick={() => applyPreset(preset)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="mdl-field-grid mdl-field-grid--topic">
                <label className="mdl-field">
                  <span>Topic</span>
                  <input
                    type="text"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="e.g. 2D and 3D shapes"
                  />
                </label>
                <label className="mdl-field">
                  <span>Class level</span>
                  <select value={classLevel} onChange={(e) => setClassLevel(e.target.value)}>
                    {CLASS_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          )}

          <div className="mdl-card mdl-controls">
            {sourceMode === 'classes' && selectedIndicator && (
              <div className="mdl-selected-indicator">
                <div className="mdl-selected-indicator-body">
                  <strong>
                    {selectedIndicator.code} · {selectedIndicator.level} ·{' '}
                    {selectedIndicator.strand_label || formatStrandLabel(selectedIndicator.strand)} ·{' '}
                    {selectedIndicator.sub_strand}
                  </strong>
                  <p>{selectedIndicator.description}</p>
                  {selectedAudit && renderVisualTypePills(selectedIndicator, selectedAudit)}
                  {selectedAudit && selectedAudit.reason && (
                    <p className="mdl-ind-reason">{selectedAudit.reason}</p>
                  )}
                </div>
                {selectedAudit && !selectedAudit.needsDiagram && (
                  <span className="mdl-no-diagram-flag" title={selectedAudit.reason}>
                    <Flag size={12} aria-hidden="true" />
                    <span>No diagram needed</span>
                  </span>
                )}
              </div>
            )}

            <div className="mdl-field-grid mdl-field-grid--options">
              <label className="mdl-field">
                <span>Quantity (1–10)</span>
                <input
                  type="number"
                  min="1"
                  max="10"
                  value={quantity}
                  onChange={(e) =>
                    setQuantity(Math.min(10, Math.max(1, Number(e.target.value) || 1)))
                  }
                />
              </label>
              <label className="mdl-field">
                <span>Difficulty</span>
                <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
                  {DIFFICULTY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="mdl-field">
                <span>Bloom level</span>
                <select value={bloomLevel} onChange={(e) => setBloomLevel(Number(e.target.value))}>
                  {BLOOM_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="mdl-field">
                <span>Target diagram type</span>
                <select value={diagramType} onChange={(e) => setDiagramType(e.target.value)}>
                  {DIAGRAM_TYPES.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="mdl-field">
                <span>AI provider</span>
                <select
                  value={providerOverride}
                  onChange={(e) => setProviderOverride(e.target.value)}
                >
                  {PROVIDER_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="mdl-actions">
              <button
                type="button"
                className="mdl-btn mdl-btn--primary"
                onClick={() => handleGenerateLab()}
                disabled={labLoading || (sourceMode === 'classes' && !selectedIndicator)}
              >
                {labLoading ? (
                  <Loader2 size={17} className="mdl-spin" aria-hidden="true" />
                ) : (
                  <Sparkles size={17} aria-hidden="true" />
                )}
                <span>
                  {labLoading
                    ? 'Generating via Diagram-Only Endpoint…'
                    : 'Generate (Math Diagram-Only)'}
                </span>
              </button>

              <button
                type="button"
                className="mdl-btn mdl-btn--secondary"
                onClick={handleCompareProduction}
                disabled={prodLoading || !selectedIndicator}
                title={
                  selectedIndicator
                    ? 'Run the exact same indicator through /public/generate/ with visual_mode: more'
                    : 'Select a Mathematics curriculum indicator to compare against production'
                }
              >
                {prodLoading ? (
                  <Loader2 size={17} className="mdl-spin" aria-hidden="true" />
                ) : (
                  <GitCompare size={17} aria-hidden="true" />
                )}
                <span>
                  {prodLoading
                    ? 'Running Production Comparison…'
                    : 'Compare with Production (more)'}
                </span>
              </button>
            </div>

            {labError && (
              <div className="mdl-alert mdl-alert--error" role="alert">
                <AlertCircle size={17} aria-hidden="true" />
                <span>{labError}</span>
              </div>
            )}
            {prodError && (
              <div className="mdl-alert mdl-alert--warning" role="alert">
                <AlertCircle size={17} aria-hidden="true" />
                <span>Production comparison: {prodError}</span>
              </div>
            )}
          </div>

          <div ref={resultsRef} className="mdl-results-wrap">
            {prodComparison && (
              <div className="mdl-card mdl-comparison">
                <div className="mdl-comparison-head">
                  <strong>
                    Production Endpoint Comparison (<code>visual_mode: &apos;more&apos;</code>)
                  </strong>
                  <span>
                    Provider: <code>{prodComparison.provider}</code> · {prodComparison.durationMs}{' '}
                    ms
                  </span>
                </div>
                <div className="mdl-funnel-grid mdl-funnel-grid--compact">
                  <div className="mdl-stat">
                    <span>Returned</span>
                    <strong>{prodComparison.returnedCount}</strong>
                  </div>
                  <div className="mdl-stat">
                    <span>
                      With <code>visual</code>
                    </span>
                    <strong>{prodComparison.withVisualCount}</strong>
                  </div>
                  <div className="mdl-stat">
                    <span>Rendered SVG</span>
                    <strong>{prodComparison.renderedCount}</strong>
                  </div>
                </div>
              </div>
            )}

            {diagnostics && (
              <div className="mdl-card mdl-telemetry">
                <div className="mdl-telemetry-top">
                  <div>
                    <h2>
                      Pipeline Funnel Telemetry
                      {lastTestedLabel ? ` — ${lastTestedLabel}` : ''}
                    </h2>
                    <div className="mdl-pill-row">
                      <span className="mdl-pill">
                        Provider: <strong>{diagnostics.provider || 'unknown'}</strong>
                      </span>
                      <span className="mdl-pill">
                        Latency: <strong>{diagnostics.duration_ms} ms</strong>
                      </span>
                      <span className="mdl-pill">
                        LEARNER_QUESTION_VISUALS_ENABLED:{' '}
                        <strong>{String(diagnostics.visuals_enabled_setting)}</strong>
                      </span>
                      <span className="mdl-pill">
                        Type: <strong>{diagnostics.diagram_type_requested}</strong>
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="mdl-btn mdl-btn--secondary"
                    onClick={handleCopyDiagnostics}
                  >
                    {copied ? (
                      <Check size={16} aria-hidden="true" />
                    ) : (
                      <Copy size={16} aria-hidden="true" />
                    )}
                    <span>{copied ? 'Copied JSON' : 'Copy Diagnostics JSON'}</span>
                  </button>
                </div>

                <div className="mdl-funnel-grid">
                  <div className="mdl-stat">
                    <span>AI Returned</span>
                    <strong>{diagnostics.raw_count}</strong>
                  </div>
                  <div className="mdl-stat">
                    <span>
                      AI Emitted <code>visual</code>
                    </span>
                    <strong>{diagnostics.emitted_visual_count}</strong>
                  </div>
                  <div className="mdl-stat">
                    <span>Passed Backend Validator</span>
                    <strong>{diagnostics.valid_visual_count}</strong>
                  </div>
                  <div className="mdl-stat">
                    <span>Rendered SVG (Frontend)</span>
                    <strong>{frontendRenderedCount}</strong>
                  </div>
                </div>

                <div className="mdl-pill-row mdl-pill-row--secondary">
                  <span className="mdl-pill">
                    Structure valid: {diagnostics.structure_valid_count}
                  </span>
                  <span className="mdl-pill">
                    Invalid visuals: {diagnostics.invalid_visual_count}
                  </span>
                  <span className="mdl-pill">
                    Missing visuals: {diagnostics.missing_visual_count}
                  </span>
                  <span className="mdl-pill">Math verified: {diagnostics.math_verified}</span>
                  <span className="mdl-pill">Math corrected: {diagnostics.math_corrected}</span>
                  <span className="mdl-pill">Math dropped: {diagnostics.math_dropped}</span>
                  {diagnostics.policy_stripped_count > 0 && (
                    <span className="mdl-pill mdl-pill--warning">
                      Policy stripped extra labels: {diagnostics.policy_stripped_count}
                    </span>
                  )}
                </div>

                {diagnostics.labeling_policy && (
                  <div
                    className={`mdl-policy-banner mdl-policy-banner--${
                      diagnostics.labeling_policy.allow_measurements ? 'measurements' : 'unlabeled'
                    }`}
                    role="note"
                  >
                    <strong>
                      Labeling Policy:{' '}
                      {diagnostics.labeling_policy.allow_measurements
                        ? 'Measurements & Labels Allowed'
                        : 'Unlabeled (Measurements Denied)'}
                    </strong>
                    <span>{diagnostics.labeling_policy.reason}</span>
                  </div>
                )}
              </div>
            )}

            {rawItems.length > 0 && (
              <div className="mdl-results">
                {rawItems.map((item) => {
                  const status = getItemStatus(item);
                  const visualToRender =
                    item.visual_status === 'valid' &&
                    isValidQuestionVisual(item.visual || item.raw_visual)
                      ? item.visual || item.raw_visual
                      : null;
                  const optionEntries = Object.entries(item.options || {});

                  return (
                    <article key={item.index} className={`mdl-card mdl-item mdl-item--${status.tone}`}>
                      <div className="mdl-item-head">
                        <span className="mdl-item-index">Question {item.index + 1}</span>
                        <div className="mdl-item-badges">
                          <span className={`mdl-status mdl-status--${status.tone}`}>
                            {status.tone === 'success' ? (
                              <CheckCircle2 size={14} aria-hidden="true" />
                            ) : status.tone === 'warning' ? (
                              <AlertCircle size={14} aria-hidden="true" />
                            ) : (
                              <XCircle size={14} aria-hidden="true" />
                            )}
                            <span>{status.label}</span>
                          </span>
                          {!item.structure_valid && (
                            <span className="mdl-status mdl-status--warning">Structure Invalid</span>
                          )}
                          {item.has_visual_reference && (
                            <span className="mdl-pill">Mentions Figure</span>
                          )}
                          {item.policy_stripped_labels && (
                            <span className="mdl-status mdl-status--warning">
                              Enforced: labels stripped
                            </span>
                          )}
                          {item.math_check_status && item.math_check_status !== 'not_checkable' && (
                            <span className="mdl-pill">Math: {item.math_check_status}</span>
                          )}
                        </div>
                      </div>

                      <div className="mdl-item-stem">
                        <MathContent>{item.question_text || '(empty question text)'}</MathContent>
                      </div>

                      {visualToRender && (
                        <div className="mdl-visual-wrap">
                          <QuestionVisual visual={visualToRender} />
                        </div>
                      )}

                      {Array.isArray(item.visual_errors) && item.visual_errors.length > 0 && (
                        <div className="mdl-error-list" role="note">
                          <strong>
                            Backend <code>diagnose_visual()</code> errors:
                          </strong>
                          <div className="mdl-pill-row">
                            {item.visual_errors.map((err, i) => (
                              <code key={i} className="mdl-error-chip">
                                {err}
                              </code>
                            ))}
                          </div>
                        </div>
                      )}

                      {optionEntries.length > 0 && (
                        <ul className="mdl-options">
                          {optionEntries.map(([key, val]) => {
                            const isCorrect = key === item.correct_answer;
                            return (
                              <li key={key} className={isCorrect ? 'is-correct' : ''}>
                                <span className="mdl-opt-key">{key}</span>
                                <MathContent className="mdl-opt-val">{val}</MathContent>
                              </li>
                            );
                          })}
                        </ul>
                      )}

                      {item.explanation && (
                        <p className="mdl-explanation">
                          <strong>Explanation:</strong>{' '}
                          <MathContent>{item.explanation}</MathContent>
                        </p>
                      )}

                      <details className="mdl-inspector" open={status.tone !== 'success'}>
                        <summary>Raw Visual Inspector</summary>
                        <pre className="mdl-json">
                          {item.raw_visual == null
                            ? 'null (AI did not emit a "visual" field)'
                            : JSON.stringify(item.raw_visual, null, 2)}
                        </pre>
                      </details>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
