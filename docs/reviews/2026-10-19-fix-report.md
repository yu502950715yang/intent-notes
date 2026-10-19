# intent-notes 审查问题修复报告

- **对应审查报告**：[2026-10-19-intent-notes-skill-logic-review.md](2026-10-19-intent-notes-skill-logic-review.md)
- **基线**：`main` @ `fc45390`，修复前 `npm test` 240/240、`typecheck` exit 0
- **修复日期**：2026-10-19
- **结果**：审查报告中的 **19 条（P0×2、P1×7、P2×10）全部修复**；新增 19 条契约测试，`npm test` **259/259 通过**，`npm run typecheck` **exit 0**
- **方法**：每条先写失败测试（RED）→ 跑红确认 → 修复（GREEN）→ 全量回归；历史文档 `docs/superpowers/` 按既有约定未改

## 一、拍板口径（按推荐执行）

| 决策点 | 结论 |
|---|---|
| P1-3 完全取代的终态 | **归档 + 封印**；删除只保留给纯机械/小 UI 调整的旧篇 |
| P1-5「需求方向或范围」 | **补进** SKILL §一 与 README 的必须写清单 |
| P1-6 依赖增删 | **补进** §一「看着像机械、其实是契约决策」 |
| P1-7 迁移时 Risks / Acceptance criteria | Risks 保留为自由节或并入 Consequences；Acceptance criteria 删除，验收结果并入 Decision/Consequences |
| P1-1 hook 是否加门禁 3 | **不加**：hook 保持只改代码零开销，门禁 3 在写完笔记与会话开局时跑 |
| P2-3 空的自造分类目录 | **判红**，与「门禁拒绝闭集之外的目录」的文档一致 |

## 二、逐条修复

| 编号 | 改了什么 | 改动位置 | 钉住它的测试 |
|---|---|---|---|
| P0-1 | 删掉 `## Affected repositories` 段内的 HTML 注释与「落地后…」指令行；SKILL §五 明确「注释/说明行不落盘，锚点段内只允许锚点行」 | `templates/proposed.md`、`SKILL.md` | `四份模板填完占位后，锚点段必须能被门禁 3 完全解析` |
| P0-2 | 子仓库指针改 `../AGENTS.md` / `../.agents/notes/README.md`，补「按深度换算」说明 | `bootstrap-existing-project.md`、`README.md` | `子仓库 AGENT.md 指针的相对路径与直接子仓库深度一致` |
| P1-1 | 写完笔记必跑清单改为门禁 **1、2、3、4**，并给出门禁 3 命令（接项目根）；同步 plain-directory 流程 | `SKILL.md` §六、`quality-gate.md`、`README.md`、`plain-directory-mode.md` | `SKILL.md 第六节把门禁 3 并列进写完笔记的必跑清单`、`quality-gate 第 0 步包含门禁 3 的命令` |
| P1-2 | 阶段 1 改为「本阶段不提交」；首次提交移到阶段 2 第 6 步（写完 AGENTS.md 后） | `bootstrap-existing-project.md` | `bootstrap 阶段 1 不提交，首次提交放到阶段 2 之后` |
| P1-3 | 「然后才允许删旧篇」→「归档并封印（纯机械/小 UI 旧篇才删）」 | `archiving.md` | `完全取代的终态统一为归档并封印` |
| P1-4 | 删除「可直接以 archived 模板起步」，改「归档只移动既有笔记，模板仅供对照」 | `archiving.md` | `archiving 不把 archived 模板当作新建入口` |
| P1-5 | §一 必须写清单与 README 加「需求方向或范围」 | `SKILL.md`、`README.md` | `SKILL 第一节把「需求方向或范围」列为必须写` |
| P1-6 | §一 契约决策段加「新增或移除第三方依赖」 | `SKILL.md` | `SKILL 第一节把依赖增删列为契约决策` |
| P1-7 | 新增「生命周期迁移」小节：proposed→implemented / proposed→rejected / implemented→archived 的步骤，含风险段处置与**入站链接修复**；SKILL:48 加指针 | `note-format.md`、`SKILL.md` | `note-format 给出生命周期迁移的可执行步骤` |
| P2-1 | README 去掉用例数硬编码；spec 数改 16、ts 文件数改 31 | `README.md` | 全量回归（不再硬编码） |
| P2-2 | 首次封印条件补「HEAD 里有 manifest **而磁盘上没有**（或清单被重置）」 | `README.md` | `README 的首次封印条件包含「磁盘上没有」` |
| P2-3 | `walkAgentNoteTree` 先单独校验分类目录名：**空的自造分类目录也判红**；含笔记的未知目录只报目录级一条 | `scripts/note-tree.ts` | `空的自造分类目录同样报错（闭集校验不能只看有没有笔记）` + 既有未知分类目录用例 |
| P2-4 | Consequences 自检限定 `implemented` / `archived`，proposed/rejected 跳过 | `quality-gate.md` | `quality-gate 的 Consequences 自检限定生命周期` |
| P2-5 | 自由节位置改为 `Decision`（proposed/rejected 为 `Proposal`）与 `Alternatives considered` 之间 | `note-format.md` | `note-format 的自由节位置同时覆盖 Proposal` |
| P2-6 | 新增「implemented 不会变成 rejected」小节，修掉 SKILL:48 落空引用 | `archiving.md` | `archiving 明确 implemented 不会变成 rejected` |
| P2-7 | §零 开头定义 `<skill-dir>`、`<项目根>`、「工作目录」 | `SKILL.md` | `SKILL 第零节定义 <skill-dir> / <项目根> / 工作目录` |
| P2-8 | 锚点段补「锚点行必须顶格，缩进判无法解析」 | `note-format.md` | `note-format 说明锚点行必须顶格` |
| P2-9 | 归档链接描述改为「活跃笔记链接目标存在性仍校验，仅归档笔记自身链接豁免」 | `archiving.md` | `archiving 准确描述归档笔记的链接校验范围` |
| P2-10 | 分类判据补边界示例（配置格式契约→architecture 等） | `classification.md` | `classification 给出配置格式契约变更的归类示例` |

## 三、验证证据

### RED（修复前，新增测试全部失败）

```text
# tests 52
# pass 34
# fail 18        ← templates 1 + note-tree 1 + reference-contracts 16
```

之后把 README 首次封印测试收紧（避免文中别处「而磁盘上没有」造成假绿），reference-contracts 单独跑为 **17 fail**，合计 19 条红。

### GREEN（修复后）

```text
# tests 259
# pass 259
# fail 0
TEST_EXIT=0
TYPECHECK_EXIT=0
```

### 端到端复核（真实脚本，不只单测）

1. **P0-1 实测**：临时项目 `init` 后，把 `templates/proposed.md` 的占位替换成真实值写入 `proposed/feature/`：
   - 修复前：`verify-note-anchors.ts` → exit 1，3 条「第 15/16/20 行无法解析」；
   - 修复后：`verify-note-anchors.ts` → exit 0（「锚点全部有效（1 个仓库）」），`verify-note-format.ts` → exit 0。
2. **P2-3 实测**：临时 notes 树里建空目录 `implemented/perf/`：
   - 修复前：`verify-note-tree.ts` → exit 0；
   - 修复后：exit 1，报 `structure: implemented/perf/ — 未知分类目录 "perf"（允许：feature, bug-fix, simplification, architecture, process, testing）`。
3. **文档一致性 grep**：`231 用例`、`15 个 spec`、`30 个文件`、`先跑门禁 1、2、4`、`../../AGENTS.md`、`可直接以`、`才允许删旧篇`、`只是不再被校验` 在 skill + README 中已无残留（`docs/superpowers/` 历史文档按约定保留）。

## 四、改动清单

```text
README.md
skills/intent-notes/SKILL.md
skills/intent-notes/references/archiving.md
skills/intent-notes/references/bootstrap-existing-project.md
skills/intent-notes/references/classification.md
skills/intent-notes/references/note-format.md
skills/intent-notes/references/plain-directory-mode.md
skills/intent-notes/references/quality-gate.md
skills/intent-notes/scripts/note-tree.ts
skills/intent-notes/templates/proposed.md
tests/note-tree.spec.ts
tests/reference-contracts.spec.ts
tests/templates.spec.ts
docs/reviews/2026-10-19-intent-notes-skill-logic-review.md   （补修复状态链接）
docs/reviews/2026-10-19-fix-report.md                       （本文件）
```

## 五、行为变化与注意事项

- **门禁 1 变严**：`{lifecycle}` 下的空的自造分类目录现在判红。已初始化项目只会建闭集内目录，不受影响；手工建过非闭集目录的项目需要删掉或改名。
- **写笔记流程变严**：交付前必须跑门禁 3（锚点）。这是把「坏锚点先提交、下次会话才发现」提前到交付前。
- **模板变化**：`templates/proposed.md` 的说明性注释已移除；提案阶段锚点写法仍在 `references/note-format.md` 与模板的 `- 仓库名 不涉及` 行里。
- **pre-commit hook 未改**：仍只跑门禁 4/1/2，保持「只改代码零开销」。
- 所有改动**尚未提交**（工作区有未跟踪报告 + 13 个修改文件），提交信息与版本号是否递增由你决定。
- 建议后续：用 e2e 沙盒（`C:\Users\0009\AppData\Local\Temp\intent-notes-review-c-7f3a`）重跑一遍四道门禁，确认对既有笔记无回归（本次全量测试已覆盖门禁行为）。
