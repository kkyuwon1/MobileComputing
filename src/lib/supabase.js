// Supabase 클라이언트. 주소와 키는 .env에서 읽는다(.env.example 참고).
// 값이 없으면 null이고, 이때 앱은 서버 없이 이 기기 저장만으로 동작한다.

import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const supabase =
    url && key
        ? createClient(url, key, {
              auth: {
                  storage: AsyncStorage, // 로그인 상태를 기기에 보관
                  autoRefreshToken: true,
                  persistSession: true,
                  flowType: 'pkce', // 소셜 로그인·메일 링크가 code로 돌아오고, 그 code는 이 기기에서만 쓸 수 있다
                  detectSessionInUrl: Platform.OS === 'web', // 앱에서는 돌아온 주소를 auth.js가 직접 처리한다
              },
          })
        : null;
