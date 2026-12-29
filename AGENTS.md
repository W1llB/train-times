<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project-specific Next.js notes

- This project uses Next.js 16.5.3 with the App Router. For framework behavior, use the version-matched docs shipped at `node_modules/next/dist/docs/`; start with `llms.txt` to find the relevant page. Do not rely on remembered APIs when the installed docs differ.
- Next.js 16 no longer runs linting as part of `next build`, and `next lint` has been removed. Run `npm run lint` separately when linting is requested; use `npm run build` for a production build.
- Next.js 16 renamed the Middleware file convention to Proxy (`proxy.ts` / `proxy.js`). Follow the bundled migration and API docs before adding or changing request interception.
- `next dev` uses Turbopack by default. Check the CLI output and the installed docs if a project config or workflow changes that behavior.
