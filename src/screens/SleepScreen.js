// '수면' 페이지: 가장 최근 잠을 크게, 그 아래 최근 기록을 줄로.
// 잠들기 전에 '잠들기'를 누르면 어두운 화면에서 가속도 센서로 뒤척임을 잰다.

import { useMemo } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { formatClock, formatDay, formatMinutes } from '../lib/date.js';
import { sleepHistory } from '../lib/records.js';
import { useSleepTracker } from '../sensors/useSleepTracker';
import { useStore } from '../store';
import { Btn, FONTS, Link, Page, Txt, notify, useNow, useTheme } from '../ui';

const MINUTE = 60 * 1000;
const RECENT = 7;

export default function SleepScreen() {
    const t = useTheme();
    const records = useStore((s) => s.records);
    const { active, start, stop } = useSleepTracker();
    const now = useNow(30 * 1000); // 측정 중 경과 시간을 주기적으로 새로 그린다

    const recent = useMemo(() => sleepHistory(records).slice(0, RECENT), [records]);
    const last = recent[0]?.data;
    const average = recent.length ? recent.reduce((sum, r) => sum + r.data.asleepMin, 0) / recent.length : null;

    const wakeUp = () => {
        if (!stop(true)) notify('저장하지 않았어요', '1분이 안 되는 측정은 기록하지 않습니다.');
    };

    return (
        <Page>
            {last ? (
                <>
                    <Txt serif style={styles.big}>
                        {formatMinutes(last.asleepMin)}
                    </Txt>
                    <Txt soft style={styles.sentence}>
                        {formatClock(last.startedAt)}에 누워 {formatClock(last.endedAt)}에 일어났어요. 그중 {last.restlessMin}분은 뒤척였어요.
                    </Txt>
                </>
            ) : (
                <>
                    <Txt serif style={styles.empty}>
                        아직 잰 잠이 없어요.
                    </Txt>
                    <Txt soft style={styles.sentence}>
                        잠들기 전에 아래 버튼을 누르고, 폰을 충전기에 꽂아 베개 옆에 두세요.
                    </Txt>
                </>
            )}

            {recent.length > 1 ? (
                <View style={styles.list}>
                    <Txt bold style={styles.listHead}>
                        최근 {recent.length}번 평균 {formatMinutes(average)}
                    </Txt>
                    {recent.map(({ id, date, data }) => (
                        <View key={id} style={styles.row}>
                            <Txt style={styles.rowDate}>{formatDay(date)}</Txt>
                            <Txt soft style={styles.rowTime}>
                                {formatClock(data.startedAt)}–{formatClock(data.endedAt)}
                                {data.trackedMin < data.totalMin * 0.9 ? '  일부만 측정' : ''}
                            </Txt>
                            <Txt serif style={styles.rowValue}>
                                {formatMinutes(data.asleepMin)}
                            </Txt>
                        </View>
                    ))}
                </View>
            ) : null}

            <Btn title="잠들기" onPress={start} style={styles.start} />
            <Txt style={[styles.guide, { color: t.faint }]}>화면을 켜 둔 채로 재요. 앱을 닫거나 화면을 끄면 그동안의 뒤척임은 빠져요.</Txt>

            {/* 측정 중에는 거의 검은 화면만 보여 준다 */}
            <Modal visible={!!active} animationType="fade" onRequestClose={() => {}}>
                <View style={styles.night}>
                    <Text style={styles.nightTime}>{active ? formatMinutes((now - active.startedAt) / MINUTE) : ''}</Text>
                    <Text style={styles.nightText}>{active ? `${formatClock(active.startedAt)}부터 재는 중` : ''}</Text>
                    <View style={styles.nightButtons}>
                        <Btn title="일어났어요" onPress={wakeUp} style={styles.wake} />
                        <Link title="저장하지 않고 끝내기" tone="soft" onPress={() => stop(false)} />
                    </View>
                </View>
            </Modal>
        </Page>
    );
}

const styles = StyleSheet.create({
    big: { fontSize: 44, lineHeight: 56, marginTop: 8 },
    empty: { fontSize: 24, lineHeight: 34, marginTop: 8 },
    sentence: { marginTop: 6, lineHeight: 23 },
    list: { marginTop: 32 },
    listHead: { marginBottom: 6 },
    row: { flexDirection: 'row', alignItems: 'baseline', paddingVertical: 7 },
    rowDate: { width: 104 },
    rowTime: { flex: 1, fontSize: 13 },
    rowValue: { fontSize: 16 },
    start: { marginTop: 36 },
    guide: { fontSize: 12, lineHeight: 18, marginTop: 10 },
    night: { flex: 1, backgroundColor: '#0E0C10', alignItems: 'center', justifyContent: 'center', padding: 24 },
    nightTime: { color: '#5E5562', fontSize: 40, fontFamily: FONTS.serif },
    nightText: { color: '#4A434E', marginTop: 8 },
    nightButtons: { marginTop: 48, alignItems: 'center', alignSelf: 'stretch' },
    wake: { alignSelf: 'stretch', marginBottom: 8 },
});
