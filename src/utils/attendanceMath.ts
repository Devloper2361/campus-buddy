/**
 * Exact attendance computation utilities (never relies on pre-rounded percentages).
 * Formula: Attendance = (Attended / Total) * 100
 */

export const ATTENDANCE_TARGET_RATIO = 0.75;
export const ATTENDANCE_TARGET_PERCENT = 75;

export function getExactAttendancePercent(attended: number, total: number): number {
  if (!Number.isFinite(attended) || !Number.isFinite(total) || total <= 0) {
    return 0;
  }
  const safeAttended = Math.max(0, Math.min(attended, total));
  return (safeAttended / total) * 100;
}

export function formatAttendancePercent(attended: number, total: number): string {
  if (total <= 0) return '0.00%';
  return `${getExactAttendancePercent(attended, total).toFixed(2)}%`;
}

/**
 * Minimum consecutive classes to attend to reach >= 75% (exact algebra):
 * (attended + x) / (total + x) >= targetRatio
 * => x >= (targetRatio * total - attended) / (1 - targetRatio)
 */
export function getClassesNeededForTarget(
  attended: number,
  total: number,
  targetRatio: number = ATTENDANCE_TARGET_RATIO
): number {
  if (total <= 0) return 0;
  const safeAttended = Math.max(0, Math.min(attended, total));
  if (safeAttended / total >= targetRatio) return 0;
  const numerator = targetRatio * total - safeAttended;
  const denominator = 1 - targetRatio;
  if (denominator <= 0) return 0;
  return Math.max(0, Math.ceil(numerator / denominator - 1e-12));
}

/**
 * Maximum consecutive classes that can be missed while staying >= 75%:
 * attended / (total + y) >= targetRatio
 * => y <= (attended / targetRatio) - total
 */
export function getMaxMissableClasses(
  attended: number,
  total: number,
  targetRatio: number = ATTENDANCE_TARGET_RATIO
): number {
  if (total <= 0 || targetRatio <= 0) return 0;
  const safeAttended = Math.max(0, Math.min(attended, total));
  if (safeAttended / total < targetRatio) return 0;
  return Math.max(0, Math.floor(safeAttended / targetRatio - total + 1e-12));
}

export function getAttendanceStatus(
  attended: number,
  total: number
): 'Safe' | 'Borderline' | 'Shortage' {
  const pct = getExactAttendancePercent(attended, total);
  if (pct < 75) return 'Shortage';
  if (pct < 80) return 'Borderline';
  return 'Safe';
}

export function predictAttendanceAfterDelta(
  attended: number,
  total: number,
  willAttend: number,
  willMiss: number
): {
  newAttended: number;
  newTotal: number;
  percentage: number;
  formatted: string;
  status: 'Safe' | 'Borderline' | 'Shortage';
} {
  const safeAttendMore = Math.max(0, Math.floor(willAttend || 0));
  const safeMissMore = Math.max(0, Math.floor(willMiss || 0));
  const safeBaseAttended = Math.max(0, Math.min(attended, total));
  const newAttended = safeBaseAttended + safeAttendMore;
  const newTotal = Math.max(0, total) + safeAttendMore + safeMissMore;
  const percentage = getExactAttendancePercent(newAttended, newTotal);
  return {
    newAttended,
    newTotal,
    percentage,
    formatted: formatAttendancePercent(newAttended, newTotal),
    status: getAttendanceStatus(newAttended, newTotal),
  };
}
