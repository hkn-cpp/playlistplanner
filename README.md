<img src="logo.svg" width="72" alt="">

# Playlist Planım

YouTube playlistini yapıştır, günde ne kadar izleyeceğini seç; hangi gün hangi videoyu izleyeceğin çıksın.

**Canlı site:** https://playlist-planim.vercel.app

![Bir haftalık plan](docs/ekran.png)

## Neler yapar

- Bir ya da birkaç playlisti tek planda birleştirir.
- Günlük süreye ya da bitiş tarihine göre dağıtır. Çalışma günlerini, izleme hızını ve bildiğin videoları hesaba katar.
- Bir videoyu ya da günün tamamını öne çeker, ileri atar; planı bir gün erteler.
- Geride kalınca kalan videoları bugünden yeniden dağıtır.
- Hesapsız çalışır. Hesap açılırsa plan bulutta durur ve her cihazda açılır.

## Kendi kurulumun

Derleme adımı ve paket bağımlılığı yok.

1. [Supabase](https://supabase.com) projesi aç. `supabase/migrations` altındaki SQL dosyalarını sırayla çalıştır.
2. Kayıt işlevini yükle: `supabase functions deploy kayit --no-verify-jwt`
3. `config.js` içine kendi proje adresini ve *publishable* anahtarını yaz.
4. Depoyu Vercel'e bağla ya da yerelde `npx vercel dev` ile çalıştır.

Testler (Node 22 ve üstü): `npm test`

## Dosyalar

| Dosya | İşi |
| --- | --- |
| `plan.js` | Videoları günlere dağıtan hesap |
| `store.js` | Tarayıcı kaydı, hesap ve bulut eşitlemesi |
| `app.js`, `style.css` | Arayüz |
| `api/playlist.js` | Playlistteki videoları ve sürelerini getiren Vercel işlevi |
| `supabase/` | Veritabanı şeması ve kayıt işlevi |

## Bilinen sınırlar

- Videolar YouTube'un resmi olmayan bir ucundan okunur. YouTube bunu değiştirirse `api/playlist.js` resmi YouTube Data API'ye geçirilmelidir.
- Hesap açarken e-posta doğrulanmaz ve şifre sıfırlama yoktur. İkisi için Supabase projesine bir SMTP sunucusu bağlamak gerekir.
- Bu proje YouTube ile bağlantılı değildir.

## Lisans

[MIT](LICENSE)

Made by

<a href="https://lagari.tr"><img src="docs/lagari.png" width="234" alt="Lagari"></a>
