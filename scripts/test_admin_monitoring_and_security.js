const http = require('http');

const endpoints = [
  '/',
  '/admin/dashboard',
  '/admin/reception',
  '/admin/doctors',
  '/admin/laboratory',
  '/admin/pharmacy',
  '/admin/radiology',
  '/admin/nursing'
];

async function checkRoute(urlPath) {
  return new Promise((resolve) => {
    const req = http.get(`http://localhost:3000${urlPath}`, (res) => {
      resolve({ path: urlPath, status: res.statusCode });
    });
    req.on('error', (err) => {
      resolve({ path: urlPath, status: 'ERROR', error: err.message });
    });
    req.end();
  });
}

async function runAudit() {
  console.log('=== ADMIN MONITORING SUITE AUDIT ===');
  for (const path of endpoints) {
    const result = await checkRoute(path);
    console.log(`Path: ${result.path.padEnd(25)} Status: ${result.status}`);
  }
}

runAudit();
