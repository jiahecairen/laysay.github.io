# 夜猫公社历史图片按时间恢复（2026-11-28）

## 结果

- 操作前 Git 基线：`d4d578d`。
- 从 WordPress `uploads` 中识别出 125 张原图；尺寸后缀形如 `-300x200` 的自动缩略图不重复使用。
- 其中 47 张此前已由旧 Hexo 文章中的原始 URL 精确恢复。
- 本批新增 31 张高可信封面/开篇图片，分别写入 31 篇 WordPress 恢复文章。
- 余下 47 张原图没有自动插入，详见 `unmatched-original-images.csv`。
- Z-Blog 恢复文章中仍有 275 个旧图占位符。这些多数来自更早的外站资源，与本 WordPress `uploads` 目录没有可靠对应关系，因此没有猜测替换。

## 匹配原则

只有同时满足以下证据的图片才自动恢复：

1. WordPress 上传文件的原始修改时间与文章发布时间接近；
2. 文件名与标题/正文语义吻合，或图片画面中直接出现文章主题；
3. 图片不是站点 Logo、水印、主题背景或自动缩略图；
4. 不与已恢复的 47 张正文图片重复；
5. 文章不是空白草稿。

文章内加入了不可见标记：

`<!-- wp-recovery-image: chronology-20261128; confidence: high -->`

它便于以后精确定位本批修改，不影响网页显示。

## 文件说明

- `manifest.json`：31 项匹配的文章、时间差、证据、源/目标路径与修改前后 SHA-256。
- `before/`：31 篇文章修改前的逐文件副本。
- `unmatched-original-images.csv`：47 张暂不分配的原图及最近文章候选。
- `restore_by_chronology.py`：本批可审计的恢复程序；为避免重复插图，已经运行过的站点再次运行会主动停止。

恢复图片位于：

`source/images/wp-recovered/yemao-chronology-20261128/`

## 回退

推荐使用本批完成后的 Git 提交执行 `git revert <提交号>`，再运行 `npm run build`。这会撤销本批 31 篇文章、31 张源图片和审计文件，并重新生成网页；不需要回退更早的 WordPress/Z-Blog 恢复。

如果只需回退某一篇文章，可从 `before/wordpress-<ID>.md` 取回原文件，并删除 `manifest.json` 中对应的目标图片。回退前仍应先检查当前文件是否被再次编辑，以免覆盖新内容。
