// 건강 관련 계산. 전부 순수 함수라 화면 없이 테스트할 수 있다.

// 기초대사량(kcal/일), Mifflin-St Jeor 공식. 입력이 부족하면 null.
export function bmr({ weight, height, age, gender } = {}) {
    const w = Number(weight);
    const h = Number(height);
    const a = Number(age);
    const valid = w > 0 && h > 0 && a > 0 && (gender === 'male' || gender === 'female');
    if (!valid) return null;
    return Math.round(10 * w + 6.25 * h - 5 * a + (gender === 'male' ? 5 : -161));
}

// 걸음 수 → 걸어서 쓴 칼로리(kcal) 추정. 키·몸무게가 없으면 null.
//   보폭 ≈ 키 × 0.415
//   걷기의 순 에너지 비용 ≈ 0.5 kcal/kg/km (ACSM 보행 방정식의 수평 이동 성분)
// 안정 시 소모분은 BMR에 이미 들어 있으므로 여기서는 빼고 계산한다.
export function walkingKcal(steps, { weight, height } = {}) {
    const w = Number(weight);
    const h = Number(height);
    if (!(w > 0 && h > 0)) return null;
    const km = (Math.max(0, steps) * h * 0.415) / 100 / 1000;
    return Math.round(km * w * 0.5);
}

// 이번 달 음주 횟수 → 잔 단계
export const ALCOHOL_HALF = 10;
export const ALCOHOL_FULL = 20;

export function glassLevel(count) {
    if (count > ALCOHOL_FULL) return 'full';
    if (count > ALCOHOL_HALF) return 'half';
    return 'empty';
}
