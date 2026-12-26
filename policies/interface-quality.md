# Interface quality — global design and review baseline

**Scope:** All user-facing interfaces designed, adapted, reviewed, or packaged by agents coordinated through AgentOps, including websites, nsites, Web2App/Android apps, previews, tools, and plugin UIs.

**Authority:** User-directed cross-project standard (2026-10-28). This document is a review/acceptance baseline, **not** authorization to implement, redesign, deploy, or change an app. Project-specific design decisions remain with the user and that project's canonical source. Explicit corrections override an earlier assistant design.

## Core principle

**Content gets the space; interface chrome must earn its space.** Favor a compact, content-first, responsive interface without sacrificing legibility, touch accessibility, keyboard access, or discoverability. This does **not** mandate minimalism, a particular color palette, framework, component library, or template.

## BreBre personal UI palette — required acceptance rule (November 16, 2026)

**This is an existing owner decision, not an assistant-generated house style.** For Bre's personal interfaces, nsites, apps, prototypes and tools, use the exact [BreBre Colors — UI Standards Palette v0](brebre-colors.json), unless Bre expressly changes the palette for the specific project. A choice of another project's palette is not a general exception.

- **Approved design tokens:** black `#000000`, deeppink `#FF1493`, light pink `#FFB6D9`, white `#FFFFFF`, gray 100 `#B8B8B8`, gray 900 `#111111`, gray 850 `#1A1A1A`, silver `#C0C0C0`, gray 600 `#5E5E5E`, dark pink 2 `#9A0957`, dark pink 3 `#5B0633`, dark pink 1 `#CD0D72`.
- **Zero purple in interface chrome.** Never introduce purple, plum, violet, lavender, indigo, or blue-tinted/slate dark surfaces as substitutes for neutral grays. This includes CSS variables, component-library defaults, cards, dialogs, headers, backgrounds, borders, icons, gradients, shadows, SVG UI icons, and opacity/overlay combinations. A neutral must be truly neutral; a very dark purple is still purple.
- **Do not turn every UI into this palette.** The rule is scoped to Bre's personal interfaces. Preserve explicitly authorized project-specific themes, and do not recolor original artwork, user-supplied media, game illustrations, or third-party websites merely because their pixels differ. Distinguish *UI chrome* from authored content; document any excluded asset or project-specific exception.
- **Use the existing decision before generating.** Read this policy and the exact token file before choosing any theme or default library. Reject an assistant-generated palette when it conflicts with these tokens; do not ask Bre to re-specify them.
- **Fail the source gate before delivery:** use `python3 scripts/check_ui_palette.py /path/to/UI/src /path/to/UI/index.html` (pass only paths that actually exist; a different UI root is fine). The checker rejects off-token literal hex, RGB/HSL, unsupported color functions, named CSS colors, framework palette classes and Android/Compose constants. Exit 0 means source literals checked without flagged violations; exit 1 means violation; exit 2 means no scan or error. Explicitly exclude original artwork only with recorded justification; do not silently exclude UI code.
- **Require a rendered acceptance check too.** Literal scanning cannot prove runtime color fidelity: theme inheritance, CSS variables from external libraries, dynamic styles, alpha blending, embedded art and browser chrome can change actual pixels. Inspect representative phone-sized rendered pages and interactions, especially dark surfaces, before claiming compliance. Record exact source revision, scanned paths, exclusions, test output and screenshot/runtime status. A skipped or unavailable check is **unverified**, not a pass.
- **Keep the output editable on a phone.** Do not bury theme values inside a giant minified single-file application by default. Prefer small token/theme files and responsive source organization; verify mobile editing/use where possible. This rule does not itself authorize rewriting an existing app.

## Before designing or changing a UI

1. **Recover the actual design target.** Inspect supplied screenshots, existing source, working designs, chosen templates, project canon, and user corrections. Do not invent arbitrary themes, template categories, generic hero pages, palettes, or controls and then treat them as established requirements.
2. **Discover before building.** Review appropriate existing patterns, components, and templates. When the task is to explore templates or brainstorm, do not jump to a shell, sample app, or implementation without authorization.
3. **Confirm the actual runtime.** Derive device, browser/WebView, input methods, signer/authentication APIs, storage, permissions, and supported integrations from evidence. Do not assume browser extensions, native bridges, external credentials, or services are available. Show unsupported actions as unavailable or explain the real blocker.
4. **Protect site identity.** Shared navigation, account, settings, or publishing infrastructure must not force every hosted site to use a global aesthetic. Separate functional shell, site content, and optional visual theme.

## Layout and interaction requirements

- **Choose the appropriate navigation surface.** A whole website, editable preview, game, long form, or multistep publish flow normally belongs in a real screen/page, not a giant modal. Modal dialogs are for brief, focused interruptions; consider a page first.
- **Avoid duplicated chrome and nested containers.** One relevant global header/navigation surface is sufficient. Do not render a second copy of the shell in a template preview. Avoid cards inside cards inside dialogs and cumulative padding from multiple ancestors.
- **Preserve usable content area.** Size containers to content, respect available viewport/safe areas, and allow the primary content region to use the remaining space. Use responsive Grid/Flexbox, relative/intrinsic sizing, and layout-specific breakpoints rather than arbitrary large fixed heights.
- **Make scrolling predictable.** Prefer one primary page scroll region; introduce nested scrolling only when intrinsically necessary and test it with touch, keyboard, Android Back, and resized text. Never trap important controls below an inaccessible fold.
- **Show relevant actions and statuses.** For example, logged-out interfaces should not show a misleading Disconnect action. Errors appear close to failed actions. Avoid permanent verbose instructions, duplicate account descriptions, fake progress, and decorative controls that do nothing. Keep help discoverable rather than monopolizing the task surface.
- **Use a consistent spacing/typographic system.** As a *starting recommendation*, consider a 4/8/12/16/24/32 CSS-pixel spacing scale, roughly 12–16 px mobile margins and 16 px body text. These are design tokens and review defaults, **not WCAG normative numbers or fixed limits**. Reduce redundant wrappers before shrinking readable text or hit areas.
- **Aesthetic choices are project-specific.** Do not substitute a generic gradient, purple tech dashboard, or any other house style for user-chosen designs. Shared components should be themeable without changing behavior.


## Default layout and navigation architecture

When a project has not established a different information architecture, use these defaults. They describe **roles**, not mandatory chrome: include only the layers the product actually needs.

- **Content-first main area.** The primary task, media, document, game, or active site gets the largest usable region. Prefer continuous content flow, flat lists, typography, alignment, spacing, and subtle dividers over card grids and nested surfaces.
- **Cards are exceptions.** Use a card or panel when an item is genuinely a distinct interactive object, preview, dashboard module, or grouping that benefits from separation. Ordinary rows, files, tracks, logs, messages, settings, and navigation destinations normally remain flat.
- **Bottom navigation = broad domains.** Use persistent bottom navigation only for a small set of top-level product/ecosystem areas. It answers “what broad part of the system am I in?” Do not use it as the launcher for every app or site.
- **Sidebar/drawer = launcher + secondary controls.** In a shell or wrapper that hosts multiple apps, sites, tools, or experiences, put those destinations in a sidebar on wide screens and a drawer/revealable equivalent on small screens. The same surface may hold filters, metadata, settings, advanced controls, and other minutiae that should not compete with the main task.
- **Top tabs = major pages inside the active context.** Tabs divide the currently active app/site/project/domain into its principal related sections. They do not duplicate ecosystem domains or unrelated apps.
- **Main content = the actual thing the user came to do.** Navigation furniture must not receive more visual weight or space than the task itself.
- **Fullscreen/immersive = content takeover.** Games, media, artwork, long-form reading, and focused creative experiences may temporarily remove most shell chrome. Preserve a reliable Back/exit path and state recovery.
- **Responsive changes preserve meaning.** A sidebar may collapse to a drawer and other controls may move, but their information-architecture role stays the same across phone, tablet, desktop, browser, and WebView layouts.

A useful shell model is:

```text
SHELL
├── bottom navigation: broad domains
├── sidebar/drawer: apps, sites, tools, minutiae
└── active content
    ├── top tabs: major pages in the active context
    └── main area: the actual experience
```

Do not add every layer by default. A simple app may need only tabs plus content; a game may need only fullscreen content plus an exit control.

## Accessibility and platform checks

Target **WCAG 2.2 AA** where applicable and use the target platform's current accessibility guidance. At minimum:

- Verify reflow with a 320 CSS-pixel-wide viewport (except content that genuinely requires two-dimensional presentation); inspect 200% text enlargement and browser zoom without clipped or unreachable actions.
- Respect pointer-target requirements of WCAG 2.2 SC 2.5.8 (24 × 24 CSS px minimum *with its listed exceptions*). On Android, target approximately 48 dp touch regions as a platform design recommendation rather than pretending the two units/standards are equivalent.
- Preserve visible keyboard focus, meaningful control labels, logical reading/focus order, usable screen-reader semantics, contrast, and reduced-motion preferences.
- Check phone portrait, phone landscape, browser resize, software keyboard, and Android system/status/navigation-bar safe areas where applicable. Don't disable zoom to conceal layout failures.
- For dialogs, verify focus management and dismissal; for full-screen workflows, verify Back navigation and recovery without losing state.

## Evidence and review gate

Before describing UI work as complete, record **which exact source revision and environment** were tested, plus actual screenshots or observable results as available. Distinguish source review, browser preview, packaged build, installed Android test, and verified live publication.

For a substantial UI change, the review should check:
1. Content remains reachable at 320 CSS px and enlarged text; no unnecessary horizontal overflow, oversized modal, nested scrolling trap, or duplicated header.
2. Main interactions, loading/empty/error states, navigation and return paths work on the intended device/runtime.
3. Theme/visual decisions match the authorized references; for Bre's personal interfaces, report the source palette gate and rendered zero-purple check. Controls are relevant and genuinely operational; dependencies are supported.
4. Report deficiencies, untested platforms, and unmet criteria; do not issue a green completion claim from a screenshot or static test alone.

This is an **agent operating and review standard**, not a command to retrofit every existing project or reopen rejected work. Apply to new authorized UI tasks and selected reviews, and keep changes confined to the canonical project owner.

## Standards and provenance

- [WCAG 2.2](https://www.w3.org/TR/WCAG22/) — especially Reflow (1.4.10), Target Size (Minimum) (2.5.8), Resize Text (1.4.4), and Focus Visible (2.4.7).
- [W3C WAI-ARIA Dialog (Modal) Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) — focus and interaction.
- [U.S. Web Design System: Modal](https://designsystem.digital.gov/components/modal/) — consider less disruptive alternatives and avoid complex modal content.
- [U.S. Web Design System: Spacing Units](https://designsystem.digital.gov/design-tokens/spacing-units/) — tokenized spacing.
- Existing project-specific precedent: `br3avery-maker/Pretend-Internet/DEVELOPMENT.md` and `docs/existing-standards-review.md`, both drafts; not retroactively promoted to global authority in their entirety.

**Triggering evidence:** User-supplied Android screenshots (2026-10-28) of a BreBre nsite template preview nested inside a giant modal with duplicate navigation, and an oversized login dialog showing an irrelevant Disconnect button and a missing desktop-only NIP-07 signer. These are user-observed defects; no Android fix or release is claimed.
