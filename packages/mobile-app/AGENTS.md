# AGENTS.md — `@cadmus/mobile-app` Rules

Whenever reading, modifying, or adding code under `packages/mobile-app/**` (the member PWA served at `/app`), you MUST maintain native-feeling mobile PWA UX and follow these non-negotiable invariants:

1. **Strict Contract Import Boundary**:
   - Import only `@cadmus/contract/types`, `@cadmus/contract/routes`, `@cadmus/contract/tools`, and `@cadmus/contract/client`.
   - Never import `@cadmus/worker`, `@cadmus/daemon`, `@cadmus/contract/schemas`, or generated OpenAPI/AsyncAPI JSON files.

2. **No Browser Leaks (Pull-to-Refresh, Overscroll, Long-Press Menus)**:
   - Keep `overscroll-behavior: none; overflow: hidden;` on `html, body, #root` so swiping down never triggers browser pull-to-refresh or rubber-band page bounces.
   - Put `.scroll-pane` (`overscroll-behavior-y: contain`) on every internal scrollable list, stream, and sheet so scrolling never chains to the background view.
   - Keep `-webkit-touch-callout: none; user-select: none; -webkit-tap-highlight-color: transparent; touch-action: manipulation;` on app chrome, and keep `useMobileViewportGuards()` mounted in `AppShell` to suppress browser `contextmenu` on non-selectable chrome.
   - Re-enable text selection (`user-select: text; -webkit-touch-callout: default;`) ONLY where users read, copy, or type: `.cadmus-md`, `input`, `textarea`, `[contenteditable="true"]`, and `.select-text`.

3. **Viewport, Safe Areas & Virtual Keyboard**:
   - Keep `<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover, interactive-widget=resizes-content" />` in `index.html`. Never re-add `maximum-scale=1` (it breaks accessibility pinch-zoom on Android).
   - Use `h-[var(--vvh,100dvh)]` on the root shell so iOS Safari shrinks the layout above the soft keyboard instead of pushing headers off-screen (skipping `--vvh` updates when `visualViewport.scale > 1.01` to preserve pinch-zoom).
   - Declare `color-scheme: dark;` on `[data-theme="dark"]` and `color-scheme: light;` on `[data-theme="light"]` / `[data-theme="sepia"]` so iOS/Android match the native keyboard to the active theme.
   - Use at least `16px` font size on mobile inputs and textareas (`text-base md:text-[15px]`) to prevent iOS Safari auto-zoom on focus, and always pair `outline-none` with a visible `focus-visible:` or `focus-within:` ring.
   - Pad top, bottom, left, and right edges with `env(safe-area-inset-*)` so UI never collides with the iOS Dynamic Island, status bar, or home indicator — and avoid double-padding when `UpdateBanner` / `OfflineBar` is visible or inside `<BottomSheet>`.
   - Never ship DEV-only spacing (such as `PrototypeDock` clearance) into production layouts; gate DEV-only offsets behind `import.meta.env.DEV`.

4. **Touch Ergonomics, Sheets & Gestures**:
   - Every interactive control (buttons, close icons, clear buttons, retry/reload actions) must be at least `44×44px` (`size-11` / `min-h-11` / `.tap-row`).
   - Provide tactile `:active` press feedback on buttons and list rows; never rely on `:hover`-only states or desktop `title` tooltips.
   - Use the shared [`BottomSheet`](src/components/BottomSheet.tsx) for mobile bottom sheets so they consistently support drag-to-dismiss, `role="dialog" aria-modal="true"`, modal focus trapping & restoration, Escape key, safe-area bottom padding, and Android hardware Back button dismissal.

5. **Chat Stream & Composer Ergonomics**:
   - Keep stick-to-bottom scrolling (`useStreamScroll`) and immediate working/optimistic feedback (`WorkingStatus`).
   - Gate `Enter`-to-send to fine pointers (`(pointer: fine)`) via `shouldSubmitOnEnter` and always guard against IME composition (`isComposing || keyCode === 229`) so touch keyboards insert newlines on Return and tap Send to submit.
   - Keep wide markdown code blocks and tables contained (`min-width: 0; max-width: 100%; overscroll-behavior-x: contain;`, with `overflow-wrap: normal` on `.cadmus-md-table`) so horizontal swipes never overflow the viewport or break table headers mid-word.

6. **Accessibility & Motion**:
   - Respect `@media (prefers-reduced-motion: reduce)` for CSS animations.
   - Give every icon-only button an `aria-label` and hide decorative icons with `aria-hidden`.

7. **Verification**:
   - After any change under `packages/mobile-app/**`, run:
     ```bash
     bun run --cwd packages/mobile-app test
     bun run --cwd packages/mobile-app typecheck
     bun run --cwd packages/mobile-app build
     bun run boundaries
     bun run lint
     ```
