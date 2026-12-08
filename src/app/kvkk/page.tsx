import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { RotapiaLogo } from "@/components/brand/logo";
import { loadKvkkInfo } from "@/lib/kvkk";
import { TUR_ENABLED } from "@/lib/features";

// Herkese açık (giriş gerektirmez; middleware publicPaths). Firma bilgileri Ayarlar sayfasından gelir.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "KVKK Aydınlatma Metni · Rotapia",
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      <div className="space-y-2 text-sm leading-relaxed text-muted-foreground">{children}</div>
    </section>
  );
}

export default async function KvkkPage() {
  const info = await loadKvkkInfo();
  const firma = info.unvan ?? "Şirketimiz";

  return (
    <div className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto max-w-2xl space-y-8">
        <div className="flex items-center justify-between gap-4">
          <RotapiaLogo markClassName="h-8 w-8" textClassName="text-lg" />
          <Link href="/login" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Giriş ekranı
          </Link>
        </div>

        <article className="glass space-y-7 rounded-[22px] p-6 sm:p-10">
          <header className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">6698 sayılı KVKK md. 10</p>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Kullanıcılar için Aydınlatma Metni</h1>
            <p className="text-sm text-muted-foreground">
              Bu metin, {firma} tarafından Rotapia uygulamasını kullanan çalışanları ve tedarikçi portalı kullanıcılarını
              kişisel verilerinin işlenmesi hakkında bilgilendirmek için hazırlanmıştır.
            </p>
          </header>

          <Section title="Veri sorumlusu">
            <p>
              <span className="text-foreground">{firma}</span>
              {info.adres ? `, ${info.adres}` : ""}. Uygulama, veri işleyen sıfatıyla {info.hizmetSaglayici} tarafından
              sağlanmaktadır.
            </p>
          </Section>

          <Section title="Hangi verileri işliyoruz?">
            <p>
              Ad soyad, e-posta adresi, kullanıcı rolü, şifrenizin geri çözülemeyen özeti (şifrenin kendisi saklanmaz), giriş
              denemeleri, uygulamada yaptığınız işlemlerin kaydı (hangi kaydı ne zaman değiştirdiğiniz), IP adresi ve tarayıcı
              bilgisi.
            </p>
          </Section>

          <Section title="Hangi amaçla ve hangi hukuki sebeple?">
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                Hesabınızı açmak, giriş yapmanızı ve yetkinize uygun ekranları görmenizi sağlamak: sözleşmenin ifası ve meşru
                menfaat (KVKK md. 5/2-c, f).
              </li>
              <li>
                Hesap güvenliği, şifre sıfırlama, yetkisiz erişimin önlenmesi ve işlem geçmişinin tutulması: veri güvenliğine
                ilişkin hukuki yükümlülük ve meşru menfaat (md. 5/2-ç, f).
              </li>
              <li>
                Puantaj, hakediş ve fatura kayıtlarının doğruluğunu ve hesap verebilirliği sağlamak: hukuki yükümlülük ve
                meşru menfaat (md. 5/2-ç, f).
              </li>
            </ul>
          </Section>

          {TUR_ENABLED ? (
            <Section title="Tur müşterilerinin verileri">
              <p>
                Tur rezervasyonlarında müşterilerin ad soyadı, telefonu, biniş noktası, yolcu isimleri ve ödeme kayıtları;
                rezervasyonun yürütülmesi, tahsilatın takibi ve yolcu listesinin hazırlanması için işlenir: sözleşmenin ifası ve
                yolcu taşımacılığı mevzuatından doğan hukuki yükümlülük (md. 5/2-c, ç). Yolcu listesi yalnızca tur görevlilerine
                verilir; tur müşterileri rezervasyon sırasında ayrıca bilgilendirilir. T.C. kimlik numarası tutulmaz.
              </p>
            </Section>
          ) : null}

          <Section title="Kimlere aktarılır?">
            <p>
              Verileriniz uygulamayı sağlayan {info.hizmetSaglayici}&apos;na ve onun barındırma, veritabanı ve e-posta
              altyapısı için kullandığı hizmet sağlayıcılara (Vercel, Neon, Resend) aktarılır. Bu sağlayıcıların bir kısmı yurt
              dışındadır (Avrupa Birliği ve ABD); aktarım KVKK md. 9&apos;da öngörülen güvencelerle yapılır. Kanunen yetkili
              kurumlara talep halinde aktarılabilir.
            </p>
          </Section>

          <Section title="Nasıl topluyoruz?">
            <p>
              Hesabınız yöneticimiz tarafından açıldığında ve uygulamayı kullandığınızda, elektronik ortamda otomatik yollarla.
            </p>
          </Section>

          <Section title="Ne kadar saklıyoruz?">
            <p>
              Hesap bilgileriniz hesabınız açık olduğu sürece saklanır. İşlem kayıtları, ilgili hakediş ve muhasebe
              kayıtlarının yasal saklama süresi boyunca
              {info.saklamaYil ? ` (${info.saklamaYil} yıl)` : ""} saklanır; süre dolunca silinir veya anonim hale getirilir.
            </p>
          </Section>

          <Section title="Haklarınız">
            <p>
              KVKK md. 11 uyarınca; verilerinizin işlenip işlenmediğini öğrenme, bilgi talep etme, işleme amacını ve kimlere
              aktarıldığını öğrenme, eksik veya yanlışsa düzeltilmesini, şartları oluştuysa silinmesini isteme, otomatik analiz
              sonucu aleyhinize bir sonuca itiraz etme ve zarara uğradıysanız tazminat talep etme haklarına sahipsiniz.
            </p>
            <p>
              Başvurularınızı{" "}
              {info.basvuru ? (
                <span className="text-foreground">{info.basvuru}</span>
              ) : (
                "firma yöneticinize"
              )}{" "}
              iletebilirsiniz; başvurunuz en geç 30 gün içinde ücretsiz olarak yanıtlanır.
            </p>
          </Section>
        </article>
      </div>
    </div>
  );
}
