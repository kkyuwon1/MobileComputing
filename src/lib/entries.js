// 달력에 추가하는 기록의 종류. 입력란과 목록 표시가 모두 이 표를 보고 그려진다.
// 종류를 늘리려면 여기에 한 줄을 더하고, src/ui.js의 marks에 색을 하나 더한다.
//
//   저장 모양: { type: 'alcohol', item: '소주', amount: 2 }  → '소주 2잔'

export const ENTRY_TYPES = {
    alcohol: {
        label: '음주',
        items: ['소주', '맥주', '와인', '막걸리', '기타'],
        unit: '잔',
        step: 1,
        initial: 1,
        max: 30,
    },
    exercise: {
        label: '운동',
        items: ['걷기', '달리기', '헬스', '요가', '자전거'],
        unit: '분',
        step: 10,
        initial: 30,
        max: 300,
    },
};

export const MOODS = ['😞', '🙁', '😐', '🙂', '😄'];

export function describeEntry(data = {}) {
    const type = ENTRY_TYPES[data.type];
    if (type && data.item != null) return `${data.item} ${data.amount}${type.unit}`;
    // 예전 모양 { type, data: '맥주' }이나 모르는 종류는 적힌 글이나 종류 이름을 보여 준다
    return typeof data.data === 'string' && data.data ? data.data : type?.label ?? String(data.type ?? '');
}
