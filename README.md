# DSH-会话颜色

为 [DeepSeek Harness（DSH）](https://github.com/deepseek-ai/deepseek-harness) 的会话列表增加醒目的优先级标记，让长列表中的重点会话一眼可见。

- 🔴 **重要**：会话标题变红（`#ff6b6b`）
- 🟢 **抓紧推进**：会话标题变绿（`#4ade80`）
- ⚪ **取消标记**：恢复默认标题颜色

> npm 包名 / GitHub 仓库名使用小写 ASCII：`dsh-session-colors`；对用户显示的插件名称是 **DSH-会话颜色**。

## 效果与用法

在左侧会话行或当前会话标题上**右键**：

| 菜单项 | 效果 |
|---|---|
| 标为重要 | 该会话标题变红 |
| 标为抓紧推进 | 该会话标题变绿 |
| 取消标记 | 仅在该会话已有标记时出现，点击后恢复默认颜色 |

- 红、绿为**互斥单选**：红色会话再点“标为抓紧推进”会变成绿色，反之亦然。
- 只改变左侧会话列表的**标题文字颜色**；背景、图标、时间、置顶、未读状态不受影响。
- 标记按会话 ID 保存，**改名、置顶、归档、重启 DSH 都不会丢失**。
- 标记保存在本机浏览器配置（`localStorage`）中，**不会跨设备云同步**；每台设备各自标记。
- 可在多个 DSH 窗口间同步（同一浏览器配置下通过 `storage` 事件刷新）。

## 安装

要求 **DSH `>=0.3.0-rc.3 <0.4.0-0`**。已在 Windows 桌面版 DSH `0.3.0-rc.3` 上验证；纯 JavaScript，无依赖、无需构建、无安装脚本。

### 方式一：DSH 插件管理 / 插件市场（推荐）

把下面这个 Git 仓库地址添加为插件来源并安装：

```text
https://github.com/guopeng19810729-droid/dsh-session-colors
```

或使用 `github:` 简写：

```text
github:guopeng19810729-droid/dsh-session-colors
```

安装完成后按 DSH 提示重载界面或重启应用。

### 方式二：命令行安装

profile 名按实际使用的环境替换（桌面版通常是 `desktop`，纯 Web/CLI 可用你自己的 profile）：

```sh
dsh plugin --profile desktop add github:guopeng19810729-droid/dsh-session-colors
```

也可以直接使用完整 Git 地址：

```sh
dsh plugin --profile desktop add https://github.com/guopeng19810729-droid/dsh-session-colors
```

卸载：

```sh
dsh plugin --profile desktop remove dsh-session-colors
```

> 桌面版通常已自带 DSH 运行时；如果你的 `dsh` 命令来自普通 npm 全局安装，请用插件管理界面，或使用桌面版内置的命令行入口管理 `desktop` profile。

## 从热补丁迁移

此前在 DSH `0.3.0-rc.3` 上验证过同功能的热补丁（直接改 `dsh-client-ui-open-in-app/lib/client.js`）。正式插件与热补丁使用同一个存储键 `dsh.session-marks.v1`，**已有标记会保留**。

迁移步骤：

1. 安装本插件并重启；
2. 还原 `dsh-client-ui-open-in-app/lib/client.js` 的原始文件（移除热补丁中的 `dshSessionMarksApply`）；
3. 再次重启确认菜单只出现一份“标为重要 / 标为抓紧推进 / 取消标记”。

## 兼容性与原理

- 通过 DSH 的 `ctx.contextMenus.register` 给 `session` 和 `sessionHeader` 两个目标注册菜单动作。
- 通过官方会话行的稳定属性 `data-row-key="session:<sessionId>"` 找到会话；只对已标记的行设置 `data-dsh-session-mark`，再由注入的 CSS 改变第二个 `span`（标题）的颜色。
- 不修改 DSH 安装目录、不修改其他插件文件、不发起网络请求、不上传任何数据。
- 依赖官方会话行的当前 DOM 结构（`span:nth-of-type(2)` 为标题）以及菜单 `MenuAction` 的 `label/run` 字段。如果未来 DSH 大版本改动这些内部结构，菜单仍可用但标题可能不再变色；届时需要适配。
- 暂只染侧栏会话行；归档页搜索结果、顶部历史标题等其它位置不在第一版范围内。
- 没有原生勾选状态字段，因此用“取消标记”显式取消。

## 开发与测试

没有构建步骤，`client.js` 就是可发布的浏览器模块。

```sh
node --check client.js
node --test
```

目录：

```text
dsh-session-colors/
├── package.json       # dsh.bundle + dsh.client 清单，engines.dsh
├── cordis.patch.yml   # 组合包层：插入 dsh-session-colors
├── index.js           # Host 空壳（功能全在前端）
├── client.js          # 浏览器端菜单 / 着色 / localStorage
├── icon.svg           # 插件图标
├── test/client.test.cjs
├── README.md
└── LICENSE
```

## License

MIT
