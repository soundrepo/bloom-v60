import React from 'react';
import type { GrindSize, Recipe, StepType } from '../../types';

/**
 * Illustrated V60 dripper + gooseneck kettle hero artwork with gentle animated pour & steam.
 */
export const V60HeroIllustration: React.FC<{ className?: string }> = ({
  className = 'w-full max-w-[300px] h-auto',
}) => {
  return (
    <svg
      viewBox="0 0 320 280"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Illustrated Hario V60 pour-over dripper with gooseneck kettle pouring hot water"
    >
      <defs>
        <linearGradient id="heroCoffeeFill" x1="160" y1="150" x2="160" y2="256" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#C97852" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#30231D" stopOpacity="0.98" />
        </linearGradient>
        <linearGradient id="heroWaterStream" x1="162" y1="68" x2="162" y2="152" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E9B96A" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#FFFBF5" stopOpacity="0.85" />
        </linearGradient>
        <radialGradient id="heroWarmGlow" cx="50%" cy="52%" r="48%">
          <stop offset="0%" stopColor="#E9B96A" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#C97852" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Soft ambient coffee ring backdrop */}
      <circle cx="160" cy="148" r="118" fill="url(#heroWarmGlow)" />
      <circle
        cx="160"
        cy="148"
        r="108"
        stroke="#C97852"
        strokeOpacity="0.16"
        strokeWidth="1.5"
        strokeDasharray="6 6"
      />

      {/* Gooseneck Kettle (top right pouring gracefully) */}
      <g className="origin-[230px_56px]">
        {/* Kettle body silhouette */}
        <path
          d="M236 28L284 22C292 21 298 28 296 36L288 76C286 84 278 90 270 90H234C226 90 220 83 221 75L226 37C227 32 231 28.5 236 28Z"
          fill="#30231D"
          className="dark:fill-[#44352C]"
        />
        {/* Kettle lid knob */}
        <circle cx="260" cy="21" r="5" fill="#C97852" />
        {/* Gooseneck spout curve */}
        <path
          d="M224 72C204 72 196 50 179 52C171 53 167 58 164 65"
          stroke="#30231D"
          className="dark:stroke-[#D9CBBF]"
          strokeWidth="7"
          strokeLinecap="round"
        />
        <path
          d="M224 72C204 72 196 50 179 52C171 53 167 58 164 65"
          stroke="#C97852"
          strokeOpacity="0.35"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>

      {/* Animated water stream */}
      <path
        d="M163 67C160 95 161 124 160 150"
        stroke="url(#heroWaterStream)"
        strokeWidth="4.5"
        strokeLinecap="round"
        className="animate-bloom-pulse"
      />
      <circle
        cx="160"
        cy="151"
        r="14"
        stroke="#E9B96A"
        strokeWidth="2"
        className="origin-[160px_151px] animate-ripple"
      />

      {/* Gentle rising steam */}
      <path
        d="M126 106C122 96 132 88 128 76"
        stroke="#C97852"
        strokeOpacity="0.55"
        strokeWidth="2.5"
        strokeLinecap="round"
        className="animate-steam-1"
      />
      <path
        d="M144 98C140 88 150 78 146 66"
        stroke="#E9B96A"
        strokeOpacity="0.65"
        strokeWidth="2.5"
        strokeLinecap="round"
        className="animate-steam-2"
      />
      <path
        d="M186 104C182 94 192 86 188 74"
        stroke="#C97852"
        strokeOpacity="0.45"
        strokeWidth="2.5"
        strokeLinecap="round"
        className="animate-steam-3"
      />

      {/* V60 Paper Filter Rim */}
      <path
        d="M104 116L160 198L216 116H104Z"
        fill="#FFFBF5"
        className="dark:fill-[#E8DDD0]"
      />

      {/* V60 Ceramic/Glass Cone */}
      <path
        d="M96 122H224L174 202H146L96 122Z"
        fill="#FFFBF5"
        fillOpacity="0.95"
        stroke="#30231D"
        strokeWidth="3"
        strokeLinejoin="round"
        className="dark:fill-[#2B221D] dark:stroke-[#D9CBBF]"
      />

      {/* Spiral V60 Ribs */}
      <path
        d="M116 128C124 150 138 172 152 192"
        stroke="#C97852"
        strokeOpacity="0.32"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M144 128C149 150 156 172 162 192"
        stroke="#C97852"
        strokeOpacity="0.32"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M178 128C174 150 169 172 166 192"
        stroke="#C97852"
        strokeOpacity="0.32"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M204 128C194 150 182 172 170 192"
        stroke="#C97852"
        strokeOpacity="0.32"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Coffee Slurry & Bloom Dome inside V60 */}
      <path
        d="M119 152C136 144 184 144 201 152L173 198H147L119 152Z"
        fill="#C97852"
        fillOpacity="0.88"
      />
      <ellipse
        cx="160"
        cy="152"
        rx="41"
        ry="7"
        fill="#E9B96A"
        fillOpacity="0.55"
      />

      {/* Dripper Handle */}
      <path
        d="M214 134C236 134 240 166 218 174C208 178 198 176 192 174"
        stroke="#30231D"
        strokeWidth="3.5"
        strokeLinecap="round"
        className="dark:stroke-[#D9CBBF]"
      />

      {/* Dripper Base Collar */}
      <rect
        x="122"
        y="198"
        width="76"
        height="10"
        rx="5"
        fill="#30231D"
        className="dark:fill-[#D9CBBF]"
      />

      {/* Glass Server / Carafe */}
      <path
        d="M126 208H194L214 248C217 254 212 262 205 262H115C108 262 103 254 106 248L126 208Z"
        fill="#FFFBF5"
        fillOpacity="0.55"
        stroke="#30231D"
        strokeWidth="3"
        strokeLinejoin="round"
        className="dark:fill-[#241D19]/70 dark:stroke-[#D9CBBF]"
      />

      {/* Brewed coffee filling carafe */}
      <path
        d="M116 234C142 228 178 240 204 234L211 249C213 254 209 259 204 259H116C111 259 107 254 109 249L116 234Z"
        fill="url(#heroCoffeeFill)"
      />

      {/* Animated falling coffee drop */}
      <circle
        cx="160"
        cy="210"
        r="3.2"
        fill="#C97852"
        className="animate-drip"
      />
    </svg>
  );
};

interface LiveBrewAnimationProps {
  stepType: StepType;
  isRunning: boolean;
  progressRatio: number; // 0..1 of overall live water ml / total water ml
  stepProgressRatio: number; // 0..1 within current step
  isActivelyPouring?: boolean;
  liveWaterMl?: number;
  subscribeFrame?: (
    listener: (frame: {
      overallWaterProgress: number;
      stepProgressRatio: number;
      stepPourProgress: number;
      exactLiveWaterMl: number;
      isActivelyPouring: boolean;
    }) => void
  ) => () => void;
}

const HALO_RADIUS = 106;
const HALO_CIRCUMFERENCE = 2 * Math.PI * HALO_RADIUS;

function computeConeGeometry(
  stepType: StepType,
  overallProgress: number,
  stepProg: number
) {
  const isPrepare =
    stepType === 'prepare' || stepType === 'rinse' || stepType === 'setup';
  const isBlooming = stepType === 'bloom';
  const slurryLevel = Math.min(
    1,
    Math.max(
      0.16,
      isPrepare
        ? 0.16
        : isBlooming
        ? 0.24 + Math.min(0.24, overallProgress * 0.45 + stepProg * 0.16)
        : stepType === 'drawdown'
        ? Math.max(0.2, 0.72 - stepProg * 0.48)
        : 0.28 + overallProgress * 0.62
    )
  );
  const slurryTopY = 180 - slurryLevel * 60;
  const slurryHalfW = 19 + slurryLevel * 39;

  const carafeLevel = isPrepare
    ? 0.04
    : Math.min(0.95, Math.max(0.06, overallProgress * 0.92));
  const carafeTopY = 258 - carafeLevel * 36;

  return { slurryTopY, slurryHalfW, carafeTopY };
}

/**
 * Signature reactive V60 brewing animation responding directly to live step state
 * and 60fps requestAnimationFrame pour frames:
 * - prepare: calm pre-brew setup with dry leveled coffee bed, kettle at rest
 * - bloom: orbital kettle pour stream, expanding crema dome, popping CO2 bubbles, double ripples
 * - pour: smooth orbital gooseneck pour with flowing shimmer stream, concentric ripples, rising level
 * - swirl / stir: organic circular brewer & slurry orbital motion
 * - drawdown / wait / observe: draining slurry exposing bed + dual amber coffee droplets into carafe
 */
export const LiveBrewAnimation: React.FC<LiveBrewAnimationProps> = ({
  stepType,
  isRunning,
  progressRatio,
  stepProgressRatio,
  isActivelyPouring,
  liveWaterMl = 0,
  subscribeFrame,
}) => {
  const haloRef = React.useRef<SVGCircleElement | null>(null);
  const slurryPathRef = React.useRef<SVGPathElement | null>(null);
  const cremaRimRef = React.useRef<SVGEllipseElement | null>(null);
  const carafeFillRef = React.useRef<SVGPathElement | null>(null);
  const streamBaseRef = React.useRef<SVGPathElement | null>(null);
  const streamShimmerRef = React.useRef<SVGPathElement | null>(null);
  const ripple1Ref = React.useRef<SVGEllipseElement | null>(null);
  const ripple2Ref = React.useRef<SVGEllipseElement | null>(null);

  const isPrepare =
    stepType === 'prepare' || stepType === 'rinse' || stepType === 'setup';
  const isPouring =
    isRunning &&
    (isActivelyPouring ?? (stepType === 'pour' || stepType === 'bloom'));
  const isBlooming = stepType === 'bloom';
  const isSwirling = isRunning && (stepType === 'swirl' || stepType === 'stir');
  const isDraining =
    isRunning &&
    !isPrepare &&
    (stepType === 'drawdown' ||
      stepType === 'wait' ||
      stepType === 'observe' ||
      stepType === 'pour' ||
      (stepType === 'bloom' && !isPouring));

  const { slurryTopY, slurryHalfW, carafeTopY } = computeConeGeometry(
    stepType,
    progressRatio,
    stepProgressRatio
  );

  React.useEffect(() => {
    if (!subscribeFrame) return;
    return subscribeFrame((frame) => {
      const { slurryTopY: topY, slurryHalfW: halfW, carafeTopY: cTopY } =
        computeConeGeometry(
          stepType,
          frame.overallWaterProgress,
          frame.stepProgressRatio
        );

      if (haloRef.current) {
        const clampedHalo = Math.min(
          1,
          Math.max(isPrepare ? 0.02 : 0.04, frame.overallWaterProgress)
        );
        haloRef.current.setAttribute(
          'stroke-dashoffset',
          (HALO_CIRCUMFERENCE * (1 - clampedHalo)).toFixed(2)
        );
      }

      if (slurryPathRef.current && !isPrepare) {
        const curveY = isBlooming ? topY - 14 : topY + 3;
        slurryPathRef.current.setAttribute(
          'd',
          `M${(160 - halfW).toFixed(2)} ${topY.toFixed(2)} Q160 ${curveY.toFixed(
            2
          )} ${(160 + halfW).toFixed(2)} ${topY.toFixed(2)} L173 195 H147 Z`
        );
      }

      if (cremaRimRef.current && !isPrepare) {
        cremaRimRef.current.setAttribute('cy', (topY + 1).toFixed(2));
        cremaRimRef.current.setAttribute(
          'rx',
          Math.max(16, halfW - 2).toFixed(2)
        );
      }

      if (carafeFillRef.current && !isPrepare) {
        const leftX = (112 + (cTopY - 222) * 0.25).toFixed(2);
        const rightX = (208 - (cTopY - 222) * 0.25).toFixed(2);
        carafeFillRef.current.setAttribute(
          'd',
          `M${leftX} ${cTopY.toFixed(2)} Q160 ${(cTopY - 3).toFixed(
            2
          )} ${rightX} ${cTopY.toFixed(
            2
          )} L211 249 C213 254 209 259 204 259 H116 C111 259 107 254 109 249 Z`
        );
      }

      const streamD = `M164 53 C161 84 161 112 160 ${(topY + 3).toFixed(2)}`;
      if (streamBaseRef.current) {
        streamBaseRef.current.setAttribute('d', streamD);
      }
      if (streamShimmerRef.current) {
        streamShimmerRef.current.setAttribute('d', streamD);
      }
      if (ripple1Ref.current) {
        ripple1Ref.current.setAttribute('cy', (topY + 2).toFixed(2));
      }
      if (ripple2Ref.current) {
        ripple2Ref.current.setAttribute('cy', (topY + 2).toFixed(2));
      }
    });
  }, [subscribeFrame, stepType, isPrepare, isBlooming]);

  return (
    <div
      data-testid="live-brew-visual"
      data-step-type={stepType}
      data-running={isRunning ? 'true' : 'false'}
      data-live-ml={liveWaterMl}
      className="relative flex-1 min-h-0 w-full flex items-center justify-center select-none overflow-hidden"
    >
      <svg
        viewBox="0 0 320 278"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-full w-auto max-h-[216px] sm:max-h-[256px] max-w-[232px] sm:max-w-[268px]"
        role="img"
        aria-label={`Live V60 animation: ${stepType} phase`}
      >
        <defs>
          <radialGradient id="liveAmbientHalo" cx="50%" cy="56%" r="48%">
            <stop
              offset="0%"
              stopColor={isPouring || isBlooming ? '#E9B96A' : '#C97852'}
              stopOpacity={isRunning ? '0.24' : '0.12'}
            />
            <stop offset="100%" stopColor="#C97852" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="liveSlurry" x1="160" y1="110" x2="160" y2="196" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={isBlooming ? '#E39B62' : '#B9643E'} />
            <stop offset="52%" stopColor="#7C442C" />
            <stop offset="100%" stopColor="#342018" />
          </linearGradient>
          <linearGradient id="liveCarafeCoffee" x1="160" y1="215" x2="160" y2="262" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#C97852" />
            <stop offset="45%" stopColor="#6D3924" />
            <stop offset="100%" stopColor="#261812" />
          </linearGradient>
          <linearGradient id="liveWaterStreamGrad" x1="162" y1="54" x2="160" y2="168" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F5D393" />
            <stop offset="100%" stopColor="#FFFBF5" stopOpacity="0.92" />
          </linearGradient>
        </defs>

        {/* Warm ambient radial glow */}
        <circle cx="160" cy="156" r="114" fill="url(#liveAmbientHalo)" />

        {/* Outer concentric progress halo */}
        <circle
          cx="160"
          cy="156"
          r={HALO_RADIUS}
          stroke="currentColor"
          strokeOpacity="0.09"
          strokeWidth="3.5"
        />
        <circle
          ref={haloRef}
          cx="160"
          cy="156"
          r={HALO_RADIUS}
          stroke="#C97852"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={HALO_CIRCUMFERENCE}
          strokeDashoffset={
            HALO_CIRCUMFERENCE *
            (1 - Math.min(1, Math.max(isPrepare ? 0.02 : 0.04, progressRatio)))
          }
          transform="rotate(-90 160 156)"
        />

        {/* Delicate rising aroma steam wisps */}
        {!isPrepare && (
          <g opacity={isRunning ? 0.85 : 0.45}>
            <path
              d="M122 106C117 95 128 85 123 73"
              stroke="#C97852"
              strokeOpacity="0.55"
              strokeWidth="2.2"
              strokeLinecap="round"
              className="animate-steam-1"
            />
            <path
              d="M144 96C139 85 150 75 145 63"
              stroke="#E9B96A"
              strokeOpacity="0.65"
              strokeWidth="2.2"
              strokeLinecap="round"
              className="animate-steam-2"
            />
            <path
              d="M194 104C189 94 199 84 194 72"
              stroke="#C97852"
              strokeOpacity="0.45"
              strokeWidth="2"
              strokeLinecap="round"
              className="animate-steam-3"
            />
          </g>
        )}

        {/* Gooseneck kettle with fluid orbital pouring motion */}
        <g
          className={isPouring ? 'animate-kettle-pour' : ''}
          style={{
            opacity: isPouring ? 1 : isPrepare ? 0.28 : 0.45,
            transform: isPouring
              ? undefined
              : 'translate(12px, -8px) rotate(5deg)',
            transformOrigin: '248px 38px',
            transition: 'transform 420ms cubic-bezier(0.16,1,0.3,1), opacity 320ms ease',
          }}
        >
          {/* Kettle body */}
          <path
            d="M238 14L280 9C287 8 292 14 290 21L284 56C282 63 275 68 268 68H236C229 68 224 62 225 55L229 22C230 17 234 14 238 14Z"
            fill="#30231D"
            className="dark:fill-[#4D3D34]"
          />
          {/* Subtle brass specular reflection on kettle */}
          <path
            d="M277 18L272 56"
            stroke="#E9B96A"
            strokeOpacity="0.35"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          {/* Wooden lid knob */}
          <circle cx="259" cy="7" r="4.5" fill="#C97852" />
          {/* Sculpted gooseneck spout */}
          <path
            d="M227 52C207 52 197 34 181 36C173 37 168 44 165 52"
            stroke="#30231D"
            className="dark:stroke-[#E5D7C8]"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <path
            d="M227 52C207 52 197 34 181 36C173 37 168 44 165 52"
            stroke="#E9B96A"
            strokeOpacity="0.3"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </g>

        {/* Active flowing parabolic water stream & double concentric ripples */}
        {isPouring && (
          <g>
            {/* Base steady hot water stream */}
            <path
              ref={streamBaseRef}
              d={`M164 53 C161 84 161 112 160 ${slurryTopY + 3}`}
              stroke="url(#liveWaterStreamGrad)"
              strokeWidth="5"
              strokeLinecap="round"
            />
            {/* Animated flowing shimmer highlights inside stream */}
            <path
              ref={streamShimmerRef}
              d={`M164 53 C161 84 161 112 160 ${slurryTopY + 3}`}
              stroke="#FFFBF5"
              strokeOpacity="0.9"
              strokeWidth="2"
              strokeLinecap="round"
              strokeDasharray="6 6"
              className="animate-pour-stream"
            />
            {/* Concentric ripples on slurry surface */}
            <ellipse
              ref={ripple1Ref}
              cx="160"
              cy={slurryTopY + 2}
              rx="15"
              ry="4.2"
              stroke="#FFFBF5"
              strokeOpacity="0.88"
              strokeWidth="1.8"
              className="animate-ripple"
            />
            <ellipse
              ref={ripple2Ref}
              cx="160"
              cy={slurryTopY + 2}
              rx="15"
              ry="4.2"
              stroke="#E9B96A"
              strokeOpacity="0.72"
              strokeWidth="1.4"
              className="animate-ripple-delayed"
            />
          </g>
        )}

        {/* Stirring spoon visual when stepType === 'stir' */}
        {stepType === 'stir' && (
          <g className={isRunning ? 'animate-swirl' : ''}>
            <path
              d="M178 72L158 148"
              stroke="#E9B96A"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <ellipse cx="157" cy="152" rx="7" ry="4" fill="#E9B96A" />
          </g>
        )}

        {/* V60 Dripper Assembly (swirls organically during swirl step) */}
        <g className={isSwirling ? 'animate-swirl' : ''}>
          {/* Unbleached/White Paper Filter */}
          <path
            d="M104 110L160 196L216 110H104Z"
            fill="#FFFBF5"
            className="dark:fill-[#E6D9CB]"
          />
          {/* Ceramic V60 Cone */}
          <path
            d="M95 116H225L175 198H145L95 116Z"
            fill="#FFFBF5"
            fillOpacity="0.92"
            stroke="#30231D"
            strokeWidth="3"
            strokeLinejoin="round"
            className="dark:fill-[#2B221D] dark:stroke-[#E5D7C8]"
          />

          {/* Coffee Grounds / Slurry & Organic Bloom Dome */}
          {isPrepare ? (
            /* Dry leveled grounds bed ready for first pour */
            <path
              d="M135 170 Q160 166 185 170 L173 195 H147 Z"
              fill="#5B3A29"
            />
          ) : (
            <>
              <path
                ref={slurryPathRef}
                d={`M${160 - slurryHalfW} ${slurryTopY} Q160 ${
                  isBlooming ? slurryTopY - 14 : slurryTopY + 3
                } ${160 + slurryHalfW} ${slurryTopY} L173 195 H147 Z`}
                fill="url(#liveSlurry)"
              />
              {/* Golden crema rim */}
              <ellipse
                ref={cremaRimRef}
                cx="160"
                cy={slurryTopY + 1}
                rx={Math.max(16, slurryHalfW - 2)}
                ry="4.5"
                fill="#E9B96A"
                fillOpacity={isBlooming ? '0.62' : '0.32'}
              />
            </>
          )}

          {/* Bloom CO2 Effervescence Bubbles anchored cleanly on bloom dome */}
          {isBlooming && !isPrepare && (
            <g>
              <circle
                cx="146"
                cy={slurryTopY - 1}
                r="3.8"
                fill="#E9B96A"
                fillOpacity="0.88"
                className={isRunning ? 'animate-bubble-1' : ''}
              />
              <circle
                cx="160"
                cy={slurryTopY - 4}
                r="4.5"
                fill="#F5D393"
                fillOpacity="0.84"
                className={isRunning ? 'animate-bubble-2' : ''}
              />
              <circle
                cx="174"
                cy={slurryTopY - 1}
                r="3.5"
                fill="#E9B96A"
                fillOpacity="0.85"
                className={isRunning ? 'animate-bubble-3' : ''}
              />
              <circle
                cx="153"
                cy={slurryTopY + 2}
                r="2.4"
                fill="#FFFBF5"
                fillOpacity="0.72"
                className={isRunning ? 'animate-bubble-3' : ''}
              />
              <circle
                cx="167"
                cy={slurryTopY + 2}
                r="2.8"
                fill="#FFFBF5"
                fillOpacity="0.68"
                className={isRunning ? 'animate-bubble-1' : ''}
              />
            </g>
          )}

          {/* Signature V60 Spiral Ribs */}
          <path
            d="M118 124C126 148 139 171 152 190"
            stroke="#C97852"
            strokeOpacity="0.28"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M142 124C147 148 154 171 159 190"
            stroke="#C97852"
            strokeOpacity="0.2"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M178 124C173 148 166 171 161 190"
            stroke="#C97852"
            strokeOpacity="0.2"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M202 124C194 148 181 171 168 190"
            stroke="#C97852"
            strokeOpacity="0.28"
            strokeWidth="1.8"
            strokeLinecap="round"
          />

          {/* Dripper Handle */}
          <path
            d="M215 128C236 128 240 160 218 168C209 171 199 170 193 168"
            stroke="#30231D"
            strokeWidth="3.2"
            strokeLinecap="round"
            className="dark:stroke-[#E5D7C8]"
          />

          {/* Dripper Base Collar */}
          <rect
            x="122"
            y="196"
            width="76"
            height="9"
            rx="4.5"
            fill="#30231D"
            className="dark:fill-[#E5D7C8]"
          />
        </g>

        {/* Glass Range Server / Carafe */}
        <path
          d="M126 205H194L214 248C217 255 212 262 205 262H115C108 262 103 255 106 248L126 205Z"
          fill="#FFFBF5"
          fillOpacity="0.48"
          stroke="#30231D"
          strokeWidth="3"
          strokeLinejoin="round"
          className="dark:fill-[#241D19]/75 dark:stroke-[#E5D7C8]"
        />

        {/* Dynamic Coffee Fill inside Carafe */}
        {!isPrepare && (
          <path
            ref={carafeFillRef}
            d={`M${112 + (carafeTopY - 222) * 0.25} ${carafeTopY} Q160 ${
              carafeTopY - 3
            } ${208 - (carafeTopY - 222) * 0.25} ${carafeTopY} L211 249 C213 254 209 259 204 259 H116 C111 259 107 254 109 249 Z`}
            fill="url(#liveCarafeCoffee)"
          />
        )}

        {/* Dual Animated Amber Coffee Droplets falling cleanly into carafe */}
        {isDraining && (
          <g>
            <circle
              cx="160"
              cy="207"
              r="3.2"
              fill="#C97852"
              className="animate-drip"
            />
            <circle
              cx="160"
              cy="207"
              r="2.4"
              fill="#E9B96A"
              className="animate-drip-delayed"
            />
          </g>
        )}
      </svg>
    </div>
  );
};

/**
 * Illustrated steaming specialty coffee cup for the Brewing Complete screen.
 */
export const BrewCompleteIllustration: React.FC<{ className?: string }> = ({
  className = 'w-44 h-44 mx-auto',
}) => (
  <svg
    viewBox="0 0 220 220"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    role="img"
    aria-label="Steaming freshly brewed cup of coffee"
  >
    <circle cx="110" cy="116" r="84" fill="#E9B96A" fillOpacity="0.16" />
    {/* Floating warm aroma particles */}
    <circle cx="72" cy="64" r="3" fill="#C97852" className="animate-steam-1" />
    <circle cx="146" cy="56" r="2.5" fill="#E9B96A" className="animate-steam-2" />
    <circle cx="114" cy="40" r="3.5" fill="#899783" className="animate-steam-3" />

    {/* Animated steam waves */}
    <path
      d="M86 86C80 74 92 64 86 50"
      stroke="#C97852"
      strokeWidth="3"
      strokeLinecap="round"
      className="animate-steam-1"
    />
    <path
      d="M110 82C104 68 116 58 110 44"
      stroke="#E9B96A"
      strokeWidth="3.5"
      strokeLinecap="round"
      className="animate-steam-2"
    />
    <path
      d="M134 86C128 74 140 64 134 50"
      stroke="#C97852"
      strokeWidth="3"
      strokeLinecap="round"
      className="animate-steam-3"
    />

    {/* Cup handle */}
    <path
      d="M156 112C176 112 178 144 156 146"
      stroke="#30231D"
      strokeWidth="4.5"
      strokeLinecap="round"
      className="dark:stroke-[#E5D7C8]"
    />
    {/* Ceramic cup body */}
    <path
      d="M62 102H158L148 158C146 168 138 176 128 176H92C82 176 74 168 72 158L62 102Z"
      fill="#FFFBF5"
      stroke="#30231D"
      strokeWidth="4"
      strokeLinejoin="round"
      className="dark:fill-[#2B221D] dark:stroke-[#E5D7C8]"
    />
    {/* Coffee rim surface */}
    <ellipse cx="110" cy="102" rx="46" ry="9" fill="#5A3728" />
    <ellipse cx="110" cy="102" rx="34" ry="5" fill="#C97852" fillOpacity="0.65" />
    {/* Saucer */}
    <path
      d="M46 180H174C166 190 144 194 110 194C76 194 54 190 46 180Z"
      fill="#30231D"
      className="dark:fill-[#C97852]"
    />
  </svg>
);

/**
 * Custom particle-size SVG illustration for each of the 6 grind settings.
 */
export const GrindParticleIllustration: React.FC<{
  grind: GrindSize;
  active?: boolean;
}> = ({ grind, active = false }) => {
  const configs: Record<GrindSize, { count: number; radius: number }> = {
    'Extra fine': { count: 38, radius: 1.4 },
    Fine: { count: 28, radius: 2.0 },
    'Medium-fine': { count: 20, radius: 2.7 },
    Medium: { count: 14, radius: 3.6 },
    'Medium-coarse': { count: 10, radius: 4.6 },
    Coarse: { count: 7, radius: 5.8 },
  };

  const { count, radius } = configs[grind];
  // Deterministic golden-angle particle scatter inside circle
  const particles = Array.from({ length: count }, (_, i) => {
    const angle = i * 2.39996;
    const dist = Math.sqrt((i + 0.5) / count) * 20;
    return {
      cx: 28 + Math.cos(angle) * dist,
      cy: 28 + Math.sin(angle) * dist,
      r: radius * (0.8 + ((i * 7) % 5) * 0.08),
    };
  });

  return (
    <svg
      viewBox="0 0 56 56"
      className="w-12 h-12 shrink-0"
      aria-hidden="true"
    >
      <circle
        cx="28"
        cy="28"
        r="26"
        className={
          active
            ? 'fill-[#C97852]/15 stroke-[#C97852]'
            : 'fill-[#F5F0E7] dark:fill-[#2E2520] stroke-[#30231D]/15 dark:stroke-[#F5EFE6]/15'
        }
        strokeWidth="1.5"
      />
      {particles.map((p, idx) => (
        <circle
          key={idx}
          cx={p.cx}
          cy={p.cy}
          r={p.r}
          className={
            active
              ? 'fill-[#30231D] dark:fill-[#FFFBF5]'
              : 'fill-[#6D5548] dark:fill-[#C5B4A5]'
          }
        />
      ))}
    </svg>
  );
};

/**
 * Clean editorial vector artwork representing each V60 pouring architecture on recipe cards.
 */
export const RecipeIllustration: React.FC<{
  style: Recipe['illustrationStyle'];
  className?: string;
}> = ({ style, className = 'w-14 h-14 shrink-0' }) => {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect
        width="64"
        height="64"
        rx="16"
        className="fill-[#F5F0E7] dark:fill-[#2E2520]"
      />
      {style === 'pulse' && (
        <>
          <path d="M16 18H48L36 44H28L16 18Z" stroke="#C97852" strokeWidth="2.2" />
          <line x1="22" y1="24" x2="42" y2="24" stroke="#30231D" className="dark:stroke-[#F5EFE6]" strokeWidth="2" strokeLinecap="round" />
          <line x1="25" y1="30" x2="39" y2="30" stroke="#C97852" strokeWidth="2" strokeLinecap="round" />
          <line x1="27" y1="36" x2="37" y2="36" stroke="#E9B96A" strokeWidth="2" strokeLinecap="round" />
          <circle cx="32" cy="51" r="2.5" fill="#C97852" />
        </>
      )}
      {style === 'fourSix' && (
        <>
          <rect x="14" y="20" width="14" height="24" rx="4" fill="#C97852" fillOpacity="0.85" />
          <rect x="31" y="14" width="19" height="30" rx="4" fill="#30231D" className="dark:fill-[#E9B96A]" fillOpacity="0.85" />
          <line x1="14" y1="50" x2="50" y2="50" stroke="#8B7C70" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {style === 'bloom' && (
        <>
          <circle cx="32" cy="34" r="15" fill="#C97852" fillOpacity="0.22" />
          <circle cx="32" cy="34" r="9" fill="#C97852" />
          <circle cx="28" cy="24" r="3" fill="#E9B96A" />
          <circle cx="38" cy="22" r="2.5" fill="#899783" />
          <circle cx="33" cy="16" r="2" fill="#E9B96A" />
        </>
      )}
      {style === 'rao' && (
        <>
          <circle cx="32" cy="32" r="16" stroke="#30231D" className="dark:stroke-[#E5D7C8]" strokeWidth="2.2" />
          <path d="M22 32C22 26.5 26.5 22 32 22C37.5 22 42 26.5 42 32" stroke="#C97852" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M38 35C36.5 38 34 39.5 31 39.5C27 39.5 24 36.5 24 32.5" stroke="#E9B96A" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="32" cy="32" r="3" fill="#C97852" />
        </>
      )}
      {(style === 'classic' || style === 'single') && (
        <>
          <path d="M16 18H48L36 42H28L16 18Z" fill="#C97852" fillOpacity="0.18" stroke="#30231D" className="dark:stroke-[#F5EFE6]" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M23 30C27 27 37 33 41 30L35.5 41H28.5L23 30Z" fill="#C97852" />
          <path d="M32 10V24" stroke="#E9B96A" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="32" cy="50" r="2.5" fill="#E9B96A" />
        </>
      )}
    </svg>
  );
};
