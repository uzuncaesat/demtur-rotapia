// Testler ASLA gerçek veritabanına bağlanmamalı (yerel .env canlı DB'yi gösterebilir).
// Prisma .env'i yalnızca değişken tanımlı değilse okur; burada kapalı bir porta yönlendiriyoruz,
// böylece yanlışlıkla yapılan bir sorgu canlıya gitmek yerine hemen hata verir.
process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:1/test-db-engelli";
process.env.DIRECT_DATABASE_URL = process.env.DATABASE_URL;

// Testlere özel sabit fiyat şifreleme anahtarı (gerçek anahtarla ilgisi yok)
process.env.PRICE_ENCRYPTION_KEY = "0f1e2d3c4b5a69788796a5b4c3d2e1f00f1e2d3c4b5a69788796a5b4c3d2e1f0";
