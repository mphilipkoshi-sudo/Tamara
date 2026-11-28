# Tamra design system

Owner: Design lane. Every page in `/ceo` and `/sales` is built from these components and tokens.
Live gallery with sample data: **`/design`** (plus `/design/shell`, `/design/shell?portal=sales`,
`/design/auth?variant=ceo|sales`).

Direction: warm sand neutrals, deep **palm green** brand (`--brand`), **date amber** accent (`--accent`),
Fraunces display serif for titles and brand moments, Geist sans for everything else (every number),
generous spacing and soft depth. Light and dark themes are both designed, not inverted.

## Rules for page authors

1. **Use tokens, never raw hex.** Tailwind classes map to tokens: `bg-canvas`, `bg-surface`, `bg-surface-2`,
   `bg-surface-3`, `border-line`, `border-line-strong`, `text-ink`, `text-ink-2`, `text-ink-3`, `bg-brand`,
   `text-brand-ink`, `bg-brand-soft`, `bg-accent`, `text-accent-ink`, `bg-accent-soft`, `text-success|warning|danger|info`
   (+ `-soft` backgrounds). Dark mode then works automatically; you should almost never need `dark:`.
2. **Numbers in Geist, never Fraunces.** `font-display` is for page titles / brand only.
3. **Format through `format.ts`** (or a `format` token). Never hand-format money.
4. **Status needs icon + label** (`StatusBadge`, `Callout`), never colour alone.
5. **Server components pass data, not functions.** Client components (charts, Table, AppShell, pickers)
   take *format tokens* (`"aed"`, `"percent"`, ...) and *icon names*, so a server page can render them.
6. **"Today" is `data_as_of`.** Date presets take `asOf`; never use `new Date()` for data ranges.
7. Charts: give each entity a **stable slot** (a stage, channel, owner is always the same colour). Never a 9th
   colour; fold the tail into "Other". **One y-axis only**: never dual-axis.

Imports: `@/components/ui` (barrel), `@/components/charts`, `@/components/shell`. Individual files work too
(`@/components/ui/StatTile`).

---

## Tokens (`src/app/globals.css`)

| Token | Light | Dark | Use |
|---|---|---|---|
| `--canvas` | `#f6f2ea` | `#12100d` | page plane |
| `--surface` | `#fffdf8` | `#1c1915` | cards, chart surface |
| `--surface-2` / `-3` | `#f9f5ee` / `#f0eadf` | `#221e19` / `#2a251f` | table header, hover, tracks |
| `--line` / `--line-strong` | 9% / 16% ink | 8% / 15% ivory | hairlines, control borders |
| `--ink` / `-2` / `-3` | `#1c1915` / `#5f574b` / `#7d7466` | `#f1ece3` / `#ada392` / `#8a8172` | text (all >= 4.5:1) |
| `--brand` | `#1f5e45` | `#2e9a6d` | primary buttons, active states |
| `--brand-ink` | `#1f5e45` | `#5cc08f` | brand-coloured text |
| `--accent` / `--accent-ink` | `#c47a1a` / `#9a5c0c` | `#d99130` / `#e3a04a` | amber highlights |
| `--success` `--warning` `--danger` `--info` | text-safe | text-safe | status text (+ `-soft` bg) |
| `--status-good|warning|serious|critical` | fixed | fixed | status *marks* (dots, meter fills) |
| `--series-1..8` | see below | | chart categorical slots |
| `--ordinal-1..5` | green ramp | | ordered stages (funnel) |
| `--exec-*` | | | CEO rail / CEO auth panel (`bg-exec`, `text-exec-ink`, `text-exec-gold`) |
| `--shadow-xs|card|pop` | | | `shadow-card`, `shadow-pop` |
| `--radius-card` (1rem), `--radius-control` (0.625rem) | | | |

Fonts (next/font): `font-sans` Geist, `font-display` Fraunces, `font-mono` Geist Mono.
Utilities: `tabular` (tabular figures for aligned columns), `scrollbar-thin`, `tamra-grain`.
Animations: `animate-fade-in`, `animate-slide-up`, `animate-shimmer`.

**Theme**: `<html data-theme="light|dark">` forces a theme; no attribute = follow the OS. `ThemeToggle`
(light / system / dark) is already in the shell top bar and auth pages. The init script in `layout.tsx`
applies the saved choice before paint.

**Chart palette** (validated with the dataviz validator: adjacent CVD dE >= 8, normal-vision dE >= 15 in both
modes; first three slots also pass all-pairs):

| Slot | 1 green | 2 amber | 3 blue | 4 rose | 5 violet | 6 gold | 7 teal | 8 red |
|---|---|---|---|---|---|---|---|---|
| Light | `#1f7a57` | `#d4861c` | `#3a6fd0` | `#c9507f` | `#7a5fd4` | `#b59a12` | `#11999a` | `#d8473e` |
| Dark | `#2e9a6d` | `#c9821f` | `#5a8de8` | `#dc6a97` | `#9686ec` | `#a8901c` | `#22a6a3` | `#e5635a` |

Slots 2 and 6 are below 3:1 on the light surface, so charts always ship a legend / direct labels / table view
(the wrappers do this). Scatter-like charts: max 3 series. Status colours are not series colours.

---

## Layout pattern for a dashboard page

```tsx
// src/app/ceo/(app)/finance/page.tsx (server component)
import { PageHeader, FilterBar, DateRangePicker, KpiGrid, StatTile, ChartGrid, Stack, Card, CardHeader, Table,
         dateRangeFromSearchParams } from "@/components/ui";
import { ChartCard, AreaChart, DonutChart, Sparkline } from "@/components/charts";

export default async function FinancePage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const user = await requireUser(["ceo"]);
  const asOf = /* data_as_of from Data lane */;
  const range = dateRangeFromSearchParams(await searchParams, asOf, "ytd"); // same range the picker shows
  // ...fetch with range.from / range.to
  return (
    <Stack>                                     {/* gap-8 between sections */}
      <PageHeader eyebrow="Finance" title="Cash and profitability" description="..."
        actions={<FilterBar><DateRangePicker asOf={asOf} defaultPreset="ytd" /></FilterBar>} />
      <KpiGrid>{/* 4 StatTiles */}</KpiGrid>
      <ChartGrid layout="2-1">{/* wide trend ChartCard + narrow donut ChartCard */}</ChartGrid>
      <Card>
        <CardHeader title="Overdue invoices" action={/* export link */} />
        <div className="mt-4"><Table ... /></div>
      </Card>
    </Stack>
  );
}
```

- **KPI row**: `KpiGrid` (1 col phone, 2 tablet, 4 desktop; `cols={3|5}` available). At most one `hero` tile per page.
- **Chart grid**: `ChartGrid layout="2" | "3" | "2-1" | "1-2" | "1"`. Each chart lives in a `ChartCard`.
- **Table section**: `Card` + `CardHeader` + `Table` (the table bleeds to the card edges). `SectionHeader`
  titles a group of cards.
- **Filters**: one `FilterBar` row above everything it scopes (usually in `PageHeader.actions`). Date range first.
  Filters write to the URL (`?range=`, `?owner=`); the server page re-renders. While refetching, pass
  `pending` to `ChartCard` (dims the old render) rather than showing skeletons.
- Loading files (`loading.tsx`) can use `StatTileSkeleton`, `ChartSkeleton`, `TableSkeleton`.

---

## Shell (`@/components/shell`)

### `AppShell` (client)
Sidebar (desktop) / drawer (mobile, Esc and backdrop close it), sticky top bar, content `max-w-[1440px]`.

```tsx
// src/app/ceo/(app)/layout.tsx
import { AppShell, type NavItem } from "@/components/shell";
import { DataAsOf } from "@/components/ui";

const nav: NavItem[] = [
  { href: "/ceo", label: "Overview", icon: "overview", exact: true },
  { href: "/ceo/finance", label: "Finance", icon: "finance", section: "Company" },
  { href: "/ceo/alerts", label: "Alerts", icon: "alerts", section: "Tools", badge: 3 },
];
<AppShell portal="ceo" nav={nav} user={{ name: user.name, role: "Chief Executive" }}
  dataAsOf={<DataAsOf asOf={asOf} syncedAt={lastSyncIso} />}
  topBarActions={/* optional, e.g. a "Sales view" ButtonLink */}>
  {children}
</AppShell>
```

| Prop | Type | Notes |
|---|---|---|
| `portal` | `"ceo" \| "sales"` | CEO = deep green executive rail with gold; Sales = ivory rail with amber |
| `nav` | `NavItem[]` | `{ href, label, icon: NavIconName, section?, badge?, exact? }` |
| `user` | `{ name, role, email? }` | shown in the rail footer with avatar initials |
| `dataAsOf` | `ReactNode` | top-bar slot; use `<DataAsOf/>` |
| `topBarActions` | `ReactNode` | extra top-bar controls. To hide on mobile wrap in `<span className="hidden md:block">` (don't put `hidden` on a Button itself; its `inline-flex` wins) |
| `logoutAction` | `string` | default `/api/auth/logout`; shell renders `<form method="post" action=...>` |

`NavIconName` values: `overview finance wallet cash invoices erp inventory crm pipeline accounts contacts targets
marketing teams payroll chat messages alerts audit users security export trend chartLine chartBar settings`
(see `shell/icons.ts`; ask Design to add more).

### `AuthCard` (server)
Full-page sign-in layout. Same structure for both doors; the CEO door has the green executive panel,
the Sales door a warm sand/amber panel. Adds "All doors" back link, theme toggle, and a "Wrong door?" cross-link.

```tsx
<AuthCard variant="ceo" title="Executive sign-in" subtitle="For the Chief Executive's office only."
  footer="Trouble signing in? Contact the CEO's office.">
  <form action="/api/auth/login" method="post" className="space-y-4">
    {error ? <Callout tone="danger">Incorrect email or password.</Callout> : null}
    <Field label="Work email" htmlFor="email"><Input id="email" name="email" type="email" autoComplete="username" leadingIcon={<Mail />} required /></Field>
    <Field label="Password" htmlFor="password"><PasswordInput id="password" name="password" autoComplete="current-password" required /></Field>
    <Button type="submit" size="lg" className="w-full" variant="primary">Sign in</Button>  {/* Sales: variant="accent" */}
  </form>
</AuthCard>
```
Props: `variant: "ceo" | "sales"`, `title`, `subtitle?`, `children` (the form), `footer?`.
See `/design/auth?variant=ceo` for the reference composition.

Also: `Logo` (`sublabel?`, `tone?: "default" | "inverse"`), `LogoMark`, `PalmFrond`, `Rings` (decorative).

---

## UI components (`@/components/ui`)

Server-safe unless marked (client). All accept `className`.

| Component | Props (main) | Notes |
|---|---|---|
| `Button` | `variant: primary\|accent\|secondary\|outline\|ghost\|danger`, `size: sm\|md\|lg\|icon`, `loading`, `leadingIcon`, `trailingIcon`, + button attrs | `type="button"` by default |
| `ButtonLink` | same + next/link props (`href`) | default variant `secondary` |
| `Card` | `tone: default\|flat\|sunken`, `padded` | `<section>` |
| `CardHeader` | `title`, `subtitle?`, `action?`, `icon?` | padding matches Card |
| `CardBody`, `CardFooter` | children | |
| `StatTile` | `label`, `value: string\|number\|null`, `format?: ValueFormat`, `delta?: {value, label, goodWhen?: "up"\|"down", kind?: "percent"\|"points"}`, `sparkline?`, `icon?`, `hint?`, `href?`, `hero?` | `delta.value` is a ratio (`computeDelta(cur, prev)`); null shows "n/a". Overdue/costs: `goodWhen: "down"` |
| `DeltaPill` | `delta` | the pill alone (e.g. in tables) |
| `Badge` | `tone: neutral\|brand\|accent\|success\|warning\|danger\|info`, `dot?`, `icon?`, `size: sm\|md` | |
| `StatusBadge` | `status: good\|warning\|serious\|critical\|info`, children | icon + label |
| `Table` (client) | see below | |
| `Tabs` (client) | `tabs: {id, label, content, badge?}[]`, `defaultTab?`, `variant: underline\|pill` | in-page state |
| `TabLinks` (client) | `items: {href, label, prefix?}[]`, `variant` | route tabs (active by pathname) |
| `Select` | `options: {value,label,disabled?}[]`, `placeholder?` (adds `""` option), `size: sm\|md`, `invalid?`, + select attrs | native, works in `<form method="get">` |
| `UrlSelect` (client) | `param`, `options`, `label` (aria), `placeholder?`, `size?` | writes `?param=` to the URL, removes `page` |
| `Input` | `leadingIcon?`, `invalid?`, + input attrs | |
| `PasswordInput` (client) | `invalid?`, + input attrs | show/hide toggle |
| `Textarea` | textarea attrs | |
| `Field` | `label?`, `htmlFor?`, `hint?`, `error?`, children | error replaces hint, `role=alert` |
| `DateRangePicker` (client) | `asOf` (required), `defaultPreset?` (`"ytd"`), `presets?`, `allowCustom?`, `onChange?`, `value?` | URL mode by default: writes `?range=7d\|30d\|90d\|mtd\|qtd\|ytd\|12m\|lastMonth\|lastYear\|all\|custom&from&to` |
| `Skeleton`, `StatTileSkeleton`, `ChartSkeleton({height})`, `TableSkeleton({rows})` | | first load only |
| `EmptyState` | `title`, `description?`, `icon?`, `action?`, `size: default\|compact` | |
| `Dialog` (client) | `open`, `onClose`, `title`, `description?`, `children?`, `footer?`, `size: sm\|md\|lg` | native `<dialog>` |
| `ToastProvider` / `useToast()` (client) | `toast({ title, description?, tone?: info\|success\|warning\|danger, duration? })` | provider already in root layout |
| `PageHeader` | `title`, `eyebrow?`, `description?`, `actions?` | title in Fraunces |
| `SectionHeader` | `title`, `description?`, `actions?` | |
| `KpiGrid` | `cols?: 2\|3\|4\|5` | |
| `ChartGrid` | `layout?: "1"\|"2"\|"3"\|"2-1"\|"1-2"` | |
| `Stack` | `gap?: sm\|md\|lg` | |
| `FilterBar` | children | `role=group` |
| `Meter` | `value` (ratio of target), `label?`, `valueLabel?`, `tone: auto\|brand`, `thresholds?` (`{good:1, warn:0.8}`), `size` | sales vs target |
| `Callout` | `tone: info\|success\|warning\|danger`, `title?`, children, `action?` | alerts, notices |
| `Avatar` | `name`, `size` | initials |
| `DataAsOf` | `asOf` ("YYYY-MM-DD"), `syncedAt?` (ISO) | top-bar badge |
| `ThemeToggle` (client) | | |

### Table
```tsx
<Table
  caption="Overdue invoices"                     // required (sr-only unless captionVisible)
  columns={[
    { key: "number", header: "Invoice", strong: true },
    { key: "customer", header: "Customer", hideBelow: "md" },
    { key: "status", header: "Status" },
    { key: "due", header: "Due", format: "date" },
    { key: "amount", header: "Amount", format: "aed" },     // numeric formats right-align + tabular figures
  ]}
  rows={rows.map((r) => ({ id: r.id, ...r, display: { status: <StatusBadge status="critical">Overdue</StatusBadge> } }))}
  initialSort={{ key: "amount", dir: "desc" }}
  totals={{ amount: exactTotal }}                 // pinned footer; first column shows "Total"
  maxHeight={480}                                  // sticky header scroll area
  empty={{ title: "Nothing overdue", description: "All invoices are within terms." }}
/>
```
`TableColumn`: `key, header, format?, align?, sortable? (default true), width?, hideBelow?: sm|md|lg, strong?`.
`TableRow`: `{ id: string; display?: Record<string, ReactNode>; [key]: unknown }`; sorting uses the raw value,
`display` renders custom cells (server JSX is fine). Client callers may use `renderCell(row, col)`.
Empty values sort last and render as "–". Totals must be computed from records by the caller.

### Formatters (`format.ts`, pure)

| Function | Example |
|---|---|
| `formatAED(n)` | `AED 1,234,568` (whole dirhams) |
| `formatAEDExact(n)` | `AED 1,234,567.80` |
| `formatAEDCompact(n)` | `AED 1.2M`, `AED 845K` |
| `formatNumber(n, decimals=0)` | `98,765` |
| `formatCompact(n)` | `12.3K`, `1.2M`, `2.5B` |
| `formatPercent(ratio, d=1)` | `0.1234` → `12.3%` |
| `formatDelta(ratio)` | `+5.2%`, `−10%` |
| `formatPoints(ratioDiff)` | `+2.1 pp` |
| `computeDelta(cur, prev)` | ratio or `null` when prev is 0/missing |
| `formatDate("2026-11-26")` | `26 Nov 2026` (date-only strings never shift timezone) |
| `formatDateShort`, `formatMonth("2026-11")`, `formatMonthShort(d, withYear?)` | `26 Nov`, `Nov 2026`, `Nov` / `Nov ’26` |
| `formatDateTime(iso)` | `26 Nov 2026, 14:05` in Asia/Dubai |
| `formatDateRange(from, to)`, `daysBetween(a, b)`, `toDate(x)` | |
| `formatValue(v, token)` | token dispatcher |

Missing values (null/undefined/NaN) render as `–`. Negative numbers use a true minus `−`.

`ValueFormat` tokens: `aed aedCompact aedExact number number1 compact percent delta date dateShort month monthShort datetime text`.

### Date ranges (`date-range.ts`, pure, server + client)
- `resolveDateRange(preset, asOf, custom?) → { preset, from: string|null, to }` (inclusive; "all" has `from: null`).
- `dateRangeFromSearchParams(searchParams, asOf, fallback="ytd")`: use in server pages so they read the same
  range the picker wrote.
- `previousPeriod(range) → { from, to } | null`: equally long period before, for "vs previous period" deltas.
- `DATE_RANGE_PRESETS`: labels.

---

## Charts (`@/components/charts`, all client)

All charts: themed by CSS variables (switch with the theme), hairline grid, clean ticks from 0, 2px lines,
max-24px bars with 4px rounded data ends, a hover tooltip that lists every series (value first), a legend when
there are 2+ series, and a visually hidden data table (`ariaLabel` is required and becomes its caption).
Data must be plain serialisable rows.

`SeriesSpec = { key, label, slot?: 1..8, color? }`. Set `slot` per entity so colours stay stable across filters.
`MUTED` is for "Other" / comparisons.

| Component | Props |
|---|---|
| `LineChart` | `data`, `xKey`, `series`, `valueFormat?` (`number`), `xFormat?` (`monthShort`), `xTooltipFormat?`, `height?` (280), `legend?`, `endLabel?` (default for single series), `reference?: {value, label}` (target line, same unit), `ariaLabel` |
| `AreaChart` | same + `stacked?` (parts of a whole only) |
| `BarChart` | `data`, `categoryKey`, `categoryFormat?`, `series`, `valueFormat?`, `orientation?: "columns" \| "bars"` (bars = horizontal, ranked lists), `stacked?`, `showValues?` (default on for bars, single series), `height?` (auto for bars), `categoryWidth?` (140), `legend?`, `ariaLabel` |
| `DonutChart` | `data: {name, value, slot?}[]`, `valueFormat?`, `centerLabel?` ("Total"), `centerValue?`, `maxSegments?` (6, rest → "Other"), `size?` (200), `legendPosition?: side \| bottom`, `ariaLabel` |
| `FunnelChart` | `stages: {name, count, amount?}[]`, `amountFormat?` (`aedCompact`), `measure?: count \| amount`, `showConversion?` (true; turn off if stages are not cumulative), `ariaLabel` |
| `Sparkline` | `data: (number\|null)[]` (~12 points, oldest first), `ariaLabel`, `color?`, `height?` (40); put it in `StatTile.sparkline` |
| `ChartCard` | `title`, `subtitle?`, `action?`, `children` (the chart), `table?: {columns, rows, totals?}` (adds a Chart/Table toggle, recommended for money charts), `pending?`, `footer?` |
| `ChartLegend` | `items: {label, color, shape?, value?}[]` |

Form guide: one headline number → `StatTile`, not a chart. Trend over time → `LineChart` (2-4 series) or
`AreaChart` (one series). Ranking → `BarChart orientation="bars"`. Composition over time → stacked `BarChart`.
Part-to-whole (<= 6) → `DonutChart`. Deal stages → `FunnelChart`. Two measures with different units → two charts.
