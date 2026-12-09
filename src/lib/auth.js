// 로그인·계정 관리. 화면은 이 함수들만 부르고 Supabase 인증을 직접 다루지 않는다.
//
// 소셜 로그인 흐름 (앱):
//   1) Supabase에 로그인 주소를 받아 브라우저 창으로 연다 (Google·카카오 로그인 화면)
//   2) 로그인이 끝나면 브라우저가 redirectUrl()로 돌아오며 ?code=... 를 넘긴다
//   3) 그 code를 세션으로 바꾼다 (completeAuth)
// 메일 인증·비밀번호 재설정 링크도 같은 주소로 앱을 열기 때문에 useAuthLinks가 같은 방식으로 처리한다.

import { useEffect } from 'react';
import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useStore } from '../store';
import { notify } from '../ui';
import { parseAuthParams } from './authUrl.js';
import { PHOTO_BUCKET } from './records.js';
import { supabase } from './supabase';

// 로그인 화면에 버튼으로 보여 줄 소셜 로그인. Supabase 대시보드에서 켠 것만 적는다.
// 값이 없으면(EAS 빌드에 넣지 않았을 때 등) 이메일 로그인만 보인다. 켜지 않은 버튼이 나오면 눌러도 실패하기 때문이다.
export const PROVIDERS = (process.env.EXPO_PUBLIC_AUTH_PROVIDERS ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

// 새 비밀번호의 최소 길이. Supabase 대시보드(Sign In / Providers → Email)의 Minimum password length와 같게 둔다.
export const MIN_PASSWORD = 8;

export const PROVIDER_NAMES = { email: '이메일', google: 'Google', kakao: '카카오', apple: 'Apple', github: 'GitHub' };

// 자주 나오는 서버 오류는 한국어로 바꿔 보여 준다 (error.code는 Supabase Auth의 오류 코드)
const MESSAGES = {
    invalid_credentials: '이메일 또는 비밀번호가 맞지 않아요.',
    user_already_exists: '이미 가입된 이메일이에요. 로그인해 주세요.',
    email_not_confirmed: '메일 인증을 먼저 마쳐 주세요. 받은 메일의 링크를 누르면 됩니다.',
    weak_password: '비밀번호가 너무 쉬워요. 더 길거나 복잡하게 정해 주세요.',
    same_password: '지금 쓰는 비밀번호와 달라야 해요.',
    over_email_send_rate_limit: '메일을 너무 자주 보냈어요. 잠시 뒤에 다시 해 주세요.',
    over_request_rate_limit: '요청이 너무 많아요. 잠시 뒤에 다시 해 주세요.',
    provider_disabled: '이 로그인 방식은 아직 서버에서 켜지지 않았어요.',
    validation_failed: '입력한 값을 다시 확인해 주세요.',
};
function check(error) {
    if (error) throw new Error(MESSAGES[error.code] ?? error.message);
}

// 로그인 뒤 돌아올 주소. Supabase 대시보드의 Redirect URLs에 등록해야 한다.
//   개발(Expo Go): exp://<PC IP>:8081/--/auth-callback   설치한 앱: mobilecomputing://auth-callback
export const redirectUrl = () => (Platform.OS === 'web' ? window.location.origin : Linking.createURL('auth-callback'));

export async function signInWithProvider(provider) {
    const redirectTo = redirectUrl();
    if (Platform.OS === 'web') {
        // 웹은 페이지째 다녀오고, 돌아온 주소의 code는 supabase가 알아서 처리한다
        const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo } });
        check(error);
        return;
    }
    const { data, error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo, skipBrowserRedirect: true } });
    check(error);
    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (result.type === 'success') await completeAuth(result.url);
}

// Android에서는 같은 주소가 브라우저 창 결과와 링크 이벤트로 두 번 들어올 수 있어서 한 번만 처리한다
const handled = new Set();

// 돌아온 주소에 담긴 값으로 로그인을 마친다. 처리할 값이 없으면 false.
export async function completeAuth(url) {
    const p = parseAuthParams(url);
    if (p.error || p.error_description) throw new Error(p.error_description || p.error);
    const key = p.code || p.access_token;
    if (!key || handled.has(key)) return false;
    handled.add(key);
    const { error } = p.code
        ? await supabase.auth.exchangeCodeForSession(p.code)
        : await supabase.auth.setSession({ access_token: p.access_token, refresh_token: p.refresh_token });
    check(error);
    return true;
}

export async function signInWithEmail(email, password) {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    check(error);
}

// 메일 인증이 켜져 있으면 세션 없이 돌아오고, 메일의 링크를 누르면 로그인된다
export async function signUpWithEmail(email, password) {
    const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { emailRedirectTo: redirectUrl() },
    });
    check(error);
    // 이미 가입된 이메일이면 서버는 오류 없이 빈 계정 정보만 돌려주고 메일은 보내지 않는다
    if (!data.session && data.user?.identities?.length === 0) throw new Error(MESSAGES.user_already_exists);
    return data.session ? null : '확인 메일을 보냈어요. 이 폰에서 메일의 링크를 누르면 로그인됩니다.';
}

export async function sendPasswordReset(email) {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: redirectUrl() });
    check(error);
    return '비밀번호 재설정 메일을 보냈어요. 이 폰에서 메일의 링크를 열어 주세요.';
}

export async function changePassword(password) {
    const { error } = await supabase.auth.updateUser({ password });
    check(error);
    return '비밀번호를 바꿨어요.';
}

export async function signOut() {
    const { error } = await supabase.auth.signOut();
    check(error);
}

// 회원 탈퇴: 서버의 사진 → 계정(기록은 계정과 함께 지워진다) 순서로 지운다. 이 기기의 기록은 남는다.
export async function deleteAccount() {
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user.id;
    if (!userId) throw new Error('로그인 상태가 아니에요.');

    // Storage 파일은 DB에서 직접 지울 수 없어서 앱에서 먼저 지운다
    const bucket = supabase.storage.from(PHOTO_BUCKET);
    for (;;) {
        const { data: files, error } = await bucket.list(userId, { limit: 100 });
        check(error);
        if (!files.length) break;
        const { error: removeError } = await bucket.remove(files.map((f) => `${userId}/${f.name}`));
        check(removeError);
        if (files.length < 100) break;
    }

    const { error } = await supabase.rpc('delete_my_account');
    check(error);
    await supabase.auth.signOut({ scope: 'local' }); // 서버에서는 이미 지워졌으니 이 기기의 로그인 정보만 지운다
    useStore.getState().detachAccount();
}

// 앱 최상단에서 한 번만 쓴다. 메일 인증·비밀번호 재설정 링크로 앱이 열리면 로그인을 마치고,
// 재설정 링크였으면 onRecovery를 부른다(새 비밀번호 입력 화면으로 보내기).
export function useAuthLinks(onRecovery) {
    useEffect(() => {
        if (!supabase) return;
        const auth = supabase.auth.onAuthStateChange((event) => {
            if (event === 'PASSWORD_RECOVERY') setTimeout(onRecovery, 0);
        });
        if (Platform.OS === 'web') return () => auth.data.subscription.unsubscribe(); // 웹은 supabase가 주소를 직접 처리

        const handle = (url) => url && completeAuth(url).catch((e) => notify('로그인하지 못했어요', e.message));
        Linking.getInitialURL().then(handle);
        const link = Linking.addEventListener('url', ({ url }) => handle(url));
        return () => {
            auth.data.subscription.unsubscribe();
            link.remove();
        };
    }, []);
}
