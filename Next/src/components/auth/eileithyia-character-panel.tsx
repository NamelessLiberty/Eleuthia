"use client"

import * as React from "react"
import { cn, Iris, isSupportedIrisCode } from "@NamelessLiberty/hephaestus"
import type { CrestAuthTab, CrestLoginStep, CrestMfaMethod, CrestRegisterStep } from "./eileithyia-crest-svg"

export type CharacterPose = "welcome" | "cover-eyes" | "peek" | "verify" | "celebrate" | "error"

const POSES: ReadonlyArray<{ id: CharacterPose; alt: string }> = [
  { id: "welcome", alt: "Iris waving hello" },
  { id: "cover-eyes", alt: "Iris covering her eyes for privacy" },
  { id: "peek", alt: "Iris peeking playfully" },
  { id: "verify", alt: "Iris holding a verification key" },
  { id: "celebrate", alt: "Iris celebrating with a thumbs up" },
  { id: "error", alt: "Iris startled by an error" },
]

export interface EileithyiaCharacterPanelProps {
  tab: CrestAuthTab
  loginStep: CrestLoginStep
  registerStep: CrestRegisterStep
  mfaMethod?: CrestMfaMethod
  codeProgress?: number
  passwordScore?: number
  passwordMaxScore?: number
  passwordRevealed?: boolean
  isPasskeyActive?: boolean
  hasError?: boolean
  errorNonce?: number
  className?: string
}

const STRENGTH_SEGMENTS = 5

function resolvePose(props: EileithyiaCharacterPanelProps): CharacterPose {
  if (props.hasError) return "error"
  if (props.tab === "register") {
    if (props.registerStep === "security") {
      return props.passwordRevealed ? "peek" : "cover-eyes"
    }
    return "celebrate"
  }
  if (props.loginStep === "password") {
    return props.passwordRevealed ? "peek" : "cover-eyes"
  }
  if (props.loginStep === "mfa" || props.loginStep === "quick-connect" || props.isPasskeyActive) {
    return "verify"
  }
  return "welcome"
}

function resolveColorClass(props: EileithyiaCharacterPanelProps): string {
  const {
    tab,
    loginStep,
    registerStep,
    codeProgress = 0,
    passwordScore = 0,
    passwordMaxScore = STRENGTH_SEGMENTS,
    passwordRevealed = false,
    isPasskeyActive = false,
    hasError = false,
  } = props

  if (hasError) return "text-negative"

  if (tab === "register" && registerStep === "security") {
    if (passwordScore <= 0) return "text-iris"
    const ratio = passwordMaxScore > 0 ? passwordScore / passwordMaxScore : 0
    if (ratio <= 0.25) return "text-negative"
    if (ratio <= 0.55) return "text-warning"
    if (ratio < 1) return "text-primary"
    return "text-positive"
  }

  if (tab === "login" && loginStep === "password") {
    return passwordRevealed ? "text-warning" : "text-primary"
  }

  if (loginStep === "mfa" || loginStep === "quick-connect" || isPasskeyActive) {
    return codeProgress >= 1 ? "text-positive" : "text-primary"
  }

  if (tab === "register") return "text-primary"

  return "text-iris"
}

export function EileithyiaCharacterPanel(props: EileithyiaCharacterPanelProps) {
  const { hasError = false, errorNonce = 0, className } = props
  const activePose = resolvePose(props)
  const colorClass = resolveColorClass(props)

  return (
    <div
      key={hasError ? `char-err-${errorNonce}` : "char-ok"}
      className={cn(
        "eileithyia-crest relative flex h-full w-full items-center justify-center overflow-hidden select-none",
        hasError && "auth-shake",
        className
      )}
    >
      {/* Stacked preloaded theme-aware Iris SVG poses tinted by auth state */}
      <div className="relative h-full w-full">
        {POSES.map((pose) => {
          const isActive = pose.id === activePose
          const resolvedCode = isSupportedIrisCode(pose.id) ? pose.id : "welcome"
          return (
            <div
              key={pose.id}
              aria-hidden={!isActive}
              className={cn(
                "absolute inset-0 flex items-center justify-center transition-[opacity,transform] duration-300 ease-(--ease-spring) motion-reduce:transition-opacity",
                isActive ? "scale-100 translate-y-0 opacity-100" : "pointer-events-none scale-[0.97] translate-y-1.5 opacity-0"
              )}
            >
              <Iris
                code={resolvedCode}
                size="full"
                label={pose.alt}
                decorative={!isActive}
                preserveAspectRatio="xMidYMid meet"
                className={cn(
                  "h-full w-full scale-[1.03] transition-[color,opacity] duration-300 motion-reduce:transition-none",
                  colorClass
                )}
              />
            </div>
          )
        })}
      </div>
    </div>
  )
}
