// applooper - records the sound of one application on Windows 10 (2004) / 11, for Digi-Deck's mixtape recorder (AUX > Application).
// Uses the process-loopback audio client (the same as Microsoft's ApplicationLoopback sample): the target process (and its
// child processes) is captured on its own, whatever else is playing.
//
//   applooper list            JSON list of the open applications: [{ "pid": 1234, "name": "Spotify.exe", "title": "...", "audio": true }]
//   applooper capture <pid>   raw 48 kHz stereo 16-bit little-endian PCM on stdout until stdin closes (or the process goes away)
//
// Build (from Linux): x86_64-w64-mingw32-g++ -O2 -static -municode -o applooper.exe applooper.cpp -lole32 -luuid -lpsapi
#define WIN32_LEAN_AND_MEAN
#define INITGUID
#include <windows.h>
#include <mmdeviceapi.h>
#include <audioclient.h>
#include <audiopolicy.h>
#include <psapi.h>
#include <stdio.h>
#include <fcntl.h>
#include <io.h>
#include <string>
#include <vector>
#include <map>

// ---- the parts of audioclientactivationparams.h this needs (not in every SDK / MinGW)
enum AUDIOCLIENT_ACTIVATION_TYPE_ { AUDIOCLIENT_ACTIVATION_TYPE_DEFAULT_ = 0, AUDIOCLIENT_ACTIVATION_TYPE_PROCESS_LOOPBACK_ = 1 };
enum PROCESS_LOOPBACK_MODE_ { PROCESS_LOOPBACK_MODE_INCLUDE_TARGET_PROCESS_TREE_ = 0, PROCESS_LOOPBACK_MODE_EXCLUDE_TARGET_PROCESS_TREE_ = 1 };
struct AUDIOCLIENT_PROCESS_LOOPBACK_PARAMS_ { DWORD TargetProcessId; PROCESS_LOOPBACK_MODE_ ProcessLoopbackMode; };
struct AUDIOCLIENT_ACTIVATION_PARAMS_ { AUDIOCLIENT_ACTIVATION_TYPE_ ActivationType; union { AUDIOCLIENT_PROCESS_LOOPBACK_PARAMS_ ProcessLoopbackParams; }; };
#define VIRTUAL_AUDIO_DEVICE_PROCESS_LOOPBACK_ L"VAD\\Process_Loopback"

// IActivateAudioInterfaceAsyncOperation / IActivateAudioInterfaceCompletionHandler (mmdeviceapi.h, Windows 8+)
#ifndef __IActivateAudioInterfaceCompletionHandler_INTERFACE_DEFINED__
MIDL_INTERFACE("72A22D78-CDE4-431D-B8CC-843A71199B6D") IActivateAudioInterfaceAsyncOperation : public IUnknown {
  virtual HRESULT STDMETHODCALLTYPE GetActivateResult(HRESULT *activateResult, IUnknown **activatedInterface) = 0;
};
MIDL_INTERFACE("41D949AB-9862-444A-80F6-C261334DA5EB") IActivateAudioInterfaceCompletionHandler : public IUnknown {
  virtual HRESULT STDMETHODCALLTYPE ActivateCompleted(IActivateAudioInterfaceAsyncOperation *activateOperation) = 0;
};
#endif
static const IID IID_IActivateAudioInterfaceCompletionHandler_ = { 0x41D949AB, 0x9862, 0x444A, { 0x80, 0xF6, 0xC2, 0x61, 0x33, 0x4D, 0xA5, 0xEB } };
static const IID IID_IAgileObject_ = { 0x94ea2b94, 0xe9cc, 0x49e0, { 0xc0, 0xff, 0xee, 0x64, 0xca, 0x8f, 0x5b, 0x90 } };
static const IID IID_IAudioClient_ = { 0x1CB9AD4C, 0xDBFA, 0x4c32, { 0xB1, 0x78, 0xC2, 0xF5, 0x68, 0xA7, 0x03, 0xB2 } };
static const IID IID_IAudioCaptureClient_ = { 0xC8ADBD64, 0xE71E, 0x48a0, { 0xA4, 0xDE, 0x18, 0x5C, 0x39, 0x5C, 0xD3, 0x17 } };
typedef HRESULT (WINAPI *ActivateFn)(LPCWSTR, REFIID, PROPVARIANT *, IActivateAudioInterfaceCompletionHandler *, IActivateAudioInterfaceAsyncOperation **);

class Handler : public IActivateAudioInterfaceCompletionHandler {
  LONG ref = 1;
public:
  HANDLE done = CreateEventW(nullptr, TRUE, FALSE, nullptr);
  HRESULT hr = E_FAIL; IAudioClient *client = nullptr;
  ULONG STDMETHODCALLTYPE AddRef() override { return InterlockedIncrement(&ref); }
  ULONG STDMETHODCALLTYPE Release() override { LONG r = InterlockedDecrement(&ref); if (!r) delete this; return r; }
  HRESULT STDMETHODCALLTYPE QueryInterface(REFIID riid, void **pp) override {
    if (riid == IID_IUnknown || riid == IID_IActivateAudioInterfaceCompletionHandler_ || riid == IID_IAgileObject_) { *pp = static_cast<IActivateAudioInterfaceCompletionHandler *>(this); AddRef(); return S_OK; }
    *pp = nullptr; return E_NOINTERFACE;
  }
  HRESULT STDMETHODCALLTYPE ActivateCompleted(IActivateAudioInterfaceAsyncOperation *op) override {
    IUnknown *unk = nullptr; HRESULT ahr = E_FAIL;
    hr = op->GetActivateResult(&ahr, &unk);
    if (SUCCEEDED(hr)) hr = ahr;
    if (SUCCEEDED(hr) && unk) hr = unk->QueryInterface(IID_IAudioClient_, (void **)&client);
    if (unk) unk->Release();
    SetEvent(done); return S_OK;
  }
};

static std::string utf8(const std::wstring &w) {
  if (w.empty()) return std::string();
  int n = WideCharToMultiByte(CP_UTF8, 0, w.c_str(), (int)w.size(), nullptr, 0, nullptr, nullptr);
  std::string s(n, 0); WideCharToMultiByte(CP_UTF8, 0, w.c_str(), (int)w.size(), &s[0], n, nullptr, nullptr); return s;
}
static std::string jsonEsc(const std::string &s) {
  std::string o; for (unsigned char c : s) { if (c == '"' || c == '\\') { o += '\\'; o += c; } else if (c < 0x20) { char b[8]; sprintf(b, "\\u%04x", c); o += b; } else o += c; } return o;
}
static std::wstring procName(DWORD pid) {
  std::wstring n; HANDLE h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid);
  if (h) { wchar_t buf[MAX_PATH]; DWORD len = MAX_PATH; if (QueryFullProcessImageNameW(h, 0, buf, &len)) { n = buf; size_t k = n.find_last_of(L"\\/"); if (k != std::wstring::npos) n = n.substr(k + 1); } CloseHandle(h); }
  return n;
}
struct App { std::wstring name, title; bool audio = false; };
static std::map<DWORD, App> apps;
static BOOL CALLBACK onWindow(HWND w, LPARAM) {
  if (!IsWindowVisible(w) || GetWindow(w, GW_OWNER)) return TRUE;
  wchar_t t[512]; int n = GetWindowTextW(w, t, 512); if (n <= 0) return TRUE;
  DWORD pid = 0; GetWindowThreadProcessId(w, &pid); if (!pid || pid == GetCurrentProcessId()) return TRUE;
  App &a = apps[pid]; if (a.title.empty()) a.title = std::wstring(t, n);
  return TRUE;
}
static int list() {
  EnumWindows(onWindow, 0);
  // which of them have a sound session on the default output
  IMMDeviceEnumerator *en = nullptr; IMMDevice *dev = nullptr; IAudioSessionManager2 *mgr = nullptr; IAudioSessionEnumerator *se = nullptr;
  if (SUCCEEDED(CoCreateInstance(__uuidof(MMDeviceEnumerator), nullptr, CLSCTX_ALL, __uuidof(IMMDeviceEnumerator), (void **)&en)) &&
      SUCCEEDED(en->GetDefaultAudioEndpoint(eRender, eConsole, &dev)) &&
      SUCCEEDED(dev->Activate(__uuidof(IAudioSessionManager2), CLSCTX_ALL, nullptr, (void **)&mgr)) &&
      SUCCEEDED(mgr->GetSessionEnumerator(&se))) {
    int c = 0; se->GetCount(&c);
    for (int i = 0; i < c; i++) {
      IAudioSessionControl *ctl = nullptr; IAudioSessionControl2 *c2 = nullptr;
      if (FAILED(se->GetSession(i, &ctl))) continue;
      if (SUCCEEDED(ctl->QueryInterface(__uuidof(IAudioSessionControl2), (void **)&c2))) {
        DWORD pid = 0; c2->GetProcessId(&pid);
        if (pid && pid != GetCurrentProcessId()) apps[pid].audio = true;
        c2->Release();
      }
      ctl->Release();
    }
  }
  if (se) se->Release(); if (mgr) mgr->Release(); if (dev) dev->Release(); if (en) en->Release();
  std::string out = "["; bool first = true;
  for (auto &kv : apps) {
    std::wstring nm = procName(kv.first); if (nm.empty()) continue;
    if (!first) out += ","; first = false;
    char pid[16]; sprintf(pid, "%lu", (unsigned long)kv.first);
    out += std::string("{\"pid\":") + pid + ",\"name\":\"" + jsonEsc(utf8(nm)) + "\",\"title\":\"" + jsonEsc(utf8(kv.second.title)) + "\",\"audio\":" + (kv.second.audio ? "true" : "false") + "}";
  }
  out += "]\n"; fwrite(out.data(), 1, out.size(), stdout); fflush(stdout);
  return 0;
}
static volatile LONG stop = 0;
static DWORD WINAPI watchStdin(LPVOID) { char b[64]; DWORD n; HANDLE in = GetStdHandle(STD_INPUT_HANDLE); while (ReadFile(in, b, sizeof b, &n, nullptr) && n) {} InterlockedExchange(&stop, 1); return 0; }
static int capture(DWORD pid) {
  HMODULE mm = LoadLibraryW(L"Mmdevapi.dll");
  ActivateFn activate = mm ? (ActivateFn)GetProcAddress(mm, "ActivateAudioInterfaceAsync") : nullptr;
  if (!activate) { fprintf(stderr, "ERR this Windows can't record one application (needs Windows 10 2004 or later)\n"); return 2; }
  AUDIOCLIENT_ACTIVATION_PARAMS_ ap = {}; ap.ActivationType = AUDIOCLIENT_ACTIVATION_TYPE_PROCESS_LOOPBACK_;
  ap.ProcessLoopbackParams.TargetProcessId = pid; ap.ProcessLoopbackParams.ProcessLoopbackMode = PROCESS_LOOPBACK_MODE_INCLUDE_TARGET_PROCESS_TREE_;
  PROPVARIANT pv = {}; pv.vt = VT_BLOB; pv.blob.cbSize = sizeof(ap); pv.blob.pBlobData = (BYTE *)&ap;
  Handler *h = new Handler(); IActivateAudioInterfaceAsyncOperation *op = nullptr;
  HRESULT hr = activate(VIRTUAL_AUDIO_DEVICE_PROCESS_LOOPBACK_, IID_IAudioClient_, &pv, h, &op);
  if (FAILED(hr)) { fprintf(stderr, "ERR activate %08lx\n", (unsigned long)hr); return 3; }
  WaitForSingleObject(h->done, 10000);
  if (FAILED(h->hr) || !h->client) { fprintf(stderr, "ERR activate result %08lx\n", (unsigned long)h->hr); return 3; }
  IAudioClient *ac = h->client;
  WAVEFORMATEX fmt = {}; fmt.wFormatTag = WAVE_FORMAT_PCM; fmt.nChannels = 2; fmt.nSamplesPerSec = 48000; fmt.wBitsPerSample = 16;
  fmt.nBlockAlign = 4; fmt.nAvgBytesPerSec = 48000 * 4;
  HANDLE ev = CreateEventW(nullptr, FALSE, FALSE, nullptr);
  hr = ac->Initialize(AUDCLNT_SHAREMODE_SHARED, AUDCLNT_STREAMFLAGS_LOOPBACK | AUDCLNT_STREAMFLAGS_EVENTCALLBACK | 0x80000000 /*AUTOCONVERTPCM*/ | 0x08000000 /*SRC_DEFAULT_QUALITY*/, 200000, 0, &fmt, nullptr);
  if (FAILED(hr)) { fprintf(stderr, "ERR initialize %08lx\n", (unsigned long)hr); return 4; }
  ac->SetEventHandle(ev);
  IAudioCaptureClient *cap = nullptr;
  if (FAILED(hr = ac->GetService(IID_IAudioCaptureClient_, (void **)&cap))) { fprintf(stderr, "ERR service %08lx\n", (unsigned long)hr); return 4; }
  _setmode(_fileno(stdout), _O_BINARY);
  HANDLE out = GetStdHandle(STD_OUTPUT_HANDLE);
  CreateThread(nullptr, 0, watchStdin, nullptr, 0, nullptr);
  if (FAILED(hr = ac->Start())) { fprintf(stderr, "ERR start %08lx\n", (unsigned long)hr); return 4; }
  fprintf(stderr, "OK\n"); fflush(stderr);
  // the process loopback client only produces packets while the app makes sound: silence is filled in from the clock, so the
  // recording keeps time
  std::vector<BYTE> zeros(48000 * 4 / 10);
  LARGE_INTEGER freq, last, now; QueryPerformanceFrequency(&freq); QueryPerformanceCounter(&last);
  double owed = 0;
  while (!stop) {
    DWORD w = WaitForSingleObject(ev, 50);
    QueryPerformanceCounter(&now); double el = double(now.QuadPart - last.QuadPart) / freq.QuadPart; last = now;
    owed += el * 48000;
    UINT32 n = 0;
    while (SUCCEEDED(cap->GetNextPacketSize(&n)) && n) {
      BYTE *data; UINT32 frames; DWORD flags;
      if (FAILED(cap->GetBuffer(&data, &frames, &flags, nullptr, nullptr))) break;
      DWORD wrote;
      if (flags & AUDCLNT_BUFFERFLAGS_SILENT) { std::vector<BYTE> z(frames * 4); if (!WriteFile(out, z.data(), frames * 4, &wrote, nullptr)) stop = 1; }
      else if (!WriteFile(out, data, frames * 4, &wrote, nullptr)) stop = 1;
      owed -= frames;
      cap->ReleaseBuffer(frames);
    }
    // nothing came for a while: write the silence that passed (kept a little behind the clock so real packets win)
    if (w == WAIT_TIMEOUT && owed > 48000 * 0.12) {
      UINT32 f = (UINT32)(owed - 48000 * 0.05); if (f > zeros.size() / 4) f = (UINT32)(zeros.size() / 4);
      DWORD wrote; if (!WriteFile(out, zeros.data(), f * 4, &wrote, nullptr)) stop = 1; owed -= f;
    }
    if (owed < -48000) owed = -48000;
    // the application closed
    HANDLE p = OpenProcess(SYNCHRONIZE, FALSE, pid); if (!p) break; DWORD st = WaitForSingleObject(p, 0); CloseHandle(p); if (st == WAIT_OBJECT_0) break;
  }
  ac->Stop(); cap->Release(); ac->Release();
  return 0;
}
int wmain(int argc, wchar_t **argv) {
  CoInitializeEx(nullptr, COINIT_MULTITHREADED);
  if (argc >= 2 && !wcscmp(argv[1], L"list")) return list();
  if (argc >= 3 && !wcscmp(argv[1], L"capture")) return capture((DWORD)_wtoi(argv[2]));
  fprintf(stderr, "usage: applooper list | applooper capture <pid>\n"); return 1;
}
