// 앤서수학 오답 정리지 조판 (관리자 화면 미리보기 + 학원 PC 프린트 화면 공용)
// 문제는 AI가 옮겨 적은 글자·수식(typed)으로 조판하고, 그림만 원본 사진에서 잘라 넣음.
// 인식이 안 됐거나 확신이 낮은 문제는 사진으로 대신 넣음.
(function () {
  const CSS = `
  .sheet-root, .sheet-root * { -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  .sheet-root { font-family: "Pretendard","Noto Sans KR","Malgun Gothic",sans-serif; color:#000; }   /* 완전 검정: 흑백 인쇄에서 #111 같은 '거의 검정'은 회색으로 취급돼 가는 선(루트 윗줄·분수선)이 점점이 찍힘 */
  /* 한 장 = 머리말 + 2×2 네 문제 + 꼬리말 (A4, 여백 10mm 기준 190×277mm) */
  .sh-page { height:268mm; display:flex; flex-direction:column; break-after:page; page-break-after:always; overflow:hidden; }
  .sh-page:last-child { break-after:auto; page-break-after:auto; }
  .sh-grid { flex:1; display:grid; grid-template-columns:1fr 1fr; grid-template-rows:1fr 1fr; min-height:0; }
  .sh-grid .sh-q.cl { border-right:1px dashed #bbb; padding-right:4mm; }   /* 왼쪽 칸 */
  .sh-grid .sh-q.cr { padding-left:4mm; }                                   /* 오른쪽 칸 */
  .sh-grid .sh-q.rb { border-top:1px dashed #bbb; padding-top:4mm; }        /* 아랫줄 */
  /* 칸 넘침을 잴 때는 화면에서도 인쇄할 때와 같은 장 크기로 (PDF 조판 영역은 자기 크기 277mm가 우선) */
  .sh-fit .sh-page { height:268mm !important; min-height:0 !important; border:0 !important; margin:0 !important; padding:0 !important; }
  .sh-pfoot { display:flex; justify-content:flex-end; align-items:center; height:9mm; }
  .sh-pfoot img { height:6.5mm; }
  @media screen { .sh-page { border:1px solid #ddd; margin-bottom:6mm; padding:4mm; height:auto; min-height:268mm; } }
  .sh-head { display:flex; align-items:center; gap:3mm; border-bottom:1.5px solid #1E2A44; padding-bottom:3mm; margin-bottom:5mm; }
  .sh-head .lg { height:11mm; }
  .sh-head .bar { width:1.2mm; height:9mm; background:#B62A1D; }
  .sh-head .ttl { font-size:20pt; font-weight:900; color:#1E2A44; letter-spacing:-.3px; }
  .sh-head .info { margin-left:auto; font-size:11pt; color:#1E2A44; }
  .sh-head .info b { font-size:14pt; }
  .sh-q { position:relative; min-width:0; min-height:0; overflow:hidden; padding-bottom:2mm; }
  .sh-q .qn { font-weight:800; font-size:13pt; color:#000; margin-bottom:2.5mm; }
  .sh-q .qn small { font-weight:400; font-size:8.5pt; color:#999; margin-left:2mm; }
  .sh-q .body { font-size:10.5pt; line-height:1.75; word-break:keep-all; }
  .sh-q .body .katex { font-size:1.05em; }
  .sh-q .box { border:1px solid #333; border-radius:2mm; padding:2.5mm 3.5mm; margin:2mm 0; }
  .sh-q .fig { margin:3mm 0 1mm; text-align:center; }
  .sh-q .fig img { width:58mm; max-width:90%; max-height:46mm; object-fit:contain; }
  .sh-q .fig.big img { width:100%; max-width:100%; max-height:92mm; }   /* 보기까지 그림인 문제 */
  .sh-q .photo img { max-width:100%; max-height:80mm; object-fit:contain; }
  .sh-q .choices { display:grid; gap:1.2mm 3mm; margin-top:2.5mm; font-size:10.5pt; }
  .sh-q .choices.c5 { grid-template-columns:repeat(5,1fr); }
  .sh-q .choices.c3 { grid-template-columns:repeat(3,1fr); }
  .sh-q .choices.c2 { grid-template-columns:repeat(2,1fr); }
  .sh-q .choices.c1 { grid-template-columns:1fr; }
  /* 한 칸에 도저히 안 들어가는 긴 문제는 한 줄(두 칸)을 통째로 씀 */
  .sh-q.wide > .choices.c3 { grid-template-columns:repeat(5,1fr); }
  .sh-q.wide > .choices.c2 { grid-template-columns:repeat(3,1fr); }
  .sh-q.wide > .choices.c1 { grid-template-columns:repeat(2,1fr); }
  .sh-q.wide .wrow { display:flex; gap:6mm; align-items:flex-start; }      /* 그림 있는 긴 문제: 글은 왼쪽, 그림은 오른쪽 */
  .sh-q.wide .wrow .wtxt { flex:1; min-width:0; }
  .sh-q.wide .wrow .fig { flex:0 0 auto; width:64mm; margin:1mm 0 0; }
  .sh-q.wide .wrow.big .fig { width:48%; }
  /* 답지: 빠른 정답 표 + 문제별 해설 (2단) */
  .sh-quick { display:grid; grid-template-columns:repeat(5,1fr); border:1px solid #1E2A44; border-radius:1.5mm; overflow:hidden; margin-bottom:4mm; font-size:10pt; }
  .sh-quick > div { display:flex; border-right:1px solid #ccd; border-bottom:1px solid #ccd; min-height:8mm; }
  .sh-quick > div > b { width:7mm; background:#eef0f5; color:#1E2A44; display:flex; align-items:center; justify-content:center; font-weight:800; }
  .sh-quick > div > span { flex:1; display:block; align-self:center; text-align:center; padding:1mm 1.5mm; line-height:1.3; }
  .sh-acols { display:grid; grid-template-columns:1fr 1fr; gap:0 6mm; }
  .sh-acol { overflow:hidden; }
  .sh-acols .sh-acol:first-child { border-right:1px dashed #bbb; padding-right:3mm; }
  .sh-ans { margin-bottom:4mm; font-size:9.5pt; line-height:1.65; word-break:keep-all; break-inside:avoid; }
  .sh-ans .an { font-size:10.5pt; margin-bottom:1mm; }
  .sh-ans .an b { font-size:12pt; margin-right:2mm; }
  .sh-ans .an i { font-style:normal; color:#B62A1D; font-weight:800; }
  .sh-ans .st div { margin:0.6mm 0; }
  `;
  const CIRC = ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧"];
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // AI가 줄바꿈을 글자 그대로 "\n"으로 준 경우도 줄바꿈으로 (단 \neq 같은 수식 명령은 그대로)
  const fixNl = (s) => String(s || "").replace(/\\n(?![a-zA-Z])/g, "\n");
  // 표(array) 안의 \multicolumn·\cline 은 KaTeX가 못 그려서, 표 전체가 빨간 원문 글자로 찍혔음 (2026-12 두 문제).
  // 그릴 수 있는 꼴로 바꿈: \multicolumn{n}{..}{내용} → 내용은 첫 칸에, 나머지 n-1칸은 빈칸 / \cline{a-b} → \hline
  const fixTable = (s) => !/\\(multicolumn|cline)/.test(s) ? s : s
    .replace(/\\multicolumn\s*\{\s*(\d+)\s*\}\s*\{[^{}]*\}\s*\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}/g, (m, n, c) => c + " &".repeat(Math.max(0, +n - 1)))
    .replace(/\\cline\s*\{[^{}]*\}/g, "\\hline");
  function bodyHtml(text) {
    // 분수는 시험지처럼 크게 (\frac → \dfrac)
    let h = esc(fixTable(fixNl(text)).replace(/\\frac(?=[\s{])/g, "\\dfrac"));
    h = h.replace(/\[\[box\]\]\s*/g, '<div class="box">').replace(/\s*\[\[\/box\]?\]?/g, "</div>");
    h = h.replace(/\n*(\$\$[\s\S]*?\$\$)\n*/g, "$1");
    h = h.replace(/\n/g, "<br>");
    return h;
  }
  // 수식 글꼴(루트·≠·∅·큰 괄호용)을 다 받아둔 뒤에 인쇄/PDF — 안 받아진 채로 찍으면
  // 루트가 끝까지 안 씌워지거나 모양이 깨지고, ≠ 짝대기가 빠지고, ∅가 네모로 나옴
  const KATEX_FONTS = ["400 normal 20px KaTeX_Main", "400 italic 20px KaTeX_Main", "700 normal 20px KaTeX_Main", "400 italic 20px KaTeX_Math",
    "400 normal 20px KaTeX_AMS", "400 normal 20px KaTeX_Size1", "400 normal 20px KaTeX_Size2", "400 normal 20px KaTeX_Size3", "400 normal 20px KaTeX_Size4"];
  async function ensureMathFonts() {
    if (!document.fonts || !document.fonts.load) return;
    try { await Promise.race([Promise.all(KATEX_FONTS.map((f) => document.fonts.load(f, "≠√∅(x)ab12"))), new Promise((r) => setTimeout(r, 8000))]); } catch (_) {}
    try { await document.fonts.ready; } catch (_) {}
    // 숨겨진 창에선 requestAnimationFrame이 안 돌아서 멈출 수 있으니 짧은 대기와 경주
    await Promise.race([new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))), new Promise((r) => setTimeout(r, 150))]);
  }
  const loadImg = (src) => new Promise((res) => { const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  // ───── 기울어진 그림 바로 세우기 ─────
  // AI는 사진에 찍힌 위치 그대로 옮겨 그리기 때문에, 책을 비스듬히 찍으면 좌표축·점선·테두리까지 같이 기울어짐.
  // 가로·세로에 가까운 긴 직선들이 얼마나 기울었는지 재서, 그만큼 모든 좌표를 되돌려 놓음 (글자는 눕히지 않고 위치만 옮김).
  // path의 d → 절대좌표 명령 목록. 못 읽으면 null
  function pathCmds(d) {
    const tk = d.match(/[a-zA-Z]|-?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g); if (!tk) return null;
    const out = []; let i = 0, c = "", x = 0, y = 0, sx = 0, sy = 0;
    const num = () => { if (i >= tk.length || /[a-zA-Z]/.test(tk[i])) throw 0; const v = parseFloat(tk[i++]); if (!isFinite(v)) throw 0; return v; };
    const flag = () => { const t = tk[i]; if (t === "0" || t === "1") { i++; return +t; } if (/^[01]\d/.test(t || "")) { tk[i] = t.slice(1); return +t[0]; } throw 0; };
    try {
      while (i < tk.length) {
        if (/[a-zA-Z]/.test(tk[i])) c = tk[i++]; else if (!c || c === "Z" || c === "z") return null; else if (c === "M") c = "L"; else if (c === "m") c = "l";
        const C = c.toUpperCase(), rel = c !== C, ox = rel ? x : 0, oy = rel ? y : 0;
        if (C === "Z") { out.push(["Z"]); x = sx; y = sy; continue; }
        if (C === "H") { x = ox + num(); out.push(["L", x, y]); continue; }
        if (C === "V") { y = oy + num(); out.push(["L", x, y]); continue; }
        if (C === "A") { const rx = num(), ry = num(), rot = num(), f1 = flag(), f2 = flag(); x = ox + num(); y = oy + num(); out.push(["A", rx, ry, rot, f1, f2, x, y]); continue; }
        const n = { M: 1, L: 1, T: 1, Q: 2, S: 2, C: 3 }[C]; if (!n) return null;
        const k = [C]; for (let j = 0; j < n; j++) { const px = ox + num(), py = oy + num(); k.push(px, py); if (j === n - 1) { x = px; y = py; } }
        out.push(k); if (C === "M") { sx = x; sy = y; }
      }
    } catch (_) { return null; }
    return out;
  }
  // ───── 루트·늘어나는 화살표 다듬기 (인쇄용) ─────
  // KaTeX는 루트 윗줄(과 긴 화살표·중괄호)을 400em — 종이 밖 한참 — 까지 그려 놓고, 식 길이만큼만 보이게 잘라서 씀.
  // 화면과 PDF에서는 문제없는데, 프린터로 보낼 때는 이 '종이 밖 좌표'가 인쇄 해상도에서 3만~7만이 넘어가서
  // 윗줄이 식 끝까지 안 덮이거나 루트 모양이 깨져 찍히는 프린터가 있음 (원장 인쇄물에서 두 번 지적).
  //  ① 도형을 필요한 만큼(70em — A4 한 줄보다 김)까지만 그리게 좌표를 줄이고
  //  ② 루트는 '꺾쇠+윗줄' 도형과 '윗줄' 도형이 한 path 안에 겹쳐 있어서(겹친 곳을 비워 버리는 출력기 대비) 따로따로 나눠 둠.
  // 보이는 모양은 그대로임. 못 읽는 도형이 하나라도 있으면 그 그림은 손대지 않음.
  const STRETCH_EM = 70;
  const fmtN = (v) => String(Math.round(v * 1e4) / 1e4);
  function tidyMath(root) {
    if (!root || !root.querySelectorAll) return 0;
    let n = 0;
    root.querySelectorAll(".katex svg[viewBox]").forEach((svg) => {
      try {
        if (svg.getAttribute("data-tidy")) return;
        const vb = (svg.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
        if (vb.length !== 4 || vb[0] !== 0 || vb[1] !== 0 || vb[2] !== 400000 || !(vb[3] > 0)) return;
        const m = /^x(Min|Mid|Max)YMin slice$/.exec((svg.getAttribute("preserveAspectRatio") || "").trim());
        if (!m) return;
        const W = STRETCH_EM * 1000, x0 = m[1] === "Min" ? 0 : m[1] === "Mid" ? 200000 - W / 2 : 400000 - W;
        const fx = (x) => Math.min(Math.max(x - x0, 0), W);
        const paths = [...svg.querySelectorAll("path")];
        if (!paths.length || svg.querySelector("use,clipPath,mask")) return;
        const isSqrt = !!svg.closest(".sqrt");
        const plan = [];
        for (const p of paths) {
          const cmds = pathCmds(p.getAttribute("d") || "");
          if (!cmds || !cmds.length || cmds[0][0] !== "M") return;
          if (p.getAttribute("transform") || cmds.some((c) => c[0] === "A")) return;
          for (const c of cmds) for (let i = 1; i < c.length; i += 2) c[i] = fx(c[i]);
          // 갔다가 그대로 되돌아오는 넓이 0짜리 가시(큰 루트 도형의 윗변: 오른쪽 끝까지 갔다가 같은 높이로 돌아옴)는 빼 둠.
          // 인쇄로 넘길 때 이런 가시는 따로 '반투명 실선'으로 한 번 더 그려지는데, 프린터에서는 그게 얼룩이 될 수 있음
          const pt = (c) => (c && (c[0] === "M" || c[0] === "L") ? [c[1], c[2]] : null);
          for (let i = 1; i < cmds.length - 1; i++) {
            const a = pt(cmds[i - 1]), b = cmds[i][0] === "L" ? pt(cmds[i]) : null, c = cmds[i + 1][0] === "L" ? pt(cmds[i + 1]) : null;
            if (!a || !b || !c) continue;
            const flatY = Math.abs(a[1] - b[1]) < 1e-6 && Math.abs(b[1] - c[1]) < 1e-6 && (b[0] - a[0]) * (c[0] - b[0]) < 0;
            const flatX = Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(b[0] - c[0]) < 1e-6 && (b[1] - a[1]) * (c[1] - b[1]) < 0;
            if (flatY || flatX) { cmds.splice(i, 1); i--; }
          }
          const subs = []; let cur = null;
          for (const c of cmds) {
            if (c[0] === "M") { cur = []; subs.push(cur); }
            if (c[0] === "Z") { cur.push("Z"); continue; }
            cur.push(c[0] + " " + c.slice(1).map(fmtN).join(" "));
          }
          plan.push({ p, ds: isSqrt && subs.length > 1 && subs.every((sp) => sp[sp.length - 1] === "Z") ? subs.map((sp) => sp.join(" ")) : [subs.map((sp) => sp.join(" ")).join(" ")] });
        }
        for (const { p, ds } of plan) {
          p.setAttribute("d", ds[0]);
          let after = p;
          for (let i = 1; i < ds.length; i++) { const q = p.cloneNode(false); q.setAttribute("d", ds[i]); after.parentNode.insertBefore(q, after.nextSibling); after = q; }
        }
        svg.setAttribute("viewBox", "0 0 " + W + " " + vb[3]);
        svg.setAttribute("width", STRETCH_EM + "em");
        svg.setAttribute("data-tidy", "1");
        n++;
      } catch (_) {}
    });
    return n;
  }
  function straighten(live) {
    const vb = (live.getAttribute("viewBox") || "").split(/[\s,]+/).map(Number);
    if (vb.length !== 4 || !(vb[2] > 0) || !(vb[3] > 0)) return false;
    const VW = vb[2], VH = vb[3], xc = vb[0] + VW / 2, yc = vb[1] + VH / 2;
    if (live.querySelector("clipPath,mask,use,symbol,pattern,textPath")) return false;   // 복잡한 그림은 건드리지 않음
    const rootInv = live.getScreenCTM().inverse();
    const mats = new Map();
    const M = (el) => { let m = mats.get(el); if (!m) { m = rootInv.multiply(el.getScreenCTM()); mats.set(el, m); } return m; };
    const toRoot = (el, x, y) => { const p = new DOMPoint(x, y).matrixTransform(M(el)); return [p.x, p.y]; };
    const A = (el, k) => { const v = parseFloat(el.getAttribute(k)); return isFinite(v) ? v : 0; };
    const els = [...live.querySelectorAll("line,polyline,polygon,path,rect,circle,ellipse,text,tspan")].filter((e) => !e.closest("defs,marker"));
    const stroked = (el) => { const st = getComputedStyle(el).stroke; return !!st && st !== "none"; };
    // 1) 직선 조각 모으기 (선이 그어진 것만: 색칠 영역의 가장자리는 기준으로 안 씀)
    const segs = [], paths = new Map(), polys = new Map(), rects = [], tris = [];
    const BIG = Math.max(VW, VH);
    // 작은 세모 = 화살촉. 화살촉이 끝에 붙은 직선은 좌표축으로 봄
    const tri = (q) => { const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]); if (Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) <= 0.08 * BIG) tris.push([(xs[0] + xs[1] + xs[2]) / 3, (ys[0] + ys[1] + ys[2]) / 3]); };
    const marked = (el) => { const cs = getComputedStyle(el); return !!(el.getAttribute("marker-end") || el.getAttribute("marker-start")) || (cs.markerEnd && cs.markerEnd !== "none") || (cs.markerStart && cs.markerStart !== "none"); };
    for (const el of els) {
      const t = el.tagName.toLowerCase(), use = t !== "text" && t !== "tspan" && stroked(el);
      if (t === "line") { if (use) segs.push([...toRoot(el, A(el, "x1"), A(el, "y1")), ...toRoot(el, A(el, "x2"), A(el, "y2")), marked(el)]); }
      else if (t === "polyline" || t === "polygon") {
        const a = (el.getAttribute("points") || "").trim().split(/[\s,]+/).map(Number);
        if (a.length < 2 || a.length % 2 || a.some((v) => !isFinite(v))) return false;
        polys.set(el, a);
        const q = []; for (let i = 0; i < a.length; i += 2) q.push(toRoot(el, a[i], a[i + 1]));
        if (q.length === 3) tri(q);
        if (use) { const mk = q.length === 2 && marked(el);
          for (let i = 1; i < q.length; i++) segs.push([...q[i - 1], ...q[i], mk]);
          if (t === "polygon" && q.length > 2) segs.push([...q[q.length - 1], ...q[0], false]); }
      } else if (t === "path") {
        const c = pathCmds(el.getAttribute("d") || ""); if (!c) return false;
        paths.set(el, c);
        const body = c.filter((k) => k[0] !== "Z");
        if (body.length === 3 && body[0][0] === "M" && body[1][0] === "L" && body[2][0] === "L") tri(body.map((k) => toRoot(el, k[1], k[2])));
        if (use) { const mk = body.length === 2 && marked(el); let cur = null, st = null; for (const k of c) {
          if (k[0] === "Z") { if (cur && st) segs.push([...toRoot(el, cur[0], cur[1]), ...toRoot(el, st[0], st[1]), false]); cur = st; continue; }
          const e = [k[k.length - 2], k[k.length - 1]];
          if (k[0] === "M") st = e; else if (k[0] === "L" && cur) segs.push([...toRoot(el, cur[0], cur[1]), ...toRoot(el, e[0], e[1]), mk]);
          cur = e; } }
      } else if (t === "rect") {
        const w = A(el, "width"), h = A(el, "height"), c = toRoot(el, A(el, "x") + w / 2, A(el, "y") + h / 2);
        const rot = /^\s*rotate\(\s*(-?[\d.]+)/.exec(el.getAttribute("transform") || ""), deg = rot ? parseFloat(rot[1]) : 0;
        rects.push({ el, w, h, c, deg, tilt: !!rot && Math.abs(deg) <= 10 && !/\)\s*\S/.test(el.getAttribute("transform")) });
      }
    }
    const H = [], V = [], TOL = 0.14;   // 8°까지를 '원래 가로·세로였을 선'으로 봄
    const nearTri = (x, y) => tris.some((c) => Math.hypot(c[0] - x, c[1] - y) <= 0.05 * BIG);
    for (const [x1, y1, x2, y2, mk] of segs) {
      const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
      const horiz = Math.abs(dy) <= TOL * Math.abs(dx), vert = Math.abs(dx) <= TOL * Math.abs(dy);
      if (!horiz && !vert) continue;
      const dim = horiz ? VW : VH; if (len < 0.12 * dim) continue;
      const axis = len >= 0.35 * dim && (mk || nearTri(x1, y1) || nearTri(x2, y2));
      (horiz ? H : V).push({ s: horiz ? dy / dx : dx / dy, len, pos: horiz ? (y1 + y2) / 2 : (x1 + x2) / 2, long: len >= 0.4 * dim, axis });
    }
    // 살짝 돌려 그린 네모의 변, 같은 크기 네모(카드·칸)가 한 줄로 늘어선 줄도 기준선으로
    for (const r of rects) {
      if (r.tilt && r.deg) { const tn = Math.tan(r.deg * Math.PI / 180); H.push({ s: tn, len: r.w, pos: r.c[1] }); V.push({ s: -tn, len: r.h, pos: r.c[0] }); }
      else if (!r.el.getAttribute("transform") && stroked(r.el)) {   // 반듯하게 그린 테두리 네모 = 이미 바로 선 그림이라는 증거
        if (r.w >= 0.12 * VW) [-1, 1].forEach((k) => H.push({ s: 0, len: r.w, pos: r.c[1] + k * r.h / 2, long: r.w >= 0.4 * VW }));
        if (r.h >= 0.12 * VH) [-1, 1].forEach((k) => V.push({ s: 0, len: r.h, pos: r.c[0] + k * r.w / 2, long: r.h >= 0.4 * VH }));
      }
    }
    if (rects.length >= 3) {
      const w0 = rects[0].w, h0 = rects[0].h, same = rects.filter((r) => Math.abs(r.w - w0) <= 0.12 * w0 && Math.abs(r.h - h0) <= 0.12 * h0);
      if (same.length === rects.length) {
        const n = same.length, mx = same.reduce((t, r) => t + r.c[0], 0) / n, my = same.reduce((t, r) => t + r.c[1], 0) / n;
        const sxx = same.reduce((t, r) => t + (r.c[0] - mx) ** 2, 0), syy = same.reduce((t, r) => t + (r.c[1] - my) ** 2, 0), sxy = same.reduce((t, r) => t + (r.c[0] - mx) * (r.c[1] - my), 0);
        const xs = same.map((r) => r.c[0]), ys = same.map((r) => r.c[1]);
        if (sxx > syy * 30 && sxx > 0) { const len = Math.max(...xs) - Math.min(...xs) + w0; H.push({ s: sxy / sxx, len, pos: my, long: len >= 0.4 * VW }); }
        else if (syy > sxx * 30 && syy > 0) { const len = Math.max(...ys) - Math.min(...ys) + h0; V.push({ s: sxy / syy, len, pos: mx, long: len >= 0.4 * VH }); }
      }
    }
    if (!H.length && !V.length) return false;
    // 2) 고칠지 말지: 긴 선 중에 이미 정확히 가로·세로인 게 있으면 '반듯하게 그린 그림'이니 손대지 않음 (비스듬한 선은 원래 그런 것)
    const wt = (a) => a.len * (a.axis ? 3 : 1);
    const mean = (arr) => arr.reduce((t, a) => t + a.s * wt(a), 0) / arr.reduce((t, a) => t + wt(a), 0);
    const isLong = (a) => a.long || a.axis;
    if ([...H, ...V].some((a) => isLong(a) && Math.abs(a.s) < 0.003)) return false;
    // 기준 기울기: ① 좌표축(화살표 달린 긴 선) ② 같은 방향 긴 선 둘 이상이 나란히 기울어 있음 ③ 가로 긴 선과 세로 긴 선이 같은 각도로 돌아가 있음
    const selfRef = (arr) => {
      const ax = arr.filter((a) => a.axis); if (ax.length) return mean(ax);
      const L = arr.filter(isLong), ss = L.map((a) => a.s);
      return L.length >= 2 && Math.max(...ss) - Math.min(...ss) <= 0.03 ? mean(L) : null;
    };
    const cross = (arr, other) => { if (other == null) return null; const L = arr.filter((a) => isLong(a) && Math.abs(a.s + other) <= 0.04); return L.length ? mean(L) : null; };
    let rH = selfRef(H), rV = selfRef(V);
    if (rH == null) rH = cross(H, rV);
    if (rV == null) rV = cross(V, rH);
    if (rH == null && rV == null) {
      let best = null;
      for (const h of H.filter(isLong)) for (const v of V.filter(isLong)) if (Math.abs(h.s + v.s) <= 0.04 && (!best || h.len + v.len > best[2])) best = [h.s, v.s, h.len + v.len];
      if (!best) return false;                                      // 믿을 만한 기준이 없으면 그대로 둠
      rH = best[0]; rV = best[1];
    }
    // 기준과 나란한 선만 계산에 씀 (축이 있는 방향은 축에 내린 점선까지 넉넉히)
    const pick = (arr, ref) => ref == null ? [] : arr.filter((a) => a.axis || Math.abs(a.s - ref) <= (arr.some((x) => x.axis) ? 0.06 : 0.04));
    const hi = pick(H, rH), vi = pick(V, rV);
    // 3) 방향별 기울기: 평균 + (기준선이 넓게 퍼져 있으면) 위치에 따라 달라지는 정도까지 — 비스듬히 찍힌 사진은 선마다 기울기가 조금씩 다름
    const fit = (arr, span) => {
      if (!arr.length) return null;
      const W = arr.reduce((t, a) => t + wt(a), 0), a0 = mean(arr), pm = arr.reduce((t, a) => t + a.pos * wt(a), 0) / W;
      let b = 0; const ps = arr.map((a) => a.pos), spread = Math.max(...ps) - Math.min(...ps), lp = arr.filter(isLong).map((a) => a.pos);
      if ((arr.some((a) => a.axis) && arr.length >= 3 && spread >= 0.3 * span) || (lp.length >= 2 && Math.max(...lp) - Math.min(...lp) >= 0.5 * span)) {
        const sxx = arr.reduce((t, a) => t + wt(a) * (a.pos - pm) ** 2, 0), sxy = arr.reduce((t, a) => t + wt(a) * (a.pos - pm) * (a.s - a0), 0);
        if (sxx > 0) { const lim = 0.14 / span; b = Math.max(-lim, Math.min(lim, sxy / sxx)); }
      }
      return { a: a0, b, pm };
    };
    const fh = fit(hi, VH), fv = fit(vi, VW);
    const sh = (y) => fh ? fh.a + fh.b * (y - fh.pm) : -(fv.a);      // 가로선 기울기 (기준이 없으면 세로선과 같은 각도로 돌아갔다고 봄)
    const sv = (x) => fv ? fv.a + fv.b * (x - fv.pm) : -(fh.a);
    const worst = Math.max(Math.abs(sh(vb[1])), Math.abs(sh(vb[1] + VH)), Math.abs(sv(vb[0])), Math.abs(sv(vb[0] + VW)));
    if (worst < 0.006 || worst > 0.2) return false;                  // 이미 반듯함(0.35° 미만) / 말이 안 되게 큼
    const warp = (x, y) => [x - sv(x) * (y - yc), y - sh(y) * (x - xc)];
    const map = (el, x, y, m) => { m = m || M(el); const p = new DOMPoint(x, y).matrixTransform(m), w = warp(p.x, p.y), q = new DOMPoint(w[0], w[1]).matrixTransform(m.inverse()); return [q.x, q.y]; };
    const f1 = (v) => String(+v.toFixed(1));
    // 4) 옮길 값을 전부 계산해 둔 뒤 한꺼번에 적용 (중간에 실패하면 아무것도 안 바꿈)
    const ops = [];
    for (const el of els) {
      const t = el.tagName.toLowerCase();
      if (t === "line") { const a = map(el, A(el, "x1"), A(el, "y1")), b = map(el, A(el, "x2"), A(el, "y2")); ops.push([el, "x1", f1(a[0])], [el, "y1", f1(a[1])], [el, "x2", f1(b[0])], [el, "y2", f1(b[1])]); }
      else if (polys.has(el)) { const a = polys.get(el), o = []; for (let i = 0; i < a.length; i += 2) { const p = map(el, a[i], a[i + 1]); o.push(f1(p[0]) + "," + f1(p[1])); } ops.push([el, "points", o.join(" ")]); }
      else if (paths.has(el)) {
        const d = paths.get(el).map((k) => {
          if (k[0] === "Z") return "Z";
          if (k[0] === "A") { const p = map(el, k[6], k[7]); return `A${k[1]} ${k[2]} ${k[3]} ${k[4]} ${k[5]} ${f1(p[0])} ${f1(p[1])}`; }
          const o = []; for (let i = 1; i < k.length; i += 2) { const p = map(el, k[i], k[i + 1]); o.push(f1(p[0]), f1(p[1])); }
          return k[0] + o.join(" ");
        }).join(" ");
        ops.push([el, "d", d]);
      } else if (t === "circle" || t === "ellipse") { const p = map(el, A(el, "cx"), A(el, "cy")); ops.push([el, "cx", f1(p[0])], [el, "cy", f1(p[1])]); }
      else if (t === "rect") {
        const r = rects.find((q) => q.el === el), w = warp(r.c[0], r.c[1]);
        // 살짝 돌려 그린 네모는 똑바로 세움 (돌림 표시 삭제 → 부모 기준 좌표로 다시 계산)
        const m = r.tilt ? rootInv.multiply(el.parentNode.getScreenCTM()) : M(el), q = new DOMPoint(w[0], w[1]).matrixTransform(m.inverse());
        ops.push([el, "x", f1(q.x - r.w / 2)], [el, "y", f1(q.y - r.h / 2)]); if (r.tilt) ops.push([el, "transform", null]);
      } else if (t === "text") {
        const xs = (el.getAttribute("x") || "").trim().split(/[\s,]+/).filter(Boolean), ys = (el.getAttribute("y") || "").trim().split(/[\s,]+/).filter(Boolean);
        if (xs.length > 1 || ys.length > 1) continue;                // 글자마다 좌표를 준 경우는 그대로 둠
        const p = map(el, A(el, "x"), A(el, "y")); ops.push([el, "x", f1(p[0])], [el, "y", f1(p[1])]);
      } else if (t === "tspan") {
        const hx = el.hasAttribute("x"), hy = el.hasAttribute("y"); if (!hx && !hy) continue;
        const par = el.closest("text"); if (!par) continue;
        const p = map(el, hx ? A(el, "x") : A(par, "x"), hy ? A(el, "y") : A(par, "y"));
        if (hx) ops.push([el, "x", f1(p[0])]); if (hy) ops.push([el, "y", f1(p[1])]);
      }
    }
    for (const [el, k, v] of ops) { if (v === null) el.removeAttribute(k); else el.setAttribute(k, v); }
    return true;
  }
  // AI가 그린 SVG 점검·정리: 깨진 SVG면 null(→ 사진 그림 사용), 기울어진 건 바로 세우고, 글자·선이 너무 작으면 키움
  function fixSvg(svg, opt) {
    let host = null;
    try {
      const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
      let root = doc.documentElement;
      if (!root || root.nodeName.toLowerCase() !== "svg" || doc.getElementsByTagName("parsererror").length) return null;
      const vb = (root.getAttribute("viewBox") || "").split(/[\s,]+/).map(Number);
      const vw = vb.length === 4 && vb[2] > 0 ? vb[2] : +root.getAttribute("width") || 400;
      const vh = vb.length === 4 && vb[3] > 0 ? vb[3] : +root.getAttribute("height") || 300;
      if (!root.getAttribute("viewBox")) root.setAttribute("viewBox", `0 0 ${vw} ${vh}`);
      root.removeAttribute("width"); root.removeAttribute("height");
      if (!root.getElementsByTagName("*").length) return null;
      // 화면 밖에 잠깐 붙여 놓고(크기·위치를 재려면 붙어 있어야 함) 기울기 바로잡기 + 테두리 여백 잘라내기 (그림이 작게 찍히지 않게)
      try {
        host = document.createElement("div"); host.style.cssText = "position:absolute;left:-9999px;top:0;width:400px;height:400px;visibility:hidden";
        const live = document.importNode(root, true); host.appendChild(live); document.body.appendChild(host);
        if (!(opt && opt.keepTilt)) { try { straighten(live); } catch (_) {} }
        const bb = live.getBBox();
        if (bb.width > 10 && bb.height > 10) {
          const p = Math.max(bb.width, bb.height) * 0.04;
          live.setAttribute("viewBox", `${(bb.x - p).toFixed(1)} ${(bb.y - p).toFixed(1)} ${(bb.width + 2 * p).toFixed(1)} ${(bb.height + 2 * p).toFixed(1)}`);
        }
        root = live;
      } catch (_) {}
      { const v2 = root.getAttribute("viewBox").split(/[\s,]+/).map(Number); var vwF = v2[2] || vw, vhF = v2[3] || vh; }
      // 인쇄 크기(가로 약 58mm)에서 글자가 2.4mm 이상 되게
      // 크게 싣는 그림(보기까지 그림인 문제)은 칸 가득 찍히므로 글자를 덜 키움 (너무 키우면 촘촘한 그림에서 글자끼리 겹침)
      const big = !!(opt && opt.big);
      const minFont = big ? Math.max(vwF, vhF * 0.93) * 0.028 : Math.max(vwF, vhF * 1.3) * 0.042;
      const fsOf = (el) => { for (let e = el; e && e.getAttribute && e !== root.parentNode; e = e.parentNode) { const v = parseFloat(e.getAttribute("font-size") || (e.getAttribute("style") || "").replace(/.*font-size:\s*([\d.]+).*/s, "$1")); if (v > 0) return v; } return 16; };
      [...root.getElementsByTagName("text")].forEach((t) => { if (fsOf(t) < minFont) t.setAttribute("font-size", minFont.toFixed(1)); });
      const minStroke = vwF * (big ? 0.0019 : 0.0028);
      root.querySelectorAll("[stroke-width]").forEach((e) => { if (parseFloat(e.getAttribute("stroke-width")) < minStroke) e.setAttribute("stroke-width", minStroke.toFixed(2)); });
      return new XMLSerializer().serializeToString(root);
    } catch (_) { return null; } finally { if (host) host.remove(); }
  }
  // SVG에 크기(width/height)를 적어 줌 + 가로세로 비 계산.
  // PDF 저장(html2canvas)은 크기가 안 적힌 SVG 그림을 왼쪽 위만 크게 확대해서 그려 버려서, 그림이 잘리거나 글자 하나만 보였음.
  function sizedSvg(svg) {
    try {
      const m = /<svg\b[^>]*>/i.exec(svg); if (!m) return { svg, ar: 0 };
      const tag = m[0], vb = /viewBox\s*=\s*["']([^"']+)["']/i.exec(tag);
      const v = vb ? vb[1].trim().split(/[\s,]+/).map(Number) : [];
      if (v.length !== 4 || !(v[2] > 0) || !(v[3] > 0)) return { svg, ar: 0 };
      const W = 1200, H = Math.round(W * v[3] / v[2]);
      const clean = tag.replace(/\s(width|height)\s*=\s*("[^"]*"|'[^']*')/gi, "").replace(/<svg\b/i, `<svg width="${W}" height="${H}"`);
      return { svg: svg.replace(tag, clean), ar: v[2] / v[3] };
    } catch (_) { return { svg, ar: 0 }; }
  }
  async function cropFigure(url, bbox, rot) {
    const im = await loadImg(url); if (!im) return null;
    const p = 0.02;
    const x0 = Math.max(0, bbox[0] - p), y0 = Math.max(0, bbox[1] - p), x1 = Math.min(1, bbox[2] + p), y1 = Math.min(1, bbox[3] + p);
    const sw = (x1 - x0) * im.width, sh = (y1 - y0) * im.height;
    if (sw < 20 || sh < 20) return null;
    const c = document.createElement("canvas"), g = c.getContext("2d");
    // 누워서 찍힌 그림은 바로 세워서 (rot: 시계방향 각도)
    const r = [90, 180, 270].includes(rot) ? rot : 0;
    c.width = Math.round(r % 180 ? sh : sw); c.height = Math.round(r % 180 ? sw : sh);
    g.translate(c.width / 2, c.height / 2); g.rotate(r * Math.PI / 180);
    g.drawImage(im, x0 * im.width, y0 * im.height, sw, sh, -sw / 2, -sh / 2, sw, sh);
    try { return c.toDataURL("image/jpeg", 0.92); } catch (_) { return null; }
  }
  function usePhoto(q) {
    const t = q.typed;
    return !t || q.ocr_status !== "done" || t.use_photo || !String(t.body || "").trim() || (t.confidence === "low" && !t.edited);
  }
  function choicesHtml(ch) {
    if (!ch || !ch.length) return "";
    const plainLen = Math.max(...ch.map((c) => String(c).replace(/\$|\\[a-z]+|[{}]/g, "").length));
    const cls = plainLen <= 5 ? "c5" : plainLen <= 10 ? "c3" : plainLen <= 18 ? "c2" : "c1"; // 반 폭 칸 기준
    return `<div class="choices ${cls}">${ch.map((c, i) => `<div>${CIRC[i] || i + 1} ${bodyHtml(c)}</div>`).join("")}</div>`;
  }
  function groupByStudent(items) {
    const m = new Map();
    items.forEach((q) => { if (!m.has(q.student_id)) m.set(q.student_id, { name: q.students?.name || "", qs: [] }); m.get(q.student_id).qs.push(q); });
    return [...m.values()];
  }
  const ansTxt = (q) => { const a = q.typed?.sol?.answer; return a ? String(a) : "—"; };
  const renderMath = (el) => { if (window.renderMathInElement) window.renderMathInElement(el, { delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }], throwOnError: false, strict: "ignore" }); tidyMath(el); };
  const MM = (() => { let v = 0; return () => { if (!v) { const d = document.createElement("div"); d.style.cssText = "position:absolute;width:100mm;visibility:hidden"; document.body.appendChild(d); v = d.offsetWidth / 100; d.remove(); } return v; }; })();
  // 학생 한 명의 답지 장들을 만들어 container 끝에 붙임 (해설이 넘치면 다음 칸·다음 장으로)
  function answerPages(root, g, ds, base) {
    const head = (k) => `<div class="sh-head"><img class="lg" src="${base}logo.png"><div class="bar"></div><div class="ttl">정답·해설</div><div class="info"><b>${esc(g.name)}</b> · ${esc(ds)}${k ? ` (${k + 1})` : ""}</div></div>`;
    const foot = `<div class="sh-pfoot"><img src="${base}logo-ko.png"></div>`;
    const blocks = g.qs.map((q, i) => {
      const st = (q.typed?.sol?.steps || []).map((x) => `<div>${bodyHtml(x)}</div>`).join("");
      return `<div class="sh-ans"><div class="an"><b>${i + 1}</b>정답 <i>${bodyHtml(ansTxt(q))}</i></div>${st ? `<div class="st">${st}</div>` : ""}</div>`;
    });
    const PAGE_H = 268 * MM();
    let k = 0, page, cols, ci;
    const newPage = (withQuick) => {
      page = document.createElement("div"); page.className = "sh-page sh-apage";
      page.innerHTML = head(k++) + (withQuick ? `<div class="sh-quick">${g.qs.map((q, i) => `<div><b>${i + 1}</b><span>${bodyHtml(ansTxt(q)).replace(/\\dfrac/g, "\\frac")}</span></div>`).join("")}</div>` : "") + `<div class="sh-acols"><div class="sh-acol"></div><div class="sh-acol"></div></div>` + foot;
      root.appendChild(page); renderMath(page);
      cols = page.querySelectorAll(".sh-acol"); ci = 0;
      const used = [...page.children].filter((c) => !c.classList.contains("sh-acols")).reduce((a, c) => a + c.offsetHeight + parseFloat(getComputedStyle(c).marginBottom || 0) + parseFloat(getComputedStyle(c).marginTop || 0), 0);
      const h = Math.max(60 * MM(), PAGE_H - used - 4 * MM());
      cols.forEach((c) => (c.style.height = h + "px"));
    };
    newPage(true);
    for (const b of blocks) {
      const t = document.createElement("div"); t.innerHTML = b; const el = t.firstChild;
      for (let tries = 0; tries < 3; tries++) {
        cols[ci].appendChild(el); renderMath(el);
        if (cols[ci].scrollHeight <= cols[ci].clientHeight + 1 || cols[ci].children.length === 1) break;
        cols[ci].removeChild(el);
        if (ci === 0) ci = 1; else newPage(false);
      }
    }
  }
  // container 안에 오답 정리지를 그림. 그림·폰트·수식이 다 준비되면 resolve
  async function build(container, items, opts = {}) {
    await ensureMathFonts();
    if (!document.getElementById("sheet-css")) { const st = document.createElement("style"); st.id = "sheet-css"; st.textContent = CSS; document.head.appendChild(st); }
    const d = new Date();
    const ds = opts.label || `${d.getMonth() + 1}월 ${d.getDate()}일`;
    const base = opts.base || "";
    // 그림 잘라두기
    const figs = {};
    await Promise.all(items.map(async (q) => {
      const f = q.typed?.figure;
      if (usePhoto(q) || !f?.present) return;
      // AI가 다시 그린 그림(SVG)이 있으면 그걸로, 없으면 원본 사진에서 잘라서
      // 손으로 다듬은 그림(manual)은 글자 크기 보정 없이 그대로
      const svg = f.svg && !f.use_crop ? (f.manual ? f.svg : fixSvg(f.svg, { big: f.big })) : null;
      if (svg) { const z = sizedSvg(svg); figs[q.id] = { src: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(z.svg), ar: z.ar }; }
      else if (f.bbox) {
        const src = await cropFigure(q.typed.img === "full" && q.full_url ? q.full_url : (q.orig_url || q.url), f.bbox, f.rot);
        if (src) { const im = await loadImg(src); figs[q.id] = { src, ar: im && im.naturalHeight ? im.naturalWidth / im.naturalHeight : 0 }; }
      }
    }));
    // 그림 상자를 그림 비율 그대로 잡아 줌 (화면·인쇄·PDF 어디서나 찌그러지지 않게). 보통 그림: 가로 58mm·세로 46mm 안, 크게 싣는 그림: 칸 가로·세로 92mm 안
    const figHtml = (fg, big) => {
      const st = fg.ar > 0 ? ` style="width:min(${big ? "100%" : "58mm, 90%"}, ${((big ? 92 : 46) * fg.ar).toFixed(1)}mm); aspect-ratio:${fg.ar.toFixed(4)}; height:auto; max-width:none; max-height:none"` : "";
      return `<div class="fig${big ? " big" : ""}"><img src="${fg.src}"${st}></div>`;
    };
    const groups = groupByStudent(items);
    // 문제를 줄 단위로 묶음: 보통은 한 줄에 두 문제(한 장 = 두 줄 = 4문제), 긴 문제(wide)는 혼자 한 줄을 다 씀
    const wide = new Set();
    const rowsOf = (qs) => {
      const rows = []; let cur = null;
      qs.forEach((q, i) => {
        if (wide.has(q.id)) { if (cur) rows.push(cur); cur = null; rows.push([{ q, i, w: true }]); }
        else { (cur = cur || []).push({ q, i }); if (cur.length === 2) { rows.push(cur); cur = null; } }
      });
      if (cur) rows.push(cur);
      return rows;
    };
    const cellHtml = (c, r, col) => {
      const q = c.q, t = q.typed || {};
      const src = t.number ? `<small>원래 ${esc(t.number)}번</small>` : "";
      let s = `<div class="sh-q ${c.w ? "wide" : col ? "cr" : "cl"}${r ? " rb" : ""}" data-id="${esc(q.id)}" style="grid-row:${r + 1};grid-column:${c.w ? "1 / -1" : col + 1}"><div class="qn">${c.i + 1}${src}</div>`;
      if (usePhoto(q)) s += `<div class="photo"><img src="${esc(q.url)}" crossorigin="anonymous"></div>`;
      else {
        const big = !!(t.figure && t.figure.big), body = `<div class="body">${bodyHtml(t.body)}</div>`;
        if (c.w && figs[q.id]) s += `<div class="wrow${big ? " big" : ""}"><div class="wtxt">${body}${choicesHtml(t.choices)}</div>${figHtml(figs[q.id], big)}</div>`;
        else s += body + (figs[q.id] ? figHtml(figs[q.id], big) : "") + choicesHtml(t.choices);
      }
      return s + "</div>";
    };
    const sheetHtml = () => {
      let h = '<div class="sheet-root">';
      groups.forEach((g, gi) => {
        const rows = rowsOf(g.qs), pages = Math.ceil(rows.length / 2);
        for (let p = 0; p < pages; p++) {
          h += `<div class="sh-page"><div class="sh-head"><img class="lg" src="${base}logo.png"><div class="bar"></div><div class="ttl">오답 정리</div>
          <div class="info"><b>${esc(g.name)}</b> · ${esc(ds)} · ${g.qs.length}문제${pages > 1 ? ` (${p + 1}/${pages})` : ""}</div></div><div class="sh-grid">`;
          rows.slice(p * 2, p * 2 + 2).forEach((row, r) => {
            row.forEach((c, col) => { h += cellHtml(c, r, col); });
            // 한 문제만 있는 줄의 빈 오른쪽 칸 (가로 점선이 끝까지 이어지게)
            if (row.length === 1 && !row[0].w) h += `<div class="sh-q cr${r ? " rb" : ""}" style="grid-row:${r + 1};grid-column:2"></div>`;
          });
          h += `</div><div class="sh-pfoot"><img src="${base}logo-ko.png"></div></div>`;
        }
        if (opts.answers) h += `<div class="sh-ansmark" data-g="${gi}"></div>`;
      });
      return h + "</div>";
    };
    const imgsReady = () => Promise.all([...container.querySelectorAll("img")].map((im) => im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; })));
    const paint = async () => { container.innerHTML = sheetHtml(); renderMath(container); await imgsReady(); await ensureMathFonts(); };
    await paint();
    // 글자·그림을 조금 줄여 봐도 한 칸에 안 들어가는 문제는 한 줄을 통째로 쓰게 해서 다시 조판
    const need = fitCells(container, true);
    if (need.length) { need.forEach((id) => wide.add(id)); await paint(); }
    // 답지: 학생마다 문제 장 바로 뒤에 (실제 높이를 재면서 장을 나눔)
    if (opts.answers) {
      // 숨겨진 칸(display:none)에서는 높이를 못 재니까 잠깐 화면 밖에 펼쳐서
      const prevStyle = container.getAttribute("style");
      if (!container.offsetWidth) container.style.cssText = (prevStyle || "") + ";display:block;position:fixed;left:-20000px;top:0;width:190mm;visibility:visible";
      if (document.fonts && document.fonts.ready) { try { await document.fonts.ready; } catch (_) {} }
      container.querySelectorAll(".sh-ansmark").forEach((m) => {
        const tmp = document.createElement("div"); tmp.className = "sh-tmp";
        m.parentNode.insertBefore(tmp, m);
        answerPages(tmp, groups[+m.dataset.g], ds, base);
        while (tmp.firstChild) m.parentNode.insertBefore(tmp.firstChild, tmp);
        tmp.remove(); m.remove();
      });
      if (prevStyle === null) container.removeAttribute("style"); else container.setAttribute("style", prevStyle);
    }
    await imgsReady();
    await ensureMathFonts();
    fitCells(container, false);
    return { students: groups.length, problems: items.length };
  }
  // 한 칸(쪽의 1/4)에 다 안 들어가는 문제는 넘친 부분이 잘려서 선택지가 안 찍혔음
  // → 넘치면 그림과 글자를 번갈아 조금씩 줄여서 칸 안에 넣음. 앞의 7단계(그림 75%·글자 88%)까지가 '조금'
  const FIT_STEPS = [["f", 0.9], ["t", 0.97], ["f", 0.82], ["t", 0.94], ["f", 0.75], ["t", 0.91], ["t", 0.88],
    ["f", 0.66], ["t", 0.85], ["f", 0.58], ["t", 0.82], ["f", 0.5], ["t", 0.79], ["t", 0.76]];
  const FIT_MILD = 7;
  function fitOne(cell, upto) {
    const over = () => cell.scrollHeight - cell.clientHeight > 1;
    if (!over()) return true;
    const im = cell.querySelector(".fig img");
    const w0 = im && im.style.width ? (im.dataset.w0 || (im.dataset.w0 = im.style.width)) : "";
    const txt = cell.querySelectorAll(".body, .choices"), b = cell.querySelector(".body");
    for (let i = 0; i < upto; i++) {
      const k = FIT_STEPS[i][1];
      if (FIT_STEPS[i][0] === "f") { if (!w0) continue; im.style.width = `calc(${w0} * ${k})`; }
      else { txt.forEach((e) => { e.style.fontSize = (10.5 * k).toFixed(2) + "pt"; }); if (b) b.style.lineHeight = (1.75 - (1 - k) * 1.3).toFixed(2); }
      if (!over()) return true;
    }
    return false;
  }
  function unfit(cell) {
    const im = cell.querySelector(".fig img"); if (im && im.dataset.w0) im.style.width = im.dataset.w0;
    cell.querySelectorAll(".body, .choices").forEach((e) => { e.style.fontSize = ""; });
    const b = cell.querySelector(".body"); if (b) b.style.lineHeight = "";
  }
  // probe=true: 조금 줄여도 안 들어가는 칸의 문제 id만 알려 주고 원래대로 돌려놓음 / false: 실제로 줄임
  function fitCells(container, probe) {
    const need = [];
    const prevStyle = container.getAttribute("style"), hidden = !container.offsetWidth;
    // 숨겨진 인쇄 영역은 잠깐 화면 밖에 펼치고, 인쇄할 때와 같은 장 크기(sh-fit)로 놓고 잼.
    // (화면에서는 장 높이가 내용 따라 늘어나서, 이렇게 안 하면 넘침이 안 보이고 인쇄할 때만 잘림)
    if (hidden) container.style.cssText = (prevStyle || "") + ";display:block;position:fixed;left:-20000px;top:0;width:190mm;visibility:visible";
    container.classList.add("sh-fit");
    try {
      container.querySelectorAll(".sh-q").forEach((cell) => {
        if (!probe) { fitOne(cell, FIT_STEPS.length); return; }
        if (!fitOne(cell, FIT_MILD) && !cell.classList.contains("wide") && cell.dataset.id) need.push(cell.dataset.id);
        unfit(cell);
      });
    } catch (_) {}
    container.classList.remove("sh-fit");
    if (hidden) { if (prevStyle === null) container.removeAttribute("style"); else container.setAttribute("style", prevStyle); }
    return need;
  }
  // ───── 이름 검색 (관리자 출력 목록·복습 테스트 학생 고르기에서 같이 씀) ─────
  // 일부만 쳐도 되고(준현 → 안준현), 초성만 쳐도 되고(ㅇㅈㅎ), 한글을 치는 도중 상태도 맞춤(안주 → 안준현, 간 → 가나…)
  const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
  // 받침 번호 → [남는 받침 번호, 다음 글자 첫소리 번호] (받침이 다음 글자로 넘어가는 중일 때)
  const JONG_SPLIT = { 1: [0, 0], 2: [0, 1], 3: [1, 9], 4: [0, 2], 5: [4, 12], 6: [4, 18], 7: [0, 3], 8: [0, 5], 9: [8, 0], 10: [8, 6], 11: [8, 7], 12: [8, 9], 13: [8, 16], 14: [8, 17], 15: [8, 18],
    16: [0, 6], 17: [0, 7], 18: [17, 9], 19: [0, 9], 20: [0, 10], 21: [0, 11], 22: [0, 12], 23: [0, 14], 24: [0, 15], 25: [0, 16], 26: [0, 17], 27: [0, 18] };
  const VBASE = { 9: 8, 10: 8, 11: 8, 14: 13, 15: 13, 16: 13, 19: 18 };   // 겹모음 → 먼저 치는 모음 (ㅘㅙㅚ←ㅗ, ㅝㅞㅟ←ㅜ, ㅢ←ㅡ)
  const syl = (ch) => { const c = (ch || "").charCodeAt(0) - 0xAC00; return c >= 0 && c <= 11171 ? { cho: Math.floor(c / 588), jung: Math.floor((c % 588) / 28), jong: c % 28 } : null; };
  function nameMatch(query, name) {
    const q = String(query || "").normalize("NFC").replace(/\s+/g, "").toLowerCase(), nm = String(name || "").normalize("NFC").replace(/\s+/g, "").toLowerCase();
    if (!q) return true;
    if (nm.includes(q)) return true;
    const L = q.length;
    for (let s = 0; s + L <= nm.length; s++) {
      let ok = true;
      for (let i = 0; i < L && ok; i++) {
        const qc = q[i], nc = nm[s + i];
        if (qc === nc) continue;
        const n = syl(nc), ci = CHO.indexOf(qc);
        if (ci >= 0) { ok = !!n && n.cho === ci; continue; }                    // 초성만 친 글자
        const k = syl(qc);
        if (!k || !n || i !== L - 1 || k.cho !== n.cho) { ok = false; continue; }     // 치는 중일 수 있는 건 마지막 글자뿐
        if (k.jong === 0) { ok = k.jung === n.jung || VBASE[n.jung] === k.jung; continue; }   // 받침·겹모음을 아직 안 침 (주 → 준, 우 → 원)
        if (k.jung !== n.jung) { ok = false; continue; }
        const sp = JONG_SPLIT[k.jong], nx = syl(nm[s + i + 1]);                  // 받침이 다음 글자 첫소리로 넘어가는 중 (간 → 가나)
        ok = !!sp && !!nx && n.jong === sp[0] && nx.cho === sp[1];
      }
      if (ok) return true;
    }
    return false;
  }
  // 이 파일을 쓰는 화면(관리자 미리보기·복습 테스트)이 수식을 직접 그릴 때도 같이 다듬어지게
  if (typeof window.renderMathInElement === "function" && !window.renderMathInElement.__tidy) {
    const raw = window.renderMathInElement;
    const wrapped = function (el) { const r = raw.apply(this, arguments); try { tidyMath(el); } catch (_) {} return r; };
    wrapped.__tidy = true; window.renderMathInElement = wrapped;
  }
  window.AnswerSheet = { build, usePhoto, groupByStudent, fixSvg, cropFigure, ensureMathFonts, bodyHtml, choicesHtml, nameMatch, tidyMath };
})();
