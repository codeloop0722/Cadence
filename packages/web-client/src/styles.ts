import { WARM_PAPER_STYLES } from './warm-paper-styles';

export const CADENCE_STYLES = `
.cadence-app {
  --c-bg: #f4f2ed;
  --c-paper: #fffefa;
  --c-ink: #272721;
  --c-muted: #68675f;
  --c-line: #ddd9cf;
  --c-soft: #eeece4;
  --c-accent: #31544a;
  --c-accent-strong: #234038;
  --c-danger: #9b352e;
  --c-danger-bg: #fbefed;
  min-height: 100%;
  box-sizing: border-box;
  color: var(--c-ink);
  background: var(--c-bg);
  font-family: "Segoe UI", "Microsoft YaHei UI", "PingFang SC", "Noto Sans CJK SC", system-ui, sans-serif;
  font-size: 15px;
  line-height: 1.6;
  text-align: left;
  color-scheme: light;
}
.cadence-app *, .cadence-app *::before, .cadence-app *::after { box-sizing: border-box; }
.cadence-app button, .cadence-app input { font: inherit; }
.cadence-app button { cursor: pointer; }
.cadence-app button:disabled { cursor: default; opacity: .58; }
.cadence-app :focus-visible { outline: 3px solid #7e9b90; outline-offset: 2px; }
.cadence-app a { color: var(--c-accent); }

.cadence-center {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 32px 20px;
  background:
    radial-gradient(circle at 12% 8%, rgba(49,84,74,.07), transparent 31%),
    var(--c-bg);
}
.cadence-auth-card {
  width: min(100%, 460px);
  background: var(--c-paper);
  border: 1px solid var(--c-line);
  border-radius: 18px;
  padding: clamp(26px, 5vw, 44px);
  box-shadow: 0 20px 60px rgba(46,40,24,.06);
}
.cadence-mark {
  width: 40px;
  height: 40px;
  display: inline-grid;
  place-items: center;
  border-radius: 12px;
  color: #fffefa;
  background: var(--c-accent);
  font-family: inherit;
  font-size: 25px;
  line-height: 1;
  flex: none;
}
.cadence-auth-card .cadence-mark { margin-bottom: 22px; }
.cadence-eyebrow {
  margin: 0 0 6px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: .11em;
  text-transform: uppercase;
  color: var(--c-accent);
}
.cadence-auth-card h1 { margin: 0 0 8px; font-family: inherit; font-size: 30px; line-height: 1.25; font-weight: 600; }
.cadence-lede { margin: 0 0 25px; color: var(--c-muted); }
.cadence-field { display: grid; gap: 6px; margin: 0 0 16px; }
.cadence-field label { font-size: 13px; font-weight: 650; }
.cadence-field input {
  width: 100%;
  min-height: 44px;
  border: 1px solid #c9c5ba;
  border-radius: 9px;
  background: #fff;
  color: var(--c-ink);
  padding: 9px 12px;
}
.cadence-field input::placeholder { color: #8a887e; }
.cadence-field input:disabled { background: var(--c-soft); }
.cadence-field .cadence-code-input { font-family: ui-monospace, "Cascadia Mono", Consolas, monospace; letter-spacing: .07em; }
.cadence-hint { margin: -1px 0 0; font-size: 12px; color: var(--c-muted); }
.cadence-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 42px;
  padding: 8px 18px;
  border-radius: 9px;
  border: 1px solid transparent;
  font-weight: 650;
  transition: background-color .15s ease, border-color .15s ease;
}
.cadence-button-primary { background: var(--c-accent); color: #fffefa; }
.cadence-button-primary:hover:not(:disabled) { background: var(--c-accent-strong); }
.cadence-button-secondary { background: transparent; color: var(--c-ink); border-color: #c9c5ba; }
.cadence-button-secondary:hover:not(:disabled) { background: var(--c-soft); }
.cadence-button-quiet { padding: 5px 8px; min-height: 34px; background: transparent; border-color: transparent; color: var(--c-accent); }
.cadence-button-quiet:hover:not(:disabled) { background: rgba(49,84,74,.08); }
.cadence-button-block { width: 100%; }
.cadence-actions { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-top: 20px; }
.cadence-alert { margin: 15px 0 0; padding: 10px 12px; border-radius: 8px; background: var(--c-danger-bg); color: var(--c-danger); border: 1px solid #efcfca; font-size: 13px; }
.cadence-success { color: var(--c-accent); font-size: 13px; }
.cadence-mutation-note { margin: 18px 0 0; color: var(--c-muted); font-size: 13px; }
.cadence-credential-box { margin: 16px 0 0; padding: 14px; border-radius: 10px; border: 1px dashed #b9b3a5; background: #f8f6f0; }
.cadence-credential-box p { margin: 0 0 9px; font-size: 13px; color: var(--c-muted); }
.cadence-credential-value { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between; }
.cadence-credential-value code { font-family: ui-monospace, "Cascadia Mono", Consolas, monospace; font-size: clamp(17px, 4vw, 22px); font-weight: 700; letter-spacing: .045em; color: var(--c-ink); overflow-wrap: anywhere; }
.cadence-path { margin: 10px 0 0 !important; font-size: 12px !important; overflow-wrap: anywhere; }
.cadence-loading { display: grid; gap: 16px; justify-items: center; text-align: center; color: var(--c-muted); }
.cadence-spinner { width: 28px; height: 28px; border-radius: 50%; border: 3px solid #d9d7cd; border-top-color: var(--c-accent); animation: cadence-spin .8s linear infinite; }
@keyframes cadence-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .cadence-spinner { animation: none; } .cadence-button { transition: none; } }
.cadence-fatal { text-align: center; max-width: 480px; }
.cadence-fatal .cadence-mark { margin: 0 auto 20px; }
.cadence-fatal h1 { font-size: 25px; }
.cadence-fatal code { overflow-wrap: anywhere; color: var(--c-muted); font-size: 12px; }

.cadence-shell { min-height: 100vh; display: grid; grid-template-columns: 248px minmax(0, 1fr); }
.cadence-sidebar {
  min-height: 100vh;
  padding: 25px 18px 20px;
  background: var(--c-paper);
  border-right: 1px solid var(--c-line);
  display: flex;
  flex-direction: column;
  gap: 34px;
}
.cadence-brand { display: flex; gap: 11px; align-items: center; padding: 0 8px; }
.cadence-brand-name { display: block; font-family: inherit; font-size: 22px; font-weight: 600; letter-spacing: .01em; line-height: 1.1; }
.cadence-brand-sub { display: block; font-size: 11px; color: var(--c-muted); margin-top: 4px; letter-spacing: .04em; }
.cadence-nav { display: grid; gap: 7px; }
.cadence-nav-label { margin: 0 10px 3px; color: var(--c-muted); font-size: 11px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; }
.cadence-nav a { display: block; text-decoration: none; color: var(--c-ink); border-radius: 9px; padding: 9px 11px; font-weight: 600; }
.cadence-nav a[aria-current="page"] { background: rgba(49,84,74,.1); color: var(--c-accent-strong); }
.cadence-sidebar-foot { margin-top: auto; padding: 12px 9px 0; border-top: 1px solid var(--c-line); }
.cadence-sidebar-foot p { margin: 0; color: var(--c-muted); font-size: 12px; }
.cadence-sidebar-foot strong { display: block; font-weight: 650; overflow-wrap: anywhere; }
.cadence-sidebar-foot .cadence-button { margin-top: 8px; margin-left: -8px; }
.cadence-sidebar-foot .cadence-button[aria-current="page"] { background: rgba(49,84,74,.1); color: var(--c-accent-strong); }
.cadence-main { min-width: 0; padding: clamp(26px, 5vw, 56px); }
.cadence-main-inner { max-width: 880px; margin: 0 auto; }
.cadence-main-head { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 18px; align-items: flex-end; margin-bottom: 28px; }
.cadence-main-head h1 { margin: 0 0 3px; font-family: inherit; font-size: clamp(30px, 4vw, 38px); font-weight: 600; letter-spacing: .02em; line-height: 1.25; }
.cadence-greeting { margin: 0; color: var(--c-muted); }
.cadence-card { background: var(--c-paper); border: 1px solid var(--c-line); border-radius: 15px; padding: clamp(22px, 4vw, 34px); }
.cadence-welcome h2 { margin: 0 0 10px; font-family: inherit; font-size: 24px; font-weight: 600; }
.cadence-welcome > p { margin: 0; color: var(--c-muted); max-width: 650px; }
.cadence-alert.cadence-reflection-error { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px 16px; }
.cadence-home-modules { margin-top: 26px; }
.cadence-home-modules-head { margin-bottom: 12px; }
.cadence-home-modules-head .cadence-eyebrow { margin: 0 0 3px; }
.cadence-home-modules-head h2 { margin: 0; font-family: inherit; font-size: 21px; font-weight: 600; }
.cadence-home-module-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(240px, 100%), 1fr)); gap: 12px; }
.cadence-home-module-card { display: grid; justify-items: start; gap: 6px; width: 100%; padding: 18px 20px; border: 1px solid var(--c-line); border-radius: 13px; background: var(--c-paper); color: var(--c-ink); text-align: left; font: inherit; cursor: pointer; transition: border-color .15s ease, background-color .15s ease; }
.cadence-home-module-card:hover { border-color: #b9c7be; background: #fff; }
.cadence-home-module-name { font-size: 16px; font-weight: 650; }
.cadence-home-module-desc { color: var(--c-muted); font-size: 13px; line-height: 1.65; }
.cadence-home-module-enter { margin-top: 3px; color: var(--c-accent); font-size: 12px; font-weight: 650; }
.cadence-home-empty { color: var(--c-muted); font-size: 13px; }
.cadence-home-empty p { margin: 0; }
.cadence-backup-panel { margin-top: 18px; }
.cadence-backup-panel h2 { margin: 0 0 9px; font-family: inherit; font-size: 23px; font-weight: 600; }
.cadence-backup-panel > p { margin: 0; color: var(--c-muted); line-height: 1.75; font-size: 14px; }
.cadence-backup-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-top: 18px; }
.cadence-backup-schedule { margin: 0; color: var(--c-muted); font-size: 12px; }
.cadence-backup-list-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 25px; padding-top: 17px; border-top: 1px solid var(--c-line); }
.cadence-backup-list-head h3 { margin: 0; font-size: 15px; }
.cadence-button-compact { min-height: 32px; padding: 5px 10px; font-size: 12px; }
.cadence-backup-list { display: grid; gap: 8px; list-style: none; margin: 11px 0 0; padding: 0; }
.cadence-backup-list li { display: flex; align-items: center; justify-content: space-between; gap: 15px; padding: 11px 13px; border: 1px solid var(--c-line); border-radius: 10px; background: #fcfbf7; }
.cadence-backup-list li > div { display: grid; gap: 3px; min-width: 0; }
.cadence-backup-kind { justify-self: start; padding: 2px 6px; border-radius: 5px; background: #eaf1ec; color: #31544a !important; font-size: 10px !important; font-style: normal; font-weight: 700; letter-spacing: .03em; }
.cadence-backup-kind.is-pre-restore { background: #f7edda; color: #765b2e !important; }
.cadence-backup-list strong { font-size: 13px; }
.cadence-backup-list code { color: var(--c-muted); font-size: 11px; overflow-wrap: anywhere; }
.cadence-backup-list span { color: var(--c-muted); font-size: 11px; }
.cadence-backup-empty { margin: 12px 0 0; padding: 16px; border-radius: 10px; background: rgba(232,235,226,.45); color: var(--c-muted); font-size: 13px; }
.cadence-restore-panel { border-color: #d9d3c5; }
.cadence-backup-file { display: block; margin-top: 19px; padding: 14px 16px; border: 1px dashed #b9b3a5; border-radius: 10px; background: #f8f6f0; cursor: pointer; color: var(--c-accent-strong); font-size: 13px; font-weight: 600; }
.cadence-backup-file:hover { background: var(--c-soft); }
.cadence-backup-file input { display: block; width: 100%; margin-top: 9px; font: inherit; font-size: 12px; color: var(--c-muted); }
.cadence-restore-confirm { margin-top: 18px; padding: 16px 17px; border: 1px solid #d7c6a4; border-radius: 11px; background: #fbf6e9; }
.cadence-restore-confirm h3 { margin: 0 0 7px; font-size: 15px; }
.cadence-restore-confirm p { margin: 0; color: #655c49; font-size: 13px; line-height: 1.7; }
.cadence-alert-success { background: #edf5ef; border-color: #c6dccc; color: #31544a; }
.cadence-firstrun-restore { margin-top: 20px; padding-top: 16px; border-top: 1px solid var(--c-line); }
.cadence-firstrun-restore summary { cursor: pointer; color: var(--c-accent-strong); font-size: 13px; font-weight: 650; }
.cadence-firstrun-restore summary:hover { color: var(--c-accent); }
.cadence-firstrun-restore > p { margin: 12px 0 0; color: var(--c-muted); font-size: 13px; line-height: 1.7; }
.cadence-firstrun-restore .cadence-backup-file { margin-top: 12px; }
.cadence-firstrun-restore .cadence-backup-toolbar { margin-top: 12px; }
.cadence-firstrun-restore .cadence-restore-confirm { margin-top: 14px; }
.cadence-mobile-brand { display: none; }
.cadence-panel-close {
  position: absolute; top: 13px; right: 14px; z-index: 3;
  width: 36px; height: 36px; border-radius: 9px; border: 1px solid var(--c-line);
  background: var(--c-paper); color: var(--c-ink); font-size: 21px; line-height: 1;
  display: grid; place-items: center;
}
.cadence-panel-close:hover { background: var(--c-soft); }
.cadence-app-embedded { position: relative; height: 100%; min-height: 0; overflow: auto; border-radius: inherit; }
.cadence-app-embedded .cadence-center { min-height: 100%; }
.cadence-app-embedded .cadence-shell { min-height: 100%; }
.cadence-app-embedded .cadence-sidebar { min-height: 100%; padding-top: 64px; }
.cadence-app-embedded .cadence-main { padding-top: 62px; }
.cadence-app-embedded .cadence-auth-card .cadence-mark { margin-top: 12px; }

@media (max-width: 820px) {
  .cadence-shell { grid-template-columns: 1fr; }
  .cadence-sidebar { min-height: auto; border-right: 0; border-bottom: 1px solid var(--c-line); flex-direction: row; flex-wrap: wrap; align-items: center; gap: 15px; padding: 15px 18px; }
  .cadence-brand { padding: 0; }
  .cadence-brand-sub { display: none; }
  .cadence-nav { display: flex; order: 3; width: 100%; gap: 6px; padding-top: 11px; border-top: 1px solid var(--c-line); }
  .cadence-nav-label { display: none; }
  .cadence-nav a { flex: 1; text-align: center; padding: 8px 12px; font-size: 13px; }
  .cadence-sidebar-foot { margin: 0 0 0 auto; padding: 0; border: 0; display: flex; align-items: center; gap: 10px; }
  .cadence-sidebar-foot p { display: none; }
  .cadence-sidebar-foot .cadence-button { margin: 0; }
  .cadence-main { padding: 27px 20px 42px; }
  .cadence-app-embedded .cadence-sidebar { padding-top: 60px; }
  .cadence-app-embedded .cadence-main { padding-top: 26px; }
}

.cadence-dsh-launcher {
  display: inline-flex; align-items: center; justify-content: flex-start; gap: 8px;
  width: 100%; min-height: 34px; padding: 5px 9px; border: 1px solid transparent; border-radius: 8px;
  background: transparent; color: inherit; font: inherit; font-size: inherit; cursor: pointer;
}
.cadence-dsh-launcher:hover { background: rgba(125,135,128,.13); }
.cadence-dsh-launcher:focus-visible { outline: 2px solid #7e9b90; outline-offset: 2px; }
.cadence-dsh-launcher-mark { width: 22px; height: 22px; display: inline-grid; place-items: center; flex: none; border-radius: 6px; color: #fffefa; background: #31544a; font-family: inherit; font-size: 16px; line-height: 1; }
.cadence-dsh-launcher.is-rail { justify-content: center; padding-inline: 5px; }
.cadence-dsh-overlay { position: fixed; inset: 0; z-index: 2147483000; display: grid; place-items: center; padding: clamp(10px, 3vw, 36px); background: rgba(22,25,22,.48); backdrop-filter: blur(3px); }
.cadence-dsh-panel { width: min(1200px, 100%); height: min(860px, 100%); min-height: 0; border-radius: 15px; overflow: hidden; box-shadow: 0 30px 90px rgba(0,0,0,.28); background: #f4f2ed; }
.cadence-dsh-panel > .cadence-app { height: 100%; }

.cadence-app textarea, .cadence-app select { font: inherit; color: var(--c-ink); }
.cadence-visually-hidden { position: absolute !important; width: 1px !important; height: 1px !important; padding: 0 !important; margin: -1px !important; overflow: hidden !important; clip: rect(0, 0, 0, 0) !important; white-space: nowrap !important; border: 0 !important; }
.cadence-reflection { display: grid; gap: 16px; }
.cadence-reflection > .cadence-alert { margin-top: 0; }
.cadence-reflection-error { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
.cadence-reflection-page-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 18px; }
.cadence-reflection-page-head h1 { margin: 0 0 4px; font-family: inherit; font-size: clamp(30px, 4vw, 38px); font-weight: 600; letter-spacing: .02em; line-height: 1.25; }
.cadence-reflection-page-sub { margin: 0; color: var(--c-muted); font-size: 14px; line-height: 1.7; }
.cadence-reflection-write { flex: none; }
.cadence-reflection-toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 16px; padding-bottom: 15px; border-bottom: 1px solid var(--c-line); }
.cadence-reflection-filters { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; min-width: 0; }
.cadence-reflection-filter-chip { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; min-height: 32px; padding: 5px 11px; border: 1px solid #d6d2c8; border-radius: 999px; background: transparent; color: var(--c-muted); font-size: 12px; cursor: pointer; }
.cadence-reflection-filter-chip:hover:not(:disabled) { border-color: #b9c7be; background: rgba(255,254,250,.6); color: var(--c-ink); }
.cadence-reflection-filter-chip.is-active { border-color: var(--c-accent); background: var(--c-accent); color: #fffefa; }
.cadence-reflection-chip-name { min-width: 0; overflow-wrap: anywhere; }
.cadence-reflection-chip-count { font-size: 11px; opacity: .72; }
.cadence-reflection-manage { flex: none; }
.cadence-reflection-list-status { margin: 0; color: var(--c-muted); font-size: 12px; }
.cadence-reflection-timeline { min-width: 0; }
.cadence-reflection-lede { margin: 0 0 17px; color: var(--c-muted); font-size: 13px; line-height: 1.7; }
.cadence-reflection-field { display: grid; gap: 6px; margin: 0; }
.cadence-reflection-field > span { color: var(--c-ink); font-size: 13px; font-weight: 650; }
.cadence-reflection-field textarea, .cadence-reflection-field input, .cadence-reflection-new-dimension input, .cadence-reflection-rename input {
  width: 100%; min-width: 0; border: 1px solid #c9c5ba; border-radius: 9px; background: #fffefa; color: var(--c-ink); padding: 10px 12px;
}
.cadence-reflection-field textarea { min-height: 156px; resize: vertical; line-height: 1.8; white-space: pre-wrap; }
.cadence-reflection-field textarea::placeholder, .cadence-reflection-field input::placeholder, .cadence-reflection-new-dimension input::placeholder { color: #8a887e; }
.cadence-reflection-field textarea:focus, .cadence-reflection-field input:focus, .cadence-reflection-new-dimension input:focus, .cadence-reflection-rename input:focus { border-color: #7e9b90; outline: 2px solid rgba(126,155,144,.22); outline-offset: 0; }
.cadence-reflection-count { margin: 5px 0 16px; color: var(--c-muted); font-size: 11px; text-align: right; }
.cadence-reflection-count.is-over { color: var(--c-danger); font-weight: 650; }
.cadence-reflection-dimensions { min-width: 0; margin: 0 0 15px; padding: 0; border: 0; }
.cadence-reflection-dimensions legend { margin-bottom: 8px; padding: 0; color: var(--c-ink); font-size: 13px; font-weight: 650; }
.cadence-reflection-chips { display: flex; flex-wrap: wrap; gap: 7px; }
.cadence-reflection-chip { display: inline-flex; align-items: center; gap: 6px; min-height: 32px; padding: 4px 10px 4px 8px; border: 1px solid #d6d2c8; border-radius: 999px; background: #fcfbf7; color: var(--c-ink); font-size: 12px; cursor: pointer; }
.cadence-reflection-chip input { width: 14px; height: 14px; margin: 0; accent-color: var(--c-accent); }
.cadence-reflection-chip.is-selected { border-color: #91aa9f; background: #eaf1ec; color: var(--c-accent-strong); font-weight: 600; }
.cadence-reflection-inline-hint { margin: -4px 0 15px; color: var(--c-muted); font-size: 12px; line-height: 1.65; }
.cadence-reflection-dimensions .cadence-reflection-inline-hint { margin: 0; }
.cadence-reflection-empty { padding: 24px 20px; border: 1px dashed #c9c5ba; border-radius: 12px; background: rgba(232,235,226,.32); color: var(--c-muted); font-size: 13px; line-height: 1.75; }
.cadence-reflection-empty p { margin: 0; }
.cadence-reflection-empty-action { margin-top: 12px; }
.cadence-reflection-entries { display: grid; gap: 12px; margin: 0; padding: 0; list-style: none; }
.cadence-reflection-entry { padding: 17px 18px 16px; border: 1px solid var(--c-line); border-radius: 12px; background: #fcfbf7; }
.cadence-reflection-entry-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px 14px; margin-bottom: 8px; }
.cadence-reflection-time { margin: 2px 0 0; color: var(--c-muted); font-size: 11px; letter-spacing: .01em; }
.cadence-reflection-body { margin: 0; color: var(--c-ink); font-size: 15px; line-height: 1.85; white-space: pre-wrap; overflow-wrap: anywhere; tab-size: 4; }
.cadence-reflection-entry-tags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 11px; }
.cadence-reflection-entry-tags span { padding: 2px 8px; border-radius: 999px; background: #eaf1ec; color: var(--c-accent-strong); font-size: 11px; }
.cadence-reflection-entry-actions { display: flex; flex: none; flex-wrap: wrap; gap: 2px; margin: -5px -5px 0 0; }
.cadence-reflection-entry-actions .cadence-button, .cadence-reflection-dimension-actions .cadence-button { min-height: 30px; padding: 4px 7px; font-size: 12px; }
.cadence-reflection-delete-confirm { margin-top: 12px; padding: 11px 12px; border: 1px solid #e4d3b8; border-radius: 10px; background: #fbf6e9; color: #655c49; }
.cadence-reflection-delete-confirm p { margin: 0 0 8px; font-size: 12px; line-height: 1.7; }
.cadence-reflection-delete-confirm > div { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
.cadence-reflection-new-dimension { display: grid; gap: 6px; margin-top: 4px; }
.cadence-reflection-new-dimension > label { font-size: 13px; font-weight: 650; }
.cadence-reflection-new-dimension > div { display: flex; gap: 7px; }
.cadence-reflection-new-dimension input { flex: 1; min-height: 34px; padding: 6px 9px; font-size: 12px; }
.cadence-reflection-new-dimension .cadence-button { flex: none; }
.cadence-reflection-no-dimensions { margin: 14px 0 0; }
.cadence-reflection-dimension-list { display: grid; margin: 15px 0 0; padding: 0; list-style: none; }
.cadence-reflection-dimension-list > li { padding: 11px 0; border-top: 1px solid #e8e4da; }
.cadence-reflection-dimension-name { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 8px; }
.cadence-reflection-dimension-name strong { min-width: 0; font-size: 13px; font-weight: 650; overflow-wrap: anywhere; }
.cadence-reflection-dimension-name span { color: var(--c-muted); font-size: 11px; white-space: nowrap; }
.cadence-reflection-dimension-actions { display: flex; gap: 1px; margin: 3px 0 -3px -7px; }
.cadence-reflection-rename { display: grid; gap: 7px; }
.cadence-reflection-rename input { min-height: 34px; padding: 6px 9px; font-size: 12px; }
.cadence-reflection-rename > div { display: flex; flex-wrap: wrap; gap: 3px; }
.cadence-reflection-loading { display: grid; justify-items: center; gap: 12px; min-height: 220px; margin-top: 18px; color: var(--c-muted); }
.cadence-reflection-loading p { margin: 0; }
.cadence-reflection-overlay { position: fixed; inset: 0; z-index: 80; display: flex; justify-content: flex-end; background: rgba(27,29,25,.36); backdrop-filter: blur(2px); }
.cadence-reflection-drawer { display: flex; flex-direction: column; height: 100%; max-width: 100%; min-height: 0; background: var(--c-paper); border-left: 1px solid var(--c-line); box-shadow: -24px 0 60px rgba(28,30,26,.16); outline: none; animation: cadence-reflection-drawer-in .16s ease-out; }
.cadence-reflection-drawer-editor { width: min(580px, 100%); }
.cadence-reflection-drawer-dimensions { width: min(500px, 100%); }
.cadence-reflection-drawer-form, .cadence-reflection-drawer-shell { display: flex; flex: 1; flex-direction: column; min-height: 0; width: 100%; }
.cadence-reflection-drawer-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 26px clamp(20px, 4vw, 32px) 16px; border-bottom: 1px solid var(--c-line); }
.cadence-reflection-drawer-head h2 { margin: 0; font-family: inherit; font-size: 26px; font-weight: 600; line-height: 1.25; }
.cadence-reflection-drawer-head .cadence-eyebrow { margin-bottom: 5px; }
.cadence-reflection-drawer-close { display: grid; flex: none; place-items: center; width: 34px; height: 34px; border: 1px solid var(--c-line); border-radius: 9px; background: transparent; color: var(--c-ink); font-size: 22px; line-height: 1; cursor: pointer; }
.cadence-reflection-drawer-close:hover:not(:disabled) { background: var(--c-soft); }
.cadence-reflection-drawer-body { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 20px clamp(20px, 4vw, 32px) 24px; }
.cadence-reflection-drawer-body .cadence-reflection-field textarea { min-height: 230px; }
.cadence-reflection-drawer-body .cadence-alert { margin: 14px 0 12px; }
.cadence-reflection-drawer-foot { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; padding: 14px clamp(20px, 4vw, 32px); border-top: 1px solid var(--c-line); background: var(--c-paper); }
.cadence-reflection-discard { margin-top: 16px; padding: 13px 14px; border: 1px solid #d7c6a4; border-radius: 11px; background: #fbf6e9; color: #655c49; }
.cadence-reflection-discard p { margin: 0 0 9px; font-size: 12px; line-height: 1.7; }
.cadence-reflection-discard > div { display: flex; flex-wrap: wrap; gap: 6px; }
@keyframes cadence-reflection-drawer-in {
  from { opacity: .7; transform: translateX(18px); }
  to { opacity: 1; transform: translateX(0); }
}
@media (prefers-reduced-motion: reduce) { .cadence-reflection-drawer { animation: none; } }
@media (max-width: 520px) {
  .cadence-reflection-write { width: 100%; }
  .cadence-reflection-drawer-head { padding-top: 20px; }
  .cadence-reflection-drawer-foot .cadence-button { flex: 1 1 140px; }
  .cadence-reflection-drawer-body .cadence-reflection-field textarea { min-height: 200px; }
}

/* Reflection | Anchors: the two views share the same paper, buttons and drawer. */
.cadence-reflection-tabs { display: inline-flex; justify-self: start; gap: 4px; padding: 4px; border-radius: 11px; background: #e8e5dc; }
.cadence-reflection-tabs button { min-width: 76px; min-height: 34px; padding: 6px 18px; border: 0; border-radius: 8px; background: transparent; color: var(--c-muted); font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
.cadence-reflection-tabs button:hover { color: var(--c-ink); }
.cadence-reflection-tabs button.is-active { background: #fffefa; color: var(--c-accent-strong); box-shadow: 0 1px 3px rgba(35,45,38,.11); }
.cadence-reflection-tabs button:focus-visible { outline: 2px solid #7e9b90; outline-offset: 2px; }
.cadence-anchor-workspace { display: grid; gap: 16px; }
.cadence-anchor-workspace > .cadence-alert { margin-top: 0; }
.cadence-anchor-first-hint { margin: -4px 0 0; }
.cadence-anchor-origin { margin-top: 13px; padding: 9px 12px; border-left: 2px solid #aabdb2; border-radius: 0 8px 8px 0; background: #f1f4ed; color: var(--c-muted); }
.cadence-anchor-origin > span { display: block; margin-bottom: 3px; font-size: 11px; letter-spacing: .02em; }
.cadence-anchor-origin p { display: -webkit-box; margin: 0; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; font-size: 12px; line-height: 1.7; white-space: pre-wrap; overflow-wrap: anywhere; }
.cadence-reflection-field select { width: 100%; min-width: 0; border: 1px solid #c9c5ba; border-radius: 9px; background: #fffefa; color: var(--c-ink); padding: 10px 12px; }
.cadence-reflection-field select:focus { border-color: #7e9b90; outline: 2px solid rgba(126,155,144,.22); outline-offset: 0; }
.cadence-anchor-bind-field { margin-bottom: 16px; }
.cadence-anchor-bound { margin: 0 0 16px; padding: 11px 13px; border: 1px solid #d5ded5; border-radius: 10px; background: #f1f4ed; }
.cadence-anchor-bound > span { display: block; margin-bottom: 5px; color: var(--c-accent-strong); font-size: 11px; font-weight: 650; letter-spacing: .02em; }
.cadence-anchor-bound p { max-height: 112px; margin: 0; overflow: auto; color: var(--c-ink); font-size: 13px; line-height: 1.75; white-space: pre-wrap; overflow-wrap: anywhere; }
.cadence-anchor-bound small { display: block; margin-top: 7px; color: var(--c-muted); font-size: 11px; line-height: 1.6; }
.cadence-anchor-body-field { margin-bottom: 0; }
.cadence-anchor-body-hint { margin: 6px 0 0; }
.cadence-anchor-count { margin: 4px 0 18px; }
.cadence-anchor-versions { margin-top: 6px; padding-top: 17px; border-top: 1px solid var(--c-line); }
.cadence-anchor-versions-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 12px; margin-bottom: 8px; }
.cadence-anchor-versions-head h3 { margin: 0; font-family: inherit; font-size: 17px; font-weight: 600; color: var(--c-ink); }
.cadence-anchor-versions-head span { color: var(--c-muted); font-size: 11px; }
.cadence-anchor-versions .cadence-reflection-inline-hint { margin: 0 0 12px; }
.cadence-anchor-version-list { display: grid; gap: 9px; margin: 0; padding: 0; list-style: none; }
.cadence-anchor-version { padding: 11px 12px; border: 1px solid #dfdcd2; border-radius: 10px; background: #f8f6f0; }
.cadence-anchor-version.is-current { border-color: #a9beb1; background: #f1f6ef; }
.cadence-anchor-version-head { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 9px; margin-bottom: 7px; }
.cadence-anchor-version-head strong { color: var(--c-ink); font-size: 12px; }
.cadence-anchor-version-head time { margin-left: auto; color: var(--c-muted); font-size: 10px; }
.cadence-anchor-version-badge { padding: 1px 7px; border-radius: 999px; background: #e8e9e0; color: #66726a; font-size: 10px; }
.cadence-anchor-version.is-current .cadence-anchor-version-badge { background: #dcebe0; color: var(--c-accent-strong); }
.cadence-anchor-version-body { margin: 0; color: var(--c-ink); font-size: 13px; line-height: 1.8; white-space: pre-wrap; overflow-wrap: anywhere; tab-size: 4; }

/* P3: compact search, manual status badges and links back to the source text. */
.cadence-status-badge { display: inline-flex; align-items: center; min-height: 22px; padding: 1px 8px; border: 1px solid transparent; border-radius: 999px; font-size: 11px; font-weight: 650; line-height: 1.4; white-space: nowrap; }
.cadence-status-badge.is-unverified { border-color: #ddd9ce; background: #f1efe8; color: #68675f; }
.cadence-status-badge.is-verifying { border-color: #e6d4a5; background: #faf2db; color: #7b5c1c; }
.cadence-status-badge.is-confirmed { border-color: #b9d0be; background: #e4f0e6; color: #28543e; }
.cadence-status-badge.is-abandoned { border-color: #d8d5cd; background: #eeece7; color: #77746b; }
.cadence-anchor-status-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 9px; margin: 0 0 11px; }
.cadence-anchor-status-row label { display: inline-flex; align-items: center; gap: 5px; color: var(--c-muted); font-size: 11px; }
.cadence-anchor-status-row select { min-height: 29px; padding: 2px 7px; border: 1px solid #d4d0c5; border-radius: 8px; background: #fffefa; color: var(--c-ink); font: inherit; font-size: 12px; }
.cadence-anchor-status-row select:focus { border-color: #7e9b90; outline: 2px solid rgba(126,155,144,.22); outline-offset: 0; }
.cadence-anchor-status-time { margin-left: auto; color: var(--c-muted); font-size: 11px; }
.cadence-anchor-origin .cadence-button { min-height: 27px; margin-top: 3px; padding: 2px 6px; font-size: 11px; }
.cadence-anchor-bound .cadence-button { min-height: 28px; margin-top: 4px; padding: 2px 6px; font-size: 11px; }
.cadence-anchor-source-banner { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 11px 13px; border: 1px solid #cddbd1; border-radius: 11px; background: #f1f5ef; }
.cadence-anchor-source-banner > div { min-width: 0; flex: 1 1 240px; }
.cadence-anchor-source-banner strong { display: block; color: var(--c-accent-strong); font-size: 12px; font-weight: 650; }
.cadence-anchor-source-banner p { display: -webkit-box; max-height: 78px; margin: 4px 0 0; overflow: auto; color: var(--c-ink); font-size: 12px; line-height: 1.7; white-space: pre-wrap; overflow-wrap: anywhere; -webkit-box-orient: vertical; -webkit-line-clamp: 3; }
.cadence-reflection-entry-links { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 8px; }
.cadence-reflection-entry-links .cadence-button { min-height: 28px; margin-left: -6px; padding: 3px 6px; font-size: 11px; }
.cadence-reflection-entry.is-located, .cadence-anchor-card.is-located { border-color: #86a599; box-shadow: 0 0 0 3px rgba(49,84,74,.13); }
.cadence-reflection-search { display: grid; gap: 7px; padding: 11px 13px; border: 1px solid var(--c-line); border-radius: 12px; background: rgba(255,254,250,.68); }
.cadence-reflection-search form { display: grid; gap: 5px; }
.cadence-reflection-search-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.cadence-reflection-search-row input { flex: 1 1 190px; min-width: 0; min-height: 36px; padding: 6px 10px; border: 1px solid #d1cdc2; border-radius: 9px; background: #fffefa; color: var(--c-ink); font: inherit; font-size: 13px; }
.cadence-reflection-search-row input::placeholder { color: #8a887e; }
.cadence-reflection-search-row input:focus { border-color: #7e9b90; outline: 2px solid rgba(126,155,144,.22); outline-offset: 0; }
.cadence-reflection-search-row .cadence-button { min-height: 34px; padding: 5px 12px; font-size: 12px; }
.cadence-reflection-search-hint { margin: 0; color: var(--c-muted); font-size: 11px; line-height: 1.6; }
.cadence-reflection-search .cadence-reflection-error { margin-top: 1px; }
.cadence-reflection-search-results { display: grid; gap: 8px; padding-top: 9px; border-top: 1px solid #e8e4da; }
.cadence-reflection-search-summary { color: var(--c-muted); font-size: 12px; }
.cadence-reflection-search-list { display: grid; gap: 6px; max-height: 300px; margin: 0; padding: 0 2px 0 0; overflow: auto; list-style: none; }
.cadence-reflection-search-result { display: grid; gap: 5px; width: 100%; padding: 9px 11px; border: 1px solid #e0dcd2; border-radius: 9px; background: #fcfbf7; color: var(--c-ink); text-align: left; font: inherit; cursor: pointer; }
.cadence-reflection-search-result:hover { border-color: #aabdb2; background: #f4f7f1; }
.cadence-reflection-search-result-head { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; color: var(--c-muted); font-size: 11px; }
.cadence-reflection-search-result-head strong { color: var(--c-accent-strong); font-size: 11px; font-weight: 700; }
.cadence-reflection-search-result-head time { margin-left: auto; }
.cadence-reflection-search-snippet { color: var(--c-ink); font-size: 13px; line-height: 1.7; white-space: pre-wrap; overflow-wrap: anywhere; }
.cadence-reflection-search-snippet mark { padding: 0 1px; border-radius: 2px; background: #f4e4b2; color: inherit; }
.cadence-reflection-search-action { color: var(--c-accent); font-size: 11px; font-weight: 600; }
.cadence-reflection-search-empty { margin: 0; padding: 10px 11px; border: 1px dashed #d4d0c5; border-radius: 9px; color: var(--c-muted); font-size: 12px; line-height: 1.7; }
@media (max-width: 520px) {
  .cadence-reflection-tabs { display: flex; width: 100%; }
  .cadence-reflection-tabs button { flex: 1; }
  .cadence-anchor-card .cadence-reflection-entry-head { flex-direction: column; }
  .cadence-anchor-version-head time { width: 100%; margin-left: 0; }
  .cadence-anchor-status-time { width: 100%; margin-left: 0; }
  .cadence-reflection-search-row input { flex-basis: 100%; }
  .cadence-reflection-search-result-head time { margin-left: 0; }
}

/* P3.5: compact toolbar-first pages, an inline anchor section in the editor
   drawer, and anchors that may be temporarily unbound and rebound. */
.cadence-reflection { grid-template-columns: auto minmax(0, 1fr) auto auto; align-items: center; gap: 12px 8px; }
.cadence-reflection > * { grid-column: 1 / -1; }
.cadence-reflection > .cadence-reflection-tabs { grid-column: 1; justify-self: start; }
.cadence-reflection-top-actions { display: contents; }
.cadence-reflection-top-actions .cadence-reflection-search-toggle {
  grid-column: 4; grid-row: 1; justify-self: end; display: inline-flex; align-items: center; min-height: 32px; padding: 5px 12px;
  border: 1px solid #d6d2c8; border-radius: 999px; background: transparent; color: var(--c-muted); font: inherit; font-size: 12px; cursor: pointer;
}
.cadence-reflection-top-actions .cadence-reflection-search-toggle:hover { border-color: #b9c7be; background: rgba(255,254,250,.6); color: var(--c-ink); }
.cadence-reflection-top-actions .cadence-reflection-search-toggle.is-active { border-color: #aabdb2; background: #edf3ed; color: var(--c-accent-strong); }
.cadence-reflection-top-actions .cadence-reflection-search-toggle:focus-visible { outline: 2px solid #7e9b90; outline-offset: 2px; }
.cadence-reflection.is-overview { grid-template-columns: auto minmax(0, 1fr) auto; }
.cadence-reflection-top-actions > .cadence-reflection-search { grid-column: 1 / -1; }
.cadence-reflection-search { padding: 10px 12px; }
.cadence-reflection-toolbar { padding-bottom: 11px; }
.cadence-reflection-toolbar-left { display: flex; flex: 1 1 380px; flex-wrap: wrap; align-items: center; gap: 8px; min-width: 0; }
.cadence-reflection-toolbar-left .cadence-reflection-filters { flex: 1 1 180px; flex-wrap: nowrap; overflow-x: auto; padding: 2px 2px 3px; scrollbar-width: thin; }
.cadence-reflection-toolbar-left .cadence-reflection-filter-chip { flex: 0 0 auto; max-width: 220px; }
.cadence-reflection-chip-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cadence-anchor-toolbar .cadence-reflection-toolbar-left { flex: 1 1 260px; }

.cadence-reflection-entry-anchors { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 12px; margin-top: 12px; padding-top: 9px; border-top: 1px solid #ebe7dd; }
.cadence-reflection-anchor-summary { color: var(--c-muted); font-size: 12px; }
.cadence-reflection-anchor-links { display: flex; gap: 2px; }
.cadence-reflection-anchor-link { padding: 3px 7px; border: 0; border-radius: 6px; background: transparent; color: var(--c-accent); font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }
.cadence-reflection-anchor-link:hover:not(:disabled) { background: #eaf1ec; color: var(--c-accent-strong); }
.cadence-reflection-anchor-link:focus-visible { outline: 2px solid #7e9b90; outline-offset: 2px; }
.cadence-reflection-anchor-link:disabled { opacity: .5; cursor: not-allowed; }
.cadence-reflection-entry-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 5px 12px; margin-top: 8px; }
.cadence-reflection-entry-foot .cadence-reflection-time { margin: 0; }
.cadence-reflection-entry-foot .cadence-button, .cadence-anchor-edit { min-height: 28px; padding: 3px 10px; font-size: 12px; }

.cadence-anchor-control-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 9px; margin-top: 12px; }
.cadence-anchor-status-select { display: inline-flex; }
.cadence-anchor-status-select select { min-height: 28px; padding: 2px 7px; border: 1px solid #d4d0c5; border-radius: 8px; background: #fffefa; color: var(--c-ink); font: inherit; font-size: 12px; }
.cadence-anchor-status-select select:focus { border-color: #7e9b90; outline: 2px solid rgba(126,155,144,.22); outline-offset: 0; }
.cadence-anchor-version { color: var(--c-muted); font-size: 11px; white-space: nowrap; }
.cadence-anchor-edit { margin-left: auto; }
.cadence-anchor-source-row { margin-top: 10px; }
.cadence-anchor-source-link { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 7px; width: 100%; padding: 6px 9px; border: 1px solid #dfe6df; border-left: 2px solid #aabdb2; border-radius: 0 8px 8px 0; background: #f1f4ed; color: var(--c-muted); font: inherit; font-size: 11px; text-align: left; cursor: pointer; }
.cadence-anchor-source-link:hover:not(:disabled) { border-color: #aabdb2; background: #eaf1ec; }
.cadence-anchor-source-link:focus-visible { outline: 2px solid #7e9b90; outline-offset: 2px; }
.cadence-anchor-source-link:disabled { opacity: .6; cursor: not-allowed; }
.cadence-anchor-source-label { color: var(--c-accent-strong); font-weight: 650; white-space: nowrap; }
.cadence-anchor-source-text { min-width: 0; overflow: hidden; color: var(--c-ink); font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
.cadence-anchor-source-locate { color: var(--c-accent); font-weight: 600; white-space: nowrap; }
.cadence-anchor-unbound { display: inline-flex; align-items: center; padding: 3px 9px; border: 1px dashed #cdc9bd; border-radius: 999px; color: var(--c-muted); font-size: 11px; }

.cadence-button-danger { border-color: #a95648; background: #ad5c4e; color: #fffefa; }
.cadence-button-danger:hover:not(:disabled) { background: #94483b; }
.cadence-button-danger-quiet { border: 1px solid transparent; background: transparent; color: #93584d; }
.cadence-button-danger-quiet:hover:not(:disabled) { background: #f6ebe6; color: #7d4037; }
.cadence-anchor-rebind-note { margin: 0 0 12px; padding: 10px 11px; border: 1px solid #e0d6bd; border-radius: 9px; background: #fbf6e9; color: #655c49; font-size: 12px; line-height: 1.7; }
.cadence-anchor-bound.is-unbound { border-color: #dedbd0; background: #f5f3ed; }
.cadence-anchor-bound.is-unbound > span { color: var(--c-muted); }

.cadence-reflection-anchors { margin-top: 20px; padding-top: 18px; border-top: 1px solid var(--c-line); scroll-margin-top: 18px; }
.cadence-reflection-anchors-head { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 8px 12px; margin-bottom: 10px; }
.cadence-reflection-anchors-head > div { flex: 1 1 220px; min-width: 0; }
.cadence-reflection-anchors-head h3 { margin: 0 0 3px; color: var(--c-ink); font-family: inherit; font-size: 17px; font-weight: 600; }
.cadence-reflection-anchors-head p { margin: 0; color: var(--c-muted); font-size: 12px; line-height: 1.6; }
.cadence-reflection-anchors-head .cadence-button { flex: none; }
.cadence-reflection-anchor-picker { display: grid; gap: 9px; margin: 8px 0 12px; padding: 11px; border: 1px solid #d6dfd7; border-radius: 10px; background: #f3f6f1; }
.cadence-reflection-anchor-picker > input { width: 100%; min-width: 0; min-height: 34px; padding: 6px 9px; border: 1px solid #c9c5ba; border-radius: 8px; background: #fffefa; color: var(--c-ink); font: inherit; font-size: 12px; }
.cadence-reflection-anchor-picker > input::placeholder { color: #8a887e; }
.cadence-reflection-anchor-picker > input:focus { border-color: #7e9b90; outline: 2px solid rgba(126,155,144,.22); outline-offset: 0; }
.cadence-reflection-anchor-picker-empty { margin: 0; color: var(--c-muted); font-size: 12px; line-height: 1.6; }
.cadence-reflection-anchor-picker-groups { display: grid; gap: 10px; max-height: 230px; overflow-y: auto; padding-right: 2px; }
.cadence-reflection-anchor-picker-label { margin: 0 0 5px; color: var(--c-muted); font-size: 11px; font-weight: 650; letter-spacing: .02em; }
.cadence-reflection-anchor-picker-groups ul { display: grid; gap: 5px; margin: 0; padding: 0; list-style: none; }
.cadence-reflection-anchor-picker-groups li button { display: grid; gap: 3px; width: 100%; padding: 8px 9px; border: 1px solid #dfdcd2; border-radius: 8px; background: #fffefa; color: var(--c-ink); text-align: left; font: inherit; cursor: pointer; }
.cadence-reflection-anchor-picker-groups li button:hover { border-color: #9fb6a9; background: #f8fbf6; }
.cadence-reflection-anchor-picker-groups li button:focus-visible { outline: 2px solid #7e9b90; outline-offset: 2px; }
.cadence-reflection-anchor-picker-groups li button > span { font-size: 13px; line-height: 1.6; overflow-wrap: anywhere; }
.cadence-reflection-anchor-picker-groups li button > small { color: var(--c-muted); font-size: 11px; line-height: 1.5; overflow-wrap: anywhere; }
.cadence-reflection-anchor-pending-note { margin: 8px 0 0; padding: 8px 10px; border: 1px solid #e4d3b8; border-radius: 8px; background: #fbf6e9; color: #655c49; font-size: 12px; line-height: 1.65; }
.cadence-reflection-rebind-confirm { margin-top: 8px; padding: 10px 11px; border: 1px solid #e4d3b8; border-radius: 9px; background: #fbf6e9; color: #655c49; font-size: 12px; line-height: 1.65; }
.cadence-reflection-rebind-confirm strong { display: block; margin-bottom: 3px; color: #584f3e; font-size: 12px; }
.cadence-reflection-rebind-confirm ul { margin: 0 0 5px; padding-left: 17px; }
.cadence-reflection-rebind-confirm p { margin: 0; }
.cadence-reflection-anchor-empty { margin: 8px 0 0; padding: 10px 11px; border: 1px dashed #d4d0c5; border-radius: 9px; color: var(--c-muted); font-size: 12px; line-height: 1.65; }
.cadence-reflection-anchor-list { display: grid; gap: 7px; margin: 9px 0 0; padding: 0; list-style: none; }
.cadence-reflection-anchor-item { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px 12px; padding: 10px 11px; border: 1px solid #dfdcd2; border-radius: 10px; background: #f9f7f1; }
.cadence-reflection-anchor-item.is-pending-removal { border-color: #dfcba9; background: #f9f3e6; }
.cadence-reflection-anchor-item.is-pending-removal .cadence-reflection-anchor-item-body { color: #817560; text-decoration: line-through; }
.cadence-reflection-anchor-item.is-chosen { border-color: #a6beb1; background: #eef4ee; }
.cadence-reflection-anchor-item.is-new { border-style: dashed; background: #fcfbf7; }
.cadence-reflection-anchor-item-main { flex: 1; min-width: 0; }
.cadence-reflection-anchor-item-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 7px; margin-bottom: 4px; color: var(--c-muted); font-size: 11px; line-height: 1.5; }
.cadence-reflection-anchor-source { min-width: 0; overflow-wrap: anywhere; }
.cadence-reflection-anchor-pending { color: #806637; font-weight: 600; }
.cadence-reflection-anchor-item-body { margin: 0; color: var(--c-ink); font-size: 13px; line-height: 1.72; white-space: pre-wrap; overflow-wrap: anywhere; }
.cadence-reflection-anchor-item-action { flex: none; padding: 4px 7px; border: 0; border-radius: 6px; background: transparent; color: var(--c-accent); font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }
.cadence-reflection-anchor-item-action:hover:not(:disabled) { background: #e4ede5; color: var(--c-accent-strong); }
.cadence-reflection-anchor-item-action:disabled { opacity: .5; cursor: not-allowed; }
.cadence-reflection-new-anchor { margin-top: 12px; }
.cadence-reflection-new-anchor > label { display: block; margin-bottom: 5px; color: var(--c-ink); font-size: 13px; font-weight: 650; }
.cadence-reflection-new-anchor-row { display: flex; gap: 6px; }
.cadence-reflection-new-anchor-row input { flex: 1; min-width: 0; min-height: 34px; padding: 6px 9px; border: 1px solid #c9c5ba; border-radius: 8px; background: #fffefa; color: var(--c-ink); font: inherit; font-size: 12px; }
.cadence-reflection-new-anchor-row input::placeholder { color: #8a887e; }
.cadence-reflection-new-anchor-row input:focus { border-color: #7e9b90; outline: 2px solid rgba(126,155,144,.22); outline-offset: 0; }
.cadence-reflection-new-anchor-row .cadence-button { flex: none; }
.cadence-reflection-new-anchor .cadence-reflection-inline-hint { margin: 5px 0 0; }
.cadence-reflection-anchor-error { margin: 6px 0 0; color: var(--c-danger); font-size: 12px; line-height: 1.6; }
.cadence-reflection-editor-foot { display: block; padding-top: 12px; padding-bottom: 12px; }
.cadence-reflection-editor-foot-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; }
.cadence-reflection-editor-foot-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; margin-left: auto; }
.cadence-reflection-editor-delete { margin: 0 0 10px; }

/* P4: one compact overview inside the existing reflection workspace. */
.cadence-overview { display: grid; gap: 13px; }
.cadence-overview-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 10px 18px; }
.cadence-overview-head h2 { margin: 0 0 3px; font-family: inherit; font-size: clamp(24px, 3vw, 30px); font-weight: 600; letter-spacing: .02em; line-height: 1.25; }
.cadence-overview-sub { margin: 0; color: var(--c-muted); font-size: 13px; line-height: 1.7; }
.cadence-overview-ranges { display: inline-flex; flex: none; gap: 3px; padding: 3px; border-radius: 10px; background: #e8e5dc; }
.cadence-overview-ranges button { min-height: 32px; padding: 5px 12px; border: 0; border-radius: 7px; background: transparent; color: var(--c-muted); font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }
.cadence-overview-ranges button:hover { color: var(--c-ink); }
.cadence-overview-ranges button.is-active { background: #fffefa; color: var(--c-accent-strong); box-shadow: 0 1px 3px rgba(35,45,38,.11); }
.cadence-overview-ranges button:focus-visible { outline: 2px solid #7e9b90; outline-offset: 2px; }
.cadence-overview-grid { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 12px; }
.cadence-overview-card { min-width: 0; padding: 15px 17px; border: 1px solid var(--c-line); border-radius: 12px; background: #fcfbf7; }
.cadence-overview-card h3 { margin: 0 0 11px; font-family: inherit; font-size: 17px; font-weight: 600; line-height: 1.35; color: var(--c-ink); }
.cadence-overview-card-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 2px 8px; }
.cadence-overview-card-head h3 { margin-bottom: 11px; }
.cadence-overview-card-head > span { color: var(--c-muted); font-size: 11px; }
.cadence-overview-metrics { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin: 0; }
.cadence-overview-metric { min-width: 0; padding: 10px 11px; border: 1px solid #e7e3d9; border-radius: 10px; background: #f7f5ef; }
.cadence-overview-metric dt { color: var(--c-muted); font-size: 11px; line-height: 1.6; }
.cadence-overview-metric dd { margin: 5px 0 0; color: var(--c-ink); font-family: inherit; font-size: 30px; font-weight: 600; line-height: 1.1; }
.cadence-overview-metric dd span, .cadence-overview-period-list dd span { margin-left: 3px; color: var(--c-muted); font-family: "Segoe UI", "Microsoft YaHei UI", sans-serif; font-size: 11px; font-weight: 400; }
.cadence-overview-status-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; margin: 0; padding: 0; list-style: none; }
.cadence-overview-status-list li { display: flex; align-items: center; justify-content: space-between; gap: 7px; min-height: 36px; padding: 5px 9px; border: 1px solid #e7e3d9; border-radius: 9px; background: #f9f7f1; }
.cadence-overview-status-list strong { color: var(--c-ink); font-family: inherit; font-size: 21px; font-weight: 600; line-height: 1.1; }
.cadence-overview-period { display: flex; flex-wrap: wrap; align-items: center; gap: 9px 22px; background: #f4f7f1; border-color: #cfdcd2; }
.cadence-overview-period h3 { flex: none; margin: 0; color: var(--c-accent-strong); font-size: 16px; }
.cadence-overview-period-list { display: flex; flex: 1 1 460px; flex-wrap: wrap; gap: 8px 24px; margin: 0; }
.cadence-overview-period-list > div { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
.cadence-overview-period-list dt { color: var(--c-muted); font-size: 12px; }
.cadence-overview-period-list dd { margin: 0; color: var(--c-ink); font-family: inherit; font-size: 22px; font-weight: 600; line-height: 1.2; white-space: nowrap; }
.cadence-overview-note { margin: 0; color: var(--c-muted); font-size: 11px; line-height: 1.75; }
.cadence-overview-loading { margin: 0; padding: 24px 18px; border: 1px dashed #c9c5ba; border-radius: 12px; background: rgba(255,254,250,.5); color: var(--c-muted); font-size: 13px; text-align: center; }

@media (max-width: 760px) {
  .cadence-overview-grid { grid-template-columns: minmax(0, 1fr); }
  .cadence-overview-head { align-items: flex-start; }
  .cadence-overview-ranges { align-self: flex-start; }
}

@media (max-width: 520px) {
  .cadence-reflection > .cadence-reflection-tabs { display: flex; width: auto; }
  .cadence-reflection > .cadence-reflection-tabs button { flex: none; min-width: 64px; padding: 6px 14px; }
  .cadence-reflection-toolbar-left { flex-basis: 100%; }
  .cadence-reflection-toolbar .cadence-reflection-write { width: 100%; }
  .cadence-reflection-editor-foot-actions { width: 100%; }
  .cadence-reflection-editor-foot-actions .cadence-button { flex: 1 1 120px; }
  .cadence-reflection-anchor-item { flex-wrap: wrap; }
  .cadence-reflection-anchor-item-action { margin-left: auto; }
  .cadence-anchor-source-link { grid-template-columns: auto minmax(0, 1fr); }
  .cadence-anchor-source-locate { grid-column: 2; }
  .cadence-overview-metrics { grid-template-columns: minmax(0, 1fr); }
  .cadence-overview-metric { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
  .cadence-overview-metric dd { margin-top: 0; font-size: 25px; }
  .cadence-overview-status-list { grid-template-columns: minmax(0, 1fr); }
  .cadence-overview-ranges { width: 100%; }
  .cadence-overview-ranges button { flex: 1; padding-inline: 7px; }
  .cadence-overview-period { align-items: flex-start; gap: 8px; }
  .cadence-overview-period-list { display: grid; gap: 6px; }
  .cadence-overview-period-list > div { justify-content: space-between; }
}

/* P5: reversible archiving, light list filters and a quiet manual review. */
.cadence-reflection > .cadence-reflection-review-trigger {
  grid-column: 3; grid-row: 1; justify-self: end; display: inline-flex; align-items: center; min-height: 32px; padding: 5px 12px;
  border: 1px solid #bccdc1; border-radius: 999px; background: #edf3ed; color: var(--c-accent-strong); font: inherit; font-size: 12px; font-weight: 600; cursor: pointer;
  transition: border-color .15s ease, background .15s ease;
}
.cadence-reflection > .cadence-reflection-review-trigger:hover { border-color: #91aa9b; background: #e4eee5; }
.cadence-reflection > .cadence-reflection-review-trigger:focus-visible { outline: 2px solid #7e9b90; outline-offset: 2px; }
.cadence-segmented { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 2px; padding: 3px; border-radius: 9px; background: #e8e5dc; }
.cadence-segmented button { min-height: 28px; padding: 3px 10px; border: 0; border-radius: 6px; background: transparent; color: var(--c-muted); font: inherit; font-size: 12px; font-weight: 600; line-height: 1.4; white-space: nowrap; cursor: pointer; transition: background .15s ease, color .15s ease; }
.cadence-segmented button:hover:not(:disabled) { color: var(--c-ink); }
.cadence-segmented button.is-active { background: #fffefa; color: var(--c-accent-strong); box-shadow: 0 1px 2px rgba(35,45,38,.12); }
.cadence-segmented button:focus-visible { outline: 2px solid #7e9b90; outline-offset: 2px; }
.cadence-segmented button:disabled { opacity: .55; cursor: default; }
.cadence-list-filters { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; padding: 0 0 2px; }
.cadence-list-filter-group { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 5px 7px; }
.cadence-list-filter-label { color: var(--c-muted); font-size: 11px; line-height: 1.5; white-space: nowrap; }
.cadence-clear-filters { min-height: 28px !important; padding: 3px 7px !important; font-size: 11px !important; color: var(--c-accent) !important; }
.cadence-reflection-notice { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 14px; margin-top: 0; padding: 9px 12px; font-size: 12px; }
.cadence-reflection-notice .cadence-button { flex: none; }
.cadence-archive-view-note { margin: 0; padding: 8px 11px; border: 1px solid #e2dccd; border-radius: 9px; background: #f7f3e9; color: var(--c-muted); font-size: 12px; line-height: 1.65; }
.cadence-archived-note { display: inline-flex; align-items: center; padding: 1px 7px; border: 1px solid #e1d2ad; border-radius: 999px; background: #f8f0dc; color: #735d31; font-size: 10px; font-weight: 600; line-height: 1.65; white-space: nowrap; }
.cadence-reflection-entry.is-archived { border-style: dashed; background: #faf8f2; }
.cadence-reflection-card-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 4px; }
.cadence-anchor-card-actions { margin-left: auto; }
.cadence-anchor-card-actions .cadence-anchor-edit { margin-left: 0; }
.cadence-anchor-source-link { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 7px; }
.cadence-anchor-source-text { flex: 1 1 110px; }
.cadence-anchor-source-locate { margin-left: auto; }
.cadence-anchor-source-link .cadence-archived-note { flex: none; }

.cadence-overview-head h2 { font-size: 24px; }
.cadence-overview-archived { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 8px; margin: 10px 0 0; padding: 0 2px; color: var(--c-muted); font-size: 11px; line-height: 1.6; }
.cadence-overview-archived strong { padding: 1px 8px; border: 1px solid #dad2c0; border-radius: 999px; background: #f4efe2; color: #5b5546; font-size: 11px; font-weight: 600; }
.cadence-overview-explainer { margin: 0; color: var(--c-muted); font-size: 11px; line-height: 1.7; }
.cadence-overview-explainer summary { width: fit-content; border-radius: 4px; color: #6c6b60; font-weight: 600; cursor: pointer; user-select: none; }
.cadence-overview-explainer summary:hover { color: var(--c-accent-strong); }
.cadence-overview-explainer summary:focus-visible { outline: 2px solid #7e9b90; outline-offset: 2px; }
.cadence-overview-explainer p { max-width: 72ch; margin: 6px 2px 0; }
.cadence-reflection-search-scope { margin: 0 1px; color: var(--c-muted); font-size: 11px; line-height: 1.6; }

.cadence-review-body { display: grid; gap: 12px; align-content: start; }
.cadence-review-lede { margin: 0; }
.cadence-review-controls { display: grid; gap: 9px; padding: 11px 12px; border: 1px solid var(--c-line); border-radius: 11px; background: #f8f6f0; }
.cadence-review-control { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 9px; }
.cadence-review-control > span { flex: 0 0 54px; color: var(--c-muted); font-size: 11px; font-weight: 600; }
.cadence-review-segments { display: inline-flex; flex-wrap: wrap; gap: 2px; padding: 3px; border-radius: 9px; background: #e8e5dc; }
.cadence-review-segments button { min-height: 28px; padding: 3px 9px; border: 0; border-radius: 6px; background: transparent; color: var(--c-muted); font: inherit; font-size: 12px; font-weight: 600; line-height: 1.4; cursor: pointer; }
.cadence-review-segments button:hover { color: var(--c-ink); }
.cadence-review-segments button.is-active { background: #fffefa; color: var(--c-accent-strong); box-shadow: 0 1px 2px rgba(35,45,38,.12); }
.cadence-review-segments button:focus-visible { outline: 2px solid #7e9b90; outline-offset: 2px; }
.cadence-review-results { display: grid; gap: 10px; }
.cadence-review-count { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 12px; margin: 0; color: var(--c-ink); font-size: 12px; font-weight: 650; }
.cadence-review-count span { color: var(--c-muted); font-size: 11px; font-weight: 400; }
.cadence-review-loading { margin: 0; padding: 28px 16px; border: 1px dashed #c9c5ba; border-radius: 12px; color: var(--c-muted); font-size: 13px; text-align: center; }
.cadence-review-empty { margin: 0; padding: 24px 16px; border: 1px dashed #d4d0c5; border-radius: 11px; background: #faf8f1; color: var(--c-muted); font-size: 12px; line-height: 1.8; text-align: center; }
.cadence-review-list { display: grid; gap: 10px; margin: 0; padding: 0 2px 0 0; list-style: none; }
.cadence-review-item { padding: 13px 15px 14px; border: 1px solid #e3dfd4; border-radius: 11px; background: #fcfbf7; box-shadow: 0 1px 1px rgba(47,43,32,.025); }
.cadence-review-item-head { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 8px; color: var(--c-muted); font-size: 11px; line-height: 1.5; }
.cadence-review-item-head > span:first-child { color: var(--c-accent-strong); font-weight: 650; }
.cadence-review-item-head time { margin-left: auto; font-variant-numeric: tabular-nums; }
.cadence-review-text { margin: 8px 0 0; color: var(--c-ink); font-size: 15px; line-height: 1.88; overflow-wrap: anywhere; white-space: pre-wrap; tab-size: 4; }
.cadence-review-item-foot { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 9px; margin-top: 10px; padding-top: 8px; border-top: 1px solid #ebe7dd; color: var(--c-muted); font-size: 11px; line-height: 1.6; }
.cadence-review-item-foot .cadence-archived-note { margin-left: auto; }

@media (max-width: 520px) {
  .cadence-reflection { grid-template-columns: minmax(0, 1fr) auto auto; }
  .cadence-reflection > .cadence-reflection-tabs { grid-column: 1 / -1; grid-row: 1; justify-self: start; width: auto; }
  .cadence-reflection > .cadence-reflection-review-trigger { grid-column: 2; grid-row: 2; }
  .cadence-reflection-top-actions .cadence-reflection-search-toggle { grid-column: 3; grid-row: 2; }
  .cadence-reflection-top-actions > .cadence-reflection-search { grid-column: 1 / -1; grid-row: 3; }
  .cadence-reflection.is-overview { grid-template-columns: minmax(0, 1fr) auto; }
  .cadence-list-filters { gap: 8px 10px; }
  .cadence-list-filter-group { flex: 1 1 100%; align-items: flex-start; }
  .cadence-list-filter-group .cadence-segmented { max-width: 100%; }
  .cadence-anchor-card-actions { margin-left: 0; }
  .cadence-review-controls { padding: 10px; }
  .cadence-review-control > span { flex-basis: 100%; }
  .cadence-review-segments { max-width: 100%; }
  .cadence-review-text { font-size: 14px; }
}

/* P6: quiet reflection layout, folded filters and compact card actions. */
.cadence-reflection,
.cadence-reflection.is-overview { grid-template-columns: minmax(0, 1fr); align-items: stretch; gap: 12px; }
.cadence-reflection > * { grid-column: 1; min-width: 0; }
.cadence-anchor-workspace { grid-template-columns: minmax(0, 1fr); align-items: stretch; gap: 12px; }
.cadence-anchor-workspace > * { min-width: 0; }

.cadence-reflection-topbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 14px; padding-bottom: 12px; border-bottom: 1px solid var(--c-line); }
.cadence-reflection-tabs { justify-self: auto; flex: none; }
.cadence-reflection-tabs button { min-width: 64px; padding: 6px 14px; }
.cadence-reflection-top-actions { display: flex; flex: 1 1 auto; align-items: center; justify-content: flex-end; gap: 8px; min-width: 0; }
.cadence-reflection-tool-toggle,
.cadence-reflection-overflow-trigger {
  display: inline-flex; align-items: center; justify-content: center; min-height: 32px; padding: 5px 12px;
  border: 1px solid #d6d2c8; border-radius: 999px; background: transparent; color: var(--c-muted);
  font: inherit; font-size: 12px; line-height: 1.4; white-space: nowrap; cursor: pointer;
}
.cadence-reflection-tool-toggle:hover,
.cadence-reflection-overflow-trigger:hover { border-color: #b9c7be; background: rgba(255,254,250,.6); color: var(--c-ink); }
.cadence-reflection-tool-toggle[aria-expanded="true"],
.cadence-reflection-overflow-trigger[aria-expanded="true"] { border-color: #aabdb2; background: #edf3ed; color: var(--c-accent-strong); }
.cadence-reflection-tool-toggle:focus-visible,
.cadence-reflection-overflow-trigger:focus-visible { outline: 2px solid #7e9b90; outline-offset: 2px; }
.cadence-reflection-overflow { position: relative; flex: none; }
.cadence-reflection-overflow-trigger { min-width: 36px; padding: 4px 10px; font-size: 14px; letter-spacing: .04em; }

.cadence-overflow-menu {
  position: absolute; z-index: 20; top: calc(100% + 6px); right: 0; display: grid; gap: 2px; min-width: 132px;
  padding: 4px; border: 1px solid #d6d2c8; border-radius: 10px; background: #fffefa; box-shadow: 0 8px 24px rgba(35,45,38,.14);
}
.cadence-overflow-menu button {
  display: flex; align-items: center; width: 100%; min-height: 32px; padding: 6px 10px; border: 0; border-radius: 7px;
  background: transparent; color: var(--c-ink); font: inherit; font-size: 12px; text-align: left; white-space: nowrap; cursor: pointer;
}
.cadence-overflow-menu button:hover:not(:disabled) { background: #edf3ed; color: var(--c-accent-strong); }
.cadence-overflow-menu button:disabled { opacity: .5; cursor: not-allowed; }
.cadence-overflow-menu button:focus-visible { outline: 2px solid #7e9b90; outline-offset: 1px; }
.cadence-card-menu { position: relative; }
.cadence-card-menu > summary {
  display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 28px; border-radius: 8px;
  color: var(--c-muted); font-size: 15px; letter-spacing: .04em; line-height: 1; cursor: pointer; user-select: none; list-style: none;
}
.cadence-card-menu > summary::-webkit-details-marker { display: none; }
.cadence-card-menu > summary:hover { background: #edf3ed; color: var(--c-accent-strong); }
.cadence-card-menu > summary:focus-visible { outline: 2px solid #7e9b90; outline-offset: 2px; }
.cadence-card-menu[open] > summary { background: #edf3ed; color: var(--c-accent-strong); }
.cadence-card-menu .cadence-overflow-menu { top: calc(100% + 4px); right: 0; }
.cadence-reflection-card-actions { align-items: center; }

.cadence-reflection-tools-panel,
.cadence-anchor-filters-panel { display: grid; gap: 12px; min-width: 0; padding: 12px; border: 1px solid var(--c-line); border-radius: 12px; background: rgba(255,254,250,.58); }
.cadence-reflection-tools-panel .cadence-reflection-search { padding: 0; border: 0; border-radius: 0; background: transparent; box-shadow: none; }
.cadence-reflection-tools-panel .cadence-reflection-search + .cadence-reflection-tools-row,
.cadence-reflection-tools-panel .cadence-reflection-search + .cadence-list-filters { padding-top: 11px; border-top: 1px solid #e8e4da; }
.cadence-reflection-tools-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 10px; min-width: 0; }
.cadence-reflection-tools-row .cadence-reflection-filters { flex: 1 1 260px; flex-wrap: nowrap; overflow-x: auto; padding: 2px 2px 3px; scrollbar-width: thin; }
.cadence-reflection-tools-row .cadence-reflection-filter-chip { flex: 0 0 auto; max-width: 220px; }
.cadence-reflection-tools-row .cadence-clear-filters { margin-left: auto; }
.cadence-reflection-view-switch { flex: none; }
.cadence-reflection-time-filters { padding-bottom: 0; }
.cadence-reflection-time-filters .cadence-list-filter-label { margin-right: 2px; }

.cadence-anchor-filters-panel .cadence-reflection-filters { flex-wrap: nowrap; overflow-x: auto; padding: 2px 2px 3px; scrollbar-width: thin; }
.cadence-anchor-filters-panel .cadence-reflection-filter-chip { flex: 0 0 auto; max-width: 220px; }
.cadence-anchor-filters-panel .cadence-anchor-list-filters { padding: 11px 0 0; border-top: 1px solid #e8e4da; }
.cadence-anchor-toolbar.cadence-reflection-toolbar { flex-wrap: nowrap; align-items: center; }
.cadence-anchor-toolbar .cadence-reflection-toolbar-left { flex: 1 1 auto; }
.cadence-anchor-toolbar .cadence-reflection-write { flex: none; }

.cadence-anchor-meta-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 9px; margin-top: 12px; min-width: 0; }
.cadence-anchor-meta-row .cadence-anchor-status-select { flex: none; }
.cadence-anchor-status-select select { font-weight: 600; }
.cadence-anchor-status-select.is-unverified select { border-color: #dbd5c6; background: #f2efe6; color: #6e6758; }
.cadence-anchor-status-select.is-verifying select { border-color: #e3d2a7; background: #f8f0da; color: #7a6029; }
.cadence-anchor-status-select.is-confirmed select { border-color: #b9d0be; background: #e6f0e8; color: #2f5a43; }
.cadence-anchor-status-select.is-abandoned select { border-color: #d9cfd5; background: #efe9ec; color: #725f69; }
.cadence-status-badge.is-unverified { border-color: #dbd5c6; background: #f2efe6; color: #6e6758; }
.cadence-status-badge.is-verifying { border-color: #e3d2a7; background: #f8f0da; color: #7a6029; }
.cadence-status-badge.is-confirmed { border-color: #b9d0be; background: #e6f0e8; color: #2f5a43; }
.cadence-status-badge.is-abandoned { border-color: #d9cfd5; background: #efe9ec; color: #725f69; }
.cadence-anchor-source-inline {
  display: inline-flex; flex: 1 1 200px; align-items: center; gap: 6px; min-width: 0; max-width: 100%; padding: 3px 8px;
  border: 1px solid #dfe6df; border-left: 2px solid #aabdb2; border-radius: 0 8px 8px 0; background: #f1f4ed;
  color: var(--c-muted); font: inherit; font-size: 11px; text-align: left; cursor: pointer;
}
.cadence-anchor-source-inline:hover:not(:disabled) { border-color: #aabdb2; background: #eaf1ec; }
.cadence-anchor-source-inline:focus-visible { outline: 2px solid #7e9b90; outline-offset: 2px; }
.cadence-anchor-source-inline:disabled { opacity: .6; cursor: not-allowed; }
.cadence-anchor-source-inline .cadence-anchor-source-text { flex: 1 1 auto; min-width: 0; overflow: hidden; color: var(--c-ink); font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
.cadence-anchor-source-inline .cadence-archived-note { flex: none; }

.cadence-reflection-entry-anchors { margin-top: 12px; padding-top: 9px; }
.cadence-reflection-anchor-summary { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 6px; min-width: 0; }
.cadence-anchor-summary-label { color: var(--c-muted); font-size: 12px; font-weight: 600; }
.cadence-anchor-summary-chip { display: inline-flex; align-items: center; min-height: 21px; padding: 1px 7px; border: 1px solid transparent; border-radius: 999px; font-size: 10px; font-weight: 650; line-height: 1.5; white-space: nowrap; }
.cadence-anchor-summary-chip.is-unverified { border-color: #dbd5c6; background: #f2efe6; color: #6e6758; }
.cadence-anchor-summary-chip.is-verifying { border-color: #e3d2a7; background: #f8f0da; color: #7a6029; }
.cadence-anchor-summary-chip.is-confirmed { border-color: #b9d0be; background: #e6f0e8; color: #2f5a43; }
.cadence-anchor-summary-chip.is-abandoned { border-color: #d9cfd5; background: #efe9ec; color: #725f69; }
.cadence-reflection-anchor-links { flex: none; }

.cadence-overview-quiet { gap: 18px; }
.cadence-overview-quiet .cadence-overview-head { justify-content: flex-start; align-items: center; }
.cadence-overview-quiet .cadence-overview-ranges { gap: 6px; padding: 0; border-radius: 0; background: transparent; }
.cadence-overview-quiet .cadence-overview-ranges button { min-height: 30px; padding: 4px 10px; border: 1px solid #d6d2c8; border-radius: 999px; background: transparent; color: var(--c-muted); font-size: 12px; font-weight: 600; box-shadow: none; }
.cadence-overview-quiet .cadence-overview-ranges button:hover { border-color: #b9c7be; background: rgba(255,254,250,.6); color: var(--c-ink); }
.cadence-overview-quiet .cadence-overview-ranges button.is-active { border-color: #aabdb2; background: #edf3ed; color: var(--c-accent-strong); box-shadow: none; }
.cadence-overview-quiet .cadence-overview-ranges button:focus-visible { outline: 2px solid #7e9b90; outline-offset: 2px; }
.cadence-overview-quiet .cadence-overview-grid { grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 28px; }
.cadence-overview-section { min-width: 0; }
.cadence-overview-section h3 { margin: 0 0 10px; color: var(--c-ink); font-family: inherit; font-size: 16px; font-weight: 600; line-height: 1.35; }
.cadence-overview-quiet .cadence-overview-metrics { gap: 0; }
.cadence-overview-quiet .cadence-overview-metric { padding: 0 18px 0 0; border: 0; border-radius: 0; background: transparent; }
.cadence-overview-quiet .cadence-overview-metric + .cadence-overview-metric { padding-left: 18px; border-left: 1px solid #e3dfd4; }
.cadence-overview-quiet .cadence-overview-metric dd { font-size: 28px; }
.cadence-overview-quiet .cadence-overview-status-list { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 18px; }
.cadence-overview-quiet .cadence-overview-status-list li { min-height: 0; padding: 6px 0; border: 0; border-radius: 0; background: transparent; }
.cadence-overview-quiet .cadence-overview-status-list li:nth-last-child(-n+2) { border-top: 1px solid #ebe7dd; }
.cadence-overview-quiet .cadence-overview-status-list strong { font-size: 22px; }
.cadence-overview-archived { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; margin: 12px 0 0; padding-top: 10px; border-top: 1px solid #ebe7dd; color: var(--c-muted); font-size: 11px; line-height: 1.6; }
.cadence-overview-archived span { letter-spacing: .02em; }
.cadence-overview-archived strong { color: var(--c-muted); font-weight: 500; }
.cadence-overview-quiet .cadence-overview-period { display: block; padding-top: 16px; border-top: 1px solid var(--c-line); border-radius: 0; background: transparent; }
.cadence-overview-quiet .cadence-overview-period h3 { margin-bottom: 10px; color: var(--c-ink); font-size: 15px; }
.cadence-overview-quiet .cadence-overview-period-list { display: flex; flex: none; flex-wrap: wrap; gap: 8px 28px; }
.cadence-overview-quiet .cadence-overview-period-list dt { font-size: 11px; }
.cadence-overview-quiet .cadence-overview-period-list dd { font-size: 20px; }

@media (max-width: 760px) {
  .cadence-overview-quiet .cadence-overview-grid { grid-template-columns: minmax(0, 1fr); gap: 22px; }
  .cadence-overview-quiet .cadence-overview-status-list { gap: 6px 18px; }
  .cadence-overview-quiet .cadence-overview-status-list li:nth-last-child(-n+2) { border-top: 0; }
}
@media (max-width: 640px) {
  .cadence-reflection-overlay { padding: 0; }
  .cadence-reflection-drawer { width: 100% !important; max-width: none; border-left: 0; border-radius: 0; box-shadow: none; }
  .cadence-reflection-drawer-editor, .cadence-reflection-drawer-dimensions { width: 100%; }
  .cadence-reflection-drawer-head { padding: 18px 18px 12px; }
  .cadence-reflection-drawer-body { padding: 16px 18px 20px; }
  .cadence-reflection-drawer-foot { padding: 12px 18px; }
}
@media (max-width: 560px) {
  .cadence-reflection-topbar { align-items: center; }
  .cadence-reflection-tabs button { min-width: 60px; padding: 6px 12px; }
  .cadence-reflection-top-actions { gap: 6px; }
  .cadence-reflection-tool-toggle { padding-inline: 10px; }
  .cadence-reflection-tools-panel, .cadence-anchor-filters-panel { padding: 10px; }
  .cadence-overview-quiet .cadence-overview-metric { display: block; padding: 0 14px 0 0; }
  .cadence-overview-quiet .cadence-overview-metric + .cadence-overview-metric { padding-left: 14px; }
  .cadence-overview-quiet .cadence-overview-metric dd { margin-top: 4px; font-size: 25px; }
  .cadence-overview-quiet .cadence-overview-metrics { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .cadence-anchor-meta-row { gap: 6px 8px; }
  .cadence-anchor-source-inline { flex-basis: 100%; }
}
@media (max-width: 520px) {
  .cadence-reflection,
  .cadence-reflection.is-overview { grid-template-columns: minmax(0, 1fr); }
  .cadence-reflection-topbar { flex-wrap: wrap; align-items: center; }
  .cadence-reflection-tabs { flex: 1 1 100%; width: 100%; }
  .cadence-reflection-tabs button { flex: 1; min-width: 0; padding: 6px 10px; }
  .cadence-reflection-top-actions { flex: 1 1 100%; justify-content: flex-end; }
  .cadence-reflection-top-actions .cadence-reflection-write { width: auto; flex: none; }
  .cadence-anchor-toolbar.cadence-reflection-toolbar { flex-wrap: wrap; }
  .cadence-anchor-toolbar .cadence-reflection-toolbar-left { flex: 1 1 auto; }
  .cadence-anchor-toolbar .cadence-reflection-write { width: auto; flex: none; }
  .cadence-reflection-entry { padding: 15px 14px 14px; }
  .cadence-overview-quiet .cadence-overview-metrics { grid-template-columns: minmax(0, 1fr); gap: 8px; }
  .cadence-overview-quiet .cadence-overview-metric { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; padding: 0; }
  .cadence-overview-quiet .cadence-overview-metric + .cadence-overview-metric { padding: 7px 0 0; border-left: 0; border-top: 1px solid #ebe7dd; }
  .cadence-overview-quiet .cadence-overview-metric dd { margin-top: 0; font-size: 24px; }
  .cadence-overview-quiet .cadence-overview-status-list { grid-template-columns: minmax(0, 1fr); gap: 0; }
  .cadence-overview-quiet .cadence-overview-status-list li { padding: 7px 0; border-top: 1px solid #ebe7dd; }
  .cadence-overview-quiet .cadence-overview-status-list li:first-child { border-top: 0; }
  .cadence-overview-quiet .cadence-overview-ranges { width: 100%; background: transparent; padding: 0; }
  .cadence-overview-quiet .cadence-overview-ranges button { flex: 0 0 auto; }
}
/* P6: page-level reflection and anchor editing, detail, and confirmation dialogs. */
.cadence-list-view, .cadence-list-range, .cadence-list-status { max-width: 100%; }

.cadence-reflection-subpage {
  width: min(100%, 940px); margin: 0 auto; padding: clamp(22px, 4vw, 36px);
  border: 1px solid var(--c-line); border-radius: 16px; background: var(--c-paper);
  box-shadow: 0 12px 34px rgba(46,40,24,.05);
}
.cadence-reflection-page-form { display: grid; }
.cadence-reflection-subpage .cadence-reflection-page-head {
  align-items: flex-start; justify-content: flex-start; gap: 12px;
  margin: 0 0 18px; padding: 0 0 16px; border-bottom: 1px solid var(--c-line);
}
.cadence-reflection-subpage .cadence-reflection-page-head > div { min-width: 0; }
.cadence-reflection-subpage .cadence-reflection-page-head h2 {
  margin: 2px 0 0; color: var(--c-ink); font-family: inherit;
  font-size: clamp(25px, 3vw, 32px); font-weight: 600; line-height: 1.25;
}
.cadence-reflection-back {
  display: inline-flex; flex: none; align-items: center; min-height: 34px; padding: 5px 12px;
  border: 1px solid #d6d2c8; border-radius: 999px; background: transparent; color: var(--c-muted);
  font: inherit; font-size: 12px; font-weight: 600; line-height: 1.4; white-space: nowrap; cursor: pointer;
  transition: border-color .15s ease, background .15s ease, color .15s ease;
}
.cadence-reflection-back:hover:not(:disabled) { border-color: #b9c7be; background: #f4f7f2; color: var(--c-ink); }
.cadence-reflection-back:focus-visible { outline: 2px solid #7e9b90; outline-offset: 2px; }
.cadence-reflection-back:disabled { opacity: .55; cursor: not-allowed; }
.cadence-reflection-page-body { display: grid; gap: 14px; min-width: 0; }
.cadence-reflection-page-body > .cadence-reflection-lede { margin: 0; color: var(--c-muted); font-size: 13px; line-height: 1.8; }
.cadence-reflection-subpage .cadence-reflection-field > span { font-size: 12px; font-weight: 650; }
.cadence-reflection-subpage .cadence-reflection-field textarea { min-height: 240px; font-size: 15px; line-height: 1.9; }
.cadence-reflection-page-foot {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 10px 12px;
  margin-top: 22px; padding-top: 16px; border-top: 1px solid var(--c-line);
}
.cadence-reflection-page-hint { flex: 1 1 220px; margin: 0; color: var(--c-muted); font-size: 12px; line-height: 1.65; }
.cadence-reflection-page-foot .cadence-button { min-height: 38px; padding: 8px 16px; }
.cadence-reflection-delete-trigger { margin-right: auto; }
.cadence-reflection-page-foot .cadence-reflection-delete-trigger { min-height: 34px; padding: 5px 10px; }
.cadence-reflection-editor-foot-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 10px 12px; margin-left: auto; }

.cadence-reflection-card-link {
  display: inline-flex; align-items: center; justify-content: center; min-height: 30px; padding: 4px 10px;
  border: 1px solid #d6d2c8; border-radius: 999px; background: transparent; color: var(--c-accent);
  font: inherit; font-size: 12px; font-weight: 600; line-height: 1.4; white-space: nowrap; cursor: pointer;
  transition: border-color .15s ease, background .15s ease, color .15s ease;
}
.cadence-reflection-card-link:hover:not(:disabled) { border-color: #aabdb2; background: #edf3ed; color: var(--c-accent-strong); }
.cadence-reflection-card-link:focus-visible { outline: 2px solid #7e9b90; outline-offset: 2px; }
.cadence-reflection-card-link:disabled { opacity: .55; cursor: not-allowed; }
.cadence-overflow-menu button.is-danger { color: #93584d; }
.cadence-overflow-menu button.is-danger:hover:not(:disabled) { background: #f6ebe6; color: #7d4037; }

.cadence-reflection-detail-body {
  padding: 18px 20px; border: 1px solid var(--c-line); border-radius: 12px; background: #fcfbf7;
}
.cadence-reflection-detail-body > h3,
.cadence-reflection-detail-section-head h3,
.cadence-anchor-versions-head h3 { margin: 0; color: var(--c-ink); font-family: inherit; font-size: 17px; font-weight: 600; }
.cadence-reflection-detail-text {
  margin: 10px 0 0; color: var(--c-ink); font-size: 16px; line-height: 1.95;
  white-space: pre-wrap; overflow-wrap: anywhere;
}
.cadence-reflection-detail-body .cadence-reflection-entry-tags { margin-top: 14px; }
.cadence-reflection-detail-times {
  display: flex; flex-wrap: wrap; gap: 8px 28px; margin: 0; padding: 0 2px;
  color: var(--c-muted); font-size: 12px; line-height: 1.6;
}
.cadence-reflection-detail-times > div { display: inline-flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; }
.cadence-reflection-detail-times dt { font-weight: 600; }
.cadence-reflection-detail-times dd { margin: 0; }
.cadence-reflection-detail-anchors { display: grid; gap: 10px; padding-top: 18px; border-top: 1px solid var(--c-line); }
.cadence-reflection-detail-section-head { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 8px 12px; }
.cadence-reflection-detail-section-head > div { flex: 1 1 220px; min-width: 0; }
.cadence-reflection-detail-section-head p { margin: 4px 0 0; color: var(--c-muted); font-size: 12px; line-height: 1.65; }
.cadence-reflection-detail-anchor-list { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
.cadence-reflection-detail-anchor-list > li { padding: 11px 12px; border: 1px solid #dfdcd2; border-radius: 10px; background: #f8f6f0; }
.cadence-reflection-detail-anchor-list p { margin: 6px 0 0; color: var(--c-ink); font-size: 13px; line-height: 1.8; white-space: pre-wrap; overflow-wrap: anywhere; }
.cadence-reflection-detail-anchor-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; color: var(--c-muted); font-size: 11px; line-height: 1.5; }
.cadence-reflection-detail-empty { margin: 0; padding: 12px 14px; border: 1px dashed #d4d0c5; border-radius: 9px; color: var(--c-muted); font-size: 12px; line-height: 1.7; }
.cadence-reflection-detail-anchors > .cadence-reflection-anchor-link { justify-self: start; }
.cadence-reflection-detail-foot { justify-content: space-between; }
.cadence-reflection-detail-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px 10px; margin-left: auto; }
.cadence-anchor-detail-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 14px; }
.cadence-anchor-detail-head h3 { margin: 0; }
.cadence-anchor-detail-meta { display: flex; flex-wrap: wrap; gap: 6px 14px; margin-top: 14px; padding-top: 10px; border-top: 1px solid #ebe7dd; color: var(--c-muted); font-size: 11px; line-height: 1.5; }
.cadence-reflection-subpage .cadence-anchor-versions { margin-top: 4px; }

/* P6: focused confirmation dialog */
.cadence-confirm-overlay {
  position: fixed; inset: 0; z-index: 120; display: grid; place-items: center; padding: 24px;
  background: rgba(27,29,25,.4); backdrop-filter: blur(2px);
}
.cadence-confirm-dialog {
  width: min(100%, 440px); padding: 24px; border: 1px solid var(--c-line); border-radius: 16px;
  background: var(--c-paper); box-shadow: 0 24px 70px rgba(26,28,24,.22);
}
.cadence-confirm-dialog h2 { margin: 0 0 10px; color: var(--c-ink); font-family: inherit; font-size: 22px; font-weight: 600; line-height: 1.35; }
.cadence-confirm-body { color: var(--c-muted); font-size: 13px; line-height: 1.8; }
.cadence-confirm-body p { margin: 0; }
.cadence-confirm-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; margin-top: 20px; }
.cadence-confirm-actions .cadence-button { min-height: 38px; padding: 8px 16px; }

@media (max-width: 640px) {
  .cadence-reflection-subpage { padding: 18px 16px; border-radius: 14px; }
  .cadence-reflection-subpage .cadence-reflection-page-head { flex-direction: column; align-items: flex-start; gap: 10px; }
  .cadence-reflection-page-foot { align-items: stretch; }
  .cadence-reflection-page-hint { flex-basis: 100%; }
  .cadence-reflection-page-foot > .cadence-button,
  .cadence-reflection-editor-foot-actions,
  .cadence-reflection-editor-foot-actions .cadence-button,
  .cadence-reflection-detail-actions,
  .cadence-reflection-detail-actions .cadence-button { flex: 1 1 auto; }
  .cadence-reflection-editor-foot-actions { margin-left: 0; }
  .cadence-reflection-delete-trigger { width: 100%; justify-content: center; }
  .cadence-reflection-detail-foot { align-items: stretch; }
  .cadence-confirm-overlay { padding: 16px; }
  .cadence-confirm-dialog { padding: 20px; }
}


${WARM_PAPER_STYLES}
`;

const STYLE_ID = 'cadence-ui-styles';

export function injectStyles(): () => void {
  const existing = document.getElementById(STYLE_ID);
  if (existing) {
    // A rebuilt DSH client is hot-reloaded without refreshing the host page.
    // Keep the stylesheet current in that case instead of leaving stale CSS.
    existing.textContent = CADENCE_STYLES;
    return () => {};
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CADENCE_STYLES;
  document.head.appendChild(style);
  return () => { style.remove(); };
}
