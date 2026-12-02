// 고른 날의 기록 한 줄: 종류 색 점 + '소주 2잔'. 길게 누르면 onLongPress(지우기 확인)가 불린다.
// 원래 레포에 빠져 있던 파일을 App.js의 쓰임새(inputValue = { type, ... })에 맞춰 다시 만들었다.

import { Pressable, StyleSheet, View } from 'react-native';
import { ENTRY_TYPES, describeEntry } from '../lib/entries.js';
import { Txt, useTheme } from '../ui';

export default function AddedView({ inputValue, onLongPress }) {
    const t = useTheme();
    const type = ENTRY_TYPES[inputValue.type];
    return (
        <Pressable
            onLongPress={onLongPress}
            accessibilityLabel={`${type?.label ?? '기록'} ${describeEntry(inputValue)}`}
            accessibilityHint="길게 누르면 지울 수 있어요"
            style={styles.row}
        >
            <View style={[styles.dot, { backgroundColor: t.marks[inputValue.type] ?? t.faint }]} />
            <Txt style={styles.text}>{describeEntry(inputValue)}</Txt>
            <Txt soft style={styles.kind}>
                {type?.label ?? ''}
            </Txt>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 7 },
    dot: { width: 7, height: 7, borderRadius: 4, marginRight: 12 },
    text: { flex: 1, fontSize: 16 },
    kind: { fontSize: 13 },
});
