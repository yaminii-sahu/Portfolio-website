/**
 * Automated Verification Suite for Multi-Page Portfolio & Theme Engine
 */
const http = require('http');

const PORT = process.env.PORT || 3000;

function request(options, postData = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        let json = null;
        try {
          json = JSON.parse(data);
        } catch (_) {}
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          data: json || data
        });
      });
    });
    req.on('error', reject);
    if (postData) {
      req.write(typeof postData === 'string' ? postData : JSON.stringify(postData));
    }
    req.end();
  });
}

async function runTests() {
  console.log('🧪 Starting Multi-Page & Theme Engine Verification Suite...\n');
  let authCookie = null;
  let allPassed = true;

  function assert(condition, message, failMessage) {
    if (condition) {
      console.log(`✅ ${message}`);
    } else {
      console.error(`❌ ${failMessage || message}`);
      allPassed = false;
    }
  }

  // 1. Clean Multi-Page Routes
  console.log('--- Testing Clean URL Multi-Page Routes ---');
  const pages = [
    { path: '/', titleCheck: 'Yamini Sahu' },
    { path: '/services', titleCheck: 'Services' },
    { path: '/about', titleCheck: 'About' },
    { path: '/skills', titleCheck: 'Skills' },
    { path: '/projects', titleCheck: 'Projects' },
    { path: '/project?id=proj-1', titleCheck: 'Project' },
    { path: '/contact', titleCheck: 'Contact' }
  ];

  for (const page of pages) {
    try {
      const res = await request({ host: 'localhost', port: PORT, path: page.path, method: 'GET' });
      assert(
        res.statusCode === 200 && typeof res.data === 'string' && res.data.includes(page.titleCheck),
        `GET ${page.path} returned HTTP 200 with "${page.titleCheck}" in HTML`,
        `GET ${page.path} failed: status=${res.statusCode}`
      );
    } catch (e) {
      assert(false, `GET ${page.path}`, `Connection failed on ${page.path}: ${e.message}`);
    }
  }

  // 2. Custom 404 Route
  console.log('\n--- Testing 404 Fallback ---');
  try {
    const res = await request({ host: 'localhost', port: PORT, path: '/nonexistent-route-for-testing', method: 'GET' });
    assert(
      res.statusCode === 404 && typeof res.data === 'string' && (res.data.includes('404') || res.data.includes('Page Not Found')),
      'GET /nonexistent-route returns HTTP 404 with custom 404 page',
      `404 route returned status ${res.statusCode}`
    );
  } catch (e) {
    assert(false, 'GET 404', `Connection failed on 404 test: ${e.message}`);
  }

  // 3. Health Probe Endpoint
  console.log('\n--- Testing Healthcheck Probe ---');
  try {
    const res = await request({ host: 'localhost', port: PORT, path: '/health', method: 'GET' });
    assert(
      res.statusCode === 200 && res.data && res.data.status === 'ok',
      `GET /health returns HTTP 200 with status="ok" (uptime=${res.data?.uptime}s)`,
      `Health endpoint failed with status ${res.statusCode}`
    );
  } catch (e) {
    assert(false, 'GET /health', `Connection failed on /health test: ${e.message}`);
  }

  // 4. Theme & Schema in GET /api/content
  console.log('\n--- Testing Content Schema & Theme Configuration ---');
  try {
    const res = await request({ host: 'localhost', port: PORT, path: '/api/content', method: 'GET' });
    const c = res.data;
    assert(res.statusCode === 200, 'GET /api/content returns HTTP 200');
    assert(c.theme && c.theme.defaultTheme && c.theme.accentColorDark && c.theme.accentColorLight,
      `Theme config present: default="${c.theme?.defaultTheme}", dark="${c.theme?.accentColorDark}", light="${c.theme?.accentColorLight}"`,
      'Theme config missing or incomplete in content.json'
    );
    assert(Array.isArray(c.navigation) && c.navigation.length >= 6,
      `Multi-page navigation array has ${c.navigation?.length} route items`,
      'Navigation array missing or incomplete'
    );
    assert(c.pagesSeo && c.pagesSeo.home && c.pagesSeo.services && c.pagesSeo.about && c.pagesSeo.projects,
      'Dynamic SEO configuration present for all core pages',
      'pagesSeo missing or incomplete'
    );
    assert(Array.isArray(c.projects) && c.projects[0] && c.projects[0].category && c.projects[0].summary && c.projects[0].challenges,
      `Extended case study project fields verified: category="${c.projects[0]?.category}", summary="${c.projects[0]?.summary?.slice(0, 30)}..."`,
      'Projects array missing extended case study fields'
    );
    assert(c.siteSettings && c.siteSettings.logo && c.siteSettings.logo.text === 'YS',
      `Monogram logo config present: text="${c.siteSettings?.logo?.text}", size=${c.siteSettings?.logo?.size}px, radius=${c.siteSettings?.logo?.borderRadius}%`,
      'siteSettings.logo missing or invalid monogram configuration'
    );
    assert(c.contact && c.contact.phone === undefined,
      'Contact phone field is completely removed from content schema',
      'contact.phone should not exist'
    );
    assert(c.theme && c.theme.cursorGlowColor && typeof c.theme.cursorGlowEnabled === 'boolean',
      `Radiant cursor glow config verified: color="${c.theme?.cursorGlowColor}", enabled=${c.theme?.cursorGlowEnabled}`,
      'Cursor glow configuration missing or incomplete'
    );
    assert(c.theme && c.theme.cursorGlow && c.theme.cursorGlow.preset === 'MEDIUM' && c.theme.cursorGlow.size === 250,
      `Cursor glow preset verified: preset="${c.theme?.cursorGlow?.preset}", size=${c.theme?.cursorGlow?.size}px, opacity=${c.theme?.cursorGlow?.opacity}`,
      'Cursor glow preset object missing or invalid'
    );
    assert(c.profile && c.profile.avatarUrlDark && c.profile.avatarUrlLight,
      `Dual avatar configuration verified: dark="${c.profile?.avatarUrlDark}", light="${c.profile?.avatarUrlLight}"`,
      'Dual avatar configuration missing or invalid'
    );

    // Verify cursor static script
    const cursorRes = await request({ host: 'localhost', port: PORT, path: '/js/cursor.js', method: 'GET' });
    assert(cursorRes.statusCode === 200 && cursorRes.data.includes('CursorGlow'), 'GET /js/cursor.js returns HTTP 200 script');

    // Verify centered CMS Studio modal markup
    const indexRes = await request({ host: 'localhost', port: PORT, path: '/', method: 'GET' });
    assert(indexRes.statusCode === 200 && indexRes.data.includes('cms-studio-backdrop') && indexRes.data.includes('Alt + Y'),
      'Centered CMS Studio backdrop & Alt+Y shortcut tag present in HTML',
      'Centered CMS Studio markup missing from index.html'
    );
  } catch (e) {
    assert(false, 'GET /api/content schema & logo', `Error testing schema: ${e.message}`);
  }

  // 4. Contact Form Submission
  console.log('\n--- Testing Contact Form ---');
  try {
    const contactPayload = JSON.stringify({
      name: 'Verification Bot',
      email: 'bot@example.com',
      subject: 'Automated Test',
      message: 'Testing contact API flow.'
    });
    const res = await request({
      host: 'localhost',
      port: PORT,
      path: '/api/contact',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(contactPayload)
      }
    }, contactPayload);

    assert(res.statusCode === 201 && res.data.success, 'POST /api/contact receives and stores message');
  } catch (e) {
    assert(false, 'POST /api/contact', `Contact test failed: ${e.message}`);
  }

  // 5. Admin Authentication & Session
  console.log('\n--- Testing Admin Auth & Security ---');
  try {
    // Bad login
    const badLogin = JSON.stringify({ password: 'wrongpassword' });
    const badRes = await request({
      host: 'localhost',
      port: PORT,
      path: '/api/login',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(badLogin)
      }
    }, badLogin);
    assert(badRes.statusCode === 401, 'POST /api/login rejects invalid password with 401');

    // Good login
    const goodLogin = JSON.stringify({ password: 'admin123' });
    const goodRes = await request({
      host: 'localhost',
      port: PORT,
      path: '/api/login',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(goodLogin)
      }
    }, goodLogin);

    assert(goodRes.statusCode === 200 && goodRes.data.success, 'POST /api/login succeeds with valid password');
    const setCookie = goodRes.headers['set-cookie'];
    if (setCookie && setCookie.length > 0) {
      authCookie = setCookie[0].split(';')[0];
      assert(true, 'HTTP-only session cookie returned by /api/login');
    } else {
      assert(false, 'Session cookie', 'No set-cookie returned by /api/login');
    }

    // Check auth
    const checkRes = await request({
      host: 'localhost',
      port: PORT,
      path: '/api/auth/check',
      method: 'GET',
      headers: { 'Cookie': authCookie || '' }
    });
    assert(checkRes.statusCode === 200 && checkRes.data.authenticated, 'GET /api/auth/check confirms valid session');
  } catch (e) {
    assert(false, 'Auth check', `Auth test failed: ${e.message}`);
  }

  // 6. Admin Content Mutation & Reset
  console.log('\n--- Testing CMS Content Mutation & Reset ---');
  try {
    const current = await request({ host: 'localhost', port: PORT, path: '/api/content', method: 'GET' });
    const updated = { ...current.data };
    updated.profile.tagline = 'Live verification update applied.';

    const putPayload = JSON.stringify(updated);
    const putRes = await request({
      host: 'localhost',
      port: PORT,
      path: '/api/content',
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(putPayload),
        'Cookie': authCookie || ''
      }
    }, putPayload);
    assert(putRes.statusCode === 200 && putRes.data.success, 'PUT /api/content updates content with admin cookie');

    // Reset back to factory default
    const resetRes = await request({
      host: 'localhost',
      port: PORT,
      path: '/api/content/reset',
      method: 'POST',
      headers: { 'Cookie': authCookie || '' }
    });
    assert(resetRes.statusCode === 200 && resetRes.data.success, 'POST /api/content/reset resets content to factory defaults');
  } catch (e) {
    assert(false, 'Content mutation', `Mutation test failed: ${e.message}`);
  }

  // 7. Logout
  console.log('\n--- Testing Admin Logout ---');
  try {
    const logoutRes = await request({
      host: 'localhost',
      port: PORT,
      path: '/api/logout',
      method: 'POST',
      headers: { 'Cookie': authCookie || '' }
    });
    assert(logoutRes.statusCode === 200, 'POST /api/logout terminates admin session');
  } catch (e) {
    assert(false, 'Logout test', `Logout test failed: ${e.message}`);
  }

  console.log(allPassed ? '\n🎉 All Verification Checks Passed Successfully!\n' : '\n⚠️ Some checks failed. Please inspect logs above.\n');
  process.exit(allPassed ? 0 : 1);
}

runTests();
