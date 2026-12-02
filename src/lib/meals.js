// 식사 기록 계산. 전부 순수 함수라 화면 없이 테스트할 수 있다.
//
//   kind 'meal'  data = { slot, items, photo, source }
//     slot    'breakfast' | 'lunch' | 'dinner' | 'snack'
//     items   [{ name, amount, kcal }]  amount는 '1공기'처럼 사람이 읽는 양, kcal은 그 양의 열량(정수)
//     photo   사진 id 또는 null (파일은 src/lib/photos.js가 관리한다)
//     source  'ai'(사진 분석 결과에서 시작) | 'manual'
//
// 한 끼에 기록이 여러 개여도 된다(간식 두 번 등). 화면은 끼니별로 묶어서 보여 준다.

export const SLOTS = [
    { key: 'breakfast', label: '아침' },
    { key: 'lunch', label: '점심' },
    { key: 'dinner', label: '저녁' },
    { key: 'snack', label: '간식' },
];

export const SLOT_LABELS = Object.fromEntries(SLOTS.map((s) => [s.key, s.label]));

// 기록하는 시각으로 끼니를 미리 고른다(화면에서 바꿀 수 있다).
//   4–10시 아침, 10–15시 점심, 17–21시 저녁, 그 밖은 간식
export function slotForHour(hour) {
    if (hour >= 4 && hour < 10) return 'breakfast';
    if (hour >= 10 && hour < 15) return 'lunch';
    if (hour >= 17 && hour < 21) return 'dinner';
    return 'snack';
}

// 한 항목의 열량 상한. 이보다 크면 잘못 적은 값으로 보고 자른다.
export const MAX_KCAL = 5000;

function toKcal(value) {
    const n = Math.round(Number(value));
    return Number.isFinite(n) ? Math.min(MAX_KCAL, Math.max(0, n)) : 0;
}

// 사람이 적었거나 AI가 돌려준 항목을 저장할 모양으로 다듬는다. 이름이 없는 항목은 버린다.
export function normalizeItems(items) {
    if (!Array.isArray(items)) return [];
    return items
        .map((item) => ({
            name: String(item?.name ?? '').trim().slice(0, 40),
            amount: String(item?.amount ?? '').trim().slice(0, 20),
            kcal: toKcal(item?.kcal),
        }))
        .filter((item) => item.name);
}

export const sumKcal = (items = []) => items.reduce((sum, item) => sum + (Number(item.kcal) || 0), 0);

// '비빔밥 1그릇 · 된장국 1그릇'
export const describeItems = (items = []) => items.map((item) => (item.amount ? `${item.name} ${item.amount}` : item.name)).join(' · ');

// 하루치 식사 기록을 끼니별로 묶는다. meals는 records.js의 mealsOn() 결과.
export function groupMeals(meals) {
    const slots = SLOTS.map(({ key, label }) => {
        const list = meals.filter((m) => m.data.slot === key);
        return { key, label, meals: list, kcal: list.reduce((sum, m) => sum + sumKcal(m.data.items), 0) };
    });
    return { slots, total: slots.reduce((sum, s) => sum + s.kcal, 0) };
}

// 직접 적을 때 고르는 목록. 1회 제공량 기준 어림값(식약처 식품영양성분 DB의 흔한 1인분 값 근처로 맞췄다).
export const FOODS = [
    { name: '쌀밥', amount: '1공기', kcal: 300 },
    { name: '잡곡밥', amount: '1공기', kcal: 300 },
    { name: '김치찌개', amount: '1그릇', kcal: 250 },
    { name: '된장찌개', amount: '1그릇', kcal: 200 },
    { name: '순두부찌개', amount: '1그릇', kcal: 300 },
    { name: '미역국', amount: '1그릇', kcal: 100 },
    { name: '비빔밥', amount: '1그릇', kcal: 600 },
    { name: '김치볶음밥', amount: '1그릇', kcal: 600 },
    { name: '카레라이스', amount: '1그릇', kcal: 650 },
    { name: '김밥', amount: '1줄', kcal: 450 },
    { name: '라면', amount: '1그릇', kcal: 500 },
    { name: '떡볶이', amount: '1인분', kcal: 450 },
    { name: '짜장면', amount: '1그릇', kcal: 800 },
    { name: '짬뽕', amount: '1그릇', kcal: 700 },
    { name: '냉면', amount: '1그릇', kcal: 550 },
    { name: '칼국수', amount: '1그릇', kcal: 600 },
    { name: '제육볶음', amount: '1인분', kcal: 450 },
    { name: '불고기', amount: '1인분', kcal: 400 },
    { name: '삼겹살', amount: '1인분', kcal: 650 },
    { name: '닭가슴살', amount: '100g', kcal: 110 },
    { name: '후라이드치킨', amount: '2조각', kcal: 500 },
    { name: '돈가스', amount: '1인분', kcal: 700 },
    { name: '계란후라이', amount: '1개', kcal: 100 },
    { name: '삶은 달걀', amount: '1개', kcal: 75 },
    { name: '김치', amount: '1접시', kcal: 20 },
    { name: '샐러드', amount: '1그릇', kcal: 150 },
    { name: '샌드위치', amount: '1개', kcal: 400 },
    { name: '토스트', amount: '1쪽', kcal: 150 },
    { name: '햄버거', amount: '1개', kcal: 550 },
    { name: '피자', amount: '1조각', kcal: 300 },
    { name: '우유', amount: '1컵', kcal: 130 },
    { name: '요거트', amount: '1개', kcal: 100 },
    { name: '아메리카노', amount: '1잔', kcal: 10 },
    { name: '카페라테', amount: '1잔', kcal: 180 },
    { name: '바나나', amount: '1개', kcal: 90 },
    { name: '사과', amount: '1개', kcal: 150 },
    { name: '고구마', amount: '1개', kcal: 150 },
    { name: '과자', amount: '1봉지', kcal: 300 },
    { name: '아이스크림', amount: '1개', kcal: 250 },
];
