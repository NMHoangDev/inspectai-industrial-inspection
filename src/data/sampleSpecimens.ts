import type { SpecimenSample } from '../types/inspection';

/**
 * Encodes raw SVG markup into a clean cross-platform data URI
 * compatible with React Native Web <img>, HTML5 Canvas analysis,
 * and print-ready ISO inspection report exports.
 */
function toSvgDataUri(svg: string): string {
  const compact = svg.replace(/\s+/g, ' ').replace(/>\s+</g, '><').trim();
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(compact)}`;
}

// ============================================================================
// 1. HIGH-PRESSURE TURBINE BLADE (Inconel-718 Airfoil — Micro-Crack + TBC Pitting)
//    Canvas: 800 x 540
//    Defect 1 (Crack):   x:0.34..0.52 (272..416), y:0.31..0.49 (167..265)
//    Defect 2 (Pitting): x:0.65..0.79 (520..632), y:0.21..0.37 (113..200)
// ============================================================================
const TURBINE_BLADE_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" width="800" height="540" viewBox="0 0 800 540">
  <defs>
    <radialGradient id="tb-bg" cx="50%" cy="46%" r="65%">
      <stop offset="0%" stop-color="#272D36"/>
      <stop offset="65%" stop-color="#171B22"/>
      <stop offset="100%" stop-color="#0E1116"/>
    </radialGradient>
    <linearGradient id="tb-alloy" x1="0%" y1="0%" x2="100%" y2="85%">
      <stop offset="0%" stop-color="#64748B"/>
      <stop offset="22%" stop-color="#CBD5E1"/>
      <stop offset="42%" stop-color="#94A3B8"/>
      <stop offset="60%" stop-color="#E2E8F0"/>
      <stop offset="82%" stop-color="#64748B"/>
      <stop offset="100%" stop-color="#334155"/>
    </linearGradient>
    <linearGradient id="tb-root" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#475569"/>
      <stop offset="50%" stop-color="#94A3B8"/>
      <stop offset="100%" stop-color="#1E293B"/>
    </linearGradient>
    <radialGradient id="tb-heat-halo" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#92400E" stop-opacity="0.58"/>
      <stop offset="60%" stop-color="#451A03" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#451A03" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="tb-crack-stain" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#1E1B4B" stop-opacity="0.45"/>
      <stop offset="65%" stop-color="#7C2D12" stop-opacity="0.25"/>
      <stop offset="100%" stop-color="#7C2D12" stop-opacity="0"/>
    </radialGradient>
    <pattern id="tb-grid" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#334155" stroke-width="0.6" stroke-opacity="0.35"/>
    </pattern>
  </defs>

  <rect width="800" height="540" fill="url(#tb-bg)"/>
  <rect width="800" height="540" fill="url(#tb-grid)"/>

  <!-- Calibration ruler top -->
  <g stroke="#64748B" stroke-opacity="0.5" stroke-width="1">
    <line x1="40" y1="26" x2="760" y2="26"/>
    <line x1="40" y1="18" x2="40" y2="34"/>
    <line x1="220" y1="20" x2="220" y2="32"/>
    <line x1="400" y1="16" x2="400" y2="36"/>
    <line x1="580" y1="20" x2="580" y2="32"/>
    <line x1="760" y1="18" x2="760" y2="34"/>
  </g>
  <text x="48" y="45" fill="#94A3B8" font-family="monospace" font-size="11">NDT-OPTICAL MACRO // INCONEL-718 STAGE-1 AIRFOIL // SCALE 1:1.25 (mm)</text>

  <!-- Fixture shadow under blade -->
  <path d="M 105 425 L 185 335 C 285 215, 455 118, 692 92 L 732 182 C 585 276, 408 368, 250 432 L 155 485 Z"
        fill="#020617" opacity="0.65" transform="translate(12, 16)"/>

  <!-- Fir-tree dovetail root (lower left) -->
  <path d="M 88 416 L 142 364 L 160 374 L 152 390 L 172 396 L 164 414 L 186 420 L 176 440 L 198 446 L 154 486 L 94 456 Z"
        fill="url(#tb-root)" stroke="#CBD5E1" stroke-width="1.5"/>
  <path d="M 152 346 L 238 418 L 216 446 L 130 372 Z" fill="#475569" stroke="#94A3B8" stroke-width="1.5"/>

  <!-- Main turbine airfoil body -->
  <path d="M 170 356 C 272 222, 444 122, 686 92 C 712 114, 725 148, 722 178 C 562 272, 396 364, 224 416 Z"
        fill="url(#tb-alloy)" stroke="#E2E8F0" stroke-width="2"/>

  <!-- Airfoil camber ridge highlight & brushed alloy texture lines -->
  <path d="M 192 365 C 310 250, 476 164, 706 122" fill="none" stroke="#F8FAFC" stroke-width="3" stroke-opacity="0.45"/>
  <path d="M 210 382 C 330 282, 495 202, 712 152" fill="none" stroke="#334155" stroke-width="2" stroke-opacity="0.35"/>
  <g stroke="#1E293B" stroke-opacity="0.16" stroke-width="1">
    <path d="M 235 335 C 345 235, 490 155, 685 110" fill="none"/>
    <path d="M 255 352 C 368 258, 512 182, 702 138" fill="none"/>
    <path d="M 275 370 C 392 280, 535 208, 714 164" fill="none"/>
  </g>

  <!-- Film cooling micro-holes along leading edge -->
  <g fill="#0F172A" stroke="#475569" stroke-width="1">
    <ellipse cx="242" cy="306" rx="4.2" ry="2.4" transform="rotate(-38 242 306)"/>
    <ellipse cx="268" cy="280" rx="4.2" ry="2.4" transform="rotate(-36 268 280)"/>
    <ellipse cx="296" cy="256" rx="4.2" ry="2.4" transform="rotate(-33 296 256)"/>
    <ellipse cx="326" cy="233" rx="4.2" ry="2.4" transform="rotate(-30 326 233)"/>
    <ellipse cx="358" cy="212" rx="4.2" ry="2.4" transform="rotate(-28 358 212)"/>
    <ellipse cx="392" cy="193" rx="4.2" ry="2.4" transform="rotate(-26 392 193)"/>
    <ellipse cx="428" cy="176" rx="4.2" ry="2.4" transform="rotate(-24 428 176)"/>
    <ellipse cx="466" cy="160" rx="4.2" ry="2.4" transform="rotate(-22 466 160)"/>
  </g>

  <!-- DEFECT 1: Intergranular Surface Fatigue Micro-Crack (x:272..416, y:167..265) -->
  <ellipse cx="348" cy="218" rx="60" ry="38" fill="url(#tb-crack-stain)"/>
  <path d="M 294 248 L 314 234 L 325 239 L 343 221 L 352 225 L 368 205 L 386 196 L 398 184"
        fill="none" stroke="#09090B" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M 294 248 L 314 234 L 325 239 L 343 221 L 352 225 L 368 205 L 386 196 L 398 184"
        fill="none" stroke="#F43F5E" stroke-width="1" stroke-opacity="0.55" stroke-dasharray="3 2"/>
  <path d="M 343 221 L 358 238 L 372 246" fill="none" stroke="#09090B" stroke-width="2.2" stroke-linecap="round"/>
  <path d="M 368 205 L 362 188 L 370 179" fill="none" stroke="#18181B" stroke-width="1.8" stroke-linecap="round"/>

  <!-- DEFECT 2: Thermal Barrier Coating Spallation & Corrosion Pitting (x:520..632, y:113..200) -->
  <ellipse cx="578" cy="158" rx="52" ry="36" fill="url(#tb-heat-halo)"/>
  <g>
    <path d="M 548 156 Q 558 136 582 142 Q 604 148 598 168 Q 584 182 558 176 Q 542 170 548 156 Z"
          fill="#451A03" stroke="#D97706" stroke-width="1.6" stroke-opacity="0.8"/>
    <circle cx="566" cy="156" r="7" fill="#1C1917" stroke="#92400E" stroke-width="1.2"/>
    <circle cx="585" cy="161" r="5.5" fill="#1C1917" stroke="#B45309" stroke-width="1.1"/>
    <circle cx="575" cy="146" r="4" fill="#0C0A09"/>
    <circle cx="608" cy="144" r="4.5" fill="#292524" stroke="#B45309" stroke-width="1"/>
    <circle cx="542" cy="172" r="3.5" fill="#292524" stroke="#92400E" stroke-width="1"/>
    <circle cx="596" cy="176" r="3.2" fill="#1C1917"/>
  </g>

  <!-- Reticle metadata footer -->
  <text x="48" y="514" fill="#64748B" font-family="monospace" font-size="11">SPECIMEN: HP-TB-04 | ALLOY: IN718 | TEMP CYCLE: 4,210 HRS | CAM: BASLER-12MP</text>
</svg>
`;

// ============================================================================
// 2. INDUSTRIAL SMT PCB ASSEMBLY (Solder Bridge on U14 + Tombstoned R42)
//    Canvas: 800 x 540
//    Defect 1 (Solder Bridge): x:0.51..0.64 (408..512), y:0.49..0.64 (265..346)
//    Defect 2 (Tombstoned R42): x:0.19..0.33 (152..264), y:0.21..0.38 (113..205)
// ============================================================================
const SMT_PCB_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" width="800" height="540" viewBox="0 0 800 540">
  <defs>
    <radialGradient id="pcb-mask" cx="48%" cy="46%" r="68%">
      <stop offset="0%" stop-color="#14533C"/>
      <stop offset="65%" stop-color="#0D3B2A"/>
      <stop offset="100%" stop-color="#07251A"/>
    </radialGradient>
    <linearGradient id="ic-body" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#27272A"/>
      <stop offset="50%" stop-color="#18181B"/>
      <stop offset="100%" stop-color="#09090B"/>
    </linearGradient>
    <linearGradient id="solder-sheen" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#F8FAFC"/>
      <stop offset="45%" stop-color="#CBD5E1"/>
      <stop offset="80%" stop-color="#94A3B8"/>
      <stop offset="100%" stop-color="#64748B"/>
    </linearGradient>
    <linearGradient id="gold-pad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#FDE68A"/>
      <stop offset="50%" stop-color="#D97706"/>
      <stop offset="100%" stop-color="#B45309"/>
    </linearGradient>
  </defs>

  <!-- FR-4 Solder mask base -->
  <rect width="800" height="540" fill="url(#pcb-mask)"/>

  <!-- Copper traces under solder mask -->
  <g fill="none" stroke="#1E7A56" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity="0.85">
    <path d="M 40 120 H 150 L 185 155 H 275 L 305 185"/>
    <path d="M 40 142 H 136 L 170 176 H 255 L 290 210"/>
    <path d="M 40 380 H 180 L 230 330 H 300"/>
    <path d="M 40 404 H 196 L 246 354 H 310"/>
    <path d="M 480 232 H 610 L 650 192 H 760"/>
    <path d="M 480 252 H 625 L 665 212 H 760"/>
    <path d="M 480 292 H 632 L 672 332 H 760"/>
    <path d="M 480 312 H 616 L 656 352 H 760"/>
    <path d="M 340 360 V 450 L 380 490 H 540"/>
    <path d="M 370 360 V 438 L 402 470 H 560"/>
    <path d="M 400 360 V 426 L 424 450 H 610"/>
    <path d="M 355 180 V 88 L 395 56 H 660"/>
    <path d="M 385 180 V 104 L 418 74 H 680"/>
  </g>

  <!-- Gold ENIG Vias -->
  <g>
    <circle cx="136" cy="142" r="6" fill="url(#gold-pad)"/><circle cx="136" cy="142" r="2.8" fill="#07251A"/>
    <circle cx="610" cy="232" r="6" fill="url(#gold-pad)"/><circle cx="610" cy="232" r="2.8" fill="#07251A"/>
    <circle cx="632" cy="292" r="6" fill="url(#gold-pad)"/><circle cx="632" cy="292" r="2.8" fill="#07251A"/>
    <circle cx="180" cy="380" r="6" fill="url(#gold-pad)"/><circle cx="180" cy="380" r="2.8" fill="#07251A"/>
    <circle cx="560" cy="470" r="6" fill="url(#gold-pad)"/><circle cx="560" cy="470" r="2.8" fill="#07251A"/>
    <circle cx="660" cy="56" r="6" fill="url(#gold-pad)"/><circle cx="660" cy="56" r="2.8" fill="#07251A"/>
  </g>

  <!-- Mounting fiducial & test points -->
  <circle cx="68" cy="64" r="14" fill="none" stroke="#F8FAFC" stroke-width="1.5" opacity="0.7"/>
  <circle cx="68" cy="64" r="6" fill="url(#gold-pad)"/>
  <text x="92" y="69" fill="#E2E8F0" font-family="monospace" font-size="12" opacity="0.85">AOI-FID1 // PLC-CTRL-REV4.2</text>

  <!-- Central QFP-48 Microcontroller U14 -->
  <!-- Leads top & bottom -->
  <g fill="url(#solder-sheen)" stroke="#475569" stroke-width="0.6">
    <!-- Top pins -->
    <rect x="316" y="168" width="9" height="28" rx="1"/><rect x="334" y="168" width="9" height="28" rx="1"/>
    <rect x="352" y="168" width="9" height="28" rx="1"/><rect x="370" y="168" width="9" height="28" rx="1"/>
    <rect x="388" y="168" width="9" height="28" rx="1"/><rect x="406" y="168" width="9" height="28" rx="1"/>
    <rect x="424" y="168" width="9" height="28" rx="1"/><rect x="442" y="168" width="9" height="28" rx="1"/>
    <!-- Bottom pins -->
    <rect x="316" y="344" width="9" height="28" rx="1"/><rect x="334" y="344" width="9" height="28" rx="1"/>
    <rect x="352" y="344" width="9" height="28" rx="1"/><rect x="370" y="344" width="9" height="28" rx="1"/>
    <rect x="388" y="344" width="9" height="28" rx="1"/><rect x="406" y="344" width="9" height="28" rx="1"/>
    <rect x="424" y="344" width="9" height="28" rx="1"/><rect x="442" y="344" width="9" height="28" rx="1"/>
    <!-- Left pins -->
    <rect x="276" y="210" width="28" height="9" rx="1"/><rect x="276" y="228" width="28" height="9" rx="1"/>
    <rect x="276" y="246" width="28" height="9" rx="1"/><rect x="276" y="264" width="28" height="9" rx="1"/>
    <rect x="276" y="282" width="28" height="9" rx="1"/><rect x="276" y="300" width="28" height="9" rx="1"/>
    <rect x="276" y="318" width="28" height="9" rx="1"/>
    <!-- Right pins -->
    <rect x="462" y="210" width="28" height="9" rx="1"/><rect x="462" y="228" width="28" height="9" rx="1"/>
    <rect x="462" y="246" width="28" height="9" rx="1"/><rect x="462" y="264" width="28" height="9" rx="1"/>
    <rect x="462" y="282" width="28" height="9" rx="1"/><rect x="462" y="300" width="28" height="9" rx="1"/>
    <rect x="462" y="318" width="28" height="9" rx="1"/>
  </g>

  <!-- IC Epoxy package -->
  <rect x="302" y="194" width="162" height="152" rx="6" fill="url(#ic-body)" stroke="#3F3F46" stroke-width="2"/>
  <circle cx="320" cy="212" r="5" fill="#52525B"/>
  <text x="332" y="264" fill="#A1A1AA" font-family="monospace" font-size="14" font-weight="bold">STM32H743</text>
  <text x="332" y="284" fill="#71717A" font-family="monospace" font-size="11">ARM-IND-M7</text>
  <text x="332" y="302" fill="#71717A" font-family="monospace" font-size="10">LOT 2641A</text>
  <text x="274" y="182" fill="#F8FAFC" font-family="monospace" font-size="12">U14</text>

  <!-- Healthy SMD Capacitors & Resistors -->
  <!-- C19 -->
  <rect x="580" y="130" width="54" height="24" rx="2" fill="url(#solder-sheen)"/>
  <rect x="590" y="132" width="34" height="20" rx="1" fill="#A16207"/>
  <text x="586" y="122" fill="#F8FAFC" font-family="monospace" font-size="11">C19</text>
  <!-- R51 -->
  <rect x="580" y="388" width="54" height="24" rx="2" fill="url(#solder-sheen)"/>
  <rect x="590" y="390" width="34" height="20" rx="1" fill="#18181B"/>
  <text x="596" y="404" fill="#E4E4E7" font-family="monospace" font-size="10">103</text>
  <text x="586" y="380" fill="#F8FAFC" font-family="monospace" font-size="11">R51</text>
  <!-- C22 -->
  <rect x="130" y="398" width="56" height="26" rx="2" fill="url(#solder-sheen)"/>
  <rect x="140" y="400" width="36" height="22" rx="1" fill="#92400E"/>
  <text x="136" y="390" fill="#F8FAFC" font-family="monospace" font-size="11">C22</text>

  <!-- DEFECT 1: Fine-Pitch Solder Bridge across Pins 18-20 on U14 right edge (x:408..512, y:265..346) -->
  <ellipse cx="474" cy="306" rx="34" ry="30" fill="#F59E0B" opacity="0.16"/>
  <path d="M 464 280 C 482 276, 496 286, 494 304 C 492 322, 484 334, 466 330 C 454 326, 456 286, 464 280 Z"
        fill="url(#solder-sheen)" stroke="#F8FAFC" stroke-width="1.6"/>
  <ellipse cx="477" cy="298" rx="9" ry="5" fill="#FFFFFF" opacity="0.82" transform="rotate(-18 477 298)"/>
  <circle cx="481" cy="316" r="3.5" fill="#FFFFFF" opacity="0.65"/>

  <!-- DEFECT 2: Tombstoned 0603 SMD Resistor R42 (x:152..264, y:113..205) -->
  <text x="166" y="132" fill="#F8FAFC" font-family="monospace" font-size="12">R42</text>
  <!-- Exposed vacant gold pad on left -->
  <rect x="170" y="150" width="24" height="32" rx="2" fill="url(#gold-pad)" stroke="#FEF08A" stroke-width="1"/>
  <!-- Right pad with pulled solder fillet -->
  <rect x="218" y="150" width="24" height="32" rx="2" fill="url(#solder-sheen)"/>
  <!-- Tilted/Standing Tombstoned Resistor body -->
  <g transform="translate(226, 166) rotate(-58)">
    <rect x="-4" y="-12" width="46" height="24" rx="2" fill="#09090B" stroke="#52525B" stroke-width="1.2"/>
    <rect x="-4" y="-12" width="9" height="24" rx="1" fill="url(#solder-sheen)"/>
    <rect x="33" y="-12" width="9" height="24" rx="1" fill="url(#solder-sheen)"/>
    <text x="10" y="4" fill="#F4F4F5" font-family="monospace" font-size="9">472</text>
  </g>
  <!-- Drop shadow of lifted chip -->
  <ellipse cx="206" cy="176" rx="14" ry="5" fill="#020617" opacity="0.55"/>

  <text x="40" y="516" fill="#6EE7B7" opacity="0.7" font-family="monospace" font-size="11">AOI-SMT LINE 02 | IPC-A-610 CLASS 3 | REFLOW PEAK 246°C | 22 µm/px</text>
</svg>
`;

// ============================================================================
// 3. ASME CARBON STEEL WELD SEAM (Gas Porosity Cluster + Weld Toe Undercut)
//    Canvas: 800 x 540
//    Defect 1 (Porosity): x:0.25..0.42 (200..336), y:0.41..0.58 (221..313)
//    Defect 2 (Undercut): x:0.63..0.83 (504..664), y:0.35..0.48 (189..259)
// ============================================================================
const WELD_SEAM_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" width="800" height="540" viewBox="0 0 800 540">
  <defs>
    <linearGradient id="steel-top" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#475569"/>
      <stop offset="70%" stop-color="#334155"/>
      <stop offset="100%" stop-color="#1E293B"/>
    </linearGradient>
    <linearGradient id="steel-bot" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#1E293B"/>
      <stop offset="30%" stop-color="#334155"/>
      <stop offset="100%" stop-color="#475569"/>
    </linearGradient>
    <linearGradient id="haz-band-top" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#334155" stop-opacity="0"/>
      <stop offset="45%" stop-color="#1D4ED8" stop-opacity="0.22"/>
      <stop offset="80%" stop-color="#92400E" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="#0F172A" stop-opacity="0.7"/>
    </linearGradient>
    <linearGradient id="haz-band-bot" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#0F172A" stop-opacity="0.7"/>
      <stop offset="22%" stop-color="#92400E" stop-opacity="0.34"/>
      <stop offset="60%" stop-color="#1D4ED8" stop-opacity="0.20"/>
      <stop offset="100%" stop-color="#334155" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="weld-crown" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#475569"/>
      <stop offset="28%" stop-color="#94A3B8"/>
      <stop offset="50%" stop-color="#CBD5E1"/>
      <stop offset="74%" stop-color="#64748B"/>
      <stop offset="100%" stop-color="#1E293B"/>
    </linearGradient>
  </defs>

  <!-- Upper & Lower SA-516 Carbon Steel Plates -->
  <rect x="0" y="0" width="800" height="232" fill="url(#steel-top)"/>
  <rect x="0" y="308" width="800" height="232" fill="url(#steel-bot)"/>

  <!-- Mill scale horizontal texture -->
  <g stroke="#94A3B8" stroke-opacity="0.12" stroke-width="1">
    <line x1="0" y1="48" x2="800" y2="48"/><line x1="0" y1="92" x2="800" y2="92"/>
    <line x1="0" y1="138" x2="800" y2="138"/><line x1="0" y1="392" x2="800" y2="392"/>
    <line x1="0" y1="444" x2="800" y2="444"/><line x1="0" y1="488" x2="800" y2="488"/>
  </g>

  <!-- Heat Affected Zones (HAZ) -->
  <rect x="0" y="168" width="800" height="58" fill="url(#haz-band-top)"/>
  <rect x="0" y="314" width="800" height="58" fill="url(#haz-band-bot)"/>

  <!-- Continuous GMAW/TIG Weld Seam Bead -->
  <path d="M 0 226 Q 120 222 240 228 Q 380 222 520 227 Q 660 222 800 226 L 800 314 Q 660 318 520 313 Q 380 318 240 312 Q 120 318 0 314 Z"
        fill="url(#weld-crown)" stroke="#0F172A" stroke-width="2.5"/>

  <!-- Overlapping weld ripple chevrons -->
  <g fill="none" stroke="#E2E8F0" stroke-opacity="0.45" stroke-width="2.4">
    <path d="M 45 230 Q 75 270 45 310"/><path d="M 78 230 Q 108 270 78 310"/>
    <path d="M 111 230 Q 141 270 111 310"/><path d="M 144 230 Q 174 270 144 310"/>
    <path d="M 177 230 Q 207 270 177 310"/><path d="M 210 230 Q 240 270 210 310"/>
    <path d="M 243 230 Q 273 270 243 310"/><path d="M 276 230 Q 306 270 276 310"/>
    <path d="M 309 230 Q 339 270 309 310"/><path d="M 342 230 Q 372 270 342 310"/>
    <path d="M 375 230 Q 405 270 375 310"/><path d="M 408 230 Q 438 270 408 310"/>
    <path d="M 441 230 Q 471 270 441 310"/><path d="M 474 230 Q 504 270 474 310"/>
    <path d="M 507 230 Q 537 270 507 310"/><path d="M 540 230 Q 570 270 540 310"/>
    <path d="M 573 230 Q 603 270 573 310"/><path d="M 606 230 Q 636 270 606 310"/>
    <path d="M 639 230 Q 669 270 639 310"/><path d="M 672 230 Q 702 270 672 310"/>
    <path d="M 705 230 Q 735 270 705 310"/><path d="M 738 230 Q 768 270 738 310"/>
  </g>
  <g fill="none" stroke="#1E293B" stroke-opacity="0.45" stroke-width="1.6">
    <path d="M 50 232 Q 80 270 50 308"/><path d="M 83 232 Q 113 270 83 308"/>
    <path d="M 116 232 Q 146 270 116 308"/><path d="M 149 232 Q 179 270 149 308"/>
    <path d="M 182 232 Q 212 270 182 308"/><path d="M 347 232 Q 377 270 347 308"/>
    <path d="M 380 232 Q 410 270 380 308"/><path d="M 413 232 Q 443 270 413 308"/>
    <path d="M 446 232 Q 476 270 446 308"/><path d="M 479 232 Q 509 270 479 308"/>
    <path d="M 545 232 Q 575 270 545 308"/><path d="M 578 232 Q 608 270 578 308"/>
    <path d="M 611 232 Q 641 270 611 308"/><path d="M 677 232 Q 707 270 677 308"/>
  </g>

  <!-- DEFECT 1: Clustered Surface Gas Porosity Cavities (x:200..336, y:221..313) -->
  <g>
    <ellipse cx="268" cy="268" rx="52" ry="30" fill="#1E293B" opacity="0.35"/>
    <circle cx="236" cy="260" r="9.5" fill="#09090B" stroke="#94A3B8" stroke-width="1.6"/>
    <circle cx="258" cy="248" r="6.5" fill="#09090B" stroke="#CBD5E1" stroke-width="1.3"/>
    <circle cx="264" cy="274" r="11" fill="#09090B" stroke="#94A3B8" stroke-width="1.8"/>
    <circle cx="288" cy="258" r="7.5" fill="#09090B" stroke="#CBD5E1" stroke-width="1.4"/>
    <circle cx="295" cy="284" r="6" fill="#09090B" stroke="#94A3B8" stroke-width="1.2"/>
    <circle cx="312" cy="266" r="8" fill="#09090B" stroke="#CBD5E1" stroke-width="1.4"/>
    <circle cx="242" cy="286" r="5" fill="#09090B" stroke="#94A3B8" stroke-width="1"/>
  </g>

  <!-- DEFECT 2: Weld Toe Undercut Linear Groove (x:504..664, y:189..259) -->
  <path d="M 522 224 C 550 214, 598 212, 648 225 C 632 232, 558 234, 522 224 Z"
        fill="#020617" stroke="#F59E0B" stroke-width="1.2" stroke-opacity="0.55"/>
  <path d="M 526 221 C 555 215, 598 215, 644 222" fill="none" stroke="#94A3B8" stroke-width="1.5" stroke-opacity="0.7"/>

  <!-- Steel plate stencil markings & mm inspection gauge -->
  <text x="42" y="76" fill="#CBD5E1" opacity="0.6" font-family="monospace" font-size="14" font-weight="bold">SA-516 GR.70 // WPS-014 // SEAM PV-12B</text>
  <g stroke="#CBD5E1" stroke-opacity="0.5" stroke-width="1">
    <line x1="60" y1="498" x2="740" y2="498"/>
    <line x1="60" y1="488" x2="60" y2="508"/><line x1="230" y1="490" x2="230" y2="506"/>
    <line x1="400" y1="486" x2="400" y2="510"/><line x1="570" y1="490" x2="570" y2="506"/>
    <line x1="740" y1="488" x2="740" y2="508"/>
  </g>
  <text x="64" y="522" fill="#94A3B8" font-family="monospace" font-size="11">0 mm</text>
  <text x="386" y="522" fill="#94A3B8" font-family="monospace" font-size="11">100 mm</text>
  <text x="708" y="522" fill="#94A3B8" font-family="monospace" font-size="11">200 mm</text>
</svg>
`;

// ============================================================================
// 4. CNC MACHINED 6061-T6 ALUMINUM HOUSING (Bore Burr + Anodizing Coating Void)
//    Canvas: 800 x 540
//    Defect 1 (Dimensional Burr): x:0.52..0.65 (416..520), y:0.49..0.67 (265..362)
//    Defect 2 (Coating Void):     x:0.21..0.36 (168..288), y:0.22..0.38 (119..205)
// ============================================================================
const CNC_HOUSING_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" width="800" height="540" viewBox="0 0 800 540">
  <defs>
    <radialGradient id="cnc-mat" cx="50%" cy="50%" r="70%">
      <stop offset="0%" stop-color="#1E293B"/>
      <stop offset="100%" stop-color="#0F172A"/>
    </radialGradient>
    <linearGradient id="alu-block" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#E2E8F0"/>
      <stop offset="35%" stop-color="#CBD5E1"/>
      <stop offset="68%" stop-color="#F1F5F9"/>
      <stop offset="100%" stop-color="#94A3B8"/>
    </linearGradient>
    <radialGradient id="bore-depth" cx="46%" cy="44%" r="54%">
      <stop offset="0%" stop-color="#020617"/>
      <stop offset="58%" stop-color="#1E293B"/>
      <stop offset="86%" stop-color="#64748B"/>
      <stop offset="100%" stop-color="#CBD5E1"/>
    </radialGradient>
    <linearGradient id="void-patch" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#78716C"/>
      <stop offset="50%" stop-color="#A8A29E"/>
      <stop offset="100%" stop-color="#57534E"/>
    </linearGradient>
  </defs>

  <!-- Metrology granite surface plate -->
  <rect width="800" height="540" fill="url(#cnc-mat)"/>

  <!-- Block shadow -->
  <rect x="132" y="78" width="552" height="398" rx="22" fill="#020617" opacity="0.6"/>

  <!-- Machined 6061-T6 Aluminum Valve Manifold Block -->
  <rect x="122" y="68" width="556" height="404" rx="20" fill="url(#alu-block)" stroke="#F8FAFC" stroke-width="2.5"/>
  <rect x="136" y="82" width="528" height="376" rx="14" fill="none" stroke="#94A3B8" stroke-width="1.5"/>

  <!-- Subtle CNC face-milling swirl toolpath arcs -->
  <g fill="none" stroke="#64748B" stroke-opacity="0.16" stroke-width="1.4">
    <circle cx="240" cy="270" r="140"/><circle cx="240" cy="270" r="165"/>
    <circle cx="400" cy="270" r="175"/><circle cx="560" cy="270" r="145"/>
    <circle cx="560" cy="270" r="170"/>
  </g>

  <!-- 4 Corner M8 Counterbored Bolt Holes -->
  <g>
    <circle cx="176" cy="122" r="22" fill="#94A3B8" stroke="#64748B" stroke-width="2"/>
    <circle cx="176" cy="122" r="13" fill="#0F172A" stroke="#CBD5E1" stroke-width="1.4"/>
    <circle cx="624" cy="122" r="22" fill="#94A3B8" stroke="#64748B" stroke-width="2"/>
    <circle cx="624" cy="122" r="13" fill="#0F172A" stroke="#CBD5E1" stroke-width="1.4"/>
    <circle cx="176" cy="418" r="22" fill="#94A3B8" stroke="#64748B" stroke-width="2"/>
    <circle cx="176" cy="418" r="13" fill="#0F172A" stroke="#CBD5E1" stroke-width="1.4"/>
    <circle cx="624" cy="418" r="22" fill="#94A3B8" stroke="#64748B" stroke-width="2"/>
    <circle cx="624" cy="418" r="13" fill="#0F172A" stroke="#CBD5E1" stroke-width="1.4"/>
  </g>

  <!-- Secondary hydraulic pilot ports -->
  <circle cx="222" cy="270" r="26" fill="#64748B" stroke="#F8FAFC" stroke-width="1.5"/>
  <circle cx="222" cy="270" r="17" fill="#0F172A"/>
  <circle cx="578" cy="270" r="26" fill="#64748B" stroke="#F8FAFC" stroke-width="1.5"/>
  <circle cx="578" cy="270" r="17" fill="#0F172A"/>

  <!-- Main Precision Central Hydraulic Bore (center 400, 270) -->
  <circle cx="400" cy="270" r="118" fill="#94A3B8" stroke="#F8FAFC" stroke-width="2.5"/>
  <circle cx="400" cy="270" r="102" fill="url(#bore-depth)" stroke="#E2E8F0" stroke-width="2"/>
  <circle cx="400" cy="270" r="78" fill="none" stroke="#475569" stroke-width="1.4" stroke-dasharray="6 4"/>
  <circle cx="400" cy="270" r="56" fill="#020617" stroke="#334155" stroke-width="1.5"/>

  <!-- Datum crosshairs -->
  <g stroke="#2563EB" stroke-opacity="0.35" stroke-width="1" stroke-dasharray="6 4">
    <line x1="400" y1="88" x2="400" y2="452"/>
    <line x1="146" y1="270" x2="654" y2="270"/>
  </g>
  <text x="412" y="110" fill="#334155" font-family="monospace" font-size="11" font-weight="bold">DATUM A // Ø64.00 ±0.02 mm</text>

  <!-- DEFECT 1: Unremoved Machining Burr protruding on Bore Chamfer (x:416..520, y:265..362) -->
  <g>
    <path d="M 484 292 L 502 301 L 480 314 L 496 325 L 468 334 L 478 346 L 450 342 L 456 324 L 470 312 Z"
          fill="#F8FAFC" stroke="#18181B" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M 484 292 L 472 306 L 462 328 L 450 342" fill="none" stroke="#64748B" stroke-width="2"/>
    <path d="M 476 318 L 493 324" fill="none" stroke="#09090B" stroke-width="1.4"/>
  </g>

  <!-- DEFECT 2: Type-III Hard Anodizing Coating Void on Flange (x:168..288, y:119..205) -->
  <g>
    <path d="M 192 152 C 208 134, 246 132, 266 150 C 276 164, 268 186, 242 190 C 216 194, 184 182, 188 164 Z"
          fill="url(#void-patch)" stroke="#44403C" stroke-width="2" stroke-dasharray="4 2"/>
    <path d="M 206 160 C 222 148, 246 150, 254 166 C 244 178, 214 178, 206 160 Z"
          fill="#D6D3D1" opacity="0.65"/>
    <circle cx="222" cy="166" r="3" fill="#44403C"/>
    <circle cx="242" cy="158" r="2.5" fill="#44403C"/>
  </g>

  <text x="48" y="514" fill="#94A3B8" font-family="monospace" font-size="11">PART: HYD-MNF-6061T6 | CELL: 5-AXIS CNC-09 | ISO 2768-f | TELECENTRIC VISION</text>
</svg>
`;

export const SAMPLE_SPECIMENS: SpecimenSample[] = [
  {
    id: 'spec-turbine-blade',
    title: 'HP Turbine Blade Stage-1',
    subtitle: 'Inconel-718 airfoil — leading-edge fatigue crack & TBC thermal pitting',
    assetType: 'Turbine Blade',
    assetId: 'asset-01',
    checklistId: 'chk-iso9001-surface',
    imageUri: toSvgDataUri(TURBINE_BLADE_SVG),
    width: 800,
    height: 540,
    expectedDefects: [
      {
        label: 'Leading-Edge Fatigue Micro-Crack',
        category: 'surface_crack',
        severity: 'critical',
        confidence: 0.94,
        bbox: { x: 0.34, y: 0.31, width: 0.18, height: 0.18 },
        isoCode: 'ISO-9001-NDT-04',
        rootCause:
          'High-cycle thermomechanical fatigue initiating at film-cooling hole stress concentrator under 980°C cyclic load.',
        recommendedAction:
          'Quarantine Stage-1 rotor blade immediately (NCR). Perform Fluorescent Penetrant Inspection (FPI) and replace airfoil.',
      },
      {
        label: 'TBC Thermal Spallation & Pitting',
        category: 'corrosion',
        severity: 'major',
        confidence: 0.89,
        bbox: { x: 0.65, y: 0.21, width: 0.14, height: 0.16 },
        isoCode: 'ISO-14919-TBC-2.2',
        rootCause:
          'Hot-corrosion sulfidation and localized Thermal Barrier Coating delamination from fuel trace sulfur ingress.',
        recommendedAction:
          'Measure pit depth via laser profilometer; schedule TBC strip-and-recoat if substrate loss exceeds 0.15 mm.',
      },
    ],
  },
  {
    id: 'spec-smt-pcb',
    title: 'PLC Controller SMT PCB',
    subtitle: 'IPC-A-610 Class 3 board — QFP-48 solder bridge & tombstoned R42',
    assetType: 'SMT PCB Assembly',
    assetId: 'asset-04',
    checklistId: 'chk-ipc-a-610-pcb',
    imageUri: toSvgDataUri(SMT_PCB_SVG),
    width: 800,
    height: 540,
    expectedDefects: [
      {
        label: 'QFP Fine-Pitch Solder Bridge (U14)',
        category: 'solder_bridge',
        severity: 'critical',
        confidence: 0.96,
        bbox: { x: 0.51, y: 0.49, width: 0.13, height: 0.15 },
        isoCode: 'IPC-A-610-8.3.5.7',
        rootCause:
          'Excess solder paste aperture volume on stencil print combined with insufficient reflow soak duration.',
        recommendedAction:
          'Quarantine PCB lot. Clear solder bridge with fine desoldering braid under stereo microscope and verify pin isolation.',
      },
      {
        label: 'Tombstoned 0603 Resistor (R42)',
        category: 'misalignment',
        severity: 'major',
        confidence: 0.91,
        bbox: { x: 0.19, y: 0.21, width: 0.14, height: 0.17 },
        isoCode: 'IPC-A-610-8.3.2.1',
        rootCause:
          'Asymmetric thermal pad mass creating uneven wetting surface tension during vapor-phase reflow ramp.',
        recommendedAction:
          'Rework R42 with precision hot-air station; audit thermal relief spokes on ground-plane pad in Gerber Rev 4.3.',
      },
    ],
  },
  {
    id: 'spec-weld-seam',
    title: 'ASME Pressure Vessel Weld Seam',
    subtitle: 'SA-516 Gr.70 carbon steel seam — clustered gas porosity & toe undercut',
    assetType: 'Pressure Vessel Weld',
    assetId: 'asset-02',
    checklistId: 'chk-aws-d11-weld',
    imageUri: toSvgDataUri(WELD_SEAM_SVG),
    width: 800,
    height: 540,
    expectedDefects: [
      {
        label: 'Clustered Surface Gas Porosity',
        category: 'weld_porosity',
        severity: 'critical',
        confidence: 0.93,
        bbox: { x: 0.25, y: 0.41, width: 0.17, height: 0.17 },
        isoCode: 'AWS-D1.1-6.1-POR',
        rootCause:
          'Ar/CO2 shielding gas turbulence caused by ambient draft and residual mill scale along bevel edge.',
        recommendedAction:
          'Gouge out 65 mm weld segment to sound metal, verify gas flowmeter (18 L/min), re-weld per WPS-014 and verify via UT.',
      },
      {
        label: 'Weld Toe Undercut Groove (>1.0 mm)',
        category: 'surface_crack',
        severity: 'major',
        confidence: 0.87,
        bbox: { x: 0.63, y: 0.35, width: 0.2, height: 0.13 },
        isoCode: 'AWS-D1.1-T6.1-UC',
        rootCause:
          'Excessive arc travel speed and high amperage causing base-metal washout along upper fusion boundary.',
        recommendedAction:
          'Grind toe notch smooth and apply temper stringer pass; re-verify undercut gauge depth <= 0.8 mm.',
      },
    ],
  },
  {
    id: 'spec-cnc-housing',
    title: 'CNC 6061-T6 Aluminum Housing',
    subtitle: 'Hydraulic valve manifold — bore rim burr & Type-III anodizing void',
    assetType: 'CNC Aluminum Housing',
    assetId: 'asset-06',
    checklistId: 'chk-cnc-tolerance',
    imageUri: toSvgDataUri(CNC_HOUSING_SVG),
    width: 800,
    height: 540,
    expectedDefects: [
      {
        label: 'Precision Bore Chamfer Burr',
        category: 'dimensional_burr',
        severity: 'major',
        confidence: 0.92,
        bbox: { x: 0.52, y: 0.49, width: 0.13, height: 0.18 },
        isoCode: 'ISO-13715-BURR-02',
        rootCause:
          'Worn carbide boring insert on finishing pass #3 producing plastic tear-out at exit chamfer.',
        recommendedAction:
          'Index finishing insert on Spindle T04; deburr bore lip via ceramic cross-hole brush and gauge O-ring land.',
      },
      {
        label: 'Hard-Anodizing Coating Void',
        category: 'coating_void',
        severity: 'minor',
        confidence: 0.85,
        bbox: { x: 0.21, y: 0.22, width: 0.15, height: 0.16 },
        isoCode: 'MIL-A-8625-TYPE3',
        rootCause:
          'Residual CNC coolant film trapped on sealing flange prior to sulfuric acid anodizing tank immersion.',
        recommendedAction:
          'Audit alkaline degreasing tank titration; spot-treat with chromate conversion or re-anodize lot.',
      },
    ],
  },
];

export function getSpecimenById(id: string): SpecimenSample | undefined {
  return SAMPLE_SPECIMENS.find((sample) => sample.id === id);
}
