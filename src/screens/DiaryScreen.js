// 날짜별 일기: 기분 + 글 + 사진 메모(사진마다 한 줄 메모).
// '하루' 페이지의 일기 한 줄에서 열린다.
// 빈 종이에 쓰듯 테두리 없는 입력란을 두고, 따로 저장 버튼 없이 화면을 나가거나 앱이 백그라운드로 갈 때 저장한다.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import Photo from '../components/Photo';
import { MOODS } from '../lib/entries.js';
import { importPhoto } from '../lib/photos';
import { EMPTY_DIARY, getDiary } from '../lib/records.js';
import { discardPhoto, saveDiary, useStore } from '../store';
import { FONTS, Link, Txt, notify, useTheme } from '../ui';

const PHOTO_SIZE = 132;
const MOOD_NAMES = ['힘든', '조금 처진', '그저 그런', '괜찮은', '좋은'];

async function pickPhotos(fromCamera) {
    if (fromCamera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
        throw new Error('설정에서 카메라 권한을 허용해 주세요.');
    }
    const options = { mediaTypes: ['images'], quality: 0.6, allowsMultipleSelection: !fromCamera, selectionLimit: 10 };
    const result = fromCamera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (result.canceled) return [];
    return Promise.all(result.assets.map((asset) => importPhoto(asset.uri)));
}

export default function DiaryScreen({ route, navigation }) {
    const { date } = route.params;
    const t = useTheme();
    const [draft, setDraft] = useState(() => getDiary(useStore.getState().records, date) ?? EMPTY_DIARY);
    const draftRef = useRef(draft);
    draftRef.current = draft;

    useEffect(() => {
        const save = () => saveDiary(date, draftRef.current);
        const appState = AppState.addEventListener('change', (state) => state !== 'active' && save());
        return () => {
            appState.remove();
            save();
        };
    }, [date]);

    useLayoutEffect(() => {
        navigation.setOptions({ headerRight: () => <Link title="완료" onPress={() => navigation.goBack()} style={styles.done} /> });
    }, [navigation]);

    const update = (patch) => setDraft((d) => ({ ...d, ...patch }));
    const setPhotos = (fn) => setDraft((d) => ({ ...d, photos: fn(d.photos) }));

    const addPhotos = async (fromCamera) => {
        try {
            const ids = await pickPhotos(fromCamera);
            setPhotos((photos) => [...photos, ...ids.map((id) => ({ id, caption: '' }))]);
        } catch (e) {
            notify('사진을 넣지 못했어요', e?.message ?? String(e));
        }
    };

    const removePhoto = (id) => {
        discardPhoto(date, id);
        setPhotos((photos) => photos.filter((p) => p.id !== id));
    };

    const setCaption = (id, caption) => setPhotos((photos) => photos.map((p) => (p.id === id ? { ...p, caption } : p)));

    return (
        <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={styles.content}>
            <View style={styles.moods} accessibilityRole="radiogroup" accessibilityLabel="기분">
                {MOODS.map((emoji, i) => {
                    const on = draft.mood === i + 1;
                    return (
                        <Pressable
                            key={emoji}
                            accessibilityRole="radio"
                            accessibilityLabel={`${MOOD_NAMES[i]} 하루`}
                            accessibilityState={{ checked: on }}
                            onPress={() => update({ mood: on ? null : i + 1 })}
                            style={[styles.mood, { borderColor: on ? t.accent : 'transparent' }, draft.mood && !on && styles.moodDim]}
                        >
                            <Text style={styles.emoji}>{emoji}</Text>
                        </Pressable>
                    );
                })}
            </View>
            <Txt soft style={styles.moodName}>
                {draft.mood ? `${MOOD_NAMES[draft.mood - 1]} 하루` : '오늘의 기분을 골라 보세요'}
            </Txt>

            <TextInput
                accessibilityLabel="일기"
                multiline
                placeholder="무슨 일이 있었나요?"
                placeholderTextColor={t.faint}
                value={draft.text}
                onChangeText={(text) => update({ text })}
                style={[styles.text, { color: t.ink }]}
            />

            {draft.photos.length ? (
                <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photos}>
                    {draft.photos.map((p) => (
                        <View key={p.id} style={styles.photo}>
                            <Photo id={p.id} size={PHOTO_SIZE} />
                            <TouchableOpacity accessibilityRole="button" accessibilityLabel="사진 빼기" onPress={() => removePhoto(p.id)} style={styles.removePhoto}>
                                <MaterialCommunityIcons name="close" size={15} color="white" />
                            </TouchableOpacity>
                            <TextInput
                                accessibilityLabel="사진 메모"
                                placeholder="한 줄 메모"
                                placeholderTextColor={t.faint}
                                value={p.caption}
                                onChangeText={(caption) => setCaption(p.id, caption)}
                                style={[styles.caption, { color: t.ink, borderColor: t.rule }]}
                            />
                        </View>
                    ))}
                </ScrollView>
            ) : null}

            <View style={styles.addRow}>
                <Link icon="image-outline" title="사진 고르기" accessibilityLabel="사진 앨범" onPress={() => addPhotos(false)} style={styles.add} />
                <Link icon="camera-outline" title="사진 찍기" onPress={() => addPhotos(true)} style={styles.add} />
            </View>

            <Txt style={[styles.note, { color: t.faint }]}>화면을 나가면 저절로 저장돼요.</Txt>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    content: { paddingHorizontal: 24, paddingTop: 8, paddingBottom: 40 },
    done: { paddingHorizontal: 8 },
    moods: { flexDirection: 'row', justifyContent: 'space-between' },
    mood: { width: 52, height: 52, borderRadius: 26, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
    moodDim: { opacity: 0.45 },
    emoji: { fontSize: 28 },
    moodName: { fontSize: 13, marginTop: 6, marginBottom: 20 },
    text: { minHeight: 220, fontFamily: FONTS.serif, fontSize: 18, lineHeight: 30, textAlignVertical: 'top', paddingHorizontal: 0, paddingVertical: 0 },
    photos: { gap: 12, paddingTop: 16 },
    photo: { width: PHOTO_SIZE },
    removePhoto: { position: 'absolute', top: 6, right: 6, backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 11, padding: 3 },
    caption: { marginTop: 6, borderBottomWidth: 1, paddingHorizontal: 0, paddingVertical: 4, fontSize: 13 },
    addRow: { flexDirection: 'row', marginTop: 16 },
    add: { marginRight: 22 },
    note: { marginTop: 28, fontSize: 12 },
});
