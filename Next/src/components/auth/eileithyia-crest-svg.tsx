"use client"

import * as React from "react"
import { cn } from "@NamelessLiberty/hephaestus"

export type CrestAuthTab = "login" | "register"
export type CrestLoginStep = "identifier" | "password" | "mfa" | "quick-connect"
export type CrestRegisterStep = "account" | "security"
export type CrestMfaMethod = "totp" | "email" | "passkey" | "backup" | null

export interface EileithyiaCrestSvgProps {
  tab: CrestAuthTab
  loginStep: CrestLoginStep
  registerStep: CrestRegisterStep
  mfaMethod?: CrestMfaMethod
  /** Progress from `0` to `1` while entering a 2FA/backup verification code. */
  codeProgress?: number
  /** Current password strength score (0..passwordMaxScore) on Register Step 2. */
  passwordScore?: number
  /** Maximum password strength score. Defaults to `5`. */
  passwordMaxScore?: number
  /** Whether the active password field is currently revealed ("peeking"). */
  passwordRevealed?: boolean
  /** Whether a passkey verification prompt is actively in flight. */
  isPasskeyActive?: boolean
  /** Whether an error is currently active on the form. */
  hasError?: boolean
  /** Incrementing nonce to re-trigger the crisp recoil shake on repeated errors. */
  errorNonce?: number
  className?: string
}

const EASE_STYLE: React.CSSProperties = {
  transition:
    "transform 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 320ms ease, stroke-dashoffset 360ms cubic-bezier(0.22, 1, 0.36, 1), stroke 260ms ease, fill 260ms ease",
}

const STRENGTH_RING_RADIUS = 138
const STRENGTH_SEGMENT_COUNT = 5
const STRENGTH_SEGMENT_GAP = 10
const STRENGTH_CIRCUMFERENCE = 2 * Math.PI * STRENGTH_RING_RADIUS
const STRENGTH_SEGMENT_LEN = STRENGTH_CIRCUMFERENCE / STRENGTH_SEGMENT_COUNT - STRENGTH_SEGMENT_GAP

const CODE_RING_RADIUS = 138
const CODE_RING_CIRCUMFERENCE = 2 * Math.PI * CODE_RING_RADIUS

function getStrengthColor(score: number, maxScore: number): string {
  const ratio = maxScore > 0 ? score / maxScore : 0
  if (ratio <= 0.25) return "var(--negative)"
  if (ratio <= 0.55) return "#f59e0b"
  if (ratio < 1) return "#FFE14D"
  return "var(--positive)"
}

/**
 * Dynamic geometric Eileithyia Kitsune Crest SVG.
 * Uses flat layered SVG gradients (no glow/bloom filters) paired with theme-adaptive
 * lines and Eleuthia's signature gold accent. Morphs cleanly across auth states.
 */
export function EileithyiaCrestSvg({
  tab,
  loginStep,
  registerStep,
  mfaMethod = null,
  codeProgress = 0,
  passwordScore = 0,
  passwordMaxScore = STRENGTH_SEGMENT_COUNT,
  passwordRevealed = false,
  isPasskeyActive = false,
  hasError = false,
  errorNonce = 0,
  className,
}: EileithyiaCrestSvgProps) {
  const gradId = React.useId().replace(/:/g, "")

  const isRegister = tab === "register"
  const isRegisterAccount = isRegister && registerStep === "account"
  const isRegisterSecurity = isRegister && registerStep === "security"
  const isLoginPassword = !isRegister && loginStep === "password"
  const isLoginMfa = !isRegister && loginStep === "mfa"
  const isQuickConnect = !isRegister && loginStep === "quick-connect"
  const isPasswordStep = isLoginPassword || isRegisterSecurity

  const eyesClosed = isPasswordStep && !passwordRevealed && !hasError
  const eyesPeeking = isPasswordStep && passwordRevealed && !hasError
  const clampedCodeProgress = Math.max(0, Math.min(1, codeProgress))
  const strengthRatio = passwordMaxScore > 0 ? Math.max(0, Math.min(1, passwordScore / passwordMaxScore)) : 0

  // Ear choreography (origin at ear base inside crest coords)
  const leftEarRotate = hasError
    ? -20
    : isRegisterAccount
      ? -6
      : isLoginPassword && !passwordRevealed
        ? -10
        : isLoginMfa
          ? -3
          : isQuickConnect
            ? -8
            : 0
  const rightEarRotate = -leftEarRotate
  const earLiftY = hasError ? 6 : isRegisterAccount || isPasskeyActive ? -5 : isLoginMfa ? -2 : 0

  // Crest scale/elevation per step
  const crestTranslateY = hasError ? 4 : isRegisterAccount ? -4 : isPasskeyActive ? -6 : isLoginPassword ? 3 : 0
  const crestScale = isLoginMfa ? 0.94 : isQuickConnect ? 0.92 : isRegisterSecurity ? 0.96 : 1

  // Threshold arch expansion
  const archScaleX = isRegisterAccount ? 1.07 : isLoginPassword ? 0.93 : isQuickConnect ? 1.12 : 1
  const archScaleY = isRegisterAccount ? 1.05 : isLoginPassword ? 0.95 : isLoginMfa ? 0.98 : 1
  const horizonTranslateY = isRegisterAccount ? -14 : isRegisterSecurity ? -8 : isLoginPassword ? 16 : 0
  const horizonOpacity = isRegister ? 0.65 : isLoginMfa ? 0.45 : isQuickConnect ? 0.2 : 0.3

  // Outer rotating framing arc angle
  const outerRingRotate = hasError
    ? -15
    : isRegisterAccount
      ? 35
      : isRegisterSecurity
        ? 90
        : isLoginPassword
          ? -90
          : isLoginMfa
            ? mfaMethod
              ? 180
              : 135
            : isQuickConnect
              ? 0
              : 0

  // Primary ring accent stroke
  const rimStroke = hasError ? "var(--negative)" : isLoginMfa || isPasskeyActive ? `url(#${gradId}-gold)` : "var(--border-strong)"
  const gemTranslateY = isPasskeyActive ? -10 : isLoginMfa ? -4 : isRegisterAccount ? -3 : hasError ? 3 : 0
  const gemOpacity = hasError ? 0.85 : isRegisterSecurity ? 0.45 + strengthRatio * 0.55 : isLoginPassword && !passwordRevealed ? 0.5 : 1

  return (
    <div key={hasError ? `crest-err-${errorNonce}` : "crest-ok"} className={cn("eileithyia-crest relative flex h-full w-full items-center justify-center overflow-hidden select-none", hasError && "auth-shake", className)}>
      <svg
        viewBox="0 0 400 400"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="Eleuthia geometric crest"
        className="h-full max-h-[380px] w-full max-w-[380px]"
      >
        <defs>
          {/* Eleuthia signature gold gradient (flat, zero bloom filters) */}
          <linearGradient id={`${gradId}-gold`} x1="120" y1="70" x2="280" y2="330" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFBE0" />
            <stop offset="28%" stopColor="#FFE14D" />
            <stop offset="68%" stopColor="#E8B100" />
            <stop offset="100%" stopColor="#8A6A00" />
          </linearGradient>

          <linearGradient id={`${gradId}-gold-soft`} x1="200" y1="60" x2="200" y2="340" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFE14D" stopOpacity="0.22" />
            <stop offset="55%" stopColor="#E8B100" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#8A6A00" stopOpacity="0" />
          </linearGradient>

          <linearGradient id={`${gradId}-face`} x1="200" y1="110" x2="200" y2="295" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--foreground)" stopOpacity="0.96" />
            <stop offset="100%" stopColor="var(--foreground)" stopOpacity="0.78" />
          </linearGradient>

          <linearGradient id={`${gradId}-facet`} x1="140" y1="140" x2="260" y2="290" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--background)" stopOpacity="0.24" />
            <stop offset="100%" stopColor="var(--background)" stopOpacity="0.04" />
          </linearGradient>

          <linearGradient id={`${gradId}-horizon`} x1="80" y1="0" x2="320" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFE14D" stopOpacity="0" />
            <stop offset="50%" stopColor="#FFE14D" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#FFE14D" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Subtle Architectural Grid & Hairline Concentric Guides */}
        <g opacity="0.45">
          <line x1="200" y1="24" x2="200" y2="376" stroke="var(--border)" strokeWidth="0.75" strokeDasharray="3 7" />
          <line x1="24" y1="200" x2="376" y2="200" stroke="var(--border)" strokeWidth="0.75" strokeDasharray="3 7" />
          <circle cx="200" cy="200" r="168" stroke="var(--border)" strokeWidth="0.75" opacity="0.6" />
          <circle cx="200" cy="200" r="118" stroke="var(--border)" strokeWidth="0.75" opacity="0.45" />
          {/* Cardinal calibration ticks */}
          <line x1="200" y1="24" x2="200" y2="36" stroke="var(--border-strong)" strokeWidth="1.25" />
          <line x1="200" y1="364" x2="200" y2="376" stroke="var(--border-strong)" strokeWidth="1.25" />
          <line x1="24" y1="200" x2="36" y2="200" stroke="var(--border-strong)" strokeWidth="1.25" />
          <line x1="364" y1="200" x2="376" y2="200" stroke="var(--border-strong)" strokeWidth="1.25" />
        </g>

        {/* Soft Flat Dawn Wash Behind Crest (no blur filter) */}
        <circle
          cx="200"
          cy="200"
          r={isRegisterAccount ? 112 : isLoginPassword ? 88 : 102}
          fill={`url(#${gradId}-gold-soft)`}
          style={{
            ...EASE_STYLE,
            opacity: hasError ? 0.25 : isRegisterSecurity ? 0.4 + strengthRatio * 0.6 : 0.85,
          }}
        />

        {/* Eileithyia Threshold Arch (widens on register, shields on password) */}
        <g
          style={{
            ...EASE_STYLE,
            transformOrigin: "200px 210px",
            transform: `scale(${archScaleX}, ${archScaleY})`,
          }}
        >
          <path
            d="M112 292 V186 A88 88 0 0 1 288 186 V292"
            stroke={rimStroke}
            strokeWidth={hasError ? 1.75 : 1.25}
            strokeLinecap="round"
            opacity={isQuickConnect ? 0.25 : 0.8}
            style={EASE_STYLE}
          />
          <path
            d="M124 292 V190 A76 76 0 0 1 276 190 V292"
            stroke={`url(#${gradId}-gold)`}
            strokeWidth="0.9"
            strokeDasharray={isLoginPassword && !passwordRevealed ? "260" : "4 6"}
            opacity={isLoginPassword && !passwordRevealed ? 0.55 : isLoginMfa ? 0.75 : 0.35}
            style={EASE_STYLE}
          />
        </g>

        {/* Dawn Horizon Line */}
        <line
          x1="78"
          y1="292"
          x2="322"
          y2="292"
          stroke={`url(#${gradId}-horizon)`}
          strokeWidth="1.5"
          strokeLinecap="round"
          style={{
            ...EASE_STYLE,
            transform: `translateY(${horizonTranslateY}px)`,
            opacity: hasError ? 0.15 : horizonOpacity,
          }}
        />

        {/* Outer Orbital Framing Arcs (rotate per step) */}
        <g
          style={{
            ...EASE_STYLE,
            transformOrigin: "200px 200px",
            transform: `rotate(${outerRingRotate}deg)`,
            opacity: isRegisterSecurity || (isLoginMfa && mfaMethod && mfaMethod !== "passkey") ? 0.25 : 0.9,
          }}
        >
          <circle
            cx="200"
            cy="200"
            r="152"
            stroke={hasError ? "var(--negative)" : `url(#${gradId}-gold)`}
            strokeWidth="1.5"
            strokeDasharray="110 368"
            strokeLinecap="round"
            style={EASE_STYLE}
          />
          <circle
            cx="200"
            cy="200"
            r="152"
            stroke={hasError ? "var(--negative)" : "var(--border-strong)"}
            strokeWidth="1.2"
            strokeDasharray="60 418"
            strokeDashoffset="-240"
            strokeLinecap="round"
            style={EASE_STYLE}
          />
        </g>

        {/* Twin Horizontal 2FA Seal Arcs */}
        <g
          style={{
            ...EASE_STYLE,
            opacity: isLoginMfa ? 0.95 : 0,
            transformOrigin: "200px 200px",
            transform: `scale(${isLoginMfa ? 1 : 0.88})`,
          }}
        >
          <path d="M72 184 A130 130 0 0 1 328 184" stroke={`url(#${gradId}-gold)`} strokeWidth="1.5" strokeDasharray="3 5" opacity="0.55" />
          <path d="M72 216 A130 130 0 0 0 328 216" stroke={`url(#${gradId}-gold)`} strokeWidth="1.5" strokeDasharray="3 5" opacity="0.55" />
        </g>

        {/* Quick Connect Lateral Signal Arcs */}
        <g
          style={{
            ...EASE_STYLE,
            opacity: isQuickConnect ? 1 : 0,
            transformOrigin: "200px 200px",
            transform: `scale(${isQuickConnect ? 1 : 0.8})`,
          }}
        >
          <path d="M78 164 A54 54 0 0 0 78 236" stroke={`url(#${gradId}-gold)`} strokeWidth="2" strokeLinecap="round" />
          <path d="M58 148 A78 78 0 0 0 58 252" stroke={`url(#${gradId}-gold)`} strokeWidth="1.25" strokeLinecap="round" opacity="0.5" />
          <path d="M322 164 A54 54 0 0 1 322 236" stroke={`url(#${gradId}-gold)`} strokeWidth="2" strokeLinecap="round" />
          <path d="M342 148 A78 78 0 0 1 342 252" stroke={`url(#${gradId}-gold)`} strokeWidth="1.25" strokeLinecap="round" opacity="0.5" />
        </g>

        {/* Register Step 2: Live 5-Segment Password Strength Ring */}
        <g
          style={{
            ...EASE_STYLE,
            opacity: isRegisterSecurity ? 1 : 0,
            transformOrigin: "200px 200px",
            transform: `rotate(-90deg) scale(${isRegisterSecurity ? 1 : 0.92})`,
          }}
        >
          {Array.from({ length: STRENGTH_SEGMENT_COUNT }, (_, idx) => {
            const active = idx < passwordScore
            const offset = -idx * (STRENGTH_SEGMENT_LEN + STRENGTH_SEGMENT_GAP)
            return (
              <circle
                key={idx}
                cx="200"
                cy="200"
                r={STRENGTH_RING_RADIUS}
                stroke={active ? getStrengthColor(passwordScore, passwordMaxScore) : "var(--border)"}
                strokeWidth={active ? 3.5 : 2}
                strokeDasharray={`${STRENGTH_SEGMENT_LEN} ${STRENGTH_CIRCUMFERENCE - STRENGTH_SEGMENT_LEN}`}
                strokeDashoffset={offset}
                strokeLinecap="round"
                style={EASE_STYLE}
              />
            )
          })}
        </g>

        {/* MFA Code Entry: Smooth Progress Ring */}
        <g
          style={{
            ...EASE_STYLE,
            opacity: isLoginMfa && mfaMethod && mfaMethod !== "passkey" ? 1 : 0,
            transformOrigin: "200px 200px",
            transform: "rotate(-90deg)",
          }}
        >
          <circle cx="200" cy="200" r={CODE_RING_RADIUS} stroke="var(--border)" strokeWidth="2" />
          <circle
            cx="200"
            cy="200"
            r={CODE_RING_RADIUS}
            stroke={hasError ? "var(--negative)" : `url(#${gradId}-gold)`}
            strokeWidth="3.2"
            strokeDasharray={CODE_RING_CIRCUMFERENCE}
            strokeDashoffset={CODE_RING_CIRCUMFERENCE * (1 - clampedCodeProgress)}
            strokeLinecap="round"
            style={EASE_STYLE}
          />
        </g>

        {/* Privacy Shield Arc (closes gently beneath crest when entering masked password) */}
        <path
          d="M132 248 Q200 318 268 248"
          stroke={hasError ? "var(--negative)" : `url(#${gradId}-gold)`}
          strokeWidth="2"
          strokeLinecap="round"
          style={{
            ...EASE_STYLE,
            opacity: isLoginPassword && !passwordRevealed ? 0.9 : 0,
            transformOrigin: "200px 260px",
            transform: `translateY(${isLoginPassword && !passwordRevealed ? 0 : 12}px)`,
          }}
        />

        {/* Geometric Fox / Kitsune Crest */}
        <g
          style={{
            ...EASE_STYLE,
            transformOrigin: "200px 212px",
            transform: `translateY(${crestTranslateY}px) scale(${crestScale})`,
          }}
        >
          {/* Left Ear */}
          <g
            style={{
              ...EASE_STYLE,
              transformOrigin: "158px 158px",
              transform: `translateY(${earLiftY}px) rotate(${leftEarRotate}deg)`,
            }}
          >
            <polygon points="134,88 180,148 142,168" fill={`url(#${gradId}-face)`} stroke={hasError ? "var(--negative)" : "var(--border)"} strokeWidth="1" strokeLinejoin="round" />
            <polygon points="142,108 171,146 149,158" fill={`url(#${gradId}-gold)`} />
          </g>

          {/* Right Ear */}
          <g
            style={{
              ...EASE_STYLE,
              transformOrigin: "242px 158px",
              transform: `translateY(${earLiftY}px) rotate(${rightEarRotate}deg)`,
            }}
          >
            <polygon points="266,88 220,148 258,168" fill={`url(#${gradId}-face)`} stroke={hasError ? "var(--negative)" : "var(--border)"} strokeWidth="1" strokeLinejoin="round" />
            <polygon points="258,108 229,146 251,158" fill={`url(#${gradId}-gold)`} />
          </g>

          {/* Crown / Eileithyia Dawn Gem */}
          <g
            style={{
              ...EASE_STYLE,
              transformOrigin: "200px 134px",
              transform: `translateY(${gemTranslateY}px) scale(${isPasskeyActive ? 1.18 : 1})`,
              opacity: gemOpacity,
            }}
          >
            <polygon
              points="200,118 210,134 200,150 190,134"
              fill={hasError ? "var(--negative)" : `url(#${gradId}-gold)`}
              stroke="var(--background)"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
          </g>

          {/* Outer Head / Cheek Mane Silhouette */}
          <polygon
            points="200,142 260,164 274,204 242,248 200,282 158,248 126,204 140,164"
            fill={`url(#${gradId}-face)`}
            stroke={hasError ? "var(--negative)" : "var(--border-strong)"}
            strokeWidth="1.2"
            strokeLinejoin="round"
            style={EASE_STYLE}
          />

          {/* Subtle Left / Right Geometric Cheek Facets */}
          <polygon points="200,142 140,164 126,204 176,208 200,282" fill={`url(#${gradId}-facet)`} />
          <polygon points="200,142 260,164 274,204 224,208 200,282" fill="var(--background)" opacity="0.08" />

          {/* Gold Cheek Markings */}
          <path d="M138 204 L162 214 L152 232 Z" fill={`url(#${gradId}-gold)`} opacity={hasError ? 0.45 : 0.85} style={EASE_STYLE} />
          <path d="M262 204 L238 214 L248 232 Z" fill={`url(#${gradId}-gold)`} opacity={hasError ? 0.45 : 0.85} style={EASE_STYLE} />

          {/* Central Forehead Stripe (echoing Eileithyia light ray) */}
          <polygon points="200,150 209,184 200,206 191,184" fill={`url(#${gradId}-gold)`} opacity={hasError ? 0.35 : 0.65} style={EASE_STYLE} />

          {/* Reactive Eyes */}
          <g>
            {/* Open / Peeking Eyes */}
            <g
              style={{
                ...EASE_STYLE,
                transformOrigin: "200px 202px",
                opacity: eyesClosed ? 0 : 1,
                transform: `scaleY(${eyesClosed ? 0.1 : eyesPeeking ? 1.15 : 1})`,
              }}
            >
              {/* Left Eye */}
              <polygon
                points="160,196 186,204 174,212 158,205"
                fill={hasError ? "var(--negative)" : `url(#${gradId}-gold)`}
                style={EASE_STYLE}
              />
              {/* Right Eye */}
              <polygon
                points="240,196 214,204 226,212 242,205"
                fill={hasError ? "var(--negative)" : `url(#${gradId}-gold)`}
                style={EASE_STYLE}
              />
              {/* Crisp focus glint when peeking */}
              <circle cx="174" cy="204" r="1.8" fill="#FFFBE0" opacity={eyesPeeking ? 1 : 0} style={EASE_STYLE} />
              <circle cx="226" cy="204" r="1.8" fill="#FFFBE0" opacity={eyesPeeking ? 1 : 0} style={EASE_STYLE} />
            </g>

            {/* Closed Calm Privacy Lashes (while password is masked) */}
            <g
              style={{
                ...EASE_STYLE,
                opacity: eyesClosed ? 1 : 0,
                transformOrigin: "200px 206px",
                transform: `translateY(${eyesClosed ? 0 : -4}px)`,
              }}
            >
              <path d="M160 202 Q173 212 186 204" stroke="var(--background)" strokeWidth="2.8" strokeLinecap="round" opacity="0.88" />
              <path d="M240 202 Q227 212 214 204" stroke="var(--background)" strokeWidth="2.8" strokeLinecap="round" opacity="0.88" />
            </g>
          </g>

          {/* Snout Bridge Highlight */}
          <line x1="200" y1="210" x2="200" y2="256" stroke="var(--background)" strokeWidth="1" opacity="0.22" />

          {/* Minimal Nose Diamond */}
          <polygon
            points="200,256 209,264 200,274 191,264"
            fill={hasError ? "var(--negative)" : `url(#${gradId}-gold)`}
            style={EASE_STYLE}
          />
        </g>
      </svg>
    </div>
  )
}
