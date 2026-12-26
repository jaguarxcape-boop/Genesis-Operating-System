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
import QuestionVisual from './QuestionVisual';
import { isValidQuestionVisual } from './questionVisual';
import MathContent from './MathContent';
import { LABELED_DIAGRAM_TITLES } from './labeledDiagramTemplates';
import './MathDiagramLab.css';

const SCIENCE_DIAGRAM_API = `${API_BASE_URL}/ai-coach/question-generator/public/science-diagrams/generate/`;
const PRODUCTION_API = `${API_BASE_URL}/ai-coach/question-generator/public/generate/`;

const TOPIC_PRESETS = [
  {
    id: 'b2-materials-table',
    label: 'Basic 2: Material Properties Table',
    topic: 'Common properties of everyday materials (soft, hard, rough, smooth, opaque, transparent, bendable)',
    classLevel: 'Basic 2',
    diagramType: 'table',
  },
  {
    id: 'b5-energy-seq',
    label: 'Basic 5: Energy Transformations',
    topic: 'Explain how energy is transformed from one form to another',
    classLevel: 'Basic 5',
    diagramType: 'sequence',
  },
  {
    id: 'b5-thermometer',
    label: 'Basic 5: Thermometer Temperature Scale',
    topic: 'Measure and record temperature using a thermometer',
    classLevel: 'Basic 5',
    diagramType: 'number_line',
  },
  {
    id: 'b7-periodic',
    label: 'JHS 1: Periodic Table Snippet',
    topic: 'Orderly arrangement of metals, non-metals and noble gases in the periodic table',
    classLevel: 'JHS 1',
    diagramType: 'table',
  },
  {
    id: 'b8-soil-bars',
    label: 'JHS 2: Soil Water Retention',
    topic: 'Physical properties of soils and soil water content across sandy, loamy and clayey soils',
    classLevel: 'JHS 2',
    diagramType: 'bar_chart',
  },
  {
    id: 'b9-ph-scale',
    label: 'JHS 3: Acids, Bases & pH Scale',
    topic: 'Characteristics of common acids, bases and salts using indicators and the 0-14 pH scale',
    classLevel: 'JHS 3',
    diagramType: 'number_line',
  },
  {
    id: 'b9-climate-data',
    label: 'JHS 3: Climate & Green Economy Data',
    topic: 'Assess data on climate change and green economy actions globally including Ghana',
    classLevel: 'JHS 3',
    diagramType: 'bar_chart',
  },
  {
    id: 'b7-housefly-cycle',
    label: 'JHS 1: Housefly Life Cycle',
    topic: 'Describe the life cycle of the housefly (Egg, Larva, Pupa, Adult)',
    classLevel: 'JHS 1',
    diagramType: 'cycle_diagram',
  },
  {
    id: 'b7-particles',
    label: 'JHS 1: Solid, Liquid, Gas Particles',
    topic: 'Classify materials into solids, liquids and gases using particle arrangement',
    classLevel: 'JHS 1',
    diagramType: 'particle_model',
  },
  {
    id: 'b5-day-night',
    label: 'Basic 5: Day & Night',
    topic: 'Know how day and night are formed by Earth rotation facing the Sun',
    classLevel: 'Basic 5',
    diagramType: 'solar_system_diagram',
  },
  {
    id: 'b9-circuits',
    label: 'JHS 3: Series & Parallel Circuits',
    topic: 'Series and parallel electric circuits and LED/diode forward and reverse bias',
    classLevel: 'JHS 3',
    diagramType: 'circuit_diagram',
  },
  {
    id: 'b7-levers',
    label: 'JHS 1: Classes of Levers',
    topic: 'Describe the three classes of levers (fulcrum, load, effort)',
    classLevel: 'JHS 1',
    diagramType: 'force_diagram',
  },
  {
    id: 'b9-eclipse',
    label: 'JHS 3: Solar & Lunar Eclipse',
    topic: 'Demonstrate the formation of solar and lunar eclipses and refraction of light',
    classLevel: 'JHS 3',
    diagramType: 'optics_ray_diagram',
  },
  {
    id: 'b8-food-web',
    label: 'JHS 2: Food Web & Energy Pyramid',
    topic: 'Explore feeding relationships and energy pyramids within an ecosystem',
    classLevel: 'JHS 2',
    diagramType: 'food_web_pyramid',
  },
  {
    id: 'b8-bohr-atom',
    label: 'JHS 2: Bohr Atom Structure',
    topic: 'Sub-atomic particles and electron shell arrangement of the first 20 elements',
    classLevel: 'JHS 2',
    diagramType: 'atom_bohr_diagram',
  },
  {
    id: 'b7-plant-cell',
    label: 'JHS 1: Plant Cell Organelles',
    topic: 'State the functions of each organelle in a plant cell',
    classLevel: 'JHS 1',
    diagramType: 'labeled_diagram',
  },
  {
    id: 'b9-human-heart',
    label: 'JHS 3: Human Heart',
    topic: 'Explain the circulatory system and chambers/vessels of the human heart',
    classLevel: 'JHS 3',
    diagramType: 'labeled_diagram',
  },
  {
    id: 'b4-digestive',
    label: 'Basic 4: Digestive System',
    topic: 'Organs of the human digestive system and their functions',
    classLevel: 'Basic 4',
    diagramType: 'labeled_diagram',
  },
  {
    id: 'b8-tooth',
    label: 'JHS 2: Mammalian Tooth',
    topic: 'Identify parts of a mammalian tooth (enamel, dentine, pulp, gum, root)',
    classLevel: 'JHS 2',
    diagramType: 'labeled_diagram',
  },
  {
    id: 'b3-filtration',
    label: 'Basic 3: Filtration Setup',
    topic: 'Describe a solid-liquid mixture and explain how to separate the components by filtration',
    classLevel: 'Basic 3',
    diagramType: 'labeled_diagram',
  },
  {
    id: 'b5-respiratory',
    label: 'Basic 5: Respiratory System',
    topic: 'Know the parts of the respiratory system in humans (trachea, bronchi, lungs, diaphragm)',
    classLevel: 'Basic 5',
    diagramType: 'labeled_diagram',
  },
];

const SCIENCE_DIAGRAM_TYPES = [
  { value: 'any', label: 'Any Science visual (Phases 1–3)' },
  { value: 'table', label: 'table (classification / data)' },
  { value: 'sequence', label: 'sequence (process / energy chain)' },
  { value: 'bar_chart', label: 'bar_chart (single / grouped)' },
  { value: 'line_graph', label: 'line_graph (trend / temp)' },
  { value: 'pie_chart', label: 'pie_chart (composition / share)' },
  { value: 'number_line', label: 'number_line (thermometer / pH)' },
  { value: 'cycle_diagram', label: 'cycle_diagram (life / matter cycles)' },
  { value: 'circuit_diagram', label: 'circuit_diagram (series / parallel / LED)' },
  { value: 'force_diagram', label: 'force_diagram (forces / levers / magnets / pressure)' },
  { value: 'solar_system_diagram', label: 'solar_system_diagram (3D orbits / day & night)' },
  { value: 'optics_ray_diagram', label: 'optics_ray_diagram (rays / 3D eclipse / refraction)' },
  { value: 'food_web_pyramid', label: 'food_web_pyramid (pyramid / food web)' },
  { value: 'atom_bohr_diagram', label: 'atom_bohr_diagram (Bohr / bonding)' },
  { value: 'particle_model', label: 'particle_model (solid / liquid / gas)' },
  { value: 'labeled_diagram', label: 'labeled_diagram (20 curated textbook SVGs)' },
];

const VISUAL_TYPE_LABELS = {
  table: 'Table',
  sequence: 'Sequence',
  bar_chart: 'Bar chart',
  line_graph: 'Line graph',
  pie_chart: 'Pie chart',
  number_line: 'Number line',
  cycle_diagram: 'Cycle diagram',
  circuit_diagram: 'Circuit',
  force_diagram: 'Force diagram',
  solar_system_diagram: 'Solar system',
  optics_ray_diagram: 'Optics rays',
  food_web_pyramid: 'Food web / pyramid',
  atom_bohr_diagram: 'Bohr atom',
  particle_model: 'Particle model',
  labeled_diagram: 'Labeled diagram',
};

function formatScienceTypeLabel(rawType) {
  const s = String(rawType || '');
  if (s.startsWith('labeled_diagram:')) {
    const tpl = s.slice('labeled_diagram:'.length);
    return `Labeled: ${LABELED_DIAGRAM_TITLES[tpl] || tpl}`;
  }
  return VISUAL_TYPE_LABELS[s] || s;
}

const CLASS_LEVELS = [
  'Basic 1', 'Basic 2', 'Basic 3',
  'Basic 4', 'Basic 5', 'Basic 6',
  'JHS 1', 'JHS 2', 'JHS 3',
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

const SMALL_TITLE_WORDS = new Set(['and', 'with', 'of', 'the', 'in', 'to', 'for', 'on']);

function isBasicScienceClass(pair) {
  const subject = String(pair?.subject || '').trim().toLowerCase();
  const level = String(pair?.level || '').trim();
  return subject === 'science' && !/^shs\b/i.test(level);
}

function getClassSortRank(levelName) {
  const normalized = String(levelName || '').trim().toLowerCase();
  const numMatch = normalized.match(/(\d+)/);
  const grade = numMatch ? Number(numMatch[1]) : 0;
  if (/^(?:basic|primary|class|b\s*\d)/.test(normalized)) return 10 + grade;
  if (/^jhs/.test(normalized)) return 30 + grade;
  return 90;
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

function getScienceIndicatorAudit(indicator) {
  const note = indicator?.diagram_note || '';
  const phaseMatch = note.match(/^\[(Phase [23]):\s*([^\]]+)\]/i);
  return {
    needsDiagram: indicator?.needs_diagram === true,
    reason: note,
    phaseTag: phaseMatch ? phaseMatch[1] : null,
    diagramTypes: Array.isArray(indicator?.diagram_types) ? indicator.diagram_types : [],
  };
}

function getStrandBucket(strandName) {
  const name = String(strandName || '').trim().toLowerCase();
  if (/diversity/.test(name)) return 'diversity';
  if (/cycle/.test(name)) return 'cycles';
  if (/system/.test(name)) return 'systems';
  if (/force|energy/.test(name)) return 'forces';
  if (/human|environment/.test(name)) return 'environment';
  return name.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'other';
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
          if (item.needs_diagram === true) {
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

function renderVisualTypePills(audit) {
  if (!audit?.needsDiagram || !audit.diagramTypes.length) return null;
  return (
    <div className="mdl-type-pills" aria-label="Expected visual types">
      {audit.diagramTypes.map((type) => (
        <span
          key={type}
          className={`mdl-type-pill${type === 'table' ? ' mdl-type-pill--table' : ''}`}
        >
          {formatScienceTypeLabel(type)}
        </span>
      ))}
    </div>
  );
}

export default function ScienceDiagramLab() {
  const [sourceMode, setSourceMode] = useState('classes');
  const [topic, setTopic] = useState(TOPIC_PRESETS[0].topic);
  const [classLevel, setClassLevel] = useState(TOPIC_PRESETS[0].classLevel);
  const [diagramType, setDiagramType] = useState('any');
  const [quantity, setQuantity] = useState(5);
  const [difficulty, setDifficulty] = useState('core');
  const [bloomLevel, setBloomLevel] = useState(3);
  const [providerOverride, setProviderOverride] = useState('auto');

  const [scienceClasses, setScienceClasses] = useState([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [selectedClassKey, setSelectedClassKey] = useState('');

  const [treeCache, setTreeCache] = useState({});
  const [treeLoadingKey, setTreeLoadingKey] = useState('');
  const [treeError, setTreeError] = useState('');
  const [selectedStrandBucket, setSelectedStrandBucket] = useState('all');
  const [diagramFilter, setDiagramFilter] = useState('all');

  const [selectedIndicator, setSelectedIndicator] = useState(null);
  const [testedResults, setTestedResults] = useState({});

  const [labLoading, setLabLoading] = useState(false);
  const [labError, setLabError] = useState('');
  const [labResponse, setLabResponse] = useState(null);
  const [lastTestedLabel, setLastTestedLabel] = useState('');

  const [prodLoading, setProdLoading] = useState(false);
  const [prodError, setProdError] = useState('');
  const [prodComparison, setProdComparison] = useState(null);

  const [copied, setCopied] = useState(false);
  const resultsRef = useRef(null);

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
          if (!isBasicScienceClass(pair) || !pair.level) continue;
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
          return a.level.localeCompare(b.level, undefined, { numeric: true });
        });
        setScienceClasses(classes);
        if (classes.length > 0) {
          const basic1 = classes.find((c) => c.level.toLowerCase() === 'basic 1');
          setSelectedClassKey((basic1 || classes[0]).key);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setCatalogError(err.message || 'Could not load Science classes.');
      })
      .finally(() => {
        if (!cancelled) setCatalogLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedClass = useMemo(
    () => scienceClasses.find((c) => c.key === selectedClassKey) || null,
    [scienceClasses, selectedClassKey]
  );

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
      return { strands: [], allGroups: [], totals: { totalCount: 0, diagramCount: 0, noDiagramCount: 0 } };
    }
    return extractStrandData(activeTree, selectedClass);
  }, [activeTree, selectedClass]);

  const matchingStrands = useMemo(() => {
    if (selectedStrandBucket === 'all') return [];
    return strandData.strands.filter((s) => s.bucket === selectedStrandBucket);
  }, [strandData.strands, selectedStrandBucket]);

  const effectiveStrandBucket =
    selectedStrandBucket === 'all' || matchingStrands.length === 0 ? 'all' : selectedStrandBucket;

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
        if (getScienceIndicatorAudit(ind).needsDiagram) diagramNeeded += 1;
        else noDiagramNeeded += 1;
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
          const audit = getScienceIndicatorAudit(ind);
          return diagramFilter === 'diagram' ? audit.needsDiagram : !audit.needsDiagram;
        }),
      }))
      .filter((group) => group.indicators.length > 0);
  }, [contentStandards, diagramFilter]);

  const selectedAudit = useMemo(
    () => (selectedIndicator ? getScienceIndicatorAudit(selectedIndicator) : null),
    [selectedIndicator]
  );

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
    setSelectedStrandBucket('all');
    setDiagramFilter('all');
    setProdComparison(null);
    setProdError('');
  }, []);

  const applyPreset = (preset) => {
    setTopic(preset.topic);
    setClassLevel(preset.classLevel);
    setDiagramType(preset.diagramType);
    setSourceMode('preset');
    setProdComparison(null);
    setProdError('');
  };

  const handleGenerateLab = useCallback(
    async (indicatorOverride = null) => {
      const targetIndicator = indicatorOverride || selectedIndicator;
      setLabLoading(true);
      setLabError('');
      setProdComparison(null);
      setProdError('');

      try {
        const useIndicator = (sourceMode === 'classes' || indicatorOverride) && Boolean(targetIndicator);
        const payload = {
          quantity: Number(quantity),
          bloom_level: Number(bloomLevel),
          difficulty_level: difficulty,
          diagram_type: diagramType,
          provider_override: providerOverride,
          ...(useIndicator
            ? { indicator: targetIndicator.id }
            : { topic: topic.trim(), class_level: classLevel }),
        };

        setLastTestedLabel(
          useIndicator ? `${targetIndicator.level} · ${targetIndicator.code}` : `${classLevel} · ${topic.trim()}`
        );

        const res = await fetch(SCIENCE_DIAGRAM_API, {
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
              classKey: clsKey,
            },
          }));
        }

        window.requestAnimationFrame(() => {
          resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      } catch (err) {
        setLabError(err.message || 'Failed to generate science visual questions.');
      } finally {
        setLabLoading(false);
      }
    },
    [selectedIndicator, quantity, difficulty, bloomLevel, diagramType, providerOverride, sourceMode, topic, classLevel, selectedClass]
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
        throw new Error(data.error || data.detail || `Production endpoint failed (${res.status}).`);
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
    <section className="learn-page mdl-page" aria-labelledby="sdl-title">
      <header className="mdl-header">
        <div className="mdl-header-row">
          <div className="mdl-header-copy">
            <div className="mdl-badge">
              <FlaskConical size={15} aria-hidden="true" />
              <span>Diagnostic Lab · Basic 1–9 Science (Phases 1–3 · 100 Ready)</span>
            </div>
            <h1 id="sdl-title">Science Diagram Lab</h1>
            <p>
              Inspect every Basic 1–9 (JHS 3) Science strand, review all 100 diagram-ready
              indicators (data/process visuals, 8 parametric Physics &amp; Chemistry SVGs, and 20
              curated textbook illustrations with dynamic A–H callout pins), and test generation
              indicator by indicator.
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
        <aside className="mdl-card mdl-sidebar" aria-label="Science classes">
          <div className="mdl-sidebar-head">
            <h2>Classes</h2>
            <span className="mdl-pill">{scienceClasses.length}</span>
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
            <nav className="mdl-class-list" aria-label="Select Science class">
              {scienceClasses.map((cls) => {
                const isActive = cls.key === selectedClassKey && sourceMode === 'classes';
                const testedInClass = testedCountByClass[cls.key] || 0;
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
                        Diagram Ready ({auditCounts.diagramNeeded})
                      </button>
                      <button
                        type="button"
                        className={`mdl-filter-pill mdl-filter-pill--flagged${diagramFilter === 'no-diagram' ? ' is-active' : ''}`}
                        onClick={() => setDiagramFilter('no-diagram')}
                      >
                        Other / Planned ({auditCounts.noDiagramNeeded})
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {!isTreeLoading && !treeError && strandData.strands.length > 0 && (
                <div className="mdl-strand-tabs" role="tablist" aria-label="Science strands">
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

              {!isTreeLoading && !treeError && activeTree && filteredContentStandards.length === 0 && (
                <p className="mdl-muted">No indicators in this class match the current filter.</p>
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
                          const audit = getScienceIndicatorAudit(ind);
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
                                  {renderVisualTypePills(audit)}
                                  {result && (
                                    <span
                                      className={`mdl-tested-pill${
                                        result.total > 0 && result.rendered === result.total
                                          ? ' is-ok'
                                          : ' is-warn'
                                      }`}
                                    >
                                      {result.rendered}/{result.total} SVG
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
                                  <span className="mdl-no-diagram-flag" title={audit.reason}>
                                    <Flag size={12} aria-hidden="true" />
                                    <span>{audit.phaseTag || 'No diagram needed'}</span>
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
              <div className="mdl-preset-row" role="group" aria-label="Science topic presets">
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
                    placeholder="e.g. Soil water retention"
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
                  {selectedAudit && renderVisualTypePills(selectedAudit)}
                  {selectedAudit?.reason && <p className="mdl-ind-reason">{selectedAudit.reason}</p>}
                </div>
                {selectedAudit && !selectedAudit.needsDiagram && (
                  <span className="mdl-no-diagram-flag" title={selectedAudit.reason}>
                    <Flag size={12} aria-hidden="true" />
                    <span>{selectedAudit.phaseTag || 'No diagram needed'}</span>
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
                  onChange={(e) => setQuantity(Math.min(10, Math.max(1, Number(e.target.value) || 1)))}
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
                <span>Target visual type</span>
                <select value={diagramType} onChange={(e) => setDiagramType(e.target.value)}>
                  {SCIENCE_DIAGRAM_TYPES.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="mdl-field">
                <span>AI provider</span>
                <select value={providerOverride} onChange={(e) => setProviderOverride(e.target.value)}>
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
                    ? 'Generating via Science Visual Endpoint…'
                    : 'Generate (Science Visual-Only)'}
                </span>
              </button>

              <button
                type="button"
                className="mdl-btn mdl-btn--secondary"
                onClick={handleCompareProduction}
                disabled={prodLoading || !selectedIndicator}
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
                    Provider: <code>{prodComparison.provider}</code> · {prodComparison.durationMs} ms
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
                    <span>Rendered Visual</span>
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
                        Type: <strong>{diagnostics.diagram_type_requested}</strong>
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="mdl-btn mdl-btn--secondary"
                    onClick={handleCopyDiagnostics}
                  >
                    {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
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
                    <span>Rendered (Frontend)</span>
                    <strong>{frontendRenderedCount}</strong>
                  </div>
                </div>

                <div className="mdl-pill-row mdl-pill-row--secondary">
                  <span className="mdl-pill">Structure valid: {diagnostics.structure_valid_count}</span>
                  <span className="mdl-pill">Invalid visuals: {diagnostics.invalid_visual_count}</span>
                  <span className="mdl-pill">Missing visuals: {diagnostics.missing_visual_count}</span>
                </div>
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
