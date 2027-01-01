# Wordbook · 英语单词本

> 创作者：**lei**

一个简洁的英语单词学习网站：点击单词查看**英文释义**和例句，支持搜索、收藏和学习进度记录。

## 功能

- 收录约 **3176** 个高中常用英文单词
- 点击单词查看英文/中文释义、例句、同义词
- 首页和详情页都可以一键切换 **English / 中文** 释义模式
- 支持按单词或英文释义搜索
- 支持「全部 / 未学 / 已学 / 收藏 / 教材」筛选
- 标记已学、收藏单词，学习进度保存在浏览器本地
- 教材词汇带有 `U4` / `U5` 标记（来自人教版选必一 U4/U5 的相关词汇）
- 响应式布局，支持深色/浅色模式

## 本地预览

在网站目录执行：

```bash
python3 -m http.server 8080
```

然后打开：<http://localhost:8080>

也可以直接双击 `index.html` 打开，词库数据已经内嵌在 `data/words.js` 中。

## 部署到公开服务器

这是一个纯静态网站，不需要构建，也不需要后端：

- 把整个文件夹上传到服务器任意 Web 目录，确保 `index.html` 是首页；
- 或使用 GitHub Pages、Vercel、Netlify、Cloudflare Pages 等静态托管服务；
- 页面使用 hash 路由（例如 `#/word/abandon`），不需要配置服务器重写规则。

### GitHub Pages 示例

1. 新建仓库，把本文件夹内的文件上传到仓库根目录；
2. 在仓库 Settings → Pages 中选择部署分支；
3. 保存后等待生成公开链接。

## 数据说明

- 英文释义与例句来自 **WordNet 3.0**（Princeton University），使用条款见 `LICENSE-WordNet.txt`。
- 中文释义来自原高中词表及教材数据。
- 词库文件：`data/words.js`。
- 每个词条的结构：

```js
{
  word: "abandon",
  zh: "n. 放任；狂热\nvt. 遗弃；放弃",
  meanings: [
    { pos: "verb", definition: "...", examples: ["..."] }
  ],
  synonyms: ["..."],
  units: []
}
```

- 学习记录保存在当前浏览器的 `localStorage`：
  - `wordbook.learned.v1`：已学单词
  - `wordbook.favorites.v1`：收藏单词
  - `wordbook.theme`：深浅色偏好

> 学习记录只保存在当前浏览器中，不会自动跨设备同步。如果需要在不同设备之间同步，需要再接入账号和后端数据库。

## 文件结构

```
english-learning-site/
├── index.html
├── assets/
│   ├── style.css
│   └── app.js
├── data/
│   └── words.js
├── README.md
└── LICENSE-WordNet.txt
```
