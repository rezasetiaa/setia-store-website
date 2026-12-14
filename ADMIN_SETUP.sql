-- Jalankan SETELAH SETUP_DATABASE.sql.
-- 1. Buat akun admin di Supabase > Authentication > Users > Add user.
-- 2. Salin UUID akun tersebut dan tempel di bawah (ganti UUID contoh).
-- 3. Jalankan. Admin berikutnya bisa ditambahkan dari Dashboard Admin > Admin & sistem.
-- Jangan gunakan akun customer biasa sebagai admin.
insert into public.admin_users(user_id)
values ('164ecc57-1919-4b51-89af-353dfa8eebc1')
on conflict (user_id) do nothing;
