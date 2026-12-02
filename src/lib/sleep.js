// 가속도 센서로 수면 중 뒤척임을 세는 로직 (액티그래피의 단순한 형태).
//
// 중력 처리: 가만히 둔 폰도 가속도 크기는 항상 약 1g라서 "크기 > 1.0" 같은 조건은 쓸 수 없다.
// 대신 연속한 두 샘플의 차이를 본다. 폰이 어느 방향으로 놓여 있든 정지 상태면 차이는 0에 가깝다.
//
// 시간 처리: 타이머로 시간을 더해 가지 않는다. 시작·종료 시각의 차이로 총 시간을 구하므로
// 앱이 중간에 멈췄다 돌아와도 총 수면 시간은 정확하다.

export const SAMPLE_INTERVAL_MS = 250;
export const MOVE_THRESHOLD_G = 0.05; // 연속 샘플 간 변화량(g). 실제 기기·매트리스에 맞춰 조정할 값
export const MAX_SAMPLE_GAP_MS = 2000; // 이보다 벌어지면 측정이 끊긴 구간(백그라운드 등)으로 본다
export const MIN_SESSION_MIN = 1;

const MINUTE = 60 * 1000;

export function newTracking(startedAt) {
    return { startedAt, restlessMin: 0, lastRestlessIdx: -1, trackedMs: 0 };
}

// 샘플 하나를 반영한다. tracking은 저장되는 누적값, cursor({ prev, lastAt })는 저장하지 않는 직전 샘플.
// 초당 4번 불리므로 새 객체를 만들지 않고 그 자리에서 고친다.
export function addSample(tracking, cursor, sample, now) {
    const gap = cursor.lastAt == null ? Infinity : now - cursor.lastAt;
    if (gap <= MAX_SAMPLE_GAP_MS) {
        tracking.trackedMs += gap;
        const { prev } = cursor;
        const change = Math.abs(sample.x - prev.x) + Math.abs(sample.y - prev.y) + Math.abs(sample.z - prev.z);
        if (change > MOVE_THRESHOLD_G) {
            // 같은 1분 안의 움직임은 한 번만 센다
            const idx = Math.floor((now - tracking.startedAt) / MINUTE);
            if (idx !== tracking.lastRestlessIdx) {
                tracking.restlessMin += 1;
                tracking.lastRestlessIdx = idx;
            }
        }
    }
    cursor.prev = sample;
    cursor.lastAt = now;
}

// 측정 종료 시 결과 요약. 시간 단위는 분.
export function summarize(tracking, endedAt) {
    const totalMin = Math.max(0, Math.round((endedAt - tracking.startedAt) / MINUTE));
    const restlessMin = Math.min(tracking.restlessMin, totalMin);
    return {
        startedAt: tracking.startedAt,
        endedAt,
        totalMin,
        restlessMin,
        asleepMin: totalMin - restlessMin,
        trackedMin: Math.min(totalMin, Math.round(tracking.trackedMs / MINUTE)), // 센서가 실제로 돌아간 시간
    };
}
