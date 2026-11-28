#!/usr/bin/env python3
"""Restore high-confidence historical WordPress cover images.

The mapping is deliberately conservative. Every accepted image matches the
article by upload time and by either filename semantics or visible content.
Ambiguous site assets, empty drafts and unrelated media are excluded.
"""

from __future__ import annotations

import hashlib
import json
import re
import shutil
from datetime import datetime
from pathlib import Path


SITE = Path(__file__).resolve().parents[2]
UPLOADS = Path(
    "/Volumes/gy/个人文件/1.Myself/网站/夜猫公社【sqc.im】/"
    "源文件备份/备份2/htdocs/wp-content/uploads"
)
POSTS = SITE / "source/_posts/wp-recovered-wordpress-20261128"
ASSETS = SITE / "source/images/wp-recovered/yemao-chronology-20261128"
AUDIT = Path(__file__).resolve().parent
BEFORE = AUDIT / "before"
MARKER = "<!-- wp-recovery-image: chronology-20261128; confidence: high -->"


# (WordPress post id, original upload path, accessible alt text, evidence)
MAPPINGS = [
    (51, "2014/11/01.png", "异乡生活", "published within 6 minutes; solitary traveller image"),
    (120, "2014/11/StayHereForever.jpg", "Stay Here Forever", "published within 7 minutes; exact filename/title"),
    (126, "2014/11/SEO.jpg", "SEO", "published within 4 minutes; exact filename/title"),
    (135, "2014/11/xfqz.jpg", "心浮气躁", "published within 1 minute; filename initials"),
    (141, "2014/11/jycw.jpg", "经营错位", "published within 1 minute; filename initials"),
    (133, "2014/11/lpdc.jpg", "落魄大厨", "published within 22 minutes; exact filename/title and film still"),
    (165, "2014/11/btcg.jpg", "把想法写成草稿", "published within 5 minutes; writing desk image"),
    (169, "2014/11/daoban.jpg", "盗版与版权", "published within 2 minutes; filename semantics"),
    (230, "2014/11/yeyuan.jpg", "业缘", "published within 2 minutes; exact filename/title"),
    (239, "2014/12/zhaungbi.jpg", "穷与装", "published within 7 minutes; filename semantics"),
    (243, "2014/12/sangxin.jpg", "桑心", "published within 9 minutes; exact filename/title"),
    (273, "2014/12/zuobokedehuaichu.jpg", "做博客的坏处", "published within 1 minute; exact filename/title"),
    (277, "2014/12/youqinglianjie.jpg", "友情链接", "published within 34 minutes; exact filename/title"),
    (288, "2014/12/jinqijianshenxinde.jpg", "近期健身心得", "published within 76 minutes; exact filename/title"),
    (298, "2014/12/kcdxz.jpg", "快餐店选址", "published within 15 minutes; filename initials"),
    (301, "2014/12/kdcydddszmsd.jpg", "开店创业", "published within 67 minutes; filename initials"),
    (324, "2014/12/beipiaoyizu.jpg", "北漂一族", "published within 22 minutes; exact filename/title"),
    (333, "2014/12/sdjdgd.jpg", "圣诞节的孤单", "published within 8 minutes; filename initials"),
    (336, "2014/12/hKViPxgDRGuiGns6wv5S_IMG_5317.jpg", "爱与牺牲", "published within 5 minutes; same upload session"),
    (330, "2014/12/weizhuang.jpg", "伪装", "published within 3 minutes; filename and chameleon match article theme"),
    (346, "2014/12/wxmp.jpg", "我要买票", "ticket image matches train-ticket article; uploaded two days later"),
    (379, "2014/12/2014LOGO.jpg", "我的 2014", "published within 58 minutes; exact filename/title"),
    (408, "2015/01/10203536_161311658136_2.jpg", "丹麦", "Danish flag and location match article; same week"),
    (435, "2015/01/0f2717430cf3fb179cca8e4d7ddf4d88.jpg", "折腾后的休息", "published within 58 minutes; sleeping-cat image matches text"),
    (444, "2015/01/2.gif", "夜猫", "cat-eye animation matches cat article; same upload period"),
    (462, "2015/02/xc.jpg", "面香小厨", "image visibly shows 面香小厨; same day"),
    (487, "2015/02/photo-1417024321782-1375735f89w87.jpg", "阅读与写作", "reading image matches writing article; same publication period"),
    (528, "2015/03/mkzjt.jpg", "新店开张", "restaurant queue image; uploaded one day before post"),
    (534, "2015/04/ergmt.jpg", "恶人谷店面", "image visibly shows 恶人谷; published within 1 hour"),
    (547, "2015/04/IMG_1158.jpg", "恶人谷名片", "article says the card is shown above; same upload session"),
    (585, "2015/09/bidian.jpg", "闭店", "closed sign matches article conclusion and upload month"),
]


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def frontmatter_value(text: str, key: str) -> str:
    match = re.search(rf'(?m)^{re.escape(key)}:\s*["\']?(.*?)["\']?\s*$', text)
    if not match:
        raise RuntimeError(f"Missing frontmatter key {key}")
    return match.group(1).rstrip("\"'")


def main() -> None:
    if not UPLOADS.is_dir():
        raise SystemExit(f"Uploads directory not found: {UPLOADS}")

    ASSETS.mkdir(parents=True, exist_ok=True)
    BEFORE.mkdir(parents=True, exist_ok=True)
    records = []

    for post_id, relative_image, alt, evidence in MAPPINGS:
        post = POSTS / f"wordpress-{post_id}.md"
        source = UPLOADS / relative_image
        target = ASSETS / relative_image
        if not post.is_file() or not source.is_file():
            raise RuntimeError(f"Missing required source: {post if not post.is_file() else source}")

        original = post.read_text(encoding="utf-8")
        if frontmatter_value(original, "recovery_source_id") != str(post_id):
            raise RuntimeError(f"Post id mismatch: {post}")
        if MARKER in original:
            raise RuntimeError(f"Already restored: {post}")

        backup = BEFORE / post.name
        if backup.exists() and sha256(backup) != sha256(post):
            raise RuntimeError(f"Conflicting backup: {backup}")
        if not backup.exists():
            shutil.copy2(post, backup)

        parts = original.split("---", 2)
        if len(parts) != 3 or parts[0] != "":
            raise RuntimeError(f"Unexpected frontmatter structure: {post}")
        public_path = "/images/wp-recovered/yemao-chronology-20261128/" + relative_image
        inserted = f"\n{MARKER}\n![{alt}]({public_path})\n\n"
        updated = parts[0] + "---" + parts[1] + "---" + inserted + parts[2].lstrip("\n")

        target.parent.mkdir(parents=True, exist_ok=True)
        if target.exists() and sha256(target) != sha256(source):
            raise RuntimeError(f"Conflicting target asset: {target}")
        if not target.exists():
            shutil.copy2(source, target)
        post.write_text(updated, encoding="utf-8")

        published = datetime.strptime(frontmatter_value(original, "date"), "%Y-%m-%d %H:%M:%S")
        uploaded = datetime.fromtimestamp(source.stat().st_mtime)
        records.append(
            {
                "post_id": post_id,
                "post": str(post.relative_to(SITE)),
                "title": frontmatter_value(original, "title"),
                "published_at": published.isoformat(sep=" "),
                "image_source": str(source),
                "image_upload_mtime": uploaded.isoformat(sep=" "),
                "time_delta_hours": round((uploaded - published).total_seconds() / 3600, 3),
                "image_target": str(target.relative_to(SITE)),
                "image_sha256": sha256(source),
                "post_before_sha256": sha256(backup),
                "post_after_sha256": sha256(post),
                "confidence": "high",
                "evidence": evidence,
            }
        )

    manifest = {
        "batch": "yemao-chronology-20261128",
        "created_at": datetime.now().astimezone().isoformat(),
        "git_baseline": "d4d578d",
        "count": len(records),
        "records": records,
    }
    (AUDIT / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(f"Restored {len(records)} high-confidence images.")


if __name__ == "__main__":
    main()
