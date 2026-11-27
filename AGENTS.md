# 仓库协作与 Git 维护规则

1. **修改必须用 Git 维护**
   - 完成任何功能、界面或配置修改并通过验证后，主动检查 `git status` 与 `git diff`，将有效改动提交到 Git，避免长期堆积未提交变更。
   - 提交前排查构建产物与本地私有文件，严禁提交 `.env.local`、本地台账及 `next build` 自动改写的 `next-env.d.ts`（可用 `git checkout -- next-env.d.ts` 还原）。
   - 除非用户明确要求，否则不要自动执行 `git push` 或强制改写既有提交历史。

2. **提交信息规范**
   - 严格遵循 [docs/contributing/commit-convention.md](docs/contributing/commit-convention.md) 的格式：`<type>(<scope>): <中文主题>`。
   - 仅使用约定的 `type`（`feat` / `fix` / `refactor` / `perf` / `docs` / `test` / `chore`）与 `scope`（`engine` / `ai` / `ui` / `api` / `deploy` / `deps` / `docs` / `repo`）。
   - 涉及不同模块或性质的修改，按职责拆分为清晰、独立的多个 commit。

3. **提交前验证**
   - 每次提交前运行 `npm run typecheck && npm test`（必要时运行 `npm run build`），确认类型检查与全部回归测试（含命名检查与表单一致性校验）通过后再提交。
