import { classifyMuscleVolume, ALL_MUSCLE_GROUPS } from '../engine/analytics.js';

/**
 * Renders side-by-side Anterior (Front) & Posterior (Back) interactive SVG anatomical figures,
 * plus a legend and muscle-by-muscle volume breakdown bars.
 */
export function renderBodyHeatmapSectionHtml({ totals, selectedMuscle = null }) {
  const fillFor = (m) => classifyMuscleVolume(totals[m] || 0).color;
  const strokeFor = (m) => (selectedMuscle === m ? '#FFFFFF' : '#0B0F19');
  const strokeW = (m) => (selectedMuscle === m ? '2.2' : '1.2');

  // Ordered muscle breakdown descending by sets
  const sortedMuscles = ALL_MUSCLE_GROUPS.slice().sort(
    (a, b) => (totals[b] || 0) - (totals[a] || 0)
  );

  return `
    <div class="heatmap-stage">
      <div class="heatmap-figures-grid">
        <!-- ANTERIOR (FRONT) -->
        <div class="heatmap-figure-col">
          <span class="heatmap-view-lbl">FRONT</span>
          <svg class="anatomy-svg" viewBox="0 0 180 360" role="img" aria-label="Front Muscle Volume Map">
            <!-- Head & Neck Reference Silhouette -->
            <circle cx="90" cy="28" r="17" fill="#141B29" stroke="#26324B" stroke-width="1.2" />
            <rect x="82" y="45" width="16" height="11" rx="3" fill="#141B29" />

            <!-- Upper Traps Hint -->
            <polygon data-muscle="Upper Back" points="82,50 62,58 78,60" fill="${fillFor('Upper Back')}" stroke="${strokeFor('Upper Back')}" stroke-width="${strokeW('Upper Back')}" />
            <polygon data-muscle="Upper Back" points="98,50 118,58 102,60" fill="${fillFor('Upper Back')}" stroke="${strokeFor('Upper Back')}" stroke-width="${strokeW('Upper Back')}" />

            <!-- Side Delts (Outer Caps) -->
            <path data-muscle="Side Delts" d="M60,59 C47,63 43,78 47,92 L57,89 C56,77 58,68 63,62 Z" fill="${fillFor('Side Delts')}" stroke="${strokeFor('Side Delts')}" stroke-width="${strokeW('Side Delts')}" />
            <path data-muscle="Side Delts" d="M120,59 C133,63 137,78 133,92 L123,89 C124,77 122,68 117,62 Z" fill="${fillFor('Side Delts')}" stroke="${strokeFor('Side Delts')}" stroke-width="${strokeW('Side Delts')}" />

            <!-- Front Delts -->
            <path data-muscle="Front Delts" d="M63,60 L74,62 L68,87 L57,88 C57,76 59,66 63,60 Z" fill="${fillFor('Front Delts')}" stroke="${strokeFor('Front Delts')}" stroke-width="${strokeW('Front Delts')}" />
            <path data-muscle="Front Delts" d="M117,60 L106,62 L112,87 L123,88 C123,76 121,66 117,60 Z" fill="${fillFor('Front Delts')}" stroke="${strokeFor('Front Delts')}" stroke-width="${strokeW('Front Delts')}" />

            <!-- Chest (Pectorals) -->
            <path data-muscle="Chest" d="M74,61 L89,61 L89,95 C80,97 70,94 67,86 Z" fill="${fillFor('Chest')}" stroke="${strokeFor('Chest')}" stroke-width="${strokeW('Chest')}" />
            <path data-muscle="Chest" d="M106,61 L91,61 L91,95 C100,97 110,94 113,86 Z" fill="${fillFor('Chest')}" stroke="${strokeFor('Chest')}" stroke-width="${strokeW('Chest')}" />

            <!-- Front Lats Flare -->
            <path data-muscle="Lats" d="M67,88 L72,96 L70,126 L63,112 Z" fill="${fillFor('Lats')}" stroke="${strokeFor('Lats')}" stroke-width="${strokeW('Lats')}" />
            <path data-muscle="Lats" d="M113,88 L108,96 L110,126 L117,112 Z" fill="${fillFor('Lats')}" stroke="${strokeFor('Lats')}" stroke-width="${strokeW('Lats')}" />

            <!-- Abs & Core (Rectus + Obliques + Serratus) -->
            <path data-muscle="Abs" d="M73,96 L107,96 L105,162 L90,168 L75,162 Z" fill="${fillFor('Abs')}" stroke="${strokeFor('Abs')}" stroke-width="${strokeW('Abs')}" />
            <line x1="90" y1="98" x2="90" y2="164" stroke="#0B0F19" stroke-width="1" pointer-events="none" />
            <line x1="75" y1="115" x2="105" y2="115" stroke="#0B0F19" stroke-width="1" pointer-events="none" />
            <line x1="75" y1="134" x2="105" y2="134" stroke="#0B0F19" stroke-width="1" pointer-events="none" />

            <!-- Biceps -->
            <path data-muscle="Biceps" d="M47,93 L61,90 L58,125 L44,124 C42,112 43,102 47,93 Z" fill="${fillFor('Biceps')}" stroke="${strokeFor('Biceps')}" stroke-width="${strokeW('Biceps')}" />
            <path data-muscle="Biceps" d="M133,93 L119,90 L122,125 L136,124 C138,112 137,102 133,93 Z" fill="${fillFor('Biceps')}" stroke="${strokeFor('Biceps')}" stroke-width="${strokeW('Biceps')}" />

            <!-- Forearms -->
            <path data-muscle="Forearms" d="M43,126 L57,127 L51,168 L39,166 C38,150 39,138 43,126 Z" fill="${fillFor('Forearms')}" stroke="${strokeFor('Forearms')}" stroke-width="${strokeW('Forearms')}" />
            <path data-muscle="Forearms" d="M137,126 L123,127 L129,168 L141,166 C142,150 141,138 137,126 Z" fill="${fillFor('Forearms')}" stroke="${strokeFor('Forearms')}" stroke-width="${strokeW('Forearms')}" />

            <!-- Quads & Adductors -->
            <path data-muscle="Quads" d="M72,165 L88,170 L85,248 L67,246 C63,216 65,188 72,165 Z" fill="${fillFor('Quads')}" stroke="${strokeFor('Quads')}" stroke-width="${strokeW('Quads')}" />
            <path data-muscle="Quads" d="M108,165 L92,170 L95,248 L113,246 C117,216 115,188 108,165 Z" fill="${fillFor('Quads')}" stroke="${strokeFor('Quads')}" stroke-width="${strokeW('Quads')}" />

            <!-- Knees Neutral -->
            <rect x="68" y="250" width="16" height="15" rx="4" fill="#141B29" />
            <rect x="96" y="250" width="16" height="15" rx="4" fill="#141B29" />

            <!-- Front Calves / Tibialis -->
            <path data-muscle="Calves" d="M68,268 L84,268 L80,332 L70,332 C65,306 65,286 68,268 Z" fill="${fillFor('Calves')}" stroke="${strokeFor('Calves')}" stroke-width="${strokeW('Calves')}" />
            <path data-muscle="Calves" d="M112,268 L96,268 L100,332 L110,332 C115,306 115,286 112,268 Z" fill="${fillFor('Calves')}" stroke="${strokeFor('Calves')}" stroke-width="${strokeW('Calves')}" />
          </svg>
        </div>

        <!-- POSTERIOR (BACK) -->
        <div class="heatmap-figure-col">
          <span class="heatmap-view-lbl">BACK</span>
          <svg class="anatomy-svg" viewBox="0 0 180 360" role="img" aria-label="Back Muscle Volume Map">
            <!-- Head & Neck -->
            <circle cx="90" cy="28" r="17" fill="#141B29" stroke="#26324B" stroke-width="1.2" />
            <rect x="82" y="45" width="16" height="9" rx="3" fill="#141B29" />

            <!-- Upper Back (Traps & Rhomboids) -->
            <polygon data-muscle="Upper Back" points="90,50 66,58 76,102 90,110 104,102 114,58" fill="${fillFor('Upper Back')}" stroke="${strokeFor('Upper Back')}" stroke-width="${strokeW('Upper Back')}" />

            <!-- Side Delts (Outer) -->
            <path data-muscle="Side Delts" d="M58,59 C46,64 43,78 47,91 L56,88 C55,77 56,67 61,61 Z" fill="${fillFor('Side Delts')}" stroke="${strokeFor('Side Delts')}" stroke-width="${strokeW('Side Delts')}" />
            <path data-muscle="Side Delts" d="M122,59 C134,64 137,78 133,91 L124,88 C125,77 124,67 119,61 Z" fill="${fillFor('Side Delts')}" stroke="${strokeFor('Side Delts')}" stroke-width="${strokeW('Side Delts')}" />

            <!-- Rear Delts -->
            <path data-muscle="Rear Delts" d="M65,60 L72,82 L57,87 C57,75 60,66 65,60 Z" fill="${fillFor('Rear Delts')}" stroke="${strokeFor('Rear Delts')}" stroke-width="${strokeW('Rear Delts')}" />
            <path data-muscle="Rear Delts" d="M115,60 L108,82 L123,87 C123,75 120,66 115,60 Z" fill="${fillFor('Rear Delts')}" stroke="${strokeFor('Rear Delts')}" stroke-width="${strokeW('Rear Delts')}" />

            <!-- Lats (V-Taper Wings) -->
            <path data-muscle="Lats" d="M72,84 L76,103 L83,138 L72,135 L64,96 Z" fill="${fillFor('Lats')}" stroke="${strokeFor('Lats')}" stroke-width="${strokeW('Lats')}" />
            <path data-muscle="Lats" d="M108,84 L104,103 L97,138 L108,135 L116,96 Z" fill="${fillFor('Lats')}" stroke="${strokeFor('Lats')}" stroke-width="${strokeW('Lats')}" />

            <!-- Lower Back (Spinal Erectors) -->
            <polygon data-muscle="Lower Back" points="83,110 97,110 102,154 90,160 78,154" fill="${fillFor('Lower Back')}" stroke="${strokeFor('Lower Back')}" stroke-width="${strokeW('Lower Back')}" />

            <!-- Triceps -->
            <path data-muscle="Triceps" d="M47,92 L61,89 L58,126 L44,125 C42,113 43,101 47,92 Z" fill="${fillFor('Triceps')}" stroke="${strokeFor('Triceps')}" stroke-width="${strokeW('Triceps')}" />
            <path data-muscle="Triceps" d="M133,92 L119,89 L122,126 L136,125 C138,113 137,101 133,92 Z" fill="${fillFor('Triceps')}" stroke="${strokeFor('Triceps')}" stroke-width="${strokeW('Triceps')}" />

            <!-- Back Forearms -->
            <path data-muscle="Forearms" d="M43,127 L57,128 L51,168 L39,166 Z" fill="${fillFor('Forearms')}" stroke="${strokeFor('Forearms')}" stroke-width="${strokeW('Forearms')}" />
            <path data-muscle="Forearms" d="M137,127 L123,128 L129,168 L141,166 Z" fill="${fillFor('Forearms')}" stroke="${strokeFor('Forearms')}" stroke-width="${strokeW('Forearms')}" />

            <!-- Glutes -->
            <path data-muscle="Glutes" d="M73,155 L89,161 L89,195 L69,192 C66,178 68,165 73,155 Z" fill="${fillFor('Glutes')}" stroke="${strokeFor('Glutes')}" stroke-width="${strokeW('Glutes')}" />
            <path data-muscle="Glutes" d="M107,155 L91,161 L91,195 L111,192 C114,178 112,165 107,155 Z" fill="${fillFor('Glutes')}" stroke="${strokeFor('Glutes')}" stroke-width="${strokeW('Glutes')}" />

            <!-- Hamstrings -->
            <path data-muscle="Hamstrings" d="M69,195 L88,197 L85,252 L68,250 C65,228 66,210 69,195 Z" fill="${fillFor('Hamstrings')}" stroke="${strokeFor('Hamstrings')}" stroke-width="${strokeW('Hamstrings')}" />
            <path data-muscle="Hamstrings" d="M111,195 L92,197 L95,252 L112,250 C115,228 114,210 111,195 Z" fill="${fillFor('Hamstrings')}" stroke="${strokeFor('Hamstrings')}" stroke-width="${strokeW('Hamstrings')}" />

            <!-- Calves (Gastrocnemius / Soleus) -->
            <path data-muscle="Calves" d="M68,258 L85,258 L81,332 L70,332 C64,302 64,278 68,258 Z" fill="${fillFor('Calves')}" stroke="${strokeFor('Calves')}" stroke-width="${strokeW('Calves')}" />
            <path data-muscle="Calves" d="M112,258 L95,258 L99,332 L110,332 C116,302 116,278 112,258 Z" fill="${fillFor('Calves')}" stroke="${strokeFor('Calves')}" stroke-width="${strokeW('Calves')}" />
          </svg>
        </div>
      </div>

      <!-- Volume Legend -->
      <div class="heatmap-legend">
        <span><i style="background:#2563EB"></i>1–5.5 Maint</span>
        <span><i style="background:#00C8FF"></i>6–9.5 Prod</span>
        <span><i style="background:#00E676"></i>10–18 Optimal</span>
        <span><i style="background:#FFB300"></i>18.5+ High</span>
      </div>

      <!-- Muscle Breakdown Bars -->
      <div class="muscle-bars-list">
        ${sortedMuscles.map((m) => {
          const val = Number((totals[m] || 0).toFixed(1));
          const info = classifyMuscleVolume(val);
          const pct = Math.min(100, (val / 20) * 100);
          const isSel = selectedMuscle === m;
          return `
            <button
              type="button"
              class="muscle-bar-row ${isSel ? 'selected' : ''}"
              data-muscle-row="${m}"
            >
              <div class="muscle-bar-top">
                <strong>${m}</strong>
                <span style="color:${info.textColor}">${val} sets · ${info.zone === 'optimal' ? 'Optimal' : info.zone === 'productive' ? 'Productive' : info.zone === 'high' ? 'High' : info.zone === 'low' ? 'Low' : '0'}</span>
              </div>
              <div class="muscle-bar-track">
                <div class="muscle-bar-fill" style="width:${pct}%;background:${info.color}"></div>
              </div>
            </button>
          `;
        }).join('')}
      </div>
    </div>
  `;
}
