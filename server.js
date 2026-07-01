const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const DB_FILE = path.join(__dirname, 'cbahi_audit_db.json');

// Initialize database
if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify({ audits: [], timestamp: Date.now() }, null, 2));
}

function readDB() {
    try { return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); }
    catch { return { audits: [] }; }
}

function writeDB(data) {
    data.timestamp = Date.now();
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

function sendJSON(res, code, data) {
    res.writeHead(code, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data));
}

function parseBody(req) {
    return new Promise((resolve, reject) => {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => { try { resolve(JSON.parse(body)); } catch { reject(); } });
    });
}

const server = http.createServer(async (req, res) => {
    // CORS
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

    const url = decodeURIComponent(req.url);

    // ===== API ROUTES =====

    // List all audits
    if (url === '/api/audit/list' && req.method === 'GET') {
        return sendJSON(res, 200, readDB());
    }

    // Get single audit
    if (url.startsWith('/api/audit/get/') && req.method === 'GET') {
        const id = url.split('/api/audit/get/')[1];
        const db = readDB();
        const audit = db.audits.find(a => a.id === id);
        if (audit) return sendJSON(res, 200, audit);
        return sendJSON(res, 404, { error: 'Not found' });
    }

    // Save audit
    if (url === '/api/audit/save' && req.method === 'POST') {
        try {
            const data = await parseBody(req);
            data.id = data.id || 'audit_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
            data.savedAt = new Date().toISOString();
            const db = readDB();
            const idx = db.audits.findIndex(a => a.id === data.id);
            if (idx >= 0) db.audits[idx] = data;
            else db.audits.push(data);
            writeDB(db);
            return sendJSON(res, 200, { success: true, id: data.id });
        } catch {
            return sendJSON(res, 400, { error: 'Invalid data' });
        }
    }

    // Delete audit
    if (url.startsWith('/api/audit/delete/') && req.method === 'DELETE') {
        const id = url.split('/api/audit/delete/')[1];
        const db = readDB();
        db.audits = db.audits.filter(a => a.id !== id);
        writeDB(db);
        return sendJSON(res, 200, { success: true });
    }

    // ===== STATIC FILES =====

    // Root and /audit -> serve audit page
    let filePath;
    if (url === '/' || url === '/audit' || url.startsWith('/audit#')) {
        filePath = path.join(__dirname, 'cbahi-medication-audit.html');
    } else {
        filePath = path.join(__dirname, url.split('?')[0].split('#')[0]);
    }

    fs.stat(filePath, (err, stats) => {
        if (err || !stats.isFile()) {
            // Try as index
            if (!err && stats.isDirectory()) {
                filePath = path.join(filePath, 'index.html');
            } else {
                res.writeHead(404);
                res.end('Not Found');
                return;
            }
        }

        fs.readFile(filePath, (err, data) => {
            if (err) { res.writeHead(500); res.end('Error'); return; }

            const ext = path.extname(filePath).toLowerCase();
            const types = {
                '.html': 'text/html', '.js': 'application/javascript',
                '.css': 'text/css', '.json': 'application/json',
                '.png': 'image/png', '.jpg': 'image/jpeg',
                '.svg': 'image/svg+xml', '.ico': 'image/x-icon'
            };
            res.writeHead(200, { 'Content-Type': types[ext] || 'text/plain' });
            res.end(data);
        });
    });
});

server.listen(PORT, '0.0.0.0', () => {
    console.log(`\n⚕️ CBAHI Audit System is LIVE!`);
    console.log(`-----------------------------`);
    console.log(`http://localhost:${PORT}`);
    console.log(`-----------------------------`);
});
