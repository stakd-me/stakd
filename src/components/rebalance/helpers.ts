// Structured Signal: drift is a threshold, not money, so it is never
// pos/neg; it turns `warn` only once it leaves the hold zone. Buy and sell
// are directions, not gains and losses, so they carry a glyph (see
// RebalanceActionChip), never green and red. Concentration is `caution`.

export function getDeviationColor(deviation: number, holdZonePercent = 5) {
  const abs = Math.abs(deviation);
  if (abs <= 1) return "text-text-muted";
  if (abs > holdZonePercent) return "text-status-warning";
  return "text-text-secondary";
}

export function getActionBadge(action: string) {
  return action === "hold"
    ? "border-border-faint text-text-muted"
    : "border-border-subtle text-text-secondary";
}

export function getSeverityBadge(severity: string) {
  return severity === "high"
    ? "bg-status-caution-soft text-status-caution border-status-caution-border"
    : "text-status-caution border-status-caution-border";
}

export function getAlertTypeLabel(type: string) {
  switch (type) {
    case "concentration_token":
      return "Token Concentration";
    default:
      return "Deviation";
  }
}
