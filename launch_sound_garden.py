import argparse
from collections import deque
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import threading
from urllib.parse import parse_qs, quote, urlsplit
from urllib.request import urlopen
import webbrowser


ROOT = Path(__file__).resolve().parent
ADDRESS = "127.0.0.1"
PORT = 8765
PAGE = "index.html"


COMMANDS = {"WEST_GATE", "OLD_GATE", "CIVIL_HALL", "PLANT"}
events = deque(maxlen=100)
event_lock = threading.Lock()
sequence = 0


def publish_button(command):
    """Route a hardware or simulator button through the same event queue."""
    global sequence
    if not isinstance(command, str) or command not in COMMANDS:
        return False
    with event_lock:
        sequence += 1
        events.append({"id": sequence, "command": command})
    return True


class GardenHandler(SimpleHTTPRequestHandler):
    def send_head(self):
        # 浏览器拖动视频进度时使用 Range，只读取所需的 MP4 片段。
        self._video_range_count = None
        requested = self.headers.get("Range")
        if not requested or not urlsplit(self.path).path.lower().endswith(".mp4"):
            return super().send_head()
        path = Path(self.translate_path(self.path))
        try:
            stream = path.open("rb")
        except OSError:
            self.send_error(404, "File not found")
            return None
        size = path.stat().st_size
        try:
            unit, interval = requested.split("=", 1)
            start_text, end_text = interval.split("-", 1)
            if unit.strip() != "bytes" or "," in interval:
                raise ValueError()
            if start_text:
                start = int(start_text)
                end = min(int(end_text), size - 1) if end_text else size - 1
            else:
                suffix = int(end_text)
                if suffix <= 0:
                    raise ValueError()
                start, end = max(0, size - suffix), size - 1
            if start < 0 or start >= size or end < start:
                raise ValueError()
        except ValueError:
            stream.close()
            self.send_response(416)
            self.send_header("Content-Range", f"bytes */{size}")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return None
        self._video_range_count = end - start + 1
        self.send_response(206)
        self.send_header("Content-Type", "video/mp4")
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Content-Length", str(self._video_range_count))
        self.end_headers()
        stream.seek(start)
        return stream

    def copyfile(self, source, outputfile):
        if self._video_range_count is None:
            return super().copyfile(source, outputfile)
        remaining = self._video_range_count
        while remaining:
            chunk = source.read(min(1024 * 1024, remaining))
            if not chunk:
                break
            outputfile.write(chunk)
            remaining -= len(chunk)

    def json_response(self, status, payload):
        data = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        url = urlsplit(self.path)
        if url.path != "/api/buttons":
            return super().do_GET()
        try:
            after = int(parse_qs(url.query).get("after", ["-1"])[0])
        except ValueError:
            return self.json_response(400, {"error": "invalid cursor"})
        with event_lock:
            result = [] if after < 0 else [event for event in events if event["id"] > after]
            payload = {"cursor": sequence, "events": result}
        self.json_response(200, payload)

    def do_POST(self):
        if self.path != "/api/buttons":
            return self.send_error(404)
        # Only pages served by this local server may submit simulator commands.
        if self.headers.get("Origin") != f"http://{ADDRESS}:{PORT}" or self.headers.get_content_type() != "application/json":
            return self.json_response(403, {"error": "forbidden"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length < 1 or length > 256:
                raise ValueError()
            command = json.loads(self.rfile.read(length)).get("command")
        except (ValueError, AttributeError):
            return self.json_response(400, {"error": "invalid command"})
        if not publish_button(command):
            return self.json_response(400, {"error": "invalid command"})
        self.json_response(200, {"ok": True})

    def log_request(self, code="-", size="-"):
        if self.command == "GET" and code == 200 and urlsplit(self.path).path == "/api/buttons":
            return  # Leave the terminal readable while the browser polls.
        super().log_request(code, size)

    def end_headers(self):
        # 修复更新后，页面和脚本必须同步刷新；图片不做额外处理。
        if self.path.split("?", 1)[0].endswith((".html", ".js", ".css")):
            self.send_header("Cache-Control", "no-store")
        super().end_headers()


def open_garden(url):
    if not webbrowser.open_new_tab(url):
        print(f"浏览器未能自动打开。请将以下本机地址复制到 Edge 或 Chrome：{url}")


def main():
    parser = argparse.ArgumentParser(description="启动本机声音花园")
    parser.add_argument("--serial-port", metavar="COM3", help="接收实体按钮的 USB 串口")
    args = parser.parse_args()
    reader = None
    if args.serial_port:
        try:
            from button_serial import SerialButtonReader
        except ModuleNotFoundError as error:
            if error.name != "serial":
                raise
            print("实体按钮需要 pyserial。请先运行：python -m pip install --user pyserial==3.5")
            return 1
        reader = SerialButtonReader(args.serial_port, publish_button)

    url = f"http://{ADDRESS}:{PORT}/{quote(PAGE)}"
    handler = partial(GardenHandler, directory=str(ROOT))
    try:
        server = ThreadingHTTPServer((ADDRESS, PORT), handler)
    except OSError:
        if reader:
            print(f"本机端口 {PORT} 已被占用。请关闭原来的声音花园启动窗口，再启动实体按钮版。")
            return 1
        try:
            with urlopen(url, timeout=2) as response:
                if response.read(200000) == (ROOT / PAGE).read_bytes():
                    print(f"声音花园已在运行，正在打开：{url}")
                    open_garden(url)
                    return
        except OSError:
            pass
        print(f"无法启动：本机端口 {PORT} 已被占用。请关闭先前打开的声音花园窗口后重试。")
        return
    print(f"声音花园已启动：{url}")
    print("请保持此窗口开启；结束时按 Ctrl+C。")
    try:
        if reader:
            reader.start()
        open_garden(url)
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        if reader and reader.ident is not None:
            reader.close()
        server.server_close()


if __name__ == "__main__":
    raise SystemExit(main())
