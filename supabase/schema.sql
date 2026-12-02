-- Supabase 대시보드 → SQL Editor에 붙여 넣고 실행한다. 여러 번 실행해도 된다(이미 있는 것은 고치기만 한다).
--
-- 1) records: 앱의 모든 기록(달력 기록, 일기, 수면, 하루 누적값, 프로필, 식사)을 한 테이블에 둔다.
--    종류는 kind로 구분하고 내용은 data(jsonb)에 담는다. 모양은 src/lib/records.js 참고.
-- 2) photos 버킷: 일기·식사에 붙인 사진. 경로는 <사용자 id>/<사진 id>.jpg
-- 3) delete_my_account(): 앱의 '회원 탈퇴'가 부르는 함수

-- ---------------------------------------------------------------- 1) 기록

create table if not exists public.records (
    user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
    id         text        not null,                 -- 앱이 만든 id를 그대로 쓴다
    kind       text        not null,
    date       date,                                 -- 프로필은 날짜가 없다
    data       jsonb       not null,
    updated_at timestamptz not null,                 -- 기기에서 마지막으로 고친 시각
    deleted_at timestamptz,                          -- 삭제 표시. 행을 지우지 않아야 다른 기기에도 전달된다
    synced_at  timestamptz not null default now(),   -- 서버가 받은 시각. 내려받기의 기준
    primary key (user_id, id)
);

-- 종류 목록은 앱이 커지면 바뀌므로 이름 붙인 제약으로 두고 매번 다시 만든다
alter table public.records drop constraint if exists records_kind_check;
alter table public.records add constraint records_kind_check
    check (kind in ('entry', 'diary', 'sleep', 'daily', 'profile', 'meal'));

create index if not exists records_pull_idx on public.records (user_id, synced_at, id);

-- 쓰기 규칙: 더 오래된 수정이 뒤늦게 도착하면 무시한다(last-write-wins).
-- synced_at은 기기 시계가 아니라 서버 시계로 찍는다.
create or replace function public.records_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    if tg_op = 'UPDATE' and new.updated_at <= old.updated_at then
        return old;
    end if;
    new.synced_at := now();
    return new;
end;
$$;

drop trigger if exists records_before_write on public.records;
create trigger records_before_write
    before insert or update on public.records
    for each row execute function public.records_before_write();

-- 권한: 로그인한 사용자가 자기 행만 읽고 쓸 수 있다.
alter table public.records enable row level security;

drop policy if exists "own records" on public.records;
create policy "own records" on public.records
    for all
    to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.records to authenticated;

-- ---------------------------------------------------------------- 2) 사진

-- 비공개 버킷. 앱은 서명된(유효 시간이 있는) 주소로만 내려받는다.
insert into storage.buckets (id, name, public)
values ('photos', 'photos', false)
on conflict (id) do nothing;

-- 경로의 첫 폴더가 자기 사용자 id인 파일만 읽고 쓸 수 있다.
drop policy if exists "photos: read own" on storage.objects;
create policy "photos: read own" on storage.objects
    for select to authenticated
    using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid()::text));

drop policy if exists "photos: upload own" on storage.objects;
create policy "photos: upload own" on storage.objects
    for insert to authenticated
    with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid()::text));

drop policy if exists "photos: replace own" on storage.objects;
create policy "photos: replace own" on storage.objects
    for update to authenticated
    using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid()::text))
    with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid()::text));

drop policy if exists "photos: delete own" on storage.objects;
create policy "photos: delete own" on storage.objects
    for delete to authenticated
    using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid()::text));

-- ---------------------------------------------------------------- 3) 회원 탈퇴

-- 로그인한 본인 계정만 지운다. records는 on delete cascade로 같이 지워진다.
-- 사진 파일은 SQL로 지울 수 없어서(Storage API 전용) 앱이 이 함수를 부르기 전에 먼저 지운다.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    if auth.uid() is null then
        raise exception 'not signed in';
    end if;
    delete from auth.users where id = auth.uid();
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
