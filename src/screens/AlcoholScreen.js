// '음주' 페이지: 이번 달에 마신 횟수만큼 잔이 차오른다. 20번이면 가득.

import { StyleSheet, View } from 'react-native';
import Svg, { Path, Polygon } from 'react-native-svg';
import { ALCOHOL_FULL, glassLevel } from '../lib/health.js';
import { countEntries, sumAmount } from '../lib/records.js';
import { useStore } from '../store';
import { Page, Txt, useTheme, useToday } from '../ui';

export default function AlcoholScreen() {
    const t = useTheme();
    const records = useStore((s) => s.records);
    const month = useToday().slice(0, 7);

    // 횟수를 따로 저장하지 않고 이번 달 기록에서 센다. 달이 바뀌면 자연히 0부터 시작한다.
    const count = countEntries(records, month, 'alcohol');
    const total = sumAmount(records, month, 'alcohol');

    return (
        <Page>
            <Txt serif style={styles.big}>
                {count}번
            </Txt>
            <Txt soft style={styles.sentence}>
                {count ? `이번 달에 남긴 음주 기록이에요. 모두 ${total}잔.` : '이번 달엔 아직 음주 기록이 없어요.'}
            </Txt>
            {glassLevel(count) === 'full' ? (
                <Txt style={[styles.sentence, { color: t.marks.alcohol }]}>이번 달은 많이 마셨어요. 며칠 쉬어 가면 어떨까요?</Txt>
            ) : null}

            <View style={styles.glass}>
                <Glass ratio={Math.min(1, count / ALCOHOL_FULL)} line={t.ink} fill={t.marks.alcohol} />
                <Txt style={[styles.hint, { color: t.faint }]}>
                    한 달에 {ALCOHOL_FULL}번이면 잔이 가득 차요.
                </Txt>
            </View>
        </Page>
    );
}

// 위가 넓은 잔. ratio(0–1)만큼 아래에서부터 채운다.
function Glass({ ratio, line, fill, width = 132, height = 176 }) {
    const top = 6;
    const bottom = height - 6;
    const inset = 16; // 바닥이 위보다 좁은 정도
    const leftAt = (y) => 6 + ((y - top) / (bottom - top)) * inset;
    const rightAt = (y) => width - 6 - ((y - top) / (bottom - top)) * inset;
    const level = bottom - ratio * (bottom - top - 14);

    return (
        <Svg width={width} height={height} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {ratio > 0 ? (
                <Polygon
                    points={`${leftAt(level)},${level} ${rightAt(level)},${level} ${rightAt(bottom)},${bottom} ${leftAt(bottom)},${bottom}`}
                    fill={fill}
                    opacity={0.85}
                />
            ) : null}
            <Path d={`M${leftAt(top)} ${top} L${leftAt(bottom)} ${bottom} L${rightAt(bottom)} ${bottom} L${rightAt(top)} ${top}`} stroke={line} strokeWidth={2} fill="none" strokeLinejoin="round" />
        </Svg>
    );
}

const styles = StyleSheet.create({
    big: { fontSize: 44, lineHeight: 56, marginTop: 8 },
    sentence: { marginTop: 6, lineHeight: 23 },
    glass: { alignItems: 'center', marginTop: 48 },
    hint: { fontSize: 12, marginTop: 14 },
});
