# SafeAI usage dashboard

Read [SPEC.md](SPEC.md) before implementing or reviewing a change. Agree on material changes to the product contract, update the spec, then change code and verify its acceptance criteria. Use the supplied JSON as the source for dataset findings. Treat pasted examples as context.

## Development

- Keep the API and dashboard on the same data rules. Keep aggregation and validation in pure functions so they can be tested directly.
- Preserve missing telemetry and observed outliers. Explain any discarded or normalized rows in the recruiter README.
- Use semantic markup, visible focus, text alongside status colors, and reduced-motion alternatives. Check the core workflow with a keyboard and at narrow and wide viewports.
- Comment where a data rule or implementation constraint would be hard to infer. Keep recruiter documentation focused on running the app, metric definitions, review evidence and the next change.
- Write concise responses. Apply the project-local Caveman skill to chat when available, while preserving clarity in documentation and accessibility copy.

## AI-assisted workflow

Use the project-local Grill Me skill for spec decisions, Impeccable for design direction and critique, and Playwright CLI for browser verification. Record actual skill use and verification outcomes. Commit the spec and design direction with the implementation history. Review tracked files before public publication.
