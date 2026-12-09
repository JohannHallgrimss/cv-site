import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import ts from 'typescript'

const escapeHtml = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')

async function loadTranslations() {
  const source = fs.readFileSync(new URL('./src/translations.ts', import.meta.url), 'utf8')
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2020,
      module: ts.ModuleKind.ES2020,
    },
  }).outputText
  const dataUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`
  return (await import(dataUrl)).translations
}

function renderStaticContent(translations) {
  const renderSections = (language) => {
    const t = translations[language]
    const summary = Array.isArray(t.home.summaryText)
      ? t.home.summaryText
      : [t.home.summaryText]

    return `
      <section>
        <h1>${escapeHtml(t.home.personalTitle)} — Jóhann Hallgrímsson</h1>
        ${summary.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join('')}
      </section>
      <section>
        <h2>${escapeHtml(t.knowledge.skillsTitle)}</h2>
        <p>${t.knowledge.skills.map(escapeHtml).join(', ')}</p>
      </section>
      <section>
        <h2>${escapeHtml(t.knowledge.educationTitle)}</h2>
        <ul>${t.knowledge.educationItems.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
      </section>
      <section>
        <h2>${escapeHtml(t.experience.title)}</h2>
        ${t.experience.roles.map((role) => `
          <article>
            <h3>${escapeHtml(role.heading)}</h3>
            <p>${escapeHtml(role.paragraph)}</p>
            ${role.bullets
              ? `<ul>${role.bullets.map((bullet) => `<li>${escapeHtml(bullet)}</li>`).join('')}</ul>`
              : ''}
          </article>
        `).join('')}
      </section>
    `
  }

  return `
    <main id="seo-content">
      ${renderSections('is')}
      <section lang="en">
        ${renderSections('en')}
      </section>
    </main>
  `
}

function staticSeoPlugin() {
  return {
    name: 'static-translations-seo',
    async transformIndexHtml(html) {
      const translations = await loadTranslations()
      const staticContent = renderStaticContent(translations)
      const person = {
        '@context': 'https://schema.org',
        '@type': 'Person',
        name: 'Jóhann Hallgrímsson',
        jobTitle: 'Senior Full-Stack .NET Developer',
        url: 'https://johannhallgrimss.github.io/cv-site/',
        image: 'https://johannhallgrimss.github.io/cv-site/profile.jpg',
        email: 'mailto:joh@mi.is',
        telephone: '+3546114748',
        sameAs: ['https://www.linkedin.com/in/joihallgrims/'],
        knowsAbout: translations.en.knowledge.skills,
      }

      return {
        html: html.replace(
          '<div id="root"></div>',
          `<div id="root">${staticContent}</div>`,
        ),
        tags: [
          {
            tag: 'script',
            attrs: { type: 'application/ld+json' },
            children: JSON.stringify(person).replaceAll('<', '\\u003c'),
            injectTo: 'head',
          },
        ],
      }
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), staticSeoPlugin()],
  // Use a production base for GH Pages, but '/' during dev so Vite HMR/ping works correctly
  base: mode === 'production' ? '/cv-site/' : '/',
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('react') || id.includes('react-dom')) return 'vendor.react';
            if (id.includes('framer-motion')) return 'vendor.motion';
            if (id.includes('@heroicons')) return 'vendor.icons';
            return 'vendor';
          }
        }
      }
    }
  }
}))