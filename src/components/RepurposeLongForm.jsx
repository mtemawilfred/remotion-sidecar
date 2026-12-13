// ── components/RepurposeLongForm.jsx ─────────────────────────────────────────
// MASTERCLASS long-form composition. render_type: 'REPURPOSE_LONG_FORM'
// 1920×1080 @ 30fps. v3 — applies the motion-graphics research (DEEP spec):
//   • Per-scene BACKGROUND TREATMENT (ghost word + radial glow + hairline rule,
//     slow drift) so scenes are never flat/empty during stagger.
//   • VARIED ENTRANCE LIBRARY (rise/slideL/slideR/pop/blur/spread), varied
//     durations (hero slow, details fast) — no monoculture.
//   • KEYWORD HIGHLIGHT sweep behind the active caption word.
//   • stat_callout gets a visual (fill bar) + tabular-nums.
//   • Dropped AI tells: callback left-stripe → top chip; roadmap identical grid
//     → alternating offsets + ghost index.
//   • Captions run to the end of the sentence (long form) + text stroke for legibility.
//   • Soft fade-in per segment (over the persistent world) — no hard jump-cuts.
//   • Ken Burns drift on the frozen chart inset.
//   • Weight contrast (900 display / 400 body), tighter display tracking.
// Chart layer + camera zoom unchanged (they work).
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { AbsoluteFill, Freeze, Img, Sequence, interpolate, Easing, useCurrentFrame, useVideoConfig, useCurrentScale, delayRender, continueRender } from 'remotion';
import { Video, Audio } from '@remotion/media';
import { loadFont as loadPoppins } from '@remotion/google-fonts/Poppins';
import { loadFont as loadJetBrainsMono } from '@remotion/google-fonts/JetBrainsMono';
import { fitText, measureText } from '@remotion/layout-utils';
import { staticFile } from 'remotion';
import { scaleLinear } from 'd3';

// Load ONLY the weights/subset we actually use. Default loadFont() pulls every
// weight + italic (~96 network requests per render tab) which slows startup badly
// across the parallel tabs. Restricting cuts it to a handful of requests per tab.
const { fontFamily: POPPINS } = loadPoppins('normal', { weights: ['400', '500', '600', '700', '800', '900'], subsets: ['latin'] });
const { fontFamily: MONO }    = loadJetBrainsMono('normal', { weights: ['400', '600', '700'], subsets: ['latin'] });
const SANS  = `${POPPINS}, 'Noto Color Emoji', sans-serif`;
const MONOS = `${MONO}, 'Noto Color Emoji', monospace`;

const CANVAS_W = 1920, CANVAS_H = 1080;
const MARGIN = 110, TOP = 130, BOTTOM = 905;
const DEBUG_ZONE = false;       // flip true for a diagnostic render: draws the graphics-zone border
const FIT_MARGIN = 0.94;        // fit content to 94% of the zone so estimate error can't reach the clip edge
const BGM_VOLUME = 0, INSET_MARGIN = 0.05, INSET_SCALE_DEFAULT = 0.42;  // bgm muted (G1) — SFX still play

const ms2f = (ms, fps) => Math.round(((ms || 0) / 1000) * fps);

// Best-practice text fitting (@remotion/layout-utils): size text to the available
// width instead of guessing. Defensive — falls back to `base` if measurement fails
// (e.g. fonts not yet loaded), so a render can never break on it.
function fitSize(text, withinWidth, fontWeight, base, max) {
  try {
    const { fontSize } = fitText({ text: String(text || ''), withinWidth, fontFamily: POPPINS, fontWeight, textTransform: 'none' });
    return Math.max(Math.round(base * 0.7), Math.min(max, Math.floor(fontSize)));
  } catch (e) {
    return base;
  }
}

const brandOf = (b = {}) => ({
  background: b.background || '#FFFFFF', ink: b.ink || '#1B2330', primary: b.primary || '#14315F',
  accent: b.accent || '#C0531F', slate: b.slate || '#5B6471', panel: b.panel || '#F6F8FB',
  periwinkle: '#6E86C9', border: '#E6E9EF',
  // semantic candle colours (universal trading convention) — used by the SMC primitives
  bull: '#1F9D6B', bear: '#D2384F', grid: 'rgba(20,33,48,0.05)',
});

const fill = { width: '100%', height: '100%', objectFit: 'contain' };
const fillVid = { width: '100%', height: '100%' };

// ── varied entrance library ──────────────────────────────────────────────────
const ENTRANCES = ['rise', 'slideL', 'pop', 'slideR', 'blur', 'spread'];
// J4: Timing-Director effect vocabulary -> entrance kind. Emphasis effects (pulse,
// zoom_emphasis, highlight) are handled separately by EffectWrap; countdown is its own component.
const EFFECT_KIND = { slide: 'slideR', morph: 'slideL', fade: 'fade', pop: 'pop', zoom_emphasis: 'pop', pulse: 'rise', draw_on: 'rise', reveal_sequence: 'rise', highlight: 'rise', countdown: 'pop' };
function entrance(kind, frame, settleF, fps, durMs = 420) {
  // guarantee a strictly-increasing range — a settle of 0 (enter_at_ms:0) must never make [0,0]
  const end = Math.max(1, settleF);
  const start = Math.max(0, end - Math.max(1, ms2f(durMs, fps)));
  const ease = kind === 'pop' ? Easing.bezier(0.34, 1.56, 0.64, 1) : Easing.bezier(0.16, 1, 0.3, 1);
  const t = interpolate(frame, [start, end], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease });
  if (kind === 'blur')   return { opacity: t, filter: `blur(${(1 - t) * 10}px)` };
  if (kind === 'spread') return { opacity: t, letterSpacing: `${(1 - t) * 0.12}em` };
  if (kind === 'fade')   return { opacity: t };
  let tf;
  if (kind === 'slideL') tf = `translateX(${(1 - t) * -46}px)`;
  else if (kind === 'slideR') tf = `translateX(${(1 - t) * 46}px)`;
  else if (kind === 'pop') tf = `scale(${0.86 + 0.14 * t})`;
  else tf = `translateY(${(1 - t) * 26}px)`;
  return { opacity: t, transform: tf };
}
// kinetic typography — the WORDS themselves animate in (staggered), not just the block.
function KineticText({ text, settleMs = 0, fps, kind = 'rise', perWordMs = 65, durMs = 340, style }) {
  const frame = useCurrentFrame();
  const words = String(text || '').split(/\s+/).filter(Boolean);
  return (
    <span style={{ display: 'inline' }}>
      {words.map((w, i) => {
        const a = entrance(kind, frame, ms2f(settleMs + i * perWordMs, fps), fps, durMs);
        return <span key={i} style={{ display: 'inline-block', whiteSpace: 'pre', ...a, ...style }}>{w}{i < words.length - 1 ? ' ' : ''}</span>;
      })}
    </span>
  );
}
// gentle ambient drift for held elements / decoratives
function drift(frame, fps, ampX = 6, ampY = 4, period = 8) {
  const p = (frame / fps) / period * Math.PI * 2;
  return `translate(${Math.sin(p) * ampX}px, ${Math.cos(p * 0.8) * ampY}px)`;
}

// ONE definition of "the source footage is running". ChartLayer, the captions look,
// the pause cue and the whip all branch on it, and `checkFreezeSeams` in renderer.js
// mirrors it — two in-file copies is how a cue and the chart end up disagreeing.
const isPlaying = (s) => (s.canvas_mode || 'graphics') === 'chart_full' && ((s.chart || {}).state !== 'frozen');

// WP5: the two cues the WP3 freeze seam earns — announce the stop, snap on the resume.
// Both sides must be the SAME chart pausing and restarting: a cut from footage to a
// graphics scene is a scene change, not a pause, and it must not claim to be one.
const isFrozenChart = (s) => ((s.chart || {}).state === 'frozen');

// Owner ruling 2026-09-22: the MARKED chart is the lesson — it is the teacher, not an
// illustration beside one. A chart carrying marks is taught FULL SCREEN and nothing
// competes with it: no 0.42 corner card, no graphics column, no camera pull-back.
// (Job pg_20260922_n453ua rendered both of its marked segments at scale 0.42 in
// center_right while component cards took the frame.) graphicsZone() drops its column
// on its own once the chart reads scale >= 0.95.
const isTaughtChart = (s) => (((s.chart || {}).overlay || {}).marks || []).length > 0;
const seamCues = (rawSegs) => rawSegs.map((s, i) => ({
  pause: i > 0 && isPlaying(rawSegs[i - 1]) && isFrozenChart(s),
  whip: i > 0 && isFrozenChart(rawSegs[i - 1]) && isPlaying(s),
}));

// The solver's measured point for a mark id, in canvas px — the same mapping
// ChartOverlay draws with. The renderer still places nothing itself (label-library
// STEP2): no measured point for that id means no landmark, and the camera falls
// back to its anchor.
function landmarkPoint(overlay, id) {
  const m = ((overlay && overlay.marks) || []).find((k) => k.id === id);
  const pt = m && ((m.from && m.from.point) || (m.to && m.to.point));
  if (!pt) return null;
  const [x0, y0, x1, y1] = overlay.crop || [0, 0, overlay.W, overlay.H];
  return [(pt[0] - x0) * (CANVAS_W / Math.max(1, x1 - x0)), (pt[1] - y0) * (CANVAS_H / Math.max(1, y1 - y0))];
}

function resolveCentre(state, scale, overlay) {
  // WP5: camera/punch-in to a LANDMARK — put the solver's point at frame centre.
  // The layer transforms as translate(cx-W/2, cy-H/2) scale(s) about the centre, so a
  // point p lands at the centre when cx = W/2 - (p - W/2)*s. Clamped to |t| <= (s-1)W/2
  // so a landmark near an edge pans the chart off-screen and shows background.
  // Only for scale >= 1: a punch-in is a zoom IN; an inset keeps its anchor.
  if (state && state.landmark && scale >= 1) {
    const p = landmarkPoint(overlay, state.landmark);
    if (p) {
      const clamp = (v, l) => Math.max(-l, Math.min(l, v));
      return {
        cx: CANVAS_W / 2 + clamp(-(p[0] - CANVAS_W / 2) * scale, ((scale - 1) * CANVAS_W) / 2),
        cy: CANVAS_H / 2 + clamp(-(p[1] - CANVAS_H / 2) * scale, ((scale - 1) * CANVAS_H) / 2),
      };
    }
  }
  if (state && typeof state.x === 'number' && typeof state.y === 'number') return { cx: state.x * CANVAS_W, cy: state.y * CANVAS_H };
  const hw = (scale * CANVAS_W) / 2, hh = (scale * CANVAS_H) / 2, m = INSET_MARGIN;
  const xL = m * CANVAS_W + hw, xR = CANVAS_W - m * CANVAS_W - hw, xC = CANVAS_W / 2;
  const yT = m * CANVAS_H + hh, yB = CANVAS_H - m * CANVAS_H - hh, yC = CANVAS_H / 2;
  const map = { top_left:[xL,yT], top_right:[xR,yT], bottom_left:[xL,yB], bottom_right:[xR,yB], center_left:[xL,yC], center_right:[xR,yC], center:[xC,yC] };
  const [cx, cy] = map[(state && state.anchor) || 'center_right'] || map.center_right;
  return { cx, cy };
}
const transformStr = (s, cx, cy) => `translate(${cx - CANVAS_W/2}px, ${cy - CANVAS_H/2}px) scale(${s})`;

function itemFrames(count, segFrames, fps, provided) {
  if (Array.isArray(provided) && provided.length === count && provided.every(t => t != null)) return provided.map(t => Math.max(1, ms2f(t, fps)));
  const first = ms2f(150, fps), last = Math.max(first, Math.floor(segFrames * 0.62));
  if (count <= 1) return [first];
  return Array.from({ length: count }, (_, i) => Math.round(first + (last - first) * (i / (count - 1))));
}

// ── chart geometry = single source of truth ─────────────────────────────────
// Where the chart RESTS in this segment (its settled state), in px.
function chartFinalBox(seg, cam, mode) {
  if (mode === 'graphics') return null;
  const ov = (seg.chart || {}).overlay;
  let scale, centre;
  if (isTaughtChart(seg)) { scale = 1; centre = { cx: CANVAS_W / 2, cy: CANVAS_H / 2 }; }
  else if (cam && cam.to) {
    scale = cam.to.scale ?? (mode === 'chart_full' ? 1 : INSET_SCALE_DEFAULT);
    centre = resolveCentre(cam.to, scale, ov);
  } else {
    const chart = seg.chart || {};
    // chart_full PLAYS full-frame, then ChartLayer (#5) zooms out to the inset and
    // freezes there for the rest of the segment. The clip is short (3-11s) and the
    // segment is long (19-31s), so the inset IS this segment's final box. Returning
    // scale 1 here made graphicsZone() hit its "chart fills frame -> no graphics"
    // rule and drop every component for the WHOLE segment (74 components / 161s of
    // empty white card across the 8 chart_full segments of job pg_20260922_n453ua).
    scale = mode === 'chart_full' ? INSET_SCALE_DEFAULT : (chart.scale || INSET_SCALE_DEFAULT);
    centre = mode === 'chart_full'
      ? resolveCentre({ anchor: 'center_right' }, scale)        // matches ChartLayer's zoom-out target
      : resolveCentre({ anchor: chart.anchor, landmark: chart.landmark }, scale, ov);
  }
  const w = scale * CANVAS_W, h = scale * CANVAS_H;
  return { left: centre.cx - w / 2, top: centre.cy - h / 2, width: w, height: h, scale };
}

// Graphics zone = the largest empty rectangle NOT covered by the chart.
function graphicsZone(mode, chartBox) {
  if (mode === 'graphics' || !chartBox) return { left: 150, top: TOP, width: CANVAS_W - 300, height: BOTTOM - TOP };
  if (chartBox.scale >= 0.95) return null; // chart fills frame → no graphics
  const PAD = 46;
  const cxRatio = (chartBox.left + chartBox.width / 2) / CANVAS_W;
  if (cxRatio > 0.55) { // chart on the right → graphics on the left
    const right = chartBox.left - PAD;
    return { left: MARGIN, top: TOP, width: Math.max(220, right - MARGIN), height: BOTTOM - TOP };
  }
  if (cxRatio < 0.45) { // chart on the left → graphics on the right
    const left = chartBox.left + chartBox.width + PAD;
    return { left, top: TOP, width: Math.max(220, CANVAS_W - MARGIN - left), height: BOTTOM - TOP };
  }
  // chart centred → graphics in the band above it
  const bottom = chartBox.top - PAD;
  return { left: MARGIN, top: TOP, width: CANVAS_W - 2 * MARGIN, height: Math.max(180, bottom - TOP) };
}

// ── WP2: chart marks PERSIST across segments (Owner ruling: re-anchor by object) ──
// The bar is a trading platform: a drawing stays stuck to the chart, so it keeps
// its place through a scroll, leaves frame when the chart scrolls past it, and
// never re-animates when it comes back.
//
// What travels forward is HELD-NESS, not geometry. A mark already introduced is
// drawn complete, but its POSITION always comes from the point the solver
// measured for THIS still (`ledger.geometry_by_frame`) — the renderer still
// places nothing itself (label-library STEP2: "no anchor logic in Remotion").
// The one exception is a mark the solver stopped re-declaring while the chart is
// still on the SAME still: its last point is by definition still true there, so
// it is carried verbatim. Across a different still, no point = no mark.
const markKey = (m) => m.id || JSON.stringify([m.label, m.kind, m.from && m.from.point, m.to && m.to.point]);

function carryChartMarks(rawSegs) {
  const out = []; const seen = new Map();          // markKey → { mark, frameKey } as last measured
  for (const s of rawSegs) {
    const ov = s.chart && s.chart.overlay;
    if (!ov) { out.push(null); continue; }         // no overlay (or the Drive fetch dropped it)
    const k = ov.frame_id ?? ov.frame_s;
    const declared = new Set((ov.marks || []).map(markKey));
    const held = [], carried = [];
    for (const [key, rec] of seen) {
      if (declared.has(key)) held.push(key);                                   // re-measured here: draw it complete
      else if (k !== undefined && k !== null && rec.frameKey === k) carried.push(rec.mark); // same still: its point still holds
    }
    out.push({ held, carried });
    for (const m of ov.marks || []) seen.set(markKey(m), { mark: m, frameKey: k });
  }
  return out;
}

// ════════════════════════════════════════════════════════════════════════════
export const RepurposeLongForm = ({ sceneJson }) => {
  const { fps } = useVideoConfig();
  const brand = brandOf(sceneJson.brand);
  const isLegacy = !sceneJson.timeline && Array.isArray(sceneJson.sequence);
  const rawSegs = sceneJson.timeline || sceneJson.sequence || [];
  const srcUrl = sceneJson.source_video_url, bgmUrl = sceneJson.bg_music_url;
  const assets = sceneJson.assets || null;   // V2: meme/reaction media {name → {url, media_type}}
  const camMap = {}; (sceneJson.camera || []).forEach(c => { camMap[c.segment_id] = c; });
  const layers = carryChartMarks(rawSegs);
  const cues = seamCues(rawSegs);
  let offset = 0;
  const segs = rawSegs.map((s, i) => {
    const durSec = isLegacy ? (s.type === 'live' ? s.end_time - s.start_time : s.duration) : (s.duration_ms || 3000) / 1000;
    const frameCount = Math.max(1, Math.ceil(durSec * fps));
    const seg = { ...s, _i: i, frameStart: offset, frameCount, _layer: layers[i], _cue: cues[i] }; offset += frameCount; return seg;
  });
  return (
    <AbsoluteFill style={{ overflow: 'hidden', background: brand.background }}>
      <World brand={brand} />
      {segs.map(seg => (
        <Sequence key={seg._i} from={seg.frameStart} durationInFrames={seg.frameCount}>
          <SegmentView seg={seg} srcUrl={srcUrl} fps={fps} brand={brand} cam={camMap[seg.segment_id]} isLegacy={isLegacy} assets={assets} />
        </Sequence>
      ))}
      {bgmUrl && <Audio src={bgmUrl} volume={BGM_VOLUME} loop />}
    </AbsoluteFill>
  );
};

// Draft "graphics world": engineering line-grid, radially masked, + soft vignette.
// Brand-pure (navy hairlines on white) — borrows the technique from the reference HTML, not its colours.
function World({ brand }) {
  return (
    <AbsoluteFill style={{ background: `radial-gradient(120% 120% at 50% 8%, ${brand.background} 0%, #F1F4F8 60%, #E9EDF3 100%)` }}>
      {/* line grid, masked to the centre so edges fall away */}
      <AbsoluteFill style={{
        backgroundImage: `linear-gradient(${brand.grid} 1px, transparent 1px), linear-gradient(90deg, ${brand.grid} 1px, transparent 1px)`,
        backgroundSize: '64px 64px',
        WebkitMaskImage: 'radial-gradient(120% 90% at 50% 45%, #000 58%, transparent 100%)',
        maskImage: 'radial-gradient(120% 90% at 50% 45%, #000 58%, transparent 100%)',
      }} />
      {/* corner vignette for depth */}
      <AbsoluteFill style={{ background: 'radial-gradient(130% 110% at 50% 50%, transparent 62%, rgba(20,33,48,0.05) 100%)' }} />
    </AbsoluteFill>
  );
}

function SegmentView({ seg, srcUrl, fps, brand, cam, isLegacy, assets }) {
  const frame = useCurrentFrame();
  if (isLegacy) return <LegacySegment seg={seg} srcUrl={srcUrl} fps={fps} brand={brand} />;

  const mode = seg.canvas_mode || 'graphics';
  const showChart = mode !== 'graphics' && seg.chart && seg.chart.visible !== false;
  // C1/C2: a chart-mode segment with no actual chart to show (e.g. the Animator put a
  // chart_concept on a chart_full segment) would render blank. Demote it to graphics so
  // the components fill the normal zone instead of leaving a dead screen.
  const effMode = (mode !== 'graphics' && !showChart) ? 'graphics' : mode;
  const comps = seg.components || [];
  // CTA/outro: let the Animator's full composition render through GraphicsStack so all
  // beats (benefit_list, social_proof, etc.) play normally. Only use the full-screen
  // OutroCTA takeover as a last resort when the Animator sent zero components.
  if ((seg.phase === 'outro' || seg.phase === 'cta') && comps.length === 0) {
    const ctaData = {
      headline: seg.phase === 'outro' ? 'Master Smart Money Concepts' : 'Get the Complete Smart Money System',
      button: 'PipsGravity Mastermind',
      link: 'Link in description',
    };
    return <OutroCTA c={ctaData} seg={seg} fps={fps} brand={brand} />;
  }

  // V2: meme/reaction cutaways render as a short-lived inset OVERLAY, not flow-column
  // items — pull them out so they never consume a focal-point slot.
  // Owner ruling 2026-09-22: the video is ONE presentation. We do not cut away from the
  // chart to b-roll or a reaction clip — the teaching lives on the chart. One flip to
  // bring them back; MemeCutaway and its b-roll full-frame path stay intact below.
  const memes = CUTAWAYS_ENABLED ? comps.filter(c => c && MEME_TYPES.includes(c.type) && c.asset) : [];
  // C6: on-chart annotation labels are removed (inaccurate + violate the layout rule).
  let flow = comps.filter(c => !['annotation', 'brand_bug', ...MEME_TYPES].includes(c.type));
  // HOOK never renders near-blank: if only text was given, inject one animated graphic.
  if (seg.phase === 'hook' && effMode === 'graphics' && !flow.some(c => GRAPHIC_TYPES.includes(c.type))) {
    flow = [...flow, { type: 'candle_cluster', bias: seg.chart_bias || 'Bearish', _auto: true, enter_at_ms: 200 }];
  }
  // One chart graphic per scene (one focal chart) — drop extra chart components.
  const CHART_TYPES = ['chart_concept', 'candle_cluster', 'zone_box', 'liquidity_run', 'fvg', 'structure_break', 'trade_plan'];
  let seenChart = false;
  flow = flow.filter(c => { if (CHART_TYPES.includes(c.type)) { if (seenChart) return false; seenChart = true; } return true; });
  // C4: one focal point per scene window. Hook allows up to 5 components (beats every 1-2s
  // need more top-level elements); all other phases cap at 3. Sort by importance, stable order.
  const _maxFlow = seg.phase === 'hook' ? 5 : 3;
  if (flow.length > _maxFlow) {
    const keep = flow.map((c, i) => i)
      .sort((a, b) => (IMPORTANCE_RANK[flow[a].importance] ?? 1) - (IMPORTANCE_RANK[flow[b].importance] ?? 1) || a - b)
      .slice(0, _maxFlow).sort((a, b) => a - b);
    flow = keep.map(i => flow[i]);
  }
  // The chart only actually plays for (play_to - play_from)/rate seconds; after that
  // it is a frozen inset. Everything that used to key off the STATIC canvas_mode flag
  // (graphics zone, caption look) now keys off this real window instead.
  const _ch = seg.chart || {};
  const _rate = Math.max(0.5, Math.min(3, _ch.rate || 1));
  const clipF = (showChart && mode === 'chart_full')
    ? Math.max(1, Math.round(ms2f(((_ch.play_to || 0) - (_ch.play_from || 0)) * 1000, fps) / _rate))
    : 0;
  const chartBox = chartFinalBox(seg, cam, effMode);
  const chartAnchor = (seg.chart && seg.chart.anchor) || (cam && cam.to && cam.to.anchor) || 'center_right';
  const zone = graphicsZone(effMode, chartBox);
  const fadeIn = interpolate(frame, [0, 8], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  // When the chart zooms (camera present), hold graphics back until it settles into the inset.
  const settleF = (cam && cam.from && cam.to) ? Math.min(ms2f(cam.duration_ms || 700, fps), seg.frameCount) : 0;
  // Graphics appear as the chart starts zooming out to the inset (clipF), not before —
  // nothing overlaps the full-frame clip. Components whose enter_at_ms already passed
  // render settled, so an early component is late, never lost.
  const gZone = zone && (effMode === 'graphics' || (frame >= settleF * 0.55 && frame >= clipF)) ? zone : null;

  return (
    <AbsoluteFill style={{ opacity: fadeIn }}>
      {effMode === 'graphics' && <BackgroundTreatment flow={flow} seg={seg} fps={fps} brand={brand} />}
      {showChart && <ChartLayer seg={seg} srcUrl={srcUrl} fps={fps} cam={cam} mode={mode} />}
      {gZone && flow.length > 0 && <GraphicsStack flow={flow} seg={seg} fps={fps} brand={brand} zone={gZone} settleF={settleF} />}
      {showChart && seg._cue && seg._cue.pause && <PauseCue box={chartBox} fps={fps} />}
      {memes.map((c, i) => <MemeCutaway key={`meme${i}`} c={c} fps={fps} assets={assets} />)}
      <BrandBug brand={brand} />
      {/* WP1: same freeze test ChartLayer uses (`playing`). Source footage running
          → burned karaoke line; frozen chart or graphics-only scene → astronaut. */}
      {seg.captions && seg.captions.length > 0 && (
        <Captions captions={seg.captions} fps={fps} brand={brand}
          frozen={!(showChart && isPlaying(seg) && frame < clipF)} />
      )}
      {seg.audio_url && <Audio src={seg.audio_url} />}
      {(seg.sfx || []).map((s, i) => s.url ? (
        <Sequence key={`sfx${i}`} from={ms2f(s.at_ms, fps)} layout="none"><Audio src={s.url} volume={s.gain ?? 0.6} /></Sequence>
      ) : null)}
    </AbsoluteFill>
  );
}

// ── background treatment (kills empty/flat scenes) ──────────────────────────
// The ghost wordmark used to be a flat 360px and ran off the right edge mid-word
// ("FIRST CRAC", "PRECISION"), which reads as a bug rather than a bleed. Shrink it
// until the whole word fits the frame (left:-30 bleed + ~40px of drift/rotation slack).
const GHOST_MAX_FS = 360;
const GHOST_BUDGET = CANVAS_W + 30 - 40;
const _ghostFs = {};   // per-word cache — this runs every frame, measureText does not
function ghostFontSize(text) {
  if (_ghostFs[text] === undefined) {
    const w = measureText({ text, fontFamily: SANS, fontSize: GHOST_MAX_FS, fontWeight: 900, letterSpacing: '-0.04em' }).width;
    _ghostFs[text] = w > GHOST_BUDGET ? Math.floor(GHOST_MAX_FS * GHOST_BUDGET / w) : GHOST_MAX_FS;
  }
  return _ghostFs[text];
}

function BackgroundTreatment({ flow, seg, fps, brand }) {
  const frame = useCurrentFrame();
  const first = flow[0] || {};
  const raw = first.primary || first.title || first.label || (first.value) || seg.phase || '';
  const ghost = String(raw).split(' ').slice(0, 2).join(' ').toUpperCase();
  const glow = 0.10 + 0.03 * Math.sin((frame / fps) / 5 * Math.PI * 2);
  return (
    <AbsoluteFill style={{ pointerEvents: 'none', overflow: 'hidden' }}>
      {/* radial accent glow, breathing */}
      <div style={{ position: 'absolute', top: '-10%', right: '-8%', width: 1100, height: 1100, borderRadius: '50%',
        background: `radial-gradient(circle, rgba(192,83,31,${glow}) 0%, rgba(192,83,31,0) 60%)` }} />
      {/* giant ghost word, slow drift — bleeds off the BOTTOM, never clipped mid-word on the right */}
      {ghost && (
        <div style={{ position: 'absolute', bottom: -40, left: -30, transform: drift(frame, fps, 10, 6, 11) + ' rotate(-4deg)',
          fontFamily: SANS, fontWeight: 900, fontSize: ghostFontSize(ghost), color: brand.primary, opacity: 0.05, whiteSpace: 'nowrap', letterSpacing: '-0.04em' }}>{ghost}</div>
      )}
      {/* hairline rule */}
      <div style={{ position: 'absolute', left: MARGIN, right: MARGIN, top: 96, height: 2, background: brand.border, opacity: 0.7 }} />
    </AbsoluteFill>
  );
}

// V2: meme/reaction cutaway type + aliases — VRE-assigned media insets, rendered as
// a short overlay by MemeCutaway (never part of the flow column).
const MEME_TYPES = ['meme_cutaway', 'meme', 'reaction_clip', 'asset_flash'];
const CUTAWAYS_ENABLED = false;   // Owner ruling 2026-09-22: one presentation, no b-roll

// motion-graphic (non-text) primitive types — used by the hook guard to suppress
// candle_cluster injection when a real visual component is already present.
const GRAPHIC_TYPES = ['concept_block', 'concept_primer', 'teach_block', 'explainer_block', 'primer_card',
  'chart_concept', 'candle_cluster', 'zone_box', 'liquidity_run', 'flow_steps', 'arrow', 'diagram', 'crowd', 'countdown', 'fvg', 'structure_break', 'trade_plan',
  'multi_instrument_series', 'smt_divergence', 'correlated_pair_chart', 'two_chart_comparison',
  'hook_title', 'animated_title', 'title_card', 'chart_thumbnail_flash',
  'myth_buster', 'myth_vs_reality', 'misconception', 'debunk',
  'comparison_split', 'retail_vs_smart', 'two_column', 'side_by_side',
  'process_flow', 'step_sequence', 'workflow', 'four_step', 'sequence_flow',
  'stat_row', 'stats_grid', 'multiple_stats', 'data_row', 'three_stats',
  'concept_preview_icons', 'icon_grid', 'feature_icons', 'concept_icons', 'preview_icons',
  'timer_bar', 'progress_reveal', 'countdown_bar', 'tension_bar',
  'rr_card', 'risk_reward_card', 'rr_display', 'reward_risk'];

// rough intrinsic heights (px) so the stack can auto-fit without DOM measurement
const CB_TYPES = ['concept_block', 'concept_primer', 'teach_block', 'explainer_block', 'primer_card'];

function estHeight(c) {
  if (c.type === 'roadmap' || c.type === 'concept_list') { const n = (c.items || c.rows || []).length || 3; return 50 + n * 70; }
  if (c.type === 'table') { const n = (c.rows || []).length || 3; return n * 62; }
  if (c.type === 'flow_steps') { const n = (c.steps || c.items || []).length || 4; return n > 4 ? 470 : 300; }
  const H = { hook_text: 240, heading: 150, concept_card: 250, callback_card: 200, stat_callout: 240,
    chart_concept: 460, candle_cluster: 460, zone_box: 460, liquidity_run: 460, flow_steps: 300, arrow: 120, diagram: 140,
    crowd: 210, fvg: 460, structure_break: 460, trade_plan: 460,
    multi_instrument_series: 460, smt_divergence: 460, correlated_pair_chart: 460, two_chart_comparison: 460,
    // new library
    hook_title: 220, animated_title: 220, title_card: 220, chart_thumbnail_flash: 220,
    key_rule: 260, rule_card: 260, pro_tip: 260, key_point: 260, critical_rule: 260,
    warning_card: 260, caution_card: 260, mistake_card: 260, dont_do: 260, red_flag: 260,
    key_takeaway: 250, takeaway_card: 250, summary_card: 250, green_card: 250, success_point: 250,
    myth_buster: 340, myth_vs_reality: 340, misconception: 340, debunk: 340,
    comparison_split: 280, retail_vs_smart: 280, two_column: 280, side_by_side: 280,
    checklist: 320, criteria_list: 320, rules_list: 320, entry_checklist: 320, conditions: 320,
    process_flow: 240, step_sequence: 240, workflow: 240, four_step: 240, sequence_flow: 240,
    stat_row: 220, stats_grid: 220, multiple_stats: 220, data_row: 220, three_stats: 220,
    concept_preview_icons: 320, icon_grid: 320, feature_icons: 320, concept_icons: 320, preview_icons: 320,
    benefit_list: 300, bullet_list: 300, value_bridge_text: 300, feature_list: 300, what_you_get: 300,
    open_loop_tease: 200, tease_card: 200, forward_hook: 200, next_video_teaser_card: 200, coming_up: 200,
    rr_card: 340, risk_reward_card: 340, rr_display: 340, reward_risk: 340,
    social_proof: 320, trust_card: 320, join_card: 320, community_card: 320,
    timer_bar: 260, progress_reveal: 260, countdown_bar: 260, tension_bar: 260,
    concept_block: 620, concept_primer: 620, teach_block: 620, explainer_block: 620, primer_card: 620,
    outro_cta: 280, cta_card: 280, cta: 280,
  };
  return H[c.type] || 150;
}
// Real measured height for text-heavy cards (best practice — measure, don't guess),
// so the stack's fit-scale knows the true height and never overflows. Falls back to estHeight.
const CHART_HEIGHT_TYPES = ['chart_concept', 'candle_cluster', 'zone_box', 'liquidity_run', 'fvg', 'structure_break', 'trade_plan',
  'multi_instrument_series', 'smt_divergence', 'correlated_pair_chart', 'two_chart_comparison'];
function measuredHeight(c, width) {
  try {
    // chart graphics render as an SVG at aspect ~470/900 (≈0.522) up to maxWidth 1280, + label
    if (CHART_HEIGHT_TYPES.includes(c.type)) return Math.round(Math.min(width, 1480) * 0.522) + (c.label ? 52 : 0) + 12;
    if (c.type === 'countdown') return 240;
    const avail = Math.max(220, width - 100);
    const lines = (text, fs, fw) => text ? Math.max(1, Math.ceil(measureText({ text: String(text), fontFamily: POPPINS, fontSize: fs, fontWeight: fw }).width / avail)) : 0;
    // WP4: a composite measures as its parts, and its diagram measures as whatever
    // component actually draws it — so the fit-scale sees the real block, not a guess.
    if (CB_TYPES.includes(c.type)) {
      const dia = c.diagram_url ? Math.round(width * 0.52)
        : (c.diagram && c.diagram.type !== 'concept_block') ? measuredHeight(c.diagram, width) : 0;
      return (c.term ? 60 : 0) + lines(c.plain, 46, '700') * 56
        + (c.analogy ? 76 + lines(c.analogy, 38, '500') * 48 : 0) + dia + 60;
    }
    if (c.type === 'concept_card') return 84 + lines(c.title, 56, '700') * 66 + (c.title && c.body ? 18 : 0) + lines(c.body, 40, '400') * 56;
    if (c.type === 'callback_card') return 68 + 48 + lines(c.title, 50, '700') * 60 + lines(c.body, 38, '400') * 53;
    if (c.type === 'heading') { const fs = 96; return lines(c.title || c.primary, Math.min(fs, 96), '900') * 70 + ((c.subtitle || c.secondary) ? 60 : 0); }
    if (c.type === 'hook_text') return lines(c.primary, 96, '900') * 76 + (c.secondary ? 60 : 0);
  } catch (e) {}
  return estHeight(c);
}
const IMPORTANCE_RANK = { critical: 0, primary: 1, secondary: 2 };

// Fitted top-anchored stack: never clips (auto-scales to fit), never jams (slot per item),
// vertically centred when it fits. Replaces the old centre+overflow:hidden approach.
function GraphicsStack({ flow, seg, fps, brand, zone, settleF }) {
  const gap = flow.length >= 4 ? 18 : 28;
  // accurate, deterministic height (measureText for text, geometry for the chart) — memoised so it
  // isn't recomputed every frame. No delayRender/DOM-measure (that blocked the pipeline → OOM).
  const sig = flow.map(c => `${c.type}:${(c.title || '') + (c.body || '') + (c.headline || '') + (c.label || '')}`).join('|') + '#' + Math.round(zone.width);
  const est = React.useMemo(() => flow.reduce((a, c) => a + measuredHeight(c, zone.width), 0) + gap * Math.max(0, flow.length - 1), [sig, gap]);
  const fitScale = Math.min(1, (zone.height * FIT_MARGIN) / Math.max(1, est));
  const usedH = est * fitScale;
  const offsetY = 0;  // B1: top-anchor — no centring gap; bottom band stays free for captions
  const settleMs = settleF ? (settleF / fps) * 1000 : 0;
  // importance tiering: components without an explicit enter time animate in importance order
  // (critical → primary → secondary), but keep their visual stacking order stable.
  const autoIdx = flow.map((c, i) => i).filter(i => flow[i].enter_at_ms == null)
    .sort((a, b) => (IMPORTANCE_RANK[flow[a].importance] ?? 1) - (IMPORTANCE_RANK[flow[b].importance] ?? 1) || a - b);
  const autoTime = {}; autoIdx.forEach((idx, k) => { autoTime[idx] = 150 + k * 420; });
  return (
    <div style={{ position: 'absolute', left: zone.left, top: zone.top, width: zone.width, height: zone.height, overflow: 'visible', ...(DEBUG_ZONE ? { outline: '4px solid red' } : {}) }}>
      {DEBUG_ZONE && (
        <div style={{ position: 'absolute', top: 2, left: 6, fontFamily: 'monospace', fontSize: 18, fontWeight: 700, color: '#c00', background: 'rgba(255,255,255,0.8)', padding: '2px 8px', zIndex: 99999, whiteSpace: 'nowrap' }}>
          {`${seg.canvas_mode}/${seg.phase} | zone ${Math.round(zone.width)}x${Math.round(zone.height)} | est ${Math.round(est)} | fit ${fitScale.toFixed(2)} | n ${flow.length} [${flow.map(c => c.type).join(',')}]`}
        </div>
      )}
      <div style={{ position: 'absolute', top: offsetY, left: 0, width: '100%', transform: `scale(${fitScale})`, transformOrigin: '50% 0',
        display: 'flex', flexDirection: 'column', gap, alignItems: 'stretch' }}>
        {flow.map((c, i) => {
          const baseEnter = (c.enter_at_ms == null) ? autoTime[i] : c.enter_at_ms;
          const cc = { ...c, enter_at_ms: baseEnter + settleMs };
          // D2: no idle wobble here. Motion comes from entrances + (J4) the Timing-Director
          // effect on the component, applied as a deliberate one-shot emphasis via EffectWrap.
          return (
            <EffectWrap key={i} effect={c.effect} settleMs={cc.enter_at_ms} fps={fps}>
              <FlowComponent c={cc} idx={i} seg={seg} fps={fps} brand={brand} zoneW={zone.width * fitScale} />
            </EffectWrap>
          );
        })}
      </div>
    </div>
  );
}

function FlowComponent({ c, idx, seg, fps, brand, zoneW }) {
  // J4: honor the Timing-Director effect hint for the entrance; fall back to the rotating default.
  const kind = EFFECT_KIND[c.effect] || ENTRANCES[idx % ENTRANCES.length];
  const heroDur = idx === 0 ? 640 : 320;             // vary speed: first slow, rest fast
  const p = { c, idx, seg, fps, brand, kind, durMs: heroDur, zoneW };
  switch (c.type) {
    case 'hook_text':      return <HookText {...p} />;
    case 'heading':        return <Heading {...p} />;
    case 'concept_card':   return <ConceptCard {...p} />;
    case 'callback_card':  return <CallbackCard {...p} />;
    case 'roadmap':
    case 'concept_list':   return <Roadmap {...p} />;
    case 'table':          return <TableC {...p} />;
    case 'stat_callout':   return <StatCallout {...p} />;
    // ── chart graphics → ONE coherent D3 ChartConcept (replaces the 6 primitives) ──
    case 'chart_concept':
    case 'candle_cluster':
    case 'zone_box':
    case 'liquidity_run':
    case 'fvg':
    case 'structure_break':
    case 'trade_plan':     return <ChartConcept {...p} />;
    // ── two-instrument comparison → MultiInstrumentSeries (SMT divergence) ──
    case 'multi_instrument_series':
    case 'smt_divergence':
    case 'correlated_pair_chart':
    case 'two_chart_comparison': return <MultiInstrumentSeries {...p} />;
    // ── other motion-graphic primitives ──
    case 'flow_steps':     return <FlowSteps {...p} />;
    case 'arrow':          return <ArrowMark {...p} />;
    case 'crowd':          return <Crowd {...p} />;
    case 'countdown':      return <Countdown {...p} />;
    case 'diagram':        return <Diagram {...p} />;
    // ── new component library ────────────────────────────────────────────────
    case 'hook_title':
    case 'animated_title':
    case 'title_card':
    case 'chart_thumbnail_flash':     return <HookTitle {...p} />;
    case 'key_rule':
    case 'rule_card':
    case 'pro_tip':
    case 'key_point':
    case 'critical_rule':             return <KeyRule {...p} />;
    case 'warning_card':
    case 'caution_card':
    case 'mistake_card':
    case 'dont_do':
    case 'red_flag':                  return <WarningCard {...p} />;
    case 'key_takeaway':
    case 'takeaway_card':
    case 'summary_card':
    case 'green_card':
    case 'success_point':             return <KeyTakeaway {...p} />;
    case 'concept_block':
    case 'concept_primer':
    case 'teach_block':
    case 'explainer_block':
    case 'primer_card':               return <ConceptBlock {...p} />;
    case 'myth_buster':
    case 'myth_vs_reality':
    case 'misconception':
    case 'debunk':                    return <MythBuster {...p} />;
    case 'comparison_split':
    case 'retail_vs_smart':
    case 'two_column':
    case 'side_by_side':              return <ComparisonSplit {...p} />;
    case 'checklist':
    case 'criteria_list':
    case 'rules_list':
    case 'entry_checklist':
    case 'conditions':                return <Checklist {...p} />;
    case 'process_flow':
    case 'step_sequence':
    case 'workflow':
    case 'four_step':
    case 'sequence_flow':             return <ProcessFlow {...p} />;
    case 'stat_row':
    case 'stats_grid':
    case 'multiple_stats':
    case 'data_row':
    case 'three_stats':               return <StatRow {...p} />;
    case 'concept_preview_icons':
    case 'icon_grid':
    case 'feature_icons':
    case 'concept_icons':
    case 'preview_icons':             return <IconGrid {...p} />;
    case 'benefit_list':
    case 'bullet_list':
    case 'value_bridge_text':
    case 'feature_list':
    case 'what_you_get':              return <BenefitList {...p} />;
    case 'open_loop_tease':
    case 'tease_card':
    case 'forward_hook':
    case 'next_video_teaser_card':
    case 'coming_up':                 return <TeaseCallout {...p} />;
    case 'rr_card':
    case 'risk_reward_card':
    case 'rr_display':
    case 'reward_risk':               return <RiskRewardCard {...p} />;
    case 'social_proof':
    case 'trust_card':
    case 'join_card':
    case 'community_card':            return <SocialProof {...p} />;
    case 'timer_bar':
    case 'progress_reveal':
    case 'countdown_bar':
    case 'tension_bar':               return <TimerBar {...p} />;
    case 'outro_cta':
    case 'cta_card':
    case 'cta':                       return <OutroCtaCard {...p} />;
    // V2: meme cutaways are extracted before the flow reaches here (overlay layer);
    // if one slips through, render nothing — never a GenericCard placeholder.
    case 'meme_cutaway':
    case 'meme':
    case 'reaction_clip':
    case 'asset_flash':               return null;
    default:               return <GenericCard {...p} />;
  }
}

// J4: emphasis effects (pulse / zoom_emphasis / highlight) applied AROUND a component's
// settle moment — deliberate, one-shot/decaying (NOT the constant idle bounce we removed).
function EffectWrap({ effect, settleMs, fps, children }) {
  const frame = useCurrentFrame();
  if (!effect || !['pulse', 'zoom_emphasis', 'highlight'].includes(effect)) return children;
  const s = ms2f(settleMs || 0, fps);
  if (effect === 'zoom_emphasis') {
    const k = interpolate(frame, [s, s + ms2f(160, fps), s + ms2f(460, fps)], [1, 1.08, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic) });
    return <div style={{ transform: `scale(${k})`, transformOrigin: 'center' }}>{children}</div>;
  }
  if (effect === 'pulse') {
    const decay = frame < s ? 0 : Math.max(0, 1 - (frame - s) / ms2f(1600, fps));   // a few pulses, then rest
    const k = frame < s ? 1 : 1 + 0.05 * decay * Math.sin(((frame - s) / fps) * 2 * Math.PI * 1.6);
    return <div style={{ transform: `scale(${k})`, transformOrigin: 'center' }}>{children}</div>;
  }
  const g = interpolate(frame, [s, s + ms2f(200, fps), s + ms2f(900, fps)], [0, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });   // highlight glow flash
  return <div style={{ filter: `drop-shadow(0 0 ${18 * g}px rgba(192,83,31,${0.55 * g}))` }}>{children}</div>;
}

// V2: MemeCutaway — a VRE-assigned meme/reaction media inset (pattern interrupt).
// Pops in at enter_at_ms, holds ~1-2s, auto-exits. Image via Img, video via Video.
// Unknown/missing asset name → renders NOTHING (never a blank hijack of the scene).
// V2.2 (Owner ruling 2026-09-22): kind:'broll' is a REAL cutaway — full frame,
// edge to edge, no card/border, the way an editor cuts b-roll. It enters on a
// directional slide (the direction is hashed off the asset url so it varies
// between cutaways but stays deterministic across renders) and pushes out the
// opposite side. Anything else (meme/drive/unset) keeps the original small
// bottom-right corner inset.
function MemeCutaway({ c, fps, assets }) {
  const a = (assets || {})[c.asset];
  if (!a || !a.url) return null;
  const holdMs = Math.min(Math.max(c.duration_ms || 1600, 800), 2500);
  const enterF = ms2f(c.enter_at_ms || 0, fps);
  const totalF = ms2f(holdMs + 240, fps);   // hold + pop-out tail
  return (
    <Sequence from={enterF} durationInFrames={totalF} layout="none">
      <MemeCutawayInner a={a} holdMs={holdMs} fps={fps} kind={c.kind} assetName={c.asset} />
    </Sequence>
  );
}

// b-roll entry directions — picked by a stable hash of the asset url, never at
// random: a Remotion render must produce the same frame every time it runs.
const BROLL_DIRS = [
  { axis: 'X', sign: -1 },   // in from the left
  { axis: 'X', sign:  1 },   // in from the right
  { axis: 'Y', sign: -1 },   // in from the top
  { axis: 'Y', sign:  1 },   // in from the bottom
];
// The animator tags cutaways kind:'drive' even for real b-roll (every asset in
// job pg_20260922_n453ua came through as 'drive'), so the asset NAME is the second
// signal — the library names them broll_*.mp4.
const isBroll = (kind, assetName) => kind === 'broll' || /(^|[\/_-])broll/i.test(String(assetName || ''));
const _hash = (str) => { let h = 0; for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0; return Math.abs(h); };

function MemeCutawayInner({ a, holdMs, fps, kind, assetName }) {
  const frame = useCurrentFrame();   // local to the cutaway Sequence
  const inEnd = ms2f(220, fps);
  const outStart = ms2f(holdMs, fps);
  const k = interpolate(frame, [0, inEnd], [0.6, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.34, 1.56, 0.64, 1) });
  const out = interpolate(frame, [outStart, outStart + ms2f(240, fps)], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.in(Easing.cubic) });
  const isVideo = String(a.media_type || '').startsWith('video');
  const media = isVideo
    ? <Video src={a.url} muted objectFit="cover" style={{ width: '100%', height: '100%' }} />
    : <Img src={a.url} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />;
  if (isBroll(kind, assetName)) {
    const dir = BROLL_DIRS[_hash(String(a.url || '')) % BROLL_DIRS.length];
    const inF = ms2f(360, fps);
    const outF = ms2f(240, fps);                      // must fit the pop-out tail in MemeCutaway
    const ein = interpolate(frame, [0, inF], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
    const eout = interpolate(frame, [outStart, outStart + outF], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.in(Easing.cubic) });
    const off = dir.sign * 100 * ein - dir.sign * 100 * eout;   // in from its side, out the opposite
    return (
      <AbsoluteFill style={{ zIndex: 40, background: '#0E1622', overflow: 'hidden',
        transform: `translate${dir.axis}(${off}%)` }}>
        {media}
      </AbsoluteFill>
    );
  }
  const rot = interpolate(frame, [0, inEnd], [-6, -2], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <div style={{ position: 'absolute', right: 120, bottom: 170, width: 460, height: 340, zIndex: 40,
      transform: `scale(${k * out}) rotate(${rot}deg)`, transformOrigin: 'bottom right', opacity: out,
      borderRadius: 18, overflow: 'hidden', border: '6px solid #FFFFFF',
      boxShadow: '0 18px 60px rgba(20,49,95,0.35)', background: '#0E1622' }}>
      {media}
    </div>
  );
}

// J4: countdown primitive — a 3-2-1 tick that builds tension before a reveal.
function Countdown({ c, fps, brand }) {
  const frame = useCurrentFrame();
  const base = ms2f(c.enter_at_ms || 150, fps);
  const from = Math.max(1, Math.min(9, c.from || c.value || 3));
  const stepF = Math.max(1, ms2f(c.step_ms || 700, fps));
  if (frame < base) return null;
  const idx = Math.floor((frame - base) / stepF);
  const num = Math.max(1, from - idx);
  const into = ((frame - base) % stepF) / stepF;
  const pop = interpolate(into, [0, 0.18, 1], [0.6, 1.12, 1], { extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
  const op = interpolate(into, [0, 0.1, 0.8, 1], [0, 1, 1, 0.5], { extrapolateRight: 'clamp' });
  return (
    <div style={{ width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 220 }}>
      <div style={{ fontFamily: SANS, fontWeight: 900, fontSize: 200, color: brand.accent, transform: `scale(${pop})`, opacity: op, lineHeight: 1 }}>{num}</div>
    </div>
  );
}

function HookText({ c, fps, brand, zoneW }) {
  const base = c.enter_at_ms || 60;
  const fs = fitSize(c.primary, (zoneW || 1500) * 0.96, 900, 104, 140);
  return (
    <div style={{ fontFamily: SANS, fontWeight: 900, fontSize: fs, lineHeight: 1.06, letterSpacing: '-0.03em' }}>
      <div style={{ color: brand.primary }}><KineticText text={c.primary} settleMs={base} fps={fps} kind="rise" perWordMs={85} durMs={460} /></div>
      {c.secondary && <div style={{ color: brand.accent, fontSize: Math.round(fs * 0.62) }}><KineticText text={c.secondary} settleMs={base + 360} fps={fps} kind="rise" perWordMs={70} durMs={420} /></div>}
    </div>
  );
}

function ConceptCard({ c, fps, brand, kind, durMs }) {
  const frame = useCurrentFrame();
  const card = entrance(kind, frame, ms2f(120, fps), fps, durMs);
  const body = entrance('rise', frame, ms2f(c.enter_at_ms || 500, fps), fps, 360);
  return (
    <div style={{ ...card, background: '#FFFFFF', border: `1px solid ${brand.border}`, borderRadius: 24, padding: '42px 50px', boxShadow: '0 14px 40px rgba(11,30,64,0.07)' }}>
      {c.title && <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 56, color: brand.primary, marginBottom: 18 }}>{c.title}</div>}
      {c.screenshot_ref_url && <Img src={c.screenshot_ref_url} style={{ width: '100%', borderRadius: 10, border: '1px solid #CDD4DF', marginBottom: 16 }} />}
      {c.body && <div style={{ ...body, fontFamily: SANS, fontWeight: 400, fontSize: 40, lineHeight: 1.4, color: brand.ink }}>{c.body}</div>}
    </div>
  );
}

// redesigned: no left-edge stripe (AI tell) — a copper "RECALL" chip on top instead
function CallbackCard({ c, fps, brand, kind, durMs }) {
  const frame = useCurrentFrame();
  const card = entrance(kind, frame, ms2f(120, fps), fps, durMs);
  const body = entrance('rise', frame, ms2f(c.enter_at_ms || 500, fps), fps, 360);
  return (
    <div style={{ ...card, background: brand.panel, border: `1px solid ${brand.border}`, borderRadius: 20, padding: '34px 40px' }}>
      <div style={{ display: 'inline-block', background: brand.accent, color: '#fff', fontFamily: MONOS, fontSize: 26, fontWeight: 600, padding: '6px 16px', borderRadius: 8, marginBottom: 18 }}>{c.tag || 'RECALL'}</div>
      <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 50, color: brand.primary }}>{c.title}</div>
      {c.body && <div style={{ ...body, fontFamily: SANS, fontSize: 38, color: brand.ink, marginTop: 14, lineHeight: 1.38 }}>{c.body}</div>}
    </div>
  );
}

// drawn-icon rows + chip number badge (no emoji ☐ boxes, no overlapping ghost numerals)
const stripEmoji = s => String(s || '').replace(/[\u{1F000}-\u{1FFFF}\u{2190}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{2022}]/gu, '').replace(/^\s*[-•☐☑☒]\s*/, '').trim();
function Roadmap({ c, seg, fps, brand }) {
  const frame = useCurrentFrame();
  const rows = (c.items || c.rows || []).slice(0, 10).map(r => typeof r === 'string' ? { label: r } : r);
  const times = itemFrames(rows.length, seg.frameCount, fps, rows.map(r => r.enter_at_ms));
  const fs = rows.length >= 8 ? 34 : rows.length >= 6 ? 40 : rows.length >= 5 ? 46 : 52;
  const fallbackIcons = ['choch', 'order_block', 'liquidity', 'sweep', 'entry', 'check'];
  const iconSz = rows.length >= 8 ? 56 : 72;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: rows.length >= 8 ? 16 : rows.length >= 5 ? 22 : 28 }}>
      {rows.map((r, i) => {
        const e = entrance('slideL', frame, times[i], fps, 360);
        const label = stripEmoji(r.label || r.title);
        return (
          <div key={i} style={{ ...e, display: 'flex', alignItems: 'center', gap: 26 }}>
            <div style={{ flex: 'none', width: iconSz, height: iconSz, borderRadius: 16, background: brand.panel, border: `1px solid ${brand.border}`,
              display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
              <Icon name={r.icon || fallbackIcons[i % fallbackIcons.length]} color={brand.accent} size={40} />
              <div style={{ position: 'absolute', top: -10, left: -10, width: 30, height: 30, borderRadius: '50%', background: brand.primary, color: '#fff',
                fontFamily: SANS, fontWeight: 800, fontSize: 17, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{i + 1}</div>
            </div>
            <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: fs, color: brand.primary, lineHeight: 1.22 }}>{label}</div>
          </div>
        );
      })}
    </div>
  );
}

function TableC({ c, seg, fps, brand }) {
  const frame = useCurrentFrame();
  const rows = (c.rows || []).slice(0, 6);
  const times = itemFrames(rows.length, seg.frameCount, fps);
  return (
    <div style={{ border: `1px solid ${brand.border}`, borderRadius: 14, overflow: 'hidden' }}>
      {rows.map((row, i) => {
        const e = entrance('rise', frame, times[i], fps, 320); const head = i === 0;
        return (
          <div key={i} style={{ ...e, display: 'flex', background: head ? brand.primary : (i % 2 ? '#FFFFFF' : brand.panel) }}>
            {(Array.isArray(row) ? row : [row]).map((cell, j) => (
              <div key={j} style={{ flex: 1, padding: '22px 30px', fontFamily: SANS, fontSize: head ? 38 : 34, fontWeight: head ? 600 : 400, color: head ? '#fff' : brand.ink, fontVariantNumeric: 'tabular-nums', borderLeft: j ? `1px solid ${head ? 'rgba(255,255,255,.15)' : brand.border}` : 'none' }}>{cell}</div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

// number + a proportional fill bar (numbers need visual weight)
function StatCallout({ c, fps, brand, kind, durMs }) {
  const frame = useCurrentFrame();
  const settle = ms2f(c.enter_at_ms || 120, fps);
  const e = entrance('pop', frame, settle, fps, durMs);
  const barW = interpolate(frame, [settle, settle + ms2f(500, fps)], [0, 100], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
  return (
    <div style={{ ...e }}>
      <div style={{ fontFamily: SANS, fontWeight: 900, fontSize: 168, color: brand.accent, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{c.value}</div>
      <div style={{ height: 16, borderRadius: 8, background: brand.border, marginTop: 18, overflow: 'hidden' }}>
        <div style={{ width: `${barW}%`, height: '100%', background: brand.accent }} />
      </div>
      {c.label && <div style={{ fontFamily: SANS, fontSize: 44, color: brand.slate, marginTop: 16 }}>{c.label}</div>}
    </div>
  );
}

function Diagram({ c, fps, brand, kind, durMs }) {
  const frame = useCurrentFrame();
  const e = entrance(kind, frame, ms2f(120, fps), fps, durMs);
  return (
    <div style={{ ...e, background: brand.panel, border: `1px solid ${brand.border}`, borderRadius: 20, padding: '32px 40px', display: 'flex', alignItems: 'center', gap: 24 }}>
      <div style={{ width: 56, height: 56, borderRadius: 14, background: brand.periwinkle, flex: 'none' }} />
      <div style={{ fontFamily: SANS, fontSize: 42, color: brand.primary, fontWeight: 500, lineHeight: 1.3 }}>{c.label || c.shape || ''}</div>
    </div>
  );
}

function GenericCard({ c, fps, brand, kind, durMs }) {
  const frame = useCurrentFrame();
  const e = entrance(kind, frame, ms2f(c.enter_at_ms || 120, fps), fps, durMs);
  return <div style={{ ...e, fontFamily: SANS, fontSize: 42, color: brand.ink, background: brand.panel, border: `1px solid ${brand.border}`, borderRadius: 18, padding: 38 }}>{c.title || c.text || ''}</div>;
}

// section heading — sized to fill the width (fitText), words animate in
function Heading({ c, fps, brand, zoneW }) {
  const base = c.enter_at_ms || 120;
  const fs = fitSize(c.title || c.primary, (zoneW || 1500) * 0.96, 900, 96, 128);
  return (
    <div>
      <div style={{ fontFamily: SANS, fontWeight: 900, fontSize: fs, lineHeight: 1.08, letterSpacing: '-0.02em', color: brand.primary }}>
        <KineticText text={c.title || c.primary} settleMs={base} fps={fps} kind="rise" perWordMs={60} durMs={360} />
      </div>
      {(c.subtitle || c.secondary) && (
        <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: Math.round(fs * 0.5), color: brand.accent, marginTop: 16, lineHeight: 1.24 }}>
          <KineticText text={c.subtitle || c.secondary} settleMs={base + 240} fps={fps} kind="slideR" perWordMs={45} durMs={320} />
        </div>
      )}
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// SVG ICON SET — drawn glyphs (no emoji, no ☐ boxes). Keyed by name.
// ════════════════════════════════════════════════════════════════════════════
function Icon({ name, color, size = 30 }) {
  const s = { width: size, height: size, display: 'block' };
  const st = { fill: 'none', stroke: color, strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' };
  switch ((name || '').toLowerCase()) {
    case 'choch': case 'break': case 'structure':
      return <svg viewBox="0 0 24 24" style={s}><path d="M3 17l5-5 4 3 5-8" {...st} /><path d="M14 7h3v3" {...st} /></svg>;
    case 'order_block': case 'orderblock': case 'block': case 'zone':
      return <svg viewBox="0 0 24 24" style={s}><rect x="4" y="6" width="16" height="9" rx="2" {...st} /><path d="M4 19h16" {...st} opacity="0.5" /></svg>;
    case 'liquidity': case 'pool': case 'liquidity_pool':
      return <svg viewBox="0 0 24 24" style={s}><path d="M12 3c4 5 6 8 6 11a6 6 0 11-12 0c0-3 2-6 6-11z" {...st} /></svg>;
    case 'sweep': case 'liquidity_sweep': case 'stab':
      return <svg viewBox="0 0 24 24" style={s}><path d="M4 12h10" {...st} /><path d="M11 8l5 4-5 4" {...st} /><path d="M19 5v14" {...st} opacity="0.5" /></svg>;
    case 'entry': case 'target': case 'aim':
      return <svg viewBox="0 0 24 24" style={s}><circle cx="12" cy="12" r="8" {...st} /><circle cx="12" cy="12" r="3" {...st} /></svg>;
    case 'trap': case 'retail': case 'warning':
      return <svg viewBox="0 0 24 24" style={s}><path d="M12 4l8 14H4z" {...st} /><path d="M12 10v4" {...st} /><circle cx="12" cy="16.5" r="0.6" fill={color} stroke="none" /></svg>;
    case 'trend_up': case 'bull': case 'up':
      return <svg viewBox="0 0 24 24" style={s}><path d="M4 17l6-6 4 3 6-8" {...st} /><path d="M17 6h3v3" {...st} /></svg>;
    case 'trend_down': case 'bear': case 'down':
      return <svg viewBox="0 0 24 24" style={s}><path d="M4 7l6 6 4-3 6 8" {...st} /><path d="M17 18h3v-3" {...st} /></svg>;
    case 'candle':
      return <svg viewBox="0 0 24 24" style={s}><path d="M9 3v4M9 17v4M15 6v3M15 15v3" {...st} /><rect x="6.5" y="7" width="5" height="10" rx="1" {...st} /><rect x="12.5" y="9" width="5" height="6" rx="1" {...st} /></svg>;
    case 'eye': case 'watch': case 'see':
      return <svg viewBox="0 0 24 24" style={s}><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z" {...st} /><circle cx="12" cy="12" r="3" {...st} /></svg>;
    case 'check': case 'rule': case 'valid':
      return <svg viewBox="0 0 24 24" style={s}><path d="M20 6L9 17l-5-5" {...st} /></svg>;
    default:
      return <svg viewBox="0 0 24 24" style={s}><circle cx="12" cy="12" r="8" {...st} /></svg>;
  }
}

// ── CandleCluster: animated candlesticks that grow in (bodies rise from baseline) ──
function buildCandles(n, bias) {
  const bear = String(bias || '').toLowerCase().includes('bear');
  const out = []; let y = bear ? 0.30 : 0.70;            // start price (0=top,1=bottom in viewBox)
  for (let i = 0; i < n; i++) {
    const reversal = i >= Math.floor(n * 0.6);             // trend then reverse (CHoCH feel)
    const drift = (bear ? (reversal ? -0.06 : 0.07) : (reversal ? 0.06 : -0.07));
    const open = y; let close = Math.min(0.86, Math.max(0.14, y + drift + (Math.sin(i * 1.7) * 0.02)));
    const up = close < open;                               // lower y = higher price = bullish candle
    const hi = Math.min(open, close) - 0.04, lo = Math.max(open, close) + 0.04;
    out.push({ open, close, hi, lo, up }); y = close;
  }
  return out;
}
function CandleCluster({ c, seg, fps, brand, durMs }) {
  const frame = useCurrentFrame();
  const W = 640, H = 320, padX = 30, padTop = 24, padBot = 24;
  const candles = (c.candles && c.candles.length) ? c.candles : buildCandles(c.count || 8, c.bias || seg.chart_bias);
  const n = candles.length, slot = (W - 2 * padX) / n, bw = Math.min(34, slot * 0.52);
  const yOf = v => padTop + v * (H - padTop - padBot);
  const base = ms2f(c.enter_at_ms || 150, fps);
  const label = c.label || c.title;
  return (
    <div style={{ width: '100%', maxWidth: 1480, alignSelf: 'center' }}>
      {label && <div style={{ fontFamily: MONOS, fontWeight: 600, fontSize: 34, letterSpacing: '0.08em', textTransform: 'uppercase', color: brand.slate, marginBottom: 10 }}>{label}</div>}
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', overflow: 'visible' }}>
        {candles.map((cd, i) => {
          const settle = base + ms2f(i * 70, fps);
          const t = interpolate(frame, [settle, settle + ms2f(240, fps)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
          if (t <= 0) return null;
          const x = padX + slot * i + slot / 2;
          const bodyTop = yOf(Math.min(cd.open, cd.close)), bodyBot = yOf(Math.max(cd.open, cd.close));
          const bh = Math.max(4, (bodyBot - bodyTop)) * t, mid = (bodyTop + bodyBot) / 2;
          const col = cd.up ? brand.bull : brand.bear;
          return (
            <g key={i} opacity={t}>
              <line x1={x} y1={yOf(cd.hi)} x2={x} y2={yOf(cd.lo)} stroke={col} strokeWidth="2.4" strokeLinecap="round" opacity={0.85} />
              <rect x={x - bw / 2} y={mid - bh / 2} width={bw} height={bh} rx="2.5" fill={col} />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// ── ZoneBox: an order-block rectangle that draws + glows, with a label tag ──
function ZoneBox({ c, fps, brand, durMs }) {
  const frame = useCurrentFrame();
  const settle = ms2f(c.enter_at_ms || 150, fps);
  const t = interpolate(frame, [settle, settle + ms2f(360, fps)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
  const glow = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin((frame / fps) / 1.2 * Math.PI * 2));
  const W = 600, H = 280;
  return (
    <div style={{ width: '100%', maxWidth: 1200, alignSelf: 'center', opacity: t }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', overflow: 'visible' }}>
        {/* faint candles behind for context */}
        <path d="M40 150 L120 120 L200 170 L280 130" fill="none" stroke={brand.border} strokeWidth="3" strokeLinecap="round" />
        <rect x={60} y={110} width={Math.max(1, 420 * t)} height={90} rx="8"
          fill={`rgba(192,83,31,${0.12 * glow})`} stroke={brand.accent} strokeWidth="2.4" />
        <g transform="translate(60,84)" opacity={t}>
          <rect x="0" y="-22" width={c.label ? 12 + (c.label.length) * 13 : 140} height="34" rx="8" fill={brand.accent} />
          <text x="14" y="1" fontFamily={MONO} fontSize="20" fontWeight="700" fill="#fff" dominantBaseline="middle">{c.label || 'ORDER BLOCK'}</text>
        </g>
      </svg>
    </div>
  );
}

// ── LiquidityRun: dashed liquidity level + a sweep arrow that stabs through & snaps back ──
function LiquidityRun({ c, fps, brand, durMs }) {
  const frame = useCurrentFrame();
  const settle = ms2f(c.enter_at_ms || 150, fps);
  const draw = interpolate(frame, [settle, settle + ms2f(300, fps)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
  // sweep: price stabs above the level then snaps down (the trap)
  const sw = interpolate(frame, [settle + ms2f(420, fps), settle + ms2f(760, fps), settle + ms2f(1100, fps)], [0, 1, 0.55],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic) });
  const W = 600, H = 280, levelY = 120, stabX = 360;
  const stabTop = levelY - 70 * sw;
  return (
    <div style={{ width: '100%', maxWidth: 1200, alignSelf: 'center' }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', overflow: 'visible' }}>
        <line x1={40} y1={levelY} x2={40 + (W - 80) * draw} y2={levelY} stroke={brand.periwinkle} strokeWidth="3" strokeDasharray="8 7" />
        <g opacity={draw}>
          <rect x="40" y={levelY - 30} width="150" height="26" rx="6" fill={brand.primary} />
          <text x="52" y={levelY - 12} fontFamily={MONO} fontSize="17" fontWeight="700" fill="#fff">{c.label || 'LIQUIDITY'}</text>
        </g>
        {/* the stab + snap */}
        <line x1={stabX} y1={levelY + 40} x2={stabX} y2={stabTop} stroke={brand.bear} strokeWidth="6" strokeLinecap="round" />
        <path d={`M${stabX - 12} ${stabTop + 14} L${stabX} ${stabTop} L${stabX + 12} ${stabTop + 14}`} fill="none" stroke={brand.bear} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" opacity={sw} />
      </svg>
    </div>
  );
}

// ── FlowSteps: numbered step cards with drawn icons. Shows ALL steps (wraps to 2 rows > 4) ──
function FlowSteps({ c, fps, brand, seg }) {
  const frame = useCurrentFrame();
  const steps = (c.steps || c.items || []).map(s => typeof s === 'string' ? { label: s } : s);
  if (!steps.length) return null;
  const n = steps.length, wrap = n > 4, perRow = wrap ? Math.ceil(n / 2) : n;
  const basis = `calc(${(100 / perRow).toFixed(2)}% - 16px)`;
  const compact = wrap || n >= 4;
  const ib = compact ? 64 : 88, ic = compact ? 36 : 48, lf = compact ? 24 : 32, sf = compact ? 18 : 24, bd = compact ? 40 : 48;
  const base = ms2f(c.enter_at_ms || 150, fps);
  // D3: reveal one card after another, spread across the segment so each lands as it's
  // mentioned (not all at once). Per-step enter_at_ms wins when the director provides it.
  const segF = (seg && seg.frameCount) || ms2f((seg && seg.duration_ms) || 6000, fps);
  const avail = Math.max(ms2f(1400, fps), segF - base - ms2f(700, fps));
  const stepGap = Math.max(ms2f(440, fps), Math.floor(avail * 0.62 / Math.max(1, n)));
  const fallback = ['choch', 'order_block', 'liquidity', 'sweep', 'entry', 'check', 'trend_up', 'candle'];
  return (
    <div style={{ width: '100%', display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'stretch', gap: 16 }}>
      {steps.map((s, i) => {
        const settle = (s.enter_at_ms != null) ? ms2f(s.enter_at_ms, fps) : base + i * stepGap;
        const e = entrance('rise', frame, settle, fps, 420);  // D2: clean rise (no pop overshoot/bounce)
        return (
          <div key={i} style={{ ...e, position: 'relative', flex: `1 1 ${basis}`, maxWidth: basis, boxSizing: 'border-box', background: '#fff', border: `1.5px solid ${brand.border}`, borderRadius: 20,
            boxShadow: '0 12px 30px rgba(11,30,64,0.08)', padding: compact ? '24px 16px' : '32px 22px', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 12 }}>
            <div style={{ position: 'absolute', top: -bd * 0.42, left: -bd * 0.34, width: bd, height: bd, borderRadius: '50%', background: brand.accent, color: '#fff',
              fontFamily: SANS, fontWeight: 800, fontSize: Math.round(bd * 0.46), display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{i + 1}</div>
            <div style={{ width: ib, height: ib, borderRadius: 16, background: brand.panel, border: `1px solid ${brand.border}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={s.icon || fallback[i % fallback.length]} color={brand.primary} size={ic} />
            </div>
            <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: lf, color: brand.primary, lineHeight: 1.15 }}>{stripEmoji(s.label || s.title)}</div>
            {s.sub && <div style={{ fontFamily: SANS, fontWeight: 400, fontSize: sf, color: brand.slate, lineHeight: 1.3 }}>{stripEmoji(s.sub)}</div>}
          </div>
        );
      })}
    </div>
  );
}

// ── ArrowMark: a directional arrow that draws on ──
function ArrowMark({ c, fps, brand, durMs }) {
  const frame = useCurrentFrame();
  const settle = ms2f(c.enter_at_ms || 150, fps);
  const t = interpolate(frame, [settle, settle + ms2f(360, fps)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
  const down = String(c.dir || '').toLowerCase() === 'down';
  const col = down ? brand.bear : brand.bull;
  return (
    <div style={{ width: '100%', maxWidth: 900, alignSelf: 'center', opacity: t, display: 'flex', alignItems: 'center', gap: 26 }}>
      <Icon name={down ? 'trend_down' : 'trend_up'} color={col} size={56} />
      {c.label && <div style={{ fontFamily: SANS, fontWeight: 800, fontSize: 36, color: col, letterSpacing: '-0.01em' }}>{c.label}</div>}
    </div>
  );
}

// ── Crowd: retail figures that bob, then get FLUSHED OUT + turn bearish (the trap) ──
function Crowd({ c, fps, brand }) {
  const frame = useCurrentFrame();
  const base = ms2f(c.enter_at_ms || 150, fps);
  const n = Math.min(6, c.count || 4);
  const appear = interpolate(frame, [base, base + ms2f(320, fps)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const flushAt = base + ms2f(c.flush_at_ms != null ? c.flush_at_ms : 1500, fps);
  const flush = interpolate(frame, [flushAt, flushAt + ms2f(750, fps)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.in(Easing.cubic) });
  return (
    <div style={{ width: '100%', maxWidth: 1200, alignSelf: 'center' }}>
      {(c.label || flush > 0) && <div style={{ fontFamily: MONOS, fontWeight: 600, fontSize: 34, letterSpacing: '0.08em', textTransform: 'uppercase', color: flush > 0.4 ? brand.bear : brand.slate }}>{flush > 0.4 ? (c.flush_label || 'FLUSHED OUT') : (c.label || 'RETAIL PILES IN')}</div>}
      <div style={{ display: 'flex', gap: 24, justifyContent: 'center', alignItems: 'flex-end', height: 130, marginTop: 14 }}>
        {Array.from({ length: n }).map((_, i) => {
          const bob = Math.sin((frame / fps) * 3 + i * 0.6) * 7 * (1 - flush);
          const col = flush > 0.5 ? brand.bear : brand.bull;
          const tx = flush * (70 + i * 12), ty = flush * 100 - bob, rot = flush * 24;
          return (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', opacity: appear * (1 - flush), transform: `translate(${tx}px, ${ty}px) rotate(${rot}deg)` }}>
              <div style={{ width: 24, height: 24, borderRadius: '50%', background: col }} />
              <div style={{ width: 34, height: 42, borderRadius: '14px 14px 6px 6px', background: col, opacity: 0.9, marginTop: 5 }} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── FairValueGap: an impulse with an unfilled gap highlighted between candles ──
function FairValueGap({ c, fps, brand }) {
  const frame = useCurrentFrame();
  const base = ms2f(c.enter_at_ms || 150, fps);
  const W = 600, H = 300;
  // candle1 (small), candle2 (big impulse), candle3 (small) — gap = c1.high..c3.low
  const cands = [{ x: 150, top: 180, bot: 230, hi: 165, lo: 245 }, { x: 300, top: 95, bot: 200, hi: 80, lo: 210 }, { x: 450, top: 70, bot: 120, hi: 58, lo: 135 }];
  const gTop = 135, gBot = 165; // the imbalance band
  const draw = interpolate(frame, [base, base + ms2f(380, fps)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
  const boxW = interpolate(frame, [base + ms2f(420, fps), base + ms2f(760, fps)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
  return (
    <div style={{ width: '100%', maxWidth: 1200, alignSelf: 'center' }}>
      {c.label && <div style={{ fontFamily: MONOS, fontWeight: 600, fontSize: 34, letterSpacing: '0.08em', textTransform: 'uppercase', color: brand.slate, marginBottom: 10 }}>{c.label}</div>}
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', overflow: 'visible' }}>
        {cands.map((cd, i) => {
          const t = interpolate(frame, [base + ms2f(i * 90, fps), base + ms2f(i * 90 + 240, fps)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
          const bh = (cd.bot - cd.top) * t, mid = (cd.top + cd.bot) / 2;
          return (
            <g key={i} opacity={t}>
              <line x1={cd.x} y1={cd.hi} x2={cd.x} y2={cd.lo} stroke={brand.bull} strokeWidth="2.4" strokeLinecap="round" opacity={0.85} />
              <rect x={cd.x - 17} y={mid - bh / 2} width="34" height={bh} rx="2.5" fill={brand.bull} />
            </g>
          );
        })}
        <rect x={110} y={gTop} width={Math.max(1, 380 * boxW)} height={gBot - gTop} fill="rgba(110,134,201,0.20)" stroke={brand.periwinkle} strokeWidth="2" strokeDasharray="6 5" />
        <g opacity={boxW}>
          <rect x={110} y={gTop - 30} width="64" height="26" rx="6" fill={brand.periwinkle} />
          <text x={122} y={gTop - 12} fontFamily={MONO} fontSize="16" fontWeight="700" fill="#fff">{c.tag || 'FVG'}</text>
        </g>
      </svg>
    </div>
  );
}

// ── StructureBreak: zigzag price that breaks a prior swing — BOS vs CHoCH ──
function StructureBreak({ c, fps, brand }) {
  const frame = useCurrentFrame();
  const base = ms2f(c.enter_at_ms || 150, fps);
  const W = 600, H = 300;
  const choch = String(c.kind || c.label || '').toLowerCase().includes('choch');
  const path = choch ? 'M30 110 L110 70 L190 130 L270 60 L350 150 L470 230' : 'M30 220 L110 160 L190 200 L270 110 L350 150 L470 60';
  const lvl = choch ? 60 : 110; // the swing being broken
  const draw = interpolate(frame, [base, base + ms2f(620, fps)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
  const lineT = interpolate(frame, [base + ms2f(300, fps), base + ms2f(640, fps)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const tagT = interpolate(frame, [base + ms2f(700, fps), base + ms2f(960, fps)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.back(1.6)) });
  const col = choch ? brand.accent : brand.bull;
  return (
    <div style={{ width: '100%', maxWidth: 1200, alignSelf: 'center' }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', overflow: 'visible' }}>
        <line x1={30} y1={lvl} x2={30 + 440 * lineT} y2={lvl} stroke={brand.slate} strokeWidth="2" strokeDasharray="7 6" />
        <path d={path} fill="none" stroke={brand.primary} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" pathLength="1" strokeDasharray="1" strokeDashoffset={1 - draw} />
        <g opacity={tagT} transform={`translate(360, ${lvl - 38}) scale(${0.8 + 0.2 * tagT})`}>
          <rect x="0" y="0" width={choch ? 96 : 70} height="32" rx="8" fill={col} />
          <text x="12" y="22" fontFamily={MONO} fontSize="18" fontWeight="700" fill="#fff">{choch ? 'CHoCH' : 'BOS'}</text>
        </g>
      </svg>
    </div>
  );
}

// ── TradePlan: entry / stop / target with risk:reward zones ──
function TradePlan({ c, fps, brand }) {
  const frame = useCurrentFrame();
  const base = ms2f(c.enter_at_ms || 150, fps);
  const W = 600, H = 300;
  const short = String(c.dir || '').toLowerCase() === 'short' || String(c.dir || '').toLowerCase() === 'down';
  const entry = 160, sl = short ? 100 : 220, tp = short ? 280 : 40;
  const t = interpolate(frame, [base, base + ms2f(420, fps)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
  const grow = interpolate(frame, [base + ms2f(420, fps), base + ms2f(820, fps)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
  const row = (y, color, label) => (
    <g opacity={t}>
      <line x1={60} y1={y} x2={60 + 420 * t} y2={y} stroke={color} strokeWidth="3" />
      <rect x={W - 130} y={y - 16} width="100" height="28" rx="6" fill={color} />
      <text x={W - 118} y={y + 4} fontFamily={MONO} fontSize="16" fontWeight="700" fill="#fff">{label}</text>
    </g>
  );
  return (
    <div style={{ width: '100%', maxWidth: 1200, alignSelf: 'center' }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', overflow: 'visible' }}>
        {/* risk zone (entry→SL) and reward zone (entry→TP) */}
        <rect x={60} y={Math.min(entry, sl)} width={420 * grow} height={Math.abs(entry - sl)} fill="rgba(210,56,79,0.14)" />
        <rect x={60} y={Math.min(entry, tp)} width={420 * grow} height={Math.abs(entry - tp)} fill="rgba(31,157,107,0.14)" />
        {row(sl, brand.bear, 'STOP')}
        {row(entry, brand.primary, 'ENTRY')}
        {row(tp, brand.bull, 'TARGET')}
        <g opacity={grow}>
          <rect x={60} y={tp + (short ? 16 : -44)} width="120" height="30" rx="8" fill={brand.accent} />
          <text x={72} y={tp + (short ? 36 : -24)} fontFamily={MONO} fontSize="17" fontWeight="700" fill="#fff">{c.rr || 'R:R 1:3'}</text>
        </g>
      </svg>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// ChartConcept — ONE coherent, data-driven candlestick chart with the SMC feature
// marked ON it (D3 scales for math, React SVG, all animation via useCurrentFrame).
// Replaces the 6 separate chart primitives. Deterministic synthetic data.
// ════════════════════════════════════════════════════════════════════════════
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// E1: each SMC concept has its OWN correctly-shaped price path (bullish reading; mirrored for
// bearish) plus the exact landmark indices its overlay needs — so the pattern is genuinely
// right on the candles, not a generic series with a label slapped on.
const CONCEPTS = {
  // Break of Structure (continuation): swing high → pullback → decisive close ABOVE it, trend continues
  // more candles so the prior swing high, the higher-low pullback, and the break all read clearly
  bos:             { closes: [0.20, 0.27, 0.35, 0.30, 0.40, 0.49, 0.55, 0.48, 0.41, 0.47, 0.57, 0.66, 0.61, 0.56, 0.64, 0.73, 0.69, 0.79], swingIdx: 6, breakIdx: 10 },
  // Change of Character (reversal): downtrend of lower highs/lows → first break ABOVE the last lower high
  // more candles so the descending lower-highs/lower-lows sequence is unmistakable before the break
  choch:           { closes: [0.80, 0.72, 0.76, 0.65, 0.70, 0.57, 0.62, 0.49, 0.55, 0.42, 0.50, 0.61, 0.58, 0.67, 0.64, 0.73, 0.70, 0.78], swingIdx: 8, breakIdx: 11 },
  // Order Block: the last down candle before the impulsive break-up; that candle's body is the zone
  order_block:     { closes: [0.52, 0.46, 0.42, 0.45, 0.40, 0.36, 0.52, 0.66, 0.75, 0.71, 0.68, 0.74, 0.80],       obIdx: 5,    breakIdx: 8 },
  // Liquidity Sweep: price runs BELOW a prior swing low (long wick grabs stops) then closes back & reverses
  // more candles so the equal-lows liquidity pool builds before the wick sweeps it and reverses
  liquidity_sweep: { closes: [0.62, 0.55, 0.47, 0.52, 0.49, 0.55, 0.51, 0.46, 0.49, 0.50, 0.59, 0.66, 0.63, 0.70, 0.68, 0.74], levelIdx: 2, sweepIdx: 9 },
  // PG HOUSE METHOD (Brain inducement.md v0.6, Owner doc image1, 2026-12-13): POI low (2) -> BOS high 0.70 (6) ->
  // IDM low 0.46 (9, 55% deep, short of the POI) -> reaction 0.64 (11, 45% of the 0.70->0.30 retracement) ->
  // sweep of the IDM (12) -> POI tap (13) -> continuation past the high.
  inducement:      { closes: [0.40, 0.33, 0.26, 0.36, 0.47, 0.58, 0.70, 0.61, 0.52, 0.46, 0.56, 0.64, 0.42, 0.30, 0.45, 0.60, 0.76], inducementIdx: 9, sweepIdx: 12, targetIdx: 2, targetHitIdx: 13, swings: [[2, "low"], [6, "high"], [9, "low"], [11, "high"]] },
  // Same mechanic, other forms (c.variant). Owner doc image3: equal lows stall JUST in front of the POI, both bounces
  // >= 30% of the 0.74->0.30 retracement, wick-equal lows swept straight into the POI.
  inducement_eql:  { closes: [0.42, 0.34, 0.26, 0.38, 0.52, 0.64, 0.74, 0.62, 0.50, 0.44, 0.53, 0.60, 0.51, 0.44, 0.52, 0.59, 0.42, 0.30, 0.46, 0.62, 0.80], eqIdx: [9, 13], sweepIdx: 16, targetIdx: 2, targetHitIdx: 17, swings: [[2, "low"], [6, "high"], [9, "low"], [11, "high"], [13, "low"]] },
  // Owner doc image4 (mirrored): the line forms in the move AWAY from the POI, touch 1 right beside the POI, so
  // breaking the line runs through every touch's stops and delivers price into the POI. Touches wick onto the line.
  // TYPE 2, structural (Owner doc image2): POI candle (4) -> BOS of high 3 (5) -> first pullback INSIDE the impulse = IDM (7)
  // -> new high (9), only CONFIRMED once the IDM is swept (11) -> deeper discount POI tap (12) -> continuation.
  inducement_structural: { closes: [0.30, 0.25, 0.29, 0.34, 0.38, 0.33, 0.28, 0.42, 0.54, 0.64, 0.54, 0.43, 0.58, 0.70, 0.79, 0.70, 0.58, 0.46, 0.36, 0.52, 0.68, 0.86], inducementIdx: 11, sweepIdx: 17, targetIdx: 6, targetHitIdx: 18, bosIdx: 4, breakIdx: 7, highIdx: 14, labelAt: 14, swings: [[4, "high"], [6, "low"], [9, "high"], [11, "low"], [14, "high"]] },
  inducement_trendline: { closes: [0.36, 0.30, 0.22, 0.36, 0.46, 0.40, 0.33, 0.44, 0.54, 0.48, 0.41, 0.52, 0.62, 0.56, 0.49, 0.60, 0.74, 0.62, 0.52, 0.38, 0.29, 0.42, 0.58, 0.78], touchIdx: [6, 10, 14], line: [6, 0.30, 0.02], sweepIdx: 18, targetIdx: 2, targetHitIdx: 20, swings: [[2, "low"], [6, "low"], [10, "low"], [14, "low"], [16, "high"]] },
  // Fair Value Gap: 3-candle imbalance around a displacement candle (gap between c1 & c3)
  fvg:             { closes: [0.38, 0.41, 0.39, 0.43, 0.42, 0.45, 0.63, 0.67, 0.64, 0.69, 0.72],                   gapIdx: 6 },
  // Trade Plan: clean accumulation → breakout; entry/stop/target drawn by R:R ratio (E2)
  trade_plan:      { closes: [0.46, 0.42, 0.48, 0.44, 0.50, 0.46, 0.52, 0.49, 0.55, 0.60, 0.58, 0.64] },
};
function buildConcept(feature, up, seed) {
  const spec = CONCEPTS[feature] || CONCEPTS.bos;
  const rnd = mulberry32((seed | 0) + 1);
  const closes = spec.closes
    .map(v => up ? v : 1 - v)                                   // mirror for a bearish-reading lesson
    .map(v => Math.max(0.08, Math.min(0.92, v + (rnd() - 0.5) * 0.02)));
  const n = closes.length;
  const cands = closes.map((c, i) => {
    const o = i === 0 ? (up ? c - 0.03 : c + 0.03) : closes[i - 1];
    const wick = 0.012 + rnd() * 0.022;
    return { o, c, up: c >= o, hi: Math.min(0.99, Math.max(o, c) + wick), lo: Math.max(0.01, Math.min(o, c) - wick) };
  });
  const marks = { ...spec, n };
  if (feature === 'liquidity_sweep') {
    const lvl = closes[spec.levelIdx], s = spec.sweepIdx;
    if (up) cands[s].lo = Math.max(0.02, lvl - 0.10); else cands[s].hi = Math.min(0.98, lvl + 0.10);
    marks.levelP = lvl;
  }
  if (feature.startsWith('inducement')) {
    // one mechanic, three forms: liquidity between price and the POI is swept on the way INTO the POI.
    const d = up ? 1 : -1, M = v => up ? v : 1 - v;
    const ext = k => up ? k.lo : k.hi, setExt = (k, v) => { if (up) k.lo = v; else k.hi = v; };
    const body = k => up ? Math.min(k.o, k.c) : Math.max(k.o, k.c);
    const keyIdx = spec.eqIdx || spec.touchIdx || [spec.inducementIdx];
    let lineAt;
    if (!spec.eqIdx && !spec.touchIdx) {                 // classic: the level is the inducement swing's WICK, not its close
      const lvl = ext(cands[spec.inducementIdx]); lineAt = () => lvl;
    } else if (spec.eqIdx) {                             // equal = the same wick price exactly (HR-EQUAL-LEVELS-001)
      const [a, b] = spec.eqIdx, eq = up ? Math.min(ext(cands[a]), ext(cands[b])) : Math.max(ext(cands[a]), ext(cands[b]));
      setExt(cands[a], eq); setExt(cands[b], eq); lineAt = () => eq; marks.eqP = eq;
    } else {
      const [i0, v0, sl] = spec.line; lineAt = i => M(v0 + sl * (i - i0));
      spec.touchIdx.forEach(i => setExt(cands[i], lineAt(i)));
    }
    // nothing between the first touch and the sweep may poke through the level/line early
    for (let i = keyIdx[0] + 1; i < spec.sweepIdx; i++) if (!keyIdx.includes(i)) {
      const k = cands[i];
      if (d * (ext(k) - lineAt(i)) < 0.006) setExt(k, up ? Math.min(body(k), lineAt(i) + 0.006) : Math.max(body(k), lineAt(i) - 0.006));
    }
    const s = cands[spec.sweepIdx], t = cands[spec.targetHitIdx], p = cands[spec.targetIdx];
    setExt(s, up ? Math.min(s.lo, lineAt(spec.sweepIdx) - 0.03) : Math.max(s.hi, lineAt(spec.sweepIdx) + 0.03));
    // POI = the origin candle as an order-block zone (wick extreme to body top); the tap reaches INTO it, not past it
    const poiTop = up ? Math.max(p.o, p.c) : Math.min(p.o, p.c), poiBot = ext(p);
    setExt(t, (poiTop + poiBot) / 2);
    marks.lineAt = lineAt; marks.keyIdx = keyIdx; marks.poiTop = poiTop; marks.poiBot = poiBot;
    if (spec.bosIdx != null) { const hiSide = k => up ? k.hi : k.lo; marks.bosP = hiSide(cands[spec.bosIdx]); marks.highP = hiSide(cands[spec.highIdx]); }
  }
  // PG Owner swing rule (2026-12-13, test-swing-rule.mjs): a declared swing candle holds the extreme of its own
  // +-2 window, so no neighbour's random wick steals the peak and moves the swing to the wrong candle.
  if (spec.swings) {
    const own = new Set(spec.swings.map(s => s[0])), lowSide = new Set([...own, spec.sweepIdx, spec.targetHitIdx]);
    for (const [i, s0] of spec.swings) {
      const high = (s0 === 'high') === up, skip = s0 === 'low' ? lowSide : own; // sweep/tap candles own their low-side wick
      for (let j = i - 2; j <= i + 2; j++) if (j >= 0 && j < n && !skip.has(j)) {
        const k = cands[j];
        if (high) k.hi = Math.max(Math.max(k.o, k.c), Math.min(k.hi, cands[i].hi - 0.004));
        else k.lo = Math.min(Math.min(k.o, k.c), Math.max(k.lo, cands[i].lo + 0.004));
      }
    }
  }
  if (feature === 'fvg') {
    const i = spec.gapIdx;
    if (cands[i].up) { cands[i - 1].hi = Math.max(cands[i - 1].o, cands[i - 1].c) + 0.005; cands[i + 1].lo = Math.min(cands[i + 1].o, cands[i + 1].c) - 0.005; }
    else             { cands[i - 1].lo = Math.min(cands[i - 1].o, cands[i - 1].c) - 0.005; cands[i + 1].hi = Math.max(cands[i + 1].o, cands[i + 1].c) + 0.005; }
  }
  return { cands, closes, marks };
}
function featOf(c) {
  if (c.feature) return c.feature;
  switch (c.type) {
    case 'structure_break': return String(c.kind || 'bos').toLowerCase().includes('choch') ? 'choch' : 'bos';
    case 'zone_box': return 'order_block';
    case 'liquidity_run': return 'liquidity_sweep';
    case 'inducement': return 'inducement';
    case 'fvg': return 'fvg';
    case 'trade_plan': return 'trade_plan';
    default: return 'candles';
  }
}
// SVG label tag sized to its text (never clips), centred on (cx, anchored top at ty)
function SvgTag({ cx, ty, text, fill, fs = 19, maxW }) {
  const w = 16 + String(text).length * fs * 0.58, h = fs + 14;
  const x0 = maxW ? Math.max(4, Math.min(maxW - w - 4, cx - w / 2)) : cx - w / 2;
  return (
    <g>
      <rect x={x0} y={ty} width={w} height={h} rx="6" fill={fill} />
      <text x={x0 + w / 2} y={ty + h / 2} fontFamily={MONO} fontSize={fs} fontWeight="700" fill="#fff" textAnchor="middle" dominantBaseline="central">{text}</text>
    </g>
  );
}
function ChartConcept({ c, seg, fps, brand, idx }) {
  const frame = useCurrentFrame();
  const up = String(c.pattern || c.bias || seg.chart_bias || '').toLowerCase().includes('bull');
  const feature = featOf(c);
  // inducement forms (Brain inducement.md v0.6): classic pullback, equal lows/highs, trendline. Same job, other look.
  const v = String(c.variant || c.form || '').toLowerCase();
  const form = feature !== 'inducement' ? feature : /equal|eql|eqh|double|triple/.test(v) ? 'inducement_eql' : /trend/.test(v) ? 'inducement_trendline' : /struct/.test(v) ? 'inducement_structural' : 'inducement';
  const seed = (seg.segment_id || 0) * 7 + (idx || 0);
  const { cands, closes, marks } = React.useMemo(() => buildConcept(form, up, seed), [form, up, seed]);
  const W = 900, H = 470, padX = 44, padTop = 54, padBot = 44, n = cands.length;
  const x = scaleLinear().domain([0, n - 1]).range([padX, W - padX]);
  const y = scaleLinear().domain([0, 1]).range([H - padBot, padTop]);
  const slot = (W - 2 * padX) / (n - 1), bw = Math.min(26, slot * 0.6);
  const base = ms2f(c.enter_at_ms || 150, fps);
  const featStart = base + ms2f(70 * n + 140, fps);
  const draw = interpolate(frame, [featStart, featStart + ms2f(420, fps)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.16, 1, 0.3, 1) });
  const tagT = interpolate(frame, [featStart + ms2f(380, fps), featStart + ms2f(700, fps)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.34, 1.56, 0.64, 1) });

  const overlay = () => {
    if (feature === 'bos' || feature === 'choch') {
      // dashed level at the swing being broken; arrow at the candle that closes through it
      const lvlP = closes[marks.swingIdx], yl = y(lvlP), xb = x(marks.breakIdx), yb2 = y(closes[marks.breakIdx]);
      const col = feature === 'choch' ? brand.accent : brand.bull;
      const label = feature === 'choch' ? 'Change of Character' : 'Break of Structure';
      return (<g>
        <line x1={padX} y1={yl} x2={padX + (W - 2 * padX) * draw} y2={yl} stroke={brand.slate} strokeWidth="2.5" strokeDasharray="8 6" />
        <line x1={xb} y1={yl} x2={xb} y2={yb2} stroke={col} strokeWidth="4" strokeLinecap="round" opacity={draw} />
        {tagT > 0 && <SvgTag cx={xb} ty={Math.min(yl, yb2) - 38} text={label} fill={col} fs={17} maxW={W} />}
      </g>);
    }
    if (feature === 'order_block') {
      const cd = cands[marks.obIdx];
      const yt = y(Math.max(cd.o, cd.c)), yb = y(Math.min(cd.o, cd.c)), x0 = x(marks.obIdx) - slot * 0.7;
      return (<g>
        <rect x={x0} y={yt} width={Math.max(1, (W - padX - x0) * draw)} height={Math.max(8, yb - yt)} fill="rgba(192,83,31,0.14)" stroke={brand.accent} strokeWidth="2.4" />
        {tagT > 0 && <SvgTag cx={x(marks.obIdx)} ty={yt - 38} text="Order Block" fill={brand.accent} fs={17} maxW={W} />}
      </g>);
    }
    if (feature === 'fvg') {
      // imbalance window between candle 1 and candle 3 around the displacement candle
      const i = marks.gapIdx, disp = cands[i].up;
      const a = disp ? y(cands[i - 1].hi) : y(cands[i - 1].lo);
      const b = disp ? y(cands[i + 1].lo) : y(cands[i + 1].hi);
      return (<g>
        <rect x={x(i) - slot * 0.6} y={Math.min(a, b)} width={Math.max(1, slot * 1.9 * draw)} height={Math.abs(b - a)} fill="rgba(110,134,201,0.20)" stroke={brand.periwinkle} strokeWidth="2.2" strokeDasharray="6 5" />
        {tagT > 0 && <SvgTag cx={x(i)} ty={Math.min(a, b) - 36} text="Fair Value Gap" fill={brand.periwinkle} fs={17} maxW={W} />}
      </g>);
    }
    if (feature === 'liquidity_sweep') {
      // level with resting liquidity; a wick spikes through it then price closes back & reverses
      const yl = y(marks.levelP), xs = x(marks.sweepIdx);
      return (<g>
        <line x1={padX} y1={yl} x2={padX + (W - 2 * padX) * draw} y2={yl} stroke={brand.periwinkle} strokeWidth="2.5" strokeDasharray="8 6" />
        <line x1={xs} y1={yl} x2={xs} y2={yl + (up ? 1 : -1) * 34 * tagT} stroke={brand.bear} strokeWidth="5" strokeLinecap="round" />
        {tagT > 0 && <SvgTag cx={xs} ty={up ? yl + 44 : yl - 78} text="Liquidity Sweep" fill={brand.bear} fs={17} maxW={W} />}
      </g>);
    }
    if (feature === 'inducement') {
      // the liquidity (inducement swing / equal lows / trendline) in front of the POI, swept straight into the POI
      const keyIdx = marks.keyIdx, d = up ? 1 : -1, eql = form === 'inducement_eql', tl = form === 'inducement_trendline';
      const i0 = keyIdx[0], i1 = marks.sweepIdx, xa = x(i0), xb = x(i1), ya = y(marks.lineAt(i0)), yb = y(marks.lineAt(i1));
      const xp = x(marks.targetIdx) - slot * 0.5, xt = x(marks.targetHitIdx) + slot * 0.5, yT = y(marks.poiTop), yB = y(marks.poiBot);
      const label = eql ? (up ? 'Equal lows $$$' : 'Equal highs $$$') : tl ? 'Trendline $$$' : 'Inducement';
      // label in open space: a flat level gets it just LEFT of its first point (the level sits right on top of the POI,
      // no room between); a trendline gets it under (over, bearish) the line, starting just past its last touch.
      const LFS = 16, tw = 16 + label.length * LFS * 0.58, th = LFS + 14, tEnd = tl ? keyIdx[keyIdx.length - 1] : 0;
      // structural: the pullback sits mid-impulse (candles both sides), so its label goes under (over, bearish) the level
      const lx = marks.labelAt != null ? x(marks.labelAt) : tl ? x(tEnd) + 16 + tw / 2 : xa - 14 - tw / 2;
      const ly = marks.labelAt != null ? ya + (up ? 3 + th / 2 : -3 - th / 2) : tl ? y(marks.lineAt(tEnd)) + (up ? 14 + th / 2 : -14 - th / 2) : ya;
      const bos = marks.bosIdx != null && (() => {
        const yb0 = y(marks.bosP), yh = y(marks.highP);
        return (<>
          <line x1={x(marks.bosIdx)} y1={yb0} x2={x(marks.breakIdx) + slot * 0.4} y2={yb0} stroke={brand.slate} strokeWidth="2.5" strokeDasharray="8 6" opacity={draw} />
          {tagT > 0 && <><SvgTag cx={(x(marks.bosIdx) + x(marks.breakIdx)) / 2} ty={up ? yb0 - 40 : yb0 + 10} text="BOS" fill={brand.slate} fs={15} maxW={W} />
            <SvgTag cx={x(marks.highIdx)} ty={up ? yh - 42 : yh + 12} text={up ? 'Confirmed high' : 'Confirmed low'} fill={brand.primary} fs={15} maxW={W} /></>}
        </>);
      })();
      return (<g>
        <rect x={xp} y={Math.min(yT, yB)} width={Math.max(1, (xt - xp) * draw)} height={Math.max(6, Math.abs(yB - yT))} fill="rgba(192,83,31,0.14)" stroke={brand.accent} strokeWidth="2" />
        <line x1={xa} y1={ya} x2={xa + (xb - xa) * draw} y2={ya + (yb - ya) * draw} stroke={brand.periwinkle} strokeWidth="2.5" strokeDasharray="8 6" />
        {keyIdx.map(i => <circle key={i} cx={x(i)} cy={y(marks.lineAt(i))} r={6} fill={brand.periwinkle} opacity={draw} />)}
        {bos}
        <line x1={xb} y1={yb} x2={xb} y2={yb + d * 34 * tagT} stroke={brand.bear} strokeWidth="5" strokeLinecap="round" />
        {tagT > 0 && <><SvgTag cx={lx} ty={ly - th / 2} text={label} fill={brand.bear} fs={LFS} maxW={W} /><SvgTag cx={x(marks.targetIdx)} ty={up ? yB + 12 : yB - 46} text="POI" fill={brand.accent} fs={16} maxW={W} /></>}
      </g>);
    }
    if (feature === 'trade_plan') {
      // E2: reward zone = rr x risk zone (default 1:3). Direction from c.dir ('long'/'short');
      // fall back to the pattern bias. Geometry is enforced so the green (reward) band is
      // literally rr times the red (risk) band, and the label reads R:R 1:rr.
      const rr = Math.max(1, Math.round(c.rr || 3));
      const isShort = String(c.dir || '').toLowerCase() === 'short' || (c.dir == null && !up);
      const dir = isShort ? -1 : 1;                 // +1 long (target up), -1 short (target down)
      const risk = 0.085;                            // risk leg as a fraction of the price axis
      const entryP = Math.max(0.30, Math.min(0.70, closes[Math.floor(n * 0.6)]));
      const slP = Math.max(0.04, Math.min(0.96, entryP - dir * risk));
      const tpP = Math.max(0.04, Math.min(0.96, entryP + dir * rr * risk));
      const row = (p, col, lab) => (<g opacity={draw}><line x1={padX} y1={y(p)} x2={W - padX} y2={y(p)} stroke={col} strokeWidth="3" /><SvgTag cx={W - padX - 56} ty={y(p) - 13} text={lab} fill={col} fs={16} /></g>);
      return (<g>
        <rect x={padX} y={Math.min(y(entryP), y(slP))} width={(W - 2 * padX)} height={Math.abs(y(entryP) - y(slP)) * draw} fill="rgba(210,56,79,0.13)" />
        <rect x={padX} y={Math.min(y(entryP), y(tpP))} width={(W - 2 * padX)} height={Math.abs(y(entryP) - y(tpP)) * draw} fill="rgba(31,157,107,0.13)" />
        {row(slP, brand.bear, 'STOP')}{row(entryP, brand.primary, 'ENTRY')}{row(tpP, brand.bull, 'TARGET')}
        {tagT > 0 && <SvgTag cx={padX + 80} ty={y(tpP) + (dir > 0 ? -42 : 32)} text={`R:R 1:${rr}`} fill={brand.accent} />}
      </g>);
    }
    return null;
  };

  return (
    <div style={{ width: '100%', maxWidth: 1480, alignSelf: 'center' }}>
      {c.label && <div style={{ fontFamily: MONOS, fontWeight: 600, fontSize: 30, letterSpacing: '0.06em', textTransform: 'uppercase', color: brand.slate, marginBottom: 12 }}>{c.label}</div>}
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', overflow: 'visible' }}>
        {cands.map((cd, i) => {
          const settle = base + ms2f(i * 70, fps);
          const t = interpolate(frame, [settle, settle + ms2f(220, fps)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.16, 1, 0.3, 1) });
          if (t <= 0) return null;
          const cx = x(i), col = cd.up ? brand.bull : brand.bear;
          const yO = y(cd.o), yC = y(cd.c), top = Math.min(yO, yC), bot = Math.max(yO, yC);
          const mid = (top + bot) / 2, bh = Math.max(3, (bot - top)) * t;
          return (<g key={i} opacity={t}>
            <line x1={cx} y1={y(cd.hi)} x2={cx} y2={y(cd.lo)} stroke={col} strokeWidth="2.2" strokeLinecap="round" opacity={0.85} />
            <rect x={cx - bw / 2} y={mid - bh / 2} width={bw} height={bh} rx="2" fill={col} />
          </g>);
        })}
        {overlay()}
      </svg>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// MultiInstrumentSeries — SMT divergence. Two ChartConcept-shaped panels, side by
// side, same timeframe, each with its own swing-point read, plus the cross-
// instrument comparison drawn on top (smt-divergence.md, SK-smt-divergence-001
// invariants 2-3, `needs_new_claim:multi_instrument_series`). Every other chart
// component in this file draws ONE candle series; SMT cannot be read off one, so
// this is a sibling of `ChartConcept`, not a variant of it — same candle-drawing
// approach (deterministic synthetic data, D3 scales, useCurrentFrame), reused per
// panel rather than shared as one chart.
// ════════════════════════════════════════════════════════════════════════════
// One data set per correlation type: instrument A always confirms with a fresh
// swing extreme; instrument B either fails to confirm (divergence — the taught
// case) or confirms too (used for a same-direction/no-divergence contrast beat).
// `positive`: both instruments normally move together (EUR/USD vs GBP/USD, etc.).
// `negative`: instruments normally move opposite each other (a USD pair vs DXY).
// Each fixture verified by direct arithmetic (mulberry32 is deterministic): A's marked candle
// genuinely exceeds/undercuts A's own prior swing extreme (confirms); B's marked candle genuinely
// does NOT exceed/undercut B's own prior swing extreme (fails to confirm) — the actual divergence
// claim, not just two independent-looking series.
const SMT_SETS = {
  // Bearish SMT: instrument A prints a HIGHER HIGH; instrument B fails to confirm it.
  bearish_positive: {
    a: { closes: [0.42, 0.50, 0.46, 0.58, 0.53, 0.62, 0.57, 0.68, 0.64, 0.77], swingIdx: 3, newIdx: 8, mark: 'high' },
    b: { closes: [0.44, 0.52, 0.48, 0.60, 0.50, 0.55, 0.51, 0.56, 0.52, 0.54], swingIdx: 3, newIdx: 8, mark: 'high' },
    verdict: 'Bearish SMT', confirmSide: 'a', divergeSide: 'b'
  },
  // Bullish SMT: instrument A prints a LOWER LOW; instrument B holds above its own prior low.
  bullish_positive: {
    a: { closes: [0.58, 0.50, 0.54, 0.42, 0.47, 0.38, 0.43, 0.32, 0.36, 0.23], swingIdx: 3, newIdx: 8, mark: 'low' },
    b: { closes: [0.56, 0.48, 0.52, 0.40, 0.50, 0.45, 0.49, 0.44, 0.48, 0.46], swingIdx: 3, newIdx: 8, mark: 'low' },
    verdict: 'Bullish SMT', confirmSide: 'a', divergeSide: 'b'
  },
  // Inverse pair (e.g. a USD pair vs DXY): A makes a new low (bullish for A); DXY (B) should
  // mirror with a new HIGH to confirm dollar strength, but fails to reach its own prior high.
  bullish_negative: {
    a: { closes: [0.58, 0.50, 0.54, 0.42, 0.47, 0.38, 0.43, 0.32, 0.36, 0.23], swingIdx: 3, newIdx: 8, mark: 'low' },
    b: { closes: [0.42, 0.50, 0.46, 0.58, 0.48, 0.53, 0.49, 0.54, 0.50, 0.52], swingIdx: 3, newIdx: 8, mark: 'high' },
    verdict: 'Bullish SMT', confirmSide: 'a', divergeSide: 'b', inverse: true
  },
};
function buildSmtPanel(spec, seed) {
  const rnd = mulberry32((seed | 0) + 1);
  const closes = spec.closes.map(v => Math.max(0.08, Math.min(0.92, v + (rnd() - 0.5) * 0.015)));
  const cands = closes.map((c, i) => {
    const o = i === 0 ? c - 0.03 : closes[i - 1];
    const wick = 0.010 + rnd() * 0.018;
    return { o, c, up: c >= o, hi: Math.min(0.99, Math.max(o, c) + wick), lo: Math.max(0.01, Math.min(o, c) - wick) };
  });
  return { cands, closes };
}
function SmtPanel({ label, spec, seed, role, mark, W, H, padX, padTop, padBot, base, fps, brand, frame, tagT }) {
  const { cands } = React.useMemo(() => buildSmtPanel(spec, seed), [spec, seed]);
  const n = cands.length;
  const x = scaleLinear().domain([0, n - 1]).range([padX, W - padX]);
  const y = scaleLinear().domain([0, 1]).range([H - padBot, padTop]);
  const slot = (W - 2 * padX) / (n - 1), bw = Math.min(20, slot * 0.6);
  const priorCands = cands.slice(0, spec.swingIdx + 1);
  const priorP = mark === 'high' ? Math.max(...priorCands.map((cd) => cd.hi)) : Math.min(...priorCands.map((cd) => cd.lo));
  const newP = mark === 'high' ? cands[spec.newIdx].hi : cands[spec.newIdx].lo;
  const confirmed = role === 'confirm';
  const col = confirmed ? brand.bull : brand.bear;
  const yPrior = y(priorP), yNew = y(newP), xNew = x(spec.newIdx);
  return (
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
        <div style={{ width: 10, height: 10, borderRadius: 5, background: col }} />
        <div style={{ fontFamily: MONOS, fontWeight: 700, fontSize: 22, letterSpacing: '0.06em', textTransform: 'uppercase', color: brand.slate }}>{label}</div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', overflow: 'visible' }}>
        <line x1={padX} y1={yPrior} x2={W - padX} y2={yPrior} stroke={brand.slate} strokeWidth="2" strokeDasharray="7 5" opacity="0.6" />
        {cands.map((cd, i) => {
          const settle = base + ms2f(i * 60, fps);
          const t = interpolate(frame, [settle, settle + ms2f(200, fps)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.16, 1, 0.3, 1) });
          if (t <= 0) return null;
          const cx = x(i), ccol = cd.up ? brand.bull : brand.bear;
          const yO = y(cd.o), yC = y(cd.c), top = Math.min(yO, yC), bot = Math.max(yO, yC);
          const mid = (top + bot) / 2, bh = Math.max(3, (bot - top)) * t;
          return (<g key={i} opacity={t}>
            <line x1={cx} y1={y(cd.hi)} x2={cx} y2={y(cd.lo)} stroke={ccol} strokeWidth="2" strokeLinecap="round" opacity={0.85} />
            <rect x={cx - bw / 2} y={mid - bh / 2} width={bw} height={bh} rx="2" fill={ccol} />
          </g>);
        })}
        <line x1={xNew - slot * 0.4} y1={yNew} x2={xNew + slot * 0.4} y2={yNew} stroke={col} strokeWidth="3.5" strokeLinecap="round" opacity={tagT} />
        {tagT > 0 && <SvgTag cx={xNew} ty={mark === 'high' ? yNew - 42 : yNew + 14} text={confirmed ? 'Confirms' : 'No Confirm'} fill={col} fs={15} maxW={W} />}
      </svg>
    </div>
  );
}
function MultiInstrumentSeries({ c, seg, fps, brand, idx }) {
  const frame = useCurrentFrame();
  const setKey = SMT_SETS[c.smt_case] ? c.smt_case : (String(c.pattern || c.bias || seg.chart_bias || '').toLowerCase().includes('bull') ? 'bullish_positive' : 'bearish_positive');
  const spec = SMT_SETS[setKey];
  const seed = (seg.segment_id || 0) * 7 + (idx || 0);
  const W = 440, H = 470, padX = 30, padTop = 54, padBot = 44;
  const base = ms2f(c.enter_at_ms || 150, fps);
  const n = spec.a.closes.length;
  const featStart = base + ms2f(60 * n + 160, fps);
  const tagT = interpolate(frame, [featStart, featStart + ms2f(380, fps)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.34, 1.56, 0.64, 1) });
  const verdictT = interpolate(frame, [featStart + ms2f(300, fps), featStart + ms2f(650, fps)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.back(1.5)) });
  const labelA = c.instrument_a || 'Instrument A';
  const labelB = c.instrument_b || (spec.inverse ? 'Instrument B (inverse)' : 'Instrument B');
  return (
    <div style={{ width: '100%', maxWidth: 1480, alignSelf: 'center' }}>
      {c.label && <div style={{ fontFamily: MONOS, fontWeight: 600, fontSize: 30, letterSpacing: '0.06em', textTransform: 'uppercase', color: brand.slate, marginBottom: 12 }}>{c.label}</div>}
      <div style={{ display: 'flex', gap: 28 }}>
        <SmtPanel label={labelA} spec={spec.a} seed={seed} role={spec.confirmSide === 'a' ? 'confirm' : 'diverge'} mark={spec.a.mark}
          W={W} H={H} padX={padX} padTop={padTop} padBot={padBot} base={base} fps={fps} brand={brand} frame={frame} tagT={tagT} />
        <SmtPanel label={labelB} spec={spec.b} seed={seed + 1} role={spec.divergeSide === 'b' ? 'diverge' : 'confirm'} mark={spec.b.mark}
          W={W} H={H} padX={padX} padTop={padTop} padBot={padBot} base={base} fps={fps} brand={brand} frame={frame} tagT={tagT} />
      </div>
      {verdictT > 0 && (
        <div style={{ marginTop: 16, textAlign: 'center', transform: `scale(${0.85 + 0.15 * verdictT})`, opacity: verdictT }}>
          <div style={{ display: 'inline-block', fontFamily: MONOS, fontWeight: 700, fontSize: 22, letterSpacing: '0.06em', color: '#fff',
            background: brand.accent, borderRadius: 8, padding: '8px 20px' }}>{c.verdict || spec.verdict} — divergence</div>
        </div>
      )}
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// NEW COMPONENT LIBRARY — 15 components for a rich, always-busy video
// ════════════════════════════════════════════════════════════════════════════

// 1. HookTitle — dramatic opening title with animated copper underline
function HookTitle({ c, fps, brand, zoneW }) {
  const frame = useCurrentFrame();
  const base = c.enter_at_ms || 80;
  const fs = fitSize(c.title || c.primary || '', (zoneW || 1500) * 0.96, 900, 120, 160);
  const lineW = interpolate(frame, [ms2f(base + 400, fps), ms2f(base + 900, fps)], [0, 1],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
  return (
    <div>
      <div style={{ fontFamily: SANS, fontWeight: 900, fontSize: fs, lineHeight: 1.06, letterSpacing: '-0.03em', color: brand.primary }}>
        <KineticText text={c.title || c.primary} settleMs={base} fps={fps} kind="rise" perWordMs={75} durMs={440} />
      </div>
      <div style={{ marginTop: 14, height: 6, borderRadius: 3, background: brand.accent, width: `${lineW * 100}%`, maxWidth: 400 }} />
      {(c.subtitle || c.secondary) && (
        <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: Math.round(fs * 0.40), color: brand.slate, marginTop: 18, lineHeight: 1.3 }}>
          <KineticText text={c.subtitle || c.secondary} settleMs={base + 500} fps={fps} kind="slideR" perWordMs={50} durMs={320} />
        </div>
      )}
    </div>
  );
}

// 2. KeyRule — navy card for the main moment of a theory segment
function KeyRule({ c, fps, brand, kind, durMs }) {
  const frame = useCurrentFrame();
  const settle = ms2f(c.enter_at_ms || 120, fps);
  const card = entrance(kind, frame, settle, fps, durMs);
  const body = entrance('rise', frame, ms2f((c.enter_at_ms || 120) + 400, fps), fps, 360);
  return (
    <div style={{ ...card, background: brand.primary, borderRadius: 20, padding: '36px 44px', position: 'relative', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 8, background: brand.accent, borderRadius: '20px 0 0 20px' }} />
      <div style={{ paddingLeft: 22 }}>
        <div style={{ display: 'inline-block', background: brand.accent, color: '#fff', fontFamily: MONOS, fontSize: 24, fontWeight: 700, padding: '5px 14px', borderRadius: 7, marginBottom: 16, letterSpacing: '0.06em' }}>{c.tag || 'KEY RULE'}</div>
        <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 52, color: '#FFFFFF', lineHeight: 1.12 }}>{c.title || c.rule}</div>
        {c.body && <div style={{ ...body, fontFamily: SANS, fontSize: 36, color: 'rgba(255,255,255,0.82)', marginTop: 14, lineHeight: 1.38 }}>{c.body}</div>}
      </div>
    </div>
  );
}

// 3. WarningCard — red caution card with breathing glow
function WarningCard({ c, fps, brand, kind, durMs }) {
  const frame = useCurrentFrame();
  const settle = ms2f(c.enter_at_ms || 120, fps);
  const card = entrance(kind, frame, settle, fps, durMs);
  const body = entrance('rise', frame, ms2f((c.enter_at_ms || 120) + 380, fps), fps, 340);
  const glow = 0.06 + 0.04 * Math.sin((frame / fps) * 1.4 * Math.PI * 2);
  return (
    <div style={{ ...card, background: `rgba(210,56,79,${glow + 0.05})`, border: `2px solid rgba(210,56,79,0.5)`, borderRadius: 20, padding: '34px 42px', position: 'relative', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 8, background: brand.bear, borderRadius: '20px 0 0 20px' }} />
      <div style={{ paddingLeft: 22 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 14 }}>
          <Icon name="warning" color={brand.bear} size={32} />
          <div style={{ fontFamily: MONOS, fontSize: 24, fontWeight: 700, color: brand.bear, letterSpacing: '0.08em' }}>{c.tag || 'WARNING'}</div>
        </div>
        <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 50, color: brand.ink, lineHeight: 1.12 }}>{c.title || c.mistake}</div>
        {c.body && <div style={{ ...body, fontFamily: SANS, fontSize: 36, color: brand.slate, marginTop: 14, lineHeight: 1.38 }}>{c.body}</div>}
      </div>
    </div>
  );
}

// 4. KeyTakeaway — green confirmation card for end of theory/practice
function KeyTakeaway({ c, fps, brand, kind, durMs }) {
  const frame = useCurrentFrame();
  const settle = ms2f(c.enter_at_ms || 120, fps);
  const card = entrance(kind, frame, settle, fps, durMs);
  const body = entrance('rise', frame, ms2f((c.enter_at_ms || 120) + 360, fps), fps, 340);
  return (
    <div style={{ ...card, background: 'rgba(31,157,107,0.07)', border: '1.5px solid rgba(31,157,107,0.35)', borderRadius: 20, padding: '34px 42px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 14 }}>
        <Icon name="check" color={brand.bull} size={32} />
        <div style={{ fontFamily: MONOS, fontSize: 24, fontWeight: 700, color: brand.bull, letterSpacing: '0.08em' }}>{c.tag || 'KEY TAKEAWAY'}</div>
      </div>
      <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 50, color: brand.primary, lineHeight: 1.12 }}>{c.title || c.takeaway}</div>
      {c.body && <div style={{ ...body, fontFamily: SANS, fontSize: 36, color: brand.ink, marginTop: 14, lineHeight: 1.38 }}>{c.body}</div>}
    </div>
  );
}

// 5. MythBuster — myth slides in (red + animated strikethrough) then reality reveals (green)
// ── WP4: the concept block ──────────────────────────────────────────────────
// The teach beat of the beginner-explainer format: the chart freezes, ONE block
// fires, the chart unfreezes with the mark left on it. Four parts —
//   term    the gold key-term chip (the approved "term lock-in" edit)
//   plain   one plain-English sentence, no jargon
//   analogy the Owner's canonical analogy for this concept
//   diagram a 2D schematic
// — and they are ONE component on purpose. `_maxFlow` (`:244`) caps a non-hook
// segment at 3 focal points and a concept block wants four elements; the plan's
// ruling is that the cap is what stops the frame becoming a wall, so the block
// is composed, not exempted. It occupies exactly one slot.
//
// The diagram slot draws NOTHING new: it is either a Concept Library asset
// (`diagram_url`, once that stage exists) or any existing registry component
// spec (`diagram: {type:'zone_box', ...}`), rendered through FlowComponent. A
// nested concept_block is refused — a block inside a block is not a diagram.
//
// Parts appear in reading order with a real gap between them, because the
// voiceover is speaking each one. `stagger_ms` overrides the default pacing.
const CB_STEPS = [0, 700, 1500, 2400];

function ConceptBlock({ c, idx, seg, fps, brand, zoneW }) {
  const frame = useCurrentFrame();
  const base = c.enter_at_ms || 150;
  const step = c.stagger_ms || CB_STEPS;
  const at = (i) => entrance(i === 0 ? 'pop' : 'rise', frame, ms2f(base + (step[i] ?? CB_STEPS[i]), fps), fps, i === 0 ? 420 : 460);
  const dia = (c.diagram && c.diagram.type !== 'concept_block') ? c.diagram : null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {c.term && (
        <div style={{ ...at(0), alignSelf: 'flex-start', background: brand.accent, color: '#FFFFFF', borderRadius: 10,
          padding: '8px 20px', fontFamily: MONOS, fontSize: 24, fontWeight: 700, letterSpacing: '0.10em', textTransform: 'uppercase' }}>
          {c.term}
        </div>
      )}
      {c.plain && (
        <div style={{ ...at(1), fontFamily: SANS, fontWeight: 700, fontSize: 46, lineHeight: 1.18, color: brand.ink }}>
          {c.plain}
        </div>
      )}
      {c.analogy && (
        <div style={{ ...at(2), background: brand.panel, borderLeft: `6px solid ${brand.accent}`, borderRadius: '0 14px 14px 0', padding: '22px 28px' }}>
          <div style={{ fontFamily: MONOS, fontSize: 20, fontWeight: 700, color: brand.slate, letterSpacing: '0.08em', marginBottom: 8 }}>LIKE THIS</div>
          <div style={{ fontFamily: SANS, fontWeight: 500, fontSize: 38, lineHeight: 1.25, color: brand.primary }}>{c.analogy}</div>
        </div>
      )}
      {c.diagram_url ? (
        <div style={{ ...at(3) }}><Img src={c.diagram_url} style={{ width: '100%', objectFit: 'contain' }} /></div>
      ) : dia ? (
        <div style={{ ...at(3) }}>
          <FlowComponent c={{ ...dia, enter_at_ms: base + (step[3] ?? CB_STEPS[3]) }} idx={idx + 1} seg={seg} fps={fps} brand={brand} zoneW={zoneW} />
        </div>
      ) : null}
    </div>
  );
}

function MythBuster({ c, fps, brand }) {
  const frame = useCurrentFrame();
  const base = ms2f(c.enter_at_ms || 150, fps);
  const mythE    = entrance('slideL', frame, base, fps, 420);
  const realityE = entrance('slideR', frame, base + ms2f(1800, fps), fps, 420);
  const strikeW  = interpolate(frame, [base + ms2f(600, fps), base + ms2f(1100, fps)], [0, 1],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <div style={{ ...mythE, background: 'rgba(210,56,79,0.07)', border: '1.5px solid rgba(210,56,79,0.3)', borderRadius: 16, padding: '26px 34px', position: 'relative' }}>
        <div style={{ fontFamily: MONOS, fontSize: 22, fontWeight: 700, color: brand.bear, letterSpacing: '0.08em', marginBottom: 10 }}>MYTH</div>
        <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 44, color: brand.ink, lineHeight: 1.15, position: 'relative' }}>
          {c.myth}
          <div style={{ position: 'absolute', left: 0, top: '50%', height: 4, background: brand.bear, borderRadius: 2, width: `${strikeW * 100}%`, pointerEvents: 'none' }} />
        </div>
      </div>
      <div style={{ ...realityE, background: 'rgba(31,157,107,0.07)', border: '1.5px solid rgba(31,157,107,0.3)', borderRadius: 16, padding: '26px 34px' }}>
        <div style={{ fontFamily: MONOS, fontSize: 22, fontWeight: 700, color: brand.bull, letterSpacing: '0.08em', marginBottom: 10 }}>REALITY</div>
        <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 44, color: brand.primary, lineHeight: 1.15 }}>{c.reality}</div>
      </div>
    </div>
  );
}

// 6. ComparisonSplit — two-column panel, slides from opposite sides
function ComparisonSplit({ c, fps, brand }) {
  const frame = useCurrentFrame();
  const base = ms2f(c.enter_at_ms || 150, fps);
  const leftE  = entrance('slideL', frame, base, fps, 420);
  const rightE = entrance('slideR', frame, base + ms2f(260, fps), fps, 420);
  const L = c.left || {}, R = c.right || {};
  return (
    <div style={{ display: 'flex', gap: 22, width: '100%' }}>
      <div style={{ ...leftE, flex: 1, background: 'rgba(210,56,79,0.07)', border: '1.5px solid rgba(210,56,79,0.28)', borderRadius: 18, padding: '28px 32px' }}>
        <div style={{ fontFamily: MONOS, fontSize: 22, fontWeight: 700, color: brand.bear, letterSpacing: '0.08em', marginBottom: 12 }}>{L.label || 'RETAIL'}</div>
        <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 40, color: brand.ink, lineHeight: 1.22 }}>{L.title}</div>
        {L.body && <div style={{ fontFamily: SANS, fontSize: 32, color: brand.slate, marginTop: 10, lineHeight: 1.35 }}>{L.body}</div>}
      </div>
      <div style={{ ...rightE, flex: 1, background: 'rgba(31,157,107,0.07)', border: '1.5px solid rgba(31,157,107,0.28)', borderRadius: 18, padding: '28px 32px' }}>
        <div style={{ fontFamily: MONOS, fontSize: 22, fontWeight: 700, color: brand.bull, letterSpacing: '0.08em', marginBottom: 12 }}>{R.label || 'SMART MONEY'}</div>
        <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 40, color: brand.ink, lineHeight: 1.22 }}>{R.title}</div>
        {R.body && <div style={{ fontFamily: SANS, fontSize: 32, color: brand.slate, marginTop: 10, lineHeight: 1.35 }}>{R.body}</div>}
      </div>
    </div>
  );
}

// 7. Checklist — items reveal one by one, each with an animated checkmark
function Checklist({ c, fps, brand, seg }) {
  const frame = useCurrentFrame();
  const items = (c.items || c.criteria || c.rules || []).slice(0, 7).map(it => typeof it === 'string' ? { label: it } : it);
  const n = items.length || 1;
  const base = ms2f(c.enter_at_ms || 150, fps);
  const segF = (seg && seg.frameCount) || ms2f(6000, fps);
  const gap = items.every(it => it.enter_at_ms != null)
    ? 0
    : Math.max(ms2f(800, fps), Math.floor((segF - base - ms2f(600, fps)) / Math.max(1, n)));
  const fs = n >= 6 ? 36 : n >= 5 ? 40 : 44;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: n >= 6 ? 18 : 24 }}>
      {items.map((it, i) => {
        const settle = (it.enter_at_ms != null) ? ms2f(it.enter_at_ms, fps) : base + i * gap;
        const rowE = entrance('slideL', frame, settle, fps, 360);
        const checkT = interpolate(frame, [settle, settle + ms2f(260, fps)], [0, 1],
          { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.back(1.6)) });
        return (
          <div key={i} style={{ ...rowE, display: 'flex', alignItems: 'center', gap: 22 }}>
            <div style={{ flex: 'none', width: 48, height: 48, borderRadius: '50%',
              background: `rgba(31,157,107,${0.15 + 0.85 * checkT})`,
              border: `2px solid rgba(31,157,107,${checkT})`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              transform: `scale(${0.6 + 0.4 * checkT})` }}>
              <svg viewBox="0 0 24 24" style={{ width: 24, height: 24, opacity: checkT }}>
                <path d="M20 6L9 17l-5-5" fill="none" stroke={brand.bull} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: fs, color: brand.primary, lineHeight: 1.2, flex: 1 }}>{stripEmoji(it.label || it.title || String(it))}</div>
          </div>
        );
      })}
    </div>
  );
}

// 8. ProcessFlow — horizontal connected steps with animated arrow connectors
function ProcessFlow({ c, fps, brand, seg }) {
  const frame = useCurrentFrame();
  const steps = (c.steps || c.items || []).slice(0, 5).map(s => typeof s === 'string' ? { label: s } : s);
  const n = Math.max(1, steps.length);
  const base = ms2f(c.enter_at_ms || 150, fps);
  const segF = (seg && seg.frameCount) || ms2f(8000, fps);
  const stepGap = Math.max(ms2f(700, fps), Math.floor((segF - base - ms2f(600, fps)) / n));
  const fallbackIcons = ['choch', 'order_block', 'liquidity', 'sweep', 'entry'];
  const fs = n >= 5 ? 26 : 30;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 0, width: '100%', justifyContent: 'center' }}>
      {steps.map((s, i) => {
        const settle = (s.enter_at_ms != null) ? ms2f(s.enter_at_ms, fps) : base + i * stepGap;
        const cardE = entrance('pop', frame, settle, fps, 380);
        const arrowT = i < n - 1 ? interpolate(frame, [settle + ms2f(180, fps), settle + ms2f(500, fps)], [0, 1],
          { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) }) : 0;
        return (
          <React.Fragment key={i}>
            <div style={{ ...cardE, flex: 1, background: '#fff', border: `1.5px solid ${brand.border}`, borderRadius: 16,
              padding: '20px 14px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10,
              boxShadow: '0 8px 20px rgba(11,30,64,0.08)', position: 'relative' }}>
              <div style={{ position: 'absolute', top: -14, left: '50%', transform: 'translateX(-50%)', width: 30, height: 30,
                borderRadius: '50%', background: brand.accent, color: '#fff', fontFamily: SANS, fontWeight: 800, fontSize: 16,
                display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{i + 1}</div>
              <div style={{ width: 52, height: 52, borderRadius: 12, background: brand.panel, border: `1px solid ${brand.border}`,
                display: 'flex', alignItems: 'center', justifyContent: 'center', marginTop: 8 }}>
                <Icon name={s.icon || fallbackIcons[i % fallbackIcons.length]} color={brand.primary} size={30} />
              </div>
              <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: fs, color: brand.primary, textAlign: 'center', lineHeight: 1.2 }}>{stripEmoji(s.label || s.title || '')}</div>
            </div>
            {i < n - 1 && (
              <div style={{ flex: 'none', width: 32, display: 'flex', justifyContent: 'center', opacity: arrowT }}>
                <svg viewBox="0 0 24 12" style={{ width: 28, height: 14 }}>
                  <path d="M0 6h18M14 2l6 4-6 4" fill="none" stroke={brand.accent} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

// 9. StatRow — 2–4 stats side by side, each with fill bar
function StatRow({ c, fps, brand }) {
  const frame = useCurrentFrame();
  const stats = (c.stats || c.items || []).slice(0, 4).map(s => typeof s === 'string' ? { value: s } : s);
  if (!stats.length) return null;
  const base = ms2f(c.enter_at_ms || 150, fps);
  return (
    <div style={{ display: 'flex', gap: 22, width: '100%' }}>
      {stats.map((s, i) => {
        const settle = base + ms2f(i * 380, fps);
        const e = entrance('pop', frame, settle, fps, 400);
        const barW = interpolate(frame, [settle, settle + ms2f(550, fps)], [0, 100],
          { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
        return (
          <div key={i} style={{ ...e, flex: 1, background: '#fff', border: `1.5px solid ${brand.border}`, borderRadius: 18, padding: '28px 24px', textAlign: 'center', boxShadow: '0 8px 22px rgba(11,30,64,0.07)' }}>
            <div style={{ fontFamily: SANS, fontWeight: 900, fontSize: 80, color: brand.accent, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{s.value}</div>
            {s.label && <div style={{ fontFamily: SANS, fontSize: 30, color: brand.slate, marginTop: 8, lineHeight: 1.3 }}>{s.label}</div>}
            <div style={{ height: 6, borderRadius: 3, background: brand.border, marginTop: 14, overflow: 'hidden' }}>
              <div style={{ width: `${barW}%`, height: '100%', background: brand.accent }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

// 10. IconGrid — concept preview tiles that pop in staggered
function IconGrid({ c, fps, brand }) {
  const frame = useCurrentFrame();
  const items = (c.items || []).slice(0, 10).map(it => typeof it === 'string' ? { label: it } : it);
  const n = Math.max(1, items.length);
  const perRow = n <= 3 ? n : n <= 6 ? Math.ceil(n / 2) : 3;
  const base = ms2f(c.enter_at_ms || 150, fps);
  const fallbackIcons = ['choch', 'order_block', 'liquidity', 'sweep', 'entry', 'check'];
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, justifyContent: 'center' }}>
      {items.map((it, i) => {
        const e = entrance('pop', frame, base + ms2f(i * 240, fps), fps, 360);
        return (
          <div key={i} style={{ ...e, flex: `1 1 calc(${100 / perRow}% - 18px)`, maxWidth: `calc(${100 / perRow}% - 18px)`,
            background: '#fff', border: `1.5px solid ${brand.border}`, borderRadius: 18, padding: '22px 16px',
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, boxShadow: '0 8px 22px rgba(11,30,64,0.07)' }}>
            <div style={{ width: 64, height: 64, borderRadius: 14, background: brand.panel, border: `1px solid ${brand.border}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={it.icon || fallbackIcons[i % fallbackIcons.length]} color={brand.primary} size={36} />
            </div>
            <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 30, color: brand.primary, textAlign: 'center', lineHeight: 1.2 }}>{stripEmoji(it.label || it.title || '')}</div>
          </div>
        );
      })}
    </div>
  );
}

// 11. BenefitList — staggered bullet list, default 2.2s per item (keeps CTA/outro alive)
function BenefitList({ c, fps, brand }) {
  const frame = useCurrentFrame();
  const items = (c.items || c.bullets || c.benefits || []).slice(0, 6).map(it => typeof it === 'string' ? { label: it } : it);
  if (!items.length) return null;
  const base = ms2f(c.enter_at_ms || 200, fps);
  const gapF = ms2f(c.gap_ms || 2200, fps);
  const fs = items.length >= 5 ? 36 : 42;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {items.map((it, i) => {
        const settle = (it.enter_at_ms != null) ? ms2f(it.enter_at_ms, fps) : base + i * gapF;
        const e = entrance('slideL', frame, settle, fps, 400);
        return (
          <div key={i} style={{ ...e, display: 'flex', alignItems: 'center', gap: 22 }}>
            <div style={{ width: 14, height: 14, borderRadius: '50%', background: brand.accent, flex: 'none' }} />
            <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: fs, color: brand.primary, lineHeight: 1.2 }}>{stripEmoji(it.label || it.title || String(it))}</div>
          </div>
        );
      })}
    </div>
  );
}

// 12. TeaseCallout — forward-hook / open-loop card with pulsing arrow
function TeaseCallout({ c, fps, brand, kind, durMs }) {
  const frame = useCurrentFrame();
  const settle = ms2f(c.enter_at_ms || 150, fps);
  const card = entrance(kind, frame, settle, fps, durMs);
  const arrowPulse = 0.45 + 0.55 * Math.abs(Math.sin((frame / fps) * 1.8 * Math.PI));
  return (
    <div style={{ ...card, background: brand.panel, border: `2px solid ${brand.accent}`, borderRadius: 18, padding: '28px 38px', display: 'flex', alignItems: 'center', gap: 28 }}>
      <div style={{ flex: 1 }}>
        <div style={{ fontFamily: MONOS, fontSize: 22, fontWeight: 700, color: brand.accent, letterSpacing: '0.07em', marginBottom: 10 }}>{c.tag || 'COMING UP'}</div>
        <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 48, color: brand.primary, lineHeight: 1.15 }}>{c.title || c.text}</div>
        {c.body && <div style={{ fontFamily: SANS, fontSize: 34, color: brand.slate, marginTop: 10, lineHeight: 1.35 }}>{c.body}</div>}
      </div>
      <div style={{ flex: 'none', opacity: arrowPulse }}>
        <Icon name="entry" color={brand.accent} size={56} />
      </div>
    </div>
  );
}

// 13. RiskRewardCard — visual R:R ratio with animating fill bars
function RiskRewardCard({ c, fps, brand, kind, durMs }) {
  const frame = useCurrentFrame();
  const settle = ms2f(c.enter_at_ms || 150, fps);
  const card = entrance(kind, frame, settle, fps, durMs);
  const rr = Math.max(1, Math.round(c.rr || c.ratio || 3));
  const riskW = interpolate(frame, [settle + ms2f(200, fps), settle + ms2f(680, fps)], [0, 100],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
  const rewardW = interpolate(frame, [settle + ms2f(500, fps), settle + ms2f(1100, fps)], [0, 100],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
  return (
    <div style={{ ...card, background: '#fff', border: `1.5px solid ${brand.border}`, borderRadius: 20, padding: '36px 44px', boxShadow: '0 10px 28px rgba(11,30,64,0.08)' }}>
      <div style={{ fontFamily: MONOS, fontSize: 26, fontWeight: 700, color: brand.slate, letterSpacing: '0.06em', marginBottom: 24 }}>RISK : REWARD</div>
      <div style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: SANS, fontSize: 32, fontWeight: 600, color: brand.ink, marginBottom: 8 }}>
          <span>Risk</span><span style={{ color: brand.bear }}>1R</span>
        </div>
        <div style={{ height: 24, borderRadius: 8, background: brand.border, overflow: 'hidden' }}>
          <div style={{ width: `${riskW / rr}%`, height: '100%', background: brand.bear }} />
        </div>
      </div>
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: SANS, fontSize: 32, fontWeight: 600, color: brand.ink, marginBottom: 8 }}>
          <span>Reward</span><span style={{ color: brand.bull }}>{rr}R</span>
        </div>
        <div style={{ height: 24, borderRadius: 8, background: brand.border, overflow: 'hidden' }}>
          <div style={{ width: `${rewardW}%`, height: '100%', background: brand.bull }} />
        </div>
      </div>
      <div style={{ fontFamily: SANS, fontWeight: 900, fontSize: 64, color: brand.accent, textAlign: 'center', marginTop: 24, fontVariantNumeric: 'tabular-nums' }}>1 : {rr}</div>
    </div>
  );
}

// 14. SocialProof — "Join X traders" community card with avatar cluster
function SocialProof({ c, fps, brand, kind, durMs }) {
  const frame = useCurrentFrame();
  const settle = ms2f(c.enter_at_ms || 150, fps);
  const card = entrance(kind, frame, settle, fps, durMs);
  const pulse = 1 + 0.018 * Math.sin((frame / fps) * 1.1 * Math.PI * 2);
  const avatarColors = [brand.accent, brand.primary, brand.periwinkle, brand.bull, brand.bear];
  return (
    <div style={{ ...card, background: brand.panel, border: `1px solid ${brand.border}`, borderRadius: 20, padding: '36px 44px', textAlign: 'center', boxShadow: '0 10px 28px rgba(11,30,64,0.07)' }}>
      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 18 }}>
        {avatarColors.map((col, i) => (
          <div key={i} style={{ width: 52, height: 52, borderRadius: '50%', background: col, border: '3px solid #fff', marginLeft: i ? -16 : 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="eye" color="#fff" size={26} />
          </div>
        ))}
      </div>
      <div style={{ fontFamily: SANS, fontWeight: 900, fontSize: 72, color: brand.accent, transform: `scale(${pulse})`, transformOrigin: 'center', fontVariantNumeric: 'tabular-nums' }}>{c.count || '2,400+'}</div>
      <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 36, color: brand.primary, marginTop: 8 }}>{c.label || 'traders already inside'}</div>
      {c.sub && <div style={{ fontFamily: SANS, fontSize: 30, color: brand.slate, marginTop: 10 }}>{c.sub}</div>}
    </div>
  );
}

// 15. TimerBar — depleting bar that reveals a message when it empties (builds tension)
function TimerBar({ c, fps, brand }) {
  const frame = useCurrentFrame();
  const base = ms2f(c.enter_at_ms || 150, fps);
  const dur  = ms2f(c.duration_ms || 3000, fps);
  const fillT = interpolate(frame, [base, base + dur], [1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic) });
  const revealT = interpolate(frame, [base + dur, base + dur + ms2f(400, fps)], [0, 1],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.back(1.4)) });
  const barE = entrance('rise', frame, base, fps, 300);
  return (
    <div style={{ ...barE }}>
      {c.prompt && <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 46, color: brand.primary, marginBottom: 22, lineHeight: 1.2 }}>{c.prompt}</div>}
      <div style={{ height: 18, borderRadius: 9, background: brand.border, overflow: 'hidden', marginBottom: 24 }}>
        <div style={{ width: `${fillT * 100}%`, height: '100%', background: `linear-gradient(90deg, ${brand.accent}, ${brand.primary})`, borderRadius: 9 }} />
      </div>
      {c.reveal && (
        <div style={{ opacity: revealT, transform: `scale(${0.8 + 0.2 * revealT})`, transformOrigin: 'center', background: brand.primary, borderRadius: 16, padding: '26px 36px' }}>
          <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: 48, color: '#fff', lineHeight: 1.2, textAlign: 'center' }}>{c.reveal}</div>
        </div>
      )}
    </div>
  );
}

// outro_cta rendered as a featured card inside GraphicsStack (navy bg, button, link)
function OutroCtaCard({ c, fps, brand, kind, durMs }) {
  const frame = useCurrentFrame();
  const settle = ms2f(c.enter_at_ms || 120, fps);
  const card = entrance(kind, frame, settle, fps, durMs);
  const btnE = entrance('pop', frame, ms2f((c.enter_at_ms || 120) + 600, fps), fps, 400);
  const pulse = 1 + 0.02 * Math.sin((frame / fps) * 1.3 * Math.PI * 2);
  const headline = c.headline || c.title || c.primary || c.text;
  return (
    <div style={{ ...card, background: brand.primary, borderRadius: 20, padding: '40px 48px', textAlign: 'center' }}>
      {headline && (
        <div style={{ fontFamily: SANS, fontWeight: 800, fontSize: 56, color: '#fff', lineHeight: 1.1 }}>{headline}</div>
      )}
      {c.button && (
        <div style={{ ...btnE, display: 'inline-block', marginTop: 32, background: brand.accent, color: '#fff',
          fontFamily: SANS, fontWeight: 700, fontSize: 38, padding: '18px 44px', borderRadius: 14,
          transform: `${btnE.transform || ''} scale(${pulse})`, boxShadow: '0 14px 40px rgba(192,83,31,0.30)' }}>
          {c.button}
        </div>
      )}
      {c.link && (
        <div style={{ fontFamily: SANS, fontSize: 28, color: 'rgba(255,255,255,0.7)', marginTop: 16 }}>{c.link}</div>
      )}
    </div>
  );
}

function BrandBug({ brand }) {
  return <div style={{ position: 'absolute', bottom: 34, right: 44, fontFamily: SANS, fontWeight: 700, fontSize: 26, color: brand.primary, opacity: 0.3 }}>PipsGravity</div>;
}

// CTA/outro scene — on the SHARED white grid (no navy takeover), dynamic + keep-alive.
function OutroCTA({ c, seg, fps, brand }) {
  const frame = useCurrentFrame();
  const fadeIn = interpolate(frame, [0, 10], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const baseMs = c.enter_at_ms || 120;
  const btn = entrance('pop', frame, ms2f(baseMs + 900, fps), fps, 460);
  const link = entrance('rise', frame, ms2f(baseMs + 1400, fps), fps, 360);
  const pulse = 1 + 0.02 * Math.sin((frame / fps) * 1.3 * Math.PI * 2); // keep-alive breathing
  const fs = fitSize(c.headline, 1520, 900, 104, 132);
  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', opacity: fadeIn }}>
      <div style={{ position: 'absolute', top: '-10%', right: '-8%', width: 1100, height: 1100, borderRadius: '50%', background: 'radial-gradient(circle, rgba(192,83,31,0.10) 0%, rgba(192,83,31,0) 60%)' }} />
      <div style={{ textAlign: 'center', padding: '0 180px', maxWidth: 1560 }}>
        <div style={{ fontFamily: SANS, fontWeight: 900, fontSize: fs, color: brand.primary, lineHeight: 1.1, letterSpacing: '-0.02em' }}>
          <KineticText text={c.headline} settleMs={baseMs} fps={fps} kind="rise" perWordMs={80} durMs={460} />
        </div>
        {c.button && <div style={{ ...btn, display: 'inline-block', marginTop: 44, background: brand.accent, color: '#fff', fontFamily: SANS, fontWeight: 700, fontSize: 42, padding: '22px 52px', borderRadius: 16, transform: `${btn.transform || ''} scale(${pulse})`, boxShadow: '0 14px 40px rgba(192,83,31,0.30)' }}>{c.button}</div>}
        {c.link && <div style={{ ...link, fontFamily: SANS, fontSize: 32, color: brand.slate, marginTop: 24 }}>{c.link}</div>}
        {c.bullets && c.bullets.length > 0 && (
          <div style={{ marginTop: 36, display: 'flex', flexDirection: 'column', gap: 16, alignItems: 'flex-start', maxWidth: 860, margin: '36px auto 0' }}>
            {c.bullets.slice(0, 5).map((b, i) => {
              const bulletE = entrance('slideL', frame, ms2f(baseMs + 1600 + i * 1400, fps), fps, 380);
              return (
                <div key={i} style={{ ...bulletE, display: 'flex', alignItems: 'center', gap: 18 }}>
                  <div style={{ width: 12, height: 12, borderRadius: '50%', background: brand.accent, flex: 'none' }} />
                  <div style={{ fontFamily: SANS, fontWeight: 600, fontSize: 36, color: brand.primary }}>{typeof b === 'string' ? b : (b.label || b.title || '')}</div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <BrandBug brand={brand} />
      {seg.audio_url && <Audio src={seg.audio_url} />}
      {seg.captions && seg.captions.length > 0 && <Captions captions={seg.captions} fps={fps} brand={brand} />}
    </AbsoluteFill>
  );
}

// ── ChartOverlay: draws the approved label library on the frozen real frame ──
// Input: seg.chart.overlay = { frame_url, W, H, crop:[x0,y0,x1,y1], marks:[...] }
// The SOLVER owns anchoring (frame-px points), tag TEXT and timing; this renderer
// only maps frame px → canvas px and styles by `label` id. It never invents a
// target and never reinterprets a claim (02_IMPLEMENTATION_PLAN Phase 6).
// Spec: contracts/chart-rebuild-from-video/label-library/STEP2_GATE_REGISTER.md
const INK = '#E8590C';                           // our single ink (approved mark_colours)
const ZONE_TONE = { demand: '#0FA3B1', supply: '#D6336C' };
// per-label: colour, dashed stroke, box-vs-line for `highlight`, tag side
const LABEL_STYLE = {
  bos:              { dash: 'dash' },
  choch:            { dash: 'dash' },
  liquidity_level:  { dash: 'dash' },
  eqh_eql:          {},
  inducement:       { dash: 'dot' },
  sweep_marker:     {},
  order_block:      { box: true },
  fvg_box:          { box: true, dash: 'dash', colour: '#786EC8' },
  range_box:        { box: true, dash: 'dash', colour: '#8A96A0', tagBelow: true },
  move_arrow:       {},
  expected_path:    { dash: 'dash', slow: true },
  measure_bracket:  {},
  candle_highlight: {},
};
const TAG_BELOW = /^(SSL|EQL|Sell-side|Equal lows|Discount)/;

function markColour(m) {
  const st = LABEL_STYLE[m.label] || {};
  if (st.box) return ZONE_TONE[m.tone] || st.colour || INK;
  return st.colour || INK;
}

function ChartOverlay({ overlay, layer, fps, screen }) {
  const frame = useCurrentFrame();
  const t = (frame / fps) * 1000;
  const [x0, y0, x1, y1] = overlay.crop || [0, 0, overlay.W, overlay.H];
  const cw = Math.max(1, x1 - x0), ch = Math.max(1, y1 - y0);
  const sx = CANVAS_W / cw, sy = CANVAS_H / ch;
  const P = (pt) => [(pt[0] - x0) * sx, (pt[1] - y0) * sy];
  const inCrop = (pt) => pt && pt[0] >= x0 - 1 && pt[0] <= x1 + 1 && pt[1] >= y0 - 1 && pt[1] <= y1 + 1;
  const sp = (v) => v / screen;                  // desired SCREEN px → canvas px at the live inset scale

  // WP2: an already-introduced mark draws complete (`_held`) — the layer accumulates,
  // it never replays an entrance. A mark the solver re-measured for this still is
  // drawn at its NEW point; one it stopped declaring on the same still keeps its
  // last. Declared always wins, so a mark can never double-draw at a seam.
  const heldKeys = new Set((layer && layer.held) || []);
  const carried = (layer && layer.carried) || [];
  const carriedKeys = new Set(carried.map(markKey));
  const all = [
    ...carried.map((m) => ({ ...m, _held: true })),
    ...(overlay.marks || []).filter((m) => !carriedKeys.has(markKey(m)))
      .map((m) => (heldKeys.has(markKey(m)) ? { ...m, _held: true } : m)),
  ];

  // fail closed: a mark whose anchor is missing or outside the crop is skipped.
  const marks = all.filter((m) => {
    const a = m.from && m.from.point, b = m.to && m.to.point;
    if (!a && !b) return false;
    if (a && !inCrop(a)) return false;
    if (b && !inCrop(b)) return false;
    return true;
  });

  const tags = [];
  // a beat's zone box, so that beat's tag can be centred in it rather than stacked on its corner
  const boxes = {};
  for (const m of marks) {
    if (m.kind !== 'highlight' || !(LABEL_STYLE[m.label] || {}).box || !m.from || !m.to) continue;
    const a = P(m.from.point), b = P(m.to.point);
    boxes[(m.id || '').split('.')[0]] = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
  }
  // WP5: box-and-dim. The zone this block is about stays lit and the rest of the chart
  // drops back, so "look HERE" needs no arrow. Only a mark the SOLVER placed can be the
  // hole — the renderer still positions nothing itself (label-library STEP2).
  const dimM = marks.find((m) => m.dim && m.from && m.from.point && m.to && m.to.point);
  let dimEl = null;
  if (dimM) {
    const a = P(dimM.from.point), b = P(dimM.to.point), pad = sp(10);
    const s0 = dimM.at_ms || 0;
    const dp = dimM._held ? 1 : interpolate(t, [s0, s0 + 520], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    const mid = `dim-${dimM.id || dimM.label || 'zone'}`;
    dimEl = (
      <g>
        <defs><mask id={mid}>
          <rect x="0" y="0" width={CANVAS_W} height={CANVAS_H} fill="#FFFFFF" />
          <rect x={Math.min(a[0], b[0]) - pad} y={Math.min(a[1], b[1]) - pad}
            width={Math.abs(b[0] - a[0]) + 2 * pad} height={Math.abs(b[1] - a[1]) + 2 * pad}
            rx={sp(8)} fill="#000000" />
        </mask></defs>
        <rect x="0" y="0" width={CANVAS_W} height={CANVAS_H} fill="#0B1E40" opacity={0.58 * dp} mask={`url(#${mid})`} />
      </g>
    );
  }

  const shapes = marks.map((m, i) => {
    const st = LABEL_STYLE[m.label] || {};
    const col = markColour(m);
    const start = (m.at_ms || 0) + (m.stagger || 0) * 90;
    const dur = st.slow ? 900 : 520;             // dashed/expected marks draw slower (approved motion)
    const p = m._held ? 1 : interpolate(t, [start, start + dur], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
    if (p <= 0) return null;
    const w = sp(3);
    const dashArr = st.dash === 'dot' ? `${sp(2)} ${sp(6)}` : st.dash === 'dash' ? `${sp(12)} ${sp(9)}` : undefined;
    const A = m.from && m.from.point ? P(m.from.point) : null;
    const B = m.to && m.to.point ? P(m.to.point) : null;
    const key = m.id || `m${i}`;

    if (m.kind === 'label') {
      // A zone's tag belongs inside its box (LPR-ZONE-IDENTITY-001); everything else sits beside
      // its anchor. Either way it must clear the thing it names — a tag drawn over the candles it
      // points at hides the evidence the lesson is making the viewer look at.
      const box = st.box && boxes[key.split('.')[0]];
      const at = box ? [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2] : (A || B);
      const below = !box && (st.tagBelow || TAG_BELOW.test(m.text || '') || at[1] < CANVAS_H * 0.14);
      tags.push({ key, x: at[0], y: at[1], below, centred: !!box, col, text: m.text, o: p });
      return null;
    }
    if (m.kind === 'highlight' && (st.box || (A && B && Math.abs(B[1] - A[1]) > sp(10)))) {
      // zone box — wipe in left→right (approved motion)
      const bx = Math.min(A[0], B[0]), by = Math.min(A[1], B[1]);
      const bw = Math.abs(B[0] - A[0]), bh = Math.abs(B[1] - A[1]);
      return (
        <rect key={key} x={bx} y={by} width={Math.max(1, bw * p)} height={bh}
          fill={col} fillOpacity={0.18} stroke={col} strokeWidth={w} strokeDasharray={dashArr} />
      );
    }
    if (m.kind === 'highlight' || m.kind === 'arrow') {
      if (!A || !B) return null;
      const ex = A[0] + (B[0] - A[0]) * p, ey = A[1] + (B[1] - A[1]) * p;   // stroke draw
      const head = m.kind === 'arrow' && p > 0.88 ? arrowHead(A, B, sp(16), col) : null;
      return (
        <g key={key}>
          <line x1={A[0]} y1={A[1]} x2={ex} y2={ey} stroke={col} strokeWidth={w} strokeLinecap="round" strokeDasharray={dashArr} />
          {head}
        </g>
      );
    }
    if (m.kind === 'ring') {
      const at = B || A;
      const pulse = m._held ? 1 : 1 + 0.06 * Math.sin(Math.max(0, t - start - dur) / 120);
      const rx = sp(m.label === 'candle_highlight' ? 26 : 18) * pulse, ry = sp(24) * pulse;
      return (
        <ellipse key={key} cx={at[0]} cy={at[1]} rx={rx} ry={ry} fill="none" stroke={col} strokeWidth={w}
          strokeDasharray={2 * Math.PI * ((rx + ry) / 2)} strokeDashoffset={2 * Math.PI * ((rx + ry) / 2) * (1 - p)} />
      );
    }
    if (m.kind === 'underline') {
      // WP5: the marker underline — one thick, slightly bowed stroke drawn left→right,
      // the companion to `ring` (the marker circle). Both need the solver's two points.
      if (!A || !B) return null;
      const ex = A[0] + (B[0] - A[0]) * p, ey = A[1] + (B[1] - A[1]) * p;
      return (
        <path key={key} fill="none" stroke={col} strokeWidth={sp(9)} strokeLinecap="round" opacity={0.85}
          d={`M ${A[0]} ${A[1]} Q ${(A[0] + ex) / 2} ${(A[1] + ey) / 2 + sp(8)} ${ex} ${ey}`} />
      );
    }
    if (m.kind === 'bracket') {
      if (!A || !B) return null;
      const bx = Math.max(A[0], B[0]) + sp(18), arm = sp(14);
      const yA = A[1], yB = yA + (B[1] - yA) * p;
      return (
        <g key={key} stroke={col} strokeWidth={w} fill="none" strokeLinecap="round">
          <line x1={bx - arm} y1={yA} x2={bx} y2={yA} />
          <line x1={bx} y1={yA} x2={bx} y2={yB} />
          {p > 0.95 && <line x1={bx - arm} y1={B[1]} x2={bx} y2={B[1]} />}
        </g>
      );
    }
    return null;
  });

  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <div style={{ position: 'absolute', left: -x0 * sx, top: -y0 * sy, width: overlay.W * sx, height: overlay.H * sy }}>
        <Img src={overlay.frame_url} style={{ width: '100%', height: '100%' }} />
      </div>
      <svg width={CANVAS_W} height={CANVAS_H} viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`} style={{ position: 'absolute', inset: 0 }}>
        {dimEl}
        {shapes}
      </svg>
      {tags.map((tg) => (
        <div key={tg.key} style={{
          position: 'absolute', left: tg.x, top: tg.y,
          transform: `translate(-50%, ${tg.centred ? '-50%' : tg.below ? '28%' : '-128%'})`,
          opacity: tg.o, fontFamily: SANS, fontWeight: 800, fontSize: sp(34), lineHeight: 1.15,
          color: tg.col, background: '#FFFFFF', border: `${sp(2)}px solid ${tg.col}`,
          borderRadius: sp(8), padding: `${sp(5)}px ${sp(12)}px`, whiteSpace: 'nowrap',
        }}>{tg.text}</div>
      ))}
    </AbsoluteFill>
  );
}

function arrowHead(A, B, size, col) {
  const ang = Math.atan2(B[1] - A[1], B[0] - A[0]);
  const p1 = [B[0] - size * Math.cos(ang - 0.4), B[1] - size * Math.sin(ang - 0.4)];
  const p2 = [B[0] - size * Math.cos(ang + 0.4), B[1] - size * Math.sin(ang + 0.4)];
  return <polygon points={`${B[0]},${B[1]} ${p1[0]},${p1[1]} ${p2[0]},${p2[1]}`} fill={col} />;
}

// WP5: the pause signal. When the footage stops so a concept can be taught, say so —
// an unannounced freeze reads as a stall or a buffering video, not a deliberate beat.
// Screen-level (positioned over the settled chart box) so it does not shrink with an inset.
function PauseCue({ box, fps }) {
  const frame = useCurrentFrame();
  const holdF = ms2f(1600, fps);
  const p = interpolate(frame, [0, ms2f(260, fps)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.back(1.6)) });
  const o = interpolate(frame, [holdF, holdF + ms2f(340, fps)], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  if (o <= 0) return null;
  const s = Math.max(0.5, box ? box.scale : 1);
  const bar = { width: 7 * s, height: 26 * s, background: '#FFFFFF', display: 'block', borderRadius: 2 * s };
  return (
    <div style={{
      position: 'absolute', left: (box ? box.left : 0) + 26 * s, top: (box ? box.top : 0) + 26 * s,
      opacity: o, transform: `scale(${p})`, transformOrigin: 'left top',
      display: 'flex', alignItems: 'center', gap: 12 * s, background: 'rgba(11,30,64,0.88)',
      color: '#FFFFFF', borderRadius: 10 * s, padding: `${9 * s}px ${16 * s}px`,
      fontFamily: SANS, fontWeight: 800, fontSize: 27 * s, letterSpacing: 1.5,
    }}>
      <span style={{ display: 'inline-flex', gap: 5 * s }}><i style={bar} /><i style={bar} /></span>
      PAUSED
    </div>
  );
}

function ChartLayer({ seg, srcUrl, fps, cam, mode }) {
  const frame = useCurrentFrame();
  const chart = seg.chart || {};
  const ov = chart.overlay;
  let scale, cx, cy;
  if (isTaughtChart(seg)) { scale = 1; cx = CANVAS_W / 2; cy = CANVAS_H / 2; }
  else if (cam && cam.from && cam.to) {
    const dur = Math.min(ms2f(cam.duration_ms || 700, fps), seg.frameCount);
    const t = interpolate(frame, [0, dur], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic) });
    const sFrom = cam.from.scale ?? INSET_SCALE_DEFAULT, sTo = cam.to.scale ?? 1;
    const from = resolveCentre(cam.from, sFrom, ov), to = resolveCentre(cam.to, sTo, ov);
    scale = sFrom + (sTo - sFrom) * t; cx = from.cx + (to.cx - from.cx) * t; cy = from.cy + (to.cy - from.cy) * t;
  } else if (mode === 'chart_full') {
    // #5: play full, then at clip end zoom OUT to the inset (no long full-screen freeze).
    const cf = ms2f(((chart.play_to||0) - (chart.play_from||0)) * 1000, fps);
    const zt = interpolate(frame, [cf, cf + ms2f(700, fps)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic) });
    const sTo = INSET_SCALE_DEFAULT, toC = resolveCentre({ anchor: 'center_right' }, sTo);
    scale = 1 + (sTo - 1) * zt;
    cx = CANVAS_W/2 + (toC.cx - CANVAS_W/2) * zt;
    cy = CANVAS_H/2 + (toC.cy - CANVAS_H/2) * zt;
  }
  else { const s = chart.scale || INSET_SCALE_DEFAULT; const c = resolveCentre({ anchor: chart.anchor, landmark: chart.landmark }, s, ov); scale = s; cx = c.cx; cy = c.cy; }

  const playing = isPlaying(seg);
  // WP5: whip on resume. Footage restarting after a teach block gets a fast lateral
  // snap + blur, so the cut back reads as "play" rather than as a jump in the source.
  const whipF = playing && seg._cue && seg._cue.whip ? Math.max(2, ms2f(240, fps)) : 0;
  const wp = whipF ? interpolate(frame, [0, whipF], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) }) : 0;
  // WP5: 1.5x on playing stretches — the Motion Director sends `chart.rate`. The SAME
  // source range (play_from..play_to) is covered in less time; the C5 Freeze below then
  // holds play_to for the remainder, so the freeze seam WP3 validates is untouched.
  const rate = Math.max(0.5, Math.min(3, chart.rate || 1));
  const inset = scale < 0.95;
  // Ken Burns drift on the frozen inset (cinematic, not flat)
  const kb = (!playing && inset) ? 1 + 0.03 * (interpolate(frame, [0, seg.frameCount], [0, 1], { extrapolateRight: 'clamp' })) : 1;
  // (1) A <Freeze frame> target is on the SOURCE clock; the enclosing <Sequence
  // durationInFrames> is this segment's VOICEOVER length. Remotion's Freeze sets the absolute
  // frame to frameToFreeze + relativeFrom but passes the SequenceContext through unchanged, so a
  // target past the segment window puts the <Video> out of range and it renders NOTHING — no
  // error, no warning, clean render log, only the white card left. Clamp into the window.
  // (job pg_20260922_n453ua seg 0: play_to 28s = frame 840 inside a 591-frame segment.)
  const freezeF = (sec) => Math.max(0, Math.min(ms2f((sec || 0) * 1000, fps), (seg.frameCount || 1) - 1));
  // (2) No content, no card. A bordered white box with nothing inside reads as an editing
  // mistake, not as whitespace — draw nothing and let the graphics take the frame.
  const content = playing ? (srcUrl ? (
      <AbsoluteFill>
        {/* C5: hold the last frame so the chart never goes blank when the clip ends before the segment */}
        <Freeze frame={freezeF(chart.play_to)}>
          <Video src={srcUrl} muted objectFit="contain" style={fillVid} />
        </Freeze>
        <Sequence from={0} durationInFrames={Math.max(1, Math.round(ms2f(((chart.play_to||0)-(chart.play_from||0))*1000, fps) / rate))}>
          <Video src={srcUrl} trimBefore={ms2f((chart.play_from||0)*1000, fps)} trimAfter={ms2f((chart.play_to||0)*1000, fps)} playbackRate={rate} muted objectFit="contain" style={fillVid} />
        </Sequence>
      </AbsoluteFill>
    ) : null)
    : chart.overlay && chart.overlay.frame_url ? (
      <ChartOverlay overlay={chart.overlay} layer={seg._layer} fps={fps} screen={scale * kb} />
    ) : chart.freeze_frame_url ? (
      <Img src={chart.freeze_frame_url} style={fill} />
    ) : srcUrl ? (
      <Freeze frame={freezeF(chart.freeze_at)}><Video src={srcUrl} muted objectFit="contain" style={fillVid} /></Freeze>
    ) : null;
  if (!content) return null;
  return (
    <AbsoluteFill style={{ transform: transformStr(scale, cx + wp * CANVAS_W * 0.16, cy), transformOrigin: 'center center', filter: wp > 0.01 ? `blur(${(wp * 16).toFixed(1)}px)` : undefined }}>
      <AbsoluteFill style={{ borderRadius: inset ? 20 : 0, overflow: 'hidden', boxShadow: inset ? '0 20px 60px rgba(11,30,64,0.25)' : 'none', border: inset ? '2px solid #14315F' : 'none', background: '#FFFFFF' }}>
        <AbsoluteFill style={{ transform: `scale(${kb})` }}>
          {content}
        </AbsoluteFill>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

// ── Caption chunking — ONE definition, shared by both caption looks ──────────
// Owner ruling (beginner-explainer design v4 + long-form correction 2026-09-22):
// NO word cap. The ~6-word chunking belongs to SHORT form, where the 1080-wide
// frame forces it. At 1920x1080 a caption line runs to the END OF THE SENTENCE;
// it wraps (burned line) / grows the bubble instead of being cut into pieces.
// ponytail: 24-word safety break for a runaway un-punctuated transcript run.
function captionChunks(captions) {
  const chunks = []; let cur = [];
  captions.forEach(cap => { cur.push(cap); const brk = /[.!?]$/.test(cap.word); if ((brk && cur.length >= 3) || cur.length >= 24) { chunks.push(cur); cur = []; } });
  if (cur.length) chunks.push(cur);
  return chunks;
}

// ── Captions: burned karaoke line while the clip PLAYS; talking-astronaut ────
// bubble while the chart is FROZEN (WP1). `frozen` defaults false so every
// legacy/unaudited call site keeps exactly its current behaviour.
function Captions({ captions, fps, brand, frozen = false }) {
  const frame = useCurrentFrame();
  const sec = frame / fps;
  const chunks = captionChunks(captions);
  let active = 0; chunks.forEach((ch, i) => { if (sec >= ch[0].start) active = i; });
  const chunk = chunks[active] || [];
  if (!captions.length || sec < captions[0].start) return null;
  if (frozen) return <TalkingCaptions captions={captions} chunks={chunks} active={active} sec={sec} fps={fps} brand={brand} />;
  return (
    <AbsoluteFill style={{ pointerEvents: 'none', zIndex: 60 }}>
      <div style={{ position: 'absolute', bottom: 56, left: 96, right: 96, display: 'flex', justifyContent: 'center' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '0 10px', maxWidth: '86%' }}>
          {chunk.map((cap, i) => {
            const on = sec >= cap.start && sec < cap.end;
            const past = sec >= cap.end;
            const sweep = on ? interpolate(sec, [cap.start, cap.start + Math.min(0.25, Math.max(0.08, cap.end - cap.start))], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : (past ? 1 : 0);
            return (
              <span key={i} style={{ position: 'relative', display: 'inline-block', fontFamily: SANS, fontSize: 40, fontWeight: 800,
                color: '#FFFFFF', opacity: past ? 0.82 : 1,
                textShadow: '0 2px 6px rgba(0,0,0,0.55), 0 0 3px rgba(0,0,0,0.95)' }}>
                {/* A1: copper highlight ONLY on the word currently being spoken (no lingering box on past words) */}
                <span style={{ position: 'absolute', left: -4, right: -4, top: 6, bottom: 6, background: brand.accent, opacity: on ? 0.9 : 0, transform: `scaleX(${on ? sweep : 0})`, transformOrigin: 'left center', borderRadius: 4, zIndex: 0 }} />
                <span style={{ position: 'relative', zIndex: 1 }}>{cap.word}</span>
              </span>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
}

// ── TalkingCaptions (WP1) ────────────────────────────────────────────────────
// The approved short-form build (artifact 70183e1f-dc47-45ec-9ef0-98e40647ba01),
// ported to 1920×1080. Round PipsGravity avatar + comic speech bubble; words pop
// in one at a time as spoken. Shown only while the chart is frozen — over playing
// footage the burned karaoke line stays.
//
// Two deliberate departures from the 1080×1920 source, both forced by the frame:
//  1. Every dimension is scaled by frame HEIGHT (CAP_K), per the build plan.
//  2. The bubble hugs its text (auto width, capped) instead of flex:1. At 1920
//     wide a full-width bubble would be ~3× wider than a short line and read as
//     an empty slab; in the portrait original flex:1 already produced a snug box.
//  Fonts use this composition's loaded Poppins, NOT brand.font_body ('Inter') —
//  long form never loads Inter/Oswald, so naming them would fall back to Arial.
//
// NO word cap, NO character cap, NO fixed bubble height, NO overflow:hidden.
// The bubble grows to its line. Truncating caption text is forbidden (Owner v4).
const CAP_K = CANVAS_H / 1920;            // approved spec is 1080×1920 — scale by height
const CAP_AVATAR = Math.round(240 * CAP_K);
const CAP_INK = '#13213A';
const _c01 = (x) => Math.min(1, Math.max(0, x));
// back-out overshoot, 0→1 with a small bounce past 1
const _pop = (p) => { p = _c01(p); const k = 1.9; return 1 + (k + 1) * (p - 1) ** 3 + k * (p - 1) ** 2; };

function TalkingCaptions({ captions, chunks, active, sec, fps, brand }) {
  const gold = brand.accent || '#C9A84C';
  const line = chunks[active] || [];
  const right = active % 2 === 1;                       // lines alternate left/right
  const sinceFirst = (sec - captions[0].start) * fps;   // avatar clock — pops once
  const sinceLine  = (sec - line[0].start) * fps;       // bubble clock — re-pops per line
  const bubbleF    = active === 0 ? sinceLine - 3 : sinceLine;  // first bubble waits for the avatar

  // avatar bobs up on each spoken word
  let bob = 0;
  line.forEach(c => { const d = (sec - c.start) * fps; if (d >= 0 && d < 5) bob = Math.max(bob, 1 - d / 5); });

  return (
    <AbsoluteFill style={{ pointerEvents: 'none', zIndex: 60 }}>
      <div style={{ position: 'absolute', left: 96, right: 96, bottom: 56, display: 'flex',
        flexDirection: right ? 'row-reverse' : 'row', alignItems: 'flex-end',
        justifyContent: 'flex-start', gap: 26 * CAP_K }}>
        <Img
          src={staticFile('assets/avatar/profile_picture.jpg')}
          style={{ flex: 'none', width: CAP_AVATAR, height: CAP_AVATAR, borderRadius: '50%', background: '#FFFFFF',
            border: `${8 * CAP_K}px solid ${gold}`,
            boxShadow: `0 0 0 ${6 * CAP_K}px ${CAP_INK}, 0 ${12 * CAP_K}px ${30 * CAP_K}px rgba(0,0,0,.35)`,
            transform: `scale(${_pop(sinceFirst / 9)}) translateY(${-10 * CAP_K * bob}px)` }}
        />
        <div style={{ position: 'relative', flex: '0 1 auto', maxWidth: '62%', background: '#FFFFFF',
          border: `${6 * CAP_K}px solid ${CAP_INK}`, borderRadius: 44 * CAP_K,
          padding: `${44 * CAP_K}px ${46 * CAP_K}px ${40 * CAP_K}px`,
          boxShadow: `0 ${12 * CAP_K}px ${30 * CAP_K}px rgba(0,0,0,.28)`,
          opacity: _c01(bubbleF / 4),
          transform: `scale(${0.4 + 0.6 * _pop(bubbleF / 9)})`,
          transformOrigin: right ? '100% 100%' : '0 100%' }}>
          {/* tail pointing at the avatar */}
          <div style={{ position: 'absolute', bottom: 34 * CAP_K, [right ? 'right' : 'left']: -30 * CAP_K,
            width: 44 * CAP_K, height: 44 * CAP_K, background: '#FFFFFF',
            borderBottom: `${6 * CAP_K}px solid ${CAP_INK}`,
            [right ? 'borderRight' : 'borderLeft']: `${6 * CAP_K}px solid ${CAP_INK}`,
            transform: right ? 'skewY(28deg) rotate(-18deg)' : 'skewY(-28deg) rotate(18deg)' }} />
          {/* name tag */}
          <div style={{ position: 'absolute', top: -30 * CAP_K, [right ? 'right' : 'left']: 40 * CAP_K,
            background: CAP_INK, color: gold, fontFamily: SANS, fontSize: 30 * CAP_K, fontWeight: 700,
            lineHeight: 1, letterSpacing: 3 * CAP_K, padding: `${12 * CAP_K}px ${22 * CAP_K}px`,
            borderRadius: 12 * CAP_K, textTransform: 'uppercase', whiteSpace: 'nowrap' }}>PipsGravity</div>
          <div style={{ fontFamily: SANS, fontSize: 58 * CAP_K, fontWeight: 800, lineHeight: 1.3, color: CAP_INK }}>
            {line.map((cap, i) => {
              const w = (sec - cap.start) * fps;   // frames since this word was spoken
              return (
                <span key={i} style={{ display: 'inline-block', marginRight: '0.26em',
                  opacity: _c01(w / 3),
                  transform: `translateY(${(1 - _c01(w / 5)) * 18 * CAP_K}px) scale(${0.7 + 0.3 * _pop(w / 6)})` }}>
                  {cap.word}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
}

function LegacySegment({ seg, srcUrl, fps, brand }) {
  if (seg.type === 'live') return <AbsoluteFill><Video src={srcUrl} trimBefore={Math.round(seg.start_time*fps)} trimAfter={Math.round(seg.end_time*fps)} muted objectFit="contain" style={fillVid} /></AbsoluteFill>;
  return (
    <AbsoluteFill>
      {seg.freeze_frame_url ? <Img src={seg.freeze_frame_url} style={fill} /> : <Freeze frame={Math.round(seg.timestamp*fps)}><Video src={srcUrl} muted objectFit="contain" style={fillVid} /></Freeze>}
      {seg.audio_url && <Audio src={seg.audio_url} />}
      {seg.captions && seg.captions.length > 0 && <Captions captions={seg.captions} fps={fps} brand={brand} />}
    </AbsoluteFill>
  );
}
