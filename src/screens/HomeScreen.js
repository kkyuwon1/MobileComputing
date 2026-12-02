// 첫 화면: 가로로 넘기는 여섯 페이지와 아래 탭. 넘겨도 되고 탭을 눌러도 된다.
// 페이지 이름은 위 헤더에 보이므로 탭은 아이콘만 두고, 지금 페이지는 아이콘 아래 점으로 표시한다.

import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../ui';
import ActivityScreen from './ActivityScreen';
import AlcoholScreen from './AlcoholScreen';
import CalendarScreen from './CalendarScreen';
import MealScreen from './MealScreen';
import ProfileScreen from './ProfileScreen';
import SleepScreen from './SleepScreen';

const pages = [
    { title: '하루', icon: 'calendar-blank-outline', Screen: CalendarScreen },
    { title: '식사', icon: 'silverware-fork-knife', Screen: MealScreen },
    { title: '수면', icon: 'weather-night', Screen: SleepScreen },
    { title: '활동', icon: 'shoe-print', Screen: ActivityScreen },
    { title: '음주', icon: 'glass-wine', Screen: AlcoholScreen },
    { title: '내 정보', icon: 'human', Screen: ProfileScreen },
];

export default function HomeScreen({ navigation }) {
    const t = useTheme();
    const { width } = useWindowDimensions();
    const insets = useSafeAreaInsets();
    const pager = useRef(null);
    const [page, setPage] = useState(0);
    // 각 페이지에 높이를 정해 줘야 페이지 안에서 세로 스크롤이 된다(웹은 정해 주지 않으면 내용만큼 늘어난다)
    const [height, setHeight] = useState(0);

    useEffect(() => navigation.setOptions({ title: pages[page].title }), [navigation, page]);

    const onScroll = (e) => {
        const index = Math.min(pages.length - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.x / width)));
        if (index !== page) setPage(index);
    };

    const go = (index) => {
        pager.current?.scrollTo({ x: index * width, animated: true });
        setPage(index);
    };

    return (
        <View style={[styles.container, { backgroundColor: t.bg }]}>
            <ScrollView
                ref={pager}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                scrollEventThrottle={100}
                onScroll={onScroll}
                onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
                style={styles.pager}
            >
                {pages.map(({ title, Screen }) => (
                    <View key={title} style={{ width, height: height || undefined }}>
                        <Screen />
                    </View>
                ))}
            </ScrollView>

            <View accessibilityRole="tablist" style={[styles.tabs, { paddingBottom: 10 + insets.bottom, borderColor: t.rule }]}>
                {pages.map(({ title, icon }, i) => (
                    <TouchableOpacity
                        key={title}
                        accessibilityRole="tab"
                        accessibilityLabel={title}
                        accessibilityState={{ selected: page === i }}
                        onPress={() => go(i)}
                        style={styles.tab}
                    >
                        <MaterialCommunityIcons name={icon} size={24} color={page === i ? t.ink : t.faint} />
                        <View style={[styles.dot, { backgroundColor: page === i ? t.accent : 'transparent' }]} />
                    </TouchableOpacity>
                ))}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    pager: { flex: 1 },
    tabs: { flexDirection: 'row', paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
    tab: { flex: 1, alignItems: 'center', paddingVertical: 4 },
    dot: { width: 4, height: 4, borderRadius: 2, marginTop: 5 },
});
