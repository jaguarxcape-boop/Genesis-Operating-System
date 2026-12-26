"""Canonical registry of curated Science SVG illustration templates and A-H callout pins.

Mirrors PortalFrontEnd/src/pages/Learn/labeledDiagramTemplates.js.
Never let an LLM invent freehand SVG paths or pin letters outside this registry.
"""

from __future__ import annotations

LABELED_DIAGRAM_TEMPLATES: dict[str, dict] = {
    'plant_basic': {
        'title': 'Basic Parts of a Flowering Plant',
        'pins': {
            'A': 'Flower',
            'B': 'Leaf',
            'C': 'Stem',
            'D': 'Fruit / Bud',
            'E': 'Roots',
            'F': 'Soil surface',
        },
    },
    'animal_basic': {
        'title': 'External Parts of a Mammal',
        'pins': {
            'A': 'Head',
            'B': 'Ear / Eye',
            'C': 'Trunk (Body)',
            'D': 'Forelimb',
            'E': 'Hindlimb',
            'F': 'Tail',
        },
    },
    'seed_germination': {
        'title': 'Structure of a Germinating Seed',
        'pins': {
            'A': 'Seed coat (Testa)',
            'B': 'Cotyledon',
            'C': 'Plumule (Shoot)',
            'D': 'Radicle (Root)',
            'E': 'Hypocotyl',
            'F': 'Endosperm',
        },
    },
    'root_systems': {
        'title': 'Taproot and Fibrous Root Systems',
        'pins': {
            'A': 'Main taproot',
            'B': 'Lateral roots',
            'C': 'Root hairs',
            'D': 'Fibrous roots',
            'E': 'Stem base',
        },
    },
    'animal_cell': {
        'title': 'Structure of an Animal Cell',
        'pins': {
            'A': 'Cell membrane',
            'B': 'Cytoplasm',
            'C': 'Nucleus',
            'D': 'Mitochondrion',
            'E': 'Small vacuole',
        },
    },
    'plant_cell': {
        'title': 'Structure of a Plant Cell',
        'pins': {
            'A': 'Cell wall',
            'B': 'Cell membrane',
            'C': 'Chloroplast',
            'D': 'Nucleus',
            'E': 'Large central vacuole',
            'F': 'Cytoplasm',
        },
    },
    'prokaryote_eukaryote': {
        'title': 'Prokaryotic vs Eukaryotic Cell',
        'pins': {
            'A': 'Bacterial cell wall',
            'B': 'Circular DNA (Nucleoid)',
            'C': 'Flagellum',
            'D': 'True nucleus',
            'E': 'Mitochondrion',
            'F': 'Cell membrane',
        },
    },
    'specialized_plant_cells': {
        'title': 'Specialised Plant Cells',
        'pins': {
            'A': 'Epidermal cell',
            'B': 'Guard cells & Stoma',
            'C': 'Cambium cell',
            'D': 'Xylem vessel',
        },
    },
    'specialized_animal_cells': {
        'title': 'Specialised Animal Cells',
        'pins': {
            'A': 'Nerve cell (Neuron)',
            'B': 'Red blood cell',
            'C': 'Muscle cell',
            'D': 'Sperm cell',
        },
    },
    'digestive_system': {
        'title': 'Human Digestive System',
        'pins': {
            'A': 'Mouth',
            'B': 'Oesophagus',
            'C': 'Stomach',
            'D': 'Liver',
            'E': 'Small intestine',
            'F': 'Large intestine',
            'G': 'Rectum / Anus',
        },
    },
    'respiratory_system': {
        'title': 'Human Respiratory System',
        'pins': {
            'A': 'Nasal cavity',
            'B': 'Trachea (Windpipe)',
            'C': 'Bronchus',
            'D': 'Lung (Alveoli)',
            'E': 'Rib cage',
            'F': 'Diaphragm',
        },
    },
    'excretory_system': {
        'title': 'Human Excretory (Urinary) System',
        'pins': {
            'A': 'Kidney',
            'B': 'Renal blood vessels',
            'C': 'Ureter',
            'D': 'Urinary bladder',
            'E': 'Urethra',
        },
    },
    'human_heart': {
        'title': 'Human Heart (Longitudinal Section)',
        'pins': {
            'A': 'Aorta',
            'B': 'Vena cava',
            'C': 'Right atrium',
            'D': 'Left atrium',
            'E': 'Right ventricle',
            'F': 'Left ventricle',
            'G': 'Septum',
            'H': 'Heart valve',
        },
    },
    'mammalian_tooth': {
        'title': 'Vertical Section of a Mammalian Tooth',
        'pins': {
            'A': 'Enamel',
            'B': 'Dentine',
            'C': 'Pulp cavity',
            'D': 'Gum',
            'E': 'Root / Cement',
            'F': 'Nerves & blood vessels',
        },
    },
    'tooth_types': {
        'title': 'Types of Mammalian Teeth',
        'pins': {
            'A': 'Incisor',
            'B': 'Canine',
            'C': 'Premolar',
            'D': 'Molar',
        },
    },
    'filtration_setup': {
        'title': 'Filtration Apparatus',
        'pins': {
            'A': 'Beaker with mixture',
            'B': 'Filter funnel',
            'C': 'Filter paper',
            'D': 'Residue',
            'E': 'Conical flask',
            'F': 'Filtrate',
        },
    },
    'separating_funnel': {
        'title': 'Separating Funnel Setup',
        'pins': {
            'A': 'Separating funnel',
            'B': 'Less dense liquid (Oil)',
            'C': 'Denser liquid (Water)',
            'D': 'Tap (Stopcock)',
            'E': 'Collecting beaker',
        },
    },
    'separation_apparatus': {
        'title': 'Simple Distillation Apparatus',
        'pins': {
            'A': 'Distillation flask',
            'B': 'Heat source',
            'C': 'Thermometer',
            'D': 'Liebig condenser',
            'E': 'Cooling water jacket',
            'F': 'Distillate (Receiver)',
        },
    },
    'candle_jar_experiment': {
        'title': 'Air Supports Burning Experiment',
        'pins': {
            'A': 'Inverted glass jar',
            'B': 'Candle flame',
            'C': 'Trapped air',
            'D': 'Water level rise',
            'E': 'Water trough',
        },
    },
    'heat_transfer': {
        'title': 'Modes of Heat Transfer',
        'pins': {
            'A': 'Conduction (metal handle)',
            'B': 'Convection currents (liquid)',
            'C': 'Radiation (heat waves)',
            'D': 'Heat source (flame)',
            'E': 'Metal pot',
        },
    },
}


def format_labeled_diagram_pin_guide(template_ids: list[str] | None = None) -> str:
    """Return a concise pin-letter guide for selected (or all) curated templates."""
    keys = [t for t in (template_ids or []) if t in LABELED_DIAGRAM_TEMPLATES]
    if not keys:
        keys = list(LABELED_DIAGRAM_TEMPLATES.keys())
    lines = ['Available curated `labeled_diagram` templates and exact pin keys:']
    for key in keys:
        meta = LABELED_DIAGRAM_TEMPLATES[key]
        pin_desc = ', '.join(f'{pin}={name}' for pin, name in meta['pins'].items())
        lines.append(f'- `{key}` ({meta["title"]}): {pin_desc}')
    return '\n'.join(lines)
