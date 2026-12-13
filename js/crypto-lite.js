/* 轻量密码散列：SHA-256 / HMAC / PBKDF2 —— 纯 JS，零依赖
   为什么不直接用 crypto.subtle：file:// 直接双击打开时并非所有浏览器都提供 Secure Context，
   而且它只返回 Promise。这里同步实现一份标准 PBKDF2-SHA256，任何环境（含 jsdom）结果一致。 */
(function (global) {
  'use strict';

  var K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];

  function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }

  /* UTF-8 编码：优先 TextEncoder，缺失时手搓（保证老环境可用） */
  function utf8(str) {
    if (typeof TextEncoder === 'function') return new TextEncoder().encode(String(str));
    var s = String(str), out = [];
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
        var c2 = s.charCodeAt(++i);
        var cp = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
        out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
      } else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
    return new Uint8Array(out);
  }

  function sha256(msg) {
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var len = msg.length;
    var total = Math.ceil((len + 9) / 64) * 64;
    var buf = new Uint8Array(total);
    buf.set(msg);
    buf[len] = 0x80;
    var bits = len * 8;
    var dv = new DataView(buf.buffer);
    dv.setUint32(total - 8, Math.floor(bits / 4294967296));
    dv.setUint32(total - 4, bits >>> 0);

    var w = new Uint32Array(64);
    for (var off = 0; off < total; off += 64) {
      var t;
      for (t = 0; t < 16; t++) w[t] = dv.getUint32(off + t * 4);
      for (t = 16; t < 64; t++) {
        var s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
        var s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (t = 0; t < 64; t++) {
        var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        var ch = (e & f) ^ ((~e) & g);
        var t1 = (h + S1 + ch + K[t] + w[t]) >>> 0;
        var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        var mj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + mj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0;
        d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    var out = new Uint8Array(32), odv = new DataView(out.buffer);
    for (var i = 0; i < 8; i++) odv.setUint32(i * 4, H[i]);
    return out;
  }

  function hmac(key, msg) {
    var BS = 64;
    if (key.length > BS) key = sha256(key);
    var k = new Uint8Array(BS);
    k.set(key);
    var ipad = new Uint8Array(BS + msg.length), opad = new Uint8Array(BS + 32);
    for (var i = 0; i < BS; i++) { ipad[i] = k[i] ^ 0x36; opad[i] = k[i] ^ 0x5c; }
    ipad.set(msg, BS);
    opad.set(sha256(ipad), BS);
    return sha256(opad);
  }

  /* PBKDF2-SHA256，返回 hex 串 */
  function pbkdf2(password, salt, iterations, dkLen) {
    var pw = utf8(password);
    var dk = new Uint8Array(dkLen || 32);
    var blocks = Math.ceil(dk.length / 32);
    for (var b = 1; b <= blocks; b++) {
      var saltBlock = new Uint8Array(salt.length + 4);
      saltBlock.set(salt, 0);
      saltBlock[salt.length] = (b >>> 24) & 0xff;
      saltBlock[salt.length + 1] = (b >>> 16) & 0xff;
      saltBlock[salt.length + 2] = (b >>> 8) & 0xff;
      saltBlock[salt.length + 3] = b & 0xff;
      var u = hmac(pw, saltBlock), t = u.slice();
      for (var i = 1; i < iterations; i++) {
        u = hmac(pw, u);
        for (var j = 0; j < 32; j++) t[j] ^= u[j];
      }
      dk.set(t.subarray(0, Math.min(32, dk.length - (b - 1) * 32)), (b - 1) * 32);
    }
    return toHex(dk);
  }

  function toHex(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) {
      var v = bytes[i].toString(16);
      s += v.length < 2 ? '0' + v : v;
    }
    return s;
  }

  function randomBytes(n) {
    var b = new Uint8Array(n);
    if (global.crypto && global.crypto.getRandomValues) { global.crypto.getRandomValues(b); return b; }
    for (var i = 0; i < n; i++) b[i] = Math.floor(Math.random() * 256);
    return b;
  }

  global.CryptoLite = {
    sha256: function (s) { return toHex(sha256(utf8(s))); },
    pbkdf2: pbkdf2,
    salt: function (n) { return toHex(randomBytes(n || 16)); }
  };
})(window);
