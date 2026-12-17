import React, { useState } from 'react';
import { motion } from 'motion/react';
import { RotateCcw, Scale, Sparkles } from 'lucide-react';

export interface JusticeWallpaper {
  id:
    | 'obsidian'
    | 'limestone'
    | 'bronze'
    | 'chambers'
    | 'appellate_bench'
    | 'trial_chambers';
  title: string;
  doctrine: string;
  caption: string;
  src: string;
}

export const JUSTICE_WALLPAPERS: JusticeWallpaper[] = [
  {
    id: 'appellate_bench',
    title: 'Appellate Bench Sitting',
    doctrine: 'Courtroom Sitting · Judicial Panel & Bar',
    caption:
      'Full-bench appellate courtroom sitting with justices on the raised oak bench and barristers presenting structured oral submissions at the bar table.',
    src: '/assets/aistudio/Screenshot_2026-12-17_083327_5e1b8ad9.png',
  },
  {
    id: 'trial_chambers',
    title: 'Historic Trial Courtroom',
    doctrine: 'Trial Bar · Witness & Evidentiary Examination',
    caption:
      'Classic trial courtroom gallery capturing opposing counsel, solicitors, clerks, and the presiding bench during live evidentiary argument.',
    src: '/assets/aistudio/Screenshot_2026-12-17_083308_dfb02be9.png',
  },
  {
    id: 'obsidian',
    title: 'Obsidian Blind Justice',
    doctrine: 'Law Is Blind · Impartiality Under Scrutiny',
    caption:
      'Blindfolded marble Themis holding symmetric brass weighing pans—symbolizing judgment based strictly on evidence and statute, never status or wealth.',
    src: '/src/assets/images/justice_wallpaper_obsidian_1796466820694.jpg',
  },
  {
    id: 'limestone',
    title: 'Limestone Courtroom Relief',
    doctrine: 'Equal Before Every Forum',
    caption:
      'Architectural courtroom relief honoring equal procedural standing across Supreme Courts, High Courts, Federal Circuits, and arbitral tribunals.',
    src: '/src/assets/images/justice_wallpaper_limestone_1796466822967.jpg',
  },
  {
    id: 'bronze',
    title: 'Gilded Bronze Scales',
    doctrine: 'Weighed With Precision',
    caption:
      'Dual-pan bronze balance calibrated to weigh statutory authority against adverse claims across multi-million and billion-dollar disputes.',
    src: '/src/assets/images/justice_wallpaper_bronze_1796466821723.jpg',
  },
  {
    id: 'chambers',
    title: 'Supreme Chambers Library',
    doctrine: 'Global Precedent Archive',
    caption:
      'Private appellate library synthesizing United States Federal/State doctrine, India BNS/BNSS/BSA 2023 codes, UK law, and international treaties.',
    src: '/src/assets/images/chambers_architecture_banner_1796465182611.jpg',
  },
];

interface InteractiveJusticeStageProps {
  activeWallpaperId: JusticeWallpaper['id'];
  onSelectWallpaper: (id: JusticeWallpaper['id']) => void;
  ambientEnabled: boolean;
  onToggleAmbient: () => void;
  onConsultScale?: (summary: string) => void;
}

export function InteractiveJusticeStage({
  activeWallpaperId,
  onSelectWallpaper,
  ambientEnabled,
  onToggleAmbient,
  onConsultScale,
}: InteractiveJusticeStageProps) {
  const [meritWeight, setMeritWeight] = useState(50);
  const [adverseWeight, setAdverseWeight] = useState(50);
  const [pointerOffset, setPointerOffset] = useState({ x: 0, y: 0 });
  const [showScaleLab, setShowScaleLab] = useState(true);

  const activeWallpaper =
    JUSTICE_WALLPAPERS.find((w) => w.id === activeWallpaperId) || JUSTICE_WALLPAPERS[0];

  // Tilt angle in degrees: positive tilts right pan down, negative tilts left pan down
  const diff = adverseWeight - meritWeight;
  const tiltDeg = Math.max(-16, Math.min(16, diff * 0.32));
  const tiltRad = (tiltDeg * Math.PI) / 180;

  // Arm radius = 84px around fulcrum (160, 72)
  const arm = 84;
  const leftX = 160 - Math.cos(tiltRad) * arm;
  const leftY = 72 - Math.sin(tiltRad) * arm;
  const rightX = 160 + Math.cos(tiltRad) * arm;
  const rightY = 72 + Math.sin(tiltRad) * arm;

  const balanceState =
    Math.abs(meritWeight - adverseWeight) <= 2
      ? 'Exact Equilibrium — Equal Under Law'
      : meritWeight > adverseWeight
        ? `Statutory & Evidentiary Merit Leads (+${meritWeight - adverseWeight})`
        : `Adverse Burden / Counterclaim Leads (+${adverseWeight - meritWeight})`;

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 14;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 10;
    setPointerOffset({ x: -nx, y: -ny });
  }

  return (
    <section
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setPointerOffset({ x: 0, y: 0 })}
      className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-950 text-white"
    >
      {/* Dynamic Parallax Wallpaper Image */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <motion.img
          key={activeWallpaper.src}
          src={activeWallpaper.src}
          alt={activeWallpaper.title}
          referrerPolicy="no-referrer"
          initial={{ opacity: 0.3, scale: 1.06 }}
          animate={{
            opacity: 0.52,
            scale: 1.04,
            x: pointerOffset.x,
            y: pointerOffset.y,
          }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-950/75 to-slate-950/60" />
      </div>

      <div className="relative z-10 p-6 lg:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Left: Wallpaper Doctrine & Interactive Switcher */}
        <div className="lg:col-span-7 space-y-5">
          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-300">
              {activeWallpaper.doctrine}
            </div>
            <h2 className="font-display text-2xl lg:text-3xl font-semibold text-white text-balance">
              Justice Is Blind. Every Argument Weighed Equally.
            </h2>
            <p className="text-xs lg:text-sm text-slate-300 leading-relaxed max-w-xl">
              {activeWallpaper.caption}
            </p>
          </div>

          {/* 4 Interactive Wallpaper Thumbnails */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
              <span>Select Interactive Chambers Wallpaper</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowScaleLab((v) => !v)}
                  className="text-xs text-slate-200 underline hover:text-white cursor-pointer"
                >
                  {showScaleLab ? 'Minimize Scale Widget' : 'Show Scale Widget'}
                </button>
                <button
                  type="button"
                  onClick={onToggleAmbient}
                  className="text-xs text-slate-200 underline hover:text-white cursor-pointer"
                >
                  {ambientEnabled ? 'Ambient Backdrop: On' : 'Ambient Backdrop: Off'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {JUSTICE_WALLPAPERS.map((wp) => {
                const selected = wp.id === activeWallpaperId;
                return (
                  <button
                    key={wp.id}
                    type="button"
                    onClick={() => onSelectWallpaper(wp.id)}
                    className={`group text-left rounded-lg overflow-hidden border transition-colors cursor-pointer ${
                      selected
                        ? 'border-white ring-1 ring-white bg-slate-900'
                        : 'border-slate-700 bg-slate-900/70 hover:border-slate-400'
                    }`}
                  >
                    <div className="h-14 w-full overflow-hidden bg-slate-900">
                      <img
                        src={wp.src}
                        alt={wp.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover opacity-85 group-hover:opacity-100 transition-opacity"
                      />
                    </div>
                    <div className="px-2.5 py-1.5 text-[11px] font-medium text-slate-100 truncate">
                      {wp.title}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Interactive Blind Justice Dual-Weight Scale */}
        {showScaleLab && (
          <div className="lg:col-span-5 bg-slate-900/85 border border-slate-700/80 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Scale className="w-4 h-4 text-amber-300" />
                <span>Interactive Scales of Justice</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMeritWeight(50);
                  setAdverseWeight(50);
                }}
                className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-white cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Equalize (50/50)
              </button>
            </div>

            {/* Animated SVG Blindfolded Scale & Dual Weighing Pans */}
            <div className="flex justify-center py-1">
              <svg
                viewBox="0 0 320 175"
                className="w-full max-w-[300px] h-auto"
                role="img"
                aria-label="Interactive scales of justice with two weighing pans"
              >
                {/* Pedestal & Blindfolded Emblem Pillar */}
                <rect x="115" y="156" width="90" height="8" rx="3" fill="#CBD5E1" />
                <rect x="156" y="40" width="8" height="118" rx="3" fill="#94A3B8" />
                {/* Blindfold Head Crown */}
                <circle cx="160" cy="30" r="13" fill="#E2E8F0" />
                <rect x="145" y="25" width="30" height="7" rx="2" fill="#0F172A" />
                <circle cx="160" cy="72" r="5" fill="#FBBF24" />

                {/* Tilting Balance Beam */}
                <motion.line
                  animate={{ x1: leftX, y1: leftY, x2: rightX, y2: rightY }}
                  transition={{ type: 'spring', stiffness: 180, damping: 18 }}
                  stroke="#FBBF24"
                  strokeWidth="4"
                  strokeLinecap="round"
                />

                {/* Left Weighing Pan (Merit & Evidence) */}
                <motion.g
                  animate={{ x: leftX, y: leftY }}
                  transition={{ type: 'spring', stiffness: 180, damping: 18 }}
                >
                  <line x1="0" y1="0" x2="-22" y2="52" stroke="#CBD5E1" strokeWidth="1.5" />
                  <line x1="0" y1="0" x2="22" y2="52" stroke="#CBD5E1" strokeWidth="1.5" />
                  <path
                    d="M -26 52 Q 0 66 26 52 Z"
                    fill="#F59E0B"
                    stroke="#FDE68A"
                    strokeWidth="1"
                  />
                  <text
                    x="0"
                    y="75"
                    textAnchor="middle"
                    fill="#E2E8F0"
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {meritWeight}
                  </text>
                </motion.g>

                {/* Right Weighing Pan (Adverse Burden) */}
                <motion.g
                  animate={{ x: rightX, y: rightY }}
                  transition={{ type: 'spring', stiffness: 180, damping: 18 }}
                >
                  <line x1="0" y1="0" x2="-22" y2="52" stroke="#CBD5E1" strokeWidth="1.5" />
                  <line x1="0" y1="0" x2="22" y2="52" stroke="#CBD5E1" strokeWidth="1.5" />
                  <path
                    d="M -26 52 Q 0 66 26 52 Z"
                    fill="#94A3B8"
                    stroke="#E2E8F0"
                    strokeWidth="1"
                  />
                  <text
                    x="0"
                    y="75"
                    textAnchor="middle"
                    fill="#E2E8F0"
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {adverseWeight}
                  </text>
                </motion.g>
              </svg>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <div className="flex justify-between text-slate-300 mb-1">
                  <span>Merit &amp; Proof</span>
                  <span className="font-mono tabular-nums">{meritWeight}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={meritWeight}
                  onChange={(e) => setMeritWeight(Number(e.target.value))}
                  className="w-full accent-amber-400"
                />
              </div>

              <div>
                <div className="flex justify-between text-slate-300 mb-1">
                  <span>Adverse Claims</span>
                  <span className="font-mono tabular-nums">{adverseWeight}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={adverseWeight}
                  onChange={(e) => setAdverseWeight(Number(e.target.value))}
                  className="w-full accent-slate-300"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800 text-[11px]">
              <span className="text-slate-200 font-medium">{balanceState}</span>
              {onConsultScale && (
                <button
                  type="button"
                  onClick={() =>
                    onConsultScale(
                      `The scales currently stand at Merit & Proof ${meritWeight} vs. Adverse Claims ${adverseWeight} (${balanceState}). How do we shift the evidentiary and statutory balance decisively in our favor?`
                    )
                  }
                  className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200 font-medium cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3 h-3" />
                  Consult AI
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
