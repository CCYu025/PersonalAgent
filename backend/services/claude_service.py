import os
from typing import Generator, Optional
import anthropic
from dotenv import load_dotenv

load_dotenv()

_client = None


def get_client() -> anthropic.Anthropic:
    global _client
    if _client is None:
        api_key = os.getenv("ANTHROPIC_API_KEY")
        if not api_key:
            raise RuntimeError("ANTHROPIC_API_KEY not set in environment")
        _client = anthropic.Anthropic(api_key=api_key)
    return _client


def build_system_prompt(
    profile: str,
    layer3: list[str],
    layer2: list[str],
    schedules: list[dict],
    completed_today: Optional[list[str]] = None,
) -> str:
    parts = ["你是個人工作助理，熟悉用戶的工作習慣。請用繁體中文回應。"]

    if profile.strip():
        parts.append(f"\n## 用戶背景資料\n{profile.strip()}")

    if layer3:
        parts.append("\n## 長期工作習慣摘要\n" + "\n".join(f"- {m}" for m in layer3))

    if layer2:
        parts.append("\n## 近期已完成工作紀錄（最近 3 天，這些是已完成項目，不得重複列入清單）\n" + "\n".join(f"- {m}" for m in layer2))

    if schedules:
        sched_text = "\n".join(f"- {s['description']}" for s in schedules)
        parts.append(
            f"\n## 今日排程（已直接顯示給用戶，絕對禁止重複輸出）\n"
            f"以下項目已自動列入待辦清單，**你的輸出中不得出現任何與以下項目相同或相似的內容**：\n"
            f"{sched_text}\n"
            f"你只需補充以上排程之外的其他工作事項。若無其他事項，請直接輸出空白。"
        )

    if completed_today:
        parts.append(
            "\n## 今日已完成項目（絕對排除清單）\n"
            "以下項目今日已由用戶確認完成。無論上方排程或記憶中是否出現相同名稱，"
            "生成工作清單時必須完全略過這些項目，不得列出：\n"
            + "\n".join(f"- {t}" for t in completed_today)
        )

    return "\n".join(parts)


def stream_report(system: str, today: str, completed_today: list[str] = None) -> Generator:
    """同步 streaming，供 FastAPI StreamingResponse 使用"""
    client = get_client()
    if completed_today:
        completed_text = "\n".join(f"- {t}" for t in completed_today)
        prompt = (
            f"今天是 {today}。\n"
            f"今日已完成工作：\n{completed_text}\n\n"
            "請輸出一句話的情境評估（不超過 40 字），具體評估這些已完成工作的成效，並給予針對性的後續建議或提醒。\n"
            "只輸出這一句純文字，不加「- 」，不輸出任何列表或 bullet 項目。"
        )
    else:
        prompt = (
            f"今天是 {today}。\n"
            "請輸出一句話的情境摘要（不超過 30 字），內容可包含：整體進度狀態或值得注意的事項。\n"
            "只輸出這一句純文字，不加「- 」，不輸出任何列表或 bullet 項目。"
        )
    with client.messages.stream(
        model="claude-sonnet-4-6",
        max_tokens=512,
        system=[
            {
                "type": "text",
                "text": system,
                "cache_control": {"type": "ephemeral"},
            }
        ],
        messages=[{"role": "user", "content": prompt}],
    ) as stream:
        for text in stream.text_stream:
            yield text


def get_feedback_after_confirm(
    completed: list[str],
    remaining: list[str],
    tomorrow_schedules: list[dict],
    profile: str,
    layer3: list[str],
) -> str:
    """匯報確認後的情境式 AI 回饋（非 streaming，短回應）"""
    client = get_client()
    system = build_system_prompt(profile, layer3, [], tomorrow_schedules)

    completed_text = "\n".join(f"- {t}" for t in completed)
    remaining_text = "\n".join(f"- {t}" for t in remaining) if remaining else "（無）"
    tomorrow_text = (
        "\n".join(f"- {s['date']} {s['description']}" for s in tomorrow_schedules)
        if tomorrow_schedules
        else "（無）"
    )

    prompt = (
        f"用戶今天完成了以下工作：\n{completed_text}\n\n"
        f"今日剩餘未完成：\n{remaining_text}\n\n"
        f"明日排程：\n{tomorrow_text}\n\n"
        "請給予一句簡短的情境式回饋（20 字以內），可以包含對剩餘工作或明日排程的具體提醒。"
    )

    response = client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=128,
        system=[{"type": "text", "text": system, "cache_control": {"type": "ephemeral"}}],
        messages=[{"role": "user", "content": prompt}],
    )
    return response.content[0].text.strip()


def get_schedule_feedback(
    new_schedule: dict,
    same_day_schedules: list[dict],
    profile: str,
) -> str:
    """新增排程後的 AI 回饋"""
    client = get_client()
    system = f"你是個人工作助理，請用繁體中文回應。{(' 用戶背景：' + profile.strip()) if profile.strip() else ''}"

    if same_day_schedules:
        existing = "\n".join(f"- {s['description']}" for s in same_day_schedules)
        prompt = (
            f"用戶在 {new_schedule['date']} 新增了排程：「{new_schedule['description']}」\n"
            f"同日已有排程：\n{existing}\n"
            "請給予一句簡短建議（20 字以內），提示時間安排或注意事項。"
        )
    else:
        prompt = (
            f"用戶在 {new_schedule['date']} 新增了排程：「{new_schedule['description']}」\n"
            "請給予一句簡短確認回應（10 字以內）。"
        )

    response = client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=64,
        messages=[{"role": "user", "content": prompt}],
        system=system,
    )
    return response.content[0].text.strip()
