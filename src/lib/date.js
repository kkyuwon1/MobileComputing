// 날짜는 기기 현지 시각 기준 'YYYY-MM-DD' 문자열로 다룬다.

const pad = (n) => String(n).padStart(2, '0');

export function dateKey(d = new Date()) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function startOfDay(d = new Date()) {
    const start = new Date(d);
    start.setHours(0, 0, 0, 0);
    return start;
}

const WEEKDAYS = '일월화수목금토';

// '2026-12-02' → { year: 2026, month: 12, day: 2, weekday: '수' }
export function dayParts(key) {
    const [year, month, day] = key.split('-').map(Number);
    return { year, month, day, weekday: WEEKDAYS[new Date(year, month - 1, day).getDay()] };
}

// 오늘 기준 상대 날짜. ('2026-12-01', '2026-12-02') → '어제'
export function relativeDay(key, todayKey) {
    const diff = Math.round((Date.UTC(...ymd(key)) - Date.UTC(...ymd(todayKey))) / 86400000);
    if (diff === 0) return '오늘';
    if (diff === -1) return '어제';
    if (diff === 1) return '내일';
    return diff < 0 ? `${-diff}일 전` : `${diff}일 뒤`;
}
const ymd = (key) => {
    const [y, m, d] = key.split('-').map(Number);
    return [y, m - 1, d];
};

// 날짜를 n일 옮긴다. ('2026-12-31', 1) → '2027-01-01'
export function shiftDay(key, n) {
    const [y, m, d] = ymd(key);
    return dateKey(new Date(y, m, d + n));
}

// '2026-12-02' → '12월 2일 (수)'
export function formatDay(key) {
    const { month, day, weekday } = dayParts(key);
    return `${month}월 ${day}일 (${weekday})`;
}

// 분 → '7시간 5분'
export function formatMinutes(minutes) {
    const total = Math.max(0, Math.round(minutes));
    const h = Math.floor(total / 60);
    const m = total % 60;
    return h ? `${h}시간 ${m}분` : `${m}분`;
}

// 타임스탬프 → '23:40'
export function formatClock(ms) {
    const d = new Date(ms);
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
