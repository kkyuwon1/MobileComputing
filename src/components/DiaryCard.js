// 고른 날의 일기 한 줄. 상자 없이 글로만 보여 주고, 누르면 일기 화면으로 간다.
// 아직 일기가 없으면 적어 보라는 한 줄이 같은 자리에 온다.

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MOODS } from '../lib/entries.js';
import { Txt, useTheme } from '../ui';
import Photo from './Photo';

export default function DiaryCard({ diary, isToday, onPress }) {
    const t = useTheme();

    if (!diary) {
        return (
            <Pressable onPress={onPress} accessibilityRole="button" style={styles.box}>
                <Txt serif style={[styles.text, { color: t.faint }]}>
                    {isToday ? '오늘은 어떤 하루였나요?' : '이 날의 일기를 적어 보세요.'}
                </Txt>
                <Txt style={[styles.write, { color: t.accent }]}>일기 쓰기</Txt>
            </Pressable>
        );
    }

    return (
        <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="일기 열기" style={styles.box}>
            <View style={styles.row}>
                {diary.mood ? <Text style={styles.mood}>{MOODS[diary.mood - 1]}</Text> : null}
                <Txt serif style={styles.text} numberOfLines={3}>
                    {diary.text.trim() || '사진만 남긴 날'}
                </Txt>
            </View>
            {diary.photos.length ? (
                <View style={styles.photos}>
                    {diary.photos.slice(0, 4).map((p) => (
                        <Photo key={p.id} id={p.id} size={64} />
                    ))}
                    {diary.photos.length > 4 ? <Txt soft>+{diary.photos.length - 4}</Txt> : null}
                </View>
            ) : null}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    box: { paddingHorizontal: 4, paddingVertical: 8 },
    row: { flexDirection: 'row', alignItems: 'flex-start' },
    mood: { fontSize: 20, lineHeight: 28, marginRight: 10 },
    text: { flex: 1, fontSize: 17, lineHeight: 28 },
    write: { fontSize: 14, fontWeight: '500', marginTop: 2 },
    photos: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
});
