import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync, readFileSync, readdirSync, cpSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { detectNestedRepos, detectSubRepos, renderConfig, renderGitignore } from '../skills/intent-notes/scripts/init-core.ts'
import { parseRepoList } from '../skills/intent-notes/scripts/note-anchors.ts'

const skillRoot = resolve(import.meta.dirname, '../skills/intent-notes')

function git(cwd: string, ...args: string[]): void {
  // -c 覆盖全局 git 配置：gpgsign 会让 commit 失败，core.abbrev 会让 --short 不足 7 位而锚点门禁判红
  const r = spawnSync('git', ['-c', 'commit.gpgsign=false', '-c', 'core.abbrev=40', ...args], { cwd, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
}

/** 把整个 skill 目录复制到临时位置，并造一个指向它的 junction（模拟 skill 部署态）。 */
function makeJunctionDeploy(): { link: string; base: string } {
  const base = mkdtempSync(join(tmpdir(), 'intent-notes-deploy-init-'))
  const deployed = join(base, 'intent-notes')
  cpSync(skillRoot, deployed, { recursive: true })   // 部署 = 整目录复制，与文档一致
  const link = join(base, 'skill-deploy')
  symlinkSync(deployed, link, 'junction')
  return { link, base }
}

/** 造一个 polyrepo 项目：根无 git，下挂两个子仓库，外加一个非仓库目录。 */
function makePolyrepo(): string {
  const root = mkdtempSync(join(tmpdir(), 'intent-notes-init-'))
  for (const name of ['cloud', 'vue']) {
    const p = join(root, name)
    mkdirSync(p, { recursive: true })
    git(p, 'init', '-q')
  }
  mkdirSync(join(root, 'docs'), { recursive: true })
  writeFileSync(join(root, 'AGENTS.md'), '# 项目规矩\n')
  return root
}

test('探测出子仓库，且不误报普通目录', () => {
  const root = makePolyrepo()
  assert.deepEqual(detectSubRepos(root).sort(), ['cloud', 'vue'])
  rmSync(root, { recursive: true, force: true })
})

test('gitignore 片段把每个子仓库都排除', () => {
  const text = renderGitignore(['cloud', 'vue'])
  assert.match(text, /^\/cloud\/$/m)
  assert.match(text, /^\/vue\/$/m)
})

test('config.yml 含项目根与全部子仓库', () => {
  const text = renderConfig('demo-project', ['cloud', 'vue'])
  // 值一律加引号：目录名含 `#`、`: ` 时裸值会被 YAML 当注释或映射
  assert.match(text, /^project: "demo-project"$/m)
  // 项目根必须在内：单仓库项目下它是唯一仓库，缺了它锚点门禁对每篇笔记恒红
  assert.match(text, /- path: "\."\n\s+name: "demo-project"/)
  assert.match(text, /- path: "cloud"\n\s+name: "cloud"/)
  assert.match(text, /- path: "vue"\n\s+name: "vue"/)
})

test('目录名含 YAML 特殊字符时 config.yml 仍能被自己读回', () => {
  const text = renderConfig('#proj: hash', ['a: b'])
  assert.match(text, /^project: "#proj: hash"$/m, `值未加引号，YAML 会截断它：${text}`)
  assert.deepEqual(
    [...parseRepoList(text).entries()],
    [['#proj: hash', '.'], ['a: b', 'a: b']],
    '加引号后自家解析器必须仍能读回原值',
  )
})

test('init 端到端：建目录、写 config、写 gitignore、根目录 git init', () => {
  const root = makePolyrepo()
  const r = spawnSync('node', ['skills/intent-notes/scripts/init.ts', root], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)

  for (const lifecycle of ['proposed', 'implemented', 'rejected', 'archived']) {
    for (const cls of ['feature', 'bug-fix', 'simplification', 'architecture', 'process', 'testing']) {
      assert.ok(existsSync(join(root, '.agents', 'notes', lifecycle, cls)), `${lifecycle}/${cls} 未创建`)
    }
  }
  assert.ok(existsSync(join(root, '.agents', 'intent-notes', 'config.yml')))
  // 项目根必须出现在 repos 里，否则锚点门禁对单仓库项目恒红；值带引号，含 `#`/`: ` 的目录名才不会被 YAML 截断
  assert.match(readFileSync(join(root, '.agents', 'intent-notes', 'config.yml'), 'utf8'), /- path: "\."\n\s+name: "/)
  assert.ok(existsSync(join(root, '.agents', 'notes', 'README.md')), 'notes/README.md 未创建（子仓库指针会因此悬空）')
  assert.ok(existsSync(join(root, '.git')), '项目根应已 git init')
  assert.match(readFileSync(join(root, '.gitignore'), 'utf8'), /^\/cloud\/$/m)
  rmSync(root, { recursive: true, force: true })
})

test('--dry-run 不落盘，且先打印计划', () => {
  const root = makePolyrepo()
  const r = spawnSync('node', ['skills/intent-notes/scripts/init.ts', root, '--dry-run'], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  // 四个写入目标一个都不能出现——只查 .agents/.git 会漏掉「先写 config 再判 dry-run」的重构
  assert.equal(existsSync(join(root, '.agents')), false)
  assert.equal(existsSync(join(root, '.agents', 'intent-notes')), false)
  assert.equal(existsSync(join(root, '.gitignore')), false)
  assert.equal(existsSync(join(root, '.git')), false)
  assert.match(r.stdout, /init --dry-run/)
  rmSync(root, { recursive: true, force: true })
})

test('config.yml 已存在时不覆盖（人工补的 repos 条目会丢）', () => {
  const root = makePolyrepo()
  const cfgDir = join(root, '.agents', 'intent-notes')
  mkdirSync(cfgDir, { recursive: true })
  const handEdited = 'project: demo\nrepos:\n  - path: .\n    name: demo\n  - path: deep/inner\n    name: inner\n'
  writeFileSync(join(cfgDir, 'config.yml'), handEdited)

  const r = spawnSync('node', ['skills/intent-notes/scripts/init.ts', root], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  assert.equal(readFileSync(join(cfgDir, 'config.yml'), 'utf8'), handEdited, 'config.yml 被覆盖了')
  // 计划清单统一用「字面量 + 反引号」：断言写全路径，防止 join() 出的反斜杠路径再混回来
  assert.match(r.stdout, /`\.agents\/intent-notes\/config\.yml` 已存在，跳过/)
  rmSync(root, { recursive: true, force: true })
})

test('README.md 已存在时不覆盖（文件头承诺不修改既有文件）', () => {
  const root = makePolyrepo()
  const dir = join(root, '.agents', 'notes')
  mkdirSync(dir, { recursive: true })
  const mine = '# 我们自己的说明\n'
  writeFileSync(join(dir, 'README.md'), mine)

  const r = spawnSync('node', ['skills/intent-notes/scripts/init.ts', root], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  assert.equal(readFileSync(join(dir, 'README.md'), 'utf8'), mine, 'README.md 被覆盖了')
  assert.match(r.stdout, /`\.agents\/notes\/README\.md` 已存在，跳过/)
  rmSync(root, { recursive: true, force: true })
})

test('notes/README.md 解释整棵目录树（生命周期 + 分类 + 索引禁令）', () => {
  const root = makePolyrepo()
  const r = spawnSync('node', ['skills/intent-notes/scripts/init.ts', root], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  const readme = readFileSync(join(root, '.agents', 'notes', 'README.md'), 'utf8')

  // init 一次建出 24 个空目录。README 不解释它们，翻到这个目录的人只能靠猜
  for (const lifecycle of ['proposed', 'implemented', 'rejected', 'archived']) {
    assert.match(readme, new RegExp(`\`${lifecycle}/\``), `README 未解释生命周期目录 ${lifecycle}/`)
  }
  for (const cls of ['feature', 'bug-fix', 'simplification', 'architecture', 'process', 'testing']) {
    assert.match(readme, new RegExp(`\`${cls}\``), `README 未解释分类 ${cls}`)
  }
  assert.match(readme, /INDEX\.md/, 'README 未写禁止 INDEX.md')
  // README 不会随 skill 升级更新（init 跳过已存在的），所以只能是概览：判据必须回指 skill
  assert.match(readme, /intent-notes/, 'README 未指向 skill')
  rmSync(root, { recursive: true, force: true })
})

test('模板缺失时 fail-closed：不静默生成缺说明的 README', () => {
  const { base } = makeJunctionDeploy()
  const root = makePolyrepo()
  try {
    rmSync(join(base, 'intent-notes', 'templates', 'notes-readme.md'))
    const r = spawnSync('node', [join(base, 'intent-notes', 'scripts', 'init.ts'), root], { encoding: 'utf8' })
    assert.notEqual(r.status, 0, '模板缺失却成功了：notes/README.md 会静默缺失、子仓库指针悬空')
    assert.match(r.stderr, /缺少模板/)
    // 检查必须在任何写入之前，否则会留下半截骨架
    assert.equal(existsSync(join(root, '.agents')), false, '模板缺失时仍落了盘')
    assert.equal(existsSync(join(root, '.git')), false, '模板缺失时仍做了 git init')
  } finally {
    rmSync(root, { recursive: true, force: true })
    rmSync(base, { recursive: true, force: true })
  }
})

test('名称含空白也能建骨架（parseRepoList 已放宽）', () => {
  const parent = mkdtempSync(join(tmpdir(), 'intent-notes-init-sp-'))
  const root = join(parent, 'my project')
  mkdirSync(root, { recursive: true })
  const r = spawnSync('node', ['skills/intent-notes/scripts/init.ts', root], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  // 含空格的 config 必须能被自家锚点门禁的解析器读懂，否则门禁对每篇笔记恒红
  const cfg = readFileSync(join(root, '.agents', 'intent-notes', 'config.yml'), 'utf8')
  assert.deepEqual([...parseRepoList(cfg).entries()], [['my project', '.']])
  rmSync(parent, { recursive: true, force: true })
})

test('import init-core.ts 不触发 CLI 副作用', () => {
  // 纯逻辑已拆进 init-core.ts。若它顶层无条件执行（或有人把 CLI 挪回去），这个 import
  // 会拿 cwd 当项目根建骨架；这里用临时目录当 cwd，把那次误写暴露成断言。
  const root = makePolyrepo()
  const url = new URL('../skills/intent-notes/scripts/init-core.ts', import.meta.url).href
  const r = spawnSync('node', ['--input-type=module', '-e', `await import(${JSON.stringify(url)})`], {
    cwd: root,
    encoding: 'utf8',
  })
  assert.equal(r.status, 0, r.stderr)
  assert.equal(existsSync(join(root, '.agents')), false, 'import 触发了 CLI：在 cwd 里建了笔记骨架')
  assert.equal(existsSync(join(root, '.agents', 'intent-notes')), false, 'import 触发了 CLI：在 cwd 里写了 config.yml')
  rmSync(root, { recursive: true, force: true })
})

test('init.ts 保持纯 CLI：不得再导出任何东西', () => {
  // 无导出才无人 import 它——纯 CLI 一旦被 import 就会无条件执行。
  // 有导出就说明纯逻辑长回了 CLI 文件，守卫的 fail-open 也会跟着长回来。
  const src = readFileSync(join(skillRoot, 'scripts', 'init.ts'), 'utf8')
  assert.doesNotMatch(src, /^export /m, 'init.ts 又导出了东西：纯逻辑应留在 init-core.ts')
})

test('经 junction 调用 init 不得静默不落盘', () => {
  // 部署态把 skill 目录做成 junction 是合法做法。旧写法拿 `import.meta.url` 与 argv[1] 比对
  // 判断主入口，经 junction 到达时两侧不等 → 整个 CLI 被跳过 → exit 0 且骨架一个都没建。
  // 探测/渲染拆进 init-core.ts 后本文件是纯 CLI、不再需要守卫；本用例把 fail-open 钉住。
  const { link, base } = makeJunctionDeploy()
  const root = makePolyrepo()
  try {
    const r = spawnSync('node', [join(link, 'scripts', 'init.ts'), root], { encoding: 'utf8', cwd: skillRoot })
    assert.equal(r.status, 0, r.stderr)
    assert.match(r.stdout, /init: 骨架已建立/, `经 junction 调用时被跳过了：stdout=${JSON.stringify(r.stdout)} stderr=${JSON.stringify(r.stderr)}`)
    assert.ok(existsSync(join(root, '.agents', 'notes', 'implemented', 'feature')), '经 junction 调用时骨架未落盘')
    assert.ok(existsSync(join(root, '.agents', 'intent-notes', 'config.yml')), '经 junction 调用时 config.yml 未落盘')
    assert.match(readFileSync(join(root, '.gitignore'), 'utf8'), /^\/cloud\/$/m)
  } finally {
    rmSync(root, { recursive: true, force: true })
    rmSync(base, { recursive: true, force: true })
  }
})

test('项目内的 .agents/notes 是 junction 时 fail-closed，不把骨架写到项目外', () => {
  // 用户为省盘或共享常把 .agents/notes 做成 junction；不检查就会把整份骨架写进外部目录
  // （目标是同步盘时还违反 references/plain-directory-mode.md 的「本地磁盘」约定），且全程零告警
  const base = mkdtempSync(join(tmpdir(), 'intent-notes-init-link-'))
  const root = join(base, 'proj')
  const external = join(base, 'external')
  mkdirSync(join(root, '.agents'), { recursive: true })
  mkdirSync(external, { recursive: true })
  symlinkSync(external, join(root, '.agents', 'notes'), 'junction')

  const r = spawnSync('node', ['skills/intent-notes/scripts/init.ts', root], { encoding: 'utf8' })
  assert.notEqual(r.status, 0, '骨架被写进了 junction 指向的外部目录')
  assert.match(r.stderr, /符号链接|junction/, `未点明是链接：${r.stderr}`)
  assert.equal(readdirSync(external).length, 0, '外部目录被写入了骨架')
  rmSync(base, { recursive: true, force: true })
})

test('目标位于上层 git 仓库内时 fail-closed，不制造嵌套仓库', () => {
  // git 会向上寻找仓库。对 <repo>/docs/prd 这类子目录做 git init 会造出嵌套仓库：
  // 上层仓库对内部改动视而不见（只看到 `?? docs/`），文档亦明令禁止这种形态。
  const outer = mkdtempSync(join(tmpdir(), 'intent-notes-init-outer-'))
  git(outer, 'init', '-q')
  const inner = join(outer, 'docs', 'prd')
  mkdirSync(inner, { recursive: true })

  const r = spawnSync('node', ['skills/intent-notes/scripts/init.ts', inner], { encoding: 'utf8' })
  assert.notEqual(r.status, 0, '在上层仓库内的子目录仍建了仓库')
  assert.match(r.stderr, /已在 git 仓库/, `未点明上层仓库：${r.stderr}`)
  assert.equal(existsSync(join(inner, '.git')), false, '嵌套仓库被创建了')
  assert.equal(existsSync(join(inner, '.agents')), false, '拒绝后仍落了骨架')
  rmSync(outer, { recursive: true, force: true })
})

test('.gitignore 只是「提到」标记不算已写过：排除规则必须真的追加', () => {
  // includes(MARKER) 会被注释里的同名字符串骗到：规则一条没写就报「已含 Intent Notes 段」，
  // 子仓库排除静默失效且退出码为 0。
  const parent = mkdtempSync(join(tmpdir(), 'intent-notes-init-marker-'))
  const root = join(parent, 'proj')
  mkdirSync(root, { recursive: true })
  writeFileSync(join(root, '.gitignore'), '# 与 # --- Intent Notes --- 那套约定无关\n*.log\n')

  const r = spawnSync('node', ['skills/intent-notes/scripts/init.ts', root], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  const after = readFileSync(join(root, '.gitignore'), 'utf8')
  assert.match(after, /^# --- Intent Notes ---$/m, '标记只在注释里被提及，却被判为已写过')
  assert.match(after, /\*\.log/, '既有内容被破坏')
  rmSync(parent, { recursive: true, force: true })
})

test('部署目录自包含：无 spec、无开发配置', () => {
  const { base } = makeJunctionDeploy()
  try {
    const deployed = join(base, 'intent-notes')
    const all = readdirSync(deployed, { recursive: true }) as string[]
    assert.equal(all.some(f => f.endsWith('.spec.ts')), false, '部署副本里不应有 spec')
    for (const dev of ['package.json', 'tsconfig.json', 'README.md', 'node_modules']) {
      assert.equal(existsSync(join(deployed, dev)), false, `部署副本里不应有 ${dev}`)
    }
    for (const need of ['SKILL.md', 'references', 'templates', 'scripts']) {
      assert.ok(existsSync(join(deployed, need)), `部署副本缺少 ${need}`)
    }
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('重复运行 init 幂等：既有文件字节不变、.gitignore 不重复追加', () => {
  // 文件头承诺「不修改任何既有文件的内容」；bootstrap 阶段人工补过 repos 条目，
  // 第二次运行若覆盖就静默抹掉它们，相关笔记随即回到「未在项目声明中」
  const root = makePolyrepo()
  try {
    assert.equal(spawnSync('node', ['skills/intent-notes/scripts/init.ts', root], { encoding: 'utf8' }).status, 0)
    const cfgPath = join(root, '.agents', 'intent-notes', 'config.yml')
    const giPath = join(root, '.gitignore')
    const manual = readFileSync(cfgPath, 'utf8').replace('    name: cloud', '    name: cloud\n    # 人工补充说明')
    writeFileSync(cfgPath, manual)
    const giBefore = readFileSync(giPath, 'utf8')

    const second = spawnSync('node', ['skills/intent-notes/scripts/init.ts', root], { encoding: 'utf8' })
    assert.equal(second.status, 0, second.stderr)
    assert.equal(readFileSync(cfgPath, 'utf8'), manual, 'config.yml 被第二次运行覆盖了')
    assert.equal(readFileSync(giPath, 'utf8'), giBefore, '.gitignore 被重复追加了')
    assert.match(second.stdout, /已存在，跳过/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('junction 形式的子仓库同样被探测到', () => {
  // Windows 上用 junction 共享/省盘是常见做法；readdir 的 Dirent 对它是 isDirectory()=false
  const root = mkdtempSync(join(tmpdir(), 'intent-notes-junc-'))
  const real = mkdtempSync(join(tmpdir(), 'intent-notes-real-'))
  try {
    git(real, 'init', '-q')
    symlinkSync(real, join(root, 'linked'), 'junction')
    mkdirSync(join(root, 'docs'))
    assert.deepEqual(detectSubRepos(root), ['linked'])
  } finally {
    rmSync(root, { recursive: true, force: true })
    rmSync(real, { recursive: true, force: true })
  }
})

test('init 把 junction 子仓库写进 .gitignore 与 config.yml', () => {
  // 漏探测的后果：容器仓库会把子仓库当 gitlink 悄悄提交，或首次 git add 直接硬失败
  const root = mkdtempSync(join(tmpdir(), 'intent-notes-juncinit-'))
  const real = mkdtempSync(join(tmpdir(), 'intent-notes-real2-'))
  try {
    git(real, 'init', '-q')
    symlinkSync(real, join(root, 'linked'), 'junction')
    const r = spawnSync('node', ['skills/intent-notes/scripts/init.ts', root], { encoding: 'utf8' })
    assert.equal(r.status, 0, r.stderr)
    assert.match(readFileSync(join(root, '.gitignore'), 'utf8'), /^\/linked\/$/m, 'junction 子仓库未进 .gitignore')
    assert.match(
      readFileSync(join(root, '.agents', 'intent-notes', 'config.yml'), 'utf8'),
      /- path: "linked"\n\s+name: "linked"/,
      'junction 子仓库未进 config.yml',
    )
  } finally {
    rmSync(root, { recursive: true, force: true })
    rmSync(real, { recursive: true, force: true })
  }
})

test('新增子仓库后再次 init 会把它补进 .gitignore', () => {
  // marker 存在只说明写过片段，不代表规则齐全：bootstrap 期间会陆续 clone 子仓库
  const root = makePolyrepo()
  try {
    assert.equal(spawnSync('node', ['skills/intent-notes/scripts/init.ts', root], { encoding: 'utf8' }).status, 0)
    mkdirSync(join(root, 'vben'))
    git(join(root, 'vben'), 'init', '-q')

    const second = spawnSync('node', ['skills/intent-notes/scripts/init.ts', root], { encoding: 'utf8' })
    assert.equal(second.status, 0, second.stderr)
    const content = readFileSync(join(root, '.gitignore'), 'utf8')
    assert.match(content, /^\/vben\/$/m, `新增子仓库未进 .gitignore：\n${content}`)
    assert.equal(content.split('\n').filter(l => l === '/cloud/').length, 1, '既有排除行被重复追加')
    assert.match(second.stdout, /vben/)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('项目根是普通文件时报受控错误，不抛裸栈', () => {
  const dir = mkdtempSync(join(tmpdir(), 'intent-notes-init-notdir-'))
  try {
    const file = join(dir, 'not-a-dir.txt')
    writeFileSync(file, 'x\n')
    const r = spawnSync('node', ['skills/intent-notes/scripts/init.ts', file], { encoding: 'utf8' })
    assert.equal(r.status, 1)
    assert.match(r.stderr, /不是目录/)
    assert.doesNotMatch(r.stderr, /ENOTDIR|scandir/, '不该把 Node 裸栈当报错')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('未知 --flag 报用法错误，不冒充路径', () => {
  const r = spawnSync('node', ['skills/intent-notes/scripts/init.ts', '--dryrun'], { encoding: 'utf8' })
  assert.equal(r.status, 1)
  assert.match(r.stderr, /未知参数/)
})

test('悬空 .git 文件不被当成已是仓库，骨架不落在假仓库里', () => {
  // 子模块/worktree 残留的 `.git` 文件会让 git 全面失败，骨架照写会让门禁 3 恒红
  const root = mkdtempSync(join(tmpdir(), 'intent-notes-dangling-'))
  try {
    writeFileSync(join(root, '.git'), 'gitdir: /nowhere/missing/.git/modules/cloud\n')
    const r = spawnSync('node', ['skills/intent-notes/scripts/init.ts', root], { encoding: 'utf8' })
    assert.equal(r.status, 1, `悬空 .git 被判为仓库并写了骨架：${r.stdout}`)
    assert.match(r.stderr, /无法识别|悬空/)
    assert.ok(!existsSync(join(root, '.agents', 'notes')), '骨架不该落在假仓库里')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('.agents 是普通文件时 fail-closed，且不留下半截骨架', () => {
  const root = mkdtempSync(join(tmpdir(), 'intent-notes-agentsfile-'))
  try {
    writeFileSync(join(root, '.agents'), 'not a dir\n')
    const r = spawnSync('node', ['skills/intent-notes/scripts/init.ts', root], { encoding: 'utf8' })
    assert.equal(r.status, 1)
    assert.match(r.stderr, /不是目录/)
    assert.ok(!existsSync(join(root, '.git')), '预检失败之前不该已经 git init')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('.gitignore 是目录时 fail-closed 且不抛裸栈', () => {
  const root = mkdtempSync(join(tmpdir(), 'intent-notes-gitignoredir-'))
  try {
    mkdirSync(join(root, '.gitignore'))
    const r = spawnSync('node', ['skills/intent-notes/scripts/init.ts', root], { encoding: 'utf8' })
    assert.equal(r.status, 1)
    assert.match(r.stderr, /不是普通文件/)
    assert.doesNotMatch(r.stderr, /EISDIR/, '不该把 Node 裸栈当报错')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('config.yml 是符号链接时 fail-closed，不把内容写到项目外', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'intent-notes-cfgline-'))
  const outside = mkdtempSync(join(tmpdir(), 'intent-notes-outside-'))
  try {
    mkdirSync(join(root, '.agents', 'intent-notes'), { recursive: true })
    writeFileSync(join(outside, 'target.yml'), 'untouched\n')
    try {
      symlinkSync(join(outside, 'target.yml'), join(root, '.agents', 'intent-notes', 'config.yml'), 'file')
    } catch {
      t.skip('本机不允许创建文件符号链接')
      return
    }
    const r = spawnSync('node', ['skills/intent-notes/scripts/init.ts', root], { encoding: 'utf8' })
    assert.equal(r.status, 1)
    assert.match(r.stderr, /符号链接|junction/)
    assert.equal(readFileSync(join(outside, 'target.yml'), 'utf8'), 'untouched\n', '项目外文件被改写')
  } finally {
    rmSync(root, { recursive: true, force: true })
    rmSync(outside, { recursive: true, force: true })
  }
})

test('更深层仓库被探测到，并在计划里点明要手工补条目', () => {
  // 只探一层是刻意的（自动猜项目结构会把依赖目录里的 .git 也当子仓库），
  // 但「漏了却不说」等于静默不完整——bootstrap 阶段 2 的人工补条目需要一条线索
  const root = mkdtempSync(join(tmpdir(), 'intent-notes-nested-'))
  try {
    mkdirSync(join(root, 'svc', 'order'), { recursive: true })
    git(join(root, 'svc', 'order'), 'init', '-q')
    mkdirSync(join(root, 'docs'))
    assert.deepEqual(detectNestedRepos(root, []), ['svc/order'], '深层仓库未被探测到')
    const r = spawnSync('node', ['skills/intent-notes/scripts/init.ts', root], { encoding: 'utf8' })
    assert.equal(r.status, 0, r.stderr)
    assert.match(r.stdout, /svc\/order/, `深层仓库被静默漏掉：\n${r.stdout}`)
    assert.match(r.stdout, /手工/, '未点明需要手工补条目')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('第一层子仓库内部不再深挖（那是该子仓库自己的事）', () => {
  const root = mkdtempSync(join(tmpdir(), 'intent-notes-nested-skip-'))
  try {
    mkdirSync(join(root, 'cloud', 'sub'), { recursive: true })
    git(join(root, 'cloud'), 'init', '-q')
    git(join(root, 'cloud', 'sub'), 'init', '-q')
    assert.deepEqual(detectSubRepos(root), ['cloud'])
    assert.deepEqual(detectNestedRepos(root, detectSubRepos(root)), [], '子仓库内部的仓库不该报给容器仓库')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
