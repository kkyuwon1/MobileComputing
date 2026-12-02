// '식사' 페이지: 고른 날 먹은 열량을 크게, 그 아래로 아침·점심·저녁·간식.
// 끼니를 누르면 고치는 화면(MealEditScreen)으로 가고, 맨 아래에서 사진이나 직접 입력으로 기록을 더한다.

import { useMemo, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import Photo from '../components/Photo';
import { formatDay, relativeDay, shiftDay } from '../lib/date.js';
import { bmr, walkingKcal } from '../lib/health.js';
import { pickMealPhoto } from '../lib/mealPhoto';
import { describeItems, groupMeals, sumKcal } from '../lib/meals.js';
import { getDaily, getProfile, mealsOn } from '../lib/records.js';
import { useSyncState } from '../lib/sync';
import { useStore } from '../store';
import { Link, Page, Txt, notify, useTheme, useToday } from '../ui';

const kcal = (n) => `${n.toLocaleString()} kcal`;

// 먹은 열량과 그날 쓴 열량(기초대사량 + 걷기)을 견주는 한 문장
function summary({ total, burned, isToday }) {
    if (!total) return isToday ? '오늘은 아직 식사 기록이 없어요.' : '이날은 식사 기록이 없어요.';
    if (burned == null) return '내 정보에 키·몸무게·나이·성별을 적으면 쓴 열량과 견줘 볼 수 있어요.';
    const diff = burned - total;
    if (diff === 0) return `쓴 열량 ${kcal(burned)}만큼 먹었어요.`;
    return `쓴 열량 ${kcal(burned)}보다 ${kcal(Math.abs(diff))} ${diff > 0 ? '적게' : '더'} 먹었어요.`;
}

export default function MealScreen() {
    const t = useTheme();
    const navigation = useNavigation();
    const records = useStore((s) => s.records);
    const signedIn = useSyncState((s) => !!s.session);
    const today = useToday();
    const [date, setDate] = useState(today);

    const { slots, total } = useMemo(() => groupMeals(mealsOn(records, date)), [records, date]);
    const profile = getProfile(records);
    const base = bmr(profile);
    const burned = base == null ? null : base + walkingKcal(getDaily(records, date).steps, profile);

    const addFromPhoto = async (fromCamera) => {
        try {
            const photoUri = await pickMealPhoto(fromCamera);
            if (photoUri) navigation.navigate('Meal', { date, photoUri });
        } catch (e) {
            notify('사진을 넣지 못했어요', e?.message ?? String(e));
        }
    };

    return (
        <Page>
            <View style={styles.dateRow}>
                <DayArrow icon="chevron-left" label="전날" onPress={() => setDate(shiftDay(date, -1))} />
                <Txt style={styles.dateText}>
                    {formatDay(date)}
                    <Txt soft>{`  ${relativeDay(date, today)}`}</Txt>
                </Txt>
                <DayArrow icon="chevron-right" label="다음 날" disabled={date >= today} onPress={() => setDate(shiftDay(date, 1))} />
            </View>

            <Txt serif style={styles.big}>
                {kcal(total)}
            </Txt>
            <Txt soft style={styles.sentence}>
                {summary({ total, burned, isToday: date === today })}
            </Txt>

            {slots.map((slot) => (
                <View key={slot.key} style={[styles.slot, { borderColor: t.rule }]}>
                    <View style={styles.slotHead}>
                        <Txt bold>{slot.label}</Txt>
                        <Txt style={{ color: slot.kcal ? t.ink : t.faint }}>{slot.kcal ? kcal(slot.kcal) : '—'}</Txt>
                    </View>
                    {slot.meals.map((meal) => (
                        <TouchableOpacity
                            key={meal.id}
                            accessibilityRole="button"
                            accessibilityLabel={`${slot.label} ${describeItems(meal.data.items)} 고치기`}
                            onPress={() => navigation.navigate('Meal', { date, id: meal.id })}
                            style={styles.meal}
                        >
                            {meal.data.photo ? <Photo id={meal.data.photo} size={44} /> : null}
                            <Txt style={styles.mealText} numberOfLines={2}>
                                {describeItems(meal.data.items)}
                            </Txt>
                            <Txt soft style={styles.mealKcal}>
                                {sumKcal(meal.data.items).toLocaleString()}
                            </Txt>
                        </TouchableOpacity>
                    ))}
                </View>
            ))}

            <View style={styles.addRow}>
                <Link icon="camera-outline" title="사진 찍기" onPress={() => addFromPhoto(true)} style={styles.add} />
                <Link icon="image-outline" title="앨범에서" accessibilityLabel="앨범에서 사진 고르기" onPress={() => addFromPhoto(false)} style={styles.add} />
                <Link icon="pencil-outline" title="직접 적기" onPress={() => navigation.navigate('Meal', { date })} style={styles.add} />
            </View>
            <Txt style={[styles.hint, { color: t.faint }]}>
                {signedIn ? '사진을 고르면 음식과 열량을 채워 줘요.' : '로그인하면 사진을 보고 음식과 열량을 채워 줘요.'}
            </Txt>
        </Page>
    );
}

function DayArrow({ icon, label, disabled, onPress }) {
    const t = useTheme();
    return (
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} disabled={disabled} hitSlop={10} onPress={onPress} style={disabled && styles.disabled}>
            <MaterialCommunityIcons name={icon} size={24} color={t.soft} />
        </TouchableOpacity>
    );
}

const styles = StyleSheet.create({
    dateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
    dateText: { fontSize: 15 },
    disabled: { opacity: 0.25 },
    big: { fontSize: 44, lineHeight: 56, marginTop: 20 },
    sentence: { marginTop: 4, lineHeight: 23, marginBottom: 12 },
    slot: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 12 },
    slotHead: { flexDirection: 'row', justifyContent: 'space-between' },
    meal: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 10 },
    mealText: { flex: 1, lineHeight: 21 },
    mealKcal: { fontSize: 13 },
    addRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 16 },
    add: { marginRight: 20 },
    hint: { fontSize: 12, lineHeight: 18, marginTop: 4 },
});
