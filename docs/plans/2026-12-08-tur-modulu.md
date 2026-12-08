# Tur Modülü — 1. Aşama Planı

**Amaç:** `/turlar` önizlemesini gerçek, kayıt yapan bir modüle çevirmek. Firma turu açar, rezervasyon ve ödemeleri takip eder, tura araç/şoför atarken çakışma ve evrak uyarısı alır, seferden önce yolcu listesi PDF'ini basar, turun kârını görür.

**Kapsam dışı (sonraki aşamalar):** U-ETDS bildirimi, tur sitesiyle bağlantı, tedarikçi hakedişine tur kirası, kâr analizi sayfasına tur satırı, koltuk planı, WhatsApp hatırlatma, TC kimlik no.

---

## 1. Veri modeli (yeni tablolar; mevcut tablolarda kolon değişmez)

```
Tur
  id, organizationId (zorunlu)
  ad, baslangic (Date), bitis (Date?), sure ("Günübirlik", "1 Gece 2 Gün")
  kalkisYeri, kalkisSaati, kontenjan (Int), kisiBasiFiyat (Float)
  durum: TASLAK | SATISTA | DOLDU | TAMAMLANDI | IPTAL
  program (Json: [{ baslik, metin }]), dahil (String[]), haric (String[]), notlar
  createdAt, updatedAt
  @@index([organizationId, baslangic])

TurArac                       — bir tura birden çok araç atanabilir (kalabalık grup)
  id, turId → Tur (cascade), vehicleId → Vehicle, driverId? → Driver (varsayılan: aracın şoförü)
  kiraBedeli (String?, ŞİFRELİ — kiralık araçta tedarikçiye ödenecek tutar)
  @@unique([turId, vehicleId])

TurRezervasyon
  id, turId → Tur (cascade), turAracId? → TurArac (hangi otobüste; tek araçta otomatik)
  iletisimAd, telefon, kisiSayisi, tutar (Float; varsayılan kisi × fiyat, indirim için elle değişir)
  kalkisNoktasi?, notlar?, durum: AKTIF | IPTAL, createdAt
  yolcular → TurYolcu[]

TurYolcu                      — yolcu listesi PDF'i için kişi kişi isim
  id, rezervasyonId → TurRezervasyon (cascade), adSoyad, sira

TurOdeme
  id, rezervasyonId → TurRezervasyon (cascade)
  tip: ODEME | IADE, tutar (Float, pozitif), yontem: NAKIT | HAVALE | KART
  tarih, aciklama?, createdById → User

TurGider
  id, turId → Tur (cascade)
  kategori: YAKIT | OTOYOL | OTEL | REHBER | YEMEK | GIRIS | SOFOR | DIGER
  aciklama, tutar (Float), tarih
```

**Fiyat kuralı (karar gerekiyor, öneri):**
- Tur satış fiyatı, rezervasyon ve ödeme tutarları **düz sayı**: sitede herkese açık fiyatlar, toplama ve raporda sürekli kullanılıyor.
- **Araç kira bedeli şifreli** (`encrypt*` / `resolve*Price`): tedarikçiye ödenen fiyat. `ExtraWork.fiyat` ile aynı kural.
- Tur giderleri `VehicleExpense.tutar` gibi düz Float.

Tüm modeller `organizationId` (Tur) ya da Tur üzerinden dolaylı org bağlı. `org-access.ts`'e `findOrgTur()` eklenir.

Migration tek klasör: `2026MMDDHHMMSS_tur_modulu`. Yalnızca yeni tablo ekler, mevcut veriye dokunmaz.

## 2. Saf mantık (`src/lib/tur.ts`, Vitest testli)

Önizlemedeki `turOzet`, `seferliAraclar`, `bosAraclar` buraya taşınır ve genişletilir:

- `turOzet(tur)`: iptal rezervasyonları dışarıda bırakarak satılan koltuk, boş koltuk, doluluk, ciro; tahsilat (ödeme − iade), alacak; gider = giderler + şifresi çözülmüş araç kiraları; kâr.
- `rezervasyonDurumu(r)`: ÖDENDİ | KAPORA | BEKLİYOR | İPTAL (iade bekleyen dahil).
- `aracUygunluk({ arac, sofor, tur, digerTurlar, seferKayitlari, satilanKoltuk })` → uyarı listesi:
  - 🔴 **Başka tura atanmış**: tarih aralığı çakışıyor → atama engellenir.
  - 🔴 **Evrak bitiyor**: muayene, sigorta, koltuk sigortası, çalışma ruhsatı tur bitişinden önce bitiyor (`vehicle-docs.ts`).
  - 🔴 **Şoför belgesi geçersiz**: şoförün `Document.validTo` tarihi tur bitişinden önce (SRC, ehliyet vb.).
  - 🟡 **Serviste**: o gün puantajda seferi var ya da düzenli çalışıyor (mevcut `seferliAraclar`).
  - 🟡 **Kapasite yetmiyor**: `kisiSayisi` < tura atanmış yolcu sayısı.
  - Kırmızı uyarılar onay kutusu işaretlenmeden atamaya izin vermez; sarılar yalnızca bilgi.
- `yolcuListesi(tur)`: araç bazında gruplu, sıralı isim listesi; ismi girilmemiş koltukları "isim bekleniyor" olarak işaretler.

## 3. API (CLAUDE.md §8 kalıbı: `requireAuth`, `getOrgFilter`, Zod, `org-access`, `logAudit`)

| Uç | Yöntem | İş |
| --- | --- | --- |
| `/api/tours` | GET, POST | Liste (tarih/durum filtresi, özetlerle), yeni tur |
| `/api/tours/[id]` | GET, PATCH, DELETE | Detay; güncelle; sil (ödeme varsa silinmez, IPTAL yapılır) |
| `/api/tours/[id]/vehicles` | GET, POST | Aday araçlar + uygunluk uyarıları; araç ata |
| `/api/tours/[id]/vehicles/[aid]` | PATCH, DELETE | Şoför / kira bedeli değiştir; atamayı kaldır |
| `/api/tours/[id]/reservations` | POST | Rezervasyon + yolcu isimleri |
| `/api/tours/[id]/reservations/[rid]` | PATCH, DELETE | Güncelle; iptal (ödeme varsa silinmez) |
| `/api/tours/[id]/reservations/[rid]/payments` | POST, DELETE | Ödeme / iade ekle, hatalı kaydı sil |
| `/api/tours/[id]/expenses` | POST, PATCH, DELETE | Gider kalemleri |
| `/api/reports/tour-passengers?turId=` | GET | Yolcu listesi PDF'i (pdfmake, `fonts/` Roboto) |

- Zod şemaları: `src/lib/validations/tour.ts`, `index.ts`'ten dışa aktarılır.
- İşlem geçmişi: `AuditEntity`'ye `TOUR`, `TOUR_RESERVATION`, `TOUR_PAYMENT` eklenir. Kira bedeli değişikliği `encryptedPriceChange` ile.
- `TUR_ENABLED` kapalıysa tüm `/api/tours*` uçları 404 döner (diğer müşteri kurulumlarında görünmez).
- SUPPLIER rolü middleware ile zaten dışarıda. ADMIN / MANAGER / USER erişir. Kira bedelini yalnızca ADMIN görür (`fabrikaFiyati` kuralı gibi): öneri, karar gerekiyor.

## 4. Sayfalar (`"use client"`, `useQuery` / `useMutation`, shadcn, `PageHeader`, `TableSkeleton`, `EmptyState`, `AlertDialog`)

- **`/turlar`**: Yaklaşan / geçmiş sekmeleri; kartlarda doluluk çubuğu, tahsilat ve alacak; üstte toplam (bu ay satılan koltuk, alacak). Önizleme sayfasının görünümü korunur, veri gerçek olur.
- **`/turlar/yeni`**, **`/turlar/[id]/duzenle`**: Tur formu (program günleri ekle/sil, dahil/hariç satır satır).
- **`/turlar/[id]`** sekmeler:
  1. **Yolcular ve ödemeler**: Rezervasyon tablosu (durum rozeti, ödenen/kalan), satır açılınca yolcu isimleri ve ödeme geçmişi. "Ödeme al" ve "İade" pencereleri. Tek tıkla telefonu arama.
  2. **Araç ve şoför**: Atanmış araçlar + "Araç ekle" penceresi. Adaylar uygunluğa göre sıralı (özmal önce); her adayın yanında kırmızı/sarı uyarılar.
  3. **Giderler ve kâr**: Gider tablosu, araç kiraları otomatik satır, özet kartları (ciro, tahsilat, alacak, gider, kâr).
  4. **Yolcu listesi**: Araç bazında önizleme + "PDF indir".
- Menü: Sidebar'daki "Turlar" girişi aynı kalır (bayrağa bağlı).

## 5. KVKK

- Yolcu adı ve telefonu kişisel veri. `/kvkk` aydınlatma metnine "tur rezervasyonu" amacı eklenir.
- Tamamlanan turların yolcu verisi, ayarlardaki `kvkk.saklamaYil` süresi dolunca anonimleştirilir. Bu aşamada yalnızca alan ve not; otomatik iş 2. aşamada.
- TC kimlik no bu aşamada **tutulmaz**. U-ETDS aşamasında şifreli eklenir.

## 6. Çalışma düzeni ve doğrulama

1. Dal: `demtur`'dan `feat/tur-modulu`. Önizleme ve marka ayarları bu dalda.
2. Geliştirme **yerel geçici veritabanında** (`prisma dev`, Docker gerekmez). Canlı veya demo veritabanına dokunulmaz.
3. Her adımda: `npm run typecheck`, `npm test`, `npm run lint`. Sonda `next build` ve tarayıcıda uçtan uca deneme: tur aç, rezervasyon, ödeme ve iade, araç ata, çakışma ve evrak uyarısı, PDF.
4. Bitince sana sunarım. Migration içerdiği için `demtur` (demo kurulum) ve `main`'e almadan önce **ayrı ayrı onay** isterim.

### Sıralama (her biri ayrı commit)
1. Şema + migration + `findOrgTur` + `src/lib/tur.ts` ve testleri
2. Tur CRUD API + liste ve form sayfaları
3. Rezervasyon, yolcu ve ödeme API + "Yolcular ve ödemeler" sekmesi
4. Araç ataması + uygunluk kontrolü + "Araç ve şoför" sekmesi
5. Giderler + kâr sekmesi
6. Yolcu listesi PDF'i
7. İşlem geçmişi, KVKK metni, önizleme kodunun temizlenmesi, son doğrulama

## 7. Senin kararın gereken noktalar

1. **Fiyat şifreleme**: satış fiyatı ve tahsilat düz, araç kira bedeli şifreli. Uygun mu?
2. **Kira bedelini kim görür**: yalnızca ADMIN mi, yoksa herkes mi?
3. **Yolcu isimleri**: rezervasyonda her kişinin adı zorunlu mu, yoksa sonradan girilebilir mi? Öneri: sonradan girilebilir, PDF'te eksikler işaretlenir.
4. **Ödeme yöntemleri**: Nakit / Havale / Kart yeterli mi?
