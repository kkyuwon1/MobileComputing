// Supabase 연결 점검. .env가 실제 프로젝트를 가리키고 schema.sql이 실행됐는지 확인한다.
// 아무것도 쓰거나 지우지 않는다(로그인하지 않은 상태로, 막혀야 할 요청이 막히는지만 본다).
//
//   node --env-file=.env scripts/check-supabase.mjs

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.replace(/\/+$/, '');
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const listed = (process.env.EXPO_PUBLIC_AUTH_PROVIDERS ?? '').split(',').map((p) => p.trim()).filter(Boolean);

let failed = 0;
const ok = (msg) => console.log(`  ✓ ${msg}`);
const warn = (msg) => console.log(`  ! ${msg}`);
const fail = (msg) => {
    failed += 1;
    console.log(`  ✗ ${msg}`);
};

// supabase-js와 같은 헤더로 요청한다
async function call(path, init = {}) {
    const res = await fetch(`${url}${path}`, {
        ...init,
        headers: { apikey: key, Authorization: `Bearer ${key}`, ...init.headers },
    });
    const text = await res.text();
    let body = text;
    try {
        body = JSON.parse(text);
    } catch {}
    return { status: res.status, body };
}
const codeOf = (body) => String(body?.code ?? body?.error_code ?? body?.statusCode ?? '');
const show = ({ status, body }) => `HTTP ${status} ${typeof body === 'string' ? body.slice(0, 120) : JSON.stringify(body).slice(0, 160)}`;

function jwtRole(k) {
    try {
        return JSON.parse(Buffer.from(k.split('.')[1], 'base64url').toString()).role;
    } catch {
        return null;
    }
}

console.log('\n.env');
if (!url || !key) {
    fail('EXPO_PUBLIC_SUPABASE_URL과 EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY를 .env에 넣어 주세요.');
    process.exit(1);
}
if (key.startsWith('sb_secret_') || jwtRole(key) === 'service_role') {
    fail('Secret(service_role) 키가 들어 있어요. 앱에 넣으면 누구나 모든 데이터를 볼 수 있습니다. Publishable key로 바꿔 주세요.');
    process.exit(1);
}
ok(`${url}`);
ok(key.startsWith('sb_publishable_') ? 'Publishable key' : jwtRole(key) === 'anon' ? 'anon key (예전 방식, 사용 가능)' : '키 형식을 알 수 없음 — 아래 결과로 판단');

console.log('\n인증 설정');
try {
    const r = await call('/auth/v1/settings');
    if (r.status !== 200) {
        fail(`설정을 읽지 못했어요: ${show(r)} — URL이나 키를 확인해 주세요.`);
        process.exit(1);
    }
    const external = r.body.external ?? {};
    const enabled = Object.keys(external).filter((p) => external[p] && !['email', 'phone', 'anonymous_users'].includes(p));
    external.email ? ok('이메일 로그인 켜짐') : fail('이메일 로그인이 꺼져 있어요 (Authentication → Sign In / Providers → Email).');
    if (r.body.disable_signup) fail('새 회원가입이 막혀 있어요 (Authentication → Sign In / Providers → "Allow new users to sign up").');
    else ok('회원가입 허용');
    if (r.body.mailer_autoconfirm) warn('메일 인증 없이 가입됨 (Confirm email 꺼짐). 실제 서비스라면 켜는 걸 권장');
    else ok('가입 시 메일 인증 (Confirm email 켜짐)');
    ok(`켜진 소셜 로그인: ${enabled.length ? enabled.join(', ') : '없음'}`);
    const notEnabled = listed.filter((p) => !external[p]);
    if (notEnabled.length) fail(`.env의 EXPO_PUBLIC_AUTH_PROVIDERS에 있지만 서버에서 꺼진 것: ${notEnabled.join(', ')} — 버튼을 누르면 오류가 납니다.`);
    const notListed = enabled.filter((p) => !listed.includes(p));
    if (notListed.length) warn(`서버에서 켰지만 앱 버튼에 없는 것: ${notListed.join(', ')} — EXPO_PUBLIC_AUTH_PROVIDERS에 추가하세요.`);
} catch (e) {
    fail(`서버에 연결하지 못했어요: ${e.message}`);
    process.exit(1);
}

console.log('\n스키마 (supabase/schema.sql)');

// 기록 테이블: 로그인 안 한 요청은 행이 하나도 보이지 않거나(RLS) 권한 오류여야 한다
{
    const r = await call('/rest/v1/records?select=id&limit=1');
    const code = codeOf(r.body);
    if (r.status === 200 && Array.isArray(r.body) && r.body.length === 0) ok('records 테이블 있음, 로그인 안 하면 행이 보이지 않음');
    else if (code === '42501') ok('records 테이블 있음, 로그인 안 하면 접근 불가');
    else if (code === 'PGRST205' || code === '42P01') fail('records 테이블이 없어요. SQL Editor에서 schema.sql을 실행해 주세요.');
    else if (r.status === 200) fail('로그인하지 않았는데 기록이 보여요! 권한(RLS) 설정을 확인해 주세요.');
    else fail(`records 확인 실패: ${show(r)}`);
}

// 탈퇴 함수: 로그인 안 한 요청은 부를 수 없어야 한다 (불려도 auth.uid()가 없어 아무것도 지우지 않는다)
{
    const r = await call('/rest/v1/rpc/delete_my_account', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    const code = codeOf(r.body);
    if (code === '42501') ok('delete_my_account 함수 있음, 로그인 안 하면 부를 수 없음');
    else if (code === 'PGRST202') fail('delete_my_account 함수가 없어요. schema.sql을 다시 실행해 주세요.');
    else if (code === 'P0001') warn('delete_my_account가 로그인 없이도 불려요(내부에서 거부됨). schema.sql의 revoke 줄이 실행됐는지 확인해 주세요.');
    else fail(`delete_my_account 확인 실패: ${show(r)}`);
}

// 사진 버킷: 버킷이 있으면 업로드 요청이 권한(RLS)에서 막히고, 없으면 "Bucket not found"가 난다
{
    const r = await call('/storage/v1/object/photos/check-supabase/probe.txt', {
        method: 'POST',
        headers: { 'content-type': 'text/plain', 'x-upsert': 'false' },
        body: 'probe',
    });
    const text = JSON.stringify(r.body);
    if (/row-level security|Unauthorized|403/i.test(text) && !/not.?found/i.test(text)) ok('photos 버킷 있음, 로그인 안 하면 올릴 수 없음');
    else if (/bucket not found|not_found/i.test(text)) fail('photos 버킷이 없어요. schema.sql을 다시 실행해 주세요.');
    else if (r.status === 200) fail('로그인하지 않았는데 사진을 올릴 수 있어요! Storage 정책을 확인해 주세요. (check-supabase/probe.txt를 지워 주세요)');
    else fail(`photos 버킷 확인 실패: ${show(r)}`);
}

console.log(failed ? `\n${failed}개 항목을 고쳐야 해요.` : '\n모두 통과. 앱을 다시 실행하면(npx expo start) 서버와 연결됩니다.');
process.exitCode = failed ? 1 : 0;
