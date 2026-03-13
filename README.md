# FastRead

<p align="center">
  <strong>面向个人科研用户的 AI 论文阅读助手</strong>
</p>

<p align="center">
  [English](README_EN.md)
</p>

---

## 项目概述

FastRead 是一款面向个人科研用户的桌面论文阅读工具，基于 Electron + React + TypeScript 构建，支持 OpenAI 兼容 API。围绕单篇论文完成：导入管理、多区域 AI 翻译、问题记录与沉淀、基于整篇 PDF 的上下文问答。

**技术栈**：Electron 40 · React 19 · TypeScript · Vite 6 · Tailwind CSS · OpenAI 兼容 API

---

## 下载与安装

### 预编译版本

在 [Releases](https://github.com/xinxin40/FastRead/releases) 页面下载对应平台的安装包：

| 平台 | 文件 |
|------|------|
| Windows | `FastRead-Setup-x.x.x.exe`（安装版）或 `FastRead-x.x.x.exe`（便携版） |
| macOS | `FastRead-x.x.x.dmg` |
| Linux | `FastRead-x.x.x.AppImage` |

### 从源码运行

```bash
git clone https://github.com/xinxin40/FastRead.git
cd FastRead
cnpm install
npm run dev
```

---

## 操作手册

### 一、配置页（Settings）

首次启动需完成配置：

- **Reading Root Directory**：论文存放根目录（PDF、questions.md、notes.md）
- **Internal Data Directory**：内部数据目录（metadata、chats、captures 等）
- **Base URL**：OpenAI 兼容 API 地址
- **API Key**：API 密钥
- **Default Model / Translation Model / Chat Model / Summary Model**：各功能使用的模型
- **HTTP Proxy**（可选）：代理地址，用于 arXiv 下载加速

### 二、论文首页（Library）

- **导入论文**：点击「Import via arXiv」→ 粘贴 arXiv 链接（如 `https://arxiv.org/abs/2401.12345`）→ 等待下载完成
- **搜索**：顶部搜索框输入标题、作者或关键词
- **打开论文**：点击论文卡片进入阅读页

### 三、论文阅读页

**布局**：左侧 PDF 阅读区，右侧功能面板（PDF | Translation | Questions | AI Chat | History）

**PDF 操作**：
- 缩放：`Ctrl` + 滚轮
- 翻页：底部悬浮栏
- 搜索：顶栏搜索图标，输入关键词后上下键切换结果

**标注与翻译**：
1. 切换至 **Annotate** 面板 → 点击「Start Session」
2. 在 PDF 上**左键拖动**框选区域（可多选）
3. 点击「Next Group」下一轮，或「Translate New」翻译新增、「Translate All」翻译全部
4. 切换至 **Translation** 面板查看译文，悬浮可高亮 PDF 对应区域
5. 支持 LaTeX 公式渲染

**问题快速记录（两种方式）**：
| 方式 | 操作 |
|------|------|
| PDF 截图引用 | 按住 `Alt` + 左键拖动框选 → 输入问题 → 保存 |
| 文本引用 | 在 Translation 面板按住 `Alt` 选中文字 → 输入问题 → 保存 |

**问题列表**：引用/问题/回答可展开收起，双击回答可编辑，点击「跳转 AI」自动填入 Chat 面板。

**AI Chat**：新建会话、发送消息、支持图片/PDF 附件，可从 Questions 跳转带入引用与问题。

---

## 已完成功能

- [x] 论文首页：一键导入 arXiv、搜索、卡片列表
- [x] 配置页：目录、API、模型、代理配置
- [x] 论文阅读页：PDF 渲染、缩放、翻页、搜索
- [x] 标注：矩形框选、多轮次、颜色分组
- [x] 翻译：流式输出、LaTeX 渲染、悬浮联动
- [x] AI Chat：会话管理、流式问答、附件上传
- [x] 问题快速记录：PDF 截图引用、文本引用两种方式
- [x] 问题跳转 AI：一键将引用与问题填入 Chat

---

## 未完成功能

- [ ] 问题相关对话记录一键查找
- [ ] 引用匹配与跳转定位
- [ ] questions.md 文件监听与自动同步
- [ ] 一句话总结生成
- [ ] 其他体验优化

---

## 开发与打包

```bash
cnpm install
npm run dev      # 开发模式
npm run dist     # 打包（输出到 release/）
```

---

## License

[MIT](LICENSE) © FastRead Contributors
