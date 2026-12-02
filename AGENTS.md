# 仓库协作与 Git 维护规则

1. **Git 维护与按需提交**
   - 完成功能、界面或配置修改并通过验证后，**不要自动执行 `git commit`**，避免每次零碎修改都产生大量提交。
   - 仅在用户明确要求提交时，再检查 `git status` 与 `git diff`，将当前已验证的有效改动统一提交。
   - 提交前排查构建产物与本地私有文件，严禁提交 `.env.local`、本地台账及 `next build` 自动改写的 `next-env.d.ts`（可用 `git checkout -- next-env.d.ts` 还原）。
   - 除非用户明确要求，否则不要自动执行 `git push` 或强制改写既有提交历史。

2. **提交信息规范**
   - 严格遵循 [docs/contributing/commit-convention.md](docs/contributing/commit-convention.md) 的格式：`<type>(<scope>): <中文主题>`。
   - 仅使用约定的 `type`（`feat` / `fix` / `refactor` / `perf` / `docs` / `test` / `chore`）与 `scope`（`engine` / `ai` / `ui` / `api` / `deploy` / `deps` / `docs` / `repo`）。
   - 除非用户明确要求拆分，否则每次要求提交时默认只提交**一条**包含本次全部有效改动的 commit。

3. **提交前验证**
   - 每次提交前运行 `npm run typecheck && npm test`（必要时运行 `npm run build`），确认类型检查与全部回归测试（含命名检查与表单一致性校验）通过后再提交。

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
