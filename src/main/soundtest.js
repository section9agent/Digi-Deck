// Sound tests: for boards whose sound commands can't simply be sent (IGS PGM, where the game uploads the music data to the
// sound CPU itself; Atomiswave; and anything else with a service-menu sound test), Digi-Deck plays a piece the way an
// operator would - it puts the board in its test mode, walks the menu to the SOUND TEST, dials in the number and presses
// play. Nothing is recorded: only the menu route and the list of numbers that are music are kept (a few hundred bytes a game).
//
// A route ("cfg"):
//   { dip: { port, field, setting }         a DIP switch set before the board starts (PGM: Service Mode = On), or
//     hold: { key, frames }                 a key held down from power-on (boards that enter test mode that way)
//     path: [key | { k: key, w: frames }]   the presses that lead from the test menu to the sound test (w = wait after)
//     next: key, next16: key, play: key, stop: key       how the sound test is driven
//     first: n, last: n, boot: frames }
// Keys are MAME input tokens (P1_JOYSTICK_UP, P1_BUTTON1, SERVICE2, ...).
const PRESS = 8, GAP = 10;                         // frames a key is held / released for

// a sound test built from a teaching session: the presses the user made, ending with "next song" then "play"
function routeFromTeach(log) {
  const ev = log.filter(e => e.k);
  if (ev.length < 2) throw new Error('Nothing was pressed in MAME - go to the sound test, press the button that changes the song once and then the one that plays it, then close MAME.');
  const play = ev[ev.length - 1].k, next = ev[ev.length - 2].k, path = [];
  for (let i = 0; i < ev.length - 2; i++) path.push({ k: ev[i].k, w: Math.min(600, Math.max(GAP, (ev[i + 1].f - ev[i].f) - PRESS)) });
  const boot = Math.max(60, (ev[0].f || 600) - 30);
  return { boot, path, next, play, stop: null, first: 0, last: 0xff, taught: true };
}

// Lua: the input queue every sound-test script shares
function luaBase(cfg) {
  const L = JSON.stringify;
  return `local m = manager.machine
local function say(s) print("DD:" .. s); io.stdout:flush() end
local function now() return m.time:as_double() end
local K = {}
local function key(tok)
  if not K[tok] then
    local ok, t = pcall(function() return m.ioport:token_to_input_type(tok) end)
    local out = {}
    if ok then for _, port in pairs(m.ioport.ports) do for _, f in pairs(port.fields) do if f.type == t and (f.player == 0 or f.player == nil) then table.insert(out, f) end end end end
    K[tok] = out
  end
  return K[tok]
end
local function setk(tok, v) for _, f in ipairs(key(tok)) do f:set_value(v) end end
${cfg.dip ? `do local p = m.ioport.ports[${L(cfg.dip.port)}]; local f = p and p.fields[${L(cfg.dip.field)}]
  if f then for v, nm in pairs(f.settings) do if nm == ${L(cfg.dip.setting)} then f.user_value = v end end else say("nodip") end end` : ''}
local BOOT = ${cfg.boot | 0 || 240}
local Q, qi, held, waitn, n = {}, 1, nil, 0, 0
local function push(it) table.insert(Q, it) end
local function press(tok, w) if tok then push({ k = tok }); push({ w = w or ${GAP} }) end end
DD_SUB = emu.add_machine_frame_notifier(function()
  n = n + 1
  ${cfg.hold ? `if n == 1 then setk(${L(cfg.hold.key)}, 1) end if n == ${cfg.hold.frames | 0} then setk(${L(cfg.hold.key)}, 0) end` : ''}
  if n < BOOT then return end
  if held then held.t = held.t - 1; if held.t <= 0 then setk(held.k, 0); held = nil end return end
  if waitn > 0 then waitn = waitn - 1 return end
  local it = Q[qi]; if not it then return end
  qi = qi + 1
  if it.k then setk(it.k, 1); held = { k = it.k, t = ${PRESS} }
  elseif it.w then waitn = it.w
  elseif it.s then say(string.format(it.s, now())) end
end)
`;
}
// the route into the sound test, then from code 'from' to code 'to'
function luaRoute(cfg) {
  return (cfg.path || []).map(p => typeof p === 'string' ? `press(${JSON.stringify(p)}, 40)` : `press(${JSON.stringify(p.k)}, ${p.w | 0 || 40})`).join('\n') + '\npush({ w = 60 })\n';
}
function luaDial(cfg, from, to) {
  const out = []; let d = to - from;
  if (d < 0) return '';                                         // codes are always visited upwards
  if (cfg.next16) { for (let i = 0; i < Math.floor(d / 16); i++) out.push(`press(${JSON.stringify(cfg.next16)})`); d %= 16; }
  for (let i = 0; i < d; i++) out.push(`press(${JSON.stringify(cfg.next)})`);
  return out.join('\n') + '\n';
}
// mode 'track': play one code. mode 'scan': play each code for per frames, reporting when each started.
function luaSoundTest(mode, cfg, opt = {}) {
  let s = luaBase(cfg) + luaRoute(cfg), cur = cfg.first | 0;
  if (mode === 'track') {
    s += luaDial(cfg, cur, opt.code);
    s += `press(${JSON.stringify(cfg.play)}, 2)\npush({ s = "start %.4f" })\n`;
    return s;
  }
  for (const c of opt.codes) {
    if (cfg.stop) s += `press(${JSON.stringify(cfg.stop)}, 20)\n`;
    s += luaDial(cfg, cur, c); cur = c;
    s += `press(${JSON.stringify(cfg.play)}, 2)\npush({ s = "code ${c} %.4f" })\npush({ w = ${opt.per | 0} })\n`;
  }
  s += cfg.stop ? `press(${JSON.stringify(cfg.stop)}, 20)\n` : '';
  s += 'push({ s = "scandone %.4f" })\n';
  return s;
}
// how long (emulated seconds) a scan of these codes takes
function scanSeconds(cfg, codes, per) {
  let f = (cfg.boot | 0 || 240) + (cfg.path || []).length * 60 + 60, cur = cfg.first | 0;
  for (const c of codes) {
    const d = Math.max(0, c - cur), presses = cfg.next16 ? Math.floor(d / 16) + (d % 16) : d; cur = c;
    f += presses * (PRESS + GAP) + (cfg.stop ? PRESS + 20 : 0) + PRESS + 2 + per;
  }
  return Math.ceil(f / 60) + 8;
}
// Lua for a teaching session: MAME runs in a window; every key the user presses is written down (with the frame)
function luaTeach() {
  const toks = ['P1_JOYSTICK_UP', 'P1_JOYSTICK_DOWN', 'P1_JOYSTICK_LEFT', 'P1_JOYSTICK_RIGHT', 'P1_BUTTON1', 'P1_BUTTON2', 'P1_BUTTON3', 'P1_BUTTON4', 'P1_BUTTON5', 'P1_BUTTON6',
    'START1', 'START2', 'COIN1', 'SERVICE', 'SERVICE1', 'SERVICE2', 'SERVICE3', 'SERVICE4'];
  return `local m = manager.machine
local T = {}
for _, tok in ipairs(${JSON.stringify(toks).replace('[', '{').replace(/]$/, '}')}) do
  local ok, t = pcall(function() return m.ioport:token_to_input_type(tok) end)
  if ok and t then table.insert(T, { tok = tok, t = t, down = false }) end
end
local n = 0
DD_SUB = emu.add_machine_frame_notifier(function()
  n = n + 1
  for _, e in ipairs(T) do
    local ok, p = pcall(function() return m.ioport:type_pressed(e.t, 0) end)
    if ok then
      if p and not e.down then print(string.format("DD:key %s %d", e.tok, n)); io.stdout:flush() end
      e.down = p and true or false
    end
  end
end)
`;
}

// routes the app knows: per board family, and per game (games learned by users and sent in go in assets/arcade/soundtests.json)
const FAMILY = {
  // IGS PolyGame Master: Service Mode DIP on -> TEST MENU (INPUT, OUTPUT, SOUND, ...); SOUND TEST: code +1 up, +16 right, SHOT1
  // request, SHOT2 stop. The SOUND item is third on the boards seen; the other places are tried if no sound answers.
  igs: { dip: { port: ':DSW', field: 'Service Mode', setting: 'On' }, boot: 240,
    paths: [['P1_JOYSTICK_DOWN', 'P1_JOYSTICK_DOWN', 'P1_BUTTON1'], ['P1_JOYSTICK_DOWN', 'P1_BUTTON1'], ['P1_JOYSTICK_DOWN', 'P1_JOYSTICK_DOWN', 'P1_JOYSTICK_DOWN', 'P1_BUTTON1'], ['P1_BUTTON1']],
    next: 'P1_JOYSTICK_UP', next16: 'P1_JOYSTICK_RIGHT', play: 'P1_BUTTON1', stop: 'P1_BUTTON2', first: 0, last: 0xff },
  // Capcom CPS-3: the TEST switch once the game is up -> TEST MENU, "3. SOUND & VOICE" -> SOUND CODE No., the same keys as
  // PGM (the request codes go straight to the game's sound driver: in 3rd Strike 1-49 are the music, 96 on effects and voices)
  cps3: { boot: 1500, path: [{ k: 'SERVICE', w: 120 }, 'P1_JOYSTICK_DOWN', 'P1_JOYSTICK_DOWN', { k: 'P1_BUTTON1', w: 120 }],
    next: 'P1_JOYSTICK_UP', next16: 'P1_JOYSTICK_RIGHT', play: 'P1_BUTTON1', stop: 'P1_BUTTON2', first: 0, last: 0x7f }
};

module.exports = { luaSoundTest, luaTeach, scanSeconds, routeFromTeach, FAMILY, luaBase, luaRoute, luaDial, PRESS, GAP };
