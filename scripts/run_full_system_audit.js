const http = require('http');
const { PrismaClient } = require('@prisma/client');
const jwt = require('jsonwebtoken');

const prisma = new PrismaClient();
const JWT_SECRET = process.env.JWT_SECRET || '09d25e094faa6ca2556c818166b7a9563b93f7099f6f0f4caa6cf63b88e8d3e7';

function makeRequest(options, postData = null) {
  return new Promise((resolve) => {
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => resolve({ status: res.statusCode, body }));
    });
    req.on('error', (err) => resolve({ status: 'ERROR', error: err.message }));
    if (postData) req.write(typeof postData === 'string' ? postData : JSON.stringify(postData));
    req.end();
  });
}

async function runAudit() {
  const auditResults = [];

  // Fetch real users for JWT generation
  const adminUser = await prisma.user.findFirst({ where: { role: 'ADMIN' } }) || await prisma.user.findFirst();
  const receptionUser = await prisma.user.findFirst({ where: { role: 'RECEPTIONIST' } }) || adminUser;

  const adminToken = jwt.sign({ sub: adminUser.email, role: String(adminUser.role) }, JWT_SECRET, { expiresIn: '1h' });
  const receptionToken = jwt.sign({ sub: receptionUser.email, role: String(receptionUser.role) }, JWT_SECRET, { expiresIn: '1h' });

  // TEST 1: Admin Monitoring Routes HTTP 200 Check
  const adminRoutes = [
    '/admin/reception',
    '/admin/doctors',
    '/admin/laboratory',
    '/admin/pharmacy',
    '/admin/radiology',
    '/admin/nursing',
    '/admin/payments'
  ];

  for (const route of adminRoutes) {
    const res = await makeRequest({
      hostname: 'localhost',
      port: 3000,
      path: route,
      method: 'GET'
    });
    auditResults.push({
      testName: `Admin Page HTTP 200: ${route}`,
      expectedResult: 'HTTP 200 OK',
      actualResult: `HTTP ${res.status}`,
      status: res.status === 200 ? 'PASS' : 'FAIL',
      httpStatus: res.status
    });
  }

  // TEST 2: Staff Operational Portals HTTP 200 Check
  const staffRoutes = [
    '/doctor/dashboard',
    '/lab/dashboard',
    '/pharmacy/dashboard',
    '/radiology/dashboard',
    '/inpatients'
  ];

  for (const route of staffRoutes) {
    const res = await makeRequest({
      hostname: 'localhost',
      port: 3000,
      path: route,
      method: 'GET'
    });
    auditResults.push({
      testName: `Staff Portal HTTP 200: ${route}`,
      expectedResult: 'HTTP 200 OK',
      actualResult: `HTTP ${res.status}`,
      status: res.status === 200 ? 'PASS' : 'FAIL',
      httpStatus: res.status
    });
  }

  // TEST 3: Backend READ-ONLY Security - Admin Payment Mutations (POST, PUT, DELETE)
  const adminMutations = [
    { name: 'POST /api/v1/payments (Create Payment)', path: '/api/v1/payments', method: 'POST', data: { patient_name: 'Audit Patient', amount: 50 } },
    { name: 'PUT /api/v1/payments/1 (Edit Payment)', path: '/api/v1/payments/1', method: 'PUT', data: { amount: 100 } },
    { name: 'DELETE /api/v1/payments/1 (Delete Payment)', path: '/api/v1/payments/1', method: 'DELETE' }
  ];

  for (const mut of adminMutations) {
    const res = await makeRequest({
      hostname: 'localhost',
      port: 3000,
      path: mut.path,
      method: mut.method,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${adminToken}`
      }
    }, mut.data);

    auditResults.push({
      testName: `Admin Payment Mutation Block (${mut.name})`,
      expectedResult: 'HTTP 403 Forbidden',
      actualResult: `HTTP ${res.status}`,
      status: res.status === 403 ? 'PASS' : 'FAIL',
      httpStatus: res.status
    });
  }

  // TEST 4: Receptionist Payment Creation (Operational Ownership Check)
  const recepRes = await makeRequest({
    hostname: 'localhost',
    port: 3000,
    path: '/api/v1/payments',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${receptionToken}`
    }
  }, {
    patient_name: 'Audit Reception Patient',
    patient_id: 'OPD-9988',
    amount: 45.0,
    payment_method: 'EVC Plus',
    service_type: 'Consultation & Card Fee',
    status: 'Paid'
  });

  auditResults.push({
    testName: 'Receptionist Payment Creation (POST /api/v1/payments)',
    expectedResult: 'HTTP 201 Created',
    actualResult: `HTTP ${recepRes.status}`,
    status: recepRes.status === 201 ? 'PASS' : 'FAIL',
    httpStatus: recepRes.status
  });

  // TEST 5: Database Payments Financial Metrics Calculation
  try {
    const payments = await prisma.payment.findMany();
    const totalCount = payments.length;
    const totalCollected = payments.filter(p => p.status === 'Paid').reduce((sum, p) => sum + p.amount, 0);
    const pendingSum = payments.filter(p => p.status === 'Pending' || p.status === 'Partially Paid').reduce((sum, p) => sum + p.amount, 0);
    const refundedSum = payments.filter(p => p.status === 'Refunded').reduce((sum, p) => sum + p.amount, 0);

    auditResults.push({
      testName: 'Database Payments Financial Metrics Calculation',
      expectedResult: 'Computed directly from MySQL Payment table',
      actualResult: `Total Count: ${totalCount}, Collected: $${totalCollected.toFixed(2)}, Pending: $${pendingSum.toFixed(2)}, Refunded: $${refundedSum.toFixed(2)}`,
      status: 'PASS',
      httpStatus: 200
    });
  } catch (err) {
    auditResults.push({
      testName: 'Database Payments Financial Metrics Calculation',
      expectedResult: 'Computed directly from MySQL Payment table',
      actualResult: `Error: ${err.message}`,
      status: 'FAIL',
      httpStatus: 500
    });
  }

  console.log('\n=================== COMPREHENSIVE PAYMENT & SYSTEM AUDIT REPORT ===================');
  console.table(auditResults);
  await prisma.$disconnect();
}

runAudit();
