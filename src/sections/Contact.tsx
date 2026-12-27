import { useState } from 'react';
import { contact, site } from '../data.ts';
import { asset, useRoute } from '../lib/router.tsx';

const handle = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
/** Takes the large line while there is no mail address. */
const profile = contact.email ? '' : contact.linkedin || contact.github;

export function Contact() {
  const { lang, t } = useRoute();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(contact.email);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      location.href = `mailto:${contact.email}`;
    }
  };
  return (
    <section id="contact" data-living="contact" className="contact wrap section" aria-labelledby="contact-title">
      <h2 id="contact-title">{t.contactTitle}<i className="period" /></h2>
      <p className="contact-intro">{t.contactIntro}</p>
      {contact.email && (
        <div className="contact-lead">
          <a href={`mailto:${contact.email}`} dir="ltr">{contact.email.split('@')[0]}<wbr />@{contact.email.split('@')[1]}</a>
          <button type="button" className="btn btn-line" onClick={copy}>
            <span aria-live="polite">{copied ? t.copied : t.copy}</span>
          </button>
        </div>
      )}
      {profile && (
        <p className="contact-lead">
          <a href={profile} target="_blank" rel="me noopener" dir="ltr">{handle(profile).split('/')[0]}/<wbr />{handle(profile).split('/').slice(1).join('/')}</a>
        </p>
      )}
      <ul className="contact-links">
        {contact.github && contact.github !== profile && (
          <li>
            <span>GitHub</span>
            <a className="link" href={contact.github} target="_blank" rel="me noopener" dir="ltr">{handle(contact.github)}</a>
          </li>
        )}
        {contact.linkedin && contact.linkedin !== profile && (
          <li>
            <span>LinkedIn</span>
            <a className="link" href={contact.linkedin} target="_blank" rel="me noopener" dir="ltr">{handle(contact.linkedin)}</a>
          </li>
        )}
        <li>
          <span>{t.cvNote}</span>
          <a className="link" href={asset(site.cv[lang])} download>{t.downloadCv}</a>
        </li>
      </ul>
    </section>
  );
}
