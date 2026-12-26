export const BIOLOGY_CELL_AND_PLANT_TEMPLATES = {
  plant_basic: {
    pins: {
      A: { ax: 250, ay: 58, side: 'right', ly: 52 },
      B: { ax: 292, ay: 132, side: 'right', ly: 132 },
      C: { ax: 250, ay: 156, side: 'left', ly: 138 },
      D: { ax: 212, ay: 96, side: 'left', ly: 76 },
      E: { ax: 236, ay: 244, side: 'left', ly: 244 },
      F: { ax: 320, ay: 204, side: 'right', ly: 208 },
    },
    render: () => (
      <g>
        {/* Soil band */}
        <line x1="142" y1="204" x2="358" y2="204" className="qv-axis" />
        <rect x="142" y="204" width="216" height="62" rx="4" className="qv-shaded-soft" opacity="0.5" />
        {/* Tap & branching roots */}
        <path d="M 250 204 C 250 226 248 248 250 264" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M 250 218 C 232 228 214 236 198 252" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
        <path d="M 250 222 C 268 232 288 242 302 256" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
        <path d="M 248 238 C 236 246 226 254 220 262" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M 250 238 C 262 246 274 252 280 260" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        {/* Stem */}
        <path d="M 246 204 L 246 76 Q 250 70 254 76 L 254 204 Z" className="qv-bio-leaf" />
        {/* Leaves */}
        <path d="M 246 168 Q 198 158 188 128 Q 222 126 246 154 Z" className="qv-bio-leaf" />
        <path d="M 254 156 Q 302 146 312 118 Q 278 118 254 142 Z" className="qv-bio-leaf" />
        <path d="M 246 118 Q 208 106 202 84 Q 230 84 246 108 Z" className="qv-bio-leaf" />
        {/* Small fruit/bud */}
        <circle cx="212" cy="96" r="8" className="qv-bio-organ" />
        {/* Flower */}
        {[0, 72, 144, 216, 288].map((deg) => (
          <ellipse
            key={deg}
            cx="250"
            cy="42"
            rx="10"
            ry="15"
            transform={`rotate(${deg} 250 58)`}
            className="qv-bio-organ"
          />
        ))}
        <circle cx="250" cy="58" r="10" className="qv-sun" />
      </g>
    ),
  },

  animal_basic: {
    pins: {
      A: { ax: 184, ay: 112, side: 'left', ly: 82 },
      B: { ax: 198, ay: 90, side: 'left', ly: 44 },
      C: { ax: 256, ay: 132, side: 'right', ly: 96 },
      D: { ax: 214, ay: 196, side: 'left', ly: 204 },
      E: { ax: 298, ay: 200, side: 'right', ly: 210 },
      F: { ax: 332, ay: 126, side: 'right', ly: 56 },
    },
    render: () => (
      <g>
        {/* Ground */}
        <line x1="146" y1="226" x2="354" y2="226" className="qv-grid-line" style={{ strokeOpacity: 0.5 }} />
        {/* Tail */}
        <path d="M 314 134 Q 344 108 338 148" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
        {/* Hindlimb */}
        <path d="M 288 158 L 296 220 Q 302 226 308 220 L 308 158 Z" className="qv-bio-tissue" />
        {/* Forelimb */}
        <path d="M 206 156 L 208 220 Q 214 226 220 220 L 224 156 Z" className="qv-bio-tissue" />
        {/* Trunk */}
        <ellipse cx="262" cy="140" rx="58" ry="34" className="qv-bio-tissue" />
        {/* Neck & Head */}
        <path d="M 202 126 L 194 98 L 224 102 L 228 134 Z" className="qv-bio-tissue" />
        <ellipse cx="188" cy="108" rx="28" ry="20" className="qv-bio-tissue" />
        {/* Ear & Eye */}
        <ellipse cx="198" cy="86" rx="6" ry="12" transform="rotate(-18 198 86)" className="qv-bio-organ" />
        <circle cx="180" cy="104" r="3" className="qv-arrow-head" />
        <path d="M 164 114 Q 160 116 166 118" fill="none" stroke="currentColor" strokeWidth="2" />
      </g>
    ),
  },

  seed_germination: {
    pins: {
      A: { ax: 196, ay: 152, side: 'left', ly: 146 },
      B: { ax: 248, ay: 174, side: 'right', ly: 186 },
      C: { ax: 256, ay: 96, side: 'right', ly: 76 },
      D: { ax: 248, ay: 234, side: 'left', ly: 238 },
      E: { ax: 234, ay: 132, side: 'left', ly: 76 },
      F: { ax: 278, ay: 146, side: 'right', ly: 130 },
    },
    render: () => (
      <g>
        {/* Soil line */}
        <line x1="146" y1="192" x2="354" y2="192" className="qv-dashed" />
        {/* Bean seed body */}
        <path
          d="M 204 166 C 188 126 236 110 278 132 C 306 146 296 196 254 198 C 228 198 214 186 204 166 Z"
          className="qv-bio-organ"
        />
        {/* Inner cotyledon split */}
        <path d="M 228 140 C 246 142 262 158 264 184" fill="none" stroke="currentColor" strokeWidth="1.75" strokeDasharray="3 2" />
        {/* Plumule shoot emerging upwards */}
        <path d="M 234 138 Q 228 104 252 84" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M 252 86 Q 238 64 268 72 Q 266 94 252 86 Z" className="qv-bio-leaf" />
        <path d="M 252 86 Q 272 62 284 82 Q 268 98 252 86 Z" className="qv-bio-leaf" />
        {/* Radicle root growing downwards */}
        <path d="M 242 194 Q 240 222 252 248" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M 244 218 L 228 232" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <path d="M 246 226 L 264 238" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </g>
    ),
  },

  root_systems: {
    pins: {
      A: { ax: 194, ay: 186, side: 'left', ly: 170 },
      B: { ax: 218, ay: 162, side: 'left', ly: 118 },
      C: { ax: 182, ay: 224, side: 'left', ly: 230 },
      D: { ax: 310, ay: 186, side: 'right', ly: 196 },
      E: { ax: 304, ay: 94, side: 'right', ly: 96 },
    },
    render: () => (
      <g>
        {/* Soil divider */}
        <line x1="138" y1="114" x2="362" y2="114" className="qv-axis" />
        <line x1="250" y1="42" x2="250" y2="262" className="qv-dashed" opacity="0.45" />
        {/* Left: Taproot */}
        <rect x="188" y="64" width="12" height="50" className="qv-bio-leaf" />
        <path d="M 194 114 L 194 248" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
        <path d="M 194 140 L 164 166" stroke="currentColor" strokeWidth="2.2" />
        <path d="M 194 152 L 226 176" stroke="currentColor" strokeWidth="2.2" />
        <path d="M 194 182 L 166 206" stroke="currentColor" strokeWidth="1.9" />
        <path d="M 194 196 L 222 220" stroke="currentColor" strokeWidth="1.9" />
        <path d="M 194 216 L 178 232" stroke="currentColor" strokeWidth="1.4" />
        <text x="194" y="268" textAnchor="middle" className="qv-tick">Taproot</text>
        {/* Right: Fibrous roots */}
        <rect x="298" y="64" width="12" height="50" className="qv-bio-leaf" />
        {[-38, -24, -10, 4, 18, 32].map((dx, i) => (
          <path
            key={i}
            d={`M 304 114 Q ${304 + dx * 0.7} 166 ${304 + dx * 1.15} ${212 + (i % 2) * 24}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        ))}
        <text x="304" y="268" textAnchor="middle" className="qv-tick">Fibrous root</text>
      </g>
    ),
  },

  animal_cell: {
    pins: {
      A: { ax: 158, ay: 120, side: 'left', ly: 84 },
      B: { ax: 204, ay: 186, side: 'left', ly: 196 },
      C: { ax: 250, ay: 146, side: 'right', ly: 96 },
      D: { ax: 306, ay: 172, side: 'right', ly: 168 },
      E: { ax: 288, ay: 208, side: 'right', ly: 228 },
    },
    render: () => (
      <g>
        {/* Irregular animal cell membrane */}
        <path
          d="M 156 144 C 154 78 214 58 268 68 C 322 78 354 118 344 174 C 334 226 276 244 220 232 C 168 220 158 192 156 144 Z"
          className="qv-bio-tissue"
          strokeWidth="2.5"
        />
        {/* Nucleus + nucleolus */}
        <circle cx="246" cy="144" r="32" className="qv-nucleus" stroke="currentColor" strokeWidth="2" />
        <circle cx="242" cy="140" r="10" className="qv-shaded-strong" stroke="currentColor" strokeWidth="1.2" />
        {/* Mitochondria */}
        <ellipse cx="304" cy="168" rx="18" ry="9" transform="rotate(-24 304 168)" className="qv-bio-organ" />
        <path d="M 292 172 Q 300 162 308 172 Q 312 162 316 164" fill="none" stroke="currentColor" strokeWidth="1.2" />
        <ellipse cx="196" cy="108" rx="15" ry="7.5" transform="rotate(30 196 108)" className="qv-bio-organ" />
        {/* Small vacuoles */}
        <circle cx="288" cy="208" r="10" className="qv-lab-liquid" stroke="currentColor" strokeWidth="1.4" />
        <circle cx="198" cy="186" r="7" className="qv-lab-liquid" stroke="currentColor" strokeWidth="1.4" />
      </g>
    ),
  },

  plant_cell: {
    pins: {
      A: { ax: 148, ay: 82, side: 'left', ly: 66 },
      B: { ax: 158, ay: 140, side: 'left', ly: 142 },
      C: { ax: 298, ay: 94, side: 'right', ly: 76 },
      D: { ax: 204, ay: 184, side: 'left', ly: 214 },
      E: { ax: 274, ay: 162, side: 'right', ly: 156 },
      F: { ax: 318, ay: 220, side: 'right', ly: 230 },
    },
    render: () => (
      <g>
        {/* Rigid outer cell wall */}
        <rect x="148" y="54" width="204" height="192" rx="16" className="qv-bio-leaf" strokeWidth="4" />
        {/* Inner cell membrane */}
        <rect x="158" y="64" width="184" height="172" rx="12" className="qv-bio-tissue" strokeWidth="1.75" />
        {/* Large central vacuole */}
        <path
          d="M 232 108 C 258 98 308 106 312 150 C 316 196 276 218 238 206 C 218 200 220 120 232 108 Z"
          className="qv-lab-liquid"
          stroke="currentColor"
          strokeWidth="1.75"
        />
        {/* Nucleus pushed to side */}
        <circle cx="198" cy="184" r="22" className="qv-nucleus" stroke="currentColor" strokeWidth="1.8" />
        <circle cx="196" cy="182" r="7" className="qv-shaded-strong" stroke="currentColor" strokeWidth="1.1" />
        {/* Chloroplasts */}
        {[[296, 90], [190, 94], [322, 134], [268, 224]].map(([cx, cy], i) => (
          <g key={i}>
            <ellipse cx={cx} cy={cy} rx="13" ry="7" className="qv-bio-leaf" stroke="currentColor" strokeWidth="1.4" />
            <line x1={cx - 7} y1={cy} x2={cx + 7} y2={cy} stroke="currentColor" strokeWidth="1" />
          </g>
        ))}
      </g>
    ),
  },

  prokaryote_eukaryote: {
    pins: {
      A: { ax: 162, ay: 112, side: 'left', ly: 82 },
      B: { ax: 196, ay: 152, side: 'left', ly: 156 },
      C: { ax: 214, ay: 222, side: 'left', ly: 228 },
      D: { ax: 304, ay: 128, side: 'right', ly: 82 },
      E: { ax: 326, ay: 184, side: 'right', ly: 162 },
      F: { ax: 344, ay: 210, side: 'right', ly: 228 },
    },
    render: () => (
      <g>
        <line x1="250" y1="36" x2="250" y2="264" className="qv-dashed" opacity="0.45" />
        {/* Left: Prokaryote (bacterium) */}
        <rect x="160" y="96" width="66" height="114" rx="33" className="qv-bio-leaf" strokeWidth="2.8" />
        <rect x="168" y="104" width="50" height="98" rx="25" className="qv-component-fill" strokeWidth="1.4" />
        {/* Tangled circular nucleoid DNA */}
        <path d="M 182 142 C 204 128 180 176 206 164 C 216 154 176 160 192 178" fill="none" stroke="currentColor" strokeWidth="2" />
        {/* Flagellum tail */}
        <path d="M 193 210 Q 178 228 206 238 Q 222 244 210 258" fill="none" stroke="currentColor" strokeWidth="2.2" />
        <text x="193" y="72" textAnchor="middle" className="qv-label-bold" style={{ fontSize: '11px' }}>Prokaryote</text>

        {/* Right: Eukaryote */}
        <circle cx="308" cy="154" r="50" className="qv-bio-tissue" strokeWidth="2.2" />
        <circle cx="302" cy="134" r="18" className="qv-nucleus" stroke="currentColor" strokeWidth="1.8" />
        <ellipse cx="326" cy="182" rx="12" ry="6" transform="rotate(-20 326 182)" className="qv-bio-organ" />
        <circle cx="282" cy="176" r="7" className="qv-lab-liquid" stroke="currentColor" strokeWidth="1.2" />
        <text x="308" y="72" textAnchor="middle" className="qv-label-bold" style={{ fontSize: '11px' }}>Eukaryote</text>
      </g>
    ),
  },

  specialized_plant_cells: {
    pins: {
      A: { ax: 186, ay: 86, side: 'left', ly: 82 },
      B: { ax: 186, ay: 196, side: 'left', ly: 204 },
      C: { ax: 306, ay: 94, side: 'right', ly: 86 },
      D: { ax: 306, ay: 196, side: 'right', ly: 204 },
    },
    render: () => (
      <g>
        {/* Top-left: Epidermal brick cells */}
        <g transform="translate(154, 58)">
          <rect x="0" y="0" width="66" height="28" rx="4" className="qv-bio-tissue" />
          <rect x="0" y="28" width="66" height="28" rx="4" className="qv-bio-tissue" />
          <text x="33" y="72" textAnchor="middle" className="qv-tick" style={{ fontSize: '9.5px' }}>I</text>
        </g>
        {/* Bottom-left: Guard cells & stoma */}
        <g transform="translate(186, 196)">
          <path d="M -8 -28 C -28 -24 -28 24 -8 28 C -14 14 -14 -14 -8 -28 Z" className="qv-bio-leaf" />
          <path d="M 8 -28 C 28 -24 28 24 8 28 C 14 14 14 -14 8 -28 Z" className="qv-bio-leaf" />
          <ellipse cx="0" cy="0" rx="5" ry="18" className="qv-component-mask" stroke="currentColor" strokeWidth="1" strokeDasharray="2 2" />
          <text x="0" y="42" textAnchor="middle" className="qv-tick" style={{ fontSize: '9.5px' }}>II</text>
        </g>
        {/* Top-right: Cambium dividing cells */}
        <g transform="translate(274, 62)">
          <rect x="0" y="0" width="62" height="22" className="qv-bio-organ" />
          <rect x="0" y="22" width="62" height="22" className="qv-bio-organ" />
          <circle cx="31" cy="11" r="4" className="qv-nucleus" />
          <circle cx="31" cy="33" r="4" className="qv-nucleus" />
          <text x="31" y="62" textAnchor="middle" className="qv-tick" style={{ fontSize: '9.5px' }}>III</text>
        </g>
        {/* Bottom-right: Xylem hollow vessel with lignin rings */}
        <g transform="translate(284, 162)">
          <rect x="0" y="0" width="44" height="68" className="qv-shaded-accent" stroke="currentColor" strokeWidth="2.4" />
          {[12, 26, 40, 54].map((ry) => (
            <ellipse key={ry} cx="22" cy={ry} rx="21" ry="4" fill="none" stroke="currentColor" strokeWidth="1.8" />
          ))}
          <text x="22" y="82" textAnchor="middle" className="qv-tick" style={{ fontSize: '9.5px' }}>IV</text>
        </g>
      </g>
    ),
  },

  specialized_animal_cells: {
    pins: {
      A: { ax: 190, ay: 90, side: 'left', ly: 82 },
      B: { ax: 190, ay: 196, side: 'left', ly: 204 },
      C: { ax: 306, ay: 90, side: 'right', ly: 86 },
      D: { ax: 306, ay: 196, side: 'right', ly: 204 },
    },
    render: () => (
      <g>
        {/* Top-left: Neuron */}
        <g transform="translate(158, 90)">
          <circle cx="16" cy="0" r="14" className="qv-nucleus" stroke="currentColor" strokeWidth="1.8" />
          <line x1="30" y1="0" x2="72" y2="0" className="qv-wire" style={{ strokeWidth: 3 }} />
          <line x1="6" y1="-10" x2="-6" y2="-20" className="qv-wire" />
          <line x1="6" y1="10" x2="-6" y2="20" className="qv-wire" />
          <line x1="72" y1="0" x2="82" y2="-10" className="qv-wire" />
          <line x1="72" y1="0" x2="82" y2="10" className="qv-wire" />
          <text x="34" y="34" textAnchor="middle" className="qv-tick" style={{ fontSize: '9.5px' }}>I</text>
        </g>
        {/* Bottom-left: Red blood cell */}
        <g transform="translate(190, 196)">
          <circle cx="0" cy="0" r="24" className="qv-bio-organ" strokeWidth="2" />
          <ellipse cx="0" cy="0" rx="11" ry="9" className="qv-shaded-strong" opacity="0.65" />
          <text x="0" y="38" textAnchor="middle" className="qv-tick" style={{ fontSize: '9.5px' }}>II</text>
        </g>
        {/* Top-right: Spindle muscle cell */}
        <g transform="translate(306, 90)">
          <path d="M -42 0 Q 0 -22 42 0 Q 0 22 -42 0 Z" className="qv-bio-organ" strokeWidth="2" />
          <ellipse cx="0" cy="0" rx="10" ry="5" className="qv-nucleus" stroke="currentColor" strokeWidth="1.2" />
          <text x="0" y="32" textAnchor="middle" className="qv-tick" style={{ fontSize: '9.5px' }}>III</text>
        </g>
        {/* Bottom-right: Sperm cell */}
        <g transform="translate(274, 196)">
          <ellipse cx="0" cy="0" rx="14" ry="9" className="qv-nucleus" stroke="currentColor" strokeWidth="1.8" />
          <rect x="14" y="-5" width="12" height="10" rx="3" className="qv-shaded-strong" stroke="currentColor" strokeWidth="1.4" />
          <path d="M 26 0 Q 40 -10 52 0 Q 64 10 74 -2" fill="none" stroke="currentColor" strokeWidth="2" />
          <text x="32" y="34" textAnchor="middle" className="qv-tick" style={{ fontSize: '9.5px' }}>IV</text>
        </g>
      </g>
    ),
  },
};
