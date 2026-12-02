// 식사 사진: 줄여서 앱 폴더에 넣고, 서버 함수(supabase/functions/analyze-meal)에 보내 음식·열량을 어림한다.

import { FunctionsHttpError } from '@supabase/supabase-js';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { normalizeItems } from './meals.js';
import { importPhoto } from './photos';
import { supabase } from './supabase';

const MAX_SIDE = 1024; // 긴 변. 음식 알아보기에 충분하고, 전송·무료 사용량·저장 공간을 아낀다

// 카메라나 앨범에서 사진 한 장. 고르지 않으면 null.
export async function pickMealPhoto(fromCamera) {
    if (fromCamera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
        throw new Error('설정에서 카메라 권한을 허용해 주세요.');
    }
    const options = { mediaTypes: ['images'], quality: 0.8 };
    const result = fromCamera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    return result.canceled ? null : result.assets[0].uri;
}

// 고른 사진을 긴 변 1024px JPEG로 줄여 앱 폴더에 넣는다. 서버로 보낼 base64도 같이 돌려준다.
export async function prepareMealPhoto(uri) {
    // 큰 사진은 읽을 때부터 줄여서 메모리를 아낀다. 그 옵션이 듣지 않는 환경(웹)을 위해 한 번 더 확인한다
    let image = await ImageManipulator.manipulate(uri, { maxWidth: MAX_SIDE, maxHeight: MAX_SIDE }).renderAsync();
    const scale = MAX_SIDE / Math.max(image.width, image.height);
    if (scale < 1) image = await ImageManipulator.manipulate(image).resize({ width: Math.round(image.width * scale) }).renderAsync();
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true });
    const id = await importPhoto(saved.uri);
    return { id, base64: saved.base64 };
}

const MESSAGES = {
    quota: '오늘 무료 분석 횟수를 다 썼어요. 직접 적어 주세요.',
    not_configured: '사진 분석 서버에 키가 아직 없어요(supabase/README.md 7번).',
    unreadable: '사진을 분석하지 못했어요. 다시 해 보거나 직접 적어 주세요.',
    upstream: '사진 분석 서버가 응답하지 않아요. 잠시 뒤에 다시 해 주세요.',
};

// 사진(base64 JPEG) → { items, note }. 로그인한 상태에서만 부른다.
export async function analyzeMeal(base64) {
    const { data, error } = await supabase.functions.invoke('analyze-meal', { body: { image: base64, mimeType: 'image/jpeg' } });
    if (error) {
        if (error instanceof FunctionsHttpError) {
            const status = error.context?.status;
            if (status === 404) throw new Error('사진 분석 서버가 아직 준비되지 않았어요(supabase/README.md 7번).');
            if (status === 401) throw new Error('로그인이 끝났어요. 다시 로그인해 주세요.');
            const code = await error.context
                .json()
                .then((body) => body?.error)
                .catch(() => null);
            throw new Error(MESSAGES[code] ?? `사진을 분석하지 못했어요 (${status}).`);
        }
        throw new Error('사진 분석 서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.');
    }
    return { items: normalizeItems(data?.items), note: typeof data?.note === 'string' ? data.note : '' };
}
