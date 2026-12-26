/* Portfolio behaviour. No libraries.
   1  Page index     reads the marked passages ([data-p]) into a searchable list
   2  Ask            scores the passages against a question and quotes the best ones
   3  Trace          draws every word as a line; matching words stand up
   4  Travel         takes the visitor to a source and highlights it
   5  Skills         finds where each skill is used on the page
   6  Queue          SwasthyaQueue's priority formula, running
   7  X-ray, wait    25,000 dots, and the 0.85 s delay
   8  Header         theme, menu, current section
*/
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

  /** Small DOM builder. Text always goes in as text, never as markup. */
  const el = (tag, props = {}, ...kids) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key in node) node[key] = value; else node.setAttribute(key, value);
    }
    node.append(...kids);
    return node;
  };

  /* ------------------------------------------------------------------ 1. PAGE INDEX */

  const STOP = new Set(('a an and any anything are as at be been by can could did do does for from give got had has have he her his how i in is it its ' +
    'know known me mohd more much my of on or our please rizwan say show tell that the their them they this those to us use used using was we were ' +
    'what when where which who why will with would you your about ever build building builds built make made create created done period good').split(' '));

  /* Common words that should not outrank the real subject of a question. */
  const SOFT = new Set('experience developer development engineer software data system app application applications project expert knowledge'.split(' '));
  /* Words with a second meaning on this page ("open to work"), so only their aliases count. */
  const ALIAS_ONLY = new Set('work working works now current currently live based call number reach lead led projects skills'.split(' '));
  const PHRASES = [[/machine learning|deep learning/g, 'ml'], [/computer vision|object detection/g, 'vision'], [/tech(nology)? stack/g, 'skills'], [/real[- ]time/g, 'realtime']];

  /* Plain words people type, mapped to the words the page uses. */
  const ALIAS = {
    ai: ['llm', 'rag'], rag: ['retrieval', 'augmented'], ml: ['yolo', 'model', 'pytorch'], k8s: ['kubernetes'], postgres: ['postgresql'], js: ['javascript'], ts: ['typescript'],
    db: ['postgresql', 'mysql', 'redis', 'neo4j'], database: ['postgresql', 'mysql', 'redis', 'neo4j'], databases: ['postgresql', 'mysql', 'redis', 'neo4j'],
    cloud: ['aws', 'deployed'], devops: ['docker', 'aws', 'actions'], ci: ['actions'], cd: ['actions'], pipeline: ['etl'],
    frontend: ['angular'], backend: ['spring', 'django', 'fastapi'], fullstack: ['full', 'stack'],
    fast: ['0.85', 'replying'], speed: ['0.85', 'replying'], latency: ['0.85', 'replying'], quick: ['0.85', 'replying'], slow: ['0.85'],
    users: ['500'], people: ['500', 'users'], scale: ['500', 'users'], images: ['25000'], dataset: ['25000', 'images'],
    hire: ['roles', 'hybrid'], hiring: ['roles', 'hybrid'], available: ['roles', 'hybrid'], availability: ['roles', 'hybrid'], notice: ['roles', 'hybrid'], join: ['roles', 'hybrid'], relocate: ['india', 'gulf'], relocation: ['india', 'gulf'],
    location: ['delhi'], located: ['delhi'], live: ['delhi'], based: ['delhi'], city: ['delhi'], onsite: ['hybrid'], office: ['hybrid', 'remote'],
    contact: ['email', 'phone'], reach: ['email', 'phone'], call: ['phone'], number: ['phone'], mobile: ['phone'], mail: ['email'],
    college: ['b', 'tech', 'university'], degree: ['b', 'tech'], study: ['b', 'tech', 'university'], studied: ['b', 'tech', 'university'], education: ['b', 'tech', 'university'], graduate: ['b', 'tech'],
    marks: ['cgpa'], grades: ['cgpa'], gpa: ['cgpa'], award: ['gold', 'medal'], awards: ['gold', 'medal'], achievements: ['gold', 'medal', 'rank'],
    leadership: ['founder'], lead: ['founder'], led: ['founder'], club: ['coding'],
    job: ['present', 'engineer'], current: ['present'], currently: ['present'], now: ['present'], work: ['present'], working: ['present'], works: ['present'], hcl: ['hcltech'], projects: ['triage', 'dental', 'etl'], skills: ['spring', 'langchain', 'postgresql'], realtime: ['real', 'time'],
    company: ['labs', 'hcltech'], companies: ['labs', 'hcltech'], employer: ['labs', 'hcltech'],
    security: ['jwt', 'security'], auth: ['jwt', 'security'], login: ['jwt'], testing: ['junit', 'mockito'], tests: ['junit', 'mockito'],
    vision: ['yolo', 'ocr'], scan: ['ocr', 'id'], scanning: ['ocr', 'id'], teeth: ['dental'], tooth: ['dental'], dentist: ['dental'],
    chatbot: ['chatbots', 'llm'], agent: ['agents'], hospital: ['hospital', 'healthcare'], health: ['healthcare', 'medical'], medical: ['medical', 'healthcare'],
    speech: ['speech', 'voice'], voice: ['voice', 'speech'], finetune: ['fine', 'tuned'], finetuning: ['fine', 'tuned']
  };

  const words = text => (text.toLowerCase().replace(/(\d),(?=\d{3})/g, '$1').match(/[a-z0-9]+(?:\.\d+)*/g) || []);
  const stem = word => {
    if (/\d/.test(word)) return word;
    for (let again = true; again;) {
      again = false;
      for (const end of ['ations', 'ation', 'ments', 'ment', 'ings', 'ing', 'ers', 'er', 'ies', 'ed', 'es', 's', 'e', 'y']) {
        if (word.length - end.length >= 3 && word.endsWith(end)) { word = word.slice(0, -end.length); again = true; break; }
      }
    }
    return word;
  };

  const WEIGHT = { text: 1, head: .9, stat: .7, chips: .55, skill: .4 };

  const passages = $$('[data-p]').map((node, id) => {
    const kind = node.dataset.p || 'text';
    const list = kind === 'chips' || kind === 'skill';
    const text = (list || kind === 'head' ? [...node.children].map(c => c.textContent.trim()).join(' · ') : node.textContent).replace(/\s+/g, ' ').trim();
    const section = node.closest('[data-sec]').dataset.sec;
    const source = node.closest('[data-src]')?.dataset.src || '';
    const tokens = words(text).map(stem);
    return { id, node, kind, text, section, source, tokens, context: new Set(words(source).map(stem)) };
  });

  const N = passages.length;
  const avgLen = passages.reduce((sum, p) => sum + p.tokens.length, 0) / N;
  const seenIn = new Map();
  for (const p of passages) for (const t of new Set(p.tokens)) seenIn.set(t, (seenIn.get(t) || 0) + 1);
  const rarity = t => Math.log(1 + (N - (seenIn.get(t) || 0) + .5) / ((seenIn.get(t) || 0) + .5));

  /* ------------------------------------------------------------------ 2. ASK */

  /** BM25 over the passages. Returns the best three, and which words matched. */
  function search(question) {
    const plain = PHRASES.reduce((text, [from, to]) => text.replace(from, to), question.toLowerCase());
    const asked = [...new Set(words(plain))].filter(w => !STOP.has(w));
    const groups = asked.map(w => {
      const terms = new Map(ALIAS_ONLY.has(w) ? [] : [[stem(w), SOFT.has(w) ? .35 : 1]]);
      for (const a of ALIAS[w] || []) if (!terms.has(stem(a))) terms.set(stem(a), .8);
      return terms;
    });
    const hits = new Set();
    const scored = passages.map(p => {
      let score = 0, matched = 0;
      for (const terms of groups) {
        const found = [];
        for (const [t, w] of terms) {
          const tf = p.tokens.filter(x => x === t).length;
          if (tf) {
            hits.add(t);
            found.push(w * rarity(t) * (tf * 2.2) / (tf + 1.2 * (.4 + .6 * p.tokens.length / avgLen)));
          } else if (p.context.has(t)) found.push(w * 1.1);
        }
        /* The strongest word counts in full, its synonyms add a little. */
        if (found.length) { const best = Math.max(...found); score += best + .35 * (found.reduce((a, b) => a + b) - best); matched++; }
      }
      return { p, score: score * (WEIGHT[p.kind] || 1) * Math.sqrt(matched / (groups.length || 1)) };
    }).sort((a, b) => b.score - a.score);

    const top = [], perSource = new Map();
    for (const s of scored) {
      if (top.length === 3 || s.score <= 0 || s.score < scored[0].score * .38) break;
      /* The same line can appear twice (a stat and its source). Quote it once. */
      const place = s.p.section + s.p.source;
      if ((perSource.get(place) || 0) >= 2) continue;
      if (s.p.kind !== 'text' && s.p.kind !== 'head' && perSource.has(place)) continue;
      perSource.set(place, (perSource.get(place) || 0) + 1);
      top.push(s.p);
    }
    return { top, hits, scores: new Map(scored.map(s => [s.p.id, s.score])) };
  }

  /** Text with the matching words wrapped in <mark>. */
  function marked(text, isHit) {
    const out = document.createDocumentFragment();
    for (const part of text.split(/(\s+)/)) {
      out.append(part.trim() && isHit(part) ? el('mark', {}, part) : part);
    }
    return out;
  }
  const hitTest = hits => word => words(word).some(w => hits.has(stem(w)));
  const placeName = p => p.source ? `${p.section}: ${p.source}` : p.section;

  const ask = { form: $('#ask'), input: $('#q'), box: $('#answers'), list: $('#cites'), status: $('#answers-status'), copy: $('#answers-copy') };
  let answer = null;

  function linkTo(question) {
    const url = new URL(location.href);
    question ? url.searchParams.set('q', question) : url.searchParams.delete('q');
    url.hash = '';
    return url.href;
  }
  function setUrl(question) {
    try { history.replaceState(null, '', linkTo(question)); } catch (e) { /* file:// */ }
  }

  function runAsk(question) {
    question = question.trim();
    if (!question) { ask.input.focus(); return; }
    clearAnswer(false);
    ask.input.value = question;
    const found = search(question);
    answer = { question, ...found, at: -1 };
    setUrl(question);

    const isHit = hitTest(found.hits);
    ask.list.replaceChildren(...found.top.map((p, i) => el('li', {},
      el('p', {}, marked(p.text, isHit)),
      el('button', { type: 'button', className: 'go', onclick: () => travel(i) }, el('i', { className: 'num' }, String(i + 1)), el('span', {}, placeName(p)))
    )));
    if (found.top.length) {
      ask.status.textContent = found.top.length === 1 ? 'One line on this page answers that' : `${found.top.length} lines on this page answer that`;
    } else {
      ask.status.textContent = 'This page doesn’t cover that';
      const mail = `mailto:mr659612@gmail.com?subject=${encodeURIComponent('A question from your portfolio')}&body=${encodeURIComponent(question)}`;
      ask.list.append(el('li', { className: 'ask-me' },
        el('p', {}, 'It only quotes what is written here, so it won’t guess. You can ask me directly.'),
        el('div', {},
          el('a', { className: 'btn btn-light', href: mail }, 'Email this question'),
          el('a', { className: 'btn btn-ghost', href: `https://wa.me/919616675591?text=${encodeURIComponent('Hi Rizwan, ' + question)}`, target: '_blank', rel: 'noopener' }, 'Ask on WhatsApp'),
          el('a', { className: 'btn btn-ghost', href: 'Resume_Rizwan.pdf', download: '' }, 'Download résumé'))));
    }
    ask.copy.hidden = !found.top.length;
    ask.box.hidden = false;
    trace.answer(answer);
    dock.draw();
    if (innerWidth < 680) $('#monitor').scrollIntoView({ block: 'start', behavior: calm.matches ? 'auto' : 'smooth' });
  }

  function clearAnswer(resetInput = true) {
    $$('.cited').forEach(n => n.classList.remove('cited'));
    stepper.box.hidden = true;
    ask.box.hidden = true;
    answer = null;
    if (resetInput) { ask.input.value = ''; setUrl(''); trace.rest(); dock.draw(); }
  }

  ask.form.addEventListener('submit', e => {
    e.preventDefault();
    runAsk(ask.input.value || ask.input.placeholder);
    if (matchMedia('(pointer: coarse)').matches) ask.input.blur();
  });
  /* The address keeps ?q= only while the box still holds that question, so a refresh never brings back a deleted one. */
  ask.input.addEventListener('input', () => {
    if (!answer) return;
    const text = ask.input.value.trim();
    if (!text) clearAnswer(); else setUrl(text === answer.question ? text : '');
  });
  $('#ask-chips').addEventListener('click', e => { const chip = e.target.closest('.chip'); if (chip) runAsk(chip.textContent); });
  $('#answers-clear').addEventListener('click', () => { clearAnswer(); ask.input.focus(); });
  ask.copy.addEventListener('click', async () => {
    let done = false;
    try { await navigator.clipboard.writeText(linkTo(answer.question)); done = true; } catch (e) { /* blocked */ }
    ask.copy.textContent = done ? 'Link copied' : 'Copy the link from the address bar';
    setTimeout(() => { ask.copy.textContent = 'Copy link to this answer'; }, 2200);
  });

  /* ------------------------------------------------------------------ 3. TRACE */

  /* One entry per word, laid out in reading order and wrapped into rows like text. */
  const marks = [];
  const heads = [];
  let slots = 0;
  passages.forEach((p, i) => {
    const prev = passages[i - 1];
    if (!prev || prev.section !== p.section) { slots += prev ? 7 : 0; heads.push({ name: p.section, slot: slots }); }
    else slots += prev.source !== p.source ? 4 : 2;
    p.from = marks.length;
    for (const word of p.text.split(/\s+/)) {
      if (!/[\p{L}\p{N}]/u.test(word)) continue;
      const size = clamp(word.replace(/[^\p{L}\p{N}]/gu, '').length, 1, 14);
      marks.push({ word, p, slot: slots++, rest: .1 + .8 * size / 14, now: 0, want: 0, speed: 0, hit: false, wake: 0 });
    }
    p.to = marks.length - 1;
  });

  const trace = (() => {
    const canvas = $('#waves'), note = $('#waves-note'), g = canvas.getContext('2d');
    const idleNote = 'Each line is one word of my work history, projects and skills. Ask a question and the words that answer it stand up.';
    let width = 0, rows = 1, perRow = 1, pitch = 4, rowH = 46, gap = 20, colours = {}, frame = 0, last = 0, pointer = null, hot = null;

    const x = m => (m.slot % perRow) * pitch + pitch / 2;
    const base = m => (Math.floor(m.slot / perRow) + 1) * (rowH + gap) - 4;

    function layout() {
      width = canvas.clientWidth;
      if (!width) return;
      const small = width < 560;
      rowH = small ? 23 : 44; gap = small ? 17 : 22;
      rows = Math.ceil(slots * (small ? 2.7 : 3.5) / width);
      perRow = Math.ceil(slots / rows);
      pitch = width / perRow;
      const height = rows * (rowH + gap) + 4, ratio = Math.min(devicePixelRatio || 1, 2.5);
      canvas.style.height = height + 'px';
      canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      colours = { wave: css('--panel-wave'), soft: css('--panel-soft'), mark: css('--mark'), on: css('--on-mark') };
      draw();
    }

    function draw() {
      g.clearRect(0, 0, width, rows * (rowH + gap) + 4);
      const w = Math.max(1, pitch * .52), asked = Boolean(answer);
      g.font = `500 ${width < 560 ? 12 : 13}px ${css('--font')}`;
      g.textBaseline = 'alphabetic';
      g.fillStyle = colours.soft;
      let edge = -1, edgeRow = -1;
      for (const h of heads) {
        const row = Math.floor(h.slot / perRow), size = g.measureText(h.name).width;
        const left = Math.min((h.slot % perRow) * pitch, width - size);
        if (row === edgeRow && left < edge + 10) continue;
        g.fillText(h.name, left, row * (rowH + gap) + 12);
        edge = left + size; edgeRow = row;
      }
      for (const m of marks) {
        const near = pointer && Math.abs(base(m) - pointer.base) < 1 ? Math.exp(-(((x(m) - pointer.x) / 26) ** 2)) : 0;
        const h = Math.max(1.5, clamp(m.now + near * .3, 0, 1) * rowH);
        g.fillStyle = m.hit || m === hot ? colours.mark : colours.wave;
        g.globalAlpha = m.hit || m === hot ? 1 : asked ? .5 : .8;
        g.fillRect(x(m) - w / 2, base(m) - h, w, h);
      }
      g.globalAlpha = 1;
      if (!asked) return;
      /* Number the quoted passages, matching the cards below. */
      answer.top.forEach((p, i) => {
        const peak = marks.slice(p.from, p.to + 1).reduce((a, b) => (b.now > a.now ? b : a));
        const py = base(peak) - Math.max(peak.now * rowH, 6) - 9, px = clamp(x(peak), 10, width - 10);
        g.fillStyle = colours.mark;
        g.beginPath(); g.arc(px, Math.max(py, 10), 10, 0, 7); g.fill();
        g.fillStyle = colours.on; g.font = `700 13px ${css('--font')}`; g.textAlign = 'center';
        g.fillText(String(i + 1), px, Math.max(py, 10) + 4.5);
        g.textAlign = 'left';
      });
    }

    /* Each line is a small spring. It wakes in reading order, so changes sweep across the page. */
    function tick(t) {
      const dt = Math.min((t - last) / 1000 || .016, .032); last = t;
      let moving = false;
      for (const m of marks) {
        if (t < m.wake) { moving = true; continue; }
        m.speed += ((m.want - m.now) * 190 - m.speed * 19) * dt;
        m.now += m.speed * dt;
        if (Math.abs(m.want - m.now) > .003 || Math.abs(m.speed) > .01) moving = true; else { m.now = m.want; m.speed = 0; }
      }
      draw();
      frame = moving ? requestAnimationFrame(tick) : 0;
    }
    function go(sweep) {
      if (calm.matches || document.hidden) {
        for (const m of marks) { m.now = m.want; m.speed = 0; }
        draw(); return;
      }
      const t = performance.now();
      for (const m of marks) m.wake = t + sweep * m.slot / slots;
      if (!frame) { last = t; frame = requestAnimationFrame(tick); }
    }

    function rest(sweep = 420) {
      for (const m of marks) { m.want = m.rest; m.hit = false; }
      note.textContent = idleNote;
      go(sweep);
    }
    function show(found) {
      const isHit = hitTest(found.hits), best = Math.max(...found.scores.values(), .001), picked = new Set(found.top);
      for (const p of passages) {
        const strength = found.scores.get(p.id) / best, line = marks.slice(p.from, p.to + 1);
        const spikes = line.filter(m => isHit(m.word));
        for (const m of line) {
          m.hit = strength > 0 && spikes.includes(m);
          /* Words near a match lift a little, which gives each answer its heartbeat shape. */
          const lift = Math.max(0, ...spikes.map(s => Math.exp(-(((s.slot - m.slot) / 3) ** 2))));
          m.want = m.hit ? (picked.has(p) ? .86 : .32 + .3 * strength) : .04 + m.rest * .12 + .36 * strength * lift;
        }
        if (picked.has(p) && !spikes.length) for (const m of line) { m.want = .5; m.hit = true; }
      }
      note.textContent = found.top.length ? 'The tallest yellow lines are the words that matched. The numbers match the quotes below.' : idleNote;
      go(420);
    }

    function pick(e) {
      const box = canvas.getBoundingClientRect(), px = e.clientX - box.left, py = e.clientY - box.top;
      const row = clamp(Math.floor(py / (rowH + gap)), 0, rows - 1);
      let best = null, dist = 40;
      for (const m of marks) {
        if (Math.floor(m.slot / perRow) !== row) continue;
        const d = Math.abs(x(m) - px);
        if (d < dist) { dist = d; best = m; }
      }
      pointer = { x: px, base: (row + 1) * (rowH + gap) - 4 };
      return best;
    }
    canvas.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      hot = pick(e);
      if (hot) {
        const line = marks.slice(hot.p.from, hot.p.to + 1), at = line.indexOf(hot);
        /* Start the preview near the word, so it is always inside the two visible lines. */
        const start = Math.max(0, at - 9), before = line.slice(start, at).map(m => m.word).join(' '), after = line.slice(at + 1).map(m => m.word).join(' ');
        note.replaceChildren((start ? '… ' : '') + before + (before ? ' ' : ''), el('mark', {}, hot.word), after ? ' ' + after : '');
      }
      if (!frame) requestAnimationFrame(draw);
    });
    canvas.addEventListener('pointerleave', () => { pointer = hot = null; note.textContent = idleNote; if (!frame) requestAnimationFrame(draw); });
    canvas.addEventListener('click', e => { const m = pick(e); pointer = null; if (m) goTo(m.p); });

    new ResizeObserver(() => { if (canvas.clientWidth !== width) layout(); }).observe(canvas);
    document.fonts?.ready.then(() => draw());
    return { layout, rest, answer: show };
  })();

  /* The same trace folded into the header line. */
  const dock = (() => {
    const canvas = $('#dock'), g = canvas.getContext('2d'), inView = new Set();
    let queued = false;
    function paint() {
      queued = false;
      const w = canvas.clientWidth, h = canvas.clientHeight, ratio = Math.min(devicePixelRatio || 1, 2.5);
      if (!w) return;
      if (canvas.width !== Math.round(w * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      g.clearRect(0, 0, w, h);
      const ink = css('--brand'), quiet = css('--line'), mark = css('--mark-strong');
      for (const p of passages) {
        const a = marks[p.from].slot / slots * w, b = (marks[p.to].slot + 1) / slots * w, cited = answer?.top.includes(p), seen = inView.has(p.node);
        g.fillStyle = cited ? mark : seen ? ink : quiet;
        const tall = cited ? h : seen ? 5 : 2;
        g.fillRect(a, h - tall, Math.max(b - a - 1, 2), tall);
      }
    }
    const draw = () => { if (!queued) { queued = true; requestAnimationFrame(paint); } };
    const io = new IntersectionObserver(list => {
      for (const e of list) e.isIntersecting ? inView.add(e.target) : inView.delete(e.target);
      draw();
    }, { rootMargin: '-68px 0px 0px' });
    passages.forEach(p => io.observe(p.node));
    new IntersectionObserver(([e]) => canvas.classList.toggle('on', !e.isIntersecting && e.boundingClientRect.top < 0), { rootMargin: '-68px 0px 0px' }).observe($('#monitor'));
    new ResizeObserver(draw).observe(canvas);
    return { draw };
  })();

  /* ------------------------------------------------------------------ 4. TRAVEL */

  const stepper = { box: $('#stepper'), label: $('#step-label'), next: $('#step-next') };

  function goTo(p) {
    $$('.cited').forEach(n => n.classList.remove('cited'));
    p.node.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' });
    p.node.tabIndex = -1;
    p.node.focus({ preventScroll: true });
    p.node.classList.add('cited');
  }
  function travel(i) {
    answer.at = i;
    goTo(answer.top[i]);
    stepper.label.textContent = `Source ${i + 1} of ${answer.top.length}`;
    stepper.next.hidden = answer.top.length < 2;
    stepper.box.hidden = false;
  }
  stepper.next.addEventListener('click', () => travel((answer.at + 1) % answer.top.length));
  $('#step-back').addEventListener('click', () => {
    stepper.box.hidden = true;
    $('#monitor').scrollIntoView({ block: 'start', behavior: calm.matches ? 'auto' : 'smooth' });
    $$('.go', ask.list)[answer.at]?.focus({ preventScroll: true });
  });
  $('#step-close').addEventListener('click', () => { stepper.box.hidden = true; $$('.cited').forEach(n => n.classList.remove('cited')); });

  /* The four stats link to the line that backs them up. */
  $$('.stat').forEach(a => a.addEventListener('click', e => {
    const target = $(a.dataset.proof), p = passages.find(x => x.node === target);
    if (p) { e.preventDefault(); goTo(p); }
  }));

  const openAsk = () => {
    $('#monitor').scrollIntoView({ block: 'start', behavior: calm.matches ? 'auto' : 'smooth' });
    ask.input.focus({ preventScroll: true });
    ask.input.select();
  };
  $('#ask-open').addEventListener('click', openAsk);
  addEventListener('keydown', e => {
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName)) { e.preventDefault(); openAsk(); }
    if (e.key === 'Escape') { setMenu(false); stepper.box.hidden = true; }
  });

  /* ------------------------------------------------------------------ 5. SKILLS */

  {
    const panel = $('#proof'), groups = $('#kit-groups'), narrow = matchMedia('(max-width: 1000px)');
    const sources = passages.filter(p => (p.section === 'Experience' || p.section === 'Projects') && p.source);
    const plain = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const skills = new Map();

    for (const chip of $$('.chip', groups)) {
      const name = chip.textContent, find = new RegExp(chip.dataset.k || plain(name), 'i');
      /* One line per job or project. A sentence beats a chip row. */
      const places = new Map();
      for (const p of sources) {
        if (!find.test(p.text) && !(p.kind === 'text' && find.test(p.source))) continue;
        const kept = places.get(p.source);
        if (!kept || (!find.test(kept.text) && find.test(p.text)) || (kept.kind === 'chips' && p.kind !== 'chips')) places.set(p.source, p);
      }
      if (!places.size) continue;
      const button = el('button', { type: 'button', className: 'chip', 'aria-pressed': 'false' }, name + ' ', el('span', { className: 'n', 'aria-hidden': 'true' }, String(places.size)));
      button.setAttribute('aria-label', `${name}, used in ${places.size} ${places.size === 1 ? 'place' : 'places'}`);
      chip.replaceChildren(button);
      chip.className = '';
      skills.set(button, { name, find: new RegExp(find.source, 'gi'), places: [...places.values()] });
    }

    const highlight = (text, find) => {
      const out = document.createDocumentFragment();
      let at = 0;
      for (const m of text.matchAll(find)) { out.append(text.slice(at, m.index), el('mark', {}, m[0])); at = m.index + m[0].length; }
      out.append(text.slice(at));
      return out;
    };
    let current = null;
    const place = () => {
      if (narrow.matches && current) current.closest('.kit-group').append(panel);
      else if (panel.parentElement !== groups.parentElement) groups.after(panel);
    };
    const select = button => {
      const s = skills.get(button);
      current?.setAttribute('aria-pressed', 'false');
      button.setAttribute('aria-pressed', 'true');
      current = button;
      place();
      panel.replaceChildren(
        el('h3', {}, s.name),
        el('p', {}, s.places.length === 1 ? 'Used in one place' : `Used in ${s.places.length} places`),
        el('ol', {}, ...s.places.map(p => el('li', {},
          el('button', { type: 'button', className: 'go', onclick: () => goTo(p) }, p.source),
          el('p', {}, highlight(p.text, s.find))))));
      panel.scrollTop = 0;
    };
    groups.addEventListener('click', e => { const b = e.target.closest('button.chip'); if (b) select(b); });
    narrow.addEventListener('change', place);
    const first = [...skills.keys()].find(b => skills.get(b).name === 'RAG') || skills.keys().next().value;
    if (first) select(first);
  }

  /* ------------------------------------------------------------------ 6. QUEUE */

  {
    /* Same constants as QueueTokenService in the SwasthyaQueue backend. */
    const SEVERITY_WEIGHT = 10, AGING_WEIGHT = .3, FULL = 80, MAX = 6;
    const list = $('#queue-list'), say = $('#queue-say'), play = $('#queue-play');
    let next = 41, beat = 0, playing = !calm.matches, visible = false;
    const score = p => p.severity * SEVERITY_WEIGHT + p.waited * AGING_WEIGHT;
    const make = (severity, waited = 0) => {
      const p = { token: `C-${String(next++).padStart(3, '0')}`, severity, waited };
      p.sev = el('i'); p.age = el('u'); p.wait = el('small'); p.score = el('em');
      p.sev.style.width = severity * SEVERITY_WEIGHT / FULL * 100 + '%';
      p.row = el('li', {}, el('b', {}, p.token), el('small', {}, `Severity ${severity}`), el('span', { className: 'queue-bar' }, p.sev, p.age), p.score);
      return p;
    };
    let queue = [make(2, 62), make(3, 24), make(4, 6), make(1, 88), make(3, 4)];

    function render(move = true) {
      const before = new Map(queue.map(p => [p, p.row.isConnected ? p.row.offsetTop : null]));
      queue.sort((a, b) => score(b) - score(a));
      for (const p of queue) {
        p.age.style.width = p.waited * AGING_WEIGHT / FULL * 100 + '%';
        p.score.textContent = score(p).toFixed(1);
        p.row.title = `Waited ${p.waited} min`;
      }
      const same = queue.length === list.children.length && queue.every((p, i) => list.children[i] === p.row);
      if (same) return;
      list.replaceChildren(...queue.map(p => p.row));
      if (!move || calm.matches) return;
      for (const p of queue) {
        const was = before.get(p), dy = was === null ? 46 : was - p.row.offsetTop;
        if (dy) p.row.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.2,.7,.2,1)' });
      }
    }
    function arrive(severity) {
      const room = queue.length >= MAX ? `${callNext(true).token} was called in. ` : '';
      const p = make(severity);
      queue.forEach(q => q.row.classList.remove('new'));
      p.row.classList.add('new');
      queue.push(p);
      render();
      const at = queue.indexOf(p), passed = queue.slice(0, at).find(q => q.severity < severity);
      say.textContent = room + (passed
        ? `${p.token} is more urgent than ${passed.token}, but ${passed.token} has waited ${passed.waited} minutes and stays ahead.`
        : at === 0 ? `${p.token} arrived with severity ${severity} and goes straight to the front.` : `${p.token} arrived with severity ${severity} and joins at number ${at + 1}.`);
    }
    function callNext(quiet) {
      const p = queue.shift();
      if (!p) return;
      render();
      if (!quiet) say.textContent = queue.length ? `${p.token} was called in after ${p.waited} minutes. ${queue[0].token} is next.` : `${p.token} was called in. Nobody is waiting.`;
      return p;
    }
    const setPlay = on => { playing = on; play.textContent = on ? 'Pause' : 'Play'; play.setAttribute('aria-pressed', String(!on)); };

    play.addEventListener('click', () => setPlay(!playing));
    $('#queue-next').addEventListener('click', () => { beat = 0; callNext(); });
    $('.queue-add').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { beat = 0; arrive(+b.dataset.sev); } });
    $$('.queue-add button').forEach(b => b.setAttribute('aria-label', `Severity ${b.dataset.sev}`));
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: .3 }).observe(list);

    const arrivals = [3, 5, 2, 4, 3, 1];
    let turn = 0;
    setInterval(() => {
      if (!playing || !visible || document.hidden) return;
      queue.forEach(p => { p.waited += 2; });
      beat++;
      if (beat % 5 === 0) (beat % 10 === 0 || queue.length >= MAX) ? callNext() : arrive(arrivals[turn++ % arrivals.length]);
      else render();
    }, 1000);

    setPlay(playing);
    render(false);
    say.textContent = 'A higher score goes first. Waiting adds points, so nobody is left at the back forever.';
  }

  /* ------------------------------------------------------------------ 7. X-RAY AND WAIT */

  {
    const canvas = $('#xray-dots'), COLS = 200, ROWS = 125; /* 200 x 125 = 25,000 */

    /** Draws three molars in grey, then reads the brightness for each dot. */
    function film() {
      const k = 4, W = COLS * k, H = ROWS * k, c = el('canvas', { width: W, height: H }), g = c.getContext('2d', { willReadFrequently: true });
      const grey = v => `rgb(${v},${v},${v})`;
      const fade = (y0, y1, a, b) => { const f = g.createLinearGradient(0, y0, 0, y1); f.addColorStop(0, grey(a)); f.addColorStop(1, grey(b)); return f; };
      g.fillStyle = grey(8); g.fillRect(0, 0, W, H);
      /* Jaw bone */
      g.fillStyle = fade(H * .46, H, 58, 84);
      g.beginPath(); g.moveTo(0, H * .5);
      g.bezierCurveTo(W * .1, H * .46, W * .14, H * .56, W * .2, H * .5); g.bezierCurveTo(W * .3, H * .46, W * .42, H * .54, W * .5, H * .49);
      g.bezierCurveTo(W * .6, H * .45, W * .72, H * .55, W * .8, H * .5); g.bezierCurveTo(W * .9, H * .46, W * .96, H * .52, W, H * .5);
      g.lineTo(W, H); g.lineTo(0, H); g.fill();
      const tooth = new Path2D('M-.5 -.1C-.57 -.5 -.47 -.73 -.34 -.75C-.2 -.77 -.13 -.63 0 -.63C.13 -.63 .22 -.78 .35 -.75C.48 -.71 .57 -.5 .5 -.1C.46 .08 .42 .2 .4 .42C.38 .8 .37 1.08 .27 1.2C.2 1.27 .14 1.12 .12 .92C.1 .64 .07 .44 0 .42C-.07 .44 -.1 .64 -.12 .92C-.14 1.14 -.2 1.29 -.28 1.2C-.37 1.08 -.38 .8 -.4 .42C-.42 .2 -.46 .08 -.5 -.1Z');
      const dentin = new Path2D('M-.42 .02C-.45 -.3 -.38 -.48 -.29 -.5C-.18 -.52 -.1 -.42 0 -.42C.1 -.42 .19 -.52 .3 -.5C.39 -.46 .45 -.3 .42 .02C.2 .14 -.2 .14 -.42 .02Z');
      const pulp = new Path2D('M-.2 -.12C-.22 -.26 -.14 -.28 -.1 -.2C-.04 -.14 .04 -.14 .1 -.2C.14 -.28 .22 -.26 .2 -.12C.22 .1 .27 .5 .25 .98C.2 .7 .18 .36 .1 .2C.04 .14 -.04 .14 -.1 .2C-.18 .36 -.2 .7 -.25 .98C-.27 .5 -.22 .1 -.2 -.12Z');
      const spot = (x, y, rx, ry, dark) => {
        g.save(); g.translate(x, y); g.scale(rx, ry);
        const f = g.createRadialGradient(0, 0, .1, 0, 0, 1); f.addColorStop(0, `rgba(10,10,10,${dark})`); f.addColorStop(1, 'rgba(10,10,10,0)');
        g.fillStyle = f; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore();
      };
      for (const [cx, cy, size, tilt] of [[.185, .47, .25, -.05], [.5, .46, .262, 0], [.815, .47, .25, .05]]) {
        g.save(); g.translate(W * cx, H * cy); g.rotate(tilt); g.scale(W * size, W * size * .98);
        g.lineWidth = .035; g.strokeStyle = grey(20); g.stroke(tooth);
        g.fillStyle = fade(-.75, 1.2, 252, 120); g.fill(tooth);
        g.fillStyle = grey(158); g.fill(dentin);
        g.fillStyle = grey(66); g.fill(pulp);
        g.restore();
      }
      spot(W * .546, H * .3, W * .038, W * .038, .97);
      const data = g.getImageData(0, 0, W, H).data, out = new Float32Array(COLS * ROWS);
      for (let i = 0; i < out.length; i++) {
        const px = i % COLS * k, py = Math.floor(i / COLS) * k;
        let sum = 0;
        for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) sum += data[((py + y) * W + px + x) * 4];
        const grain = (Math.sin(i * 12.9898) * 43758.5453 % 1) * .07;
        out[i] = clamp(sum / (k * k * 255) + grain, .03, 1);
      }
      return out;
    }

    let light = null, drawn = 0;
    function paint() {
      const w = canvas.clientWidth;
      if (!w || w === drawn) return;
      drawn = w; light ??= film();
      const ratio = Math.max(2, Math.min(devicePixelRatio || 1, 3)), s = w * ratio / COLS, g = canvas.getContext('2d');
      canvas.width = Math.round(w * ratio); canvas.height = Math.round(w * ratio * ROWS / COLS);
      g.fillStyle = '#c9eee4';
      const steps = 10;
      for (let b = 0; b < steps; b++) {
        g.globalAlpha = .22 + .78 * (b + .5) / steps;
        g.beginPath();
        for (let i = 0; i < light.length; i++) {
          if (Math.min(steps - 1, Math.floor(light[i] * steps)) !== b) continue;
          const x = (i % COLS + .5) * s, y = (Math.floor(i / COLS) + .5) * s, r = s * (.13 + .36 * light[i]);
          g.moveTo(x + r, y); g.arc(x, y, r, 0, 7);
        }
        g.fill();
      }
    }
    new ResizeObserver(paint).observe(canvas);
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { $('#xray').classList.add('run'); io.disconnect(); } }, { threshold: .45 });
    io.observe($('#xray'));
  }

  {
    const WAIT = 850, button = $('#wait-go'), fill = $('#wait-fill'), num = $('#wait-num'), say = $('#wait-say'), reply = $('#wait-reply');
    const bars = (box, n, seed) => box.append(...Array.from({ length: n }, (_, i) => {
      const bar = el('i');
      bar.style.height = 14 + 80 * Math.abs(Math.sin(i * .55 + seed) * Math.sin(i * 1.7 + seed * 2)) * Math.sin((i + 1) / (n + 1) * Math.PI) + '%';
      return bar;
    }));
    bars($('#wait-ask'), 18, .7); bars(reply, 26, 2.1);
    const wiggle = (box, ms) => { if (!calm.matches) [...box.children].forEach((b, i) => b.animate([{ transform: 'scaleY(.4)' }, { transform: 'scaleY(1.15)' }, { transform: 'scaleY(.6)' }, { transform: 'scaleY(1)' }], { duration: ms, delay: i * 14 })); };
    const pause = ms => new Promise(done => setTimeout(done, ms));

    button.addEventListener('click', async () => {
      if (button.disabled) return;
      button.disabled = true;
      reply.style.opacity = .15; fill.style.transform = 'scaleX(0)'; num.textContent = '0.00 s'; say.textContent = 'Patient is talking…';
      wiggle($('#wait-ask'), 800);
      await pause(1000);
      say.textContent = 'Thinking…';
      const start = performance.now();
      await new Promise(done => {
        const step = now => {
          const t = clamp(now - start, 0, WAIT);
          num.textContent = (t / 1000).toFixed(2) + ' s';
          fill.style.transform = `scaleX(${t / WAIT})`;
          t < WAIT ? requestAnimationFrame(step) : done();
        };
        requestAnimationFrame(step);
      });
      reply.style.opacity = ''; wiggle(reply, 1100);
      say.textContent = 'That was it. The reply has started.';
      button.disabled = false;
    });
  }

  /* ------------------------------------------------------------------ 8. HEADER */

  const nav = $('#nav'), menu = $('#menu-btn');
  function setMenu(open) {
    nav.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', String(open));
    $('use', menu).setAttribute('href', open ? '#i-close' : '#i-menu');
  }
  menu.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
  nav.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('click', e => { if (!e.target.closest('.top')) setMenu(false); });

  $('#theme-toggle').addEventListener('click', () => {
    const root = document.documentElement, theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = theme;
    try { localStorage.setItem('theme', theme); } catch (e) { /* private mode */ }
    trace.layout(); dock.draw();
  });

  {
    const links = new Map($$('a', nav).map(a => [a.hash.slice(1), a]));
    const io = new IntersectionObserver(list => {
      for (const e of list) {
        if (!e.isIntersecting) continue;
        links.forEach(a => a.removeAttribute('aria-current'));
        links.get(e.target.id)?.setAttribute('aria-current', 'true');
      }
    }, { rootMargin: '-45% 0px -54%' });
    links.forEach((a, id) => { const s = document.getElementById(id); if (s) io.observe(s); });
  }

  /* ------------------------------------------------------------------ START */

  trace.layout();
  trace.rest(1100);
  const shared = new URLSearchParams(location.search).get('q');
  if (shared) runAsk(shared.slice(0, 160));
})();
