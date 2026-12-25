# 06 — Remaining Limitations & Honest Notes

1. **No Live Screenshot Capture Performed Overnight:**
   - Code-level UX changes compiled and passed all TypeScript and Rust checks, but unattended GUI screenshots across `1024×720`, `1280×720`, `1366×768`, `1440×900`, `1600×900`, `1920×1080`, and Windows DPI `100%/125%/150%` were not captured. Please visually inspect each tab on your laptop next session.
2. **Release Binary Not Rebuilt:**
   - Existing installer artifacts in `release/` remain from before the UX overhaul & P0/P1/P2/Splash updates. Version remains `1.2.3` as instructed (no commit, no push, no publish, no version bump).
3. **Partial Screens Still Lightly Technical:**
   - `QuickPresets.tsx`, `SkinLibraryView.tsx`, `ModDetailDrawer.tsx`, `RuntimeSetupPanel.tsx`, `ModCard.tsx`, and `ModGrid.tsx` were preserved intact for safety and could receive a lighter second copy-simplification pass later (e.g., adding searchable Settings, making `LocalServerView` World/More tabs collapsible inside a 3-step wizard, and showing an in-app Java missing check directly on the Home Play button once wired to `runtime` state).
4. **Browser Fallback vs Desktop App:**
   - In non-desktop browser mode, `navigator.deviceMemory` provides only an approximate RAM estimate, which is now explicitly labeled as an approximation in `OnboardingModal.tsx`.
5. **Security Accuracy:**
   - File integrity hashing (SHA-512/SHA-1) detects corruption/tampering relative to upstream hashes; it is never described as guaranteeing malware-free mods.
   - Offline mode (`online-mode=false`) disables Microsoft identity verification; warnings remain visible in Basic View.
   - Public tunnels (`pinggy` / `bore`) carry no blanket guarantee of end-to-end privacy against third-party relays.
6. **Untouched User Files:**
   - `Video Editing/` and `C:\Users\Asus\SculkDock-LocalServer\` were left untouched.
