# Supabase 연결하기

처음 한 번만 하면 된다. 대략 10분, 소셜 로그인까지 하면 30분 정도.
이 설정을 하지 않아도 앱은 기기 저장만으로 모든 기능이 동작한다.

## 1. 프로젝트 만들기

1. [supabase.com](https://supabase.com)에 가입하면 Organization을 하나 만들라고 한다. 프로젝트를 담는 폴더일 뿐이라 이름만 정하면 된다(Free 플랜).
2. **New project** → 이름, DB 비밀번호, 지역(Northeast Asia (Seoul))을 정한다.
   - 지역 목록에 큰 지역만 보이면 아래쪽 **Need a specific region?**을 눌러야 Seoul이 나온다.
   - Data API 관련 체크박스(테이블 자동 권한·자동 RLS)는 기본값 그대로 둬도 된다. `schema.sql`이 권한과 RLS를 직접 정한다.
   - 지역은 나중에 바꿀 수 없다. 잘못 만들었으면 Project Settings → General 맨 아래에서 지우고 다시 만든다.

## 2. 테이블·사진 저장소 만들기

대시보드 왼쪽 **SQL Editor** → New query → `supabase/schema.sql` 내용을 붙여 넣고 **Run**.

- 기록 테이블(`records`), 사진 버킷(`photos`), 회원 탈퇴 함수가 만들어진다.
- 여러 번 실행해도 된다. 스키마를 고친 뒤에는 다시 붙여 넣고 실행하면 된다.
- 붙여 넣은 뒤 **맨 아래까지** 들어갔는지 본다. 마지막 두 줄(`revoke`/`grant execute … delete_my_account`)이 빠지면
  로그인 안 한 사람도 탈퇴 함수를 부를 수 있게 된다(함수 안에서 거부되긴 한다).
- 결과 칸에 `Success. No rows returned`가 떠야 실행된 것이다. "Click Run to execute your query"면 아직 안 돌린 것.

다 됐는지는 아래 스크립트로 확인한다(3번에서 `.env`를 만든 뒤). 서버에 아무것도 쓰지 않는다.

```powershell
node --env-file=.env scripts/check-supabase.mjs
```

테이블·함수·버킷이 있는지, 로그인 안 한 상태로는 막혀 있는지, 이메일 로그인 설정,
`EXPO_PUBLIC_AUTH_PROVIDERS`와 실제로 켠 소셜 로그인이 맞는지를 본다. 실패가 있으면 무엇을 다시 할지 알려 준다.

웹 화면 대신 터미널로 하고 싶다면, 대시보드 상단 **Connect**에서 연결 문자열을 복사해 `psql`로 실행해도 같다:

```powershell
psql "<연결 문자열>" -f supabase/schema.sql
```

## 3. 앱에 키 넣기

**Project Settings → API Keys**에서 Project URL과 **Publishable key**를 복사해 `.env`에 넣는다
(`.env.example`을 복사해서 시작). Secret key는 절대 앱에 넣지 않는다.

```powershell
Copy-Item .env.example .env
```

넣은 뒤 `npx expo start`를 다시 실행한다.

## 4. 로그인 돌아올 주소 등록

**Authentication → URL Configuration**

- Site URL: `mobilecomputing://auth-callback`
- Redirect URLs에 추가:
  - `mobilecomputing://**` — 설치한 앱(APK·스토어). 다른 사람이 쓰는 동안에는 이것만 둔다.
  - `exp://**` — Expo Go로 메일 링크·소셜 로그인을 확인할 때만 잠깐 넣는다
  - `http://localhost:*` — 웹으로 확인할 때만 잠깐 넣는다(8081, 8082처럼 포트가 달라도 된다)

  개발용 주소를 남겨 두면 로그인 결과가 그 주소로도 돌아갈 수 있으니, 확인이 끝나면 지운다.
  이메일·비밀번호 로그인은 이 목록과 상관없이 된다.

이메일 가입 확인 메일·비밀번호 재설정 메일의 링크도 이 주소로 앱을 연다.
목록에 없는 주소에서 가입하면 메일 링크가 Site URL(`mobilecomputing://`)로 가서 PC 브라우저에는 빈 탭만 뜬다.
그래도 이메일 확인은 끝난 것이라, 앱에서 이메일·비밀번호로 로그인하면 된다.

## 5. 이메일 로그인

기본으로 켜져 있다. **Authentication → Sign In / Providers → Email**에서

- "Confirm email"이 켜져 있으면 가입 후 메일의 링크를 눌러야 로그인된다(앱이 안내 문구를 보여 준다).
- 기본 메일 발송은 시간당 몇 통으로 제한되고, **Organization 멤버의 메일 주소로만** 보내진다.
  다른 사람이 가입해 보게 하려면 **Authentication → Emails → SMTP Settings**에 메일 서비스를 연결하거나,
  6번 소셜 로그인을 켠다(소셜 로그인을 켜면 앱이 이메일 가입·비밀번호 찾기를 숨기고 이메일은 기존 계정 로그인만 남긴다).
- "Minimum password length"는 8로 둔다. 앱의 `MIN_PASSWORD`(`src/lib/auth.js`)와 같아야 한다.

## 6. 소셜 로그인 (선택)

어느 공급자든 순서는 같다: 공급자 개발자 콘솔에서 앱을 만들고 → 돌아올 주소에
`https://<프로젝트 ref>.supabase.co/auth/v1/callback`을 등록하고 → 받은 Client ID/Secret을
Supabase **Authentication → Sign In / Providers**의 해당 항목에 넣고 켠다.

| 공급자 | 콘솔 | 메모 |
|---|---|---|
| Google | Google Cloud Console → API 및 서비스 → 사용자 인증 정보 → OAuth 클라이언트 ID(웹 애플리케이션) | OAuth 동의 화면을 먼저 만들어야 한다 |
| 카카오 | developers.kakao.com → 내 애플리케이션 → 카카오 로그인 활성화, Redirect URI 등록 | REST API 키가 Client ID, 보안 → Client Secret을 생성해 켠다. 동의 항목에서 이메일을 받으려면 비즈 앱 전환이 필요할 수 있다 |
| Apple | Apple Developer → Identifiers / Keys | iOS 스토어에 낼 때 다른 소셜 로그인이 있으면 **필수** |

켠 공급자만 `.env`의 `EXPO_PUBLIC_AUTH_PROVIDERS`에 적는다(예: `google,kakao`).
APK는 `.env`를 쓰지 않으므로 EAS에도 같은 값을 넣고 다시 빌드한다:

```powershell
npx eas-cli env:set preview --name EXPO_PUBLIC_AUTH_PROVIDERS --value google,kakao --visibility plaintext
```

소셜 로그인은 브라우저 창에서 로그인한 뒤 `mobilecomputing://auth-callback`으로 앱에 돌아온다.
Expo Go에서 확인하려면 4번의 `exp://**`를 잠깐 넣어야 한다.
네이버는 Supabase가 기본 지원하지 않아서 별도 서버 코드가 필요하다.

## 7. 사진으로 칼로리 어림하기 (선택)

'식사' 페이지에서 사진을 고르면, 서버 함수 `analyze-meal`이 사진을 Google Gemini API(무료 구간)에 보내
음식 이름·양·열량을 받아 온다. 이 설정을 하지 않아도 목록에서 고르거나 직접 적어서 기록할 수 있다.
로그인한 사람만 쓸 수 있고, Gemini 키는 서버에만 둔다(앱·`.env`에 넣지 않는다).

1. **스키마 다시 실행** — 식사 기록(`meal`)이 생기기 전에 2번을 했다면 `schema.sql`을 다시 붙여 넣고 Run.
   안 하면 식사를 동기화할 때 "서버에 새 기록 종류가 아직 없어요"가 뜬다.
2. **Gemini 키 받기** — [Google AI Studio](https://aistudio.google.com/apikey)에 Google 계정으로 들어가 **Create API key**.
   결제 수단을 등록하지 않으면 무료 구간으로만 쓰인다.
3. **함수 올리기** — 대시보드 왼쪽 **Edge Functions → Deploy a new function → Via Editor**.
   이름을 `analyze-meal`로 정하고, `supabase/functions/analyze-meal/index.ts` 내용을 통째로 붙여 넣은 뒤 **Deploy function**.
   JWT 검증 설정은 기본값(켜짐) 그대로 둔다. 함수 안에서도 로그인한 사람인지 한 번 더 확인한다.
4. **키 넣기** — **Edge Functions → Secrets**에 `GEMINI_API_KEY` = 2에서 받은 키를 넣고 저장.
   - 모델을 바꾸려면 `GEMINI_MODEL`도 넣는다(기본 `gemini-3.5-flash-lite`). 무료 구간에서 이미지를 받는 모델이어야 한다.

터미널로 올리고 싶다면(Supabase CLI 로그인 필요):

```powershell
npx supabase functions deploy analyze-meal --project-ref bpwqrzsxsqfqkxmelyqc
```

```powershell
npx supabase secrets set GEMINI_API_KEY=<키> --project-ref bpwqrzsxsqfqkxmelyqc
```

알아 둘 것:

- **무료 구간에 보낸 사진은 Google이 서비스 개선에 쓸 수 있다.** 다른 사람에게 앱을 쓰게 한다면 이 점을 알리거나, Google AI Studio에서 결제를 켜 유료 구간으로 바꾼다.
- 무료 구간은 분·하루 단위로 요청 수가 제한된다. 넘으면 앱이 "오늘 무료 분석 횟수를 다 썼어요"라고 알리고 직접 적게 한다.
- 결과는 어림값이다. 앱은 받은 항목을 바로 저장하지 않고 고칠 수 있게 보여 준 뒤, **저장하기**를 눌러야 저장한다.

## 문제가 생기면

- 로그인 후 앱으로 안 돌아온다, 메일 링크를 누르면 빈 탭("제목 없음")만 뜬다 → 4번 Redirect URLs에 지금 쓰는 주소(`exp://...`, `http://localhost:*` 등)가 있는지 확인.
- "이 로그인 방식은 아직 서버에서 켜지지 않았어요" → 6번에서 해당 공급자를 켜지 않았다.
- 동기화 실패 문구에 `permission denied`/`row-level security` → 2번 스키마를 다시 실행.
- "서버에 새 기록 종류가 아직 없어요" → 2번 스키마를 다시 실행(식사 기록 종류가 추가됐다).
- "사진 분석 서버가 아직 준비되지 않았어요" → 7번 3(함수 올리기)을 하지 않았거나 이름이 `analyze-meal`이 아니다.
- "사진 분석 서버에 키가 아직 없어요" → 7번 4(`GEMINI_API_KEY`)를 넣지 않았다.
- "사진 분석 서버가 응답하지 않아요"가 계속 뜬다 → Edge Functions → `analyze-meal` → Logs에서 Gemini가 돌려준 오류를 본다(키가 틀렸거나 모델 이름이 바뀌었을 수 있다).
- 어디가 문제인지 모르겠다 → `node --env-file=.env scripts/check-supabase.mjs`를 돌려 본다.
