// 앱 상태 저장소. AsyncStorage에 자동 저장되므로 앱을 껐다 켜도 남는다.
// 화면은 항상 여기서 읽고 여기에 쓴다. 서버 동기화(src/lib/sync.js)는 이 저장소 뒤에서 따로 돈다.

import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { deletePhoto } from './lib/photos';
import { PROFILE_ID, dailyId, diaryId, droppedPhotos, getDaily, getDiary, mergeRemote, newId, normalizeDiary, sameDiary } from './lib/records.js';

const nowIso = () => new Date().toISOString();
const NO_SYNC = { ownerId: null, lastPullAt: null, lastSyncAt: null };
const without = (map, ids) => {
    const next = { ...map };
    for (const id of ids) delete next[id];
    return next;
};
const withTrue = (map, ids) => ({ ...map, ...Object.fromEntries(ids.map((id) => [id, true])) });

export const useStore = create(
    persist(
        (set) => ({
            theme: 'light',
            records: {}, // id → record (모양은 src/lib/records.js 참고)
            dirty: {}, // 서버에 아직 올리지 않은 record id
            uploaded: {}, // 서버에 올라가 있는 사진 id
            photoTrash: {}, // 서버에서 지워야 할 사진 id
            activeSleep: null, // 진행 중인 수면 측정. 이 기기에만 둔다
            sync: NO_SYNC,

            toggleTheme: () => set((s) => ({ theme: s.theme === 'light' ? 'dark' : 'light' })),

            // 기록 저장. 같은 id가 있으면 덮어쓴다.
            put: ({ id = newId(), kind, date = null, data }) =>
                set((s) => ({
                    records: { ...s.records, [id]: { id, kind, date, data, updatedAt: nowIso() } },
                    dirty: { ...s.dirty, [id]: true },
                })),

            // 기록 삭제. 서버와 연결된 적이 있으면 삭제 표시만 남겨 다른 기기에도 전달되게 한다.
            remove: (id) =>
                set((s) => {
                    if (!s.sync.ownerId) return { records: without(s.records, [id]), dirty: without(s.dirty, [id]) };
                    const at = nowIso();
                    return {
                        records: { ...s.records, [id]: { ...s.records[id], deletedAt: at, updatedAt: at } },
                        dirty: { ...s.dirty, [id]: true },
                    };
                }),

            // 서버에 올라갔을 수 있는 사진만 지울 목록에 넣는다
            trashPhotos: (ids) => set((s) => (s.sync.ownerId && ids.length ? { photoTrash: withTrue(s.photoTrash, ids) } : {})),

            setActiveSleep: (activeSleep) => set({ activeSleep }),

            // --- 동기화 전용 ---
            applyRemote: (remote) => set((s) => ({ records: mergeRemote(s.records, remote) })),
            // 올리는 사이에 다시 수정된 기록은 dirty로 남겨 다음에 또 올린다
            markPushed: (pushed) =>
                set((s) => ({ dirty: without(s.dirty, pushed.filter((r) => s.records[r.id]?.updatedAt === r.updatedAt).map((r) => r.id)) })),
            markUploaded: (ids) => set((s) => ({ uploaded: withTrue(s.uploaded, ids) })),
            clearTrash: (ids) => set((s) => ({ photoTrash: without(s.photoTrash, ids), uploaded: without(s.uploaded, ids) })),
            setSync: (patch) => set((s) => ({ sync: { ...s.sync, ...patch } })),
            // 다른 계정으로 로그인하면 이전 계정의 기록이 섞이지 않게 비운다
            resetForAccount: (ownerId) => set({ records: {}, dirty: {}, uploaded: {}, photoTrash: {}, sync: { ...NO_SYNC, ownerId } }),
            // 탈퇴 후: 이 기기의 기록은 남기고, 나중에 다른 계정으로 로그인하면 전부 다시 올라가게 한다
            detachAccount: () =>
                set((s) => ({
                    dirty: Object.fromEntries(Object.keys(s.records).map((id) => [id, true])),
                    uploaded: {},
                    photoTrash: {},
                    sync: NO_SYNC,
                })),
        }),
        {
            name: 'mobile-computing',
            version: 1,
            // 저장 모양이 바뀌어도 기록을 버리지 않는다. 예전 기록은 화면 쪽에서 예전 모양도 읽을 수 있게 해 두었다.
            migrate: (persisted) => persisted,
            storage: createJSONStorage(() => AsyncStorage),
            partialize: ({ theme, records, dirty, uploaded, photoTrash, activeSleep, sync }) => ({
                theme,
                records,
                dirty,
                uploaded,
                photoTrash,
                activeSleep,
                sync,
            }),
        }
    )
);

export function saveProfile(data) {
    useStore.getState().put({ id: PROFILE_ID, kind: 'profile', data });
}

// 하루 누적값의 일부 필드만 갱신한다. 예: setDaily('2026-12-02', { steps: 1200 })
export function setDaily(date, patch) {
    const { records, put } = useStore.getState();
    put({ id: dailyId(date), kind: 'daily', date, data: { ...getDaily(records, date), ...patch } });
}

// 일기 저장. 내용이 그대로면 아무것도 하지 않고, 비어 있으면 일기를 지운다.
// 빠진 사진은 이 기기에서 지우고 서버에서도 지우도록 표시한다.
export function saveDiary(date, draft) {
    const { records, put, remove, trashPhotos } = useStore.getState();
    const id = diaryId(date);
    const next = normalizeDiary(draft);
    if (sameDiary(getDiary(records, date), next)) return;

    const dropped = droppedPhotos(records[id], next && { kind: 'diary', data: next });
    dropped.forEach(deletePhoto);
    trashPhotos(dropped);
    if (next) put({ id, kind: 'diary', date, data: next });
    else remove(id);
}

// 편집 중에 뺀 사진. 아직 저장된 일기에 없는 사진이면 파일을 바로 지운다.
export function discardPhoto(date, photoId) {
    const saved = getDiary(useStore.getState().records, date);
    if (!saved?.photos.some((p) => p.id === photoId)) deletePhoto(photoId);
}

// --- 식사 ---

// 식사 저장(id가 없으면 새 기록). 예전 사진을 바꾸거나 뺐으면 이 기기와 서버에서 지운다.
export function saveMeal(id, date, data) {
    const { records, put, trashPhotos } = useStore.getState();
    const dropped = id ? droppedPhotos(records[id], { kind: 'meal', data }) : [];
    dropped.forEach(deletePhoto);
    trashPhotos(dropped);
    put({ id: id ?? newId(), kind: 'meal', date, data });
}

export function deleteMeal(id) {
    const { records, remove, trashPhotos } = useStore.getState();
    const photo = records[id]?.data.photo;
    if (photo) {
        deletePhoto(photo);
        trashPhotos([photo]);
    }
    remove(id);
}

// 편집하다 저장하지 않고 나간 사진. 저장된 식사가 쓰는 사진이 아니면 파일을 지운다.
export function discardMealPhoto(id, photoId) {
    if (photoId && useStore.getState().records[id]?.data.photo !== photoId) deletePhoto(photoId);
}

// 저장된 값을 다 읽어 오기 전에는 화면을 그리지 않기 위한 훅
export function useHydrated() {
    const [hydrated, setHydrated] = useState(useStore.persist.hasHydrated());
    useEffect(() => {
        const unsubscribe = useStore.persist.onFinishHydration(() => setHydrated(true));
        setHydrated(useStore.persist.hasHydrated());
        return unsubscribe;
    }, []);
    return hydrated;
}
