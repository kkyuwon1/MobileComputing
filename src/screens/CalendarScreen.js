// '하루' 페이지: 위에는 달력, 아래에는 고른 날의 한 장.
// 날짜 숫자를 크게 두고, 그 아래로 일기 한 줄과 그날의 기록을 이어서 적는다.
// 기록 입력란은 '+ 음주' 같은 글자를 눌렀을 때만 펼친다.

import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Calendar, LocaleConfig } from 'react-native-calendars';
import { useNavigation } from '@react-navigation/native';
import AddedView from '../components/AddedView';
import CalendarInputView from '../components/CalendarInputView';
import DiaryCard from '../components/DiaryCard';
import { dateKey, dayParts, relativeDay } from '../lib/date.js';
import { dayMarks, entriesOn, getDiary } from '../lib/records.js';
import { useStore } from '../store';
import { FONTS, Txt, confirm, useTheme, useToday } from '../ui';

LocaleConfig.locales.ko = {
    monthNames: Array.from({ length: 12 }, (_, i) => `${i + 1}월`),
    monthNamesShort: Array.from({ length: 12 }, (_, i) => `${i + 1}월`),
    dayNames: ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'],
    dayNamesShort: ['일', '월', '화', '수', '목', '금', '토'],
    today: '오늘',
};
LocaleConfig.defaultLocale = 'ko';

const calendarTheme = (t) => ({
    backgroundColor: t.bg,
    calendarBackground: t.bg,
    textSectionTitleColor: t.soft,
    dayTextColor: t.ink,
    textDisabledColor: t.faint,
    monthTextColor: t.ink,
    textMonthFontFamily: FONTS.serif,
    textMonthFontSize: 18,
    textMonthFontWeight: 'normal',
    textDayFontSize: 15,
    textDayHeaderFontSize: 12,
    arrowColor: t.soft,
    todayTextColor: t.accent,
    selectedDayBackgroundColor: t.accent,
    selectedDayTextColor: t.onAccent,
});

export default function CalendarScreen() {
    const t = useTheme();
    const navigation = useNavigation();
    const records = useStore((s) => s.records);
    const put = useStore((s) => s.put);
    const remove = useStore((s) => s.remove);
    const today = useToday();
    const [selectedDate, setSelectedDate] = useState(dateKey());

    // 기록 종류별 점과 고른 날 표시
    const markedDates = useMemo(() => {
        const marks = {};
        for (const [date, types] of Object.entries(dayMarks(records))) {
            marks[date] = { dots: types.map((type) => ({ key: type, color: t.marks[type], selectedDotColor: t.onAccent })) };
        }
        marks[selectedDate] = { ...marks[selectedDate], selected: true };
        return marks;
    }, [records, selectedDate, t]);

    const entries = useMemo(() => entriesOn(records, selectedDate), [records, selectedDate]);
    const { day, weekday } = dayParts(selectedDate);

    const confirmRemove = async (id) => {
        if (await confirm('기록 지우기', '이 기록을 지울까요?', '지우기')) remove(id);
    };

    return (
        <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
            {/* 이 달력은 마운트 뒤 theme 변경을 반영하지 않아서, 테마가 바뀌면 key로 다시 만든다 */}
            <Calendar
                key={t.mode}
                theme={calendarTheme(t)}
                monthFormat="yyyy년 M월"
                markingType="multi-dot"
                markedDates={markedDates}
                onDayPress={(d) => setSelectedDate(d.dateString)}
            />

            <View style={styles.dayHead} accessibilityRole="header">
                <Txt serif style={styles.dayNumber}>
                    {day}
                </Txt>
                <View>
                    <Txt bold style={styles.weekday}>
                        {weekday}요일
                    </Txt>
                    <Txt soft>{relativeDay(selectedDate, today)}</Txt>
                </View>
            </View>

            <DiaryCard
                diary={getDiary(records, selectedDate)}
                isToday={selectedDate === today}
                onPress={() => navigation.navigate('Diary', { date: selectedDate })}
            />

            <View style={styles.entries}>
                {entries.map((entry) => (
                    <AddedView key={entry.id} inputValue={entry.data} onLongPress={() => confirmRemove(entry.id)} />
                ))}
                {entries.length ? <Txt style={[styles.hint, { color: t.faint }]}>길게 누르면 지울 수 있어요.</Txt> : null}
            </View>

            {/* 날짜를 바꾸면 펼친 입력란을 닫는다 */}
            <CalendarInputView key={selectedDate} onAddPress={(type, data) => put({ kind: 'entry', date: selectedDate, data: { type, ...data } })} />
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    content: { paddingHorizontal: 20, paddingBottom: 40 },
    dayHead: { flexDirection: 'row', alignItems: 'center', marginTop: 28, marginBottom: 12, paddingHorizontal: 4 },
    dayNumber: { fontSize: 64, lineHeight: 72, marginRight: 16, minWidth: 44 },
    weekday: { fontSize: 17, lineHeight: 24 },
    entries: { paddingHorizontal: 4, marginTop: 8 },
    hint: { fontSize: 12, marginTop: 4 },
});
