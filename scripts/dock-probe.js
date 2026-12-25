// Which ways of asking a Mac where its Dock is work, without any permission. Only reads. Run on a Mac:
//   osascript -l JavaScript scripts/dock-probe.js
'use strict';
ObjC.import('Cocoa');
ObjC.import('ApplicationServices');
ObjC.import('dlfcn');

/** The rectangle a function writes into memory we hand it: four doubles. */
function rectFrom(call) {
  const room = $.NSMutableData.dataWithLength(64), other = $.NSMutableData.dataWithLength(64);
  const answer = call(room.mutableBytes, other.mutableBytes);
  const text = ObjC.unwrap(room.base64EncodedStringWithOptions(0)), abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const bytes = [];
  let held = 0, bits = 0;
  for (const c of text.replace(/=+$/, '')) { held = (held << 6) | abc.indexOf(c); bits += 6; if (bits >= 8) { bits -= 8; bytes.push((held >> bits) & 255); held &= (1 << bits) - 1; } }
  const view = new DataView(new Uint8Array(bytes).buffer), at = (i) => view.getFloat64(i * 8, true);
  return { answer: Number(answer), x: at(0), y: at(1), width: at(2), height: at(3) };
}
function run() {
  const said = {};
  const attempt = (name, fn) => { try { said[name] = fn(); } catch (e) { said[name] = `no: ${e.message || e}`; } };
  for (const f of ['/System/Library/PrivateFrameworks/SkyLight.framework/SkyLight']) attempt('load', () => ($.dlopen(f, 1) ? 'loaded' : 'not loaded'));
  attempt('SLSGetDockRectWithReason', () => {
    ObjC.bindFunction('SLSMainConnectionID', ['int', []]);
    ObjC.bindFunction('SLSGetDockRectWithReason', ['int', ['int', 'void *', 'void *']]);
    return rectFrom((rect, reason) => $.SLSGetDockRectWithReason($.SLSMainConnectionID(), rect, reason));
  });
  attempt('trusted', () => Boolean($.AXIsProcessTrusted()));
  attempt('screen', () => {
    const s = $.NSScreen.screens.objectAtIndex(0), f = s.frame, v = s.visibleFrame;
    return { width: f.size.width, height: f.size.height, dockGap: v.origin.y - f.origin.y };
  });
  return JSON.stringify(said);
}
