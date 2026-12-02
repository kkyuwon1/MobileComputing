// 로그인·메일 인증 뒤 앱으로 돌아온 주소에서 인증 값을 꺼낸다.
// 값은 ?query(code, error)나 #fragment(access_token)에 실려 온다.
//
//   mobilecomputing://auth-callback?code=abc            → { code: 'abc' }
//   ...#access_token=x&refresh_token=y&type=recovery    → { access_token, refresh_token, type }

export function parseAuthParams(url) {
    const params = {};
    for (const part of String(url ?? '').split(/[?#]/).slice(1)) {
        for (const pair of part.split('&')) {
            const [key, value = ''] = pair.split('=');
            if (key) params[decodeURIComponent(key)] = decodeURIComponent(value.replace(/\+/g, ' '));
        }
    }
    return params;
}
