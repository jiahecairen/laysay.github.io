---
name: laysay-publish
description: LaySay 发布到 Hexo：重读发布规范 + 8 项验收自检 + 用户确认门控，生成 source/_posts 最终文件。触发：发布、publish、定稿、上线。
whenToUse: 当用户要求把文章发布、定稿或生成发布版文档时使用。未经用户明确确认不得写文件。
---

# 发布（定稿 → source/_posts/）

## 铁律
1. 生成任何正式发布文档之前，必须重新读取全文：
   `/Users/rain/Library/CloudStorage/OneDrive-个人/Artical/prompts/LaySay_Hexo_Publishing_Rules.md`
   并以其为最终依据（本说明与其冲突时以规范文件为准，作者当前指令最高）。
2. 发布 = 把最终 `.md` 写入 `source/_posts/`。未经用户明确确认（ask_user_question），不写文件。
3. 没有实际运行 Hexo 构建并验证，不得宣称“已发布 / 已上线 / 渲染成功 / 播放器已实测”。
4. 不猜事实、日期、分类、歌曲 ID；缺什么问作者，待确认的日期只能留 `date: null`。

## 流程
1. 重读发布规范（上面路径，全文）。
2. 核对定稿：英文标题（自然、双引号）、title_zh（作者原话）、日期、英文正文、中文定稿（完整）、是否需要音乐播放器。去除 `{}` 修订标记、批注、评分，不擅自重新润色。
3. 构造文件（无音乐版）：

```
---
title: "English title"
title_zh: "中文标题"
date: 2026-01-01 12:30:00
tags:
  - english-tag
  - another-tag
category: Essays
---

English paragraph one.

English paragraph two.

<details>
<summary>Chinese version</summary>

中文段落一<br>
中文段落二<br>

</details>
```

   - front matter 固定 5 字段、固定顺序：title → title_zh → date → tags → category。不加其他字段（尤其不要 primary_language）。
   - 标题用双引号；tags 为 2–5 个小写英文列表（规则见 laysay-tags-category）；category 只能是一个既有值，拿不准先问作者。
   - date 格式 `YYYY-MM-DD HH:mm:ss`（24 小时）。date 是发布元数据，不是事件时间：用户给的元数据优先；只给到小时时补合理的非整点分钟/秒；只对待确认草稿允许 `date: null`；不伪造历史日期。
   - 英文正文段落之间空一行；`<summary>Chinese version</summary>` 逐字保留；中文普通段末尾 `<br>`；代码/引用块内不加 `<br>`；全文不混排中英。
4. 音乐播放器：默认不加。仅当「文章明显涉及需要配音乐 且 作者在本次任务中给出网易云歌曲链接或数字 ID」同时满足才加。只取歌曲数字 ID（忽略 userid；歌单/歌手链接无效；不猜 ID）。两个语言区域各放一个内容完全相同的播放器（英文区顶部；中文区在 `<summary>` 之后），HTML 逐字为：
   `<iframe frameborder="0" width="100%" height="86" src="https://music.163.com/outchain/player?type=2&amp;id=<ID>&amp;auto=0&amp;height=66"></iframe>`
   保留 `&amp;`、`auto=0`、属性顺序；不要转义或包进代码围栏。
5. 文件名：英文标题 slug（连字符分隔、无音调）`.md`，写入 `source/_posts/`；不改名既有文件。
6. 逐项执行验收清单：
   - [ ] 文件从 `---` 开始，YAML 合法，字段顺序正确。
   - [ ] 日期来源明确；待确认的日期、分类或歌曲 ID 未被伪装成已确认值。
   - [ ] 标题双引号正确，标签为英文 YAML 列表，分类只有一个且已存在。
   - [ ] 英文在前，中文全文在 `<details>` 内；折叠标题、空行及 `<br>` 正确。
   - [ ] 中文定稿完整，无编辑批注、评分、未授权改写或遗留修订标记。
   - [ ] 无音乐时没有 iframe；有音乐时双语两处 iframe 内容一致，ID 正确、`auto=0`、未转义或包入代码围栏。
   - [ ] 文件编码正确（UTF-8 无 BOM、LF），能作为 Hexo Markdown 源文件读取。
   - [ ] 未实际运行 Hexo 构建时，不宣称页面、折叠区或音乐播放器已实测成功。
7. 有新标签时，按 laysay-tags-category 规则补 `themes/maupassant/data/tag-translations.json`。
8. 把最终全文（或文件路径 + 关键部分）展示给作者，用 ask_user_question 请求确认；确认后才写入 `source/_posts/`。
9. 写入后只说“文件已写入”；用户要求时才运行 `hexo clean && hexo generate` 验证渲染。
