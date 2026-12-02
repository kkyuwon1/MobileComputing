// 앱의 모든 데이터는 "기록(record)" 한 가지 모양으로 저장한다.
//
//   { id, kind, date, data, updatedAt, deletedAt? }
//
//   kind 'entry'   달력에서 추가한 항목   data = { type, item, amount }        id = 임의
//   kind 'diary'   그날의 일기            data = { mood, text, photos }        id = 'diary:YYYY-MM-DD'
//   kind 'sleep'   수면 측정 결과         data = summarize() 결과              id = 임의
//   kind 'daily'   하루 누적값            data = { steps }                     id = 'daily:YYYY-MM-DD'
//   kind 'profile' 프로필                 data = { height, weight, age, gender }  id = 'profile'
//   kind 'meal'    식사 한 번             data = { slot, items, photo, source }  id = 임의 (자세한 모양은 meals.js)
//
// 사진은 id만 담는다(일기는 photos = [{ id, caption }], 식사는 photo = id). 실제 파일은 src/lib/photos.js가 관리한다.
// 횟수·합계 같은 값은 따로 저장하지 않고 아래 함수들로 그때그때 계산한다.

export const PROFILE_ID = 'profile';
export const dailyId = (date) => `daily:${date}`;
export const diaryId = (date) => `diary:${date}`;
export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const byNewest = (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
const isAlive = (r) => !!r && !r.deletedAt;

function alive(records, kind) {
    return Object.values(records).filter((r) => r.kind === kind && !r.deletedAt);
}

export function entriesOn(records, date) {
    return alive(records, 'entry')
        .filter((r) => r.date === date)
        .sort(byNewest);
}

// month = 'YYYY-MM'
const inMonth = (records, month, type) => alive(records, 'entry').filter((r) => r.date.startsWith(month) && r.data.type === type);
export const countEntries = (records, month, type) => inMonth(records, month, type).length;
export const sumAmount = (records, month, type) => inMonth(records, month, type).reduce((sum, r) => sum + (Number(r.data.amount) || 0), 0);

// 달력 표시용: 날짜별로 어떤 기록이 있는지. { '2026-12-02': ['alcohol', 'diary'] }
const MARK_ORDER = ['meal', 'alcohol', 'exercise', 'diary'];
export function dayMarks(records) {
    const marks = {};
    for (const r of Object.values(records)) {
        if (!isAlive(r) || !r.date) continue;
        const type = r.kind === 'entry' ? r.data.type : r.kind === 'diary' || r.kind === 'meal' ? r.kind : null;
        if (MARK_ORDER.includes(type)) (marks[r.date] ??= new Set()).add(type);
    }
    return Object.fromEntries(Object.entries(marks).map(([date, set]) => [date, MARK_ORDER.filter((t) => set.has(t))]));
}

export function getProfile(records) {
    const r = records[PROFILE_ID];
    return isAlive(r) ? r.data : {};
}

export function getDaily(records, date) {
    const r = records[dailyId(date)];
    return { steps: 0, ...(isAlive(r) ? r.data : null) };
}

export function sleepHistory(records) {
    return alive(records, 'sleep').sort((a, b) => b.data.endedAt - a.data.endedAt);
}

// 그날의 식사 기록. 적은 순서대로 (id 앞부분이 만든 시각이라 id 순서가 곧 시간 순서다)
export function mealsOn(records, date) {
    return alive(records, 'meal')
        .filter((r) => r.date === date)
        .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

// --- 일기 ---

export const EMPTY_DIARY = { mood: null, text: '', photos: [] };

export function getDiary(records, date) {
    const r = records[diaryId(date)];
    return isAlive(r) ? r.data : null;
}

export function normalizeDiary(d) {
    if (!d) return null;
    const diary = {
        mood: d.mood ?? null,
        text: d.text ?? '',
        photos: (d.photos ?? []).map((p) => ({ id: p.id, caption: p.caption ?? '' })),
    };
    return diary.mood || diary.text.trim() || diary.photos.length ? diary : null; // 비어 있으면 없는 것으로 본다
}

// 객체 키 순서와 상관없이 내용이 같은지 비교한다 (서버 jsonb는 키 순서를 바꿔서 돌려준다)
export function sameDiary(a, b) {
    const key = (d) => {
        const n = normalizeDiary(d);
        return n ? JSON.stringify([n.mood, n.text, n.photos.map((p) => [p.id, p.caption])]) : 'null';
    };
    return key(a) === key(b);
}

function photoIdsOf(r) {
    if (!isAlive(r)) return [];
    if (r.kind === 'diary') return (r.data.photos ?? []).map((p) => p.id);
    if (r.kind === 'meal') return r.data.photo ? [r.data.photo] : [];
    return [];
}

// 살아 있는 기록(일기·식사)이 쓰는 사진 id 전부
export const recordPhotoIds = (records) => Object.values(records).flatMap(photoIdsOf);

// 같은 기록(일기·식사)의 이전 모습에는 있었는데 새 모습에서 빠진 사진 id
export function droppedPhotos(before, after) {
    const kept = new Set(photoIdsOf(after));
    return photoIdsOf(before).filter((id) => !kept.has(id));
}

// --- 서버 동기화용 ---

// 서버에서 받은 기록을 로컬에 합친다. 같은 id면 updatedAt이 더 최신인 쪽이 남는다.
export function mergeRemote(local, remote) {
    let next = local;
    for (const r of remote) {
        const mine = next[r.id];
        if (mine && Date.parse(mine.updatedAt) >= Date.parse(r.updatedAt)) continue;
        if (next === local) next = { ...local };
        next[r.id] = r;
    }
    return next;
}

export function toRow(r) {
    return {
        id: r.id,
        kind: r.kind,
        date: r.date ?? null,
        data: r.data,
        updated_at: r.updatedAt,
        deleted_at: r.deletedAt ?? null,
    };
}

export function fromRow(row) {
    const r = { id: row.id, kind: row.kind, date: row.date, data: row.data, updatedAt: row.updated_at };
    if (row.deleted_at) r.deletedAt = row.deleted_at;
    return r;
}

// 서버(Storage)에 올리는 사진 경로. 첫 폴더가 사용자 id라야 권한 규칙을 통과한다.
export const PHOTO_BUCKET = 'photos';
export const photoPath = (userId, photoId) => `${userId}/${photoId}.jpg`;
