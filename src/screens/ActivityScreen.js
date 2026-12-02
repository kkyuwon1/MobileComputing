// '활동' 페이지: 오늘 쓴 열량을 크게, 그 구성(기초대사량 + 걷기)을 고리 하나로.

import { Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { bmr, walkingKcal } from '../lib/health.js';
import { getProfile } from '../lib/records.js';
import { useStepCounter } from '../sensors/useStepCounter';
import { useStore } from '../store';
import { Page, Txt, useTheme } from '../ui';

const stepHint = {
    checking: '걸음 센서를 확인하는 중이에요.',
    unavailable: '이 기기에서는 걸음 센서를 쓸 수 없어요.',
    denied: '동작·피트니스 권한을 허용하면 걸음 수를 잴 수 있어요.',
    ok: Platform.OS === 'android' ? 'Android에서는 앱을 켜 둔 동안의 걸음만 세요.' : '',
};

export default function ActivityScreen() {
    const t = useTheme();
    const profile = getProfile(useStore((s) => s.records));
    const { steps, status } = useStepCounter();
    const base = bmr(profile);
    const walk = walkingKcal(steps, profile);

    return (
        <Page>
            <View style={styles.top}>
                <View>
                    <Txt serif style={styles.big}>
                        {base == null ? steps.toLocaleString() : (base + walk).toLocaleString()}
                    </Txt>
                    <Txt soft>{base == null ? '오늘 걸음' : '오늘 쓴 열량(kcal)'}</Txt>
                </View>
                {base != null ? (
                    <Donut
                        track={t.raised}
                        parts={[
                            { value: base, color: t.faint },
                            { value: walk, color: t.marks.exercise },
                        ]}
                    />
                ) : null}
            </View>

            {base != null ? (
                <View style={styles.parts}>
                    <Part color={t.faint} label="가만히 있어도 쓰는 열량" value={`${base.toLocaleString()} kcal`} />
                    <Part color={t.marks.exercise} label={`걸어서 쓴 열량 (${steps.toLocaleString()}걸음)`} value={`${walk.toLocaleString()} kcal`} />
                </View>
            ) : (
                <Txt soft style={styles.note}>
                    내 정보에 키·몸무게·나이·성별을 적으면 쓴 열량도 계산해요.
                </Txt>
            )}

            {stepHint[status] ? <Txt style={[styles.hint, { color: t.faint }]}>{stepHint[status]}</Txt> : null}
        </Page>
    );
}

function Part({ color, label, value }) {
    return (
        <View style={styles.part}>
            <View style={[styles.swatch, { backgroundColor: color }]} />
            <Txt style={styles.partLabel}>{label}</Txt>
            <Txt serif>{value}</Txt>
        </View>
    );
}

// 값의 비율대로 색을 나눠 그리는 고리. 원 둘레를 점선(dash) 길이로 잘라 한 조각씩 그린다.
function Donut({ parts, track, size = 112, thickness = 12 }) {
    const radius = (size - thickness) / 2;
    const around = 2 * Math.PI * radius;
    const total = parts.reduce((sum, p) => sum + p.value, 0);
    const center = size / 2;
    let drawn = 0;

    return (
        <Svg width={size} height={size} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Circle cx={center} cy={center} r={radius} stroke={track} strokeWidth={thickness} fill="none" />
            {/* 12시 방향에서 시작하도록 돌린다 */}
            <G transform={`rotate(-90 ${center} ${center})`}>
                {parts.map((part) => {
                    const length = total ? (part.value / total) * around : 0;
                    const offset = drawn;
                    drawn += length;
                    return (
                        <Circle
                            key={part.color}
                            cx={center}
                            cy={center}
                            r={radius}
                            stroke={part.color}
                            strokeWidth={thickness}
                            strokeDasharray={`${length} ${around - length}`}
                            strokeDashoffset={-offset}
                            fill="none"
                        />
                    );
                })}
            </G>
        </Svg>
    );
}

const styles = StyleSheet.create({
    top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
    big: { fontSize: 44, lineHeight: 56 },
    parts: { marginTop: 28 },
    part: { flexDirection: 'row', alignItems: 'center', paddingVertical: 7 },
    swatch: { width: 7, height: 7, borderRadius: 4, marginRight: 12 },
    partLabel: { flex: 1 },
    note: { marginTop: 20, lineHeight: 23 },
    hint: { fontSize: 12, marginTop: 24 },
});
