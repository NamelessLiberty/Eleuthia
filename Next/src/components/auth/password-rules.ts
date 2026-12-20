import type { PasswordStrengthRule } from "@NamelessLiberty/hephaestus"
import {
  PASSWORD_MIN_LENGTH,
  PASSWORD_MIN_NUMBERS,
  PASSWORD_STRENGTH_FAIR_THRESHOLD,
  PASSWORD_STRENGTH_GOOD_THRESHOLD,
  PASSWORD_STRENGTH_WEAK_THRESHOLD,
} from "../../constants"

export interface PasswordEvaluation {
  rules: PasswordStrengthRule[]
  score: number
  strengthLabel: string
  isValid: boolean
}

function getStrengthLabel(score: number): string {
  if (score >= PASSWORD_STRENGTH_GOOD_THRESHOLD + 1) return "Very Strong"
  if (score >= PASSWORD_STRENGTH_GOOD_THRESHOLD) return "Strong"
  if (score >= PASSWORD_STRENGTH_FAIR_THRESHOLD) return "Fair"
  if (score >= PASSWORD_STRENGTH_WEAK_THRESHOLD) return "Weak"
  return "Too Weak"
}

export function evaluatePassword(password: string): PasswordEvaluation {
  const digitCount = (password.match(/\d/g) ?? []).length
  const rules: PasswordStrengthRule[] = [
    {
      key: "length",
      label: `At least ${PASSWORD_MIN_LENGTH} characters`,
      passed: password.length >= PASSWORD_MIN_LENGTH,
    },
    {
      key: "numbers",
      label: `At least ${PASSWORD_MIN_NUMBERS} numbers`,
      passed: digitCount >= PASSWORD_MIN_NUMBERS,
    },
    {
      key: "uppercase",
      label: "At least 1 uppercase letter",
      passed: /[A-Z]/.test(password),
    },
    {
      key: "lowercase",
      label: "At least 1 lowercase letter",
      passed: /[a-z]/.test(password),
    },
    {
      key: "special",
      label: "At least 1 special character",
      passed: /[^A-Za-z0-9]/.test(password),
    },
  ]

  const score = rules.filter((r) => r.passed).length
  return {
    rules,
    score,
    strengthLabel: getStrengthLabel(score),
    isValid: score === rules.length,
  }
}
