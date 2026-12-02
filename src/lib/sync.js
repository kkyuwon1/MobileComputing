// 로컬 저장소 ⇄ Supabase 동기화.
//
// 화면은 서버를 모른다. 기록은 항상 로컬 저장소에 먼저 쓰이고, 로그인한 상태일 때만
// 여기서 뒤따라 서버와 맞춘다. 그래서 오프라인에서도 기록은 즉시 된다.
//
//   1) 내려받기  서버에서 마지막으로 받은 시각(synced_at) 이후에 바뀐 행을 가져와 합치고, 없는 사진을 받는다
//   2) 올리기    지운 사진 → 새 사진 → 아직 안 올린(dirty) 기록 순서로 올린다
//   충돌        같은 id면 updatedAt이 더 최신인 쪽이 이긴다 (서버 트리거도 같은 규칙으로 막는다)

import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { useStore } from '../store';
import { deleteAllPhotos, deletePhoto, hasPhoto, readPhoto, savePhotoFrom } from './photos';
import { PHOTO_BUCKET, droppedPhotos, fromRow, photoPath, recordPhotoIds, toRow } from './records.js';
import { supabase } from './supabase';

const PAGE = 500;
const DEBOUNCE_MS = 3000;
const store = useStore.getState;

// 화면에 보여 줄 로그인·동기화 상태 (저장하지 않는다)
export const useSyncState = create(() => ({ session: null, syncing: false, error: null }));

let running = null;
let queued = false;
let timer = null;

// 동기화 한 번. 이미 도는 중이면 끝난 뒤 한 번 더 돌도록 예약만 한다.
export function syncNow() {
    if (!supabase) return Promise.resolve();
    if (running) {
        queued = true;
        return running;
    }
    useSyncState.setState({ syncing: true });
    running = run()
        .then(() => useSyncState.setState({ error: null }))
        .catch((e) => useSyncState.setState({ error: e?.message ?? String(e) }))
        .finally(() => {
            running = null;
            useSyncState.setState({ syncing: false });
            if (queued) {
                queued = false;
                syncNow();
            }
        });
    return running;
}

export function syncSoon(delayMs = 0) {
    clearTimeout(timer);
    timer = setTimeout(syncNow, delayMs);
}

async function run() {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    const userId = data.session?.user.id;
    if (!userId) return;

    const { ownerId } = store().sync;
    if (ownerId && ownerId !== userId) {
        deleteAllPhotos();
        store().resetForAccount(userId);
    } else if (!ownerId) {
        store().setSync({ ownerId: userId }); // 로그인 전에 쌓인 기록은 이 계정 것으로 올린다
    }

    await pull(userId);
    await push(userId);
    store().setSync({ lastSyncAt: new Date().toISOString() });
}

async function pull(userId) {
    const since = store().sync.lastPullAt;
    let newest = since;

    for (let from = 0; ; from += PAGE) {
        let query = supabase
            .from('records')
            .select('id, kind, date, data, updated_at, deleted_at, synced_at')
            .order('synced_at')
            .order('id')
            .range(from, from + PAGE - 1);
        if (since) query = query.gt('synced_at', since);
        const { data: rows, error } = await query;
        if (error) throw error;
        if (rows.length) {
            const before = store().records;
            store().applyRemote(rows.map(fromRow));
            // 다른 기기에서 일기·식사의 사진을 뺐으면 이 기기의 파일도 지운다
            const after = store().records;
            for (const { id } of rows) droppedPhotos(before[id], after[id]).forEach(deletePhoto);
            newest = rows[rows.length - 1].synced_at; // 서버가 준 문자열 그대로 보관한다(정밀도 유지)
        }
        if (rows.length < PAGE) break;
    }
    if (newest !== since) store().setSync({ lastPullAt: newest });
    await downloadMissingPhotos(userId);
}

// 일기·식사에는 있는데 이 기기에 파일이 없는 사진(다른 기기에서 찍은 것)을 받는다
async function downloadMissingPhotos(userId) {
    const missing = recordPhotoIds(store().records).filter((id) => !hasPhoto(id));
    if (!missing.length) return;
    const idByPath = new Map(missing.map((id) => [photoPath(userId, id), id]));
    const { data, error } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls([...idByPath.keys()], 600);
    if (error) throw error;

    const saved = [];
    await Promise.all(
        data.map(async ({ path, signedUrl }) => {
            if (!signedUrl) return; // 다른 기기가 아직 올리는 중일 수 있다. 다음 동기화 때 다시 받는다
            try {
                await savePhotoFrom(idByPath.get(path), signedUrl);
                saved.push(idByPath.get(path));
            } catch {
                // 한 장이 실패해도 나머지 동기화는 계속한다
            }
        })
    );
    store().markUploaded(saved);
}

async function push(userId) {
    const bucket = supabase.storage.from(PHOTO_BUCKET);

    const trash = Object.keys(store().photoTrash);
    if (trash.length) {
        const { error } = await bucket.remove(trash.map((id) => photoPath(userId, id)));
        if (error) throw error;
        store().clearTrash(trash);
    }

    // 사진을 기록보다 먼저 올려야, 다른 기기가 일기·식사를 받았을 때 사진도 받을 수 있다
    const { records, dirty, uploaded } = store();
    const changed = Object.fromEntries(Object.keys(dirty).map((id) => [id, records[id]]));
    for (const id of recordPhotoIds(changed)) {
        if (uploaded[id] || !hasPhoto(id)) continue;
        const { error } = await bucket.upload(photoPath(userId, id), await readPhoto(id), { contentType: 'image/jpeg', upsert: true });
        if (error) throw error;
        store().markUploaded([id]);
    }

    const pending = Object.values(changed).filter(Boolean);
    for (let i = 0; i < pending.length; i += PAGE) {
        const chunk = pending.slice(i, i + PAGE);
        const { error } = await supabase.from('records').upsert(chunk.map(toRow), { onConflict: 'user_id,id' });
        // 23514: check 제약 위반. 앱에 새 기록 종류(예: 식사)가 생겼는데 서버 스키마가 예전 것일 때 난다
        if (error?.code === '23514') throw new Error('서버에 새 기록 종류가 아직 없어요. SQL Editor에서 supabase/schema.sql을 다시 실행해 주세요.');
        if (error) throw error;
        store().markPushed(chunk);
    }
}

// 앱 최상단에서 한 번만 쓴다. 로그인 직후, 앱이 다시 화면에 올 때, 기록이 바뀐 뒤(3초 모아서) 동기화한다.
export function useSyncEngine() {
    useEffect(() => {
        if (!supabase) return;

        const auth = supabase.auth.onAuthStateChange((_event, session) => {
            useSyncState.setState({ session });
            if (session) syncSoon(); // 이 콜백 안에서 바로 supabase를 다시 부르면 안 되므로 타이머로 넘긴다
        });

        supabase.auth.startAutoRefresh();
        const appState = AppState.addEventListener('change', (state) => {
            if (state === 'active') {
                supabase.auth.startAutoRefresh();
                syncSoon();
            } else {
                supabase.auth.stopAutoRefresh();
            }
        });

        const unsubscribe = useStore.subscribe((state, previous) => {
            const changed = state.dirty !== previous.dirty || state.photoTrash !== previous.photoTrash;
            if (changed && Object.keys(state.dirty).length + Object.keys(state.photoTrash).length) syncSoon(DEBOUNCE_MS);
        });

        return () => {
            auth.data.subscription.unsubscribe();
            appState.remove();
            unsubscribe();
            clearTimeout(timer);
        };
    }, []);
}
