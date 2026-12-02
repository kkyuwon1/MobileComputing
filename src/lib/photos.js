// 일기 사진 파일. 앱 전용 폴더(documents/photos)에 '<id>.jpg'로 둔다.
// 경로를 id에서 바로 만들 수 있으므로 기록에는 id만 저장한다. 기기마다 실제 경로가 달라도 된다.
// 웹에서는 photos.web.js가 대신 쓰인다.

import { Directory, File, Paths } from 'expo-file-system';
import { newId } from './records.js';

const dir = new Directory(Paths.document, 'photos');
const fileOf = (id) => new File(dir, `${id}.jpg`);
const ensureDir = () => dir.create({ intermediates: true, idempotent: true });

export const photoUri = (id) => fileOf(id).uri;
export const hasPhoto = (id) => fileOf(id).exists;
export const readPhoto = (id) => fileOf(id).arrayBuffer();

// 사진 앨범·카메라에서 받은 임시 파일을 앱 폴더로 복사하고 새 id를 돌려준다
export async function importPhoto(pickedUri) {
    ensureDir();
    const id = newId();
    await new File(pickedUri).copy(fileOf(id));
    return id;
}

// 서버에서 받은 사진 저장
export async function savePhotoFrom(id, url) {
    ensureDir();
    await File.downloadFileAsync(url, fileOf(id), { idempotent: true });
}

export function deletePhoto(id) {
    const file = fileOf(id);
    if (file.exists) file.delete();
}

export function deleteAllPhotos() {
    if (dir.exists) dir.delete();
}
