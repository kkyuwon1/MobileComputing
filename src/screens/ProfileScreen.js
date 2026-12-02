// '내 정보' 페이지: 키·몸무게·나이·성별(활동 페이지의 열량 계산에 쓴다).
// 어두운 화면 전환과 로그인·계정 관리는 오른쪽 위 아이콘들(App.js)에서 한다.

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { bmr } from '../lib/health.js';
import { PROFILE_ID, getProfile } from '../lib/records.js';
import { saveProfile, useStore } from '../store';
import { Btn, Field, Option, Page, Txt } from '../ui';

const EMPTY = { height: '', weight: '', age: '', gender: '' };
const GENDERS = [
    ['male', '남성'],
    ['female', '여성'],
];

export default function ProfileScreen() {
    const records = useStore((s) => s.records);

    return (
        <Page>
            {/* 저장하거나 서버에서 새 값을 받으면 입력란을 그 값으로 다시 채운다 */}
            <ProfileForm key={records[PROFILE_ID]?.updatedAt} saved={getProfile(records)} />
        </Page>
    );
}

function ProfileForm({ saved }) {
    const initial = {
        ...EMPTY,
        ...Object.fromEntries(Object.entries(saved).map(([key, value]) => [key, String(value ?? '')])),
    };
    const [form, setForm] = useState(initial);
    const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));

    const result = bmr(form);
    const changed = Object.keys(EMPTY).some((key) => form[key] !== initial[key]);

    return (
        <>
            <View style={styles.numbers}>
                <Field label="키 (cm)" value={form.height} onChangeText={set('height')} keyboardType="numeric" style={styles.number} />
                <Field label="몸무게 (kg)" value={form.weight} onChangeText={set('weight')} keyboardType="numeric" style={styles.number} />
                <Field label="나이" value={form.age} onChangeText={set('age')} keyboardType="numeric" style={styles.number} />
            </View>
            <Txt soft style={styles.label}>
                성별
            </Txt>
            <View style={styles.genders}>
                {GENDERS.map(([value, label]) => (
                    <Option key={value} label={label} on={form.gender === value} onPress={() => set('gender')(value)} />
                ))}
            </View>

            <Txt serif style={styles.result}>
                {result == null ? '모두 적으면 하루 기초대사량을 계산해요.' : `하루 기초대사량은 ${result.toLocaleString()} kcal예요.`}
            </Txt>
            <Btn title={changed ? '저장하기' : '저장됨'} disabled={!changed || result == null} onPress={() => saveProfile(form)} />
        </>
    );
}

const styles = StyleSheet.create({
    numbers: { flexDirection: 'row', gap: 16, marginTop: 8 },
    number: { flex: 1 },
    label: { fontSize: 13 },
    genders: { flexDirection: 'row', marginTop: 4 },
    result: { fontSize: 17, lineHeight: 28, marginTop: 24, marginBottom: 16 },
});
