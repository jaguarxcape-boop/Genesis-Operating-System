export const CHEMISTRY_AND_PHYSICS_LAB_TEMPLATES = {
  filtration_setup: {
    pins: {
      A: { ax: 182, ay: 68, side: 'left', ly: 56 },
      B: { ax: 214, ay: 126, side: 'left', ly: 132 },
      C: { ax: 282, ay: 122, side: 'right', ly: 96 },
      D: { ax: 250, ay: 138, side: 'left', ly: 202 },
      E: { ax: 286, ay: 206, side: 'right', ly: 176 },
      F: { ax: 252, ay: 242, side: 'right', ly: 242 },
    },
    render: () => (
      <g>
        {/* Pouring beaker */}
        <g transform="rotate(32 186 72)">
          <rect x="160" y="38" width="46" height="58" className="qv-lab-glass" />
          <rect x="162" y="64" width="42" height="30" className="qv-shaded-strong" opacity="0.55" />
        </g>
        {/* Pouring stream */}
        <line x1="210" y1="84" x2="246" y2="124" stroke="currentColor" strokeWidth="2.5" strokeDasharray="4 2" />
        {/* Conical flask */}
        <path d="M 238 176 L 262 176 L 296 254 L 204 254 Z" className="qv-lab-glass" />
        {/* Filtrate liquid */}
        <path d="M 216 226 L 284 226 L 294 252 L 206 252 Z" className="qv-lab-liquid" />
        {/* Filter funnel */}
        <polygon points="206,104 294,104 258,158 258,196 242,196 242,158" className="qv-lab-glass" />
        {/* Folded filter paper cone */}
        <polygon points="216,108 284,108 250,158" className="qv-shaded-soft" stroke="currentColor" strokeWidth="1.4" strokeDasharray="4 2" />
        {/* Residue dots */}
        {[[242, 134], [250, 140], [258, 134], [248, 148], [254, 146]].map(([dx, dy], i) => (
          <circle key={i} cx={dx} cy={dy} r="3" className="qv-arrow-head" />
        ))}
        {/* Dripping filtrate */}
        <circle cx="250" cy="208" r="2.8" className="qv-point" />
        <circle cx="250" cy="220" r="2.8" className="qv-point" />
      </g>
    ),
  },

  separating_funnel: {
    pins: {
      A: { ax: 214, ay: 68, side: 'left', ly: 62 },
      B: { ax: 288, ay: 96, side: 'right', ly: 86 },
      C: { ax: 274, ay: 146, side: 'right', ly: 152 },
      D: { ax: 262, ay: 192, side: 'left', ly: 194 },
      E: { ax: 278, ay: 238, side: 'right', ly: 238 },
    },
    render: () => (
      <g>
        {/* Stopper */}
        <rect x="238" y="34" width="24" height="14" rx="2" className="qv-shaded-strong" stroke="currentColor" strokeWidth="1.6" />
        {/* Pear-shaped separating funnel */}
        <path d="M 240 48 C 194 74 198 140 242 174 L 242 214 L 258 214 L 258 174 C 302 140 306 74 260 48 Z" className="qv-lab-glass" />
        {/* Upper less-dense layer (Oil) */}
        <path d="M 210 88 L 290 88 C 292 104 290 116 286 126 L 214 126 C 210 116 208 104 210 88 Z" className="qv-sun" opacity="0.55" />
        {/* Lower denser layer (Water) */}
        <path d="M 214 126 L 286 126 C 278 146 268 162 256 172 L 244 172 C 232 162 222 146 214 126 Z" className="qv-lab-liquid" />
        {/* Interface line */}
        <line x1="214" y1="126" x2="286" y2="126" stroke="currentColor" strokeWidth="1.6" />
        {/* Tap / Stopcock */}
        <rect x="236" y="186" width="28" height="10" rx="2" className="qv-shaded-strong" stroke="currentColor" strokeWidth="1.6" />
        <line x1="264" y1="191" x2="276" y2="191" stroke="currentColor" strokeWidth="3.5" />
        {/* Collecting beaker */}
        <path d="M 224 218 L 224 256 L 276 256 L 276 218" className="qv-lab-glass" />
        <rect x="226" y="238" width="48" height="16" className="qv-lab-liquid" />
      </g>
    ),
  },

  separation_apparatus: {
    pins: {
      A: { ax: 168, ay: 170, side: 'left', ly: 136 },
      B: { ax: 176, ay: 244, side: 'left', ly: 242 },
      C: { ax: 176, ay: 68, side: 'left', ly: 66 },
      D: { ax: 266, ay: 138, side: 'right', ly: 86 },
      E: { ax: 274, ay: 164, side: 'right', ly: 158 },
      F: { ax: 336, ay: 238, side: 'right', ly: 238 },
    },
    render: () => (
      <g>
        {/* Heat source flame */}
        <path d="M 176 226 Q 186 244 176 256 Q 166 244 176 226 Z" className="qv-lab-flame" />
        {/* Round-bottom distillation flask */}
        <circle cx="176" cy="184" r="34" className="qv-lab-glass" />
        <path d="M 146 196 A 34 34 0 0 0 206 196 Z" className="qv-lab-liquid" />
        <rect x="166" y="106" width="20" height="48" className="qv-lab-glass" />
        {/* Thermometer */}
        <rect x="173" y="48" width="6" height="82" rx="3" className="qv-component-fill" />
        <circle cx="176" cy="132" r="4.5" className="qv-bio-organ" />
        {/* Side delivery tube */}
        <polyline points="186,120 210,120 326,184 326,214" fill="none" className="qv-wire" style={{ strokeWidth: 4 }} />
        {/* Liebig condenser water jacket */}
        <polygon points="218,112 310,162 300,180 208,130" className="qv-lab-liquid" stroke="currentColor" strokeWidth="1.6" />
        {/* Receiving conical flask */}
        <path d="M 316 206 L 336 206 L 352 254 L 300 254 Z" className="qv-lab-glass" />
        <path d="M 306 238 L 346 238 L 350 252 L 302 252 Z" className="qv-lab-liquid" />
      </g>
    ),
  },

  candle_jar_experiment: {
    pins: {
      A: { ax: 210, ay: 86, side: 'left', ly: 76 },
      B: { ax: 250, ay: 158, side: 'left', ly: 152 },
      C: { ax: 280, ay: 98, side: 'right', ly: 82 },
      D: { ax: 288, ay: 204, side: 'right', ly: 174 },
      E: { ax: 326, ay: 234, side: 'right', ly: 238 },
    },
    render: () => (
      <g>
        {/* Water trough */}
        <path d="M 164 206 L 164 256 L 336 256 L 336 206" className="qv-lab-glass" strokeWidth="2.5" />
        <rect x="166" y="218" width="168" height="36" className="qv-lab-liquid" />
        {/* Inverted glass jar */}
        <path d="M 210 250 L 210 74 Q 210 56 250 56 Q 290 56 290 74 L 290 250" className="qv-lab-glass" strokeWidth="2.4" />
        {/* Raised water level inside jar */}
        <rect x="212" y="196" width="76" height="54" className="qv-lab-liquid" />
        <line x1="210" y1="196" x2="290" y2="196" stroke="currentColor" strokeWidth="1.6" strokeDasharray="3 2" />
        {/* Candle & flame */}
        <rect x="242" y="176" width="16" height="74" rx="2" className="qv-component-fill" />
        <path d="M 250 144 Q 260 162 250 174 Q 240 162 250 144 Z" className="qv-lab-flame" />
      </g>
    ),
  },

  heat_transfer: {
    pins: {
      A: { ax: 316, ay: 146, side: 'right', ly: 96 },
      B: { ax: 244, ay: 162, side: 'left', ly: 96 },
      C: { ax: 186, ay: 224, side: 'left', ly: 214 },
      D: { ax: 244, ay: 240, side: 'right', ly: 246 },
      E: { ax: 288, ay: 194, side: 'right', ly: 178 },
    },
    render: () => (
      <g>
        {/* Heat source flame */}
        <path d="M 244 218 Q 258 242 244 256 Q 230 242 244 218 Z" className="qv-lab-flame" />
        <path d="M 224 228 Q 232 244 224 254 Q 216 244 224 228 Z" className="qv-lab-flame" opacity="0.8" />
        <path d="M 264 228 Q 272 244 264 254 Q 256 244 264 228 Z" className="qv-lab-flame" opacity="0.8" />
        {/* Radiation wavy lines */}
        <path d="M 206 218 Q 194 210 182 222 Q 170 234 158 224" fill="none" stroke="currentColor" strokeWidth="1.8" strokeDasharray="4 2" />
        <path d="M 206 236 Q 194 228 182 240" fill="none" stroke="currentColor" strokeWidth="1.8" strokeDasharray="4 2" />
        {/* Metal pot */}
        <rect x="196" y="132" width="96" height="80" rx="6" className="qv-lab-glass" strokeWidth="2.8" />
        {/* Water inside */}
        <rect x="199" y="146" width="90" height="63" className="qv-lab-liquid" />
        {/* Metal handle (conduction) */}
        <rect x="292" y="140" width="56" height="12" rx="4" className="qv-shaded-strong" stroke="currentColor" strokeWidth="2" />
        {/* Convection circular arrows */}
        <path d="M 226 196 C 218 166 236 156 244 166" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="M 262 196 C 270 166 252 156 244 166" fill="none" stroke="currentColor" strokeWidth="1.8" />
      </g>
    ),
  },
};
