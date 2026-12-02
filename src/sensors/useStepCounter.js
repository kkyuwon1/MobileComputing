// 오늘 걸음 수. 가속도 값을 직접 해석하지 않고 기기의 걸음 센서(Pedometer)를 쓴다.
//
//   iOS      기기가 기록해 둔 "오늘 0시부터의 걸음 수"를 읽는다. 앱이 꺼져 있던 동안의 걸음도 포함된다.
//   Android  과거 조회를 지원하지 않는다. 앱이 켜져 있는 동안 들어온 걸음만 저장된 값에 더해 간다.
//
// 센서 값은 이 훅을 쓰는 화면만 다시 그리게 하고, 저장소에는 30초에 한 번만 쓴다.

import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { Pedometer } from 'expo-sensors';
import { startOfDay } from '../lib/date.js';
import { getDaily } from '../lib/records.js';
import { setDaily, useStore } from '../store';
import { useToday } from '../ui';

const SAVE_EVERY_MS = 30 * 1000;
const savedSteps = (date) => getDaily(useStore.getState().records, date).steps;

// status: 'checking' | 'ok' | 'unavailable'(센서 없음) | 'denied'(권한 거부)
export function useStepCounter() {
    const today = useToday();
    const [status, setStatus] = useState('checking');
    const [steps, setSteps] = useState(() => savedSteps(today));

    useEffect(() => {
        let mounted = true;
        let subscription;
        let latest = savedSteps(today);
        let savedAt = 0;
        const base = latest;
        setSteps(latest);

        const save = () => {
            savedAt = Date.now();
            if (latest !== savedSteps(today)) setDaily(today, { steps: latest });
        };
        const update = (count) => {
            if (!mounted) return;
            latest = count;
            setSteps(count);
            if (Date.now() - savedAt > SAVE_EVERY_MS) save();
        };

        (async () => {
            try {
                if (!(await Pedometer.isAvailableAsync())) return mounted && setStatus('unavailable');
                const permission = await Pedometer.requestPermissionsAsync();
                if (!permission.granted) return mounted && setStatus('denied');
                if (!mounted) return;
                setStatus('ok');

                if (Platform.OS === 'ios') {
                    const readToday = async () => {
                        const result = await Pedometer.getStepCountAsync(startOfDay(), new Date());
                        update(result.steps);
                    };
                    await readToday();
                    subscription = Pedometer.watchStepCount(() => readToday().catch(() => {}));
                } else {
                    // 콜백의 steps는 구독을 시작한 뒤로 센 걸음 수
                    subscription = Pedometer.watchStepCount((result) => update(base + result.steps));
                }
            } catch {
                if (mounted) setStatus('unavailable');
            }
        })();

        return () => {
            mounted = false;
            subscription?.remove();
            save();
        };
    }, [today]);

    return { steps, status };
}
