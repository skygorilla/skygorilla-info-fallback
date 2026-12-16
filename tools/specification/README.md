# Pinned specification authority

The locally vendored JSON checkers are the registered host-portable-qualification-v3 files from skygorilla/engineering-policy commit d0545fdba6ee39709eb29d2af9d44938d3a89994. No mutable policy fetch during build.

- policy/engineering-specification.v1.json: Git blob d1115e883d1a451deb3fd95b3c08807596cc4094
- tools/verify-specification.mjs: Git blob 8690072d88539913898b2f35e43e6f47612e979a
- tools/verify-capability-tests.mjs: Git blob c7d5bad3d23f8dda6e4c0984a96699796d9e1178

The structural check does not authorize release. The capability verifier requires explicit test bindings. Preserve the native tests, build and public-only artifact boundary. No new hosting or publication authority.
