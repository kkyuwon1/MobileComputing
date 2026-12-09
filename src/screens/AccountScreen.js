// 계정 화면. 오른쪽 위 계정 아이콘(로그인 후)에서 열린다.
// 비밀번호 재설정 메일의 링크로 앱이 열렸을 때도 이 화면으로 온다(route.params.recovery).

import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { MIN_PASSWORD, PROVIDER_NAMES, changePassword, deleteAccount, signOut } from '../lib/auth';
import { formatClock } from '../lib/date.js';
import { syncNow, useSyncState } from '../lib/sync';
import { useStore } from '../store';
import { Btn, Field, Link, Txt, confirm, useRequest, useTheme } from '../ui';

export default function AccountScreen({ navigation, route }) {
    const t = useTheme();
    const { session, syncing, error } = useSyncState();
    const lastSyncAt = useStore((s) => s.sync.lastSyncAt);
    const pending = useStore((s) => Object.keys(s.dirty).length + Object.keys(s.photoTrash).length);
    const { busy, message, run } = useRequest();

    // 로그아웃·탈퇴하면 화면을 닫는다
    useEffect(() => {
        if (!session && navigation.canGoBack()) navigation.goBack();
    }, [session, navigation]);
    if (!session) return null;

    const provider = session.user.app_metadata?.provider ?? 'email';
    const syncText = syncing
        ? '서버와 맞추는 중이에요.'
        : error
        ? `서버와 맞추지 못했어요. ${error}`
        : lastSyncAt
        ? `${formatClock(Date.parse(lastSyncAt))}에 서버와 맞췄어요.${pending ? ` 아직 올리지 않은 변경이 ${pending}개 있어요.` : ''}`
        : '아직 서버와 맞추지 않았어요.';

    const askDelete = async () => {
        const ok = await confirm(
            '회원 탈퇴',
            '서버에 있는 기록·사진과 계정이 모두 지워지고 되돌릴 수 없어요. 이 폰에 있는 기록은 남아요.',
            '탈퇴하기'
        );
        if (ok) await run(deleteAccount)();
    };

    return (
        <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={styles.content}>
            <Txt serif style={styles.email}>
                {session.user.email ?? '이메일 정보 없음'}
            </Txt>
            <Txt soft>{PROVIDER_NAMES[provider] ?? provider} 계정으로 로그인했어요.</Txt>

            <Section title="백업">
                <Txt style={[styles.sentence, error && { color: t.marks.alcohol }]}>{syncText}</Txt>
                <Link icon="sync" title="지금 맞추기" disabled={syncing} onPress={syncNow} />
            </Section>

            {provider === 'email' ? <PasswordSection recovery={!!route.params?.recovery} /> : null}

            <Section title="이 폰에서">
                <Link title="로그아웃" disabled={busy} onPress={run(signOut)} />
                <Link title="회원 탈퇴" tone="danger" disabled={busy} onPress={askDelete} />
                {message ? <Txt style={styles.sentence}>{message}</Txt> : null}
            </Section>
        </ScrollView>
    );
}

function PasswordSection({ recovery }) {
    const [password, setPassword] = useState('');
    const { busy, message, run } = useRequest();
    return (
        <Section title="비밀번호">
            {recovery ? <Txt style={styles.sentence}>재설정 링크로 들어왔어요. 새 비밀번호를 정해 주세요.</Txt> : null}
            <Field label={`새 비밀번호 (${MIN_PASSWORD}자 이상)`} value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="new-password" />
            <Btn
                small
                title="비밀번호 바꾸기"
                disabled={busy || password.length < MIN_PASSWORD}
                onPress={run(async () => {
                    const done = await changePassword(password);
                    setPassword('');
                    return done;
                })}
                style={styles.change}
            />
            {message ? <Txt style={styles.sentence}>{message}</Txt> : null}
        </Section>
    );
}

function Section({ title, children }) {
    return (
        <View style={styles.section}>
            <Txt bold style={styles.heading}>
                {title}
            </Txt>
            {children}
        </View>
    );
}

const styles = StyleSheet.create({
    content: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 40 },
    email: { fontSize: 22, lineHeight: 32 },
    section: { marginTop: 36 },
    heading: { marginBottom: 6 },
    sentence: { lineHeight: 23, marginBottom: 2 },
    change: { alignSelf: 'flex-start' },
});
