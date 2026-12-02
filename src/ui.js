// 여러 화면이 같이 쓰는 색·글꼴·기본 부품.
// 화면에서는 색을 직접 고르지 않고 useTheme()이 주는 값만 쓴다.
//
// 색: 해 진 뒤의 방. 옅은 자줏빛 회색 종이에 먹색 글씨, 강조는 바랜 자두색 하나.
// 글꼴: 날짜·숫자·일기처럼 '적어 둔 것'은 고운바탕(serif), 버튼 같은 조작 글씨는 시스템 고딕.
// 상자(카드·테두리)로 기능을 나누지 않고, 여백과 글자 크기로 위계를 만든다.

import { useEffect, useState } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { dateKey } from './lib/date.js';
import { useStore } from './store';

const palettes = {
    light: {
        mode: 'light',
        bg: '#F1EEEF', // 종이
        raised: '#E6E1E4', // 펼친 입력란처럼 한 겹 올라온 곳
        ink: '#2A2530', // 본문
        soft: '#6B626E', // 덜 중요한 글
        faint: '#A99FA7', // 지난달 날짜, 빈 칸 안내
        rule: '#D9D2D7', // 밑줄
        accent: '#6E4F63', // 누를 수 있는 것, 고른 것
        onAccent: '#F7F3F5',
        marks: { alcohol: '#A2676B', exercise: '#6F8160', diary: '#6E4F63', meal: '#A8834F' },
    },
    dark: {
        mode: 'dark',
        bg: '#1F1B22',
        raised: '#2A252E',
        ink: '#EDE7EC',
        soft: '#A39AA6',
        faint: '#6E6572',
        rule: '#3A333E',
        accent: '#C9A7BC',
        onAccent: '#1F1B22',
        marks: { alcohol: '#C98E90', exercise: '#A3B38F', diary: '#C9A7BC', meal: '#D2B07E' },
    },
};

export const FONTS = { serif: 'GowunBatang', serifBold: 'GowunBatang-Bold' };
// 자주 쓰는 한글 2,350자만 남긴 파일이다. 없는 글자는 시스템 글꼴로 그려진다. (assets/fonts/OFL.txt)
export const FONT_FILES = {
    [FONTS.serif]: require('../assets/fonts/GowunBatang-Regular.ttf'),
    [FONTS.serifBold]: require('../assets/fonts/GowunBatang-Bold.ttf'),
};

export function useTheme() {
    return palettes[useStore((s) => s.theme)];
}

// 일정 간격으로 현재 시각을 돌려준다. 경과 시간처럼 시간이 흐르면 바뀌는 표시에 쓴다.
export function useNow(intervalMs) {
    const [now, setNow] = useState(Date.now());
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), intervalMs);
        return () => clearInterval(timer);
    }, [intervalMs]);
    return now;
}

// 오늘 날짜 문자열. 자정이 지나면 값이 바뀐다.
export function useToday() {
    return dateKey(new Date(useNow(60 * 1000)));
}

// 알림창·확인창. 웹(react-native-web)의 Alert는 아무것도 띄우지 않아서 브라우저 창으로 대신한다.
export function notify(title, message) {
    if (Platform.OS === 'web') window.alert(message ? `${title}\n\n${message}` : title);
    else Alert.alert(title, message);
}

export function confirm(title, message, okLabel) {
    if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${title}\n\n${message}`));
    return new Promise((resolve) =>
        Alert.alert(title, message, [
            { text: '취소', style: 'cancel', onPress: () => resolve(false) },
            { text: okLabel, style: 'destructive', onPress: () => resolve(true) },
        ])
    );
}

// 서버 요청 하나를 실행하면서 진행 중 여부와 결과 메시지를 관리한다.
// run(action)은 버튼의 onPress에 바로 넘길 수 있는 함수를 돌려준다. action이 문자열을 돌려주면 안내 문구로 보여 준다.
export function useRequest() {
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState(null);
    const run = (action) => async () => {
        setBusy(true);
        setMessage(null);
        try {
            setMessage((await action()) ?? null);
        } catch (e) {
            setMessage(e?.message ?? String(e));
        } finally {
            setBusy(false);
        }
    };
    return { busy, message, run };
}

// 한 페이지. 세로로 스크롤되고 글은 왼쪽 정렬이다.
export function Page({ children, style }) {
    return (
        <ScrollView
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[styles.page, style]}
        >
            {children}
        </ScrollView>
    );
}

// 글. serif는 고운바탕, soft는 덜 중요한 글.
export function Txt({ serif, bold, soft, style, ...props }) {
    const t = useTheme();
    const family = serif ? { fontFamily: bold ? FONTS.serifBold : FONTS.serif } : bold && { fontWeight: '600' };
    return <Text style={[styles.text, { color: soft ? t.soft : t.ink }, family, style]} {...props} />;
}

// 주된 행동 하나에만 쓰는 채운 버튼
export function Btn({ title, onPress, disabled, small, style }) {
    const t = useTheme();
    return (
        <TouchableOpacity
            onPress={onPress}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityState={{ disabled: !!disabled }}
            style={[styles.btn, small && styles.btnSmall, { backgroundColor: t.accent }, disabled && styles.disabled, style]}
        >
            <Text style={[styles.btnText, small && styles.btnTextSmall, { color: t.onAccent }]}>{title}</Text>
        </TouchableOpacity>
    );
}

// 글자로만 된 버튼. 덜 중요한 행동, 목록 안의 행동에 쓴다.
export function Link({ title, icon, onPress, disabled, tone, style, textStyle, accessibilityLabel }) {
    const t = useTheme();
    const color = tone === 'danger' ? t.marks.alcohol : tone === 'soft' ? t.soft : t.accent;
    return (
        <TouchableOpacity
            onPress={onPress}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel ?? title}
            accessibilityState={{ disabled: !!disabled }}
            hitSlop={6}
            style={[styles.link, disabled && styles.disabled, style]}
        >
            {icon ? <MaterialCommunityIcons name={icon} size={17} color={color} style={styles.linkIcon} /> : null}
            <Text style={[styles.linkText, { color }, textStyle]}>{title}</Text>
        </TouchableOpacity>
    );
}

// 여러 개 중 하나를 고르는 글자. 고른 것만 진하게, 아래에 짧은 줄.
export function Option({ label, on, onPress }) {
    const t = useTheme();
    return (
        <TouchableOpacity onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!on }} hitSlop={4} style={styles.option}>
            <Text style={[styles.optionText, { color: on ? t.ink : t.soft }, on && styles.optionOn]}>{label}</Text>
            <View style={[styles.optionMark, { backgroundColor: on ? t.accent : 'transparent' }]} />
        </TouchableOpacity>
    );
}

// 밑줄만 있는 입력란
export function Field({ label, style, ...input }) {
    const t = useTheme();
    const [focused, setFocused] = useState(false);
    return (
        <View style={[styles.field, style]}>
            {label ? <Txt soft style={styles.label}>{label}</Txt> : null}
            <TextInput
                accessibilityLabel={label ?? input.placeholder}
                placeholderTextColor={t.faint}
                autoCorrect={false}
                {...input}
                onFocus={(e) => {
                    setFocused(true);
                    input.onFocus?.(e);
                }}
                onBlur={(e) => {
                    setFocused(false);
                    input.onBlur?.(e);
                }}
                style={[styles.input, { color: t.ink, borderColor: focused ? t.accent : t.rule }]}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    page: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 40 },
    text: { fontSize: 15, lineHeight: 22 },
    btn: { height: 48, borderRadius: 12, paddingHorizontal: 22, alignItems: 'center', justifyContent: 'center' },
    btnSmall: { height: 38, borderRadius: 10, paddingHorizontal: 16 },
    btnText: { fontSize: 16, fontWeight: '600' },
    btnTextSmall: { fontSize: 14 },
    disabled: { opacity: 0.35 },
    link: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
    linkIcon: { marginRight: 4 },
    linkText: { fontSize: 15, fontWeight: '500' },
    option: { alignItems: 'center', paddingVertical: 6, marginRight: 18 },
    optionText: { fontSize: 15 },
    optionOn: { fontWeight: '600' },
    optionMark: { width: 14, height: 2, borderRadius: 1, marginTop: 4 },
    field: { alignSelf: 'stretch', marginBottom: 18 },
    label: { fontSize: 13, lineHeight: 18 },
    input: { height: 40, borderBottomWidth: 1, fontSize: 17, paddingHorizontal: 0, paddingVertical: 6 },
});
