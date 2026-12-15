// 2.18.0 (Review WS-10): der Server nennt bei einem Gerät, das beim Schalten versagt, nur eine Kennung ("timeout", Übersetzungsschlüssel, Art), nie
// den Text des Geräts. Das Panel macht daraus einen verständlichen Satz, nie die rohe Kennung allein. Je Sprache.
import { check, done, launch, open } from "../lib.mjs";

const TEXT = {
  de: { timeout: "Ein Gerät hat nicht rechtzeitig geantwortet.", failed: "Ein Gerät hat einen Fehler gemeldet (RuntimeError)." },
  en: { timeout: "A device did not answer in time.", failed: "A device reported an error (RuntimeError)." },
};
const browser = await launch();
for (const lang of ["de", "en"]) {
  const s = await open(browser, { lang });
  await s.waitFor("return !!r.host._system()", 15000);
  const got = await s.ev(`const h = r.host, sys = h._system();
    return { timeout: h._armError(sys, "home", { code: "failed", message: "timeout" }), failed: h._armError(sys, "home", { code: "failed", message: "RuntimeError" }) }`);
  check(`${lang}: Zeitüberschreitung eines Geräts beim Scharfschalten als Satz`, got.timeout === TEXT[lang].timeout, got.timeout);
  check(`${lang}: Fehler eines Geräts beim Scharfschalten als Satz mit der Art`, got.failed === TEXT[lang].failed, got.failed);
  check(`${lang}: keine Fehler der Seite`, s.errors.length === 0, s.errors.join(" | "));
  await s.ctx.close();
}
await browser.close();
done();
