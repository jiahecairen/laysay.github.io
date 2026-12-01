---
name: laysay-tags-category
description: LaySay 标签与分类：生成 2–5 个小写英文标签 + 从既有分类选一个，并补标签翻译词典。触发：标签、tags、分类、category。
whenToUse: 当需要给文章生成或确认标签和分类时使用；laysay-publish 生成发布版前也会用到。
---

# 标签 + 分类

## 标签（tags）
- 数量 2–5 个；小写英文；YAML 列表，两层缩进（`  - tag`）；不带 `#`。
- 具体、克制、可检索的概念词；不堆泛词（life、daily、thoughts 之类），不复述标题。
- 每个新标签必须补翻译词典：读 `themes/maupassant/data/tag-translations.json`，加入
  `"<tag>": ["English display", "中文显示"]` 后写回；保留全部既有条目，保持 JSON 合法；已存在的标签不重复加。

## 分类（category）
只用一个既有分类。当前线上实际值（2026-11 核实，以 `source/_posts/` 现有 front matter 为准）：
- `Essays` — 随笔：有观点的个人文章
- `Thinks` — 随想：思想探索
- `Diray` — 日记：当下记录。注意：线上实际拼写就是 `Diray`（sic），不要“纠正”成 Diary
- `公务员考试` — 既有中文分类，只用于该类文章

决定顺序：用户指定 > 文章目的 > 既有同类文章惯例 > 拿不准就列 2–3 个候选问作者。
- 不创建新分类；不用中文显示名当 category（除既有 `公务员考试`）。
- 边界参考：记录当下 → Diray；有明确观点的完整文章 → Essays；对一个问题的思想探索 → Thinks；批评公共事务 → 视既有同类文章惯例。
- 用户明确要求新分类时：先说明站点规范禁止新增分类，再问是否仍要加（新增需要同时改主题翻译词典，风险用户承担）。
