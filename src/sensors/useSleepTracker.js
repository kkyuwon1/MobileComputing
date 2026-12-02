// 수면 측정. "수면 시작"부터 "기상"까지 가속도 센서로 뒤척임을 센다.
//
// 앱이 화면에 떠 있어야 센서 값이 들어오므로, 측정 중에는 화면이 꺼지지 않게 한다(keep-awake).
// 사용자는 폰을 충전기에 꽂아 침대 위에 올려 두면 된다.
//
// 센서 콜백(초당 4번)에서는 state를 건드리지 않는다. 누적값은 이 훅 안에만 두고,
// 앱이 내려갈 때와 5분마다 저장소에 옮겨 적는다. 앱이 죽어도 시작 시각은 남아 있어 이어서 잴 수 있다.

import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Accelerometer } from 'expo-sensors';
import { dateKey } from '../lib/date.js';
import { MIN_SESSION_MIN, SAMPLE_INTERVAL_MS, addSample, newTracking, summarize } from '../lib/sleep.js';
import { useStore } from '../store';

const KEEP_AWAKE_TAG = 'sleep-tracking';
const CHECKPOINT_MS = 5 * 60 * 1000;

export function useSleepTracker() {
    const active = useStore((s) => s.activeSleep);
    const startedAt = active?.startedAt ?? null;
    const trackingRef = useRef(null);

    useEffect(() => {
        if (startedAt == null) return;
        const { activeSleep, setActiveSleep } = useStore.getState();
        const tracking = { ...activeSleep };
        const cursor = { prev: null, lastAt: null };
        trackingRef.current = tracking;

        const checkpoint = () => {
            // 이미 끝났거나 다른 측정이 시작됐으면 덮어쓰지 않는다
            if (useStore.getState().activeSleep?.startedAt === startedAt) setActiveSleep({ ...tracking });
        };

        // 가속도 센서가 없는 기기에서도 앱이 죽지 않게 한다. 이 경우 뒤척임 없이 시간만 기록된다.
        let sensor = null;
        let cancelled = false;
        Accelerometer.isAvailableAsync()
            .then((available) => {
                if (cancelled || !available) return;
                Accelerometer.setUpdateInterval(SAMPLE_INTERVAL_MS);
                sensor = Accelerometer.addListener((sample) => addSample(tracking, cursor, sample, Date.now()));
            })
            .catch(() => {});

        activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
        const appState = AppState.addEventListener('change', (state) => {
            if (state !== 'active') checkpoint();
        });
        const timer = setInterval(checkpoint, CHECKPOINT_MS);

        return () => {
            cancelled = true;
            sensor?.remove(); // 자기가 등록한 리스너만 해제한다
            appState.remove();
            clearInterval(timer);
            deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
            checkpoint();
            trackingRef.current = null;
        };
    }, [startedAt]);

    const start = () => useStore.getState().setActiveSleep(newTracking(Date.now()));

    // save=false면 기록을 남기지 않고 측정만 끝낸다. 저장했으면 요약을, 아니면 null을 돌려준다.
    const stop = (save = true) => {
        const { activeSleep, setActiveSleep, put } = useStore.getState();
        const tracking = trackingRef.current ?? activeSleep;
        setActiveSleep(null);
        if (!save || !tracking) return null;
        const summary = summarize(tracking, Date.now());
        if (summary.totalMin < MIN_SESSION_MIN) return null;
        put({ kind: 'sleep', date: dateKey(new Date(summary.endedAt)), data: summary });
        return summary;
    };

    return { active, start, stop };
}
