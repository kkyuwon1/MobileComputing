// 고른 날짜에 음주·운동 기록을 더하는 입력란.
// 평소에는 '+ 음주  + 운동' 글자만 보이고, 누르면 그 종류의 입력란이 펼쳐진다.
// 어떤 종류·항목·단위가 있는지는 src/lib/entries.js의 표에서 가져온다.

import { useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ENTRY_TYPES } from '../lib/entries.js';
import { Btn, Link, Option, Txt, useTheme } from '../ui';

export default function CalendarInputView({ onAddPress }) {
    const t = useTheme();
    const [type, setType] = useState(null); // 펼친 종류. null이면 닫힘
    const [item, setItem] = useState(null);
    const [amount, setAmount] = useState(0);

    const open = (next) => {
        if (next === type) return setType(null);
        setType(next);
        setItem(ENTRY_TYPES[next].items[0]);
        setAmount(ENTRY_TYPES[next].initial);
    };

    const add = () => {
        onAddPress(type, { item, amount });
        setType(null);
    };

    const config = type && ENTRY_TYPES[type];

    return (
        <View style={styles.wrap}>
            <View style={styles.actions}>
                {Object.entries(ENTRY_TYPES).map(([key, { label }]) => (
                    <Link
                        key={key}
                        icon={type === key ? 'minus' : 'plus'}
                        title={label}
                        tone={type && type !== key ? 'soft' : undefined}
                        onPress={() => open(key)}
                        style={styles.action}
                    />
                ))}
            </View>

            {config ? (
                <View style={[styles.sheet, { backgroundColor: t.raised }]}>
                    <View style={styles.options}>
                        {config.items.map((name) => (
                            <Option key={name} label={name} on={item === name} onPress={() => setItem(name)} />
                        ))}
                    </View>
                    <View style={styles.bottom}>
                        <Stepper value={amount} unit={config.unit} step={config.step} max={config.max} onChange={setAmount} />
                        <Btn small title="기록하기" onPress={add} />
                    </View>
                </View>
            ) : null}
        </View>
    );
}

function Stepper({ value, unit, step, max, onChange }) {
    const t = useTheme();
    const button = (icon, next, label) => (
        <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={label}
            hitSlop={10}
            onPress={() => onChange(Math.min(max, Math.max(step, next)))}
            style={styles.step}
        >
            <MaterialCommunityIcons name={icon} size={20} color={t.ink} />
        </TouchableOpacity>
    );
    return (
        <View style={styles.stepper}>
            {button('minus', value - step, '줄이기')}
            <Txt serif style={styles.value} accessibilityLiveRegion="polite">
                {value}
                {unit}
            </Txt>
            {button('plus', value + step, '늘리기')}
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: { marginTop: 12 },
    actions: { flexDirection: 'row', paddingHorizontal: 4 },
    action: { marginRight: 20 },
    sheet: { borderRadius: 16, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 16, marginTop: 6 },
    options: { flexDirection: 'row', flexWrap: 'wrap' },
    bottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 },
    stepper: { flexDirection: 'row', alignItems: 'center' },
    step: { padding: 6 },
    value: { minWidth: 64, textAlign: 'center', fontSize: 22, lineHeight: 30 },
});
