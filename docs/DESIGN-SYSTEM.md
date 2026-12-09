# Design System

## Source of truth

The visual configuration comes from the approved shadcn/ui preset:

```
pnpm dlx shadcn@latest init --preset b2zAY8NLPO --template react-router --monorepo --pointer
```

The preset was resolved with `shadcn@4.23.1` (`init --preset b2zAY8NLPO --template vite --pointer --no-monorepo`) in a scratch project and ported to the Electron layout without a monorepo. What the preset defines:

| Setting       | Value                                                                                                     |
| ------------- | --------------------------------------------------------------------------------------------------------- |
| Style         | `base-luma` (shadcn v4 "base" library → `@base-ui/react`, not Radix)                                      |
| Base color    | `mist`                                                                                                    |
| CSS variables | yes, OKLCH tokens (see `src/renderer/src/styles/globals.css`)                                             |
| Radius        | `0.625rem` with sm/md/lg/xl/2xl…4xl derived scale                                                         |
| Fonts         | `Inter Variable` (sans), `Outfit Variable` (headings) — bundled from `@fontsource-variable/*`, no network |
| Menu style    | `menuColor: default-translucent`, `menuAccent: subtle`                                                    |
| Pointer       | `cursor: pointer` on enabled buttons                                                                      |
| Extras        | `tw-animate-css`, `shadcn/tailwind.css`, `cn` package for class merging                                   |

Token values in `globals.css` (`:root` and `.dark`) are copied verbatim from the preset output. Only the imports/aliases were adapted. **Do not retune colors manually**; re-run the preset and diff instead.

### Deviation: icons

The preset sets `iconLibrary: remixicon`. The specification requires **Lucide React** (listed in the stack and in the UI requirements), so `components.json` uses `"iconLibrary": "lucide"` and every component was generated with Lucide icons. This is the only intentional deviation from the preset.

### Deviation: solid menus (v1.13.0)

The preset's `menuColor: default-translucent` gave dropdown, context and select menus a 70 % popover background over a blur, which made items hard to read over busy content. At the user's request the menus in `dropdown-menu.tsx`, `context-menu.tsx` and `select.tsx` use the solid `bg-popover` token instead (`bg-popover/70` removed). Keep them solid when regenerating these components.

### Dialog layout (v1.13.0, v1.15.0)

`DialogContent` is capped at `100dvh - 2rem`. Dialogs, alert dialogs and drawers have a fixed `Header` (bottom border) and `Footer` (top border) running edge to edge, and only the `DialogBody` / `AlertDialogBody` / `SheetBody` between them scrolls. Put everything that is neither title nor actions inside the body; a `<form>` that is a direct child of `DialogContent` is laid out as a column automatically. Titles are `text-lg`. Descriptions (`text-xs`) go at the top of the body, not in the header, so the header holds only the title (and actions such as the close button); only an `sr-only` description may stay in the header. Deviation from the preset, which pads the whole popup and lets it scroll as one block.

### Date picker (v1.14.0)

Dates are picked with `DatePicker` (popover) or `DatePanel` (inline, inside menus) from `components/shared/date-picker.tsx`, built on the shadcn `calendar` and `popover`. Do not use `<input type="date">`. Dates shown to the user go through `useDateFormat()` / `useDatePattern()` so they follow Settings › General › Date format.

### Deviation: sidebar shortcut

The generated `sidebar.tsx` binds Ctrl/Cmd+B to toggle the sidebar and persists state in a cookie. Both were removed: Ctrl+B is reserved for **Bold** in the editor, and the state is persisted in `settings.json` (`appearance.sidebarCollapsed`).

## Components in use (`src/renderer/src/components/ui`)

alert-dialog, avatar, badge, breadcrumb, button, card, checkbox, command, context-menu, dialog, dropdown-menu, empty, field, input, input-group, item, kbd, label, popover, progress, resizable, scroll-area, select, separator, sheet, sidebar, skeleton, sonner (toaster), spinner, switch, table, tabs, textarea, toggle, toggle-group, tooltip.

Add more with `pnpm dlx shadcn@4.23.1 add <name>`; the CLI reads `components.json` and writes to the renderer alias `@/`.

### Base UI composition notes

- Use `render={<Component />}` instead of Radix's `asChild`: `<DropdownMenuTrigger render={<Button variant="ghost" />}>…`.
- `Select` takes `items` (array of `{ value, label }`) so `SelectValue` renders labels.
- `Tabs`, `Switch`, `Checkbox`, `Dialog` use `onValueChange` / `onCheckedChange` / `onOpenChange` with the value as the first argument.
- `ToggleGroup` values are arrays.
- `CommandDialog` does **not** wrap children in `Command`; always render `<Command>` inside it.

## Layout rules

- Window: frameless (`titleBarStyle: 'hidden'`) with discreet integrated window controls (`TitleBar`, 36 px) inside the top of the rounded content panel so the outer `primary` frame stays a uniform 12 px border on top, right, and bottom. The top strip (sidebar header + title bar) is a drag region; interactive controls use `.app-region-no-drag`. The sidebar toggle sits next to the logo, and the search box (`SearchButton`) is in every `PageShell` header.
- Shell & Sidebar: primary-colored outer frame (`bg-primary`) with `.app-shell-primary` scoped directly to the `variant="inset"` `collapsible="icon"` sidebar (preventing `--sidebar*` overrides from leaking into content pages), wrapping the rounded `bg-background` content panel (`SidebarInset`, `rounded-2xl`) with a uniform 12 px top/right/bottom primary border. Order: main navigation → favourite projects (logos on rounded white chips) → footer (Settings, Theme, Vault status, version).
- Pages use `PageShell`: title (Outfit, `text-xl`), optional description, actions on the right, optional toolbar row; content area scrolls independently of the header.
- Spacing scale: page padding `px-6 py-5`, card gap `gap-3`, row gap `gap-1.5/2`. No gradients, no decorative shadows beyond `shadow-xs`.
- Density setting (`compact`) scales Tailwind's `--spacing`; font-size setting changes the root font size (15/16/17 px).

## States

- Loading: `Skeleton` blocks matching the final layout.
- Empty: `EmptyState` (icon, title, description, optional action).
- Error: destructive-tinted inline notice with a Retry action, or `RouteError` for route-level failures.
- Confirmation: `AlertDialog` with destructive action for irreversible operations.
- Feedback: `sonner` toasts bottom-right.

## Theme

`appearance.theme` ∈ light | dark | system. The renderer toggles the `dark` class on `<html>` and `color-scheme`; the main process mirrors it to `nativeTheme.themeSource` and to the window frame colors (`THEME_FRAME_COLORS`, sRGB conversions of the preset's `--primary` / `--primary-foreground` for the primary-framed shell).

## Accessibility adjustment (Phase 7)

The only change to the approved preset tokens: light `--muted-foreground` goes from `oklch(0.56 0.021 213.5)` to `oklch(0.535 0.021 213.5)`, so 12 px muted text reaches the WCAG AA ratio (4.5:1) on `--muted` and `--sidebar` surfaces. Hue and chroma are unchanged.

## Logo and icon

- Sources: `docs/notely-icon.webp` (icon) and `docs/logo-light-mode.webp` / `docs/logo-dark-mode.webp` (logo for light and dark themes).
- App icon files are generated from the icon source: `build/icon.ico` (16, 20, 24, 32, 40, 48, 64, 128, 256 px), `build/icon.png` and `resources/icon.png` (512 px, used by the window and tray).
- Renderer copies (cropped, 96 px tall): `src/renderer/src/assets/logo-light.webp`, `logo-dark.webp` and `notely-icon.webp`. The sidebar header switches between them with the `dark:` variant and the collapsed-sidebar state.
