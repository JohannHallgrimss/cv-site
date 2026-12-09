import { useTranslation } from "../hooks/useTranslation";

export default function Footer() {
  const { t } = useTranslation();
  const base = import.meta.env.BASE_URL || "/";

  return (
    <footer className="footer">
      <div className="footer-left">
        <strong>Jóhann Hallgrímsson</strong>
        <a className="footer-phone" href="tel:+3546114748">611 4748</a>
        <a className="footer-email" href="mailto:joh@mi.is">joh@mi.is</a>
      </div>

      <div className="footer-links">
        <a href="https://www.linkedin.com/in/joihallgrims/" target="_blank" rel="noreferrer">LinkedIn</a>
        <a href={`${base}cv-is.pdf`} download>CV (IS)</a>
        <a href={`${base}cv-en.pdf`} download>CV (EN)</a>
      </div>
    </footer>
  );
}
