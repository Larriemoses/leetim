# Leetim Meeting Companion 0.2.2

Meeting Companion 0.2.2 fixes cross-track echo duplication.

When computer audio is also heard by the microphone, Leetim now compares the
timing and words from both tracks. A near-identical microphone echo is removed
and the cleaner system-audio turn is retained. Genuinely different speech that
overlaps remains visible as an interruption.

This prevents one played recording from being printed twice as both `You` and
`Meeting audio`.

The release remains a source prerelease. Public macOS binaries will follow
Developer ID signing and notarization.
