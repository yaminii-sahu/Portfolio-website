/**
 * Verification Suite for Vercel Serverless Function & Production Endpoints
 */
const app = require('../api/index');
const http = require('http');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { JWT_SECRET, ADMIN_PASSWORD_HASH } = require('../server/config');

async function testEndpoints() {
  console.log('🧪 Starting Vercel Serverless Export & Route Verification...\n');

  // Start ephemeral test server with the exported Express app
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://localhost:${port}`;
  console.log(`🚀 Ephemeral test server listening on ${baseUrl}\n`);

  let passed = 0;
  let failed = 0;

  function report(name, condition, details = '') {
    if (condition) {
      console.log(`✅ PASS: ${name}`);
      passed++;
    } else {
      console.error(`❌ FAIL: ${name} ${details ? '- ' + details : ''}`);
      failed++;
    }
  }

  try {
    // 1. Health Probe
    console.log('--- 1. Health & Serverless Probe ---');
    const healthRes = await fetch(`${baseUrl}/health`);
    const healthData = await healthRes.json();
    report('GET /health returns 200 with status ok', healthRes.ok && healthData.status === 'ok');

    // 2. Public Content API
    console.log('\n--- 2. Public Portfolio Content API ---');
    const contentRes = await fetch(`${baseUrl}/api/content`);
    const contentData = await contentRes.json();
    report('GET /api/content returns valid content object', contentRes.ok && contentData.siteSettings);
    report('GET /api/content includes Cache-Control header', contentRes.headers.get('cache-control')?.includes('s-maxage'));
    report('Private messages excluded from public content', contentData.messages === undefined);

    // 3. Projects API (GitHub sync & Cache headers)
    console.log('\n--- 3. GitHub Projects Synchronization API ---');
    const projectsRes = await fetch(`${baseUrl}/api/projects`);
    const projectsData = await projectsRes.json();
    report('GET /api/projects returns 200 with projects array', projectsRes.ok && Array.isArray(projectsData.projects));
    report('GET /api/projects includes Edge Cache-Control header', projectsRes.headers.get('cache-control')?.includes('s-maxage=600'));

    // 4. Clean HTML Multi-Page Routes
    console.log('\n--- 4. Static Multi-Page Routes ---');
    const pages = [
      { path: '/', titleCheck: 'Yamini Sahu' },
      { path: '/projects', titleCheck: 'Projects' },
      { path: '/about', titleCheck: 'About' },
      { path: '/services', titleCheck: 'Services' },
      { path: '/skills', titleCheck: 'Skills' },
      { path: '/contact', titleCheck: 'Contact' }
    ];

    for (const page of pages) {
      const pageRes = await fetch(`${baseUrl}${page.path}`);
      const pageHtml = await pageRes.text();
      report(`GET ${page.path} returns 200 HTML`, pageRes.ok && pageHtml.includes(page.titleCheck));
    }

    // 5. Auth Security Tests
    console.log('\n--- 5. Authentication & CMS Security ---');
    const loginBad = await fetch(`${baseUrl}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'deliberately_wrong_password_xyz' })
    });
    report('POST /api/login rejects invalid password with 401', loginBad.status === 401);

    // Test password check against configured ADMIN_PASSWORD_HASH
    const testAdminPassword = 'test_admin_pwd_2026';
    const originalHash = process.env.ADMIN_PASSWORD_HASH;
    const testHash = bcrypt.hashSync(testAdminPassword, 10);
    process.env.ADMIN_PASSWORD_HASH = testHash;

    const loginGood = await fetch(`${baseUrl}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: testAdminPassword })
    });
    const loginGoodData = await loginGood.json();
    report('POST /api/login accepts valid password and returns token', loginGood.status === 200 && Boolean(loginGoodData.token));
    
    // Restore original hash
    if (originalHash) process.env.ADMIN_PASSWORD_HASH = originalHash;
    else delete process.env.ADMIN_PASSWORD_HASH;

    // Generate valid admin token for testing protected endpoints
    const adminToken = loginGoodData.token || jwt.sign({ role: 'admin', sessionVersion: 1 }, JWT_SECRET, { expiresIn: '1h' });

    // 6. Authenticated Content Save & Persistence
    console.log('\n--- 6. Protected Content & Overrides Persistence ---');
    const updateRes = await fetch(`${baseUrl}/api/content`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${adminToken}`
      },
      body: JSON.stringify(contentData)
    });
    const updateData = await updateRes.json();
    report('PUT /api/content saves updated content with admin token', updateRes.ok && updateData.success);

    // 7. File Upload (Vercel Blob / Memory / Data URI Fallback)
    console.log('\n--- 7. File Upload Handler ---');
    const boundary = '----WebKitFormBoundary7MA4YWxkTrZu0gW';
    const fakeFileContent = 'Fake PDF test content for verification';
    const multipartBody = [
      `--${boundary}`,
      'Content-Disposition: form-data; name="file"; filename="test-doc.pdf"',
      'Content-Type: application/pdf',
      '',
      fakeFileContent,
      `--${boundary}--`,
      ''
    ].join('\r\n');

    const uploadRes = await fetch(`${baseUrl}/api/upload`, {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        'Authorization': `Bearer ${adminToken}`
      },
      body: multipartBody
    });
    const uploadData = await uploadRes.json();
    report('POST /api/upload accepts and returns URL with valid provider', uploadRes.status === 201 && Boolean(uploadData.fileUrl));

    // 8. Contact Message Submission
    console.log('\n--- 8. Public Contact Message Submission ---');
    const contactRes = await fetch(`${baseUrl}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Vercel Verification Bot',
        email: 'vercel-test@example.com',
        subject: 'Deployment Check',
        message: 'Verifying portfolio deployment readiness.'
      })
    });
    const contactData = await contactRes.json();
    report('POST /api/contact receives and stores inquiry (201)', contactRes.status === 201 && contactData.success);

  } catch (err) {
    console.error('Test Execution Error:', err);
    failed++;
  } finally {
    server.close();
  }

  console.log(`\n===========================================`);
  console.log(`Verification Summary: ${passed} passed, ${failed} failed`);
  console.log(`===========================================`);
  process.exit(failed > 0 ? 1 : 0);
}

testEndpoints();
