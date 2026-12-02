// 앱의 뼈대: 화면 이동(스택)과 앱 전체에서 한 번만 도는 것들(동기화, 로그인 링크 처리)만 둔다.
//
//   Home     가로로 넘기는 여섯 페이지 (src/screens/HomeScreen.js). 오른쪽 위에 어두운 화면 버튼과 계정 아이콘
//   Diary    날짜별 일기·사진 메모
//   Meal     식사 한 번 기록·고치기 ('식사' 페이지에서)
//   Login    로그인 (로그인 전 계정 아이콘)
//   Account  계정 관리 (로그인 후 계정 아이콘)

import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { DefaultTheme, NavigationContainer, createNavigationContainerRef, useNavigation } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useAuthLinks } from './src/lib/auth';
import { formatDay } from './src/lib/date.js';
import { useSyncEngine, useSyncState } from './src/lib/sync';
import AccountScreen from './src/screens/AccountScreen';
import DiaryScreen from './src/screens/DiaryScreen';
import HomeScreen from './src/screens/HomeScreen';
import LoginScreen from './src/screens/LoginScreen';
import MealEditScreen from './src/screens/MealEditScreen';
import { useHydrated, useStore } from './src/store';
import { FONTS, FONT_FILES, useTheme } from './src/ui';

const Stack = createNativeStackNavigator();
const navRef = createNavigationContainerRef();

export default function App() {
    // 저장된 기록을 다 읽기 전에 그리면 빈 값이 저장을 덮어쓸 수 있어서 기다린다.
    // 글꼴은 못 읽어도(오류) 시스템 글꼴로 그리면 되므로 끝나기만 기다린다.
    const [fontsLoaded, fontError] = useFonts(FONT_FILES);
    const hydrated = useHydrated();
    return hydrated && (fontsLoaded || fontError) ? <Root /> : null;
}

function Root() {
    const t = useTheme();
    useSyncEngine();
    useAuthLinks(() => navRef.isReady() && navRef.navigate('Account', { recovery: true }));

    const navTheme = {
        ...DefaultTheme,
        dark: t.mode === 'dark',
        colors: { ...DefaultTheme.colors, primary: t.accent, background: t.bg, card: t.bg, text: t.ink, border: t.rule },
    };

    return (
        <NavigationContainer ref={navRef} theme={navTheme}>
            <StatusBar style={t.mode === 'light' ? 'dark' : 'light'} />
            <Stack.Navigator
                screenOptions={{
                    headerShadowVisible: false,
                    headerBackTitle: '뒤로',
                    headerTitleAlign: 'left',
                    headerTintColor: t.ink,
                    headerTitleStyle: { fontFamily: FONTS.serif, fontSize: 20, color: t.ink },
                    contentStyle: { backgroundColor: t.bg },
                }}
            >
                <Stack.Screen name="Home" component={HomeScreen} options={{ headerRight: () => <HeaderButtons /> }} />
                <Stack.Screen name="Diary" component={DiaryScreen} options={({ route }) => ({ title: formatDay(route.params.date) })} />
                <Stack.Screen
                    name="Meal"
                    component={MealEditScreen}
                    options={({ route }) => ({ title: `${formatDay(route.params.date)} ${route.params.id ? '식사 고치기' : '식사'}` })}
                />
                {/* 화면 안에 큰 제목이 있으므로 헤더에는 제목을 그리지 않는다 */}
                <Stack.Screen name="Login" component={LoginScreen} options={{ title: '로그인', headerTitle: '' }} />
                <Stack.Screen name="Account" component={AccountScreen} options={{ title: '계정' }} />
            </Stack.Navigator>
        </NavigationContainer>
    );
}

function HeaderButtons() {
    return (
        <View style={styles.headerButtons}>
            <ThemeButton />
            <AccountButton />
        </View>
    );
}

// 누를 때마다 밝은 화면 ↔ 어두운 화면. 아이콘은 누르면 바뀔 모습(달·해)을 보여 준다.
function ThemeButton() {
    const t = useTheme();
    const toggleTheme = useStore((s) => s.toggleTheme);
    const dark = t.mode === 'dark';
    return (
        <TouchableOpacity
            accessibilityRole="switch"
            accessibilityLabel="어두운 화면"
            accessibilityState={{ checked: dark }}
            hitSlop={10}
            onPress={toggleTheme}
        >
            <MaterialCommunityIcons name={dark ? 'white-balance-sunny' : 'weather-night'} size={22} color={t.soft} />
        </TouchableOpacity>
    );
}

function AccountButton() {
    const t = useTheme();
    const navigation = useNavigation();
    const signedIn = useSyncState((s) => !!s.session);
    return (
        <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={signedIn ? '계정 관리' : '로그인'}
            hitSlop={10}
            onPress={() => navigation.navigate(signedIn ? 'Account' : 'Login')}
        >
            <MaterialCommunityIcons name={signedIn ? 'account-circle' : 'account-circle-outline'} size={26} color={signedIn ? t.accent : t.soft} />
        </TouchableOpacity>
    );
}

const styles = StyleSheet.create({
    headerButtons: { flexDirection: 'row', alignItems: 'center', gap: 18 },
});
