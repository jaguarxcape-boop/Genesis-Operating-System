export const HUMAN_SYSTEMS_TEMPLATES = {
  digestive_system: {
    pins: {
      A: { ax: 242, ay: 48, side: 'left', ly: 42 },
      B: { ax: 248, ay: 86, side: 'right', ly: 66 },
      C: { ax: 268, ay: 138, side: 'right', ly: 124 },
      D: { ax: 222, ay: 132, side: 'left', ly: 118 },
      E: { ax: 252, ay: 196, side: 'right', ly: 196 },
      F: { ax: 212, ay: 190, side: 'left', ly: 192 },
      G: { ax: 250, ay: 252, side: 'right', ly: 252 },
    },
    render: () => (
      <g>
        {/* Subtle torso silhouette */}
        <path
          d="M 226 30 C 226 18 274 18 274 30 C 274 52 264 60 264 68 L 298 84 L 306 238 C 306 254 274 262 250 262 C 226 262 194 254 194 238 L 202 84 L 236 68 C 236 60 226 52 226 30 Z"
          className="qv-shaded-soft"
          opacity="0.35"
          stroke="currentColor"
          strokeWidth="1.2"
        />
        {/* Mouth */}
        <ellipse cx="248" cy="48" rx="9" ry="5" className="qv-bio-organ" />
        {/* Oesophagus */}
        <rect x="245" y="53" width="6" height="62" className="qv-bio-tissue" />
        {/* Liver (viewer's left = anatomical right) */}
        <path d="M 206 118 Q 226 106 246 118 Q 238 148 210 144 Z" className="qv-bio-organ" />
        {/* Stomach J-shape */}
        <path d="M 250 112 C 278 112 288 136 274 156 C 262 168 244 162 246 146 C 246 136 256 128 250 112 Z" className="qv-bio-organ" />
        {/* Large intestine frame */}
        <path d="M 212 174 L 288 174 L 288 228 L 250 232 L 250 256" fill="none" stroke="currentColor" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" opacity="0.45" />
        <path d="M 212 174 L 212 228 L 250 232" fill="none" stroke="currentColor" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" opacity="0.45" />
        {/* Small intestine coils */}
        <path
          d="M 226 186 Q 274 182 272 194 Q 228 198 228 208 Q 274 206 272 218 Q 236 220 250 226"
          fill="none"
          className="qv-wire"
          style={{ strokeWidth: 3.5 }}
        />
      </g>
    ),
  },

  respiratory_system: {
    pins: {
      A: { ax: 248, ay: 48, side: 'left', ly: 44 },
      B: { ax: 250, ay: 98, side: 'left', ly: 98 },
      C: { ax: 230, ay: 142, side: 'left', ly: 156 },
      D: { ax: 294, ay: 162, side: 'right', ly: 120 },
      E: { ax: 316, ay: 194, side: 'right', ly: 186 },
      F: { ax: 250, ay: 226, side: 'right', ly: 242 },
    },
    render: () => (
      <g>
        {/* Nasal cavity */}
        <path d="M 238 40 L 262 40 L 258 64 L 242 64 Z" className="qv-bio-organ" />
        {/* Trachea with C-shaped cartilage rings */}
        <rect x="242" y="64" width="16" height="68" className="qv-bio-tissue" />
        {[74, 86, 98, 110, 122].map((ry) => (
          <line key={ry} x1="242" y1={ry} x2="258" y2={ry} stroke="currentColor" strokeWidth="1.5" />
        ))}
        {/* Bronchi */}
        <line x1="246" y1="130" x2="216" y2="152" stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
        <line x1="254" y1="130" x2="284" y2="152" stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
        {/* Left & Right lungs */}
        <path d="M 238 118 C 194 120 176 164 182 214 C 198 220 226 214 238 206 Z" className="qv-bio-organ" strokeWidth="2" />
        <path d="M 262 118 C 306 120 324 164 318 214 C 302 220 274 214 262 206 Z" className="qv-bio-organ" strokeWidth="2" />
        {/* Rib hints on right lung */}
        {[148, 168, 188].map((ry) => (
          <path key={ry} d={`M 268 ${ry} Q 298 ${ry + 6} 316 ${ry + 2}`} fill="none" stroke="currentColor" strokeWidth="1.5" opacity="0.5" />
        ))}
        {/* Dome diaphragm */}
        <path d="M 176 232 Q 250 202 324 232" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
      </g>
    ),
  },

  excretory_system: {
    pins: {
      A: { ax: 204, ay: 102, side: 'left', ly: 96 },
      B: { ax: 250, ay: 82, side: 'right', ly: 76 },
      C: { ax: 218, ay: 162, side: 'left', ly: 166 },
      D: { ax: 250, ay: 220, side: 'right', ly: 208 },
      E: { ax: 250, ay: 258, side: 'right', ly: 256 },
    },
    render: () => (
      <g>
        {/* Central aorta/vena cava trunks */}
        <line x1="244" y1="42" x2="244" y2="178" stroke="currentColor" strokeWidth="4.5" opacity="0.6" />
        <line x1="256" y1="42" x2="256" y2="178" stroke="currentColor" strokeWidth="4.5" opacity="0.4" />
        {/* Branch vessels to kidneys */}
        <line x1="244" y1="98" x2="212" y2="98" stroke="currentColor" strokeWidth="3.2" />
        <line x1="256" y1="108" x2="288" y2="108" stroke="currentColor" strokeWidth="3.2" />
        {/* Bean-shaped kidneys */}
        <path d="M 206 72 C 178 72 178 134 206 134 C 216 134 218 118 212 103 C 218 88 216 72 206 72 Z" className="qv-bio-organ" strokeWidth="2" />
        <path d="M 294 82 C 322 82 322 144 294 144 C 284 144 282 128 288 113 C 282 98 284 82 294 82 Z" className="qv-bio-organ" strokeWidth="2" />
        {/* Ureters */}
        <path d="M 208 116 C 212 156 232 182 242 200" fill="none" stroke="currentColor" strokeWidth="3" />
        <path d="M 292 126 C 288 162 268 184 258 200" fill="none" stroke="currentColor" strokeWidth="3" />
        {/* Urinary bladder */}
        <ellipse cx="250" cy="218" rx="30" ry="22" className="qv-bio-tissue" strokeWidth="2" />
        {/* Urethra */}
        <rect x="246" y="238" width="8" height="28" rx="3" className="qv-bio-tissue" />
      </g>
    ),
  },

  human_heart: {
    pins: {
      A: { ax: 244, ay: 52, side: 'left', ly: 42 },
      B: { ax: 196, ay: 82, side: 'left', ly: 92 },
      C: { ax: 204, ay: 132, side: 'left', ly: 146 },
      D: { ax: 294, ay: 128, side: 'right', ly: 102 },
      E: { ax: 214, ay: 198, side: 'left', ly: 218 },
      F: { ax: 288, ay: 198, side: 'right', ly: 212 },
      G: { ax: 252, ay: 206, side: 'right', ly: 258 },
      H: { ax: 286, ay: 158, side: 'right', ly: 156 },
    },
    render: () => (
      <g>
        {/* Aorta arch */}
        <path d="M 258 106 L 258 58 Q 248 36 226 58 L 226 88" fill="none" stroke="currentColor" strokeWidth="14" strokeLinecap="round" opacity="0.72" />
        {/* Vena cava */}
        <rect x="184" y="64" width="22" height="54" rx="4" className="qv-lab-liquid" stroke="currentColor" strokeWidth="1.8" />
        {/* Heart outer contour */}
        <path
          d="M 186 114 C 168 158 184 226 248 250 C 314 226 330 158 310 112 C 296 86 202 86 186 114 Z"
          className="qv-bio-organ"
          strokeWidth="2.8"
        />
        {/* Four chambers */}
        <path d="M 192 122 Q 218 112 246 122 L 246 154 L 194 154 Z" className="qv-lab-liquid" stroke="currentColor" strokeWidth="1.5" />
        <path d="M 256 122 Q 282 112 304 122 L 302 154 L 256 154 Z" className="qv-bio-tissue" stroke="currentColor" strokeWidth="1.5" />
        <path d="M 196 164 L 244 164 L 244 234 Q 204 212 196 164 Z" className="qv-lab-liquid" stroke="currentColor" strokeWidth="1.5" />
        <path d="M 258 164 L 302 164 Q 296 212 258 234 Z" className="qv-bio-tissue" stroke="currentColor" strokeWidth="1.5" />
        {/* Thick muscular septum */}
        <rect x="244" y="156" width="14" height="82" rx="4" className="qv-shaded-strong" stroke="currentColor" strokeWidth="1.4" />
        {/* Valves */}
        <line x1="208" y1="154" x2="232" y2="162" stroke="currentColor" strokeWidth="2.5" />
        <line x1="270" y1="162" x2="294" y2="154" stroke="currentColor" strokeWidth="2.5" />
      </g>
    ),
  },

  mammalian_tooth: {
    pins: {
      A: { ax: 250, ay: 62, side: 'left', ly: 56 },
      B: { ax: 220, ay: 112, side: 'left', ly: 112 },
      C: { ax: 250, ay: 132, side: 'right', ly: 102 },
      D: { ax: 296, ay: 146, side: 'right', ly: 154 },
      E: { ax: 214, ay: 216, side: 'left', ly: 216 },
      F: { ax: 274, ay: 212, side: 'right', ly: 226 },
    },
    render: () => (
      <g>
        {/* Gum line */}
        <path d="M 152 146 Q 178 134 202 146 L 202 256 L 152 256 Z" className="qv-bio-organ" />
        <path d="M 298 146 Q 322 134 348 146 L 348 256 L 298 256 Z" className="qv-bio-organ" />
        {/* Outer tooth crown (enamel) & roots (cement) */}
        <path
          d="M 196 124 C 194 64 218 46 250 56 C 282 46 306 64 304 124 L 296 154 L 284 248 Q 272 258 264 242 L 250 184 L 236 242 Q 228 258 216 248 L 204 154 Z"
          className="qv-component-fill"
          strokeWidth="2.8"
        />
        {/* Dentine layer */}
        <path
          d="M 210 124 C 210 82 228 66 250 74 C 272 66 290 82 290 124 L 282 152 L 274 226 L 250 166 L 226 226 L 218 152 Z"
          className="qv-shaded-soft"
          stroke="currentColor"
          strokeWidth="1.4"
        />
        {/* Pulp cavity */}
        <path
          d="M 230 126 C 230 100 270 100 270 126 L 266 232 L 258 232 L 256 156 L 244 156 L 242 232 L 234 232 Z"
          className="qv-bio-organ"
          stroke="currentColor"
          strokeWidth="1.3"
        />
        {/* Blood vessels & nerve */}
        <line x1="238" y1="142" x2="238" y2="256" stroke="currentColor" strokeWidth="1.4" strokeDasharray="3 2" />
        <line x1="262" y1="142" x2="262" y2="256" stroke="currentColor" strokeWidth="1.4" strokeDasharray="3 2" />
      </g>
    ),
  },

  tooth_types: {
    pins: {
      A: { ax: 170, ay: 132, side: 'left', ly: 96 },
      B: { ax: 222, ay: 128, side: 'left', ly: 196 },
      C: { ax: 278, ay: 132, side: 'right', ly: 96 },
      D: { ax: 334, ay: 136, side: 'right', ly: 196 },
    },
    render: () => (
      <g>
        {/* Incisor (chisel shape) */}
        <path d="M 156 106 L 184 106 L 180 156 L 174 204 L 166 204 L 160 156 Z" className="qv-component-fill" strokeWidth="2" />
        <text x="170" y="228" textAnchor="middle" className="qv-tick">I</text>
        {/* Canine (pointed) */}
        <path d="M 222 88 L 238 142 L 230 206 L 214 206 L 206 142 Z" className="qv-component-fill" strokeWidth="2" />
        <text x="222" y="228" textAnchor="middle" className="qv-tick">II</text>
        {/* Premolar (two cusps, 1–2 roots) */}
        <path d="M 258 112 Q 268 100 278 114 Q 288 100 298 112 L 296 156 L 288 204 L 278 176 L 268 204 L 260 156 Z" className="qv-component-fill" strokeWidth="2" />
        <text x="278" y="228" textAnchor="middle" className="qv-tick">III</text>
        {/* Molar (broad flat crown, 3 roots) */}
        <path d="M 310 116 Q 320 104 334 114 Q 348 104 358 116 L 356 158 L 350 206 L 340 176 L 334 208 L 328 176 L 318 206 L 312 158 Z" className="qv-component-fill" strokeWidth="2" />
        <text x="334" y="228" textAnchor="middle" className="qv-tick">IV</text>
      </g>
    ),
  },
};
