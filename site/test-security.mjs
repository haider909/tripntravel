// Security checks for the local backend and the response headers.
// Start a local-mode server first (NEXT_PUBLIC_APP_MODE=local) and run:
//   TEST_BASE_URL=http://localhost:3200 node test-security.mjs
const base = process.env.TEST_BASE_URL || 'http://localhost:3200';
let failed = 0;

function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  -> ${detail}`}`);
  if (!ok) failed++;
}

async function call(path, init = {}) {
  const res = await fetch(base + path, init);
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {}
  return { status: res.status, headers: res.headers, data, text };
}

const json = (body, extra = {}) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...extra },
  body: JSON.stringify(body),
});

// 1. Security headers
const home = await call('/');
const csp = home.headers.get('content-security-policy') || '';
check('CSP header present', csp.includes("default-src 'self'"));
check('CSP blocks plugins and framing', csp.includes("object-src 'none'") && csp.includes("frame-ancestors 'self'"));
check('X-Content-Type-Options nosniff', home.headers.get('x-content-type-options') === 'nosniff');
check('X-Frame-Options SAMEORIGIN', home.headers.get('x-frame-options') === 'SAMEORIGIN');
check('HSTS header', (home.headers.get('strict-transport-security') || '').includes('max-age='));
check('Referrer-Policy set', !!home.headers.get('referrer-policy'));
check('No X-Powered-By', !home.headers.get('x-powered-by'));

// 2. Password rules and sign-up
const email = `sec-${Date.now()}@example.com`;
const password = 'Str0ng-test-pass!';
const weak = await call('/api/local/auth/v1/signup/', json({ email: `w${email}`, password: 'abc' }));
check('Short password refused at sign-up', weak.status >= 400 && weak.status < 500, `status ${weak.status}`);
const long = await call('/api/local/auth/v1/signup/', json({ email: `l${email}`, password: 'x'.repeat(500) }));
check('Overlong password refused at sign-up', long.status >= 400 && long.status < 500, `status ${long.status}`);

const signup = await call('/api/local/auth/v1/signup/', json({ email, password }));
check('Valid sign-up works', signup.status === 200, `status ${signup.status} ${signup.text.slice(0, 120)}`);

const login = await call('/api/local/auth/v1/token/?grant_type=password', json({ email, password }));
const token = login.data?.access_token;
check('Sign-in returns a token', login.status === 200 && !!token, `status ${login.status}`);
const userId = login.data?.user?.id;

// 3. Authorization
const noAuth = await call('/api/local/rest/v1/quote_requests/?select=*');
check('Reading requests without a token is not allowed to leak rows', noAuth.status === 401 || noAuth.status === 403 || (noAuth.status === 200 && Array.isArray(noAuth.data) && noAuth.data.length === 0), `status ${noAuth.status}`);
const forged = await call('/api/local/rest/v1/quote_requests/?select=*', {
  headers: { Authorization: 'Bearer ' + (token || 'x').slice(0, -3) + 'abc' },
});
check('Tampered token is rejected', forged.status === 401 || forged.status === 403 || (forged.status === 200 && forged.data?.length === 0), `status ${forged.status}`);
const patch = await call('/api/local/rest/v1/quote_requests/?id=eq.1', {
  method: 'PATCH',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  body: JSON.stringify({ status: 'confirmed' }),
});
check('Customer cannot PATCH quote_requests', patch.status === 401 || patch.status === 403, `status ${patch.status}`);

// 4. Uploads
const auth = { Authorization: `Bearer ${token}` };
const okUpload = await call(`/api/local/storage/v1/object/documents/${userId}/receipts/ok.pdf`, {
  method: 'POST',
  headers: { ...auth, 'Content-Type': 'application/pdf' },
  body: Buffer.from('%PDF-1.4 test'),
});
check('Customer can upload a receipt to their own folder', okUpload.status === 200, `status ${okUpload.status}`);
const badExt = await call(`/api/local/storage/v1/object/documents/${userId}/receipts/evil.html`, {
  method: 'POST',
  headers: auth,
  body: '<script>alert(1)</script>',
});
check('HTML upload refused (415)', badExt.status === 415, `status ${badExt.status}`);
const big = await call(`/api/local/storage/v1/object/documents/${userId}/receipts/big.pdf`, {
  method: 'POST',
  headers: auth,
  body: Buffer.alloc(11 * 1024 * 1024, 1),
});
check('Oversized upload refused (413)', big.status === 413, `status ${big.status}`);
const otherFolder = await call('/api/local/storage/v1/object/documents/someone-else/x.pdf', {
  method: 'POST',
  headers: auth,
  body: 'x',
});
check("Cannot upload into another user's folder", otherFolder.status === 403, `status ${otherFolder.status}`);
const traversal = await call(`/api/local/storage/v1/object/documents/${userId}/..%2F..%2Fx.pdf`, {
  method: 'POST',
  headers: auth,
  body: 'x',
});
check('Path traversal refused', traversal.status === 400 || traversal.status === 403, `status ${traversal.status}`);
const readOther = await call('/api/local/storage/v1/object/authenticated/documents/someone-else/x.pdf', { headers: auth });
check("Cannot read another user's document", readOther.status === 403, `status ${readOther.status}`);
const readNoAuth = await call(`/api/local/storage/v1/object/authenticated/documents/${userId}/receipts/ok.pdf`);
check('Documents need sign-in to read', readNoAuth.status === 401, `status ${readNoAuth.status}`);

// Only the owner sees and changes staff access.
for (const fn of ['staff_list', 'set_staff']) {
  const body = { p_email: email, p_level: 'owner' };
  const visitor = await call(`/api/local/rest/v1/rpc/${fn}/`, json(body));
  check(`Visitor cannot use ${fn}`, visitor.status === 401, `status ${visitor.status}`);
  const customer = await call(`/api/local/rest/v1/rpc/${fn}/`, json(body, auth));
  check(`Customer cannot use ${fn}`, customer.status === 403, `status ${customer.status}`);
}
const still = await call('/api/local/rest/v1/rpc/is_admin/', json({}, auth));
check('Customer is still not staff', still.data === false, `answer ${still.text.slice(0, 80)}`);

// 5. The customer removes the account: everything of theirs goes and the sign-in ends.
const gone = await call('/api/local/rest/v1/rpc/delete_my_account/', json({}, auth));
check('Customer can delete their own account', gone.status === 200, `status ${gone.status} ${gone.text.slice(0, 120)}`);
const after = await call('/api/local/rest/v1/bookings/?select=*', { headers: auth });
check('A deleted account is signed out', after.status === 401, `status ${after.status}`);

// 6. Brute-force limiter (last, because it locks this address+email out for ten minutes)
const target = `brute-${Date.now()}@example.com`;
let limited = 0;
for (let i = 0; i < 12; i++) {
  const r = await call('/api/local/auth/v1/token/?grant_type=password', json({ email: target, password: 'wrong-' + i }));
  if (r.status === 429) limited++;
}
check('Repeated wrong sign-ins get 429', limited > 0, `429 count ${limited}`);

console.log(failed ? `\n${failed} security check(s) failed` : '\nAll security checks passed');
process.exit(failed ? 1 : 0);

