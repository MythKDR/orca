// CI release builds substitute build identity; contributor builds use null.
// No runtime env fallback: shell exports must not change build identity.
declare const ORCA_BUILD_IDENTITY: 'stable' | 'rc' | null

// CI supplies the diagnostics token endpoint; null disables upload in contributor builds.
// ORCA_DIAGNOSTICS_TOKEN_URL overrides it for developers testing packaged builds against staging.
declare const ORCA_DIAGNOSTICS_TOKEN_URL: string | null

// Full commit the build was made from (`git rev-parse HEAD`); official skill installs pin to it.
declare const ORCA_BUILD_COMMIT: string
