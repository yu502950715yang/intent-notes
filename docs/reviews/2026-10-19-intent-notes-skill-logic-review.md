# intent-notes skill 逻辑与"按需求生成文档"能力审查报告

- **审查对象**：`skills/intent-notes/`（SKILL.md + 7 份 references + 5 份 templates + 15 个 scripts）及 README 导览
- **代码基线**：`main` @ `fc45390`（审查全程仓库零改动，`git status` 干净）
- **审查日期**：2026-10-19
- **环境**：Windows / Node v22.22.1 / git 2.45.1
- **基线健康度**：`npm test` **240/240 通过**；`npm run typecheck` **exit 0**

> **修复状态（2026-10-19）**：本报告 19 条已全部修复，逐条记录与验证证据见 [2026-10-19-fix-report.md](2026-10-19-fix-report.md)。

## 一句话结论

**能按需求生成对应的笔记文档**，且已在真实沙盒 + 两个全新 agent 的触发测试中跑通；但 skill 文档契约存在 **2 个 P0（照文档做必然出错）**、**7 个 P1（漏检/走错/规则互相矛盾）**、**10 个 P2（措辞与滞后）**。

> 口径澄清：若"按需求生成文档"指生成 PRD / spec 本身，本 skill 明确不做（README:17 "不生成也不改写 spec / plan"）。它做的是为需求/改动生成 `.agents/notes/` 决策笔记——这一层已验证可用。

## 一、验证方法

三条独立验证线并行，互相交叉复核；关键结论均由审查者本人复跑确认。

| 验证线 | 做法 | 结果 |
|---|---|---|
| 基线 | `npm test`、`npm run typecheck` | 240/240 通过，typecheck exit 0 |
| A 静态文档一致性 | 逐行核对 SKILL.md ↔ references ↔ templates ↔ README，与脚本实现对照 | 参数语义全链路正确；发现下文 P0/P1/P2 |
| B 脚本契约黑盒 | 临时项目实测 init / 门禁 1-4 / audit / backfill / install-hook 的 60+ 条可机检承诺 | 基本全部符合，唯一不符项为 P0-1 |
| C 端到端生成 | 沙盒项目走 bootstrap → 必须写 / 机械不写 / proposed→implemented 三场景 | 笔记正确生成，四道门禁全绿（已由 Lead 复核重跑） |
| D 真实触发 | 两个全新 agent 在安装好 skill 的临时项目里，仅凭"给这个项目建决策笔记" | 都自行加载并执行 skill，完成初始化、写笔记、装 hook、提交 |
| E 注入机制差分 | 同会话内对比不同 cwd 的 available_skills 清单 | 有 `.agents/skills/intent-notes/` 的项目 cwd 注入该 skill；无该目录的仓库根不注入 |

### 端到端沙盒结果（现场保留）

沙盒：`C:\Users\0009\AppData\Local\Temp\intent-notes-review-c-7f3a`（8 commits，skill 整目录复制到 `.agents/skills/intent-notes`）

- **场景 A（必须写）**：跨文件配置格式契约变更（扁平 → 嵌套 `server/logging`），代码提交 `bc3eb61` → 笔记 `implemented/architecture/2026-10-19-nested-settings-contract.md`，笔记提交 `3748792`。四道门禁 exit 0。
- **场景 B（禁止写）**：局部变量重命名 + 排版（行为不变），判为机械改动，未写笔记；笔记文件数不变，工作区干净。
- **场景 C（生命周期迁移）**：proposed（`5a7df0c`）→ 实现环境变量覆盖（`4599deb`）→ `git mv` 到 `implemented/feature/` 并更新 Status/骨架/锚点（`2630fa3`）。迁移后四道门禁 exit 0。
- Lead 复核：`verify-note-tree` / `verify-note-format` / `verify-note-anchors` / `verify-note-seal` 重跑均 exit 0（2 篇笔记）。

### 真实触发测试（现场保留）

- `C:\Users\0009\AppData\Local\Temp\intent-notes-trigger-94594045`：新 agent 按 skill 完成 init → AGENTS.md → 1 篇 process 笔记 → 四道门禁 + audit 全绿（未提交，等待人确认首次提交）。
- `C:\Users\0009\AppData\Local\Temp\intent-notes-trigger2-9f5f4105`：新 agent 完成 init → AGENTS.md → 1 篇 process 笔记 → 安装 pre-commit → 两次提交；四道门禁全绿，工作树干净。
- 注入差分：项目 cwd 的可用 skill 清单中出现 `intent-notes`（description 与仓库一致）；仓库根（无 `.agents/skills/`）的清单中没有。证明 README 声称的 DSH 项目级扫描根行为成立。
- 保留边界：注入机制只暴露 name + description、不暴露来源路径，因此"来源就是项目副本"是强旁证而非直接证明。

## 二、P0：照文档做必然产生错误结果

### P0-1 `templates/proposed.md` 与门禁 3 自相矛盾，照抄填空必红

**证据**

- `skills/intent-notes/templates/proposed.md:15-16`：`## Affected repositories` 段内有两行 HTML 说明注释。
- 同文件 `:20`：段内还有一行"落地后把上面一行换成：`` - `仓库名` 分支 `分支名` commits `短哈希` ``"。
- 门禁 3 对锚点段逐行解析，段内任何非空且不匹配锚点形态的行都报"无法解析"：`skills/intent-notes/scripts/note-anchors.ts:74-90`。
- 文档只要求"替换 `{{...}}` 占位"：`SKILL.md:69`；`note-format.md:78` 还说该模板"就是按这个形态给的"。没有任何文档要求删除这两处说明。
- 现有测试只验证模板过门禁 1/2、以及段头能被识别，未验证整段能过门禁 3：`tests/templates.spec.ts:27`、`:97-106`。

**复现**

```powershell
# 临时项目 init 后，把模板 {{...}} 全部替换，放到 .agents/notes/proposed/feature/2026-10-01-x.md
node <skill-dir>/scripts/verify-note-anchors.ts <项目根>
```

实际：`exit 1`，3 条"第 15/16/20 行无法解析"；同树门禁 1/2 均 exit 0。删掉这两处说明后 exit 0。

**修法（择一）**

1. 把说明注释与指令行移出 `## Affected repositories` 段（放到段头之前，或直接删除，把说明并入 `note-format.md` 的提案阶段锚点说明）；**推荐**。
2. 让 `parseAnchors` 跳过 HTML 注释行——但掩码规则会扩散到所有笔记，不如保持门禁简单。

**补测试（RED→GREEN）**：在 `tests/templates.spec.ts` 增加断言——四份模板填完占位后 `parseAnchors(...)` 无 errors（当前会对 proposed 报 3 条）。

### P0-2 子仓库 `AGENT.md` 指针相对路径写错，生成断链

**证据**

- 指针原文（两处）：`skills/intent-notes/references/bootstrap-existing-project.md:28`、`README.md:187`  
  > 重要改动需在本项目 `.agents/notes/` 留笔记；规则见 `../../AGENTS.md` 与 `../../.agents/notes/README.md`。
- 该指针要追加到"每个子仓库的 `AGENT.md`"（bootstrap:26-28），而 `init` 探测的子仓库是项目根**直接子目录**：`scripts/init-core.ts:26-34`。
- 路径数学：`<root>/cloud/AGENT.md` + `../../AGENTS.md` → `<root>/../AGENTS.md`（项目根之外）；正确应为 `../AGENTS.md`、`../.agents/notes/README.md`。
- 该链接不进门禁，也没有测试覆盖（`tests/` 中无 `AGENT.md` 断言）。

**修法**

- 直接子仓库写 `../AGENTS.md` 与 `../.agents/notes/README.md`；
- 措辞改为"相对路径按该 `AGENT.md` 到项目根的深度计算；`init` 探测到的直接子仓库用 `../`"，避免深层仓库照抄错误；
- 加一条 reference-contracts 测试，断言文档不再出现 `../../AGENTS.md`。

## 三、P1：漏检、走错或规则互相矛盾

### P1-1 写完笔记的必跑清单没有门禁 3（新锚点零校验）

- `SKILL.md:81`："写完笔记立刻跑门禁 1、门禁 2、门禁 4"；`references/quality-gate.md:5-13` 同。
- `README.md:154`：明说"每次会话开始跑门禁 3；每次写完笔记跑门禁 1、2、4"。
- 但分支/commit 锚点只有门禁 3 校验；`install-hook` 也只装门禁 4/1/2（`SKILL.md:93`）。
- 后果：新写的坏锚点会先被提交，拖到下次会话开头（`SKILL.md:18`）才暴露；plain-directory 流程（`references/plain-directory-mode.md:71-79`）里更是从不跑门禁 3。
- **修法**：把 `node "<skill-dir>/scripts/verify-note-anchors.ts" "<项目根>"` 并列进 SKILL 第六节与 quality-gate 第 0 步；是否让 hook 也带门禁 3 可另议（会拖慢只改笔记的提交）。

### P1-2 bootstrap 首次提交顺序矛盾

- `references/bootstrap-existing-project.md:16`（阶段 1）说首次提交要把 `.agents/`、`.gitignore` 与"**写好的 `AGENTS.md`**"一起提交；
- 但 `AGENTS.md` 是阶段 2 才产出的（同文件 `:20-28`）。
- **修法**：把"首次提交"移动/复述到阶段 2 末尾，或明确写"阶段 1 不提交，等阶段 2 写完 AGENTS.md 后再首次提交"。

### P1-3 "完全取代"的终态两处对立：归档 vs 删除

- `SKILL.md:65`（硬规则 9）：出现完全取代时，"在同一批改动里**归档**被取代的 `implemented` 笔记并跑封印"。
- `references/archiving.md:91-93`（被完全取代）："新笔记必须先继承旧篇的全部独有内容……然后才允许**删旧篇**。"
- **需要你定口径**：完全取代的旧篇到底是归档（推荐，符合"目录即状态"与封印设计）还是删除？定完后统一两处，并同步 `when-to-write.md` / README 的表述。

### P1-4 归档流程自相矛盾："可直接以 archived 模板起步"

- `references/archiving.md:18`："可直接以 `templates/archived.md` 起步。"
- 但归档的唯一定义是"把既有 implemented 笔记移进 `archived/` + 插 `Archived:` 行 + 修入站链接 + 封印"（`archiving.md:9`、`:24`、`SKILL.md:89`），从空白模板起步会丢正文；且 `archived/` 豁免门禁 3，填进去的假锚点不会被发现。
- **修法**：删掉该句，改为"归档只移动既有笔记，不要用模板新建"。

### P1-5 触发面与判据漂移："需求方向或范围"只在 description 里

- `SKILL.md:3`（description，agent 触发时唯一可见的文本）含"需求方向或范围"；
- 但唯一的判据 §一 必须写清单（`SKILL.md:26`）没有它；`README.md:73-74`、`references/when-to-write.md:5` 也没有。
- 后果：PRD / 需求文档场景（skill 明确支持的形态）最常改"方向/范围"，agent 照 §一 办事可能不写。
- **需你定**：把"需求方向或范围"补进 §一（并同步 README/when-to-write），还是从 description 删除？

### P1-6 依赖新增/移除算不算契约决策，两处不一致

- `references/when-to-write.md:9` 把"引入 / 移除第三方依赖"列为契约决策；
- `references/note-format.md:57` 要求"引入新依赖时备选里必须有不引入依赖的写法"；
- 但 §一 权威清单（`SKILL.md:26-32`）没列依赖，而 `when-to-write.md:25` 自称"判据只写在 `SKILL.md` 硬规则/第一节"。
- **需你定**：把"引入/移除第三方依赖"补进 §一，还是从 when-to-write 移除。

### P1-7 proposed→implemented 迁移没有可执行步骤

- `SKILL.md:48` 只给三条合法迁移；`note-format.md:48-55` 只说 implemented 的骨架与禁用段，没有操作序：
  移目录 → 改 `Status` → `## Proposal` 如何改写成 `## Decision` → `## Acceptance criteria` / `## Risks` 如何处置 → 补 `## Consequences`。
- 迁移会改路径，但"入站链接修复"只写在归档流程（`SKILL.md:91`、`archiving.md:22-32`），迁移场景没提；门禁 1 会在写完后判红。
- 端到端测试中 agent 靠自行推理完成了迁移（把 Risks 折叠进 Consequences），说明可行但依赖个人判断。
- **修法**：在 `note-format.md` 或 `archiving.md` 增"生命周期迁移 checklist"，并明确"任何生命周期迁移改路径后都要修入站链接"。

## 四、P2：措辞与滞后（建议顺手修）

1. **README 事实数字过期**：`README.md:200` 写"15 个 spec（231 用例）"、`:244` 写"231 用例"、`:245` 写"30 个文件"；实测 **16 个 spec / 240 用例 / 31 个 ts 文件**。建议不写死数字，或改为从测试/文件系统统计。
2. **README 首次封印条件表述漏半句**：`README.md:182` 只写"版本控制里有过 manifest 就要 `--first-seal`"；实际判据是"**HEAD 里有 manifest 而磁盘上没有（或清单被重置）**"（`archiving.md:65`、`scripts/seal-core.ts:57-70`）。正常已封印项目直接 `--write` 即可。
3. **空的自造分类目录逃过门禁 1**：实测 `mkdir .agents/notes/implemented/perf`（不放笔记）→ `verify-note-tree` exit 0；与 `templates/notes-readme.md:30`、`classification.md:3`、`note-tree.ts:15-16` 的"门禁拒绝闭集之外的目录"不符（未知生命周期空目录则会判红）。修法：遍历已知生命周期目录的子目录名，未知分类即使为空也报错。
4. **quality-gate 的 Consequences 自检未限定生命周期**：`quality-gate.md:26-28` 要求"`## Consequences` 必须同时写收益与代价"，但 proposed/rejected 骨架没有本节（`note-format.md:48/50`）。限定为 implemented/archived 即可。
5. **自由节位置表述冲突**：`note-format.md:84` 说自由节放在"`Decision` 与 `Alternatives considered` 之间"，但 proposed/rejected 无 `Decision`。改为"Decision / Proposal 与 Alternatives considered 之间"。
6. **交叉引用落空**：`SKILL.md:48` 写"`implemented` 不会变成 `rejected`（见 `references/archiving.md`）"，但 archiving.md 全篇没有这条规则。补写或删引用。
7. **术语/占位符未定义**：`SKILL.md:14-19` 用"工作目录"指笔记所在项目根，polyrepo 子仓库会话按字面执行会找不到 `.agents/notes/`；`<skill-dir>` / `<项目根>` 在 SKILL.md 内从未定义（只在 bootstrap:10-14 定义）。建议 §零开头定义这两个占位符与"工作目录 = 笔记所在项目根"。
8. **"锚点行必须顶格"只在 plain-directory 文档**：`plain-directory-mode.md:67` 有，主文档 `note-format.md:61` 没有；门禁正则 `^-\s+` 对缩进即判"无法解析"。建议移入 note-format。
9. **archiving 对链接校验的描述不准确**：`archiving.md:32` 说"指向归档笔记的链接本身是允许的，只是不再被校验"；实际门禁 1 仍校验活跃笔记中指向 `archived/` 的链接**目标存在性**，只是归档笔记自身的链接被豁免（`verify-note-tree.ts:20-44`）。
10. **分类判据缺"配置格式 / 跨模块契约变更"示例**：端到端测试中 agent 在 `architecture`（运行时词汇）与 `feature`（可见能力）之间反复。建议在 `classification.md` 增边界示例：跨模块/落盘配置契约的格式变更 → architecture；新增用户可见开关/能力 → feature。

## 五、确认正确的部分（不必过度修）

- **四道门禁参数语义全链路一致**：门禁 1/2/4 与 audit 接 **notes 根**（默认 `<cwd>/.agents/notes`）；门禁 3 与 install-hook 接 **项目根**。文档（`SKILL.md:84-86/95`、`quality-gate.md:8-13`、`plain-directory-mode.md:79`、`README.md:147-152`）与脚本实现一致。
- **archived 第 4 行 / Status**：`SKILL.md:57`、`note-format.md:38`、`archiving.md:9-18`、`templates/archived.md:3-4` 与门禁 `ARCHIVED_LINE` 一致。
- **rejected 的 em dash**：模板实测 U+2014，与门禁 `/^Status: rejected — .+$/` 一致。
- **"不涉及"形态与占位行删除说明**：多份文档与门禁 `NOT_INVOLVED` 正则一致；第二仓库占位不删会被门禁 3 报"仓库未在项目声明中"（已实测）。
- **四生命周期 × 六分类闭集**：文档、`note-tree.ts`、init 建 24 个叶目录一致。
- **封印机制**：只追加、归一化行尾哈希、HEAD 探测、reseal/forget 的 history、manifest 需 `git add`、`--first-seal` 显式放行——文档与 `seal-core.ts` / `verify-note-seal.ts` 实现一致（60+ 条黑盒实测符合）。
- **init 幂等与边界**：dry-run 零落盘；重复 init 跳过已有 config/README；非 git 目录 git init；深层仓库只提示不纳入；junction 子仓库正常处理；嵌套 init 拒绝。
- **install-hook 端到端**：只改代码零开销；改笔记跑门禁 4/1/2；坏笔记/坏归档/非法文件名/manifest 未 add 分别拦下；`--no-verify` 可绕过（文档已声明）。
- **audit-notes / backfill 只读**：实测文件清单零变化；输出格式、入链/存续天数、版本前缀、错误路径符合文档。
- **plain-directory 模式**：首次提交前门禁 3 报"分支不存在"、提交后全绿；缺 AGENTS.md 时 `git add` 报 pathspec——与文档描述一致。

## 六、建议修复批次

### 第一批：无口径分歧，可直接改（按仓库规则先加失败测试 RED，再修 GREEN）

| 编号 | 改动文件 | 测试 |
|---|---|---|
| P0-1 | `templates/proposed.md`、`note-format.md` / `SKILL.md` 措辞 | `templates.spec.ts` 增加"填完占位后 parseAnchors 无错" |
| P0-2 | `bootstrap-existing-project.md`、`README.md` | reference-contracts 断言指针路径形态 |
| P1-1 | `SKILL.md` 第六节、`quality-gate.md` 第 0 步 | reference-contracts 断言含 verify-note-anchors |
| P1-2 | `bootstrap-existing-project.md` | reference-contracts 断言顺序 |
| P1-4 | `archiving.md:18` | 无（措辞） |
| P2-1/2/3/4/5/6/8/9 | README、quality-gate、note-format、archiving、note-tree | 其中 P2-3 需补门禁 1 用例 |

### 第二批：需要你拍板口径后再动

- P1-3：完全取代后归档还是删除；
- P1-5："需求方向或范围"是否入 §一；
- P1-6：依赖增删是否算契约决策；
- P1-7：迁移步骤清单落在哪份 reference、`## Risks` 迁移时如何处置。

### 验证命令（改完必须跑）

```powershell
npm test
npm run typecheck
```

## 七、审查产物与现场

- 沙盒（端到端）：`C:\Users\0009\AppData\Local\Temp\intent-notes-review-c-7f3a`
- 黑盒证据：`C:\Users\0009\AppData\Local\Temp\intent-notes-review-b\`（含 helpers.ps1 可复跑）
- 触发测试：`C:\Users\0009\AppData\Local\Temp\intent-notes-trigger-94594045`、`...\intent-notes-trigger2-9f5f4105`
- 本仓库审查期间零改动；本报告为新增未跟踪文件。

## 八、局限

- 未测子模块形态（worktree 机制已测，子模块未单独构造）；
- 未测远端分支锚点（仅本地分支）；
- 未测 git / node 缺失时的 fail-closed 文案（代码路径已读，未实测）；
- 项目级 skill 注入来源无法直接取 provenance，仅做了 cwd 差分。
