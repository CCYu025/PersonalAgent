from fastapi import APIRouter
from pydantic import BaseModel
from database import get_db
from services.claude_service import get_client

router = APIRouter(tags=["settings"])


class SettingsBody(BaseModel):
    profile: str


@router.get("/settings")
def get_settings():
    with get_db() as conn:
        rows = conn.execute("SELECT key, value FROM settings").fetchall()
    return {r["key"]: r["value"] for r in rows}


@router.put("/settings")
def update_settings(body: SettingsBody):
    with get_db() as conn:
        old = conn.execute(
            "SELECT value FROM settings WHERE key = 'profile'"
        ).fetchone()
        old_value = old["value"] if old else ""
        conn.execute(
            "UPDATE settings SET value = ?, updated_at = datetime('now','localtime') WHERE key = 'profile'",
            (body.profile,),
        )
    changed = body.profile.strip() != old_value.strip()
    memory_review = None

    if changed and body.profile.strip():
        memory_review = _review_memories(body.profile.strip())

    return {"profile": body.profile, "changed": changed, "memory_review": memory_review}


def _review_memories(new_profile: str) -> dict:
    """對比新設定與 Layer 3 記憶，更新不一致的條目"""
    with get_db() as conn:
        rows = conn.execute(
            "SELECT id, content FROM memories WHERE layer = 'long'"
        ).fetchall()

    if not rows:
        return {"kept": 0, "updated": 0, "removed": 0}

    memories_text = "\n".join(f"- (id:{r['id']}) {r['content']}" for r in rows)
    prompt = (
        f"用戶更新了個人背景設定如下：\n{new_profile}\n\n"
        f"以下是目前的長期記憶摘要：\n{memories_text}\n\n"
        "請判斷每條記憶，並以 JSON 格式回傳：\n"
        '{"keep": [id列表], "update": [{"id": id, "content": "新內容"}列表], "remove": [id列表]}\n'
        "規則：與新設定矛盾的記憶加入 remove；需要重新詮釋的加入 update；其餘保留在 keep。"
    )

    try:
        client = get_client()
        response = client.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=512,
            messages=[{"role": "user", "content": prompt}],
        )
        import json, re
        text = response.content[0].text
        match = re.search(r"\{.*\}", text, re.DOTALL)
        if not match:
            return {"kept": len(rows), "updated": 0, "removed": 0}
        result = json.loads(match.group())

        remove_ids = result.get("remove", [])
        updates = result.get("update", [])

        with get_db() as conn:
            if remove_ids:
                conn.execute(
                    f"DELETE FROM memories WHERE id IN ({','.join('?' * len(remove_ids))})",
                    remove_ids,
                )
            for u in updates:
                conn.execute(
                    "UPDATE memories SET content = ? WHERE id = ?",
                    (u["content"], u["id"]),
                )

        return {
            "kept": len(result.get("keep", [])),
            "updated": len(updates),
            "removed": len(remove_ids),
        }
    except Exception:
        return {"kept": len(rows), "updated": 0, "removed": 0}
