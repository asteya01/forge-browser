import http.server, json, socketserver, time
LOG = '/tmp/mock-ollama.jsonl'
open(LOG, 'w').close()
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        open(LOG, 'a').write(json.dumps({'path': self.path}) + '\n')
        if self.path == '/api/tags':
            b = json.dumps({'models': [{'name': 'llama3.2:latest'}, {'name': 'qwen2.5-coder:7b'}]}).encode()
            self.send_response(200); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
        else: self.send_response(404); self.end_headers()
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers.get('Content-Length', 0))) or b'{}')
        open(LOG, 'a').write(json.dumps({'path': self.path, 'auth': self.headers.get('authorization'), 'body': body}) + '\n')
        if body.get('model') == 'missing':
            b = json.dumps({'error': "model 'missing' not found, try pulling it first"}).encode()
            self.send_response(404); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b); return
        self.send_response(200); self.send_header('Content-Type', 'application/x-ndjson'); self.end_headers()
        last = body['messages'][-1]['content']
        ans = 'The anvil weighs **73 kilograms**.' if '73' in last else 'No page text was provided.'
        for i in range(0, len(ans), 6):
            self.wfile.write((json.dumps({'model': body['model'], 'message': {'role': 'assistant', 'content': ans[i:i+6]}, 'done': False}) + '\n').encode()); self.wfile.flush(); time.sleep(.05)
        self.wfile.write((json.dumps({'model': body['model'], 'message': {'role': 'assistant', 'content': ''}, 'done': True}) + '\n').encode()); self.wfile.flush()
socketserver.TCPServer.allow_reuse_address = True
socketserver.ThreadingTCPServer(('127.0.0.1', 11435), H).serve_forever()
