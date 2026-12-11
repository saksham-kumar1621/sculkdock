## Summary

<!-- Explain what this pull request changes and why. Reference any related issue (`Closes #123`). -->

## Type of Change

- [ ] Bug fix (non-breaking change addressing an issue)
- [ ] New feature or enhancement
- [ ] Documentation or repository infrastructure update
- [ ] Performance, security, or build improvement

## Verification Checklist

- [ ] Ran `npx tsc --noEmit` with zero errors
- [ ] Ran `npx tsc --noEmit --target es2022 --module esnext --moduleResolution bundler --esModuleInterop --skipLibCheck electron/main.ts electron/preload.ts` with zero errors
- [ ] Ran `npm run build` successfully
- [ ] Preserved safety guarantees (never modifies `saves/`, respects `pathSafety.ts` root boundaries, maintains `contextIsolation: true` and `sandbox: true`)
- [ ] Updated relevant docs (`README.md`, `CHANGELOG.md`, `docs/`) if user-facing behavior changed

## Screenshots / Test Output

<!-- Attach screenshots for UI changes or paste relevant test/build command results. -->
