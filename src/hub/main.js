import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/700.css';
import './style.css';
import { site } from '../site.js';
import { works } from '../works.js';
import { createBackground } from './background.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const pad = (n) => String(n).padStart(2, '0');
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const ARROW = `<svg class="work-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>`;

// 站点文案
document.title = site.name;
$$('[data-site-name]').forEach((el) => (el.textContent = site.name));
$$('[data-site-tagline]').forEach((el) => (el.textContent = site.tagline));
$$('[data-site-about]').forEach((el) => (el.textContent = site.about));
$$('[data-year]').forEach((el) => (el.textContent = new Date().getFullYear()));
$$('[data-work-count]').forEach((el) => (el.textContent = pad(works.length)));

// 标题逐字入场
const h1 = $('.hero-title');
h1.setAttribute('aria-label', site.name);
h1.innerHTML = [...site.name]
  .map((ch, i) => `<span class="ch" style="--i:${i}" aria-hidden="true">${ch === ' ' ? '&nbsp;' : esc(ch)}</span>`)
  .join('');

// 作品列表
$('#work-list').innerHTML = works
  .map(
    (w, i) => `
  <li class="work" style="--accent:${esc(w.accent)}">
    <a class="work-link" href="works/${esc(w.slug)}/" data-index="${i}">
      <span class="work-num">${pad(i + 1)}</span>
      <span class="work-title"><span class="en">${esc(w.title)}</span><span class="zh">${esc(w.titleZh || '')}</span></span>
      <span class="work-desc">${esc(w.description)}</span>
      <span class="work-tech">${w.tech.map(esc).join(' · ')}</span>
      <span class="work-year">${esc(w.year)}</span>
      ${ARROW}
      ${w.cover ? `<img class="work-thumb" src="${esc(w.cover)}" alt="${esc(w.title)} 预览" loading="lazy" />` : ''}
    </a>
  </li>`
  )
  .join('');

// 关于链接
$('#about-links').innerHTML = site.links
  .map((l) => `<li><a href="${esc(l.href)}" target="_blank" rel="noopener">${esc(l.label)}</a></li>`)
  .join('');

// 背景
const bg = createBackground($('#bg'));

// 悬停预览：图片跟随鼠标，背景染上作品主题色
const preview = $('#preview');
const previewImg = $('img', preview);
const pos = { x: 0, y: 0 };
const cur = { x: 0, y: 0 };
let visible = false;

$$('.work-link').forEach((link) => {
  const w = works[+link.dataset.index];
  link.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'mouse') return;
    bg.setTint(w.accent);
    if (w.cover) {
      previewImg.src = w.cover;
      if (!visible) {
        cur.x = pos.x = e.clientX;
        cur.y = pos.y = e.clientY;
      }
      preview.classList.add('is-on');
      visible = true;
    }
  });
  link.addEventListener('pointerleave', () => {
    bg.resetTint();
    preview.classList.remove('is-on');
    visible = false;
  });
  link.addEventListener('focus', () => bg.setTint(w.accent));
  link.addEventListener('blur', () => bg.resetTint());
});

addEventListener(
  'pointermove',
  (e) => {
    pos.x = e.clientX;
    pos.y = e.clientY;
  },
  { passive: true }
);

const follow = () => {
  cur.x += (pos.x - cur.x) * 0.16;
  cur.y += (pos.y - cur.y) * 0.16;
  const tilt = Math.max(-6, Math.min(6, (pos.x - cur.x) * 0.08));
  preview.style.transform = `translate3d(${cur.x + 28}px, ${cur.y - 110}px, 0) rotate(${tilt}deg)`;
  requestAnimationFrame(follow);
};
requestAnimationFrame(follow);
