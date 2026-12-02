// 일기 사진 한 장. 이 기기에 파일이 아직 없으면(다른 기기에서 찍어 동기화 대기 중) 자리 표시를 보여 준다.

import { Image, StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { hasPhoto, photoUri } from '../lib/photos';
import { useStore } from '../store';
import { useTheme } from '../ui';

export default function Photo({ id, size }) {
    const t = useTheme();
    // 동기화가 사진을 받으면 uploaded 목록을 새로 만든다. 그 목록을 구독해 받은 뒤 다시 그린다.
    useStore((s) => s.uploaded);
    const box = { width: size, height: size, borderRadius: 6, backgroundColor: t.raised };
    if (!hasPhoto(id)) {
        return (
            <View style={[box, styles.center]} accessibilityLabel="사진 받는 중">
                <MaterialCommunityIcons name="cloud-download-outline" size={size / 3} color={t.faint} />
            </View>
        );
    }
    return <Image source={{ uri: photoUri(id) }} style={box} accessibilityIgnoresInvertColors />;
}

const styles = StyleSheet.create({
    center: { alignItems: 'center', justifyContent: 'center' },
});
