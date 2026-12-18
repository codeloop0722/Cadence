export const ANCHOR_STATUSES = ['未验证', '验证中', '已确认', '已放弃'] as const;

export type AnchorStatus = (typeof ANCHOR_STATUSES)[number];

export const REVIEW_RANGES = [
  { value: 'all', label: '全部' },
  { value: '7d', label: '最近7天' },
  { value: '30d', label: '最近30天' },
] as const;

export type ReviewRange = (typeof REVIEW_RANGES)[number]['value'];

/** A creation-time boundary shared by the overview, lists and review sheet. */
export function withinReviewRange(value: string, range: ReviewRange, now = Date.now()): boolean {
  if (range === 'all') return true;
  const days = range === '7d' ? 7 : 30;
  const time = Date.parse(value);
  return Number.isFinite(time) && time >= now - days * 24 * 60 * 60 * 1000;
}

/** A visual tone only; the status text is always the user-facing value. */
export function anchorStatusClass(status: AnchorStatus): string {
  switch (status) {
    case '验证中':
      return 'is-verifying';
    case '已确认':
      return 'is-confirmed';
    case '已放弃':
      return 'is-abandoned';
    default:
      return 'is-unverified';
  }
}
