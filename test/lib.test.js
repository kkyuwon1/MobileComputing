// 계산 로직 테스트. 화면·기기 없이 `npm test`로 돌린다.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseAuthParams } from '../src/lib/authUrl.js';
import { dateKey, dayParts, formatDay, formatMinutes, relativeDay, shiftDay } from '../src/lib/date.js';
import { describeEntry } from '../src/lib/entries.js';
import { bmr, glassLevel, walkingKcal } from '../src/lib/health.js';
import { MAX_KCAL, describeItems, groupMeals, normalizeItems, slotForHour, sumKcal } from '../src/lib/meals.js';
import {
    countEntries,
    dailyId,
    dayMarks,
    diaryId,
    droppedPhotos,
    entriesOn,
    fromRow,
    getDaily,
    getDiary,
    getProfile,
    mealsOn,
    mergeRemote,
    normalizeDiary,
    photoPath,
    recordPhotoIds,
    sameDiary,
    sleepHistory,
    sumAmount,
    toRow,
} from '../src/lib/records.js';
import { MOVE_THRESHOLD_G, addSample, newTracking, summarize } from '../src/lib/sleep.js';

const MINUTE = 60 * 1000;

test('날짜: 현지 날짜 문자열과 시간 표기', () => {
    assert.equal(dateKey(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
    assert.equal(formatMinutes(425), '7시간 5분');
    assert.equal(formatMinutes(59.6), '1시간 0분');
    assert.equal(formatMinutes(12), '12분');
    assert.equal(formatDay('2026-12-02'), '12월 2일 (수)');
    assert.equal(formatDay('2027-01-03'), '1월 3일 (일)');
    assert.deepEqual(dayParts('2026-12-02'), { year: 2026, month: 12, day: 2, weekday: '수' });
    assert.deepEqual(
        ['2026-12-02', '2026-12-01', '2026-12-03', '2026-11-28', '2027-01-01'].map((k) => relativeDay(k, '2026-12-02')),
        ['오늘', '어제', '내일', '4일 전', '30일 뒤']
    );
});

test('BMR: Mifflin-St Jeor', () => {
    assert.equal(bmr({ weight: 70, height: 175, age: 25, gender: 'male' }), 1674); // 700 + 1093.75 - 125 + 5
    assert.equal(bmr({ weight: '55', height: '160', age: '30', gender: 'female' }), 1239); // 550 + 1000 - 150 - 161
});

test('BMR: 입력이 부족하거나 잘못되면 0이 아니라 null', () => {
    assert.equal(bmr({}), null);
    assert.equal(bmr({ weight: '', height: '170', age: '20', gender: 'male' }), null);
    assert.equal(bmr({ weight: 70, height: 175, age: 25, gender: 'Male' }), null);
    assert.equal(bmr({ weight: 'abc', height: 175, age: 25, gender: 'male' }), null);
});

test('걷기 칼로리: 걸음 수에 비례하고 프로필이 없으면 null', () => {
    const profile = { weight: 70, height: 175 };
    assert.equal(walkingKcal(0, profile), 0);
    assert.equal(walkingKcal(10000, profile), 254); // 7.2625km × 70kg × 0.5
    assert.equal(walkingKcal(5000, {}), null);
    assert.ok(Number.isFinite(walkingKcal(10000, profile)));
});

test('잔 단계: 10회·20회 경계', () => {
    assert.deepEqual([0, 10, 11, 20, 21].map(glassLevel), ['empty', 'empty', 'half', 'half', 'full']);
});

// --- 수면 ---

// 250ms 간격으로 샘플을 넣는다. moving(t)이 참인 순간에는 흔들린 값을 준다.
function simulate(tracking, fromMs, toMs, moving = () => false) {
    const cursor = { prev: null, lastAt: null };
    for (let t = fromMs, i = 0; t <= toMs; t += 250, i += 1) {
        const shake = moving(t) ? (i % 2 ? 0.2 : -0.2) : 0;
        addSample(tracking, cursor, { x: 0.01 + shake, y: -0.02, z: 0.98 }, t);
    }
}

test('수면: 가만히 둔 폰은(크기 ≈ 1g) 뒤척임으로 세지 않는다', () => {
    const tracking = newTracking(0);
    simulate(tracking, 0, 10 * MINUTE);
    assert.equal(tracking.restlessMin, 0);
    assert.equal(Math.round(tracking.trackedMs / MINUTE), 10);
});

test('수면: 센서 노이즈 수준의 떨림은 무시한다', () => {
    const tracking = newTracking(0);
    const cursor = { prev: null, lastAt: null };
    for (let t = 0, i = 0; t <= 5 * MINUTE; t += 250, i += 1) {
        const noise = (i % 2 ? 1 : -1) * (MOVE_THRESHOLD_G / 8);
        addSample(tracking, cursor, { x: noise, y: noise, z: 1 + noise }, t);
    }
    assert.equal(tracking.restlessMin, 0);
});

test('수면: 움직임이 있던 분만, 같은 분은 한 번만 센다', () => {
    const tracking = newTracking(0);
    // 3분째에 30초 동안, 7분째에 5초 동안 움직임
    const moving = (t) => (t >= 3 * MINUTE && t < 3.5 * MINUTE) || (t >= 7 * MINUTE && t < 7 * MINUTE + 5000);
    simulate(tracking, 0, 10 * MINUTE, moving);
    assert.equal(tracking.restlessMin, 2);
});

test('수면: 측정이 끊겨도 총 시간은 시각 차이로 계산한다', () => {
    const tracking = newTracking(0);
    simulate(tracking, 0, 5 * MINUTE); // 5분 측정
    simulate(tracking, 6 * 60 * MINUTE, 6 * 60 * MINUTE + 5 * MINUTE); // 6시간 뒤 다시 5분 측정
    const summary = summarize(tracking, 8 * 60 * MINUTE);
    assert.equal(summary.totalMin, 480);
    assert.equal(summary.trackedMin, 10);
    assert.equal(summary.asleepMin, 480 - summary.restlessMin);
});

test('수면: 저장했다 이어서 재도 같은 분을 두 번 세지 않는다', () => {
    const tracking = newTracking(0);
    simulate(tracking, 0, 30 * 1000, () => true);
    const restored = JSON.parse(JSON.stringify(tracking)); // 저장소를 거쳐 돌아온 값
    simulate(restored, 35 * 1000, 50 * 1000, () => true);
    assert.equal(restored.restlessMin, 1);
});

// --- 기록 ---

const rec = (id, kind, date, data, updatedAt = '2026-12-01T00:00:00.000Z', extra = {}) => ({
    id,
    kind,
    date,
    data,
    updatedAt,
    ...extra,
});

const photo = (id, caption = '') => ({ id, caption });

const records = Object.fromEntries(
    [
        rec('a', 'entry', '2026-12-01', { type: 'alcohol', item: '맥주', amount: 2 }, '2026-12-01T10:00:00.000Z'),
        rec('b', 'entry', '2026-12-01', { type: 'exercise', item: '걷기', amount: 30 }, '2026-12-01T12:00:00.000Z'),
        rec('c', 'entry', '2026-12-15', { type: 'alcohol', item: '소주', amount: 3 }),
        rec('d', 'entry', '2026-11-30', { type: 'alcohol', item: '와인', amount: 1 }),
        rec('e', 'entry', '2026-12-20', { type: 'alcohol', item: '소주', amount: 5 }, undefined, { deletedAt: '2026-12-21T00:00:00.000Z' }),
        rec(diaryId('2026-12-15'), 'diary', '2026-12-15', { mood: 4, text: '좋은 날', photos: [photo('p1'), photo('p2', '바다')] }),
        rec(diaryId('2026-12-20'), 'diary', '2026-12-20', { mood: 1, text: '', photos: [photo('p9')] }, undefined, {
            deletedAt: '2026-12-21T00:00:00.000Z',
        }),
        rec('s1', 'sleep', '2026-12-01', { endedAt: 100, asleepMin: 400 }),
        rec('s2', 'sleep', '2026-12-02', { endedAt: 200, asleepMin: 420 }),
        rec(dailyId('2026-12-01'), 'daily', '2026-12-01', { steps: 3000 }),
        rec('profile', 'profile', null, { height: '170' }),
    ].map((r) => [r.id, r])
);

test('기록: 날짜별 목록은 그날 것만, 최신순으로', () => {
    assert.deepEqual(entriesOn(records, '2026-12-01').map((r) => r.id), ['b', 'a']);
    assert.deepEqual(entriesOn(records, '2026-12-02'), []);
});

test('기록: 삭제 표시된 항목은 어디에도 나오지 않는다', () => {
    assert.deepEqual(entriesOn(records, '2026-12-20'), []);
    assert.equal(dayMarks(records)['2026-12-20'], undefined);
    assert.equal(getDiary(records, '2026-12-20'), null);
});

test('기록: 음주 횟수·잔 수는 해당 달의 음주만 센다', () => {
    assert.equal(countEntries(records, '2026-12', 'alcohol'), 2);
    assert.equal(countEntries(records, '2026-11', 'alcohol'), 1);
    assert.equal(countEntries(records, '2027-01', 'alcohol'), 0);
    assert.equal(sumAmount(records, '2026-12', 'alcohol'), 5);
    assert.equal(sumAmount(records, '2026-12', 'exercise'), 30);
});

test('기록: 달력 점은 날짜별 종류를 정해진 순서로', () => {
    assert.deepEqual(dayMarks(records), {
        '2026-12-01': ['alcohol', 'exercise'],
        '2026-12-15': ['alcohol', 'diary'],
        '2026-11-30': ['alcohol'],
    });
});

test('기록: 목록 문구', () => {
    assert.equal(describeEntry({ type: 'alcohol', item: '소주', amount: 2 }), '소주 2잔');
    assert.equal(describeEntry({ type: 'exercise', item: '요가', amount: 40 }), '요가 40분');
    assert.equal(describeEntry({ type: 'alcohol', data: '맥주' }), '맥주'); // 예전 모양
    assert.equal(describeEntry({ type: 'alcohol', data: '' }), '음주');
    assert.equal(describeEntry({ type: 'memo', data: '메모' }), '메모');
});

test('기록: 프로필·하루 누적값·수면 목록', () => {
    assert.deepEqual(getProfile(records), { height: '170' });
    assert.deepEqual(getProfile({}), {});
    assert.deepEqual(getDaily(records, '2026-12-01'), { steps: 3000 });
    assert.deepEqual(getDaily(records, '2026-12-09'), { steps: 0 });
    assert.deepEqual(sleepHistory(records).map((r) => r.id), ['s2', 's1']);
});

// --- 일기 ---

test('일기: 빈 일기는 저장하지 않는 것(null)으로 본다', () => {
    assert.equal(normalizeDiary(null), null);
    assert.equal(normalizeDiary({ mood: null, text: '   ', photos: [] }), null);
    assert.deepEqual(normalizeDiary({ mood: 3 }), { mood: 3, text: '', photos: [] });
    assert.deepEqual(normalizeDiary({ photos: [{ id: 'p', extra: 1 }] }), { mood: null, text: '', photos: [photo('p')] });
});

test('일기: 키 순서가 달라도 같은 내용이면 같다고 본다', () => {
    const a = { mood: 2, text: 'hi', photos: [photo('p1', 'x')] };
    const b = { photos: [{ caption: 'x', id: 'p1' }], text: 'hi', mood: 2 }; // 서버 jsonb가 돌려주는 모양
    assert.ok(sameDiary(a, b));
    assert.ok(sameDiary(null, { text: '' }));
    assert.ok(!sameDiary(a, { ...a, text: 'hi!' }));
    assert.ok(!sameDiary(a, { ...a, photos: [photo('p1', 'y')] }));
});

test('일기: 사진 id — 살아 있는 일기만, 빠진 사진 찾기', () => {
    assert.deepEqual(recordPhotoIds(records), ['p1', 'p2']);
    const before = records[diaryId('2026-12-15')];
    const after = { ...before, data: { ...before.data, photos: [photo('p2'), photo('p3')] } };
    assert.deepEqual(droppedPhotos(before, after), ['p1']);
    assert.deepEqual(droppedPhotos(before, { ...before, deletedAt: '2026-12-16T00:00:00Z' }), ['p1', 'p2']);
    assert.deepEqual(droppedPhotos(undefined, after), []);
    assert.equal(photoPath('user-1', 'p1'), 'user-1/p1.jpg');
});

// --- 로그인 링크 ---

test('로그인 링크: query·fragment 모두에서 값을 꺼낸다', () => {
    assert.deepEqual(parseAuthParams('mobilecomputing://auth-callback?code=abc'), { code: 'abc' });
    assert.deepEqual(parseAuthParams('exp://192.168.0.2:8081/--/auth-callback#access_token=x&refresh_token=y&type=recovery'), {
        access_token: 'x',
        refresh_token: 'y',
        type: 'recovery',
    });
    assert.deepEqual(parseAuthParams('mobilecomputing://auth-callback?error=access_denied&error_description=User+denied%21'), {
        error: 'access_denied',
        error_description: 'User denied!',
    });
    assert.deepEqual(parseAuthParams('mobilecomputing://auth-callback'), {});
    assert.deepEqual(parseAuthParams(null), {});
});

test('동기화: 서버 행 ↔ 로컬 기록 변환은 왕복해도 같다', () => {
    const local = rec('x', 'entry', '2026-12-01', { type: 'alcohol', item: '소주', amount: 1 }, '2026-12-01T00:00:00.000Z', {
        deletedAt: '2026-12-02T00:00:00.000Z',
    });
    assert.deepEqual(fromRow(toRow(local)), local);
    assert.deepEqual(fromRow(toRow(records.profile)), records.profile);
    assert.equal(toRow(records.profile).deleted_at, null);
});

test('동기화: 병합은 더 최신인 쪽을 남긴다', () => {
    const local = {
        old: rec('old', 'entry', '2026-12-01', { v: 'local' }, '2026-12-01T00:00:00.000Z'),
        fresh: rec('fresh', 'entry', '2026-12-01', { v: 'local' }, '2026-12-05T00:00:00.000Z'),
    };
    const merged = mergeRemote(local, [
        // 서버 시각 표기(+00:00, 마이크로초)가 달라도 시각으로 비교한다
        rec('old', 'entry', '2026-12-01', { v: 'remote' }, '2026-12-03T00:00:00.123456+00:00'),
        rec('fresh', 'entry', '2026-12-01', { v: 'remote' }, '2026-12-04T00:00:00+00:00'),
        rec('new', 'entry', '2026-12-02', { v: 'remote' }, '2026-12-02T00:00:00+00:00'),
    ]);
    assert.equal(merged.old.data.v, 'remote');
    assert.equal(merged.fresh.data.v, 'local');
    assert.equal(merged.new.data.v, 'remote');
    assert.equal(local.old.data.v, 'local'); // 원본은 건드리지 않는다
});

test('동기화: 바뀐 게 없으면 같은 객체를 돌려줘 화면을 다시 그리지 않는다', () => {
    const local = { a: rec('a', 'entry', '2026-12-01', {}, '2026-12-05T00:00:00.000Z') };
    assert.equal(mergeRemote(local, [rec('a', 'entry', '2026-12-01', {}, '2026-12-05T00:00:00+00:00')]), local);
    assert.equal(mergeRemote(local, []), local);
});

test('동기화: 다른 기기의 삭제가 전달된다', () => {
    const local = { a: rec('a', 'entry', '2026-12-01', { type: 'alcohol' }, '2026-12-01T00:00:00.000Z') };
    const merged = mergeRemote(local, [
        rec('a', 'entry', '2026-12-01', { type: 'alcohol' }, '2026-12-02T00:00:00+00:00', { deletedAt: '2026-12-02T00:00:00+00:00' }),
    ]);
    assert.equal(countEntries(merged, '2026-12', 'alcohol'), 0);
});

// --- 식사 ---

test('날짜: n일 옮기기는 달·해를 넘어간다', () => {
    assert.equal(shiftDay('2026-12-31', 1), '2027-01-01');
    assert.equal(shiftDay('2026-03-01', -1), '2026-02-28');
    assert.equal(shiftDay('2026-12-02', 0), '2026-12-02');
});

test('식사: 기록하는 시각으로 끼니를 고른다', () => {
    assert.deepEqual([3, 4, 9, 10, 14, 15, 16, 17, 20, 21, 23].map(slotForHour), [
        'snack', 'breakfast', 'breakfast', 'lunch', 'lunch', 'snack', 'snack', 'dinner', 'dinner', 'snack', 'snack',
    ]);
});

test('식사: 사람·AI가 준 항목을 다듬는다', () => {
    assert.deepEqual(
        normalizeItems([
            { name: ' 비빔밥 ', amount: ' 1그릇', kcal: '600.4' },
            { name: '', amount: '1개', kcal: 100 }, // 이름 없으면 버린다
            { name: '라면', kcal: -50 },
            { name: '케이크', amount: '1판', kcal: 99999 },
            { name: '물', amount: '1컵', kcal: 'abc' },
            null,
        ]),
        [
            { name: '비빔밥', amount: '1그릇', kcal: 600 },
            { name: '라면', amount: '', kcal: 0 },
            { name: '케이크', amount: '1판', kcal: MAX_KCAL },
            { name: '물', amount: '1컵', kcal: 0 },
        ]
    );
    assert.deepEqual(normalizeItems(undefined), []);
    assert.deepEqual(normalizeItems('비빔밥'), []);
    assert.equal(sumKcal([{ kcal: 300 }, { kcal: '120' }, {}]), 420);
    assert.equal(describeItems([{ name: '비빔밥', amount: '1그릇' }, { name: '김치', amount: '' }]), '비빔밥 1그릇 · 김치');
});

const mealRecords = Object.fromEntries(
    [
        rec('m2', 'meal', '2026-12-02', { slot: 'lunch', items: [{ name: '비빔밥', amount: '1그릇', kcal: 600 }], photo: 'mp1', source: 'ai' }),
        rec('m1', 'meal', '2026-12-02', { slot: 'breakfast', items: [{ name: '토스트', amount: '2쪽', kcal: 300 }, { name: '우유', amount: '1컵', kcal: 130 }], photo: null, source: 'manual' }),
        rec('m3', 'meal', '2026-12-02', { slot: 'snack', items: [{ name: '과자', amount: '1봉지', kcal: 300 }], photo: null, source: 'manual' }),
        rec('m4', 'meal', '2026-12-02', { slot: 'snack', items: [{ name: '사과', amount: '1개', kcal: 150 }], photo: 'mp9', source: 'manual' }, undefined, {
            deletedAt: '2026-12-03T00:00:00.000Z',
        }),
        rec('m5', 'meal', '2026-12-03', { slot: 'dinner', items: [{ name: '라면', amount: '1그릇', kcal: 500 }], photo: null, source: 'manual' }),
    ].map((r) => [r.id, r])
);

test('식사: 그날 것만 적은 순서대로, 끼니별 합계', () => {
    const meals = mealsOn(mealRecords, '2026-12-02');
    assert.deepEqual(meals.map((m) => m.id), ['m1', 'm2', 'm3']);
    const { slots, total } = groupMeals(meals);
    assert.equal(total, 1330);
    assert.deepEqual(slots.map((s) => [s.key, s.kcal, s.meals.length]), [
        ['breakfast', 430, 1],
        ['lunch', 600, 1],
        ['dinner', 0, 0],
        ['snack', 300, 1],
    ]);
    assert.equal(groupMeals([]).total, 0);
});

test('식사: 달력 점과 사진 id에 식사도 들어간다', () => {
    assert.deepEqual(dayMarks(mealRecords), { '2026-12-02': ['meal'], '2026-12-03': ['meal'] });
    assert.deepEqual(recordPhotoIds(mealRecords), ['mp1']);
    const before = mealRecords.m2;
    assert.deepEqual(droppedPhotos(before, { kind: 'meal', data: { ...before.data, photo: 'mp2' } }), ['mp1']);
    assert.deepEqual(droppedPhotos(before, { kind: 'meal', data: { ...before.data, photo: null } }), ['mp1']);
    assert.deepEqual(droppedPhotos(before, { kind: 'meal', data: before.data }), []);
});
