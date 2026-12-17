"""Unit tests for tools/chat_bridge.py."""

import importlib.util
import io
import json
from pathlib import Path
import sys
import threading
import unittest


BRIDGE_PATH = Path(__file__).resolve().parents[1] / "tools" / "chat_bridge.py"
spec = importlib.util.spec_from_file_location("chat_bridge", BRIDGE_PATH)
chat_bridge = importlib.util.module_from_spec(spec)
sys.modules["chat_bridge"] = chat_bridge
spec.loader.exec_module(chat_bridge)


class FakeSocket:
    def __init__(self, raw_request):
        self.rfile = io.BytesIO(raw_request)
        self.wfile = io.BytesIO()
        self.timeout = None

    def settimeout(self, value):
        self.timeout = value

    def makefile(self, mode, *_args, **_kwargs):
        return self.rfile if "r" in mode else self.wfile

    def sendall(self, data):
        self.wfile.write(data)


class FakeServer:
    def __init__(self, port=18731, token=None, runner=None, status_provider=None):
        self.server_port = port
        self.authorization = f"Bearer {token}".encode("ascii") if token else None
        self.runner = runner or (lambda model, messages: f"reply:{model}:{len(messages)}")
        self.status_provider = status_provider or (lambda: {
            "codex": {"installed": True, "configured": True, "running": False, "ready": True},
            "deepseek-harness": {"installed": True, "configured": True, "running": False, "ready": True},
        })
        self.running = threading.BoundedSemaphore(1)


def dispatch(server, method, path, body=None, headers=None):
    hdrs = {"Host": f"127.0.0.1:{server.server_port}"}
    payload = b""
    if body is not None:
        payload = json.dumps(body).encode("utf-8")
        hdrs["Content-Type"] = "application/json"
        hdrs["Content-Length"] = str(len(payload))
    if headers:
        hdrs.update(headers)
    head = f"{method} {path} HTTP/1.1\r\n" + "".join(f"{k}: {v}\r\n" for k, v in hdrs.items()) + "\r\n"
    sock = FakeSocket(head.encode("utf-8") + payload)
    chat_bridge.Handler(sock, ("127.0.0.1", 54321), server)
    raw = sock.wfile.getvalue()
    raw_head, _, raw_body = raw.partition(b"\r\n\r\n")
    lines = raw_head.decode("utf-8").split("\r\n")
    status = int(lines[0].split(" ", 2)[1])
    resp_headers = {}
    for line in lines[1:]:
        if ":" in line:
            k, v = line.split(":", 1)
            resp_headers[k.strip()] = v.strip()
    data = json.loads(raw_body.decode("utf-8")) if raw_body else None
    return status, resp_headers, data


class ChatBridgeTests(unittest.TestCase):
    def test_keyless_extension_requests_succeed_for_codex_and_dsh(self):
        server = FakeServer()
        origin = "chrome-extension://" + ("a" * 32)
        for model in ("codex", "deepseek-harness"):
            status, headers, data = dispatch(
                server,
                "POST",
                "/v1/chat/completions",
                body={"model": model, "messages": [{"role": "user", "content": "hi"}]},
                headers={"Origin": origin},
            )
            self.assertEqual(status, 200)
            self.assertEqual(headers.get("Access-Control-Allow-Origin"), origin)
            self.assertEqual(data["choices"][0]["message"]["content"], f"reply:{model}:1")

    def test_health_and_models_report_assistants_without_token(self):
        server = FakeServer()
        origin = "chrome-extension://" + ("b" * 32)
        status, _, health = dispatch(server, "GET", "/health", headers={"Origin": origin})
        self.assertEqual(status, 200)
        self.assertTrue(health["ok"])
        self.assertFalse(health["authRequired"])
        self.assertTrue(health["assistants"]["codex"]["ready"])
        self.assertTrue(health["assistants"]["deepseek-harness"]["ready"])

        status, _, models = dispatch(server, "GET", "/v1/models", headers={"Origin": origin})
        self.assertEqual(status, 200)
        self.assertEqual([item["id"] for item in models["data"]], ["codex", "deepseek-harness"])

    def test_blocks_non_extension_origins_and_bad_hosts(self):
        server = FakeServer()
        for origin in ("https://evil.example", "http://localhost:3000", "null"):
            status, _, _ = dispatch(
                server,
                "POST",
                "/v1/chat/completions",
                body={"model": "codex", "messages": [{"role": "user", "content": "hi"}]},
                headers={"Origin": origin},
            )
            self.assertEqual(status, 403)
        status, _, _ = dispatch(
            server,
            "GET",
            "/health",
            headers={"Host": "evil.example:18731", "Origin": "chrome-extension://" + ("a" * 32)},
        )
        self.assertEqual(status, 403)

    def test_optional_token_mode_enforces_bearer_auth(self):
        secret = "x" * 32
        server = FakeServer(token=secret)
        origin = "chrome-extension://" + ("a" * 32)
        status, _, _ = dispatch(
            server,
            "POST",
            "/v1/chat/completions",
            body={"model": "codex", "messages": [{"role": "user", "content": "hi"}]},
            headers={"Origin": origin},
        )
        self.assertEqual(status, 401)
        status, _, data = dispatch(
            server,
            "POST",
            "/v1/chat/completions",
            body={"model": "codex", "messages": [{"role": "user", "content": "hi"}]},
            headers={"Origin": origin, "Authorization": f"Bearer {secret}"},
        )
        self.assertEqual(status, 200)
        self.assertEqual(data["choices"][0]["message"]["content"], "reply:codex:1")

    def test_extract_dsh_json_output_handles_final_text_and_errors(self):
        ndjson = "\n".join([
            json.dumps({"type": "session", "sessionId": "session-1"}),
            json.dumps({"type": "text", "text": "草稿"}),
            json.dumps({"type": "final", "text": "最终回答 [[1]]"}),
        ])
        self.assertEqual(chat_bridge.extract_dsh_json_output(ndjson), "最终回答 [[1]]")

        err_stream = json.dumps({"type": "error", "message": "Unauthorized: missing credential"})
        with self.assertRaises(chat_bridge.AssistantError) as ctx:
            chat_bridge.extract_dsh_json_output(err_stream)
        self.assertIn("尚未登录", str(ctx.exception))

    def test_multimodal_content_extracts_text_blocks(self):
        text = chat_bridge.normalize_message_content([
            {"type": "text", "text": "第一段"},
            {"type": "image_url", "image_url": {"url": "data:image/png;base64,abc"}},
            {"type": "text", "text": "第二段"},
        ])
        self.assertEqual(text, "第一段\n第二段")

    def test_assistant_error_returns_json_message(self):
        def failing_runner(_model, _messages):
            raise chat_bridge.AssistantError("未检测到本机 Codex CLI，请先安装并打开或登录 Codex。", status=503)

        server = FakeServer(runner=failing_runner)
        status, _, data = dispatch(
            server,
            "POST",
            "/v1/chat/completions",
            body={"model": "codex", "messages": [{"role": "user", "content": "hi"}]},
        )
        self.assertEqual(status, 503)
        self.assertIn("未检测到本机 Codex CLI", data["error"]["message"])


if __name__ == "__main__":
    unittest.main()
