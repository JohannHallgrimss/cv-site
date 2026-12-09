import LazyMotion from "../components/LazyMotion";
import type { Translations } from "../translations";

type HomeProps = {
  t: Translations["home"];
};

export default function Home({ t }: HomeProps) {
  const base = import.meta.env.BASE_URL || "/";
  const summaryParagraphs = Array.isArray(t.summaryText)
    ? t.summaryText
    : [t.summaryText];

  return (
    <LazyMotion
      className="card home-card"
      initial={{ opacity: 0, y: 40 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <div className="home-hero">
        <div className="home-profile-column">
          <img
            src={`${base}profile.jpg`}
            width={200}
            height={200}
            loading="eager"
            alt="Jóhann Hallgrímsson"
            className="profile"
          />
        </div>
        <div className="home-introduction">
          <p className="home-eyebrow">Senior .NET &amp; AI Developer</p>
          <h1>Jóhann Hallgrímsson</h1>

          <div className="home-contact-links">
            <a href="tel:+3546114748" aria-label="Call Jóhann Hallgrímsson">
              <span>{t.phone}</span>
            </a>
            <a href="mailto:joh@mi.is" aria-label="Email Jóhann Hallgrímsson">
              <span>{t.email}</span>
            </a>
          </div>

          <div className="home-actions">
            <a className="primary-action" href="cv-is.pdf" download>
              {t.downloadCvIs}
            </a>
            <a className="secondary-action" href="cv-en.pdf" download>
              {t.downloadCvEn}
            </a>
            <a
              href="https://www.linkedin.com/in/joihallgrims/"
              target="_blank"
              rel="noopener noreferrer"
              className="linkedin-btn"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4.98 3.5C4.98 4.88 3.86 6 2.48 6S0 4.88 0 3.5 1.12 1 2.48 1s2.5 1.12 2.5 2.5zM.22 8.5h4.52V24H.22V8.5zM8.5 8.5h4.33v2.11h.06c.6-1.13 2.06-2.32 4.24-2.32 4.53 0 5.37 2.98 5.37 6.86V24h-4.52v-7.9c0-1.88-.03-4.3-2.62-4.3-2.62 0-3.02 2.05-3.02 4.16V24H8.5V8.5z" />
              </svg>
              <span>{t.linkedIn}</span>
            </a>
          </div>
        </div>
      </div>

      <section className="home-summary">
        <h2>{t.summaryTitle}</h2>
        {summaryParagraphs.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </section>
    </LazyMotion>
  );
}
