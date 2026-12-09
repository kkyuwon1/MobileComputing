// 로그인 화면. 오른쪽 위 계정 아이콘(로그인 전)에서 열린다.
// 소셜 로그인(Google·카카오 등)과 이메일 로그인·회원가입·비밀번호 찾기를 한 화면에서 처리한다.

import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { MIN_PASSWORD, PROVIDERS, PROVIDER_NAMES, sendPasswordReset, signInWithEmail, signInWithProvider, signUpWithEmail } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { useSyncState } from '../lib/sync';
import { Btn, Field, Link, Txt, useRequest, useTheme } from '../ui';

// 각 서비스의 브랜드 가이드에 맞춘 버튼 모양 (이 색들은 앱 색과 별개로 지켜야 한다)
const LOOKS = {
    google: { icon: 'google', bg: '#ffffff', fg: '#3c4043', border: '#dadce0' },
    kakao: { icon: 'chat', bg: '#FEE500', fg: '#191919' },
    apple: { icon: 'apple', bg: '#000000', fg: '#ffffff' },
    github: { icon: 'github', bg: '#24292e', fg: '#ffffff' },
};

const MODES = {
    signIn: { heading: '로그인', submit: '로그인', run: signInWithEmail },
    signUp: { heading: '새 계정 만들기', submit: '계정 만들기', run: signUpWithEmail },
    reset: { heading: '비밀번호 다시 정하기', submit: '재설정 메일 보내기', run: sendPasswordReset },
};

export default function LoginScreen({ navigation }) {
    const t = useTheme();
    const session = useSyncState((s) => s.session);
    const [mode, setMode] = useState('signIn');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const { busy, message, run } = useRequest();

    // 로그인이 끝나면(소셜·이메일·메일 링크 모두) 이 화면을 닫는다
    useEffect(() => {
        if (session && navigation.canGoBack()) navigation.goBack();
    }, [session, navigation]);

    if (!supabase) {
        return (
            <View style={styles.content}>
                <Txt serif style={styles.heading}>
                    아직 서버가 연결되지 않았어요
                </Txt>
                <Txt soft style={styles.lead}>
                    .env에 Supabase 주소와 키를 넣으면 로그인할 수 있어요. 그 전에도 이 폰에서는 모든 기능을 쓸 수 있어요.
                </Txt>
            </View>
        );
    }

    const needsPassword = mode !== 'reset';
    const minPassword = mode === 'signUp' ? MIN_PASSWORD : 1; // 예전 규칙(6자)으로 만든 계정도 로그인할 수 있게
    const ready = !busy && email.includes('@') && (!needsPassword || password.length >= minPassword);

    return (
        <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={styles.content}>
            <Txt serif style={styles.heading}>
                {MODES[mode].heading}
            </Txt>
            <Txt soft style={styles.lead}>
                로그인하면 기록과 사진이 서버에 보관되고, 다른 폰에서도 이어서 쓸 수 있어요.
            </Txt>

            {mode === 'signIn' ? (
                <>
                    {PROVIDERS.map((provider) => (
                        <SocialButton key={provider} provider={provider} disabled={busy} onPress={run(() => signInWithProvider(provider))} />
                    ))}
                    {PROVIDERS.length ? (
                        <View style={styles.divider}>
                            <View style={[styles.line, { backgroundColor: t.rule }]} />
                            <Txt style={[styles.dividerText, { color: t.faint }]}>또는 이메일로</Txt>
                            <View style={[styles.line, { backgroundColor: t.rule }]} />
                        </View>
                    ) : null}
                </>
            ) : null}

            <Field label="이메일" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
            {needsPassword ? (
                <Field
                    label={mode === 'signUp' ? `비밀번호 (${MIN_PASSWORD}자 이상)` : '비밀번호'}
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry
                    autoCapitalize="none"
                    autoComplete={mode === 'signUp' ? 'new-password' : 'current-password'}
                />
            ) : null}
            {message ? <Txt style={styles.message}>{message}</Txt> : null}
            <Btn title={MODES[mode].submit} disabled={!ready} onPress={run(() => MODES[mode].run(email, password))} style={styles.submit} />

            {/* 소셜 로그인이 켜져 있으면 새 사람은 소셜로 가입한다. 이메일은 이미 있는 계정의 로그인만 남긴다
                (Supabase 기본 메일은 팀원 주소에만 가서 다른 사람은 가입·재설정 메일을 받지 못한다) */}
            {PROVIDERS.length ? null : (
                <View style={styles.links}>
                    {mode === 'signIn' ? (
                        <>
                            <Link title="회원가입" onPress={() => setMode('signUp')} style={styles.link} />
                            <Link title="비밀번호를 잊었어요" tone="soft" onPress={() => setMode('reset')} style={styles.link} />
                        </>
                    ) : (
                        <Link title="로그인으로 돌아가기" onPress={() => setMode('signIn')} style={styles.link} />
                    )}
                </View>
            )}

            <Txt style={[styles.note, { color: t.faint }]}>로그인하지 않아도 이 폰에서는 모든 기능을 쓸 수 있어요.</Txt>
        </ScrollView>
    );
}

function SocialButton({ provider, disabled, onPress }) {
    const look = LOOKS[provider] ?? { icon: 'login', bg: '#eeeeee', fg: '#333333' };
    return (
        <TouchableOpacity
            accessibilityRole="button"
            disabled={disabled}
            onPress={onPress}
            style={[styles.social, { backgroundColor: look.bg, borderColor: look.border ?? look.bg }, disabled && styles.disabled]}
        >
            <MaterialCommunityIcons name={look.icon} size={20} color={look.fg} />
            <Text style={[styles.socialText, { color: look.fg }]}>{PROVIDER_NAMES[provider] ?? provider}로 계속하기</Text>
        </TouchableOpacity>
    );
}

const styles = StyleSheet.create({
    content: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 40 },
    heading: { fontSize: 26, lineHeight: 36 },
    lead: { marginTop: 6, marginBottom: 28, lineHeight: 23 },
    social: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: 48, borderRadius: 12, borderWidth: 1, marginBottom: 10, gap: 8 },
    socialText: { fontSize: 16, fontWeight: '600' },
    disabled: { opacity: 0.5 },
    divider: { flexDirection: 'row', alignItems: 'center', marginTop: 18, marginBottom: 22 },
    line: { flex: 1, height: StyleSheet.hairlineWidth },
    dividerText: { marginHorizontal: 12, fontSize: 13 },
    message: { marginBottom: 4 },
    submit: { marginTop: 10 },
    links: { flexDirection: 'row', marginTop: 10 },
    link: { marginRight: 22 },
    note: { marginTop: 28, fontSize: 12, lineHeight: 18 },
});
