import http.server, socketserver, sys, os, json, threading
os.chdir(os.path.join(os.path.dirname(__file__), 'site'))
hits=[]
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
    def do_GET(self):
        host=self.headers.get('Host','')
        hits.append((host,self.path,self.headers.get('Sec-GPC')))
        if self.path=='/__hits': 
            b=json.dumps(hits).encode(); self.send_response(200); self.send_header('Content-Length',str(len(b))); self.end_headers(); self.wfile.write(b); return
        if self.path.endswith('.png') or self.path=='/beacon':
            self.send_response(200); self.send_header('Content-Type','image/png'); self.send_header('Content-Length','0'); self.end_headers(); return
        return super().do_GET()
socketserver.TCPServer.allow_reuse_address=True
socketserver.ThreadingTCPServer(('0.0.0.0',8765),H).serve_forever()
