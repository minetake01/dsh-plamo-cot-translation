/** Scoped class names and the single stylesheet both surfaces render. */

const scope = 'plamoCot'

/** Class names, prefixed so they cannot collide with other plugins' styles. */
export const sx = {
  toolbar: `${scope}Toolbar`,
  action: `${scope}Action`,
  failure: `${scope}Failure`,
  spinner: `${scope}Spinner`,
  settings: `${scope}Settings`,
  settingsGroup: `${scope}SettingsGroup`,
  settingsGroupTitle: `${scope}SettingsGroupTitle`,
  settingsField: `${scope}SettingsField`,
  settingsLabel: `${scope}SettingsLabel`,
  settingsHint: `${scope}SettingsHint`,
  settingsToggle: `${scope}SettingsToggle`,
  settingsOverride: `${scope}SettingsOverride`,
  settingsActions: `${scope}SettingsActions`,
  primaryButton: `${scope}PrimaryButton`,
  resetButton: `${scope}ResetButton`,
  notice: `${scope}Notice`,
} as const

/**
 * Stylesheet rendered as a React element inside the plugin's own tree, so
 * unmounting removes it. Host theme tokens are inherited rather than replaced.
 */
export const stylesheet = `
.${sx.toolbar} { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; min-height: 28px; margin-bottom: 4px; }
.${sx.action} { appearance: none; border: 0; background: transparent; font: inherit; font-size: 13px;
  line-height: 20px; padding: 2px 6px; margin-inline-start: -6px; border-radius: var(--dsw-radius-md);
  color: var(--dsw-alias-label-tertiary); cursor: pointer; }
.${sx.action}:hover:not(:disabled),
.${sx.action}:focus-visible:not(:disabled) { color: var(--dsw-alias-label-secondary); }
.${sx.action}:disabled { cursor: default; opacity: 0.55; }
.${sx.failure} { color: var(--dsw-alias-label-primary); font-size: var(--dsh-content-font-size-secondary, 13px); }
.${sx.spinner} { display: inline-block; width: 12px; height: 12px; border-radius: 50%;
  border: 2px solid var(--dsw-alias-label-tertiary); border-top-color: transparent;
  animation: ${scope}Spin 0.9s linear infinite; }

.${sx.settings} { display: flex; flex-direction: column; gap: 16px; max-width: 640px; }
.${sx.settingsGroup} { display: flex; flex-direction: column; gap: 10px; margin: 0; min-inline-size: 0;
  padding: 16px; border: 0.5px solid var(--dsw-alias-settings-card-stroke);
  border-radius: var(--dsw-radius-lg); background: var(--dsw-alias-settings-card-fill); }
.${sx.settingsGroupTitle} { margin: 0; padding: 0; font-size: 13px; font-weight: 600;
  color: var(--dsw-alias-label-primary); }
.${sx.settingsField} { display: flex; flex-direction: column; gap: 6px; }
.${sx.settingsLabel} { font-size: 13px; color: var(--dsw-alias-label-primary); }
.${sx.settingsField} input[type="text"],
.${sx.settingsField} input[type="number"] { min-height: 32px; padding: 0 8px; font: inherit;
  border: 0.5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); }
.${sx.settingsField} input[type="number"] { max-width: 120px; }
.${sx.settingsField} input[type="text"]:focus-visible,
.${sx.settingsField} input[type="number"]:focus-visible { outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color);
  outline-offset: 1px; }
.${sx.settingsField} input[aria-invalid="true"] { border-color: var(--dsw-alias-state-error-primary); }
.${sx.settingsField} input:disabled { opacity: 0.55; }
.${sx.settingsHint} { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); }
.${sx.settingsToggle} { display: flex; align-items: center; gap: 8px; font-size: 13px;
  color: var(--dsw-alias-label-primary); }
.${sx.settingsToggle} input { accent-color: var(--dsw-alias-brand-primary); }
.${sx.settingsOverride} { display: flex; align-items: center; gap: 6px; font-size: 12px;
  color: var(--dsw-alias-label-tertiary); }
.${sx.settingsActions} { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; }
.${sx.primaryButton} { min-height: 32px; padding: 0 14px; border: 0; border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-button-primary-fill); color: var(--dsw-alias-label-primary-foreground);
  font: inherit; font-size: 13px; cursor: pointer; }
.${sx.primaryButton}:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover); }
.${sx.primaryButton}:focus-visible { outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color);
  outline-offset: 1px; }
.${sx.primaryButton}:disabled { opacity: 0.5; cursor: default; }
.${sx.resetButton} { appearance: none; border: 0; background: transparent; font: inherit; font-size: 12px;
  color: var(--dsw-alias-brand-primary); padding: 2px 4px; border-radius: var(--dsw-radius-sm); cursor: pointer; }
.${sx.resetButton}:disabled { cursor: default; opacity: 0.55; }
.${sx.notice} { margin: 0; font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-secondary); }

@keyframes ${scope}Spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .${sx.spinner} { animation: none; }
}
`
