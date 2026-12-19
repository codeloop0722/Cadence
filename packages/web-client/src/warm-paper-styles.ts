/**
 * Warm-paper reading layer.
 * Loaded after CADENCE_STYLES so the Chinese-first reading system can refine
 * legacy tone and spacing without changing any component behaviour.
 */
export const WARM_PAPER_STYLES = `
.cadence-dsh-panel,
.cadence-app,
.cadence-center {
  --c-bg: #F4F1EA;
  --c-paper: #FBF9F4;
  --c-card: #FBF9F4;
  --c-ink: #1F2622;
  --c-muted: #4D5852;
  --c-faint: #858C85;
  --c-line: #E4DED1;
  --c-soft: #EEE9DF;
  --c-accent: #24463A;
  --c-accent-strong: #19372D;
  --c-link: #405D4F;
  --c-danger: #7A5147;
  --c-danger-bg: #F2E8E2;
  font-family: "Inter", "Segoe UI", "MiSans", "HarmonyOS Sans SC", "PingFang SC", "Noto Sans SC", "Microsoft YaHei UI", sans-serif;
  font-size: 16px;
  line-height: 1.88;
  letter-spacing: .025em;
  font-synthesis: none;
  font-variant-numeric: tabular-nums lining-nums;
  font-feature-settings: "tnum" 1, "lnum" 1;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  text-rendering: optimizeLegibility;
  color: var(--c-ink);
}

.cadence-app,
.cadence-center,
.cadence-dsh-panel {
  background: var(--c-bg);
}

.cadence-center { padding: 40px; }

.cadence-app *,
.cadence-app *::before,
.cadence-app *::after,
.cadence-center *,
.cadence-center *::before,
.cadence-center *::after {
  box-sizing: border-box;
  font-synthesis: none;
}

.cadence-app button,
.cadence-app input,
.cadence-app select,
.cadence-app textarea,
.cadence-center button,
.cadence-center input,
.cadence-center select,
.cadence-center textarea {
  font-family: inherit;
  letter-spacing: inherit;
}

.cadence-app h1,
.cadence-app h2,
.cadence-app h3,
.cadence-app h4,
.cadence-center h1,
.cadence-center h2,
.cadence-center h3 {
  color: var(--c-ink);
  font-family: inherit;
  font-weight: 650;
  letter-spacing: .02em;
  line-height: 1.45;
  text-wrap: balance;
}

.cadence-app h1,
.cadence-center h1 { font-size: clamp(30px, 3.2vw, 34px); line-height: 1.4; }
.cadence-app h2,
.cadence-center h2 { font-size: clamp(24px, 2.4vw, 27px); line-height: 1.45; }
.cadence-app h3 { font-size: 19px; line-height: 1.5; }

.cadence-app p,
.cadence-app dd,
.cadence-app li,
.cadence-center p {
  text-align: left;
}

.cadence-app a,
.cadence-center a { color: var(--c-link); text-underline-offset: 3px; }

.cadence-app ::selection,
.cadence-center ::selection {
  background: #DFE7DD;
  color: var(--c-ink);
}

/* Shell and page rhythm */
.cadence-app .cadence-shell { background: var(--c-bg); }
.cadence-app .cadence-sidebar {
  background: #EFEAE0;
  border-right: 0;
  box-shadow: none;
}
.cadence-app .cadence-main {
  min-width: 0;
  padding: 44px clamp(40px, 4vw, 48px) 64px;
  background: var(--c-bg);
}
.cadence-app .cadence-main-inner {
  display: flex;
  flex-direction: column;
  gap: 20px;
  width: 100%;
  max-width: 800px;
  margin-inline: auto;
}
.cadence-app .cadence-main-head { margin-bottom: 0; }
.cadence-app.cadence-app-embedded .cadence-main { padding-top: 62px; }
.cadence-app .cadence-brand-name,
.cadence-app .cadence-brand-sub { font-family: inherit; letter-spacing: .04em; }
.cadence-app .cadence-brand-name { font-size: 22px; font-weight: 700; }
.cadence-app .cadence-brand-sub { color: var(--c-muted); font-size: 12px; }
.cadence-app .cadence-nav { gap: 5px; }
.cadence-app .cadence-nav-label {
  margin: 0 12px 5px;
  color: var(--c-muted);
  font-size: 11px;
  font-weight: 650;
  letter-spacing: .12em;
}
.cadence-app .cadence-nav a {
  display: flex;
  align-items: center;
  min-height: 42px;
  padding: 10px 14px;
  border-radius: 11px;
  color: var(--c-ink);
  font-family: inherit;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: .04em;
  text-decoration: none;
}
.cadence-app .cadence-nav a:hover { background: rgba(36, 70, 58, .055); }
.cadence-app .cadence-nav a[aria-current="page"] {
  background: #E2EAE2;
  color: var(--c-accent);
  font-weight: 700;
}
.cadence-app .cadence-sidebar-foot { border-top-color: var(--c-line); }
.cadence-app .cadence-sidebar-foot p { color: var(--c-muted); font-size: 12px; }
.cadence-app .cadence-dsh-launcher { min-height: 40px; padding: 7px 12px; border-radius: 10px; font-size: 14px; }
.cadence-app .cadence-dsh-launcher-mark { border-radius: 8px; background: var(--c-accent); font-family: inherit; font-size: 15px; }

/* Surfaces: paper and breathing room instead of outlines */
.cadence-app .cadence-card,
.cadence-center .cadence-card,
.cadence-app .cadence-auth-card,
.cadence-center .cadence-auth-card {
  padding: 26px 32px;
  border: 0;
  border-radius: 18px;
  background: var(--c-paper);
  box-shadow: none;
}
.cadence-app .cadence-card + .cadence-card { margin-top: 0; }
.cadence-app .cadence-welcome { background: var(--c-paper); }
.cadence-app .cadence-welcome h2 { margin-bottom: 10px; font-size: clamp(24px, 2.6vw, 27px); font-weight: 650; }
.cadence-app .cadence-welcome > p { max-width: 680px; color: var(--c-muted); font-size: 16px; line-height: 1.88; }
.cadence-app .cadence-home-modules { margin-top: 0; }
.cadence-app .cadence-home-module-grid { gap: 18px; }
.cadence-app .cadence-home-module-card {
  padding: 26px 32px;
  border: 0;
  border-radius: 18px;
  background: var(--c-paper);
  box-shadow: none;
}
.cadence-app .cadence-home-module-card:hover { background: #F8F5EF; }
.cadence-app .cadence-home-module-card p { color: var(--c-muted); font-size: 15px; line-height: 1.85; }
.cadence-app .cadence-home-empty { color: var(--c-muted); font-size: 15px; }
.cadence-app .cadence-credential-box,
.cadence-center .cadence-credential-box {
  padding: 16px 18px;
  border: 0;
  border-radius: 12px;
  background: #F4F0E7;
}
.cadence-app .cadence-eyebrow,
.cadence-center .cadence-eyebrow {
  margin-bottom: 8px;
  color: var(--c-muted);
  font-size: 12px;
  font-weight: 650;
  letter-spacing: .12em;
  line-height: 1.6;
}
.cadence-app .cadence-mark,
.cadence-center .cadence-mark { font-family: inherit; }

.cadence-app .cadence-reflection,
.cadence-app .cadence-anchor-workspace { gap: 20px; }
.cadence-app .cadence-reflection-topbar,
.cadence-app .cadence-reflection-toolbar {
  padding-bottom: 0;
  border-bottom: 0;
}

/* Writing: comfortable measure, line height, and pre-wrap reflections */
.cadence-app .cadence-reflection-body,
.cadence-app .cadence-review-text,
.cadence-app .cadence-reflection-detail-text,
.cadence-app .cadence-reflection-search-snippet,
.cadence-app .cadence-anchor-version-body,
.cadence-app .cadence-anchor-bound p,
.cadence-app .cadence-anchor-source-banner p,
.cadence-app .cadence-reflection-detail-anchor-list p,
.cadence-app .cadence-anchor-origin p {
  max-width: 680px;
  color: var(--c-ink);
  font-size: 16px;
  line-height: 1.88;
  letter-spacing: .025em;
  text-align: left;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  tab-size: 4;
}
.cadence-app .cadence-reflection-body { margin-top: 2px; }
.cadence-app .cadence-reflection-detail-text { margin-top: 12px; }
.cadence-app .cadence-review-text { margin: 10px 0 0; }
.cadence-app .cadence-anchor-version-body { margin: 8px 0 0; }
.cadence-app .cadence-anchor-bound p { max-height: 150px; }
.cadence-app .cadence-anchor-origin { padding: 10px 0 10px 14px; border: 0; border-left: 2px solid #C8D3C9; border-radius: 0; background: transparent; color: var(--c-muted); }
.cadence-app .cadence-anchor-origin > span { color: var(--c-muted); font-size: 12px; }
.cadence-app .cadence-anchor-source-inline { padding: 6px 10px; border: 0; border-radius: 8px; background: #F2EEE5; color: var(--c-muted); font-family: inherit; font-size: 13px; }
.cadence-app .cadence-anchor-source-inline .cadence-anchor-source-text { color: var(--c-muted); font-size: 13px; }

.cadence-app .cadence-reflection-lede,
.cadence-app .cadence-review-lede,
.cadence-app .cadence-reflection-page-sub,
.cadence-app .cadence-reflection-page-body > .cadence-reflection-lede {
  max-width: 680px;
  color: var(--c-muted);
  font-size: 15px;
  line-height: 1.88;
}
.cadence-app .cadence-reflection-detail-anchors > p,
.cadence-app .cadence-reflection-detail-section-head p { max-width: 680px; color: var(--c-muted); font-size: 14px; line-height: 1.8; }
.cadence-app .cadence-reflection-inline-hint,
.cadence-app .cadence-review-count,
.cadence-app .cadence-review-control,
.cadence-app .cadence-list-filter-label {
  max-width: 680px;
  color: var(--c-muted);
  font-size: 14px;
  line-height: 1.8;
  letter-spacing: .02em;
}
.cadence-app .cadence-anchor-body-hint { margin-top: 4px; }
.cadence-app .cadence-anchor-first-hint { margin: 0; }

/* Dates are the one deliberately quiet piece of metadata */
.cadence-app time,
.cadence-app .cadence-reflection-time,
.cadence-app .cadence-reflection-detail-times,
.cadence-app .cadence-anchor-status-time,
.cadence-app .cadence-anchor-version-head time,
.cadence-app .cadence-review-item-head time,
.cadence-app .cadence-backup-list strong {
  color: var(--c-faint);
  font-variant-numeric: tabular-nums lining-nums;
  letter-spacing: .02em;
}
.cadence-app .cadence-reflection-time { margin-top: 4px; font-size: 13px; line-height: 1.7; }
.cadence-app .cadence-reflection-detail-times { gap: 8px 24px; margin-top: 2px; font-size: 13px; line-height: 1.7; }
.cadence-app .cadence-anchor-status-time { margin-left: auto; font-size: 13px; line-height: 1.6; }
.cadence-app .cadence-anchor-version-head time { font-size: 13px; }
.cadence-app .cadence-review-item-head time { font-size: 13px; line-height: 1.7; }

/* Buttons, links, fields: Chinese-width labels and restrained emphasis */
.cadence-app .cadence-button,
.cadence-center .cadence-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 42px;
  padding: 9px 20px;
  border: 1px solid transparent;
  border-radius: 11px;
  background: transparent;
  color: var(--c-ink);
  font-family: inherit;
  font-size: 15px;
  font-weight: 600;
  line-height: 1.5;
  letter-spacing: .035em;
  white-space: nowrap;
  box-shadow: none;
  transition: background-color .15s ease, border-color .15s ease, color .15s ease;
}
.cadence-app .cadence-button-compact,
.cadence-center .cadence-button-compact { min-height: 36px; padding: 7px 15px; font-size: 14px; line-height: 1.5; }
.cadence-app .cadence-button-primary,
.cadence-center .cadence-button-primary {
  border-color: var(--c-accent);
  background: var(--c-accent);
  color: #FFFDF9;
  box-shadow: none;
}
.cadence-app .cadence-button-primary:hover:not(:disabled),
.cadence-center .cadence-button-primary:hover:not(:disabled) { border-color: var(--c-accent-strong); background: var(--c-accent-strong); }
.cadence-app .cadence-button-secondary,
.cadence-center .cadence-button-secondary {
  border-color: #D8D1C3;
  background: transparent;
  color: var(--c-ink);
}
.cadence-app .cadence-button-secondary:hover:not(:disabled),
.cadence-center .cadence-button-secondary:hover:not(:disabled) { border-color: #C4CEC3; background: #F1EEE5; }
.cadence-app .cadence-button-quiet,
.cadence-app .cadence-button-danger-quiet,
.cadence-center .cadence-button-quiet {
  border-color: transparent;
  background: transparent;
  color: var(--c-link);
  font-weight: 550;
}
.cadence-app .cadence-button-quiet:hover:not(:disabled),
.cadence-center .cadence-button-quiet:hover:not(:disabled) { background: #EEEAE0; color: var(--c-accent); }
.cadence-app .cadence-button-danger-quiet,
.cadence-center .cadence-button-danger-quiet { border-color: transparent; background: transparent; color: #7A5147; font-weight: 550; }
.cadence-app .cadence-button-danger-quiet:hover:not(:disabled),
.cadence-center .cadence-button-danger-quiet:hover:not(:disabled) { background: var(--c-danger-bg); color: #684239; }
.cadence-app .cadence-button-danger,
.cadence-center .cadence-button-danger {
  border-color: #76564C;
  background: #76564C;
  color: #FFFDF9;
}
.cadence-app .cadence-button-danger:hover:not(:disabled),
.cadence-center .cadence-button-danger:hover:not(:disabled) { border-color: #64473E; background: #64473E; }
.cadence-app .cadence-button:disabled,
.cadence-center .cadence-button:disabled { opacity: .52; }

.cadence-app .cadence-reflection-back,
.cadence-app .cadence-reflection-card-link,
.cadence-app .cadence-reflection-anchor-link,
.cadence-app .cadence-reflection-tool-toggle,
.cadence-app .cadence-reflection-overflow-trigger {
  min-height: 38px;
  padding: 7px 16px;
  border: 1px solid #D9D2C4;
  border-radius: 999px;
  background: transparent;
  color: var(--c-link);
  font-family: inherit;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.5;
  letter-spacing: .03em;
  box-shadow: none;
}
.cadence-app .cadence-reflection-back:hover:not(:disabled),
.cadence-app .cadence-reflection-card-link:hover:not(:disabled),
.cadence-app .cadence-reflection-anchor-link:hover:not(:disabled),
.cadence-app .cadence-reflection-tool-toggle:hover,
.cadence-app .cadence-reflection-overflow-trigger:hover { border-color: #C5D0C5; background: #F1EEE5; color: var(--c-accent); }
.cadence-app .cadence-reflection-overflow-trigger { min-width: 38px; padding: 7px 12px; letter-spacing: .05em; }
.cadence-app .cadence-reflection-anchor-link { justify-self: start; }

.cadence-app .cadence-reflection-tabs,
.cadence-app .cadence-overview-ranges,
.cadence-app .cadence-review-segments {
  gap: 3px;
  padding: 4px;
  border-radius: 12px;
  background: #E9E3D8;
}
.cadence-app .cadence-reflection-tabs button,
.cadence-app .cadence-overview-ranges button,
.cadence-app .cadence-review-segments button {
  min-width: 78px;
  min-height: 40px;
  padding: 8px 20px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--c-muted);
  font-family: inherit;
  font-size: 15px;
  font-weight: 600;
  line-height: 1.5;
  box-shadow: none;
}
.cadence-app .cadence-overview-ranges button,
.cadence-app .cadence-review-segments button { min-width: 0; min-height: 36px; padding: 7px 15px; font-size: 14px; }
.cadence-app .cadence-reflection-tabs button:hover,
.cadence-app .cadence-overview-ranges button:hover,
.cadence-app .cadence-review-segments button:hover { color: var(--c-ink); }
.cadence-app .cadence-reflection-tabs button.is-active,
.cadence-app .cadence-overview-ranges button.is-active,
.cadence-app .cadence-review-segments button.is-active {
  background: #FBF9F4;
  color: var(--c-accent);
  box-shadow: inset 0 0 0 1px #D5DED4;
}
.cadence-app .cadence-overview-quiet .cadence-overview-ranges { gap: 6px; padding: 0; background: transparent; }
.cadence-app .cadence-overview-quiet .cadence-overview-ranges button {
  min-height: 36px;
  padding: 7px 15px;
  border: 1px solid #DAD3C5;
  border-radius: 999px;
  background: transparent;
  font-size: 14px;
}
.cadence-app .cadence-overview-quiet .cadence-overview-ranges button.is-active { border-color: #A8B9AC; background: #E8EFE8; color: var(--c-accent); box-shadow: none; }

.cadence-app .cadence-reflection-filter-chip,
.cadence-app .cadence-reflection-chip,
.cadence-app .cadence-anchor-source-inline {
  min-height: 36px;
  padding: 7px 15px;
  border: 1px solid #DAD3C5;
  border-radius: 999px;
  background: transparent;
  color: var(--c-muted);
  font-family: inherit;
  font-size: 14px;
  line-height: 1.5;
  letter-spacing: .025em;
}
.cadence-app .cadence-reflection-filter-chip:hover:not(:disabled),
.cadence-app .cadence-reflection-chip:hover { border-color: #BFCBC0; background: #F1EEE5; color: var(--c-ink); }
.cadence-app .cadence-reflection-filter-chip.is-active,
.cadence-app .cadence-reflection-chip.is-selected {
  border-color: #A8B9AC;
  background: #E5EDE5;
  color: var(--c-accent);
  font-weight: 650;
}
.cadence-app .cadence-reflection-chip { padding-left: 12px; }
.cadence-app .cadence-reflection-chip-count { font-size: 12px; opacity: .82; }
.cadence-app .cadence-reflection-chip input { accent-color: var(--c-accent); }

/* Fields and focus */
.cadence-app input:not([type="checkbox"]):not([type="radio"]):not([type="file"]),
.cadence-app textarea,
.cadence-app select,
.cadence-center input:not([type="checkbox"]):not([type="radio"]):not([type="file"]),
.cadence-center textarea {
  padding: 10px 14px;
  border: 1px solid #D7D0C2;
  border-radius: 11px;
  background: #FFFDF9;
  color: var(--c-ink);
  font-family: inherit;
  font-size: 16px;
  line-height: 1.75;
  letter-spacing: .02em;
  box-shadow: none;
}
.cadence-app textarea { resize: vertical; }
.cadence-app select { font-size: 14px; }
.cadence-app .cadence-code-input,
.cadence-center .cadence-code-input {
  font-family: "Cascadia Code", "SFMono-Regular", Consolas, "Liberation Mono", monospace;
  font-size: 14px;
  line-height: 1.7;
  letter-spacing: .055em;
}
.cadence-app input::placeholder,
.cadence-app textarea::placeholder,
.cadence-center input::placeholder { color: #68746C; opacity: 1; }
.cadence-app .cadence-reflection-field > span,
.cadence-app .cadence-anchor-body-field > span,
.cadence-app .cadence-reflection-dimensions legend,
.cadence-app .cadence-reflection-new-dimension > label { color: var(--c-ink); font-size: 14px; font-weight: 650; }
.cadence-app .cadence-reflection-field textarea,
.cadence-app .cadence-reflection-subpage .cadence-reflection-field textarea {
  min-height: 240px;
  padding: 16px 18px;
  font-size: 16px;
  line-height: 1.88;
  letter-spacing: .025em;
  white-space: pre-wrap;
}
.cadence-app .cadence-reflection-field input,
.cadence-app .cadence-reflection-new-dimension input,
.cadence-app .cadence-reflection-rename input { font-size: 15px; }
.cadence-app .cadence-reflection-count { margin: 2px 0 4px; font-size: 13px; }
.cadence-app .cadence-anchor-status-row label { font-size: 13px; }
.cadence-app .cadence-anchor-status-row select,
.cadence-app .cadence-anchor-status-select select { min-height: 32px; padding: 4px 10px; border-radius: 9px; font-size: 13px; }
.cadence-app .cadence-reflection-dimensions { margin-bottom: 4px; }

.cadence-app :focus-visible,
.cadence-center :focus-visible,
.cadence-dsh-panel :focus-visible {
  outline: 2px solid var(--c-accent) !important;
  outline-offset: 2px;
}
.cadence-app input:focus,
.cadence-app textarea:focus,
.cadence-app select:focus,
.cadence-center input:focus,
.cadence-center textarea:focus {
  border-color: var(--c-accent);
  outline: 2px solid rgba(36, 70, 58, .16) !important;
  outline-offset: 0;
  box-shadow: none;
}

/* Reflection list and review cards */
.cadence-app .cadence-reflection-entries,
.cadence-app .cadence-review-list {
  display: grid;
  gap: 18px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.cadence-app .cadence-reflection-entry,
.cadence-app .cadence-review-item {
  padding: 26px 32px;
  border: 0;
  border-radius: 18px;
  background: var(--c-paper);
  box-shadow: none;
}
.cadence-app .cadence-reflection-entry.is-archived,
.cadence-app .cadence-review-item.is-archived { background: #F8F5EE; }
.cadence-app .cadence-reflection-entry-head,
.cadence-app .cadence-review-item-head { margin-bottom: 8px; }
.cadence-app .cadence-reflection-entry-tags { margin-top: 16px; gap: 8px; }
.cadence-app .cadence-reflection-entry-tags span {
  display: inline-flex;
  align-items: center;
  min-height: 28px;
  padding: 3px 12px;
  border-radius: 999px;
  background: #E8EFE8;
  color: var(--c-link);
  font-size: 13px;
  line-height: 1.6;
}
.cadence-app .cadence-reflection-entry-actions,
.cadence-app .cadence-reflection-dimension-actions { gap: 2px; }
.cadence-app .cadence-reflection-entry-actions .cadence-button,
.cadence-app .cadence-reflection-dimension-actions .cadence-button { min-height: 36px; padding: 6px 12px; font-size: 14px; }
.cadence-app .cadence-reflection-entry-fatigue,
.cadence-app .cadence-review-item-foot { margin-top: 14px; padding-top: 10px; border-top: 1px solid #EDE7DB; }
.cadence-app .cadence-review-item-foot { border-top-color: #EDE7DB; }
.cadence-app .cadence-archived-note { color: var(--c-muted); font-size: 13px; }

.cadence-app .cadence-reflection-tools-panel,
.cadence-app .cadence-anchor-filters-panel,
.cadence-app .cadence-review-controls {
  padding: 16px 18px;
  border: 0;
  border-radius: 14px;
  background: #EFEAE1;
  box-shadow: none;
}
.cadence-app .cadence-anchor-filters-panel .cadence-anchor-list-filters { border-top-color: #E2DCCF; }

/* Empty, loading, and small statuses: short and calm */
.cadence-app .cadence-reflection-empty,
.cadence-app .cadence-review-empty,
.cadence-app .cadence-reflection-detail-empty,
.cadence-app .cadence-reflection-search-empty,
.cadence-app .cadence-backup-empty,
.cadence-app .cadence-overview-loading,
.cadence-app .cadence-review-loading {
  padding: 22px 24px;
  border: 0;
  border-radius: 14px;
  background: #F2EEE5;
  color: var(--c-muted);
  font-size: 15px;
  line-height: 1.85;
  text-align: left;
}
.cadence-app .cadence-reflection-empty { padding: 26px 32px; }
.cadence-app .cadence-reflection-detail-empty { padding: 14px 16px; font-size: 14px; }
.cadence-app .cadence-review-empty,
.cadence-app .cadence-reflection-search-empty { font-size: 15px; }
.cadence-app .cadence-overview-loading,
.cadence-app .cadence-review-loading { display: block; text-align: left; }
.cadence-app .cadence-reflection-loading { justify-items: start; }
.cadence-app .cadence-alert {
  border: 0;
  border-left: 3px solid #B98170;
  border-radius: 8px;
  background: #F5EBE5;
  color: #694438;
  font-size: 14px;
  line-height: 1.8;
}
.cadence-app .cadence-alert-success { border-left-color: #7D9A88; background: #EAF0E9; color: #2E4E40; }

/* Four low-saturation anchor states */
.cadence-app .cadence-status-badge,
.cadence-app .cadence-anchor-summary-chip {
  min-height: 26px;
  padding: 2px 11px;
  border: 1px solid transparent;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 650;
  line-height: 1.6;
  letter-spacing: .035em;
}
.cadence-app .cadence-anchor-summary-chip { min-height: 24px; padding: 2px 9px; font-size: 11px; }
.cadence-app .cadence-anchor-status-select.is-unverified select,
.cadence-app .cadence-status-badge.is-unverified,
.cadence-app .cadence-anchor-summary-chip.is-unverified { border-color: #D7D1C4; background: #F0ECE3; color: #566258; }
.cadence-app .cadence-anchor-status-select.is-verifying select,
.cadence-app .cadence-status-badge.is-verifying,
.cadence-app .cadence-anchor-summary-chip.is-verifying { border-color: #DCCDAF; background: #F3EBDD; color: #725D36; }
.cadence-app .cadence-anchor-status-select.is-confirmed select,
.cadence-app .cadence-status-badge.is-confirmed,
.cadence-app .cadence-anchor-summary-chip.is-confirmed { border-color: #C1D1C5; background: #E8EFE8; color: #335443; }
.cadence-app .cadence-anchor-status-select.is-abandoned select,
.cadence-app .cadence-status-badge.is-abandoned,
.cadence-app .cadence-anchor-summary-chip.is-abandoned { border-color: #D7C9C1; background: #EEE7E2; color: #6C5C55; }

/* Anchor and version records */
.cadence-app .cadence-anchor-item,
.cadence-app .cadence-anchor-version,
.cadence-app .cadence-reflection-detail-anchor-list > li {
  padding: 22px 24px;
  border: 0;
  border-radius: 14px;
  background: #F4F0E7;
  box-shadow: none;
}
.cadence-app .cadence-anchor-version.is-current { border: 1px solid #C9D6CA; background: #EEF3ED; }
.cadence-app .cadence-anchor-version { padding: 16px 18px; border: 0; }
.cadence-app .cadence-anchor-version-list { gap: 12px; }
.cadence-app .cadence-anchor-workspace > .cadence-anchor-item { background: var(--c-paper); }
.cadence-app .cadence-anchor-versions { margin-top: 4px; padding-top: 20px; border-top-color: var(--c-line); }
.cadence-app .cadence-anchor-versions-head h3,
.cadence-app .cadence-reflection-detail-section-head h3,
.cadence-app .cadence-reflection-detail-body > h3 { font-family: inherit; font-size: 19px; font-weight: 650; letter-spacing: .02em; }
.cadence-app .cadence-anchor-versions-head span { font-size: 13px; }
.cadence-app .cadence-anchor-bound { margin-bottom: 16px; padding: 16px 18px; border: 0; border-radius: 14px; background: #EEF2EC; }
.cadence-app .cadence-anchor-bound > span { color: var(--c-link); font-size: 12px; font-weight: 650; }
.cadence-app .cadence-anchor-bound small { margin-top: 8px; color: var(--c-muted); font-size: 13px; line-height: 1.7; }
.cadence-app .cadence-anchor-detail-meta { padding-top: 12px; border-top-color: #E9E3D8; color: var(--c-muted); font-size: 13px; line-height: 1.7; }

/* Detail, editing, drawers, dialogs */
.cadence-app .cadence-reflection-subpage {
  width: 100%;
  max-width: 800px;
  margin-inline: auto;
  padding: 26px 32px;
  border: 0;
  border-radius: 18px;
  background: var(--c-paper);
  box-shadow: none;
}
.cadence-app .cadence-reflection-subpage .cadence-reflection-page-head {
  margin-bottom: 20px;
  padding-bottom: 16px;
  border-bottom-color: #EDE7DB;
}
.cadence-app .cadence-reflection-subpage .cadence-reflection-page-head h2 {
  margin-top: 4px;
  font-family: inherit;
  font-size: clamp(25px, 2.8vw, 29px);
  font-weight: 650;
  line-height: 1.45;
  letter-spacing: .02em;
}
.cadence-app .cadence-reflection-detail-body {
  padding: 22px 24px;
  border: 0;
  border-radius: 14px;
  background: #F6F2E9;
}
.cadence-app .cadence-reflection-detail-anchors { gap: 12px; padding-top: 20px; border-top-color: #EDE7DB; }
.cadence-app .cadence-reflection-detail-anchor-list { gap: 12px; }
.cadence-app .cadence-reflection-page-foot { margin-top: 24px; padding-top: 18px; border-top-color: #EDE7DB; }
.cadence-app .cadence-reflection-page-hint { max-width: 680px; color: var(--c-muted); font-size: 13px; line-height: 1.8; }
.cadence-app .cadence-reflection-drawer { background: var(--c-paper); border-left: 0; box-shadow: -18px 0 46px rgba(40, 35, 25, .13); }
.cadence-app .cadence-reflection-drawer-head { padding: 27px 32px 18px; border-bottom-color: #EDE7DB; }
.cadence-app .cadence-reflection-drawer-head h2 { font-family: inherit; font-size: 26px; font-weight: 650; line-height: 1.45; letter-spacing: .02em; }
.cadence-app .cadence-reflection-drawer-body { padding: 22px 32px 28px; }
.cadence-app .cadence-reflection-drawer-foot { padding: 16px 32px; border-top-color: #EDE7DB; background: var(--c-paper); }
.cadence-app .cadence-reflection-drawer-close { width: 38px; height: 38px; border-color: #DDD6C9; border-radius: 11px; font-size: 22px; }
.cadence-app .cadence-confirm-dialog {
  padding: 26px 30px;
  border: 0;
  border-radius: 18px;
  background: var(--c-paper);
  box-shadow: 0 18px 50px rgba(32, 29, 22, .18);
}
.cadence-app .cadence-confirm-dialog h2 { margin-bottom: 10px; font-family: inherit; font-size: 23px; font-weight: 650; line-height: 1.45; letter-spacing: .02em; }
.cadence-app .cadence-confirm-body { color: var(--c-muted); font-size: 15px; line-height: 1.88; }
.cadence-app .cadence-confirm-body p + p { margin-top: 8px; }
.cadence-app .cadence-reflection-discard,
.cadence-app .cadence-reflection-delete-confirm { padding: 14px 16px; border: 0; border-radius: 12px; background: var(--c-danger-bg); color: #634A42; }
.cadence-app .cadence-reflection-discard p,
.cadence-app .cadence-reflection-delete-confirm p { font-size: 14px; line-height: 1.8; }

/* Search */
.cadence-app .cadence-reflection-search { padding: 0; border: 0; border-radius: 0; background: transparent; box-shadow: none; }
.cadence-app .cadence-reflection-search-results { gap: 14px; }
.cadence-app .cadence-reflection-search-result {
  padding: 20px 24px;
  border: 0;
  border-radius: 14px;
  background: #F6F2E9;
  box-shadow: none;
}
.cadence-app .cadence-reflection-search-result-head { color: var(--c-muted); font-size: 13px; }
.cadence-app .cadence-reflection-search-row { margin-top: 9px; }

/* Overview: a quieter insight surface inside the same paper system */
.cadence-app .cadence-overview { gap: 18px; }
.cadence-app .cadence-overview-quiet .cadence-overview-grid { gap: 20px; }
.cadence-app .cadence-overview-section {
  padding: 22px 24px;
  border: 0;
  border-radius: 14px;
  background: #F5F1E8;
}
.cadence-app .cadence-overview-section h3,
.cadence-app .cadence-overview-quiet .cadence-overview-section h3 { margin-bottom: 12px; font-family: inherit; font-size: 19px; font-weight: 650; line-height: 1.5; letter-spacing: .02em; }
.cadence-app .cadence-overview-quiet .cadence-overview-period { padding-top: 0; border-top: 0; background: #F5F1E8; }
.cadence-app .cadence-overview-quiet .cadence-overview-period h3 { font-size: 19px; }
.cadence-app .cadence-overview-quiet .cadence-overview-metric dd { font-family: inherit; font-size: 30px; font-weight: 650; letter-spacing: .01em; }
.cadence-app .cadence-overview-quiet .cadence-overview-status-list strong { font-size: 23px; font-weight: 650; }
.cadence-app .cadence-overview-quiet .cadence-overview-status-list li { padding: 8px 0; border-color: #E8E2D6; }
.cadence-app .cadence-overview-archived { margin-top: 14px; padding-top: 12px; border-top-color: #E8E2D6; color: var(--c-muted); font-size: 13px; line-height: 1.75; }
.cadence-app .cadence-overview-quiet .cadence-overview-period-list dt { color: var(--c-muted); font-size: 13px; }
.cadence-app .cadence-overview-quiet .cadence-overview-period-list dd { font-size: 22px; font-weight: 650; }

/* Backup and maintenance panels */
.cadence-app .cadence-backup-panel > p,
.cadence-center .cadence-auth-card > p { max-width: 680px; color: var(--c-muted); font-size: 16px; line-height: 1.88; }
.cadence-app .cadence-backup-panel { margin-top: 0; }
.cadence-app .cadence-backup-toolbar { gap: 12px; }
.cadence-app .cadence-backup-schedule { color: var(--c-muted); font-size: 14px; line-height: 1.8; }
.cadence-app .cadence-backup-list { gap: 12px; }
.cadence-app .cadence-backup-list li { padding: 16px 18px; border: 0; border-radius: 12px; background: #F4F0E7; }
.cadence-app .cadence-backup-list strong { font-size: 13px; }
.cadence-app .cadence-backup-list code { font-size: 13px; letter-spacing: .04em; }
.cadence-app .cadence-backup-list span { color: var(--c-muted); font-size: 13px; }
.cadence-app .cadence-backup-file { border: 0; border-radius: 11px; background: #FFFDF9; font-size: 15px; }
.cadence-app .cadence-backup-kind { padding: 3px 10px; border-radius: 999px; background: #E8EFE8; color: var(--c-link) !important; font-size: 12px !important; font-style: normal; line-height: 1.6; }
.cadence-app .cadence-restore-confirm { border: 0; border-radius: 14px; background: #F4EFE6; }

/* Reading-first convergence: quiet chrome, light metadata, ~520px sheets */
.cadence-app .cadence-reflection-top-actions .cadence-reflection-tool-toggle,
.cadence-app .cadence-reflection-top-actions .cadence-reflection-overflow-trigger {
  min-height: 38px;
  padding: 7px 12px;
  border-color: transparent;
  border-radius: 9px;
  background: transparent;
  color: var(--c-muted);
  font-size: 13px;
  font-weight: 550;
  line-height: 1.5;
  letter-spacing: .03em;
  box-shadow: none;
}
.cadence-app .cadence-reflection-top-actions .cadence-reflection-tool-toggle:hover,
.cadence-app .cadence-reflection-top-actions .cadence-reflection-overflow-trigger:hover {
  border-color: transparent;
  background: #EEEAE2;
  color: var(--c-ink);
}
.cadence-app .cadence-reflection-top-actions .cadence-reflection-tool-toggle[aria-expanded="true"],
.cadence-app .cadence-reflection-top-actions .cadence-reflection-overflow-trigger[aria-expanded="true"] {
  border-color: transparent;
  background: #E7ECE5;
  color: var(--c-link);
}

.cadence-app .cadence-review-body { gap: 16px; }
.cadence-app .cadence-review-toolbar { display: flex; align-items: center; justify-content: flex-start; }
.cadence-app .cadence-review-toolbar .cadence-reflection-tool-toggle {
  min-height: 36px;
  padding: 6px 14px;
  border-color: transparent;
  border-radius: 9px;
  background: transparent;
  color: var(--c-muted);
  font-size: 13px;
  font-weight: 550;
  line-height: 1.5;
  letter-spacing: .03em;
  box-shadow: none;
}
.cadence-app .cadence-review-toolbar .cadence-reflection-tool-toggle:hover {
  border-color: transparent;
  background: #EEEAE2;
  color: var(--c-ink);
}
.cadence-app .cadence-review-toolbar .cadence-reflection-tool-toggle[aria-expanded="true"] {
  border-color: transparent;
  background: #E7ECE5;
  color: var(--c-link);
}

.cadence-app .cadence-active-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: -6px;
}
.cadence-app .cadence-active-filters > button {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  min-height: 28px;
  padding: 3px 11px;
  border: 1px solid #D8D3C8;
  border-radius: 999px;
  background: #ECE8DF;
  color: #566159;
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.5;
  letter-spacing: .02em;
  white-space: nowrap;
  box-shadow: none;
  cursor: pointer;
}
.cadence-app .cadence-active-filters > button:hover:not(:disabled) {
  border-color: #C8C9BC;
  background: #E6E2D9;
  color: var(--c-ink);
}
.cadence-app .cadence-active-filters > button > span { color: #7B847D; font-size: 13px; line-height: 1; }
.cadence-app .cadence-active-filters > button.cadence-active-filters-clear {
  padding-inline: 8px;
  border-color: transparent;
  background: transparent;
  color: var(--c-link);
}
.cadence-app .cadence-active-filters > button.cadence-active-filters-clear:hover:not(:disabled) {
  border-color: transparent;
  background: #EEEAE2;
  color: var(--c-link);
}

.cadence-app .cadence-overview-range-picker { position: relative; display: inline-flex; }
.cadence-app .cadence-overview-range-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 36px;
  padding: 6px 14px;
  border: 1px solid #D6D0C2;
  border-radius: 999px;
  background: transparent;
  color: var(--c-muted);
  font-family: inherit;
  font-size: 13px;
  font-weight: 550;
  line-height: 1.5;
  letter-spacing: .025em;
  white-space: nowrap;
  box-shadow: none;
  cursor: pointer;
}
.cadence-app .cadence-overview-range-toggle:hover {
  border-color: #BFC8BD;
  background: #F1EEE6;
  color: var(--c-ink);
}
.cadence-app .cadence-overview-range-toggle[aria-expanded="true"] {
  border-color: #B8C5B9;
  background: #E9EEE7;
  color: var(--c-link);
}
.cadence-app .cadence-overview-range-toggle > span { color: var(--c-muted); font-size: 11px; line-height: 1; }
.cadence-app .cadence-overview-range-options {
  position: absolute;
  z-index: 30;
  top: calc(100% + 6px);
  left: 0;
  display: grid;
  gap: 2px;
  min-width: 132px;
  padding: 5px;
  border: 1px solid #E0D9CC;
  border-radius: 12px;
  background: #FBF9F4;
  box-shadow: 0 8px 22px rgba(40, 35, 25, .10);
}
.cadence-app .cadence-overview-range-options button {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  width: 100%;
  min-width: 112px;
  min-height: 34px;
  padding: 6px 12px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--c-muted);
  font-family: inherit;
  font-size: 13px;
  font-weight: 550;
  line-height: 1.5;
  letter-spacing: .025em;
  text-align: left;
  white-space: nowrap;
  box-shadow: none;
  cursor: pointer;
}
.cadence-app .cadence-overview-range-options button:hover:not(:disabled) {
  background: #F0ECE3;
  color: var(--c-ink);
}
.cadence-app .cadence-overview-range-options button.is-active {
  background: #E7ECE5;
  color: var(--c-link);
  font-weight: 650;
  box-shadow: none;
}

/* Card: body, one quiet meta line, faint date + ··· menu */
.cadence-app .cadence-reflection-entry {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 14px;
}
.cadence-app .cadence-reflection-entry > .cadence-reflection-body { flex: 0 0 100%; width: 100%; max-width: 700px; padding-right: 34px; }
.cadence-app .cadence-reflection-entry .cadence-card-menu { position: absolute; z-index: 2; top: 18px; right: 22px; margin: 0; }
.cadence-app .cadence-reflection-entry > .cadence-reflection-entry-foot {
  flex: 0 0 auto;
  margin: 12px 0 0 auto;
  padding-top: 0;
  border-top: 0;
  align-items: center;
  justify-content: flex-end;
}
.cadence-app .cadence-reflection-entry-foot .cadence-reflection-time { margin: 0; font-size: 13px; line-height: 1.7; }
.cadence-app .cadence-reflection-card-meta {
  display: flex;
  flex: 1 1 220px;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
  min-width: 0;
  margin-top: 12px;
  color: var(--c-muted);
  font-size: 13px;
  line-height: 1.65;
}
.cadence-app .cadence-reflection-card-meta .cadence-reflection-entry-tags {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 2px 10px;
  min-width: 0;
  margin: 0;
}
.cadence-app .cadence-reflection-card-meta .cadence-reflection-entry-tags span {
  display: inline;
  min-height: 0;
  padding: 0;
  border-radius: 0;
  background: transparent;
  color: var(--c-muted);
  font-size: 13px;
  line-height: 1.65;
}
.cadence-app .cadence-reflection-card-meta .cadence-reflection-entry-tags span + span::before {
  content: "·";
  margin-right: 10px;
  color: #9DA49E;
}
.cadence-app .cadence-reflection-card-meta .cadence-reflection-anchor-summary {
  display: inline-flex;
  align-items: center;
  gap: 0;
  min-width: 0;
}
.cadence-app .cadence-reflection-card-meta .cadence-anchor-summary-label {
  color: inherit;
  font-size: inherit;
  font-weight: 500;
  line-height: inherit;
  letter-spacing: .02em;
}
.cadence-app .cadence-reflection-card-meta .cadence-anchor-summary-chip { display: none; }

.cadence-app .cadence-anchor-meta-row {
  flex: 1 1 220px;
  gap: 4px 10px;
  min-width: 0;
  margin-top: 12px;
  color: var(--c-muted);
  font-size: 13px;
  line-height: 1.65;
}
.cadence-app .cadence-anchor-meta-row .cadence-anchor-version,
.cadence-app .cadence-anchor-meta-row .cadence-anchor-unbound {
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--c-muted);
  font-size: 13px;
  font-weight: 500;
  line-height: 1.65;
}
.cadence-app .cadence-archived-note {
  display: inline;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--c-muted);
  font-size: 13px;
  font-weight: 500;
  line-height: inherit;
  white-space: normal;
}

.cadence-app .cadence-review-item-head {
  margin-bottom: 10px;
  gap: 4px 8px;
  color: var(--c-muted);
  font-size: 13px;
  line-height: 1.7;
}
.cadence-app .cadence-review-item-head > span:first-child {
  color: var(--c-muted);
  font-size: 13px;
  font-weight: 500;
  letter-spacing: .03em;
}
.cadence-app .cadence-review-item-foot {
  margin-top: 10px;
  padding-top: 0;
  border-top: 0;
  gap: 4px 10px;
  color: var(--c-muted);
  font-size: 13px;
  line-height: 1.7;
}
.cadence-app .cadence-review-item-foot time { color: var(--c-faint); }
.cadence-app .cadence-review-item-foot .cadence-archived-note { margin-left: auto; }

/* Drawers stay near 520px; long editors scroll inside the sheet. */
.cadence-app .cadence-reflection-drawer-editor { width: min(520px, 100%); }
.cadence-app .cadence-reflection-drawer-dimensions { width: min(500px, 100%); }
.cadence-app .cadence-reflection-drawer .cadence-eyebrow { display: none; }
.cadence-app .cadence-reflection-drawer > .cadence-reflection-subpage {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden;
  max-width: none;
  margin: 0;
  padding: 0;
  border-radius: 0;
}
.cadence-app .cadence-reflection-drawer > .cadence-reflection-subpage > .cadence-reflection-page-form {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-height: 0;
}
.cadence-app .cadence-reflection-drawer > .cadence-reflection-subpage .cadence-reflection-page-head {
  flex: none;
  flex-direction: row;
  flex-wrap: nowrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin: 0;
  padding: 26px 28px 16px;
  border-bottom: 1px solid #EDE7DB;
}
.cadence-app .cadence-reflection-drawer > .cadence-reflection-subpage .cadence-reflection-page-head > div { flex: 1 1 auto; min-width: 0; }
.cadence-app .cadence-reflection-drawer > .cadence-reflection-subpage .cadence-reflection-page-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 20px 28px 24px;
}
.cadence-app .cadence-reflection-drawer > .cadence-reflection-subpage .cadence-reflection-page-foot {
  flex: none;
  margin-top: 0;
  padding: 16px 28px;
  border-top: 1px solid #EDE7DB;
  background: var(--c-paper);
}

/* A little less ink for the chrome, without ever using the date-only faint tone */
.cadence-app .cadence-button:focus-visible,
.cadence-app .cadence-reflection-tabs button:focus-visible,
.cadence-app .cadence-overview-ranges button:focus-visible,
.cadence-app .cadence-review-segments button:focus-visible { outline-color: var(--c-accent); }

@media (max-width: 820px) {
  .cadence-app .cadence-main { padding: 28px 20px 44px; }
  .cadence-app.cadence-app-embedded .cadence-main { padding-top: 26px; }
  .cadence-app .cadence-sidebar { padding: 16px 20px; }
  .cadence-app .cadence-nav a { justify-content: center; padding: 10px 12px; font-size: 14px; }
}

@media (max-width: 640px) {
  .cadence-center { padding: 24px 18px; }
  .cadence-app .cadence-card,
  .cadence-center .cadence-card,
  .cadence-app .cadence-auth-card,
  .cadence-center .cadence-auth-card,
  .cadence-app .cadence-reflection-entry,
  .cadence-app .cadence-review-item,
  .cadence-app .cadence-reflection-subpage { padding: 22px 20px; }
  .cadence-app .cadence-reflection-drawer-head { padding: 22px 20px 16px; }
  .cadence-app .cadence-reflection-drawer-body { padding: 20px 20px 24px; }
  .cadence-app .cadence-reflection-drawer-foot { padding: 16px 20px; }
  .cadence-app .cadence-overview-section { padding: 20px; }
  .cadence-app .cadence-reflection-tools-panel,
  .cadence-app .cadence-anchor-filters-panel,
  .cadence-app .cadence-review-controls { padding: 14px; }
  .cadence-app .cadence-confirm-dialog { padding: 24px 22px; }
}

@media (max-width: 640px) {
  .cadence-app .cadence-reflection-entry > .cadence-reflection-card-meta,
  .cadence-app .cadence-reflection-entry > .cadence-anchor-meta-row { flex-basis: 100%; }
  .cadence-app .cadence-reflection-entry > .cadence-reflection-entry-foot {
    flex: 0 0 100%;
    margin: 10px 0 0;
    justify-content: space-between;
  }
  .cadence-app .cadence-reflection-entry .cadence-card-menu { top: 14px; right: 14px; margin: 0; }
  .cadence-app .cadence-reflection-drawer > .cadence-reflection-subpage .cadence-reflection-page-head { padding: 22px 20px 16px; }
  .cadence-app .cadence-reflection-drawer > .cadence-reflection-subpage .cadence-reflection-page-body { padding: 20px 20px 24px; }
  .cadence-app .cadence-reflection-drawer > .cadence-reflection-subpage .cadence-reflection-page-foot { padding: 16px 20px; }
}

/* The first line of the body is the list label; keep it as quiet as body copy. */
.cadence-app .cadence-reflection-count {
  margin: -8px 2px 12px;
  color: var(--c-faint);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  line-height: 1.6;
  text-align: right;
}
.cadence-app .cadence-reflection-count.is-over { color: #8B493E; font-weight: 600; }

.cadence-app .cadence-reflection-entry > .cadence-list-item-label {
  flex: 0 0 100%;
  width: 100%;
  max-width: 718px;
  margin: 0;
  padding-right: 58px;
  color: var(--c-ink);
  font-family: inherit;
  font-size: 16px;
  font-weight: 400;
  line-height: 1.88;
  letter-spacing: .025em;
  overflow-wrap: anywhere;
}

/* Detail is a reading page, not a side sheet. */
.cadence-app .cadence-reflection-reader,
.cadence-app .cadence-anchor-reader {
  width: 100%;
  max-width: 820px;
  margin: 0 auto;
  padding: 26px 32px;
  border: 0;
  border-radius: 18px;
  background: var(--c-paper);
  box-shadow: 0 1px 0 rgba(53, 48, 38, .035);
}
.cadence-app .cadence-reflection-reader-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: flex-end;
  gap: 14px 24px;
  margin-bottom: 12px;
}
.cadence-app .cadence-reflection-reader-head > button { flex: 0 0 auto; min-height: 38px; padding: 7px 15px; }
.cadence-app .cadence-reflection-reader .cadence-reflection-detail-body,
.cadence-app .cadence-anchor-reader .cadence-reflection-detail-body {
  max-width: 700px;
  margin-top: 0;
}
.cadence-app .cadence-reflection-reader-foot {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 24px;
  padding-top: 20px;
  border-top: 1px solid var(--c-line);
}
.cadence-app .cadence-reflection-reader-foot .cadence-button { min-height: 42px; padding: 9px 20px; }
.cadence-app .cadence-anchor-reader .cadence-anchor-versions { max-width: 700px; }
.cadence-app .cadence-anchor-reader .cadence-anchor-status-select select {
  min-width: 118px;
  min-height: 38px;
  padding: 6px 14px;
  font-size: 14px;
  font-weight: 600;
}

/* Anchor cards carry the state change right where the anchor is scanned. */
.cadence-app .cadence-reflection-entry .cadence-anchor-meta-row { align-items: center; gap: 10px 12px; }
.cadence-app .cadence-anchor-status-select.cadence-anchor-list-status {
  display: inline-flex;
  flex: 0 0 auto;
  margin: 0;
  line-height: 1;
}
.cadence-app .cadence-anchor-list-status select {
  min-width: 0;
  min-height: 28px;
  padding: 2px 24px 2px 11px;
  border-width: 1px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 650;
  line-height: 1.6;
  letter-spacing: .035em;
  cursor: pointer;
}
.cadence-app .cadence-anchor-list-status select:hover:not(:disabled) { filter: brightness(.985); }
.cadence-app .cadence-anchor-list-status select:focus-visible { outline: 2px solid #A9B8A9; outline-offset: 2px; }
.cadence-app .cadence-anchor-list-status select:disabled { cursor: progress; opacity: .68; }

/* Overview: where the anchors I wrote stand now. */
.cadence-app .cadence-overview.cadence-tracking {
  display: flex;
  flex-direction: column;
  gap: 18px;
  max-width: 820px;
  padding: 0;
  background: transparent;
}
.cadence-app .cadence-tracking-head { align-items: flex-start; gap: 14px 24px; margin-bottom: 2px; }
.cadence-app .cadence-tracking-head > div:first-child { flex: 1 1 360px; min-width: 0; }
.cadence-app .cadence-tracking-head .cadence-eyebrow { margin: 0 0 4px; }
.cadence-app .cadence-tracking-head h2 { margin: 0; font-size: 24px; font-weight: 600; line-height: 1.45; }
.cadence-app .cadence-tracking-lead {
  margin: 0;
  color: var(--c-muted);
  font-size: 14px;
  line-height: 1.8;
}
.cadence-app .cadence-tracking-lead strong { color: var(--c-ink); font-weight: 650; font-variant-numeric: tabular-nums; }
.cadence-app .cadence-tracking-board {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
  align-items: stretch;
}
.cadence-app .cadence-tracking-column {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 176px;
  padding: 22px 24px;
  border: 0;
  border-radius: 16px;
  background: var(--c-paper);
  box-shadow: 0 1px 0 rgba(53, 48, 38, .035);
}
.cadence-app .cadence-tracking-column-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}
.cadence-app .cadence-tracking-column-head h3 {
  position: relative;
  margin: 0;
  padding-left: 14px;
  font-size: 15px;
  font-weight: 600;
  line-height: 1.5;
  letter-spacing: .04em;
}
.cadence-app .cadence-tracking-column-head h3::before {
  content: "";
  position: absolute;
  left: 0;
  top: .56em;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  opacity: .55;
}
.cadence-app .cadence-tracking-column.is-unverified h3 { color: #566258; }
.cadence-app .cadence-tracking-column.is-verifying h3 { color: #725D36; }
.cadence-app .cadence-tracking-column.is-confirmed h3 { color: #335443; }
.cadence-app .cadence-tracking-column.is-abandoned h3 { color: #6C5C55; }
.cadence-app .cadence-tracking-column-head strong {
  color: var(--c-ink);
  font-size: 22px;
  font-weight: 600;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
}
.cadence-app .cadence-tracking-anchor-list { display: grid; gap: 0; margin: 0; padding: 0; list-style: none; }
.cadence-app .cadence-tracking-anchor-list > li { padding: 11px 0; border-top: 1px solid #E9E3D7; }
.cadence-app .cadence-tracking-anchor-list > li:first-child { padding-top: 0; border-top: 0; }
.cadence-app .cadence-tracking-anchor-list > li:last-child { padding-bottom: 0; }
.cadence-app .cadence-tracking-anchor-text {
  margin: 0;
  color: #36433C;
  font-size: 15px;
  line-height: 1.75;
  letter-spacing: .02em;
  overflow-wrap: anywhere;
}
.cadence-app .cadence-tracking-anchor-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 2px 12px;
  margin-top: 4px;
  color: var(--c-muted);
  font-size: 12px;
  line-height: 1.65;
}
.cadence-app .cadence-tracking-anchor-meta span { min-width: 0; overflow-wrap: anywhere; }
.cadence-app .cadence-tracking-anchor-meta time { flex: 0 0 auto; color: var(--c-faint); font-size: 12px; font-variant-numeric: tabular-nums; }
.cadence-app .cadence-tracking-empty { margin: 0; color: var(--c-faint); font-size: 14px; line-height: 1.8; }

.cadence-app .cadence-tracking-history {
  max-width: 820px;
  padding: 26px 32px;
  border: 0;
  border-radius: 18px;
  background: var(--c-paper);
  box-shadow: 0 1px 0 rgba(53, 48, 38, .035);
}
.cadence-app .cadence-tracking-history-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 16px;
  margin-bottom: 12px;
}
.cadence-app .cadence-tracking-history-head h3 { margin: 0; font-size: 17px; font-weight: 600; line-height: 1.5; }
.cadence-app .cadence-tracking-history-head > span { color: var(--c-faint); font-size: 12px; line-height: 1.7; }
.cadence-app .cadence-tracking-event-list { margin: 0; padding: 0; list-style: none; }
.cadence-app .cadence-tracking-event {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 14px 18px;
  padding: 16px 0;
  border-top: 1px solid #E9E3D7;
}
.cadence-app .cadence-tracking-event:first-child { border-top: 0; padding-top: 4px; }
.cadence-app .cadence-tracking-event:last-child { padding-bottom: 0; }
.cadence-app .cadence-tracking-event-main { min-width: 0; }
.cadence-app .cadence-tracking-event-text {
  margin: 0;
  color: #36433C;
  font-size: 15px;
  line-height: 1.75;
  letter-spacing: .02em;
  overflow-wrap: anywhere;
}
.cadence-app .cadence-tracking-event-source { margin: 3px 0 0; color: var(--c-muted); font-size: 13px; line-height: 1.7; }
.cadence-app .cadence-tracking-event-change { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.cadence-app .cadence-tracking-event-change .cadence-status-badge { min-height: 26px; padding: 2px 11px; font-size: 12px; white-space: nowrap; }
.cadence-app .cadence-tracking-arrow { color: var(--c-faint); font-size: 14px; }
.cadence-app .cadence-tracking-event-time { color: var(--c-faint); font-size: 12px; line-height: 1.7; white-space: nowrap; font-variant-numeric: tabular-nums; }
.cadence-app .cadence-tracking-history .cadence-tracking-empty { padding: 10px 0 4px; }

@media (max-width: 720px) {
  .cadence-app .cadence-tracking-board { grid-template-columns: minmax(0, 1fr); }
  .cadence-app .cadence-tracking-column { min-height: 0; }
  .cadence-app .cadence-tracking-event { grid-template-columns: minmax(0, 1fr) auto; }
  .cadence-app .cadence-tracking-event-time { grid-column: 1 / -1; }
}

@media (max-width: 640px) {
  .cadence-app .cadence-reflection-reader,
  .cadence-app .cadence-anchor-reader,
  .cadence-app .cadence-tracking-history,
  .cadence-app .cadence-tracking-column { padding: 22px 20px; }
  .cadence-app .cadence-tracking-head { flex-direction: column; }
  .cadence-app .cadence-tracking-head > div:first-child { flex-basis: auto; }
  .cadence-app .cadence-tracking-event { gap: 10px 12px; }
  .cadence-app .cadence-reflection-reader-head > button { padding: 7px 14px; }
}

/* Quiet pages: the writing is the interface. */
.cadence-app,
.cadence-center,
.cadence-dsh-panel {
  --c-bg: #F7F5F0;
  --c-paper: #FFFFFF;
  --c-card: #FFFFFF;
  --c-ink: #233D33;
  --c-muted: #667169;
  --c-faint: #8C938D;
  --c-line: #E6E2D8;
  --c-soft: #F0EEE8;
  --c-accent: #233D33;
  --c-accent-strong: #1B3029;
  --c-link: #395B4E;
  background: var(--c-bg);
  color: var(--c-ink);
}
.cadence-center { background: var(--c-bg); }
.cadence-app .cadence-sidebar { border-right: 1px solid #ECE8DE; background: #F3F0E9; }
.cadence-app .cadence-nav a { font-weight: 500; letter-spacing: .025em; }
.cadence-app .cadence-nav a[aria-current="page"] { background: #E6ECE7; color: #233D33; font-weight: 600; }
.cadence-center .cadence-auth-card h1 { font-size: 26px; font-weight: 600; }
.cadence-center .cadence-auth-card h2 { font-size: 20px; font-weight: 600; }
.cadence-app .cadence-main { padding: 40px 48px 56px; }
.cadence-app .cadence-main-inner { max-width: 800px; }
.cadence-app .cadence-card,
.cadence-app .cadence-auth-card,
.cadence-center .cadence-card,
.cadence-center .cadence-auth-card {
  border: 1px solid #E6E2D8;
  border-radius: 12px;
  background: #FFFFFF;
  box-shadow: none;
}
.cadence-app .cadence-main-head { margin-bottom: 20px; align-items: center; }
.cadence-app .cadence-main-head h1 { font-size: 24px; font-weight: 600; margin: 0; letter-spacing: .015em; }
.cadence-app .cadence-button { display: inline-flex; align-items: center; justify-content: center; gap: 5px; }
.cadence-app .cadence-icon { flex: none; }

/* Home: a name, one invitation, and the way in. */
.cadence-app .cadence-home-intro { padding: 18px 0 8px; }
.cadence-app .cadence-home-greeting { margin: 0 0 5px; color: #7B857E; font-size: 13px; font-weight: 500; letter-spacing: .035em; }
.cadence-app .cadence-home-intro h1 { margin: 0; color: var(--c-ink); font-size: 27px; font-weight: 600; line-height: 1.4; letter-spacing: .015em; }
.cadence-app .cadence-home-modules { margin-top: 24px; }
.cadence-app .cadence-home-module-grid { gap: 14px; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }
.cadence-app .cadence-home-module-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 5px 16px;
  padding: 22px 24px;
  border: 1px solid #E6E2D8;
  border-radius: 12px;
  background: #FFFFFF;
  box-shadow: none;
}
.cadence-app .cadence-home-module-card:hover { border-color: #CDD5CE; background: #FFFFFF; }
.cadence-app .cadence-home-module-name { color: var(--c-ink); font-size: 17px; font-weight: 600; letter-spacing: .02em; }
.cadence-app .cadence-home-module-desc { color: #6A756E; font-size: 13px; line-height: 1.7; }
.cadence-app .cadence-home-module-enter { grid-column: 2; grid-row: 1 / span 2; color: #909A93; font-size: 18px; line-height: 1; transition: transform .15s ease, color .15s ease; }
.cadence-app .cadence-home-module-card:hover .cadence-home-module-enter { color: var(--c-accent); transform: translateX(2px); }

/* Lists: one quiet meta line, then the first line of the writing. */
.cadence-app .cadence-reflection-topbar { padding-bottom: 0; border-bottom: 0; gap: 10px 16px; }
.cadence-app .cadence-reflection-tabs { gap: 2px; padding: 0; border-radius: 0; background: transparent; }
.cadence-app .cadence-reflection-tabs button { min-width: 0; min-height: 36px; padding: 7px 14px; border-radius: 8px; background: transparent; color: #6D7871; font-size: 14px; font-weight: 500; box-shadow: none; }
.cadence-app .cadence-reflection-tabs button:hover { color: var(--c-ink); background: #EDEAE3; }
.cadence-app .cadence-reflection-tabs button.is-active { background: #E7ECE7; color: var(--c-accent); font-weight: 600; box-shadow: none; }
.cadence-app .cadence-reflection-top-actions { gap: 4px; }
.cadence-app .cadence-reflection-top-actions .cadence-reflection-tool-toggle,
.cadence-app .cadence-reflection-top-actions .cadence-reflection-overflow-trigger {
  min-height: 34px;
  padding: 6px 9px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  box-shadow: none;
  color: #66726B;
  font-size: 13px;
  font-weight: 500;
}
.cadence-app .cadence-reflection-top-actions .cadence-reflection-tool-toggle:hover,
.cadence-app .cadence-reflection-top-actions .cadence-reflection-overflow-trigger:hover { background: #EDEAE3; color: var(--c-ink); }
.cadence-app .cadence-reflection-top-actions .cadence-reflection-tool-toggle[aria-expanded="true"],
.cadence-app .cadence-reflection-top-actions .cadence-reflection-overflow-trigger[aria-expanded="true"] { background: #E7ECE7; color: var(--c-accent); }
.cadence-app .cadence-reflection-write { min-height: 36px; padding: 6px 14px; font-size: 13px; font-weight: 550; }
.cadence-app .cadence-reflection-entries { gap: 14px; }
.cadence-app .cadence-reflection-entry {
  position: relative;
  display: block;
  padding: 16px 22px 18px;
  border: 1px solid #E6E2D8;
  border-radius: 12px;
  background: #FFFFFF;
  box-shadow: none;
}
.cadence-app .cadence-reflection-entry:hover { border-color: #D8D8CD; }
.cadence-app .cadence-list-topline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
  min-height: 28px;
  padding-right: 34px;
  color: #8A938C;
  font-size: 12.5px;
  font-weight: 400;
  line-height: 1.65;
}
.cadence-app .cadence-list-time { color: #8A938C; font-size: 12.5px; font-variant-numeric: tabular-nums; letter-spacing: .015em; }
.cadence-app .cadence-list-tag { color: #7D8981; font-size: 12.5px; letter-spacing: .02em; }
.cadence-app .cadence-list-tag::before { content: "#"; margin-right: 1px; color: #A0A7A1; }
.cadence-app .cadence-list-anchor-count { color: #8A938C; font-size: 12.5px; }
.cadence-app .cadence-reflection-entry > .cadence-list-item-label {
  display: block;
  flex: none;
  width: auto;
  max-width: none;
  margin: 7px 0 0;
  padding: 0;
  color: #233D33;
  font-family: inherit;
  font-size: 16.5px;
  font-weight: 400;
  line-height: 1.75;
  letter-spacing: .02em;
  overflow-wrap: anywhere;
}
.cadence-app .cadence-reflection-entry .cadence-card-menu,
.cadence-app .cadence-reflection-entry .cadence-card-menu[open] { position: absolute; z-index: 3; top: 11px; right: 13px; margin: 0; }
.cadence-app .cadence-reflection-entry .cadence-card-menu > summary { width: 30px; height: 30px; padding: 0; border: 0; border-radius: 8px; background: transparent; color: #8A938C; }
.cadence-app .cadence-reflection-entry .cadence-card-menu > summary:hover,
.cadence-app .cadence-reflection-entry .cadence-card-menu[open] > summary { background: #F0EEE8; color: var(--c-ink); }
.cadence-app .cadence-reflection-entry .cadence-card-menu .cadence-overflow-menu { top: calc(100% + 2px); right: 0; min-width: 142px; padding: 5px; border: 1px solid #E1DED5; border-radius: 10px; background: #FFFFFF; box-shadow: 0 8px 24px rgba(42, 48, 42, .10); }
.cadence-app .cadence-overflow-menu button { min-height: 34px; padding: 7px 11px; border-radius: 7px; font-size: 13px; font-weight: 450; }
.cadence-app .cadence-overflow-menu button:hover:not(:disabled) { background: #F0EEE8; color: var(--c-ink); }
.cadence-app .cadence-anchor-list-status { margin: 0; }
.cadence-app .cadence-reflection-entry .cadence-anchor-status-select select {
  min-width: 0;
  min-height: 22px;
  height: 22px;
  padding: 0 18px 0 0;
  border: 0;
  border-radius: 0;
  background-color: transparent;
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 500;
  line-height: 1.6;
  letter-spacing: .015em;
  cursor: pointer;
}
.cadence-app .cadence-reflection-entry .cadence-anchor-status-select select:hover:not(:disabled) { filter: none; text-decoration: underline; text-underline-offset: 3px; }
.cadence-app .cadence-reflection-entry .cadence-anchor-unbound { color: #8A938C; font-size: 12.5px; line-height: 1.6; }
.cadence-app .cadence-reflection-entry > .cadence-anchor-meta-row { margin: 0; color: #8A938C; font-size: 12.5px; line-height: 1.6; }

/* Detail: unboxed writing, one quiet toolbar, marginal provenance. */
.cadence-app .cadence-reflection-reader,
.cadence-app .cadence-anchor-reader {
  width: 100%;
  max-width: 800px;
  margin: 0 auto;
  padding: 0 8px 68px;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}
.cadence-app .cadence-detail-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 18px;
  min-height: 40px;
  margin-bottom: 20px;
}
.cadence-app .cadence-reader-back,
.cadence-app .cadence-reader-edit {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 34px;
  padding: 5px 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #5B6861;
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.5;
  letter-spacing: .02em;
  cursor: pointer;
}
.cadence-app .cadence-reader-back { margin-left: -8px; }
.cadence-app .cadence-reader-back:hover,
.cadence-app .cadence-reader-edit:hover:not(:disabled) { background: #EDEAE3; color: var(--c-ink); }
.cadence-app .cadence-reader-actions { display: flex; align-items: center; gap: 6px; margin-left: auto; }
.cadence-app .cadence-reader-actions .cadence-reader-status {
  display: inline-flex;
  align-items: center;
  margin: 0;
  line-height: 1;
}
.cadence-app .cadence-anchor-reader .cadence-anchor-status-select.cadence-reader-status select {
  min-width: 0;
  min-height: 30px;
  height: 30px;
  padding: 3px 24px 3px 11px;
  border: 0;
  border-radius: 999px;
  background: #F0EEE8;
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 500;
  line-height: 1.5;
  letter-spacing: .02em;
  cursor: pointer;
}
.cadence-app .cadence-detail-article { max-width: 660px; margin: 0 auto; }
.cadence-app .cadence-reflection-detail-text {
  margin: 0;
  padding: 0;
  color: #233D33;
  font-family: inherit;
  font-size: 16.5px;
  font-weight: 400;
  line-height: 1.75;
  letter-spacing: .02em;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  tab-size: 4;
}
.cadence-app .cadence-detail-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 3px 13px;
  margin-top: 14px;
  color: #8B928C;
  font-size: 12.5px;
  line-height: 1.7;
  font-variant-numeric: tabular-nums;
}
.cadence-app .cadence-detail-tag { color: #7B8880; }
.cadence-app .cadence-detail-tag::before { content: "#"; margin-right: 1px; color: #A0A7A1; }
.cadence-app .cadence-detail-source-row { max-width: 660px; margin: 9px auto 0; }
.cadence-app .cadence-source-link-wrap { position: relative; display: inline-flex; max-width: 100%; }
.cadence-app .cadence-source-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-height: 26px;
  padding: 2px 5px 2px 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: #79847D;
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 400;
  line-height: 1.6;
  letter-spacing: .015em;
  cursor: pointer;
}
.cadence-app .cadence-source-link:hover { color: var(--c-accent); text-decoration: underline; text-underline-offset: 3px; }
.cadence-app .cadence-source-unbound { display: inline-block; color: #929A94; font-size: 12.5px; line-height: 1.6; }
.cadence-app .cadence-source-preview {
  display: none;
  position: absolute;
  z-index: 30;
  left: 0;
  bottom: calc(100% + 7px);
  width: min(330px, 70vw);
  padding: 10px 12px;
  border: 1px solid #E1DDD3;
  border-radius: 10px;
  background: #FFFFFF;
  box-shadow: 0 8px 24px rgba(42, 48, 42, .11);
  color: #5C6961;
  font-size: 12.5px;
  font-weight: 400;
  line-height: 1.7;
  letter-spacing: .01em;
  white-space: normal;
  pointer-events: none;
}
.cadence-app .cadence-source-link-wrap:hover .cadence-source-preview,
.cadence-app .cadence-source-link-wrap:focus-within .cadence-source-preview { display: block; }
.cadence-app .cadence-source-preview-time { display: block; margin-bottom: 3px; color: #909891; font-size: 11.5px; line-height: 1.5; }
.cadence-app .cadence-detail-relations { max-width: 660px; margin: 12px auto 0; }
.cadence-app .cadence-detail-relation-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 16px; }
.cadence-app .cadence-detail-anchor-chips { display: flex; flex-wrap: wrap; gap: 5px; }
.cadence-app .cadence-detail-anchor-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 26px;
  padding: 2px 8px;
  border: 0;
  border-radius: 999px;
  background: #EFEEE8;
  color: #606E66;
  font-family: inherit;
  font-size: 12px;
  font-weight: 450;
  line-height: 1.6;
  cursor: pointer;
}
.cadence-app .cadence-detail-anchor-chip:hover { background: #E8ECE7; color: var(--c-accent); }
.cadence-app .cadence-detail-anchor-dot { width: 5px; height: 5px; border-radius: 50%; background: currentColor; opacity: .65; }
.cadence-app .cadence-detail-anchor-status { opacity: .72; font-size: 11.5px; }
.cadence-app .cadence-detail-relation-actions { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.cadence-app .cadence-history-trigger {
  position: absolute;
  right: 28px;
  bottom: 22px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 2px;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: #9AA19B;
  font-family: inherit;
  font-size: 12px;
  font-weight: 400;
  line-height: 1.6;
  letter-spacing: .015em;
  cursor: pointer;
  opacity: .82;
}
.cadence-app .cadence-history-trigger:hover { color: #606E66; opacity: 1; }
.cadence-app .cadence-detail-page { position: relative; padding-bottom: 68px; }
.cadence-app .cadence-anchor-reader.cadence-detail-page { padding-bottom: 68px; }
.cadence-app .cadence-history-sheet-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 18px 28px 26px; }
.cadence-app .cadence-history-sheet .cadence-anchor-version-list { display: grid; gap: 0; margin: 0; padding: 0; list-style: none; }
.cadence-app .cadence-history-sheet .cadence-anchor-version-list > li + li { border-top: 1px solid #EDEAE2; }
.cadence-app .cadence-history-sheet .cadence-anchor-version {
  padding: 16px 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}
.cadence-app .cadence-history-sheet .cadence-anchor-version.is-current { border: 0; background: transparent; }
.cadence-app .cadence-history-sheet .cadence-anchor-version-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 9px; color: #8B938C; font-size: 12px; line-height: 1.6; font-variant-numeric: tabular-nums; }
.cadence-app .cadence-history-sheet .cadence-anchor-version-head time { margin-left: auto; }
.cadence-app .cadence-history-sheet .cadence-anchor-version-body { margin: 7px 0 0; color: var(--c-ink); font-size: 15px; line-height: 1.75; letter-spacing: .02em; white-space: pre-wrap; overflow-wrap: anywhere; }
.cadence-app .cadence-reflection-drawer { background: #FFFFFF; box-shadow: -14px 0 40px rgba(40, 45, 40, .10); }
.cadence-app .cadence-reflection-drawer > .cadence-reflection-subpage { background: #FFFFFF; }
.cadence-app .cadence-reflection-drawer > .cadence-reflection-subpage .cadence-reflection-page-head { border-bottom-color: #ECE9E1; padding: 22px 26px 14px; align-items: center; }
.cadence-app .cadence-reflection-drawer > .cadence-reflection-subpage .cadence-reflection-page-head h2 { margin-top: 0; font-size: 19px; font-weight: 600; letter-spacing: .02em; }
.cadence-app .cadence-reflection-drawer > .cadence-reflection-subpage .cadence-reflection-page-head .cadence-eyebrow { display: none; }
.cadence-app .cadence-reflection-drawer-close { width: 34px; height: 34px; border: 0; border-radius: 8px; background: transparent; color: #6E7B73; }
.cadence-app .cadence-reflection-drawer-close:hover:not(:disabled) { background: #F0EEE8; }
.cadence-app .cadence-reflection-drawer > .cadence-reflection-subpage .cadence-reflection-page-body { padding: 20px 26px 24px; }
.cadence-app .cadence-reflection-drawer > .cadence-reflection-subpage .cadence-reflection-page-foot { padding: 14px 26px; border-top-color: #ECE9E1; }
.cadence-app .cadence-reflection-subpage .cadence-reflection-field > span { font-size: 12.5px; font-weight: 550; color: #5F6C64; }
.cadence-app .cadence-reflection-field textarea,
.cadence-app .cadence-reflection-field input,
.cadence-app .cadence-reflection-field select,
.cadence-app .cadence-reflection-search-row input { border-color: #E2DED5; border-radius: 8px; background: #FFFFFF; font-family: inherit; font-size: 15px; }
.cadence-app .cadence-reflection-field textarea { min-height: 230px; line-height: 1.8; }
.cadence-app .cadence-reflection-page-foot { border-top-color: #ECE9E1; }
.cadence-app .cadence-reflection-empty,
.cadence-app .cadence-review-empty,
.cadence-app .cadence-reflection-search-empty,
.cadence-app .cadence-overview-loading,
.cadence-app .cadence-review-loading { padding: 18px 20px; border: 0; border-radius: 10px; background: #F1EFEA; color: #78847C; font-size: 14px; line-height: 1.75; }

/* Review, search and tracking: same paper, less ink. */
.cadence-app .cadence-review-controls { padding: 12px 14px; border-radius: 10px; background: #F1EFEA; }
.cadence-app .cadence-review-item { padding: 16px 20px 18px; border: 1px solid #E6E2D8; border-radius: 12px; background: #FFFFFF; box-shadow: none; }
.cadence-app .cadence-review-item-head { margin-bottom: 0; color: #8A938C; font-size: 12.5px; line-height: 1.65; gap: 4px 8px; }
.cadence-app .cadence-review-item-head > span:first-child { color: #8A938C; font-size: 12.5px; font-weight: 400; }
.cadence-app .cadence-review-item-head time { margin-left: 0; color: #8A938C; }
.cadence-app .cadence-review-item-head .cadence-status-badge { margin-left: auto; min-height: 22px; padding: 1px 9px; font-size: 11.5px; font-weight: 500; }
.cadence-app .cadence-review-item-head > .cadence-status-badge.is-unverified { color: #566258; }
.cadence-app .cadence-review-item-head > .cadence-status-badge.is-verifying { color: #725D36; }
.cadence-app .cadence-review-item-head > .cadence-status-badge.is-confirmed { color: #335443; }
.cadence-app .cadence-review-item-head > .cadence-status-badge.is-abandoned { color: #6C5C55; }
.cadence-app .cadence-review-text { margin: 8px 0 0; color: #233D33; font-size: 16px; line-height: 1.75; letter-spacing: .02em; white-space: pre-wrap; overflow-wrap: anywhere; }
.cadence-app .cadence-review-body { gap: 14px; }
.cadence-app .cadence-reflection-search { padding: 0; }
.cadence-app .cadence-reflection-search-results { gap: 10px; padding-top: 10px; border-top-color: #EBE8E0; }
.cadence-app .cadence-reflection-search-result { padding: 12px 15px; border: 1px solid #E6E2D8; border-radius: 10px; background: #FFFFFF; box-shadow: none; }
.cadence-app .cadence-reflection-search-result:hover { border-color: #D3D9D2; background: #FAF9F6; }
.cadence-app .cadence-reflection-search-result-head { gap: 4px 10px; color: #8A938C; font-size: 12.5px; }
.cadence-app .cadence-reflection-search-result-head strong { color: #7B8880; font-size: 12.5px; font-weight: 500; }
.cadence-app .cadence-reflection-overflow-menu { padding: 5px; border-color: #E2DED5; border-radius: 10px; background: #FFFFFF; box-shadow: 0 8px 24px rgba(42,48,42,.10); }
.cadence-app .cadence-overview.cadence-tracking { gap: 14px; max-width: 800px; margin-inline: auto; }
.cadence-app .cadence-tracking-head { align-items: center; margin-bottom: 0; }
.cadence-app .cadence-tracking-head h2 { margin: 0; color: #233D33; font-size: 18px; font-weight: 600; line-height: 1.5; letter-spacing: .02em; }
.cadence-app .cadence-overview-range-toggle { min-height: 32px; padding: 4px 11px; border: 0; border-radius: 8px; background: transparent; color: #75827A; font-size: 13px; font-weight: 450; }
.cadence-app .cadence-overview-range-toggle:hover,
.cadence-app .cadence-overview-range-toggle[aria-expanded="true"] { border: 0; background: #EDEAE3; color: var(--c-ink); }
.cadence-app .cadence-overview-range-options { border-color: #E1DDD3; border-radius: 10px; background: #FFFFFF; box-shadow: 0 8px 24px rgba(42,48,42,.10); }
.cadence-app .cadence-overview-range-options button.is-active { background: #EEF1EC; color: var(--c-accent); font-weight: 550; }
.cadence-app .cadence-tracking-lead { color: #8A938C; font-size: 12.5px; line-height: 1.7; }
.cadence-app .cadence-tracking-lead strong { color: #67766D; font-weight: 550; }
.cadence-app .cadence-tracking-board { gap: 14px; }
.cadence-app .cadence-tracking-column { min-height: 0; padding: 18px 20px 14px; border: 1px solid #E6E2D8; border-radius: 12px; background: #FFFFFF; box-shadow: none; }
.cadence-app .cadence-tracking-column-head { margin-bottom: 12px; }
.cadence-app .cadence-tracking-column-head h3 { font-size: 13.5px; font-weight: 500; letter-spacing: .025em; }
.cadence-app .cadence-tracking-column-head strong { color: #58685F; font-size: 18px; font-weight: 600; }
.cadence-app .cadence-tracking-anchor-list > li { padding: 11px 0; border-top-color: #EFECE5; }
.cadence-app .cadence-tracking-anchor-text { color: #2B3F35; font-size: 15.5px; line-height: 1.7; letter-spacing: .02em; }
.cadence-app .cadence-tracking-anchor-meta { margin-top: 3px; color: #8A938C; font-size: 12px; line-height: 1.6; }
.cadence-app .cadence-tracking-anchor-meta time { color: #8A938C; font-size: 12px; }
.cadence-app .cadence-tracking-empty { color: #929A94; font-size: 13px; line-height: 1.7; }
.cadence-app .cadence-tracking-history { max-width: 800px; padding: 18px 20px 14px; border: 1px solid #E6E2D8; border-radius: 12px; background: #FFFFFF; box-shadow: none; }
.cadence-app .cadence-tracking-history-head { margin-bottom: 8px; }
.cadence-app .cadence-tracking-history-head h3 { color: #233D33; font-size: 14px; font-weight: 550; letter-spacing: .02em; }
.cadence-app .cadence-tracking-history-head > span { color: #8A938C; font-size: 12px; }
.cadence-app .cadence-tracking-event { padding: 13px 0; border-top-color: #EFECE5; gap: 10px 16px; }
.cadence-app .cadence-tracking-event-text { color: #2B3F35; font-size: 15px; line-height: 1.7; letter-spacing: .02em; }
.cadence-app .cadence-tracking-event-source { margin-top: 2px; color: #8A938C; font-size: 12px; line-height: 1.6; }
.cadence-app .cadence-tracking-event-change .cadence-status-badge { min-height: 22px; padding: 1px 9px; font-size: 11.5px; font-weight: 500; }
.cadence-app .cadence-tracking-arrow { color: #9FA7A0; font-size: 12px; }
.cadence-app .cadence-tracking-event-time { color: #8A938C; font-size: 12px; }
.cadence-app .cadence-tracking-history .cadence-tracking-empty { padding: 8px 0 4px; }

@media (max-width: 820px) {
  .cadence-app .cadence-main { padding: 28px 22px 44px; }
  .cadence-app .cadence-detail-page { padding-inline: 0; }
  .cadence-app .cadence-history-trigger { right: 8px; bottom: 4px; }
}
@media (max-width: 640px) {
  .cadence-app .cadence-main { padding: 24px 18px 40px; }
  .cadence-app .cadence-home-intro { padding-top: 10px; }
  .cadence-app .cadence-home-intro h1 { font-size: 24px; }
  .cadence-app .cadence-home-module-card { padding: 19px 20px; }
  .cadence-app .cadence-reflection-entry { padding: 15px 18px 17px; }
  .cadence-app .cadence-reflection-reader,
  .cadence-app .cadence-anchor-reader { padding: 0 2px 64px; }
  .cadence-app .cadence-detail-bar { gap: 6px 10px; margin-bottom: 16px; }
  .cadence-app .cadence-reader-back { margin-left: -4px; }
  .cadence-app .cadence-reflection-detail-text { font-size: 16.5px; }
  .cadence-app .cadence-detail-meta { margin-top: 12px; }
  .cadence-app .cadence-source-preview { width: min(300px, calc(100vw - 52px)); }
  .cadence-app .cadence-history-sheet-body { padding: 16px 20px 22px; }
  .cadence-app .cadence-tracking-board { gap: 12px; }
  .cadence-app .cadence-tracking-column { padding: 16px 18px 12px; }
  .cadence-app .cadence-tracking-history { padding: 16px 18px 12px; }
  .cadence-app .cadence-tracking-event { grid-template-columns: minmax(0, 1fr); gap: 7px 10px; }
  .cadence-app .cadence-tracking-event-time { grid-column: auto; }
  .cadence-app .cadence-review-item { padding: 15px 17px 17px; }
}

/* Footer-only metadata, whole-card entry points, and unboxed writing editors. */
.cadence-app { --cadence-detail-viewport-offset: 96px; }
.cadence-app.cadence-app-embedded { --cadence-detail-viewport-offset: 118px; }
.cadence-app .cadence-detail-foot {
  width: 100%;
  max-width: 660px;
  margin: auto auto 0;
  padding: 40px 0 0;
}
.cadence-app .cadence-detail-foot .cadence-detail-meta { margin-top: 0; }
.cadence-app .cadence-detail-foot .cadence-detail-source-row { margin: 8px auto 0; }
.cadence-app .cadence-detail-foot .cadence-detail-relations { margin: 12px auto 0; }
.cadence-app .cadence-detail-foot .cadence-history-trigger {
  position: static;
  display: flex;
  width: max-content;
  margin: 10px 0 0 auto;
  opacity: 1;
}
.cadence-app .cadence-reflection-reader.cadence-detail-page:not(.cadence-editor-page),
.cadence-app .cadence-anchor-reader.cadence-detail-page:not(.cadence-editor-page) {
  display: flex;
  flex-direction: column;
  min-height: calc(100vh - var(--cadence-detail-viewport-offset));
  min-height: calc(100dvh - var(--cadence-detail-viewport-offset));
  padding-bottom: 0;
}

.cadence-app .cadence-list-open {
  all: unset;
  display: inline;
  color: inherit;
  font: inherit;
  letter-spacing: inherit;
  cursor: pointer;
}
.cadence-app .cadence-list-open::after { content: ''; position: absolute; inset: 0; z-index: 1; border-radius: 12px; cursor: pointer; }
.cadence-app .cadence-list-open:focus-visible { outline: none; }
.cadence-app .cadence-list-open:focus-visible::after { outline: 2px solid #6E8B7B; outline-offset: 2px; }
.cadence-app .cadence-list-topline .cadence-anchor-list-status { position: relative; z-index: 2; }

.cadence-app .cadence-anchor-reader.cadence-detail-page.cadence-editor-page,
.cadence-app .cadence-reflection-reader.cadence-detail-page.cadence-editor-page {
  max-width: 800px;
  padding: 0 8px 48px;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}
.cadence-app .cadence-editor-form { display: block; margin: 0; }
.cadence-app .cadence-editor-bar { max-width: 660px; margin: 0 auto 22px; }
.cadence-app .cadence-editor-bar h2 { margin: 0; }
.cadence-app .cadence-reader-back:disabled { opacity: .45; cursor: default; }
.cadence-app .cadence-reader-save {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 32px;
  padding: 5px 14px;
  border: 1px solid #233D33;
  border-radius: 8px;
  background: #233D33;
  color: #F7F5F0;
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.5;
  letter-spacing: .02em;
  cursor: pointer;
}
.cadence-app .cadence-reader-save:hover:not(:disabled) { background: #1B3029; border-color: #1B3029; }
.cadence-app .cadence-reader-save:focus-visible { outline: 2px solid #7E998B; outline-offset: 2px; }
.cadence-app .cadence-reader-save:disabled { opacity: .45; cursor: default; }
.cadence-app .cadence-editor-main { max-width: 660px; margin: 0 auto; }
.cadence-app .cadence-editor-writing-field { display: block; margin: 0; }
.cadence-app .cadence-editor-page .cadence-editor-writing-field textarea {
  display: block;
  width: 100%;
  min-height: 320px;
  padding: 4px 0;
  border: 0;
  border-radius: 0;
  outline: none;
  background: transparent;
  box-shadow: none;
  resize: vertical;
  color: #233D33;
  font-family: inherit;
  font-size: 16.5px;
  font-weight: 400;
  line-height: 1.75;
  letter-spacing: .02em;
}
.cadence-app .cadence-editor-page .cadence-editor-writing-field textarea:focus { border: 0; outline: none; box-shadow: none; }
.cadence-app .cadence-editor-page .cadence-editor-writing-field textarea:focus-visible { outline: 1px solid #CDD6CE; outline-offset: 6px; }
.cadence-app .cadence-editor-page .cadence-editor-writing-field textarea::placeholder { color: #9AA39C; }
.cadence-app .cadence-editor-main > .cadence-reflection-count { margin: 8px 0 0; color: #8D948E; font-size: 12px; line-height: 1.6; text-align: right; }
.cadence-app .cadence-editor-main > .cadence-alert { margin-top: 14px; }
.cadence-app .cadence-editor-options { display: grid; gap: 14px; margin-top: 28px; padding-top: 18px; border-top: 1px solid #ECE8E0; }
.cadence-app .cadence-editor-options .cadence-reflection-dimensions { margin: 0; }
.cadence-app .cadence-editor-options .cadence-reflection-dimensions legend { margin-bottom: 8px; color: #65726A; font-size: 12.5px; font-weight: 500; letter-spacing: .02em; }
.cadence-app .cadence-editor-options .cadence-anchor-bound { margin: 0; padding: 14px 16px; border: 0; border-radius: 10px; background: #F1EFEA; }
.cadence-app .cadence-editor-options .cadence-anchor-bound p { max-height: 112px; margin: 0; color: #5E6D64; font-size: 13px; line-height: 1.7; }
.cadence-app .cadence-editor-foot { max-width: 660px; margin: 22px auto 0; }
.cadence-app .cadence-editor-foot .cadence-reflection-delete-trigger { font-size: 12.5px; color: #8F7F76; }

.cadence-app .cadence-review.cadence-review-page { width: 100%; max-width: 800px; height: auto; min-height: 0; max-height: none; margin: 0 auto; padding: 0 8px 48px; background: transparent; }
.cadence-app .cadence-review-page .cadence-detail-bar { margin-bottom: 18px; }
.cadence-app .cadence-review-page .cadence-review-body { gap: 14px; padding: 0; overflow: visible; }

@media (max-width: 640px) {
  .cadence-app .cadence-anchor-reader.cadence-detail-page.cadence-editor-page,
  .cadence-app .cadence-reflection-reader.cadence-detail-page.cadence-editor-page { padding: 0 2px 40px; }
  .cadence-app .cadence-editor-writing-field textarea { min-height: 260px; }
  .cadence-app .cadence-review.cadence-review-page { padding: 0 2px 40px; }
}
@media (max-width: 820px) {
  .cadence-app { --cadence-detail-viewport-offset: 72px; }
  .cadence-app.cadence-app-embedded { --cadence-detail-viewport-offset: 70px; }
}
@media (max-width: 640px) {
  .cadence-app { --cadence-detail-viewport-offset: 64px; }
  .cadence-app.cadence-app-embedded { --cadence-detail-viewport-offset: 66px; }
}

/* Coherent paper palette, embedded panel layout, and the last quiet surfaces. */
.cadence-embedded-host {
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  min-height: 0;
  padding: calc(28px + var(--dsh-frame-top-clearance, 0px)) 0 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: #F5F2EA;
}
.cadence-embedded-host > .cadence-app-embedded {
  flex: 1 1 0%;
  width: 100%;
  height: auto;
  min-height: 0;
  overflow: auto;
  border-radius: 0;
}
.cadence-app,
.cadence-center,
.cadence-dsh-panel {
  --c-bg: #F5F2EA;
  --c-paper: #FBF9F4;
  --c-card: #FBF9F4;
  --c-ink: #233D33;
  --c-muted: #667169;
  --c-faint: #8A928B;
  --c-line: #E5DED2;
  --c-soft: #EDE8DE;
  --c-accent: #233D33;
  --c-accent-strong: #1B3029;
  --c-link: #3A5B4D;
  --c-danger: #785348;
  --c-danger-bg: #F3EAE4;
  --c-surface-raised: #FEFCF8;
  --c-surface-hover: #F3EFE7;
  background: var(--c-bg);
  color: var(--c-ink);
}
.cadence-app .cadence-sidebar {
  border-right: 1px solid #E8E2D7;
  background: #EFEBE2;
}
.cadence-app .cadence-nav a[aria-current="page"] { background: #E3EAE3; color: var(--c-accent); }
.cadence-app.cadence-app-embedded .cadence-sidebar { padding-top: 24px; }
.cadence-app.cadence-app-embedded .cadence-main { padding-top: 24px; }

/* The reading page fills the panel; its footer rests at the bottom of that space. */
.cadence-app .cadence-main { display: flex; flex-direction: column; }
.cadence-app .cadence-main-inner { display: flex; flex: 1 0 auto; flex-direction: column; }
.cadence-app .cadence-main-inner > .cadence-detail-view {
  display: flex;
  flex: 1 0 auto;
  flex-direction: column;
  min-height: 0;
}
.cadence-app .cadence-reflection-reader.cadence-detail-page:not(.cadence-editor-page),
.cadence-app .cadence-anchor-reader.cadence-detail-page:not(.cadence-editor-page) {
  flex: 1 0 auto;
  min-height: 0;
  padding-bottom: 0;
}
.cadence-app .cadence-detail-foot { margin-top: auto; padding-top: 40px; }

/* Soften every card and floating surface into the same warm paper family. */
.cadence-app .cadence-card,
.cadence-app .cadence-auth-card,
.cadence-center .cadence-card,
.cadence-center .cadence-auth-card,
.cadence-app .cadence-home-module-card,
.cadence-app .cadence-reflection-entry,
.cadence-app .cadence-review-item,
.cadence-app .cadence-reflection-search-result,
.cadence-app .cadence-tracking-column,
.cadence-app .cadence-tracking-history,
.cadence-app .cadence-reflection-drawer,
.cadence-app .cadence-reflection-drawer > .cadence-reflection-subpage {
  background: var(--c-paper);
  border-color: var(--c-line);
}
.cadence-app .cadence-home-module-card:hover,
.cadence-app .cadence-reflection-entry:hover,
.cadence-app .cadence-review-item:hover,
.cadence-app .cadence-reflection-search-result:hover {
  border-color: #D3D8CF;
  background: var(--c-surface-raised);
}
.cadence-app .cadence-reflection-entry .cadence-card-menu .cadence-overflow-menu,
.cadence-app .cadence-reflection-overflow-menu,
.cadence-app .cadence-overview-range-options,
.cadence-app .cadence-source-preview {
  border-color: var(--c-line);
  background: var(--c-surface-raised);
  box-shadow: 0 10px 28px rgba(43, 48, 41, .09);
}
.cadence-app .cadence-reflection-drawer { box-shadow: -12px 0 34px rgba(38, 45, 38, .09); }
.cadence-app .cadence-review-controls { background: #F0EDE5; }
.cadence-app .cadence-review-item-head .cadence-status-badge,
.cadence-app .cadence-tracking-event-change .cadence-status-badge { border: 0; }
.cadence-app .cadence-reflection-tabs button:hover,
.cadence-app .cadence-reflection-top-actions .cadence-reflection-tool-toggle:hover,
.cadence-app .cadence-reflection-top-actions .cadence-reflection-overflow-trigger:hover,
.cadence-app .cadence-reader-back:hover,
.cadence-app .cadence-reader-edit:hover:not(:disabled),
.cadence-app .cadence-reflection-drawer-close:hover:not(:disabled),
.cadence-app .cadence-card-menu > summary:hover { background: var(--c-surface-hover); }
.cadence-app .cadence-reflection-tabs button.is-active { background: #E4EBE5; }
.cadence-app .cadence-reflection-field:not(.cadence-editor-writing-field) textarea,
.cadence-app .cadence-reflection-field:not(.cadence-editor-writing-field) input,
.cadence-app .cadence-reflection-field:not(.cadence-editor-writing-field) select,
.cadence-app .cadence-reflection-search-row input {
  border-color: #DED9CE;
  background: #F9F7F1;
  color: var(--c-ink);
}
.cadence-app .cadence-reflection-field:not(.cadence-editor-writing-field) textarea:focus,
.cadence-app .cadence-reflection-field:not(.cadence-editor-writing-field) input:focus,
.cadence-app .cadence-reflection-field:not(.cadence-editor-writing-field) select:focus,
.cadence-app .cadence-reflection-search-row input:focus { border-color: #9DB0A3; background: var(--c-surface-raised); }
.cadence-app .cadence-detail-anchor-chip { background: #EEEBE4; color: #607066; }
.cadence-app .cadence-detail-anchor-chip:hover { background: #E6ECE6; color: var(--c-accent); }

/* Auth: an open, quiet page rather than a bright box floating on paper. */
.cadence-center.cadence-auth-center {
  place-items: start center;
  align-content: start;
  padding: clamp(44px, 10vh, 108px) 24px 48px;
}
.cadence-auth-screen {
  width: 100%;
  max-width: 410px;
  margin: 0 auto;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  color: var(--c-ink);
}
.cadence-auth-screen-setup { max-width: 500px; }
.cadence-auth-head { margin: 0 0 28px; }
.cadence-auth-brand {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-bottom: 30px;
  color: #56685D;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
  letter-spacing: .09em;
}
.cadence-auth-brand .cadence-mark {
  width: 30px;
  height: 30px;
  border-radius: 9px;
  background: var(--c-accent);
  color: #F9F6EF;
  font-size: 18px;
  font-weight: 600;
}
.cadence-auth-head h1 {
  margin: 0 0 8px;
  color: var(--c-ink);
  font-family: inherit;
  font-size: 27px;
  font-weight: 600;
  line-height: 1.4;
  letter-spacing: .015em;
}
.cadence-auth-sub {
  margin: 0;
  color: var(--c-muted);
  font-size: 14px;
  line-height: 1.75;
  letter-spacing: .02em;
}
.cadence-auth-form { margin-top: 24px; }
.cadence-auth-screen .cadence-field { gap: 7px; margin-bottom: 18px; }
.cadence-auth-screen .cadence-field > label {
  color: #41574B;
  font-size: 12.5px;
  font-weight: 550;
  line-height: 1.6;
  letter-spacing: .03em;
}
.cadence-center .cadence-auth-screen input:not([type="checkbox"]):not([type="radio"]):not([type="file"]) {
  width: 100%;
  min-height: 44px;
  padding: 10px 12px;
  border: 1px solid #DCD6CA;
  border-radius: 9px;
  background: rgba(251, 249, 244, .72);
  color: var(--c-ink);
  font-family: inherit;
  font-size: 15px;
  line-height: 1.6;
  box-shadow: none;
  transition: border-color .15s ease, background-color .15s ease;
}
.cadence-center .cadence-auth-screen input:not([type="checkbox"]):not([type="radio"]):not([type="file"]):hover:not(:disabled) { border-color: #C9D2C8; }
.cadence-center .cadence-auth-screen input:not([type="checkbox"]):not([type="radio"]):not([type="file"]):focus {
  border-color: #8EA595;
  outline: none;
  background: var(--c-surface-raised);
  box-shadow: 0 0 0 3px rgba(35, 61, 51, .065);
}
.cadence-center .cadence-auth-screen input::placeholder { color: #939C95; opacity: 1; }
.cadence-center .cadence-auth-screen .cadence-code-input {
  font-family: "Cascadia Mono", "SFMono-Regular", Consolas, ui-monospace, monospace;
  font-size: 15px;
  letter-spacing: .055em;
}
.cadence-app .cadence-auth-submit,
.cadence-center .cadence-auth-submit {
  width: 100%;
  min-height: 44px;
  margin-top: 8px;
  padding: 9px 16px;
  border: 0;
  border-radius: 9px;
  background: var(--c-accent);
  color: #F8F5EE;
  font-family: inherit;
  font-size: 14px;
  font-weight: 550;
  line-height: 1.5;
  letter-spacing: .035em;
}
.cadence-app .cadence-auth-submit:hover:not(:disabled),
.cadence-center .cadence-auth-submit:hover:not(:disabled) { background: var(--c-accent-strong); }
.cadence-app .cadence-auth-submit:disabled,
.cadence-center .cadence-auth-submit:disabled { opacity: .5; }
.cadence-auth-footnote {
  margin: 18px 0 0;
  color: #8D958E;
  font-size: 12px;
  line-height: 1.7;
  letter-spacing: .015em;
}
.cadence-center .cadence-auth-head + .cadence-alert { margin: 0 0 18px; }
.cadence-center .cadence-auth-screen .cadence-alert { border: 0; background: var(--c-danger-bg); }
.cadence-center .cadence-auth-screen .cadence-alert-success,
.cadence-center .cadence-auth-screen .cadence-alert[role="status"] { background: #E9EFE8; color: #3B5948; }
.cadence-center .cadence-auth-screen .cadence-credential-box {
  margin: 0 0 20px;
  padding: 14px 16px;
  border: 1px solid var(--c-line);
  border-radius: 10px;
  background: rgba(251, 249, 244, .62);
}
.cadence-center .cadence-auth-screen .cadence-credential-box p { font-size: 12.5px; }
.cadence-center .cadence-auth-screen .cadence-credential-value { gap: 8px; align-items: center; }
.cadence-center .cadence-auth-screen .cadence-credential-value code { font-size: clamp(16px, 4vw, 19px); }
.cadence-center .cadence-auth-screen .cadence-credential-value .cadence-button {
  min-height: 30px;
  padding: 4px 7px;
  font-size: 12px;
  font-weight: 500;
}
.cadence-center .cadence-auth-screen .cadence-firstrun-restore {
  margin-top: 0;
  padding-top: 18px;
  border-top: 1px solid var(--c-line);
}
.cadence-center .cadence-auth-screen .cadence-firstrun-restore summary {
  color: var(--c-muted);
  font-size: 12.5px;
  font-weight: 500;
  letter-spacing: .02em;
}
.cadence-center .cadence-auth-screen .cadence-firstrun-restore > p { font-size: 12.5px; color: var(--c-muted); }
.cadence-center .cadence-auth-screen .cadence-backup-file {
  display: grid;
  gap: 6px;
  margin-top: 12px;
  padding: 12px 14px;
  border: 1px dashed #D3D0C3;
  border-radius: 9px;
  background: rgba(251, 249, 244, .5);
  color: #52685A;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
}
.cadence-center .cadence-auth-screen .cadence-backup-file:hover { background: var(--c-soft); }
.cadence-center .cadence-auth-screen .cadence-backup-file input { margin-top: 4px; font-size: 11.5px; color: #8A928B; }
.cadence-center .cadence-auth-screen .cadence-restore-confirm {
  padding: 14px 15px;
  border: 1px solid var(--c-line);
  border-radius: 10px;
  background: #F0ECE3;
}
.cadence-center .cadence-auth-screen .cadence-restore-confirm h3 { margin: 0 0 5px; font-size: 14px; font-weight: 600; }
.cadence-center .cadence-auth-screen .cadence-restore-confirm p { font-size: 12.5px; color: var(--c-muted); }
.cadence-center .cadence-auth-screen .cadence-backup-toolbar { gap: 8px; margin-top: 12px; }
.cadence-center .cadence-auth-screen .cadence-backup-toolbar .cadence-button { min-height: 34px; padding: 6px 12px; font-size: 12.5px; }
.cadence-center .cadence-auth-screen .cadence-hint { margin-top: 0; font-size: 11.5px; color: #8A928B; }

/* Data management: sections on paper, not a pile of bright white cards. */
.cadence-app .cadence-data-page { display: grid; gap: 0; }
.cadence-app .cadence-data-page .cadence-backup-panel { margin-top: 0; }
.cadence-app .cadence-data-section { padding: 0; border: 0; border-radius: 0; background: transparent; box-shadow: none; }
.cadence-app .cadence-data-section + .cadence-data-section { margin-top: 30px; padding-top: 26px; border-top: 1px solid var(--c-line); }
.cadence-app .cadence-data-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
.cadence-app .cadence-data-head h2 { margin: 0 0 5px; color: var(--c-ink); font-size: 17px; font-weight: 600; line-height: 1.5; letter-spacing: .03em; }
.cadence-app .cadence-data-desc { max-width: 580px; margin: 0; color: var(--c-muted); font-size: 13px; line-height: 1.75; letter-spacing: .015em; }
.cadence-app .cadence-data-primary { flex: none; min-height: 35px; padding: 6px 14px; font-size: 12.5px; font-weight: 550; }
.cadence-app .cadence-data-page .cadence-backup-schedule { margin: 8px 0 0; color: var(--c-faint); font-size: 12px; }
.cadence-app .cadence-data-page .cadence-backup-list-head { margin-top: 22px; padding-top: 14px; border-top: 1px solid #ECE7DE; }
.cadence-app .cadence-data-page .cadence-backup-list-head h3 { margin: 0; color: #4F6257; font-size: 12.5px; font-weight: 550; letter-spacing: .04em; }
.cadence-app .cadence-data-refresh { display: inline-flex; align-items: center; gap: 5px; min-height: 28px; padding: 4px 6px; color: var(--c-muted); font-size: 12px; font-weight: 500; letter-spacing: .02em; }
.cadence-app .cadence-data-page .cadence-backup-list { gap: 0; margin-top: 4px; }
.cadence-app .cadence-data-page .cadence-backup-list li {
  align-items: center;
  gap: 14px;
  padding: 14px 2px;
  border: 0;
  border-bottom: 1px solid #ECE7DE;
  border-radius: 0;
  background: transparent;
}
.cadence-app .cadence-data-page .cadence-backup-list li > div { gap: 4px; }
.cadence-backup-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 3px 9px; }
.cadence-app .cadence-backup-list .cadence-backup-meta strong { color: #43594D; font-size: 12.5px; font-weight: 550; }
.cadence-app .cadence-backup-list .cadence-backup-meta > span { color: var(--c-faint); font-size: 11.5px; }
.cadence-app .cadence-backup-list .cadence-backup-kind { justify-self: auto; padding: 1px 7px; border-radius: 999px; background: #E8EEE8; color: #526A5B !important; font-size: 10px !important; font-style: normal; font-weight: 500 !important; letter-spacing: .03em; }
.cadence-app .cadence-backup-list .cadence-backup-kind.is-pre-restore { background: #F0E8DD; color: #7A664B !important; }
.cadence-app .cadence-data-page .cadence-backup-list code { color: #8A928B; font-size: 11.5px; line-height: 1.55; overflow-wrap: anywhere; }
.cadence-app .cadence-data-page .cadence-backup-list .cadence-button { flex: none; display: inline-flex; align-items: center; gap: 4px; min-height: 28px; padding: 4px 6px; color: #66776C; font-size: 12px; font-weight: 500; }
.cadence-app .cadence-data-page .cadence-backup-list .cadence-button:hover:not(:disabled) { background: var(--c-surface-hover); color: var(--c-accent); }
.cadence-app .cadence-data-page .cadence-backup-empty { margin: 8px 0 0; padding: 12px 0; border: 0; border-radius: 0; background: transparent; color: var(--c-faint); font-size: 13px; }
.cadence-app .cadence-data-page .cadence-restore-panel > p { color: var(--c-muted); font-size: 13px; line-height: 1.75; }
.cadence-app .cadence-data-page .cadence-backup-file {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 7px 9px;
  margin-top: 16px;
  padding: 13px 14px;
  border: 1px dashed #D2CFC2;
  border-radius: 10px;
  background: rgba(251, 249, 244, .55);
  color: #4C6254;
  font-size: 12.5px;
  font-weight: 500;
  line-height: 1.65;
  letter-spacing: .015em;
  cursor: pointer;
  transition: border-color .15s ease, background-color .15s ease;
}
.cadence-app .cadence-data-page .cadence-backup-file > svg { color: #7D9184; }
.cadence-app .cadence-data-page .cadence-backup-file:hover { border-color: #B9C8BC; background: var(--c-soft); }
.cadence-app .cadence-data-page .cadence-backup-file input { grid-column: 1 / -1; width: 100%; margin-top: 4px; color: var(--c-faint); font-family: inherit; font-size: 11.5px; line-height: 1.6; }
.cadence-app .cadence-data-page .cadence-backup-toolbar { gap: 10px; margin-top: 14px; }
.cadence-app .cadence-data-page .cadence-backup-toolbar .cadence-button { min-height: 35px; padding: 6px 14px; font-size: 12.5px; font-weight: 500; }
.cadence-app .cadence-data-page .cadence-button-secondary { border: 1px solid #DAD7CB; border-radius: 9px; background: transparent; color: #475D50; }
.cadence-app .cadence-data-page .cadence-button-secondary:hover:not(:disabled) { border-color: #C2CDC3; background: var(--c-soft); }
.cadence-app .cadence-data-page .cadence-restore-confirm { margin-top: 16px; padding: 15px 17px; border: 1px solid var(--c-line); border-radius: 10px; background: #F0ECE3; }
.cadence-app .cadence-data-page .cadence-restore-confirm h3 { margin: 0 0 5px; font-size: 14px; font-weight: 600; line-height: 1.5; color: var(--c-ink); }
.cadence-app .cadence-data-page .cadence-restore-confirm p { margin: 0; color: var(--c-muted); font-size: 12.5px; line-height: 1.7; }
.cadence-app .cadence-data-page .cadence-alert { margin-top: 14px; padding: 10px 12px; border: 0; border-radius: 8px; font-size: 12.5px; }
.cadence-app .cadence-data-page .cadence-alert-success { background: #E9EFE8; color: #3B5948; }

@media (max-width: 820px) {
  .cadence-app.cadence-app-embedded .cadence-sidebar { padding-top: 18px; }
  .cadence-app.cadence-app-embedded .cadence-main { padding-top: 18px; }
  .cadence-app .cadence-data-head { gap: 12px; }
}
@media (max-width: 640px) {
  .cadence-embedded-host { padding-top: calc(20px + var(--dsh-frame-top-clearance, 0px)); }
  .cadence-app.cadence-app-embedded .cadence-sidebar { padding-top: 14px; }
  .cadence-app.cadence-app-embedded .cadence-main { padding-top: 16px; }
  .cadence-center.cadence-auth-center { padding: 32px 22px 36px; }
  .cadence-auth-screen { max-width: none; }
  .cadence-auth-brand { margin-bottom: 26px; }
  .cadence-auth-head h1 { font-size: 25px; }
  .cadence-app .cadence-data-head { flex-wrap: wrap; }
  .cadence-app .cadence-data-page .cadence-backup-list li { align-items: flex-start; gap: 10px; }
  .cadence-app .cadence-data-page .cadence-backup-list .cadence-button { padding: 4px; }
  .cadence-app .cadence-detail-foot { padding-top: 30px; }
}

/* Writing and editing use the same unboxed paper surface as the reading view. */
.cadence-app .cadence-editor-page .cadence-editor-writing-field textarea,
.cadence-app .cadence-editor-page .cadence-editor-writing-field textarea:hover,
.cadence-app .cadence-editor-page .cadence-editor-writing-field textarea:focus,
.cadence-app .cadence-editor-page .cadence-editor-writing-field textarea:focus-visible {
  min-height: 320px;
  padding: 0;
  border: 0 !important;
  border-radius: 0 !important;
  outline: none !important;
  outline-offset: 0 !important;
  background: transparent !important;
  box-shadow: none !important;
  resize: none !important;
  overflow: hidden;
  caret-color: #315B49;
  overflow-wrap: anywhere;
}
.cadence-app .cadence-editor-page .cadence-editor-writing-field textarea::placeholder { color: #929D96; opacity: 1; }
.cadence-app .cadence-editor-page .cadence-editor-writing-field textarea::selection { background: #D8E3DA; color: #1D372D; }
.cadence-app .cadence-editor-page .cadence-editor-writing-field textarea::-webkit-scrollbar { display: none; }
.cadence-app .cadence-editor-page .cadence-editor-writing-field { padding: 0; border: 0; background: transparent; }
.cadence-app .cadence-editor-options { margin-top: 24px; padding-top: 0; border-top: 0; }

`;
