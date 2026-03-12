# Inspire Recorder

跨平台桌面应用，用于随时捕获屏幕文字/图片灵感，结合本地 SQLite 持久化、LLM 自动分析总结、后端同步与区间定时总结邮件推送。

## 项目结构

```
inspire-recorder/
├── apps/
│   ├── desktop/          # Electron + React + TypeScript 前端
│   └── server/           # NestJS 后端
├── packages/
│   └── shared/           # 共享 TypeScript 类型定义
├── package.json          # pnpm workspace 根
└── pnpm-workspace.yaml
```

## 快速开始

### 前置要求

- Node.js >= 18
- pnpm >= 8
- PostgreSQL（后端用）

### 安装依赖

```bash
pnpm install
```

### 前端开发

```bash
# 构建共享类型包
pnpm build:shared

# 启动 Electron 开发模式
pnpm dev:desktop
```

### 后端开发

```bash
# 配置环境变量
cp apps/server/.env.example apps/server/.env
# 编辑 apps/server/.env 填入数据库连接等配置

# 启动后端开发模式
pnpm dev:server
```

## 主要功能

- **文字捕获**：选中任意文字后出现 Record 按钮，一键记录到本地 SQLite
- **图片捕获**：检测剪贴板图片自动记录
- **LLM 分析**：每条记录自动调用 LLM 生成约 200 字深度分析（支持后端/本地双模式）
- **时段筛选**：按 Today/3天/周/半月/月/季/年 查看记录
- **全文搜索**：基于 SQLite FTS5 的实时全文检索
- **数据同步**：MessagePack 编码，高效上下行同步
- **区间总结**：日/周/半月/月/季/年 自动生成总结并发送邮件

## 技术栈

### 前端
- Electron + electron-vite + React + TypeScript
- TailwindCSS + shadcn/ui
- better-sqlite3（本地存储）
- uiohook-napi（全局鼠标事件）
- Zustand（状态管理）

### 后端
- NestJS + TypeORM + PostgreSQL
- JWT 认证
- @anthropic-ai/sdk + OpenAI SDK（LLM 抽象层）
- nodemailer（邮件）
- MessagePack（数据同步编解码）
