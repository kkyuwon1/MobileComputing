// 식사 한 번을 기록하거나 고치는 화면. '식사' 페이지에서 열린다.
//
//   params.date       기록할 날짜
//   params.id         고칠 식사 기록 id (없으면 새 기록)
//   params.photoUri   '사진 찍기'·'앨범에서'로 고른 사진. 열리자마자 줄여서 저장하고, 로그인했으면 분석해 항목을 채운다
//
// 저장 버튼을 눌러야 저장된다. 저장하지 않고 나가면 이 화면에서 새로 넣은 사진 파일은 지운다.

import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Photo from '../components/Photo';
import { analyzeMeal, pickMealPhoto, prepareMealPhoto } from '../lib/mealPhoto';
import { FOODS, SLOTS, normalizeItems, slotForHour, sumKcal } from '../lib/meals.js';
import { useSyncState } from '../lib/sync';
import { deleteMeal, discardMealPhoto, saveMeal, useStore } from '../store';
import { Btn, Link, Option, Txt, confirm, useTheme } from '../ui';

let draftKey = 0;
const toDraft = (item) => ({ key: ++draftKey, name: item.name ?? '', amount: item.amount ?? '', kcal: item.kcal == null ? '' : String(item.kcal) });

const STATUS_TEXT = { preparing: '사진을 줄이는 중이에요…', analyzing: '사진 속 음식을 보는 중이에요…' };

export default function MealEditScreen({ route, navigation }) {
    const { date, id, photoUri } = route.params;
    const t = useTheme();
    const signedIn = useSyncState((s) => !!s.session);
    const [saved] = useState(() => (id ? useStore.getState().records[id] : null));

    const [slot, setSlot] = useState(saved?.data.slot ?? slotForHour(new Date().getHours()));
    const [items, setItems] = useState(() => (saved?.data.items ?? []).map(toDraft));
    const [photo, setPhoto] = useState(saved?.data.photo ?? null);
    const [source, setSource] = useState(saved?.data.source ?? 'manual');
    const [status, setStatus] = useState(photoUri ? 'preparing' : null);
    const [note, setNote] = useState('');
    const [showFoods, setShowFoods] = useState(!saved && !photoUri); // '직접 적기'로 열면 목록부터 보여 준다

    // 화면을 떠날 때 저장하지 않았으면, 여기서 새로 넣은 사진 파일을 지운다
    const photoRef = useRef(photo);
    photoRef.current = photo;
    const doneRef = useRef(false);
    useEffect(() => () => !doneRef.current && discardMealPhoto(id, photoRef.current), [id]);

    const replacePhoto = (next) => {
        discardMealPhoto(id, photoRef.current); // 저장된 식사의 사진이면 지우지 않는다(저장할 때 정리된다)
        photoRef.current = next;
        setPhoto(next);
    };

    const applyPhoto = async (uri) => {
        setNote('');
        setStatus('preparing');
        try {
            const prepared = await prepareMealPhoto(uri);
            replacePhoto(prepared.id);
            if (!signedIn) {
                setNote('로그인하면 사진을 보고 음식과 열량을 채워 줘요.');
                setShowFoods(true);
                return;
            }
            setStatus('analyzing');
            const result = await analyzeMeal(prepared.base64);
            if (result.items.length) {
                setItems((current) => [...current.filter((d) => d.name.trim()), ...result.items.map(toDraft)]);
                setSource('ai');
            } else {
                setShowFoods(true);
            }
            setNote(result.note || (result.items.length ? '' : '음식을 찾지 못했어요.'));
        } catch (e) {
            setNote(e?.message ?? String(e));
            setShowFoods(true);
        } finally {
            setStatus(null);
        }
    };

    useEffect(() => {
        if (photoUri) applyPhoto(photoUri);
        // 처음 열릴 때 한 번만
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const addPhoto = async (fromCamera) => {
        try {
            const uri = await pickMealPhoto(fromCamera);
            if (uri) await applyPhoto(uri);
        } catch (e) {
            setNote(e?.message ?? String(e));
        }
    };

    const setItem = (key, patch) => setItems((list) => list.map((d) => (d.key === key ? { ...d, ...patch } : d)));
    const removeItem = (key) => setItems((list) => list.filter((d) => d.key !== key));
    const addItem = (item) => setItems((list) => [...list, toDraft(item)]);

    const clean = normalizeItems(items);
    const busy = !!status;

    const save = () => {
        saveMeal(id, date, { slot, items: clean, photo, source });
        doneRef.current = true;
        navigation.goBack();
    };

    const remove = async () => {
        if (!(await confirm('식사 지우기', '이 식사 기록을 지울까요?', '지우기'))) return;
        discardMealPhoto(id, photoRef.current); // 이 화면에서 새로 넣은 사진
        deleteMeal(id); // 저장돼 있던 사진은 여기서 지운다
        doneRef.current = true;
        navigation.goBack();
    };

    return (
        <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={styles.content}>
            <View style={styles.slots} accessibilityRole="radiogroup" accessibilityLabel="끼니">
                {SLOTS.map(({ key, label }) => (
                    <Option key={key} label={label} on={slot === key} onPress={() => setSlot(key)} />
                ))}
            </View>

            {photo ? (
                <View style={styles.photoRow}>
                    <Photo id={photo} size={140} />
                    <Link title="사진 빼기" tone="soft" disabled={busy} onPress={() => replacePhoto(null)} style={styles.photoLink} />
                </View>
            ) : (
                <View style={styles.row}>
                    <Link icon="camera-outline" title="사진 찍기" disabled={busy} onPress={() => addPhoto(true)} style={styles.inlineLink} />
                    <Link icon="image-outline" title="앨범에서" accessibilityLabel="앨범에서 사진 고르기" disabled={busy} onPress={() => addPhoto(false)} style={styles.inlineLink} />
                </View>
            )}

            {status ? (
                <View style={styles.status}>
                    <ActivityIndicator color={t.accent} />
                    <Txt soft style={styles.statusText}>
                        {STATUS_TEXT[status]}
                    </Txt>
                </View>
            ) : null}
            {note && !status ? <Txt style={[styles.note, { color: t.soft }]}>{note}</Txt> : null}

            <View style={styles.items}>
                {items.map((d, i) => (
                    <View key={d.key} style={[styles.item, { borderColor: t.rule }]}>
                        <TextInput
                            accessibilityLabel={`${i + 1}번째 음식 이름`}
                            placeholder="음식"
                            placeholderTextColor={t.faint}
                            value={d.name}
                            onChangeText={(name) => setItem(d.key, { name })}
                            style={[styles.input, styles.name, { color: t.ink }]}
                        />
                        <TextInput
                            accessibilityLabel={`${i + 1}번째 음식 양`}
                            placeholder="양"
                            placeholderTextColor={t.faint}
                            value={d.amount}
                            onChangeText={(amount) => setItem(d.key, { amount })}
                            style={[styles.input, styles.amount, { color: t.ink }]}
                        />
                        <TextInput
                            accessibilityLabel={`${i + 1}번째 음식 열량(kcal)`}
                            placeholder="0"
                            placeholderTextColor={t.faint}
                            keyboardType="number-pad"
                            value={d.kcal}
                            onChangeText={(kcal) => setItem(d.key, { kcal: kcal.replace(/[^0-9]/g, '') })}
                            style={[styles.input, styles.kcal, { color: t.ink }]}
                        />
                        <Txt soft style={styles.unit}>
                            kcal
                        </Txt>
                        <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${i + 1}번째 음식 빼기`} hitSlop={8} onPress={() => removeItem(d.key)}>
                            <MaterialCommunityIcons name="close" size={18} color={t.faint} />
                        </TouchableOpacity>
                    </View>
                ))}
            </View>

            <View style={styles.row}>
                <Link icon={showFoods ? 'minus' : 'plus'} title="목록에서 고르기" onPress={() => setShowFoods((v) => !v)} style={styles.inlineLink} />
                <Link icon="plus" title="빈 줄 더하기" onPress={() => addItem({ name: '', amount: '1인분', kcal: null })} style={styles.inlineLink} />
            </View>
            {showFoods ? (
                <View style={[styles.foods, { backgroundColor: t.raised }]}>
                    {FOODS.map((food) => (
                        <TouchableOpacity
                            key={food.name}
                            accessibilityRole="button"
                            accessibilityLabel={`${food.name} ${food.amount} ${food.kcal}kcal 더하기`}
                            onPress={() => addItem(food)}
                            style={styles.food}
                        >
                            <Txt style={styles.foodName}>{food.name}</Txt>
                            <Txt style={[styles.foodKcal, { color: t.faint }]}>{food.kcal}</Txt>
                        </TouchableOpacity>
                    ))}
                    <Txt style={[styles.foodNote, { color: t.faint }]}>1인분 기준</Txt>
                </View>
            ) : null}

            <Txt serif style={styles.total}>
                합계 {sumKcal(clean).toLocaleString()} kcal
            </Txt>
            <Btn title="저장하기" disabled={busy || !clean.length} onPress={save} />
            {saved ? <Link title="이 식사 지우기" tone="danger" disabled={busy} onPress={remove} style={styles.delete} /> : null}
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    content: { paddingHorizontal: 24, paddingTop: 8, paddingBottom: 40 },
    slots: { flexDirection: 'row', marginBottom: 12 },
    photoRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 16, marginBottom: 8 },
    photoLink: { paddingBottom: 0 },
    row: { flexDirection: 'row', flexWrap: 'wrap' },
    inlineLink: { marginRight: 20 },
    status: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
    statusText: { flex: 1 },
    note: { marginTop: 10, lineHeight: 21 },
    items: { marginTop: 12 },
    item: { flexDirection: 'row', alignItems: 'center', gap: 8, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 4 },
    input: { fontSize: 16, paddingVertical: 8, paddingHorizontal: 0 },
    name: { flex: 1, minWidth: 0 },
    amount: { width: 64 },
    kcal: { width: 52, textAlign: 'right' },
    unit: { fontSize: 13 },
    foods: { flexDirection: 'row', flexWrap: 'wrap', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 10, marginTop: 4 },
    food: { flexDirection: 'row', alignItems: 'baseline', gap: 4, paddingVertical: 6, paddingHorizontal: 6 },
    foodName: { fontSize: 14 },
    foodKcal: { fontSize: 11 },
    foodNote: { width: '100%', fontSize: 11, marginTop: 6, paddingHorizontal: 6 },
    total: { fontSize: 20, lineHeight: 30, marginTop: 24, marginBottom: 12 },
    delete: { alignSelf: 'center', marginTop: 12 },
});
