import http.server, json, socketserver, time
LOG = '/tmp/mock-anthropic.jsonl'
open(LOG, 'w').close()
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers.get('Content-Length', 0))) or b'{}')
        open(LOG, 'a').write(json.dumps({'path': self.path, 'key': self.headers.get('x-api-key'), 'ver': self.headers.get('anthropic-version'), 'body': body}) + '\n')
        if self.headers.get('x-api-key') != 'sk-ant-test123':
            b = json.dumps({'error': {'message': 'invalid x-api-key'}}).encode()
            self.send_response(401); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b); return
        self.send_response(200); self.send_header('Content-Type', 'text/event-stream'); self.end_headers()
        last = body['messages'][-1]['content']
        ans = 'The anvil weighs **73 kilograms**.' if '73' in last else 'No page text was provided.'
        for i in range(0, len(ans), 6):
            ev = {'type': 'content_block_delta', 'index': 0, 'delta': {'type': 'text_delta', 'text': ans[i:i+6]}}
            self.wfile.write(('event: content_block_delta\ndata: ' + json.dumps(ev) + '\n\n').encode()); self.wfile.flush(); time.sleep(.05)
        self.wfile.write(b'event: message_stop\ndata: {"type":"message_stop"}\n\n'); self.wfile.flush()
socketserver.TCPServer.allow_reuse_address = True
socketserver.ThreadingTCPServer(('127.0.0.1', 8790), H).serve_forever()
