from datetime import datetime, timedelta
from database import get_db
import anthropic
import os
from dotenv import load_dotenv

load_dotenv()


def write_layer2(descriptions: list[str], date: str):
    """匯報確認後，將完成工作項目寫入 Layer 2 短期記憶"""
    if not descriptions:
        return
    content = f"{date} 完成：" + "、".join(descriptions)
    with get_db() as conn:
        conn.execute(
            "INSERT INTO memories (layer, content) VALUES ('short', ?)",
            (content,),
        )


def _get_last_summarized_at(conn) -> datetime | None:
    row = conn.execute(
        "SELECT value FROM settings WHERE key = 'last_summarized_at'"
    ).fetchone()
    if not row or not row["value"]:
        return None
    try:
        return datetime.fromisoformat(row["value"])
    except ValueError:
        return None


def _update_last_summarized_at(conn):
    now = datetime.now().isoformat()
    conn.execute(
        "UPDATE settings SET value = ?, updated_at = datetime('now','localtime') WHERE key = 'last_summarized_at'",
        (now,),
    )


def should_summarize() -> bool:
    """判斷是否需要觸發彙整（防重複）"""
    with get_db() as conn:
        last = _get_last_summarized_at(conn)
        if last and (datetime.now() - last) < timedelta(hours=1):
            return False
        count = conn.execute(
            "SELECT COUNT(*) as cnt FROM memories WHERE layer = 'short' AND summarized = 0"
        ).fetchone()["cnt"]
    return count >= 20


def check_daily_summarize() -> bool:
    """每日首次開啟時觸發（若距上次彙整 > 1 小時）"""
    with get_db() as conn:
        last = _get_last_summarized_at(conn)
        if last and (datetime.now() - last) < timedelta(hours=1):
            return False
        count = conn.execute(
            "SELECT COUNT(*) as cnt FROM memories WHERE layer = 'short' AND summarized = 0"
        ).fetchone()["cnt"]
    return count > 0


def run_summarize() -> dict:
    """執行 Layer 2 → Layer 3 彙整，回傳統計"""
    client = anthropic.Anthropic(api_key=os.getenv("ANTHROPIC_API_KEY"))

    with get_db() as conn:
        rows = conn.execute(
            "SELECT id, content FROM memories WHERE layer = 'short' AND summarized = 0 "
            "ORDER BY created_at ASC"
        ).fetchall()

    if not rows:
        return {"summarized": 0, "layer3_added": 0}

    raw = "\n".join(r["content"] for r in rows)
    prompt = (
        f"你是記憶管理員，以下是用戶近期的工作紀錄：\n{raw}\n\n"
        "請：\n"
        "1. 提取反覆出現的工作模式或習慣\n"
        "2. 保留仍有參考價值的資訊\n"
        "3. 捨棄已完成且無後續影響的細節\n"
        "輸出格式：條列式摘要，每行一條，以「- 」開頭，每條 20 字以內，不加編號。"
    )

    response = client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=512,
        messages=[{"role": "user", "content": prompt}],
    )

    summary_text = response.content[0].text.strip()
    lines = [l.lstrip("- •").strip() for l in summary_text.split("\n") if l.strip()]

    ids = [r["id"] for r in rows]
    with get_db() as conn:
        conn.execute(
            f"UPDATE memories SET summarized = 1 WHERE id IN ({','.join('?' * len(ids))})",
            ids,
        )
        for line in lines:
            if line:
                conn.execute(
                    "INSERT INTO memories (layer, content) VALUES ('long', ?)",
                    (line,),
                )
        _update_last_summarized_at(conn)

    return {"summarized": len(ids), "layer3_added": len(lines)}
