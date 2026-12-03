/* sim.js: a small state-vector quantum simulator and Shor's algorithm on toy sizes.
   Everything here runs in the browser: real amplitudes, real gates, sampled shots. */
const SIM = (() => {
  // ---------- state vector ----------
  function State(n) {
    const N = 1 << n, re = new Float64Array(N), im = new Float64Array(N); re[0] = 1;
    const st = { n, N, re, im, gates: { h: 0, cp: 0, swap: 0, oracle: 0 } };
    st.h = q => { const m = 1 << q, s = Math.SQRT1_2;
      for (let i = 0; i < N; i++) if (!(i & m)) { const j = i | m, ar = re[i], ai = im[i], br = re[j], bi = im[j];
        re[i] = (ar + br) * s; im[i] = (ai + bi) * s; re[j] = (ar - br) * s; im[j] = (ai - bi) * s; }
      st.gates.h++; };
    st.cphase = (c, t, th) => { const m = (1 << c) | (1 << t), cr = Math.cos(th), si = Math.sin(th);
      for (let i = 0; i < N; i++) if ((i & m) === m) { const r = re[i], k = im[i]; re[i] = r * cr - k * si; im[i] = r * si + k * cr; }
      st.gates.cp++; };
    st.swap = (a, b) => { const ma = 1 << a, mb = 1 << b;
      for (let i = 0; i < N; i++) if ((i & ma) && !(i & mb)) { const j = (i ^ ma) | mb;
        let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
      st.gates.swap++; };
    st.permute = f => { const r2 = new Float64Array(N), i2 = new Float64Array(N);
      for (let i = 0; i < N; i++) { const j = f(i); r2[j] += re[i]; i2[j] += im[i]; }
      re.set(r2); im.set(i2); st.gates.oracle++; };
    st.prob = i => re[i] * re[i] + im[i] * im[i];
    return st;
  }
  // QFT on qubits [lo, lo+t). Inverse = same gates reversed with negated angles.
  function qftOps(lo, t) { const ops = [];
    for (let j = t - 1; j >= 0; j--) { ops.push(["h", lo + j]); for (let k = j - 1; k >= 0; k--) ops.push(["cp", lo + k, lo + j, Math.PI / (1 << (j - k))]); }
    for (let i = 0; i < t >> 1; i++) ops.push(["swap", lo + i, lo + t - 1 - i]);
    return ops; }
  function apply(st, ops, inverse) { const list = inverse ? ops.slice().reverse() : ops;
    for (const o of list) { if (o[0] === "h") st.h(o[1]); else if (o[0] === "swap") st.swap(o[1], o[2]); else st.cphase(o[1], o[2], inverse ? -o[3] : o[3]); } }

  // marginal distribution over the low `bits` qubits
  function marginal(st, lo, bits) { const out = new Float64Array(1 << bits), m = (1 << bits) - 1;
    for (let i = 0; i < st.N; i++) { const p = st.prob(i); if (p > 1e-14) out[(i >> lo) & m] += p; } return out; }
  // seeded rng so a run can be replayed
  function rng(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
  function sample(dist, shots, rand) { const cdf = new Float64Array(dist.length); let acc = 0;
    for (let i = 0; i < dist.length; i++) { acc += dist[i]; cdf[i] = acc; }
    const counts = new Uint32Array(dist.length);
    for (let s = 0; s < shots; s++) { const u = rand() * acc; let lo = 0, hi = dist.length - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (cdf[mid] < u) lo = mid + 1; else hi = mid; } counts[lo]++; }
    return counts; }
  const gcd = (a, b) => { while (b) [a, b] = [b, a % b]; return Math.abs(a); };
  const modpow = (b, e, m) => { let r = 1; b %= m; while (e > 0) { if (e & 1) r = r * b % m; b = b * b % m; e >>= 1; } return r; };
  // continued-fraction convergents of c/Q, return denominators
  function convergents(c, Q) { const dens = []; let a = c, b = Q, h0 = 1, h1 = 0, k0 = 0, k1 = 1;
    while (b) { const q = Math.floor(a / b); [a, b] = [b, a - q * b]; [h0, h1] = [q * h0 + h1, h0]; [k0, k1] = [q * k0 + k1, k0]; dens.push(k0); } return dens; }

  // ---------- Shor: factor N (15 or 21) ----------
  function factor(N, a, shots = 1024, seed = 7) {
    const m = Math.ceil(Math.log2(N)), t = 2 * m, n = t + m, st = State(n);
    if (gcd(a, N) !== 1) return { lucky: gcd(a, N) };
    for (let q = 0; q < t; q++) st.h(q);
    // work register = |1>, then |x>|y> -> |x>|y * a^x mod N>
    const ax = Array.from({ length: 1 << t }, (_, x) => modpow(a, x, N)), mask = (1 << t) - 1;
    st.permute(i => i | (1 << t));                        // set work register to 1 (basis relabel: |x>|0> -> |x>|1>)
    st.gates.oracle--;                                   // that relabel is state prep, not part of the oracle count
    st.permute(i => { const x = i & mask, y = i >> t; return y < N ? x | ((y * ax[x] % N) << t) : i; });
    apply(st, qftOps(0, t), true);
    const dist = marginal(st, 0, t), rand = rng(seed), counts = sample(dist, shots, rand);
    // classical post-processing over the most common outcomes
    const top = [...counts.keys()].filter(i => counts[i]).sort((x, y) => counts[y] - counts[x]);
    let r = 0, used = null;
    for (const c of top) { if (!c) continue;
      for (const d of convergents(c, 1 << t)) if (d > 0 && d < N && modpow(a, d, N) === 1) { r = d; used = c; break; }
      if (r) break; }
    let f = null;
    if (r && r % 2 === 0) { const h = modpow(a, r / 2, N); if (h !== N - 1) { const p = gcd(h - 1, N), q = gcd(h + 1, N); if (p > 1 && p < N) f = [p, N / p]; else if (q > 1 && q < N) f = [q, N / q]; } }
    return { N, a, t, m, qubits: n, amps: st.N, gates: st.gates, dist, counts, shots, r, used, factors: f };
  }

  // ---------- toy elliptic curve: y^2 = x^3 + 6x + 7 (mod 23), cyclic, 32 points ----------
  const CURVE = { p: 23, a: 6, b: 7, G: [4, 7], n: 32 };
  const inv = (x, p) => modpow(((x % p) + p) % p, p - 2, p);
  function ecAdd(P, Q) { const { p, a } = CURVE;
    if (!P) return Q; if (!Q) return P;
    if (P[0] === Q[0] && (P[1] + Q[1]) % p === 0) return null;
    const l = P[0] === Q[0] && P[1] === Q[1] ? (3 * P[0] * P[0] + a) * inv(2 * P[1], p) % p : ((Q[1] - P[1] + p) % p) * inv(Q[0] - P[0], p) % p;
    const x = ((l * l - P[0] - Q[0]) % p + 2 * p) % p; return [x, ((l * (P[0] - x) - P[1]) % p + p) % p]; }
  function ecMul(k, P) { let R = null, A = P; k = ((k % CURVE.n) + CURVE.n) % CURVE.n; while (k) { if (k & 1) R = ecAdd(R, A); A = ecAdd(A, A); k >>= 1; } return R; }
  // every point on the curve, sorted by coordinates (not by discrete log): the work register stores this index
  const POINTS = (() => { const { p, a, b } = CURVE, out = [null];
    for (let x = 0; x < p; x++) for (let y = 0; y < p; y++) if ((y * y - (x * x * x + a * x + b)) % p === 0) out.push([x, y]); return out; })();
  const pid = P => P ? POINTS.findIndex(q => q && q[0] === P[0] && q[1] === P[1]) : 0;

  // Shor for the discrete log: |a>|b>|0> -> |a>|b>|aG + bQ>, QFT on both registers, measure (c, d), then k = d / c mod n
  function ecdlp(k, shots = 1024, seed = 11) {
    const t = 5, n = 3 * t, st = State(n), mask = (1 << t) - 1, Q = ecMul(k, CURVE.G);
    for (let q = 0; q < 2 * t; q++) st.h(q);
    const aG = Array.from({ length: 32 }, (_, i) => ecMul(i, CURVE.G)), bQ = Array.from({ length: 32 }, (_, i) => ecMul(i, Q));   // multiples of the public point: the oracle never sees k
    st.permute(i => { const A = i & mask, B = (i >> t) & mask, w = i >> (2 * t); return A | (B << t) | ((w ^ pid(ecAdd(aG[A], bQ[B]))) << (2 * t)); });
    apply(st, qftOps(0, t), false); apply(st, qftOps(t, t), false);
    const dist = marginal(st, 0, 2 * t), counts = sample(dist, shots, rng(seed));
    // read the outcomes: any (c, d) with c odd gives k = d * c^-1 mod 32
    let found = null, tries = 0;
    const order = [...counts.keys()].filter(i => counts[i]).sort((x, y) => counts[y] - counts[x]);
    for (const i of order) { const c = i & mask, d = i >> t; tries++;
      if (c & 1) { const ci = [...Array(32).keys()].find(z => (c * z) % 32 === 1), kk = (d * ci) % 32;
        found = { c, d, k: kk, ok: same(ecMul(kk, CURVE.G), Q) }; break; } }
    return { k, Q, qubits: n, amps: st.N, gates: st.gates, dist, counts, shots, found, tries, curve: CURVE, points: POINTS.length };
  }
  const same = (P, Q) => (!P && !Q) || (P && Q && P[0] === Q[0] && P[1] === Q[1]);

  // a 5-bit toy key from any address, so the attack is "on" the user's wallet
  async function toyKey(addr) {
    const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(addr)));
    return 1 + (h[0] % 31); }

  return { State, qftOps, apply, marginal, factor, ecdlp, ecMul, ecAdd, CURVE, POINTS, toyKey, convergents, modpow, gcd };
})();
if (typeof module !== "undefined") module.exports = SIM;
