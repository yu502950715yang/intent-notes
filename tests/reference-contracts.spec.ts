// 契约真源与门禁行为的配套性：文档漏写一步，实操者会先被门禁判红再自己反推原因。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fenceAwareLines } from '../skills/intent-notes/scripts/note-text.ts'

const skillRoot = resolve(import.meta.dirname, '../skills/intent-notes')
const read = (rel: string) => readFileSync(join(skillRoot, rel), 'utf8')

/**
 * 取 `heading` 到下一个同级/更高级标题之间的正文。
 *
 * 必须走围栏感知的行：`note-format.md` 的示例代码块里也有 `## Affected repositories`，
 * 按裸文本切会把示例段当成真段，断言随即落空。
 */
function section(text: string, heading: string): string {
  const out: string[] = []
  let inside = false
  for (const { text: line } of fenceAwareLines(text)) {
    if (!inside) {
      if (line.trim() === heading) inside = true
      continue
    }
    if (/^#{1,3} /.test(line)) break
    out.push(line)
  }
  return out.join('\n')
}

function runGate1(root: string) {
  return spawnSync('node', [join(skillRoot, 'scripts/verify-note-tree.ts'), root], {
    encoding: 'utf8',
    cwd: skillRoot,
  })
}

test('archiving.md 的归档流程要求先修复活跃笔记的入站链接', () => {
  const text = read('references/archiving.md')
  // 只看归档流程（封印之前），不看「删除，而不是归档」那一节：归档把路径从
  // implemented/{class}/ 换成 archived/{class}/，活跃笔记里指向旧路径的相对链接会立刻断链，
  // 门禁 1 判红——这一步属于归档动作本身，不能只写在删除场景里。
  const flow = text.slice(0, text.indexOf('## 删除，而不是归档'))
  assert.match(flow, /入站链接/, '归档流程没写入站链接修复')
})

test('templates/proposed.md 给出提案阶段的锚点写法', () => {
  const seg = section(read('templates/proposed.md'), '## Affected repositories')
  // 提案尚未实施，没有 commit 可指；模板只给「分支 + commits」会让照模板写的提案被门禁 3 判红
  assert.match(seg, /不涉及/, 'proposed 模板未给出提案阶段（无 commit 可指）的锚点写法')
})

test('note-format.md 说明提案阶段的锚点写法', () => {
  const seg = section(read('references/note-format.md'), '## Affected repositories')
  assert.match(seg, /proposed|提案/, 'note-format.md 的锚点一节没说明提案阶段怎么填')
})

test('SKILL.md 执行清单把归档与修复入站链接并列', () => {
  assert.match(read('SKILL.md'), /入站链接/, 'SKILL.md 没提归档要修入站链接')
})

test('归档被活跃笔记引用的笔记后，门禁 1 必须报断链', () => {
  const root = mkdtempSync(join(tmpdir(), 'intent-notes-refs-'))
  try {
    const impl = join(root, 'implemented', 'feature', '2026-01-01-a.md')
    const active = join(root, 'rejected', 'bug-fix', '2026-01-02-b.md')
    mkdirSync(dirname(impl), { recursive: true })
    mkdirSync(dirname(active), { recursive: true })
    writeFileSync(impl, '# Agent Note: a\n\nStatus: implemented\n\n## Problem\n\na\n')
    writeFileSync(active, '# Agent Note: b\n\nStatus: rejected — x\n\n## Problem\n\n见 [a](../../implemented/feature/2026-01-01-a.md)。\n')

    const before = runGate1(root)
    assert.equal(before.status, 0, before.stderr ?? '')

    // 归档：移动 + 第 4 行插 Archived（此处只关心路径变化对活跃笔记链接的影响）
    const archived = join(root, 'archived', 'feature', '2026-01-01-a.md')
    mkdirSync(dirname(archived), { recursive: true })
    writeFileSync(archived, '# Agent Note: a\n\nStatus: implemented\nArchived: 2026-01-02\n\n## Problem\n\na\n')
    rmSync(impl)

    const after = runGate1(root)
    assert.equal(after.status, 1, '归档后活跃笔记的入站链接断链，门禁 1 必须判红')
    assert.match(after.stderr ?? '', /相对链接指向不存在的文件/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('SKILL.md 第一节把「工具链自身升级」点名为契约决策', () => {
  const first = section(read('SKILL.md'), '## 一、先判要不要写')
  // 换 skill 版本、装闸门这类动作在文件层面像「照抄一批外部文件」，不点名就会被
  // 禁止写清单里的「依赖补丁 / 版本打标」顺理成章地豁免掉——实测漏写过一次。
  assert.match(first, /skill 版本/, '第一节没把「换 skill 版本」点名为契约决策')
  assert.match(first, /闸门|门禁集合/, '第一节没把「装 / 换闸门、改门禁集合」点名为契约决策')
  // 新增 / 删除一个 skill 与升级 skill 版本同属「为以后定下必须这样写」；上游把新增 skill
  // 当 docs 工作处理而漏记过笔记，所以这一条也要能被断言钉住
  assert.match(first, /新增或删除一个 skill/, '第一节没把「新增 / 删除 skill 及其 references/」点名为契约决策')
})

test('SKILL.md 给「依赖补丁 / 版本打标」划出边界', () => {
  const first = section(read('SKILL.md'), '## 一、先判要不要写')
  assert.match(first, /版本号本身/, '禁止写清单没说明「依赖补丁、版本打标」只指版本号本身')
})

test('SKILL.md 会话开局检查包含「常驻命令是否存在」', () => {
  const zero = section(read('SKILL.md'), '## 零、会话开始先查改动')
  // init 不生成 AGENTS.md、四道门禁也都不看它：缺了只能靠开局这一步发现
  assert.match(zero, /AGENTS\.md/, '开局检查没有查项目 AGENTS.md 是否存在')
})

test('when-to-write.md 与 classification.md 同步这两条', () => {
  const w = read('references/when-to-write.md')
  assert.match(w, /skill 版本|闸门/, 'when-to-write.md 的「写」清单没同步「工具链自身升级」')
  assert.match(w, /新增或删除一个 skill/, 'when-to-write.md 没同步「新增 / 删除 skill 及其 references/」')
  assert.match(w, /版本号/, 'when-to-write.md 的「不写」节没给依赖补丁 / 版本打标划边界')
  assert.match(read('references/classification.md'), /笔记体系/, 'classification.md 的 process 判据没提笔记体系自身')
})

// ---- 2026-10-19 审查修复：文档承诺与门禁/实操的契约钉子 ----

const repoRoot = resolve(import.meta.dirname, '..')
const readRepo = (rel: string) => readFileSync(join(repoRoot, rel), 'utf8')

test('子仓库 AGENT.md 指针的相对路径与直接子仓库深度一致', () => {
  // init 探测的是项目根直接子目录（init-core.ts detectSubRepos）；sub/AGENT.md 里的
  // ../../AGENTS.md 会解析到项目根之外，正确值是 ../AGENTS.md。
  for (const [label, text] of [
    ['bootstrap-existing-project.md', read('references/bootstrap-existing-project.md')],
    ['README.md', readRepo('README.md')],
  ] as const) {
    assert.ok(text.includes('`../AGENTS.md`'), `${label} 缺少直接子仓库可用的 ../AGENTS.md 指针`)
    assert.doesNotMatch(text, /`\.\.\/\.\.\/AGENTS\.md`/, `${label} 仍写死 ../../AGENTS.md（直接子仓库会解析到项目根之外）`)
  }
})

test('SKILL.md 第六节把门禁 3 并列进写完笔记的必跑清单', () => {
  const six = section(read('SKILL.md'), '## 六、交给人之前')
  assert.match(six, /门禁 1[、,，]\s*门禁 2[、,，]\s*门禁 3[、,，]\s*门禁 4/, '写完笔记的必跑清单仍缺门禁 3')
  assert.match(six, /verify-note-anchors\.ts/, '§六 没给出门禁 3 的命令')
})

test('quality-gate 第 0 步包含门禁 3 的命令', () => {
  const zero = section(read('references/quality-gate.md'), '## 0. 先跑门禁 1、2、3、4')
  assert.match(zero, /verify-note-anchors\.ts/)
})

test('bootstrap 阶段 1 不提交，首次提交放到阶段 2 之后', () => {
  const text = read('references/bootstrap-existing-project.md')
  const stage1 = section(text, '## 阶段 1：建骨架（程序做，零判断）')
  const stage2 = section(text, '## 阶段 2：重建项目 AGENTS.md（AI + 人确认）—— 最关键')
  assert.doesNotMatch(stage1, /首次提交由人确认后执行/, '阶段 1 仍在指导首次提交，但 AGENTS.md 还没产出')
  assert.match(stage1, /本阶段不提交/)
  assert.match(stage2, /首次提交/)
})

test('完全取代的终态统一为归档并封印', () => {
  const superseded = section(read('references/archiving.md'), '## 被完全取代')
  assert.match(superseded, /归档并封印/)
  assert.doesNotMatch(superseded, /才允许删旧篇/)
})

test('archiving 明确 implemented 不会变成 rejected', () => {
  assert.match(read('references/archiving.md'), /## implemented 不会变成 rejected/)
})

test('archiving 不把 archived 模板当作新建入口', () => {
  const a = read('references/archiving.md')
  assert.doesNotMatch(a, /可直接以 `templates\/archived\.md` 起步/)
  assert.match(a, /归档只移动既有笔记/)
})

test('SKILL 第一节把「需求方向或范围」列为必须写', () => {
  assert.match(section(read('SKILL.md'), '## 一、先判要不要写'), /需求方向或范围/)
  assert.match(readRepo('README.md'), /需求方向或范围/)
})

test('SKILL 第一节把依赖增删列为契约决策', () => {
  assert.match(section(read('SKILL.md'), '## 一、先判要不要写'), /第三方依赖/)
})

test('note-format 给出生命周期迁移的可执行步骤', () => {
  // `section()` 到 h3 就截断，迁移步骤在 h3 小节里，所以这里按全文断言
  const nf = read('references/note-format.md')
  assert.match(nf, /## 生命周期迁移/)
  assert.match(nf, /### proposed → implemented/)
  assert.match(nf, /入站链接/)
  assert.match(read('SKILL.md'), /生命周期迁移/)
})

test('SKILL 第零节定义 <skill-dir> / <项目根> / 工作目录', () => {
  const zero = section(read('SKILL.md'), '## 零、会话开始先查改动')
  assert.match(zero, /术语/)
  assert.match(zero, /<项目根>/)
  assert.match(zero, /工作目录/)
})

test('note-format 说明锚点行必须顶格', () => {
  assert.match(section(read('references/note-format.md'), '## Affected repositories'), /顶格/)
})

test('quality-gate 的 Consequences 自检限定生命周期', () => {
  const cons = section(read('references/quality-gate.md'), '## 3. Consequences 两面都写了吗')
  assert.match(cons, /implemented/)
  assert.match(cons, /proposed/)
})

test('note-format 的自由节位置同时覆盖 Proposal', () => {
  assert.match(section(read('references/note-format.md'), '## 自由节'), /Proposal/)
})

test('archiving 准确描述归档笔记的链接校验范围', () => {
  assert.match(read('references/archiving.md'), /目标存在性/)
})

test('classification 给出配置格式契约变更的归类示例', () => {
  assert.match(read('references/classification.md'), /配置格式/)
})

test('README 的首次封印条件包含「磁盘上没有」', () => {
  // 只看「4 首次封印」那一行：README 别处提到过「而磁盘上没有」，全文匹配会假绿
  const line = readRepo('README.md')
    .split('\n')
    .find(l => l.includes('4 首次封印')) ?? ''
  assert.match(line, /磁盘上没有/)
  assert.match(line, /--first-seal/)
})

test('note-format 规定锚点写集成分支，并说明已删分支的放宽口径', () => {
  const seg = section(read('references/note-format.md'), '## Affected repositories')
  assert.match(seg, /集成分支/, 'note-format 的锚点一节没规定锚点写集成分支（分支被删后锚点会失效）')
  assert.match(seg, /main/, 'note-format 没点名 main / master')
  assert.match(seg, /可达/, 'note-format 没说明门禁 3 对「分支已删但 commit 可达」的放宽口径')
  assert.match(seg, /squash/i, 'note-format 没提示 squash 合并后原 commit 不可达仍判红')
})

test('SKILL 硬规则 5 指向集成分支锚点', () => {
  const seg = section(read('SKILL.md'), '## 四、硬规则')
  assert.match(seg, /集成分支/, 'SKILL 硬规则 5 没提锚点要写在集成分支上')
})

test('bootstrap 写明 Node ≥ 22.18 与 git 前置条件', () => {
  assert.match(read('references/bootstrap-existing-project.md'), /Node\s*≥\s*22\.18/)
  assert.match(read('references/bootstrap-existing-project.md'), /git/)
})

test('README 同步门禁 3 的放宽口径与锚点生命周期提醒', () => {
  const text = readRepo('README.md')
  assert.match(text, /可达/, 'README 没描述「分支已删但 commit 可达时只提示」的新口径')
  assert.match(text, /squash/i, 'README 没提示 squash 合并后锚点仍判红')
})

// ---- 2027-01-01：收紧「何时写」——默认不写，重要才写 ----

test('SKILL 第一节默认不写，「改了行为」不再是独立触发', () => {
  const first = section(read('SKILL.md'), '## 一、先判要不要写')
  assert.match(first, /默认不写/, '第一节没写明默认不写的基调')
  assert.match(first, /三问/, '第一节缺少「先过三问」的过滤闸')
  assert.match(first, /半年后/, '三问里缺「半年后有人要改这里」这一问')
  assert.match(first, /「改了行为」本身/, '没点明「改了行为」本身不构成写笔记的理由')
  assert.doesNotMatch(first, /\*\*命中以下任一项 → 必须写：\*\*/, '仍保留旧的无条件触发清单')
  assert.match(first, /判不准时先不写/, '判不准时的口径没翻转为先不写')
  assert.doesNotMatch(first, /判不准时从严/, '仍保留「判不准时从严」的旧口径')
})

test('SKILL description 同步「默认不写、重要才写」', () => {
  const desc = /description:\s*(.+(?:\n\s+.+)*)/.exec(read('SKILL.md'))?.[1] ?? ''
  assert.match(desc, /默认不写/, 'description 没写明默认不写')
  assert.match(desc, /重要/, 'description 没写「重要才写」的门槛')
  assert.doesNotMatch(desc, /当一次改动改了行为/, 'description 仍把「改了行为」当无条件触发')
})

test('when-to-write.md 与 README 同步「默认不写」口径', () => {
  const w = read('references/when-to-write.md')
  assert.match(w, /默认不写/, 'when-to-write.md 未同步默认不写')
  assert.doesNotMatch(w, /那就该写下来了/, 'when-to-write.md 仍写「解释了第二遍就该写」的无门槛措辞')
  assert.match(w, /拿不准就不写/, 'when-to-write.md 缺判不准时的口径')
  const readme = readRepo('README.md')
  assert.doesNotMatch(readme, /判不准从严/, 'README 仍写「判不准从严」')
  assert.match(readme, /默认不写/, 'README 未同步默认不写')
  assert.doesNotMatch(readme, /必须写\*\*：改了行为/, 'README 仍把「改了行为」当必须写')
})
