# 请注意，模组由AI辅助生成！
### 作者只是一个没时间没经历没技术的高中生，平时爱玩Mindustry,觉得埃里克尔手动微操攻城很艰难，于是让AI写了这个模组，将飞机带到防空外就可以不管了。为了方便大家检索放在了GitHub,希望模组浏览器能发现吧～
# 全单位原地驻守 / Hold Position For All Units

给 **Mindustry v8（Build 159+）** 的每一种单位加一个真正能用的「原地驻守」姿态：
飞机、机甲、坦克、船、支援机都可以停在原地，只打射程内的目标，不再自己冲进防空炮火里。

> 类型：纯脚本模组（`scripts/main.js`），无 Java 依赖、无 `extend()` / `JavaAdapter`，安卓 / 桌面 / iOS 通用
> 当前版本：`1.1.0`

---

## 它解决什么问题

原版 `mindustry.ai.UnitStance` 里确实有 `holdPosition`，但它**只被建造 AI（`BuilderAI`）和维修 AI（`RepairAI`）读取**，
战斗 AI（`CommandAI`）完全不看它。所以直接在数据补丁里给单位加这个姿态，按钮点下去没有任何效果。

本模组做两件事：

1. 在 `ContentInitEvent` 时把 `holdPosition` 写进每一种单位的 `stances`，指令栏出现按钮；
2. 每帧在 AI 之前接管带 `CommandAI` 的单位：撤掉它的**移动指令来源**（`attackTarget` / `targetPos` / `commandQueue`），
   并临时关掉「追击目标」姿态。单位于是不再产生任何"想往前走"的加速度。

射程判定、瞄准、开火全部还是原版的 `AIController.updateWeapons` 在处理，所以只打射程内的目标。

---

## 1.1.0 修好了什么：碰撞手感

### 老版本的三个硬伤

| 老代码 | 后果 |
| --- | --- |
| 被挤开超过 0.75 格就 `u.x = anchor.x` 瞬移回原位 | 瞬移回的位置往往还压着对方，下一帧继续被推开 → 每 3 帧来回弹 = **抽搐** |
| 每 3 帧 `u.vel.setZero()` | 单位有速度却没位移，腿 / 螺旋桨动画继续转 → **看起来在挣扎** |
| 每 3 帧清一次 `attackTarget` 用"打架"方式压制 AI | 目标反复清空重建，炮塔瞄准抖动 |

### 现在的做法（和原版维修单位对齐）

原版 `RepairAI` 在 `holdPosition` 下**什么都不做**——不下 `moveTo` 指令、也不碰速度和坐标，
单位被撞开纯粹由引擎的碰撞物理处理。v8 的碰撞是 `mindustry.async.PhysicsProcess`：
把单位当成按质量加权的圆，逐帧把互相穿插的一对软推开（位移除以 `1.25` 做柔化），
所以原版维修单位被撞时是"软糖"而不是"铁桩"。

本模组照抄这个思路：

- **绝不瞬移**，也不每帧清零速度，位移完全交给碰撞物理；
- 每帧只撤掉 AI 的移动意图（清指令 + 关追击），目标 `target` 不动，所以照常瞄准开火；
- 刚点驻守还在滑行时做**柔性刹车**（每帧保留 92% 速度，半秒左右滑停），不是硬停；
- 停稳后在 `DEADZONE`（默认 1 格）范围内脚本一动不动，被友军挤开就是纯物理的软滑；
- 只有被挤到 1 格以外，才用**速度**（不是坐标）慢慢走回原位，越靠近越慢，到边缘自然停住。

### 顺带兼容的坑

- `flare / horizon / quad` 这三种 `circleTarget` 单位会自己往切向加速绕圈，单独做了轻量抑制（每帧速度 ×0.5），
  否则它们会在驻守时绕着目标兜圈子。
- 单位 id 会被回收复用，状态表里存了单位引用做校验，不会把新单位拉到旧锚点。

---

## 安装
建议：选择从Github导入 [导入网址](https://github.com/Robert-qm/Mindustry-Hold-Position-For-All-Units) 有更新支持～

或者

1. 把仓库打包成 zip（或直接用 Release 里的 zip），**不要解压**；
2. 游戏主菜单 →「模组」→「导入模组」→ 选 zip；
3. 列表中出现「全单位原地驻守」后确认启用，按提示重启游戏。

手动打包时注意：`mod.hjson` 必须在 zip 根目录，不能套一层文件夹。

## 使用

1. 框选单位 → 指令栏底部出现「原地驻守」（效果圈图标）→ 点击；
2. 单位固定在当前位置，之后无论怎么右键敌人都不会前冲，只对射程内目标开火；
3. 要换位置：先关掉驻守，移动完再打开（驻守状态下移动指令会被忽略）。

> 驻守期间指令栏里的「追击目标」会被临时关闭（就是它在每帧下发"冲上去"的指令），
> 取消驻守时会自动还原成你原本的设置。

### 起源终关（Erekir · Origin）打法

1. 让 T4 飞机 `obviate`（湮灭）停在敌方色散 / 折磨的射程之外；
2. 框选全部飞机 → 开「原地驻守」；
3. 飞机只在自身射程内输出，不会再被拖进防空火力网。

## 手感调参

参数都在 `scripts/main.js` 顶部，改完重启游戏即可：

| 参数 | 默认 | 作用 |
| --- | --- | --- |
| `BRAKE` | `0.92` | 停稳前的柔性刹车，每帧保留的速度比例。调小停得更快、更硬 |
| `SETTLE_RATIO` | `0.05` | 速度低于自身航速的该比例时算"停稳" |
| `DEADZONE` | `1.0` | 允许被推开的自由位移（格），此范围内完全交给碰撞物理 |
| `RETURN_SPEED` | `0.5` | 回位速度 = 单位自身航速 × 该系数，调 0 即完全不回位 |
| `CIRCLE_DAMP` | `0.5` | `circleTarget` 单位的切向自推抑制 |

想要 **100% 原版维修单位手感**（被撞开就停在原地不回来），把 `RETURN_SPEED` 设成 `0`。

## 已知限制

- 多人服务器需要服务端也装，客户端单独装不生效；
- 只接管「可被玩家指挥的单位」（`CommandAI`），敌方 AI 单位不受影响；
- 驻守是站桩：不会自己躲子弹、不会绕后，也不支持边走边打；
- 采矿 / 维修 / 重建这类「指令」（`UnitCommand`）自带的 AI 里，只有建造与维修 AI 会读驻守姿态，
  采矿 AI（`MinerAI`）仍然会跑向矿脉——需要站桩时请先切回移动指令；
- 游戏版本低于 v8 时脚本静默失效，并在控制台打印提示。

---

## 发布到游戏内模组浏览器

模组浏览器读的是 [`Anuken/MindustryMods`](https://github.com/Anuken/MindustryMods) 自动生成的 `mods.json`，
**没有人工提交入口**，官方 README 明确写了不要提 PR，仓库满足条件就会被自动收录（每几小时刷新一次）。

收录判定条件（本仓库已全部满足）：

- [x] `mod.hjson` 在仓库**根目录**（也可以放 `assets/`）；
- [x] 仓库是 public，并打上 topic **`mindustry-mod`**（不要用 `mindustry-mod-v6` / `-v7`，会被忽略）；
- [x] `minGameVersion` ≥ `136`（本模组为 `159`）；
- [x] `version` 是合法的三段 semver（`1.1.0`），否则更新检查会失效；
- [x] 元数据无不雅词汇（违规会被永久拉黑，且无申诉）。

操作步骤：

1. 把这个文件夹推到 GitHub 的 **public** 仓库（`mod.hjson`、`scripts/`、`icon.png` 在根目录）；
2. 仓库首页 → About 齿轮 → Topics 添加 `mindustry-mod`；
3. 等几小时，模组浏览器里搜「全单位原地驻守」或仓库名即可。

其他注意：

- **JS 模组下载的是默认分支的最新 commit**，不需要打 release；反过来说 push 到 `main` 即对所有玩家生效，建议开 `dev` 分支开发；
- `name` 会转成 internalName（小写 + 连字符），不能与已收录模组重名；
- 想从浏览器隐藏：给 `mod.hjson` 加 `hideBrowser: true`（这是收录端字段，游戏本体不读它）。

### 版本号建议

改完代码记得同时升 `mod.hjson` 里的 `version`，否则玩家的更新检查不会认为有新版本。

## 原理速查

- 姿态定义：`core/src/mindustry/ai/UnitStance.java`
- 单位姿态列表与 `init()` 默认分配：`core/src/mindustry/type/UnitType.java`（`stances` 字段、`getUnitStances`）
- 战斗 AI：`core/src/mindustry/ai/types/CommandAI.java`（`attackTarget` / `targetPos` / `commandQueue` 就是"移动指令"的全部来源）
- 原版参照实现：`core/src/mindustry/ai/types/RepairAI.java`（`boolean hold = hasStance(UnitStance.holdPosition)` 之后直接跳过 `moveTo`）
- 单位碰撞物理：`core/src/mindustry/async/PhysicsProcess.java`（质量加权、`scl = 1.25` 软化推开）
- 速度积分与阻力：`core/src/mindustry/entities/comp/VelComp.java`（`move(vel * Time.delta)`、`vel.scl(1 - drag * Time.delta)`）

## 更新日志

- `1.1.0` — 重写驻守接管逻辑：去掉瞬移与速度清零，改为"撤掉移动意图 + 柔性刹车 + 速度回位"，
  碰撞手感对齐原版维修单位；修掉 `circleTarget` 单位绕圈；补 `mod.hjson` 规范字段。
- `1.0.0` — 首个版本：为所有单位补 `holdPosition` 姿态并强制站桩。

## 许可

MIT，见 `LICENSE`。
