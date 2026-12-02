// photos.js의 웹 버전 (브라우저에서 개발·확인할 때만 쓰인다).
// 웹에는 파일 시스템이 없어서 사진을 data URL로 localStorage에 둔다. 용량 한도 때문에 사진 몇 장까지만 들어간다.

import { newId } from './records.js';

const key = (id) => `photo:${id}`;

const toDataUrl = (blob) =>
    new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
    });

async function store(id, blob) {
    localStorage.setItem(key(id), await toDataUrl(blob)); // 용량이 넘치면 여기서 오류가 난다
}

export const photoUri = (id) => localStorage.getItem(key(id));
export const hasPhoto = (id) => localStorage.getItem(key(id)) != null;
export const readPhoto = async (id) => (await fetch(photoUri(id))).arrayBuffer();

export async function importPhoto(pickedUri) {
    const id = newId();
    await store(id, await (await fetch(pickedUri)).blob());
    return id;
}

export async function savePhotoFrom(id, url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`사진을 받지 못했어요 (${res.status})`);
    await store(id, await res.blob());
}

export const deletePhoto = (id) => localStorage.removeItem(key(id));

export function deleteAllPhotos() {
    Object.keys(localStorage)
        .filter((k) => k.startsWith('photo:'))
        .forEach((k) => localStorage.removeItem(k));
}
