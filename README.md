# Polat Bakım 360 — boş Supabase yayını

Bu klasör, eski `P:` uygulamasından ayrı bir yayın paketidir. Yeni yayında tezgâh, personel, stok, iş emri, bakım, geçmiş ve kullanıcı verisi hazır gelmez. Eski `P:` klasörü ve mevcut tarayıcı kayıtları değiştirilmez. `bakim-data.js`, `bakim-analytics-data.js` ve `tezgah-master-data.js` bilerek bu pakete alınmadı.

## 1. Supabase projesi

1. Yeni, boş bir Supabase projesi açın. Mevcut/veri içeren projede bu kurulumun boş başlangıç sağlayacağını varsaymayın.
2. SQL Editor'de [`supabase/schema.sql`](supabase/schema.sql) dosyasının tamamını, ardından [`supabase/open-work-orders.sql`](supabase/open-work-orders.sql) dosyasını çalıştırın. Bunlar tabloları, RLS politikalarını, herkese açık iş emri fonksiyonlarını, Realtime olayını ve özel Storage bucket'ını oluşturur.
3. Authentication > Users bölümünde ilk Admin Yönetici için e-posta ve güçlü şifreyle bir kullanıcı oluşturun. Bu, program dışından yapılacak tek başlangıç kullanıcı işlemidir.
4. SQL Editor'de aşağıdaki sorguda e-posta adresini değiştirip çalıştırın. `updated` satır sayısının **1** olduğunu kontrol edin:

```sql
with updated as (
  update public.profiles
     set email = 'ADMIN_EPOSTA_ADRESI',
         full_name = 'Hasan Can Özcan',
         role = 'manager',
         manager_access = true,
         operator_access = false,
         is_admin = true,
         active = true,
         updated_at = now()
   where id = (select id from auth.users where email = 'ADMIN_EPOSTA_ADRESI')
   returning id
)
select count(*) as updated from updated;
```

5. Supabase CLI ile bu klasörde oturum açın, projeyi bağlayın ve `supabase functions deploy manage-user` komutunu çalıştırın. Edge Function'ın **JWT doğrulaması açık** olmalı; Auth yönetimi yalnızca Admin Yönetici oturumuyla bu fonksiyondan yapılır. Programdaki **Giriş Yetkileri** ekranı daha sonraki kullanıcıları oluşturur, düzenler ve devre dışı bırakır.
6. `Project URL` ve **publishable key** (eski projelerde `anon` key) değerlerini not edin. **Secret/service_role anahtarını GitHub'a veya tarayıcı koduna koymayın.**

## 2. GitHub Pages

1. Bu klasörün içeriğini yeni bir GitHub deposunun köküne yükleyin. `main` dalını kullanın. Eski veri dosyalarını eklemeyin.
2. Depo Settings > Secrets and variables > Actions > **Variables** altında `SUPABASE_URL` ve `SUPABASE_PUBLISHABLE_KEY` değişkenlerini oluşturun. Bunlar tarayıcıda görülebilen genel bağlantı değerleridir, şifre değildir.
3. Settings > Pages > Build and deployment bölümünde kaynağı **GitHub Actions** seçin.
4. Actions > **Publish Polat Bakım 360** çalışmasını izleyin. İş akışı yalnızca izin verilen statik dosyaları yayımlar; `supabase/schema.sql` ve Edge Function kaynakları Pages çıktısına girmez.
5. Yayın URL'sini Supabase Authentication > URL Configuration bölümünde **Site URL** ve gerekirse **Redirect URLs** listesine ekleyin.
6. İlk Admin Yönetici e-postası/şifresi ile giriş yapın. Açılan veri ekranlarının boş olduğunu doğrulayın, ardından kullanıcıları **Giriş Yetkileri** bölümünden oluşturun.

## İlk girişte kişisel şifre belirleme (mevcut projeyi güncelleme)

Yeni kullanıcıya Admin Yönetici geçici bir şifre verir. Kullanıcı bu şifreyle ilk kez giriş yaptığında uygulama yalnızca **kişisel şifre belirleme** ekranını açar. Yeni şifre en az 8 karakter ve geçici şifreden farklı olmalıdır. Değişimden sonra kullanıcı yeni şifresiyle tekrar giriş yapar. Admin Yönetici mevcut bir kullanıcının şifresini sıfırlarsa aynı zorunluluk yeniden başlar. İlk kurulumdaki Admin Yönetici hesabı otomatik olarak işaretlenmez.

Mevcut Supabase projesinde geçiş sırası:

1. Supabase **SQL Editor** içinde [`supabase/first-login-password-migration.sql`](supabase/first-login-password-migration.sql) dosyasının etkin sorgularını çalıştırın. Bu adım mevcut kullanıcıları henüz zorlamaz; veri silmez.
2. Supabase **Edge Functions > manage-user > Code** bölümündeki kodu [`supabase/functions/manage-user/index.ts`](supabase/functions/manage-user/index.ts) ile değiştirip fonksiyonu **yeniden Deploy** edin. Fonksiyon adı tam olarak `manage-user`, JWT doğrulaması açık olmalı. GitHub'a kod yüklemek Edge Function'ı kendiliğinden dağıtmaz.
3. GitHub deposunun kökündeki `index.html`, `app.js`, `styles.css`, `supabase-cloud.js`, `sw.js` dosyalarını bu paketteki sürümleriyle güncelleyin. `supabase` klasöründeki yeni/yenilenen SQL ve TypeScript kaynaklarını da depoda tutun. **Publish Polat Bakım 360** iş akışının başarıyla bittiğini kontrol edin; mevcut GitHub değişkenlerini yeniden girmeniz gerekmez.
4. Daha önce geçici şifre verdiğiniz **mevcut** Admin olmayan kullanıcıların da ilk girişte şifre değiştirmesini istiyorsanız, yayın doğrulandıktan sonra migration dosyasının sonundaki yorumlu `UPDATE` sorgusunu SQL Editor'de ayrıca çalıştırın. Bu sorguyu yalnızca bir kez ve giriş yapmış diğer kullanıcıları bilgilendirerek çalıştırın.

Geçişi kısa bir bakım aralığında yapın. Yeni kullanıcı oluşturma ve şifre sıfırlama işlemleri migration ve Edge Function güncellenmeden yapılmamalıdır. Geçici şifreyi GitHub'a, SQL dosyasına veya tarayıcı koduna yazmayın.

## Önemli sınırlar

### Android uygulaması kapalıyken bildirim (Web Push)

Bu özellik GitHub Pages + Supabase Free ile çalışır; ayrıca APK, Firebase hesabı veya ücretli bir servis gerekmez. Web Push yalnızca HTTPS üzerinden, bildirim izni veren ve telefonda **Arka Plan Bildirimlerini Aç** düğmesine basan kullanıcıda çalışır. İlk aşamada operatöre yeni iş ataması, yöneticilere operatör düzeltme isteği ve iş emri teyit isteği gönderilir. Aynı hesaba ait birden fazla telefon ayrı ayrı abone olabilir. Telefon internetsizse veya Android bildirimleri engelliyorsa teslimat gecikebilir/başarısız olabilir.

Canlı Supabase ve GitHub yayınına geçiş sırası:

1. Komut satırı gerektirmeyen `generate-vapid-keys-offline.html` dosyasını Chrome/Edge ile açıp VAPID anahtar çiftini ve ayrı **Webhook parolası**nı oluşturun. Alternatif olarak `node scripts/generate-vapid-keys.mjs` üçünü birden üretir. **Private anahtarı ve webhook parolasını GitHub'a, SQL'e veya sohbet mesajına yazmayın.** VAPID anahtar çiftini değiştirirseniz telefonları yeniden abone etmeniz gerekir.
2. Supabase **SQL Editor** içinde `supabase/web-push.sql` dosyasının tamamını çalıştırın. `push_subscriptions`, `push_events`, RLS ve iş emri değişikliği tetikleyicisi kurulur; eski iş emirleri için toplu bildirim göndermez ve mevcut verileri silmez.
3. Supabase **Edge Functions > Secrets** bölümüne `WEB_PUSH_PUBLIC_KEY`, `WEB_PUSH_PRIVATE_KEY` ve `WEB_PUSH_HOOK_TOKEN` değerlerini ekleyin. Sonuncusu VAPID anahtarlarından bağımsız, yalnızca bu webhook'a özel paroladır.
4. `supabase/functions/send-web-push/index.ts` dosyasını `send-web-push` adlı Edge Function olarak deploy edin. JWT doğrulaması **kapalı** olmalıdır (`supabase/config.toml` içinde `verify_jwt = false`); fonksiyon gelen `x-polat-push-token` başlığını Edge Secret ile doğrular. CLI kullanıyorsanız: `supabase functions deploy send-web-push`. GitHub'a dosyayı yüklemek fonksiyonu kendiliğinden deploy etmez.
5. Supabase **Integrations > Database Webhooks** bölümünde yeni bir webhook oluşturun: tablo `public.push_events`, olay yalnızca **INSERT**, hedef **Edge Function: send-web-push**, yöntem **POST**. Otomatik eklenen `Authorization: Bearer ...` başlığını silin; `Content-type: application/json` kalsın. Yeni `x-polat-push-token` başlığının değeri olarak yalnızca 1. adımda oluşturduğunuz webhook parolasını girin. Supabase API `service_role`/`sb_secret_...` anahtarını webhook'a koymayın; `pg_net` isteğinin başlıkları kuyrukta okunabilir olabilir. Webhook parolası yalnızca bu bildirim işlevini tetikleyebilir.
6. GitHub deposunun **Settings > Secrets and variables > Actions > Variables** bölümüne `WEB_PUSH_PUBLIC_KEY` ekleyin. Bu açık anahtardır; `WEB_PUSH_PRIVATE_KEY` kesinlikle GitHub variable olmamalıdır. Ardından güncellenen `.github/workflows/deploy.yml`, `index.html`, `app.js`, `supabase-cloud.js`, `styles.css`, `sw.js` dosyalarını yayımlayın. SQL, fonksiyon ve anahtar üretme betiğini de kaynak depoda tutabilirsiniz; Pages iş akışı onları halka açık siteye kopyalamaz.
7. GitHub Actions yayını bitince Android uygulamasını tamamen kapatıp yeniden açın. Operatör oturumunda **Arka Plan Bildirimlerini Aç** düğmesine basın; önce test bildirimi görünmeli, ardından düğme **Arka Plan Bildirimleri Açık** demeli. Yönetici oturumunda üstteki zil menüsündeki aynı düğmeyi açın. İki ayrı cihaz/hesapla, uygulamayı kapatarak yeni iş ataması ve operatör düzeltme/teyit bildirimlerini sınayın.
8. Operatörün uygulama içindeki **Bildirimler** geçmişi için mevcut Supabase projesinde `supabase/operator-notification-inbox.sql` dosyasını bir kez çalıştırın. Ardından `index.html`, `app.js`, `styles.css`, `supabase-cloud.js` ve `sw.js` dosyalarını GitHub'a yükleyip Pages yayınının tamamlanmasını bekleyin. SQL yalnızca oturum sahibine ait bildirimleri okutur; geçmiş kayıtları silmez.

Bir bildirim düşmezse önce `public.push_events` tablosunda ilgili satırın `status` ve `last_error` alanlarına, sonra Edge Function **Logs** ve Database Webhook kayıtlarına bakın. `Alıcının kayıtlı telefonu yok` hatası, ilgili hesabın telefonda arka plan bildirimlerine abone olmadığını gösterir. Eski/kapanmış abonelikler 404/410 yanıtında otomatik temizlenir. Kullanıcı uygulamadan çıkış yaptığında o telefondaki abonelik kaldırılır.

### Herkese açık iş emirleri

Mevcut Supabase projesinde **SQL Editor** içinde [`supabase/open-work-orders.sql`](supabase/open-work-orders.sql) dosyasının tamamını bir kez çalıştırın. Bu sorgu verileri silmez; operatörlerin henüz üstlenilmemiş açık işleri görebilmesini ve ilk iki operatörün işi güvenlik teyidiyle üstlenmesinin sunucuda kaydedilmesini sağlar. Ardından GitHub deposundaki `app.js`, `index.html` ve `sw.js` dosyalarını güncelleyip Pages yayınının bitmesini bekleyin. SQL dosyasını yalnızca GitHub'a yüklemek Supabase fonksiyonunu değiştirmez. `schema.sql` veya `operator-corrections.sql` dosyasını daha sonra yeniden çalıştırırsanız bu dosyayı en son tekrar çalıştırın. Test için iki farklı operatör hesabında açık işi görün, ikisi sırayla başlatsın; üçüncü hesapta iş artık görünmemelidir.

### Planlı bakımın otomatik açılması

**Planlı Bakım > Bakım Planı Oluştur** ile planı iş talebinden ve iş emrinden bağımsız kaydedin. Planın periyodunu (günlük, haftalık, aylık, 3/6 aylık, yıllık veya özel ay sayısı), ilk bakım tarihini ve **Periyot geldiğinde iş emri otomatik oluştur** seçeneğini belirleyin. Yeni plan kaydedildiğinde hemen iş emri açılmaz; planın içinden ayrıca bir veya birden fazla iş emri oluşturabilirsiniz. **İş Emri Oluştur** yalnızca formu açar; iş emri, **İş Emrini Kaydet** ile oluşturulur. Planlar kart veya liste görünümünde aynı arama ve filtrelerle izlenebilir. Otomatik seçenek açıksa zamanı geldiğinde zamanlayıcı da iş emri açar. Önceden var olan kartlar kendiliğinden otomatiğe geçmez; isteniyorsa plan düzenleme ekranından açılmalıdır. Oluşan iş emirleri başlangıçta **Bekliyor** durumundadır ve personel sonradan atanır.

Bu işlem tarayıcı kapalıyken de çalışsın diye, ana şema kurulduktan sonra Supabase SQL Editor'de [`supabase/planned-maintenance-cron.sql`](supabase/planned-maintenance-cron.sql) dosyasını ayrıca çalıştırın. Projede Supabase Cron (`pg_cron`) etkin olmalıdır. Dosya, İstanbul saatine göre her saat başından 5 dakika sonra vadesi gelmiş kartları kontrol eder; gecikmiş bir kart için bir telafi iş emri oluşturur ve sonraki tarihi geleceğe taşır. **GitHub'a dosyayı yüklemek veya Pages'i yayımlamak bu SQL işini kendiliğinden kurmaz.** Canlıya almadan önce bir test kartıyla Supabase'de ve iki tarayıcıda doğrulayın.

### Makine kartı JSON yedeğini canlıya aktarma

Makine kartlarındaki eski Bölüm adlarını standartlaştırmak için Supabase SQL Editor'de [`supabase/normalize-asset-departments.sql`](supabase/normalize-asset-departments.sql) dosyasının tamamını bir kez çalıştırın. SQL yalnızca mevcut snapshot içindeki `assets[].department` alanını eşleşen eski adlarda değiştirir; konumu ve diğer kayıtları korur. İlk çalıştırmada tam snapshot `polat-bakim-main-backup-departments-20261007` kimliğiyle yedeklenir; işlem sürümü artırıp açık oturumlara eşitleme sinyali gönderir. GitHub'a SQL dosyasını yüklemek bu veri değişikliğini kendiliğinden uygulamaz.

`Makine Bakım Kartları > JSON İçe Aktar` düğmesi yalnızca Admin Yönetici oturumunda çalışır. Polat Bakım 360'ın `Yedek Al` düğmesiyle oluşturulan sürüm 3 JSON dosyasını seçin; önizlemede yeni, güncellenecek, değişmeyecek ve atlanacak kart sayılarını kontrol edip **Supabase'e Aktar** düğmesine basın. Kartlar normalize edilmiş PT/SAP koduyla eşleştirilir. Mevcut kartlar silinmez; eşleşen kartların kimliği, tezgâh puanı, canlı durumu, olay geçmişi ve ilişkili kayıtları korunur. Dosyada boş olan alanlar mevcut kartı boşaltmaz. Dosyanın `logs` ve `contracts` alanları aktarılmaz.

Aktarımdan önce `machine-import.js`, güncel `index.html`, `styles.css`, `supabase-cloud.js`, `sw.js` ve `.github/workflows/deploy.yml` dosyalarını GitHub'a yükleyip Pages yayınının başarılı bitmesini bekleyin. JSON dosyasını GitHub'a veya SQL Editor'a yüklemeyin; canlı sitedeki düğmeyle yerel dosyayı seçin. Sunucuda bu sırada başka bir kayıt değişirse sürüm çakışmasında aktarım durur; yeniden önizleyip deneyin. İlk kullanımda başka yöneticiler kayıt düzenlemezken aktarın ve sonrasında kart sayısını kontrol edin.

### Eski işçilik Excel dosyasını aktarma

`index.html`, `app.js`, `styles.css`, `supabase-cloud.js`, `sw.js`, `.github/workflows/deploy.yml` ve yeni `legacy-labor-import.js` dosyasını GitHub deposunda güncelleyin. Ardından Supabase SQL Editor'da güncel `supabase/web-push.sql` dosyasının tamamını çalıştırın. Bu sürüm, geçmişten aktarılan işlerin ilk kaydında operatörlere toplu telefon bildirimi gönderilmesini önler; eski kayıtlar sonradan gerçekten başka personele atanırsa normal bildirim akışı sürer. SQL koruması kurulmadan içe aktarma düğmesi kaydı onaylamaz.

Yayın tamamlandıktan sonra canlı sitede **Admin Yönetici > İş Emirleri > Eski İşçilik Excel'i** düğmesiyle dosyayı yerel cihazdan seçin. Ham `.xlsx` dosyasını GitHub'a eklemeyin. Kişi adı olmayan işler **İş Talebi**, kişi adı bulunanlar Excel durumuna göre **Atandı** veya **Beklemede** iş emri olur. Aynı `IsNo` numarasındaki farklı kişilerin satırları tek işte birleştirilir. Eşleşmeyen kişi adı varsa önizlemede mevcut operatör hesabını seçin; kişi eşleşmesi tamamlanmadan aktarım yapılmaz. Eşleşmeyen PT/ekipman için mevcut makine kartlarına dokunmayan bir geçmiş referans kartı oluşturulur. Excel'deki çalışma ve ara saatleri kaynak kayıt olarak gösterilir, canlı işçilik hesabına katılmaz.

Önceki sürümde aktarılan işlerin beklemesini düzeltmek için güncel yayından sonra **aynı Excel dosyasını yeniden seçin**. Önizlemedeki **Eski bekleme düzeltilecek** sayısını kontrol ederek onaylayın. Yalnızca hâlâ **Atandı** olan, işe başlanmamış ve denetim geçmişinde aktarımdan başka işlem bulunmayan eski işler **Beklemede** yapılır. Sonradan düzenlenen veya operatör tarafından işlem gören işler korunur. Excel'de ara bitişi boşsa bekleme açık olarak gösterilir; ara başlangıcı da yoksa süre uydurulmaz. Yeni SQL çalıştırmanız gerekmez.

### Operatör ekranından ikinci kişi ekleme

Önce Supabase SQL Editor'da güncel `supabase/open-work-orders.sql` dosyasının tamamını çalıştırın; daha eski `operator-corrections.sql` dosyasını bundan sonra yeniden çalıştırmayın. Ardından `index.html`, `app.js`, `supabase-cloud.js` ve `sw.js` dosyalarını GitHub'da güncelleyip Pages yayınının bitmesini bekleyin. SQL kurulmadan **Kişi Ekle** kaydı yapılmaz. Yeni atama mevcut web-push tetikleyicisi kurulmuşsa ikinci operatöre görev bildirimi de üretir.

Operatör, kendisine atanmış iş **Atandı**, **Devam Ediyor** veya **Beklemede** durumundayken **Kişi Ekle** ile yeni ekip üyesi seçebilir. Excel'den gelen mevcut personel atamaları korunur. Eklenen kişi kendi hesabında aynı iş emrini görür; işe başlama ve beklemeye alma saatleri her kişinin kendi düğmelerinden ayrı kaydedilir. Operatörlerden biri iş sonucunu teyide gönderdiğinde diğerlerinin açık çalışma ve ara kayıtları da o anda kapanır; iş tüm ekranlarda **Teyit Bekliyor** görünür. Hiç işe başlamamış kişi için çalışma süresi uydurulmaz. Yönetici maliyet onayında kişilerin işçilik sürelerini ayrı görür.

- GitHub Pages statik dosyaları genellikle herkes tarafından görülebilir. Güvenlik Supabase Auth, RLS ve sunucu fonksiyonlarıyla sağlanır; publishable key gizli değildir.
- Bu sürüm, eski uygulamanın büyük JSON `app_snapshots` modelini kullanır. Bu nedenle **eşzamanlı yönetici düzenlemelerinde sürüm çakışması** mümkündür. Çakışma hatası görülürse sayfayı yenileyip son bulut durumunu alın. Çok kullanıcılı yoğun operasyon için kayıtları ayrı tablolara taşıyan ikinci aşama gerekir.
- Sayfa görünürlüğü ve ayrıntılı silme izinleri halen arayüz seviyesindedir; monolitik snapshot'a yazma yetkisi olan yönetici teknik olarak tüm veriyi değiştirebilir. Hassas üretim kullanımından önce bunlar ayrı tablolarda sunucu tarafında da zorlanmalıdır.
- Supabase bağlantısı/ilk admin kurulumu yapılmadan bu paket giriş ekranını açar ama kayıt işlemlerine izin vermez. `supabase-config.js` yerel şablondur; GitHub Actions yayın sırasında onu repository değişkenleriyle üretir.
- Herhangi bir gerçek Supabase projesine bağlantı ve uçtan uca Auth/Storage testi bu pakette yapılmamıştır. Canlıya geçmeden önce test projesinde kullanıcı oluşturma, giriş, iki tarayıcıda veri eşitleme, stok ve dosya yükleme/silme işlemlerini doğrulayın.
