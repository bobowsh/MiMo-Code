# MiMoCode 离线编译指南

## 环境要求

| 组件      | 版本      | 说明           |
| ------- | ------- | ------------ |
| Bun     | 1.3.14+ | 运行时和包管理器     |
| Node.js | 18+     | 可选，Bun 自带运行时 |
| Git     | 任意      | 可选，用于版本管理    |

## 目录结构

```
MiMo-Code/
├── packages/
│   └── opencode/          # CLI 核心包
│       ├── node_modules/  # 已安装的依赖
│       ├── src/           # 源码
│       ├── dist/          # 构建输出
│       └── script/        # 构建脚本
├── node_modules/          # 根级依赖（部分）
├── offline-build.bat      # Windows 一键编译
└── OFFLINE-BUILD.md       # 本文档
```

## 快速开始

### Windows

```cmd
# 方式1: 双击运行
offline-build.bat

# 方式2: 命令行
cd E:\work\MiMo-Code
$env:MIMOCODE_CHANNEL="latest"; bun run --cwd packages/opencode build --single --skip-install
```

### Linux / Mac

```bash
cd /path/to/MiMo-Code
MIMOCODE_CHANNEL=latest bun run --cwd packages/opencode build --single --skip-install
```

## 构建命令

### 构建当前平台（推荐）

```bash
MIMOCODE_CHANNEL=latest bun run --cwd packages/opencode build --single --skip-install
```

Windows PowerShell:

```powershell
$env:MIMOCODE_CHANNEL="latest"; bun run --cwd packages/opencode build --single --skip-install
```

输出位置: `packages/opencode/dist/mimocode-windows-x64/bin/mimo.exe`

### 构建所有平台

```bash
MIMOCODE_CHANNEL=latest bun run --cwd packages/opencode build
```

输出位置: `packages/opencode/dist/` 下按平台分目录

### 仅类型检查

```bash
bun run --cwd packages/opencode typecheck
```

## 关键参数说明

| 参数                 | 作用                  |
| ------------------ | ------------------- |
| `--single`         | 仅构建当前平台，跳过其他平台      |
| `--skip-install`   | 跳过依赖安装步骤（离线环境必须）    |
| `--baseline`       | 构建兼容旧 CPU 的版本       |
| `MIMOCODE_CHANNEL` | 构建频道，`latest` 为正式版本 |

## 离线环境配置

### 1. 确保依赖完整

项目拷贝到内网前，确保 `packages/opencode/node_modules/` 目录存在且完整。

关键依赖:

- `effect` - Effect 框架
- `@opentui/core` - TUI 渲染
- `@ai-sdk/*` - AI SDK
- `drizzle-orm` - 数据库 ORM

### 2. Bun 二进制

如果内网无法安装 Bun，可以将外网的 Bun 可执行文件一起拷贝：

```powershell
# 查找 Bun 安装位置
where bun

# 拷贝到项目目录
mkdir tools
copy "C:\Users\<user>\.bun\bin\bun.exe" tools\
```

然后在 PATH 中添加 tools 目录。

### 3. 构建验证

构建成功后，测试生成的二进制：

```cmd
packages\opencode\dist\mimocode-windows-x64\bin\mimo.exe --version
```

## 常见问题

### Q: 提示 "UNABLE_TO_VERIFY_LEAF_SIGNATURE"

这是网络问题，与离线构建无关。使用 `--skip-install` 参数跳过依赖安装。

### Q: 提示 "node_modules corrupted"

依赖链接损坏，重新安装：

```bash
bun install --force
```

### Q: 类型检查报错

检查 `tsconfig.json` 配置，确保 TypeScript 版本一致：

```bash
bun run --cwd packages/opencode typecheck
```

### Q: 构建输出在哪里？

```
packages/opencode/dist/
├── mimocode-windows-x64/     # Windows 64位
│   └── bin/
│       └── mimo.exe          # 可执行文件
├── mimocode-linux-x64/       # Linux 64位
├── mimocode-darwin-arm64/    # macOS ARM
└── ...
```

## 版本管理

通过 `MIMOCODE_CHANNEL` 环境变量控制构建频道和版本号：

| MIMOCODE_CHANNEL | 版本格式                       | 说明      |
| ---------------- | -------------------------- | ------- |
| `latest`         | `x.y.z`（从 package.json 读取） | 正式发布版本  |
| 其他值（如 `my-main`） | `0.0.0-<channel>-<sha>`    | 预览版本    |
| 未设置              | `0.0.0-<branch>-<sha>`     | 当前分支预览版 |

示例:

- `MIMOCODE_CHANNEL=latest` → `0.1.5`
- `MIMOCODE_CHANNEL=my-main` → `0.0.0-my-main-f9a4cae`

## 相关文件

- `packages/opencode/package.json` - 包配置和依赖
- `packages/opencode/script/build.ts` - 构建脚本源码
- `turbo.json` - Turborepo 任务配置
- `bun.lock` - 依赖锁定文件

---

最后更新: 2026-07-17
