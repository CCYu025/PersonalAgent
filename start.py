import subprocess
import time
import webbrowser
import sys
import os

ROOT = os.path.dirname(os.path.abspath(__file__))
BACKEND = os.path.join(ROOT, "backend")
FRONTEND = os.path.join(ROOT, "frontend")


def kill_port(port):
    try:
        result = subprocess.run(
            ["powershell", "-Command",
             f"(Get-NetTCPConnection -LocalPort {port} -State Listen -ErrorAction SilentlyContinue).OwningProcess"],
            capture_output=True, text=True, timeout=5,
        )
        pids = [p.strip() for p in result.stdout.strip().splitlines() if p.strip().isdigit()]
        for pid in pids:
            subprocess.run(["taskkill", "/F", "/PID", pid], capture_output=True, timeout=5)
            print(f"[PersonalAgent] 已關閉 port {port} 上的舊服務 (PID {pid})")
        if pids:
            time.sleep(0.8)
    except Exception:
        pass


def main():
    print("[PersonalAgent] 清理舊服務...")
    kill_port(8001)
    kill_port(5173)

    print("[PersonalAgent] 啟動後端 (port 8001)...")
    subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "main:app", "--port", "8001"],
        cwd=BACKEND,
        creationflags=subprocess.CREATE_NEW_CONSOLE,
    )

    print("[PersonalAgent] 等待後端就緒...")
    time.sleep(3)

    print("[PersonalAgent] 啟動前端...")
    npm_cmd = "npm.cmd" if sys.platform == "win32" else "npm"
    subprocess.Popen(
        [npm_cmd, "run", "dev"],
        cwd=FRONTEND,
        creationflags=subprocess.CREATE_NEW_CONSOLE,
    )

    print("[PersonalAgent] 等待前端編譯...")
    time.sleep(5)

    print("[PersonalAgent] 開啟瀏覽器...")
    webbrowser.open("http://localhost:5173")

    print("[PersonalAgent] 已啟動。關閉此視窗不影響服務。")


if __name__ == "__main__":
    main()
