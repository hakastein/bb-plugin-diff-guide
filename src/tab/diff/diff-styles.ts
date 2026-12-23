/** Styles inside the shadow root of @pierre/diffs; `paint-rows.ts` sets the attributes. */
export const DIFF_STYLES = `
:host,pre,[data-diff]{--diffs-dark-bg:var(--background)!important;--diffs-light-bg:var(--background)!important;--diffs-bg:var(--background)!important}
[data-code][data-focused] [data-line]:not([data-focus]),[data-code][data-focused] [data-column-number]:not([data-focus]){opacity:.42}
[data-line][data-read],[data-column-number][data-read]{opacity:.62}
[data-column-number][data-change]{cursor:pointer}
[data-column-number][data-change]:hover{color:var(--foreground)!important}
[data-column-number][data-change]:not([data-read]){box-shadow:inset 3px 0 0 var(--timeline-accent)}
[data-line][data-whole] [data-diff-span]{background:none!important;box-shadow:none!important}
[data-line] span[data-punct]{color:color-mix(in oklab,var(--foreground) 82%,var(--background))!important}
[data-line] span[data-note]{color:color-mix(in oklab,var(--foreground) 70%,var(--background))!important}
[data-separator=line-info]{height:24px!important;margin-block:6px!important;background:none!important}
[data-separator=line-info] [data-separator-wrapper] *{font-size:12px}
[data-separator=line-info] [data-separator-content],[data-separator=line-info] [data-expand-button]{background:none!important;color:var(--subtle-foreground)!important}
[data-separator=line-info]:hover [data-separator-content],[data-separator=line-info]:hover [data-expand-button]{color:var(--foreground)!important}
`;
