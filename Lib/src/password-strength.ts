export interface PasswordStrengthRuleItem {
  key: string
  label: string
  passed: boolean
}

export interface PasswordStrengthEvaluation {
  rules: PasswordStrengthRuleItem[]
  score: number
  maxScore: number
  strengthLabel: string
  isValid: boolean
}

export const PASSWORD_MIN_LENGTH = 12
export const PASSWORD_MIN_NUMBERS = 2
export const PASSWORD_RULE_COUNT = 5

export function evaluatePasswordStrength(pw: string): PasswordStrengthEvaluation {
  const numbers = (pw.match(/\d/g) ?? []).length
  const rules: PasswordStrengthRuleItem[] = [
    { key: "length", label: `At least ${PASSWORD_MIN_LENGTH} characters`, passed: pw.length >= PASSWORD_MIN_LENGTH },
    { key: "numbers", label: `At least ${PASSWORD_MIN_NUMBERS} numbers`, passed: numbers >= PASSWORD_MIN_NUMBERS },
    { key: "upper", label: "At least 1 uppercase letter", passed: /[A-Z]/.test(pw) },
    { key: "lower", label: "At least 1 lowercase letter", passed: /[a-z]/.test(pw) },
    { key: "special", label: "At least 1 special character", passed: /[^A-Za-z0-9]/.test(pw) },
  ]
  const score = rules.filter((r) => r.passed).length
  const strengthLabel = score <= 2 ? "Weak" : score < PASSWORD_RULE_COUNT ? "Good" : "Strong"
  return {
    rules,
    score,
    maxScore: PASSWORD_RULE_COUNT,
    strengthLabel,
    isValid: score === PASSWORD_RULE_COUNT,
  }
}
